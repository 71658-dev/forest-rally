// What covers the ground beside the road, blade by blade and leaf by leaf: tussocks of grass, dead blades lying between them, ears on thin stalks,
// and under the trees the knee-high shrubs of the forest floor, which turn red in autumn.
// All of it stands in patches of a square metre that follow the camera, in rings around it: farther away a patch keeps fewer blades, and each of them is wider.
import * as T from 'three';
import { W, rng } from './stage.js';
import { PRESS, PRESSED } from './under.js';
import { BLOW, WIND } from './wind.js';
import { skyAt } from './shade.js';
import { LEAFY } from './film.js';
import { rich } from './pictures.js';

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
function points(l) {
  const P = [], K = [], B = [], C = [], n = l.length, q = rng(5); l.forEach((e, i) => { const own = q(); for (let j = 0; j < 7; j++) { const [t, w] = SHAPE[e.k][j >> 1]; P.push(e.x, t, e.z); K.push(e.lift, e.rise, e.k); B.push(Math.sin(e.a), Math.cos(e.a), j === 6 ? 0 : (j & 1 ? 1 : -1) * w * e.w, e.h); C.push(i / n, e.hue, e.bend, own); } });
  return { position: new T.Float32BufferAttribute(P, 3), normal: new T.Float32BufferAttribute(K, 3), aB: new T.Float32BufferAttribute(B, 4), aC: new T.Float32BufferAttribute(C, 4) };
}

function material(env, cam, ring, part, wide) {
  const u = { uCam: cam, uT: env.TIME, uBlow: BLOW, uSun: env.SUN, uSunC: env.SUNC, uLeaf: env.LEAF, uRing: { value: ring }, uPart: { value: part }, ...PRESS }, m = new T.MeshLambertMaterial({ side: T.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aB,aC,iP,iS; attribute vec2 iN; uniform vec3 uCam,uRing,uSun; uniform vec2 uPart; uniform float uT; ${WIND} varying vec3 vCol,vW; varying float vO; ${PRESSED}`) // normal: lift, rise and kind, see above
      .replace('#include <beginnormal_vertex>', 'float cy=cos(iP.w), sy=sin(iP.w); mat3 ry=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy); vec3 bn=ry*vec3(aB.x,0.,aB.y); vec3 objectNormal=normalize(vec3(-iN.x,1.,-iN.y)+bn*(aC.w-.5)*.9+uSun*.45); /* as its patch lies, and a little towards the sun: of blades that stand every way some always face it */')
      .replace('#include <begin_vertex>', `float t=position.y, kind=normal.z; vec3 rt=ry*vec3(position.x,0.,position.z), wp=iP.xyz+rt; wp.y+=dot(iN,rt.xz); float ds=distance(uCam,wp), end=aC.x<uPart.y?uRing.z:aC.x<uPart.x?uRing.y:uRing.x;
        float keep=step(fract(aC.x*61.7+aC.w),iS.z)*(1.-smoothstep(.58*end,.86*end,ds+(aC.w-.5)*.14*end)); if(kind>1.5&&kind<2.5) keep*=step(aC.y*.8+.1,iS.w*smoothstep(.15,.30,iS.x)); // ears only where it grows high, and not everywhere
        float high=iS.x*keep*stands(wp.xz), leaf=step(2.5,kind)*step(kind,3.5), h=aB.w*high*(1.+leaf*ds*.06), up=normal.x*high+h*normal.y*t*(1.-aC.z*.28*t), away=h*((1.-normal.y)*t+normal.y*aC.z*.75*t*t), hi=up/iS.x;
        vec2 bow=(wind(wp.xz)*(.30+.14*sin(uT*4.1+wp.x*2.3+wp.z*1.7))+vec2(sin(uT*2.1+wp.x*.9+wp.z*.4),cos(uT*1.7+wp.z*.8))*.07)*iS.x*hi*hi*.62; // all at one height moves together: a leaf goes with its twig
        vec3 off=vec3(bn.z,0.,-bn.x)*aB.z*(1.+ds*${wide})*step(.02,keep)+bn*away; off.y=up-.012+dot(iN,off.xz)*(1.-normal.y); off.xz+=bow; vec3 transformed=wp+off; vW=transformed; vO=clamp(hi*1.08,0.,1.);
        float v=aC.w, dry=clamp(iS.y+(aC.y-.5)*.75,0.,1.); if(kind<.5){ vCol=mix(mix(vec3(.110,.150,.040),vec3(.225,.245,.075),v),mix(vec3(.34,.265,.120),vec3(.52,.40,.200),v),smoothstep(.35,.85,dry)); vCol=mix(vCol,vec3(.44,.34,.17),smoothstep(.66,1.,t)*.55*aC.y); }
        else if(kind<1.5) vCol=mix(vec3(.20,.145,.080),vec3(.46,.36,.21),v); else if(kind<2.5) vCol=mix(vec3(.38,.31,.15),mix(vec3(.24,.155,.095),vec3(.44,.34,.19),v),smoothstep(.70,.82,t));
        else if(kind<3.5) vCol=mix(mix(vec3(.075,.125,.030),vec3(.155,.205,.050),v),mix(vec3(.30,.055,.028),vec3(.42,.27,.050),fract(v*7.)),smoothstep(.42,.72,iS.y*.75+(aC.y-.5)*1.15+.10)); else vCol=mix(vec3(.13,.080,.050),vec3(.16,.17,.065),v);
        vCol*=mix(vec3(.74,.62,.50),vec3(1.),smoothstep(0.,.35,hi));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol,vW; varying float vO; uniform vec3 uSun,uSunC,uCam; uniform float uLeaf;').replace('#include <map_fragment>', 'diffuseColor.rgb=vCol;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=.26+.84*vO; float bk=pow(max(dot(normalize(vW-uCam),uSun),0.),2.); vec3 lamp=lampLight; /* deep between the blades it is dark; against the sun they glow */
        reflectedLight.directDiffuse=(reflectedLight.directDiffuse-lamp)*uLeaf*(.14+1.16*vO)*(1.+1.1*bk*vO)+lamp*(.40+.60*vO)/(1.+max(0.,dot(lamp,vec3(.3,.6,.1))-.2)*3.);`).replace('#include <dithering_fragment>', LEAFY); };
  m.customProgramCacheKey = () => 'grass' + wide; return m;
}

// cam: where the camera is, for the shader. skip: where nothing grows. Returns what to call as the camera moves: its place, which way it looks, and how far behind it things come into view
export function grass(env, st, root, hq, skip, cam) {
  const NUM = hq ? [950, 330, 120] : rich() ? [330, 125] : [200, 80], RING = hq ? [8.5, 20, 48] : [6.5, 26], LAST = RING.length - 1, far = RING[LAST], BAND = hq ? 17 : 13, q = rng(91);
  const m = material(env, cam, new T.Vector3(RING[0], LAST > 1 ? RING[1] : far, far), new T.Vector2(NUM[1] / NUM[0], (LAST > 1 ? NUM[2] : NUM[1]) / NUM[0]), hq ? '.24' : '.19');
  const sets = [meadow(q, NUM[0]), shrubs(q, NUM[0])].map((l, k) => { if (!hq) for (const e of l) e.w *= 1.5; /* fewer, but wider */ const at = points(l); return NUM.map((n, r) => { const g = new T.InstancedBufferGeometry(), cap = (hq ? [[190, 650, 1700], [150, 500, 1100]] : [[150, 760], [110, 420]])[k][r], ix = []; for (const [a, v] of Object.entries(at)) g.setAttribute(a, v);
    for (let i = 0; i < n; i++) for (const p of RINGS[hq ? r : r + 1](l[i].k)) ix.push(i * 7 + p); g.setIndex(ix); for (const [a, n] of [['iP', 4], ['iS', 4], ['iN', 2]]) { const b = new T.InstancedBufferAttribute(new Float32Array(cap * n), n); b.setUsage(T.DynamicDrawUsage); g.setAttribute(a, b); }
    g.instanceCount = 0; const o = new T.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.cap = cap; root.add(o); return o; }); });
  // The patches, on a lattice along the verges, cut in cells
  const cell = new Map(), used = new Set(), w = rng(17), C = 12, key = (a, b) => a * 100003 + b;
  for (let i = 0; i < st.N; i++) for (let o = -BAND; o <= BAND; o++) { if (!o) continue; const [cx, cz] = st.beside(i, Math.sign(o) * (W + .30 + Math.abs(o) - 1)); for (const e of [0, 1]) put(cx + Math.sin(st.T[i]) * e, cz + Math.cos(st.T[i]) * e, i); }
  for (const i of [0, st.N - 1]) for (let a = -22; a <= 22; a++) for (let b = -22; b <= 22; b++) put(st.X[i] + a, st.Z[i] + b, i); // where the road runs out
  function put(px, pz, i) { const a = Math.round(px), b = Math.round(pz), k = key(a, b); if (used.has(k)) return; used.add(k);
    const x = a + (w() - .5) * .4, z = b + (w() - .5) * .4, L = st.locate(x, z, i), d = L.d - st.verge(L.s, L.off > 0 ? 1 : 0); if (d < .18 || d > BAND + W || skip(x, z, i)) return; const n1 = st.fbm(x * .11, z * .11, 2), n2 = st.fbm(x * .03 + 40, z * .03, 2), rim = Math.min(1, (d - .15) / 1.1), sky = Math.min(1, skyAt(x, z));
    const wood = d < 1.5 ? 0 : Math.min(1, Math.max(0, st.fbm(x * .085 + 13, z * .085, 2) * 2.4 + (1 - sky) * .9 - .10)); // how much of the ground the shrubs take: in the shade of the trees more, along the road none
    if (wood > .14) keep([x, st.ground(x, z, i), z, w() * 6.283, SHRUB * (.75 + w() * .5 + n2 * .5), Math.min(1, Math.max(0, .42 + n1 * 1.2 + n2)), Math.min(1, wood * 1.25), w(), ...slope(x, z, i)], 1);
    const dens = Math.min(1, rim * (d < 5 ? .95 : 1.12 - d * .050) + n1 * 1.25) * (1 - .8 * wood) * (.45 + .55 * sky); if (d < 1.5 && n1 * 2.2 + (d - .15) * .55 + (w() - .5) * .5 < .12) return; /* grass comes to the road in tongues, not along a line */ if (dens < .08) return;
    const h = (.12 + .21 * Math.min(1, d / 1.6)) * (1 + n2 * .9 + n1 * .5) * (.8 + w() * .4), dry = Math.min(1, Math.max(0, .42 + n2 * 1.3 + n1 * .5 + .38 * Math.max(0, 1 - d / 1.4))); keep([x, st.ground(x, z, i), z, w() * 6.283, Math.max(.07, h), dry, dens, w(), ...slope(x, z, i)], 0); }
  function slope(x, z, i) { const y = st.ground(x, z, i), lim = v => Math.max(-1.2, Math.min(1.2, v * 2)); return [lim(st.ground(x + .5, z, i) - y), lim(st.ground(x, z + .5, i) - y)]; }
  function keep(p, kind) { const k = key(Math.floor(p[0] / C), Math.floor(p[2] / C)); (cell.get(k) || cell.set(k, [[], []]).get(k))[kind].push(...p); }
  for (const c of cell.values()) for (const k of [0, 1]) c[k] = Float32Array.from(c[k]);
  let lx = 1e9, lz = 0, ld = 0; const far2 = far * far, R = Math.ceil(far / C), R0 = RING[0] * RING[0], R1 = LAST > 1 ? RING[1] * RING[1] : 0;
  return (c, dir, lean) => { const an = Math.atan2(dir.x, dir.z); if (Math.hypot(c.x - lx, c.z - lz) < .5 && Math.abs(an - ld) < .06) return; lx = c.x; lz = c.z; ld = an; for (const s of sets) for (const o of s) o.geometry.instanceCount = 0; const a = Math.floor(c.x / C), b = Math.floor(c.z / C), l = Math.hypot(dir.x, dir.z) || 1, ux = dir.x / l, uz = dir.z / l;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const cl = cell.get(key(a + i, b + j)); if (cl) for (let k = 0; k < 2; k++) { const p = cl[k]; for (let u = 0; u < p.length; u += 10) { const dx = p[u] - c.x, dz = p[u + 2] - c.z, d2 = dx * dx + dz * dz; if (d2 > far2) continue; const f = dx * ux + dz * uz + lean, sd = Math.abs(dx * uz - dz * ux); if (f < -1.5 || sd > f * 1.25 + 3.5) continue;
      const o = sets[k][d2 < R0 ? 0 : d2 < R1 ? 1 : LAST], g = o.geometry; if (g.instanceCount >= o.cap) continue; const n = g.instanceCount++, n4 = n * 4, at = g.attributes, iP = at.iP.array, iS = at.iS.array, iN = at.iN.array; for (let e = 0; e < 4; e++) { iP[n4 + e] = p[u + e]; iS[n4 + e] = p[u + 4 + e]; } iN[n * 2] = p[u + 8]; iN[n * 2 + 1] = p[u + 9]; } } }
    for (const s of sets) for (const o of s) { const g = o.geometry, n = g.instanceCount; o.visible = n > 0; if (n) for (const k of ['iP', 'iS', 'iN']) { const b = g.attributes[k]; b.clearUpdateRanges(); b.addUpdateRange(0, n * b.itemSize); b.needsUpdate = true; } } };
}
