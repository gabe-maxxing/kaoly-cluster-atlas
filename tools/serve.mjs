import http from 'node:http';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pipeline} from 'node:stream';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.wasm':'application/wasm','.bin':'application/octet-stream','.json':'application/json','.jpg':'image/jpeg'};
const assetPath=/^\/assets\/[a-zA-Z0-9-]+\.([a-f0-9]{64})\.(?:mjs|wasm|bin|json|jpg)$/;
export function createServer(root='dist/site') {
  return http.createServer((req,res)=>{
    const end=code=>{res.writeHead(code);res.end();};
    if (!['GET','HEAD'].includes(req.method)) {res.setHeader('Allow','GET, HEAD');return end(405);}
    const pathname=(req.url||'/').split('?')[0];
    const isShell=pathname==='/'||pathname==='/index.html';
    const match=assetPath.exec(pathname);
    if (!isShell&&!match) return end(404);
    const file=path.join(root,isShell?'index.html':pathname);
    let html,bytes,tag;
    try {
      if (isShell) {
        html=fs.readFileSync(file);
        bytes=html.length;
        tag=createHash('sha256').update(html).digest('hex');
      } else {
        bytes=fs.statSync(file).size;
        tag=match[1];
      }
    } catch {return end(404);}
    const etag='"'+tag+'"';
    res.setHeader('Cache-Control',isShell?'no-cache':'public, max-age=31536000, immutable');
    res.setHeader('ETag',etag);
    const candidates=(req.headers['if-none-match']||'').split(',').map(s=>s.trim().replace(/^W\//,''));
    if (candidates.includes(etag)||candidates.includes('*')) return end(304);
    res.setHeader('Content-Type',mime[path.extname(file)]);
    res.setHeader('Content-Length',bytes);
    if (req.method==='HEAD') return end(200);
    if (isShell) return res.end(html);
    pipeline(fs.createReadStream(file),res,()=>{});
  });
}
if (import.meta.url===pathToFileURL(process.argv[1]||'').href) {
  const port=Number(process.env.PORT||8000);
  createServer().listen(port,'127.0.0.1',()=>console.log('Atlas available at http://127.0.0.1:'+port));
}
