"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ToolError, toToolError } from "@/lib/errors";
import type { StageInfo } from "@/lib/jobs";

export interface ResultFile {
  name: string;
  mime: string;
  blob: Blob;
  url: string;
  size: number;
  pages?: number;
  thumb?: string;
  /** Extra facts to show, e.g. "Reduced by 34%". */
  facts?: string[];
}

export interface JobContext {
  signal: AbortSignal;
  stage: (s: StageInfo) => void;
}

export type JobPhase = "idle" | "processing" | "result" | "error";

export interface JobState {
  phase: JobPhase;
  stage: StageInfo | null;
  results: ResultFile[];
  error: ToolError | null;
  warnings: string[];
}

const INITIAL: JobState = { phase: "idle", stage: null, results: [], error: null, warnings: [] };

function releaseResults(results: ResultFile[]) {
  for (const r of results) {
    URL.revokeObjectURL(r.url);
    if (r.thumb) URL.revokeObjectURL(r.thumb);
  }
}

/**
 * Job state machine: idle → processing → result | error. Cancel and failures
 * return to a safe, editable state; a run counter drops stale completions.
 */
export function useJob() {
  const [state, setState] = useState<JobState>(INITIAL);
  const controller = useRef<AbortController | null>(null);
  const runId = useRef(0);
  const resultsRef = useRef<ResultFile[]>([]);

  const clearResults = useCallback(() => {
    releaseResults(resultsRef.current);
    resultsRef.current = [];
  }, []);

  useEffect(
    () => () => {
      controller.current?.abort();
      releaseResults(resultsRef.current);
    },
    [],
  );

  const run = useCallback(
    async (fn: (ctx: JobContext) => Promise<{ results: ResultFile[]; warnings?: string[] }>) => {
      controller.current?.abort();
      clearResults();
      const id = ++runId.current;
      const ac = new AbortController();
      controller.current = ac;
      setState({ phase: "processing", stage: { label: "Starting" }, results: [], error: null, warnings: [] });
      try {
        const { results, warnings = [] } = await fn({
          signal: ac.signal,
          stage: (s) => {
            if (runId.current === id && !ac.signal.aborted) setState((prev) => ({ ...prev, stage: s }));
          },
        });
        if (runId.current !== id || ac.signal.aborted) {
          releaseResults(results);
          return;
        }
        resultsRef.current = results;
        setState({ phase: "result", stage: null, results, error: null, warnings });
      } catch (err) {
        if (runId.current !== id) return;
        const e = toToolError(err);
        if (e.code === "CANCELLED") setState(INITIAL);
        else setState({ phase: "error", stage: null, results: [], error: e, warnings: [] });
      } finally {
        if (controller.current === ac) controller.current = null;
      }
    },
    [clearResults],
  );

  const cancel = useCallback(() => {
    controller.current?.abort();
    runId.current++;
    setState(INITIAL);
  }, []);

  const reset = useCallback(() => {
    controller.current?.abort();
    runId.current++;
    clearResults();
    setState(INITIAL);
  }, [clearResults]);

  return { state, run, cancel, reset };
}

export function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw new ToolError("CANCELLED");
}
