"use client";

// Font measurements in the browser, for text that came from an uploaded PDF: lines sit on
// their original baseline and grow when edited; paragraphs re-wrap at their original width.
import { useSyncExternalStore } from "react";
import { FONTS } from "./fonts";
import type { TextObject } from "./types";
import { wrapLines, type WrappedLine } from "./wrap";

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
