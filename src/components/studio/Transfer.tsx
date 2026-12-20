'use client';
import { useRef, useState } from 'react';
import { Download, Share2, Copy, X, ExternalLink } from 'lucide-react';
import { useLanguage, localizedHref } from '@/lib/i18n';
import { fragment, packGuide } from '@/lib/studio/files';
import type { ImportedGuide } from '@/lib/studio/guide';
import { cabinLDraw } from '@/lib/studio/cabin';
import type { Plan } from '@/lib/types';
import { asset } from '@/lib/asset';

function save(bytes:BlobPart,name:string){
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
  const a=document.createElement('a');
  a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function StudioDownload({plan}:{plan:Plan}){
  const {t}=useLanguage();
  const source=plan.spec.provenance;
  const url=source?.modelUrl;
  const ext=url?new URL(url).pathname.split('.').pop(): 'ldr';
  return <section className="studio-download">
    {url?<a className="guide-review-button" href={url} target="_blank" rel="noopener noreferrer">
      <Download size={18}/><span>{t("下载 Studio 可编辑模型")}</span><b>.{ext}</b>
    </a>:<button className="guide-review-button" type="button" onClick={()=>save(cabinLDraw(),'LBricks-Cabin.ldr')}>
      <Download size={18}/><span>{t("下载 Studio 可编辑模型")}</span><b>.ldr</b></button>}
    <p>{t("在 BrickLink Studio 用 File → Open 打开。")}</p>
    {source?<p><a href={source.sourceUrl} target="_blank" rel="noopener noreferrer">{t("LDraw 原文件")} <ExternalLink size={13}/></a> · {source.author} · {source.license}</p>:
      <p>{t("小屋使用近似配色和替代底板，省略装饰门把手。")}</p>}
  </section>;
}

export function Share({guide}:{guide:ImportedGuide}){
  const {t,locale}=useLanguage();
  const dialog=useRef<HTMLDialogElement>(null);
  const field=useRef<HTMLInputElement>(null);
  const [data,setData]=useState<{link:string;bytes:Uint8Array<ArrayBufferLike>}>();
  const [status,setStatus]=useState('');
  function open(){
    const bytes=packGuide(guide.doc);
    const hash=fragment(bytes);
    // A localhost link is unreachable from another device. Use the public viewer.
    const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
    const url=local?new URL('https://fishball0703.github.io/lbricks/'):new URL(location.pathname,location.origin);
    url.searchParams.set('studio','1');
    url.searchParams.set('lang',locale);
    setData({link:hash?url.href+hash:'',bytes});
    setStatus('');
    dialog.current?.showModal();
  }
  async function copy(){
    try {await navigator.clipboard.writeText(data!.link);setStatus('链接已复制');}
    catch {field.current?.focus();field.current?.select();setStatus('请选择并复制完整链接。');}
  }
  return <>
    <button className="guide-action" type="button" onClick={open}><Share2 size={16}/>{t("分享说明书")}</button>
    <dialog className="studio-share" ref={dialog} aria-labelledby="share-title">
      <button type="button" className="icon-btn" aria-label={t("关闭")} onClick={()=>dialog.current?.close()}><X size={18}/></button>
      <h2 id="share-title">{t("分享说明书")}</h2>
      <p>{t("链接和文件均包含模型文本、作者和注释。收到的人能查看和提取模型，请确认有权分享。")}</p>
      {data&&<>
        {data.link&&<div className="studio-copy">
          <input ref={field} aria-label={t("说明书链接")} value={data.link} readOnly onFocus={event=>event.target.select()}/>
          <button className="guide-action" type="button" onClick={copy}><Copy size={16}/>{t("复制链接")}</button>
        </div>}
        <div role="status">{status&&t(status)}</div>
        {(!data.link||data.link.length>8000)&&<p className="studio-notice">{t("链接过长，聊天软件可能截断。建议发送说明书文件。")}</p>}
        <button className="guide-review-button" type="button" onClick={()=>save(new Uint8Array(data.bytes),guide.doc.name+'.lbricks')}>
          <Download size={18}/><span>{t("保存说明书文件")}</span>.lbricks
        </button>
        <p>{t("收件人可在 LBricks 首页选择「导入模型」，打开该文件。")}</p>
      </>}
    </dialog>
  </>;
}

export function ImportedInfo({guide}:{guide:ImportedGuide}){
  const {t,locale}=useLanguage();
  return <section className="studio-download">
    <p>{guide.automatic?t("未找到分步信息，已按高度估算顺序。请在 Studio 核对后再用于实物拼搭。"):t("使用文件中的拼搭顺序，子模型单独展开。")}</p>
    {!!guide.unknown.length&&<p className="studio-notice">{t("以下颜色以灰色代替：{0}",guide.unknown.join(', '))}</p>}
    <div className="studio-links"><button className="guide-action" type="button" onClick={()=>save(guide.doc.text,guide.doc.name+(/^\s*0 FILE /im.test(guide.doc.text)?'.mpd':'.ldr'))}><Download size={16}/>{t("保存 LDraw")}</button>
    <a className="guide-action" href={asset(localizedHref('/?studio=1',locale))}>{t("导入其他模型")}</a></div>
  </section>;
}
