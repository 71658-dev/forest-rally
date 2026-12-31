// Hands the ground and the trees of the stages to Blender (tools/blender/light.py):
//   node tools/stage-export.mjs <folder>
// For each stage: <stage>.bin, the height of the ground every metre; for each stage and quality: <stage>.trees.bin and <stage>_s.trees.bin
// (fine and smooth quality have different numbers of trees), nine numbers a tree; and stages.json, which says what is where.
import { writeFile, mkdir } from 'node:fs/promises';
import { buildStage, STAGES, rng } from '../src/stage.js';
import { crowds, landmarks, trees, TREE, GROWN } from '../src/forest.js';

const out = process.argv[2]; if (!out) { console.error('node tools/stage-export.mjs <folder>'); process.exit(1); }
await mkdir(out, { recursive: true }); const all = {};
for (const id of Object.keys(STAGES)) {
  const st = buildStage(id), { x0, z0, nx, nz, D } = st.grid, w = Math.round((nx - 1) * D), h = Math.round((nz - 1) * D), H = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0, hint = -1; i < w; i++) H[j * w + i] = st.ground(x0 + i + .5, z0 + j + .5, hint); // in the middle of each square metre
  await writeFile(`${out}/${id}.bin`, H); all[id] = { x0, z0, w, h };
  for (const hq of [true, false]) { // the same steps as buildWorld in src/world.js
    const [, cz] = crowds(st), glades = landmarks(st, cz).flatMap(s => s.clear), [a, b] = trees({ st, hq, r: rng(st.def.seed * 7 + 1), cz, glades }), T = new Float32Array((a.length + b.length) * 9); let q = 0;
    for (const [l, size, from] of [[a, TREE, 0], [b, GROWN, TREE.length]]) for (const [x, y, z, yaw, H, B, k, , , so] of l) { T.set([x, y, z, yaw, H / size[k][0], B / size[k][1], from + k, so || 0, 0], q); q += 9; }
    await writeFile(`${out}/${id}${hq ? '' : '_s'}.trees.bin`, T); console.log(id, hq ? 'fine' : 'smooth', w, 'x', h, 'm,', T.length / 9, 'trees'); }
}
await writeFile(`${out}/stages.json`, JSON.stringify(all));
