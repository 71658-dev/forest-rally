// All stones larger than gravel: boulders, outcrops and dry stone walls. Six boulders and three blocks for walls, broken and pressed into pictures in Blender
// (tools/blender/rocks.py), each with a full shape and two with a quarter and a twelfth of the corners.
// They are kept in one list for the whole stage. Whenever the camera has gone on a little, those in view are looked up anew, and each gets the shape that its size on the screen deserves.
import * as T from 'three';

const shapes = A => A.rocks.map(l => l.map(({ P, N, U, I }) => { const g = new T.BufferGeometry(); for (const [k, v, n, by] of [['position', P, 3, 1000], ['normal', N, 3, 99], ['uv', U, 2, 4096]]) g.setAttribute(k, new T.Float32BufferAttribute(v.map(x => x / by), n)); g.setIndex(I); g.computeBoundingSphere(); return g; }));

// Rock with moss on the upper sides.
function rockMaterial(A, color) {
  const m = new T.MeshStandardMaterial({ map: A.rock, normalMap: A.rockn, roughness: .95, color });
  m.onBeforeCompile = s => {
    s.uniforms.tA = { value: A.alb }; s.uniforms.tG = { value: A.grain };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUp; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp=normalize(mat3(instanceMatrix)*normal); vAt=(instanceMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vUp; varying vec3 vAt; uniform mediump sampler2DArray tA; uniform sampler2D tG; vec3 gr; float mossy;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        gr=texture2D(tG,vMapUv*vec2(9.5,5.)).rgb; diffuseColor.rgb*=.40+1.2*gr.b; // crystals and pits, which the picture of the whole rock is too small for
        vec3 ms=texture(tA,vec3(vAt.xz*.55+vAt.y*.2,2.)).rgb, big=textureLod(tA,vec3(vAt.xz*.09,2.),5.).rgb;
        diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.45); mossy=.9*smoothstep(.62,.98,vUp.y+(ms.g-.32)*1.3+(big.g-.32)*1.6); diffuseColor.rgb=mix(diffuseColor.rgb,ms*vec3(.50,.56,.20),mossy);`)
      .replace('#include <normal_fragment_maps>', 'vec3 plain=normal;\n' + T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy=mapN.xy*normalScale+(gr.rg*2.-1.)*.75;') + '\nnormal=normalize(mix(normal,plain,mossy*.7));');
  };
  m.customProgramCacheKey = () => 'mossRock'; return m;
}

const WALL = 6, CELL = 32, FULL = .045, MIDDLE = .012; // WALL: number of the first block for walls; CELL: metres; half the width of a stone over its distance, from which it gets its full shape, and the one with a quarter of the corners
export class Stones {
  constructor(A, hq) { this.A = A; this.hq = hq; this.shape = shapes(A); this.all = this.shape.map(() => []); }
  // k: which stone; at: its matrix; shade: how bright it is, tint: its colour; far: metres from which it is no longer drawn, else that depends on its size
  add(k, at, shade, tint, far) { const e = at.elements, b = this.shape[k][0].boundingSphere, big = at.getMaxScaleOnAxis(), size = b.radius * big; this.all[k].push({ m: at.toArray(), x: e[12], y: e[13], z: e[14], R: size, far: far || Math.min(this.hq ? 260 : 150, Math.max(this.hq ? 40 : 28, size * (this.hq ? 200 : 130))), c: tint ? [shade * tint[0], shade * tint[1], shade * tint[2]] : [shade, shade, shade] }); }
  // Puts the meshes into the world. Gives what has to be called for each picture. cut: metres one can see in this weather
  build(root, cut) {
    const { all, shape, hq } = this, mats = [new T.Color(1.55, 1.5, 1.42), new T.Color(1.5, 1.62, 1.75)].map(c => rockMaterial(this.A, c)), cell = new Map(), M = new T.Matrix4(), C = new T.Color(); let most = 0;
    const pool = shape.map((l, k) => { const n = all[k].length; if (!n) return null; const mat = mats[k < WALL ? 0 : 1], src = new T.InstancedMesh(l[1], mat, n); // src is never seen: from it the shadows are drawn (light.js)
      all[k].forEach((s, i) => { s.k = k; s.far = Math.min(s.far, cut); most = Math.max(most, s.far); src.setMatrixAt(i, M.fromArray(s.m)); const q = Math.floor(s.x / CELL) * 100003 + Math.floor(s.z / CELL); (cell.get(q) || cell.set(q, []).get(q)).push(s); }); src.visible = false; src.castShadow = true; src.computeBoundingSphere(); root.add(src);
      return l.map((g, j) => { if (!hq && !j) return null; const m = new T.InstancedMesh(g, mat, n); m.setColorAt(0, C); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; root.add(m); return m; }); });
    const n = shape.map(() => [0, 0, 0]), reach = Math.ceil(most / CELL); let lx = 1e9, lz = 0, la = 0, wide = 1.4; for (const l of pool) if (l) l[2].onBeforeRender = (R, s, cam) => { if (cam.isPerspectiveCamera) wide = 1 / cam.projectionMatrix.elements[0]; };
    return (t, car, cam, eye) => { let ux = eye ? eye.look.x : car.x - cam.x, uz = eye ? eye.look.z : car.z - cam.z, l = Math.hypot(ux, uz); if (l < 2.2 && !eye) { ux = -Math.sin(car.yaw); uz = -Math.cos(car.yaw); l = 1; } ux /= l; uz /= l; // eye: a camera that looks where it likes
      const an = Math.atan2(ux, uz); if (Math.hypot(cam.x - lx, cam.z - lz) < .8 && Math.abs(an - la) < .06) return; lx = cam.x; lz = cam.z; la = an; const back = 3 + (eye ? eye.lean : 0), side = wide * 1.12; for (const e of n) e[0] = e[1] = e[2] = 0;
      const a = Math.floor(cam.x / CELL), b = Math.floor(cam.z / CELL); for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) { const x0 = (a + i + .5) * CELL - cam.x, z0 = (b + j + .5) * CELL - cam.z, f0 = x0 * ux + z0 * uz + back; if (f0 < -24 || Math.abs(x0 * uz - z0 * ux) > Math.max(0, f0) * side + 60) continue; const q = cell.get((a + i) * 100003 + b + j); if (!q) continue;
        for (let u = 0; u < q.length; u++) { const s = q[u], dx = s.x - cam.x, dz = s.z - cam.z, f = dx * ux + dz * uz + back; if (f < -s.R || Math.abs(dx * uz - dz * ux) > Math.max(0, f) * side + s.R + 2) continue; const d = Math.hypot(dx, dz, s.y - cam.y); if (d > s.far) continue;
          const by = s.R / d, v = by > FULL && hq ? 0 : by > MIDDLE ? 1 : 2, k = s.k, m = pool[k][v], o = n[k][v]++, A = m.instanceMatrix.array, B = m.instanceColor.array, p = s.m, w = Math.min(1, (s.far - d) / (s.far * .12)), o4 = o * 16, o3 = o * 3; // they shrink into the ground where they are no longer drawn
          for (let e = 0; e < 12; e++) A[o4 + e] = p[e] * w; A[o4 + 12] = p[12]; A[o4 + 13] = p[13]; A[o4 + 14] = p[14]; A[o4 + 15] = 1; B[o3] = s.c[0]; B[o3 + 1] = s.c[1]; B[o3 + 2] = s.c[2]; } }
      for (let k = 0; k < pool.length; k++) if (pool[k]) for (let v = 0; v < 3; v++) { const m = pool[k][v], c = n[k][v]; if (!m) continue; m.count = c; m.visible = c > 0; if (c) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, c * 3); m.instanceColor.needsUpdate = true; } } };
  }
}
