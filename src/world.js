// Everything you see around the car: sky, terrain, road, trees, crowd, arches, dust.
import * as T from 'three';
import { track } from './loading.js';
import { W, smooth as ss, rng } from './stage.js';
import { loadCrowd, buildCrowd } from './crowd.js';
import { loadPlants, buildPlants, plantMaterial, TREE } from './plants.js';
import { trackside, stakesAndTape } from './trackside.js';
import { picture, unpacked } from './pictures.js';
import { inTwo, starter, groundLater, RANK } from './detail.js';
import { landmarks, rockMaterial, rockShapes, scenery } from './scenery.js';
import { WET, rain } from './weather.js';
import { FINE, brief } from './film.js';
import { DOME } from './light.js';

export const LOOK = {
  dusk: { sun: 0xffc48e, sunI: 11, leaf: .58, dir: [-.70, .30, -.45], fog: 0xcfa888, fogD: .0034, amb: [0xb6c6dc, 0x7a6348, .85], env: .58, exp: .98, near: .55, dust: [.78, .62, .46], sky: .62, tint: [1.08, .99, .92],
    haze: [.96, .80, .61, .0019], cabin: 4, glow: [.80, .16], shaft: [.62, .46, .30] },
  night: { sun: 0xa8c0ea, sunI: 1.2, dir: [.45, .50, -.4], fog: 0x0f1a30, fogD: .0060, amb: [0x4a689c, 0x222a38, 1.0], env: .30, exp: 1.3, near: .35, dust: [.17, .17, .19], sky: .42, tint: [.85, .97, 1.15],
    haze: [.16, .23, .36, .0022], cabin: 1.9, glow: [.42, .42], shaft: [.30, .40, .60] },
  // leaf: part of the sun that plants get. They stand in each other's shade, which is not worked out for them
  // near: how dark the shadows of small things close by are (film.js)
  // cloud: colour of a closed cloud cover, and how closed; rise: how far up the sky the haze of the horizon reaches, and how thick;
  // far: nothing can be seen beyond, so nothing is drawn there; bank: how much the fog thins and thickens along the way
  fog: { sun: 0xffd9ae, sunI: 2.3, dir: [-.62, .26, -.55], fog: 0xb9bcc0, fogD: .024, amb: [0xc3cede, 0x77705f, 1.75], env: .85, exp: .98, near: .22, dust: [.62, .57, .50], sky: .62, tint: [1, 1, 1],
    haze: [1.10, .88, .62, .0100], cabin: 3.6, glow: [.80, .20], shaft: [.42, .35, .26], cloud: [.56, .58, .60, .92], sunny: .45, rise: [1.0, 1], hills: false, far: 145, bank: .28 },
  rain: { sun: 0xd6e0ea, sunI: 1.0, dir: [-.42, .80, -.42], fog: 0x818b93, fogD: .0062, amb: [0xb4c2d0, 0x5c574c, 1.75], env: .95, exp: .95, dust: [.56, .59, .62], sky: .62, tint: [1, 1, 1],
    haze: [.25, .29, .32, .0020], cabin: 3.2, glow: [.82, .16], shaft: [0, 0, 0], cloud: [.36, .40, .45, 1], sunny: 0, rise: [.30, .96], hills: .8, far: 460, rain: [.62, .68, .74], grip: .88 }
};
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };

// Scanned CC0 material (Poly Haven): ground, rocks, skies, and trees and plants baked from the full models into
// atlases that hold, for eight (or four) directions each, colour + cover, and normal + how open to the sky a spot is.
// 'dry' and 'wetmud' (tools/blender/ground.py) are not tiled over the ground: they follow the middle of the road, wheel tracks and all.
const LAYER = ['road', 'stones', 'moss', 'leaves', 'dry', 'floor', 'wetmud']; // floor: needles, moss, lichen and cones under the trees
// The broad patches of these pictures decide where water stands on the road (the ground shader below, and src/spray.js, which must know it too): small copies of the four channels that count, 256 x 256
export const PATCH = {};
function survey(d, N, srgb) { const M = 256, q = N / M, lin = srgb ? v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 : v => v / 255; for (const [k, l, c] of srgb ? [['moss', 2, 1], ['stones', 1, 0], ['leaves', 3, 0]] : [['road', 0, 2]]) { const o = PATCH[k] = new Float32Array(M * M); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { let s = 0; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) s += lin(d[((l * N + y * q + j) * N + x * q + i) * 4 + c]); o[y * M + x] = s / q / q; } } }
let A = null; const got = {}; export const pictures = () => A;
export async function loadAssets(hq) {
  if (A && A.hq === hq) return A;
  // Each picture goes to the graphics chip as soon as it is here, while the others are still on their way.
  const s = hq ? '' : '_s', N = hq ? 1024 : 512, [, scratchG] = cv(N, N), arr = async (suf, srgb) => { const d = new Uint8Array(N * N * 4 * LAYER.length); await Promise.all(LAYER.map(async (l, i) => unpacked(await picture(starter(l + suf)), false, b => { scratchG.drawImage(b, 0, 0, N, N); d.set(scratchG.getImageData(0, 0, N, N).data, i * N * N * 4); }))); const t = new T.DataArrayTexture(d, N, N, LAYER.length); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = srgb ? hq ? 6 : 2 : hq ? 2 : 1; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; survey(d, N, srgb); if (LAYER.some(l => starter(l + suf) !== l + suf)) groundLater(t, LAYER.map(l => l + suf), N); return t; };
  const tex = (i, srgb, more) => { const t = new T.Texture(i); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = hq ? 4 : 1; t.needsUpdate = true; return Object.assign(t, more); }, tx = async (u, srgb, more) => tex(await picture(u), srgb, more);
  const sq = (u, srgb, alpha, more) => inTwo(u, i => tex(i, srgb, more), !!alpha, RANK[u.startsWith('trees') ? 'trees' : 'rest']), sk = u => tx(u, false, { generateMipmaps: false, minFilter: T.LinearFilter, wrapS: T.RepeatWrapping }), tile = { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, flipY: false };
  const all = { alb: arr('.webp', true), nrm: arr('_n.webp'), tr: sq(`trees${s}.webp`, true, true), trn: sq(`trees_n${s}.webp`), tr2: sq(`trees2${s}.webp`, true, true), tr2n: sq(`trees2_n${s}.webp`), sh: sq(`shrubs${s}.webp`, true, true), shn: sq(`shrubs_n${s}.webp`), ca: sq(`cards${s}.webp`, true, true), can: sq(`cards_n${s}.webp`), rock: sq('rock.webp', true, false, tile), rockn: sq('rock_n.webp', false, false, tile), grain: sq('grain.webp', false, false, tile), bale: sq('bale.webp', true, true, tile), balen: sq('bale_n.webp', false, false, tile), house: sq('house.webp', true, false, tile), housen: sq('house_n.webp', false, false, tile), wood: sq('timber.webp', true, false, tile), woodn: sq('timber_n.webp', false, false, tile), clothn: sq('cloth_n.webp', false, false, { ...tile, channel: 1 }), signs_: sq('signs.webp', true, false, tile), signsn: sq('signs_n.webp', false, false, tile), dusk: sk('sky_dusk.webp'), night: sk('sky_night.webp'), hills: tx('hills.webp', true, { wrapS: T.MirroredRepeatWrapping }), puff: tx('dust.webp', true),
    ...Object.fromEntries(['rocks', 'homes', 'timber', 'cloth', 'signs'].map(k => [k, got[k] ||= track(k + '.json', fetch(k + '.json').then(r => r.json()))])) };
  const [, , ...v] = await Promise.all([loadCrowd(hq), loadPlants(hq), ...Object.values(all)]), old = A; A = { hq }; Object.keys(all).forEach((k, i) => A[k] = v[i]);
  for (const k in old) if (old[k].isTexture) { old[k].userData.gone = true; old[k].dispose(); } return A;
}

// Rear lights: x and z of the point between them, and the way the back of the car looks; how bright they are
export const TAIL = { value: new T.Vector4(1e6, 0, 0, 1) }, TAILS = { value: 0 };
const TIME = { value: 0 }, SUN = { value: new T.Vector3() }, SUNC = { value: new T.Color() }, LEAF = { value: 1 };
function groundMaterial(hq, wet, terrain = false) { const N = hq ? 1024 : 512, logN = Math.log2(N);
  const m = new T.MeshStandardMaterial({ roughness: .96, metalness: 0 }); m.defines[terrain ? 'MATTE' : 'DOME'] = ''; if (!hq) m.defines.PLAIN = '';
  m.onBeforeCompile = s => { s.uniforms.tA = { value: A.alb }; s.uniforms.tN = { value: A.nrm }; Object.assign(s.uniforms, { uTail: TAIL, uTailI: TAILS, tDome: DOME }); if (!terrain) Object.assign(s.uniforms, WET.uniforms(TIME));
    if (!terrain) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aG; attribute vec3 aR; varying vec3 vR; varying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR; vG=aG;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${terrain ? '' : 'varying vec3 vR; varying vec3 vG; float mud=0.;'} uniform mediump sampler2DArray tA,tN; vec2 vW; uniform vec4 uTail; uniform float uTailI; vec3 gN; float gH,gW,vDist;
      float mipAt(vec2 a,vec2 b,float n){ float x=dot(a,a),y=dot(b,b); return .5*log2(max(1e-12,max(min(x,y),max(x,y)/(n*n))))+${logN.toFixed(1)}; }
      ${terrain ? '' : WET.pars(hq)}`)
     .replace('#include <map_fragment>', terrain ? `
      vW=cameraPosition.xz+vFogW.xz; vec2 P=vW, dx=dFdx(P)*uJit.w, dy=dFdy(P)*uJit.w; vDist=length(vViewPosition);
      float px=.5*log2(max(1e-10,min(dot(dx,dx),dot(dy,dy))))+${(logN + 1).toFixed(1)}; vec3 b1=textureLod(tA,vec3(P*.013,2.),px-6.27).rgb, b2=textureLod(tA,vec3(P*.0041+.3,1.),px-7.93).rgb; float lo=b1.g*1.9+b2.r*.8;
      float n3=textureLod(tA,vec3(P*.047+.17,3.),px-4.41).r, n4=textureLod(tN,vec3(P*.021+.6,0.),px-5.57).b;
      float tuft=smoothstep(4.,14.,vDist); if(tuft>0.) tuft*=clamp((textureLod(tN,vec3(mat2(.8,.6,-.6,.8)*P*.17+.4,2.),max(0.,px-2.56)).b-.53)*2.+(textureLod(tN,vec3(P*.049+.7,5.),max(0.,px-4.35)).b-.5)*1.3,-.55,.6);
      vec3 n=vec3(0.); vec4 sum=vec4(0.,0.,0.,1e-5); mat2 r1=mat2(.8,.6,-.6,.8);
      float lv=smoothstep(.66,1.02,lo), ms=1.-lv, fl=ms*smoothstep(.30,.52,n4+.30); ms-=fl;
      float far=1.+7.*smoothstep(14.,55.,vDist), tone=(.66+.36*lo)*(1.+tuft), brown=smoothstep(.80,1.12,lo+(n3-.3)*.8), fs=0.;
      for(int i=0;i<3;i++){ float w=i==0?ms:i==1?lv:fl; w*=smoothstep(.05,.15,w); if(w>.02){
        mat2 m=(i==0?mat2(1.):r1)*(i==0?.56:i==1?.50:.47); vec3 q=vec3(m*P,i==0?2.:i==1?3.:5.); if(i==0) m*=far; vec2 ex=m*dx, ey=m*dy;
        vec3 k=${hq ? 'textureGrad(tN,q,ex,ey)' : 'textureLod(tN,q,mipAt(ex,ey,1.))'}.rgb; float h=w*(.12+k.b*k.b*1.6); h*=h; n+=vec3(k.rg*2.-1.,k.b)*h; if(h>.03*sum.a) sum+=vec4(textureGrad(tA,q,ex,ey).rgb,1.)*h; if(i==2) fs=h; } }
      fs/=sum.a; vec3 c=sum.rgb/sum.a; n/=sum.a; gH=n.z; gN=vec3(n.xy*1.5,0.); c*=tone*mix(.40,1.18,smoothstep(.02,.66,gH));${wet ? ' c*=.70;' : ''}
      float wild=1.-fs; c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.-.2*wild)*mix(vec3(.90,.84,.78),mix(vec3(.55,.54,.29),vec3(.68,.50,.30),brown),wild)*(1.-.05*fs); diffuseColor.rgb=c;` : `
      // The road is flat in the model, and so for the wheels. Its shape is drawn: two worn hollows, a low bank of loose stones beside each, and a surface
      // that falls away to both sides. sl: slope across the road, gx: place across and along it. In a hollow the eye meets the ground a little further on.
      vW=cameraPosition.xz+vFogW.xz; vec2 P=vW, dx=dFdx(P)*uJit.w, dy=dFdy(P)*uJit.w, gx=vec2(vG.y,vR.x); float ao=abs(gx.x), g=vG.x, cs=dot(vR.yz,vR.yz), sl=0., bank=0., deep=0.; vDist=length(vViewPosition);
      if(cs>.5&&ao<6.){ deep=.55+.45*sin(vR.x*.11+1.3*sin(vR.x*.037))*sin(vR.x*.053+sign(gx.x)); vec3 e=vViewPosition*mat3(viewMatrix); vec2 o=e.xz/max(e.y,.5*length(e.xz));
        vec2 q=vec2((ao-.86)/.34,(ao-1.50)/.24); o*=.09*deep*exp(-q.x*q.x)-.03*exp(-q.y*q.y); P-=o; gx-=vec2(o.x*vR.y-o.y*vR.z,o.x*vR.z+o.y*vR.y); ao=abs(gx.x);
        q=vec2((ao-.86)/.34,(ao-1.50)/.24); bank=exp(-q.y*q.y); sl=.13*deep*exp(-q.x*q.x)*5.88*q.x-.055*bank*8.33*q.y-.018*min(ao,3.2)*smoothstep(.2,1.4,ao); }
      float px=.5*log2(max(1e-10,min(dot(dx,dx),dot(dy,dy))))+${(logN + 1).toFixed(1)}; vec3 b1=textureLod(tA,vec3(P*.013,2.),px-6.27).rgb, b2=textureLod(tA,vec3(P*.0041+.3,1.),px-7.93).rgb; float lo=b1.g*1.9+b2.r*.8;       // broad patches
      float rut=exp(-pow((ao-.86)/.36,2.)), mid=exp(-pow(gx.x/.40,2.)), rim=smoothstep(1.7,3.5,ao)*step(ao,30.);
      float n3=textureLod(tA,vec3(P*.047+.17,3.),px-4.41).r, n4=textureLod(tN,vec3(P*.021+.6,0.),px-5.57).b;                                       // finer patches
      float road=1.-smoothstep(.16,.66,g+((lo-1.05)*.40+(n3-.3)*1.5+(n4-.5)*.5)*smoothstep(0.,.12,g)*(1.-smoothstep(.75,1.,g))); // moss and grass grow into the edge of the gravel in tongues, not along a line
      // From some metres away the pictures of the ground blur into one tone. Tufts and hollows half a metre to two metres wide take over there.
      float tuft=(1.-road)*smoothstep(4.,14.,vDist); if(tuft>0.) tuft*=clamp((textureLod(tN,vec3(mat2(.8,.6,-.6,.8)*P*.17+.4,2.),max(0.,px-2.56)).b-.53)*2.+(textureLod(tN,vec3(P*.049+.7,5.),max(0.,px-4.35)).b-.5)*1.3,-.55,.6);
      vec3 n=vec3(0.); vec4 sum=vec4(0.,0.,0.,1e-5); mat2 r1=mat2(.8,.6,-.6,.8);
      mud=road*smoothstep(.30,.62,vG.z+((lo-1.05)*.5+(n3-.3)*1.1+(n4-.5)*.35)*smoothstep(0.,.25,vG.z)*smoothstep(1.,.75,vG.z)); // the edge of the mud runs in tongues too
      float rt=road*step(.5,cs)*mix((1.-smoothstep(1.75,2.08,ao))*.85,.97,mud); vec2 u=vec2(.494+gx.x/4.16,gx.y/4.16); if(rt>.004){ mat2 along=mat2(vR.y,vR.z,-vR.z,vR.y)/4.16; vec2 ux=along*dx, uy=along*dy; for(int i=0;i<2;i++){ float w=rt*(i==0?1.-mud:mud), l=i==0?4.:6.; if(w<.02) continue; vec3 q=textureGrad(tN,vec3(u,l),ux,uy).rgb; float h=w*(.12+q.b*q.b*1.6); h*=h; vec2 m=q.rg*2.-1.; m=vec2(vR.y*m.x-vR.z*m.y,-vR.z*m.x-vR.y*m.y); n+=vec3(m,q.b)*h; sum+=vec4(textureGrad(tA,vec3(u,l),ux,uy).rgb,1.)*h; } }
      float st=road*clamp(.12+mid*.42+rim*(.08+1.5*smoothstep(.30,.46,n3))-rut*.42+(lo-1.)*.55,0.,1.), gv=road*(1.-st*.85), rest=1.-road, lv=rest*smoothstep(.66,1.02,lo+.16*(1.-smoothstep(4.,9.,ao))), ms=rest-lv, fl=ms*smoothstep(3.7,7.5,ao+(n3-.3)*4.)*smoothstep(.30,.52,n4+.30*smoothstep(6.,14.,ao)); ms-=fl;
      float mixA=${hq ? 'smoothstep(.36,.64,n4)' : '1.'}; gv*=1.-rt; st*=1.-rt*mix(.8,1.,mud);
      float fall=(1.-.7*mud)*road*smoothstep(1.2,3.6,ao)*step(ao,30.)*smoothstep(.20,.44,n3)*.55;                    // leaves blown on to the verge of the road
      float far=1.+7.*smoothstep(14.,55.,vDist);
      // All that does not hang on the layers comes first, and is boiled down to a few numbers: what waits while the layers are read takes room, and with too much of it small chips
      // work on half as many spots at once.
      float worn=rut*road, tone=(1.-.28*worn*(1.-mud))*(.66+.36*lo)*(1.-.16*road*smoothstep(.9,1.15,lo))*(1.-.42*worn*deep)*(1.+.18*road*bank)*(1.+tuft)${wet ? '*(1.-.3*(1.-mud)*road*smoothstep(.93,1.10,lo)*(.30+.70*rut))' : ''}, damp=${wet ? '.36+.24*rut+(lo-1.)*1.5+(n4-.5)*1.7-.22*rim' : 'mix(road*smoothstep(1.,1.15,lo)*.35*rut,.31+.24*rut+(lo-1.)*1.4+(n4-.5)*1.7-.16*rim,mud)'}, brown=smoothstep(.80,1.12,lo+(n3-.3)*.8), lean=road*sl*sign(gx.x); // hollows, wheel tracks, patches
      // The layers: gravel, loose stones, moss, leaves, forest floor. Each one's height decides how much of it shows, then its colour and its slopes are added up. One piece of program goes round for all of them.
      float fs=0.; ${hq ? `vec4 W=vec4(gv*mixA,st,ms,max(lv,fall));
      for(int i=0;i<6;i++){ float w=i<4?W[i]:i<5?fl:gv*(1.-mixA); w*=smoothstep(.05,.15,w); if(w>.02){
        mat2 m=(i==0||i==2?mat2(1.):r1)*(i<4?vec4(.62,.36,.56,.50)[i]:.47); vec3 q=vec3(m*P,i<4?float(i):i<5?5.:0.); if(i==2) m*=far; vec2 ex=m*dx, ey=m*dy;
        vec3 k=textureGrad(tN,q,ex,ey).rgb; float h=w*(.12+k.b*k.b*1.6); h*=h; n+=vec3(k.rg*2.-1.,k.b)*h; if(h>.03*sum.a) sum+=vec4(textureGrad(tA,q,ex,ey).rgb,1.)*h; if(i==4) fs=h; } }` : `// What lies on the road and what lies beside it hardly ever share a spot, so they take turns: the stronger of gravel and moss, of loose stones and leaves.
      lv=max(lv,fall);
      for(int i=0;i<3;i++){ float w=i==0?max(gv,ms):i==1?max(st,lv):fl; w*=smoothstep(.05,.15,w); if(w>.02){
        bool on=i==0?gv>=ms:st>=lv; vec2 by=i==0?on?vec2(.62,0.):vec2(.56,2.):i==1?on?vec2(.36,1.):vec2(.50,3.):vec2(.47,5.); mat2 m=(i==0?mat2(1.):r1)*by.x; vec3 q=vec3(m*P,by.y); if(i==0&&!on) m*=far; vec2 ex=m*dx, ey=m*dy;
        vec3 k=textureLod(tN,q,mipAt(ex,ey,1.)).rgb; float h=w*(.12+k.b*k.b*1.6); h*=h; n+=vec3(k.rg*2.-1.,k.b)*h; if(h>.03*sum.a) sum+=vec4(textureGrad(tA,q,ex,ey).rgb,1.)*h; if(i==2) fs=h; } }`}
      fs/=sum.a; vec3 c=sum.rgb/sum.a; n/=sum.a; gH=n.z; gN=vec3(n.xy*(1.5-.7*mix(worn,.75,mud))-lean*vec2(vR.y,-vR.z),0.); c*=tone*mix(.40,1.18,smoothstep(.02,.66,gH));
      ${terrain ? wet ? WET.pools : 'gW=0.;' : WET.earth(wet)}
      float wild=rest*(1.-fs); c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.-.2*wild)*mix(vec3(.90,.84,.78),mix(vec3(.55,.54,.29),vec3(.68,.50,.30),brown),wild)*(1.-.05*fs); diffuseColor.rgb=c;`)
     .replace('#include <normal_fragment_maps>', `vec3 gT=(viewMatrix*vec4(1.,0.,0.,0.)).xyz, gB=(viewMatrix*vec4(0.,0.,1.,0.)).xyz; float nz=sqrt(max(.08,1.-dot(gN.xy,gN.xy))); normal=normalize(gT*gN.x+gB*gN.y+normal*nz);${wet && !terrain ? WET.ripples(hq) : ''}`)
     .replace('#include <roughnessmap_fragment>', terrain ? `float roughnessFactor=${wet ? '.86' : '.98'};` : WET.rough(wet)); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', (!terrain ? WET.reflect(wet) : '#include <lights_fragment_maps>') + `
      #if NUM_SPOT_LIGHTS > 0
      { // Loose stones have sides that face the car, which a flat road does not: they throw the low light of the lamps back where the plain rule leaves the road black.
        vec3 lv=spotLights[0].position-geometryPosition; float l2=dot(lv,lv); reflectedLight.directDiffuse+=l2/(l2+320.)*spot0.color*BRDF_Lambert(material.diffuseColor)*(.055+.05*gH)*${terrain ? '1.' : '(1.+1.*mud)'}*smoothstep(-.14,.04,dot(normal,spot0.direction)); }
      #endif
      ` + 'if(uTailI>0.){ vec2 q=vW-uTail.xy, e=vec2(dot(q,uTail.zw),dot(q,vec2(uTail.w,-uTail.z))); if(e.x>-.4&&dot(e,e)<64.){ vec2 k=e.xx*e.xx+vec2(e.y-.62,e.y+.62)*vec2(e.y-.62,e.y+.62)+.62; vec2 l=1./(k*sqrt(k)); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.045,.02)*(l.x+l.y)*uTailI*smoothstep(-.4,.8,e.x)*(1.-dot(e,e)/64.); } }'); };
  m.customProgramCacheKey = () => 'ground' + hq + wet + terrain; // the text of the function above is the same for all of them
  return m;
}

// The stars of the picture are as wide as several points on the screen. They are taken out of it (the darkest of five spots
// around) and drawn anew as fine points of light, a few bright and many faint.
const NIGHT = `vec3 dark(vec2 u){ vec2 p=2.5/vec2(textureSize(t,0)); return min(texture2D(t,u).rgb,min(min(texture2D(t,u+vec2(p.x,p.y)).rgb,texture2D(t,u+vec2(-p.x,p.y)).rgb),min(texture2D(t,u+vec2(p.x,-p.y)).rgb,texture2D(t,u-p).rgb))); }
      vec3 stars(vec3 k){ float w=max(length(dFdx(k)),length(dFdy(k)))*58.; if(k.y<.04) return vec3(0.); vec3 a=abs(k); vec2 q=a.y>a.x&&a.y>a.z?k.xz/a.y:a.x>a.z?k.zy/a.x+7.:k.xy/a.z+13.; q*=58.;  vec2 i=floor(q); vec4 h=fract(sin(vec4(dot(i,vec2(12.98,78.23)),dot(i,vec2(39.35,11.13)),dot(i,vec2(73.16,52.24)),dot(i,vec2(26.65,91.17))))*43758.55);
        vec2 o=q-i-.2-.6*h.xy; float r=max(w*.62,.012), m=pow(h.z,14.)*1.6+.10*step(.62,h.z); return mix(vec3(1.,.86,.70),vec3(.80,.90,1.15),h.w)*m*exp(-dot(o,o)/(r*r))*smoothstep(.04,.30,k.y); }
      `;
export function sky(look, scene) {
  const night = look === LOOK.night, g = new T.SphereGeometry(1400, 48, 32), d = new T.Vector3(...look.dir).normalize(), m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: night ? A.night : A.dusk }, s: { value: d }, su: { value: .5 }, e: { value: look.sky }, h: { value: new T.Color(look.fog) }, sc: { value: new T.Color(look.sun) }, gl: { value: look.sunny ?? (night ? .12 : 1) }, tint: { value: new T.Color(...look.tint) }, cl: { value: new T.Vector4(...(look.cloud || [0, 0, 0, 0])) }, ri: { value: new T.Vector2(...(look.rise || [.13, .86])) }, hz: { value: new T.Vector4(...look.haze).setW(look.cloud ? .75 : 0) } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D t;uniform vec3 s,h,sc,tint;uniform float su,e,gl;uniform vec4 cl,hz;uniform vec2 ri;varying vec3 d;
      ${night ? NIGHT : ''}void main(){vec3 k=normalize(d);float az=atan(k.x,-k.z)-atan(s.x,-s.z),v=.5-asin(clamp(k.y,-1.,1.))/3.14159265;
      vec2 tu=vec2(su+az/6.2831853,1.-min(v,.518)/.529);vec3 c=${night ? 'dark(tu)' : 'texture2D(t,tu).rgb'};c=pow(c,vec3(1.6));c=c/(1.-c*.86)*e*tint;${night ? 'c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.62)+stars(k);' : ''}float m=max(dot(k,s),0.),q=dot(c,vec3(.3,.6,.1));c=mix(c,cl.rgb*(.62+.8*q/(q+.45)),cl.w);c+=sc*(pow(m,2600.)*14.+pow(m,90.)*.30+pow(m,9.)*.06)*gl;
      c=mix(c,mix(h,hz.rgb,pow(m,4.)*hz.w),smoothstep(ri.x,-.015,k.y)*ri.y);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  SUN.value.copy(d); LEAF.value = look.leaf ?? 1; SUNC.value.set(look.sun).multiplyScalar(look.sunI * LEAF.value); const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; scene.add(o); return o;
}

// Loose stones around the camera: a few dozen of each shape are drawn at a time, those farther off with fewer corners, and none that would be smaller than a point on the screen.
function pebbles(root, geo, mat, list) {
  const NEAR = 14, FAR = 78, C = 26, cell = new Map(), key = (a, b) => a * 100003 + b, set = geo.map((g, i) => { const m = new T.InstancedMesh(g, mat, i ? 260 : 110); m.setColorAt(0, new T.Color()); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; root.add(m); return m; });
  for (const p of list) { const k = key(Math.floor(p.x / C), Math.floor(p.z / C)); (cell.get(k) || cell.set(k, []).get(k)).push(p); }
  let lx = 1e9, lz = 0, la = 0; const n = [0, 0]; return (t, car, cam, eye) => { const lean = eye ? eye.lean : 0;
    let ux = eye ? eye.look.x : car.x - cam.x, uz = eye ? eye.look.z : car.z - cam.z, l = Math.hypot(ux, uz); if (l < 2.2 && !eye) { ux = -Math.sin(car.yaw); uz = -Math.cos(car.yaw); l = 1; } ux /= l; uz /= l; const an = Math.atan2(ux, uz); if (Math.hypot(cam.x - lx, cam.z - lz) < .7 && Math.abs(an - la) < .08) return; lx = cam.x; lz = cam.z; la = an;
    n[0] = n[1] = 0; const a = Math.floor(cam.x / C), b = Math.floor(cam.z / C); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const cl = cell.get(key(a + i, b + j)); if (!cl) continue; for (let u = 0; u < cl.length; u++) { const p = cl[u];
      const dx = p.x - cam.x, dz = p.z - cam.z; if (dx * ux + dz * uz < -4 - lean) continue; const d = Math.hypot(dx, dz, 1), s = Math.min(1, (p.R / d - .0004) / .0002, (FAR - d) / 14); if (s <= 0) continue;
      const w = d < NEAR ? 0 : 1, m = set[w], q = n[w]; if (q >= m.instanceMatrix.count) continue; n[w]++; const A = m.instanceMatrix.array, o = q * 16, pm = p.m; for (let e = 0; e < 12; e++) A[o + e] = pm[e] * s; A[o + 12] = pm[12]; A[o + 13] = pm[13]; A[o + 14] = pm[14]; A[o + 15] = pm[15]; const c = m.instanceColor.array, q3 = q * 3; c[q3] = p.b; c[q3 + 1] = p.b * .97; c[q3 + 2] = p.b * .93; } }
    for (let w = 0; w < 2; w++) { const m = set[w], c = n[w]; m.count = c; m.visible = c > 0; if (c > 0) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, c * 3); m.instanceColor.needsUpdate = true; } } };
}

export function buildWorld(st, look, scene, hq) {
  const root = new T.Group(), r = rng(st.def.seed * 7 + 1), up = []; scene.add(root);
  WET.dark.value = look.sunI < 2 && !look.rain ? 1.9 : .84; const gm = groundMaterial(hq, !!look.rain), tm = groundMaterial(hq, !!look.rain, true), lods = [], M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), Sc = new T.Vector3(), Y = new T.Vector3(0, 1, 0), col = new T.Color();
  { // terrain
    const { x0, z0, nx, nz, D, H, dist } = st.grid, P = new Float32Array(nx * nz * 3), U = new Float32Array(nx * nz * 2), I = new Uint32Array((nx - 1) * (nz - 1) * 6); let q = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, d = dist[k], x = x0 + i * D, z = z0 + j * D; P[k * 3] = x; P[k * 3 + 1] = H[k] - (d < W + 2 ? 1.3 : d < st.EDGE ? .42 : 0); P[k * 3 + 2] = z; U[k * 2] = x * .27; U[k * 2 + 1] = z * .27; if (i < nx - 1 && j < nz - 1) { I[q++] = k; I[q++] = k + nx; I[q++] = k + 1; I[q++] = k + 1; I[q++] = k + nx; I[q++] = k + nx + 1; } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1)); g.computeVertexNormals();
    const B = 40, v = new T.Vector3(); for (let b = 0; b < nz - 1; b += B) for (let a = 0; a < nx - 1; a += B) { // square pieces, so that those out of view are skipped
      const e = Math.min(nx - 1, a + B), f = Math.min(nz - 1, b + B), t = new T.BufferGeometry(), J = new Uint32Array((e - a) * (f - b) * 6), box = new T.Box3(); let n = 0; for (let j = b; j < f; j++) { const o = (j * (nx - 1) + a) * 6; J.set(I.subarray(o, o + (e - a) * 6), n); n += (e - a) * 6; } for (let j = b; j <= f; j++) for (let i = a; i <= e; i++) box.expandByPoint(v.fromArray(P, (j * nx + i) * 3));
      const wide = e - a + 1, at = new Uint32Array(wide * (f - b + 1)); for (let j = b; j <= f; j++) for (let i = a; i <= e; i++) at[(j - b) * wide + i - a] = j * nx + i; for (const k in g.attributes) { const o = g.attributes[k], n = o.itemSize, w = new Float32Array(at.length * n); at.forEach((v, i) => { for (let q = 0; q < n; q++) w[i * n + q] = o.array[v * n + q]; }); t.setAttribute(k, new T.BufferAttribute(w, n)); } /* each with its own points only: some chips work through all between the first and the last */ t.setIndex(new T.BufferAttribute(Uint16Array.from(J, v => { const j = Math.floor(v / nx); return (j - b) * wide + v - j * nx - a; }), 1)); t.boundingSphere = box.getBoundingSphere(new T.Sphere()); const m = new T.Mesh(t, tm); lods.push([m, Infinity]); m.receiveShadow = true; m.renderOrder = 2; root.add(m); } // the ground is dear to draw, so it goes last, where nothing hides it
  }
  { // road ribbon with verges, cut in lengths so that hidden ones are skipped
    const E = st.EDGE, C = [-E - 2.6, -E, -W - 3.4, -W - 1.7, -W - .5, -W + .4, -1.9, -.86, 0, .86, 1.9, W - .4, W + .5, W + 1.7, W + 3.4, E, E + 2.6], n = C.length, L = 60;
    const PAST = 6, at = i => { const e = Math.max(0, Math.min(st.N - 1, i)), b = (i - e) * 2; return [st.X[e] - Math.sin(st.T[e]) * b, st.Z[e] - Math.cos(st.T[e]) * b, st.T[e], e]; }; // PAST: rows beyond each end, forest floor over the place where the coarse ground lies lower
    for (let s0 = -PAST; s0 < st.N - 1 + PAST; s0 += L) { const s1 = Math.min(st.N - 1 + PAST, s0 + L), P = [], U = [], A = [], I = [], RR = [];
      for (let i = s0; i <= s1; i++) { const [cx, cz, ct, c] = at(i), wd = st.wide(i * 2); for (let k = 0; k < n; k++) { const o = C[k], x = cx + Math.cos(ct) * o, z = cz - Math.sin(ct) * o, ao = Math.abs(o), e = k == 0 || k == n - 1 || i === -PAST || i === st.N - 1 + PAST; const y = i === c && ao <= W + .5 ? st.surface(x, z, { i, a: Math.min(i, st.N - 2), t: i > st.N - 2 ? 1 : 0, off: o, d: ao }) : st.ground(x, z, c) - (e ? 1.1 : 0);
        RR.push(i * 2 % 4096, Math.cos(ct), Math.sin(ct)); P.push(x, y, z); U.push(x * .27, z * .27); A.push(wd === W ? ao < W - .2 ? 0 : ss(W - .5, W + 1.3, ao) : wd ? ss(wd - 1.1, wd + 1.3, ao) : 1, o, st.wet[c]); if (i < s1 && k < n - 1) { const b = (i - s0) * n + k; I.push(b, b + 1, b + n, b + 1, b + n + 1, b + n); } } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('aG', new T.Float32BufferAttribute(A, 3)); g.setAttribute('aR', new T.Float32BufferAttribute(RR, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new T.Mesh(g, gm); lods.push([m, Infinity]); m.receiveShadow = true; m.renderOrder = 1; root.add(m); }
  }
  // ---- forest ----
  const hit = new Map(), hk = (a, b) => a * 73856093 ^ b * 19349663, addHit = (x, z, R) => { const k = hk(Math.floor(x / 8), Math.floor(z / 8)); (hit.get(k) || hit.set(k, []).get(k)).push([x, z, R]); };
  const crowd = []; let cn = 0; for (const n of st.notes) if (!n.jump && n.lvl <= 3 && cn < 7 && n.s > st.start + 90 && n.s < st.finish - 40) { crowd.push({ i: Math.round((n.s + n.len * .55) / 2), side: n.dir }); cn++; } crowd.push({ i: Math.round((st.finish + 12) / 2), side: 1 }, { i: Math.round((st.start + 10) / 2), side: -1 }, { i: Math.round((st.start + 14) / 2), side: 1 });
  const cz = crowd.map(c => { const o = c.side * (W + 7.5); return [st.X[c.i] + Math.cos(st.T[c.i]) * o, st.Z[c.i] - Math.sin(st.T[c.i]) * o]; });
  const env = { A, TIME, SUN, SUNC, LEAF }, sites = landmarks(st, cz), veg = buildPlants({ env, st, root, lods, hq, r, addHit, cz, hk, glades: sites.flatMap(s => s.clear) }); let boulders;
  { // rocks: mossy boulders off the road, loose stones along its edges
    const geo = rockShapes(A, hq), mt = rockMaterial(A, new T.Color(1.5, 1.42, 1.32)), mp = new T.MeshStandardMaterial({ map: A.rock, roughness: .95, color: new T.Color(1.55, 1.4, 1.2) }), chip = (k, fine) => { const g = new T.IcosahedronGeometry(1, fine), p = g.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const q = 1 + .75 * st.fbm(V.x * 1.1 + k * 7, V.y * 1.1 + V.z * 1.7 + k, 2); p.setXYZ(i, V.x * q * 1.15, V.y * q * .72, V.z * q); } g.computeVertexNormals(); return g; }; boulders = geo.slice(); const sets = Array.from({ length: 10 }, () => []);
    for (let i = 0; i < 300; i++) { const s = Math.floor(r() * (st.N - 1)), o = (r() < .5 ? -1 : 1) * (W + 1.9 + r() * 15), x = st.X[s] + Math.cos(st.T[s]) * o, z = st.Z[s] - Math.sin(st.T[s]) * o, R = .10 + r() ** 4 * .75, L = st.locate(x, z, s); if (L.d < W + 1.3 + R * 1.5) continue; sets[Math.floor(r() * 6)].push([x, st.ground(x, z, s) - R * .22, z, R]); if (R > .30) addHit(x, z, R * 1.05); }
    for (let i = 0; i < (hq ? 5200 : 1900); i++) { const s = Math.floor(r() * (st.N - 1)), e = r() < .72, o = e ? (r() < .5 ? -1 : 1) * (W - .35 + (r() + r() - 1) * 1.1) : (r() - .5) * 2 * W, j = r() * 2, x = st.X[s] + Math.cos(st.T[s]) * o - Math.sin(st.T[s]) * j, z = st.Z[s] - Math.sin(st.T[s]) * o - Math.cos(st.T[s]) * j, R = (.010 + r() ** 5 * .055) * (e ? 1.25 : .8); sets[6 + Math.floor(r() * 4)].push([x, st.ground(x, z, s), z, R]); }
    sets.forEach((l, k) => { const big = k < 6, cc = new Map(); for (const p of l) { const q = Math.floor(p[0] / (big ? 100 : 60)) + ',' + Math.floor(p[2] / (big ? 100 : 60)); (cc.get(q) || cc.set(q, []).get(q)).push(p); } const loose = []; for (const c of cc.values()) { if (!big) { for (const [x, y, z, R] of c) { M.compose(V.set(x, y, z), Q.setFromEuler(new T.Euler((r() - .5) * .5, r() * 6.28, (r() - .5) * .5)), Sc.set(R, R * (.8 + r() * .5), R)); loose.push({ x, z, R, m: M.toArray(), b: .7 + r() * .5 }); } continue; } const m = new T.InstancedMesh(geo[k], mt, c.length); c.forEach(([x, y, z, R], i) => { M.compose(V.set(x, y, z), Q.setFromEuler(new T.Euler((r() - .5) * .5, r() * 6.28, (r() - .5) * .5)), Sc.set(R, R * (.8 + r() * .5), R)); m.setMatrixAt(i, M); const b = .7 + r() * .5; m.setColorAt(i, col.setRGB(b, b * .97, b * .93)); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); lods.push([m, 300]); } if (!big) up.push(pebbles(root, [chip(k - 5, 1), chip(k - 5, 0)], mp, loose)); });
  }
  { // crowd behind tape
    const people = [], posts = [], tape = []; for (const c of crowd) { const o0 = c.side * (W + 5.4); let prev = null; for (let k = -7; k <= 7; k++) { const i = Math.max(0, Math.min(st.N - 1, c.i + k)), p = [st.X[i] + Math.cos(st.T[i]) * o0, st.Z[i] - Math.sin(st.T[i]) * o0], y = st.ground(p[0], p[1], i); if (k % 2 == 0) { posts.push([p[0], y, p[1]]); if (prev) tape.push([prev, [p[0], y + .95, p[1]]]); prev = [p[0], y + .95, p[1]]; } }
      const mine = []; let left = 12, tries = 0; while (left > 0 && tries++ < 60) { const n = Math.min(left, 1 + Math.floor(r() * 3.6)), s = c.i + (r() - .5) * 13, i = Math.max(0, Math.min(st.N - 2, Math.floor(s))), o = W + 6.0 + r() ** 1.5 * 3; // little groups of friends
        for (let e = 0; e < n; e++) { const oo = c.side * (o + (r() - .5) * .5), al = (s - i) * 2 + (e - (n - 1) / 2) * (.62 + r() * .18), x = st.X[i] + Math.cos(st.T[i]) * oo + Math.sin(st.T[i]) * al, z = st.Z[i] - Math.sin(st.T[i]) * oo + Math.cos(st.T[i]) * al; if (mine.some(p => (p[0] - x) ** 2 + (p[2] - z) ** 2 < .30)) continue; mine.push([x, st.ground(x, z, i), z, Math.atan2(st.X[i] - x, st.Z[i] - z) + (r() - .5) * .5 - (e - (n - 1) / 2) * c.side * .22, .95 + r() * .09, r()]); left--; } } people.push(mine); }
    up.push(buildCrowd({ root, groups: people, hq }));
    stakesAndTape(A, root, posts, tape, up, r);
  }
  // ---- arches, corner boards, timber ----
  const near = (x, z, f) => { const a = Math.floor(x / 8), b = Math.floor(z / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = hit.get(hk(a + i, b + j)); if (l) for (const h of l) f(h[0], h[1], h[2]); } };
  trackside({ env, root, lods, st, addHit, near, up, r, free: (x, z) => !cz.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 500) });
  scenery({ env, st, look, root, lods, hq, addHit, near, up, sites, crowd: crowd.map((c, i) => ({ ...c, x: cz[i][0], z: cz[i][1] })), rocks: boulders });
  if (look.rain) rain({ root, up, TIME, look, hq });
  if (look.bank) up.push((t, c, cam) => scene.fog.density = look.fogD * (1 + look.bank * Math.sin(cam.x * .019 + t * .04) * Math.sin(cam.z * .016 + 1)));
  const cut = look.far || Infinity;
  // Groups of the same tree or stone share their points on the chip, but each is told once where its own places are. Sharing the whole geometry too, they would tell the chip anew for every group in every picture.
  const seen = new Set(); root.traverse(o => { const g = o.geometry; if (!o.isInstancedMesh || !seen.has(g)) { seen.add(g); return; } const c = o.geometry = new g.constructor(); c.setIndex(g.index); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.groups = g.groups; c.drawRange = g.drawRange; c.boundingBox = g.boundingBox; c.boundingSphere = g.boundingSphere; if (g.isInstancedBufferGeometry) c.instanceCount = g.instanceCount; c.userData = g.userData; });
  root.traverse(o => { const m = o.material; if (m?.isMeshStandardMaterial && m.roughness >= .8 && !m.roughnessMap && !m.metalness && !('DOME' in m.defines)) m.defines.MATTE = ''; }); // see light.js
  root.updateMatrixWorld(true); root.updateMatrixWorld = () => { }; // nothing in here changes its place, so the hundreds of matrices are worked out once
  const lodList = lods.map(([m, d]) => { const s = m.boundingSphere || m.geometry.boundingSphere, md = Math.min(d, cut); return [m, s, md, md === Infinity ? Infinity : (md + s.radius) ** 2]; });
  return { root, near,
    update(t, c, cam, eye) { TIME.value = t; // eye: a camera that looks where it likes (watch.js), else it looks at the car
      const cx = cam.x, cy = cam.y, cz = cam.z; for (let i = 0; i < lodList.length; i++) { const e = lodList[i], m = e[0], sc = e[1].center, dx = sc.x - cx, dy = sc.y - cy, dz = sc.z - cz, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= e[3]) { m.visible = false; continue; } m.near = Math.sqrt(d2) - e[1].radius; m.visible = m.near < e[2]; } for (let i = 0; i < up.length; i++) up[i](t, c, cam, eye); veg(c, cam, eye); },
    dispose() { scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); gm.dispose(); tm.dispose(); } };
}

// ---- dust and stones ----
export const stripMaterials = () => plantMaterial({ TIME, SUN, SUNC, LEAF }, A.tr, A.trn, 16, 4, 8, 2, false, false);
export class Dust {
  constructor(scene, n = 420) { this.n = n; this.k = 0; this.dirty = false; this.P = new Float32Array(n * 3).fill(-999); this.V = new Float32Array(n * 3); this.A = new Float32Array(n * 3); this.L = new Float32Array(n * 3); // A: size, alpha, kind (0 dust, 1 stone, 2 drop of water, 2.5 drop of mud)
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.P, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aA', new T.BufferAttribute(this.A, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aV', new T.BufferAttribute(this.V, 3).setUsage(T.DynamicDrawUsage)); this.go = new T.Vector3(); // go: how the camera moves
    this.m = brief(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: A.puff }, c: { value: new T.Color() }, h: { value: 600 }, go: { value: this.go }, uF: FINE, uW: { value: .66 } }, vertexShader: 'attribute vec3 aA,aV;uniform vec3 go;varying vec2 dir,rot;varying vec3 v;varying float sd;uniform float h;void main(){if(aA.y<=.004){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}v=aA;sd=float(gl_VertexID)*2.4;rot=vec2(cos(sd),sin(sd));vec4 p=modelViewMatrix*vec4(position,1.);v.y*=aA.z>1.5?1.:smoothstep(1.2,4.,-p.z)+aA.z;vec4 b=modelViewMatrix*vec4(position-(aV-go)*.014,1.);dir=p.xy/p.z-b.xy/b.z;dir=vec2(-dir.x,dir.y);float ln=length(dir);dir/=ln+1e-6;gl_Position=projectionMatrix*p;gl_PointSize=aA.z>1.5?clamp(ln*h,3.,h*.07):min(aA.z>.5?h*.012:h*1.1,aA.x*h/max(.3,-p.z));}', fragmentShader: 'uniform sampler2D t;uniform float uF,uW;uniform vec3 c;varying vec3 v;varying float sd;varying vec2 dir,rot;void puff(){vec2 q=gl_PointCoord;vec2 z=q-.5;if(v.z>1.5){float l=dot(z,dir),s=abs(dot(z,vec2(-dir.y,dir.x)))/max(fwidth(q.x),1e-4);float a=smoothstep(.5,.1,abs(l))*smoothstep(1.3,.3,s)*v.y;if(a<.01)discard;gl_FragColor=vec4(v.z>2.2?c*c*.42:c*1.5,a);\n#include <colorspace_fragment>\nreturn;}if(v.z>.5){z*=2.2;float e=-1.,l=0.;for(int i=0;i<6;i++){float a=sd*7.+float(i)*1.047+.45*sin(sd*3.+float(i)*2.4);vec2 n=vec2(cos(a),sin(a));float k=dot(z,n)/(.62+.34*fract(sin(sd+float(i)*1.7)*43.7));if(k>e){e=k;l=n.y;}}if(e>1.)discard;/* a chip of stone with flat faces, not a ball */gl_FragColor=vec4(c*mix(vec3(.34),c,.5)*(e<.42?1.1:.75-.4*l),v.y);}else{vec4 k=texture2D(t,mat2(rot.x,rot.y,-rot.y,rot.x)*z*.95+.5);float a=k.a*1.0*v.y*smoothstep(.5,.24,length(q-.5))*smoothstep(.80,.42,q.y);if(a<.004)discard;gl_FragColor=vec4(c*(.86+.3*(1.-q.y))*(.45+1.35*dot(k.rgb,vec3(.33))),a);}\n#include <colorspace_fragment>\n}\nvoid main(){puff();if(uF>.5){vec4 k=gl_FragColor;gl_FragColor=vec4(sqrt(k.rgb/(1.+k.rgb)),pow(k.a,uW));}}' }));
    this.o = new T.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 5; scene.add(this.o); }
  put(x, y, z, vx, vy, vz, size, a, life, stone = 0) { const i = this.k = (this.k + 1) % this.n, j = i * 3; this.P[j] = x; this.P[j + 1] = y; this.P[j + 2] = z; this.V[j] = vx; this.V[j + 1] = vy; this.V[j + 2] = vz; this.A[j] = size; this.A[j + 1] = a; this.A[j + 2] = stone; this.L[j] = life; this.L[j + 1] = life; this.L[j + 2] = a; this.dirty = true; }
  step(dt) { let any = false; const P = this.P, V = this.V, A = this.A, L = this.L, q = 1 - 1.7 * dt; for (let i = 0; i < this.n; i++) { const j = i * 3; if (L[j] <= 0) { if (A[j + 1] !== 0) { A[j + 1] = 0; any = true; } continue; } any = true; L[j] -= dt; const f = Math.max(0, L[j] / L[j + 1]), st = A[j + 2] > .5; P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt; if (st) V[j + 1] -= 9.8 * dt; else { V[j] *= q; V[j + 1] = V[j + 1] * q + .12 * dt; V[j + 2] *= q; A[j] += dt * 2.3 * (.4 + f); } A[j + 1] = L[j + 2] * (st ? 1 : f * Math.min(1, (1 - f) * 7 + .15)); } if (any || this.dirty) { this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = this.g.attributes.aV.needsUpdate = true; this.dirty = false; } }
  clear() { this.L.fill(0); this.A.fill(0); this.P.fill(-999); this.dirty = true; }
}
export class Tracks { // darker marks where the wheels slide
  constructor(scene, n = 900) { this.n = n; this.k = 0; this.P = new Float32Array(n * 12); const I = new Uint32Array(n * 6); for (let i = 0; i < n; i++) I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.P, 3).setUsage(T.DynamicDrawUsage)); g.setIndex(new T.BufferAttribute(I, 1)); this.o = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0x2e2116, transparent: true, opacity: .15, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.o.frustumCulled = false; this.o.renderOrder = 1; scene.add(this.o); this.last = [null, null, null, null]; this.buf = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]; }
  add(id, x, y, z, nx, nz) { const l = this.last[id]; if (l) { const d = Math.hypot(x - l[0], z - l[2]); if (d < .28) return; if (d < 2.5) { const j = (this.k++ % this.n) * 12, h = .11, P = this.P, ly = l[1] + .02, y2 = y + .02; P[j] = l[0] - l[3] * h; P[j + 1] = ly; P[j + 2] = l[2] - l[4] * h; P[j + 3] = l[0] + l[3] * h; P[j + 4] = ly; P[j + 5] = l[2] + l[4] * h; P[j + 6] = x - nx * h; P[j + 7] = y2; P[j + 8] = z - nz * h; P[j + 9] = x + nx * h; P[j + 10] = y2; P[j + 11] = z + nz * h; const a = this.g.attributes.position; a.addUpdateRange(j, 12); a.needsUpdate = true; } } const b = this.buf[id]; b[0] = x; b[1] = y; b[2] = z; b[3] = nx; b[4] = nz; this.last[id] = b; }
  cut(id) { this.last[id] = null; }
  clear() { this.P.fill(0); this.last.fill(null); const a = this.g.attributes.position; a.clearUpdateRanges(); a.needsUpdate = true; }
}
