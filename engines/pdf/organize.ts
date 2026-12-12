import { degrees } from "pdf-lib";
import { ToolError } from "@/lib/errors";
import { checkPageIndexes, createPdf, loadPdf, normalizeRotation, savePdf, type Progress } from "./core";

export interface MergeInput {
  bytes: Uint8Array | ArrayBuffer;
  /** 0-based pages to take, in order. Omit for all pages. */
  pages?: number[];
}

/** Copies pages from each input, in order, into one new document. */
export async function mergePdfs(inputs: MergeInput[], onProgress?: Progress): Promise<Uint8Array> {
  if (inputs.length < 2) throw new ToolError("VALIDATION_FAILED", "Choose at least two PDFs to merge.");
  const out = await createPdf();
  for (let i = 0; i < inputs.length; i++) {
    onProgress?.(i, inputs.length, `Adding file ${i + 1} of ${inputs.length}`);
    const src = await loadPdf(inputs[i].bytes);
    const indexes = inputs[i].pages ?? src.getPageIndices();
    checkPageIndexes(indexes, src.getPageCount());
    const copied = await out.copyPages(src, indexes);
    copied.forEach((p) => out.addPage(p));
  }
  onProgress?.(inputs.length, inputs.length, "Saving");
  return savePdf(out);
}

export interface PagePlanItem {
  /** 0-based source page index. */
  source: number;
  /** Extra clockwise rotation to apply, in degrees (multiple of 90). */
  rotate?: number;
}

/**
 * Builds a new document from a page plan: any order, duplicates allowed,
 * optional per-page rotation. Used by organize, extract and remove.
 */
export async function buildFromPlan(bytes: Uint8Array | ArrayBuffer, plan: PagePlanItem[], onProgress?: Progress): Promise<Uint8Array> {
  if (plan.length === 0) throw new ToolError("VALIDATION_FAILED", "The result would have no pages.");
  const src = await loadPdf(bytes);
  checkPageIndexes(
    plan.map((p) => p.source),
    src.getPageCount(),
  );
  onProgress?.(0, 1, "Copying pages");
  const out = await createPdf();
  const copied = await out.copyPages(
    src,
    plan.map((p) => p.source),
  );
  copied.forEach((page, i) => {
    const extra = plan[i].rotate ?? 0;
    if (extra % 90 !== 0) throw new ToolError("VALIDATION_FAILED", "Rotation must be a multiple of 90 degrees.");
    if (extra) page.setRotation(degrees(normalizeRotation(page.getRotation().angle + extra)));
    out.addPage(page);
  });
  onProgress?.(1, 1, "Saving");
  return savePdf(out);
}

/** Splits into several documents, one per group of 0-based page indexes. */
export async function splitPdf(bytes: Uint8Array | ArrayBuffer, groups: number[][], onProgress?: Progress): Promise<Uint8Array[]> {
  if (groups.length === 0) throw new ToolError("VALIDATION_FAILED", "No page groups to split.");
  const src = await loadPdf(bytes);
  const outputs: Uint8Array[] = [];
  for (let g = 0; g < groups.length; g++) {
    onProgress?.(g, groups.length, `Creating file ${g + 1} of ${groups.length}`);
    const group = groups[g];
    if (group.length === 0) throw new ToolError("PAGE_RANGE");
    checkPageIndexes(group, src.getPageCount());
    const out = await createPdf();
    const copied = await out.copyPages(src, group);
    copied.forEach((p) => out.addPage(p));
    outputs.push(await savePdf(out));
  }
  onProgress?.(groups.length, groups.length);
  return outputs;
}

/** Rotates the selected pages clockwise by `angle` degrees, keeping all pages. */
export async function rotatePages(bytes: Uint8Array | ArrayBuffer, pages: number[], angle: number): Promise<Uint8Array> {
  if (angle % 90 !== 0) throw new ToolError("VALIDATION_FAILED", "Rotation must be a multiple of 90 degrees.");
  const doc = await loadPdf(bytes);
  checkPageIndexes(pages, doc.getPageCount());
  for (const i of new Set(pages)) {
    const page = doc.getPage(i);
    page.setRotation(degrees(normalizeRotation(page.getRotation().angle + angle)));
  }
  return savePdf(doc);
}

export { chunkPages } from "@/lib/ranges";
