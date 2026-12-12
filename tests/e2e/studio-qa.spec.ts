// Regressions for the Studio defects found in the 2026-12-11 QA audit (QA_REPORT.md).
import { expect, test, type Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { downloadBytes, fixture, pdfInfo, pdfTexts } from "./utils";

async function openStudio(page: Page) {
  await page.goto("/studio/");
  await page.locator('input[type="file"]').first().setInputFiles(fixture("alpha.pdf"));
  await expect(page.locator("[data-page-root]").first()).toBeVisible();
  await expect(page.getByText(/^Page 1 of/)).toBeVisible();
}

async function exportPdf(page: Page, setup?: (d: ReturnType<Page["getByRole"]>) => Promise<void>) {
  await page.getByRole("button", { name: "Export", exact: true }).first().click();
  const d = page.getByRole("dialog", { name: "Export", exact: true });
  if (setup) await setup(d);
  const [dl] = await Promise.all([page.waitForEvent("download"), d.getByRole("button", { name: "Export", exact: true }).click()]);
  const bytes = await downloadBytes(dl);
  await expect(d.getByText(/^Saved /)).toBeVisible();
  await d.getByRole("button", { name: "Close", exact: true }).click();
  return bytes;
}

async function addText(page: Page, x: number, y: number, text: string, index = 0) {
  const b = (await page.locator("[data-page-root]").nth(index).boundingBox())!;
  await page.getByRole("button", { name: "Text tool", exact: true }).click();
  await page.mouse.click(b.x + x, b.y + y);
  await page.keyboard.type(text);
  await page.keyboard.press("Escape");
}

async function redact(page: Page, x0: number, y0: number, x1: number, y1: number, index = 0) {
  const b = (await page.locator("[data-page-root]").nth(index).boundingBox())!;
  await page.getByRole("button", { name: "Redact tool", exact: true }).click();
  await page.mouse.move(b.x + x0, b.y + y0);
  await page.mouse.down();
  await page.mouse.move(b.x + x1, b.y + y1, { steps: 5 });
  await page.mouse.up();
}

/** Text, annotations and attachments of a PDF, read independently of Studio. */
async function inspect(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  const annots: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    for (const a of await (await doc.getPage(i)).getAnnotations()) annots.push(`${a.subtype}:${a.contentsObj?.str ?? ""}:${a.url ?? ""}`);
  }
  const attachments = [...((await doc.getAttachments()) ?? new Map()).keys()];
  await task.destroy();
  return { annots, attachments };
}

test.describe("@desktop-only Studio QA regressions", () => {
  test("redaction removes added text under the box and keeps text beside it", async ({ page }) => {
    await openStudio(page);
    await addText(page, 80, 120, "PRIVATE-ADDED-TEXT-4182");
    await addText(page, 80, 300, "VISIBLE-ADDED-TEXT");
    await redact(page, 60, 100, 430, 180);
    await expect(page.locator('[data-page-root] [data-type="redact"]')).toHaveCount(1);
    const bytes = await exportPdf(page);
    const texts = await pdfTexts(bytes);
    expect(texts.join(" ")).not.toContain("PRIVATE-ADDED-TEXT-4182");
    // Text clear of the box stays real, selectable text; other pages are untouched.
    expect(texts[0]).toContain("VISIBLE-ADDED-TEXT");
    expect(texts[1]).toContain("ALPHA-P2");
    const raw = new TextDecoder("latin1").decode(bytes);
    expect(raw).not.toContain("PRIVATE-ADDED-TEXT-4182");
  });

  test("redaction on a new blank page removes added text, notes and links under the box", async ({ page }) => {
    await page.goto("/studio/");
    await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Blank", exact: true }).click();
    await addText(page, 80, 120, "BLANK-PAGE-SECRET-77");
    await redact(page, 60, 90, 460, 180);
    const bytes = await exportPdf(page);
    expect((await pdfTexts(bytes)).join(" ")).not.toContain("BLANK-PAGE-SECRET-77");
    const { annots } = await inspect(bytes);
    expect(annots.join(" ")).not.toContain("BLANK-PAGE-SECRET-77");
  });

  test("exporting selected pages keeps other pages' changes unsaved; a full export saves", async ({ page }) => {
    await openStudio(page);
    await addText(page, 80, 320, "UNEXPORTED-EDIT");
    await expect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
    await page.getByRole("checkbox", { name: "Select page 2", exact: true }).check();
    const part = await exportPdf(page, async (d) => {
      await d.getByRole("radio", { name: "Selected (1)", exact: true }).check();
    });
    expect((await pdfInfo(part)).numPages).toBe(1);
    expect((await pdfTexts(part)).join(" ")).not.toContain("UNEXPORTED-EDIT");
    await expect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
    const all = await exportPdf(page, async (d) => {
      await d.getByRole("radio", { name: /^All/ }).check();
    });
    expect((await pdfTexts(all)).join(" ")).toContain("UNEXPORTED-EDIT");
    await expect(page.getByText("Unsaved changes", { exact: true })).toHaveCount(0);
  });

  test("the Export dialog keeps keyboard focus inside and returns it on close", async ({ page }) => {
    await openStudio(page);
    const opener = page.getByRole("button", { name: "Export", exact: true }).first();
    await opener.click();
    const d = page.getByRole("dialog", { name: "Export", exact: true });
    await expect(d.getByLabel("Format", { exact: true })).toBeFocused();
    await d.getByRole("button", { name: "Export", exact: true }).focus();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      expect(await d.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Shift+Tab");
    expect(await d.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    // The editor behind can't be reached.
    expect(await page.locator("main#main").evaluate((el) => el.closest("[inert]") !== null)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(d).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(await page.locator("[inert]").count()).toBe(0);
  });

  test("personal-data scan includes added text and leaves out redacted text", async ({ page }) => {
    await openStudio(page);
    await addText(page, 80, 300, "Contact audit.person@example.com");
    await addText(page, 80, 120, "Hidden hidden.person@example.com");
    await redact(page, 60, 100, 460, 180);
    await page.getByRole("tab", { name: "AI", exact: true }).click();
    await page.getByText("Document tools (no download)", { exact: true }).click();
    await page.getByRole("button", { name: "Find personal data", exact: true }).click();
    const out = page.locator("pre");
    await expect(out).toContainText("Email");
    await expect(out).toContainText("Page 1");
    await expect(out).not.toContainText("Reading the document");
    // Results are masked, so check the count: only the visible address is found.
    expect((await out.innerText()).match(/Email/g)?.length).toBe(1);
  });

  test("a local video imports under the production CSP and exports its exact bytes", async ({ page }) => {
    const blocked: string[] = [];
    page.on("console", (m) => {
      if (/Content Security Policy|media-src/i.test(m.text())) blocked.push(m.text());
    });
    await openStudio(page);
    const video = await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 90;
      const ctx = canvas.getContext("2d")!;
      const stream = canvas.captureStream(10);
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
      const done = new Promise<number[]>((resolve) => {
        rec.ondataavailable = (e) => chunks.push(e.data);
        rec.onstop = () => void new Blob(chunks, { type: "video/webm" }).arrayBuffer().then((b) => resolve(Array.from(new Uint8Array(b))));
      });
      rec.start();
      let f = 0;
      const timer = setInterval(() => {
        ctx.fillStyle = f++ % 2 ? "#2563eb" : "#14213d";
        ctx.fillRect(0, 0, 160, 90);
      }, 70);
      await new Promise((r) => setTimeout(r, 1000));
      clearInterval(timer);
      rec.stop();
      const bytes = await done;
      stream.getTracks().forEach((t) => t.stop());
      return bytes;
    });
    await page.getByRole("tab", { name: "Insert", exact: true }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("tabpanel").getByRole("button", { name: "Video", exact: true }).click();
    await (await chooser).setFiles({ name: "qa-clip.webm", mimeType: "video/webm", buffer: Buffer.from(video) });
    await expect(page.locator('[data-page-root] [data-type="video"]')).toHaveCount(1);
    const bytes = await exportPdf(page);
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    const doc = await task.promise;
    // PDF.js 6 lists attachments in a Map and loads their bytes separately.
    const list = (await doc.getAttachments()) ?? new Map();
    const id = [...list].find(([, a]) => a.filename === "qa-clip.webm")?.[0];
    expect(id).toBeTruthy();
    const content = await doc.getAttachmentContent(id!);
    expect(Array.from(content ?? [])).toEqual(video);
    await task.destroy();
    expect(blocked).toEqual([]);
  });
});
