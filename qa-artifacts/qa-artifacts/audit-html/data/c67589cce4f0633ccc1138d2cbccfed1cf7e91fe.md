# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: audit.spec.ts >> Studio redaction removes added text covered by a redaction box
- Location: qa-artifacts/audit.spec.ts:64:1

# Error details

```
Error: expect(received).not.toContain(expected) // indexOf

Expected substring: not "PRIVATE-ADDED-TEXT-4182"
Received string:        "PRIVATE-ADDED-TEXT-4182 ALPHA-P2  This is synthetic page 2 of 3 in fixture alpha. PlayPDF test content. Nothing here is real. ALPHA-P3  This is synthetic page 3 of 3 in fixture alpha. PlayPDF test content. Nothing here is real."
```

# Page snapshot

```yaml
- generic [active]:
  - link "Skip to content" [ref=e1] [cursor=pointer]:
    - /url: "#main"
  - generic [ref=e2]:
    - banner [ref=e3]:
      - link "PlayPDF home" [ref=e4] [cursor=pointer]:
        - /url: /
        - generic [ref=e9]: Studio
      - generic [ref=e11]:
        - generic [ref=e12]: Document name
        - textbox "Document name" [ref=e13]: alpha
        - generic "Documents are processed in this browser and never uploaded" [ref=e14]: On this device
      - button "Search tools and actions" [ref=e19] [cursor=pointer]:
        - generic [aria-hidden] [ref=e24]: ⌘K
      - generic [ref=e25]:
        - generic [ref=e26]:
          - button "Undo" [ref=e27] [cursor=pointer]
          - button "Redo" [disabled] [ref=e32]
          - button "Keyboard shortcuts" [ref=e37] [cursor=pointer]
        - button "Hide pages panel" [pressed] [ref=e41] [cursor=pointer]
        - button "Hide properties panel" [pressed] [ref=e45] [cursor=pointer]
        - button "Switch to dark theme" [ref=e49] [cursor=pointer]
        - button "Export" [ref=e52] [cursor=pointer]
    - navigation "Editor tools" [ref=e57]:
      - generic [ref=e58]:
        - tablist "Ribbon tabs" [ref=e59]:
          - tab "File" [ref=e60] [cursor=pointer]
          - tab "Home" [selected] [ref=e61] [cursor=pointer]
          - tab "Edit" [ref=e62] [cursor=pointer]
          - tab "Insert" [ref=e63] [cursor=pointer]
          - tab "Annotate" [ref=e64] [cursor=pointer]
          - tab "Organize" [ref=e65] [cursor=pointer]
          - tab "Convert" [ref=e66] [cursor=pointer]
          - tab "Protect" [ref=e67] [cursor=pointer]
          - tab "AI Assistant" [ref=e68] [cursor=pointer]
          - tab "View" [ref=e69] [cursor=pointer]
        - button "Hide the ribbon" [expanded] [ref=e70] [cursor=pointer]
      - tabpanel "Home" [ref=e74]:
        - group "History" [ref=e75]:
          - generic [ref=e76]:
            - button "Undo" [ref=e77] [cursor=pointer]
            - button "Redo" [disabled] [ref=e83]
          - generic [aria-hidden] [ref=e89]: History
        - group "Tools" [ref=e90]:
          - generic [ref=e91]:
            - button "Select" [ref=e92] [cursor=pointer]
            - button "Pan" [ref=e97] [cursor=pointer]
            - button "Text box" [ref=e105] [cursor=pointer]
          - generic [aria-hidden] [ref=e110]: Tools
        - group "Text styles" [ref=e111]:
          - combobox "Text style preset" [ref=e113]:
            - option "Apply style…" [selected]
            - option "Title"
            - option "Heading"
            - option "Subheading"
            - option "Body"
            - option "Quote"
            - option "Caption"
            - option "Bulleted list"
          - generic [aria-hidden] [ref=e114]: Text styles
        - group "Add" [ref=e115]:
          - generic [ref=e116]:
            - button "Image" [ref=e117] [cursor=pointer]
            - button "Signature" [ref=e124] [cursor=pointer]
            - button "Comment" [ref=e129] [cursor=pointer]
          - generic [aria-hidden] [ref=e135]: Add
        - group "Draw" [ref=e136]:
          - generic [ref=e137]:
            - button "Draw" [ref=e138] [cursor=pointer]
            - button "Marker" [ref=e143] [cursor=pointer]
          - generic [aria-hidden] [ref=e149]: Draw
        - group "Selection" [ref=e150]:
          - generic [ref=e151]:
            - button "Duplicate" [ref=e152] [cursor=pointer]
            - button "Delete" [ref=e158] [cursor=pointer]
          - generic [aria-hidden] [ref=e164]: Selection
    - generic [ref=e165]:
      - complementary "Pages and navigation" [ref=e166]:
        - generic [ref=e167]:
          - tablist "Navigator" [ref=e168]:
            - tab "Pages" [selected] [ref=e169] [cursor=pointer]
            - tab "Search" [ref=e170] [cursor=pointer]
            - tab "Outline" [ref=e171] [cursor=pointer]
            - tab "Comments" [ref=e172] [cursor=pointer]
          - toolbar "Page actions" [ref=e173]:
            - button "Rotate left" [ref=e174] [cursor=pointer]
            - button "Rotate right" [ref=e179] [cursor=pointer]
            - button "Duplicate pages" [ref=e184] [cursor=pointer]
            - button "Delete pages" [ref=e189] [cursor=pointer]
            - button "Add blank page after current" [ref=e194] [cursor=pointer]
          - paragraph [ref=e199]: 3 pages · drag to reorder
          - list [ref=e200]:
            - listitem [ref=e201]:
              - button "Go to page 1" [ref=e202] [cursor=pointer]:
                - generic [ref=e203]: "1"
              - checkbox "Select page 1" [ref=e205]
              - generic [ref=e206]:
                - button "Move page 1 up" [disabled] [ref=e207]
                - button "Move page 1 down" [ref=e211] [cursor=pointer]
            - listitem [ref=e215]:
              - button "Go to page 2" [ref=e216] [cursor=pointer]:
                - generic [ref=e217]: "2"
              - checkbox "Select page 2" [ref=e219]
              - generic [ref=e220]:
                - button "Move page 2 up" [ref=e221] [cursor=pointer]
                - button "Move page 2 down" [ref=e225] [cursor=pointer]
            - listitem [ref=e229]:
              - button "Go to page 3" [ref=e230] [cursor=pointer]:
                - generic [ref=e231]: "3"
              - checkbox "Select page 3" [ref=e233]
              - generic [ref=e234]:
                - button "Move page 3 up" [ref=e235] [cursor=pointer]
                - button "Move page 3 down" [disabled] [ref=e239]
      - main [ref=e243]:
        - toolbar "Tools" [ref=e244]:
          - generic [ref=e245]:
            - button "Select tool" [ref=e246] [cursor=pointer]: Select · V
            - button "Pan tool" [ref=e249] [cursor=pointer]: Pan · H
          - generic [ref=e255]:
            - button "Text tool" [ref=e256] [cursor=pointer]: Text · T
            - button "Rectangle tool" [ref=e259] [cursor=pointer]: Rectangle · R
            - button "Ellipse tool" [ref=e262] [cursor=pointer]: Ellipse · O
            - button "Shapes tool" [ref=e265] [cursor=pointer]: Shapes · S
            - button "Line tool" [ref=e270] [cursor=pointer]: Line · L
            - button "Arrow tool" [ref=e273] [cursor=pointer]: Arrow · A
          - generic [ref=e277]:
            - button "Pen tool" [ref=e278] [cursor=pointer]: Pen · P
            - button "Highlighter tool" [ref=e281] [cursor=pointer]: Highlighter
            - button "Eraser tool" [ref=e285] [cursor=pointer]: Eraser
          - generic [ref=e289]:
            - button "Comment tool" [ref=e290] [cursor=pointer]: Comment · N
            - button "Redact tool" [pressed] [ref=e294] [cursor=pointer]: Redact
          - generic [ref=e300]:
            - button "Place an image" [ref=e301] [cursor=pointer]: Image
            - button "Place a signature" [ref=e306] [cursor=pointer]: Signature
        - region "Document pages" [ref=e309]:
          - generic [ref=e310]:
            - group "Page 1" [ref=e311]:
              - generic [ref=e313]: ALPHA-P1 This is synthetic page 1 of 3 in fixture alpha. PlayPDF test content. Nothing here is real.
              - generic [ref=e314]: PRIVATE-ADDED-TEXT-4182
            - group "Page 2" [ref=e319]:
              - generic [ref=e321]: ALPHA-P2 This is synthetic page 2 of 3 in fixture alpha. PlayPDF test content. Nothing here is real.
            - group "Page 3" [ref=e323]
      - complementary "Properties" [ref=e327]:
        - generic [ref=e328]:
          - tablist "Inspector" [ref=e329]:
            - tab "Properties" [selected] [ref=e330] [cursor=pointer]
            - tab "Layers" [ref=e331] [cursor=pointer]
            - tab "Document" [ref=e332] [cursor=pointer]
            - tab "AI" [ref=e333] [cursor=pointer]
          - generic [ref=e334]:
            - paragraph [ref=e335]: Area marked for redaction
            - generic [ref=e336]:
              - generic [ref=e337]:
                - generic [ref=e338]: X
                - spinbutton "X" [ref=e339]: "60"
              - generic [ref=e340]:
                - generic [ref=e341]: "Y"
                - spinbutton "Y" [ref=e342]: "300"
              - generic [ref=e343]:
                - generic [ref=e344]: Width
                - spinbutton "Width" [ref=e345]: "370"
              - generic [ref=e346]:
                - generic [ref=e347]: Height
                - spinbutton "Height" [ref=e348]: "100"
              - generic [ref=e349]:
                - generic [ref=e350]: Rotation °
                - spinbutton "Rotation °" [ref=e351]: "0"
              - generic [ref=e352]:
                - generic [ref=e353]: Opacity %
                - spinbutton "Opacity %" [ref=e354]: "100"
            - paragraph [ref=e355]: On export, this page is rebuilt as an image with this area blacked out, so the content underneath is permanently removed. Text on the page will no longer be selectable.
            - generic [ref=e356]:
              - button "Bring to front" [ref=e357] [cursor=pointer]
              - button "Send to back" [ref=e358] [cursor=pointer]
    - contentinfo [ref=e359]:
      - generic [ref=e360]:
        - button "Previous page" [disabled] [ref=e361]
        - generic [ref=e365]: Page 1 of 3
        - button "Next page" [ref=e366] [cursor=pointer]
      - generic [ref=e370]: 210 × 297 mm
      - status [ref=e371]: Opened on this device
      - generic [ref=e372]:
        - button "Zoom out" [ref=e373] [cursor=pointer]
        - generic [ref=e376]: 100%
        - button "Zoom in" [ref=e377] [cursor=pointer]
        - button "Fit width" [ref=e380] [cursor=pointer]
        - button "Fit page" [ref=e381] [cursor=pointer]
    - button [aria-hidden] [ref=e382]
    - button [aria-hidden] [ref=e383]
    - button [aria-hidden] [ref=e384]
    - button [aria-hidden] [ref=e385]
    - button [aria-hidden] [ref=e386]
  - alert [ref=e387]
```

# Test source

```ts
  1   | import {test, expect, type Page} from '@playwright/test';
  2   | import {readFileSync, writeFileSync} from 'node:fs';
  3   | import {unzipSync} from 'fflate';
  4   | import {downloadBytes, fixture, pdfTexts, pdfInfo} from '../tests/e2e/utils';
  5   | 
  6   | async function openStudio(page: Page) {
  7   |   await page.goto('/studio/');
  8   |   await page.locator('input[type=file]').first().setInputFiles(fixture('alpha.pdf'));
  9   |   await expect(page.locator('[data-page-root]').first()).toBeVisible();
  10  | }
  11  | async function exported(page: Page, format='pdf', setup?: (dialog: ReturnType<Page['getByRole']>)=>Promise<void>) {
  12  |   await page.getByRole('button',{name:'Export',exact:true}).first().click();
  13  |   const d=page.getByRole('dialog',{name:'Export',exact:true});
  14  |   await d.getByLabel('Format',{exact:true}).selectOption(format);
  15  |   if(setup) await setup(d);
  16  |   const pending=page.waitForEvent('download');
  17  |   await d.getByRole('button',{name:'Export',exact:true}).click();
  18  |   const download=await pending;
  19  |   const bytes=await downloadBytes(download);
  20  |   await expect(d.getByText(/^Saved /)).toBeVisible();
  21  |   await d.getByRole('button',{name:'Close',exact:true}).click();
  22  |   return {bytes,name:download.suggestedFilename()};
  23  | }
  24  | 
  25  | test('dashboard aliases, no-results, category navigation and keyboard search',async({page})=>{
  26  |   await page.goto('/dashboard/');
  27  |   const search=page.getByRole('searchbox',{name:'Search tools'});
  28  |   await search.fill('concatenate');
  29  |   await expect(page.getByRole('status')).toContainText('1 tool matches');
  30  |   await expect(page.getByRole('link',{name:/Merge PDF/})).toBeVisible();
  31  |   await search.fill('no-such-tool-1234');
  32  |   await expect(page.getByText(/No available tools match/)).toBeVisible();
  33  |   await search.press('Escape');
  34  |   await expect(search).toHaveValue('');
  35  |   await page.getByRole('navigation',{name:'Categories',exact:true}).getByRole('link',{name:'Security',exact:true}).click();
  36  |   await expect(page).toHaveURL(/category=security/);
  37  |   await expect(page.getByRole('status')).toContainText('in Security');
  38  |   await page.keyboard.press('ControlOrMeta+k');
  39  |   await expect(search).toBeFocused();
  40  | });
  41  | 
  42  | for(const format of ['pdf-pages','jpg','png','txt','md','json']) test(`Studio actual ${format} download is readable`,async({page})=>{
  43  |   await openStudio(page);
  44  |   const {bytes,name}=await exported(page,format,async d=>{
  45  |     if(format==='jpg'||format==='png') await d.getByLabel('Resolution').selectOption('72');
  46  |   });
  47  |   expect(bytes.length).toBeGreaterThan(10);
  48  |   if(['pdf-pages','jpg','png'].includes(format)) {
  49  |     expect(name).toMatch(/\.zip$/);
  50  |     const files=Object.values(unzipSync(bytes));
  51  |     expect(files.length).toBe(3);
  52  |     for(const f of files) {
  53  |       if(format==='pdf-pages') expect((await pdfInfo(f)).numPages).toBe(1);
  54  |       if(format==='jpg') expect([...f.slice(0,3)]).toEqual([255,216,255]);
  55  |       if(format==='png') expect([...f.slice(0,4)]).toEqual([137,80,78,71]);
  56  |     }
  57  |   } else {
  58  |     const text=new TextDecoder().decode(bytes);
  59  |     expect(text).toContain('ALPHA-P1'); expect(text).toContain('ALPHA-P3');
  60  |     if(format==='json') expect(JSON.parse(text)).toBeTruthy();
  61  |   }
  62  | });
  63  | 
  64  | test('Studio redaction removes added text covered by a redaction box',async({page})=>{
  65  |   await openStudio(page);
  66  |   const root=page.locator('[data-page-root]').first();
  67  |   const b=(await root.boundingBox())!;
  68  |   await page.getByRole('button',{name:'Text tool',exact:true}).click();
  69  |   await page.mouse.click(b.x+80,b.y+320);
  70  |   await page.keyboard.type('PRIVATE-ADDED-TEXT-4182');
  71  |   await page.keyboard.press('Escape');
  72  |   await page.getByRole('button',{name:'Redact tool',exact:true}).click();
  73  |   await page.mouse.move(b.x+60,b.y+300); await page.mouse.down();
  74  |   await page.mouse.move(b.x+430,b.y+400,{steps:5}); await page.mouse.up();
  75  |   await expect(page.locator('[data-type=redact]')).toHaveCount(1);
  76  |   await page.screenshot({path:'qa-artifacts/redaction-added-before.png'});
  77  |   const {bytes}=await exported(page);
  78  |   writeFileSync('qa-artifacts/redaction-added-output.pdf',bytes);
> 79  |   expect((await pdfTexts(bytes)).join(' ')).not.toContain('PRIVATE-ADDED-TEXT-4182');
      |                                                 ^ Error: expect(received).not.toContain(expected) // indexOf
  80  | });
  81  | 
  82  | test('Studio partial PDF export retains unsaved changes on other pages',async({page})=>{
  83  |   await openStudio(page);
  84  |   await page.getByRole('button',{name:'Text tool',exact:true}).click();
  85  |   const b=(await page.locator('[data-page-root]').first().boundingBox())!;
  86  |   await page.mouse.click(b.x+80,b.y+320); await page.keyboard.type('UNEXPORTED-EDIT'); await page.keyboard.press('Escape');
  87  |   await expect(page.getByText('Unsaved changes',{exact:true})).toBeVisible();
  88  |   await page.getByRole('checkbox',{name:'Select page 2',exact:true}).check();
  89  |   const {bytes}=await exported(page,'pdf',async d=>{await d.getByRole('radio',{name:'Selected (1)',exact:true}).check();});
  90  |   writeFileSync('qa-artifacts/partial-export-output.pdf',bytes);
  91  |   expect((await pdfInfo(bytes)).numPages).toBe(1);
  92  |   expect((await pdfTexts(bytes)).join(' ')).not.toContain('UNEXPORTED-EDIT');
  93  |   await expect(page.getByText('Unsaved changes',{exact:true})).toBeVisible();
  94  | });
  95  | 
  96  | test('Studio export modal keeps keyboard focus inside the modal',async({page})=>{
  97  |   await openStudio(page);
  98  |   await page.getByRole('button',{name:'Export',exact:true}).first().click();
  99  |   const d=page.getByRole('dialog',{name:'Export',exact:true});
  100 |   await d.getByRole('button',{name:'Export',exact:true}).focus();
  101 |   await page.keyboard.press('Tab');
  102 |   expect(await d.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  103 | });
  104 | 
  105 | test('Studio personal-data scan includes text added by the user',async({page})=>{
  106 |   await openStudio(page);
  107 |   const b=(await page.locator('[data-page-root]').first().boundingBox())!;
  108 |   await page.getByRole('button',{name:'Text tool',exact:true}).click();
  109 |   await page.mouse.click(b.x+80,b.y+320); await page.keyboard.type('Contact audit.person@example.com'); await page.keyboard.press('Escape');
  110 |   await page.getByRole('tab',{name:'AI',exact:true}).click();
  111 |   await page.getByText('Document tools (no download)',{exact:true}).click();
  112 |   await page.getByRole('button',{name:'Find personal data',exact:true}).click();
  113 |   await page.screenshot({path:'qa-artifacts/studio-added-data-scan.png'});
  114 |   await expect(page.locator('pre')).toContainText('Email');
  115 | });
  116 | 
  117 | for(const width of [320,390,768,1024,1440]) test(`responsive screenshots and reflow at ${width}px`,async({page})=>{
  118 |   await page.setViewportSize({width,height:900});
  119 |   await page.emulateMedia({reducedMotion:'reduce'});
  120 |   for(const route of ['/','/dashboard/','/merge-pdf/','/studio/']) {
  121 |     await page.goto(route); await page.waitForTimeout(450);
  122 |     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  123 |     expect(overflow,route).toBeLessThanOrEqual(1);
  124 |     await page.screenshot({path:`qa-artifacts/${route.replaceAll('/','')||'home'}-${width}.png`,fullPage:true});
  125 |   }
  126 | });
  127 | 
  128 | test('all ready and experimental routes load and all planned tools remain 404',async({request})=>{
  129 |   const catalog=readFileSync('lib/catalog.ts','utf8');
  130 |   const entries=[...catalog.matchAll(/slug: "([^"]+)"[^\n]*status: "([^"]+)"/g)];
  131 |   expect(entries.length).toBe(49);
  132 |   for(const [,slug,status] of entries) {
  133 |     const r=await request.get(`/${slug}/`);
  134 |     expect(r.status(),slug).toBe(status==='planned'?404:200);
  135 |   }
  136 | });
  137 | 
```