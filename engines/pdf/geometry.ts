import { degrees } from "pdf-lib";
import { ToolError } from "@/lib/errors";
import { checkPageIndexes, createPdf, loadPdf, savePdf, visualFrame, visualRectToPdf, type Progress, type Rotation } from "./core";

export interface CropMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const MIN_SIDE = 36; // half an inch

/**
 * Sets the visible area (CropBox) of selected pages by trimming margins measured
 * on the page as displayed. Content outside remains in the file — not redaction.
 */
export async function cropPages(bytes: Uint8Array | ArrayBuffer, pages: number[], m: CropMargins): Promise<Uint8Array> {
  for (const v of [m.top, m.right, m.bottom, m.left]) {
    if (!Number.isFinite(v) || v < 0) throw new ToolError("VALIDATION_FAILED", "Margins must be zero or more.");
  }
  const doc = await loadPdf(bytes);
  checkPageIndexes(pages, doc.getPageCount());
  for (const i of new Set(pages)) {
    const page = doc.getPage(i);
    const frame = visualFrame(page);
    const w = frame.width - m.left - m.right;
    const h = frame.height - m.top - m.bottom;
    if (w < MIN_SIDE || h < MIN_SIDE) {
      throw new ToolError("VALIDATION_FAILED", `The margins leave less than half an inch of page ${i + 1}.`);
    }
    const box = visualRectToPdf(frame, { x: m.left, y: m.bottom, width: w, height: h });
    page.setCropBox(box.x, box.y, box.width, box.height);
  }
  return savePdf(doc);
}

export const PAPER_SIZES = {
  a3: { label: "A3", width: 841.89, height: 1190.55 },
  a4: { label: "A4", width: 595.28, height: 841.89 },
  a5: { label: "A5", width: 419.53, height: 595.28 },
  letter: { label: "US Letter", width: 612, height: 792 },
  legal: { label: "US Legal", width: 612, height: 1008 },
} as const;
export type PaperSize = keyof typeof PAPER_SIZES;

export interface ResizeOptions {
  size: PaperSize;
  orientation: "auto" | "portrait" | "landscape";
  /** Margin inside the new page, in points. */
  margin: number;
  /** Allow enlarging small pages to fill the target (default true). */
  allowUpscale: boolean;
}

/**
 * Places every page, upright, centred and scaled to fit, on a new page of the
 * chosen paper size. Pages are embedded as graphics, so links, form fields and
 * annotations are not carried over.
 */
export async function resizePages(bytes: Uint8Array | ArrayBuffer, opts: ResizeOptions, onProgress?: Progress): Promise<Uint8Array> {
  const paper = PAPER_SIZES[opts.size];
  if (!paper) throw new ToolError("VALIDATION_FAILED", "Choose a paper size.");
  const src = await loadPdf(bytes);
  const out = await createPdf();
  const count = src.getPageCount();
  for (let i = 0; i < count; i++) {
    const srcPage = src.getPage(i);
    const frame = visualFrame(srcPage);
    const landscape =
      opts.orientation === "landscape" || (opts.orientation === "auto" && frame.width > frame.height);
    const pw = landscape ? Math.max(paper.width, paper.height) : Math.min(paper.width, paper.height);
    const ph = landscape ? Math.min(paper.width, paper.height) : Math.max(paper.width, paper.height);
    const margin = Math.max(0, Math.min(opts.margin, Math.min(pw, ph) / 4));

    const crop = frame.crop;
    const embedded = await out.embedPage(srcPage, {
      left: crop.x,
      bottom: crop.y,
      right: crop.x + crop.width,
      top: crop.y + crop.height,
    });
    let scale = Math.min((pw - 2 * margin) / frame.width, (ph - 2 * margin) / frame.height);
    if (!opts.allowUpscale) scale = Math.min(scale, 1);
    const dw = frame.width * scale;
    const dh = frame.height * scale;
    const page = out.addPage([pw, ph]);
    const target = { x: (pw - dw) / 2, y: (ph - dh) / 2 };
    const origin = rotatedOrigin(frame.rotation, crop.width * scale, crop.height * scale, target.x, target.y);
    page.drawPage(embedded, {
      x: origin.x,
      y: origin.y,
      width: crop.width * scale,
      height: crop.height * scale,
      rotate: degrees(-frame.rotation),
    });
    onProgress?.(i + 1, count);
  }
  return savePdf(out);
}

/**
 * For content of size (w, h) drawn rotated clockwise by `rotation` about its
 * origin, returns the origin that puts the rotated bounding box's lower-left
 * corner at (x, y).
 */
export function rotatedOrigin(rotation: Rotation, w: number, h: number, x: number, y: number): { x: number; y: number } {
  switch (rotation) {
    case 90:
      return { x, y: y + w };
    case 180:
      return { x: x + w, y: y + h };
    case 270:
      return { x: x + h, y };
    default:
      return { x, y };
  }
}
