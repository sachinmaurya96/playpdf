import { describe, expect, it } from "vitest";
import { formatPageList, parsePageRanges } from "@/lib/ranges";

describe("parsePageRanges", () => {
  it("parses single pages and ranges in written order", () => {
    expect(parsePageRanges("1", 5)).toEqual({ ok: true, pages: [0] });
    expect(parsePageRanges("1-3", 5)).toEqual({ ok: true, pages: [0, 1, 2] });
    expect(parsePageRanges(" 4, 1-2 ", 5)).toEqual({ ok: true, pages: [3, 0, 1] });
    expect(parsePageRanges("2 - 3", 5)).toEqual({ ok: true, pages: [1, 2] });
  });
  it("rejects zero, out of range, empty and malformed input", () => {
    expect(parsePageRanges("0", 5).ok).toBe(false);
    expect(parsePageRanges("6", 5).ok).toBe(false);
    expect(parsePageRanges("2-9", 5).ok).toBe(false);
    expect(parsePageRanges("", 5).ok).toBe(false);
    expect(parsePageRanges("1,,2", 5).ok).toBe(false);
    expect(parsePageRanges("a-b", 5).ok).toBe(false);
    expect(parsePageRanges("1-2-3", 5).ok).toBe(false);
    expect(parsePageRanges("-2", 5).ok).toBe(false);
    expect(parsePageRanges("1.5", 5).ok).toBe(false);
  });
  it("rejects duplicates and descending ranges unless allowed", () => {
    expect(parsePageRanges("1,1", 5).ok).toBe(false);
    expect(parsePageRanges("1-3,2", 5).ok).toBe(false);
    expect(parsePageRanges("1,1", 5, { allowDuplicates: true })).toEqual({ ok: true, pages: [0, 0] });
    expect(parsePageRanges("3-1", 5).ok).toBe(false);
    expect(parsePageRanges("3-1", 5, { allowReverse: true })).toEqual({ ok: true, pages: [2, 1, 0] });
  });
  it("explains errors in plain language", () => {
    const r = parsePageRanges("7", 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("3 pages");
  });
  it("formats compact page lists", () => {
    expect(formatPageList([0, 1, 2, 4, 6, 7])).toBe("1-3, 5, 7-8");
    expect(formatPageList([])).toBe("");
  });
});
