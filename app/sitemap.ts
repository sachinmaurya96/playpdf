import type { MetadataRoute } from "next";
import { readyTools } from "@/lib/catalog";
import { TOOL_CONTENT } from "@/lib/tool-content";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

const PAGES = ["/", "/studio/", "/dashboard/", "/privacy/", "/about/", "/accessibility/", "/terms/", "/licenses/"];

/** Canonical ready routes only; empty until a production origin is configured. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const tools = readyTools()
    .filter((t) => t.slug in TOOL_CONTENT)
    .map((t) => `/${t.slug}/`);
  return [...PAGES, ...tools].map((path) => ({ url: `${SITE_URL}${path}` }));
}
