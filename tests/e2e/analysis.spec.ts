import { expect, test, type Page } from "@playwright/test";
import { chooseFiles, downloadBytes, guardNetwork, expectPrivate, openTool, pdfInfo, pdfTexts } from "./utils";

async function dl(page: Page, name: RegExp | string = /^Download/) {
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).first().click()]);
  return { name: d.suggestedFilename(), text: new TextDecoder().decode(await downloadBytes(d)), bytes: await downloadBytes(d) };
}

test("PDF to Markdown: headings, lists and paragraphs", async ({ page }) => {
  await openTool(page, "pdf-to-markdown");
  await chooseFiles(page, ["structured.pdf"]);
  await expect(page.getByText(/^1 page ·/)).toBeVisible();
  await page.getByRole("button", { name: "Convert to Markdown", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your Markdown is ready" })).toBeVisible();
  const { name, text } = await dl(page);
  expect(name).toBe("structured.md");
  expect(text).toContain("# Solar Field Guide");
  expect(text).toContain("## Installation basics");
  expect(text).toContain("Solar panels convert sunlight into electricity. Solar panels need regular maintenance to stay efficient.");
  expect(text).toContain("- Check the inverter monthly");
  await expect(page.getByLabel("Markdown (editable)")).toHaveValue(/## Safety/);
});

test("PDF to JSON: valid structured export", async ({ page }) => {
  await openTool(page, "pdf-to-json");
  await chooseFiles(page, ["alpha.pdf"]);
  await expect(page.getByText(/^3 pages ·/)).toBeVisible();
  await page.getByLabel("Pages", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Export JSON", exact: true }).click();
  const { text } = await dl(page);
  const json = JSON.parse(text);
  expect(json.schema).toBe("playpdf.text-layout/1");
  expect(json.pageCount).toBe(3);
  expect(json.pages).toHaveLength(1);
  expect(json.pages[0].number).toBe(2);
  expect(json.pages[0].lines[0]).toMatchObject({ text: "ALPHA-P2" });
});

test("Keyword Extractor: ranked terms with CSV export", async ({ page }) => {
  await openTool(page, "pdf-keyword-extractor");
  await chooseFiles(page, ["structured.pdf"]);
  await expect(page.getByText(/^1 page ·/)).toBeVisible();
  await page.getByRole("button", { name: "Find keywords", exact: true }).click();
  await expect(page.getByRole("cell", { name: "solar panels" })).toBeVisible();
  const { name, text } = await dl(page);
  expect(name).toBe("structured-keywords.csv");
  expect(text.split("\n")[0]).toBe("rank,term,count,pages");
  expect(text).toContain("solar panels");
});

test("Privacy Scanner: finds validated personal data and masks it", async ({ page, baseURL }) => {
  const seen = await guardNetwork(page);
  await openTool(page, "pdf-privacy-scanner");
  await chooseFiles(page, ["personal-data.pdf"]);
  await expect(page.getByText(/^1 page ·/)).toBeVisible();
  await page.getByRole("button", { name: "Scan PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Found 4 possible matches/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "t••••••••••@example.org" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "•••• •••• •••• 1111" })).toBeVisible();
  const { text } = await dl(page);
  expect(text).not.toContain("4111 1111 1111 1111");
  expect(text).not.toContain("test.person@");
  expectPrivate(seen, baseURL!, ["test.person", "4111", "personal-data"]);
});

test("Find Duplicate Pages: groups repeats and removes only what's chosen", async ({ page }) => {
  await openTool(page, "find-duplicate-pdf-pages");
  await chooseFiles(page, ["duplicates.pdf"]);
  await expect(page.getByText(/^5 pages ·/)).toBeVisible();
  await page.getByRole("button", { name: "Find duplicate pages", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Found 2 groups of duplicate pages" })).toBeVisible();
  await page.getByRole("button", { name: "Select all but the first in each group" }).click();
  await page.getByRole("button", { name: "Create PDF without 2 pages" }).click();
  const { bytes } = await dl(page, /Download duplicates-deduplicated\.pdf/);
  expect((await pdfTexts(bytes)).map((t) => t.split("  ")[0].replace(/ Body.*/, ""))).toEqual(["Terms page", "Pricing page", "Appendix"]);
});

test("Sign PDF: typed signature placed with keyboard on a rotated page", async ({ page }) => {
  await openTool(page, "sign-pdf");
  await chooseFiles(page, ["mixed.pdf"]);
  await expect(page.getByText(/^5 pages ·/)).toBeVisible();
  await page.getByRole("radio", { name: "Type" }).check();
  await page.getByLabel("Your name").fill("Sam Example");
  await expect(page.getByRole("img", { name: "Your signature" })).toBeVisible();
  await page.getByLabel("Page", { exact: true }).selectOption("1");
  await page.getByRole("button", { name: "Bottom left" }).click();
  const box = page.getByRole("button", { name: "Signature position" });
  await box.focus();
  await box.press("ArrowRight");
  await page.getByRole("button", { name: "Sign PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your signed PDF is ready" })).toBeVisible();
  const { bytes } = await dl(page);
  const info = await pdfInfo(bytes);
  expect(info.numPages).toBe(5);
  expect(info.pages[1].rotate).toBe(90);
});

test("Sign PDF: drawn signature with pointer", async ({ page }) => {
  await openTool(page, "sign-pdf");
  await chooseFiles(page, ["beta.pdf"]);
  await expect(page.getByText(/^2 pages ·/)).toBeVisible();
  const pad = page.getByRole("img", { name: /Signature drawing area/ });
  await pad.scrollIntoViewIfNeeded();
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + b.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + 20 + i * 20, b.y + b.height / 2 + (i % 2 ? -15 : 15));
  await page.mouse.up();
  await expect(page.getByRole("img", { name: "Your signature" })).toBeVisible();
  await page.getByRole("button", { name: "Sign PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your signed PDF is ready" })).toBeVisible();
});
