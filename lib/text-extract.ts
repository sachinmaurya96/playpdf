// Text reconstruction from PDF.js text content. Reading order follows the
// document's content order, which is usually but not always the visual order.
import type { PDFPageProxy } from "pdfjs-dist";

export interface TextLine {
  text: string;
  /** Baseline y in PDF user space (up is positive). */
  y: number;
  x: number;
  height: number;
}

interface Item {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

export function linesFromItems(items: Item[]): TextLine[] {
  const lines: TextLine[] = [];
  let cur: TextLine | null = null;
  let lastEnd = 0;
  let breakNext = false;
  for (const it of items) {
    const [, , c, d, e, f] = it.transform;
    const h = Math.abs(it.height) || Math.hypot(c, d) || 10;
    if (it.str === "" && !it.hasEOL) continue;
    const newLine = !cur || breakNext || Math.abs(f - cur.y) > h * 0.5;
    if (newLine) {
      if (cur) lines.push(cur);
      cur = { text: it.str, y: f, x: e, height: h };
    } else if (cur) {
      const gap = e - lastEnd;
      const needsSpace = gap > h * 0.15 && !cur.text.endsWith(" ") && !it.str.startsWith(" ");
      cur.text += (needsSpace ? " " : "") + it.str;
      cur.height = Math.max(cur.height, h);
    }
    lastEnd = e + it.width;
    breakNext = !!it.hasEOL;
  }
  if (cur) lines.push(cur);
  return lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() })).filter((l) => l.text !== "");
}

export async function pageLines(page: PDFPageProxy): Promise<TextLine[]> {
  const tc = await page.getTextContent();
  const items = tc.items.filter((i): i is Extract<typeof i, { str: string }> => "str" in i) as unknown as Item[];
  return linesFromItems(items);
}

/** Joins lines into paragraphs, breaking where the vertical gap is unusually large. */
export function paragraphs(lines: TextLine[]): string[] {
  if (lines.length === 0) return [];
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const g = lines[i - 1].y - lines[i].y;
    if (g > 0) gaps.push(g);
  }
  const sorted = [...gaps].sort((a, b) => a - b);
  const typical = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const out: string[] = [];
  let para = lines[0].text;
  for (let i = 1; i < lines.length; i++) {
    const g = lines[i - 1].y - lines[i].y;
    const isBreak = g <= 0 || (typical > 0 && g > typical * 1.45);
    if (isBreak) {
      out.push(para);
      para = lines[i].text;
    } else {
      para = para.endsWith("-") && /^[a-z]/.test(lines[i].text) ? para.slice(0, -1) + lines[i].text : `${para} ${lines[i].text}`;
    }
  }
  out.push(para);
  return out;
}

export interface PlainTextOptions {
  markers: boolean;
  mode: "lines" | "paragraphs";
}

export function pageText(lines: TextLine[], mode: PlainTextOptions["mode"]): string {
  return mode === "lines" ? lines.map((l) => l.text).join("\n") : paragraphs(lines).join("\n\n");
}
