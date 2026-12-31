// Pictures on their way in. A picture is fetched once and kept as the small file it came in; unpacking it, which takes
// much longer than reading it, is left to the browser's own threads, and never for more than a few pictures at a time,
// because an unpacked one takes up to 50 MB.
import { track, get } from './loading.js';

const SMALL = matchMedia('(pointer:coarse)').matches; export const rich = fine => fine || !SMALL; // the full pictures and the near trees? Phones have little memory and do without them in smooth quality
const got = {}, ok_ = new Set();
export const here = u => ok_.has(u); // it has come in
export const picture = u => got[u] ||= track(u, (async () => {
  const r = await get(u); if (!r.ok) throw new Error(u); const file = await r.blob(), at = URL.createObjectURL(file), i = new Image();
  try { await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error(u)); i.src = at; }); } finally { URL.revokeObjectURL(at); } i.file = file; ok_.add(u); return i;
})()).catch(e => { delete got[u]; throw e; }); // so that it can be tried again

let free = 3; const line = [];
// Calls use(bitmap) with the unpacked picture, or with the picture itself where the browser cannot do it on the side.
export async function unpacked(img, flip, use) {
  if (free > 0) free--; else await new Promise(ok => line.push(ok)); let b = null;
  try { b = await createImageBitmap(img.file, { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => null); if (b && (b.width !== img.width || b.height !== img.height)) { b.close(); b = null; } return await use(b || img); }
  finally { b?.close(); if (line.length) line.shift()(); else free++; }
}
