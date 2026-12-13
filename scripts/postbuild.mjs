// Post-export hardening for the static site in out/:
// 1. Remove stray worker source files Turbopack emits as unused assets.
// 2. Inject a per-page Content-Security-Policy <meta> with hashes of that
//    page's inline scripts (Next.js inlines its hydration payload).
// 3. Write host header files for directives a <meta> CSP can't carry
//    (`_headers` here; vercel.json carries the same headers on Vercel).
//
// Asset folders differ by host: with a deployment adapter (Vercel) Next.js puts
// content-addressed assets under _next/static/immutable/ instead of
// _next/static/media/, and the adapter may copy the site to .vercel/output/static
// during `next build`. Every copy that exists is processed.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = join(process.cwd(), "out");
if (!existsSync(join(out, "index.html"))) {
  throw new Error(`postbuild: no static export in ${out}. next.config must keep output: "export".`);
}
const roots = [out, join(process.cwd(), ".vercel", "output", "static")].filter((dir) => existsSync(dir));

function walk(dir, keep, files = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, keep, files);
    else if (keep(f)) files.push(p);
  }
  return files;
}

// TypeScript sources are never loaded at runtime; Turbopack sometimes copies worker sources.
let removed = 0;
for (const root of roots) {
  const assets = join(root, "_next", "static");
  if (!existsSync(assets)) continue;
  for (const file of walk(assets, (f) => f.endsWith(".ts"))) {
    rmSync(file);
    removed++;
  }
}

const BASE = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "manifest-src 'self'",
  "font-src 'self'",
  "img-src 'self' blob: data:",
  // React style attributes are used for layout values; no user content is placed in styles.
  "style-src 'self' 'unsafe-inline'",
  // QPDF's engine is handed a local blob: URL; PDF.js and QPDF fetch only same-origin assets.
  "connect-src 'self' blob:",
  "worker-src 'self'",
];

// Pages that may download AI model files (after consent) also allow the model hosts.
const AI_PAGES = ["summarize-pdf", "chat-with-pdf", "studio"];
const MODEL_HOSTS = "https://huggingface.co https://*.hf.co";

const SCRIPT_RE = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
let pages = 0;
let hashes = 0;
for (const file of roots.flatMap((root) => walk(root, (f) => f.endsWith(".html")))) {
  let html = readFileSync(file, "utf8");
  if (html.includes('http-equiv="Content-Security-Policy"')) continue;
  const scriptHashes = new Set();
  for (const m of html.matchAll(SCRIPT_RE)) {
    const attrs = m[1];
    const type = /type="([^"]+)"/.exec(attrs)?.[1];
    if (type && type !== "text/javascript" && type !== "module") continue; // data blocks (JSON-LD) don't execute
    scriptHashes.add(`'sha256-${createHash("sha256").update(m[2], "utf8").digest("base64")}'`);
  }
  hashes += scriptHashes.size;
  const isAi = AI_PAGES.some((p) => file.includes(`/${p}/`));
  const base = isAi ? BASE.map((d) => (d.startsWith("connect-src") ? `${d} ${MODEL_HOSTS}` : d)) : [...BASE];
  // Studio reads a video the user picks from a local blob: URL to capture its poster frame.
  if (file.includes("/studio/")) base.push("media-src blob:");
  const csp = [...base, `script-src 'self' 'wasm-unsafe-eval' ${[...scriptHashes].join(" ")}`.trim()].join("; ");
  html = html.replace(/<head>/, `<head><meta http-equiv="Content-Security-Policy" content="${csp}"/>`);
  writeFileSync(file, html);
  pages++;
}

// Host headers (Netlify / Cloudflare Pages `_headers` format). frame-ancestors only works as a header.
const headers = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'
  Cross-Origin-Opener-Policy: same-origin
  Permissions-Policy: camera=(self), microphone=(self), on-device-speech-recognition=(self), geolocation=(), payment=(), usb=(), interest-cohort=()
/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
/vendor/*
  Cache-Control: public, max-age=31536000, immutable
`;
writeFileSync(join(out, "_headers"), headers);

console.log(`postbuild: removed ${removed} stray source file(s); CSP injected into ${pages} pages (${hashes} inline script hashes) in ${roots.map((r) => r.slice(process.cwd().length + 1)).join(", ")}`);
