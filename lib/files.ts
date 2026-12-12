// File helpers: signature sniffing (never trust extensions alone), safe names, sizes.

export type SniffedType = "pdf" | "jpeg" | "png" | "webp" | "gif" | "unknown";

export function sniffBytes(head: Uint8Array): SniffedType {
  const b = head;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a)
    return "png";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return "webp";
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "gif";
  // PDF header may be preceded by junk bytes; the spec allows it within the first 1024 bytes.
  const limit = Math.min(b.length - 5, 1024);
  for (let i = 0; i <= limit; i++) {
    if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46 && b[i + 4] === 0x2d) return "pdf";
  }
  return "unknown";
}

export async function sniffFile(file: Blob): Promise<SniffedType> {
  const head = new Uint8Array(await file.slice(0, 1032).arrayBuffer());
  return sniffBytes(head);
}

const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

/** Produces a safe download filename: no paths, control or reserved characters. */
export function sanitizeFilename(name: string, fallback = "document", ext?: string): string {
  let base = name.normalize("NFC").replace(/[\\/]/g, "-");
  base = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").replace(/\s+/g, " ").trim();
  base = base.replace(/^\.+/, "").replace(/[. ]+$/, "");
  if (ext) {
    const lower = base.toLowerCase();
    const dot = `.${ext.toLowerCase()}`;
    if (lower.endsWith(dot)) base = base.slice(0, -dot.length);
  }
  if (!base || RESERVED.test(base)) base = fallback;
  if (base.length > 120) base = base.slice(0, 120).trim();
  return ext ? `${base}.${ext}` : base;
}

export function stripExtension(name: string): string {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(0, i) : name;
}

/** Ensures names inside a ZIP are unique, flat and safe. */
export function uniqueNames(names: string[]): string[] {
  const used = new Map<string, number>();
  return names.map((n) => {
    const safe = sanitizeFilename(n.replace(/\.[^.]+$/, ""), "file", n.includes(".") ? n.split(".").pop() : undefined);
    const key = safe.toLowerCase();
    const count = used.get(key) ?? 0;
    used.set(key, count + 1);
    if (count === 0) return safe;
    const dot = safe.lastIndexOf(".");
    return dot > 0 ? `${safe.slice(0, dot)} (${count + 1})${safe.slice(dot)}` : `${safe} (${count + 1})`;
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
