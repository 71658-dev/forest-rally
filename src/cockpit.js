// The driver's view. The inside of the car is not drawn as a model: from the driver's seat it always looks the same, so
// it was rendered once from the full-detail car, all around, into pictures of its light from the sky, colour, surface
// direction and distance. Here sunlight, tree shadows and lamps are added to every spot live. Only the wheel and the
// display are real objects.
import * as T from 'three';
import { mirror } from './air.js';
import { W } from './stage.js';

const EYE = new T.Vector3(-.36, 1.13, -.13), HUB = new T.Vector3(-.36, .869, -.455), rad = Math.PI / 180;
const GLOW = .075, RED = new T.Color(1.6, .18, .10);
const YAW = 75, LOW = -56, HIGH = 48; // what the pictures cover, in degrees
const pic = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(u)); i.src = u; });

const LIGHT = `
  uniform sampler2D tA,tC,tN,tD; uniform highp sampler2DShadow mCar,mSun; uniform mat4 xCar,xSun; uniform vec2 sSun; uniform mat3 uRot; uniform vec3 uEye,uSun,uSunC,uAmb; varying vec3 vDir; varying float vLit;
  float soft(highp sampler2DShadow m,vec3 p){ return max(abs(p.x-.5),abs(p.y-.5))>.49?1.:texture(m,p); }
  float sunAt(vec3 P){ vec3 a=(xCar*vec4(P,1.)).xyz,b=(xSun*vec4(P,1.)).xyz; float s=soft(mCar,a-vec3(0.,0.,.004)); return s>0.?s*(.5*soft(mSun,b)+.25*soft(mSun,b+vec3(1.5/sSun,0.))+.25*soft(mSun,b+vec3(-1.5/sSun.x,1.5/sSun.y,0.))):0.; }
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
    if(g<far){ float x=uWay.w+side*g, s=uWay.z+along*g, n=mh(vec2(x*2.6,s*.7)), v=smoothstep(${(W - .3).toFixed(1)},${(W + .9).toFixed(1)},abs(x)); c=mix(vec3(.30,.225,.15)*(.75+.4*n)*mix(1.,.7,exp(-pow((abs(x)-.86)/.36,2.))),vec3(.10,.105,.045)*(.6+.8*n),v)*uDay; c=mix(uHaze,c,exp(-g*uThick)); }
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
  for (let i = 0; i < nv; i++) { col.setRGB(C[i * 3] / 255, C[i * 3 + 1] / 255, C[i * 3 + 2] / 255, T.SRGBColorSpace).toArray(cf, i * 3); rm[i * 2] = M[i * 3] / 255; rm[i * 2 + 1] = M[i * 3 + 1] / 255; ao[i] = M[i * 3 + 2] / 255; }
  g.setAttribute('position', new T.BufferAttribute(Float32Array.from(P, x => x * 1e-4), 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3, true)); g.setAttribute('color', new T.BufferAttribute(cf, 3)); g.setAttribute('_rm', new T.BufferAttribute(rm, 2)); g.setAttribute('aO', new T.BufferAttribute(ao, 1)); g.setIndex(new T.BufferAttribute(I, 1)); return g;
}
// The weave of gloves and suit: fine ribs, seen only where they are wider than a point on the screen.
function cloth(like) {
  const m = like.clone(), f = like.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCl=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCl;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q=vCl*2600.; float k=smoothstep(2.2,.7,length(fwidth(q))); diffuseColor.rgb*=1.+k*.16*(sin(q.x+q.z)*sin(q.y*1.1-q.z)); }`); }; m.customProgramCacheKey = () => 'cloth'; return m;
}
// The driver holds the wheel at ten to three and does not let go. Shoulders stay in the seat; the elbows find their place between them and the gloves.
const SHOULDER = new T.Vector3(.195, .035, .47), UPPER = .29, FORE = .275;
class Driver {
  constructor(w, wheel, root, mat, add) {
    this.wheel = wheel; const g = unpack(w), sleeve = [this.sleeve(.0285, .049, FORE, 5), this.sleeve(.050, .064, UPPER, 9)]; this.v = [0, 1, 2, 3, 4, 5, 6].map(() => new T.Vector3()); this.M = new T.Matrix4(); this.arms = [1, -1].map(side => { const h = add(g, mat, wheel); h.scale.x = side; return { side, cuff: new T.Vector3(...w.cuff), fore: add(sleeve[0], mat, root), upper: add(sleeve[1], mat, root) }; });
    const p = wheel.geometry.attributes.position, a = wheel.geometry.attributes.aO, c = g.boundingBox || (g.computeBoundingBox(), g.boundingBox), m = c.getCenter(new T.Vector3()); m.x = .152; m.z -= .04; for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)) - m.x, d = Math.hypot(x, p.getY(i) - m.y, p.getZ(i) - m.z); a.array[i] *= 1 - .65 * Math.min(1, Math.max(0, (.085 - d) / .045)); } // the hands shade the rim they hold
  }
  // A sleeve along z, from the hand or elbow (0) up the arm, with folds that bunch up towards the bend.
  sleeve(r0, r1, len, seed) {
    const n = 36, rows = 44, P = [], C = [], A = [], Q = [], I = [], suit = new T.Color().setRGB(.070, .086, .150, T.SRGBColorSpace), red = new T.Color().setRGB(.42, .085, .06, T.SRGBColorSpace); for (let j = 0; j <= rows; j++) { const t = j / rows; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, fold = Math.sin(t * len * 170 + Math.sin(a + seed) * 2.6 + Math.sin(a * 2 + t * 7) * 1.8) * (.45 + .55 * Math.sin(a + t * 13 + seed * 2)) + .35 * Math.sin(t * len * 330 + Math.sin(a * 2 + seed * 3) * 3), wide = Math.sin(a * 3 + t * 14 + seed), bunch = .35 + .65 * (seed === 5 ? t : 1 - t), r = r0 + (r1 - r0) * Math.min(1, t * 1.6) ** 1.2 + (.0026 * fold * bunch + .0014 * wide) * Math.min(1, t * 6), end = Math.min(1, (1 - t) * 9 + .55);
      P.push(Math.cos(a) * r * end, Math.sin(a) * r * end, t * len * 1.03); const c = Math.abs(Math.sin(a) - .55) < .16 && Math.cos(a) > 0 ? red : suit, k = .82 + .18 * fold * bunch; C.push(c.r * k, c.g * k, c.b * k); A.push(.62 + .26 * fold * bunch); Q.push(.92, 0); if (j && i) { const b = j * (n + 1) + i; I.push(b - n - 2, b - n - 1, b, b - n - 2, b, b - 1); } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('aO', new T.Float32BufferAttribute(A, 1)); g.setAttribute('_rm', new T.Float32BufferAttribute(Q, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  aim(m, from, to, side) { const [, , , , z, x, y] = this.v; z.subVectors(to, from).normalize(); x.set(side, 0, 0).addScaledVector(z, -side * z.x).normalize(); y.crossVectors(z, x); this.M.makeBasis(x, y, z); m.quaternion.setFromRotationMatrix(this.M); m.position.copy(from); }
  move() {
    const { wheel } = this, [s, h, e, k] = this.v; for (const { side, cuff, fore, upper } of this.arms) {
      s.copy(SHOULDER); s.x *= side; s.add(HUB); h.copy(cuff); h.x *= side; h.applyQuaternion(wheel.quaternion).add(HUB);
      e.subVectors(s, h); const d = Math.min(e.length(), (UPPER + FORE) * .995); e.normalize(); const a = (d * d + FORE * FORE - UPPER * UPPER) / (2 * d), r = Math.sqrt(Math.max(0, FORE * FORE - a * a)); k.set(side * .55, -1, .1); k.addScaledVector(e, -k.dot(e)).normalize(); e.multiplyScalar(a).addScaledVector(k, r).add(h); // the elbow hangs down and a little outwards
      this.aim(fore, h, e, side); this.aim(upper, e, s, side); } }
}

export class Cockpit {
  constructor(R, shade, wheelMat) { this.R = R; R.domElement.addEventListener('webglcontextrestored', () => { this.dusty = false; }); this.shade = shade; this.wheelMat = wheelMat; this.ready = false; this.root = new T.Group(); this.root.visible = false; this.key = ''; this.at = 0; this.fill = { value: 3 }; this.mud = { value: null }; } // mud: picture of splashes, set by the game
  // Fetched after the game has started, so that it does not make anybody wait. Until then the simple cabin is shown.
  load(fine) { return this.job ||= (async () => {
    const s = fine ? '' : '_s', [a, c, n, d, w, hw] = await Promise.all([pic(`cockpit${s}.webp`), pic('cockpit_c.webp'), pic('cockpit_n.webp'), pic('cockpit_d.webp'), fetch('cockpit.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), fetch('hands.json').then(r => r.ok ? r.json() : null).catch(() => null)]);
    const tx = (i, o) => Object.assign(new T.Texture(i), { needsUpdate: true, anisotropy: 2, ...o }), { car, sun } = this.shade;
    const u = this.u = { tA: { value: tx(a, { premultiplyAlpha: true }) }, tC: { value: tx(c, { colorSpace: T.SRGBColorSpace }) }, tN: { value: tx(n) }, tD: { value: tx(d, { generateMipmaps: false, minFilter: T.LinearFilter }) }, mCar: { value: null }, mSun: { value: null }, xCar: { value: car.shadow.matrix }, xSun: { value: sun.shadow.matrix }, sSun: { value: sun.shadow.mapSize }, uRot: { value: new T.Matrix3() }, uEye: { value: new T.Vector3() }, uSun: { value: new T.Vector3() }, uSunC: { value: new T.Color() }, uAmb: { value: new T.Color() }, uGlow: { value: new T.Vector3() }, uGlowC: { value: new T.Color() }, /* the light of the display */ uDust: { value: new T.Color() }, tDust: { value: null }, uWet: { value: 0 }, tM: this.mud, uHaze: { value: new T.Color() }, uSkyC: { value: new T.Color() }, uDay: { value: new T.Color() }, uThick: { value: 0 }, uStrip: mirror.uStrip, uWay: mirror.uWay };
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
    const film = new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, transparent: true, depthWrite: false, depthTest: false, vertexShader: '#include <packing>\n' + VERT, fragmentShader: `#include <packing>\n${LIGHT} uniform vec3 uDust; uniform float uWet; uniform sampler2D tM,tDust;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.55); }
      // rain: uWet is the time, 0 when dry. Drops gather until a blade comes by; each spot knows how long ago that was.
      const float LAP=1.05; float since(vec2 q){ float x=clamp((atan(q.y,q.x)-.10)/2.5,0.,1.), f=acos(1.-2.*x)/6.2831853, t=uWet/LAP; return min(fract(t-f),fract(t+f)); }
      float blade(vec2 q){ float t=.10+2.5*(.5-.5*cos(uWet/LAP*6.2831853)), r=length(q); vec2 e=vec2(cos(t),sin(t)); return smoothstep(.016,.008,abs(q.x*e.y-q.y*e.x))*step(0.,dot(q,e))*smoothstep(1.,.99,r)*step(.12,r); }
      vec2 drops(vec2 p,float k,float full){ vec2 g=p*k, i=floor(g); float h=h2(i), s=.10+.20*h2(i+7.3); vec2 o=(fract(g)-.5-(vec2(h2(i+3.1),h2(i+5.7))-.5)*.5)*vec2(1.,.8); float l=length(o)/s; return h<full*full*.62?vec2(smoothstep(1.,.8,l),.5-o.y/s*.5):vec2(0.); }
      void main(){ vec3 d=normalize(vDir); float a=texture2D(tA,place(d)).a; if(a>.97) discard; vec2 p=d.xy/max(-d.z,.25);
        if(uWet>0.){ vec2 l=vec2(p.x+.55,p.y+.62), r=vec2(p.x-.55,p.y+.62); float full=1., bl=0.; if(abs(p.x)<1.5){ if(length(l)<1.) full=min(full,since(l)); if(length(r)<1.) full=min(full,since(r)); bl=max(blade(l),blade(r)); }
          vec2 k=drops(p,38.,full), k2=drops(p+3.7,64.,full); if(k2.x>k.x) k=k2; float al=k.x*.42+.04*full; gl_FragColor=vec4(mix(uDust*mix(.25,1.25,k.y*k.y),vec3(.004),bl),max(al,bl*.92)*(1.-a));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return; }
        vec2 k=texture2D(tDust,place(d)).rg; float m=k.r*1.5, wipe=k.g; float sp=smoothstep(.35,.8,texture2D(tM,vec2(p.x*.42+.31,.40-.30*(p.y+.4))).r)*mix(.0,1.,wipe)*.75; vec3 w=uRot*d; float g=pow(max(dot(w,uSun),0.),6.)*vLit;
        gl_FragColor=vec4(uDust*(.55+2.2*g)*mix(1.,.16,sp),max(clamp(m*(.05+.34*g),0.,.6),sp*.8)*(1.-a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const mesh = (g, m, o) => { const q = new T.Mesh(g, m); q.position.copy(EYE); q.frustumCulled = false; q.renderOrder = o; this.root.add(q); return q; }, [inside, glass] = patches(ball, a); this.inner = mesh(inside, inner, -2); this.film = mesh(glass, film, 7); // drawn first, so that whatever is behind it costs nothing
    this.inner.onBeforeRender = () => { u.mSun.value = this.shade.sun.shadow.map?.texture || null; }; // the shadows may have moved to their other map just before
    { // steering wheel, and the driver's gloves and arms (hands.json: the right glove, already closed around the rim)
      const m = this.wheelMat(), f = m.onBeforeCompile; m.side = T.FrontSide; m.onBeforeCompile = s => { f(s); s.uniforms.uFill = this.fill; for (const k of ['uGlow', 'uGlowC', 'uEye', 'uRot']) s.uniforms[k] = u[k]; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aO; varying float vO_;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO_=aO;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vO_; uniform float uFill; uniform vec3 uGlow,uGlowC,uEye; uniform mat3 uRot;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=min(vO_*1.5,1.)*uFill; reflectedLight.indirectSpecular*=min(vO_*1.5,1.)*1.6; { vec3 q=(viewMatrix*vec4(uEye+uRot*uGlow,1.)).xyz+vViewPosition; float r=dot(q,q); reflectedLight.directDiffuse+=(diffuseColor.rgb+.02)*uGlowC*max(0.,dot(q,(viewMatrix*vec4(uRot*vec3(0.,-.2,-.98),0.)).xyz)/sqrt(r))*max(0.,.4+.6*dot(normal,q)/sqrt(r))*min(vO_*1.5,1.)/(r+.012); }'); };
      const add = (g, mat, to) => { const q = new T.Mesh(g, mat); q.receiveShadow = true; q.frustumCulled = false; q.renderOrder = -3; /* before the cabin, which then need not be worked out behind them */ to.add(q); return q; }; this.wheel = add(unpack(w), m, this.root); this.wheel.position.copy(HUB); if (hw) this.driver = new Driver(hw, this.wheel, this.root, cloth(m), add); }
    { // display behind the wheel
      const e = document.createElement('canvas'); e.width = 512; e.height = 300; this.g2 = e.getContext('2d'); this.tex = new T.CanvasTexture(e); this.tex.colorSpace = T.SRGBColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = T.LinearFilter; const g = new T.BufferGeometry(), z = .0015; g.setAttribute('position', new T.Float32BufferAttribute([-.442, .9632, -.6072 + z, -.278, .9632, -.6072 + z, -.278, 1.0574, -.626 + z, -.442, 1.0574, -.626 + z], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
      u.uGlow.value.set(-.36, 1.01, -.61).sub(EYE); this.screen = new T.Mesh(g, new T.MeshBasicMaterial({ map: this.tex, color: new T.Color(1.15, 1.15, 1.15), fog: false })); this.root.add(this.screen); }
    this.ready = true; })(); }
  show(on) { this.root.visible = on && this.ready; return this.root.visible; }
  dust() {
    const R = this.R, to = this.tDust ||= new T.WebGLRenderTarget(1536, 1064, { format: T.RGFormat, depthBuffer: false }), was = R.getRenderTarget(), m = new T.ShaderMaterial({ vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: DUST, depthTest: false, depthWrite: false }), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false;
    R.setRenderTarget(to); R.render(q, new T.Camera()); R.setRenderTarget(was); q.geometry.dispose(); m.dispose(); this.u.tDust.value = to.texture; this.dusty = true;
  }
  // once per picture while visible; body: the moving part of the car, v: what the display shows
  update(body, look, open, axis, steer, v, now) { // open: how much light of the sky comes down through the wood here, 1 on an open road
    const u = this.u, { car, sun } = this.shade; if (!this.dusty && !look.rain) this.dust(); body.updateWorldMatrix(true, false); u.uRot.value.setFromMatrix4(body.matrixWorld); u.uEye.value.copy(EYE).applyMatrix4(body.matrixWorld); u.uSun.value.copy(this.shade.dir); u.uSunC.value.set(look.sun).multiplyScalar(look.sunI); u.uAmb.value.set(look.amb[0]).multiplyScalar(look.cabin * open); this.fill.value = 14 / look.cabin; u.uDust.value.setRGB(...look.dust).multiplyScalar(look.cabin); u.uWet.value = look.rain ? now + 1 : 0; { const dark = look.sky < .5 ? .15 : 1; u.uHaze.value.set(look.fog); u.uSkyC.value.set(look.amb[0]).multiplyScalar(dark); u.uDay.value.set(look.amb[0]).multiplyScalar(look.amb[2] * .5); u.uDay.value.r += u.uSunC.value.r * this.shade.dir.y * .3; u.uDay.value.g += u.uSunC.value.g * this.shade.dir.y * .3; u.uDay.value.b += u.uSunC.value.b * this.shade.dir.y * .3; u.uThick.value = look.fogD * 1.4; } u.mCar.value = car.shadow.map?.texture || null; u.mSun.value = sun.shadow.map?.texture || null;
    u.uGlowC.value.setRGB(.62, .85, .80).lerp(RED, v.rpm > .93 ? .3 : 0).multiplyScalar(look.sky < .5 ? GLOW : GLOW * .2); this.wheel.rotation.set(0, 0, 0); this.wheel.rotateOnAxis(axis, steer); this.driver?.move();
    const k = [v.gear, v.kmh, Math.round(v.rpm * 30), v.time].join(); if (k !== this.key && now - this.at > .06) { this.key = k; this.at = now; this.paint(v); }
  }
  paint({ gear, kmh, rpm, time, left }) {
    const g = this.g2, F = "'Saira Condensed','Noto Sans TC',sans-serif", t = (s, x, y, z, c, al = 'left') => { g.font = `800 ${z}px ${F}`; g.fillStyle = c; g.textAlign = al; g.fillText(s, x, y); }; g.fillStyle = '#05070a'; g.fillRect(0, 0, 512, 300);
    for (let i = 0; i < 30; i++) { g.fillStyle = i < rpm * 30 ? i > 26 ? '#ff3020' : i > 20 ? '#ffb020' : '#30d060' : '#1a2026'; g.fillRect(14 + i * 16.2, 14, 13, 34); }
    g.fillStyle = rpm > .93 ? '#ff3020' : '#141a21'; g.fillRect(210, 56, 92, 90); t(gear, 256, 134, 100, '#fff', 'center');
    t(kmh, 14, 134, 104, '#fff'); t('km/h', 14, 170, 32, '#8d99a6'); t(left, 498, 126, 80, '#ffb020', 'right'); t('到終點 m', 498, 170, 32, '#8d99a6', 'right'); g.fillStyle = '#0f5a32'; g.fillRect(14, 192, 484, 94); t(time, 256, 264, 72, '#d8ffe6', 'center'); this.tex.needsUpdate = true;
  }
}
