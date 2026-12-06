// The Kardashev benchmark: one game in a headless browser, driven through the
// same tools the page offers over WebMCP (api.js), with a fair clock.
//
// Fair clock: game time is frozen while the agent thinks. It only moves while an
// action plays out (walking, mining) or when the agent calls kardashev_wait, and
// then by exact game ticks (KARDASHEV.manualClock), never by real frames.
// So a slow model is not punished for thinking, and a fast one gains nothing.
// Randomness is seeded, so every run of a scenario starts from the same world.
import { createRequire } from 'node:module';
// CommonJS lookup, so a global Playwright install (NODE_PATH) works as well as a local one
const { chromium } = createRequire(import.meta.url)('playwright');
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// Runs in the page before any game script: a seeded Math.random and a gate on
// requestAnimationFrame, so the frame loop (and with it the simulation) only
// runs while the harness lets it.
const INIT = `(() => {
  let s = 1;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const raf = window.requestAnimationFrame.bind(window);
  let open = true, held = null;
  // a frame already queued when the gate closes is held too, not run
  window.requestAnimationFrame = cb => { if (!open) { held = cb; return 0; } return raf(ts => { if (!open) { held = cb; return; } cb(ts); }); };
  window.__bench = {
    seedRandom(v) { s = v | 0; },
    pause() { open = false; },
    resume() { open = true; if (held) { const c = held; held = null; raf(c); } },
  };
})();`;

export const WAIT_TOOL = {
  name: 'kardashev_wait',
  description: 'Let the factory run for a number of game seconds without acting (1 to 300). Game time only passes while you act or wait, so waiting is how machines, research and smelting get work done. It can also be a step of kardashev_batch.',
  inputSchema: { type: 'object', properties: { seconds: { type: 'integer', minimum: 1, maximum: 300 } }, required: ['seconds'] },
};

export class Game {
  static async open({ headless = true } = {}) {
    const g = new Game();
    // CHROMIUM_PATH: use an already installed Chromium instead of Playwright's download
    g.browser = await chromium.launch({ headless, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
    g.page = await g.browser.newPage({ viewport: { width: 1280, height: 800 } });
    await g.page.addInitScript(INIT);
    // the title font comes from the web; the game does not need it
    await g.page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    g.page.on('pageerror', e => { g.errors.push(String(e.message || e)); });
    await g.page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await g.page.waitForFunction(() => window.KARDASHEV && window.KARDASHEV.api && window.KARDASHEV.tools);
    return g;
  }
  constructor() { this.errors = []; }

  // a new game on a fixed seed: the same map, the same rivals, the same weather rolls
  async start(seed) {
    await this.page.evaluate(seed => {
      const K = window.KARDASHEV; window.__bench.seedRandom(seed);
      try { localStorage.clear(); } catch (e) {}
      K.startGame(false); newGame(seed);
      for (const w of G.worlds) for (const L of w.layers) L.col = null;
      rebuildAll(); K.cam.x = G.player.x; K.cam.y = G.player.y;
      window.__bench.pause();
      // the harness owns the clock: actions advance the game by exact ticks, never by real frames
      K.manualClock = ms => { const n = Math.max(1, Math.round(ms / 1000 * 60)); for (let i = 0; i < n && !G.lost; i++) tick(); };
    }, seed);
  }

  async tools() {
    const list = await this.page.evaluate(() => window.KARDASHEV.tools.map(({ run, ...d }) => d));
    return [...list, WAIT_TOOL];
  }

  // one tool call; returns the parsed result and the game seconds it took
  async call(name, input = {}) {
    if (name === 'kardashev_wait') return this.wait(input.seconds);
    return this.page.evaluate(async ({ name, input }) => {
      const t = window.KARDASHEV.tools.find(t => t.name === name), t0 = G.time;
      if (!t) return { result: { ok: false, error: 'unknown tool ' + name }, gameSeconds: 0 };
      let result;
      try { result = await t.run(input || {}); } catch (e) { result = { ok: false, error: String(e && e.message || e) }; }
      if (G.events.length > 500) G.events.splice(0, G.events.length - 100);
      if (result && result.entity) { const { entity, ...rest } = result; result = rest; }
      return { result, gameSeconds: +(G.time - t0).toFixed(2) };
    }, { name, input });
  }

  // fast-forward the simulation by whole ticks, as fast as the CPU allows
  async wait(seconds) {
    const s = Math.max(1, Math.min(300, seconds | 0));
    return this.page.evaluate(s => {
      const t0 = G.time, n = Math.round(s * 60), g0 = G.goal;
      for (let i = 0; i < n && !G.lost; i++) { tick(); if (G.events.length > 500) G.events.splice(0, G.events.length - 100); }
      const g = GOALS[G.goal];
      return { result: { ok: true, waited: +(G.time - t0).toFixed(1), milestonesReached: GOALS.slice(g0, G.goal).map(x => x.name), nextMilestone: g ? { name: g.name, progress: g.check(G) } : null }, gameSeconds: +(G.time - t0).toFixed(2) };
    }, s);
  }

  // everything the scoreboard needs, read straight from the game state
  async metrics() {
    return this.page.evaluate(() => {
      const kIndex = w => w > 0 ? (Math.log10(w) - 6) / 10 : null;
      const sum = m => Object.values(m || {}).reduce((a, b) => a + b, 0);
      const built = {}; let buildings = 0;
      for (const w of G.worlds) for (const L of w.layers) for (const e of L.ents.values()) if (e.k !== 'rival') { buildings++; built[e.k] = (built[e.k] || 0) + 1; }
      const peak = Math.max(G.power.peak, G.power.smooth + (typeof sphereWatts === 'function' ? sphereWatts() : 0));
      return {
        gameSeconds: +G.time.toFixed(1),
        milestones: G.goal, milestonesTotal: GOALS.length, milestone: GOALS[G.goal] ? GOALS[G.goal].name : 'all done',
        age: AGES[G.age].name, ageIndex: G.age,
        research: Object.keys(G.tech.done).length, researchTotal: TECHS.length,
        peakPowerW: Math.round(G.power.peak), kardashev: kIndex(peak),
        launches: typeof launches === 'function' ? launches() : 0, colonies: G.worlds.length,
        dyson: typeof sphereDone === 'function' ? +sphereDone().toFixed(4) : 0,
        buildings, built,
        produced: { mined: sum(G.stats.mined), smelted: sum(G.stats.smelted), assembled: sum(G.stats.assembled), handMined: sum(G.stats.hand), handCrafted: sum(G.stats.crafted) },
        climate: +(((G.worlds[0] || {}).climate || 0)).toFixed(3),
        lost: !!G.lost,
      };
    });
  }

  async screenshot(file) {
    await this.page.evaluate(() => { window.__bench.resume(); });
    await this.page.waitForTimeout(300);
    await this.page.evaluate(() => window.__bench.pause());
    await this.page.screenshot({ path: file });
  }

  async close() { await this.browser.close(); }
}

// One number for the leaderboard. Milestones dominate (the game's own ladder),
// then research, then the Kardashev index; ties break on game time and actions.
export function score(m) {
  return Math.round(m.milestones * 1000 + m.research * 100 + Math.max(0, (m.kardashev ?? -1) + 1) * 1000 + Math.log10(1 + m.launches) * 500);
}
