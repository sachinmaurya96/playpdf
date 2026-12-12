// Reading and removing document metadata with pdf-lib. Removal deletes the
// metadata objects themselves, not just the references to them, because
// pdf-lib writes every object in the file on save.
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFRawStream, PDFRef, PDFStream, PDFString, decodePDFRawStream, type PDFContext } from "pdf-lib";
import { loadPdf, pruneUnreachable, savePdf } from "./core";

const INFO_KEYS = ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate", "Trapped"];

export interface MetadataReport {
  info: { key: string; value: string }[];
  /** Number of XMP metadata streams anywhere in the file. */
  xmpStreams: number;
  /** Embedded files in the document's attachment list. */
  attachments: number;
  /** Application-private data dictionaries (/PieceInfo). */
  pieceInfo: number;
}

function text(v: unknown): string {
  if (v instanceof PDFString || v instanceof PDFHexString) return v.decodeText();
  if (v instanceof PDFName) return v.decodeText();
  return v ? String(v) : "";
}

function dictOf(obj: unknown): PDFDict | null {
  if (obj instanceof PDFDict) return obj;
  if (obj instanceof PDFStream) return obj.dict;
  return null;
}

export async function readMetadata(bytes: Uint8Array | ArrayBuffer): Promise<MetadataReport> {
  const doc = await loadPdf(bytes);
  const ctx = doc.context;
  const info: MetadataReport["info"] = [];
  const infoDict = ctx.lookup(ctx.trailerInfo.Info);
  if (infoDict instanceof PDFDict) {
    for (const [k, v] of infoDict.entries()) {
      const value = text(ctx.lookup(v as PDFRef) ?? v).slice(0, 300);
      if (value) info.push({ key: k.decodeText(), value });
    }
  }
  info.sort((a, b) => (INFO_KEYS.indexOf(a.key) + 99) % 99 - ((INFO_KEYS.indexOf(b.key) + 99) % 99));
  let xmp = 0;
  let piece = 0;
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    const d = dictOf(obj);
    if (!d) continue;
    if (d.has(PDFName.of("Metadata"))) xmp++;
    if (d.has(PDFName.of("PieceInfo"))) piece++;
  }
  return { info, xmpStreams: xmp, attachments: countAttachments(doc.catalog, ctx), pieceInfo: piece };
}

function embeddedFilesTree(catalog: PDFDict, ctx: PDFContext): PDFDict | null {
  const names = ctx.lookup(catalog.get(PDFName.of("Names")));
  if (!(names instanceof PDFDict)) return null;
  const ef = ctx.lookup(names.get(PDFName.of("EmbeddedFiles")));
  return ef instanceof PDFDict ? ef : null;
}

function countAttachments(catalog: PDFDict, ctx: PDFContext): number {
  const tree = embeddedFilesTree(catalog, ctx);
  if (!tree) return 0;
  let n = 0;
  const walk = (node: PDFDict, depth: number) => {
    if (depth > 32) return;
    const arr = ctx.lookup(node.get(PDFName.of("Names")));
    if (arr instanceof PDFArray) n += Math.floor(arr.size() / 2);
    const kids = ctx.lookup(node.get(PDFName.of("Kids")));
    if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) {
      const k = ctx.lookup(kids.get(i));
      if (k instanceof PDFDict) walk(k, depth + 1);
    }
  };
  walk(tree, 0);
  return n;
}

export interface RemoveOptions {
  /** Also remove the document's attachment list (embedded files). */
  attachments: boolean;
}

export interface RemoveResult {
  bytes: Uint8Array;
  removed: { infoFields: number; xmpStreams: number; pieceInfo: number; attachments: number };
}

export async function removeMetadata(bytes: Uint8Array | ArrayBuffer, opts: RemoveOptions): Promise<RemoveResult> {
  const doc = await loadPdf(bytes);
  const ctx = doc.context;
  const removed = { infoFields: 0, xmpStreams: 0, pieceInfo: 0, attachments: 0 };

  const infoRef = ctx.trailerInfo.Info;
  const infoDict = ctx.lookup(infoRef);
  if (infoDict instanceof PDFDict) {
    removed.infoFields = infoDict.keys().length;
    for (const k of infoDict.keys()) infoDict.delete(k);
  }

  const toDelete = new Set<string>();
  const refs: PDFRef[] = [];
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    const d = dictOf(obj);
    if (!d) continue;
    for (const key of ["Metadata", "PieceInfo"] as const) {
      const v = d.get(PDFName.of(key));
      if (!v) continue;
      if (key === "Metadata") removed.xmpStreams++;
      else removed.pieceInfo++;
      if (v instanceof PDFRef && !toDelete.has(v.toString())) {
        toDelete.add(v.toString());
        refs.push(v);
      }
      d.delete(PDFName.of(key));
    }
  }
  for (const r of refs) ctx.delete(r);

  if (opts.attachments) {
    removed.attachments = countAttachments(doc.catalog, ctx);
    const names = ctx.lookup(doc.catalog.get(PDFName.of("Names")));
    if (names instanceof PDFDict) names.delete(PDFName.of("EmbeddedFiles"));
    doc.catalog.delete(PDFName.of("AF"));
  }

  pruneUnreachable(doc);
  return { bytes: await savePdf(doc), removed };
}

/** Test helper: every string and decoded stream in the file, for leak checks. */
export async function allObjectText(bytes: Uint8Array): Promise<string> {
  const doc = await loadPdf(bytes);
  const parts: string[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream) {
      try {
        parts.push(new TextDecoder("latin1").decode(decodePDFRawStream(obj).decode()));
      } catch {
        parts.push(new TextDecoder("latin1").decode(obj.contents));
      }
      parts.push(obj.dict.toString());
    } else {
      parts.push(obj.toString());
    }
  }
  return parts.join("\n");
}
