"use client";

// PDF to JPG, PDF to Text and JPG to PDF.
import { Check, Copy } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { plural, sanitizeFilename } from "@/lib/files";
import { currentBudget } from "@/lib/limits";
import { runPdfJob } from "@/lib/jobs";
import { ToolError } from "@/lib/errors";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { PageRangeField, usePageSelection } from "@/components/workspace/PageSelector";
import { FilenameField } from "@/components/workspace/FilenameField";
import { finalizeBlob, finalizePdf } from "@/components/workspace/results";
import { throwIfAborted, useJob, type ResultFile } from "@/components/workspace/useJob";
import { useFileList } from "@/components/workspace/useFileList";
import {
  Announcer, Dropzone, ErrorPanel, FileList, Panel, PrivacyNote, ProgressPanel, ResultPanel, RunButton, Stats, WorkspaceLayout,
} from "@/components/workspace/Workspace";
import { RangeField } from "./StampTools";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

const DPIS = [
  [72, "Screen", "72 dpi"],
  [150, "Standard", "150 dpi"],
  [220, "High", "220 dpi"],
  [300, "Print", "300 dpi"],
] as const;

export function PdfToJpgTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [dpi, setDpi] = useState<number>(150);
  const [quality, setQuality] = useState(85);

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Image settings"
      runLabel="Convert to JPG"
      progressTitle="Creating images"
      resultTitle={(r) => (r.length === 1 ? "Your image is ready" : `Your ${r.length} images are ready`)}
      zipName={(c) => `${c.baseName}-images.zip`}
      dropTitle="Choose the PDF to convert"
      onPageCount={setCount}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Resolution</legend>
              <div className="choice-row">
                {DPIS.map(([v, l, d]) => (
                  <label key={v} className="choice" title={d}>
                    <input type="radio" name="dpi" checked={dpi === v} onChange={() => setDpi(v)} />
                    <span>
                      {l} <span className="visually-hidden">({d})</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="field-hint">{DPIS.find((d) => d[0] === dpi)?.[2]}. Higher resolutions make larger files.</p>
            </fieldset>
            <RangeField id="jpg-q" label="JPG quality" value={quality} min={50} max={100} step={5} unit="%" onChange={setQuality} disabled={busy} />
            <PageRangeField sel={sel} pageCount={ctx.pageCount} label="Pages" disabled={busy} />
          </>
        ) : null
      }
      blocked={() => {
        if (sel.error) return "Fix the page selection.";
        if (sel.pages.length === 0) return "Select at least one page.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const { renderPage, canvasToBlob } = await import("@/lib/pdfjs");
        const budget = currentBudget();
        const pages = sel.pages;
        const results: ResultFile[] = [];
        const warnings: string[] = [];
        for (let i = 0; i < pages.length; i++) {
          throwIfAborted(signal);
          stage({ label: `Rendering page ${pages[i] + 1}`, completed: i, total: pages.length });
          const page = await ctx.pdf.doc!.getPage(pages[i] + 1);
          const canvas = await renderPage(page, { scale: dpi / 72, maxPixels: budget.maxPagePixels, background: "#ffffff" });
          const intended = page.getViewport({ scale: dpi / 72 });
          if (canvas.width < Math.floor(intended.width) - 1) {
            warnings.push(`Page ${pages[i] + 1} was rendered at a lower resolution to stay within this device's memory limit.`);
          }
          const blob = await canvasToBlob(canvas, "image/jpeg", quality / 100);
          const dims = `${canvas.width} × ${canvas.height} px`;
          canvas.width = canvas.height = 0;
          const head = new Uint8Array(await blob.slice(0, 3).arrayBuffer());
          if (head[0] !== 0xff || head[1] !== 0xd8) throw new ToolError("VALIDATION_FAILED");
          const r = finalizeBlob(blob, `${ctx.baseName}-page-${pages[i] + 1}.jpg`, { facts: [dims] });
          r.thumb = undefined;
          results.push(r);
        }
        return { results, warnings };
      }}
    />
  );
}

export function PdfToTextTool({ related }: ToolProps) {
  const [markers, setMarkers] = useState(true);
  const [mode, setMode] = useState<"lines" | "paragraphs">("lines");
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Text options"
      runLabel="Extract text"
      progressTitle="Extracting text"
      resultTitle="Your text is ready"
      dropTitle="Choose the PDF to read"
      onPageCount={setCount}
      resultNote={(r) => <TextPreview result={r[0]} />}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Line breaks</legend>
              <div className="choice-row">
                <label className="choice">
                  <input type="radio" name="txt-mode" checked={mode === "lines"} onChange={() => setMode("lines")} />
                  <span>Keep as in the PDF</span>
                </label>
                <label className="choice">
                  <input type="radio" name="txt-mode" checked={mode === "paragraphs"} onChange={() => setMode("paragraphs")} />
                  <span>Join into paragraphs</span>
                </label>
              </div>
            </fieldset>
            <label className="check">
              <input type="checkbox" checked={markers} disabled={busy} onChange={(e) => setMarkers(e.target.checked)} />
              Add a heading before each page
            </label>
            <PageRangeField sel={sel} pageCount={ctx.pageCount} label="Pages" disabled={busy} />
          </>
        ) : null
      }
      blocked={() => {
        if (sel.error) return "Fix the page selection.";
        if (sel.pages.length === 0) return "Select at least one page.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const { pageLines, pageText } = await import("@/lib/text-extract");
        const parts: string[] = [];
        const empty: number[] = [];
        for (let i = 0; i < sel.pages.length; i++) {
          throwIfAborted(signal);
          const n = sel.pages[i] + 1;
          stage({ label: `Reading page ${n}`, completed: i, total: sel.pages.length });
          const lines = await pageLines(await ctx.pdf.doc!.getPage(n));
          if (lines.length === 0) empty.push(n);
          const body = pageText(lines, mode);
          parts.push(markers ? `--- Page ${n} ---\n${body}`.trimEnd() : body);
        }
        const text = parts.join("\n\n") + "\n";
        const warnings = empty.length
          ? [
              empty.length === sel.pages.length
                ? "No text was found. The PDF may contain scanned images; text in images needs OCR, which isn't available yet."
                : `No text was found on ${plural(empty.length, "page")} (${empty.slice(0, 10).join(", ")}${empty.length > 10 ? "…" : ""}). Those pages may be scans or images.`,
            ]
          : [];
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        const chars = text.replace(/\s/g, "").length;
        return { results: [finalizeBlob(blob, `${ctx.baseName}.txt`, { facts: [`${chars.toLocaleString()} characters`] })], warnings };
      }}
    />
  );
}

function TextPreview({ result }: { result?: ResultFile }) {
  const [text, setText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const id = useId();
  useEffect(() => {
    let live = true;
    result?.blob.text().then((t) => live && setText(t));
    return () => {
      live = false;
    };
  }, [result]);
  if (!result) return null;
  return (
    <div className="field">
      <div className={styles.gridHead}>
        <label htmlFor={id} className="field-label">
          Preview
        </label>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={async () => {
            if (text === null) return;
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copied ? "Copied" : "Copy text"}
        </button>
      </div>
      <textarea id={id} className={`textarea ${styles.textOut}`} readOnly value={text ?? "Loading…"} />
      <span className="visually-hidden" role="status">
        {copied ? "Text copied to the clipboard." : ""}
      </span>
    </div>
  );
}

const MAX_IMAGES = 100;

export function JpgToPdfTool({ related }: ToolProps) {
  const list = useFileList({ accept: ["jpeg", "png", "webp", "gif"], maxFiles: MAX_IMAGES, inspectImages: true, typeLabel: "a JPG, PNG, WebP or GIF image" });
  const { state, run, cancel, reset } = useJob();
  const [pageSize, setPageSize] = useState<"fit" | "a4" | "letter">("a4");
  const [orientation, setOrientation] = useState<"auto" | "portrait" | "landscape">("auto");
  const [margin, setMargin] = useState(28.35);
  const [name, setName] = useState("images");
  const [msg, setMsg] = useState("");
  const busy = state.phase === "processing";
  const budget = currentBudget();
  const hasFiles = list.items.length > 0;
  const titleId = useId();

  const blocked = !hasFiles
    ? "Add at least one image."
    : list.items.some((i) => i.status === "reading")
      ? "Wait a moment while the images are read."
      : list.items.some((i) => i.status === "error")
        ? "Remove the images marked with a problem."
        : null;

  const convert = useCallback(() => {
    const items = list.items;
    const opts = { pageSize, orientation, margin: pageSize === "fit" ? 0 : margin };
    const filename = sanitizeFilename(name, "images", "pdf");
    void run(async ({ signal, stage }) => {
      stage({ label: "Reading images" });
      const buffers = await Promise.all(items.map((i) => i.file.arrayBuffer()));
      throwIfAborted(signal);
      const [out] = await runPdfJob("images", buffers, opts, { signal, onStage: stage });
      stage({ label: "Checking the result" });
      return { results: [await finalizePdf(out, filename, items.length)] };
    });
  }, [list.items, pageSize, orientation, margin, name, run]);

  if (state.phase === "result") {
    return (
      <Panel>
        <ResultPanel
          title="Your PDF is ready"
          results={state.results}
          onReset={() => {
            reset();
            list.clear();
          }}
          onBack={reset}
          related={related}
        />
      </Panel>
    );
  }

  return (
    <>
      <WorkspaceLayout
        busy={busy}
        main={
          <Panel title={hasFiles ? "Selected images" : undefined} titleId={titleId} action={hasFiles ? <span className="field-hint num">{plural(list.items.length, "image")}</span> : undefined}>
            {hasFiles && (
              <FileList
                items={list.items}
                disabled={busy}
                onMove={(id, d) => {
                  const i = list.items.findIndex((x) => x.id === id);
                  list.move(id, d);
                  if (list.items[i]) setMsg(`Moved ${list.items[i].file.name} to position ${i + d + 1}.`);
                }}
                onMoveTo={list.moveTo}
                onRemove={list.remove}
              />
            )}
            <Dropzone
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              compact={hasFiles}
              disabled={busy || list.items.length >= MAX_IMAGES}
              onFiles={(f) => void list.add(f)}
              title={hasFiles ? "Add more images" : "Choose images to turn into a PDF"}
              buttonLabel={hasFiles ? "Add images" : "Choose images"}
              hint={
                hasFiles
                  ? "Each image becomes one page, in this order."
                  : `JPG, PNG, WebP or GIF. Up to ${MAX_IMAGES} images and ${budget.totalMiB} MB in total. Images are read on this device.`
              }
            />
            {list.notice && (
              <p className="field-error" role="alert">
                {list.notice}
              </p>
            )}
          </Panel>
        }
        side={
          <Panel title="PDF settings" titleId={`${titleId}-s`}>
            {busy ? (
              <ProgressPanel title="Creating your PDF" stage={state.stage} onCancel={cancel} />
            ) : (
              <>
                {state.phase === "error" && state.error && <ErrorPanel error={state.error} onRetry={convert} onDismiss={reset} />}
                <div className="field">
                  <label htmlFor="img-size" className="field-label">
                    Page size
                  </label>
                  <select id="img-size" className="select" value={pageSize} onChange={(e) => setPageSize(e.target.value as typeof pageSize)}>
                    <option value="a4">A4</option>
                    <option value="letter">US Letter</option>
                    <option value="fit">Same as each image</option>
                  </select>
                </div>
                {pageSize !== "fit" && (
                  <>
                    <fieldset className="choice-group">
                      <legend className="field-label">Orientation</legend>
                      <div className="choice-row">
                        {(
                          [
                            ["auto", "Match image"],
                            ["portrait", "Portrait"],
                            ["landscape", "Landscape"],
                          ] as const
                        ).map(([v, l]) => (
                          <label key={v} className="choice">
                            <input type="radio" name="img-or" checked={orientation === v} onChange={() => setOrientation(v)} />
                            <span>{l}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <div className="field">
                      <label htmlFor="img-margin" className="field-label">
                        Margin
                      </label>
                      <select id="img-margin" className="select" value={margin} onChange={(e) => setMargin(Number(e.target.value))}>
                        <option value={0}>None</option>
                        <option value={28.35}>10 mm</option>
                        <option value={56.69}>20 mm</option>
                      </select>
                    </div>
                  </>
                )}
                <FilenameField value={name} onChange={setName} ext="pdf" />
                <Stats rows={[["Pages in result", list.items.length || "—"]]} />
                <PrivacyNote />
                <RunButton label="Create PDF" onClick={convert} disabledReason={blocked} hint="JPGs are embedded without recompression where possible." />
              </>
            )}
          </Panel>
        }
      />
      <Announcer message={msg} />
    </>
  );
}

export type { SingleCtx };
