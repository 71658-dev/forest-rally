// The game starts with small versions of the big pictures (name_0.webp, made by tools/starters.py). The full ones come in
// afterwards, in the order in which they matter, and take the place of the small ones piece by piece, a little work per
// picture on the screen, so that the drive stays smooth. The page that works offline has everything at hand and skips this.
import * as T from 'three';
import { picture, unpacked, here } from './pictures.js';
import { squeeze, refine, refineLayer, layersDone } from './squeeze.js';

const WHOLE = typeof OFF !== 'undefined', jobs = [], layers = new Map(); let open = false, busy = 0, order = 0, left = 0, line = Promise.resolve();
const WITHOUT = new Set(['props.webp', 'grain.webp']); // small as they are
export const RANK = { road: 0, trees: 1, near: 2, rest: 3 };

// Whoever throws a texture away for good says so in its userData.gone. make(img) gives the texture for a picture. small: false where nothing can be shown before the full picture is there.
export async function inTwo(u, make, alpha, rank, small = true) {
  if (WHOLE || here(u) || WITHOUT.has(u)) { const t = await squeeze(make(await picture(u)), alpha); t.userData.whole = true; t.userData.full = Promise.resolve(); return t; }
  const img = small ? await picture(first(u)) : Object.assign(document.createElement('canvas'), { width: 4, height: 4 }), t = await squeeze(make(img), alpha);
  t.userData.full = later(rank, u, i => refine(t, i, alpha, () => t.userData.gone)); return t;
}
export const first = u => u.replace(/(_s)?\.webp$/, '_0.webp');
export const starter = u => WHOLE || here(u) ? u : first(u);

// The layers of the ground: list of file names, one for each; the small ones have half the size, those with the shape of the ground a quarter. All of them were filled with small pictures.
export function groundLater(t, list, n) {
  let left = list.length; const from = list[0].includes('_n') ? 2 : 1; layers.set(t, { list, n }); t.addEventListener('dispose', () => { layers.delete(t); });
  list.forEach((u, i) => later(RANK.road, u, img => unpacked(img, false, b => t.userData.gone || refineLayer(t, i, b, n, from)).then(() => --left || t.userData.gone || layersDone(t, from)))); }
// A graphics chip that was reset gets the small ground again; the other textures keep the full picture themselves.
export const reset = () => { for (const [t, { list, n }] of [...layers]) groundLater(t, list, n); };

function later(rank, u, use) { return new Promise(ok => { left++; jobs.push({ rank, at: order++, u, use, ok }); jobs.sort((a, b) => a.rank - b.rank || a.at - b.at); next(); }); }
// Two files come in side by side; the graphics chip gets them one after another.
function next() {
  while (open && busy < 2 && jobs.length) { const j = jobs.shift(); busy++;
    picture(j.u).then(i => { busy--; next(); return line = line.then(() => j.use(i)).catch(e => console.warn('detail', j.u, e)); }, async () => { busy--; if ((j.tries = (j.tries || 0) + 1) < 4) { await new Promise(r => setTimeout(r, 4000 * j.tries)); jobs.push(j); next(); return false; } return false; }) // a lost connection: try again, the small picture stays meanwhile
      .then(r => { if (r !== false) { left--; j.ok(); } }); }
}
export const go = () => { open = true; next(); };
export const hold = () => { open = false; }; // while another stage is being built, its own files go first
export const waiting = () => left;
