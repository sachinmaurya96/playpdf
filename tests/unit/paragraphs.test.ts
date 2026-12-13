import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exportStudio } from "@/engines/pdf/studio-export";
import { filesFor } from "@/lib/studio/fonts";
import { groupParagraphs, isBold, isItalic, namedFont } from "@/lib/studio/reconstruct";
import { textAppearanceKey } from "@/lib/studio/text-appearance";
import type { TextObject } from "@/lib/studio/types";
import { justifyGap, wrapLines } from "@/lib/studio/wrap";
import { openWithPdfjs } from "./helpers";

// 5 pt per character keeps the arithmetic readable.
const measure = (s: string) => s.length * 5;

describe("line wrapping shared by the page view and the export", () => {
  it("breaks at spaces, keeps hard line breaks and records where each line starts", () => {
    expect(wrapLines("aaaa bbbb cccc\ndd", measure, 50)).toEqual([
      { text: "aaaa bbbb", start: 0, end: false },
      { text: "cccc", start: 10, end: true },
      { text: "dd", start: 15, end: true },
    ]);
  });
  it("makes only the first line narrower by its indent", () => {
    expect(wrapLines("aaaa bbbb cccc dddd", measure, 50, 10).map((l) => l.text)).toEqual(["aaaa", "bbbb cccc", "dddd"]);
  });
  it("keeps a word longer than the line whole", () => {
    expect(wrapLines("a bbbbbbbbbbbbbb c", measure, 30).map((l) => l.text)).toEqual(["a", "bbbbbbbbbbbbbb", "c"]);
  });
  it("spreads a justified line's spare room over its spaces, but not on a paragraph's last line", () => {
    expect(justifyGap({ text: "aa bb cc", start: 0, end: false }, 40, 50)).toBe(5);
    expect(justifyGap({ text: "aa bb cc", start: 0, end: true }, 40, 50)).toBe(0);
    expect(justifyGap({ text: "aabbcc", start: 0, end: false }, 30, 50)).toBe(0);
  });
});

describe("paragraphs from an uploaded PDF", () => {
  let n = 0;
  type Metrics = Map<string, { baseline: number; width: number; lines?: { text: string; x: number; baseline: number; width: number; start: number }[] }>;
  // A converted line: text starts 2 pt inside its box and the baseline is 11 pt below its top.
  const line = (metrics: Metrics, text: string, left: number, baseline: number, width: number, extra: Partial<TextObject> = {}) => {
    const o = {
      id: `l${n++}`, pageId: "p", type: "text", text, font: "Tinos", size: 10, bold: false, italic: false, color: "#000000", underline: false,
      align: "left", lineHeight: 1, background: null, opacity: 1, x: left - 2, y: baseline - 11, w: width + 8, h: 14, rotation: 0, ...extra,
    } as TextObject;
    metrics.set(o.id, { baseline: 11, width });
    return o;
  };

  it("joins the lines of running text into one justified paragraph that remembers each line", () => {
    const m: Metrics = new Map();
    const lines = [
      line(m, "The quick brown fox jumps over the", 50, 100, 300),
      line(m, "lazy dog and keeps on running far", 50, 112, 300),
      line(m, "away.", 50, 124, 40),
    ];
    const out = groupParagraphs(lines, m);
    expect(out).toHaveLength(1);
    const p = out[0] as TextObject;
    expect(p.text).toBe("The quick brown fox jumps over the lazy dog and keeps on running far away.");
    expect(p.align).toBe("justify");
    expect(p.lineHeight).toBeCloseTo(1.2);
    expect(p.x).toBe(48);
    expect(p.y).toBe(89);
    expect(m.get(p.id)!.baseline).toBe(11);
    expect(m.get(p.id)!.lines!.map((l) => [l.start, l.x, l.baseline, l.width])).toEqual([[0, 2, 11, 300], [35, 2, 23, 300], [69, 2, 35, 40]]);
  });

  it("joins a word broken by a hyphen without adding a space", () => {
    const m: Metrics = new Map();
    const out = groupParagraphs([line(m, "An extraordinarily long state-", 50, 100, 200), line(m, "ment continues here.", 50, 112, 150)], m);
    expect(out).toHaveLength(1);
    expect(out[0].type === "text" && out[0].text).toBe("An extraordinarily long state-ment continues here.");
    expect(out[0].type === "text" && out[0].align).toBe("left");
  });

  it("keeps a first-line indent", () => {
    const m: Metrics = new Map();
    const out = groupParagraphs([line(m, "Indented opening line of a long paragraph", 70, 100, 280), line(m, "and the rest of it, which is not indented", 50, 112, 300)], m);
    expect(out).toHaveLength(1);
    expect(m.get(out[0].id)!.lines!.map((l) => l.x)).toEqual([22, 2]);
  });

  it("leaves lists, headings, short lines, mixed styles and table rows as separate lines", () => {
    const m: Metrics = new Map();
    const lines = [
      line(m, "Heading", 50, 80, 60, { size: 16, bold: true }),
      line(m, "• The first item in a list of things to do", 50, 100, 300),
      line(m, "• The second item in the same list of things", 50, 112, 300),
      line(m, "A sentence that ends here.", 50, 140, 300),
      line(m, "Short.", 50, 152, 40),
      line(m, "Next paragraph begins after a short line ending a sentence", 50, 164, 300),
      line(m, "Name", 50, 200, 40), line(m, "Amount", 200, 200, 50),
      line(m, "Rent", 50, 212, 40), line(m, "1,200.00", 200, 212, 50),
    ];
    const out = groupParagraphs(lines, m);
    expect(out.map((o) => o.type === "text" && o.text)).toEqual([
      "Heading",
      "• The first item in a list of things to do",
      "• The second item in the same list of things",
      "A sentence that ends here. Short.",
      "Next paragraph begins after a short line ending a sentence",
      "Name", "Amount", "Rent", "1,200.00",
    ]);
  });

  it("makes each of two side-by-side columns its own paragraph", () => {
    const m: Metrics = new Map();
    const out = groupParagraphs([
      line(m, "The left column describes the parking", 50, 100, 200),
      line(m, "arrangements for contractors, who use the", 50, 112, 205),
      line(m, "visitor spaces near the gate.", 50, 124, 150),
      line(m, "The right column lists the contact details", 280, 100, 205),
      line(m, "of the office, which is open every weekday", 280, 112, 205),
      line(m, "from eight until six.", 280, 124, 100),
    ], m);
    expect(out.map((o) => o.type === "text" && o.text)).toEqual([
      "The left column describes the parking arrangements for contractors, who use the visitor spaces near the gate.",
      "The right column lists the contact details of the office, which is open every weekday from eight until six.",
    ]);
    expect(out.map((o) => Math.round(o.x))).toEqual([48, 278]);
  });

  it("keeps list items whose bullets are drawn, not typed, apart", () => {
    const m: Metrics = new Map();
    const out = groupParagraphs([
      line(m, "Heating will be switched off between 9:00 and 13:00", 65, 100, 254),
      line(m, "Hot water will remain available throughout the week", 65, 115, 253),
      line(m, "Drainage survey completed on 14 January", 65, 130, 190),
      line(m, "landscape design approved by the council on 2 February", 65, 145, 270),
    ], m);
    expect(out).toHaveLength(4);
  });

  it("keeps a line with a bold word in the middle separate", () => {
    const m: Metrics = new Map();
    const out = groupParagraphs([
      line(m, "Spending stayed within the approved budget of", 50, 100, 250),
      line(m, "£240,000", 302, 100, 45, { bold: true }),
      line(m, "and no safety incidents were reported this quarter.", 50, 112, 300),
    ], m);
    expect(out).toHaveLength(3);
  });

  it("never joins lines in different fonts, sizes or colours, or unevenly spaced", () => {
    const m: Metrics = new Map();
    const out = groupParagraphs([
      line(m, "A long line of text in the regular font face", 50, 100, 300),
      line(m, "a long line of text in the italic font face", 50, 112, 300, { italic: true }),
      line(m, "a long line of text in another colour here", 50, 124, 300, { color: "#ff0000" }),
      line(m, "a long line of text that is much further down", 50, 160, 300),
    ], m);
    expect(out).toHaveLength(4);
  });
});

describe("PDF font names", () => {
  it("map to the metric-compatible fonts and keep their weight and style", () => {
    expect(namedFont("ABCDEF+ArialMT")).toBe("Arimo");
    expect(namedFont("Helvetica-Bold")).toBe("Arimo");
    expect(namedFont("TimesNewRomanPS-BoldMT")).toBe("Tinos");
    expect(namedFont("CourierNewPSMT")).toBe("Cousine");
    expect(namedFont("Calibri-Light")).toBe("Carlito");
    expect(namedFont("Cambria")).toBe("Caladea");
    expect(namedFont("Georgia-Italic")).toBe("Gelasio");
    expect(namedFont("SomeUnknownFace")).toBeNull();
    expect(isBold("TimesNewRomanPS-BoldMT")).toBe(true);
    expect(isBold("ABCDEF+Calibri")).toBe(false);
    expect(isItalic("Arial-ItalicMT")).toBe(true);
    expect(isItalic("Georgia")).toBe(false);
  });
});

describe("exported PDF paragraphs", () => {
  // A paragraph converted from a PDF: box at (48, 89), first baseline 11 pt down, first line indented 10 pt.
  const paragraph = (extra: Partial<TextObject> = {}) => ({
    id: "t", pageId: "p", type: "text", text: "alpha beta gamma delta epsilon", font: "Tinos", size: 10, bold: false, italic: false,
    color: "#000000", underline: false, align: "justify", lineHeight: 1.2, background: null, opacity: 1, x: 48, y: 89, w: 104.5, h: 40, rotation: 0,
    appearance: { assetId: "g", key: "edited", baseline: 11, lines: [{ text: "alpha beta", x: 12, baseline: 11, width: 88, start: 0 }, { text: "gamma delta epsilon", x: 2, baseline: 23, width: 95, start: 11 }] },
    ...extra,
  }) as TextObject;
  const fontInputs = () => {
    const files = filesFor("Tinos", false, false, "alpha");
    return { inputs: files.map((f) => new Uint8Array(readFileSync(`public/vendor/fonts/${f}`))), fonts: Object.fromEntries(files.map((f, i) => [f, i])) };
  };
  const positions = async (bytes: Uint8Array) => {
    const doc = await openWithPdfjs(bytes);
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const items = (await page.getTextContent()).items.flatMap((it) => ("str" in it && it.str.trim() ? [it] : [])).map((it) => {
      const [x, y] = viewport.convertToViewportPoint(it.transform[4], it.transform[5]);
      return { str: it.str, x, y, right: x + it.width };
    });
    await doc.destroy();
    return items;
  };
  const find = (items: Awaited<ReturnType<typeof positions>>, word: string) => items.find((it) => it.str.includes(word))!;

  it("breaks an edited paragraph where the page view did, with its indent and justified spacing", async () => {
    const { inputs, fonts } = fontInputs();
    const wrap = [{ text: "alpha beta", start: 0, end: false }, { text: "gamma delta epsilon", start: 11, end: true }];
    const out = await exportStudio(inputs, { sources: {}, assets: {}, fonts, pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 300, height: 300 }], objects: [{ ...paragraph(), pageIndex: 0, wrap }] });
    const items = await positions(out);
    // First line: indented, on the original first baseline, and reaching the right edge (48 + 2 + 100.5).
    expect(find(items, "alpha").x).toBeCloseTo(60, 1);
    expect(find(items, "alpha").y).toBeCloseTo(100, 1);
    expect(find(items, "beta").right).toBeCloseTo(150.5, 0);
    // Last line: one line height lower, from the left edge, not stretched.
    expect(find(items, "gamma").x).toBeCloseTo(50, 1);
    expect(find(items, "gamma").y).toBeCloseTo(112, 1);
    expect(find(items, "epsilon").right).toBeLessThan(145);
  });

  it("keeps an untouched paragraph's invisible words where each original line was", async () => {
    const { inputs, fonts } = fontInputs();
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="), (c) => c.charCodeAt(0));
    const o = paragraph({ align: "left" });
    const untouched = { ...o, appearance: { ...o.appearance!, key: textAppearanceKey(o) } };
    const out = await exportStudio([...inputs, png], { sources: {}, assets: { g: inputs.length }, fonts, pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 300, height: 300 }], objects: [{ ...untouched, pageIndex: 0 }] });
    const items = await positions(out);
    expect(find(items, "alpha").x).toBeCloseTo(60, 1);
    expect(find(items, "alpha").y).toBeCloseTo(100, 1);
    expect(find(items, "gamma").x).toBeCloseTo(50, 1);
    expect(find(items, "gamma").y).toBeCloseTo(112, 1);
  });
});
