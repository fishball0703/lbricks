// Produce a static directory for Pages. There is no runtime API or cross-origin fetch.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, createReadStream } from 'node:fs';
import { dirname } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { openPack } from './archive.mjs';


import {studioIndex, encodeIndex} from './studio-index.mjs';
const site = openPack('release/pages-web.brk');
const starter = openPack('release/starter.brk');
const full = !process.argv.includes('--lite');
const filename = 'release/library.brk';
const pack = full ? openPack(filename) : starter;
if (site.revision !== starter.revision || pack.revision !== site.revision) throw Error('Catalog mismatch');
const target = 'release/pages';
const marker = '<meta name="brickly-pack" content="' + (full ? 'all' : Object.keys(pack.models).join(',')) + '">';

if (full) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  const digest = hash.digest('hex');
  const expected = readFileSync('library.sha256','utf8').trim().split(/\s+/)[0];
  if (digest !== expected) throw Error('library.brk does not match library.sha256');
}
if (existsSync(target)) {
  if (!existsSync(target + '/.brickly-export')) throw Error('Output directory is not a generated export');
  rmSync(target,{recursive:true});
}
mkdirSync(target);
writeFileSync(target+'/.brickly-export','');
let bytes = 0, count = 0, single = 0;
function emit(key,data) {
  if (!/^\/[a-zA-Z0-9_./-]+$/.test(key) || key.includes('..')) throw Error('Invalid output path '+key);
  mkdirSync(dirname(target+key),{recursive:true});
  writeFileSync(target+key,data);
  bytes += data.length;
  count++;
}
for (const archive of new Set([site,starter,pack])) {
  for (const [key,meta] of Object.entries(archive.files)) {
    if (archive===starter && /^\/ldraw\/(geometry|assembly-flow|compiled)\//.test(key)) continue;
    if (archive!==starter && archive===pack && !key.startsWith('/ldraw/textures/') && (!key.startsWith('/quick/') || starter.files[key])) continue;
    let data=archive.get(key);
    if(meta[3]) data=gunzipSync(data);
    if(key.endsWith('.html')) data=Buffer.from(data.toString().replace('<head>','<head>'+marker));
    emit(key,data);
  }
}
// Each model is self-contained. If a future catalog outgrows the budget,
// share only the most redundant geometries, keeping featured models local.
const featured = new Set([...Object.keys(starter.models),'10276-1','10294-1']);
const uses = new Map();
let estimate=bytes;
for (const [id,keys] of Object.entries(pack.models)) for (const key of keys) {
  estimate+=4+pack.files[key][1];
  if (!featured.has(id) && key.startsWith('/ldraw/geometry/')) uses.set(key,(uses.get(key)??0)+1);
}
const shared=new Set();
const available = new Set();
const inline = new Map();
const index = studioIndex(pack, inline);
const encoded=encodeIndex(index);
emit('/studio-parts.bin',encoded);
estimate+=encoded.length;
for(const hash of new Set(Object.values(index.parts))) {
  const key='/ldraw/geometry/'+hash+'.json.gz';
  const bytes=inline.get(key) ?? pack.get(key);
  emit(key, bytes);
  available.add(key);
  estimate+=bytes.length;
}
// Keep small parts in the bundles. Prefer savings per extra network request.
const savings=[...uses].map(([key,n])=>{
  const gain=(n-(available.has(key)?0:1))*pack.files[key][1]-n*75;
  return [key,gain,gain/n];
});
for(const [key,saving] of savings.sort((a,b)=>b[2]-a[2])){

  if(estimate<=900000000 || saving<=0)break;
  if(!available.has(key))emit(key,pack.get(key));
  shared.add(key);
  estimate-=saving;
}
for (const [id,keys] of Object.entries(pack.models)) {
  const chunks=[];
  let refs=0;
  for (const key of keys) {
    let data;
    if (!featured.has(id) && shared.has(key)) {
      const hash=key.split('/').pop().split('.')[0];
      data=Buffer.from(JSON.stringify({base:hash}));
      refs++;
    } else data=pack.get(key);
    const header=Buffer.alloc(4);
    header.writeUInt32LE(data.length);
    chunks.push(header,data);
  }
  if (!refs) single++;
  emit('/bundle/'+id+'.bin',Buffer.concat(chunks));
}
emit('/.nojekyll',Buffer.alloc(0));
console.log({models:Object.keys(pack.models).length, single, shared:shared.size, bytes, files:count});
if(bytes>=1000000000) throw Error('GitHub Pages size limit exceeded');
