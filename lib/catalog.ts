// The single source of truth for PlayPDF's tool roadmap. Every surface (landing,
// dashboard, tool routes, sitemap, footer) reads from here. A tool is only
// linked, listed as usable or indexed when its status is "ready" (or, for
// opt-in, clearly labelled "experimental").

export type ToolStatus = "planned" | "experimental" | "ready";

export type CategoryId =
  | "organize"
  | "optimize"
  | "convert-to"
  | "convert-from"
  | "edit"
  | "security"
  | "intelligence"
  | "extras";

export interface Category {
  id: CategoryId;
  name: string;
  shortName: string;
  blurb: string;
}

export const CATEGORIES: Category[] = [
  { id: "organize", name: "Organize", shortName: "Organize", blurb: "Combine, split and arrange pages." },
  { id: "optimize", name: "Optimize", shortName: "Optimize", blurb: "Make files smaller or searchable." },
  { id: "convert-to", name: "Convert to PDF", shortName: "To PDF", blurb: "Turn images and other files into PDFs." },
  { id: "convert-from", name: "Convert from PDF", shortName: "From PDF", blurb: "Turn PDF pages into other formats." },
  { id: "edit", name: "Edit", shortName: "Edit", blurb: "Rotate, number, watermark and crop pages." },
  { id: "security", name: "Security", shortName: "Security", blurb: "Passwords, signatures and comparisons." },
  { id: "intelligence", name: "Intelligence", shortName: "Intelligence", blurb: "Understand documents with local models." },
  { id: "extras", name: "Extras", shortName: "Extras", blurb: "Text, metadata and more specialised tasks." },
];

export type IconKey =
  | "merge" | "split" | "remove-pages" | "extract-pages" | "organize" | "scan"
  | "compress" | "repair" | "ocr"
  | "jpg-to-pdf" | "word" | "powerpoint" | "excel" | "html"
  | "pdf-to-jpg" | "pdf-to-word" | "pdf-to-powerpoint" | "pdf-to-excel" | "pdfa"
  | "rotate" | "page-numbers" | "watermark" | "crop" | "edit" | "forms"
  | "unlock" | "protect" | "sign" | "redact" | "compare"
  | "summarize" | "translate" | "markdown"
  | "chat" | "mind-map" | "audio" | "text" | "json" | "images" | "handwriting"
  | "privacy-scan" | "duplicates" | "metadata" | "resize" | "flashcards" | "quiz"
  | "keywords" | "presentation" | "workflow";

export interface ToolDef {
  slug: string;
  name: string;
  category: CategoryId;
  phase: 1 | 2 | 3 | 4;
  engine: string;
  status: ToolStatus;
  /** One sentence for cards. */
  short: string;
  /** Extra search terms; matched case-insensitively. */
  aliases: string[];
  icon: IconKey;
  popular?: boolean;
}

export const TOOLS: ToolDef[] = [
  // Organize
  { slug: "merge-pdf", name: "Merge PDF", category: "organize", phase: 1, engine: "pdf-lib", status: "ready", popular: true,
    short: "Combine several PDFs into one, in the order you choose.", icon: "merge",
    aliases: ["combine", "join", "append", "concatenate", "unite", "put together"] },
  { slug: "split-pdf", name: "Split PDF", category: "organize", phase: 1, engine: "pdf-lib + fflate", status: "ready", popular: true,
    short: "Separate page ranges into new files.", icon: "split",
    aliases: ["separate", "divide", "break apart", "cut", "burst"] },
  { slug: "remove-pdf-pages", name: "Remove Pages", category: "organize", phase: 1, engine: "pdf-lib", status: "ready",
    short: "Delete the pages you don't need.", icon: "remove-pages",
    aliases: ["delete pages", "drop pages", "remove page", "discard"] },
  { slug: "extract-pdf-pages", name: "Extract Pages", category: "organize", phase: 1, engine: "pdf-lib + fflate", status: "ready",
    short: "Save selected pages as a new PDF.", icon: "extract-pages",
    aliases: ["select pages", "pull pages", "save pages", "copy pages"] },
  { slug: "organize-pdf", name: "Organize PDF", category: "organize", phase: 1, engine: "pdf-lib + PDF.js", status: "ready", popular: true,
    short: "Reorder, rotate, duplicate and remove pages.", icon: "organize",
    aliases: ["reorder", "rearrange", "sort pages", "move pages", "page order"] },
  { slug: "scan-to-pdf", name: "Scan to PDF", category: "organize", phase: 2, engine: "Camera/File API + Canvas + pdf-lib", status: "planned",
    short: "Capture paper pages with your camera.", icon: "scan",
    aliases: ["camera", "scanner", "photo to pdf", "capture"] },

  // Optimize
  { slug: "compress-pdf", name: "Compress PDF", category: "optimize", phase: 2, engine: "QPDF WASM + raster rebuild", status: "ready",
    short: "Reduce file size with lossless or image-based modes.", icon: "compress",
    aliases: ["reduce size", "shrink", "smaller", "optimize", "make smaller"] },
  { slug: "repair-pdf", name: "Repair PDF", category: "optimize", phase: 4, engine: "pdf-lib object scan", status: "experimental",
    short: "Attempt to recover a damaged PDF.", icon: "repair",
    aliases: ["fix", "recover", "corrupt", "broken"] },
  { slug: "ocr-pdf", name: "OCR PDF", category: "optimize", phase: 2, engine: "PDF.js + Tesseract.js", status: "planned",
    short: "Recognise text in scanned pages.", icon: "ocr",
    aliases: ["recognize text", "searchable", "scan to text", "text recognition"] },

  // Convert to PDF
  { slug: "jpg-to-pdf", name: "JPG to PDF", category: "convert-to", phase: 1, engine: "pdf-lib + Canvas", status: "ready", popular: true,
    short: "Turn JPG and PNG images into a PDF.", icon: "jpg-to-pdf",
    aliases: ["image to pdf", "png to pdf", "photo to pdf", "pictures to pdf", "jpeg"] },
  { slug: "word-to-pdf", name: "Word to PDF", category: "convert-to", phase: 4, engine: "LibreOffice WASM candidate", status: "planned",
    short: "Convert DOCX documents to PDF.", icon: "word", aliases: ["docx", "doc", "word"] },
  { slug: "powerpoint-to-pdf", name: "PowerPoint to PDF", category: "convert-to", phase: 4, engine: "LibreOffice WASM candidate", status: "planned",
    short: "Convert PPTX slides to PDF.", icon: "powerpoint", aliases: ["pptx", "ppt", "slides"] },
  { slug: "excel-to-pdf", name: "Excel to PDF", category: "convert-to", phase: 4, engine: "LibreOffice WASM candidate", status: "planned",
    short: "Convert XLSX sheets to PDF.", icon: "excel", aliases: ["xlsx", "spreadsheet", "xls"] },
  { slug: "html-to-pdf", name: "HTML to PDF", category: "convert-to", phase: 2, engine: "Sanitizer + isolated rendering", status: "planned",
    short: "Turn local HTML into a PDF.", icon: "html", aliases: ["web page", "html"] },

  // Convert from PDF
  { slug: "pdf-to-jpg", name: "PDF to JPG", category: "convert-from", phase: 1, engine: "PDF.js + Canvas + fflate", status: "ready", popular: true,
    short: "Save each page as a JPG image.", icon: "pdf-to-jpg",
    aliases: ["pdf to image", "pdf to png", "export images", "page images", "jpeg"] },
  { slug: "pdf-to-word", name: "PDF to Word", category: "convert-from", phase: 4, engine: "PDF.js + docx", status: "planned",
    short: "Create an editable DOCX from PDF text.", icon: "pdf-to-word", aliases: ["docx", "word"] },
  { slug: "pdf-to-powerpoint", name: "PDF to PowerPoint", category: "convert-from", phase: 4, engine: "PDF.js + PptxGenJS", status: "planned",
    short: "Turn pages into presentation slides.", icon: "pdf-to-powerpoint", aliases: ["pptx", "slides"] },
  { slug: "pdf-to-excel", name: "PDF to Excel", category: "convert-from", phase: 4, engine: "PDF.js + table heuristics", status: "planned",
    short: "Pull tables into a spreadsheet.", icon: "pdf-to-excel", aliases: ["xlsx", "csv", "tables"] },
  { slug: "pdf-to-pdfa", name: "PDF to PDF/A", category: "convert-from", phase: 4, engine: "Archival engine + validator", status: "planned",
    short: "Create an archival PDF/A copy.", icon: "pdfa", aliases: ["archive", "pdfa", "long term"] },

  // Edit
  { slug: "rotate-pdf", name: "Rotate PDF", category: "edit", phase: 1, engine: "pdf-lib", status: "ready", popular: true,
    short: "Turn pages to the right orientation.", icon: "rotate",
    aliases: ["turn", "orientation", "landscape", "portrait", "flip"] },
  { slug: "add-page-numbers", name: "Add Page Numbers", category: "edit", phase: 1, engine: "pdf-lib", status: "ready",
    short: "Number pages with your chosen format.", icon: "page-numbers",
    aliases: ["number pages", "pagination", "page count", "bates"] },
  { slug: "watermark-pdf", name: "Add Watermark", category: "edit", phase: 1, engine: "pdf-lib", status: "ready",
    short: "Stamp text across selected pages.", icon: "watermark",
    aliases: ["stamp", "draft", "confidential", "overlay text"] },
  { slug: "crop-pdf", name: "Crop PDF", category: "edit", phase: 1, engine: "pdf-lib + PDF.js", status: "ready",
    short: "Trim page margins to a visible area.", icon: "crop",
    aliases: ["trim", "margins", "cut edges", "crop box"] },
  { slug: "edit-pdf", name: "Edit PDF", category: "edit", phase: 2, engine: "PDF.js + pdf-lib overlay", status: "planned",
    short: "Add text, shapes, highlights and drawings.", icon: "edit",
    aliases: ["annotate", "add text", "draw", "highlight"] },
  { slug: "pdf-forms", name: "PDF Forms", category: "edit", phase: 2, engine: "pdf-lib", status: "ready",
    short: "Fill in interactive form fields.", icon: "forms", aliases: ["fill form", "acroform", "fields"] },

  // Security
  { slug: "unlock-pdf", name: "Unlock PDF", category: "security", phase: 2, engine: "QPDF WASM", status: "ready",
    short: "Remove a password you know.", icon: "unlock", aliases: ["remove password", "decrypt", "unprotect"] },
  { slug: "protect-pdf", name: "Protect PDF", category: "security", phase: 2, engine: "QPDF WASM", status: "ready",
    short: "Add a password with AES-256 encryption.", icon: "protect", aliases: ["password", "encrypt", "lock", "secure"] },
  { slug: "sign-pdf", name: "Sign PDF", category: "security", phase: 2, engine: "pdf-lib + canvas", status: "ready",
    short: "Place a drawn or typed signature.", icon: "sign", aliases: ["signature", "e-sign", "initials"] },
  { slug: "redact-pdf", name: "Redact PDF", category: "security", phase: 4, engine: "Raster rebuild", status: "planned",
    short: "Permanently black out areas.", icon: "redact", aliases: ["black out", "censor", "hide text"] },
  { slug: "compare-pdf", name: "Compare PDF", category: "security", phase: 2, engine: "PDF.js + diff", status: "ready",
    short: "Spot differences between two versions.", icon: "compare", aliases: ["diff", "differences", "changes", "versions"] },

  // Intelligence
  { slug: "summarize-pdf", name: "AI PDF Summarizer", category: "intelligence", phase: 3, engine: "Transformers.js + PDF.js", status: "experimental",
    short: "Summarise long documents locally.", icon: "summarize", aliases: ["summary", "tldr", "digest"] },
  { slug: "translate-pdf", name: "Translate PDF", category: "intelligence", phase: 3, engine: "Local ONNX translation", status: "planned",
    short: "Translate text with a local model.", icon: "translate", aliases: ["translation", "language"] },
  { slug: "pdf-to-markdown", name: "PDF to Markdown", category: "intelligence", phase: 2, engine: "PDF.js + layout heuristics", status: "ready",
    short: "Turn PDF text into editable Markdown.", icon: "markdown", aliases: ["md", "markdown", "notes"] },

  // Extras
  { slug: "chat-with-pdf", name: "Chat with PDF", category: "extras", phase: 3, engine: "Local embeddings + local LLM", status: "experimental",
    short: "Ask questions answered from the document.", icon: "chat", aliases: ["ask", "question", "q&a"] },
  { slug: "pdf-to-mind-map", name: "PDF to Mind Map", category: "extras", phase: 3, engine: "Local generation", status: "planned",
    short: "Map the main ideas of a document.", icon: "mind-map", aliases: ["mindmap", "outline", "diagram"] },
  { slug: "pdf-to-audio", name: "PDF to Audio", category: "extras", phase: 4, engine: "Local TTS", status: "planned",
    short: "Listen to a document read aloud.", icon: "audio", aliases: ["speech", "read aloud", "tts"] },
  { slug: "pdf-to-text", name: "PDF to Text", category: "extras", phase: 1, engine: "PDF.js", status: "ready",
    short: "Extract the text layer as plain text.", icon: "text",
    aliases: ["txt", "extract text", "copy text", "plain text"] },
  { slug: "pdf-to-json", name: "PDF to JSON", category: "extras", phase: 3, engine: "PDF.js", status: "ready",
    short: "Export text blocks with page positions.", icon: "json", aliases: ["json", "structured", "data"] },
  { slug: "extract-pdf-images", name: "Extract Images", category: "extras", phase: 2, engine: "Image extraction adapter", status: "ready",
    short: "Save images embedded in a PDF.", icon: "images", aliases: ["pull images", "pictures", "photos"] },
  { slug: "handwriting-to-text", name: "Handwriting to Text", category: "extras", phase: 4, engine: "Handwriting ONNX OCR", status: "planned",
    short: "Read handwritten pages.", icon: "handwriting", aliases: ["handwritten", "notes", "hwr"] },
  { slug: "pdf-privacy-scanner", name: "Privacy Scanner", category: "extras", phase: 3, engine: "Local NER + patterns", status: "ready",
    short: "Find emails, phone numbers and card numbers.", icon: "privacy-scan", aliases: ["pii", "personal data", "sensitive", "ai privacy scanner"] },
  { slug: "find-duplicate-pdf-pages", name: "Find Duplicate Pages", category: "extras", phase: 2, engine: "PDF.js + hashing", status: "ready",
    short: "Spot repeated pages.", icon: "duplicates", aliases: ["duplicates", "repeated", "same pages"] },
  { slug: "remove-pdf-metadata", name: "Remove Metadata", category: "extras", phase: 2, engine: "pdf-lib", status: "ready",
    short: "Strip author, title and other properties.", icon: "metadata", aliases: ["properties", "author", "clean", "exif"] },
  { slug: "resize-pdf", name: "Resize PDF", category: "extras", phase: 1, engine: "pdf-lib", status: "ready",
    short: "Fit pages to A4, Letter or another size.", icon: "resize",
    aliases: ["page size", "a4", "letter", "scale", "paper size"] },
  { slug: "pdf-flashcards", name: "PDF Flashcards", category: "extras", phase: 3, engine: "Local generation", status: "planned",
    short: "Make study cards from a document.", icon: "flashcards", aliases: ["study", "cards", "anki"] },
  { slug: "pdf-to-quiz", name: "PDF to Quiz", category: "extras", phase: 3, engine: "Local generation", status: "planned",
    short: "Generate practice questions.", icon: "quiz", aliases: ["questions", "test", "mcq"] },
  { slug: "pdf-keyword-extractor", name: "PDF Keyword Extractor", category: "extras", phase: 3, engine: "TF-IDF", status: "ready",
    short: "Find the most significant terms.", icon: "keywords", aliases: ["keywords", "terms", "tags", "topics"] },
  { slug: "pdf-to-presentation", name: "AI PDF to Presentation", category: "extras", phase: 4, engine: "Local generation + PptxGenJS", status: "planned",
    short: "Draft slides from a document.", icon: "presentation", aliases: ["slides", "deck", "pptx"] },
  { slug: "pdf-workflow", name: "PDF Workflow Builder", category: "extras", phase: 4, engine: "Adapter orchestration", status: "planned",
    short: "Chain several tools together.", icon: "workflow", aliases: ["automation", "batch", "pipeline"] },
];

export const POPULAR_ORDER = ["merge-pdf", "split-pdf", "organize-pdf", "pdf-to-jpg", "jpg-to-pdf", "rotate-pdf"];

export function getTool(slug: string): ToolDef | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

export function getCategory(id: CategoryId): Category {
  const c = CATEGORIES.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown category ${id}`);
  return c;
}

/** Tools a visitor can actually use (ready, plus opt-in experimental). */
export function availableTools(): ToolDef[] {
  return TOOLS.filter((t) => t.status === "ready" || t.status === "experimental");
}

export function readyTools(): ToolDef[] {
  return TOOLS.filter((t) => t.status === "ready");
}

export function plannedTools(): ToolDef[] {
  return TOOLS.filter((t) => t.status === "planned");
}

export function popularTools(): ToolDef[] {
  return POPULAR_ORDER.map((s) => getTool(s)).filter((t): t is ToolDef => !!t && t.status === "ready");
}

export function normalizeQuery(q: string): string {
  return q.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}

/** Local, in-memory search over name, description and aliases. */
export function searchTools(query: string, pool: ToolDef[]): ToolDef[] {
  const q = normalizeQuery(query);
  if (!q) return pool;
  const terms = q.split(" ");
  const scored = pool
    .map((t) => {
      const name = normalizeQuery(t.name);
      const hay = normalizeQuery([t.name, t.short, ...t.aliases, getCategory(t.category).name].join(" "));
      if (!terms.every((term) => hay.includes(term))) return null;
      let score = 0;
      if (name === q) score += 100;
      if (name.startsWith(q)) score += 50;
      if (name.includes(q)) score += 25;
      if (t.aliases.some((a) => normalizeQuery(a).startsWith(q))) score += 15;
      return { t, score };
    })
    .filter((x): x is { t: ToolDef; score: number } => x !== null);
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.t);
}
