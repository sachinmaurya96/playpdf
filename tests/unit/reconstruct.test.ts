import { describe, it, expect } from "vitest";
import { reconstructText } from "@/lib/studio/reconstruct";
import { exportStudio } from "@/engines/pdf/studio-export";
import { makePdf, openWithPdfjs, textPositions } from "./helpers";

describe("reconstructed PDF text geometry", () => {
  it("keeps text on the page when a fallback font reports non-finite metrics", async () => {
    const doc = await openWithPdfjs(await makePdf([{}]));
    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    const item = content.items.find((item) => "str" in item && !!item.str.trim())!;
    if (!("str" in item)) throw new Error("fixture has no text");
    const text = reconstructText(item, { ...content.styles[item.fontName], ascent: NaN, descent: NaN }, page.getViewport({ scale: 1 }), "p", "Times", "#000000", "Times");
    for (const coordinate of [text.x, text.y, text.w, text.h]) expect(Number.isFinite(coordinate)).toBe(true);
    expect(text.y).toBeGreaterThan(0);
    expect(text.y + text.h).toBeLessThan(400);
    await doc.destroy();
  });
  for (const rotation of [0, 90, 180, 270]) it(`keeps the baseline and direction at ${rotation} degrees with a crop offset`, async () => {
    const source = await makePdf([{ width: 300, height: 400, rotate: rotation, crop: [10, 20, 270, 360] }], "ORIGINAL");
    const doc = await openWithPdfjs(source);
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const item = content.items.find((item) => "str" in item && !!item.str.trim())!;
    if (!("str" in item)) throw new Error("fixture has no text");
    const text = reconstructText(item, content.styles[item.fontName], viewport, "p", "Helvetica", "#000000", "Helvetica");
    const out = await exportStudio([], { sources: {}, assets: {}, pages: [{ docId: null, srcIndex: 0, rotation: 0, width: viewport.width, height: viewport.height }], objects: [{ ...text, pageIndex: 0 }] });
    const before = (await textPositions(source, 1)).items[0];
    const after = (await textPositions(out, 1)).items[0];
    expect(after.str).toBe("ORIGINAL-P1");
    expect(after.x).toBeCloseTo(before.x, 1);
    expect(after.y).toBeCloseTo(before.y, 1);
    expect(after.dir[0]).toBeCloseTo(before.dir[0], 4);
    expect(after.dir[1]).toBeCloseTo(before.dir[1], 4);
    await doc.destroy();
  });
});
