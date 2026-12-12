import { describe, expect, it } from "vitest";
import { diffStats, diffWords, pixelDiff, words } from "@/lib/diff";

describe("diffWords", () => {
  it("finds insertions, deletions and replacements", () => {
    const ops = diffWords(words("The fee is 100 euros per month."), words("The fee is 120 euros per month, payable in advance."));
    expect(ops).toEqual([
      { type: "equal", text: "The fee is" },
      { type: "delete", text: "100" },
      { type: "insert", text: "120" },
      { type: "equal", text: "euros per" },
      { type: "delete", text: "month." },
      { type: "insert", text: "month, payable in advance." },
    ]);
    expect(diffStats(ops)).toEqual({ inserted: 5, deleted: 2, changed: true });
  });
  it("reports identical text as unchanged", () => {
    expect(diffStats(diffWords(words("a b c"), words("a  b\nc"))).changed).toBe(false);
  });
  it("handles empty sides", () => {
    expect(diffWords([], words("new page"))).toEqual([{ type: "insert", text: "new page" }]);
    expect(diffWords(words("old"), [])).toEqual([{ type: "delete", text: "old" }]);
  });
});

describe("pixelDiff", () => {
  it("measures the changed share and ignores small noise", () => {
    const a = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
    const b = new Uint8ClampedArray([250, 250, 250, 255, 255, 255, 255, 255]);
    expect(pixelDiff(a, b)).toBe(0.5);
    expect(pixelDiff(a, a)).toBe(0);
  });
});
