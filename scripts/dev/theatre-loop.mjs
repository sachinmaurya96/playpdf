import { chromium } from "@playwright/test";
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
await p.goto("http://localhost:3001/", { waitUntil: "networkidle" });
const fig = p.locator("figure").first();
const read = async () => p.evaluate(() => {
  const st = document.querySelector("[data-mode]");
  const pressed = [...document.querySelectorAll('[aria-label="Illustrated actions"] button')].find((x) => x.getAttribute("aria-pressed") === "true")?.textContent;
  return { mode: st.dataset.mode, phase: st.dataset.phase, auto: !!st.dataset.autoplay, pressed, caption: document.querySelector("figcaption").textContent, live: document.querySelector("figcaption").getAttribute("aria-live") };
});
const log = [];
for (const t of [600, 2000, 5800, 9600, 13400, 17200]) {
  await p.waitForTimeout(t - (log.length ? log[log.length - 1].t : 0));
  const s = await read();
  log.push({ t, ...s });
  if (t === 2000 || t === 9600) await fig.screenshot({ path: `screenshots/loop-${t}.png` });
}
console.table(log.map(({ t, mode, phase, auto, pressed, live, caption }) => ({ t, mode, phase, auto, pressed, live, caption: caption.slice(0, 50) })));
await p.getByRole("button", { name: "Pause the animation" }).click();
const a = await read(); await p.waitForTimeout(4500); const b2 = await read();
console.log("paused stays:", a.mode === b2.mode && a.phase === b2.phase, "| live when paused:", b2.live);
await p.getByRole("button", { name: "Play the animation" }).click();
await p.getByRole("button", { name: "Protect", exact: true }).click();
await p.waitForTimeout(800);
console.log("after user click:", await read(), "| play button shown:", await p.getByRole("button", { name: "Play the animation" }).count());
const rm = await b.newPage({ reducedMotion: "reduce", viewport: { width: 1280, height: 860 } });
await rm.goto("http://localhost:3001/", { waitUntil: "networkidle" });
await rm.waitForTimeout(5000);
console.log("reduced motion:", await rm.evaluate(() => document.querySelector("[data-mode]").dataset.phase), "pause button:", await rm.getByRole("button", { name: /animation/ }).count());
await b.close();
