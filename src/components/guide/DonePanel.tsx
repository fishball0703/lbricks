"use client";
import { useLanguage } from '@/lib/i18n';
import { motion } from "motion/react";
import type { Plan } from "@/lib/types";
import { totals } from "@/lib/plan/contents";
import { IArrowLeft, IArrowRight, ICheck } from "../art/Icons";

export default function DonePanel({plan,onReview,onRestart}:{plan:Plan;onReview:()=>void;onRestart:()=>void}) {
  const { t } = useLanguage();
 const counts=totals(plan);
 return <div className="pane done"><div className="pane-scroll">
  <motion.div className="done-hero" initial={{scale:.6,opacity:0}} animate={{scale:1,opacity:1}} transition={{type:'spring',stiffness:260,damping:16,delay:.1}}><span className="done-check"><ICheck size={40}/></span></motion.div>
  <motion.h2 className="done-title" initial={{y:16,opacity:0}} animate={{y:0,opacity:1}} transition={{delay:.25,duration:.5,ease:[.22,1,.36,1]}}>{plan.spec.slug === "little-cabin" ? t("小屋落成了。") : t("模型拼好了。")}</motion.h2>
  <motion.p className="sub center" initial={{opacity:0}} animate={{opacity:1}} transition={{delay:.4}}>{t("每一块，都找到了自己的位置。")}</motion.p>
  <motion.dl className="stats" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:.5}}><div><dt>{t(plan.spec.slug?.startsWith("studio-")?"模型类型":"套装编号")}</dt><dd>{plan.spec.slug?.startsWith("studio-")?"Studio":plan.spec.provenance ? plan.spec.slug?.split("-")[0] : t("原创")}</dd></div><div><dt>{t("完成步骤")}</dt><dd>{plan.steps.length} / {plan.steps.length}</dd></div><div><dt>{t("积木零件")}</dt><dd>{counts.panels} {t("块")}</dd></div></motion.dl>
  <h3 className="section-title">{t("最后，再看一圈")}</h3><ul className="after"><li><ICheck size={16} strokeWidth={2.6}/> {t("核对零件朝向和各个连接位置。")}</li><li><ICheck size={16} strokeWidth={2.6}/> {t("从任意角度旋转，回看你刚搭好的小世界。")}</li></ul>
 </div><div className="pane-foot"><button className="btn round" onClick={onReview} aria-label={t("回看最后一步")}><IArrowLeft/></button><button className="btn primary big" onClick={onRestart}><span>{t("重新拼搭")}</span><IArrowRight/></button></div></div>;
}

const PIECES = ["brick"];
export function Confetti() {
  const bits = Array.from({ length: 36 }, (_, i) => i);
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((i) => {
        const left = (i * 37) % 100;
        const delay = (i % 9) * 0.09;
        const dur = 1.8 + ((i * 13) % 10) / 10;
        const rot = ((i * 71) % 360) - 180;
        const kind = PIECES[i % PIECES.length];
        const yellow = i % 4 === 0;
        return (
          <motion.span
            key={i}
            className="bit"
            style={{ left: `${left}%` }}
            initial={{ y: -40, rotate: 0, opacity: 0 }}
            animate={{ y: "110vh", rotate: rot * 3, opacity: [0, 1, 1, 0] }}
            transition={{ duration: dur, delay, ease: [0.25, 0.1, 0.4, 1] }}
          >
            <Bit kind={kind} yellow={yellow} />
          </motion.span>
        );
      })}
    </div>
  );
}

function Bit({yellow}:{kind:string;yellow:boolean}) {
 const fill=yellow?'var(--accent)':'#fff';
 return <svg width="24" height="19" viewBox="0 0 24 19"><path d="M3 6h18v11H3Z" fill={fill} stroke="var(--ink)" strokeWidth="1.5"/><rect x="6" y="2" width="4" height="4" rx="1" fill={fill} stroke="var(--ink)" strokeWidth="1.2"/><rect x="14" y="2" width="4" height="4" rx="1" fill={fill} stroke="var(--ink)" strokeWidth="1.2"/></svg>;
}
