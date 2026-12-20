import {unpack} from './unpack.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { openPack } from './archive.mjs';
import { creditArtifacts } from './credits.mjs';

const root = 'release/pages';
const lib = openPack(process.argv.includes('--lite') ? 'release/starter.brk' : 'release/library.brk');
const catalog = JSON.parse(readFileSync('src/data/model-catalog.json'));
const report = JSON.parse(readFileSync(root + '/omr/import-report.json'));
const recordedCredits = new Map(report.entries.flatMap(entry => entry.models.map(model => [model.id, model])));
const happyPlants = recordedCredits.get('10349-1');
assert.equal(happyPlants.author, 'Chris Böhnke [KnightOfTarenta]');
assert.match(happyPlants.license, /CC BY 4\.0/);
const expectedCredits = creditArtifacts(catalog, JSON.parse(JSON.stringify(report)));
assert.ok(readFileSync(root + '/ldraw/ATTRIBUTION.md', 'utf8') === expectedCredits.attribution, 'Model credit Markdown is out of date');
const creditsPage = readFileSync(root + '/ldraw/ATTRIBUTION.html', 'utf8').replace(/<meta name="brickly-pack" content="[^"]+">/, '');
assert.ok(creditsPage === expectedCredits.page, 'Model credit page is out of date');

const studio=JSON.parse(gunzipSync(readFileSync(root+'/studio-parts.bin')));
for(const hash of new Set(Object.values(studio.parts))) {
  assert.match(hash,/^[a-f0-9]{64}$/);
  const path='/ldraw/geometry/'+hash+'.json.gz';
  const frame=readFileSync(root+path);
  if(lib.files[path]) assert.ok(frame.equals(lib.get(path)));
  else assert.ok(JSON.parse(gunzipSync(frame)).meshes.length);
}

const seen = new Set();
let checked = 0;
for (const [id,keys] of Object.entries(lib.models)) {
  const quick = readFileSync(root+'/quick/'+id+'.bin');
  const {xyz,rgb}=unpack(Uint8Array.from(gunzipSync(quick)).buffer);
  assert.ok(xyz.length>0&&xyz.length===rgb.length&&xyz.length%9===0&&xyz.every(Number.isFinite),id);
  const bundle = readFileSync(root + '/bundle/' + id + '.bin');
  let offset = 0;
  for (const key of keys) {
    const size = bundle.readUInt32LE(offset);
    offset += 4;
    const frame = bundle.subarray(offset,offset+size);
    offset += size;
    if (frame[0] !== 123) {
      assert.ok(frame.equals(lib.get(key)),key);
    } else {
      const {base, colors} = JSON.parse(frame);
      const path = '/ldraw/geometry/' + base + '.json.gz';
      if (!seen.has(path)) {
        assert.ok(readFileSync(root+path).equals(lib.get(path)),path);
        seen.add(path);
      }
      if (!colors) assert.equal(path,key);
      else if (!seen.has(key)) {
        const data = JSON.parse(gunzipSync(lib.get(path)));
        data.color=colors.at(-1);
        data.meshes.forEach((mesh,i)=>{ mesh.color=colors[i]; });
        assert.equal(JSON.stringify(data)===gunzipSync(lib.get(key)).toString(),true,key);
        seen.add(key);
      }
    }
    if (key === '/ldraw/compiled/' + id + '.json.gz') {
      const plan = JSON.parse(gunzipSync(frame));
      assert.match(plan.spec.provenance.modelUrl,/^https:\/\/library\.ldraw\.org\/media\/omr_models\/.+\.(mpd|ldr)(\?|$)/i);
      assert.equal(plan.spec.provenance.modelUrl,recordedCredits.get(id)?.modelUrl);
      for(const part of plan.parts)assert.ok(studio.parts[part.ldraw.file]);
      assert.equal(recordedCredits.get(id)?.author, plan.spec.provenance.author, 'Incorrect model author: ' + id);
    }
    checked++;
  }
  assert.equal(offset,bundle.length);
}
for (const key of Object.keys(lib.files)) if (key.startsWith('/ldraw/textures/') || key.startsWith('/quick/'))
  assert.ok(readFileSync(root+key).equals(lib.get(key)),key);
console.log('PASS',Object.keys(lib.models).length,'models,',checked,'frames, interactive previews and textures');
