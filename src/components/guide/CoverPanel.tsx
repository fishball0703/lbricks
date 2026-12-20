'use client';

import { useLanguage } from '@/lib/i18n';
import type { Plan } from '@/lib/types';
import { modelName } from "@/lib/model-catalog";
import { BRAND } from '@/lib/brand';
import type { Progress } from '@/lib/store';
import type { ImportedGuide } from '@/lib/studio/guide';
import { StudioDownload, ImportedInfo } from '../studio/Transfer';
import { totals } from '@/lib/plan/contents';
import { IArrowRight, IGrid } from '../art/Icons';

export default function CoverPanel({ plan, imported, via, resume, onStart, onResume, onReview }: {
  plan: Plan;
  imported?: ImportedGuide;
  via: 'catalog' | 'ai' | 'guess' | 'scan';
  resume: Progress | null;
  onStart: () => void;
  onResume: () => void;
  onReview: () => void;
}) {
  const { t, locale } = useLanguage();
  const source = plan.spec.provenance;
  const count = totals(plan).panels;
  const previewOnly=source?.guideMode==='preview-only';
  const resumable = !previewOnly && resume && (resume.phase !== 'cover' || resume.step > 0) && resume.phase !== 'done';
  return <div className="pane cover" data-via={via}><div className="pane-scroll">
    <header className="pane-head"><p className="eyebrow">{imported ? "BrickLink Studio" : source ? t("LEGO 套装 · 拼搭指南") : t("{0} 原创 · 拼搭指南", t(BRAND.name))}</p><h1 className="product-name">{t(modelName(plan.spec.slug, plan.spec.name))}</h1><p className="product-variant">{t("转动模型，看清零件，让每一步都有方向。")}</p></header>
    <dl className="stats product-guide-stats">{!imported&&<><div><dt>{t("套装编号")}</dt><dd>{source ? plan.spec.slug?.split('-')[0] : t("原创设计")}</dd></div><div><dt>{source ? t("发行年份") : t("模型类型")}</dt><dd>{source?.year ?? t("原创积木")}</dd></div></>}<div><dt>{previewOnly?t("模型零件数"):t("教程零件数")}</dt><dd>{count.toLocaleString(locale)}<span> {t("块")}</span></dd></div><div><dt>{previewOnly?t("查看方式"):t("拼搭步骤")}</dt><dd>{previewOnly?t("成品预览"):<>{plan.steps.length}<span> {t("步")}</span></>}</dd></div></dl>
    {imported?<ImportedInfo guide={imported}/>:<StudioDownload plan={plan}/>}
    {!previewOnly&&<button type="button" className="guide-review-button" onClick={onReview}><IGrid className="od-icon"/><span>{t("查看全部 {0} 步", plan.steps.length)}</span><IArrowRight className="od-icon"/></button>}
    {!imported&&<section className="guide-preparation"><h2 className="section-title">{t("开始之前")}</h2><p>{t("准备一张平整的桌面，对照零件清单核对种类和数量。跟着步骤慢慢拼，随时可以旋转模型或重播。")}</p></section>}
  </div><div className="pane-foot"><button type="button" className="btn primary big" onClick={resumable ? onResume : onStart}><span>{resumable ? resume.phase === 'steps' ? t("继续第 {0} 步", resume.step + 1) : t("继续拼搭") : previewOnly?t("查看零件清单"):t("准备零件，开始拼搭")}</span><IArrowRight className="od-icon"/></button>{resumable && <div className="foot-row center"><button type="button" className="btn link" onClick={onStart}>{t("从头开始")}</button></div>}</div></div>;
}
