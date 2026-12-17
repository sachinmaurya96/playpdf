import { routedTools } from "./routes";
import { SEO_PAGES } from "./seo";
import { TOOL_CONTENT } from "./tool-content";

export function socialImages() {
  return [
    ...Object.entries(SEO_PAGES).map(([path, page]) => ({
      image: `${path === "/" ? "home" : path.replace(/\//g, "")}.png`,
      title: page.imageTitle,
      description: page.imageDescription,
      label: path === "/studio/" ? "PLAYPDF STUDIO" : "PRIVATE PDF WORKSPACE",
    })),
    ...routedTools().map((tool) => ({
      image: `${tool.slug}.png`,
      title: tool.name,
      description: TOOL_CONTENT[tool.slug].summary,
      label: tool.status === "ready" ? "FREE ONLINE PDF TOOL" : "EXPERIMENTAL PDF TOOL",
    })),
  ];
}
