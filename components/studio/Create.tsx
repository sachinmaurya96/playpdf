"use client";

// Creating new PDFs from templates, text style presets and video insertion.
import { useId, useRef, useState } from "react";
import { ToolError } from "@/lib/errors";
import { closeAll } from "@/lib/studio/docs";
import { addObjects, assets, getState, reset, uid, updateObjects } from "@/lib/studio/store";
import { visualSize, type StudioObject, type StudioPage, type TextObject } from "@/lib/studio/types";
import { newText } from "./Canvas";
import { PagePreview } from "./PagePreview";
import { useModal } from "./useModal";
import styles from "./studio.module.css";

export const SIZES = {
  a4: { label: "A4", w: 595.28, h: 841.89 },
  letter: { label: "US Letter", w: 612, h: 792 },
  a5: { label: "A5", w: 419.53, h: 595.28 },
  square: { label: "Square", w: 600, h: 600 },
  slide: { label: "Slide 16:9", w: 960, h: 540 },
} as const;
export type SizeKey = keyof typeof SIZES;

export type TemplateKey = "blank" | "title" | "notes" | "letter" | "slides" | "poster";
export const TEMPLATES: { id: TemplateKey; name: string; hint: string; size?: SizeKey; pages?: number }[] = [
  { id: "blank", name: "Blank", hint: "An empty page" },
  { id: "title", name: "Title page", hint: "Title, subtitle and author" },
  { id: "notes", name: "Lined notes", hint: "Ruled pages for notes" },
  { id: "letter", name: "Letter", hint: "Sender, date and greeting" },
  { id: "slides", name: "Presentation", hint: "16:9 title and content slides", size: "slide", pages: 3 },
  { id: "poster", name: "Poster", hint: "Bold headline and a shape", size: "square" },
];

const t = (pageId: string, x: number, y: number, w: number, h: number, text: string, extra: Partial<TextObject> = {}): TextObject => ({
  ...newText(pageId, x, y, text),
  w,
  h,
  ...extra,
});

/** Builds pages and editable objects for a template. Everything stays editable. */
function build(tpl: TemplateKey, size: SizeKey, landscape: boolean, count: number): { pages: StudioPage[]; objects: StudioObject[] } {
  const s = SIZES[tpl === "slides" ? "slide" : size];
  const [W, H] = landscape && s.w < s.h ? [s.h, s.w] : [s.w, s.h];
  const pages: StudioPage[] = Array.from({ length: Math.max(1, Math.min(count, 50)) }, () => ({ id: uid("p"), docId: null, srcIndex: 0, rotation: 0, baseRotation: 0, width: W, height: H }));
  const objects: StudioObject[] = [];
  const m = Math.round(W * 0.09);
  const base = { rotation: 0, opacity: 1 };
  pages.forEach((p, i) => {
    if (tpl === "title" && i === 0) {
      objects.push({ ...base, id: uid(), pageId: p.id, type: "rect", x: m, y: H * 0.3 - 18, w: 56, h: 6, fill: "#2563eb", stroke: null, strokeWidth: 0, radius: 3 });
      objects.push(t(p.id, m, H * 0.3, W - 2 * m, 90, "Document title", { font: "Times", size: 40, bold: true, lineHeight: 1.1 }));
      objects.push(t(p.id, m, H * 0.3 + 100, W - 2 * m, 40, "A short subtitle that explains what this is about", { size: 16, color: "#536380" }));
      objects.push(t(p.id, m, H - m - 30, W - 2 * m, 24, "Author name · Date", { size: 11, color: "#536380" }));
    }
    if (tpl === "notes") {
      if (i === 0) objects.push(t(p.id, m, m * 0.7, W - 2 * m, 32, "Notes", { font: "Times", size: 22, bold: true }));
      for (let y = m * 0.7 + 52; y < H - m * 0.6; y += 26)
        objects.push({ ...base, id: uid(), pageId: p.id, type: "line", x: m, y, w: W - 2 * m, h: 0.1, stroke: "#c3cddc", strokeWidth: 0.6, flip: false });
    }
    if (tpl === "letter" && i === 0) {
      objects.push(t(p.id, m, m, 240, 60, "Your name\nStreet address\nCity, postcode", { size: 11, lineHeight: 1.35 }));
      objects.push(t(p.id, W - m - 160, m, 160, 20, "Date", { size: 11, align: "right" }));
      objects.push(t(p.id, m, m + 110, 240, 60, "Recipient name\nCompany\nAddress", { size: 11, lineHeight: 1.35 }));
      objects.push(t(p.id, m, m + 200, W - 2 * m, 24, "Dear …,", { size: 12 }));
      objects.push(t(p.id, m, m + 234, W - 2 * m, 220, "Write your letter here.", { size: 12, lineHeight: 1.5 }));
      objects.push(t(p.id, m, H - m - 70, 240, 44, "Kind regards,\nYour name", { size: 12, lineHeight: 1.5 }));
    }
    if (tpl === "slides") {
      objects.push({ ...base, id: uid(), pageId: p.id, type: "rect", x: 0, y: H - 10, w: W, h: 10, fill: "#2563eb", stroke: null, strokeWidth: 0, radius: 0 });
      if (i === 0) {
        objects.push(t(p.id, 80, H * 0.36, W - 160, 80, "Presentation title", { size: 44, bold: true, lineHeight: 1.1 }));
        objects.push(t(p.id, 80, H * 0.36 + 90, W - 160, 36, "Subtitle or speaker", { size: 20, color: "#536380" }));
      } else {
        objects.push(t(p.id, 60, 44, W - 120, 50, `Slide ${i + 1} heading`, { size: 30, bold: true }));
        objects.push(t(p.id, 60, 120, W - 120, 220, "• First point\n• Second point\n• Third point", { size: 20, lineHeight: 1.6 }));
      }
    }
    if (tpl === "poster" && i === 0) {
      objects.push({ ...base, id: uid(), pageId: p.id, type: "ellipse", x: W * 0.55, y: -H * 0.12, w: W * 0.6, h: W * 0.6, fill: "#e2f5f4", stroke: null, strokeWidth: 0, radius: 0 });
      objects.push(t(p.id, m, H * 0.32, W - 2 * m, 140, "BIG\nHEADLINE", { size: 64, bold: true, lineHeight: 1, letterSpacing: 2 }));
      objects.push(t(p.id, m, H * 0.32 + 160, W - 2 * m, 60, "Add the details: date, place and a short call to action.", { size: 16, color: "#2b3a55" }));
    }
  });
  return { pages, objects };
}

/** Replaces the open document with a new one. A fresh template counts as unchanged until it's edited. */
export async function createDocument(tpl: TemplateKey, size: SizeKey, landscape: boolean, count: number, name: string) {
  await closeAll();
  const { pages, objects } = build(tpl, size, landscape, count);
  reset({ name: name.trim() || "Untitled document", sources: [], pages, objects, selection: [], selectedPages: [], dirty: false });
}

/** Asks before work that hasn't been exported is replaced by another document. */
export function confirmReplace() {
  return !getState().dirty || window.confirm("Replace the open document? Changes you haven't exported will be lost.");
}

const previews = new Map<TemplateKey, { width: number; height: number; objects: StudioObject[] }>();
/** The first page of a template, built once, for its preview card. */
function preview(tpl: TemplateKey) {
  let p = previews.get(tpl);
  if (!p) {
    const { pages, objects } = build(tpl, TEMPLATES.find((x) => x.id === tpl)?.size ?? "a4", false, 1);
    p = { width: pages[0].width, height: pages[0].height, objects };
    previews.set(tpl, p);
  }
  return p;
}

/** Template cards are framed at 10:11; pages sit inside at 84% of the frame. */
const FRAME = 10 / 11;
export function TemplateArt({ id }: { id: TemplateKey }) {
  const p = preview(id);
  return (
    <span className={styles.tplArt} aria-hidden="true">
      <PagePreview width={p.width} height={p.height} objects={p.objects} className={styles.tplPage} style={{ width: `${Math.min(1, p.width / p.height / FRAME) * 84}%` }} />
    </span>
  );
}

export function NewDocDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (template: string) => void }) {
  const [tpl, setTpl] = useState<TemplateKey>("blank");
  const [size, setSize] = useState<SizeKey>("a4");
  const [landscape, setLandscape] = useState(false);
  const [count, setCount] = useState(1);
  const [name, setName] = useState("Untitled document");
  const formRef = useRef<HTMLFormElement>(null);
  useModal(formRef);
  const id = useId();
  const fixed = TEMPLATES.find((x) => x.id === tpl)?.size;
  // Templates with a set size (slides, square posters) show their own orientation; a square has none.
  const [portrait, wide] = fixed ? [SIZES[fixed].h > SIZES[fixed].w, SIZES[fixed].w > SIZES[fixed].h] : [!landscape, landscape];
  return (
    <div className={styles.dialogBackdrop} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <form
        ref={formRef}
        className={`${styles.dialog} ${styles.dialogWide} ${styles.dialogSplit}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!confirmReplace()) return;
          await createDocument(tpl, fixed ?? size, landscape, count, name);
          onCreated(TEMPLATES.find((x) => x.id === tpl)?.name ?? "");
        }}
      >
        <h2 id={`${id}-t`} className={styles.dialogTitle}>Create a PDF</h2>
        <div className={styles.dialogBody}>
          <fieldset className={styles.templates}>
            <legend className="visually-hidden">Template</legend>
            {TEMPLATES.map((x) => (
              // The radio covers the whole card; double-click a card to create it straight away.
              <div key={x.id} className={styles.template} onDoubleClick={() => formRef.current?.requestSubmit()}>
                <TemplateArt id={x.id} />
                <label className={styles.tplLabel}>
                  <input
                    type="radio"
                    name={`${id}-tpl`}
                    className={styles.tplInput}
                    checked={tpl === x.id}
                    onChange={() => {
                      setTpl(x.id);
                      setCount(x.pages ?? 1);
                    }}
                    autoFocus={x.id === "blank"}
                  />
                  <span className={styles.tplName}>{x.name}</span>
                  <small>{x.hint}</small>
                </label>
              </div>
            ))}
          </fieldset>
          <div className={styles.formGrid}>
            <label htmlFor={`${id}-n`} className="field-label">Name</label>
            <input id={`${id}-n`} className="input" value={name} onChange={(e) => setName(e.target.value)} />
            <label htmlFor={`${id}-s`} className="field-label">Page size</label>
            <select id={`${id}-s`} className="select" value={fixed ?? size} disabled={!!fixed} onChange={(e) => setSize(e.target.value as SizeKey)}>
              {Object.entries(SIZES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <span className="field-label">Orientation</span>
            <span className="choice-row">
              <label className="choice"><input type="radio" name={`${id}-o`} checked={portrait} onChange={() => setLandscape(false)} disabled={!!fixed} /><span>Portrait</span></label>
              <label className="choice"><input type="radio" name={`${id}-o`} checked={wide} onChange={() => setLandscape(true)} disabled={!!fixed} /><span>Landscape</span></label>
            </span>
            <label htmlFor={`${id}-c`} className="field-label">Pages</label>
            <input id={`${id}-c`} type="number" className="input" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, e.target.valueAsNumber || 1)))} />
          </div>
        </div>
        <div className={`${styles.dialogActions} ${styles.dialogFoot}`}>
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Create PDF</button>
        </div>
      </form>
    </div>
  );
}

/* ---------------------------------------------------------- Text styles */

export const TEXT_PRESETS: { name: string; style: Partial<TextObject>; sample: string; h: number }[] = [
  { name: "Title", style: { font: "Times", size: 36, bold: true, italic: false, lineHeight: 1.1, color: "#172b4d" }, sample: "Title", h: 52 },
  { name: "Heading", style: { font: "Helvetica", size: 24, bold: true, italic: false, lineHeight: 1.2, color: "#172b4d" }, sample: "Heading", h: 36 },
  { name: "Subheading", style: { font: "Helvetica", size: 16, bold: true, italic: false, lineHeight: 1.3, color: "#2b3a55" }, sample: "Subheading", h: 26 },
  { name: "Body", style: { font: "Helvetica", size: 12, bold: false, italic: false, lineHeight: 1.5, color: "#2b3a55" }, sample: "Body text", h: 60 },
  { name: "Quote", style: { font: "Times", size: 16, bold: false, italic: true, lineHeight: 1.4, color: "#2b3a55" }, sample: "“A memorable quote.”", h: 48 },
  { name: "Caption", style: { font: "Helvetica", size: 9, bold: false, italic: false, lineHeight: 1.3, color: "#536380", letterSpacing: 0.3 }, sample: "Caption", h: 18 },
  { name: "Bulleted list", style: { font: "Helvetica", size: 12, bold: false, italic: false, lineHeight: 1.6, color: "#2b3a55" }, sample: "• First item\n• Second item\n• Third item", h: 66 },
];

/** Applies a preset to selected text boxes, or inserts a new one on the current page. */
export function applyPreset(i: number, currentPage: number) {
  const p = TEXT_PRESETS[i];
  const st = getState();
  const selected = st.objects.filter((o) => st.selection.includes(o.id) && o.type === "text");
  if (selected.length) {
    updateObjects(selected.map((o) => o.id), (o) => ({ ...p.style, h: Math.max(o.h, p.h) }) as Partial<StudioObject>);
    return;
  }
  const page = st.pages[currentPage];
  if (!page) return;
  const { w } = visualSize(page);
  addObjects([{ ...newText(page.id, 56, 80, p.sample), w: Math.min(420, w - 112), h: p.h, ...p.style }]);
}

/* ---------------------------------------------------------- Video */

const MAX_VIDEO = 50 * 1024 * 1024;

/** Captures a poster frame locally and keeps the video bytes for embedding as an attachment. */
export async function insertVideo(file: File, currentPage: number, at?: { x: number; y: number }) {
  if (!file.type.startsWith("video/")) throw new ToolError("INVALID_FORMAT", "Choose a video file.");
  if (file.size > MAX_VIDEO) throw new ToolError("TOO_LARGE", "Videos up to 50 MB can be attached.");
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((res, rej) => {
      video.onloadeddata = () => res();
      video.onerror = () => rej(new ToolError("UNSUPPORTED", "This browser can't read that video format."));
    });
    video.currentTime = Math.min(0.5, (video.duration || 1) / 3);
    await new Promise<void>((res) => (video.onseeked = () => res()));
    const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
    const k = Math.min(1, 1280 / vw);
    const c = document.createElement("canvas");
    c.width = Math.round(vw * k);
    c.height = Math.round(vh * k);
    c.getContext("2d")!.drawImage(video, 0, 0, c.width, c.height);
    const poster = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new ToolError("OOM"))), "image/jpeg", 0.88));
    const posterId = uid("a");
    assets.set(posterId, { bytes: new Uint8Array(await poster.arrayBuffer()), mime: "image/jpeg", url: URL.createObjectURL(poster) });
    const videoId = uid("a");
    assets.set(videoId, { bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type });
    const page = getState().pages[currentPage];
    if (!page) return;
    const { w, h } = visualSize(page);
    const ow = Math.min(w * 0.6, 360);
    const oh = (ow * vh) / vw;
    const name = file.name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 100) || "video.mp4";
    addObjects([{ id: uid(), pageId: page.id, type: "video", assetId: posterId, videoAssetId: videoId, fileName: name, x: at ? Math.min(at.x, w - ow) : (w - ow) / 2, y: at ? Math.min(at.y, h - oh) : (h - oh) / 3, w: ow, h: oh, rotation: 0, opacity: 1 }]);
  } finally {
    URL.revokeObjectURL(url);
  }
}
