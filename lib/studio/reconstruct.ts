// Reconstructs a source page as editable text over text-free raster artwork.
// No original PDF objects or hidden original text are copied to the new page.
import type { PDFPageProxy, TextItem, TextStyle } from "pdfjs-dist/types/src/display/api";
import { getDoc } from "./docs";
import { assets, commit, getState, uid } from "./store";
import type { FontFamily, StudioPage, TextObject } from "./types";
import { ToolError } from "../errors";
import { currentBudget, MiB } from "../limits";
import { canvasToBlob, loadPdfjs } from "../pdfjs";
import { textAppearanceKey } from "./text-appearance";
import { loadFonts, textWidth } from "./text-metrics";

const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw new ToolError("CANCELLED"); };

// PDF font names (subset prefix removed) of common fonts → the Studio font that matches them.
// The first six are metric-compatible: same character widths, so edited lines keep their length.
const NAMED: [RegExp, FontFamily][] = [
  [/arial|helvetica|arimo|liberation ?sans|nimbus ?sans|swiss/i, "Arimo"],
  [/times|tinos|liberation ?serif|nimbus ?rom/i, "Tinos"],
  [/courier|cousine|liberation ?mono|nimbus ?mono/i, "Cousine"],
  [/calibri|carlito/i, "Carlito"],
  [/cambria|caladea/i, "Caladea"],
  [/georgia|gelasio/i, "Gelasio"],
  [/source ?code|roboto ?mono|consol|menlo|monaco/i, "SourceCodePro"],
  [/roboto/i, "Roboto"],
  [/(^|[^a-z])inter([^a-z]|$)/i, "Inter"],
  [/open ?sans/i, "OpenSans"],
  [/montserrat/i, "Montserrat"],
  [/poppins/i, "Poppins"],
  [/raleway/i, "Raleway"],
  [/lora/i, "Lora"],
  [/merriweather/i, "Merriweather"],
  [/garamond/i, "Garamond"],
  [/playfair/i, "Playfair"],
  [/oswald/i, "Oswald"],
  [/caveat/i, "Caveat"],
  [/dancing/i, "DancingScript"],
  [/pacifico/i, "Pacifico"],
  [/(^|[^a-z])hind([^a-z]|$)/i, "Hind"],
  [/devanagari|mangal|kokila|aparajita|utsaah/i, "NotoDevanagari"],
];
// For fonts not named above: candidates of the same kind, picked by how closely they reproduce the line widths.
const CANDIDATES = {
  sans: ["Arimo", "Carlito", "Roboto", "OpenSans", "Inter"],
  serif: ["Tinos", "Gelasio", "Caladea", "Lora", "Merriweather", "Garamond"],
  mono: ["Cousine", "SourceCodePro"],
} satisfies Record<string, FontFamily[]>;

/** "ABCDEF+Georgia-BoldItalic" → "Georgia-BoldItalic". */
const cleanName = (name: string) => name.replace(/^[A-Z]{6}\+/, "");
export const isBold = (name: string) => /bold|black|heavy|semibold|demi|extrabold|ultrabold|(^|[-_ ])bd([-_ ]|$)/i.test(cleanName(name));
export const isItalic = (name: string) => /italic|oblique|(^|[-_ ])it([-_ ]|$)/i.test(cleanName(name));

/** The Studio font for a PDF font name, when the name says which font it is. */
export function namedFont(name: string): FontFamily | null {
  const n = cleanName(name);
  return NAMED.find(([re]) => re.test(n))?.[1] ?? null;
}

function fontKind(name: string, cssFamily: string): keyof typeof CANDIDATES {
  const n = cleanName(name);
  if (cssFamily === "monospace" || /mono|courier|consol|code|typewriter/i.test(n)) return "mono";
  if (/sans/i.test(n)) return "sans";
  if (cssFamily === "serif" || /serif|roman|book|antiqua|garamond|palatino|baskerville|caslon|century|bodoni|didot|minion|charter|crimson|cmr|lmr/i.test(n)) return "serif";
  return "sans";
}

/** Picks the candidate whose widths for these lines come closest to the PDF's own widths. */
async function closestFont(kind: keyof typeof CANDIDATES, lines: { text: string; size: number; width: number }[], bold: boolean, italic: boolean): Promise<FontFamily> {
  const { FONTS } = await import("./fonts");
  const sample = lines.slice(0, 40);
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !sample.length) return CANDIDATES[kind][0];
  const chars = sample.map((l) => l.text).join("");
  let best: FontFamily = CANDIDATES[kind][0];
  let bestError = Infinity;
  for (const family of CANDIDATES[kind]) {
    const css = FONTS[family].css;
    const font = (size: number) => `${italic ? "italic " : ""}${bold ? 700 : 400} ${size}px ${css}`;
    await document.fonts.load(font(16), chars).catch(() => undefined);
    let error = 0;
    for (const l of sample) {
      ctx.font = font(l.size);
      error += Math.abs(ctx.measureText(l.text).width - l.width) / Math.max(1, l.width);
    }
    if (error < bestError) [best, bestError] = [family, error];
  }
  return best;
}

/** Map the baseline through the page viewport, including source crop and rotation. */
export function reconstructText(
  item: TextItem, style: TextStyle, viewport: ReturnType<PDFPageProxy["getViewport"]>, pageId: string, name: string, color: string,
  font: FontFamily = namedFont(name) ?? "Helvetica", bold = isBold(name), italic = isItalic(name),
): TextObject {
  const a = viewport.transform, b = item.transform;
  const dx = a[0] * b[0] + a[2] * b[1], dy = a[1] * b[0] + a[3] * b[1];
  const [bx, by] = viewport.convertToViewportPoint(b[4], b[5]);
  // To 0.01 pt: PDFs often say 11.9999995 where 12 is meant.
  const size = Math.max(1, Math.round(Math.hypot(b[2], b[3]) * 100) / 100);
  const angle = Math.atan2(dy, dx);
  // Some PDF.js fallback fonts report NaN metrics rather than leaving them out.
  const descentRatio = Number.isFinite(style.descent) ? style.descent : -0.2;
  const ascent = size * (Number.isFinite(style.ascent) ? style.ascent : 1 + descentRatio);
  const descent = size * Math.abs(descentRatio);
  const w = Math.max(20, Math.abs(item.width) + 8), h = Math.max(size, ascent + descent) + 4;
  const lx = 2 - w / 2, ly = 2 + ascent - h / 2;
  return {
    id: uid("t"), pageId, type: "text", text: item.str, font, size, bold, italic,
    color, underline: false, align: "left", lineHeight: 1, background: null, opacity: 1,
    x: bx - lx * Math.cos(angle) + ly * Math.sin(angle) - w / 2,
    y: by - lx * Math.sin(angle) - ly * Math.cos(angle) - h / 2,
    w, h, rotation: (angle * 180 / Math.PI + 360) % 360,
  };
}

// Word's bullets and check boxes come from symbol fonts (Symbol, Wingdings) as private-use codes.
const PRIVATE_SIGNS: Record<number, string> = {
  0xf0b7: "•", 0xf0a7: "▪", 0xf0d8: "➢", 0xf076: "❖", 0xf0fc: "✓", 0xf0fb: "✗", 0xf06c: "●", 0xf06e: "■", 0xf071: "❑", 0xf075: "◆", 0xf0a8: "□",
};

/**
 * Text as it should be edited: accents composed, typographic ligatures (ﬁ, ﬂ) as letters, CJK
 * radicals and compatibility ideographs as the characters they stand for, symbol-font bullets as
 * real signs (other private-use codes are bullets far more often than not), and no control
 * characters (glyphs the PDF gives no text for).
 */
export function cleanText(s: string): string {
  return s
    .normalize("NFC")
    .replace(/[\ufb00-\ufb06\u2e80-\u2fdf\uf900-\ufaff]/g, (c) => c.normalize("NFKC"))
    .replace(/[\ue000-\uf8ff]/g, (c) => PRIVATE_SIGNS[c.charCodeAt(0)] ?? "•")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
}

type LineMetrics = { baseline: number; width: number; lines?: NonNullable<TextObject["appearance"]>["lines"] };
const LIST_START = /^\s*([•▪◦‣●○■□–—*-]|\d{1,3}[.)]|[a-z][.)])\s/i;
const SENTENCE_END = /[.!?:;]["'”’)]?\s*$/;

/**
 * Lines of running text become paragraphs, so an edit re-wraps within the paragraph's
 * width like a word processor. Only clear cases are grouped: same font, size and colour,
 * regular spacing, aligned left edges, lines that run on to the right, no list markers,
 * no other text sharing a line (e.g. a bold word mid-sentence), and long enough lines.
 * Table cells, lists, columns and headings stay separate lines.
 */
export function groupParagraphs(lines: TextObject[], metrics: Map<string, LineMetrics>): TextObject[] {
  const geo = new Map(lines.map((o) => {
    const m = metrics.get(o.id)!;
    return [o.id, { left: o.x + 2, base: o.y + m.baseline, right: o.x + 2 + m.width, width: m.width }];
  }));
  const at = (o: TextObject) => geo.get(o.id)!;
  // Lines continued by other text on the same baseline (a bold word mid-sentence, a link)
  // keep their own boxes. Text across a column gutter doesn't count.
  const crowded = new Set<string>();
  const level = lines.filter((o) => o.rotation === 0).sort((a, b) => at(a).base - at(b).base);
  for (let i = 0; i < level.length; i++) {
    const A = at(level[i]);
    for (let j = i + 1; j < level.length && at(level[j]).base - A.base < level[i].size * 0.35; j++) {
      const B = at(level[j]);
      if (Math.max(A.left, B.left) - Math.min(A.right, B.right) > Math.max(level[i].size, level[j].size) * 1.5) continue;
      crowded.add(level[i].id);
      crowded.add(level[j].id);
    }
  }
  const fits = (group: TextObject[], o: TextObject) => {
    const last = group[group.length - 1], A = at(last), B = at(o), s = last.size;
    if (o.font !== last.font || o.bold !== last.bold || o.italic !== last.italic || o.color !== last.color || Math.abs(o.size - s) > 0.3) return false;
    const d = B.base - A.base;
    if (d < s || d > s * 2) return false;
    if (group.length >= 2 && Math.abs(d - (A.base - at(group[group.length - 2]).base)) > s * 0.12) return false;
    // Left edges line up; only the first line may be indented.
    if (group.length >= 2 ? Math.abs(B.left - at(group[1]).left) > s * 0.3 : B.left > A.left + s * 0.3 || A.left - B.left > s * 3) return false;
    if (LIST_START.test(o.text)) return false;
    // A capital after a line with no closing punctuation starts something new: a list item
    // or table row whose bullet or border is drawn rather than typed.
    const word = o.text.trim().split(/\s+/)[0] ?? "";
    if (/^\p{Lu}/u.test(word) && !SENTENCE_END.test(last.text)) return false;
    const right = Math.max(B.right, ...group.map((g) => at(g).right));
    // So does a line whose first word would have fitted at the end of the line before.
    if (A.right + (B.width * (word.length + 1)) / Math.max(1, o.text.trim().length) < right - s * 0.5) return false;
    // A short line that ends a sentence ends the paragraph.
    return !(SENTENCE_END.test(last.text) && A.right < right - s * 2);
  };
  const out: TextObject[] = [];
  let group: TextObject[] = [];
  const flush = () => {
    const widths = group.map((g) => at(g).width);
    const widest = Math.max(0, ...widths);
    const long = group.length >= 2 && widest >= group[0].size * 12 && widths.slice(0, -1).every((w) => w >= widest * 0.5);
    if (!long) out.push(...group);
    else {
      const first = group[0], last = group[group.length - 1], g = group.map(at);
      const left = Math.min(...g.map((x) => x.left)), right = Math.max(...g.map((x) => x.right));
      let text = "";
      const parts = group.map((o, i) => {
        const t = o.text.replace(/\s+$/, "");
        // A line ending in a hyphen continues the word on the next line.
        if (i > 0 && !/[-‐]$/.test(text)) text += " ";
        const part = { text: t, x: g[i].left - left + 2, baseline: g[i].base - first.y, width: g[i].width, start: text.length };
        text += t;
        return part;
      });
      // Lines that all end at the right margin (but the last) were justified.
      const justified = group.length >= 3 && g.slice(0, -1).every((x) => right - x.right < Math.max(1, first.size * 0.1));
      // Text starts 2 pt inside the box, as in single lines; convertPage widens the box if the
      // replacement font runs wider, so re-wrapping keeps the original line breaks.
      const paragraph: TextObject = {
        ...first, id: uid("t"), text, x: left - 2, y: first.y, w: right - left + 4.5, h: last.y + last.h - first.y, align: justified ? "justify" : "left",
        lineHeight: (g[g.length - 1].base - g[0].base) / (group.length - 1) / first.size,
      };
      metrics.set(paragraph.id, { baseline: g[0].base - first.y, width: right - left, lines: parts });
      out.push(paragraph);
    }
    group = [];
  };
  for (const o of lines) {
    if (o.rotation !== 0 || crowded.has(o.id)) {
      flush();
      out.push(o);
      continue;
    }
    if (group.length && !fits(group, o)) flush();
    group.push(o);
  }
  flush();
  return out;
}

async function convert(page: StudioPage, signal?: AbortSignal) {
  const bytes = page.docId ? assets.get(page.docId)?.bytes : undefined;
  if (!page.docId || !getDoc(page.docId) || !bytes) throw new ToolError("ENGINE_INIT");
  // A short-lived copy that keeps the fonts' names and kinds, which viewing doesn't need.
  const { openPdf } = await import("../pdfjs");
  const opened = await openPdf(bytes, undefined, { fontExtraProperties: true });
  try {
    return await convertPage(page, await opened.doc.getPage(page.srcIndex + 1), signal);
  } finally {
    await opened.close();
  }
}

async function convertPage(page: StudioPage, pdf: PDFPageProxy, signal?: AbortSignal) {
  const { OPS, AnnotationMode } = await loadPdfjs();
  const [content, operators] = await Promise.all([pdf.getTextContent(), pdf.getOperatorList()]);
  cancelled(signal);
  // Comments, highlights, stamps and form fields become part of the page's picture (their text
  // included), so the page can still be edited; links on a converted page become plain text.
  const flatten = (await pdf.getAnnotations()).some((annotation) => annotation.subtype !== "Link");
  const items = content.items.filter((item): item is TextItem => "str" in item && !!item.str.trim());
  if (!items.length) return null;
  if (items.length > 10_000) throw new ToolError("TOO_LARGE", "This page has too many text fragments to edit comfortably.");
  if (items.some((item) => item.dir === "ttb")) throw new ToolError("UNSUPPORTED", "Vertical text cannot be converted accurately yet.");
  const textOps = new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]);
  const runs: { start: number; end: number; color: string }[] = [];
  let all = "", color = "#000000", mode = 0, opacity = 1;
  const stack: { color: string; mode: number; opacity: number }[] = [];
  let annotationDepth = 0;
  for (let i = 0; i < operators.fnArray.length; i++) {
    const op = operators.fnArray[i], args = operators.argsArray[i];
    // An annotation's own drawing (a comment's text, a form field's value) isn't page text.
    if (op === OPS.beginAnnotation) annotationDepth++;
    else if (op === OPS.endAnnotation) annotationDepth--;
    if (annotationDepth > 0) continue;
    if (op === OPS.save) stack.push({ color, mode, opacity });
    else if (op === OPS.restore) { const previous = stack.pop(); if (previous) ({ color, mode, opacity } = previous); }
    else if (op === OPS.setTextRenderingMode) mode = args[0];
    else if (op === OPS.setGState) {
      for (const [key, value] of args[0] as [string, unknown][]) if (key === "ca" && typeof value === "number") opacity = value;
    }
    else if (op === OPS.setFillRGBColor && typeof args[0] === "string") color = args[0];
    else if (textOps.has(op)) {
      // Invisible OCR overlays still have their words in an image. Clipping text
      // changes surrounding artwork. Neither can safely use this conversion.
      if (mode !== 0 || opacity !== 1) throw new ToolError("UNSUPPORTED", "This page uses invisible, transparent, outlined or clipping text. Its text cannot be converted safely yet.");
      const glyphs = args.flat().filter((glyph: unknown): glyph is { unicode: string } => !!glyph && typeof glyph === "object" && "unicode" in glyph);
      // Cleaned like the extracted text, so a ligature glyph (ﬃ) matches its letters (ffi).
      const value = cleanText(glyphs.map((glyph: { unicode: string }) => glyph.unicode).join("")).replace(/\s/g, "");
      runs.push({ start: all.length, end: all.length + value.length, color });
      all += value;
    }
  }
  const viewport = pdf.getViewport({ scale: 1, rotation: (pdf.rotate + page.rotation) % 360 });
  let cursor = 0;
  // Each fragment's font, colour and position (along and across its writing direction) on the page.
  const fragments = items.map((item) => {
    const style = content.styles[item.fontName] ?? { fontFamily: "sans-serif", ascent: 0.8, descent: -0.2, vertical: false };
    let name = style.fontFamily ?? "Helvetica";
    let flags = { bold: false, italic: false, serif: style.fontFamily === "serif", mono: style.fontFamily === "monospace" };
    try {
      const font = pdf.commonObjs.get(item.fontName) as { name?: string; bold?: boolean; black?: boolean; italic?: boolean; isSerifFont?: boolean; isMonospace?: boolean } | undefined;
      name = font?.name ?? name;
      flags = { bold: !!(font?.bold || font?.black), italic: !!font?.italic, serif: font?.isSerifFont ?? flags.serif, mono: font?.isMonospace ?? flags.mono };
    } catch { /* Font-family fallback. */ }
    const key = cleanText(item.str).replace(/\s/g, "");
    const at = all.indexOf(key, cursor);
    // Unmatched text takes the colour of the text drawn next, not black.
    const run = at >= 0 ? runs.find((r) => at >= r.start && at < r.end) : runs.find((r) => r.end > cursor);
    if (at >= 0) cursor = at + key.length;
    const a = viewport.transform, b = item.transform;
    const dx = a[0] * b[0] + a[2] * b[1], dy = a[1] * b[0] + a[3] * b[1];
    const len = Math.hypot(dx, dy) || 1;
    const [ox, oy] = viewport.convertToViewportPoint(b[4], b[5]);
    const ux = dx / len, uy = dy / len;
    return {
      item: { ...item, str: cleanText(item.str) }, style, name, color: run?.color ?? "#000000", ox, oy, ux, uy, serif: flags.serif, mono: flags.mono,
      bold: flags.bold || isBold(name), italic: flags.italic || isItalic(name),
      size: Math.max(1, Math.hypot(b[2], b[3])), along: ox * ux + oy * uy, across: -ox * uy + oy * ux,
    };
  });
  // Many PDFs split a line into words or pieces. Pieces that continue the same line in the
  // same font and colour become one line, so a sentence is edited as a sentence. Another font
  // continues the line too when it only draws signs (an arrow, a tick, an emoji, a currency sign:
  // the PDF's maker took them from a fallback font) or carries on inside a word (a ligature);
  // a change of style between words (a bold word) stays separate.
  const letters = (t: string) => /\p{L}/u.test(t);
  const lines: typeof fragments = [];
  for (const f of fragments) {
    const prev = lines[lines.length - 1];
    if (
      prev && prev.color === f.color && Math.abs(prev.size - f.size) < 0.5 &&
      Math.abs(prev.ux - f.ux) < 0.01 && Math.abs(prev.uy - f.uy) < 0.01 && Math.abs(prev.across - f.across) < prev.size * 0.2
    ) {
      const gap = f.along - (prev.along + Math.abs(prev.item.width));
      const sameFont = prev.item.fontName === f.item.fontName;
      const signs = !letters(prev.item.str) || !letters(f.item.str);
      const midWord = gap < prev.size * 0.1 && !/\s$/.test(prev.item.str) && !/^\s/.test(f.item.str);
      if ((sameFont || signs || midWord) && gap > -prev.size * 0.3 && gap < prev.size * 0.8) {
        // A line that began with signs takes the font of its words.
        if (!sameFont && !letters(prev.item.str) && letters(f.item.str)) {
          Object.assign(prev, { style: f.style, name: f.name, bold: f.bold, italic: f.italic, serif: f.serif, mono: f.mono });
          prev.item = { ...prev.item, fontName: f.item.fontName };
        }
        const space = gap > prev.size * 0.15 && !/\s$/.test(prev.item.str) && !/^\s/.test(f.item.str) ? " " : "";
        prev.item = { ...prev.item, str: prev.item.str + space + f.item.str, width: f.along + Math.abs(f.item.width) - prev.along };
        continue;
      }
    }
    lines.push(f);
  }
  // One Studio font per PDF font: the one it names, or the closest match by kind and width.
  const chosen = new Map<string, FontFamily>();
  for (const f of lines) {
    if (chosen.has(f.item.fontName)) continue;
    const same = lines.filter((l) => l.item.fontName === f.item.fontName);
    chosen.set(f.item.fontName, namedFont(f.name) ?? (await closestFont(
      fontKind(f.name, f.mono ? "monospace" : f.serif ? "serif" : f.style.fontFamily),
      same.map((l) => ({ text: l.item.str, size: l.size, width: Math.abs(l.item.width) })),
      f.bold,
      f.italic,
    )));
  }
  cancelled(signal);
  const metrics = new Map<string, LineMetrics>();
  const separate = lines.map((f) => {
    const object = reconstructText(f.item, f.style, viewport, page.id, f.name, f.color, chosen.get(f.item.fontName)!, f.bold, f.italic);
    const angle = object.rotation * Math.PI / 180;
    metrics.set(object.id, { baseline: -(f.ox - object.x - object.w / 2) * Math.sin(angle) + (f.oy - object.y - object.h / 2) * Math.cos(angle) + object.h / 2, width: Math.max(1, Math.abs(f.item.width)) });
    return object;
  }).filter((item) => {
    // Text fully outside a source crop box must not appear around the new page.
    const angle = item.rotation * Math.PI / 180;
    const hw = (Math.abs(Math.cos(angle)) * item.w + Math.abs(Math.sin(angle)) * item.h) / 2;
    const hh = (Math.abs(Math.sin(angle)) * item.w + Math.abs(Math.cos(angle)) * item.h) / 2;
    const cx = item.x + item.w / 2, cy = item.y + item.h / 2;
    return cx + hw > 0 && cy + hh > 0 && cx - hw < viewport.width && cy - hh < viewport.height;
  });
  const text = groupParagraphs(separate, metrics);
  if (!text.length) return null;
  const paragraphs = text.filter((o) => metrics.get(o.id)?.lines);
  if (paragraphs.length) {
    await loadFonts(paragraphs);
    cancelled(signal);
    for (const o of paragraphs) {
      const m = metrics.get(o.id)!;
      const widest = Math.max(...m.lines!.map((l) => l.x - 2 + textWidth(o, l.text)));
      o.w = Math.max(o.w, widest + 4.5);
    }
  }
  // Every character stays editable: signs come from symbol fonts, and text with characters no
  // font here has (emoji, other scripts) is exported as a picture of the text (lib/studio/export).
  let scale = 200 / 72;
  const pixels = viewport.width * viewport.height * scale * scale;
  if (pixels > currentBudget().maxPagePixels) scale *= Math.sqrt(currentBudget().maxPagePixels / pixels);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(viewport.width * scale));
  canvas.height = Math.max(1, Math.ceil(viewport.height * scale));
  cancelled(signal);
  // Which operators belong to an annotation, worked out as the operator list streams in.
  const scans = new WeakMap<object, { marks: boolean[]; depth: number }>();
  const inAnnotation = (index: number, list: { fnArray: number[] }) => {
    let scan = scans.get(list);
    if (!scan) scans.set(list, (scan = { marks: [], depth: 0 }));
    for (let i = scan.marks.length; i < list.fnArray.length; i++) {
      if (list.fnArray[i] === OPS.beginAnnotation) scan.depth++;
      scan.marks.push(scan.depth > 0);
      if (list.fnArray[i] === OPS.endAnnotation) scan.depth--;
    }
    return scan.marks[index];
  };
  const annotationMode = flatten ? AnnotationMode.ENABLE : AnnotationMode.DISABLE;
  const task = pdf.render({ canvas, viewport: pdf.getViewport({ scale, rotation: viewport.rotation }), background: "#ffffff", annotationMode,
    operationsFilter: (index, list) => !textOps.has(list.fnArray[index]) || inAnnotation(index, list),
  });
  const abort = () => task.cancel();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    await task.promise;
    cancelled(signal);
    const blob = await canvasToBlob(canvas, "image/png");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Keep the actual glyph pixels instead of immediately substituting a font.
    // Difference against the text-free artwork leaves background pixels clear,
    // so moving/deleting a line cannot cover or erase the artwork underneath.
    const background = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    const original = pdf.render({ canvas, viewport: pdf.getViewport({ scale, rotation: viewport.rotation }), background: "#ffffff", annotationMode });
    const abortOriginal = () => original.cancel();
    signal?.addEventListener("abort", abortOriginal, { once: true });
    try { await original.promise; } finally { signal?.removeEventListener("abort", abortOriginal); }
    cancelled(signal);
    const glyphs = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < glyphs.data.length; i += 4) {
      if (glyphs.data[i] === background.data[i] && glyphs.data[i + 1] === background.data[i + 1] && glyphs.data[i + 2] === background.data[i + 2]) glyphs.data[i + 3] = 0;
    }
    canvas.getContext("2d")!.putImageData(glyphs, 0, 0);
    const appearances: { id: string; bytes: Uint8Array }[] = [];
    const crop = document.createElement("canvas");
    try {
      for (const item of text) {
        cancelled(signal);
        crop.width = Math.max(1, Math.ceil(item.w * scale));
        crop.height = Math.max(1, Math.ceil(item.h * scale));
        const ctx = crop.getContext("2d")!;
        ctx.scale(crop.width / item.w, crop.height / item.h);
        const parts = metrics.get(item.id)?.lines;
        if (parts) {
          // Only a paragraph's own lines: never glyphs of a neighbouring column inside its box.
          ctx.beginPath();
          for (const l of parts) ctx.rect(l.x - 2, l.baseline - item.size * 1.15, l.width + 4, item.size * 1.6);
          ctx.clip();
        }
        ctx.translate(item.w / 2, item.h / 2);
        ctx.rotate(-item.rotation * Math.PI / 180);
        ctx.translate(-item.x - item.w / 2, -item.y - item.h / 2);
        ctx.drawImage(canvas, 0, 0, viewport.width, viewport.height);
        const id = uid("g");
        appearances.push({ id, bytes: new Uint8Array(await (await canvasToBlob(crop, "image/png")).arrayBuffer()) });
        item.appearance = { assetId: id, key: textAppearanceKey(item), ...metrics.get(item.id) };
      }
    } finally { crop.width = crop.height = 0; }
    cancelled(signal);
    return { page: { ...page, docId: null, srcIndex: 0, baseRotation: 0, rotation: 0, width: viewport.width, height: viewport.height } as StudioPage, text, bytes, appearances, flatten };
  } finally {
    signal?.removeEventListener("abort", abort);
    canvas.width = canvas.height = 0;
  }
}

/** Atomically replaces selected source pages; undo restores the untouched PDF. */
export async function makeTextEditable(ids: string[], onStage: (stage: string) => void, signal?: AbortSignal) {
  const before = getState();
  if (before.locked) throw new ToolError("UNSUPPORTED", "Unlock the document before editing its text.");
  const targets = before.pages.filter((p) => ids.includes(p.id) && p.docId);
  if (!targets.length) throw new ToolError("UNSUPPORTED", "This page is already editable.");
  const converted: NonNullable<Awaited<ReturnType<typeof convert>>>[] = [];
  let bytes = 0, fragments = 0;
  for (let i = 0; i < targets.length; i++) {
    cancelled(signal);
    onStage(`Preparing page ${i + 1} of ${targets.length}`);
    const result = await convert(targets[i], signal);
    if (!result) continue;
    bytes += result.bytes.byteLength + result.appearances.reduce((sum, a) => sum + a.bytes.byteLength, 0);
    fragments += result.text.length;
    if (bytes > currentBudget().totalMiB * MiB || fragments > 50_000) throw new ToolError("TOO_LARGE", "Convert fewer pages at a time to stay within this device’s memory limit.");
    converted.push(result);
  }
  cancelled(signal);
  if (!converted.length) throw new ToolError("UNSUPPORTED", "This page has no selectable text. Scanned pages need OCR, which is not available yet.");
  const now = getState();
  if (now.locked || now.pages !== before.pages || now.objects !== before.objects) throw new ToolError("CANCELLED", "The document changed during conversion. Try again.");
  const pages = new Map<string, StudioPage>();
  for (const result of converted) {
    for (const a of result.appearances) assets.set(a.id, { bytes: a.bytes, mime: "image/png", url: URL.createObjectURL(new Blob([a.bytes as BlobPart], { type: "image/png" })) });
    const id = uid("b");
    assets.set(id, { bytes: result.bytes, mime: "image/png", url: URL.createObjectURL(new Blob([result.bytes as BlobPart], { type: "image/png" })) });
    pages.set(result.page.id, { ...result.page, backgroundAssetId: id });
  }
  const text = converted.flatMap((r) => r.text);
  commit((state) => ({ ...state, pages: state.pages.map((p) => pages.get(p.id) ?? p), objects: [...text, ...state.objects], selection: [] }));
  // How many pages had comments, highlights or form fields drawn into their picture.
  return { objects: text, flattened: converted.filter((r) => r.flatten).length };
}
