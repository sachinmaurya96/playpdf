import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const createModule = require("@neslinesli93/qpdf-wasm");
const wasm = require.resolve("@neslinesli93/qpdf-wasm/dist/qpdf.wasm");
const files = new Map([["/in.pdf", readFileSync("tests/fixtures/generated/alpha.pdf")]]);
async function fresh(args, outName) {
  const q = await createModule({ locateFile: () => wasm, noInitialRun: true, print: () => {}, printErr: () => {} });
  for (const [k, v] of files) q.FS.writeFile(k, v);
  let rc; try { rc = q.callMain(args); } catch (e) { rc = "status " + e.status; }
  if (outName) try { files.set(outName, q.FS.readFile(outName)); } catch {}
  return rc;
}
console.log("enc", await fresh(["--encrypt","--user-password=x","--owner-password=y","--bits=256","--","/in.pdf","/e.pdf"], "/e.pdf"));
console.log("owner-only enc", await fresh(["--encrypt","--user-password=","--owner-password=y","--bits=256","--print=none","--","/in.pdf","/o.pdf"], "/o.pdf"));
console.log("is-enc e", await fresh(["--is-encrypted","/e.pdf"]));
console.log("is-enc o", await fresh(["--is-encrypted","/o.pdf"]));
console.log("is-enc in", await fresh(["--is-encrypted","/in.pdf"]));
console.log("requires-pw e", await fresh(["--requires-password","/e.pdf"]));
console.log("requires-pw o", await fresh(["--requires-password","/o.pdf"]));
console.log("requires-pw in", await fresh(["--requires-password","/in.pdf"]));
console.log("decrypt e wrong", await fresh(["--password=nope","--decrypt","/e.pdf","/d0.pdf"]));
console.log("decrypt e user", await fresh(["--password=x","--decrypt","/e.pdf","/d1.pdf"], "/d1.pdf"));
console.log("decrypt e owner", await fresh(["--password=y","--decrypt","/e.pdf","/d2.pdf"], "/d2.pdf"));
console.log("decrypt o empty", await fresh(["--decrypt","/o.pdf","/d3.pdf"], "/d3.pdf"));
console.log("is-enc d1", await fresh(["--is-encrypted","/d1.pdf"]));
console.log("is-enc d3", await fresh(["--is-encrypted","/d3.pdf"]));
