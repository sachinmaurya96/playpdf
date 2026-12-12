# 06 | All 49 tools: build recipes

All entries start `planned`. Phases 1 = core, 2 = advanced deterministic, 3 = local intelligence, 4 = gated/experimental. The catalog is a proposed roadmap, not a commitment to exact competitor parity. Every recipe inherits the shared workspace, worker, privacy and QA contracts. For each: implement typed options and validation → build preview/configuration → run actual engine adapter locally → validate output with an independent reader where possible → enable download → test failure/cancel and mobile → update registry status. Never silently switch to cloud. For any unsupported option, disable with explanation. Use real API documentation and fixtures, not invented function names.

## Organize

### 1. Merge PDF · Phase 1
Route: `/merge-pdf`. Engine: pdf-lib.
**Implementation:** Select 2+ PDFs, reorder files and optionally pages; load each, copy pages in chosen order to a new doc, save.
**Release gate:** Reopen and check count=sum selected pages, order and render; outlines/forms may not carry over.

### 2. Split PDF · Phase 1
Route: `/split-pdf`. Engine: pdf-lib + ZIP.
**Implementation:** Select PDF, choose ranges or every N pages; create a separate document for each group, ZIP multiple outputs.
**Release gate:** Check page counts and exact source order; reject invalid ranges.

### 3. Remove Pages · Phase 1
Route: `/remove-pdf-pages`. Engine: pdf-lib.
**Implementation:** Select thumbnails/ranges; confirm remaining count, remove descending indexes or copy kept pages; prevent empty output.
**Release gate:** Check absent pages and retained order.

### 4. Extract Pages · Phase 1
Route: `/extract-pdf-pages`. Engine: pdf-lib + ZIP.
**Implementation:** Choose pages and output as one file or individual files; copy selected pages in chosen order.
**Release gate:** Check selection and count; no accidental originals modification.

### 5. Organize PDF · Phase 1
Route: `/organize-pdf`. Engine: pdf-lib + PDF.js.
**Implementation:** Virtualized thumbnails; reorder, duplicate, rotate, remove via accessible controls; build page plan and copy in order.
**Release gate:** Check unique page IDs, order, rotations and geometry; note bookmark/form limits.

### 6. Scan to PDF · Phase 2
Route: `/scan-to-pdf`. Engine: Camera/File API + Canvas + pdf-lib.
**Implementation:** Capture or select images, manual crop/rotate, optional perspective/contrast, arrange, embed as pages; stop camera tracks.
**Release gate:** Test permissions denied, image orientation, output dimensions; never auto-upload or claim automatic perfect deskew.

## Optimize

### 7. Compress PDF · Phase 2
Route: `/compress-pdf`. Engine: QPDF WASM + optional raster rebuild.
**Implementation:** Choose lossless structural rewrite or clearly marked lossy mode; optimize streams where supported; for raster mode render bounded DPI, JPEG quality, build new PDF.
**Release gate:** Reopen, compare actual bytes, visual quality; if larger offer original; raster loses selectable text/forms/links/signatures; no guaranteed ratio.

### 8. Repair PDF · Phase 4
Route: `/repair-pdf`. Engine: QPDF WASM verified recovery.
**Implementation:** Parse damaged document, run supported recovery, show warnings, save recovered copy; no arbitrary command input.
**Release gate:** Validate independently; do not promise all corruption repair; fail safely if wrapper cannot recover.

### 9. OCR PDF · Phase 2
Route: `/ocr-pdf`. Engine: PDF.js + Tesseract.js + PDF engine.
**Implementation:** Choose language/pages; render scan images at bounded DPI, OCR per page; construct searchable text layer aligned to image coordinates or export text separately.
**Release gate:** Check known words, text selection geometry, reading order; do not label text-only output searchable PDF; gate invisible text layer fidelity.

## Convert to PDF

### 10. JPG to PDF · Phase 1
Route: `/jpg-to-pdf`. Engine: pdf-lib + Canvas.
**Implementation:** Select JPG/PNG, reorder, page size/orientation/margins, fit/contain; handle EXIF orientation, embed original bytes when safe.
**Release gate:** Check page size/count/orientation; preserve aspect ratio and transparency where supported.

### 11. Word to PDF · Phase 4
Route: `/word-to-pdf`. Engine: LibreOffice WASM candidate.
**Implementation:** Select DOCX/verified formats; consent to runtime download, isolate worker/filesystem, convert with explicit format, disable macros and external links.
**Release gate:** Compare page layout/fonts/tables to reference; no perfect fidelity; gate on asset size, licensing, memory and headers.

### 12. PowerPoint to PDF · Phase 4
Route: `/powerpoint-to-pdf`. Engine: LibreOffice WASM candidate.
**Implementation:** Select PPTX, convert slides to PDF in isolated worker; set slide/page options where supported.
**Release gate:** Check slide count, fonts, charts; no animations or notes unless explicitly supported.

### 13. Excel to PDF · Phase 4
Route: `/excel-to-pdf`. Engine: LibreOffice WASM candidate.
**Implementation:** Select XLSX, choose sheets/print ranges if verified; convert using page/print settings; no external link resolution.
**Release gate:** Check sheets/print pagination, scaling, formulas, charts; warn layout changes.

### 14. HTML to PDF · Phase 2
Route: `/html-to-pdf`. Engine: Sanitizer + isolated rendering + jsPDF.
**Implementation:** Accept pasted or local HTML; strip scripts, remote resources and unsafe CSS; preview and paginate local text/images; user print-to-PDF fallback explicitly labeled.
**Release gate:** No arbitrary URL fetching; verify page breaks and text, disclose raster/print limitations.

## Convert from PDF

### 15. PDF to JPG · Phase 1
Route: `/pdf-to-jpg`. Engine: PDF.js + Canvas + ZIP.
**Implementation:** Choose pages, quality and resolution; render sequentially, encode JPEG with white background, ZIP or individual files.
**Release gate:** Verify image count, dimensions, rotation and size; enforce pixel cap.

### 16. PDF to Word · Phase 4
Route: `/pdf-to-word`. Engine: PDF.js + docx + OCR.
**Implementation:** Extract blocks with coordinates, reconstruct paragraphs/headings and images only when reliable; OCR optional; create editable DOCX or explicit page-image mode.
**Release gate:** Parse DOCX, compare text/order; disclose complex layout and tables may differ; image mode not editable.

### 17. PDF to PowerPoint · Phase 4
Route: `/pdf-to-powerpoint`. Engine: PDF.js + PptxGenJS.
**Implementation:** Render each page as slide image at matching aspect or reconstruct simple text separately as experimental option.
**Release gate:** Verify slide count/aspect; image-based slides not editable; do not advertise editable conversion unless verified.

### 18. PDF to Excel · Phase 4
Route: `/pdf-to-excel`. Engine: PDF.js + layout heuristic + SheetJS candidate.
**Implementation:** Select page regions, group text by x/y into rows/columns, preview editable grid, export XLSX/CSV; OCR scans if needed.
**Release gate:** Check cell values/merged areas against fixtures; sanitize formula injection; no arbitrary table accuracy promise.

### 19. PDF to PDF/A · Phase 4
Route: `/pdf-to-pdfa`. Engine: Licensed archival engine + validator.
**Implementation:** Select supported conformance level; embed fonts/ICC, normalize required metadata, remove incompatible features via verified engine.
**Release gate:** Independent standards validator required; no PDF/A claim based on metadata alone; defer if browser validator absent.

## Edit

### 20. Rotate PDF · Phase 1
Route: `/rotate-pdf`. Engine: pdf-lib.
**Implementation:** Select pages, choose 90/180/270 degree relative rotation; normalize angle; preview and save.
**Release gate:** Check page rotation/render for existing rotated/cropped pages.

### 21. Add Page Numbers · Phase 1
Route: `/add-page-numbers`. Engine: pdf-lib + fontkit.
**Implementation:** Choose start, format, position, margins, pages; draw with embedded font in visual coordinate space.
**Release gate:** Check rotation/crop offsets and no clipping; preserve original content.

### 22. Add Watermark · Phase 1
Route: `/watermark-pdf`. Engine: pdf-lib.
**Implementation:** Choose text/image, opacity, angle, size, position and pages; embed and draw in normalized coordinates.
**Release gate:** Check opacity, visibility, geometry; watermark is not security.

### 23. Crop PDF · Phase 1
Route: `/crop-pdf`. Engine: pdf-lib + PDF.js.
**Implementation:** Drag rectangle or numeric margins per selected page; map visual rect to PDF crop box and clamp.
**Release gate:** Check crop dimensions and rotation; hidden content remains, never market as redaction.

### 24. Edit PDF · Phase 2
Route: `/edit-pdf`. Engine: PDF.js + pdf-lib + canvas/SVG overlay.
**Implementation:** Add text, image, highlight, shapes, freehand with undo/redo; convert positions to PDF points and save copy.
**Release gate:** Check fonts, rotated pages, preview-export match; no arbitrary existing-text replacement claim.

### 25. PDF Forms · Phase 2
Route: `/pdf-forms`. Engine: pdf-lib.
**Implementation:** Detect supported AcroForm fields, accessible field editor, fill values, update appearances, optional flatten with warning.
**Release gate:** Verify values in independent viewer; reject XFA/unsupported fields; flatten loses editability.

## Security

### 26. Unlock PDF · Phase 2
Route: `/unlock-pdf`. Engine: QPDF WASM.
**Implementation:** Require authorization and known password; local decrypt with supported engine, clear password, save separate copy.
**Release gate:** Wrong password fails; verify encrypted flag removed; never brute force or use ignoreEncryption.

### 27. Protect PDF · Phase 2
Route: `/protect-pdf`. Engine: QPDF WASM.
**Implementation:** Enter/confirm password, explain loss risk, AES-256 through engine; separate owner password policy if supported.
**Release gate:** Require password to open in independent reader; wrong password denied; no weak/custom crypto.

### 28. Sign PDF · Phase 2
Route: `/sign-pdf`. Engine: pdf-lib + local signature canvas.
**Implementation:** Draw/type or select signature image, preview placement, embed as visible signature on selected page.
**Release gate:** Verify export matches preview; simple electronic mark, not certificate-backed digital signature or remote signing.

### 29. Redact PDF · Phase 4
Route: `/redact-pdf`. Engine: Verified redaction engine or safe raster rebuild.
**Implementation:** Mark areas with numeric/visual selection; irreversible confirmation; remove intersecting objects via licensed engine OR render pages, burn rectangles into pixels and rebuild all pages with no original streams/metadata/attachments.
**Release gate:** Independent text/object extraction and visual checks; raster mode loses searchable text and vectors; never export overlay as redaction; gate until secure.

### 30. Compare PDF · Phase 2
Route: `/compare-pdf`. Engine: PDF.js + text diff + pixelmatch.
**Implementation:** Select two docs, align by index or explicit mapping; compare text and normalized raster pages; show side-by-side differences.
**Release gate:** Test additions/deletions/page shifts, pixel noise threshold; difference detection not proof of identical underlying objects.

## Intelligence

### 31. AI PDF Summarizer · Phase 3
Route: `/summarize-pdf`. Engine: Transformers.js + PDF.js.
**Implementation:** Extract text/OCR, choose length, chunk within model budget, local summary with page ranges and extractive fallback.
**Release gate:** Known facts and missing pages checked; flag hallucinations/truncation; no unsupported languages claim.

### 32. Translate PDF · Phase 3
Route: `/translate-pdf`. Engine: Local ONNX translation.
**Implementation:** Choose verified language pair, segment text, translate locally, side-by-side review, export text/new typeset PDF.
**Release gate:** Check ordering and language coverage; original layout not guaranteed.

### 33. PDF to Markdown · Phase 2
Route: `/pdf-to-markdown`. Engine: PDF.js + layout heuristics.
**Implementation:** Extract blocks/headings/lists/table candidates; show editable preview and Markdown download; optional OCR.
**Release gate:** Verify reading order, escape Markdown and sanitize preview; tables approximate.

## Extras

### 34. Chat with PDF · Phase 3
Route: `/chat-with-pdf`. Engine: Local embeddings + local LLM.
**Implementation:** Extract/chunk, retrieve evidence, answer with page links, clear history on doc switch.
**Release gate:** Test absent answers, injection, valid citations and no external inference.

### 35. PDF to Mind Map · Phase 3
Route: `/pdf-to-mind-map`. Engine: Local generation + graph layout.
**Implementation:** Generate bounded schema of nodes/edges with page references, validate and let user edit; export SVG/JSON.
**Release gate:** No orphan edges or duplicate IDs; sanitize labels, accessible outline alternative.

### 36. PDF to Audio · Phase 4
Route: `/pdf-to-audio`. Engine: Verified local TTS.
**Implementation:** Select pages/voice/rate, synthesize chunks locally, concatenate valid audio, provide player and download.
**Release gate:** Validate real audio and offline behavior; browser speech playback alone is not downloadable audio; no network voices.

### 37. PDF to Text · Phase 1
Route: `/pdf-to-text`. Engine: PDF.js.
**Implementation:** Extract page text, preserve page separators, option for line breaks, preview/copy/download UTF-8 text.
**Release gate:** Compare known text, explain scans require OCR and reading order caveat.

### 38. PDF to JSON · Phase 3
Route: `/pdf-to-json`. Engine: PDF.js + schema validation.
**Implementation:** Export page/block text and coordinates deterministically; optional local schema extraction with preview and validation.
**Release gate:** Valid JSON and source positions; no invented fields; distinguish raw vs inferred.

### 39. Extract Images · Phase 2
Route: `/extract-pdf-images`. Engine: Verified PDF image extraction adapter.
**Implementation:** Enumerate embedded raster images through supported engine API, preview, choose and export bytes/decoded images ZIP.
**Release gate:** Check distinct image dimensions/masks; if only page rendering available, label as page images not embedded extraction.

### 40. Handwriting to Text · Phase 4
Route: `/handwriting-to-text`. Engine: Verified handwriting ONNX OCR.
**Implementation:** Select scanned handwritten pages/regions, preprocess images, local recognition with editable review and text export.
**Release gate:** Test handwritten samples and confidence; printed OCR not equivalent; defer if model/device unsupported.

### 41. AI Privacy Scanner · Phase 3
Route: `/pdf-privacy-scanner`. Engine: Local NER + regex.
**Implementation:** Extract text, highlight likely PII regions and categories, user review; offer secure redaction only if ready.
**Release gate:** Known positive/negative examples and scans; no guarantee all PII detected.

### 42. Find Duplicate Pages · Phase 2
Route: `/find-duplicate-pdf-pages`. Engine: PDF.js + local hash.
**Implementation:** Render consistent page thumbnails, hash pixels/text, group exact/near matches with threshold; user chooses removals.
**Release gate:** Check false positives and rotated/cropped cases; never auto-delete.

### 43. Remove Metadata · Phase 2
Route: `/remove-pdf-metadata`. Engine: QPDF/pdf-lib verified sanitation.
**Implementation:** List document info and XMP if available, choose removal, strip supported metadata and optionally attachments via verified engine.
**Release gate:** Inspect output objects/XMP/attachments; explain what remains; not full anonymity or sanitization guarantee.

### 44. Resize PDF · Phase 1
Route: `/resize-pdf`. Engine: pdf-lib.
**Implementation:** Choose target page size, fit or scale content with margins; copy/embed pages into new dimensions or transform safely.
**Release gate:** Check dimensions, clipping, rotation; warn embedding may lose forms/annotations.

### 45. PDF Flashcards · Phase 3
Route: `/pdf-flashcards`. Engine: Local generation.
**Implementation:** Choose count/topic/pages, generate schema Q/A + page source, review/edit, export JSON/CSV.
**Release gate:** Validate source, escape CSV injection, no fabricated facts.

### 46. PDF to Quiz · Phase 3
Route: `/pdf-to-quiz`. Engine: Local generation.
**Implementation:** Generate bounded MCQ/short questions, answers, explanation and page sources; editable review and practice mode.
**Release gate:** Verify one correct option and citations; no unreviewed factual guarantee.

### 47. PDF Keyword Extractor · Phase 3
Route: `/pdf-keyword-extractor`. Engine: TF-IDF/RAKE or local embeddings.
**Implementation:** Extract normalized text, choose count/language, rank terms with page occurrences and export.
**Release gate:** Compare expected terms, handle stopwords and empty text; no AI requirement for deterministic mode.

### 48. AI PDF to Presentation · Phase 4
Route: `/pdf-to-presentation`. Engine: Local generation + PptxGenJS.
**Implementation:** Generate source-linked slide outline, review/edit, export real PPTX with safe text/theme.
**Release gate:** Validate PPTX structure and slide content, citations and layout; no fabricated charts.

### 49. PDF Workflow Builder · Phase 4
Route: `/pdf-workflow`. Engine: Typed adapter orchestration.
**Implementation:** Select compatible ready tools in sequence, configure each, preview plan and estimated limits; run local sequentially, cancel and download final output.
**Release gate:** Validate type compatibility, intermediate cleanup and partial failure; no arbitrary scripts or hidden network.
