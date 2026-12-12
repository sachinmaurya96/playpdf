"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { RenderTask } from "pdfjs-dist";
import { Copy, Eraser, Highlighter, Pencil, Sparkles, Strikethrough, Type, Underline } from "lucide-react";
import {
  addObjects, beginTransaction, deleteObjects, endTransaction, getState, reorderObjects, select, uid, updateObjects, useStudio,
} from "@/lib/studio/store";
import { getDoc } from "@/lib/studio/docs";
import { FONTS } from "@/lib/studio/fonts";
import { originalTextAppearance } from "@/lib/studio/text-appearance";
import { assets } from "@/lib/studio/store";
import { visualSize, type StudioObject, type StudioPage, type TextObject } from "@/lib/studio/types";
import { Composer, FormatBar } from "./Writer";
import { ObjectBar } from "./ObjectBar";
import { SpellField } from "./Spell";
import styles from "./studio.module.css";

export type Tool = "select" | "hand" | "text" | "rect" | "ellipse" | "polygon" | "line" | "arrow" | "ink" | "highlight" | "note" | "redact" | "eraser";

export type PolygonKind = "triangle" | "diamond" | "star" | "hexagon" | "bubble";

export interface ToolStyle {
  stroke: string;
  fill: string | null;
  strokeWidth: number;
  highlight: string;
  dashed: boolean;
  polygon: PolygonKind;
}

/** Outline points (0..1) for each polygon preset. */
export function polygonPoints(kind: PolygonKind): [number, number][] {
  switch (kind) {
    case "triangle":
      return [[0.5, 0], [1, 1], [0, 1]];
    case "diamond":
      return [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
    case "hexagon":
      return [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]];
    case "bubble":
      return [[0, 0], [1, 0], [1, 0.72], [0.42, 0.72], [0.22, 1], [0.26, 0.72], [0, 0.72]];
    default: {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.2 : 0.5;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a) * 1.05 + 0.03]);
      }
      return pts;
    }
  }
}

interface Props {
  zoom: number;
  tool: Tool;
  toolStyle: ToolStyle;
  layout: "single" | "double";
  onToolDone: () => void;
  onCurrentPage: (index: number) => void;
  onAskAi: (text: string) => void;
  onEditSource: (pageId: string, immediate?: boolean) => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}

const SNAP = 5;
const MIN = 6;

export function newText(pageId: string, x: number, y: number, text = "Type here"): TextObject {
  return {
    id: uid(), pageId, type: "text", x, y, w: 220, h: 32, rotation: 0, opacity: 1, text, font: "Helvetica", size: 14,
    bold: false, italic: false, underline: false, color: "#202c29", align: "left", lineHeight: 1.25, background: null,
  };
}

export function Canvas({ zoom, tool, toolStyle, layout, onToolDone, onCurrentPage, onAskAi, onEditSource, scrollRef }: Props) {
  const pages = useStudio((s) => s.pages);
  const locked = useStudio((s) => !!s.locked);
  const [editing, setEditing] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [sel, setSel] = useState<{ pageId: string; objectId?: string; rects: { x: number; y: number; w: number; h: number }[]; text: string; top: number; left: number } | null>(null);

  // Track the page nearest the top of the viewport for the status bar.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) onCurrentPage(Number((vis[0].target as HTMLElement).dataset.index));
      },
      { root, threshold: [0.25, 0.6] },
    );
    root.querySelectorAll("[data-page-root]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pages, scrollRef, onCurrentPage]);

  // Turn a text selection in the PDF text layer into page rectangles.
  const onSelectionEnd = useCallback(() => {
    const s = window.getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return setSel(null);
    const node = s.anchorNode instanceof Element ? s.anchorNode : s.anchorNode?.parentElement;
    const pageEl = node?.closest<HTMLElement>("[data-page-root]");
    if (!pageEl) return setSel(null);
    const box = pageEl.getBoundingClientRect();
    const rects = Array.from(s.getRangeAt(0).getClientRects())
      .filter((r) => r.width > 1 && r.height > 1 && r.top >= box.top - 2 && r.bottom <= box.bottom + 2)
      .map((r) => ({ x: (r.left - box.left) / zoom, y: (r.top - box.top) / zoom, w: r.width / zoom, h: r.height / zoom }));
    if (!rects.length) return setSel(null);
    const first = s.getRangeAt(0).getBoundingClientRect();
    setSel({ pageId: pageEl.dataset.pageId!, objectId: node?.closest<HTMLElement>("[data-object-id]")?.dataset.objectId, rects, text: s.toString(), top: first.top, left: first.left + first.width / 2 });
  }, [zoom]);

  function markSelection(type: "highlight" | "underline" | "strike" | "redact") {
    if (!sel) return;
    const g = uid("g");
    addObjects(
      sel.rects.map((r) =>
        type === "redact"
          ? { id: uid(), pageId: sel.pageId, type, x: r.x, y: r.y, w: r.w, h: r.h, rotation: 0, opacity: 1, group: g }
          : { id: uid(), pageId: sel.pageId, type, x: r.x, y: r.y, w: r.w, h: r.h, rotation: 0, opacity: 1, color: type === "highlight" ? toolStyle.highlight : "#a12f32", group: g },
      ),
    );
    window.getSelection()?.removeAllRanges();
    setSel(null);
  }

  return (
    <div
      ref={scrollRef}
      className={styles.scroller}
      data-scroller
      data-tool={tool}
      // Focusable so keyboard users can scroll the pages with the arrow keys.
      tabIndex={0}
      role="region"
      aria-label="Document pages"
      onPointerUp={tool === "select" ? () => requestAnimationFrame(onSelectionEnd) : undefined}
      onScroll={() => {
        setSel(null);
        setMenu(null);
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) select([]);
        setMenu(null);
      }}
    >
      <div className={styles.pages} data-layout={layout}>
        {pages.map((p, i) => (
          <PageView
            key={p.id}
            page={p}
            index={i}
            zoom={zoom}
            tool={tool}
            toolStyle={toolStyle}
            editing={editing}
            setEditing={setEditing}
            onToolDone={onToolDone}
            onMenu={setMenu}
            onEditSource={(immediate) => { setSel(null); onEditSource(p.id, immediate); }}
          />
        ))}
      </div>
      {sel && !editing && (
        <div className={styles.floatBar} style={{ top: Math.max(8, sel.top - 48), left: sel.left }} role="toolbar" aria-label="Selected text" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}>
          <button type="button" disabled={locked} onClick={() => { if (sel.objectId) setEditing(sel.objectId); else onEditSource(sel.pageId); setSel(null); }}><Type size={16} aria-hidden="true" /> Edit text</button>
          <button type="button" onClick={() => markSelection("highlight")} title="Highlight">
            <Highlighter size={16} aria-hidden="true" /> Highlight
          </button>
          <button type="button" onClick={() => markSelection("underline")} title="Underline" aria-label="Underline">
            <Underline size={16} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => markSelection("strike")} title="Strikethrough" aria-label="Strikethrough">
            <Strikethrough size={16} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => markSelection("redact")} title="Mark for redaction" aria-label="Mark for redaction">
            <Eraser size={16} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => void navigator.clipboard.writeText(sel.text)} title="Copy text" aria-label="Copy text">
            <Copy size={16} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onAskAi(sel.text)} title="Ask the local AI about this text">
            <Sparkles size={16} aria-hidden="true" /> AI
          </button>
        </div>
      )}
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} onEdit={() => setEditing(menu.id)} />}
    </div>
  );
}

function ContextMenu({ x, y, id, onClose, onEdit }: { x: number; y: number; id: string; onClose: () => void; onEdit: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
  }, []);
  const obj = getState().objects.find((o) => o.id === id);
  const ids = getState().selection.includes(id) ? getState().selection : [id];
  const items: [string, () => void][] = [
    ...(obj?.type === "text" ? ([["Edit text", onEdit]] as [string, () => void][]) : []),
    ["Duplicate", () => duplicateObjects(ids)],
    ["Bring to front", () => reorderObjects(ids, "front")],
    ["Send to back", () => reorderObjects(ids, "back")],
    ["Delete", () => deleteObjects(ids)],
  ];
  return (
    <div
      ref={ref}
      className={styles.menu}
      style={{ top: y, left: x }}
      role="menu"
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const btns = Array.from(ref.current!.querySelectorAll("button"));
          const i = btns.indexOf(document.activeElement as HTMLButtonElement);
          btns[(i + (e.key === "ArrowDown" ? 1 : btns.length - 1)) % btns.length]?.focus();
        }
      }}
    >
      {items.map(([label, fn]) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          onClick={() => {
            fn();
            onClose();
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function duplicateObjects(ids: string[]) {
  const s = getState();
  const copies = s.objects.filter((o) => ids.includes(o.id)).map((o) => ({ ...o, id: uid(), x: o.x + 12, y: o.y + 12 }));
  if (copies.length) addObjects(copies);
}

const PageView = memo(function PageView({
  page,
  index,
  zoom,
  tool,
  toolStyle,
  editing,
  setEditing,
  onToolDone,
  onMenu,
  onEditSource,
}: {
  page: StudioPage;
  index: number;
  zoom: number;
  tool: Tool;
  toolStyle: ToolStyle;
  editing: string | null;
  setEditing: (id: string | null) => void;
  onToolDone: () => void;
  onMenu: (m: { x: number; y: number; id: string }) => void;
  onEditSource: (immediate?: boolean) => void;
}) {
  const objects = useStudio((s) => s.objects);
  const selection = useStudio((s) => s.selection);
  // Locked: view only (no writing, editing, dragging or drawing).
  const locked = useStudio((s) => !!s.locked);
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState<StudioObject | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [composer, setComposer] = useState<{ x: number; y: number; key: number } | null>(null);
  const { w, h } = visualSize(page);
  // Blank pages behave like a sheet of paper: click anywhere to start writing.
  const writable = page.docId === null && !page.backgroundAssetId && tool === "select" && !locked;
  const mine = objects.filter((o) => o.pageId === page.id);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    // Root at the editor's scroller so pages just outside the view pre-render.
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { root: el.closest("[data-scroller]"), rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Render the page (and its text layer) when visible; cancel stale renders.
  useEffect(() => {
    if (!visible || page.docId === null) return;
    const doc = getDoc(page.docId);
    if (!doc) return;
    let task: RenderTask | null = null;
    let live = true;
    const t = window.setTimeout(async () => {
      try {
        const pdfPage = await doc.getPage(page.srcIndex + 1);
        if (!live) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const rotation = (pdfPage.rotate + page.rotation) % 360;
        const vp = pdfPage.getViewport({ scale: zoom * dpr, rotation });
        const off = document.createElement("canvas");
        off.width = Math.floor(vp.width);
        off.height = Math.floor(vp.height);
        task = pdfPage.render({ canvas: off, viewport: vp, background: "#ffffff" });
        await task.promise;
        if (!live || !canvasRef.current) return;
        const c = canvasRef.current;
        c.width = off.width;
        c.height = off.height;
        c.getContext("2d")!.drawImage(off, 0, 0);
        off.width = off.height = 0;
        const container = textRef.current;
        if (container) {
          const { TextLayer } = await import("pdfjs-dist");
          container.replaceChildren();
          container.style.setProperty("--total-scale-factor", String(zoom));
          container.style.setProperty("--scale-factor", String(zoom));
          const tl = new TextLayer({ textContentSource: pdfPage.streamTextContent(), container, viewport: pdfPage.getViewport({ scale: zoom, rotation }) });
          await tl.render();
        }
      } catch {
        // Cancelled or failed renders leave the previous image in place.
      }
    }, 60);
    return () => {
      live = false;
      window.clearTimeout(t);
      task?.cancel();
    };
  }, [visible, page.docId, page.srcIndex, page.rotation, zoom]);

  const toPt = (e: React.PointerEvent) => {
    const r = rootRef.current!.getBoundingClientRect();
    return { x: Math.min(w, Math.max(0, (e.clientX - r.left) / zoom)), y: Math.min(h, Math.max(0, (e.clientY - r.top) / zoom)) };
  };

  // Drawing new objects with creation tools.
  const start = useRef<{ x: number; y: number } | null>(null);
  function onCreateDown(e: React.PointerEvent<HTMLDivElement>) {
    if (writable && e.button === 0 && e.target === e.currentTarget) {
      // Stop the browser moving focus away from the composer we're about to open.
      e.preventDefault();
      const st = getState();
      if (st.selection.length || editing) {
        select([]);
        setEditing(null);
        return;
      }
      const p = toPt(e);
      setComposer({ x: Math.min(p.x, w - 120), y: Math.max(0, p.y - 10), key: Date.now() });
      return;
    }
    if (locked || tool === "select" || tool === "hand" || tool === "eraser" || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toPt(e);
    start.current = p;
    const baseObj = { id: uid(), pageId: page.id, x: p.x, y: p.y, w: 0, h: 0, rotation: 0, opacity: 1 };
    if (tool === "text") {
      const t = newText(page.id, p.x, p.y);
      addObjects([t]);
      setEditing(t.id);
      start.current = null;
      onToolDone();
      return;
    }
    if (tool === "note") {
      addObjects([{ ...baseObj, type: "note", w: 22, h: 22, text: "", color: "#f4d35e" }]);
      start.current = null;
      onToolDone();
      return;
    }
    if (tool === "ink") setDraft({ ...baseObj, type: "ink", points: [[0, 0]], stroke: toolStyle.stroke, strokeWidth: toolStyle.strokeWidth });
    else if (tool === "rect" || tool === "ellipse") setDraft({ ...baseObj, type: tool, fill: toolStyle.fill, stroke: toolStyle.stroke, strokeWidth: toolStyle.strokeWidth, radius: 0, dashed: toolStyle.dashed });
    else if (tool === "polygon") setDraft({ ...baseObj, type: "polygon", fill: toolStyle.fill, stroke: toolStyle.stroke, strokeWidth: toolStyle.strokeWidth, radius: 0, dashed: toolStyle.dashed, points: polygonPoints(toolStyle.polygon) });
    else if (tool === "line" || tool === "arrow") setDraft({ ...baseObj, type: tool, stroke: toolStyle.stroke, strokeWidth: toolStyle.strokeWidth, flip: false });
    else if (tool === "highlight") setDraft({ ...baseObj, type: "highlight", color: toolStyle.highlight });
    else if (tool === "redact") setDraft({ ...baseObj, type: "redact" });
  }
  const inkPts = useRef<[number, number][]>([]);
  function onCreateMove(e: React.PointerEvent) {
    if (!start.current || !draft) return;
    const p = toPt(e);
    const s0 = start.current;
    if (draft.type === "ink") {
      inkPts.current.push([p.x, p.y]);
      const all: [number, number][] = [[s0.x, s0.y], ...inkPts.current];
      const xs = all.map((q) => q[0]);
      const ys = all.map((q) => q[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      const bw = Math.max(1, Math.max(...xs) - x), bh = Math.max(1, Math.max(...ys) - y);
      setDraft({ ...draft, x, y, w: bw, h: bh, points: all.map(([px, py]) => [(px - x) / bw, (py - y) / bh]) });
      return;
    }
    const x = Math.min(s0.x, p.x), y = Math.min(s0.y, p.y);
    const flip = (draft.type === "line" || draft.type === "arrow") && (p.x - s0.x) * (p.y - s0.y) < 0;
    setDraft({ ...draft, x, y, w: Math.abs(p.x - s0.x), h: Math.abs(p.y - s0.y), ...(draft.type === "line" || draft.type === "arrow" ? { flip } : {}) } as StudioObject);
  }
  function onCreateUp() {
    const d = draft;
    start.current = null;
    inkPts.current = [];
    setDraft(null);
    if (!d) return;
    const isLine = d.type === "line" || d.type === "arrow" || d.type === "ink";
    if (Math.max(d.w, d.h) < MIN && !isLine) return;
    if (isLine && Math.max(d.w, d.h) < 3) return;
    addObjects([{ ...d, w: Math.max(d.w, 1), h: Math.max(d.h, 1) } as StudioObject]);
    if (d.type !== "ink" && d.type !== "highlight" && d.type !== "redact") onToolDone();
  }

  // Moving, resizing and rotating selected objects.
  const drag = useRef<{ kind: "move" | "resize" | "rotate"; handle?: string; x0: number; y0: number; orig: Map<string, StudioObject> } | null>(null);
  function onObjectDown(e: React.PointerEvent, o: StudioObject, kind: "move" | "resize" | "rotate" = "move", handle?: string) {
    if (tool === "eraser") {
      if (o.type === "ink") deleteObjects([o.id]);
      return;
    }
    if (tool !== "select" || e.button !== 0) return;
    if (o.type === "text" && kind === "move" && !e.altKey) {
      // Let the browser place/select text; clicking a sentence is not an object drag.
      e.stopPropagation();
      if (getState().selection.length) select([]);
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    const st = getState();
    let ids = st.selection;
    if (kind === "move") {
      const groupIds = o.group ? st.objects.filter((x) => x.group === o.group).map((x) => x.id) : [o.id];
      if (e.shiftKey) ids = ids.includes(o.id) ? ids.filter((i) => !groupIds.includes(i)) : [...ids, ...groupIds];
      else if (!ids.includes(o.id)) ids = groupIds;
      select(ids);
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = toPt(e);
    beginTransaction();
    drag.current = { kind, handle, x0: p.x, y0: p.y, orig: new Map(getState().objects.filter((x) => ids.includes(x.id) || x.id === o.id).map((x) => [x.id, x])) };
  }
  function onObjectMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const p = toPt(e);
    let dx = p.x - d.x0, dy = p.y - d.y0;
    if (d.kind === "move") {
      const first = [...d.orig.values()][0];
      const g: { x?: number; y?: number } = {};
      if (first && !e.altKey) {
        const cx = first.x + dx + first.w / 2, cy = first.y + dy + first.h / 2;
        if (Math.abs(cx - w / 2) < SNAP / zoom * 2) { dx = w / 2 - first.w / 2 - first.x; g.x = w / 2; }
        if (Math.abs(cy - h / 2) < SNAP / zoom * 2) { dy = h / 2 - first.h / 2 - first.y; g.y = h / 2; }
      }
      setGuides(g);
      updateObjects([...d.orig.keys()], (o) => ({ x: d.orig.get(o.id)!.x + dx, y: d.orig.get(o.id)!.y + dy }), false);
    } else if (d.kind === "resize") {
      const [id, o] = [...d.orig.entries()][0];
      let { x, y, w: ow, h: oh } = o;
      const hd = d.handle!;
      if (hd.includes("e")) ow = Math.max(MIN, o.w + dx);
      if (hd.includes("s")) oh = Math.max(MIN, o.h + dy);
      if (hd.includes("w")) { ow = Math.max(MIN, o.w - dx); x = o.x + o.w - ow; }
      if (hd.includes("n")) { oh = Math.max(MIN, o.h - dy); y = o.y + o.h - oh; }
      if ((o.type === "image" && o.keepRatio) || e.shiftKey) {
        const r = o.h / o.w;
        if (hd.length === 2 || hd === "e" || hd === "w") { oh = ow * r; if (hd.includes("n")) y = o.y + o.h - oh; }
        else { ow = oh / r; if (hd.includes("w")) x = o.x + o.w - ow; }
      }
      updateObjects([id], () => ({ x, y, w: ow, h: oh }), false);
    } else {
      const [id, o] = [...d.orig.entries()][0];
      const ang = (Math.atan2(p.y - (o.y + o.h / 2), p.x - (o.x + o.w / 2)) * 180) / Math.PI + 90;
      const snapped = e.shiftKey ? Math.round(ang / 15) * 15 : Math.round(ang);
      updateObjects([id], () => ({ rotation: ((snapped % 360) + 360) % 360 }), false);
    }
  }
  function onObjectUp() {
    if (!drag.current) return;
    drag.current = null;
    setGuides({});
    endTransaction();
  }

  const creating = tool !== "select" && tool !== "hand" && tool !== "eraser";
  const formatTarget = !locked && tool === "select" && selection.length === 1 ? (mine.find((o) => o.id === selection[0] && o.type === "text") as TextObject | undefined) : undefined;
  // Shapes, drawings, marks and pictures get their own bar when the whole selection is on this page.
  const picked = !locked && tool === "select" && !formatTarget && !editing ? mine.filter((o) => selection.includes(o.id)) : [];
  const objectBar = picked.length > 0 && picked.length === selection.length && picked.some((o) => o.type !== "text");

  return (
    <div
      ref={rootRef}
      className={styles.page}
      data-page-root
      data-page-id={page.id}
      data-index={index}
      style={{ width: w * zoom, height: h * zoom }}
      role="group"
      aria-label={`Page ${index + 1}`}
      onDoubleClick={(e) => {
        if (!locked && tool === "select" && e.target instanceof Element && e.target.closest(".textLayer")) onEditSource();
      }}
    >
      <button
        type="button"
        className={styles.pageEdit}
        aria-label={page.docId ? `Edit PDF page ${index + 1}` : `Page ${index + 1} is editable`}
        title={page.docId ? "Make this page editable" : "This page is editable"}
        aria-pressed={!page.docId}
        disabled={locked || !page.docId}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); onEditSource(true); }}
      ><Pencil size={14} aria-hidden="true" /></button>
      {page.backgroundAssetId && <PageBackground page={page} zoom={zoom} visible={visible} />}
      {page.docId !== null && <canvas ref={canvasRef} className={styles.pageCanvas} aria-hidden="true" />}
      {page.docId !== null && <div ref={textRef} className={`textLayer ${styles.textLayer}`} />}
      <div
        className={styles.overlay}
        data-creating={creating || undefined}
        data-writable={writable || undefined}
        onPointerDown={onCreateDown}
        onPointerMove={onCreateMove}
        onPointerUp={onCreateUp}
      >
        {mine.map((o) => (
          <ObjectView
            key={o.id}
            o={o}
            zoom={zoom}
            selected={selection.includes(o.id)}
            single={selection.length === 1}
            editing={editing === o.id}
            interactive={!locked && (tool === "select" || (tool === "eraser" && o.type === "ink"))}
            onDown={onObjectDown}
            onMove={onObjectMove}
            onUp={onObjectUp}
            onEdit={() => !locked && o.type === "text" && setEditing(o.id)}
            onEndEdit={() => setEditing(null)}
            onMenu={(e) => {
              e.preventDefault();
              if (!getState().selection.includes(o.id)) select([o.id]);
              onMenu({ x: e.clientX, y: e.clientY, id: o.id });
            }}
          />
        ))}
        {composer && writable && (
          <Composer
            key={composer.key}
            page={page}
            x={composer.x}
            y={composer.y}
            zoom={zoom}
            onClose={() => setComposer(null)}
            onNext={(y) => setComposer({ x: composer.x, y, key: Date.now() })}
          />
        )}
        {formatTarget && <FormatBar o={formatTarget} zoom={zoom} editing={editing === formatTarget.id} page={{ w: w * zoom, h: h * zoom }} />}
        {objectBar && <ObjectBar objects={picked} zoom={zoom} page={{ w: w * zoom, h: h * zoom }} onDuplicate={() => duplicateObjects(selection)} />}
        {draft && <ObjectView o={draft} zoom={zoom} selected={false} single={false} editing={false} interactive={false} />}
        {guides.x !== undefined && <span className={styles.guideV} style={{ left: guides.x * zoom }} />}
        {guides.y !== undefined && <span className={styles.guideH} style={{ top: guides.y * zoom }} />}
      </div>
    </div>
  );
});

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** Text-free artwork remains behind the now editable text, including after rotation. */
function PageBackground({ page, zoom, visible }: { page: StudioPage; zoom: number; visible: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { w, h } = visualSize(page);
  useEffect(() => {
    if (!visible || !page.backgroundAssetId) return;
    const url = assets.get(page.backgroundAssetId)?.url;
    const canvas = ref.current;
    if (!url || !canvas) return;
    delete canvas.dataset.ready;
    let live = true;
    const image = new Image();
    image.onload = () => {
      if (!live) return;
      const scale = zoom * Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d")!;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(page.rotation * Math.PI / 180);
      ctx.drawImage(image, -page.width * scale / 2, -page.height * scale / 2, page.width * scale, page.height * scale);
      canvas.dataset.ready = "true";
    };
    image.src = url;
    return () => { live = false; image.onload = null; image.src = ""; };
  }, [visible, page.backgroundAssetId, page.rotation, page.width, page.height, zoom, w, h]);
  return <canvas ref={ref} className={styles.pageCanvas} data-page-background aria-hidden="true" />;
}

function ObjectView({
  o,
  zoom,
  selected,
  single,
  editing,
  interactive,
  onDown,
  onMove,
  onUp,
  onEdit,
  onEndEdit,
  onMenu,
}: {
  o: StudioObject;
  zoom: number;
  selected: boolean;
  single: boolean;
  editing: boolean;
  interactive: boolean;
  onDown?: (e: React.PointerEvent, o: StudioObject, kind?: "move" | "resize" | "rotate", handle?: string) => void;
  onMove?: (e: React.PointerEvent) => void;
  onUp?: () => void;
  onEdit?: () => void;
  onEndEdit?: () => void;
  onMenu?: (e: React.MouseEvent) => void;
}) {
  const style: React.CSSProperties = {
    left: o.x * zoom,
    top: o.y * zoom,
    width: o.w * zoom,
    height: o.h * zoom,
    transform: o.rotation ? `rotate(${o.rotation}deg)` : undefined,
    opacity: o.opacity,
  };
  const label = describe(o);
  return (
    <div
      className={styles.obj}
      data-type={o.type}
      data-object-id={o.id}
      data-selected={selected || undefined}
      data-interactive={interactive || undefined}
      style={style}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? -1 : undefined}
      aria-label={interactive ? label : undefined}
      aria-pressed={interactive ? selected : undefined}
      onPointerDown={(e) => onDown?.(e, o)}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onDoubleClick={onEdit}
      onContextMenu={onMenu}
    >
      <ObjectBody o={o} zoom={zoom} editing={editing} onEndEdit={onEndEdit} />
      {selected && single && interactive && !editing && (
        <>
          {HANDLES.map((hd) => (
            <span key={hd} className={styles.handle} data-h={hd} onPointerDown={(e) => onDown?.(e, o, "resize", hd)} onPointerMove={onMove} onPointerUp={onUp} />
          ))}
          {o.type !== "note" && <span className={styles.rotate} onPointerDown={(e) => onDown?.(e, o, "rotate")} onPointerMove={onMove} onPointerUp={onUp} aria-hidden="true" />}
        </>
      )}
    </div>
  );
}

/** Pictures of objects at 1:1, for page thumbnails and template previews: no ids, roles or handles. */
export const StaticObjects = memo(function StaticObjects({ objects }: { objects: StudioObject[] }) {
  return objects.map((o) => (
    <div key={o.id} className={styles.obj} style={{ left: o.x, top: o.y, width: o.w, height: o.h, transform: o.rotation ? `rotate(${o.rotation}deg)` : undefined, opacity: o.opacity }}>
      <ObjectBody o={o} zoom={1} editing={false} />
    </div>
  ));
});

export function describe(o: StudioObject): string {
  switch (o.type) {
    case "text":
      return `Text: ${o.text.slice(0, 40)}`;
    case "image":
      return "Image";
    case "video":
      return `Video: ${o.fileName}`;
    case "polygon":
      return "Shape";
    case "note":
      return `Sticky note${o.text ? `: ${o.text.slice(0, 40)}` : ""}`;
    case "redact":
      return "Area marked for redaction";
    default:
      return o.type.charAt(0).toUpperCase() + o.type.slice(1);
  }
}


/** Strokes may spill past a flat or narrow box; a pixel of size keeps the SVG drawn. */
const LOOSE: React.CSSProperties = { overflow: "visible", minWidth: 1, minHeight: 1 };

function ObjectBody({ o, zoom, editing, onEndEdit }: { o: StudioObject; zoom: number; editing: boolean; onEndEdit?: () => void }) {
  switch (o.type) {
    case "text": {
      const css: React.CSSProperties = {
        fontFamily: FONTS[o.font].css,
        fontSize: o.size * zoom,
        fontWeight: o.bold ? 700 : 400,
        fontStyle: o.italic ? "italic" : "normal",
        textDecoration: o.underline ? "underline" : undefined,
        color: o.color,
        textAlign: o.align,
        lineHeight: o.lineHeight,
        letterSpacing: (o.letterSpacing ?? 0) * zoom,
        background: o.background ?? undefined,
        padding: 2 * zoom,
      };
      if (editing) return <TextEditor o={o} css={css} onDone={onEndEdit!} />;
      const appearance = originalTextAppearance(o);
      const url = appearance && assets.get(appearance)?.url;
      if (url) return <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" draggable={false} className={styles.img} />
        <svg className={styles.sourceText} viewBox={`0 0 ${o.w} ${o.h}`} preserveAspectRatio="none">
          <text x={2} y={o.appearance?.baseline ?? 2 + o.size * 0.8} textLength={o.appearance?.width ?? Math.max(1, o.w - 8)} lengthAdjust="spacingAndGlyphs" style={{ fontFamily: FONTS[o.font].css, fontSize: o.size, fontWeight: o.bold ? 700 : 400, fontStyle: o.italic ? "italic" : "normal" }}>{o.text}</text>
        </svg>
      </>;
      return (
        <div className={styles.text} style={css}>
          {o.text}
        </div>
      );
    }
    case "image": {
      const url = assets.get(o.assetId)?.url;
      // eslint-disable-next-line @next/next/no-img-element
      return url ? <img src={url} alt="" draggable={false} className={styles.img} /> : null;
    }
    case "video": {
      const url = assets.get(o.assetId)?.url;
      return (
        <span className={styles.video}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url && <img src={url} alt="" draggable={false} className={styles.img} />}
          <span className={styles.play} aria-hidden="true">▶</span>
          <span className={styles.videoTag}>Video · attached</span>
        </span>
      );
    }
    case "polygon":
      return (
        <svg className={styles.svg} viewBox={`0 0 ${Math.max(o.w, 1)} ${Math.max(o.h, 1)}`} preserveAspectRatio="none" aria-hidden="true">
          <polygon points={(o.points ?? []).map(([x, y]) => `${x * o.w},${y * o.h}`).join(" ")} fill={o.fill ?? "none"} stroke={o.stroke ?? "none"} strokeWidth={o.strokeWidth} strokeDasharray={o.dashed ? `${o.strokeWidth * 3} ${o.strokeWidth * 2}` : undefined} strokeLinejoin="round" />
        </svg>
      );
    case "rect":
    case "ellipse":
      return (
        <svg className={styles.svg} viewBox={`0 0 ${o.w} ${o.h}`} preserveAspectRatio="none" aria-hidden="true">
          {o.type === "rect" ? (
            <rect x={o.strokeWidth / 2} y={o.strokeWidth / 2} width={Math.max(0, o.w - o.strokeWidth)} height={Math.max(0, o.h - o.strokeWidth)} rx={o.radius} fill={o.fill ?? "none"} stroke={o.stroke ?? "none"} strokeWidth={o.strokeWidth} strokeDasharray={o.dashed ? `${o.strokeWidth * 3} ${o.strokeWidth * 2}` : undefined} />
          ) : (
            <ellipse cx={o.w / 2} cy={o.h / 2} rx={Math.max(0, o.w / 2 - o.strokeWidth / 2)} ry={Math.max(0, o.h / 2 - o.strokeWidth / 2)} fill={o.fill ?? "none"} stroke={o.stroke ?? "none"} strokeWidth={o.strokeWidth} strokeDasharray={o.dashed ? `${o.strokeWidth * 3} ${o.strokeWidth * 2}` : undefined} />
          )}
        </svg>
      );
    // Lines and drawings are drawn in screen pixels, not through a viewBox: a flat
    // box (a ruled line is 0.1 pt tall) would otherwise shrink them to a speck.
    case "line":
    case "arrow": {
      const [x1, y1, x2, y2] = (o.flip ? [0, o.h, o.w, 0] : [0, 0, o.w, o.h]).map((v) => v * zoom);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const len = Math.max(8, o.strokeWidth * 4) * zoom;
      const head = [Math.PI * 0.85, -Math.PI * 0.85].map((d) => `${x2 + Math.cos(ang + d) * len},${y2 + Math.sin(ang + d) * len}`);
      return (
        <svg className={styles.svg} style={LOOSE} aria-hidden="true">
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={o.stroke} strokeWidth={o.strokeWidth * zoom} strokeLinecap="round" />
          {o.type === "arrow" && <polyline points={`${head[0]} ${x2},${y2} ${head[1]}`} fill="none" stroke={o.stroke} strokeWidth={o.strokeWidth * zoom} strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      );
    }
    case "ink":
      return (
        <svg className={styles.svg} style={LOOSE} aria-hidden="true">
          <polyline points={o.points.map(([x, y]) => `${x * o.w * zoom},${y * o.h * zoom}`).join(" ")} fill="none" stroke={o.stroke} strokeWidth={o.strokeWidth * zoom} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "highlight":
      return <span className={styles.hl} style={{ background: o.color }} />;
    case "underline":
    case "strike":
      return <span className={styles.markLine} data-kind={o.type} style={{ background: o.color, height: Math.max(1, o.h * 0.08 * zoom) }} />;
    case "note":
      return (
        <span className={styles.note} style={{ background: o.color }} aria-hidden="true">
          ✎
        </span>
      );
    case "redact":
      return <span className={styles.redact} />;
  }
}

function TextEditor({ o, css, onDone }: { o: TextObject; css: React.CSSProperties; onDone: () => void }) {
  const [value, setValue] = useState(o.text === "Type here" ? "" : o.text);
  // Every keystroke is saved to the page at once, so nothing is lost however editing ends
  // (clicking elsewhere, switching tools, closing the tab). Finishing makes it one undo step.
  const [start] = useState(o.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    // Caret at the end: selecting everything meant the first key replaced the whole box.
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  const finished = useRef(false);
  const save = () => {
    if (finished.current) return;
    finished.current = true;
    if (!value.trim()) {
      // Clearing a converted line must remove it, not silently restore the PDF's words.
      updateObjects([o.id], () => ({ text: start }), false);
      deleteObjects([o.id]);
      return;
    }
    const text = value.replace(/\s+$/, "");
    if (text !== start) {
      updateObjects([o.id], () => ({ text: start }), false);
      updateObjects([o.id], () => ({ text }));
    } else if (o.text !== start) updateObjects([o.id], () => ({ text: start }), false);
  };
  const finish = () => {
    save();
    onDone();
  };
  // Clicking elsewhere can close the editor without a blur: still finish (one undo step).
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  });
  useEffect(() => {
    // Reset for React's development double mount, which runs this cleanup once early.
    finished.current = false;
    return () => latestSave.current();
  }, []);
  return (
    <SpellField
      ref={ref}
      className={styles.textEdit}
      css={css}
      value={value}
      aria-label="Edit text"
      onChange={(v) => {
        setValue(v);
        if (v.trim()) updateObjects([o.id], () => ({ text: v }), false);
        // Grow the box to fit after the field has resized.
        requestAnimationFrame(() => {
          const el = ref.current;
          const k = Number(css.fontSize) / o.size;
          if (el && el.scrollHeight / k > o.h) updateObjects([o.id], () => ({ h: el.scrollHeight / k }), false);
        });
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={finish}
      onKeyDown={(e) => {
        e.stopPropagation();
        // Enter saves (Shift+Enter adds a line), except while an input method is composing a word.
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
          e.preventDefault();
          finish();
        }
      }}
    />
  );
}
