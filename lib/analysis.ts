// Deterministic document analysis over extracted text lines. No models, no
// network. Every function is pure so it can be unit-tested.
import type { TextLine } from "./text-extract";

export interface PageLines {
  /** 1-based page number. */
  page: number;
  width: number;
  height: number;
  lines: TextLine[];
}

/* ------------------------------------------------------------- Markdown */

const MD_SPECIAL = /([\\`*_{}[\]<>|])/g;

export function escapeMarkdown(text: string): string {
  let t = text.replace(MD_SPECIAL, "\\$1");
  // Characters that only matter at the start of a line.
  t = t.replace(/^(\s*)([#>+-])(\s)/, "$1\\$2$3").replace(/^(\s*)(\d+)([.)])(\s)/, "$1$2\\$3$4");
  return t;
}

const BULLET = /^([•◦▪▫‣∙·●○■□–—-]|\*)\s+/;
const NUMBERED = /^(\d{1,3}|[a-zA-Z])[.)]\s+/;

function median(values: number[]): number {
  return quantile(values, 0.5);
}

function quantile(values: number[], q: number): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) * q)];
}

/** Body text size: the median line height weighted by text length. */
export function bodySize(pages: PageLines[]): number {
  const weighted: number[] = [];
  for (const p of pages) for (const l of p.lines) for (let i = 0; i < Math.min(l.text.length, 200); i += 10) weighted.push(l.height);
  return median(weighted) || 10;
}

export interface MarkdownOptions {
  pageBreaks: boolean;
}

/** Reconstructs headings, lists and paragraphs. Tables become plain lines. */
export function toMarkdown(pages: PageLines[], opts: MarkdownOptions): string {
  const body = bodySize(pages);
  const out: string[] = [];
  for (const p of pages) {
    if (opts.pageBreaks && p.page > pages[0].page) out.push(`<!-- page ${p.page} -->`);
    const gaps: number[] = [];
    for (let i = 1; i < p.lines.length; i++) {
      const g = p.lines[i - 1].y - p.lines[i].y;
      if (g > 0) gaps.push(g);
    }
    // Lower quartile: the normal line spacing, unaffected by headings and paragraph gaps.
    const typicalGap = quantile(gaps, 0.25);
    let para: string[] = [];
    const flush = () => {
      if (para.length) out.push(para.join(" ").replace(/(\w)- (\p{Ll})/gu, "$1$2"));
      para = [];
    };
    for (let i = 0; i < p.lines.length; i++) {
      const l = p.lines[i];
      const ratio = l.height / body;
      const text = l.text.trim();
      const prevGap = i > 0 ? p.lines[i - 1].y - l.y : Infinity;
      const isHeading = ratio >= 1.15 && text.length <= 120 && !/[.,;:]$/.test(text);
      if (isHeading) {
        flush();
        const level = ratio >= 1.6 ? 1 : ratio >= 1.3 ? 2 : 3;
        out.push(`${"#".repeat(level)} ${escapeMarkdown(text)}`);
        continue;
      }
      const bullet = BULLET.exec(text);
      const numbered = bullet ? null : NUMBERED.exec(text);
      if (bullet || numbered) {
        flush();
        const rest = text.slice((bullet ?? numbered)![0].length);
        out.push(bullet ? `- ${escapeMarkdown(rest)}` : `1. ${escapeMarkdown(rest)}`);
        continue;
      }
      const lastOut = out[out.length - 1];
      const continuesList = para.length === 0 && lastOut && /^(-|1\.) /.test(lastOut) && prevGap > 0 && prevGap <= typicalGap * 1.2 && l.x > 0;
      if (continuesList && /^\p{Ll}/u.test(text)) {
        out[out.length - 1] = `${lastOut} ${escapeMarkdown(text)}`;
        continue;
      }
      if (para.length && (prevGap <= 0 || (typicalGap > 0 && prevGap > typicalGap * 1.45))) flush();
      para.push(escapeMarkdown(text));
    }
    flush();
  }
  return out.join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/* ------------------------------------------------------------- Keywords */

export const STOPWORDS = new Set(
  `a about above after again against all also am an and any are as at be because been before being below between both
  but by can could did do does doing down during each either else even ever every few for from further get got had has
  have having he her here hers herself him himself his how however i if in into is it its itself just let like made make
  many may me might more most much must my myself neither no nor not now of off often on once only or other our ours
  ourselves out over own per perhaps please same see seen several shall she should since so some such than that the
  their theirs them themselves then there these they this those though through thus to too under until up upon us use
  used using very via was we well were what when where whether which while who whom whose why will with within without
  would yet you your yours yourself yourselves page pages one two three also etc eg ie`.split(/\s+/),
);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*[\p{L}\p{N}]|[\p{L}]/gu) ?? []).map((t) =>
    t.replace(/[’']s$/, ""),
  );
}

export interface Keyword {
  term: string;
  score: number;
  count: number;
  pages: number[];
}

/** TF-IDF over pages (pages act as documents), with single words and two-word phrases. */
export function extractKeywords(pages: PageLines[], limit = 25): Keyword[] {
  const docs = pages.map((p) => {
    const tokens = tokenize(p.lines.map((l) => l.text).join(" "));
    const terms: string[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const a = tokens[i];
      const okA = a.length >= 3 && !STOPWORDS.has(a) && !/^\d+$/.test(a);
      if (okA) terms.push(a);
      const b = tokens[i + 1];
      if (okA && b && b.length >= 3 && !STOPWORDS.has(b) && !/^\d+$/.test(b)) terms.push(`${a} ${b}`);
    }
    return { page: p.page, terms };
  });
  const df = new Map<string, number>();
  const tf = new Map<string, { count: number; pages: Set<number> }>();
  for (const d of docs) {
    const seen = new Set<string>();
    for (const t of d.terms) {
      const e = tf.get(t) ?? { count: 0, pages: new Set<number>() };
      e.count++;
      e.pages.add(d.page);
      tf.set(t, e);
      if (!seen.has(t)) {
        df.set(t, (df.get(t) ?? 0) + 1);
        seen.add(t);
      }
    }
  }
  const n = Math.max(docs.length, 1);
  const scored: Keyword[] = [];
  for (const [term, { count, pages: pg }] of tf) {
    const isPhrase = term.includes(" ");
    if (isPhrase && count < 2) continue;
    const idf = n > 1 ? Math.log((1 + n) / (1 + (df.get(term) ?? 0))) + 1 : 1;
    const score = (1 + Math.log(count)) * idf * (isPhrase ? 1.5 : 1);
    scored.push({ term, score, count, pages: [...pg].sort((a, b) => a - b) });
  }
  scored.sort((a, b) => b.score - a.score || b.count - a.count || a.term.localeCompare(b.term));
  // Drop single words that are fully covered by a higher-ranked phrase.
  const out: Keyword[] = [];
  for (const k of scored) {
    if (!k.term.includes(" ") && out.some((o) => o.term.includes(" ") && o.term.split(" ").includes(k.term) && o.count >= k.count)) continue;
    out.push(k);
    if (out.length >= limit) break;
  }
  return out.map((k) => ({ ...k, score: Math.round(k.score * 100) / 100 }));
}

/** CSV cell that can't be interpreted as a spreadsheet formula. */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/* -------------------------------------------------------- Privacy scan */

export type FindingKind = "email" | "phone" | "card" | "iban" | "us-ssn" | "ip" | "url" | "date";

export const KIND_LABELS: Record<FindingKind, string> = {
  email: "Email address",
  phone: "Phone number",
  card: "Payment card number",
  iban: "Bank account (IBAN)",
  "us-ssn": "US Social Security number",
  ip: "IP address",
  url: "Web address",
  date: "Date",
};

export interface Finding {
  kind: FindingKind;
  page: number;
  /** The matched text. */
  value: string;
  /** Matched text with most characters hidden, for reports. */
  masked: string;
  /** Short surrounding text with the match masked. */
  context: string;
  confidence: "high" | "medium";
}

export function luhn(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

export function ibanValid(raw: string): boolean {
  const s = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

export function mask(value: string, kind: FindingKind): string {
  if (kind === "email") {
    const [user, domain] = value.split("@");
    return `${user.slice(0, 1)}${"•".repeat(Math.max(1, user.length - 1))}@${domain}`;
  }
  const chars = [...value];
  const keep = kind === "url" || kind === "date" ? chars.length : 4;
  let seen = 0;
  const total = chars.filter((c) => /[\p{L}\p{N}]/u.test(c)).length;
  return chars
    .map((c) => {
      if (!/[\p{L}\p{N}]/u.test(c)) return c;
      seen++;
      return seen > total - keep ? c : "•";
    })
    .join("");
}

const PATTERNS: { kind: FindingKind; re: RegExp; check?: (m: string) => boolean; confidence: Finding["confidence"] }[] = [
  { kind: "email", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}\b/gi, confidence: "high" },
  { kind: "iban", re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, check: ibanValid, confidence: "high" },
  { kind: "card", re: /\b(?:\d[ -]?){12,18}\d\b/g, check: (m) => luhn(m.replace(/\D/g, "")) && m.replace(/\D/g, "").length <= 19, confidence: "high" },
  { kind: "us-ssn", re: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g, confidence: "medium" },
  { kind: "ip", re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, confidence: "medium" },
  { kind: "url", re: /\bhttps?:\/\/[^\s<>"')]+/gi, confidence: "high" },
  {
    kind: "phone",
    re: /(?<![\w.])(?:\+\d{1,3}[ .-]?)?(?:\(\d{1,4}\)[ .-]?)?\d{2,4}(?:[ .-]?\d{2,4}){1,4}(?!\w)(?!\.\d)/g,
    check: (m) => {
      const d = m.replace(/\D/g, "");
      return d.length >= 9 && d.length <= 15 && (/[+()]/.test(m) || /[ .-]/.test(m.trim()));
    },
    confidence: "medium",
  },
  {
    kind: "date",
    re: /\b(?:\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d{2}|(?:19|20)\d{2}-\d{2}-\d{2})\b/g,
    confidence: "medium",
  },
];

/** Finds likely personal data with validated patterns. Not exhaustive. */
export function scanPrivacy(pages: PageLines[], kinds: Set<FindingKind>): Finding[] {
  const findings: Finding[] = [];
  for (const p of pages) {
    const text = p.lines.map((l) => l.text).join("\n");
    const taken: [number, number][] = [];
    for (const pat of PATTERNS) {
      if (!kinds.has(pat.kind)) continue;
      for (const m of text.matchAll(pat.re)) {
        const start = m.index ?? 0;
        const end = start + m[0].length;
        if (taken.some(([a, b]) => start < b && end > a)) continue;
        const value = pat.kind === "url" ? m[0].replace(/[.,;:!?]+$/, "") : m[0].trim();
        if (pat.check && !pat.check(value)) continue;
        taken.push([start, end]);
        const masked = mask(value, pat.kind);
        const before = text.slice(Math.max(0, start - 30), start).replace(/\s+/g, " ");
        const after = text.slice(end, end + 30).replace(/\s+/g, " ");
        findings.push({ kind: pat.kind, page: p.page, value, masked, context: `…${before}${masked}${after}…`, confidence: pat.confidence });
      }
    }
  }
  return findings.sort((a, b) => a.page - b.page);
}

/* ------------------------------------------------------------ JSON */

export interface PdfJsonExport {
  schema: "playpdf.text-layout/1";
  coordinates: string;
  pageCount: number;
  pages: {
    number: number;
    width: number;
    height: number;
    lines: { text: string; x: number; y: number; size: number }[];
  }[];
}

/** Raw, deterministic text-with-positions export (nothing inferred). */
export function toJsonExport(pages: PageLines[], pageCount: number): PdfJsonExport {
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    schema: "playpdf.text-layout/1",
    coordinates: "PDF points; x from the left and y from the bottom of the unrotated page, at the text baseline.",
    pageCount,
    pages: pages.map((p) => ({
      number: p.page,
      width: r(p.width),
      height: r(p.height),
      lines: p.lines.map((l) => ({ text: l.text, x: r(l.x), y: r(l.y), size: r(l.height) })),
    })),
  };
}

/* -------------------------------------------------------- Duplicates */

/** 64-bit difference hash from a 9x8 grayscale grid, as a hex string. */
export function dHash(gray: Uint8ClampedArray | number[], width = 9, height = 8): string {
  let bits = "";
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width - 1; x++) bits += gray[y * width + x] > gray[y * width + x + 1] ? "1" : "0";
  }
  let hex = "";
  for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

export interface PageFingerprint {
  page: number;
  hash: string;
  /** Normalised text; empty for image-only pages. */
  text: string;
}

export interface DuplicateGroup {
  pages: number[];
  match: "identical-text" | "visual";
}

/**
 * Groups pages that look the same. Text must match exactly when both pages
 * have text; image-only pages are compared visually within `threshold` bits.
 */
export function groupDuplicates(prints: PageFingerprint[], threshold = 4): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const used = new Set<number>();
  for (let i = 0; i < prints.length; i++) {
    if (used.has(prints[i].page)) continue;
    const a = prints[i];
    const members = [a.page];
    let match: DuplicateGroup["match"] = a.text ? "identical-text" : "visual";
    for (let j = i + 1; j < prints.length; j++) {
      const b = prints[j];
      if (used.has(b.page)) continue;
      const visual = hamming(a.hash, b.hash) <= threshold;
      const same = a.text || b.text ? a.text === b.text && a.text.length > 0 && visual : visual;
      if (same) {
        members.push(b.page);
        used.add(b.page);
        if (!a.text) match = "visual";
      }
    }
    if (members.length > 1) {
      used.add(a.page);
      groups.push({ pages: members, match });
    }
  }
  return groups;
}

export function normalizeForCompare(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}
