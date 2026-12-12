import { degrees } from "pdf-lib";
import { ToolError } from "@/lib/errors";
import { createPdf, savePdf, type Progress, type Rotation } from "./core";
import { PAPER_SIZES } from "./geometry";
import { rotatedOrigin } from "./geometry";

export interface ImageInput {
  bytes: Uint8Array;
  kind: "jpeg" | "png";
  /** Clockwise rotation needed to display the image upright (from EXIF). */
  rotation?: Rotation;
  /** Exact page size in points; the image fills it (used to rebuild rendered pages). */
  page?: { width: number; height: number };
}

export interface ImagesToPdfOptions {
  pageSize: "fit" | "a4" | "letter";
  orientation: "auto" | "portrait" | "landscape";
  /** Margin in points (ignored for "fit"). */
  margin: number;
}

/** Pixels are mapped at 96 px per inch for "fit to image" pages. */
const PX_TO_PT = 72 / 96;
const MAX_PAGE_PT = 14400; // PDF implementation limit

export async function imagesToPdf(images: ImageInput[], opts: ImagesToPdfOptions, onProgress?: Progress): Promise<Uint8Array> {
  if (images.length === 0) throw new ToolError("VALIDATION_FAILED", "Choose at least one image.");
  const doc = await createPdf();
  for (let i = 0; i < images.length; i++) {
    onProgress?.(i, images.length, `Adding image ${i + 1} of ${images.length}`);
    const img = images[i];
    let embedded;
    try {
      embedded = img.kind === "jpeg" ? await doc.embedJpg(img.bytes) : await doc.embedPng(img.bytes);
    } catch {
      throw new ToolError("INVALID_FORMAT", `Image ${i + 1} couldn't be read.`);
    }
    const rotation = img.rotation ?? 0;
    const swap = rotation === 90 || rotation === 270;
    // Upright (displayed) size of the image in points.
    const uw = (swap ? embedded.height : embedded.width) * PX_TO_PT;
    const uh = (swap ? embedded.width : embedded.height) * PX_TO_PT;

    let pw: number;
    let ph: number;
    let margin = 0;
    if (img.page) {
      pw = img.page.width;
      ph = img.page.height;
    } else if (opts.pageSize === "fit") {
      const s = Math.min(1, MAX_PAGE_PT / Math.max(uw, uh));
      pw = uw * s;
      ph = uh * s;
    } else {
      const paper = PAPER_SIZES[opts.pageSize];
      const landscape = opts.orientation === "landscape" || (opts.orientation === "auto" && uw > uh);
      pw = landscape ? paper.height : paper.width;
      ph = landscape ? paper.width : paper.height;
      margin = Math.max(0, Math.min(opts.margin, Math.min(pw, ph) / 4));
    }
    const scale = Math.min((pw - 2 * margin) / uw, (ph - 2 * margin) / uh);
    const dw = uw * scale;
    const dh = uh * scale;
    // Drawn size before rotation (image's own axes).
    const iw = (swap ? dh : dw);
    const ih = (swap ? dw : dh);
    const page = doc.addPage([pw, ph]);
    const origin = rotatedOrigin(rotation, iw, ih, (pw - dw) / 2, (ph - dh) / 2);
    page.drawImage(embedded, { x: origin.x, y: origin.y, width: iw, height: ih, rotate: degrees(-rotation) });
  }
  onProgress?.(images.length, images.length, "Saving");
  return savePdf(doc);
}

/**
 * Reads the EXIF orientation (1–8) from JPEG bytes. Returns 1 when absent or
 * unreadable. Only the APP1/TIFF IFD0 entry is parsed.
 */
export function jpegOrientation(bytes: Uint8Array): number {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;
  let offset = 2;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) return 1;
    const marker = bytes[offset + 1];
    const length = view.getUint16(offset + 2);
    if (marker === 0xe1 && offset + 10 < bytes.length && view.getUint32(offset + 4) === 0x45786966) {
      const tiff = offset + 10;
      const little = view.getUint16(tiff) === 0x4949;
      const ifd = tiff + view.getUint32(tiff + 4, little);
      if (ifd + 2 > bytes.length) return 1;
      const entries = view.getUint16(ifd, little);
      for (let i = 0; i < entries; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 10 > bytes.length) return 1;
        if (view.getUint16(e, little) === 0x0112) {
          const v = view.getUint16(e + 8, little);
          return v >= 1 && v <= 8 ? v : 1;
        }
      }
      return 1;
    }
    if (marker === 0xda || marker === 0xd9) return 1;
    offset += 2 + length;
  }
  return 1;
}

/** Rotation for orientations that need no mirroring; null for mirrored ones. */
export function orientationToRotation(o: number): Rotation | null {
  switch (o) {
    case 1:
      return 0;
    case 3:
      return 180;
    case 6:
      return 90;
    case 8:
      return 270;
    default:
      return null;
  }
}
