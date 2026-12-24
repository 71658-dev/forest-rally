// Touch controls for phones and tablets: a steering pad, and pedals that push harder the higher the finger is.
const $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const CURVE = { soft: 1.8, mid: 1.25, sharp: .8 }, SIZE = { s: .84, m: 1, l: 1.2 };
const DEF = { steer: 'slide', resp: 'mid', size: 'm', side: 'r', full: /Android/i.test(navigator.userAgent) ? '1' : '0' }; // on an iPad a downward swipe leaves full screen, so there it starts off

export class Pads {
  constructor(coarse, saved, save) {
    this.set = Object.assign({}, DEF, saved); this.save = save; this.on = coarse; this.held = new Map(); this.v = { steer: 0, gas: 0, brake: 0, hand: false }; this.onswitch = () => { };
    this.el = { steer: $('tsteer'), gas: $('tgas'), brake: $('tbrake'), hand: $('thand') }; const box = $('touch');
    box.addEventListener('pointerdown', e => { const t = e.target.closest('[data-p]'); if (!t) return; e.preventDefault(); const k = t.dataset.p; for (const [id, h] of this.held) if (h.k === k) this.held.delete(id); // the newest finger wins
      this.box = {}; for (const n in this.el) this.box[n] = this.el[n].getBoundingClientRect(); this.held.set(e.pointerId, { k, x: e.clientX, y: e.clientY }); try { t.setPointerCapture(e.pointerId); } catch { } this.update(); });
    box.addEventListener('pointermove', e => { const h = this.held.get(e.pointerId); if (!h) return; h.x = e.clientX; h.y = e.clientY; this.slide(h); this.update(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(n, e => { if (this.held.delete(e.pointerId)) this.update(); });
    box.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); box.addEventListener('contextmenu', e => e.preventDefault()); // no magnifier, no menu on a long press
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.use(true); }, true);
    this.panel(); this.look();
  }
  use(on) { if (this.on === on) return; this.on = on; this.clear(); this.onswitch(); } // keys or a gamepad take the pads away, a touch brings them back
  clear() { this.held.clear(); this.update(); }
  slide(h) { // a finger can go from one pedal to the other without being lifted
    if (h.k !== 'gas' && h.k !== 'brake') return; const g = this.box.gas, b = this.box.brake, right = g.left > b.left, mid = right ? (b.right + g.left) / 2 : (g.right + b.left) / 2, d = (h.x - mid) * (right ? 1 : -1), to = d > 12 ? 'gas' : d < -12 ? 'brake' : h.k;
    if (to !== h.k && ![...this.held.values()].some(q => q.k === to)) h.k = to;
  }
  update() {
    const v = this.v, at = { steer: 0, gas: 0, brake: 0 }, down = {}; v.steer = v.gas = v.brake = 0; v.hand = false;
    for (const { k, x, y } of this.held.values()) { const r = this.box[k]; down[k] = true;
      if (k === 'hand') v.hand = true;
      else if (k === 'steer') { const p = clamp((x - (r.left + r.right) / 2) / (r.width * .42), -1, 1), a = Math.abs(p); if (this.set.steer === 'keys') at.steer = Math.sign(p); else at.steer = p; v.steer = this.set.steer === 'keys' ? -Math.sign(p) : a < .07 ? 0 : -Math.sign(p) * ((a - .07) / .93) ** 1.35; }
      else { const l = clamp((r.bottom - r.height * .12 - y) / (r.height * .72), 0, 1); at[k] = .1 + .9 * l; v[k] = .1 + .9 * l ** CURVE[this.set.resp]; } }
    for (const k in this.el) this.el[k].classList.toggle('on', !!down[k]);
    for (const k of ['gas', 'brake']) { this.el[k].querySelector('i').style.transform = `scaleY(${at[k]})`; this.el[k].querySelector('output').textContent = down[k] ? Math.round(v[k] * 100) + '%' : ''; }
    const s = this.el.steer; s.style.setProperty('--x', at.steer); s.classList.toggle('lt', at.steer < 0); s.classList.toggle('rt', at.steer > 0);
  }
  look() { const s = this.set, t = $('touch'); t.style.setProperty('--k', SIZE[s.size] || 1); t.classList.toggle('swap', s.side === 'l'); t.classList.toggle('keys2', s.steer === 'keys'); $('thint').textContent = (s.steer === 'keys' ? '按左右轉向' : '左右滑動轉向') + '，踏板越往上力道越大'; }
  panel() { // the settings sheet, from the menu and from pause
    const d = $('tset'); for (const b of document.querySelectorAll('.topen')) b.onclick = () => d.showModal(); $('tok').onclick = () => d.close(); d.addEventListener('keydown', e => e.stopPropagation());
    $('tfull').hidden = !document.fullscreenEnabled;
    const mark = () => { for (const b of d.querySelectorAll('[data-k]')) b.setAttribute('aria-pressed', this.set[b.dataset.k] === b.dataset.v); }; mark();
    for (const b of d.querySelectorAll('[data-k]')) b.onclick = () => { this.set[b.dataset.k] = b.dataset.v; this.save(this.set); mark(); this.clear(); this.look(); if (b.dataset.k === 'full') b.dataset.v === '1' ? this.full() : document.fullscreenElement && document.exitFullscreen(); };
  }
  full() { if (this.on && this.set.full === '1' && document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => { }); }
}
