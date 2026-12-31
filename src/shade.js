// How the light falls through the wood. For every square metre of a stage a picture says how much of the light of the sky comes down
// between the trees, and how much the low sun lights the ground around, which throws it back up (tools/blender/light.py, worked out in
// Blender with every tree of the stage). Both are told in parts of what the road gets, so that the road stays as bright as it is meant
// to be, a clearing is brighter, and the deep wood is dark. Higher up, between the crowns, the sky is open again.
// What stands taller than a man gets the mean of the light around, or a tree would lie in its own shade.
// The ground reads the picture for every spot; all else for its corners only, as trees are the dearest thing to draw.
import * as T from 'three';
import { picture } from './pictures.js';
import './air.js'; // its changes to the haze come first

const swap = (name, from, to) => { const s = T.ShaderChunk[name], r = s.replace(from, to); if (r === s) throw new Error('three.js shader changed: ' + name); T.ShaderChunk[name] = r; };
const PEAK = 2;                  // the brightest a point of the texture can be
const MAP = new T.DataTexture(new Uint8Array([127, 127, 0, 127]), 1, 1), AREA = new Float32Array([0, 0, 1, 1]), HIGH = new Float32Array([-1e4, 1, 1]); // AREA: corner x z, 1 / size. HIGH: lowest ground, height of the ground from there on, how much of the light that the ground throws back came from the sun, the rest being that of the sky
MAP.minFilter = MAP.magFilter = T.LinearFilter; MAP.needsUpdate = true; MAP.clone = () => MAP; // one and the same for all materials, also after three.js has copied their settings
for (const k of ['lambert', 'standard', 'physical', 'phong']) Object.assign(T.ShaderLib[k].uniforms, { tShade: { value: MAP }, uShade: { value: AREA }, uShadeH: { value: HIGH } });

const LIT = '#if defined( LAMBERT ) || defined( STANDARD ) || defined( PHONG )';
const READ = `uniform sampler2D tShade; uniform vec4 uShade; uniform vec3 uShadeH;
  vec2 shadeAt(vec3 p){ vec4 s=textureLod(tShade,(p.xz-uShade.xy)*uShade.zw,0.); float h=p.y-uShadeH.x-s.b*uShadeH.y, up=smoothstep(4.,20.,h),back=mix(s.a,s.g,uShadeH.z)*${PEAK}.; s.r=mix(s.r,s.a,smoothstep(.4,1.6,h))*${PEAK}.; return vec2(mix(s.r*sqrt(s.r) /* the haze lays light over the dark again */,1.12,up),back); }`;
swap('fog_pars_vertex', 'vec3 vFogW;', `\n${LIT}\n#ifdef GROUND\nvarying vec3 vWay;\n#else\nvarying vec2 vShade; ${READ}\n#endif\n#endif\nvec3 vFogW;`);
T.ShaderChunk.fog_vertex = T.ShaderChunk.fog_vertex.replace(/#endif\s*$/, `${LIT}\n#ifdef GROUND\nvWay=vFogW;\n#else\nvShade=shadeAt(cameraPosition+vFogW);\n#endif\n#endif\n#endif`);
swap('fog_pars_fragment', 'varying vec4 vHaze;', `varying vec4 vHaze;\n${LIT}\n#ifdef GROUND\nvarying vec3 vWay; ${READ}\n#else\nvarying vec2 vShade;\n#endif\n#endif\n`);
// What faces up is lit by the sky, what faces down by the ground. A smooth surface shows a picture of what is around it, and that stays as it is.
swap('lights_fragment_end', /^/, `
#if defined( USE_FOG ) && defined( RE_IndirectDiffuse )
  #ifdef GROUND
  vec2 shade=shadeAt(cameraPosition+vWay);
  #else
  vec2 shade=vShade;
  #endif
  float shadeN=mix(shade.y,shade.x,.5+.5*dot(geometryNormal,viewMatrix[1].xyz)); irradiance*=shadeN;
  #if defined( STANDARD )
  iblIrradiance*=shadeN; radiance*=mix(1.,shadeN,smoothstep(.2,.6,material.roughness));
  #endif
#endif
`);

let now = null; // what JavaScript itself reads: { x0, z0, w, h, px }
// st: the stage; hq: fine quality has more trees. The picture holds three grey ones: the light of the sky, the same as the mean of some metres around, and the light from the ground.
export const loadShade = (id, hq) => picture(`shade_${id}${hq ? '' : '_s'}.webp`);
export function useShade(st, img, sunny) {
  const w = img.width, h = img.height / 3, n = w * h, c = document.createElement('canvas'); c.width = w; c.height = h * 3; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, w, h * 3).data, { x0, z0, nx, nz, D, H } = st.grid, W = (nx - 1) * D, L = (nz - 1) * D, px = new Uint8Array(w * h * 4);
  let lo = 1e9, hi = -1e9; for (const y of H) { if (y < lo) lo = y; if (y > hi) hi = y; }
  const at = i => { const x = Math.min(w - 1, Math.max(0, Math.floor((st.X[i] - x0) / W * w))), z = Math.min(h - 1, Math.max(0, Math.floor((st.Z[i] - z0) / L * h))); return z * w + x; };
  let a = 0, b = 0; for (let i = 0; i < st.N; i++) { const k = at(i); a += d[k * 4]; b += d[(k + n * 2) * 4]; } a = 255 / PEAK * st.N / Math.max(1, a); b = 255 / PEAK * st.N / Math.max(1, b); // the mean of the road is 1
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { px[k * 4] = Math.min(255, d[k * 4] * a); px[k * 4 + 1] = Math.min(255, d[(k + n * 2) * 4] * b); px[k * 4 + 2] = (st.gridY(x0 + (i + .5) / w * W, z0 + (j + .5) / h * L) - lo) / (hi - lo) * 255; px[k * 4 + 3] = Math.min(255, d[(k + n) * 4] * a); }
  MAP.dispose(); MAP.image = { data: px, width: w, height: h }; MAP.needsUpdate = true; AREA.set([x0, z0, 1 / W, 1 / L]); HIGH.set([lo, hi - lo, sunny]); now = { x0, z0, w, h, W, L, px };
}
// The light of the sky at a place on the ground, as a part of what the road gets
export function skyAt(x, z) {
  if (!now) return 1; const { x0, z0, w, h, W, L, px } = now, u = Math.min(w - 1.001, Math.max(0, (x - x0) / W * w - .5)), v = Math.min(h - 1.001, Math.max(0, (z - z0) / L * h - .5)), i = u | 0, j = v | 0, f = u - i, g = v - j, p = (a, b) => px[((j + b) * w + i + a) * 4];
  const s = ((p(0, 0) * (1 - f) + p(1, 0) * f) * (1 - g) + (p(0, 1) * (1 - f) + p(1, 1) * f) * g) / 255 * PEAK; return s * Math.sqrt(s); // as in shadeAt
}
