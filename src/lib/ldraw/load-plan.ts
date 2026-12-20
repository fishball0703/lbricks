import {decodeCoordinates} from './coordinates.mjs';
import { yieldToInput } from "@/lib/yield";
import { gunzipSync } from 'fflate';
import { asset } from '@/lib/asset';
import {openBundle} from './bundle';
import {preloadTexture} from './textures';
import assemblyFlowIds from '../../data/assembly-flow-index.json';
import {applyAssemblyFlow, type AssemblyFlow} from './assembly-flow';
const scopedModels = new Set(assemblyFlowIds);
import type { Plan } from '../types';
import type { GeometryData } from './importer';

const MAX_CACHE_BYTES=64*1024*1024;
const MAX_CACHE_ENTRIES=256;
const geometryCache=new Map<string,{data:GeometryData;bytes:number}>();
const inflight=new Map<string,Promise<GeometryData>>();
let cacheBytes=0,activeGeometryRequests=0;
const waitingGeometryRequests:(()=>void)[]=[];
async function boundedGeometryJson(url:string){
  if(activeGeometryRequests>=4)await new Promise<void>(resolve=>waitingGeometryRequests.push(resolve));
  else activeGeometryRequests++;
  try{return await compressedJson(url);}
  finally{const next=waitingGeometryRequests.shift();if(next)next();else activeGeometryRequests--;}
}
async function compressedJson(url:string,signal?:AbortSignal) {
  const response=await fetch(asset(url),{signal});
  if(!response.ok)throw Error(`模型资源载入失败 (${response.status})，请重试。`);
  return decodeJson(new Uint8Array(await response.arrayBuffer()));
}
async function decodeJson(bytes:Uint8Array<ArrayBuffer>) {
  if(bytes.byteLength>128*1024*1024)throw Error('单个资源超过当前浏览器安全预算，请使用离线工具检查。');
  let decoded:Uint8Array=bytes;
  if(bytes[0]===31&&bytes[1]===139){
    if(bytes.length<18)throw Error('模型数据不完整。');
    const length=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(bytes.length-4,true);
    if(length>256*1024*1024)throw Error('解压后的资源过大。');
    // Small parts outnumber plans by hundreds to one. Avoid creating a pair
    // of Response objects and a stream for every small JSON object.
    if(length<=2*1024*1024 || typeof DecompressionStream==='undefined'){
      decoded=gunzipSync(bytes,{out:new Uint8Array(length)});
      if(decoded.length!==length)throw Error('模型数据长度异常。');
    }else decoded=new Uint8Array(await new Response(new Response(bytes).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  if(decoded[0]===66)return {data:decodeCoordinates(decoded,true),bytes:decoded.length};
  const text=new TextDecoder().decode(decoded);
  return {data:JSON.parse(text),bytes:text.length*2};
}
async function readGeometry(hash:string, frame?:Uint8Array<ArrayBuffer>) {
  if (!frame) return boundedGeometryJson(`/ldraw/geometry/${hash}.json.gz`);
  if (frame[0] !== 123) return decodeJson(frame);
  const ref = JSON.parse(new TextDecoder().decode(frame)) as {base:string; colors?:string[]};
  if (!/^[a-f0-9]{64}$/.test(ref.base)) throw Error('非法共享零件标识。');
  if (ref.base===hash && !ref.colors) return boundedGeometryJson(`/ldraw/geometry/${hash}.json.gz`);
  if (!ref.colors || ref.base===hash) throw Error('零件颜色引用异常。');
  const colors=ref.colors;
  // Share the decoded arrays across differently coloured copies of the same shape.
  const data=await geometry(ref.base);
  if (colors.length!==data.meshes.length+1 || colors.some(c=>!/^#[0-9a-f]{6}$/i.test(c)))
    throw Error('零件颜色表不完整。');
  return {bytes:frame.byteLength,data:{...data,color:colors[colors.length-1],
    meshes:data.meshes.map((mesh,i)=>({...mesh,color:colors[i]}))}};
}
export async function geometry(hash:string,frame?:Uint8Array<ArrayBuffer>):Promise<GeometryData> {
  if(!/^[a-f0-9]{64}$/.test(hash))throw Error('非法几何资源标识。');
  const hit=geometryCache.get(hash);
  if(hit){geometryCache.delete(hash);geometryCache.set(hash,hit);return hit.data;}
  const pending=inflight.get(hash);if(pending)return pending;
  const request=readGeometry(hash,frame).then(({data,bytes:decodedBytes})=>{
    let bytes=decodedBytes;
    const asset=data as GeometryData;
    if(!asset.meshes?.length||!asset.meshes.some(m=>m.positions.length>0)||asset.meshes.some(m=>!m.positions.every(Number.isFinite)||!m.normals.every(Number.isFinite)))throw Error('零件几何校验失败，请重新载入。');
    const arrayBytes=asset.meshes.reduce((n,m)=>n+8*(m.positions.length+m.normals.length+(m.uvs?.length??0)+(m.edges?.length??0)+(m.conditional?Object.values(m.conditional).reduce((a,v)=>a+v.length,0):0)),0);
    bytes=Math.max(bytes,arrayBytes);
    if(bytes<=MAX_CACHE_BYTES){
      geometryCache.set(hash,{data:asset,bytes});cacheBytes+=bytes;
      while(cacheBytes>MAX_CACHE_BYTES||geometryCache.size>MAX_CACHE_ENTRIES){const oldest=geometryCache.keys().next().value!;cacheBytes-=geometryCache.get(oldest)!.bytes;geometryCache.delete(oldest);}
    }
    return asset;
  }).finally(()=>inflight.delete(hash));
  inflight.set(hash,request);return request;
}
export function geometryCacheStats(){return {entries:geometryCache.size,bytes:cacheBytes,maxBytes:MAX_CACHE_BYTES,maxEntries:MAX_CACHE_ENTRIES,inflight:inflight.size,activeRequests:activeGeometryRequests,maxConcurrentRequests:4};}
/** Legacy pinned plans still load unchanged; newer plans reference shared geometry. */
export async function loadLDrawPlan(id:string,signal?:AbortSignal):Promise<Plan> {
  const bundle=await openBundle(id,signal);
  try {
    return await hydrate(id,bundle,signal);
  } finally {
    await bundle?.close();
  }
}

async function hydrate(id:string,bundle:Awaited<ReturnType<typeof openBundle>>,signal?:AbortSignal) {
  const resource=async (dir:string)=>bundle ? decodeJson(await bundle.frame()) :
    compressedJson(`/ldraw/${dir}/${encodeURIComponent(id)}.json.gz`,signal);
  const {data}=await resource('compiled');
  const plan=data as Plan;
  if(plan.spec.slug!==id||!plan.steps.length||plan.items.length!==plan.parts.reduce((n,p)=>n+p.qty,0))throw Error('模型数据校验失败，停止载入。');
  if (scopedModels.has(id)) {
    const {data:flow} = await resource('assembly-flow');
    signal?.throwIfAborted();
    if (!["cyl-sweep-v1","connection-sweep-v2"].includes((flow as AssemblyFlow).motion?.policy??"")) throw Error("模型组件资源已更新，请刷新后重试。");
    applyAssemblyFlow(plan,flow as AssemblyFlow);
  }
  const pending=plan.parts.filter(p=>p.meshAsset);
  let next=0;
  if(bundle) {
    const hashes=[...new Set(pending.map(p=>p.meshAsset!))];
    const loaded=new Map<string,GeometryData>();
    // Serialise frame reads. Let each decoder take the next frame as soon as it
    // finishes, so a slow shared part does not hold up three other workers.
    let cursor=Promise.resolve();
    let lastYield=performance.now();
    await Promise.all(Array.from({length:Math.min(4,hashes.length)},async()=>{
      while(next<hashes.length) {
        signal?.throwIfAborted();
        const hash=hashes[next++];
        const frame=cursor.then(()=>bundle.frame());
        cursor=frame.then(()=>{},()=>{});
        loaded.set(hash,await geometry(hash,await frame));
        if(performance.now()-lastYield>6){
          lastYield=performance.now();
          await yieldToInput();
        }
      }
    }));
    await bundle.finish();
    for(const part of pending) part.meshes=loaded.get(part.meshAsset!)!.meshes;
  } else await Promise.all(Array.from({length:Math.min(4,pending.length)},async()=>{
    while(next<pending.length){signal?.throwIfAborted();const part=pending[next++];part.meshes=(await geometry(part.meshAsset!)).meshes;}
  }));
  const textures=[...new Set(plan.parts.flatMap(part=>(part.meshes??[]).flatMap(mesh=>mesh.texture?[mesh.texture]:[])))];
  if(textures.length>128)throw Error('模型纹理数量超过当前预算。');
  next=0;await Promise.all(Array.from({length:Math.min(4,textures.length)},async()=>{while(next<textures.length){signal?.throwIfAborted();await preloadTexture(textures[next++]);}}));
  signal?.throwIfAborted();return plan;
}
