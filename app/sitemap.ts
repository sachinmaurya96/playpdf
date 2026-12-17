import type { MetadataRoute } from "next";
import { readyTools } from "@/lib/catalog";
import { TOOL_CONTENT } from "@/lib/tool-content";
import { absoluteUrl, IS_INDEXABLE } from "@/lib/site";
import { SEO_PAGES } from "@/lib/seo";

export const dynamic = "force-static";

/** Indexable, canonical pages only. Do not invent modification dates. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!IS_INDEXABLE) return [];
  const tools = readyTools()
    .filter((t) => t.slug in TOOL_CONTENT)
    .map((t) => `/${t.slug}/`);
  return [...Object.keys(SEO_PAGES), ...tools].map((path) => ({ url: absoluteUrl(path) }));
}
