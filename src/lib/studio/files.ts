import { gzipSync, unzipSync } from 'fflate';

export const maxSize = 8 * 1024 * 1024;
const maxLink = 512 * 1024;
export type Document = {name:string; text:string};

export class StudioError extends Error {
  readonly info:string;
  constructor(message:string, info='') { super(message);this.info=info; }
}

const tooBig = () => new StudioError('文件太大，请拆分模型后再试。');
const invalid = () => new StudioError('说明书不完整，请检查链接或重新选择文件。');
const utf8 = new TextDecoder('utf-8',{fatal:true});
const encode = new TextEncoder();

function unpackStudio(bytes: Uint8Array) {
  try {
    // Only read one unprotected model. Ignore previews, custom data and paths.
    let count=0, found=false;
    const entries=unzipSync(bytes,{filter:entry=>{
      if (++count>1024) throw invalid();
      if (!/^model\.ldr$/i.test(entry.name)) return false;
      if (found || entry.originalSize>maxSize || entry.size>maxSize) throw invalid();
      found=true;
      return true;
    }});
    const model=Object.values(entries)[0];
    if (!model || model.length>maxSize) throw invalid();
    const text=utf8.decode(model);
    if (!/^\s*1\s/m.test(text)) throw invalid();
    return text;
  } catch {
    throw new StudioError('此 .io 无法直接读取。请在 Studio 选择 File → Export As → LDraw，再导入 .ldr 或 .mpd。');
  }
}

export async function readModel(file:File):Promise<Document> {
  if (file.size>maxSize) throw tooBig();
  if (!/\.(io|ldr|mpd|lbricks)$/i.test(file.name)) throw invalid();
  const bytes=new Uint8Array(await file.arrayBuffer());
  if (/\.lbricks$/i.test(file.name)) return fromBytes(bytes);
  const name=file.name.replace(/\.[^.]+$/,'').trim().slice(0,100) || 'Studio';
  const text=/\.io$/i.test(file.name)?unpackStudio(bytes):utf8.decode(bytes);
  return {name,text};
}

// The URL fragment never goes to the Pages server. The payload is data, never HTML.
export function packGuide(doc:Document) {
  const raw=encode.encode(JSON.stringify([1,doc.name,doc.text]));
  if (raw.length>maxSize*2) throw tooBig();
  return gzipSync(raw,{mtime:0});
}

export function fragment(bytes:Uint8Array) {
  if (bytes.length>maxLink*3/4) return null;
  let str='';
  for (let i=0;i<bytes.length;i+=8192) str+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return '#v1='+btoa(str).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export async function fromFragment(hash:string) {
  if (hash.length>maxLink+4 || !/^#v1=[A-Za-z0-9_-]+$/.test(hash)) throw invalid();
  try {
    const str=atob(hash.slice(4).replaceAll('-','+').replaceAll('_','/'));
    return await fromBytes(Uint8Array.from(str,c=>c.charCodeAt(0)));
  } catch { throw invalid(); }
}

async function fromBytes(bytes:Uint8Array<ArrayBuffer>) {
  // Validate the gzip checksum, and stop expanding even if the length header lies.
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks:Uint8Array<ArrayBuffer>[]=[];
  let size=0;
  while(true){
    const {value,done}=await reader.read();
    if (done) break;
    if ((size+=value.length)>2*maxSize) {await reader.cancel();throw tooBig();}
    chunks.push(value);
  }
  const doc=JSON.parse(utf8.decode(await new Blob(chunks).arrayBuffer()));
  if (!Array.isArray(doc)||doc.length!==3||doc[0]!==1||typeof doc[1]!=='string'||doc[1].length>100||
     typeof doc[2]!=='string'||encode.encode(doc[2]).length>maxSize) throw invalid();
  return {name:doc[1],text:doc[2]};
}
