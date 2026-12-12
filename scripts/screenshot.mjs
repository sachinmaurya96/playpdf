// Visual review helper: captures pages at the review widths.
// Usage: node scripts/screenshot.mjs <baseUrl> <outDir> <path[,path...]> [widths] [--dark] [--full] [--click=selector]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const [base = "http://localhost:3000", outDir = "screenshots", pathsArg = "/", widthsArg = "1440,1024,768,390,320", ...flags] =
  process.argv.slice(2);
const dark = flags.includes("--dark");
const full = flags.includes("--full");
const clickArg = flags.find((f) => f.startsWith("--click="))?.slice(8);
const selectorArg = flags.find((f) => f.startsWith("--selector="))?.slice(11);
const waitArg = Number(flags.find((f) => f.startsWith("--wait="))?.slice(7) ?? 400);
const heights = { 1440: 900, 1280: 800, 1024: 768, 768: 1024, 390: 844, 360: 780, 320: 640 };

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const paths = pathsArg.split(",");
for (const w of widthsArg.split(",").map(Number)) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: heights[w] ?? 900 },
    colorScheme: dark ? "dark" : "light",
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  for (const p of paths) {
    await page.goto(base + p, { waitUntil: "networkidle" });
    if (clickArg) {
      await page.click(clickArg);
    }
    await page.waitForTimeout(waitArg);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const tag = clickArg ? `-${clickArg.replace(/[^a-z0-9]+/gi, "")}` : "";
    const name = `${p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "home"}-${w}${dark ? "-dark" : ""}${full ? "-full" : ""}${tag}.png`;
    if (selectorArg) await page.locator(selectorArg).first().screenshot({ path: join(outDir, name) });
    else await page.screenshot({ path: join(outDir, name), fullPage: full });
    console.log(`${name}${overflow > 0 ? `  ⚠ horizontal overflow ${overflow}px` : ""}`);
  }
  await ctx.close();
}
await browser.close();
