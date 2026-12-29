// Picks the drawing resolution while driving, aiming for 60 pictures a second. It may start below the finest. What lies above 'free' is a gift: taken only while it costs no pictures, so a 120 Hz screen stays at 120, and not asked for again after two refusals.
const SPAN = .75, GOOD = 1 / 57, BAD = 1 / 52; // seconds per measurement; average time per picture that counts as fast enough, and as too slow

export class Pace {
  constructor(set) { this.set = set; this.limits(1, 1); }
  limits(max, min, start = max, free = max) { this.max = max; this.min = Math.min(min, max); this.r = Math.min(max, Math.max(this.min, start)); this.free = free; this.best = 1; this.no = 0; this.wait = 5; this.rest(); this.hold = 0; this.pause = 30; this.trial = null; this.from = null; }
  rest() { this.t = this.n = this.ok = 0; } // after a pause: forget what was measured
  go(r) { r = Math.min(this.max, Math.max(this.min, r)); if (Math.abs(r - this.r) < .01) return false; this.r = r; this.set(r); this.skip = 3; return true; }
  frame(dt) {
    if (this.skip > 0) { this.skip--; return; } // the pictures right after a change are not typical
    this.t += dt; this.n++; if (this.t < SPAN) return; const a = this.t / this.n, span = this.t; this.t = this.n = 0;
    if (this.hold > 0) { this.hold -= span; return; }
    this.best = Math.min(this.best, a);
    if (a > (this.trial && this.r > this.free ? Math.min(BAD, this.best * 1.12) : BAD)) { this.ok = 0;
      if (this.trial) { const gift = this.r > this.free; this.go(this.trial); if (gift && ++this.no > 1) this.max = this.r; this.trial = null; this.wait = Math.min(60, this.wait * 2); return; } // the last step up was too much: wait longer before the next try
      this.from ||= { r: this.r, a };
      if (this.r < this.from.r * .8 && a > this.from.a * .94) { this.go(this.from.r); this.from = null; this.hold = this.pause; this.pause *= 2; return; } // fewer pixels do not help (a 30 Hz screen, or a busy processor): keep the sharp picture
      this.go(this.r * (a > 1 / 38 ? .78 : .89)); return; }
    this.from = null; if (a > GOOD) { this.ok = 0; return; }
    this.ok += span; if (this.trial && this.ok > 3) { this.trial = null; this.wait = Math.max(5, this.wait * .7); }
    if (this.ok > this.wait && this.r < this.max) { this.ok = 0; const was = this.r; if (this.go(this.r * 1.1)) this.trial = was; }
  }
}
