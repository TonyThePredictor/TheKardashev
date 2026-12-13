// ============================================================
// #perf: a small readout for checking speed on a real device.
// Frames a second, the slowest frame of the last second, how long the
// title screen took to be ready, and how long Play took to show the
// world. Only shows with #perf in the address. Reads the game only.
// ============================================================
'use strict';
{
if (/perf/.test(location.hash)) {
  const K = window.KARDASHEV, PLUG = K.PLUG;
  const box = document.createElement('div');
  box.id = 'perf'; box.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;font:600 12px/1.35 ui-monospace,monospace;color:#f3e6c8;background:rgba(10,8,4,.78);border:1px solid rgba(201,151,63,.5);border-radius:6px;padding:4px 7px;pointer-events:none;white-space:pre';
  document.body.appendChild(box);
  const nav = performance.getEntriesByType('navigation')[0];
  const ready = Math.round(performance.now());
  let play = null, playAt = 0, since = 0, frames = 0, worst = 0, last = performance.now(), t0 = last;
  let pressed = 0; // the press on Play, Continue or a map button: the world is made after it
  document.addEventListener('pointerdown', ev => { if (ev.target.closest && ev.target.closest('#intro button')) pressed = performance.now(); }, true);
  PLUG.start.push(() => { playAt = pressed && performance.now() - pressed < 30000 ? pressed : performance.now(); pressed = 0; play = null; since = 0; });
  const tick = now => {
    const d = now - last; last = now; frames++; worst = Math.max(worst, d);
    if (playAt && play === null && ++since >= 3) play = Math.round(now - playAt);
    if (now - t0 >= 1000) {
      const dpr = Math.min(2, devicePixelRatio || 1);
      box.textContent = `${Math.round(frames * 1000 / (now - t0))} fps · slowest ${Math.round(worst)} ms\n` +
        `scripts ready ${ready} ms${nav ? ` (page ${Math.round(nav.domContentLoadedEventEnd)} ms)` : ''}` +
        (play !== null ? `\nplay to world ${play} ms` : '') + `\n${innerWidth}×${innerHeight} at ${dpr}x · ${G.planet ? G.planet.ents.size : 0} buildings`;
      frames = 0; worst = 0; t0 = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
}
