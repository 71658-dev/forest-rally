// The cover shown while files come in and the stage is built.
const $ = id => document.getElementById(id), KB = { 'car.json': 2500, 'near.webp': 3000, 'trees.webp': 2200, 'trees_s.webp': 2000, 'trees_n.webp': 2000, 'trees_n_s.webp': 1000, 'people.json': 1300, 'people.webp': 1100, 'people_s.json': 900 }; // rough sizes of the big files, others count as 350
// index.html has already asked for the files that are needed in any case
export const get = u => { const e = window.early?.[u]; if (!e) return fetch(u); delete window.early[u]; return e; };
let all = 0, done = 0, shown = 0, car = 0, busy = true;
const go = v => { if (!busy || v <= shown) return; shown = Math.min(1, v); const k = Math.round(shown * 100); $('lbar').style.transform = `scaleX(${shown})`; $('lpct').textContent = k + '%'; $('ltrack').setAttribute('aria-valuenow', k); }; // never runs backwards
const count = () => go(.04 + .80 * done / Math.max(all, 1));
export function track(u, p) { const w = KB[u] || 350; all += w; return p.then(r => { done += w; count(); return r; }); }
export function carPart(f) { const x = Math.min(1, f) * KB['car.json']; if (!f) all += KB['car.json']; if (x > car) { done += x - car; car = x; count(); } } // the car arrives in one long stream
export const tell = (text, v) => { $('ltxt').textContent = text; go(v); };
export function cover(first) { const l = $('load'); busy = true; all = done = 0; shown = -1; tell('載入中', 0); l.classList.toggle('again', !first); l.classList.remove('off'); l.hidden = false; $('menu').inert = $('end').inert = true; }
export function uncover() { tell('準備好了', 1); busy = false; $('menu').inert = $('end').inert = false; const l = $('load'); l.classList.add('off'); setTimeout(() => { if (!busy) l.hidden = true; }, 450); }
export function fail(e) { console.error(e); window.loadFailed('載入失敗，請檢查網路後再試一次'); }
