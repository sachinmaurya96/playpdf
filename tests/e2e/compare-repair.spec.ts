import { expect, test } from "@playwright/test";
import { fixture, downloadBytes, openTool, pdfInfo, pdfTexts } from "./utils";
import { readForm } from "@/engines/pdf/forms";

test("Compare PDF: word-level changes and visual difference", async ({ page }) => {
  await openTool(page, "compare-pdf");
  await page.locator('input[type="file"]').nth(0).setInputFiles(fixture("contract-v1.pdf"));
  await expect(page.getByText("contract-v1.pdf")).toBeVisible();
  await page.locator('input[type="file"]').nth(0).setInputFiles(fixture("contract-v2.pdf"));
  await expect(page.getByText("contract-v2.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
  await expect(page.getByRole("heading", { name: "1 page with differences" })).toBeVisible();
  await expect(page.locator("del").filter({ hasText: "100" })).toBeVisible();
  await expect(page.locator("ins").filter({ hasText: "120" })).toBeVisible();
  await expect(page.locator("ins").filter({ hasText: "Payment is due in advance." })).toBeVisible();
  await page.getByRole("button", { name: "Show visual differences" }).click();
  await expect(page.getByRole("img", { name: "Areas that differ on page 1, highlighted in red" })).toBeVisible();
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download report" }).click()]);
  const text = new TextDecoder().decode(await downloadBytes(d));
  expect(text).toContain("- 100");
  expect(text).toContain("+ 120");
});

test("Compare PDF: identical files", async ({ page }) => {
  await openTool(page, "compare-pdf");
  await page.locator('input[type="file"]').nth(0).setInputFiles(fixture("alpha.pdf"));
  await expect(page.getByText("alpha.pdf")).toBeVisible();
  await page.locator('input[type="file"]').nth(0).setInputFiles(fixture("alpha.pdf"));
  await expect(page.getByText("alpha.pdf")).toHaveCount(2);
  await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No differences found" })).toBeVisible();
});

test("Repair PDF: rebuilds a file with a broken cross-reference offset", async ({ page }) => {
  await openTool(page, "repair-pdf");
  await page.locator('input[type="file"]').first().setInputFiles(fixture("damaged-xref.pdf"));
  await page.getByRole("button", { name: "Repair PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "A repaired copy is ready" })).toBeVisible();
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download/ }).first().click()]);
  const bytes = await downloadBytes(d);
  expect((await pdfInfo(bytes)).numPages).toBe(2);
  expect((await pdfTexts(bytes)).map((t) => t.trim())).toEqual(["DAMAGED-P1", "DAMAGED-P2"]);
});

test("Repair PDF: fails safely on unrecoverable files", async ({ page }) => {
  await openTool(page, "repair-pdf");
  await page.locator('input[type="file"]').first().setInputFiles(fixture("truncated.pdf"));
  await page.getByRole("button", { name: "Repair PDF", exact: true }).click();
  await expect(page.getByText(/This file couldn't be read|too damaged/).first()).toBeVisible();
});

test("PDF Forms: fill, verify and flatten", async ({ page }) => {
  await openTool(page, "pdf-forms");
  await page.locator('input[type="file"]').first().setInputFiles(fixture("form.pdf"));
  await expect(page.getByText("3 fields")).toBeVisible();
  await page.getByLabel("Member full name").fill("Sam Example");
  await page.getByLabel("Accept terms").check();
  await page.getByLabel("Membership level").selectOption("Plus");
  await page.getByRole("button", { name: "Save filled PDF", exact: true }).click();
  await expect(page.getByText("Verified: saved values read back correctly")).toBeVisible();
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download/ }).first().click()]);
  const r = await readForm(await downloadBytes(d));
  expect(Object.fromEntries(r.fields.map((f) => [f.name, f.value]))).toEqual({ "member.full_name": "Sam Example", accept_terms: true, membership_level: "Plus" });
});

test("Extract Images: embedded picture saved at full resolution", async ({ page }) => {
  await openTool(page, "extract-pdf-images");
  await page.locator('input[type="file"]').first().setInputFiles(fixture("photos.pdf"));
  await expect(page.getByText(/^2 pages ·/)).toBeVisible();
  await page.getByRole("button", { name: "Extract images", exact: true }).click();
  await expect(page.getByRole("heading", { name: "1 image extracted" })).toBeVisible();
  await expect(page.getByText("1400 × 1000 px")).toBeVisible();
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download/ }).first().click()]);
  expect(d.suggestedFilename()).toBe("photos-image-1.png");
  const b = await downloadBytes(d);
  expect([b[0], b[1], b[2], b[3]]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  expect(new DataView(b.buffer, b.byteOffset).getUint32(16)).toBe(1400);
});

test("Extract Images: clear message when there are no images", async ({ page }) => {
  await openTool(page, "extract-pdf-images");
  await page.locator('input[type="file"]').first().setInputFiles(fixture("alpha.pdf"));
  await page.getByRole("button", { name: "Extract images", exact: true }).click();
  await expect(page.getByText(/No embedded images were found/).first()).toBeVisible();
});
