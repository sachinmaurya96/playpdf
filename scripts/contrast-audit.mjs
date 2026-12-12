// WCAG 2.2 contrast audit of the design tokens in app/globals.css (both themes).
import { readFileSync } from "node:fs";
const css = readFileSync("app/globals.css", "utf8");
const block = (sel) => css.slice(css.indexOf(sel), css.indexOf("}", css.indexOf(sel)));
const parse = (b) => Object.fromEntries([...b.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const light = parse(block(":root {"));
const dark = { ...light, ...parse(block('[data-theme="dark"] {')) };
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// [foreground, background, minimum, purpose]
const checks = [
  ["ink", "canvas", 4.5, "headings"], ["text", "canvas", 4.5, "body"], ["text", "surface", 4.5, "body on cards"],
  ["muted", "canvas", 4.5, "secondary text"], ["muted", "surface", 4.5, "secondary on cards"], ["muted", "surface-muted", 4.5, "secondary on muted"],
  ["primary", "canvas", 4.5, "links"], ["primary", "surface", 4.5, "links on cards"], ["on-primary", "primary", 4.5, "button label"],
  ["on-primary", "primary-hover", 4.5, "button hover"], ["ink", "accent-soft", 4.5, "selected item"], ["ink", "surface-muted", 4.5, "hover rows"],
  ["control-line", "surface", 3, "input borders"], ["control-line", "canvas", 3, "input borders on canvas"], ["focus", "canvas", 3, "focus ring"], ["focus", "surface", 3, "focus ring on cards"],
  ["danger", "surface", 4.5, "errors"], ["ink", "danger-soft", 4.5, "error box"], ["warning", "surface", 4.5, "warnings"], ["ink", "warning-soft", 4.5, "warning box"],
  ["success", "surface", 4.5, "success"], ["ink", "success-soft", 4.5, "success box"], ["muted", "surface-sunken", 4.5, "hints in panels"],
];
let fail = 0;
for (const [name, t] of [["light", light], ["dark", dark]]) {
  console.log(`\n${name}`);
  for (const [fg, bg, min, why] of checks) {
    const r = ratio(t[fg], t[bg]);
    const ok = r >= min;
    if (!ok) fail++;
    console.log(`${ok ? "✓" : "✗"} ${r.toFixed(2).padStart(5)}:1 (≥${min}) ${fg} on ${bg} — ${why}`);
  }
  for (const c of ["organize", "optimize", "convert-to", "convert-from", "edit", "security", "intelligence", "extras"]) {
    const r = ratio(t[`cat-${c}-fg`], t[`cat-${c}-bg`]);
    if (r < 3) fail++;
    console.log(`${r >= 3 ? "✓" : "✗"} ${r.toFixed(2).padStart(5)}:1 (≥3) category ${c} icon`);
  }
}
console.log("\nReference: raw Ocean Blue accent #0EA5A4 — white text", ratio("#FFFFFF", "#0EA5A4").toFixed(2), "| on background", ratio("#0EA5A4", "#F4F7FB").toFixed(2), "| strong teal #0F766E on background", ratio("#0F766E", "#F4F7FB").toFixed(2));
process.exit(fail ? 1 : 0);
