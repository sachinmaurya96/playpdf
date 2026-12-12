# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: audit.spec.ts >> Studio personal-data scan includes text added by the user
- Location: qa-artifacts/audit.spec.ts:106:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: locator('pre')
Expected substring: "Email"
Received string:    "No common personal-data patterns found. That doesn't guarantee there are none."
Timeout: 10000ms

Call log:
  - Expect "toContainText" locator('pre') with timeout 10000ms
  - waiting for locator('pre')
    24 × locator resolved to <pre class="fufBZa_aiOut">No common personal-data patterns found. That does…</pre>
       - unexpected value "No common personal-data patterns found. That doesn't guarantee there are none."

```

```yaml
- text: No common personal-data patterns found. That doesn't guarantee there are none.
```

# Test source

```ts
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
> 115 |   await expect(page.locator('pre')).toContainText('Email');
      |                                     ^ Error: expect(locator).toContainText(expected) failed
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
  204 | });
  205 | 
```