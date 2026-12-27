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
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import { DETAIL_ARG } from './present.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
    randomState() { return s; },
    pause() { open = false; },
    resume() { open = true; if (held) { const c = held; held = null; raf(c); } },
  };
})();`;

export const WAIT_TOOL = {
  name: 'kardashev_wait',
  description: 'Let the factory run for a number of game seconds without acting (1 to 300). Game time only passes while you act or wait, so waiting is how machines, research, smelting and hand crafting get work done. until ends the wait early: "crafted" when the hand-crafting queue is empty, "research" when a research finishes, "milestone" when a milestone is reached. It can also be a step of kardashev_batch.',
  inputSchema: { type: 'object', properties: { seconds: { type: 'integer', minimum: 1, maximum: 300 }, until: { type: 'string', enum: ['crafted', 'research', 'milestone'], description: 'optional: stop early when this happens' } }, required: ['seconds'] },
};

// Finds a browser to run the game in: CHROMIUM_PATH, then Playwright's own
// Chromium, then an installed Chrome or Edge, so most machines need no download.
export async function launchBrowser(headless) {
  if (process.env.CHROMIUM_PATH) return chromium.launch({ headless, executablePath: process.env.CHROMIUM_PATH });
  const tried = [];
  for (const opt of [{}, { channel: 'chrome' }, { channel: 'msedge' }, { channel: 'chromium' }]) {
    try { return await chromium.launch({ headless, ...opt }); } catch (e) { tried.push((opt.channel || 'playwright chromium') + ': ' + String(e.message || e).split('\n')[0]); }
  }
  throw new Error('no browser found to run the game. Install Google Chrome, or run `npx playwright install chromium`, or set CHROMIUM_PATH.\n' + tried.join('\n'));
}

export class Game {
  // root: the folder holding index.html (the repository root by default)
  static async open({ headless = true, root = ROOT } = {}) {
    const g = new Game();
    g.browser = await launchBrowser(headless);
    g.page = await g.browser.newPage({ viewport: { width: 1280, height: 800 } });
    await g.page.addInitScript(INIT);
    // the title font comes from the web; the game does not need it
    await g.page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    g.page.on('pageerror', e => { g.errors.push(String(e.message || e)); });
    await g.page.goto(pathToFileURL(path.join(root, 'index.html')).href);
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

  // the names of the tools open now (disclosure.js): tool lists show only these
  async openTools() {
    const names = await this.page.evaluate(() => window.KARDASHEV.tools.filter(t => !window.KARDASHEV.toolOpen || window.KARDASHEV.toolOpen(t.name)).map(t => t.name));
    return new Set([...names, WAIT_TOOL.name]);
  }

  async tools() {
    const list = await this.page.evaluate(() => window.KARDASHEV.tools.map(({ run, ...d }) => d));
    // every tool takes "detail": true for its result in full (the harness shortens results by default: present.mjs)
    return [...list, WAIT_TOOL].map(t => ({ ...t, inputSchema: { ...(t.inputSchema || { type: 'object' }), properties: { ...((t.inputSchema || {}).properties || {}), detail: DETAIL_ARG } } }));
  }

  // one tool call; returns the parsed result and the game seconds it took
  async call(name, input = {}) {
    if (name === 'kardashev_wait') return this.wait(input.seconds, input.until);
    return this.page.evaluate(async ({ name, input }) => {
      const K = window.KARDASHEV, t = K.tools.find(t => t.name === name), t0 = G.time, i0 = G.events.length, st0 = K.status ? K.status() : null;
      if (!t) return { result: { ok: false, error: 'unknown tool ' + name }, gameSeconds: 0 };
      let result;
      try { result = await t.run(input || {}); } catch (e) { result = { ok: false, error: String(e && e.message || e) }; }
      // what happened meanwhile (raids, losses, cave-ins, storms...), which a person would see as toasts
      const news = K.news ? K.news(G.events.slice(i0)) : [];
      if (st0) news.push(...K.changes(st0, K.status()));
      if (news.length && result && typeof result === 'object') result.news = news;
      // rules v4: now and then a question when nothing moves (api.js K.reminder)
      if (K.reminder && result && typeof result === 'object') {
        const bad = result.ok === false ? (Array.isArray(result.results) && result.results.length ? result.results[result.results.length - 1] : result) : null;
        const rem = K.reminder({ tool: bad && bad.tool || name, ok: !bad, error: bad && bad.error, input: bad && bad.tool ? bad.input : input });
        if (rem) result = { reminder: rem.text, ...result }; // first, so it is read
      }
      // progressive disclosure: an age or a system that opened since the last call is briefed once (disclosure.js)
      const brief = K.disclose ? K.disclose() : [];
      if (brief.length && result && typeof result === 'object') result.briefing = brief;
      if (G.events.length > 500) G.events.splice(0, G.events.length - 100);
      if (result && result.entity) { const { entity, ...rest } = result; result = rest; }
      return { result, gameSeconds: +(G.time - t0).toFixed(2) };
    }, { name, input });
  }

  // fast-forward the simulation by whole ticks, as fast as the CPU allows
  async wait(seconds, until) {
    const s = Math.max(1, Math.min(300, seconds | 0));
    return this.page.evaluate(([s, until]) => {
      const K = window.KARDASHEV, t0 = G.time, n = Math.round(s * 60), g0 = G.goal, news = [], st0 = K.status ? K.status() : null;
      // news is read in slices before old events are trimmed, so nothing that happened is missed
      let i0 = G.events.length;
      const read = () => { if (window.KARDASHEV.news) news.push(G.events.slice(i0)); };
      // what changed on screen is sampled every 10 s, so power that went out and came back is still told
      let st = st0; const seen = [];
      // until: stop early (api.js K.waitDone); otherwise say when the hand-crafting queue ran dry, so a long wait is seen as one
      const u = until && K.waitDone && K.WAIT_UNTIL.includes(until) ? until : null, u0 = u ? K.waitStart() : null, q0 = G.queue.length; let stopped = null, dry = null;
      for (let i = 0; i < n && !G.lost; i++) { tick();
        if (u && K.waitDone(u, u0)) { stopped = u; break; }
        if (q0 && dry === null && !G.queue.length) dry = +(G.time - t0).toFixed(1); if (G.events.length > 500) { read(); G.events.splice(0, G.events.length - 100); i0 = G.events.length; }
        if (K.remindSample && i % 600 === 599) K.remindSample();
        if (st && i % 600 === 599) { const s2 = K.status(); seen.push(...K.changes(st, s2).map(c => ({ ...c, at: +G.time.toFixed(0) }))); st = s2; } }
      read(); if (G.events.length > 500) G.events.splice(0, G.events.length - 100);
      const told = K.news ? K.news(news.flat()) : [];
      if (st) told.push(...seen, ...K.changes(st, K.status()));
      told.splice(30);
      const g = GOALS[G.goal];
      const rem = K.reminder ? K.reminder({ tool: 'kardashev_wait', ok: true }) : null;
      const brief = K.disclose ? K.disclose() : [];
      return { result: { ...(rem ? { reminder: rem.text } : {}), ok: !G.lost, ...(G.lost ? { error: `the game is over: ${String(G.lost.name || 'the rival').replace(/^the /, 'The ')} won the war and absorbed your civilization at ${Math.round(G.lost.at)} s; no game time passes now`, gameOver: true } : {}), waited: +(G.time - t0).toFixed(1), ...(stopped ? { stopped: `${stopped}: ended early` } : until && !u ? { ignored: `until must be one of ${K.WAIT_UNTIL.join(', ')}` } : {}), ...(!stopped && dry !== null && dry < +(G.time - t0) - 1 ? { handCrafting: `the queue was empty after ${dry} s of this wait (until: "crafted" stops there)` } : {}), ...(G.queue.length ? { craftingLeft: Math.ceil(K.craftSeconds()) } : {}), milestonesReached: GOALS.slice(g0, G.goal).map(x => x.name), nextMilestone: g ? { name: g.name, progress: g.check(G) } : null, ...(told.length ? { news: told } : {}), ...(brief.length ? { briefing: brief } : {}) }, gameSeconds: +(G.time - t0).toFixed(2) };
    }, [s, until]);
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

  // A picture of the game that costs no game time: frames run so the screen
  // redraws, but the simulation tick is held and the seeded random stream is put
  // back, so a run with screenshots replays the same as one without.
  async screenshot(file, opts = {}) {
    await this.page.evaluate(() => {
      const b = window.__bench; b.heldTick = window.tick; b.rand = b.randomState(); b.time = G.time;
      window.tick = () => {}; b.resume();
    });
    await this.page.waitForTimeout(300);
    await this.page.evaluate(() => { const b = window.__bench; b.pause(); window.tick = b.heldTick; b.seedRandom(b.rand); G.time = b.time; });
    return this.page.screenshot({ ...(file ? { path: file } : {}), ...opts });
  }

  async close() { await this.browser.close(); }
}

// One number for the leaderboard. Milestones dominate (the game's own ladder),
// then research, then the Kardashev index; ties break on game time and actions.
export function score(m) {
  return Math.round(m.milestones * 1000 + m.research * 100 + Math.max(0, (m.kardashev ?? -1) + 1) * 1000 + Math.log10(1 + m.launches) * 500);
}
