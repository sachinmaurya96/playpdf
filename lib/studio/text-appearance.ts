import type { TextObject } from "./types";

// Moving or rotating a line keeps its glyphs; resizing or formatting replaces them.
export function textAppearanceKey(o: TextObject): string {
  return JSON.stringify([o.text, o.font, o.size, o.bold, o.italic, o.underline, o.color, o.align, o.lineHeight, o.background, o.letterSpacing ?? 0, o.w, o.h]);
}

export function originalTextAppearance(o: TextObject): string | undefined {
  return o.appearance?.key === textAppearanceKey(o) ? o.appearance.assetId : undefined;
}
