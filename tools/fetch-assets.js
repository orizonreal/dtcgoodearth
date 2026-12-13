'use strict';
(function(){
const fs=require('node:fs/promises'), path=require('node:path');
const base='https://www.dtcgoodearth.com/wp-content/uploads/';
const root=path.join(__dirname,'../assets/source');
const jobs={
  'logo-white':['2025/02/DTC_Good-Earth-White-LOGO.png'],
  'logo-color':['2025/02/Use-this-logo.png'],
  favicon:['2025/07/cropped-Favicon-Good-Earth.png'],
  hero:['2025/07/lead.png'],
  map:['2025/07/Map.png'],
  'safety-quake':['2025/05/Rectangle-22.png'],
  'safety-camera':['2025/05/Rectangle-23.png'],
  'safety-guard':['2025/05/Rectangle-27.png'],
  'safety-fire':['2025/06/Fire-safety-1.png']
};
for(let i=1;i<=4;i++)jobs[`highlight-${i}`]=[`2025/05/${i}.png`];
for(const id of ['A','B','C','D','E','F-2bhk','G'])jobs[`plan-${id[0].toLowerCase()}`]=[`2025/07/${id}-scaled.jpg`,`2025/07/${id}.jpg`,`2025/07/${id}-1.jpg`];
jobs['plan-f3']=['2025/07/f3.jpg'];
for(let i=1;i<=6;i++)jobs[`gallery-0${i}`]=[`2025/07/0${i}.jpg`];
async function get(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error(`${response.status} ${url}`);
  return response;
}
async function download(relative){
  const dest=path.join(root,relative);
  try{if((await fs.stat(dest)).size>0)return relative;}catch(error){if(error.code!=='ENOENT')throw error;}
  try{
    const response=await get(new URL(relative,base));
    if(!/^(image|video)\//.test(response.headers.get('content-type')||''))throw Error('Unexpected content type');
    const bytes=Buffer.from(await response.arrayBuffer());
    await fs.mkdir(path.dirname(dest),{recursive:true});
    await fs.writeFile(dest,bytes);
    return relative;
  }catch(error){console.warn(`${relative}: ${error.cause?.code||error.message}`);return null;}
}
async function main(){
  await fs.mkdir(root,{recursive:true});
  const names=[...new Set(Object.values(jobs).flat())];
  const completed=new Set();
  for(let i=0;i<names.length;i+=6){
    const batch=await Promise.all(names.slice(i,i+6).map(download));
    batch.filter(Boolean).forEach((name)=>completed.add(name));
  }
  let previous={};
  try{previous=JSON.parse(await fs.readFile(path.join(root,'index.json'),'utf8'));}
  catch(error){if(error.code!=='ENOENT')throw error;}
  const index=Object.fromEntries(Object.entries(jobs).map(([id,files])=>[
    id,[...new Set([...files.filter((file)=>completed.has(file)),...(previous[id]||[])])]
  ]));
  await fs.writeFile(path.join(root,'index.json'),JSON.stringify(index,null,2));
  const extras=[];
  for(let page=1;;page++){
    try{
      const response=await get(`https://www.dtcgoodearth.com/wp-json/wp/v2/media?per_page=100&page=${page}&_fields=source_url,mime_type,media_details,title,alt_text`);
      const list=await response.json();
      if(!Array.isArray(list))throw Error('Expected an array from WordPress');
      const candidates=list.filter((x)=>x.mime_type?.startsWith('video/') || (x.media_details?.width>=1400&&x.media_details?.height>=650));
      for(const candidate of candidates){
        const source=candidate.source_url;
        if(typeof source!=='string'||!source.startsWith(base))continue;
        const relative=source.slice(base.length);
        if(!/^\d{4}\/\d{2}\/[\w.%()-]+\.[\w]+$/.test(relative))continue;
        const original=relative.replace(/(?:-scaled|-\d+x\d+)(?=\.[^.]+$)/,'');
        const versions=[...new Set([relative,original])];
        const downloads=[];
        for(const file of versions)if(await download(file))downloads.push(file);
        if(downloads.length)extras.push({files:downloads,title:candidate.title?.rendered||'',width:candidate.media_details?.width,height:candidate.media_details?.height,type:candidate.mime_type});
      }
      if(page>=Number(response.headers.get('x-wp-totalpages')||page))break;
    }catch(error){console.warn(`WordPress media list: ${error.cause?.code||error.message}`);break;}
  }
  await fs.writeFile(path.join(root,'extras.json'),JSON.stringify(extras,null,2));
  console.log(`${completed.size} named downloads. ${extras.length} additional media entries in assets/source/extras.json.`);
  if(Object.entries(index).some(([id,files])=>id!=='gallery-05'&&!id.startsWith('safety-')&&!files.length))process.exitCode=1;
}
main().catch((error)=>{console.error(error);process.exitCode=1;});
})();
