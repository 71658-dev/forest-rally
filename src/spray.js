// Water thrown up where a wheel crosses a puddle.
import * as T from 'three';
import { FINE, brief } from './film.js';
import { PATCH } from './world.js';
import { lowness } from './bumps.js';
import { smooth as ss } from './stage.js';

// ---------- where the puddles are ----------
// The same sums as the ground shader in world.js (lo, n3, n4, mud, damp) and weather.js (gW), so that a splash comes up exactly where the picture shows water. 0: none, 1: deep
const pic = (P, u, v) => { u = (u - Math.floor(u)) * 256 - .5; v = (v - Math.floor(v)) * 256 - .5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, i0 = i & 255, i1 = i + 1 & 255, j0 = (j & 255) * 256, j1 = (j + 1 & 255) * 256; return (P[j0 + i0] * (1 - a) + P[j0 + i1] * a) * (1 - b) + (P[j1 + i0] * (1 - a) + P[j1 + i1] * a) * b; };
export function water(x, z, off, s, wet, rain) {
  const ao = Math.abs(off); if (ao > 3.6 || !PATCH.road || !PATCH.moss) return 0;
  const lo = pic(PATCH.moss, x * .013, z * .013) * 1.9 + pic(PATCH.stones, x * .0041 + .3, z * .0041 + .3) * .8, n3 = pic(PATCH.leaves, x * .047 + .17, z * .047 + .17), n4 = pic(PATCH.road, x * .021 + .6, z * .021 + .6);
  const mud = ss(.30, .62, wet + ((lo - 1.05) * .5 + (n3 - .3) * 1.1 + (n4 - .5) * .35) * ss(0, .25, wet) * (1 - ss(.75, 1, wet))); if (!rain && mud < .05) return 0;
  const rut = Math.exp(-(((ao - .86) / .36) ** 2)), rim = ss(1.7, 3.5, ao), low = lowness(off, s, mud) * .46;
  return rain ? ss(0, .13, .36 + .24 * rut + (lo - 1) * 1.5 + (n4 - .5) * 1.7 - .22 * rim - low) : mud * ss(0, .10, .31 + .24 * rut + (lo - 1) * 1.4 + (n4 - .5) * 1.7 - .16 * rim - low);
}

// ---------- the splash ----------
// Each point is a handful of water: a thin sheet that tears into drops as it flies.
export class Spray {
  constructor(scene, n) {
    this.n = n; this.k = 0; this.live = 0; this.P = new Float32Array(n * 3); this.V = new Float32Array(n * 3); this.A = new Float32Array(n * 3); /* size, how thick, age 0 to 1 */ this.L = new Float32Array(n); this.F = new Float32Array(n); this.c = new T.Color();
    const g = this.g = new T.BufferGeometry(), at = (k, a) => g.setAttribute(k, new T.BufferAttribute(a, 3).setUsage(T.DynamicDrawUsage)); at('position', this.P); at('aA', this.A); at('aV', this.V); this.go = new T.Vector3();
    this.m = brief(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: this.c }, h: { value: 600 }, go: { value: this.go }, uF: FINE },
      vertexShader: `attribute vec3 aA,aV; uniform vec3 go; uniform float h; varying vec3 v; varying vec2 dir; varying float sd;
        void main(){ if(aA.y<=.004){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; } v=aA; sd=float(gl_VertexID)*7.31; vec4 p=modelViewMatrix*vec4(position,1.), b=modelViewMatrix*vec4(position-(aV-go*.6)*.02,1.);
          dir=vec2(b.x/b.z-p.x/p.z,p.y/p.z-b.y/b.z); dir=normalize(dir+vec2(1e-5,0.)); v.y*=smoothstep(.9,2.4,-p.z); gl_Position=projectionMatrix*p; gl_PointSize=min(h*.8,aA.x*h/max(.3,-p.z)); }`,
      fragmentShader: `uniform vec3 c; uniform float uF; varying vec3 v; varying vec2 dir; varying float sd;
        float r(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+sd)*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(r(i),r(i+vec2(1.,0.)),f.x),mix(r(i+vec2(0.,1.)),r(i+1.),f.x),f.y); }
        void main(){ vec2 z=gl_PointCoord-.5, q=vec2(dot(z,dir),dot(z,vec2(-dir.y,dir.x))); float d=length(q*vec2(1.7,2.3)); if(d>.98) discard; float edge=1.-d;
          float w=n(q*vec2(9.,17.))*.6+n(q*vec2(21.,39.)+5.)*.4; // threads along the way it flies
          float a=smoothstep(.62-.42*edge+.34*v.z,.86-.30*edge+.22*v.z,w+.16*(1.-v.z))*smoothstep(0.,.35,edge); vec2 k=q*vec2(17.,31.), i=floor(k); float s=r(i+31.); vec2 o=k-i-.3-.4*vec2(r(i+7.),r(i+13.)); float body=a*.62; a=max(body,.9*step(.72-.2*edge,s)*smoothstep(.30,.12,length(o*vec2(.6,1.)))*smoothstep(0.,.2,edge)); // and single drops
          a*=v.y; if(a<.01) discard; float shine=smoothstep(.60,.86,w)*edge+.35*step(body,a-.01); gl_FragColor=vec4(c*(.62+.55*w-.45*gl_PointCoord.y+1.15*shine),a); // brown water, bright where it catches the sky
          #include <colorspace_fragment>
          if(uF>.5) gl_FragColor=vec4(sqrt(gl_FragColor.rgb/(1.+gl_FragColor.rgb)),pow(a,.66)); }` }));
    const o = this.o = new T.Points(g, this.m); o.frustumCulled = false; o.renderOrder = 5; o.visible = false; scene.add(o);
  }
  put(x, y, z, vx, vy, vz, size, a, life) { const i = this.k = (this.k + 1) % this.n, j = i * 3; this.P.set([x, y, z], j); this.V.set([vx, vy, vz], j); this.A.set([size, a, 0], j); this.F[i] = this.L[i] = life; }
  // a wheel in w deep water at (x, y, z), going with (vx, vz) metres a second; (rx, rz): to the right of the car
  wheel(x, y, z, vx, vz, rx, rz, w, v, dt, few) {
    let n = Math.min(v * dt * (few ? 1.5 : 2.6) * w, 5) + Math.random(); for (n = Math.floor(n); n > 0; n--) for (const side of [-1, 1]) { const q = Math.random(), out = side * (1.0 + v * .10) * (.45 + .8 * q), f = .12 + Math.random() * .38; // to both sides, higher and wider the faster
      this.put(x + rx * side * .14, y + .10, z + rz * side * .14, vx * f + rx * out, (.7 + v * .115) * (.35 + .75 * Math.random()) * (.5 + .5 * w), vz * f + rz * out, .22 + v * .009 + Math.random() * .12, Math.min(.85, .35 + v * .02), .28 + Math.random() * .22 + v * .009); }
  }
  step(dt) { const { P, V, A, L, F, n } = this; let live = 0; for (let i = 0, j = 0; i < n; i++, j += 3) { if (L[i] <= 0) { A[j + 1] = 0; continue; } live++; L[i] -= dt; const f = Math.max(0, L[i] / F[i]); V[j + 1] -= 9.8 * dt; const q = 1 - .9 * dt; V[j] *= q; V[j + 2] *= q; for (let k = 0; k < 3; k++) P[j + k] += V[j + k] * dt; A[j] += dt * 1.5; A[j + 2] = 1 - f; if (f <= 0) A[j + 1] = 0; }
    if (live || this.live) for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true; this.live = live; this.o.visible = live > 0; }
  clear() { this.L.fill(0); this.A.fill(0); this.live = 1; }
}
