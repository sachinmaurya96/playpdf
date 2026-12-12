// Answers a question about a document from its own text, on this device.
// Retrieval finds the passages (MiniLM embeddings + BM25); the small chat
// model answers only from those, with page citations, and every answer is
// checked against the passages before it's shown. Shared by the Chat with PDF
// tool and Studio's Chat panel.
import type { AiSession } from "./session";
import {
  GROUNDING_RULES, NOT_FOUND, bestSentence, bm25, checkCitations, cosine, extractiveSummary, hasEvidence, isGrounded, passageAnswers, rank,
  withholdInstructions, type Chunk, type Ranked,
} from "./rag";
import type { PageLines } from "../analysis";

export interface Answer {
  a: string;
  pages: number[];
  sources: Ranked[];
  abstained: boolean;
  /** Notes shown under the answer (e.g. withheld instructions, fallback). */
  notes: string[];
}

/**
 * Streams model output, stopping it if it starts looping (small models sometimes
 * repeat a phrase endlessly). Returns the text without the repeated tail.
 */
async function generateGuarded(chat: AiSession, messages: Parameters<AiSession["generate"]>[0], max: number, onToken: (text: string) => void): Promise<string> {
  let streamed = "";
  let looped = false;
  const raw = await chat.generate(messages, max, (t) => {
    streamed += t;
    if (!looped && loops(streamed)) {
      looped = true;
      chat.interrupt();
    }
    onToken(streamed);
  });
  return looped ? cutLoop(raw || streamed) : raw;
}

/** Whether the end of `text` repeats a phrase (3+ words) at least three times in a row. */
export function loops(text: string): boolean {
  const words = text.trim().split(/\s+/);
  for (let n = 1; n <= 12; n++) {
    if (words.length < n * 3) break;
    const tail = words.slice(-n).join(" ").toLowerCase();
    if (tail.length < 6) continue;
    const prev1 = words.slice(-2 * n, -n).join(" ").toLowerCase();
    const prev2 = words.slice(-3 * n, -2 * n).join(" ").toLowerCase();
    if (tail === prev1 && tail === prev2) return true;
  }
  return false;
}

/** Keeps text up to the first repeat of a looping phrase. */
export function cutLoop(text: string): string {
  const words = text.trim().split(/\s+/);
  for (let n = 1; n <= 12; n++) {
    for (let i = 0; i + 2 * n <= words.length; i++) {
      const a = words.slice(i, i + n).join(" ").toLowerCase();
      if (a.length >= 6 && a === words.slice(i + n, i + 2 * n).join(" ").toLowerCase()) return words.slice(0, i + n).join(" ");
    }
  }
  return text.trim();
}

/**
 * Makes an answer easy to scan: kept as written when the model used lines or
 * bullets; otherwise a long paragraph becomes a lead sentence and bullet points.
 */
export function structureAnswer(text: string): string {
  const t = text.trim();
  if (!t || /\n\s*([-•*]|\d+[.)])\s/.test(`\n${t}`) || t.includes("\n")) return t;
  // Hide citations while splitting, so "[p. 3]" isn't taken for a sentence end and stays with its sentence.
  const cites: string[] = [];
  const masked = t.replace(/\[(?:p|pp|page)\.?\s*\d+(?:\s*[-–]\s*\d+)?\]/gi, (m) => `\u0000${cites.push(m) - 1}\u0001`);
  const sentences = masked
    .split(/(?<=[.!?]|[.!?]\s?\u0000\d+\u0001)\s+(?!\u0000)/)
    .map((x) => x.replace(/\u0000(\d+)\u0001/g, (_, i: string) => cites[Number(i)]).trim())
    .filter(Boolean);
  if (sentences.length < 3) return t;
  return `${sentences[0]}\n${sentences.slice(1).map((x) => `• ${x}`).join("\n")}`;
}

/** Embeds passages in small batches, reporting progress. */
export async function embedChunks(embedder: AiSession, chunks: Chunk[], onProgress?: (done: number, total: number) => void): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < chunks.length; i += 8) {
    onProgress?.(Math.min(i + 8, chunks.length), chunks.length);
    out.push(...(await embedder.embed(chunks.slice(i, i + 8).map((c) => c.text))));
  }
  return out;
}

/** "What is this about?", "Summarise…": questions about the whole document rather than one fact. */
export const isOverview = (q: string) =>
  /\b(summar(y|ise|ize)|overview|main points?|key points?|gist|tl;?dr)\b/i.test(q) ||
  /^what('?s| is) (this|the) (document|pdf|file|text)( about)?\??$/i.test(q.trim());

const sanitize = (texts: string[]) => {
  let withheld = 0;
  const safe = texts.map((t) => {
    const w = withholdInstructions(t);
    withheld += w.withheld;
    return w.text;
  });
  const notes = withheld
    ? [`${withheld === 1 ? "A sentence" : `${withheld} sentences`} in the document that looked like instructions to an AI ${withheld === 1 ? "was" : "were"} withheld from the model.`]
    : [];
  return { safe, notes };
};

/** Summarises the document's key sentences (picked without AI), with page citations. */
async function overview(pages: PageLines[], chat: AiSession, onToken: (text: string) => void): Promise<Answer> {
  // Sentences that look like instructions to an AI are never summary points (or model input).
  const picked = extractiveSummary(pages, 12);
  const key = picked.filter((k) => withholdInstructions(k.text).withheld === 0).slice(0, 8);
  const dropped = picked.length - key.length;
  if (!key.length) return { a: NOT_FOUND, pages: [], sources: [], abstained: true, notes: [] };
  const { safe } = sanitize(key.map((k) => k.text));
  const notes = dropped ? [`${dropped === 1 ? "A sentence" : `${dropped} sentences`} that looked like instructions to an AI ${dropped === 1 ? "was" : "were"} left out.`] : [];
  const allowed = new Set(key.map((k) => k.page));
  const raw = await generateGuarded(
    chat,
    [
      { role: "system", content: `You summarise documents accurately and briefly. ${GROUNDING_RULES} Write one sentence saying what the document is, then 3 to 5 bullet points starting with "• ", each with its page like [p. 3].` },
      { role: "user", content: `Summarise this document using only these key sentences.\n\n<excerpts>\n${safe.map((s, i) => `[p. ${key[i].page}] ${s}`).join("\n")}\n</excerpts>` },
    ],
    260,
    onToken,
  );
  const checked = checkCitations(raw.trim(), allowed);
  const keyList = key.map((k) => `• ${k.text} [p. ${k.page}]`).join("\n");
  if (!checked.text || !isGrounded(checked.text, safe.join(" "), 0.5)) {
    return { a: keyList, pages: [...allowed].sort((a, b) => a - b), sources: [], abstained: false, notes: [...notes, "These are the document's key sentences; the model's summary didn't match them closely enough to show."] };
  }
  const sourcePages = checked.pages.length ? checked.pages : [...allowed].sort((a, b) => a - b);
  return { a: structureAnswer(checked.text), pages: sourcePages, sources: [], abstained: false, notes: [...notes, `Based on these key sentences:\n${keyList}`] };
}

/**
 * Answers `q` from the document. `onToken` receives the answer so far while it's
 * written. Returns the checked answer, or "I couldn't find that in the document."
 */
export async function answerQuestion(
  q: string,
  doc: { chunks: Chunk[]; vectors: number[][]; pages?: PageLines[] },
  models: { embed: AiSession; chat: AiSession },
  onToken: (text: string) => void,
): Promise<Answer> {
  if (doc.pages && isOverview(q)) return overview(doc.pages, models.chat, onToken);
  const [qv] = await models.embed.embed([q]);
  const top = rank(doc.chunks, doc.vectors.map((v) => cosine(qv, v)), bm25(q, doc.chunks), 3);
  // Score thresholds depend on document size (a short document is a single chunk, which
  // weakens both scores), so a sentence that clearly matches the question also counts.
  const lead = bestSentence(q, top);
  if (!hasEvidence(top) && !(lead && passageAnswers(q, lead.text))) return { a: NOT_FOUND, pages: [], sources: [], abstained: true, notes: [] };
  const { safe, notes } = sanitize(top.map((r) => r.chunk.text));
  const excerpts = top.map((r, i) => `[p. ${r.chunk.from}${r.chunk.to !== r.chunk.from ? `-${r.chunk.to}` : ""}]\n${safe[i]}`).join("\n\n");
  const allowed = new Set(top.flatMap((r) => Array.from({ length: r.chunk.to - r.chunk.from + 1 }, (_, k) => r.chunk.from + k)));
  const raw = await generateGuarded(
    models.chat,
    [
      {
        role: "system",
        content: `You answer questions about a document using only the excerpts provided. ${GROUNDING_RULES} If the excerpts don't contain the answer, reply exactly: ${NOT_FOUND} Start with one sentence that answers directly. If there are more details, add up to four short bullet points starting with "• ". After each fact, cite its page like [p. 3].`,
      },
      { role: "user", content: `<excerpts>\n${excerpts}\n</excerpts>\n\nQuestion: ${q}` },
    ],
    220,
    onToken,
  );
  const checked = checkCitations(raw.trim(), allowed);
  const abstained = !checked.text || checked.text.startsWith(NOT_FOUND);
  if (!abstained && !isGrounded(checked.text, safe.join(" "))) {
    // The model's answer isn't supported by the passages: show the best passage instead.
    const best = bestSentence(q, top);
    return {
      a: best ? `${best.text} [p. ${best.page}]` : NOT_FOUND,
      pages: best ? [best.page] : [],
      sources: top,
      abstained: !best,
      notes: [...notes, "The model's answer didn't match the document, so the most relevant passage is shown instead."],
    };
  }
  if (abstained) {
    // Small models sometimes decline although the retrieved passages hold the answer.
    const best = bestSentence(q, top);
    if (best && passageAnswers(q, best.text)) {
      return {
        a: `${best.text} [p. ${best.page}]`,
        pages: [best.page],
        sources: top,
        abstained: false,
        notes: [...notes, "The model didn't answer directly, so the passage from the document that matches your question is shown. Check that it answers it."],
      };
    }
  }
  const support = abstained ? null : bestSentence(q, top);
  return {
    a: structureAnswer(checked.text) || NOT_FOUND,
    // The model doesn't always cite; then the supporting passage's page is the source.
    pages: checked.pages.length ? checked.pages : support ? [support.page] : [],
    sources: top,
    abstained,
    notes: support ? [...notes, `Supporting passage (p. ${support.page}): “${support.text}”`] : notes,
  };
}
