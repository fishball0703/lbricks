import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

// One reusable shape per part. Prefer an opaque, plain reference colour.
// Never use names supplied by a visitor to construct asset paths.
export function studioIndex(pack, inline = new Map()) {
  const parts = Object.create(null), colors = Object.create(null);
  const rank = new Map(), legacy = new Map();
  for (const [path] of Object.values(pack.models)) {
    const plan = JSON.parse(gunzipSync(pack.get(path)));
    for (const part of plan.parts) {
      if (!part.ldraw) continue;
      const {file, color} = part.ldraw;
      colors[color] = part.color;
      if (!part.meshAsset) {
        if (part.meshes && !legacy.has(file)) legacy.set(file, part);
        continue;
      }
      const score = ['4','1','14','2'].includes(color) ? 2 :
        ['0','15','7','71','72'].includes(color) ? 1 : 0;
      if ((rank.get(file) ?? -1) >= score) continue;
      rank.set(file,score);
      parts[file] = part.meshAsset;
    }
  }
  // Early packs stored meshes inside the plan instead of a separate file.
  for (const [file, {name, size, color, ldraw, meshes}] of legacy) {
    if (parts[file]) continue;
    const bytes=gzipSync(JSON.stringify({name,size,color,center:ldraw.center,meshes}));
    const hash=createHash('sha256').update(bytes).digest('hex');
    parts[file]=hash;
    inline.set('/ldraw/geometry/'+hash+'.json.gz',bytes);
  }
  return {parts, colors};
}

export function encodeIndex(index) {
  return gzipSync(JSON.stringify(index), {level: 9});
}
