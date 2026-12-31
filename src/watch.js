// Self-driving, to enjoy the view: the car drives alone, and this decides from where it is seen. One finger, the mouse, the keys or a stick
// turn the view, two fingers, the wheel or the triggers bring it closer. Nothing in here touches the driving itself.
import * as T from 'three';
import { W } from './stage.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (dt, k) => 1 - Math.exp(-dt * k), turnTo = a => Math.atan2(Math.sin(a), Math.cos(a)), rad = Math.PI / 180;
// Around the car: az, the angle from straight behind it (+ is its right side); el, how far above; d, metres away. On board: yaw and pitch of the head. Beside the road: the same, added to the way towards the car.
export const VIEWS = [
  { id: 'rear', name: '車後', az: 0, el: .17, d: 7.6 }, { id: 'side', name: '車側', az: 1.15, el: .12, d: 5.4 }, { id: 'sky', name: '空拍', az: .30, el: .62, d: 24 },
  { id: 'road', name: '路邊', fixed: true }, { id: 'roof', name: '車頂', at: [0, 1.86, .25], fov: 60 }, { id: 'in', name: '車內', at: [-.36, 1.13, -.13], fov: 62 }];
const NEAR = 3.6, FAR = 34, LOW = -.06, HIGH = .88; // how close and how far, and how low and how high above the car: seen from higher up, the trees, which are pictures standing upright, would be flat
const TOPS = 20;      // most trees are lower than this
const ROOM = 5;       // metres to each side of the middle of the road that are free of trees, fences and spectators

export class Watch {
  constructor(cvs, on) { // on: { tap, use }: a tap on the picture, and any use of the controls
    this.view = 0; this.sight = 1e9; /* how far one can see, in fog */ this.fingers = new Map(); this.go = new T.Vector3(); this.look = new T.Vector3(0, 0, -1); this.lean = 0; this.fov = 60; this.far = 8; this.keys = {}; this.on = on; this.busy = false; this._L = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, th: 0 }; this.p = new T.Vector3(); this.q = new T.Vector3(); this.e = new T.Euler(0, 0, 0, 'YXZ'); this.r = new T.Quaternion();
    this.active = false; const F = this.fingers, mid = () => { let x = 0, y = 0; for (const f of F.values()) { x += f.x; y += f.y; } return [x / F.size, y / F.size]; }, apart = () => { const [a, b] = F.values(); return Math.hypot(a.x - b.x, a.y - b.y); };
    cvs.addEventListener('pointerdown', e => { if (!this.active || (e.pointerType === 'mouse' && e.button > 1) || F.size > 1) return; e.preventDefault(); if (!F.size) { this.moved = 0; this.since = performance.now(); } else this.moved = 99; F.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { cvs.setPointerCapture(e.pointerId); } catch { } });
    cvs.addEventListener('pointermove', e => { if (!this.active) return; const f = F.get(e.pointerId); if (!f) { if (e.pointerType === 'mouse') on.use(); return; } const [x, y] = mid(), gap = F.size > 1 ? apart() : 0; f.x = e.clientX; f.y = e.clientY; const [u, v] = mid(); this.moved += Math.hypot(u - x, v - y);
      if (this.moved > 6) { this.turn(u - x, v - y, e.pointerType === 'mouse' ? .8 : 1); if (gap > 20) this.zoom(apart() / gap); } });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cvs.addEventListener(n, e => { if (!F.delete(e.pointerId) || !this.active) return; if (n === 'pointerup' && !F.size && this.moved <= 6 && performance.now() - this.since < 400) on.tap(); });
    cvs.addEventListener('wheel', e => { if (!this.active) return; e.preventDefault(); on.use(); this.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0016)); }, { passive: false }); // also what a pinch on a touchpad sends
    cvs.addEventListener('contextmenu', e => { if (this.active) e.preventDefault(); });
  }
  // The road, the arches over it, and spots beside it from which a long piece of it can be seen
  stage(st, near) { if (this.st === st && this.near === near) return; this.st = st; this.near = near; this.spots = this.find(); }
  start() { this.active = true; this.pick(this.view, true); }
  stop() { this.active = false; this.fingers.clear(); this.keys = {}; }
  // Back to where the view starts, too
  pick(i, cut) { const was = VIEWS[this.view], v = VIEWS[this.view = (i + VIEWS.length) % VIEWS.length]; this.yaw = this.pitch = 0; this.mag = 1; this.spot = null; this.want = { az: v.az || 0, el: v.el || 0, d: Math.min(v.d || 0, this.sight / 3) };
    if (cut || !v.d || !was.d) { this.cut = true; this.now = { ...this.want, yaw: 0, pitch: 0, mag: 1 }; this.raise = 0; this.shrink = 1; } else { this.now.az = turnTo(this.now.az); this.slow = 1; } this.busy = true; }
  // x, y: points on the page that a finger went; the scene goes along with it
  turn(x, y, k = 1) { const v = VIEWS[this.view], s = k * Math.PI * 1.15 / Math.max(500, innerWidth); this.busy = true; this.slow = 0; if (v.d) { this.want.az -= x * s; this.want.el = clamp(this.want.el + y * s, LOW, HIGH); } else { const z = s * .75 * Math.min(1, this.fov / 62); /* the narrower the view, the finer */ this.yaw += x * z; this.pitch += y * z; } }
  zoom(f) { this.busy = true; this.slow = 0; if (VIEWS[this.view].d) this.want.d = clamp(this.want.d / f, NEAR, FAR); else this.mag = clamp(this.mag * f, .7, 4); }
  // keys and sticks: how fast to turn (-1 to 1) and to come closer, for dt seconds
  steer(x, y, z, dt) { if (x || y) this.turn(x * dt * Math.max(500, innerWidth) * .42, y * dt * Math.max(500, innerWidth) * .30); if (z) this.zoom(Math.exp(z * dt * 1.3)); }

  // How many metres from (x, y, z) in the direction (a, b, c) stay clear: no hill, and no wood, in between. The wood leaves the road free, less so near the ground.
  clear(x, y, z, a, b, c, d, hint) {
    const { st, _L: L } = this; let h = hint; for (let t = 1.2; ; t += t < 8 ? .8 : 1.6) { const e = Math.min(t, d), px = x + a * e, py = y + b * e, pz = z + c * e; st.locate(px, pz, h, L); h = L.i; const road = st.Y[L.a], up = py - road, off = L.d;
      if (up < TOPS && off > this.room(up, L.s)) return Math.max(0, e - Math.min(e, (off - this.room(up, L.s)) / Math.max(.25, Math.hypot(a, c)))); if (off > W + 1 && st.gridY(px, pz) > py - .25) return Math.max(0, e - 1); if (e >= d) return d; } }
  room(up, s) { const { st } = this, k = Math.min(Math.abs(s - st.start), Math.abs(s - st.finish)); return ROOM + .10 * Math.max(0, up) - 1.7 * Math.exp(-((k / 5) ** 2)); } // the arches are narrower

  find() {
    const { st, _L: L } = this, out = [], sees = (x, y, z, i) => { const X = st.X[i], Y = st.Y[i] + .7, Z = st.Z[i], n = Math.ceil(Math.hypot(X - x, Z - z) / 2.5); let h = i; for (let k = 1; k < n; k++) { const t = k / n, px = X + (x - X) * t, py = Y + (y - Y) * t, pz = Z + (z - Z) * t; st.locate(px, pz, h, L); h = L.i; if (L.d > ROOM + .6 || (L.d > W + 1 ? st.gridY(px, pz) : st.Y[L.a]) > py - .1) return false; } return true; };
    for (let i = 20, n = 0; i < st.N - 30; i += 4, n++) for (const side of [-1, 1]) { const s = i * 2; if (Math.min(Math.abs(s - st.start), Math.abs(s - st.finish)) < 16) continue; const off = side * (W + 1.25), x = st.X[i] + Math.cos(st.T[i]) * off, z = st.Z[i] - Math.sin(st.T[i]) * off, y = st.ground(x, z, i) + [.75, 1.5, 2.7][(n + (side > 0 ? 1 : 0)) % 3]; let bad = st.locate(x, z, -1, L).d < W + 1; this.near(x, z, (a, b, r) => { if ((a - x) ** 2 + (b - z) ** 2 < (r + 1.1) ** 2) bad = true; }); for (const n of st.notes) if (!n.jump && n.lvl <= 4 && n.dir === side) for (const f of n.lvl < 3 ? [.35, .6, .85] : [.5]) if (Math.abs(n.s + n.len * f - s) < 5) bad = true; /* a corner board stands there */ if (bad) continue;
      let a = i, b = i; while (a > 0 && i - a < 55 && sees(x, y, z, a - 1)) a--; while (b < st.N - 1 && b - i < 45 && sees(x, y, z, b + 1)) b++; if (b - a > 18) out.push({ s, x, y, z, from: a * 2, to: b * 2 }); }
    return out;
  }
  next(s) { let best = null, q = -1e9; for (const p of this.spots) { const ahead = p.s - s; if (ahead < 14 || ahead > 95 || p === this.spot) continue; const from = Math.max(p.from, p.s - this.sight), v = this.end(p) - Math.max(s, from) - Math.max(0, from - s) * (this.sight < 99 ? 1 : 5); if (v > q) { q = v; best = p; } } return best; }

  end(p) { return Math.min(p.to, p.s + Math.min(60, this.sight * .8)); }

  // c: the car as it is drawn; body: its body, for what is seen from on board. Places the camera. still: the picture stands
  place(c, body, cam, dt, tall) {
    const v = VIEWS[this.view], n = this.now, { p, q } = this; if (!this.cut) { const f = ease(dt, this.slow ? 4 : 15); n.az += (this.want.az - n.az) * f; n.el += (this.want.el - n.el) * f; n.d *= (this.want.d / n.d || 1) ** f; n.yaw += (this.yaw - n.yaw) * f; n.pitch += (this.pitch - n.pitch) * f; n.mag *= (this.mag / n.mag) ** f; }
    this.busy = Math.abs(this.want.az - n.az) + Math.abs(this.want.el - n.el) + Math.abs(this.want.d - n.d) * .05 + Math.abs(this.yaw - n.yaw) + Math.abs(this.pitch - n.pitch) + Math.abs(this.mag - n.mag) > .002 || this.fingers.size > 0;
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); this.go.set(cs * c.u - sn * c.w, 0, -sn * c.u - cs * c.w); if (v.d) this.around(c, cam, dt, tall); else if (v.fixed) this.beside(c, cam, dt, tall); else this.aboard(v, c, body, cam, tall);
    this.fov = cam.fov; cam.getWorldDirection(q); const flat = Math.hypot(q.x, q.z); this.look.set(q.x / flat, 0, q.z / flat); const up = cam.position.y - this.st.gridY(cam.position.x, cam.position.z); this.lean = Math.max(0, up) * .8 * clamp((-q.y - .3) / .5, 0, 1); // looking down: what lies behind the camera comes into view
    this.far = Math.hypot(cam.position.x - c.x, cam.position.y - c.y, cam.position.z - c.z); if (v.fixed) this.go.set(0, 0, 0); const was = this.cut; this.cut = false; return was;
  }
  around(c, cam, dt, tall) {
    const { now: n, st } = this, sp = Math.hypot(c.w, c.u), slip = sp > 5 && c.w > 0 ? Math.atan2(c.u, c.w) : 0, to = c.yaw - slip * .85; /* behind where the car goes, more than where it points: it takes its corners sideways, and that is what there is to see */ if (this.cut) { this.base = to; this.ty = c.y; } this.base += turnTo(to - this.base) * ease(dt, 3.6); this.ty += (c.y - this.ty) * ease(dt, 9);
    const az = this.base + n.az, sn = Math.sin(az), cs = Math.cos(az), y = this.ty + .75, lead = Math.min(.4, 9 / Math.max(sp, 1)), x1 = c.x + this.go.x * lead, z1 = c.z + this.go.z * lead, y1 = st.Y[clamp(c.hint + Math.round(sp * lead / 2), 0, st.N - 1)] + .75; // the wood comes nearer in a moment: look a little ahead
    // Where the wood or a hill is in the way, come closer or go up, whichever changes less
    let best = -9, up = 0, near = 1; for (let k = 0; k < 9; k++) { const e = Math.min(HIGH, n.el + k * .11), ce = Math.cos(e), se = Math.sin(e), f = Math.min(this.clear(c.x, y, c.z, sn * ce, se, cs * ce, n.d, c.hint), sp > 2 ? this.clear(x1, y1, z1, sn * ce, se, cs * ce, n.d, c.hint) : 1e9) / n.d, s = Math.min(1, f) - .55 * (e - n.el); if (s > best) { best = s; up = e - n.el; near = Math.min(1, f); } if (f >= 1 || e >= HIGH) break; }
    near = Math.max(near, Math.min(1, NEAR / n.d)); if (this.cut) { this.raise = up; this.shrink = near; } this.raise += (up - this.raise) * ease(dt, 2.4); this.shrink += (near - this.shrink) * ease(dt, near < this.shrink ? 4.5 : 1.3);
    const e = Math.min(HIGH, n.el + this.raise), d = Math.max(n.d * this.shrink, Math.min(n.d, NEAR * .95)), p = this.p.set(c.x + sn * Math.cos(e) * d, y + Math.sin(e) * d, c.z + cs * Math.cos(e) * d), L = st.locate(p.x, p.z, -1, this._L), k = Math.min(Math.abs(L.s - st.start), Math.abs(L.s - st.finish));
    if (k < 14 && L.d < 9) { const h = p.y - st.Y[L.a], w = Math.exp(-((k / 6) ** 4)); if (h > 2.9 && h < 8) p.y += ((h < 5.6 ? 2.9 : 8) - h) * w; } // under the arch, or well over it
    p.y = Math.max(p.y, st.ground(p.x, p.z) + .42); cam.position.copy(p); cam.up.set(0, 1, 0); this.q.set(c.x, y - .1, c.z); cam.lookAt(this.q); cam.fov = tall ? 68 : 52;
  }
  aboard(v, c, body, cam, tall) { // on the roof the head turns freely; from the driver's seat there is only as much to see as was made of the inside
    const n = this.now, fov = clamp((tall ? v.fov + 14 : v.fov) / n.mag, 16, 86); this.p.set(...v.at).applyMatrix4(body.matrixWorld); cam.position.copy(this.p); if (v.id === 'in') { const h = Math.atan(Math.tan(fov * rad / 2) * cam.aspect), low = -Math.max(0, 47 * rad - fov * rad / 2); this.pitch = clamp(this.pitch, Math.max(-.5, low), .28); const y = Math.max(0, 73 * rad - h - Math.max(0, -this.pitch) * .7); this.yaw = clamp(this.yaw, -y, y); } else this.pitch = clamp(this.pitch, -1.0, 1.1);
    body.getWorldQuaternion(this.r); const e = this.e.setFromQuaternion(this.r, 'YXZ'), k = v.id === 'in' ? 1 : .35, tilt = Math.cos(n.yaw); e.x = e.x * .8 * tilt + n.pitch - .07; e.z *= .7 * k * tilt; e.y += n.yaw; cam.quaternion.setFromEuler(e); cam.fov = fov;
  }
  beside(c, cam, dt, tall) { // like a photographer who runs ahead to the next spot
    const o = this.spot; if (!o || c.s > this.end(o) || c.s < o.from - 30) { const f = this.next(c.s); if (f || !o) { this.spot = f || this.spots.reduce((a, b) => Math.abs(b.s - c.s) < Math.abs(a.s - c.s) ? b : a); if (o) this.cut = true; if (this.cut) { this.yaw = this.pitch = this.now.yaw = this.now.pitch = 0; } } }
    const s = this.spot, dx = c.x - s.x, dy = c.y + .6 - s.y, dz = c.z - s.z, f = Math.hypot(dx, dz), y = Math.atan2(-dx, -dz), x = Math.atan2(dy, f); if (this.cut) { this.ay = y; this.ax = x; this.af = f; } this.ay += turnTo(y - this.ay) * ease(dt, 14); this.ax += (x - this.ax) * ease(dt, 8); this.af += (f - this.af) * ease(dt, 5);
    cam.position.set(s.x, s.y, s.z); const fov = 2 * Math.atan((tall ? 5.2 : 3.4) / Math.max(4, this.af)) / rad; this.pitch = clamp(this.pitch, -1.1 - this.ax, 1.2 - this.ax); cam.quaternion.setFromEuler(this.e.set(this.ax + this.now.pitch, this.ay + this.now.yaw, 0)); cam.fov = clamp(clamp(fov, 15, tall ? 74 : 58) / this.now.mag, 9, 80);
  }
}
