import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { encodePng, extractImages } from "@/engines/pdf/images-extract";

describe("extract images", () => {
  it("exports raw RGB images as valid PNGs with correct size", async () => {
    const png = encodePng(new Uint8Array(40 * 30 * 3).fill(120), 40, 30, 3);
    const doc = await PDFDocument.create();
    const img = await doc.embedPng(png);
    doc.addPage([200, 200]).drawImage(img, { x: 0, y: 0, width: 40, height: 30 });
    const tiny = await doc.embedPng(encodePng(new Uint8Array(4 * 4).fill(1), 4, 4, 1));
    doc.addPage([200, 200]).drawImage(tiny, { x: 0, y: 0, width: 4, height: 4 });
    const r = await extractImages(await doc.save());
    expect(r.images).toHaveLength(1);
    expect(r.images[0]).toMatchObject({ mime: "image/png", width: 40, height: 30, name: "image-1.png" });
    expect([...r.images[0].bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    // Round trip: the extracted PNG embeds again with the same dimensions.
    const again = await (await PDFDocument.create()).embedPng(r.images[0].bytes);
    expect([again.width, again.height]).toEqual([40, 30]);
    expect(r.skippedSmall).toBe(1);
  });
  it("returns nothing for PDFs without images", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    expect((await extractImages(await doc.save())).images).toEqual([]);
  });
});
