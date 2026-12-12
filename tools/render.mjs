import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {analyse} from '../web/engine.mjs';
import {makeScene,svgDocument,duration} from '../web/scene.mjs';
import {checkedShortFit, makeShortScene, PHONE, FPS as SHORT_FPS, DURATION as SHORT_DURATION} from '../web/scene-short.mjs';

const start = performance.now();
const cache = 'work/render-cache';
const shortVersion = process.argv.includes('--short');
const renderDuration = shortVersion ? SHORT_DURATION : duration;
const fps = shortVersion ? SHORT_FPS : 12;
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
const packet = read('signals.bin');
const model = await analyse(fs.readFileSync('web/atlas.wasm'),packet);
const projection = json('projection.json');
if (shortVersion) {
  const analysisPath = 'tools/short-vectors.R';
  const key = hash(packet,fs.readFileSync(analysisPath),run('Rscript',['--version']),os.platform(),os.arch());
  const result = cache+'/vectors-'+key+'.json';
  if (!fs.existsSync(result)) atomicWrite(result,run('Rscript',['--vanilla',analysisPath]));
  const r = JSON.parse(fs.readFileSync(result));
  assert.equal(r.n,model.n);
  assert.deepEqual(r.unique,model.unique);
  assert.deepEqual(r.unique,projection.unique);
  const fit = model.fits[2];
  for (const field of ['centers','labels','counts']) assert.deepEqual(r[field],fit[field]);
  assert.ok(Math.abs(r.objective-fit.cost)<1e-8);
  assert.equal(r.triples,8436);
  assert.equal(r.D.length,model.n);
  r.D.forEach((row,i)=>{
    assert.equal(row.length,model.n);
    row.forEach((d,j)=>assert.ok(Math.abs(d-model.D[i][j])<1e-10));
  });
  assert.equal(r.xyz.length,projection.xyz.length);
  r.xyz.forEach((point,i)=>{
    assert.equal(point.length,3);
    point.forEach((v,j)=>assert.ok(Math.abs(v-projection.xyz[i][j])<1e-8));
  });
  // The short scene consumes the independently recovered vectors and embedding.
  model.D=r.D;
  model.unique=r.unique;
  model.fits[2]={centers:r.centers,labels:r.labels,counts:r.counts,cost:r.objective};
  projection.xyz=r.xyz;
  assert.ok(r.contours.length > 0);
  projection.contours=r.contours;
}
const centers = (shortVersion ? checkedShortFit(model) : model.fits[2]).centers;
const images = {};
for (const id of shortVersion ? centers : new Set([2,...centers])) {
  const name='crop-'+id+'.jpg';
  images[name]='data:image/jpeg;base64,'+read(name).toString('base64');
}
if (shortVersion) {
  images.mark='data:image/svg+xml;base64,'+read('beeldmerk-oranje.svg').toString('base64');
  images.portrait='data:image/jpeg;base64,'+read('portrait.jpg').toString('base64');
}
const {backgrounds,foreground} = shortVersion
  ? makeShortScene(model,projection,images)
  : makeScene(model,projection,json('labels.json'),images);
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
const slots=previewOnly ? [shortVersion ? 0 : Math.round(17*fps)] : Array.from({length:Math.round(renderDuration*fps)},(_,i)=>i);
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
if (shortVersion) {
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
} else {
  fs.copyFileSync(sequence[previewOnly?0:17*fps].file,'dist/Atlas-preview.png');
}
if (previewOnly) {
  console.log('Poster ready.');
  process.exit(0);
}
const settings=['fps='+fps,'scale=800:800:flags=lanczos','palettegen=max_colors=224:stats_mode=full','paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle'];
// GIF delays use centiseconds. Carry the fractional frame into the final hold.
const lastDelay = Math.round(renderDuration*100) - Math.round((slots.length-1)*100/fps);
const exportKey=hash(run('ffmpeg',['-version']),...settings,...sequence.map(f=>f.id),'gif-loop0-final-delay-'+lastDelay);
const encoded=cache+'/export-'+exportKey+'.gif';
const gifHit=fs.existsSync(encoded);
if (!gifHit) {
  // Give the concat demuxer an exact 1/fps clock for every still image.
  const concat=cache+'/list-'+exportKey+'.txt';
  atomicWrite(concat,sequence.map(({file})=>"file '"+path.basename(file)+"'\noption framerate "+fps+'\nduration '+(1/fps).toFixed(12)).join('\n')+'\n');
  const filter='[0:v]'+settings.slice(0,2).join(',')+',split[a][b];[a]'+settings[2]+'[p];[b][p]'+settings[3];
  const temp=encoded+'.'+process.pid+'.part';
  run('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',concat,'-filter_complex',filter,'-loop','0','-final_delay',String(lastDelay),'-f','gif',temp]);
  fs.renameSync(temp,encoded);
}
const output=shortVersion ? 'dist/Kaoly-GTM-shoulder-space.gif' : 'dist/Kaoly-Cluster-Atlas.gif';
fs.copyFileSync(encoded,output);
if (shortVersion) run(process.execPath,['tools/review-short.mjs',output],{stdio:'inherit'});
console.log(JSON.stringify({timelineSlots:slots.length,distinctFrameKeys:new Set(sequence.map(f=>f.id)).size,
  rasterMisses:jobs.size,existingFrameHits:diskHits,sameBatchReuses:repeatHits,gifCacheHit:gifHit,
  durationSeconds:renderDuration,elapsedSeconds:Number(((performance.now()-start)/1000).toFixed(2)),gifBytes:fs.statSync(encoded).size}));
