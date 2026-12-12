import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const createModule = require("@neslinesli93/qpdf-wasm");
const text = readFileSync("tests/fixtures/generated/beta.pdf", "latin1");
const variants = {
  noXref: text.replace(/startxref[\s\S]*$/, "%%EOF\n"),
};
for (const [name, body] of Object.entries(variants)) {
  const q = await createModule({ locateFile: () => require.resolve("@neslinesli93/qpdf-wasm/dist/qpdf.wasm"), noInitialRun: true });
  q.FS.writeFile("/input.pdf", Buffer.from(body, "latin1"));
  let rc; try { rc = q.callMain(["/input.pdf", "/output.pdf"]); } catch (e) { rc = e.status; }
  console.log(name, "rc", rc);
}
