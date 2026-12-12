# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: audit.spec.ts >> Studio partial PDF export retains unsaved changes on other pages
- Location: qa-artifacts/audit.spec.ts:83:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('Unsaved changes', { exact: true })
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('Unsaved changes', { exact: true }) with timeout 10000ms
  - waiting for getByText('Unsaved changes', { exact: true })

```

```yaml
- link "Skip to content":
  - /url: "#main"
- banner:
  - link "PlayPDF home":
    - /url: /
    - text: Studio
  - text: Document name
  - textbox "Document name": alpha
  - text: On this device
  - button "Search tools and actions"
  - button "Undo"
  - button "Redo" [disabled]
  - button "Keyboard shortcuts"
  - button "Hide pages panel" [pressed]
  - button "Hide properties panel" [pressed]
  - button "Switch to dark theme"
  - button "Export"
- navigation "Editor tools":
  - tablist "Ribbon tabs":
    - tab "File"
    - tab "Home" [selected]
    - tab "Edit"
    - tab "Insert"
    - tab "Annotate"
    - tab "Organize"
    - tab "Convert"
    - tab "Protect"
    - tab "AI Assistant"
    - tab "View"
  - button "Hide the ribbon" [expanded]
  - tabpanel "Home":
    - group "History":
      - button "Undo"
      - button "Redo" [disabled]
    - group "Tools":
      - button "Select" [pressed]
      - button "Pan"
      - button "Text box"
    - group "Text styles":
      - combobox "Text style preset":
        - option "Apply style…" [selected]
        - option "Title"
        - option "Heading"
        - option "Subheading"
        - option "Body"
        - option "Quote"
        - option "Caption"
        - option "Bulleted list"
    - group "Add":
      - button "Image"
      - button "Signature"
      - button "Comment"
    - group "Draw":
      - button "Draw"
      - button "Marker"
    - group "Selection":
      - button "Duplicate"
      - button "Delete"
- complementary "Pages and navigation":
  - tablist "Navigator":
    - tab "Pages" [selected]
    - tab "Search"
    - tab "Outline"
    - tab "Comments"
  - toolbar "Page actions":
    - button "Rotate left"
    - button "Rotate right"
    - button "Duplicate pages"
    - button "Delete pages"
    - button "Add blank page after current"
  - paragraph: 1 selected
  - list:
    - listitem:
      - button "Go to page 1": "1"
      - checkbox "Select page 1"
      - button "Move page 1 up" [disabled]
      - button "Move page 1 down"
    - listitem:
      - button "Go to page 2": "2"
      - checkbox "Select page 2" [checked]
      - button "Move page 2 up"
      - button "Move page 2 down"
    - listitem:
      - button "Go to page 3": "3"
      - checkbox "Select page 3"
      - button "Move page 3 up"
      - button "Move page 3 down" [disabled]
- main:
  - toolbar "Tools":
    - button "Select tool" [pressed]: Select · V
    - button "Pan tool": Pan · H
    - button "Text tool": Text · T
    - button "Rectangle tool": Rectangle · R
    - button "Ellipse tool": Ellipse · O
    - button "Shapes tool": Shapes · S
    - button "Line tool": Line · L
    - button "Arrow tool": Arrow · A
    - button "Pen tool": Pen · P
    - button "Highlighter tool": Highlighter
    - button "Eraser tool": Eraser
    - button "Comment tool": Comment · N
    - button "Redact tool": Redact
    - button "Place an image": Image
    - button "Place a signature": Signature
  - region "Document pages":
    - group "Page 1":
      - text: ALPHA-P1 This is synthetic page 1 of 3 in fixture alpha. PlayPDF test content. Nothing here is real.
      - 'button "Text: UNEXPORTED-EDIT" [pressed]': UNEXPORTED-EDIT
      - toolbar "Text formatting":
        - combobox "Text style":
          - option "Style" [selected]
          - option "Title"
          - option "Heading"
          - option "Subheading"
          - option "Body"
          - option "Quote"
          - option "Caption"
          - option "Bulleted list"
        - combobox "Font":
          - option "Helvetica" [selected]
          - option "Inter"
          - option "Montserrat"
          - option "Times"
          - option "Lora"
          - option "Merriweather"
          - option "Playfair Display"
          - option "Caveat"
          - option "Courier"
        - button "Smaller text": A−
        - text: "14"
        - button "Larger text": A+
        - button "Bold"
        - button "Italic"
        - button "Underline"
        - text: Text colour
        - textbox "Text colour": "#202c29"
        - button "Align center"
        - button "Bulleted list"
    - group "Page 2": ALPHA-P2 This is synthetic page 2 of 3 in fixture alpha. PlayPDF test content. Nothing here is real.
    - group "Page 3"
- complementary "Properties":
  - tablist "Inspector":
    - tab "Properties" [selected]
    - tab "Layers"
    - tab "Document"
    - tab "AI"
  - paragraph: "Text: UNEXPORTED-EDIT"
  - text: X
  - spinbutton "X": "80"
  - text: "Y"
  - spinbutton "Y": "320"
  - text: Width
  - spinbutton "Width": "220"
  - text: Height
  - spinbutton "Height": "32"
  - text: Rotation °
  - spinbutton "Rotation °": "0"
  - text: Opacity %
  - spinbutton "Opacity %": "100"
  - text: Style
  - combobox "Style":
    - option "Apply a style…" [selected]
    - option "Title"
    - option "Heading"
    - option "Subheading"
    - option "Body"
    - option "Quote"
    - option "Caption"
    - option "Bulleted list"
  - text: Text
  - textbox "Text": UNEXPORTED-EDIT
  - text: Font
  - combobox "Font":
    - option "Helvetica · Sans" [selected]
    - option "Inter · Sans"
    - option "Montserrat · Sans"
    - option "Times · Serif"
    - option "Lora · Serif"
    - option "Merriweather · Serif"
    - option "Playfair Display · Display"
    - option "Caveat · Handwriting"
    - option "Courier · Mono"
  - text: Size
  - spinbutton "Size": "14"
  - text: Colour
  - textbox "Colour": "#202c29"
  - text: Background
  - textbox "Background": "#ffffff"
  - checkbox "None" [checked]
  - text: None Letter spacing
  - spinbutton "Letter spacing": "0"
  - text: Line spacing
  - spinbutton "Line spacing": "1.25"
  - text: Align
  - combobox "Align":
    - option "Left" [selected]
    - option "Centre"
    - option "Right"
  - group "Text style":
    - button "B Bold"
    - button "I Italic"
    - button "U Underline"
  - text: Link (optional)
  - textbox "Link (optional)":
    - /placeholder: https://
  - paragraph: Exported with the standard PDF fonts (Latin characters).
  - button "Bring to front"
  - button "Send to back"
- contentinfo:
  - button "Previous page" [disabled]
  - text: Page 1 of 3
  - button "Next page"
  - text: 210 × 297 mm
  - status: Opened on this device
  - button "Zoom out"
  - text: 100%
  - button "Zoom in"
  - button "Fit width"
  - button "Fit page"
- alert
```

# Test source

```ts
  1   | import {test, expect, devices, type Page} from '@playwright/test';
  2   | import {readFileSync, writeFileSync} from 'node:fs';
  3   | import {unzipSync} from 'fflate';
  4   | import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
  5   | import {downloadBytes, fixture, pdfTexts, pdfInfo} from '../tests/e2e/utils';
  6   | 
  7   | async function openStudio(page: Page) {
  8   |   await page.goto('/studio/');
  9   |   await page.locator('input[type=file]').first().setInputFiles(fixture('alpha.pdf'));
  10  |   await expect(page.locator('[data-page-root]').first()).toBeVisible();
  11  | }
  12  | async function exported(page: Page, format='pdf', setup?: (dialog: ReturnType<Page['getByRole']>)=>Promise<void>) {
  13  |   await page.getByRole('button',{name:'Export',exact:true}).first().click();
  14  |   const d=page.getByRole('dialog',{name:'Export',exact:true});
  15  |   await d.getByLabel('Format',{exact:true}).selectOption(format);
  16  |   if(setup) await setup(d);
  17  |   const pending=page.waitForEvent('download');
  18  |   await d.getByRole('button',{name:'Export',exact:true}).click();
  19  |   const download=await pending;
  20  |   const bytes=await downloadBytes(download);
  21  |   await expect(d.getByText(/^Saved /)).toBeVisible();
  22  |   await d.getByRole('button',{name:'Close',exact:true}).click();
  23  |   return {bytes,name:download.suggestedFilename()};
  24  | }
  25  | 
  26  | test('dashboard aliases, no-results, category navigation and keyboard search',async({page})=>{
  27  |   await page.goto('/dashboard/');
  28  |   const search=page.getByRole('searchbox',{name:'Search tools'});
  29  |   await search.fill('concatenate');
  30  |   await expect(page.getByRole('status')).toContainText('1 tool matches');
  31  |   await expect(page.getByRole('link',{name:/Merge PDF/})).toBeVisible();
  32  |   await search.fill('no-such-tool-1234');
  33  |   await expect(page.getByText(/No available tools match/)).toBeVisible();
  34  |   await search.press('Escape');
  35  |   await expect(search).toHaveValue('');
  36  |   await page.getByRole('navigation',{name:'Categories',exact:true}).getByRole('link',{name:'Security',exact:true}).click();
  37  |   await expect(page).toHaveURL(/category=security/);
  38  |   await expect(page.getByRole('status')).toContainText('in Security');
  39  |   await page.keyboard.press('ControlOrMeta+k');
  40  |   await expect(search).toBeFocused();
  41  | });
  42  | 
  43  | for(const format of ['pdf-pages','jpg','png','txt','md','json']) test(`Studio actual ${format} download is readable`,async({page})=>{
  44  |   await openStudio(page);
  45  |   const {bytes,name}=await exported(page,format,async d=>{
  46  |     if(format==='jpg'||format==='png') await d.getByLabel('Resolution').selectOption('72');
  47  |   });
  48  |   expect(bytes.length).toBeGreaterThan(10);
  49  |   if(['pdf-pages','jpg','png'].includes(format)) {
  50  |     expect(name).toMatch(/\.zip$/);
  51  |     const files=Object.values(unzipSync(bytes));
  52  |     expect(files.length).toBe(3);
  53  |     for(const f of files) {
  54  |       if(format==='pdf-pages') expect((await pdfInfo(f)).numPages).toBe(1);
  55  |       if(format==='jpg') expect([...f.slice(0,3)]).toEqual([255,216,255]);
  56  |       if(format==='png') expect([...f.slice(0,4)]).toEqual([137,80,78,71]);
  57  |     }
  58  |   } else {
  59  |     const text=new TextDecoder().decode(bytes);
  60  |     expect(text).toContain('ALPHA-P1'); expect(text).toContain('ALPHA-P3');
  61  |     if(format==='json') expect(JSON.parse(text)).toBeTruthy();
  62  |   }
  63  | });
  64  | 
  65  | test('Studio redaction removes added text covered by a redaction box',async({page})=>{
  66  |   await openStudio(page);
  67  |   const root=page.locator('[data-page-root]').first();
  68  |   const b=(await root.boundingBox())!;
  69  |   await page.getByRole('button',{name:'Text tool',exact:true}).click();
  70  |   await page.mouse.click(b.x+80,b.y+320);
  71  |   await page.keyboard.type('PRIVATE-ADDED-TEXT-4182');
  72  |   await page.keyboard.press('Escape');
  73  |   await page.getByRole('button',{name:'Redact tool',exact:true}).click();
  74  |   await page.mouse.move(b.x+60,b.y+300); await page.mouse.down();
  75  |   await page.mouse.move(b.x+430,b.y+400,{steps:5}); await page.mouse.up();
  76  |   await expect(page.locator('[data-type=redact]')).toHaveCount(1);
  77  |   await page.screenshot({path:'qa-artifacts/redaction-added-before.png'});
  78  |   const {bytes}=await exported(page);
  79  |   writeFileSync('qa-artifacts/redaction-added-output.pdf',bytes);
  80  |   expect((await pdfTexts(bytes)).join(' ')).not.toContain('PRIVATE-ADDED-TEXT-4182');
  81  | });
  82  | 
  83  | test('Studio partial PDF export retains unsaved changes on other pages',async({page})=>{
  84  |   await openStudio(page);
  85  |   await page.getByRole('button',{name:'Text tool',exact:true}).click();
  86  |   const b=(await page.locator('[data-page-root]').first().boundingBox())!;
  87  |   await page.mouse.click(b.x+80,b.y+320); await page.keyboard.type('UNEXPORTED-EDIT'); await page.keyboard.press('Escape');
  88  |   await expect(page.getByText('Unsaved changes',{exact:true})).toBeVisible();
  89  |   await page.getByRole('checkbox',{name:'Select page 2',exact:true}).check();
  90  |   const {bytes}=await exported(page,'pdf',async d=>{await d.getByRole('radio',{name:'Selected (1)',exact:true}).check();});
  91  |   writeFileSync('qa-artifacts/partial-export-output.pdf',bytes);
  92  |   expect((await pdfInfo(bytes)).numPages).toBe(1);
  93  |   expect((await pdfTexts(bytes)).join(' ')).not.toContain('UNEXPORTED-EDIT');
> 94  |   await expect(page.getByText('Unsaved changes',{exact:true})).toBeVisible();
      |                                                                ^ Error: expect(locator).toBeVisible() failed
  95  | });
  96  | 
  97  | test('Studio export modal keeps keyboard focus inside the modal',async({page})=>{
  98  |   await openStudio(page);
  99  |   await page.getByRole('button',{name:'Export',exact:true}).first().click();
  100 |   const d=page.getByRole('dialog',{name:'Export',exact:true});
  101 |   await d.getByRole('button',{name:'Export',exact:true}).focus();
  102 |   await page.keyboard.press('Tab');
  103 |   expect(await d.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  104 | });
  105 | 
  106 | test('Studio personal-data scan includes text added by the user',async({page})=>{
  107 |   await openStudio(page);
  108 |   const b=(await page.locator('[data-page-root]').first().boundingBox())!;
  109 |   await page.getByRole('button',{name:'Text tool',exact:true}).click();
  110 |   await page.mouse.click(b.x+80,b.y+320); await page.keyboard.type('Contact audit.person@example.com'); await page.keyboard.press('Escape');
  111 |   await page.getByRole('tab',{name:'AI',exact:true}).click();
  112 |   await page.getByText('Document tools (no download)',{exact:true}).click();
  113 |   await page.getByRole('button',{name:'Find personal data',exact:true}).click();
  114 |   await page.screenshot({path:'qa-artifacts/studio-added-data-scan.png'});
  115 |   await expect(page.locator('pre')).toContainText('Email');
  116 | });
  117 | 
  118 | for(const width of [320,390,768,1024,1440]) test(`responsive screenshots and reflow at ${width}px`,async({page})=>{
  119 |   await page.setViewportSize({width,height:900});
  120 |   await page.emulateMedia({reducedMotion:'reduce'});
  121 |   for(const route of ['/','/dashboard/','/merge-pdf/','/studio/']) {
  122 |     await page.goto(route); await page.waitForTimeout(450);
  123 |     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  124 |     expect(overflow,route).toBeLessThanOrEqual(1);
  125 |     await page.screenshot({path:`qa-artifacts/${route.replaceAll('/','')||'home'}-${width}.png`,fullPage:true});
  126 |   }
  127 | });
  128 | 
  129 | test('all ready and experimental routes load and all planned tools remain 404',async({request})=>{
  130 |   const catalog=readFileSync('lib/catalog.ts','utf8');
  131 |   const entries=[...catalog.matchAll(/slug: "([^"]+)"[^\n]*status: "([^"]+)"/g)];
  132 |   expect(entries.length).toBe(49);
  133 |   for(const [,slug,status] of entries) {
  134 |     const r=await request.get(`/${slug}/`);
  135 |     expect(r.status(),slug).toBe(status==='planned'?404:200);
  136 |   }
  137 | });
  138 | 
  139 | for(const [name,text] of [['Blank',''],['Title page','Document title'],['Lined notes','Notes'],['Letter','Your name'],['Presentation','Presentation title'],['Poster','HEADLINE']]) test(`supplementary: ${name} template creates a valid PDF`,async({page})=>{
  140 |  await page.goto('/studio/');
  141 |  await page.getByRole('button',{name,exact:true}).click();
  142 |  await expect(page.locator('[data-page-root]').first()).toBeVisible();
  143 |  const {bytes}=await exported(page);
  144 |  expect((await pdfInfo(bytes)).numPages).toBeGreaterThan(0);
  145 |  if(text) expect((await pdfTexts(bytes)).join(' ').replaceAll(' ','')).toContain(text.replaceAll(' ',''));
  146 | });
  147 | 
  148 | for(const mode of ['Type','Upload']) test(`supplementary: Studio ${mode} signature exports`,async({page})=>{
  149 |  await openStudio(page);
  150 |  await page.getByRole('button',{name:'Place a signature'}).click();
  151 |  const d=page.getByRole('dialog',{name:'Add your signature'});
  152 |  await d.getByRole('tab',{name:mode,exact:true}).click();
  153 |  if(mode==='Type') {
  154 |   await d.getByLabel('Your name',{exact:true}).fill('Alex Example');
  155 |   await page.waitForTimeout(250);
  156 |  } else await d.locator('input[type=file]').setInputFiles(fixture('landscape.png'));
  157 |  await d.getByRole('button',{name:'Insert signature',exact:true}).click();
  158 |  await expect(page.locator('[data-type=image]')).toHaveCount(1);
  159 |  expect((await pdfInfo((await exported(page)).bytes)).numPages).toBe(3);
  160 | });
  161 | 
  162 | test('supplementary: phone creates and exports a PDF through touch controls',async({browser,baseURL})=>{
  163 |  const context=await browser.newContext({...devices['Pixel 7'],baseURL,acceptDownloads:true});
  164 |  const page=await context.newPage();
  165 |  await page.goto('/studio/');
  166 |  await page.getByRole('button',{name:'Blank',exact:true}).tap();
  167 |  await expect(page.locator('[data-page-root]')).toBeVisible();
  168 |  const {bytes}=await exported(page);
  169 |  expect((await pdfInfo(bytes)).numPages).toBe(1);
  170 |  await page.screenshot({path:'qa-artifacts/studio-phone-after-export.png'});
  171 |  await context.close();
  172 | });
  173 | 
  174 | test('video attachment imports a local clip and exports its exact bytes',async({page})=>{
  175 |  await openStudio(page);
  176 |  const video=await page.evaluate(async()=>{
  177 |   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
  178 |   const ctx=canvas.getContext('2d')!;
  179 |   const stream=canvas.captureStream(10);
  180 |   const chunks:Blob[]=[];
  181 |   const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
  182 |   const result=new Promise<number[]>(resolve=>{
  183 |    rec.ondataavailable=e=>chunks.push(e.data);
  184 |    rec.onstop=()=>void new Blob(chunks,{type:'video/webm'}).arrayBuffer().then(b=>resolve(Array.from(new Uint8Array(b))));
  185 |   });
  186 |   rec.start();let frame=0;
  187 |   const timer=setInterval(()=>{ctx.fillStyle=frame++%2?'#2563eb':'#14213d';ctx.fillRect(0,0,160,90);ctx.fillStyle='white';ctx.fillText('Synthetic QA video',12,45);},70);
  188 |   await new Promise(resolve=>setTimeout(resolve,1000));clearInterval(timer);rec.stop();
  189 |   const bytes=await result;stream.getTracks().forEach(t=>t.stop());return bytes;
  190 |  });
  191 |  await page.getByRole('tab',{name:'Insert',exact:true}).click();
  192 |  const choose=page.waitForEvent('filechooser');
  193 |  await page.getByRole('button',{name:'Video',exact:true}).click();
  194 |  await(await choose).setFiles({name:'qa-clip.webm',mimeType:'video/webm',buffer:Buffer.from(video)});
```