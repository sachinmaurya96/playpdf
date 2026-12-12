"use client";

// Compress PDF and Remove Metadata.
import { useCallback, useEffect, useState } from "react";
import { formatBytes, sanitizeFilename } from "@/lib/files";
import { currentBudget } from "@/lib/limits";
import { runPdfJob, runQpdfJob } from "@/lib/jobs";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { FilenameField } from "@/components/workspace/FilenameField";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted, type JobContext } from "@/components/workspace/useJob";
import type { MetadataReport } from "@/engines/pdf/metadata";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

type Mode = "lossless" | "images" | "raster";

const MODES: { id: Mode; title: string; body: string }[] = [
  { id: "lossless", title: "Lossless", body: "Repacks the file's structure. Nothing visible changes; savings are often small." },
  { id: "images", title: "Recompress images", body: "Re-saves photos and scans as JPG. Text stays sharp and selectable." },
  { id: "raster", title: "Maximum", body: "Turns every page into an image. Text can no longer be selected or searched; links and forms are lost." },
];

function sizeFact(before: number, after: number): string {
  const pct = Math.round((1 - after / before) * 100);
  if (after < before) return `${pct}% smaller (${formatBytes(before)} → ${formatBytes(after)})`;
  if (after === before) return "Same size as the original";
  return `${Math.round((after / before - 1) * 100)}% larger than the original (${formatBytes(before)} → ${formatBytes(after)})`;
}

export function CompressTool({ related }: ToolProps) {
  const [mode, setMode] = useState<Mode>("images");
  const [quality, setQuality] = useState(70);
  const [dpi, setDpi] = useState(120);
  const [name, setName] = useState<string | null>(null);
  const value = (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-compressed` : "compressed");
  const onFileChange = useCallback(() => setName(null), []);

  async function rasterize(ctx: SingleCtx, { signal, stage }: JobContext) {
    const { renderPage, canvasToBlob } = await import("@/lib/pdfjs");
    const budget = currentBudget();
    const images: ArrayBuffer[] = [];
    const pages: { width: number; height: number }[] = [];
    for (let i = 0; i < ctx.pageCount; i++) {
      throwIfAborted(signal);
      stage({ label: `Rendering page ${i + 1}`, completed: i, total: ctx.pageCount });
      const page = await ctx.pdf.doc!.getPage(i + 1);
      const vp = page.getViewport({ scale: 1 });
      pages.push({ width: vp.width, height: vp.height });
      const canvas = await renderPage(page, { scale: dpi / 72, maxPixels: budget.maxPagePixels });
      images.push(await (await canvasToBlob(canvas, "image/jpeg", quality / 100)).arrayBuffer());
      canvas.width = canvas.height = 0;
    }
    const [out] = await runPdfJob("images", images, { pageSize: "fit", orientation: "auto", margin: 0, pages }, { signal, onStage: stage });
    return out;
  }

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Compression"
      runLabel="Compress PDF"
      progressTitle="Compressing"
      resultTitle="Your compressed PDF is ready"
      dropTitle="Choose the PDF to compress"
      onFileChange={onFileChange}
      resultNote={mode === "raster" ? "Pages are now images: text can't be selected or searched, and links, forms and bookmarks are gone." : undefined}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <fieldset className={`choice-group ${styles.modeList}`} disabled={busy}>
              <legend className="field-label">Method</legend>
              {MODES.map((m) => (
                <label key={m.id} className={styles.modeOption}>
                  <input type="radio" name="compress-mode" checked={mode === m.id} onChange={() => setMode(m.id)} />
                  <span>
                    <strong>{m.title}</strong>
                    <span className="field-hint">{m.body}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {mode !== "lossless" && (
              <div className="field">
                <label htmlFor="cmp-q" className="field-label">
                  Image quality
                </label>
                <select id="cmp-q" className="select" value={quality} disabled={busy} onChange={(e) => setQuality(Number(e.target.value))}>
                  <option value={85}>High (larger file)</option>
                  <option value={70}>Medium</option>
                  <option value={50}>Low (smallest file)</option>
                </select>
              </div>
            )}
            {mode === "raster" && (
              <div className="field">
                <label htmlFor="cmp-dpi" className="field-label">
                  Page resolution
                </label>
                <select id="cmp-dpi" className="select" value={dpi} disabled={busy} onChange={(e) => setDpi(Number(e.target.value))}>
                  <option value={150}>150 dpi</option>
                  <option value={120}>120 dpi</option>
                  <option value={96}>96 dpi</option>
                </select>
              </div>
            )}
            <p className="field-hint">Results vary by document; there&apos;s no guaranteed reduction. You&apos;ll see the exact size before saving.</p>
            <FilenameField value={value(ctx)} onChange={setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => null}
      run={async (ctx, job) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(job.signal);
        const out =
          mode === "raster"
            ? await rasterize(ctx, job)
            : await runQpdfJob("optimize", bytes, { images: mode === "images", jpegQuality: quality }, { signal: job.signal, onStage: job.stage });
        job.stage({ label: "Checking the result" });
        const result = await finalizePdf(out, sanitizeFilename(value(ctx), "compressed", "pdf"), ctx.pageCount);
        result.facts = [sizeFact(ctx.file.size, result.size)];
        const warnings = result.size >= ctx.file.size ? ["This method didn't make the file smaller. Keep your original, or try another method."] : [];
        return { results: [result], warnings };
      }}
    />
  );
}

const LABELS: Record<string, string> = {
  Title: "Title", Author: "Author", Subject: "Subject", Keywords: "Keywords", Creator: "Created with",
  Producer: "PDF producer", CreationDate: "Created", ModDate: "Modified", Trapped: "Trapped",
};

function formatPdfDate(v: string): string {
  const m = /^D:(\d{4})(\d{2})?(\d{2})?/.exec(v);
  return m ? [m[1], m[2], m[3]].filter(Boolean).join("-") : v;
}

export function RemoveMetadataTool({ related }: ToolProps) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<MetadataReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [attachments, setAttachments] = useState(true);
  const [name, setName] = useState<string | null>(null);
  const value = (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-clean` : "clean");
  const onFileChange = useCallback(() => {
    setName(null);
    setReport(null);
    setFailed(false);
  }, []);

  useEffect(() => {
    if (!file) return;
    let live = true;
    file
      .arrayBuffer()
      .then((b) => runPdfJob("metadata-read", [b], {}))
      .then(([o]) => live && setReport(JSON.parse(new TextDecoder().decode(o.bytes))))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [file]);

  const nothing = report && report.info.length === 0 && report.xmpStreams === 0 && report.pieceInfo === 0 && report.attachments === 0;

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Remove"
      runLabel="Remove metadata"
      progressTitle="Removing metadata"
      resultTitle="Your cleaned PDF is ready"
      resultNote="Visible content, comments, form data, hidden layers and text in the pages aren't changed. Removing metadata doesn't make a document anonymous."
      dropTitle="Choose the PDF to clean"
      onFileChange={onFileChange}
      onFile={setFile}
      main={() => (
        <section aria-label="Metadata found" className={styles.metaPanel}>
          {!report && !failed && <p className="field-hint">Reading document properties…</p>}
          {failed && <p className="field-error">The properties couldn&apos;t be read.</p>}
          {report && (
            <>
              <h3 className={styles.gridTitle}>Found in this file</h3>
              {report.info.length > 0 ? (
                <dl className={styles.metaList}>
                  {report.info.map((i) => (
                    <div key={i.key}>
                      <dt>{LABELS[i.key] ?? i.key}</dt>
                      <dd>{/Date$/.test(i.key) ? formatPdfDate(i.value) : i.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="field-hint">No document properties.</p>
              )}
              <ul className={styles.metaFacts}>
                <li>{report.xmpStreams ? `${report.xmpStreams} XMP metadata block${report.xmpStreams > 1 ? "s" : ""}` : "No XMP metadata"}</li>
                <li>{report.attachments ? `${report.attachments} attached file${report.attachments > 1 ? "s" : ""}` : "No attached files"}</li>
                {report.pieceInfo > 0 && <li>{report.pieceInfo} block(s) of app-specific data</li>}
              </ul>
            </>
          )}
        </section>
      )}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <p className="field-hint">
              Removes the document properties above, XMP metadata anywhere in the file, and app-specific data.
            </p>
            <label className="check">
              <input type="checkbox" checked={attachments} disabled={busy} onChange={(e) => setAttachments(e.target.checked)} />
              Also remove attached files
            </label>
            <FilenameField value={value(ctx)} onChange={setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => {
        if (failed) return "Choose a different PDF.";
        if (!report) return "Reading document properties…";
        if (nothing) return "This PDF has no metadata to remove.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const [pdf, summary] = await runPdfJob("metadata-remove", [bytes], { attachments }, { signal, onStage: stage });
        const removed = JSON.parse(new TextDecoder().decode(summary.bytes)) as { infoFields: number; xmpStreams: number; attachments: number };
        stage({ label: "Checking the result" });
        const [check] = await runPdfJob("metadata-read", [pdf.bytes.slice(0)], {});
        const after = JSON.parse(new TextDecoder().decode(check.bytes)) as MetadataReport;
        const { ToolError } = await import("@/lib/errors");
        if (after.info.length || after.xmpStreams || after.pieceInfo || (attachments && after.attachments)) throw new ToolError("VALIDATION_FAILED");
        const result = await finalizePdf(pdf, sanitizeFilename(value(ctx), "clean", "pdf"), ctx.pageCount);
        result.facts = [
          `Removed ${removed.infoFields} propert${removed.infoFields === 1 ? "y" : "ies"} and ${removed.xmpStreams} XMP block${removed.xmpStreams === 1 ? "" : "s"}${attachments && removed.attachments ? `, ${removed.attachments} attachment${removed.attachments === 1 ? "" : "s"}` : ""}`,
          "Verified: no properties or XMP remain",
        ];
        return { results: [result] };
      }}
    />
  );
}
