import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildFromPlan, chunkPages, mergePdfs, rotatePages, splitPdf } from "@/engines/pdf/organize";
import { addPageNumbers, addWatermark } from "@/engines/pdf/stamp";
import { cropPages, resizePages } from "@/engines/pdf/geometry";
import { imagesToPdf, jpegOrientation } from "@/engines/pdf/images";
import { makeZip } from "@/engines/zip";
import { unzipSync } from "fflate";
import { ToolError } from "@/lib/errors";
import { makePdf, openWithPdfjs, pageTexts, textPositions } from "./helpers";

async function code(p: Promise<unknown>) {
  try {
    await p;
    return "OK";
  } catch (e) {
    return e instanceof ToolError ? e.code : `THROWN:${(e as Error).name}`;
  }
}

describe("merge", () => {
  it("combines pages in file order and keeps selection order", async () => {
    const a = await makePdf([{}, {}, {}], "A");
    const b = await makePdf([{}, {}], "B");
    const merged = await mergePdfs([{ bytes: a }, { bytes: b }]);
    expect(await pageTexts(merged)).toEqual(["A-P1", "A-P2", "A-P3", "B-P1", "B-P2"]);
    const selected = await mergePdfs([{ bytes: b, pages: [1] }, { bytes: a, pages: [2, 0] }]);
    expect(await pageTexts(selected)).toEqual(["B-P2", "A-P3", "A-P1"]);
  });
  it("preserves page sizes and rotation", async () => {
    const a = await makePdf([{ width: 600, height: 300, rotate: 90 }], "A");
    const b = await makePdf([{}], "B");
    const doc = await openWithPdfjs(await mergePdfs([{ bytes: a }, { bytes: b }]));
    const p1 = await doc.getPage(1);
    expect(p1.rotate).toBe(90);
    expect(p1.view).toEqual([0, 0, 600, 300]);
    await doc.destroy();
  });
  it("needs two files and rejects invalid input", async () => {
    const a = await makePdf([{}]);
    expect(await code(mergePdfs([{ bytes: a }]))).toBe("VALIDATION_FAILED");
    expect(await code(mergePdfs([{ bytes: a }, { bytes: new TextEncoder().encode("not a pdf") }]))).toBe("INVALID_FORMAT");
    expect(await code(mergePdfs([{ bytes: a }, { bytes: a, pages: [3] }]))).toBe("PAGE_RANGE");
  });
  it("rejects truncated files", async () => {
    const a = await makePdf([{}, {}]);
    expect(await code(mergePdfs([{ bytes: a }, { bytes: a.slice(0, 200) }]))).not.toBe("OK");
  });
});

describe("split / plan / rotate", () => {
  it("splits into groups with exact pages", async () => {
    const src = await makePdf([{}, {}, {}, {}, {}]);
    const parts = await splitPdf(src, chunkPages(5, 2));
    expect(parts).toHaveLength(3);
    expect(await pageTexts(parts[0])).toEqual(["DOC-P1", "DOC-P2"]);
    expect(await pageTexts(parts[2])).toEqual(["DOC-P5"]);
  });
  it("builds documents from a plan with duplicates and rotation", async () => {
    const src = await makePdf([{}, {}, { rotate: 90 }]);
    const out = await buildFromPlan(src, [{ source: 2, rotate: 90 }, { source: 0 }, { source: 0, rotate: 270 }]);
    expect(await pageTexts(out)).toEqual(["DOC-P3", "DOC-P1", "DOC-P1"]);
    const doc = await openWithPdfjs(out);
    expect((await doc.getPage(1)).rotate).toBe(180);
    expect((await doc.getPage(3)).rotate).toBe(270);
    await doc.destroy();
  });
  it("never produces an empty document", async () => {
    const src = await makePdf([{}]);
    expect(await code(buildFromPlan(src, []))).toBe("VALIDATION_FAILED");
  });
  it("rotates only selected pages, relative to existing rotation", async () => {
    const src = await makePdf([{ rotate: 270 }, {}]);
    const out = await rotatePages(src, [0], 180);
    const doc = await openWithPdfjs(out);
    expect((await doc.getPage(1)).rotate).toBe(90);
    expect((await doc.getPage(2)).rotate).toBe(0);
    await doc.destroy();
    expect(await code(rotatePages(src, [0], 45))).toBe("VALIDATION_FAILED");
  });
  it("chunks pages", () => {
    expect(chunkPages(5, 2)).toEqual([[0, 1], [2, 3], [4]]);
    expect(() => chunkPages(5, 0)).toThrow();
  });
});

describe("page numbers", () => {
  const base = { start: 1, format: "page-n-of-total" as const, vertical: "bottom" as const, horizontal: "center" as const, margin: 24, fontSize: 10, color: "ink" as const };
  it("numbers selected pages upright at the visual bottom, including rotated and cropped pages", async () => {
    const src = await makePdf([{}, { rotate: 90 }, { crop: [50, 60, 200, 250] }, { rotate: 270, width: 500, height: 300 }]);
    const out = await addPageNumbers(src, { ...base, pages: [0, 1, 2, 3] });
    for (let p = 1; p <= 4; p++) {
      const { items, size } = await textPositions(out, p);
      const label = items.find((i) => i.str.startsWith("Page "));
      expect(label?.str).toBe(`Page ${p} of 4`);
      // Upright, left-to-right baseline as displayed.
      expect(label!.dir[0]).toBeCloseTo(1, 5);
      expect(label!.dir[1]).toBeCloseTo(0, 5);
      // Near the visible bottom edge and roughly centred.
      expect(size.height - label!.y).toBeGreaterThan(20);
      expect(size.height - label!.y).toBeLessThan(30);
      expect(label!.x).toBeGreaterThan(size.width * 0.3);
      expect(label!.x).toBeLessThan(size.width * 0.6);
    }
  });
  it("starts from the chosen number and skips unselected pages", async () => {
    const src = await makePdf([{}, {}, {}]);
    const out = await addPageNumbers(src, { ...base, format: "n", start: 5, pages: [1, 2] });
    const texts = await pageTexts(out);
    expect(texts[0]).toBe("DOC-P1");
    expect(texts[1]).toContain("5");
    expect(texts[2]).toContain("6");
  });
});

describe("watermark", () => {
  it("draws text on selected pages only", async () => {
    const src = await makePdf([{}, { rotate: 90 }, {}]);
    const out = await addWatermark(src, { pages: [0, 1], text: "CONFIDENTIAL", fontSize: 40, opacity: 0.3, angle: 45, layout: "center", color: "gray" });
    const texts = await pageTexts(out);
    expect(texts[0]).toContain("CONFIDENTIAL");
    expect(texts[1]).toContain("CONFIDENTIAL");
    expect(texts[2]).not.toContain("CONFIDENTIAL");
    // Centred on the visual page, rotated 45° as displayed (y grows downward in viewport space).
    const { items, size } = await textPositions(out, 2);
    const wm = items.find((i) => i.str === "CONFIDENTIAL")!;
    expect(wm.dir[0]).toBeCloseTo(Math.SQRT1_2, 3);
    expect(wm.dir[1]).toBeCloseTo(-Math.SQRT1_2, 3);
    expect(wm.x).toBeGreaterThan(0);
    expect(wm.x).toBeLessThan(size.width / 2);
  });
  it("rejects unsupported characters and empty text", async () => {
    const src = await makePdf([{}]);
    const opts = { pages: [0], fontSize: 40, opacity: 0.3, angle: 0, layout: "tile" as const, color: "pine" as const };
    expect(await code(addWatermark(src, { ...opts, text: "日本語" }))).toBe("UNSUPPORTED");
    expect(await code(addWatermark(src, { ...opts, text: "  " }))).toBe("VALIDATION_FAILED");
    expect(await code(addWatermark(src, { ...opts, text: "DRAFT" }))).toBe("OK");
  });
});

describe("crop", () => {
  it("trims visual margins on rotated and offset pages", async () => {
    const src = await makePdf([{ width: 300, height: 400 }, { width: 300, height: 400, rotate: 90 }, { crop: [20, 30, 200, 300] }]);
    const out = await cropPages(src, [0, 1, 2], { top: 10, right: 20, bottom: 30, left: 40 });
    const doc = await openWithPdfjs(out);
    const p1 = await doc.getPage(1);
    expect(p1.view).toEqual([40, 30, 280, 390]);
    const p2 = await doc.getPage(2);
    const vp2 = p2.getViewport({ scale: 1 });
    expect([vp2.width, vp2.height]).toEqual([400 - 60, 300 - 40]);
    const p3 = await doc.getPage(3);
    expect(p3.view).toEqual([60, 60, 200, 320]);
    await doc.destroy();
  });
  it("refuses margins that leave almost nothing", async () => {
    const src = await makePdf([{ width: 300, height: 400 }]);
    expect(await code(cropPages(src, [0], { top: 200, right: 0, bottom: 190, left: 0 }))).toBe("VALIDATION_FAILED");
  });
});

describe("resize", () => {
  it("places pages upright on the target paper, keeping text", async () => {
    const src = await makePdf([{ width: 300, height: 400 }, { width: 300, height: 400, rotate: 90 }, { width: 800, height: 400, crop: [100, 0, 300, 400] }]);
    const out = await resizePages(src, { size: "a4", orientation: "auto", margin: 18, allowUpscale: true });
    const doc = await openWithPdfjs(out);
    const sizes = [];
    for (let i = 1; i <= 3; i++) {
      const p = await doc.getPage(i);
      const vp = p.getViewport({ scale: 1 });
      sizes.push([Math.round(vp.width), Math.round(vp.height), p.rotate]);
    }
    expect(sizes).toEqual([[595, 842, 0], [842, 595, 0], [595, 842, 0]]);
    await doc.destroy();
    expect(await pageTexts(out)).toEqual(["DOC-P1", "DOC-P2", ""]);
    // Rotated source page: the new page must look the way the source was displayed.
    const before = await textPositions(src, 2);
    const after = await textPositions(out, 2);
    expect(after.items[0].dir[0]).toBeCloseTo(before.items[0].dir[0], 5);
    expect(after.items[0].dir[1]).toBeCloseTo(before.items[0].dir[1], 5);
    // Same relative position on the visible page (top-right corner region for this fixture).
    expect(after.items[0].x / after.size.width).toBeCloseTo(before.items[0].x / before.size.width, 1);
    expect(after.items[0].y / after.size.height).toBeCloseTo(before.items[0].y / before.size.height, 1);
  });
});

describe("images to pdf", () => {
  it("embeds PNG images with requested page sizes", async () => {
    const png = await PDFDocument.create().then(() => tinyPng());
    const out = await imagesToPdf([{ bytes: png, kind: "png" }, { bytes: png, kind: "png", rotation: 90 }], { pageSize: "a4", orientation: "auto", margin: 36 });
    const doc = await openWithPdfjs(out);
    expect(doc.numPages).toBe(2);
    const vp = (await doc.getPage(1)).getViewport({ scale: 1 });
    expect(Math.round(vp.width)).toBe(842); // 4x2 image is landscape
    const vp2 = (await doc.getPage(2)).getViewport({ scale: 1 });
    expect(Math.round(vp2.width)).toBe(595); // rotated 90 -> portrait
    await doc.destroy();
    const fit = await imagesToPdf([{ bytes: png, kind: "png" }], { pageSize: "fit", orientation: "auto", margin: 0 });
    const d2 = await openWithPdfjs(fit);
    const v = (await d2.getPage(1)).getViewport({ scale: 1 });
    expect([v.width, v.height]).toEqual([3, 1.5]);
    await d2.destroy();
  });
  it("rejects corrupt image bytes", async () => {
    expect(await code(imagesToPdf([{ bytes: new Uint8Array([1, 2, 3]), kind: "jpeg" }], { pageSize: "fit", orientation: "auto", margin: 0 }))).toBe("INVALID_FORMAT");
  });
  it("reads EXIF orientation", () => {
    expect(jpegOrientation(exifJpegHeader(6))).toBe(6);
    expect(jpegOrientation(exifJpegHeader(3, true))).toBe(3);
    expect(jpegOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBe(1);
  });
});

describe("zip", () => {
  it("creates a flat archive with unique safe names", () => {
    const zip = makeZip([
      { name: "a.pdf", bytes: new Uint8Array([1]) },
      { name: "a.pdf", bytes: new Uint8Array([2]) },
      { name: "../evil.pdf", bytes: new Uint8Array([3]) },
    ]);
    const files = unzipSync(zip);
    expect(Object.keys(files).sort()).toEqual(["-evil.pdf", "a (2).pdf", "a.pdf"].sort());
  });
});

/** 4x2 RGBA PNG generated without a canvas. */
function tinyPng(): Uint8Array {
  // Pre-built 4x2 opaque PNG (pine pixels).
  const b64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAAB/qH1jAAAAEklEQVR4nGNSiXD+z4AEmEgUAABaAgPh4EKaQwAAAABJRU5ErkJggg==";
  return Uint8Array.from(Buffer.from(b64, "base64"));
}

/** Minimal JPEG prefix with an APP1 EXIF block containing only orientation. */
function exifJpegHeader(orientation: number, bigEndian = false): Uint8Array {
  const le = !bigEndian;
  const tiff = new Uint8Array(26);
  const dv = new DataView(tiff.buffer);
  dv.setUint16(0, le ? 0x4949 : 0x4d4d);
  dv.setUint16(2, 42, le);
  dv.setUint32(4, 8, le);
  dv.setUint16(8, 1, le);
  dv.setUint16(10, 0x0112, le);
  dv.setUint16(12, 3, le);
  dv.setUint32(14, 1, le);
  dv.setUint16(18, orientation, le);
  const exif = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
  const len = exif.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 0xff, ...exif, 0xff, 0xd9]);
}

describe("place image (signature)", () => {
  it("draws upright on rotated pages inside the visible area", async () => {
    const { placeImage } = await import("@/engines/pdf/stamp");
    const src = await makePdf([{}, { rotate: 90 }]);
    const png = Uint8Array.from(
      Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAAB/qH1jAAAAEklEQVR4nGNSiXD+z4AEmEgUAABaAgPh4EKaQwAAAABJRU5ErkJggg==", "base64"),
    );
    const out = await placeImage(src, png, { page: 1, x: 250, y: 20, width: 120, height: 60 });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
    expect(await code(placeImage(src, png, { page: 0, x: 280, y: 20, width: 120, height: 60 }))).toBe("VALIDATION_FAILED");
    expect(await code(placeImage(src, new Uint8Array([1, 2]), { page: 0, x: 10, y: 10, width: 10, height: 10 }))).toBe("INVALID_FORMAT");
    expect(await code(placeImage(src, png, { page: 5, x: 10, y: 10, width: 10, height: 10 }))).toBe("PAGE_RANGE");
  });
});
