'use strict';
(function () {
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const {createHash}=require('node:crypto');
process.chdir(path.join(__dirname,'..'));
const read=(file)=>fs.readFileSync(file,'utf8');
const write=(file,value)=>fs.writeFileSync(file,value+'\n');
const json=(file)=>JSON.parse(read(file));
const versioned=(file)=>`/${file}?v=${createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,8)}`;
const stylesheet=versioned('userassets/css/style.css');
const configScript=versioned('userassets/js/site-config.js');
const siteScript=versioned('userassets/js/site.js');
const ctx={window:{}};
vm.runInNewContext(read(process.env.SITE_CONFIG_FILE||'userassets/js/site-config.js'),ctx);
const c=ctx.window.SITE_CONFIG;
const media=json('tools/media.json');
const manifest=fs.existsSync('assets/optimized/manifest.json')?json('assets/optimized/manifest.json'):{};
const e=(v)=>String(v??'').replace(/[&<>"']/g,(x)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const filled=(v)=>typeof v==='string'&&Boolean(v.trim());
if(!filled(c.SITE_URL))throw new Error('Fill in SITE_URL in userassets/js/site-config.js.');
for(const key of Object.keys(manifest)){
  manifest[key]=manifest[key].filter(({src})=>fs.existsSync(src));
}
const cp=e(c.channelPartnerName), cpRera=e(c.channelPartnerReraNumber);
const partner=cp?`${cp}, an authorised channel partner of DTC Group`:'an authorised channel partner of DTC Group';
const addr=filled(c.channelPartnerAddress)?e(c.channelPartnerAddress):'', phone=e(filled(c.PHONE)?c.PHONE:'');
const wa=filled(c.WHATSAPP_NUMBER)?phone:'';
const call=(label)=>filled(c.PHONE)?`<a href="tel:+${c.PHONE.replace(/\D/g,'')}">${label}</a>`:`<span>${label}</span>`;
const whatsapp=(label)=>/^91[6-9]\d{9}$/.test(c.WHATSAPP_NUMBER)?`<a href="https://wa.me/${c.WHATSAPP_NUMBER}" target="_blank" rel="noopener noreferrer">${label}</a>`:`<span>${label}</span>`;
const rera='https://rera.wb.gov.in';
const reras=Object.entries(c.reraNumbers).map(([phase,no])=>`${phase} ${no}`).join(' · ');
const disclosure=cp?`This website is managed by ${partner}, not by DTC Group.`:'Authorised channel partner of DTC Group.';
const partnerReady=filled(c.channelPartnerName)&&filled(c.channelPartnerReraNumber);
const areaRange=(unit)=>{
  const [low,high]=c.carpetRanges[unit];
  return `${low}–${high} sq ft`;
};
const price=c.prices[c.startingConfiguration], note='*Prices are onwards. Taxes and charges are extra. Prices are subject to change.';
const sizes=(rows,format='src')=>rows.filter((row)=>row[format]).map((row)=>`${row[format]} ${row.width}w`).join(', ');
const heroSources=[
  {rows:manifest['hero-mobile']||[],media:'(max-width: 767.98px)'},
  {rows:manifest.hero||[],media:manifest['hero-mobile']?.length?'(min-width: 768px)':''}
];
const heroSizes='100vw';
const sourceAttrs=(rows,media,format)=>`${media?`media="${media}" `:''}srcset="${sizes(rows,format)}" sizes="${heroSizes}" width="${rows.at(-1).width}" height="${rows.at(-1).height}"`;
const contentWidth='min(1180px, calc(100vw - clamp(28px, 6vw, 56px)))';
const slot=(columns,gap,span=1,border=0)=>`calc((${contentWidth} - ${(columns-1)*gap}px) / ${columns} * ${span} + ${(span-1)*gap}px - ${border}px)`;
const mapSizes=`(max-width: 767.98px) ${contentWidth}, calc((${contentWidth} - clamp(16px, 5vw, 48px)) / 2)`;
const highlightSizes=`(max-width: 767.98px) calc(${contentWidth} * .83 - 2px), (max-width: 991.98px) ${slot(2,16,1,2)}, ${slot(4,16,1,2)}`;
const visitSizes=`(max-width: 767.98px) 1px, (max-width: 991.98px) ${contentWidth}, ${slot(2,32)}`;
const gallerySizes=(index,count)=>{
  const span=(columns)=>index===count-1?columns-(count-1)%columns:1;
  return `(max-width: 767.98px) ${slot(2,14,span(2))}, ${slot(3,14,span(3))}`;
};
const planSizes=({width,height})=>`${Math.round(175*width/height)}px`;
const pic=(key,alt,size,hero=false)=>{
  const rows=(manifest[key]||[]).filter((row)=>!row.lightbox), last=rows.at(-1);
  if(!last)return '';
  const responsiveAvif=!hero&&sizes(rows,'avif')?`<source type="image/avif" srcset="${sizes(rows,'avif')}" sizes="${size}">`:'';
  const art=hero?heroSources.filter(({rows})=>rows.length).map(({rows,media})=>{
    const avif=sizes(rows,'avif')?`<source type="image/avif" ${sourceAttrs(rows,media,'avif')}>`:'';
    return avif+`<source type="image/webp" ${sourceAttrs(rows,media,'src')}>`;
  }).join(''):'';
  const attrs=`srcset="${sizes(rows)}" sizes="${size}"`;
  const fallback=hero?last:rows[0];
  return `<picture>${art}${responsiveAvif}<img src="${fallback.src}" ${attrs} width="${fallback.width}" height="${fallback.height}" alt="${e(alt)}" ${hero?'fetchpriority="high"':'loading="lazy" decoding="async"'}></picture>`;
};
const logo=(key,position)=>{
  const image=manifest[key]?.[0];
  const size=position==='footer'?150:image?Math.round((key==='logo-white'?36:42)*image.width/image.height):0;
  return pic(key,'DTC Good Earth',size+'px')||'<span class="ge-wordmark"><small>DTC</small> Good Earth</span>';
};
const imageBtn=(key,alt,group,caption=alt,imageSizes=mapSizes)=>{
  const last=manifest[key]?.at(-1);
  if(!last)return '';
  const size=group==='plans'?planSizes(last):imageSizes;
  return `<button class="ge-media-button" type="button" aria-label="Enlarge ${e(alt)}" data-lightbox="${group}" data-full="${last.src}" data-width="${last.width}" data-height="${last.height}" data-caption="${e(caption)}">${pic(key,alt,size)}</button>`;
};
const link=(name,href,style='outline')=>`<a class="ge-btn ge-btn--${style}" href="${e(href)}">${name}</a>`;
const button=(name,item='Project details',style='primary',unit='')=>`<button class="ge-btn ge-btn--${style}" type="button" data-enquire="${e(item)}" data-enquire-title="${e(name)}"${unit?` data-enquire-unit="${e(unit)}"`:''}>${e(name)}</button>`;
const legal=(name,id)=>`<button class="ge-text-button" type="button" data-bs-toggle="modal" data-bs-target="#${id}">${name}</button>`;
const consentLine=`<p class="ge-form-consent">By submitting, you agree to be contacted about DTC Good Earth by call, SMS or WhatsApp, even if your number is on DND. ${legal('Privacy Policy','privacyModal')} · ${legal('Terms','termsModal')}</p>`;
const units=Object.keys(c.prices);
const form=(id,item,submit,{card=false,heading='',visit=false,contact=false,hero=false}={})=>{
  const field=(name,label,input)=>`<div class="ge-field${visit&&name==='unit'?' ge-field--full':''}"><label for="${id}-${name}">${label}</label>${input}<span class="ge-field-error" aria-live="polite" id="${id}-${name}-error"></span></div>`;
  const attr=(name)=>`class="ge-input" name="${name}" id="${id}-${name}" aria-describedby="${id}-${name}-error"`;
  const input=(name,label,other)=>field(name,label,`<input ${attr(name)} ${other}>`);
  const select=(name,label,list,req='required')=>field(name,label,`<select ${attr(name)} ${req}><option value="">Select</option>${list.map((choice)=>`<option>${choice}</option>`).join('')}</select>`);
  const mobile=`<input ${attr('phone')} type="tel" inputmode="numeric" autocomplete="tel" required maxlength="20">`;
  const mobileField=field('phone',contact?'Mobile*':'Mobile',hero||contact||visit?`<div class="ge-phone-field"><span aria-hidden="true">+91</span>${mobile}</div>`:mobile);
  const submitButton=`<button type="submit" class="ge-btn ge-btn--primary ge-btn--block">${submit}</button>`;
  return `<div class="ge-form-wrap${card?' ge-form--card':''}${contact?' ge-contact-form':''}">
  <form id="${id}" class="ge-form${hero?' ge-form--hero':''}" data-lead-form novalidate>
  ${heading?`<h2 class="ge-form__title">${heading}</h2>`:''}
  <input type="hidden" name="requested_item" value="${e(item)}"><input name="website" type="text" class="ge-honeypot" tabindex="-1" aria-hidden="true" autocomplete="off">
  <div class="ge-form__grid">
  ${input('name',contact?'Name*':'Name','autocomplete="name" required maxlength="100"')}
  ${mobileField}
  ${contact?input('email','Email (optional)','type="email" autocomplete="email" maxlength="160"'):''}
  ${select('unit','Unit type',units)}
  ${visit?select('visit_day','Preferred day',['Weekday','Weekend'])+select('visit_time','Preferred time',['Morning','Afternoon','Evening']):''}
  ${contact?select('timeframe','Planning to buy',['This week','Next week','This month','Later'],''):''}
  ${hero?submitButton:''}
  </div>${hero?'':submitButton}${consentLine}</form>
  <div class="ge-thanks" hidden tabindex="-1"><p class="ge-thanks__title">Thank you.</p><p class="ge-thanks__text">Open WhatsApp to continue with your enquiry.</p>
  <a class="ge-btn ge-btn--outline ge-thanks__wa" href="https://wa.me/${c.WHATSAPP_NUMBER}">Open WhatsApp</a>
  <button type="button" class="ge-text-button ge-thanks__again">Send another enquiry</button></div></div>`;
};
const section=(id,eye,title,body,cls='',intro='')=>`<section id="${id}" class="ge-section ${cls}"><div class="container"><div class="ge-section-head"><p class="ge-eyebrow">${eye}</p><h2>${title}</h2>${intro?`<p>${intro}</p>`:''}</div>${body}</div></section>`;
const modal=(id,title,body)=>`<div class="modal fade ge-modal" id="${id}" tabindex="-1" aria-hidden="true" aria-labelledby="${id}-title"><div class="modal-dialog modal-dialog-centered"><div class="modal-content">
<button type="button" class="ge-modal__close" data-bs-dismiss="modal" aria-label="Close">×</button><h2 id="${id}-title" class="ge-modal__title">${title}</h2>${body}</div></div></div>`;
const faq=[
  ['Where is DTC Good Earth located?','Off Badu Road in Madhyamgram, Kolkata 700129, about 3 minutes from Madhyamgram Chowmatha, with access via Jessore Road.'],
  ['What are the starting prices?',`2 BHK starts at ${c.prices['2 BHK']} and 3 BHK starts at ${c.prices['3 BHK']}. Taxes and charges are extra. Prices may change.`],
  ['Which configurations are available?','The gated community offers 2 BHK and 3 BHK apartments.'],
  ['What are the carpet areas?',`2 BHK apartments have ${areaRange('2 BHK')} of carpet area and 3 BHK apartments have ${areaRange('3 BHK')}, as per the developer's floor plans.`],
  ...(partnerReady?[['Who runs this website?',`This website is managed by ${c.channelPartnerName}, an authorised channel partner of DTC Group (Agent WBRERA ${c.channelPartnerReraNumber}). This is not the official website of DTC Group.`]]:[]),
  ['What are the project RERA registration numbers?',reras],
  ['What are the signature amenities?','A natural pond with a floating deck, a cascading swimming pool, and a stepped garden with a reflexology path.'],
  ['Which railway station is closest?','Madhyamgram Station is 2 km away.'],
  ['Are schools and hospitals nearby?',`Camellia School of Business Management is 1 km away and Julien Day School is 4 km away. ${filled(c.orchidDistance)?`Orchid International School is ${c.orchidDistance} away. `:''}Heartland Hospital and Romalinda Hospital are each 3 km away.`],
  ...(filled(c.possession)?[['When is possession expected?',c.possession]]:[]),
  ['Can I get home-loan guidance?','Ask the channel-partner team about financing when you enquire or request a site visit.'],
  ['How do I book a site visit?','Submit the site visit form with your contact details, preferred day and time. The channel-partner team will contact you to confirm.']
].filter(([,answer])=>filled(answer));
const distance={
  Transport:[['Madhyamgram Station','2 km'],['New Barrackpore Station','6 km'],['Barasat Railway Station','7 km'],['Madhyamgram Chowmatha','About 3 min']],
  Education:[...(filled(c.orchidDistance)?[['Orchid International School',c.orchidDistance]]:[]),['Camellia School of Business Management','1 km'],['Julien Day School','4 km']],
  Shopping:[['Daily bazaar','800 m'],['Reliance Mall','3 km'],['Star Mall','4 km']],
  Healthcare:[['Heartland Hospital','3 km'],['Romalinda Hospital','3 km'],['Narayana Hospital','4 km']]
};
const coords=Number.isFinite(c.GEO.latitude)&&Number.isFinite(c.GEO.longitude);
const maps='https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent(coords?`${c.GEO.latitude},${c.GEO.longitude}`:'DTC Good Earth Madhyamgram');
const youtube=/^[\w-]{11}$/.test(c.youtubeId)?c.youtubeId:'';
const movie=/^assets\/[\w/-]+\.mp4$/i.test(c.videoSrc)&&fs.existsSync(c.videoSrc)?c.videoSrc:'';
const videoAsset=(ext)=>{const file=movie.replace(/\.mp4$/,ext);return file&&fs.existsSync(file)?file:'';};
const video=movie?`<div class="ge-video"><video controls loop muted playsinline preload="none" ${videoAsset('.webp')?`poster="${videoAsset('.webp')}"`:''}>${videoAsset('.webm')?`<source src="${videoAsset('.webm')}" type="video/webm">`:''}<source src="${movie}" type="video/mp4"></video><button type="button" class="ge-btn ge-btn--light" data-video-sound>Unmute video</button></div>`:
  youtube?`<div class="ge-video"><button type="button" class="ge-video-facade" data-youtube="${youtube}"><img width="1280" height="720" loading="lazy" decoding="async" alt="Play the DTC Good Earth walkthrough video" src="https://i.ytimg.com/vi/${youtube}/maxresdefault.jpg" data-fallback="https://i.ytimg.com/vi/${youtube}/hqdefault.jpg"${manifest.hero?.length?` data-render="${manifest.hero[0].src}"`:''}><span class="ge-btn ge-btn--light">Play walkthrough</span></button></div>`:'';
const base=filled(c.SITE_URL)?new URL('/',c.SITE_URL).href:'';
if(base&&!base.startsWith('https:'))throw new Error('SITE_URL must use HTTPS');
const socialAsset=manifest.social?.[0].src||c.socialImage;
const social=base&&fs.existsSync(socialAsset)?new URL(socialAsset,base).href:'';
const title=`DTC Good Earth Madhyamgram | 2 & 3 BHK Flats from ${price}*`;
const description=`Explore 2 & 3 BHK flats at DTC Good Earth, Madhyamgram, from ${price}*. See floor plans and book a site visit with an authorised channel partner.`;
const gtm=/^GTM-[A-Z0-9]+$/.test(c.GTM_ID)?c.GTM_ID:'';
const gtmHead=gtm?`<script>window.dataLayer=window.dataLayer||[];addEventListener('load',function(){function load(){window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${gtm}';document.head.append(s)}if(window.requestIdleCallback)requestIdleCallback(load,{timeout:2500});else setTimeout(load,1500)},{once:true});</script>`:'';
const ga4=!gtm&&/^G-[A-Z0-9]+$/.test(c.GA4_ID)?c.GA4_ID:'';
const ga4Head=ga4?`<script>
window.dataLayer=window.dataLayer||[];
function gtag(){window.dataLayer.push(arguments);}
gtag('js',new Date());
gtag('config','${ga4}',{send_page_view:false});
gtag('event','page_view');
addEventListener('load',function(){
  var script=document.createElement('script');
  script.async=true;
  script.src='https://www.googletagmanager.com/gtag/js?id=${ga4}';
  document.head.append(script);
},{once:true});
</script>`:'';
const gtmBody=gtm?`<noscript><iframe title="Google Tag Manager" src="https://www.googletagmanager.com/ns.html?id=${gtm}" width="0" height="0" hidden></iframe></noscript>`:'';
const icons={
  phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 18 18 0 0 1-7.9-2.8 18 18 0 0 1-5.5-5.5 18 18 0 0 1-2.8-8A2 2 0 0 1 5.6 3h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.5 2.1l-1.3 1.3a15 15 0 0 0 5.5 5.5l1.3-1.3a2 2 0 0 1 2.1-.5l2.1.5a2 2 0 0 1 1.7 1.8Z"/>',
  whatsapp:'<path d="M21 11.7a9 9 0 0 1-13.3 8L3 21l1.3-4.5A9 9 0 1 1 21 11.7Z"/><path d="M8 8c.5 4 3 6.4 7.6 7.2l1.3-2.1-2.7-1.2-1 1a7 7 0 0 1-2.9-2.9l1-1L10 6.8 8 8Z"/>',
  pin:'<path d="M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  badge:'<circle cx="12" cy="9" r="6"/><path d="m8 14-2 7 6-3 6 3-2-7m-6-5 1.5 1.5L14 8"/>',
  network:'<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8 11 8-5m-8 7 8 5"/>',
  'shield-quake':'<path d="M12 22S4 18 4 11V5l8-3 8 3v6c0 7-8 11-8 11Z"/><path d="m8 12 2-3 2 6 2-6 2 3"/>',
  camera:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  flame:'<path d="M13 2c1 5-3 6-2 10 2 0 3-2 3-3 4 3 5 8 2 11-2 2-6 2-9 0-4-3-2-9 1-12 0 3 1 4 2 4-1-5 2-7 3-10Z"/>',
  guard:'<path d="m4 8 8-5 8 5-4 4H8Z"/><path d="M8 12v2a4 4 0 0 0 8 0v-2m-11 9c0-3 3-4 7-4s7 1 7 4"/>'
};
const sprite=`<svg xmlns="http://www.w3.org/2000/svg" class="ge-sprite" width="0" height="0" aria-hidden="true">${Object.entries(icons).map(([id,d])=>`<symbol id="i-${id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${d}</symbol>`).join('')}</svg>`;
const project={'@type':'ApartmentComplex','@id':base+'#project',name:c.projectName,address:{'@type':'PostalAddress',streetAddress:'Off Badu Road, near Madhyamgram Chowmatha',addressLocality:'Madhyamgram, Kolkata',postalCode:'700129',addressRegion:'West Bengal',addressCountry:'IN'},identifier:Object.entries(c.reraNumbers).map(([name,value])=>({'@type':'PropertyValue',name,value})),offers:Object.entries(c.prices).map(([unit,value])=>{
  const match=value.match(/^₹([\d.]+)\s+(Lakh|Cr)$/i);
  if(!match)throw new Error(`Invalid price format for ${unit}`);
  return {'@type':'Offer',priceCurrency:'INR',price:Math.round(Number(match[1])*(match[2].toLowerCase()==='cr'?10000000:100000)),description:`Starting price for ${unit}. Taxes and charges extra.`,itemOffered:{'@type':'Apartment',name:`${unit} at ${c.projectName}`,floorSize:{'@type':'QuantitativeValue',minValue:c.carpetRanges[unit][0],maxValue:c.carpetRanges[unit][1],unitCode:'FTK'}}};
})};
project.url=base;
project.amenityFeature=c.amenityFeatures.filter(filled).map((name)=>({'@type':'LocationFeatureSpecification',name,value:true}));
if(Number.isInteger(c.numberOfAvailableAccommodationUnits)&&c.numberOfAvailableAccommodationUnits>=0){
  project.numberOfAvailableAccommodationUnits=c.numberOfAvailableAccommodationUnits;
}
if(social)project.image=social;
if(coords)project.geo={'@type':'GeoCoordinates',...c.GEO};
const graph=[
  project,
  {'@type':'WebSite','@id':base+'#website',name:c.projectName,url:base,inLanguage:'en-IN'},
  {'@type':'WebPage','@id':base+'#webpage',name:title,url:base,dateModified:c.LAST_UPDATED,inLanguage:'en-IN',isPartOf:{'@id':base+'#website'},about:{'@id':project['@id']}},
  {'@type':'FAQPage',mainEntity:faq.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))}
];
if(youtube&&filled(c.videoUploadDate)){
  graph.push({'@type':'VideoObject','@id':base+'#walkthrough-video',name:`${c.projectName} Walkthrough Video`,description:`A walkthrough of ${c.projectName} in Madhyamgram, Kolkata.`,
    thumbnailUrl:`https://i.ytimg.com/vi/${youtube}/maxresdefault.jpg`,uploadDate:c.videoUploadDate,embedUrl:`https://www.youtube-nocookie.com/embed/${youtube}`,about:{'@id':project['@id']}});
}
if(filled(c.channelPartnerName)){
  graph.push({'@type':'RealEstateAgent',name:c.channelPartnerName,url:base,telephone:c.PHONE,areaServed:['Madhyamgram','Kolkata'],
    ...(filled(c.channelPartnerReraNumber)?{identifier:c.channelPartnerReraNumber}:{}),...(filled(c.channelPartnerAddress)?{address:c.channelPartnerAddress}:{})});
}
const validateSchema=(node)=>{
  if(node===null||(typeof node==='string'&&(!node.trim()||/TODO/i.test(node)))||(Array.isArray(node)&&!node.length)){
    throw new Error('JSON-LD contains an empty value or placeholder.');
  }
  if(typeof node==='object')Object.values(node).forEach(validateSchema);
};
const data={'@context':'https://schema.org','@graph':graph};
validateSchema(data);
const schema=JSON.stringify(data).replace(/</g,'\\u003c');
const favicons=fs.existsSync('favicon.ico')?'<link rel="icon" href="/favicon.ico"><link rel="icon" sizes="32x32" href="/favicon-32.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">':'';
const head=`<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="color-scheme" content="light"><meta name="theme-color" content="#1E4D3B">${favicons}`;
const preload=heroSources.filter(({rows})=>rows.length).map(({rows,media})=>{
  const format=sizes(rows,'avif')?'avif':'src';
  return `<link rel="preload" as="image" type="${format==='avif'?'image/avif':'image/webp'}" ${media?`media="${media}" `:''}imagesrcset="${sizes(rows,format)}" imagesizes="${heroSizes}" fetchpriority="high">`;
}).join('');
const critical=read('userassets/css/style.css').split('/* START CRITICAL */')[1].split('/* END CRITICAL */')[0].trim().replaceAll('../../assets/','assets/');
if(Buffer.byteLength(critical)>14500)throw new Error('Critical CSS exceeds 14.5 KB');
const plans=c.floorPlans.filter(({id})=>manifest['plan-'+id.toLowerCase()]?.length);
const planFilters=plans.length?['All',...units.filter((unit)=>plans.some((plan)=>plan.unit===unit))]:[];
const planCards=plans.map(({id,unit,area})=>{
  const caption=unit&&Number.isFinite(area)?`Plan ${id} – ${unit} · ${area} sq ft carpet`:`Plan ${id}`;
  return `<article class="ge-card" data-plan-type="${e(unit)}">${imageBtn('plan-'+id.toLowerCase(),`DTC Good Earth floor plan ${id}`,'plans',caption)}<div class="ge-card__body"><h3>${e(caption)}</h3></div></article>`;
}).join('');
const galleryImages=media.gallery.filter(({id})=>manifest['gallery-'+id]?.length);
const gallery=galleryImages.map(({id,caption},index)=>`<figure>${imageBtn('gallery-'+id,caption,'gallery',caption,gallerySizes(index,galleryImages.length))}<figcaption>${e(caption)} <small>Artist’s impression</small></figcaption></figure>`).join('');
const icon=(name)=>`<svg class="ge-icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const socialLinks=Object.entries(c.socialLinks).filter(([,url])=>/^https:\/\//.test(url)).map(([label,url])=>`<li><a href="${e(url)}" aria-label="${e(label)}" target="_blank" rel="noopener noreferrer">${icon('network')}<span class="visually-hidden">${e(label)}</span></a></li>`).join('');
const registration=Object.entries(c.reraNumbers).map(([phase,no])=>`${e(phase)}: ${e(no)}`).join('<br>');
const contactRow=(name,label,value)=>`<li><span class="ge-contact-icon${name==='whatsapp'?' ge-contact-icon--wa':''}">${icon(name)}</span><span><small>${label}</small>${value}</span></li>`;
const footerRow=(name,value)=>`<li>${icon(name)}<span>${value}</span></li>`;
const credit=manifest.credit?.length?`<a href="https://dishanwebwing.com/" target="_blank" rel="noopener" class="ge-credit" aria-label="Designed and developed by Dishan Web Wings"><span>Designed &amp; developed by</span>${pic('credit','Dishan Web Wings','40px')}</a>`:'';
const dateLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(c.LAST_UPDATED));
const highlights=media.highlights.filter(({key})=>manifest['highlight-'+key]?.length).map(({key,title,description})=>`<article class="ge-card">${pic('highlight-'+key,title,highlightSizes)}<div class="ge-card__body"><h3>${e(title)}</h3><p>${key==='homes'?e(`2 BHK from ${c.prices['2 BHK']}* (${areaRange('2 BHK')} carpet) and 3 BHK from ${c.prices['3 BHK']}* (${areaRange('3 BHK')} carpet).`):e(description)}</p></div></article>`).join('');
const table=Object.entries(c.prices).map(([unit,value])=>`<tr><th scope="row">${unit}</th><td data-label="Carpet Area">${areaRange(unit)}</td><td data-label="Starting Price">${e(value)}*</td><td>${button('Price Breakup',`Price breakup – ${unit}`,'outline',unit)}</td></tr>`).join('');
const distances=Object.entries(distance).map(([category,items],i)=>`<details class="ge-distance"${!i?' open':''}><summary>${category}</summary><dl>${items.map(([name,value])=>`<div><dt>${e(name)}</dt><dd>${e(value)}</dd></div>`).join('')}</dl></details>`).join('');
const safetyItems=[
  ['shield-quake','Earthquake-resistant construction'],
  ['camera','24×7 CCTV surveillance'],
  ['flame','Fire safety systems'],
  ['guard','Security guards']
];
const safety=safetyItems.map(([key,label])=>`<div class="ge-safety-tile"><svg class="ge-icon" aria-hidden="true"><use href="#i-${key}"></use></svg><h3>${label}</h3></div>`).join('');
const [areaMin,areaMax]=[Math.min(...Object.values(c.carpetRanges).flat()),Math.max(...Object.values(c.carpetRanges).flat())];
const stats=[['2 & 3 BHK','Apartment configurations'],[`${price}*`,'onwards'],[`${areaMin}–${areaMax} sq ft`,'carpet'],['2 km','to Madhyamgram Station'],['3 min','to Chowmatha'],['WBRERA registered',`· ${Object.keys(c.reraNumbers).length} phases`]];
const quickFacts=[
  ['Developer',c.developerName],['Location',c.location],['Configurations',units.join(' / ')],
  ['Carpet area',units.map((unit)=>`${unit} ${areaRange(unit)}`).join(' · ')+' (as per floor plans)'],
  ['Starting price',`${price}* onwards`],['RERA',reras],['Possession',c.possession]
].filter(([,value])=>filled(value)).map(([label,value])=>`<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join('');
const nav=[
  ['overview','Overview',true],['highlights','Highlights',highlights],['plans','Plans',plans.length],
  ['walkthrough','Walkthrough',video],['location','Location',distances],['gallery','Gallery',gallery],['contact','Contact',true]
].filter(([, ,visible])=>visible).map(([id,label])=>`<li><a href="#${id}">${label}</a></li>`).join('');
const summary=`${c.projectName} is a gated community of 2 and 3 BHK apartments by ${c.developerName} ${c.summaryLocation}. 2 BHK (${areaRange('2 BHK')} carpet) starts at ${c.prices['2 BHK']}* and 3 BHK (${areaRange('3 BHK')}) at ${c.prices['3 BHK']}*, with RERA ${Object.entries(c.reraNumbers).map(([phase,number],i)=>`${i?number.split('/').at(-1):number} (${phase})`).join(' and ')}.`;
const visitBenefits=[
  ['pin','Guided project tour','Walk through the towers, the pond and the stepped garden.'],
  ['badge','Latest price sheet','Current prices and offers for 2 & 3 BHK.'],
  ['network','Home-loan guidance','Help with paperwork and bank options.']
];
const visitCard=`<div class="ge-visit-card">
${pic('site-visit','DTC Good Earth towers at dusk (artist’s impression)',visitSizes)}
<div class="ge-visit-overlay">
<p class="ge-visit-intro">See the site and discuss the apartment options with our team.</p>
<ul class="ge-visit-benefits">${visitBenefits.map(([name,label,value])=>`<li><span class="ge-visit-icon">${icon(name)}</span><div><strong>${e(label)}</strong><span class="ge-visit-description">${e(value)}</span></div></li>`).join('')}</ul>
<p class="ge-visit-contact">Prefer to talk? ${call('Call '+phone)} · ${whatsapp('WhatsApp us')}</p>
</div></div>`;
const html=`<!doctype html>
<html lang="en-IN"><head>
${head}
${preload}
<title>${e(title)}</title><meta name="description" content="${e(description)}">
${base?`<link rel="canonical" href="${e(base)}"><meta property="og:url" content="${e(base)}">`:''}
<meta property="og:type" content="website"><meta property="og:site_name" content="${e(c.projectName)}"><meta property="og:locale" content="en_IN">${filled(c.GSC_VERIFICATION)?`<meta name="google-site-verification" content="${e(c.GSC_VERIFICATION)}">`:''}<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(title)}"><meta name="twitter:description" content="${e(description)}">${social?`<meta property="og:image" content="${e(social)}"><meta name="twitter:image" content="${e(social)}">`:''}
<link rel="manifest" href="site.webmanifest">
<style id="critical-css">${critical}</style>
<link rel="stylesheet" href="${stylesheet}" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="${stylesheet}"></noscript>
<script id="ge-structured-data" type="application/ld+json">${schema}</script>
${gtmHead}${ga4Head}<script defer src="${configScript}"></script><script defer src="${siteScript}"></script>
</head><body>${gtmBody}${sprite}<a class="skip-link" href="#main">Skip to main content</a>
<header class="ge-header" data-track-area="header"><div class="container ge-header__bar">
<a class="ge-header__brand${manifest['logo-color']||!manifest['logo-white']?'':' ge-logo-on-green'}" href="#home" aria-label="DTC Good Earth home">${logo(manifest['logo-color']?'logo-color':'logo-white')}</a>
<nav class="ge-nav" id="site-nav" aria-label="Main navigation"><ul class="ge-nav__list">${nav}</ul><div class="ge-nav__cta">${link('Book a Site Visit','#visit','primary')}</div></nav>
<div class="ge-header__end">${call(phone)}${link('Book a Site Visit','#visit','primary')}</div><button class="ge-nav-toggle" type="button" aria-label="Open menu" aria-controls="site-nav" aria-expanded="false"><span></span></button>
</div></header><main id="main" tabindex="-1">
<section id="home" class="ge-hero" aria-labelledby="hero-title">
${manifest.hero?.length?`<div class="ge-hero__media">${pic('hero',"DTC Good Earth Madhyamgram – garden path between the towers (artist's impression)",'100vw',true)}</div>`:''}
<div class="container ge-hero__inner"><div class="ge-hero__card">
<div class="ge-hero__summary">
<h1 class="ge-hero__title" id="hero-title">DTC Good Earth – 2 &amp; 3 BHK Flats in Madhyamgram, Kolkata</h1>
<div class="ge-hero__prices">${Object.entries(c.prices).map(([unit,value])=>`<p class="ge-price-box"><span class="ge-price-box__label">${unit}</span><strong class="ge-price-box__value">${e(value)}*</strong></p>`).join('')}</div>
<p class="ge-hero__note">${e(reras)}</p>
${partnerReady?`<p class="ge-hero__note">Marketed by ${cp} · Agent WBRERA ${cpRera}</p>`:''}</div>
${form('hero-form','Price details','Get Price Details',{hero:true})}
<div class="ge-hero__actions">${link('Book a Site Visit','#visit')}${button('Enquire Now')}</div>
</div><p class="ge-answer-first">${e(summary)}</p></div></section>
<section class="ge-stats" aria-label="At a glance"><div class="container"><ul class="ge-stats__list">${stats.map(([value,label])=>`<li class="ge-stat"><p class="ge-stat__value">${e(value)}</p><p class="ge-stat__label">${e(label)}</p></li>`).join('')}</ul><p class="ge-stats__note">${note}</p></div></section>
${section('overview','The Project','A quieter setting in Madhyamgram',`<div class="ge-overview"><p>DTC Good Earth is a gated community of 2 and 3 BHK apartments by DTC Group. The natural pond and stepped garden give residents room to slow down, while Madhyamgram Chowmatha and Jessore Road keep daily errands and commutes within reach.</p><ul class="ge-checklist"><li>2 and 3 BHK apartments</li><li>Off Badu Road in North 24 Parganas</li><li>Natural pond, swimming pool and stepped garden</li></ul><dl class="ge-quick-facts">${quickFacts}</dl><div class="ge-actions">${button('Download Brochure','Brochure')}${plans.length?link('View Floor Plans','#plans'):button('Get detailed floor plan','Detailed floor plan')}${link('Book a Site Visit','#visit')}</div></div>`)}
${highlights?section('highlights','At a Glance','DTC Good Earth Amenities &amp; Highlights',`<div class="ge-highlights">${highlights}</div>`,'ge-cream'):''}
${section('configuration','Apartment Options','DTC Good Earth Price &amp; Carpet Area',`<table class="ge-config"><thead><tr><th scope="col">Type</th><th scope="col">Carpet Area</th><th scope="col">Starting Price</th><th scope="col">Price Details</th></tr></thead><tbody>${table}</tbody></table><p class="ge-footnote">${note}</p><p class="ge-footnote">Carpet areas as per floor plan, confirm with developer.</p>`)}
${plans.length?section('plans','Plans','DTC Good Earth Floor Plans – 2 &amp; 3 BHK',`<div class="ge-filters" aria-label="Filter floor plans">${planFilters.map((x,i)=>`<button type="button" class="ge-filter" data-filter="${x}" aria-pressed="${i===0}">${x}</button>`).join('')}</div><div class="ge-plans">${planCards}</div><div class="ge-actions">${button('Get detailed floor plan','Detailed floor plan')}</div>`,'ge-cream'):''}
${section('visit','Visit the Project','Request a Site Visit',`<div class="ge-visit-grid">${visitCard}${form('visit-form','Site Visit','Request a Site Visit',{card:true,visit:true})}</div>`,'ge-dark')}
${video?section('walkthrough','On Video','DTC Good Earth Walkthrough Video',video):''}
${gallery?section('gallery','Project Images','DTC Good Earth Photos',`<div class="ge-gallery">${gallery}</div>`):''}
${section('location','Around the Neighbourhood','DTC Good Earth Location – Off Badu Road, Madhyamgram',`<div class="ge-columns"><div>${imageBtn('map','DTC Good Earth location map','map')}<p><a href="${maps}" class="ge-btn ge-btn--outline" target="_blank" rel="noopener noreferrer">Open in Google Maps</a></p></div><div>${distances}</div></div>`,'ge-cream','Off Badu Road · About 3 minutes from Madhyamgram Chowmatha · Access via Jessore Road')}
${section('safety','Peace of Mind','Safety &amp; Security',`<div class="ge-safety">${safety}</div>`,'','A gated community with round-the-clock security and safety-first construction.')}
${section('faq','Common Questions','Frequently Asked Questions',`<div class="ge-faq">${faq.map(([q,a])=>`<details><summary><h3>${e(q)}</h3></summary><p>${e(a)}</p></details>`).join('')}</div>`,'ge-cream')}
${section('contact',"We're here to help",'Get In Touch',`<div class="ge-contact-grid"><aside class="ge-contact-card" data-track-area="contact-card">
<h3>DTC Good Earth Sales Team</h3><ul class="ge-contact-list">
${contactRow('phone','Call',call(phone))}
${contactRow('whatsapp','WhatsApp',whatsapp('Chat on WhatsApp'))}
${contactRow('pin','Project address',e(c.location))}
${contactRow('shield-quake','WBRERA registration',registration)}
${contactRow('badge','Who we are',`Authorised channel partner of DTC Group${cpRera?` · Agent RERA ${cpRera}`:''}`)}
</ul></aside>${form('contact-form','Project details','Submit Enquiry',{card:true,contact:true})}</div>`,'ge-cream')}
</main>
<footer class="ge-footer" data-track-area="footer">
<div class="container ge-footer__grid">
<div class="ge-footer__brand">${logo(manifest['logo-color']?.length?'logo-color':'logo-white','footer')}<p>2 &amp; 3 BHK flats off Badu Road, Madhyamgram – natural pond, cascading pool and stepped garden.</p></div>
<nav aria-label="Footer"><p class="ge-footer__heading">Quick links</p><ul class="ge-footer__links">${nav}</ul></nav>
<div><p class="ge-footer__heading">Contact</p><ul class="ge-footer__contact">
${footerRow('phone',call(phone))}${footerRow('whatsapp',whatsapp('WhatsApp us'))}
${footerRow('pin',e(c.location))}${footerRow('shield-quake',`RERA<br>${registration}`)}</ul></div>
<div><p class="ge-footer__heading">Developer</p><p><strong>DTC Group</strong></p><p>${disclosure}</p>
${cpRera?`<p>Channel Partner RERA No.: ${cpRera}</p>`:''}${socialLinks?`<ul class="ge-footer__social">${socialLinks}</ul>`:''}</div>
</div>
<div class="ge-footer__bottom"><div class="container">
<p class="ge-footer__disclaimer"><strong>Disclaimer:</strong> Project details, areas, amenities, images, prices and timelines shown here are for general information only and may change. Images are artist's impressions. *Prices exclude other charges and are subject to change; T&amp;C apply. This page is not an offer or contract. Confirm current availability, pricing, specifications and statutory information directly with DTC Group. DTC Good Earth is registered with WBRERA as ${e(c.reraNumbers['Phase 1'])} (Phase 1) and ${e(c.reraNumbers['Phase 2'])} (Phase 2).</p>
<div class="ge-footer__meta"><p>© 2026 DTC GOOD EARTH · ${legal('Privacy Policy','privacyModal')} · ${legal('Terms &amp; Conditions','termsModal')} · Last updated: <time datetime="${e(c.LAST_UPDATED)}">${e(dateLabel)}</time></p>${credit}</div>
</div></div></footer>
${modal('enquiryModal','Enquire Now',`<p class="ge-modal__intro">Share your details and our team will get in touch.</p>${form('enquiry-form','Project details','Submit Enquiry')}`)}
${modal('privacyModal','Privacy Policy',`<p>${cp?cp:'Our team'} uses your details to respond to enquiries, arrange visits and follow up through the contact channels you consented to. Campaign identifiers help us understand how visitors found the site.</p><p>Enquiry details are saved to our lead sheet and may be shared with DTC Group to arrange site visits and bookings. You can withdraw consent any time by calling ${call(phone)} or sending a ${whatsapp('WhatsApp message')}. To request access, correction or deletion, contact our team at the same number${addr?` or write to ${addr}`:''}.</p>`)}
${modal('termsModal','Terms',`<p>Prices, areas, specifications and timelines are indicative and may change. Images are illustrative. Website content does not constitute an offer or contract.</p><p>Verify the details with DTC Group and <a href="${rera}">West Bengal RERA</a>. ${partnerReady?`The channel partner is ${cp} (WBRERA ${cpRera}).`:''}</p>`)}
${modal('lightboxModal','Project Images',`<div class="ge-lightbox"><figure><div class="ge-lightbox__stage"></div><figcaption></figcaption></figure><div class="ge-lightbox__controls"><button class="ge-btn ge-btn--outline" type="button" data-light-prev aria-label="Previous image">‹</button><span data-light-count></span><span class="visually-hidden" data-light-announce aria-live="polite"></span><button class="ge-btn ge-btn--outline" type="button" data-light-next aria-label="Next image">›</button><button class="ge-btn ge-btn--outline" type="button" data-light-zoom hidden>Zoom</button></div></div>`)}
<nav class="ge-mobile-bar" aria-label="Quick contact" data-track-area="mobile bar">${call('Call')}${whatsapp('WhatsApp')}${button('Enquire')}</nav>
</body></html>`;
write('index.html',html.replace(/[ \t]+$/gm,''));
write('404.html',`<!doctype html><html lang="en-IN"><head>${head}<meta name="robots" content="noindex"><title>Page not found | DTC Good Earth</title><link rel="stylesheet" href="${stylesheet}">${gtmHead}${ga4Head}</head><body>${gtmBody}<main class="container ge-section"><p class="ge-eyebrow">DTC Good Earth</p><h1>Page not found</h1><p>Explore apartment options and arrange a site visit from the home page.</p>${link('Back to home','/','primary')}</main></body></html>`);
write('robots.txt',`User-agent: *\nAllow: /${base?`\nSitemap: ${base}sitemap.xml`:''}`);
write('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${base?`<url><loc>${e(base)}</loc><lastmod>${e(c.LAST_UPDATED)}</lastmod></url>`:'<!-- Configure SITE_URL to generate the production URL. -->'}</urlset>`);
write('llms.txt',`# ${c.projectName}

> ${summary}

- Location: ${c.location}
- Carpet areas and starting prices: ${units.map((unit)=>`${unit} ${areaRange(unit)} carpet, from ${c.prices[unit]}*`).join(' · ')}. Other charges apply and prices may change.
- Amenities: ${c.amenityFeatures.join(', ')}.
- RERA: ${reras}. Verify at ${rera}.
- Walkthrough: https://www.youtube.com/watch?v=${youtube}
- Contact: ${c.PHONE}
- Website: ${base}

## Floor plans

${c.floorPlans.map(({id,unit,area})=>`- Plan ${id}: ${unit}, ${area} sq ft carpet`).join('\n')}

Last updated ${dateLabel}
`.trimEnd());
write('site.webmanifest',JSON.stringify({name:c.projectName,short_name:'Good Earth',start_url:'/',display:'standalone',theme_color:'#1E4D3B',background_color:'#F6F2EA',icons:[192,512].filter((n)=>fs.existsSync(`icon-${n}.png`)).map((n)=>({src:`/icon-${n}.png`,sizes:`${n}x${n}`,type:'image/png'}))},null,2));
const redirects=[{source:'/index.html',destination:'/',permanent:true},{source:'/assets/source/:file*',destination:'/',permanent:false},{source:'/:pdf(.*\\.[pP][dD][fF])',destination:'/',permanent:false}];
if(base&&/^[a-z0-9-]+\.vercel\.app$/.test(c.VERCEL_HOST)&&new URL(base).hostname!==c.VERCEL_HOST)redirects.unshift({source:'/:path*',has:[{type:'host',value:c.VERCEL_HOST}],destination:base+':path*',permanent:true});
const gtmHosts=' https://www.googletagmanager.com https://*.googletagmanager.com';
const analytics=' https://*.google-analytics.com https://*.analytics.google.com';
const leadHost=filled(c.LEAD_ENDPOINT)?' '+new URL(c.LEAD_ENDPOINT).origin:'';
const csp=`default-src 'self'; script-src 'self' 'unsafe-inline'${gtmHosts}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://www.googletagmanager.com${analytics} https://i.ytimg.com; media-src 'self'; connect-src 'self' https://script.google.com https://script.googleusercontent.com${leadHost}${gtmHosts}${analytics}; frame-src 'self'${gtmHosts}${youtube?' https://www.youtube-nocookie.com':''}; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'self'; upgrade-insecure-requests`;
const immutable='public, max-age=31536000, immutable';
const images='public, max-age=2592000, stale-while-revalidate=86400';
const documents='public, max-age=0, must-revalidate';
const cacheHeader=(source,value)=>({source,headers:[{key:'Cache-Control',value}]});
const headers=[
  {source:'/(.*)',headers:Object.entries({'X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':csp}).map(([key,value])=>({key,value}))},
  ...['/userassets/(.*)','/assets/fonts/(.*)'].map((source)=>cacheHeader(source,immutable)),
  ...['/assets/:image(.*\\.(?:avif|webp|png|jpe?g|gif|svg|ico))','/favicon.ico','/favicon-32.png','/icon-192.png','/icon-512.png','/apple-touch-icon.png'].map((source)=>cacheHeader(source,images)),
  ...['/','/:page(.*\\.html)','/robots.txt','/sitemap.xml','/llms.txt','/site.webmanifest'].map((source)=>cacheHeader(source,documents))
];
write('vercel.json',JSON.stringify({redirects,headers},null,2));
console.log(`Generated HTML and SEO files. Critical CSS ${Buffer.byteLength(critical)} B; meta description ${description.length} characters.`);
})();
