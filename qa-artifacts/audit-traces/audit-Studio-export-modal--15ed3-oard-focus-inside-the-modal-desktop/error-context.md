# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: audit.spec.ts >> Studio export modal keeps keyboard focus inside the modal
- Location: qa-artifacts/audit.spec.ts:97:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false
```

# Page snapshot

```yaml
- generic:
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
          - button "Undo" [disabled] [ref=e27]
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
            - button "Undo" [disabled] [ref=e77]
            - button "Redo" [disabled] [ref=e83]
          - generic [aria-hidden] [ref=e89]: History
        - group "Tools" [ref=e90]:
          - generic [ref=e91]:
            - button "Select" [pressed] [ref=e92] [cursor=pointer]
            - button "Pan" [ref=e97] [cursor=pointer]
            - button "Text box" [ref=e105] [cursor=pointer]
          - generic [aria-hidden] [ref=e110]: Tools
        - group "Text styles" [ref=e111]:
          - combobox "Text style preset" [ref=e113]:
            - option "Insert text…" [selected]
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
            - button "Duplicate" [disabled] [ref=e152]
            - button "Delete" [disabled] [ref=e158]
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
              - checkbox "Select page 1" [ref=e206]
              - generic [ref=e207]:
                - button "Move page 1 up" [disabled] [ref=e208]
                - button "Move page 1 down" [ref=e212] [cursor=pointer]
            - listitem [ref=e216]:
              - button "Go to page 2" [ref=e217] [cursor=pointer]:
                - generic [ref=e218]: "2"
              - checkbox "Select page 2" [ref=e221]
              - generic [ref=e222]:
                - button "Move page 2 up" [ref=e223] [cursor=pointer]
                - button "Move page 2 down" [ref=e227] [cursor=pointer]
            - listitem [ref=e231]:
              - button "Go to page 3" [ref=e232] [cursor=pointer]:
                - generic [ref=e233]: "3"
              - checkbox "Select page 3" [ref=e236]
              - generic [ref=e237]:
                - button "Move page 3 up" [ref=e238] [cursor=pointer]
                - button "Move page 3 down" [disabled] [ref=e242]
      - main [ref=e246]:
        - toolbar "Tools" [ref=e247]:
          - generic [ref=e248]:
            - button "Select tool" [pressed] [ref=e249] [cursor=pointer]: Select · V
            - button "Pan tool" [ref=e252] [cursor=pointer]: Pan · H
          - generic [ref=e258]:
            - button "Text tool" [ref=e259] [cursor=pointer]: Text · T
            - button "Rectangle tool" [ref=e262] [cursor=pointer]: Rectangle · R
            - button "Ellipse tool" [ref=e265] [cursor=pointer]: Ellipse · O
            - button "Shapes tool" [ref=e268] [cursor=pointer]: Shapes · S
            - button "Line tool" [ref=e273] [cursor=pointer]: Line · L
            - button "Arrow tool" [ref=e276] [cursor=pointer]: Arrow · A
          - generic [ref=e280]:
            - button "Pen tool" [ref=e281] [cursor=pointer]: Pen · P
            - button "Highlighter tool" [ref=e284] [cursor=pointer]: Highlighter
            - button "Eraser tool" [ref=e288] [cursor=pointer]: Eraser
          - generic [ref=e292]:
            - button "Comment tool" [ref=e293] [cursor=pointer]: Comment · N
            - button "Redact tool" [ref=e297] [cursor=pointer]: Redact
          - generic [ref=e303]:
            - button "Place an image" [ref=e304] [cursor=pointer]: Image
            - button "Place a signature" [ref=e309] [cursor=pointer]: Signature
        - region "Document pages" [ref=e312]:
          - generic [ref=e313]:
            - group "Page 1" [ref=e314]:
              - generic [ref=e316]: ALPHA-P1 This is synthetic page 1 of 3 in fixture alpha. PlayPDF test content. Nothing here is real.
            - group "Page 2" [ref=e317]:
              - generic [ref=e319]: ALPHA-P2 This is synthetic page 2 of 3 in fixture alpha. PlayPDF test content. Nothing here is real.
            - group "Page 3" [ref=e320]
      - complementary "Properties" [ref=e323]:
        - generic [ref=e324]:
          - tablist "Inspector" [ref=e325]:
            - tab "Properties" [selected] [ref=e326] [cursor=pointer]
            - tab "Layers" [ref=e327] [cursor=pointer]
            - tab "Document" [ref=e328] [cursor=pointer]
            - tab "AI" [ref=e329] [cursor=pointer]
          - generic [ref=e330]:
            - paragraph [ref=e331]: Start here
            - paragraph [ref=e332]: "Click anything on the page to edit it, or add something new:"
            - generic [ref=e333]:
              - button "Add text" [ref=e334] [cursor=pointer]
              - button "Add image" [ref=e338] [cursor=pointer]
              - button "Add signature" [ref=e344] [cursor=pointer]
              - button "Add comment" [ref=e348] [cursor=pointer]
              - button "Number pages" [ref=e353] [cursor=pointer]
              - button "Find in document" [ref=e358] [cursor=pointer]
            - paragraph [ref=e367]:
              - text: Press
              - generic [ref=e368]: ⌘K
              - text: to find any action, or
              - generic [ref=e369]: "?"
              - text: for keyboard shortcuts.
    - contentinfo [ref=e370]:
      - generic [ref=e371]:
        - button "Previous page" [disabled] [ref=e372]
        - generic [ref=e376]: Page 1 of 3
        - button "Next page" [ref=e377] [cursor=pointer]
      - generic [ref=e381]: 210 × 297 mm
      - status [ref=e382]: Opened on this device
      - generic [ref=e383]:
        - button "Zoom out" [ref=e384] [cursor=pointer]
        - generic [ref=e387]: 100%
        - button "Zoom in" [ref=e388] [cursor=pointer]
        - button "Fit width" [ref=e391] [cursor=pointer]
        - button "Fit page" [ref=e392] [cursor=pointer]
    - button [aria-hidden] [ref=e393]
    - button [aria-hidden] [ref=e394]
    - button [aria-hidden] [ref=e395]
    - button [aria-hidden] [ref=e396]
    - button [aria-hidden] [ref=e397]
    - dialog "Export" [ref=e399]:
      - heading "Export" [level=2] [ref=e400]
      - generic [ref=e401]:
        - generic [ref=e402]: Format
        - combobox "Format" [ref=e403]:
          - option "PDF document" [selected]
          - option "One PDF per page (ZIP)"
          - option "JPG images"
          - option "PNG images"
          - option "Plain text"
          - option "Markdown"
          - option "JSON (text with positions)"
        - generic [ref=e404]: File name
        - textbox "File name" [ref=e405]: alpha
        - generic [ref=e406]: Pages
        - generic [ref=e407]:
          - generic [ref=e408]:
            - radio "All (3)" [checked] [ref=e409] [cursor=pointer]
            - generic [ref=e410]: All (3)
          - generic [ref=e411]:
            - radio "Selected (0)" [disabled] [ref=e412] [cursor=pointer]
            - generic [ref=e413]: Selected (0)
        - generic [ref=e414]: Compression
        - combobox "Compression" [ref=e415]:
          - option "None" [selected]
          - option "Lossless"
          - option "Recompress images"
        - generic [ref=e416] [cursor=pointer]:
          - checkbox "Remove metadata (author, title, software)" [ref=e417]
          - text: Remove metadata (author, title, software)
        - generic [ref=e418]: Password (optional)
        - textbox "Password (optional)" [ref=e419]
      - generic [ref=e420]:
        - button "Close" [ref=e421] [cursor=pointer]
        - button "Export" [ref=e422] [cursor=pointer]
      - paragraph [ref=e426]: Exported files are created on this device. Your original file is never changed.
  - alert [ref=e427]
```

# Test source

```ts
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
  94  |   await expect(page.getByText('Unsaved changes',{exact:true})).toBeVisible();
  95  | });
  96  | 
  97  | test('Studio export modal keeps keyboard focus inside the modal',async({page})=>{
  98  |   await openStudio(page);
  99  |   await page.getByRole('button',{name:'Export',exact:true}).first().click();
  100 |   const d=page.getByRole('dialog',{name:'Export',exact:true});
  101 |   await d.getByRole('button',{name:'Export',exact:true}).focus();
  102 |   await page.keyboard.press('Tab');
> 103 |   expect(await d.evaluate(el=>el.contains(document.activeElement))).toBe(true);
      |                                                                     ^ Error: expect(received).toBe(expected) // Object.is equality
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
  195 |  await expect(page.locator('[data-type=video]')).toHaveCount(1);
  196 |  const {bytes}=await exported(page);
  197 |  writeFileSync('qa-artifacts/video-output.pdf',bytes);
  198 |  const task=getDocument({data:bytes.slice(),verbosity:0});const doc=await task.promise;
  199 |  const attachments=await doc.getAttachments();
  200 |  expect(attachments).toBeTruthy();
  201 |  const attached=Object.values(attachments!).find(a=>a.filename==='qa-clip.webm');
  202 |  expect(attached).toBeTruthy();expect(Array.from(attached!.content)).toEqual(video);
  203 |  await task.destroy();
```