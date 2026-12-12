/// <reference lib="webworker" />
// Page-level PDF processing with pdf-lib. One worker per job: the UI terminates
// it to cancel, which also releases its memory. Never touches the network.
import { toToolError, ToolError } from "@/lib/errors";
import type { JobEvent, JobOutput, JobRequest } from "@/engines/protocol";
import { loadPdf, savePdf, type Progress } from "@/engines/pdf/core";
import { buildFromPlan, mergePdfs, rotatePages, splitPdf, type PagePlanItem } from "@/engines/pdf/organize";
import { addPageNumbers, addWatermark, placeImage, type PageNumberOptions, type PlaceImageOptions, type WatermarkOptions } from "@/engines/pdf/stamp";
import { cropPages, resizePages, type CropMargins, type ResizeOptions } from "@/engines/pdf/geometry";
import { imagesToPdf, jpegOrientation, orientationToRotation, type ImageInput, type ImagesToPdfOptions } from "@/engines/pdf/images";
import { makeZip } from "@/engines/zip";
import { readMetadata, removeMetadata, type RemoveOptions } from "@/engines/pdf/metadata";
import { fillForm, readForm, type FillOptions } from "@/engines/pdf/forms";
import { extractImages } from "@/engines/pdf/images-extract";
import { exportStudio, type ExportOptions } from "@/engines/pdf/studio-export";
import { sniffBytes } from "@/lib/files";

declare const self: DedicatedWorkerGlobalScope;

type Handler = (inputs: ArrayBuffer[], options: never, progress: Progress) => Promise<JobOutput[]>;

const PDF = "application/pdf";

function out(bytes: Uint8Array, mime = PDF, label?: string): JobOutput {
  const buf = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer;
  return { bytes: buf as ArrayBuffer, mime, label };
}

function one(inputs: ArrayBuffer[]): Uint8Array {
  if (inputs.length !== 1) throw new ToolError("VALIDATION_FAILED");
  return new Uint8Array(inputs[0]);
}

const handlers: Record<string, Handler> = {
  async merge(inputs, options: { pages?: (number[] | null)[] }, progress) {
    return [out(await mergePdfs(inputs.map((b, i) => ({ bytes: new Uint8Array(b), pages: options.pages?.[i] ?? undefined })), progress))];
  },
  async plan(inputs, options: { plan: PagePlanItem[]; separate?: boolean }, progress) {
    const bytes = one(inputs);
    if (options.separate) {
      const files = await splitPdf(bytes, options.plan.map((p) => [p.source]), progress);
      return files.map((f, i) => out(f, PDF, `page-${options.plan[i].source + 1}`));
    }
    return [out(await buildFromPlan(bytes, options.plan, progress))];
  },
  async split(inputs, options: { groups: number[][] }, progress) {
    const files = await splitPdf(one(inputs), options.groups, progress);
    return files.map((f, i) => out(f, PDF, `part-${i + 1}`));
  },
  async rotate(inputs, options: { pages: number[]; angle: number }) {
    return [out(await rotatePages(one(inputs), options.pages, options.angle))];
  },
  async "page-numbers"(inputs, options: PageNumberOptions, progress) {
    return [out(await addPageNumbers(one(inputs), options, progress))];
  },
  async watermark(inputs, options: WatermarkOptions, progress) {
    return [out(await addWatermark(one(inputs), options, progress))];
  },
  async crop(inputs, options: { pages: number[]; margins: CropMargins }) {
    return [out(await cropPages(one(inputs), options.pages, options.margins))];
  },
  async resize(inputs, options: ResizeOptions, progress) {
    return [out(await resizePages(one(inputs), options, progress))];
  },
  async images(inputs, options: ImagesToPdfOptions & { pages?: { width: number; height: number }[] }, progress) {
    const prepared: ImageInput[] = [];
    for (let i = 0; i < inputs.length; i++) {
      progress(i, inputs.length, `Preparing image ${i + 1} of ${inputs.length}`);
      const img = await prepareImage(new Uint8Array(inputs[i]), i);
      const page = options.pages?.[i];
      if (page && page.width > 0 && page.height > 0) img.page = { width: page.width, height: page.height };
      prepared.push(img);
    }
    return [out(await imagesToPdf(prepared, options, progress))];
  },
  async "metadata-read"(inputs) {
    const report = await readMetadata(one(inputs));
    return [out(new TextEncoder().encode(JSON.stringify(report)), "application/json")];
  },
  async "metadata-remove"(inputs, options: RemoveOptions) {
    const { bytes, removed } = await removeMetadata(one(inputs), options);
    return [out(bytes), out(new TextEncoder().encode(JSON.stringify(removed)), "application/json", "summary")];
  },
  async "extract-images"(inputs, _options: Record<string, never>, progress) {
    const r = await extractImages(one(inputs), 16, progress);
    const summary = { skippedUnsupported: r.skippedUnsupported, skippedSmall: r.skippedSmall, dims: r.images.map((i) => [i.width, i.height]) };
    return [
      out(new TextEncoder().encode(JSON.stringify(summary)), "application/json", "summary"),
      ...r.images.map((i) => out(i.bytes, i.mime, i.name)),
    ];
  },
  async "studio-export"(inputs, options: ExportOptions, progress) {
    return [out(await exportStudio(inputs.map((b) => new Uint8Array(b)), options, progress))];
  },
  async repair(inputs) {
    // pdf-lib reads objects by scanning the file, so it can rebuild a damaged or
    // missing cross-reference table; saving writes a clean one.
    const doc = await loadPdf(one(inputs));
    if (doc.getPageCount() === 0) throw new ToolError("INVALID_FORMAT", "No pages could be recovered from this file.");
    return [out(await savePdf(doc))];
  },
  async "form-read"(inputs) {
    return [out(new TextEncoder().encode(JSON.stringify(await readForm(one(inputs)))), "application/json")];
  },
  async "form-fill"(inputs, options: FillOptions) {
    return [out(await fillForm(one(inputs), options))];
  },
  async "place-image"(inputs, options: PlaceImageOptions) {
    if (inputs.length !== 2) throw new ToolError("VALIDATION_FAILED");
    return [out(await placeImage(new Uint8Array(inputs[0]), new Uint8Array(inputs[1]), options))];
  },
  async zip(inputs, options: { names: string[] }) {
    if (options.names.length !== inputs.length) throw new ToolError("VALIDATION_FAILED");
    return [out(makeZip(inputs.map((b, i) => ({ name: options.names[i], bytes: new Uint8Array(b) }))), "application/zip")];
  },
};

/** JPEG/PNG pass through untouched where possible; others are re-encoded locally. */
async function prepareImage(bytes: Uint8Array, index: number): Promise<ImageInput> {
  const kind = sniffBytes(bytes.subarray(0, 1032));
  if (kind === "png") return { bytes, kind: "png" };
  if (kind === "jpeg") {
    const rotation = orientationToRotation(jpegOrientation(bytes));
    if (rotation !== null) return { bytes, kind: "jpeg", rotation };
    return { bytes: await reencode(bytes, "image/jpeg", index), kind: "jpeg" };
  }
  if (kind === "webp" || kind === "gif") return { bytes: await reencode(bytes, "image/png", index), kind: "png" };
  throw new ToolError("INVALID_FORMAT", `Image ${index + 1} isn't a JPG, PNG, WebP or GIF.`);
}

async function reencode(bytes: Uint8Array, type: "image/jpeg" | "image/png", index: number): Promise<Uint8Array> {
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") {
    throw new ToolError("UNSUPPORTED", `Image ${index + 1} needs conversion, which this browser can't do in the background.`);
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes as BlobPart]), { imageOrientation: "from-image" });
  } catch {
    throw new ToolError("INVALID_FORMAT", `Image ${index + 1} couldn't be decoded.`);
  }
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ToolError("ENGINE_INIT");
  if (type === "image/jpeg") {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, bitmap.width, bitmap.height);
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type, quality: 0.92 });
  return new Uint8Array(await blob.arrayBuffer());
}

self.onmessage = async (e: MessageEvent<JobRequest>) => {
  const { id, tool, inputs, options } = e.data;
  const post = (ev: JobEvent, transfer: Transferable[] = []) => self.postMessage(ev, transfer);
  const progress: Progress = (completed, total, label) =>
    post({ id, type: "stage", label: label ?? "Processing", completed, total });
  try {
    const handler = handlers[tool];
    if (!handler) throw new ToolError("UNSUPPORTED");
    const outputs = await handler(inputs, options as never, progress);
    post({ id, type: "done", outputs, warnings: [] }, outputs.map((o) => o.bytes));
  } catch (err) {
    const te = toToolError(err);
    post({ id, type: "error", code: te.code, detail: te.detail });
  }
};
