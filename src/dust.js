// What the wheels throw up: dust, water, chips of stone, drops of water and mud. Each is a picture that faces the camera, the farthest drawn first.
// A puff of dust and a handful of water are small films: three clouds that roll up and tear apart within 32 pictures (tools/blender/dust.py), and three
// sheets of water that tear into threads and drops within 16 (water.py). Their age picks the picture. Each was lit from six sides, and the shader adds
// these up for where the sun stands as seen from this one.
// In fine quality all this is a layer of its own (film.js): what lies behind stays as sharp as it was, and a cloud fades where it meets the ground or the car.
import * as T from 'three';
import { picture, unpacked } from './pictures.js';
import { FINE } from './film.js';

const PX = 128, COLS = 12, FILMS = [['dust.webp', 96], ['water.webp', 48]], N = 144; // each file has three sheets below each other: lit from right, above, left; from below, the front, the back; how much it covers
const FILM = [0, 1].map(() => { const t = new T.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { value: t }; });
let job = null; export const loadDust = () => job ||= (async () => {
  const all = FILM.map(() => new Uint8Array(PX * PX * N * 4)); let first = 0;
  for (const [img, n, at] of (await Promise.all(FILMS.map(([u]) => picture(u)))).map((img, i) => { const n = FILMS[i][1], at = first; first += n; return [img, n, at]; })) {
    const W = PX * COLS, H = PX * n / COLS, px = await unpacked(img, false, b => { const c = Object.assign(document.createElement('canvas'), { width: W, height: H * 3 }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); return g.getImageData(0, 0, W, H * 3).data; });
    all.forEach((d, s) => { let o = at * PX * PX * 4; for (let k = 0; k < n; k++) for (let y = 0; y < PX; y++) { let i = ((s * H + Math.floor(k / COLS) * PX + y) * W + k % COLS * PX) * 4, j = i + (2 - s) * H * W * 4; for (let x = 0; x < PX; x++, i += 4, j += 4, o += 4) { d[o] = px[i]; d[o + 1] = px[i + 1]; d[o + 2] = px[i + 2]; d[o + 3] = px[j]; } } }); }
  FILM.forEach((f, s) => { const t = new T.Data3DTexture(all[s], PX, PX, N); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; f.value.dispose(); f.value = t; });
})().catch(e => { job = null; throw e; });

// Kinds. Dust: 0 from a rolling wheel, .1 from a slide, .2 from a landing, .3 what hangs in the air for a long time. Water: 3 a sheet from the side of a tyre, 4 a jet from behind it, 5 a burst. 1 a stone, 2 a drop of water, 2.5 a drop of mud.
const K = 13, X = 0, VX = 3, KIND = 6, SIZE = 7, THICK = 8, LEFT = 9, LIFE = 10, GROUND = 11, GROW = 12;
export class Dust {
  constructor(tail, tailI, n = 640) {
    this.n = n; this.k = this.h = 0; this.most = n - Math.round(n * .15); /* the rest is for what hangs in the air, or all the drops and chips would soon take its place */ this.S = new Float32Array(n * K); this.far = new Float32Array(n); this.ord = []; this.go = new T.Vector3(); this.scene = new T.Scene(); // go: how the camera moves
    const g = this.g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
    this.buf = new T.InstancedInterleavedBuffer(new Float32Array(n * 12), 12).setUsage(T.DynamicDrawUsage); ['iP', 'iV', 'iA'].forEach((k, i) => g.setAttribute(k, new T.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    const v = x => ({ value: x }), u = this.u = { tA: FILM[0], tB: FILM[1], tD: v(null), uNF: v(new T.Vector2()), uDot: v(new T.Vector2(1, .002)) /* points of the scene for each of this layer; height of one a metre away */, c: v(new T.Color()), cW: v(new T.Color()), uSun: v(new T.Vector3(0, 1, 0)), uL: v(new T.Vector2(1, 1)) /* how much of its light comes from everywhere, and from the sun */, uTail: tail, uTailI: tailI, tSun: v(null), uSunM: v(new T.Matrix4()) /* what stands between here and the sun, see light.js */, go: v(this.go), uF: FINE };
    this.m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: u, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iP,iV,iA; uniform highp sampler2DShadow tSun; uniform mat4 uSunM; uniform vec3 go,uSun; uniform vec4 uTail; uniform vec2 uDot; uniform float uTailI; // iP: place, height of the ground; iV: how it flies, kind; iA: size, how thick, age 0 to 1, a number of its own
        varying vec4 k; varying vec3 q,w1,w2; varying vec2 at; varying float red,sd,lit;
        float seen(vec2 o){ vec3 a=(uSunM*vec4(iP.xyz+o.x*vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])+o.y*vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),1.)).xyz; vec2 e=abs(a.xy*2.-1.); return max(e.x,e.y)>.97?.4:texture(tSun,vec3(a.xy,a.z-.0006)); }
        void main(){ float kind=iV.w, s=iA.x, a=iA.y, film=0., pad=0.; vec3 p=(viewMatrix*vec4(iP.xyz,1.)).xyz, r=fract(sin(iA.w*vec3(12.99,78.23,39.43)+vec3(.1,1.7,3.1))*43758.55); float z=-p.z; if(z<.3||a<.003){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec2 X,Y,size=vec2(s); red=uTailI;
          if(kind<.5){ float t=(r.x-.5)*1.3; X=vec2(cos(t),sin(t)); Y=vec2(-X.y,X.x); if(r.y<.5) X=-X; a*=smoothstep(1.2,4.,z); film=kind>.25?floor(r.z*2.99)*32.+9.+15.*clamp(iA.z,0.,1.):(kind<.05?floor(r.z*2.2):kind<.15?1.:2.)*32.+clamp(iA.z,0.,1.)*31.; } // tilted a little and every second one mirrored: the clouds have an upper side
          else if(kind>2.9){ vec3 u=(viewMatrix*vec4(iV.xyz-go*.6,0.)).xyz; vec2 d=u.xy+p.xy/z*u.z; float l=length(d); X=l>.01?d/l:vec2(1.,0.); Y=vec2(-X.y,X.x); if(r.y<.5) Y=-Y; size.x*=mix(1.05,1.6,smoothstep(.15,.7,l/max(length(u),.01))); a*=smoothstep(.7,2.4,z); film=96.+(kind-3.)*16.+clamp(iA.z,0.,1.)*15.; } // it points to where it goes on the screen
          else if(kind>1.5){ vec3 b=p-(viewMatrix*vec4(iV.xyz-go,0.)).xyz*.014; vec2 d=p.xy-b.xy*z/max(-b.z,.2); float l=length(d), w=max(s,uDot.y*z*1.5); X=l>1e-4?d/l:vec2(0.,1.); Y=vec2(-X.y,X.x); p.xy-=d*.5; size=vec2(min(l+w,z*.09),w); a*=min(1.,2.*s/w); red=0.; } // a drop: the line it draws while the shutter is open
          else { float t=r.x*6.28; X=vec2(cos(t),sin(t)); Y=vec2(-X.y,X.x); size=vec2(min(s,z*.014)); red=0.; }
          vec2 c=position.xy, o=X*c.x*size.x+Y*c.y*size.y, e=iP.xz-uTail.xy; red*=exp(-dot(e,e)*.30)*step(0.,dot(e,uTail.zw)+.3); gl_Position=projectionMatrix*vec4(p.xy+o,p.z,1.);
          q=vec3(c.x+.5,.5-c.y,(film+.5)/${N}.); at=vec2(z,(iP.y+o.y-iP.w)/s); k=vec4(kind,a,s,z); sd=iA.w*6.28;
          vec3 l=(viewMatrix*vec4(uSun,0.)).xyz; vec2 h=vec2(dot(l.xy,X),dot(l.xy,Y)); w1=max(vec3(h.x,h.y,-h.x),0.); w2=max(vec3(-h.y,l.z,-l.z),0.); w1*=w1; w2*=w2; lit=kind<.5||kind>2.9?(seen(o)+seen(o*.6)+seen(o*.25))/3.:0.; }`,
      fragmentShader: `uniform highp sampler3D tA,tB; uniform highp sampler2D tD; uniform vec2 uNF,uL,uDot; uniform vec3 c,cW; uniform float uF; varying vec4 k; varying vec3 q,w1,w2; varying vec2 at; varying float red,sd,lit;
        void main(){ float kind=k.x, a=k.y, thick=.02; vec3 o; vec2 z=q.xy-.5;
          if(kind<.5||kind>2.9){ bool dry=kind<.5; vec4 e=texture(tA,q); vec3 b=texture(tB,q).rgb; a*=e.a; if(a<.002) discard; if(dry) a*=smoothstep(.5,.40,max(abs(z.x),abs(z.y))); e.rgb*=e.rgb; b*=b; thick=k.z*.30;
            float sun=dot(e.rgb,w1)+dot(b,w2), all=dot(e.rgb,vec3(.12,.40,.12))+dot(b,vec3(.10,.13,.13)); o=(dry?c:cW)*(uL.x*all*vec3(3.3,3.6,4.1)+uL.y*lit*sun*vec3(4.2,3.6,2.8))+vec3(1.,.05,.03)*red*(.2+b.z); }
          else if(kind>1.5){ vec2 e=1.-abs(z)*2.; a*=smoothstep(0.,.5,e.x)*smoothstep(0.,.8,e.y); o=kind>2.2?c*c*.42:cW*1.3; }
          else { z*=2.2; float e=-1.,l=0.; for(int i=0;i<6;i++){ float t=sd*7.+float(i)*1.047+.45*sin(sd*3.+float(i)*2.4); vec2 n=vec2(cos(t),sin(t)); float w=dot(z,n)/(.62+.34*fract(sin(sd+float(i)*1.7)*43.7)); if(w>e){ e=w; l=n.y; } } if(e>1.) discard; o=c*mix(vec3(.34),c,.5)*(e<.42?1.1:.75-.4*l); } // a chip of stone with flat faces, not a ball
          if(uF>.5){ float far=uNF.x*uNF.y/(uNF.y-texelFetch(tD,ivec2(gl_FragCoord.xy*uDot.x),0).r*(uNF.y-uNF.x)); a*=clamp((far-at.x)/(2.*thick)+.5,0.,1.); } // what stands in the middle of a cloud hides half of it
          else if(kind<.5||kind>2.9) a*=smoothstep(-.02,.22,at.y); // no telling what stands there: thin just above the ground, or a line would show where it meets it
          gl_FragColor=vec4(o,1.);
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a); }` });
    this.o = new T.Mesh(g, this.m); this.o.frustumCulled = false; this.scene.add(this.o); }
  put(x, y, z, vx, vy, vz, size, thick, life, kind = 0, grow = 0) { const { S } = this, i = (kind === .3 ? this.most + (this.h = (this.h + 1) % (this.n - this.most)) : this.k = (this.k + 1) % this.most) * K; S[i] = x; S[i + 1] = y; S[i + 2] = z; S[i + VX] = vx; S[i + VX + 1] = vy; S[i + VX + 2] = vz; S[i + KIND] = kind; S[i + SIZE] = size; S[i + THICK] = thick; S[i + LEFT] = S[i + LIFE] = life; S[i + GROUND] = y - (kind > 2.9 ? .1 : .25); S[i + GROW] = grow; }
  step(dt) { const { S } = this, slow = 1 - 1.7 * dt, held = 1 - .9 * dt, wx = .83 * (this.wind || 0) * (1 - slow), wz = .56 * (this.wind || 0) * (1 - slow); // wind: metres per second, which carry the dust away
    for (let i = 0; i < S.length; i += K) { if (S[i + LEFT] <= 0) continue; const kind = S[i + KIND], f = Math.max(0, (S[i + LEFT] -= dt) / S[i + LIFE]); for (let k = 0; k < 3; k++) S[i + k] += S[i + VX + k] * dt;
      if (kind < .5) { S[i + VX] = S[i + VX] * slow + wx; S[i + VX + 1] = S[i + VX + 1] * slow + .12 * dt; S[i + VX + 2] = S[i + VX + 2] * slow + wz; S[i + SIZE] += dt * (kind > .25 ? .8 * (.25 + f) : 2.3 * (.4 + f)); } else { S[i + VX + 1] -= 9.8 * dt; if (kind > 2.9) { S[i + VX] *= held; S[i + VX + 2] *= held; S[i + SIZE] += S[i + GROW] * dt; } } } }
  light(l) { if (l.shadow.map) { this.u.tSun.value = l.shadow.map.texture; this.u.uSunM.value = l.shadow.matrix; } } // the light of the sun, whose map changes as the car goes on
  // Hands over what is in the air, the farthest first. Gives how many.
  show(cam) { const { S, far, ord, buf: { array: B } } = this, e = cam.matrixWorldInverse.elements; ord.length = 0; for (let i = 0; i < this.n; i++) { const j = i * K; if (S[j + LEFT] > 0) { far[i] = e[2] * S[j] + e[6] * S[j + 1] + e[10] * S[j + 2]; ord.push(i); } } ord.sort((a, b) => far[a] - far[b]); let o = 0;
    for (const i of ord) { const j = i * K, kind = S[j + KIND], f = S[j + LEFT] / S[j + LIFE], dry = kind < .5; B[o++] = S[j]; B[o++] = S[j + 1]; B[o++] = S[j + 2]; B[o++] = S[j + GROUND]; B[o++] = S[j + VX]; B[o++] = S[j + VX + 1]; B[o++] = S[j + VX + 2]; B[o++] = kind;
      B[o++] = S[j + SIZE]; B[o++] = S[j + THICK] * (dry ? Math.sqrt(f) * Math.min(1, (1 - f) * 7 + .15) : kind > 2.9 ? Math.min(1, f * 2.5) : 1); B[o++] = dry ? 1 - f * f : 1 - f; /* dust tears fastest at first */ B[o++] = i * .137 % 1; }
    this.g.instanceCount = ord.length; if (o) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, o); this.buf.needsUpdate = true; } return ord.length; }
  clear() { this.S.fill(0); this.g.instanceCount = 0; }
}
