import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { allObjectText } from "@/engines/pdf/metadata";
import { readFileSync } from "node:fs";
import { chooseFiles, downloadBytes, fixture, pdfInfo, pdfTexts } from "./utils";

async function open(page: Page, file = "alpha.pdf") {
  await page.goto("/studio/");
  await chooseFiles(page, [file]);
  await expect(page.locator("[data-page-root]").first()).toBeVisible();
}
async function convert(page: Page, all = false) {
  await page.getByRole("tab", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "Edit PDF text", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit existing PDF text" });
  if (all) await dialog.getByLabel("Pages to convert").selectOption("all");
  await dialog.getByRole("button", { name: "Make text editable" }).click();
  return dialog;
}
async function exportPdf(page: Page) {
  await page.getByRole("button", { name: "Export", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Export", exact: true });
  const dl = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export", exact: true }).click();
  const bytes = await downloadBytes(await dl);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  return bytes;
}

test("uploaded PDF text: replace existing words and remove original glyphs from the artwork and exported text", async ({ page }, info) => {
  await open(page);
  const dialog = await convert(page);
  await expect(dialog).toBeHidden();
  const first = page.locator("[data-page-root]").first();
  const heading = first.locator('[data-type="text"]').filter({ hasText: "ALPHA-P1" });
  await expect(heading).toBeVisible();
  await heading.dblclick();
  await page.getByRole("textbox", { name: "Edit text", exact: true }).fill("Updated invoice title");
  await page.getByRole("textbox", { name: "Edit text", exact: true }).press("Enter");
  const background = first.locator("canvas[data-page-background]");
  await expect(background).toHaveAttribute("data-ready", "true");
  const darkGreen = await background.evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] > data[i] * 1.3 && data[i + 1] > data[i + 2] * 1.1 && data[i + 1] < 180) count++;
    return count;
  });
  expect(darkGreen, "source heading glyphs must not remain in the background").toBe(0);
  const lightGreen = await background.evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i] < 240 && data[i + 1] > data[i] && data[i + 2] > 200 && data[i + 2] < 240) count++;
    return count;
  });
  expect(lightGreen, "the original colored artwork must be preserved").toBeGreaterThan(100);
  await first.screenshot({ path: info.outputPath("edited-page.png") });
  const bytes = await exportPdf(page);
  const text = await pdfTexts(bytes);
  expect(text[0]).toContain("Updated invoice title");
  expect(text[0]).not.toContain("ALPHA-P1");
  expect(text[0]).toContain("synthetic page 1");
  expect(text[1]).toContain("ALPHA-P2");
  expect(text[2]).toContain("ALPHA-P3");
  expect(await allObjectText(bytes)).not.toContain("ALPHA-P1");
});

test("uploaded PDF text: conversion is undoable, redoable, and survives reload with its artwork", async ({ page }) => {
  await open(page);
  await expect(await convert(page)).toBeHidden();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator('[data-type="text"]')).toHaveCount(0);
  await expect(page.locator(".textLayer").first()).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(page.locator('[data-type="text"]').first()).toBeVisible();
  // Wait for the actual autosaved page and its background, rather than a fixed delay.
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("playpdf-studio-session") ?? "")).toContain("backgroundAssetId");
  await page.reload();
  await expect(page.locator('[data-type="text"]').filter({ hasText: "ALPHA-P1" })).toBeVisible();
  await expect(page.locator("canvas[data-page-background]")).toBeVisible();
  expect((await pdfTexts(await exportPdf(page)))[0]).toContain("ALPHA-P1");
});

test("uploaded PDF text: all pages become editable and deleting a text box removes the original words", async ({ page }) => {
  await open(page);
  await expect(await convert(page, true)).toBeHidden();
  await expect(page.locator(".textLayer")).toHaveCount(0);
  const heading = page.locator('[data-type="text"]').filter({ hasText: "ALPHA-P1" });
  await heading.click({ button: "right" });
  await page.getByRole("menu").getByRole("menuitem", { name: "Delete", exact: true }).click();
  const text = await pdfTexts(await exportPdf(page));
  expect(text).toHaveLength(3);
  expect(text.join(" ")).not.toContain("ALPHA-P1");
  expect(text[1]).toContain("ALPHA-P2");
});

test("uploaded PDF text: pages with no text fail without modifying the uploaded PDF", async ({ page }) => {
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(readFileSync(fixture("landscape.png")));
  pdf.addPage([400, 200]).drawImage(image, { x: 0, y: 0, width: 400, height: 200 });
  await page.goto("/studio/");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "scanned.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) });
  await expect(page.locator("[data-page-root]")).toBeVisible();
  const dialog = await convert(page);
  await expect(dialog.getByRole("alert")).toContainText("no selectable text");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator("canvas[data-page-background]")).toHaveCount(0);
  expect((await pdfInfo(await exportPdf(page))).numPages).toBe(1);
});

test("uploaded PDF text: double-clicking the original text opens it for editing with the cursor where it was clicked", async ({ page }) => {
  await open(page);
  const span = page.locator(".textLayer span").filter({ hasText: "ALPHA-P1" }).first();
  // Just inside the right edge of the fifth letter: "ALPHA|-P1".
  const at = await span.evaluate((el) => {
    const t = el.firstChild!;
    const i = t.textContent!.indexOf("ALPHA-P1") + 4;
    const r = document.createRange();
    r.setStart(t, i);
    r.setEnd(t, i + 1);
    const b = r.getBoundingClientRect();
    return { x: b.right - 1, y: b.top + b.height / 2 };
  });
  await page.mouse.dblclick(at.x, at.y);
  const editor = page.getByRole("textbox", { name: "Edit text", exact: true });
  await expect(editor).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Edit existing PDF text" })).toHaveCount(0);
  const [value, caret] = await editor.evaluate((el: HTMLTextAreaElement) => [el.value, el.selectionStart] as const);
  expect(Math.abs(caret - (value.indexOf("ALPHA-P1") + 5))).toBeLessThanOrEqual(1);
  await expect(page.getByRole("toolbar", { name: "Text formatting", exact: true })).toBeVisible();
  await editor.evaluate((el: HTMLTextAreaElement) => { const i = el.value.indexOf("ALPHA-P1") + 5; el.setSelectionRange(i, i); });
  await page.keyboard.type("X");
  await editor.press("Enter");
  await expect(page.locator('[data-type="text"]').filter({ hasText: "ALPHAX-P1" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator('[data-type="text"]').filter({ hasText: "ALPHA-P1" })).toBeVisible();
});

test("uploaded PDF text: a page with form fields stays editable, with the fields kept as part of the page", async ({ page }) => {
  await open(page, "form.pdf");
  const root = page.locator("[data-page-root]").first();
  await root.locator(".textLayer span").filter({ hasText: "Membership form" }).first().dblclick();
  const editor = page.getByRole("textbox", { name: "Edit text", exact: true });
  await expect(editor).toBeVisible();
  // Shown in the status bar (desktop) and a notice (every screen).
  await expect(page.getByText(/form fields are now part of the page/).locator("visible=true").first()).toBeVisible();
  await editor.fill("Club membership form");
  await editor.press("Enter");
  // The fields' boxes are drawn into the page's picture rather than lost.
  const background = root.locator("canvas[data-page-background]");
  await expect(background).toHaveAttribute("data-ready", "true");
  const inked = await background.evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200) count++;
    return count;
  });
  expect(inked, "form field boxes must remain visible").toBeGreaterThan(200);
  const text = await pdfTexts(await exportPdf(page));
  expect(text[0]).toContain("Club membership form");
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(root.locator(".textLayer")).toHaveCount(1);
});

test("uploaded PDF text: cropped and rotated pages retain displayed size and editable text", async ({ page }) => {
  await open(page, "mixed.pdf");
  await expect(await convert(page, true)).toBeHidden();
  const bytes = await exportPdf(page);
  const before = await pdfInfo(new Uint8Array(readFileSync(fixture("mixed.pdf"))));
  const after = await pdfInfo(bytes);
  expect(after.pages.map(({ width, height }) => ({ width, height }))).toEqual(before.pages.map(({ width, height }) => ({ width, height })));
  expect((await pdfTexts(bytes)).join(" ")).toContain("MIXED-P5");
});

test("uploaded PDF text: cancelling conversion leaves the original document untouched", async ({ page }) => {
  await open(page, "twenty.pdf");
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const button = [...document.querySelectorAll("button")].find((b) => b.textContent === "Cancel conversion");
      if (button) { observer.disconnect(); button.click(); }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const dialog = await convert(page, true);
  await expect(dialog.getByRole("alert")).toContainText("cancelled");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator('[data-type="text"]')).toHaveCount(0);
  await expect(page.locator("canvas[data-page-background]")).toHaveCount(0);
});

test("uploaded PDF text: clearing an existing line deletes its words instead of restoring them", async ({ page }) => {
  await open(page);
  await expect(await convert(page)).toBeHidden();
  await page.locator('[data-type="text"]').filter({ hasText: "ALPHA-P1" }).dblclick();
  const editor = page.getByRole("textbox", { name: "Edit text", exact: true });
  await editor.fill("");
  await editor.press("Enter");
  await expect(page.locator('[data-type="text"]').filter({ hasText: "ALPHA-P1" })).toHaveCount(0);
  expect((await pdfTexts(await exportPdf(page)))[0]).not.toContain("ALPHA-P1");
});

test("page pencil enables only its own page with one click and supports undo", async ({ page }) => {
  await open(page);
  const pages = page.locator("[data-page-root]");
  const target = pages.nth(1);
  const pencil = target.getByRole("button", { name: "Edit PDF page 2", exact: true });
  const box = await pencil.boundingBox();
  const pageBox = await target.boundingBox();
  expect(box!.x - pageBox!.x).toBeLessThan(10);
  expect(box!.y - pageBox!.y).toBeLessThan(10);
  await pencil.click();
  await expect(target.locator('[data-type="text"]').filter({ hasText: "ALPHA-P2" })).toBeVisible();
  await expect(target.locator(".textLayer")).toHaveCount(0);
  await expect(pages.nth(0).locator(".textLayer")).toHaveCount(1);
  await expect(pages.nth(2).locator(".textLayer")).toHaveCount(1);
  await expect(target.getByRole("button", { name: "Page 2 is editable", exact: true })).toBeDisabled();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(target.locator('[data-type="text"]')).toHaveCount(0);
  await expect(target.getByRole("button", { name: "Edit PDF page 2", exact: true })).toBeEnabled();
});

test("converted PDF text: dragging selects words, a click selects the box and a second click edits", async ({ page }, info) => {
  await open(page);
  const root = page.locator("[data-page-root]").first();
  await root.getByRole("button", { name: "Edit PDF page 1", exact: true }).click();
  const heading = root.locator('[data-type="text"]').filter({ hasText: "ALPHA-P1" });
  await expect(heading).toBeVisible();
  const before = await heading.boundingBox();
  const points = await heading.locator("svg text").evaluate((text: SVGTextElement) => {
    const matrix = text.getScreenCTM()!;
    const start = text.getStartPositionOfChar(0);
    const end = text.getStartPositionOfChar(5);
    const height = text.getExtentOfChar(0).height;
    const a = new DOMPoint(start.x + 0.1, start.y - height / 3).matrixTransform(matrix);
    const b = new DOMPoint(end.x - 0.1, end.y - height / 3).matrixTransform(matrix);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  });
  // Dragging across the words selects them, as in a document; the box stays put and unselected.
  await page.mouse.move(points.x1, points.y1);
  await page.mouse.down();
  await page.mouse.move(points.x2, points.y2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe("ALPHA");
  await expect(root.locator("[data-selected]")).toHaveCount(0);
  expect(await heading.boundingBox()).toEqual(before);
  // A page screenshot: scrolling (as an element screenshot does) rightly dismisses the toolbar.
  await page.screenshot({ path: info.outputPath("manual-text-selection.png") });
  // "Edit text" opens the box with those words selected, so typing replaces them.
  await page.getByRole("toolbar", { name: "Selected text", exact: true }).getByRole("button", { name: "Edit text" }).click();
  const editor = page.getByRole("textbox", { name: "Edit text", exact: true });
  await expect(editor).toBeVisible();
  expect(await editor.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe("ALPHA");
  await page.keyboard.type("OMEGA");
  await editor.press("Enter");
  const renamed = root.locator('[data-type="text"]').filter({ hasText: "OMEGA-P1" });
  await expect(renamed).toBeVisible();
  // A click selects the box (handles and formatting bar); clicking it again edits it.
  await root.click({ position: { x: 20, y: 200 } });
  await expect(root.locator("[data-selected]")).toHaveCount(0);
  await renamed.click();
  await expect(renamed).toHaveAttribute("data-selected", "true");
  await expect(page.getByRole("toolbar", { name: "Text formatting", exact: true })).toBeVisible();
  await renamed.click();
  await expect(editor).toBeVisible();
  await editor.press("Escape");
  await root.click({ position: { x: 20, y: 200 } });
  await expect(page.getByRole("textbox", { name: "Write on the page", exact: true })).toHaveCount(0);
});

test("enabling PDF editing preserves original font artwork and page layout", async ({ page }, info) => {
  const pdf = await PDFDocument.create();
  const source = pdf.addPage([420, 320]);
  source.drawRectangle({ x: 10, y: 10, width: 400, height: 300, color: rgb(0.91, 0.95, 0.98) });
  for (const [i, name] of [StandardFonts.TimesRomanBoldItalic, StandardFonts.CourierBold, StandardFonts.HelveticaOblique].entries()) {
    const font = await pdf.embedFont(name);
    source.drawText(["Original serif title gyjp", "Monospaced: W i l l 123", "A tightly fitted line keeps its spacing."][i], { x: 28, y: 255 - i * 65, size: 18, font, color: rgb(0.15, 0.25, 0.45) });
  }
  await page.goto("/studio/");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "font-layout.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) });
  const root = page.locator("[data-page-root]");
  await expect(root.locator(".textLayer span").first()).toBeVisible();
  const original = await root.locator("canvas").evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const size = await root.boundingBox();
  await root.getByRole("button", { name: "Edit PDF page 1", exact: true }).click();
  await expect(root.locator("canvas[data-page-background]")).toHaveAttribute("data-ready", "true");
  // One box per line: fragments of a line (Courier's spaced letters) are joined.
  await expect(root.locator('[data-type="text"] img')).toHaveCount(3);
  expect((await root.boundingBox())!.width).toBe(size!.width);
  expect((await root.boundingBox())!.height).toBe(size!.height);
  const difference = await root.evaluate(async (el, original) => {
    const before = new Image();
    before.src = original;
    await before.decode();
    const canvas = document.createElement("canvas");
    canvas.width = before.width;
    canvas.height = before.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(before, 0, 0);
    const a = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    ctx.drawImage(el.querySelector("canvas")!, 0, 0, canvas.width, canvas.height);
    const bounds = el.getBoundingClientRect();
    const scale = canvas.width / bounds.width;
    for (const img of el.querySelectorAll<HTMLImageElement>('[data-type="text"] img')) {
      await img.decode();
      const box = img.getBoundingClientRect();
      ctx.drawImage(img, (box.x - bounds.x) * scale, (box.y - bounds.y) * scale, box.width * scale, box.height * scale);
    }
    const b = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let total = 0;
    for (let i = 0; i < a.length; i++) if (i % 4 !== 3) total += Math.abs(a[i] - b[i]);
    return total / (canvas.width * canvas.height * 3);
  }, original);
  expect(difference, "enabling editing must preserve the original glyphs and spacing").toBeLessThan(1.5);
  await root.screenshot({ path: info.outputPath("preserved-layout.png") });
  const bytes = await exportPdf(page);
  expect((await pdfTexts(bytes))[0]).toContain("Original serif title gyjp");
  // Reopen the actual download: preserved glyphs must survive PDF export too.
  await page.goto("/studio/");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "exported.pdf", mimeType: "application/pdf", buffer: Buffer.from(bytes) });
  await expect(page.locator(".textLayer span").first()).toBeVisible();
  const exportedDifference = await page.locator("[data-page-root] canvas").evaluate(async (canvas: HTMLCanvasElement, original) => {
    const image = new Image();
    image.src = original;
    await image.decode();
    const before = document.createElement("canvas");
    before.width = canvas.width;
    before.height = canvas.height;
    const ctx = before.getContext("2d")!;
    ctx.drawImage(image, 0, 0, before.width, before.height);
    const a = ctx.getImageData(0, 0, before.width, before.height).data;
    const b = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let total = 0;
    for (let i = 0; i < a.length; i++) if (i % 4 !== 3) total += Math.abs(a[i] - b[i]);
    return total / (canvas.width * canvas.height * 3);
  }, original);
  expect(exportedDifference, "the downloaded PDF must keep the same page artwork and glyph positions").toBeLessThan(1.5);
  await page.locator("[data-page-root]").screenshot({ path: info.outputPath("preserved-export.png") });
});
