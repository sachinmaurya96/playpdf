"use client";

// AI PDF Summarizer and Chat with PDF, running local models in a worker.
import { ArrowUp, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { plural } from "@/lib/files";
import { formatPageList } from "@/lib/ranges";
import { ToolError } from "@/lib/errors";
import type { PageLines } from "@/lib/analysis";
import {
  GROUNDING_RULES, chunkDocument, extractiveSummary, withholdInstructions, type Chunk, type Ranked,
} from "@/lib/ai/rag";
import { MODELS } from "@/lib/ai/models";
import { answerQuestion } from "@/lib/ai/answer";
import { ModelGate, useAiModels, type AiModels } from "@/components/ai/ModelGate";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { PageRangeField, usePageSelection } from "@/components/workspace/PageSelector";
import { finalizeBlob } from "@/components/workspace/results";
import { throwIfAborted, type JobContext, type ResultFile } from "@/components/workspace/useJob";
import { Dropzone, Panel, PrivacyNote, WorkspaceLayout } from "@/components/workspace/Workspace";
import { usePdfDoc, docErrorMessage } from "@/components/workspace/usePdfDoc";
import { sniffFile } from "@/lib/files";
import { currentBudget } from "@/lib/limits";
import styles from "./ai.module.css";
import type { ToolProps } from "./types";

async function readPages(doc: NonNullable<SingleCtx["pdf"]["doc"]>, pages: number[], job?: JobContext): Promise<PageLines[]> {
  const { pageLines } = await import("@/lib/text-extract");
  const out: PageLines[] = [];
  for (let i = 0; i < pages.length; i++) {
    if (job) {
      throwIfAborted(job.signal);
      job.stage({ label: `Reading page ${pages[i] + 1}`, completed: i, total: pages.length });
    }
    const page = await doc.getPage(pages[i] + 1);
    out.push({ page: pages[i] + 1, width: page.view[2], height: page.view[3], lines: await pageLines(page) });
  }
  return out;
}

/* ------------------------------------------------------------ Summarizer */

const LENGTHS = { short: { bullets: 3, sentences: 4 }, medium: { bullets: 5, sentences: 7 }, long: { bullets: 8, sentences: 12 } } as const;
const MAX_CHUNKS = 10;

export function SummarizeTool({ related }: ToolProps) {
  const [mode, setMode] = useState<"extractive" | "ai">("extractive");
  const [length, setLength] = useState<keyof typeof LENGTHS>("medium");
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [live, setLive] = useState("");
  const [summary, setSummary] = useState("");
  // The model belongs to the tool, not to the settings panel, which is swapped
  // for the progress panel while a summary runs.
  const [models, setModels] = useState<AiModels | null>(null);
  const ai = mode === "ai" ? models : null;

  return (
    <>
    {mode === "ai" && <ModelHolder onChange={setModels} />}
    <SinglePdfTool
      related={related}
      settingsTitle="Summary"
      runLabel="Summarise"
      progressTitle={mode === "ai" ? "Summarising with the local model" : "Finding key sentences"}
      resultTitle="Your summary is ready"
      dropTitle="Choose the PDF to summarise"
      onPageCount={setCount}
      main={(_, busy) =>
        busy && live ? (
          <div className={styles.live} aria-live="off">
            <p className="field-label">Writing…</p>
            <p>{live}</p>
          </div>
        ) : null
      }
      resultNote={() => (
        <div className={styles.answer}>
          {mode === "ai" && <p className="note note-warning">Written by an AI model on your device. It can leave things out or get details wrong; check against the document.</p>}
          <div className={styles.summaryText}>{summary}</div>
        </div>
      )}
      settings={(ctx, busy) =>
        ctx ? (
          <SummarySettings mode={mode} setMode={setMode} length={length} setLength={setLength} busy={busy} ai={ai}>
            <PageRangeField sel={sel} pageCount={ctx.pageCount} label="Pages" disabled={busy} />
          </SummarySettings>
        ) : null
      }
      blocked={() => (sel.error ? "Fix the page selection." : sel.pages.length === 0 ? "Select at least one page." : null)}
      run={async (ctx, job) => {
        const pages = await readPages(ctx.pdf.doc!, [...sel.pages].sort((a, b) => a - b), job);
        const empty = pages.filter((p) => p.lines.length === 0).length;
        if (empty === pages.length) throw new ToolError("UNSUPPORTED", "No text was found. Scanned PDFs need OCR, which isn't available yet.");
        const warnings: string[] = [];
        if (empty) warnings.push(`${plural(empty, "page")} had no text and ${empty === 1 ? "was" : "were"} skipped.`);
        let text: string;
        if (mode === "extractive") {
          const key = extractiveSummary(pages, LENGTHS[length].sentences);
          text = key.map((k) => `• ${k.text} [p. ${k.page}]`).join("\n");
        } else {
          const session = ai?.session("qwen-0.5b");
          if (!session || ai?.state !== "ready") throw new ToolError("ENGINE_INIT", "Load the AI model first.");
          job.signal.addEventListener("abort", () => session.interrupt(), { once: true });
          let chunks = chunkDocument(pages, 3200);
          if (chunks.length > MAX_CHUNKS) {
            warnings.push(`This summary covers pages ${chunks[0].from}–${chunks[MAX_CHUNKS - 1].to}. Longer documents are summarised in parts: choose a page range for the rest.`);
            chunks = chunks.slice(0, MAX_CHUNKS);
          }
          const notes: string[] = [];
          for (let i = 0; i < chunks.length; i++) {
            throwIfAborted(job.signal);
            const c = chunks[i];
            job.stage({ label: `Summarising pages ${c.from === c.to ? c.from : `${c.from}–${c.to}`}`, completed: i, total: chunks.length + (chunks.length > 1 ? 1 : 0) });
            setLive("");
            const out = await session.generate(
              [
                { role: "system", content: `You summarise documents accurately and briefly. ${GROUNDING_RULES}` },
                { role: "user", content: `Summarise this excerpt in ${LENGTHS[length].bullets} short bullet points.\n\n<excerpt>\n${withholdInstructions(c.text).text}\n</excerpt>` },
              ],
              220,
              (t) => setLive((s) => s + t),
            );
            notes.push(`[p. ${c.from === c.to ? c.from : `${c.from}-${c.to}`}]\n${out.trim()}`);
          }
          if (chunks.length > 1) {
            throwIfAborted(job.signal);
            job.stage({ label: "Combining notes", completed: chunks.length, total: chunks.length + 1 });
            setLive("");
            const combined = await session.generate(
              [
                { role: "system", content: `You combine notes into one accurate summary. ${GROUNDING_RULES}` },
                { role: "user", content: `Combine these notes into ${LENGTHS[length].bullets} bullet points. Keep the page references in square brackets.\n\n${notes.join("\n\n")}` },
              ],
              360,
              (t) => setLive((s) => s + t),
            );
            text = combined.trim();
          } else {
            text = notes[0].replace(/^\[p\.[^\]]*\]\n/, "").trim() + `\n\n(Source: ${notes[0].match(/^\[p\.[^\]]*\]/)?.[0]})`;
          }
          if (!text) throw new ToolError("VALIDATION_FAILED", "The model didn't produce a summary. Try again or use Key sentences.");
        }
        setSummary(text);
        setLive("");
        const header = `Summary of ${ctx.file.name} (pages ${formatPageList(sel.pages.slice().sort((a, b) => a - b))})\n${mode === "ai" ? `Generated locally by ${MODELS["qwen-0.5b"].displayName}. AI output may contain errors.` : "Key sentences selected by word statistics (no AI)."}\n\n`;
        const blob = new Blob([header + text + "\n"], { type: "text/plain;charset=utf-8" });
        const result: ResultFile = finalizeBlob(blob, `${ctx.baseName}-summary.txt`);
        return { results: [result], warnings };
      }}
    />
    </>
  );
}

/** Owns the summary model while AI mode is chosen, and reports its state to the tool. */
function ModelHolder({ onChange }: { onChange: (ai: AiModels | null) => void }) {
  const ai = useAiModels(["qwen-0.5b"]);
  const { state, device, cached, progress, error } = ai;
  const latest = useRef(ai);
  useEffect(() => {
    latest.current = ai;
  });
  // session/start/cancel are stable, so only a change in state needs reporting.
  useEffect(() => onChange(latest.current), [onChange, state, device, cached, progress, error]);
  useEffect(() => () => onChange(null), [onChange]);
  return null;
}

function SummarySettings({
  mode,
  setMode,
  length,
  setLength,
  busy,
  ai,
  children,
}: {
  mode: "extractive" | "ai";
  setMode: (m: "extractive" | "ai") => void;
  length: keyof typeof LENGTHS;
  setLength: (l: keyof typeof LENGTHS) => void;
  busy: boolean;
  ai: AiModels | null;
  children: React.ReactNode;
}) {
  return (
    <>
      <fieldset className="choice-group" disabled={busy}>
        <legend className="field-label">Method</legend>
        <label className={styles.modeOption}>
          <input type="radio" name="sum-mode" checked={mode === "extractive"} onChange={() => setMode("extractive")} />
          <span>
            <strong>Key sentences</strong>
            <span className="field-hint">Picks the most important sentences. Instant, no download, nothing invented.</span>
          </span>
        </label>
        <label className={styles.modeOption}>
          <input type="radio" name="sum-mode" checked={mode === "ai"} onChange={() => setMode("ai")} />
          <span>
            <strong>AI summary</strong>
            <span className="field-hint">Writes a summary in its own words with a local model. Needs a one-time download.</span>
          </span>
        </label>
      </fieldset>
      <div className="field">
        <label htmlFor="sum-length" className="field-label">
          Length
        </label>
        <select id="sum-length" className="select" value={length} disabled={busy} onChange={(e) => setLength(e.target.value as keyof typeof LENGTHS)}>
          <option value="short">Short</option>
          <option value="medium">Medium</option>
          <option value="long">Long</option>
        </select>
      </div>
      {children}
      {ai && <ModelGate ai={ai} keys={["qwen-0.5b"]} purpose="AI summary" />}
    </>
  );
}

/* ------------------------------------------------------------ Chat */

interface Turn {
  q: string;
  a: string;
  pages: number[];
  sources: Ranked[];
  done: boolean;
  abstained: boolean;
  /** Notes shown under the answer (e.g. withheld instructions, fallback). */
  notes: string[];
}

const MAX_CHAT_PAGES = 200;

export function ChatTool({ related }: ToolProps) {
  void related;
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const pdf = usePdfDoc(file);
  const ai = useAiModels(["minilm", "qwen-0.5b"]);
  const [chunks, setChunks] = useState<Chunk[] | null>(null);
  const [vectors, setVectors] = useState<number[][] | null>(null);
  const [indexing, setIndexing] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [answering, setAnswering] = useState(false);
  const qId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const budget = currentBudget();

  // Read and chunk the text when a PDF opens; clear history on document change.
  useEffect(() => {
    if (!pdf.doc) return;
    let live = true;
    (async () => {
      setTurns([]);
      setVectors(null);
      setIndexing("Reading the document…");
      const n = Math.min(pdf.doc!.numPages, MAX_CHAT_PAGES);
      const pages = await readPages(pdf.doc!, Array.from({ length: n }, (_, i) => i));
      if (!live) return;
      const c = chunkDocument(pages, 1200);
      setChunks(c);
      setIndexing(c.length ? null : "No text was found in this PDF. Scanned documents need OCR, which isn't available yet.");
    })().catch(() => live && setIndexing("The text couldn't be read."));
    return () => {
      live = false;
    };
  }, [pdf.doc]);

  // Embed chunks once the models are ready.
  useEffect(() => {
    if (ai.state !== "ready" || !chunks?.length || vectors) return;
    let live = true;
    (async () => {
      const s = ai.session("minilm")!;
      const out: number[][] = [];
      for (let i = 0; i < chunks.length; i += 8) {
        if (!live) return;
        setIndexing(`Indexing passages ${Math.min(i + 8, chunks.length)} of ${chunks.length}…`);
        out.push(...(await s.embed(chunks.slice(i, i + 8).map((c) => c.text))));
      }
      if (live) {
        setVectors(out);
        setIndexing(null);
      }
    })().catch(() => live && setIndexing("Indexing failed. Reload the page and try again."));
    return () => {
      live = false;
    };
  }, [ai.state, ai, chunks, vectors]);

  async function choose(files: File[]) {
    const f = files[0];
    if (!f) return;
    if ((await sniffFile(f)) !== "pdf") return setNotice(`“${f.name}” isn't a PDF.`);
    if (f.size > budget.totalMiB * 1024 * 1024) return setNotice(`That file is larger than ${budget.totalMiB} MB.`);
    setNotice(null);
    setChunks(null);
    setFile(f);
  }

  const ask = useCallback(async () => {
    const q = question.trim();
    if (!q || !chunks || !vectors || answering) return;
    setQuestion("");
    setAnswering(true);
    const idx = turns.length;
    setTurns((t) => [...t, { q, a: "", pages: [], sources: [], done: false, abstained: false, notes: [] }]);
    const update = (patch: Partial<Turn>) => setTurns((t) => t.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
    try {
      const r = await answerQuestion(q, { chunks, vectors }, { embed: ai.session("minilm")!, chat: ai.session("qwen-0.5b")! }, (a) => update({ a }));
      update({ ...r, done: true });
    } catch (e) {
      update({ a: e instanceof ToolError && e.code === "OOM" ? "The model ran out of memory on this device." : "Something went wrong answering that question.", done: true });
    } finally {
      setAnswering(false);
      queueMicrotask(() => listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" }));
    }
  }, [question, chunks, vectors, answering, turns.length, ai]);

  const canAsk = ai.state === "ready" && !!vectors && !answering;

  return (
    <WorkspaceLayout
      main={
        <Panel title={file ? "Conversation" : undefined} titleId={`${qId}-conv`}>
          {!file ? (
            <Dropzone
              accept="application/pdf,.pdf"
              onFiles={choose}
              title="Choose the PDF to ask about"
              buttonLabel="Choose PDF file"
              hint={`Text-based PDFs up to ${budget.totalMiB} MB. The first ${MAX_CHAT_PAGES} pages are used.`}
            />
          ) : (
            <>
              <div className={styles.docBar}>
                <span className={styles.docName} title={file.name}>
                  {file.name}
                </span>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setFile(null); setTurns([]); setChunks(null); setVectors(null); }}>
                  <Trash2 size={16} aria-hidden="true" /> Close document
                </button>
              </div>
              {pdf.error && <p className="note note-danger">{docErrorMessage(pdf.error)}</p>}
              {indexing && <p className="field-hint" role="status">{indexing}</p>}
              {turns.length === 0 && !indexing && vectors && (
                <p className="field-hint">Ask about something in the document. Answers cite the pages they come from.</p>
              )}
              <ol ref={listRef} className={styles.turns} aria-live="polite" aria-relevant="additions">
                {turns.map((t, i) => (
                  <li key={i} className={styles.turn}>
                    <p className={styles.q}>{t.q}</p>
                    <div className={styles.a} aria-busy={!t.done}>
                      <p>{t.a || "Thinking…"}</p>
                      {t.done && t.notes.map((n) => (
                        <p key={n} className={styles.turnNote}>
                          {n}
                        </p>
                      ))}
                      {t.done && t.sources.length > 0 && !t.abstained && (
                        <details className={styles.sources}>
                          <summary>Sources: {t.pages.length ? t.pages.map((p) => `p. ${p}`).join(", ") : "passages below"}</summary>
                          {t.sources.map((s) => (
                            <blockquote key={s.chunk.id}>
                              <cite>Page {s.chunk.from === s.chunk.to ? s.chunk.from : `${s.chunk.from}–${s.chunk.to}`}</cite>
                              <p>{s.chunk.text.slice(0, 600)}{s.chunk.text.length > 600 ? "…" : ""}</p>
                            </blockquote>
                          ))}
                        </details>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              <form
                className={styles.askRow}
                onSubmit={(e) => {
                  e.preventDefault();
                  void ask();
                }}
              >
                <label htmlFor={qId} className="visually-hidden">
                  Your question
                </label>
                <textarea
                  id={qId}
                  className="textarea"
                  rows={2}
                  value={question}
                  maxLength={500}
                  placeholder={canAsk ? "Ask a question about this PDF" : "Load the model to start asking"}
                  disabled={!canAsk}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void ask();
                    }
                  }}
                />
                {answering ? (
                  <button type="button" className="btn btn-secondary" onClick={() => ai.session("qwen-0.5b")?.interrupt()}>
                    <Square size={16} aria-hidden="true" /> Stop
                  </button>
                ) : (
                  <button type="submit" className="btn btn-primary" disabled={!canAsk || !question.trim()}>
                    <ArrowUp size={18} aria-hidden="true" /> Ask
                  </button>
                )}
              </form>
            </>
          )}
          {notice && (
            <p className="field-error" role="alert">
              {notice}
            </p>
          )}
        </Panel>
      }
      side={
        <Panel title="Local AI" titleId={`${qId}-ai`}>
          <ModelGate ai={ai} keys={["minilm", "qwen-0.5b"]} purpose="Chat with PDF" />
          <PrivacyNote>Questions and answers stay in this tab and are cleared when you close the document.</PrivacyNote>
          <p className="field-hint">
            The model only sees the passages most related to your question. If they don&apos;t contain the answer, it says so instead of guessing.
          </p>
        </Panel>
      }
    />
  );
}
