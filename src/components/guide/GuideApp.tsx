"use client";

import { useLanguage, localizedHref } from '@/lib/i18n';
import { quickView } from '@/lib/quick';
import { asset } from '@/lib/asset';
import { Suspense, lazy, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useMounted } from "@/lib/useMounted";
import type { Plan } from "@/lib/types";
import { guideStepDetail, guideStepTitle } from "@/lib/guide-copy";
import ModelPicker from "./ModelPicker";
import { CABIN_PLAN } from "@/lib/brickPlan";
import { loadLDrawPlan } from "@/lib/ldraw/load-plan";
import {installed} from '@/lib/ldraw/bundle';
import {ALL_MODEL_VARIANTS, modelName} from "@/lib/model-catalog";
const ModelVariants=lazy(()=>import("./ModelVariants"));
import { getPref, loadProgress, saveProgress, setPref, type Phase, type Progress } from "@/lib/store";
import StageView, { type StageHandle } from "../StageView";
import type { StageMode } from "@/engine/stage";
import LanguageSelect from '../LanguageSelect';
import { Wordmark } from "../Logo";
import type { ImportedGuide } from '@/lib/studio/guide';
import { Share } from '../studio/Transfer';
import { BRAND } from "@/lib/brand";
import { IArrowLeft, IGrid, IHelp, IPause, IPlay, IReplay, IRotate, ISound, ISoundOff } from "../art/Icons";
import CoverPanel from "./CoverPanel";
import PartsPanel from "./PartsPanel";
import StepPanel from "./StepPanel";
import DonePanel, { Confetti } from "./DonePanel";
import HelpSheet from "./HelpSheet";
import Overview from "./Overview";
import { PRODUCT_THEMES } from "@/lib/product-catalog";
import { playDone, playStep, setSound, soundOn } from "./sound";

// Keep Bygga's phase navigation and existing panels, with no furniture resolution or API calls.
const PHASES: Phase[] = ["cover", "parts", "steps", "done"];
interface Navigation { total:number; phase: Phase; step: number; dir: number; maxStep: number; reached: number }
type Action = { type: "next" | "back" | "restart" } | { type:"goto"; phase:Phase; step?:number };
const initial: Navigation = { total:12, phase:"cover", step:0, dir:1, maxStep:0, reached:0 };
function reduce(n:Navigation,a:Action):Navigation {
  if(a.type==='restart')return {...initial,total:n.total,phase:'parts',reached:1};
  let phase=n.phase, step=n.step, dir=1;
  if(a.type==='goto'){phase=a.phase;step=Math.max(0,Math.min(n.total-1,a.step??n.step));dir=step>=n.step?1:-1;}
  if(a.type==='next'){
    if(phase==='cover')phase='parts';else if(phase==='parts'){phase='steps';step=0;}
    else if(phase==='steps'){if(step<n.total-1)step++;else phase='done';}
  }
  if(a.type==='back'){
    dir=-1;
    if(phase==='parts')phase='cover';else if(phase==='steps'){if(step>0)step--;else phase='parts';}
    else if(phase==='done'){phase='steps';step=n.total-1;}
  }
  return {total:n.total,phase,step,dir,maxStep:Math.max(n.maxStep,step),reached:Math.max(n.reached,PHASES.indexOf(phase))};
}

export default function GuideApp({modelId}:{modelId:string}) {
  const { t, locale } = useLanguage();
  const [loaded,setLoaded]=useState<{plan:Plan}|null>(null);
  const [failed, setFailed] = useState(false);
  const known = modelId === "little-cabin" || ALL_MODEL_VARIANTS.some(model => model.id === modelId);
  const loadError = !known ? t("没有这个模型，请从模型列表选择。") : failed
    ? t(installed(modelId) ? "模型资源载入失败，请刷新后重试。" : "这款模型需要完整模型库。将 library.brk 放入 release 文件夹，重启后即可拼搭。")
    : "";
  useEffect(()=>{
    let alive=true;
    const abort=new AbortController();
    const id=modelId;
    const load=async()=>{
      if (!known) return null;
      if(installed(id)) void import('@/engine/stage').catch(()=>{});
      if(id==='little-cabin')return CABIN_PLAN;
      return loadLDrawPlan(id,abort.signal);
    };
    load().then(plan=>{if (alive && plan) setLoaded({plan});}).catch(error=>{if(alive){quickView()?.close(id);console.error(error);setFailed(true);}});
    return()=>{alive=false;abort.abort();};
  },[modelId, known]);
  const selected=ALL_MODEL_VARIANTS.find(v=>v.id===modelId);
  if(!loaded)return <main className="model-load guide-loading" role="status"><p>{t(BRAND.name)}</p>{!loadError&&selected&&
    // eslint-disable-next-line @next/next/no-img-element
    <img src={asset(`/thumbs/${ALL_MODEL_VARIANTS.find(m=>m.groupNumber===selected.groupNumber)?.id}.avif`)} alt="" width="280" height="202"/>}<h1>{loadError||t("正在准备积木模型…")}</h1>{loadError&&<Link className="btn primary" href={localizedHref("/", locale)}>{t("返回模型首页")}</Link>}</main>;
  return <GuideSession key={loaded.plan.spec.slug} plan={loaded.plan}/>;
}
export function GuideSession({plan,imported}:{plan:Plan;imported?:ImportedGuide}) {
  const { t, locale } = useLanguage();
  const total=plan.steps.length,slug=plan.spec.slug!;
  const name = t(modelName(slug, plan.spec.name));
  const previewOnly=plan.spec.provenance?.guideMode==='preview-only';
  const [nav,dispatch]=useReducer(reduce,{...initial,total});
  const {phase,step,dir,maxStep,reached}=nav;
  const [resume,setResume]=useState<Progress|null>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState(false);
  const [help,setHelp]=useState(false);
  const [overview,setOverview]=useState(false);
  const [picker,setPicker]=useState(false);
  const [missing,setMissing]=useState<Set<string>>(new Set());
  const [hl,setHl]=useState<string[]|null>(null);
  const [hover3d,setHover3d]=useState<string|null>(null);
  const [layoutRefs,setLayoutRefs]=useState<string[]>(()=>plan.parts.filter(p=>!p.extra).slice(0,12).map(p=>p.id));
  const staticStep=phase==='steps'&&!!plan.steps[step].assemblyAudit&&!plan.steps[step].assemblyAudit!.actions.some(a=>a.status==='verified');
  const [paused,setPaused]=useState(false);
  const [slow,setSlow]=useState(false);
  const [moved,setMoved]=useState(false);
  const [colored,setColored]=useState(true);
  const [sound,setSoundState]=useState(false);
  const [preview,setPreview]=useState(false);
  const stage=useRef<StageHandle|null>(null);
  const pausedRef=useRef(false);

  const mounted=useMounted();
  const [restored,setRestored]=useState(false);
  if(mounted&&!restored){
    setRestored(true);
    const progress=loadProgress(slug);
    setResume(progress);setMissing(new Set(progress?.missing??[]));
    setSoundState(soundOn());
    setColored(getPref('color-material-v2',true));
  }
  useEffect(()=>{
    if(phase==='cover')return;
    saveProgress({slug,name:plan.spec.name,variant:plan.spec.variant,phase,step,steps:total,tools:[],parts:[],missing:[...missing],updatedAt:Date.now()});
  },[phase,step,missing,plan,slug,total]);
  const [previousNav,setPreviousNav]=useState(nav);
  if(previousNav.phase!==phase||previousNav.step!==step){
    setPreviousNav(nav);setHl(null);setHover3d(null);setMoved(false);setPreview(false);setPaused(false);
  }
  useEffect(()=>{document.title=phase==='steps'?t("第 {0} / {1} 步，{2} | {3}", step+1, total, name, t(BRAND.name)):`${name} | ${t(BRAND.name)}`;},[phase,step,total,name,t]);

  const next=useCallback(()=>{
    if(phase==='steps'){if(step===total-1)playDone();else playStep();}
    dispatch({type:'next'});
  },[phase,step,total]);
  const back=useCallback(()=>{if(phase==='parts')setResume(loadProgress(slug));dispatch({type:'back'});},[phase,slug]);
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      const t=e.target as HTMLElement;
      if(document.querySelector('dialog[open]')||help||overview||picker||e.metaKey||e.ctrlKey||e.altKey||e.repeat||t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable)return;
      if(phase!=='steps')return;
      if(e.key==='ArrowRight'||((e.key===' '||e.key==='Enter')&&t.tagName!=='BUTTON'&&t.tagName!=='A')){e.preventDefault();next();}
      else if(e.key==='ArrowLeft'){e.preventDefault();back();}
      else if(e.key.toLowerCase()==='r')stage.current?.replay();
      else if(e.key.toLowerCase()==='o')setOverview(true);
      else if(e.key==='?')setHelp(true);
    };
    window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);
  },[phase,help,overview,picker,next,back]);
  useEffect(()=>{
    const onVisibility=()=>{if(document.hidden){pausedRef.current=paused;setPaused(true);}else setPaused(pausedRef.current);};
    document.addEventListener('visibilitychange',onVisibility);return()=>document.removeEventListener('visibilitychange',onVisibility);
  },[paused]);
  // Add keyboard containment and focus return to Bygga's modal overlays.
  useEffect(()=>{
    if(!help&&!overview&&!picker)return;
    const previous=document.activeElement as HTMLElement|null;
    const overlay=document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable=()=>Array.from(overlay?.querySelectorAll<HTMLElement>('button,a[href],input,select,summary,[tabindex="0"]')??[]).filter(el=>!el.hasAttribute('disabled')&&el.getClientRects().length>0);
    focusable()[0]?.focus();
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){setHelp(false);setOverview(false);setPicker(false);}
      if(e.key!=='Tab')return;
      const all=focusable(),first=all[0],last=all[all.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
    };
    document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);previous?.focus();};
  },[help,overview,picker]);

  const mode:StageMode=useMemo(()=>{
    if(preview||phase==='cover'||phase==='done')return {kind:'assembled',turntable:false,dims:phase==='cover'};
    if(phase==='parts')return {kind:'layout',refs:layoutRefs};
    return {kind:'step',index:step};
  },[phase,step,preview,layoutRefs]);
  const highlight=hl??(hover3d?[hover3d]:null);
  const chooseColor=(v:boolean)=>{setColored(v);setPref('color-material-v2',v);};

  const product = ALL_MODEL_VARIANTS.find(model => model.id === slug);
  const theme = PRODUCT_THEMES.find(item => item.id === product?.category);
  const catalogHref = imported ? '/?studio=1' : theme ? `/?category=${theme.id}#models` : '/#original';
  const viewLabel = preview ? t("成品对照") : phase === 'cover' || phase === 'done' ? t("成品预览") : phase === 'parts' ? t("零件平铺") : t("{0}第 {1} 步 / 共 {2} 步", plan.steps[step].assembly?.depth ? t("子组件拼搭 · ") : "", step + 1, total);

  return <MotionConfig reducedMotion="user"><div className="guide catalog-guide" data-phase={phase}>
    <a className="guide-skip" href="#guide-workspace" onClick={e=>{e.preventDefault();document.getElementById("guide-workspace")?.focus();}}>{t("跳到拼搭工作台")}</a>
    <header className="topbar">
      <Link href={localizedHref("/", locale)} className="guide-brand" aria-label={t(BRAND.homeLabel)}><Wordmark/></Link>
      <Link href={localizedHref("/#models", locale)} className="guide-back"><IArrowLeft className="od-icon"/><span>{t("套装目录")}</span></Link>
      <div className="tb-actions">
        <LanguageSelect />
        {imported?<Share guide={imported}/>:<button type="button" className="guide-action" onClick={()=>setPicker(true)}>{t("切换模型")}</button>}
        <button type="button" className="icon-btn" onClick={()=>setHelp(true)} aria-label={t("使用指南")}><IHelp className="od-icon"/></button>
      </div>
    </header>
    <div className="guide-context"><nav className="guide-breadcrumb" aria-label={t("当前位置")}><Link href={localizedHref(catalogHref, locale)}>{imported ? "Studio" : theme ? t(theme.label) : t("原创模型")}</Link><span aria-hidden="true">/</span><strong>{name}</strong></nav><span className="guide-product-id">{imported ? "Studio" : plan.spec.provenance ? `LEGO ${slug.split('-')[0]}` : `${BRAND.latin} ORIGINAL`}<span>{t("拼搭指南")}</span></span></div>
    <div className="guide-progressbar"><Stepper previewOnly={previewOnly} phase={phase} step={step} total={total} reached={reached} onJump={p=>{if(p==='cover')setResume(loadProgress(slug));dispatch({type:'goto',phase:p});}}/><div className="guide-progress-actions">{!previewOnly&&<button type="button" className="guide-action" onClick={()=>setOverview(true)}><IGrid className="od-icon"/><span>{t("全部步骤")}</span></button>}<button type="button" className="icon-btn" onClick={()=>{setSound(!sound);setSoundState(!sound);}} aria-pressed={sound} aria-label={sound?t("关闭提示音"):t("开启提示音")}>{sound?<ISound className="od-icon"/>:<ISoundOff className="od-icon"/>}</button></div></div>
    <Suspense fallback={null}><ModelVariants modelId={slug} setNumber={plan.spec.provenance?.setNumber??slug.split("-")[0]}/></Suspense>
    <main className="guide-main" id="guide-workspace" tabIndex={-1}>
      <section className="sheet" aria-label={t("积木拼装图")}>
        <div className="viewer-heading"><span className="viewer-label">{viewLabel}</span><div className="brick-modes" role="group" aria-label={t("模型显示方式")}><button type="button" className={'chip'+(colored?' on':'')} aria-pressed={colored} onClick={()=>chooseColor(true)}>{t("彩色")}</button><button type="button" className={'chip'+(!colored?' on':'')} aria-pressed={!colored} onClick={()=>chooseColor(false)}>{t("线稿")}</button></div></div>
        <div className="stage-viewport">
          <StageView plan={plan} mode={mode} highlight={highlight} colored={colored} paused={paused} speed={slow ? 0.5 : 1} options={{callout:false,interactive:true,loop:false}} onReady={h=>{stage.current=h;setReady(true);}} onHover={setHover3d} onUserView={setMoved} onError={()=>{quickView()?.close(slug);setError(true);}}/>
          {!ready&&!error&&<div className="brick-loading" role="status">{t("正在准备三维模型…")}</div>}
          {error&&<div className="brick-loading brick-error" role="alert">{t("三维画面暂时无法载入。")}<br/>{t("请使用支持 WebGL 的浏览器刷新重试。")}</div>}
          {phase==='parts'&&ready&&!error&&layoutRefs.length===0&&<div className="parts-view-empty" role="status">{t("没有匹配的零件，清空搜索可查看全部。")}</div>}
          {phase==='steps'&&!preview&&<div className="viewer-step-badge" aria-hidden="true"><span>{t("本步")}</span><strong>{String(step+1).padStart(2,'0')}</strong></div>}
        </div>
        <div className="viewer-tools">
          {phase==='steps'&&<div className="stage-ctl" role="group" aria-label={t("步骤播放控制")}>
            <button type="button" className="icon-btn" disabled={!ready||error} onClick={()=>{stage.current?.replay();setPaused(false);}} aria-label={staticStep?t("重新定位本步"):t("重播本步")}><IReplay className="od-icon"/></button>
            <button type="button" className="icon-btn" disabled={!ready||error||staticStep} onClick={()=>setPaused(p=>!p)} aria-label={paused?t("播放动画"):t("暂停动画")}>{paused?<IPlay className="od-icon"/>:<IPause className="od-icon"/>}</button>
            <button type="button" className={'pill-btn'+(slow?' on':'')} aria-pressed={slow} disabled={staticStep} onClick={()=>setSlow(!slow)}>{t("慢速")}</button>
            <button type="button" className={'pill-btn'+(preview?' on':'')} aria-pressed={preview} onClick={()=>setPreview(!preview)}>{preview?t("返回本步"):t("看成品")}</button>
          </div>}
          <div className="brick-zoom" role="group" aria-label={t("模型视角")}><button type="button" className="icon-btn" disabled={!ready||error} aria-label={t("放大模型")} onClick={()=>stage.current?.zoom(.82)}>+</button><button type="button" className="icon-btn" disabled={!ready||error} aria-label={t("缩小模型")} onClick={()=>stage.current?.zoom(1.22)}>−</button><button type="button" className="icon-btn" disabled={!ready||error} aria-label={t("恢复默认视角")} onClick={()=>stage.current?.resetView()}><IRotate className="od-icon"/></button></div>
        </div>
        <p className="viewer-hint">{phase==='parts'?t("图中显示本页 {0} 种零件。搜索或翻页可查看其余零件，实际数量见清单。", layoutRefs.length):phase==='steps'&&step===0&&!moved?t("拖动模型，换个角度看清零件的装入方向。"):t("拖动旋转 · 滚轮或双指缩放")}</p>
      </section>
      <aside className="panel" aria-label={t("拼装指导")}><AnimatePresence mode="wait" initial={false}><motion.div key={phase} className="panel-inner" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{duration:.24,ease:[.22,1,.36,1]}}>
        {phase==='cover'&&<CoverPanel imported={imported} plan={plan} via="catalog" resume={resume} onStart={()=>{setMissing(new Set());dispatch({type:'restart'});}} onResume={()=>{if(resume)dispatch({type:'goto',phase:resume.phase==='steps'?'steps':'parts',step:resume.step});}} onReview={()=>setOverview(true)}/>}
        {phase==='parts'&&<PartsPanel plan={plan} onVisiblePartsChange={setLayoutRefs} missing={missing} onToggle={id=>setMissing(s=>{const n=new Set(s);if(n.has(id))n.delete(id);else n.add(id);return n;})} previewOnly={previewOnly} onNext={previewOnly?()=>dispatch({type:"goto",phase:"cover"}):next} onBack={back} onHover={setHl} onMissingHelp={()=>setHelp(true)}/>}
        {phase==='steps'&&<StepPanel plan={plan} index={step} dir={dir} onNext={next} onBack={back} onHover={setHl} onInspectStep={n=>dispatch({type:'goto',phase:'steps',step:n})}/>}
        {phase==='done'&&<DonePanel plan={plan} onReview={back} onRestart={()=>{setMissing(new Set());dispatch({type:'restart'});}}/>}
      </motion.div></AnimatePresence></aside>
    </main>
    {phase==='done'&&<Confetti/>}
    <p className="sr-only" aria-live="polite">{phase==='steps'?t("第{0}步，共{1}步。{2}。{3}", step+1, total, guideStepTitle(plan, plan.steps[step], t), guideStepDetail(plan.steps[step], t)??''):phase==='done'?t("模型完成了。"):''}</p>
    <AnimatePresence>{picker&&<ModelPicker id={slug} onClose={()=>setPicker(false)}/>}</AnimatePresence>
    <AnimatePresence>{help&&<HelpSheet onClose={()=>setHelp(false)}/>}</AnimatePresence>
    <AnimatePresence>{overview&&<Overview plan={plan} current={step} doneUpTo={maxStep} onPick={i=>{setOverview(false);dispatch({type:'goto',phase:'steps',step:i});}} onClose={()=>setOverview(false)}/>}</AnimatePresence>
  </div></MotionConfig>;
}

// The original Bygga stepper, with the tool-free brick flow and Chinese labels.
function Stepper({phase,step,total,reached,onJump,previewOnly=false}:{previewOnly?:boolean;phase:Phase;step:number;total:number;reached:number;onJump:(p:Phase)=>void}) {
  const { t } = useLanguage();
  const items:{id:Phase;label:string}[]=[{id:'cover',label:t("套装介绍")},{id:'parts',label:t("准备零件")},{id:'steps',label:t("分步拼搭")},{id:'done',label:t("完成")}];
  const cur=PHASES.indexOf(phase);
  return <nav className="stepper" aria-label={t("拼搭进度")}>{items.filter(it=>!previewOnly||it.id==='cover'||it.id==='parts').map(it=>{
    const idx=PHASES.indexOf(it.id),state=idx<cur?'done':idx===cur?'now':'next',can=idx<=reached&&idx!==cur&&it.id!=='done',building=it.id==='steps'&&phase==='steps';
    return <button key={it.id} className={'stp '+state} disabled={!can} onClick={()=>onJump(it.id)} aria-current={state==='now'?'step':undefined}><span>{it.label}</span>{building&&<span className="stp-n">{step+1}/{total}</span>}{state==='now'&&<span className="stp-line" aria-hidden="true"><motion.i initial={false} animate={{scaleX:building?(step+1)/total:1}} transition={{type:'spring',stiffness:160,damping:26}}/></span>}</button>;
  })}</nav>;
}
