import {test, expect, devices, type Page} from '@playwright/test';
import {readFileSync, writeFileSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {downloadBytes, fixture, pdfTexts, pdfInfo} from '../tests/e2e/utils';

async function openStudio(page: Page) {
  await page.goto('/studio/');
  await page.locator('input[type=file]').first().setInputFiles(fixture('alpha.pdf'));
  await expect(page.locator('[data-page-root]').first()).toBeVisible();
}
async function exported(page: Page, format='pdf', setup?: (dialog: ReturnType<Page['getByRole']>)=>Promise<void>) {
  await page.getByRole('button',{name:'Export',exact:true}).first().click();
  const d=page.getByRole('dialog',{name:'Export',exact:true});
  await d.getByLabel('Format',{exact:true}).selectOption(format);
  if(setup) await setup(d);
  const pending=page.waitForEvent('download');
  await d.getByRole('button',{name:'Export',exact:true}).click();
  const download=await pending;
  const bytes=await downloadBytes(download);
  await expect(d.getByText(/^Saved /)).toBeVisible();
  await d.getByRole('button',{name:'Close',exact:true}).click();
  return {bytes,name:download.suggestedFilename()};
}

test('dashboard aliases, no-results, category navigation and keyboard search',async({page})=>{
  await page.goto('/dashboard/');
  const search=page.getByRole('searchbox',{name:'Search tools'});
  await search.fill('concatenate');
  await expect(page.getByRole('status')).toContainText('1 tool matches');
  await expect(page.getByRole('link',{name:/Merge PDF/})).toBeVisible();
  await search.fill('no-such-tool-1234');
  await expect(page.getByText(/No available tools match/)).toBeVisible();
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await page.getByRole('navigation',{name:'Categories',exact:true}).getByRole('link',{name:'Security',exact:true}).click();
  await expect(page).toHaveURL(/category=security/);
  await expect(page.getByRole('status')).toContainText('in Security');
  await page.keyboard.press('ControlOrMeta+k');
  await expect(search).toBeFocused();
});

for(const format of ['pdf-pages','jpg','png','txt','md','json']) test(`Studio actual ${format} download is readable`,async({page})=>{
  await openStudio(page);
  const {bytes,name}=await exported(page,format,async d=>{
    if(format==='jpg'||format==='png') await d.getByLabel('Resolution').selectOption('72');
  });
  expect(bytes.length).toBeGreaterThan(10);
  if(['pdf-pages','jpg','png'].includes(format)) {
    expect(name).toMatch(/\.zip$/);
    const files=Object.values(unzipSync(bytes));
    expect(files.length).toBe(3);
    for(const f of files) {
      if(format==='pdf-pages') expect((await pdfInfo(f)).numPages).toBe(1);
      if(format==='jpg') expect([...f.slice(0,3)]).toEqual([255,216,255]);
      if(format==='png') expect([...f.slice(0,4)]).toEqual([137,80,78,71]);
    }
  } else {
    const text=new TextDecoder().decode(bytes);
    expect(text).toContain('ALPHA-P1'); expect(text).toContain('ALPHA-P3');
    if(format==='json') expect(JSON.parse(text)).toBeTruthy();
  }
});

test('Studio redaction removes added text covered by a redaction box',async({page})=>{
  await openStudio(page);
  const root=page.locator('[data-page-root]').first();
  const b=(await root.boundingBox())!;
  await page.getByRole('button',{name:'Text tool',exact:true}).click();
  await page.mouse.click(b.x+80,b.y+320);
  await page.keyboard.type('PRIVATE-ADDED-TEXT-4182');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Redact tool',exact:true}).click();
  await page.mouse.move(b.x+60,b.y+300); await page.mouse.down();
  await page.mouse.move(b.x+430,b.y+400,{steps:5}); await page.mouse.up();
  await expect(page.locator('[data-type=redact]')).toHaveCount(1);
  await page.screenshot({path:'qa-artifacts/redaction-added-before.png'});
  const {bytes}=await exported(page);
  writeFileSync('qa-artifacts/redaction-added-output.pdf',bytes);
  expect((await pdfTexts(bytes)).join(' ')).not.toContain('PRIVATE-ADDED-TEXT-4182');
});

test('Studio partial PDF export retains unsaved changes on other pages',async({page})=>{
  await openStudio(page);
  await page.getByRole('button',{name:'Text tool',exact:true}).click();
  const b=(await page.locator('[data-page-root]').first().boundingBox())!;
  await page.mouse.click(b.x+80,b.y+320); await page.keyboard.type('UNEXPORTED-EDIT'); await page.keyboard.press('Escape');
  await expect(page.getByText('Unsaved changes',{exact:true})).toBeVisible();
  await page.getByRole('checkbox',{name:'Select page 2',exact:true}).check();
  const {bytes}=await exported(page,'pdf',async d=>{await d.getByRole('radio',{name:'Selected (1)',exact:true}).check();});
  writeFileSync('qa-artifacts/partial-export-output.pdf',bytes);
  expect((await pdfInfo(bytes)).numPages).toBe(1);
  expect((await pdfTexts(bytes)).join(' ')).not.toContain('UNEXPORTED-EDIT');
  await expect(page.getByText('Unsaved changes',{exact:true})).toBeVisible();
});

test('Studio export modal keeps keyboard focus inside the modal',async({page})=>{
  await openStudio(page);
  await page.getByRole('button',{name:'Export',exact:true}).first().click();
  const d=page.getByRole('dialog',{name:'Export',exact:true});
  await d.getByRole('button',{name:'Export',exact:true}).focus();
  await page.keyboard.press('Tab');
  expect(await d.evaluate(el=>el.contains(document.activeElement))).toBe(true);
});

test('Studio personal-data scan includes text added by the user',async({page})=>{
  await openStudio(page);
  const b=(await page.locator('[data-page-root]').first().boundingBox())!;
  await page.getByRole('button',{name:'Text tool',exact:true}).click();
  await page.mouse.click(b.x+80,b.y+320); await page.keyboard.type('Contact audit.person@example.com'); await page.keyboard.press('Escape');
  await page.getByRole('tab',{name:'AI',exact:true}).click();
  await page.getByText('Document tools (no download)',{exact:true}).click();
  await page.getByRole('button',{name:'Find personal data',exact:true}).click();
  await page.screenshot({path:'qa-artifacts/studio-added-data-scan.png'});
  await expect(page.locator('pre')).toContainText('Email');
});

for(const width of [320,390,768,1024,1440]) test(`responsive screenshots and reflow at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const route of ['/','/dashboard/','/merge-pdf/','/studio/']) {
    await page.goto(route); await page.waitForTimeout(450);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    expect(overflow,route).toBeLessThanOrEqual(1);
    await page.screenshot({path:`qa-artifacts/${route.replaceAll('/','')||'home'}-${width}.png`,fullPage:true});
  }
});

test('all ready and experimental routes load and all planned tools remain 404',async({request})=>{
  const catalog=readFileSync('lib/catalog.ts','utf8');
  const entries=[...catalog.matchAll(/slug: "([^"]+)"[^\n]*status: "([^"]+)"/g)];
  expect(entries.length).toBe(49);
  for(const [,slug,status] of entries) {
    const r=await request.get(`/${slug}/`);
    expect(r.status(),slug).toBe(status==='planned'?404:200);
  }
});

for(const [name,text] of [['Blank',''],['Title page','Document title'],['Lined notes','Notes'],['Letter','Your name'],['Presentation','Presentation title'],['Poster','HEADLINE']]) test(`supplementary: ${name} template creates a valid PDF`,async({page})=>{
 await page.goto('/studio/');
 await page.getByRole('button',{name,exact:true}).click();
 await expect(page.locator('[data-page-root]').first()).toBeVisible();
 const {bytes}=await exported(page);
 expect((await pdfInfo(bytes)).numPages).toBeGreaterThan(0);
 if(text) expect((await pdfTexts(bytes)).join(' ').replaceAll(' ','')).toContain(text.replaceAll(' ',''));
});

for(const mode of ['Type','Upload']) test(`supplementary: Studio ${mode} signature exports`,async({page})=>{
 await openStudio(page);
 await page.getByRole('button',{name:'Place a signature'}).click();
 const d=page.getByRole('dialog',{name:'Add your signature'});
 await d.getByRole('tab',{name:mode,exact:true}).click();
 if(mode==='Type') {
  await d.getByLabel('Your name',{exact:true}).fill('Alex Example');
  await page.waitForTimeout(250);
 } else await d.locator('input[type=file]').setInputFiles(fixture('landscape.png'));
 await d.getByRole('button',{name:'Insert signature',exact:true}).click();
 await expect(page.locator('[data-type=image]')).toHaveCount(1);
 expect((await pdfInfo((await exported(page)).bytes)).numPages).toBe(3);
});

test('supplementary: phone creates and exports a PDF through touch controls',async({browser,baseURL})=>{
 const context=await browser.newContext({...devices['Pixel 7'],baseURL,acceptDownloads:true});
 const page=await context.newPage();
 await page.goto('/studio/');
 await page.getByRole('button',{name:'Blank',exact:true}).tap();
 await expect(page.locator('[data-page-root]')).toBeVisible();
 const {bytes}=await exported(page);
 expect((await pdfInfo(bytes)).numPages).toBe(1);
 await page.screenshot({path:'qa-artifacts/studio-phone-after-export.png'});
 await context.close();
});

test('video attachment imports a local clip and exports its exact bytes',async({page})=>{
 await openStudio(page);
 const video=await page.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
  const ctx=canvas.getContext('2d')!;
  const stream=canvas.captureStream(10);
  const chunks:Blob[]=[];
  const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
  const result=new Promise<number[]>(resolve=>{
   rec.ondataavailable=e=>chunks.push(e.data);
   rec.onstop=()=>void new Blob(chunks,{type:'video/webm'}).arrayBuffer().then(b=>resolve(Array.from(new Uint8Array(b))));
  });
  rec.start();let frame=0;
  const timer=setInterval(()=>{ctx.fillStyle=frame++%2?'#2563eb':'#14213d';ctx.fillRect(0,0,160,90);ctx.fillStyle='white';ctx.fillText('Synthetic QA video',12,45);},70);
  await new Promise(resolve=>setTimeout(resolve,1000));clearInterval(timer);rec.stop();
  const bytes=await result;stream.getTracks().forEach(t=>t.stop());return bytes;
 });
 await page.getByRole('tab',{name:'Insert',exact:true}).click();
 const choose=page.waitForEvent('filechooser');
 await page.getByRole('button',{name:'Video',exact:true}).click();
 await(await choose).setFiles({name:'qa-clip.webm',mimeType:'video/webm',buffer:Buffer.from(video)});
 await expect(page.locator('[data-type=video]')).toHaveCount(1);
 const {bytes}=await exported(page);
 writeFileSync('qa-artifacts/video-output.pdf',bytes);
 const task=getDocument({data:bytes.slice(),verbosity:0});const doc=await task.promise;
 const attachments=await doc.getAttachments();
 expect(attachments).toBeTruthy();
 const attached=Object.values(attachments!).find(a=>a.filename==='qa-clip.webm');
 expect(attached).toBeTruthy();expect(Array.from(attached!.content)).toEqual(video);
 await task.destroy();
});
