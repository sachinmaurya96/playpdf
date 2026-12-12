import type { JobOutput } from "@/engines/protocol";
import { ToolError } from "@/lib/errors";
import type { ResultFile } from "./useJob";

/**
 * Re-opens a PDF result with PDF.js (a different parser from the one that wrote
 * it), checks the page count and makes a preview. Throws VALIDATION_FAILED.
 */
export async function finalizePdf(out: JobOutput | ArrayBuffer, name: string, expectedPages?: number): Promise<ResultFile> {
  const bytes = out instanceof ArrayBuffer ? out : out.bytes;
  if (bytes.byteLength === 0) throw new ToolError("VALIDATION_FAILED");
  const { validatePdfOutput } = await import("@/lib/pdfjs");
  const { pageCount, thumb } = await validatePdfOutput(bytes, expectedPages);
  const blob = new Blob([bytes], { type: "application/pdf" });
  return { name, mime: "application/pdf", blob, url: URL.createObjectURL(blob), size: blob.size, pages: pageCount, thumb };
}

export function finalizeBlob(blob: Blob, name: string, extra: Partial<ResultFile> = {}): ResultFile {
  if (blob.size === 0) throw new ToolError("VALIDATION_FAILED");
  return { name, mime: blob.type, blob, url: URL.createObjectURL(blob), size: blob.size, ...extra };
}
