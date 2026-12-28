// The last step of the picture. All qualities share the tone curve below. Fine quality draws the scene into a buffer with
// its full range of light and its distances, and puts the picture on the screen together from many of them: each is drawn
// with fewer points than the screen has, a fraction of a point off from the one before, and what the earlier ones showed is
// carried along to where it is now. So edges come out smooth and twigs sharp, though each picture is quick to draw.
// Then comes what a camera would see: darker creases and contact shade under plants and car, blur of what rushes past,
// light of the lamps in the night air, a little sharpening, grain and vignette.
import * as T from 'three';

// ---------- tone curve ----------
{ // ACES, then calmer greens, slightly cool shade and warm light
  const k = 'tonemapping_pars_fragment', a = T.ShaderChunk[k], b = a.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
  vec3 CustomToneMapping( vec3 color ) {
    vec3 c=ACESFilmicToneMapping(color*1.06); c.g-=.20*max(0.,c.g-max(c.r,c.b)); float l=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(l),c,.93); c*=mix(vec3(.95,1.,1.07),vec3(1.03,1.,.965),smoothstep(0.,.45,l)); return clamp(c,0.,1.);
  }`);
  // For the buffer of fine quality the light is stored squeezed into 0 to 1, much as the eye sees it, and stretched out again before the lens
  // (OPEN). Pictures are averaged in between: with plain light, a twig that covers half of a pixel before the bright sky would leave it as
  // white as the sky, and all edges against the sky would be stairs. Squeezed, it comes out half as bright.
  const c = b.replace(/vec3 ReinhardToneMapping\( vec3 color \) \{[\s\S]*?\n\}/, 'vec3 ReinhardToneMapping( vec3 color ) { color=max(color,vec3(0.)); return sqrt(color/(1.+color)); }');
  if (a === b || b === c) throw new Error('three.js shader changed: ' + k); T.ShaderChunk[k] = c;
}
const SQUEEZED = T.ReinhardToneMapping, OPEN = 'vec3 open_(vec3 c){ c*=c; return c/max(1.-c,vec3(.004)); }\n';

// ---------- many pictures make one ----------
// Shared by all materials: x: 1 while pictures are put together; y: changes the pattern of dots from one picture to the next;
// z: levels of detail by which textures are read finer, as the picture on the screen has more points than the one drawn; w: the same as a factor.
export const JIT = { value: new Float32Array([0, 0, 0, 1]) };
{ // Leaves cover a part of a pixel. Without several samples per pixel, that part of the pictures shows the leaf, and the others what is behind it.
  const swap = (name, from, to) => { const s = T.ShaderChunk[name], r = s.replace(from, to); if (r === s) throw new Error('three.js shader changed: ' + name); T.ShaderChunk[name] = r; };
  swap('common', '#define PI ', 'uniform highp vec4 uJit;\n#define PI ');
  swap('alphatest_fragment', 'if ( diffuseColor.a == 0.0 ) discard;', 'if ( diffuseColor.a == 0.0 ) discard;\nTHIN');
  swap('map_fragment', 'texture2D( map, vMapUv )', 'texture2D( map, vMapUv, uJit.z )');
  T.ShaderChunk.alphatest_fragment = T.ShaderChunk.alphatest_fragment.replace('THIN', 'if(uJit.x>0.&&diffuseColor.a<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit.y)) discard;');
  for (const k of ['basic', 'lambert', 'standard', 'physical', 'phong', 'points', 'depth']) T.ShaderLib[k].uniforms.uJit = JIT;
}
export const THIN = 'if(uJit.x>0.&&diffuseColor.a<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit.y)) discard;';
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

const QV = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const SPACE = `varying vec2 v; uniform highp sampler2D tD; uniform vec4 uP; uniform vec2 uNF,uJ;
  float dist(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
  float far(vec2 u){ return dist(texture2D(tD,u).r); }
  vec3 at(vec2 u,float z){ return vec3((u*2.-1.+uP.zw)/uP.xy*z,-z); }
  float grain(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;
const TONE = 'vec3 tone(vec3 c){ return sRGBTransferOETF(vec4(CustomToneMapping(min(c,vec3(60.))),1.)).rgb; }\nfloat edge(vec2 u){ u-=.5; return 1.-.30*smoothstep(.12,.75,dot(u,u)*1.5); }\n'; // edge: a lens gives less light there
const CAR = 'bool ofCar(vec3 p){ if(uIn>.5) return p.z>-2.5; vec3 q=abs((uCar*vec4(p,1.)).xyz-vec3(0.,.84,.05)); return q.x<1.12&&q.y<.76&&q.z<2.30; }';
export const SEEN = `\n#include <tonemapping_pars_fragment>\n${OPEN}${TONE}`; // tone(open_(c)): what the screen shows for a colour of the buffer
// 1 while pictures are drawn squeezed: what is laid over them in part (dust, rain, flame) then has to be weighed anew, to come out as it would with plain light.
export const FINE = { value: 0 };
// What is there for one picture only, like a drop of rain, must not wait until many pictures have shown it. It takes away from the buffer's alpha, which is 1 otherwise.
export const brief = m => Object.assign(m, { blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor });
// The same for thin lines, like rain: alpha has four steps only, so a faint drop would leave it as it was. Here any drop takes all of it.
export const swift = m => Object.assign(brief(m), { blendDstAlpha: T.ZeroFactor });
const MORE = 1.7; // points on the screen for each one drawn, along a side

export class Film {
  constructor(R) {
    this.R = R; this.ok = R.extensions.has('EXT_color_buffer_float'); const gl = R.getContext(); this.smooth = gl.getContextAttributes().antialias; /* the canvas softens edges by itself */ this.cam = new T.Camera(); this.scene = new T.Scene(); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.size = new T.Vector2(); this.last = new T.Matrix4(); this.lastCar = new T.Matrix4(); this.pos = new T.Vector3(1e9, 0, 0); this.p = new T.Vector3(); this.m = new T.Matrix4(); this.part = 1; this.turn = 0; this.fresh = true;
    const v = x => ({ value: x }), u = this.u = { tD: v(null), uP: v(new T.Vector4()), uNF: v(new T.Vector2()), uJ: v(new T.Vector2()), tC: v(null), tE: v(null), uK: v(new T.Vector2()), tH: v(null), tS: v(null), tG: v(null), tR: v(null), uG: v(new T.Vector4()), uPx: v(new T.Vector2()), uPo: v(new T.Vector2()), uPrev: v(new T.Matrix4()), uPrevCar: v(new T.Matrix4()), uCar: v(new T.Matrix4()), uShut: v(0), uIn: v(0), uT: v(0), uNew: v(1), uTurn: v(0), uLamp: v(new T.Vector3()), uAim: v(new T.Vector3()), uUp: v(new T.Vector3()), uSunV: v(new T.Vector4()), uBeam: v(0), toneMappingExposure: v(1) };
    const mat = (f, o) => new T.ShaderMaterial({ uniforms: u, vertexShader: QV, fragmentShader: SPACE + f, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    // r: how open a spot is, g: light of the lamps that the air throws back, b: how much of the sun reaches it past what stands close by:
    // blades, tufts, shrubs and stones, which are too many and too small for the shadow maps
    this.shade = mat(`uniform vec2 uPx; uniform float uIn,uBeam,uTurn; uniform vec3 uLamp,uAim,uUp; uniform vec4 uSunV; uniform mat4 uCar; ${CAR} // the car has a shadow map of its own
      void main(){ vec2 u=(floor(v/uPx+.25)+.5)*uPx; /* the middle of a point of the picture: between two, chance would choose which is read, and lines appear */ float z=far(u), open=1., mist=0., lit=1., g=fract(grain(gl_FragCoord.xy)+uTurn); vec3 p=at(u,z);
        if(z<70.&&(uIn<.5||z>2.5)){ vec2 e=uPx; float l=far(u-vec2(e.x,0.)),r=far(u+vec2(e.x,0.)),d=far(u-vec2(0.,e.y)),t=far(u+vec2(0.,e.y));
          vec3 dx=abs(l-z)<abs(r-z)?p-at(u-vec2(e.x,0.),l):at(u+vec2(e.x,0.),r)-p, dy=abs(d-z)<abs(t-z)?p-at(u-vec2(0.,e.y),d):at(u+vec2(0.,e.y),t)-p, n=normalize(cross(dx,dy));
          const float R=.75; vec2 w=min(vec2(.16),R*.5*uP.xy/z); float s=0.;
          for(int i=0;i<6;i++){ float a=(float(i)+g)*2.399963, q=(float(i)+.5)/6.; vec2 o=u+vec2(cos(a),sin(a))*q*w; vec3 k=at(o,far(o))-p; float kk=dot(k,k); s+=max(0.,1.-kk/(R*R))*max(0.,dot(k,n)-.012-z*.0016)/sqrt(kk+.004); }
          open=mix(pow(max(0.,1.-s*.3525),1.5),1.,smoothstep(35.,70.,z));
          if(uSunV.w>0.&&z<50.&&!ofCar(p)){ float reach=.35+.035*z, thick=.10+.030*z; vec3 b=p+n*(.004+.0025*z); for(int i=0;i<8;i++){ float f=(float(i)+g)/8.; vec3 k=b+uSunV.xyz*reach*f*(.35+.65*f); vec2 o=(k.xy/-k.z*uP.xy-uP.zw)*.5+.5; if(o.x<0.||o.y<0.||o.x>1.||o.y>1.) break; float fz=far(o), q=-k.z-fz; if(q>.004+.0012*z&&q<thick){ lit=ofCar(k)||ofCar(at(o,fz))?1.:0.; break; } }
            lit=mix(1.-uSunV.w*(1.-lit),1.,smoothstep(25.,50.,z)); } }
        if(uBeam>0.){ vec3 dir=p/z, sd=normalize(cross(uAim,uUp)), up=cross(sd,uAim); float end=min(z,70.); for(int i=0;i<10;i++){ float s=(float(i)+g)/10.; s*=s; vec3 k=dir*end*s-uLamp; float f=dot(k,uAim); if(f>.4){ vec2 b=vec2(dot(k,sd),dot(k,up))/f; b*=b; mist+=(exp(-b.x*16.-b.y*110.)+.12*exp(-b.x*2.6-b.y*30.))/(f*f+6.)*exp(-f*.02)*s; } } mist*=end*.2*uBeam; }
        gl_FragColor=vec4(open,min(1.,mist),lit,1.); }`);
    this.copy = mat('uniform sampler2D tC; void main(){ gl_FragColor=vec4(texelFetch(tC,ivec2(gl_FragCoord.xy),0).rgb,1.); }');
    // blur over the size of the noise, without crossing edges; the pictures to come do the rest
    this.soft = mat(`uniform sampler2D tS; uniform vec2 uPx; void main(){ float z=far((floor(v/uPx+.25)+.5)*uPx),w=0.; vec3 s=vec3(0.); for(int i=0;i<3;i++) for(int j=0;j<3;j++){ vec2 o=v+(vec2(float(i),float(j))-1.)*uPx*2.6; float k=exp(-abs(far((floor(o/uPx+.25)+.5)*uPx)-z)/(.02*z+.05)*1.5)+.001; s+=texture2D(tS,o).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`);
    // Puts the new picture (tC) and those before it (tH) together. For each spot on the screen: where was it in the last picture? What was there counts for most,
    // as long as it could also be here: it is held within the range of the points around in the new picture. Alpha tells the lens which spots belong to the car.
    this.join = mat(`${OPEN} vec3 shut(vec3 c){ return sqrt(c/(1.+c)); }
      uniform sampler2D tC,tH,tS; uniform highp sampler2D tE; uniform mat4 uPrev,uPrevCar,uCar; uniform vec2 uPx,uPo,uK; uniform float uIn,uNew,uTurn;
      ${CAR}
      vec3 light(vec3 c,vec3 s){ c=open_(c); c*=mix(s.r*s.b,1.,smoothstep(.8,3.,dot(c,vec3(.3,.6,.1)))); return shut(c+vec3(1.,.90,.74)*s.g); } // contact shade, light of the lamps in the air
      vec3 past(vec2 u){ // the old picture, read so that it does not get softer each time
        vec2 q=u/uPo, c=floor(q-.5)+.5, f=q-c, w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w=w1+w2; vec2 a=(c-1.)*uPo, b=(c+w2/w)*uPo, d=(c+2.)*uPo;
        vec3 s=textureLod(tH,b,0.).rgb*w.x*w.y+textureLod(tH,vec2(a.x,b.y),0.).rgb*w0.x*w.y+textureLod(tH,vec2(d.x,b.y),0.).rgb*w3.x*w.y+textureLod(tH,vec2(b.x,a.y),0.).rgb*w.x*w0.y+textureLod(tH,vec2(b.x,d.y),0.).rgb*w.x*w3.y;
        return max(vec3(0.),s/(w.x*w.y+(w0.x+w3.x)*w.y+w.x*(w0.y+w3.y))); }
      void main(){ vec2 u=v+uJ, g=u/uPx-.5; ivec2 c=ivec2(floor(g+.5)), top=ivec2(1./uPx+.5)-1; vec2 d=vec2(c)-g; float more=uPx.x/uPo.x, near=1., ws=0., ww=0.; vec3 cs=vec3(0.), cw=vec3(0.), mm=vec3(0.), mn=vec3(1.), mx=vec3(0.); ivec2 best=c; float gone=0., all=0.;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ ivec2 o=clamp(c+ivec2(i,j),ivec2(0),top); vec4 k=texelFetch(tC,o,0); vec2 e=d+vec2(float(i),float(j)); float r=dot(e,e), a=exp(-2.3*more*more*r), b=exp(-1.3*r); cs+=k.rgb*a; ws+=a; cw+=k.rgb*b; ww+=b; gone+=(1.-k.a)*b; all+=step(k.a,.01)*a; mm+=k.rgb*k.rgb*b; mn=min(mn,k.rgb); mx=max(mx,k.rgb);
          if(i*j!=0||i==j){ float z=texelFetch(tD,o,0).r; if(z<near){ near=z; best=o; } } }
        cw/=ww; gone/=ww; mm=sqrt(max(vec3(0.),mm/ww-cw*cw)); vec3 s=texture2D(tS,u).rgb; s.rb=mix(s.rb,vec2(1.),gone); /* dust hangs in front of the shade */ vec3 lo=light(max(mn,cw-mm*1.5),s), hi=light(min(mx,cw+mm*1.5),s);
        vec2 t=(vec2(best)+.5)*uPx; vec3 p=at(t,dist(near)); bool own=ofCar(p); vec4 q=(own?uPrevCar:uPrev)*vec4(p,1.); vec2 mv=t-uJ-(q.xy/q.w*.5+.5), old=v-mv;
        float quick=smoothstep(1.,6.,length(mv/uPo)), a=mix(max(.035,.15*min(1.,ws)),.2,quick); all=smoothstep(.1,.7,all/max(ws,1e-5)); /* a thin line right here */ gone=max(smoothstep(.15,.9,gone),all); a=max(a,gone*.45+.4*smoothstep(.75,1.,gone));
        if(!own){ vec2 e=old+uK; float w=0.; for(int i=0;i<4;i++) w+=.25-.25*smoothstep(.80,.92,dist(texture2D(tE,e+uPx*.8*vec2(ivec2((i&1)*2-1,(i&2)-1))).r)/q.w); w=min(1.,w*1.5); a=max(a,w*.6); quick=max(quick,w); } // something nearer hid it: what was seen there says nothing about it
         if(uNew>.5||old.x<0.||old.y<0.||old.x>1.||old.y>1.) a=1.;
        vec3 now=light(mix(cs/max(ws,1e-5),cw,max(max(gone,quick)*(1.-.7*all),max(smoothstep(.02,.005,ws),step(.99,a)))),s), o=now; if(a<1.){ vec3 mid=light(cw,s), k=past(old)-mid, e=abs(k)/max(vec3(.002),mix(mid-lo,hi-mid,step(0.,k))); k/=max(1.,max(e.r,max(e.g,e.b))); /* straight towards the middle: held back channel by channel, it would turn into another colour */ o=mix(mid+k,now,a); }
        gl_FragColor=vec4(o+(grain(gl_FragCoord.xy+uTurn*61.)-.5)/1023.,ofCar(at(u,dist(texelFetch(tD,clamp(c,ivec2(0),top),0).r)))?1.:0.); }`);
    // Blur of what rushes past, sharpening, tone, and the glow of air.js on top.
    this.lens = mat(`${SEEN}
      uniform sampler2D tC,tG,tR; uniform vec4 uG; uniform mat4 uPrev,uCar; uniform vec2 uPo,uPx; uniform float uShut,uIn,uT;
      float room(vec3 p){ if(uIn>.5) return 1.; vec3 q=abs((uCar*vec4(p,1.)).xyz-vec3(0.,.8,.05))-vec3(1.1,.72,2.3); return smoothstep(.05,1.6,length(max(q,vec3(0.)))); } // the ground right beside the car stays readable, without an edge
      void main(){ float n=grain(gl_FragCoord.xy+fract(uT*7.)*61.); vec4 k=textureLod(tC,v,0.); vec3 c=k.rgb; float still=1.;
        if(uShut>0.&&k.a<.5){ vec2 u=v+uJ, h=uPx*.75; vec3 p=at(u,dist(min(texture2D(tD,u).r,min(min(texture2D(tD,u+h).r,texture2D(tD,u-h).r),min(texture2D(tD,u+vec2(h.x,-h.y)).r,texture2D(tD,u+vec2(-h.x,h.y)).r))))); /* of what is around here, the nearest: single leaves would be blurred another way than what is beside them */ vec4 q=uPrev*vec4(p,1.); vec2 mv=(v-(q.xy/q.w*.5+.5))*uShut*room(p); float l=length(mv); mv*=min(1.,.035/max(l,1e-5)); still=1.-smoothstep(.0005,.004,l);
          if(l>.0008){ vec3 s=open_(c); float w=1.; for(int i=0;i<8;i++){ vec2 o=v+mv*((float(i)+n)/8.-.5); vec4 e=textureLod(tC,o,0.); if(e.a>.5||o.x<0.||o.x>1.||o.y<0.||o.y>1.) continue; s+=min(open_(e.rgb),vec3(12.)); w+=1.; } c=s/w; c=sqrt(c/(1.+c)); } } // the car goes along with the camera and stays sharp
        if(still>0.){ vec3 a=textureLod(tC,v+vec2(uPo.x,0.),0.).rgb,b=textureLod(tC,v-vec2(uPo.x,0.),0.).rgb,d=textureLod(tC,v+vec2(0.,uPo.y),0.).rgb,e=textureLod(tC,v-vec2(0.,uPo.y),0.).rgb; c=clamp(c+clamp((k.rgb-(a+b+d+e)*.25)*.75,-.07,.07)*still,0.,.998); }
        vec3 o=tone(open_(c)); o*=edge(v); o+=(n-.5)*.018*(1.-.6*dot(o,vec3(.33)));
        vec3 g=textureLod(tG,v,0.).rgb*uG.a+textureLod(tR,v,0.).rgb*uG.rgb; g=min(sqrt(g),vec3(1.))*smoothstep(0.,.02,max(g.r,max(g.g,g.b))); gl_FragColor=vec4(g+o*(1.-g),1.); }`);
  }
  // part: how many points are drawn along a side for each one that the canvas could have at most
  fit() { const { x: X, y: Y } = this.R.getDrawingBufferSize(this.size), x = Math.max(2, Math.round(X * this.part)), y = Math.max(2, Math.round(Y * this.part)), u = this.u;
    if (this.w !== x || this.h !== y) { this.drop(); this.w = x; this.h = y;
      const scene = () => Object.assign(new T.WebGLRenderTarget(x, y, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', colorSpace: T.LinearSRGBColorSpace, depthTexture: new T.DepthTexture(x, y, T.UnsignedIntType) }), { isXRRenderTarget: true }); /* three.js then uses the tone curve here too */ this.full = scene(); this.other = scene(); const half = () => new T.WebGLRenderTarget(Math.ceil(x / 2), Math.ceil(y / 2), { depthBuffer: false }); this.a = half(); this.b = half(); u.uPx.value.set(1 / x, 1 / y); }
    if (this.W !== X || this.H !== Y) { for (const h of this.kept || []) h.dispose(); this.W = X; this.H = Y; const all = () => new T.WebGLRenderTarget(X, Y, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', depthBuffer: false }); this.kept = [all(), all()]; u.uPo.value.set(1 / X, 1 / Y); this.fresh = true; } }
  drop() { for (const k of ['full', 'other', 'a', 'b']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; } }
  free() { this.drop(); for (const h of this.kept || []) h.dispose(); this.kept = null; this.w = this.W = 0; }
  // Smooth quality: straight to the canvas. If that was made for fine quality, it does not soften edges, so a buffer that does comes between.
  plain(scene, cam) {
    const R = this.R; if (this.smooth) { R.render(scene, cam); return; } const { x, y } = R.getDrawingBufferSize(this.size);
    if (this.flat?.width !== x || this.flat.height !== y) { this.flat?.dispose(); this.flat = new T.WebGLRenderTarget(x, y, { samples: 4, colorSpace: T.SRGBColorSpace, internalFormat: 'RGBA8' }); this.flat.isXRRenderTarget = true; /* three.js then treats it like the canvas: finished colours */ }
    R.setRenderTarget(this.flat); R.render(scene, cam); this.u.tC.value = this.flat.texture; this.pass(this.copy, null);
  }
  squeezed(f) { const R = this.R, t = R.toneMapping; R.toneMapping = SQUEEZED; try { return f(); } finally { R.toneMapping = t; } }
  compile() { return [this.shade, this.soft, this.join, this.lens].map(m => { this.quad.material = m; this.R.setRenderTarget(m === this.lens ? null : this.a); return this.R.compileAsync(this.scene, this.cam); }); } // ahead of the first picture
  pass(m, to) { this.quad.material = m; this.R.setRenderTarget(to); this.R.render(this.scene, this.cam); }
  // what: seconds since the last picture, the car, whether we sit in it, no motion blur, the lamps (at night), time; glow: works out the glow of the finished picture
  draw(scene, cam, { dt, car, inside, still, beam, sun, t }, glow) {
    const R = this.R, u = this.u; if (!this.ok) { R.render(scene, cam); return; } this.flat?.dispose(); this.flat = null; this.fit();
    // each picture is moved by a part of a point, in an order that soon has every place covered
    const e = cam.projectionMatrix.elements, V = cam.matrixWorldInverse, e8 = e[8], e9 = e[9], now = this.p.setFromMatrixPosition(cam.matrixWorld), jump = now.distanceTo(this.pos) > 6; this.pos.copy(now); this.turn = (this.turn + 1) % 24; const jx = halton(this.turn + 1, 2) - .5, jy = halton(this.turn + 1, 3) - .5; if (jump || inside !== this.wasIn) this.fresh = true; this.wasIn = inside;
    u.uPrev.value.multiplyMatrices(this.last, cam.matrixWorld); this.last.multiplyMatrices(cam.projectionMatrix, V); u.uCar.value.copy(car.matrixWorld).invert().multiply(cam.matrixWorld); u.uPrevCar.value.multiplyMatrices(this.lastCar, u.uCar.value); this.lastCar.multiplyMatrices(this.last, car.matrixWorld);
    const more = Math.log2(this.w / this.W) - .4; JIT.value.set([1, this.turn * .61803 % 1, more, 2 ** more]); e[8] = e8 + 2 * jx / this.w; e[9] = e9 + 2 * jy / this.h; u.uK.value.copy(u.uJ.value); u.uJ.value.set(-jx / this.w, -jy / this.h); u.tE.value = this.full.depthTexture; [this.full, this.other] = [this.other, this.full]; // the last picture's distances are kept for one more
    u.uP.value.set(e[0], e[5], e[8], e[9]);
    try { this.squeezed(() => { R.setRenderTarget(this.full); R.render(scene, cam); }); } finally { e[8] = e8; e[9] = e9; JIT.value.set([0, 0, 0, 1]); }
    u.tD.value = this.full.depthTexture; u.uNF.value.set(cam.near, cam.far); u.uIn.value = inside ? 1 : 0; u.uT.value = t; u.uTurn.value = this.turn * .61803 % 1; u.uShut.value = still || jump || !(dt > 0) ? 0 : Math.min(.6, 1 / 85 / dt); // the shutter is open for 1/85 s
    if (beam) { u.uLamp.value.setFromMatrixPosition(beam.matrixWorld).applyMatrix4(V); u.uAim.value.setFromMatrixPosition(beam.target.matrixWorld).applyMatrix4(V).sub(u.uLamp.value).normalize(); u.uUp.value.set(0, 1, 0).transformDirection(V); } u.uBeam.value = beam ? .55 : 0;
    this.p.set(...sun).normalize().transformDirection(V); u.uSunV.value.set(this.p.x, this.p.y, this.p.z, sun[3]);
    this.pass(this.shade, this.a); u.tS.value = this.a.texture; this.pass(this.soft, this.b); u.tS.value = this.b.texture;
    const [to, from] = this.kept; u.tC.value = this.full.texture; u.tH.value = from.texture; u.uNew.value = this.fresh ? 1 : 0; this.pass(this.join, to); this.kept = [from, to]; this.fresh = false;
    u.toneMappingExposure.value = R.toneMappingExposure; u.tC.value = to.texture; glow(to.texture, u); this.pass(this.lens, null);
  }
}
export { MORE };
