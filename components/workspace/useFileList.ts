"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sniffFile, type SniffedType } from "@/lib/files";
import { ERROR_MESSAGES, toToolError } from "@/lib/errors";
import { currentBudget, MiB } from "@/lib/limits";

export interface ListItem {
  id: string;
  file: File;
  kind: SniffedType;
  status: "reading" | "ready" | "error";
  pageCount?: number;
  thumb?: string;
  /** Pixel dimensions for images. */
  dims?: string;
  error?: string;
}

export interface FileListOptions {
  /** Accepted sniffed types. */
  accept: SniffedType[];
  maxFiles: number;
  /** Read PDF page counts and thumbnails. */
  inspectPdf?: boolean;
  /** Show image previews and check pixel dimensions. */
  inspectImages?: boolean;
  /** Called to describe a rejected type. */
  typeLabel: string;
}

let seq = 0;

/** In-memory file list with signature checks, limits, reorder and cleanup. */
export function useFileList(opts: FileListOptions) {
  const [items, setItems] = useState<ListItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const itemsRef = useRef<ListItem[]>([]);
  const optsRef = useRef(opts);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    optsRef.current = opts;
  });

  useEffect(
    () => () => {
      for (const it of itemsRef.current) if (it.thumb) URL.revokeObjectURL(it.thumb);
    },
    [],
  );

  const update = (id: string, patch: Partial<ListItem>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const add = useCallback(async (files: File[] | FileList) => {
    const { accept, maxFiles, inspectPdf, inspectImages, typeLabel } = optsRef.current;
    const budget = currentBudget();
    const incoming = Array.from(files);
    const messages: string[] = [];
    const room = maxFiles - itemsRef.current.length;
    if (incoming.length > room) messages.push(`Only ${maxFiles} file${maxFiles === 1 ? "" : "s"} can be used at once.`);
    let total = itemsRef.current.reduce((s, it) => s + it.file.size, 0);
    const accepted: ListItem[] = [];
    for (const file of incoming.slice(0, Math.max(0, room))) {
      const kind = await sniffFile(file);
      if (!accept.includes(kind)) {
        messages.push(`“${truncate(file.name)}” isn't ${typeLabel}.`);
        continue;
      }
      if (total + file.size > budget.totalMiB * MiB) {
        messages.push(`“${truncate(file.name)}” would take the total over ${budget.totalMiB} MB.`);
        continue;
      }
      total += file.size;
      const reading = (inspectPdf && kind === "pdf") || (inspectImages && kind !== "pdf");
      accepted.push({ id: `f${++seq}`, file, kind, status: reading ? "reading" : "ready" });
    }
    setNotice(messages.length ? messages.join(" ") : null);
    if (accepted.length === 0) return;
    setItems((prev) => [...prev, ...accepted]);

    if (inspectImages) {
      for (const it of accepted) {
        if (it.kind === "pdf") continue;
        try {
          const bmp = await createImageBitmap(it.file);
          const { width, height } = bmp;
          bmp.close();
          if (width * height > budget.maxPagePixels) {
            update(it.id, { status: "error", error: `${width} × ${height} pixels is larger than this device can safely handle.` });
          } else {
            update(it.id, { status: "ready", thumb: URL.createObjectURL(it.file), pageCount: undefined, dims: `${width} × ${height} px` });
          }
        } catch {
          update(it.id, { status: "error", error: "This image couldn't be decoded." });
        }
      }
    }

    if (inspectPdf) {
      const { summarizePdf } = await import("@/lib/pdfjs");
      for (const it of accepted) {
        if (it.kind !== "pdf") continue;
        try {
          const s = await summarizePdf(it.file);
          if (!itemsRef.current.some((x) => x.id === it.id)) {
            // Removed while it was being read.
            if (s.firstPageThumb) URL.revokeObjectURL(s.firstPageThumb);
            continue;
          }
          if (s.pageCount > budget.pages) {
            if (s.firstPageThumb) URL.revokeObjectURL(s.firstPageThumb);
            update(it.id, { status: "error", error: `Has ${s.pageCount} pages; the limit is ${budget.pages}.`, pageCount: s.pageCount });
          } else {
            update(it.id, { status: "ready", pageCount: s.pageCount, thumb: s.firstPageThumb });
          }
        } catch (err) {
          const e = toToolError(err);
          update(it.id, { status: "error", error: e.code === "ENCRYPTED" ? "Password-protected. Unlock it first." : ERROR_MESSAGES[e.code].title + "." });
        }
      }
    }
  }, []);

  const remove = useCallback((id: string) => {
    setItems((prev) => {
      const it = prev.find((x) => x.id === id);
      if (it?.thumb) URL.revokeObjectURL(it.thumb);
      return prev.filter((x) => x.id !== id);
    });
  }, []);

  const move = useCallback((id: string, delta: number) => {
    setItems((prev) => {
      const i = prev.findIndex((x) => x.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = prev.slice();
      const [it] = next.splice(i, 1);
      next.splice(j, 0, it);
      return next;
    });
  }, []);

  const moveTo = useCallback((id: string, index: number) => {
    setItems((prev) => {
      const i = prev.findIndex((x) => x.id === id);
      if (i < 0) return prev;
      const next = prev.slice();
      const [it] = next.splice(i, 1);
      next.splice(Math.max(0, Math.min(index, next.length)), 0, it);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setItems((prev) => {
      for (const it of prev) if (it.thumb) URL.revokeObjectURL(it.thumb);
      return [];
    });
    setNotice(null);
  }, []);

  return { items, notice, setNotice, add, remove, move, moveTo, clear };
}

function truncate(name: string, n = 40) {
  return name.length > n ? `${name.slice(0, n - 1)}…` : name;
}
