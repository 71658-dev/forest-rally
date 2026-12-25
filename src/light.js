// Sun shadows and headlights.
// Shadows come from three maps, each drawn only when it has to be:
//   near  the 84 m around the car, drawn again when the car has moved on a few metres
//   far   the trees of the whole stage, drawn once when the stage is built
//   car   the car alone, from a simplified model, drawn every frame
import * as T from 'three';

const swap = (name, from, to) => { const s = T.ShaderChunk[name], r = s.replace(from, to); if (r === s) throw new Error('three.js shader changed: ' + name); T.ShaderChunk[name] = r; };
swap('shadowmap_pars_fragment', /#endif\s*$/, `
  #if NUM_DIR_LIGHT_SHADOWS == 3
  float softCompare(sampler2D m,vec2 size,vec3 p){ vec2 q=p.xy*size-.5,f=fract(q),b=(floor(q)+.5)/size,t=1./size;
    return mix(mix(texture2DCompare(m,b,p.z),texture2DCompare(m,b+vec2(t.x,0.),p.z),f.x),mix(texture2DCompare(m,b+vec2(0.,t.y),p.z),texture2DCompare(m,b+t,p.z),f.x),f.y); }
  float sunSeen(){
    vec3 a=vDirectionalShadowCoord[0].xyz,b=vDirectionalShadowCoord[1].xyz,c=vDirectionalShadowCoord[2].xyz; vec2 e=abs(a.xy*2.-1.),g=abs(b.xy*2.-1.),h=abs(c.xy*2.-1.);
    float k=smoothstep(.86,.98,max(e.x,e.y)),s=1.;
    if(k<1.) s=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
    if(k>0.) s=mix(s,max(g.x,g.y)<.99?softCompare(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,b):1.,k);
    if(max(h.x,h.y)<.99) s=min(s,softCompare(directionalShadowMap[2],directionalLightShadows[2].shadowMapSize,vec3(c.xy,min(c.z+directionalLightShadows[2].shadowBias,.9999))));
    return s; }
  #endif
#endif`);
swap('lights_fragment_begin', /DirectionalLight directionalLight;[\s\S]*?#pragma unroll_loop_end/, `
  vec3 lampLight=reflectedLight.directDiffuse; // what the headlights gave, for plants that treat it apart from the sun
  DirectionalLight directionalLight=directionalLights[0]; getDirectionalLightInfo(directionalLight,directLight);
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
  if(receiveShadow) directLight.color*=sunSeen();
  #endif
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);`);
// Headlights: a bright band low over the road that fades out sideways and upwards, instead of a round spot.
swap('lights_pars_begin', /float angleCos = dot\( light\.direction, spotLight\.direction \);\s*float spotAttenuation = getSpotAttenuation\([^;]*;/, `
  vec3 bAx=-spotLight.direction,bSd=normalize(cross(bAx,viewMatrix[1].xyz)),bUp=cross(bSd,bAx); float bF=dot(-light.direction,bAx),bX=dot(-light.direction,bSd)/max(bF,.05),bY=dot(-light.direction,bUp)/max(bF,.05); bX*=bX; float bD=bY*bY; bY=bD*(bY>0.?1.:.3);
  float spotAttenuation=smoothstep(.05,.45,bF)*(exp(-bX*16.-bD*130.)+.22*exp(-bX*2.4-bY*32.)*min(1.,length(lVector)/16.)+.035*exp(-bX*.9-bY*5.));`);

const NEAR = 42, CAR = 3.1;
export class Shadows {
  constructor(R, scene) {
    const lamp = (half, near, far, normalBias, bias) => { const l = new T.DirectionalLight(0xffffff, 0); l.castShadow = true; Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near, far }); l.shadow.normalBias = normalBias; l.shadow.bias = bias; scene.add(l, l.target); return l; };
    this.sun = lamp(NEAR, 1, 190, .035, -.0004); this.far = lamp(1, 1, 10, 0, 0); this.car = lamp(CAR, 1, 14, .03, -.003); // the sun comes first: it is the only one that gives light
    this.dir = new T.Vector3(0, 1, 0); this.right = new T.Vector3(); this.up = new T.Vector3(); this.at = new T.Vector3(1e9, 0, 0); this.age = 0; this.trees = new T.Group(); this.root = null; this.stale = true; this.shape = null; this.v = new T.Vector3();
    const draw = R.shadowMap.render; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.shadowMap.render = (lights, sc, cam) => { if (!this.root || sc !== scene) return;
      if (this.stale) { const seen = this.trees.children.map(m => m.visible); this.trees.children.forEach(m => m.visible = true); draw.call(R.shadowMap, [this.far], this.trees, cam); this.trees.children.forEach((m, i) => m.visible = seen[i]); this.stale = false; }
      if (this.moved) { draw.call(R.shadowMap, [this.sun], this.root, cam); this.moved = false; }
      if (this.shape) { for (const m of this.shape.children) m.matrixWorld.copy(m.userData.like.matrixWorld); draw.call(R.shadowMap, [this.car], this.shape, cam); } };
  }
  size(hq) { for (const [l, n] of [[this.sun, hq ? 2048 : 1024], [this.far, hq ? 4096 : 2048], [this.car, hq ? 1024 : 512]]) if (l.shadow.mapSize.x !== n) { l.shadow.mapSize.set(n, n); l.shadow.map?.dispose(); l.shadow.map = null; } this.reset(); }
  reset() { this.stale = this.moved = true; this.at.x = 1e9; }
  // Call after the world is built: the far map is fitted around the road as the sun sees it.
  stage(root, st, dir) {
    this.root = root; this.dir.set(...dir).normalize(); this.right.set(0, 1, 0).cross(this.dir).normalize(); this.up.crossVectors(this.dir, this.right); this.trees.children = root.children.filter(m => m.castShadow && m.geometry?.attributes.iP);
    const v = this.v, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], ax = [this.right, this.up, this.dir]; for (let i = 0; i < st.N; i += 4) { v.set(st.X[i], st.Y[i], st.Z[i]); ax.forEach((a, k) => { const d = v.dot(a); lo[k] = Math.min(lo[k], d); hi[k] = Math.max(hi[k], d); }); }
    const pad = [70, 40, 150], c = this.far.shadow.camera, half = k => (hi[k] - lo[k]) / 2 + pad[k]; Object.assign(c, { left: -half(0), right: half(0), top: half(1), bottom: -half(1), near: 1, far: 1 + 2 * half(2) }); c.updateProjectionMatrix();
    this.far.target.position.set(0, 0, 0); ax.forEach((a, k) => this.far.target.position.addScaledVector(a, (hi[k] + lo[k]) / 2)); this.far.position.copy(this.far.target.position).addScaledVector(this.dir, half(2) + 1); this.reset();
  }
  follow(x, y, z, yaw, dt) {
    const v = this.v.set(x - Math.sin(yaw) * 16, y, z - Math.cos(yaw) * 16); this.age += dt;
    if (v.distanceTo(this.at) > 8 || this.age > .5) { // the second case keeps the shadows of waving people moving
      if (v.distanceTo(this.at) > 8) { this.at.copy(v); const px = 2 * NEAR / this.sun.shadow.mapSize.x; for (const a of [this.right, this.up]) { const d = v.dot(a); v.addScaledVector(a, Math.round(d / px) * px - d); } this.sun.target.position.copy(v); this.sun.position.copy(v).addScaledVector(this.dir, 95); } // whole texels, so that edges do not crawl
      this.age = 0; this.moved = true; }
    this.car.target.position.set(x, y + .6, z); this.car.position.copy(this.car.target.position).addScaledVector(this.dir, 7);
  }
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
