"use client";

import { useId, useState } from "react";
import { formatPageList, parsePageRanges } from "@/lib/ranges";
import { PageGrid } from "./PageGrid";
import type { PdfDocHandle } from "./usePdfDoc";
import styles from "./PageSelector.module.css";

export interface PageSelection {
  /** 0-based pages, in the order typed (or ascending when picked on the grid). */
  pages: number[];
  set: Set<number>;
  text: string;
  error: string | null;
  setText: (t: string) => void;
  toggle: (page: number) => void;
  setPages: (pages: number[]) => void;
}

/** Selection shared by the page grid and an equivalent typed range field. */
export function usePageSelection(pageCount: number, initial: "all" | "none" = "all"): PageSelection {
  const make = (n: number) => (initial === "all" && n > 0 ? Array.from({ length: n }, (_, i) => i) : []);
  const [count, setCount] = useState(pageCount);
  const [pages, setPagesState] = useState<number[]>(() => make(pageCount));
  const [text, setTextState] = useState(() => formatPageList(make(pageCount)));
  const [error, setError] = useState<string | null>(null);

  if (count !== pageCount) {
    setCount(pageCount);
    const p = make(pageCount);
    setPagesState(p);
    setTextState(formatPageList(p));
    setError(null);
  }

  const setPages = (p: number[]) => {
    const sorted = [...new Set(p)].sort((a, b) => a - b);
    setPagesState(sorted);
    setTextState(formatPageList(sorted));
    setError(null);
  };

  const setText = (t: string) => {
    setTextState(t);
    if (!t.trim()) {
      setPagesState([]);
      setError(null);
      return;
    }
    const r = parsePageRanges(t, pageCount);
    if (r.ok) {
      setPagesState(r.pages);
      setError(null);
    } else {
      setError(r.error);
    }
  };

  const toggle = (page: number) => {
    const s = new Set(pages);
    if (s.has(page)) s.delete(page);
    else s.add(page);
    setPages([...s]);
  };

  return { pages, set: new Set(pages), text, error, setText, toggle, setPages };
}

export function PageRangeField({
  sel,
  pageCount,
  label,
  hint,
  disabled,
}: {
  sel: PageSelection;
  pageCount: number;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const all = Array.from({ length: pageCount }, (_, i) => i);
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        className="input"
        value={sel.text}
        onChange={(e) => sel.setText(e.target.value)}
        placeholder="e.g. 1-3, 5, 8"
        aria-invalid={sel.error ? true : undefined}
        aria-describedby={`${id}-msg`}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
      />
      <p id={`${id}-msg`} className={sel.error ? "field-error" : "field-hint"}>
        {sel.error ?? hint ?? `Pages 1–${pageCount}. Separate with commas; use a dash for ranges.`}
      </p>
      <div className={styles.quick} role="group" aria-label="Quick selection">
        <button type="button" className="btn btn-quiet btn-sm" disabled={disabled} onClick={() => sel.setPages(all)}>
          All
        </button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={disabled} onClick={() => sel.setPages([])}>
          None
        </button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={disabled} onClick={() => sel.setPages(all.filter((i) => i % 2 === 0))}>
          Odd
        </button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={disabled} onClick={() => sel.setPages(all.filter((i) => i % 2 === 1))}>
          Even
        </button>
      </div>
    </div>
  );
}

export function SelectableGrid({
  pdf,
  sel,
  tone,
  selectLabel,
  rotationFor,
  disabled,
}: {
  pdf: PdfDocHandle;
  sel: PageSelection;
  tone?: "keep" | "remove";
  selectLabel?: string;
  rotationFor?: (page: number) => number;
  disabled?: boolean;
}) {
  const pages = Array.from({ length: pdf.pageCount }, (_, i) => ({ key: `p${i}`, source: i, rotation: rotationFor?.(i) ?? 0 }));
  return (
    <PageGrid
      mode="select"
      pdf={pdf}
      pages={pages}
      selected={sel.set}
      onToggle={(p) => sel.toggle(p)}
      selectedTone={tone}
      selectLabel={selectLabel}
      disabled={disabled}
    />
  );
}
