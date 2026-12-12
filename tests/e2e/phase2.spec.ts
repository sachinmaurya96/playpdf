import { expect, test, type Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { allObjectText } from "@/engines/pdf/metadata";
import { chooseFiles, downloadBytes, expectPrivate, guardNetwork, marker, openTool, pdfInfo, pdfTexts } from "./utils";

async function download(page: Page) {
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download/ }).first().click()]);
  return { name: d.suggestedFilename(), bytes: await downloadBytes(d) };
}

async function openWith(bytes: Uint8Array, password?: string) {
  const task = getDocument({ data: bytes.slice(), password, verbosity: 0, disableFontFace: true });
  try {
    const doc = await task.promise;
    const n = doc.numPages;
    await task.destroy();
    return { pages: n };
  } catch (e) {
    await task.destroy();
    return { error: (e as { code?: number }).code };
  }
}

test("Protect PDF: AES-256 output needs the password, which never leaves the page", async ({ page, baseURL }) => {
  const seen = await guardNetwork(page);
  await openTool(page, "protect-pdf");
  await chooseFiles(page, ["beta.pdf"]);
  await expect(page.getByText(/^2 pages ·/)).toBeVisible();
  const pw = "correct horse battery";
  await page.getByLabel("Password to open the PDF").fill(pw);
  await page.getByLabel("Confirm password").fill("different");
  await expect(page.getByText("The passwords don't match.").first()).toBeVisible();
  await page.getByLabel("Confirm password").fill(pw);
  await page.getByRole("button", { name: "Protect PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your protected PDF is ready" })).toBeVisible();
  await expect(page.getByText("Verified: opens only with the password")).toBeVisible();
  const { bytes, name } = await download(page);
  expect(name).toBe("beta-protected.pdf");
  expect(await openWith(bytes)).toEqual({ error: 1 });
  expect(await openWith(bytes, "wrong")).toEqual({ error: 2 });
  expect(await openWith(bytes, pw)).toEqual({ pages: 2 });
  // Password fields are cleared after use.
  await page.getByRole("button", { name: "Change settings" }).click();
  await expect(page.getByLabel("Password to open the PDF")).toHaveValue("");
  expectPrivate(seen, baseURL!, ["beta", "horse", "battery"]);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain("horse");
});

test("Unlock PDF: wrong password fails safely, right password unlocks", async ({ page }) => {
  await openTool(page, "unlock-pdf");
  await chooseFiles(page, ["encrypted.pdf"]);
  await expect(page.getByText("This PDF needs a password to open.")).toBeVisible();
  await page.getByLabel("Current password").fill("nope");
  await page.getByRole("checkbox", { name: /I own this document/ }).check();
  await page.getByRole("button", { name: "Remove password", exact: true }).click();
  await expect(page.getByText("That password didn't open the file.")).toBeVisible();
  await page.getByLabel("Current password").fill("test-pass-123");
  await page.getByRole("button", { name: "Remove password", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your unlocked PDF is ready" })).toBeVisible();
  const { bytes } = await download(page);
  expect(await openWith(bytes)).toEqual({ pages: 2 });
  expect((await pdfTexts(bytes)).map(marker)).toEqual(["BETA-P1", "BETA-P2"]);
});

test("Unlock PDF: restriction-only and unprotected files", async ({ page }) => {
  await openTool(page, "unlock-pdf");
  await chooseFiles(page, ["restricted.pdf"]);
  await expect(page.getByText(/opens without a password but has permission limits/)).toBeVisible();
  await expect(page.getByLabel("Current password")).toHaveCount(0);
  await page.getByRole("checkbox", { name: /I own this document/ }).check();
  await page.getByRole("button", { name: "Remove password", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your unlocked PDF is ready" })).toBeVisible();
  await page.getByRole("button", { name: "Clear and start over" }).click();
  await chooseFiles(page, ["alpha.pdf"]);
  await expect(page.getByText("This PDF isn't password-protected")).toBeVisible();
});

test("Compress PDF: recompressing images shrinks the file and keeps text", async ({ page }) => {
  await openTool(page, "compress-pdf");
  await chooseFiles(page, ["photos.pdf"]);
  await expect(page.getByText(/^2 pages ·/)).toBeVisible();
  await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your compressed PDF is ready" })).toBeVisible();
  await expect(page.getByText(/% smaller \(/)).toBeVisible();
  const { bytes } = await download(page);
  expect(bytes.length).toBeLessThan(3_399_884 / 3);
  expect((await pdfTexts(bytes)).map(marker)).toEqual(["PHOTO-P1", "PHOTO-P2"]);
});

test("Compress PDF: maximum mode rasterises pages at original size", async ({ page }) => {
  await openTool(page, "compress-pdf");
  await chooseFiles(page, ["alpha.pdf"]);
  await expect(page.getByText(/^3 pages ·/)).toBeVisible();
  await page.getByRole("radio", { name: /Maximum/ }).check();
  await page.getByLabel("Page resolution").selectOption("96");
  await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your compressed PDF is ready" })).toBeVisible();
  const { bytes } = await download(page);
  const info = await pdfInfo(bytes);
  expect(info.pages.map((p) => [p.width, p.height])).toEqual([[595, 842], [595, 842], [595, 842]]);
  expect((await pdfTexts(bytes)).join("").trim()).toBe("");
});

test("Remove Metadata: lists, removes and verifies", async ({ page }) => {
  await openTool(page, "remove-pdf-metadata");
  await chooseFiles(page, ["metadata.pdf"]);
  await expect(page.getByText("Example Author CANARY-AUTHOR")).toBeVisible();
  await expect(page.getByText("1 XMP metadata block")).toBeVisible();
  await expect(page.getByText("1 attached file")).toBeVisible();
  await page.getByRole("button", { name: "Remove metadata", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your cleaned PDF is ready" })).toBeVisible();
  await expect(page.getByText("Verified: no properties or XMP remain")).toBeVisible();
  const { bytes } = await download(page);
  const all = await allObjectText(bytes);
  for (const c of ["CANARY-TITLE", "CANARY-AUTHOR", "CANARY-XMP", "CANARY-ATTACHMENT", "Synthetic Writer"]) expect(all).not.toContain(c);
  expect(await pdfTexts(bytes)).toEqual(["Metadata fixture body"]);
});
