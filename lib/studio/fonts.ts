// Fonts available in Studio. The three standard PDF fonts need no embedding; the
// others are self-hosted OFL fonts (WOFF, one file per script) embedded into
// exported PDFs. Text is split into runs by script, so each run is drawn with
// a file that has its letters. Hindi (Devanagari), Cyrillic and Greek fall back
// to a font that has them when the chosen font doesn't, on screen and in the PDF;
// arrows, check marks, shapes, maths and other signs come from symbol fonts.
import { SYMBOL_FONTS } from "./symbol-fonts.generated";
import type { FontFamily } from "./types";

export type Script = "latin" | "latin-ext" | "devanagari" | "cyrillic" | "greek";

export interface FontInfo {
  label: string;
  /** CSS font-family used on screen (with the same fallbacks the export uses). */
  css: string;
  /** @fontsource package slug for embedded fonts; undefined for standard PDF fonts. */
  slug?: string;
  italic?: boolean;
  /** False when the font has no bold file (bold uses the regular one). */
  bold?: boolean;
  /** Scripts this font has files for (embedded fonts). */
  scripts?: Script[];
  kind: "Document" | "Sans" | "Serif" | "Display" | "Mono" | "Handwriting" | "Indian";
  /** For "Document" fonts: the common font whose character widths it matches. */
  matches?: string;
  /** Shown in the font picker, in this font. */
  sample?: string;
}

const LATIN: Script[] = ["latin", "latin-ext"];
const fallback = ["'PP Noto Sans Devanagari'", "'PP Roboto'", ...SYMBOL_FONTS.map((f) => `'PP ${f.family}'`)].join(", ");
const face = (family: string, generic: string) => `'PP ${family}', ${fallback}, ${generic}`;

export const FONTS: Record<FontFamily, FontInfo> = {
  // Metric-compatible with the fonts most PDFs use (as in LibreOffice): same widths,
  // so a line edited in an uploaded PDF keeps its length and looks the same.
  Arimo: { label: "Arimo (Arial, Helvetica)", css: face("Arimo", "sans-serif"), slug: "arimo", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Document", matches: "Arial" },
  Tinos: { label: "Tinos (Times New Roman)", css: face("Tinos", "serif"), slug: "tinos", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Document", matches: "Times New Roman" },
  Carlito: { label: "Carlito (Calibri)", css: face("Carlito", "sans-serif"), slug: "carlito", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Document", matches: "Calibri" },
  Caladea: { label: "Caladea (Cambria)", css: face("Caladea", "serif"), slug: "caladea", italic: true, scripts: LATIN, kind: "Document", matches: "Cambria" },
  Gelasio: { label: "Gelasio (Georgia)", css: face("Gelasio", "serif"), slug: "gelasio", italic: true, scripts: LATIN, kind: "Document", matches: "Georgia" },
  Cousine: { label: "Cousine (Courier New)", css: face("Cousine", "monospace"), slug: "cousine", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Document", matches: "Courier New" },
  Helvetica: { label: "Helvetica", css: `Helvetica, Arial, ${fallback}, sans-serif`, kind: "Sans" },
  Inter: { label: "Inter", css: face("Inter", "sans-serif"), slug: "inter", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Sans" },
  Roboto: { label: "Roboto", css: face("Roboto", "sans-serif"), slug: "roboto", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Sans" },
  OpenSans: { label: "Open Sans", css: face("Open Sans", "sans-serif"), slug: "open-sans", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Sans" },
  Poppins: { label: "Poppins", css: face("Poppins", "sans-serif"), slug: "poppins", italic: true, scripts: [...LATIN, "devanagari"], kind: "Sans" },
  Montserrat: { label: "Montserrat", css: face("Montserrat", "sans-serif"), slug: "montserrat", italic: true, scripts: [...LATIN, "cyrillic"], kind: "Sans" },
  Raleway: { label: "Raleway", css: face("Raleway", "sans-serif"), slug: "raleway", italic: true, scripts: [...LATIN, "cyrillic"], kind: "Sans" },
  Times: { label: "Times", css: `'Times New Roman', Times, ${fallback}, serif`, kind: "Serif" },
  Lora: { label: "Lora", css: face("Lora", "serif"), slug: "lora", italic: true, scripts: [...LATIN, "cyrillic"], kind: "Serif" },
  Merriweather: { label: "Merriweather", css: face("Merriweather", "serif"), slug: "merriweather", italic: true, scripts: [...LATIN, "cyrillic"], kind: "Serif" },
  Garamond: { label: "EB Garamond", css: face("EB Garamond", "serif"), slug: "eb-garamond", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Serif" },
  Playfair: { label: "Playfair Display", css: face("Playfair", "serif"), slug: "playfair-display", italic: true, scripts: [...LATIN, "cyrillic"], kind: "Display" },
  Oswald: { label: "Oswald", css: face("Oswald", "sans-serif"), slug: "oswald", italic: false, scripts: [...LATIN, "cyrillic"], kind: "Display" },
  Caveat: { label: "Caveat", css: face("Caveat", "cursive"), slug: "caveat", italic: false, scripts: [...LATIN, "cyrillic"], kind: "Handwriting" },
  DancingScript: { label: "Dancing Script", css: face("Dancing Script", "cursive"), slug: "dancing-script", italic: false, scripts: LATIN, kind: "Handwriting" },
  Pacifico: { label: "Pacifico", css: face("Pacifico", "cursive"), slug: "pacifico", italic: false, bold: false, scripts: [...LATIN, "cyrillic"], kind: "Handwriting" },
  Hind: { label: "Hind (हिन्दी)", css: face("Hind", "sans-serif"), slug: "hind", italic: false, scripts: [...LATIN, "devanagari"], kind: "Indian", sample: "हिन्दी Aa" },
  NotoDevanagari: { label: "Noto Sans Devanagari (हिन्दी)", css: face("Noto Sans Devanagari", "sans-serif"), slug: "noto-sans-devanagari", italic: false, scripts: [...LATIN, "devanagari"], kind: "Indian", sample: "देवनागरी Aa" },
  Courier: { label: "Courier", css: `'Courier New', Courier, ${fallback}, monospace`, kind: "Mono" },
  SourceCodePro: { label: "Source Code Pro", css: face("Source Code Pro", "monospace"), slug: "source-code-pro", italic: true, scripts: [...LATIN, "cyrillic", "greek"], kind: "Mono" },
};

export const FONT_LIST = Object.keys(FONTS) as FontFamily[];

/** Where a script's letters come from when the chosen font has none. */
const FALLBACK: Record<Script, FontFamily> = { latin: "Roboto", "latin-ext": "Roboto", cyrillic: "Roboto", greek: "Roboto", devanagari: "NotoDevanagari" };

// Unicode ranges of each script file (the same ranges the font files declare).
const RANGES: Record<Script, [number, number][]> = {
  latin: [[0x0000, 0x00ff], [0x0131, 0x0131], [0x0152, 0x0153], [0x02bb, 0x02bc], [0x02c6, 0x02c6], [0x02da, 0x02da], [0x02dc, 0x02dc], [0x0304, 0x0304], [0x0308, 0x0308], [0x0329, 0x0329], [0x2000, 0x206f], [0x20ac, 0x20ac], [0x2122, 0x2122], [0x2191, 0x2191], [0x2193, 0x2193], [0x2212, 0x2212], [0x2215, 0x2215], [0xfeff, 0xfeff], [0xfffd, 0xfffd]],
  "latin-ext": [[0x0100, 0x02ba], [0x02bd, 0x02c5], [0x02c7, 0x02cc], [0x02ce, 0x02d7], [0x02dd, 0x02ff], [0x1d00, 0x1dbf], [0x1e00, 0x1e9f], [0x1ef2, 0x1eff], [0x2020, 0x2020], [0x20a0, 0x20ab], [0x20ad, 0x20c0], [0x2113, 0x2113], [0x2c60, 0x2c7f], [0xa720, 0xa7ff]],
  devanagari: [[0x0900, 0x097f], [0x1cd0, 0x1cf9], [0x200c, 0x200d], [0x20a8, 0x20a8], [0x20b9, 0x20b9], [0x20f0, 0x20f0], [0x25cc, 0x25cc], [0xa830, 0xa839], [0xa8e0, 0xa8ff]],
  cyrillic: [[0x0301, 0x0301], [0x0400, 0x045f], [0x0490, 0x0491], [0x04b0, 0x04b1], [0x2116, 0x2116]],
  greek: [[0x0370, 0x0377], [0x037a, 0x037f], [0x0384, 0x038a], [0x038c, 0x038c], [0x038e, 0x03a1], [0x03a3, 0x03ff]],
};
// Devanagari first, so joiners (U+200C/D) and the rupee sign stay with Hindi text.
const ORDER: Script[] = ["devanagari", "latin", "latin-ext", "cyrillic", "greek"];

// Characters the standard PDF fonts can encode (WinAnsi); others use a fallback font.
const WINANSI = new Set([
  0x152, 0x153, 0x160, 0x161, 0x178, 0x17d, 0x17e, 0x192, 0x2c6, 0x2dc, 0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e,
  0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x2039, 0x203a, 0x20ac, 0x2122,
]);
const winAnsi = (cp: number) => (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || WINANSI.has(cp);

export function scriptOf(cp: number): Script | null {
  for (const s of ORDER) if (RANGES[s].some(([a, b]) => cp >= a && cp <= b)) return s;
  return null;
}

/** The symbol font file that has a sign no text font has, if any. */
export function symbolFile(cp: number): string | null {
  return SYMBOL_FONTS.find((f) => f.ranges.some(([a, b]) => cp >= a && cp <= b))?.file ?? null;
}

/** The text with every character that no Studio font has replaced by a space. */
export function encodable(text: string): string {
  return [...text].map((ch) => {
    const cp = ch.codePointAt(0)!;
    return /\s/.test(ch) || scriptOf(cp) || symbolFile(cp) ? ch : " ";
  }).join("");
}

/** The self-hosted file for one script of an embedded font. */
export function fontFile(family: FontFamily, bold: boolean, italic: boolean, script: Script = "latin"): string | null {
  const f = FONTS[family];
  if (!f.slug) return null;
  return `${f.slug}-${script}-${bold && f.bold !== false ? 700 : 400}-${italic && f.italic ? "italic" : "normal"}.woff`;
}

/** A run of text and where its glyphs come from: an embedded file, or a standard PDF font. */
export interface FontRun {
  text: string;
  file: string | null;
  /** Standard PDF font family, when `file` is null. */
  standard?: FontFamily;
}

/** Thrown for characters no Studio font has. */
export class UnsupportedText extends Error {
  constructor(readonly char: string) {
    super(`No font in Studio has “${char}”`);
  }
}

/**
 * Splits text into runs that each use one font file. Spaces and other shared
 * characters stay with the run they're in, so runs only change with the script.
 */
export function fontRuns(family: FontFamily, bold: boolean, italic: boolean, text: string): FontRun[] {
  const f = FONTS[family];
  const runs: FontRun[] = [];
  const sourceFor = (ch: string): Omit<FontRun, "text"> => {
    const cp = ch.codePointAt(0)!;
    const s = scriptOf(cp);
    if (!s) {
      const file = symbolFile(cp);
      if (file) return { file };
      throw new UnsupportedText(ch);
    }
    if (!f.slug) {
      // Standard fonts cover WinAnsi Latin; anything else comes from a fallback font.
      if (winAnsi(cp)) return { file: null, standard: family };
      return { file: fontFile(FALLBACK[s], bold, italic, s) };
    }
    if (f.scripts?.includes(s)) return { file: fontFile(family, bold, italic, s) };
    return { file: fontFile(FALLBACK[s], bold, italic, s) };
  };
  for (const ch of text) {
    const last = runs[runs.length - 1];
    if (last && /\s/.test(ch)) {
      last.text += ch;
      continue;
    }
    const src = sourceFor(ch);
    if (last && last.file === src.file && last.standard === src.standard) last.text += ch;
    else runs.push({ text: ch, ...src });
  }
  return runs;
}

/** Every font file a text box needs, for fetching before export. */
export function filesFor(family: FontFamily, bold: boolean, italic: boolean, text: string): string[] {
  return [...new Set(fontRuns(family, bold, italic, text.replace(/[\r\n\t]/g, " ")).map((r) => r.file).filter((x): x is string => !!x))];
}

/** Families and scripts whose files are shipped (used to copy files and write @font-face rules). */
export const SHIPPED = FONT_LIST.filter((k) => FONTS[k].slug).map((k) => ({ family: k, ...FONTS[k] }));

export const FONT_DIR = "/vendor/fonts/";
