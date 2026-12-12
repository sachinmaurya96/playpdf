// Reads the Studio document's text as it would be exported: text added in
// Studio is included, anything under a redaction box is left out, and
// sticky-note text (an annotation, not page text) is added on its page.
// Used by Studio's document tools and its Chat panel. Nothing leaves the device.
import type { PageLines } from "../analysis";
import { getDoc } from "./docs";
import { getState } from "./store";
import type { StudioObject, StudioPage } from "./types";

export async function readDocument(): Promise<PageLines[]> {
  const { pageLines } = await import("../text-extract");
  const { buildPdf, coveredByRedaction } = await import("./export");
  const st = getState();
  const covered = coveredByRedaction(st);
  const extra = (p: StudioPage, kinds: StudioObject["type"][]) =>
    st.objects
      .filter((o): o is StudioObject & { text: string } => o.pageId === p.id && kinds.includes(o.type) && !covered.has(o.id) && "text" in o && !!o.text.trim())
      .map((o) => ({ text: o.text.replace(/\s+/g, " ").trim(), x: o.x, y: p.height - o.y, height: 12 }));
  const pages: PageLines[] = [];
  try {
    const { openPdf } = await import("../pdfjs");
    const opened = await openPdf(new Uint8Array(await buildPdf(st, st.pages.map((p) => p.id), () => {})));
    try {
      for (let i = 0; i < st.pages.length; i++) {
        const p = st.pages[i];
        pages.push({ page: i + 1, width: p.width, height: p.height, lines: [...(await pageLines(await opened.doc.getPage(i + 1))), ...extra(p, ["note"])] });
      }
    } finally {
      await opened.close();
    }
  } catch {
    // The document couldn't be composed (e.g. text the export can't embed): read the original
    // pages, skipping any that have redaction boxes, plus the added text.
    pages.length = 0;
    for (let i = 0; i < st.pages.length; i++) {
      const p = st.pages[i];
      const doc = p.docId && !st.objects.some((o) => o.pageId === p.id && o.type === "redact") ? getDoc(p.docId) : null;
      pages.push({ page: i + 1, width: p.width, height: p.height, lines: [...(doc ? await pageLines(await doc.getPage(p.srcIndex + 1)) : []), ...extra(p, ["text", "note"])] });
    }
  }
  return pages;
}
