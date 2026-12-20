'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, FileUp, LoaderCircle, Blocks, ArrowRight } from 'lucide-react';
import { useLanguage, localizedHref } from '@/lib/i18n';
import { asset } from '@/lib/asset';
import { gunzipSync } from 'fflate';
import { fromFragment, readModel, StudioError, type Document } from '@/lib/studio/files';
import { makeGuide, type ImportedGuide } from '@/lib/studio/guide';
import { geometry } from '@/lib/ldraw/load-plan';
import { preloadTexture } from '@/lib/ldraw/textures';
import { GuideSession } from '../guide/GuideApp';
import LanguageSelect from '../LanguageSelect';
import Logo from '../Logo';
import Link from 'next/link';

async function openDocument(doc:Document,signal:AbortSignal){
  const response=await fetch(asset('/studio-parts.bin'),{signal});
  if(!response.ok)throw Error('Index');
  const index=JSON.parse(new TextDecoder().decode(gunzipSync(new Uint8Array(await response.arrayBuffer()))));
  const guide=await makeGuide(doc,index,geometry,signal);
  const textures=new Set(guide.plan.parts.flatMap(p=>p.meshes?.flatMap(m=>m.texture?[m.texture]:[])??[]));
  if(textures.size>128)throw new StudioError('模型过于复杂，请拆分子模型后再试。');
  await Promise.all([...textures].map(preloadTexture));
  return guide;
}

const sample: Document={name:'Signal',text:[
  '0 Signal','0 Author: LBricks','1 71 0 0 0 1 0 0 0 1 0 0 0 1 3031.dat','0 STEP',
  '1 2 0 -24 0 1 0 0 0 1 0 0 0 1 3003.dat','0 STEP',
  '1 14 0 -48 0 1 0 0 0 1 0 0 0 1 3003.dat','0 STEP',
  '1 4 0 -72 0 1 0 0 0 1 0 0 0 1 3003.dat'
].join('\r\n')};

export default function Studio(){
  const {t,locale}=useLanguage();
  const input=useRef<HTMLInputElement>(null);
  const task=useRef<AbortController|null>(null);
  const [busy,setBusy]=useState(false);
  const [drag,setDrag]=useState(false);
  const [error,setError]=useState<StudioError>();
  const [guide,setGuide]=useState<ImportedGuide>();
  async function load(read:()=>Promise<Document>){
    task.current?.abort();
    const controller=new AbortController();
    task.current=controller;
    setGuide(undefined);setError(undefined);setBusy(true);
    try {
      const doc=await read();
      controller.signal.throwIfAborted();
      const result=await openDocument(doc,controller.signal);
      if(!controller.signal.aborted)setGuide(result);
    } catch(e) {
      if(!controller.signal.aborted){
        setError(e instanceof StudioError?e:new StudioError('无法读取模型，请检查文件和网络后重试。'));
        controller.abort();
      }
    } finally {if(task.current===controller)setBusy(false);}
  }
  useEffect(()=>{
    function sync(){
      if(location.hash.startsWith('#v1='))void load(()=>fromFragment(location.hash));
      else {task.current?.abort();setGuide(undefined);setError(undefined);setBusy(false);}
    }
    sync();
    window.addEventListener('hashchange',sync);
    return ()=>{task.current?.abort();window.removeEventListener('hashchange',sync);};
  },[]);
  function start(file?:File){
    if (location.hash)history.replaceState(null,'',location.pathname+location.search);
    void load(()=>file?readModel(file):Promise.resolve(sample));
  }
  if(guide)return <GuideSession key={guide.plan.spec.slug} plan={guide.plan} imported={guide}/>;
  return <div className="site brick-home studio-site">
    <header className="site-head"><div className="home-container studio-head"><Logo/><LanguageSelect/></div></header>
    <main className="studio-main">
      <Link href={localizedHref('/',locale)}><ArrowLeft size={16}/>{t("套装目录")}</Link>
      <h1>{t("导入模型")}</h1>
      <p>{t("在 BrickLink Studio 选择 File → Export As → LDraw，然后打开导出的文件。")}</p>
      <input type="file" ref={input} hidden accept=".mpd,.ldr,.io,.lbricks" onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file)start(file);
      }}/>
      <button type="button" className={'studio-drop'+(drag?' over':'')} disabled={busy} aria-label={t("选择文件或拖到这里")}
        onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)}
        onDrop={e=>{e.preventDefault();setDrag(false);const file=e.dataTransfer.files[0];if(file&&!busy)start(file);}}
        onClick={()=>input.current?.click()}>
        {busy?<LoaderCircle className="studio-spin" size={32}/>:<FileUp size={32}/>}
        <strong role="status">{busy?t("正在生成拼搭说明书…"):t("选择文件或拖到这里")}</strong>
        <span>.ldr · .mpd · .io · .lbricks &nbsp; / &nbsp; 8 MB</span>
      </button>
      {error&&<div role="alert" className="studio-notice">{t(error.message)} {error.info}</div>}
      <p>{t("模型在浏览器中处理，不上传原文件。支持未加密的 .io，特殊零件和印刷可能有差异。")}</p>
      <p>{t("保留原有步骤。没有分步时，按高度估算拼搭顺序。")}</p>
      <button type="button" className="studio-demo" disabled={busy} onClick={()=>start()}><Blocks size={20}/>{t("试用四步示例")}<ArrowRight size={18}/></button>
    </main>
  </div>;
}
