import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exportStudio, type ExportOptions } from "@/engines/pdf/studio-export";
import { encodable, filesFor, fontRuns, symbolFile } from "@/lib/studio/fonts";
import { cleanText } from "@/lib/studio/reconstruct";
import { SYMBOL_FONTS } from "@/lib/studio/symbol-fonts.generated";
import { pageTexts } from "./helpers";

const text = (id: string, t: string, extra: object = {}) => ({
  rotation: 0, opacity: 1, id, pageId: "x", pageIndex: 0, type: "text" as const, x: 40, y: 40, w: 460, h: 60, text: t, font: "Arimo" as const, size: 16,
  bold: false, italic: false, underline: false, color: "#202c29", align: "left" as const, lineHeight: 1.3, background: null, ...extra,
});
// Everything a box needs, as the export preparation supplies it: its text fonts plus symbol fonts.
const inputsFor = (t: string) => {
  const need = filesFor("Arimo", false, false, encodable(t));
  for (const ch of t) {
    const file = symbolFile(ch.codePointAt(0)!);
    if (file && !need.includes(file)) need.push(file);
  }
  return { inputs: need.map((f) => new Uint8Array(readFileSync(`public/vendor/fonts/${f}`))), fonts: Object.fromEntries(need.map((f, i) => [f, i])) };
};

describe("signs, symbols and characters without a font", () => {
  it("ships the symbol fonts with each file's real character coverage", () => {
    for (const f of SYMBOL_FONTS) expect(existsSync(`public/vendor/fonts/${f.file}`), f.file).toBe(true);
    for (const sign of "→⇒≤≥≠√∞∑✓✔✗★☆■□●○◆▶①②Ⅳ") expect(symbolFile(sign.codePointAt(0)!), sign).not.toBeNull();
    expect(readFileSync("app/studio/fonts.generated.css", "utf8")).toContain("PP Noto Sans Symbols 2");
  });

  it("draws arrows, check marks, shapes and maths from symbol fonts, and letters from the text font", () => {
    const runs = fontRuns("Arimo", false, false, "Total → 5 ✓ ≤ 10");
    expect(runs.map((r) => r.file)).toEqual(expect.arrayContaining(["arimo-latin-400-normal.woff", expect.stringMatching(/^noto-sans-/)]));
    expect(runs.find((r) => r.text.startsWith("Total"))?.file).toBe("arimo-latin-400-normal.woff");
  });

  it("replaces only characters no font has when keeping invisible words", () => {
    expect(encodable("Hi 😀 → नमस्ते 漢字")).toBe("Hi   → नमस्ते   ");
  });

  it("cleans up extracted text: ligatures, split accents and symbol-font bullets", () => {
    expect(cleanText("ﬁnal oﬃce ﬂow")).toBe("final office flow");
    expect(cleanText("Café")).toBe("Café");
    // Chinese radicals some PDFs extract instead of the characters, and glyphs with no text.
    expect(cleanText("中\u2f42测试")).toBe("中文测试");
    expect(cleanText("नम\u0000े")).toBe("नमे");
    expect(cleanText(" item  done  sub")).toBe("• item ✓ done ▪ sub");
  });

  it("exports signs as real, searchable text", async () => {
    const t = "Total → 5 ✓ ≤ 10 ★ ① Ⅳ";
    const { inputs, fonts } = inputsFor(t);
    const opts: ExportOptions = { sources: {}, assets: {}, fonts, pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 600, height: 200 }], objects: [text("s", t)] };
    const words = (await pageTexts(await exportStudio(inputs, opts)))[0].replace(/\s+/g, " ");
    for (const sign of ["→", "✓", "≤", "★", "①", "Ⅳ", "Total"]) expect(words, sign).toContain(sign);
  });

  it("exports a box with characters no font has as its picture, keeping the other words searchable", async () => {
    const t = "Launch 🚀 on time, ⅓ done";
    const { inputs, fonts } = inputsFor(t);
    // A 1×1 PNG stands in for the picture the page view would draw.
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="), (c) => c.charCodeAt(0));
    const opts: ExportOptions = { sources: {}, assets: {}, fonts, pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 600, height: 200 }], objects: [{ ...text("e", t), picture: inputs.length }] };
    const words = (await pageTexts(await exportStudio([...inputs, png], opts)))[0];
    expect(words).toContain("Launch");
    expect(words).toContain("on time");
    expect(words).toContain("done");
  });

  it("never fails on characters no font has in invisible words", async () => {
    const t = "Notes 😀 漢字 end";
    const { inputs, fonts } = inputsFor(t);
    const opts: ExportOptions = { sources: {}, assets: {}, fonts, pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 600, height: 200 }], objects: [text("i", encodable(t), { opacity: 0 })] };
    expect((await pageTexts(await exportStudio(inputs, opts)))[0]).toContain("end");
  });
});
