# 10 | Technical references and verification points

Checked documentation/source discovery on 2026-12-10; implementation must recheck exact package versions, APIs, model revisions and licenses. These are research pointers, not endorsements or dependencies pinned by this kit.

- Claude Agent Skills structure: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview and https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices — YAML name/description, supporting files, progressive disclosure.
- Next.js static export: https://nextjs.org/docs/app/guides/static-exports ; metadata: https://nextjs.org/docs/app/getting-started/metadata-and-og-images ; sitemap: https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap — static generation and unsupported runtime features.
- PDF.js: https://mozilla.github.io/pdf.js/getting_started/ ; https://github.com/mozilla/pdf.js — browser rendering/extraction, version-matched worker.
- pdf-lib: https://pdf-lib.js.org/ ; https://www.npmjs.com/package/pdf-lib — limitations include arbitrary page-text extraction/editing and encryption support.
- QPDF: https://github.com/qpdf/qpdf ; https://github.com/neslinesli93/qpdf-wasm — native engine and candidate browser wrapper; verify wrapper capabilities, not all ports support all operations.
- Tesseract.js: https://github.com/naptha/tesseract.js — OCR images, not PDFs directly.
- Hugging Face: https://huggingface.co/docs/transformers.js/index ; https://huggingface.co/docs/transformers.js/en/guides/webgpu ; https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct ; https://huggingface.co/Xenova/all-MiniLM-L6-v2 — browser ONNX inference, exact models require testing.
- Office WASM feasibility example: https://erseco.github.io/libreoffice-document-converter/ ; https://github.com/Skitionek/serverless-office-converter — heavy runtime, isolation requirements, conversion fidelity and hosting limits. Do not assume package production readiness.
- MuPDF.js licensing and capability: https://mupdfjs.readthedocs.io/en/latest/faq/index.html — AGPL/commercial licensing review; no inclusion without approval/compliance.
- WCAG 2.2: https://www.w3.org/TR/WCAG22/ ; Web Vitals: https://web.dev/articles/vitals ; MDN CSP: https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP — accessibility/performance/security targets.
- Product reference (scope only): https://www.ilovepdf.com/ — do not copy design, artwork, text or branding. PlayPDF's catalog retains the agreed 49-tool plan rather than guaranteeing live competitor parity.
