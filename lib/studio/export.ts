// Turns the Studio session into output files using the shared engines.
import type { ExportOptions, ExportPage } from "@/engines/pdf/studio-export";
import { ToolError } from "../errors";
import { runPdfJob, runQpdfJob, type StageInfo } from "../jobs";
import { assets } from "./store";
import { visualSize, type StudioState, type TextObject } from "./types";
import { FONT_DIR, encodable, filesFor, symbolFile } from "./fonts";
import { originalTextAppearance } from "./text-appearance";
import { loadFonts, paragraphLines, textPicture } from "./text-metrics";

export type ExportFormat = "pdf" | "pdf-pages" | "jpg" | "png" | "txt" | "md" | "json";

export interface ExportSettings {
  format: ExportFormat;
  pageIds: string[];
  removeMetadata: boolean;
  compress: "none" | "lossless" | "images";
  password: string;
  dpi: number;
}

const REDACT_DPI = 150;

type Box = { x0: number; y0: number; x1: number; y1: number };
type Obj = StudioState["objects"][number];

/** An object's footprint on the page, after rotation, with room for its stroke. */
function bounds(o: Obj): Box {
  const r = (o.rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(r));
  const s = Math.abs(Math.sin(r));
  const pad = 1 + ("strokeWidth" in o ? o.strokeWidth : 0);
  const hw = (o.w * c + o.h * s) / 2 + pad;
  const hh = (o.w * s + o.h * c) / 2 + pad;
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  return { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
}
const touches = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Ids of added objects that a redaction box touches; they never reach an export. */
export function coveredByRedaction(state: StudioState): Set<string> {
  const covered = new Set<string>();
  const boxes = new Map<string, Box[]>();
  for (const o of state.objects) if (o.type === "redact") boxes.set(o.pageId, [...(boxes.get(o.pageId) ?? []), bounds(o)]);
  for (const o of state.objects) {
    if (o.type !== "redact" && boxes.get(o.pageId)?.some((b) => touches(bounds(o), b))) covered.add(o.id);
  }
  return covered;
}

/**
 * Builds the PDF for the chosen pages and returns its bytes (validated by PDF.js).
 *
 * Redaction works on the page as composed, not only the original PDF: a page
 * with redaction boxes is rendered together with every added object a box
 * touches, the boxes are burned into that picture, and the picture replaces
 * the page. Touched objects (text, pictures, notes, links, video attachments)
 * are then left out, so nothing under a box survives as text or data. Objects
 * clear of every box stay live on top. Works for imported and blank pages.
 */
export async function buildPdf(state: StudioState, pageIds: string[], stage: (s: StageInfo) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
  const pages = state.pages.filter((p) => pageIds.includes(p.id));
  if (!pages.length) throw new ToolError("VALIDATION_FAILED", "Choose at least one page.");
  const redacted = pages.filter((p) => state.objects.some((o) => o.pageId === p.id && o.type === "redact"));
  const covered = coveredByRedaction(state);
  const rasters = new Map<string, Uint8Array>();
  if (redacted.length) {
    stage({ label: "Redacting", completed: 0, total: redacted.length });
    const composed = await compose(state, redacted, (o) => covered.has(o.id), new Map(), stage, signal);
    const { openPdf, renderPage, canvasToBlob } = await import("../pdfjs");
    const opened = await openPdf(new Uint8Array(composed));
    try {
      for (let i = 0; i < redacted.length; i++) {
        stage({ label: `Redacting page ${i + 1} of ${redacted.length}`, completed: i, total: redacted.length });
        const p = redacted[i];
        const canvas = await renderPage(await opened.doc.getPage(i + 1), { scale: REDACT_DPI / 72, maxPixels: 30_000_000 });
        const ctx = canvas.getContext("2d")!;
        const k = canvas.width / visualSize(p).w;
        ctx.fillStyle = "#000";
        for (const o of state.objects) {
          if (o.pageId !== p.id || o.type !== "redact") continue;
          ctx.save();
          ctx.translate((o.x + o.w / 2) * k, (o.y + o.h / 2) * k);
          ctx.rotate((o.rotation * Math.PI) / 180);
          ctx.fillRect((-o.w / 2) * k - 1, (-o.h / 2) * k - 1, o.w * k + 2, o.h * k + 2);
          ctx.restore();
        }
        const blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
        canvas.width = canvas.height = 0;
        rasters.set(p.id, new Uint8Array(await blob.arrayBuffer()));
      }
    } finally {
      await opened.close();
    }
  }
  return compose(state, pages, (o) => o.type !== "redact" && !covered.has(o.id), rasters, stage, signal);
}

/** One run of the export engine: these pages, the objects `keep` accepts, and pre-rendered page pictures. */
async function compose(
  state: StudioState,
  pages: StudioState["pages"],
  keep: (o: Obj) => boolean,
  rasters: Map<string, Uint8Array>,
  stage: (s: StageInfo) => void,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const inputs: ArrayBuffer[] = [];
  const opts: ExportOptions = { sources: {}, assets: {}, pages: [], objects: [] };
  for (const s of state.sources) {
    if (!pages.some((p) => p.docId === s.id && !rasters.has(p.id))) continue;
    opts.sources[s.id] = inputs.length;
    inputs.push(assets.get(s.id)!.bytes.slice().buffer);
  }
  for (const p of pages) {
    const ep: ExportPage = { docId: p.docId, srcIndex: p.srcIndex, rotation: p.rotation, width: p.width, height: p.height };
    const raster = rasters.get(p.id);
    if (raster) {
      const vs = visualSize(p);
      ep.raster = inputs.length;
      ep.visualWidth = vs.w;
      ep.visualHeight = vs.h;
      inputs.push(raster.slice().buffer);
    } else if (p.backgroundAssetId) {
      const background = assets.get(p.backgroundAssetId);
      if (!background) throw new ToolError("ENGINE_INIT", "The page artwork could not be loaded.");
      ep.background = inputs.length;
      inputs.push(background.bytes.slice().buffer);
    }
    opts.pages.push(ep);
  }
  // Edited paragraphs from a PDF break their lines where the page view does, measured in
  // the same (loaded) fonts.
  const browser = typeof document !== "undefined";
  const reflowed = (o: Obj) => browser && o.type === "text" && !!o.appearance?.lines && !originalTextAppearance(o);
  if (browser) await loadFonts(state.objects.filter((o) => reflowed(o) && pages.some((p) => p.id === o.pageId)) as TextObject[]);
  for (const o of state.objects) {
    const idx = pages.findIndex((p) => p.id === o.pageId);
    if (idx < 0 || !keep(o)) continue;
    if ((o.type === "image" || o.type === "video") && opts.assets[o.assetId] === undefined) {
      opts.assets[o.assetId] = inputs.length;
      inputs.push(assets.get(o.assetId)!.bytes.slice().buffer);
    }
    const appearance = o.type === "text" && originalTextAppearance(o);
    if (appearance && opts.assets[appearance] === undefined) {
      const asset = assets.get(appearance);
      if (!asset) throw new ToolError("ENGINE_INIT", "The original text artwork could not be loaded.");
      opts.assets[appearance] = inputs.length;
      inputs.push(asset.bytes.slice().buffer);
    }
    if (o.type === "video" && !(opts.attachments ?? []).some((a) => a.name === o.fileName)) {
      const v = assets.get(o.videoAssetId)!;
      (opts.attachments ??= []).push({ input: inputs.length, name: o.fileName, mime: v.mime });
      inputs.push(v.bytes.slice().buffer);
    }
    let need: string[] = [];
    let picture: number | undefined;
    if (o.type === "text") {
      // Characters no font here has (emoji, scripts without a font yet): the box goes in as a
      // picture of its text, drawn as on screen, with invisible searchable words for the rest.
      if (browser && !appearance && encodable(o.text) !== o.text) {
        picture = inputs.length;
        inputs.push((await textPicture(o)).slice().buffer);
      }
      need = filesFor(o.font, o.bold, o.italic, encodable(o.text));
      // Symbol fonts stand in for signs a text font's file lacks.
      for (const ch of o.text) {
        const file = symbolFile(ch.codePointAt(0)!);
        if (file && !need.includes(file)) need.push(file);
      }
    }
    for (const file of need) {
      if ((opts.fonts ??= {})[file] !== undefined) continue;
      // Same-origin, self-hosted font file; the request carries no document data.
      const res = await fetch(FONT_DIR + file);
      if (!res.ok) throw new ToolError("ENGINE_INIT", "A font used in this document couldn't be loaded.");
      opts.fonts[file] = inputs.length;
      inputs.push(await res.arrayBuffer());
    }
    opts.objects.push({ ...o, pageIndex: idx, ...(reflowed(o) && { wrap: paragraphLines(o as TextObject) }), ...(picture !== undefined && { picture }) });
  }
  const [out] = await runPdfJob("studio-export", inputs, opts, { signal, onStage: stage });
  return out.bytes;
}

export interface ExportResult {
  blob: Blob;
  name: string;
  facts: string[];
}

export async function exportDocument(state: StudioState, s: ExportSettings, baseName: string, stage: (x: StageInfo) => void, signal?: AbortSignal): Promise<ExportResult> {
  const pages = state.pages.filter((p) => s.pageIds.includes(p.id)).length;
  let bytes = await buildPdf(state, s.pageIds, stage, signal);
  const facts: string[] = [];
  const pdfjs = await import("../pdfjs");

  if (s.format === "pdf" || s.format === "pdf-pages") {
    if (s.removeMetadata) {
      stage({ label: "Removing metadata" });
      const [clean] = await runPdfJob("metadata-remove", [bytes], { attachments: true }, { signal });
      bytes = clean.bytes;
      facts.push("Metadata removed");
    }
    if (s.compress !== "none") {
      stage({ label: "Compressing" });
      const c = await runQpdfJob("optimize", bytes, { images: s.compress === "images", jpegQuality: 75 }, { signal });
      if (c.bytes.byteLength < bytes.byteLength) bytes = c.bytes;
    }
    if (s.format === "pdf-pages") {
      const groups = Array.from({ length: pages }, (_, i) => [i]);
      const parts = await runPdfJob("split", [bytes], { groups }, { signal, onStage: stage });
      const [zip] = await runPdfJob("zip", parts.map((p) => p.bytes), { names: parts.map((_, i) => `${baseName}-page-${i + 1}.pdf`) }, { signal });
      return { blob: new Blob([zip.bytes], { type: "application/zip" }), name: `${baseName}-pages.zip`, facts: [`${pages} PDFs in a ZIP`] };
    }
    if (s.password) {
      stage({ label: "Encrypting with AES-256" });
      const enc = await runQpdfJob("encrypt", bytes, { userPassword: s.password, ownerPassword: s.password, allowPrinting: true, allowCopying: true, allowEditing: true }, { signal });
      await pdfjs.verifyPasswordProtected(enc.bytes, s.password, pages);
      bytes = enc.bytes;
      facts.push("Password-protected (AES-256), verified");
    } else {
      stage({ label: "Checking the result" });
      await pdfjs.validatePdfOutput(bytes, pages);
      facts.push("Verified: opens in an independent PDF reader");
    }
    return { blob: new Blob([bytes], { type: "application/pdf" }), name: `${baseName}.pdf`, facts };
  }

  const opened = await pdfjs.openPdf(bytes);
  try {
    if (s.format === "jpg" || s.format === "png") {
      const files: ArrayBuffer[] = [];
      const type = s.format === "jpg" ? "image/jpeg" : "image/png";
      for (let i = 0; i < opened.doc.numPages; i++) {
        if (signal?.aborted) throw new ToolError("CANCELLED");
        stage({ label: `Rendering page ${i + 1}`, completed: i, total: opened.doc.numPages });
        const c = await pdfjs.renderPage(await opened.doc.getPage(i + 1), { scale: s.dpi / 72, maxPixels: 40_000_000 });
        files.push(await (await pdfjs.canvasToBlob(c, type, 0.9)).arrayBuffer());
        c.width = c.height = 0;
      }
      const ext = s.format;
      if (files.length === 1) return { blob: new Blob([files[0]], { type }), name: `${baseName}.${ext}`, facts: [] };
      const [zip] = await runPdfJob("zip", files, { names: files.map((_, i) => `${baseName}-page-${i + 1}.${ext}`) });
      return { blob: new Blob([zip.bytes], { type: "application/zip" }), name: `${baseName}-images.zip`, facts: [`${files.length} images in a ZIP`] };
    }
    const { pageLines, pageText } = await import("../text-extract");
    const lines = [];
    for (let i = 0; i < opened.doc.numPages; i++) {
      const pg = await opened.doc.getPage(i + 1);
      lines.push({ page: i + 1, width: pg.view[2], height: pg.view[3], lines: await pageLines(pg) });
    }
    if (s.format === "txt") {
      const text = lines.map((p) => `--- Page ${p.page} ---\n${pageText(p.lines, "lines")}`).join("\n\n") + "\n";
      return { blob: new Blob([text], { type: "text/plain;charset=utf-8" }), name: `${baseName}.txt`, facts: [] };
    }
    const analysis = await import("../analysis");
    if (s.format === "md") {
      return { blob: new Blob([analysis.toMarkdown(lines, { pageBreaks: false })], { type: "text/markdown;charset=utf-8" }), name: `${baseName}.md`, facts: [] };
    }
    return { blob: new Blob([JSON.stringify(analysis.toJsonExport(lines, lines.length), null, 2)], { type: "application/json" }), name: `${baseName}.json`, facts: [] };
  } finally {
    await opened.close();
  }
}
