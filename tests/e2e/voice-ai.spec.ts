import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { downloadBytes, pdfTexts } from "./utils";

// Real end-to-end voice typing: macOS text-to-speech makes a recording, Chrome
// plays it as a fake microphone, and the real Whisper model transcribes it.
const dir = join(process.cwd(), "test-results", "voice");
const wav = join(dir, "spoken.wav");
if (process.env.RUN_AI && process.platform === "darwin" && !existsSync(wav)) {
  mkdirSync(dir, { recursive: true });
  execFileSync("say", ["-o", wav, "--data-format=LEI16@16000", "The warranty lasts five years."]);
}
test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`] } });

async function write(page: Page) {
  await page.goto("/studio/");
  await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Blank", exact: true }).click();
  const b = (await page.locator("[data-page-root]").first().boundingBox())!;
  await page.mouse.click(b.x + 80, b.y + 160);
  const field = page.getByRole("textbox", { name: "Write on the page" });
  await expect(field).toBeFocused();
  return field;
}

async function exportPdf(page: Page) {
  await page.getByRole("button", { name: "Export", exact: true }).first().click();
  const d = page.getByRole("dialog", { name: "Export" });
  const [dl] = await Promise.all([page.waitForEvent("download"), d.getByRole("button", { name: "Export", exact: true }).click()]);
  return pdfTexts(await downloadBytes(dl));
}

test.describe("@ai voice typing with the real Whisper model", () => {
  test.skip(!process.env.RUN_AI, "Set RUN_AI=1 to run tests that download AI models.");
  test.skip(process.platform !== "darwin", "Uses macOS text-to-speech to make the test recording.");
  test.setTimeout(15 * 60_000);
  test("@desktop-only speech recorded in the tab becomes editable text and exports", async ({ page }) => {
    const external: string[] = [];
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (u.protocol.startsWith("http") && u.hostname !== "localhost") external.push(`${r.method()} ${u.hostname}${u.pathname}`);
    });
    const field = await write(page);
    // Tap the mic beside the cursor: one download, then it starts listening by itself.
    await page.locator("[data-page-root]").getByRole("button", { name: "Voice typing" }).click();
    const panel = page.getByRole("region", { name: "Voice typing" });
    await panel.getByRole("button", { name: "Download" }).click();
    const stopBtn = panel.getByRole("button", { name: "Stop voice typing" });
    await expect(stopBtn).toBeVisible({ timeout: 10 * 60_000 });
    // Words appear while still talking, before Stop.
    await expect(field).toHaveValue(/warranty/i, { timeout: 60_000 });
    await expect(stopBtn).toBeVisible();
    await expect(field).toBeFocused();
    await stopBtn.click();
    await expect(panel.getByRole("button", { name: "Start voice typing" })).toBeVisible({ timeout: 2 * 60_000 });
    await expect(field).toHaveValue(/(five|5) years/i);
    await page.keyboard.press("Enter");
    const p1 = page.locator("[data-page-root]").first();
    await expect(p1.locator('[data-type="text"]').first()).toContainText(/warranty/i);

    // With nothing being written, the top-bar button writes into a new text box, live.
    await page.keyboard.press("Escape");
    await panel.getByRole("button", { name: "Close voice typing" }).click();
    await page.getByRole("banner").getByRole("button", { name: "Voice typing" }).click();
    await expect(stopBtn).toBeVisible({ timeout: 2 * 60_000 });
    await expect(p1.locator('[data-type="text"]')).toHaveCount(2, { timeout: 60_000 });
    await expect(p1.locator('[data-type="text"]').nth(1)).toContainText(/warranty/i);
    await stopBtn.click();
    await expect(panel.getByRole("button", { name: "Start voice typing" })).toBeVisible({ timeout: 2 * 60_000 });
    const texts = (await exportPdf(page)).join(" ");
    expect(texts.match(/warranty/gi)?.length).toBeGreaterThanOrEqual(2);
    // Only model files were fetched, with GET; no audio left the device.
    expect(external.length).toBeGreaterThan(0);
    for (const r of external) expect(r).toMatch(/^GET (huggingface\.co|[a-z0-9.-]+\.hf\.co)\//);
    expect(external.some((r) => r.includes("whisper-base"))).toBe(true);
  });
});
