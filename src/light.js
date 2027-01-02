// Sun shadows and headlights.
// Shadows come from three maps, each drawn only when it has to be:
//   near  the 84 m around the car, drawn again every 8 m: a few groups of trees per picture, on a second map that then
//         takes the place of the first, so that no single picture has to wait for all of it; what the two have in common is
//         copied over, and only things that reach into the new part are drawn
//   far   the trees and the land of the whole stage, drawn once when the stage is built
//   car   the car alone, from a simplified model, drawn every frame; in fine quality also the loose stones around it
import * as T from 'three';
import { cloud, CLOUD } from './wind.js';

const swap = (name, from, to) => { const s = T.ShaderChunk[name], r = s.replace(from, to); if (r === s) throw new Error('three.js shader changed: ' + name); T.ShaderChunk[name] = r; };
swap('shadowmap_pars_fragment', /#endif\s*$/, `
  #if NUM_DIR_LIGHT_SHADOWS == 3
  // The maps hold plain depth, and the graphics chip itself compares it: one reading gives the share of the four points around a place that the sun reaches.
  float softCompare(highp sampler2DShadow m,vec3 p){ return texture(m,p); }
  // The mean over 3 x 3 such places, as PCFSoftShadowMap of three.js has it, from four readings: two neighbours at a time, nearer to the one that counts more.
  float wideCompare(highp sampler2DShadow m,vec2 size,vec3 p){ vec2 q=p.xy*size-.5,f=fract(q),b=floor(q)+.5,v=2.-f,w=1.+f; vec4 u=vec4(b-1.+1./v,b+1.+f/w)/size.xyxy; // points -1 and 0 weigh 1-f and 1, points 1 and 2 weigh 1 and f
    return (v.y*(v.x*texture(m,vec3(u.xy,p.z))+w.x*texture(m,vec3(u.zy,p.z)))+w.y*(v.x*texture(m,vec3(u.xw,p.z))+w.x*texture(m,vec3(u.zw,p.z))))/9.; }
  uniform float uDim; // how much of the sun the clouds take away; vSunAt.w: 1 in the middle of the shadow of one
  float sunSeen(){
    vec3 a=vSunAt.xyz,b=a*uSunMaps[0]+uSunMaps[1],c=a*uSunMaps[2]+uSunMaps[3]; float off=directionalLightShadows[2].shadowBias;
    #ifdef RELIEF
    c-=uSunMaps[4]; off*=.15; // the road throws no shadow on that map, so it need not keep clear of its own: stones two fingers high shade it
    #endif
    vec2 e=abs(a.xy*2.-1.),g=abs(b.xy*2.-1.),h=abs(c.xy*2.-1.);
    float k=smoothstep(.86,.98,max(e.x,e.y)),s=1.; vec3 cx=dFdx(c),cy=dFdy(c);
    if(k<1.) s=wideCompare(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,vec3(a.xy,a.z+directionalLightShadows[0].shadowBias));
    if(k>0.) s=mix(s,max(g.x,g.y)<.99?softCompare(directionalShadowMap[1],b):1.,k);
    if(max(h.x,h.y)<.99&&s>0.){ vec3 q=vec3(c.xy,min(c.z+off,.9999)); float w=directionalLightShadows[2].shadowRadius;
      #if NUM_SPOT_LIGHTS == 0
      #ifdef CLOSE // what the driver has right before the eyes: single steps of the map would show
      s=min(s,wideCompare(directionalShadowMap[2],directionalLightShadows[2].shadowMapSize,q));
      #else
      s=min(s,softCompare(directionalShadowMap[2],q));
      #endif
      #else // only at night, when the headlights are on
      { float a=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),t=0.,d=cx.x*cy.y-cx.y*cy.x; vec2 sl=abs(d)<1e-12?vec2(0.):clamp(vec2(cx.z*cy.y-cx.y*cy.z,cx.x*cy.z-cx.z*cy.x)/d,-2.,2.); /* the surface goes on under the spots read beside this one, or it would shade itself in dots */ for(int i=0;i<4;i++){ float r=w*sqrt((float(i)+.5)/4.); vec2 o=vec2(cos(a),sin(a))*r; t+=softCompare(directionalShadowMap[2],q+vec3(o,dot(sl,o)-.004)); a+=2.399963; } s=min(s,t*.25); }
      #endif
      } // the moon behind thin cloud throws no sharp edge
    return s; }
  #endif
#endif`);
swap('shadowmap_pars_fragment', 'uniform sampler2D directionalShadowMap[', 'uniform highp sampler2DShadow directionalShadowMap[');
// The three maps look along the same sun, so the place of a spot on one of them tells its place on the others: far less to hand over from the corners of a triangle to each spot in it.
const OVER = new Float32Array(4), DIM = { value: 0 }, MAPS = new Float32Array(15), COORD = 'varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];', ONE = u => `\n#if NUM_DIR_LIGHT_SHADOWS == 3\nvarying highp vec4 vSunAt;${u}\n#else\n${COORD}\n#endif\n`;
swap('shadowmap_pars_vertex', COORD, ONE(` uniform highp vec3 uSunMaps[5]; uniform highp vec4 uCloud; uniform float uDim; ${CLOUD}`)); /* uCloud: the shadows of clouds lie across the light like the far map does. They are wide and soft, so the corners of things are enough to tell them */ swap('shadowmap_pars_fragment', COORD, ONE(' uniform highp vec3 uSunMaps[5];'));
swap('shadowmap_vertex', /#pragma unroll_loop_start\s*for \( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i \+\+ \) \{[\s\S]*?#pragma unroll_loop_end/, m => `#if NUM_DIR_LIGHT_SHADOWS == 3
  vSunAt=vec4((directionalShadowMatrix[0]*(worldPosition+vec4(shadowWorldNormal*directionalLightShadows[0].shadowNormalBias,0.))).xyz,0.); if(uDim>0.) vSunAt.w=cloud((vSunAt.xyz*uSunMaps[0]+uSunMaps[1]).xy*uCloud.xy+uCloud.zw);
#else
${m}
#endif`);
for (const k of ['standard', 'physical', 'lambert', 'phong', 'shadow']) if (T.ShaderLib[k]) Object.assign(T.ShaderLib[k].uniforms, { uSunMaps: { value: MAPS }, uCloud: { value: OVER }, uDim: DIM });
function maps(ls) { const a = ls[0].shadow.matrix.elements; ls.slice(1).forEach((l, k) => { const b = l.shadow.matrix.elements; for (let i = 0; i < 3; i++) { let c = i; for (const q of [i + 4, i + 8]) if (Math.abs(a[q]) > Math.abs(a[c])) c = q; const f = a[c] ? b[c] / a[c] : 0; MAPS[k * 6 + i] = f; MAPS[k * 6 + 3 + i] = b[12 + i] - f * a[12 + i]; if (k) MAPS[12 + i] = b[4 + i] * .032; } }); } // the last three: 3 cm upwards on the map of the car
swap('lights_fragment_begin', /DirectionalLight directionalLight;[\s\S]*?#pragma unroll_loop_end/, `
  vec3 lampLight=reflectedLight.directDiffuse; // what the headlights gave, for plants that treat it apart from the sun
  #if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
  IncidentLight spot0=directLight;
  #endif
  DirectionalLight directionalLight=directionalLights[0]; getDirectionalLightInfo(directionalLight,directLight); float sunHere=1.; // how much of the sun nothing keeps away, for plants that it shines through
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
  directLight.color*=1.-uDim*vSunAt.w;
  if(receiveShadow){ sunHere=sunSeen(); directLight.color*=sunHere; }
  #endif
  #ifdef RELIEF
  directLight.color*=gSun; // ruts and heaps shade themselves, see skin.js
  #endif
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);`);
// The surroundings mirrored in a rough surface look the same as their light from all around, which has just been read: no second reading for them.
swap('lights_fragment_maps', 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
  #if defined( RE_IndirectDiffuse ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
  #if defined( MATTE )
  radiance+=iblIrradiance*RECIPROCAL_PI;
  #elif defined( DOME )
  { vec3 r=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix); radiance+=mix(texture2D(tDome,r.xz/(1.+abs(r.y))*.5+.5).rgb*envMapIntensity,iblIrradiance*RECIPROCAL_PI,smoothstep(.3,.8,material.roughness)); }
  #else
  if(material.roughness>.8) radiance+=iblIrradiance*RECIPROCAL_PI; else radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness);
  #endif
  #else
  radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness);
  #endif`); // MATTE: a surface that is rough all over. DOME: one that only ever mirrors the sky (the ground), as one small picture shows it
// What rough, dull surfaces mirror of their surroundings is faint: the light that bounces twice between their grains is left out.
swap('lights_physical_pars_fragment', 'vec3 singleScattering = vec3( 0.0 );', `#if defined( MATTE ) || defined( DOME )
  #ifdef PLAIN
  float g=1.-material.roughness,q=1.-saturate(dot(geometryNormal,geometryViewDir)); float f=q*q*q*q*q*g*g; vec3 once=material.specularColor*(1.-f)+f*.8;
  #else
  vec2 fab=DFGApprox(geometryNormal,geometryViewDir,material.roughness); vec3 once=material.specularColor*fab.x+material.specularF90*fab.y;
  #endif
  reflectedLight.indirectSpecular+=radiance*once; reflectedLight.indirectDiffuse+=material.diffuseColor*(1.-once)*irradiance*RECIPROCAL_PI; return;
  #endif
  vec3 singleScattering = vec3( 0.0 );`);
// PLAIN: smooth quality's ground. The sun's gloss is that of dry ground there: the glint on wet spots, a few points wide, is left out.
swap('lights_physical_pars_fragment', 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', `#ifdef PLAIN
  { float vh=dot(geometryViewDir,normalize(directLight.direction+geometryViewDir)); reflectedLight.directSpecular+=irradiance*(.04+.96*exp2((-5.55473*vh-6.98316)*vh))*.17/(dotNL+saturate(dot(geometryNormal,geometryViewDir))+.02); }
  #else
  reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
  #endif`);
// Light from all around, by direction: nine colours are enough for it, since it changes so slowly. That takes a few sums where three.js looks for the right face
// of a picture of the surroundings and reads it, for every spot of every surface.
const AROUND = new Float32Array(27), SOFT = new Float32Array(27), SUM = 'uniform vec3 uAround[9]; vec3 around(vec3 q){ return max(vec3(0.),uAround[0]+uAround[1]*q.x+uAround[2]*q.y+uAround[3]*q.z+uAround[4]*(q.x*q.y)+uAround[5]*(q.y*q.z)+uAround[6]*(q.z*q.x)+uAround[7]*(q.y*q.y)+uAround[8]*(q.x*q.x-q.z*q.z)); }';
swap('envmap_physical_pars_fragment', '#ifdef USE_ENVMAP', `#ifdef USE_ENVMAP\n${SUM}\n#ifdef DOME\nuniform sampler2D tDome;\n#endif`);
swap('envmap_physical_pars_fragment', /vec4 envMapColor = textureCubeUV\( envMap, envMapRotation \* worldNormal, 1\.0 \);\s*return PI \* envMapColor\.rgb \* envMapIntensity;/, 'return PI*envMapIntensity*around(worldNormal);');
for (const k of ['standard', 'physical']) T.ShaderLib[k].uniforms.uAround = { value: AROUND };
// Plants and people are of a simpler material, which three.js lights with the sun and two colours of sky and ground only. In the shade they would be three times as dark as
// the ground that they stand on: they get the surroundings as well. SOFT: the nine colours in the strength in which the ground gets them.
T.ShaderLib.lambert.uniforms.uAround = { value: SOFT }; swap('lights_lambert_pars_fragment', /^/, `\n${SUM}\n`); swap('lights_fragment_maps', /$/, '\n#if defined( RE_IndirectDiffuse ) && defined( LAMBERT )\n  irradiance+=around(inverseTransformDirection(geometryNormal,viewMatrix));\n#endif\n');
// Needles, leaves and blades of grass fill most of the picture, many deep. Their normals are known as directions of the world, and so is the sun, so their light is worked out right there: three.js
// would turn each normal into the view of the camera, and back again for the light from all around. SKIES: the nine colours for them, with the two colours of sky and ground already in them.
const SKIES = new Float32Array(27); T.ShaderLib.lambert.uniforms.uSkies = { value: SKIES };
const LEAF = `uniform vec3 uSkies[9]; vec3 skies(vec3 q){ return max(vec3(0.),uSkies[0]+uSkies[1]*q.x+uSkies[2]*q.y+uSkies[3]*q.z+uSkies[4]*(q.x*q.y)+uSkies[5]*(q.y*q.z)+uSkies[6]*(q.z*q.x)+uSkies[7]*(q.y*q.y)+uSkies[8]*(q.x*q.x-q.z*q.z)); }
  #ifdef USE_FOG
  #define SUNWARD uSun
  #define SHADED(n) mix(vShade.y,vShade.x,.5+.5*(n).y)
  #define FOOTLIGHT vShade.y
  #else // the row of trees in the car's paint (air.js) stands nowhere, and has a sun of its own
  #define SUNWARD directionalLights[0].direction
  #define SHADED(n) 1.
  #define FOOTLIGHT 1.
  #endif
  // n: the normal, at: the place, both seen from the camera's place: at as the camera is turned
  vec3 lampsOn(vec3 n,vec3 at){ vec3 s=vec3(0.);
    #if NUM_SPOT_LIGHTS > 0
    vec3 v=(viewMatrix*vec4(n,0.)).xyz; IncidentLight l; for(int i=0;i<NUM_SPOT_LIGHTS;i++){ getSpotLightInfo(spotLights[i],at,l); s+=max(0.,dot(v,l.direction))*l.color; }
    #endif
    return s; }
  // The same for a blade of grass. Lamps shine nearly level, and a blade stands upright and is thin: whichever side they light, the other one glows too. flat_: where its flat side faces. With n alone, which mostly looks up, every other blade would be black.
  vec3 lampsThrough(vec3 n,vec3 flat_,vec3 at){ vec3 s=vec3(0.);
    #if NUM_SPOT_LIGHTS > 0
    vec3 v=(viewMatrix*vec4(n,0.)).xyz, w=(viewMatrix*vec4(flat_,0.)).xyz; IncidentLight l; for(int i=0;i<NUM_SPOT_LIGHTS;i++){ getSpotLightInfo(spotLights[i],at,l); s+=(.5*max(0.,dot(v,l.direction))+.06+.20*abs(dot(w,l.direction)))*l.color; }
    #endif
    return s; }
`;
// How much of the sun the corner of a leaf gets, as far as the clouds go; and a spot of it, past what stands in the way. One reading of each map is enough: leaves are finer than the soft edge that the ground gets.
const LEAF_CLOUD = `float clear_(){
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
    return 1.-uDim*vSunAt.w;
    #else
    return 1.;
    #endif
  }
`, LEAF_SUN = `float sunOn(){
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
    if(receiveShadow){ vec3 a=vSunAt.xyz,b=a*uSunMaps[0]+uSunMaps[1],c=a*uSunMaps[2]+uSunMaps[3]; vec2 e=abs(a.xy*2.-1.),g=abs(b.xy*2.-1.),h=abs(c.xy*2.-1.); float k=smoothstep(.86,.98,max(e.x,e.y)),s=1.;
      if(k<1.) s=textureLod(directionalShadowMap[0],vec3(a.xy,a.z+directionalLightShadows[0].shadowBias),0.); if(k>0.) s=mix(s,max(g.x,g.y)<.99?textureLod(directionalShadowMap[1],b,0.):1.,k);
      if(max(h.x,h.y)<.99) s=min(s,textureLod(directionalShadowMap[2],vec3(c.xy,min(c.z+directionalLightShadows[2].shadowBias,.9999)),0.)); return s; }
    #endif
    return 1.; }
`;
// s: the texts of a Lambert material. corner: what is worked out for the corners, after all else there; spot: what gives reflectedLight.directDiffuse, in the place of all light of three.js.
export function leafLight(s, corner, spot) {
  const put = (k, from, to) => { if (!s[k].includes(from)) throw new Error('three.js shader changed: ' + from); s[k] = s[k].replace(from, () => to); };
  put('vertexShader', '#include <shadowmap_pars_vertex>', '#include <lights_pars_begin>\n#include <shadowmap_pars_vertex>\n' + LEAF + LEAF_CLOUD);
  put('vertexShader', '#include <fog_vertex>', '#include <fog_vertex>\n' + corner); put('fragmentShader', '#include <specularmap_pars_fragment>', LEAF + LEAF_SUN);
  for (const k of ['lights_lambert_fragment', 'lights_fragment_begin', 'lights_fragment_maps', 'lights_fragment_end']) put('fragmentShader', `#include <${k}>`, ''); put('fragmentShader', '#include <aomap_fragment>', spot);
}
export const DOME = { value: null }; // the upper half of the surroundings as a small round picture, for ground that mirrors the sky where it is wet
// Works out the nine colours from the picture that three.js has made of the surroundings: reads it in directions spread evenly over the ball, and finds the sum that fits best. k: how strong the surroundings are; sky2: the light of three.js with two colours.
export function surround(R, env, k, sky2) {
  const w = 24, h = 16, H = env.height, D = 128, sky = surround.sky ||= new T.WebGLRenderTarget(D, D, { type: T.HalfFloatType, depthBuffer: false }), to = new T.WebGLRenderTarget(w, h, { depthBuffer: false }), scene = new T.Scene(), cam = new T.Camera(), was = R.getRenderTarget(), up = Math.log2(H) - 2;
  const m = new T.ShaderMaterial({ uniforms: { envMap: { value: env.texture }, uDome: { value: 0 } }, defines: { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: 1 / (3 * Math.max(2 ** up, 112)), CUBEUV_TEXEL_HEIGHT: 1 / H, CUBEUV_MAX_MIP: up.toFixed(1) }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D envMap; uniform float uDome;\n#include <common>\n#include <cube_uv_reflection_fragment>\nvoid main(){ if(uDome>0.){ vec2 q=gl_FragCoord.xy/uDome*2.-1.; float l=dot(q,q); if(l>1.){ q/=l; l=1./l; } gl_FragColor=vec4(textureCubeUV(envMap,normalize(vec3(2.*q.x,1.-l,2.*q.y)),.16).rgb,1.); return; } vec2 k=floor(gl_FragCoord.xy); float i=k.y*${w}.+k.x,y=1.-(2.*i+1.)/${w * h}.,a=i*2.39996323,r=sqrt(1.-y*y); vec3 c=textureCubeUV(envMap,vec3(cos(a)*r,y,sin(a)*r),1.).rgb; float m=max(max(c.r,max(c.g,c.b)),.002); gl_FragColor=vec4(c/m,sqrt(m/16.)); }` /* plain bytes, which every chip can read back */ });
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; scene.add(q); const raw = new Uint8Array(w * h * 4), px = new Float32Array(w * h * 4); R.setRenderTarget(to); R.render(scene, cam); R.readRenderTargetPixels(to, 0, 0, w, h, raw); for (let i = 0; i < px.length; i++) px[i] = raw[i] / 255 * (raw[i | 3] / 255) ** 2 * 16; m.uniforms.uDome.value = D; DOME.value = sky.texture; R.setRenderTarget(sky); R.render(scene, cam); R.setRenderTarget(was); to.dispose(); m.dispose(); q.geometry.dispose();
  const A = Array.from({ length: 9 }, () => new Float64Array(12)); for (let i = 0; i < w * h; i++) { const y = 1 - (2 * i + 1) / (w * h), a = i * 2.39996323, r = Math.sqrt(1 - y * y), x = Math.cos(a) * r, z = Math.sin(a) * r, b = [1, x, y, z, x * y, y * z, z * x, y * y, x * x - z * z]; for (let j = 0; j < 9; j++) { for (let k = 0; k < 9; k++) A[j][k] += b[j] * b[k]; for (let c = 0; c < 3; c++) A[j][9 + c] += b[j] * px[i * 4 + c]; } }
  for (let j = 0; j < 9; j++) { for (let k = 11; k >= j; k--) A[j][k] /= A[j][j]; for (let n = 0; n < 9; n++) if (n !== j) for (let k = 11; k >= j; k--) A[n][k] -= A[n][j] * A[j][k]; } A.forEach((l, j) => AROUND.set(l.slice(9), j * 3)); AROUND.forEach((v, i) => SOFT[i] = v * k * Math.PI); SKIES.set(SOFT); { const { color: u, groundColor: g, intensity: f } = sky2; ['r', 'g', 'b'].forEach((n, i) => { SKIES[i] += (u[n] + g[n]) / 2 * f; SKIES[6 + i] += (u[n] - g[n]) / 2 * f; }); }
  if (surround.check) { let e = 0, n = 0; for (let i = 0; i < w * h; i++) { const y = 1 - (2 * i + 1) / (w * h), a = i * 2.39996323, r = Math.sqrt(1 - y * y), x = Math.cos(a) * r, z = Math.sin(a) * r, b = [1, x, y, z, x * y, y * z, z * x, y * y, x * x - z * z]; for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 9; j++) v += b[j] * AROUND[j * 3 + c]; e = Math.max(e, Math.abs(v - px[i * 4 + c])); n += px[i * 4 + c]; } } console.log('surround worst', e.toFixed(4), 'mean', (n / w / h / 3).toFixed(4)); }
}
swap('cube_uv_reflection_fragment', 'texture2D( envMap, uv ).rgb', 'textureLod( envMap, uv, 0. ).rgb'); // has one level only; read like this, the choice above stays a real one on Windows
// Headlights: a bright band low over the road that fades out sideways and upwards, instead of a round spot. They are aimed far ahead: what is close to the car gets only what they spill, or banks beside the road would burn out white.
swap('lights_pars_begin', /float angleCos = dot\( light\.direction, spotLight\.direction \);\s*float spotAttenuation = getSpotAttenuation\([^;]*;/, `
  vec3 bAx=-spotLight.direction,bSd=normalize(cross(bAx,viewMatrix[1].xyz)),bUp=cross(bSd,bAx); float bF=dot(-light.direction,bAx),bX=dot(-light.direction,bSd)/max(bF,.05),bY=dot(-light.direction,bUp)/max(bF,.05); bX*=bX; float bD=bY*bY; bY=bD*(bY>0.?1.:.3);
  float bL=length(lVector), spotAttenuation=smoothstep(.05,.45,bF)*bL*bL/(bL*bL+150.)*(exp(-bX*14.-bD*130.)+.30*exp(-bX*2.1-bY*30.)*min(1.,bL/16.)+.045*exp(-bX*.9-bY*5.));`);

const NEAR = 42, CAR = [3.1, 6.6], LOTS = 8, GO = 4.5; // GO: how far the car may be from the middle of the map before the next one is begun
// What three.js takes for the map of a light. It draws into target, but the materials read its depth. The one colour is there only because there has to be one.
class DepthMap {
  constructor(R, n) {
    this.texture = new T.DepthTexture(n, n, T.UnsignedIntType); this.texture.compareFunction = T.LessEqualCompare; this.texture.minFilter = this.texture.magFilter = T.LinearFilter;
    this.target = new T.WebGLRenderTarget(n, n, { format: T.RedFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: this.texture }); const to = R.getRenderTarget(); R.setRenderTarget(this.target); R.clear(); R.setRenderTarget(to); // nothing in the way of the sun yet
  }
  dispose() { this.target.dispose(); this.texture.dispose(); }
}
export class Shadows {
  constructor(R, scene) {
    this.R = R;
    const lamp = (half, near, far, normalBias, bias) => { const l = new T.DirectionalLight(0xffffff, 0); l.castShadow = true; Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near, far }); l.shadow.camera.updateProjectionMatrix(); l.shadow.normalBias = normalBias; l.shadow.bias = bias; scene.add(l, l.target); return l; };
    this.sun = lamp(NEAR, 1, 190, .035, -.0004); this.next = this.sun.clone(); /* never in the scene, only its map is used */ this.far = lamp(1, 1, 10, 0, 0); this.car = lamp(CAR[0], 1, 18, .03, -.0023); // the sun comes first: it is the only one that gives light
    this.dir = new T.Vector3(0, 1, 0); this.right = new T.Vector3(); this.up = new T.Vector3(); this.at = new T.Vector3(1e9, 0, 0); this.was = new T.Vector3(); this.go = new T.Vector3(); this.lot = LOTS; this.lots = []; this.some = new T.Group(); this.todo = 0; this.age = 0; this.trees = new T.Group(); this.root = null; this.mid = new T.Vector3(); this.old = null; this.fit = false; this.rects = []; /* mid: middle of the map in the making */ this.stale = true; this.shape = null; this.small = []; this.v = new T.Vector3(); this._sc = new T.Vector4(); this._q = new T.Vector3(); this._carDirty = true;
    this.install(scene); R.domElement.addEventListener('webglcontextrestored', () => { this.install(scene); this.reset(); }); // three.js starts over with a shadowMap of its own then, and the maps are empty
  }
  // Takes the place of the drawing of shadows in three.js.
  install(scene) {
    const { R } = this; const render = R.shadowMap.render, draw = (l, what, cam) => { const s = l.shadow, m = s.map; s.map = m.target; try { render.call(R.shadowMap, [l], what, cam); } finally { s.map = m; } }; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.shadowMap.render = (lights, sc, cam) => { if (!this.root || sc !== scene) return;
      if (this.cold) { this.cold = false; const all = this.kinds(), was = all.map(m => [m.visible, m.frustumCulled]); for (const m of all) { m.visible = true; m.frustumCulled = false; } this.some.children = all; draw(this.next, this.some, cam); all.forEach((m, i) => [m.visible, m.frustumCulled] = was[i]); } // the new map is wiped before it is used
      if (this.stale) { const seen = this.trees.children.map(m => m.visible); this.trees.children.forEach(m => m.visible = true); draw(this.far, this.trees, cam); this.trees.children.forEach((m, i) => m.visible = seen[i]); this.stale = false; }
      if (this.todo > 0 && this.lot < LOTS) { this.part(R, () => draw(this.next, this.some, cam)); this.todo = 0; }
      if (this.shape) { let moved = this._carDirty; for (const m of this.shape.children) { if (!m.userData.like) continue; const a = m.matrixWorld.elements, b = m.userData.like.matrixWorld.elements; if (!moved) for (let i = 0; i < 16; i++) if (a[i] !== b[i]) { moved = true; break; } if (moved) m.matrixWorld.copy(m.userData.like.matrixWorld); } if (moved || this.small.length) { const own = this.shape.children; this.shape.children = [...own, ...this.small]; draw(this.car, this.shape, cam); this.shape.children = own; this._carDirty = false; } } maps([this.sun, this.far, this.car]); };
  }
  // One of each kind of thing that throws a shadow. Drawn once behind the loading picture, so that no shader has to be built while driving.
  kinds() { const by = new Map(); for (const m of [...this.root.children, ...this.stones.map(s => s.mesh), ...this.lots.map(l => l.trees)]) if (m.castShadow && m.material) { const { side, shadowSide, alphaTest, map } = m.material, k = [m.customDepthMaterial?.uuid, side, shadowSide, alphaTest > 0, alphaTest > 0 && !!map, m.isInstancedMesh, !!m.instanceColor, !!m.isSkinnedMesh, !!m.geometry.morphAttributes?.position].join(); if (!by.has(k)) by.set(k, m); } return [...by.values()]; }
  size(hq) { for (const [l, n] of [[this.sun, hq ? 2048 : 1024], [this.far, hq ? 4096 : 2048], [this.car, hq ? 3072 : 512]]) if (l.shadow.mapSize.x !== n || !l.shadow.map) for (const { shadow: s } of l === this.sun ? [l, this.next] : [l]) { s.mapSize.set(n, n); s.map?.dispose(); s.map = new DepthMap(this.R, n); } this.reset(); }
  reset() { this.stale = true; this.fit = false; this.at.x = 1e9; this.lot = LOTS; this._carDirty = true; }
  // Shares out what throws a shadow on the new map over the pictures to come: the same number of trees for each, those nearest to the sun first, as they hide the rest.
  share() {
    const { x, y, z } = this.mid, c = this.right, u = this.up, s = this.dir, { P, S, n } = this.wood, own = [], { rects } = this, all = !this.old; // rects: the parts to be drawn, as middle and half size in metres
    const wanted = (a, b, d, r) => Math.abs(a) < NEAR + r && Math.abs(b) < NEAR + r && Math.abs(d) < 95 + r && (all || rects.some(q => Math.abs(a - q[0]) < q[2] + r && Math.abs(b - q[1]) < q[3] + r));
    for (let i = 0; i < n; i++) { const k = i * 4, t = S[k] / 2, r = t + S[k + 1] / 2 + 1, a = P[k] - x, b = P[k + 1] + t - y, d = P[k + 2] - z; if (wanted(a * c.x + b * c.y + d * c.z, a * u.x + b * u.y + d * u.z, a * s.x + b * s.y + d * s.z, r)) own.push(k); }
    this.lots.forEach((l, j) => { const a = Math.floor(own.length * j / LOTS), b = Math.floor(own.length * (j + 1) / LOTS), cnt = b - a, { iP, iS } = l.trees.geometry.attributes; for (let i = a; i < b; i++) { const d4 = (i - a) * 4, s4 = own[i]; iP.array[d4] = P[s4]; iP.array[d4 + 1] = P[s4 + 1]; iP.array[d4 + 2] = P[s4 + 2]; iP.array[d4 + 3] = P[s4 + 3]; iS.array[d4] = S[s4]; iS.array[d4 + 1] = S[s4 + 1]; iS.array[d4 + 2] = S[s4 + 2]; iS.array[d4 + 3] = S[s4 + 3]; } l.trees.geometry.instanceCount = cnt; if (cnt > 0) { iP.clearUpdateRanges(); iP.addUpdateRange(0, cnt * 4); iP.needsUpdate = true; iS.clearUpdateRanges(); iS.addUpdateRange(0, cnt * 4); iS.needsUpdate = true; } l.all = cnt > 0 ? [l.trees] : []; });
    const rest = [], v = this.v; for (const m of this.root.children) { if (!m.castShadow || !m.visible || m.geometry.attributes.iP || this.solid.has(m)) continue; const b = m.boundingSphere || m.geometry.boundingSphere; if (b) { v.copy(b.center).applyMatrix4(m.matrixWorld).sub(this.mid); if (!wanted(v.dot(c), v.dot(u), v.dot(s), 1 + b.radius)) continue; } rest.push([m, (m.geometry.index || m.geometry.attributes.position).count * (m.count ?? 1)]); }
    for (const { list, mesh } of this.stones) { let k = 0; for (const p of list) { v.copy(p.c).sub(this.mid); if (wanted(v.dot(c), v.dot(u), v.dot(s), p.r)) mesh.instanceMatrix.array.set(p.m, k++ * 16); } mesh.count = k; if (k) { mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, k * 16); mesh.instanceMatrix.needsUpdate = true; rest.push([mesh, (mesh.geometry.index || mesh.geometry.attributes.position).count * k]); } }
    const load = this.lots.map(() => 0); for (const [m, n] of rest.sort((a, b) => b[1] - a[1])) { const j = load.indexOf(Math.min(...load)); load[j] += n; this.lots[j].all.push(m); } // the heaviest first, each to the lot with the least so far
  }
  // All trees of the stage in one list, and a mesh for each lot that is filled from it.
  gather() {
    const l = [], d = this.dir; for (const m of this.trees.children) { const { iP, iS } = m.geometry.attributes; for (let i = 0; i < iP.array.length; i += 4) l.push([...iP.array.subarray(i, i + 4), ...iS.array.subarray(i, i + 4)]); } const sun = p => p[0] * d.x + (p[1] + p[4] / 2) * d.y + p[2] * d.z; l.sort((a, b) => sun(b) - sun(a));
    const n = l.length, P = new Float32Array(n * 4), S = new Float32Array(n * 4); l.forEach((p, i) => { P.set(p.slice(0, 4), i * 4); S.set(p.slice(4), i * 4); }); this.wood = { P, S, n }; const like = this.trees.children[0], cap = Math.ceil(n / LOTS) + 1; for (const q of this.lots) q.trees.geometry.dispose();
    this.lots = Array.from({ length: LOTS }, () => { const g = new T.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, like.geometry.attributes[k].clone()); g.setIndex(like.geometry.index.clone()); for (const k of ['iP', 'iS']) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage)); const m = new T.Mesh(g, like.material); m.customDepthMaterial = like.customDepthMaterial; m.castShadow = true; m.frustumCulled = false; return { trees: m, all: [] }; });
  }
  // Rocks and the like come in groups that are wider than the map: here each is on its own, by shape.
  single() {
    for (const { mesh } of this.stones || []) mesh.dispose(); const by = new Map(), M = new T.Matrix4(); this.solid = new Set();
    for (const m of this.root.children) { if (!m.isInstancedMesh || !m.castShadow || !m.frustumCulled || m.userData.people || m.customDepthMaterial) continue; this.solid.add(m); m.geometry.computeBoundingSphere(); const b = m.geometry.boundingSphere, k = m.geometry.uuid + m.material.side; if (!by.has(k)) by.set(k, { like: m, list: [] });
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.premultiply(m.matrixWorld); by.get(k).list.push({ m: M.toArray(), c: b.center.clone().applyMatrix4(M), r: b.radius * M.getMaxScaleOnAxis() }); } }
    this.stones = [...by.values()].map(({ like, list }) => { const mesh = new T.InstancedMesh(like.geometry, like.material, list.length); mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.castShadow = true; mesh.frustumCulled = false; return { list, mesh }; });
  }
  // Starts the new map from the present one, moved by whole points. The rest is wiped.
  carry(R) {
    const { sun, next, moved: [x, y] } = this, n = sun.shadow.mapSize.x, g = R.getContext(), s = R.state, fb = l => R.properties.get(l.shadow.map.target).__webglFramebuffer, cut = q => [Math.max(0, q), Math.min(n, n + q)], [a, b] = cut(x), [c, d] = cut(y), to = R.getRenderTarget();
    s.setScissorTest(false); s.bindFramebuffer(g.READ_FRAMEBUFFER, fb(sun)); s.bindFramebuffer(g.DRAW_FRAMEBUFFER, fb(next)); g.blitFramebuffer(a, c, b, d, a - x, c - y, b - x, d - y, g.DEPTH_BUFFER_BIT, g.NEAREST); s.bindFramebuffer(g.READ_FRAMEBUFFER, null); s.bindFramebuffer(g.DRAW_FRAMEBUFFER, null); R.setRenderTarget(to);
  }
  // Drawing is then kept to one of the parts that are new.
  wipe(R, [a, b, h, k], first) {
    const g = R.getContext(), s = R.state, n = this.sun.shadow.mapSize.x, at = q => Math.min(n, Math.max(0, q)), px = q => (q / NEAR + 1) * n / 2, x = at(Math.floor(px(a - h))), y = at(Math.floor(px(b - k)));
    s.setScissorTest(true); s.scissor(this._sc.set(x, y, at(Math.ceil(px(a + h))) - x, at(Math.ceil(px(b + k))) - y)); if (first) { s.buffers.depth.setMask(true); g.clear(g.DEPTH_BUFFER_BIT); }
  }
  // Draws the lots that are due, and puts the new map to use once it is whole.
  part(R, draw) {
    const s = this.next.shadow, { lot } = this, end = Math.min(LOTS, lot + this.todo), clear = R.clear; if (!lot) { this.share(); if (this.old) this.carry(R); } this.some.children = this.lots.slice(lot, end).flatMap(l => l.all);
 // three.js would wipe the lots before, or what was carried over
    try { if (this.old) for (const q of this.rects) { R.clear = () => this.wipe(R, q, !lot); draw(); } else { if (lot) R.clear = () => { }; draw(); } } finally { R.clear = clear; } this.lot = end;
    if (end === LOTS) { const o = this.sun.shadow, m = o.map; o.map = s.map; s.map = m; o.matrix.copy(s.matrix); this.fit = true; }
  }
  // Call after the world is built: the far map is fitted around the road as the sun sees it.
  stage(root, st, dir, soft = 0, small = []) { // soft: half width of the blurred edge of the car's shadow, as a part of its map; small: meshes that are not in the picture themselves, but throw the shadows of small things close to the car
    this.root = root; this.small = small; { const c = this.car.shadow.camera, r = CAR[small.length ? 1 : 0]; this.car.shadow.radius = soft * CAR[0] / r; Object.assign(c, { left: -r, right: r, top: r, bottom: -r }); c.updateProjectionMatrix(); } this.dir.set(...dir).normalize(); this.right.set(0, 1, 0).cross(this.dir).normalize(); this.up.crossVectors(this.dir, this.right); this.trees.children = root.children.filter(m => m.castShadow && m.geometry?.attributes.iP); this.gather(); this.single(); this.trees.children.push(...root.children.filter(m => m.userData.land)); /* hillsides and walls of rock throw shadows too */ this.cold = true;
    const v = this.v, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], ax = [this.right, this.up, this.dir]; for (let i = 0; i < st.N; i += 4) { v.set(st.X[i], st.Y[i], st.Z[i]); ax.forEach((a, k) => { const d = v.dot(a); lo[k] = Math.min(lo[k], d); hi[k] = Math.max(hi[k], d); }); }
    const pad = [70, 40, 150], c = this.far.shadow.camera, half = k => (hi[k] - lo[k]) / 2 + pad[k]; Object.assign(c, { left: -half(0), right: half(0), top: half(1), bottom: -half(1), near: 1, far: 1 + 2 * half(2) }); c.updateProjectionMatrix();
    this.far.target.position.set(0, 0, 0); ax.forEach((a, k) => this.far.target.position.addScaledVector(a, (hi[k] + lo[k]) / 2)); this.far.position.copy(this.far.target.position).addScaledVector(this.dir, half(2) + 1); this.reset();
  }
  // The clouds drift on. dim: how much of the sun they take away
  drift(t, dim) { const c = this.far.shadow.camera; DIM.value = dim; OVER.set([(c.right - c.left) / 36, (c.top - c.bottom) / 36, t * .25 + 9.62, t * .08 + 13.78]); } // begun where both stages get some of it, and more of the sun
  // How much of the sun the clouds let through to a place
  through(x, y, z) { const e = this.far.shadow.matrix.elements; return 1 - DIM.value * (DIM.value && cloud((e[0] * x + e[4] * y + e[8] * z + e[12]) * OVER[0] + OVER[2], (e[1] * x + e[5] * y + e[9] * z + e[13]) * OVER[1] + OVER[3])); }
  follow(x, y, z, yaw, dt) {
    const v = this.v.set(x - Math.sin(yaw) * 16, y, z - Math.cos(yaw) * 16), go = this.go.subVectors(v, this.was), d = go.length(), jump = this.at.x > 1e8 || d > 15; this.was.copy(v); this.age += dt;
    if (jump) { this.at.copy(v); this.begin(); this.todo = LOTS; }
    else if (this.lot < LOTS) this.todo += Math.max(1, Math.ceil(d * LOTS / 6)); // done within 6 m, however few pictures there are
    else { go.multiplyScalar(d ? Math.min(LOTS, 6 / d) : 0); const run = go.length(), far = v.add(go).distanceTo(this.at) > GO; // v: where the car will be when the map is whole
      const ppl = this.people();
      if (far || (ppl && this.age > .5)) { // the second case keeps the shadows of waving people moving
        if (far) { this.at.copy(v); if (run > .1) this.at.addScaledVector(go, (GO - 1) / run); } this.begin(far || ppl); this.todo = 1; } }
    this.car.target.position.set(x, y + .6, z); this.car.position.copy(this.car.target.position).addScaledVector(this.dir, 9);
  }
  begin(carry) { // whole texels, so that edges do not crawl
    const { next: l, v, right, up, dir, mid, rects } = this, n = l.shadow.mapSize.x, px = 2 * NEAR / n; v.copy(this.at); const far = mid.dot(dir) - v.dot(dir), old = this.old = carry && this.fit && this.sun.shadow.map && Math.abs(far) < 20; if (old) v.addScaledVector(dir, far); /* along the light the map stays where it was, as its depths do; it reaches far beyond what is needed */
    for (const a of [right, up]) { const d = v.dot(a); v.addScaledVector(a, Math.round(d / px) * px - d); } this.fit = false; rects.length = 0;
    if (old) { const [x, y] = this.moved = [right, up].map(a => Math.round((v.dot(a) - mid.dot(a)) / px)), strip = q => [Math.sign(q) * (NEAR - Math.abs(q) * px / 2), Math.abs(q) * px / 2]; if (x) { const [m, h] = strip(x); rects.push([m, 0, h, NEAR]); } if (y) { const [m, h] = strip(y); rects.push([0, m, NEAR, h]); }
      for (const m of this.root.children) if (m.userData.people) { const b = m.geometry.boundingSphere, q = this._q.copy(b.center).add(m.position).sub(v); rects.push([q.dot(right), q.dot(up), b.radius, b.radius]); } } // people wave: their places are drawn again
    mid.copy(v);
    for (const o of [l, this.sun]) { o.target.position.copy(v); o.position.copy(v).addScaledVector(this.dir, 95); } l.updateMatrixWorld(); l.target.updateMatrixWorld(); this.lot = 0; this.age = 0;
  }
  people() { return this.root?.children.some(m => m.userData.people && m.castShadow && m.visible && m.position.distanceTo(this.at) < NEAR * 1.6); }
  // body and wheels: lists of [mesh whose place is followed, meshes that make up the shape]
  carShape(list) { const mt = new T.MeshBasicMaterial({ side: T.DoubleSide }); this.shape = new T.Group(); for (const [like, parts] of list) { const m = new T.Mesh(coarse(like, parts, .03), mt); m.castShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.userData.like = like; this.shape.add(m); } }
}

// Joins the parts into one mesh, in the space of `like`, and merges all points that share a small cube (side in metres).
function coarse(like, parts, side) {
  const inv = like.matrixWorld.clone().invert(), scale = like.matrixWorld.getMaxScaleOnAxis(), v = new T.Vector3(), M = new T.Matrix4(), id = new Map(), sum = [], tri = new Map();
  for (const m of parts) { M.multiplyMatrices(inv, m.matrixWorld); const p = m.geometry.attributes.position, ix = m.geometry.index, at = new Uint32Array(p.count);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); const q = scale / side, k = (Math.round(v.x * q) + 512) * 1048576 + (Math.round(v.y * q) + 512) * 1024 + Math.round(v.z * q) + 512; let n = id.get(k); if (n === undefined) { id.set(k, n = sum.length); sum.push([0, 0, 0, 0]); } const s = sum[n]; s[0] += v.x; s[1] += v.y; s[2] += v.z; s[3]++; at[i] = n; }
    for (let i = 0; i < ix.count; i += 3) { const t = [at[ix.getX(i)], at[ix.getX(i + 1)], at[ix.getX(i + 2)]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; const o = [...t].sort((a, b) => a - b); tri.set(o.join(), t); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(sum.flatMap(s => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), 3)); g.setIndex([...tri.values()].flat()); return g;
}
