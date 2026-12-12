import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exportStudio, type ExportOptions } from "@/engines/pdf/studio-export";
import { FONTS, FONT_LIST, UnsupportedText, filesFor, fontFile, fontRuns } from "@/lib/studio/fonts";
import { pageTexts } from "./helpers";

const text = (id: string, t: string, extra: object = {}) => ({
  rotation: 0, opacity: 1, id, pageId: "x", pageIndex: 0, type: "text" as const, x: 40, y: 40, w: 420, h: 60, text: t, font: "Helvetica" as const, size: 16,
  bold: false, italic: false, underline: false, color: "#202c29", align: "left" as const, lineHeight: 1.3, background: null, ...extra,
});

describe("Studio fonts and scripts", () => {
  it("ships every file the registry can ask for", () => {
    const missing: string[] = [];
    for (const k of FONT_LIST) {
      const f = FONTS[k];
      for (const s of f.scripts ?? []) for (const bold of [false, true]) for (const italic of [false, true]) {
        const file = fontFile(k, bold, italic, s)!;
        if (!existsSync(`public/vendor/fonts/${file}`)) missing.push(file);
      }
    }
    expect(missing).toEqual([]);
    expect(readFileSync("app/studio/fonts.generated.css", "utf8")).toContain("unicode-range");
  });

  it("splits text into runs by script, with fallbacks for fonts that lack a script", () => {
    expect(fontRuns("Hind", false, false, "नमस्ते दुनिया, hello").map((r) => [r.text, r.file])).toEqual([
      ["नमस्ते दुनिया", "hind-devanagari-400-normal.woff"],
      [", hello", "hind-latin-400-normal.woff"],
    ]);
    // Lora has no Devanagari: Hindi comes from Noto Sans Devanagari, the same font the screen falls back to.
    expect(filesFor("Lora", true, false, "Report: रिपोर्ट")).toEqual(["lora-latin-700-normal.woff", "noto-sans-devanagari-devanagari-700-normal.woff"]);
    // Standard fonts keep WinAnsi text; other letters come from a fallback.
    expect(fontRuns("Helvetica", false, false, "Café — Привет").map((r) => r.file ?? r.standard)).toEqual(["Helvetica", "roboto-cyrillic-400-normal.woff"]);
    expect(() => fontRuns("Inter", false, false, "日本")).toThrow(UnsupportedText);
  });

  it("exports Hindi as real, shaped text next to English and punctuation", async () => {
    const t = "नमस्ते दुनिया, क्षत्रिय श्री प्रार्थना (PDF 2026)";
    const need = filesFor("Hind", false, false, t);
    const inputs = need.map((f) => new Uint8Array(readFileSync(`public/vendor/fonts/${f}`)));
    const opts: ExportOptions = {
      sources: {}, assets: {}, fonts: Object.fromEntries(need.map((f, i) => [f, i])),
      pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 500, height: 200 }],
      objects: [text("h", t, { font: "Hind" })],
    };
    const out = await exportStudio(inputs, opts);
    const got = (await pageTexts(out))[0].replace(/\s+/g, " ");
    // Words whose vowel signs aren't drawn before their consonant extract unchanged. (Copying ि or
    // reph back out of a PDF gives visual order, e.g. दुिनया; the page itself is drawn correctly.)
    for (const word of ["नमस्ते", "श्री", "PDF", "2026"]) expect(got).toContain(word);
    expect(got).toContain(",");
  });

  it("rejects scripts no Studio font has, with a clear message", async () => {
    const opts: ExportOptions = { sources: {}, assets: {}, fonts: {}, pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 300, height: 200 }], objects: [text("j", "日本語")] };
    await expect(exportStudio([], opts)).rejects.toMatchObject({ code: "UNSUPPORTED" });
  });
});
