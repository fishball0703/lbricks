// Run against either the five-set starter or the full downloaded library.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { zipSync, strToU8 } from 'fflate';
import { openPack } from './share/archive.mjs';
import { studioIndex } from './share/studio-index.mjs';
import { makeGuide } from '../src/lib/studio/guide.ts';
import { readModel, fromFragment, packGuide, fragment } from '../src/lib/studio/files.ts';
import { cabinLDraw } from '../src/lib/studio/cabin.ts';
import { importLDrawPlan } from '../src/lib/ldraw/importer.ts';
import { decodeCoordinates } from '../src/lib/ldraw/coordinates.mjs';

const full=existsSync('release/library.brk')&&!process.argv.includes('--lite');
const pack=openPack(full?'release/library.brk':'release/starter.brk');
const legacy=new Map();
const index=studioIndex(pack,legacy);
const shape=async hash=>{
  const key='/ldraw/geometry/'+hash+'.json.gz';
  const raw=gunzipSync(legacy.get(key)??pack.get(key));
  return raw[0]===66?decodeCoordinates(raw,true):JSON.parse(raw);
};
const open=doc=>makeGuide(doc,index,shape);
const ref=(file,y=0,c=4)=>'1 '+c+' 0 '+y+' 0 1 0 0 0 1 0 0 0 1 '+file;
const part=ref('3001.dat');
const sample={name:'信号 / 🌳',text: ['0 FILE main.ldr','0 Author: Test',ref('child.ldr',0,14),'0 STEP',ref('3003.dat',-48),
  '0 FILE child.ldr',ref('3001.dat',0,16),'0 ROTSTEP 0 0 0 REL',ref('3001.dat',-24,2)].join('\r\n')};
const build=await open(sample);
assert.equal(build.automatic,false);
assert.equal(build.plan.items.length,3);
assert.equal(build.plan.steps.length,4);
assert.equal(build.plan.steps[0].assembly.depth,1);
assert.equal(build.plan.parts[0].color,index.colors['14']);
assert.equal(build.plan.parts[1].color,index.colors['2']);
assert.throws(()=>importLDrawPlan(sample.text,build.plan.spec.provenance,new Map()),/许可/);
const auto=await open({name:'Test',text:[ref('3001.dat',-24),part].join('\n')});
assert.equal(auto.automatic,true);
assert.equal(auto.plan.steps.length,2);
assert(auto.plan.items[0].final.pos[1]<auto.plan.items[1].final.pos[1]);
const raw=packGuide(sample);
assert.deepEqual(await fromFragment(fragment(raw)),sample);
assert.deepEqual(await readModel(new File([raw],'a.lbricks')),sample);
assert.equal(fragment(new Uint8Array(600000)),null);
await assert.rejects(fromFragment(fragment(raw).slice(0,-5)));
const studio=zipSync({'model.ldr':strToU8(sample.text),'preview.png':new Uint8Array(4)});
assert.equal((await readModel(new File([studio],'Test.io'))).text,sample.text);
await assert.rejects(readModel(new File(['Bad'],'Test.io')),/Export As/);
for (const bad of [ref('absent.dat'),'0 FILE self.ldr\n'+ref('self.ldr'),ref('3001.dat',Infinity),part.repeat(2000),'',Array(12002).fill(part).join('\n')]){
  await assert.rejects(open({name:'Bad',text:bad}));
}
if(full){
  const cabin=await open({name:'Cabin',text:cabinLDraw()});
  assert.equal(cabin.plan.steps.length,12);
  assert.equal(cabin.plan.items.length,49);
}
if(process.env.TREE_MPD){
  const tree=await readModel(new File([readFileSync(process.env.TREE_MPD)],'Tree House.mpd'));
  const treeGuide=await open(await fromFragment(fragment(packGuide(tree))));
  assert.deepEqual([treeGuide.plan.items.length,treeGuide.plan.steps.length],[2952,1397]);
}
console.log('Studio round trip passed:',Object.keys(index.parts).length,'part references');
