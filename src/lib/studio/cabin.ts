import {PARTS} from '../../data/cabin-data';

// The original teaching model uses a non-standard 10x10 base and stylised
// colours. Substitute three plates, with their top surface at y = 0.
const colors:Record<string,number>={grass:378,sand:19,cream:226,teal:3,blue:212,roof:320,chimney:15,leaf:2,flower:14};
const parts:Record<string,number>={'1x1':3005,'1x2':3004,'1x3':3622,'1x4':3010,'1x6':3009,'2x2':3003,'2x8':3007};
const plates:Record<string,number>={'1x1':3024,'2x2':3022,'6x6':3958,'2x8':3034};
export function cabinLDraw(){
  const lines=['0 Woodland Cabin - Studio edition','0 Author: LBricks','0 // Approximate palette and base. No decorative knob.',
    '1 378 -60 0 0 0 0 1 0 1 0 -1 0 0 3030.dat','1 378 0 0 0 0 0 1 0 1 0 -1 0 0 3832.dat','1 378 60 0 0 0 0 1 0 1 0 -1 0 0 3030.dat'];
  let step=0;
  for(const p of PARTS.slice(1)){
    if(p.step!==step){step=p.step;lines.push('0 STEP');}
    const id=(p.h<.5?plates:parts)[Math.min(p.w,p.d)+'x'+Math.max(p.w,p.d)];
    const m=p.w<p.d?'0 0 1 0 1 0 -1 0 0':'1 0 0 0 1 0 0 0 1';
    lines.push([1,colors[p.color],(p.x+p.w/2)*20,Math.round((.32-p.y-p.h)*20),-(p.z+p.d/2)*20,m,id+'.dat'].join(' '));
  }
  return lines.join('\r\n')+'\r\n';
}
