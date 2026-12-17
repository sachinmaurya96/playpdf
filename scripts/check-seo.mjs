// Audit the actual exported HTML: no server or JavaScript execution required.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(process.cwd(), "out");
const read = (path) => readFileSync(join(root, path), "utf8");
const decode = (value) => value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map(([tag]) =>
  Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name, decode(value)])));
function pages(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = join(dir, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith("_") && entry.name !== "404") return pages(file);
    return entry.name === "index.html" ? [file] : [];
  });
}

const home = read("index.html");
const homeTags = tags(home, "meta");
const preview = homeTags.some((tag) => tag.name === "robots" && tag.content.includes("noindex"));
const canonicalOrigin = new URL(tags(home, "link").find((tag) => tag.rel === "canonical").href).origin;
if (process.argv.includes("--expect-indexable")) assert.equal(preview, false, "Production homepage must be indexable");
const sitemap = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => decode(url));
assert.equal(new Set(sitemap).size, sitemap.length, "Duplicate sitemap URLs");
const indexed = [];
const titles = new Set();
const descriptions = new Set();
let checked = 0;
for (const file of pages(root)) {
  const html = readFileSync(file, "utf8");
  const head = html.split("</head>")[0];
  const path = relative(root, file).replace(/index\.html$/, "");
  const url = `${canonicalOrigin}/${path}`;
  const meta = tags(head, "meta");
  function value(name) {
    const found = meta.filter((tag) => tag.name === name || tag.property === name);
    assert.equal(found.length, 1, `${path}: expected one ${name}`);
    assert.ok(found[0].content, `${path}: empty ${name}`);
    return found[0].content;
  }
  const canonical = tags(head, "link").filter((tag) => tag.rel === "canonical");
  assert.equal(canonical.length, 1, `${path}: exactly one canonical`);
  assert.equal(canonical[0].href, url, `${path}: canonical URL`);
  const title = decode(/<title>(.*?)<\/title>/.exec(head)?.[1] ?? "");
  assert.ok(title && !titles.has(title), `${path}: missing or duplicate title`);
  titles.add(title);
  const description = value("description");
  assert.ok(!descriptions.has(description), `${path}: duplicate description`);
  descriptions.add(description);
  assert.equal(value("og:title"), title, `${path}: OG title matches search title`);
  assert.equal(value("twitter:title"), title, `${path}: Twitter title matches search title`);
  assert.equal(value("og:description"), description);
  assert.equal(value("twitter:description"), description);
  assert.equal(value("og:url"), url);
  assert.equal(value("og:type"), "website");
  assert.equal(value("twitter:card"), "summary_large_image");
  assert.equal(value("og:image:width"), "1200");
  assert.equal(value("og:image:height"), "630");
  assert.ok(value("og:image:alt"));
  assert.ok(value("twitter:image:alt"));
  const image = new URL(value("og:image"));
  assert.equal(image.origin, canonicalOrigin);
  assert.equal(value("twitter:image"), image.href);
  const png = readFileSync(join(root, image.pathname));
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${path}: real PNG image`);
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1, `${path}: one server-rendered h1`);
  const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(([, json]) => JSON.parse(json));
  assert.ok(schemas.length, `${path}: structured data`);
  const schemaText = JSON.stringify(schemas);
  assert.ok(!schemaText.includes("undefined") && !schemaText.includes("localhost"));
  assert.ok(schemaText.includes('"WebSite"'), `${path}: site identity`);
  const noindex = value("robots").includes("noindex");
  assert.equal(value("googlebot").includes("noindex"), noindex);
  if (!noindex) indexed.push(url);
  if (preview) assert.ok(noindex, `${path}: preview must not be indexed`);
  checked++;
}
assert.deepEqual([...sitemap].sort(), indexed.sort(), "Sitemap must match indexable pages exactly");
const robots = read("robots.txt");
assert.ok(robots.includes(preview ? "Disallow: /" : "Allow: /"));
if (!preview) assert.ok(robots.includes(`Sitemap: ${canonicalOrigin}/sitemap.xml`));
const notFoundRobots = tags(read("404.html"), "meta").filter((tag) => tag.name === "robots");
assert.ok(notFoundRobots.some((tag) => tag.content.includes("noindex")), "404 must be noindex");
console.log(`SEO audit passed: ${checked} pages, ${sitemap.length} indexable URLs, matching 1200×630 OG/Twitter PNGs, valid JSON-LD, canonicals, headings and robots (${preview ? "preview" : "production"}).`);
