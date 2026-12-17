import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
  vi.stubEnv("PLAYPDF_NOINDEX", "0");
});
afterEach(() => vi.unstubAllEnvs());

describe("SEO and indexing", () => {
  it("indexes the verified domain even without a build-time URL", async () => {
    const site = await import("@/lib/site");
    const robots = (await import("@/app/robots")).default();
    expect(site.IS_INDEXABLE).toBe(true);
    expect(site.absoluteUrl("/merge-pdf/")).toBe("https://playpdf.browserailab.com/merge-pdf/");
    expect(robots.rules).toEqual({ userAgent: "*", allow: "/" });
    expect(robots.sitemap).toBe("https://playpdf.browserailab.com/sitemap.xml");
  });

  it.each([
    ["VERCEL_ENV", "preview"],
    ["VERCEL_ENV", "development"],
    ["NODE_ENV", "development"],
    ["PLAYPDF_NOINDEX", "1"],
    ["NEXT_PUBLIC_SITE_URL", "https://staging.example.com"],
  ])("keeps staging out of search when %s=%s", async (key, value) => {
    vi.stubEnv(key, value);
    const site = await import("@/lib/site");
    const seo = await import("@/lib/seo");
    const sitemap = (await import("@/app/sitemap")).default();
    const robots = (await import("@/app/robots")).default();
    expect(site.IS_INDEXABLE).toBe(false);
    expect(seo.robotsMetadata()).toMatchObject({ index: false });
    expect(sitemap).toEqual([]);
    expect(robots.rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it.each(["javascript:alert(1)", "https://example.com/path", "https://example.com/?q=1", "https://user:password@example.com", "https://example.com/#fragment"])("rejects malformed canonical origins: %s", async (value) => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", value);
    await expect(import("@/lib/site")).rejects.toThrow();
  });

  it("gives every sitemap URL unique metadata and a generated social image", async () => {
    const { SEO_PAGES, pageMetadata, createMetadata } = await import("@/lib/seo");
    const { socialImages } = await import("@/lib/social-images");
    const { routedTools } = await import("@/lib/routes");
    const { TOOL_CONTENT } = await import("@/lib/tool-content");
    const sitemap = (await import("@/app/sitemap")).default();
    const imageNames = socialImages().map((card) => card.image);
    const canonicals = new Set<string>();
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const entry of sitemap) {
      const path = new URL(entry.url).pathname;
      const tool = routedTools().find((t) => path === `/${t.slug}/`);
      const metadata = path in SEO_PAGES
        ? pageMetadata(path as keyof typeof SEO_PAGES)
        : createMetadata({ path, title: TOOL_CONTENT[tool!.slug].seoTitle, description: TOOL_CONTENT[tool!.slug].seoDescription });
      expect(metadata.alternates?.canonical).toBe(entry.url);
      expect(metadata.robots).toMatchObject({ index: true, follow: true });
      expect(metadata.openGraph).toMatchObject({ url: entry.url, description: metadata.description });
      expect(metadata.twitter).toMatchObject({ card: "summary_large_image", description: metadata.description });
      const image = (metadata.openGraph?.images as { url: string }[])[0].url;
      expect(imageNames).toContain(new URL(image).pathname.split("/").at(-1));
      canonicals.add(String(metadata.alternates?.canonical));
      titles.add((metadata.title as { absolute: string }).absolute);
      descriptions.add(metadata.description!);
    }
    expect(canonicals.size).toBe(sitemap.length);
    expect(titles.size).toBe(sitemap.length);
    expect(descriptions.size).toBe(sitemap.length);
    expect(new Set(imageNames).size).toBe(imageNames.length);
    for (const tool of routedTools().filter((tool) => tool.status !== "ready")) {
      expect(sitemap.some((entry) => entry.url.endsWith(`/${tool.slug}/`))).toBe(false);
      expect(createMetadata({ path: `/${tool.slug}/`, title: tool.name, description: tool.short, index: false }).robots).toMatchObject({ index: false });
    }
  });
});
