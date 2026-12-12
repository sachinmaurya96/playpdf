import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const createModule = require("@neslinesli93/qpdf-wasm");
const q = await createModule({ locateFile: () => require.resolve("@neslinesli93/qpdf-wasm/dist/qpdf.wasm"), noInitialRun: true });
q.callMain(["--help=all"]);
