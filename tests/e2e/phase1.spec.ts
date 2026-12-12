import { expect, test, type Page } from "@playwright/test";
import { unzipSync } from "fflate";
import { chooseFiles, downloadBytes, expectPrivate, guardNetwork, marker, openTool, pdfInfo, pdfTexts } from "./utils";

async function runAndDownload(page: Page, runLabel: string, heading: RegExp) {
  await page.getByRole("button", { name: runLabel, exact: true }).click();
  await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download/ }).first().click()]);
  return { name: download.suggestedFilename(), bytes: await downloadBytes(download) };
}

async function downloadZip(page: Page) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as ZIP" }).click()]);
  return unzipSync(await downloadBytes(download));
}

async function waitForPdf(page: Page, pages: number) {
  await expect(page.getByText(new RegExp(`^${pages} pages? ·`))).toBeVisible();
}

test("Split PDF: custom ranges into separate files, delivered as a ZIP", async ({ page, baseURL }) => {
  const seen = await guardNetwork(page);
  await openTool(page, "split-pdf");
  await chooseFiles(page, ["alpha.pdf"]);
  await waitForPdf(page, 3);
  await page.getByLabel("Ranges", { exact: true }).fill("1, 2-3");
  await expect(page.getByText("Creates 2 files")).toBeVisible();
  await page.getByRole("button", { name: "Split PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your 2 files are ready" })).toBeVisible();
  const files = await downloadZip(page);
  const names = Object.keys(files).sort();
  expect(names).toEqual(["alpha-pages-1.pdf", "alpha-pages-2-3.pdf"]);
  expect((await pdfTexts(files["alpha-pages-2-3.pdf"])).map(marker)).toEqual(["ALPHA-P2", "ALPHA-P3"]);
  expectPrivate(seen, baseURL!, ["alpha"]);
});

test("Split PDF: fixed size and invalid ranges", async ({ page }) => {
  await openTool(page, "split-pdf");
  await chooseFiles(page, ["twenty.pdf"]);
  await waitForPdf(page, 20);
  await page.getByLabel("Ranges", { exact: true }).fill("1-3, 30");
  await expect(page.locator("#split-ranges-msg")).toContainText("Page 30 doesn't exist");
  await page.getByRole("radio", { name: "Fixed size" }).check();
  await page.getByLabel("Pages per file").fill("6");
  await expect(page.getByText("Creates 4 files")).toBeVisible();
  await page.getByRole("button", { name: "Split PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your 4 files are ready" })).toBeVisible();
  const files = await downloadZip(page);
  const counts = await Promise.all(Object.values(files).map(async (b) => (await pdfInfo(b)).numPages));
  expect(counts.sort()).toEqual([2, 6, 6, 6]);
});

test("Remove Pages: removes the selected thumbnail", async ({ page }) => {
  await openTool(page, "remove-pdf-pages");
  await chooseFiles(page, ["alpha.pdf"]);
  await waitForPdf(page, 3);
  await page.getByRole("checkbox", { name: "Remove page 2" }).check();
  await expect(page.getByText("2 pages will remain.")).toBeVisible();
  const { bytes, name } = await runAndDownload(page, "Remove pages", /ready/);
  expect(name).toBe("alpha-edited.pdf");
  expect((await pdfTexts(bytes)).map(marker)).toEqual(["ALPHA-P1", "ALPHA-P3"]);
});

test("Remove Pages: cannot remove every page", async ({ page }) => {
  await openTool(page, "remove-pdf-pages");
  await chooseFiles(page, ["beta.pdf"]);
  await waitForPdf(page, 2);
  await page.getByLabel("Pages to remove").fill("1-2");
  await expect(page.getByText("At least one page must remain.")).toBeVisible();
});

test("Extract Pages: keeps typed order, or one file per page", async ({ page }) => {
  await openTool(page, "extract-pdf-pages");
  await chooseFiles(page, ["alpha.pdf"]);
  await waitForPdf(page, 3);
  await page.getByLabel("Pages to extract").fill("3, 1");
  const one = await runAndDownload(page, "Extract pages", /ready/);
  expect((await pdfTexts(one.bytes)).map(marker)).toEqual(["ALPHA-P3", "ALPHA-P1"]);
  await page.getByRole("button", { name: "Change settings" }).click();
  await page.getByRole("radio", { name: "A PDF per page" }).check();
  await page.getByRole("button", { name: "Extract pages", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your 2 PDFs are ready" })).toBeVisible();
  const files = await downloadZip(page);
  expect(Object.keys(files).sort()).toEqual(["alpha-page-1.pdf", "alpha-page-3.pdf"]);
});

test("Organize PDF: move, rotate, duplicate and delete with buttons", async ({ page }) => {
  await openTool(page, "organize-pdf");
  await chooseFiles(page, ["alpha.pdf"]);
  await waitForPdf(page, 3);
  const run = page.getByRole("button", { name: "Save new PDF" });
  await expect(run).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("button", { name: "Move page 3 earlier" }).click();
  await page.getByRole("button", { name: "Move page 3 earlier" }).click();
  await page.getByRole("button", { name: "Rotate page 1 right" }).click();
  await page.getByRole("button", { name: "Duplicate page 2" }).click();
  await page.getByRole("button", { name: "Delete page 2" }).first().click();
  const { bytes } = await runAndDownload(page, "Save new PDF", /ready/);
  expect((await pdfTexts(bytes)).map(marker)).toEqual(["ALPHA-P3", "ALPHA-P1", "ALPHA-P2"]);
  const info = await pdfInfo(bytes);
  expect(info.pages.map((p) => p.rotate)).toEqual([0, 90, 0]);
});

test("Rotate PDF: only the selected pages", async ({ page }) => {
  await openTool(page, "rotate-pdf");
  await chooseFiles(page, ["alpha.pdf"]);
  await waitForPdf(page, 3);
  await page.getByLabel("Pages to rotate").fill("2");
  await page.getByRole("radio", { name: "180°" }).check();
  const { bytes } = await runAndDownload(page, "Rotate PDF", /ready/);
  expect((await pdfInfo(bytes)).pages.map((p) => p.rotate)).toEqual([0, 180, 0]);
});

test("Add Page Numbers: numbers every page, including rotated and cropped ones", async ({ page }) => {
  await openTool(page, "add-page-numbers");
  await chooseFiles(page, ["mixed.pdf"]);
  await waitForPdf(page, 5);
  const { bytes } = await runAndDownload(page, "Add page numbers", /ready/);
  const texts = await pdfTexts(bytes);
  texts.forEach((t, i) => expect(t).toContain(`Page ${i + 1} of 5`));
});

test("Add Watermark: draws text and rejects unsupported characters", async ({ page }) => {
  await openTool(page, "watermark-pdf");
  await chooseFiles(page, ["beta.pdf"]);
  await waitForPdf(page, 2);
  await page.getByLabel("Text", { exact: true }).fill("Ünïcode ✓ 日本");
  await expect(page.getByText(/Other scripts aren't supported yet/).first()).toBeVisible();
  await page.getByLabel("Text", { exact: true }).fill("DRAFT COPY");
  await page.getByRole("radio", { name: "Repeated" }).check();
  const { bytes } = await runAndDownload(page, "Add watermark", /ready/);
  const texts = await pdfTexts(bytes);
  for (const t of texts) expect(t).toContain("DRAFT COPY");
});

test("Crop PDF: trims margins in millimetres", async ({ page }) => {
  await openTool(page, "crop-pdf");
  await chooseFiles(page, ["alpha.pdf"]);
  await waitForPdf(page, 3);
  await page.getByRole("button", { name: "20 mm all" }).click();
  const { bytes } = await runAndDownload(page, "Crop PDF", /ready/);
  const info = await pdfInfo(bytes);
  // A4 (595 x 842 pt) minus 2 x 20 mm (56.7 pt) each way.
  expect(info.pages[0]).toMatchObject({ width: Math.round(595.28 - 113.39), height: Math.round(841.89 - 113.39) });
});

test("Resize PDF: every page onto A4 in matching orientation", async ({ page }) => {
  await openTool(page, "resize-pdf");
  await chooseFiles(page, ["mixed.pdf"]);
  await waitForPdf(page, 5);
  const { bytes } = await runAndDownload(page, "Resize PDF", /ready/);
  const info = await pdfInfo(bytes);
  for (const p of info.pages) {
    expect([p.width, p.height].sort()).toEqual([595, 842]);
    expect(p.rotate).toBe(0);
  }
  expect(info.pages[2].width).toBe(842);
});

test("PDF to JPG: renders selected pages as JPG files", async ({ page }) => {
  await openTool(page, "pdf-to-jpg");
  await chooseFiles(page, ["alpha.pdf"]);
  await waitForPdf(page, 3);
  await page.getByRole("radio", { name: /Screen/ }).check();
  await page.getByRole("button", { name: "Convert to JPG", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your 3 images are ready" })).toBeVisible();
  await expect(page.getByText("595 × 841 px").first()).toBeVisible();
  const files = await downloadZip(page);
  expect(Object.keys(files).sort()).toEqual(["alpha-page-1.jpg", "alpha-page-2.jpg", "alpha-page-3.jpg"]);
  for (const b of Object.values(files)) expect([b[0], b[1], b[2]]).toEqual([0xff, 0xd8, 0xff]);
});

test("PDF to JPG: cancel returns to settings with the file kept", async ({ page }) => {
  await openTool(page, "pdf-to-jpg");
  await chooseFiles(page, ["twenty.pdf"]);
  await waitForPdf(page, 20);
  await page.getByRole("radio", { name: /Print/ }).check();
  await page.getByRole("button", { name: "Convert to JPG", exact: true }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Convert to JPG", exact: true })).toBeVisible();
  await expect(page.getByText("twenty.pdf")).toBeVisible();
});

test("PDF to Text: extracts text with page headings", async ({ page }) => {
  await openTool(page, "pdf-to-text");
  await chooseFiles(page, ["alpha.pdf"]);
  await waitForPdf(page, 3);
  const { bytes, name } = await runAndDownload(page, "Extract text", /ready/);
  expect(name).toBe("alpha.txt");
  const text = new TextDecoder().decode(bytes);
  expect(text).toContain("--- Page 1 ---\nALPHA-P1");
  expect(text).toContain("ALPHA-P3");
  await expect(page.getByLabel("Preview")).toHaveValue(/ALPHA-P2/);
});

test("JPG to PDF: images become pages in order", async ({ page, baseURL }) => {
  const seen = await guardNetwork(page);
  await openTool(page, "jpg-to-pdf");
  await chooseFiles(page, ["landscape.png", "portrait.png", "not-a-pdf.pdf"]);
  await expect(page.getByText("isn't a JPG, PNG, WebP or GIF image")).toBeVisible();
  await expect(page.getByText("400 × 200 px")).toBeVisible();
  await page.getByRole("button", { name: "Move portrait.png up" }).click();
  const { bytes } = await runAndDownload(page, "Create PDF", /ready/);
  const info = await pdfInfo(bytes);
  expect(info.numPages).toBe(2);
  expect(info.pages[0]).toMatchObject({ width: 595, height: 842 });
  expect(info.pages[1]).toMatchObject({ width: 842, height: 595 });
  expectPrivate(seen, baseURL!, ["landscape", "portrait"]);
});
