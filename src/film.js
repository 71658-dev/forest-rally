// The last step of the picture. All qualities share the tone curve below. Fine quality draws the scene into a buffer with
// its full range of light and its distances, and puts the picture on the screen together from many of them: each is drawn
// with fewer points than the screen has, a fraction of a point off from the one before, and what the earlier ones showed is
// carried along to where it is now. So edges come out smooth and twigs sharp, though each picture is quick to draw.
// Then comes what a camera would see: darker creases and contact shade under plants and car, blur of what rushes past,
// light of the lamps in the night air, a little sharpening, grain and vignette.
import * as T from 'three';

// ---------- tone curve ----------
// ACES as three.js has it, then calmer greens, slightly cool shade and warm light. That would be a tenth of the work for every spot of every leaf, so it is worked out here once
// for a stage, into a table for each colour that light can have, and read from there. What comes out is ready for the screen: smooth quality has all its materials read it, fine quality the last step.
const TAB = 32, INTO = c => `${c}*${((TAB - 1) / TAB).toFixed(6)}+${(.5 / TAB).toFixed(6)}`, TABLE = { value: new T.Data3DTexture(new Uint32Array(TAB ** 3), TAB, TAB, TAB) };
Object.assign(TABLE.value, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', minFilter: T.LinearFilter, magFilter: T.LinearFilter, clone: () => TABLE.value }); // one and the same for all materials, also after three.js has copied their settings
// dull: how much of their colour dark things lose. Where there is little light, neither eye nor camera sees much of it: the wood by night is grey, and only what the lamps reach is green
function tones(exposure, dull = 0) {
  if (tones.of === exposure + dull * 99) return; tones.of = exposure + dull * 99; const d = TABLE.value.image.data, k = exposure / .6 * 1.06, light = i => { const c = Math.min(i / (TAB - 1), .998) ** 2; return Math.min(60, c / Math.max(1 - c, .004)) * k; }, L = Float64Array.from({ length: TAB }, (_, i) => light(i)); // see OPEN
  const fit = v => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081) + .17 * v * Math.exp(-v / .12) /* that curve alone leaves no detail in the shade of a wood, where a camera still shows some */, in1 = v => Math.min(1, Math.max(0, v)), out = v => Math.round(1023 * ((v = in1(v)) <= .0031308 ? v * 12.92 : 1.055 * v ** .41666 - .055));
  for (let z = 0, o = 0; z < TAB; z++) for (let y = 0; y < TAB; y++) for (let x = 0; x < TAB; x++) {
    const r = L[x], g = L[y], b = L[z], a0 = fit(.59719 * r + .35458 * g + .04823 * b), a1 = fit(.076 * r + .90834 * g + .01566 * b), a2 = fit(.0284 * r + .13383 * g + .83777 * b);
    let R = in1(1.60475 * a0 - .53108 * a1 - .07367 * a2), B = in1(-.00327 * a0 - .07276 * a1 + 1.07602 * a2), G = in1(-.10208 * a0 + 1.10813 * a1 - .00605 * a2); G -= .2 * Math.max(0, G - Math.max(R, B));
    const l = .2126 * R + .7152 * G + .0722 * B; if (dull) { const q = in1((l - .015) / .17), s = dull * (1 - q * q * (3 - 2 * q)); R += (l * .94 - R) * s; G += (l - G) * s; B += (l * 1.22 - B) * s; }
    const t = in1(l / .45), w = t * t * (3 - 2 * t), grey = l * .07; d[o++] = out((grey + R * .93) * (.95 + .08 * w)) | out(grey + G * .93) << 10 | out((grey + B * .93) * (1.07 - .105 * w)) << 20 | 3 << 30; }
  TABLE.value.needsUpdate = true;
}
{
  const k = 'tonemapping_pars_fragment', a = T.ShaderChunk[k], b = a.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
  uniform mediump sampler3D tTone; uniform highp vec2 uRim; bool done_=false; // uRim: 1 / size of the canvas. No step for the whole picture follows, so each spot loses the light towards the edges by itself
  vec3 CustomToneMapping( vec3 color ) { done_=true; color=max(color,vec3(0.)); vec3 c=sqrt(color/(1.+color)); vec2 u=gl_FragCoord.xy*uRim-.5; return textureLod(tTone,${INTO('c')},0.).rgb*(1.-.15*smoothstep(.12,.75,dot(u,u)*1.5)); }`);
  // For the buffer of fine quality the light is stored squeezed into 0 to 1, much as the eye sees it, and stretched out again before the lens
  // (OPEN). Pictures are averaged in between: with plain light, a twig that covers half of a pixel before the bright sky would leave it as
  // white as the sky, and all edges against the sky would be stairs. Squeezed, it comes out half as bright.
  const c = b.replace(/vec3 ReinhardToneMapping\( vec3 color \) \{[\s\S]*?\n\}/, 'vec3 ReinhardToneMapping( vec3 color ) { color=max(color,vec3(0.)); return sqrt(color/(1.+color)); }');
  if (a === b || b === c) throw new Error('three.js shader changed: ' + k); T.ShaderChunk[k] = c;
  T.ShaderChunk.colorspace_fragment = '#ifdef TONE_MAPPING\nif(!done_)\n#endif\n' + T.ShaderChunk.colorspace_fragment.trim() + '\n'; // the table's colours are finished
}
const SQUEEZED = T.ReinhardToneMapping, OPEN = 'vec3 open_(vec3 c){ c*=c; return c/max(1.-c,vec3(.004)); }\n';

// ---------- many pictures make one ----------
// Shared by all materials: x: 1 while pictures are put together; y: changes the pattern of dots from one picture to the next;
// z: levels of detail by which textures are read finer, as the picture on the screen has more points than the one drawn; w: the same as a factor.
export const JIT = { value: new Float32Array([0, 0, 0, 1]) };
export const LINES = { value: 1080 }; // points that are drawn from top to bottom
const RIM = { value: new Float32Array(2) }; T.ShaderMaterial.prototype.onBeforeCompile = s => { s.uniforms.uRim = RIM; s.uniforms.tTone = TABLE; };
{ // Leaves cover a part of a pixel. Without several samples per pixel, that part of the pictures shows the leaf, and the others what is behind it.
  const swap = (name, from, to) => { const s = T.ShaderChunk[name], r = s.replace(from, to); if (r === s) throw new Error('three.js shader changed: ' + name); T.ShaderChunk[name] = r; };
  swap('common', '#define PI ', 'uniform highp vec4 uJit;\n#define PI ');
  swap('alphatest_fragment', 'if ( diffuseColor.a == 0.0 ) discard;', 'if ( diffuseColor.a == 0.0 ) discard;\nTHIN');
  swap('map_fragment', 'texture2D( map, vMapUv )', 'texture2D( map, vMapUv, uJit.z )');
  T.ShaderChunk.alphatest_fragment = T.ShaderChunk.alphatest_fragment.replace('THIN', 'if(uJit.x>0.&&diffuseColor.a<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit.y)) discard;');
  for (const k of ['basic', 'lambert', 'standard', 'physical', 'phong', 'points', 'depth']) Object.assign(T.ShaderLib[k].uniforms, { uJit: JIT, uRim: RIM, tTone: TABLE });
}
export const THIN = 'if(uJit.x>0.&&diffuseColor.a<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit.y)) discard;';
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

const QV = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
// uZ: from what the buffer of distances holds to metres. uA: from a place in the picture to one in front of the camera, a metre away. uB: the way back
const SPACE = `varying vec2 v; uniform highp sampler2D tD; uniform vec4 uA,uB; uniform vec2 uZ,uJ;
  float dist(float d){ return 1./(uZ.x-d*uZ.y); }
  float far(vec2 u){ return dist(texture2D(tD,u).r); }
  vec3 at(vec2 u,float z){ return vec3((u*uA.xy+uA.zw)*z,-z); }
  float grain(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;
const EDGE = 'float edge(vec2 u){ u-=.5; return 1.-.30*smoothstep(.12,.75,dot(u,u)*1.5); }\n'; // edge: a lens gives less light there
const CAR = 'bool ofCar(vec3 p){ if(uIn>.5) return p.z>-2.5; vec3 q=abs((uCar*vec4(p,1.)).xyz-vec3(0.,.84,.05)); return q.x<1.12&&q.y<.76&&q.z<2.30; }';
export const SEEN = `uniform mediump sampler3D tT;\nvec3 seen(vec3 c){ return textureLod(tT,${INTO('clamp(c,0.,1.)')},0.).rgb; }\n${EDGE}`; // seen(c): what the screen shows for a colour of the buffer, from a table, see tones
// 1 while pictures are drawn squeezed: what is laid over them in part (dust, rain, flame) then has to be weighed anew, to come out as it would with plain light.
export const FINE = { value: 0 };
// What is there for one picture only, like a drop of rain, must not wait until many pictures have shown it. It takes away from the buffer's alpha, which is 1 otherwise.
export const brief = m => Object.assign(m, { blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor });
// The same for thin lines, like rain: alpha has four steps only, so a faint drop would leave it as it was. Here any drop takes all of it.
export const swift = m => Object.assign(brief(m), { blendDstAlpha: T.ZeroFactor });
// Plants leave a mark of their own there, two thirds. Their pictures and shapes know already how deep a spot lies among the leaves, and that they shade each other: the shade that is found
// in the picture itself (Film) would lay all of it on them a second time. LEAFY: the last line of such a material.
export const LEAFY = 'if(uJit.x>0.) gl_FragColor.a=.667;', marked = m => Object.assign(m, FINE.value ? { blendSrcAlpha: T.OneFactor, blendDstAlpha: T.ZeroFactor } : {});

// ---------- what water mirrors ----------
// Water shows what really stands behind it: the ray that it throws back is followed through the last picture until it goes behind something there. In fine quality only, as it takes a picture that is kept and knows its distances.
// uBack: from metres around the camera to a place in the last picture; uBackCar: the same for what goes along with the car; uCarAt: where that is; w: 1 if there is a last picture.
export const BACK = { tBack: { value: null }, tFar: { value: null }, uBack: { value: new T.Matrix4() }, uBackCar: { value: new T.Matrix4() }, uCarAt: { value: new T.Vector4() } };
export const BEHIND = `uniform sampler2D tBack; uniform highp sampler2D tFar; uniform mat4 uBack,uBackCar; uniform vec4 uCarAt;
  vec4 shown(vec2 u){ vec2 e=abs(u-.5); vec3 c=textureLod(tBack,u,0.).rgb; c*=c; return vec4(min(c/max(1.-c,vec3(.004)),vec3(40.)),smoothstep(.5,.44,max(e.x,e.y))); }
  // p: metres from the camera, r: the way of the ray. alpha: 0 where the last picture does not tell
  vec4 behind(vec3 p,vec3 r){ if(uCarAt.w<.5) return vec4(0.); bool own=distance(p,uCarAt.xyz)<5.; /* what is mirrored there is the car */ mat4 m=own?uBackCar:uBack; vec4 a=m*vec4(p,1.), d=m*vec4(r,0.), q; vec2 u, n=vec2(textureSize(tFar,0)); float z, t0=0., t=.09*(1.+.27*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit.y));
    for(int i=0;i<30;i++){ q=a+d*t; if(q.w<.3) break; u=q.xy/q.w*.5+.5; if(max(abs(u.x-.5),abs(u.y-.5))>.5) break; z=texelFetch(tFar,ivec2(u*n),0).a;
      if(q.w>z*1.002+.02){ float lo=t0, hi=t; for(int k=0;k<5;k++){ float c=.5*(lo+hi); q=a+d*c; z=texelFetch(tFar,ivec2((q.xy/q.w*.5+.5)*n),0).a; if(q.w>z*1.002+.02) hi=c; else lo=c; }
        q=a+d*hi; u=q.xy/q.w*.5+.5; z=texelFetch(tFar,ivec2(u*n),0).a; if(q.w-z<(own?3.:.15+.03*z)+2.*(hi-lo)) return shown(u); } // or else it only passes behind something thin
      t0=t; t*=1.27; }
    if(d.w>0.){ u=d.xy/d.w*.5+.5; if(max(abs(u.x-.5),abs(u.y-.5))<.5&&texelFetch(tFar,ivec2(u*n),0).a>45.) return shown(u); } // nothing in its way: the sky, or the woods far off
    return vec4(0.); }
`;
const AIR = .6; // points of the layer of dust and water for each one drawn, along a side: what rushes by is soft anyway
const MORE = 1.7; // points on the screen for each one drawn, along a side

// Every step paints over all of its picture, so wiping it first is a waste, about 1 ms in all on a chip inside the processor. Phones and tablets draw in tiles: there a wipe costs nothing, and without it each tile would fetch what was there.
const TILES = matchMedia('(pointer:coarse)').matches;

export class Film {
  constructor(R) {
    this.R = R; this.ok = R.extensions.has('EXT_color_buffer_float'); const gl = R.getContext(); this.smooth = gl.getContextAttributes().antialias; /* the canvas softens edges by itself */ this.cam = new T.Camera(); this.scene = new T.Scene(); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.size = new T.Vector2(); this.last = new T.Matrix4(); this.lastCar = new T.Matrix4(); this.pos = new T.Vector3(1e9, 0, 0); this.p = new T.Vector3(); this.q = new T.Vector3(); this.seat = new T.Vector3(); this.m = new T.Matrix4(); this.part = 1; this.turn = 0; this.fresh = true; this.puffs = null; // dust and water, see dust.js
    const v = x => ({ value: x }), u = this.u = { tD: v(null), uA: v(new T.Vector4()), uB: v(new T.Vector4()), uZ: v(new T.Vector2()), uNF: v(new T.Vector2()), uJ: v(new T.Vector2()), tC: v(null), tE: v(null), uK: v(new T.Vector2()), tH: v(null), tS: v(null), tG: v(null), tL: v(null), tM: v(null), tN: v(null), tW: v(null), tT: TABLE, tP: v(null), uAir: v(0), uPx: v(new T.Vector2()), uBlur: v(new T.Vector2()), uPo: v(new T.Vector2()), uPrev: v(new T.Matrix4()), uPrevCar: v(new T.Matrix4()), uCar: v(new T.Matrix4()), uShut: v(0), uIn: v(0), uGo: v(0), uT: v(0), uNew: v(1), uTurn: v(0), uSunny: v(new T.Vector2(.8, 3)), uLamp: v(new T.Vector3()), uAim: v(new T.Vector3()), uSide: v(new T.Vector3()), uUp: v(new T.Vector3()), uSunV: v(new T.Vector4()), uBeam: v(0), tSunN: v(null), tSunF: v(null), uSunN: v(new T.Matrix4()), uSunF: v(new T.Matrix4()), uRays: v(new T.Vector3()), uMist: v(new T.Color()) };
    const mat = (f, o) => new T.ShaderMaterial({ uniforms: u, vertexShader: QV, fragmentShader: SPACE + f, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    // r: how open a spot is, g: light of the lamps, or of the sun, that the air throws back, b: how much of the sun reaches it past what stands close by, a: linear depth for bilateral blur
    this.shade = mat(`uniform vec2 uPx; uniform float uIn,uBeam,uTurn; uniform vec3 uLamp,uAim,uSide,uUp; uniform vec4 uSunV; uniform mat4 uCar; ${CAR} // the car has a shadow map of its own
      // The sun in the haze: the way to a spot goes through light and through the shade of the trees, which the two maps of shadows know, and only what lies in the light throws some of it back.
      // uRays: how bright, how many metres, how much of the light a metre of air throws about.
      uniform highp sampler2DShadow tSunN,tSunF; uniform mat4 uSunN,uSunF; uniform vec3 uRays;
      void main(){ vec2 u=(floor(v/uPx+.25)+.5)*uPx; /* the middle of a point of the picture: between two, chance would choose which is read, and lines appear */ float z=far(u), open=1., mist=0., lit=1., g=fract(grain(gl_FragCoord.xy)+uTurn); vec3 p=at(u,z);
        if(z<70.&&(uIn<.5||z>2.5)){ vec2 e=uPx; float l=far(u-vec2(e.x,0.)),r=far(u+vec2(e.x,0.)),d=far(u-vec2(0.,e.y)),t=far(u+vec2(0.,e.y));
          vec3 dx=abs(l-z)<abs(r-z)?p-at(u-vec2(e.x,0.),l):at(u+vec2(e.x,0.),r)-p, dy=abs(d-z)<abs(t-z)?p-at(u-vec2(0.,e.y),d):at(u+vec2(0.,e.y),t)-p, n=normalize(cross(dx,dy));
          const float R=.75; vec2 w=min(vec2(.16),R*uB.xy/z), a=vec2(cos(g*2.399963),sin(g*2.399963)); float s=0.;
          for(int i=0;i<6;i++){ vec2 o=u+a*w*((float(i)+.5)/6.); a=mat2(-.7373688,.6754902,-.6754902,-.7373688)*a; /* on by the golden angle */ vec3 k=at(o,far(o))-p; float kk=dot(k,k); s+=max(0.,1.-kk/(R*R))*max(0.,dot(k,n)-.012-z*.0016)/sqrt(kk+.004); }
          open=mix(pow(max(0.,1.-s*.3525),1.5),1.,smoothstep(35.,70.,z));
          if(uSunV.w>0.&&z<50.&&!ofCar(p)){ float reach=.35+.035*z, thick=.10+.030*z; vec3 b=p+n*(.004+.0025*z), way=uSunV.xyz*reach; for(int i=0;i<8;i++){ float f=(float(i)+g)/8.; vec3 k=b+way*(f*(.35+.65*f)); vec2 o=k.xy*uB.xy/-k.z+uB.zw; if(o.x<0.||o.y<0.||o.x>1.||o.y>1.) break; float fz=far(o), q=-k.z-fz; if(q>.004+.0012*z&&q<thick){ lit=ofCar(k)||ofCar(at(o,fz))?1.:0.; break; } }
            lit=mix(1.-uSunV.w*(1.-lit),1.,smoothstep(25.,50.,z)); } }
        if(uBeam>0.){ float end=min(z,70.); mat3 to=transpose(mat3(uAim,uSide,uUp)); vec3 a=to*p*(end/z), b0=to*uLamp; /* along the beam, to its side and up: all go on evenly */ for(int i=0;i<10;i++){ float s=(float(i)+g)/10.; s*=s; vec3 k=a*s-b0; float f=k.x; if(f>.4){ vec2 b=k.yz/f; b*=b; mist+=(exp(-b.x*16.-b.y*110.)+.12*exp(-b.x*2.6-b.y*30.))/(f*f+6.)*exp(-f*.02)*s; } } mist*=end*.2*uBeam; }
        else if(uRays.x>0.){ vec3 dir=p/z, n0=uSunN[3].xyz-vec3(0.,0.,.0015), n1=mat3(uSunN)*dir, f0=uSunF[3].xyz-vec3(0.,0.,.0015), f1=mat3(uSunF)*dir; /* where the way begins on each map, and how far it goes there with each metre */ float l=length(dir), end=min(z,uRays.y), c=max(0.,dot(dir/l,uSunV.xyz));
          for(int i=0;i<16;i++){ float f=(float(i)+g)/16., s=end*f*f; vec3 q=n0+n1*s; float on=max(abs(q.x-.5),abs(q.y-.5))<.49?textureLod(tSunN,q,0.):textureLod(tSunF,f0+f1*s,0.); mist+=on*f*exp(-uRays.z*s); } // with the level named, as chips do not like to find it in a loop
          mist*=end*l*uRays.z*.125*uRays.x*(.07+.40*c*c+.95*pow(c,10.)); }
        gl_FragColor=vec4(open,min(1.,mist),lit,z); }`);
    this.copy = mat('uniform sampler2D tC; void main(){ gl_FragColor=vec4(texelFetch(tC,ivec2(gl_FragCoord.xy),0).rgb,1.); }');
    // separable 3-tap bilateral blur using packed half-res depth (a channel), without crossing edges; the pictures to come do the rest
    this.soft = mat(`uniform sampler2D tS; uniform vec2 uBlur; void main(){ vec4 c0=texelFetch(tS,ivec2(gl_FragCoord.xy),0); float z=c0.a, inv=1.5/(.02*z+.05), w=1.001; vec3 s=c0.rgb*w; for(int i=-1;i<=1;i+=2){ vec4 q=texture2D(tS,v+float(i)*uBlur); float k=exp(-abs(q.a-z)*inv)+.001; s+=q.rgb*k; w+=k; } gl_FragColor=vec4(s/w,z); }`);
    // What the last two steps need to know about a spot and what is around it. Those work on every point of the screen, and this only on those that were drawn, a third as many.
    // l: the new picture with contact shade and the light of the lamps in the air; alpha: 0 at a thin line of something brief. m: mean of the colours around, alpha: how little the last picture can tell about this place, as something brief is here or something nearer hid it then.
    // n: how much the colours differ (its root), alpha: how much of the blur it gets, 0 for the car. w: how far what is here has moved on the screen since the last picture.
    // Chips that share their memory with the processor take longer to write this down than to work it out: so it is packed as small as it goes, 16 bytes for each spot.
    this.look = mat(`layout(location=0) out highp vec4 l; layout(location=1) out highp vec4 m; layout(location=2) out highp vec4 n; layout(location=3) out highp vec2 w;
      uniform sampler2D tC,tS; uniform highp sampler2D tE; uniform mat4 uPrev,uPrevCar,uCar; uniform vec2 uPx,uK; uniform float uIn,uGo;
      // s: see above. leaf: 1 for plants. What is nearer than it seems from the light of the sky keeps that away, not the sun; and the sun can only be kept from what it shines on, which is the brighter part where it is strong: uSunny
      uniform vec2 uSunny; uniform vec3 uMist; vec3 light(vec3 c,vec3 s,float leaf){ c*=c; c/=max(1.-c,vec3(.004)); float y=dot(c,vec3(.3,.6,.1)), lit=smoothstep(uSunny.x,uSunny.y,y); s.r=mix(s.r,1.,max(.55*leaf,.55*lit)); s.b=mix(1.,s.b,(1.-.8*leaf)*(uSunny.x<.5?lit:1.)); c=c*mix(s.r*s.b,1.,smoothstep(.8,3.,y))+uMist*s.g; return sqrt(c/(1.+c)); }
      vec2 kind(float a){ return a>.5?vec2(1.,step(a,.85)):vec2(a,0.); } // x: what is brief, as without that mark, y: 1 for plants
      void main(){ ivec2 c=ivec2(gl_FragCoord.xy); 
        #define C(x,y) textureLodOffset(tC,v,0.,ivec2(x,y))
        #define D(x,y) textureLodOffset(tD,v,0.,ivec2(x,y)).r
        vec4 k=C(0,0), q0=C(-1,-1), q1=C(1,-1), q2=C(-1,1), q3=C(1,1), p0=C(0,-1), p1=C(-1,0), p2=C(1,0), p3=C(0,1), z=vec4(D(-1,-1),D(1,-1),D(-1,1),D(1,1)); float near=D(0,0);
        vec2 own_=kind(k.a), mean=(own_+(kind(q0.a)+kind(q1.a)+kind(q2.a)+kind(q3.a))*.1+(kind(p0.a)+kind(p1.a)+kind(p2.a)+kind(p3.a))*.32)/2.68; k.a=own_.x;
        vec4 a=vec4((k.rgb+(q0.rgb+q1.rgb+q2.rgb+q3.rgb)*.1+(p0.rgb+p1.rgb+p2.rgb+p3.rgb)*.32)/2.68,mean.x); vec3 b=(k.rgb*k.rgb+(q0.rgb*q0.rgb+q1.rgb*q1.rgb+q2.rgb*q2.rgb+q3.rgb*q3.rgb)*.1+(p0.rgb*p0.rgb+p1.rgb*p1.rgb+p2.rgb*p2.rgb+p3.rgb*p3.rgb)*.32)/2.68; b=sqrt(max(vec3(0.),b-a.rgb*a.rgb));
        vec2 t=v; if(z.x<near){ near=z.x; t=v-uPx; } if(z.y<near){ near=z.y; t=v+vec2(uPx.x,-uPx.y); } if(z.z<near){ near=z.z; t=v+vec2(-uPx.x,uPx.y); } if(z.w<near){ near=z.w; t=v+uPx; } // of what is around here, the nearest: its edge comes along with it, and single leaves are blurred like what is beside them
        vec3 p=at(t,dist(near)); bool own; float rm=1., hid=0.; if(uIn>.5){ own=p.z>-2.5; rm=own?0.:1.; } else { vec3 cp=(uCar*vec4(p,1.)).xyz, qf=abs(cp-vec3(0.,.84,.05)); own=qf.x<1.12&&qf.y<.76&&qf.z<2.30; vec3 qr=abs(cp-vec3(0.,.8,.05))-vec3(1.1,.72,2.3); rm=smoothstep(.05,1.6,length(max(qr,vec3(0.)))); }
        vec4 q=(own?uPrevCar:uPrev)*vec4(p,1.); w=t-uJ-(q.xy/q.w*.5+.5);
        if(!own){ vec2 f=v-uJ-w+uK; hid=min(1.,.75*(smoothstep(.92,.80,dist(texture2D(tE,f+uPx*.8).r)/q.w)+smoothstep(.92,.80,dist(texture2D(tE,f-uPx*.8).r)/q.w))); } // what was seen there says nothing about it
        vec3 s=texture2D(tS,v).rgb; float gone=1.-a.a; s.rb=mix(s.rb,vec2(1.),gone); /* dust hangs in front of the shade */
        l=vec4(light(k.rgb,s,own_.y),k.a); m=vec4(light(a.rgb,s,mean.y),max(smoothstep(.15,.9,gone),min(1.33*hid,.74+(.14+.1*uGo)*hid))); n=vec4(sqrt(b*1.5*min(vec3(1.),m.rgb/max(a.rgb,vec3(.01)))),rm); }`, { glslVersion: T.GLSL3 });
    // Puts the new picture (tL) and those before it (tH) together. For each spot on the screen: where was it in the last picture? What was there counts for most,
    // as long as it could also be here: it is held within the range of the points around in the new picture. Alpha tells the lens which spots belong to the car.
    this.join = mat(`uniform sampler2D tL,tH,tM,tN,tW; uniform vec2 uPx,uPo; uniform float uNew,uTurn,uGo;
      vec3 past(vec2 u){ // the old picture, read so that it does not get softer each time
        vec2 q=u/uPo, c=floor(q-.5)+.5, f=q-c, w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w=w1+w2; vec2 a=(c-1.)*uPo, b=(c+w2/w)*uPo, d=(c+2.)*uPo; float A=w0.x*w.y,B=w3.x*w.y,C=w.x*w0.y,D=w.x*w3.y,E=w.x*w.y;
        return max(vec3(0.),(textureLod(tH,b,0.).rgb*E+textureLod(tH,vec2(a.x,b.y),0.).rgb*A+textureLod(tH,vec2(d.x,b.y),0.).rgb*B+textureLod(tH,vec2(b.x,a.y),0.).rgb*C+textureLod(tH,vec2(b.x,d.y),0.).rgb*D)/(A+B+C+D+E)); }
      void main(){ vec2 u=v+uJ, g=u/uPx, c=floor(g)+.5, d=g-c, e=abs(d)*2.; float more=uPx.x/uPo.x, far_=min(1.,2.*exp2(-.83*more*more)), ws=(1.-(1.-far_)*e.x*e.x)*(1.-(1.-far_)*e.y*e.y); // ws: how well the points drawn meet this spot
        vec4 m=textureLod(tM,u,0.), n=textureLod(tN,u,0.), w=textureLod(tW,c*uPx,0.); float pace=length(w.xy/uPo); // pace: how many points it has moved since the last picture
        // What stands still is read close to the points drawn, as each picture draws others, and together they have them all. What moves has no time for that, so it is read evenly between them. And the faster it goes, the more the new picture counts: the old one has to be stretched and gets soft
        vec4 k=textureLod(tL,(c+sign(d)*max(vec2(0.),.5-(1.-e)*mix(1.15*more*more*.5,.5,min(1.,pace))))*uPx,0.); float all=smoothstep(.3,.06,k.a), gone=max(max(m.a,uGo*textureLod(tM,c*uPx,0.).a),all); // all: a thin line of something brief, gone: that, or something brief is around here, or this place was hidden. That it was hidden has to come from the very point the movement is from, when things move: a mean of those around would leave single dots of what was in front
        float a=max(max(max(.035,.15*ws),.42*pace/(pace+2.)),gone*.45+.4*smoothstep(.75,1.,gone)); vec2 old=v-w.xy, i=abs(old-.5); if(uNew>.5||max(i.x,i.y)>.5) a=1.; vec3 o=mix(k.rgb,m.rgb,max(gone*(1.-.7*all),step(.99,a)));
        if(a<1.){ vec3 h=past(old)-m.rgb, x=abs(h)/(n.rgb*n.rgb+.002); o=mix(m.rgb+h/max(1.,max(x.r,max(x.g,x.b))),o,a); } /* straight towards the middle: held back channel by channel, it would turn into another colour */
        gl_FragColor=vec4(o+(grain(gl_FragCoord.xy+uTurn*61.)-.5)/1023.,step(n.a,.02)); }`);
    // Blur of what rushes past, sharpening, tone, and the glow of air.js on top. All that waits for nothing is read first: the chip then fetches it in one go, which saves a tenth of the time.
    this.lens = mat(`${SEEN}${OPEN}
      uniform sampler2D tC,tW,tN,tG,tP; uniform float uAir; uniform vec2 uPo; uniform float uShut,uT;
      void main(){ float n=grain(gl_FragCoord.xy+fract(uT*7.)*61.); vec2 h=uPo*.5, q=v+uJ; vec4 k=textureLod(tC,v,0.); vec3 c=k.rgb, d=textureLod(tC,v+h,0.).rgb+textureLod(tC,v-h,0.).rgb, g=textureLod(tG,v,0.).rgb; vec2 mv=textureLod(tW,q,0.).xy*(uShut*textureLod(tN,q,0.).a*step(k.a,.5)); // the car goes along with the camera and stays sharp
        float l=length(mv); mv*=min(1.,.035/max(l,1e-5)); float still=1.-smoothstep(.0005,.004,l);
        if(l>.0008){ float z=length(mv/uPo), m=clamp(ceil(z*.5),2.,12.); /* a reading every two points: that close together they miss nothing. Only in the longest smears are they farther apart, and chance fills the gaps; everywhere, it would show as a fine hatching */ vec2 o=v+mv*((.5+(n-.5)*max(0.,1.-2.*m/z))/m-.5); mv/=m; vec4 s=vec4(c*c,1.)*mix(1.,.015*m,smoothstep(.002,.012,l)); /* what rushes by leaves an even smear, not a line with a veil around it */ for(float i=0.;i<m;i++){ vec4 a=textureLod(tC,o,0.); s+=vec4(a.rgb*a.rgb,1.)*(1.-a.a); o+=mv; } c=sqrt(s.rgb/s.a); }
        c+=clamp((k.rgb*2.-d)*.66,-.07,.07)*still; // each of the two reads in d is the mean of four points
        if(uAir>0.){ vec4 a=textureLod(tP,v,0.); if(a.a>.001){ c=open_(c)*(1.-a.a)+a.rgb; c=sqrt(c/(1.+c)); } } // dust and water
        vec3 o=seen(c)*edge(v); o+=(n-.5)*.018*(1.-.6*dot(o,vec3(.33))); g=min(sqrt(g),vec3(1.))*min(1.,max(g.r,max(g.g,g.b))*70.); gl_FragColor=vec4(g+o*(1.-g),1.); }`);
  }
  // part: how many points are drawn along a side for each one that the canvas could have at most
  fit() { const { x: X, y: Y } = this.R.getDrawingBufferSize(this.size), x = Math.max(2, Math.round(X * this.part)), y = Math.max(2, Math.round(Y * this.part)), u = this.u;
    if (this.w !== x || this.h !== y) { this.drop(); this.w = x; this.h = y; this.blank = true; // no distances of a last picture yet
      const scene = () => Object.assign(new T.WebGLRenderTarget(x, y, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', colorSpace: T.LinearSRGBColorSpace, depthTexture: new T.DepthTexture(x, y, T.UnsignedIntType) }), { isXRRenderTarget: true }); /* three.js then uses the tone curve here too */ this.full = scene(); this.other = scene(); const half = () => new T.WebGLRenderTarget(Math.ceil(x / 2), Math.ceil(y / 2), { type: T.HalfFloatType, depthBuffer: false }); this.a = half(); this.b = half(); this.mist = new T.WebGLRenderTarget(Math.ceil(x * AIR), Math.ceil(y * AIR), { type: T.HalfFloatType, depthBuffer: false }); this.g = new T.WebGLRenderTarget(x, y, { count: 4, type: T.HalfFloatType, depthBuffer: false }); Object.assign(this.g.textures[0], { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2' }); this.g.textures[1].type = this.g.textures[2].type = T.UnsignedByteType; this.g.textures[3].format = T.RGFormat; [u.tL.value, u.tM.value, u.tN.value, u.tW.value] = this.g.textures; u.uPx.value.set(1 / x, 1 / y); }
    if (this.W !== X || this.H !== Y) { for (const h of this.kept || []) h.dispose(); this.W = X; this.H = Y; const all = () => new T.WebGLRenderTarget(X, Y, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', depthBuffer: false }); this.kept = [all(), all()]; u.uPo.value.set(1 / X, 1 / Y); this.fresh = true; } }
  drop() { for (const k of ['full', 'other', 'a', 'b', 'mist', 'g']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; } }
  free() { this.drop(); for (const h of this.kept || []) h.dispose(); this.kept = null; this.w = this.W = 0; }
  // Smooth quality, and all of it on chips that cannot draw into a buffer with the full range of light: straight to the canvas. If that was made for fine quality, it does not soften edges, so a buffer that does comes between.
  plain(scene, cam) {
    const R = this.R, { x, y } = R.getDrawingBufferSize(this.size); RIM.value.set([1 / x, 1 / y]); LINES.value = y; tones(R.toneMappingExposure, this.dull); const all = () => { R.render(scene, cam); if (!this.air(cam, y)) return; const wipe = R.autoClear; R.autoClear = false; R.render(this.puffs.scene, cam); R.autoClear = wipe; }; if (this.smooth) { all(); return; }
    if (this.flat?.width !== x || this.flat.height !== y) { this.flat?.dispose(); this.flat = new T.WebGLRenderTarget(x, y, { samples: 4, colorSpace: T.SRGBColorSpace, internalFormat: 'RGBA8' }); this.flat.isXRRenderTarget = true; /* three.js then treats it like the canvas: finished colours */ }
    R.setRenderTarget(this.flat); all(); this.u.tC.value = this.flat.texture; this.pass(this.copy, null);
  }
  air(cam, high) { const P = this.puffs; if (!P || !P.show(cam)) return false; P.u.uDot.value.y = 2 / high / cam.projectionMatrix.elements[5]; return true; } // high: points from top to bottom
  squeezed(f) { const R = this.R, t = R.toneMapping; R.toneMapping = SQUEEZED; try { return f(); } finally { R.toneMapping = t; } }
  compile() { return [this.shade, this.soft, this.look, this.join, this.lens].map(m => { this.quad.material = m; this.R.setRenderTarget(m === this.lens ? null : m === this.look ? this.g : this.a); return this.R.compileAsync(this.scene, this.cam); }); } // ahead of the first picture
  pass(m, to) { const R = this.R, wipe = R.autoClear; R.autoClear = TILES; this.quad.material = m; R.setRenderTarget(to); R.render(this.scene, this.cam); R.autoClear = wipe; }
  // what: seconds since the last picture, the car, whether we sit in it, no motion blur, for how many seconds the shutter is open, the lamps (at night), the sun in the haze (how bright, 0 for none, how far, how thick the haze, its colour, the two maps of shadows), time; glow: works out the glow of the finished picture
  draw(scene, cam, { dt, car, inside, still, shut, beam, sun, rays, t }, glow) {
    const R = this.R, u = this.u; if (!this.ok) { this.plain(scene, cam); return; } this.flat?.dispose(); this.flat = null; this.fit(); LINES.value = this.h;
    // each picture is moved by a part of a point, in an order that soon has every place covered
    const e = cam.projectionMatrix.elements, V = cam.matrixWorldInverse, e8 = e[8], e9 = e[9], now = this.p.setFromMatrixPosition(cam.matrixWorld), step = now.distanceTo(this.pos), jump = step > 6, seat = this.q.setFromMatrixPosition(car.matrixWorld); u.uGo.value = Math.min(1, Math.max(step, seat.distanceTo(this.seat)) / .05); /* only as the camera or the car moves on does something come out from behind something else */ this.seat.copy(seat); this.pos.copy(now); this.turn = (this.turn + 1) % 24; const jx = halton(this.turn + 1, 2) - .5, jy = halton(this.turn + 1, 3) - .5; if (jump || inside !== this.wasIn) this.fresh = true; this.wasIn = inside;
    { const o = this.m.makeTranslation(now.x, now.y, now.z), ready = !this.fresh && !this.blank && this.kept?.[1] && this.a; BACK.uBack.value.multiplyMatrices(this.last, o); BACK.uBackCar.value.copy(car.matrixWorld).invert().multiply(o).premultiply(this.lastCar); const c = car.matrixWorld.elements; BACK.uCarAt.value.set(inside ? 1e6 : c[12] - now.x, c[13] - now.y, c[14] - now.z, ready ? 1 : 0); this.blank = false; BACK.tBack.value = ready ? this.kept[1].texture : null; BACK.tFar.value = ready ? this.a.texture : null; }
    u.uPrev.value.multiplyMatrices(this.last, cam.matrixWorld); this.last.multiplyMatrices(cam.projectionMatrix, V); u.uCar.value.copy(car.matrixWorld).invert().multiply(cam.matrixWorld); u.uPrevCar.value.multiplyMatrices(this.lastCar, u.uCar.value); this.lastCar.multiplyMatrices(this.last, car.matrixWorld);
    const more = Math.log2(this.w / this.W) - .4; JIT.value.set([1, this.turn * .61803 % 1, more, 2 ** more]); e[8] = e8 + 2 * jx / this.w; e[9] = e9 + 2 * jy / this.h; u.uK.value.copy(u.uJ.value); u.uJ.value.set(-jx / this.w, -jy / this.h); u.tE.value = this.full.depthTexture; [this.full, this.other] = [this.other, this.full]; // the last picture's distances are kept for one more
    u.uA.value.set(2 / e[0], 2 / e[5], (e[8] - 1) / e[0], (e[9] - 1) / e[5]); u.uB.value.set(e[0] / 2, e[5] / 2, .5 - e[8] / 2, .5 - e[9] / 2);
    try { this.squeezed(() => { R.setRenderTarget(this.full); R.render(scene, cam); }); } finally { e[8] = e8; e[9] = e9; JIT.value.set([0, 0, 0, 1]); }
    u.tD.value = this.full.depthTexture; u.uNF.value.set(cam.near, cam.far); u.uZ.value.set(1 / cam.near, 1 / cam.near - 1 / cam.far); u.uIn.value = inside ? 1 : 0; u.uT.value = t; u.uTurn.value = this.turn * .61803 % 1; u.uShut.value = still || jump || !(dt > 0) ? 0 : Math.min(.4, shut / dt); // shut: for how many seconds the shutter is open, so that the verge rushes by and can still be seen
    if (beam) { u.uLamp.value.setFromMatrixPosition(beam.matrixWorld).applyMatrix4(V); u.uAim.value.setFromMatrixPosition(beam.target.matrixWorld).applyMatrix4(V).sub(u.uLamp.value).normalize(); u.uUp.value.set(0, 1, 0).transformDirection(V); u.uSide.value.crossVectors(u.uAim.value, u.uUp.value).normalize(); u.uUp.value.crossVectors(u.uSide.value, u.uAim.value); } u.uBeam.value = beam ? .42 : 0; u.uRays.value.fromArray(rays); if (beam) u.uMist.value.setRGB(1, .95, .86); else u.uMist.value.setRGB(...rays[3]); for (const [k, m, l] of [['tSunN', 'uSunN', rays[4]], ['tSunF', 'uSunF', rays[5]]]) { u[k].value = l.map.texture; u[m].value.multiplyMatrices(l.matrix, cam.matrixWorld); } // the maps are there in all weathers: a chip refuses to draw with a program that asks for a map of shadows and gets none
    { const m = this.mist, P = this.puffs, any = this.air(cam, m.height); u.uAir.value = any ? 1 : 0; if (any) { P.u.tD.value = u.tD.value; P.u.uNF.value.copy(u.uNF.value); P.u.uDot.value.x = this.w / m.width; const a = R.getClearAlpha(); R.setClearAlpha(0); R.setRenderTarget(m); R.render(P.scene, cam); R.setClearAlpha(a); u.tP.value = m.texture; } }
    this.p.set(...sun).normalize().transformDirection(V); u.uSunV.value.set(this.p.x, this.p.y, this.p.z, sun[3]); u.uSunny.value.fromArray(sun[4] || [.8, 3]);
    this.pass(this.shade, this.a); u.tS.value = this.a.texture; u.uBlur.value.set(u.uPx.value.x * 2.6, 0); this.pass(this.soft, this.b); u.tS.value = this.b.texture; u.uBlur.value.set(0, u.uPx.value.y * 2.6); this.pass(this.soft, this.a); u.tS.value = this.a.texture;
    const [to, from] = this.kept; u.tC.value = this.full.texture; u.tH.value = from.texture; u.uNew.value = this.fresh ? 1 : 0; this.pass(this.look, this.g); this.pass(this.join, to); this.kept = [from, to]; this.fresh = false;
    tones(R.toneMappingExposure, this.dull); u.tC.value = to.texture; glow(to.texture, u); this.pass(this.lens, null);
  }
}
export { MORE };
