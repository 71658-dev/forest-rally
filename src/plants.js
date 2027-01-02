// Trees, grass, ferns, shrubs and dead wood. Far trees are baked pictures that turn to the viewer; close ones are real
// branch-by-branch models built from the same scans. What covers the ground between them: grass.js.
import * as T from 'three';
import { track } from './loading.js';
import { W, rng } from './stage.js';
import { TREE, GROWN, SORT, hk, trees } from './forest.js';
import { inTwo, RANK } from './detail.js';
import { rich } from './pictures.js';
import { shape } from './trackside.js';
import { THIN, LINES, LEAFY, marked } from './film.js';
import { SCANS, GROWNS } from './outlines.js';
import { PRESS, PRESSED } from './under.js';
import { grass } from './grass.js';
import { litter } from './litter.js';
import { BLOW, WIND } from './wind.js';
import { SIGHT } from './sight.js';
import { fallAt } from './skin.js';
import { leafLight } from './light.js';

const ROWS = SCANS[0].length;
export const CARD = [[.79, 1.65], [.72, 1.65], [.34, 1.2], [.87, .96], [.61, 1.06], [.92, 1.62], [.40, .70], [.46, .60], [.72, .92], [.95, .80]]; // dry, mixed, low, shrub, nettle, tall, bilberry, heather, bracken, seeding grass
const BUSH = [[1.75, 1.75], [1.65, 2.2], [.95, 1.55], [1.25, 1.75]]; // juniper, willow, dwarf birch, bare twigs
const SCAN = 0, TREES = 1, BUSHES = 2; // where a picture comes from
const cam = { value: new T.Vector3() }, FAR_OFF = 72, reach = hq => hq ? 72 : rich() ? 24 : 0; // metres from the camera within which trees are the near models
let lean = 0; // metres behind the camera that come into view when it looks down from above
const gap = { value: FAR_OFF }; // metres that every tree seems farther off, for the change to its near model: as long as the pictures of the near models are missing, none is near enough
let X = null; const got = {};

export async function loadPlants(hq) { // extra files: close-up trees (not for phones in smooth quality), ferns and dead wood
  const close = reach(hq) > 0;
  const js = u => got[u] ||= track(u, fetch(u).then(r => r.json()));
  const tx = (u, srgb, an, alpha) => got[u] ||= inTwo(u, i => { const t = new T.Texture(i); t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = an; t.needsUpdate = true; return t; }, !!alpha, RANK.near, !u.startsWith('near'));
  const [props, pj, near, nearN, nj, near2, near2N, nj2] = await Promise.all([tx('props.webp', true, 4, true), js('props.json'), ...(close ? [tx('near.webp', true, 4, true), tx('near_n.webp', false, 2), js('near.json'), tx('near2.webp', true, 4, true), tx('near2_n.webp', false, 2), js('near2.json')] : [])]);
  if (close && gap.value === FAR_OFF) { const ts = [near, nearN, near2, near2N]; if (ts.every(t => t.userData.whole)) gap.value = 0; else Promise.all(ts.map(t => t.userData.full)).then(nearer); }
  return X = Object.assign(X || {}, { props, pj }, close && { near, nearN, nj, near2, near2N, nj2 });
}

// The near models take over from the car outwards, within three seconds, so that no tree changes at once.
function nearer() { let last = 0; const step = now => { gap.value = Math.max(0, gap.value - Math.min(.1, last ? (now - last) / 1000 : 0) * 24); last = now; if (gap.value > 0) requestAnimationFrame(step); }; if (gap.value === FAR_OFF) requestAnimationFrame(step); }

// Coverage from alpha must not reach the canvas's own alpha, or the page behind it shines through as pale specks.
const solid = m => { m.alphaToCoverage = true; m.blending = T.CustomBlending; m.blendSrc = T.OneFactor; m.blendDst = T.ZeroFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; return marked(m); };
const DITH = 'float dth(){ return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); }\n';
// Another dress is for the leaves only, not for the bark: which is which, the colours of the picture tell. barkOf: how, for a kind of tree; vM and vTint hand it over.
const TINT = `const vec3 SO[6]=vec3[6](vec3(0.),${SORT.slice(1).map(a => `vec3(${a[0].map(x => x.toFixed(2))})`)});
  vec3 tintOf(float v,float so){ return so>.5?SO[int(so+.5)]*mix(vec3(1.06,.92,1.),vec3(.95,1.06,1.),v):mix(vec3(1.10,.98,.84),vec3(.90,1.03,1.08),v); } // v: no two trees are the same green
  vec2 barkOf(float k){ return k>6.5?vec2(5.,-1.25):vec2(-8.3333,.5); }\n`, CLOTHED = 'float other=vM.y<0.?pc.b:pc.g, skin=clamp((pc.r-other)/(pc.r+other+.001)*vM.x+vM.y,0.,1.); vec3 col=pc.rgb*mix(vec3(vK),vTint.rgb,skin*skin*(3.-2.*skin));';
// A crown as a whole has a lit side, a shaded side and a dark underside. n: from the middle of the crown outwards, up: height in the tree.
const CROWN = `float crownSun(vec3 n,vec3 sun,float up){ return mix(.42,1.34,smoothstep(-.55,.75,dot(n,sun)))*(.70+.30*smoothstep(.30,.75,up)); }
  float crownSky(vec3 n,float up){ return (.86+.30*smoothstep(-.6,.8,n.y))*mix(.80,1.10,smoothstep(.25,.95,up)); }
`;
// The picture of a far tree is one even patch once it is small, while a real crown is a heap of boughs, each with a bright and a dark side and gaps between them.
// What is finer than a point of the screen would flicker as the car drives; the smaller versions of the picture no longer have it.
// Noise is read from a small picture, which costs a fifth of working it out. Green: soft spots between 0 and 1, 64 across the picture. Red: a heap of boughs, large ones and in them smaller ones.
const NOISE = { value: null }, SPOTS = 64, HEAPS = [[16, 16], [44, 39]], NS = 256;
function noise() {
  const q = rng(4711), at = (n, m) => { const h = Float32Array.from({ length: n * m }, q), s = t => t * t * (3 - 2 * t); return (x, y) => { const a = x * n / NS, b = y * m / NS, i = Math.floor(a), j = Math.floor(b), u = s(a - i), v = s(b - j), i1 = (i + 1) % n, j1 = (j + 1) % m; return (h[j * n + i] * (1 - u) + h[j * n + i1] * u) * (1 - v) + (h[j1 * n + i] * (1 - u) + h[j1 * n + i1] * u) * v; }; };
  const big = at(...HEAPS[0]), small = at(...HEAPS[1]), spot = at(SPOTS, SPOTS), d = new Uint8Array(NS * NS * 2); for (let y = 0, o = 0; y < NS; y++) for (let x = 0; x < NS; x++) { d[o++] = (big(x, y) * .52 + small(x, y) * .48) * 255 + .5; d[o++] = spot(x, y) * 255 + .5; }
  const t = new T.DataTexture(d, NS, NS, T.RGFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const QN = `uniform sampler2D tZ; float qn(vec2 p){ return textureLod(tZ,p*${(1 / SPOTS).toFixed(6)},0.).g; }\n`;
// vAt: metres across and up in the crown; vLump: how much such heaps show (1 for broad crowns, less for conifers, whose picture already has its tiers), which smaller version of the noise is read,
// and how much of single leaves is left at that distance. ha: height of the heap, from 0 in the gaps to 1; hy: how much the spot looks towards the sun, from -1 to 1. one: single leaves, which the small picture has lost.
const HEAP = `const vec2 HK=vec2(1.05,1.9)/${HEAPS[0][0]}.;\n`, LUMPS = `float tall=vLump.x*smoothstep(.10,.30,vY), ha=textureLod(tZ,vAt*HK,vLump.y).r, hy=clamp((ha-textureLod(tZ,(vAt+vec2(vSide.x,uSun.y+.55)*.22)*HK,vLump.y).r)*2.4,-1.,1.), one=vLump.z>0.?(qn(vAt*13.)-.5)*vLump.z:0.;
  pc.a*=mix(1.,smoothstep(.16,.34,ha+one*.30+.10*(1.-abs(vQ.x))),tall);`;
// Changing from the far picture to the near model: one bunch of needles after another, about a hand to an arm wide. Part of the
// samples of each pixel instead shows as a pattern of dots against a bright sky. kf: how far along that is, p: metres across and up
const BUNCHES = 'float bunches(vec2 p,float kf){ return smoothstep(0.,.12,kf*.9-.02-smoothstep(.12,.88,qn(p*2.6)*.6+qn(p*7.+9.)*.4)*.78); }\n';

// Most of a card is empty, and that is known once its picture has been read: all that follows can only thin it out further. None of it is worked out there.
// Discarding a spot does not keep all graphics chips from working out its light all the same, so the work is ended there by hand. What is read after that has to name its level of detail:
// a chip finds that by comparing neighbours, which may have ended here. And what compares neighbours by itself has to come before.
// Of what is left, a leaf that is finer than a point of the screen shows in as many of its samples as it covers, or in fine quality in as many pictures (THIN). Cut off at one half it would be either a solid block or gone.
const GONE = '{ discard; return; }', SIFT = `if(uJit.x<=0.) pc.a=min(1.,pc.a+(dth()-.5)*.24); diffuseColor.a=pc.a; ${THIN.replace('discard;', GONE)}`;
// From LEAST on, a leaf of a far tree shows in a part of the samples or pictures, and from MOST on in all of them. Smooth quality keeps the two close together: each point that a tree covers
// in part has to be worked out again for every tree behind it.
const LEAST = '(uJit.x>0.?.10:.30)', MOST = '(uJit.x>0.?.80:.55)';

// The light that a plant gives back. For its corners: LIT; for each spot: what the sun (sunl), the sky (sky) and the headlights (lamp) give there.
// Sunlight that comes through the needles from behind: yellower than what they throw back, strongest where little stands before the sun. vTint.a: how much, by the way one looks.
const BACKLIT = way => `{ float b=max(dot(${way},uSun),0.); vTint.a=.12*b+.26*b*b*b*b*b; }`, THROUGH = 'mix(vec3(1.),vec3(1.16,1.08,.62),leaf)*(vTint.a*(.25+.75*o2)*leaf)', GREEN = 'float leaf=smoothstep(-.02,.06,col.g-col.b);';
// Sunlight that the road and the open ground throw back up: warm, strongest low on the trunks and on what looks down or sideways. h: metres above the ground.
const LOW = h => `(.16+.84*exp(-max(${h},0.)*.13))`, BOUNCE = low => `vec3(.270,.246,.172)*((.62-.38*nw.y)*${low}*(.45+.55*o2))`;

// wideAt: a tree that is wider than high has its 8 directions in two rows of 4 wide pictures, in the place where the others have 8 narrow ones (tools/blender/far.py)
// outline: only the part of the card is drawn in which the pictures of this kind show anything (tools/outlines.py), and two points more for their blurred edges. In shadow maps it is the whole card.
// slope: small plants, whose foot follows the ground where it is not level, while above they turn half-way back to the light. iN: how fast the ground climbs to the east and to the south
const VERT = (cols, rows, views, per, wideAt = -1, outline = null, slope = false) => `
  attribute vec4 iP; attribute vec4 iS;${slope ? ' attribute vec2 iN;' : ''} varying vec4 vT; varying float vF; varying float vK; varying float vY; varying float vH; varying vec2 vQ; vec3 vR,vD; float vFar,vKd,vSo; uniform float uT; uniform vec3 uCam; ${WIND}${outline ? ` uniform float uLines;\n  const vec3 OL[${outline.length * ROWS}]=vec3[${outline.length * ROWS}](${outline.flat().map(p => `vec3(${p.map(x => x.toFixed(3))})`)});` : ''}
  float v0(float r,float i,float y){ return 1.-(r+.5*(floor(i/4.+.01)+1.-y))/${rows}.; }
  void plant(out vec3 p){ mat3 vm=mat3(viewMatrix); vec3 cam=-(transpose(vm)*viewMatrix[3].xyz); vec3 to=projectionMatrix[2][3]==-1.?cam-iP.xyz:vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); vec2 d=normalize(to.xz+vec2(1e-5,0.)), at=vec2(position.x+.5,position.y);${outline ? ` { vec3 o=OL[int(mod(iS.z,10.)+.5)*${ROWS}+int(position.y+.5)]; float e=projectionMatrix[2][3]==-1.?4.*length(to.xz)/(projectionMatrix[1][1]*uLines):1e4; at=vec2(position.x<0.?max(0.,o.y-e/iS.y):min(1.,o.z+e/iS.y),position.y>${ROWS - 1.5}?min(1.,o.x+e/iS.x):o.x); }` : ''}
    vD=vec3(d.x,0.,d.y); vR=vec3(d.y,0.,-d.x); float a=(atan(d.x,d.y)-iP.w)/6.2831853*${views}.; a=mod(a,${views}.); float i0=floor(a), i1=mod(i0+1.,${views}.); vF=smoothstep(.3,.7,a-i0);
    float s=mod(iS.z,10.), b=mod(s,${per}.)*${views}., r=floor(s/${per}.+.001); vec2 q=vec2(mix(.012,.988,at.x),mix(.004,.996,at.y)); float v=1.-(r+1.-q.y)/${rows}.; vT=vec4((b+i0+q.x)/${cols}.,v,(b+i1+q.x)/${cols}.,v);${wideAt < 0 ? '' : ` if(s>${wideAt - .5}&&s<${wideAt + .5}) vT=vec4((b+(mod(i0,4.)+q.x)*2.)/${cols}.,v0(r,i0,q.y),(b+(mod(i1,4.)+q.x)*2.)/${cols}.,v0(r,i1,q.y));`} vK=iS.w; vY=at.y; vKd=s; vSo=floor(iS.z*.1+.01); vH=iS.x; vFar=distance(uCam.xz,iP.xz); vQ=vec2(at.x*2.-1.,(at.x-.5)*iS.y);
    p=iP.xyz+vR*(at.x-.5)*iS.y+vec3(0.,at.y*iS.x${slope ? '+dot(iN,vR.xz)*(at.x-.5)*iS.y*(1.-.5*at.y)' : ''},0.);${slope ? '' : ' if(projectionMatrix[2][3]==-1.) p.xz+=sway(iP.xz,iS.x,at.y); /* not in the maps of shadows, which are seldom drawn */'} }`;
const FRAG = 'varying vec4 vT; varying float vF; uniform sampler2D tC; uniform float uSoft;\n'; // uSoft: levels of detail that a new picture still holds back, see squeeze.js
// Trees go from one direction to the next bunch by bunch. Both pictures over each other would show every bough twice, all of it blurred.
const ONE = (fine, low, more = '.20') => `vec2 at1=vF<=0.?vT.xy:vF>=1.?vT.zw:mix(vT.xy,vT.zw,step(qn(vec2(vQ.y*${low ? '5.' : '1.3'}+vK*61.,vY*vH*${low ? '3.' : '2.1'}))*.6+.2,vF)); vec2 ts=vec2(textureSize(tC,0)), dx1=dFdx(vT.xy), dy1=dFdy(vT.xy), ddx=dx1*ts, ddy=dy1*ts; float lod=max(0.,.5*log2(max(dot(ddx,ddx),dot(ddy,ddy)))-uSoft+uJit.z); vec4 pc=${fine ? 'textureGrad(tC,at1,dx1*exp2(uJit.z),dy1*exp2(uJit.z))' : 'textureLod(tC,at1,lod)'}; pc.a=min(1.,pc.a*(1.+lod*${more}));`;
const HUE = 'mix(vec3(1.10,.98,.84),vec3(.90,1.03,1.08),fract(iS.w*37.))'; // the grown ones have their own colours; no two are quite the same
// one upright card each, which turns to the viewer and shows the baked picture for that direction
export function plantMaterial(env, tC, tQ, cols, rows, views, per, sway, near, from = SCAN) {
  const u = { tC: { value: tC }, tQ: { value: tQ }, uSoft: tC.userData.soft ||= { value: 0 }, uT: env.TIME, uBlow: BLOW, uSun: env.SUN, uSunC: env.SUNC, uLeaf: env.LEAF, uCam: cam, uGap: gap, tZ: NOISE, uLines: LINES }, outline = sway ? null : from === SCAN ? SCANS : GROWNS, V = (sway ? PRESSED : '') + VERT(cols, rows, views, per, from === SCAN && !sway ? 7 : -1, outline, sway), spot = `vec3 pp; plant(pp); vec3 transformed=pp;${sway ? 'transformed.y=mix(iP.y,transformed.y,stands(iP.xz)); transformed.xz+=(wind(iP.xz)*(.13+.06*sin(uT*3.3+iP.x*1.7+iP.z))+vec2(sin(uT*1.9+iP.x*.7+iP.z*.4),cos(uT*1.5+iP.x*.5))*.045)*uv.y*uv.y*iS.x;' : ''}`;
  const mv = spot + (near ? `if(vFar<${(near - near * .27).toFixed(1)}) transformed=vec3(0.);` : ''); // a near tree stands there instead: no need to find that out spot by spot
  const shrub = from === BUSHES; NOISE.value ||= noise(); const m = solid(new T.MeshLambertMaterial({ alphaTest: .42, side: T.DoubleSide })); m.userData.cut = !!outline;
  if (sway) Object.assign(u, PRESS);
  // What is the same for all of a plant is worked out for its corners. vTint: its colour, and how much light comes through it from behind; vHay: the part of its colour that only goes by how bright the picture is;
  // vSide: how much its right side and its front look towards the sun, and how much of that the clouds let through
  const OWN = `varying vec4 vTint; varying vec3 vSide; varying vec2 vDir; ${sway ? 'varying vec3 vHay;' : `varying vec3 vLump; varying vec2 vAt,vM; varying float vKf;`}\n`;
  const corner = `vDir=vD.xz; vSide=vec3(dot(vR,uSun),dot(vD,uSun),clear_()*uLeaf); ${sway ? `vTint.a=pow(max(-vSide.y,0.),2.5); vHay=vec3(0.); ${shrub ? `vTint.rgb=${HUE}*iS.w;` : `{ float own=iS.w, dry=fract(own*37.); dry*=.50*dry; // no two clumps are equally dry
      if(vKd>5.5&&vKd<7.5) vQ.x*=1.5; /* bilberry and heather are thick down to the ground: there they end in a round foot, not along a line */
      if(vKd>5.5) vTint.rgb=vec3(own); else if(own>1.5){ own-=2.; vTint.rgb=vec3(0.); vHay=mix(vec3(2.3,.92,.46),vec3(2.2,1.45,.55),smoothstep(.75,1.1,own))*own; } /* 2 and up: autumn colours */ else { vec3 h=mix(vec3(1.06,.98,.90),vec3(.94,1.03,1.02),fract(own*91.))*own; vTint.rgb=h*(1.-dry); vHay=h*dry*vec3(1.62,1.32,.62); } }`}`
    : `vTint.rgb=${from ? HUE : 'tintOf(fract(iS.w*37.),vSo)'}*iS.w; vM=barkOf(vKd); ${BACKLIT('-vD')} vKf=${near ? `vFar<${(near - near * .03).toFixed(1)}?smoothstep(${(near - near * .27).toFixed(1)},${(near - near * .17).toFixed(1)},vFar):` : ''}1.;
      { float point=2.*(projectionMatrix[2][3]==-1.?-mvPosition.z:1.)/(projectionMatrix[1][1]*uLines); /* metres across one point of the screen */ vAt=vec2(vQ.y,vY*vH)+fract(iS.w*53.)*90.; vLump=vec3(${from ? 'vKd>.5&&vKd<1.5||vKd>2.5?1.:.25' : 'vKd>6.5?.45:.25'},log2(max(point*${(NS * 1.4 / HEAPS[0][0]).toFixed(1)},1.)),1.-smoothstep(.02,.06,point)); }`}`;
  const NORMAL = `vec3 nq=textureLod(tQ,at1,lod+.6).rgb; vec2 nn=nq.rg*2.-1.; float front=sqrt(max(.05,1.-dot(nn,nn))); vec3 nw=normalize(vec3(vDir.y*nn.x+vDir.x*front,nn.y+${sway ? '.9' : '.22'},vDir.y*front-vDir.x*nn.x)+uSun*.25);`;
  const light = sway ? `${NORMAL} float o2=smoothstep(.02,.85,nq.b)*mix(.55,1.,vY), lit=sunOn(), much=.22+1.05*o2; vec3 lamp=lampsOn(nw,-vViewPosition)*col*RECIPROCAL_PI; // in the headlights grass is bright, not white
      reflectedLight.directDiffuse=col*(directionalLights[0].color*(RECIPROCAL_PI*max(dot(nw,SUNWARD),0.)*lit*vSide.z*much)+uSunC*(vTint.a*o2*lit*.40)+skies(nw)*(RECIPROCAL_PI*(.34+.76*o2)*SHADED(nw)))+lamp*(much/(1.+max(0.,dot(lamp,vec3(.3,.6,.1))-.2)*3.));`
    : `${NORMAL} ${GREEN} float o2=smoothstep(.02,.85,nq.b), up=vY*vH, dip=smoothstep(.22,.72,ha);
      // The crown as a whole, see CROWN: here from the middle of the card to its sides. The crowns catch the low sun, the trunks stand in each other's shade
      float round2=max(.04,1.-vQ.x*vQ.x), rise=(vY-.62)*2.2, k=inversesqrt(1.21*vQ.x*vQ.x+.64*round2+rise*rise), much=vSide.z*mix(.30,1.,smoothstep(.12,.85,up/15.))*mix(.42,1.34,smoothstep(-.55,.75,(1.1*vQ.x*vSide.x+.8*sqrt(round2)*vSide.y+rise*uSun.y)*k))*(.70+.30*smoothstep(.30,.75,vY)), open_=(.86+.30*smoothstep(-.6,.8,rise*k))*mix(.80,1.10,smoothstep(.25,.95,vY));
      reflectedLight.directDiffuse=col*((directionalLights[0].color*(RECIPROCAL_PI*max(dot(nw,SUNWARD),0.)*much*(.05+.68*o2*o2))+lampsOn(nw,-vViewPosition)*(RECIPROCAL_PI*(.10+.60*o2))+uSunC*${THROUGH})*mix(1.,(.45+.80*dip)*(1.+hy*.75),vLump.x)
        +(skies(nw)*(RECIPROCAL_PI*(.40+o2)*open_*SHADED(nw))+uSunC*${BOUNCE(LOW('up') + '*FOOTLIGHT')})*mix(1.,.58+.62*dip,vLump.x));`;
  const look = (sway ? ONE(near === reach(true), sway) : `bool airy=vLump.x>.4; /* birch, aspen and rowan stay loose at any distance, see nearTrees */ ${ONE(near === reach(true), sway, '(airy?0.:.20)')} float least=airy?.08:${LEAST}, most=airy?.92:${MOST};`) + (shrub ? `if(pc.a<.04) ${GONE} float jag=dth(); pc.a*=smoothstep(-.02,.07,vY+jag*.08-.05); if(pc.a<.04) ${GONE} ${SIFT} vec3 col=pc.rgb*vTint.rgb*smoothstep(-.05,.30,vY+jag*.10-.05);`
    : sway ? `if(pc.a<.04) ${GONE} float foot=vY-.20*vQ.x*vQ.x+(qn(vec2(vQ.y*11.+vK*31.,vY*4.))-.5)*.17; /* not cut off along a line */ pc.a*=smoothstep(-.02,.12,foot); if(pc.a<.04) ${GONE} ${SIFT} vec3 col=(pc.rgb*vTint.rgb+dot(pc.rgb,vec3(.3,.6,.1))*vHay)*mix(vec3(.42,.38,.30),vec3(1.),smoothstep(.0,.30,foot));`
    : `if(pc.a<=least) ${GONE} ${LUMPS} ${near ? 'if(vKf<1.) pc.a*=bunches(vec2(vQ.y+vK*40.,vY*vH),vKf);' : ''} pc.a=smoothstep(least,most,pc.a); if(pc.a<.04) ${GONE} ${SIFT} ${from ? 'vec3 col=pc.rgb*vTint.rgb;' : CLOTHED} col*=mix(vec3(1.),mix(vec3(.80,.98,.94),vec3(1.10,1.01,.94),smoothstep(.25,.75,ha))*(1.+one*.50),tall);`);
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun; uniform float uLeaf; ' + OWN + (sway ? '' : TINT) + (near ? 'uniform float uGap;' + V.replace('vFar=distance(uCam.xz,iP.xz)', 'vFar=distance(uCam.xz,iP.xz)+uGap') : V)).replace('#include <begin_vertex>', mv);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG + 'varying float vK,vY,vH; varying vec2 vQ; uniform sampler2D tQ; uniform vec3 uSun,uSunC;\n' + OWN + DITH + QN + (sway ? '' : HEAP + BUNCHES)).replace('#include <map_fragment>', look).replace('#include <alphatest_fragment>', '').replace('#include <normal_fragment_begin>', '').replace('#include <normal_fragment_maps>', '').replace('#include <dithering_fragment>', LEAFY); leafLight(s, corner, light); };
  const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); d.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V).replace('#include <begin_vertex>', spot); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <map_fragment>', 'vec2 q=vF<.5?vT.xy:vT.zw, e=fwidth(q)*vec2(textureSize(tC,0)); float lod=max(0.,log2(max(e.x,e.y))-uSoft); if(textureLod(tC,q,lod).a*(1.+lod*.20)<.42) discard;'); };
  m.customProgramCacheKey = () => 'plant' + cols + sway + near + from; d.customProgramCacheKey = () => 'plantd' + cols + rows + !!outline; return [m, d];
}
// The same in rows from the ground up, for outlines: x is the side, y the number of the row.
const TALL = () => { const g = new T.InstancedBufferGeometry(), r = Array.from({ length: ROWS }, (_, i) => i); g.setAttribute('position', new T.Float32BufferAttribute(r.flatMap(i => [-.5, i, 0, .5, i, 0]), 3)); g.setAttribute('normal', new T.Float32BufferAttribute(r.flatMap(() => [0, 0, 1, 0, 0, 1]), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(r.flatMap(i => [0, i / (ROWS - 1), 1, i / (ROWS - 1)]), 2)); g.setIndex(r.slice(1).flatMap(i => [2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i])); return g; };
const QUAD = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
export function plants(list, mats, shadow) { // list of [x,y,z,yaw,h,w,kind,tint,_,sort,slope to the east,slope to the south]
  const g = mats[0].userData.cut ? TALL() : QUAD(), n = list.length, P = new Float32Array(n * 4), S = new Float32Array(n * 4), bx = new T.Box3(), v = new T.Vector3(); list.forEach((l, i) => { P.set(l.slice(0, 4), i * 4); S.set(l.slice(4, 8), i * 4); S[i * 4 + 2] += (l[9] || 0) * 10; bx.expandByPoint(v.set(l[0], l[1], l[2])); bx.expandByPoint(v.set(l[0], l[1] + l[4], l[2])); });
  g.setAttribute('iP', new T.InstancedBufferAttribute(P, 4)); g.setAttribute('iS', new T.InstancedBufferAttribute(S, 4)); if (list.some(l => l[10] || l[11])) g.setAttribute('iN', new T.InstancedBufferAttribute(Float32Array.from(list.flatMap(l => [l[10] || 0, l[11] || 0])), 2)); g.instanceCount = n; g.boundingSphere = bx.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += 5; const m = new T.Mesh(g, mats[0]); m.customDepthMaterial = mats[1]; m.castShadow = shadow; m.boundingSphere = g.boundingSphere; return m;
}

// Keeps the trees within each mesh in order, the nearest first, so that hidden ones cost little: one mesh per picture.
function tidy(ms) {
  let cap = 0; for (const m of ms) { const { iP, iS } = m.geometry.attributes; iP.setUsage(T.DynamicDrawUsage); iS.setUsage(T.DynamicDrawUsage); cap = Math.max(cap, iP.count); }
  let k = 0; const P = new Float32Array(cap * 4), S = new Float32Array(cap * 4), D = new Float32Array(cap), ord = [];
  return c => { for (let q = 0; q < ms.length; q++) { const m = ms[k = (k + 1) % ms.length], w = m.userData.sorted ||= { x: 1e9, z: 0 }; if (!m.visible || m.near > 120 || Math.hypot(c.x - w.x, c.z - w.z) < 6) continue; w.x = c.x; w.z = c.z;
    const { iP, iS } = m.geometry.attributes, p = iP.array, s = iS.array, n = iP.count; ord.length = n;
    for (let i = 0; i < n; i++) { const i4 = i * 4, dx = p[i4] - c.x, dz = p[i4 + 2] - c.z; D[i] = dx * dx + dz * dz; ord[i] = i; }
    ord.sort((a, b) => D[a] - D[b]); P.set(p); S.set(s);
    for (let i = 0; i < n; i++) { const dst = i * 4, src = ord[i] * 4; p[dst] = P[src]; p[dst + 1] = P[src + 1]; p[dst + 2] = P[src + 2]; p[dst + 3] = P[src + 3]; s[dst] = S[src]; s[dst + 1] = S[src + 1]; s[dst + 2] = S[src + 2]; s[dst + 3] = S[src + 3]; }
    iP.needsUpdate = iS.needsUpdate = true; return; } };
}

// ---- close-up trees ----
// In a wood most of what stands within reach is hidden by something nearer, and the chip only knows that if the nearer thing was drawn before. So all trees that share a picture are drawn together, from the nearest bough to the farthest,
// which saves almost half of the work. A tree falls into groups of GROUP boughs for that, and for each of DIRS directions that it is seen from it has a list of them from front to back. A table in a texture holds the boughs and the lists, and the chip looks up there what to draw.
const V3 = (x, y, z) => new T.Vector3(x, y, z), GROUP = 40, DIRS = 8, WIDE = 256;
function boughs(data) { // the table: three texels for each bough, then the lists. Returns it and, for each tree and direction, where its groups begin and how far in front of the trunk they are
  const all = data.k.flatMap(d => d.c), none = all.length * 3, groups = data.k.map(d => Math.ceil(d.c.length / GROUP)); let at = (none + 3) * 4, from = 0; const t = new Float32Array(Math.ceil((at + groups.reduce((a, b) => a + b) * DIRS * GROUP) / WIDE / 4) * WIDE * 4);
  all.forEach((c, i) => t.set([c[0], c[1], c[2], c[9] + c[10] * 4096, c[3], c[4], c[5], c[11] + c[12] * 4096, c[6], c[7], c[8]], i * 12)); // middle and corner of its picture, half its width and the picture's size, half its height
  const lists = data.k.map(({ c }, k) => { const l = Array.from({ length: DIRS }, (_, d) => { const a = (d + .5) / DIRS * 2 * Math.PI, far = c.map(e => e[0] * Math.sin(a) + e[2] * Math.cos(a)), order = c.map((_, i) => i).sort((i, j) => far[j] - far[i]);
    return Array.from({ length: groups[k] }, (_, g) => { const some = order.slice(g * GROUP, g * GROUP + GROUP), begin = at; for (let e = 0; e < GROUP; e++) t[at++] = e < some.length ? (from + some[e]) * 3 : none; return [begin, some.reduce((a, i) => a + far[i], 0) / some.length]; }); }); from += c.length; return l; });
  const map = new T.DataTexture(t, WIDE, t.length / WIDE / 4, T.RGBAFormat, T.FloatType); map.needsUpdate = true; return { map, lists };
}
const QUADS = Array.from({ length: GROUP }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)).flat();
function stems(def, AW, AH, g) {
  const P = [], R = [], U = [], V = [], I = [], pt = (p, r, u, a, b) => { P.push(...p); R.push(...r); U.push(...u); V.push(a / AW, b / AH); return P.length / 3 - 1; };
  for (const st of def.s || []) { const [x, y, w, h] = def.b, n = st[0][3] > .1 ? 10 : st[0][3] > .04 ? 7 : 4, first = P.length / 3; let far = 0; /* stems: points with a radius; the bark picture is 4 m high and turns back at its ends */
    st.forEach(([a, b, c, r], j) => { if (j) far += Math.hypot(a - st[j - 1][0], b - st[j - 1][1], c - st[j - 1][2]); const o = st[Math.max(0, j - 1)], q = st[Math.min(st.length - 1, j + 1)], d = V3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), s = V3(0, 0, 1).cross(d).normalize(), t = d.clone().cross(s), v = Math.abs((far / 4 + 1) % 2 - 1);
      for (let k = 0; k <= n; k++) { const e = k / n * 6.2831853, u = Math.cos(e), z = Math.sin(e); pt([a + (s.x * u + t.x * z) * r, b - (j ? 0 : .15) + (s.y * u + t.y * z) * r, c + (s.z * u + t.z * z) * r], [t.x * u - s.x * z, t.y * u - s.y * z, t.z * u - s.z * z], d.toArray(), x + 1 + (w - 2) * k / n, y + 1 + (h - 2) * v); if (j && k) { const m = first + j * (n + 1) + k, l = m - n - 1; I.push(l - 1, l, m, l - 1, m, m - 1); } } }); }
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new T.Float32BufferAttribute(R, 3)); g.setAttribute('aU', new T.Float32BufferAttribute(U, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I);
}
// A mesh that is drawn many times, with nine numbers for each: place and turn, width, height, kind and shade, and where its list of boughs begins (-1: a stem). dress: gives a new geometry its points. room: says how many there are, makes room for them, and returns the numbers to fill in
function copies(root, m, order, dress) {
  const q = new T.Mesh(new T.BufferGeometry(), m); let b = null; q.frustumCulled = false; q.renderOrder = order; root.add(q);
  q.room = n => { if (!b || n > b.count) { const g = new T.InstancedBufferGeometry(); dress(g); b = new T.InstancedInterleavedBuffer(new Float32Array(Math.ceil(n * 1.4 + 40) * 9), 9); b.setUsage(T.DynamicDrawUsage); g.setAttribute('iP', new T.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iS', new T.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('iB', new T.InterleavedBufferAttribute(b, 1, 8)); q.geometry.dispose(); q.geometry = g; }
    q.geometry.instanceCount = n; q.visible = n > 0; if (n > 0) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 9); b.needsUpdate = true; } return b.array; };
  q.room(0); return q;
}
function nearTrees(env, list, root, grown, near) {
  const SIZE = grown ? GROWN : TREE, data = grown ? X.nj2 : X.nj, { map, lists } = boughs(data), u = { tB: { value: map }, tC: { value: grown ? X.near2 : X.near }, tQ: { value: grown ? X.near2N : X.nearN }, tZ: NOISE, uSun: env.SUN, uSunC: env.SUNC, uLeaf: env.LEAF, uCam: cam, uT: env.TIME, uBlow: BLOW, uGap: gap }, m = solid(new T.MeshLambertMaterial({ alphaTest: .40, side: T.DoubleSide }));
  // vL: how much of the sun, of the sky, of the gaps in a bough's own picture, which knows nothing of the rest of the tree, and of the light from the ground reaches this part of the crown. vKf: how complete the near tree is: wholly before the far picture goes
  const OWN = 'varying vec4 vL,vTint; varying vec3 vR,vU,vN; varying vec2 vV,vM,vBunch; varying float vK,vKf;\n', crowns = k => `float[${SIZE.length}](${SIZE.map(k)})[int(kind+.5)]`;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR,aU; attribute vec4 iP,iS; attribute float iB; uniform highp sampler2D tB; vec4 look(int i){ return texelFetch(tB,ivec2(i&255,i>>8),0); } uniform vec3 uCam,uSun; uniform float uT,uGap,uLeaf; vec3 vC,vW; ' + OWN + WIND + TINT + CROWN).replace('#include <begin_vertex>', `float cy=cos(iP.w), sy=sin(iP.w), kind=mod(iS.z,10.); mat3 ry=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy); vec3 at=position, wide=aR, high=aU; vV=uv; bool bough=iB>=0.;
        if(bough){ int e=int(iB)+(gl_VertexID>>2), c=int(look(e>>2)[e&3]); vec4 o=look(c), r=look(c+1), u=look(c+2); vec2 k=vec2((gl_VertexID+1)&2,gl_VertexID&2)-1.; ivec2 from=ivec2(o.w,r.w); at=o.xyz+r.xyz*k.x+u.xyz*k.y; wide=r.xyz*inversesqrt(max(dot(r.xyz,r.xyz),1e-9)); high=u.xyz*inversesqrt(max(dot(u.xyz,u.xyz),1e-9)); vV=(vec2(from.x&4095,from.x>>12)+vec2(from.y&4095,from.y>>12)*vec2(k.x*.5+.5,.5-k.y*.5))/vec2(${data.w}.,${data.h}.); }
        vR=ry*wide; vU=ry*high; vK=iS.w; vKf=1.-smoothstep(${(near - near * .15).toFixed(1)},${(near - near * .05).toFixed(1)},distance(uCam.xz,iP.xz)+uGap); vec3 sz=vec3(iS.y,iS.x,iS.y), transformed=ry*at*sz; float rr=length(at.xz); vC=(ry*at)/${crowns(t => t[0].toFixed(2))}; vC.xz*=${crowns(t => (t[0] / t[1] * 2).toFixed(3))}; /* place in the crown: 1 is its edge, height from 0 to 1 */
        { float lively=.3+1.5*length(wind(iP.xz)); transformed+=vec3(sin(uT*2.1+iP.x+at.y*.9+at.z*.7),1.3*sin(uT*2.6+iP.z+at.x*.9-at.z*.6),cos(uT*1.8+iP.z+at.x*.8))*.013*rr*lively; /* the boughs */ transformed.xz+=sway(iP.xz,at.y*iS.x/max(vC.y,.01),vC.y); } transformed+=iP.xyz; vW=transformed; if(vKf<=0.) transformed=vec3(0.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tC,tQ; uniform vec3 uSun,uSunC;\n' + OWN + QN + BUNCHES).replace('#include <alphatest_fragment>', '').replace('#include <normal_fragment_begin>', '').replace('#include <normal_fragment_maps>', '').replace('#include <dithering_fragment>', LEAFY)
      .replace('#include <map_fragment>', `vec4 pc=texture2D(tC,vV,uJit.z); vec2 ts=vec2(textureSize(tC,0)), ddx=dFdx(vV)*ts, ddy=dFdy(vV)*ts; float lod=max(0.,.5*log2(max(dot(ddx,ddx),dot(ddy,ddy)))+uJit.z); 
        // A twig that is thinner than a point on the screen covers a part of it. A hard limit would make it either as wide as the point, and the whole branch one solid leaf, or nothing at all.
        // The leaves of birch, aspen and rowan let as much light through as they do in the picture (airy), and their crowns stay loose. Needles stand denser than one layer of them shows.
        float airy=${grown ? 'vM.x' : 'step(vM.y,0.)'}, small=smoothstep(.2,1.2,lod); pc.a=min(1.,pc.a*(1.+lod*.08*(1.-airy))); float thin=mix(.5*fwidth(pc.a),mix(.36,.47,airy),small), mid=.40+.02*small+.08*small*airy, least=max(.03,mid-thin); if(pc.a<=least) ${GONE} if(vKf<1.) pc.a*=bunches(vBunch,vKf); pc.a=smoothstep(least,mid+max(thin,.02),pc.a); if(pc.a<.02) ${GONE} diffuseColor.a=pc.a; ${THIN.replace('discard;', GONE)} ${grown ? 'vec3 col=pc.rgb*vTint.rgb;' : CLOTHED}`);
    leafLight(s, `{ vec3 way=normalize(vW-uCam), cn=normalize(vec3(vC.x,(vC.y-.62)*2.2,vC.z)); float up=at.y*iS.x; vN=cross(vR,vU); if(bough&&dot(vN,way)>0.) vN=-vN; /* boughs are seen from both sides, stems from outside only */ vTint.rgb=${grown ? HUE : 'tintOf(fract(iS.w*37.),floor(iS.z*.1+.01))'}*iS.w; vM=${grown ? 'vec2(kind>.5&&kind<1.5||kind>2.5?1.:0.,0.)' : 'barkOf(kind)'}; ${BACKLIT('way')} vBunch=vec2(vW.x+vW.z,vW.y);
        vL=vec4(clear_()*uLeaf*mix(.30,1.,smoothstep(.12,.85,up/15.))*crownSun(cn,uSun,vC.y),crownSky(cn,vC.y),mix(.50,1.,smoothstep(.05,.75,length(vC.xz))),${LOW('up')}*FOOTLIGHT); }`,
      `vec3 nq=textureLod(tQ,vV,lod).rgb; vec2 nn=nq.rg*2.-1.; vec3 nw=normalize(vR*nn.x+vU*nn.y+vN*sqrt(max(.05,1.-dot(nn,nn)))+vec3(0.,.22,0.)+uSun*.25); float o2=smoothstep(.02,.85,nq.b*vL.z); ${GREEN}
        reflectedLight.directDiffuse=col*(directionalLights[0].color*(RECIPROCAL_PI*max(dot(nw,SUNWARD),0.)*vL.x*(.08+1.15*o2*o2))+lampsOn(nw,-vViewPosition)*(RECIPROCAL_PI*(.10+.60*o2))+skies(nw)*(RECIPROCAL_PI*(.40+o2)*vL.y*SHADED(nw))+uSunC*(${THROUGH}+${BOUNCE('vL.w')}));`); };
  m.customProgramCacheKey = () => 'nearTree' + !!grown + near;
  const shells = (near > 40 ? [14, 24, 40, Infinity] : [12, Infinity]).map((to, i) => Object.assign(copies(root, m, i * .01, g => g.setIndex(QUADS)), { to })), trunks = data.k.map((def, k) => copies(root, m, k < (grown ? 1 : 4) ? .05 : -.01, g => stems(def, data.w, data.h, g))); // shells: by distance, so that the trees with the other set of pictures come in between; trunks: before all boughs, but those of firs and spruces after them, as they stand hidden
  const cell = new Map(), key = (a, b) => a * 100003 + b; for (const l of list) { const k = key(Math.floor(l[0] / 16), Math.floor(l[2] / 16)); (cell.get(k) || cell.set(k, []).get(k)).push(l); }
  const n = new Int32Array(Math.ceil(near) + 12), see = [], R2 = near * near, span = Math.ceil(near / 16), put = (A, q, l, begin) => { const k = l[6]; A[q] = l[0]; A[q + 1] = l[1]; A[q + 2] = l[2]; A[q + 3] = l[3]; A[q + 4] = l[4] / SIZE[k][0]; A[q + 5] = l[5] / SIZE[k][1]; A[q + 6] = k + (l[9] || 0) * 10; A[q + 7] = l[7]; A[q + 8] = begin; }; let seen = {}, D = new Int16Array(0);
  return c => { if (gap.value >= near) { for (const q of [...shells, ...trunks]) q.visible = false; seen = {}; return; } if (!SIGHT.moved(seen, .5, .06)) return; see.length = 0; let all = 0; const a = Math.floor(c.x / 16), b = Math.floor(c.z / 16);
    for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) { const cl = cell.get(key(a + i, b + j)); if (!cl) continue; for (const l of cl) { const dx = l[0] - c.x, dz = l[2] - c.z, d = Math.sqrt(dx * dx + dz * dz); if (d * d > R2 || !SIGHT.sees(l[0], l[1], l[2], l[5] * .6 + 1.2 + .06 * d, l[4])) continue; const g = lists[l[6]][Math.floor(((Math.atan2(-dx, -dz) - l[3]) / 6.2831853 + 9) * DIRS) % DIRS]; see.push({ l, d, g }); all += g.length; } }
    // Every group of boughs goes into a slot one metre deep, and the slots are drawn from the nearest on.
    if (D.length < all) D = new Int16Array(all * 2); n.fill(0); let u = 0; for (const { l, d, g } of see) { const wide = l[5] / SIZE[l[6]][1]; for (let i = 0; i < g.length; i++) n[D[u++] = Math.max(0, Math.min(n.length - 1, Math.floor(d - g[i][1] * wide)))]++; }
    u = 0; let slot = 0; const at = [], first = new Int32Array(n.length); for (const q of shells) { let sum = 0; for (; slot < n.length && slot < q.to; slot++) { first[slot] = sum; at[slot] = q; sum += n[slot]; } q.fill = q.room(sum); }
    for (const { l, g } of see) for (let i = 0; i < g.length; i++) { const s = D[u++]; put(at[s].fill, first[s]++ * 9, l, g[i][0]); }
    see.sort((a, b) => a.d - b.d); trunks.forEach((q, k) => { const mine = see.filter(e => e.l[6] === k), A = q.room(mine.length); mine.forEach((e, i) => put(A, i * 9, e.l, -1)); }); };
}

// ---- ferns, logs, stumps, fallen sticks ----
function floor(env, st, root, hq, addHit, skip) {
  const q = rng(st.def.seed * 3 + 5), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), col = new T.Color(), geo = [...X.pj.map(o => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(o.U, 2)); g.setIndex(o.I); return g; }), ...[...env.A.timber.fallen, ...env.A.timber.stump].map(shape)], own = X.pj.length, sets = geo.map(() => []); X.pj.forEach((o, k) => { if (o.i === 4) { const n = geo[k].attributes.normal; for (let i = 0; i < n.count; i++) { V.fromBufferAttribute(n, i).multiplyScalar(.45); V.y += .75; V.normalize(); n.setXYZ(i, V.x, V.y, V.z); } } });
  const id = i => X.pj.map((o, k) => o.i === i ? k : -1).filter(k => k >= 0), fern = id(4), stick = id(5), log = [own, own + 1], stump = [own + 2, own + 3];
  const spot = (lo, hi) => { for (let k = 0; k < 12; k++) { const i = Math.floor(q() * (st.N - 2)), o = (q() < .5 ? -1 : 1) * (W + lo + q() * (hi - lo)), [x, z] = st.beside(i, o), L = st.locate(x, z, i); if (L.e < W + lo - .2 || skip(x, z, i)) continue; return [x, z, i]; } return null; };
  const UP = new T.Vector3(0, 1, 0), QA = new T.Quaternion();
  const put = (k, x, z, i, yaw, s, sink, tilt = 0) => { const y = st.ground(x, z, i), gx = (st.ground(x + .4, z, i) - y) * 2.5, gz = (st.ground(x, z + .4, i) - y) * 2.5, up = V.set(-gx, 1, -gz).normalize(); QA.setFromUnitVectors(UP, up).multiply(Q.setFromEuler(E.set(tilt, yaw, 0))); M.compose(V.set(x, y - sink, z), QA, S.setScalar(s)); const c = (fern.includes(k) ? 1 : stick.includes(k) ? 1.7 : 1.25) * (.8 + q() * .4); sets[k].push({ x, z, m: M.toArray(), c }); };
  const len = st.N * 2; for (let n = 0; n < len / (hq ? 7 : 16); n++) { const p = spot(1.2, 13); if (!p) continue; const m = 3 + Math.floor(q() * 6); for (let j = 0; j < m; j++) { const x = p[0] + (q() + q() - 1) * 1.7, z = p[1] + (q() + q() - 1) * 1.7; if (st.locate(x, z, p[2]).e < W + .8 || skip(x, z, p[2])) continue; put(fern[Math.floor(q() * fern.length)], x, z, p[2], q() * 6.28, .75 + q() * .85, .03); } }
  for (let n = 0; n < len / 34; n++) { const p = spot(3.2, 13); if (!p) continue; const k = q() < .55 ? 0 : 1, yaw = q() * 6.28, s = (k ? .75 : 1) * (.8 + q() * .55); put(log[k], p[0], p[1], p[2], yaw, s, k ? .10 * s : .02); for (const f of [-1, 0, 1]) addHit(p[0] + Math.cos(yaw) * f * (k ? 1.4 : 1.1) * s, p[1] - Math.sin(yaw) * f * (k ? 1.4 : 1.1) * s, k ? .34 * s : .13 * s); }
  for (let n = 0; n < len / 48; n++) { const p = spot(2.8, 12); if (!p) continue; const s = .5 + q() * .35; put(stump[q() < .5 ? 0 : 1], p[0], p[1], p[2], q() * 6.28, s, .05); addHit(p[0], p[1], .45 * s); }
  for (let n = 0; n < len / (hq ? 3.2 : 8); n++) { const p = spot(.7, 10); if (p) put(stick[Math.floor(q() * stick.length)], p[0], p[1], p[2], q() * 6.28, .7 + q() * 1.1, -.02); }
  const lam = (tint, two) => { const m = new T.MeshLambertMaterial({ map: X.props, color: tint, side: two ? T.DoubleSide : T.FrontSide, alphaTest: two ? .4 : 0 }); return two ? solid(m) : m; }, leafy = lam(0xffffff, true), wood = lam(0xffffff, false), bark = new T.MeshLambertMaterial({ map: env.A.wood, normalMap: env.A.woodn }); leafy.color.setRGB(1.55, 1.25, .95); /* autumn has taken some of the green */ leafy.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=.70;').replace('#include <dithering_fragment>', LEAFY); }; // the fronds shade each other
  const C = 24, key = (a, b) => a * 100003 + b;
  const pool = sets.map((l, k) => { const f = fern.includes(k), R = f ? (hq ? 34 : 18) : stick.includes(k) ? (hq ? 30 : 16) : (hq ? 95 : 55), cap = f ? 130 : stick.includes(k) ? 60 : 40, m = new T.InstancedMesh(geo[k], f ? leafy : k < own ? wood : bark, cap); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = !f && !stick.includes(k); m.setColorAt(0, col.set(0xffffff)); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); root.add(m);
    const cell = new Map(); for (const p of l) { const ck = key(Math.floor(p.x / C), Math.floor(p.z / C)); (cell.get(ck) || cell.set(ck, []).get(ck)).push(p); }
    return { cell, R, R2: R * R, cr: Math.ceil(R / C), m, low: f || stick.includes(k) }; }); // low: throws no shadow, so it is only needed where it can be seen
  let lx = 1e9, lz = 0, ld = 0; return (c, dir) => { const an = Math.atan2(dir.x, dir.z); if (Math.hypot(c.x - lx, c.z - lz) < .7 && Math.abs(an - ld) < .08) return; lx = c.x; lz = c.z; ld = an; const a = Math.floor(c.x / C), b = Math.floor(c.z / C);
    for (let u = 0; u < pool.length; u++) { const { cell, R, R2, cr, m, low } = pool[u], cap = m.instanceMatrix.count, A = m.instanceMatrix.array, K = m.instanceColor.array; let n = 0;
      for (let i = -cr; i <= cr && n < cap; i++) for (let j = -cr; j <= cr && n < cap; j++) { const cl = cell.get(key(a + i, b + j)); if (!cl) continue; for (let t = 0; t < cl.length && n < cap; t++) { const p = cl[t], dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz; if (d2 > R2 || (low ? !SIGHT.sees(p.x, p.m[13], p.z, 2.4 + .08 * Math.sqrt(d2)) : dx * dir.x + dz * dir.z < -4 - lean)) continue; const f = Math.min(1, (R - Math.sqrt(d2)) / (R * .2)), o = n * 16, pm = p.m; for (let e = 0; e < 12; e++) A[o + e] = pm[e] * f; A[o + 12] = pm[12]; A[o + 13] = pm[13]; A[o + 14] = pm[14]; A[o + 15] = pm[15]; const q3 = n * 3; K[q3] = K[q3 + 1] = K[q3 + 2] = p.c; n++; } }
      m.count = n; m.visible = n > 0; if (n > 0) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true; } } };
}

// Real shrubs instead of some of the round clumps of grass. Each kind keeps to its own ground: juniper where it is open, willow in the low places.
export const bushMaterial = (env, A) => plantMaterial(env, A.sh, A.shn, 8, 2, 4, 2, true, false, BUSHES);
let sown = 0; export function bushes(st, out) { // returns: put a shrub here? With random numbers of their own, because the others decide where rocks and trees stand.
  const q = rng(st.def.seed * 29 + 17 + sown++ % 2 * 4); return (x, z, i, part) => { const a = q(), b = q(), c = q(), d = q(), n = st.fbm(x * .06 + 81, z * .06 + 5, 2), m = st.fbm(x * .023 + 17, z * .023 + 63, 2); if (a > part * (1 + n * 3)) return false; const k = b < .14 ? 3 : m > .10 ? (b < .75 ? 0 : 2) : m > -.10 ? (b < .72 ? 2 : 1) : (b < .75 ? 1 : 2), s = (k === 0 ? .55 : .62) + c * c * .75;
    out.push([x, st.ground(x, z, i) - .06, z, d * 6.283, BUSH[k][0] * s, BUSH[k][1] * s * (.9 + b * .3), k, .82 + d * .36]); return true; };
}

// env: { A, TIME, SUN, SUNC }; returns the function to call each frame with the car and the camera's place
export function buildPlants({ env, st, root, lods, hq, r, addHit, cz, glades = [] }) {
  const t0 = performance.now();
  const { A } = env, { x0, z0, nx, nz, D, dist } = st.grid, WX = (nx - 1) * D, WZ = (nz - 1) * D, group = (l, size, mats, shadow, far) => { const cc = new Map(), o = [], s = env.SUN.value, sun = p => p[0] * s.x + (p[1] + p[4] / 2) * s.y + p[2] * s.z; if (shadow) l = l.slice().sort((a, b) => sun(b) - sun(a)); /* nearest to the sun first: in the shadow maps they hide the ones behind */ for (const p of l) { const k = Math.floor(p[0] / size) + ',' + Math.floor(p[2] / size); (cc.get(k) || cc.set(k, []).get(k)).push(p); } for (const q of cc.values()) { const m = plants(q, mats, shadow); root.add(m); lods.push([m, far]); o.push(m); } return o; };
  const [L_, N_] = trees({ st, hq, r, cz, glades, addHit }), ups = [];
  for (const [l, mats] of [[L_, plantMaterial(env, A.tr, A.trn, 16, 4, 8, 2, false, reach(hq))], [N_, plantMaterial(env, A.tr2, A.tr2n, 16, 2, 8, 2, false, reach(hq), TREES)]]) group(l, 80, mats, true, hq ? 460 : 380).forEach((m, _, l) => { m.renderOrder = .5; /* after all that is near, before the ground */ if (!_) ups.push(tidy(l)); }); if (reach(hq)) for (const l of [L_, N_]) ups.push(nearTrees(env, l.filter(l => l[8] < reach(hq) + 18), root, l === N_, reach(hq)));
  // How fast the face of a bank climbs, o metres from the edge of the road. slant: the same for a place told by locate, as the slope to the east and to the south, and how much narrower a clump is there, which would look like a hedge across it
  const skip = st.bare, steep = (h, f, b, o) => { const t = (o - f) / (b - f); return t <= 0 || t >= 1 ? 0 : Math.max(-1.3, Math.min(1.3, h / (b - f) * 6 * t * (1 - t))); }, slant = L => { const s = steep(st.beyond(st.side.rise, L), st.beyond(st.side.foot, L), st.beyond(st.side.brow, L), L.e - W) * Math.sign(L.off); return [Math.cos(L.th) * s, -Math.sin(L.th) * s, 1 / (1 + 1.4 * s * s)]; };
  { // taller clumps standing in the short grass
    const l = [], b = [], shrub = bushes(st, b); for (let i = 0; i < st.N; i++) for (let k = 0; k < (hq ? 24 : 15); k++) { const sd = r() < .5 ? -1 : 1, q = r(), o = sd * (W + .75 + q ** 1.35 * 12), a = st.T[i], j = r() * 2, [x0, z0] = st.beside(i, o), x = x0 - Math.sin(a) * j, z = z0 - Math.cos(a) * j, L = st.locate(x, z, i); if (L.e < W + .7 || st.bare(x, z, i)) continue; const u = st.fbm(x * .09, z * .09, 2), v = st.fbm(x * .035 + 30, z * .035, 2), near = L.e - W; if (r() > (near < 4.5 ? .55 + u * 1.6 : .34 + u * 1.5)) continue;
        const t = r() + v * .9, kd = near < 1.4 ? (t < .6 ? 2 : 1) : t < .12 ? 0 : t < .30 ? 5 : t < .60 ? 1 : t < .84 ? 2 : t < .95 ? 4 : 3, sc = (near < 1.4 ? .55 : .62) + r() * .55, yaw = r() * 6.283, tint = .78 + r() * .42; if (near > 2.2 && kd !== 2 && shrub(x, z, i, .22)) continue; const [e, f, thin] = slant(L); l.push([x, st.ground(x, z, i) - .05, z, yaw, CARD[kd][0] * sc * (kd === 2 ? 1.1 : .88), CARD[kd][1] * sc * 1.12 * thin, kd, tint, 0, 0, e, f]); }
    // Farther in, up to 30 m from the road, and all over the glades without trees, clumps stand in thickets with bare moss between them, so that open slopes do not look mown.
    // They have their own random numbers: those of r decide where rocks and trees stand.
    const w = rng(st.def.seed * 11 + 3); for (let i = 0; i < st.N; i++) for (let k = 0; k < (hq ? 18 : 8); k++) { const o = (w() < .5 ? -1 : 1) * (W + 3 + w() * 27), a = st.T[i], j = w() * 2, big = w(), t = w(), [x0, z0] = st.beside(i, o), x = x0 - Math.sin(a) * j, z = z0 - Math.cos(a) * j, u = st.fbm(x * .075 + 60, z * .075, 2), yaw = w() * 6.283, tint = .74 + w() * .4;
      const open = st.fbm(x * .017, z * .017, 2) < -.24 ? .30 : 0; if (w() > .24 + open + u * 3 || st.locate(x, z, i).e < W + (open ? 2.5 : 10) || st.bare(x, z, i) || glades.some(([p, q, R]) => (p - x) ** 2 + (q - z) ** 2 < R * R)) continue; const kd = t < .34 ? 0 : t < .54 ? 5 : t < .78 ? 1 : t < .92 ? 4 : 2, sc = .75 + big * .7; if (kd !== 2 && shrub(x, z, i, .26)) continue; l.push([x, st.ground(x, z, i) - .07, z, yaw, CARD[kd][0] * sc, CARD[kd][1] * sc, kd, tint]); }
    // Sunny ground away from the trees is meadow: many small tufts, thick in some places and thin in others, lower than the clumps above.
    const wood = new Map(); for (const p of [...L_, ...N_]) { const k = hk(Math.floor(p[0] / 6), Math.floor(p[2] / 6)); (wood.get(k) || wood.set(k, []).get(k)).push(p); }
    const shaded = (x, z) => { const a = Math.floor(x / 6), b = Math.floor(z / 6); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of wood.get(hk(a + i, b + j)) || []) if (p[4] > 6 && (p[0] - x) ** 2 + (p[2] - z) ** 2 < 6) return true; return false; };
    for (let i = 0; i < st.N; i++) for (let k = 0; k < (hq ? 30 : 26); k++) { const o = (w() < .5 ? -1 : 1) * (W + 1.6 + w() ** 1.3 * 20), a = st.T[i], j = w() * 2, big = w(), t = w(), yaw = w() * 6.283, tint = .60 + w() * .45, [x0, z0] = st.beside(i, o), x = x0 - Math.sin(a) * j, z = z0 - Math.cos(a) * j;
      const L = st.locate(x, z, i); if (w() > .78 + st.fbm(x * .31 + 20, z * .31, 2) * 1.5 || shaded(x, z) || L.e < W + 1.2 || st.bare(x, z, i) || glades.some(([p, q, R]) => (p - x) ** 2 + (q - z) ** 2 < R * R)) continue; const kd = t < .24 ? 0 : t < .44 ? 2 : t < .86 ? 1 : 5, sc = .60 + big * big * .55, [e, f, thin] = slant(L); l.push([x, st.ground(x, z, i) - .05, z, yaw, CARD[kd][0] * sc * (kd === 2 ? 1.5 : .85), CARD[kd][1] * sc * 1.4 * thin, kd, tint, 0, 0, e, f]); }
    // The banks are seen from the side, where the picture of the ground alone looks like a painted wall: small tufts stand all over those that are not rock, thickest along the upper edge, where the sod hangs over.
    const { foot, brow, rise, room } = st.side; for (let i = 3; i < st.N - 3; i++) for (const sd of [0, 1]) { const q = sd * st.N + i, up = Math.abs(rise[q]), f = foot[q], b = brow[q]; if (up < .45) continue; const rock = st.def.steep && rise[q] > 2.1, wet = st.water.some(([s]) => Math.abs(s - i * 2) < 14), end = room[q] - st.half[i] - .5; for (let k = (b - f + 1.2) * (hq ? 9 : rich() ? 6 : 4) * Math.min(1, up * .9) + w(); k >= 1; k--) {
      const rim = w() < .34, t = w(), o = rim ? b - .45 + 1.1 * t : f - .3 + (b - f) * t, a = st.T[i], j = w() * 2, big = w(), c = w(), yaw = w() * 6.283, tint = .66 + w() * .45, cs = Math.cos(a), sn = Math.sin(a), [x0, z0] = st.beside(i, (sd ? 1 : -1) * (W + o)), x = x0 - sn * j, z = z0 - cs * j; if (o < .8 || o > end || rock && o < b + .1 || !rim && st.fbm(x * .35 + 50, z * .35, 2) < -.13 || wet && st.bare(x, z, i)) continue;
      const berry = st.fbm(x * .11 + 7, z * .11, 2) > .14 && c > .35, kd = berry ? 6 : rim ? c < .5 ? 1 : c < .8 ? 5 : 0 : c < .5 ? 2 : 1, sc = (berry || kd === 2 ? .75 : .38) + big * big * .42, s = steep(rise[q], f, b, o) * (sd ? 1 : -1), h = CARD[kd][0] * sc, wide = rim ? CARD[kd][1] * sc * .7 / (1 + .7 * s * s) : h * (.8 + .7 * big); // as high as wide: a wide one would be a stripe down the slope
      const at = st.locate(x, z, i), on = u => env.lie({ s: at.s, off: at.off + u }) ?? st.ground(x + cs * u, z - sn * u, i), u = wide * .4, y0 = on(-u), y1 = on(u), climb = Math.max(-1.6, Math.min(1.6, (y1 - y0) / (2 * u))); l.push([x, Math.min(on(0), (y0 + y1) / 2) - .02, z, yaw, h, wide, kd, tint * (berry ? .8 : 1), 0, 0, cs * climb, -sn * climb]); } } // on the ground as it is drawn: in the open one sees their feet
    // Where a ditch begins right beside the road, clumps hang over its rim. The single blades (grass.js) end some way off: farther down the road these break the line.
    for (let i = 3; i < st.N - 3; i++) for (const sd of [0, 1]) for (let k = fallAt(st, i * 2, sd) * 1.7 + w(); k >= 1; k--) { const o = .22 + w() * .36, j = w() * 2, t = w(), big = w(), yaw = w() * 6.283, tint = .66 + w() * .45, cs = Math.cos(st.T[i]), sn = Math.sin(st.T[i]), [x0, z0] = st.beside(i, (sd ? 1 : -1) * (W + o)), x = x0 - sn * j, z = z0 - cs * j; if (st.bare(x, z, i)) continue;
      const kd = t < .7 ? 2 : 1, sc = kd === 2 ? .50 + .45 * big * big : .26 + .20 * big; l.push([x, (env.lie(st.locate(x, z, i)) ?? st.ground(x, z, i)) - .02, z, yaw, CARD[kd][0] * sc, CARD[kd][1] * sc * .9, kd, tint]); }
    const mats = plantMaterial(env, A.ca, A.can, 8, 5, 4, 2, true, false); group(l, 40, mats, false, hq ? 120 : 80).forEach(m => m.receiveShadow = true); group(b, 60, bushMaterial(env, A), false, hq ? 150 : 90).forEach(m => m.receiveShadow = true); }
  ups.push(grass(env, st, root, hq, skip, cam), floor(env, st, root, hq, addHit, skip));
  if (hq) ups.push(litter(env, st, root, [...L_.filter(l => l[6] === 7).map(l => [l, [0, 1, 2, 3][l[9] || 0] ?? 0, l[9] === 1 ? .056 : .080]), ...N_.filter(l => l[6] === 1 || l[6] === 3).map(l => [l, l[6] === 1 ? 1 : 2, l[6] === 1 ? .054 : .050])].map(([l, hue, long]) => [l[0], l[1], l[2], l[4], hue, long]), cam)); // the broadleaf trees among them: golden, birch, rowan, half green
  root.userData.ms = performance.now() - t0; const dir = new T.Vector3(); return root.userData.veg = (car, c, eye) => { cam.value.copy(c); lean = eye ? eye.lean : 0; if (eye) dir.copy(eye.look); else dir.set(car.x - c.x, 0, car.z - c.z); if (dir.length() < 2.2 && !eye) dir.set(-Math.sin(car.yaw), 0, -Math.cos(car.yaw)); /* from inside the car: where it points */ dir.normalize(); for (const f of ups) f(c, dir, lean, car); };
}
