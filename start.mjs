// Run an exported guide without installing any npm dependencies.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { extname } from 'node:path';
import { openPack } from './scripts/share/archive.mjs';

import {studioIndex, encodeIndex} from './scripts/share/studio-index.mjs';
let studioParts;
const studioMeshes = new Map();
const root = new URL('./release/', import.meta.url);
const site = openPack(new URL('web.brk', root));
const starter = openPack(new URL('starter.brk', root));
const extra = process.env.BRICKLY_LIBRARY || new URL('library.brk', root);
const library = existsSync(extra) ? openPack(extra) : null;
if (process.env.BRICKLY_LIBRARY && !library) throw Error('找不到指定的 library.brk');
if (site.revision !== starter.revision || (library && library.revision !== starter.revision))
  throw Error('模型目录版本不一致，请使用同一版资源包。');

const types = {'.html':'text/html; charset=utf-8','.txt':'text/plain; charset=utf-8',
  '.md':'text/plain; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.json':'application/json','.woff':'font/woff','.avif':'image/avif','.png':'image/png',
  '.svg':'image/svg+xml','.ico':'image/x-icon'};
const mode = library ? 'all' : Object.keys(starter.models).join(',');
const marker = '<meta name="brickly-pack" content="' + mode + '">';
const index = gzipSync(gunzipSync(site.get('/index.html')).toString().replace('<head>','<head>'+marker));
const port = Number(process.env.PORT || 4174);

function serve(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  const path = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
  if (!['HEAD','GET'].includes(req.method)) return res.writeHead(405).end();
  if (path === '/studio-parts.bin') {
    studioParts ??= encodeIndex(studioIndex(library ?? starter, studioMeshes));
    res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-cache'});
    return res.end(studioParts);
  }
  if (studioMeshes.has(path)) return res.writeHead(200,{'Content-Type':'application/octet-stream'}).end(studioMeshes.get(path));
  const match = /^\/bundle\/([a-zA-Z0-9_-]+)\.bin$/.exec(path);
  const pack = match ? (library ?? starter) :
    [site,starter,library].find(p => p && Object.hasOwn(p.files,path));
  const keys = match ? pack.models[match[1]] : [path];
  if (!pack || !Array.isArray(keys)) return res.writeHead(404).end('Not found');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Type', types[extname(path)] ?? 'application/octet-stream');
  if (path === '/index.html') {
    res.setHeader('Cache-Control','no-store');
    if (!url.searchParams.has('model')) res.setHeader('Link','</thumbs/21318-1-color.avif>; rel=preload; as=image');
    res.setHeader('Content-Encoding','gzip');
    return res.end(index);
  }
  const meta = keys.map(key => pack.files[key]);
  const etag = '"' + createHash('sha256').update(meta.map(m => m[2]).join(',')).digest('base64url') + '"';
  res.setHeader('ETag',etag);
  res.setHeader('Cache-Control',path.startsWith('/_next/static/') || path.startsWith('/ldraw/geometry/')
    ? 'public,max-age=31536000,immutable' : 'no-cache');
  if (req.headers['if-none-match'] === etag) return res.writeHead(304).end();
  if (!match && meta[0][3]) res.setHeader('Content-Encoding','gzip');
  res.setHeader('Content-Length',meta.reduce((n,m)=>n + m[1] + (match ? 4 : 0),0));
  if (req.method === 'HEAD') return res.end();
  if (!match) return res.end(pack.get(path));
  // Length-prefixed gzip frames in plan, assembly, first-use geometry order.
  let i = 0;
  function send() {
    try {
      while (!res.destroyed && i < keys.length) {
        const data = pack.get(keys[i++]);
        const header = Buffer.alloc(4);
        header.writeUInt32LE(data.length);
        res.write(header);
        if (!res.write(data)) return res.once('drain',send);
      }
      res.end();
    } catch (error) { console.error(error); res.destroy(); }
  }
  send();
}
createServer((req,res)=>{
  try { serve(req,res); }
  catch(error) {
    console.error(error);
    if (res.headersSent) res.destroy();
    else res.writeHead(500).end('Resource unavailable');
  }
}).listen(port,'127.0.0.1',function(){
  console.log('LBricks http://127.0.0.1:' + this.address().port + '/ (' +
    Object.keys((library ?? starter).models).length + ' LDraw + original cabin)');
});
