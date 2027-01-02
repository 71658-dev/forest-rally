// Everything you see around the car: sky, terrain, road, trees, crowd, arches, dust.
import * as T from 'three';
import { track } from './loading.js';
import { W, smooth as ss, rng } from './stage.js';
import { loadCrowd, buildCrowd, flashes } from './crowd.js';
import { loadPlants, buildPlants, plantMaterial } from './plants.js';
import { hk, crowds, landmarks, fans } from './forest.js';
import { trackside, stakesAndTape } from './trackside.js';
import { picture, unpacked, rich } from './pictures.js';
import { inTwo, starter, groundLater, RANK } from './detail.js';
import { scenery } from './scenery.js';
import { streams } from './stream.js';
import { Stones } from './rocks.js';
import { WET, rain, patter } from './weather.js';
import { DOME } from './light.js';
import { GROUND, PARS, LIGHTS, SHADE } from './under.js';
import { Skin, SURFACE, NET, net, edgeAt } from './skin.js';
import { Gravel } from './gravel.js';
import { BLOW } from './wind.js';
import { SIGHT } from './sight.js';

export const LOOK = {
  dusk: { sun: 0xffc48e, sunI: 11, leaf: .58, dir: [-.70, .30, -.45], fog: 0xcfa888, fogD: .0034, amb: [0xb6c6dc, 0x7a6348, .85], env: .58, exp: .98, near: .55, lit: [.05, .13], dust: [.78, .62, .46], water: [.30, .27, .225], sky: .62,
    haze: [.96, .80, .61, .0019], puff: [.32, 1.0], cabin: 4, glow: [.80, .16], shaft: [.42, .31, .20], rays: [.7, 70, .006], wind: .9, clouds: .68, shut: 1 / 270 },
  night: { sun: 0xa8c0ea, sunI: 1.2, dir: [.45, .50, -.4], fog: 0x0f1a30, fogD: .0060, amb: [0x4a689c, 0x222a38, 1.0], env: .30, exp: 1.3, near: .35, dust: [.17, .17, .19], water: [.030, .033, .036], sky: .05,
    haze: [.16, .23, .36, .0022], puff: [.42, .20], cabin: 1.9, glow: [.48, .36], shaft: [.30, .40, .60], wind: .55, shut: 1 / 190, dull: .5 },
  // leaf: part of the sun that plants get. They stand in each other's shade, which is not worked out for them
  // near: how dark the shadows of small things close by are; lit: how bright a spot is at least that the sun shines on, and from where on that is sure, if its light stands out from that of the sky (film.js)
  // dust, water: their colours in the air; puff: how much of the light on them comes from everywhere, and from the sun (dust.js);
  // hills: how thick the mist between them is, 1 where it is not given; sky: how bright its picture is (tools/blender/pack.py); rise: how far up the haze of the horizon reaches, and how thick;
  // far: nothing can be seen beyond, so nothing is drawn there; bank: how much the fog thins and thickens along the way
  // rays: the sun between the trees in the haze: how bright, how many metres far, how thick the haze (film.js)
  // shut: how long the shutter of the camera stays open, longer where there is less light; dull: how much of their colour dark things lose (film.js)
  // wind: how hard it blows (wind.js); clouds: how much of the sun the shadows of clouds take away that drift over the land
  fog: { sun: 0xffd9ae, sunI: 2.3, dir: [-.62, .26, -.55], fog: 0xb9bcc0, fogD: .024, amb: [0xc3cede, 0x77705f, 1.75], env: .85, exp: .98, near: .22, dust: [.62, .57, .50], water: [.30, .295, .28], sky: .62, tint: [1, 1, 1],
    haze: [1.10, .88, .62, .0100], puff: [1.0, .35], cabin: 3.6, glow: [.80, .20], shaft: [.42, .35, .26], rays: [.32, 60, .03], sunny: .45, rise: [1.0, 1], hills: false, far: 145, bank: .28, wind: .3, shut: 1 / 240 },
  rain: { sun: 0xd6e0ea, sunI: 1.0, dir: [-.42, .80, -.42], fog: 0x818b93, fogD: .0062, amb: [0xb4c2d0, 0x5c574c, 1.75], env: .95, exp: .95, dust: [.56, .59, .62], water: [.30, .285, .265], sky: .62, tint: [1, 1, 1],
    haze: [.25, .29, .32, .0020], puff: [1.1, .10], cabin: 3.2, glow: [.82, .16], shaft: [0, 0, 0], sunny: 0, rise: [.30, .96], hills: 4, far: 460, rain: [.62, .68, .74], grip: .88, wind: 1.2, shut: 1 / 240 }
};
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };

// Scanned CC0 material (Poly Haven): ground, rocks, skies, and trees and plants baked from the full models into
// atlases that hold, for eight (or four) directions each, colour + cover, and normal + how open to the sky a spot is.
// 'dry' and 'wetmud' (tools/blender/ground.py) are not tiled over the ground: they follow the middle of the road, wheel tracks and all.
const LAYER = ['road', 'stones', 'moss', 'leaves', 'dry', 'floor', 'wetmud', 'cliff']; // floor: needles, moss, lichen and cones under the trees; cliff: broken rock (tools/cliff.py)
let A = null; const got = {}; export const pictures = () => A;
export async function loadAssets(hq) {
  if (A && A.hq === hq) return A;
  // Each picture goes to the graphics chip as soon as it is here, while the others are still on their way.
  const big = rich(hq), s = big ? '' : '_s', N = big ? 1024 : 512, [, scratchG] = cv(N, N), arr = async (suf, srgb) => { const d = new Uint8Array(N * N * 4 * LAYER.length); await Promise.all(LAYER.map(async (l, i) => unpacked(await picture(starter(l + suf)), false, b => { scratchG.drawImage(b, 0, 0, N, N); d.set(scratchG.getImageData(0, 0, N, N).data, i * N * N * 4); }))); const t = new T.DataArrayTexture(d, N, N, LAYER.length); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = srgb ? hq ? 4 : 2 : hq ? 2 : 1; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; if (LAYER.some(l => starter(l + suf) !== l + suf)) groundLater(t, LAYER.map(l => l + suf), N); return t; };
  const tex = (i, srgb, more) => { const t = new T.Texture(i); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = hq ? 4 : 1; t.needsUpdate = true; return Object.assign(t, more); };
  const sq = (u, srgb, alpha, more) => inTwo(u, i => tex(i, srgb, more), !!alpha, RANK[u.startsWith('trees') ? 'trees' : 'rest']), tile = { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, flipY: false };
  const all = { alb: arr('.webp', true), nrm: arr('_n.webp'), tr: sq(`trees${s}.webp`, true, true), trn: sq(`trees_n${s}.webp`), tr2: sq(`trees2${s}.webp`, true, true), tr2n: sq(`trees2_n${s}.webp`), sh: sq(`shrubs${s}.webp`, true, true), shn: sq(`shrubs_n${s}.webp`), ca: sq(`cards${s}.webp`, true, true), can: sq(`cards_n${s}.webp`), rock: sq('rock.webp', true, false, tile), rockn: sq('rock_n.webp', false, false, tile), grain: sq('grain.webp', false, false, tile), bale: sq('bale.webp', true, true, tile), balen: sq('bale_n.webp', false, false, tile), house: sq('house.webp', true, false, tile), housen: sq('house_n.webp', false, false, tile), wood: sq('timber.webp', true, false, tile), woodn: sq('timber_n.webp', false, false, tile), clothn: sq('cloth_n.webp', false, false, { ...tile, channel: 1 }), signs_: sq('signs.webp', true, false, tile), signsn: sq('signs_n.webp', false, false, tile),
    ...Object.fromEntries(['rocks', 'homes', 'timber', 'cloth', 'signs'].map(k => [k, got[k] ||= track(k + '.json', fetch(k + '.json').then(r => r.json()))])) };
  const [, , ...v] = await Promise.all([loadCrowd(hq), loadPlants(hq), ...Object.values(all)]), old = A; A = { hq }; Object.keys(all).forEach((k, i) => A[k] = v[i]);
  for (const k in old) if (old[k].isTexture) { old[k].userData.gone = true; old[k].dispose(); } return A;
}

const TIME = { value: 0 }, SUN = { value: new T.Vector3() }, SUNC = { value: new T.Color() }, LEAF = { value: 1 }, FULL = new T.Color();
export const sunlight = k => SUNC.value.copy(FULL).multiplyScalar(k); // what plants get of the sun where the car is, 1 when no cloud is before it
// kind: 'land' for the net of the terrain, 'road' for the road and what is beside it, 'net' for the fine net that takes the place of the road close by (skin.js)
const DEEP = '.038'; // metres from the top of the moss to the earth under it
function groundMaterial(hq, wet, kind = 'road') { const N = rich(hq) ? 1024 : 512, logN = Math.log2(N), terrain = kind === 'land', net = kind === 'net';
  const m = new T.MeshStandardMaterial({ roughness: .96, metalness: 0 }); m.defines[terrain ? 'MATTE' : 'DOME'] = m.defines.GROUND = ''; if (!hq) m.defines.PLAIN = ''; if (!terrain) m.defines.RELIEF = '';
  m.onBeforeCompile = s => { s.uniforms.tA = { value: A.alb }; s.uniforms.tN = { value: A.nrm }; Object.assign(s.uniforms, GROUND, { tDome: DOME }); if (!terrain) Object.assign(s.uniforms, WET.uniforms(TIME), SURFACE);
    if (!terrain) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vR,vL; varying vec4 vG;\n${net ? NET.pars : 'attribute vec4 aG; attribute vec3 aR,aL; uniform sampler2D tShape; uniform vec2 uRing;'}`)
      .replace('#include <beginnormal_vertex>', net ? NET.main + ' vec3 objectNormal=nUp;' : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', net ? 'vec3 transformed=nAt; vR=vec3(nS,nC,nN); vG=vec4(nO,wC.x,0.,abs(nU)); vL=vec3(wB.w,nU<0.?wC.z:wC.w,wC.y);' : `#include <begin_vertex>\nvR=aR; vG=aG; vL=aL;
        if(abs(aG.x)<5.&&aG.w<1.) transformed.y+=textureLod(tShape,vec2(aG.x*.1+.5,aR.x/128.),${hq ? '2.' : '1.'}).r*smoothstep(uRing.x,uRing.x+3.,aR.x)*smoothstep(uRing.y,uRing.y-8.,aR.x);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${terrain ? '' : 'varying vec3 vR,vL; varying vec4 vG; uniform sampler2D tShape,tState; uniform vec2 uRing,uSpan; uniform vec4 uNet; float mud=0.,gSun=1.,gOpen=1.; bool wall=false;'} uniform mediump sampler2DArray tA,tN; vec2 vW; ${PARS} vec3 gN; float gH,gW,vDist;
      float mipAt(vec2 a,vec2 b,float n){ float x=dot(a,a),y=dot(b,b); return .5*log2(max(1e-12,max(min(x,y),max(x,y)/(n*n))))+${logN.toFixed(1)}; }
      ${terrain ? '' : WET.pars(hq)}${hq && !terrain ? `
      // Moss, leaves and needles have a depth for who comes close: follows the eye into the surface until it meets the height that the picture holds there. s: how far that leads sideways in the picture down to the bottom
      vec2 sunk(vec3 q,vec2 s,vec2 ex,vec2 ey){ float d=0., was=0., high=1.; for(int e=0;e<8;e++){ float h=1.-textureGrad(tN,vec3(q.xy+s*d,q.z),ex,ey).b; if(h<=d){ float a=high-was, b=d-h; d=mix(was,d,a/max(a+b,1e-4)); break; } was=d; high=h; d+=.125; } return s*d; }` : ''}`)
     .replace('#include <map_fragment>', terrain ? `
      vW=cameraPosition.xz+vWay.xz; vec2 P=vW, dx=dFdx(P)*uJit.w, dy=dFdy(P)*uJit.w; vDist=length(vViewPosition);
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
      // vR: metres along the road, and its direction. vG: metres to the right of its middle, how wet it is, how rocky the bank, and how far it is to the end of the road's own shape (1).
      // vL: where the cars drive (metres to the right of the middle), how far the gravel goes on this side, how much mud the wheels have brought.
      // e: metres beyond the edge of the gravel, less than 0 on it. gx: metres to the right of the line of the cars, and along the road.
      ${!hq ? '' : net ? 'if(abs(vR.x-uSpan.x)<uSpan.y) discard; // a bridge leads over what is below it\n      ' : 'if(uNet.z>.5&&vG.w<.994&&abs(vR.x-uSpan.x)>=uSpan.y){ float q=(vR.x-uNet.x)*uNet.y; if(q>-13.9&&q<61.9) discard; } // there the fine net is\n      '}vW=cameraPosition.xz+vWay.xz; vec2 P=vW, dx=dFdx(P)*uJit.w, dy=dFdy(P)*uJit.w, gx=vec2(vG.x-vL.x,vR.x); float e=abs(vG.x)-vL.y; vDist=length(vViewPosition);
      // The face of a bank is seen from the side, so the pictures of the ground lie on it that way: along the road and down. Seen from above they would be drawn out long.
      // From the road one looks along it, never straight at it, and all on it seems narrow: there the pictures are nearly twice as wide as high, or they would look like streaks that run down the slope.
      float up=dot(normalize(vNormal),viewMatrix[1].xyz), face=smoothstep(.88,.70,up)*smoothstep(.2,.8,e); { float drop=dot(vNormal,mat3(viewMatrix)*vec3(vR.y,0.,-vR.z))*vG.x>0.?-.45:.45; vec2 q=vec2(vR.x*.55,-cameraPosition.y-vWay.y-abs(vG.x)*drop), qx=dFdx(q)*uJit.w, qy=dFdy(q)*uJit.w; wall=up<.80&&vG.w>1.; if(wall){ P=q; dx=qx; dy=qy; } }
      // The shape of the surface (skin.js): sh: height, slope along and across, loose stones; now: sun, loose stones, water, what the wheels have turned up. near: 1 where it is known. low: the mean height around
      vec2 rU=vec2(vG.x*.1+.5,vR.x/128.), rx=dFdx(rU)*uJit.w, ry=dFdy(rU)*uJit.w; float near=abs(vG.x)<4.95?smoothstep(uRing.x,uRing.x+3.,vR.x)*smoothstep(uRing.y,uRing.y-12.,vR.x):0., low=0., pool=0.; vec4 sh=vec4(0.), now=vec4(1.,.10+.45*exp(-pow(gx.x/.40,2.))+.35*smoothstep(-1.2,0.,e),0.,0.);
      if(near>0.){ ${net ? '' : `{ // The road is flatter in the model than it is. In a hollow the eye meets the ground a little further on
          float h=${hq ? 'textureLod(tShape,rU,.6).r-textureLod(tShape,rU,2.).r' : 'textureLod(tShape,rU,.6).r*.5'}; vec3 to=vViewPosition*mat3(viewMatrix); vec2 o=-h*near*to.xz/max(to.y,.4*length(to.xz)), q=vec2(o.x*vR.y-o.y*vR.z,-o.x*vR.z-o.y*vR.y); P-=o; gx-=q; rU-=q*vec2(.1,.0078125); }
        `}sh=textureGrad(tShape,rU,rx,ry)*near; now=mix(now,textureGrad(tState,rU,rx,ry),near); ${hq ? 'low=textureLod(tShape,rU,3.).r*near; ' : ''}if(vG.y>.25${wet ? '||true' : ''}) pool=textureLod(tState,rU,3.).b*near; }
      float ao=abs(gx.x), loose=now.g, px=.5*log2(max(1e-10,min(dot(dx,dx),dot(dy,dy))))+${(logN + 1).toFixed(1)}; vec3 b1=textureLod(tA,vec3(P*.013,2.),px-6.27).rgb, b2=textureLod(tA,vec3(P*.0041+.3,1.),px-7.93).rgb; float lo=b1.g*1.9+b2.r*.8;       // broad patches
      float rut=exp(-pow((ao-.86)/.36,2.)), rim=smoothstep(-1.6,.1,e), g=smoothstep(-.5,1.3,e);
      float n3=textureLod(tA,vec3(P*.047+.17,3.),px-4.41).r, n4=textureLod(tN,vec3(P*.021+.6,0.),px-5.57).b;                                       // finer patches
      float road=1.-smoothstep(.16,.66,g+((lo-1.05)*.40+(n3-.3)*1.7+(n4-.5)*.6)*smoothstep(0.,.12,g)*(1.-smoothstep(.75,1.,g))); // moss and grass grow into the edge of the gravel in tongues, not along a line
      // From some metres away the pictures of the ground blur into one tone. Tufts and hollows half a metre to two metres wide take over there.
      float tuft=(1.-road)*smoothstep(4.,14.,vDist); if(tuft>0.) tuft*=clamp((textureLod(tN,vec3(mat2(.8,.6,-.6,.8)*P*.17+.4,2.),max(0.,px-2.56)).b-.53)*2.+(textureLod(tN,vec3(P*.049+.7,5.),max(0.,px-4.35)).b-.5)*1.3,-.55,.6);
      vec3 n=vec3(0.); vec4 sum=vec4(0.,0.,0.,1e-5); mat2 r1=mat2(.8,.6,-.6,.8);
      mud=road*smoothstep(.30,.62,vG.y+((lo-1.05)*.7+(n3-.3)*1.3+(n4-.5)*.6-sh.r*2.2)*smoothstep(0.,.20,vG.y)*smoothstep(1.,.80,vG.y)); // from dry to wet in patches: the hollows first
      // Where wheels run the ground is packed hard: there the pictures of the road with its two tracks lie along the line of the cars. What lies loose hides them.
      float rt=road*mix((1.-smoothstep(1.35,2.08,ao))*.92*(1.-.92*smoothstep(.16,.55,loose)),.80-.40*smoothstep(.25,.6,loose),mud); vec2 u=vec2(.494+gx.x/4.16,gx.y/4.16); if(rt>.004){ mat2 along=mat2(vR.y,vR.z,-vR.z,vR.y)/4.16; vec2 ux=along*dx, uy=along*dy; for(int i=0;i<2;i++){ float w=rt*(i==0?1.-mud:mud), l=i==0?4.:6.; if(w<.02) continue; vec3 q=textureGrad(tN,vec3(u,l),ux,uy).rgb; float h=w*(.12+q.b*q.b*1.6); h*=h; vec2 m=q.rg*2.-1.; m=vec2(vR.y*m.x-vR.z*m.y,-vR.z*m.x-vR.y*m.y); n+=vec3(m,q.b)*h; sum+=vec4(textureGrad(tA,vec3(u,l),ux,uy).rgb,1.)*h; } }
      float st=road*clamp(1.35*loose-.06+rim*.5*smoothstep(.32,.48,n3)+(lo-1.)*.45,0.,1.), gv=road*(1.-st*.85), rest=1.-road, lv=rest*smoothstep(.66,1.02,lo+.16*(1.-smoothstep(.3,5.3,e))), ms=rest-lv, fl=ms*smoothstep(0.,3.8,e+(n3-.3)*4.)*smoothstep(.30,.52,n4+.30*smoothstep(2.3,10.3,e)), shore=step(50.,e)*vL.z, rock=wall?rest*vG.z*(1.-.6*smoothstep(1.06,1.30,lo)):0., bare=max(shore,face*rest*mix(.35+.5*smoothstep(.25,.5,n3),1.,vG.z)*(1.-.6*vG.z*smoothstep(1.06,1.30,lo))); ms-=fl; st+=max(0.,bare-rock); lv*=1.-bare; ms*=1.-bare; fl*=1.-bare; // bare: earth and rock where a bank is too steep for moss, and the wet stones along a stream (shore)
      float mixA=${hq ? 'smoothstep(.36,.64,n4)' : '1.'}; gv*=1.-rt; st*=1.-rt*mix(.8,1.,mud);
      float fall=(1.-.7*mud)*road*smoothstep(-2.4,0.,e)*smoothstep(.20,.44,n3)*.55;                    // leaves blown on to the verge of the road
      float far=1.+7.*smoothstep(14.,55.,vDist);
      // All that does not hang on the layers comes first, and is boiled down to a few numbers: what waits while the layers are read takes room, and with too much of it small chips
      // work on half as many spots at once.
      float worn=rut*road, new=now.a*road, tone=(1.-.10*worn*(1.-mud))*(.66+.36*lo)*(1.-.16*road*smoothstep(.9,1.15,lo))*(1.+.20*road*loose*(1.-mud))*(1.-.34*new)*(1.-.34*vL.z*road*(1.-mud)*(.25+.75*rut)*step(e,40.))*(1.+tuft)${wet ? '*(1.-.3*(1.-mud)*road*smoothstep(.93,1.10,lo)*(.30+.70*rut))' : ''}, brown=smoothstep(.80,1.12,lo+(n3-.3)*.8); // hollows, wheel tracks, patches, mud that wheels have brought
      gOpen=clamp(1.+(sh.r-low)*${hq ? '7.' : '4.'},.5,1.12)*(1.+.9*face); /* a bank sees the bright road before it, not only the sky */ gSun=mix(1.,now.r,road); vec2 tilt=vec2(sh.y*vR.z-sh.z*vR.y,sh.y*vR.y+sh.z*vR.z); tilt/=1.+1.6*length(tilt);
      // The layers: gravel, loose stones, moss, leaves, forest floor. Each one's height decides how much of it shows, then its colour and its slopes are added up. One piece of program goes round for all of them.
      float fs=0.; ${hq ? `vec4 W=vec4(gv*mixA,st,ms,max(lv,fall)); float close_=wall?0.:smoothstep(12.,7.,vDist); vec2 slant=vWay.xz*${DEEP}/max(-vWay.y,.32*length(vWay.xz));
      for(int i=0;i<6;i++){ bool cl=i==5&&wall; float w=i<4?W[i]:i<5?fl:cl?rock:gv*(1.-mixA); w*=smoothstep(.05,.15,w); if(w>.02){
        mat2 m=cl?mat2(.226,0.,0.,.156):(i==0||i==2?mat2(1.):r1)*(i<4?vec4(.62,.36,.56,.50)[i]:.47); vec3 q=vec3(m*P,i<4?float(i):i<5?5.:cl?7.:0.); if(i==2) m*=far; vec2 ex=m*dx, ey=m*dy; if(close_>0.&&i>1&&i<5&&w>.15) q.xy+=sunk(q,m*slant,ex,ey)*close_;
        vec3 k=textureGrad(tN,q,ex,ey).rgb; float h=w*(.12+k.b*k.b*1.6); h*=h; n+=vec3(k.rg*2.-1.,k.b)*h; if(h>.03*sum.a) sum+=vec4(textureGrad(tA,q,ex,ey).rgb,1.)*h; if(i==4) fs=h; } }` : `// What lies on the road and what lies beside it hardly ever share a spot, so they take turns: the stronger of gravel and moss, of loose stones and leaves.
      lv=max(lv,fall);
      for(int i=0;i<3;i++){ float w=i==0?max(max(gv,ms),rock):i==1?max(st,lv):fl; w*=smoothstep(.05,.15,w); if(w>.02){
        bool cl=i==0&&rock>ms, on=i==0?gv>=ms||cl:st>=lv; vec2 by=i==0?cl?vec2(.156,7.):on?vec2(.62,0.):vec2(.56,2.):i==1?on?vec2(.36,1.):vec2(.50,3.):vec2(.47,5.); mat2 m=cl?mat2(.226,0.,0.,.156):(i==0?mat2(1.):r1)*by.x; vec3 q=vec3(m*P,by.y); if(i==0&&!on) m*=far; vec2 ex=m*dx, ey=m*dy;
        vec3 k=textureLod(tN,q,mipAt(ex,ey,1.)).rgb; float h=w*(.12+k.b*k.b*1.6); h*=h; n+=vec3(k.rg*2.-1.,k.b)*h; if(h>.03*sum.a) sum+=vec4(textureGrad(tA,q,ex,ey).rgb,1.)*h; if(i==2) fs=h; } }`}
      fs/=sum.a; vec3 c=sum.rgb/sum.a; n/=sum.a; gH=n.z; gN=vec3(n.xy*(1.5-.7*mix(worn,.75,mud))+tilt,0.); c*=tone*mix(.40,1.18,smoothstep(.02,.66,gH+.20*worn*(1.-mud))); // the pictures of the road have its hollows as low places too, which are not all dark
      ${WET.earth(wet)}
      float wild=rest*(1.-fs)*(1.-.75*bare); c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.-.2*wild-.35*bare*vG.z-.36*road*(1.-mud))*mix(mix(vec3(.80,.745,.685),vec3(.90,.84,.78),mud),mix(vec3(.55,.54,.29),vec3(.68,.50,.30),brown),wild)*(1.-.05*fs)*(1.-.25*bare-.3*shore)*mix(vec3(1.),mix(vec3(.92,.74,.56),vec3(1.50,1.30,1.05),smoothstep(.22,.50,n3*.6+n4*.4)),max(0.,bare-shore)*(1.-vG.z)*(1.-road)); diffuseColor.rgb=c;`) // earth is lighter and warmer than rock, and darker where roots and damp come out of it
     .replace('#include <normal_fragment_maps>', `vec3 gT=(viewMatrix*vec4(1.,0.,0.,0.)).xyz, gB=(viewMatrix*vec4(0.,0.,1.,0.)).xyz; ${terrain ? '' : 'if(wall){ gT=(viewMatrix*vec4(-vR.z,0.,-vR.y,0.)).xyz; gB=-viewMatrix[1].xyz; }'} float nz=sqrt(max(.08,1.-dot(gN.xy,gN.xy))); normal=normalize(gT*gN.x+gB*gN.y+normal*nz);${terrain ? '' : ' normal=normalize(mix(normal,viewMatrix[1].xyz,gW));'}${wet && !terrain ? WET.ripples(hq) : ''}`)
     .replace('#include <roughnessmap_fragment>', terrain ? `float roughnessFactor=${wet ? '.86' : '.98'};` : WET.rough(wet, hq)); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', (!terrain ? WET.reflect(wet, hq) : '#include <lights_fragment_maps>') + `
      #if NUM_SPOT_LIGHTS > 0
      { // Loose stones have sides that face the car, which a flat road does not: they throw the low light of the lamps back where the plain rule leaves the road black.
        vec3 lv=spotLights[0].position-geometryPosition; float l2=dot(lv,lv); reflectedLight.directDiffuse+=l2/(l2+320.)*spot0.color*BRDF_Lambert(material.diffuseColor)*(.055+.05*gH)*${terrain ? '1.' : '(1.+1.*mud)'}*smoothstep(-.14,.04,dot(normal,spot0.direction)); }
      #endif
      ` + LIGHTS('vW')).replace('#include <aomap_fragment>', (terrain ? '' : 'reflectedLight.directSpecular*=gS; reflectedLight.indirectDiffuse*=gOpen;\n') /* see weather.js */ + SHADE('vW')); };
  m.customProgramCacheKey = () => 'ground' + hq + wet + kind; // the text of the function above is the same for all of them
  return m;
}

// The sky of the chosen weather and the hills around the chosen stage (tools/blender/sky.py and hills.py). What is not wanted any more leaves the graphics memory.
let far = {};
export async function loadFar(time, id, hq) {
  const s = rich(hq) ? '' : '_s', hills = LOOK[time].hills !== false, want = { sky: `sky_${time}${s}.webp`, ...hills && { hills: `hills_${id}${s}.webp`, data: `hills_${id}_d${s}.webp` } }, old = far, now = {};
  await Promise.all(Object.entries(want).map(async ([k, u]) => { const t = now[k] = old[k]?.userData.from === u ? old[k] : await inTwo(u, i => Object.assign(new T.Texture(i), { wrapS: T.RepeatWrapping, anisotropy: k === 'sky' || !hq ? 1 : 4, colorSpace: k === 'hills' ? T.SRGBColorSpace : T.NoColorSpace, needsUpdate: true }), k === 'hills' || time === 'night' && k === 'sky', RANK.near); t.userData.from = u; }));
  for (const k in old) if (old[k] !== now[k]) { old[k].userData.gone = true; old[k].dispose(); } return far = now;
}

// The stars are fine points of light, a few bright and many faint. The picture says where clouds hide them.
const NIGHT = `vec3 stars(vec3 k){ float w=max(length(dFdx(k)),length(dFdy(k)))*58.; if(k.y<.04) return vec3(0.); vec3 a=abs(k); vec2 q=a.y>a.x&&a.y>a.z?k.xz/a.y:a.x>a.z?k.zy/a.x+7.:k.xy/a.z+13.; q*=58.;  vec2 i=floor(q); vec4 h=fract(sin(vec4(dot(i,vec2(12.98,78.23)),dot(i,vec2(39.35,11.13)),dot(i,vec2(73.16,52.24)),dot(i,vec2(26.65,91.17))))*43758.55);
        vec2 o=q-i-.2-.6*h.xy; float r=max(w*.62,.012), m=pow(h.z,14.)*1.6+.10*step(.62,h.z); return mix(vec3(1.,.86,.70),vec3(.80,.90,1.15),h.w)*m*exp(-dot(o,o)/(r*r))*smoothstep(.04,.30,k.y); }
      `;
export function sky(look, scene, photo) {
  const night = look === LOOK.night, g = new T.SphereGeometry(1400, 48, 32), d = new T.Vector3(...look.dir).normalize(), m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: photo }, s: { value: d }, su: { value: .5 }, e: { value: look.sky }, h: { value: new T.Color(look.fog) }, sc: { value: new T.Color(look.sun) }, gl: { value: look.sunny ?? (night ? .12 : 1) }, go: { value: 0 } /* how far the clouds have moved on */, ri: { value: new T.Vector2(...(look.rise || [.13, .86])) }, hz: { value: new T.Vector4(...look.haze).setW(look.far ? .75 : 0) } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D t;uniform vec3 s,h,sc;uniform float su,e,gl,go;uniform vec4 hz;uniform vec2 ri;varying vec3 d;
      ${night ? NIGHT : ''}void main(){vec3 k=normalize(d);float az=atan(k.x,-k.z)-atan(s.x,-s.z)+go,v=.5-asin(clamp(k.y,-1.,1.))/3.14159265;
      vec2 tu=vec2(su+az/6.2831853,1.-min(v,.518)/.529);vec4 p=textureLod(t,tu,0.);vec3 c=pow(p.rgb,vec3(1.6));c=c/(1.-c*.86)*e;${night ? 'c+=stars(k)*smoothstep(.45,1.,p.a);' : ''}float m=max(dot(k,s),0.);c+=sc*(pow(m,2600.)*14.+pow(m,90.)*.30+pow(m,9.)*.06)*gl;
      c=mix(c,mix(h,hz.rgb,pow(m,4.)*hz.w),smoothstep(ri.x,-.015,k.y)*ri.y);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  SUN.value.copy(d); LEAF.value = look.leaf ?? 1; FULL.set(look.sun).multiplyScalar(look.sunI * LEAF.value); sunlight(1); BLOW.value = look.wind ?? .8; const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; scene.add(o); return o;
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

export function buildWorld(st, look, scene, hq, R) { // R: the renderer
  const root = new T.Group(), r = rng(st.def.seed * 7 + 1), up = []; scene.add(root);
  WET.dark.value = look.sunI < 2 && !look.rain ? 1.9 : .84; const gm = groundMaterial(hq, !!look.rain), tm = groundMaterial(hq, !!look.rain, 'land'), lods = [], M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), Sc = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
  { // terrain: a net of 5 m, cut open where the fine shape of the land along the road and the streams takes its place (stage.js)
    const { x0, z0, nx, nz, D, H, out } = st.grid, h = (i, j) => H[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))], up = k => { const i = k % nx, j = (k - i) / nx; return [(h(i - 1, j) - h(i + 1, j)) / 2 / D, (h(i, j - 1) - h(i, j + 1)) / 2 / D]; }, B = 40;
    for (let b = 0; b < nz - 1; b += B) for (let a = 0; a < nx - 1; a += B) { // square pieces, so that those out of view are skipped
      const P = [], N = [], I = [], at = new Map(), put = (x, y, z, [n, m]) => { const l = Math.hypot(n, 1, m); P.push(x, y, z); N.push(n / l, 1 / l, m / l); return P.length / 3 - 1; }, once = (q, f) => { let n = at.get(q); if (n === undefined) at.set(q, n = f()); return n; }, X = k => x0 + k % nx * D, Z = k => z0 + Math.floor(k / nx) * D;
      const corner = k => once(k, () => put(X(k), H[k], Z(k), up(k))), cut = (k, l) => { if (k > l) [k, l] = [l, k]; return once(1e6 + k * 1e6 + l, () => { const f = out[k] / (out[k] - out[l]), n = up(k), m = up(l); return put(X(k) + (X(l) - X(k)) * f, H[k] + (H[l] - H[k]) * f, Z(k) + (Z(l) - Z(k)) * f, [n[0] + (m[0] - n[0]) * f, n[1] + (m[1] - n[1]) * f]); }); };
      for (let j = b; j < Math.min(nz - 1, b + B); j++) for (let i = a; i < Math.min(nx - 1, a + B); i++) { const k = j * nx + i; for (const t of [[k, k + nx, k + 1], [k + 1, k + nx, k + nx + 1]]) { const q = []; for (let e = 0; e < 3; e++) { const u = t[e], v = t[(e + 1) % 3]; if (out[u] >= 0) q.push(corner(u)); if (out[u] >= 0 !== out[v] >= 0) q.push(cut(u, v)); } for (let e = 2; e < q.length; e++) I.push(q[0], q[e - 1], q[e]); } }
      if (!I.length) continue; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(new T.BufferAttribute(Uint16Array.from(I), 1)); g.computeBoundingSphere(); const m = new T.Mesh(g, tm); lods.push([m, Infinity]); m.castShadow = m.receiveShadow = m.userData.land = true; m.renderOrder = 2; root.add(m); } // the ground is dear to draw, so it goes last, where nothing hides it
  }
  let lie = null; // how high the land beside the road is drawn at a place: in flat pieces, which are up to 10 cm off its true shape, and a leaf must lie on what can be seen. L: the place as locate tells it
  const lengths = []; { // the road and the land beside it, up to the end of its banks: rows across the road, a metre or two apart, closer where a stream has dug itself in; in lengths, so that hidden ones are skipped
    const PAST = 6, rows = [], { N } = st, cols = r => { const c = [], j = Math.min(N - 2, r.a), t = r.t, w = st.half[j] + (st.half[j + 1] - st.half[j]) * t; // PAST: rows beyond each end
      for (const sd of [0, 1]) { const of = A => A[sd * N + j] + (A[sd * N + j + 1] - A[sd * N + j]) * t, f = of(st.side.foot), b = of(st.side.brow), e = of(st.side.edge) - w, l = [-.45, ...(hq ? [.44] : []), .5, f * .62, f, ...(hq ? [.14, .28, .42, .56, .70, .85] : [.25, .5, .75]).map(k => f + (b - f) * k), b, b + .9, (b + .9 + e) / 2, e, e + 2.4].map(o => o + w); c.push(sd ? l : l.map(o => -o).reverse()); }
      for (let k = 1; k < 24; k++) c[0].push((k / 12 - 1) * (w - .45)); return [...c[0], ...c[1]]; };
    for (let i = -PAST; i < N - 1 + PAST; i++) { const n = st.water.some(([s]) => Math.abs(s - i * 2 - 1) < 13) ? 4 : hq ? 2 : 1; for (let k = 0; k < n; k++) rows.push(i + k / n); } rows.push(N - 1 + PAST); const kept = r => { const k = r.u / (st.water.some(([s]) => Math.abs(s - r.s) < 15) ? .5 : 2); return Math.abs(k - Math.round(k)) < 1e-6; }; // rows that do from afar
    const all = rows.map(u => { const e = Math.max(0, Math.min(N - 1, u)), a = Math.min(N - 2, Math.floor(e)), t = e - a, b = (u - e) * 2, mix = A => A[a] + (A[a + 1] - A[a]) * t, th = mix(st.T), cs = Math.cos(th), sn = Math.sin(th), r = { u, a, t, b, cs, sn, x: mix(st.X) - sn * b, z: mix(st.Z) - cs * b, s: u * 2, line: mix(st.line), wide: mix(st.half), verge: [edgeAt(st, u * 2, 0), edgeAt(st, u * 2, 1)], wet: mix(st.wet), carry: mix(st.carry) };
      r.c = cols(r); r.p = r.c.map((o, k) => { const x = r.x + cs * o, z = r.z - sn * o, ao = Math.abs(o), w = st.half[a] + (st.half[a + 1] - st.half[a]) * t; return [x, !b && ao <= w + .5 ? st.surface(x, z, { i: a, a, t, s: r.s, off: o, d: ao, e: ao - w + W, th }) : k && k < r.c.length - 1 ? st.land(x, z, a) : st.gridY(x, z) - .15 /* goes on a little below the rest of the land, whose cut does not follow every turn */, z]; }); return r; }), n = all[0].c.length, sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    all.forEach((r, i) => { const a = all[Math.max(0, i - 1)].p, b = all[Math.min(all.length - 1, i + 1)].p; r.n = r.p.map((_, k) => { const [x, y, z] = sub(r.p[Math.min(n - 1, k + 1)], r.p[Math.max(0, k - 1)]), [u, v, w] = sub(b[k], a[k]), m = [y * w - z * v, z * u - x * w, x * v - y * u], l = Math.hypot(...m) * (m[1] < 0 ? -1 : 1) || 1; return [m[0] / l, m[1] / l, m[2] / l]; }); });
    { const U = Float32Array.from(all, r => r.u), C = Float32Array.from(all.flatMap(r => r.c)), H = Float32Array.from(all.flatMap(r => r.p.map(p => p[1]))); // of each row: where it is, how far to the side its points are, and how high
      lie = L => { const u = L.s / 2; let a = 0, b = U.length - 1, i = 0, j = n - 1; while (b - a > 1) { const m = a + b >> 1; if (U[m] <= u) a = m; else b = m; } const f = Math.min(1, Math.max(0, (u - U[a]) / (U[b] - U[a]))), of = (A, k) => A[a * n + k] * (1 - f) + A[b * n + k] * f; if (L.off < of(C, 0) || L.off > of(C, j)) return null; while (j - i > 1) { const m = i + j >> 1; if (of(C, m) <= L.off) i = m; else j = m; } const p = of(C, i), g = (L.off - p) / (of(C, j) - p || 1); return of(H, i) * (1 - g) + of(H, j) * g; }; }
    for (let from = 0; from < all.length - 1;) { let to = from + 1; while (to < all.length - 1 && all[to].u - all[from].u < 50) to++; const P = [], O = [], A = [], D = [], K = [], I = [], mid = [], far = [], rim = hq ? (n - 23) / 2 - 2 : n, quad = (l, a, b, j, k) => l.push(a + j, a + k, b + j, a + k, b + k, b + j); let last = 0; // mid: between the edges of the road; far: what does from afar, a row every 4 m and every third point of the road itself
      for (let i = from; i <= to; i++) { const r = all[i], rock = [0, 1].map(sd => st.def.steep ? ss(1.3, 2.4, st.side.rise[sd * N + r.a]) : 0); for (let k = 0; k < n; k++) { P.push(...r.p[k]); O.push(...r.n[k]); const sd = r.c[k] > 0 ? 1 : 0; A.push(r.c[k], r.wet, rock[sd], Math.abs(r.c[k]) / (r.wide + .5)); D.push(r.s, r.cs, r.sn); K.push(r.line, r.verge[sd], r.carry); if (i < to && k < n - 1) { const b = (i - from) * n; quad(k >= rim && k < n - 1 - rim ? mid : I, b, b + n, k, k + 1); } }
        if (i > from && (i === to || kept(r))) { const c = (n - 23) / 2 - 1, b = (i - from) * n; for (let k = 0; k < n - 1;) { const e = k >= c && k < n - 1 - c ? 3 : 1; quad(far, last, b, k, k + e); k += e; } last = b; } }
      const g = new T.BufferGeometry(); for (const [k, v, n] of [['position', P, 3], ['normal', O, 3], ['aG', A, 4], ['aR', D, 3], ['aL', K, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(v, n)); g.setIndex([...mid, ...I, ...mid, ...far]); g.computeBoundingSphere(); const m = new T.Mesh(g, gm), whole = mid.length + I.length; let now = [0, whole]; g.setDrawRange(...now); m.onBeforeShadow = () => g.setDrawRange(0, whole); m.onAfterShadow = () => g.setDrawRange(...now);
      const s = Float32Array.from(rows.slice(from, to + 1), u => u * 2), per = mid.length / (to - from), full = mid.length * 2 + I.length, rest = far.length; lengths.push((lo, hi, gap) => { // the middle of the road stands in the list of triangles twice, before and after the edges: so one piece of that list can leave out the middle of any rows, those from lo to hi where the fine net takes its place
        let a = 0, b = s.length - 1; now = [0, whole]; if (m.near > 130) now = [full, rest]; else if (lo < s[b] && hi > s[0]) { while (s[a] < lo) a++; while (s[b] > hi) b--; if (gap[0] < s[b] && gap[1] > s[a]) { /* under a bridge there is no net */ let c = a, d = b; while (c < b && s[c + 1] <= gap[0]) c++; while (d > a && s[d - 1] >= gap[1]) d--; if (c - a < b - d) a = d; else b = c; } if (b > a) now = [b * per, whole - (b - a) * per]; } g.setDrawRange(...now); });
       lods.push([m, Infinity]); m.castShadow = m.receiveShadow = m.userData.land = true; m.renderOrder = 1; root.add(m); from = to; } all.length = 0; // or `lie` would keep all of it
  }
  const skin = new Skin(st, look, hq, R), fine = hq && net(groundMaterial(hq, !!look.rain, 'net'), st), _S = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, e: 0, th: 0 }; if (fine) root.add(fine); const gravel = fine && new Gravel(st, skin, root, A.grain); let last = 0;
  up.push((t, car, cam, eye) => { const L = st.locate(cam.x, cam.z, -1, _S), fx = -Math.sin(L.th), fz = -Math.cos(L.th), ux = eye ? eye.look.x : car.x - cam.x, uz = eye ? eye.look.z : car.z - cam.z, way = ux * fx + uz * fz + (eye ? 0 : 1e-3 - Math.sin(car.yaw) * fx * .01 - Math.cos(car.yaw) * fz * .01) < 0 ? -1 : 1; skin.follow(L.s); skin.flush(); if (fine) { fine.userData.follow(L.s, way, L.d > 60); gravel.follow(L.s, way); gravel.step(Math.min(.05, Math.max(0, t - last)), cam, SIGHT.zoom); last = t; } });
  up.push(() => { const { x: at, y: way, z: on } = SURFACE.uNet.value, { x, y } = SURFACE.uSpan.value, a = at - 13.9 * way, b = at + 61.9 * way; for (const f of lengths) f(on > .5 ? Math.min(a, b) : 1e9, on > .5 ? Math.max(a, b) : -1e9, [x - y, x + y]); });
  // ---- forest ----
  const hit = new Map(), addHit = (x, z, R) => { const k = hk(Math.floor(x / 8), Math.floor(z / 8)); (hit.get(k) || hit.set(k, []).get(k)).push([x, z, R]); };
  const [crowd, cz] = crowds(st), env = { A, TIME, SUN, SUNC, LEAF, lie }, sites = landmarks(st, cz), veg = buildPlants({ env, st, root, lods, hq, r, addHit, cz, glades: sites.flatMap(s => s.clear) }), stones = new Stones(A, hq);
  { // rocks: mossy boulders off the road, loose stones along its edges
    const mp = new T.MeshStandardMaterial({ map: A.rock, roughness: .95, color: new T.Color(1.55, 1.4, 1.2) }), chip = (k, fine) => { const g = new T.IcosahedronGeometry(1, fine), p = g.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const q = 1 + .75 * st.fbm(V.x * 1.1 + k * 7, V.y * 1.1 + V.z * 1.7 + k, 2); p.setXYZ(i, V.x * q * 1.15, V.y * q * .72, V.z * q); } g.computeVertexNormals(); return g; }; const sets = Array.from({ length: 10 }, () => []);
    for (let i = 0; i < 300; i++) { const s = Math.floor(r() * (st.N - 1)), [x, z] = st.beside(s, (r() < .5 ? -1 : 1) * (W + 1.9 + r() * 15)), R = .10 + r() ** 4 * .75, L = st.locate(x, z, s); if (L.e < W + 1.3 + R * 1.5) continue; sets[Math.floor(r() * 6)].push([x, st.ground(x, z, s) - R * .22, z, R]); if (R > .30) addHit(x, z, R * 1.05); }
    { const q = rng(st.def.seed * 5 + 3), { relief } = skin; for (let i = 0; i < (hq ? 9000 : 5200); i++) { const s = 6 + q() * (st.len - 20), a = Math.floor(s / 2), o = (q() * 2 - 1) * (st.half[a] + .5), l = relief.loose(s, o), b = q(), c = q(), d = q(); if (b > .10 + l) continue; const f = st.frame(s), x = f.x + Math.cos(f.th) * o, z = f.z - Math.sin(f.th) * o, R = (hq ? .018 : .012) + c ** 4 * .045; sets[6 + Math.floor(d * 4)].push([x, st.ground(x, z, a) + relief.at(s, o) + R * .1, z, R]); } } // the larger ones on the road, where gravel lies loose; those closer by are in gravel.js
    sets.forEach((l, k) => { const big = k < 6, cc = new Map(); for (const p of l) { const q = Math.floor(p[0] / (big ? 100 : 60)) + ',' + Math.floor(p[2] / (big ? 100 : 60)); (cc.get(q) || cc.set(q, []).get(q)).push(p); } const loose = []; for (const c of cc.values()) { if (!big) { for (const [x, y, z, R] of c) { M.compose(V.set(x, y, z), Q.setFromEuler(new T.Euler((r() - .5) * .5, r() * 6.28, (r() - .5) * .5)), Sc.set(R, R * (.8 + r() * .5), R)); loose.push({ x, z, R, m: M.toArray(), b: .7 + r() * .5 }); } continue; } c.forEach(([x, y, z, R]) => { M.compose(V.set(x, y, z), Q.setFromEuler(new T.Euler((r() - .5) * .5, r() * 6.28, (r() - .5) * .5)), Sc.set(R, R * (.8 + r() * .5), R)); stones.add(k, M, .7 + r() * .5, [.97, .92, .87]); }); } if (!big) up.push(pebbles(root, [chip(k - 5, 1), chip(k - 5, 0)], mp, loose)); });
  }
  const people = [], posts = [], tape = []; { // crowd behind tape
    for (const c of crowd) { const o0 = c.side * (W + 5.4); let prev = null; for (let k = -7; k <= 7; k++) { const i = Math.max(0, Math.min(st.N - 1, c.i + k)), p = st.beside(i, o0), y = st.ground(p[0], p[1], i); if (k % 2 == 0) { posts.push([p[0], y, p[1]]); if (prev) tape.push([prev, [p[0], y + .95, p[1]]]); prev = [p[0], y + .95, p[1]]; } }
      const mine = []; let left = 12, tries = 0; while (left > 0 && tries++ < 60) { const n = Math.min(left, 1 + Math.floor(r() * 3.6)), s = c.i + (r() - .5) * 13, i = Math.max(0, Math.min(st.N - 2, Math.floor(s))), o = W + 6.0 + r() ** 1.5 * 3; // little groups of friends
        for (let e = 0; e < n; e++) { const oo = c.side * (o + (r() - .5) * .5), al = (s - i) * 2 + (e - (n - 1) / 2) * (.62 + r() * .18), [x0, z0] = st.beside(i, oo), x = x0 + Math.sin(st.T[i]) * al, z = z0 + Math.cos(st.T[i]) * al; if (mine.some(p => (p[0] - x) ** 2 + (p[2] - z) ** 2 < .30)) continue; mine.push([x, st.ground(x, z, i), z, Math.atan2(st.X[i] - x, st.Z[i] - z) + (r() - .5) * .5 - (e - (n - 1) / 2) * c.side * .22, .95 + r() * .09, r()]); left--; } } people.push(mine); }
    up.push(buildCrowd({ root, groups: people, hq }));
    stakesAndTape(A, root, posts, tape, up, r);
  }
  // ---- arches, corner boards, timber ----
  const near = (x, z, f) => { const a = Math.floor(x / 8), b = Math.floor(z / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = hit.get(hk(a + i, b + j)); if (l) for (const h of l) f(h[0], h[1], h[2]); } };
  trackside({ env, root, lods, st, addHit, near, up, r, free: (x, z) => !cz.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 500) });
  scenery({ env, st, look, root, lods, hq, addHit, near, up, sites, crowd: crowd.map((c, i) => ({ ...c, x: cz[i][0], z: cz[i][1] })), stones }); streams({ env, st, root, lods, hq, ground: gm, rain: !!look.rain, stones, addHit }); up.push(stones.build(root, look.far || Infinity));
  { const all = fans(st, near), q = rng(st.def.seed * 43 + 1), posts = [], tape = []; for (const { tape: t } of all) if (t) { t.forEach((p, k) => { posts.push(p); if (k) tape.push([[t[k - 1][0], t[k - 1][1] + .95, t[k - 1][2]], [p[0], p[1] + .95, p[2]]]); }); } // with random numbers of their own
    up.push(buildCrowd({ root, groups: all.map(f => f.people), hq })); stakesAndTape(A, root, posts, tape, up, q); up.push(flashes(root, [...people, ...all.map(f => f.people)], look)); }
  if (look.rain) { rain({ root, up, TIME, look, hq }); if (rich(hq)) patter({ st, root, up, TIME, look, hq }); }
  if (look.bank) up.push((t, c, cam) => scene.fog.density = look.fogD * (1 + look.bank * Math.sin(cam.x * .019 + t * .04) * Math.sin(cam.z * .016 + 1)));
  const cut = look.far || Infinity;
  // Groups of the same tree or stone share their points on the chip, but each is told once where its own places are. Sharing the whole geometry too, they would tell the chip anew for every group in every picture.
  const seen = new Set(); root.traverse(o => { const g = o.geometry; if (!o.isInstancedMesh || !seen.has(g)) { seen.add(g); return; } const c = o.geometry = new g.constructor(); c.setIndex(g.index); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.groups = g.groups; c.drawRange = g.drawRange; c.boundingBox = g.boundingBox; c.boundingSphere = g.boundingSphere; if (g.isInstancedBufferGeometry) c.instanceCount = g.instanceCount; c.userData = g.userData; });
  root.traverse(o => { const m = o.material; if (m?.isMeshStandardMaterial && m.roughness >= .8 && !m.roughnessMap && !m.metalness && !('DOME' in m.defines)) m.defines.MATTE = ''; }); // see light.js
  root.updateMatrixWorld(true); root.updateMatrixWorld = () => { }; // nothing in here changes its place, so the hundreds of matrices are worked out once
  const lodList = lods.map(([m, d]) => { const s = m.boundingSphere || m.geometry.boundingSphere, md = Math.min(d, cut); return [m, s, md, md === Infinity ? Infinity : (md + s.radius) ** 2]; });
  return { root, near, skin, gravel,
    update(t, c, view, eye) { TIME.value = t; const cam = view.position; SIGHT.look(view); // view: the camera; eye: a camera that looks where it likes (watch.js), else it looks at the car
      const cx = cam.x, cy = cam.y, cz = cam.z; for (let i = 0; i < lodList.length; i++) { const e = lodList[i], m = e[0], sc = e[1].center, dx = sc.x - cx, dy = sc.y - cy, dz = sc.z - cz, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= e[3]) { m.visible = false; continue; } m.near = Math.sqrt(d2) - e[1].radius; m.visible = m.near < e[2]; } for (let i = 0; i < up.length; i++) up[i](t, c, cam, eye); veg(c, cam, eye); },
    dispose() { scene.remove(root); skin.dispose(); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); gm.dispose(); tm.dispose(); } };
}

export const stripMaterials = () => plantMaterial({ TIME, SUN, SUNC, LEAF }, A.tr, A.trn, 16, 4, 8, 2, false, false);
