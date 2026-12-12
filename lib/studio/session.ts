// Keeps Studio's work alive if this tab reloads or crashes, on this device only.
//
// - The document state (pages, objects, names) is saved in this tab's
//   sessionStorage, which the browser clears when the tab closes.
// - File bytes (PDFs, images, videos) are too big for sessionStorage, so they
//   go into IndexedDB, encrypted with AES-GCM under a random key that exists
//   only in this tab's sessionStorage. Once the tab closes, the key is gone and
//   anything left behind can't be read; later visits delete it.
//
// Nothing here ever touches the network.
import { assets, getState, reset, subscribeStudio } from "./store";
import type { StudioState } from "./types";

const KEY = "playpdf-studio-session";
const OPT_OUT = "playpdf-studio-keep";
const DB_NAME = "playpdf-studio";
const STORE = "blobs";
/** Files from tabs that haven't checked in for this long are deleted. */
const STALE_MS = 12 * 60 * 60 * 1000;
const HEARTBEAT_MS = 60 * 1000;

type SavedState = Pick<StudioState, "name" | "sources" | "pages" | "objects" | "dirty" | "locked">;
interface Saved {
  v: 1;
  id: string;
  key: string;
  /** Null when the state was too big for sessionStorage and sits (encrypted) with the files. */
  state: SavedState | null;
  assets: { id: string; mime: string }[];
  savedAt: number;
}
interface Session {
  id: string;
  key: string;
  crypto: CryptoKey;
  written: Set<string>;
}

const b64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function storageAvailable() {
  try {
    return typeof sessionStorage !== "undefined" && typeof indexedDB !== "undefined" && !!crypto.subtle;
  } catch {
    return false;
  }
}

/** Whether this tab keeps work across reloads (on unless turned off for this tab). */
export function keepEnabled() {
  try {
    return storageAvailable() && sessionStorage.getItem(OPT_OUT) !== "off";
  } catch {
    return false;
  }
}

let dbp: Promise<IDBDatabase> | null = null;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req ? req.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const range = (session: string) => IDBKeyRange.bound(`${session}:`, `${session}:￿`);

async function seal(s: Session, bytes: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, s.crypto, bytes as BufferSource);
  return { iv, data };
}
async function open(key: CryptoKey, rec: { iv: Uint8Array; data: ArrayBuffer }) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: rec.iv as BufferSource }, key, rec.data));
}
const importKey = (raw: string) => crypto.subtle.importKey("raw", unb64(raw) as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);

let session: Session | null = null;

async function ensureSession(): Promise<Session> {
  if (session) return session;
  // A new document replaces whatever this tab kept before.
  const old = readSaved()?.id;
  if (old) await run("readwrite", (st) => st.delete(range(old))).catch(() => undefined);
  const id = crypto.randomUUID();
  const key = b64(crypto.getRandomValues(new Uint8Array(32)));
  session = { id, key, crypto: await importKey(key), written: new Set() };
  return session;
}

async function heartbeat(id: string) {
  await run("readwrite", (s) => s.put({ t: Date.now() }, `${id}:@alive`));
}

/** Deletes files from other tabs that stopped checking in (their keys are gone anyway). */
async function collectGarbage(current?: string) {
  const keys = ((await run("readonly", (s) => s.getAllKeys())) ?? []) as string[];
  const sessions = new Set(keys.map((k) => k.slice(0, k.indexOf(":"))));
  for (const id of sessions) {
    if (id === current) continue;
    const alive = (await run("readonly", (s) => s.get(`${id}:@alive`))) as { t: number } | undefined;
    if (!alive || Date.now() - alive.t > STALE_MS) await run("readwrite", (s) => s.delete(range(id)));
  }
}

/** Forgets this tab's saved work. */
export async function clearSession() {
  const id = session?.id ?? readSaved()?.id;
  session = null;
  try {
    sessionStorage.removeItem(KEY);
    // The Chat panel's analysis and conversation for this document.
    sessionStorage.removeItem("playpdf-studio-chat");
  } catch {
    // Storage blocked: nothing was saved.
  }
  if (id && storageAvailable()) await run("readwrite", (s) => s.delete(range(id))).catch(() => undefined);
}

/** Whether this tab has work saved from before a reload. */
export function hasSavedWork() {
  return keepEnabled() && readSaved() !== null;
}

function readSaved(): Saved | null {
  try {
    const rec = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null;
    return rec && rec.v === 1 ? rec : null;
  } catch {
    return null;
  }
}

let chain: Promise<unknown> = Promise.resolve();
async function save(onResult?: (ok: boolean) => void) {
  const st = getState();
  if (!keepEnabled()) return;
  if (!st.pages.length) {
    await clearSession();
    return;
  }
  try {
    const s = await ensureSession();
    // Files never change once added, so each is written once and removed when no longer used.
    for (const [id, a] of assets) {
      if (s.written.has(id)) continue;
      const sealed = await seal(s, a.bytes);
      await run("readwrite", (store) => store.put({ ...sealed, mime: a.mime }, `${s.id}:${id}`));
      s.written.add(id);
    }
    for (const id of [...s.written]) {
      if (assets.has(id)) continue;
      await run("readwrite", (store) => store.delete(`${s.id}:${id}`));
      s.written.delete(id);
    }
    const state: SavedState = { name: st.name, sources: st.sources, pages: st.pages, objects: st.objects, dirty: st.dirty, locked: st.locked };
    const rec: Saved = { v: 1, id: s.id, key: s.key, state, assets: [...assets].map(([id, a]) => ({ id, mime: a.mime })), savedAt: Date.now() };
    try {
      sessionStorage.setItem(KEY, JSON.stringify(rec));
      await run("readwrite", (store) => store.delete(`${s.id}:@state`));
    } catch {
      // Too big for sessionStorage: keep the state with the files instead.
      const sealed = await seal(s, new TextEncoder().encode(JSON.stringify(state)));
      await run("readwrite", (store) => store.put({ ...sealed, mime: "application/json" }, `${s.id}:@state`));
      sessionStorage.setItem(KEY, JSON.stringify({ ...rec, state: null }));
    }
    await heartbeat(s.id);
    onResult?.(true);
  } catch {
    // Out of space or storage blocked: work continues in memory as before.
    onResult?.(false);
  }
}

let restoring: Promise<boolean> | null = null;

/**
 * Restores this tab's saved work, if any, into the Studio store. Runs once per
 * page load; `reopen` opens the PDF sources again from their restored bytes.
 */
export function restoreSession(reopen: (sources: StudioState["sources"]) => Promise<void>): Promise<boolean> {
  restoring ??= (async () => {
    if (!keepEnabled()) return false;
    const rec = readSaved();
    if (!rec) return false;
    try {
      const key = await importKey(rec.key);
      let state = rec.state;
      if (!state) {
        const sealed = (await run("readonly", (s) => s.get(`${rec.id}:@state`))) as { iv: Uint8Array; data: ArrayBuffer } | undefined;
        if (!sealed) throw new Error("missing state");
        state = JSON.parse(new TextDecoder().decode(await open(key, sealed))) as SavedState;
      }
      const restored = new Map<string, { bytes: Uint8Array; mime: string; url?: string }>();
      for (const { id, mime } of rec.assets) {
        const sealed = (await run("readonly", (s) => s.get(`${rec.id}:${id}`))) as { iv: Uint8Array; data: ArrayBuffer } | undefined;
        if (!sealed) throw new Error("missing file");
        const bytes = await open(key, sealed);
        restored.set(id, { bytes, mime, url: mime.startsWith("image/") ? URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime })) : undefined });
      }
      for (const [id, a] of restored) assets.set(id, a);
      await reopen(state.sources);
      // Something new was opened or created while this was loading: that wins.
      if (getState().pages.length) {
        for (const [id, a] of restored) {
          if (a.url) URL.revokeObjectURL(a.url);
          assets.delete(id);
        }
        return false;
      }
      session = { id: rec.id, key: rec.key, crypto: key, written: new Set(restored.keys()) };
      reset({ ...state, selection: [], selectedPages: [] }, [...restored.keys()]);
      return true;
    } catch {
      // Unreadable or incomplete: start fresh rather than show a broken document.
      await clearSession();
      return false;
    }
  })();
  return restoring;
}

/** Saves changes for this tab as they happen; returns a function that stops. */
export function startAutosave(onResult?: (ok: boolean) => void): () => void {
  if (!storageAvailable()) return () => {};
  let timer = 0;
  const queue = () => {
    chain = chain.then(() => save(onResult)).catch(() => undefined);
  };
  const unsub = subscribeStudio(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(queue, 350);
  });
  // Save straight away when the tab is hidden or about to unload.
  const flush = () => {
    if (document.visibilityState === "hidden") {
      window.clearTimeout(timer);
      queue();
    }
  };
  document.addEventListener("visibilitychange", flush);
  window.addEventListener("pagehide", queue);
  // A document started before saving began is kept straight away.
  if (getState().pages.length) queue();
  const beat = window.setInterval(() => {
    if (session) void heartbeat(session.id).catch(() => undefined);
  }, HEARTBEAT_MS);
  void collectGarbage(session?.id ?? readSaved()?.id).catch(() => undefined);
  return () => {
    window.clearTimeout(timer);
    window.clearInterval(beat);
    unsub();
    document.removeEventListener("visibilitychange", flush);
    window.removeEventListener("pagehide", queue);
  };
}

/** Turns keeping work across reloads on or off for this tab. */
export async function setKeepEnabled(on: boolean) {
  try {
    if (on) sessionStorage.removeItem(OPT_OUT);
    else sessionStorage.setItem(OPT_OUT, "off");
  } catch {
    return;
  }
  if (on) await (chain = chain.then(() => save()).catch(() => undefined));
  else await clearSession();
}
