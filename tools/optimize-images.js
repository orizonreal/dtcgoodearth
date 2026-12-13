'use strict';
(function(){
const fs=require('node:fs/promises'), path=require('node:path'), vm=require('node:vm');
const sharp=require('sharp'), {spawnSync}=require('node:child_process');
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
  async function encode(key,file,widths,{plan=false,logo=false,quality=78,avif=false,square=false,avifQuality=43}={}){
    if(!file)return;
    const logoBytes=logo?await src(file).trim({threshold:12}).toBuffer():null;
    const input=()=>logoBytes?sharp(logoBytes):src(file).rotate();
    const info=await input().metadata();
    const max=square?Math.min(info.width,info.height):info.width;
    const rows=[];
    const stem='dtc-good-earth-'+(filenames[key]||key);
    for(const width of [...new Set(widths.map((value)=>Math.min(value,max)))].sort((a,b)=>a-b)){
      const output=`${target}/${stem}-${width}.webp`;
      let pipe=input();
      if(plan)pipe=pipe.flatten({background:'#fff'});
      const resize=square?{width,height:width,fit:"cover",position:"centre",withoutEnlargement:true}:{width,withoutEnlargement:true};
      const result=await pipe.resize(resize).webp({quality:plan?93:quality,nearLossless:plan,effort:5}).toFile(output);
      const row={src:output,width:result.width,height:result.height};
      if(avif){
        row.avif=output.replace(/\.webp$/,'.avif');
        await input().resize(resize).avif({quality:avifQuality,effort:6}).toFile(row.avif);
        if(width===828&&result.size>90000)throw Error('828w hero WebP exceeds 90 KB.');
      }
      rows.push(row);
    }
    if(logo){
      const png=`${target}/${stem}.png`;
      await input().resize({width:320,withoutEnlargement:true}).png().toFile(png);
      rows[0].fallback=png;
    }
    manifest[key]=rows;
  }
  const assets=Object.fromEntries(await Promise.all(Object.entries(index).map(async([key,files])=>[key,(await largest(files))?.file])));
  if(media.heroFile&&(await largest([media.heroFile])))assets.hero=media.heroFile;
  if(media.logoFile&&(await largest([media.logoFile])))assets['logo-color']=media.logoFile;
  if(assets.hero&&(await metadata(assets.hero)).width<1600)console.warn('Hero source is below 1600 px; output will retain its native width.');
  for(const [key,file] of Object.entries(assets)){
    if(!file || /^highlight-|^safety-|^favicon$/.test(key))continue;
    if(key==='hero')await encode(key,file,[1280,1600,1920],{quality:76,avif:true});
    else if(key.startsWith('plan-'))await encode(key,file,[900,1600],{plan:true});
    else if(key==='map')await encode(key,file,[600,900,1600]);
    else if(key.startsWith('logo-'))await encode(key,file,[160,320,480],{logo:true});
    else await encode(key,file,[400,600,900,1440]);
  }
  await encode('hero-mobile',assets.hero,[828,1080],{quality:70,avif:true,square:true,avifQuality:36});
  if(media.siteVisitFile&&(await largest([media.siteVisitFile])))await encode('site-visit',media.siteVisitFile,[600,900,1200],{quality:74,avif:true});
  for(const {key,file} of media.highlights){
    const candidate=assets[file]||file;
    if(candidate&&(await largest([candidate])))await encode(`highlight-${key}`,candidate,[400,600,900,1440]);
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
  if(assets.hero&&media.heroHasBakedText){
    await src(assets.hero).resize(1200,630,{fit:'contain',background:'#172821'}).jpeg({quality:84}).toFile(config.socialImage);
  }else if(assets.hero){
    const hero=await src(assets.hero).resize(1200,630,{fit:'cover',position:sharp.strategy.attention}).toBuffer();
    const shade=Buffer.from('<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="s" x2="0" y2="1"><stop offset=".25" stop-color="#0b1f17" stop-opacity=".32"/><stop offset="1" stop-color="#0b1f17" stop-opacity=".93"/></linearGradient></defs><rect width="1200" height="630" fill="url(#s)"/></svg>');
    const text=await sharp({text:{text:`<span foreground="#ffffff">2 &amp; 3 BHK from ${config.prices[config.startingConfiguration]}* | Madhyamgram</span>`,font:'Montserrat Semi-Bold 33',fontfile:'assets/fonts/montserrat-latin-var.woff2',rgba:true,width:1060}}).png().toBuffer();
    const overlays=[{input:shade},{input:text,left:56,top:520}];
    if(assets['logo-white'])overlays.push({input:await src(assets['logo-white']).resize({width:270,withoutEnlargement:true}).png().toBuffer(),left:56,top:55});
    await sharp(hero).composite(overlays).jpeg({quality:82}).toFile(config.socialImage);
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
