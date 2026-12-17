import { expect, test } from "@playwright/test";

const origin = "https://playpdf.browserailab.com";

test.describe("search and social crawlers", () => {
  test.use({ javaScriptEnabled: false, userAgent: "facebookexternalhit/1.1" });

  test("public pages expose complete metadata and content without JavaScript", async ({ page }) => {
    for (const path of ["/", "/dashboard/", "/studio/", "/merge-pdf/", "/about/", "/privacy/", "/terms/", "/licenses/", "/accessibility/"]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute("href", `${origin}${path}`);
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /^index, follow/);
      await expect(page.locator('head meta[property="og:title"]')).toHaveAttribute("content", await page.title());
      await expect(page.locator('head meta[name="twitter:title"]')).toHaveAttribute("content", await page.title());
      await expect(page.locator('head meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
      await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute("content", /^https:\/\/playpdf\.browserailab\.com\/og\/.+\.png$/);
      await expect(page.locator("h1")).toBeVisible();
      const schemas = await page.locator('script[type="application/ld+json"]').allTextContents();
      expect(schemas.length).toBeGreaterThan(0);
      for (const schema of schemas) expect(() => JSON.parse(schema)).not.toThrow();
    }
  });

  test("social images and brand assets are publicly served with image MIME types", async ({ request }) => {
    for (const path of ["/og/home.png", "/og/studio.png", "/og/merge-pdf.png", "/brand-icon.png", "/apple-touch-icon.png"]) {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toBe("image/png");
      const png = await response.body();
      expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      if (path.startsWith("/og/")) {
        expect(png.readUInt32BE(16)).toBe(1200);
        expect(png.readUInt32BE(20)).toBe(630);
      }
    }
    const favicon = await request.get("/favicon.ico");
    expect(favicon.status()).toBe(200);
    expect(favicon.headers()["content-type"]).toBe("image/x-icon");
  });

  test("robots and sitemap advertise canonical public URLs", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
    expect(await robots.text()).not.toContain("Disallow: /");
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain(`<loc>${origin}/merge-pdf/</loc>`);
    expect(xml).not.toContain("/repair-pdf/");
    expect(xml).not.toContain("/word-to-pdf/");
  });

  test("missing pages return a genuine 404 and noindex", async ({ page }) => {
    const response = await page.goto("/this-tool-does-not-exist/");
    expect(response?.status()).toBe(404);
    // Next.js also inserts its own noindex directive for the 404 response.
    const directives = await page.locator('meta[name="robots"]').evaluateAll((elements) => elements.map((element) => element.getAttribute("content")));
    expect(directives.length).toBeGreaterThan(0);
    expect(directives.every((content) => content?.includes("noindex"))).toBe(true);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  });
});

test("client navigation updates social metadata and query filters keep the canonical URL", async ({ page }) => {
  await page.goto("/");
  await page.locator('a[href="/merge-pdf/"]').first().click();
  await expect(page).toHaveURL(/\/merge-pdf\/$/);
  await expect(page).toHaveTitle("Merge PDF Files Privately in Your Browser | PlayPDF");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", `${origin}/og/merge-pdf.png`);
  await page.goto("/dashboard/?category=organize&q=merge");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/dashboard/`);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `${origin}/dashboard/`);
});
