import { Box3, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { normalizeName, referenceName, splitDocument } from "./document";
export { normalizeName } from "./document";
import type { PartItem, PartType, Plan, Step, Vec3 } from "../types";
import { planBrickMotion } from "./motion";
import { applyAssemblyFlow } from "./assembly-flow";
import { buildAssemblyFlow } from "./assembly-structure";

export interface Reference { file:string; color:string; matrix:number[] }
export interface ModelFile { name:string; author:string; license:string; groups:Reference[][]; rotations:string[] }
/** Parse model structure separately from DAT geometry. Reject unsupported embedded data. */
export function parseMpd(text:string,fallback="model.ldr") {
  const files=new Map<string,ModelFile>();
  const sections=splitDocument(text,fallback);
  let current:ModelFile|undefined;
  const begin=(name:string)=>{current={name,author:"",license:"",groups:[[]],rotations:[]};const key=normalizeName(name);if(files.has(key))throw Error(`重复子模型：${name}`);files.set(key,current);};
  if(!/^\s*0 FILE /m.test(text))begin(fallback);
  for(const rawLine of text.replace(/^\uFEFF/,"").split(/\r?\n/)) {
    const line=rawLine.trim();
    if(/^0 FILE /i.test(line)){begin(line.slice(7));continue;}
    if(/^0 NOFILE\b/.test(line)){current=undefined;continue;}
    if(!current)continue;
    if(sections.get(normalizeName(current.name))?.geometry)continue;
    if(/^[34]\s/.test(line))throw Error(`模型层包含未分类的面几何：${current.name}`);
    if(/^0 (?:!TEXMAP|!DATA)/.test(line))throw Error(`不支持纹理或嵌入数据：${current.name}`);
    if(line.startsWith("0 Author: "))current.author=line.slice(10);
    if(line.startsWith("0 !LICENSE "))current.license=line.slice(11);
    if(/^0 (STEP|ROTSTEP)(?: |$)/.test(line)){
      if(line.startsWith("0 ROTSTEP"))current.rotations.push(line);
      if(current.groups.at(-1)!.length)current.groups.push([]);
    }
    if(/^1\s/.test(line)) {
      const t=line.trim().split(/\s+/);const v=t.slice(2,14).map(Number);
      if(v.length!==12||v.some(n=>!Number.isFinite(n))||!t[14])throw Error(`非法引用：${line}`);
      const [x,y,z,a,b,c,d,e,f,g,h,i]=v;
      const matrix=new Matrix4().set(a,b,c,x,d,e,f,y,g,h,i,z,0,0,0,1);
      if(Math.abs(matrix.determinant())<.00001)throw Error(`奇异变换：${line}`);
      current.groups.at(-1)!.push({file:referenceName(line),color:t[1],matrix:matrix.toArray()});
    }
  }
  for(const [name,file] of files){if(sections.get(name)?.geometry)files.delete(name);else file.groups=file.groups.filter(g=>g.length);}
  if(!files.size)throw Error("没有可读模型");
  return files;
}
export interface MeshData { uvs?:number[]; texture?:string; positions:number[]; normals:number[]; color:string; opacity:number; edges?:number[]; conditional?: {positions:number[];control0:number[];control1:number[];direction:number[]} }
export interface GeometryData { size:Vec3; center:Vec3; meshes:MeshData[]; name:string; color:string }
export interface ModelSource { guideMode?: "steps"|"preview-only"; entryId?:string; setNumber?:string; modelLabel?:string; theme?:string; sourceSha256?:string; omrFlags?:Record<string,string>; year?:number; gaps?:string[]; stepNature?:string; officialPieces?:number; id:string; name:string; sourceUrl:string; modelUrl:string; author:string; license:string; manualUrl:string; findings:string[] }
const C=new Matrix4().makeRotationX(Math.PI);
const vec=(v:Vector3):Vec3=>v.toArray() as Vec3;
const plus=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];

/** Depth first child steps, followed by an explicit join in the parent's source step. */
export function importLDrawPlan(text:string,source:ModelSource,geometry:Map<string,GeometryData>):Plan {
  return assemblePlan(parseMpd(text),source,geometry,true);
}

// Private local files need no redistribution license. Catalog ingestion stays strict.
export function assemblePlan(files:Map<string,ModelFile>,source:ModelSource,geometry:Map<string,GeometryData>,catalog:boolean):Plan {
  const first=files.keys().next().value!;
  const parts=new Map<string,PartType>();const items:PartItem[]=[];const steps:Step[]=[];
  const addStep=(file:ModelFile,index:number,join=false)=>{
    const n=steps.length;
    steps.push({n,title:join?"装入子装配":`${file.name.toLowerCase().includes("front assembly")?"前端组件":file.name.toLowerCase().endsWith("car.ldr")?"小汽车":source.name} · ${index+1}`,detail:`社区文件 ${file.name}，源步骤 ${index+1}。${join?"先完成旁边的子装配，再按模型中的方向放回主体。":"按本步清单添加零件，拖动模型核对朝向。"}`,tools:[],people:1,scene:"main",pose:"+y",warnings:[],kind:join?"join":"general",minutes:1,sourceStep:{file:file.name,index:index+1}});
    return n;
  };
  function build(name:string,parent:Matrix4,inherited:string,offset:Vec3,chain:string[]):PartItem[] {
    if(chain.includes(name)||chain.length>24)throw Error(`循环或过深子模型：${name}`);
    const file=files.get(name);if(!file)throw Error(`缺少子模型：${name}`);
    if(catalog&&!/CC (?:BY|AL)|CCAL|CC0/.test(file.license))throw Error(`缺少明确许可：${file.name}`);
    const built:PartItem[]=[];
    // A one-reference wrapper is identity structure, not a new assembly action.
    if(file.groups.length===1&&file.groups[0].length===1&&files.has(file.groups[0][0].file)){
      const ref=file.groups[0][0];return build(ref.file,parent.clone().multiply(new Matrix4().fromArray(ref.matrix)),ref.color==="16"?inherited:ref.color,offset,[...chain,name]);
    }
    file.groups.forEach((group,index)=>{
      const children:PartItem[]=[];
      for(const ref of group)if(files.has(ref.file)) {
        const transform=parent.clone().multiply(new Matrix4().fromArray(ref.matrix));
        children.push(...build(ref.file,transform,ref.color==="16"?inherited:ref.color,plus(offset,[65,0,0]),[...chain,name]));
      }
      const n=addStep(file,index,children.length>0);
      children.forEach((item,i)=>{const last=item.states.at(-1)!;item.states.push({...last,step:n,pos:plus(last.pos,[-65,0,0]),from:[65,0,0],delay:i*.025});built.push(item);});
      for(const [ordinal,ref] of group.entries())if(!files.has(ref.file)) {
        if(!geometry.has(`${ref.file}:${ref.color==="16"?inherited:ref.color}`))throw Error(`缺少模型或几何引用：${ref.file}`);
        const color=ref.color==="16"?inherited:ref.color;const id=`${source.id}:${ref.file}:${color}`;
        const data=geometry.get(`${ref.file}:${color}`);if(!data)throw Error(`缺少真实零件几何：${ref.file}:${color}`);
        if(!parts.has(id))parts.set(id,{id,label:String(parts.size+1),name:data.name,color:data.color,size:data.size,shape:"box",material:"board",qty:0,ldraw:{file:ref.file,color,center:data.center},meshes:data.meshes,sizeCaption:`LDraw ${ref.file} · 颜色 ${color}`});
        parts.get(id)!.qty++;
        const raw=parent.clone().multiply(new Matrix4().fromArray(ref.matrix));
        const transform=C.clone().multiply(raw).multiply(C);transform.setPosition(new Vector3().setFromMatrixPosition(transform).multiplyScalar(.4));
        const position=new Vector3(...data.center).applyMatrix4(transform);
        const rotation=new Quaternion(),scale=new Vector3();transform.decompose(new Vector3(),rotation,scale);rotation.normalize();
        const linear=transform.clone().setPosition(0,0,0);
        const rot=new Euler().setFromQuaternion(rotation);
        // Euler's gimbal-lock branch can round a nearly orthogonal source orientation.
        // Build the residual against the exact rotation representation used by Stage.
        const affine=new Matrix4().makeRotationFromEuler(rot).invert().multiply(linear).toArray();
        const p=plus(vec(position),offset);
        const item:PartItem={key:`${source.id}-${items.length}`,kind:"part",ref:id,final:{pos:vec(position),rot:[rot.x,rot.y,rot.z]},scale:vec(scale),affine,states:[{step:n,scene:"main",pos:p,rot:[rot.x,rot.y,rot.z],from:[0,22,0],delay:ordinal*.07}],holes:[]};
        items.push(item);built.push(item);
      }
    });return built;
  }
  build(first,new Matrix4(),"16",[0,0,0],[]);
  if(!steps.length||!items.length)throw Error("缺少步骤或零件");
  const bounds=new Box3();
  for(const item of items){const type=parts.get(item.ref)!;const m=new Matrix4().compose(new Vector3(...item.final.pos),new Quaternion().setFromEuler(new Euler(...item.final.rot)),new Vector3(1,1,1)).multiply(new Matrix4().fromArray(item.affine!));for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])bounds.expandByPoint(new Vector3(x*type.size[0]/2,y*type.size[1]/2,z*type.size[2]/2).applyMatrix4(m));}
  const center=bounds.getCenter(new Vector3());const shift:Vec3=[-center.x,-bounds.min.y,-center.z];
  for(const item of items){item.final.pos=plus(item.final.pos,shift);item.states.forEach(s=>s.pos=plus(s.pos,shift));}
  const size=bounds.getSize(new Vector3()).multiplyScalar(.1);
  return planBrickMotion(applyAssemblyFlow({spec:{name:source.name,slug:source.id,variant:`${source.id}${source.year ? ` · ${source.year}年` : ""} · ${items.length} 件 · ${steps.length} 个社区步骤`,category:"真实套装 · 社区 LDraw 指导",archetype:"custom",modelKind:"brick",source:"catalog",brand:"Brickly",size:{w:size.x,h:size.y,d:size.z},minutes:steps.length,people:1,difficulty:items.length>800?3:items.length>200?2:1,watchOut:["采用社区 STEP 顺序，拆步与官方说明书不同。"],provenance:source},parts:[...parts.values()],items,steps,tools:[],hardware:[]},buildAssemblyFlow(files,source.sourceSha256)));
}
