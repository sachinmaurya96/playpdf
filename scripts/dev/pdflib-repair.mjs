import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
const beta = readFileSync("tests/fixtures/generated/beta.pdf", "latin1");
const variants = {
  garbledXref: readFileSync("tests/fixtures/generated/damaged-xref.pdf", "latin1"),
  noXref: beta.replace(/startxref[\s\S]*$/, "%%EOF\n"),
  truncated: readFileSync("tests/fixtures/generated/truncated.pdf", "latin1"),
};
for (const [name, body] of Object.entries(variants)) {
  try {
    const doc = await PDFDocument.load(Buffer.from(body, "latin1"), { updateMetadata: false });
    const out = await doc.save();
    const t = getDocument({ data: out, verbosity: 0 });
    const d = await t.promise;
    console.log(name, "pdf-lib pages", doc.getPageCount(), "-> pdfjs pages", d.numPages);
    await t.destroy();
  } catch (e) { console.log(name, "FAIL", e.message.slice(0, 80)); }
}
