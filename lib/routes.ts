import { TOOLS, type ToolDef } from "./catalog";
import { TOOL_CONTENT } from "./tool-content";

/**
 * Tools that get a public route: ready or experimental, with written content.
 * PLAYPDF_DEV_PREVIEW=1 (build/dev only) also renders tools that have a
 * workspace but are still being verified; those pages are marked and noindexed.
 */
export const DEV_PREVIEW = process.env.PLAYPDF_DEV_PREVIEW === "1";

export function routedTools(): ToolDef[] {
  return TOOLS.filter((t) => t.slug in TOOL_CONTENT && (t.status !== "planned" || DEV_PREVIEW));
}

export function relatedTools(slugs: string[]): ToolDef[] {
  return slugs
    .map((s) => TOOLS.find((t) => t.slug === s))
    .filter((t): t is ToolDef => !!t && (t.status === "ready" || t.status === "experimental"));
}
