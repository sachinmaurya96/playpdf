"use client";

import { RotateCcw } from "lucide-react";
import { useCallback, useState } from "react";
import { normalizeAngle } from "@/lib/angles";
import { plural, sanitizeFilename } from "@/lib/files";
import { runPdfJob } from "@/lib/jobs";
import { SinglePdfTool } from "@/components/workspace/SinglePdfTool";
import { PageGrid, type GridPage } from "@/components/workspace/PageGrid";
import { FilenameField } from "@/components/workspace/FilenameField";
import { Announcer } from "@/components/workspace/Workspace";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

let seq = 0;
const initialPlan = (n: number): GridPage[] => Array.from({ length: n }, (_, i) => ({ key: `o${++seq}`, source: i, rotation: 0 }));

export default function OrganizeTool({ related }: ToolProps) {
  const [plan, setPlan] = useState<GridPage[]>([]);
  const [count, setCount] = useState(0);
  const [name, setName] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  const onPageCount = useCallback((n: number) => {
    setCount(n);
    setPlan(initialPlan(n));
  }, []);
  const onFileChange = useCallback(() => setName(null), []);

  const pos = (key: string) => plan.findIndex((p) => p.key === key);
  const labelOf = (p: GridPage) => `page ${p.source + 1}`;

  function move(key: string, delta: number) {
    const i = pos(key);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= plan.length) return;
    const next = plan.slice();
    const [it] = next.splice(i, 1);
    next.splice(j, 0, it);
    setPlan(next);
    setMsg(`Moved ${labelOf(it)} to position ${j + 1} of ${next.length}.`);
  }
  function moveTo(key: string, index: number) {
    const i = pos(key);
    if (i < 0 || i === index) return;
    const next = plan.slice();
    const [it] = next.splice(i, 1);
    next.splice(index, 0, it);
    setPlan(next);
    setMsg(`Moved ${labelOf(it)} to position ${index + 1} of ${next.length}.`);
  }
  function rotate(key: string, delta: number) {
    setPlan((prev) => prev.map((p) => (p.key === key ? { ...p, rotation: normalizeAngle((p.rotation ?? 0) + delta) } : p)));
    const p = plan[pos(key)];
    if (p) setMsg(`Rotated ${labelOf(p)} ${delta > 0 ? "right" : "left"}.`);
  }
  function duplicate(key: string) {
    const i = pos(key);
    if (i < 0) return;
    const next = plan.slice();
    next.splice(i + 1, 0, { ...plan[i], key: `o${++seq}`, label: `${plan[i].source + 1} (copy)` });
    setPlan(next);
    setMsg(`Duplicated ${labelOf(plan[i])}. It is now at position ${i + 2}.`);
  }
  function remove(key: string) {
    const i = pos(key);
    if (i < 0 || plan.length === 1) return;
    setPlan(plan.filter((p) => p.key !== key));
    setMsg(`Deleted ${labelOf(plan[i])} from position ${i + 1}.`);
  }

  const changed =
    plan.length !== count || plan.some((p, i) => p.source !== i || (p.rotation ?? 0) !== 0);
  const value = (base: string) => name ?? `${base}-organized`;

  return (
    <>
      <SinglePdfTool
        related={related}
        settingsTitle="Organize"
        runLabel="Save new PDF"
        progressTitle="Building your PDF"
        resultTitle="Your reorganised PDF is ready"
        resultNote="Bookmarks and links inside the document may point to the wrong pages after reordering."
        dropTitle="Choose the PDF to organise"
        onFileChange={onFileChange}
        onPageCount={onPageCount}
        main={(ctx, busy) => (
          <>
            <div className={styles.gridHead}>
              <h3 className={styles.gridTitle}>Pages in the new PDF</h3>
              <p className={styles.gridHint}>Drag pages, or use the buttons on each page.</p>
            </div>
            <PageGrid
              mode="organize"
              pdf={ctx.pdf}
              pages={plan}
              disabled={busy}
              onMove={move}
              onMoveTo={moveTo}
              onRotate={rotate}
              onDuplicate={duplicate}
              onDelete={remove}
            />
          </>
        )}
        settings={(ctx, busy) =>
          ctx ? (
            <>
              <dl className={styles.preview}>
                <div className={styles.inline}>
                  <dt className="field-hint">Pages in the new PDF</dt>
                  <dd className="num" style={{ margin: 0, fontWeight: 600, color: "var(--ink)" }}>
                    {plan.length}
                  </dd>
                </div>
                <div className={styles.inline}>
                  <dt className="field-hint">Original</dt>
                  <dd className="num" style={{ margin: 0 }}>
                    {plural(ctx.pageCount, "page")}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy || !changed}
                onClick={() => {
                  setPlan(initialPlan(ctx.pageCount));
                  setMsg("Restored the original page order.");
                }}
              >
                <RotateCcw size={16} aria-hidden="true" /> Restore original order
              </button>
              <FilenameField value={value(ctx.baseName)} onChange={setName} ext="pdf" />
            </>
          ) : null
        }
        blocked={() => {
          if (plan.length === 0) return "The new PDF needs at least one page.";
          if (!changed) return "Reorder, rotate, duplicate or delete a page first.";
          return null;
        }}
        run={async (ctx, { signal, stage }) => {
          const snapshot = plan.map((p) => ({ source: p.source, rotate: p.rotation ?? 0 }));
          const bytes = await ctx.file.arrayBuffer();
          throwIfAborted(signal);
          const [out] = await runPdfJob("plan", [bytes], { plan: snapshot }, { signal, onStage: stage });
          stage({ label: "Checking the result" });
          return { results: [await finalizePdf(out, sanitizeFilename(value(ctx.baseName), "organized", "pdf"), snapshot.length)] };
        }}
      />
      <Announcer message={msg} />
    </>
  );
}
