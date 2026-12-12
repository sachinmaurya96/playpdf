// Client for the spell-check worker: cached word checks, suggestions, and the
// optional context model. Everything runs on this device.
import type { SpellEvent, SpellRequest } from "@/workers/spell.worker";
import { MODELS, downloadBytes } from "./ai/models";

export type ModelState = { status: "off" | "loading" | "ready" | "error"; loaded: number; total: number };

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (e: SpellEvent) => void>();
const known = new Map<string, boolean>();
const ignored = new Set<string>();
let model: ModelState = { status: "off", loaded: 0, total: downloadBytes("albert", "wasm") };
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function w(): Worker {
  if (!worker) {
    worker = new Worker(new URL("../workers/spell.worker.ts", import.meta.url), { type: "module", name: "playpdf-spell" });
    worker.onmessage = (e: MessageEvent<SpellEvent>) => {
      const ev = e.data;
      if (ev.type === "progress") model = { ...model, loaded: ev.loaded, total: ev.total };
      else if (ev.type === "model-ready") model = { ...model, status: "ready", loaded: model.total };
      else if (ev.type === "error" && ev.model) model = { ...model, status: "error" };
      if ("id" in ev && ev.id !== undefined) {
        waiting.get(ev.id)?.(ev);
        waiting.delete(ev.id);
      }
      emit();
    };
  }
  return worker;
}

type Asked = Extract<SpellRequest, { id: number }>;
type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

function ask(req: DistributiveOmit<Asked, "id">): Promise<SpellEvent> {
  const id = ++seq;
  return new Promise((res) => {
    waiting.set(id, res);
    w().postMessage({ ...req, id } as SpellRequest);
  });
}

/** Words worth checking: letters (and inner apostrophes), not all-caps acronyms or single letters. */
export function wordsIn(text: string): { word: string; start: number }[] {
  const out: { word: string; start: number }[] = [];
  for (const m of text.matchAll(/[A-Za-zÀ-ɏ]+(?:['’][A-Za-z]+)*/g)) {
    const word = m[0];
    if (word.length < 2 || (word.length <= 5 && word === word.toUpperCase())) continue;
    out.push({ word: word.replace(/’/g, "'"), start: m.index! });
  }
  return out;
}

/** Returns the set of misspelled words in `words`, using a cache. */
export async function misspelled(words: string[]): Promise<Set<string>> {
  const fresh = [...new Set(words)].filter((x) => !known.has(x));
  if (fresh.length) {
    const ev = await ask({ type: "check", words: fresh });
    if (ev.type === "checked") {
      const wrong = new Set(ev.wrong);
      for (const x of fresh) known.set(x, !wrong.has(x));
    }
  }
  return new Set(words.filter((x) => known.get(x) === false && !ignored.has(x)));
}

export async function suggestions(word: string, before: string, after: string): Promise<{ list: string[]; ranked: boolean }> {
  const ev = await ask({ type: "suggest", word, before, after });
  return ev.type === "suggested" ? { list: ev.list, ranked: ev.ranked } : { list: [], ranked: false };
}

export function ignoreWord(word: string) {
  ignored.add(word);
  emit();
}

export function addWord(word: string) {
  known.set(word, true);
  w().postMessage({ type: "add", word } satisfies SpellRequest);
  emit();
}

export function loadSpellModel() {
  if (model.status === "loading" || model.status === "ready") return;
  model = { ...model, status: "loading", loaded: 0 };
  emit();
  w().postMessage({ type: "load-model" } satisfies SpellRequest);
}

export const spellModelInfo = MODELS.albert;
export const getModelState = () => model;
export function subscribeSpell(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
