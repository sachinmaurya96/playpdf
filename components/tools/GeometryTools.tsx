"use client";

// Crop PDF and Resize PDF.
import { useCallback, useEffect, useState } from "react";
import { sanitizeFilename } from "@/lib/files";
import { runPdfJob } from "@/lib/jobs";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { PageRangeField, usePageSelection } from "@/components/workspace/PageSelector";
import { FilenameField } from "@/components/workspace/FilenameField";
import { Thumb } from "@/components/workspace/PageGrid";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

const MM_TO_PT = 72 / 25.4;

function useNamed(suffix: string) {
  const [name, setName] = useState<string | null>(null);
  return { setName, reset: useCallback(() => setName(null), []), value: (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-${suffix}` : suffix) };
}

type Side = "top" | "right" | "bottom" | "left";
const SIDES: [Side, string][] = [
  ["top", "Top"],
  ["right", "Right"],
  ["bottom", "Bottom"],
  ["left", "Left"],
];

export function CropTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [mm, setMm] = useState<Record<Side, number>>({ top: 10, right: 10, bottom: 10, left: 10 });
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const nm = useNamed("cropped");
  const previewPage = sel.pages.length ? Math.min(...sel.pages) : 0;

  const bad = SIDES.find(([s]) => !Number.isFinite(mm[s]) || mm[s] < 0);
  const tooBig =
    size &&
    (size.w - (mm.left + mm.right) * MM_TO_PT < 36 || size.h - (mm.top + mm.bottom) * MM_TO_PT < 36);

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Crop margins"
      runLabel="Crop PDF"
      progressTitle="Cropping pages"
      resultTitle="Your cropped PDF is ready"
      resultNote="Cropping hides the area outside the margins; the content is still in the file. Don't use it to remove sensitive information."
      dropTitle="Choose the PDF to crop"
      onFileChange={nm.reset}
      onPageCount={setCount}
      main={(ctx) => (
        <CropPreview ctx={ctx} page={previewPage} mm={mm} onSize={setSize} />
      )}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Margins to trim (mm)</legend>
              <div className={styles.mmRow}>
                {SIDES.map(([s, l]) => (
                  <div key={s} className="field">
                    <label htmlFor={`crop-${s}`} className="field-hint">
                      {l}
                    </label>
                    <input
                      id={`crop-${s}`}
                      type="number"
                      className="input"
                      min={0}
                      step={1}
                      value={Number.isFinite(mm[s]) ? mm[s] : ""}
                      onChange={(e) => setMm((m) => ({ ...m, [s]: e.target.valueAsNumber }))}
                    />
                  </div>
                ))}
              </div>
            </fieldset>
            <div className={styles.inline}>
              {[0, 5, 10, 20].map((v) => (
                <button key={v} type="button" className="btn btn-quiet btn-sm" disabled={busy} onClick={() => setMm({ top: v, right: v, bottom: v, left: v })}>
                  {v} mm all
                </button>
              ))}
            </div>
            {(bad || tooBig) && (
              <p className="field-error" role="alert">
                {bad ? "Margins must be zero or more." : "These margins leave less than half an inch of the page."}
              </p>
            )}
            <PageRangeField sel={sel} pageCount={ctx.pageCount} label="Pages to crop" disabled={busy} />
            <FilenameField value={nm.value(ctx)} onChange={nm.setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => {
        if (bad) return "Margins must be zero or more.";
        if (tooBig) return "Reduce the margins.";
        if (SIDES.every(([s]) => mm[s] === 0)) return "Enter at least one margin to trim.";
        if (sel.error) return "Fix the page selection.";
        if (sel.pages.length === 0) return "Select at least one page.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const margins = { top: mm.top * MM_TO_PT, right: mm.right * MM_TO_PT, bottom: mm.bottom * MM_TO_PT, left: mm.left * MM_TO_PT };
        const [out] = await runPdfJob("crop", [bytes], { pages: [...sel.set], margins }, { signal, onStage: stage });
        stage({ label: "Checking the result" });
        return { results: [await finalizePdf(out, sanitizeFilename(nm.value(ctx), "cropped", "pdf"), ctx.pageCount)] };
      }}
    />
  );
}

function CropPreview({ ctx, page, mm, onSize }: { ctx: SingleCtx; page: number; mm: Record<Side, number>; onSize: (s: { w: number; h: number }) => void }) {
  const [vp, setVp] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    let live = true;
    ctx.pdf.doc
      ?.getPage(page + 1)
      .then((p) => {
        const v = p.getViewport({ scale: 1 });
        if (!live) return;
        setVp({ w: v.width, h: v.height });
        onSize({ w: v.width, h: v.height });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [ctx.pdf.doc, page, onSize]);
  const pct = (v: number, of: number) => `${Math.max(0, Math.min(100, ((v * MM_TO_PT) / of) * 100))}%`;
  return (
    <figure style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <div className={styles.cropPreview} aria-hidden="true">
        <Thumb pdf={ctx.pdf} source={page} rotation={0} />
        {vp && (
          <div className={styles.cropShade} style={{ overflow: "hidden" }}>
            <div
              className={styles.cropBox}
              style={{ top: pct(mm.top || 0, vp.h), bottom: pct(mm.bottom || 0, vp.h), left: pct(mm.left || 0, vp.w), right: pct(mm.right || 0, vp.w) }}
            />
          </div>
        )}
      </div>
      <figcaption className="field-hint">
        Preview of page {page + 1}
        {vp ? `, ${Math.round(vp.w / MM_TO_PT)} × ${Math.round(vp.h / MM_TO_PT)} mm` : ""}. The outlined area is kept.
      </figcaption>
    </figure>
  );
}

const PAPERS = [
  ["a4", "A4"],
  ["letter", "US Letter"],
  ["a3", "A3"],
  ["a5", "A5"],
  ["legal", "US Legal"],
] as const;

export function ResizeTool({ related }: ToolProps) {
  const [paper, setPaper] = useState<(typeof PAPERS)[number][0]>("a4");
  const [orientation, setOrientation] = useState<"auto" | "portrait" | "landscape">("auto");
  const [margin, setMargin] = useState(0);
  const [upscale, setUpscale] = useState(true);
  const nm = useNamed("resized");

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Page size"
      runLabel="Resize PDF"
      progressTitle="Resizing pages"
      resultTitle="Your resized PDF is ready"
      resultNote="Pages are placed on new paper as graphics, so links, form fields and comments from the original aren't kept."
      dropTitle="Choose the PDF to resize"
      onFileChange={nm.reset}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <div className="field">
              <label htmlFor="rs-paper" className="field-label">
                Paper size
              </label>
              <select id="rs-paper" className="select" value={paper} disabled={busy} onChange={(e) => setPaper(e.target.value as typeof paper)}>
                {PAPERS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Orientation</legend>
              <div className="choice-row">
                {(
                  [
                    ["auto", "Match each page"],
                    ["portrait", "Portrait"],
                    ["landscape", "Landscape"],
                  ] as const
                ).map(([v, l]) => (
                  <label key={v} className="choice">
                    <input type="radio" name="rs-orient" checked={orientation === v} onChange={() => setOrientation(v)} />
                    <span>{l}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="field">
              <label htmlFor="rs-margin" className="field-label">
                Margin
              </label>
              <select id="rs-margin" className="select" value={margin} disabled={busy} onChange={(e) => setMargin(Number(e.target.value))}>
                <option value={0}>None</option>
                <option value={14.17}>5 mm</option>
                <option value={28.35}>10 mm</option>
                <option value={56.69}>20 mm</option>
              </select>
            </div>
            <label className="check">
              <input type="checkbox" checked={upscale} disabled={busy} onChange={(e) => setUpscale(e.target.checked)} />
              Enlarge smaller pages to fill the paper
            </label>
            <FilenameField value={nm.value(ctx)} onChange={nm.setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => null}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const [out] = await runPdfJob("resize", [bytes], { size: paper, orientation, margin, allowUpscale: upscale }, { signal, onStage: stage });
        stage({ label: "Checking the result" });
        return { results: [await finalizePdf(out, sanitizeFilename(nm.value(ctx), "resized", "pdf"), ctx.pageCount)] };
      }}
    />
  );
}
