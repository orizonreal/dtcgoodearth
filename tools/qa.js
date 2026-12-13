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
const phone='918444911007';
const leadKeys=['name','phone','email','unit','timeframe','visit_day','visit_time','requested_item','form_id','page_url','utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid','website'];
const mockPosterFile=path.join(root,require('../assets/optimized/manifest.json').social[0].src);
const mockPoster=(context)=>context.route('https://i.ytimg.com/**',route=>route.fulfill({path:mockPosterFile}));
async function checkVisible(locator,message){
  await locator.waitFor({state:'visible'});
  assert.ok(await locator.isVisible(),message);
}
async function checkEmptyBoxes(page,suffix,scope){
  const failures=await page.evaluate((scope)=>{
    const host=scope?document.querySelector(scope):document.body;
    const selector=(el)=>{
      if(el.id)return '#'+CSS.escape(el.id);
      const tag=el.localName;
      const siblings=Array.from(el.parentElement.children).filter((node)=>node.localName===tag);
      const part=tag+':nth-of-type('+(siblings.indexOf(el)+1)+')';
      return el.parentElement===document.body?'body > '+part:selector(el.parentElement)+' > '+part;
    };
    const visible=(el)=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!el.closest('[hidden],.visually-hidden,.ge-honeypot');
    const media='img,video,iframe,input:not([type=hidden]),select,textarea,button';
    const content=new Map(), problems=[];
    const nodes=Array.from(host.querySelectorAll('*'));
    for(const el of nodes.reverse()){
      if(!visible(el))continue;
      if(Array.from(el.attributes).some(({value})=>/TODO/i.test(value)))problems.push({selector:selector(el),reason:'Unexpected TODO in an attribute'});
      let hasContent=el.matches(media)&&(!el.matches('img')||el.naturalWidth>0);
      for(const node of el.childNodes){
        if(node.nodeType===Node.ELEMENT_NODE){hasContent ||= content.get(node)===true;continue;}
        if(node.nodeType!==Node.TEXT_NODE||!node.textContent.trim())continue;
        const range=document.createRange();
        range.selectNodeContents(node);
        if(!Array.from(range.getClientRects()).some((rect)=>rect.width>0&&rect.height>0))continue;
        hasContent=true;
        if(/TODO/i.test(node.textContent))problems.push({selector:selector(el),reason:'Unexpected visible TODO'});
        if(/\b(?:undefined|null|NaN)\b/i.test(node.textContent))problems.push({selector:selector(el),reason:'Unexpected visible invalid value'});
      }
      content.set(el,hasContent);
      if(!hasContent&&el.getBoundingClientRect().height>40)problems.push({selector:selector(el),reason:'Visible box over 40 px has no content'});
    }
    for(const grid of host.querySelectorAll('.ge-form__grid')){
      if(!visible(grid))continue;
      const style=getComputedStyle(grid);
      const bounds=grid.getBoundingClientRect();
      const columns=style.gridTemplateColumns.split(' ').map(parseFloat);
      const rows=style.gridTemplateRows.split(' ').map(parseFloat);
      const colGap=parseFloat(style.columnGap)||0;
      const rowGap=parseFloat(style.rowGap)||0;
      const cells=Array.from(grid.children).filter(visible).map((el)=>el.getBoundingClientRect());
      let top=bounds.top+(parseFloat(style.paddingTop)||0);
      for(const [row,height] of rows.entries()){
        let left=bounds.left+(parseFloat(style.paddingLeft)||0);
        for(const [column,width] of columns.entries()){
          const middle=left+width/2;
          const filled=cells.some((cell)=>cell.left<=middle&&cell.right>=middle&&cell.bottom>top+1&&cell.top<top+height-1);
          if(!filled)problems.push({selector:selector(grid),reason:'Empty form grid cell, row '+(row+1)+', column '+(column+1)});
          left+=width+colGap;
        }
        top+=height+rowGap;
      }
    }
    for(const script of document.querySelectorAll('script[type="application/ld+json"]')){
      if(/TODO/i.test(script.textContent))problems.push({selector:'script[type="application/ld+json"]',reason:'Unexpected TODO in JSON-LD'});
    }
    return problems;
  },scope);
  for(const [i,failure] of failures.entries()){
    const screenshot=path.join(shots,`${suffix}-empty-${i+1}.png`);
    try{await page.locator(failure.selector).screenshot({path:screenshot,timeout:1500});}
    catch{await page.screenshot({path:screenshot,fullPage:true});}
    console.error(`${suffix}: ${failure.reason} at ${failure.selector} — ${screenshot}`);
  }
  assert.deepEqual(failures,[],`${suffix} empty-box, form-grid and TODO checks`);
}
async function validateLead(browser,{id,request,outcome,trigger}){
  const context=await browser.newContext({viewport:{width:390,height:820},reducedMotion:'reduce'});
  await serveFiles(context);
  await mockPoster(context);
  const page=await context.newPage();
  let observed,postedAt,handoffAt,count=0,details,thanks;
  await page.exposeFunction('qaThanks',(link)=>{thanks=link;});
  await page.addInitScript(()=>{
    new MutationObserver(()=>{
      const panel=document.querySelector('.ge-thanks:not([hidden])');
      if(panel)void window.qaThanks(panel.querySelector('.ge-thanks__wa').href);
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['hidden']});
  });
  await page.route('https://script.google.com/macros/s/**/exec',async(route)=>{
    count++;
    postedAt=Date.now();
    observed=route.request();
    details=await page.evaluate((formId)=>({
      events:window.dataLayer?.filter((entry)=>entry.event==='generate_lead').length,
      sending:document.getElementById(formId).querySelector('button[type="submit"]').textContent,
      disabled:document.getElementById(formId).querySelector('button[type="submit"]').disabled
    }),id);
    if(outcome==='timeout')return;
    if(outcome==='error')return route.abort('failed');
    await route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:'{"ok":true}'});
  });
  await page.route('https://wa.me/**',route=>{
    handoffAt=Date.now();
    return route.fulfill({status:200,body:'Mock WhatsApp destination'});
  });
  await page.goto(`${base}/?utm_source=qa&gclid=demo&fbclid=demo`,{waitUntil:'networkidle'});
  await page.evaluate(()=>sessionStorage.setItem('ge-auto-enquiry','1'));
  if(trigger)await page.locator(`[data-enquire="${trigger}"]`).first().click();
  const form=page.locator('#'+id);
  const submit=form.locator('button[type="submit"]');
  await submit.click();
  await checkVisible(form.locator('[name="phone"][aria-invalid="true"]'),'Invalid phone was accepted');
  await form.locator('[name="name"]').fill('QA Test');
  await form.locator('[name="phone"]').fill('09876543210');
  await form.locator('[name="unit"]').selectOption('3 BHK');
  if(id==='visit-form'){
    await form.locator('[name="visit_day"]').selectOption('Weekend');
    await form.locator('[name="visit_time"]').selectOption('Morning');
  }
  if(id==='contact-form'){
    await form.locator('[name="email"]').fill('qa@example.test');
    await form.locator('[name="timeframe"]').selectOption('This month');
  }
  assert.equal(await form.locator('input[type="checkbox"],[name="consent"]').count(),0);
  const consent=form.locator('.ge-form-consent');
  await checkVisible(consent,'The submit consent line is hidden');
  assert.match(await consent.innerText(),/^By submitting, you agree to be contacted/);
  const honeypot=form.locator('[name="website"]');
  assert.equal(await honeypot.getAttribute('tabindex'),'-1');
  assert.equal(await honeypot.getAttribute('aria-hidden'),'true');
  assert.equal(await honeypot.getAttribute('autocomplete'),'off');
  await honeypot.evaluate(node=>node.value='spam');
  await submit.click();
  assert.equal(count,0);
  await honeypot.evaluate(node=>node.value='');
  const redirected=page.waitForURL('https://wa.me/**',{timeout:7000});
  await submit.click();
  await redirected;
  assert.equal(count,1);
  assert.equal(observed.method(),'POST');
  assert.match(observed.headers()['content-type'],/^text\/plain(?:;|$)/i);
  assert.deepEqual(details,{events:1,sending:'Sending…',disabled:true});
  const payload=observed.postDataJSON();
  assert.deepEqual(Object.keys(payload),leadKeys);
  assert.deepEqual(payload,{
    name:'QA Test',phone:'+919876543210',email:id==='contact-form'?'qa@example.test':'',unit:'3 BHK',
    timeframe:id==='contact-form'?'This month':'',visit_day:id==='visit-form'?'Weekend':'',
    visit_time:id==='visit-form'?'Morning':'',requested_item:request,form_id:id,
    page_url:`${base}/?utm_source=qa&gclid=demo&fbclid=demo`,utm_source:'qa',utm_medium:'',utm_campaign:'',
    utm_term:'',utm_content:'',gclid:'demo',fbclid:'demo',website:''
  });
  const url=new URL(page.url());
  assert.equal(url.pathname,'/'+phone);
  assert.equal(thanks,url.href);
  assert.equal(url.searchParams.get('text'),[
    "Hi, I'm interested in DTC Good Earth, Madhyamgram.",'Name: QA Test','Phone: +919876543210',
    'Unit type: 3 BHK','Request: '+request,...(id==='visit-form'?['Preferred day: Weekend','Preferred time: Morning']:[])
  ].join('\n'));
  if(outcome==='timeout')assert.ok(handoffAt-postedAt>=2400&&handoffAt-postedAt<3000,'Timeout handoff should follow the 2.5 s wait');
  await context.close();
  console.log(`PASS lead ${id} / ${request} / ${outcome}`);
}
async function inspectImages(page,viewport,scope='page'){
  return page.evaluate(({viewport,scope})=>[...document.images].filter((img)=>img.checkVisibility()&&img.naturalWidth).map((img)=>{
    const {width,height}=img.getBoundingClientRect();
    const picture=img.closest('picture');
    const sources=[...picture?.querySelectorAll('source')||[],img];
    return {
      viewport,scope,devicePixelRatio,
      src:img.currentSrc,kind:img.closest('#walkthrough')?'YouTube poster (mocked in QA)':img.alt,
      boxWidth:Math.round(width),boxHeight:Math.round(height),
      browserNaturalWidth:img.naturalWidth,browserNaturalHeight:img.naturalHeight,
      candidates:sources.flatMap((node)=>node.srcset.split(',').map((entry)=>entry.trim().split(/\s+/)[0]).filter(Boolean))
    };
  }),{viewport,scope});
}
async function main(){
  await fs.mkdir(shots,{recursive:true});
  const executablePath=process.env.CHROME_PATH;
  const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-gpu']});
  const mediaCoverage={gallery:0,plans:0,map:0};
  const imageReport=[];
  try{
    for(const bounds of viewports){
      const {width,height,landscape}=bounds;
      const context=await browser.newContext({viewport:{width,height},hasTouch:width<992,reducedMotion:'reduce'});
      await serveFiles(context);
      await mockPoster(context);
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
      await checkEmptyBoxes(page,suffix);
      assert.deepEqual(await page.locator('#safety .ge-safety-tile h3').allTextContents(),
        ['Earthquake-resistant construction','24×7 CCTV surveillance','Fire safety systems','Security guards']);
      assert.deepEqual(await page.locator('#safety .ge-safety-tile use').evaluateAll((nodes)=>nodes.map((node)=>node.getAttribute('href'))),
        ['#i-shield-quake','#i-camera','#i-flame','#i-guard']);
      imageReport.push(...await inspectImages(page,suffix));
      await page.screenshot({path:path.join(shots,`${suffix}.png`),fullPage:true});
      if(!landscape&&[360,390,430,768,1024,1440,1920].includes(width)){
        await page.locator('#home').screenshot({path:path.join(shots,'hero-'+width+'.png'),style:'.ge-header,.ge-mobile-bar,.skip-link { visibility:hidden !important; }'});
      }
      if(!landscape&&[390,1440].includes(width)){
        for(const [region,selector] of [['contact','#contact'],['footer','.ge-footer']]){
          await page.locator(selector).screenshot({path:path.join(shots,'dtc-'+region+'-'+width+'.png'),style:'.ge-header,.ge-mobile-bar,.skip-link { visibility:hidden !important; }'});
        }
      }
      if(!landscape&&[390,768,1024,1440].includes(width)){
        const visit=page.locator('#visit');
        const dimensions=await visit.evaluate((section)=>{
          const rect=(selector)=>section.querySelector(selector).getBoundingClientRect();
          const card=rect('.ge-visit-card'),form=rect('.ge-form--card'),grid=rect('.ge-visit-grid');
          return {image:getComputedStyle(section.querySelector('.ge-visit-card picture')).display,ratio:card.width/card.height,
            sameHeight:Math.abs(card.height-form.height)<1,
            gap:parseFloat(getComputedStyle(section.querySelector('.ge-visit-grid')).gap),
            sideBySide:Math.abs(card.top-form.top)<1,formWidth:form.width,gridWidth:grid.width};
        });
        if(width<768)assert.equal(dimensions.image,'none','Hide the visit image on mobile');
        if(width===768){
          assert.ok(Math.abs(dimensions.ratio-16/7)<0.03);
          assert.ok(Math.abs(dimensions.formWidth-dimensions.gridWidth)<1);
        }
        if(width>=992){
          assert.ok(dimensions.sameHeight&&dimensions.sideBySide,'Desktop visit cards must be equal height and side by side');
          assert.equal(dimensions.gap,32);
        }
        await visit.screenshot({path:path.join(shots,'visit-'+width+'.png'),style:'.ge-header,.ge-mobile-bar,.skip-link { visibility:hidden !important; }'});
      }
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
      await checkEmptyBoxes(page,suffix+'-enquiry','#enquiryModal');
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
      if(width===1440){
        const controls=page.locator('[data-lightbox]:visible');
        const lightbox=page.locator('#lightboxModal');
        for(let i=0;i<await controls.count();i++){
          await controls.nth(i).click();
          await lightbox.locator('img').evaluate((img)=>img.decode());
          const rows=await inspectImages(page,suffix,'lightbox');
          const source=await controls.nth(i).getAttribute('data-full');
          imageReport.push(...rows.filter(({src})=>new URL(src).pathname.endsWith('/'+source)));
          await page.keyboard.press('Escape');
        }
      }
      assert.deepEqual(errors,[],`${suffix} JS or browser errors`);
      console.log(`PASS ${suffix}`);
      await context.close();
    }
    for(const entry of [
      {id:'hero-form',request:'Price details',outcome:'success'},
      {id:'visit-form',request:'Site Visit',outcome:'timeout'},
      {id:'contact-form',request:'Project details',outcome:'error'},
      {id:'enquiry-form',request:'Project details',trigger:'Project details',outcome:'success'},
      {id:'enquiry-form',request:'Brochure',trigger:'Brochure',outcome:'success'},
      {id:'enquiry-form',request:'Detailed floor plan',trigger:'Detailed floor plan',outcome:'error'},
      {id:'enquiry-form',request:'Price breakup – 3 BHK',trigger:'Price breakup – 3 BHK',outcome:'success'}
    ])await validateLead(browser,entry);
    for(const useLocal of [false,true]){
      const context=await browser.newContext({viewport:{width:390,height:820}});
      await serveFiles(context);
      await context.route('https://i.ytimg.com/**',(route)=>{
        if(!useLocal&&route.request().url().endsWith('/hqdefault.jpg')){
          return route.fulfill({path:mockPosterFile});
        }
        return route.fulfill({status:404,body:'Fixture thumbnail unavailable'});
      });
      const page=await context.newPage();
      await page.goto(base,{waitUntil:'networkidle'});
      const poster=page.locator('[data-youtube] img');
      await poster.evaluate((image)=>{image.loading='eager';});
      await page.waitForFunction((local)=>{
        const image=document.querySelector('[data-youtube] img');
        return image?.complete&&image.naturalWidth>0&&image.src.endsWith(local?image.dataset.render:'/hqdefault.jpg');
      },useLocal);
      await context.close();
      console.log('PASS walkthrough poster fallback: '+(useLocal?'project render':'YouTube hqdefault'));
    }
    await fs.writeFile(path.join(shots,'image-viewport-measurements.json'),JSON.stringify(imageReport,null,2));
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
