"use client";

// Font measurements in the browser, for text that came from an uploaded PDF: lines sit on
// their original baseline and grow when edited; paragraphs re-wrap at their original width.
import { useSyncExternalStore } from "react";
import { FONTS } from "./fonts";
import type { TextObject } from "./types";
import { justifyGap, wrapLines, type WrappedLine } from "./wrap";

let ctx: CanvasRenderingContext2D | null = null;
const canvas = () => (ctx ??= document.createElement("canvas").getContext("2d"));
const fontString = (o: Pick<TextObject, "font" | "bold" | "italic">, px: number) => `${o.italic ? "italic " : ""}${o.bold ? 700 : 400} ${px}px ${FONTS[o.font].css}`;

const cache = new Map<string, { ascent: number; descent: number }>();
/** Ascent and descent per pixel of font size, as the browser lays the font out. */
function metrics(o: Pick<TextObject, "font" | "bold" | "italic">) {
  const key = fontString(o, 100);
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas();
  if (!c) return { ascent: 0.9, descent: 0.22 };
  c.font = key;
  const m = c.measureText("Hg");
  const ascent = Number.isFinite(m.fontBoundingBoxAscent) ? m.fontBoundingBoxAscent / 100 : 0.9;
  const descent = Number.isFinite(m.fontBoundingBoxDescent) ? m.fontBoundingBoxDescent / 100 : 0.22;
  const out = { ascent, descent };
  // Measured before the web font arrived: use it now, measure again later.
  if (document.fonts.check(key)) cache.set(key, out);
  return out;
}

/**
 * Where to start the text so its first baseline lands `baseline` points below the box's
 * top edge (CSS centres the font's own ascent+descent within the line height).
 */
export function baselineShift(o: TextObject, baseline: number, zoom: number): number {
  const { ascent, descent } = metrics(o);
  const size = o.size * zoom;
  const lineBox = o.lineHeight * size;
  const cssBaseline = (lineBox - (ascent + descent) * size) / 2 + ascent * size;
  return baseline * zoom - cssBaseline;
}

/** Where a text box's first baseline sits below its top, in points, as the page view lays it out. */
export function firstBaseline(o: TextObject): number {
  if (o.appearance?.baseline !== undefined) return o.appearance.baseline;
  const { ascent, descent } = metrics(o);
  return 2 + ((o.lineHeight - ascent - descent) * o.size) / 2 + ascent * o.size;
}

/** Space below a baseline to the bottom of its line, in points (descenders fit inside). */
export function lineBottom(o: TextObject): number {
  const { ascent, descent } = metrics(o);
  return Math.max(descent * o.size + 2, ((o.lineHeight - ascent - descent) * o.size) / 2 + descent * o.size);
}

/** Width of a line of text in points, including letter spacing. */
export function textWidth(o: TextObject, line: string): number {
  const c = canvas();
  if (!c) return line.length * o.size * 0.5;
  c.font = fontString(o, o.size);
  return c.measureText(line).width + Math.max(0, [...line].length - 1) * (o.letterSpacing ?? 0);
}

/** How far a PDF paragraph's first line starts in from the others, in points. */
export const paragraphIndent = (o: TextObject) => Math.max(0, (o.appearance?.lines?.[0]?.x ?? 2) - 2);

/** A PDF paragraph's lines, wrapped as on the page; the export uses the same breaks. */
export function paragraphLines(o: TextObject, text = o.text): WrappedLine[] {
  return wrapLines(text, (line) => textWidth(o, line), Math.max(1, o.w - 4), paragraphIndent(o));
}

/** Loads the web fonts (and the script subsets their text needs), so measurements are exact. */
export async function loadFonts(objects: TextObject[]) {
  await Promise.all(objects.map((o) => document.fonts.load(fontString(o, 16), o.text).catch(() => [])));
  cache.clear();
}

/** Re-renders when web fonts finish loading, so measurements made before then are corrected. */
let version = 0;
function subscribe(cb: () => void) {
  const on = () => {
    version++;
    cache.clear();
    cb();
  };
  document.fonts.addEventListener("loadingdone", on);
  return () => document.fonts.removeEventListener("loadingdone", on);
}
export const useFontsVersion = () => useSyncExternalStore(subscribe, () => version, () => 0);

/**
 * A picture of a text box's text, laid out as on the page view and drawn in the browser's
 * fonts, for text with characters no embeddable font has (emoji, scripts without a font yet).
 * About 290 dpi, so it prints sharply.
 */
export async function textPicture(o: TextObject): Promise<Uint8Array> {
  await loadFonts([o]);
  const k = Math.max(1, Math.min(4, 4096 / Math.max(o.w, o.h, 1)));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(o.w * k));
  c.height = Math.max(1, Math.ceil(o.h * k));
  const x = c.getContext("2d")!;
  x.scale(k, k);
  if (o.background) {
    x.fillStyle = o.background;
    x.fillRect(0, 0, o.w, o.h);
  }
  x.font = fontString(o, o.size);
  x.fillStyle = o.color;
  const ls = o.letterSpacing ?? 0;
  if (ls) (x as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${ls}px`;
  const fromPdf = o.appearance?.baseline !== undefined;
  const para = !!o.appearance?.lines;
  const room = Math.max(1, o.w - 4);
  const lines = fromPdf && !para
    ? o.text.split("\n").map((text) => ({ text, start: 0, end: true }))
    : para ? paragraphLines(o) : wrapLines(o.text, (t) => textWidth(o, t), room);
  const indent = para ? paragraphIndent(o) : 0;
  const top = firstBaseline(o);
  lines.forEach((l, i) => {
    const tw = textWidth(o, l.text);
    const first = i === 0 && (o.align === "left" || o.align === "justify") ? indent : 0;
    const gap = o.align === "justify" ? justifyGap(l, tw, room - first) : 0;
    const lx = o.align === "center" ? (o.w - tw) / 2 : o.align === "right" ? o.w - 2 - tw : 2 + first;
    const y = top + i * o.size * o.lineHeight;
    if (gap) {
      let at = lx;
      for (const part of l.text.split(/( +)/)) {
        if (!part) continue;
        if (!part.startsWith(" ")) x.fillText(part, at, y);
        at += textWidth(o, part) + ls + (part.startsWith(" ") ? gap * part.length : 0);
      }
    } else x.fillText(l.text, lx, y);
    if (o.underline && l.text) x.fillRect(lx, y + o.size * 0.12, gap ? room - first : tw, Math.max(0.5, o.size / 16));
  });
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/png"));
  c.width = c.height = 0;
  if (!blob) throw new Error("The text couldn't be drawn.");
  return new Uint8Array(await blob.arrayBuffer());
}
