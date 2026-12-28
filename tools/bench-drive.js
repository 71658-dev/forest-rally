// Goes at the end of game.js in the test page (build-bench.mjs): lets the car drive itself over the first part of 暮林 at dusk in smooth quality, and
// measures. The Unity trial (unity/RallyTrial) does the same, so the two can be compared. What the trial does not have is left out here too: people,
// dust, tracks and the figures on the screen.
{
  const WARM = 3, RUN = 15; let clock = 0, begun = -1, prev = 0, times = [], done = null;
  const hide = document.createElement('style'); hide.textContent = '#hud,#touch,#menu,#end,#pause{display:none!important}'; document.head.append(hide);
  const still = () => { dust.o.visible = tracks.o.visible = false; for (const m of world.root.children) if (m.geometry?.attributes.aB && m.geometry.attributes.aW) m.layers.disableAll(); snd.setMute(true); };
  const tick_ = now => { requestAnimationFrame(tick_); const dt = prev ? (now - prev) / 1000 : 0; prev = now; if (!done) return;
    if (dt > 1.5 && clock > WARM || document.hidden) { const d = done; done = null; G.mode = 'pause'; d({ broken: true }); return; } // the screen went off, or another app came in front
    clock += dt; if (clock < WARM) return; if (begun < 0) { begun = clock; return; } times.push(dt); if (clock - begun < RUN) return;
    times.sort((a, b) => b - a); const sum = times.reduce((a, b) => a + b, 0), n = Math.max(1, Math.floor(times.length / 100)), slow = times.slice(0, n).reduce((a, b) => a + b, 0), d = done; done = null; G.auto = false; G.mode = 'pause';
    d({ w: cvs.width, h: cvs.height, fps: times.length / sum, low: n / slow, s: G.c.s, top: [60, 90, 120, 144].find(r => times.filter(t => Math.abs(t * r - 1) < .08).length > times.length * .92) || 0 }); };
  requestAnimationFrame(tick_);
  window.__bench = { ready: () => !!G.ready, gpu, close() { try { R.forceContextLoss(); } catch { } },
    run: k => new Promise(ok => { still(); most = ratio = (devicePixelRatio || 1) * k; pace.limits(ratio, ratio); grid(); size(); G.best = null; G.auto = true; G.c = fresh(); G.clock = G.pen = 0; G.splits = []; G.rec = []; G.noteI = 0; G.spoke = 1e9; dirt.value = 0; acc = 0; camV.set(0, 0, 0); camInit = true; G.mode = 'run'; times = []; clock = 0; begun = -1; done = ok; }) };
}
