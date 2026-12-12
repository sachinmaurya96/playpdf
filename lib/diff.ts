// Word-level text diff (LCS) and pixel comparison helpers for Compare PDF.

export type DiffOp = { type: "equal" | "insert" | "delete"; text: string };

const MAX_CELLS = 16_000_000;

export function words(text: string): string[] {
  return text.normalize("NFKC").split(/\s+/).filter(Boolean);
}

/** Longest-common-subsequence diff over word arrays, merged into runs. */
export function diffWords(a: string[], b: string[]): DiffOp[] {
  // Trim common prefix/suffix to keep the table small.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const ops: DiffOp[] = [];
  const push = (type: DiffOp["type"], w: string) => {
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.text += ` ${w}`;
    else ops.push({ type, text: w });
  };
  for (let i = 0; i < start; i++) push("equal", a[i]);
  const A = a.slice(start, endA);
  const B = b.slice(start, endB);
  const n = A.length;
  const m = B.length;
  if (n * m > MAX_CELLS) {
    // Too large for an exact table: report the middle as replaced.
    for (const w of A) push("delete", w);
    for (const w of B) push("insert", w);
  } else if (n && m) {
    const table = new Uint32Array((n + 1) * (m + 1));
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        table[i * (m + 1) + j] = A[i] === B[j] ? table[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(table[(i + 1) * (m + 1) + j], table[i * (m + 1) + j + 1]);
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) {
        push("equal", A[i]);
        i++;
        j++;
      } else if (table[(i + 1) * (m + 1) + j] >= table[i * (m + 1) + j + 1]) push("delete", A[i++]);
      else push("insert", B[j++]);
    }
    while (i < n) push("delete", A[i++]);
    while (j < m) push("insert", B[j++]);
  } else {
    for (const w of A) push("delete", w);
    for (const w of B) push("insert", w);
  }
  for (let i = endA; i < a.length; i++) push("equal", a[i]);
  return ops;
}

export function diffStats(ops: DiffOp[]) {
  let inserted = 0;
  let deleted = 0;
  for (const o of ops) {
    const n = o.text.split(" ").length;
    if (o.type === "insert") inserted += n;
    else if (o.type === "delete") deleted += n;
  }
  return { inserted, deleted, changed: inserted + deleted > 0 };
}

/**
 * Fraction of pixels whose colour differs by more than `threshold` (0–255,
 * max channel delta). Optionally paints differences into `mask` (RGBA).
 */
export function pixelDiff(a: Uint8ClampedArray, b: Uint8ClampedArray, threshold = 40, mask?: Uint8ClampedArray): number {
  if (a.length !== b.length) return 1;
  let diff = 0;
  const px = a.length / 4;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (d > threshold) {
      diff++;
      if (mask) {
        mask[i] = 214;
        mask[i + 1] = 40;
        mask[i + 2] = 40;
        mask[i + 3] = 200;
      }
    } else if (mask) {
      // Faded copy of the changed page for context.
      mask[i] = 255 - (255 - b[i]) * 0.25;
      mask[i + 1] = 255 - (255 - b[i + 1]) * 0.25;
      mask[i + 2] = 255 - (255 - b[i + 2]) * 0.25;
      mask[i + 3] = 255;
    }
  }
  return px ? diff / px : 0;
}
