import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync as exec} from 'node:child_process';
import {CANVAS, FPS, DURATION, T_CLOSEUPS, T_DOTS_IN, T_SLIDE, T_PICK, MARK_X, MARK_Y, MARK_SIZE, PALETTE, CROP_Y, CROP, GAP} from '../web/scene-short.mjs';

const file = process.argv[2];
const probe = JSON.parse(exec('ffprobe',['-v','error','-show_entries','stream=nb_frames,duration,width,height','-of','json',file]));
const info = probe.streams[0], frames = Math.round(DURATION * FPS);
assert.equal(Number(info.nb_frames), frames);
assert.equal(Number(info.duration), DURATION);
assert.deepEqual([info.width,info.height],[CANVAS,CANVAS]);
const bytes = fs.readFileSync(file);
assert.ok(bytes.includes(Buffer.from([0x21,0xff,0x0b,...Buffer.from('NETSCAPE2.0'),3,1,0,0,0])), 'Missing infinite-loop extension');

function decodeCrop(x,y,w,h) {
  return exec('ffmpeg',['-v','error','-ignore_loop','1','-i',file,'-vf',`format=rgb24,crop=${w}:${h}:${x}:${y}`,
    '-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:32*1024*1024});
}
// Sample the solid part of the mark's top bar in every decoded GIF frame.
const mark = decodeCrop(MARK_X+Math.floor(MARK_SIZE*.8),MARK_Y+1,1,1);
const target = Buffer.from(PALETTE.mark.slice(1),'hex');
assert.equal(mark.length,frames*3);
let maxError=0;
for (let i=0;i<mark.length;i++) maxError=Math.max(maxError,Math.abs(mark[i]-target[i%3]));
assert.ok(maxError<=6,'Encoded mark drift: '+maxError);
// Check the photographic stripes only in their actual shots. The data chapter
// has a full-frame graph, which gets its own decoded-pixel check below.
for (const k of [-1,0,1]) {
  const stripe = decodeCrop(CANVAS/2+k*(CROP+GAP)-CROP/2+1,CROP_Y+CROP/2,CROP-2,1);
  const width = (CROP-2)*3;
  for (let i=0;i<frames;i++) {
    const t=i/FPS, portrait=t<T_CLOSEUPS || t>=T_PICK, graph=t>=T_DOTS_IN && t<T_SLIDE;
    if (graph || (portrait && k!==0)) continue;
    const scan=stripe.subarray(i*width,(i+1)*width);
    assert.ok(Math.max(...scan)-Math.min(...scan)>80,'Missing photo in frame '+i);
  }
}
const plotStripe=decodeCrop(150,395,500,1);
for(let i=Math.ceil(T_DOTS_IN*FPS);i<T_SLIDE*FPS;i++) {
  const stripe=plotStripe.subarray(i*1500,(i+1)*1500);
  assert.ok(Math.max(...stripe)-Math.min(...stripe)>50,'Missing plot in frame '+i);
}

// Use the encoded frame that is visible at each requested playback time.
const times=[0,2.5,4.75,5.6,7.2,9.1,12.5,16,19], tile=400, margin=12, rowHeight=438, columns=3;
const sheetWidth=margin+columns*(tile+margin), sheetHeight=margin+Math.ceil(times.length/columns)*rowHeight;
const items=times.map((sec,i)=>{
  const sample=Math.floor(sec*FPS);
  const png=exec('ffmpeg',['-v','error','-ignore_loop','1','-i',file,'-vf',
    `select=eq(n\\,${sample}),scale=${tile}:${tile}:flags=lanczos`,'-frames:v','1','-c:v','png','-f','image2pipe','-']);
  const x=margin+(i%columns)*(tile+margin), y=margin+Math.floor(i/columns)*rowHeight;
  return `<text x="${x+1}" y="${y+18}" font-family="Helvetica Neue" font-size="19" fill="${PALETTE.text}">${sec.toFixed(1)} s</text>
    <image x="${x}" y="${y+27}" width="${tile}" height="${tile}" xlink:href="data:image/png;base64,${png.toString('base64')}"/>`;
}).join('');
const sheet=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${sheetWidth}" height="${sheetHeight}">
  <rect width="100%" height="100%" fill="${PALETTE.background}"/>${items}</svg>`;
const sheetPng=exec('rsvg-convert',[],{input:sheet,maxBuffer:8*1024*1024});
const destination=path.join(path.dirname(file),'short-sheet.jpg');
exec('ffmpeg',['-v','error','-y','-i','pipe:0','-frames:v','1','-q:v','2',destination],{input:sheetPng});
console.log(`${frames} frames, ${DURATION} s, infinite loop. Mark RGB error ≤ ${maxError}. ${bytes.length} bytes.`);
if (bytes.length>=3_000_000) console.warn('GIF exceeds 3 MB. Review the photo palette and changed-pixel area.');
