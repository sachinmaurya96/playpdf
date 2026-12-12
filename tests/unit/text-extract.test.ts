import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { linesFromItems, pageLines, pageText, paragraphs } from "@/lib/text-extract";

async function pdfWithLines(lines: [string, number][]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([400, 400]);
  for (const [t, y] of lines) page.drawText(t, { x: 20, y, size: 12, font });
  return doc.save();
}

describe("text extraction", () => {
  it("reconstructs lines and paragraphs from a real PDF", async () => {
    const bytes = await pdfWithLines([
      ["First paragraph line one", 360],
      ["continues on line two.", 346],
      ["Second paragraph starts", 310],
      ["and ends here.", 296],
    ]);
    const task = getDocument({ data: bytes, disableFontFace: true, verbosity: 0 });
    const doc = await task.promise;
    const lines = await pageLines(await doc.getPage(1));
    await task.destroy();
    expect(lines.map((l) => l.text)).toEqual(["First paragraph line one", "continues on line two.", "Second paragraph starts", "and ends here."]);
    expect(pageText(lines, "paragraphs")).toBe("First paragraph line one continues on line two.\n\nSecond paragraph starts and ends here.");
  });
  it("joins items on the same baseline with spaces only where there is a gap", () => {
    const items = [
      { str: "Hel", transform: [10, 0, 0, 10, 0, 100], width: 15, height: 10 },
      { str: "lo", transform: [10, 0, 0, 10, 15, 100], width: 10, height: 10 },
      { str: "world", transform: [10, 0, 0, 10, 30, 100], width: 25, height: 10 },
      { str: "next", transform: [10, 0, 0, 10, 0, 80], width: 20, height: 10 },
    ];
    expect(linesFromItems(items).map((l) => l.text)).toEqual(["Hello world", "next"]);
  });
  it("re-joins hyphenated line breaks", () => {
    expect(paragraphs([
      { text: "infor-", y: 100, x: 0, height: 10 },
      { text: "mation here", y: 88, x: 0, height: 10 },
    ])).toEqual(["information here"]);
  });
});
