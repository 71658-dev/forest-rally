// The engine is worked out in the audio thread (engine.js). Gravel, landings, start lights and the co-driver are synthesised here.
import { makeEngine } from './engine.js';
const THREAD = `registerProcessor('engine', class extends AudioWorkletProcessor { constructor() { super(); this.e = (${makeEngine})(sampleRate); this.rest = 0; this.port.onmessage = m => { if (m.data.rest) this.rest ||= 1; else { this.rest = 0; this.e.set(m.data); } }; } process(_, o) { if (this.rest && this.rest++ > 250) return true; this.e.render(o[0][0]); return true; } });`; // silent in menus: nothing to work out
const LOUD = 2; // engine against gravel and wind
export class Sound {
  constructor() { this.mute = false; this.a = null; this.eng = null; }
  async engineOn() {
    const a = this.a; if (a.audioWorklet && window.AudioWorkletNode) { const u = URL.createObjectURL(new Blob([THREAD], { type: 'text/javascript' })); try { await a.audioWorklet.addModule(u); const n = new AudioWorkletNode(a, 'engine', { numberOfInputs: 0, outputChannelCount: [1] }); n.connect(this.eg); this.eng = m => n.port.postMessage(m); return; } catch (e) { console.warn('engine thread', e); } finally { URL.revokeObjectURL(u); } }
    const e = makeEngine(a.sampleRate), n = this.node = a.createScriptProcessor(1024, 0, 1); let rest = false; n.onaudioprocess = v => { const o = v.outputBuffer.getChannelData(0); if (rest) o.fill(0); else e.render(o); }; n.connect(this.eg); this.eng = m => { rest = !!m.rest; if (!rest) e.set(m); }; // older browsers: on the main thread
  }
  start() {
    if (this.a) { this.a.resume?.(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { const a = this.a = new AC(), out = this.out = a.createGain(), cp = a.createDynamicsCompressor(); out.gain.value = this.mute ? 0 : .75; out.connect(cp).connect(a.destination);
      const nb = this.nb = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.eg = a.createGain(); this.eg.gain.value = 0; this.eg.connect(out);
      const noise = (type, f, q) => { const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return [g, b]; };
      this.gr = noise('bandpass', 900, .6); this.sl = noise('bandpass', 2300, .8); this.wi = noise('lowpass', 420, .4); this.ra = noise('highpass', 2600, .3); this.engineOn().catch(e => console.warn('engine sound', e));
    } catch { this.a = null; }
  }
  set(p, v, t = .05) { p.setTargetAtTime(v, this.a.currentTime, t); }
  setMute(m) { this.mute = m; if (this.a) this.set(this.out.gain, m ? 0 : .75, .02); if (m) try { speechSynthesis.cancel(); } catch { } }
  engine(rpm, gas, v, slide, air, surf, shift, rain, gear) { if (!this.a) return; this.set(this.ra[0].gain, rain ? .035 + Math.min(.03, v * .0008) : 0, .2); if (this.eng) { this.eng({ rpm, gas: +gas, v, gear, shift }); this.set(this.eg.gain, LOUD, .03); }
    const q = air ? 0 : Math.min(1, v / 32); this.set(this.gr[0].gain, q * (surf > .5 ? .26 : .15), .06); this.set(this.gr[1].frequency, 500 + v * 24, .1); this.set(this.sl[0].gain, air ? 0 : Math.min(.24, slide * .030), .06); this.set(this.wi[0].gain, Math.min(.20, v * v * .00011), .1); }
  burst(len, f, g, at = 0) { if (!this.a) return; const a = this.a, t = a.currentTime + at, s = a.createBufferSource(), b = a.createBiquadFilter(), q = a.createGain(); s.buffer = this.nb; b.type = 'lowpass'; b.frequency.value = f; q.gain.setValueAtTime(g, t); q.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(b).connect(q).connect(this.out); s.start(t, Math.random()); s.stop(t + len + .02); }
  thud(g, hard) { this.burst(hard ? .35 : .28, hard ? 900 : 260, Math.min(1.1, g * 1.4)); }
  beep(f, len) { if (!this.a) return; const a = this.a, t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.10, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len); }
  horn() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.beep(f, .35), i * 130)); }
  idle() { if (this.a) { this.eng?.({ rest: 1 }); for (const g of [this.eg, this.gr[0], this.sl[0], this.wi[0], this.ra[0]]) this.set(g.gain, 0, .08); } try { speechSynthesis.cancel(); } catch { } }
  speak(t) { if (this.mute) return; try { const s = window.speechSynthesis; if (!s) return; const u = new SpeechSynthesisUtterance(t), v = s.getVoices(); u.lang = 'zh-TW'; u.voice = v.find(x => /zh[-_](TW|Hant)/i.test(x.lang)) || v.find(x => /^zh/i.test(x.lang)) || null; if (v.length && !u.voice) return; u.rate = 1.35; u.volume = 1; s.cancel(); s.speak(u); } catch { } }
}
