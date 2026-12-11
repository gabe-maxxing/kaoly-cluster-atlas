import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {analyse} from '../web/engine.mjs';
import {makeScene,svgDocument,duration} from '../web/scene.mjs';
import {checkedShortFit, makeShortPoster, PHONE, FPS as SHORT_FPS} from '../web/scene-short.mjs';

const start = performance.now();
const cache = 'work/render-cache';
const shortPoster = process.argv.includes('--short');
const fps = shortPoster ? SHORT_FPS : 12;
process.env.XDG_CACHE_HOME = path.resolve('work/platform-cache');
fs.mkdirSync(process.env.XDG_CACHE_HOME,{recursive:true});
const run = (binary,args,options={}) =>
  execFileSync(binary,args,{encoding:'utf8',maxBuffer:32*1024*1024,...options});
function hash(...fields) {
  const digest = createHash('sha256');
  for (const field of fields) digest.update(String(Buffer.byteLength(field))+':').update(field);
  return digest.digest('hex');
}
function atomicWrite(file,content) {
  if (fs.existsSync(file)) return;
  const temp = file+'.'+process.pid+'.part';
  fs.writeFileSync(temp,content);
  fs.renameSync(temp,file);
}
for (const dir of [cache,'dist']) fs.mkdirSync(dir,{recursive:true});
const read = name => fs.readFileSync('web/data/'+name);
const json = name => JSON.parse(read(name));
const model = await analyse(fs.readFileSync('web/atlas.wasm'),read('signals.bin'));
const centers = (shortPoster ? checkedShortFit(model) : model.fits[2]).centers;
const images = {};
for (const id of shortPoster ? centers : new Set([2,...centers])) {
  const name='crop-'+id+'.jpg';
  images[name]='data:image/jpeg;base64,'+read(name).toString('base64');
}
if (shortPoster) images.mark='data:image/svg+xml;base64,'+read('beeldmerk-oranje.svg').toString('base64');
const {backgrounds,foreground} = shortPoster
  ? {backgrounds:[makeShortPoster(centers,images)],foreground:()=>({chapter:0,scene:''})}
  : makeScene(model,json('projection.json'),json('labels.json'),images);
// Each native input affecting raster output participates in the cache key.
const cSource = fs.readFileSync('tools/raster.c');
const flags = run('pkg-config',['--cflags','--libs','librsvg-2.0','cairo']).trim().split(/\s+/);
const deps = run('pkg-config',['--modversion','librsvg-2.0','cairo','pango','harfbuzz','fontconfig','libpng','pixman-1','freetype2','gdk-pixbuf-2.0']);
const fontPaths = ['Helvetica Neue','Arial','Georgia','Menlo','sans-serif','serif','monospace']
  .map(f=>run('fc-match',['-f','%{file}',f]).trim());
const fonts = [...new Set(fontPaths)].map(p=>fs.readFileSync(p));
const rasterKey = hash(cSource,deps,...fonts,os.platform(),os.arch(),os.release(),process.env.LANG||'',...flags,run('cc',['--version']));
const binary = cache+'/raster-'+rasterKey;
if (!fs.existsSync(binary)) {
  const temp=binary+'.'+process.pid;
  run('cc',['-O2','tools/raster.c','-o',temp,...flags]);
  fs.renameSync(temp,binary);
}
const bg = backgrounds.map(markup=>{
  const svg=svgDocument(markup),id=hash(svg);
  const file=cache+'/base-'+id+'.svg';
  atomicWrite(file,svg);
  return {file,id};
});
const previewOnly=process.argv.includes('--preview');
const slots=shortPoster ? [0] : previewOnly ? [Math.round(17*fps)] : Array.from({length:duration*fps},(_,i)=>i);
const jobs=new Map(),sequence=[];
let diskHits=0,repeatHits=0;
for (const tick of slots) {
  const {chapter,scene}=foreground(tick/fps);
  const overlay=svgDocument(scene);
  const id=hash(rasterKey,bg[chapter].id,overlay);
  const file=cache+'/frame-'+id+'.png';
  sequence.push({file,id});
  if (fs.existsSync(file)) { diskHits++; continue; }
  if (jobs.has(id)) { repeatHits++; continue; }
  const moving=cache+'/fg-'+id+'.svg';
  atomicWrite(moving,overlay);
  const temp=file+'.'+process.pid+'.part';
  jobs.set(id,{line:[chapter,bg[chapter].file,moving,temp].join('\t'),temp,file});
}
if (jobs.size) {
  run(binary,[],{input:[...jobs.values()].map(job=>job.line).join('\n')+'\n'});
  for (const {temp,file} of jobs.values()) fs.renameSync(temp,file);
}
if (shortPoster) {
  const source=sequence[0].file;
  const downscale=`scale=${PHONE}:${PHONE}:flags=lanczos`;
  const small=cache+'/phone-'+hash(sequence[0].id,downscale,run('ffmpeg',['-version']))+'.png';
  if (!fs.existsSync(small)) {
    const temp=small+'.'+process.pid+'.png';
    run('ffmpeg',['-v','error','-y','-i',source,'-vf',downscale,'-frames:v','1',temp]);
    fs.renameSync(temp,small);
  }
  fs.copyFileSync(source,'dist/short-00s.png');
  fs.copyFileSync(small,'dist/short-00s-400.png');
  console.log('Poster rendered for medoids '+centers.join(', '));
  process.exit(0);
}
fs.copyFileSync(sequence[previewOnly?0:17*fps].file,'dist/Atlas-preview.png');
if (previewOnly) {
  console.log('Poster ready in dist/Atlas-preview.png');
  process.exit(0);
}
const settings=['fps='+fps,'scale=800:800:flags=lanczos','palettegen=max_colors=224:stats_mode=full','paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle'];
const exportKey=hash(run('ffmpeg',['-version']),...settings,...sequence.map(f=>f.id),'gif-loop0-fps12-centiseconds-v1');
const encoded=cache+'/export-'+exportKey+'.gif';
const gifHit=fs.existsSync(encoded);
if (!gifHit) {
  // Give the concat demuxer an exact 1/fps clock for every still image.
  const concat=cache+'/list-'+exportKey+'.txt';
  atomicWrite(concat,sequence.map(({file})=>"file '"+path.basename(file)+"'\noption framerate "+fps+'\nduration '+(1/fps).toFixed(12)).join('\n')+'\n');
  const filter='[0:v]'+settings.slice(0,2).join(',')+',split[a][b];[a]'+settings[2]+'[p];[b][p]'+settings[3];
  const temp=encoded+'.'+process.pid+'.part';
  run('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',concat,'-filter_complex',filter,'-loop','0','-f','gif',temp]);
  fs.renameSync(temp,encoded);
}
fs.copyFileSync(encoded,'dist/Kaoly-Cluster-Atlas.gif');
console.log(JSON.stringify({timelineSlots:slots.length,distinctFrameKeys:new Set(sequence.map(f=>f.id)).size,
  rasterMisses:jobs.size,existingFrameHits:diskHits,sameBatchReuses:repeatHits,gifCacheHit:gifHit,
  durationSeconds:duration,elapsedSeconds:Number(((performance.now()-start)/1000).toFixed(2)),gifBytes:fs.statSync(encoded).size}));
