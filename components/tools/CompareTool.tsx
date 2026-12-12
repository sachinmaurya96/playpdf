"use client";

// Compare PDF: page-by-page word diff and visual difference.
import { Download, Eye, X } from "lucide-react";
import { useId, useState } from "react";
import { formatBytes, plural, sniffFile } from "@/lib/files";
import { downloadBlob } from "@/lib/download";
import { currentBudget } from "@/lib/limits";
import { diffStats, diffWords, pixelDiff, words, type DiffOp } from "@/lib/diff";
import { usePdfDoc, docErrorMessage, type PdfDocHandle } from "@/components/workspace/usePdfDoc";
import { throwIfAborted, useJob } from "@/components/workspace/useJob";
import { Dropzone, ErrorPanel, Panel, PrivacyNote, ProgressPanel, RunButton, WorkspaceLayout } from "@/components/workspace/Workspace";
import styles from "./compare.module.css";
import type { ToolProps } from "./types";

interface PageResult {
  page: number;
  ops: DiffOp[];
  inserted: number;
  deleted: number;
  visual: number | null;
  missing?: "original" | "changed";
}

const VISUAL_WIDTH = 700;

async function pageText(pdf: PdfDocHandle, n: number): Promise<string> {
  const { pageLines } = await import("@/lib/text-extract");
  return (await pageLines(await pdf.doc!.getPage(n))).map((l) => l.text).join(" ");
}

async function pagePixels(pdf: PdfDocHandle, n: number, width: number) {
  const { renderPage } = await import("@/lib/pdfjs");
  const canvas = await renderPage(await pdf.doc!.getPage(n), { width, maxPixels: 2_000_000 });
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const out = { data, width: canvas.width, height: canvas.height };
  canvas.width = canvas.height = 0;
  return out;
}

function Slot({
  label,
  file,
  pdf,
  onFile,
  onClear,
  disabled,
}: {
  label: string;
  file: File | null;
  pdf: PdfDocHandle;
  onFile: (f: File[]) => void;
  onClear: () => void;
  disabled: boolean;
}) {
  return (
    <section className={styles.slot} aria-label={label}>
      <h3 className={styles.slotTitle}>{label}</h3>
      {file ? (
        <div className={styles.slotFile}>
          <div className={styles.slotInfo}>
            <p className={styles.slotName} title={file.name}>
              {file.name}
            </p>
            <p className="field-hint num">
              {pdf.loading ? "Reading…" : pdf.doc ? `${plural(pdf.pageCount, "page")} · ${formatBytes(file.size)}` : formatBytes(file.size)}
            </p>
            {pdf.error && <p className="field-error">{docErrorMessage(pdf.error)}</p>}
          </div>
          <button type="button" className="icon-btn icon-btn-sm" aria-label={`Remove ${label.toLowerCase()} file`} onClick={onClear} disabled={disabled}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <Dropzone accept="application/pdf,.pdf" compact onFiles={onFile} title={`Choose the ${label.toLowerCase()}`} buttonLabel="Choose PDF" hint="Read on this device." disabled={disabled} />
      )}
    </section>
  );
}

export default function CompareTool({ related }: ToolProps) {
  void related;
  const [a, setA] = useState<File | null>(null);
  const [b, setB] = useState<File | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [visual, setVisual] = useState(true);
  const [results, setResults] = useState<PageResult[] | null>(null);
  const pdfA = usePdfDoc(a);
  const pdfB = usePdfDoc(b);
  const { state, run, cancel, reset } = useJob();
  const busy = state.phase === "processing";
  const id = useId();
  const budget = currentBudget();

  async function pick(files: File[], set: (f: File) => void) {
    const f = files[0];
    if (!f) return;
    if ((await sniffFile(f)) !== "pdf") return setNotice(`“${f.name}” isn't a PDF.`);
    if (f.size > budget.totalMiB * 1024 * 1024) return setNotice(`“${f.name}” is larger than ${budget.totalMiB} MB.`);
    setNotice(null);
    setResults(null);
    reset();
    set(f);
  }

  const blocked = !a || !b ? "Choose both versions." : !pdfA.doc || !pdfB.doc ? (pdfA.error || pdfB.error ? "Choose PDFs that can be opened." : "Reading the files…") : null;

  function compare() {
    if (blocked) return;
    void run(async ({ signal, stage }) => {
      const total = Math.max(pdfA.pageCount, pdfB.pageCount);
      if (total > budget.pages) throw new Error("too many pages");
      const out: PageResult[] = [];
      for (let p = 1; p <= total; p++) {
        throwIfAborted(signal);
        stage({ label: `Comparing page ${p}`, completed: p - 1, total });
        if (p > pdfA.pageCount || p > pdfB.pageCount) {
          const side = p > pdfA.pageCount ? "original" : "changed";
          const text = await pageText(side === "original" ? pdfB : pdfA, p);
          out.push({ page: p, ops: [{ type: side === "original" ? "insert" : "delete", text }], inserted: 0, deleted: 0, visual: null, missing: side });
          continue;
        }
        const ops = diffWords(words(await pageText(pdfA, p)), words(await pageText(pdfB, p)));
        const st = diffStats(ops);
        let v: number | null = null;
        if (visual) {
          const [pa, pb] = [await pagePixels(pdfA, p, 300), await pagePixels(pdfB, p, 300)];
          v = pa.width === pb.width && pa.height === pb.height ? pixelDiff(pa.data, pb.data) : 1;
        }
        out.push({ page: p, ops, inserted: st.inserted, deleted: st.deleted, visual: v });
      }
      setResults(out);
      return { results: [] };
    });
  }

  const changed = results?.filter((r) => r.missing || r.inserted || r.deleted || (r.visual ?? 0) > 0.002) ?? [];

  function report() {
    if (!results) return;
    const lines = [`Comparison of “${a?.name}” (original) and “${b?.name}” (changed)`, ""];
    for (const r of changed) {
      lines.push(`--- Page ${r.page}${r.missing ? ` (only in the ${r.missing === "original" ? "changed" : "original"} file)` : ""}`);
      if (r.visual !== null) lines.push(`Visual difference: ${(r.visual * 100).toFixed(1)}% of the page`);
      for (const o of r.ops) if (o.type !== "equal") lines.push(`${o.type === "insert" ? "+" : "-"} ${o.text}`);
      lines.push("");
    }
    if (!changed.length) lines.push("No differences found.");
    downloadBlob(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }), "comparison-report.txt");
  }

  return (
    <WorkspaceLayout
      busy={busy}
      main={
        <Panel title="Documents" titleId={`${id}-docs`}>
          <div className={styles.slots}>
            <Slot label="Original" file={a} pdf={pdfA} onFile={(f) => void pick(f, setA)} onClear={() => { setA(null); setResults(null); }} disabled={busy} />
            <Slot label="Changed version" file={b} pdf={pdfB} onFile={(f) => void pick(f, setB)} onClear={() => { setB(null); setResults(null); }} disabled={busy} />
          </div>
          {notice && (
            <p className="field-error" role="alert">
              {notice}
            </p>
          )}
          {results && (
            <section className={styles.results} aria-labelledby={`${id}-res`}>
              <div className={styles.resHead}>
                <h3 id={`${id}-res`} className={styles.resTitle}>
                  {changed.length ? `${plural(changed.length, "page")} with differences` : "No differences found"}
                </h3>
                <p className="visually-hidden" role="status">
                  Comparison finished: {changed.length ? `${plural(changed.length, "page")} with differences` : "no differences found"}.
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={report}>
                  <Download size={16} aria-hidden="true" /> Download report
                </button>
              </div>
              {pdfA.pageCount !== pdfB.pageCount && (
                <p className="note note-warning">
                  The original has {plural(pdfA.pageCount, "page")} and the changed version has {plural(pdfB.pageCount, "page")}. Pages are compared by position, so an added or removed page shifts everything after it.
                </p>
              )}
              <ol className={styles.pages}>
                {changed.map((r) => (
                  <PageDiff key={r.page} r={r} pdfA={pdfA} pdfB={pdfB} />
                ))}
              </ol>
              <p className="field-hint">Matching text and appearance doesn&apos;t prove two files are identical inside (for example metadata or hidden content).</p>
            </section>
          )}
        </Panel>
      }
      side={
        <Panel title="Compare" titleId={`${id}-s`}>
          {busy ? (
            <ProgressPanel title="Comparing" stage={state.stage} onCancel={cancel} />
          ) : (
            <>
              {state.phase === "error" && state.error && <ErrorPanel error={state.error} onRetry={compare} onDismiss={reset} />}
              <label className="check">
                <input type="checkbox" checked={visual} onChange={(e) => setVisual(e.target.checked)} />
                Also compare how pages look
              </label>
              <p className="field-hint">Text is compared word by word. Visual comparison catches changes in images, layout and drawings.</p>
              <PrivacyNote />
              <RunButton label="Compare PDFs" onClick={compare} disabledReason={blocked} hint="Results appear beside the documents." />
            </>
          )}
        </Panel>
      }
    />
  );
}

function PageDiff({ r, pdfA, pdfB }: { r: PageResult; pdfA: PdfDocHandle; pdfB: PdfDocHandle }) {
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function showVisual() {
    setBusy(true);
    try {
      const [pa, pb] = [await pagePixels(pdfA, r.page, VISUAL_WIDTH), await pagePixels(pdfB, r.page, VISUAL_WIDTH)];
      if (pa.width !== pb.width || pa.height !== pb.height) return;
      const mask = new Uint8ClampedArray(pa.data.length);
      pixelDiff(pa.data, pb.data, 40, mask);
      const c = document.createElement("canvas");
      c.width = pa.width;
      c.height = pa.height;
      c.getContext("2d")!.putImageData(new ImageData(mask, pa.width, pa.height), 0, 0);
      setImg(c.toDataURL("image/png"));
    } finally {
      setBusy(false);
    }
  }
  const hasText = r.inserted || r.deleted || r.missing;
  return (
    <li className={styles.page}>
      <h4 className={styles.pageTitle}>
        Page {r.page}
        {r.missing && <span className="badge">Only in the {r.missing === "original" ? "changed version" : "original"}</span>}
      </h4>
      <p className="field-hint num">
        {r.missing ? "" : `${r.inserted} word${r.inserted === 1 ? "" : "s"} added, ${r.deleted} removed`}
        {r.visual !== null ? ` · ${(r.visual * 100).toFixed(1)}% of the page looks different` : ""}
      </p>
      {hasText ? (
        <p className={styles.diff}>
          {r.ops.map((o, i) =>
            o.type === "equal" ? (
              <span key={i}>{o.text.length > 160 ? `${o.text.slice(0, 70)} … ${o.text.slice(-70)}` : o.text} </span>
            ) : o.type === "insert" ? (
              <ins key={i}>
                <span className="visually-hidden">[added: </span>
                {o.text}
                <span className="visually-hidden">]</span>{" "}
              </ins>
            ) : (
              <del key={i}>
                <span className="visually-hidden">[removed: </span>
                {o.text}
                <span className="visually-hidden">]</span>{" "}
              </del>
            ),
          )}
        </p>
      ) : (
        <p className="field-hint">No text changes; the difference is visual.</p>
      )}
      {!r.missing && (
        <div>
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.visual} src={img} alt={`Areas that differ on page ${r.page}, highlighted in red`} />
          ) : (
            <button type="button" className="btn btn-quiet btn-sm" onClick={showVisual} disabled={busy}>
              <Eye size={16} aria-hidden="true" /> {busy ? "Rendering…" : "Show visual differences"}
            </button>
          )}
        </div>
      )}
    </li>
  );
}
