// Embedded image extraction. JPEG streams are exported byte-for-byte; 8-bit
// RGB/greyscale raw images are decoded and encoded as PNG. Other encodings are
// counted and reported, not converted.
import { PDFArray, PDFName, PDFNumber, PDFRawStream, PDFRef, decodePDFRawStream, type PDFContext } from "pdf-lib";
import { zlibSync } from "fflate";
import { loadPdf, type Progress } from "./core";

export interface ExtractedImage {
  name: string;
  bytes: Uint8Array;
  mime: "image/jpeg" | "image/png";
  width: number;
  height: number;
}

export interface ExtractReport {
  images: ExtractedImage[];
  skippedUnsupported: number;
  skippedSmall: number;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Minimal PNG encoder for 8-bit greyscale (channels=1) or RGB (channels=3). */
export function encodePng(pixels: Uint8Array, width: number, height: number, channels: 1 | 3): Uint8Array {
  const rowLen = width * channels;
  const raw = new Uint8Array((rowLen + 1) * height);
  for (let y = 0; y < height; y++) raw.set(pixels.subarray(y * rowLen, (y + 1) * rowLen), y * (rowLen + 1) + 1);
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = channels === 3 ? 2 : 0;
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlibSync(raw, { level: 6 })), chunk("IEND", new Uint8Array())];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const png = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    png.set(p, o);
    o += p.length;
  }
  return png;
}

function num(ctx: PDFContext, v: unknown): number | undefined {
  const x = v instanceof PDFRef ? ctx.lookup(v) : v;
  return x instanceof PDFNumber ? x.asNumber() : undefined;
}

function channelsOf(ctx: PDFContext, cs: unknown): 1 | 3 | null {
  const v = cs instanceof PDFRef ? ctx.lookup(cs) : cs;
  if (v instanceof PDFName) return v === PDFName.of("DeviceRGB") ? 3 : v === PDFName.of("DeviceGray") ? 1 : null;
  if (v instanceof PDFArray && v.size() >= 2 && v.get(0) === PDFName.of("ICCBased")) {
    const stream = ctx.lookup(v.get(1));
    const n = stream instanceof PDFRawStream ? num(ctx, stream.dict.get(PDFName.of("N"))) : undefined;
    return n === 3 ? 3 : n === 1 ? 1 : null;
  }
  return null;
}

function filters(ctx: PDFContext, f: unknown): string[] {
  const v = f instanceof PDFRef ? ctx.lookup(f) : f;
  if (!v) return [];
  if (v instanceof PDFName) return [v.decodeText()];
  if (v instanceof PDFArray) return v.asArray().map((x) => (x instanceof PDFName ? x.decodeText() : "?"));
  return ["?"];
}

export async function extractImages(bytes: Uint8Array | ArrayBuffer, minSide = 16, onProgress?: Progress): Promise<ExtractReport> {
  const doc = await loadPdf(bytes);
  const ctx = doc.context;
  const streams = ctx.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(PDFName.of("Subtype")) === PDFName.of("Image")) as [PDFRef, PDFRawStream][];
  const report: ExtractReport = { images: [], skippedUnsupported: 0, skippedSmall: 0 };
  // Soft masks are images too, but not useful on their own.
  const masks = new Set<string>();
  for (const [, s] of streams) {
    const m = s.dict.get(PDFName.of("SMask"));
    if (m instanceof PDFRef) masks.add(m.toString());
  }
  let i = 0;
  for (const [ref, s] of streams) {
    onProgress?.(i++, streams.length, "Reading images");
    if (masks.has(ref.toString()) || s.dict.get(PDFName.of("ImageMask"))?.toString() === "true") continue;
    const w = num(ctx, s.dict.get(PDFName.of("Width"))) ?? 0;
    const h = num(ctx, s.dict.get(PDFName.of("Height"))) ?? 0;
    if (w < minSide || h < minSide) {
      report.skippedSmall++;
      continue;
    }
    const f = filters(ctx, s.dict.get(PDFName.of("Filter")));
    const n = report.images.length + 1;
    if (f.length === 1 && f[0] === "DCTDecode") {
      const cs = channelsOf(ctx, s.dict.get(PDFName.of("ColorSpace")));
      if (cs === null) {
        report.skippedUnsupported++; // e.g. CMYK JPEGs would export with wrong colours
        continue;
      }
      report.images.push({ name: `image-${n}.jpg`, bytes: s.contents, mime: "image/jpeg", width: w, height: h });
      continue;
    }
    const bpc = num(ctx, s.dict.get(PDFName.of("BitsPerComponent")));
    const ch = channelsOf(ctx, s.dict.get(PDFName.of("ColorSpace")));
    if (bpc !== 8 || ch === null || !f.every((x) => x === "FlateDecode")) {
      report.skippedUnsupported++;
      continue;
    }
    try {
      const data = decodePDFRawStream(s).decode();
      if (data.length < w * h * ch) {
        report.skippedUnsupported++;
        continue;
      }
      report.images.push({ name: `image-${n}.png`, bytes: encodePng(data, w, h, ch), mime: "image/png", width: w, height: h });
    } catch {
      report.skippedUnsupported++;
    }
  }
  return report;
}
