// Opens the car of the game (src/car.json) for Blender, and puts back what tools/blender/car.py has worked out. Needs the meshoptimizer package.
//   node tools/car-model.mjs unpack <folder>     writes the numbers of every part as plain files
//   node tools/car-model.mjs pack <folder>       takes <part>.occ from there: how hidden each point is, 0 to 255. Nothing else about the model changes.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
const { MeshoptDecoder: D, MeshoptEncoder: E } = await import(pathToFileURL(createRequire(path.join(process.cwd(), 'x.js')).resolve('meshoptimizer')).href); await D.ready; await E.ready;
const [what, dir] = process.argv.slice(2), file = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/car.json');
const b = Buffer.from(JSON.parse(fs.readFileSync(file)).join(''), 'base64'), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), X = 'EXT_meshopt_compression';
const packed = v => { const e = v.extensions[X], o = e.byteOffset || 0; return bin.subarray(o, o + e.byteLength); }, open = v => { const e = v.extensions[X], out = new Uint8Array(e.count * e.byteStride); D.decodeGltfBuffer(out, e.count, e.byteStride, packed(v), e.mode, e.filter); return out; };
const KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, parts = j.nodes.map(o => [o, j.meshes[o.mesh].primitives[0]]);

if (what === 'unpack') {
  fs.mkdirSync(dir, { recursive: true }); const man = {}, seen = new Map();
  for (const [o, p] of parts) { man[o.name] = o.translation ? { t: o.translation } : {}; for (const [k, i] of [...Object.entries(p.attributes), ['I', p.indices]]) {
    const A = j.accessors[i], v = j.bufferViews[A.bufferView], K = KIND[A.componentType], c = N[A.type], step = v.byteStride || c * K.BYTES_PER_ELEMENT, src = seen.get(v) || open(v), out = new K(A.count * c); seen.set(v, src);
    for (let i = 0; i < A.count; i++) out.set(new K(src.buffer, (A.byteOffset || 0) + i * step, c), i * c); fs.writeFileSync(path.join(dir, `${o.name}.${k}`), out); man[o.name][k] = [K.name, c, A.count]; } }
  fs.writeFileSync(path.join(dir, 'man.json'), JSON.stringify(man)); console.log(Object.keys(man).join(' '));
} else if (what === 'pack') {
  const fresh = new Map(); let points = 0;
  for (const [o, p] of parts) { const f = path.join(dir, o.name + '.occ'); if (p.attributes._RM === undefined || !fs.existsSync(f)) continue; // beside roughness and metalness, where a byte was left empty
    const A = j.accessors[p.attributes._RM], v = j.bufferViews[A.bufferView], raw = open(v), occ = fs.readFileSync(f), step = v.byteStride; if (occ.length !== A.count || step !== 4 || A.byteOffset) throw new Error(o.name);
    for (let i = 0; i < A.count; i++) raw[i * step + 2] = occ[i]; A.type = 'VEC3'; delete A.min; delete A.max; fresh.set(A.bufferView, Buffer.from(E.encodeGltfBuffer(raw, A.count, step, 'ATTRIBUTES'))); points += A.count; }
  const out = []; let at = 0; j.bufferViews.forEach((v, i) => { const e = v.extensions[X], d = fresh.get(i) || packed(v); e.byteOffset = at; e.byteLength = d.length; out.push(d); at += d.length; const gap = -at & 3; if (gap) { out.push(Buffer.alloc(gap)); at += gap; } });
  j.buffers[0].byteLength = at; let s = JSON.stringify(j); while (Buffer.byteLength(s) & 3) s += ' '; const J = Buffer.from(s), head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + J.length + at, 8); head.writeUInt32LE(J.length, 12); head.write('JSON', 16); mid.writeUInt32LE(at); mid.write('BIN\0', 4);
  const t = Buffer.concat([head, J, mid, ...out]).toString('base64'), list = []; for (let i = 0; i < t.length; i += 60000) list.push(t.slice(i, i + 60000)); fs.writeFileSync(file, JSON.stringify(list)); console.log(points, 'points,', fs.statSync(file).size, 'bytes');
}
