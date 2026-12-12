"use client";

import { Cpu, Download, HardDriveDownload, ShieldCheck, Trash2, Zap } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBytes } from "@/lib/files";
import { MODELS, downloadBytes, type Device, type ModelKey } from "@/lib/ai/models";
import { AiSession, clearModelCache, isModelCached } from "@/lib/ai/session";
import { ERROR_MESSAGES, toToolError, type ToolError } from "@/lib/errors";
import styles from "./ModelGate.module.css";

export type GateState = "checking" | "consent" | "downloading" | "ready" | "error";

export interface AiModels {
  state: GateState;
  device: Device;
  cached: boolean;
  progress: { loaded: number; total: number };
  error: ToolError | null;
  /** Returns a loaded session; call from event handlers or effects, not during render. */
  session: (key: ModelKey) => AiSession | undefined;
  start: () => void;
  cancel: () => void;
}

/** Owns AI sessions for a tool: device check, cache check, consent, download, cancel. */
export function useAiModels(keys: ModelKey[]): AiModels {
  const [state, setState] = useState<GateState>("checking");
  const [device, setDevice] = useState<Device>("wasm");
  const [cached, setCached] = useState(false);
  const [progress, setProgress] = useState({ loaded: 0, total: 0 });
  const [error, setError] = useState<ToolError | null>(null);
  const sessions = useRef<Partial<Record<ModelKey, AiSession>>>({});
  const keyList = keys.join(",");

  const fresh = useCallback(() => {
    for (const s of Object.values(sessions.current)) s?.dispose();
    sessions.current = Object.fromEntries(keyList.split(",").map((k) => [k, new AiSession(k as ModelKey)]));
  }, [keyList]);

  useEffect(() => {
    let live = true;
    fresh();
    (async () => {
      const first = sessions.current[keyList.split(",")[0] as ModelKey]!;
      const list = keyList.split(",") as ModelKey[];
      // WebGPU only when every model has a WebGPU build (Whisper and ALBERT ship one variant).
      const gpu = list.every((k) => MODELS[k].variants.webgpu) && (await first.probe());
      const d: Device = gpu ? "webgpu" : "wasm";
      const all = await Promise.all(keyList.split(",").map((k) => isModelCached(k as ModelKey, d)));
      if (!live) return;
      setDevice(d);
      setCached(all.every(Boolean));
      setState("consent");
    })().catch(() => live && setState("consent"));
    return () => {
      live = false;
      for (const s of Object.values(sessions.current)) s?.dispose();
      sessions.current = {};
    };
  }, [fresh, keyList]);

  const start = useCallback(() => {
    const list = keyList.split(",") as ModelKey[];
    const totals = list.map((k) => downloadBytes(k, device));
    const done: number[] = list.map(() => 0);
    setState("downloading");
    setError(null);
    setProgress({ loaded: 0, total: totals.reduce((a, b) => a + b, 0) });
    (async () => {
      try {
        for (let i = 0; i < list.length; i++) {
          await sessions.current[list[i]]!.load(device, (loaded, total) => {
            done[i] = Math.min(loaded, total || totals[i]);
            setProgress({ loaded: done.reduce((a, b) => a + b, 0), total: totals.reduce((a, b) => a + b, 0) });
          });
          done[i] = totals[i];
        }
        setCached(true);
        setState("ready");
      } catch (e) {
        const te = toToolError(e);
        if (te.code === "CANCELLED") return;
        setError(te);
        setState("error");
        fresh();
      }
    })();
  }, [device, keyList, fresh]);

  const cancel = useCallback(() => {
    fresh();
    setState("consent");
  }, [fresh]);

  const session = useCallback((key: ModelKey) => sessions.current[key], []);
  return { state, device, cached, progress, error, session, start, cancel };
}

function riskyDevice(): boolean {
  if (typeof window === "undefined") return false;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const phone = window.matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 700;
  return phone || (typeof mem === "number" && mem < 4);
}

export function ModelGate({ ai, keys, purpose, subject = "Your document", note = "AI output can be wrong. Check important details against the document." }: {
  ai: AiModels;
  keys: ModelKey[];
  purpose: string;
  /** What stays on the device, e.g. "Your voice". */
  subject?: string;
  note?: string;
}) {
  const [accept, setAccept] = useState(false);
  const [risky] = useState(riskyDevice);
  const [cleared, setCleared] = useState<string | null>(null);
  const total = keys.reduce((s, k) => s + downloadBytes(k, ai.device), 0);

  if (ai.state === "checking") return <p className={styles.note}>Checking what this device supports…</p>;

  if (ai.state === "ready") {
    return (
      <p className={styles.ready} role="status">
        {ai.device === "webgpu" ? <Zap size={16} aria-hidden="true" /> : <Cpu size={16} aria-hidden="true" />}
        Model ready, running on {ai.device === "webgpu" ? "your graphics processor (WebGPU)" : "your processor (slower)"}.
      </p>
    );
  }

  if (ai.state === "downloading") {
    const pct = ai.progress.total ? Math.min(100, Math.round((ai.progress.loaded / ai.progress.total) * 100)) : 0;
    return (
      <div className={styles.gate}>
        <p className={styles.title}>{ai.cached ? "Loading the model from this browser…" : "Downloading the model…"}</p>
        <div className={styles.bar} role="progressbar" aria-label="Model download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className={`${styles.note} num`} role="status">
          {formatBytes(ai.progress.loaded)} of {formatBytes(ai.progress.total)} ({pct}%). Preparing the model can take a minute after the download finishes.
        </p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={ai.cancel}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className={styles.gate}>
      <p className={styles.title}>
        <HardDriveDownload size={18} aria-hidden="true" /> {purpose} uses an AI model that runs on this device
      </p>
      <dl className={styles.facts}>
        {keys.map((k) => (
          <div key={k}>
            <dt>{MODELS[k].displayName}</dt>
            <dd>
              {MODELS[k].license} · <span className="num">{formatBytes(downloadBytes(k, ai.device))}</span>
            </dd>
          </div>
        ))}
        <div>
          <dt>Runs on</dt>
          <dd>{ai.device === "webgpu" ? "Graphics processor (WebGPU)" : "Processor (WebAssembly). Slower; expect a few words per second."}</dd>
        </div>
      </dl>
      <p className={styles.privacy}>
        <ShieldCheck size={16} aria-hidden="true" />
        {ai.cached
          ? `Already downloaded to this browser. ${subject} is never sent anywhere.`
          : `The model (${formatBytes(total)}) is downloaded once from huggingface.co and kept in this browser for next time. ${subject} is never sent anywhere.`}
      </p>
      {risky && (
        <label className="check">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          This device may not have enough memory. Try anyway.
        </label>
      )}
      {ai.state === "error" && ai.error && (
        <p className="field-error" role="alert">
          {ai.error.detail ?? ERROR_MESSAGES[ai.error.code].body}
        </p>
      )}
      <div className={styles.actions}>
        <button type="button" className="btn btn-primary" onClick={ai.start} disabled={risky && !accept}>
          <Download size={18} aria-hidden="true" /> {ai.cached ? "Load model" : `Download ${formatBytes(total)} and start`}
        </button>
        {ai.cached && (
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={async () => {
              await clearModelCache();
              setCleared("Downloaded models were removed from this browser.");
            }}
          >
            <Trash2 size={16} aria-hidden="true" /> Remove downloaded models
          </button>
        )}
      </div>
      {cleared && (
        <p className={styles.note} role="status">
          {cleared}
        </p>
      )}
      <p className={styles.note}>{note}</p>
    </div>
  );
}
