import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from './serve.mjs';
const server=createServer();
server.listen(0,'127.0.0.1');
await once(server,'listening');
try {
  const origin='http://127.0.0.1:'+server.address().port+'/';
  const page=await fetch(origin);
  assert.equal(page.headers.get('cache-control'),'no-cache');
  const html=await page.text();
  const assets=JSON.parse(html.match(/const resources=(\{[^\n]+\});/)[1]);
  const offline=readFileSync('web/index.html','utf8');
  assert.equal(offline,readFileSync('dist/Kaoly-Cluster-Atlas.html','utf8'));
  const embedded=JSON.parse(offline.match(/const resources=(\{[^\n]+\});/)[1]);
  assert.deepEqual(Object.keys(embedded).sort(),Object.keys(assets).sort());
  const conditional = (url,etag) => fetch(url,{headers:{'If-None-Match':etag}});
  assert.equal((await conditional(origin,page.headers.get('etag'))).status,304);
  for (const [key,relative] of Object.entries(assets)) {
    const url=new URL(relative,origin),first=await fetch(url);
    assert.equal(first.status,200);
    const bytes=Buffer.from(await first.arrayBuffer());
    assert.match(embedded[key],/^data:[^,]+;base64,/);
    assert.deepEqual(Buffer.from(embedded[key].split(',')[1],'base64'),bytes);
    const digest=createHash('sha256').update(bytes).digest('hex');
    assert.ok(url.pathname.includes(digest));
    assert.equal(first.headers.get('cache-control'),'public, max-age=31536000, immutable');
    assert.equal(first.headers.get('etag'),'"'+digest+'"');
    const repeat=await conditional(url,'"'+digest+'"');
    assert.equal(repeat.status,304);
    assert.equal((await repeat.arrayBuffer()).byteLength,0);
  }
  console.log(Object.keys(assets).length+' immutable assets validated; shell and asset conditional GETs return 304.');
} finally {
  server.close();
  server.closeAllConnections();
}
