import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { STAGES, W, buildStage, rng } from './stage.js';
import { newCar, place, step, speedPlan, robot } from './sim.js';
import { Slide } from './slide.js';
import { throwUp, water } from './spray.js';
import { Dust, loadDust } from './dust.js';
import { LOOK, sky, buildWorld, loadAssets, loadFar, pictures, stripMaterials } from './world.js';
import { TAIL, TAILS, hides, stands } from './under.js';
import { ridges } from './scenery.js';
import { haze, Glow, treeStrip, mirror, inPaint } from './air.js';
import { TREE } from './forest.js';
import { Cockpit } from './cockpit.js';
import { Shadows, surround } from './light.js';
import { loadShade, useShade, skyAt } from './shade.js';
import { Pace } from './pace.js';
import { setup, squeeze, sweep } from './squeeze.js';
import { picture, rich } from './pictures.js';
import { Film, FINE, MORE } from './film.js';
import { Sound } from './sound.js';
import { Pads } from './touch.js'; import { Screen } from './screen.js';
import { Watch, VIEWS } from './watch.js';
import { PadMenu, firstPad, Rumble } from './gamepad.js';
import { go as finer, hold, reset } from './detail.js';
import { track, get, carPart, tell, cover, uncover, fail } from './loading.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const MEDAL = { forest: [85, 95, 111], mountain: [92, 104, 122] }, WETTER = { forest: 3, mountain: 3 }, MN = ['金牌', '銀牌', '銅牌'], MC = ['#f2c14a', '#cfd6dc', '#d08b57'];
const store = { get(k, d) { try { const v = localStorage.getItem('rally27.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rally27.' + k, JSON.stringify(v)); } catch { } } };
const opt = Object.assign({ stage: 'forest', time: 'dusk', assist: '1', cam: 0 }, store.get('opt', {})); if (!STAGES[opt.stage]) opt.stage = 'forest'; if (!LOOK[opt.time]) opt.time = 'dusk';
let wide = false; const gpu = (() => { try { const x = document.createElement('canvas').getContext('webgl2'), e = x.getExtension('WEBGL_debug_renderer_info'); wide = !!x.getExtension('EXT_color_buffer_float'); return String(x.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : x.RENDERER)); } catch { return ''; } })();
if (opt.q === undefined) opt.q = matchMedia('(pointer:coarse)').matches || /UHD|HD Graphics|Iris|Mali|Adreno|SwiftShader|Basic Render/i.test(gpu) ? '0' : '1';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, dry = () => !LOOK[opt.time].rain, medals = id => MEDAL[id].map(x => x + (dry() ? 0 : WETTER[id])), sgn = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2);

// ---------- renderer ----------
const soft = opt.q !== '1' || !wide; // fine quality softens edges in a buffer of its own (film.js), so its canvas need not do it again
const cvs = $('view'), R = new T.WebGLRenderer({ canvas: cvs, antialias: soft, context: cvs.getContext('webgl2', { alpha: false, antialias: soft, stencil: false, powerPreference: 'high-performance' }) });
R.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.material.id - b.material.id || (a.object.near ?? a.z) - (b.object.near ?? b.z) || a.id - b.id); // near: see world.js; what is in front goes first and spares the work behind it
// The drivers of these collect what they are told and start late, so the chip would wait for the script and then not be done in time. Handed over bit by bit, it begins at once, and there is time for a third more points.
// Chips that draw in tiles (phones, tablets, Macs) would have to put each picture away and fetch it again each time.
const eager = !touch && /Windows NT|X11; Linux/.test(navigator.userAgent); if (eager) { const gl = R.getContext(), f = R.renderBufferDirect; let n = 0; R.renderBufferDirect = (cam, scene, geo, mat, o, group) => { f(cam, scene, geo, mat, o, group); if (++n % 32 === 0) gl.flush(); }; }
R.debug.checkShaderErrors = /^(localhost|127\.)/.test(location.hostname); // asking for messages makes the page wait for each shader
setup(R, /SwiftShader|Basic Render|llvmpipe/i.test(gpu));
// Fine quality puts the picture on the canvas together from smaller ones (film.js), so the canvas stays finer than what is drawn, in few steps, as each change of its size costs a picture or two.
let ratio = 1, most = 1; const grid = () => { if (opt.q !== '1' || !film.ok) { R.setPixelRatio(ratio); return; } const c = Math.min(most, Math.round(ratio * MORE * 8) / 8); if (R.getPixelRatio() !== c) R.setPixelRatio(c); film.part = ratio / c; };
const setQ = () => { most = ratio = Math.min(devicePixelRatio || 1, opt.q === '1' ? 1.75 : touch ? 1.35 : 1); grid(); const as = 'pace' + opt.q; pace.limits(ratio, Math.min(ratio, opt.q === '1' && film.ok ? touch ? .6 : .5 : touch ? .75 : .6), store.get(as), v => store.set(as, v)); shade.size(opt.q === '1'); MAT.paint.clearcoat = .8; MAT.paint.roughness = 1; }; R.toneMapping = T.CustomToneMapping; // see film.js
const scene = new T.Scene(), cam = new T.PerspectiveCamera(58, 1, .12, 3000); sweep(scene);
const shade = new Shadows(R, scene), sun = shade.sun, hemi = new T.HemisphereLight(); scene.add(hemi); const pace = new Pace(r => { ratio = r; grid(); }); pace.clock(R.getContext()); if (eager) pace.other = 1.5;
let stale = 1; const size = () => { stale = opt.q === '1' ? 12 : 1; /* pictures to draw though the game stands still: in fine quality it takes some to make one */ const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
let envT, strip, dust, skyO, world, st, look, plan, ace; addEventListener('resize', size); cvs.addEventListener('webglcontextrestored', () => { size(); reset(); pace.clock(R.getContext()); });

// ---------- car ----------
const dirt = { value: 0 }, dry_ = { value: 1 }, splash = { value: null }, car = { root: new T.Group(), body: new T.Group(), wheels: [], ghost: null }; scene.add(car.root); car.root.add(car.body);
const muddy = m => { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f && f(s); s.uniforms.uDirt = dirt; s.uniforms.uDry = dry_; s.uniforms.tMud = splash; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position*1e-4;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDirt,uDry;uniform sampler2D tMud;varying vec3 vO;float dh(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.72)))*43758.55);}float dn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z);}float dk;')
    .replace('#include <color_fragment>', `#include <color_fragment>\n{float n=dn(vO*vec3(5.,7.,4.))*.55+dn(vO*vec3(24.,30.,17.))*.3+dn(vO*70.)*.22;float lo=1.-smoothstep(.20,1.05,vO.y+(.35-.35*smoothstep(-.2,1.9,vO.z)));dk=smoothstep(.62,.95,n*.75+lo*.62*uDirt+uDirt*.12)*min(1.,uDirt*1.4);dk=max(dk,lo*uDirt*.42);float up=(vO.y-.14)/1.45+(1.-uDirt)*.5+.10-.16*smoothstep(.2,1.9,vO.z);float mk=texture2D(tMud,vec2((vO.z+vO.x)*.46,clamp(1.-up,.01,.99))).r;/* splashes, higher up as the run goes on */dk=max(dk,smoothstep(.30,.65,mk)*min(1.,uDirt*3.)*.92);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.145,.082)*(.7+n*.6),dk*.93);/* dust settles on what faces up, thinner where the wind streaks it */vec3 fu=cross(dFdx(vO),dFdy(vO));float sd=smoothstep(.55,.95,abs(fu.y)/(length(fu)+1e-9))*uDry*uDirt*(.35+.65*uDirt)*(.30+.55*n+.35*dn(vO*vec3(42.,9.,3.)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.29,.19),min(.62,sd*.75));dk=max(dk,min(.8,sd));}`)
    .replace('#include <normal_fragment_begin>', 'roughnessFactor=mix(roughnessFactor,.95,dk);\n#include <normal_fragment_begin>'); }; return m; };
const std = o => new T.MeshStandardMaterial({ vertexColors: true, ...o }), phys = o => new T.MeshPhysicalMaterial({ vertexColors: true, ...o });
// How open a spot is to its surroundings (0 to 1, worked out by tools/blender/car.py): what hides it from the sky takes light from all around away, and some of the sun's as well.
const corners = (m, open) => { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f && f(s); s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', `{float o=clamp(${open},0.,1.),d=.35+.65*smoothstep(0.,.7,o);o=.13+.87*o;reflectedLight.indirectDiffuse*=o;reflectedLight.indirectSpecular*=o*(.35+.65*o);reflectedLight.directDiffuse*=d;reflectedLight.directSpecular*=d;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect*=o*o;clearcoatSpecularDirect*=d;\n#endif\n}`); }; return m; };
// roughness and metalness come with the vertices (_rm), and as a third number how hidden they are, so that all solid parts of the car are drawn in one go
const byVertex = (m, own) => { const f = m.onBeforeCompile; m.side = T.DoubleSide; m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 _rm;varying vec3 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM=_rm;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRM;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;\n#include <roughnessmap_fragment>').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;'); s.fragmentShader = s.fragmentShader.replace('float roughnessFactor=vRM.x;\n#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;'); f && f(s); }; return own ? m : corners(m, '1.-vRM.z'); };
const paint = muddy(phys({ vertexColors: false, side: T.DoubleSide, roughness: 1, metalness: 0, clearcoat: .8, clearcoatRoughness: .08 })); { const f = paint.onBeforeCompile; paint.onBeforeCompile = s => { f(s); inPaint(s); s.fragmentShader = s.fragmentShader // seams and screws: dark and dull inside, dirt gathers there, their edges catch the light. The picture has one more colour than a direction needs, and that holds how deep in a spot is.
    .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_NORMALMAP\nvec3 seam=texture2D(normalMap,vNormalMapUv).xyz;\n#endif')
    .replace('#include <normal_fragment_begin>', '#ifdef USE_NORMALMAP\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.066,.042),seam.z*min(.7,uDirt*1.5))*(1.-.86*seam.z);roughnessFactor=mix(roughnessFactor,.95,seam.z);\n#endif\n#include <normal_fragment_begin>')
    .replace('#include <normal_fragment_maps>', '#ifdef USE_NORMALMAP\n{vec2 e=seam.xy*2.-254./255.;e*=smoothstep(.02,.07,length(e))*normalScale;/* flat paint stays a clean mirror */normal=normalize(tbn*vec3(e,sqrt(max(.05,1.-dot(e,e)))));}\n#endif')
    .replace('#include <clearcoat_normal_fragment_maps>', '#ifdef USE_NORMALMAP\nclearcoatNormal=normal;\n#endif')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-smoothstep(.42,.75,roughnessFactor);material.clearcoatF0=vec3(.13);\n#endif'); }; corners(paint, 'texelRoughness.r'); paint.normalScale.set(1, -1); } // no varnish shine on mud
const MAT = { paint, vinyl: muddy(byVertex(std({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -40 }))), wtext: byVertex(std({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })), proj: std({ roughness: .12, metalness: .75, emissive: 0xfff0cf, emissiveIntensity: .1 }), dark: muddy(byVertex(std({}))), cabin: byVertex(std({})), helm: byVertex(std({})), hub: byVertex(std({})), glass: new T.MeshStandardMaterial({ color: 0x10181c, defines: { STANDARD: '', MIRROR_BASE: '' }, roughness: .04, metalness: .1, transparent: true, opacity: .36, depthWrite: false }), lens: new T.MeshStandardMaterial({ color: 0x9a0a08, emissive: 0xff1a0c, emissiveIntensity: .04, roughness: .08, transparent: true, opacity: .5, depthWrite: false }), lamp: std({ roughness: .2, emissive: 0xfff0cf, emissiveIntensity: 1.6 }), tail: std({ roughness: .3, emissive: 0xff0a04, emissiveIntensity: .5 }), tyre: byVertex(std({})), rim: byVertex(std({})) };
const cock = new Cockpit(R, shade, () => byVertex(std({}), true) /* brings shade of its own */); car.body.add(cock.root);
const skin = {}; function dress(hq) { // the painted shell has pictures: colours with baked mud, how open and how glossy each spot is, and the edges of its panels (not on phones in smooth quality)
  hq = rich(hq);
  const pic = (u, srgb) => skin[u] ||= picture(u).then(i => { const t = new T.Texture(i); t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (u === 'mud.webp') t.wrapS = T.MirroredRepeatWrapping; t.needsUpdate = true; return squeeze(t); });
  return Promise.all([pic(hq ? 'carpaint.webp' : 'carpaint_s.webp', true), pic('carpaint_r.webp'), pic('mud.webp'), hq && pic('carpaint_n.webp')]).then(([a, b, m, n]) => { splash.value = cock.mud.value = m; MAT.paint.map = a; MAT.paint.roughnessMap = b; MAT.paint.normalMap = n || null; MAT.paint.needsUpdate = true; });
}
MAT.glass.onBeforeCompile = inPaint; const glow = new Glow(R), film = new Film(R);
const BEAM = 1500, beam = new T.SpotLight(0xfff0d8, 0, 190, .8, 1, 1.12); beam.position.set(0, .74, -2.05); beam.target.position.set(0, -.30, -30); car.body.add(beam, beam.target); // both headlights and the lamps between them, in one
// The car has three sets of triangles, joined from the same points: all of them (menu and bonnet view in fine quality), about half (car_low.json: the same in
// smooth quality), and about a quarter (car_far.json: while driving with the car some metres ahead, where the difference is less than a point on the screen).
const less = {}; async function loadLess() { await Promise.all([['low', 'car_low.json'], ['far', 'car_far.json']].map(async ([k, u]) => { if (less[k]) return;
  const [o] = await Promise.all([track(u, fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })), MeshoptDecoder.ready]), l = {};
  for (const k in o) { const [n, s] = o[k], b = atob(s), a = new Uint8Array(b.length), I = new Uint32Array(n); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(I.buffer), n, 4, a, 'TRIANGLES'); l[k] = I; } less[k] = l; })); }
// Only the points in use, in the order of their use: a chip that works through all points between the first and the last would else handle the whole car every time.
function packed(g, I) { const J = new Uint32Array(I.length), from = [], id = new Int32Array(g.attributes.position.count).fill(-1); for (let i = 0; i < I.length; i++) { let k = id[I[i]]; if (k < 0) { id[I[i]] = k = from.length; from.push(I[i]); } J[i] = k; }
  const at = {}; for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize, step = a.data ? a.data.stride : n, off = a.data ? a.offset : 0, src = a.data ? a.data.array : a.array, w = n === 3 && k !== 'color' ? 4 : n /* chips like steps of 4 */, out = new src.constructor(from.length * w); for (let i = 0; i < from.length; i++) for (let e = 0; e < n; e++) out[i * w + e] = src[from[i] * step + off + e]; at[k] = new T.BufferAttribute(out, w, a.normalized); }
  return { at, index: new T.BufferAttribute(from.length < 65536 ? Uint16Array.from(J) : J, 1) }; }
let detail = ''; function carDetail(hq, view) { // view: menu, bonnet, or behind the car. Fine quality always keeps all of the shell, whose mirror images show every dent.
  const want = view === 'behind' ? hq ? 'shell' : 'far' : hq ? 'all' : 'low'; if (want === detail || !less.low || !less.far) return; detail = want;
  for (const k in car.parts) { const g = car.parts[k].geometry, own = g.userData.own ||= { all: { at: { ...g.attributes }, index: g.index } }, w = want === 'shell' ? k === 'paint' ? 'all' : 'far' : want, from = w === 'far' && less.far[k] ? less.far : w !== 'all' && less.low[k] ? less.low : null, name = !from ? 'all' : from === less.far ? 'far' : 'low';
    const l = own[name] ||= packed({ attributes: own.all.at }, from[k]); if (g.index === l.index) continue; for (const n in l.at) g.setAttribute(n, l.at[n]); g.setIndex(l.index); } }
async function loadCar() { carPart(0);
  const res = await get('car.json'); if (!res.ok) throw new Error(res.status); const rd = res.body.getReader(), parts = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; carPart(n / 2.73e6); } carPart(1);
  const raw = new Uint8Array(n); let o = 0; for (const p of parts) { raw.set(p, o); o += p.length; }
  // car.json holds the binary glTF model as base64 pieces (each a multiple of 4 characters)
  const bin = atob(JSON.parse(new TextDecoder().decode(raw)).join('')), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer, ''), by = {}; g.scene.traverse(m => { if (m.isMesh) by[m.name] = m; });
  const c = new T.Color(); for (const k in by) { const m = by[k], a = m.geometry.attributes.color; if (a) { const f = new Uint16Array(a.count * 3); for (let i = 0; i < a.count; i++) { c.setRGB(a.getX(i), a.getY(i), a.getZ(i), T.SRGBColorSpace); const i3 = i * 3; f[i3] = c.r * 65535 + .5; f[i3 + 1] = c.g * 65535 + .5; f[i3 + 2] = c.b * 65535 + .5; } m.geometry.setAttribute('color', new T.BufferAttribute(f, 3, true)); } m.receiveShadow = !['glass', 'lens', 'lamp', 'proj', 'tail'].includes(k); m.material = MAT[k.replace(/[FR]$/, '')] || MAT.dark; }
  for (const k of ['paint', 'vinyl', 'dark', 'cabin', 'glass', 'lens', 'wtext', 'lamp', 'proj', 'tail', 'helm']) if (by[k]) car.body.add(by[k]); car.helm = by.helm; by.vinyl.renderOrder = 1; by.glass.renderOrder = by.lens.renderOrder = 3; car.outer = [by.glass];
  for (const [x, z] of [[-.815, -1.29], [.815, -1.29], [-.815, 1.29], [.815, 1.29]]) { const piv = new T.Group(), sp = new T.Group(), hub = by[z < 0 ? 'hubF' : 'hubR'].clone(); piv.position.set(x, .349, z); for (const k of ['tyre', 'rim']) { const m = by[k].clone(); if (x > 0) m.rotation.y = Math.PI; sp.add(m); } if (x > 0) hub.scale.x *= -1; piv.add(sp, hub); car.root.add(piv); car.wheels.push({ piv, sp, x, z }); }
  car.root.updateMatrixWorld(true); shade.carShape([[by.paint, [by.paint, by.dark]], ...car.wheels.map(w => [w.sp.children[0], w.sp.children])]);
  { // exhaust flame, seen for a moment on gear changes and when the driver lifts off: three short tongues of fire behind each other that face the viewer, each time turned another way
    const ld = new T.TextureLoader(), u = 'flame.webp', ft = ld.load(u); ft.colorSpace = T.SRGBColorSpace; const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('aB', new T.InstancedBufferAttribute(new Float32Array([.04, .10, 0, .13, .13, 1, .24, .15, 2]), 3)); g.instanceCount = 3;
    const un = { uF: FINE, t: { value: ft }, uA: { value: 0 }, uR: { value: 0 } }, m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: un, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, // brief, see film.js
      vertexShader: 'attribute vec3 aB;uniform float uA,uR;varying vec2 v,w;varying float k,t0;void main(){float a=uR*(1.+aB.z)*2.3+aB.z*2.1,s=aB.y*(1.6-.5*uA);w=position.xy*2.;v=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;k=aB.z;t0=a;vec4 p=modelViewMatrix*vec4(0.,0.,aB.x*(1.4-.4*uA),1.);p.xy+=(position.xy+vec2(sin(a*1.7),cos(a*2.3))*.10*aB.z)*s*1.7;gl_Position=projectionMatrix*p;}',
      // ragged tongues with soft, thin edges: deep orange outside, yellow where the gas is thick, and a small white heart at the mouth of the pipe
      fragmentShader: 'uniform sampler2D t;uniform float uA,uF;varying vec2 v,w;varying float k,t0;void main(){float r=length(w),g=atan(w.y,w.x),edge=.55+.17*sin(g*3.+t0)+.11*sin(g*7.-t0*2.7);float n=texture2D(t,vec2(.56+.09*k,.5)+v*vec2(.26,.62)).r;n*=n;float body=smoothstep(edge+.30,edge-.40,r)*smoothstep(1.,.8,r),heat=n*(1.-r*.8);vec3 c=mix(vec3(.85,.13,.015),vec3(1.,.56,.13),smoothstep(.12,.75,heat))*body*(.18+1.05*n)*(.85-.22*k)+vec3(1.,.80,.55)*exp(-r*r*24.)*(1.-.45*k)*.55+vec3(1.,.42,.10)*exp(-r*r*4.5)*(1.-r*r*.5)*step(r,1.)*.07;gl_FragColor=vec4(c*uA*1.4,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb*=1.-.68*uF;gl_FragColor.a=uF*min(1.,max(c.r,c.g)*uA*1.8);}' }));
    m.position.set(0, .384, 1.98); m.frustumCulled = false; m.renderOrder = 6; m.visible = false; car.body.add(m); car.fm = { set opacity(a) { m.visible = a > .01; un.uA.value = a; }, turn: a => un.uR.value = a }; }
  { // the headlights as they shine into the eye of someone in front of the car: only seen when the car drives alone (watch.js)
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.65, .67, -2.0, .65, .67, -2.0], 3)); const un = { uF: FINE, uA: { value: 1 }, h: { value: 600 } }, m = car.flare = new T.Points(g, new T.ShaderMaterial({ uniforms: un, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'uniform float uA,h;varying float a;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vec3 e=normalize(-p.xyz),f=normalize((modelViewMatrix*vec4(0.,-.03,-1.,0.)).xyz);float k=max(0.,dot(e,f));a=uA*(k*k*k*.30+.70*pow(k,24.));if(a<.004){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}p.xyz+=e*.14;gl_Position=projectionMatrix*p;gl_PointSize=clamp((.5+1.5*a)*h*.5*projectionMatrix[1][1]/-p.z,6.,h*.5);}',
      fragmentShader: 'uniform float uF;varying float a;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4((vec3(1.,.96,.88)*exp(-r*70.)*5.+vec3(1.,.86,.66)*(exp(-r*14.)*.5+.10*(1.-r)*(1.-r)))*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb*=1.-.68*uF;}' }));
    m.frustumCulled = false; m.renderOrder = 6; m.visible = false; m.onBeforeRender = R => { un.h.value = (R.getRenderTarget() || R.domElement).height; }; car.body.add(m);
  }
  { // the soft glow around the rear lights, as a lens or the eye sees it around a lit lamp: a round spot worked out without a picture, only for who stands behind the car
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.59, .9, 1.88, .59, .9, 1.88], 3)); const un = { uF: FINE, uA: car.tailGlow = { value: 0 }, h: { value: 600 } }, m = new T.Points(g, new T.ShaderMaterial({ uniforms: un, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'uniform float uA,h;varying float a;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vec3 e=normalize(-p.xyz),f=normalize((modelViewMatrix*vec4(0.,0.,1.,0.)).xyz);a=uA*smoothstep(.15,.8,dot(e,f));if(a<.004){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}p.xyz+=e*.2;gl_Position=projectionMatrix*p;gl_PointSize=min(.66*h*.5*projectionMatrix[1][1]/-p.z,h*.3);}',
      fragmentShader: 'uniform float uF;varying float a;void main(){vec2 q=(gl_PointCoord*2.-1.)*vec2(1.,1.7);float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vec3(1.,.035,.012)*exp(-r*4.)*(1.-r)*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb*=1.-.68*uF;}' }));
    m.frustumCulled = false; m.renderOrder = 6; m.onBeforeRender = R => { un.h.value = (R.getRenderTarget() || R.domElement).height; }; car.body.add(m);
  }
  hides(car.wheels);
  car.parts = by; // ghost of the best run
  const gm = new T.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: .20, depthWrite: false }), gh = new T.Group(); for (const k of ['paint', 'dark']) { const m = by[k].clone(); m.material = gm; m.receiveShadow = false; gh.add(m); } for (const w of car.wheels) { const m = by.tyre.clone(); if (w.x > 0) m.rotation.y = Math.PI; m.material = gm; m.position.copy(w.piv.position); gh.add(m); } gh.visible = false; scene.add(gh); car.ghost = gh;
}

// ---------- state ----------
const G = window.__rally = { mode: 'load', t: 0, clock: 0, pen: 0, count: 0, splits: [], rec: [], best: null, noteI: 0, auto: false, c: null };
const snd = new Sound(); snd.mute = !!store.get('mute', false); const pads = new Pads(touch, store.get('touch', {}), v => store.set('touch', v));
const full = new Screen({ get: () => pads.set.full, set: v => { pads.set.full = v; pads.save(pads.set); pads.mark(); } }, () => { if (!G.watch) pause(true); }); pads.onfull = on => on ? full.enter() : full.exit(); // leaving full screen pauses: the picture just changed shape under the player's hands
let built = '', carIn = null; const wait = ms => new Promise(r => setTimeout(r, ms));
async function prepare() { // builds the chosen stage and light
  const key = opt.stage + opt.time + opt.q; if (built === key) return; const go = $('go'); go.disabled = $('auto').disabled = true; go.textContent = '載入中'; await wait(40);
  setQ(); tell(built ? '準備素材' : '下載賽車與森林', 0); let next = st; const [through, far] = await Promise.all([loadShade(opt.stage, opt.q === '1'), loadFar(opt.time, opt.stage, opt.q === '1'), dress(opt.q === '1'), loadAssets(opt.q === '1'), loadDust(), carIn ||= loadCar(), opt.q === '1' || loadLess(), wait(0).then(() => { if (st?.id !== opt.stage) next = buildStage(opt.stage); }) /* the way itself needs no pictures */]); carDetail(opt.q === '1', 'menu'); if (opt.q === '1') loadLess().catch(() => { }); tell('鋪設賽段、種樹', .88); await wait(60); look = LOOK[opt.time]; st = next; useShade(st, through, opt.time === 'dusk' ? .7 : opt.time === 'fog' ? .2 : 0); plan = speedPlan(st, 7.2 * (look.grip || 1)); ace = new Slide(st, look.grip || 1); if (world) world.dispose(); if (skyO) { scene.remove(skyO); }
  dry_.value = look.rain ? 0 : 1; skyO = sky(look, scene, far.sky); if (far.hills) skyO.add(ridges(st, look, far.hills, far.data)); haze(look); strip?.dispose(); strip = treeStrip(R, stripMaterials(), look, TREE, rng(7)); mirror.uStrip.value = strip.texture; mirror.uLit.value.setScalar(1); if (opt.q !== '1') { glow.free(); film.free(); } scene.fog = new T.FogExp2(look.fog, look.fogD); sun.color.set(look.sun); sun.intensity = look.sunI; hemi.color.set(look.amb[0]); hemi.groundColor.set(look.amb[1]); hemi.intensity = look.amb[2]; R.toneMappingExposure = look.exp;
  { const p = new T.PMREMGenerator(R), s2 = new T.Scene(), s = skyO.clone(); s2.add(s); const f = new T.Mesh(new T.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: opt.time === 'night' ? 0x0a0d12 : look.rain ? 0x24231f : 0x4b3d2a })); f.position.y = -12; s2.add(f); const e = p.fromScene(s2, .02, 1, 3000); envT?.dispose(); envT = e; surround(R, e); scene.environment = e.texture; scene.environmentIntensity = look.env; f.geometry.dispose(); f.material.dispose(); p.dispose(); }
  const night = opt.time === 'night', lamps = opt.time !== 'dusk'; FINE.value = opt.q === '1' && film.ok ? 1 : 0; beam.intensity = night ? BEAM : 0; beam.visible = night; MAT.lamp.emissiveIntensity = lamps ? 5 : 1.8; MAT.proj.emissiveIntensity = lamps ? 6 : .1;
  world = buildWorld(st, look, scene, opt.q === '1', R); shade.stage(world.root, st, look.dir, opt.time === 'night' ? .022 : 0, world.gravel?.mesh); film.puffs = dust ||= new Dust(TAIL, TAILS, touch ? 380 : 640); dust.u.cW.value.setRGB(...look.water);
  dust.u.c.value.setRGB(...look.dust); dust.u.uSun.value.set(...look.dir).normalize(); dust.u.uL.value.set(...look.puff); dust.clear(); size();
  await shaders();
  tell('打開車燈，準備出發', .95); await wait(60); built = key; G.st = st; G.c = fresh(); G.c.x0 = 0; loadBest(); go.disabled = $('auto').disabled = false; go.textContent = '出發'; menuCam = 0;
}
// Has the graphics driver build all shaders of the stage, side by side where it can. Left to the picture that first needs one, that picture would come late.
async function shaders() {
  const fine = opt.q === '1' && film.ok, to = R.getRenderTarget(); if (fine) { film.fit(); R.setRenderTarget(film.full); } // the kind of picture drawn to is part of a shader
  const all = [fine ? film.squeezed(() => R.compileAsync(scene, cam)) : R.compileAsync(scene, cam)]; if (fine) { R.setRenderTarget(film.mist); } all.push(R.compileAsync(dust.scene, cam)); if (fine) { R.setRenderTarget(film.a); all.push(...film.compile(), ...glow.compile(film.a)); } R.setRenderTarget(to); await Promise.race([Promise.all(all), wait(20000)]);
}
const fresh = () => Object.assign(newCar(st), { grip: look.grip || 1 }), bkey = (id = opt.stage) => `best2.${id}${dry() ? '' : '.rain'}`; // rain has its own records. 2: since the stages got their banks, bridges and fords; what was driven on the old ones stays stored under best
 function loadBest() { G.best = store.get(bkey(), null); }
let menuCam = 0;
async function open() { cover(!built); hold(); try { await prepare(); menu(); draw(.016); await wait(30); uncover(); if (G.ready) finer(); } catch (e) { built = ''; fail(e); } } // the first picture is drawn behind the cover
function show(id) { for (const k of ['menu', 'pause', 'end']) $(k).hidden = k !== id; $('hud').hidden = id === 'menu' || id === 'end'; pads.clear(); padsUI(); size(); }
function padsUI() { $('touch').hidden = !pads.on; document.body.classList.toggle('touch', pads.on); } pads.onswitch = padsUI;
function begin() { if (!st || !world) return; snd.start(); full.start(); store.set('opt', opt); G.c = fresh(); G.mode = 'count'; G.count = 3.6; G.clock = G.pen = 0; G.splits = []; G.rec = []; G.noteI = 0; G.spoke = -1; dirt.value = 0; dust.clear(); world.skin.clear(); camV.set(0, 0, 0); camInit = true; $('split').textContent = ''; show(''); cvs.focus(); hud(true); }
function menu() { unwatch(); G.mode = 'menu'; G.c = fresh(); place(G.c, st, st.start + 15); dirt.value = .1; snd.idle(); show('menu'); }
function pause(on) { // works at any moment of a run, also while counting back in
  if (G.watch) { freeze(on); return; }
  if (on && (G.mode === 'run' || G.mode === 'count' || G.res > 0)) { if (G.mode !== 'pause') G.back = G.mode; G.mode = 'pause'; G.res = 0; $('msg').textContent = ''; $('ptxt').textContent = `${st.def.name}　已跑 ${fmt(G.clock + G.pen)}`; show('pause'); snd.idle(); $('pgo').focus(); }
  else if (!on && G.mode === 'pause' && !G.res) { show(''); cvs.focus(); last = 0; snd.start(); if (pads.on && G.back === 'run') { G.res = 3 * BEAT; flash('3', BEAT, true); snd.beep(440, .12); } else G.mode = G.back; }
}
const BEAT = .7; function countIn(dt) { const b = Math.ceil(G.res / BEAT); G.res -= dt; const a = Math.ceil(G.res / BEAT); if (G.res <= 0) { G.res = 0; G.mode = G.back; flash('GO', .6, true); snd.beep(880, .3); } else if (a !== b) { flash(String(a), BEAT, true); snd.beep(440, .12); } } // time to put the thumbs back
function rescue() { if (G.mode !== 'run') return; was.c = null; const s = clamp(Math.max(st.start - 6, G.c.s - 4), 0, st.finish - 6); place(G.c, st, s); G.pen += 3; flash('回到賽道 +3 秒', 1.3); camInit = true; }
let flashT = 0; function flash(t, d, big) { const m = $('msg'); m.textContent = t; m.className = big ? '' : 's'; flashT = d; }
function finish() {
  const total = G.clock + G.pen, goal = medals(opt.stage), m = goal.findIndex(x => total <= x), old = G.best; G.mode = 'end'; snd.idle(); snd.horn();
  $('eh').textContent = old && total < old.t ? '新紀錄' : '抵達終點'; $('et').textContent = fmt(total); $('medal').hidden = false; $('medal').textContent = m < 0 ? `離銅牌還差 ${(total - goal[2]).toFixed(1)} 秒` : MN[m]; $('medal').style.background = m < 0 ? '#ffffff55' : MC[m];
  const rows = [['第一分段', G.splits[0], old && old.sp[0]], ['第二分段', G.splits[1], old && old.sp[1]], ['完賽', total, old && old.t]], tb = $('etab'); tb.textContent = ''; for (const [n, a, b] of rows) { const r = tb.insertRow(); r.insertCell().textContent = n; r.insertCell().textContent = a ? fmt(a) : ''; r.insertCell().textContent = b ? sgn(a - b) : ''; } if (G.pen) { const r = tb.insertRow(); r.insertCell().textContent = '回賽道罰時'; r.insertCell().textContent = `+${G.pen} 秒`; r.insertCell(); } const nx = m < 0 ? 2 : m - 1; if (nx >= 0) { const r = tb.insertRow(); r.insertCell().textContent = `${MN[nx]}標準`; r.insertCell().textContent = fmt(goal[nx]); r.insertCell(); }
  if (!G.auto && (!old || total < old.t)) { G.best = { t: total, sp: G.splits, g: G.rec }; store.set(bkey(), G.best); menuUI(); } setTimeout(() => { if (G.mode === 'end') { show('end'); $('ego').focus(); } }, 1500);
}

// ---------- self-driving, to enjoy the view (watch.js) ----------
// A run without a clock: no record, no medal and no ghost, and nothing of the player's settings changes. After the finish it starts anew by itself.
const eyes = new Watch(cvs, { tap: () => awake(document.body.classList.contains('quiet')), use: () => awake(true) }); let quiet = 0, tipT = 0, slowT = 0, lock = null;
function ride() { if (!st || !world) return; snd.start(); full.start(); G.watch = true; document.body.classList.add('watch'); eyes.stage(st, world.near); eyes.sight = look.fogD > .02 ? 44 : 1e9; car.flare.visible = opt.time !== 'dusk'; car.flare.material.uniforms.uA.value = opt.time === 'night' ? 1 : .7; eyes.pick(0, true); eyes.start(); off(st.start - 6); show(''); $('msg').textContent = ''; flashT = 0; $('split').textContent = ''; $('veil').classList.remove('on'); chips(); freeze(false); tip(); awake(true); stayOn(); cvs.focus(); }
function off(s) { G.c = fresh(); place(G.c, st, Math.max(st.start - 6, s)); G.mode = 'run'; G.gone = G.dark = slowT = lost = acc = 0; was.c = null; G.clock = G.pen = 0; G.splits = []; G.rec = []; if (s < st.start) { dirt.value = 0; world.skin.clear(); } dust.clear(); eyes.cut = true; eyes.spot = null; }
function unwatch() { if (!G.watch) return; G.watch = G.still = false; eyes.stop(); car.flare.visible = false; if (beam.visible) beam.intensity = BEAM; document.body.classList.remove('watch', 'quiet', 'still'); snd.near = 1; $('veil').classList.remove('on'); lock?.release?.().catch?.(() => { }); lock = null; }
function freeze(on) { G.still = on; document.body.classList.toggle('still', on); const b = $('bpau'); b.querySelector('span').textContent = on ? '繼續' : '暫停'; b.setAttribute('aria-label', on ? '繼續' : '暫停'); b.querySelector('path').setAttribute('d', on ? 'M4 2l12 7-12 7z' : 'M3 2h4v14H3zM11 2h4v14h-4z'); if (on) snd.idle(); else if (G.watch) { snd.start(); last = 0; } if (G.watch) awake(true); }
function awake(on) { quiet = on ? 4.5 : 0; document.body.classList.toggle('quiet', !on); } // the buttons go after a while, a touch brings them back
function tip() { const e = $('whint'); e.textContent = pads.on ? '單指拖曳轉動視角，雙指開合拉近或拉遠' : curPad ? '搖桿轉動視角，RT 拉近、LT 拉遠，Y 換視角' : '按住滑鼠拖曳轉動視角，滾輪拉近或拉遠'; tipT = 7; e.hidden = false; }
const view = i => { eyes.pick(i, false); chips(); awake(true); stale = 1; };
function chips() { const b = $('wviews'); if (!b.children.length) VIEWS.forEach((v, i) => { const e = document.createElement('button'); e.textContent = v.name; e.onclick = () => { view(i); cvs.focus(); }; b.append(e); }); [...b.children].forEach((e, i) => e.setAttribute('aria-pressed', i === eyes.view)); }
async function stayOn() { try { const l = await navigator.wakeLock?.request('screen'); if (G.watch) lock = l; else l?.release(); } catch { } } // nobody touches the screen for minutes: it should not go dark
document.addEventListener('visibilitychange', () => { if (!document.hidden && G.watch) stayOn(); });
function watching(dt) { // called for each picture
  if (quiet > 0 && (quiet -= dt) <= 0 && !document.body.classList.contains('pad')) awake(false); if (tipT > 0 && (tipT -= dt) <= 0) $('whint').hidden = true;
  { const p = curPad, dead = v => Math.abs(v || 0) > .14 ? v : 0, b = i => p?.buttons[i]?.value || 0, x = (K.r ? 1 : 0) - (K.l ? 1 : 0) + (p ? dead(p.axes[0]) + dead(p.axes[2]) + b(15) - b(14) : 0), y = (K.g ? 1 : 0) - (K.b ? 1 : 0) + (p ? -dead(p.axes[1]) - dead(p.axes[3]) + b(12) - b(13) : 0), z = (K.in ? 1 : 0) - (K.out ? 1 : 0) + b(7) - b(6); if (x || y || z) eyes.steer(-clamp(x, -1, 1), clamp(y, -1, 1), clamp(z, -1, 1), dt); }
  if (G.still) return; const c = G.c; slowT = G.gone ? 0 : Math.abs(c.w) < 1 ? slowT + dt : 0; if (c.s >= st.finish) G.gone += dt || .001;
  if (!G.dark && (G.gone > 2.6 || slowT > 4)) { G.dark = .001; $('veil').classList.add('on'); } // through black to the start, or on from here if the car hangs somewhere
  if (G.dark && (G.dark += dt) > .75) { off(G.gone ? st.start - 6 : c.s + 4); $('veil').classList.remove('on'); }
}

// ---------- input ----------
const K = {}, map = { ArrowUp: 'g', KeyW: 'g', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 'h' };
const ZOOM = { Equal: 'in', NumpadAdd: 'in', KeyE: 'in', Minus: 'out', NumpadSubtract: 'out', KeyQ: 'out' };
function watchKey(e, k) { awake(true); if (k === 'h') { if (e.target.closest?.('button')) return true; if (!e.repeat) freeze(!G.still); } else if (k || ZOOM[e.code]) K[k || ZOOM[e.code]] = 1; else if (/^(Digit|Numpad)[1-9]$/.test(e.code) && VIEWS[e.code.slice(-1) - 1]) view(e.code.slice(-1) - 1); else if (e.code === 'KeyC') view(eyes.view + 1); else return e.code === 'KeyR'; e.preventDefault(); return true; }
addEventListener('keydown', e => { const k = map[e.code]; if (G.watch && !e.ctrlKey && !e.metaKey && !e.altKey && watchKey(e, k)) return; if (k && (G.mode === 'run' || G.mode === 'count')) { K[k] = 1; pads.use(false); e.preventDefault(); return; } if (e.repeat) return; if (e.code === 'KeyC') camNext(); else if (e.code === 'KeyR') rescue(); else if (e.code === 'KeyM') muteT(); else if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey) full.toggle(); else if (e.code === 'KeyP' || e.code === 'Escape') pause(paused()); });
addEventListener('keyup', e => { const k = map[e.code] || ZOOM[e.code]; if (k) K[k] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; pads.clear(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
matchMedia('(orientation:portrait)').addEventListener('change', () => { if (pads.on && !full.ours() && !G.watch) pause(true); }); // the picture just changed shape under the player's hands
let curPad = null; const ctlOut = { steer: 0, gas: 0, brake: 0, hand: false };
function control() { const t = pads.v; let s = (K.l ? 1 : 0) - (K.r ? 1 : 0) || t.steer, gas = K.g ? 1 : t.gas, brake = K.b ? 1 : t.brake, hand = !!K.h || t.hand; const p = curPad; if (p) { const a = p.axes[0] || 0; if (Math.abs(a) > .2 || p.buttons[7]?.value > .2 || p.buttons[6]?.value > .2) rumble.used = 1; if (s || gas || brake) rumble.used = 0; if (Math.abs(a) > .1) s = -Math.sign(a) * ((Math.abs(a) - .1) / .9) ** 1.3; gas = Math.max(gas, p.buttons[7]?.value || 0); brake = Math.max(brake, p.buttons[6]?.value || 0); hand ||= padMenu.hand(p); if ((p.buttons[7]?.value || 0) > .3) pads.use(false); } ctlOut.steer = s; ctlOut.gas = gas; ctlOut.brake = brake; ctlOut.hand = hand; return ctlOut; }
const rumble = new Rumble(), paused = () => G.watch ? !G.still : G.mode !== 'pause' || G.res > 0; // what the pause key asks for
const camNext = () => { opt.cam = (opt.cam + 1) % 3; store.set('opt', opt); camInit = true; };
const muteT = () => { snd.setMute(!snd.mute); store.set('mute', snd.mute); $('pmu').textContent = snd.mute ? '開啟聲音' : '關閉聲音'; };
$('bcam').onclick = camNext; $('bres').onclick = rescue; $('bpau').onclick = () => pause(paused()); $('bquit').onclick = menu; $('auto').onclick = ride; $('pgo').onclick = () => { full.start(); pause(false); }; $('pre').onclick = $('ego').onclick = begin; $('pme').onclick = $('eme').onclick = menu; $('pmu').onclick = muteT; $('pmu').textContent = snd.mute ? '開啟聲音' : '關閉聲音'; $('go').onclick = begin;
$('enx').onclick = async () => { opt.stage = opt.stage === 'forest' ? 'mountain' : 'forest'; menuUI(); show('menu'); G.mode = 'load'; await open(); };
function menuUI() { const b = $('pstage'); b.textContent = ''; for (const id in STAGES) { const e = document.createElement('button'), s = document.createElement('strong'), rec = store.get(bkey(id), null); e.id = 's-' + id; s.textContent = STAGES[id].name; e.append(s, STAGES[id].sub, document.createElement('br'), rec ? `最佳 ${fmt(rec.t)}` : `金牌 ${fmt(medals(id)[0])}`); e.setAttribute('aria-pressed', opt.stage === id); e.onclick = () => pickO('stage', id); b.append(e); } for (const [w, k] of [['ptime', 'time'], ['passist', 'assist'], ['pq', 'q']]) for (const e of $(w).children) { e.setAttribute('aria-pressed', opt[k] === e.dataset.v); e.onclick = () => pickO(k, e.dataset.v); } }
let busy = Promise.resolve(); function pickO(k, v) { if (G.mode !== 'menu' || opt[k] === v) return; opt[k] = v; store.set('opt', opt); menuUI(); if (k === 'assist') return; G.mode = 'load'; busy = busy.then(open); }

const padMenu = new PadMenu(() => $('tset').open ? $('tset') : ['menu', 'pause', 'end'].map($).find(e => !e.hidden) || null, { pause: () => pause(paused()), camera: () => G.watch ? view(eyes.view + 1) : camNext(), rescue: () => G.watch || rescue(), leave: () => { if (G.watch) menu(); }, back(box, start) {
  if (box.id === 'tset') box.close(); else if (box.id === 'pause') pause(false); else if (start) box.querySelector('.go:not(:disabled)')?.click(); else if (box.id === 'end') menu(); } });

// ---------- pace notes ----------
const NUM = ['', '一', '二', '三', '四', '五', '六'], place_ = n => n.jump ? '飛躍' : n.ford ? '涉水' : n.bridge ? '窄橋' : '', label = n => place_(n) || (n.dir > 0 ? '左 ' : '右 ') + (n.lvl ? n.lvl : '髮夾') + (n.long ? ' 長' : '') + (n.closes ? ' 收緊' : ''), say = n => place_(n) || (n.dir > 0 ? '左' : '右') + (n.lvl ? NUM[n.lvl] : '髮夾') + (n.long ? '，長' : '') + (n.closes ? '，收緊' : ''); // closes: the bend gets tighter towards its end
function icon(n) { if (n.ford || n.bridge) return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${n.ford ? 'M2 8q2.5-3.5 5 0t5 0 5 0 5 0M2 14q2.5-3.5 5 0t5 0 5 0 5 0M2 20q2.5-3.5 5 0t5 0 5 0 5 0' : 'M2 14h20M5 14V8M12 14V8M19 14V8M2.5 8h19M4 21q8-9 16 0'}"/></svg>`; if (n.dir && !n.lvl) return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><g${n.dir > 0 ? '' : ' transform="matrix(-1 0 0 1 24 0)"'}><path d="M19 22V9.5a6 6 0 0 0-12 0V18"/><path d="m2.5 13.5 4.5 5 4.5-5"/></g></svg>`; if (n.jump) return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 19h5q5-13 13-9"/><path d="m15 5 5 5-6 3"/></svg>'; const a = [165, 110, 92, 72, 52, 34, 20][n.lvl] * Math.PI / 180, r = [4, 5, 6, 8, 11, 16, 26][n.lvl], x = 12 + (1 - Math.cos(a)) * r * -n.dir * 1, y = 15 - Math.sin(a) * r, dx = Math.sin(a) * -n.dir, dy = -Math.cos(a), q = 4.6, px = -dy, py = dx; return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22V15A${r} ${r} 0 0 ${n.dir > 0 ? 0 : 1} ${x} ${y}"/><path d="M${x - dx * q + px * q} ${y - dy * q + py * q}L${x} ${y}L${x - dx * q - px * q} ${y - dy * q - py * q}"/></svg>`; }
const H_TIME = $('time'), H_KMH = $('kmh'), H_GEAR = $('gear'), H_RPM = $('rpm').firstElementChild, H_PROG_BOX = $('prog'), H_PROG = H_PROG_BOX.firstElementChild, H_NOTES = $('notes'), H_THINT = $('thint'), H_MSG = $('msg');
let nk = '', pTime = '', pKmh = -1, pGear = '', pHot = false, pThint = null;
function notesUI(c) {
  const L = st.notes, v = Math.max(12, c.w), fin = st.finish - 5; let ai = -1, bi = -1;
  for (let i = 0; i < L.length; i++) { const n = L[i]; if (n.s >= fin) break; if (n.s + (n.jump ? 6 : n.len * .55) > c.s) { if (ai < 0) ai = i; else { bi = i; break; } } }
  const a = ai >= 0 ? L[ai] : null, b = bi >= 0 ? L[bi] : null, on = a && a.s - c.s < 25 + v * 3.2;
  const k = on ? ai + (a.s - c.s < 12 + v * .55 ? 'h' : '') + (b && b.s - c.s < 45 + v * 4.6 ? '+' : '') : '';
  if (k !== nk) { nk = k; H_NOTES.innerHTML = on ? `<div class="note${k.includes('h') ? ' hot' : ''}">${icon(a)}<span>${label(a)}</span></div>` + (k.includes('+') ? `<div class="note next">${icon(b)}<span>${label(b)}</span></div>` : '') : ''; }
  let j = -1; for (let i = Math.max(0, G.spoke + 1); i < L.length; i++) if (L[i].s > c.s + 4) { j = i; break; }
  if (j >= 0 && L[j].s - c.s < 18 + v * 2.7 && L[j].s < st.finish) { G.spoke = j; let t = say(L[j]); const nx = L[j + 1]; if (nx && nx.s - (L[j].s + (L[j].len || 14)) < 26 && nx.s < st.finish) { t += '，接' + say(nx); G.spoke = j + 1; } snd.speak(t); }
}

function hud(force) {
  const c = G.c, ts = fmt(G.clock + G.pen), kmh = Math.round(Math.hypot(c.w, c.u) * 3.6), gear = c.w < -.5 ? 'R' : String(c.gear), hot = c.rpm > .9;
  if (ts !== pTime) { pTime = ts; H_TIME.textContent = ts; }
  if (kmh !== pKmh) { pKmh = kmh; H_KMH.textContent = kmh; }
  if (gear !== pGear) { pGear = gear; H_GEAR.textContent = gear; }
  H_RPM.style.transform = `scaleX(${clamp(c.rpm, 0, 1)})`;
  if (hot !== pHot) { pHot = hot; H_RPM.style.background = hot ? '#ff5a1f' : ''; }
  const p = clamp((c.s - st.start) / (st.finish - st.start), 0, 1); H_PROG.style.transform = `scaleY(${p})`;
  if (force && !H_PROG_BOX.querySelector('b')) for (const q of [1 / 3, 2 / 3]) { const b = document.createElement('b'); b.style.bottom = q * 100 + '%'; H_PROG_BOX.append(b); }
  if (st) notesUI(c);
}

// ---------- camera ----------
const camP = new T.Vector3(), camV = new T.Vector3(), camL = new T.Vector3(), v1 = new T.Vector3(), v2 = new T.Vector3(), qn = new T.Quaternion(), eu = new T.Euler(0, 0, 0, 'YXZ'); let camInit = true, shake = 0, camYaw = 0;
// What the push of the car does to whoever watches: it leaves the camera behind and presses the driver into the seat, and the road shakes both. As smooth curves over time, so it is the same at 60 and at 120 pictures a second.
const push = { f: 0, s: 0 }, wave = (t, k) => Math.sin(t * 41 + k) * .45 + Math.sin(t * 67.3 + k * 2.1) * .33 + Math.sin(t * 97.1 + k * 3.7) * .22;
function inside(on) { // in the driver's seat the car itself is hidden once its pictures are here
  const full = cock.show(on); for (const m of car.body.children) if (m.isMesh) m.visible = !full; for (const w of car.wheels) w.piv.visible = !full; if (!full) for (const m of car.outer) m.visible = !on;
  if (full) cock.update(car.body, look, skyAt(G.v.x, G.v.z), HA, G.v.steer * 4.2, { gear: G.c.w < -.5 ? 'R' : G.c.gear, kmh: Math.round(Math.hypot(G.c.w, G.c.u) * 3.6), rpm: clamp(G.c.rpm, 0, 1), time: fmt(G.clock + G.pen), left: Math.max(0, Math.round((st.finish - G.c.s) / 10) * 10) }, G.t);
}
function camera(dt) {
  if (G.watch) { if (cam.view) cam.clearViewOffset(); carDetail(opt.q === '1', 'menu'); inside(VIEWS[eyes.view].id === 'in'); if (eyes.place(G.v, car.body, cam, dt, innerWidth < innerHeight)) film.fresh = true; if (beam.visible) { const c = G.v, k = clamp(-(Math.sin(c.yaw) * (cam.position.x - c.x) + Math.cos(c.yaw) * (cam.position.z - c.z)) / 26, 0, 1); beam.intensity = BEAM * (1 - .78 * k); } /* made for the driver's eye; to someone standing in it, the road would be plain white */ cam.updateProjectionMatrix(); camInit = true; return; }
  const c = G.v, v = Math.hypot(c.w, c.u);
  if (G.mode === 'menu' || G.mode === 'load') { menuCam += dt * (calm ? 0 : .10); carDetail(opt.q === '1', 'menu'); inside(false); const wide = innerWidth > 900, a = c.yaw + Math.PI + .62 + Math.sin(menuCam) * .42, d = wide ? 6.2 : innerWidth < innerHeight ? 9.6 : 6.8; camP.set(c.x + Math.sin(a) * d, c.y + 1.35, c.z + Math.cos(a) * d); const g = st ? st.ground(camP.x, camP.z, c.hint) + .5 : 0; camP.y = Math.max(camP.y, g); cam.position.copy(camP); cam.fov = 44; v1.set(c.x, c.y + .7, c.z); cam.lookAt(v1); if (wide) cam.setViewOffset(innerWidth, innerHeight, -210, 0, innerWidth, innerHeight); else if (innerWidth > innerHeight) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * .32, 0, innerWidth, innerHeight); else cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .32, innerWidth, innerHeight); cam.updateProjectionMatrix(); camInit = true; return; }
  { const k = calm ? 0 : 1 - Math.exp(-dt * 5); if (camInit) push.f = push.s = 0; push.f += (clamp(c.ax, -22, 12) - push.f) * k; push.s += (clamp(c.ay, -13, 13) - push.s) * k; } const rough = calm ? 0 : v * .00055 * (c.air > 0 ? .2 : 1 + (1 - c.surf) * 2.5);
  if (camInit) film.fresh = true; if (cam.view) cam.clearViewOffset(); carDetail(opt.q === '1', opt.cam === 1 ? 'bonnet' : 'behind'); inside(opt.cam === 2 && G.mode !== 'end');
  if (opt.cam === 0 || G.mode === 'end') { const slip = v > 5 && c.w > 0 ? Math.atan2(c.u, c.w) : 0, ty = c.yaw - slip * .62; if (camInit) camYaw = ty; camYaw += Math.atan2(Math.sin(ty - camYaw), Math.cos(ty - camYaw)) * Math.min(1, dt * 6.5); const d = 5.5 + v * .022 + clamp(push.f * .045, -.8, .45) + (G.mode === 'end' ? 2.5 : 0), sy = Math.sin(camYaw), cy = Math.cos(camYaw); v1.set(c.x + sy * d, c.y + 1.95, c.z + cy * d); const g = st.ground(v1.x, v1.z, c.hint) + 1.0; if (camInit) camP.copy(v1); camP.x = v1.x; camP.z = v1.z; camP.y += (Math.max(v1.y, g) - camP.y) * Math.min(1, dt * 7); v2.set(c.x - sy * 4.5, c.y + .95 + c.gp * 2.2, c.z - cy * 4.5); if (camInit) camL.copy(v2); camL.x = v2.x; camL.z = v2.z; camL.y += (v2.y - camL.y) * Math.min(1, dt * 9); cam.position.copy(camP); if (!calm) { shake *= 1 - 5 * dt; const s = shake * .03 + rough; cam.position.x += wave(G.t, 0) * s; cam.position.y += wave(G.t, 2) * s; } cam.lookAt(camL); cam.rotateZ(push.s * .0011); cam.fov = (innerWidth < innerHeight ? 72 : 56) + (calm ? 0 : v * .28); }
  else { const o = opt.cam === 1 ? [0, 1.32, -.65] /* before the windscreen, high enough to see the bonnet as a bonnet */ : [-.36, 1.13, -.13]; if (opt.cam === 2) { o[0] -= clamp(push.s * .0035, -.04, .04); o[2] += clamp(push.f * .003, -.05, .035); } v1.set(...o).applyMatrix4(car.body.matrixWorld); cam.position.copy(v1); car.body.getWorldQuaternion(qn); eu.setFromQuaternion(qn, 'YXZ'); eu.x = eu.x * .8 - (opt.cam === 2 ? .075 : .035); eu.z *= .7; eu.y += clamp(c.steer * .12, -.1, .1); if (!calm) { shake *= 1 - 5 * dt; const s = shake * .005 + rough * .09; eu.x += wave(G.t, 0) * s; eu.z += wave(G.t, 4) * s * .7; } cam.quaternion.setFromEuler(eu); cam.fov = (innerWidth < innerHeight ? 82 : 66) + (calm ? 0 : v * .14); }
  cam.updateProjectionMatrix(); camInit = false;
}

function pose() { // place the model on the ground the simulation gives
  const c = G.v; car.root.position.set(c.x, c.y - .024, c.z); car.root.rotation.set(c.gp, c.yaw, c.gr, 'YXZ'); car.body.position.y = c.sus; car.body.rotation.set(-c.pitch, 0, -c.roll * -1); const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), up = Math.cos(c.gp);
  for (let i = 0; i < 4; i++) { const w = car.wheels[i], X = c.x + cs * w.x + sn * w.z, Z = c.z - sn * w.x + cs * w.z, plane = c.y - Math.tan(c.gp) * w.z + Math.tan(c.gr) * w.x; w.piv.position.y = .349 + clamp(c['b' + i] - plane, -.2, .2) * up; w.piv.rotation.y = i < 2 ? c.steer : 0; w.sp.rotation.x = -c['s' + i]; w.wx = X; w.wz = Z; w.wy = c.air > 0 ? plane : st.ground(X, Z, c.hint); } // every wheel has its own height and speed
  stands(c.air > 0 ? Math.max(0, c.y - st.ground(c.x, c.z, c.hint)) : 0, c.w); if (car.helm) { car.helm.rotation.set(0, 0, 0); car.helm.rotateOnAxis(HA, c.steer * 4.2); } MAT.tail.emissiveIntensity = G.brk ? 14 : opt.time !== 'dusk' ? 3.5 : 3; MAT.lens.emissiveIntensity = G.brk ? 1.8 : opt.time !== 'dusk' ? .4 : .3; car.tailGlow.value = G.brk ? .9 : opt.time !== 'dusk' ? .25 : .2; /* rear lights are on in the evening too, and much brighter on the brakes */ TAIL.value.set(c.x + sn * 2.1, c.z + cs * 2.1, sn, cs); TAILS.value = G.brk ? .11 : opt.time !== 'dusk' ? .045 : 0;
}
const scrape = (c, v) => c.air > 0 ? 0 : Math.max(Math.abs(c.slipR) * v, c.scrub - 2.5); // how fast the rear tyres rub over the ground, sideways or spinning
const HA = new T.Vector3(0, .407, .914).normalize();

const inWater = [false, false, false, false], trod = [0, 1, 2, 3].map(() => ({ i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, e: 0, th: 0, on: false, ps: 0, po: 0 })); // trod: where each wheel touches the road, and where it did before
function effects(dt) { if (car.fm) { const c = G.c, lift = G.pg && !G.gas && c.rpm > .6; if ((c.shift > 0 && !G.ps) || lift) { G.fl = 1; car.fm.turn(Math.random() * 6.28); } G.ps = c.shift > 0; G.pg = G.gas; G.fl = Math.max(0, (G.fl || 0) - dt * 7); car.fm.opacity = G.fl * (.7 + Math.random() * .3); } const c = G.v, v = Math.hypot(c.w, c.u), slide = scrape(c, v), run = c.air <= 0 && v > 3; dirt.value = Math.min(1, dirt.value + dt * v * (.00035 + (1 - c.surf) * .0009 + c.wet * .0008)); const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
  if (run) for (let k = 0; k < 4; k++) { const mud = Math.random() < c.wet * 1.4 - .2, wet = !!look.rain || mud, w = car.wheels[k], rear = k > 1; if (c.load[k] < 150) { trod[k].on = false; continue; } /* off the ground */ const rate = (rear ? 1 : .35) * (v * .55 + slide * 3.4 + (G.gas ? 7 : 0)) * (c.surf > .4 ? 1 : .35) * (touch ? .34 : .5); let n = rate * dt + Math.random(); for (n = Math.floor(n); n > 0; n--) { const vx = -sn * c.w + cs * c.u, vz = -cs * c.w - sn * c.u, q = .28 + Math.random() * .2; dust.put(w.wx + (Math.random() - .5) * .3 + sn * .5, w.wy + .3, w.wz + (Math.random() - .5) * .3 + cs * .5, vx * q + (Math.random() - .5) * 2.4, .5 + Math.random() * 1.2, vz * q + (Math.random() - .5) * 2.4, .45 + Math.random() * .7 /* small at the tyre, so the ground under the car stays in view */, clamp(.20 + v * .010 + slide * .055, 0, .72) * (wet ? look.rain ? .38 - .24 * clamp(slide / 6, 0, 1) /* soaked ground gives no smoke, however much the car slides */ : .10 : 1), wet ? look.rain ? .6 + Math.random() * .7 : .3 + Math.random() * .4 : 1.3 + Math.random() * 1.9, slide > 2.5 ? .1 : 0); /* wet ground: a thin mist, and drops of water or mud thrown up by the tyres */ if (wet) for (let e = 0; e < 2; e++) { const f = .1 + Math.random() * .5; dust.put(w.wx + (Math.random() - .5) * .28, w.wy + .05 + Math.random() * .25, w.wz + (Math.random() - .5) * .28, vx * f + (Math.random() - .5) * 2.6, .8 + Math.random() * (1.2 + v * .11), vz * f + (Math.random() - .5) * 2.6, .02, .25 + Math.random() * .45, .35 + Math.random() * .35, mud ? 2.5 : 2); } if (rear && Math.random() < .5) dust.put(w.wx, w.wy + .08, w.wz, vx * .45 + (Math.random() - .5) * 5, 1.4 + Math.random() * 3.4, vz * .45 + (Math.random() - .5) * 5, .035 + Math.random() * .055, 1, .9, 1); }
    { const L = st.locate(w.wx, w.wz, c.hint, trod[k]), q = water(st, L.s, L.off, !!look.rain), rub = clamp((rear ? Math.max(Math.abs(c.slipR) * v, c.scrub - 1.5) : Math.abs(c.slipF) * v * .6) / 9 + (G.brk || G.hand && rear ? .35 : 0), 0, 1); // the ground under this wheel: a puddle, or a mark that it leaves
      if (L.on && Math.hypot(L.s - L.ps, L.off - L.po) < 3) world.skin.mark(L.ps, L.po, L.s, L.off, clamp(c.load[k] / 4200, .3, 1.3), rub); L.on = true; L.ps = L.s; L.po = L.off;
      if (world.gravel) { const a = k & 1 ? .8 : -.8, f = rear ? -1.26 : 1.29, w1 = c.w + c.r * a, u1 = c.u - c.r * f, wx = -sn * w1 + cs * u1, wz = -cs * w1 - sn * u1, tread = c['s' + k] - (L.turn ?? c['s' + k]), roll = dt ? tread * .325 / dt : w1; L.turn = c['s' + k]; world.gravel.roll(L.s, L.off, wx, wz, wx + sn * roll, wz + cs * roll, cs, -sn); } // stones fly
      if (q > .25) { throwUp(dust, k, w.wx, w.wy + (c.ford || 0) /* from the top of the water */, w.wz, -sn * c.w + cs * c.u, -cs * c.w - sn * c.u, cs, -sn, q, v, dt, touch); if (!inWater[k] && v > 6) snd.splash(q * Math.min(1, v / 28)); } inWater[k] = q > .25; } }
  else for (const L of trod) L.on = false;
  if (c.land > 1) { for (let i = 0; i < 16; i++) dust.put(c.x + (Math.random() - .5) * 2, c.y + .1, c.z + (Math.random() - .5) * 3, (Math.random() - .5) * 5 - sn * c.w * .3, .8, (Math.random() - .5) * 5 - cs * c.w * .3, 1, .3, 1.4, .2); shake = Math.min(3, c.land * .7); snd.thud(c.land * .16); } if (c.hit > 1.5) { shake = Math.min(5, c.hit * .5); snd.thud(c.hit * .12, 1); } }

// ---------- one simulation tick at 120 Hz ----------
const DT = 1 / 120; let lost = 0;
// Pictures rarely fall exactly on a tick, so the car is drawn between its last two ticks (G.v). Drawn at the last tick, it would move by fits and starts.
const MOVES = ['x', 'y', 'z', 'yaw', 'w', 'u', 'steer', 'gp', 'gr', 'sus', 'pitch', 'roll', 'b0', 'b1', 'b2', 'b3', 's0', 's1', 's2', 's3'], was = { c: null }, seen = {};
function keep(c) { was.c = c; for (const k of MOVES) was[k] = c[k]; }
function between(c, f) { Object.assign(seen, c); if (was.c === c && Math.hypot(c.x - was.x, c.z - was.z) < 2) for (const k of MOVES) seen[k] = was[k] + (c[k] - was[k]) * f; return seen; } // not after a jump to another place
function tick() {
  const c = G.c, run = G.mode === 'run', over = G.mode === 'end' || (G.watch && c.s >= st.finish), alone = !over && (G.auto || G.watch); /* the car drives itself, sideways and without the aid (slide.js); over the finish line the aid keeps it straight while it stops */ let u = G.mode === 'count' ? { steer: 0, gas: 0, brake: 0, hand: false } : over ? { steer: robot(c, st, plan).steer, gas: 0, brake: c.w > 1 ? G.watch ? .7 : .8 : 0, hand: false } : alone ? ace.drive(c, DT) : control();
  G.gas = u.gas; G.brk = u.brake > 0 && c.w > .5; G.hand = u.hand; if (G.mode === 'count') { G.rev = control().gas; c.rpm += (.2 + .52 * G.rev - c.rpm) * .06; return; }
  let landed = 0, hit = 0; step(c, st, u, DT, alone ? 0 : G.auto || G.watch ? 1 : +opt.assist, world.near); landed = c.land; hit = c.hit; G.land = Math.max(G.land || 0, landed); G.hit = Math.max(G.hit || 0, hit);
  if (!run || G.watch) return; const before = G.clock; G.clock += DT; if (Math.floor(G.clock * 10) > Math.floor(before * 10) && G.rec.length < 3000) G.rec.push([+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2), +c.yaw.toFixed(3)]);
  const p = (c.s - st.start) / (st.finish - st.start), k = G.splits.length; if (k < 2 && p >= (k + 1) / 3) { const t = G.clock + G.pen; G.splits.push(t); const b = G.best && G.best.sp[k]; $('split').textContent = b ? sgn(t - b) : fmt(t); $('split').className = b ? (t < b ? 'dn' : 'up') : ''; snd.beep(b && t > b ? 520 : 880, .16); setTimeout(() => $('split').textContent = '', 3500); }
  if (Math.abs(c.off) > 34 || c.dist > 45) { lost += DT; if (lost > .6) { lost = 0; rescue(); } } else lost = 0;
  if (c.s >= st.finish) finish();
}
let last = 0, acc = 0, padT = 0, shown = -1; // shown: the camera of the last picture
const _wayL = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, th: 0 };
function frame(now) {
  requestAnimationFrame(frame); const due = pace.due(now); curPad = firstPad(); padMenu.frame(Math.min(.1, padT ? (now - padT) / 1000 : 0)); padT = now; if (!due || !st || !world || !car.helm || G.hold || G.mode === 'load') return; let dt = last ? (now - last) / 1000 : 0; last = now; const real = Math.min(dt, .5); if (dt > .1) dt = .1; if (G.mode === 'pause' && !G.res && !stale && shown === opt.cam) return; /* the picture stands still: rest */ if (G.watch) { watching(real); if (G.still) { if (eyes.busy) stale = opt.q === '1' ? 12 : 1; if (!stale && shown === opt.cam) return; } } if (shown !== opt.cam) size(); pace.start(now); draw(dt); pace.stop(); stale = Math.max(0, stale - 1); shown = opt.cam;
  if ((G.mode === 'run' || G.mode === 'count') && !G.still) pace.frame(real); else pace.rest(); // keep it fluid on slower machines
}
function draw(dt, render = true) {
  const c = G.c, still = G.watch && G.still; if (!still) G.t += dt; G.land = G.hit = 0; if (G.res > 0) countIn(dt); const th = G.mode !== 'count' && !(G.res > 0); if (th !== pThint) { pThint = th; H_THINT.hidden = th; }
  if (G.mode === 'count') { const b = Math.ceil(G.count - .001); G.count -= dt; const a = Math.ceil(G.count - .001); if (G.count > 3) { } else if (a !== b || b > 3) { if (a >= 1 && a <= 3) { flash(String(a), 1.1, true); snd.beep(440, .18); } } if (G.count <= 0) { G.mode = 'run'; flash('GO', .9, true); snd.beep(880, .5); } }
  if (!still && (G.mode === 'run' || G.mode === 'count' || G.mode === 'end')) { acc += dt; let n = 0; while (acc >= DT && n < 14) { keep(c); tick(); acc -= DT; n++; } if (n >= 14) acc = 0; c.land = G.land; c.hit = G.hit; }
  const v = G.v = between(c, clamp(acc / DT, 0, 1));
  if (flashT > 0 && (flashT -= dt) <= 0) H_MSG.textContent = '';
  if (G.mode !== 'pause' && !still) { pose(); if (G.mode === 'run' || G.mode === 'end') { effects(dt); if (!calm) rumble.feel(dt, c, scrape(c, Math.hypot(c.w, c.u)), G.mode === 'run' && !G.watch); } if (G.watch) dust.go.copy(eyes.go); else dust.go.set(-Math.sin(v.yaw) * v.w, 0, -Math.cos(v.yaw) * v.w); dust.step(dt); }
  const gh = car.ghost, g = G.best && G.best.g; if (gh) { const q = Math.max(0, G.clock - DT + acc) * 10, i = Math.floor(q), f = q - i; gh.visible = !!(g && G.mode === 'run' && !G.watch && g[i + 1]); if (gh.visible) { const a = g[i], b = g[i + 1]; gh.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - .02, a[2] + (b[2] - a[2]) * f); gh.rotation.y = a[3] + (b[3] - a[3]) * f; if (gh.position.distanceTo(car.root.position) < 4) gh.visible = false; } }
  car.root.updateMatrixWorld(); camera(dt || .016); skyO.position.copy(cam.position); shade.follow(v.x, v.y, v.z, v.yaw, dt);
  world.update(G.t, v, cam.position, G.watch ? eyes : null); if (G.watch) snd.near = 1 / (1 + Math.max(0, eyes.far - 8) / 16); if (!still && (G.mode === 'run' || G.mode === 'count')) { if (!G.watch) hud(); snd.engine(c.rpm, G.gas || (G.mode === 'count' ? G.rev : c.w < -.8 && c.brk) || 0, Math.hypot(c.w, c.u), scrape(c, Math.hypot(c.w, c.u)), c.air > 0, c.surf, c.shift > 0, !!look.rain, c.gear, c.wet, st.spans.some(b => Math.abs(c.s - b.s) < b.long + .6), c.ford); }
  { const L = st.locate(v.x, v.z, v.hint, _wayL); mirror.uWay.value.set(-Math.sin(L.th), -Math.cos(L.th), L.s % 64, L.off); }
  if (render) shoot(dt);
}
function shoot(dt) { dust?.light(sun); if (opt.q !== '1') { film.plain(scene, cam); return; } film.draw(scene, cam, { dt, car: car.body, inside: cock.root.visible, still: calm || G.mode === 'menu', beam: beam.visible ? beam : null, sun: [...look.dir, look.near ?? 0], t: G.t }, (from, u) => glow.draw(cam, look, cock.root.visible ? .4 : 1, from, u)); }
Object.assign(G, { eyes, ride, surround, pads, pause, cock, shade, pace, draw, paint: shoot, film, begin, menu, opt, prepare, R, scene, cam, car, dust: () => dust, water });

// ---------- start ----------
menuUI(); show('menu'); size(); requestAnimationFrame(frame);
open().then(() => { G.ready = !!built; return built && cock.load(rich(opt.q === '1')).then(shaders).catch(e => console.warn('cockpit', e)); }).then(finer); // the inside of the car comes before the finer pictures
