"use client";

import { PenLine, RefreshCw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { handToStudio } from "@/lib/studio/handoff";
import { useEffect, useId, useState } from "react";
import { formatBytes, plural, stripExtension } from "@/lib/files";
import { currentBudget } from "@/lib/limits";
import { sniffFile } from "@/lib/files";
import type { ToolDef } from "@/lib/catalog";
import { usePdfDoc, docErrorMessage, type PdfDocHandle } from "./usePdfDoc";
import { useJob, type JobContext, type ResultFile } from "./useJob";
import { Thumb } from "./PageGrid";
import {
  Dropzone, ErrorPanel, Panel, PrivacyNote, ProgressPanel, ResultPanel, RunButton, WorkspaceLayout,
} from "./Workspace";
import styles from "./SinglePdfTool.module.css";

export interface SingleCtx {
  file: File;
  pdf: PdfDocHandle;
  pageCount: number;
  baseName: string;
}

export interface SinglePdfToolProps {
  related: ToolDef[];
  settingsTitle: string;
  runLabel: string;
  progressTitle: string;
  resultTitle: string | ((results: ResultFile[]) => string);
  resultNote?: React.ReactNode | ((results: ResultFile[]) => React.ReactNode);
  zipName?: (ctx: SingleCtx) => string;
  dropTitle?: string;
  /** Main area below the file summary, e.g. a page grid. */
  main?: (ctx: SingleCtx, busy: boolean) => React.ReactNode;
  settings: (ctx: SingleCtx | null, busy: boolean) => React.ReactNode;
  blocked: (ctx: SingleCtx) => string | null;
  run: (ctx: SingleCtx, job: JobContext) => Promise<{ results: ResultFile[]; warnings?: string[] }>;
  /** Called when the file changes, to reset tool options. */
  onFileChange?: () => void;
  /** Receives the selected file (or null). */
  onFile?: (file: File | null) => void;
  /** Called with the page count once a PDF is open (0 when cleared). */
  onPageCount?: (count: number) => void;
  runHint?: string;
  privacyText?: string;
  /** Open the file with PDF.js for previews (default true). Off for tools that accept encrypted files. */
  preview?: boolean;
}

/** Workspace scaffold for tools that take one PDF. */
export function SinglePdfTool(p: SinglePdfToolProps) {
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const preview = p.preview !== false;
  const pdf = usePdfDoc(preview ? file : null);
  const { state, run, cancel, reset } = useJob();
  const busy = state.phase === "processing";
  const headingId = useId();
  const budget = currentBudget();
  const router = useRouter();
  const { onFileChange, onPageCount, onFile } = p;

  useEffect(() => {
    onFileChange?.();
    onFile?.(file);
  }, [file, onFileChange, onFile]);

  useEffect(() => {
    onPageCount?.(pdf.pageCount);
  }, [pdf.pageCount, onPageCount]);

  async function choose(files: File[]) {
    const f = files[0];
    if (!f) return;
    if ((await sniffFile(f)) !== "pdf") {
      setNotice(`“${f.name}” isn't a PDF.`);
      return;
    }
    if (f.size > budget.totalMiB * 1024 * 1024) {
      setNotice(`“${f.name}” is larger than ${budget.totalMiB} MB, the limit on this device.`);
      return;
    }
    setNotice(null);
    reset();
    setFile(f);
  }

  function clearAll() {
    reset();
    setFile(null);
    setNotice(null);
  }

  const ctx: SingleCtx | null =
    file && (pdf.doc || !preview) ? { file, pdf, pageCount: pdf.pageCount, baseName: stripExtension(file.name) || "document" } : null;
  const tooManyPages = ctx && ctx.pageCount > budget.pages ? `This PDF has ${ctx.pageCount} pages; the limit on this device is ${budget.pages}.` : null;

  const blocked = !file
    ? "Choose a PDF first."
    : !preview
      ? ctx && p.blocked(ctx)
      : pdf.loading
      ? "Reading the PDF…"
      : pdf.error
        ? "Choose a different PDF."
        : tooManyPages ?? (ctx ? p.blocked(ctx) : "Reading the PDF…");

  function start() {
    if (!ctx || blocked) return;
    const c = ctx;
    void run((job) => p.run(c, job));
  }

  if (state.phase === "result" && ctx) {
    const title = typeof p.resultTitle === "function" ? p.resultTitle(state.results) : p.resultTitle;
    return (
      <Panel>
        <ResultPanel
          title={title}
          results={state.results}
          warnings={state.warnings}
          onReset={clearAll}
          onBack={reset}
          related={p.related}
          zipName={p.zipName?.(ctx)}
          note={typeof p.resultNote === "function" ? p.resultNote(state.results) : p.resultNote}
        />
      </Panel>
    );
  }

  return (
    <WorkspaceLayout
      busy={busy}
      main={
        <Panel title={file ? "Selected file" : undefined} titleId={headingId}>
          {file ? (
            <>
              <div className={styles.fileRow}>
                <span className={styles.thumb} aria-hidden="true">
                  {pdf.doc ? <Thumb pdf={pdf} source={0} rotation={0} /> : <span className={styles.blank} />}
                </span>
                <div className={styles.info}>
                  <p className={styles.name} title={file.name}>
                    {file.name}
                  </p>
                  <p className={`${styles.meta} num`}>
                    {pdf.loading ? "Reading…" : pdf.doc ? `${plural(pdf.pageCount, "page")} · ${formatBytes(file.size)}` : formatBytes(file.size)}
                  </p>
                </div>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm"
                    disabled={busy}
                    onClick={() => {
                      handToStudio(file);
                      router.push("/studio/");
                    }}
                    title="Open this file in PlayPDF Studio without choosing it again"
                  >
                    <PenLine size={16} aria-hidden="true" /> Edit in Studio
                  </button>
                  <ReplaceButton disabled={busy} onFiles={choose} />
                  <button type="button" className="icon-btn icon-btn-sm" onClick={clearAll} disabled={busy} aria-label={`Remove ${file.name}`} title="Remove">
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>
              </div>
              {pdf.error && (
                <p className="note note-danger" role="alert">
                  {docErrorMessage(pdf.error)}
                </p>
              )}
              {tooManyPages && (
                <p className="note note-warning" role="alert">
                  {tooManyPages}
                </p>
              )}
              {ctx && p.main?.(ctx, busy)}
            </>
          ) : (
            <Dropzone
              accept="application/pdf,.pdf"
              onFiles={choose}
              title={p.dropTitle ?? "Choose a PDF"}
              buttonLabel="Choose PDF file"
              hint={
                <>
                  Or drop it here. Up to {budget.totalMiB} MB and {budget.pages} pages. The file is read on this device.
                </>
              }
            />
          )}
          {notice && (
            <p className="field-error" role="alert">
              {notice}
            </p>
          )}
        </Panel>
      }
      side={
        <Panel title={p.settingsTitle} titleId={`${headingId}-s`}>
          {busy ? (
            <ProgressPanel title={p.progressTitle} stage={state.stage} onCancel={cancel} />
          ) : (
            <>
              {state.phase === "error" && state.error && <ErrorPanel error={state.error} onRetry={start} onDismiss={reset} />}
              {p.settings(ctx, busy)}
              <PrivacyNote>{p.privacyText}</PrivacyNote>
              <RunButton label={p.runLabel} onClick={start} disabledReason={blocked} hint={p.runHint ?? "You'll be able to check the result before saving."} />
            </>
          )}
        </Panel>
      }
    />
  );
}

function ReplaceButton({ onFiles, disabled }: { onFiles: (f: File[]) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        className="btn btn-quiet btn-sm"
        disabled={disabled}
        onClick={() => (document.getElementById(id) as HTMLInputElement | null)?.click()}
      >
        <RefreshCw size={16} aria-hidden="true" /> Replace
      </button>
      <input
        id={id}
        type="file"
        accept="application/pdf,.pdf"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}
