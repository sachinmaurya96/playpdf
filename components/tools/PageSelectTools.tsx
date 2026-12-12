"use client";

// Remove, Extract and Rotate: single-PDF tools driven by a page selection.
import { useCallback, useState } from "react";
import { sanitizeFilename, plural } from "@/lib/files";
import { runPdfJob } from "@/lib/jobs";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { PageRangeField, SelectableGrid, usePageSelection } from "@/components/workspace/PageSelector";
import { FilenameField } from "@/components/workspace/FilenameField";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

function GridHeader({ title, hint }: { title: string; hint: string }) {
  return (
    <div className={styles.gridHead}>
      <h3 className={styles.gridTitle}>{title}</h3>
      <p className={styles.gridHint}>{hint}</p>
    </div>
  );
}

function useName(suffix: string) {
  const [name, setName] = useState<string | null>(null);
  const value = (ctx: SingleCtx | null) => name ?? (ctx ? `${ctx.baseName}-${suffix}` : suffix);
  return { name, setName, value, reset: () => setName(null) };
}

export function RemovePagesTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "none");
  const nm = useName("edited");
  const { reset } = nm;
  const onFileChange = useCallback(() => reset(), [reset]);

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Remove pages"
      runLabel="Remove pages"
      progressTitle="Removing pages"
      resultTitle="Your PDF is ready"
      dropTitle="Choose the PDF to trim"
      onFileChange={onFileChange}
      onPageCount={setCount}
      main={(ctx, busy) => {
        return (
          <>
            <GridHeader title="Pages" hint="Select the pages to remove." />
            <SelectableGrid pdf={ctx.pdf} sel={sel} tone="remove" selectLabel="Remove" disabled={busy} />
          </>
        );
      }}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <PageRangeField sel={sel} pageCount={ctx.pageCount} label="Pages to remove" disabled={busy} />
            <p className="field-hint num">
              {sel.pages.length ? `${plural(ctx.pageCount - sel.set.size, "page")} will remain.` : "No pages selected yet."}
            </p>
            <FilenameField value={nm.value(ctx)} onChange={nm.setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={(ctx) => {
        if (sel.error) return "Fix the page selection.";
        if (sel.set.size === 0) return "Select at least one page to remove.";
        if (sel.set.size >= ctx.pageCount) return "At least one page must remain.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const keep = Array.from({ length: ctx.pageCount }, (_, i) => i).filter((i) => !sel.set.has(i));
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const [out] = await runPdfJob("plan", [bytes], { plan: keep.map((source) => ({ source })) }, { signal, onStage: stage });
        stage({ label: "Checking the result" });
        return { results: [await finalizePdf(out, sanitizeFilename(nm.value(ctx), "edited", "pdf"), keep.length)] };
      }}
    />
  );
}

export function ExtractPagesTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "none");
  const [separate, setSeparate] = useState(false);
  const nm = useName("extract");
  const { reset } = nm;
  const onFileChange = useCallback(() => reset(), [reset]);

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Extract pages"
      runLabel="Extract pages"
      progressTitle="Extracting pages"
      resultTitle={(r) => (r.length === 1 ? "Your extracted PDF is ready" : `Your ${r.length} PDFs are ready`)}
      zipName={(c) => `${c.baseName}-pages.zip`}
      dropTitle="Choose the PDF to extract from"
      onFileChange={onFileChange}
      onPageCount={setCount}
      main={(ctx, busy) => {
        return (
          <>
            <GridHeader title="Pages" hint="Select the pages to keep in the new file." />
            <SelectableGrid pdf={ctx.pdf} sel={sel} selectLabel="Extract" disabled={busy} />
          </>
        );
      }}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <PageRangeField
              sel={sel}
              pageCount={ctx.pageCount}
              label="Pages to extract"
              hint="Pages are saved in the order you type them."
              disabled={busy}
            />
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Save as</legend>
              <div className="choice-row">
                <label className="choice">
                  <input type="radio" name="extract-out" checked={!separate} onChange={() => setSeparate(false)} />
                  <span>One PDF</span>
                </label>
                <label className="choice">
                  <input type="radio" name="extract-out" checked={separate} onChange={() => setSeparate(true)} />
                  <span>A PDF per page</span>
                </label>
              </div>
            </fieldset>
            {!separate && <FilenameField value={nm.value(ctx)} onChange={nm.setName} ext="pdf" />}
          </>
        ) : null
      }
      blocked={() => {
        if (sel.error) return "Fix the page selection.";
        if (sel.pages.length === 0) return "Select at least one page to extract.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const pages = sel.pages;
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const outs = await runPdfJob("plan", [bytes], { plan: pages.map((source) => ({ source })), separate }, { signal, onStage: stage });
        stage({ label: "Checking the result" });
        if (!separate) return { results: [await finalizePdf(outs[0], sanitizeFilename(nm.value(ctx), "extract", "pdf"), pages.length)] };
        const results = [];
        for (let i = 0; i < outs.length; i++) {
          stage({ label: "Checking results", completed: i, total: outs.length });
          results.push(await finalizePdf(outs[i], `${ctx.baseName}-page-${pages[i] + 1}.pdf`, 1));
        }
        return { results };
      }}
    />
  );
}

const ANGLES = [
  [90, "90° clockwise"],
  [180, "180°"],
  [270, "90° anticlockwise"],
] as const;

export function RotateTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [angle, setAngle] = useState<90 | 180 | 270>(90);
  const nm = useName("rotated");
  const { reset } = nm;
  const onFileChange = useCallback(() => reset(), [reset]);

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Rotation"
      runLabel="Rotate PDF"
      progressTitle="Rotating pages"
      resultTitle="Your rotated PDF is ready"
      dropTitle="Choose the PDF to rotate"
      onFileChange={onFileChange}
      onPageCount={setCount}
      main={(ctx, busy) => {
        return (
          <>
            <GridHeader title="Pages" hint="Selected pages show their new orientation." />
            <SelectableGrid
              pdf={ctx.pdf}
              sel={sel}
              selectLabel="Rotate"
              rotationFor={(p) => (sel.set.has(p) ? angle : 0)}
              disabled={busy}
            />
          </>
        );
      }}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Direction</legend>
              <div className="choice-row">
                {ANGLES.map(([v, l]) => (
                  <label key={v} className="choice">
                    <input type="radio" name="rotate-angle" checked={angle === v} onChange={() => setAngle(v)} />
                    <span>{l}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <PageRangeField sel={sel} pageCount={ctx.pageCount} label="Pages to rotate" disabled={busy} />
            <FilenameField value={nm.value(ctx)} onChange={nm.setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => {
        if (sel.error) return "Fix the page selection.";
        if (sel.set.size === 0) return "Select at least one page to rotate.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const [out] = await runPdfJob("rotate", [bytes], { pages: [...sel.set], angle }, { signal, onStage: stage });
        stage({ label: "Checking the result" });
        return { results: [await finalizePdf(out, sanitizeFilename(nm.value(ctx), "rotated", "pdf"), ctx.pageCount)] };
      }}
    />
  );
}
