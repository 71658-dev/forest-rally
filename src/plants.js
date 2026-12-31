// Trees, grass, ferns, shrubs and dead wood. Far trees are baked pictures that turn to the viewer; close ones are real
// branch-by-branch models built from the same scans; the short grass is real blades that follow the camera.
import * as T from 'three';
import { track } from './loading.js';
import { W, rng } from './stage.js';
import { inTwo, RANK } from './detail.js';
import { shape } from './trackside.js';
import { THIN } from './film.js';

export const TREE = [[19.13, 7.19], [14.18, 6.56], [14.64, 7.24], [8.87, 6.01], [20.6, 9.45], [17.71, 8.84], [9.04, 5.94], [4.6, 5.94]]; // height, width in metres: fir a b c, young fir, pine a c, young pine, golden broadleaf
export const CARD = [[.79, 1.65], [.72, 1.65], [.34, 1.2], [.87, .96], [.61, 1.06], [.92, 1.62], [.40, .70], [.46, .60], [.72, .92], [.95, .80]]; // dry, mixed, low, shrub, nettle, tall, bilberry, heather, bracken, seeding grass
// The same scans in other autumn dress, as [colour of the leaves, height, width, part of the trunk below the ground]: so the wood has more kinds of trees than pictures.
// 0 as scanned, 1 yellow birch, 2 low red rowan, 3 broadleaf still half green, 4 golden larch, 5 fir that has dried up
const SORT = [null, [[1.02, 1.16, .50], 1.30, .92, .04], [[.64, .49, .87], .92, 1.02, .04], [[.64, 1.21, .90], 1.08, 1.10, .03], [[2.05, 1.12, .42], 1, 1, 0], [[1.33, .74, .76], .96, .84, 0]];
// Trees and shrubs grown in Blender needle by needle (tools/blender). They stand in places that the scans had before.
export const GROWN = [[19, 7.4], [15.5, 7], [17.5, 7], [6.4, 6.6]]; // spruce, silver birch, golden larch, rowan
const BUSH = [[1.75, 1.75], [1.65, 2.2], [.95, 1.55], [1.25, 1.75]]; // juniper, willow, dwarf birch, bare twigs
const SCAN = 0, TREES = 1, BUSHES = 2; // where a picture comes from
const cam = { value: new T.Vector3() }, R_NEAR = 30;
let lean = 0; // metres behind the camera that come into view when it looks down from above
const gap = { value: R_NEAR }; // metres that every tree seems farther off, for the change to its near model: as long as the pictures of the near models are missing, none is near enough
let X = null; const got = {};

export async function loadPlants(hq) { // extra files: close-up trees (fine quality only), ferns and dead wood
  const js = u => got[u] ||= track(u, fetch(u).then(r => r.json()));
  const tx = (u, srgb, an, alpha) => got[u] ||= inTwo(u, i => { const t = new T.Texture(i); t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = an; t.needsUpdate = true; return t; }, !!alpha, RANK.near, !u.startsWith('near'));
  const [props, pj, near, nearN, nj, near2, near2N, nj2] = await Promise.all([tx('props.webp', true, 4, true), js('props.json'), ...(hq ? [tx('near.webp', true, 4, true), tx('near_n.webp', false, 2), js('near.json'), tx('near2.webp', true, 4, true), tx('near2_n.webp', false, 2), js('near2.json')] : [])]);
  if (hq && gap.value === R_NEAR) { const ts = [near, nearN, near2, near2N]; if (ts.every(t => t.userData.whole)) gap.value = 0; else Promise.all(ts.map(t => t.userData.full)).then(nearer); }
  return X = Object.assign(X || {}, { props, pj }, hq && { near, nearN, nj, near2, near2N, nj2 });
}

// The near models take over from the car outwards, within three seconds, so that no tree changes at once.
function nearer() { let last = 0; const step = now => { gap.value = Math.max(0, gap.value - Math.min(.1, last ? (now - last) / 1000 : 0) * 10); last = now; if (gap.value > 0) requestAnimationFrame(step); }; if (gap.value === R_NEAR) requestAnimationFrame(step); }

// Coverage from alpha must not reach the canvas's own alpha, or the page behind it shines through as pale specks.
const solid = m => { m.alphaToCoverage = true; m.blending = T.CustomBlending; m.blendSrc = T.OneFactor; m.blendDst = T.ZeroFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; return m; };
const DITH = 'float dth(){ return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); }\n';
const TINT = `const vec3 SO[6]=vec3[6](vec3(0.),${SORT.slice(1).map(a => `vec3(${a[0].map(x => x.toFixed(2))})`)});
` + 'vec3 tintOf(float k,vec3 c,float v,float so){ vec3 t=mix(vec3(1.10,.98,.84),vec3(.90,1.03,1.08),v); if(so>.5) t=SO[int(so+.5)]*mix(vec3(1.06,.92,1.),vec3(.95,1.06,1.),v); return mix(vec3(1.),t,k>6.5?smoothstep(.25,.45,(c.r-c.b)/(c.r+c.b+.001)):smoothstep(-.06,.06,(c.g-c.r)/(c.g+c.r+.001))); } // v: no two trees are the same green; another dress is for the leaves only, not for the bark\n';
// A crown as a whole has a lit side, a shaded side and a dark underside. n: from the middle of the crown outwards, up: height in the tree.
const CROWN = `float crownSun(vec3 n,vec3 sun,float up){ return mix(.42,1.34,smoothstep(-.55,.75,dot(n,sun)))*(.70+.30*smoothstep(.30,.75,up)); }
  float crownSky(vec3 n,float up){ return (.86+.30*smoothstep(-.6,.8,n.y))*mix(.80,1.10,smoothstep(.25,.95,up)); }
  float nz(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.99,78.23)),dot(i+vec2(1.,0.),vec2(12.99,78.23)),dot(i+vec2(0.,1.),vec2(12.99,78.23)),dot(i+1.,vec2(12.99,78.23))))*43758.55); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
`;
// The picture of a far tree is one even patch once it is small, while a real crown is a heap of boughs, each with a bright and a dark side and gaps between them.
// p: metres across and up in the crown, l: the way to the sun there. x: height of the heap, from 0 in the gaps to 1; y: how much the spot looks towards the sun, from -1 to 1.
// What is finer than a point of the screen would flicker as the car drives, so it goes before that. dot_: metres across one point.
const QN = `float qn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); vec4 h=fract(vec4(i.x,i.x+1.,i.x,i.x+1.)*.1031+vec4(i.y,i.y,i.y+1.,i.y+1.)*.3137); h*=h+33.33; h=fract(h*(h+h)); vec2 m=mix(h.xz,h.yw,f.x); return mix(m.x,m.y,f.y); }\n`; // nz() without its sines
const HEAP = `float dot_; float mound(vec2 p){ return qn(p*vec2(1.05,1.9))*.52+(dot_>.20?.5:mix(qn(p*vec2(2.9,4.6)+7.),.5,smoothstep(.07,.20,dot_)))*.48; }
  vec2 heap(vec2 p,vec2 l){ float a=mound(p); return vec2(a,clamp((a-mound(p+l*.22))*2.4,-1.,1.)); }
`;
// Changing from the far picture to the near model: one bunch of needles after another, about a hand to an arm wide. Part of the
// samples of each pixel instead shows as a pattern of dots against a bright sky.
const FADE = at => `if(kf<1.){ vec2 fq=${at}; float fn=nz(fq*2.6)*.6+nz(fq*7.+9.)*.4; diffuseColor.a*=smoothstep(0.,.12,kf*.9-.02-smoothstep(.12,.88,fn)*.78); }\n#include <alphatest_fragment>`;

// A twig that is thinner than a point on the screen covers a part of it. A hard limit would make it either as wide as the point, and
// the whole branch one solid leaf, or nothing at all.
const AIRY = `float w0=mix(.5*fwidth(diffuseColor.a),.26,smoothstep(.2,1.2,lod)); diffuseColor.a=smoothstep(max(.10,alphaTest-w0),alphaTest+max(w0,.02),diffuseColor.a); if(diffuseColor.a<.02){discard;return;} ${THIN}`;

// Most of a card is empty. Discarding a spot does not keep all graphics chips from working out its light all the same, so the work is ended there by hand.
// What is read after that has to name its level of detail: a chip finds that by comparing neighbours, which may have ended here.
const ENDS = '#include <alphatest_fragment>\nif(diffuseColor.a<=0.) return;';

// Sunlight that comes through the needles from behind: yellower than what they throw back, strongest where little stands before the sun.
const THROUGH = v => `float back=max(dot(${v},uSun),0.); back=.12*back+.26*pow(back,5.); float leaf=smoothstep(-.02,.06,diffuseColor.g-diffuseColor.b); reflectedLight.directDiffuse+=diffuseColor.rgb*mix(vec3(1.),vec3(1.16,1.08,.62),leaf)*uSunC*back*(.25+.75*o2)*leaf;`;

// Sunlight that the road and the open ground throw back up: warm, strongest low on the trunks and on what looks down or sideways. h: metres above the ground.
const BOUNCE = h => `reflectedLight.indirectDiffuse+=diffuseColor.rgb*uSunC*vec3(.270,.246,.172)*(.62-.38*nw.y)*(.16+.84*exp(-max(${h},0.)*.13))*(.45+.55*o2);`;

// Most of a card is empty, and that is known once its picture has been read: all that follows can only thin it out further. None of it is worked out there.
// least: the part of a spot that a leaf has to cover to show. What compares neighbours has to come before, see ENDS.
const EMPTY = least => ` float aw=fwidth(pc.a); dot_=fwidth(vY)*vH; if(pc.a<=${least}){ discard; return; } `;
const EDGED = more => `diffuseColor.a=smoothstep(alphaTest,alphaTest+aw${more},diffuseColor.a); if(diffuseColor.a==0.) discard; ${THIN}`;

// wide: 1 for broad crowns, less for conifers, whose picture already shows its tiers.
const LUMPS = from => ` wide=${from ? 'vKd>.5&&vKd<1.5||vKd>2.5?1.:.5' : 'vKd>6.5?.45:.5'}; { vec2 at=vec2(vQ.y,vY*vH)+fract(vK*53.)*90.; hp=heap(at,vec2(dot(vR,uSun),uSun.y+.55)); float leaf=smoothstep(.10,.30,vY), one=dot_>.06?0.:(qn(at*13.)-.5)*(1.-smoothstep(.02,.06,dot_)); /* single leaves, which the small picture has lost */
  diffuseColor.a*=mix(1.,smoothstep(.16,.34,hp.x+one*.30+.10*(1.-abs(vQ.x))),wide*leaf); diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.80,.98,.94),vec3(1.10,1.01,.94),smoothstep(.25,.75,hp.x))*(1.+one*.50),leaf*wide); }`;

// wideAt: a tree that is wider than high has its 8 directions in two rows of 4 wide pictures, in the place where the others have 8 narrow ones (tools/blender/far.py)
const VERT = (cols, rows, views, per, wideAt = -1) => `
  attribute vec4 iP; attribute vec4 iS; varying vec4 vT; varying float vF; varying vec3 vR; varying vec3 vD; varying float vK; varying float vY; varying float vFar; varying float vKd; varying float vSo; varying float vH; varying vec2 vQ; uniform float uT; uniform vec3 uCam;
  float v0(float r,float i,float y){ return 1.-(r+.5*(floor(i/4.+.01)+1.-y))/${rows}.; }
  void plant(out vec3 p){ mat3 vm=mat3(viewMatrix); vec3 cam=-(transpose(vm)*viewMatrix[3].xyz); vec3 to=projectionMatrix[2][3]==-1.?cam-iP.xyz:vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); vec2 d=normalize(to.xz+vec2(1e-5,0.));
    vD=vec3(d.x,0.,d.y); vR=vec3(d.y,0.,-d.x); float a=(atan(d.x,d.y)-iP.w)/6.2831853*${views}.; a=mod(a,${views}.); float i0=floor(a), i1=mod(i0+1.,${views}.); vF=smoothstep(.3,.7,a-i0);
    float s=mod(iS.z,10.), b=mod(s,${per}.)*${views}., r=floor(s/${per}.+.001); vec2 q=vec2(mix(.012,.988,uv.x),mix(.004,.996,uv.y)); float v=1.-(r+1.-q.y)/${rows}.; vT=vec4((b+i0+q.x)/${cols}.,v,(b+i1+q.x)/${cols}.,v);${wideAt < 0 ? '' : ` if(s>${wideAt - .5}&&s<${wideAt + .5}) vT=vec4((b+(mod(i0,4.)+q.x)*2.)/${cols}.,v0(r,i0,q.y),(b+(mod(i1,4.)+q.x)*2.)/${cols}.,v0(r,i1,q.y));`} vK=iS.w; vY=uv.y; vKd=s; vSo=floor(iS.z*.1+.01); vH=iS.x; vFar=distance(uCam.xz,iP.xz); vQ=vec2(position.x*2.,position.x*iS.y);
    p=iP.xyz+vR*position.x*iS.y+vec3(0.,position.y*iS.x,0.); }`;
// Grass seen from some way off: f blades per metre, each pointed, of its own height, leaning its own way. up: height of the clump there. Gives how much of a blade is here, and how bright it is.
const BLADES = `vec2 blades(float f,float up){ float g=(vQ.y-vQ.x*vY*.30)*f+vK*70.; g+=(qn(vec2(g*.31,7.))-.5)*vY*vY*(4.+f*.12); float i=floor(g), h=fract(sin(i*12.99+3.)*43758.5), t=1.-abs(g-i-.5)*2., k=up*(.50+.75*h); return vec2(smoothstep(0.,.22,t+.42-vY/max(k,.05)*1.2),.55+.85*h*(.6+.4*t)); }\n`;
const FRAG = 'varying vec4 vT; varying float vF; varying vec3 vR; varying vec3 vD; varying float vK; varying float vY; varying float vFar; varying float vKd; varying float vSo; varying float vH; varying vec2 vQ; uniform sampler2D tC,tQ; uniform float uSoft;\n'; // uSoft: levels of detail that a new picture still holds back, see squeeze.js
// Trees go from one direction to the next bunch by bunch. Both pictures over each other would show every bough twice, all of it blurred.
const ONE = (near, low) => `vec2 at1=vF<=0.?vT.xy:vF>=1.?vT.zw:mix(vT.xy,vT.zw,step(qn(vec2(vQ.y*${low ? '5.' : '1.3'}+vK*61.,vY*vH*${low ? '3.' : '2.1'}))*.6+.2,vF)); vec2 ts=vec2(textureSize(tC,0)), dx1=dFdx(vT.xy), dy1=dFdy(vT.xy), ddx=dx1*ts, ddy=dy1*ts; float lod=max(0.,.5*log2(max(dot(ddx,ddx),dot(ddy,ddy)))-uSoft+uJit.z); vec4 pc=${near ? 'textureGrad(tC,at1,dx1*exp2(uJit.z),dy1*exp2(uJit.z))' : 'textureLod(tC,at1,lod)'}; pc.a=min(1.,pc.a*(1.+lod*.20));`;
const HUE = 'mix(vec3(1.10,.98,.84),vec3(.90,1.03,1.08),fract(vK*37.))'; // the grown ones have their own colours; no two are quite the same
// one upright card each, which turns to the viewer and shows the baked picture for that direction
export function plantMaterial(env, tC, tQ, cols, rows, views, per, sway, near, from = SCAN) {
  const u = { tC: { value: tC }, tQ: { value: tQ }, uSoft: tC.userData.soft ||= { value: 0 }, uT: env.TIME, uSun: env.SUN, uSunC: env.SUNC, uLeaf: env.LEAF, uCam: cam, uGap: gap }, V = VERT(cols, rows, views, per, from === SCAN && !sway ? 7 : -1), spot = `vec3 pp; plant(pp); vec3 transformed=pp;${sway ? 'transformed.xz+=vec2(sin(uT*1.9+iP.x*.7+iP.z*.4),cos(uT*1.5+iP.x*.5))*.045*uv.y*uv.y*iS.x*1.6;' : ''}`;
  const mv = spot + (near ? `if(vFar<${(R_NEAR - 8).toFixed(1)}) transformed=vec3(0.);` : ''); // a near tree stands there instead: no need to find that out spot by spot
  const fade = near ? `float kf=vFar<${(R_NEAR - 1).toFixed(1)}?smoothstep(${(R_NEAR - 8).toFixed(1)},${(R_NEAR - 5).toFixed(1)},vFar):1.; if(kf<=0.) discard;` : '';
  const m = solid(new T.MeshLambertMaterial({ alphaTest: .42, side: T.DoubleSide }));
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (near ? 'uniform float uGap;' + V.replace('vFar=distance(uCam.xz,iP.xz)', 'vFar=distance(uCam.xz,iP.xz)+uGap') : V)).replace('#include <begin_vertex>', mv);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG + DITH + TINT + CROWN + QN + (sway ? BLADES : from === BUSHES ? '' : HEAP) + 'uniform vec3 uSun,uSunC; uniform float uLeaf; float op; vec3 cn; vec2 hp; float wide;').replace('#include <map_fragment>', fade + ONE(near, sway) + (sway || from === BUSHES ? '' : EMPTY('.42')) + (from ? `diffuseColor=vec4(pc.rgb*${HUE}*vK${from === BUSHES ? '*smoothstep(-.05,.30,vY+dth()*.10-.05)' : ''},pc.a${from === BUSHES ? '*smoothstep(-.02,.07,vY+dth()*.08-.05)' : ''});` : sway ? ` float gy=dot(pc.rgb,vec3(.3,.6,.1)), dry=fract(vK*37.); vec3 cc=vKd>5.5?pc.rgb*vK:vK>1.5?gy*mix(vec3(2.3,.92,.46),vec3(2.2,1.45,.55),smoothstep(.75,1.1,vK-2.))*(vK-2.):mix(pc.rgb,gy*vec3(1.62,1.32,.62),.50*dry*dry)*mix(vec3(1.06,.98,.90),vec3(.94,1.03,1.02),fract(vK*91.))*vK; /* no two clumps are equally dry */ /* 2 and up: autumn colours */ float rt=smoothstep(.0,.26,vY+dth()*.10-.05); cc=mix(cc*vec3(.42,.38,.30),cc,rt); pc.a*=smoothstep(-.02,.07,vY+dth()*.08-.05); float far=smoothstep(.2,1.3,lod); /* a small picture closes to a block with a flat top: give it back its blades and gaps */ if(far>0.&&pc.a>.02){ float fy=max(abs(ddx.y),abs(ddy.y))*vH*5./ts.y; bool leafy=vKd>2.5&&vKd<4.5||vKd>5.5&&vKd<8.5;
          if(leafy){ float one=fy>.035?.5:mix(qn(vec2(vQ.y*24.+vK*90.,vY*2.6)),.5,smoothstep(.012,.035,fy)), top=.50+.62*qn(vec2(vQ.y*9.+vK*50.,1.5))-.30*vQ.x*vQ.x; pc.a*=mix(1.,smoothstep(0.,.14,top+(one-.5)*.34-vY),far); cc*=mix(1.,(.62+.62*one)*mix(.72,1.12,vY),far); }
          else { float l=clamp(log2(max(fy,.001)/.008),0.,2.99), e=fract(l), up=.58+.62*qn(vec2(vQ.y*2.6+vK*50.,1.5))-.42*vQ.x*vQ.x; vec2 b=mix(blades(36.*exp2(-floor(l)),up),blades(18.*exp2(-floor(l)),up),smoothstep(.6,1.,e)); pc.a=mix(pc.a,b.x*min(1.,pc.a*2.5),far); cc*=mix(1.,b.y*mix(.55,1.18,vY),far); } } diffuseColor=vec4(cc,pc.a);` : ` diffuseColor=vec4(pc.rgb*tintOf(vKd,pc.rgb,fract(vK*37.),vSo)*vK,pc.a);`) + (sway || from === BUSHES ? '' : LUMPS(from))).replace('#include <alphatest_fragment>', (near ? FADE('vec2(vQ.y+vK*40.,vY*vH)') : '#include <alphatest_fragment>').replace('#include <alphatest_fragment>', sway || from === BUSHES ? ENDS : ENDS.replace('#include <alphatest_fragment>', EDGED('+.10*wide'))))
      .replace('#include <normal_fragment_begin>', `vec3 nq=textureLod(tQ,at1,lod+.6).rgb; op=nq.b; vec2 nn=nq.rg*2.-1.; vec3 nw=vR*nn.x+vec3(0.,nn.y,0.)+vD*sqrt(max(.05,1.-dot(nn,nn))); nw=normalize(nw+vec3(0.,${sway ? '.9' : '.22'},0.)+uSun*.25); vec3 normal=normalize((viewMatrix*vec4(nw,0.)).xyz); vec3 nonPerturbedNormal=normal;${sway ? '' : ' cn=normalize(vR*vQ.x*1.1+vD*sqrt(max(.04,1.-vQ.x*vQ.x))*.8+vec3(0.,(vY-.62)*2.2,0.));'}`)
      .replace('#include <aomap_fragment>', `float o2=smoothstep(.02,.85,op)${sway ? '*mix(.55,1.,vY)' : ''}; reflectedLight.indirectDiffuse*=${sway ? '1.10+.75*o2' : '(.80+.95*o2)*crownSky(cn,vY)'}; vec3 lamp=lampLight, sunl=(reflectedLight.directDiffuse-lamp)*uLeaf; reflectedLight.directDiffuse=${sway ? 'sunl*(.22+1.05*o2)+lamp*(.22+1.05*o2)/(1.+max(0.,dot(lamp,vec3(.3,.6,.1))-.2)*3.)' : 'sunl*(.08+1.15*o2*o2)*mix(.30,1.,smoothstep(.12,.85,vY*vH/15.))*crownSun(cn,uSun,vY)+lamp*(.10+.60*o2)'}; /* the crowns catch the low sun, the trunks stand in each other's shade; in the headlights grass is bright, not white */
        ${sway ? 'float back=pow(max(dot(-vD,uSun),0.),2.5); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunC*back*o2*.34;' : THROUGH('-vD') + BOUNCE('vY*vH')}${sway || from === BUSHES ? '' : ` { float dip=smoothstep(.22,.72,hp.x); reflectedLight.indirectDiffuse*=mix(1.,.58+.62*dip,wide); reflectedLight.directDiffuse*=mix(1.,(.45+.80*dip)*(1.+hp.y*.75),wide); }`}`); };
  const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); d.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V).replace('#include <begin_vertex>', spot); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <map_fragment>', 'vec2 q=vF<.5?vT.xy:vT.zw, e=fwidth(q)*vec2(textureSize(tC,0)); float lod=max(0.,log2(max(e.x,e.y))-uSoft); if(textureLod(tC,q,lod).a*(1.+lod*.20)<.42) discard;'); };
  m.customProgramCacheKey = () => 'plant' + cols + sway + near + from; d.customProgramCacheKey = () => 'plantd' + cols + rows; return [m, d];
}
const QUAD = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
export function plants(list, mats, shadow) { // list of [x,y,z,yaw,h,w,kind,tint,_,sort]
  const g = QUAD(), n = list.length, P = new Float32Array(n * 4), S = new Float32Array(n * 4), bx = new T.Box3(), v = new T.Vector3(); list.forEach((l, i) => { P.set(l.slice(0, 4), i * 4); S.set(l.slice(4, 8), i * 4); S[i * 4 + 2] += (l[9] || 0) * 10; bx.expandByPoint(v.set(l[0], l[1], l[2])); bx.expandByPoint(v.set(l[0], l[1] + l[4], l[2])); });
  g.setAttribute('iP', new T.InstancedBufferAttribute(P, 4)); g.setAttribute('iS', new T.InstancedBufferAttribute(S, 4)); g.instanceCount = n; g.boundingSphere = bx.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += 5; const m = new T.Mesh(g, mats[0]); m.customDepthMaterial = mats[1]; m.castShadow = shadow; m.boundingSphere = g.boundingSphere; return m;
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
const V3 = (x, y, z) => new T.Vector3(x, y, z);
function nearGeometry(def, AW, AH) {
  const P = [], R = [], U = [], V = [], I = [], pt = (p, r, u, a, b) => { P.push(...p); R.push(...r); U.push(...u); V.push(a / AW, b / AH); return P.length / 3 - 1; };
  for (const c of def.c) { const o = c.slice(0, 3), r = c.slice(3, 6), u = c.slice(6, 9), [x, y, w, h] = c.slice(9), nr = Math.hypot(...r), nu = Math.hypot(...u), rn = r.map(a => a / nr), un = u.map(a => a / nu), q = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q.push(pt(o.map((k, i) => k + r[i] * a + u[i] * b), rn, un, x + w * (a + 1) / 2, y + h * (1 - b) / 2)); I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  if (def.s) for (const st of def.s) { const [x, y, w, h] = def.b, n = st[0][3] > .1 ? 10 : st[0][3] > .04 ? 7 : 4, first = P.length / 3; let far = 0; /* stems: points with a radius; the bark picture is 4 m high and turns back at its ends */
    st.forEach(([a, b, c, r], j) => { if (j) far += Math.hypot(a - st[j - 1][0], b - st[j - 1][1], c - st[j - 1][2]); const o = st[Math.max(0, j - 1)], q = st[Math.min(st.length - 1, j + 1)], d = V3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), s = V3(0, 0, 1).cross(d).normalize(), t = d.clone().cross(s), v = Math.abs((far / 4 + 1) % 2 - 1);
      for (let k = 0; k <= n; k++) { const e = k / n * 6.2831853, u = Math.cos(e), z = Math.sin(e); pt([a + (s.x * u + t.x * z) * r, b - (j ? 0 : .15) + (s.y * u + t.y * z) * r, c + (s.z * u + t.z * z) * r], [t.x * u - s.x * z, t.y * u - s.y * z, t.z * u - s.z * z], d.toArray(), x + 1 + (w - 2) * k / n, y + 1 + (h - 2) * v); if (j && k) { const m = first + j * (n + 1) + k, l = m - n - 1; I.push(l - 1, l, m, l - 1, m, m - 1); } } }); }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new T.Float32BufferAttribute(R, 3)); g.setAttribute('aU', new T.Float32BufferAttribute(U, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(U, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I); return g;
}
function nearTrees(env, list, root, grown) {
  const SIZE = grown ? GROWN : TREE, data = grown ? X.nj2 : X.nj, cap = 70, u = { tC: { value: grown ? X.near2 : X.near }, tQ: { value: grown ? X.near2N : X.nearN }, uSun: env.SUN, uSunC: env.SUNC, uLeaf: env.LEAF, uCam: cam, uT: env.TIME, uGap: gap }, m = solid(new T.MeshLambertMaterial({ alphaTest: .40, side: T.DoubleSide }));
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR,aU; attribute vec4 iP,iS; varying float vUp; varying vec3 vR,vU,vW,vC; varying vec2 vV; varying float vK,vKd,vSo,vFar; uniform vec3 uCam; uniform float uT,uGap;').replace('#include <begin_vertex>', `float cy=cos(iP.w), sy=sin(iP.w); mat3 ry=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy); vR=ry*aR; vU=ry*aU; vV=uv; vK=iS.w; vKd=mod(iS.z,10.); vSo=floor(iS.z*.1+.01); vFar=distance(uCam.xz,iP.xz)+uGap; vUp=position.y*iS.x/15.; vec3 sz=vec3(iS.y,iS.x,iS.y), transformed=ry*position*sz; float rr=length(position.xz); transformed.xz+=vec2(sin(uT*1.3+iP.x+position.y*.6),cos(uT*1.1+iP.z+position.x))*.012*rr; transformed+=iP.xyz; vW=transformed; vC=(ry*position)/float[${SIZE.length}](${SIZE.map(t => t[0].toFixed(2))})[int(vKd+.5)]; vC.xz*=float[${SIZE.length}](${SIZE.map(t => (t[0] / t[1] * 2).toFixed(3))})[int(vKd+.5)]; /* place in the crown: 1 is its edge, height from 0 to 1 */`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; varying vec3 vR,vU,vW,vC; varying vec2 vV; varying float vK,vKd,vSo,vFar; uniform sampler2D tC,tQ; uniform vec3 uSun,uSunC,uCam; uniform float uLeaf; float op;\n' + DITH + TINT + CROWN)
      .replace('#include <alphatest_fragment>', FADE('vec2(vW.x+vW.z,vW.y)').replace('#include <alphatest_fragment>', AIRY)).replace('#include <map_fragment>', `float kf=1.-smoothstep(${(R_NEAR - 4.5).toFixed(1)},${(R_NEAR - 1.5).toFixed(1)},vFar); if(kf<=0.) discard; /* the near tree is complete before the far picture goes */ vec4 pc=texture2D(tC,vV,uJit.z); vec2 ts=vec2(textureSize(tC,0)), ddx=dFdx(vV)*ts, ddy=dFdy(vV)*ts; float lod=max(0.,.5*log2(max(dot(ddx,ddx),dot(ddy,ddy)))+uJit.z); pc.a=min(1.,pc.a*(1.+lod*.20)); vec3 tn=${grown ? HUE : 'tintOf(vKd,pc.rgb,fract(vK*37.),vSo)'};
        diffuseColor=vec4(pc.rgb*tn*vK,pc.a);`)
      .replace('#include <normal_fragment_begin>', `vec3 nq=textureLod(tQ,vV,lod).rgb; op=nq.b; vec2 nn=nq.rg*2.-1.; vec3 cd=normalize(uCam-vW), dd=cross(vR,vU); if(dot(dd,cd)<0.) dd=-dd; vec3 nw=vR*nn.x+vU*nn.y+dd*sqrt(max(.05,1.-dot(nn,nn))); nw=normalize(nw+vec3(0.,.22,0.)+uSun*.25); vec3 normal=normalize((viewMatrix*vec4(nw,0.)).xyz); vec3 nonPerturbedNormal=normal;`)
      .replace('#include <aomap_fragment>', `op*=mix(.50,1.,smoothstep(.05,.75,length(vC.xz))); /* the pictures of single boughs know nothing of the rest of the tree */ float o2=smoothstep(.02,.85,op); vec3 cn=normalize(vec3(vC.x,(vC.y-.62)*2.2,vC.z)); reflectedLight.indirectDiffuse*=(.80+.95*o2)*crownSky(cn,vC.y); reflectedLight.directDiffuse=(reflectedLight.directDiffuse-lampLight)*uLeaf*(.08+1.15*o2*o2)*mix(.30,1.,smoothstep(.12,.85,vUp))*crownSun(cn,uSun,vC.y)+lampLight*(.10+.60*o2); ${THROUGH('-cd') + BOUNCE('vUp*15.')}`); };
  m.customProgramCacheKey = () => 'nearTree' + !!grown;
  const ms = data.k.map(def => { const g = nearGeometry(def, data.w, data.h); for (const n of ['iP', 'iS']) { const a = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0; const q = new T.Mesh(g, m); q.frustumCulled = false; root.add(q); return q; });
  const cell = new Map(), key = (a, b) => a * 100003 + b; for (const l of list) { const k = key(Math.floor(l[0] / 16), Math.floor(l[2] / 16)); (cell.get(k) || cell.set(k, []).get(k)).push({ d: 0, l }); }
  let lx = 1e9, lz = 0, ld = 0; const n = new Int32Array(ms.length), see = [], R2 = R_NEAR * R_NEAR;
  return (c, dir) => { if (gap.value >= R_NEAR) { for (const q of ms) q.visible = false; lx = 1e9; return; } const an = Math.atan2(dir.x, dir.z); if (Math.hypot(c.x - lx, c.z - lz) < .5 && Math.abs(an - ld) < .06) return; lx = c.x; lz = c.z; ld = an; n.fill(0); see.length = 0; const a = Math.floor(c.x / 16), b = Math.floor(c.z / 16);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const cl = cell.get(key(a + i, b + j)); if (!cl) continue; for (let u = 0; u < cl.length; u++) { const e = cl[u], l = e.l, dx = l[0] - c.x, dz = l[2] - c.z, d2 = dx * dx + dz * dz; if (d2 > R2 || dx * dir.x + dz * dir.z < -5 - lean) continue; e.d = d2; see.push(e); } }
    see.sort((a, b) => a.d - b.d);
    for (let u = 0; u < see.length; u++) { /* the nearest first: they hide the others */ const l = see[u].l, k = l[6]; if (n[k] >= cap) continue; const at = ms[k].geometry.attributes, q = n[k]++ * 4, iP = at.iP.array, iS = at.iS.array; iP[q] = l[0]; iP[q + 1] = l[1]; iP[q + 2] = l[2]; iP[q + 3] = l[3]; iS[q] = l[4] / SIZE[k][0]; iS[q + 1] = l[5] / SIZE[k][1]; iS[q + 2] = k + (l[9] || 0) * 10; iS[q + 3] = l[7]; }
    for (let k = 0; k < ms.length; k++) { const q = ms[k], cnt = n[k]; q.geometry.instanceCount = cnt; q.visible = cnt > 0; if (cnt > 0) { const at = q.geometry.attributes; at.iP.clearUpdateRanges(); at.iP.addUpdateRange(0, cnt * 4); at.iP.needsUpdate = true; at.iS.clearUpdateRanges(); at.iS.addUpdateRange(0, cnt * 4); at.iS.needsUpdate = true; } } };
}

// ---- short grass: patches of real blades around the camera ----
function grass(env, st, root, hq, skip) {
  const N = hq ? 480 : 130, FAR = hq ? 230 : 75, RN = hq ? 10 : 5, RF = hq ? 34 : 22, q = rng(91), P = [], B = [], C = [], I = [], S = 1.15;
  let tuft = null; for (let b = 0; b < N; b++) { if (b % 9 === 0) tuft = [(q() - .5) * S, (q() - .5) * S, .6 + q() * .8, q()]; const lone = q() < .45, x = lone ? (q() - .5) * S : tuft[0] + (q() + q() - 1) * .13, z = lone ? (q() - .5) * S : tuft[1] + (q() + q() - 1) * .13, a = q() * 6.283, h = (lone ? .45 : tuft[2]) * (.55 + q() * .75), bend = .35 + q() * .95, w = .0020 + q() * .0024, dx = Math.sin(a), dz = Math.cos(a), id = b / N, hue = Math.min(1, Math.max(0, tuft[3] * .7 + q() * .4 - .05));
    const at = P.length / 3; for (const [t, sd] of [[0, -1], [0, 1], [.5, -1], [.5, 1], [1, 0]]) { P.push(x, t, z); B.push(dx, dz, sd * w * (t === .5 ? .85 : 1), h); C.push(id, hue, bend, q()); } I.push(at, at + 1, at + 3, at, at + 3, at + 2, at + 2, at + 3, at + 4); }
  const base = {}; base.position = new T.Float32BufferAttribute(P, 3); base.normal = new T.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3); base.aB = new T.Float32BufferAttribute(B, 4); base.aC = new T.Float32BufferAttribute(C, 4);
  const u = { uCam: cam, uT: env.TIME, uSun: env.SUN, uSunC: env.SUNC, uLeaf: env.LEAF, uR: { value: new T.Vector3(RN, RF, FAR / N) } }, m = new T.MeshLambertMaterial({ side: T.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aB,aC,iP,iS; attribute vec2 iN; uniform vec3 uCam,uR; uniform float uT; varying vec3 vCol; varying float vT_; varying vec3 vW;`)
      .replace('#include <beginnormal_vertex>', 'float cy=cos(iP.w), sy=sin(iP.w); mat3 ry=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy); vec3 bn=ry*vec3(aB.x,0.,aB.y); vec3 objectNormal=normalize(vec3(-iN.x,1.,-iN.y)+bn*.38*(aC.w-.5)*2.);')
      .replace('#include <begin_vertex>', `float t=position.y; vec3 rt=ry*vec3(position.x,0.,position.z); vec3 wp=iP.xyz+rt; wp.y+=dot(iN,rt.xz); float ds=distance(uCam,wp);
        float keep=step(aC.x,iS.z)*(1.-smoothstep(uR.y*.55,uR.y*.97,ds+aC.w*4.-2.))*mix(1.,1.-smoothstep(uR.x*.62,uR.x*.95,ds),step(uR.z,aC.x));
        float h=aB.w*iS.x*keep; vec3 side=normalize(cross(vec3(0.,1.,0.),bn)); float wd=aB.z*(1.+ds*.17)*step(.02,keep);
        vec2 wind=vec2(sin(uT*2.1+wp.x*.9+wp.z*.4),cos(uT*1.7+wp.z*.8))*.10; vec3 transformed=wp+side*wd+vec3(0.,h*t*(1.-aC.z*.28*t),0.)+vec3(bn.x+wind.x,0.,bn.z+wind.y)*h*aC.z*t*t*.75; transformed.y-=.012; vT_=t; vW=transformed;
        float dry=clamp(iS.y+(aC.y-.5)*.75,0.,1.); vCol=mix(mix(vec3(.165,.185,.055),vec3(.285,.285,.100),aC.w),mix(vec3(.34,.265,.120),vec3(.52,.40,.200),aC.w),smoothstep(.30,.80,dry)); vCol*=.72+.55*aC.y; vCol=mix(vec3(.105,.092,.048),vCol,smoothstep(-.10,.55,t+.10));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol; varying float vT_; varying vec3 vW; uniform vec3 uSun,uSunC,uCam; uniform float uLeaf;').replace('#include <map_fragment>', 'diffuseColor.rgb=vCol;')
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=.85+.65*vT_; float bk=pow(max(dot(normalize(vW-uCam),uSun),0.),2.); reflectedLight.directDiffuse=(lampLight+(reflectedLight.directDiffuse-lampLight)*uLeaf)*(.45+.55*vT_)*(1.+1.1*bk*vT_);`); };
  m.customProgramCacheKey = () => 'grass';
  const mk = (count, cap, tri) => { const g = new T.InstancedBufferGeometry(); Object.entries(base).forEach(([k, v]) => g.setAttribute(k, v)); g.setIndex(tri ? Array.from({ length: count * 3 }, (_, i) => (i / 3 | 0) * 5 + [0, 1, 4][i % 3]) : I.slice(0, count * 9)); for (const [k, n] of [['iP', 4], ['iS', 4], ['iN', 2]]) { const a = new T.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; const o = new T.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.cap = cap; root.add(o); return o; };
  const near = mk(N, hq ? 420 : 170), far = mk(FAR, hq ? 1300 : 640, true);
  // patches on a 1 m lattice along the verges, cut in cells
  const cell = new Map(), used = new Set(), D = 1, w = rng(17);
  for (let i = 0; i < st.N; i++) for (let o = -13; o <= 13; o++) { const off = Math.sign(o || 1) * (W + .30 + (Math.abs(o) - 1) * 1.0); if (!o || Math.abs(o) > 13) continue; const cx = st.X[i] + Math.cos(st.T[i]) * off, cz = st.Z[i] - Math.sin(st.T[i]) * off; for (const e of [0, 1]) put(cx + Math.sin(st.T[i]) * e, cz + Math.cos(st.T[i]) * e, i); }
  for (const i of [0, st.N - 1]) for (let a = -22; a <= 22; a++) for (let b = -22; b <= 22; b++) put(st.X[i] + a, st.Z[i] + b, i); // where the road runs out
  function put(px, pz, i) { const a = Math.round(px / D), b = Math.round(pz / D), k = a * 100003 + b; if (used.has(k)) return; used.add(k);
    const x = a * D + (w() - .5) * .4, z = b * D + (w() - .5) * .4, L = st.locate(x, z, i), d = L.d - st.wide(L.s); if (d < .28 || d > 13 + W || skip(x, z)) return; const n1 = st.fbm(x * .11, z * .11, 2), n2 = st.fbm(x * .03 + 40, z * .03, 2), rim = Math.min(1, (d - .15) / 1.1); let dens = Math.min(1, rim * (d < 5 ? .95 : 1.12 - d * .055) + n1 * 1.25); if (d < 1.5 && n1 * 2.2 + (d - .15) * .55 + (w() - .5) * .5 < .12) return; /* grass comes to the road in tongues, not along a line */ if (dens < .10) return;
    const y = st.ground(x, z, i), gx = (st.ground(x + .5, z, i) - y) * 2, gz = (st.ground(x, z + .5, i) - y) * 2, h = (.12 + .20 * Math.min(1, d / 1.6)) * (1 + n2 * .9 + n1 * .5) * (.8 + w() * .4), dry = Math.min(1, Math.max(0, .42 + n2 * 1.3 + n1 * .5 + .38 * Math.max(0, 1 - d / 1.4))); const ck = Math.floor(x / 12) * 100003 + Math.floor(z / 12); (cell.get(ck) || cell.set(ck, []).get(ck)).push([x, y, z, w() * 6.283, Math.max(.07, h), dry, dens, w(), Math.max(-1.2, Math.min(1.2, gx)), Math.max(-1.2, Math.min(1.2, gz))]); }
  let lx = 1e9, lz = 0, ld = 0; const n = [0, 0], RF2 = RF * RF, RN2 = RN * RN, R = Math.ceil(RF / 12), pair = [near, far];
  return (c, dir) => { const an = Math.atan2(dir.x, dir.z); if (Math.hypot(c.x - lx, c.z - lz) < .5 && Math.abs(an - ld) < .06) return; lx = c.x; lz = c.z; ld = an; n[0] = n[1] = 0; const a = Math.floor(c.x / 12), b = Math.floor(c.z / 12), l = Math.hypot(dir.x, dir.z) || 1, ux = dir.x / l, uz = dir.z / l;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const cl = cell.get((a + i) * 100003 + (b + j)); if (!cl) continue; for (let u = 0; u < cl.length; u++) { const p = cl[u], dx = p[0] - c.x, dz = p[2] - c.z, d2 = dx * dx + dz * dz; if (d2 > RF2) continue; const f = dx * ux + dz * uz + lean, sd = Math.abs(dx * uz - dz * ux); if (f < -1.5 || sd > f * 1.25 + 3.5) continue; const k = d2 < RN2 ? 0 : 1, o = k ? far : near; if (n[k] >= o.cap) continue; const q_ = n[k]++, q4 = q_ * 4, q2 = q_ * 2, at = o.geometry.attributes, iP = at.iP.array, iS = at.iS.array, iN = at.iN.array; iP[q4] = p[0]; iP[q4 + 1] = p[1]; iP[q4 + 2] = p[2]; iP[q4 + 3] = p[3]; iS[q4] = p[4]; iS[q4 + 1] = p[5]; iS[q4 + 2] = p[6]; iS[q4 + 3] = p[7]; iN[q2] = p[8]; iN[q2 + 1] = p[9]; } }
    for (let k = 0; k < 2; k++) { const o = pair[k], cnt = n[k]; o.geometry.instanceCount = cnt; o.visible = cnt > 0; if (cnt > 0) { const at = o.geometry.attributes; at.iP.clearUpdateRanges(); at.iP.addUpdateRange(0, cnt * 4); at.iP.needsUpdate = true; at.iS.clearUpdateRanges(); at.iS.addUpdateRange(0, cnt * 4); at.iS.needsUpdate = true; at.iN.clearUpdateRanges(); at.iN.addUpdateRange(0, cnt * 2); at.iN.needsUpdate = true; } } };
}

// ---- ferns, logs, stumps, fallen sticks ----
function floor(env, st, root, hq, addHit, skip) {
  const q = rng(st.def.seed * 3 + 5), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), col = new T.Color(), geo = [...X.pj.map(o => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(o.U, 2)); g.setIndex(o.I); return g; }), ...[...env.A.timber.fallen, ...env.A.timber.stump].map(shape)], own = X.pj.length, sets = geo.map(() => []); X.pj.forEach((o, k) => { if (o.i === 4) { const n = geo[k].attributes.normal; for (let i = 0; i < n.count; i++) { V.fromBufferAttribute(n, i).multiplyScalar(.45); V.y += .75; V.normalize(); n.setXYZ(i, V.x, V.y, V.z); } } });
  const id = i => X.pj.map((o, k) => o.i === i ? k : -1).filter(k => k >= 0), fern = id(4), stick = id(5), log = [own, own + 1], stump = [own + 2, own + 3];
  const spot = (lo, hi) => { for (let k = 0; k < 12; k++) { const i = Math.floor(q() * (st.N - 2)), o = (q() < .5 ? -1 : 1) * (W + lo + q() * (hi - lo)), x = st.X[i] + Math.cos(st.T[i]) * o, z = st.Z[i] - Math.sin(st.T[i]) * o, L = st.locate(x, z, i); if (L.d < W + lo - .2 || skip(x, z)) continue; return [x, z, i]; } return null; };
  const UP = new T.Vector3(0, 1, 0), QA = new T.Quaternion();
  const put = (k, x, z, i, yaw, s, sink, tilt = 0) => { const y = st.ground(x, z, i), gx = (st.ground(x + .4, z, i) - y) * 2.5, gz = (st.ground(x, z + .4, i) - y) * 2.5, up = V.set(-gx, 1, -gz).normalize(); QA.setFromUnitVectors(UP, up).multiply(Q.setFromEuler(E.set(tilt, yaw, 0))); M.compose(V.set(x, y - sink, z), QA, S.setScalar(s)); const c = (fern.includes(k) ? 1 : stick.includes(k) ? 2.6 : 1.9) * (.8 + q() * .4); sets[k].push({ x, z, m: M.toArray(), c }); };
  const len = st.N * 2; for (let n = 0; n < len / (hq ? 7 : 16); n++) { const p = spot(1.2, 13); if (!p) continue; const m = 3 + Math.floor(q() * 6); for (let j = 0; j < m; j++) { const x = p[0] + (q() + q() - 1) * 1.7, z = p[1] + (q() + q() - 1) * 1.7; if (st.locate(x, z, p[2]).d < W + .8) continue; put(fern[Math.floor(q() * fern.length)], x, z, p[2], q() * 6.28, .75 + q() * .85, .03); } }
  for (let n = 0; n < len / 34; n++) { const p = spot(3.2, 13); if (!p) continue; const k = q() < .55 ? 0 : 1, yaw = q() * 6.28, s = (k ? .75 : 1) * (.8 + q() * .55); put(log[k], p[0], p[1], p[2], yaw, s, k ? .10 * s : .02); for (const f of [-1, 0, 1]) addHit(p[0] + Math.cos(yaw) * f * (k ? 1.4 : 1.1) * s, p[1] - Math.sin(yaw) * f * (k ? 1.4 : 1.1) * s, k ? .34 * s : .13 * s); }
  for (let n = 0; n < len / 48; n++) { const p = spot(2.8, 12); if (!p) continue; const s = .5 + q() * .35; put(stump[q() < .5 ? 0 : 1], p[0], p[1], p[2], q() * 6.28, s, .05); addHit(p[0], p[1], .45 * s); }
  for (let n = 0; n < len / (hq ? 3.2 : 8); n++) { const p = spot(.7, 10); if (p) put(stick[Math.floor(q() * stick.length)], p[0], p[1], p[2], q() * 6.28, .7 + q() * 1.1, -.02); }
  const lam = (tint, two) => { const m = new T.MeshLambertMaterial({ map: X.props, color: tint, side: two ? T.DoubleSide : T.FrontSide, alphaTest: two ? .4 : 0 }); return two ? solid(m) : m; }, leafy = lam(0xffffff, true), wood = lam(0xffffff, false), bark = new T.MeshLambertMaterial({ map: env.A.wood, normalMap: env.A.woodn }); leafy.color.setRGB(3.1, 2.5, 1.6);
  const C = 24, key = (a, b) => a * 100003 + b;
  const pool = sets.map((l, k) => { const f = fern.includes(k), R = f ? (hq ? 34 : 18) : stick.includes(k) ? (hq ? 30 : 16) : (hq ? 95 : 55), cap = f ? 130 : stick.includes(k) ? 60 : 40, m = new T.InstancedMesh(geo[k], f ? leafy : k < own ? wood : bark, cap); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = !f && !stick.includes(k); m.setColorAt(0, col.set(0xffffff)); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); root.add(m);
    const cell = new Map(); for (const p of l) { const ck = key(Math.floor(p.x / C), Math.floor(p.z / C)); (cell.get(ck) || cell.set(ck, []).get(ck)).push(p); }
    return { cell, R, R2: R * R, cr: Math.ceil(R / C), m }; });
  let lx = 1e9, lz = 0, ld = 0; return (c, dir) => { const an = Math.atan2(dir.x, dir.z); if (Math.hypot(c.x - lx, c.z - lz) < .7 && Math.abs(an - ld) < .08) return; lx = c.x; lz = c.z; ld = an; const a = Math.floor(c.x / C), b = Math.floor(c.z / C);
    for (let u = 0; u < pool.length; u++) { const { cell, R, R2, cr, m } = pool[u], cap = m.instanceMatrix.count, A = m.instanceMatrix.array, K = m.instanceColor.array; let n = 0;
      for (let i = -cr; i <= cr && n < cap; i++) for (let j = -cr; j <= cr && n < cap; j++) { const cl = cell.get(key(a + i, b + j)); if (!cl) continue; for (let t = 0; t < cl.length && n < cap; t++) { const p = cl[t], dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz; if (d2 > R2 || dx * dir.x + dz * dir.z < -4 - lean) continue; const f = Math.min(1, (R - Math.sqrt(d2)) / (R * .2)), o = n * 16, pm = p.m; for (let e = 0; e < 12; e++) A[o + e] = pm[e] * f; A[o + 12] = pm[12]; A[o + 13] = pm[13]; A[o + 14] = pm[14]; A[o + 15] = pm[15]; const q3 = n * 3; K[q3] = K[q3 + 1] = K[q3 + 2] = p.c; n++; } }
      m.count = n; m.visible = n > 0; if (n > 0) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true; } } };
}

// Real shrubs instead of some of the round clumps of grass. Each kind keeps to its own ground: juniper where it is open, willow in the low places.
export const bushMaterial = (env, A) => plantMaterial(env, A.sh, A.shn, 8, 2, 4, 2, true, false, BUSHES);
let sown = 0; export function bushes(st, out) { // returns: put a shrub here? With random numbers of their own, because the others decide where rocks and trees stand.
  const q = rng(st.def.seed * 29 + 17 + sown++ % 2 * 4); return (x, z, i, part) => { const a = q(), b = q(), c = q(), d = q(), n = st.fbm(x * .06 + 81, z * .06 + 5, 2), m = st.fbm(x * .023 + 17, z * .023 + 63, 2); if (a > part * (1 + n * 3)) return false; const k = b < .14 ? 3 : m > .10 ? (b < .75 ? 0 : 2) : m > -.10 ? (b < .72 ? 2 : 1) : (b < .75 ? 1 : 2), s = (k === 0 ? .55 : .62) + c * c * .75;
    out.push([x, st.ground(x, z, i) - .06, z, d * 6.283, BUSH[k][0] * s, BUSH[k][1] * s * (.9 + b * .3), k, .82 + d * .36]); return true; };
}

// env: { A, TIME, SUN, SUNC }; returns the function to call each frame with the car and the camera's place
export function buildPlants({ env, st, root, lods, hq, r, addHit, cz, hk, glades = [] }) {
  const t0 = performance.now();
  const { A } = env, { x0, z0, nx, nz, D, dist } = st.grid, WX = (nx - 1) * D, WZ = (nz - 1) * D, group = (l, size, mats, shadow, far) => { const cc = new Map(), o = [], s = env.SUN.value, sun = p => p[0] * s.x + (p[1] + p[4] / 2) * s.y + p[2] * s.z; if (shadow) l = l.slice().sort((a, b) => sun(b) - sun(a)); /* nearest to the sun first: in the shadow maps they hide the ones behind */ for (const p of l) { const k = Math.floor(p[0] / size) + ',' + Math.floor(p[2] / size); (cc.get(k) || cc.set(k, []).get(k)).push(p); } for (const q of cc.values()) { const m = plants(q, mats, shadow); root.add(m); lods.push([m, far]); o.push(m); } return o; };
  const L_ = [], N_ = [], ups = [];
  { const w = rng(st.def.seed * 7 + 5), v = rng(st.def.seed * 23 + 9), used = new Map(), free = (x, z, r_) => { const a = Math.floor(x / 4), b = Math.floor(z / 4); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of used.get(hk(a + i, b + j)) || []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < r_ * r_) return false; const k = hk(a, b); (used.get(k) || used.set(k, []).get(k)).push([x, z]); return true; };
    const want = Math.round(WX * WZ / (hq ? 17 : 27)); for (let i = 0; i < want; i++) { const x = x0 + r() * WX, z = z0 + r() * WZ, d0 = dist[Math.round((z - z0) / D) * nx + Math.round((x - x0) / D)]; if (d0 < W + 1.5 || d0 > 170) continue; const clear = st.fbm(x * .017, z * .017, 2); if (clear < -.30 && d0 > 12) continue; if (r() > (d0 < 45 ? 1 : d0 < 90 ? .72 : .5)) continue;
      const L = d0 < 26 ? st.locate(x, z) : null, d = L ? L.d : d0; if (d < W + 3.1 || (d < W + 5.5 && r() < .5)) continue; if (cz.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 64)) continue;
      const zone = st.fbm(x * .011 + 9, z * .011, 2) + (r() - .5) * .30, edge = d < 15; let k = edge && r() < .42 ? (r() < .28 ? 7 : r() < .72 ? 3 : 6) : zone > .06 ? (r() < .55 ? 4 : 5) : (r() < .38 ? 0 : r() < .6 ? 1 : 2); if (!edge && r() < .13) k = zone > .06 ? 6 : 3;
      const small = k === 3 || k === 6 || k === 7, sc = k === 7 ? 1.15 + r() * .7 : small ? .38 + r() ** 1.4 * .72 : .72 + r() * .42; if (!free(x, z, small ? 1.4 : 2.5)) continue;
      const yaw = r() * 6.283, tint = .74 + r() * .46; if (glades.some(([a, b, R]) => (a - x) ** 2 + (b - z) ** 2 < R * R)) continue; // room for a building
      // Which dress it wears has its own random numbers, so that every tree keeps its place. Larches stand in groups, birches also deeper in the wood.
      const a = w(), larch = st.fbm(x * .021 + 40, z * .021 + 7, 2); let kd = k, sz = sc; if (k === 3 && !edge && a < .45) { kd = 7; sz = 1.1 + w() * .6; }
      const so = kd === 7 ? (a < .20 ? 1 : a < .32 ? 3 : a < .48 ? 1 : a < .64 ? 2 : a < .80 ? 3 : 0) : (kd === 2 || kd === 3) && larch > .10 && a > .35 ? 4 : kd < 4 && a > .975 ? 5 : 0, [, fh, fw, sink] = SORT[so] || [, 1, 1, 0], h = TREE[kd][0] * sz * fh;
      // Birches, larches and half of the rowans are grown ones; spruces stand in groups between the scanned firs.
      const e = v(), spruce = st.fbm(x * .017 + 13, z * .017 + 51, 2) * 1.3 + .42, g = so === 4 ? 2 : so === 1 ? 1 : kd === 7 && so !== 3 && e < .6 ? 3 : kd < 4 && !so && e < spruce ? 0 : -1;
      const ty = d > st.EDGE ? st.gridY(x, z) : st.ground(x, z, L ? L.i : -1);
      if (g >= 0) { const H = h * (g === 1 ? 1.22 : g === 3 ? 1.12 : 1), k = .92 + v() * .2; N_.push([x, ty - .10, z, yaw, H, H * GROWN[g][1] / GROWN[g][0] * k * (g === 0 && H < 7 ? 1.25 : 1), g, .80 + (tint - .74) * .75, d]); }
      else L_.push([x, ty - .12 - h * sink, z, yaw, h, TREE[kd][1] * sz * fw, kd, tint, d, so]); if (d < 40) addHit(x, z, small ? .12 : .20); }
    for (const [l, mats] of [[L_, plantMaterial(env, A.tr, A.trn, 16, 4, 8, 2, false, hq)], [N_, plantMaterial(env, A.tr2, A.tr2n, 16, 2, 8, 2, false, hq, TREES)]]) group(l, 80, mats, true, hq ? 460 : 380).forEach((m, _, l) => { m.renderOrder = .5; /* after all that is near, before the ground */ if (!_) ups.push(tidy(l)); }); if (hq) for (const l of [L_, N_]) ups.push(nearTrees(env, l.filter(l => l[8] < 48), root, l === N_)); }
  const skip = () => false;
  { // taller clumps standing in the short grass
    const l = [], b = [], shrub = bushes(st, b); for (let i = 0; i < st.N; i++) for (let k = 0; k < (hq ? 24 : 15); k++) { const sd = r() < .5 ? -1 : 1, q = r(), o = sd * (W + .75 + q ** 1.35 * 12), a = st.T[i], j = r() * 2, x = st.X[i] + Math.cos(a) * o - Math.sin(a) * j, z = st.Z[i] - Math.sin(a) * o - Math.cos(a) * j, L = st.locate(x, z, i); if (L.d < W + .7) continue; const u = st.fbm(x * .09, z * .09, 2), v = st.fbm(x * .035 + 30, z * .035, 2), near = L.d - W; if (r() > (near < 4.5 ? .55 + u * 1.6 : .34 + u * 1.5)) continue;
        const t = r() + v * .9, kd = near < 1.4 ? (t < .6 ? 2 : 1) : t < .12 ? 0 : t < .30 ? 5 : t < .60 ? 1 : t < .84 ? 2 : t < .95 ? 4 : 3, sc = (near < 1.4 ? .55 : .62) + r() * .55, yaw = r() * 6.283, tint = .78 + r() * .42; if (near > 2.2 && kd !== 2 && shrub(x, z, i, .22)) continue; l.push([x, st.ground(x, z, i) - .05, z, yaw, CARD[kd][0] * sc * (kd === 2 ? 1.1 : .88), CARD[kd][1] * sc * 1.12, kd, tint]); }
    // Farther in, up to 30 m from the road, and all over the glades without trees, clumps stand in thickets with bare moss between them, so that open slopes do not look mown.
    // They have their own random numbers: those of r decide where rocks and trees stand.
    const w = rng(st.def.seed * 11 + 3); for (let i = 0; i < st.N; i++) for (let k = 0; k < (hq ? 18 : 8); k++) { const o = (w() < .5 ? -1 : 1) * (W + 3 + w() * 27), a = st.T[i], j = w() * 2, big = w(), t = w(), x = st.X[i] + Math.cos(a) * o - Math.sin(a) * j, z = st.Z[i] - Math.sin(a) * o - Math.cos(a) * j, u = st.fbm(x * .075 + 60, z * .075, 2), yaw = w() * 6.283, tint = .74 + w() * .4;
      const open = st.fbm(x * .017, z * .017, 2) < -.24 ? .30 : 0; if (w() > .24 + open + u * 3 || st.locate(x, z, i).d < W + (open ? 2.5 : 10) || glades.some(([p, q, R]) => (p - x) ** 2 + (q - z) ** 2 < R * R)) continue; const kd = t < .34 ? 0 : t < .54 ? 5 : t < .78 ? 1 : t < .92 ? 4 : 2, sc = .75 + big * .7; if (kd !== 2 && shrub(x, z, i, .26)) continue; l.push([x, st.ground(x, z, i) - .07, z, yaw, CARD[kd][0] * sc, CARD[kd][1] * sc, kd, tint]); }
    // Sunny ground away from the trees is meadow: many small tufts, thick in some places and thin in others, lower than the clumps above.
    const wood = new Map(); for (const p of [...L_, ...N_]) { const k = hk(Math.floor(p[0] / 6), Math.floor(p[2] / 6)); (wood.get(k) || wood.set(k, []).get(k)).push(p); }
    const shaded = (x, z) => { const a = Math.floor(x / 6), b = Math.floor(z / 6); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of wood.get(hk(a + i, b + j)) || []) if (p[4] > 6 && (p[0] - x) ** 2 + (p[2] - z) ** 2 < 6) return true; return false; };
    for (let i = 0; i < st.N; i++) for (let k = 0; k < (hq ? 30 : 26); k++) { const o = (w() < .5 ? -1 : 1) * (W + 1.6 + w() ** 1.3 * 20), a = st.T[i], j = w() * 2, big = w(), t = w(), yaw = w() * 6.283, tint = .60 + w() * .45, x = st.X[i] + Math.cos(a) * o - Math.sin(a) * j, z = st.Z[i] - Math.sin(a) * o - Math.cos(a) * j;
      if (w() > .78 + st.fbm(x * .31 + 20, z * .31, 2) * 1.5 || shaded(x, z) || st.locate(x, z, i).d < W + 1.2 || glades.some(([p, q, R]) => (p - x) ** 2 + (q - z) ** 2 < R * R)) continue; const kd = t < .24 ? 0 : t < .44 ? 2 : t < .86 ? 1 : 5, sc = .60 + big * big * .55; l.push([x, st.ground(x, z, i) - .05, z, yaw, CARD[kd][0] * sc * (kd === 2 ? 1.5 : .85), CARD[kd][1] * sc * 1.4, kd, tint]); }
    const mats = plantMaterial(env, A.ca, A.can, 8, 5, 4, 2, true, false); group(l, 40, mats, false, hq ? 120 : 80).forEach(m => m.receiveShadow = true); group(b, 60, bushMaterial(env, A), false, hq ? 150 : 90).forEach(m => m.receiveShadow = true); }
  ups.push(grass(env, st, root, hq, skip), floor(env, st, root, hq, addHit, skip));
  root.userData.ms = performance.now() - t0; const dir = new T.Vector3(); return root.userData.veg = (car, c, eye) => { cam.value.copy(c); lean = eye ? eye.lean : 0; if (eye) dir.copy(eye.look); else dir.set(car.x - c.x, 0, car.z - c.z); if (dir.length() < 2.2 && !eye) dir.set(-Math.sin(car.yaw), 0, -Math.cos(car.yaw)); /* from inside the car: where it points */ dir.normalize(); for (const f of ups) f(c, dir); };
}
