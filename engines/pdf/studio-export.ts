// Composes a Studio session into a new PDF: pages from any number of sources
// (or blank, or pre-rasterised for redaction) plus objects drawn in each
// page's visual space. Shared by Studio's export and covered by unit tests.
import {
  BlendMode, PDFArray, PDFDict, PDFHexString, PDFName, PDFString, StandardFonts, degrees, rgb, type PDFDocument, type PDFFont, type PDFImage, type PDFPage,
} from "pdf-lib";
// fontkit's Indic shaper (Hindi conjuncts and vowel signs) was compiled with Babel's
// generator helper and expects this global.
import "regenerator-runtime/runtime";
import fontkit from "@pdf-lib/fontkit";
import { ToolError } from "@/lib/errors";
import { UnsupportedText, encodable, fontRuns, type FontRun } from "@/lib/studio/fonts";
import { SYMBOL_FONTS } from "@/lib/studio/symbol-fonts.generated";
import { justifyGap, wrapLines, type WrappedLine } from "@/lib/studio/wrap";
import type { FontFamily, StudioObject, TextObject } from "@/lib/studio/types";
import { originalTextAppearance } from "@/lib/studio/text-appearance";
import { createPdf, loadPdf, normalizeRotation, savePdf, visualFrame, visualToPdf, type Progress, type VisualFrame } from "./core";

export interface ExportPage {
  docId: string | null;
  srcIndex: number;
  /** Extra clockwise rotation. */
  rotation: number;
  /** Size for blank pages (unrotated points). */
  width: number;
  height: number;
  /** Input index of a JPEG replacing this page entirely (redaction). */
  raster?: number;
  /** Visual size, used for raster pages. */
  visualWidth?: number;
  visualHeight?: number;
  /** PNG input holding the text-free artwork of a reconstructed page. */
  background?: number;
}

export interface ExportOptions {
  sources: Record<string, number>;
  assets: Record<string, number>;
  /** Files embedded as PDF attachments (e.g. videos): input index, name, MIME type. */
  attachments?: { input: number; name: string; mime: string }[];
  pages: ExportPage[];
  /** Embedded font files by file name (see lib/studio/fonts) to input index. */
  fonts?: Record<string, number>;
  /**
   * Objects with `pageIndex` into `pages`. `wrap` holds the line breaks of an edited PDF
   * paragraph as the page view laid it out, so the file breaks lines in the same places.
   * `picture` is the input index of a PNG of a text box's text, for text with characters
   * no Studio font has (emoji, scripts without a font yet): drawn with invisible words over it.
   */
  objects: (StudioObject & { pageIndex: number; wrap?: WrappedLine[]; picture?: number })[];
}

function hex(c: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  const n = m ? parseInt(m[1], 16) : 0;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

const FONT_MAP: Partial<Record<FontFamily, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]>> = {
  Helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  Times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  Courier: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

class Placer {
  constructor(
    private frame: VisualFrame,
    private o: StudioObject,
  ) {}
  /** Local point (from the object's top-left, y down) to PDF user space. */
  pt(lx: number, ly: number) {
    const { o, frame } = this;
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const a = (o.rotation * Math.PI) / 180;
    const dx = lx - o.w / 2;
    const dy = ly - o.h / 2;
    const vx = cx + dx * Math.cos(a) - dy * Math.sin(a);
    const vy = cy + dx * Math.sin(a) + dy * Math.cos(a);
    return visualToPdf(frame, vx, frame.height - vy);
  }
  /** PDF rotation (counter-clockwise) for content drawn upright in the object's frame. */
  get angle() {
    return degrees(this.frame.rotation - this.o.rotation);
  }
}

/** `original`: the PDF's own glyphs are drawn as a picture, and these words go invisibly where its lines were. */
async function drawText(doc: PDFDocument, page: PDFPage, frame: VisualFrame, o: TextObject & { wrap?: WrappedLine[] }, fonts: Map<string, PDFFont>, inputs: Uint8Array[], files: Record<string, number>, original = false) {
  const split = (t: string): FontRun[] => {
    try {
      return fontRuns(o.font, o.bold, o.italic, t);
    } catch (e) {
      if (e instanceof UnsupportedText) {
        throw new ToolError("UNSUPPORTED", `A text box uses “${e.char}”, which no Studio font has yet. Studio can export Latin (with accents), Hindi and other Devanagari, Cyrillic and Greek text.`);
      }
      throw e;
    }
  };
  const keyOf = (r: FontRun) => r.file ?? (FONT_MAP[r.standard!] ?? FONT_MAP.Helvetica!)[(o.bold ? 1 : 0) + (o.italic ? 2 : 0)];
  const embed = async (file: string | null, key: string) => {
    let font = fonts.get(key);
    if (!font) {
      if (file) {
        if (files[file] === undefined) throw new ToolError("ENGINE_INIT", `The font file ${file} wasn't provided.`);
        doc.registerFontkit(fontkit);
        font = await doc.embedFont(inputs[files[file]], { subset: true });
      } else font = await doc.embedFont(key as StandardFonts);
      fonts.set(key, font);
    }
    return font;
  };
  // Embed every font the text needs (each script can come from a different file). A sign the
  // chosen font's file lacks comes from a symbol font that has it; invisible text skips it.
  const alt = new Map<string, PDFFont | null>();
  for (const r of split(o.text.replace(/[\r\n\t]/g, " "))) {
    const font = await embed(r.file, keyOf(r));
    if (!r.file) continue;
    const set = new Set(font.getCharacterSet());
    for (const ch of r.text) {
      const cp = ch.codePointAt(0)!;
      if (/\s/.test(ch) || set.has(cp) || alt.has(ch)) continue;
      const sign = SYMBOL_FONTS.find((f) => files[f.file] !== undefined && f.ranges.some(([a, b]) => cp >= a && cp <= b));
      if (sign) alt.set(ch, await embed(sign.file, sign.file));
      else if (o.opacity === 0) alt.set(ch, null);
      else throw new ToolError("UNSUPPORTED", `A text box uses “${ch}”, which the chosen font can't draw. Try another font.`);
    }
  }
  const pieces = (t: string) => split(t).flatMap((r) => {
    const font = fonts.get(keyOf(r))!;
    if (!alt.size) return [{ text: r.text, font }];
    const out: { text: string; font: PDFFont }[] = [];
    for (const c of r.text) {
      const f = alt.has(c) ? alt.get(c) ?? font : font;
      const ch = alt.get(c) === null ? " " : c;
      const last = out[out.length - 1];
      if (last && last.font === f) last.text += ch;
      else out.push({ text: ch, font: f });
    }
    return out;
  });
  const width = (t: string, ls = 0) => pieces(t).reduce((w, r) => w + r.font.widthOfTextAtSize(r.text, o.size), 0) + Math.max(0, [...t].length - 1) * ls;
  const first = pieces(o.text.trim() || " ")[0]?.font ?? fonts.values().next().value!;
  const font = first;
  const p = new Placer(frame, o);
  if (o.background) {
    const bl = p.pt(0, o.h);
    page.drawRectangle({ x: bl.x, y: bl.y, width: o.w, height: o.h, color: hex(o.background), opacity: o.opacity, rotate: p.angle });
  }
  const pad = 2;
  const lineH = o.size * o.lineHeight;
  const ascent = font.heightAtSize(o.size, { descender: false });
  const ls = o.letterSpacing ?? 0;
  const draw = (t: string, x: number, y: number) => {
    for (const r of pieces(t)) {
      if (ls) {
        // Letter spacing: place each character individually along the line.
        for (const ch of r.text) {
          const at = p.pt(x, y);
          page.drawText(ch, { x: at.x, y: at.y, size: o.size, font: r.font, color: hex(o.color), opacity: o.opacity, rotate: p.angle });
          x += r.font.widthOfTextAtSize(ch, o.size) + ls;
        }
      } else {
        // One run per font: Hindi text is shaped as a whole word, not letter by letter.
        const at = p.pt(x, y);
        page.drawText(r.text, { x: at.x, y: at.y, size: o.size, font: r.font, color: hex(o.color), opacity: o.opacity, rotate: p.angle });
        x += r.font.widthOfTextAtSize(r.text, o.size);
      }
    }
    return x;
  };
  if (original && o.appearance?.lines) {
    // An untouched paragraph: each original line's words where that line was.
    for (const l of o.appearance.lines) draw(encodable(l.text), l.x, l.baseline);
    if (o.link) addLink(doc, page, frame, o);
    return;
  }
  // Text from an uploaded PDF keeps its original baselines. A single line never wraps (it
  // grows instead); a paragraph re-wraps at its width, with its first-line indent.
  const fromPdf = o.appearance?.baseline !== undefined;
  const para = !!o.appearance?.lines;
  const indent = para ? Math.max(0, o.appearance!.lines![0].x - pad) : 0;
  const room = Math.max(1, o.w - pad * 2 - (fromPdf ? 0 : ls * 4));
  const lines: WrappedLine[] = fromPdf && !para
    ? o.text.split("\n").map((text) => ({ text, start: 0, end: true }))
    : (o.wrap ?? wrapLines(o.text, (t) => width(t, ls), room, indent));
  lines.forEach((line, i) => {
    const tw = width(line.text, ls);
    const first = i === 0 && (o.align === "left" || o.align === "justify") ? indent : 0;
    const gap = o.align === "justify" ? justifyGap(line, tw, room - first) : 0;
    const lx = o.align === "center" ? (o.w - tw) / 2 : o.align === "right" ? o.w - pad - tw : pad + first;
    const ly = fromPdf ? o.appearance!.baseline! + i * lineH : pad + i * lineH + ascent + (lineH - o.size) / 2;
    if (gap) {
      // Justified: the extra room goes into the spaces, as on screen.
      let x = lx;
      for (const part of line.text.split(/( +)/)) {
        if (part.startsWith(" ")) x += width(part, ls) + ls + gap * part.length;
        else if (part) x = draw(part, x, ly);
      }
    } else draw(line.text, lx, ly);
    if (o.underline && line.text) {
      const a = p.pt(lx, ly + o.size * 0.12);
      const b = p.pt(lx + (gap ? room - first : tw), ly + o.size * 0.12);
      page.drawLine({ start: a, end: b, thickness: Math.max(0.5, o.size / 16), color: hex(o.color), opacity: o.opacity });
    }
  });
  if (o.link) addLink(doc, page, frame, o);
}

function rectFor(frame: VisualFrame, o: StudioObject): number[] {
  const p = new Placer(frame, o);
  const pts = [p.pt(0, 0), p.pt(o.w, 0), p.pt(0, o.h), p.pt(o.w, o.h)];
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function annots(doc: PDFDocument, page: PDFPage): PDFArray {
  const existing = page.node.lookup(PDFName.of("Annots"));
  if (existing instanceof PDFArray) return existing;
  const arr = doc.context.obj([]);
  page.node.set(PDFName.of("Annots"), arr);
  return arr;
}

const SAFE_URL = /^(https?:\/\/|mailto:)[^\s"<>]+$/i;

function addLink(doc: PDFDocument, page: PDFPage, frame: VisualFrame, o: TextObject) {
  if (!o.link || !SAFE_URL.test(o.link)) throw new ToolError("VALIDATION_FAILED", "Links must start with https://, http:// or mailto:.");
  const dict = doc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: rectFor(frame, o),
    Border: [0, 0, 0],
    F: 4,
    A: { S: "URI", URI: PDFString.of(o.link) },
  });
  annots(doc, page).push(doc.context.register(dict));
}

function addNote(doc: PDFDocument, page: PDFPage, frame: VisualFrame, o: Extract<StudioObject, { type: "note" }>) {
  const c = hex(o.color);
  const dict = doc.context.obj({
    Type: "Annot",
    Subtype: "Text",
    Name: "Comment",
    Rect: rectFor(frame, o),
    Contents: PDFHexString.fromText(o.text),
    C: [c.red, c.green, c.blue],
    F: 4,
    Open: false,
  });
  annots(doc, page).push(doc.context.register(dict as PDFDict));
}

export async function exportStudio(inputs: Uint8Array[], opts: ExportOptions, onProgress?: Progress): Promise<Uint8Array> {
  if (opts.pages.length === 0) throw new ToolError("VALIDATION_FAILED", "The document has no pages.");
  const out = await createPdf();
  const sources = new Map<string, PDFDocument>();
  for (const [docId, idx] of Object.entries(opts.sources)) {
    if (opts.pages.some((p) => p.docId === docId && p.raster === undefined)) sources.set(docId, await loadPdf(inputs[idx]));
  }
  const fonts = new Map<string, PDFFont>();
  const images = new Map<string, Awaited<ReturnType<PDFDocument["embedPng"]>>>();

  const pages: PDFPage[] = [];
  for (let i = 0; i < opts.pages.length; i++) {
    onProgress?.(i, opts.pages.length, `Building page ${i + 1} of ${opts.pages.length}`);
    const ep = opts.pages[i];
    let page: PDFPage;
    if (ep.raster !== undefined) {
      const img = await out.embedJpg(inputs[ep.raster]);
      page = out.addPage([ep.visualWidth!, ep.visualHeight!]);
      page.drawImage(img, { x: 0, y: 0, width: ep.visualWidth!, height: ep.visualHeight! });
    } else if (ep.docId === null) {
      page = out.addPage([ep.width, ep.height]);
      if (ep.background !== undefined) {
        const image = await out.embedPng(inputs[ep.background]);
        page.drawImage(image, { x: 0, y: 0, width: ep.width, height: ep.height });
      }
      if (ep.rotation) page.setRotation(degrees(normalizeRotation(ep.rotation)));
    } else {
      const src = sources.get(ep.docId);
      if (!src || ep.srcIndex < 0 || ep.srcIndex >= src.getPageCount()) throw new ToolError("PAGE_RANGE");
      [page] = await out.copyPages(src, [ep.srcIndex]);
      out.addPage(page);
      if (ep.rotation) page.setRotation(degrees(normalizeRotation(page.getRotation().angle + ep.rotation)));
    }
    pages.push(page);
  }

  for (const o of opts.objects) {
    const page = pages[o.pageIndex];
    if (!page) throw new ToolError("VALIDATION_FAILED");
    if (o.type === "redact") continue; // burned into the page raster before export
    const frame = visualFrame(page);
    const p = new Placer(frame, o);
    switch (o.type) {
      case "text": {
        // The PDF's own glyphs for untouched text, or a picture of text that has characters no
        // font here can draw (made on the page view, in the browser's fonts).
        const appearance = originalTextAppearance(o);
        let img: PDFImage | undefined;
        if (appearance) {
          img = images.get(appearance);
          if (!img) {
            const bytes = inputs[opts.assets[appearance]];
            if (!bytes) throw new ToolError("VALIDATION_FAILED");
            img = await out.embedPng(bytes);
            images.set(appearance, img);
          }
        } else if (o.picture !== undefined) {
          if (!inputs[o.picture]) throw new ToolError("VALIDATION_FAILED");
          img = await out.embedPng(inputs[o.picture]);
        }
        if (img) {
          const bl = p.pt(0, o.h);
          page.drawImage(img, { x: bl.x, y: bl.y, width: o.w, height: o.h, rotate: p.angle, opacity: o.opacity });
        }
        // Retain selectable/searchable words without drawing substitute glyphs.
        await drawText(out, page, frame, img ? { ...o, text: encodable(o.text), opacity: 0 } : o, fonts, inputs, opts.fonts ?? {}, !!appearance);
        break;
      }
      case "image": {
        let img = images.get(o.assetId);
        if (!img) {
          const idx = opts.assets[o.assetId];
          const bytes = inputs[idx];
          if (!bytes) throw new ToolError("VALIDATION_FAILED");
          img = bytes[0] === 0xff && bytes[1] === 0xd8 ? await out.embedJpg(bytes) : await out.embedPng(bytes);
          images.set(o.assetId, img);
        }
        const bl = p.pt(0, o.h);
        page.drawImage(img, { x: bl.x, y: bl.y, width: o.w, height: o.h, rotate: p.angle, opacity: o.opacity });
        break;
      }
      case "rect": {
        const r = Math.max(0, Math.min(o.radius, o.w / 2, o.h / 2));
        const path = r
          ? `M ${r} 0 H ${o.w - r} Q ${o.w} 0 ${o.w} ${r} V ${o.h - r} Q ${o.w} ${o.h} ${o.w - r} ${o.h} H ${r} Q 0 ${o.h} 0 ${o.h - r} V ${r} Q 0 0 ${r} 0 Z`
          : `M 0 0 H ${o.w} V ${o.h} H 0 Z`;
        const tl = p.pt(0, 0);
        page.drawSvgPath(path, {
          x: tl.x,
          y: tl.y,
          rotate: p.angle,
          color: o.fill ? hex(o.fill) : undefined,
          borderColor: o.stroke ? hex(o.stroke) : undefined,
          borderWidth: o.stroke ? o.strokeWidth : 0,
          opacity: o.opacity,
          borderOpacity: o.opacity,
          borderDashArray: o.dashed ? [o.strokeWidth * 3, o.strokeWidth * 2] : undefined,
        });
        break;
      }
      case "polygon": {
        const pts = o.points ?? [];
        if (pts.length < 3) break;
        const d = pts.map(([x, y], i) => `${i ? "L" : "M"} ${(x * o.w).toFixed(2)} ${(y * o.h).toFixed(2)}`).join(" ") + " Z";
        const tl = p.pt(0, 0);
        page.drawSvgPath(d, {
          x: tl.x,
          y: tl.y,
          rotate: p.angle,
          color: o.fill ? hex(o.fill) : undefined,
          borderColor: o.stroke ? hex(o.stroke) : undefined,
          borderWidth: o.stroke ? o.strokeWidth : 0,
          opacity: o.opacity,
          borderOpacity: o.opacity,
          borderDashArray: o.dashed ? [o.strokeWidth * 3, o.strokeWidth * 2] : undefined,
        });
        break;
      }
      case "video": {
        let img = images.get(o.assetId);
        if (!img) {
          img = await out.embedJpg(inputs[opts.assets[o.assetId]]);
          images.set(o.assetId, img);
        }
        const bl = p.pt(0, o.h);
        page.drawImage(img, { x: bl.x, y: bl.y, width: o.w, height: o.h, rotate: p.angle, opacity: o.opacity });
        // Play badge so readers know a video is attached.
        const r = Math.min(o.w, o.h) * 0.14;
        const c = p.pt(o.w / 2, o.h / 2);
        page.drawCircle({ x: c.x, y: c.y, size: r, color: rgb(0, 0, 0), opacity: 0.55 * o.opacity });
        const tri = `M ${o.w / 2 - r * 0.35} ${o.h / 2 - r * 0.5} L ${o.w / 2 + r * 0.55} ${o.h / 2} L ${o.w / 2 - r * 0.35} ${o.h / 2 + r * 0.5} Z`;
        const tl = p.pt(0, 0);
        page.drawSvgPath(tri, { x: tl.x, y: tl.y, rotate: p.angle, color: rgb(1, 1, 1), opacity: o.opacity });
        break;
      }
      case "ellipse": {
        const c = p.pt(o.w / 2, o.h / 2);
        page.drawEllipse({
          x: c.x,
          y: c.y,
          xScale: o.w / 2,
          yScale: o.h / 2,
          rotate: p.angle,
          color: o.fill ? hex(o.fill) : undefined,
          borderColor: o.stroke ? hex(o.stroke) : undefined,
          borderWidth: o.stroke ? o.strokeWidth : 0,
          opacity: o.opacity,
          borderOpacity: o.opacity,
        });
        break;
      }
      case "line":
      case "arrow": {
        const [ax, ay, bx, by] = o.flip ? [0, o.h, o.w, 0] : [0, 0, o.w, o.h];
        const start = p.pt(ax, ay);
        const end = p.pt(bx, by);
        const style = { thickness: o.strokeWidth, color: hex(o.stroke), opacity: o.opacity };
        page.drawLine({ start, end, ...style });
        if (o.type === "arrow") {
          const ang = Math.atan2(by - ay, bx - ax);
          const len = Math.max(8, o.strokeWidth * 4);
          for (const d of [Math.PI * 0.85, -Math.PI * 0.85]) {
            page.drawLine({ start: end, end: p.pt(bx + Math.cos(ang + d) * len, by + Math.sin(ang + d) * len), ...style });
          }
        }
        break;
      }
      case "ink": {
        if (o.points.length < 2) break;
        const d = o.points.map(([x, y], i) => `${i ? "L" : "M"} ${(x * o.w).toFixed(2)} ${(y * o.h).toFixed(2)}`).join(" ");
        const tl = p.pt(0, 0);
        page.drawSvgPath(d, { x: tl.x, y: tl.y, rotate: p.angle, borderColor: hex(o.stroke), borderWidth: o.strokeWidth, opacity: o.opacity, borderOpacity: o.opacity });
        break;
      }
      case "highlight": {
        const bl = p.pt(0, o.h);
        page.drawRectangle({ x: bl.x, y: bl.y, width: o.w, height: o.h, rotate: p.angle, color: hex(o.color), opacity: 0.4 * o.opacity, blendMode: BlendMode.Multiply });
        break;
      }
      case "underline":
      case "strike": {
        const y = o.type === "underline" ? o.h : o.h / 2;
        page.drawLine({ start: p.pt(0, y), end: p.pt(o.w, y), thickness: Math.max(1, o.h * 0.08), color: hex(o.color), opacity: o.opacity });
        break;
      }
      case "note":
        addNote(out, page, frame, o);
        break;
    }
  }
  for (const a of opts.attachments ?? []) {
    await out.attach(inputs[a.input], a.name, { mimeType: a.mime, description: "Video added in PlayPDF Studio" });
  }
  onProgress?.(opts.pages.length, opts.pages.length, "Saving");
  return savePdf(out);
}
