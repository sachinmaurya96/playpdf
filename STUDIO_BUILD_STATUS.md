# PlayPDF Studio — build status

Last updated: 2026-12-11. Everything listed as implemented has automated test evidence (below). Studio extends the existing app: all 26 ready Quick Tools, their routes and their engines are unchanged.

## Architecture

| Layer | Where | Notes |
|---|---|---|
| Route | `app/studio/page.tsx` | Static, SEO-friendly page: full-screen editor plus an honest "can / can't yet" section. In sitemap, header and footer. |
| Session store | `lib/studio/store.ts` | Immutable snapshots with a bounded history (100). One user action = one undo step; drags use `beginTransaction`/`endTransaction`. Source PDFs and images live in `assets` (outside React state and history). `useSyncExternalStore` subscriptions. |
| Document model | `lib/studio/types.ts` | Pages reference a source by id plus page index (no per-edit PDF reserialisation). Objects (text, image, rect, ellipse, line, arrow, ink, highlight, underline, strike, note, redact) are stored in page-visual points. |
| Sources | `lib/studio/docs.ts` | PDF.js handles per source. Encrypted PDFs are opened via QPDF decrypt with the user's password. Size and page budgets are shared with the Quick Tools. |
| Export engine | `engines/pdf/studio-export.ts` (pdf-lib, in `workers/pdf.worker.ts`) | Composes pages from any sources, blank pages and redaction rasters, then draws objects with the same `visualToPdf` mapping as the Quick Tools. Notes and links become real PDF annotations. |
| Export pipeline | `lib/studio/export.ts` | Reuses existing worker ops: metadata removal, QPDF optimise/encrypt, split, ZIP, PDF.js rendering and text, Markdown/JSON analysis. Every PDF is re-opened by PDF.js; encrypted output is password-verified. |
| UI | `components/studio/*` | `Studio.tsx` (top bar, ribbon, status bar, export and unlock dialogs, shortcuts); `Canvas.tsx` (virtualised PDF.js pages, text layer, object layer, tools); `Panels.tsx` (pages, search, outline, properties, layers, document, AI); `AiRewrite.tsx` (lazy-loaded local model). |
| Handoff | `lib/studio/handoff.ts` | "Edit in Studio" on tool pages and on PDF results passes the in-memory `File` through client-side navigation, so there's no reselecting and nothing is persisted. |

No new runtime dependencies were added. Fabric.js, Tiptap and Zustand were evaluated against the existing stack and not needed: the object layer is plain DOM/SVG, and the store uses React's `useSyncExternalStore`.

## Implemented (Mode A: original layout editing)

- **Redesign (2026-12-11):** a calmer, more professional workspace.
  - A slim top bar puts the document name, its save state and a central **Search tools and actions (⌘K)** field together.
  - Ribbon tabs are pills. The ribbon can be collapsed for more room, and the Home tab now holds the everyday set (select, pan, text, styles, image, signature, comment, draw, marker, duplicate, delete).
  - Side panels float as cards over a dotted canvas. Page thumbnails show their checkbox and move buttons only on hover or focus (always on touch screens).
  - Pressed tools, selected tabs and badges use the darker blue so they pass WCAG AA (they measured 4.44:1 before).
- **Command palette (⌘K):** about 100 actions in one searchable list, grouped (Document, Tools, Insert, Pages, Edit, View, AI and privacy, Help), with shortcuts shown. Disabled actions say so. Typed answers are understood: "page 3" offers *Go to page 3*, and "150%" offers *Zoom to 150%*. It's an accessible combobox with a listbox, arrow keys, Enter and Esc. **?** opens a keyboard-shortcuts sheet.
- **Tool dock:** a floating vertical dock beside the page with every drawing and markup tool (select, pan, text, rectangle, ellipse, shapes, line, arrow, pen, highlighter, eraser, comment, redact) plus image and signature. Tooltips show shortcuts. It's hidden on phones, where the bottom ribbon carries the tools.
- **Object bar:** select a shape, drawing, mark, note or picture (one or several) and a floating bar offers line colour, fill or no fill, line width, dashes, opacity, bring to front, send to back, duplicate and delete. Text keeps its own format bar.
- **Signatures:** draw (speed-sensitive stroke, pen pressure), type (in the embedded Caveat handwriting font) or upload. The result is trimmed to a transparent PNG and placed small at the bottom right, ready to drag. Nothing is stored beyond the document itself.
- **Comments panel:** a fourth navigator tab lists every sticky note and text mark in page order. Clicking one jumps to it and selects it.
- **Start here inspector:** with nothing selected, the properties panel offers Add text, Add image, Add signature, Add comment, Number pages and Find in document, plus the ⌘K and ? hints. It used to be an empty message.
- **Zoom gestures:** ⌘/Ctrl + scroll and trackpad pinch zoom at the pointer, and two-finger pinch on touch screens; the point under your fingers stays put.
- **Work survives a reload:**
  - The document state is saved in this tab's sessionStorage.
  - PDF, image and video bytes are too big for sessionStorage (about 5 MB), so they go into IndexedDB, encrypted with AES-256-GCM under a random per-tab key kept only in sessionStorage. Each file is written once; files no longer used are deleted.
  - After a reload or crash, Studio restores the document, edits and unsaved flag ("Restored your work from this tab").
  - Closing the tab drops the key. Leftovers can't be read and are deleted by any later Studio visit, using a 12-hour heartbeat. Close in Studio erases everything at once.
  - "Keep work on reload" in the File tab, or in ⌘K, turns it off for the tab.
  - Leaving with work you haven't exported still triggers the browser's own "leave site?" prompt. Single-task tools are unchanged and store nothing.
- **Accessibility:** the canvas is now a focusable, labelled region ("Document pages"), so keyboard users can scroll it. axe reported this as `scrollable-region-focusable`.

- **Open/new:** open PDF (including password-protected, with its password), new blank document, merge more PDFs, images as pages, rename, close, unsaved-changes indicator, leave-page warning.
- **Create a PDF:** a centred welcome card with Open PDF, Create a PDF and one-click templates. The Create dialog offers six templates (Blank, Title page, Lined notes, Letter, Presentation 16:9, Poster), sizes A4, US Letter, A5, Square and Slide, portrait or landscape, 1–50 pages, and a name. Everything a template adds is ordinary editable objects.
  - Template cards show each template's real first page, drawn by the editor's own renderer (`PagePreview`).
  - The dialog body scrolls while its Create and Cancel buttons stay on screen. Templates are a radio group, and double-clicking a card creates it straight away.
  - A fresh template counts as unchanged: no "Unsaved changes" and no leave prompt until it's edited. Starting a template, from anywhere, over edited work asks first.
  - Pages are shown at 100%, or smaller when they wouldn't fit across, so 16:9 slides and landscape pages aren't cut off on laptops or phones. Fit width now measures inside the dock padding.
- **Page thumbnails** show everything added to a page (text, shapes, lines, pictures), on top of the original PDF page. Hairlines are drawn at least a pixel wide so ruled lines stay visible.
- **Writing (Medium-style):** on blank pages, click anywhere to start writing at the cursor. Enter starts the next block below; Shift+Enter adds a line break. A "+" beside the cursor (or typing "/") inserts Title, Heading, Subheading, Body, Quote, bulleted or numbered lists, a divider, an image, a video or a shape right there. Markdown shortcuts work too: `# `, `## `, `### `, `> `, `- `, `1. `. A floating format bar above a selected text box has style, font, size −/+, bold, italic, underline, colour, alignment and bullets.
- **Voice typing (rebuilt 2026-12-11 on local Whisper):** the microphone beside the "+" writing control now uses **Whisper base** (`onnx-community/whisper-base`, revision `27a07b4`, Apache-2.0, q8, about 80 MB) running in the AI worker with Transformers.js.
  - The first use shows the usual consent step. The model downloads once and is cached, and nothing is fetched before consent.
  - The microphone opens only on Start recording. The recording stays in the tab and is resampled to 16 kHz mono on this device. Stop transcribes it there and inserts the text at the cursor as ordinary editable text.
  - Languages: automatic detection plus 15 common ones, Hindi among them. Whisper base is most accurate in English.
  - A level meter and timer show it's listening. Recordings stop automatically after 5 minutes. Hiding the tab, closing the panel or closing the block turns the microphone off and discards that recording.
  - No audio upload and no remote speech service. Whisper works in current Chrome, Edge, Firefox and Safari, unlike the earlier `SpeechRecognition(processLocally)` approach, which most browsers lacked, so the Start control never appeared.
  - Verification: `tests/e2e/dictation.spec.ts` (consent before download, no microphone before Start, nothing fetched from huggingface.co beforehand), plus the real-model `tests/e2e/voice-ai.spec.ts` (`RUN_AI=1`, macOS). That test feeds macOS `say` speech through Chrome's fake microphone into the real model. It **passed**: "The warranty lasts five years." became "The warranty lasts 5 years.", went onto the page and into the exported PDF, and only model files were requested (GET). A real human microphone, other languages and non-Chromium browsers weren't tested.
- **Writing fixes (2026-12-11):**
  - Enter now saves a text box and Shift+Enter adds a line, matching the click-to-write block.
  - Re-editing a box puts the caret at the end. It used to select all the text, so the first key replaced everything.
  - An Enter that confirms an input-method word (e.g. Hindi transliteration) no longer ends the writing block and drops the word.
  - Words typed in an unfinished writing block now trigger the leave-page warning. Tested in Chromium and WebKit, and in `dictation.spec.ts`.
- **Typography:** nine fonts. The three standard PDF fonts are joined by six self-hosted OFL fonts (Inter, Montserrat, Lora, Merriweather, Playfair Display and Caveat handwriting), Latin WOFF from `@fontsource`. These are subset-embedded into the export with `@pdf-lib/fontkit`, so the PDF matches the screen and its text stays selectable. Caveat has no italic, so the upright face is used. Seven text style presets (ribbon, properties and format bar), plus letter spacing (glyphs placed individually and still extractable as the word), line spacing and alignment.
- **Spell check (live, on this device):** misspellings are underlined as you type, in the composer and in text-box editing. Hover shows a pointer; clicking the word opens suggestions, Ignore and Add to dictionary. Detection and candidates come from a self-hosted English Hunspell dictionary (`dictionary-en` + `nspell`, in a worker, fetched same-origin on first use). Optional, after a one-click, size-labelled download, `Xenova/albert-base-v2` (Apache-2.0, q8, 41 MB, pinned revision `4858956c…`) re-ranks the candidates by how well each fits the sentence. Checked in Node and in the browser: "I went to the stor…" ranks *store* first, "bedtime ___" ranks *story*, "___ the soup" ranks *stir*, "I will ___ you" ranks *meet*, and "The ___ was delicious" ranks *meat*. Personal dictionary and ignore list live in memory only.
- **Shapes and drawing:** rectangles, ellipses, stars, triangles, diamonds, hexagons and speech bubbles (shape picker), dashed borders, lines, arrows, pen and eraser (Insert tab), all with colour, fill and width.
- **Video:** a local poster frame is captured with `<video>` + canvas, and the video file (up to 50 MB) is embedded in the PDF as a real file attachment. The page shows the poster with a play badge. PDF readers don't play inline video reliably, so Studio says it's an attachment rather than claiming playback.
- **Canvas:** continuous scroll, single or two-page layout, zoom (buttons, ⌘±, fit width/page), pan tool, virtualised rendering at device pixel ratio with render cancellation, mixed page sizes and rotations.
- **Text selection:** the real PDF.js text layer; selecting text shows a floating toolbar (Highlight, Underline, Strikethrough, Mark for redaction, Copy, AI).
- **Objects:** text boxes (Helvetica/Times/Courier with bold/italic, size, colour, alignment, line spacing, background, underline, link), images (JPG/PNG/WebP/GIF), rectangles (fill, border, radius), ellipses, lines, arrows, freehand ink, highlight areas, sticky notes (real PDF annotations), stamps.
- **Editing:** select, shift multi-select, group/ungroup, move with centre snap guides, eight resize handles (aspect lock for images or with Shift), rotation handle (Shift snaps 15°), keyboard nudge, duplicate, delete, layer order, align, right-click menu, inline text editing, properties panel, layers panel.
- **Undo/redo:** ⌘Z / ⇧⌘Z / ⌘Y; drags are a single step.
- **Pages:** thumbnails with drag reorder plus button alternatives, multi-select, rotate (added objects rotate with the page), duplicate (with objects), delete, insert blank; page numbers, header, footer and watermark added as editable text.
- **Find:** search the PDF's text and added text boxes; replace inside added text boxes; document outline (bookmarks) navigation.
- **Redaction:** permanent. Each page with redaction areas is rendered *as composed*, with the original PDF plus every added object a box touches (text, pictures, shapes, notes, links, video posters). The areas are burned into that picture, which replaces the page. Touched objects are then left out of the export, so their text, link targets, note contents and video attachments don't reach the file. Added objects clear of every box stay live (selectable text, working links) on top of the image. This works for imported and blank pages, and the image and text exports use the same path (`buildPdf` in `lib/studio/export.ts`). Tested by extracting text, reading annotations and attachments, and searching the raw bytes.
- **Export:** PDF (optional AES-256 password, lossless or image compression, metadata removal), one PDF per page (ZIP), JPG/PNG, text, Markdown, JSON; selected pages only; "Open to print or preview".
- **Local AI (opt-in):**
  - No-download tools: key sentences, keywords and a personal-data scan.
  - Local model (Qwen2.5 0.5B, shared manifest, consent, cache and cancel): Summarise, Simplify, Shorten, Expand, Fix grammar, Improve writing on selected text.
  - Results always preview first, with Replace selection (Studio text boxes only), Insert below, Copy, Regenerate, Reject and Stop.
- **Responsive:**
  - Desktop: three panes.
  - Under 1100 px: side panels become overlays, closed by default.
  - Under 720 px: the ribbon becomes a scrollable bottom toolbar, the top bar is compact, zoom starts at 60%, and handles are larger on touch.
- **Landing:** the hero's primary action is "Launch PlayPDF Studio" with "Explore all tools" beside it, plus a Studio showcase with an interactive autoplaying preview (pause, reduced-motion safe).

## Existing PDF text editing (2026-12-11)

- Open a PDF and double-click any text: the page becomes editable in place (no dialog) and that text opens with the cursor at the clicked character (updated 2026-12-13, see below). **Edit → Edit PDF text** (also in File) still converts the current page or all imported pages at once; the page's pencil button converts one page.
- Existing text becomes editable text boxes at the source baselines, including crop offsets and page rotation. Double-click to change words, use the existing font/format controls, move/resize boxes, or delete them. Clearing an entire line removes the box instead of restoring the old words. Undo restores the original source page; redo and encrypted reload recovery retain the reconstructed page and its artwork.
- This is **page reconstruction**, not native content-stream rewriting. PDF.js renders the artwork with text-painting operations excluded into a local PNG background (up to 200 dpi, bounded by the device pixel budget). Extracted text is recreated with Studio fonts. Export includes that background and the current editable text; original source objects from a converted page are not copied. No white-cover overlay hides recoverable original words. Unconverted pages retain their original PDF content.
- Fonts are approximated, so spacing and complex layouts may need adjustment. Artwork is rasterized and is not individually editable. Links are no longer clickable on converted pages. Comments, highlights and form fields are drawn into the converted page's picture (since 2026-12-13; previously such pages were refused). Invisible/transparent/outlined/clipping text and vertical text are rejected before changing the document. OCR is not implemented; pages without visible selectable text stay unchanged in a whole-document conversion. A no-text current-page conversion explains why it cannot proceed.
- Conversion commits atomically as one undo step. Cancel, errors, locking, or concurrent document edits leave the document unchanged. Background assets use the existing encrypted session mechanism and are shown in the canvas and thumbnails, including after further page rotation.
### Editing experience (2026-12-13)

- **Getting in.** Double-click (or double-tap) any original text: the page converts in about a quarter of a second for a one-page letter, and that line or paragraph opens with the cursor at the clicked character and its formatting bar shown. Touch double-taps are recognised even where the browser sends no double-click. Selecting words and choosing **Edit text** in the selection toolbar opens the box with those words selected, so typing replaces them.
- **Clicks on converted text.** Dragging across unselected PDF text selects words (copy, highlight, edit) without moving anything; a click selects the box (handles and formatting bar); a second click or tap edits at that point; a selected box drags to move. Clicking the page outside any box clears the selection and finishes editing (previously only on blank pages). On touch screens the resize handles sit just outside the box, so tapping the text still reaches it, and the selection toolbar is kept on screen.
- **Lines.** Pieces of one line (words, spaced letters) are joined when font, colour, size and direction match and the gaps are under 0.8 em. A line keeps its exact original baseline on screen and in the export, and grows sideways as you type, keeping its left, centre or right anchor.
- **Paragraphs.** Running text becomes one box per paragraph: same font, size and colour, regular spacing (1–2× the size), aligned left edges (a first-line indent is kept), no list markers, no text in another style continuing the same line, lines running on to the right margin, and at least two lines of 12 em or more. Paragraphs whose lines all end at the right margin (but the last) are justified. Editing re-wraps at the paragraph's width with its indent and original line spacing; it grows downward when it needs more lines. Line breaks come from one function (`lib/studio/wrap.ts`): the export receives the page view's breaks, so the file breaks lines where the screen does. Headings, lists, table cells, short lines and lines with mixed styles stay separate; side-by-side columns become separate paragraphs.
- **Fonts.** PDF font names map to metric-compatible fonts: Arimo (Arial, Helvetica), Tinos (Times New Roman), Cousine (Courier New), Carlito (Calibri), Caladea (Cambria), Gelasio (Georgia), or a named Studio font. Unnamed fonts get the closest width match among fonts of the same kind (serif, sans, mono). Bold and italic come from the font's flags and name, read from a short-lived PDF.js copy opened with font details. The six fonts are self-hosted (Latin, Latin Extended; Arimo, Tinos, Cousine and Carlito also Cyrillic and Greek) and listed on the licences page.
- **Until edited**, every line and paragraph shows the PDF's own glyph pixels, clipped to its own lines so neighbouring columns never leak in, with invisible selectable text over each original line. The export draws the same pixels with invisible, searchable text at each original line's position. Spelling marks only new words, not the document's own.
- **Justify** is a new alignment for all text boxes (formatting bar, properties panel and export).
- **Nothing about fonts blocks editing** (later on 2026-12-13). Pages are no longer refused for characters the editing fonts lack.
  - **Signs** (arrows, check marks, shapes, maths, circled numbers, Roman numerals) come from three self-hosted OFL fonts: Noto Sans Math, Noto Sans Symbols 2 and Noto Sans Symbols. Each file's real character set is read at build time (`lib/studio/symbol-fonts.generated.ts`, and `unicode-range` on screen), so the screen and the PDF use the same glyphs. In the export, these fonts also stand in for a sign a text font's file lacks.
  - **Characters no font here has** (emoji, Chinese, Arabic, other Indian scripts, fractions such as ⅓): an edited box goes into the PDF as a sharp picture of its text, about 290 dpi, drawn by the page view in the browser's fonts. Invisible words keep everything else searchable. Untouched text keeps the PDF's own glyphs. Invisible text never stops an export: characters no font has are left out of it.
  - **Extracted text is cleaned up**: accents are composed, ligatures (ﬁ, ﬃ) become letters, CJK radicals and compatibility ideographs become the characters they stand for, and Word's symbol-font bullets (private-use codes) become real signs. Glyphs the PDF gives no text for (some Hindi conjuncts in Chrome-made PDFs) are dropped, so such a word must be retyped when edited.
  - **Font changes no longer split lines** when a piece only draws signs (a ✓, ₹ or emoji from a fallback font) or the change falls inside a word (a ligature). Colours are matched after the same clean-up, so a ligature no longer comes out black.
- **Comments, highlights and form fields** no longer block conversion. Their appearance, text included, is drawn into the page's picture, a notice says so, and Undo brings them back.
- Limits: only unrotated text is grouped into paragraphs; a paragraph with a word in another style (bold, a link) is split where that word sits; text doesn't flow between boxes, so a paragraph that grows can overlap what's below it; columns are grouped only when the PDF stores each column's lines one after another.
- Verification (2026-12-13, fonts pass): lint and TypeScript clean, production build passes, **123 unit tests and 179 end-to-end checks passed**, with 4 skipped by design. New tests cover sign routing and real coverage, text clean-up, exported signs re-read as text, picture export with searchable words, never-failing invisible text, and a form page that converts with its fields kept. A Chrome-printed page mixing ✓ → ≤ ★ ① ₹, ligatures, emoji, Hindi and Chinese converted with each line as one box, edited and exported. Signs stayed real text, and the edited emoji line became a picture with searchable words.
- Verification (2026-12-13): lint and TypeScript clean, production build passes, **116 unit tests passed**. New unit tests cover line wrapping and justification; paragraph grouping (indents, hyphenated words, side-by-side columns, drawn bullets, an inline bold word, mixed styles); PDF font-name matching; and exported paragraphs re-read from the PDF (line breaks, indent, justified right edge, and invisible original-line text where each line was). **177 end-to-end checks passed** on desktop and Pixel 7, with 4 skipped by design. They include double-click editing with the cursor at the clicked character, dragging across words then Edit text replacing exactly those words, click-to-select then click-to-edit, and tap re-editing on the phone. The re-edit tests in `dictation.spec.ts` and `studio-pro.spec.ts` now double-click the exact spot where typing should go, because the cursor lands where you click and End doesn't move the cursor on macOS. Checked by eye on two Chrome-printed PDFs: a justified, indented letter with a list and two columns, and a report with an inline bold amount, a list and a table. The editor reproduces the original line breaks exactly, and exported lines land within 0.5 pt of the screen's.

- Verification (2026-12-11): production build, lint and TypeScript clean; **99 unit tests passed**. Four new geometry tests independently reparse exports and check baselines/directions at 0/90/180/270 degrees with crop offsets. **63 Studio end-to-end checks passed**, including eight new cases on desktop and Pixel 7 emulation: replace/export and original-text removal from decoded streams; text-free background pixels with colored artwork retained; undo/redo/reload; all-page conversion and deletion; image-only rejection; double-click entry; mixed cropped/rotated page geometry; cancellation; and clearing a complete line. Existing redaction, forms/annotations, export, template, keyboard, accessibility and lock flows remained passing. Desktop edited-page screenshot inspected. Tests use synthetic PDFs; exact fidelity for every PDF/font is not claimed.

## Not implemented (deliberately not faked)

| Requested | Status and reason |
|---|---|
| Exact content-stream rewriting with original fonts and vectors | Existing text can now be converted into editable text boxes (see below). It is page reconstruction, not exact rewriting of original glyph streams: fonts are approximated and artwork becomes a raster background. |
| Mode B: Word-like reflow editing (Tiptap/ProseMirror) | Not started. The reconstruction pieces exist (`lib/analysis.ts` Markdown/structure), but a rich editor and typeset PDF export are a separate phase. |
| Replace or crop existing images inside the PDF | Not supported (needs XObject rewriting). Inserted images can be moved, resized, rotated and layered. |
| Office import and export, PDF/A | No verified browser engine (see BUILD_STATUS). |
| OCR, translation, chat inside Studio, flashcards/quizzes | Chat with PDF exists as an experimental Quick Tool. OCR has no engine yet. Translation and structured generation need stronger local models. |
| Multiple document tabs | One document per Studio session; "Merge PDFs" brings others in. |
| Duplicated tabs | A duplicated tab copies the original's session storage, so both tabs share one saved session until either closes the document. Independent tabs each keep their own. |
| Snapping beyond page centre; marquee selection | Page-centre snapping only. Marquee selection would clash with selecting the PDF's own text, so ⌘A selects everything on a page instead. |
| Fonts beyond Latin | Nine fonts (three standard plus six embedded) cover Latin text. Non-Latin text is still rejected at export with a clear message, because no Unicode font is bundled yet. |
| Spell check in other languages; grammar | English dictionary only. The ALBERT model ranks suggestions; it doesn't rewrite sentences (Fix grammar in the AI tab does that). |
| Inline video playback | Videos are attached files with a poster image, not playable in the page. |

## Writing, voice, spelling and fonts (2026-12-11, later)

- **Voice typing is live and compact.**
  - A small pill sits at the bottom of the screen, not a panel. It opens from the top-bar "Voice typing" button, the Home ribbon "Voice" button, the dock, ⌘K, or the mic beside the cursor.
  - The first use asks once for the one-time Whisper download (about 76 MB). After that, a tap starts listening.
  - Text appears **while you speak**: the current phrase is re-transcribed about every second and replaced in place, then fixed after a pause of about 0.9 s.
  - Words go into the writing block or text box being edited, otherwise into a new text box. Audio never leaves the tab.
  - Real-model test (`voice-ai.spec.ts`): words appear before Stop, then land on the page and in the export.
- **No more lost text.**
  - Text boxes save on every keystroke, and finishing (however it happens) makes one undo step.
  - Writing blocks save when they close for any reason: Enter, Escape, clicking elsewhere on the page (which used to replace the block without saving), switching tools, or the tab closing.
  - Covered by `dictation.spec.ts`: click-away, undo/redo, and reload.
- **Spelling suggestions:** Hunspell's candidates plus every known word within two edits, ranked by word frequency (SymSpell English list, MIT, `data/spell/`) and a keyboard-aware typo model (`lib/spell-rank.ts`). On 3,914 real misspellings and 2,000 typing slips, the first suggestion is now right **91.7% / 92.7%**, up from 78.8% / 80.6%. ALBERT, if downloaded, still re-orders the top five by sentence context; that effect isn't measured.
- **Fonts and scripts:**
  - 20 fonts: Roboto, Open Sans, Poppins, Raleway, EB Garamond, Oswald, Dancing Script, Pacifico, Hind, Noto Sans Devanagari and Source Code Pro are new.
  - Every font ships one file per script, with matching `unicode-range` rules. Exports split text into runs by script (`fontRuns` in `lib/studio/fonts.ts`).
  - **Hindi and other Devanagari text exports**, shaped correctly by fontkit's Indic shaper; it needs `regenerator-runtime`. Cyrillic, Greek and accented Latin work too, with fallbacks (Noto Sans Devanagari, Roboto) when the chosen font lacks a script, on screen and in the PDF alike.
  - Limitation: copying Hindi back out of an exported PDF gives some vowel signs in visual order (ि before its consonant). The page itself is drawn correctly. Bengali, Tamil, Arabic, Chinese and other scripts aren't supported yet and get a clear message.
- **Custom dropdowns:** `Pickers.tsx` shows text styles in their own font, size and weight, and fonts in their own typeface, grouped by kind. Used in the ribbon, the format bar and the properties panel. They work by keyboard (arrows, Enter, Escape, type-ahead), keep the cursor in text being edited, and are positioned so the ribbon can't clip them.
- **Chat with the open PDF** (right panel → Chat; also the AI ribbon tab and ⌘K):
  - Questions are answered from the document's own text, as it would be exported (added text included, redacted text excluded). The same local models as the Chat with PDF tool do the work: MiniLM finds passages and Qwen2.5 0.5B answers, after one consented download of about 540 MB. Nothing leaves the device.
  - This is retrieval, not training. Passages are indexed when the tab opens and re-read automatically if the document changed.
  - Suggested questions: "Summarise this document" plus three from the document's own keywords.
  - Page citations are buttons that jump to the page. Answers without an inline citation show "From p. N".
  - Summaries use the document's key sentences, never instruction-like ones. If the model's summary doesn't match them, the key sentences themselves are shown.
  - The answering code is shared with the tool (`lib/ai/answer.ts`), and the chat stays loaded while you switch tabs.
  - Tests: `studio-pro.spec.ts` (consent, no model requests before it) and `studio-chat-ai.spec.ts` (`RUN_AI=1`, real models: **passed**, one run on CPU/WASM. The installation question was answered from page 3 and its citation jumped there; the World Cup question was declined; "Summarise this document" gave a structured, cited summary with no repetition).
  - Readable answers: generation can't repeat any 4-token sequence (`no_repeat_ngram_size`). A loop detector stops the model and cuts the repeated tail (`loops`/`cutLoop`).
  - Prompts ask for a one-line answer, then "• " bullets with citations. A one-paragraph reply is split into a lead sentence and bullets (`structureAnswer`).
  - While answering, the panel shows one "Thinking…" line with a short preview instead of the raw stream. The final answer renders paragraphs, bullet and numbered lists, bold, and clickable page citations.
- **Chat: analyse first, then chat** (`DocChat.tsx`):
  - The Chat tab now starts with "First, let Studio analyse this document", listing five steps (read every page, split into passages, build the search index, find topics/main points/sections, keep it for this tab). Progress shows per step and per passage.
  - The result is an "About this document" overview: pages, words and passages indexed, topics as chips, main points and sections with page buttons.
  - The index (passages plus embeddings), the overview and the conversation are kept in this tab's session storage under `playpdf-studio-chat`, keyed by a fingerprint of the document's text. After a reload they come back without re-analysing.
  - The saved analysis is cleared by Close or by turning "Keep work on reload" off. It isn't saved when that's off or when it's over about 4 MB.
  - If the models are already in the browser, they load without asking again; the download prompt appears only the first time.
  - The right panel widens for Chat (about 380–480 px) and can be expanded to about 760 px.
  - Fixed: pressing "Analyse" during the start-up device check did nothing, because the download only started if it was pressed afterwards.
  - Verified: the default suite checks the panel widening, the analyse-first screen, and that nothing is requested before consent.
  - **Not verified:** the full real-model flow with this new analyse step (`studio-chat-ai.spec.ts`). Repeated full downloads stalled (likely throttling), and the last run was stopped. The test can now serve local copies via `MODEL_DIR` (linked into `out/__models`), but that path hasn't completed a run. The earlier chat flow without the analyse step passed with the real models.
- **Lock / Unlock** (top bar, next to the document name; also ⌘K). Documents start unlocked.
  - Locking makes the store refuse every content change (pages, objects, sources, name) plus undo and redo; selection and navigation still work. The lock is kept across reloads (`locked` in the saved state).
  - The Canvas becomes view-only: no writing blocks, editing, dragging or drawing, and no floating toolbars. Editing tools, the dock and the add buttons are disabled.
  - Any refused edit shows "This PDF is locked. Unlock it to make changes." as a short message (visible on phones too) and highlights the lock button.
  - Tests: `studio-lock.test.ts` (store) and `studio-pro.spec.ts` (UI, reload, unlock).
- **Lazy loading:** tools were already one chunk each (`ToolMount.tsx`), with engines in on-demand workers.
  - In Studio, ⌘K search, the shortcuts sheet, the signature pad, the Export dialog (now `ExportDialog.tsx`), the Chat panel and the voice-typing pill now load on first use (`next/dynamic`, `ssr: false`). The mic buttons and listener stay small (`voice.tsx`).
  - Studio's up-front JavaScript went from 259 KB to 239 KB gzipped.
- **"+ New" in the top bar** (`NewMenu.tsx`): Open a PDF (from this device; asks first if there are unexported changes), Create a new PDF… (the Create dialog), and one-click templates. It's a keyboard-operable menu; on phones it shows as an icon. Tested in `studio-pro.spec.ts`.
- **"+" menu:** icons only, with tooltips; each icon keeps its name for screen readers, and arrow keys move around the grid. Dock and menu tooltips appear on hover only on devices that really hover, because on touch screens a hover effect can swallow the first tap.

## QA fixes (2026-12-11, after the audit in QA_REPORT.md)

- **Redaction covers added content:** added text, pictures, notes, links and video attachments touched by a box are flattened into the burned page image and left out of the file. This applies to imported and blank pages.
- **Saved state:** an export clears "Unsaved changes" only when all pages went into the PDF and nothing changed during the export.
- **Document tools** (Key sentences, Keywords, Find personal data) read the document as exported: added text included, redacted content excluded.
- **Modals:** `components/studio/useModal.ts` makes every Studio dialog a real modal: inert background, focus trap, focus return.
- **Video import works in production:** the Studio page's CSP gains `media-src blob:`.
- Regressions are in `tests/e2e/studio-qa.spec.ts` (6 tests, checking downloaded PDF text, annotations, attachments and raw bytes). Full suite: 152/152.

## Template fixes (2026-12-11)

Reported: "pdf prebuild templates are not working". What was wrong:

- On a 1366×768 laptop, the Create dialog's Create PDF button was below the screen, so choosing a template there seemed to do nothing.
- Lined notes showed no lines in the editor. Lines and drawings were scaled through a viewBox that kept its aspect ratio, so a flat box (a ruled line is 0.1 pt tall) shrank them to a speck. Export was unaffected. A nearly flat line, arrow or pen stroke drawn by hand had the same problem.
- Page thumbnails showed "Blank" for template pages, because they only drew the original PDF.
- Presentation slides (960 pt wide) were cut off behind the side panel, and on phones.
- The tool dock was clipped at the top and bottom on screens under about 900 px tall. It now tightens, then goes to two columns, using a container query.
- If a template was clicked while saved work was still loading after a reload, the restored work replaced it. Studio now shows "Restoring your work…" until then, and the restore yields to anything opened meanwhile.

Evidence: tsc and ESLint clean, 82 unit tests, **132 end-to-end tests passed** (desktop + Pixel 7). New tests in `tests/e2e/studio-pro.spec.ts`:

- Each template opens with its content, fits across the screen, isn't marked unsaved, shows its content in the thumbnail, and makes no off-site requests.
- Ruled lines span the page.
- At 1366×768 the Create button is on screen, and double-click creates.
- Replacing edited work asks first, and dismissing keeps the work.

Four selectors were made exact or scoped, because thumbnails and template labels now contain page text.

## Test evidence: redesign and session recovery (2026-12-11)

- `tsc --noEmit` clean, ESLint 0 problems, 82 unit tests, static export built.
- Full end-to-end run (`--grep-invert @ai`): **116 passed**, desktop + Pixel 7. New in `tests/e2e/studio-pro.spec.ts` (8):
  - ⌘K runs "rotate right" and "page 3", and ? opens the shortcuts sheet.
  - A drawn signature is placed, shows the object bar, and exports as an image XObject.
  - Object-bar duplicate and delete work, the Comments panel lists a note, and Ctrl + scroll changes the zoom.
  - A reload restores the canary PDF with a typed text box:
    - IndexedDB holds no `%PDF` header and no canary string, so the bytes are encrypted.
    - sessionStorage holds the state, and the export after reload contains the text.
    - Close empties IndexedDB and sessionStorage, and the next reload starts fresh.
  - A blank template with typing triggers the `beforeunload` prompt on close.
  - Turning "Keep work on reload" off deletes the stored data.
  - axe (WCAG 2.0–2.2 A/AA) finds no serious violations on the welcome screen, an open document or the palette, in light and dark.
- Two existing selectors were made exact or scoped, because "Rectangle tool" and "Comment tool" now also exist in the dock.

## Test evidence (2026-12-11)

- Unit: polygon and dashed shapes, letter-spaced text (extracts as `S P A C E D`), multi-line text with “quotes”, bullets and ellipses, video attachment (bytes read back from `/EmbeddedFiles`), embedded Lora Bold Italic and Caveat fonts (text extractable), non-Latin rejection for embedded fonts, and a missing font file reported clearly. 82 unit tests pass.
- End-to-end, 100 passing (static export with CSP):
  - Create a 2-page Presentation, draw a dashed star and a pen stroke, insert a Quote preset, then export. Checks a 960×540 page, both slides' text and the file name.
  - Click-to-write on a blank page with a `##` heading, a "+" bulleted list, the misspelt "brread" underlined and fixed to "bread" from the popover, and the heading switched to Lora italic from the format bar. The export's text is verified, and the network guard shows only same-origin requests (dictionary and fonts) with no model download.
- Bugs found and fixed while testing:
  - Multi-line text boxes failed export: the encoding check included newlines.
  - The click-to-write composer lost focus on mouse-down.
  - A finished block stayed selected, so its format bar covered the block above.
  - Studio's CSP didn't allow model downloads, so its AI features would have been blocked in production. Studio now joins the AI pages' `connect-src`.
  - The CSP e2e check now reads the served HTML, which was flaky under load before.

## Earlier test evidence (2026-12-10)

- Unit (`tests/unit/studio-export.test.ts`): reorder, blank page and rotated-page composition; text upright on a rotated page; images, shapes, arrows, ink, highlight; real `Text` and `Link` annotations; unsafe link schemes and non-Latin text rejected. Store rotation maths covered by the end-to-end checks.
- End-to-end (`tests/e2e/studio.spec.ts`, 9 passed on the dev server; also included in the final static-export run):
  - Insert text and a rectangle, then undo/redo, rotate a page and reorder pages. The exported PDF's page order, rotation and added text are verified, the unsaved indicator clears, and the network guard confirms there are no external requests and no file or text in URLs.
  - Text selection becomes a highlight; a sticky note's comment exists as a real `Text` annotation in the export.
  - After redaction, the redacted words are absent from both extracted text and the raw bytes.
  - Password export opens only with the password.
  - An encrypted PDF opens with its password, then an extra PDF is merged.
  - The rotate tool hands its file to Studio without reselecting it.
  - PNG export works, and the phone layout has no horizontal overflow.
- Visual: desktop 1440, tablet, and phone 390 screenshots inspected. Fixed panels covering the page, top-bar overflow, clipped wide pages, and hydration mismatches.

## Next steps

1. Mode B reflow editor (Tiptap), with typeset PDF export via pdf-lib.
2. Unicode font (for example Noto Sans, now straightforward with the fontkit pipeline) for non-Latin text boxes; more spell-check languages.
3. Pinch-to-zoom, marquee selection and edge/object snapping.
4. OCR (Tesseract.js with self-hosted language data), then searchable or selectable scanned pages in Studio.
5. Studio AI: chat with the document reusing the Chat with PDF engine and grounding checks.
