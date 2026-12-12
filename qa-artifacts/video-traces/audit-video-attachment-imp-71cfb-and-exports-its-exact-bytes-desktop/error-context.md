# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: audit.spec.ts >> video attachment imports a local clip and exports its exact bytes
- Location: qa-artifacts/audit.spec.ts:174:1

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  locator('[data-type=video]')
Expected: 1
Received: 0
Timeout:  10000ms

Call log:
  - Expect "toHaveCount" locator('[data-type=video]') with timeout 10000ms
  - waiting for locator('[data-type=video]')
    24 × locator resolved to 0 elements
       - unexpected value "0"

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
          - tab "Home" [ref=e61] [cursor=pointer]
          - tab "Edit" [ref=e62] [cursor=pointer]
          - tab "Insert" [selected] [ref=e63] [cursor=pointer]
          - tab "Annotate" [ref=e64] [cursor=pointer]
          - tab "Organize" [ref=e65] [cursor=pointer]
          - tab "Convert" [ref=e66] [cursor=pointer]
          - tab "Protect" [ref=e67] [cursor=pointer]
          - tab "AI Assistant" [ref=e68] [cursor=pointer]
          - tab "View" [ref=e69] [cursor=pointer]
        - button "Hide the ribbon" [expanded] [ref=e70] [cursor=pointer]
      - tabpanel "Insert" [ref=e74]:
        - group "Content" [ref=e75]:
          - generic [ref=e76]:
            - button "Text box" [ref=e77] [cursor=pointer]
            - button "Image" [ref=e82] [cursor=pointer]
            - button "Signature" [ref=e89] [cursor=pointer]
            - button "Video" [active] [ref=e94] [cursor=pointer]
          - generic [aria-hidden] [ref=e99]: Content
        - group "Shapes" [ref=e100]:
          - generic [ref=e101]:
            - button "Rectangle" [ref=e102] [cursor=pointer]
            - button "Ellipse" [ref=e107] [cursor=pointer]
            - button "Line" [ref=e112] [cursor=pointer]
            - button "Arrow" [ref=e117] [cursor=pointer]
            - button "Shapes" [ref=e123] [cursor=pointer]
            - combobox "Shape type" [ref=e130]:
              - option "Star" [selected]
              - option "Triangle"
              - option "Diamond"
              - option "Hexagon"
              - option "Speech bubble"
          - generic [aria-hidden] [ref=e131]: Shapes
        - group "Draw" [ref=e132]:
          - generic [ref=e133]:
            - button "Pen" [ref=e134] [cursor=pointer]
            - button "Eraser" [ref=e139] [cursor=pointer]
          - generic [aria-hidden] [ref=e145]: Draw
        - group "Pages" [ref=e146]:
          - generic [ref=e147]:
            - button "Blank page" [ref=e148] [cursor=pointer]
            - button "Images as pages" [ref=e154] [cursor=pointer]
          - generic [aria-hidden] [ref=e161]: Pages
        - group "Style for new shapes" [ref=e162]:
          - generic [ref=e163]:
            - generic [ref=e164]:
              - generic [ref=e165]: Colour
              - textbox "Colour" [ref=e166]: "#2563eb"
            - generic [ref=e167]:
              - generic [ref=e168]: Fill
              - textbox "Fill" [ref=e169]: "#ffffff"
            - generic [ref=e170]:
              - generic [ref=e171]: Highlight
              - textbox "Highlight" [ref=e172]: "#f4d35e"
            - generic [ref=e173]:
              - generic [ref=e174]: Width
              - combobox "Width" [ref=e175]:
                - option "1 pt"
                - option "2 pt" [selected]
                - option "3 pt"
                - option "5 pt"
                - option "8 pt"
            - generic [ref=e176]:
              - generic [ref=e177]: Dashed
              - checkbox "Dashed" [ref=e178]
          - generic [aria-hidden] [ref=e179]: Style
    - generic [ref=e180]:
      - complementary "Pages and navigation" [ref=e181]:
        - generic [ref=e182]:
          - tablist "Navigator" [ref=e183]:
            - tab "Pages" [selected] [ref=e184] [cursor=pointer]
            - tab "Search" [ref=e185] [cursor=pointer]
            - tab "Outline" [ref=e186] [cursor=pointer]
            - tab "Comments" [ref=e187] [cursor=pointer]
          - toolbar "Page actions" [ref=e188]:
            - button "Rotate left" [ref=e189] [cursor=pointer]
            - button "Rotate right" [ref=e194] [cursor=pointer]
            - button "Duplicate pages" [ref=e199] [cursor=pointer]
            - button "Delete pages" [ref=e204] [cursor=pointer]
            - button "Add blank page after current" [ref=e209] [cursor=pointer]
          - paragraph [ref=e214]: 3 pages · drag to reorder
          - list [ref=e215]:
            - listitem [ref=e216]:
              - button "Go to page 1" [ref=e217] [cursor=pointer]:
                - generic [ref=e218]: "1"
              - checkbox "Select page 1" [ref=e221]
              - generic [ref=e222]:
                - button "Move page 1 up" [disabled] [ref=e223]
                - button "Move page 1 down" [ref=e227] [cursor=pointer]
            - listitem [ref=e231]:
              - button "Go to page 2" [ref=e232] [cursor=pointer]:
                - generic [ref=e233]: "2"
              - checkbox "Select page 2" [ref=e236]
              - generic [ref=e237]:
                - button "Move page 2 up" [ref=e238] [cursor=pointer]
                - button "Move page 2 down" [ref=e242] [cursor=pointer]
            - listitem [ref=e246]:
              - button "Go to page 3" [ref=e247] [cursor=pointer]:
                - generic [ref=e248]: "3"
              - checkbox "Select page 3" [ref=e251]
              - generic [ref=e252]:
                - button "Move page 3 up" [ref=e253] [cursor=pointer]
                - button "Move page 3 down" [disabled] [ref=e257]
      - main [ref=e261]:
        - toolbar "Tools" [ref=e262]:
          - generic [ref=e263]:
            - button "Select tool" [pressed] [ref=e264] [cursor=pointer]: Select · V
            - button "Pan tool" [ref=e267] [cursor=pointer]: Pan · H
          - generic [ref=e273]:
            - button "Text tool" [ref=e274] [cursor=pointer]: Text · T
            - button "Rectangle tool" [ref=e277] [cursor=pointer]: Rectangle · R
            - button "Ellipse tool" [ref=e280] [cursor=pointer]: Ellipse · O
            - button "Shapes tool" [ref=e283] [cursor=pointer]: Shapes · S
            - button "Line tool" [ref=e288] [cursor=pointer]: Line · L
            - button "Arrow tool" [ref=e291] [cursor=pointer]: Arrow · A
          - generic [ref=e295]:
            - button "Pen tool" [ref=e296] [cursor=pointer]: Pen · P
            - button "Highlighter tool" [ref=e299] [cursor=pointer]: Highlighter
            - button "Eraser tool" [ref=e303] [cursor=pointer]: Eraser
          - generic [ref=e307]:
            - button "Comment tool" [ref=e308] [cursor=pointer]: Comment · N
            - button "Redact tool" [ref=e312] [cursor=pointer]: Redact
          - generic [ref=e318]:
            - button "Place an image" [ref=e319] [cursor=pointer]: Image
            - button "Place a signature" [ref=e324] [cursor=pointer]: Signature
        - region "Document pages" [ref=e327]:
          - generic [ref=e328]:
            - group "Page 1" [ref=e329]:
              - generic [ref=e331]: ALPHA-P1 This is synthetic page 1 of 3 in fixture alpha. PlayPDF test content. Nothing here is real.
            - group "Page 2" [ref=e332]:
              - generic [ref=e334]: ALPHA-P2 This is synthetic page 2 of 3 in fixture alpha. PlayPDF test content. Nothing here is real.
            - group "Page 3" [ref=e335]
      - complementary "Properties" [ref=e338]:
        - generic [ref=e339]:
          - tablist "Inspector" [ref=e340]:
            - tab "Properties" [selected] [ref=e341] [cursor=pointer]
            - tab "Layers" [ref=e342] [cursor=pointer]
            - tab "Document" [ref=e343] [cursor=pointer]
            - tab "AI" [ref=e344] [cursor=pointer]
          - generic [ref=e345]:
            - paragraph [ref=e346]: Start here
            - paragraph [ref=e347]: "Click anything on the page to edit it, or add something new:"
            - generic [ref=e348]:
              - button "Add text" [ref=e349] [cursor=pointer]
              - button "Add image" [ref=e353] [cursor=pointer]
              - button "Add signature" [ref=e359] [cursor=pointer]
              - button "Add comment" [ref=e363] [cursor=pointer]
              - button "Number pages" [ref=e368] [cursor=pointer]
              - button "Find in document" [ref=e373] [cursor=pointer]
            - paragraph [ref=e382]:
              - text: Press
              - generic [ref=e383]: ⌘K
              - text: to find any action, or
              - generic [ref=e384]: "?"
              - text: for keyboard shortcuts.
    - contentinfo [ref=e385]:
      - generic [ref=e386]:
        - button "Previous page" [disabled] [ref=e387]
        - generic [ref=e391]: Page 1 of 3
        - button "Next page" [ref=e392] [cursor=pointer]
      - generic [ref=e396]: 210 × 297 mm
      - status [ref=e397]: This browser can't read that video format.
      - generic [ref=e398]:
        - button "Zoom out" [ref=e399] [cursor=pointer]
        - generic [ref=e402]: 100%
        - button "Zoom in" [ref=e403] [cursor=pointer]
        - button "Fit width" [ref=e406] [cursor=pointer]
        - button "Fit page" [ref=e407] [cursor=pointer]
    - button [aria-hidden] [ref=e408]
    - button [aria-hidden] [ref=e409]
    - button [aria-hidden] [ref=e410]
    - button [aria-hidden] [ref=e411]
    - button [aria-hidden] [ref=e412]
  - alert [ref=e413]
```

# Test source

```ts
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
  162 | test('supplementary: phone creates and exports a PDF through touch controls',async({browser})=>{
  163 |  const context=await browser.newContext({...devices['Pixel 7'],baseURL:'http://localhost:4173',acceptDownloads:true});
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
> 195 |  await expect(page.locator('[data-type=video]')).toHaveCount(1);
      |                                                  ^ Error: expect(locator).toHaveCount(expected) failed
  196 |  const {bytes}=await exported(page);
  197 |  writeFileSync('qa-artifacts/video-output.pdf',bytes);
  198 |  const task=getDocument({data:bytes.slice(),verbosity:0});const doc=await task.promise;
  199 |  const attachments=await doc.getAttachments();
  200 |  expect(attachments).toBeTruthy();
  201 |  const attached=Object.values(attachments!).find(a=>a.filename==='qa-clip.webm');
  202 |  expect(attached).toBeTruthy();expect(Array.from(attached!.content)).toEqual(video);
  203 |  await task.destroy();
  204 | });
  205 | 
```