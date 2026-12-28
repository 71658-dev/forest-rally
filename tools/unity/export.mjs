// Writes the stage 暮林 at dusk, as smooth quality has it, and the car into one file that the Unity trial reads (World.cs).
// The game's own code builds the stage, so every tree, stone and plank stands where it does in the browser.
// Use: node tools/unity/export.mjs <folder> [check.json]
import './stub.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const T = await import('three'), S = '../../src/', { buildStage } = await import(S + 'stage.js'), G = await import(S + 'world.js'), { newCar, place, step, robot, speedPlan } = await import(S + 'sim.js');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), S), out = process.argv[2]; await mkdir(out, { recursive: true });
const st = buildStage('forest'), scene = new T.Scene(), look = G.LOOK.dusk; await G.loadAssets(false); G.sky(look, scene); const world = G.buildWorld(st, look, scene, false), kids = world.root.children; await new Promise(r => setTimeout(r, 300));

// ---- a growing file: whole numbers and floats of 4 bytes, texts filled up to 4 ----
const parts = []; const add = a => parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)), int = n => add(new Int32Array([n])), num = n => add(new Float32Array([n])), floats = l => add(Float32Array.from(l)), ints = l => add(Int32Array.from(l));
const text = s => { const b = Buffer.from(s), p = Buffer.alloc(Math.ceil(b.length / 4) * 4); b.copy(p); int(b.length); parts.push(p); };
int(0x52414C32);
// Unity looks the other way along z, so z and the order of the corners are turned here, once and for all. A corner takes 24 bytes or more: place (3 floats),
// normal (4 signed bytes), then colour (4 bytes: the root of a quarter of the value) and one pair (2 half floats) or, for the ground, one pair and 3 floats.
const half = T.DataUtils.toHalfFloat, s8 = v => Math.max(-127, Math.min(127, Math.round(v * 127))), c8 = v => Math.max(0, Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / 4) * 255)));
const corners = (n, P, N, U, rest, first = 0) => { const w = rest(null), b = Buffer.alloc(n * w); for (let i = 0, o = 0; i < n; i++, o += w) { b.writeFloatLE(P[i * 3], o); b.writeFloatLE(P[i * 3 + 1], o + 4); b.writeFloatLE(-P[i * 3 + 2], o + 8); b.writeInt8(s8(N[i * 3]), o + 12); b.writeInt8(s8(N[i * 3 + 1]), o + 13); b.writeInt8(s8(-N[i * 3 + 2]), o + 14); b.writeUInt16LE(half(U[i * 2]), o + 16 + first); b.writeUInt16LE(half(U[i * 2 + 1]), o + 18 + first); rest(b, i, o + 20 - first); } int(n); parts.push(b); };
const faces = I => { int(I.length); const big = I.reduce((a, b) => Math.max(a, b), 0) > 65535; int(+big); const b = Buffer.alloc(Math.ceil(I.length * (big ? 4 : 2) / 4) * 4), put = (v, i) => big ? b.writeUInt32LE(v, i * 4) : b.writeUInt16LE(v, i * 2); for (let i = 0; i < I.length; i += 3) { put(I[i], i); put(I[i + 2], i + 1); put(I[i + 1], i + 2); } parts.push(b); };

// ---- what the car can hit ----
{ const all = new Map(); const { x0, z0, nx, nz, D } = st.grid; for (let x = x0; x < x0 + nx * D; x += 8) for (let z = z0; z < z0 + nz * D; z += 8) world.near(x, z, (a, b, r) => all.set(a + ',' + b + ',' + r, [a, b, r])); int(all.size); for (const l of all.values()) floats(l); }

// ---- one drive along the stage: how far each mesh is drawn, and what is laid out around the camera only (grass, ferns, loose stones) ----
const seen = new Map(), blades = new Map(), loose = new Map(), M = new T.Matrix4(), C = new T.Color(), patch = m => m.geometry.attributes.iN, roving = m => m.isInstancedMesh && !m.frustumCulled;
for (let i = 0; i < st.N; i += 4) for (let a = 0; a < 4; a++) {
  const yaw = st.T[i] + a * Math.PI / 2, dx = -Math.sin(yaw), dz = -Math.cos(yaw), cam = new T.Vector3(st.X[i], st.Y[i] + 1.5, st.Z[i]); world.update(1, { x: cam.x + dx * 6, y: st.Y[i], z: cam.z + dz * 6, yaw, hint: i }, cam);
  for (const m of kids) {
    if (m.near !== undefined && !a) { const s = seen.get(m) || seen.set(m, { on: 0, off: Infinity }).get(m); if (m.visible) s.on = Math.max(s.on, m.near); else s.off = Math.min(s.off, m.near); }
    if (!m.geometry) continue; const g = m.geometry.attributes;
    if (patch(m)) for (let k = 0; k < m.geometry.instanceCount; k++) { const l = [...g.iP.array.slice(k * 4, k * 4 + 4), ...g.iS.array.slice(k * 4, k * 4 + 4), ...g.iN.array.slice(k * 2, k * 2 + 2)]; blades.set(l[0].toFixed(3) + ',' + l[2].toFixed(3), l); }
    else if (roving(m) && m.instanceColor && m.visible) for (let k = 0; k < m.count; k++) { m.getMatrixAt(k, M); const e = M.elements, id = e[12].toFixed(3) + ',' + e[14].toFixed(3), s = Math.hypot(e[0], e[1], e[2]), old = loose.get(id); if (!old || old.s < s - 1e-6) { m.getColorAt(k, C); loose.set(id, { s, m, e: M.toArray(), c: [C.r, C.g, C.b] }); } }
  }
}
const STEPS = [40, 55, 60, 70, 80, 90, 100, 110, 120, 140, 150, 160, 180, 200, 220, 230, 250, 260, 300, 320, 340, 380, 400, 460, 500], farOf = m => { const s = seen.get(m); return !s || s.off === Infinity ? 1e4 : STEPS.find(d => d >= s.on - .01) ?? 1e4; };

// ---- plants on cards, by picture: trees, grown trees, clumps, shrubs ----
const NAME = m => m.map?.image?.src || '', sets = [[], [], [], []], cards = kids.filter(m => m.geometry?.attributes.iP && !patch(m));
const kindOf = m => { const s = {}; s.uniforms = {}; s.vertexShader = '#include <common>\n#include <begin_vertex>'; s.fragmentShader = ''; m.material.onBeforeCompile(s); const u = s.uniforms.tC.value.image.src; return u.startsWith('trees2') ? 1 : u.startsWith('trees') ? 0 : u.startsWith('cards') ? 2 : 3; };
for (const m of cards) { const { iP, iS } = m.geometry.attributes, l = []; for (let i = 0; i < iP.count; i++) l.push(...iP.array.slice(i * 4, i * 4 + 4), ...iS.array.slice(i * 4, i * 4 + 4)); sets[kindOf(m)].push([farOf(m), l]); }
int(4); for (const s of sets) { int(s.length); for (const [f, l] of s) { num(f); int(l.length / 8); floats(l); } }

// ---- ground ----
const land = kids.filter(m => m.geometry?.attributes.aG); int(land.length); for (const { geometry: g } of land) { const { position: p, normal: n, aG, aR } = g.attributes, id = new Map(), I = []; for (let i = 0; i < g.index.count; i++) { const v = g.index.getX(i); let q = id.get(v); if (q === undefined) id.set(v, q = id.size); I.push(q); } const at = [...id.keys()], get = (a, k) => at.flatMap(v => Array.from({ length: k }, (_, e) => a.array[v * k + e]));
  const R = aR ? get(aR, 3) : null; corners(at.length, get(p, 3), get(n, 3), get(aG, 2), (b, i, o) => { if (!b) return 32; for (let e = 0; e < 3; e++) b.writeFloatLE(R ? R[i * 3 + e] : 0, o + e * 4); }); faces(I); }

// ---- everything solid, joined by picture and place ----
const LOOKS = [], heap = new Map(), V = new T.Vector3(), N = new T.Vector3(), Q = new T.Matrix3(), left = [];
const FERN = new Set(['props.webp']);
function lay(m, e, tint, far, size, shadow) {
  const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, k = g.attributes.color, mt = m.material, pic = NAME(mt), two = mt.side === T.DoubleSide, plain = mt.type === 'MeshLambertMaterial', cut = mt.alphaTest > 0; M.fromArray(e); Q.getNormalMatrix(M);
  const x = e[12] + (m.isInstancedMesh ? 0 : g.boundingSphere?.center.x || 0), z = e[14] + (m.isInstancedMesh ? 0 : g.boundingSphere?.center.z || 0), id = [pic, +two, +cut, +shadow, +plain, far, Math.floor(x / size), Math.floor(z / size)].join('|');
  const h = heap.get(id) || heap.set(id, { pic, two, cut, shadow, plain, far, P: [], N: [], U: [], C: [], I: [] }).get(id), at = h.P.length / 3, c = mt.color, o = mt.map?.offset, r = mt.map?.repeat, turned = M.determinant() < 0;
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(M); N.fromBufferAttribute(n, i).applyMatrix3(Q).normalize(); h.P.push(V.x, V.y, V.z); h.N.push(N.x, N.y, N.z); h.U.push(u ? u.getX(i) * r?.x + (o?.x || 0) || 0 : 0, u ? u.getY(i) * r?.y + (o?.y || 0) || 0 : 0); h.C.push(c.r * tint[0] * (k ? k.getX(i) : 1), c.g * tint[1] * (k ? k.getY(i) : 1), c.b * tint[2] * (k ? k.getZ(i) : 1)); }
  const ix = g.index, count = ix ? ix.count : p.count; for (let i = 0; i < count; i += 3) { const a = [0, 1, 2].map(q => at + (ix ? ix.getX(i + q) : i + q)); if (turned) a.reverse(); h.I.push(...a); }
}
for (const m of kids) { if (!m.isMesh || m.geometry.attributes.aG || m.geometry.attributes.iP || patch(m) || roving(m)) continue; const g = m.geometry.attributes, t = m.material.type;
  if (g.aB || !/Standard|Lambert/.test(t)) { left.push((g.aB ? 'people ' : t + ' ') + (m.count || '')); continue; } // people move by a shader of their own; the trial leaves them out, and so does the test page (bench.mjs)
  if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); if (m.instanceColor) m.getColorAt(i, C); else C.setRGB(1, 1, 1); const e = M.toArray(); lay(m, e, [C.r, C.g, C.b], farOf(m), 80, m.castShadow); } else lay(m, m.matrixWorld.toArray(), [1, 1, 1], farOf(m), 80, m.castShadow); }
for (const { m, e, c } of loose.values()) lay(m, e, c, NAME(m.material) === 'rock.webp' ? 60 : m.material.alphaTest ? 25 : m.castShadow ? 55 : 20, 24, m.castShadow);
int(heap.size); for (const h of heap.values()) { text(h.pic); int(h.two | h.cut << 1 | h.shadow << 2 | h.plain << 3); // plain: takes no light from all around, only from sun and sky
  num(h.far); corners(h.P.length / 3, h.P, h.N, h.U, (b, i, o) => { if (!b) return 24; for (let e = 0; e < 3; e++) b.writeUInt8(c8(h.C[i * 3 + e]), o + e); b.writeUInt8(255, o + 3); }, 4); faces(h.I); }

// ---- grass ----
int(blades.size); for (const l of blades.values()) floats(l);

// ---- car: the parts of car.json, joined by the shorter lists of car_low.json ----
await MeshoptDecoder.ready; { const raw = Buffer.concat(JSON.parse(await readFile(SRC + '/car.json', 'utf8')).map(s => Buffer.from(s, 'base64'))), g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), ''), low = JSON.parse(await readFile(SRC + '/car_low.json', 'utf8')), by = []; g.scene.updateMatrixWorld(true); g.scene.traverse(m => m.isMesh && by.push(m)); int(by.length);
  for (const m of by) { const a = m.geometry.attributes, n = a.position.count, get = (b, e, d) => { const o = new Float32Array(n * e); for (let i = 0; i < n; i++) for (let k = 0; k < e; k++) o[i * e + k] = b ? b.getComponent(i, k) : d; return o; }, P = get(a.position, 3), Nn = get(a.normal, 3), col = get(a.color, 3, 1); Q.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < n; i++) { V.fromArray(P, i * 3).applyMatrix4(m.matrixWorld).toArray(P, i * 3); N.fromArray(Nn, i * 3).applyMatrix3(Q).normalize().toArray(Nn, i * 3); if (a.color) { C.setRGB(col[i * 3], col[i * 3 + 1], col[i * 3 + 2], T.SRGBColorSpace); col.set([C.r, C.g, C.b], i * 3); } }
    let I = m.geometry.index.array; if (low[m.name]) { const [k, s] = low[m.name]; I = new Uint32Array(k); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(I.buffer), k, 4, new Uint8Array(Buffer.from(s, 'base64')), 'TRIANGLES'); }
    const id = new Map(), J = []; for (const v of I) { let q = id.get(v); if (q === undefined) id.set(v, q = id.size); J.push(q); } const pick = (d, e) => { const o = new Float32Array(id.size * e); for (const [v, q] of id) for (let k = 0; k < e; k++) o[q * e + k] = d[v * e + k]; return o; };
    const K = pick(col, 3), rm = pick(get(a._rm, 3, 0), 3); text(m.name); corners(id.size, pick(P, 3), pick(Nn, 3), pick(get(a.uv, 2, 0), 2), (b, i, o) => { if (!b) return 28; for (let e = 0; e < 3; e++) { b.writeUInt8(c8(K[i * 3 + e]), o + e); b.writeUInt8(Math.max(0, Math.min(255, Math.round(rm[i * 3 + e] * 255))), o + 8 + e); } }, 4); faces(J); } }

const file = Buffer.concat(parts); await writeFile(path.join(out, 'world.bytes'), file);

// ---- numbers to hold the C# version of the car and the road against (tools/unity/check) ----
if (process.argv[3]) { const plan = speedPlan(st, 7.2), c = newCar(st), rows = []; place(c, st, st.start - 6); for (let i = 0; i < 120 * 60; i++) { step(c, st, robot(c, st, plan), 1 / 120, 1, world.near); if (i % 60 === 59) rows.push([c.x, c.y, c.z, c.yaw, c.w, c.s, c.rpm, c.gear]); } const g = []; for (let i = 0; i < 400; i++) { const x = st.X[i * 2] + (i * 37 % 41) - 20, z = st.Z[i * 2] + (i * 53 % 37) - 18; g.push([x, z, st.ground(x, z)]); } await writeFile(process.argv[3], JSON.stringify({ rows, g })); }
{ const by = {}; for (const h of heap.values()) { const k = [h.pic, h.cut ? 'cut' : '', h.far].join(' '); by[k] ||= [0, 0, 0]; by[k][0]++; by[k][1] += h.P.length / 3; by[k][2] += h.I.length / 3; } console.log(by); console.log('ground', land.reduce((a, m) => a + m.geometry.index.count / 3, 0)); }
const count = f => [...heap.values()].filter(f).reduce((a, h) => a + h.I.length / 3, 0); console.log(JSON.stringify({ MB: +(file.length / 1e6).toFixed(1), cards: sets.map(s => [s.length, s.reduce((a, [, l]) => a + l.length / 8, 0), [...new Set(s.map(x => x[0]))]]), land: land.length, solids: heap.size, triangles: count(() => true), pictures: [...new Set([...heap.values()].map(h => h.pic + (h.cut ? ' cut' : '') + (h.two ? ' two' : '')))], grass: blades.size, loose: loose.size, left }, null, 1));
