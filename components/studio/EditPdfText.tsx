"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useModal } from "./useModal";
import { getState, useStudio } from "@/lib/studio/store";
import { makeTextEditable } from "@/lib/studio/reconstruct";
import { toToolError } from "@/lib/errors";
import styles from "./studio.module.css";

export function EditPdfText({ pageId, autoStart = false, onClose, onDone }: { pageId: string; autoStart?: boolean; onClose: () => void; onDone: (count: number) => void }) {
  const pages = useStudio((s) => s.pages);
  const [scope, setScope] = useState("page");
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const alive = useRef(true);
  const id = useId();
  useModal(dialog);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; controller.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!autoStart) return;
    const timer = window.setTimeout(() => startButton.current?.click(), 0);
    return () => window.clearTimeout(timer);
  }, [autoStart]);
  async function run() {
    const abort = new AbortController();
    controller.current = abort;
    setError("");
    setStage("Reading PDF text");
    try {
      const ids = scope === "all" ? getState().pages.map((p) => p.id) : [pageId];
      const count = await makeTextEditable(ids, setStage, abort.signal);
      if (alive.current) onDone(count);
    } catch (e) {
      if (!alive.current) return;
      const err = toToolError(e);
      if (abort.signal.aborted || err.code === "CANCELLED") setError("Conversion cancelled. Your document is unchanged.");
      else setError(err.detail ?? "This page could not be converted. Your document is unchanged.");
    } finally {
      if (alive.current) setStage("");
    }
  }
  return <div className={styles.dialogBackdrop}>
    <div ref={dialog} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onKeyDown={(e) => {
      e.stopPropagation();
      if (e.key === "Escape") { if (stage) controller.current?.abort(); else onClose(); }
    }}>
      <h2 id={`${id}-title`} className={styles.dialogTitle}>Edit existing PDF text</h2>
      <p>Turn the page’s existing text into editable text boxes. Then double-click any text to change it, or select a box to move, format or delete it.</p>
      <p className="note note-warning">Original text keeps its appearance until you change it. Edited text uses Studio’s fonts and may need a spacing adjustment. Links become plain text. Pages with forms or annotations must be flattened first. Scanned pages need OCR and cannot be converted yet.</p>
      {!autoStart && <><label className="field-label" htmlFor={`${id}-scope`}>Pages to convert</label>
      <select id={`${id}-scope`} className="select" value={scope} disabled={!!stage} onChange={(e) => setScope(e.target.value)}>
        <option value="page">Current page</option>
        <option value="all">All imported pages ({pages.filter((p) => p.docId).length})</option>
      </select></>}
      <p className="field-hint">Your original file stays unchanged. Undo restores the original pages in Studio.</p>
      {scope === "all" && <p className="field-hint">Pages without visible selectable text are kept unchanged.</p>}
      {stage && <p role="status">{stage}…</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className={styles.dialogActions}>
        <button type="button" className="btn btn-quiet" onClick={() => { if (stage) controller.current?.abort(); else onClose(); }}>{stage ? "Cancel conversion" : "Cancel"}</button>
        <button ref={startButton} type="button" className="btn btn-primary" disabled={!!stage} onClick={() => void run()}>Make text editable</button>
      </div>
    </div>
  </div>;
}
