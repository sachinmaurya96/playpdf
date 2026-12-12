# 05 | Architecture and privacy contract

## Runtime and routes
Use stable compatible Next.js App Router + React + TS strict, Tailwind or CSS modules, Lucide, Radix/shadcn primitives selectively (not default visual theme). `next.config` sets `output: 'export'`, choose `trailingSlash: true` if static host requires index.html folder routing; `images.unoptimized: true` or local optimized build assets. Build-time server components are permitted; no runtime backend, API routes, server actions, middleware-dependent behavior or dynamic cookies. Build-time static data only. `generateStaticParams` for ready slugs, `dynamicParams=false` as supported; test actual export. Route registry may include plans but do not create public indexed placeholders. `NEXT_PUBLIC_SITE_URL` from verified production domain for canonical/sitemap; omit production canonicals and noindex staging if unset. Use static host headers configured outside Next runtime.

Suggested structure:
```
app/{layout.tsx,page.tsx,dashboard/page.tsx,[tool]/page.tsx,privacy/page.tsx,about/page.tsx,sitemap.ts,robots.ts}
components/{brand,landing,ui,dashboard,workspace,editor}
lib/{catalog,capabilities,files,pages,coordinates,security,download,seo}
engines/{pdf,render,compression,ocr,office,ai,validation}
workers/{pdf.worker.ts,render.worker.ts,ocr.worker.ts,ai.worker.ts,office.worker.ts}
public/{assets,workers,wasm,models,licenses}
tests/{unit,fixtures,e2e,privacy,visual}
```
Use static import registry for actual adapters only; lazy-load heavy engines per route or action. No model import or wasm initialization on landing. pdf-lib for page-level transformations, PDF.js (`pdfjs-dist`) for rendering/text extraction, QPDF compiled WASM for structural operations/encryption after compatibility tests. Do not assume wrapper APIs; verify package build and browser worker support. Tesseract.js receives images, not raw PDF. JSZip/fflate for safe output bundles, docx/PptxGenJS/SheetJS or maintained alternatives for reconstruction after license review. DOMPurify + isolated rendering for local HTML; no user scripts/external resources. R3F optional decorative visual. Avoid extra state libraries until needed; use local reducers/context or Zustand for memory state only.

## Worker interface (design, not runnable implementation)
```ts
type JobRequest = { id: string; tool: string; inputs: ArrayBuffer[]; options: unknown };
type JobEvent =
 | {id:string; type:'stage'; label:string; completed?:number; total?:number}
 | {id:string; type:'done'; outputs:{name:string; mime:string; bytes:ArrayBuffer}[]; warnings:string[]}
 | {id:string; type:'error'; code:string}
 | {id:string; type:'cancelled'};
```
Per-tool schema validate options (e.g. Zod); never accept arbitrary engine command strings, filesystem paths or raw shell args. Use transferables with care (buffers detach); keep original `File` references on UI when re-read needed. Avoid duplicate byte copies; stream or sequential page processing when supported. Use dedicated worker per large job or bounded queue; cooperative cancel between pages/tokens or terminate worker and reinitialize. Worker memory filesystem isolated, random internal filenames, cleanup in finally, no disk persistence. Document bytes never in localStorage, IndexedDB, Cache API, logs or URLs. File input is user-initiated. Blob URLs only local and revoked after download/preview lifecycle. Use `new Worker(new URL(..., import.meta.url), {type:'module'})` where verified bundler supports it; PDF.js version-matched worker and WASM assets explicitly self-hosted. Do not ship fake worker if production bundling fails.

## Security threat model
- Untrusted files: parser exploits, zip bombs, huge image dimensions, malicious link/action/attachment, PDF JavaScript, Office macros/external relationships, HTML script/remote image, prompt injection. Keep engines patched, enforce decompressed/ratio/entry budgets, disable eval/XFA/scripting in renderer where supported, do not execute actions, don't fetch file-declared external resources. Sanitize HTML and Markdown, render text as text, never dangerously inject untrusted HTML. Preview external link as inert or explicit user confirmation; never follow automatically. Reject nested archives/traversal. Run parser in worker; worker is isolation for responsiveness, not security sandbox.
- Exfiltration: self-host assets/fonts/wasm; model downloads use reviewed fixed origin/path allowlist and pinned revision, preferably self-hosted. Asset GET only, never include user content in request. No analytics, crash reporters, third-party SDKs, remote images, external inference, telemetry or search query logs. CSP default-src self; object-src none; base-uri self; form-action none; frame-ancestors none; script-src self plus only necessary hashed build scripts/wasm-unsafe-eval if validated; worker-src self blob: only if required; connect-src self plus reviewed model CDN origins if not mirrored; img-src self blob: data:; font-src self; style-src self plus necessary narrowly justified inline support. Next build may emit inline scripts; implement hashes or a documented compatible policy and test; no blanket unsafe-eval. CSP is defense-in-depth, not proof of privacy. Set Referrer-Policy no-referrer, X-Content-Type-Options nosniff, Permissions-Policy disable unused capabilities; camera only self on scan. Enable COOP/COEP on isolated Office route/origin only if needed, verify subresource CORP/CORS, check opener behavior and worker imports. Do not assume static Next headers apply after export.
- Credentials: encryption passwords live in memory only, never stored/logged or reflected in errors; clear input after use; AES-256 only through audited engine, no homebrew crypto. Unlock requires authorization and correct password; no guessing. JS memory cannot guarantee secure wipe. Digital signature status may change after edits; disclose. Redaction and metadata removal must test underlying objects, not visual appearance.
- Offline: optional PWA service worker caches versioned allowlisted static assets/model weights only, never runtime arbitrary requests, documents or generated blobs. No offline promise until necessary files downloaded; include clear model cache, version update flow, quota errors, disable offline if unsafe. Model cache is an explicit local asset cache, not user database.

## Proof of privacy
Playwright intercept all requests after load and during every tool, with a synthetic unique filename/text marker; fail on any unauthorized origin/method/body/query/headers containing canary. Block all network after engines/assets loaded and re-run core jobs. Check service worker separately (interception can miss its requests; use browser/network proxy or run with SW disabled plus dedicated SW test). Inspect local/sessionStorage, IndexedDB, CacheStorage and output URLs for canaries. Manually review dependencies for network behavior, third-party asset references and licenses. Hosting access logs may record IP and page requests; disclose in policy; no false anonymity promise. Browser/extensions/device compromise out of scope. Test cleanup, malformed input, cancellation, reload. If an engine needs remote processing, do not use it.
