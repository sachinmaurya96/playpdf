import { expect, test, type Page } from "@playwright/test";
import { downloadBytes, guardNetwork, pdfTexts } from "./utils";

// Voice typing records in the tab and transcribes with Whisper on this device.
// The default suite checks everything before the model download; the @ai test
// test in voice-ai.spec.ts speaks a synthetic sentence through a fake microphone into the real model.

async function write(page: Page) {
  await page.goto("/studio/");
  await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Blank", exact: true }).click();
  const b = (await page.locator("[data-page-root]").first().boundingBox())!;
  await page.mouse.click(b.x + 80, b.y + 160);
  const field = page.getByRole("textbox", { name: "Write on the page" });
  await expect(field).toBeFocused();
  return field;
}

/** Counts microphone requests without touching a real device. */
async function countMic(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __mic: number };
    w.__mic = 0;
    const md = navigator.mediaDevices;
    if (md) md.getUserMedia = () => { w.__mic++; return Promise.reject(new DOMException("blocked in test", "NotAllowedError")); };
  });
}

async function exportPdf(page: Page) {
  await page.getByRole("button", { name: "Export", exact: true }).first().click();
  const d = page.getByRole("dialog", { name: "Export" });
  const [dl] = await Promise.all([page.waitForEvent("download"), d.getByRole("button", { name: "Export", exact: true }).click()]);
  return pdfTexts(await downloadBytes(dl));
}

test("voice typing is easy to find, asks before downloading the speech model, and never opens the microphone first", async ({ page }) => {
  await countMic(page);
  const seen = await guardNetwork(page);
  const field = await write(page);
  await field.fill("Typed before voice");
  // Always-visible entry points: the top bar and the Home ribbon, as well as the mic beside the cursor.
  await expect(page.getByRole("banner").getByRole("button", { name: "Voice typing" })).toBeVisible();
  await expect(page.getByRole("tabpanel").getByRole("button", { name: "Voice" })).toBeVisible();
  await page.locator("[data-page-root]").getByRole("button", { name: "Voice typing" }).click();
  const panel = page.getByRole("region", { name: "Voice typing" });
  // A small pill, not a dialog: one line about the one-time download, and a button.
  await expect(panel.getByText(/one-time .* download.*your voice stays on this device/i)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Download" })).toBeVisible();
  expect((await panel.boundingBox())!.height).toBeLessThan(90);
  // The cursor stays in the writing while the panel is open.
  await expect(field).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as { __mic: number }).__mic)).toBe(0);
  expect(seen.filter((r) => /huggingface|hf\.co/.test(r.url))).toEqual([]);
  await panel.getByRole("button", { name: "Close voice typing" }).click();
  await expect(panel).toHaveCount(0);
  await expect(field).toHaveValue("Typed before voice");
});

test("Enter saves a text box, Shift+Enter adds a line, and re-editing doesn't wipe the text", async ({ page }) => {
  await page.goto("/studio/");
  await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Blank", exact: true }).click();
  const p1 = page.locator("[data-page-root]").first();
  const b = (await p1.boundingBox())!;
  await page.getByRole("tabpanel").getByRole("button", { name: "Text box", exact: true }).click();
  await page.mouse.click(b.x + 80, b.y + 200);
  await page.keyboard.type("First line");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Second line");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Edit text" })).toHaveCount(0);
  await expect(p1.locator('[data-type="text"]')).toHaveText("First line\nSecond line");
  // Double-click the end of the second line to edit again: the cursor goes there, and typing
  // adds to the text instead of replacing it (or a word of it).
  const end = await p1.locator('[data-type="text"]').evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode()) && !node.textContent!.includes("Second line"));
    const i = node!.textContent!.indexOf("Second line") + "Second line".length;
    const r = document.createRange();
    r.setStart(node!, i - 1);
    r.setEnd(node!, i);
    const b = r.getBoundingClientRect();
    return { x: b.right - 1, y: b.top + b.height / 2 };
  });
  await page.mouse.dblclick(end.x, end.y);
  await page.keyboard.type(" and more");
  await page.keyboard.press("Enter");
  await expect(p1.locator('[data-type="text"]')).toHaveText("First line\nSecond line and more");
  expect((await exportPdf(page)).join(" ")).toContain("Second line and more");
});

test("Enter that confirms an input-method word doesn't end the writing block", async ({ page }) => {
  const field = await write(page);
  await field.fill("नमस्ते");
  // An IME's confirming Enter arrives with isComposing set.
  await field.dispatchEvent("keydown", { key: "Enter", keyCode: 229, isComposing: true, bubbles: true });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("नमस्ते");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-page-root]").first().locator('[data-type="text"]').first()).toHaveText("नमस्ते");
});

test("leaving with words typed in an unfinished writing block asks first", async ({ page }) => {
  await write(page);
  await page.keyboard.type("Not on the page yet");
  const dialog = new Promise<string>((res) => page.once("dialog", (d) => { res(d.type()); void d.dismiss(); }));
  await page.close({ runBeforeUnload: true });
  expect(await dialog).toBe("beforeunload");
});

test("clicking elsewhere on the page keeps what was typed, in a writing block and in a text box", async ({ page }) => {
  await page.goto("/studio/");
  await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Blank", exact: true }).click();
  const p1 = page.locator("[data-page-root]").first();
  const b = (await p1.boundingBox())!;
  const texts = p1.locator('[data-type="text"]');
  // Writing block: clicking elsewhere opens a new block there; the first one is saved.
  await page.mouse.click(b.x + 60, b.y + 60);
  await page.keyboard.type("Composer words");
  await page.mouse.click(b.x + 160, b.y + 220);
  await expect(texts).toHaveText(["Composer words"]);
  await page.keyboard.press("Escape");
  // Text box: every keystroke is on the page straight away.
  await page.getByRole("tabpanel").getByRole("button", { name: "Text box", exact: true }).click();
  await page.mouse.click(b.x + 60, b.y + 300);
  await page.keyboard.type("Textbox words");
  await page.mouse.click(b.x + 160, b.y + 140);
  await expect(texts).toHaveText(["Composer words", "Textbox words"]);
  await page.keyboard.press("Escape");
  // Re-editing, then clicking away: kept, and one Undo restores the previous text.
  await p1.getByText("Textbox words").dblclick();
  await page.keyboard.type(" plus");
  await page.mouse.click(b.x + 160, b.y + 140);
  await page.keyboard.press("Escape");
  await expect(texts.nth(1)).toHaveText("Textbox words plus");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(texts.nth(1)).toHaveText("Textbox words");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(texts.nth(1)).toHaveText("Textbox words plus");
  // And it survives a reload.
  page.on("dialog", (d) => void d.accept());
  await page.reload();
  await expect(page.locator("[data-page-root]").first().locator('[data-type="text"]')).toHaveText(["Composer words", "Textbox words plus"]);
});

test("@desktop-only style and font pickers show each choice in its own look, work by keyboard, and Hindi exports", async ({ page }, info) => {
  await page.goto("/studio/");
  await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Blank", exact: true }).click();
  // Ribbon style picker: each style drawn as it looks.
  await page.getByRole("button", { name: "Text style preset" }).click();
  const styles = page.getByRole("listbox", { name: "Text style preset" });
  const titleSize = await styles.getByRole("option", { name: "Title", exact: true }).locator("span").nth(1).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const captionSize = await styles.getByRole("option", { name: "Caption" }).locator("span").nth(1).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(titleSize).toBeGreaterThan(captionSize);
  await page.screenshot({ path: info.outputPath("style-picker.png") });
  await styles.getByRole("option", { name: "Heading", exact: true }).click();
  await expect(styles).toHaveCount(0);
  const p1 = page.locator("[data-page-root]").first();
  await expect(p1.getByText("Heading")).toBeVisible();
  // Font picker in the properties panel, by keyboard: type to jump, Enter to choose.
  const font = page.getByRole("complementary", { name: "Properties" }).getByRole("button", { name: "Font" });
  await font.focus();
  await page.keyboard.press("ArrowDown");
  const fonts = page.getByRole("listbox", { name: "Font" });
  await expect(fonts).toBeFocused();
  expect(await fonts.getByRole("option").count()).toBeGreaterThanOrEqual(20);
  await page.keyboard.type("hind");
  await page.screenshot({ path: info.outputPath("font-picker.png") });
  await page.keyboard.press("Enter");
  await expect(fonts).toHaveCount(0);
  await expect(font).toHaveText(/Hind/);
  // Hindi in the box exports as Hindi text.
  await p1.getByText("Heading").dblclick();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("नमस्ते, हिंदी");
  await page.keyboard.press("Enter");
  const texts = (await exportPdf(page)).join(" ");
  expect(texts).toContain("नमस्ते");
  expect(texts).toContain(",");
});
