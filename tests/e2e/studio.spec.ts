import { expect, test, type Page } from "@playwright/test";
import { downloadBytes, expectPrivate, fixture, guardNetwork, pdfInfo, pdfTexts } from "./utils";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

async function openStudio(page: Page, file = "manual.pdf") {
  await page.goto("/studio/");
  await page.locator('input[type="file"]').first().setInputFiles(fixture(file));
  await expect(page.locator("[data-page-root]").first()).toBeVisible();
  await expect(page.getByText(/^Page 1 of/)).toBeVisible();
}

async function showPage(page: Page, index: number) {
  await page.getByRole("button", { name: `Go to page ${index + 1}` }).click();
  await page.waitForTimeout(150);
}

async function exportPdf(page: Page, opts: { password?: string } = {}) {
  await page.getByRole("button", { name: "Export", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Export" });
  if (opts.password) {
    await dialog.getByLabel("Password (optional)").fill(opts.password);
    await dialog.getByLabel("Confirm password").fill(opts.password);
  }
  const [d] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Export", exact: true }).click()]);
  await expect(dialog.getByText(/^Saved /)).toBeVisible();
  return { name: d.suggestedFilename(), bytes: await downloadBytes(d) };
}

test.describe("@desktop-only PlayPDF Studio", () => {
  test("edits, undo/redo and export produce a valid PDF with the changes", async ({ page, baseURL }) => {
    const seen = await guardNetwork(page);
    await openStudio(page);
    const p1 = page.locator("[data-page-root]").first();
    const box = (await p1.boundingBox())!;
    await page.getByRole("tab", { name: "Insert" }).click();
    await page.getByRole("button", { name: "Text box" }).first().click();
    await page.mouse.click(box.x + 80, box.y + 420);
    await page.keyboard.type("Studio note 42");
    await page.mouse.click(box.x + 20, box.y + box.height - 30);
    await page.getByRole("tabpanel").getByRole("button", { name: "Rectangle" }).click();
    await page.mouse.move(box.x + 300, box.y + 400);
    await page.mouse.down();
    await page.mouse.move(box.x + 420, box.y + 470, { steps: 4 });
    await page.mouse.up();
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    // Undo removes the rectangle, redo restores it.
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator('[data-type="rect"]')).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await expect(page.locator('[data-type="rect"]')).toHaveCount(1);
    // Organise: rotate page 3 and move page 2 to the top.
    await page.getByRole("button", { name: "Go to page 3" }).click();
    await page.getByRole("tab", { name: "Organize" }).click();
    await page.getByRole("tabpanel").getByRole("button", { name: "Rotate right" }).click();
    await page.getByRole("button", { name: "Move page 2 up" }).click();
    const { bytes, name } = await exportPdf(page);
    expect(name).toBe("manual.pdf");
    const texts = await pdfTexts(bytes);
    expect(texts[0]).toContain("Warranty");
    expect(texts[1]).toContain("Studio note 42");
    const info = await pdfInfo(bytes);
    expect(info.numPages).toBe(3);
    expect(info.pages[2].rotate).toBe(90);
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);
    expectPrivate(seen, baseURL!, ["manual", "Studio note", "warranty"]);
  });

  test("text selection becomes a highlight and a sticky note becomes a real annotation", async ({ page }) => {
    await openStudio(page);
    await showPage(page, 1);
    const span = page.locator("[data-page-root]").nth(1).locator(".textLayer span", { hasText: "five years" }).first();
    await expect(span).toBeAttached();
    await span.selectText();
    await page.locator("[data-page-root]").nth(1).dispatchEvent("pointerup");
    await page.getByRole("toolbar", { name: "Selected text" }).getByRole("button", { name: "Highlight" }).click();
    await expect(page.locator('[data-type="highlight"]').first()).toBeVisible();
    await page.getByRole("tab", { name: "Annotate" }).click();
    await page.getByRole("button", { name: "Sticky note" }).click();
    const p2 = (await page.locator("[data-page-root]").nth(1).boundingBox())!;
    await page.mouse.click(p2.x + 400, p2.y + 100);
    await page.getByRole("textbox", { name: "Comment" }).fill("Check with supplier");
    await page.getByRole("textbox", { name: "Comment" }).blur();
    const { bytes } = await exportPdf(page);
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    const doc = await task.promise;
    const ann = await (await doc.getPage(2)).getAnnotations();
    expect(ann.some((a: { subtype: string; contentsObj?: { str: string } }) => a.subtype === "Text" && a.contentsObj?.str === "Check with supplier")).toBe(true);
    await task.destroy();
  });

  test("redaction permanently removes the underlying text", async ({ page }) => {
    await openStudio(page);
    await showPage(page, 1);
    const span = page.locator("[data-page-root]").nth(1).locator(".textLayer span", { hasText: "five years" }).first();
    await expect(span).toBeAttached();
    await span.selectText();
    await page.locator("[data-page-root]").nth(1).dispatchEvent("pointerup");
    await page.getByRole("toolbar", { name: "Selected text" }).getByRole("button", { name: "Mark for redaction" }).click();
    await expect(page.locator('[data-type="redact"]').first()).toBeVisible();
    const { bytes } = await exportPdf(page);
    const texts = await pdfTexts(bytes);
    expect(texts[1]).not.toMatch(/five years|warranty/i);
    expect(texts[0]).toContain("Aurora");
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("five years");
  });

  test("password-protected export opens only with the password", async ({ page }) => {
    await openStudio(page, "beta.pdf");
    const { bytes } = await exportPdf(page, { password: "studio-pass-1" });
    const bad = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise.then(() => "opened", (e) => e.name);
    expect(bad).toBe("PasswordException");
    const task = getDocument({ data: bytes.slice(), password: "studio-pass-1", verbosity: 0 });
    expect((await task.promise).numPages).toBe(2);
    await task.destroy();
  });

  test("opens encrypted PDFs with their password and merges another PDF", async ({ page }) => {
    await page.goto("/studio/");
    await page.locator('input[type="file"]').first().setInputFiles(fixture("encrypted.pdf"));
    await page.getByLabel("Password", { exact: true }).fill("test-pass-123");
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page.getByText("Page 1 of 2").first()).toBeVisible();
    await page.getByRole("tab", { name: "Organize" }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Merge PDFs" }).click();
    await (await chooser).setFiles(fixture("alpha.pdf"));
    await expect(page.getByText("Page 1 of 5").first()).toBeVisible();
    const { bytes } = await exportPdf(page);
    expect((await pdfTexts(bytes)).map((t) => /([A-Z]+-P\d)/.exec(t)?.[1])).toEqual(["BETA-P1", "BETA-P2", "ALPHA-P1", "ALPHA-P2", "ALPHA-P3"]);
  });

  test("tool pages hand the file to Studio without choosing it again", async ({ page }) => {
    await page.goto("/rotate-pdf/");
    await page.locator('[data-workspace="rotate-pdf"][data-ready]').waitFor();
    await page.locator('input[type="file"]').first().setInputFiles(fixture("alpha.pdf"));
    await page.getByRole("button", { name: "Edit in Studio" }).click();
    await expect(page).toHaveURL(/\/studio\/$/);
    await expect(page.getByText("Page 1 of 3").first()).toBeVisible();
    await expect(page.getByLabel("Document name")).toHaveValue("alpha");
  });

  test("creates a new PDF from a template, with shapes, typography and drawing", async ({ page, baseURL }) => {
    const seen = await guardNetwork(page);
    await page.goto("/studio/");
    await page.getByRole("button", { name: "Create a PDF" }).click();
    const dialog = page.getByRole("dialog", { name: "Create a PDF" });
    await dialog.getByRole("radio", { name: /Presentation/ }).check();
    await dialog.getByLabel("Name", { exact: true }).fill("Pitch deck");
    await dialog.getByLabel("Pages", { exact: true }).fill("2");
    await dialog.getByRole("button", { name: "Create PDF" }).click();
    await expect(page.getByText("Page 1 of 2")).toBeVisible();
    const p1 = page.locator("[data-page-root]").first();
    const box = (await p1.boundingBox())!;
    // A star from the shape picker, with a dashed border.
    await page.getByRole("tab", { name: "Insert" }).click();
    await page.getByLabel("Dashed").check();
    await page.getByRole("tabpanel").getByRole("button", { name: "Shapes" }).click();
    await page.getByLabel("Shape type").selectOption("star");
    await page.mouse.move(box.x + 120, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 220, box.y + 120, { steps: 4 });
    await page.mouse.up();
    await expect(page.locator('[data-type="polygon"]')).toHaveCount(1);
    // Freehand drawing from the Insert tab.
    await page.getByRole("tabpanel").getByRole("button", { name: "Pen" }).click();
    await page.mouse.move(box.x + 100, box.y + box.height - 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + box.height - 60, { steps: 5 });
    await page.mouse.move(box.x + 220, box.y + box.height - 110, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator('[data-type="ink"]')).toHaveCount(1);
    // A text style preset inserts a styled heading.
    await page.getByRole("tab", { name: "Home" }).click();
    await page.getByRole("button", { name: "Text style preset" }).click();
    await page.getByRole("listbox", { name: "Text style preset" }).getByRole("option", { name: "Quote" }).click();
    await expect(p1.getByText("“A memorable quote.”")).toBeVisible();
    const { bytes, name } = await exportPdf(page);
    expect(name).toBe("Pitch deck.pdf");
    const texts = await pdfTexts(bytes);
    expect(texts).toHaveLength(2);
    expect(texts[0]).toContain("Presentation title");
    expect(texts[0]).toContain("A memorable quote.");
    expect(texts[1]).toContain("Slide 2 heading");
    const task = getDocument({ data: new Uint8Array(bytes) });
    expect((await (await task.promise).getPage(1)).view).toEqual([0, 0, 960, 540]);
    await task.destroy();
    expectPrivate(seen, baseURL!, ["Pitch deck", "memorable quote"]);
  });

  test("click-to-write on a blank page, the + menu, live spell check and embedded fonts", async ({ page, baseURL }) => {
    const seen = await guardNetwork(page);
    await page.goto("/studio/");
    await page.getByRole("button", { name: "Blank", exact: true }).click();
    const p1 = page.locator("[data-page-root]").first();
    const box = (await p1.boundingBox())!;
    await page.mouse.click(box.x + 80, box.y + 90);
    await page.keyboard.type("## Weekly plan");
    await page.keyboard.press("Enter");
    // The + menu turns the next block into a bulleted list.
    await page.getByRole("button", { name: "Insert block" }).click();
    await page.getByRole("menuitem", { name: "Bulleted list" }).click();
    await page.keyboard.type("Buy brread");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Call the store");
    // A misspelt word is underlined; clicking it offers corrections from the local dictionary.
    const mark = p1.locator("mark", { hasText: "brread" });
    await expect(mark).toBeVisible();
    const mb = (await mark.boundingBox())!;
    await page.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2);
    const pop = page.getByRole("dialog", { name: "Spelling: brread" });
    await pop.getByRole("button", { name: "bread", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(p1.getByText("Weekly plan")).toBeVisible();
    await expect(p1.getByText("• Buy bread")).toBeVisible();
    // The floating bar switches the heading to an embedded font.
    await p1.getByText("Weekly plan").click();
    const bar = page.getByRole("toolbar", { name: "Text formatting" });
    await bar.getByRole("button", { name: "Font" }).click();
    await page.getByRole("listbox", { name: "Font" }).getByRole("option", { name: "Lora" }).click();
    await bar.getByRole("button", { name: "Italic" }).click();
    const { bytes } = await exportPdf(page);
    const texts = await pdfTexts(bytes);
    expect(texts[0]).toContain("Weekly plan");
    expect(texts[0]).toContain("• Buy bread");
    expect(texts[0]).toContain("• Call the store");
    // Only same-origin requests: dictionary and font files; no model was downloaded.
    expectPrivate(seen, baseURL!, ["Weekly plan", "bread", "store"]);
  });

  test("exports pages as PNG images", async ({ page }) => {
    await openStudio(page, "beta.pdf");
    await page.getByRole("tab", { name: "Convert" }).click();
    await page.getByRole("button", { name: "PNG" }).click();
    const dialog = page.getByRole("dialog", { name: "Export" });
    const [d] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Export", exact: true }).click()]);
    expect(d.suggestedFilename()).toBe("beta-images.zip");
  });
});

test("Studio works on a phone-sized screen", async ({ page }) => {
  await openStudio(page, "alpha.pdf");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole("tab", { name: "Insert" })).toBeVisible();
});
