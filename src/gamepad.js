// A gamepad outside of driving: moves through the menus, presses buttons, pauses. Steering and pedals are read in game.js.
const REPEAT = [.38, .14], hidden = e => !e.offsetParent && getComputedStyle(e).position !== 'fixed'; // seconds before a held direction repeats, and between repeats

export function firstPad() { try { const g = navigator.getGamepads(); if (!g) return null; for (let i = 0; i < g.length; i++) { const p = g[i]; if (p && p.connected) return p; } return null; } catch { return null; } }

// The gamepad shakes with the car: landings, blows, sliding tyres and rough ground. Only while the player drives with it.
export class Rumble {
  constructor() { this.used = 0; this.t = 0; }
  feel(dt, c, slide, on) {
    this.t -= dt; if (!on || !this.used) return; const blow = Math.min(1, Math.max(c.land * .16, c.hit * .14)); if (blow < .25 && this.t > 0) return;
    const v = Math.min(1, Math.abs(c.w) / 30), strong = Math.max(blow, c.air > 0 ? 0 : (1 - c.surf) * v * .5), weak = Math.max(blow * .7, Math.min(.45, slide * .04)); if (strong < .04 && weak < .06) return;
    this.t = blow >= .25 ? .22 : .09; try { firstPad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: this.t * 1000 + 40, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => { }); } catch { }
  }
}

export class PadMenu {
  // on: { pause, camera, rescue, leave, back } ; layer(): the open sheet or dialog, or null while driving
  constructor(layer, on) { this.layer = layer; this.on = on; this.down = {}; this.dir = ''; this.wait = 0; this.at = null; this.armed = true; addEventListener('pointerdown', () => this.mark(false), true); addEventListener('keydown', () => this.mark(false), true); }
  mark(v) { document.body.classList.toggle('pad', v); }
  // Buttons that were held when driving began or went on do not count until they are let go.
  hand(p) { const d = !!p.buttons[0]?.pressed; if (!d) this.armed = true; return d && this.armed; }
  frame(dt) {
    const p = firstPad(); if (!p) { this.down = {}; this.dir = ''; return; }
    const hit = i => { const d = !!p.buttons[i]?.pressed, was = this.down[i]; this.down[i] = d; return d && !was; };
    const ok = hit(0), back = hit(1), cam = hit(3), view = hit(8), start = hit(9), box = this.layer();
    if (!box) { this.dir = ''; if (start) this.on.pause(); else if (cam) this.on.camera(); else if (view) this.on.rescue(); else if (back) this.on.leave(); return; }
    const x = p.axes[0] || 0, y = p.axes[1] || 0, b = i => p.buttons[i]?.pressed, dir = b(12) || y < -.6 ? 'up' : b(13) || y > .6 ? 'down' : b(14) || x < -.6 ? 'left' : b(15) || x > .6 ? 'right' : '';
    let move = false; if (dir !== this.dir) { this.dir = dir; this.wait = REPEAT[0]; move = !!dir; } else if (dir && (this.wait -= dt) <= 0) { this.wait = REPEAT[1]; move = true; }
    if (!move && !ok && !back && !start) return;
    this.mark(true); if (box.closest('[inert]')) return; // still loading
    const all = [...box.querySelectorAll('button')].filter(e => !e.disabled && !hidden(e)); if (!all.length) return;
    if (back || start) { this.armed = false; this.on.back(box, start); return; }
    let cur = all.find(e => e === document.activeElement) || all.find(e => e === this.at || (this.at?.id && e.id === this.at.id)); // the stage buttons are made anew after a choice
    if (!cur) { this.go(all.find(e => e.classList.contains('go')) || all[0]); if (!ok) return; cur = this.at; }
    if (move) this.go(this.next(all, cur, dir) || cur); else { this.go(cur); this.armed = false; cur.click(); }
  }
  go(e) { this.at = e; e.focus(); e.scrollIntoView({ block: 'nearest' }); }
  next(all, cur, dir) { // the nearest button that way; one straight ahead wins over one to the side
    const m = e => { const r = e.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2, r]; }, [cx, cy, c] = m(cur), side = dir === 'left' || dir === 'right', s = dir === 'left' || dir === 'up' ? -1 : 1; let best = null, bd = 1e9;
    for (const e of all) { if (e === cur) continue; const [x, y, r] = m(e), a = (side ? x - cx : y - cy) * s; if (a < 4) continue;
      const gap = side ? Math.max(0, r.top - c.bottom, c.top - r.bottom) : Math.max(0, r.left - c.right, c.left - r.right); if (side && gap > 0) continue;
      const d = a + gap * 3 + Math.abs(side ? y - cy : x - cx) * .2; if (d < bd) { bd = d; best = e; } }
    return best;
  }
}
