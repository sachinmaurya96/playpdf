// Message protocol between the UI and processing workers.

import type { ErrorCode } from "@/lib/errors";

export interface JobRequest<O = unknown> {
  id: string;
  tool: string;
  inputs: ArrayBuffer[];
  options: O;
}

export interface JobOutput {
  bytes: ArrayBuffer;
  mime: string;
  /** Short machine label (e.g. "part-1"); the UI builds the filename. */
  label?: string;
}

export type JobEvent =
  | { id: string; type: "stage"; label: string; completed?: number; total?: number }
  | { id: string; type: "done"; outputs: JobOutput[]; warnings: string[] }
  | { id: string; type: "error"; code: ErrorCode; detail?: string };

/** A JobEvent without its id (distributes over the union). */
export type JobEventBody = JobEvent extends infer E ? (E extends JobEvent ? Omit<E, "id"> : never) : never;
