// Error codes shared by engines, workers and UI. Messages never include
// document content, filenames or passwords.

export type ErrorCode =
  | "INVALID_FORMAT"
  | "ENCRYPTED"
  | "BAD_PASSWORD"
  | "PAGE_RANGE"
  | "TOO_LARGE"
  | "UNSUPPORTED"
  | "ENGINE_INIT"
  | "OOM"
  | "CANCELLED"
  | "VALIDATION_FAILED"
  | "UNKNOWN";

export class ToolError extends Error {
  readonly code: ErrorCode;
  /** Optional safe, user-facing detail (never document content). */
  readonly detail?: string;
  constructor(code: ErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "ToolError";
    this.code = code;
    this.detail = detail;
  }
}

export const ERROR_MESSAGES: Record<ErrorCode, { title: string; body: string }> = {
  INVALID_FORMAT: {
    title: "This file couldn't be read",
    body: "It may not be a valid file of the expected type, or it may be damaged. Try exporting it again from the app that created it.",
  },
  ENCRYPTED: {
    title: "This PDF is password-protected",
    body: "Remove the password first (if you're authorised to), then try again.",
  },
  BAD_PASSWORD: { title: "That password didn't work", body: "Check the password and try again." },
  PAGE_RANGE: { title: "Check the page selection", body: "One or more pages are outside the document or not in a valid format." },
  TOO_LARGE: {
    title: "This is more than your browser can comfortably handle",
    body: "Try fewer or smaller files. Limits keep the page responsive on this device.",
  },
  UNSUPPORTED: { title: "This isn't supported yet", body: "The file uses a feature this tool can't handle safely." },
  ENGINE_INIT: {
    title: "The processing engine couldn't start",
    body: "Reload the page and try again. If you're offline, the engine files may not have loaded.",
  },
  OOM: {
    title: "Your browser ran out of memory",
    body: "Close other tabs, or try fewer pages or a lower quality setting.",
  },
  CANCELLED: { title: "Cancelled", body: "Nothing was saved. Your files are still selected." },
  VALIDATION_FAILED: {
    title: "The result didn't pass checks",
    body: "PlayPDF re-opens every result before offering it, and this one didn't match what was expected, so it wasn't offered for download.",
  },
  UNKNOWN: { title: "Something went wrong", body: "Try again. If it keeps happening, the file may use a feature this tool doesn't support." },
};

/** Normalise anything thrown by an engine into a ToolError without leaking content. */
export function toToolError(err: unknown): ToolError {
  if (err instanceof ToolError) return err;
  const e = err as { name?: string; message?: string; code?: string } | undefined;
  if (e && typeof e === "object" && typeof e.code === "string" && e.code in ERROR_MESSAGES) {
    return new ToolError(e.code as ErrorCode, (e as { detail?: string }).detail);
  }
  const name = e?.name ?? "";
  const msg = String(e?.message ?? "");
  if (name === "EncryptedPDFError" || /is encrypted/i.test(msg)) return new ToolError("ENCRYPTED");
  if (name === "PasswordException") {
    // PDF.js: code 1 = password needed, 2 = incorrect password.
    const pcode = (e as { code?: unknown }).code;
    return new ToolError(pcode === 2 || /incorrect/i.test(msg) ? "BAD_PASSWORD" : "ENCRYPTED");
  }
  if (name === "InvalidPDFException" || /Failed to parse PDF|No PDF header|Invalid PDF/i.test(msg)) return new ToolError("INVALID_FORMAT");
  if (err instanceof RangeError && /allocation|Array buffer|Invalid array length|memory/i.test(msg)) return new ToolError("OOM");
  if (name === "AbortError") return new ToolError("CANCELLED");
  return new ToolError("UNKNOWN");
}
