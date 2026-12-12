import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { getDocument, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface FixturePage {
  width?: number;
  height?: number;
  rotate?: number;
  crop?: [number, number, number, number];
  text?: string;
}

/** Synthetic PDF: each page carries a unique text marker near its top-left. */
export async function makePdf(pages: FixturePage[], prefix = "DOC"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  pages.forEach((p, i) => {
    const page = doc.addPage([p.width ?? 300, p.height ?? 400]);
    page.drawText(p.text ?? `${prefix}-P${i + 1}`, { x: 20, y: (p.height ?? 400) - 40, size: 14, font });
    if (p.crop) page.setCropBox(...p.crop);
    if (p.rotate) page.setRotation(degrees(p.rotate));
  });
  return doc.save();
}

/** Opens bytes with PDF.js; `destroy()` tears down the loading task (PDF.js 6 API). */
export async function openWithPdfjs(bytes: Uint8Array): Promise<PDFDocumentProxy & { destroy: () => Promise<void> }> {
  const task = getDocument({ data: bytes.slice(), useSystemFonts: false, disableFontFace: true, verbosity: 0 });
  const doc = await task.promise;
  return Object.assign(doc, { destroy: () => task.destroy() });
}

export async function pageTexts(bytes: Uint8Array): Promise<string[]> {
  const doc = await openWithPdfjs(bytes);
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    out.push(tc.items.map((it) => ("str" in it ? it.str : "")).join(" ").trim());
  }
  await doc.destroy();
  return out;
}

/** Text items with positions in viewport space (origin top-left, as displayed). */
export async function textPositions(bytes: Uint8Array, pageNumber: number) {
  const doc = await openWithPdfjs(bytes);
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items = tc.items
    .filter((it): it is Extract<typeof it, { str: string }> => "str" in it && it.str.trim() !== "")
    .map((it) => {
      const [x, y] = viewport.convertToViewportPoint(it.transform[4], it.transform[5]);
      // Direction of the baseline as displayed (1,0 means upright left-to-right).
      const [dx0, dy0] = viewport.convertToViewportPoint(it.transform[4], it.transform[5]);
      const [dx1, dy1] = viewport.convertToViewportPoint(it.transform[4] + it.transform[0], it.transform[5] + it.transform[1]);
      const len = Math.hypot(dx1 - dx0, dy1 - dy0) || 1;
      return { str: it.str, x, y, dir: [(dx1 - dx0) / len, (dy1 - dy0) / len] as [number, number] };
    });
  const size = { width: viewport.width, height: viewport.height };
  await doc.destroy();
  return { items, size };
}
