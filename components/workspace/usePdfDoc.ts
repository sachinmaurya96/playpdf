"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ERROR_MESSAGES, toToolError, type ToolError } from "@/lib/errors";

export interface PdfDocHandle {
  doc: PDFDocumentProxy | null;
  pageCount: number;
  error: ToolError | null;
  loading: boolean;
  /** Returns a cached thumbnail URL for a page (0-based) at a rotation, rendering lazily. */
  thumb: (index: number, rotation?: number) => Promise<string>;
}

/**
 * Keeps one PDF.js document open for previews while a file is selected.
 * Thumbnails are rendered at most two at a time and released on change/unmount.
 */
export function usePdfDoc(file: File | null, thumbWidth = 150): PdfDocHandle {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<ToolError | null>(null);
  const [loading, setLoading] = useState(false);
  const cache = useRef(new Map<string, Promise<string>>());
  const queue = useRef<(() => void)[]>([]);
  const active = useRef(0);

  const [prevFile, setPrevFile] = useState<File | null>(null);
  if (file !== prevFile) {
    setPrevFile(file);
    setDoc(null);
    setError(null);
    setLoading(!!file);
  }

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    let close: (() => Promise<void>) | null = null;
    const urls = cache.current;
    (async () => {
      try {
        const { openPdf } = await import("@/lib/pdfjs");
        const opened = await openPdf(await file.arrayBuffer());
        if (cancelled) {
          void opened.close();
          return;
        }
        close = opened.close;
        setDoc(opened.doc);
      } catch (err) {
        if (!cancelled) setError(toToolError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      queue.current = [];
      for (const p of urls.values()) p.then((u) => URL.revokeObjectURL(u)).catch(() => {});
      urls.clear();
      void close?.();
    };
  }, [file]);

  const thumb = (index: number, rotation = 0): Promise<string> => {
    if (!doc) return Promise.reject(new Error("not ready"));
    const key = `${index}:${rotation}`;
    const hit = cache.current.get(key);
    if (hit) return hit;
    const p = new Promise<string>((resolve, reject) => {
      const task = async () => {
        active.current++;
        try {
          const { thumbnailUrl } = await import("@/lib/pdfjs");
          resolve(await thumbnailUrl(await doc.getPage(index + 1), thumbWidth, rotation));
        } catch (e) {
          reject(e);
        } finally {
          active.current--;
          queue.current.shift()?.();
        }
      };
      if (active.current < 2) void task();
      else queue.current.push(() => void task());
    });
    cache.current.set(key, p);
    p.catch(() => cache.current.delete(key));
    return p;
  };

  return { doc, pageCount: doc?.numPages ?? 0, error, loading, thumb };
}

export function docErrorMessage(e: ToolError): string {
  if (e.code === "ENCRYPTED") return "This PDF is password-protected. Remove the password first, then try again.";
  return `${ERROR_MESSAGES[e.code].title}. ${ERROR_MESSAGES[e.code].body}`;
}
