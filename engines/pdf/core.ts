// Shared pdf-lib helpers. Pure functions over bytes so they run identically in
// the browser worker and in Node unit tests.
import { PDFArray, PDFDict, PDFDocument, PDFRef, PDFStream, type PDFObject, type PDFPage } from "pdf-lib";
import { ToolError, toToolError } from "@/lib/errors";

export type Progress = (completed: number, total: number, label?: string) => void;

export async function loadPdf(bytes: Uint8Array | ArrayBuffer): Promise<PDFDocument> {
  try {
    // Encrypted documents are rejected (pdf-lib throws); we never use ignoreEncryption.
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (err) {
    const e = toToolError(err);
    throw e.code === "UNKNOWN" ? new ToolError("INVALID_FORMAT") : e;
  }
}

export async function createPdf(): Promise<PDFDocument> {
  return PDFDocument.create({ updateMetadata: false });
}

export async function savePdf(doc: PDFDocument): Promise<Uint8Array> {
  if (doc.getPageCount() === 0) throw new ToolError("VALIDATION_FAILED", "The result would have no pages.");
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}

export type Rotation = 0 | 90 | 180 | 270;

export function normalizeRotation(deg: number): Rotation {
  const r = (((Math.round(deg / 90) * 90) % 360) + 360) % 360;
  return r as Rotation;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Geometry of a page as a viewer displays it: visible (crop) box, the page's
 * /Rotate value and the visual width/height after rotation.
 */
export interface VisualFrame {
  crop: Box;
  rotation: Rotation;
  width: number;
  height: number;
}

export function visualFrame(page: PDFPage): VisualFrame {
  const crop = page.getCropBox();
  const rotation = normalizeRotation(page.getRotation().angle);
  const swap = rotation === 90 || rotation === 270;
  return {
    crop,
    rotation,
    width: swap ? crop.height : crop.width,
    height: swap ? crop.width : crop.height,
  };
}

/**
 * Maps a point in visual space (origin bottom-left of the page as displayed,
 * y up, in points) to PDF user space, accounting for crop offset and /Rotate.
 */
export function visualToPdf(frame: VisualFrame, vx: number, vy: number): { x: number; y: number } {
  const { crop, rotation } = frame;
  const W = crop.width;
  const H = crop.height;
  let u: number;
  let v: number;
  switch (rotation) {
    case 90:
      u = W - vy;
      v = vx;
      break;
    case 180:
      u = W - vx;
      v = H - vy;
      break;
    case 270:
      u = vy;
      v = H - vx;
      break;
    default:
      u = vx;
      v = vy;
  }
  return { x: crop.x + u, y: crop.y + v };
}

/** Converts a rectangle in visual space to a PDF-space box (axis aligned). */
export function visualRectToPdf(frame: VisualFrame, r: Box): Box {
  const a = visualToPdf(frame, r.x, r.y);
  const b = visualToPdf(frame, r.x + r.width, r.y + r.height);
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

export function checkPageIndexes(indexes: number[], count: number) {
  for (const i of indexes) {
    if (!Number.isInteger(i) || i < 0 || i >= count) throw new ToolError("PAGE_RANGE");
  }
}

/**
 * Deletes every indirect object that can't be reached from the trailer. pdf-lib
 * writes all objects on save, so removed content must be pruned explicitly.
 */
export function pruneUnreachable(doc: PDFDocument): number {
  const ctx = doc.context;
  const seen = new Set<string>();
  const stack: PDFObject[] = [];
  const roots = [ctx.trailerInfo.Root, ctx.trailerInfo.Info].filter(Boolean) as PDFObject[];
  stack.push(...roots);
  while (stack.length) {
    const obj = stack.pop()!;
    if (obj instanceof PDFRef) {
      const key = obj.toString();
      if (seen.has(key)) continue;
      seen.add(key);
      const target = ctx.lookup(obj);
      if (target) stack.push(target);
    } else if (obj instanceof PDFDict) {
      for (const [, v] of obj.entries()) stack.push(v);
    } else if (obj instanceof PDFArray) {
      for (let i = 0; i < obj.size(); i++) stack.push(obj.get(i));
    } else if (obj instanceof PDFStream) {
      stack.push(obj.dict);
    }
  }
  let removed = 0;
  for (const [ref] of ctx.enumerateIndirectObjects()) {
    if (!seen.has(ref.toString())) {
      ctx.delete(ref);
      removed++;
    }
  }
  return removed;
}
