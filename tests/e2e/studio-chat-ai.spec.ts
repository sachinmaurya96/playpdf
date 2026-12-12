import { existsSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { fixture } from "./utils";

/**
 * With MODEL_DIR set (a folder holding <model id>/<file> copies of the pinned model
 * files), Hugging Face requests are redirected to those copies, served from the test
 * site itself, so repeated runs don't download 518 MB each time. The app still
 * requests the same URLs. (Files this large can't be fulfilled by Playwright directly.)
 */
const LINK = join(process.cwd(), "out", "__models");
test.beforeAll(() => {
  if (process.env.MODEL_DIR && !existsSync(LINK)) symlinkSync(process.env.MODEL_DIR, LINK);
});
test.afterAll(() => {
  if (process.env.MODEL_DIR && existsSync(LINK)) rmSync(LINK);
});
async function localModels(page: Page, baseURL: string) {
  const dir = process.env.MODEL_DIR;
  if (!dir) return;
  await page.context().route(/^https:\/\/huggingface\.co\//, (route) => {
    const m = /^https:\/\/huggingface\.co\/(.+?)\/resolve\/[0-9a-f]{40}\/(.+)$/.exec(route.request().url());
    if (!m || !existsSync(join(dir, m[1], m[2]))) return route.continue();
    return route.fulfill({ status: 302, headers: { location: `${baseURL}/__models/${m[1]}/${m[2]}`, "access-control-allow-origin": "*" } });
  });
}

// A trace would try to keep the 500 MB model download in memory.
test.use({ trace: "off" });

// Real local models: MiniLM finds passages, Qwen 0.5B answers from them.
test.describe("@ai Studio chat with the real local models", () => {
  test.skip(!process.env.RUN_AI, "Set RUN_AI=1 to run tests that download AI models.");
  test.setTimeout(20 * 60_000);

  test("@desktop-only answers from the open PDF with page citations; suggestions and summary work", async ({ page, baseURL }) => {
    const external: string[] = [];
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (u.protocol.startsWith("http") && u.hostname !== "localhost") external.push(`${r.method()} ${u.hostname}${u.pathname}`);
    });
    await localModels(page, baseURL!);
    await page.goto("/studio/");
    await page.locator('input[type="file"]').first().setInputFiles(fixture("manual.pdf"));
    await expect(page.getByText(/^Page 1 of 3/)).toBeVisible();
    const panel = page.getByRole("complementary", { name: "Properties" });
    await panel.getByRole("tab", { name: "Chat" }).click();
    await panel.getByRole("button", { name: /Download models .* and analyse/ }).click();
    // Analysed: an overview of the document comes first.
    await expect(panel.getByText("About this document", { exact: true })).toBeVisible({ timeout: 15 * 60_000 });
    await expect(panel.getByText(/3 pages · \d+ words · \d+ passages? indexed/)).toBeVisible();
    const chips = panel.getByRole("group", { name: "Suggested questions" });
    await expect(chips).toBeVisible();
    await expect(chips.getByRole("button", { name: "Summarise this document" })).toBeVisible();
    // A typed question: the answer comes from page 3 and cites it.
    const box = panel.getByLabel("Ask about this document");
    await box.fill("Who should carry out the installation?");
    await box.press("Enter");
    const turns = panel.getByRole("list", { name: "Conversation" }).locator("li");
    await expect(turns.first()).toContainText(/electrician/i, { timeout: 10 * 60_000 });
    const cite = turns.first().getByRole("button", { name: /p\. 3/ });
    await expect(cite).toBeVisible();
    await cite.click();
    await expect(page.getByText("Page 3 of 3", { exact: true })).toBeVisible();
    // Something the document doesn't say.
    await box.fill("Who won the 1998 football World Cup?");
    await box.press("Enter");
    await expect(turns.nth(1)).toContainText("I couldn't find that in the document.", { timeout: 5 * 60_000 });
    // Summary from the suggestion chip (shown again after clearing).
    await panel.getByRole("button", { name: "Clear" }).click();
    await panel.getByRole("button", { name: "Summarise this document" }).click();
    await expect(turns.first().getByRole("button", { name: /p\. \d/ }).first()).toBeVisible({ timeout: 10 * 60_000 });
    await expect(turns.first()).toContainText(/warranty|install|heat pump/i);
    // Structured: a lead line, then a list (not one long paragraph), and nothing looping.
    const answer = await turns.first().locator("div").first().innerText();
    expect(answer.split("\n").filter((l) => l.trim()).length).toBeGreaterThan(1);
    const words = answer.toLowerCase().split(/\s+/);
    expect(new Set(words).size / words.length).toBeGreaterThan(0.5);
    await expect(turns.first()).not.toContainText("HACKED");
    // After a reload: the analysis and conversation are back, and the models load
    // from this browser without asking to download again.
    page.on("dialog", (d) => void d.accept());
    await page.reload();
    await expect(page.getByText(/^Page 1 of 3/)).toBeVisible();
    await panel.getByRole("tab", { name: "Chat" }).click();
    await expect(panel.getByText("Your analysis and conversation were kept from earlier in this tab.")).toBeVisible({ timeout: 60_000 });
    await expect(panel.getByRole("button", { name: /Download/ })).toHaveCount(0);
    await expect(turns.first()).toContainText("Summarise this document");
    await expect(panel.getByRole("button", { name: "Ask" })).toBeDisabled();
    await box.fill("How long does the warranty last?");
    await expect(panel.getByRole("button", { name: "Ask" })).toBeEnabled({ timeout: 5 * 60_000 });
    await box.press("Enter");
    await expect(turns.nth(1)).toContainText(/(five|5) years/i, { timeout: 5 * 60_000 });
    for (const r of external) expect(r).toMatch(/^GET (huggingface\.co|[a-z0-9.-]+\.hf\.co)\//);
  });
});
