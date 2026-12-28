// Pictures kept small in graphics memory. The files are WebP, which a graphics chip cannot read, so they are normally
// unpacked to 4 bytes per pixel. Here the chip itself packs them again while loading, in blocks of 4 x 4 pixels that it can
// read as they are: BC7 on computers, ASTC on phones, 1 byte per pixel. Nothing more has to be downloaded.
// Chips that know neither format simply keep the unpacked picture.
import * as T from 'three';
import { unpacked } from './pictures.js';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
uniform sampler2D tS; uniform int uL; uniform bool uG; uniform ivec2 uO; out uvec4 o;
vec4 p[16]; int ix[16]; vec4 a, b; // the pixels, the step chosen for each, both ends of the line of colours
void load(){ ivec2 z=textureSize(tS,uL)-1, c=(ivec2(gl_FragCoord.xy)+uO)*4; for(int i=0;i<16;i++){ vec4 k=texelFetch(tS,min(c+ivec2(i&3,i>>2),z),uL); if(uG) k.rgb=mix(k.rgb*12.92,1.055*pow(max(k.rgb,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,k.rgb)); p[i]=k*255.; } }
uvec4 at(uint v,int k){ uvec4 r=uvec4(0u); int w=k>>5,s=k&31; r[w]=v<<s; if(s>0&&w<3) r[w+1]=v>>(32-s); return r; } // written without tricks: with all four parts worked out at once, the driver of Intel UHD 770 drew nothing at all and gave no error
void line(){ // the straight line through the colours of the block that fits them best
  vec4 m=vec4(0.),lo=vec4(255.),hi=vec4(0.); for(int i=0;i<16;i++){ m+=p[i]; lo=min(lo,p[i]); hi=max(hi,p[i]); } m/=16.;
  mat4 C=mat4(0.); for(int i=0;i<16;i++){ vec4 d=p[i]-m; C+=outerProduct(d,d); }
  vec4 g=vec4(C[0][0],C[1][1],C[2][2],C[3][3]), v=g.x>=max(g.y,max(g.z,g.w))?C[0]:g.y>=max(g.z,g.w)?C[1]:g.z>=g.w?C[2]:C[3];
  for(int i=0;i<8;i++){ v=C*v; v/=max(1e-9,max(max(abs(v.x),abs(v.y)),max(abs(v.z),abs(v.w)))); } float l=dot(v,v); v=l>1e-9?v/sqrt(l):vec4(.5);
  float s=1e9,t=-1e9; for(int i=0;i<16;i++){ float d=dot(p[i]-m,v); s=min(s,d); t=max(t,d); } a=clamp(m+v*s,0.,255.); b=clamp(m+v*t,0.,255.); }
void fit(float n){ // better ends for the steps chosen so far (least squares)
  float A=0.,B=0.,C=0.; vec4 x=vec4(0.),y=vec4(0.); for(int i=0;i<16;i++){ float w=float(ix[i])/n,u=1.-w; A+=u*u; B+=u*w; C+=w*w; x+=u*p[i]; y+=w*p[i]; } float d=A*C-B*B; if(abs(d)>1e-3){ a=clamp((x*C-y*B)/d,0.,255.); b=clamp((y*A-x*B)/d,0.,255.); } }
float steps(vec4 e,vec4 f,float n){ vec4 d=f-e; float l=max(1e-6,dot(d,d)),s=0.; for(int i=0;i<16;i++){ float k=clamp(floor(dot(p[i]-e,d)/l*n+.5),0.,n); ix[i]=int(k); vec4 q=e+d*(k/n)-p[i]; s+=dot(q,q); } return s; }
`;
// BC7, mode 6: one line per block with 16 steps; ends of 7 bits per channel and one more bit that the channels share
const BC7 = HEAD + `
vec4 q7(vec4 e){ vec4 u=clamp(floor(e*.5+.5),0.,127.)*2., v=clamp(floor((e-1.)*.5+.5),0.,127.)*2.+1.; return dot(u-e,u-e)<=dot(v-e,v-e)?u:v; }
void main(){ load(); line(); vec4 A=vec4(0.),B=vec4(0.); float best=1e18; int keep[16];
  for(int r=0;r<3;r++){ vec4 e=q7(a),f=q7(b); float s=steps(e,f,15.); if(s<best){ best=s; A=e; B=f; for(int i=0;i<16;i++) keep[i]=ix[i]; } fit(15.); }
  if(keep[0]>7){ vec4 t=A; A=B; B=t; for(int i=0;i<16;i++) keep[i]=15-keep[i]; }
  uvec4 e=uvec4(A),f=uvec4(B); o=at(64u,0); for(int i=0;i<4;i++) o|=at(e[i]>>1,7+i*14)|at(f[i]>>1,14+i*14); o|=at(e.x&1u,63)|at(f.x&1u,64)|at(uint(keep[0]),65); for(int i=1;i<16;i++) o|=at(uint(keep[i]),64+i*4); }`;
// ASTC 4 x 4: one line per block; 16 steps for opaque pictures, 8 steps where there is alpha; ends of 192 levels per channel
const ASTC = HEAD + `
uniform usampler2D tT; uniform bool uA;
vec4 q(vec4 e){ ivec4 i=ivec4(e+.5); return vec4(texelFetch(tT,ivec2(i.x,0),0).g,texelFetch(tT,ivec2(i.y,0),0).g,texelFetch(tT,ivec2(i.z,0),0).g,uA?float(texelFetch(tT,ivec2(i.w,0),0).g):255.); }
void main(){ load(); line(); float n=uA?7.:15.; vec4 A=vec4(0.),B=vec4(0.); float best=1e18; int keep[16];
  for(int r=0;r<3;r++){ vec4 e=q(a),f=q(b); float s=steps(e,f,n); if(s<best){ best=s; A=e; B=f; for(int i=0;i<16;i++) keep[i]=ix[i]; } fit(n); }
  if(dot(A.rgb,vec3(1.))>dot(B.rgb,vec3(1.))){ vec4 t=A; A=B; B=t; for(int i=0;i<16;i++) keep[i]=int(n)-keep[i]; }
  uint v[10]; for(int i=0;i<4;i++){ v[i*2]=texelFetch(tT,ivec2(int(A[i]+.5),0),0).r; v[i*2+1]=texelFetch(tT,ivec2(int(B[i]+.5),0),0).r; } v[8]=v[9]=0u; if(!uA) v[6]=v[7]=0u;
  o=at(uA?0x53u:0x242u,0)|at(uA?12u:8u,13); int k=17;
  for(int j=0;j<2;j++){ int h=j*5; uint t=texelFetch(tT,ivec2(int((v[h]>>6)+3u*(v[h+1]>>6)+9u*(v[h+2]>>6)+27u*(v[h+3]>>6)+81u*(v[h+4]>>6)),1),0).r; // the levels are 3 x 64, and five of the threes share 8 bits
    o|=at(v[h]&63u,k)|at(t&3u,k+6); if(j==0||uA) o|=at(v[h+1]&63u,k+8)|at((t>>2)&3u,k+14)|at(v[h+2]&63u,k+16)|at((t>>4)&1u,k+22); if(j==0) o|=at(v[h+3]&63u,k+23)|at((t>>5)&3u,k+29)|at(v[h+4]&63u,k+31)|at((t>>7)&1u,k+37); k+=38; }
  for(int i=0;i<16;i++){ uint w=uint(keep[i]); if(uA) o|=at(((w&1u)<<2)|(w&2u)|(w>>2),125-i*3); else o|=at(((w&1u)<<3)|((w&2u)<<1)|((w>>1)&2u)|(w>>3),124-i*4); } }`;

function tables() { // row 0: how to write each value 0-255 and what comes back; row 1: five numbers 0-2 as one byte
  const d = new Uint8Array(256 * 2 * 2), lv = []; for (let t = 0; t < 3; t++) for (let m = 0; m < 64; m++) { const A = m & 1 ? 511 : 0, f = m >> 5, B = (m >> 1) << 4 | f, k = t * 5 + B ^ A; lv.push([(A & 128) | k >> 2, t * 64 + m]); }
  for (let i = 0; i < 256; i++) { const [v, c] = lv.reduce((a, b) => Math.abs(b[0] - i) < Math.abs(a[0] - i) ? b : a); d[i * 2] = c; d[i * 2 + 1] = v; }
  for (let x = 255; x >= 0; x--) { let c, t0, t1, t2, t3, t4; if ((x >> 2 & 7) === 7) { c = x >> 5 << 2 | x & 3; t3 = t4 = 2; } else { c = x & 31; if ((x >> 5 & 3) === 3) { t4 = 2; t3 = x >> 7; } else { t4 = x >> 7; t3 = x >> 5 & 3; } }
    if ((c & 3) === 3) { t2 = 2; t1 = c >> 4; t0 = c >> 3 & 1 ? 2 : c >> 2 & 1; } else if ((c >> 2 & 3) === 3) { t2 = t1 = 2; t0 = c & 3; } else { t2 = c >> 4; t1 = c >> 2 & 3; t0 = c >> 1 & 1 ? 2 : c & 1; } d[512 + (t0 + 3 * t1 + 9 * t2 + 27 * t3 + 81 * t4) * 2] = x; }
  return d;
}

let R = null, kind = null, tool = null;
// software: drawn without a graphics chip, where packing costs time and saves nothing
export function setup(renderer, software) {
  R = renderer; const gl = R.getContext(), look = () => { tool = null; const b = gl.getExtension('EXT_texture_compression_bptc'), a = !b && gl.getExtension('WEBGL_compressed_texture_astc'); kind = software ? null : b ? { src: BC7, lin: b.COMPRESSED_RGBA_BPTC_UNORM_EXT, srgb: b.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT } : a ? { src: ASTC, lin: a.COMPRESSED_RGBA_ASTC_4x4_KHR, srgb: a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR } : null; };
  look(); R.domElement.addEventListener('webglcontextrestored', look);
}
function start(gl) {
  const sh = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, kind.src)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('squeeze', gl.getProgramInfoLog(pr)); kind = null; return; }
  const tab = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tab); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8UI, 256, 2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 2, gl.RG_INTEGER, gl.UNSIGNED_BYTE, tables()); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  tool = { pr, tab, vao: gl.createVertexArray(), fb: gl.createFramebuffer(), u: Object.fromEntries(['tS', 'tT', 'uL', 'uG', 'uA', 'uO'].map(n => [n, gl.getUniformLocation(pr, n)])) };
  if (!works(gl)) { console.warn('squeeze: this graphics chip does not draw the blocks'); gl.deleteProgram(pr); gl.deleteTexture(tab); tool = kind = null; }
}

// Packs one grey block and looks at it. A driver that fails here says nothing, and every picture would be empty: no trees, a black car.
function works(gl) {
  const two = gl.TEXTURE_2D, src = gl.createTexture(), mid = gl.createTexture(), a = new Uint32Array(4); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(two, tool.tab); gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(two, mid); gl.texStorage2D(two, 1, gl.RGBA32UI, 1, 1); gl.bindTexture(two, src); gl.texStorage2D(two, 1, gl.RGBA8, 4, 4); gl.texParameteri(two, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.texSubImage2D(two, 0, 0, 0, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(64).fill(128));
  gl.bindFramebuffer(gl.FRAMEBUFFER, tool.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, two, mid, 0); for (const k of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(k); gl.colorMask(true, true, true, true);
  gl.useProgram(tool.pr); gl.bindVertexArray(tool.vao); gl.uniform1i(tool.u.tS, 0); gl.uniform1i(tool.u.tT, 1); gl.uniform1i(tool.u.uL, 0); gl.uniform1i(tool.u.uG, 0); gl.uniform1i(tool.u.uA, 1); gl.viewport(0, 0, 1, 1); gl.clearBufferuiv(gl.COLOR, 0, [0, 0, 0, 0]); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA_INTEGER, gl.UNSIGNED_INT, a); gl.deleteTexture(src); gl.deleteTexture(mid); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); return a[0] > 0;
}

// Packs a texture that has not been drawn yet.
// The texture keeps its picture, so three.js can still send it unpacked, as it does when the graphics chip was reset.
const fits = (t, i = t.image) => kind && !(i.width % 4) && !(i.height % 4) && !R.getContext().isContextLost();
export const squeeze = async (t, alpha = false) => fits(t) ? unpacked(t.image, t.flipY, b => { if (fits(t)) for (const _ of pack(t, t.image, alpha, b, 0)); return t; }) : t;

// Puts another picture in the place of the one that a texture has, while the game goes on: the work is cut into small parts,
// one for each picture on the screen, and the new one is shown when all of it is done.
export async function refine(t, img, alpha, gone) {
  if (gone()) return;
  const from = Math.log2(img.width / t.image.width); if (t.userData.packed && fits(t, img)) { let done = false; await unpacked(img, t.flipY, async b => { if (b === img) return; const g = pack(t, img, alpha, b, 1); for (; ;) { await frame(); if (gone() || !fits(t, img)) { g.return(); break; } const r = g.next(); if (r.done) { done = r.value; break; } } }); if (done) sharpen(t, R.getContext().TEXTURE_2D, from); if (done || gone()) return; }
  t.dispose(); delete t.userData.packed; t.image = img; t.needsUpdate = true; // unpacked, or packed by a chip that has been reset: three.js sends it whole
}
// A finer picture would show at once. Its finest levels are held back at first and come in within a second, so that nothing jumps.
const level = (t, target, v) => { const gl = R.getContext(), h = R.properties.get(t).__webglTexture; if (!h || gl.isContextLost()) return false; R.state.bindTexture(target, h); gl.texParameterf(target, gl.TEXTURE_MIN_LOD, v); return true; };
function sharpen(t, target, from) { const soft = t.userData.soft ||= { value: 0 }; let last = 0, v = from; const step = now => { if (t.userData.gone) return; v = Math.max(0, v - from * Math.min(.1, last ? (now - last) / 1000 : 0)); last = now; soft.value = v; if (level(t, target, v) && v > 0) requestAnimationFrame(step); }; if (from > 0 && from < 4) { soft.value = from; level(t, target, from); requestAnimationFrame(step); } }
// The next picture on the screen, after the game has drawn it. In the menu there is time for more at once.
const frame = () => new Promise(ok => requestAnimationFrame(() => setTimeout(ok))), piece = () => /run|count/.test(window.__rally?.mode) ? 1 << 17 : 1 << 19; // pixels

// alpha: whether the picture has any; bits: the unpacked picture; parts: whether to stop after each piece of the work
function* pack(t, img, alpha, bits, parts) {
  const { width: w, height: h } = img, gl = R.getContext(); if (!tool) start(gl); if (!tool) { R.resetState(); return false; }
  const { u } = tool, srgb = t.colorSpace === T.SRGBColorSpace, fmt = srgb ? kind.srgb : kind.lin, n = Math.floor(Math.log2(Math.max(w, h))) + 1, size = l => [Math.max(1, w >> l), Math.max(1, h >> l)], two = gl.TEXTURE_2D;
  if (!parts) while (gl.getError() !== gl.NO_ERROR); // asking makes the game wait for the chip, so not while it goes on: by then the first pictures have shown that packing works
  const out = gl.createTexture(), src = gl.createTexture(), mid = gl.createTexture(), buf = gl.createBuffer(), rows = parts ? 64 : h, side = parts ? 512 : 1e9, mw = Math.min(w, side) / 4, mh = Math.min(h, side) / 4; let shown = false;
  const ready = () => { // the settings that all steps share; between two of them the game may have drawn with its own
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, parts ? false : t.flipY); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.activeTexture(gl.TEXTURE0); };
  const target = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, tool.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, two, mid, 0); gl.useProgram(tool.pr); gl.bindVertexArray(tool.vao); for (const k of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.POLYGON_OFFSET_FILL]) gl.disable(k); gl.colorMask(true, true, true, true);
    gl.uniform1i(u.tS, 0); gl.uniform1i(u.tT, 1); gl.uniform1i(u.uG, srgb); gl.uniform1i(u.uA, alpha); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(two, tool.tab); gl.activeTexture(gl.TEXTURE0); };
  const rest = () => { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); R.resetState(); gl.flush(); }; // so that the chip starts now, not when the next picture is drawn
  try {
    ready(); gl.bindTexture(two, out); gl.texStorage2D(two, n, fmt, w, h);
    const par = R.extensions.get('EXT_texture_filter_anisotropic'), wrap = { [T.RepeatWrapping]: gl.REPEAT, [T.ClampToEdgeWrapping]: gl.CLAMP_TO_EDGE, [T.MirroredRepeatWrapping]: gl.MIRRORED_REPEAT };
    gl.texParameteri(two, gl.TEXTURE_WRAP_S, wrap[t.wrapS]); gl.texParameteri(two, gl.TEXTURE_WRAP_T, wrap[t.wrapT]); gl.texParameteri(two, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(two, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (par && t.anisotropy > 1) gl.texParameterf(two, par.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(t.anisotropy, R.capabilities.getMaxAnisotropy()));
    gl.bindTexture(two, src); gl.texStorage2D(two, n, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h); gl.texParameteri(two, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST); gl.texParameteri(two, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindTexture(two, mid); gl.texStorage2D(two, 1, gl.RGBA32UI, mw, mh); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, mw * mh * 16, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    if (parts) for (let y = 0; y < h; y += rows) { ready(); gl.bindTexture(two, src); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(two, 0, 0, y, w, Math.min(rows, h - y), gl.RGBA, gl.UNSIGNED_BYTE, bits); rest(); yield; }
    else { gl.bindTexture(two, src); gl.texSubImage2D(two, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bits); } // a bitmap comes turned the right way already, the settings above are for plain pictures
    ready(); gl.bindTexture(two, src); gl.generateMipmap(two); if (parts) { rest(); yield; ready(); } target(); let did = 0;
    for (let l = 0; l < n; l++) { const [a, b] = size(l); for (let y = 0; y < b; y += side) for (let x = 0; x < a; x += side) { const c = Math.min(side, a - x), d = Math.min(side, b - y), bw = Math.ceil(c / 4), bh = Math.ceil(d / 4), len = bw * bh * 16;
      if (parts && did && did + c * d > piece()) { rest(); yield; ready(); target(); did = 0; } did += c * d;
      gl.bindTexture(two, src); gl.uniform1i(u.uL, l); gl.uniform2i(u.uO, x / 4, y / 4); gl.viewport(0, 0, bw, bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.readPixels(0, 0, bw, bh, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, buf); gl.bindTexture(two, out); // straight from the chip to the chip
      gl.compressedTexSubImage2D(two, l, x, y, c, d, fmt, len, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); } }
    const bad = parts ? gl.NO_ERROR : gl.getError(); if (bad !== gl.NO_ERROR) { console.warn('squeeze', bad); if (!parts) kind = null; return false; }
    const p = R.properties.get(t); if (parts && p.__webglTexture) gl.deleteTexture(p.__webglTexture); p.__webglTexture = out; p.__webglInit = true; t.image = img; p.__version = t.version; t.userData.packed = n; shown = true; // three.js takes it as sent
    if (!t.userData.gl) t.addEventListener('dispose', () => { const q = R.properties.get(t); if (q.__webglTexture && q.__webglTexture === t.userData.gl) { gl.deleteTexture(q.__webglTexture); R.properties.remove(t); } }); t.userData.gl = out; return true;
  } finally { gl.deleteTexture(src); gl.deleteTexture(mid); gl.deleteBuffer(buf); if (!shown) gl.deleteTexture(out); rest(); }
}

// The same for one layer of the ground, which is not packed.
export async function refineLayer(t, i, bits, n, from) {
  if (bits.width !== n || bits.height !== n) { const b = bits; bits = await createImageBitmap(b, { resizeWidth: n, resizeHeight: n, resizeQuality: 'high' }).catch(() => null); if (!bits) return; }
  const gl = R.getContext(), arr = gl.TEXTURE_2D_ARRAY, rows = 128; for (let y = 0; y < n; y += rows) { await frame(); if (t.userData.gone || gl.isContextLost()) return; R.initTexture(t); if (!y) level(t, arr, from); /* the finest levels, which the small pictures do not have, are out of sight until all layers are in */ gl.activeTexture(gl.TEXTURE0); gl.bindTexture(arr, R.properties.get(t).__webglTexture); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage3D(arr, 0, 0, y, i, n, rows, 1, gl.RGBA, gl.UNSIGNED_BYTE, bits); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); R.resetState(); }
}
export async function layersDone(t, from) { await frame(); const gl = R.getContext(), arr = gl.TEXTURE_2D_ARRAY; if (t.userData.gone || gl.isContextLost()) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(arr, R.properties.get(t).__webglTexture); gl.generateMipmap(arr); R.resetState(); sharpen(t, arr, from); }

// Whatever is taken out of the scene (the old sky and stage) also leaves graphics memory. The materials stay, or every
// shader would have to be built again; small pictures shared with the next stage are simply sent again.
export function sweep(scene) {
  scene.addEventListener('childremoved', e => e.child.traverse(o => { o.geometry?.dispose(); o.dispose?.(); o.userData.bones?.dispose();
    for (const m of [o.material].flat()) for (const k in m) if (m[k]?.isTexture && !m[k].userData.packed) m[k].dispose(); }));
}
