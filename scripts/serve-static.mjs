// Minimal static host for testing the exported site like production:
// folder index routing, correct MIME types, security headers, real 404s,
// and no fallback of missing assets to HTML.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve(process.argv[2] ?? "out");
const port = Number(process.argv[3] ?? 4173);

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml", ".bcmap": "application/octet-stream", ".pfb": "application/octet-stream", ".ttf": "font/ttf",
  ".icc": "application/vnd.iccprofile", ".webmanifest": "application/manifest+json", ".map": "application/json",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Content-Security-Policy": "frame-ancestors 'none'",
  "Permissions-Policy": "camera=(self), microphone=(self), on-device-speech-recognition=(self), geolocation=(), payment=(), usb=(), interest-cohort=()",
};

async function resolveFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const full = join(root, clean);
  if (!full.startsWith(root)) return null;
  try {
    const s = await stat(full);
    if (s.isDirectory()) {
      const idx = join(full, "index.html");
      await stat(idx);
      return { file: idx, redirect: urlPath.endsWith("/") ? null : `${urlPath}/` };
    }
    return { file: full };
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  const url = req.url ?? "/";
  const headers = { ...SECURITY_HEADERS };
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, headers).end();
    return;
  }
  const found = await resolveFile(url);
  if (found?.redirect) {
    res.writeHead(308, { ...headers, Location: found.redirect }).end();
    return;
  }
  if (!found) {
    const body = await readFile(join(root, "404.html")).catch(() => "Not found");
    res.writeHead(404, { ...headers, "Content-Type": "text/html; charset=utf-8" }).end(body);
    return;
  }
  const ext = extname(found.file);
  const body = await readFile(found.file);
  const immutable = url.startsWith("/_next/static/") || url.startsWith("/vendor/");
  res.writeHead(200, {
    ...headers,
    "Content-Type": MIME[ext] ?? "application/octet-stream",
    "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
  });
  res.end(req.method === "HEAD" ? undefined : body);
}).listen(port, () => console.log(`Serving ${root} on http://localhost:${port}`));
