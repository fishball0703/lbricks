import { parseMpd, assemblePlan, type GeometryData, type ModelFile } from '../ldraw/importer';
import { StudioError, type Document } from './files';
import { Matrix4 } from 'three';

type Index = {parts:Record<string,string>;colors:Record<string,string>};
type ReadShape = (hash:string)=>Promise<GeometryData>;
const limit = () => new StudioError('模型过于复杂，请拆分子模型后再试。');
const invalid = () => new StudioError('请检查文件中的零件、子模型和变换矩阵。');
const transparent = new Set('33 34 35 36 37 38 39 40 41 42 43 44 45 46 47 52 54 57 231 234'.split(' '));

function prepare(doc:Document){
  const lines=doc.text.replace(/\r\n?/g,'\n').split('\n',150001);
  if (doc.text.includes('\0') || lines.length>150000 ||
      lines.some(line=>line.length>16384)) throw limit();
  const text=lines.filter(line=>line.trim()).join('\n').replace(/^([ \t]*0)[ \t]+(file|nofile|step|rotstep)\b[ \t]*/gim,
    (_,prefix,op)=>prefix+' '+op.toUpperCase()+' ');
  let files:Map<string,ModelFile>;
  try {files=parseMpd(text);} catch {throw invalid();}
  const refs=new Map<string,{file:string;color:string}>();
  let pieces=0,steps=0,visits=0,automatic=false,authored=false;
  const chain=new Set<string>();
  function visit(name:string,inherited:string,parent:Matrix4){
    if (chain.has(name)) throw invalid();
    if (++visits>16000 || chain.size>20) throw limit();
    chain.add(name);
    const model=files.get(name)!;
    if (!model.groups.length || name.length>256) throw invalid();
    if(model.groups.length>1)authored=true;
    steps+=model.groups.length;
    if (steps>6000) throw limit();
    for (const group of model.groups) for(const ref of group){
      const color=ref.color==='16'?inherited:ref.color;
      if (!/^(?:\d{1,9}|0x[23][0-9a-f]{6})$/i.test(color)||ref.file.length>256) throw invalid();
      const m=parent.clone().multiply(new Matrix4().fromArray(ref.matrix));
      if (m.elements.some((n,i)=>!Number.isFinite(n)||Math.abs(n)>(i>=12?100000:100)) ||
          Math.abs(m.determinant())<1e-8) throw invalid();
      if (files.has(ref.file)) visit(ref.file,color,m);
      else {
        if (++pieces>12000) throw limit();
        refs.set(ref.file+':'+color,{file:ref.file,color});
        if (refs.size>1500) throw limit();
      }
    }
    chain.delete(name);
  }
  visit(files.keys().next().value!,'16',new Matrix4());
  // Preserve any authored sequence, including one defined inside a child.
  if (pieces>1 && !authored) {
    for (const f of files.values()) {
      const group=f.groups[0];
      if (!group || group.length<2) continue;
      const sorted=group.slice().sort((a,b)=>b.matrix[13]-a.matrix[13]);
      const batch=Math.max(1,Math.ceil(sorted.length/160));
      f.groups=[];
      for (let i=0;i<sorted.length;i+=batch) f.groups.push(sorted.slice(i,i+batch));
      automatic=true;
    }
    steps=visits=pieces=0;
    visit(files.keys().next().value!,'16',new Matrix4());
  }
  return {files, refs, automatic};
}

export async function makeGuide(doc:Document,index:Index,read:ReadShape,signal?:AbortSignal) {
  const {files,refs,automatic}=prepare(doc);
  const missing=new Set<string>(),unknown=new Set<string>();
  const jobs=new Map<string,{key:string;color:string;file:string;hex:string}[]>();
  for(const [key,{file,color}] of refs){
    const hash=Object.hasOwn(index.parts,file)?index.parts[file]:null;
    if (!hash){missing.add(file);continue;}
    const direct=/^0x[23]/i.test(color)?'#'+color.slice(3):null;
    const hex=direct ?? (color==='16'?'#969696':index.colors[color]);
    if (!hex) unknown.add(color);
    if(!jobs.has(hash)) jobs.set(hash,[]);
    jobs.get(hash)!.push({key,file,color,hex:hex??'#969696'});
  }
  if (missing.size) throw new StudioError('零件库缺少以下零件，请在 Studio 替换后再导入。', [...missing].slice(0,12).join(', '));
  const geometry=new Map<string,GeometryData>();
  const queue=jobs.entries();
  let budget=0;
  await Promise.all(Array.from({length:Math.min(5,jobs.size)},async()=>{
    for(const [hash,variants] of queue){
      signal?.throwIfAborted();
      const shape=await read(hash);
      budget+=shape.meshes.reduce((n,m)=>n+m.positions.length,0)*variants.length;
      if (budget>18000000) throw limit();
      for(const {key,color,hex} of variants) {
        const opacity=(transparent.has(color)||/^0x3/i.test(color))?0.54:1;
        geometry.set(key,{...shape,color:hex,meshes:shape.meshes.map(m=>
          m.color.toLowerCase()===shape.color.toLowerCase()?{...m,color:hex,opacity}:m)});
      }
    }
  }));
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(doc.text));
  const id='studio-'+Array.from(new Uint8Array(digest).slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');
  const root=files.values().next().value!;
  const plan=assemblePlan(files,{id,name:doc.name,author:root.author,license:root.license,
    modelUrl:'',sourceUrl:'',manualUrl:'',findings:[]},geometry,false);
  plan.spec.variant='Studio · '+plan.steps.length;
  plan.spec.category='Studio';
  plan.spec.watchOut=[];
  return {plan,doc,automatic,unknown:[...unknown]};
}
export type ImportedGuide=Awaited<ReturnType<typeof makeGuide>>;
