/** MPD model and licensed embedded DAT/flex sections share one name scope. */
export const normalizeName=(name:string)=>name.trim().replace(/\\/g,'/').toLowerCase();
export function referenceName(line:string){return normalizeName(line.trim().match(/^(?:\S+\s+){14}(.+)$/)?.[1]??'');}
export interface LDrawSection {name:string;text:string;geometry:boolean;author:string;license:string}
export function splitDocument(text:string,fallback='model.ldr') {
 const sections=new Map<string,LDrawSection>();let name=fallback,lines:string[]=[];let started=false;
 const finish=()=>{if(!started)return;const body=lines.join('\n');const key=normalizeName(name);if(sections.has(key))throw Error('Duplicate MPD section: '+name);const geometry=/\.dat$/i.test(name)||/^0 !LDRAW_ORG (?:Unofficial_)?(?:Part|Subpart|Primitive|Shortcut)(?:\s|$)/m.test(body)||/^0 !LDCAD CONTENT .*\[type=(?:path|spring)\]/m.test(body)||(/^\s*[34]\s/m.test(body)&&!/^\s*0 (?:STEP|ROTSTEP)(?:\s|$)/m.test(body));sections.set(key,{name,text:body,geometry,author:body.match(/^0 Author:\s*(.*)/m)?.[1]?.trim()??'',license:body.match(/^0 !LICENSE\s*(.*)/m)?.[1]?.trim()??''});};
 if(!/^\s*0 FILE /m.test(text))started=true;
 for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)) {const line=raw.trim();if(/^0 FILE /i.test(line)){finish();name=line.slice(7).trim();lines=[];started=true;}else if(/^0 NOFILE\b/.test(line)){finish();started=false;lines=[];}else if(started)lines.push(raw);}
 finish();
 // A generated path can refer to local LDR donor geometry, outside the build-step tree.
 const marked=new Set<string>();
 const mark=(key:string,depth=0)=>{if(marked.has(key))return;if(depth>64)throw Error('DAT depth');marked.add(key);const section=sections.get(key);if(!section)return;section.geometry=true;for(const line of section.text.split(/\r?\n/))if(/^\s*1\s/.test(line)){const ref=referenceName(line);if(sections.has(ref))mark(ref,depth+1);}};
 for(const [key,section] of sections)if(section.geometry)mark(key);
 return sections;
}
export function embeddedGeometry(text:string) {return new Map([...splitDocument(text)].filter(([,s])=>s.geometry).map(([n,s])=>[n,s.text]));}
