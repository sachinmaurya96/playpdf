// Reconstructs a source page as editable text over text-free raster artwork.
// No original PDF objects or hidden original text are copied to the new page.
import type { PDFPageProxy, TextItem, TextStyle } from "pdfjs-dist/types/src/display/api";
import { getDoc } from "./docs";
import { assets, commit, getState, uid } from "./store";
import type { FontFamily, StudioPage, TextObject } from "./types";
import { ToolError } from "../errors";
import { currentBudget, MiB } from "../limits";
import { canvasToBlob, loadPdfjs } from "../pdfjs";
import { textAppearanceKey } from "./text-appearance";

const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw new ToolError("CANCELLED"); };

function fontFamily(name: string): FontFamily {
  if (/courier|mono|code/i.test(name)) return "Courier";
  if (/times|serif|garamond/i.test(name) && !/sans/i.test(name)) return "Times";
  if (/inter/i.test(name)) return "Inter";
  if (/roboto/i.test(name)) return "Roboto";
  return "Helvetica";
}

/** Map the baseline through the page viewport, including source crop and rotation. */
export function reconstructText(item: TextItem, style: TextStyle, viewport: ReturnType<PDFPageProxy["getViewport"]>, pageId: string, name: string, color: string): TextObject {
  const a = viewport.transform, b = item.transform;
  const dx = a[0] * b[0] + a[2] * b[1], dy = a[1] * b[0] + a[3] * b[1];
  const [bx, by] = viewport.convertToViewportPoint(b[4], b[5]);
  const size = Math.max(1, Math.hypot(b[2], b[3]));
  const angle = Math.atan2(dy, dx);
  // Some PDF.js fallback fonts report NaN metrics rather than leaving them out.
  const descentRatio = Number.isFinite(style.descent) ? style.descent : -0.2;
  const ascent = size * (Number.isFinite(style.ascent) ? style.ascent : 1 + descentRatio);
  const descent = size * Math.abs(descentRatio);
  const w = Math.max(20, Math.abs(item.width) + 8), h = Math.max(size, ascent + descent) + 4;
  const lx = 2 - w / 2, ly = 2 + ascent - h / 2;
  return {
    id: uid("t"), pageId, type: "text", text: item.str, font: fontFamily(name), size,
    bold: /bold|black|heavy|demi/i.test(name), italic: /italic|oblique/i.test(name),
    color, underline: false, align: "left", lineHeight: 1, background: null, opacity: 1,
    x: bx - lx * Math.cos(angle) + ly * Math.sin(angle) - w / 2,
    y: by - lx * Math.sin(angle) - ly * Math.cos(angle) - h / 2,
    w, h, rotation: (angle * 180 / Math.PI + 360) % 360,
  };
}

async function convert(page: StudioPage, signal?: AbortSignal) {
  const source = page.docId && getDoc(page.docId);
  if (!source) throw new ToolError("ENGINE_INIT");
  const pdf = await source.getPage(page.srcIndex + 1);
  const { OPS, AnnotationMode } = await loadPdfjs();
  const [content, operators] = await Promise.all([pdf.getTextContent(), pdf.getOperatorList()]);
  cancelled(signal);
  const annotations = await pdf.getAnnotations();
  if (annotations.some((annotation) => annotation.subtype !== "Link")) throw new ToolError("UNSUPPORTED", "This page contains forms or annotations. Flatten them before converting its text.");
  const items = content.items.filter((item): item is TextItem => "str" in item && !!item.str.trim());
  if (!items.length) return null;
  if (items.length > 10_000) throw new ToolError("TOO_LARGE", "This page has too many text fragments to edit comfortably.");
  if (items.some((item) => item.dir === "ttb")) throw new ToolError("UNSUPPORTED", "Vertical text cannot be converted accurately yet.");
  const textOps = new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]);
  const runs: { start: number; end: number; color: string }[] = [];
  let all = "", color = "#000000", mode = 0, opacity = 1;
  const stack: { color: string; mode: number; opacity: number }[] = [];
  for (let i = 0; i < operators.fnArray.length; i++) {
    const op = operators.fnArray[i], args = operators.argsArray[i];
    if (op === OPS.save) stack.push({ color, mode, opacity });
    else if (op === OPS.restore) { const previous = stack.pop(); if (previous) ({ color, mode, opacity } = previous); }
    else if (op === OPS.setTextRenderingMode) mode = args[0];
    else if (op === OPS.setGState) {
      for (const [key, value] of args[0] as [string, unknown][]) if (key === "ca" && typeof value === "number") opacity = value;
    }
    else if (op === OPS.setFillRGBColor && typeof args[0] === "string") color = args[0];
    else if (textOps.has(op)) {
      // Invisible OCR overlays still have their words in an image. Clipping text
      // changes surrounding artwork. Neither can safely use this conversion.
      if (mode !== 0 || opacity !== 1) throw new ToolError("UNSUPPORTED", "This page uses invisible, transparent, outlined or clipping text. Its text cannot be converted safely yet.");
      const glyphs = args.flat().filter((glyph: unknown): glyph is { unicode: string } => !!glyph && typeof glyph === "object" && "unicode" in glyph);
      const value = glyphs.map((glyph: { unicode: string }) => glyph.unicode).join("").replace(/\s/g, "");
      runs.push({ start: all.length, end: all.length + value.length, color });
      all += value;
    }
  }
  const viewport = pdf.getViewport({ scale: 1, rotation: (pdf.rotate + page.rotation) % 360 });
  let cursor = 0;
  const metrics = new Map<string, { baseline: number; width: number }>();
  const text = items.map((item) => {
    let name = content.styles[item.fontName]?.fontFamily ?? "Helvetica";
    try { name = (pdf.commonObjs.get(item.fontName) as { name?: string })?.name ?? name; } catch { /* Font-family fallback. */ }
    const at = all.indexOf(item.str.replace(/\s/g, ""), cursor);
    const run = at >= 0 ? runs.find((r) => at >= r.start && at < r.end) : undefined;
    if (at >= 0) cursor = at + item.str.replace(/\s/g, "").length;
    const object = reconstructText(item, content.styles[item.fontName] ?? { fontFamily: name, ascent: 0.8, descent: -0.2, vertical: false }, viewport, page.id, name, run?.color ?? "#000000");
    const [bx, by] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
    const angle = object.rotation * Math.PI / 180;
    metrics.set(object.id, { baseline: -(bx - object.x - object.w / 2) * Math.sin(angle) + (by - object.y - object.h / 2) * Math.cos(angle) + object.h / 2, width: Math.max(1, Math.abs(item.width)) });
    return object;
  }).filter((item) => {
    // Text fully outside a source crop box must not appear around the new page.
    const angle = item.rotation * Math.PI / 180;
    const hw = (Math.abs(Math.cos(angle)) * item.w + Math.abs(Math.sin(angle)) * item.h) / 2;
    const hh = (Math.abs(Math.sin(angle)) * item.w + Math.abs(Math.cos(angle)) * item.h) / 2;
    const cx = item.x + item.w / 2, cy = item.y + item.h / 2;
    return cx + hw > 0 && cy + hh > 0 && cx - hw < viewport.width && cy - hh < viewport.height;
  });
  if (!text.length) return null;
  // Reject unsupported scripts before changing the document, not during export.
  const { filesFor } = await import("./fonts");
  for (const item of text) {
    try { filesFor(item.font, item.bold, item.italic, item.text); }
    catch { throw new ToolError("UNSUPPORTED", "This page contains characters that the available editing fonts cannot reproduce."); }
  }
  let scale = 200 / 72;
  const pixels = viewport.width * viewport.height * scale * scale;
  if (pixels > currentBudget().maxPagePixels) scale *= Math.sqrt(currentBudget().maxPagePixels / pixels);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(viewport.width * scale));
  canvas.height = Math.max(1, Math.ceil(viewport.height * scale));
  cancelled(signal);
  const task = pdf.render({ canvas, viewport: pdf.getViewport({ scale, rotation: viewport.rotation }), background: "#ffffff", annotationMode: AnnotationMode.DISABLE,
    operationsFilter: (index, list) => !textOps.has(list.fnArray[index]),
  });
  const abort = () => task.cancel();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    await task.promise;
    cancelled(signal);
    const blob = await canvasToBlob(canvas, "image/png");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Keep the actual glyph pixels instead of immediately substituting a font.
    // Difference against the text-free artwork leaves background pixels clear,
    // so moving/deleting a line cannot cover or erase the artwork underneath.
    const background = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    const original = pdf.render({ canvas, viewport: pdf.getViewport({ scale, rotation: viewport.rotation }), background: "#ffffff", annotationMode: AnnotationMode.DISABLE });
    const abortOriginal = () => original.cancel();
    signal?.addEventListener("abort", abortOriginal, { once: true });
    try { await original.promise; } finally { signal?.removeEventListener("abort", abortOriginal); }
    cancelled(signal);
    const glyphs = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < glyphs.data.length; i += 4) {
      if (glyphs.data[i] === background.data[i] && glyphs.data[i + 1] === background.data[i + 1] && glyphs.data[i + 2] === background.data[i + 2]) glyphs.data[i + 3] = 0;
    }
    canvas.getContext("2d")!.putImageData(glyphs, 0, 0);
    const appearances: { id: string; bytes: Uint8Array }[] = [];
    const crop = document.createElement("canvas");
    try {
      for (const item of text) {
        cancelled(signal);
        crop.width = Math.max(1, Math.ceil(item.w * scale));
        crop.height = Math.max(1, Math.ceil(item.h * scale));
        const ctx = crop.getContext("2d")!;
        ctx.scale(crop.width / item.w, crop.height / item.h);
        ctx.translate(item.w / 2, item.h / 2);
        ctx.rotate(-item.rotation * Math.PI / 180);
        ctx.translate(-item.x - item.w / 2, -item.y - item.h / 2);
        ctx.drawImage(canvas, 0, 0, viewport.width, viewport.height);
        const id = uid("g");
        appearances.push({ id, bytes: new Uint8Array(await (await canvasToBlob(crop, "image/png")).arrayBuffer()) });
        item.appearance = { assetId: id, key: textAppearanceKey(item), ...metrics.get(item.id) };
      }
    } finally { crop.width = crop.height = 0; }
    cancelled(signal);
    return { page: { ...page, docId: null, srcIndex: 0, baseRotation: 0, rotation: 0, width: viewport.width, height: viewport.height } as StudioPage, text, bytes, appearances };
  } finally {
    signal?.removeEventListener("abort", abort);
    canvas.width = canvas.height = 0;
  }
}

/** Atomically replaces selected source pages; undo restores the untouched PDF. */
export async function makeTextEditable(ids: string[], onStage: (stage: string) => void, signal?: AbortSignal) {
  const before = getState();
  if (before.locked) throw new ToolError("UNSUPPORTED", "Unlock the document before editing its text.");
  const targets = before.pages.filter((p) => ids.includes(p.id) && p.docId);
  if (!targets.length) throw new ToolError("UNSUPPORTED", "This page is already editable.");
  const converted: NonNullable<Awaited<ReturnType<typeof convert>>>[] = [];
  let bytes = 0, fragments = 0;
  for (let i = 0; i < targets.length; i++) {
    cancelled(signal);
    onStage(`Preparing page ${i + 1} of ${targets.length}`);
    const result = await convert(targets[i], signal);
    if (!result) continue;
    bytes += result.bytes.byteLength + result.appearances.reduce((sum, a) => sum + a.bytes.byteLength, 0);
    fragments += result.text.length;
    if (bytes > currentBudget().totalMiB * MiB || fragments > 50_000) throw new ToolError("TOO_LARGE", "Convert fewer pages at a time to stay within this device’s memory limit.");
    converted.push(result);
  }
  cancelled(signal);
  if (!converted.length) throw new ToolError("UNSUPPORTED", "This page has no selectable text. Scanned pages need OCR, which is not available yet.");
  const now = getState();
  if (now.locked || now.pages !== before.pages || now.objects !== before.objects) throw new ToolError("CANCELLED", "The document changed during conversion. Try again.");
  const pages = new Map<string, StudioPage>();
  for (const result of converted) {
    for (const a of result.appearances) assets.set(a.id, { bytes: a.bytes, mime: "image/png", url: URL.createObjectURL(new Blob([a.bytes as BlobPart], { type: "image/png" })) });
    const id = uid("b");
    assets.set(id, { bytes: result.bytes, mime: "image/png", url: URL.createObjectURL(new Blob([result.bytes as BlobPart], { type: "image/png" })) });
    pages.set(result.page.id, { ...result.page, backgroundAssetId: id });
  }
  const text = converted.flatMap((r) => r.text);
  commit((state) => ({ ...state, pages: state.pages.map((p) => pages.get(p.id) ?? p), objects: [...text, ...state.objects], selection: [] }));
  return text.length;
}
