// What covers the ground beside the road, blade by blade and leaf by leaf: tussocks of grass, dead blades lying between them, ears on thin stalks,
// and under the trees the knee-high shrubs of the forest floor, which turn red in autumn.
// All of it stands in patches of a square metre that follow the camera, in rings around it: farther away a patch keeps fewer blades, and each of them is wider.
import * as T from 'three';
import { W, rng, smooth as ss } from './stage.js';
import { PRESS, PRESSED } from './under.js';
import { BLOW, WIND } from './wind.js';
import { skyAt } from './shade.js';
import { LEAFY } from './film.js';
import { leafLight } from './light.js';
import { rich } from './pictures.js';
import { SIGHT } from './sight.js';
import { edgeAt, fallAt } from './skin.js';

const S = 1.15, SHRUB = .17; // metres: the side of a patch, and how high most shrubs are
const BLADE = 0, DEAD = 1, EAR = 2, LEAF = 3, TWIG = 4; // kinds
// Each one has seven points: two each at three heights, and its tip. Here: how far up they are (or out, for a leaf), and how wide it is there.
const SHAPE = [[[0, 1], [.38, .92], [.72, .62], [1, 0]], [[0, .8], [.35, 1], [.75, .7], [1, 0]], [[0, .30], [.74, .26], [.88, 1], [1, 0]], [[0, .15], [.40, 1], [.78, .72], [1, 0]], [[0, 1], [.40, .8], [.75, .6], [1, .2]]];
// For the three rings, by the numbers of these points: all of it; without the second height; one triangle, which for a leaf is its outer part and for an ear its stalk upside down, wide at the top.
const RINGS = [() => [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6], () => [0, 1, 5, 0, 5, 4, 4, 5, 6], k => k === LEAF ? [2, 3, 6] : k === EAR ? [5, 4, 0] : [0, 1, 6]];

const mixed = (l, q) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(q() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }; // in no order: a ring that takes only the first ones then takes some of everything
// k: kind, x z: its foot, a: which way it bends or points, h: how long, w: half its width in metres, bend, hue, lift: how high it sits, rise: 1 if it stands and less the flatter it lies. Lengths and heights count in heights of the patch.
function meadow(q, N) {
  const tufts = Array.from({ length: 12 }, () => [(q() - .5) * S, (q() - .5) * S, .6 + q() * .75, q(), .04 + q() * .10]);
  return mixed(Array.from({ length: N }, (_, i) => { const u = i / N, a = q() * 6.283, x = (q() - .5) * S, z = (q() - .5) * S;
    if (u < .15) return { k: DEAD, x, z, a, h: .45 + q() * .75, w: .0013 + q() * .0016, bend: q() * .6, hue: q(), lift: .02 + q() * .10, rise: .05 + q() * .22 };
    if (u < .24) return { k: LEAF, x, z, a, h: .05 + q() * .07, w: .0035 + q() * .0045, bend: .3, hue: q() * .5, lift: .05 + q() * .22, rise: .1 + q() * .3 };
    if (u < .46) return { k: BLADE, x, z, a, h: .30 + q() * .5, w: .0012 + q() * .0016, bend: .35 + q() * .8, hue: q(), lift: 0, rise: 1 };
    const t = tufts[Math.floor(q() * tufts.length)], r = Math.sqrt(q()), out = q() * 6.283, hue = Math.min(1, Math.max(0, t[3] * .7 + q() * .4 - .05)), at = { x: t[0] + Math.sin(out) * r * t[4], z: t[1] + Math.cos(out) * r * t[4], a: out + (q() - .5) * 1.7 }; // a tussock: what stands in its middle is the longest and straightest, the rest hangs over to all sides
    return u < .51 ? { k: EAR, ...at, h: t[2] * (1.35 + q() * .6), w: .0015 + q() * .0014, bend: .15 + q() * .4, hue, lift: 0, rise: 1 } : { k: BLADE, ...at, h: t[2] * (.6 + q() * .65) * (1.1 - .35 * r), w: .0011 + q() * .0018, bend: .25 + .75 * r + q() * .35, hue, lift: 0, rise: 1 }; }), q);
}
function shrubs(q, N) { // bilberries: each twig with its leaves to both sides
  const l = []; while (l.length < N) { const x = (q() - .5) * S, z = (q() - .5) * S, a = q() * 6.283, h = .5 + q() * .65, bend = .25 + q() * .8, hue = q(), n = 10 + Math.floor(q() * 6); l.push({ k: TWIG, x, z, a, h, w: .0011, bend, hue, lift: 0, rise: 1 });
    for (let i = 0; i < n; i++) { const t = .16 + .84 * (i + q() * .6) / n, out = h * bend * t * t * .75 * SHRUB; l.push({ k: LEAF, x: x + Math.sin(a) * out, z: z + Math.cos(a) * out, a: a + (i % 2 ? 1 : -1) * (.9 + q() * .7), h: .09 + q() * .06, w: .0042 + q() * .0030, bend: .4, hue: Math.min(1, Math.max(0, hue + (q() - .5) * .35)), lift: h * t * (1 - bend * .28 * t), rise: .1 + q() * .45 }); } }
  return mixed(l.slice(0, N), q);
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// The colour of a blade at a part t of its length, on moist ground and on dry, and what makes it the one or the other: the dryness of its patch times the first number, plus the second
function hues({ k, hue }, own, t) {
  const by = (a, b) => mix(a, b, own); if (k === BLADE) return [...[by([.110, .150, .040], [.225, .245, .075]), by([.34, .265, .120], [.52, .40, .200])].map(c => mix(c, [.44, .34, .17], ss(.66, 1, t) * .55 * hue)), [2, (hue - .5) * 1.5 - .7]];
  if (k === LEAF) return [by([.075, .125, .030], [.155, .205, .050]), mix([.30, .055, .028], [.42, .27, .050], own * 7 % 1), [2.5, ((hue - .5) * 1.15 - .32) / .3]];
  const c = k === DEAD ? by([.20, .145, .080], [.46, .36, .21]) : k === EAR ? mix([.38, .31, .15], by([.24, .155, .095], [.44, .34, .19]), ss(.70, .82, t)) : by([.13, .080, .050], [.16, .17, .065]); return [c, c, [0, 0]];
}
// reach: how far the n-th of them is seen. Each blade has a number of its own, its rank: it grows only in patches that are thicker than that. All of this is the same at all times, so the graphics chip need not work it out.
function points(l, reach) {
  const P = [], K = [], B = [], C = [], D = [], M = [], Y = [], rank = [], n = l.length, q = rng(5), byte = c => [...c.map(v => Math.round(Math.sqrt(v) * 255)), 0]; l.forEach((e, i) => { const own = q(); rank.push((i / n * 61.7 + own) % 1); for (let j = 0; j < 7; j++) { const [t, w] = SHAPE[e.k][j >> 1], [moist, dry, at] = hues(e, own, t); P.push(e.x, t, e.z); K.push(e.lift, e.rise, e.k === LEAF ? 1 : 0); B.push(Math.sin(e.a), Math.cos(e.a), j === 6 ? 0 : (j & 1 ? 1 : -1) * w * e.w, e.h); C.push(rank[i], reach(i), e.bend, own); D.push(...at, e.k === EAR ? e.hue * .8 + .1 : -1); M.push(...byte(moist)); Y.push(...byte(dry)); } });
  const f = (a, n) => new T.Float32BufferAttribute(a, n), c = a => new T.BufferAttribute(Uint8Array.from(a), 4, true); return [{ position: f(P, 3), normal: f(K, 3), aB: f(B, 4), aC: f(C, 4), aD: f(D, 3), cA: c(M), cB: c(Y) }, rank];
}

function material(env, cam, wide) {
  const u = { uCam: cam, uT: env.TIME, uBlow: BLOW, uSun: env.SUN, uLeaf: env.LEAF, ...PRESS }, m = new T.MeshLambertMaterial({ side: T.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); // normal: lift, rise, and 1 for a leaf. aC: rank, how far it is seen, bend, a number of its own. aD: see hues, and which ears are there. iP: where the patch is; iS: how high it is, how dry, how thick, its share of ears; iN: its slopes to the east and to the south, and which way it is turned
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aB,aC,iS,iN; attribute vec3 aD,cA,cB,iP; uniform vec3 uCam,uSun; uniform float uT; ${WIND} uniform float uLeaf; varying vec3 vSunny,vRest; ${PRESSED} vec2 turned(vec2 v){ return vec2(iN.z*v.x+iN.w*v.y,iN.z*v.y-iN.w*v.x); }`)
      .replace('#include <beginnormal_vertex>', 'vec2 bn=turned(aB.xy); vec3 objectNormal=normalize(vec3(-iN.x,1.,-iN.y)+vec3(bn.x,0.,bn.y)*(aC.w-.5)*.9+uSun*.45); /* as its patch lies, and a little towards the sun: of blades that stand every way some always face it */')
      .replace('#include <begin_vertex>', `float t=position.y; vec2 rt=turned(position.xz); vec3 wp=iP+vec3(rt.x,dot(iN.xy,rt),rt.y); float ds=distance(uCam,wp);
        float keep=step(aC.x,iS.z)*step(aD.z,iS.w)*(1.-smoothstep(.58*aC.y,.86*aC.y,ds+(aC.w-.5)*.14*aC.y)); // ears only where it grows high, and not everywhere
        float high=iS.x*keep*stands(wp.xz), h=aB.w*high*(1.+normal.z*ds*.06), up=normal.x*high+h*normal.y*t*(1.-aC.z*.28*t), away=h*((1.-normal.y)*t+normal.y*aC.z*.75*t*t), hi=up/iS.x;
        vec2 bow=(wind(wp.xz)*(.30+.14*sin(uT*4.1+wp.x*2.3+wp.z*1.7))+vec2(sin(uT*2.1+wp.x*.9+wp.z*.4),cos(uT*1.7+wp.z*.8))*.07)*iS.x*hi*hi*.62; // all at one height moves together: a leaf goes with its twig
        vec2 off=vec2(bn.y,-bn.x)*aB.z*(1.+ds*${wide})*step(.02,keep)+bn*away; vec3 transformed=wp+vec3(off.x+bow.x,up-.012+dot(iN.xy,off)*(1.-normal.y),off.y+bow.y);
        vec3 colour=mix(cA*cA,cB*cB,smoothstep(0.,1.,iS.y*aD.x+aD.y))*mix(vec3(.74,.62,.50),vec3(1.),smoothstep(0.,.35,hi));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define HAZED\nvarying vec3 vSunny,vRest;').replace('#include <normal_fragment_begin>', '').replace('#include <normal_fragment_maps>', '').replace('#include <dithering_fragment>', LEAFY);
    // A blade is so narrow that its corners are enough to tell its light, and the haze before it (HAZED). Only what stands in the way of the sun is found out for each spot. vSunny: what the sun gives, vRest: all else
    leafLight(s, `{ vec3 own=colour*RECIPROCAL_PI, lamp=own*lampsThrough(objectNormal,vec3(bn.x,0.,bn.y),mvPosition.xyz); float open_=clamp(hi*1.08,0.,1.), b=max(dot(normalize(transformed-uCam),uSun),0.), air=1.-vHaze.a; /* deep between the blades it is dark; against the sun they glow */
        vSunny=own*directionalLights[0].color*(max(dot(objectNormal,uSun),0.)*clear_()*uLeaf*(.14+1.16*open_)*(1.+1.1*b*b*open_)*air);
        vRest=(own*skies(objectNormal)*(SHADED(objectNormal)*(.26+.84*open_))+lamp*((.40+.60*open_)/(1.+max(0.,dot(lamp,vec3(.3,.6,.1))-.2)*3.)))*air+vHaze.rgb*vHaze.a; }`, 'reflectedLight.directDiffuse=vRest+vSunny*sunOn();'); };
  m.customProgramCacheKey = () => 'grass' + wide; return m;
}

// cam: where the camera is, for the shader. skip: where nothing grows. Returns what to call as the camera moves, with its place
export function grass(env, st, root, hq, skip, cam) {
  const NUM = hq ? [950, 330, 120] : rich() ? [330, 125] : [200, 80], RING = hq ? [8.5, 20, 48] : [6.5, 26], LAST = RING.length - 1, far = RING[LAST], BAND = hq ? 17 : 13, q = rng(91), m = material(env, cam, hq ? '.24' : '.19');
  // A patch where the grass is thin needs only some of its blades. So they are drawn in layers by rank, and the patches stand in order, the thickest first: the upper layers then take only the first of them.
  const LAYERS = hq ? 4 : 2, sets = [meadow(q, NUM[0]), shrubs(q, NUM[0])].map((l, k) => { if (!hq) for (const e of l) e.w *= 1.5; /* fewer, but wider */ const [at, rank] = points(l, i => RING[NUM.findLastIndex(n => i < n)]); return NUM.map((n, r) => {
    const cap = (hq ? [[190, 650, 1700], [150, 500, 1100]] : [[150, 760], [110, 420]])[k][r], own = {}; for (const [a, w] of [['iP', 3], ['iS', 4], ['iN', 4]]) own[a] = new T.InstancedBufferAttribute(new Float32Array(cap * w), w).setUsage(T.DynamicDrawUsage);
    const parts = Array.from({ length: LAYERS }, (_, e) => { const g = new T.InstancedBufferGeometry(), ix = []; for (const o of [at, own]) for (const a in o) g.setAttribute(a, o[a]); for (let i = 0; i < n; i++) if (Math.min(LAYERS - 1, rank[i] * LAYERS | 0) === e) for (const p of RINGS[hq ? r : r + 1](l[i].k)) ix.push(i * 7 + p); g.setIndex(ix); g.instanceCount = 0; const o = new T.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.visible = false; root.add(o); return o; });
    return { cap, own, parts, n: 0, many: new Int32Array(LAYERS), pick: parts.map(() => new Int32Array(cap)) }; }); });
  // The patches, on a lattice along the verges, cut in cells
  const cell = new Map(), used = new Set(), w = rng(17), C = 12, key = (a, b) => a * 100003 + b;
  for (let i = 0; i < st.N; i++) for (let o = -BAND; o <= BAND; o++) { if (!o) continue; const [cx, cz] = st.beside(i, Math.sign(o) * (W + .30 + Math.abs(o) - 1)); for (const e of [0, 1]) put(cx + Math.sin(st.T[i]) * e, cz + Math.cos(st.T[i]) * e, i); }
  for (const i of [0, st.N - 1]) for (let a = -22; a <= 22; a++) for (let b = -22; b <= 22; b++) put(st.X[i] + a, st.Z[i] + b, i); // where the road runs out
  function put(px, pz, i) { const a = Math.round(px), b = Math.round(pz), k = key(a, b); if (used.has(k)) return; used.add(k);
    const x = a + (w() - .5) * .4, z = b + (w() - .5) * .4, L = st.locate(x, z, i), sd = L.off > 0 ? 1 : 0, d = L.d - edgeAt(st, L.s, sd), brink = L.d > W + 2 ? 0 : fallAt(st, L.s, sd) * Math.exp(-(((L.d - st.halfAt(L.s) - .35) / .45) ** 2)) * (.45 + .55 * ss(-.40, -.04, st.fbm(L.s * .42, sd * 17 + 3.3, 2))); /* 0 to 1: the rim of a ditch. No mower and no wheel gets there, so the grass stands in clumps, some of them high, and hangs over it */ if (d < .18 || d > BAND + W || skip(x, z, i)) return; const n1 = st.fbm(x * .11, z * .11, 2), n2 = st.fbm(x * .03 + 40, z * .03, 2), rim = Math.min(1, (d - .15) / 1.1), sky = Math.min(1, skyAt(x, z));
    const wood = d < 1.5 ? 0 : Math.min(1, Math.max(0, st.fbm(x * .085 + 13, z * .085, 2) * 2.4 + (1 - sky) * .9 - .10)); // how much of the ground the shrubs take: in the shade of the trees more, along the road none
    if (wood > .14) keep(x, z, i, w() * 6.283, SHRUB * (.75 + w() * .5 + n2 * .5), Math.min(1, Math.max(0, .42 + n1 * 1.2 + n2)), Math.min(1, wood * 1.25), w(), 1);
    const dens = Math.max((hq ? .62 : 1) * brink, Math.min(1, rim * (d < 5 ? .95 : 1.12 - d * .050) + n1 * 1.25) * (1 - .8 * wood) * (.45 + .55 * sky)); if (d < 1.5 && n1 * 2.2 + (d - .15) * .55 + (w() - .5) * .5 < .12 && brink < .25) return; /* grass comes to the road in tongues, not along a line */ if (dens < .08) return;
    const h = (.12 + .21 * Math.min(1, d / 1.6) + brink * (.03 + .24 * ss(.02, .30, st.fbm(L.s * .31, sd * 23 + 47.1, 2)))) * (1 + n2 * .9 + n1 * .5) * (.8 + w() * .4), dry = Math.min(1, Math.max(0, .42 + n2 * 1.3 + n1 * .5 + .38 * Math.max(0, 1 - d / 1.4))); keep(x, z, i, w() * 6.283, Math.max(.07, h), dry, dens, w(), 0); }
  function slope(x, z, i) { const y = st.ground(x, z, i), lim = v => Math.max(-1.2, Math.min(1.2, v * 2)); return [lim(st.ground(x + .5, z, i) - y), lim(st.ground(x, z + .5, i) - y)]; }
  function keep(x, z, i, yaw, h, dry, dens, own, kind) { const k = key(Math.floor(x / C), Math.floor(z / C)); (cell.get(k) || cell.set(k, [[], []]).get(k))[kind].push(x, st.ground(x, z, i), z, h, dry, dens, own * ss(.15, .30, h), ...slope(x, z, i), Math.cos(yaw), Math.sin(yaw)); }
  const ONE = 11, all = [0, 1].map(k => { let n = 0; for (const c of cell.values()) n += c[k].length; const A = new Float32Array(n); n = 0; for (const c of cell.values()) { A.set(c[k], n); c[k] = [n, n += c[k].length]; } return A; }); // all patches of a kind in one list; a cell then only knows where its own begin and end
  const seen = {}, R = Math.ceil(far / C), lim = RING.map(e => Math.min(e, .89 * e + .81) ** 2); // where the last blades of a ring are gone
  return c => { if (!SIGHT.moved(seen, .5, .06)) return; for (const s of sets) for (const o of s) { o.n = 0; o.many.fill(0); } const a = Math.floor(c.x / C), b = Math.floor(c.z / C);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const cl = cell.get(key(a + i, b + j)); if (cl) for (let k = 0; k < 2; k++) { const A = all[k], [from, to] = cl[k]; for (let u = from; u < to; u += ONE) { const dx = A[u] - c.x, dz = A[u + 2] - c.z, d2 = dx * dx + dz * dz; let r = 0; while (r <= LAST && d2 > lim[r]) r++; if (r > LAST) continue;
      const o = sets[k][r]; if (o.n >= o.cap || !SIGHT.sees(A[u], A[u + 1], A[u + 2], 1.6 + .06 * Math.sqrt(d2), .4)) continue; const e = Math.min(LAYERS - 1, A[u + 5] * LAYERS | 0); o.pick[e][o.many[e]++] = u; o.n++; } } }
    for (let k = 0; k < 2; k++) for (const { own, parts, many, pick } of sets[k]) { const A = all[k], P = own.iP.array, S = own.iS.array, N = own.iN.array; let n = 0; for (let e = LAYERS - 1; e >= 0; e--) { for (let i = 0; i < many[e]; i++, n++) { let u = pick[e][i]; for (let x = n * 3, y = x + 3; x < y;) P[x++] = A[u++]; for (let x = n * 4, y = x + 4; x < y;) S[x++] = A[u++]; for (let x = n * 4, y = x + 4; x < y;) N[x++] = A[u++]; } parts[e].geometry.instanceCount = n; parts[e].visible = n > 0; }
      if (n) for (const a in own) { const b = own[a]; b.clearUpdateRanges(); b.addUpdateRange(0, n * b.itemSize); b.needsUpdate = true; } } };
}
