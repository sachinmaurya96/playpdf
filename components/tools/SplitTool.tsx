"use client";

import { useCallback, useState } from "react";
import { chunkPages, formatPageList, parsePageRanges } from "@/lib/ranges";
import { plural } from "@/lib/files";
import { runPdfJob } from "@/lib/jobs";
import { SinglePdfTool } from "@/components/workspace/SinglePdfTool";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

type Mode = "ranges" | "every" | "each";

function groupsFor(mode: Mode, ranges: string, every: number, count: number): { groups: number[][]; error: string | null } {
  if (mode === "each") return { groups: chunkPages(count, 1), error: null };
  if (mode === "every") {
    if (!Number.isInteger(every) || every < 1) return { groups: [], error: "Enter a whole number of pages, 1 or more." };
    if (every >= count) return { groups: [], error: `Choose fewer than ${count} pages per file, or the result is the same document.` };
    return { groups: chunkPages(count, every), error: null };
  }
  const items = ranges.split(",").map((s) => s.trim());
  if (!ranges.trim()) return { groups: [], error: "Enter at least one range, e.g. 1-3, 4-6." };
  const groups: number[][] = [];
  for (const item of items) {
    const r = parsePageRanges(item, count);
    if (!r.ok) return { groups: [], error: r.error };
    groups.push(r.pages);
  }
  return { groups, error: null };
}

export default function SplitTool({ related }: ToolProps) {
  const [mode, setMode] = useState<Mode>("ranges");
  const [ranges, setRanges] = useState("");
  const [every, setEvery] = useState(1);
  const reset = useCallback(() => {
    setRanges("");
    setEvery(1);
  }, []);

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Split settings"
      runLabel="Split PDF"
      progressTitle="Splitting PDF"
      resultTitle={(r) => (r.length === 1 ? "Your file is ready" : `Your ${r.length} files are ready`)}
      zipName={(c) => `${c.baseName}-split.zip`}
      dropTitle="Choose the PDF to split"
      onFileChange={reset}
      settings={(ctx, busy) => {
        const count = ctx?.pageCount ?? 0;
        const { groups, error } = ctx ? groupsFor(mode, ranges, every, count) : { groups: [], error: null };
        return (
          <>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Split by</legend>
              <div className="choice-row">
                {(
                  [
                    ["ranges", "Custom ranges"],
                    ["every", "Fixed size"],
                    ["each", "Every page"],
                  ] as [Mode, string][]
                ).map(([v, l]) => (
                  <label key={v} className="choice">
                    <input type="radio" name="split-mode" value={v} checked={mode === v} onChange={() => setMode(v)} />
                    <span>{l}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {mode === "ranges" && (
              <div className="field">
                <label htmlFor="split-ranges" className="field-label">
                  Ranges
                </label>
                <input
                  id="split-ranges"
                  className="input"
                  value={ranges}
                  onChange={(e) => setRanges(e.target.value)}
                  placeholder="e.g. 1-3, 4-6, 7"
                  aria-invalid={ctx && ranges && error ? true : undefined}
                  aria-describedby="split-ranges-msg"
                  disabled={busy}
                  autoComplete="off"
                />
                <p id="split-ranges-msg" className={ctx && ranges && error ? "field-error" : "field-hint"}>
                  {ctx && ranges && error ? error : "Each comma-separated range becomes its own PDF."}
                </p>
              </div>
            )}
            {mode === "every" && (
              <div className="field">
                <label htmlFor="split-every" className="field-label">
                  Pages per file
                </label>
                <input
                  id="split-every"
                  className="input"
                  type="number"
                  min={1}
                  max={Math.max(1, count - 1)}
                  value={Number.isFinite(every) ? every : ""}
                  onChange={(e) => setEvery(e.target.valueAsNumber)}
                  aria-invalid={ctx && error ? true : undefined}
                  aria-describedby="split-every-msg"
                  disabled={busy}
                />
                <p id="split-every-msg" className={ctx && error ? "field-error" : "field-hint"}>
                  {ctx && error ? error : "The last file may have fewer pages."}
                </p>
              </div>
            )}
            {ctx && !error && groups.length > 0 && (
              <div className={styles.preview}>
                <p className={styles.previewTitle}>Creates {plural(groups.length, "file")}</p>
                <ol className={styles.previewList}>
                  {groups.slice(0, 6).map((g, i) => (
                    <li key={i}>
                      <span>File {i + 1}</span>
                      <span className="num">
                        {g.length === 1 ? "page" : "pages"} {formatPageList(g)}
                      </span>
                    </li>
                  ))}
                </ol>
                {groups.length > 6 && <p className="field-hint">…and {groups.length - 6} more.</p>}
              </div>
            )}
          </>
        );
      }}
      blocked={(ctx) => {
        if (ctx.pageCount < 2) return "This PDF has only one page, so there's nothing to split.";
        const { error } = groupsFor(mode, ranges, every, ctx.pageCount);
        return error;
      }}
      run={async (ctx, { signal, stage }) => {
        const { groups } = groupsFor(mode, ranges, every, ctx.pageCount);
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const outs = await runPdfJob("split", [bytes], { groups }, { signal, onStage: stage });
        const results = [];
        for (let i = 0; i < outs.length; i++) {
          stage({ label: "Checking results", completed: i, total: outs.length });
          const label = formatPageList(groups[i]).replace(/, /g, "_");
          results.push(await finalizePdf(outs[i], `${ctx.baseName}-pages-${label}.pdf`.slice(0, 140), groups[i].length));
        }
        return { results };
      }}
    />
  );
}
