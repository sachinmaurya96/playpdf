"use client";

import { useId, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { parsePageRanges } from "@/lib/ranges";
import { plural, sanitizeFilename } from "@/lib/files";
import { currentBudget } from "@/lib/limits";
import { runPdfJob } from "@/lib/jobs";
import { useFileList } from "@/components/workspace/useFileList";
import { throwIfAborted, useJob } from "@/components/workspace/useJob";
import { finalizePdf } from "@/components/workspace/results";
import { FilenameField } from "@/components/workspace/FilenameField";
import {
  Announcer, Dropzone, ErrorPanel, FileList, Panel, PrivacyNote, ProgressPanel, ResultPanel, RunButton, Stats,
  WorkspaceLayout,
} from "@/components/workspace/Workspace";
import fieldStyles from "@/components/workspace/Fields.module.css";
import type { ToolProps } from "./types";

const MAX_FILES = 50;

export default function MergeTool({ related }: ToolProps) {
  const list = useFileList({ accept: ["pdf"], maxFiles: MAX_FILES, inspectPdf: true, typeLabel: "a PDF" });
  const { state, run, cancel, reset } = useJob();
  const [name, setName] = useState("merged");
  const [ranges, setRanges] = useState<Record<string, string>>({});
  const [announcement, setAnnouncement] = useState("");
  const titleId = useId();
  const busy = state.phase === "processing";

  const selection = useMemo(
    () =>
      list.items.map((it) => {
        const text = ranges[it.id]?.trim() ?? "";
        if (!text || it.pageCount === undefined) return { pages: undefined as number[] | undefined, count: it.pageCount ?? 0, error: null as string | null };
        const r = parsePageRanges(text, it.pageCount);
        return r.ok ? { pages: r.pages, count: r.pages.length, error: null } : { pages: undefined, count: 0, error: r.error };
      }),
    [list.items, ranges],
  );
  const totalPages = selection.reduce((s, x) => s + x.count, 0);
  const budget = currentBudget();

  const blocked = (() => {
    if (list.items.length < 2) return "Add at least two PDFs to merge.";
    if (list.items.some((it) => it.status === "reading")) return "Wait a moment while the files are read.";
    if (list.items.some((it) => it.status === "error")) return "Remove the files marked with a problem.";
    const bad = selection.findIndex((s) => s.error);
    if (bad >= 0) return `Fix the page selection for “${list.items[bad].file.name}”.`;
    if (totalPages > budget.pages) return `That's ${totalPages} pages; the limit on this device is ${budget.pages}.`;
    return null;
  })();

  function onMove(id: string, delta: number) {
    const i = list.items.findIndex((x) => x.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.items.length) return;
    list.move(id, delta);
    setAnnouncement(`Moved ${list.items[i].file.name} to position ${j + 1} of ${list.items.length}.`);
  }

  function onRemove(id: string) {
    const it = list.items.find((x) => x.id === id);
    list.remove(id);
    if (it) setAnnouncement(`Removed ${it.file.name}.`);
  }

  function merge() {
    const items = list.items;
    const pages = selection.map((s) => s.pages ?? null);
    const expected = totalPages;
    const filename = sanitizeFilename(name, "merged", "pdf");
    void run(async ({ signal, stage }) => {
      stage({ label: "Reading files" });
      const buffers = await Promise.all(items.map((it) => it.file.arrayBuffer()));
      throwIfAborted(signal);
      const [out] = await runPdfJob("merge", buffers, { pages }, { signal, onStage: stage });
      stage({ label: "Checking the result" });
      return { results: [await finalizePdf(out, filename, expected)] };
    });
  }

  function clearAll() {
    reset();
    list.clear();
    setRanges({});
    setAnnouncement("Cleared. Files were released from memory.");
  }

  if (state.phase === "result") {
    return (
      <Panel>
        <ResultPanel
          title="Your merged PDF is ready"
          results={state.results}
          onReset={clearAll}
          onBack={reset}
          related={related}
          note="Bookmarks, form fields and links between files may not carry over into the merged document."
        />
        <Announcer message={announcement} />
      </Panel>
    );
  }

  const hasFiles = list.items.length > 0;

  return (
    <>
      <WorkspaceLayout
        busy={busy}
        main={
          <Panel
            title={hasFiles ? "Selected files" : undefined}
            titleId={titleId}
            action={
              hasFiles ? (
                <span className="field-hint num">{plural(list.items.length, "file")}</span>
              ) : undefined
            }
          >
            {hasFiles && (
              <FileList
                items={list.items}
                onMove={onMove}
                onMoveTo={(id, index) => {
                  list.moveTo(id, index);
                  const it = list.items.find((x) => x.id === id);
                  if (it) setAnnouncement(`Moved ${it.file.name} to position ${index + 1} of ${list.items.length}.`);
                }}
                onRemove={onRemove}
                disabled={busy}
                renderExtra={(it, i) =>
                  it.status === "ready" && it.pageCount !== undefined && it.pageCount > 1 ? (
                    <PageSubset
                      id={it.id}
                      value={ranges[it.id] ?? ""}
                      error={selection[i]?.error ?? null}
                      pageCount={it.pageCount}
                      disabled={busy}
                      onChange={(v) => setRanges((r) => ({ ...r, [it.id]: v }))}
                    />
                  ) : null
                }
              />
            )}
            <Dropzone
              accept="application/pdf,.pdf"
              multiple
              compact={hasFiles}
              disabled={busy || list.items.length >= MAX_FILES}
              onFiles={(f) => void list.add(f)}
              title={hasFiles ? "Add more PDFs" : "Choose the PDFs to combine"}
              buttonLabel={hasFiles ? "Add files" : "Choose PDF files"}
              hint={
                hasFiles ? (
                  "Drop files here or use the button. Drag rows or use the arrows to reorder."
                ) : (
                  <>
                    Or drop them here. Up to {MAX_FILES} PDFs, {budget.totalMiB} MB and {budget.pages} pages in total.
                    Files are read on this device.
                  </>
                )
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
          <Panel title="Merge settings" titleId={`${titleId}-settings`}>
            {state.phase === "processing" ? (
              <ProgressPanel title="Merging PDFs" stage={state.stage} onCancel={cancel} />
            ) : (
              <>
                {state.phase === "error" && state.error && (
                  <ErrorPanel error={state.error} onRetry={merge} onDismiss={reset} />
                )}
                <FilenameField value={name} onChange={setName} ext="pdf" />
                <Stats
                  rows={[
                    ["Files selected", list.items.length],
                    ["Pages in result", totalPages || "—"],
                  ]}
                />
                <PrivacyNote />
                <RunButton
                  label="Merge PDF"
                  onClick={merge}
                  disabledReason={blocked}
                  hint="You'll be able to check the result before saving."
                />
              </>
            )}
          </Panel>
        }
      />
      <Announcer message={announcement} />
    </>
  );
}

function PageSubset({
  id,
  value,
  error,
  pageCount,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  error: string | null;
  pageCount: number;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(value !== "");
  const inputId = `${id}-pages`;
  if (!open) {
    return (
      <button type="button" className={`text-link ${fieldStyles.subsetToggle}`} onClick={() => setOpen(true)} disabled={disabled}>
        <Plus size={14} aria-hidden="true" /> Choose pages
      </button>
    );
  }
  return (
    <div className={fieldStyles.inlineRange}>
      <label htmlFor={inputId}>Pages to include (1–{pageCount})</label>
      <input
        id={inputId}
        className="input"
        value={value}
        placeholder={`All pages, e.g. 1-3, 5`}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-err` : undefined}
        disabled={disabled}
        inputMode="text"
        autoComplete="off"
      />
      {error && (
        <span id={`${inputId}-err`} className={fieldStyles.err}>
          {error}
        </span>
      )}
    </div>
  );
}
