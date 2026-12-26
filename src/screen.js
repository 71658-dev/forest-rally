// Full screen: by button or the F key, by itself when a run starts, and on phones turned sideways.
const d = document, apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const app = navigator.standalone === true || ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode:${m})`).matches); // opened from the home screen: nothing around the picture already
const phone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
const can = () => !!(d.fullscreenEnabled || d.webkitFullscreenEnabled), now = () => d.fullscreenElement || d.webkitFullscreenElement || null;
export const AUTO = apple ? '0' : '1'; // on an iPad a downward swipe leaves full screen, so there it starts off

export class Screen {
  // wish: { get, set } for the choice that is kept ('1' or '0'); left(): full screen has ended
  constructor(wish, left) {
    this.wish = wish; this.turned = 0; this.buttons = [...d.querySelectorAll('.full')];
    const tell = !can() && apple && !app && location.protocol !== 'file:'; // an iPhone gives full screen only to pages opened from its home screen
    for (const b of this.buttons) { b.hidden = app || !(can() || tell); b.onclick = () => { if (tell) d.getElementById('fhelp').showModal(); else this.toggle(); }; }
    for (const n of ['fullscreenchange', 'webkitfullscreenchange']) d.addEventListener(n, () => { this.look(); if (now()) this.sideways(); else left(); });
    this.look();
  }
  look() { const on = !!now(); for (const b of this.buttons) { b.setAttribute('aria-label', on ? '離開全螢幕' : '全螢幕'); b.title = b.getAttribute('aria-label') + '（F）'; const t = b.querySelector('span'); if (t) t.textContent = on ? '離開全螢幕' : '全螢幕'; b.querySelector('path').setAttribute('d', on ? 'M7 2v5H2M11 2v5h5M7 16v-5H2M11 16v-5h5' : 'M2 7V2h5M16 7V2h-5M2 11v5h5M16 11v5h-5'); } }
  toggle() { const off = !!now(); this.wish.set(off ? '0' : '1'); if (off) this.exit(); else this.enter(); }
  start() { if (this.wish.get() === '1') this.enter(); } // at the start of a run and after a pause; the browser allows it only after a click, a key or a touch
  enter() { if (app || now() || !can()) return; const e = d.documentElement; try { (e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen())?.catch?.(() => { }); } catch { } }
  exit() { if (now()) (d.exitFullscreen || d.webkitExitFullscreen).call(d)?.catch?.(() => { }); }
  sideways() { if (!phone || !screen.orientation?.lock) return; if (matchMedia('(orientation:portrait)').matches) this.turned = performance.now(); screen.orientation.lock('landscape').catch(() => { this.turned = 0; }); }
  ours() { const t = performance.now() - this.turned < 2500; this.turned = 0; return t; } // the picture turned because of the above, not in the player's hands
}
