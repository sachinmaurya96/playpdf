// Main-thread client for the AI worker. One session = one worker holding one
// loaded model. Cancelling or disposing terminates the worker.
import type { AiEvent, AiRequest } from "@/workers/ai.worker";
import { ToolError } from "../errors";
import { MODELS, MODEL_CACHE, modelFileUrl, type Device, type ModelKey } from "./models";

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;
type Pending = { resolve: (e: AiEvent & { type: "result" }) => void; reject: (e: Error) => void; onToken?: (t: string) => void };

export class AiSession {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private onProgress?: (loaded: number, total: number) => void;
  private loadWaiter: { resolve: (d: Device) => void; reject: (e: Error) => void } | null = null;
  private probeWaiter: ((gpu: boolean) => void) | null = null;
  device: Device | null = null;

  constructor(readonly model: ModelKey) {
    this.worker = new Worker(new URL("../../workers/ai.worker.ts", import.meta.url), { type: "module", name: "playpdf-ai" });
    this.worker.onmessage = (e: MessageEvent<AiEvent>) => this.handle(e.data);
    this.worker.onerror = (e) => {
      e.preventDefault();
      this.failAll(new ToolError("ENGINE_INIT"));
    };
  }

  private failAll(err: Error) {
    this.loadWaiter?.reject(err);
    this.loadWaiter = null;
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
  }

  private handle(ev: AiEvent) {
    if (ev.type === "probe") this.probeWaiter?.(ev.webgpu);
    else if (ev.type === "progress") this.onProgress?.(ev.loaded, ev.total);
    else if (ev.type === "ready") {
      this.device = ev.device;
      this.loadWaiter?.resolve(ev.device);
      this.loadWaiter = null;
    } else if (ev.type === "token") this.pending.get(ev.id)?.onToken?.(ev.text);
    else if (ev.type === "result") {
      this.pending.get(ev.id)?.resolve(ev);
      this.pending.delete(ev.id);
    } else if (ev.type === "error") {
      const err =
        ev.code === "NETWORK"
          ? new ToolError("ENGINE_INIT", "The model couldn't be downloaded. Check your connection and try again.")
          : ev.code === "OOM"
            ? new ToolError("OOM")
            : ev.code === "UNSUPPORTED"
              ? new ToolError("UNSUPPORTED", "This model can't run on this device.")
              : new ToolError("ENGINE_INIT", "The AI model couldn't start on this device.");
      if (ev.id !== undefined && this.pending.has(ev.id)) {
        this.pending.get(ev.id)!.reject(err);
        this.pending.delete(ev.id);
      } else this.failAll(err);
    }
  }

  private send(req: AiRequest, transfer: Transferable[] = []) {
    this.worker.postMessage(req, transfer);
  }

  /** Whether WebGPU with fp16 shaders is available in a worker on this device. */
  probe(): Promise<boolean> {
    return new Promise((resolve) => {
      this.probeWaiter = resolve;
      this.send({ type: "probe" });
    });
  }

  load(device: Device, onProgress?: (loaded: number, total: number) => void): Promise<Device> {
    this.onProgress = onProgress;
    return new Promise((resolve, reject) => {
      this.loadWaiter = { resolve, reject };
      this.send({ type: "load", model: this.model, device });
    });
  }

  private request(req: WithoutId<Extract<AiRequest, { id: number }>>, onToken?: (t: string) => void, transfer: Transferable[] = []) {
    const id = this.nextId++;
    return new Promise<AiEvent & { type: "result" }>((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onToken });
      this.send({ ...req, id } as AiRequest, transfer);
    });
  }

  /** Speech to text for 16 kHz mono samples. The samples are handed to the worker, not copied. */
  async transcribe(audio: Float32Array, language: string | null): Promise<string> {
    return (await this.request({ type: "transcribe", audio, language }, undefined, [audio.buffer])).text ?? "";
  }

  async generate(messages: { role: "system" | "user" | "assistant"; content: string }[], maxNewTokens: number, onToken?: (t: string) => void) {
    return (await this.request({ type: "generate", messages, maxNewTokens }, onToken)).text ?? "";
  }

  async embed(texts: string[]): Promise<number[][]> {
    return (await this.request({ type: "embed", texts })).vectors ?? [];
  }

  async countTokens(text: string): Promise<number> {
    return (await this.request({ type: "count", text })).count ?? 0;
  }

  /** Stops the current generation at the next token; partial text is returned. */
  interrupt() {
    this.send({ type: "interrupt" });
  }

  dispose() {
    this.worker.terminate();
    this.failAll(new ToolError("CANCELLED"));
  }
}

/** Whether all files for a model variant are already in the local model cache. */
export async function isModelCached(key: ModelKey, device: Device): Promise<boolean> {
  try {
    if (typeof caches === "undefined") return false;
    const cache = await caches.open(MODEL_CACHE);
    const files = MODELS[key].variants[device]?.files ?? [];
    for (const f of files) {
      if (!(await cache.match(modelFileUrl(key, f.path)))) return false;
    }
    return files.length > 0;
  } catch {
    return false;
  }
}

/** Removes every downloaded model. Returns true if a cache existed. */
export async function clearModelCache(): Promise<boolean> {
  try {
    return typeof caches !== "undefined" && (await caches.delete(MODEL_CACHE));
  } catch {
    return false;
  }
}

export function webgpuLikely(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}
