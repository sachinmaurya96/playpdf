import { chromium } from "@playwright/test";
const [w = "1440", h = "900"] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: Number(w), height: Number(h) } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
await p.goto("http://localhost:3217/studio/", { waitUntil: "networkidle" });
await p.screenshot({ path: `screenshots/studio-empty-${w}.png` });
await p.locator('input[type=file]').first().setInputFiles("tests/fixtures/generated/manual.pdf");
await p.waitForTimeout(2500);
if (Number(w) >= 1100) {
  await p.getByRole("tab", { name: "Insert" }).click();
  await p.getByRole("button", { name: "Text box" }).first().click();
  const page1 = p.locator("[data-page-root]").first();
  const box = await page1.boundingBox();
  await p.mouse.click(box.x + 80, box.y + 300);
  await p.keyboard.type("Added in Studio");
  await p.mouse.click(box.x + 20, box.y + box.height - 20);
  await p.getByRole("button", { name: "Rectangle" }).click();
  await p.mouse.move(box.x + 300, box.y + 260); await p.mouse.down(); await p.mouse.move(box.x + 420, box.y + 330, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(800);
}
await p.screenshot({ path: `screenshots/studio-doc-${w}.png` });
console.log("errors:", JSON.stringify(errors.slice(0, 3)).slice(0, 900));
await b.close();
