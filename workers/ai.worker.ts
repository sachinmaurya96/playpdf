/// <reference lib="webworker" />
// Local AI inference with Transformers.js (ONNX Runtime Web). Model files are
// fetched once from Hugging Face at a pinned revision (only after the user
// agrees) and kept in a dedicated browser cache. Document text never leaves
// this worker; nothing here makes any other network request.
import * as transformers from "@huggingface/transformers";
import { env, pipeline, TextStreamer } from "@huggingface/transformers";
import { MODELS, MODEL_CACHE, type Device, type ModelKey } from "@/lib/ai/models";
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

export type AiRequest =
  | { type: "probe" }
  | { type: "load"; model: ModelKey; device: Device }
  | { type: "generate"; id: number; messages: { role: "system" | "user" | "assistant"; content: string }[]; maxNewTokens: number }
  | { type: "embed"; id: number; texts: string[] }
  | { type: "count"; id: number; text: string }
  | { type: "transcribe"; id: number; audio: Float32Array; language: string | null }
  | { type: "interrupt" };

export type AiEvent =
  | { type: "probe"; webgpu: boolean }
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; device: Device }
  | { type: "token"; id: number; text: string }
  | { type: "result"; id: number; text?: string; vectors?: number[][]; count?: number }
  | { type: "error"; id?: number; code: "ENGINE_INIT" | "OOM" | "UNSUPPORTED" | "NETWORK" | "UNKNOWN"; detail?: string };

type Generator = ((input: unknown, opts: Record<string, unknown>) => Promise<{ generated_text: { content: string }[] | string }[]>) & {
  tokenizer: { encode: (t: string) => number[] };
};
type Transcriber = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;
type Extractor = ((texts: string[], opts: Record<string, unknown>) => Promise<{ tolist: () => number[][] }>) & {
  tokenizer: { encode: (t: string) => number[] };
};

// Exported at runtime but missing from the package's type index.
const Interruptable = (transformers as unknown as { InterruptableStoppingCriteria: new () => { interrupt(): void; reset(): void } })
  .InterruptableStoppingCriteria;
const stopper = new Interruptable();

let generator: Generator | null = null;
let extractor: Extractor | null = null;
let transcriber: Transcriber | null = null;

const post = (e: AiEvent) => self.postMessage(e);

async function probe(): Promise<boolean> {
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<{ features: Set<string> } | null> } }).gpu;
    const adapter = await gpu?.requestAdapter();
    return !!adapter && adapter.features.has("shader-f16");
  } catch {
    return false;
  }
}

function classify(err: unknown): AiEvent & { type: "error" } {
  const msg = String((err as Error)?.message ?? err);
  if (/fetch|network|Failed to load|404|403/i.test(msg)) return { type: "error", code: "NETWORK" };
  if (/memory|allocation|OOM|out of bounds/i.test(msg)) return { type: "error", code: "OOM" };
  return { type: "error", code: "ENGINE_INIT" };
}

self.onmessage = async (e: MessageEvent<AiRequest>) => {
  const req = e.data;
  try {
    if (req.type === "interrupt") {
      stopper.interrupt();
      return;
    }
    if (req.type === "probe") {
      post({ type: "probe", webgpu: await probe() });
      return;
    }
    if (req.type === "load") {
      const info = MODELS[req.model];
      const variant = info.variants[req.device];
      if (!variant) {
        post({ type: "error", code: "UNSUPPORTED" });
        return;
      }
      const progress_callback = (p: { status: string; loaded?: number; total?: number }) => {
        if (p.status === "progress_total" && typeof p.loaded === "number" && typeof p.total === "number") {
          post({ type: "progress", loaded: p.loaded, total: p.total });
        }
      };
      const opts = { revision: info.revision, dtype: variant.dtype, device: req.device, progress_callback };
      if (info.task === "text-generation") generator = (await pipeline("text-generation", info.id, opts as never)) as unknown as Generator;
      else if (info.task === "automatic-speech-recognition") transcriber = (await pipeline("automatic-speech-recognition", info.id, opts as never)) as unknown as Transcriber;
      else extractor = (await pipeline("feature-extraction", info.id, opts as never)) as unknown as Extractor;
      post({ type: "ready", device: req.device });
      return;
    }
    if (req.type === "count") {
      const tok = generator?.tokenizer ?? extractor?.tokenizer;
      post({ type: "result", id: req.id, count: tok ? tok.encode(req.text).length : Math.ceil(req.text.length / 4) });
      return;
    }
    if (req.type === "transcribe") {
      if (!transcriber) throw new Error("not loaded");
      // 16 kHz mono samples recorded on this device; long recordings are split into 30-second windows.
      const out = await transcriber(req.audio, { language: req.language, task: "transcribe", chunk_length_s: 30, stride_length_s: 5 });
      const text = (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text).trim();
      post({ type: "result", id: req.id, text });
      return;
    }
    if (req.type === "embed") {
      if (!extractor) throw new Error("not loaded");
      const out = await extractor(req.texts, { pooling: "mean", normalize: true });
      post({ type: "result", id: req.id, vectors: out.tolist() });
      return;
    }
    if (req.type === "generate") {
      if (!generator) throw new Error("not loaded");
      const streamer = new TextStreamer(generator.tokenizer as never, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text: string) => post({ type: "token", id: req.id, text }),
      });
      stopper.reset();
      const out = await generator(req.messages, {
        max_new_tokens: req.maxNewTokens,
        do_sample: false,
        repetition_penalty: 1.1,
        // Small models can get stuck repeating a phrase; never repeat any 4-token sequence.
        no_repeat_ngram_size: 4,
        streamer,
        stopping_criteria: stopper,
      });
      const g = out[0].generated_text;
      const text = Array.isArray(g) ? g[g.length - 1].content : String(g);
      post({ type: "result", id: req.id, text });
    }
  } catch (err) {
    post({ ...classify(err), id: "id" in req ? (req as { id: number }).id : undefined });
  }
};
