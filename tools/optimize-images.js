'use strict';
(function(){
const fs=require('node:fs/promises'), path=require('node:path'), vm=require('node:vm');
const sharp=require('sharp'), {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
process.chdir(path.join(__dirname,'..'));
const source='assets/source', target='assets/optimized';
async function metadata(file){return sharp(path.join(source,file)).metadata();}
async function largest(files){
  const rows=await Promise.all(files.map(async(file)=>{
    try{await fs.access(path.join(source,file));}
    catch(error){if(error.code==='ENOENT')return null;throw error;}
    return {file,...await metadata(file)};
  }));
  return rows.filter(Boolean).sort((a,b)=>b.width*b.height-a.width*a.height)[0];
}
async function main(){
  const index=JSON.parse(await fs.readFile(`${source}/index.json`,'utf8'));
  const media=JSON.parse(await fs.readFile('tools/media.json','utf8'));
  const context={window:{}};
  vm.runInNewContext(await fs.readFile('userassets/js/site-config.js','utf8'),context);
  const config=context.window.SITE_CONFIG;
  await fs.mkdir(target,{recursive:true});
  await fs.mkdir('assets/images',{recursive:true});
  const filenames={
    hero:'garden-towers-hero','hero-mobile':'garden-towers-hero-mobile','site-visit':'site-visit-evening-tower-render',
    'logo-white':'white-project-logo','logo-color':'dark-project-logo',map:'madhyamgram-location-map',
    'highlight-pond':'natural-pond-floating-deck','highlight-pool':'cascading-pool',
    'highlight-homes':'apartment-towers','highlight-garden':'stepped-garden-reflexology-path',
    'gallery-01':'pool-and-apartment-towers','gallery-02':'bedroom-interior','gallery-03':'waterfront-landscaping',
    'gallery-04':'stepped-garden-landscaped-path','gallery-06':'childrens-play-area'
  };
  for(const {id,unit} of config.floorPlans){
    filenames['plan-'+id.toLowerCase()]='floor-plan-'+id.toLowerCase()+'-'+unit.toLowerCase().replace(/\s+/g,'');
  }
  const manifest={};
  const src=(file)=>sharp(path.join(source,file));
  async function writeVariant(stem,width,format,image,quality,limit){
    for(let q=quality;q>=20;q-=5){
      const {data,info}=await image()[format]({quality:q,effort:6}).toBuffer({resolveWithObject:true});
      if(data.length>limit)continue;
      const hash=createHash('sha256').update(data).digest('hex').slice(0,8);
      const file=`${target}/${stem}-${hash}-${width}.${format}`;
      await fs.writeFile(file,data);
      return {file,width:info.width,height:info.height,bytes:data.length};
    }
    throw new Error(`${stem}, ${width}px ${format} exceeds ${limit} bytes`);
  }
  async function encode(key,file,widths,{plan=false,logo=false,square=false,avifQuality=50,inputPath}={}){
    if(!file&&!inputPath)return;
    const original=()=>inputPath?sharp(inputPath):src(file);
    const trimmed=logo?await original().trim({threshold:12}).toBuffer():null;
    const input=()=>trimmed?sharp(trimmed):original().rotate();
    const info=await input().metadata();
    const max=square?Math.min(info.width,info.height):info.width;
    if(logo&&key!=='credit'){
      const headerWidth=Math.round(42*info.width/info.height);
      widths=[headerWidth,headerWidth*2,150,300];
    }
    const rows=[];
    const stem='dtc-good-earth-'+(filenames[key]||key);
    for(const width of [...new Set(widths.map((value)=>Math.min(value,max)))].sort((a,b)=>a-b)){
      const limit=key==='hero'&&width>=1600?180000:plan&&width===1600?200000:100000;
      const resize=square?{width,height:width,fit:'cover',position:'centre',withoutEnlargement:true}:{width,withoutEnlargement:true};
      const image=()=>{const pipe=input().resize(resize);return plan?pipe.flatten({background:'#fff'}):pipe;};
      const webp=await writeVariant(stem,width,'webp',image,plan?92:72,limit);
      const avif=await writeVariant(stem,width,'avif',image,plan?60:avifQuality,limit);
      rows.push({src:webp.file,avif:avif.file,width:webp.width,height:webp.height,...(plan&&width>480?{lightbox:true}:{})});
    }
    manifest[key]=rows;
  }
  const assets=Object.fromEntries(await Promise.all(Object.entries(index).map(async([key,files])=>[key,(await largest(files))?.file])));
  if(media.heroFile&&(await largest([media.heroFile])))assets.hero=media.heroFile;
  if(media.logoFile&&(await largest([media.logoFile])))assets['logo-color']=media.logoFile;
  if(assets.hero&&(await metadata(assets.hero)).width<1600)console.warn('Hero source is below 1600 px; output will retain its native width.');
  for(const [key,file] of Object.entries(assets)){
    if(!file || /^highlight-|^safety-|^favicon$/.test(key))continue;
    if(key==='hero')await encode(key,file,[768,1024,1280,1600,1920]);
    else if(key.startsWith('plan-'))await encode(key,file,[96,120,160,240,320,480,1600],{plan:true});
    else if(key==='map')await encode(key,file,[320,480,600,768,992]);
    else if(key.startsWith('logo-'))await encode(key,file,[160,320,480],{logo:true});
    else await encode(key,file,[160,240,320,480,600,768,900,1200]);
  }
  await encode('hero-mobile',assets.hero,[360,480,600,828,1080],{square:true,avifQuality:42});
  if(media.siteVisitFile&&(await largest([media.siteVisitFile])))await encode('site-visit',media.siteVisitFile,[480,600,768,900,1200]);
  for(const {key,file} of media.highlights){
    const candidate=assets[file]||file;
    if(candidate&&(await largest([candidate])))await encode(`highlight-${key}`,candidate,[240,320,480,600,768,900,1200]);
    else console.warn(`Confirm highlight mapping for ${key} in tools/media.json`);
  }
  if(assets.favicon){
    const files=[[32,'favicon-32.png'],[180,'apple-touch-icon.png'],[192,'icon-192.png'],[512,'icon-512.png']];
    for(const [n,file] of files)await src(assets.favicon).resize(n,n,{fit:'contain',background:'#00000000'}).png().toFile(file);
    const png=await fs.readFile('favicon-32.png');
    const header=Buffer.alloc(22);
    header.writeUInt16LE(1,2);header.writeUInt16LE(1,4);header[6]=32;header[7]=32;
    header.writeUInt16LE(1,10);header.writeUInt16LE(32,12);
    header.writeUInt32LE(png.length,14);header.writeUInt32LE(22,18);
    await fs.writeFile('favicon.ico',Buffer.concat([header,png]));
  }
  const creditPath='assets/brand/dishan-web-wings-logo-192.webp';
  try{
    await fs.access(creditPath);
    await encode('credit',null,[40,80],{inputPath:creditPath});
  }catch(error){if(error.code!=='ENOENT')throw error;}
  if(assets.hero){
    const social=()=>src(assets.hero).resize(1200,630,{fit:'contain',background:'#172821'});
    for(let quality=82;quality>=32;quality-=5){
      const data=await social().jpeg({quality,mozjpeg:true}).toBuffer();
      if(data.length>100000)continue;
      const hash=createHash('sha256').update(data).digest('hex').slice(0,8);
      const file=`assets/images/dtc-good-earth-madhyamgram-social-${hash}-1200x630.jpg`;
      await fs.writeFile(file,data);
      manifest.social=[{src:file,width:1200,height:630}];
      break;
    }
    if(!manifest.social)throw new Error('Social image exceeds 100 KB.');
  }
  if(process.argv.includes('--all')){
    const extraData=await fs.readFile(path.join(source,'extras.json'),'utf8').catch((error)=>{if(error.code==='ENOENT')return '[]';throw error;});
    const extras=JSON.parse(extraData);
    const references=path.join(source,'optimized-reference');
    await fs.mkdir(references,{recursive:true});
    const unused=new Set([...Object.entries(assets).filter(([key])=>/^(safety-|highlight-)/.test(key)).map(([,file])=>file),...await Promise.all(extras.map(async ({files})=>(await largest(files))?.file))]);
    for(const file of unused){
      if(!file||file.endsWith('/Master.svg'))continue;
      await src(file).resize({width:1200,withoutEnlargement:true}).webp({quality:76}).toFile(path.join(references,path.basename(file,path.extname(file))+'.webp'));
    }
  }
  await fs.writeFile(`${target}/manifest.json`,JSON.stringify(manifest,null,2));
  if(media.videoFile){
    const input=path.join(source,media.videoFile), out='assets/video/walkthrough';
    await fs.mkdir('assets/video',{recursive:true});
    const ffmpeg=(args)=>{const result=spawnSync('ffmpeg',['-nostdin','-y','-i',input,...args],{stdio:'inherit'});if(result.status!==0)throw Error('ffmpeg did not finish');};
    const scale="scale=-2:min(720\\,ih)";
    ffmpeg(['-vf',scale,'-c:v','libx264','-crf','28','-preset','veryfast','-c:a','aac','-movflags','+faststart',`${out}.mp4`]);
    ffmpeg(['-vf',scale,'-c:v','libvpx-vp9','-crf','34','-b:v','0','-c:a','libopus',`${out}.webm`]);
    ffmpeg(['-vf',scale,'-frames:v','1',`${out}.webp`]);
  }
  console.log(`${Object.keys(manifest).length} optimized image sets. Run npm run seo next.`);
}
main().catch((error)=>{console.error(error);process.exitCode=1;});
})();
