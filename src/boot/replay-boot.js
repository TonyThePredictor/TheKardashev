// ============================================================
// Replay boot: loaded before every game script, and active only with #replay
// in the address (replay.js does the rest once the game is loaded).
// A replay re-plays a benchmark run log on the same seed, so the game's dice must
// fall exactly as they did in the run. Two streams keep them apart:
// - the game's own rolls (the simulation and the tools) use the seeded stream the
//   benchmark harness uses (bench/game.mjs), started at the same state;
// - everything drawn while a frame is painted (particles, camera shake, sounds)
//   uses the browser's own Math.random, so watching never moves the game's dice.
// The harness never paints frames during a run, so this is the same stream it saw.
// ============================================================
'use strict';
if (/^#replay/.test(location.hash)) {
  const real = Math.random;
  let s = 1, sim = true;
  const seeded = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = () => sim ? seeded() : real();
  // every frame callback (the game's painting, and the replay's own loop) draws from the
  // browser's stream unless it says otherwise with __replayRng.sim(true)
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(ts => { const was = sim; sim = false; try { cb(ts); } finally { sim = was; } });
  window.__replayRng = { seed(v) { s = v | 0; }, sim(on) { const was = sim; sim = !!on; return was; } };
}
