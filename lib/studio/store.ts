// Studio session store: immutable state snapshots with a bounded undo history.
// One user action = one transaction = one undo step. Large binaries (source
// PDFs, images) live in `assets`, outside React state and outside history.
import { useSyncExternalStore } from "react";
import type { StudioObject, StudioPage, StudioState } from "./types";

const HISTORY_LIMIT = 100;

let seq = 0;
export const uid = (p = "o") => `${p}${Date.now().toString(36)}${(++seq).toString(36)}`;

export const EMPTY: StudioState = { name: "Untitled document", sources: [], pages: [], objects: [], selection: [], selectedPages: [], dirty: false };

/** Binary assets: source PDF bytes and image bytes, keyed by id. */
export const assets = new Map<string, { bytes: Uint8Array; mime: string; url?: string }>();

let state: StudioState = EMPTY;
let past: StudioState[] = [];
let future: StudioState[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function getState() {
  return state;
}

const blockedListeners = new Set<() => void>();
/** Called when an edit is refused because the document is locked. */
export function onBlockedEdit(l: () => void): () => void {
  blockedListeners.add(l);
  return () => {
    blockedListeners.delete(l);
  };
}
/** A locked document only allows changes to what's selected. */
const changesContent = (a: StudioState, b: StudioState) => a.pages !== b.pages || a.objects !== b.objects || a.sources !== b.sources || a.name !== b.name;

/** Applies a change as one undoable step. Selection-only changes skip history. */
export function commit(fn: (s: StudioState) => StudioState, opts: { history?: boolean } = {}) {
  const next = fn(state);
  if (next === state) return;
  if (state.locked && changesContent(state, next)) {
    blockedListeners.forEach((l) => l());
    return;
  }
  if (opts.history !== false) {
    past.push(state);
    if (past.length > HISTORY_LIMIT) past = past.slice(-HISTORY_LIMIT);
    future = [];
    state = { ...next, dirty: true };
  } else {
    state = next;
  }
  emit();
}

let txnStart: StudioState | null = null;

/** Starts a gesture (e.g. a drag): live updates skip history until `endTransaction`. */
export function beginTransaction() {
  txnStart = state;
}

/** Ends a gesture as a single undo step, if anything changed. */
export function endTransaction() {
  if (txnStart && txnStart.objects !== state.objects) {
    past.push(txnStart);
    if (past.length > HISTORY_LIMIT) past = past.slice(-HISTORY_LIMIT);
    future = [];
    state = { ...state, dirty: true };
    emit();
  }
  txnStart = null;
}

export function undo() {
  if (state.locked) return void blockedListeners.forEach((l) => l());
  const prev = past.pop();
  if (!prev) return;
  future.push(state);
  state = { ...prev, selection: prev.selection.filter((id) => prev.objects.some((o) => o.id === id)) };
  emit();
}

export function redo() {
  if (state.locked) return void blockedListeners.forEach((l) => l());
  const next = future.pop();
  if (!next) return;
  past.push(state);
  state = next;
  emit();
}

export function canUndo() {
  return past.length > 0;
}
export function canRedo() {
  return future.length > 0;
}

/** Replaces the whole session (open/new/close). Clears history and releases assets. */
export function reset(next: StudioState = EMPTY, keep: string[] = []) {
  for (const [id, a] of assets) {
    if (keep.includes(id)) continue;
    if (a.url) URL.revokeObjectURL(a.url);
    assets.delete(id);
  }
  past = [];
  future = [];
  state = next;
  emit();
}

/** Locks or unlocks the document. Locking also clears the selection (nothing to edit). */
export function setLocked(locked: boolean) {
  state = { ...state, locked, selection: locked ? [] : state.selection };
  emit();
}

export function markSaved() {
  state = { ...state, dirty: false };
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Calls `l` after every change to the session (used to keep work across reloads). */
export function subscribeStudio(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStudio<T>(select: (s: StudioState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(EMPTY));
}

/* ---------------------------------------------------------- commands */

export const updateObjects = (ids: string[], patch: (o: StudioObject) => Partial<StudioObject>, history = true) =>
  commit((s) => ({ ...s, objects: s.objects.map((o) => (ids.includes(o.id) ? ({ ...o, ...patch(o) } as StudioObject) : o)) }), { history });

export const addObjects = (objs: StudioObject[]) =>
  commit((s) => ({ ...s, objects: [...s.objects, ...objs], selection: objs.map((o) => o.id) }));

export const deleteObjects = (ids: string[]) =>
  commit((s) => ({ ...s, objects: s.objects.filter((o) => !ids.includes(o.id)), selection: [] }));

export const select = (ids: string[]) => commit((s) => ({ ...s, selection: ids }), { history: false });

export const selectPages = (ids: string[]) => commit((s) => ({ ...s, selectedPages: ids }), { history: false });

/** Moves objects within the stacking order (later = on top). */
export const reorderObjects = (ids: string[], where: "front" | "back" | "forward" | "backward") =>
  commit((s) => {
    const objs = s.objects.slice();
    if (where === "front" || where === "back") {
      const moving = objs.filter((o) => ids.includes(o.id));
      const rest = objs.filter((o) => !ids.includes(o.id));
      return { ...s, objects: where === "front" ? [...rest, ...moving] : [...moving, ...rest] };
    }
    const step = where === "forward" ? 1 : -1;
    const order = where === "forward" ? [...objs.keys()].reverse() : [...objs.keys()];
    for (const i of order) {
      if (!ids.includes(objs[i].id)) continue;
      const j = i + step;
      if (j < 0 || j >= objs.length || ids.includes(objs[j].id)) continue;
      [objs[i], objs[j]] = [objs[j], objs[i]];
    }
    return { ...s, objects: objs };
  });

export const groupObjects = (ids: string[]) => {
  const g = uid("g");
  updateObjects(ids, () => ({ group: g }));
};
export const ungroupObjects = (ids: string[]) => updateObjects(ids, () => ({ group: undefined }));

/* ---------------------------------------------------------- pages */

export const movePage = (id: string, to: number) =>
  commit((s) => {
    const pages = s.pages.slice();
    const from = pages.findIndex((p) => p.id === id);
    if (from < 0 || to < 0 || to >= pages.length || from === to) return s;
    const [p] = pages.splice(from, 1);
    pages.splice(to, 0, p);
    return { ...s, pages };
  });

/** Rotates pages and carries their objects so they stay where they appear. */
export const rotatePages = (ids: string[], delta: 90 | -90) =>
  commit((s) => {
    const pages = s.pages.map((p) => {
      if (!ids.includes(p.id)) return p;
      return { ...p, rotation: ((((p.rotation + delta) % 360) + 360) % 360) as StudioPage["rotation"] };
    });
    const objects = s.objects.map((o) => {
      const page = s.pages.find((p) => p.id === o.pageId);
      if (!page || !ids.includes(page.id)) return o;
      const vw = (page.baseRotation + page.rotation) % 180 ? page.height : page.width;
      const vh = (page.baseRotation + page.rotation) % 180 ? page.width : page.height;
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      // Clockwise 90°: (x, y) -> (vh - y, x); anticlockwise: (x, y) -> (y, vw - x).
      const [nx, ny] = delta === 90 ? [vh - cy, cx] : [cy, vw - cx];
      return { ...o, x: nx - o.w / 2, y: ny - o.h / 2, rotation: (o.rotation + delta + 360) % 360 } as StudioObject;
    });
    return { ...s, pages, objects };
  });

export const duplicatePages = (ids: string[]) =>
  commit((s) => {
    const pages: StudioPage[] = [];
    const objects = s.objects.slice();
    for (const p of s.pages) {
      pages.push(p);
      if (!ids.includes(p.id)) continue;
      const copy = { ...p, id: uid("p") };
      pages.push(copy);
      for (const o of s.objects) if (o.pageId === p.id) objects.push({ ...o, id: uid(), pageId: copy.id, group: undefined });
    }
    return { ...s, pages, objects };
  });

export const deletePages = (ids: string[]) =>
  commit((s) => {
    if (ids.length >= s.pages.length) return s;
    return {
      ...s,
      pages: s.pages.filter((p) => !ids.includes(p.id)),
      objects: s.objects.filter((o) => !ids.includes(o.pageId)),
      selectedPages: [],
      selection: [],
    };
  });

export const insertPages = (at: number, newPages: StudioPage[]) =>
  commit((s) => {
    const pages = s.pages.slice();
    pages.splice(Math.max(0, Math.min(at, pages.length)), 0, ...newPages);
    return { ...s, pages, selectedPages: newPages.map((p) => p.id) };
  });

export const setName = (name: string) => commit((s) => ({ ...s, name }), { history: false });
