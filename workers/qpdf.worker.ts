/// <reference lib="webworker" />
// QPDF (WebAssembly) for encryption, decryption and structural optimisation.
// Files live only in an in-memory filesystem. This QPDF build doesn't reset its
// state between runs, so every command gets a fresh module instance. The worker
// itself is terminated after each job. Passwords are never logged or echoed.
// Note: this build ignores print/printErr, so QPDF's own error lines (with
// internal file names only, never passwords) can appear in the console.
import createModule from "@neslinesli93/qpdf-wasm";
import { ToolError, toToolError } from "@/lib/errors";
import type { JobEventBody, JobRequest } from "@/engines/protocol";
import { decryptArgs, encryptArgs, optimizeArgs, type EncryptOptions } from "@/engines/qpdf-args";
import { QPDF_WASM_URL } from "@/lib/vendor-paths.generated";

declare const self: DedicatedWorkerGlobalScope;

interface Qpdf {
  callMain: (args: string[]) => number;
  FS: { writeFile: (p: string, d: Uint8Array) => void; readFile: (p: string) => Uint8Array };
}

let wasmUrl: Promise<string> | null = null;

/**
 * Fetches the engine once from this site, then hands each fresh instance a
 * local blob: URL (this build only supports locateFile), so repeat commands
 * make no further network requests.
 */
function localWasmUrl(): Promise<string> {
  wasmUrl ??= fetch(QPDF_WASM_URL).then(async (res) => {
    if (!res.ok) throw new ToolError("ENGINE_INIT");
    return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: "application/wasm" }));
  });
  return wasmUrl;
}

async function instance(): Promise<Qpdf> {
  try {
    const url = await localWasmUrl();
    const factory = createModule as unknown as (o: Record<string, unknown>) => Promise<Qpdf>;
    return await factory({ locateFile: () => url, noInitialRun: true, print: () => {}, printErr: () => {} });
  } catch {
    wasmUrl = null;
    throw new ToolError("ENGINE_INIT");
  }
}

/** Runs one QPDF command in a fresh instance. Exit codes: 0 ok, 2 error, 3 warnings. */
async function exec(args: (paths: { input: string; output: string }) => string[], input: Uint8Array) {
  const q = await instance();
  const paths = { input: "/input.pdf", output: "/output.pdf" };
  q.FS.writeFile(paths.input, input);
  let rc: number;
  try {
    rc = q.callMain(args(paths));
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (typeof status !== "number") throw e;
    rc = status;
  }
  let output: Uint8Array | null = null;
  if (rc === 0 || rc === 3) {
    try {
      output = q.FS.readFile(paths.output).slice();
    } catch {
      output = null;
    }
  }
  return { rc, output };
}

async function isEncrypted(bytes: Uint8Array): Promise<boolean> {
  const { rc } = await exec((p) => ["--is-encrypted", p.input], bytes);
  return rc === 0;
}

async function job(tool: string, input: Uint8Array, options: unknown, post: (e: JobEventBody) => void) {
  const warnings: string[] = [];
  post({ type: "stage", label: "Starting the PDF engine" });

  if (tool === "inspect") {
    const encrypted = await isEncrypted(input);
    return { bytes: new TextEncoder().encode(JSON.stringify({ encrypted })), mime: "application/json", warnings };
  }

  let result: { rc: number; output: Uint8Array | null };
  if (tool === "encrypt") {
    post({ type: "stage", label: "Encrypting with AES-256" });
    result = await exec((p) => encryptArgs(p.input, p.output, options as EncryptOptions), input);
  } else if (tool === "decrypt") {
    post({ type: "stage", label: "Removing the password" });
    const password = (options as { password: string }).password;
    result = await exec((p) => (password ? decryptArgs(p.input, p.output, password) : ["--decrypt", p.input, p.output]), input);
    if (result.rc === 2) throw new ToolError("BAD_PASSWORD");
  } else if (tool === "optimize") {
    post({ type: "stage", label: "Rewriting the PDF" });
    result = await exec((p) => optimizeArgs(p.input, p.output, options as { images: boolean; jpegQuality: number }), input);
  } else {
    throw new ToolError("UNSUPPORTED");
  }
  if (result.rc === 2 || !result.output) throw new ToolError("INVALID_FORMAT");
  if (result.rc === 3) warnings.push("The PDF engine found and worked around problems in the original file.");

  if (tool === "decrypt") {
    post({ type: "stage", label: "Checking the result" });
    if (await isEncrypted(result.output)) throw new ToolError("VALIDATION_FAILED");
  }
  return { bytes: result.output, mime: "application/pdf", warnings };
}

self.onmessage = async (e: MessageEvent<JobRequest>) => {
  const { id, tool, inputs, options } = e.data;
  const post = (ev: JobEventBody, transfer: Transferable[] = []) => self.postMessage({ ...ev, id }, transfer);
  try {
    if (inputs.length !== 1) throw new ToolError("VALIDATION_FAILED");
    const { bytes, mime, warnings } = await job(tool, new Uint8Array(inputs[0]), options, post);
    const buf = bytes.buffer as ArrayBuffer;
    post({ type: "done", outputs: [{ bytes: buf, mime }], warnings }, [buf]);
  } catch (err) {
    const te = toToolError(err);
    post({ type: "error", code: te.code, detail: te.detail });
  }
};
