// What the wheels throw up: dust, chips of stone, drops of water and mud, all of them points that face the camera.
// A puff of dust is a small film (tools/blender/dust.py): one of three clouds that roll up and tear apart within 32 pictures. Its age
// picks the picture. Each was lit from six sides, and the shader adds these up for where the sun stands as seen from this puff.
import * as T from 'three';
import { picture, unpacked } from './pictures.js';
import { brief, FINE } from './film.js';

const PX = 128, COLS = 12, ROWS = 8, N = COLS * ROWS; // dust.webp: three sheets below each other: lit from right, above, left; from below, the front, the back; how much it covers
const FILM = [0, 1].map(() => { const t = new T.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { value: t }; });
let job = null; export const loadDust = () => job ||= (async () => {
  const img = await picture('dust.webp'), W = PX * COLS, H = PX * ROWS, px = await unpacked(img, false, b => { const c = Object.assign(document.createElement('canvas'), { width: W, height: H * 3 }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); return g.getImageData(0, 0, W, H * 3).data; });
  FILM.forEach((f, s) => { const d = new Uint8Array(PX * PX * N * 4); let o = 0; for (let k = 0; k < N; k++) for (let y = 0; y < PX; y++) { let i = ((s * H + Math.floor(k / COLS) * PX + y) * W + k % COLS * PX) * 4, j = i + (2 - s) * H * W * 4; for (let x = 0; x < PX; x++, i += 4, j += 4, o += 4) { d[o] = px[i]; d[o + 1] = px[i + 1]; d[o + 2] = px[i + 2]; d[o + 3] = px[j]; } }
    const t = new T.Data3DTexture(d, PX, PX, N); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; f.value.dispose(); f.value = t; });
})().catch(e => { job = null; throw e; });

export class Dust {
  constructor(scene, tail, tailI, n = 420) { this.n = n; this.k = 0; this.dirty = false; this.P = new Float32Array(n * 3).fill(-999); this.V = new Float32Array(n * 3); this.A = new Float32Array(n * 4); this.L = new Float32Array(n * 3); this.Y = new Float32Array(n); // Y: height of the ground; A: size, alpha, kind (0 dust, .1 dust from a slide, .2 from a landing, 1 stone, 2 drop of water, 2.5 drop of mud), age 0 to 1
    const g = this.g = new T.BufferGeometry(), at = (k, a, w) => g.setAttribute(k, new T.BufferAttribute(a, w).setUsage(T.DynamicDrawUsage)); at('position', this.P, 3); at('aA', this.A, 4); at('aV', this.V, 3); at('aY', this.Y, 1); this.go = new T.Vector3(); // go: how the camera moves
    this.m = brief(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tA: FILM[0], tB: FILM[1], c: { value: new T.Color() }, uSun: { value: new T.Vector3(0, 1, 0) }, uL: { value: new T.Vector2(1, 1) } /* how much of its light comes from everywhere, and from the sun */, uTail: tail, uTailI: tailI, h: { value: 600 }, go: { value: this.go }, uF: FINE, uW: { value: .66 } }, vertexShader: `attribute vec4 aA; attribute vec3 aV; attribute float aY; uniform vec3 go,uSun; uniform vec4 uTail; uniform float h,uTailI;
      varying vec2 dir; varying vec4 rot; varying vec3 v,w1,w2; varying float sd,at,red,low;
      void main(){ if(aA.y<=.004){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
        v=aA.xyz; sd=float(gl_VertexID)*2.4; vec4 p=modelViewMatrix*vec4(position,1.); float drop=step(.5,aA.z); v.y*=aA.z>1.5?1.:smoothstep(1.2,4.,-p.z)+drop;
        vec3 r=fract(sin(vec3(sd,sd+1.7,sd+3.1))*43758.55); float a=(r.x-.5)*1.3, m=r.y<.5?-1.:1.; rot=vec4(cos(a)*m,-sin(a)*m,sin(a),cos(a)); // tilted a little and every second one mirrored: the clouds have an upper side
        float kind=aA.z<.05?floor(r.z*2.2):aA.z<.15?1.:2.; at=(kind*32.+.5+clamp(aA.w,0.,1.)*31.)/${N}.;
        vec3 l=(viewMatrix*vec4(uSun,0.)).xyz; vec2 q=vec2(dot(rot.xy,vec2(l.x,-l.y)),dot(rot.zw,vec2(l.x,-l.y))); w1=max(vec3(q.x,-q.y,-q.x),0.); w2=max(vec3(q.y,l.z,-l.z),0.); w1*=w1; w2*=w2;
        vec2 e=position.xz-uTail.xy; low=(position.y-aY)/aA.x; red=uTailI*(1.-drop)*exp(-dot(e,e)*.30)*step(0.,dot(e,uTail.zw)+.3);
        vec4 b=modelViewMatrix*vec4(position-(aV-go)*.014,1.); dir=p.xy/p.z-b.xy/b.z; dir=vec2(-dir.x,dir.y); float ln=length(dir); dir/=ln+1e-6;
        gl_Position=projectionMatrix*p; gl_PointSize=aA.z>1.5?clamp(ln*h,3.,h*.07):min(aA.z>.5?h*.012:h*1.1,aA.x*h/max(.3,-p.z)); }`, fragmentShader: `uniform highp sampler3D tA,tB; uniform float uF,uW; uniform vec2 uL; uniform vec3 c; varying vec3 v,w1,w2; varying float sd,at,red,low; varying vec2 dir; varying vec4 rot;
      void puff(){ vec2 q=gl_PointCoord, z=q-.5;
        if(v.z>1.5){ float l=dot(z,dir),s=abs(dot(z,vec2(-dir.y,dir.x)))/max(fwidth(q.x),1e-4); float a=smoothstep(.5,.1,abs(l))*smoothstep(1.3,.3,s)*v.y; if(a<.01) discard; gl_FragColor=vec4(v.z>2.2?c*c*.42:c*1.5,a); }
        else if(v.z>.5){ z*=2.2; float e=-1.,l=0.; for(int i=0;i<6;i++){ float a=sd*7.+float(i)*1.047+.45*sin(sd*3.+float(i)*2.4); vec2 n=vec2(cos(a),sin(a)); float k=dot(z,n)/(.62+.34*fract(sin(sd+float(i)*1.7)*43.7)); if(k>e){ e=k; l=n.y; } } if(e>1.) discard; /* a chip of stone with flat faces, not a ball */ gl_FragColor=vec4(c*mix(vec3(.34),c,.5)*(e<.42?1.1:.75-.4*l),v.y); }
        else { vec3 p=vec3(vec2(dot(rot.xy,z),dot(rot.zw,z))+.5,at); vec4 a=texture(tA,p); float k=a.a*v.y*smoothstep(.5,.40,max(abs(z.x),abs(z.y)))*smoothstep(-.02,.22,low-z.y); /* thin just above the ground, or a line would show where it meets it */ if(k<.004) discard;
          vec3 b=texture(tB,p).rgb; a.rgb*=a.rgb; b*=b; float sun=dot(a.rgb,w1)+dot(b,w2), all=dot(a.rgb,vec3(.12,.40,.12))+dot(b,vec3(.10,.13,.13)); gl_FragColor=vec4(c*(uL.x*all*vec3(3.3,3.6,4.1)+uL.y*sun*vec3(4.2,3.6,2.8))+vec3(1.,.05,.03)*red*(.2+b.z),k); }
        #include <colorspace_fragment>
      }
      void main(){ puff(); if(uF>.5){ vec4 k=gl_FragColor; gl_FragColor=vec4(sqrt(k.rgb/(1.+k.rgb)),pow(k.a,uW)); } }` }));
    this.o = new T.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 5; scene.add(this.o); }
  put(x, y, z, vx, vy, vz, size, a, life, kind = 0) { const i = this.k = (this.k + 1) % this.n, j = i * 3, q = i * 4, { P, V, A, L } = this; this.Y[i] = y - .25; P[j] = x; P[j + 1] = y; P[j + 2] = z; V[j] = vx; V[j + 1] = vy; V[j + 2] = vz; A[q] = size; A[q + 1] = a; A[q + 2] = kind; A[q + 3] = 0; L[j] = L[j + 1] = life; L[j + 2] = a; this.dirty = true; }
  step(dt) { let any = false; const { P, V, A, L } = this, slow = 1 - 1.7 * dt;
    for (let i = 0; i < this.n; i++) { const j = i * 3, q = i * 4; if (L[j] <= 0) { if (A[q + 1] !== 0) { A[q + 1] = 0; any = true; } continue; }
      any = true; L[j] -= dt; const f = Math.max(0, L[j] / L[j + 1]), solid = A[q + 2] > .5; P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt; if (solid) V[j + 1] -= 9.8 * dt; else { V[j] *= slow; V[j + 1] = V[j + 1] * slow + .12 * dt; V[j + 2] *= slow; A[q] += dt * 2.3 * (.4 + f); }
      A[q + 3] = 1 - f * f; /* it tears fastest at first */ A[q + 1] = L[j + 2] * (solid ? 1 : Math.sqrt(f) * Math.min(1, (1 - f) * 7 + .15)); }
    if (any || this.dirty) { for (const k of ['position', 'aA', 'aV', 'aY']) this.g.attributes[k].needsUpdate = true; this.dirty = false; } }
  clear() { this.L.fill(0); this.A.fill(0); this.P.fill(-999); this.dirty = true; }
}
