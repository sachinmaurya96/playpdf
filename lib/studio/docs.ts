// Open PDF.js documents for rendering Studio sources. Bytes stay in `assets`.
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ToolError } from "../errors";
import { sniffFile, stripExtension } from "../files";
import { currentBudget, MiB } from "../limits";
import { assets, getState, reset, uid } from "./store";
import type { StudioPage, StudioSource, StudioState } from "./types";

const open = new Map<string, { doc: PDFDocumentProxy; close: () => Promise<void> }>();

export function getDoc(id: string): PDFDocumentProxy | undefined {
  return open.get(id)?.doc;
}

export async function closeAll(except?: string) {
  for (const [id, d] of open) {
    if (id === except) continue;
    await d.close().catch(() => {});
    open.delete(id);
  }
}

/** Reads a PDF (decrypting first if a password is given) and returns its pages. */
export async function loadSource(file: File, password?: string): Promise<{ source: StudioSource; pages: StudioPage[] }> {
  if ((await sniffFile(file)) !== "pdf") throw new ToolError("INVALID_FORMAT");
  const budget = currentBudget();
  if (file.size > budget.totalMiB * MiB) throw new ToolError("TOO_LARGE");
  let bytes = new Uint8Array(await file.arrayBuffer());
  if (password) {
    const { runQpdfJob } = await import("../jobs");
    const out = await runQpdfJob("decrypt", bytes.slice().buffer, { password });
    bytes = new Uint8Array(out.bytes);
  }
  const { openPdf } = await import("../pdfjs");
  const opened = await openPdf(bytes);
  const id = uid("d");
  open.set(id, opened);
  assets.set(id, { bytes, mime: "application/pdf" });
  const total = getState().pages.length + opened.doc.numPages;
  if (total > budget.pages) {
    await opened.close();
    open.delete(id);
    assets.delete(id);
    throw new ToolError("TOO_LARGE", `That would make ${total} pages; the limit on this device is ${budget.pages}.`);
  }
  const pages: StudioPage[] = [];
  for (let i = 0; i < opened.doc.numPages; i++) {
    const p = await opened.doc.getPage(i + 1);
    const [x0, y0, x1, y1] = p.view;
    pages.push({ id: uid("p"), docId: id, srcIndex: i, rotation: 0, baseRotation: p.rotate, width: x1 - x0, height: y1 - y0 });
  }
  return { source: { id, name: stripExtension(file.name) || "document", pageCount: pages.length }, pages };
}

export async function openDocument(file: File, password?: string) {
  const { source, pages } = await loadSource(file, password);
  await closeAll(source.id);
  const next: StudioState = { name: source.name, sources: [source], pages, objects: [], selection: [], selectedPages: [], dirty: false };
  reset(next, [source.id]);
}

/** Opens restored sources again; their bytes are already back in `assets`. */
export async function reopenSources(sources: StudioSource[]) {
  const { openPdf } = await import("../pdfjs");
  for (const src of sources) {
    const a = assets.get(src.id);
    if (!a) throw new ToolError("ENGINE_INIT");
    open.set(src.id, await openPdf(a.bytes));
  }
}

export function blankPage(width = 595.28, height = 841.89): StudioPage {
  return { id: uid("p"), docId: null, srcIndex: 0, rotation: 0, baseRotation: 0, width, height };
}

export async function newDocument() {
  await closeAll();
  reset({ name: "Untitled document", sources: [], pages: [blankPage()], objects: [], selection: [], selectedPages: [], dirty: false });
}

/** Stores image bytes as an asset; JPG/PNG kept, others converted to PNG. */
export async function addImageAsset(file: Blob): Promise<{ id: string; width: number; height: number; url: string }> {
  const kind = await sniffFile(file);
  let blob: Blob = file;
  const bmp = await createImageBitmap(file);
  const { width, height } = bmp;
  if (width * height > currentBudget().maxPagePixels) {
    bmp.close();
    throw new ToolError("TOO_LARGE");
  }
  if (kind !== "jpeg" && kind !== "png") {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    blob = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new ToolError("OOM"))), "image/png"));
  }
  bmp.close();
  const id = uid("a");
  const url = URL.createObjectURL(blob);
  assets.set(id, { bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type, url });
  return { id, width, height, url };
}
