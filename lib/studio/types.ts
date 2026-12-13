// PlayPDF Studio document model. Geometry is in PDF points in the page's
// *visual* space (as displayed, after rotation), origin top-left, y down.

export type FontFamily =
  | "Helvetica" | "Times" | "Courier" | "Inter" | "Montserrat" | "Lora" | "Merriweather" | "Playfair" | "Caveat"
  | "Roboto" | "OpenSans" | "Poppins" | "Raleway" | "Garamond" | "Oswald" | "DancingScript" | "Pacifico" | "Hind" | "NotoDevanagari" | "SourceCodePro"
  // Same character widths as common document fonts, so edited PDF text keeps its length.
  | "Arimo" | "Tinos" | "Cousine" | "Carlito" | "Caladea" | "Gelasio";

interface Base {
  id: string;
  pageId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Clockwise degrees, about the object's centre. */
  rotation: number;
  opacity: number;
  /** Objects created together share a group id. */
  group?: string;
}

export interface TextObject extends Base {
  type: "text";
  text: string;
  font: FontFamily;
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  align: "left" | "center" | "right" | "justify";
  lineHeight: number;
  background: string | null;
  link?: string;
  /** Extra space between characters, in points. */
  letterSpacing?: number;
  /** Original glyph artwork, used until this line's text or formatting changes. */
  appearance?: {
    assetId: string;
    key: string;
    /** First baseline, in points below the box's top edge. */
    baseline?: number;
    width?: number;
    /** For a paragraph from an uploaded PDF: where each original line was (x and baseline relative to the box). */
    lines?: { text: string; x: number; baseline: number; width: number; start: number }[];
  };
}

export interface ImageObject extends Base {
  type: "image";
  assetId: string;
  keepRatio: boolean;
}

export interface ShapeObject extends Base {
  type: "rect" | "ellipse" | "polygon";
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  radius: number;
  /** For polygons: outline points relative to the box (0..1). */
  points?: [number, number][];
  dashed?: boolean;
}

export interface VideoObject extends Base {
  type: "video";
  /** Poster frame image asset shown on the page. */
  assetId: string;
  /** The video file, embedded in the PDF as an attachment. */
  videoAssetId: string;
  fileName: string;
}

export interface LineObject extends Base {
  type: "line" | "arrow";
  stroke: string;
  strokeWidth: number;
  /** Direction within the box: from top-left to bottom-right, or bottom-left to top-right. */
  flip: boolean;
}

export interface InkObject extends Base {
  type: "ink";
  /** Points relative to the box, 0..1. */
  points: [number, number][];
  stroke: string;
  strokeWidth: number;
}

export interface MarkupObject extends Base {
  type: "highlight" | "underline" | "strike";
  color: string;
}

export interface NoteObject extends Base {
  type: "note";
  text: string;
  color: string;
}

export interface RedactObject extends Base {
  type: "redact";
}

export type StudioObject = TextObject | ImageObject | ShapeObject | VideoObject | LineObject | InkObject | MarkupObject | NoteObject | RedactObject;
export type ObjectType = StudioObject["type"];

export interface StudioPage {
  id: string;
  /** Text-free artwork of a PDF page whose text was converted to editable objects. */
  backgroundAssetId?: string;
  /** Source document id, or null for a blank page. */
  docId: string | null;
  /** 0-based page index in the source. */
  srcIndex: number;
  /** Extra clockwise rotation applied in Studio. */
  rotation: 0 | 90 | 180 | 270;
  /** Source rotation (/Rotate) of the page. */
  baseRotation: number;
  /** Unrotated size in points (crop box). */
  width: number;
  height: number;
}

export interface StudioSource {
  id: string;
  name: string;
  pageCount: number;
}

export interface StudioState {
  name: string;
  sources: StudioSource[];
  pages: StudioPage[];
  objects: StudioObject[];
  selection: string[];
  selectedPages: string[];
  dirty: boolean;
  /** Locked: the document can be viewed, searched and exported, but not changed. */
  locked?: boolean;
}

export function visualSize(p: StudioPage): { w: number; h: number } {
  const r = (p.baseRotation + p.rotation) % 180 !== 0;
  return r ? { w: p.height, h: p.width } : { w: p.width, h: p.height };
}
