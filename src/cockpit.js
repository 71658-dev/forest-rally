// The driver's view. The inside of the car is not drawn as a model: from the driver's seat it always looks the same, so
// it was rendered once from the full-detail car, all around, into pictures of its light from the sky, colour, surface
// direction and distance. Here sunlight, tree shadows and lamps are added to every spot live. Only the wheel and the
// display are real objects.
import * as T from 'three';
import { mirror } from './air.js';

const EYE = new T.Vector3(-.36, 1.13, -.13), HUB = new T.Vector3(-.36, .869, -.455), rad = Math.PI / 180;
const GLOW = .075, RED = new T.Color(1.6, .18, .10);
const YAW = 75, LOW = -56, HIGH = 48; // what the pictures cover, in degrees
const pic = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(u)); i.src = u; });

const LIGHT = `
  uniform sampler2D tA,tC,tN,tD; uniform highp sampler2DShadow mCar,mSun; uniform mat4 xCar,xSun; uniform vec2 sSun; uniform mat3 uRot; uniform vec3 uEye,uSun,uSunC,uAmb; varying vec3 vDir; varying float vLit;
  float soft(highp sampler2DShadow m,vec3 p){ return max(abs(p.x-.5),abs(p.y-.5))>.49?1.:texture(m,p); }
  // The mean over three by three places (wideCompare in light.js). From so near, the steps of the map would show as a torn edge, and a metre behind what throws the shadow sunlight has no sharp edge anyway.
  float wide(highp sampler2DShadow m,vec3 p){ if(max(abs(p.x-.5),abs(p.y-.5))>.49) return 1.; vec2 n=vec2(textureSize(m,0)),q=p.xy*n-.5,f=fract(q),b=floor(q)+.5,v=2.-f,w=1.+f; vec4 u=vec4(b-1.+1./v,b+1.+f/w)/n.xyxy; return (v.y*(v.x*texture(m,vec3(u.xy,p.z))+w.x*texture(m,vec3(u.zy,p.z)))+w.y*(v.x*texture(m,vec3(u.xw,p.z))+w.x*texture(m,vec3(u.zw,p.z))))/9.; }
  float sunAt(vec3 P){ vec3 a=(xCar*vec4(P,1.)).xyz,b=(xSun*vec4(P,1.)).xyz; float s=wide(mCar,a-vec3(0.,0.,.004)); return s>0.?s*(.5*soft(mSun,b)+.25*soft(mSun,b+vec3(1.5/sSun,0.))+.25*soft(mSun,b+vec3(-1.5/sSun.x,1.5/sSun.y,0.))):0.; }
  vec2 place(vec3 d){ return vec2(.5+atan(d.x,-d.z)/${(2 * YAW * rad).toFixed(6)},(asin(clamp(d.y,-1.,1.))+${(-LOW * rad).toFixed(6)})/${((HIGH - LOW) * rad).toFixed(6)}); }
`;
const VERT = `varying vec3 vDir; varying float vLit; uniform highp sampler2DShadow mSun; uniform mat4 xSun; uniform vec3 uEye;
  void main(){ vDir=position; vLit=0.; for(int i=0;i<9;i++){ vec3 o=vec3(float(i%3)-1.,.5,float(i/3)-1.),p=(xSun*vec4(uEye+o*.8,1.)).xyz; vLit+=texture(mSun,p)/9.; } gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

// The dust on the windows does not change, so it is worked out once, into a picture laid out like the others: how thick, and where no wiper goes.
const DUST = `varying vec2 v; float h2(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.55); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); }
  void main(){ float y=${(LOW * rad).toFixed(6)}+v.y*${((HIGH - LOW) * rad).toFixed(6)}, x=(v.x-.5)*${(2 * YAW * rad).toFixed(6)}; vec2 p=vec2(sin(x)*cos(y),sin(y))/max(cos(x)*cos(y),.25), q=vec2(p.x-.55,p.y+.62);
    float wipe=smoothstep(.98,1.02,length(q)+.012*n2(p*30.)); q=vec2(p.x+.55,p.y+.62); wipe=min(wipe,smoothstep(.98,1.02,length(q)+.012*n2(p*30.))); if(abs(p.x)>1.5) wipe=1.;
    float spots=smoothstep(.70,.95,n2(p*46.)*.6+n2(p*120.)*.45); gl_FragColor=vec4(((.35+.65*n2(p*5.))*(.4+.6*n2(p*60.))*mix(.35,1.,wipe)+spots*.5)/1.5,wipe,0.,1.); }`;

// The glass of the door mirror is a plain grey plate in the pictures. It shows the way back instead: sky, the strip of trees that
// the paint uses too, the road and its verge, all sliding away from the car.
const GLASS = `
  uniform sampler2D uStrip; uniform vec4 uWay; uniform vec3 uHaze,uSkyC,uDay; uniform float uThick;
  float mh(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.98,78.23)),dot(i+vec2(1.,0.),vec2(12.98,78.23)),dot(i+vec2(0.,1.),vec2(12.98,78.23)),dot(i+1.,vec2(12.98,78.23))))*43758.55); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
  float isGlass(vec2 t,vec3 c){ vec2 e=abs((t-vec2(.172,.501))/vec2(.027,.036)); return max(e.x,e.y)<1.?smoothstep(.20,.32,min(c.r,c.b)):0.; }
  vec3 back(vec2 t){ vec2 q=(t-vec2(.172,.501))/vec2(.027,.036); vec3 r=normalize(uRot*vec3(-.24+.26*q.x,.17*q.y+.035,1.)); float side=r.x*-uWay.y+r.z*uWay.x, along=r.x*uWay.x+r.z*uWay.y, far=(9.-sign(side)*uWay.w)/max(abs(side),.02);
    vec3 c=mix(uHaze,uSkyC,smoothstep(0.,.25,r.y)); float g=r.y<0.?1.1/-r.y:1e4, h=1.1+far*r.y;
    if(g<far){ float x=uWay.w+side*g, s=uWay.z+along*g, n=mh(vec2(x*2.6,s*.7)), v=smoothstep(2.8,4.,abs(x)); c=mix(vec3(.30,.225,.15)*(.75+.4*n)*mix(1.,.7,exp(-pow((abs(x)-.86)/.36,2.))),vec3(.10,.105,.045)*(.6+.8*n),v)*uDay; c=mix(uHaze,c,exp(-g*uThick)); }
    else { float wy=uWay.z+along*far; c=mix(mix(uHaze,vec3(.055,.062,.032)*uDay*(.7+.6*mh(vec2(wy*.5,h*.6))),exp(-far*uThick)*.85),c,smoothstep(3.,11.,h+4.*mh(vec2(wy*.35,3.)))); /* deeper in the forest */ vec4 k=textureLod(uStrip,vec2((uWay.z+along*far)/64.+step(0.,side)*.37,clamp(h/20.,.02,.98)),clamp(log2(far*.12),0.,5.)); k.a*=smoothstep(1.,.85,h/20.); c=mix(c,mix(uHaze,k.rgb/max(k.a,.25),exp(-far*uThick)),min(1.,k.a*1.15)); }
    return c*.82; }
`;

// The same ball twice, each without the patches where it shows nothing: the cabin where there is only window, the glass where there is only cabin.
const ACROSS = 40, DOWN = 24;
function patches(ball, picture) {
  const n = 16, w = ACROSS * n, h = DOWN * n, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(picture, 0, 0, w, h); const px = g.getImageData(0, 0, w, h).data, all = ball.index.array, cabin = [], glass = [];
  for (let y = 0; y < DOWN; y++) for (let x = 0; x < ACROSS; x++) { // the ball runs from right to left
    let lo = 255, hi = 0; for (let j = Math.max(0, y * n - 1); j <= Math.min(h - 1, y * n + n); j++) for (let i = Math.max(0, w - (x + 1) * n - 1); i <= Math.min(w - 1, w - x * n); i++) { const a = px[(j * w + i) * 4 + 3]; lo = Math.min(lo, a); hi = Math.max(hi, a); }
    const k = (y * ACROSS + x) * 6, q = all.subarray(k, k + 6); if (hi > 0) cabin.push(...q); if (lo < 252) glass.push(...q); }
  return [cabin, glass].map(i => { const b = new T.BufferGeometry(); for (const k in ball.attributes) b.setAttribute(k, ball.attributes[k]); b.setIndex(i); return b; });
}

// Models packed by the bake scripts: places in tenths of a millimetre, triangles, directions, colours, and roughness, metalness and openness.
function unpack(w) {
  const raw = atob(w.data), b = new Uint8Array(raw.length); for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i); let o = 0; const cut = (C, n) => { const r = new C(b.buffer, o, n); o += r.byteLength; return r; }, { nv, ni } = w, g = new T.BufferGeometry(), P = cut(Int16Array, nv * 3), I = cut(Uint16Array, ni), N = cut(Int8Array, nv * 3), C = cut(Uint8Array, nv * 3), M = cut(Uint8Array, nv * 3), col = new T.Color(), cf = new Float32Array(nv * 3), rm = new Float32Array(nv * 2), ao = new Float32Array(nv);
  for (let i = 0; i < nv; i++) { col.setRGB(C[i * 3] / 255, C[i * 3 + 1] / 255, C[i * 3 + 2] / 255, T.SRGBColorSpace).toArray(cf, i * 3); rm[i * 2] = M[i * 3] / 255; rm[i * 2 + 1] = M[i * 3 + 1] / 255; ao[i] = M[i * 3 + 2] / 255; } if (w.data.length * .75 > nv * 17 + ni * 2) g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(b.slice(o, o + nv * 4).buffer), 2, true));
  g.setAttribute('position', new T.BufferAttribute(Float32Array.from(P, x => x * 1e-4), 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3, true)); g.setAttribute('color', new T.BufferAttribute(cf, 3)); g.setAttribute('_rm', new T.BufferAttribute(rm, 2)); g.setAttribute('aO', new T.BufferAttribute(ao, 1)); g.setIndex(new T.BufferAttribute(I, 1)); return g;
}
// The weave of gloves and suit: fine ribs, seen only where they are wider than a point on the screen.
function cloth(like) {
  const m = like.clone(), f = like.onBeforeCompile; m.defines.CLOSE = ''; m.onBeforeCompile = s => { f(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCl=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCl;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q=vCl*2600.; float k=smoothstep(2.2,.7,length(fwidth(q))); diffuseColor.rgb*=1.+k*.16*(sin(q.x+q.z)*sin(q.y*1.1-q.z)); }`); }; m.customProgramCacheKey = () => 'cloth'; return m;
}
// The driver holds the wheel at ten to three and does not let go. The glove is a light model with pictures of its folds and seams; the
// sleeve is cloth that was simulated while the wheel turned from lock to lock (tools/blender/sleeve.py), kept at nine places. The graphics
// chip runs a smooth curve through these places. The left arm is the mirror image, with the wheel turned the other way.
const SLEEVE = `
  uniform highp sampler2D tS,tSn; uniform float uTurn; attribute vec2 aAt; attribute vec2 aCl; varying vec2 vCuff;
  vec4 sleeve(highp sampler2D t,out vec4 mid){ float i=clamp(floor(uTurn),0.,KEPT-2.), f=clamp(uTurn-i,0.,1.); ivec2 p=ivec2(aAt); vec4 v[4]; for(int j=0;j<4;j++) v[j]=texelFetch(t,p+ivec2(0,ROWS*int(clamp(i+float(j)-1.,0.,KEPT-1.))),0); mid=mix(v[1],v[2],f);
    return .5*(2.*v[1]+(v[2]-v[0])*f+(2.*v[0]-5.*v[1]+4.*v[2]-v[3])*f*f+(3.*v[1]-v[0]-3.*v[2]+v[3])*f*f*f); }
`;
const BENT = `uniform vec4 uBend; vec3 bent(vec3 v,float k){ float a=uBend.w*k; return v*cos(a)+cross(uBend.xyz,v)*sin(a)+uBend.xyz*dot(uBend.xyz,v)*(1.-cos(a)); }`; // the wrist: the end of the glove turns towards the arm
const SHOULDER = new T.Vector3(.195, .035, .47), UPPER = .29, FORE = .275; // seen from the middle of the wheel
class Driver {
  constructor(w, wheel, root, mat, add, [skin, folds]) {
    this.wheel = wheel; this.lock = w.sleeve.lock; const g = unpack(w.glove); this.sleeve(w.sleeve); this.pivot = new T.Vector3(...w.glove.pivot); this.out = new T.Vector3(...w.glove.out); this.bend = w.glove.bend; this.v = [0, 1, 2, 3].map(() => new T.Vector3());
    this.arms = [1, -1].map(side => { const turn = { value: 0 }, bend = { value: new T.Vector4(1, 0, 0, 0) }, m = this.glove(mat, bend); m.map = skin; m.normalMap = folds; m.normalMapType = T.ObjectSpaceNormalMap; const hand = add(g, m, wheel), arm = add(this.g, this.suit(mat, turn), root); hand.scale.x = arm.scale.x = side; arm.position.copy(HUB); return { side, turn, bend }; });
    const p = wheel.geometry.attributes.position, a = wheel.geometry.attributes.aO; for (let i = 0; i < p.count; i++) { const d = Math.hypot(Math.abs(p.getX(i)) - .136, p.getY(i) - .081, p.getZ(i) + .031); a.array[i] *= 1 - .65 * Math.min(1, Math.max(0, (.085 - d) / .045)); } // the hands shade the rim they hold
  }
  sleeve({ k, rows, cols, lo, size, data }) { // places and directions of the cloth as two pictures: once around the arm is a line, the nine places lie below each other
    const raw = atob(data), b = new Uint8Array(raw.length); for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i); const q = new Uint16Array(b.buffer), n = cols * rows, P = new Float32Array(n * k * 4), N = new Float32Array(n * k * 4); for (let i = 0; i < n * k; i++) for (let j = 0; j < 3; j++) P[i * 4 + j] = lo[j] + q[i * 3 + j] / 65535 * size;
    const at = (K, r, c) => ((K * rows + Math.min(rows - 1, Math.max(0, r))) * cols + (c + cols) % cols) * 4, u = new T.Vector3(), v = new T.Vector3(), d = (o, A, B) => o.set(P[A] - P[B], P[A + 1] - P[B + 1], P[A + 2] - P[B + 2]);
    for (let K = 0; K < k; K++) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const o = at(K, r, c); d(u, at(K, r, c + 1), at(K, r, c - 1)); d(v, at(K, r + 1, c), at(K, r - 1, c)); u.cross(v).normalize().toArray(N, o); }
    for (let K = 0; K < k; K++) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const o = at(K, r, c); let deep = 0; for (const [x, y] of [[0, 2], [0, -2], [2, 0], [-2, 0], [0, 4], [0, -4]]) { const e = at(K, r + y, c + x); d(u, e, o); deep += (u.x * N[o] + u.y * N[o + 1] + u.z * N[o + 2]) / Math.max(u.length(), 1e-4); } N[o + 3] = Math.min(1, Math.max(.25, .78 - deep / 6 * 1.6)); } // folds are darker inside
    const pic = a => { const t = new T.DataTexture(a, cols, rows * k, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return { value: t }; }; this.tS = pic(P); this.tSn = pic(N); this.k = k; this.rows = rows;
    const g = this.g = new T.BufferGeometry(), A = [], C = [], I = [], m = (rows) * (cols + 1), one = (a, w, x) => g.setAttribute(a, new T.BufferAttribute(new Float32Array(m * w).fill(x), w)); let far = 0; const mid = k >> 1;
    for (let r = 0; r < rows; r++) { if (r) far += d(u, at(mid, r, 0), at(mid, r - 1, 0)).length(); for (let c = 0; c <= cols; c++) { A.push(c % cols, r); C.push(c / cols, far); if (r && c) { const i = r * (cols + 1) + c; I.push(i - cols - 2, i - cols - 1, i, i - cols - 2, i, i - 1); } } }
    one('position', 3, 0); one('normal', 3, 0); one('color', 3, 1); one('aO', 1, 1); one('_rm', 2, 0); g.attributes._rm.array.forEach((_, i, a) => { a[i] = i & 1 ? 0 : .92; }); g.setAttribute('aAt', new T.Float32BufferAttribute(A, 2)); g.setAttribute('aCl', new T.Float32BufferAttribute(C, 2)); g.setIndex(I);
  }
  glove(like, bend) {
    const m = cloth(like), f = m.onBeforeCompile, p = v => `vec3(${v.toArray().map(x => x.toFixed(5))})`; m.onBeforeCompile = s => { f(s); s.uniforms.uBend = bend; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBe; ' + BENT).replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed-=${p(this.pivot)}; vBe=smoothstep(-.021,.021,dot(transformed,${p(this.out)})); transformed=bent(transformed,vBe)+${p(this.pivot)};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBe; ' + BENT).replace('#include <normal_fragment_maps>', 'normal=normalize(normalMatrix*bent(texture2D(normalMap,vNormalMapUv).xyz*2.-1.,vBe));'); }; m.customProgramCacheKey = () => 'glove'; return m;
  }
  suit(like, turn) { // the blue cloth with its red stripe, sewn on with a pale edge
    const m = like.clone(), f = like.onBeforeCompile; m.defines.CLOSE = ''; m.onBeforeCompile = s => { f(s); s.uniforms.tS = this.tS; s.uniforms.tSn = this.tSn; s.uniforms.uTurn = turn;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SLEEVE.replace(/KEPT/g, this.k + '.').replace(/ROWS/g, this.rows)).replace('#include <beginnormal_vertex>', 'vec4 sN; sleeve(tSn,sN); vec3 objectNormal=normalize(sN.xyz);').replace('#include <begin_vertex>', 'vec4 sM; vec3 transformed=sleeve(tS,sM).xyz; vCuff=aCl;').replace('vO_=aO;', 'vO_=sN.w;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCuff;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q=vCuff*vec2(.33,1.); float e=max(fwidth(q.x),1e-5), d=abs(q.x-.33*STRIPE); vec3 c=vec3(.0061,.0080,.0194); c=mix(c,vec3(.42,.42,.40),smoothstep(e,-e,d-.0125)); c=mix(c,vec3(.150,.0085,.0055),smoothstep(e,-e,d-.0105));
        float a=abs(q.x-.33*SEAM); c*=1.-.55*smoothstep(.0011+e,.0004,a); a=abs(a-.0042); c=mix(c,c*2.6+.004,smoothstep(.0005+e,.0002,a)*step(.4,fract(q.y*260.))*smoothstep(.0016,.0006,e)); // a seam with a row of stitches on both sides
        vec2 w=q*vec2(4200.,3600.); c*=1.+smoothstep(2.4,.8,length(fwidth(w)))*.22*sin(w.x+w.y)*sin(w.y-w.x); diffuseColor.rgb=c; }`.replace('STRIPE', '.62').replace('SEAM', '.12')); }; m.customProgramCacheKey = () => 'suit'; return m;
  }
  move(axis, steer) { // both arms are worked out as the right one
    const [h, e, k, d] = this.v; for (const { side, turn, bend } of this.arms) {
      const a = side * steer; turn.value = (Math.min(1, Math.max(-1, a / this.lock)) + 1) / 2 * (this.k - 1); h.copy(this.pivot).applyAxisAngle(axis, a); e.subVectors(SHOULDER, h); const l = Math.min(e.length(), (UPPER + FORE) * .995), q = (l * l + FORE * FORE - UPPER * UPPER) / (2 * l); e.normalize(); k.set(.55, -1, .1); k.addScaledVector(e, -k.dot(e)).normalize();
      e.multiplyScalar(q).addScaledVector(k, Math.sqrt(Math.max(0, FORE * FORE - q * q))).normalize().applyAxisAngle(axis, -a); d.copy(this.out).multiplyScalar(1 - this.bend).addScaledVector(e, this.bend).normalize(); // the elbow hangs down and a little outwards; the glove ends towards it
      k.crossVectors(this.out, d); const s = k.length(); if (s > 1e-5) bend.value.set(k.x / s, k.y / s, k.z / s, Math.atan2(s, this.out.dot(d))); else bend.value.w = 0; } }
}

export class Cockpit {
  constructor(R, shade, wheelMat) { this.R = R; R.domElement.addEventListener('webglcontextrestored', () => { this.dusty = false; }); this.shade = shade; this.wheelMat = wheelMat; this.ready = false; this.root = new T.Group(); this.root.visible = false; this.key = ''; this.at = 0; this.lit = 1; /* less in the shadow of a cloud */ this.fill = { value: 3 }; this.mud = { value: null }; } // mud: picture of splashes, set by the game
  // Fetched after the game has started, so that it does not make anybody wait. Until then the simple cabin is shown.
  load(fine) { return this.job ||= (async () => {
    const s = fine ? '' : '_s', [a, c, n, d, w, hw] = await Promise.all([pic(`cockpit${s}.webp`), pic('cockpit_c.webp'), pic('cockpit_n.webp'), pic('cockpit_d.webp'), fetch('cockpit.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), Promise.all([fetch('hands.json').then(r => r.json()), pic('glove.webp'), pic('glove_n.webp')]).catch(() => null)]);
    const tx = (i, o) => Object.assign(new T.Texture(i), { needsUpdate: true, anisotropy: 2, ...o }), { car, sun } = this.shade;
    const u = this.u = { tA: { value: tx(a, { premultiplyAlpha: true }) }, tC: { value: tx(c, { colorSpace: T.SRGBColorSpace }) }, tN: { value: tx(n) }, tD: { value: tx(d, { generateMipmaps: false, minFilter: T.LinearFilter }) }, mCar: { value: null }, mSun: { value: null }, xCar: { value: car.shadow.matrix }, xSun: { value: sun.shadow.matrix }, sSun: { value: sun.shadow.mapSize }, uRot: { value: new T.Matrix3() }, uEye: { value: new T.Vector3() }, uSun: { value: new T.Vector3() }, uSunC: { value: new T.Color() }, uAmb: { value: new T.Color() }, uGlow: { value: new T.Vector3() }, uGlowC: { value: new T.Color() }, /* the light of the display */ uDust: { value: new T.Color() }, tDust: { value: null }, uWet: { value: 0 }, uSpl: { value: new T.Vector2(99, 0) }, uWater: { value: new T.Color() }, tM: this.mud, uHaze: { value: new T.Color() }, uSkyC: { value: new T.Color() }, uDay: { value: new T.Color() }, uThick: { value: 0 }, uStrip: mirror.uStrip, uWay: mirror.uWay };
    const ball = new T.SphereGeometry(1, ACROSS, DOWN, (-90 - YAW) * rad, 2 * YAW * rad, (90 - HIGH) * rad, (HIGH - LOW) * rad); // the part of a ball around the driver's head that has a picture
    const inner = new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, vertexShader: '#include <packing>\n' + VERT, fragmentShader: `#include <packing>\n${LIGHT} ${GLASS} uniform vec3 uGlow,uGlowC;
      void main(){ vec3 d=normalize(vDir); vec2 t=place(d); vec4 a=texture2D(tA,t); if(a.a<.03) discard; vec4 c=texture2D(tC,t); vec3 n0=normalize(texture2D(tN,t).rgb*2.-1.), n=uRot*n0, w=uRot*d; float far=.2*exp(texture2D(tD,t).r*3.21888);
        vec3 aa=a.rgb/a.a, l=aa*aa, P=uEye+w*far+n*.035; float on=smoothstep(.75,.55,c.a), nl=dot(n,uSun); vec3 col=pow(l*.625,vec3(.9))*uAmb*(.72+.55*vLit);
        if(nl>0.){ float s=sunAt(P); vec3 h=normalize(uSun-w); col+=uSunC*s*(c.rgb*(1.-on)*nl*.3183+.05*nl*pow(max(dot(n,h),0.),36.)); }
        vec3 q=uGlow-(d*far); float r=dot(q,q), ir=inversesqrt(r); col+=c.rgb*(1.-on)*.22*uGlowC*max(0.,dot(q,vec3(0.,-.2,-.98))*ir)*max(0.,.12+.88*dot(n0,q*ir))/(r+.012);
        col=mix(col,c.rgb*1.1,on); float gl=isGlass(t,aa); if(gl>0.) col=mix(col,back(t),gl); gl_FragColor=vec4(col,a.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    Object.assign(inner, { alphaToCoverage: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
    // dust on the glass: hardly there in the shade, bright when looking towards the sun; cleaner where the wipers go
    const film = new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, transparent: true, depthWrite: false, depthTest: false, vertexShader: '#include <packing>\n' + VERT, fragmentShader: `#include <packing>\n${LIGHT} uniform vec3 uDust,uWater; uniform float uWet; uniform sampler2D tM,tDust;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.55); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); }
      // rain: uWet is the time, 0 when dry. Drops gather until a blade comes by; each spot knows how long ago that was. uSpl: seconds since water last came up over the glass, and how much: the blades then sweep three times.
      uniform vec2 uSpl; float run=0.; const float LAP=1.05; float when(vec2 q){ return acos(1.-2.*clamp((atan(q.y,q.x)-.10)/2.5,0.,1.))/6.2831853; } float since(vec2 q){ float f=when(q), t=run/LAP; return min(fract(t-f),fract(t+f)); }
      float passed(vec2 q){ float f=when(q), t=run/LAP; return floor(max(0.,t-f+1.))+floor(t+f); } // how often a blade has been there
      float blade(vec2 q){ float t=.10+2.5*(.5-.5*cos(run/LAP*6.2831853)), r=length(q); vec2 e=vec2(cos(t),sin(t)); return smoothstep(.016,.008,abs(q.x*e.y-q.y*e.x))*step(0.,dot(q,e))*smoothstep(1.,.99,r)*step(.12,r); }
      vec2 drops(vec2 p,float k,float full){ vec2 g=p*k, i=floor(g); float h=h2(i), s=.10+.20*h2(i+7.3); vec2 o=(fract(g)-.5-(vec2(h2(i+3.1),h2(i+5.7))-.5)*.5)*vec2(1.,.8); float l=length(o)/s; return h<full*full*.62?vec2(smoothstep(1.,.8,l),.5-o.y/s*.5):vec2(0.); }
      void main(){ vec3 d=normalize(vDir); float a=texture2D(tA,place(d)).a; if(a>.97) discard; vec2 p=d.xy/max(-d.z,.25); vec3 w=uRot*d; float g=pow(max(dot(w,uSun),0.),6.)*vLit, age=uSpl.x, came=smoothstep(0.,.3,age)*uSpl.y; vec4 c=vec4(0.);
        if(uWet<=0.){ vec2 k=texture2D(tDust,place(d)).rg; float thin=clamp(k.r*1.5*(.05+.34*g),0.,.6), mud=smoothstep(.22,.7,textureLod(tM,vec2(p.x*.42+.31,.40-.30*(p.y+.4)),3.).r)*k.g*.6, all=mud+thin*(1.-mud); // splashes of mud where no wiper goes. They take light away and have no sharp edge, as the eye looks at the road and not at the glass
          c=vec4(uDust*(.55+2.2*g)*(.16*mud+thin*(1.-mud))/max(all,.001),all*(1.-min(1.,came*1.6)*smoothstep(70.,25.,age))); } // the water takes the dust along, which then settles again
        if(uWet>0.||age<7.){ vec2 l=vec2(p.x+.55,p.y+.62), r=vec2(p.x-.55,p.y+.62); bool rains=uWet>0.; run=rains?uWet:clamp(age-.25,0.,3.*LAP); float full=rains?1.:0., left=1., bl=0.;
          if(abs(p.x)<1.5){ if(length(l)<1.){ if(rains) full=min(full,since(l)); left*=pow(.16,passed(l)); } if(length(r)<1.){ if(rains) full=min(full,since(r)); left*=pow(.16,passed(r)); } if(rains||run>0.&&run<3.*LAP) bl=max(blade(l),blade(r)); } if(rains) left=1.;
          float still=came*left*exp(-age*.45); full=max(full,min(1.,still*1.1)); vec2 k=drops(p,38.,full), k2=drops(p+3.7,64.,full); if(k2.x>k.x) k=k2; float al=k.x*.42+.04*full;
          // the sheet of water itself: it shoots up from the bonnet, is drawn out into streaks by the wind, and thins within a second
          float n=n2(vec2(p.x*19./(1.25+.5*p.y),p.y*3.-age*9.))*.6+n2(vec2(p.x*47./(1.25+.5*p.y)+3.,p.y*7.-age*13.))*.4, up=smoothstep(0.,.35,age*4.2-(p.y+.75)*.8+n*.35), sheet=uSpl.y*left*up*exp(-age*1.9)*smoothstep(.18+.30*min(1.,age),.80,n+.25*exp(-age*3.));
          vec3 wc=mix(uDust*mix(.25,1.25,k.y*k.y),uWater*(.55+.9*n+2.*g),min(1.,sheet*1.6)); float aw=max(al,sheet*.93); wc=mix(wc,vec3(.004),bl); aw=max(aw,bl*.92); float all=aw+c.a*(1.-aw); c=vec4((wc*aw+c.rgb*c.a*(1.-aw))/max(all,.001),all); }
        gl_FragColor=vec4(c.rgb,c.a*(1.-a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const mesh = (g, m, o) => { const q = new T.Mesh(g, m); q.position.copy(EYE); q.frustumCulled = false; q.renderOrder = o; this.root.add(q); return q; }, [inside, glass] = patches(ball, a); this.inner = mesh(inside, inner, -2); this.film = mesh(glass, film, 7); // drawn first, so that whatever is behind it costs nothing
    this.inner.onBeforeRender = () => { u.mSun.value = this.shade.sun.shadow.map?.texture || null; }; // the shadows may have moved to their other map just before
    { // steering wheel, and the driver's gloves and arms (hands.json, glove*.webp)
      const m = this.wheelMat(), f = m.onBeforeCompile; m.side = T.FrontSide; m.defines.CLOSE = '' /* see light.js; a copy of a material does not take it along */; m.onBeforeCompile = s => { f(s); s.uniforms.uFill = this.fill; for (const k of ['uGlow', 'uGlowC', 'uEye', 'uRot']) s.uniforms[k] = u[k]; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aO; varying float vO_;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO_=aO;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vO_; uniform float uFill; uniform vec3 uGlow,uGlowC,uEye; uniform mat3 uRot;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=min(vO_*1.5,1.)*uFill; reflectedLight.indirectSpecular*=min(vO_*1.5,1.)*1.6; { vec3 q=(viewMatrix*vec4(uEye+uRot*uGlow,1.)).xyz+vViewPosition; float r=dot(q,q); reflectedLight.directDiffuse+=(diffuseColor.rgb+.02)*uGlowC*max(0.,dot(q,(viewMatrix*vec4(uRot*vec3(0.,-.2,-.98),0.)).xyz)/sqrt(r))*max(0.,.4+.6*dot(normal,q)/sqrt(r))*min(vO_*1.5,1.)/(r+.012); }'); };
      const add = (g, mat, to) => { const q = new T.Mesh(g, mat); q.receiveShadow = true; q.frustumCulled = false; q.renderOrder = -3; /* before the cabin, which then need not be worked out behind them */ to.add(q); return q; }; this.wheel = add(unpack(w), m, this.root); this.wheel.position.copy(HUB); if (hw) this.driver = new Driver(hw[0], this.wheel, this.root, m, add, [tx(hw[1], { colorSpace: T.SRGBColorSpace }), tx(hw[2])]); }
    { // display behind the wheel
      const e = document.createElement('canvas'); e.width = 512; e.height = 300; this.g2 = e.getContext('2d'); this.tex = new T.CanvasTexture(e); this.tex.colorSpace = T.SRGBColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = T.LinearFilter; const g = new T.BufferGeometry(), z = .0015; g.setAttribute('position', new T.Float32BufferAttribute([-.442, .9632, -.6072 + z, -.278, .9632, -.6072 + z, -.278, 1.0574, -.626 + z, -.442, 1.0574, -.626 + z], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
      u.uGlow.value.set(-.36, 1.01, -.61).sub(EYE); this.screen = new T.Mesh(g, new T.MeshBasicMaterial({ map: this.tex, color: new T.Color(1.15, 1.15, 1.15), fog: false })); this.root.add(this.screen); }
    this.ready = true; })(); }
  // Water comes up over the bonnet on to the glass. much: 0 to 1
  wash(much) { const w = this.u?.uSpl.value; if (!w) return; if (w.x > 1.2) w.set(0, much); else { w.y = Math.max(w.y * .98, much); w.x = Math.min(w.x, .22); } } // as long as more of it comes it does not run off
  show(on) { this.root.visible = on && this.ready; return this.root.visible; }
  dust() {
    const R = this.R, to = this.tDust ||= new T.WebGLRenderTarget(1536, 1064, { format: T.RGFormat, depthBuffer: false }), was = R.getRenderTarget(), m = new T.ShaderMaterial({ vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: DUST, depthTest: false, depthWrite: false }), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false;
    R.setRenderTarget(to); R.render(q, new T.Camera()); R.setRenderTarget(was); q.geometry.dispose(); m.dispose(); this.u.tDust.value = to.texture; this.dusty = true;
  }
  // once per picture while visible; body: the moving part of the car, v: what the display shows
  update(body, look, open, axis, steer, v, now) { // open: how much light of the sky comes down through the wood here, 1 on an open road
    const u = this.u, { car, sun } = this.shade; u.uSpl.value.x += Math.min(.1, Math.max(0, now - (this.was ?? now))); this.was = now; u.uWater.value.setRGB(...look.water).multiplyScalar(look.cabin * 1.1); if (!this.dusty && !look.rain) this.dust(); body.updateWorldMatrix(true, false); u.uRot.value.setFromMatrix4(body.matrixWorld); u.uEye.value.copy(EYE).applyMatrix4(body.matrixWorld); u.uSun.value.copy(this.shade.dir); u.uSunC.value.set(look.sun).multiplyScalar(look.sunI * this.lit); u.uAmb.value.set(look.amb[0]).multiplyScalar(look.cabin * open); this.fill.value = 14 / look.cabin; u.uDust.value.setRGB(...look.dust).multiplyScalar(look.cabin); u.uWet.value = look.rain ? now + 1 : 0; { const dark = look.sky < .5 ? .15 : 1; u.uHaze.value.set(look.fog); u.uSkyC.value.set(look.amb[0]).multiplyScalar(dark); u.uDay.value.set(look.amb[0]).multiplyScalar(look.amb[2] * .5); u.uDay.value.r += u.uSunC.value.r * this.shade.dir.y * .3; u.uDay.value.g += u.uSunC.value.g * this.shade.dir.y * .3; u.uDay.value.b += u.uSunC.value.b * this.shade.dir.y * .3; u.uThick.value = look.fogD * 1.4; } u.mCar.value = car.shadow.map?.texture || null; u.mSun.value = sun.shadow.map?.texture || null;
    u.uGlowC.value.setRGB(.62, .85, .80).lerp(RED, v.rpm > .93 ? .3 : 0).multiplyScalar(look.sky < .5 ? GLOW : GLOW * .2); this.wheel.rotation.set(0, 0, 0); this.wheel.rotateOnAxis(axis, steer); this.driver?.move(axis, steer);
    const k = [v.gear, v.kmh, Math.round(v.rpm * 30), v.time].join(); if (k !== this.key && now - this.at > .06) { this.key = k; this.at = now; this.paint(v); }
  }
  paint({ gear, kmh, rpm, time, left }) {
    const g = this.g2, F = "'Saira Condensed','Noto Sans TC',sans-serif", t = (s, x, y, z, c, al = 'left') => { g.font = `800 ${z}px ${F}`; g.fillStyle = c; g.textAlign = al; g.fillText(s, x, y); }; g.fillStyle = '#05070a'; g.fillRect(0, 0, 512, 300);
    for (let i = 0; i < 30; i++) { g.fillStyle = i < rpm * 30 ? i > 26 ? '#ff3020' : i > 20 ? '#ffb020' : '#30d060' : '#1a2026'; g.fillRect(14 + i * 16.2, 14, 13, 34); }
    g.fillStyle = rpm > .93 ? '#ff3020' : '#141a21'; g.fillRect(210, 56, 92, 90); t(gear, 256, 134, 100, '#fff', 'center');
    t(kmh, 14, 134, 104, '#fff'); t('km/h', 14, 170, 32, '#8d99a6'); t(left, 498, 126, 80, '#ffb020', 'right'); t('到終點 m', 498, 170, 32, '#8d99a6', 'right'); g.fillStyle = '#0f5a32'; g.fillRect(14, 192, 484, 94); t(time, 256, 264, 72, '#d8ffe6', 'center'); this.tex.needsUpdate = true;
  }
}
