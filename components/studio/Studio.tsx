"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowRight, ArrowUpToLine, ChevronDown, ChevronUp, Circle, Copy, Download, Eraser, EyeOff, Film,
  FilePlus2, FileUp, Group as GroupIcon, Hand, Hash, Highlighter, Image as ImageIcon, Keyboard, Maximize2, MessageSquareText, Minus, Moon,
  Lock, LockOpen, Mic, MousePointer2, MoveUpRight, PanelLeft, PanelRight, PenLine, Plus, Printer, Redo2, RotateCcw, RotateCw, ScanSearch, Search, Shapes, ShieldCheck,
  Signature, Slash, Sparkles, Square, Stamp, StickyNote, Trash2, Type, Undo2, Ungroup, X,
} from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { ThemeToggle, toggleTheme } from "@/components/site/ThemeToggle";
import { ERROR_MESSAGES, ToolError, toToolError } from "@/lib/errors";
import { takeHandoff } from "@/lib/studio/handoff";
import { addImageAsset, blankPage, closeAll, loadSource, openDocument, reopenSources } from "@/lib/studio/docs";
import { hasSavedWork, keepEnabled, restoreSession, setKeepEnabled, startAutosave } from "@/lib/studio/session";
import {
  addObjects, canRedo, canUndo, commit, deleteObjects, deletePages, duplicatePages, getState, groupObjects, insertPages, redo, reorderObjects, reset,
  onBlockedEdit, rotatePages, select, setLocked as setDocLocked, setName, ungroupObjects, uid, undo, updateObjects, useStudio,
} from "@/lib/studio/store";
import { visualSize, type StudioObject } from "@/lib/studio/types";
import type { ExportFormat } from "@/lib/studio/export";
import { Canvas, duplicateObjects, newText, type PolygonKind, type Tool, type ToolStyle } from "./Canvas";
import { LeftPanel, RightPanel, type LeftTab, type QuickAction, type RightTab } from "./Panels";
import { NewDocDialog, TEMPLATES, TEXT_PRESETS, TemplateArt, applyPreset, confirmReplace, createDocument, insertVideo, type TemplateKey } from "./Create";
import type { Command } from "./CommandPalette";
import { ToolDock } from "./ToolDock";
import { hasUnsavedDraft } from "./Writer";
import { VoiceHost, openVoiceTyping } from "./voice";
import { useModal } from "./useModal";
import { StylePicker } from "./Pickers";
import { NewMenu } from "./NewMenu";

// Opened on demand: each loads the first time it's needed.
const CommandPalette = dynamic(() => import("./CommandPalette").then((m) => m.CommandPalette), { ssr: false });
const ShortcutsDialog = dynamic(() => import("./CommandPalette").then((m) => m.ShortcutsDialog), { ssr: false });
const SignatureDialog = dynamic(() => import("./SignatureDialog").then((m) => m.SignatureDialog), { ssr: false });
const ExportDialog = dynamic(() => import("./ExportDialog").then((m) => m.ExportDialog), { ssr: false });
const EditPdfText = dynamic(() => import("./EditPdfText").then((m) => m.EditPdfText), { ssr: false });

const POLYGONS: [PolygonKind, string][] = [["star", "Star"], ["triangle", "Triangle"], ["diamond", "Diamond"], ["hexagon", "Hexagon"], ["bubble", "Speech bubble"]];
import styles from "./studio.module.css";

type Tab = "file" | "home" | "edit" | "insert" | "annotate" | "organize" | "convert" | "protect" | "ai" | "view";
const TABS: [Tab, string][] = [
  ["file", "File"], ["home", "Home"], ["edit", "Edit"], ["insert", "Insert"], ["annotate", "Annotate"],
  ["organize", "Organize"], ["convert", "Convert"], ["protect", "Protect"], ["ai", "AI Assistant"], ["view", "View"],
];

const ZOOMS = [0.5, 0.6, 0.67, 0.8, 1, 1.25, 1.5, 2, 3];
const EXPORTS: [ExportFormat, string][] = [["pdf", "PDF"], ["jpg", "JPG"], ["png", "PNG"], ["txt", "Text"], ["md", "Markdown"], ["json", "JSON"]];
const STAMPS = ["APPROVED", "DRAFT", "REVIEWED"];
const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
/** Set once a tool page has handed Studio a file, so an older saved session doesn't replace it. */
let handedOff = false;
const WIDE = "(min-width: 1100px)";
const PHONE = "(max-width: 719px)";
function subscribePhone(cb: () => void) {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
function subscribeWide(cb: () => void) {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
const subscribeNever = () => () => {};

export function Studio() {
  const pages = useStudio((s) => s.pages);
  const name = useStudio((s) => s.name);
  const dirty = useStudio((s) => s.dirty);
  const selection = useStudio((s) => s.selection);
  const selectedPages = useStudio((s) => s.selectedPages);
  useStudio((s) => s.objects); // re-render for undo/redo availability
  // The document is locked against changes (view, search and export only).
  const readOnly = useStudio((s) => !!s.locked);
  const [lockFlash, setLockFlash] = useState(0);
  // A short message for refused edits, shown on every screen size (the status bar is hidden on phones).
  const [toast, setToast] = useState<{ text: string; icon?: "lock" | "error" } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast, lockFlash]);
  const [tab, setTab] = useState<Tab>("home");
  const [tool, setTool] = useState<Tool>("select");
  const [toolStyle, setToolStyle] = useState<ToolStyle>({ stroke: "#2563eb", fill: null, strokeWidth: 2, highlight: "#f4d35e", dashed: false, polygon: "star" });
  const phone = useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);
  const [zoomPref, setZoomPref] = useState<number | null>(null);
  const [room, setRoom] = useState(0);
  const [layout, setLayout] = useState<"single" | "double">("single");
  // Side panels default to open on wide screens only; on tablets and phones they overlay the page.
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);
  const [leftPref, setLeftPref] = useState<boolean | null>(null);
  const [rightPref, setRightPref] = useState<boolean | null>(null);
  const left = leftPref ?? wide;
  const right = rightPref ?? wide;
  const setLeft = (v: boolean | ((x: boolean) => boolean)) => setLeftPref(typeof v === "function" ? v(left) : v);
  const setRight = (v: boolean | ((x: boolean) => boolean)) => setRightPref(typeof v === "function" ? v(right) : v);
  const [leftTab, setLeftTab] = useState<LeftTab>("pages");
  const [palette, setPalette] = useState<{ commands: Command[]; extra: (q: string) => Command[] } | null>(null);
  const [shortcuts, setShortcuts] = useState(false);
  const [signing, setSigning] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [keep, setKeep] = useState(true);
  const [rightTab, setRightTab] = useState<RightTab>("props");
  const [chatWide, setChatWide] = useState(false);
  const [current, setCurrent] = useState(0);
  const [status, setStatus] = useState("Ready");
  const [error, setError] = useState<string | null>(null);
  const [exportPreset, setExportPreset] = useState<ExportFormat | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingPdfPage, setEditingPdfPage] = useState<string | null>(null);
  const [editingPdfDirect, setEditingPdfDirect] = useState(false);
  const [locked, setLocked] = useState<File | null>(null);
  const [aiText, setAiText] = useState("");
  const [busy, setBusy] = useState(false);
  // Saved work from this tab is being brought back after a reload.
  const savedWork = useSyncExternalStore(subscribeNever, hasSavedWork, () => false);
  const [settled, setSettled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const imagePagesRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const hasDoc = pages.length > 0;
  const page = pages[current];
  const restoring = savedWork && !settled && !hasDoc;
  // Until the zoom is set by hand, pages show at 100%, or smaller if they wouldn't fit across.
  const widest = pages.reduce((m, p) => Math.max(m, visualSize(p).w), 0);
  const across = layout === "double" ? widest * 2 + 24 : widest;
  const zoom = zoomPref ?? (room > 0 && across > 0 ? Math.max(0.25, Math.min(1, Math.floor((room / across) * 100) / 100)) : phone ? 0.6 : 1);

  const fail = (e: unknown) => {
    const te = toToolError(e);
    setError(te.detail ?? `${ERROR_MESSAGES[te.code].title}. ${ERROR_MESSAGES[te.code].body}`);
    setBusy(false);
  };

  const open = useCallback(async (file: File, password?: string) => {
    setBusy(true);
    setError(null);
    setStatus("Opening…");
    try {
      await openDocument(file, password);
      setCurrent(0);
      setZoomPref(null);
      setLocked(null);
      setStatus("Opened on this device");
    } catch (e) {
      const te = toToolError(e);
      if (te.code === "ENCRYPTED" || te.code === "BAD_PASSWORD") {
        setLocked(file);
        setStatus(te.code === "BAD_PASSWORD" ? "Wrong password" : "Password needed");
        setError(te.code === "BAD_PASSWORD" ? "That password didn't open the file." : null);
      } else fail(e);
    } finally {
      setBusy(false);
    }
  }, []);

  // A file handed over from a tool page opens straight away; otherwise this
  // tab's saved work comes back after a reload. Then changes keep being saved.
  useEffect(() => {
    const f = takeHandoff();
    if (f) {
      handedOff = true;
      void Promise.resolve().then(() => open(f));
    }
    let live = true;
    let stop = () => {};
    void (handedOff ? Promise.resolve(false) : restoreSession(reopenSources)).then((restored) => {
      if (!live) return;
      setSettled(true);
      setKeep(keepEnabled());
      if (restored) setStatus("Restored your work from this tab");
      stop = startAutosave((ok) => {
        if (!ok) setStatus("This document is too large to keep in the tab. Export to save your work.");
      });
    });
    return () => {
      live = false;
      stop();
    };
  }, [open]);

  // Edits refused while locked: say why, and point at the lock button.
  useEffect(
    () =>
      onBlockedEdit(() => {
        setStatus("This PDF is locked. Unlock it (top bar) to make changes.");
        setToast({ text: "This PDF is locked. Unlock it to make changes.", icon: "lock" });
        setLockFlash((n) => n + 1);
      }),
    [],
  );

  // Leaving with work that hasn't been exported asks first (the browser shows its own wording).
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!getState().dirty && !hasUnsavedDraft()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      setRoom(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasDoc]);

  const goTo = useCallback((i: number) => {
    // Scroll only the editor, never the surrounding page.
    const sc = scrollRef.current;
    const el = sc?.querySelector<HTMLElement>(`[data-index="${i}"]`);
    if (sc && el) sc.scrollTo({ top: el.offsetTop - 16 });
    setCurrent(i);
  }, []);

  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  });

  const fit = useCallback((mode: "width" | "page") => {
    const el = scrollRef.current;
    if (!el || !page) return;
    // The page area's padding leaves room for the tool dock, so measure inside it.
    const cs = getComputedStyle(el);
    const rw = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const rh = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const { w, h } = visualSize(page);
    const z = mode === "width" ? rw / (layout === "double" ? w * 2 + 24 : w) : Math.min(rw / w, rh / h);
    setZoomPref(Math.max(0.25, Math.min(4, Math.floor(z * 100) / 100)));
  }, [page, layout]);

  const zoomStep = useCallback((dir: 1 | -1) => {
    const z = zoomRef.current;
    setZoomPref(dir > 0 ? (ZOOMS.find((x) => x > z + 0.01) ?? 4) : ([...ZOOMS].reverse().find((x) => x < z - 0.01) ?? 0.25));
  }, []);

  // Zooming keeps the point under the pointer (or between two fingers) in place.
  const anchor = useRef<{ x: number; y: number; px: number; py: number; z: number } | null>(null);
  const zoomAround = useCallback((z: number, cx: number, cy: number) => {
    const el = scrollRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      anchor.current = { px: cx - r.left, py: cy - r.top, x: el.scrollLeft + cx - r.left, y: el.scrollTop + cy - r.top, z: zoomRef.current };
    }
    setZoomPref(Math.max(0.25, Math.min(4, Math.round(z * 100) / 100)));
  }, []);
  useLayoutEffect(() => {
    const a = anchor.current;
    const el = scrollRef.current;
    if (!a || !el) return;
    anchor.current = null;
    const k = zoom / a.z;
    el.scrollLeft = a.x * k - a.px;
    el.scrollTop = a.y * k - a.py;
  }, [zoom]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !hasDoc) return;
    // ⌘/Ctrl + scroll (and trackpad pinch, which browsers report the same way).
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAround(zoomRef.current * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY);
    };
    // Two-finger pinch on touch screens.
    const touches = new Map<number, [number, number]>();
    let pinch: { d: number; z: number } | null = null;
    const spread = () => {
      const [a, b] = [...touches.values()];
      return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (touches.size === 2) pinch = { d: spread().d, z: zoomRef.current };
    };
    const onMove = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pinch.d > 0 && touches.size === 2) {
        const sp = spread();
        zoomAround((pinch.z * sp.d) / pinch.d, sp.cx, sp.cy);
      }
    };
    const onUp = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, [hasDoc, zoomAround]);

  async function importPdf(files: File[]) {
    setBusy(true);
    try {
      for (const f of files) {
        const { source, pages: newPages } = await loadSource(f);
        commit((s) => ({ ...s, sources: [...s.sources, source], pages: [...s.pages, ...newPages] }));
      }
      setStatus(`Added ${files.length} file${files.length > 1 ? "s" : ""}`);
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  }

  async function insertImage(file: File, asSignature = false) {
    if (!page) return;
    try {
      const a = await addImageAsset(file);
      const { w, h } = visualSize(page);
      // Signatures land small, near the bottom right, where they usually go.
      const iw = asSignature ? Math.min(190, w * 0.36, a.width * 0.6) : Math.min(w * 0.5, a.width * 0.75);
      const ih = (iw * a.height) / a.width;
      const x = asSignature ? w - iw - 56 : (w - iw) / 2;
      const y = asSignature ? h - ih - 96 : (h - ih) / 3;
      addObjects([{ id: uid(), pageId: page.id, type: "image", assetId: a.id, keepRatio: true, x, y, w: iw, h: ih, rotation: 0, opacity: 1 }]);
      setTool("select");
      // Bring the new picture into view (signatures land near the bottom of the page).
      requestAnimationFrame(() => {
        const sc = scrollRef.current;
        const el = sc?.querySelector<HTMLElement>(`[data-index="${current}"]`);
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (sc && el) sc.scrollTo({ top: el.offsetTop + (y + ih / 2) * zoom - sc.clientHeight / 2, behavior: still ? "auto" : "smooth" });
      });
      if (asSignature) setStatus("Signature added. Drag it into place; it stays on this device.");
    } catch (e) {
      fail(e);
    }
  }

  function stamp(text: string) {
    if (!page) return;
    const { w } = visualSize(page);
    addObjects([{ ...newText(page.id, w - 200, 40, text), w: 150, h: 34, size: 18, bold: true, color: text === "DRAFT" ? "#b42318" : "#0f766e", align: "center", background: text === "DRAFT" ? "#fdecea" : "#e2f5f4" }]);
  }

  /** Picks a tool; while locked only Select and Pan are available. */
  function chooseTool(t: Tool) {
    if (getState().locked && t !== "select" && t !== "hand") {
      setStatus("This PDF is locked. Unlock it (top bar) to make changes.");
      setToast({ text: "This PDF is locked. Unlock it to make changes.", icon: "lock" });
      setLockFlash((n) => n + 1);
      return;
    }
    setTool(t);
  }

  function toggleLock() {
    const next = !getState().locked;
    setDocLocked(next);
    if (next) setTool("select");
    setStatus(next ? "Locked: the PDF can be viewed, searched and exported, but not changed." : "Unlocked: you can edit the PDF again.");
  }

  /** After a new document replaces the old one: start at its first page, at the automatic zoom. */
  function freshStart(template: string) {
    setCurrent(0);
    setZoomPref(null);
    setTool("select");
    scrollRef.current?.scrollTo({ top: 0 });
    setStatus(template && template !== "Blank" ? `Started from the ${template} template. Click any text to change it.` : "New document");
  }

  function fromTemplate(t: TemplateKey) {
    if (!confirmReplace()) return;
    const tpl = TEMPLATES.find((x) => x.id === t);
    void createDocument(t, "a4", false, tpl?.pages ?? 1, "Untitled document").then(() => freshStart(tpl?.name ?? ""));
  }

  /** Spoken words with no text being written: a new text box on the current page, below what's there. */
  function addSpokenText(text: string): string {
    const pg = getState().pages[current] ?? getState().pages[0];
    const { w, h } = visualSize(pg);
    const below = getState().objects.filter((o) => o.pageId === pg.id).reduce((m, o) => Math.max(m, o.y + o.h), 0);
    const y = Math.min(h - 80, Math.max(72, below + 16));
    const width = Math.min(w - 112, 460);
    const lines = Math.max(1, Math.ceil((text.length * 6.6) / width));
    const o = { ...newText(pg.id, 56, y, text), w: width, h: Math.ceil(lines * 14 * 1.25 + 8) };
    addObjects([o]);
    setStatus("Voice typing is writing into a new text box. Double-click it to edit.");
    return o.id;
  }

  /** Live updates while speaking; the words grow the box as needed, without an undo step each time. */
  function updateSpokenText(id: string, text: string) {
    updateObjects([id], (o) => ({ text, h: Math.max(o.h, Math.ceil(Math.ceil((text.length * 6.6) / o.w) * 14 * 1.25 + 8)) }), false);
  }

  function closeDoc() {
    if (!getState().dirty || confirm("Close without exporting your changes?")) void closeAll().then(() => reset());
  }

  function openFind() {
    setLeftPref(true);
    setLeftTab("search");
    setTimeout(() => document.getElementById("studio-find")?.focus(), 50);
  }

  function selectAllOnPage() {
    const pg = getState().pages[current];
    if (pg) select(getState().objects.filter((o) => o.pageId === pg.id).map((o) => o.id));
  }

  function align(a: "left" | "center" | "right") {
    const w = page ? visualSize(page).w : 0;
    updateObjects(selection, (o) => ({ x: a === "left" ? 36 : a === "right" ? w - 36 - o.w : (w - o.w) / 2 }));
  }

  async function toggleKeep() {
    const on = !keep;
    setKeep(on);
    await setKeepEnabled(on);
    setStatus(on ? "Your work in this tab will survive a reload" : "Work in this tab is no longer kept; a reload starts fresh");
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void shellRef.current?.requestFullscreen();
  }

  async function imagesAsPages(files: File[]) {
    try {
      const made: ReturnType<typeof blankPage>[] = [];
      const objs: StudioObject[] = [];
      for (const f of files) {
        const a = await addImageAsset(f);
        const pw = 595.28, ph = 841.89, m = 36;
        const landscape = a.width > a.height;
        const bp = blankPage(landscape ? ph : pw, landscape ? pw : ph);
        const k = Math.min((bp.width - 2 * m) / a.width, (bp.height - 2 * m) / a.height);
        made.push(bp);
        objs.push({ id: uid(), pageId: bp.id, type: "image", assetId: a.id, keepRatio: true, x: (bp.width - a.width * k) / 2, y: (bp.height - a.height * k) / 2, w: a.width * k, h: a.height * k, rotation: 0, opacity: 1 });
      }
      commit((s) => {
        const ps = s.pages.slice();
        ps.splice(current + 1, 0, ...made);
        return { ...s, pages: ps, objects: [...s.objects, ...objs] };
      });
    } catch (e) {
      fail(e);
    }
  }

  function stampAll(kind: "numbers" | "watermark" | "header" | "footer", text = "") {
    const st = getState();
    const g = uid("g");
    const objs = st.pages.map((p, i) => {
      const { w, h } = visualSize(p);
      if (kind === "watermark")
        return { ...newText(p.id, w / 2 - 200, h / 2 - 30, text || "CONFIDENTIAL"), w: 400, h: 60, size: 48, bold: true, color: "#727a75", opacity: 0.25, rotation: 315, align: "center" as const, group: g };
      const label = kind === "numbers" ? `Page ${i + 1} of ${st.pages.length}` : text;
      return { ...newText(p.id, w / 2 - 120, kind === "header" ? 20 : h - 40, label), w: 240, h: 20, size: 10, align: "center" as const, group: g };
    });
    addObjects(objs);
    setStatus(kind === "numbers" ? "Page numbers added as editable text" : `${kind[0].toUpperCase()}${kind.slice(1)} added to every page`);
  }

  // Keyboard shortcuts (never while typing in a field).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => (v ? null : paletteRef.current())); return; }
      if (mod && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); if (getState().pages.length) setExportPreset("pdf"); return; }
      if (mod && e.key.toLowerCase() === "o") { e.preventDefault(); openRef.current?.click(); return; }
      if (mod && e.key.toLowerCase() === "f") { e.preventDefault(); openFind(); return; }
      if (mod && (e.key === "=" || e.key === "+")) { e.preventDefault(); zoomStep(1); return; }
      if (mod && e.key === "-") { e.preventDefault(); zoomStep(-1); return; }
      if (typing) return;
      if (e.key === "?") { e.preventDefault(); setShortcuts(true); return; }
      const sel = getState().selection;
      if ((e.key === "Delete" || e.key === "Backspace") && sel.length) { e.preventDefault(); deleteObjects(sel); return; }
      if (mod && e.key.toLowerCase() === "d" && sel.length) { e.preventDefault(); duplicateObjects(sel); return; }
      if (mod && e.key.toLowerCase() === "a") {
        const pg = getState().pages[current];
        if (pg) { e.preventDefault(); select(getState().objects.filter((o) => o.pageId === pg.id).map((o) => o.id)); }
        return;
      }
      if (e.key === "Escape") { select([]); setTool("select"); return; }
      if (sel.length && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const [dx, dy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key] as [number, number];
        updateObjects(sel, (o) => ({ x: o.x + dx, y: o.y + dy }));
        return;
      }
      if (!mod && !e.altKey) {
        const map: Record<string, Tool> = { v: "select", h: "hand", t: "text", r: "rect", o: "ellipse", l: "line", a: "arrow", s: "polygon", p: "ink", n: "note" };
        if (map[e.key.toLowerCase()]) chooseTool(map[e.key.toLowerCase()]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, zoomStep]);

  const targets = selectedPages.length ? selectedPages : page ? [page.id] : [];
  const T = (id: Tool, label: string, icon: React.ReactNode, key?: string) => (
    <RibbonButton label={label} shortcut={key} pressed={tool === id} onClick={() => chooseTool(tool === id ? "select" : id)} disabled={!hasDoc || (readOnly && id !== "select" && id !== "hand")}>
      {icon}
    </RibbonButton>
  );

  const ribbon: Record<Tab, React.ReactNode> = {
    file: (
      <>
        <Group label="Document">
          <RibbonButton label="Open PDF" shortcut="⌘O" onClick={() => openRef.current?.click()}><FileUp size={18} /></RibbonButton>
          <RibbonButton label="New PDF…" onClick={() => setCreating(true)}><FilePlus2 size={18} /></RibbonButton>
          <RibbonButton label="Close" onClick={closeDoc} disabled={!hasDoc}><X size={18} /></RibbonButton>
        </Group>
        <Group label="Add">
          <RibbonButton label="Edit PDF text" onClick={() => page && setEditingPdfPage(page.id)} disabled={!page?.docId || readOnly}><Type size={18} /></RibbonButton>
          <RibbonButton label="Import PDF" onClick={() => importRef.current?.click()} disabled={!hasDoc}><Plus size={18} /></RibbonButton>
          <RibbonButton label="Images as pages" onClick={() => imagePagesRef.current?.click()} disabled={!hasDoc}><ImageIcon size={18} /></RibbonButton>
        </Group>
        <Group label="Recovery">
          <RibbonButton label="Keep work on reload" pressed={keep} onClick={() => void toggleKeep()}><ShieldCheck size={18} /></RibbonButton>
        </Group>
        <Group label="Output">
          <RibbonButton label="Export" shortcut="⌘S" onClick={() => setExportPreset("pdf")} disabled={!hasDoc}><Download size={18} /></RibbonButton>
          <RibbonButton label="Print" onClick={() => setExportPreset("pdf")} disabled={!hasDoc}><Printer size={18} /></RibbonButton>
        </Group>
      </>
    ),
    home: (
      <>
        <Group label="History">
          <RibbonButton label="Undo" shortcut="⌘Z" onClick={undo} disabled={!canUndo()}><Undo2 size={18} /></RibbonButton>
          <RibbonButton label="Redo" shortcut="⇧⌘Z" onClick={redo} disabled={!canRedo()}><Redo2 size={18} /></RibbonButton>
        </Group>
        <Group label="Tools">
          {T("select", "Select", <MousePointer2 size={18} />, "V")}
          {T("hand", "Pan", <Hand size={18} />, "H")}
          {T("text", "Text box", <Type size={18} />, "T")}
        </Group>
        <Group label="Text styles">
          <StylePicker label="Text style preset" className={styles.styleSelect} placeholder={selection.length ? "Apply style…" : "Insert text…"} disabled={!hasDoc || readOnly} onPick={(i) => applyPreset(i, current)} />
        </Group>
        <Group label="Add">
          <RibbonButton label="Voice" onClick={() => openVoiceTyping()} disabled={!hasDoc || readOnly}><Mic size={18} /></RibbonButton>
          <RibbonButton label="Image" onClick={() => imageRef.current?.click()} disabled={!hasDoc || readOnly}><ImageIcon size={18} /></RibbonButton>
          <RibbonButton label="Signature" onClick={() => setSigning(true)} disabled={!hasDoc || readOnly}><Signature size={18} /></RibbonButton>
          {T("note", "Comment", <StickyNote size={18} />, "N")}
        </Group>
        <Group label="Draw">
          {T("ink", "Draw", <PenLine size={18} />, "P")}
          {T("highlight", "Marker", <Highlighter size={18} />)}
        </Group>
        <Group label="Selection">
          <RibbonButton label="Duplicate" shortcut="⌘D" onClick={() => duplicateObjects(selection)} disabled={!selection.length}><Copy size={18} /></RibbonButton>
          <RibbonButton label="Delete" shortcut="Del" onClick={() => deleteObjects(selection)} disabled={!selection.length}><Trash2 size={18} /></RibbonButton>
        </Group>
      </>
    ),
    edit: (
      <>
        <Group label="PDF content">
          <RibbonButton label="Edit PDF text" onClick={() => page && setEditingPdfPage(page.id)} disabled={!page?.docId || readOnly}><Type size={18} /></RibbonButton>
        </Group>
        <Group label="Find">
          <RibbonButton label="Find & replace" shortcut="⌘F" onClick={openFind} disabled={!hasDoc}><ScanSearch size={18} /></RibbonButton>
        </Group>
        <Group label="Arrange">
          <RibbonButton label="Bring to front" onClick={() => reorderObjects(selection, "front")} disabled={!selection.length}><ArrowUpToLine size={18} /></RibbonButton>
          <RibbonButton label="Send to back" onClick={() => reorderObjects(selection, "back")} disabled={!selection.length}><ArrowDownToLine size={18} /></RibbonButton>
          <RibbonButton label="Group" onClick={() => groupObjects(selection)} disabled={selection.length < 2}><GroupIcon size={18} /></RibbonButton>
          <RibbonButton label="Ungroup" onClick={() => ungroupObjects(selection)} disabled={!selection.length}><Ungroup size={18} /></RibbonButton>
        </Group>
        <Group label="Align">
          {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, Icon]) => (
            <RibbonButton key={a} label={`Align ${a}`} disabled={!selection.length || !page} onClick={() => align(a)}><Icon size={18} /></RibbonButton>
          ))}
        </Group>
        <p className={styles.ribbonNote}>Choose Edit PDF text to make the uploaded page’s text editable. Fonts may be approximated; scanned pages need OCR.</p>
      </>
    ),
    insert: (
      <>
        <Group label="Content">
          {T("text", "Text box", <Type size={18} />, "T")}
          <RibbonButton label="Image" onClick={() => imageRef.current?.click()} disabled={!hasDoc}><ImageIcon size={18} /></RibbonButton>
          <RibbonButton label="Signature" onClick={() => setSigning(true)} disabled={!hasDoc}><Signature size={18} /></RibbonButton>
          <RibbonButton label="Video" onClick={() => videoRef.current?.click()} disabled={!hasDoc}><Film size={18} /></RibbonButton>
        </Group>
        <Group label="Shapes">
          {T("rect", "Rectangle", <Square size={18} />, "R")}
          {T("ellipse", "Ellipse", <Circle size={18} />, "O")}
          {T("line", "Line", <Slash size={18} />, "L")}
          {T("arrow", "Arrow", <MoveUpRight size={18} />, "A")}
          {T("polygon", "Shapes", <Shapes size={18} />, "S")}
          <select className={styles.styleSelect} aria-label="Shape type" value={toolStyle.polygon} onChange={(e) => { setToolStyle({ ...toolStyle, polygon: e.target.value as PolygonKind }); setTool("polygon"); }} disabled={!hasDoc}>
            {POLYGONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Group>
        <Group label="Draw">
          {T("ink", "Pen", <PenLine size={18} />, "P")}
          {T("eraser", "Eraser", <Eraser size={18} />)}
        </Group>
        <Group label="Pages">
          <RibbonButton label="Blank page" onClick={() => insertPages(current + 1, [blankPage(...(page ? [visualSize(page).w, visualSize(page).h] as [number, number] : []))])} disabled={!hasDoc}><FilePlus2 size={18} /></RibbonButton>
          <RibbonButton label="Images as pages" onClick={() => imagePagesRef.current?.click()} disabled={!hasDoc}><ImageIcon size={18} /></RibbonButton>
        </Group>
        <StyleControls style={toolStyle} onChange={setToolStyle} />
      </>
    ),
    annotate: (
      <>
        <Group label="Mark up">
          {T("highlight", "Highlight area", <Highlighter size={18} />)}
          {T("ink", "Draw", <PenLine size={18} />, "P")}
          {T("eraser", "Erase drawing", <Eraser size={18} />)}
          {T("note", "Sticky note", <StickyNote size={18} />, "N")}
        </Group>
        <Group label="Stamps">
          {STAMPS.map((s) => (
            <RibbonButton key={s} label={titleCase(s)} disabled={!page} onClick={() => stamp(s)}><Stamp size={18} /></RibbonButton>
          ))}
          <RibbonButton label="Signature" onClick={() => setSigning(true)} disabled={!hasDoc}><Signature size={18} /></RibbonButton>
        </Group>
        <StyleControls style={toolStyle} onChange={setToolStyle} />
        <p className={styles.ribbonNote}>Tip: select text on a page to highlight, underline or strike it through exactly.</p>
      </>
    ),
    organize: (
      <>
        <Group label="Pages">
          <RibbonButton label="Rotate left" onClick={() => rotatePages(targets, -90)} disabled={!targets.length}><RotateCcw size={18} /></RibbonButton>
          <RibbonButton label="Rotate right" onClick={() => rotatePages(targets, 90)} disabled={!targets.length}><RotateCw size={18} /></RibbonButton>
          <RibbonButton label="Duplicate" onClick={() => duplicatePages(targets)} disabled={!targets.length}><Plus size={18} /></RibbonButton>
          <RibbonButton label="Delete" onClick={() => deletePages(targets)} disabled={!targets.length || targets.length >= pages.length}><Trash2 size={18} /></RibbonButton>
        </Group>
        <Group label="Combine">
          <RibbonButton label="Merge PDFs" onClick={() => importRef.current?.click()} disabled={!hasDoc}><Plus size={18} /></RibbonButton>
          <RibbonButton label="Split into pages" onClick={() => setExportPreset("pdf-pages")} disabled={!hasDoc}><Download size={18} /></RibbonButton>
        </Group>
        <Group label="Every page">
          <RibbonButton label="Page numbers" onClick={() => stampAll("numbers")} disabled={!hasDoc}><Hash size={18} /></RibbonButton>
          <RibbonButton label="Watermark" onClick={() => stampAll("watermark", prompt("Watermark text", "CONFIDENTIAL") ?? "")} disabled={!hasDoc}><Type size={18} /></RibbonButton>
          <RibbonButton label="Header" onClick={() => { const t = prompt("Header text"); if (t) stampAll("header", t); }} disabled={!hasDoc}><Type size={18} /></RibbonButton>
          <RibbonButton label="Footer" onClick={() => { const t = prompt("Footer text"); if (t) stampAll("footer", t); }} disabled={!hasDoc}><Type size={18} /></RibbonButton>
        </Group>
      </>
    ),
    convert: (
      <Group label="Export as">
        {([["pdf", "PDF"], ["jpg", "JPG"], ["png", "PNG"], ["txt", "Text"], ["md", "Markdown"], ["json", "JSON"]] as [ExportFormat, string][]).map(([f, l]) => (
          <RibbonButton key={f} label={l} onClick={() => setExportPreset(f)} disabled={!hasDoc}><Download size={18} /></RibbonButton>
        ))}
      </Group>
    ),
    protect: (
      <>
        <Group label="Redaction">
          {T("redact", "Redact area", <EyeOff size={18} />)}
        </Group>
        <Group label="On export">
          <RibbonButton label="Password" onClick={() => setExportPreset("pdf")} disabled={!hasDoc}><ShieldCheck size={18} /></RibbonButton>
          <RibbonButton label="Remove metadata" onClick={() => setExportPreset("pdf")} disabled={!hasDoc}><ShieldCheck size={18} /></RibbonButton>
          <RibbonButton label="Find personal data" onClick={() => { setRight(true); setRightTab("ai"); }} disabled={!hasDoc}><ShieldCheck size={18} /></RibbonButton>
        </Group>
        <p className={styles.ribbonNote}>Redaction is permanent: on export, each page with redactions is rebuilt as an image with those areas blacked out, including anything you added that touches them, so the hidden content is gone from the file.</p>
      </>
    ),
    ai: (
      <>
        <Group label="Assistant">
          <RibbonButton label="Chat with PDF" onClick={() => { setRight(true); setRightTab("chat"); }} disabled={!hasDoc}><MessageSquareText size={18} /></RibbonButton>
          <RibbonButton label="Open AI panel" onClick={() => { setRight(true); setRightTab("ai"); }} disabled={!hasDoc}><Sparkles size={18} /></RibbonButton>
        </Group>
        <p className={styles.ribbonNote}>Runs a local model in your browser after a one-time download you approve. Select text on a page and choose AI to rewrite, simplify or summarise it.</p>
      </>
    ),
    view: (
      <>
        <Group label="Zoom">
          <RibbonButton label="Zoom out" shortcut="⌘−" onClick={() => zoomStep(-1)} disabled={!hasDoc}><Minus size={18} /></RibbonButton>
          <RibbonButton label="Zoom in" shortcut="⌘+" onClick={() => zoomStep(1)} disabled={!hasDoc}><Plus size={18} /></RibbonButton>
          <RibbonButton label="Fit width" onClick={() => fit("width")} disabled={!hasDoc}><Maximize2 size={18} /></RibbonButton>
          <RibbonButton label="Fit page" onClick={() => fit("page")} disabled={!hasDoc}><Maximize2 size={18} /></RibbonButton>
        </Group>
        <Group label="Layout">
          <RibbonButton label="Single page" pressed={layout === "single"} onClick={() => setLayout("single")}><Square size={18} /></RibbonButton>
          <RibbonButton label="Two pages" pressed={layout === "double"} onClick={() => setLayout("double")}><PanelRight size={18} /></RibbonButton>
          {T("hand", "Pan", <Hand size={18} />, "H")}
        </Group>
        <Group label="Panels">
          <RibbonButton label="Pages panel" pressed={left} onClick={() => setLeft((v) => !v)}><PanelLeft size={18} /></RibbonButton>
          <RibbonButton label="Properties panel" pressed={right} onClick={() => setRight((v) => !v)}><PanelRight size={18} /></RibbonButton>
          <RibbonButton label="Comments" onClick={() => { setLeft(true); setLeftTab("comments"); }} disabled={!hasDoc}><MessageSquareText size={18} /></RibbonButton>
          <RibbonButton label="Full screen" onClick={toggleFullscreen}><Maximize2 size={18} /></RibbonButton>
        </Group>
        <Group label="Help">
          <RibbonButton label="All actions" shortcut="⌘K" onClick={() => setPalette(buildPalette())}><Search size={18} /></RibbonButton>
          <RibbonButton label="Shortcuts" shortcut="?" onClick={() => setShortcuts(true)}><Keyboard size={18} /></RibbonButton>
          <RibbonButton label="Theme" onClick={toggleTheme}><Moon size={18} /></RibbonButton>
        </Group>
      </>
    ),
  };

  // ---- ⌘K: everything Studio can do, searchable. Built when the palette opens, so it reflects the moment. ----
  function buildPalette() {
    const C = (id: string, label: string, group: string, run: () => void, o: Partial<Command> = {}): Command => ({ id, label, group, run, ...o });
    const toolCmd = (t: Tool, label: string, icon: React.ReactNode, shortcut?: string, keywords?: string) =>
      C(`tool-${t}`, label, "Tools", () => chooseTool(t), { icon, shortcut, keywords, disabled: !hasDoc || (readOnly && t !== "select" && t !== "hand") });
    const I = 16;
    const commands: Command[] = [
      C("open", "Open a PDF…", "Document", () => openRef.current?.click(), { icon: <FileUp size={I} />, shortcut: "⌘O", keywords: "load file browse" }),
      C("new", "Create a new PDF…", "Document", () => setCreating(true), { icon: <FilePlus2 size={I} />, keywords: "blank template new document" }),
      ...TEMPLATES.map((t) => C(`tpl-${t.id}`, `New from template: ${t.name}`, "Document", () => fromTemplate(t.id), { icon: <FilePlus2 size={I} />, keywords: `template start ${t.hint}` })),
      C("merge", "Merge another PDF into this one…", "Document", () => importRef.current?.click(), { icon: <Plus size={I} />, keywords: "combine import append join", disabled: !hasDoc }),
      C("imgpages", "Add images as new pages…", "Document", () => imagePagesRef.current?.click(), { icon: <ImageIcon size={I} />, keywords: "jpg png photos scans", disabled: !hasDoc }),
      C("export", "Export…", "Document", () => setExportPreset("pdf"), { icon: <Download size={I} />, shortcut: "⌘S", keywords: "save download", disabled: !hasDoc }),
      ...EXPORTS.map(([f, l]) => C(`export-${f}`, `Export as ${l}`, "Document", () => setExportPreset(f), { icon: <Download size={I} />, keywords: "convert save download", disabled: !hasDoc })),
      C("split", "Split into one PDF per page", "Document", () => setExportPreset("pdf-pages"), { icon: <Download size={I} />, keywords: "separate zip", disabled: !hasDoc }),
      C("protect", "Protect with a password…", "Document", () => setExportPreset("pdf"), { icon: <ShieldCheck size={I} />, keywords: "encrypt lock secure aes", disabled: !hasDoc }),
      C("metadata", "Remove metadata on export…", "Document", () => setExportPreset("pdf"), { icon: <ShieldCheck size={I} />, keywords: "privacy author clean", disabled: !hasDoc }),
      C("print", "Print or preview…", "Document", () => setExportPreset("pdf"), { icon: <Printer size={I} />, keywords: "paper", disabled: !hasDoc }),
      C("rename", "Rename document", "Document", () => document.getElementById("doc-name")?.focus(), { icon: <Type size={I} />, keywords: "title name", disabled: !hasDoc }),
      C("close", "Close document", "Document", closeDoc, { icon: <X size={I} />, disabled: !hasDoc }),
      C("lock", readOnly ? "Unlock the PDF (allow editing)" : "Lock the PDF (prevent editing)", "Document", toggleLock, { icon: readOnly ? <LockOpen size={I} /> : <Lock size={I} />, keywords: "lock unlock read only protect editing freeze", disabled: !hasDoc }),
      C("keep", keep ? "Stop keeping work on reload (this tab)" : "Keep work on reload (this tab)", "Document", () => void toggleKeep(), { icon: <ShieldCheck size={I} />, keywords: "session storage recover restore refresh crash autosave save" }),
      toolCmd("select", "Select", <MousePointer2 size={I} />, "V", "pointer move cursor"),
      toolCmd("hand", "Pan", <Hand size={I} />, "H", "scroll drag hand move view"),
      toolCmd("text", "Text box", <Type size={I} />, "T", "write type add text"),
      toolCmd("rect", "Rectangle", <Square size={I} />, "R", "box square shape"),
      toolCmd("ellipse", "Ellipse", <Circle size={I} />, "O", "circle oval shape"),
      toolCmd("polygon", "Shapes", <Shapes size={I} />, "S", "star triangle polygon diamond hexagon bubble"),
      toolCmd("line", "Line", <Slash size={I} />, "L", "rule stroke"),
      toolCmd("arrow", "Arrow", <MoveUpRight size={I} />, "A", "pointer callout"),
      toolCmd("ink", "Pen", <PenLine size={I} />, "P", "draw freehand sketch ink"),
      toolCmd("highlight", "Highlight area", <Highlighter size={I} />, undefined, "marker"),
      toolCmd("eraser", "Eraser", <Eraser size={I} />, undefined, "erase drawing"),
      toolCmd("note", "Sticky note", <StickyNote size={I} />, "N", "comment annotation"),
      toolCmd("redact", "Redact area", <EyeOff size={I} />, undefined, "black out hide remove censor"),
      C("image", "Insert image…", "Insert", () => imageRef.current?.click(), { icon: <ImageIcon size={I} />, keywords: "picture photo png jpg logo", disabled: !hasDoc }),
      C("signature", "Add signature…", "Insert", () => setSigning(true), { icon: <Signature size={I} />, keywords: "sign autograph initials", disabled: !hasDoc }),
      C("voice", "Voice typing (speech to text)", "Insert", () => openVoiceTyping(), { icon: <Mic size={I} />, keywords: "dictate dictation speak talk microphone mic speech voice", disabled: !hasDoc }),
      C("video", "Insert video…", "Insert", () => videoRef.current?.click(), { icon: <Film size={I} />, keywords: "movie clip mp4 attachment", disabled: !hasDoc }),
      ...TEXT_PRESETS.map((x, i) => C(`preset-${i}`, `Insert ${x.name.toLowerCase()}`, "Insert", () => applyPreset(i, current), { icon: <Type size={I} />, keywords: "text heading style typography", disabled: !hasDoc })),
      ...POLYGONS.map(([k, l]) => C(`shape-${k}`, `Draw a ${l.toLowerCase()}`, "Insert", () => { setToolStyle((st) => ({ ...st, polygon: k })); setTool("polygon"); }, { icon: <Shapes size={I} />, keywords: "shape", disabled: !hasDoc })),
      ...STAMPS.map((x) => C(`stamp-${x}`, `Stamp: ${titleCase(x)}`, "Insert", () => stamp(x), { icon: <Stamp size={I} />, keywords: "stamp mark status", disabled: !page })),
      C("blank", "Insert a blank page", "Pages", () => insertPages(current + 1, [blankPage(...(page ? [visualSize(page).w, visualSize(page).h] as [number, number] : []))]), { icon: <FilePlus2 size={I} />, keywords: "add new page", disabled: !hasDoc }),
      C("rotl", "Rotate page left", "Pages", () => rotatePages(targets, -90), { icon: <RotateCcw size={I} />, keywords: "turn", disabled: !targets.length }),
      C("rotr", "Rotate page right", "Pages", () => rotatePages(targets, 90), { icon: <RotateCw size={I} />, keywords: "turn", disabled: !targets.length }),
      C("duppage", "Duplicate page", "Pages", () => duplicatePages(targets), { icon: <Copy size={I} />, keywords: "copy page", disabled: !targets.length }),
      C("delpage", "Delete page", "Pages", () => deletePages(targets), { icon: <Trash2 size={I} />, keywords: "remove page", disabled: !targets.length || targets.length >= pages.length }),
      C("numbers", "Add page numbers", "Pages", () => stampAll("numbers"), { icon: <Hash size={I} />, keywords: "numbering footer", disabled: !hasDoc }),
      C("watermark", "Add a watermark…", "Pages", () => stampAll("watermark", prompt("Watermark text", "CONFIDENTIAL") ?? ""), { icon: <Type size={I} />, keywords: "confidential draft", disabled: !hasDoc }),
      C("header", "Add a header…", "Pages", () => { const t = prompt("Header text"); if (t) stampAll("header", t); }, { icon: <Type size={I} />, disabled: !hasDoc }),
      C("footer", "Add a footer…", "Pages", () => { const t = prompt("Footer text"); if (t) stampAll("footer", t); }, { icon: <Type size={I} />, disabled: !hasDoc }),
      C("first", "Go to the first page", "Pages", () => goTo(0), { icon: <ArrowRight size={I} />, disabled: !hasDoc }),
      C("last", "Go to the last page", "Pages", () => goTo(pages.length - 1), { icon: <ArrowRight size={I} />, disabled: !hasDoc }),
      C("undo", "Undo", "Edit", undo, { icon: <Undo2 size={I} />, shortcut: "⌘Z", disabled: !canUndo() }),
      C("redo", "Redo", "Edit", redo, { icon: <Redo2 size={I} />, shortcut: "⇧⌘Z", disabled: !canRedo() }),
      C("dup", "Duplicate selection", "Edit", () => duplicateObjects(selection), { icon: <Copy size={I} />, shortcut: "⌘D", disabled: !selection.length }),
      C("del", "Delete selection", "Edit", () => deleteObjects(selection), { icon: <Trash2 size={I} />, shortcut: "Del", disabled: !selection.length }),
      C("all", "Select everything on this page", "Edit", selectAllOnPage, { icon: <MousePointer2 size={I} />, shortcut: "⌘A", disabled: !page }),
      C("front", "Bring to front", "Edit", () => reorderObjects(selection, "front"), { icon: <ArrowUpToLine size={I} />, keywords: "order layer", disabled: !selection.length }),
      C("back", "Send to back", "Edit", () => reorderObjects(selection, "back"), { icon: <ArrowDownToLine size={I} />, keywords: "order layer", disabled: !selection.length }),
      C("group", "Group", "Edit", () => groupObjects(selection), { icon: <GroupIcon size={I} />, disabled: selection.length < 2 }),
      C("ungroup", "Ungroup", "Edit", () => ungroupObjects(selection), { icon: <Ungroup size={I} />, disabled: !selection.length }),
      ...(["left", "center", "right"] as const).map((a) => C(`align-${a}`, `Align ${a}`, "Edit", () => align(a), { icon: a === "left" ? <AlignLeft size={I} /> : a === "center" ? <AlignCenter size={I} /> : <AlignRight size={I} />, disabled: !selection.length || !page })),
      C("find", "Find and replace", "Edit", openFind, { icon: <ScanSearch size={I} />, shortcut: "⌘F", keywords: "search", disabled: !hasDoc }),
      C("zin", "Zoom in", "View", () => zoomStep(1), { icon: <Plus size={I} />, shortcut: "⌘+", disabled: !hasDoc }),
      C("zout", "Zoom out", "View", () => zoomStep(-1), { icon: <Minus size={I} />, shortcut: "⌘−", disabled: !hasDoc }),
      C("z100", "Actual size (100%)", "View", () => setZoomPref(1), { icon: <Maximize2 size={I} />, disabled: !hasDoc }),
      C("fitw", "Fit width", "View", () => fit("width"), { icon: <Maximize2 size={I} />, disabled: !hasDoc }),
      C("fitp", "Fit page", "View", () => fit("page"), { icon: <Maximize2 size={I} />, disabled: !hasDoc }),
      C("single", "Single-page layout", "View", () => setLayout("single"), { icon: <Square size={I} />, disabled: !hasDoc }),
      C("double", "Two-page layout", "View", () => setLayout("double"), { icon: <PanelRight size={I} />, keywords: "spread side by side", disabled: !hasDoc }),
      C("leftp", left ? "Hide pages panel" : "Show pages panel", "View", () => setLeft((v) => !v), { icon: <PanelLeft size={I} />, keywords: "thumbnails sidebar", disabled: !hasDoc }),
      C("rightp", right ? "Hide properties panel" : "Show properties panel", "View", () => setRight((v) => !v), { icon: <PanelRight size={I} />, keywords: "inspector sidebar", disabled: !hasDoc }),
      C("comments", "Show comments and marks", "View", () => { setLeft(true); setLeftTab("comments"); }, { icon: <MessageSquareText size={I} />, keywords: "notes annotations review", disabled: !hasDoc }),
      C("ribbon", collapsed ? "Show the ribbon" : "Hide the ribbon", "View", () => setCollapsed((c) => !c), { icon: collapsed ? <ChevronDown size={I} /> : <ChevronUp size={I} />, keywords: "toolbar more space" }),
      C("fullscreen", "Full screen", "View", toggleFullscreen, { icon: <Maximize2 size={I} />, keywords: "focus" }),
      C("theme", "Switch between light and dark", "View", toggleTheme, { icon: <Moon size={I} />, keywords: "dark mode night appearance theme" }),
      C("chat", "Chat with this document", "AI and privacy", () => { setRight(true); setRightTab("chat"); }, { icon: <MessageSquareText size={I} />, keywords: "ask question answer chatbot qa talk", disabled: !hasDoc }),
      C("ai", "Open the AI assistant", "AI and privacy", () => { setRight(true); setRightTab("ai"); }, { icon: <Sparkles size={I} />, keywords: "summarise summarize rewrite simplify grammar", disabled: !hasDoc }),
      C("pii", "Find personal data", "AI and privacy", () => { setRight(true); setRightTab("ai"); }, { icon: <ShieldCheck size={I} />, keywords: "privacy email phone scan", disabled: !hasDoc }),
      C("shortcuts", "Keyboard shortcuts", "Help", () => setShortcuts(true), { icon: <Keyboard size={I} />, shortcut: "?" }),
    ];
    // Typed answers: "page 3" or "150%".
    const instant = (q: string): Command[] => {
      const out: Command[] = [];
      const pg = q.match(/^\s*(?:go\s*to\s*)?(?:page|p\.?)?\s*(\d{1,4})\s*$/i);
      if (pg && hasDoc) {
        const n = Number(pg[1]);
        if (n >= 1 && n <= pages.length) out.push(C(`goto-${n}`, `Go to page ${n}`, "Pages", () => goTo(n - 1), { icon: <ArrowRight size={I} /> }));
      }
      const zm = q.match(/^\s*(?:zoom\s*(?:to\s*)?)?(\d{2,3})\s*%\s*$/i);
      if (zm && hasDoc) {
        const n = Number(zm[1]);
        if (n >= 25 && n <= 400) out.push(C(`zoom-${n}`, `Zoom to ${n}%`, "View", () => setZoomPref(n / 100), { icon: <Maximize2 size={I} /> }));
      }
      return out;
    };
    return { commands, extra: instant };
  }
  const paletteRef = useRef(buildPalette);
  useEffect(() => {
    paletteRef.current = buildPalette;
  });
  const quick: QuickAction[] = [
    { label: "Add text", icon: <Type size={18} />, run: () => { setTool("text"); setStatus("Click on the page where the text should go"); } },
    { label: "Add image", icon: <ImageIcon size={18} />, run: () => imageRef.current?.click() },
    { label: "Add signature", icon: <Signature size={18} />, run: () => setSigning(true) },
    { label: "Add comment", icon: <StickyNote size={18} />, run: () => { setTool("note"); setStatus("Click on the page to pin a comment"); } },
    { label: "Number pages", icon: <Hash size={18} />, run: () => stampAll("numbers") },
    { label: "Find in document", icon: <ScanSearch size={18} />, run: openFind },
  ];

  return (
    <div ref={shellRef} className={styles.shell}>
      <header className={styles.top}>
        <Link href="/" className={styles.brand} aria-label="PlayPDF home">
          <LogoMark size={26} />
          <span>Studio</span>
        </Link>
        <NewMenu
          onOpen={() => { if (confirmReplace()) openRef.current?.click(); }}
          onCreate={() => setCreating(true)}
          onTemplate={fromTemplate}
        />
        <span className={styles.topRule} aria-hidden="true" />
        <div className={styles.docMeta}>
          <label className="visually-hidden" htmlFor="doc-name">Document name</label>
          <input id="doc-name" className={styles.docName} value={name} onChange={(e) => setName(e.target.value)} disabled={!hasDoc} />
          {dirty ? (
            <span className={styles.dirty} title="Changes not exported yet">Unsaved changes</span>
          ) : (
            <span className={styles.local} title="Documents are processed in this browser and never uploaded">
              <ShieldCheck size={14} aria-hidden="true" /> <span>On this device</span>
            </span>
          )}
        </div>
        {hasDoc && (
          <button
            key={lockFlash}
            type="button"
            className={styles.lockBtn}
            data-locked={readOnly || undefined}
            data-flash={lockFlash > 0 || undefined}
            aria-pressed={readOnly}
            aria-label={readOnly ? "Locked" : "Unlocked"}
            onClick={toggleLock}
            title={readOnly ? "Locked: viewing only. Click to unlock and edit." : "Unlocked: you can edit. Click to lock against changes."}
          >
            {readOnly ? <Lock size={15} aria-hidden="true" /> : <LockOpen size={15} aria-hidden="true" />}
            <span className={styles.lockLabel}>{readOnly ? "Locked" : "Unlocked"}</span>
          </button>
        )}
        <button type="button" className={styles.searchBtn} onClick={() => setPalette(buildPalette())} aria-keyshortcuts="Meta+K Control+K">
          <Search size={16} aria-hidden="true" />
          <span className={styles.searchLabel}>Search tools and actions</span>
          <kbd className={styles.kbd} aria-hidden="true">⌘K</kbd>
        </button>
        <div className={styles.topActions}>
          {hasDoc && !readOnly && (
            <button type="button" className={styles.voiceTop} aria-label="Voice typing" onPointerDown={(e) => e.preventDefault()} onClick={() => openVoiceTyping()} title="Voice typing: talk and it types">
              <Mic size={16} aria-hidden="true" /> <span className={styles.voiceTopLabel}>Voice typing</span>
            </button>
          )}
          <span className={styles.wideOnly}>
            <IconButton label="Undo" onClick={undo} disabled={!canUndo()}><Undo2 size={18} /></IconButton>
            <IconButton label="Redo" onClick={redo} disabled={!canRedo()}><Redo2 size={18} /></IconButton>
            <IconButton label="Keyboard shortcuts" onClick={() => setShortcuts(true)}><Keyboard size={18} /></IconButton>
          </span>
          <IconButton label={left ? "Hide pages panel" : "Show pages panel"} onClick={() => setLeft((v) => !v)} pressed={left}><PanelLeft size={18} /></IconButton>
          <IconButton label={right ? "Hide properties panel" : "Show properties panel"} onClick={() => setRight((v) => !v)} pressed={right}><PanelRight size={18} /></IconButton>
          <ThemeToggle />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setExportPreset("pdf")} disabled={!hasDoc}>
            <Download size={16} aria-hidden="true" /> <span className={styles.exportLabel}>Export</span>
          </button>
        </div>
      </header>

      <nav className={styles.ribbon} aria-label="Editor tools" data-collapsed={collapsed || undefined}>
        <div className={styles.tabRow}>
          <div className={styles.tabs} role="tablist" aria-label="Ribbon tabs">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls="ribbon-panel" aria-selected={tab === id} className={styles.tab} onClick={() => { setTab(id); setCollapsed(false); }}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" className={styles.collapse} onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed} aria-controls="ribbon-panel" title={collapsed ? "Show the ribbon" : "Hide the ribbon"}>
            {collapsed ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
            <span className="visually-hidden">{collapsed ? "Show the ribbon" : "Hide the ribbon"}</span>
          </button>
        </div>
        <div id="ribbon-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className={styles.ribbonPanel} hidden={collapsed}>
          {ribbon[tab]}
        </div>
      </nav>

      <div className={styles.body}>
        {left && hasDoc && (
          <aside className={styles.left} aria-label="Pages and navigation">
            <LeftPanel onGoTo={goTo} currentPage={current} tab={leftTab} setTab={setLeftTab} />
          </aside>
        )}
        <main id="main" className={styles.center} data-has-doc={hasDoc || undefined}>
          {hasDoc && <ToolDock tool={tool} setTool={chooseTool} locked={readOnly} onImage={() => imageRef.current?.click()} onSign={() => setSigning(true)} onVoice={() => openVoiceTyping()} />}
          {hasDoc ? (
            <Canvas zoom={zoom} tool={tool} toolStyle={toolStyle} layout={layout} scrollRef={scrollRef} onToolDone={() => setTool("select")} onCurrentPage={setCurrent} onNotice={(text, error) => { setStatus(text); setToast({ text, icon: error ? "error" : undefined }); }} onAskAi={(t) => { setAiText(t); setRight(true); setRightTab("ai"); }} />
          ) : restoring ? (
            <p className={styles.restoring} role="status">
              <span className={styles.restoringDot} aria-hidden="true" /> Restoring your work…
            </p>
          ) : (
            <Welcome onOpen={(f) => void open(f)} onCreate={() => setCreating(true)} onTemplate={fromTemplate} busy={busy} />
          )}
          {locked && <UnlockPrompt name={locked.name} onSubmit={(pw) => void open(locked, pw)} onCancel={() => setLocked(null)} error={error} />}
        </main>
        {right && hasDoc && (
          <aside className={styles.right} aria-label="Properties" data-wide={rightTab === "chat" ? (chatWide ? "xl" : "on") : undefined}>
            <RightPanel tab={rightTab} setTab={setRightTab} currentPage={current} aiText={aiText} quick={quick} onGoTo={goTo} chatWide={chatWide} onChatWide={setChatWide} />
          </aside>
        )}
      </div>

      <footer className={styles.status}>
        <span className={styles.pageNav}>
          <IconButton label="Previous page" onClick={() => goTo(Math.max(0, current - 1))} disabled={current <= 0}><ArrowRight size={16} style={{ transform: "rotate(180deg)" }} /></IconButton>
          <span className="num" aria-live="polite">{hasDoc ? `Page ${current + 1} of ${pages.length}` : "No document"}</span>
          <IconButton label="Next page" onClick={() => goTo(Math.min(pages.length - 1, current + 1))} disabled={current >= pages.length - 1}><ArrowRight size={16} /></IconButton>
        </span>
        {page && <span className={`num ${styles.hideSm}`}>{Math.round((visualSize(page).w / 72) * 25.4)} × {Math.round((visualSize(page).h / 72) * 25.4)} mm</span>}
        <span className={styles.statusMsg} role="status">{error ? <span className={styles.err}>{error}</span> : status}</span>
        <span className={styles.zoom}>
          <IconButton label="Zoom out" onClick={() => zoomStep(-1)} disabled={!hasDoc}><Minus size={16} /></IconButton>
          <span className="num">{Math.round(zoom * 100)}%</span>
          <IconButton label="Zoom in" onClick={() => zoomStep(1)} disabled={!hasDoc}><Plus size={16} /></IconButton>
          <button type="button" className={`btn btn-quiet btn-sm ${styles.hideSm}`} onClick={() => fit("width")} disabled={!hasDoc}>Fit width</button>
          <button type="button" className={`btn btn-quiet btn-sm ${styles.hideSm}`} onClick={() => fit("page")} disabled={!hasDoc}>Fit page</button>
        </span>
      </footer>

      <input ref={openRef} type="file" accept="application/pdf,.pdf" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void open(f); }} />
      <input ref={importRef} type="file" accept="application/pdf,.pdf" multiple className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; if (f.length) void importPdf(f); }} />
      <input ref={imageRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void insertImage(f); }} />
      <input ref={videoRef} type="file" accept="video/mp4,video/webm,video/quicktime,video/*" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void insertVideo(f, current).then(() => setStatus("Video added. It's embedded as an attachment; the page shows its poster frame."), fail); }} />
      <input ref={imagePagesRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; if (f.length) void imagesAsPages(f); }} />

      {editingPdfPage && <EditPdfText pageId={editingPdfPage} autoStart={editingPdfDirect} onClose={() => { setEditingPdfPage(null); setEditingPdfDirect(false); }} onDone={(count, flattened) => {
        setEditingPdfPage(null); setEditingPdfDirect(false); setTool("select");
        setStatus(`${count} text boxes are editable. Double-click text to change it.${flattened ? " Comments, highlights and form fields on those pages are now part of the page (Undo brings them back)." : ""}`);
      }} />}
      {creating && <NewDocDialog onClose={() => setCreating(false)} onCreated={(t) => { setCreating(false); setTab("insert"); freshStart(t); }} />}
      {exportPreset && <ExportDialog preset={exportPreset} onClose={() => setExportPreset(null)} />}
      {palette && <CommandPalette commands={palette.commands} extra={palette.extra} onClose={() => setPalette(null)} />}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} />}
      {toast && (
        <p className={styles.toast} role={toast.icon === "error" ? "alert" : "status"} data-kind={toast.icon}>
          {toast.icon === "lock" && <Lock size={14} aria-hidden="true" />} {toast.text}
        </p>
      )}
      {hasDoc && <VoiceHost onNewText={addSpokenText} onUpdateText={updateSpokenText} />}
      {signing && <SignatureDialog onClose={() => setSigning(false)} onInsert={(f) => { setSigning(false); void insertImage(f, true); }} />}
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.group} role="group" aria-label={label}>
      <div className={styles.groupItems}>{children}</div>
      <span className={styles.groupLabel} aria-hidden="true">{label}</span>
    </div>
  );
}

function RibbonButton({ label, onClick, disabled, pressed, shortcut, children }: { label: string; onClick: () => void; disabled?: boolean; pressed?: boolean; shortcut?: string; children: React.ReactNode }) {
  return (
    <button type="button" className={styles.rbtn} onClick={onClick} disabled={disabled} aria-pressed={pressed} title={shortcut ? `${label} (${shortcut})` : label} aria-keyshortcuts={shortcut?.replace("⌘", "Meta+").replace("⇧", "Shift+")}>
      <span aria-hidden="true">{children}</span>
      <span className={styles.rlabel}>{label}</span>
    </button>
  );
}

function IconButton({ label, onClick, disabled, pressed, children }: { label: string; onClick: () => void; disabled?: boolean; pressed?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" className="icon-btn icon-btn-sm" onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={pressed}>
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

function StyleControls({ style, onChange }: { style: ToolStyle; onChange: (s: ToolStyle) => void }) {
  return (
    <div className={styles.group} role="group" aria-label="Style for new shapes">
      <div className={styles.groupItems}>
        <label className={styles.swatch}>
          <span>Colour</span>
          <input type="color" value={style.stroke} onChange={(e) => onChange({ ...style, stroke: e.target.value })} />
        </label>
        <label className={styles.swatch}>
          <span>Fill</span>
          <input type="color" value={style.fill ?? "#ffffff"} onChange={(e) => onChange({ ...style, fill: e.target.value })} />
        </label>
        <label className={styles.swatch}>
          <span>Highlight</span>
          <input type="color" value={style.highlight} onChange={(e) => onChange({ ...style, highlight: e.target.value })} />
        </label>
        <label className={styles.swatch}>
          <span>Width</span>
          <select value={style.strokeWidth} onChange={(e) => onChange({ ...style, strokeWidth: Number(e.target.value) })}>
            {[1, 2, 3, 5, 8].map((n) => <option key={n} value={n}>{n} pt</option>)}
          </select>
        </label>
        <label className={styles.swatch}>
          <span>Dashed</span>
          <input type="checkbox" checked={style.dashed} onChange={(e) => onChange({ ...style, dashed: e.target.checked })} />
        </label>
      </div>
      <span className={styles.groupLabel} aria-hidden="true">Style</span>
    </div>
  );
}

const CAN = [
  "Open a PDF, or start a blank document, and work on it in one place",
  "Reload by accident and carry on: your work is kept in this tab (files encrypted on this device) until you close it",
  "Sign with a signature you draw, type or upload, and find any action with ⌘K",
  "Click anywhere on a blank page and write, Medium-style: + inserts headings, quotes, lists, dividers, images, videos and shapes",
  "Style text in nine fonts (embedded, so the PDF matches the screen) with presets, size, colour, alignment, letter and line spacing, and links",
  "Live spell check as you type, with suggestions; an optional small on-device model ranks them for your sentence",
  "Create new PDFs from templates (title page, notes, letter, slides, poster) in A4, Letter, A5, square or 16:9",
  "Insert images, videos (embedded as attachments with a poster frame), rectangles, ellipses, stars, polygons, speech bubbles, lines, arrows and freehand drawings; move, resize, rotate, layer, group and align them",
  "Select the PDF's own text to copy it, highlight, underline or strike it through",
  "Convert an uploaded page’s existing text into editable text boxes; artwork becomes a text-free background and fonts may be approximated",
  "Add sticky-note comments that open in any PDF reader",
  "Redact permanently: marked pages are rebuilt so the hidden content is removed from the file",
  "Reorder, rotate, duplicate, delete and insert pages; merge other PDFs; turn images into pages",
  "Add page numbers, headers, footers and watermarks as editable text",
  "Find text across the document and replace text in boxes you've added",
  "Export to PDF (with optional password, compression and metadata removal), one PDF per page, JPG, PNG, text, Markdown or JSON",
  "Optional local AI: rewrite, simplify, shorten or summarise selected text after a one-time model download",
];

const CANNOT = [
  "Guarantee an exact font or layout match when converting existing PDF text. Complex text may need manual adjustment",
  "Reflow a PDF into a Word-like editor. This is planned, but not available yet",
  "Read scanned pages as text (OCR isn't available yet)",
  "Export to Word, Excel or PowerPoint",
];


function Welcome({ onOpen, onCreate, onTemplate, busy }: { onOpen: (f: File) => void; onCreate: () => void; onTemplate: (t: TemplateKey) => void; busy: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className={styles.welcomeWrap}>
      <div className={styles.welcomeHero}>
        <div
          className={styles.welcome}
          data-over={over || undefined}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onOpen(f); }}
        >
          <p className={styles.welcomeBadge}><ShieldCheck size={14} aria-hidden="true" /> Private by design · runs in your browser</p>
          <h1 className={styles.welcomeTitle}>PlayPDF Studio</h1>
          <p className="lead">Open a PDF to edit, sign and annotate it, or create a new one from scratch, all on this device.</p>
          <div className={styles.welcomeActions}>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => ref.current?.click()} disabled={busy}>
              <FileUp size={18} aria-hidden="true" /> {busy ? "Opening…" : "Open PDF"}
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={onCreate} disabled={busy}>
              <FilePlus2 size={18} aria-hidden="true" /> Create a PDF
            </button>
          </div>
          <p className="field-hint">Or drop a PDF here. Nothing is uploaded, and your work stays in this tab even if you reload.</p>
          <ul className={styles.featureChips} aria-label="What you can do in Studio">
            {["Edit with text, images and shapes", "Sign", "Comment and highlight", "Redact", "Organize pages", "Export to 7 formats", "Local AI"].map((f) => <li key={f}>{f}</li>)}
          </ul>
          <section className={styles.welcomeCreate} aria-labelledby="start-from">
            <h2 id="start-from" className={styles.createTitle}>Start from a template</h2>
            <div className={styles.quickTemplates}>
              {TEMPLATES.map((x) => (
                <button key={x.id} type="button" className={styles.template} onClick={() => onTemplate(x.id)} disabled={busy} title={x.hint}>
                  <TemplateArt id={x.id} />
                  <span className={styles.tplName}>{x.name}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
      <section className={styles.about} aria-labelledby="about-studio">
        <h2 id="about-studio" className={styles.aboutTitle}>A private PDF editor that runs in your browser</h2>
        <div className={styles.aboutCols}>
          <div>
            <h3>What you can do</h3>
            <ul>{CAN.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
          <div>
            <h3>Not yet possible</h3>
            <ul>{CANNOT.map((c) => <li key={c}>{c}</li>)}</ul>
            <p>Prefer a single task? Every <Link href="/dashboard/">individual tool</Link> is still available on its own page.</p>
          </div>
        </div>
      </section>
      <input ref={ref} type="file" accept="application/pdf,.pdf" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onOpen(f); }} />
    </div>
  );
}

function UnlockPrompt({ name, onSubmit, onCancel, error }: { name: string; onSubmit: (pw: string) => void; onCancel: () => void; error: string | null }) {
  const [pw, setPw] = useState("");
  const id = useId();
  const box = useRef<HTMLFormElement>(null);
  useModal(box);
  return (
    <div className={styles.dialogBackdrop}>
      <form ref={box} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} onSubmit={(e) => { e.preventDefault(); onSubmit(pw); setPw(""); }} onKeyDown={(e) => e.key === "Escape" && onCancel()}>
        <h2 id={`${id}-t`} className={styles.dialogTitle}>“{name}” is password-protected</h2>
        <p className="field-hint">Enter its password to open it here. The password stays on this device and isn&apos;t stored.</p>
        <label htmlFor={`${id}-p`} className="field-label">Password</label>
        <input id={`${id}-p`} type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus autoComplete="current-password" />
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className={styles.dialogActions}>
          <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={!pw}>Open</button>
        </div>
      </form>
    </div>
  );
}


export type { ToolError };
