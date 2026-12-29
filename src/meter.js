// With ?speed in the address: a line with the pictures per second, what is drawn and on which chip, to photograph on a device that cannot be measured otherwise.
export class Meter {
  constructor(say) { this.on = /[?&]speed\b/.test(location.search); this.say = say; this.t = this.n = this.slow = 0; if (!this.on) return; const e = this.el = document.createElement('div'); e.style.cssText = 'position:fixed;left:50%;bottom:2px;transform:translateX(-50%);z-index:9;padding:2px 8px;background:#000a;color:#fff;font:12px/1.4 monospace;pointer-events:none;white-space:nowrap'; document.body.append(e); }
  frame(dt) { if (!this.on) return; this.t += dt; this.n++; this.slow = Math.max(this.slow, dt); if (this.t < 1) return; this.el.textContent = `${(this.n / this.t).toFixed(0)} fps · max ${(this.slow * 1000).toFixed(0)} ms · ${this.say()}`; this.t = this.n = this.slow = 0; }
}
