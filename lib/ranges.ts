import { ToolError } from "./errors";

export interface RangeOptions {
  /** Allow the same page more than once (default false). */
  allowDuplicates?: boolean;
  /** Allow descending ranges such as 5-3 (default false). */
  allowReverse?: boolean;
}

export type RangeResult = { ok: true; pages: number[] } | { ok: false; error: string };

/**
 * Strictly parses 1-based page selections like "1, 3-5, 8" into 0-based indexes,
 * preserving the order written. Rejects zero, pages beyond `pageCount`,
 * malformed tokens, empty input and (by default) duplicates and descending ranges.
 */
export function parsePageRanges(input: string, pageCount: number, opts: RangeOptions = {}): RangeResult {
  const text = input.trim();
  if (!text) return { ok: false, error: "Enter at least one page, for example 1-3, 5." };
  const parts = text.split(",").map((p) => p.trim());
  const pages: number[] = [];
  const seen = new Set<number>();

  for (const part of parts) {
    if (!part) return { ok: false, error: "Remove the empty item between commas." };
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!m) return { ok: false, error: `“${part.slice(0, 20)}” isn't a page number or range. Use a format like 2 or 4-7.` };
    const start = Number(m[1]);
    const end = m[2] !== undefined ? Number(m[2]) : start;
    for (const n of [start, end]) {
      if (n < 1) return { ok: false, error: "Page numbers start at 1." };
      if (n > pageCount)
        return { ok: false, error: `Page ${n} doesn't exist. This document has ${pageCount} page${pageCount === 1 ? "" : "s"}.` };
    }
    if (end < start && !opts.allowReverse) return { ok: false, error: `Write the range ${start}-${end} as ${end}-${start}.` };
    const step = end >= start ? 1 : -1;
    for (let n = start; step > 0 ? n <= end : n >= end; n += step) {
      if (seen.has(n) && !opts.allowDuplicates) return { ok: false, error: `Page ${n} is listed more than once.` };
      seen.add(n);
      pages.push(n - 1);
    }
  }
  return { ok: true, pages };
}

export function parsePageRangesOrThrow(input: string, pageCount: number, opts?: RangeOptions): number[] {
  const r = parsePageRanges(input, pageCount, opts);
  if (!r.ok) throw new ToolError("PAGE_RANGE", r.error);
  return r.pages;
}

/** Formats 0-based indexes as a compact 1-based range string, e.g. [0,1,2,4] -> "1-3, 5". */
export function formatPageList(indexes: number[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < indexes.length) {
    let j = i;
    while (j + 1 < indexes.length && indexes[j + 1] === indexes[j] + 1) j++;
    out.push(i === j ? `${indexes[i] + 1}` : `${indexes[i] + 1}-${indexes[j] + 1}`);
    i = j + 1;
  }
  return out.join(", ");
}

/** Groups pages into consecutive chunks of `size` (0-based indexes). */
export function chunkPages(count: number, size: number): number[][] {
  if (!Number.isInteger(size) || size < 1) throw new ToolError("PAGE_RANGE");
  const groups: number[][] = [];
  for (let i = 0; i < count; i += size) {
    groups.push(Array.from({ length: Math.min(size, count - i) }, (_, k) => i + k));
  }
  return groups;
}
