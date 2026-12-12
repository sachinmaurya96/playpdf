"use client";

// The Export dialog: format, pages, compression, metadata, password and resolution.
// Loaded only when it's opened.
import { Download, ShieldCheck } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { downloadBlob } from "@/lib/download";
import { ERROR_MESSAGES, toToolError } from "@/lib/errors";
import { formatBytes } from "@/lib/files";
import { getState, markSaved, useStudio } from "@/lib/studio/store";
import type { ExportFormat } from "@/lib/studio/export";
import { useModal } from "./useModal";
import styles from "./studio.module.css";

export function ExportDialog({ preset, onClose }: { preset: ExportFormat; onClose: () => void }) {
  const pages = useStudio((s) => s.pages);
  const selectedPages = useStudio((s) => s.selectedPages);
  const name = useStudio((s) => s.name);
  const [format, setFormat] = useState<ExportFormat>(preset);
  const [scope, setScope] = useState<"all" | "selected">("all");
  const [file, setFile] = useState(name);
  const [meta, setMeta] = useState(false);
  const [compress, setCompress] = useState<"none" | "lossless" | "images">("none");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [dpi, setDpi] = useState(150);
  const [stage, setStage] = useState<string | null>(null);
  const [done, setDone] = useState<{ name: string; size: number; facts: string[]; url: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useModal(box);
  const id = useId();
  const isPdf = format === "pdf" || format === "pdf-pages";
  const mismatch = pw && pw !== pw2;
  useEffect(() => () => { if (done) URL.revokeObjectURL(done.url); }, [done]);

  async function run() {
    setErr(null);
    setDone(null);
    const ac = new AbortController();
    ctrl.current = ac;
    const { exportDocument } = await import("@/lib/studio/export");
    const { sanitizeFilename } = await import("@/lib/files");
    const st = getState();
    const ids = scope === "selected" && selectedPages.length ? st.pages.filter((p) => selectedPages.includes(p.id)).map((p) => p.id) : st.pages.map((p) => p.id);
    try {
      const r = await exportDocument(st, { format, pageIds: ids, removeMetadata: meta, compress, password: format === "pdf" ? pw : "", dpi }, sanitizeFilename(file, "document"), (s) => setStage(s.label), ac.signal);
      downloadBlob(r.blob, r.name);
      setDone({ name: r.name, size: r.blob.size, facts: r.facts, url: URL.createObjectURL(r.blob) });
      // Saved only when the whole document, exactly as it is now, went into the PDF.
      const now = getState();
      if (format === "pdf" && ids.length === st.pages.length && now.pages === st.pages && now.objects === st.objects) markSaved();
    } catch (e) {
      const te = toToolError(e);
      if (te.code !== "CANCELLED") setErr(te.detail ?? `${ERROR_MESSAGES[te.code].title}. ${ERROR_MESSAGES[te.code].body}`);
    } finally {
      setStage(null);
      setPw("");
      setPw2("");
    }
  }

  return (
    <div className={styles.dialogBackdrop} onKeyDown={(e) => e.key === "Escape" && !stage && onClose()}>
      <div ref={box} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
        <h2 id={`${id}-t`} className={styles.dialogTitle}>Export</h2>
        <div className={styles.formGrid}>
          <label htmlFor={`${id}-f`} className="field-label">Format</label>
          <select id={`${id}-f`} className="select" value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)} autoFocus>
            <option value="pdf">PDF document</option>
            <option value="pdf-pages">One PDF per page (ZIP)</option>
            <option value="jpg">JPG images</option>
            <option value="png">PNG images</option>
            <option value="txt">Plain text</option>
            <option value="md">Markdown</option>
            <option value="json">JSON (text with positions)</option>
          </select>
          <label htmlFor={`${id}-n`} className="field-label">File name</label>
          <input id={`${id}-n`} className="input" value={file} onChange={(e) => setFile(e.target.value)} />
          <span className="field-label">Pages</span>
          <span className="choice-row">
            <label className="choice"><input type="radio" name={`${id}-s`} checked={scope === "all"} onChange={() => setScope("all")} /><span>All ({pages.length})</span></label>
            <label className="choice"><input type="radio" name={`${id}-s`} checked={scope === "selected"} disabled={!selectedPages.length} onChange={() => setScope("selected")} /><span>Selected ({selectedPages.length})</span></label>
          </span>
          {isPdf && (
            <>
              <label htmlFor={`${id}-c`} className="field-label">Compression</label>
              <select id={`${id}-c`} className="select" value={compress} onChange={(e) => setCompress(e.target.value as typeof compress)}>
                <option value="none">None</option>
                <option value="lossless">Lossless</option>
                <option value="images">Recompress images</option>
              </select>
              <span />
              <label className="check"><input type="checkbox" checked={meta} onChange={(e) => setMeta(e.target.checked)} /> Remove metadata (author, title, software)</label>
            </>
          )}
          {format === "pdf" && (
            <>
              <label htmlFor={`${id}-p`} className="field-label">Password (optional)</label>
              <input id={`${id}-p`} type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
              {pw && (
                <>
                  <label htmlFor={`${id}-p2`} className="field-label">Confirm password</label>
                  <input id={`${id}-p2`} type="password" className="input" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" aria-invalid={mismatch ? true : undefined} />
                </>
              )}
            </>
          )}
          {(format === "jpg" || format === "png") && (
            <>
              <label htmlFor={`${id}-d`} className="field-label">Resolution</label>
              <select id={`${id}-d`} className="select" value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
                <option value={72}>72 dpi</option><option value={150}>150 dpi</option><option value={300}>300 dpi</option>
              </select>
            </>
          )}
        </div>
        {mismatch && <p className="field-error">The passwords don&apos;t match.</p>}
        {stage && <p className={styles.dialogStage} role="status">{stage}…</p>}
        {err && <p className="field-error" role="alert">{err}</p>}
        {done && (
          <div className="note note-privacy" role="status">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Saved {done.name}</strong> ({formatBytes(done.size)}). {done.facts.join(". ")}
              {done.name.endsWith(".pdf") && (
                <div><a href={done.url} target="_blank" rel="noopener noreferrer">Open to print or preview</a></div>
              )}
            </div>
          </div>
        )}
        <div className={styles.dialogActions}>
          {stage ? (
            <button type="button" className="btn btn-secondary" onClick={() => ctrl.current?.abort()}>Cancel</button>
          ) : (
            <button type="button" className="btn btn-quiet" onClick={onClose}>Close</button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => void run()} disabled={!!stage || !!mismatch || (!!pw && !pw2)}>
            <Download size={16} aria-hidden="true" /> {stage ? "Exporting…" : "Export"}
          </button>
        </div>
        <p className="field-hint">Exported files are created on this device. Your original file is never changed.</p>
      </div>
    </div>
  );
}
