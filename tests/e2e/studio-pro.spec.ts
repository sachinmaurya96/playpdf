import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";
import { downloadBytes, expectPrivate, fixture, guardNetwork, pdfTexts } from "./utils";

async function openStudio(page: Page, file = "alpha.pdf") {
  await page.goto("/studio/");
  await page.locator('input[type="file"]').first().setInputFiles(fixture(file));
  await expect(page.locator("[data-page-root]").first()).toBeVisible();
  await expect(page.getByText(/^Page 1 of/)).toBeVisible();
}

async function exportPdf(page: Page) {
  await page.getByRole("button", { name: "Export", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Export" });
  const [d] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Export", exact: true }).click()]);
  await expect(dialog.getByText(/^Saved /)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  return downloadBytes(d);
}

/** Everything this origin keeps in IndexedDB for Studio, as raw bytes. */
function studioDb(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ keys: string[]; bytes: number[][] }>((res) => {
        const r = indexedDB.open("playpdf-studio");
        r.onsuccess = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains("blobs")) return res({ keys: [], bytes: [] });
          const t = db.transaction("blobs", "readonly").objectStore("blobs");
          const keys = t.getAllKeys();
          const vals = t.getAll();
          t.transaction.oncomplete = () =>
            res({
              keys: keys.result as string[],
              bytes: (vals.result as { data?: ArrayBuffer }[]).map((v) => (v.data ? Array.from(new Uint8Array(v.data)) : [])),
            });
        };
      }),
  );
}

test.describe("@desktop-only Studio: everyday tools", () => {
  test("⌘K finds and runs any action, including typed page jumps; ? lists shortcuts", async ({ page }) => {
    await openStudio(page);
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Search tools and actions" });
    await expect(palette).toBeVisible();
    await palette.getByRole("combobox").fill("rotate right");
    await expect(palette.getByRole("option").first()).toHaveText(/Rotate page right/);
    await page.keyboard.press("Enter");
    await expect(palette).toBeHidden();
    await expect(page.getByText("Unsaved changes")).toBeVisible();

    await page.getByRole("button", { name: "Search tools and actions" }).click();
    await palette.getByRole("combobox").fill("page 3");
    await expect(palette.getByRole("option").first()).toHaveText(/Go to page 3/);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Page 3 of 3", { exact: true })).toBeVisible();

    await page.keyboard.press("?");
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText("Search tools and actions")).toBeVisible();
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toBeHidden();
  });

  test("drawn signature is placed as a picture and exported", async ({ page }) => {
    await guardNetwork(page);
    await openStudio(page);
    await page.getByRole("button", { name: "Place a signature" }).click();
    const dialog = page.getByRole("dialog", { name: "Add your signature" });
    const pad = dialog.getByRole("img", { name: /Signature pad/ });
    const b = (await pad.boundingBox())!;
    await page.mouse.move(b.x + 40, b.y + b.height * 0.6);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + 40 + i * 25, b.y + b.height * (0.6 + 0.25 * Math.sin(i)), { steps: 2 });
    await page.mouse.up();
    await dialog.getByRole("button", { name: "Insert signature" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-type="image"]')).toHaveCount(1);
    // Pictures get the floating object bar.
    await expect(page.getByRole("toolbar", { name: "Object options" })).toBeVisible();

    const bytes = await exportPdf(page);
    const pdf = await PDFDocument.load(bytes);
    const res = pdf.getPage(0).node.Resources()!;
    const xobjects = res.lookup(PDFName.of("XObject"), PDFDict);
    expect(xobjects.keys().length).toBeGreaterThan(0);
  });

  test("object bar edits shapes; comments list notes; ⌘-scroll zooms", async ({ page }) => {
    await openStudio(page);
    const p1 = page.locator("[data-page-root]").first();
    const box = (await p1.boundingBox())!;
    await page.getByRole("button", { name: "Rectangle tool" }).click();
    await page.mouse.move(box.x + 200, box.y + 300);
    await page.mouse.down();
    await page.mouse.move(box.x + 320, box.y + 380, { steps: 4 });
    await page.mouse.up();
    const bar = page.getByRole("toolbar", { name: "Object options" });
    await expect(bar).toBeVisible();
    await bar.getByRole("button", { name: "Duplicate selection" }).click();
    await expect(page.locator('[data-type="rect"]')).toHaveCount(2);
    await page.getByRole("toolbar", { name: "Object options" }).getByRole("button", { name: "Delete selection" }).click();
    await expect(page.locator('[data-type="rect"]')).toHaveCount(1);

    await page.getByRole("button", { name: "Comment tool" }).click();
    await page.mouse.click(box.x + 120, box.y + 160);
    await page.getByRole("textbox", { name: "Comment" }).fill("Ask about the deadline");
    await page.getByRole("textbox", { name: "Comment" }).blur();
    await page.getByRole("tab", { name: "Comments" }).click();
    await expect(page.getByRole("complementary", { name: "Pages and navigation" }).getByRole("button", { name: /Ask about the deadline/ })).toBeVisible();

    const zoom = page.locator("footer .num").filter({ hasText: "%" });
    await expect(zoom).toHaveText("100%");
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await expect(zoom).not.toHaveText("100%");
  });
});

test.describe("Studio: templates", () => {
  const TEMPLATES: [string, number, string | null][] = [
    ["Blank", 1, null],
    ["Title page", 1, "Document title"],
    ["Lined notes", 1, "Notes"],
    ["Letter", 1, "Write your letter here."],
    ["Presentation", 3, "Presentation title"],
    ["Poster", 1, "HEADLINE"],
  ];
  for (const [name, count, text] of TEMPLATES) {
    test(`${name} opens with its content and fits across the screen`, async ({ page, baseURL }) => {
      const seen = await guardNetwork(page);
      await page.goto("/studio/");
      await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name, exact: true }).click();
      const p1 = page.locator("[data-page-root]").first();
      await expect(page.locator("[data-page-root]")).toHaveCount(count);
      if (text) await expect(p1.getByText(text)).toBeVisible();
      // Wide pages (slides) are zoomed out to fit rather than cut off.
      const pg = (await p1.boundingBox())!;
      const sc = (await page.getByRole("region", { name: "Document pages" }).boundingBox())!;
      expect(pg.x).toBeGreaterThanOrEqual(sc.x - 1);
      expect(pg.x + pg.width).toBeLessThanOrEqual(sc.x + sc.width + 1);
      // Nothing to lose yet, so leaving doesn't ask.
      await expect(page.getByText("Unsaved changes")).toHaveCount(0);
      // Page thumbnails show what's on the page, when the panel is open.
      const thumbs = page.getByRole("complementary", { name: "Pages and navigation" });
      if (text && (await thumbs.isVisible())) await expect(thumbs.locator("li").first().locator("[class*=pagePreviewLayer] > *").first()).toBeAttached();
      expectPrivate(seen, baseURL!, []);
    });
  }

  test("ruled lines in Lined notes are drawn across the page", async ({ page }) => {
    await page.goto("/studio/");
    await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Lined notes", exact: true }).click();
    const p1 = page.locator("[data-page-root]").first();
    const rule = p1.locator('[data-type="line"] line').first();
    const width = await rule.evaluate((el) => el.getBoundingClientRect().width);
    expect(width).toBeGreaterThan(((await p1.boundingBox())!.width) * 0.7);
  });

  test("@desktop-only the Create dialog keeps its buttons on a short laptop screen; double-click creates", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/studio/");
    await page.getByRole("button", { name: "Create a PDF" }).click();
    const dialog = page.getByRole("dialog", { name: "Create a PDF" });
    const create = (await dialog.getByRole("button", { name: "Create PDF" }).boundingBox())!;
    expect(create.y + create.height).toBeLessThanOrEqual(768);
    await expect(dialog.getByRole("radio", { name: /Blank/ })).toBeChecked();
    await dialog.getByText("Poster", { exact: true }).dblclick();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("[data-page-root]").first().getByText("HEADLINE")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Started from the Poster template" })).toBeVisible();
  });

  test("@desktop-only starting a template over edited work asks first", async ({ page }) => {
    await page.goto("/studio/");
    await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Title page", exact: true }).click();
    const p1 = page.locator("[data-page-root]").first();
    await p1.getByText("Document title").dblclick();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Annual report");
    await page.keyboard.press("Escape");
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    const asked: string[] = [];
    page.once("dialog", (d) => { asked.push(d.message()); void d.dismiss(); });
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("dialog", { name: "Search tools and actions" }).getByRole("combobox").fill("template letter");
    await page.keyboard.press("Enter");
    await expect.poll(() => asked.length).toBe(1);
    expect(asked[0]).toContain("Replace the open document?");
    await expect(p1.getByText("Annual report")).toBeVisible();
  });
});

test.describe("@desktop-only Studio: work survives a reload", () => {
  test("reload restores the document and edits; files are stored encrypted; Close erases everything", async ({ page }) => {
    await guardNetwork(page);
    await openStudio(page, "canary.pdf");
    const p1 = page.locator("[data-page-root]").first();
    const box = (await p1.boundingBox())!;
    await page.getByRole("button", { name: "Text tool" }).click();
    await page.mouse.click(box.x + 80, box.y + 420);
    await page.keyboard.type("Kept after reload");
    await page.mouse.click(box.x + 20, box.y + box.height - 30);
    await expect(page.getByText("Unsaved changes")).toBeVisible();

    // Autosave has written the session: state in sessionStorage, the PDF encrypted in IndexedDB.
    await expect.poll(async () => (await studioDb(page)).keys.filter((k) => !k.includes("@")).length).toBe(1);
    const saved = await page.evaluate(() => sessionStorage.getItem("playpdf-studio-session") ?? "");
    expect(saved).toContain("Kept after reload");
    const db = await studioDb(page);
    const raw = Buffer.from(db.bytes.flat()).toString("latin1");
    expect(raw.length).toBeGreaterThan(1000);
    expect(raw).not.toContain("%PDF");
    expect(raw).not.toContain("CANARY");

    await page.reload();
    await expect(page.locator("[data-page-root]").first()).toBeVisible();
    await expect(page.locator("[data-page-root]").first().getByText("Kept after reload")).toBeVisible();
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await expect(page.getByText("Restored your work from this tab")).toBeVisible();
    const texts = await pdfTexts(await exportPdf(page));
    expect(texts.join(" ")).toContain("Kept after reload");

    // Close removes the session at once; the next load starts fresh.
    await page.getByRole("tab", { name: "File" }).click();
    await page.getByRole("tabpanel").getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("button", { name: "Create a PDF" })).toBeVisible();
    await expect.poll(async () => (await studioDb(page)).keys.length).toBe(0);
    expect(await page.evaluate(() => sessionStorage.getItem("playpdf-studio-session"))).toBeNull();
    await page.reload();
    await expect(page.getByRole("button", { name: "Create a PDF" })).toBeVisible();
  });

  test("leaving with work that wasn't exported asks first", async ({ page }) => {
    await page.goto("/studio/");
    await page.getByRole("button", { name: "Blank", exact: true }).click();
    await expect(page.locator("[data-page-root]").first()).toBeVisible();
    // Browsers only allow the prompt after the user has interacted with the page.
    await page.locator("[data-page-root]").first().click({ position: { x: 100, y: 100 } });
    await page.keyboard.type("Draft");
    await page.keyboard.press("Escape");
    const dialog = new Promise<string>((res) => page.once("dialog", (d) => { res(d.type()); void d.dismiss(); }));
    await page.close({ runBeforeUnload: true });
    expect(await dialog).toBe("beforeunload");
  });

  test("keeping work can be turned off for the tab", async ({ page }) => {
    await openStudio(page);
    await page.getByRole("tab", { name: "File" }).click();
    const keep = page.getByRole("tabpanel").getByRole("button", { name: "Keep work on reload" });
    await expect(keep).toHaveAttribute("aria-pressed", "true");
    await keep.click();
    await expect(keep).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => (await studioDb(page)).keys.length).toBe(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Create a PDF" })).toBeVisible();
  });
});

for (const theme of ["light", "dark"] as const) {
  test(`@desktop-only axe: redesigned Studio has no serious violations (${theme})`, async ({ page }) => {
    const { default: AxeBuilder } = await import("@axe-core/playwright");
    const audit = async (label: string) => {
      await page.waitForTimeout(400);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${label}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    };
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/studio/");
    await audit(`welcome ${theme}`);
    await page.locator('input[type="file"]').first().setInputFiles(fixture("alpha.pdf"));
    await expect(page.locator("[data-page-root]").first()).toBeVisible();
    await audit(`document ${theme}`);
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByRole("dialog", { name: "Search tools and actions" })).toBeVisible();
    await audit(`palette ${theme}`);
  });
}

test("+ New in the top bar opens a PDF, creates a new one, or starts a template", async ({ page }) => {
  await page.goto("/studio/");
  const newBtn = page.getByRole("banner").getByRole("button", { name: "New" });
  await expect(newBtn).toBeVisible();
  // Open a PDF from this device.
  await newBtn.click();
  const menu = page.getByRole("menu", { name: "New" });
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  const chooser = page.waitForEvent("filechooser");
  await menu.getByRole("menuitem", { name: /Open a PDF/ }).click();
  await (await chooser).setFiles(fixture("alpha.pdf"));
  await expect(page.getByText("Page 1 of 3", { exact: true })).toBeVisible();
  // Create a new PDF opens the dialog.
  await newBtn.click();
  await menu.getByRole("menuitem", { name: /Create a new PDF/ }).click();
  await expect(page.getByRole("dialog", { name: "Create a PDF" })).toBeVisible();
  await page.keyboard.press("Escape");
  // By keyboard: arrow down to a template and press Enter.
  await newBtn.focus();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Letter" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(page.locator("[data-page-root]").first().getByText("Write your letter here.")).toBeVisible();
  await expect(newBtn).toBeFocused();
});

test("@desktop-only floating toolbars stay inside the page, even for shapes that start above it", async ({ page }) => {
  await page.goto("/studio/");
  await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Poster", exact: true }).click();
  const p1 = page.locator("[data-page-root]").first();
  const pg = (await p1.boundingBox())!;
  const inside = async (name: string) => {
    const bar = (await page.getByRole("toolbar", { name }).boundingBox())!;
    expect(bar.x).toBeGreaterThanOrEqual(pg.x - 1);
    expect(bar.x + bar.width).toBeLessThanOrEqual(pg.x + pg.width + 1);
    expect(bar.y).toBeGreaterThanOrEqual(pg.y - 1);
    // Not hidden behind the ribbon: the top of the bar is the element actually there.
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[role="toolbar"]')?.getAttribute("aria-label"), [bar.x + 12, bar.y + 6]);
    expect(hit).toBe(name);
  };
  // The circle reaches above the top of the page.
  await page.mouse.click(pg.x + pg.width * 0.85, pg.y + pg.height * 0.22);
  await expect(page.getByRole("toolbar", { name: "Object options" })).toBeVisible();
  await inside("Object options");
  await page.keyboard.press("Escape");
  await p1.getByText("HEADLINE").click();
  await expect(page.getByRole("toolbar", { name: "Text formatting" })).toBeVisible();
  await inside("Text formatting");
});

test("@desktop-only Studio Chat tab asks before downloading models and sends nothing", async ({ page, baseURL }) => {
  const seen = await guardNetwork(page);
  await openStudio(page);
  const panel = page.getByRole("complementary", { name: "Properties" });
  const narrow = (await panel.boundingBox())!.width;
  await panel.getByRole("tab", { name: "Chat" }).click();
  // The panel widens for chat, and can be widened further.
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(narrow + 40);
  const wide = (await panel.boundingBox())!.width;
  await panel.getByRole("button", { name: "Make the chat wider" }).click();
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(wide + 40);
  // Analysis comes first, explained step by step; nothing is downloaded until it's asked for.
  await expect(panel.getByText("First, let Studio analyse this document")).toBeVisible();
  await expect(panel.getByText("Build the search index")).toBeVisible();
  await expect(panel.getByRole("button", { name: /Download models .* and analyse/ })).toBeVisible();
  expect(seen.filter((r) => /huggingface|hf\.co/.test(r.url))).toEqual([]);
  expectPrivate(seen, baseURL!, ["ALPHA"]);
});

test("Lock stops all editing until it's unlocked; it starts unlocked and survives a reload", async ({ page }) => {
  await page.goto("/studio/");
  await page.getByRole("region", { name: "Start from a template" }).getByRole("button", { name: "Title page", exact: true }).click();
  const lock = page.getByRole("banner").getByRole("button", { name: /^(Locked|Unlocked)$/ });
  await expect(lock).toHaveAttribute("aria-pressed", "false");
  const p1 = page.locator("[data-page-root]").first();
  await lock.click();
  await expect(lock).toHaveAttribute("aria-pressed", "true");
  // Double-clicking text doesn't edit (locked objects ignore the pointer); editing tools are off.
  const t = (await p1.getByText("Document title").boundingBox())!;
  await page.mouse.dblclick(t.x + 20, t.y + t.height / 2);
  await expect(page.getByRole("textbox", { name: "Edit text" })).toHaveCount(0);
  await expect(page.getByRole("tabpanel").getByRole("button", { name: "Text box", exact: true })).toBeDisabled();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByRole("status").filter({ hasText: "This PDF is locked" }).last()).toBeVisible();
  await expect(p1.getByText("Document title")).toBeVisible();
  // Still kept locked after a reload.
  page.on("dialog", (d) => void d.accept());
  await page.reload();
  await expect(page.getByRole("banner").getByRole("button", { name: "Locked" })).toHaveAttribute("aria-pressed", "true");
  // Unlock: editing works again.
  await page.getByRole("banner").getByRole("button", { name: "Locked" }).click();
  const p1b = page.locator("[data-page-root]").first();
  // Double-click the end of the title: the cursor goes where it was clicked.
  const end = await p1b.getByText("Document title").evaluate((el) => {
    const text = el.firstChild!;
    const r = document.createRange();
    r.setStart(text, text.textContent!.length - 1);
    r.setEnd(text, text.textContent!.length);
    const b = r.getBoundingClientRect();
    return { x: b.right - 1, y: b.top + b.height / 2 };
  });
  await page.mouse.dblclick(end.x, end.y);
  await page.keyboard.type(" v2");
  await page.keyboard.press("Enter");
  await expect(p1b.getByText("Document title v2")).toBeVisible();
});
