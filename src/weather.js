// Rain and wet ground. Fog and light of each weather are set in LOOK (world.js) and drawn by air.js.
import * as T from 'three';
import { FINE, swift, BACK, BEHIND } from './film.js';
import { mirror } from './air.js';
import { SURFACE, NET } from './skin.js';

// ---------- wet road ----------
// Changes the ground shader of world.js: everything darker and smoother, water standing in the wheel tracks and hollows.
// Around the water the mud is soaked and darkens bit by bit. soak: how much. gS: how much of the sun's gloss a spot of mud gives back, in patches and on the
// tops of the clods, so that a road seen against the sun does not turn into one white sheet. All from what has been read already. Dry road is left as it is.
// The water shows the sky from the environment map and the forest from the strip of trees that the car paint uses too.
const SOAK = ' float soak=mud*smoothstep(.0,.14,pool+.02)*(1.-gW); c*=1.-.36*soak; gS=mix(1.,mix(min(1.2,(.08+.92*smoothstep(.30,.85,gH))*(.25+1.3*smoothstep(.12,.55,n3)))*(1.-.3*soak),.7,gW),mud);';
export const WET = {
  dark: { value: .84 }, // how dark mud is; by night it is drawn brighter than it is, so that the road can still be seen
  pars: hq => `uniform sampler2D uStrip; uniform vec3 uLit; uniform float uT,uMud; float gN2,gS=1.;
    vec2 ring(vec2 p,float r){ vec2 i=floor(p); vec3 h=fract(sin(vec3(dot(i,vec2(12.98,78.23)),dot(i,vec2(39.35,11.13)),dot(i,vec2(73.16,52.24))))*43758.55); float t=fract(uT*r+h.z); vec2 d=fract(p)-.3-.4*h.xy; float l=length(d), w=(l-t*.42)*26.; return d/(l+.01)*sin(w)*exp(-w*w*.12)*(1.-t)*(1.-t); }
    vec3 forest(vec3 sky,vec3 r){ float side=r.x*vR.y-r.z*vR.z, along=-r.x*vR.z-r.z*vR.y, far=max(9.-sign(side)*vG.x,3.)/max(abs(side),.02), h=far*max(r.y,0.); /* a stream goes on between the trees: there they stand all around */
      vec2 u=vec2((vR.x+along*far)/64.+step(0.,side)*.37,clamp(h/20.,.02,.98)); vec4 k=textureLod(uStrip,u,clamp(log2(far*max(.12,.20/max(abs(side),.02))),0.,8.)); /* a ray along the road passes many trees on the way to the next spot: all of them blurred into one, or they would be a comb of fine lines */ k.a*=smoothstep(1.,.85,h/20.); return mix(sky,k.rgb/max(k.a,.25)*uLit,min(.8,k.a)); }
    ${hq ? BEHIND : ''}vec3 mirrored(vec3 sky,vec3 v,vec3 n,vec3 way){ vec3 r=inverseTransformDirection(reflect(-v,n),viewMatrix), c=forest(sky,r); ${hq ? 'r.y=max(r.y,.02); vec4 b=behind(way,normalize(r)); c=mix(c,b.rgb,b.a); ' : ''}return c; }`, // what stands there, as far as the last picture shows it, or else the strip of trees and the sky
  // gW: how much water stands here
  pools: 'gW=road*smoothstep(.0,.13,damp-gH*.46); gN.xy*=(1.-.35*road)*(1.-gW); c*=mix(mix(.70,.46,road),.34,gW);',
  // the road: hard dry earth, and mud with water in its tracks and hollows (now.b, from skin.js; pool: how much of it is close by); in rain the dry stretches are wet too
  earth: rain => 'gW=road*smoothstep(.01,.17,now.b-(gH-.45)*.14*min(1.,9./vDist)); ' /* far off, single clods no longer stand out of the water one by one */ + (rain ? 'gN.xy*=(1.-.35*road*(1.-mud))*(1.-gW); c*=mix(mix(.70,mix(.46,.80,mud),road),mix(.34,.55,mud),gW);' : 'gN.xy*=1.-gW; c*=(1.-.46*gW)*mix(1.,uMud,mud);') + SOAK,
  rough: (rain, hq) => rain ? `float roughnessFactor=mix(mix(.86,mix(${hq ? '.27,.33' : '.36,.42'},mud),road),.04,gW);` : 'float roughnessFactor=mix(mix(mix(.98,.84,worn),mix(.58,.30,soak),mud),.06,gW);',
  ripples: hq => `if(gW>.3&&vDist<${hq ? 24 : 12}.){ vec2 q=ring(vW*3.1,1.5)${hq ? '+ring(vW*4.7+.37,1.9)' : ''}; q*=.16*gW*smoothstep(${hq ? 24 : 12}.,4.,vDist); normal=normalize(normal+gT*q.x+gB*q.y); }`,
  // In fine quality what is only wet mirrors too, blurred by its grain: each picture follows one ray of many, and together they make the blur.
  reflect: (rain, hq) => `#include <lights_fragment_maps>\nmaterial.specularColor=vec3(${rain ? hq ? 'mix(.07+.09*road,.24,gW)' : 'mix(.07,.24,gW)' : 'mix(.04,mix(.045,.20*(.6+.9*n3),gW),mud)'}); /* a little more mirror than real water, to read at speed */ ${hq ? `{ float film=max(gW,${rain ? '.75*road' : '.5*soak'})${rain ? '' : '*mud'}; if(film>.05){ vec2 h=fract(vec2(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))),37.43*fract(dot(gl_FragCoord.xy,vec2(.00583715,.06711056))))+uJit.y*vec2(1.,1.618))-.5; radiance=mix(radiance,mirrored(radiance,geometryViewDir,normalize(geometryNormal+(gT*h.x+gB*h.y)*.36*(1.-gW)),vWay),film); } }` : `if(gW${rain ? '' : '*mud'}>.05) radiance=mix(radiance,mirrored(radiance,geometryViewDir,geometryNormal,vWay),gW);`}`,
  uniforms: TIME => ({ uT: TIME, uStrip: mirror.uStrip, uLit: mirror.uLit, uMud: WET.dark, ...BACK })
};

// ---------- falling rain ----------
// A box of drops goes with the camera, each drop keeps its place in the world. A drop is drawn as the line it moves along
// while the shutter is open, as seen from the moving car, so the rain slants towards the driver at speed.
const BOX = [24, 12, 24], FALL = [1.4, -9.5, .8];
export function rain({ root, up, TIME, look, hq }) {
  const n = hq ? 1500 : 600, P = new Float32Array(n * 12), C = new Int8Array(n * 8), I = new Uint16Array(n * 6), g = new T.BufferGeometry();
  for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random()]; for (let k = 0; k < 4; k++) { P.set(s, i * 12 + k * 3); C[i * 8 + k * 2] = k & 1 ? 1 : -1; C[i * 8 + k * 2 + 1] = k >> 1; } I.set([0, 1, 2, 1, 3, 2].map(k => k + i * 4), i * 6); }
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aC', new T.BufferAttribute(C, 2)); g.setIndex(new T.BufferAttribute(I, 1));
  const eye = new T.Vector3(1e9, 0, 0), mid = new T.Vector3(), vel = new T.Vector3(), v = new T.Vector3(); let at = 0;
  const m = swift(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uT: TIME, uMid: { value: mid }, uVel: { value: vel }, uC: { value: new T.Color(...look.rain) }, uF: FINE, uPx: { value: .002 } },
    vertexShader: `attribute vec2 aC; uniform vec3 uMid,uVel; uniform float uT,uPx; varying float a; varying float y;
      void main(){ vec3 B=vec3(${BOX.map(x => x.toFixed(1))}),F=vec3(${FALL.map(x => x.toFixed(1))}); float r=.85+.3*fract(position.x*91.7+position.z*37.); vec3 p=uMid-B*.5+mod(position*B+F*r*uT-uMid,B), e=abs(p-uMid)/B*2.;
        vec4 u=viewMatrix*vec4(p,1.), w=viewMatrix*vec4(p-(F*r-uVel)*.022,1.); float z=-max(u.z,w.z); y=aC.y; a=smoothstep(1.3,3.,z)*smoothstep(1.,.75,max(e.x,e.z));
        vec3 q=mix(u.xyz,w.xyz,aC.y), s=normalize(cross(w.xyz-u.xyz,q)+vec3(1e-6,0.,0.)); float wide=max(.0035,uPx*-q.z); a*=.0035/wide*.75+.25; q+=s*aC.x*wide*.5*2.; gl_Position=z<1.3?vec4(0.,0.,2.,1.):projectionMatrix*vec4(q,1.); }`,
    fragmentShader: 'uniform vec3 uC; uniform float uF; varying float a; varying float y; void main(){ if(uF>.5&&a*sin(y*3.1416)<.06) discard; gl_FragColor=vec4(uC,mix(a*.42*sin(y*3.1416),pow(max(0.,a*.42*sin(y*3.1416)),.68),uF));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; root.add(o);
  o.onBeforeRender = (R, s, cam) => { m.uniforms.uPx.value = (FINE.value ? 1.5 : 1) /* fine quality has one sample per point: a thinner line would have gaps */ / ((R.getRenderTarget() || R.domElement).height * cam.projectionMatrix.elements[5]); };
  up.push((t, car, cam, eyes) => { const dt = t - at; at = t; if (dt > 0) { v.subVectors(cam, eye).divideScalar(dt); if (v.length() > 90) v.set(0, 0, 0); vel.lerp(v, Math.min(1, dt * 12)); } eye.copy(cam);
    if (eyes) v.copy(eyes.look); else v.set(car.x - cam.x, 0, car.z - cam.z); if (v.length() < 2.2 && !eyes) v.set(-Math.sin(car.yaw), 0, -Math.cos(car.yaw)); mid.copy(cam).addScaledVector(v.normalize(), 9); });
}

// ---------- drops that hit the road ----------
// Where a drop strikes the wet road it throws up a small crown of water for a moment, now here, now there. The graphics chip finds the places by itself: on the road around the camera, as high as its surface is there (skin.js).
export function patter({ st, root, up, TIME, look, hq }) {
  const n = hq ? 1100 : 420, P = new Float32Array(n * 12), I = new Uint16Array(n * 6), g = new T.BufferGeometry(), at = { value: new T.Vector2(0, 1) }, _L = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, e: 0, th: 0 };
  for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) P.set([i, k & 1 ? 1 : -1, k >> 1], i * 12 + k * 3); I.set([0, 1, 2, 1, 3, 2].map(k => k + i * 4), i * 6); } g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(new T.BufferAttribute(I, 1));
  const main = NET.main.replaceAll('position.', 'pp.').replaceAll('uNet.x', 'uAt.x').replaceAll('uNet.y', 'uAt.y');
  const m = swift(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { tWay: SURFACE.tWay, tShape: SURFACE.tShape, uNet: SURFACE.uNet, uRing: SURFACE.uRing, uAt: at, uT: TIME, uC: { value: new T.Color(...look.rain) }, uF: FINE },
    vertexShader: `${NET.pars} uniform vec2 uAt; uniform float uT; varying vec3 v; varying float a,own;
      void main(){ float i=position.x, life=uT*(5.5+2.*fract(i*.37))+i*.6180339, n=floor(life), t=life-n; vec3 h=fract(sin(vec3(i*12.98+n*3.17,i*78.23+n*1.31,i*37.72+n*7.07))*43758.55); vec3 pp=vec3(h.x*2.-1.,-1.+27.*h.y*sqrt(h.y),0.); // closer together where the eye can make them out
        ${main} float s=.030+.045*h.z; vec3 c=(viewMatrix*vec4(nAt+vec3(0.,.004,0.),1.)).xyz; v=vec3(position.y,position.z,t); own=h.x*17.+h.y; a=smoothstep(.6,1.6,-c.z)*smoothstep(26.,12.,-c.z)*(.3+.7*h.z); c.xy+=vec2(position.y,position.z*1.25)*s; gl_Position=projectionMatrix*vec4(c,1.); }`,
    fragmentShader: `uniform vec3 uC; uniform float uF; varying vec3 v; varying float a,own;
      void main(){ float t=v.z, k=0.; for(int i=0;i<4;i++){ vec2 h=fract(own*vec2(7.31,13.73)*(float(i)+1.3)); float x=(h.x*2.-1.)*(.15+.8*t), y=3.5*t*(1.-t)*(.25+.72*h.y); vec2 d=v.xy-vec2(x,y); k+=exp(-dot(d,d)*(90.+220.*h.x)); } k=k*.9*smoothstep(0.,.16,t)+.5*exp(-pow((abs(v.x)-.2-.7*t)*8.,2.)-v.y*v.y*80.)*(1.-t); k=min(1.,k)*a*(1.-t*.6); if(k<.03) discard; gl_FragColor=vec4(uC*1.15,mix(k*.5,pow(k*.5,.68),uF));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; root.add(o);
  up.push((t, car, cam, eyes) => { const L = st.locate(cam.x, cam.z, -1, _L), ux = eyes ? eyes.look.x : car.x - cam.x, uz = eyes ? eyes.look.z : car.z - cam.z; at.value.set(L.s, ux * -Math.sin(L.th) + uz * -Math.cos(L.th) < 0 ? -1 : 1); o.visible = L.d < 30; });
}
