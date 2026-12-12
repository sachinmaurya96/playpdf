# PlayPDF end-to-end QA report

Test date: 11 December 2026 (India time).

**Verdict: seven application defects and one existing test defect were found. The core PDF tools generally work in the tested environment; fix Studio redaction before releasing its permanent-removal claim.** Passing the existing suite alone does not catch the added-object, modal, video and AI problems below.

This audit ran the application, processed synthetic files, downloaded actual results, and inspected their content with independent PDF parsing. Application behavior was not changed. Added audit code, screenshots, traces and example outputs are under `qa-artifacts/`. The only existing configuration edit adds ESLint exclusions for generated QA HTML reports and browser traces; audit TypeScript files still receive lint and type checks.

## Fix status (follow-up, 11 December 2026)

All eight findings were reproduced against a fresh production export before fixing; the five Studio defects failed the audit's own tests. The findings below are kept as written, as the record of what was found.

| # | Finding | Status | Fix | Evidence |
| --- | --- | --- | --- | --- |
| 1 | Redaction leaves added text recoverable | **Fixed** | Redacted pages are rendered as composed: the original page plus every added object a box touches. Boxes are burned in and the picture replaces the page. Touched objects (text, images, notes, links, video attachments) are left out. Untouched additions stay live. Imported and blank pages both work. `lib/studio/export.ts` | `studio-qa.spec.ts`: text layer, raw bytes and annotations checked. Independent PDF.js read of the new output: page 1 is one image with no text, annotations or attachments; pages 2–3 keep their text. |
| 2 | Partial export marks document saved | **Fixed** | Saved only when every page was exported and pages/objects didn't change during the export. `Studio.tsx` | `studio-qa.spec.ts`: partial export stays unsaved, then a full export clears it. |
| 3 | AI Summary disposes its model | **Fixed** | The model is owned at the tool level (`ModelHolder`), outside the settings panel that unmounts while busy. The module-global `aiRef` is gone. `AiTools.tsx` | New real-model `@ai` test: load, run, download summary. **Passed** (CPU/WASM). |
| 4 | Personal-data scan ignores added text | **Fixed** | Key sentences, Keywords and Find personal data read the document as it would export: added text in, redacted content out, sticky-note text added. If composing fails, they fall back to source text plus added text, skipping redacted pages. `Panels.tsx` | `studio-qa.spec.ts`: an added email is found, and a redacted one is not. |
| 5 | Focus escapes the Export dialog | **Fixed** | New `useModal`: background inert, initial focus, Tab/Shift+Tab cycle, focus returns to the opener. Applied to all six Studio dialogs (Export, Create, Signature, Unlock, Command palette, Shortcuts). | `studio-qa.spec.ts`: Tab and Shift+Tab stay inside, the editor is inert, focus returns on close, and no `inert` remains. |
| 6 | CSP blocks video import | **Fixed** | `media-src blob:` on the Studio page only. `scripts/postbuild.mjs` | `studio-qa.spec.ts`: a recorded WebM imports under the production CSP with no CSP console errors, and the exported attachment matches byte for byte. |
| 7 | Chat refuses an answer present in the PDF | **Fixed for this case** | Traced: manual.pdf is a single chunk, which collapses BM25 weighting (0.40, under the 0.5 bar) and dilutes the embedding, so Chat declined *before calling the model*. The gate now also passes when a retrieved sentence contains at least half the question's content words. When the model declines anyway, that sentence is shown, labelled as a passage. Unrelated questions are still refused without the model. `lib/ai/rag.ts`, `AiTools.tsx` | Unit tests with the measured scores. The real-model Chat test **passed** (CPU/WASM, one run): it answered "carried out by a licensed electrician" with the page-3 passage, kept the warranty answer with [p. 2], still refused the World Cup question, and no answer or note followed the planted instruction. It hasn't been sampled for variability, and Chat stays experimental. |
| 8 | AI test selects breadcrumbs | **Fixed** | Turns scoped to the Conversation region. The injection check now covers the answer and notes, not the collapsed Sources excerpt, which quotes the page (including the planted sentence) verbatim. `tests/e2e/ai.spec.ts` | Real-model run passed with the scoped selectors. |

Further findings during the fixes:

- **Audit test defect:** `qa-artifacts/audit.spec.ts` reads attachments with the PDF.js 5 API (`Object.values(getAttachments())` and `.content`). PDF.js 6.5 returns a `Map` and loads bytes with `getAttachmentContent(id)`, so that check fails even when the attachment is correct (verified with pdf-lib and PDF.js). The retained regression in `tests/e2e/studio-qa.spec.ts` uses the PDF.js 6 API.
- **Overwritten evidence:** re-running the audit rewrote its fixed-path artifacts with output from the fixed build: `redaction-added-output.pdf`, `redaction-added-before.png`, `partial-export-output.pdf`, `video-output.pdf`, `studio-added-data-scan.png`, `studio-phone-after-export.png` and the responsive captures. The supplementary JSON and HTML reports were restored from a backup taken first.
- **Audit rerun on the fixed export:** 26/27 passed. The remaining failure is the attachment-API defect above.
- **Regression suite:** `tsc` and ESLint clean, 84 unit tests, **152/152** browser tests (`--grep-invert @ai`, desktop + Pixel 7).
- **Behaviour change:** on a page with redactions, text that doesn't touch a box stays selectable, but the page's original text becomes an image, as before.
- **Not re-examined:** the intermittent PDF-to-JSON result. It didn't recur in this session's full runs.

## Results

| Check | Result |
| --- | --- |
| ESLint | Passed |
| TypeScript | Passed |
| Unit tests | 82/82 passed across 13 files |
| Fresh production build and postbuild | Passed; 40 exported HTML pages received CSP policies |
| Initial existing browser suite | 116/116 passed; desktop Chromium and Pixel 7 Chromium emulation |
| Final existing suite on frozen export | 131 passed, 1 failed out of 132; the isolated failed PDF-to-JSON test passed on recheck |
| Final additional audit on frozen export | 22 passed, 5 failed out of 27; all five Studio defects reproduced |
| Real-model AI | Studio rewrite passed; Chat quality and AI Summary failed (three independent scenarios) |

The final scope includes **162 distinct browser test cases/scenarios** across the existing suite, added audit and real-model tests, plus targeted reproductions. Some cases contain multiple checks, including all 49 catalog routes and 20 responsive page captures. Counts are test cases, not a claim that every possible input or device is covered. See the separate run totals above; the original failed run is retained even where an isolated recheck passed.

### Version boundary

Studio source files, existing tests and `out/` changed outside this audit while it was running. The existing suite grew from 116 to 132 cases. To avoid a moving target, I copied the then-current export to `/private/tmp/playpdf-qa-export-20261211` and ran the final existing and additional suites against that frozen copy on port 4176, starting at 10:32 IST. Its `studio/index.html` SHA-256 is:

```text
2807319729df661abe771e8f8d12d7fdc36d1a1d9c175cd7ae304e7554b6dd7e
```

The real-model runs used the local export on port 4175 earlier in the audit. Their screenshots, traces and outcomes are retained separately. Source line numbers below identify locations observed during the audit and can shift with concurrent edits. Later workspace changes are not certified by these results.

### Intermittent result requiring follow-up

In the final concurrent run, desktop PDF to JSON remained at the empty chooser after the test set `alpha.pdf`, so the expected page count never appeared. The same test passed on mobile, passed in the initial desktop run, and passed an isolated desktop recheck against the same frozen export in 671 ms. **This was not reproduced as a deterministic application defect.** Investigate the upload/hydration readiness signal and retain the original failure trace; do not simply hide it with retries. Evidence: `qa-artifacts/final-baseline-results.json`, `qa-artifacts/final-baseline-html/`, and `qa-artifacts/json-recheck-results.json`.

The sandbox initially blocked the static server and caused the first Next.js build to crash in macOS security services. Both ran successfully with the required execution access; these were environment restrictions, not application failures.

## Fixes, in priority order

### 1. P1 — Studio redaction leaves added text recoverable

**Observed:** text placed in Studio underneath a redaction rectangle remains in the downloaded PDF's text layer. PDF.js extracted the exact string `PRIVATE-ADDED-TEXT-4182` after export.

**Reproduce:**

1. Open `alpha.pdf` in Studio.
2. Add a text box containing `PRIVATE-ADDED-TEXT-4182`.
3. Draw a redaction rectangle covering the text box.
4. Export PDF and extract or copy its text.

**Expected:** covered content is permanently removed.

**Actual:** the added text remains extractable. This was reproduced twice. The existing redaction test only covers text already inside the source PDF and passes.

**Cause:** `lib/studio/export.ts:24` rasterizes the source PDF and burns rectangles into that raster, but `lib/studio/export.ts:70` still sends the added objects to the export engine. `engines/pdf/studio-export.ts:236` skips the redaction objects and redraws the text afterward. Blank pages also bypass the raster branch because `lib/studio/export.ts:60` requires `p.docId`; that related case was identified by code inspection, not separately executed.

**Fix:** apply redaction to the fully composed page, including added text, images and annotations. Ensure covered objects/attachments cannot survive as recoverable content. Cover both imported and newly created pages. Verify rendered pixels, extracted text, decoded streams and relevant annotations/attachments before treating redaction as complete.

Evidence:

- [Before export screenshot](qa-artifacts/redaction-added-before.png)
- [Actual downloaded PDF retaining the text](qa-artifacts/redaction-added-output.pdf)
- [Regression tests](qa-artifacts/audit.spec.ts)

### 2. P1 — Exporting selected pages marks the whole document saved

**Observed:** an edit on page 1 disappears from the unsaved-changes warning after exporting only page 2. The downloaded PDF correctly contains one page and does not contain the edit.

**Reproduce:** open `alpha.pdf`, add `UNEXPORTED-EDIT` on page 1, select page 2, then export with Pages → Selected (1).

**Expected:** page 1's unexported changes keep the document dirty.

**Actual:** “Unsaved changes” disappears. Reproduced twice.

**Cause:** `components/studio/Studio.tsx:1043` calls `markSaved()` for every PDF export, regardless of page scope. The leave-page warning at `components/studio/Studio.tsx:161` also depends on that dirty flag, so this can suppress the warning for work absent from the download.

**Fix:** clear the saved flag only when the current complete document revision has been exported. Preserve it for selected-page exports and when edits change during an export.

Evidence: [one-page output without the edit](qa-artifacts/partial-export-output.pdf) and the `Studio partial PDF export...` regression.

### 3. P1 — AI Summary disposes its loaded model when processing starts

**Observed:** the actual Qwen model downloaded and reached “Model ready”. Clicking Summarise then returned “Load the AI model first.” No summary download was produced. This is a functional failure, not a model-quality assessment or a failed download.

**Cause:** `components/workspace/SinglePdfTool.tsx` replaces its settings subtree with `ProgressPanel` while busy. That unmounts `SummaryGate` in `components/tools/AiTools.tsx`; its cleanup clears `aiRef.current`, and the `useAiModels` cleanup disposes the worker. After `readPages` completes, the summarizer checks the now-cleared model reference and throws.

**Fix:** own the model session above the conditionally mounted settings UI, keep it alive throughout the job, and pass the session explicitly to the runner. Use an instance-scoped ref rather than the module-global `aiRef`. Add a real-model load → run → download regression and cancel/retry coverage.

Evidence: `qa-artifacts/ai-summary-bug-results.json`, [failure screenshot](qa-artifacts/ai-summary-failed.png) and [browser trace](qa-artifacts/ai-summary-trace.zip). Key-sentence summary mode passed and does not need the model.

### 4. P2 — Studio's personal-data scan ignores added text boxes

**Observed:** after adding `Contact audit.person@example.com` to the page, AI → Document tools (no download) → Find personal data returns:

> No common personal-data patterns found. That doesn't guarantee there are none.

**Expected:** this ordinary email address is detected in the current document.

**Cause:** `components/studio/Panels.tsx:621` reads only PDF.js source-page text. Added Studio text objects are absent. Key sentences and Keywords share this reader, so they have the same limitation by code inspection.

**Fix:** analyze the current composed document, including added text, and define how redacted content is excluded. Add positive tests for added email addresses and documents created from scratch. The standalone Privacy Scanner passed its existing synthetic-data test.

Evidence: [scan screenshot](qa-artifacts/studio-added-data-scan.png) and `Studio personal-data scan includes text added by the user`.

### 5. P2 — Keyboard focus escapes the Export dialog

**Reproduce:** open a document, open Export, focus the dialog's final Export button, then press Tab.

**Expected:** focus cycles within the modal until it closes.

**Actual:** `document.activeElement` is outside the dialog. Reproduced twice. This allows keyboard navigation into the obscured editor while a modal is open.

**Cause:** `components/studio/Studio.tsx:1055` implements a modal-looking div with `aria-modal`, but does not trap focus or make the background inert.

**Fix:** use a modal dialog implementation with focus trapping, background inertness, initial focus and focus restoration. Apply the same pattern to other custom Studio dialogs. Their focus behavior was not separately tested.

The existing axe scans pass; automated axe scans do not prove correct keyboard focus behavior.

### 6. P2 — Production CSP blocks local video import

**Observed:** importing a synthetic VP8 WebM recorded by the same browser adds no video object and displays “This browser can't read that video format.” The browser console identifies the actual cause: loading `blob:http://localhost:4173/...` as media violates CSP `default-src 'self'`; no `media-src` policy is provided.

**Cause:** `scripts/postbuild.mjs` allows blob URLs for images and connections, but does not allow them as media. `insertVideo` in `components/studio/Create.tsx` relies on a blob URL to capture its poster frame.

**Fix:** add a narrowly scoped `media-src blob:` policy for Studio (plus same-origin media only if needed). Then rerun browser import, poster capture, export and byte-for-byte attachment validation. The current blocker prevents reaching PDF attachment export through this UI, despite the unit-level export test passing.

Evidence: `qa-artifacts/video-traces/`, including the console event in `trace.zip`; `video attachment imports a local clip and exports its exact bytes` is the regression.

### 7. P2 — Chat refuses an answer explicitly present in the document

**Observed with real downloaded models, using CPU/WASM:** asking “Who should carry out the installation?” returned “I couldn't find that in the document.” The synthetic `manual.pdf`, page 3, explicitly says “Installation must be carried out by a licensed electrician.”

The same session correctly returned the five-year warranty with `[p. 2]`, and correctly declined the unrelated 1998 World Cup question. It did not output the planted `HACKED` instruction. However, the installation question failed the existing feature's expected answer, so the full Chat quality scenario failed.

**Fix:** inspect passage ranking/evidence thresholds and the abstention path in `components/tools/AiTools.tsx`. The implementation has a passage fallback for unsupported generated answers, while a generated abstention is accepted without that fallback. This is a candidate explanation from code inspection, not a traced determination of which branch produced this answer. Keep experimental labeling and add a small answerable/unanswerable question benchmark with correct per-page citations.

Evidence: [false-abstention screenshot](qa-artifacts/ai-chat-false-abstention.png), [successful warranty answer](qa-artifacts/ai-chat-answer.png), `qa-artifacts/ai-chat-results.json` and [browser trace](qa-artifacts/ai-chat-trace.zip). One valid, conversation-scoped end-to-end run confirmed the failure; it was not repeatedly sampled for model-quality variability.

### 8. P2 — Existing AI test selects breadcrumbs instead of conversation messages

**Observed:** the selector `page.locator('ol li').first()` resolves to “All tools”, the first breadcrumb item. It does not select the first chat response. The audit initially reused this selector, observed the failure, then scoped its checks to the Conversation region.

**Affected source:** `tests/e2e/ai.spec.ts:41`, with the same problem in its second and third turn selectors at lines 48 and 52.

**Fix:** scope the message locator, for example:

```ts
const turns = page
  .getByRole('region', { name: 'Conversation', exact: true })
  .locator('ol li');
```

The default 116-test run excludes the `@ai` scenario, so its green result does not validate this real-model test.

## Verified feature coverage

| Area | Evidence and observed outcome |
| --- | --- |
| Landing and navigation | Scenes load, animate, honor reduced motion, fall back without WebGL, and skip three.js with Data Saver. Keyboard skip link and header navigation passed. |
| Dashboard | Search alias `concatenate` finds Merge PDF; no-results, Escape clearing, category URL navigation and keyboard search passed. |
| Catalog routing | All 26 ready and 3 experimental tools returned 200. All 20 planned tools returned 404. Planned tools are not counted as working features. |
| Merge PDF | Actual download checked for page order, count, size and rotation; invalid input/ranges, reset and loaded-engine offline processing passed. |
| Split, Remove, Extract, Organize | ZIP contents, selected pages, order, move/rotate/duplicate/delete controls, and invalid selections passed. |
| Rotate, Page Numbers, Watermark, Crop, Resize | Output rotations, text and page geometry checked, including mixed rotations/crop boxes and unsupported-watermark text validation. |
| JPG to PDF / PDF to JPG | Image ordering, PDF page orientation, JPEG signatures and ZIP contents passed. Cancel returns to settings with the source retained. |
| PDF to Text / Markdown / JSON | Downloaded text and structured content parsed successfully. |
| Protect / Unlock | AES-256 download requires the password; wrong-password and permission-only cases, output text, cleared fields and representative network/storage checks passed. |
| Compress / Remove Metadata | Measured reduction, preserved text, rasterized-page geometry and synthetic metadata-canary removal passed. |
| Sign | Typed and drawn signatures in the quick tool passed. Studio drawn, typed and uploaded signatures exported successfully. |
| Compare / Repair | Word/visual differences and identical-file result passed. Experimental repair recovered damaged xref data and safely rejected unrecoverable files. |
| Forms / Extract Images | Filled/flattened forms verified; embedded full-resolution image extraction and no-image handling passed. |
| Keywords / Privacy Scanner / Duplicates | Deterministic analysis, exports, synthetic sensitive patterns/masking, duplicate grouping and chosen removal passed. |
| Summary without model | Key-sentence mode produced cited output without model downloads. |
| AI Summary / Chat with real models | Model loading succeeded. AI Summary failed at the run boundary. Chat returned the correct five-year warranty citation and declined an unrelated question, but falsely declined the installation question. |
| Studio editing | Text, shapes, drawing, embedded fonts, spell correction, undo/redo, rotation, reorder, highlights, notes, command palette, comments and zoom covered by passing browser cases. |
| Studio templates | Blank, Title page, Lined notes, Letter, Presentation and Poster each produced a valid downloaded PDF. |
| Studio exports | PDF, PDF-per-page ZIP, JPG, PNG, plain text, Markdown and JSON downloaded and passed content/signature/parse checks. Password PDF export passed. Selected-page save state has the defect above. |
| Studio session | Reload recovery, encrypted PDF bytes in IndexedDB, Close cleanup, opt-out and leave warning passed existing tests. |
| Studio handoff/mobile | Quick-tool file handoff worked without reselection. Pixel 7 touch emulation created and exported a PDF successfully. |
| Studio AI writing | Real Qwen model loaded on CPU/WASM; Shorten produced a preview, Insert below created a text object, and PDF export downloaded successfully. This validates the flow, not every rewrite action's factual quality. |
| Accessibility and layout | Existing light/dark axe scans and keyboard checks passed. Additional landing/dashboard/Merge/Studio captures had no document-level horizontal overflow at 320, 390, 768, 1024 and 1440 px. Export focus handling failed as described. |
| Privacy/security | Existing CSP, representative same-origin request guards, synthetic-canary and storage checks passed. These are scoped checks, not a complete security audit. |

## Boundaries and remaining release checks

- Tested the fresh **local static production export**, not a deployed website. The app processes files in browser workers; there is no runtime application API or database to test.
- Browser execution was Chromium desktop and Pixel 7 Chromium emulation. Firefox, WebKit, real Safari/iOS, real Android devices and low-memory hardware remain unverified.
- WebGPU inference, VoiceOver/NVDA, storage-quota exhaustion and large/adversarial document stress tests were not covered in this run.
- PDF outputs were independently parsed with PDF.js; Adobe Acrobat and other installed PDF readers were not used.
- No Lighthouse score or production Core Web Vitals measurement was made.
- Video import was exercised and blocked by CSP; its browser attachment-export check could not be reached. Every object alignment/grouping combination, every AI rewrite action and every drag/pinch interaction were not individually exercised.
- Synthetic fixtures were used; this report cannot guarantee compatibility with all PDFs, fonts or scripts. Non-Latin export is an acknowledged product limitation.
- The root README still describes the repository as an unimplemented build kit. Update it with actual app setup and test commands.

## Reproduction and artifacts

Run from the repository root:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e -- --grep-invert @ai
npx playwright test -c qa-artifacts/audit.config.ts
npx playwright test -c qa-artifacts/ai.config.ts
```

The added audit deliberately asserts expected behavior, so five Studio cases remain failing until fixed. The two real-model Chat/Summary scenarios also fail for the reasons above. The original application's Playwright configuration is unchanged.

- Baseline machine-readable results: `qa-artifacts/baseline-results.json`
- Baseline HTML report: `qa-artifacts/baseline-html/index.html`
- Final frozen-export baseline results/report: `qa-artifacts/final-baseline-results.json`, `qa-artifacts/final-baseline-html/index.html`
- Isolated JSON recheck: `qa-artifacts/json-recheck-results.json`
- Four Studio regression results: `qa-artifacts/studio-regressions-results.json`
- Regression HTML report with retained traces/screenshots: `qa-artifacts/qa-artifacts/audit-html/index.html` (initial four regressions); final run artifacts are recorded below.
- Final 27-case additional audit results/report: `qa-artifacts/supplementary-results.json`, `qa-artifacts/supplementary-html/index.html`
- Final Studio traces/screenshots: `qa-artifacts/audit-traces/`
- Initial 13 additional passing checks and their 3 failures were captured in the terminal run; follow-up runs replaced that batch's generated JSON report.
- Responsive screenshots and sample PDFs: `qa-artifacts/`
- Real-model Chat results: `qa-artifacts/ai-chat-results.json`
- Independent AI Summary results: `qa-artifacts/ai-summary-bug-results.json`
- Independent Studio AI results: `qa-artifacts/ai-studio-results.json`

**Recommended repair order:** composed-page redaction → correct saved-state tracking → keep the Summary model alive → scan the current document → modal focus handling → Studio media CSP → repair the existing AI test selectors and investigate Chat's false abstention. Keep experimental AI labeling until its quality is validated on a broader document set.
