import { StandardFonts, degrees, rgb, type PDFFont } from "pdf-lib";
import { ToolError } from "@/lib/errors";
import { checkPageIndexes, loadPdf, savePdf, visualFrame, visualToPdf, type Progress } from "./core";

export type NumberFormat = "n" | "page-n" | "page-n-of-total" | "n-slash-total";
export type VerticalPos = "top" | "bottom";
export type HorizontalPos = "left" | "center" | "right";

export interface PageNumberOptions {
  /** 0-based pages to number; others are left untouched. */
  pages: number[];
  start: number;
  format: NumberFormat;
  vertical: VerticalPos;
  horizontal: HorizontalPos;
  /** Distance from the visible page edge, in points. */
  margin: number;
  fontSize: number;
  color: "ink" | "gray";
}

export function formatPageNumber(format: NumberFormat, n: number, total: number): string {
  switch (format) {
    case "page-n":
      return `Page ${n}`;
    case "page-n-of-total":
      return `Page ${n} of ${total}`;
    case "n-slash-total":
      return `${n} / ${total}`;
    default:
      return `${n}`;
  }
}

const COLORS = { ink: rgb(0.13, 0.17, 0.16), gray: rgb(0.42, 0.46, 0.44) };

export async function addPageNumbers(bytes: Uint8Array | ArrayBuffer, opts: PageNumberOptions, onProgress?: Progress): Promise<Uint8Array> {
  const doc = await loadPdf(bytes);
  checkPageIndexes(opts.pages, doc.getPageCount());
  if (!Number.isInteger(opts.start) || opts.start < 0 || opts.start > 99999) throw new ToolError("VALIDATION_FAILED", "Start number must be between 0 and 99999.");
  const size = clamp(opts.fontSize, 6, 48);
  const margin = clamp(opts.margin, 0, 144);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = opts.start + opts.pages.length - 1;
  const capHeight = font.heightAtSize(size, { descender: false });

  opts.pages.forEach((index, k) => {
    const page = doc.getPage(index);
    const frame = visualFrame(page);
    const text = formatPageNumber(opts.format, opts.start + k, total);
    const width = font.widthOfTextAtSize(text, size);
    const vx =
      opts.horizontal === "left" ? margin : opts.horizontal === "right" ? frame.width - margin - width : (frame.width - width) / 2;
    const vy = opts.vertical === "bottom" ? margin : frame.height - margin - capHeight;
    const p = visualToPdf(frame, vx, vy);
    page.drawText(text, { x: p.x, y: p.y, size, font, color: COLORS[opts.color], rotate: degrees(frame.rotation) });
    onProgress?.(k + 1, opts.pages.length);
  });
  return savePdf(doc);
}

export interface WatermarkOptions {
  pages: number[];
  text: string;
  fontSize: number;
  /** 0..1 */
  opacity: number;
  /** Counter-clockwise angle as displayed, degrees. */
  angle: number;
  layout: "center" | "tile";
  color: "pine" | "gray" | "red";
}

const WM_COLORS = { pine: rgb(0.114, 0.306, 0.847), gray: rgb(0.45, 0.48, 0.46), red: rgb(0.63, 0.18, 0.2) };

/** Throws UNSUPPORTED if the standard font can't encode the text. */
export function assertEncodable(font: PDFFont, text: string) {
  try {
    font.encodeText(text);
  } catch {
    throw new ToolError("UNSUPPORTED", "The watermark uses characters outside the Latin character set, which isn't supported yet.");
  }
}

export async function addWatermark(bytes: Uint8Array | ArrayBuffer, opts: WatermarkOptions, onProgress?: Progress): Promise<Uint8Array> {
  const text = opts.text.trim();
  if (!text) throw new ToolError("VALIDATION_FAILED", "Enter watermark text.");
  if (text.length > 120) throw new ToolError("VALIDATION_FAILED", "Use 120 characters or fewer.");
  const doc = await loadPdf(bytes);
  checkPageIndexes(opts.pages, doc.getPageCount());
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  assertEncodable(font, text);
  const size = clamp(opts.fontSize, 8, 200);
  const opacity = clamp(opts.opacity, 0.05, 1);
  const theta = (opts.angle * Math.PI) / 180;
  const width = font.widthOfTextAtSize(text, size);
  const height = font.heightAtSize(size, { descender: false });
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);

  opts.pages.forEach((index, k) => {
    const page = doc.getPage(index);
    const frame = visualFrame(page);
    const centers: [number, number][] = [];
    if (opts.layout === "center") {
      centers.push([frame.width / 2, frame.height / 2]);
    } else {
      const stepX = width * Math.abs(cos) + height * Math.abs(sin) + size * 2.5;
      const stepY = width * Math.abs(sin) + height * Math.abs(cos) + size * 2.5;
      for (let y = stepY / 2; y < frame.height + stepY / 2; y += stepY) {
        const row = Math.round(y / stepY);
        for (let x = (row % 2 ? stepX : stepX / 2) ; x < frame.width + stepX; x += stepX) centers.push([x - stepX / 4, y]);
      }
    }
    for (const [cx, cy] of centers) {
      // Baseline-left origin so the text's centre lands on (cx, cy) at angle theta.
      const ox = cx - (cos * width) / 2 + (sin * height) / 2;
      const oy = cy - (sin * width) / 2 - (cos * height) / 2;
      const p = visualToPdf(frame, ox, oy);
      page.drawText(text, {
        x: p.x,
        y: p.y,
        size,
        font,
        color: WM_COLORS[opts.color],
        opacity,
        rotate: degrees(opts.angle + frame.rotation),
      });
    }
    onProgress?.(k + 1, opts.pages.length);
  });
  return savePdf(doc);
}

function clamp(n: number, min: number, max: number) {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export interface PlaceImageOptions {
  /** 0-based page. */
  page: number;
  /** Rectangle on the page as displayed, in points, origin at the bottom-left. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Draws a PNG (e.g. a signature) upright at a visual position on one page. */
export async function placeImage(bytes: Uint8Array | ArrayBuffer, png: Uint8Array, o: PlaceImageOptions): Promise<Uint8Array> {
  const doc = await loadPdf(bytes);
  checkPageIndexes([o.page], doc.getPageCount());
  if (![o.x, o.y, o.width, o.height].every(Number.isFinite) || o.width <= 0 || o.height <= 0) {
    throw new ToolError("VALIDATION_FAILED", "The signature position isn't valid.");
  }
  let image;
  try {
    image = await doc.embedPng(png);
  } catch {
    throw new ToolError("INVALID_FORMAT", "The signature image couldn't be read.");
  }
  const page = doc.getPage(o.page);
  const frame = visualFrame(page);
  if (o.x < -1 || o.y < -1 || o.x + o.width > frame.width + 1 || o.y + o.height > frame.height + 1) {
    throw new ToolError("VALIDATION_FAILED", "The signature must be inside the page.");
  }
  const p = visualToPdf(frame, o.x, o.y);
  page.drawImage(image, { x: p.x, y: p.y, width: o.width, height: o.height, rotate: degrees(frame.rotation) });
  return savePdf(doc);
}
