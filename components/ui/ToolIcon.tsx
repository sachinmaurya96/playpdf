import {
  Archive, AudioLines, Braces, BrainCircuit, Camera, Combine, Copy, Crop, Droplets, Eraser, FileCheck2,
  FileCode, FileImage, FileLock2, FileMinus2, FileOutput, FileScan, FileSearch, FileSpreadsheet, FileText,
  FileType, Fingerprint, GitCompare, Hash, Highlighter, ImageDown, Images, Languages, LayoutGrid, ListChecks,
  LockOpen, MessagesSquare, Network, PencilLine, Presentation, RotateCw, Scaling, ScanText, Shrink, Signature,
  SquareDashed, Tags, TextCursorInput, WandSparkles, Workflow, Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { IconKey } from "@/lib/catalog";

const MAP: Record<IconKey, LucideIcon> = {
  merge: Combine, split: SquareDashed, "remove-pages": FileMinus2, "extract-pages": FileOutput,
  organize: LayoutGrid, scan: Camera, compress: Shrink, repair: Wrench, ocr: ScanText,
  "jpg-to-pdf": FileImage, word: FileType, powerpoint: Presentation, excel: FileSpreadsheet, html: FileCode,
  "pdf-to-jpg": ImageDown, "pdf-to-word": FileText, "pdf-to-powerpoint": Presentation,
  "pdf-to-excel": FileSpreadsheet, pdfa: Archive, rotate: RotateCw, "page-numbers": Hash,
  watermark: Droplets, crop: Crop, edit: PencilLine, forms: TextCursorInput, unlock: LockOpen,
  protect: FileLock2, sign: Signature, redact: Eraser, compare: GitCompare, summarize: WandSparkles,
  translate: Languages, markdown: FileCheck2, chat: MessagesSquare, "mind-map": Network, audio: AudioLines,
  text: FileText, json: Braces, images: Images, handwriting: Highlighter, "privacy-scan": Fingerprint,
  duplicates: Copy, metadata: FileSearch, resize: Scaling, flashcards: ListChecks, quiz: BrainCircuit,
  keywords: Tags, presentation: Presentation, workflow: Workflow,
};

export function ToolIcon({ icon, size = 20 }: { icon: IconKey; size?: number }) {
  const Icon = MAP[icon] ?? FileScan;
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" focusable="false" />;
}
