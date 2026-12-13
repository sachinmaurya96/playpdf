// Lazy, self-hosted PDF.js access for previews, rendering, text extraction and
// independent validation of results. Loaded only when a tool needs it.
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { PDFJS_BASE } from "./vendor-paths.generated";
import { ToolError, toToolError } from "./errors";

type PdfjsModule = typeof import("pdfjs-dist");
let modPromise: Promise<PdfjsModule> | null = null;

export function loadPdfjs(): Promise<PdfjsModule> {
  if (!modPromise) {
    modPromise = import("pdfjs-dist")
      .then((mod) => {
        mod.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/pdf.worker.min.mjs`;
        return mod;
      })
      .catch(() => {
        modPromise = null;
        throw new ToolError("ENGINE_INIT");
      });
  }
  return modPromise;
}

export interface OpenedPdf {
  doc: PDFDocumentProxy;
  close: () => Promise<void>;
}

/**
 * Opens PDF bytes. The buffer is copied because PDF.js transfers it to its worker.
 * Scripting, XFA and remote fetching are never enabled.
 */
export async function openPdf(bytes: ArrayBuffer | Uint8Array, password?: string, options: { fontExtraProperties?: boolean } = {}): Promise<OpenedPdf> {
  const pdfjs = await loadPdfjs();
  const data = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes.slice(0));
  const task: PDFDocumentLoadingTask = pdfjs.getDocument({
    data,
    password,
    // Font names and kinds (for matching fonts when editing a page's text); off for viewing.
    fontExtraProperties: !!options.fontExtraProperties,
    cMapUrl: `${PDFJS_BASE}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS_BASE}/standard_fonts/`,
    wasmUrl: `${PDFJS_BASE}/wasm/`,
    iccUrl: `${PDFJS_BASE}/iccs/`,
    enableXfa: false,
    useSystemFonts: false,
    disableAutoFetch: true,
    disableStream: true,
    stopAtErrors: false,
    verbosity: 0,
  });
  try {
    const doc = await task.promise;
    return { doc, close: () => task.destroy() };
  } catch (err) {
    void task.destroy();
    const e = toToolError(err);
    throw e.code === "UNKNOWN" ? new ToolError("INVALID_FORMAT") : e;
  }
}

export interface RenderOptions {
  /** CSS pixel width to fit, or explicit scale. */
  width?: number;
  scale?: number;
  maxPixels?: number;
  background?: string;
  /** Extra clockwise rotation applied on top of the page's own. */
  rotation?: number;
}

/** Renders a page to a new canvas, capped to `maxPixels`. */
export async function renderPage(page: PDFPageProxy, opts: RenderOptions = {}): Promise<HTMLCanvasElement> {
  const rotation = ((page.rotate + (opts.rotation ?? 0)) % 360 + 360) % 360;
  const base = page.getViewport({ scale: 1, rotation });
  let scale = opts.scale ?? (opts.width ? opts.width / base.width : 1);
  const maxPixels = opts.maxPixels ?? 16_000_000;
  const pixels = base.width * base.height * scale * scale;
  if (pixels > maxPixels) scale *= Math.sqrt(maxPixels / pixels);
  const viewport = page.getViewport({ scale, rotation });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const task = page.render({ canvas, viewport, background: opts.background ?? "#ffffff" });
  try {
    await task.promise;
  } catch (err) {
    canvas.width = canvas.height = 0;
    throw toToolError(err);
  }
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/png", quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new ToolError("OOM"))), type, quality),
  );
}

/** Small preview image as an object URL. The caller must revoke it. */
export async function thumbnailUrl(page: PDFPageProxy, width = 160, rotation = 0): Promise<string> {
  const canvas = await renderPage(page, { width: width * Math.min(2, window.devicePixelRatio || 1), rotation, maxPixels: 600_000 });
  const blob = await canvasToBlob(canvas, "image/png");
  canvas.width = canvas.height = 0;
  return URL.createObjectURL(blob);
}

export interface PdfSummary {
  pageCount: number;
  firstPageThumb?: string;
}

/** Reads page count and a first-page thumbnail, then closes the document. */
export async function summarizePdf(file: Blob, withThumb = true): Promise<PdfSummary> {
  const { doc, close } = await openPdf(await file.arrayBuffer());
  try {
    let firstPageThumb: string | undefined;
    if (withThumb) {
      try {
        firstPageThumb = await thumbnailUrl(await doc.getPage(1), 96);
      } catch {
        firstPageThumb = undefined;
      }
    }
    return { pageCount: doc.numPages, firstPageThumb };
  } finally {
    await close();
  }
}

/** Independent check of an output PDF with a different parser than produced it. */
export async function validatePdfOutput(bytes: ArrayBuffer, expectedPages?: number): Promise<{ pageCount: number; thumb?: string }> {
  let opened: OpenedPdf;
  try {
    opened = await openPdf(bytes);
  } catch {
    throw new ToolError("VALIDATION_FAILED");
  }
  try {
    const pageCount = opened.doc.numPages;
    if (expectedPages !== undefined && pageCount !== expectedPages) throw new ToolError("VALIDATION_FAILED");
    let thumb: string | undefined;
    try {
      thumb = await thumbnailUrl(await opened.doc.getPage(1), 120);
    } catch {
      throw new ToolError("VALIDATION_FAILED");
    }
    return { pageCount, thumb };
  } finally {
    await opened.close();
  }
}

/**
 * Independent check that a PDF requires `password` to open: it must refuse to
 * open without it, refuse a wrong one, and open with it.
 */
export async function verifyPasswordProtected(bytes: ArrayBuffer, password: string, expectedPages?: number): Promise<number> {
  try {
    const o = await openPdf(bytes);
    await o.close();
    throw new ToolError("VALIDATION_FAILED");
  } catch (e) {
    if ((e as ToolError).code !== "ENCRYPTED") throw new ToolError("VALIDATION_FAILED");
  }
  try {
    const o = await openPdf(bytes, `${password}\u0000x`);
    await o.close();
    throw new ToolError("VALIDATION_FAILED");
  } catch (e) {
    const code = (e as ToolError).code;
    if (code !== "BAD_PASSWORD" && code !== "ENCRYPTED") throw new ToolError("VALIDATION_FAILED");
  }
  let opened: OpenedPdf;
  try {
    opened = await openPdf(bytes, password);
  } catch {
    throw new ToolError("VALIDATION_FAILED");
  }
  const pages = opened.doc.numPages;
  await opened.close();
  if (expectedPages !== undefined && pages !== expectedPages) throw new ToolError("VALIDATION_FAILED");
  return pages;
}

/** Whether PDF.js needs a password to open the file. */
export async function needsPassword(bytes: ArrayBuffer): Promise<boolean> {
  try {
    const o = await openPdf(bytes);
    await o.close();
    return false;
  } catch (e) {
    const code = (e as ToolError).code;
    if (code === "ENCRYPTED" || code === "BAD_PASSWORD") return true;
    throw e;
  }
}
