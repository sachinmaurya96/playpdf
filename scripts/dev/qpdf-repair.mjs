import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const createModule = require("@neslinesli93/qpdf-wasm");
const q = await createModule({ locateFile: () => require.resolve("@neslinesli93/qpdf-wasm/dist/qpdf.wasm"), noInitialRun: true });
q.FS.writeFile("/input.pdf", readFileSync(process.argv[2]));
let rc; try { rc = q.callMain(["/input.pdf", "/output.pdf"]); } catch (e) { rc = e.status; }
console.log("rc", rc);
