// What the air and the light do between the camera and the scene: haze, glow around bright spots, sun shafts,
// and the trees that slide past in the car's paint.
import * as T from 'three';
import { plants } from './plants.js';

const swap = (name, from, to) => { const s = T.ShaderChunk[name], r = s.replace(from, to); if (r === s) throw new Error('three.js shader changed: ' + name); T.ShaderChunk[name] = r; };

// ---------- haze ----------
// Thicker low over the ground, and tinted by the sun when looking towards it. The arrays are shared by all materials.
const sunW = new Float32Array(3), hazeC = new Float32Array(4), fogC = new T.Color(); // direction of the sun; colour towards the sun, density; colour elsewhere
swap('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogW;');
swap('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogW = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz;');
swap('fog_pars_fragment', 'varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogW; uniform vec3 uSunW; uniform vec4 uHaze; uniform vec3 uFogC;');
swap('fog_fragment', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
  float hzD=length(vFogW), hzS=pow(max(dot(vFogW/max(hzD,.01),uSunW),0.),4.);
  fogFactor=1.-(1.-fogFactor)*exp(-uHaze.w*(1.+1.4*hzS)*max(0.,hzD-12.)*exp(-max(0.,vFogW.y)*.09));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uFogC,uHaze.rgb,hzS*.75),fogFactor);`);
// three.js lays the haze over the finished colours when it draws straight to the canvas (smooth quality), so it comes out
// in another colour than the sky behind it. Here it goes in before the tone mapping, as it does for a picture that is finished later.
T.ShaderChunk.tonemapping_fragment = T.ShaderChunk.fog_fragment + '\n' + T.ShaderChunk.tonemapping_fragment; T.ShaderChunk.fog_fragment = '';
for (const k of ['basic', 'lambert', 'standard', 'physical', 'phong', 'points']) Object.assign(T.ShaderLib[k].uniforms, { uSunW: { value: sunW }, uHaze: { value: hazeC }, uFogC: { value: fogC } });
export function haze(look) { const d = new T.Vector3(...look.dir).normalize(); sunW.set([d.x, d.y, d.z]); hazeC.set(look.haze); fogC.set(look.fog); }

// ---------- glow and sun shafts ----------
// The bright parts of the finished picture are blurred at a quarter of the size, and the result is laid over it.
const QV = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Glow {
  constructor(R) {
    this.R = R; this.cam = new T.Camera(); this.scene = new T.Scene(); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad); this.size = new T.Vector2(); this.s = new T.Vector3();
    const mat = (u, f, o) => new T.ShaderMaterial({ uniforms: u, vertexShader: QV, fragmentShader: 'varying vec2 v;' + f, depthTest: false, depthWrite: false, ...o }), tx = () => ({ value: null }), px = () => ({ value: new T.Vector2() });
    this.bright = mat({ t: tx(), p: px(), k: { value: .7 } }, `uniform sampler2D t;uniform vec2 p;uniform float k;vec3 g(vec2 o){vec3 c=texture2D(t,v+o*p).rgb;c*=c;return c*smoothstep(k,1.,max(c.r,max(c.g,c.b)));}
      void main(){gl_FragColor=vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25,1.);}`);
    this.down = mat({ t: tx(), p: px() }, `uniform sampler2D t;uniform vec2 p;void main(){gl_FragColor=vec4(texture2D(t,v).rgb*.5+(texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb)*.125,1.);}`);
    this.up = mat({ t: tx(), p: px() }, `uniform sampler2D t;uniform vec2 p;void main(){vec2 q=vec2(p.x,-p.y);gl_FragColor=vec4((texture2D(t,v+p)+texture2D(t,v-p)+texture2D(t,v+q)+texture2D(t,v-q)).rgb/6.+(texture2D(t,v+vec2(2.*p.x,0.))+texture2D(t,v-vec2(2.*p.x,0.))+texture2D(t,v+vec2(0.,2.*p.y))+texture2D(t,v-vec2(0.,2.*p.y))).rgb/12.,.85);}`, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor });
    this.rays = mat({ t: tx(), s: { value: this.s }, asp: { value: 1 } }, `uniform sampler2D t;uniform vec3 s;uniform float asp;void main(){vec2 d=(s.xy-v)/32.*.94,p=v;vec3 c=vec3(0.);float w=1.;
      for(int i=0;i<32;i++){vec2 o=(p-s.xy)*vec2(asp,1.);vec2 e=step(vec2(0.),p)*step(p,vec2(1.));c+=texture2D(t,p).rgb*w*exp(-dot(o,o)*5.)*e.x*e.y;w*=.97;p+=d;}gl_FragColor=vec4(c/21.*s.z,1.);}`);
    this.lay = mat({ t: tx(), g: tx(), r: tx(), a: { value: .3 }, c: { value: new T.Color() } }, `uniform sampler2D t,g,r;uniform float a;uniform vec3 c;void main(){vec3 k=texture2D(g,v).rgb*a+texture2D(r,v).rgb*c;k=min(sqrt(k),vec3(1.))*smoothstep(0.,.02,max(k.r,max(k.g,k.b)));vec3 d=texture2D(t,v).rgb;gl_FragColor=vec4(k+d*(1.-k),1.);}`); // the same as mix, for a picture that is not on the canvas yet
    this.mix = mat({ g: tx(), r: tx(), a: { value: .3 }, c: { value: new T.Color() } }, `uniform sampler2D g,r;uniform float a;uniform vec3 c;void main(){vec3 k=texture2D(g,v).rgb*a+texture2D(r,v).rgb*c;gl_FragColor=vec4(min(sqrt(k),vec3(1.))*smoothstep(0.,.02,max(k.r,max(k.g,k.b))),1.);}`, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcColorFactor });
  }
  fit() { const { x, y } = this.R.getDrawingBufferSize(this.size); if (this.w === x && this.h === y) return; this.free(); this.w = x; this.h = y;
    const rt = q => new T.WebGLRenderTarget(Math.max(1, Math.ceil(x / q)), Math.max(1, Math.ceil(y / q)), { type: T.HalfFloatType, depthBuffer: false }); this.lv = [4, 8, 16, 32].map(rt); this.ray = rt(4); }
  free() { this.copy?.dispose(); this.copy = null; this.lv?.forEach(r => r.dispose()); this.ray?.dispose(); this.w = 0; }
  compile(rt) { const R = this.R; return [this.bright, this.down, this.up, this.rays, this.lay].map(m => { this.quad.material = m; R.setRenderTarget(m === this.lay ? null : rt); return R.compileAsync(this.scene, this.cam); }); } // ahead of the first picture; the last one goes to the canvas
  pass(m, to, src) { if (src) { m.uniforms.t.value = src; const i = src.image; m.uniforms.p?.value.set(1 / i.width, 1 / i.height); } this.quad.material = m; this.R.setRenderTarget(to); this.R.render(this.scene, this.cam); }
  draw(cam, look, amount = 1, from = null) { // from: the finished picture; without it, the one on the canvas is taken
    const R = this.R, { lv, s } = (this.fit(), this), auto = R.autoClear; if (!from) R.copyFramebufferToTexture(this.copy ||= Object.assign(new T.FramebufferTexture(this.w, this.h), { format: T.RGBFormat, internalFormat: 'RGB8', minFilter: T.LinearFilter, magFilter: T.LinearFilter })); const mix = from ? this.lay : this.mix; R.autoClear = false;
    this.bright.uniforms.k.value = look.glow[0]; this.pass(this.bright, lv[0], from ? from.texture : this.copy); for (let i = 1; i < lv.length; i++) this.pass(this.down, lv[i], lv[i - 1].texture);
    // the sun's place on the screen; the shafts fade out as it leaves the picture
    s.set(...look.dir).normalize().transformDirection(cam.matrixWorldInverse); const front = -s.z; let k = 0; if (front > .05) { s.applyMatrix4(cam.projectionMatrix); const out = Math.max(Math.abs(s.x), Math.abs(s.y)); k = 1 - Math.min(1, Math.max(0, (out - .9) / .7)); s.set(s.x / 2 + .5, s.y / 2 + .5, 0); }
    s.z = k * k * (3 - 2 * k); mix.uniforms.c.value.setRGB(...look.shaft).multiplyScalar(amount); if (s.z > 0) { this.rays.uniforms.asp.value = this.w / this.h; this.pass(this.rays, this.ray, lv[1].texture); } else mix.uniforms.c.value.set(0);
    for (let i = lv.length - 1; i > 0; i--) this.pass(this.up, lv[i - 1], lv[i].texture);
    mix.uniforms.g.value = lv[0].texture; mix.uniforms.r.value = this.ray.texture; mix.uniforms.a.value = look.glow[1] * amount; if (from) mix.uniforms.t.value = from.texture; this.pass(mix, null); R.autoClear = auto;
  }
}

// ---------- trees in the paint ----------
// A strip with a row of the stage's own trees is drawn once. The paint shows it on both sides of the road, by where the
// mirrored ray meets the edge of the forest, so the trees move along the car as it drives.
const SPAN = 64, HIGH = 20;
export const mirror = { uStrip: { value: null }, uWay: { value: new T.Vector4(0, 1, 0, 0) }, uLit: { value: new T.Color() } }; // uWay: road direction x z, distance along it, offset from its middle
export function treeStrip(R, mats, look, size, rnd) {
  const list = []; for (const [n, z, grow] of [[24, -9, 1], [13, 0, .9]]) for (let i = 0; i < n; i++) { const k = [0, 1, 2, 4, 5, 3, 6][Math.floor(rnd() * 7)], q = grow * (.62 + rnd() * .4), x = (i + rnd()) / n * SPAN, yaw = rnd() * 6.28, tint = (z ? .5 : .8) + rnd() * .3; for (const o of [-SPAN, 0, SPAN]) list.push([x + o, -.2, z, yaw, size[k][0] * q, size[k][1] * q, k, tint]); }
  const m = plants(list, mats, false), sc = new T.Scene(), sun = new T.DirectionalLight(look.sun, look.sunI * .55), cam = new T.OrthographicCamera(0, SPAN, HIGH, 0, 1, 60); mats[0].blending = T.NoBlending; mats[0].alphaToCoverage = false; m.frustumCulled = false; sun.position.set(-.5, .6, .8); sc.add(m, sun, new T.HemisphereLight(look.amb[0], look.amb[1], look.amb[2])); cam.position.z = 30;
  const rt = new T.WebGLRenderTarget(1024, 320, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: T.RepeatWrapping, anisotropy: 4 }), c = R.getClearColor(new T.Color()), a = R.getClearAlpha();
  R.setClearColor(0, 0); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.setRenderTarget(null); R.setClearColor(c, a); m.geometry.dispose(); mats.forEach(q => q.dispose()); return rt;
}
export const inPaint = s => { Object.assign(s.uniforms, mirror); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
  uniform sampler2D uStrip; uniform vec4 uWay; uniform vec3 uLit;
  vec3 woods(vec3 sky,vec3 n,vec3 e,float rough){ vec3 r=inverseTransformDirection(reflect(-e,n),viewMatrix); float side=r.x*-uWay.y+r.z*uWay.x, along=r.x*uWay.x+r.z*uWay.y, far=(9.-sign(side)*uWay.w)/max(abs(side),.02), h=.7+far*r.y;
    vec2 u=vec2((uWay.z+along*far)/${SPAN}.+step(0.,side)*.37,h/${HIGH}.); float w=far*(length(fwidth(r))+rough*.15); vec4 k=textureLod(uStrip,vec2(u.x,clamp(u.y,.02,.98)),max(0.,log2(w*16.))); k.a*=smoothstep(1.,.85,u.y)*smoothstep(-.6-w,.4+w,h); return mix(sky,k.rgb/max(k.a,.25)*uLit,min(1.,k.a*1.15)); }`)
  .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  #ifdef USE_CLEARCOAT
  clearcoatRadiance=woods(clearcoatRadiance,geometryClearcoatNormal,geometryViewDir,material.clearcoatRoughness);
  #endif
  #ifdef MIRROR_BASE
  radiance=woods(radiance,geometryNormal,geometryViewDir,material.roughness);
  #endif`); };
