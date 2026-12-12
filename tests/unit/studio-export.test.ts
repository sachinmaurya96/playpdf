import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exportStudio, type ExportOptions } from "@/engines/pdf/studio-export";
import { encodePng } from "@/engines/pdf/images-extract";
import { textAppearanceKey } from "@/lib/studio/text-appearance";
import type { TextObject } from "@/lib/studio/types";
import { makePdf, openWithPdfjs, pageTexts, textPositions } from "./helpers";

const base = { rotation: 0, opacity: 1 };
const text = (id: string, pageIndex: number, t: string, extra: object = {}) => ({
  ...base, id, pageId: "x", pageIndex, type: "text" as const, x: 40, y: 40, w: 200, h: 40, text: t, font: "Helvetica" as const, size: 14,
  bold: false, italic: false, underline: false, color: "#202c29", align: "left" as const, lineHeight: 1.2, background: null, ...extra,
});

describe("studio export", () => {
  it("preserves original glyph artwork, but exports replacement glyphs after a text or format change", async () => {
    const png = encodePng(new Uint8Array(20 * 10 * 3).fill(90), 20, 10, 3);
    const original: TextObject & { pageIndex: number } = text("original", 0, "Original line");
    original.appearance = { assetId: "glyphs", key: textAppearanceKey(original) };
    const options: ExportOptions = { sources: {}, assets: { glyphs: 0 }, pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 300, height: 200 }], objects: [original] };
    const unchanged = await exportStudio([png], options);
    const doc = await openWithPdfjs(unchanged);
    const operators = await (await doc.getPage(1)).getOperatorList();
    // A preserved line is an image plus invisible, selectable text.
    const { OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    expect(operators.fnArray).toContain(OPS.paintImageXObject);
    expect(await pageTexts(unchanged)).toEqual(["Original line"]);
    await doc.destroy();
    // No artwork asset is provided for changed lines: stale glyphs must not be used.
    for (const change of [{ text: "Replacement line" }, { bold: true }, { size: 20 }]) {
      const edited = { ...original, ...change };
      const bytes = await exportStudio([], { ...options, assets: {}, objects: [edited] });
      expect(await pageTexts(bytes)).toEqual([edited.text]);
    }
  });
  it("composes reordered, rotated and blank pages with objects and real annotations", async () => {
    const src = await makePdf([{}, {}, {}], "SRC");
    const png = encodePng(new Uint8Array(20 * 10 * 3).fill(90), 20, 10, 3);
    const opts: ExportOptions = {
      sources: { a: 0 },
      assets: { img: 1 },
      pages: [
        { docId: "a", srcIndex: 2, rotation: 0, width: 0, height: 0 },
        { docId: null, srcIndex: 0, rotation: 0, width: 300, height: 200 },
        { docId: "a", srcIndex: 0, rotation: 90, width: 0, height: 0 },
      ],
      objects: [
        text("t1", 0, "Hello Studio", { bold: true, link: "https://example.com/" }),
        text("t2", 2, "Rotated page note"),
        { ...base, id: "i1", pageId: "x", pageIndex: 1, type: "image", assetId: "img", keepRatio: true, x: 10, y: 10, w: 100, h: 50 },
        { ...base, id: "r1", pageId: "x", pageIndex: 1, type: "rect", x: 150, y: 20, w: 80, h: 40, fill: "#e3eee5", stroke: "#245e48", strokeWidth: 2, radius: 6 },
        { ...base, id: "e1", pageId: "x", pageIndex: 1, type: "ellipse", x: 150, y: 100, w: 60, h: 40, fill: null, stroke: "#245e48", strokeWidth: 2, radius: 0 },
        { ...base, id: "a1", pageId: "x", pageIndex: 1, type: "arrow", x: 20, y: 120, w: 100, h: 40, stroke: "#a12f32", strokeWidth: 2, flip: false },
        { ...base, id: "k1", pageId: "x", pageIndex: 1, type: "ink", x: 20, y: 160, w: 100, h: 30, points: [[0, 0], [0.5, 1], [1, 0]], stroke: "#1d2421", strokeWidth: 2 },
        { ...base, id: "h1", pageId: "x", pageIndex: 0, type: "highlight", x: 40, y: 80, w: 120, h: 14, color: "#f4d35e" },
        { ...base, id: "n1", pageId: "x", pageIndex: 0, type: "note", x: 300, y: 40, w: 20, h: 20, text: "Check this ✓", color: "#f4d35e" },
      ],
    };
    const out = await exportStudio([src, png], opts);
    const texts = await pageTexts(out);
    expect(texts[0]).toContain("SRC-P3");
    expect(texts[0]).toContain("Hello Studio");
    expect(texts[2]).toContain("SRC-P1");
    const doc = await openWithPdfjs(out);
    expect(doc.numPages).toBe(3);
    const p2 = await doc.getPage(2);
    expect(p2.view).toEqual([0, 0, 300, 200]);
    expect((await doc.getPage(3)).rotate).toBe(90);
    const ann = await (await doc.getPage(1)).getAnnotations();
    expect(ann.map((a: { subtype: string }) => a.subtype).sort()).toEqual(["Link", "Text"]);
    expect(ann.find((a: { subtype: string }) => a.subtype === "Link").url).toBe("https://example.com/");
    expect(ann.find((a: { subtype: string }) => a.subtype === "Text").contentsObj.str).toBe("Check this ✓");
    await doc.destroy();
    // Text added on the rotated page reads upright as displayed, near the visual top-left.
    const { items, size } = await textPositions(out, 3);
    const added = items.find((i) => i.str === "Rotated page note")!;
    expect(added.dir[0]).toBeCloseTo(1, 4);
    expect(added.x).toBeLessThan(size.width / 2);
    expect(added.y).toBeLessThan(size.height / 2);
  });
  it("rejects unsafe links and unsupported characters", async () => {
    const src = await makePdf([{}]);
    const pages = [{ docId: "a", srcIndex: 0, rotation: 0, width: 0, height: 0 }];
    await expect(exportStudio([src], { sources: { a: 0 }, assets: {}, pages, objects: [text("t", 0, "x", { link: "javascript:alert(1)" })] })).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await expect(exportStudio([src], { sources: { a: 0 }, assets: {}, pages, objects: [text("t", 0, "日本")] })).rejects.toMatchObject({ code: "UNSUPPORTED" });
  });
  it("draws polygons, dashed borders and letter-spaced text, and attaches videos", async () => {
    // 12x8 JPEG poster frame.
    const poster = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAADKADAAQAAAABAAAACAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgACAAMAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICBAICBAYEBAQGCAYGBgYICggICAgICgwKCgoKCgoMDAwMDAwMDA4ODg4ODhAQEBAQEhISEhISEhISEv/bAEMBAwMDBQQFCAQECBMNCw0TExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTE//dAAQAAf/aAAwDAQACEQMRAD8A+J6KKKg/Nz//2Q=="), (c) => c.charCodeAt(0));
    const video = new TextEncoder().encode("not really a video, just bytes to attach");
    const star: [number, number][] = [[0.5, 0], [0.62, 0.38], [1, 0.38], [0.69, 0.6], [0.81, 1], [0.5, 0.76], [0.19, 1], [0.31, 0.6], [0, 0.38], [0.38, 0.38]];
    const out = await exportStudio([poster, video], {
      sources: {},
      assets: { poster: 0 },
      attachments: [{ input: 1, name: "clip.mp4", mime: "video/mp4" }],
      pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 400, height: 300 }],
      objects: [
        { ...base, id: "s", pageId: "x", pageIndex: 0, type: "polygon", x: 20, y: 20, w: 80, h: 80, points: star, fill: "#2563eb", stroke: "#172b4d", strokeWidth: 2, radius: 0, dashed: true },
        { ...base, id: "r", pageId: "x", pageIndex: 0, type: "rect", x: 120, y: 20, w: 80, h: 40, fill: null, stroke: "#172b4d", strokeWidth: 2, radius: 0, dashed: true },
        text("t", 0, "SPACED", { x: 20, y: 140, w: 300, letterSpacing: 4 }),
        text("m", 0, "• “First”\n• Second…", { x: 20, y: 200, w: 300, h: 60 }),
        { ...base, id: "v", pageId: "x", pageIndex: 0, type: "video", x: 220, y: 120, w: 120, h: 80, assetId: "poster", videoAssetId: "vid", fileName: "clip.mp4" },
      ],
    });
    const doc = await openWithPdfjs(out);
    const att = await doc.getAttachments();
    expect([...att!.keys()]).toEqual(["clip.mp4"]);
    const lib = await PDFDocument.load(out);
    const files = lib.catalog.lookup(PDFName.of("Names"), PDFDict).lookup(PDFName.of("EmbeddedFiles"), PDFDict).lookup(PDFName.of("Names"), PDFArray);
    const ef = files.lookup(1, PDFDict).lookup(PDFName.of("EF"), PDFDict).lookup(PDFName.of("F")) as PDFRawStream;
    expect(new TextDecoder().decode(decodePDFRawStream(ef).decode())).toContain("just bytes to attach");
    const ops = await (await doc.getPage(1)).getOperatorList();
    await doc.destroy();
    expect(ops.fnArray.length).toBeGreaterThan(10);
    const { items } = await textPositions(out, 1);
    // Glyphs are placed individually with extra gaps, so readers see the spacing but still find the word.
    expect(items.map((i) => i.str.replace(/ /g, "")).join("")).toBe("SPACED•“First”•Second…");
    expect(items[0].str).toBe("S P A C E D");
  });
  it("embeds self-hosted fonts so the PDF matches the screen", async () => {
    const lora = new Uint8Array(readFileSync("public/vendor/fonts/lora-latin-700-italic.woff"));
    const caveat = new Uint8Array(readFileSync("public/vendor/fonts/caveat-latin-400-normal.woff"));
    const opts: ExportOptions = {
      sources: {},
      assets: {},
      fonts: { "lora-latin-700-italic.woff": 0, "caveat-latin-400-normal.woff": 1 },
      pages: [{ docId: null, srcIndex: 0, rotation: 0, width: 400, height: 300 }],
      objects: [
        text("a", 0, "Lora “bold italic”", { font: "Lora", bold: true, italic: true }),
        // Caveat has no italic: the upright file is used.
        text("b", 0, "Handwritten note", { font: "Caveat", italic: true, y: 120 }),
      ],
    };
    const out = await exportStudio([lora, caveat], opts);
    const texts = await pageTexts(out);
    expect(texts[0]).toContain("Lora “bold italic”");
    expect(texts[0]).toContain("Handwritten note");
    await expect(exportStudio([lora], { ...opts, fonts: { "lora-latin-700-italic.woff": 0 }, objects: [text("c", 0, "日本", { font: "Lora", bold: true, italic: true })] })).rejects.toMatchObject({ code: "UNSUPPORTED" });
    await expect(exportStudio([], { ...opts, fonts: {}, objects: [text("d", 0, "x", { font: "Inter" })] })).rejects.toMatchObject({ code: "ENGINE_INIT" });
  });
});
