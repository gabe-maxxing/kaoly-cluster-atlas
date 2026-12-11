import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const assets={
  player:'player.mjs',engine:'engine.mjs',scene:'scene.mjs',wasm:'atlas.wasm',
  signals:'data/signals.bin',labels:'data/labels.json',projection:'data/projection.json'
};
for (const id of [2,4,14,30]) assets['crop-'+id+'.jpg']='data/crop-'+id+'.jpg';
const mime={'.mjs':'text/javascript','.wasm':'application/wasm','.bin':'application/octet-stream','.json':'application/json','.jpg':'image/jpeg'};
const hosted={},embedded={};
const publicDir='dist/site';
fs.mkdirSync(publicDir+'/assets',{recursive:true});
for (const [key,source] of Object.entries(assets)) {
  const data=fs.readFileSync('web/'+source);
  const digest=createHash('sha256').update(data).digest('hex');
  const ext=path.extname(source);
  const url='./assets/'+path.basename(source,ext)+'.'+digest+ext;
  const target=path.join(publicDir,url);
  if (!fs.existsSync(target)) {
    const temp=target+'.'+process.pid;
    fs.writeFileSync(temp,data);
    fs.renameSync(temp,target);
  }
  hosted[key]=url;
  embedded[key]='data:'+mime[ext]+';base64,'+data.toString('base64');
}
const shell=fs.readFileSync('tools/player-template.html','utf8');
function pageFor(resources) {
  return shell.replace('__ATLAS_RESOURCES__',()=>JSON.stringify(resources));
}
const offlinePage=pageFor(embedded);
for (const [file,page] of [
  [publicDir+'/index.html',pageFor(hosted)],
  ['web/index.html',offlinePage],
  ['dist/Kaoly-Cluster-Atlas.html',offlinePage]
]) {
  const temp=file+'.'+process.pid;
  fs.writeFileSync(temp,page);
  fs.renameSync(temp,file);
}
console.log('Built an offline player and '+Object.keys(assets).length+' immutable web assets.');
