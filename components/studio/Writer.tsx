"use client";

// Writing on the page: click-to-write composer with a "+" block menu, and a
// floating format bar for text boxes.
import { useEffect, useRef, useState } from "react";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Circle, Film, Heading1, Heading2, Image as ImageIcon, Italic, List, ListOrdered, Minus, Plus, Quote,
  Square, Star, Type, Underline,
} from "lucide-react";
import { addImageAsset } from "@/lib/studio/docs";
import { FONTS } from "@/lib/studio/fonts";
import { addObjects, getState, select, uid, updateObjects } from "@/lib/studio/store";
import { visualSize, type FontFamily, type StudioObject, type StudioPage, type TextObject } from "@/lib/studio/types";
import { newText, polygonPoints } from "./Canvas";
import { TEXT_PRESETS, insertVideo } from "./Create";
import { SpellField } from "./Spell";
import { MicButton } from "./voice";
import { FontPicker, StylePicker } from "./Pickers";
import { useBarPlace } from "./barPlace";
import styles from "./studio.module.css";

const BODY = TEXT_PRESETS.findIndex((p) => p.name === "Body");
const preset = (name: string) => TEXT_PRESETS.findIndex((p) => p.name === name);
type ListKind = "bullet" | "number" | null;

/** Text typed in an open writing block but not yet on the page (for the leave-page warning). */
const draft = { text: "" };
export const hasUnsavedDraft = () => draft.text.trim() !== "";
const setDraft = (text: string) => {
  draft.text = text;
};

const bulletFor = (kind: ListKind, n: number) => (kind === "bullet" ? "• " : kind === "number" ? `${n}. ` : "");

/** Markdown-style shortcuts typed at the start of an empty block. */
const SHORTCUTS: [string, number, ListKind][] = [
  ["# ", preset("Title"), null], ["## ", preset("Heading"), null], ["### ", preset("Subheading"), null],
  ["> ", preset("Quote"), null], ["- ", BODY, "bullet"], ["* ", BODY, "bullet"], ["1. ", BODY, "number"],
];

/** Icons per row in the "+" menu. */
const MENU_COLS = 7;

const BLOCKS: [string, React.ComponentType<{ size?: number; "aria-hidden"?: boolean | "true" }>][] = [
  ["Title", Type], ["Heading", Heading1], ["Subheading", Heading2], ["Body text", Type], ["Quote", Quote],
  ["Bulleted list", List], ["Numbered list", ListOrdered], ["Divider", Minus], ["Image", ImageIcon], ["Video", Film],
  ["Rectangle", Square], ["Circle", Circle], ["Star", Star],
];

export function Composer({ page, x, y, zoom, onClose, onNext }: {
  page: StudioPage;
  x: number;
  y: number;
  zoom: number;
  onClose: () => void;
  /** Opens a new block below, at this y (points). */
  onNext: (y: number) => void;
}) {
  const [text, setText] = useState("");
  const [style, setStyle] = useState(BODY);
  const [list, setList] = useState<ListKind>(null);
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const { w: pw, h: ph } = visualSize(page);
  const width = Math.max(120, pw - x - 36);
  const st = TEXT_PRESETS[style].style as Partial<TextObject>;

  useEffect(() => ref.current?.focus(), []);
  useEffect(() => {
    setDraft(done.current ? "" : text);
  }, [text]);
  // The block is saved however it closes: Enter, Escape, clicking elsewhere on the page (which
  // replaces this block without a blur), switching tools, or the tab closing.
  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  });
  useEffect(() => {
    const save = () => latest.current();
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("pagehide", save);
      save();
      setDraft("");
    };
  }, []);

  /** Adds the block to the page (if it has text) and returns its height in points. */
  function commit(): number {
    if (done.current) return 0;
    const value = text.replace(/\s+$/, "");
    const hgt = Math.max((ref.current?.scrollHeight ?? 0) / zoom, (st.size ?? 12) * (st.lineHeight ?? 1.3) + 4);
    if (value && !/^(• |\d+\. )$/.test(value)) {
      done.current = true;
      setDraft("");
      addObjects([{ ...newText(page.id, x, y, value), ...st, w: width, h: Math.ceil(hgt) } as TextObject]);
      // Keep writing flow uncluttered: no selection handles or format bar on finished blocks.
      select([]);
    }
    return hgt;
  }
  function next() {
    const hgt = commit();
    onNext(Math.min(ph - 24, y + hgt + 6));
  }
  function close() {
    commit();
    onClose();
  }
  function applyStyle(i: number, kind: ListKind = null) {
    setStyle(i);
    if (kind !== list) {
      const stripped = text.replace(/^(• |\d+\. )/gm, "");
      setText(kind ? stripped.split("\n").map((l, n) => bulletFor(kind, n + 1) + l).join("\n") : stripped);
      setList(kind);
    }
    setMenu(false);
    ref.current?.focus();
  }
  function place(o: StudioObject, gap = 8) {
    commit();
    addObjects([o]);
    onNext(Math.min(ph - 24, o.y + o.h + gap));
  }
  const shape = (type: "rect" | "ellipse" | "polygon") =>
    place({ id: uid(), pageId: page.id, type, x, y, w: 120, h: 80, rotation: 0, opacity: 1, fill: "#e7eefd", stroke: "#2563eb", strokeWidth: 2, radius: 6, ...(type === "polygon" ? { points: polygonPoints("star"), h: 110, w: 110 } : {}) });

  function run(label: string) {
    switch (label) {
      case "Title": return applyStyle(preset("Title"));
      case "Heading": return applyStyle(preset("Heading"));
      case "Subheading": return applyStyle(preset("Subheading"));
      case "Body text": return applyStyle(BODY);
      case "Quote": return applyStyle(preset("Quote"));
      case "Bulleted list": return applyStyle(BODY, "bullet");
      case "Numbered list": return applyStyle(BODY, "number");
      case "Divider": return place({ id: uid(), pageId: page.id, type: "line", x, y: y + 8, w: width, h: 0.1, rotation: 0, opacity: 1, stroke: "#c3cddc", strokeWidth: 1, flip: false }, 16);
      case "Image": return imageRef.current?.click();
      case "Video": return videoRef.current?.click();
      case "Rectangle": return shape("rect");
      case "Circle": return shape("ellipse");
      case "Star": return shape("polygon");
    }
  }

  return (
    <div
      ref={root}
      className={styles.composer}
      style={{ left: x * zoom, top: y * zoom, width: width * zoom }}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={(e) => {
        // A browser microphone prompt can take focus for a moment; keep writing open.
        if (!e.relatedTarget && document.querySelector('[role="region"][aria-label="Voice typing"]')) return;
        if (!root.current?.contains(e.relatedTarget as Node)) close();
      }}
    >
      <button
        type="button"
        className={styles.plus}
        aria-label="Insert block"
        aria-expanded={menu}
        aria-haspopup="menu"
        data-open={menu || undefined}
        onClick={() => setMenu((v) => !v)}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
      <MicButton field={ref} className={`${styles.plus} ${styles.mic}`} />
      {menu && (
        <div className={styles.blockMenu} role="menu" aria-label="Insert block" onKeyDown={(e) => {
          if (e.key === "Escape") { setMenu(false); ref.current?.focus(); }
          // An icon grid: left/right step one icon, up/down one row.
          const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: MENU_COLS, ArrowUp: -MENU_COLS }[e.key];
          if (step) {
            e.preventDefault();
            const btns = Array.from(e.currentTarget.querySelectorAll("button"));
            const i = btns.indexOf(document.activeElement as HTMLButtonElement);
            btns[(((i < 0 ? 0 : i + step) % btns.length) + btns.length) % btns.length]?.focus();
          }
        }}>
          {BLOCKS.map(([label, Icon]) => (
            <button key={label} type="button" role="menuitem" aria-label={label} data-tip={label} onClick={() => run(label)}>
              <Icon size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <SpellField
        ref={ref}
        value={text}
        placeholder={text ? "" : "Start writing, or press + to insert"}
        aria-label="Write on the page"
        css={{
          fontFamily: FONTS[(st.font ?? "Helvetica") as FontFamily].css,
          fontSize: (st.size ?? 12) * zoom,
          fontWeight: st.bold ? 700 : 400,
          fontStyle: st.italic ? "italic" : "normal",
          lineHeight: st.lineHeight ?? 1.4,
          letterSpacing: (st.letterSpacing ?? 0) * zoom,
          color: st.color,
          padding: 2 * zoom,
        }}
        onChange={(v) => {
          // Typed one character at a time, so match when the shortcut is completed.
          const hit = list === null && style === BODY && v.length === text.length + 1 ? SHORTCUTS.find(([s]) => v === s) : undefined;
          if (hit) {
            setStyle(hit[1]);
            setList(hit[2]);
            setText(bulletFor(hit[2], 1));
            return;
          }
          if (text === "" && v === "/") return setMenu(true);
          setText(v);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          // Enter that confirms a word in an input method (e.g. Hindi transliteration) isn't "next block".
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Escape") return close();
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (list) {
              const lines = text.split("\n");
              const last = lines[lines.length - 1];
              // Enter on an empty item ends the list.
              if (last === bulletFor(list, lines.length)) {
                setText(lines.slice(0, -1).join("\n"));
                setList(null);
                window.setTimeout(next);
                return;
              }
              setText(text + "\n" + bulletFor(list, lines.length + 1));
              return;
            }
            next();
          }
        }}
      />
      <input ref={imageRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        const a = await addImageAsset(f);
        const iw = Math.min(width, a.width * 0.75);
        place({ id: uid(), pageId: page.id, type: "image", assetId: a.id, keepRatio: true, x, y, w: iw, h: (iw * a.height) / a.width, rotation: 0, opacity: 1 }, 12);
      }} />
      <input ref={videoRef} type="file" accept="video/mp4,video/webm,video/quicktime,video/*" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        commit();
        const idx = getState().pages.findIndex((p) => p.id === page.id);
        await insertVideo(f, idx, { x, y });
        onClose();
      }} />
    </div>
  );
}

/* ---------------------------------------------------------- Format bar */

const ALIGN = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify } as const;
const NEXT_ALIGN = { left: "center", center: "right", right: "justify", justify: "left" } as const;

/** Quick formatting for the selected text box, shown just above it. */
export function FormatBar({ o, zoom, editing, page }: { o: TextObject; zoom: number; editing: boolean; page: { w: number; h: number } }) {
  const bar = useRef<HTMLDivElement>(null);
  const place = useBarPlace(bar, { left: o.x * zoom, top: o.y * zoom, bottom: (o.y + o.h) * zoom }, page);
  const set = (p: Partial<TextObject>) => updateObjects([o.id], () => p as Partial<StudioObject>);
  const keep = (e: React.PointerEvent) => {
    e.stopPropagation();
    // Keep focus in the text being edited.
    if ((e.target as HTMLElement).closest("button")) e.preventDefault();
  };
  const AlignIcon = ALIGN[o.align];
  const listed = /^• /.test(o.text);
  return (
    <div
      ref={bar}
      className={styles.formatBar}
      role="toolbar"
      aria-label="Text formatting"
      style={place}
      onPointerDown={keep}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <StylePicker label="Text style" placeholder="Style" keepFocus onPick={(i) => set(TEXT_PRESETS[i].style)} />
      <FontPicker value={o.font} keepFocus onChange={(font) => set({ font })} />
      <button type="button" aria-label="Smaller text" onClick={() => set({ size: Math.max(4, o.size - (o.size > 24 ? 4 : 1)) })}>A−</button>
      <span className={styles.fmtSize} aria-live="polite">{Math.round(o.size * 10) / 10}</span>
      <button type="button" aria-label="Larger text" onClick={() => set({ size: Math.min(200, o.size + (o.size >= 24 ? 4 : 1)), h: Math.max(o.h, (o.size + 4) * o.lineHeight + 4) })}>A+</button>
      <button type="button" aria-label="Bold" aria-pressed={o.bold} onClick={() => set({ bold: !o.bold })}><Bold size={15} aria-hidden="true" /></button>
      <button type="button" aria-label="Italic" aria-pressed={o.italic} onClick={() => set({ italic: !o.italic })}><Italic size={15} aria-hidden="true" /></button>
      <button type="button" aria-label="Underline" aria-pressed={o.underline} onClick={() => set({ underline: !o.underline })}><Underline size={15} aria-hidden="true" /></button>
      <label className={styles.fmtColor} title="Text colour">
        <span className="visually-hidden">Text colour</span>
        <input type="color" value={o.color} onChange={(e) => set({ color: e.target.value })} />
      </label>
      <button type="button" aria-label={`Align ${NEXT_ALIGN[o.align]}`} onClick={() => set({ align: NEXT_ALIGN[o.align] })}><AlignIcon size={15} aria-hidden="true" /></button>
      {!editing && (
        <button type="button" aria-label="Bulleted list" aria-pressed={listed} onClick={() => set({ text: listed ? o.text.replace(/^• /gm, "") : o.text.split("\n").map((l) => "• " + l).join("\n") })}>
          <List size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
