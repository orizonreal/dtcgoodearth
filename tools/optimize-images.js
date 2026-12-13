'use strict';
(function(){
const fs=require('node:fs/promises'), path=require('node:path'), vm=require('node:vm');
const sharp=require('sharp'), {spawnSync}=require('node:child_process');
process.chdir(path.join(__dirname,'..'));
const source='assets/source', target='assets/optimized';
async function metadata(file){return sharp(path.join(source,file)).metadata();}
async function largest(files){
  const rows=await Promise.all(files.map(async(file)=>({file,...await metadata(file)})));
  return rows.sort((a,b)=>b.width*b.height-a.width*a.height)[0];
}
async function main(){
  const index=JSON.parse(await fs.readFile(`${source}/index.json`,'utf8'));
  const media=JSON.parse(await fs.readFile('tools/media.json','utf8'));
  const context={window:{}};
  vm.runInNewContext(await fs.readFile('userassets/js/site-config.js','utf8'),context);
  const config=context.window.SITE_CONFIG;
  await fs.mkdir(target,{recursive:true});
  await fs.mkdir('assets/images',{recursive:true});
  const manifest={};
  const src=(file)=>sharp(path.join(source,file));
  async function encode(key,file,widths,{heightRatio=0,plan=false,logo=false}={}){
    if(!file)return;
    const info=await metadata(file);
    const max=heightRatio?Math.floor(Math.min(info.width,info.height/heightRatio)):info.width;
    const rows=[];
    for(const width of [...new Set(widths.map((value)=>Math.min(value,max)))].sort((a,b)=>a-b)){
      const output=`${target}/${key}-${width}.webp`;
      let pipe=src(file).rotate();
      if(plan)pipe=pipe.flatten({background:'#fff'});
      const resize=heightRatio?{width,height:Math.round(width*heightRatio),fit:'cover',position:sharp.strategy.attention,withoutEnlargement:true}:{width,withoutEnlargement:true};
      const result=await pipe.resize(resize).webp({quality:plan?95:78,nearLossless:plan,effort:5}).toFile(output);
      rows.push({src:output,width:result.width,height:result.height});
    }
    if(logo){
      const png=`${target}/${key}.png`;
      await src(file).resize({width:320,withoutEnlargement:true}).png().toFile(png);
      rows[0].fallback=png;
    }
    manifest[key]=rows;
  }
  const assets=Object.fromEntries(await Promise.all(Object.entries(index).map(async([key,files])=>[key,(await largest(files))?.file])));
  if(media.heroFile)assets.hero=media.heroFile;
  for(const [key,file] of Object.entries(assets)){
    if(!file || /^highlight-|^safety-|^favicon$/.test(key))continue;
    if(key.startsWith('plan-'))await encode(key,file,[900,1600],{plan:true});
    else if(key==='map')await encode(key,file,[600,900,1600]);
    else if(key.startsWith('logo-'))await encode(key,file,[160,320,480],{logo:true});
    else await encode(key,file,[400,600,900,1440]);
  }
  await encode('hero-mobile',assets.hero,[750,1080],{heightRatio:1.25});
  for(const {key,file} of media.highlights){
    if(file)await encode(`highlight-${key}`,assets[file]||file,[400,600,900,1440]);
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
  if(assets.hero){
    const hero=await src(assets.hero).resize(1200,630,{fit:'cover',position:sharp.strategy.attention}).toBuffer();
    const shade=Buffer.from('<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="s" x2="0" y2="1"><stop offset=".25" stop-color="#0b1f17" stop-opacity=".32"/><stop offset="1" stop-color="#0b1f17" stop-opacity=".93"/></linearGradient></defs><rect width="1200" height="630" fill="url(#s)"/></svg>');
    const text=await sharp({text:{text:`<span foreground="#ffffff">2 &amp; 3 BHK from ${config.prices[config.startingConfiguration]}* | Madhyamgram</span>`,font:'Montserrat Semi-Bold 33',fontfile:'assets/fonts/montserrat-latin-var.woff2',rgba:true,width:1060}}).png().toBuffer();
    const overlays=[{input:shade},{input:text,left:56,top:520}];
    if(assets['logo-white'])overlays.push({input:await src(assets['logo-white']).resize({width:270,withoutEnlargement:true}).png().toBuffer(),left:56,top:55});
    await sharp(hero).composite(overlays).jpeg({quality:82}).toFile(config.socialImage);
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
  console.log(`${Object.keys(manifest).length} optimized image sets. Run npm run build next.`);
}
main().catch((error)=>{console.error(error);process.exitCode=1;});
})();
