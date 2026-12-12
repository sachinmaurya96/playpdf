// Static, unique page copy for each available tool. Written from what the
// implementation actually does; update together with the tool.

export interface ToolContent {
  seoTitle: string;
  seoDescription: string;
  /** Subtitle under the h1. */
  summary: string;
  steps: [string, string][];
  /** What the tool does and doesn't preserve. */
  limitations: string[];
  formats: string;
  faqs: { q: string; a: string }[];
  related: string[];
}

export const TOOL_CONTENT: Record<string, ToolContent> = {
  "merge-pdf": {
    seoTitle: "Merge PDF Files Privately in Your Browser",
    seoDescription:
      "Combine PDF files in your browser. Reorder documents, choose pages and download one merged PDF without uploading your files.",
    summary: "Combine files into one document, in the order you choose.",
    steps: [
      ["Choose your PDFs", "Select two or more PDFs on this device, or drop them onto the page."],
      ["Arrange them", "Drag files or use the arrow buttons to set the order. Optionally pick which pages to include from each file."],
      ["Merge and save", "PlayPDF builds the new PDF in your browser, re-opens it to check the page count, then lets you download it."],
    ],
    limitations: [
      "Pages are copied exactly, including their size and rotation.",
      "Bookmarks (outlines), interactive form fields and links that point between the original files may not carry over.",
      "Password-protected PDFs need to be unlocked before merging.",
      "Digital signatures in the original files will no longer be valid in the merged copy.",
    ],
    formats: "PDF files. Each file is checked by its content, not just its extension.",
    faqs: [
      {
        q: "Is there a limit to how many PDFs I can merge?",
        a: "Up to 50 files at once. The total size and page count are limited by what your device can comfortably hold in memory; the limits are shown before you start.",
      },
      {
        q: "Can I merge only some pages from each file?",
        a: "Yes. Choose “Choose pages” on a file and enter page numbers or ranges such as 1-3, 6. Pages are added in the order you write them.",
      },
      {
        q: "Will the quality of my pages change?",
        a: "No. Pages are copied into the new file as they are; nothing is re-rendered or compressed.",
      },
    ],
    related: ["split-pdf", "organize-pdf", "remove-pdf-pages", "add-page-numbers"],
  },
  "split-pdf": {
    seoTitle: "Split PDF Pages Into Separate Files, Privately",
    seoDescription:
      "Split a PDF by page ranges, into equal parts or into single pages, right in your browser. Download the files individually or as a ZIP, with no upload.",
    summary: "Separate a document into several smaller PDFs.",
    steps: [
      ["Choose a PDF", "Select the document on this device or drop it onto the page."],
      ["Decide how to split", "Type ranges such as 1-3, 4-6, choose a fixed number of pages per file, or split every page."],
      ["Download the parts", "Each new PDF is checked, then you can save them one by one or together in a ZIP."],
    ],
    limitations: [
      "Pages keep their content, size and rotation exactly.",
      "Each range becomes its own file; ranges may overlap if you want the same page in two files.",
      "Bookmarks and form fields aren't copied into the new files.",
    ],
    formats: "One PDF at a time. Password-protected PDFs must be unlocked first.",
    faqs: [
      { q: "How do I split out just one section?", a: "Use Custom ranges and type the section, for example 5-9. You'll get a single PDF with those pages." },
      { q: "Can I get every page as its own PDF?", a: "Yes. Choose “Every page”. With many pages, the ZIP download is the easiest way to save them all." },
    ],
    related: ["extract-pdf-pages", "merge-pdf", "remove-pdf-pages", "organize-pdf"],
  },
  "remove-pdf-pages": {
    seoTitle: "Remove Pages From a PDF in Your Browser",
    seoDescription: "Delete unwanted pages from a PDF by clicking thumbnails or typing page numbers. Processed on your device, with no uploads.",
    summary: "Delete the pages you don't need and keep the rest in order.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Mark pages to remove", "Click page thumbnails or type numbers like 2, 5-7. Marked pages are shown faded."],
      ["Save the new PDF", "The remaining pages are copied, in their original order, into a new file you can check and download."],
    ],
    limitations: [
      "Your original file isn't changed; a new PDF is created.",
      "At least one page has to remain.",
      "Links or bookmarks that pointed at removed pages will no longer work.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Can I undo a removal?", a: "Your original file is untouched. If you removed the wrong pages, choose Change settings and adjust the selection before saving again." },
      { q: "Is there a faster way for long documents?", a: "Type ranges in the Pages to remove box, for example 1, 10-25, instead of clicking each thumbnail." },
    ],
    related: ["extract-pdf-pages", "organize-pdf", "split-pdf", "merge-pdf"],
  },
  "extract-pdf-pages": {
    seoTitle: "Extract Pages From a PDF, Privately",
    seoDescription: "Save selected PDF pages as a new document or as separate files, in the order you choose. Runs in your browser without uploading.",
    summary: "Pull the pages you need into a new PDF.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Pick pages", "Click thumbnails, or type page numbers in the order you want them, such as 4, 1-2."],
      ["Save", "Get one combined PDF, or one PDF per page, checked and ready to download."],
    ],
    limitations: [
      "Pages are copied exactly; nothing is re-rendered.",
      "Typed page order is kept. Pages picked on the grid are saved in document order.",
      "The original file is never modified.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "What's the difference from Split PDF?", a: "Extract makes one new file from the pages you pick (or one file per page). Split divides the whole document into several parts." },
      { q: "Can I change the page order while extracting?", a: "Yes. Type the pages in the order you want, for example 3, 1, 2." },
    ],
    related: ["split-pdf", "remove-pdf-pages", "merge-pdf", "organize-pdf"],
  },
  "organize-pdf": {
    seoTitle: "Organize PDF Pages: Reorder, Rotate, Duplicate, Delete",
    seoDescription: "Rearrange PDF pages with drag and drop or buttons, rotate, duplicate and delete pages, and save a new PDF. Private, in-browser processing.",
    summary: "Reorder, rotate, duplicate and remove pages, then save a new PDF.",
    steps: [
      ["Choose a PDF", "Every page appears as a thumbnail."],
      ["Arrange the pages", "Drag pages, or use each page's buttons to move, rotate, duplicate or delete it. Restore the original order at any time."],
      ["Save the new PDF", "PlayPDF builds the document in your browser and checks it before you download."],
    ],
    limitations: [
      "Rotation is added to any rotation the page already had.",
      "Bookmarks, links and form fields may point to the wrong pages after reordering, or not carry over.",
      "Very long documents load thumbnails as you scroll.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Can I do this without a mouse?", a: "Yes. Every page has keyboard-accessible buttons to move it earlier or later, rotate, duplicate or delete it, and changes are announced to screen readers." },
      { q: "Does rotating a page here reduce quality?", a: "No. Rotation is stored as a page setting; the content isn't re-rendered." },
    ],
    related: ["rotate-pdf", "remove-pdf-pages", "merge-pdf", "split-pdf"],
  },
  "rotate-pdf": {
    seoTitle: "Rotate PDF Pages Online, Without Uploading",
    seoDescription: "Turn all or selected PDF pages 90° or 180° and save the result. Rotation happens in your browser, on your device.",
    summary: "Turn pages to the right orientation, all at once or one by one.",
    steps: [
      ["Choose a PDF", "Thumbnails show every page."],
      ["Pick direction and pages", "Choose 90° clockwise, 180° or 90° anticlockwise, and select the pages to turn. Thumbnails preview the result."],
      ["Save", "Download the rotated copy after it's checked."],
    ],
    limitations: [
      "Rotation is relative: a page already turned 90° and rotated 90° again ends up at 180°.",
      "Content isn't re-rendered, so quality is unchanged.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Can I rotate just one page?", a: "Yes. Select only that page, either on the grid or by typing its number." },
      { q: "Why does my page show sideways in one app but not another?", a: "Some apps ignore a PDF's rotation setting. PlayPDF uses the standard page rotation that mainstream PDF readers follow." },
    ],
    related: ["organize-pdf", "crop-pdf", "resize-pdf", "merge-pdf"],
  },
  "add-page-numbers": {
    seoTitle: "Add Page Numbers to a PDF, Privately",
    seoDescription: "Number PDF pages with your choice of format, position, starting number and pages. Done in your browser with no file upload.",
    summary: "Number pages in the format and position you choose.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Set the style", "Pick a position, format such as “Page 1 of 10”, starting number, size and the pages to number."],
      ["Save", "Numbers are drawn upright on each selected page, even rotated or cropped ones. Check the result, then download."],
    ],
    limitations: [
      "Numbers use the standard Helvetica font, which covers Latin digits and text.",
      "Numbers are added on top of the page; they may overlap existing content near the edges.",
      "Editing a signed PDF invalidates its digital signatures.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "How do I skip the cover page?", a: "In Pages to number, enter 2 to the last page (for example 2-12) and set the first number to 1 or 2, as you prefer." },
      { q: "Where does “of 10” come from?", a: "The total is the last number used, based on your starting number and how many pages you number." },
    ],
    related: ["watermark-pdf", "merge-pdf", "organize-pdf", "crop-pdf"],
  },
  "watermark-pdf": {
    seoTitle: "Add a Text Watermark to a PDF, Privately",
    seoDescription: "Stamp DRAFT, CONFIDENTIAL or any text across PDF pages with your choice of size, opacity and angle. Processed in your browser.",
    summary: "Stamp text across selected pages.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Design the watermark", "Enter text and adjust size, opacity, angle, colour and whether it appears once or repeated. A preview shows page 1."],
      ["Save", "The watermark is drawn on each selected page; check the result before downloading."],
    ],
    limitations: [
      "A watermark is a visible label, not security. It can be removed with PDF editing software.",
      "Text uses Helvetica Bold and supports Latin characters only for now.",
      "The on-page preview is approximate; the saved PDF is the reference.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Will the watermark stop people copying my document?", a: "No. It discourages casual reuse and marks status, but it isn't protection. To restrict opening, use a password once Protect PDF is available." },
      { q: "Can I use an image as a watermark?", a: "Not yet. Text watermarks are supported today." },
    ],
    related: ["add-page-numbers", "crop-pdf", "merge-pdf", "rotate-pdf"],
  },
  "crop-pdf": {
    seoTitle: "Crop PDF Margins in Your Browser",
    seoDescription: "Trim the margins of PDF pages by exact millimetres, with a live preview. Private, on-device processing with no uploads.",
    summary: "Trim page margins to show only the area you need.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Set margins", "Enter how much to trim from each side in millimetres. The preview outlines the area that stays visible."],
      ["Save", "The visible area of each selected page is updated; check the result and download."],
    ],
    limitations: [
      "Cropping changes the visible area only. Content outside it remains in the file and can be recovered, so cropping is not redaction.",
      "Margins are measured on the page as it's displayed, including any rotation.",
      "Each margin must leave at least half an inch of page.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Can I crop different pages differently?", a: "Run the tool once per group of pages: select some pages, crop, then open the result and crop the next group." },
      { q: "Will cropping make the file smaller?", a: "Usually not, because the hidden content stays in the file." },
    ],
    related: ["resize-pdf", "rotate-pdf", "organize-pdf", "add-page-numbers"],
  },
  "resize-pdf": {
    seoTitle: "Resize PDF Pages to A4, Letter and More",
    seoDescription: "Fit every PDF page onto A4, US Letter, A3, A5 or Legal paper, keeping proportions. Runs privately in your browser.",
    summary: "Fit every page onto a standard paper size.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Pick paper and layout", "Choose the paper size, orientation and margin. Pages are scaled to fit without distortion and centred."],
      ["Save", "Check the resized copy, then download it."],
    ],
    limitations: [
      "Pages are placed on the new paper as graphics, so links, form fields and comments aren't kept.",
      "Proportions are always preserved, so some white space may appear on one side.",
      "Text stays sharp and selectable; nothing is converted to an image.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Will small pages be stretched?", a: "Only if “Enlarge smaller pages” is on. Turn it off to keep the original size and centre the page on the paper." },
      { q: "What does “Match each page” do?", a: "Landscape pages go on landscape paper and portrait pages on portrait paper." },
    ],
    related: ["crop-pdf", "rotate-pdf", "merge-pdf", "add-page-numbers"],
  },
  "pdf-to-jpg": {
    seoTitle: "Convert PDF to JPG Images, Privately",
    seoDescription: "Turn PDF pages into JPG images at screen or print resolution, in your browser. Download single images or a ZIP. No upload needed.",
    summary: "Save each page as a JPG image.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Pick quality", "Choose a resolution from 72 to 300 dpi, a JPG quality and which pages to convert."],
      ["Download", "Pages are rendered one by one in your browser; save them individually or as a ZIP."],
    ],
    limitations: [
      "Each image is a picture of the page; text in it isn't selectable.",
      "Very large pages are rendered at a lower resolution if they would exceed this device's memory limit, and you'll be told.",
      "Transparent areas become white.",
    ],
    formats: "One PDF at a time. Output: JPG.",
    faqs: [
      { q: "Which resolution should I choose?", a: "Standard (150 dpi) suits sharing on screen. Print (300 dpi) is best for printing but makes much larger files." },
      { q: "Does this extract the original photos inside my PDF?", a: "No. It renders whole pages as images. Extracting embedded images is a separate tool on the roadmap." },
    ],
    related: ["jpg-to-pdf", "pdf-to-text", "split-pdf", "extract-pdf-pages"],
  },
  "jpg-to-pdf": {
    seoTitle: "Convert JPG and PNG Images to PDF, Privately",
    seoDescription: "Combine JPG, PNG, WebP or GIF images into one PDF, one image per page, with A4, Letter or original sizes. Made in your browser.",
    summary: "Turn photos and images into a single PDF, one per page.",
    steps: [
      ["Choose images", "Select JPG, PNG, WebP or GIF files on this device."],
      ["Arrange and set up", "Reorder images, then choose page size, orientation and margins."],
      ["Create the PDF", "Images are placed without distortion. Check the PDF, then download it."],
    ],
    limitations: [
      "JPGs are embedded without recompression where possible, so quality is preserved.",
      "Phone photos are turned upright using their orientation data.",
      "WebP and GIF images are converted to PNG first; only the first frame of animated GIFs is used.",
    ],
    formats: "JPG, PNG, WebP and GIF images, checked by content rather than extension.",
    faqs: [
      { q: "Will my photos lose quality?", a: "No. JPGs are normally placed into the PDF exactly as they are. PNGs keep their transparency." },
      { q: "Can I make each page the size of its image?", a: "Yes. Choose “Same as each image” as the page size." },
    ],
    related: ["pdf-to-jpg", "merge-pdf", "organize-pdf", "resize-pdf"],
  },
  "pdf-to-text": {
    seoTitle: "Extract Text From a PDF, Privately",
    seoDescription: "Copy or download the text of a PDF as a plain .txt file, page by page, without uploading. Works in your browser.",
    summary: "Extract the text layer as plain text you can copy or save.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Choose formatting", "Keep the PDF's line breaks or join lines into paragraphs, and optionally add a heading per page."],
      ["Copy or download", "Preview the text, copy it, or save it as a UTF-8 .txt file."],
    ],
    limitations: [
      "Only text stored as text is extracted. Scanned pages are images and need OCR, which isn't available yet; you'll be told which pages had no text.",
      "Reading order follows how the PDF stores text, which is usually but not always the visual order, especially in multi-column layouts or tables.",
      "Formatting such as bold, fonts and tables isn't kept.",
    ],
    formats: "One PDF at a time. Output: plain text (UTF-8).",
    faqs: [
      { q: "Why is some text missing or out of order?", a: "PDFs store text in drawing order, not reading order. Columns, tables and text in images can come out differently from how they look." },
      { q: "Does it work with other languages?", a: "Yes, if the PDF contains real text with proper character mapping. Some older PDFs store characters in ways that can't be converted back." },
    ],
    related: ["pdf-to-jpg", "split-pdf", "extract-pdf-pages", "merge-pdf"],
  },
  "compress-pdf": {
    seoTitle: "Compress PDF Files Privately in Your Browser",
    seoDescription:
      "Reduce PDF file size without uploading: repack losslessly, recompress images while keeping text sharp, or rasterise pages for the smallest files.",
    summary: "Make a PDF smaller, choosing how much quality to trade.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Pick a method", "Lossless keeps everything. Recompress images keeps text sharp and shrinks photos. Maximum turns pages into images."],
      ["Compare and save", "You'll see the exact before and after size. If the result isn't smaller, keep your original."],
    ],
    limitations: [
      "There's no guaranteed reduction. Files that are mostly text, or already optimised, may barely change.",
      "Recompressing images can soften photos; choose a higher quality if detail matters.",
      "Maximum compression turns every page into an image: text can't be selected or searched, and links, forms and bookmarks are removed.",
    ],
    formats: "One PDF at a time. Password-protected PDFs must be unlocked first.",
    faqs: [
      { q: "Which method should I use?", a: "Start with Recompress images. It usually gives the best balance for scanned documents and PDFs with photos, and keeps text selectable." },
      { q: "Why is the compressed file bigger?", a: "Some PDFs are already well compressed. Re-saving them can add a little overhead. PlayPDF tells you when that happens so you can keep the original." },
      { q: "What engine does the compression?", a: "Lossless and image modes use QPDF, compiled to run inside your browser. Maximum mode renders pages with PDF.js and rebuilds the file locally." },
    ],
    related: ["remove-pdf-metadata", "pdf-to-jpg", "split-pdf", "merge-pdf"],
  },
  "protect-pdf": {
    seoTitle: "Password Protect a PDF With AES-256, Privately",
    seoDescription: "Add a password to a PDF with AES-256 encryption, right in your browser. Your file and password never leave your device.",
    summary: "Require a password to open the PDF, using AES-256 encryption.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Set a password", "Type and confirm it. Optionally limit printing, copying and editing with a separate permissions password."],
      ["Save", "PlayPDF encrypts the file, then checks that it can't be opened without the password and opens with it."],
    ],
    limitations: [
      "If you forget the password, the file can't be opened. PlayPDF keeps no copy of it.",
      "Printing, copying and editing limits are honoured by most readers but aren't enforced by encryption.",
      "Very old PDF readers may not support AES-256.",
    ],
    formats: "One PDF at a time. It shouldn't already have a password.",
    faqs: [
      { q: "How strong is the protection?", a: "It uses AES-256, the strongest encryption the PDF format offers, through the open-source QPDF engine. Its real-world strength depends on your password: use a long passphrase." },
      { q: "Is my password sent anywhere?", a: "No. It stays in this browser tab's memory, is used by the encryption engine on your device, and is cleared from the form afterwards." },
    ],
    related: ["unlock-pdf", "remove-pdf-metadata", "watermark-pdf", "compress-pdf"],
  },
  "unlock-pdf": {
    seoTitle: "Remove a PDF Password You Know, Privately",
    seoDescription: "Remove the password and permission limits from a PDF you're allowed to unlock, using the password you have. Done in your browser.",
    summary: "Remove a password you know, or permission limits, from your own PDF.",
    steps: [
      ["Choose the protected PDF", "PlayPDF checks whether it needs a password to open, or only has permission limits."],
      ["Enter the password", "Type the current password, and confirm you're allowed to remove it."],
      ["Save the unlocked copy", "The new file is checked to make sure it opens without a password."],
    ],
    limitations: [
      "You need the correct password. PlayPDF never guesses or cracks passwords.",
      "Permission limits (no printing or copying) can be removed without a password; only do this for documents you're entitled to change.",
      "The unlocked copy has no protection, so store it carefully.",
    ],
    formats: "One password-protected PDF at a time.",
    faqs: [
      { q: "I forgot the password. Can PlayPDF help?", a: "No. PlayPDF only removes protection when you supply the correct password. Try the original sender." },
      { q: "Is the password sent to a server?", a: "No. Decryption happens in your browser, and the password field is cleared after use." },
    ],
    related: ["protect-pdf", "merge-pdf", "compress-pdf", "pdf-to-text"],
  },
  "remove-pdf-metadata": {
    seoTitle: "Remove PDF Metadata: Author, Title and More",
    seoDescription:
      "See and remove a PDF's hidden properties (author, title, software, dates, XMP metadata and attachments) in your browser, without uploading.",
    summary: "See and strip hidden document properties before you share a PDF.",
    steps: [
      ["Choose a PDF", "PlayPDF lists the properties it finds, such as author, title, software and dates."],
      ["Choose what to remove", "Properties, XMP metadata and app-specific data are removed; attachments are optional."],
      ["Save the clean copy", "The result is re-checked to confirm no properties or XMP metadata remain."],
    ],
    limitations: [
      "Only metadata is removed. Visible content, comments, form data, hidden layers and text in the pages are unchanged.",
      "Images inside the PDF may carry their own embedded data (such as camera details), which isn't changed.",
      "Removing metadata doesn't make a document anonymous.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "What is PDF metadata?", a: "Information stored alongside the content: who created the file, with which software, when, and sometimes a title, subject or keywords." },
      { q: "Does it remove names written in the document?", a: "No. Text on the pages isn't changed. Secure redaction is a separate tool on the roadmap." },
    ],
    related: ["protect-pdf", "compress-pdf", "pdf-to-text", "merge-pdf"],
  },
  "sign-pdf": {
    seoTitle: "Sign a PDF in Your Browser, Privately",
    seoDescription: "Draw, type or add an image of your signature and place it on any PDF page. Your document and signature never leave your device.",
    summary: "Draw, type or add your signature and place it on a page.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Create your signature", "Draw it with a mouse, pen or finger, type your name, or use a picture of your signature."],
      ["Place it and save", "Drag it into position (or use the arrow keys and quick positions), set the size, and save the signed copy."],
    ],
    limitations: [
      "This adds a visible image of your signature. It isn't a certificate-based digital signature and doesn't prove identity.",
      "Adding a signature invalidates any digital signatures already in the file.",
      "Whether an electronic signature is acceptable depends on who you're sending it to and where you are.",
    ],
    formats: "One PDF at a time. Signature images: PNG or JPG.",
    faqs: [
      { q: "Is my signature saved anywhere?", a: "No. It exists only in this tab while you work and is gone when you clear the session or close the tab." },
      { q: "Can I sign with a stylus?", a: "Yes. The drawing pad responds to pens, touch and mice, and uses pen pressure where available." },
    ],
    related: ["add-page-numbers", "protect-pdf", "watermark-pdf", "merge-pdf"],
  },
  "pdf-to-markdown": {
    seoTitle: "Convert PDF to Markdown, Privately",
    seoDescription: "Turn PDF text into clean Markdown with headings, lists and paragraphs, in your browser. Edit the result, then copy or download it.",
    summary: "Turn PDF text into editable Markdown with headings and lists.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Convert", "PlayPDF reads the text layer and detects headings from larger text and lists from bullets and numbers."],
      ["Review and save", "Edit the Markdown in the preview, then copy it or download it as a .md file."],
    ],
    limitations: [
      "Works with PDFs that contain real text. Scanned pages need OCR, which isn't available yet.",
      "Tables, columns and complex layouts become plain lines and may need tidying.",
      "Bold, italics, links and images aren't carried over.",
    ],
    formats: "One PDF at a time. Output: Markdown (.md, UTF-8).",
    faqs: [
      { q: "Does it use AI?", a: "No. It uses layout rules (text size, spacing and list markers), so results are predictable and nothing is invented." },
      { q: "Is the preview safe to paste anywhere?", a: "Special characters that would turn into Markdown formatting by accident are escaped, and the preview is shown as plain text." },
    ],
    related: ["pdf-to-text", "pdf-to-json", "pdf-keyword-extractor", "extract-pdf-pages"],
  },
  "pdf-to-json": {
    seoTitle: "Export PDF Text and Positions as JSON",
    seoDescription: "Export every line of text in a PDF with its page, position and size as structured JSON, generated privately in your browser.",
    summary: "Export each line of text with its position, as structured JSON.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Pick pages", "Export all pages or just the ones you need."],
      ["Download", "Get a JSON file listing each page's size and every text line with its coordinates and size."],
    ],
    limitations: [
      "Raw extraction only: nothing is summarised, classified or inferred.",
      "Coordinates are in PDF points, measured from the bottom-left of the unrotated page.",
      "Scanned pages without a text layer produce empty pages.",
    ],
    formats: "One PDF at a time. Output: JSON (UTF-8).",
    faqs: [
      { q: "What does the JSON look like?", a: "A schema name, a note on coordinates, the page count, then for each page its number, width, height and a list of lines with text, x, y and size." },
      { q: "Can it pull out specific fields like invoice totals?", a: "Not yet. That needs a local AI model, which is on the roadmap. Today's export is exact text with positions." },
    ],
    related: ["pdf-to-markdown", "pdf-to-text", "pdf-keyword-extractor", "pdf-privacy-scanner"],
  },
  "pdf-keyword-extractor": {
    seoTitle: "Extract Keywords From a PDF, Privately",
    seoDescription: "Find the most significant words and phrases in a PDF with page references. Ranked locally with TF-IDF; export to CSV or JSON.",
    summary: "Find the most significant terms and where they appear.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Choose how many", "Pick the number of keywords and which pages to analyse."],
      ["Review and export", "See the ranked list with counts and page numbers, then download it as CSV or JSON."],
    ],
    limitations: [
      "Ranking uses TF-IDF statistics, not AI, so it finds distinctive terms rather than summarising meaning.",
      "Common-word filtering is tuned for English; other languages work but may include more common words.",
      "Scanned pages without text are skipped.",
    ],
    formats: "One PDF at a time. Outputs: CSV and JSON.",
    faqs: [
      { q: "How are keywords chosen?", a: "Each page is treated as a document. Words and two-word phrases score higher when they're frequent overall but concentrated on some pages." },
      { q: "Is the CSV safe to open in a spreadsheet?", a: "Yes. Cells that could be read as formulas are prefixed so spreadsheet apps treat them as text." },
    ],
    related: ["pdf-to-markdown", "pdf-to-json", "pdf-to-text", "pdf-privacy-scanner"],
  },
  "pdf-privacy-scanner": {
    seoTitle: "Scan a PDF for Personal Data, Privately",
    seoDescription:
      "Check a PDF for email addresses, phone numbers, card numbers, IBANs and more before sharing it. Scanned in your browser; nothing is uploaded.",
    summary: "Check a document for common kinds of personal data before you share it.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Pick what to look for", "Email addresses, phone numbers, payment cards, IBANs, US Social Security numbers, IP addresses, web addresses and dates."],
      ["Review", "See each match with its page, partly hidden, and download a report if you need one."],
    ],
    limitations: [
      "It finds common formats using patterns. It doesn't detect names, addresses, or text inside images.",
      "“No matches” doesn't mean a document is free of personal data.",
      "Card numbers and IBANs are checksum-validated; phone numbers and dates may include false alarms.",
      "Finding data doesn't remove it. Secure redaction is a separate tool on the roadmap.",
    ],
    formats: "One PDF at a time. Report: CSV with matches partly hidden.",
    faqs: [
      { q: "Does it use AI?", a: "Not yet. Today it uses validated patterns. A local name-recognition model is planned and will be labelled clearly when added." },
      { q: "Is the report safe to share?", a: "Matches in the report are partly hidden, but it still reveals what kinds of data are in the document and where. Treat it as sensitive." },
    ],
    related: ["remove-pdf-metadata", "protect-pdf", "pdf-to-text", "pdf-keyword-extractor"],
  },
  "find-duplicate-pdf-pages": {
    seoTitle: "Find Duplicate Pages in a PDF",
    seoDescription: "Spot repeated pages in a PDF by text and appearance, review them, and save a copy without the ones you choose. Private, in-browser.",
    summary: "Spot repeated pages, then remove the ones you choose.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Find duplicates", "Each page is fingerprinted by its text and appearance; matching pages are grouped."],
      ["Choose what to remove", "Tick the copies to drop and create a new PDF. Nothing is removed automatically."],
    ],
    limitations: [
      "Pages with text count as duplicates only if their text matches exactly and they look the same.",
      "Image-only pages are compared by appearance, so very similar scans may be grouped; review before removing.",
      "Rotated or re-cropped copies of the same page may not be detected.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Will it delete pages by itself?", a: "No. It only shows groups of duplicates. You decide which pages to remove." },
      { q: "Can it find near-duplicates with small edits?", a: "Pages with any text difference aren't grouped, to avoid removing a page that changed. Use Compare PDF (planned) for differences." },
    ],
    related: ["remove-pdf-pages", "organize-pdf", "merge-pdf", "compress-pdf"],
  },
  "summarize-pdf": {
    seoTitle: "Summarise a PDF Privately With On-Device AI",
    seoDescription:
      "Summarise PDFs in your browser: instant key sentences with no download, or an AI summary written by a model that runs on your device. Nothing is uploaded.",
    summary: "Get the gist of a document, with key sentences or a local AI summary.",
    steps: [
      ["Choose a PDF", "Select a text-based document on this device."],
      ["Pick a method", "Key sentences works instantly. AI summary downloads a model once (about 490–520 MB) and runs it in your browser."],
      ["Read and save", "Each point notes the pages it came from. Download the summary as a text file."],
    ],
    limitations: [
      "AI summaries come from a small model (Qwen2.5 0.5B). They can miss points or get details wrong; check important facts.",
      "Long documents are summarised in parts: up to about ten sections at a time. You'll be told which pages were covered.",
      "Works best in English. Scanned PDFs need OCR, which isn't available yet.",
      "On a computer without WebGPU, the model runs on the processor and writes a few words per second.",
    ],
    formats: "One PDF at a time. Output: plain text.",
    faqs: [
      { q: "Is my document sent to an AI service?", a: "No. The model file is downloaded to your browser, and your document is processed by it on this device. The download request contains no document data." },
      { q: "Why is the download so large?", a: "The model's knowledge is stored in its weights. 500 MB is small for a language model, which is why it can run in a browser at all. It's kept in your browser, so you only download it once." },
      { q: "How do I remove the model?", a: "Use “Remove downloaded models” in the AI panel, or clear this site's data in your browser settings." },
    ],
    related: ["chat-with-pdf", "pdf-keyword-extractor", "pdf-to-text", "pdf-to-markdown"],
  },
  "chat-with-pdf": {
    seoTitle: "Chat With a PDF Using On-Device AI, Privately",
    seoDescription:
      "Ask questions about a PDF and get answers with page citations from an AI model running in your browser. No uploads, no accounts, no cloud AI.",
    summary: "Ask questions and get answers cited to the pages they come from.",
    steps: [
      ["Choose a PDF", "PlayPDF reads its text and splits it into passages."],
      ["Load the models", "A small search model (23 MB) and a language model (about 490–520 MB) are downloaded once and run on your device."],
      ["Ask", "The most relevant passages are found, and the model answers from them with page citations. If they don't contain the answer, it says so."],
    ],
    limitations: [
      "Answers come from a small model and can be wrong or incomplete. Open the sources to check.",
      "Only the passages most related to each question are used, so questions about the whole document (like “summarise everything”) work poorly; use the Summarizer instead.",
      "Instructions written inside the document are treated as text, not commands.",
      "Text-based PDFs only (first 200 pages). English works best.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Can it answer questions the document doesn't cover?", a: "It's instructed not to. When no passage is relevant enough, PlayPDF replies that it couldn't find the answer, without asking the model at all." },
      { q: "Is the conversation saved?", a: "No. Questions and answers live in this tab only and are cleared when you close the document or the tab." },
      { q: "Are the page citations reliable?", a: "Citations are checked against the passages the model was given; any reference to another page is removed. The claim itself still needs checking." },
    ],
    related: ["summarize-pdf", "pdf-keyword-extractor", "pdf-to-text", "pdf-privacy-scanner"],
  },
  "repair-pdf": {
    seoTitle: "Repair a Damaged PDF in Your Browser (Experimental)",
    seoDescription: "Try to recover a PDF that won't open by rebuilding its internal index, privately in your browser. No upload.",
    summary: "Try to recover a PDF whose internal structure is damaged.",
    steps: [
      ["Choose the damaged PDF", "Select the file on this device. It doesn't need to open in a viewer."],
      ["Repair", "PlayPDF reads the file object by object, rebuilds its cross-reference table and writes a clean copy."],
      ["Check and save", "The copy is opened by an independent PDF reader before it's offered for download."],
    ],
    limitations: [
      "Experimental. It fixes a damaged or missing cross-reference table (the file's internal index), not content that's missing from the file.",
      "Truncated downloads that lost most of their data usually can't be recovered.",
      "Password-protected PDFs need their password; unlock them first.",
    ],
    formats: "One PDF at a time.",
    faqs: [
      { q: "Why does my PDF say it's damaged?", a: "Common causes are interrupted downloads, faulty export software, or files edited by tools that didn't update the PDF's internal index. The last case is often recoverable." },
      { q: "Will repair change the content?", a: "It rewrites the file's structure. Pages that were readable should look the same; always check the result." },
    ],
    related: ["compress-pdf", "merge-pdf", "pdf-to-text", "remove-pdf-metadata"],
  },
  "compare-pdf": {
    seoTitle: "Compare Two PDFs and See What Changed, Privately",
    seoDescription: "Compare two versions of a PDF in your browser: word-by-word text changes and visual differences per page. Nothing is uploaded.",
    summary: "See what changed between two versions of a document.",
    steps: [
      ["Choose both versions", "Select the original and the changed PDF on this device."],
      ["Compare", "Text is compared word by word and, optionally, the pages' appearance pixel by pixel."],
      ["Review", "Added words are underlined in green and removed words struck through in red. Open a visual map of changed areas, or download a text report."],
    ],
    limitations: [
      "Pages are matched by position. If a page was added or removed, everything after it shows as changed.",
      "Text comparison follows the order text is stored in the PDF, which can differ from the visual order in complex layouts.",
      "Matching text and appearance doesn't prove the files are identical internally (metadata, hidden content or form data may differ).",
      "Scanned pages have no text; only the visual comparison applies to them.",
    ],
    formats: "Two PDFs. Report: plain text.",
    faqs: [
      { q: "Can it compare Word documents?", a: "Not directly. Export both versions to PDF first, then compare them here." },
      { q: "Why does a whole page show as changed?", a: "Usually because text moved to a different page or the layout reflowed. Check the visual map to see where the differences are." },
    ],
    related: ["pdf-to-text", "find-duplicate-pdf-pages", "merge-pdf", "pdf-to-markdown"],
  },
  "pdf-forms": {
    seoTitle: "Fill PDF Forms in Your Browser, Privately",
    seoDescription: "Fill in interactive PDF form fields (text, checkboxes, choices) and save a completed copy, optionally flattened. Nothing is uploaded.",
    summary: "Fill in a PDF's interactive fields and save a completed copy.",
    steps: [
      ["Choose a PDF form", "PlayPDF lists every fillable field: text boxes, checkboxes, choices and lists."],
      ["Fill it in", "Type and choose your answers in an accessible form beside the document."],
      ["Save", "Keep the fields editable, or flatten them into the page. Saved values are read back to check them."],
    ],
    limitations: [
      "Works with standard (AcroForm) fields. Dynamic XFA forms can't be filled; their standard fields are used where present.",
      "Answers use the Helvetica font, which supports Latin characters only for now.",
      "Signature fields aren't filled; use Sign PDF to place a signature image.",
      "Flattening removes the ability to edit the answers later.",
    ],
    formats: "One PDF form at a time.",
    faqs: [
      { q: "My form shows no fields. Why?", a: "It's probably a flat form: a picture of a form without interactive fields. You can still add text with tools like Edit PDF once that's available." },
      { q: "Are my answers stored?", a: "No. They exist only in this tab until you download the filled PDF." },
    ],
    related: ["sign-pdf", "merge-pdf", "protect-pdf", "remove-pdf-metadata"],
  },
  "extract-pdf-images": {
    seoTitle: "Extract Images From a PDF, Privately",
    seoDescription: "Save the photos and pictures embedded in a PDF at their original resolution, in your browser. JPGs are saved untouched; nothing is uploaded.",
    summary: "Save the pictures stored inside a PDF at their original resolution.",
    steps: [
      ["Choose a PDF", "Select the document on this device."],
      ["Extract", "PlayPDF finds the images stored in the file. JPG photos are copied exactly; other pictures are converted to PNG."],
      ["Download", "Save images one by one or all together as a ZIP."],
    ],
    limitations: [
      "Images in JPEG 2000, JBIG2, CMYK or indexed-colour formats can't be exported yet; you'll be told how many were skipped.",
      "Transparency (soft masks) isn't applied, so transparent areas may appear black or white.",
      "Text and vector drawings aren't images. To save whole pages as pictures, use PDF to JPG.",
      "An image used several times in the document is saved once.",
    ],
    formats: "One PDF at a time. Outputs: JPG and PNG.",
    faqs: [
      { q: "Are the images re-compressed?", a: "No. JPG images are saved exactly as stored. Other images are decoded and saved as lossless PNG." },
      { q: "Why is the image a different size than it looks in the PDF?", a: "PDFs scale images when drawing them. PlayPDF saves the image at the resolution stored in the file, which is usually the most detail available." },
    ],
    related: ["pdf-to-jpg", "compress-pdf", "split-pdf", "remove-pdf-metadata"],
  },
};

export function getToolContent(slug: string): ToolContent | undefined {
  return TOOL_CONTENT[slug];
}
