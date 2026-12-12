// Client for processing workers. Each job gets its own worker, which is
// terminated on completion or cancel so memory is released promptly.
import { ToolError } from "./errors";
import type { JobEvent, JobOutput, JobRequest } from "@/engines/protocol";

export interface StageInfo {
  label: string;
  completed?: number;
  total?: number;
}

export interface RunOptions {
  onStage?: (s: StageInfo) => void;
  signal?: AbortSignal;
}

let counter = 0;
export function newJobId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter}`;
}

export function createPdfWorker(): Worker {
  return new Worker(new URL("../workers/pdf.worker.ts", import.meta.url), { type: "module", name: "playpdf-pdf" });
}

export function createQpdfWorker(): Worker {
  return new Worker(new URL("../workers/qpdf.worker.ts", import.meta.url), { type: "module", name: "playpdf-qpdf" });
}

/** QPDF jobs: encrypt, decrypt, optimize, repair. */
export function runQpdfJob<O>(tool: string, input: ArrayBuffer, options: O, run: RunOptions = {}) {
  return runWorkerJob(createQpdfWorker, tool, [input], options, run).then((outs) => outs[0]);
}

export function runPdfJob<O>(tool: string, inputs: ArrayBuffer[], options: O, run: RunOptions = {}): Promise<JobOutput[]> {
  return runWorkerJob(createPdfWorker, tool, inputs, options, run);
}

export function runWorkerJob<O>(
  factory: () => Worker,
  tool: string,
  inputs: ArrayBuffer[],
  options: O,
  { onStage, signal }: RunOptions = {},
): Promise<JobOutput[]> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new ToolError("CANCELLED"));
    let worker: Worker;
    try {
      worker = factory();
    } catch {
      return reject(new ToolError("ENGINE_INIT"));
    }
    const id = newJobId();
    const cleanup = () => {
      worker.terminate();
      signal?.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(new ToolError("CANCELLED"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = (e: MessageEvent<JobEvent>) => {
      const ev = e.data;
      if (ev.id !== id) return; // stale message from a previous job
      if (ev.type === "stage") onStage?.({ label: ev.label, completed: ev.completed, total: ev.total });
      else if (ev.type === "done") {
        cleanup();
        resolve(ev.outputs);
      } else if (ev.type === "error") {
        cleanup();
        reject(new ToolError(ev.code, ev.detail));
      }
    };
    worker.onerror = (e) => {
      e.preventDefault();
      cleanup();
      reject(new ToolError("ENGINE_INIT"));
    };
    worker.onmessageerror = () => {
      cleanup();
      reject(new ToolError("UNKNOWN"));
    };
    const req: JobRequest<O> = { id, tool, inputs, options };
    try {
      worker.postMessage(req, inputs);
    } catch {
      cleanup();
      reject(new ToolError("OOM"));
    }
  });
}
