import { expect, test, type Page } from "@playwright/test";

const HERO = "main > section:first-of-type";
const SECTIONS = [HERO, "#how-it-works", "#privacy"];

/** The data-mode of a section's 3D stage: flat, live or still. */
function stageMode(page: Page, section: string) {
  return page.locator(section).locator("canvas").first().evaluate((c) => c.parentElement!.getAttribute("data-mode"));
}

async function visit(page: Page, section: string) {
  await page.locator(section).scrollIntoViewIfNeeded();
  await page.locator(section).evaluate((el) => el.scrollIntoView({ block: "center" }));
}

test("landing scenes load on demand, animate in sync with the text, and stay on this site", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  const origins = new Set<string>();
  page.on("request", (r) => origins.add(new URL(r.url()).origin));
  await page.goto("/");

  for (const s of SECTIONS) {
    await visit(page, s);
    await expect.poll(() => stageMode(page, s), { message: s }).toBe("live");
  }
  // The steps and the privacy facts follow the loop: exactly one is current at a time.
  await expect(page.locator("#privacy li[data-active]")).toHaveCount(1);
  await visit(page, "#how-it-works");
  await expect(page.locator("#how-it-works li[data-active]")).toHaveCount(1);
  const first = await page.locator("#how-it-works li[data-active] h3").textContent();
  await expect.poll(() => page.locator("#how-it-works li[data-active] h3").textContent(), { timeout: 15_000 }).not.toBe(first);

  // Everything the scenes show is also written in the page.
  for (const name of ["Choose a file", "Process locally", "Download the result"]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
  await expect(page.getByText("Downloads only. Your documents never travel this way.")).toBeVisible();
  await expect(page.getByText("This device · your browser")).toBeVisible();

  expect(errors).toEqual([]);
  const own = new URL(page.url()).origin;
  expect([...origins].filter((o) => o !== own && o !== "null")).toEqual([]);
});

test("reduced motion: each scene draws one still frame and nothing cycles", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const s of SECTIONS) {
    await visit(page, s);
    await expect.poll(() => stageMode(page, s), { message: s }).toBe("still");
  }
  await expect(page.locator("#how-it-works li[data-active]")).toHaveCount(0);
  await expect(page.locator("#privacy li[data-active]")).toHaveCount(0);
});

test("without WebGL the page keeps its illustrations and labels", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type.startsWith("webgl")) return null;
      return (original as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto("/");
  for (const s of SECTIONS) await visit(page, s);
  await page.waitForTimeout(1500);
  for (const s of SECTIONS) expect(await stageMode(page, s), s).toBe("flat");
  // The CSS paper sculpture stands in for the hero scene; the diagram labels for the others.
  await expect(page.locator(HERO).locator("figure figure")).toBeVisible();
  await expect(page.getByText("Sends pages, tool code and optional AI models.")).toBeVisible();
  await expect(page.locator("#privacy svg").first()).toBeVisible();
});

test("Data Saver keeps the lightweight fallbacks and skips three.js", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true } }));
  const scripts: string[] = [];
  page.on("response", async (r) => {
    if (r.request().resourceType() === "script") scripts.push(await r.text().catch(() => ""));
  });
  await page.goto("/");
  for (const s of SECTIONS) await visit(page, s);
  await page.waitForTimeout(1500);
  for (const s of SECTIONS) expect(await stageMode(page, s), s).toBe("flat");
  expect(scripts.some((js) => js.includes("WebGLRenderer"))).toBe(false);
});
