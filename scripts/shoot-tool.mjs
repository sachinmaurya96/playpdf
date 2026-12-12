// Captures a tool workspace in empty, loaded and result states for visual review.
// Usage: node scripts/shoot-tool.mjs <base> <slug> <outDir> <files,comma> <runLabel> [widths] [--dark]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const [base, slug, outDir, filesArg, runLabel, widthsArg = "1440,390", ...flags] = process.argv.slice(2);
const dark = flags.includes("--dark");
mkdirSync(outDir, { recursive: true });
const files = filesArg.split(",").map((f) => join(process.cwd(), "tests/fixtures/generated", f));
const browser = await chromium.launch();
for (const w of widthsArg.split(",").map(Number)) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, colorScheme: dark ? "dark" : "light" });
  const page = await ctx.newPage();
  await page.goto(`${base}/${slug}/`, { waitUntil: "networkidle" });
  await page.locator(`[data-workspace="${slug}"][data-ready]`).waitFor();
  const tag = `${slug}-${w}${dark ? "-dark" : ""}`;
  await page.screenshot({ path: join(outDir, `${tag}-1-empty.png`), fullPage: false });
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await page.waitForTimeout(1500);
  await page.locator(`[data-workspace="${slug}"]`).screenshot({ path: join(outDir, `${tag}-2-loaded.png`) });
  if (runLabel && runLabel !== "-") {
    await page.getByRole("button", { name: runLabel, exact: true }).click();
    await page.getByRole("heading", { name: /ready|done|created|extracted/i }).first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(500);
    await page.locator(`[data-workspace="${slug}"]`).screenshot({ path: join(outDir, `${tag}-3-result.png`) });
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) console.log(`⚠ ${tag} horizontal overflow ${overflow}px`);
  await ctx.close();
}
await browser.close();
console.log("done");
