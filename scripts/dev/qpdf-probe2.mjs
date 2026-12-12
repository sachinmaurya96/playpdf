import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { PDFDocument, StandardFonts } from "pdf-lib";
const require = createRequire(import.meta.url);
const createModule = require("@neslinesli93/qpdf-wasm");
const q = await createModule({ locateFile: () => require.resolve("@neslinesli93/qpdf-wasm/dist/qpdf.wasm"), noInitialRun: true });
// PDF with a large smooth-gradient RGB image (Flate) + text + metadata
function crc32(buf){let c,crc=0xffffffff;for(let n=0;n<buf.length;n++){c=(crc^buf[n])&0xff;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crc=(crc>>>8)^c;}return crc^0xffffffff}
function png(w,h){const sig=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);const chunk=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc32(td)>>>0);return Buffer.concat([l,td,c])};const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=2;const rows=[];for(let y=0;y<h;y++){const r=Buffer.alloc(1+w*3);for(let x=0;x<w;x++){r[1+x*3]=(x*255/w)|0;r[2+x*3]=(y*255/h)|0;r[3+x*3]=((x*y)%251)}rows.push(r)}return Buffer.concat([sig,chunk("IHDR",ih),chunk("IDAT",deflateSync(Buffer.concat(rows))),chunk("IEND",Buffer.alloc(0))])}
const doc = await PDFDocument.create();
doc.setTitle("Secret title"); doc.setAuthor("Jane Example"); doc.setKeywords(["k1"]); doc.setSubject("subj");
const img = await doc.embedPng(png(1200,900));
const page = doc.addPage([600,450]);
page.drawImage(img,{x:0,y:0,width:600,height:450});
page.drawText("Keep this text", {x:20,y:20,size:20,font: await doc.embedFont(StandardFonts.Helvetica)});
const bytes = await doc.save();
q.FS.writeFile("/in.pdf", bytes);
const tryCmd = (args) => { try { return q.callMain(args); } catch (e) { return "THROW " + e; } };
let rc = tryCmd(["--optimize-images","--jpeg-quality=70","--oi-min-area=0","--object-streams=generate","/in.pdf","/oi.pdf"]);
console.log("optimize-images rc", rc, bytes.length, "->", rc===0||rc===3 ? q.FS.readFile("/oi.pdf").length : "-");
rc = tryCmd(["--remove-info","/in.pdf","/ri.pdf"]); console.log("remove-info rc", rc);
rc = tryCmd(["--remove-metadata","/in.pdf","/rm.pdf"]); console.log("remove-metadata rc", rc);
if (rc===0) { const d = await PDFDocument.load(q.FS.readFile("/rm.pdf")); console.log("after remove-metadata title:", d.getTitle(), "author:", d.getAuthor()); }
// repair truncated file
q.FS.writeFile("/t.pdf", readFileSync("tests/fixtures/generated/truncated.pdf"));
rc = tryCmd(["/t.pdf","/fixed.pdf"]); console.log("repair truncated rc", rc);
