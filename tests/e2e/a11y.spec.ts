import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { chooseFiles, openTool } from "./utils";

async function audit(page: Page, label: string) {
  // Let colour transitions (150–260 ms) settle so axe measures final colours.
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(
    serious.map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
}

for (const theme of ["light", "dark"] as const) {
  test(`@desktop-only axe: key pages have no serious violations (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    for (const path of ["/", "/dashboard/", "/privacy/", "/licenses/"]) {
      await page.goto(path);
      await audit(page, `${path} ${theme}`);
    }
    await openTool(page, "merge-pdf");
    await audit(page, `merge empty ${theme}`);
    await chooseFiles(page, ["alpha.pdf", "beta.pdf"]);
    await expect(page.getByText(/^3 pages ·/)).toBeVisible();
    await audit(page, `merge loaded ${theme}`);
    await page.getByRole("button", { name: "Merge PDF", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Your merged PDF is ready" })).toBeVisible();
    await audit(page, `merge result ${theme}`);
    await openTool(page, "organize-pdf");
    await chooseFiles(page, ["alpha.pdf"]);
    await expect(page.getByText(/^3 pages ·/)).toBeVisible();
    await audit(page, `organize ${theme}`);
  });
}

test("@desktop-only keyboard: skip link and header navigation", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("mobile: no horizontal overflow on key pages", async ({ page }) => {
  for (const path of ["/", "/dashboard/", "/merge-pdf/", "/sign-pdf/", "/privacy/"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
