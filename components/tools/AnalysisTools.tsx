"use client";

// Text-analysis tools: PDF to Markdown, PDF to JSON, Keyword Extractor,
// Privacy Scanner and Find Duplicate Pages. All deterministic and local.
import { Check, Copy, Download } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { plural, sanitizeFilename } from "@/lib/files";
import { downloadBlob } from "@/lib/download";
import { formatPageList } from "@/lib/ranges";
import { runPdfJob } from "@/lib/jobs";
import { ToolError } from "@/lib/errors";
import {
  KIND_LABELS, csvCell, dHash, extractKeywords, groupDuplicates, normalizeForCompare, scanPrivacy, toJsonExport, toMarkdown,
  type DuplicateGroup, type Finding, type FindingKind, type Keyword, type PageLines,
} from "@/lib/analysis";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { PageRangeField, usePageSelection } from "@/components/workspace/PageSelector";
import { Thumb } from "@/components/workspace/PageGrid";
import { finalizeBlob, finalizePdf } from "@/components/workspace/results";
import { throwIfAborted, type JobContext, type ResultFile } from "@/components/workspace/useJob";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

async function extractPages(ctx: SingleCtx, pages: number[], { signal, stage }: JobContext): Promise<PageLines[]> {
  const { pageLines } = await import("@/lib/text-extract");
  const out: PageLines[] = [];
  for (let i = 0; i < pages.length; i++) {
    throwIfAborted(signal);
    stage({ label: `Reading page ${pages[i] + 1}`, completed: i, total: pages.length });
    const page = await ctx.pdf.doc!.getPage(pages[i] + 1);
    const [, , w, h] = page.view;
    out.push({ page: pages[i] + 1, width: w - page.view[0], height: h - page.view[1], lines: await pageLines(page) });
  }
  return out;
}

function emptyWarning(pages: PageLines[]): string[] {
  const empty = pages.filter((p) => p.lines.length === 0).map((p) => p.page);
  if (!empty.length) return [];
  if (empty.length === pages.length) return ["No text was found. The PDF may be scanned images; OCR isn't available yet."];
  return [`No text on ${plural(empty.length, "page")} (${formatPageList(empty.map((n) => n - 1))}). They may be scans or images.`];
}

/** Editable text result with copy and download of the edited version. */
function EditableResult({ result, label, ext }: { result?: ResultFile; label: string; ext: string }) {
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
          {label}
        </label>
        <div className={styles.inline}>
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={async () => {
              if (text === null) return;
              await navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false));
              window.setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={() => text !== null && downloadBlob(new Blob([text], { type: result.mime }), result.name.replace(new RegExp(`\\.${ext}$`), `-edited.${ext}`))}
          >
            <Download size={16} aria-hidden="true" /> Download edited
          </button>
        </div>
      </div>
      <textarea id={id} className={`textarea ${styles.textOut}`} value={text ?? "Loading…"} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <span className="visually-hidden" role="status">
        {copied ? "Copied to the clipboard." : ""}
      </span>
    </div>
  );
}

function pageSettings(sel: ReturnType<typeof usePageSelection>, ctx: SingleCtx, busy: boolean) {
  return <PageRangeField sel={sel} pageCount={ctx.pageCount} label="Pages" disabled={busy} />;
}

const selectionBlock = (sel: ReturnType<typeof usePageSelection>) =>
  sel.error ? "Fix the page selection." : sel.pages.length === 0 ? "Select at least one page." : null;

export function PdfToMarkdownTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [breaks, setBreaks] = useState(false);
  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Markdown options"
      runLabel="Convert to Markdown"
      progressTitle="Converting to Markdown"
      resultTitle="Your Markdown is ready"
      dropTitle="Choose the PDF to convert"
      onPageCount={setCount}
      resultNote={(r) => <EditableResult result={r[0]} label="Markdown (editable)" ext="md" />}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            {pageSettings(sel, ctx, busy)}
            <label className="check">
              <input type="checkbox" checked={breaks} disabled={busy} onChange={(e) => setBreaks(e.target.checked)} />
              Mark where each page starts
            </label>
            <p className="field-hint">Headings are detected from larger text, and lists from bullets and numbers. Tables become plain lines.</p>
          </>
        ) : null
      }
      blocked={() => selectionBlock(sel)}
      run={async (ctx, job) => {
        const pages = await extractPages(ctx, [...sel.pages].sort((a, b) => a - b), job);
        const md = toMarkdown(pages, { pageBreaks: breaks });
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        return { results: [finalizeBlob(blob, `${ctx.baseName}.md`, { facts: [`${md.split("\n").filter((l) => l.startsWith("#")).length} headings detected`] })], warnings: emptyWarning(pages) };
      }}
    />
  );
}

export function PdfToJsonTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  return (
    <SinglePdfTool
      related={related}
      settingsTitle="JSON options"
      runLabel="Export JSON"
      progressTitle="Exporting text and positions"
      resultTitle="Your JSON is ready"
      dropTitle="Choose the PDF to export"
      onPageCount={setCount}
      resultNote={(r) => <EditableResult result={r[0]} label="JSON" ext="json" />}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            {pageSettings(sel, ctx, busy)}
            <p className="field-hint">Each line of text with its position and size, exactly as found. Nothing is inferred or summarised.</p>
          </>
        ) : null
      }
      blocked={() => selectionBlock(sel)}
      run={async (ctx, job) => {
        const pages = await extractPages(ctx, [...sel.pages].sort((a, b) => a - b), job);
        const json = JSON.stringify(toJsonExport(pages, ctx.pageCount), null, 2);
        JSON.parse(json);
        const lines = pages.reduce((s, p) => s + p.lines.length, 0);
        return {
          results: [finalizeBlob(new Blob([json], { type: "application/json" }), `${ctx.baseName}.json`, { facts: [`${lines.toLocaleString()} text lines`] })],
          warnings: emptyWarning(pages),
        };
      }}
    />
  );
}

export function KeywordTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [limit, setLimit] = useState(25);
  const [found, setFound] = useState<Keyword[]>([]);
  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Keywords"
      runLabel="Find keywords"
      progressTitle="Ranking terms"
      resultTitle={() => (found.length ? `${found.length} keywords found` : "No keywords found")}
      dropTitle="Choose the PDF to analyse"
      onPageCount={setCount}
      resultNote={() =>
        found.length ? (
          <table className={styles.table}>
            <caption className="visually-hidden">Keywords ranked by significance</caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Term</th>
                <th scope="col">Count</th>
                <th scope="col">Pages</th>
              </tr>
            </thead>
            <tbody>
              {found.map((k, i) => (
                <tr key={k.term}>
                  <td className="num">{i + 1}</td>
                  <td>{k.term}</td>
                  <td className="num">{k.count}</td>
                  <td className="num">{formatPageList(k.pages.map((p) => p - 1))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null
      }
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <div className="field">
              <label htmlFor="kw-limit" className="field-label">
                How many
              </label>
              <select id="kw-limit" className="select" value={limit} disabled={busy} onChange={(e) => setLimit(Number(e.target.value))}>
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    Top {n}
                  </option>
                ))}
              </select>
            </div>
            {pageSettings(sel, ctx, busy)}
            <p className="field-hint">Ranks words and two-word phrases by how distinctive they are (TF-IDF). Common English words are ignored.</p>
          </>
        ) : null
      }
      blocked={() => selectionBlock(sel)}
      run={async (ctx, job) => {
        const pages = await extractPages(ctx, [...sel.pages].sort((a, b) => a - b), job);
        const kws = extractKeywords(pages, limit);
        setFound(kws);
        const csv = ["rank,term,count,pages", ...kws.map((k, i) => [i + 1, csvCell(k.term), k.count, csvCell(k.pages.join(" "))].join(","))].join("\n") + "\n";
        const json = JSON.stringify({ method: "tf-idf", keywords: kws }, null, 2);
        const results = kws.length
          ? [finalizeBlob(new Blob([csv], { type: "text/csv" }), `${ctx.baseName}-keywords.csv`), finalizeBlob(new Blob([json], { type: "application/json" }), `${ctx.baseName}-keywords.json`)]
          : [];
        if (!kws.length) throw new ToolError("VALIDATION_FAILED", "No keywords could be extracted. The selected pages may contain no text (for example, scanned images).");
        return { results, warnings: emptyWarning(pages) };
      }}
    />
  );
}

const SCAN_KINDS: FindingKind[] = ["email", "phone", "card", "iban", "us-ssn", "ip", "url", "date"];

export function PrivacyScanTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [kinds, setKinds] = useState<Set<FindingKind>>(new Set(["email", "phone", "card", "iban", "us-ssn", "ip"]));
  const [findings, setFindings] = useState<Finding[]>([]);
  return (
    <SinglePdfTool
      related={related}
      settingsTitle="What to look for"
      runLabel="Scan PDF"
      progressTitle="Scanning"
      resultTitle={() => (findings.length ? `Found ${plural(findings.length, "possible match", "possible matches")}` : "No matches found")}
      dropTitle="Choose the PDF to scan"
      onPageCount={setCount}
      resultNote={() => (
        <div className={styles.metaPanel}>
          <p className="note note-warning">
            Pattern matching finds common formats only. “No matches” doesn&apos;t mean a document is free of personal data:
            names, addresses and text inside images aren&apos;t detected.
          </p>
          {findings.length > 0 && (
            <table className={styles.table}>
              <caption className="visually-hidden">Possible personal data, with most characters hidden</caption>
              <thead>
                <tr>
                  <th scope="col">Page</th>
                  <th scope="col">Type</th>
                  <th scope="col">Match (partly hidden)</th>
                </tr>
              </thead>
              <tbody>
                {findings.slice(0, 200).map((f, i) => (
                  <tr key={i}>
                    <td className="num">{f.page}</td>
                    <td>
                      {KIND_LABELS[f.kind]}
                      {f.confidence === "medium" && <span className="field-hint"> (check)</span>}
                    </td>
                    <td className={styles.mono}>{f.masked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Types</legend>
              {SCAN_KINDS.map((k) => (
                <label key={k} className="check">
                  <input
                    type="checkbox"
                    checked={kinds.has(k)}
                    onChange={(e) => {
                      const n = new Set(kinds);
                      if (e.target.checked) n.add(k);
                      else n.delete(k);
                      setKinds(n);
                    }}
                  />
                  {KIND_LABELS[k]}
                </label>
              ))}
            </fieldset>
            {pageSettings(sel, ctx, busy)}
            <p className="field-hint">Card numbers and IBANs are checked with their checksums to reduce false alarms.</p>
          </>
        ) : null
      }
      blocked={() => (kinds.size === 0 ? "Choose at least one type." : selectionBlock(sel))}
      run={async (ctx, job) => {
        const pages = await extractPages(ctx, [...sel.pages].sort((a, b) => a - b), job);
        const f = scanPrivacy(pages, kinds);
        setFindings(f);
        if (!f.length) return { results: [], warnings: emptyWarning(pages) };
        const csv =
          ["page,type,match_masked,confidence", ...f.map((x) => [x.page, csvCell(KIND_LABELS[x.kind]), csvCell(x.masked), x.confidence].join(","))].join("\n") + "\n";
        return {
          results: [finalizeBlob(new Blob([csv], { type: "text/csv" }), `${ctx.baseName}-privacy-report.csv`, { facts: ["Matches are partly hidden in the report"] })],
          warnings: emptyWarning(pages),
        };
      }}
    />
  );
}

export function DuplicatePagesTool({ related }: ToolProps) {
  const [groups, setGroups] = useState<DuplicateGroup[]>([]);
  const [ctxRef, setCtxRef] = useState<SingleCtx | null>(null);
  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Find duplicates"
      runLabel="Find duplicate pages"
      progressTitle="Comparing pages"
      resultTitle={() => (groups.length ? `Found ${plural(groups.length, "group")} of duplicate pages` : "No duplicate pages found")}
      dropTitle="Choose the PDF to check"
      resultNote={() => (ctxRef && groups.length ? <DuplicateReview ctx={ctxRef} groups={groups} /> : null)}
      settings={(ctx) =>
        ctx ? (
          <p className="field-hint">
            Pages count as duplicates when their text is identical and they look the same. Pages without text are compared by
            appearance. Nothing is removed unless you choose to.
          </p>
        ) : null
      }
      blocked={(ctx) => (ctx.pageCount < 2 ? "This PDF has only one page." : null)}
      run={async (ctx, { signal, stage }) => {
        const { pageLines } = await import("@/lib/text-extract");
        const { renderPage } = await import("@/lib/pdfjs");
        const prints = [];
        for (let i = 0; i < ctx.pageCount; i++) {
          throwIfAborted(signal);
          stage({ label: `Fingerprinting page ${i + 1}`, completed: i, total: ctx.pageCount });
          const page = await ctx.pdf.doc!.getPage(i + 1);
          const text = normalizeForCompare((await pageLines(page)).map((l) => l.text).join(" "));
          const canvas = await renderPage(page, { width: 72, maxPixels: 200_000 });
          const small = document.createElement("canvas");
          small.width = 9;
          small.height = 8;
          const sctx = small.getContext("2d", { willReadFrequently: true })!;
          sctx.drawImage(canvas, 0, 0, 9, 8);
          const data = sctx.getImageData(0, 0, 9, 8).data;
          const gray = Array.from({ length: 72 }, (_, k) => 0.299 * data[k * 4] + 0.587 * data[k * 4 + 1] + 0.114 * data[k * 4 + 2]);
          canvas.width = canvas.height = 0;
          prints.push({ page: i + 1, hash: dHash(gray), text });
        }
        const g = groupDuplicates(prints);
        setGroups(g);
        setCtxRef(ctx);
        return { results: [] };
      }}
    />
  );
}

function DuplicateReview({ ctx, groups }: { ctx: SingleCtx; groups: DuplicateGroup[] }) {
  const [remove, setRemove] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResultFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  async function build() {
    setBusy(true);
    setError(null);
    try {
      const keep = Array.from({ length: ctx.pageCount }, (_, i) => i).filter((i) => !remove.has(i + 1));
      const [out] = await runPdfJob("plan", [await ctx.file.arrayBuffer()], { plan: keep.map((source) => ({ source })) });
      setResult(await finalizePdf(out, sanitizeFilename(`${ctx.baseName}-deduplicated`, "deduplicated", "pdf"), keep.length));
    } catch {
      setError("The new PDF couldn't be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.metaPanel}>
      <div className={styles.gridHead}>
        <h3 className={styles.gridTitle}>Choose pages to remove</h3>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={() => setRemove(new Set(groups.flatMap((g) => g.pages.slice(1))))}
        >
          Select all but the first in each group
        </button>
      </div>
      {groups.map((g, gi) => (
        <fieldset key={gi} className={styles.dupGroup}>
          <legend>
            Group {gi + 1}: pages {g.pages.join(", ")} {g.match === "visual" ? "(look the same; no text)" : "(same text and appearance)"}
          </legend>
          <ul className={styles.dupPages}>
            {g.pages.map((p) => (
              <li key={p}>
                <label>
                  <span className={styles.dupThumb}>
                    <Thumb pdf={ctx.pdf} source={p - 1} rotation={0} />
                  </span>
                  <span className="check">
                    <input
                      type="checkbox"
                      checked={remove.has(p)}
                      onChange={(e) => {
                        const n = new Set(remove);
                        if (e.target.checked) n.add(p);
                        else n.delete(p);
                        setRemove(n);
                      }}
                    />
                    Remove page {p}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
      <div className={styles.inline}>
        <button type="button" className="btn btn-primary" disabled={busy || remove.size === 0 || remove.size >= ctx.pageCount} onClick={build}>
          {busy ? "Creating…" : `Create PDF without ${plural(remove.size, "page")}`}
        </button>
        {result && (
          <button type="button" className="btn btn-secondary" onClick={() => downloadBlob(result.blob, result.name)}>
            <Download size={16} aria-hidden="true" /> Download {result.name} ({result.pages} pages)
          </button>
        )}
      </div>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
