"use client";

import { ArrowDown, ArrowUp, Copy, FilePlus2, MessageSquareText, RotateCcw, RotateCw, Search, Trash2 } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import {
  addObjects, assets, deletePages, duplicatePages, getState, insertPages, movePage, reorderObjects, rotatePages, select, selectPages, updateObjects, useStudio,
} from "@/lib/studio/store";
import { blankPage, getDoc } from "@/lib/studio/docs";
import { visualSize, type StudioObject, type StudioPage, type TextObject } from "@/lib/studio/types";
import { describe, newText } from "./Canvas";
import { TEXT_PRESETS } from "./Create";
import { PagePreview } from "./PagePreview";
import { readDocument } from "@/lib/studio/read";
import dynamic from "next/dynamic";
// The chat (and its analysis code) loads the first time the Chat tab is opened.
const DocChat = dynamic(() => import("./DocChat").then((m) => m.DocChat), { ssr: false });
import { FontPicker } from "./Pickers";
import styles from "./studio.module.css";

/* ================================================================ Left */

const thumbCache = new Map<string, string>();
const NONE: StudioObject[] = [];

const sameItems = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** A page thumbnail: the original PDF page with everything added on top of it. */
const Thumb = memo(function Thumb({ page, index, objects }: { page: StudioPage; index: number; objects: StudioObject[] }) {
  const ref = useRef<HTMLSpanElement>(null);
  const key = `${page.docId}:${page.srcIndex}:${page.rotation}`;
  const [url, setUrl] = useState<string | null>(() => thumbCache.get(key) ?? null);
  useEffect(() => {
    if (page.docId === null || thumbCache.has(key)) return;
    const el = ref.current;
    if (!el) return;
    let live = true;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const doc = getDoc(page.docId!);
      if (!doc) return;
      const { thumbnailUrl } = await import("@/lib/pdfjs");
      const u = await thumbnailUrl(await doc.getPage(page.srcIndex + 1), 96, page.rotation).catch(() => null);
      if (u) thumbCache.set(key, u);
      if (live && u) setUrl(u);
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [key, page.docId, page.srcIndex, page.rotation]);
  const { w, h } = visualSize(page);
  const image = page.docId === null ? (page.backgroundAssetId ? assets.get(page.backgroundAssetId)?.url : null) : url;
  return (
    <span ref={ref} className={styles.thumbFrame}>
      <PagePreview width={w} height={h} objects={objects} image={image} imageRotation={page.docId === null ? page.rotation : 0} className={styles.thumbImg}>
        {!image && !objects.length && <span className={styles.thumbBlank}>{page.docId === null ? "Blank" : ""}</span>}
        <span className={styles.thumbNum}>{index + 1}</span>
      </PagePreview>
    </span>
  );
}, (a, b) => a.page === b.page && a.index === b.index && sameItems(a.objects, b.objects));

export type LeftTab = "pages" | "search" | "outline" | "comments";
const LEFT_TABS: [LeftTab, string][] = [["pages", "Pages"], ["search", "Search"], ["outline", "Outline"], ["comments", "Comments"]];

export function LeftPanel({ onGoTo, currentPage, tab, setTab }: { onGoTo: (i: number) => void; currentPage: number; tab: LeftTab; setTab: (t: LeftTab) => void }) {
  return (
    <div className={styles.side}>
      <div className={styles.sideTabs} role="tablist" aria-label="Navigator">
        {LEFT_TABS.map(([t, label]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={styles.sideTab} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "pages" && <PagesList onGoTo={onGoTo} currentPage={currentPage} />}
      {tab === "search" && <SearchPanel onGoTo={onGoTo} />}
      {tab === "outline" && <OutlinePanel onGoTo={onGoTo} />}
      {tab === "comments" && <CommentsPanel onGoTo={onGoTo} />}
    </div>
  );
}

const MARK_NAMES: Partial<Record<StudioObject["type"], string>> = { note: "Comment", highlight: "Highlight", underline: "Underline", strike: "Strikethrough" };

/** Every sticky note and text mark, in page order; click one to jump to it. */
function CommentsPanel({ onGoTo }: { onGoTo: (i: number) => void }) {
  const pages = useStudio((s) => s.pages);
  const objects = useStudio((s) => s.objects);
  const items: { o: StudioObject & { color: string }; page: number; ids: string[] }[] = [];
  const groups = new Set<string>();
  pages.forEach((p, i) => {
    for (const o of objects) {
      if (o.pageId !== p.id || !MARK_NAMES[o.type]) continue;
      if (o.group) {
        if (groups.has(o.group)) continue;
        groups.add(o.group);
      }
      const ids = o.group ? objects.filter((x) => x.group === o.group).map((x) => x.id) : [o.id];
      items.push({ o: o as StudioObject & { color: string }, page: i, ids });
    }
  });
  if (!items.length) {
    return (
      <div className={styles.sidePad}>
        <p className={styles.emptyIcon} aria-hidden="true"><MessageSquareText size={22} /></p>
        <p className="field-hint">No comments or marks yet. Add a sticky note with N, or select text on a page to highlight, underline or strike it through.</p>
      </div>
    );
  }
  return (
    <ul className={styles.comments}>
      {items.map(({ o, page, ids }) => (
        <li key={o.id}>
          <button type="button" onClick={() => { onGoTo(page); select(ids); }}>
            <span className={styles.commentDot} style={{ background: o.color }} aria-hidden="true" />
            <span>
              <strong>{MARK_NAMES[o.type]}</strong> <span className={styles.commentPage}>Page {page + 1}</span>
              {o.type === "note" && <span className={styles.commentText}>{(o as StudioObject & { text: string }).text || "Empty comment"}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function PagesList({ onGoTo, currentPage }: { onGoTo: (i: number) => void; currentPage: number }) {
  const pages = useStudio((s) => s.pages);
  const objects = useStudio((s) => s.objects);
  const selected = useStudio((s) => s.selectedPages);
  const [dragId, setDragId] = useState<string | null>(null);
  const onPage = new Map<string, StudioObject[]>();
  for (const o of objects) {
    const list = onPage.get(o.pageId);
    if (list) list.push(o);
    else onPage.set(o.pageId, [o]);
  }
  const targets = selected.length ? selected : pages[currentPage] ? [pages[currentPage].id] : [];
  return (
    <>
      <div className={styles.sideTools} role="toolbar" aria-label="Page actions">
        <IconBtn label="Rotate left" onClick={() => rotatePages(targets, -90)} disabled={!targets.length}>
          <RotateCcw size={16} />
        </IconBtn>
        <IconBtn label="Rotate right" onClick={() => rotatePages(targets, 90)} disabled={!targets.length}>
          <RotateCw size={16} />
        </IconBtn>
        <IconBtn label="Duplicate pages" onClick={() => duplicatePages(targets)} disabled={!targets.length}>
          <Copy size={16} />
        </IconBtn>
        <IconBtn label="Delete pages" onClick={() => deletePages(targets)} disabled={!targets.length || targets.length >= pages.length}>
          <Trash2 size={16} />
        </IconBtn>
        <IconBtn
          label="Add blank page after current"
          onClick={() => {
            const cur = pages[currentPage];
            const { w, h } = cur ? visualSize(cur) : { w: 595.28, h: 841.89 };
            insertPages(currentPage + 1, [blankPage(w, h)]);
          }}
        >
          <FilePlus2 size={16} />
        </IconBtn>
      </div>
      <p className={styles.sideHint}>{selected.length ? `${selected.length} selected` : `${pages.length} page${pages.length === 1 ? "" : "s"} · drag to reorder`}</p>
      <ol className={styles.thumbs}>
        {pages.map((p, i) => (
          <li
            key={p.id}
            className={styles.thumb}
            data-current={i === currentPage || undefined}
            data-selected={selected.includes(p.id) || undefined}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/x-playpdf-studio-page", p.id);
              setDragId(p.id);
            }}
            onDragOver={(e) => dragId && e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (dragId) movePage(dragId, i);
              setDragId(null);
            }}
            onDragEnd={() => setDragId(null)}
          >
            <button type="button" className={styles.thumbBtn} onClick={() => onGoTo(i)} aria-label={`Go to page ${i + 1}`} aria-current={i === currentPage ? "page" : undefined}>
              <Thumb page={p} index={i} objects={onPage.get(p.id) ?? NONE} />
            </button>
            <input
              type="checkbox"
              className={styles.thumbCheck}
              checked={selected.includes(p.id)}
              onChange={(e) => selectPages(e.target.checked ? [...selected, p.id] : selected.filter((x) => x !== p.id))}
              aria-label={`Select page ${i + 1}`}
            />
            <span className={styles.thumbMove}>
              <IconBtn label={`Move page ${i + 1} up`} onClick={() => movePage(p.id, i - 1)} disabled={i === 0} small>
                <ArrowUp size={14} />
              </IconBtn>
              <IconBtn label={`Move page ${i + 1} down`} onClick={() => movePage(p.id, i + 1)} disabled={i === pages.length - 1} small>
                <ArrowDown size={14} />
              </IconBtn>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

function SearchPanel({ onGoTo }: { onGoTo: (i: number) => void }) {
  const [q, setQ] = useState("");
  const [replace, setReplace] = useState("");
  const [results, setResults] = useState<{ page: number; snippet: string; kind: "pdf" | "box"; id?: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    const query = q.trim().toLowerCase();
    if (!query) return;
    setBusy(true);
    const { pageLines } = await import("@/lib/text-extract");
    const out: { page: number; snippet: string; kind: "pdf" | "box"; id?: string }[] = [];
    const st = getState();
    for (let i = 0; i < st.pages.length; i++) {
      const p = st.pages[i];
      if (p.docId) {
        const doc = getDoc(p.docId);
        if (doc) {
          const text = (await pageLines(await doc.getPage(p.srcIndex + 1))).map((l) => l.text).join(" ");
          let at = text.toLowerCase().indexOf(query);
          while (at >= 0 && out.length < 200) {
            out.push({ page: i, kind: "pdf", snippet: `…${text.slice(Math.max(0, at - 30), at + query.length + 30)}…` });
            at = text.toLowerCase().indexOf(query, at + query.length);
          }
        }
      }
      for (const o of st.objects) if (o.pageId === p.id && o.type === "text" && o.text.toLowerCase().includes(query)) out.push({ page: i, kind: "box", id: o.id, snippet: o.text.slice(0, 80) });
    }
    setResults(out);
    setBusy(false);
  }
  const boxes = results?.filter((r) => r.kind === "box") ?? [];
  return (
    <div className={styles.sidePad}>
      <form
        className={styles.searchRow}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label htmlFor="studio-find" className="visually-hidden">
          Find in document
        </label>
        <input id="studio-find" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find text" autoComplete="off" />
        <button type="submit" className="btn btn-secondary btn-sm" aria-label="Find">
          <Search size={16} aria-hidden="true" />
        </button>
      </form>
      {results && (
        <p className="field-hint" role="status">
          {busy ? "Searching…" : `${results.length} result${results.length === 1 ? "" : "s"}`}
        </p>
      )}
      {boxes.length > 0 && (
        <div className={styles.replaceBox}>
          <label htmlFor="studio-replace" className="field-label">
            Replace in editable text boxes
          </label>
          <input id="studio-replace" className="input" value={replace} onChange={(e) => setReplace(e.target.value)} />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const re = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
              updateObjects(boxes.map((b) => b.id!), (o) => ({ text: (o as TextObject).text.replace(re, replace) }));
              void run();
            }}
          >
            Replace all ({boxes.length})
          </button>
          <p className="field-hint">For unconverted PDF text, use Edit PDF text in the Edit tab first.</p>
        </div>
      )}
      <ul className={styles.results}>
        {results?.map((r, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => {
                onGoTo(r.page);
                if (r.id) select([r.id]);
              }}
            >
              <span className={styles.resultPage}>Page {r.page + 1}{r.kind === "box" ? " · text box" : ""}</span>
              {r.snippet}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OutlinePanel({ onGoTo }: { onGoTo: (i: number) => void }) {
  const sources = useStudio((s) => s.sources);
  const [items, setItems] = useState<{ title: string; level: number; dest: unknown; docId: string }[] | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const out: { title: string; level: number; dest: unknown; docId: string }[] = [];
      for (const s of sources) {
        const doc = getDoc(s.id);
        const outline = (await doc?.getOutline()) ?? [];
        const walk = (nodes: { title: string; dest: unknown; items: unknown[] }[], level: number) => {
          for (const n of nodes) {
            out.push({ title: n.title, level, dest: n.dest, docId: s.id });
            walk(n.items as typeof nodes, level + 1);
          }
        };
        walk(outline as never, 0);
      }
      if (live) setItems(out);
    })().catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [sources]);
  async function go(item: { dest: unknown; docId: string }) {
    const doc = getDoc(item.docId);
    if (!doc) return;
    const dest = typeof item.dest === "string" ? await doc.getDestination(item.dest) : (item.dest as unknown[]);
    if (!Array.isArray(dest)) return;
    const idx = await doc.getPageIndex(dest[0] as never).catch(() => -1);
    const studioIndex = getState().pages.findIndex((p) => p.docId === item.docId && p.srcIndex === idx);
    if (studioIndex >= 0) onGoTo(studioIndex);
  }
  if (!items) return <p className={styles.sidePad}>Reading outline…</p>;
  if (!items.length) return <p className={`${styles.sidePad} field-hint`}>This document has no outline (bookmarks).</p>;
  return (
    <ul className={styles.outline}>
      {items.map((it, i) => (
        <li key={i} style={{ paddingLeft: 8 + it.level * 14 }}>
          <button type="button" onClick={() => void go(it)}>
            {it.title}
          </button>
        </li>
      ))}
    </ul>
  );
}

function IconBtn({ label, onClick, disabled, children, small }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; small?: boolean }) {
  return (
    <button type="button" className={`icon-btn ${small ? styles.tiny : "icon-btn-sm"}`} onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

/* ================================================================ Right */

export interface QuickAction {
  label: string;
  icon: React.ReactNode;
  run: () => void;
}

export type RightTab = "props" | "layers" | "doc" | "chat" | "ai";

export function RightPanel({ tab, setTab, currentPage, aiText, quick, onGoTo, chatWide, onChatWide }: {
  tab: RightTab;
  setTab: (t: RightTab) => void;
  currentPage: number;
  aiText: string;
  quick: QuickAction[];
  onGoTo: (i: number) => void;
  chatWide: boolean;
  onChatWide: (wide: boolean) => void;
}) {
  // Once opened, the chat stays mounted (hidden) so its model and conversation survive tab switches.
  const [chatSeen, setChatSeen] = useState(tab === "chat");
  if (tab === "chat" && !chatSeen) setChatSeen(true);
  return (
    <div className={styles.side}>
      <div className={styles.sideTabs} role="tablist" aria-label="Inspector">
        {(
          [
            ["props", "Properties"],
            ["layers", "Layers"],
            ["doc", "Document"],
            ["chat", "Chat"],
            ["ai", "AI"],
          ] as const
        ).map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={styles.sideTab} onClick={() => setTab(t)}>
            {l}
          </button>
        ))}
      </div>
      {tab === "props" && <PropsPanel quick={quick} />}
      {tab === "layers" && <LayersPanel currentPage={currentPage} />}
      {tab === "doc" && <DocPanel currentPage={currentPage} />}
      {chatSeen && <div className={styles.chatHost} hidden={tab !== "chat"}><DocChat onGoTo={onGoTo} wide={chatWide} onWide={onChatWide} /></div>}
      {tab === "ai" && <AiAssistant seed={aiText} currentPage={currentPage} />}
    </div>
  );
}

function Row({ label, children, id }: { label: string; children: React.ReactNode; id?: string }) {
  return (
    <div className={styles.propRow}>
      <label htmlFor={id} className={styles.propLabel}>
        {label}
      </label>
      {children}
    </div>
  );
}

function NumberInput({ id, value, onChange, step = 1, min }: { id: string; value: number; onChange: (n: number) => void; step?: number; min?: number }) {
  return <input id={id} type="number" className={`input ${styles.num}`} value={Math.round(value * 100) / 100} step={step} min={min} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && onChange(e.target.valueAsNumber)} />;
}

function PropsPanel({ quick }: { quick: QuickAction[] }) {
  const selection = useStudio((s) => s.selection);
  const objects = useStudio((s) => s.objects);
  const sel = objects.filter((o) => selection.includes(o.id));
  if (!sel.length) {
    return (
      <div className={styles.sidePad}>
        <p className={styles.quickTitle}>Start here</p>
        <p className="field-hint">Click anything on the page to edit it, or add something new:</p>
        <div className={styles.quickGrid}>
          {quick.map((q) => (
            <button key={q.label} type="button" className={styles.quickBtn} onClick={q.run}>
              <span aria-hidden="true">{q.icon}</span>
              {q.label}
            </button>
          ))}
        </div>
        <p className={styles.quickTip}>
          Press <kbd className={styles.kbd}>⌘K</kbd> to find any action, or <kbd className={styles.kbd}>?</kbd> for keyboard shortcuts.
        </p>
      </div>
    );
  }
  const o = sel[0];
  const set = (patch: Partial<StudioObject>) => updateObjects(selection, () => patch);
  return (
    <div className={styles.sidePad}>
      <p className={styles.propTitle}>{sel.length > 1 ? `${sel.length} objects` : describe(o)}</p>
      {sel.length === 1 && (
        <div className={styles.grid2}>
          <Row label="X" id="p-x"><NumberInput id="p-x" value={o.x} onChange={(x) => set({ x })} /></Row>
          <Row label="Y" id="p-y"><NumberInput id="p-y" value={o.y} onChange={(y) => set({ y })} /></Row>
          <Row label="Width" id="p-w"><NumberInput id="p-w" value={o.w} min={1} onChange={(w) => set(o.type === "image" && o.keepRatio ? { w, h: (w * o.h) / o.w } : { w })} /></Row>
          <Row label="Height" id="p-h"><NumberInput id="p-h" value={o.h} min={1} onChange={(h) => set(o.type === "image" && o.keepRatio ? { h, w: (h * o.w) / o.h } : { h })} /></Row>
          <Row label="Rotation °" id="p-r"><NumberInput id="p-r" value={o.rotation} onChange={(r) => set({ rotation: ((r % 360) + 360) % 360 })} /></Row>
          <Row label="Opacity %" id="p-o"><NumberInput id="p-o" value={o.opacity * 100} min={5} onChange={(v) => set({ opacity: Math.min(1, Math.max(0.05, v / 100)) })} /></Row>
        </div>
      )}
      {o.type === "text" && <TextProps o={o} set={set} />}
      {o.type === "image" && (
        <label className="check">
          <input type="checkbox" checked={o.keepRatio} onChange={(e) => set({ keepRatio: e.target.checked } as Partial<StudioObject>)} /> Keep aspect ratio
        </label>
      )}
      {o.type === "video" && <p className="field-hint">“{o.fileName}” is embedded in the exported PDF as an attachment. The page shows its poster frame; readers open the video from the attachments panel.</p>}
      {(o.type === "rect" || o.type === "ellipse" || o.type === "polygon") && (
        <div className={styles.grid2}>
          <ColorRow label="Fill" value={o.fill} onChange={(fill) => set({ fill } as Partial<StudioObject>)} allowNone />
          <ColorRow label="Border" value={o.stroke} onChange={(stroke) => set({ stroke } as Partial<StudioObject>)} allowNone />
          <Row label="Border width" id="p-sw"><NumberInput id="p-sw" value={o.strokeWidth} min={0} onChange={(strokeWidth) => set({ strokeWidth } as Partial<StudioObject>)} /></Row>
          {o.type === "rect" && <Row label="Corner radius" id="p-rad"><NumberInput id="p-rad" value={o.radius} min={0} onChange={(radius) => set({ radius } as Partial<StudioObject>)} /></Row>}
          <label className="check">
            <input type="checkbox" checked={!!o.dashed} onChange={(e) => set({ dashed: e.target.checked } as Partial<StudioObject>)} /> Dashed border
          </label>
        </div>
      )}
      {(o.type === "line" || o.type === "arrow" || o.type === "ink") && (
        <div className={styles.grid2}>
          <ColorRow label="Colour" value={o.stroke} onChange={(stroke) => set({ stroke: stroke ?? "#202c29" } as Partial<StudioObject>)} />
          <Row label="Thickness" id="p-lw"><NumberInput id="p-lw" value={o.strokeWidth} min={0.5} step={0.5} onChange={(strokeWidth) => set({ strokeWidth } as Partial<StudioObject>)} /></Row>
        </div>
      )}
      {(o.type === "highlight" || o.type === "underline" || o.type === "strike" || o.type === "note") && (
        <ColorRow label="Colour" value={o.color} onChange={(color) => set({ color: color ?? "#f4d35e" } as Partial<StudioObject>)} />
      )}
      {o.type === "note" && (
        <Row label="Comment" id="p-note">
          <textarea id="p-note" className="textarea" value={o.text} onChange={(e) => updateObjects([o.id], () => ({ text: e.target.value }) as Partial<StudioObject>, false)} onBlur={() => updateObjects([o.id], () => ({}))} />
        </Row>
      )}
      {o.type === "redact" && <p className="note note-warning">On export, this page is rebuilt as an image with this area blacked out, so the content underneath is permanently removed. Text on the page will no longer be selectable.</p>}
      <div className={styles.inlineBtns}>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => reorderObjects(selection, "front")}>Bring to front</button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => reorderObjects(selection, "back")}>Send to back</button>
      </div>
    </div>
  );
}


function TextProps({ o, set }: { o: TextObject; set: (p: Partial<StudioObject>) => void }) {
  return (
    <>
      <Row label="Style" id="p-preset">
        <select id="p-preset" className="select" value="" onChange={(e) => { const x = TEXT_PRESETS[Number(e.target.value)]; if (x) set(x.style as Partial<StudioObject>); }}>
          <option value="">Apply a style…</option>
          {TEXT_PRESETS.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}
        </select>
      </Row>
      <Row label="Text" id="p-text">
        <textarea id="p-text" className="textarea" value={o.text} rows={3} onChange={(e) => updateObjects([o.id], () => ({ text: e.target.value }) as Partial<StudioObject>, false)} onBlur={() => updateObjects([o.id], () => ({}))} />
      </Row>
      <div className={styles.grid2}>
        <Row label="Font" id="p-font">
          <FontPicker id="p-font" value={o.font} onChange={(font) => set({ font } as Partial<StudioObject>)} />
        </Row>
        <Row label="Size" id="p-size"><NumberInput id="p-size" value={o.size} min={4} onChange={(size) => set({ size } as Partial<StudioObject>)} /></Row>
        <ColorRow label="Colour" value={o.color} onChange={(color) => set({ color: color ?? "#202c29" } as Partial<StudioObject>)} />
        <ColorRow label="Background" value={o.background} onChange={(background) => set({ background } as Partial<StudioObject>)} allowNone />
        <Row label="Letter spacing" id="p-ls"><NumberInput id="p-ls" value={o.letterSpacing ?? 0} step={0.1} min={-2} onChange={(letterSpacing) => set({ letterSpacing } as Partial<StudioObject>)} /></Row>
        <Row label="Line spacing" id="p-lh"><NumberInput id="p-lh" value={o.lineHeight} step={0.05} min={0.8} onChange={(lineHeight) => set({ lineHeight } as Partial<StudioObject>)} /></Row>
        <Row label="Align" id="p-align">
          <select id="p-align" className="select" value={o.align} onChange={(e) => set({ align: e.target.value } as Partial<StudioObject>)}>
            <option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option><option value="justify">Justify</option>
          </select>
        </Row>
      </div>
      <div className={styles.inlineBtns} role="group" aria-label="Text style">
        <button type="button" className={styles.toggle} aria-pressed={o.bold} onClick={() => set({ bold: !o.bold } as Partial<StudioObject>)}><b>B</b><span className="visually-hidden">Bold</span></button>
        <button type="button" className={styles.toggle} aria-pressed={o.italic} onClick={() => set({ italic: !o.italic } as Partial<StudioObject>)}><i>I</i><span className="visually-hidden">Italic</span></button>
        <button type="button" className={styles.toggle} aria-pressed={o.underline} onClick={() => set({ underline: !o.underline } as Partial<StudioObject>)}><u>U</u><span className="visually-hidden">Underline</span></button>
      </div>
      <Row label="Link (optional)" id="p-link">
        <input id="p-link" className="input" value={o.link ?? ""} placeholder="https://" onChange={(e) => set({ link: e.target.value || undefined } as Partial<StudioObject>)} />
      </Row>
      <p className="field-hint">Exported with the standard PDF fonts (Latin characters).</p>
    </>
  );
}

function ColorRow({ label, value, onChange, allowNone }: { label: string; value: string | null; onChange: (v: string | null) => void; allowNone?: boolean }) {
  const id = `c-${label.replace(/\s/g, "")}`;
  return (
    <Row label={label} id={id}>
      <span className={styles.colorRow}>
        <input id={id} type="color" value={value ?? "#ffffff"} onChange={(e) => onChange(e.target.value)} />
        {allowNone && (
          <label className="check">
            <input type="checkbox" checked={value === null} onChange={(e) => onChange(e.target.checked ? null : "#ffffff")} /> None
          </label>
        )}
      </span>
    </Row>
  );
}

function LayersPanel({ currentPage }: { currentPage: number }) {
  const pages = useStudio((s) => s.pages);
  const objects = useStudio((s) => s.objects);
  const selection = useStudio((s) => s.selection);
  const page = pages[currentPage];
  const list = objects.filter((o) => o.pageId === page?.id).reverse();
  if (!list.length) return <p className={`${styles.sidePad} field-hint`}>Nothing added to page {currentPage + 1} yet.</p>;
  return (
    <ul className={styles.layers}>
      {list.map((o) => (
        <li key={o.id} data-selected={selection.includes(o.id) || undefined}>
          <button type="button" className={styles.layerName} onClick={() => select([o.id])} aria-pressed={selection.includes(o.id)}>
            {describe(o)}
          </button>
          <IconBtn label="Bring forward" onClick={() => reorderObjects([o.id], "forward")} small><ArrowUp size={14} /></IconBtn>
          <IconBtn label="Send backward" onClick={() => reorderObjects([o.id], "backward")} small><ArrowDown size={14} /></IconBtn>
        </li>
      ))}
    </ul>
  );
}

function DocPanel({ currentPage }: { currentPage: number }) {
  const name = useStudio((s) => s.name);
  const pages = useStudio((s) => s.pages);
  const objects = useStudio((s) => s.objects);
  const sources = useStudio((s) => s.sources);
  const p = pages[currentPage];
  const mm = (pt: number) => Math.round((pt / 72) * 25.4);
  const vs = p ? visualSize(p) : null;
  return (
    <dl className={`${styles.sidePad} ${styles.docFacts}`}>
      <div><dt>Name</dt><dd>{name}</dd></div>
      <div><dt>Pages</dt><dd>{pages.length}</dd></div>
      <div><dt>Added objects</dt><dd>{objects.length}</dd></div>
      <div><dt>Source files</dt><dd>{sources.length ? sources.map((s) => s.name).join(", ") : "None (new document)"}</dd></div>
      {vs && <div><dt>Page {currentPage + 1} size</dt><dd>{mm(vs.w)} × {mm(vs.h)} mm</dd></div>}
      <div><dt>Stored</dt><dd>In this tab&apos;s memory only</dd></div>
    </dl>
  );
}

/* ================================================================ AI */

const ACTIONS = [
  ["Summarise", "Summarise this text in a few short sentences."],
  ["Simplify", "Rewrite this text in plain, simple language."],
  ["Shorten", "Rewrite this text to be about half as long, keeping the meaning."],
  ["Expand", "Expand this text with a little more explanation, without adding new facts."],
  ["Fix grammar", "Correct spelling and grammar. Change nothing else."],
  ["Improve writing", "Improve the clarity and flow of this text without changing its meaning."],
] as const;

function AiAssistant({ seed, currentPage }: { seed: string; currentPage: number }) {
  const [text, setText] = useState(seed);
  const [lastSeed, setLastSeed] = useState(seed);
  const [enabled, setEnabled] = useState(false);
  if (seed !== lastSeed) {
    setLastSeed(seed);
    setText(seed);
  }
  const selection = useStudio((s) => s.selection);
  const objects = useStudio((s) => s.objects);
  const selectedText = objects.find((o) => selection.includes(o.id) && o.type === "text") as TextObject | undefined;
  return (
    <div className={styles.sidePad}>
      <label htmlFor="ai-text" className="field-label">
        Text to work with
      </label>
      <textarea id="ai-text" className="textarea" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Select text on a page and choose AI, or paste text here." />
      {selectedText && (
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setText(selectedText.text)}>
          Use the selected text box
        </button>
      )}
      <DocTools currentPage={currentPage} />
      {enabled ? (
        <AiRewrite text={text} target={selectedText} currentPage={currentPage} />
      ) : (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEnabled(true)}>
          Set up the local AI model
        </button>
      )}
    </div>
  );
}

function DocTools({ currentPage }: { currentPage: number }) {
  const [out, setOut] = useState<string | null>(null);
  async function readAll() {
    setOut("Reading the document…");
    return readDocument();
  }
  return (
    <details className={styles.docTools}>
      <summary>Document tools (no download)</summary>
      <div className={styles.inlineBtns}>
        <button type="button" className="btn btn-quiet btn-sm" onClick={async () => {
          const { extractiveSummary } = await import("@/lib/ai/rag");
          const k = extractiveSummary(await readAll(), 6);
          setOut(k.length ? k.map((s) => `• ${s.text} [p. ${s.page}]`).join("\n") : "No text found.");
        }}>Key sentences</button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={async () => {
          const { extractKeywords } = await import("@/lib/analysis");
          const k = extractKeywords(await readAll(), 15);
          setOut(k.length ? k.map((x) => `${x.term} (${x.count})`).join(", ") : "No text found.");
        }}>Keywords</button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={async () => {
          const { scanPrivacy, KIND_LABELS } = await import("@/lib/analysis");
          const f = scanPrivacy(await readAll(), new Set(["email", "phone", "card", "iban", "us-ssn", "ip"]));
          setOut(f.length ? f.map((x) => `Page ${x.page}: ${KIND_LABELS[x.kind]} ${x.masked}`).join("\n") + "\n\nUse the Redact tool to remove them permanently." : "No common personal-data patterns found. That doesn't guarantee there are none.");
        }}>Find personal data</button>
      </div>
      {out && (
        <>
          <pre className={styles.aiOut}>{out}</pre>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => {
            const page = getState().pages[currentPage];
            if (page) addObjects([{ ...newText(page.id, 40, 40, out), w: Math.min(visualSize(page).w - 80, 420), h: 160 }]);
          }}>Insert as a text box</button>
        </>
      )}
    </details>
  );
}

function AiRewrite({ text, target, currentPage }: { text: string; target?: TextObject; currentPage: number }) {
  // Lazily loaded so Studio doesn't load AI code until asked.
  const [Mod, setMod] = useState<null | typeof import("./AiRewrite")>(null);
  useEffect(() => {
    let live = true;
    import("./AiRewrite").then((m) => live && setMod(m));
    return () => {
      live = false;
    };
  }, []);
  if (!Mod) return <p className="field-hint">Loading…</p>;
  return <Mod.AiRewrite text={text} target={target} currentPage={currentPage} actions={ACTIONS} />;
}
