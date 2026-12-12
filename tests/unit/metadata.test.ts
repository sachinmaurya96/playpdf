import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import { allObjectText, readMetadata, removeMetadata } from "@/engines/pdf/metadata";
import { pageTexts } from "./helpers";

async function withMetadata() {
  const doc = await PDFDocument.create();
  doc.setTitle("CANARY-TITLE-41");
  doc.setAuthor("CANARY-AUTHOR-41");
  doc.setSubject("Subject");
  doc.setKeywords(["kw-41"]);
  const page = doc.addPage([300, 300]);
  page.drawText("Visible body text", { x: 20, y: 250, size: 12, font: await doc.embedFont(StandardFonts.Helvetica) });
  const xmp = doc.context.stream('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:Description>CANARY-XMP-41</rdf:Description></x:xmpmeta>', {
    Type: "Metadata",
    Subtype: "XML",
  });
  doc.catalog.set(PDFName.of("Metadata"), doc.context.register(xmp));
  await doc.attach(new TextEncoder().encode("CANARY-ATTACHMENT-41"), "notes.txt", { mimeType: "text/plain" });
  return doc.save({ useObjectStreams: false });
}

describe("metadata", () => {
  it("lists document properties, XMP and attachments", async () => {
    const r = await readMetadata(await withMetadata());
    expect(r.info.find((i) => i.key === "Title")?.value).toBe("CANARY-TITLE-41");
    expect(r.info.find((i) => i.key === "Author")?.value).toBe("CANARY-AUTHOR-41");
    expect(r.xmpStreams).toBe(1);
    expect(r.attachments).toBe(1);
  });
  it("removes properties and XMP from the file's objects, keeping content", async () => {
    const src = await withMetadata();
    expect(await allObjectText(src)).toContain("CANARY-XMP-41");
    expect(await allObjectText(src)).toContain("CANARY-ATTACHMENT-41");
    const { bytes, removed } = await removeMetadata(src, { attachments: true });
    const all = await allObjectText(bytes);
    for (const c of ["CANARY-TITLE-41", "CANARY-AUTHOR-41", "CANARY-XMP-41", "kw-41", "CANARY-ATTACHMENT-41", "notes.txt"]) expect(all).not.toContain(c);
    expect(removed.infoFields).toBeGreaterThanOrEqual(4);
    expect(removed.xmpStreams).toBe(1);
    expect(removed.attachments).toBe(1);
    const after = await readMetadata(bytes);
    expect(after.info).toEqual([]);
    expect(after.xmpStreams).toBe(0);
    expect(after.attachments).toBe(0);
    expect(await pageTexts(bytes)).toEqual(["Visible body text"]);
  });
  it("keeps attachments when asked", async () => {
    const { bytes } = await removeMetadata(await withMetadata(), { attachments: false });
    expect((await readMetadata(bytes)).attachments).toBe(1);
  });
});
