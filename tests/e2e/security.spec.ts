import { expect, test } from "@playwright/test";
import { chooseFiles, guardNetwork, expectPrivate, openTool } from "./utils";

// Records CSP violations inside the page and its workers' parent document.
async function trackCsp(page: import("@playwright/test").Page) {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text().slice(0, 200));
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`Refused to ${e.violatedDirective} ${e.blockedURI}`));
  });
  return violations;
}

test("@desktop-only every page has a CSP and loads without violations", async ({ page }) => {
  const violations = await trackCsp(page);
  for (const path of ["/", "/dashboard/", "/privacy/", "/about/", "/licenses/", "/merge-pdf/", "/no-such-page/"]) {
    // Read the policy from the served HTML: deterministic even when the machine is busy.
    const html = (await (await page.goto(path))!.text()) ?? "";
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1].replace(/&#x27;|&#39;/g, "'") ?? `MISSING on ${path}`;
    expect(csp, path).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/[ ]'unsafe-eval'/);
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  expect(violations).toEqual([]);
});

test("@desktop-only PDF.js, pdf-lib worker and QPDF run under the CSP with only same-origin requests", async ({ page, baseURL }) => {
  const violations = await trackCsp(page);
  const seen = await guardNetwork(page);
  await openTool(page, "protect-pdf");
  await chooseFiles(page, ["canary.pdf"]);
  await expect(page.getByText(/^1 page ·/)).toBeVisible();
  await page.getByLabel("Password to open the PDF").fill("csp-test-pass");
  await page.getByLabel("Confirm password").fill("csp-test-pass");
  await page.getByRole("button", { name: "Protect PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your protected PDF is ready" })).toBeVisible();
  await openTool(page, "pdf-to-jpg");
  await chooseFiles(page, ["mixed.pdf"]);
  await page.getByRole("button", { name: "Convert to JPG", exact: true }).click();
  await expect(page.getByRole("heading", { name: /images are ready/ })).toBeVisible();
  expect(violations).toEqual([]);
  expectPrivate(seen, baseURL!, ["canary", "7f3a9c", "csp-test-pass"]);
});

test("@desktop-only works offline once the tool and engine have loaded", async ({ page, context }) => {
  await openTool(page, "merge-pdf");
  await chooseFiles(page, ["alpha.pdf", "beta.pdf"]);
  await expect(page.getByText(/^3 pages ·/)).toBeVisible();
  // Warm the worker chunk, then go offline and process.
  await page.getByRole("button", { name: "Merge PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your merged PDF is ready" })).toBeVisible();
  await page.getByRole("button", { name: "Change settings" }).click();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Merge PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your merged PDF is ready" })).toBeVisible();
  await context.setOffline(false);
});
