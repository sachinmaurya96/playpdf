import { expect, test } from "@playwright/test";
import { openTool, chooseFiles, downloadBytes, expectPrivate, guardNetwork, marker, pdfInfo, pdfTexts } from "./utils";

test.describe("Merge PDF", () => {
  test("merges files in the chosen order and downloads a valid PDF", async ({ page, baseURL }) => {
    const seen = await guardNetwork(page);
    await openTool(page, "merge-pdf");
    await expect(page.getByRole("heading", { level: 1, name: "Merge PDF" })).toBeVisible();

    await chooseFiles(page, ["alpha.pdf", "beta.pdf", "canary.pdf"]);
    const rows = page.locator("ol li").filter({ hasText: ".pdf" });
    await expect(rows).toHaveCount(3);
    await expect(page.getByText("3 pages ·")).toBeVisible();
    await expect(page.getByText("2 pages ·")).toBeVisible();

    // Keyboard-accessible reorder: move beta to the top, remove canary.
    await page.getByRole("button", { name: "Move beta.pdf up" }).click();
    await page.getByRole("button", { name: "Remove canary.pdf" }).click();
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("beta.pdf");

    // Only pages 3 and 1 of alpha, in that order.
    await page.getByRole("button", { name: "Choose pages" }).nth(1).click();
    await page.getByLabel("Pages to include (1–3)").fill("3, 1");
    await expect(page.getByText("Pages in result")).toBeVisible();
    await expect(page.locator("dd").filter({ hasText: /^4$/ })).toBeVisible();

    await page.getByLabel("Output file name").fill("combined report");
    await page.getByRole("button", { name: "Merge PDF" }).click();
    await expect(page.getByRole("heading", { name: "Your merged PDF is ready" })).toBeVisible();
    await expect(page.getByText("4 pages ·")).toBeVisible();

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download/ }).click()]);
    expect(download.suggestedFilename()).toBe("combined report.pdf");
    const bytes = await downloadBytes(download);
    const texts = (await pdfTexts(bytes)).map(marker);
    expect(texts).toEqual(["BETA-P1", "BETA-P2", "ALPHA-P3", "ALPHA-P1"]);

    expectPrivate(seen, baseURL!, ["alpha", "beta", "canary", "7f3a9c", "combined"]);
  });

  test("keeps rotation and page sizes", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await chooseFiles(page, ["mixed.pdf", "beta.pdf"]);
    await expect(page.getByText("5 pages ·")).toBeVisible();
    await page.getByRole("button", { name: "Merge PDF" }).click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download/ }).click()]);
    const info = await pdfInfo(await downloadBytes(download));
    expect(info.numPages).toBe(7);
    expect(info.pages[1].rotate).toBe(90);
    expect(info.pages[2]).toMatchObject({ width: 842, height: 595 });
    expect(info.pages[3]).toMatchObject({ width: 400, height: 600 }); // crop box 40,40 + 400x600
  });

  test("explains why merging is unavailable and rejects bad files", async ({ page }) => {
    await openTool(page, "merge-pdf");
    const run = page.getByRole("button", { name: "Merge PDF" });
    await expect(run).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByText("Add at least two PDFs to merge.")).toBeVisible();

    await chooseFiles(page, ["not-a-pdf.pdf"]);
    await expect(page.getByText("“not-a-pdf.pdf” isn't a PDF.")).toBeVisible();

    await chooseFiles(page, ["alpha.pdf", "truncated.pdf"]);
    await expect(page.getByText(/couldn't be read|Remove the files/).first()).toBeVisible();
    await expect(run).toHaveAttribute("aria-disabled", "true");
    await run.click({ force: true });
    await expect(page.getByRole("heading", { name: "Your merged PDF is ready" })).toHaveCount(0);
    await page.getByRole("button", { name: "Remove truncated.pdf" }).click();
    await expect(page.getByText("Add at least two PDFs to merge.")).toBeVisible();
  });

  test("invalid page selections block merging with an inline message", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await chooseFiles(page, ["alpha.pdf", "beta.pdf"]);
    await page.getByRole("button", { name: "Choose pages" }).first().click();
    await page.getByLabel("Pages to include (1–3)").fill("2-9");
    await expect(page.getByText("Page 9 doesn't exist. This document has 3 pages.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Merge PDF" })).toHaveAttribute("aria-disabled", "true");
  });

  test("clear releases results and returns to an empty workspace", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await chooseFiles(page, ["alpha.pdf", "beta.pdf"]);
    await page.getByRole("button", { name: "Merge PDF" }).click();
    await expect(page.getByRole("heading", { name: "Your merged PDF is ready" })).toBeVisible();
    await page.getByRole("button", { name: "Clear and start over" }).click();
    await expect(page.getByRole("button", { name: "Choose PDF files" })).toBeVisible();
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(storage).not.toMatch(/alpha|beta|BETA|ALPHA/);
  });
});
