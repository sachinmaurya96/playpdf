import { describe, expect, it } from "vitest";
import { formatBytes, sanitizeFilename, sniffBytes, uniqueNames } from "@/lib/files";

const enc = (s: string) => new TextEncoder().encode(s);

describe("sniffBytes", () => {
  it("detects by signature, not extension", () => {
    expect(sniffBytes(enc("%PDF-1.7\n"))).toBe("pdf");
    expect(sniffBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(sniffBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(sniffBytes(enc("RIFF....WEBPVP8 "))).toBe("webp");
    expect(sniffBytes(enc("GIF89a"))).toBe("gif");
    expect(sniffBytes(enc("hello world"))).toBe("unknown");
  });
  it("accepts a PDF header after leading junk within 1024 bytes", () => {
    expect(sniffBytes(enc("junk\n%PDF-1.4"))).toBe("pdf");
  });
});

describe("sanitizeFilename", () => {
  it("removes paths, control and reserved characters", () => {
    expect(sanitizeFilename("../../etc/passwd", "doc", "pdf")).toBe("..-..-etc-passwd.pdf".replace(/^\.+/, ""));
    expect(sanitizeFilename("a\u0000b<c>:d.pdf", "doc", "pdf")).toBe("abcd.pdf");
    expect(sanitizeFilename("CON", "doc", "pdf")).toBe("doc.pdf");
    expect(sanitizeFilename("   ", "doc", "pdf")).toBe("doc.pdf");
    expect(sanitizeFilename("report.PDF", "doc", "pdf")).toBe("report.pdf");
  });
  it("keeps Unicode names", () => {
    expect(sanitizeFilename("Résumé – 日本.pdf", "doc", "pdf")).toBe("Résumé – 日本.pdf");
  });
  it("limits length", () => {
    expect(sanitizeFilename("x".repeat(500), "doc", "pdf").length).toBeLessThanOrEqual(124);
  });
});

describe("uniqueNames", () => {
  it("de-duplicates case-insensitively and flattens paths", () => {
    expect(uniqueNames(["a.pdf", "A.pdf", "dir/a.pdf"])).toEqual(["a.pdf", "A (2).pdf", "dir-a.pdf"]);
  });
});

describe("formatBytes", () => {
  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});
