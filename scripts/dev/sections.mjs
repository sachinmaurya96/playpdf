// Captures each <section> (and header) of a page at a given width for review.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const [url, out, width = "390", theme = "light"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: Number(width), height: 900 }, colorScheme: theme });
const p = await ctx.newPage();
await p.goto(url, { waitUntil: "networkidle" });
const n = await p.locator("main > section, main > div > section").count();
for (let i = 0; i < n; i++) {
  await p.locator("main > section, main > div > section").nth(i).screenshot({ path: `${out}/s${i}-${width}-${theme}.png` });
}
console.log(n, "sections");
await b.close();
