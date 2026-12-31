// Keeps the pictures coming at an even beat, and picks how many points to draw so that they can.
// A screen takes a new picture only when it refreshes. A picture that needs one and a half of these steps would come now after one, now after two of them, and the road
// would jerk past, however many pictures there are in a second. So each gets the same whole number of steps: as few as the machine manages at full sharpness,
// else as many as still look fluid, and then as many points as can be drawn in that time.
const SPAN = .75, LATE = .15, GOOD = .05; // seconds per measurement; part of the pictures that come late: too many, and few enough
const LONGEST = 22.5; // ms that a picture may stay on the screen
const SCALE = .83; // the time for a picture grows with its points along a side to the power of 1.2, as some of the work does not depend on them

export class Pace {
  constructor(set) { this.set = set; this.step = 1000 / 60; this.tick = this.at = 0; this.idle = true; this.gaps = [[], []]; this.q = []; this.old = []; this.ms = []; this.era = 0; this.other = 3.5; this.limits(1, 1); } // other: ms of each picture's time that script and browser need for themselves
  // max, min: points along a side for each one of the page. was: what worked the last time: [steps per picture, points, ms per step]; keep: takes that down
  limits(max, min, was, keep) { this.max = max; this.min = Math.min(min, max); this.keep = keep; this.r = max; this.k = 1; this.wait = 2; this.need = this.other; this.hold = 0; this.pause = 30; this.trial = this.from = null; this.full = 0; this.noted = ''; this.rest();
    if (was?.length === 3 && was.every(x => x > 0)) { [this.k, , this.step] = was; this.k = Math.min(this.k, this.most()); this.go(was[1], this.k); } }
  most() { return Math.max(1, Math.floor(LONGEST / this.step)); }
  rest() { this.t = this.n = this.ok = this.late = 0; this.ms.length = 0; } // after a pause: forget what was measured
  go(r, k = this.k) { r = Math.min(this.max, Math.max(this.min, r)); if (Math.abs(r - this.r) < .01) r = this.r; if (r === this.r && k === this.k) return false; this.k = k; if (r !== this.r) { this.r = r; this.set(r); } this.skip = 3; this.era++; this.ms.length = 0; return true; }

  // The screen refreshes: is it time for the next picture? That goes by the clock and not by counting, or a step that the browser leaves out would cost another one.
  due(now) {
    const g = now - this.tick, l = this.gaps[this.idle ? 0 : 1], idle = this.idle; this.tick = now; this.idle = true;
    if (g > 2 && g < 70 && l.push(g) >= 60) { l.sort((a, b) => a - b); const s = l[15]; l.length = 0; if ((idle || s < this.step * .8) && Math.abs(s - this.step) > .3) { this.step = s; this.k = Math.min(this.k, this.most()); } } // after a picture the next step may come late, so that alone never makes them seem longer
    return now - this.at >= (this.k - .5) * this.step;
  }

  // Around each picture: how long does the graphics chip work on it? Not all browsers tell.
  clock(gl) { this.gl = gl; this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.q.length = this.old.length = 0; this.open = null; }
  start(now) { this.at = now; this.idle = false; const { gl, x } = this; if (!x || this.q.length > 5) return; this.open = this.old.pop() || gl.createQuery(); gl.beginQuery(x.TIME_ELAPSED_EXT, this.open); }
  stop() { const { gl, x, q } = this; if (this.open) { gl.endQuery(x.TIME_ELAPSED_EXT); q.push([this.open, this.era]); this.open = null; }
    while (q.length && gl.getQueryParameter(q[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [y, era] = q.shift(); if (era === this.era && !gl.getParameter(x.GPU_DISJOINT_EXT)) this.ms.push(gl.getQueryParameter(y, gl.QUERY_RESULT) / 1e6); this.old.push(y); } }

  frame(dt) { // seconds since the last picture
    if (this.skip > 0) { this.skip--; return; } // the pictures right after a change are not typical
    this.t += dt; this.n++; if (dt * 1000 > (this.k + .5) * this.step) this.late++; if (this.t < SPAN) return;
    const late = this.late / this.n, span = this.t, all = this.k * this.step, l = this.ms.sort((a, b) => a - b); let ms = l.length > 3 ? l[l.length >> 1] : 0; this.t = this.n = this.late = 0; l.length = 0; this.last = { late, ms }; // for tests
    if (ms > all * 1.25 && late < GOOD) { this.x = null; ms = 0; } // that cannot be: this browser's clock is wrong
    if (this.hold > 0) { this.hold -= span; return; }
    if (late > LATE) { this.ok = 0;
      if (this.trial) { const [r, k] = this.trial; this.trial = null; this.wait = Math.min(60, this.wait * 2); this.go(r, k); return; } // the last step up was too much: wait longer before the next try
      if (this.k < this.most()) { this.go(this.r, this.k + 1); return; }
      this.from ||= [this.r, late];
      if (this.r < this.from[0] * .8 && late > this.from[1] * .8) { this.go(this.from[0]); this.from = null; this.need = this.other; this.hold = this.pause; this.pause *= 2; return; } // fewer points do not help, as with a busy processor: keep the sharp picture
      if (!ms) { this.go(this.r * (late > .5 ? .78 : .89)); return; }
      if (ms < all - this.need) this.need = Math.min(all * .4, all - ms + 1); // the chip would have had the time: the rest needs more than was thought
      this.go(this.r * Math.min(.96, Math.max(.6, ((all - this.need) * .95 / ms) ** SCALE))); return; }
    if (late > GOOD) { this.ok = 0; if (this.k === this.most() && ms > all - this.need && ++this.full > 1) { this.full = 0; this.trial = null; this.go(this.r * Math.min(.97, ((all - this.need) * .95 / ms) ** SCALE)); } return; } // some come late, and the chip has no time to spare
    this.from = null; this.full = 0; this.ok += span; if (this.trial && this.ok > 3) { this.trial = null; this.wait = Math.max(2, this.wait * .7); }
    if (this.ok > 6 && this.keep) { const s = [this.k, +this.r.toFixed(3), +this.step.toFixed(2)]; if (this.noted !== s.join()) { this.noted = s.join(); this.keep(s); } }
    if (this.ok <= this.wait || this.trial) return; const was = [this.r, this.k];
    if (this.r < this.max) { const by = ms ? Math.min(1.15, ((all - this.need) * .93 / ms) ** SCALE) : 1.1; if (by > 1.04 && this.go(this.r * by)) { this.trial = was; this.ok = 0; } }
    else if (this.k > 1 && (!ms || ms < all - this.step - this.need) && this.go(this.r, this.k - 1)) { this.trial = was; this.ok = 0; }
  }
}
