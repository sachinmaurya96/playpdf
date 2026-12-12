import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
const require = createRequire(import.meta.url);
const createModule = require("@neslinesli93/qpdf-wasm");
const wasmPath = require.resolve("@neslinesli93/qpdf-wasm/dist/qpdf.wasm");
const out = [];
const q = await createModule({ locateFile: () => wasmPath, noInitialRun: true, print: (s) => out.push(s), printErr: (s) => out.push("ERR " + s) });
console.log("keys", Object.keys(q).filter((k) => /FS|callMain|writeFile/.test(k)));
const input = readFileSync("tests/fixtures/generated/alpha.pdf");
q.FS.writeFile("/in.pdf", input);
let rc = q.callMain(["--version"]);
console.log("version rc", rc, out.splice(0));
rc = q.callMain(["--encrypt", "user-secret", "owner-secret", "256", "--", "/in.pdf", "/enc.pdf"]);
console.log("encrypt rc", rc, out.splice(0));
const enc = q.FS.readFile("/enc.pdf");
console.log("enc size", enc.length);
// independent check
try {
  await getDocument({ data: enc.slice(), verbosity: 0 }).promise;
  console.log("UNEXPECTED: opened without password");
} catch (e) { console.log("no password ->", e.name, e.code); }
try {
  await getDocument({ data: enc.slice(), password: "wrong", verbosity: 0 }).promise;
  console.log("UNEXPECTED: wrong password opened");
} catch (e) { console.log("wrong password ->", e.name, e.code); }
const doc = await getDocument({ data: enc.slice(), password: "user-secret", verbosity: 0 }).promise;
console.log("right password pages", doc.numPages);
rc = q.callMain(["--show-encryption", "/enc.pdf", "--password=user-secret"]);
console.log("show-encryption rc", rc, out.splice(0).join(" | "));
rc = q.callMain(["--decrypt", "--password=user-secret", "/enc.pdf", "/dec.pdf"]);
console.log("decrypt rc", rc, out.splice(0));
const dec = q.FS.readFile("/dec.pdf");
const d2 = await getDocument({ data: dec.slice(), verbosity: 0 }).promise;
console.log("decrypted pages", d2.numPages);
rc = q.callMain(["--decrypt", "--password=nope", "/enc.pdf", "/dec2.pdf"]);
console.log("bad pw decrypt rc", rc, out.splice(0).join(" | "));
rc = q.callMain(["--object-streams=generate", "--compress-streams=y", "--recompress-flate", "--compression-level=9", "/in.pdf", "/c.pdf"]);
console.log("compress rc", rc, out.splice(0), q.FS.readFile("/c.pdf").length, "vs", input.length);
rc = q.callMain(["--check", "/in.pdf"]);
console.log("check rc", rc, out.splice(0).slice(0,3));
