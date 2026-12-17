"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useModal } from "./useModal";
import { getState, useStudio } from "@/lib/studio/store";
import { makeTextEditable } from "@/lib/studio/reconstruct";
import { toToolError } from "@/lib/errors";
import styles from "./studio.module.css";

export function EditPdfText({ pageId, autoStart = false, onClose, onDone }: { pageId: string; autoStart?: boolean; onClose: () => void; onDone: (count: number, flattened: number) => void }) {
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
      const { objects, flattened } = await makeTextEditable(ids, setStage, abort.signal);
      if (alive.current) onDone(objects.length, flattened);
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
      <p>Studio turns the PDF’s text into editable lines and paragraphs. Text looks exactly as before until you change it; changed text uses the closest matching font, and paragraphs re-wrap as you type.</p>
      <p className="field-hint">Tip: you don’t need this dialog for one page. Just double-click any text on the page to start editing it.</p>
      <details className={styles.editLimits}>
        <summary>What can’t be edited yet</summary>
        <p>Scanned pages (pictures of text) need OCR, which isn’t available yet. Comments, highlights and form fields become part of the page’s picture (Undo brings them back), and links on an edited page become plain text.</p>
      </details>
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
