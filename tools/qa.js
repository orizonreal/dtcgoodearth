'use strict';
(function(){
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const base=process.env.QA_URL||'http://localhost:8080';
const strict=process.argv.includes('--require-media');
const localFiles=process.argv.includes('--local-files');
const root=path.resolve(__dirname,'..');
async function serveFiles(context){
  if(!localFiles)return;
  await context.route(base+'/**',async(route)=>{
    const relative=decodeURIComponent(new URL(route.request().url()).pathname).replace(/^[/]+/,'')||'index.html';
    const file=path.resolve(root,relative);
    if(path.relative(root,file).startsWith('..'))return route.fulfill({status:403});
    try{await fs.access(file);await route.fulfill({path:file});}
    catch{await route.fulfill({status:404,body:'File not found'});}
  });
}
const shots=process.env.QA_SCREENSHOTS||path.join(__dirname,'../qa-screenshots');
const widths=[280,320,360,375,390,393,412,430,768,820,1024,1280,1440,1920];
const viewports=[...widths.map(width=>({width,height:width<=430?820:900})),{width:667,height:375,landscape:true},{width:844,height:390,landscape:true}];
const phone='919876543210';
async function checkVisible(locator,message){
  await locator.waitFor({state:'visible'});
  assert.ok(await locator.isVisible(),message);
}
async function validateForms(page, withEndpoint){
  await page.evaluate(()=>sessionStorage.setItem('ge-auto-enquiry','1'));
  await page.reload({waitUntil:'networkidle'});
  const requests=[
    ['hero-form','Price details'],['visit-form','Site Visit'],
    ['contact-form','Project details'],['enquiry-form','Price breakup – 3 BHK']
  ];
  for(const [id,request] of requests){
    if(id==='enquiry-form')await page.locator('[data-enquire="Price breakup – 3 BHK"]').click();
    const form=page.locator(`#${id}`);
    const submit=form.locator('button[type="submit"]');
    await submit.click();
    await checkVisible(form.locator('[name="phone"][aria-invalid="true"]'),'Invalid phone was accepted');
    await form.locator('[name="name"]').fill('QA Test');
    await form.locator('[name="phone"]').fill('+91 98765 43210');
    await form.locator('[name="unit"]').selectOption('3 BHK');
    if(id==='visit-form'){
      await form.locator('[name="visit_day"]').selectOption('Weekend');
      await form.locator('[name="visit_time"]').selectOption('Morning');
    }
    if(id==='contact-form'){
      await form.locator('[name="email"]').fill('qa@example.test');
      await form.locator('[name="timeframe"]').selectOption('Within 1 month');
    }
    await form.locator('[name="consent"]').check();
    await submit.click();
    await checkVisible(form.locator('xpath=..').locator('.ge-thanks'),'No submission confirmation');
    const payload=await page.evaluate((endpoint)=>endpoint?window.lastLead:window.lastWhatsApp,withEndpoint);
    if(withEndpoint){
      assert.equal(payload.requested_item,request);
      assert.equal(payload.phone,'9876543210');
      assert.equal(payload.consent,true);
      assert.equal(payload.utm_source,'qa');
    }else{
      const url=new URL(payload);
      const msg=url.searchParams.get('text');
      assert.equal(url.origin,'https://wa.me');
      assert.equal(url.pathname,`/${phone}`);
      ['Interested in DTC Good Earth',`Request: ${request}`,'Name: QA Test','Mobile: +91 9876543210','Unit type: 3 BHK','UTM source: qa','Contact consent: Yes'].forEach((part)=>assert.ok(msg.includes(part),part));
      if(id==='visit-form')assert.ok(msg.includes('Preferred day: Weekend')&&msg.includes('Preferred time: Morning'));
      if(id==='contact-form')assert.ok(msg.includes('Email: qa@example.test')&&msg.includes('Buying timeline: Within 1 month'));
    }
    if(id==='enquiry-form')await page.keyboard.press('Escape');
  }
  assert.equal(await page.evaluate(()=>window.dataLayer.filter(x=>x.event==='generate_lead').length),4);
}
async function main(){
  await fs.mkdir(shots,{recursive:true});
  const executablePath=process.env.CHROME_PATH;
  const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-gpu']});
  const mediaCoverage={gallery:0,plans:0,map:0};
  try{
    for(const bounds of viewports){
      const {width,height,landscape}=bounds;
      const context=await browser.newContext({viewport:{width,height},hasTouch:width<992,reducedMotion:'reduce'});
      await serveFiles(context);
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',(e)=>errors.push(e.message));
      page.on('console',(msg)=>{if(msg.type()==='error')errors.push(msg.text());});
      await page.goto(base,{waitUntil:'networkidle'});
      await page.evaluate(()=>sessionStorage.setItem('ge-auto-enquiry','1'));
      await page.reload({waitUntil:'networkidle'});
      const suffix=landscape?`${width}x${height}`:String(width);
      const problems=await page.evaluate(async()=>{
        const images=Array.from(document.images).filter((image)=>image.hasAttribute('src'));
        images.forEach((image)=>{image.loading='eager';});
        await Promise.all(images.map((image)=>image.decode().catch(()=>{})));
        return {
          overflow:document.documentElement.scrollWidth-innerWidth,
          broken:images.filter((image)=>image.naturalWidth===0).map((image)=>image.currentSrc),
          links:Array.from(document.querySelectorAll('a[href^="#"]')).filter((a)=>!document.getElementById(a.hash.slice(1))).map((a)=>a.hash)
        };
      });
      assert.ok(problems.overflow<=0,`${suffix} overflow: ${problems.overflow}`);
      assert.deepEqual(problems.broken,[],`${suffix} broken images`);
      assert.deepEqual(problems.links,[],`${suffix} broken anchors`);
      await page.screenshot({path:path.join(shots,`${suffix}.png`),fullPage:true});
      if(width<992){
        const menu=page.locator('.ge-nav-toggle');
        await menu.click();
        assert.equal(await menu.getAttribute('aria-expanded'),'true');
        await page.keyboard.press('Escape');
        assert.equal(await menu.getAttribute('aria-expanded'),'false');
      }
      await page.locator('.ge-hero [data-enquire]').click();
      const modal=page.locator('#enquiryModal');
      await checkVisible(modal,'Enquiry modal');
      await modal.locator('[data-bs-target="#privacyModal"]').click();
      await checkVisible(page.locator('#privacyModal'),'Privacy modal');
      await page.keyboard.press('Escape');
      await checkVisible(modal,'Enquiry modal restored');
      await page.keyboard.press('Escape');
      assert.ok(!(await modal.isVisible()),'Enquiry should close');
      for(const key of Object.keys(mediaCoverage)){
        mediaCoverage[key]=Math.max(mediaCoverage[key],await page.locator('[data-lightbox="'+key+'"]').count());
      }
      const thumbnail=page.locator('[data-lightbox="gallery"]').first();
      if(await thumbnail.count()){
        await thumbnail.click();
        const light=page.locator('#lightboxModal');
        await checkVisible(light,'Gallery lightbox');
        if(await page.locator('[data-lightbox="gallery"]').count()>1){
          await page.keyboard.press('ArrowRight');
          assert.match(await light.locator('[data-light-count]').innerText(),/^2 \//);
        }
        await page.keyboard.press('Escape');
        assert.ok(!(await light.isVisible()),'Lightbox should close');
        const floor=page.locator('[data-lightbox="plans"]').first();
        if(await floor.count()){
          await floor.click();
          await checkVisible(light,'Floor plan lightbox');
          await light.locator('[data-light-zoom]').click();
          assert.match(await light.locator('img').getAttribute('style'),/scale\(2\.5\)/);
          await page.keyboard.press('Escape');
        }
      }
      assert.deepEqual(errors,[],`${suffix} JS or browser errors`);
      console.log(`PASS ${suffix}`);
      await context.close();
    }
    for(const endpoint of [false,true]){
      const page=await browser.newPage({viewport:{width:390,height:820},hasTouch:true,reducedMotion:'reduce'});
      await serveFiles(page.context());
      await page.route('**/userassets/js/site-config.js',async(route)=>{
        const response=localFiles?undefined:await route.fetch();
        const original=localFiles?await fs.readFile(path.join(root,'userassets/js/site-config.js'),'utf8'):await response.text();
        const routeConfig=`window.SITE_CONFIG=Object.freeze({...window.SITE_CONFIG, WHATSAPP_NUMBER:${JSON.stringify(phone)}, LEAD_ENDPOINT:${JSON.stringify(endpoint?`${base}/qa-lead`:'')}});`;
        await route.fulfill({response,contentType:'text/javascript',body:`${original}\n${routeConfig}`});
      });
      await page.addInitScript(()=>{window.open=(url)=>{window.lastWhatsApp=url;return null;};});
      if(endpoint)await page.route('**/qa-lead',async(route)=>{
        const lead=route.request().postDataJSON();
        await page.evaluate((payload)=>{window.lastLead=payload;},lead);
        await route.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});
      });
      await page.goto(`${base}/?utm_source=qa&gclid=demo&fbclid=demo`,{waitUntil:'networkidle'});
      await validateForms(page,endpoint);
      console.log(`PASS all four forms with ${endpoint?'mock endpoint':'mock WhatsApp destination'}`);
      await page.close();
    }
    const missing=Object.entries({gallery:5,plans:8,map:1}).filter(([name,count])=>mediaCoverage[name]<count);
    if(missing.length){
      const reason='Incomplete source media: '+missing.map(([name,count])=>name+' '+mediaCoverage[name]+'/'+count).join(', ');
      if(strict)throw Error(reason);
      console.warn(reason);
    }
  }finally{await browser.close();}
}
main().catch((error)=>{console.error(error);process.exitCode=1;});
})();
