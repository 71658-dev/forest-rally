// The engine is a real recording, cut into loops at several engine speeds. Gravel, turbo, landings, start lights and the co-driver are synthesised.
const read = (u, kind) => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r[kind](); });
export class Sound {
  constructor() { this.mute = false; this.a = null; this.lastShift = false; this.loops = []; }
  load() { return this.files ||= Promise.all([read('engine.json', 'json'), read('engine.mp3', 'arrayBuffer')]).catch(e => { this.files = null; console.warn('engine sound', e); }); } // the game still runs without it
  async engineOn() { // one looping source per engine speed, all running, only the nearest two are heard
    const f = await this.load(); if (!f || this.loops.length) return; const a = this.a, [t, bytes] = f, b = await a.decodeAudioData(bytes.slice(0)); if (this.loops.length) return; this.tab = t;
    this.loops = t.loops.map(l => { const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.loop = true; s.loopStart = l.at; s.loopEnd = l.at + l.len; g.gain.value = 0; s.connect(g).connect(this.lp); s.start(0, l.at + Math.random() * l.len); return { s, g, hz: l.hz, on: l.on }; });
    this.on = this.loops.filter(l => l.on); this.off = [this.on[0], ...this.loops.filter(l => !l.on)].sort((p, q) => p.hz - q.hz); // recorded under power, and with the throttle closed; both share the idle
  }
  start() {
    if (this.a) { this.a.resume?.(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { const a = this.a = new AC(), out = this.out = a.createGain(), cp = a.createDynamicsCompressor(); out.gain.value = this.mute ? 0 : .75; out.connect(cp).connect(a.destination);
      const nb = this.nb = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.lp = a.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = .5; this.eg = a.createGain(); this.eg.gain.value = 0; this.lp.connect(this.eg).connect(out);
      const noise = (type, f, q) => { const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return [g, b]; };
      this.gr = noise('bandpass', 900, .6); this.sl = noise('bandpass', 2300, .8); this.wi = noise('lowpass', 420, .4); this.tu = noise('bandpass', 5200, 9); this.ra = noise('highpass', 2600, .3); this.engineOn().catch(e => console.warn('engine sound', e));
    } catch { this.a = null; }
  }
  set(p, v, t = .05) { p.setTargetAtTime(v, this.a.currentTime, t); }
  setMute(m) { this.mute = m; if (this.a) this.set(this.out.gain, m ? 0 : .75, .02); if (m) try { speechSynthesis.cancel(); } catch { } }
  engine(rpm, gas, v, slide, air, surf, shift, rain) { if (!this.a) return; this.set(this.ra[0].gain, rain ? .035 + Math.min(.03, v * .0008) : 0, .2); if (this.loops.length) { const T = this.tab, hz = T.idle + (T.top - T.idle) * Math.max(0, rpm - .16) / .84, w = new Map(), power = Math.min(1, gas * 1.6);
      for (const [L, k] of [[this.on, power], [this.off, 1 - power]]) { let i = 0; while (i < L.length - 2 && hz > L[i + 1].hz) i++; const x = Math.min(1, Math.max(0, Math.log(hz / L[i].hz) / Math.log(L[i + 1].hz / L[i].hz))); w.set(L[i], (w.get(L[i]) || 0) + k * (1 - x)); w.set(L[i + 1], (w.get(L[i + 1]) || 0) + k * x); }
      for (const l of this.loops) { this.set(l.s.playbackRate, hz / l.hz, .025); this.set(l.g.gain, Math.sqrt(w.get(l) || 0), .03); }
      this.set(this.lp.frequency, 1400 + rpm * 2600 + gas * 9000, .05); this.set(this.eg.gain, shift ? .5 : .55 + gas * .75 + rpm * .25, .03); }
    const q = air ? 0 : Math.min(1, v / 32); this.set(this.gr[0].gain, q * (surf > .5 ? .26 : .15), .06); this.set(this.gr[1].frequency, 500 + v * 24, .1); this.set(this.sl[0].gain, air ? 0 : Math.min(.24, slide * .030), .06); this.set(this.wi[0].gain, Math.min(.20, v * v * .00011), .1); this.set(this.tu[0].gain, gas * rpm * .035, .15); this.set(this.tu[1].frequency, 3200 + rpm * 4200, .1);
    if (shift && !this.lastShift && rpm > .6) this.burst(.05, 1500, .20); if (!gas && this.lg && rpm > .62) for (let i = 0; i < 3; i++) this.burst(.045, 700 + Math.random() * 900, .30, .05 + i * .075 + Math.random() * .03); this.lastShift = shift; this.lg = gas; }
  burst(len, f, g, at = 0) { if (!this.a) return; const a = this.a, t = a.currentTime + at, s = a.createBufferSource(), b = a.createBiquadFilter(), q = a.createGain(); s.buffer = this.nb; b.type = 'lowpass'; b.frequency.value = f; q.gain.setValueAtTime(g, t); q.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(b).connect(q).connect(this.out); s.start(t, Math.random()); s.stop(t + len + .02); }
  thud(g, hard) { this.burst(hard ? .35 : .28, hard ? 900 : 260, Math.min(1.1, g * 1.4)); }
  beep(f, len) { if (!this.a) return; const a = this.a, t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.10, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len); }
  horn() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.beep(f, .35), i * 130)); }
  idle() { if (this.a) { for (const g of [this.eg, this.gr[0], this.sl[0], this.wi[0], this.tu[0], this.ra[0]]) this.set(g.gain, 0, .08); } try { speechSynthesis.cancel(); } catch { } }
  speak(t) { if (this.mute) return; try { const s = window.speechSynthesis; if (!s) return; const u = new SpeechSynthesisUtterance(t), v = s.getVoices(); u.lang = 'zh-TW'; u.voice = v.find(x => /zh[-_](TW|Hant)/i.test(x.lang)) || v.find(x => /^zh/i.test(x.lang)) || null; if (v.length && !u.voice) return; u.rate = 1.35; u.volume = 1; s.cancel(); s.speak(u); } catch { } }
}
