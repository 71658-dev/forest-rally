// The engine of the rally car, worked out sample by sample: every cylinder fires on its own, its burst of gas runs down the exhaust and comes out at the back.
// So load, gear changes and pops all go through the same pipe, at any engine speed. This whole function also runs as text inside the audio thread: it must not use anything from outside itself.
export function makeEngine(sr, rnd = Math.random) {
  const TAU = Math.PI * 2, IDLE = 64, TOP = 276, exp = Math.exp, sin = Math.sin;            // firings a second at idle (1900 rpm) and at the top of the rev counter (8300 rpm)
  const lag = s => 1 - exp(-1 / (s * sr)), pole = f => 1 - exp(-TAU * f / sr), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const line = s => { const d = new Float32Array(Math.max(2, Math.round(s * sr))); let i = 0; return { get: () => d[i], put: v => { d[i] = v; if (++i === d.length) i = 0; } }; };
  const peak = (f, q, db) => { const A = 10 ** (db / 40), w = TAU * f / sr, al = sin(w) / (2 * q), c = -2 * Math.cos(w), a0 = 1 + al / A, b0 = (1 + al * A) / a0, b1 = c / a0, b2 = (1 - al * A) / a0, a2 = (1 - al / A) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x => { const y = b0 * x + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
  const tone = [peak(125, .7, 3), peak(545, 1.4, 2), peak(2600, .9, 3)];  // body and tail pipe
  const BIAS = [1.08, .92, .94, 1.05], runner = [.72, .84, .87, .74].map(ms => line(ms / 1000)), pipe = line(.0088), box = line(.00235), echo = [line(.047), line(.083), line(.131)]; // no two cylinders are alike; exhaust there and back; trees around
  const cyl = BIAS.map(() => ({ t: 1, amp: 0, pop: 0, wide: 1 })), TEETH = [13, 13, 15, 17, 19, 21];
  let want = { rpm: .2, gas: 0, v: 0, gear: 1, shift: false }, hz = IDLE, hzA = IDLE, load = 0, boost = 0, turn = 0, next = 0, rough = 0, wob = 0, cut = 0, lit = 9, blip = 0, over = 0, first = false, chuff = 0, hold = 0;
  let pl = 0, bl = 0, hp = 0, hp2 = 0, dark = 0, n1 = 0, n2 = 0, m1 = 0, m2 = 0, env = 0, el = 0, mesh = 0, diff = 0, whis = 0, vs = 0, mg = 13, crack = 0, gone = 0;
  const kHz = lag(.012), kOn = lag(.028), kOff = lag(.045), kUp = lag(.32), kDn = lag(.7), kV = lag(.05), k30 = pole(38), k70 = pole(70), kN1 = pole(3000), kN2 = pole(420), kM1 = pole(2600), kM2 = pole(700), kEnv = pole(900), kEcho = pole(1500), dt = 1 / sr;
  function fire(k, q) { // the exhaust valve of one cylinder opens
    const c = cyl[k], idle = clamp(1 - (hz - IDLE) / 60, 0, 1) * (1 - load), j = .05 + .15 * (1 - load) + .12 * idle; c.t = q * dt; c.pop = 0; c.wide = 1;
    let a = (.19 + .81 * load) * BIAS[k] * (1 + (rnd() + rnd() + rnd() - 1.5) * j * 1.3); if (idle > .5 && rnd() < .10) a *= .25; a *= 1 + .35 * idle;
    if (cut > 0 || hold > 0) a *= .10; else if (first) { first = false; a *= 1.5; c.pop = .7; } // spark back on: the unburnt fuel goes off
    if (over > 0 && load < .4 && hz > 118 && rnd() < .014 + .40 * over * over) { const s = rnd(); a += .2 + 1.1 * s * s; c.pop = .4 + s * .9; } // fuel burning in the hot exhaust, as the anti-lag system wants it
    if (hold > 0 && rnd() < .22) { a += .9; c.pop = 1; } c.amp = a;
  }
  return {
    set(m) { // called for every picture
      if (!(m.rpm >= 0 && m.gas >= 0 && m.v >= 0)) return; const w = want; want = { ...w, ...m };
      if (want.shift && !w.shift) { if (want.gear < w.gear) blip = 1; else { cut = .062; lit = 9; } }
      if (w.gas > .3 && want.gas <= .3) { over = hz > 125 ? 1 : 0; chuff = boost > .45 ? 1 : 0; } if (want.gas > .3) over = 0;
    },
    render(out) {
      const w = want, wish = Math.hypot(w.rpm * TOP, IDLE * .55), launch = w.gas > .5 && w.v < 1 && w.rpm > .60, limit = w.rpm > 1.028 && w.gas > .5; rough += (rnd() - .5) * .5 - rough * .08; const teeth = TEETH[w.gear] || 13;
      const kOver = exp(-out.length * dt / .42); over *= kOver; if (hz < 118) over = 0;
      for (let i = 0; i < out.length; i++) {
        // engine speed, with the shudder of the drive train when a gear bites
        const calm = clamp(1 - (hz - IDLE) / 90, 0, 1); lit += dt; const target = wish * (1 + rough * (.012 + .03 * calm) + .05 * blip); hzA += (target - hzA) * kHz; hz += (hzA - hz) * kHz; const f = hz * (1 + (lit < .5 ? .022 * exp(-lit / .11) * sin(TAU * 11 * lit) : 0));
        const g = Math.max(w.gas, blip > .25 ? .8 : 0) * (cut > 0 ? .3 : 1); load += (g - load) * (g > load ? kOn : kOff); boost += (w.gas - boost) * (w.gas > boost ? kUp : kDn); blip = blip > .001 ? blip * (1 - dt / .10) : 0; vs += (w.v - vs) * kV;
        if (cut > 0 && (cut -= dt) <= 0) { first = true; lit = 0; }
        if (launch || limit) { hold -= dt; if (hold < -.052 - .02 * crack) { hold = .030 + .012 * rnd(); crack = rnd(); } } else hold = -1; // the limiter takes the spark away in short bursts
        // four cylinders, one firing every quarter of the cycle
        const step = f / 4 * dt; turn += step; if (turn >= 1) turn -= 1; { const at = turn * 4 | 0; if (at !== next) { next = at; fire([0, 2, 3, 1][at], (turn * 4 - at) / f * sr); } }
        const white = rnd() * 2 - 1; n1 += (white - n1) * kN1; n2 += (n1 - n2) * kN2; const hiss = n1 - n2; m1 += (white - m1) * kM1; m2 += (m1 - m2) * kM2; let gas = 0, bang = 0;
        for (let k = 0; k < 4; k++) { const c = cyl[k], q = runner[k]; let p = 0; c.t += dt; const deg = c.t * f / 4, u = c.t / ((.00011 + .0125 / f * 4 * .28) * c.wide); if (u < 14) p = u * exp(1 - u) * c.amp; if (deg < .27) { const s = sin(deg / .27 * Math.PI); p += s * s * .75 * (c.amp * .8 + .04); } if (c.pop) { const e = exp(-c.t / .0042); bang += c.pop * e; if (e < .002) c.pop = 0; } gas += q.get(); q.put(p); }
        // down the exhaust: the open end throws part of every pulse back; steep pulses hiss
        env += (gas - env) * kEnv; const jet = hiss * (Math.max(0, env) * (.30 + .02 * load) + bang * .8 + .006); let x = gas + jet * 1.15;
        pl += (pipe.get() - pl) * .42; x -= pl * .26; pipe.put(x); bl += (box.get() - bl) * .5; const y = x - bl * .16; box.put(y);
        let s = y * 1.15; s = s / (1 + Math.abs(s) * .34) + .10 * s * Math.abs(s) / (1 + s * s); hp += (s - hp) * k30; s -= hp; hp2 += (s - hp2) * k70; s -= hp2 * .3;
        const open = .05 + .13 * load + .06 * w.rpm + .20 * Math.min(1, bang); dark += (s - dark) * open; s = dark * .9 + s * .10; for (const t of tone) s = t(s);
        // air drawn in, straight-cut gears, turbo
        const suck = (m1 - m2) * load * (.10 + .20 * w.rpm) * (.6 + .4 * sin(TAU * turn * 4)); mg += (teeth - mg) * .002; mesh += f / 2 * mg * dt; diff += vs * 20.2 * dt; whis += (4300 + 4600 * boost * (.6 + .4 * w.rpm) + 160 * rough) * dt; if (mesh > 1024) mesh -= 1024; if (diff > 1024) diff -= 1024; if (whis > 1024) whis -= 1024;
        const road = Math.min(1, vs / 14), pull = .35 + .65 * load, m = TAU * mesh, e = TAU * diff; let gear = road * pull * (.019 * (sin(m) + .35 * sin(2 * m)) * (1 + .35 * sin(m / 13)) + .021 * (sin(e) + .45 * sin(2 * e) + .2 * sin(3 * e)) * (1 + .25 * sin(e / 9)));
        const air = boost * boost * .006 * sin(TAU * whis) * load + (chuff > .01 ? (m1 - m2) * chuff * .34 * (.55 + .45 * sin(TAU * 31 * gone)) : 0); if (chuff > .01) { gone += dt; chuff *= 1 - dt / .085; } else gone = 0;
        let o = s * .50 + suck + gear + air; const ec = echo[0].get() * .5 - echo[1].get() * .42 + echo[2].get() * .36; el += (ec - el) * kEcho; echo[0].put(s + el * .25); echo[1].put(s - el * .2); echo[2].put(s); o += el * .10;
        out[i] = Math.tanh(o * .62);
      }
    }
  };
}
