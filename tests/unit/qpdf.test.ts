import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { decryptArgs, encryptArgs, optimizeArgs } from "@/engines/qpdf-args";
import { makePdf } from "./helpers";

const require = createRequire(import.meta.url);

async function qpdf() {
  const createModule = require("@neslinesli93/qpdf-wasm");
  return createModule({ locateFile: () => require.resolve("@neslinesli93/qpdf-wasm/dist/qpdf.wasm"), noInitialRun: true, print: () => {}, printErr: () => {} });
}

function run(q: { callMain: (a: string[]) => number }, args: string[]) {
  try {
    return q.callMain(args);
  } catch (e) {
    return (e as { status: number }).status;
  }
}

async function pdfjsOpen(bytes: Uint8Array, password?: string) {
  const task = getDocument({ data: bytes.slice(), password, verbosity: 0 });
  try {
    const doc = await task.promise;
    const n = doc.numPages;
    await task.destroy();
    return { ok: true as const, pages: n };
  } catch (e) {
    await task.destroy();
    return { ok: false as const, name: (e as Error).name, code: (e as { code?: number }).code };
  }
}

describe("qpdf arguments", () => {
  it("keeps passwords inside explicit option values", () => {
    const args = encryptArgs("/in", "/out", { userPassword: "--decrypt", ownerPassword: "@evil", allowPrinting: true, allowCopying: true, allowEditing: true });
    expect(args).toContain("--user-password=--decrypt");
    expect(args).toContain("--owner-password=@evil");
    expect(args).toContain("--bits=256");
    expect(args.every((a) => !a.startsWith("@"))).toBe(true);
  });
  it("rejects empty, overlong and control-character passwords", () => {
    const base = { allowPrinting: true, allowCopying: true, allowEditing: true };
    expect(() => encryptArgs("/i", "/o", { ...base, userPassword: "" })).toThrow();
    expect(() => encryptArgs("/i", "/o", { ...base, userPassword: "x".repeat(200) })).toThrow();
    expect(() => decryptArgs("/i", "/o", "a\nb")).toThrow();
  });
  it("bounds JPEG quality", () => {
    expect(optimizeArgs("/i", "/o", { images: true, jpegQuality: 5 })).toContain("--jpeg-quality=30");
  });
});

describe("qpdf wasm (independently verified with PDF.js)", () => {
  it("encrypts with AES-256 so the right password is required", async () => {
    const q = await qpdf();
    q.FS.writeFile("/in.pdf", await makePdf([{}, {}]));
    const rc = run(q, encryptArgs("/in.pdf", "/enc.pdf", { userPassword: "pässwörd 🔑", allowPrinting: false, allowCopying: false, allowEditing: false }));
    expect(rc).toBe(0);
    const enc = q.FS.readFile("/enc.pdf");
    expect(await pdfjsOpen(enc)).toMatchObject({ ok: false, name: "PasswordException", code: 1 });
    expect(await pdfjsOpen(enc, "wrong")).toMatchObject({ ok: false, name: "PasswordException", code: 2 });
    expect(await pdfjsOpen(enc, "pässwörd 🔑")).toEqual({ ok: true, pages: 2 });
    expect(new TextDecoder("latin1").decode(enc)).toMatch(/\/V 5/); // AES-256 (V5/R6)
  });
  // This QPDF build doesn't reset between runs, so each command uses a fresh instance (as the worker does).
  async function fresh(files: Record<string, Uint8Array>, args: string[], out?: string) {
    const q = await qpdf();
    for (const [k, v] of Object.entries(files)) q.FS.writeFile(k, v);
    const rc = run(q, args);
    return { rc, out: out && (rc === 0 || rc === 3) ? (q.FS.readFile(out) as Uint8Array) : undefined };
  }
  it("decrypts only with the correct password, and detects restriction-only encryption", async () => {
    const plain = await makePdf([{}]);
    const enc = (await fresh({ "/in.pdf": plain }, encryptArgs("/in.pdf", "/enc.pdf", { userPassword: "open-sesame", allowPrinting: true, allowCopying: true, allowEditing: true }), "/enc.pdf")).out!;
    expect((await fresh({ "/e.pdf": enc }, decryptArgs("/e.pdf", "/d.pdf", "nope"))).rc).toBe(2);
    const dec = await fresh({ "/e.pdf": enc }, decryptArgs("/e.pdf", "/d.pdf", "open-sesame"), "/d.pdf");
    expect(dec.rc).toBe(0);
    expect(await pdfjsOpen(dec.out!)).toEqual({ ok: true, pages: 1 });
    expect((await fresh({ "/d.pdf": dec.out! }, ["--is-encrypted", "/d.pdf"])).rc).toBe(2);
    // Restriction-only (no open password): detectable and removable without a password.
    const restricted = (await fresh({ "/in.pdf": plain }, ["--encrypt", "--user-password=", "--owner-password=owner-only", "--bits=256", "--print=none", "--", "/in.pdf", "/r.pdf"], "/r.pdf")).out!;
    expect((await fresh({ "/r.pdf": restricted }, ["--is-encrypted", "/r.pdf"])).rc).toBe(0);
    const unlocked = await fresh({ "/r.pdf": restricted }, ["--decrypt", "/r.pdf", "/u.pdf"], "/u.pdf");
    expect(unlocked.rc).toBe(0);
    expect((await fresh({ "/u.pdf": unlocked.out! }, ["--is-encrypted", "/u.pdf"])).rc).toBe(2);
  });
});
