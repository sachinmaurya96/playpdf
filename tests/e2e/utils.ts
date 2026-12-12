import { expect, type Download, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export const FIXTURES = join(process.cwd(), "tests", "fixtures", "generated");
export const fixture = (name: string) => join(FIXTURES, name);

export interface SeenRequest {
  url: string;
  method: string;
  postData: string | null;
}

/**
 * Records every request (page and workers) and blocks anything that isn't a
 * same-origin GET, so a privacy leak fails loudly instead of silently succeeding.
 */
export async function guardNetwork(page: Page, baseURL = process.env.BASE_URL ?? "http://localhost:4173"): Promise<SeenRequest[]> {
  const seen: SeenRequest[] = [];
  const base = new URL(baseURL);
  await page.context().route("**/*", (route) => {
    const req = route.request();
    seen.push({ url: req.url(), method: req.method(), postData: req.postData() });
    const u = new URL(req.url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    const allowed = req.method() === "GET" || req.method() === "HEAD";
    if (u.origin !== base.origin || !allowed) return route.abort("blockedbyclient");
    return route.continue();
  });
  return seen;
}

export function expectPrivate(seen: SeenRequest[], baseURL: string, secrets: string[]) {
  const origin = new URL(baseURL).origin;
  for (const r of seen) {
    const u = new URL(r.url);
    if (u.protocol === "blob:" || u.protocol === "data:") continue;
    expect(u.origin, `request to ${r.url}`).toBe(origin);
    // Next.js probes prefetchable links with bodiless HEAD requests.
    expect(["GET", "HEAD"], `method for ${r.url}`).toContain(r.method);
    expect(r.postData, `body for ${r.url}`).toBeNull();
    for (const s of secrets) expect(r.url.toLowerCase(), `secret in ${r.url}`).not.toContain(s.toLowerCase());
  }
}

export async function downloadBytes(download: Download): Promise<Uint8Array> {
  const path = await download.path();
  return new Uint8Array(readFileSync(path!));
}

export async function pdfTexts(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), disableFontFace: true, verbosity: 0 });
  const doc = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push(tc.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  await task.destroy();
  return out;
}

export async function pdfInfo(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), disableFontFace: true, verbosity: 0 });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: 1 });
    pages.push({ width: Math.round(vp.width), height: Math.round(vp.height), rotate: p.rotate });
  }
  await task.destroy();
  return { numPages: pages.length, pages };
}

/** Opens a tool page and waits until its workspace has hydrated. */
export async function openTool(page: Page, slug: string) {
  await page.goto(`/${slug}/`);
  await page.locator(`[data-workspace="${slug}"][data-ready]`).waitFor();
}

/** Picks files through the real (hidden) file input. */
export async function chooseFiles(page: Page, names: string[], index = 0) {
  await page.locator('input[type="file"]').nth(index).setInputFiles(names.map(fixture));
}

export function marker(text: string) {
  return /([A-Z-]+-P\d+)/.exec(text)?.[1];
}
