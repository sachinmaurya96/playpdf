/// <reference lib="webworker" />
// Spell checking for Studio. Words are checked against a self-hosted English
// Hunspell dictionary. Optionally (after the user agrees to a one-time download)
// a small masked language model ranks the suggestions using the surrounding
// sentence. Text never leaves this worker; the only network requests are the
// same-origin dictionary and, if chosen, the pinned model files.
import nspell from "nspell";
import { AutoModelForMaskedLM, AutoTokenizer, env, type PreTrainedModel, type PreTrainedTokenizer, type Tensor } from "@huggingface/transformers";
import { MODELS, MODEL_CACHE } from "@/lib/ai/models";
import { candidates, matchCase, parseFrequencies, rankCandidates } from "@/lib/spell-rank";
import { ORT_BASE } from "@/lib/vendor-paths.generated";

declare const self: DedicatedWorkerGlobalScope;

env.allowLocalModels = false;
env.allowRemoteModels = true;
env.remoteHost = "https://huggingface.co/";
env.remotePathTemplate = "{model}/resolve/{revision}/";
env.useBrowserCache = true;
env.cacheKey = MODEL_CACHE;
env.useWasmCache = false;
const onnx = env.backends.onnx as unknown as { wasm: { wasmPaths: unknown; numThreads: number; proxy: boolean } };
onnx.wasm.wasmPaths = {
  mjs: `${ORT_BASE}/ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${ORT_BASE}/ort-wasm-simd-threaded.asyncify.wasm`,
};
onnx.wasm.numThreads = 1;
onnx.wasm.proxy = false;

export type SpellRequest =
  | { type: "check"; id: number; words: string[] }
  | { type: "suggest"; id: number; word: string; before: string; after: string }
  | { type: "add"; word: string }
  | { type: "load-model" };

export type SpellEvent =
  | { type: "checked"; id: number; wrong: string[] }
  | { type: "suggested"; id: number; list: string[]; ranked: boolean }
  | { type: "progress"; loaded: number; total: number }
  | { type: "model-ready" }
  | { type: "error"; id?: number; code: "ENGINE_INIT" | "NETWORK" | "OOM"; model?: boolean };

const post = (e: SpellEvent) => self.postMessage(e);

let dict: Promise<ReturnType<typeof nspell>> | null = null;
function dictionary() {
  dict ??= (async () => {
    const [aff, dic] = await Promise.all(["index.aff", "index.dic"].map(async (f) => {
      const r = await fetch(`/vendor/dict-en/${f}`);
      if (!r.ok) throw new Error("dictionary fetch failed");
      return r.text();
    }));
    return nspell({ aff, dic });
  })();
  return dict;
}

let freqs: Promise<Map<string, number>> | null = null;
function frequencies() {
  freqs ??= fetch("/vendor/dict-en/en-80k.txt").then((r) => {
    if (!r.ok) throw new Error("frequency list fetch failed");
    return r.text();
  }).then(parseFrequencies);
  return freqs;
}

let tokenizer: PreTrainedTokenizer | null = null;
let model: PreTrainedModel | null = null;

async function loadModel() {
  const m = MODELS.albert;
  const v = m.variants.wasm!;
  const total = v.files.reduce((s, f) => s + f.bytes, 0);
  const seen = new Map<string, number>();
  const progress_callback = (p: { status: string; file?: string; loaded?: number }) => {
    if (p.status === "progress" && p.file) {
      seen.set(p.file, p.loaded ?? 0);
      post({ type: "progress", loaded: [...seen.values()].reduce((a, b) => a + b, 0), total });
    }
  };
  tokenizer = await AutoTokenizer.from_pretrained(m.id, { revision: m.revision, progress_callback });
  model = await AutoModelForMaskedLM.from_pretrained(m.id, { revision: m.revision, dtype: v.dtype, device: "wasm", progress_callback });
}

/** Ranks candidates by how well each fits the masked position in its sentence. */
async function rank(cands: string[], before: string, after: string): Promise<string[]> {
  if (!tokenizer || !model || cands.length < 2) return cands;
  const ctx = `${before.slice(-300)} ${tokenizer.mask_token} ${after.slice(0, 300)}`.trim();
  const inputs = await tokenizer(ctx, { truncation: true, max_length: MODELS.albert.promptTokens });
  const ids = Array.from(inputs.input_ids.data as BigInt64Array, Number);
  const pos = ids.indexOf(tokenizer.mask_token_id!);
  if (pos < 0) return cands;
  const { logits } = (await model(inputs)) as { logits: Tensor };
  const V = logits.dims[2];
  const row = (logits.data as Float32Array).subarray(pos * V, pos * V + V);
  let max = -Infinity;
  for (const x of row) if (x > max) max = x;
  let sum = 0;
  for (const x of row) sum += Math.exp(x - max);
  const lse = Math.log(sum) + max;
  const scored = cands.map((c, i) => {
    const t = tokenizer!.encode(c.toLowerCase(), { add_special_tokens: false });
    // Context fit, with a preference for the typo model's order (already ~92% right
    // on its own) and a penalty for words the model splits into several pieces.
    return { c, s: row[t[0]] - lse - 2 * (t.length - 1) - 1.2 * i };
  });
  return scored.sort((a, b) => b.s - a.s).map((x) => x.c);
}

self.onmessage = async (e: MessageEvent<SpellRequest>) => {
  const req = e.data;
  try {
    if (req.type === "check") {
      const d = await dictionary();
      post({ type: "checked", id: req.id, wrong: req.words.filter((w) => !d.correct(w)) });
    } else if (req.type === "suggest") {
      const [d, f] = await Promise.all([dictionary(), frequencies()]);
      // Hunspell's suggestions plus known words within two edits, ranked by how common the
      // word is and how likely the typo is; only words the dictionary accepts are offered.
      const cands = candidates(req.word, f, d.suggest(req.word)).filter((c) => d.correct(c) || d.correct(matchCase(req.word, c)));
      const list = rankCandidates(req.word, cands, f).slice(0, 8).map((c) => matchCase(req.word, c));
      const ranked = await rank(list.slice(0, 5), req.before, req.after).then((top) => [...top, ...list.slice(5)]);
      post({ type: "suggested", id: req.id, list: ranked.slice(0, 6), ranked: !!model && list.length > 1 });
    } else if (req.type === "add") {
      (await dictionary()).add(req.word);
    } else if (req.type === "load-model") {
      await loadModel();
      post({ type: "model-ready" });
    }
  } catch (err) {
    const msg = String((err as Error)?.message ?? err);
    const code = /fetch|network|Failed to load|404|403/i.test(msg) ? "NETWORK" : /memory|allocation/i.test(msg) ? "OOM" : "ENGINE_INIT";
    post({ type: "error", id: "id" in req ? req.id : undefined, code, model: req.type === "load-model" });
  }
};
