// The last step of the picture. All qualities share the tone curve below. Fine quality draws the scene into a buffer with
// its full range of light and its distances, and adds what a camera would see: darker creases and contact shade under
// plants and car, blur of what rushes past, light of the lamps in the night air, a little sharpening, grain and vignette.
import * as T from 'three';

// ---------- tone curve ----------
{ // ACES, then calmer greens, slightly cool shade and warm light
  const k = 'tonemapping_pars_fragment', a = T.ShaderChunk[k], b = a.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
  vec3 CustomToneMapping( vec3 color ) {
    vec3 c=ACESFilmicToneMapping(color*1.06); c.g-=.20*max(0.,c.g-max(c.r,c.b)); float l=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(l),c,.93); c*=mix(vec3(.95,1.,1.07),vec3(1.03,1.,.965),smoothstep(0.,.45,l)); return clamp(c,0.,1.);
  }`);
  // For the buffer of fine quality the light is stored squeezed into 0 to 1, much as the eye sees it, and stretched out again before the lens
  // (OPEN). The graphics chip averages the samples of a pixel in between: with plain light, a twig that covers half of a pixel before
  // the bright sky would leave it as white as the sky, and all edges against the sky would be stairs. Squeezed, it comes out half as bright.
  const c = b.replace(/vec3 ReinhardToneMapping\( vec3 color \) \{[\s\S]*?\n\}/, 'vec3 ReinhardToneMapping( vec3 color ) { color=max(color,vec3(0.)); return sqrt(color/(1.+color)); }');
  if (a === b || b === c) throw new Error('three.js shader changed: ' + k); T.ShaderChunk[k] = c;
}
const SQUEEZED = T.ReinhardToneMapping, OPEN = 'vec3 open_(vec3 c){ c*=c; return c/max(1.-c,vec3(.004)); }\n';

const QV = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const SPACE = `varying vec2 v; uniform sampler2D tD; uniform vec4 uP; uniform vec2 uNF;
  float far(vec2 u){ float d=texture2D(tD,u).r; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
  vec3 at(vec2 u,float z){ return vec3((u*2.-1.+uP.zw)/uP.xy*z,-z); }
  float grain(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;
// 1 while pictures are drawn squeezed: what is laid over them in part (dust, rain, flame) then has to be weighed anew, to come out as it would with plain light.
export const FINE = { value: 0 };
export class Film {
  constructor(R) {
    this.R = R; this.ok = R.extensions.has('EXT_color_buffer_float'); const gl = R.getContext(); this.smooth = gl.getContextAttributes().antialias; /* the canvas softens edges by itself */ this.cam = new T.Camera(); this.scene = new T.Scene(); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.size = new T.Vector2(); this.last = new T.Matrix4(); this.pos = new T.Vector3(1e9, 0, 0); this.p = new T.Vector3(); this.m = new T.Matrix4();
    const v = x => ({ value: x }), u = this.u = { tD: v(null), uP: v(new T.Vector4()), uNF: v(new T.Vector2()), tC: v(null), tS: v(null), uPx: v(new T.Vector2()), uPrev: v(new T.Matrix4()), uCar: v(new T.Matrix4()), uShut: v(0), uIn: v(0), uT: v(0), uLamp: v(new T.Vector3()), uAim: v(new T.Vector3()), uUp: v(new T.Vector3()), uBeam: v(0), toneMappingExposure: v(1) };
    const mat = (f, o) => new T.ShaderMaterial({ uniforms: u, vertexShader: QV, fragmentShader: SPACE + f, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    // r: how open a spot is, g: light of the lamps that the air throws back
    this.shade = mat(`uniform vec2 uPx; uniform float uIn,uBeam; uniform vec3 uLamp,uAim,uUp;
      void main(){ float z=far(v), open=1., mist=0., g=grain(gl_FragCoord.xy); vec3 p=at(v,z);
        if(z<70.&&(uIn<.5||z>2.5)){ vec2 e=uPx; float l=far(v-vec2(e.x,0.)),r=far(v+vec2(e.x,0.)),d=far(v-vec2(0.,e.y)),t=far(v+vec2(0.,e.y));
          vec3 dx=abs(l-z)<abs(r-z)?p-at(v-vec2(e.x,0.),l):at(v+vec2(e.x,0.),r)-p, dy=abs(d-z)<abs(t-z)?p-at(v-vec2(0.,e.y),d):at(v+vec2(0.,e.y),t)-p, n=normalize(cross(dx,dy));
          const float R=.75; vec2 w=min(vec2(.16),R*.5*uP.xy/z); float s=0.;
          for(int i=0;i<9;i++){ float a=(float(i)+g)*2.399963, q=(float(i)+.5)/9.; vec2 o=v+vec2(cos(a),sin(a))*q*w; vec3 k=at(o,far(o))-p; float kk=dot(k,k); s+=max(0.,1.-kk/(R*R))*max(0.,dot(k,n)-.012-z*.0016)/sqrt(kk+.004); }
          open=mix(pow(max(0.,1.-s*.235),1.5),1.,smoothstep(35.,70.,z)); }
        if(uBeam>0.){ vec3 dir=p/z, sd=normalize(cross(uAim,uUp)), up=cross(sd,uAim); float end=min(z,70.); for(int i=0;i<10;i++){ float s=(float(i)+g)/10.; s*=s; vec3 k=dir*end*s-uLamp; float f=dot(k,uAim); if(f>.4){ vec2 b=vec2(dot(k,sd),dot(k,up))/f; b*=b; mist+=(exp(-b.x*16.-b.y*110.)+.12*exp(-b.x*2.6-b.y*30.))/(f*f+6.)*exp(-f*.02)*s; } } mist*=end*.2*uBeam; }
        gl_FragColor=vec4(open,min(1.,mist),0.,1.); }`);
    this.copy = mat('uniform sampler2D tC; void main(){ gl_FragColor=vec4(texelFetch(tC,ivec2(gl_FragCoord.xy),0).rgb,1.); }');
    // blur over 4 x 4 spots, which is the size of the noise, without crossing edges
    this.soft = mat(`uniform sampler2D tS; uniform vec2 uPx; void main(){ float z=far(v),w=0.; vec2 s=vec2(0.); for(int i=0;i<4;i++) for(int j=0;j<4;j++){ vec2 o=v+(vec2(float(i),float(j))-1.5)*uPx*2.; float k=exp(-abs(far(o)-z)/(.02*z+.05)*1.5)+.001; s+=texture2D(tS,o).rg*k; w+=k; } gl_FragColor=vec4(s/w,0.,1.); }`);
    this.lens = mat(`#include <tonemapping_pars_fragment>
      uniform sampler2D tC,tS; uniform mat4 uPrev,uCar; uniform vec2 uPx; uniform float uShut,uIn,uT; ${OPEN}
      bool fixed_(vec3 p){ if(uIn>.5) return p.z>-2.5; vec3 q=abs((uCar*vec4(p,1.)).xyz-vec3(0.,.84,.05)); return q.x<1.12&&q.y<.76&&q.z<2.30; } // the car goes along with the camera
      float room(vec3 p){ if(uIn>.5) return 1.; vec3 q=abs((uCar*vec4(p,1.)).xyz-vec3(0.,.8,.05))-vec3(1.1,.72,2.3); return smoothstep(.05,1.6,length(max(q,vec3(0.)))); } // the ground right beside the car stays readable, without an edge
      vec3 tone(vec3 c){ return sRGBTransferOETF(vec4(CustomToneMapping(min(c,vec3(60.))),1.)).rgb; }
      void main(){ float z=far(v), n=grain(gl_FragCoord.xy+fract(uT*7.)*61.); vec3 p=at(v,z), c=open_(texture2D(tC,v).rgb); vec2 mv=vec2(0.);
        if(uShut>0.&&!fixed_(p)){ vec4 q=uPrev*vec4(p,1.); mv=(v-(q.xy/q.w*.5+.5))*uShut*room(p); float l=length(mv); mv*=min(1.,.035/max(l,1e-5)); if(l>.0008){ vec3 s=c; float w=1.; for(int i=0;i<8;i++){ vec2 o=v+mv*((float(i)+n)/8.-.5); if(o.x<0.||o.x>1.||o.y<0.||o.y>1.) continue; if(fixed_(at(o,far(o)))) continue; s+=min(open_(texture2D(tC,o).rgb),vec3(12.)); w+=1.; } c=s/w; } }
        vec2 s=texture2D(tS,v).rg; float l=dot(c,vec3(.3,.6,.1)); c*=mix(s.r,1.,smoothstep(.8,3.,l)); c+=vec3(1.,.90,.74)*s.g;
        vec3 o=tone(c); float still=1.-smoothstep(.0005,.004,length(mv)); if(still>0.){ vec3 a=open_(texture2D(tC,v+vec2(uPx.x,0.)).rgb),b=open_(texture2D(tC,v-vec2(uPx.x,0.)).rgb),d=open_(texture2D(tC,v+vec2(0.,uPx.y)).rgb),e=open_(texture2D(tC,v-vec2(0.,uPx.y)).rgb),m=open_(texture2D(tC,v).rgb); o+=clamp((tone(m)-(tone(a)+tone(b)+tone(d)+tone(e))*.25)*.30,-.06,.06)*still; }
        vec2 k=v-.5; o*=1.-.30*smoothstep(.12,.75,dot(k,k)*1.5); o+=(n-.5)*.018*(1.-.6*dot(o,vec3(.33)));
        gl_FragColor=vec4(o,1.); }`);
  }
  fit() { const { x, y } = this.R.getDrawingBufferSize(this.size); if (this.w === x && this.h === y) return; this.free(); this.w = x; this.h = y; const d = new T.DepthTexture(x, y, T.UnsignedIntType);
    this.full = new T.WebGLRenderTarget(x, y, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', colorSpace: T.LinearSRGBColorSpace, samples: 4, depthTexture: d }); this.full.isXRRenderTarget = true; /* three.js then uses the tone curve here too */ const half = () => new T.WebGLRenderTarget(Math.ceil(x / 2), Math.ceil(y / 2), { depthBuffer: false }); this.a = half(); this.b = half(); this.out = new T.WebGLRenderTarget(x, y, { depthBuffer: false }); /* the finished picture, for glow in air.js */ this.u.uPx.value.set(1 / x, 1 / y); }
  free() { for (const k of ['full', 'a', 'b', 'out']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; } this.w = 0; }
  // Smooth quality: straight to the canvas. If that was made for fine quality, it does not soften edges, so a buffer that does comes between.
  plain(scene, cam) {
    const R = this.R; if (this.smooth) { R.render(scene, cam); return; } const { x, y } = R.getDrawingBufferSize(this.size);
    if (this.flat?.width !== x || this.flat.height !== y) { this.flat?.dispose(); this.flat = new T.WebGLRenderTarget(x, y, { samples: 4, colorSpace: T.SRGBColorSpace, internalFormat: 'RGBA8' }); this.flat.isXRRenderTarget = true; /* three.js then treats it like the canvas: finished colours */ }
    R.setRenderTarget(this.flat); R.render(scene, cam); this.u.tC.value = this.flat.texture; this.pass(this.copy, null);
  }
  squeezed(f) { const R = this.R, t = R.toneMapping; R.toneMapping = SQUEEZED; try { return f(); } finally { R.toneMapping = t; } }
  compile() { return [this.shade, this.soft, this.lens].map(m => { this.quad.material = m; return this.R.compileAsync(this.scene, this.cam); }); } // ahead of the first picture
  pass(m, to) { this.quad.material = m; this.R.setRenderTarget(to); this.R.render(this.scene, this.cam); }
  // what: seconds since the last picture, the car, whether we sit in it, no motion blur, the lamps (at night), time
  draw(scene, cam, { dt, car, inside, still, beam, t }) {
    const R = this.R, u = this.u; if (!this.ok) { R.render(scene, cam); return; } this.flat?.dispose(); this.flat = null; this.fit(); this.squeezed(() => { R.setRenderTarget(this.full); R.render(scene, cam); });
    const e = cam.projectionMatrix.elements, V = cam.matrixWorldInverse; u.tD.value = this.full.depthTexture; u.tC.value = this.full.texture; u.uP.value.set(e[0], e[5], e[8], e[9]); u.uNF.value.set(cam.near, cam.far); u.uIn.value = inside ? 1 : 0; u.uT.value = t;
    u.uCar.value.copy(car.matrixWorld).invert().multiply(cam.matrixWorld); u.uPrev.value.multiplyMatrices(this.last, cam.matrixWorld); this.last.multiplyMatrices(cam.projectionMatrix, V);
    const now = this.p.setFromMatrixPosition(cam.matrixWorld), jump = now.distanceTo(this.pos) > 6; this.pos.copy(now); u.uShut.value = still || jump || !(dt > 0) ? 0 : Math.min(.6, 1 / 85 / dt); // the shutter is open for 1/85 s
    if (beam) { u.uLamp.value.setFromMatrixPosition(beam.matrixWorld).applyMatrix4(V); u.uAim.value.setFromMatrixPosition(beam.target.matrixWorld).applyMatrix4(V).sub(u.uLamp.value).normalize(); u.uUp.value.set(0, 1, 0).transformDirection(V); } u.uBeam.value = beam ? .55 : 0;
    this.pass(this.shade, this.a); u.tS.value = this.a.texture; this.pass(this.soft, this.b); u.tS.value = this.b.texture; u.toneMappingExposure.value = R.toneMappingExposure; this.pass(this.lens, this.out);
  }
}
