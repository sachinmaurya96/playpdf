"use client";

// Chat with the open document, in two steps:
// 1. Analyse: read every page (as it would be exported: added text in,
//    redacted text out), split it into passages, build a search index with a
//    local embedding model, and profile the document (topics, main points,
//    sections). The analysis is kept in this tab's session storage, so a
//    reload doesn't redo it.
// 2. Chat: each question is answered by a small local model from the best
//    passages, with page citations you can click. Nothing leaves the device.
import { useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Check, Loader2, Maximize2, Minimize2, RotateCw, Search, Sparkles, Trash2 } from "lucide-react";
import { ModelGate, useAiModels } from "@/components/ai/ModelGate";
import { answerQuestion, embedChunks, type Answer } from "@/lib/ai/answer";
import { downloadBytes } from "@/lib/ai/models";
import { chunkDocument, extractiveSummary, type Chunk } from "@/lib/ai/rag";
import type { PageLines } from "@/lib/analysis";
import { formatBytes } from "@/lib/files";
import { keepEnabled } from "@/lib/studio/session";
import { readDocument } from "@/lib/studio/read";
import { getState, useStudio } from "@/lib/studio/store";
import styles from "./studio.module.css";

interface Turn extends Answer {
  q: string;
  done: boolean;
}
interface Profile {
  pages: number;
  words: number;
  passages: number;
  topics: string[];
  points: { text: string; page: number }[];
  sections: { title: string; page: number }[];
}
interface Index {
  chunks: Chunk[];
  vectors: number[][];
  pages: PageLines[];
  profile: Profile;
  /** The document state this was built from; a different one means it's out of date. */
  from: { pages: unknown; objects: unknown };
}

/** Saved in this tab's session storage: the index, the profile and the conversation. */
export const CHAT_STORE = "playpdf-studio-chat";
const STORE_LIMIT = 4_000_000;
const STEPS = ["Read every page", "Split into passages", "Build the search index", "Find topics, main points and sections", "Keep it for this tab"];

/** A cheap fingerprint of the document's text, to know whether a saved analysis still fits. */
function fingerprint(pages: PageLines[]): string {
  let h = 5381;
  for (const p of pages) for (const l of p.lines) for (let i = 0; i < l.text.length; i++) h = ((h * 33) ^ l.text.charCodeAt(i)) >>> 0;
  return `${pages.length}:${h.toString(36)}`;
}
const toB64 = (vectors: number[][]) => {
  const b = new Uint8Array(Float32Array.from(vectors.flat()).buffer);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string, dims: number): number[][] => {
  const f = Array.from(new Float32Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer));
  const out: number[][] = [];
  for (let i = 0; i < f.length; i += dims) out.push(f.slice(i, i + dims));
  return out;
};
interface Saved {
  v: 1;
  fp: string;
  chunks: Chunk[];
  vectors: string;
  dims: number;
  profile: Profile;
  turns: Turn[];
}
function readSaved(): Saved | null {
  try {
    const r = JSON.parse(sessionStorage.getItem(CHAT_STORE) ?? "null") as Saved | null;
    return r?.v === 1 ? r : null;
  } catch {
    return null;
  }
}
/** Saves the analysis (and conversation) for this tab; false if it's too large to keep. */
function save(fp: string, index: Index, turns: Turn[]): boolean {
  if (!keepEnabled()) return false;
  try {
    const rec: Saved = {
      v: 1, fp, chunks: index.chunks, vectors: toB64(index.vectors), dims: index.vectors[0]?.length ?? 0, profile: index.profile,
      turns: turns.filter((t) => t.done).map((t) => ({ ...t, sources: [] })),
    };
    const json = JSON.stringify(rec);
    if (json.length > STORE_LIMIT) return false;
    sessionStorage.setItem(CHAT_STORE, json);
    return true;
  } catch {
    return false;
  }
}

/** Sections: lines set noticeably larger than the body text. */
function sections(pages: PageLines[]): { title: string; page: number }[] {
  const heights = pages.flatMap((p) => p.lines.map((l) => l.height)).sort((a, b) => a - b);
  const body = heights[Math.floor(heights.length / 2)] ?? 0;
  const out: { title: string; page: number }[] = [];
  for (const p of pages) {
    for (const l of p.lines) {
      const t = l.text.trim();
      if (body && l.height >= body * 1.3 && t.length >= 3 && t.length <= 80 && /\p{L}/u.test(t)) out.push({ title: t, page: p.page });
    }
  }
  return out.filter((s, i) => out.findIndex((x) => x.title === s.title) === i).slice(0, 10);
}

const CITE = /\[(?:p|pp|page)\.?\s*(\d+)(?:\s*[-–]\s*(\d+))?\]/gi;

function PageBtn({ n, onGoTo, children }: { n: number; onGoTo: (i: number) => void; children?: React.ReactNode }) {
  return (
    <button type="button" className={styles.chatCite} onClick={() => onGoTo(n - 1)} title={`Go to page ${n}`}>
      {children ?? `p. ${n}`}
    </button>
  );
}

/** Answer text with its [p. N] citations as buttons that jump to the page. */
function Cited({ text, onGoTo }: { text: string; onGoTo: (i: number) => void }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(CITE)) {
    parts.push(text.slice(last, m.index));
    parts.push(<PageBtn key={m.index} n={Number(m[1])} onGoTo={onGoTo}>p. {m[1]}{m[2] ? `–${m[2]}` : ""}</PageBtn>);
    last = m.index! + m[0].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

/** Inline **bold** and [p. N] citations. */
function Inline({ text, onGoTo }: { text: string; onGoTo: (i: number) => void }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
        /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}><Cited text={part.slice(2, -2)} onGoTo={onGoTo} /></strong> : <Cited key={i} text={part} onGoTo={onGoTo} />,
      )}
    </>
  );
}

/** An answer as structured text: paragraphs, bullet lists and numbered lists. */
function Formatted({ text, onGoTo }: { text: string; onGoTo: (i: number) => void }) {
  const blocks: { kind: "p" | "ul" | "ol"; items: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = /^([-•*])\s+(.*)$/.exec(line);
    const num = /^\d+[.)]\s+(.*)$/.exec(line);
    const kind = bullet ? "ul" : num ? "ol" : "p";
    const body = bullet ? bullet[2] : num ? num[1] : line;
    const last = blocks[blocks.length - 1];
    if (kind !== "p" && last?.kind === kind) last.items.push(body);
    else blocks.push({ kind, items: [body] });
  }
  return (
    <>
      {blocks.map((b, i) =>
        b.kind === "p" ? (
          <p key={i}><Inline text={b.items[0]} onGoTo={onGoTo} /></p>
        ) : b.kind === "ul" ? (
          <ul key={i}>{b.items.map((x, j) => <li key={j}><Inline text={x} onGoTo={onGoTo} /></li>)}</ul>
        ) : (
          <ol key={i}>{b.items.map((x, j) => <li key={j}><Inline text={x} onGoTo={onGoTo} /></li>)}</ol>
        ),
      )}
    </>
  );
}

export function DocChat({ onGoTo, wide, onWide }: { onGoTo: (i: number) => void; wide: boolean; onWide: (wide: boolean) => void }) {
  const ai = useAiModels(["minilm", "qwen-0.5b"]);
  const docPages = useStudio((s) => s.pages);
  const docObjects = useStudio((s) => s.objects);
  const [index, setIndex] = useState<Index | null>(null);
  const [phase, setPhase] = useState<"checking" | "idle" | "analysing" | "ready">("checking");
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [wanted, setWanted] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const fp = useRef("");
  const id = useId();
  const ready = ai.state === "ready";
  const stale = !!index && (index.from.pages !== docPages || index.from.objects !== docObjects);

  // Already downloaded: load the models from this browser (no network), without asking again.
  const { state, cached, start: load } = ai;
  // Also start the download once the device check finishes, if "Analyse" was pressed during it.
  useEffect(() => {
    if (state === "consent" && (cached || wanted)) load();
  }, [state, cached, wanted, load]);

  // A saved analysis of this same text comes back after a reload.
  useEffect(() => {
    let live = true;
    void (async () => {
      const saved = readSaved();
      if (!saved) return live && setPhase("idle");
      const pages = await readDocument();
      if (!live) return;
      const st = getState();
      if (fingerprint(pages) !== saved.fp) return setPhase("idle");
      fp.current = saved.fp;
      setIndex({ chunks: saved.chunks, vectors: fromB64(saved.vectors, saved.dims), pages, profile: saved.profile, from: { pages: st.pages, objects: st.objects } });
      setTurns(saved.turns);
      setNote("Your analysis and conversation were kept from earlier in this tab.");
      setPhase("ready");
    })().catch(() => live && setPhase("idle"));
    return () => {
      live = false;
    };
  }, []);

  /** Reads, indexes and profiles the document as it is now. */
  async function analyse(): Promise<Index | null> {
    const st = getState();
    setWanted(false);
    setPhase("analysing");
    setNote(null);
    setStep(0);
    setProgress(null);
    const pages = await readDocument();
    setStep(1);
    const chunks = chunkDocument(pages, 1200);
    if (!chunks.length) {
      setPhase("idle");
      setNote("There's no text on these pages yet. Add some, or open a PDF with text (scanned pages need OCR, which isn't available yet).");
      return null;
    }
    setStep(2);
    const vectors = await embedChunks(ai.session("minilm")!, chunks, (done, total) => setProgress({ done, total }));
    setStep(3);
    setProgress(null);
    const { extractKeywords } = await import("@/lib/analysis");
    const profile: Profile = {
      pages: pages.length,
      words: pages.reduce((n, p) => n + p.lines.reduce((m, l) => m + (l.text.match(/\S+/g)?.length ?? 0), 0), 0),
      passages: chunks.length,
      topics: extractKeywords(pages, 8).slice(0, 6).map((k) => k.term),
      points: extractiveSummary(pages, 4).map((k) => ({ text: k.text, page: k.page })),
      sections: sections(pages),
    };
    const next: Index = { chunks, vectors, pages, profile, from: { pages: st.pages, objects: st.objects } };
    setStep(4);
    fp.current = fingerprint(pages);
    if (!save(fp.current, next, turns)) setNote("This document is too large to keep its analysis across reloads; it stays available until you reload.");
    setIndex(next);
    setPhase("ready");
    return next;
  }

  const failed = () => {
    setPhase("idle");
    setNote("The document couldn't be analysed. Try again.");
  };

  // "Analyse" asked for before the models were ready: start as soon as they are.
  useEffect(() => {
    if (!wanted || !ready) return;
    const t = window.setTimeout(() => void analyse().catch(failed), 0);
    return () => window.clearTimeout(t);
    // analyse() reads current state when it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, ready]);

  function startAnalysis() {
    if (ready) return void analyse().catch(failed);
    setWanted(true);
    if (ai.state === "consent" || ai.state === "error") ai.start();
  }

  async function ask(q: string) {
    q = q.trim();
    if (!q || busy || !ready || !index) return;
    setQuestion("");
    setBusy(true);
    const at = turns.length;
    setTurns((t) => [...t, { q, a: "", pages: [], sources: [], abstained: false, notes: [], done: false }]);
    const update = (patch: Partial<Turn>) => setTurns((t) => t.map((x, i) => (i === at ? { ...x, ...patch } : x)));
    let final: Turn | null = null;
    let idx: Index | null = index;
    try {
      // Edited since it was analysed? Analyse again so answers match what's on the page.
      if (stale) idx = await analyse();
      if (!idx) return update({ a: "There's no text in the document to answer from.", done: true, abstained: true });
      const r = await answerQuestion(q, idx, { embed: ai.session("minilm")!, chat: ai.session("qwen-0.5b")! }, (a) => update({ a }));
      final = { q, ...r, done: true };
      update(final);
    } catch {
      update({ a: "Something went wrong answering that question. Try again.", done: true, abstained: true });
    } finally {
      setBusy(false);
      if (final && idx) save(fp.current, idx, [...turns.slice(0, at), final]);
      requestAnimationFrame(() => list.current?.lastElementChild?.scrollIntoView({ block: "nearest" }));
    }
  }

  function clearChat() {
    setTurns([]);
    if (index) save(fp.current, index, []);
  }

  const header = (
    <div className={styles.chatHead}>
      <strong><Sparkles size={15} aria-hidden="true" /> Chat with this document</strong>
      <span className={styles.chatHeadActions}>
        {index && phase === "ready" && (
          <button type="button" className="icon-btn icon-btn-sm" onClick={startAnalysis} disabled={busy || !ready} aria-label="Analyse again" title="Analyse again">
            <RotateCw size={15} aria-hidden="true" />
          </button>
        )}
        <button type="button" className={`icon-btn icon-btn-sm ${styles.chatWideBtn}`} onClick={() => onWide(!wide)} aria-label={wide ? "Make the chat narrower" : "Make the chat wider"} aria-pressed={wide} title={wide ? "Narrower" : "Wider"}>
          {wide ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
        </button>
      </span>
    </div>
  );

  // Step 1: analyse (after the one-time model download, if it's needed).
  if (phase !== "ready" || !index) {
    const loadingModels = ai.state === "downloading" || ai.state === "checking" || (ai.state === "consent" && cached);
    const size = formatBytes(downloadBytes("minilm", ai.device) + downloadBytes("qwen-0.5b", ai.device));
    return (
      <div className={styles.chat}>
        {header}
        <div className={styles.chatSetup}>
          {phase === "checking" ? (
            <p className={styles.chatStatus} role="status"><Loader2 size={14} className={styles.spin} aria-hidden="true" /> Checking this tab for an earlier analysis…</p>
          ) : phase === "analysing" ? (
            <div className={styles.analyse} role="status" aria-live="polite">
              <p className={styles.analyseTitle}>Analysing your document…</p>
              <ol className={styles.steps}>
                {STEPS.map((s, i) => (
                  <li key={s} data-state={i < step ? "done" : i === step ? "now" : "todo"}>
                    <span className={styles.stepMark} aria-hidden="true">{i < step ? <Check size={13} /> : i === step ? <Loader2 size={13} className={styles.spin} /> : i + 1}</span>
                    <span>
                      {s}
                      {i === step && progress && <span className={styles.stepNote}> · {progress.done} of {progress.total} passages</span>}
                    </span>
                  </li>
                ))}
              </ol>
              {progress && (
                <div className={styles.stepBar} role="progressbar" aria-label="Indexing" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                  <span style={{ width: `${(100 * progress.done) / progress.total}%` }} />
                </div>
              )}
            </div>
          ) : (
            <div className={styles.analyse}>
              <p className={styles.analyseTitle}><Search size={16} aria-hidden="true" /> First, let Studio analyse this document</p>
              <p className={styles.analyseText}>It reads every page, splits the text into passages and builds a search index on this device. Then ask anything and get answers from the document itself, with page references.</p>
              <ol className={styles.steps}>
                {STEPS.map((s, i) => <li key={s} data-state="todo"><span className={styles.stepMark} aria-hidden="true">{i + 1}</span><span>{s}</span></li>)}
              </ol>
              {wanted && loadingModels ? (
                <p className={styles.chatStatus} role="status">
                  <Loader2 size={14} className={styles.spin} aria-hidden="true" />{" "}
                  {ai.state === "downloading" && !cached ? `Downloading the models… ${ai.progress.total ? Math.round((100 * ai.progress.loaded) / ai.progress.total) : 0}%` : "Loading the models…"}
                </p>
              ) : ai.state === "error" ? (
                <ModelGate ai={ai} keys={["minilm", "qwen-0.5b"]} purpose="Chat with this document" />
              ) : (
                <>
                  <button type="button" className="btn btn-primary" onClick={startAnalysis}>
                    <Sparkles size={16} aria-hidden="true" /> {ready || cached ? "Analyse document" : `Download models (${size}) and analyse`}
                  </button>
                  {!ready && !cached && <p className={styles.analyseText}>The models are downloaded once from huggingface.co and kept in this browser. Your document is never sent anywhere.</p>}
                </>
              )}
              {note && <p className={styles.chatStatus}>{note}</p>}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Step 2: chat, with the document's profile at the top.
  const p = index.profile;
  const chips = ["Summarise this document", ...p.topics.slice(0, 3).map((t) => `What does it say about ${t}?`)];
  return (
    <div className={styles.chat}>
      {header}
      <ol ref={list} className={styles.chatList} aria-label="Conversation">
        <li className={styles.profile}>
          <details open={turns.length === 0}>
            <summary>About this document</summary>
            <p className={styles.profileFacts}>
              {p.pages} page{p.pages === 1 ? "" : "s"} · {p.words.toLocaleString()} words · {p.passages} passage{p.passages === 1 ? "" : "s"} indexed
            </p>
            {p.topics.length > 0 && (
              <div className={styles.profileRow}>
                <span>Topics</span>
                <div className={styles.chatChips}>
                  {p.topics.map((t) => <button key={t} type="button" onClick={() => void ask(`What does it say about ${t}?`)} disabled={busy || !ready}>{t}</button>)}
                </div>
              </div>
            )}
            {p.points.length > 0 && (
              <div className={styles.profileRow}>
                <span>Main points</span>
                <ul>{p.points.map((x) => <li key={x.text}>{x.text} <PageBtn n={x.page} onGoTo={onGoTo} /></li>)}</ul>
              </div>
            )}
            {p.sections.length > 0 && (
              <div className={styles.profileRow}>
                <span>Sections</span>
                <ul>{p.sections.map((x) => <li key={x.title + x.page}>{x.title} <PageBtn n={x.page} onGoTo={onGoTo} /></li>)}</ul>
              </div>
            )}
          </details>
        </li>
        {turns.length === 0 && (
          <li className={styles.chatEmpty}>
            <p>Ask anything about this document. Answers come only from its text, with the pages they&apos;re from.</p>
            <div className={styles.chatChips} role="group" aria-label="Suggested questions">
              {chips.map((c) => <button key={c} type="button" onClick={() => void ask(c)} disabled={busy || !ready}>{c}</button>)}
            </div>
          </li>
        )}
        {turns.map((t, i) => (
          <li key={i} className={styles.chatTurn}>
            <p className={styles.chatQ}>{t.q}</p>
            <div className={styles.chatA} aria-busy={!t.done} data-abstained={t.abstained || undefined}>
              {t.done ? (
                <Formatted text={t.a} onGoTo={onGoTo} />
              ) : (
                // While it's working: one quiet line with a glimpse of the latest words.
                <p className={styles.chatThinking} role="status">
                  <span className={styles.chatDots} aria-hidden="true"><i /><i /><i /></span>
                  <span>Thinking…</span>
                  {t.a && <span className={styles.chatPeek} aria-hidden="true">{t.a.replace(/\s+/g, " ").slice(-70)}</span>}
                </p>
              )}
              {t.done && !t.abstained && t.pages.length > 0 && !new RegExp(CITE.source, "i").test(t.a) && (
                <p className={styles.chatFrom}>From {t.pages.map((n) => <PageBtn key={n} n={n} onGoTo={onGoTo} />)}</p>
              )}
              {t.done && t.notes.length > 0 && (
                <details className={styles.chatMore}>
                  <summary>How this was answered</summary>
                  {t.notes.map((n) => <p key={n}>{n}</p>)}
                </details>
              )}
            </div>
          </li>
        ))}
      </ol>
      {!ready && <p className={styles.chatStatus} role="status"><Loader2 size={14} className={styles.spin} aria-hidden="true" /> Loading the models…</p>}
      {ready && stale && !busy && <p className={styles.chatStatus}>The document changed since it was analysed; your next question analyses it again.</p>}
      {note && ready && !stale && turns.length === 0 && <p className={styles.chatStatus}>{note}</p>}
      <form className={styles.chatForm} onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
        <label htmlFor={id} className="visually-hidden">Ask about this document</label>
        <textarea
          id={id}
          className="textarea"
          rows={2}
          maxLength={500}
          value={question}
          placeholder="Ask about this document…"
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void ask(question);
            }
          }}
        />
        <div className={styles.chatActions}>
          {turns.length > 0 && (
            <button type="button" className="btn btn-quiet btn-sm" onClick={clearChat} disabled={busy}>
              <Trash2 size={14} aria-hidden="true" /> Clear
            </button>
          )}
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !question.trim() || !ready}>
            <ArrowUp size={15} aria-hidden="true" /> {busy ? "Answering…" : "Ask"}
          </button>
        </div>
      </form>
      <p className={styles.chatNote}>Runs on this device. Answers can be incomplete or wrong; check the cited pages.</p>
    </div>
  );
}
