// Films one short clip per game system for the website's systems guide (guide/clips/).
// Each scene starts from the system's gym run (bench/gym/results/<round>/), replayed call by call,
// or from the gym start, then frames the system at work: camera locked on it, zoomed in, the
// key moment played tick by tick, a window opened where the system lives in a window, and a
// caption along the bottom.
//   node bench/gym/film-guide.mjs [system id...]       (frames to /tmp/guide-frames/<id>/, then encode)
/* global __S, __mine, __ruin, __T */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../game.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOGS = path.join(HERE, 'results', '2026-12-12_haiku');
const OUT = process.env.OUT || '/tmp/guide-frames';
const W = 800, H = 500;

// in the page: helpers the scenes use
const HELP = () => {
  const S = window.__S = {};
  S.ents = (types, P = G.planet) => [...P.ents.values()].filter(e => [].concat(types).includes(e.type));
  S.one = types => { const l = S.ents(types); let best = null, bd = 1e9; for (const e of l) { const d = Math.hypot(e.x - G.player.x, e.y - G.player.y); if (d < bd) { bd = d; best = e; } } return best; };
  S.center = types => { const l = S.ents(types); if (!l.length) return [G.player.x, G.player.y]; const a = l.reduce((s, e) => [s[0] + e.x + e.w / 2, s[1] + e.y + e.h / 2], [0, 0]); return [a[0] / l.length, a[1] / l.length]; };
  S.fill = (types, item, n) => { for (const e of S.ents(types)) handInsert0(e, item, n); };
  S.fuel = (types, n = 10) => S.fill(types, 'coal', n);
  // lock the camera: the main loop sets cam from the player each frame
  const cam = KARDASHEV.cam; let cx = cam.x, cy = cam.y, cz = cam.zoom;
  Object.defineProperty(cam, 'x', { get: () => cx, set: () => {}, configurable: true });
  Object.defineProperty(cam, 'y', { get: () => cy, set: () => {}, configurable: true });
  Object.defineProperty(cam, 'zoom', { get: () => cz, set: () => {}, configurable: true });
  S.look = (x, y, z) => { cx = x; cy = y; if (z) cz = z; };
  // the picture: daylight, no guide marker, the HUD hidden unless the scene wants it
  window.sunlight = () => 1; window.drawGuide = () => {};
  const st = document.createElement('style'); st.id = 'filmcss';
  st.textContent = `#filmcap{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9999;max-width:86%;text-align:center;font:600 27px/1.25 Barlow,system-ui,sans-serif;color:#fff;background:rgba(7,11,22,.78);padding:8px 16px;border-radius:10px;border:1px solid rgba(255,201,133,.35);text-shadow:0 1px 2px #000}
  body.nohud>*:not(canvas):not(#filmcap){display:none!important}
  body.winonly>*:not(canvas):not(#filmcap):not(#win){display:none!important}
  body.film #guide,body.film .guide,body.film #toast{display:none!important}`;
  document.head.appendChild(st);
  const cap = document.createElement('div'); cap.id = 'filmcap'; document.body.appendChild(cap);
  S.caption = t => { cap.textContent = t || ''; cap.style.display = t ? '' : 'none'; };
  document.body.classList.add('film');
};

// a scene: log (replay the gym run of that scenario id) or start (the gym start only), prep (after it,
// in node with g), look: () => [x, y] in the page, zoom, frames, ticks per frame, hud, at: {frame: page fn},
// caps: [[from frame, text]...], every: page fn run before each frame
const SC = {
  hand: { start: 'hand', zoom: 2.6, frames: 56, ticks: 3,
    prep: async g => g.page.evaluate(() => { const P = G.planet, [px, py] = [Math.floor(G.player.x), Math.floor(G.player.y)]; let best = null, bd = 99;
      for (let y = py - 12; y <= py + 12; y++) for (let x = px - 12; x <= px + 12; x++) if (P.ore[P.idx(x, y)] === ORE_ID.stone && Math.hypot(x - px, y - py) < bd) { bd = Math.hypot(x - px, y - py); best = [x, y]; }
      G.player.x = best[0] - 0.5; G.player.y = best[1] + 1.5; window.__mine = best; }),
    look: () => [G.player.x, G.player.y - 0.5], every: () => { if (!G.player.mining) G.player.mining = { x: __mine[0], y: __mine[1], p: 0, noEnt: true }; },
    at: { 34: () => KARDASHEV.openWin('inv') }, hud: true,
    caps: [[0, 'Hold on rock, ore or a tree to mine it by hand'], [34, 'Press E to craft: a furnace first, then a drill']] },
  smelting: { log: 'smelting', zoom: 2.8, frames: 50, ticks: 4,
    prep: async g => g.page.evaluate(() => { __S.fill('stone-furnace', 'iron-ore', 30); __S.fuel('stone-furnace'); }),
    look: () => __S.center('stone-furnace'), at: { 26: () => KARDASHEV.openEntity(__S.one('stone-furnace')) }, hud: 'win',
    caps: [[0, 'A furnace burns coal and turns ore into plates'], [26, 'Open it to add ore and fuel, and take the plates']] },
  drills: { log: 'drills', zoom: 2.8, frames: 56, ticks: 4,
    prep: async g => g.page.evaluate(() => __S.fuel(['burner-drill', 'stone-furnace'])),
    look: () => __S.center(['burner-drill', 'stone-furnace']),
    caps: [[0, 'A burner drill digs ore and drops it into what it faces'], [28, 'Point it at a furnace and plates appear with no hands']] },
  steam: { log: 'steam', zoom: 2.1, frames: 56, ticks: 4,
    prep: async g => g.page.evaluate(() => { __S.fuel('boiler', 30); __S.fill('assembler', 'iron-plate', 40); }),
    look: () => __S.center(['offshore-pump', 'boiler', 'steam-engine', 'assembler']), at: { 30: () => KARDASHEV.openEntity(__S.one('steam-engine')) }, hud: 'win',
    caps: [[0, 'Pump, boiler, steam engine: water and coal become power'], [30, 'Poles carry it to your machines']] },
  workshop: { start: 'workshop', zoom: 3, frames: 50, ticks: 4,
    prep: async g => {
      const at = await g.page.evaluate(() => { const [px, py] = [Math.floor(G.player.x), Math.floor(G.player.y)]; for (let r = 2; r < 12; r++) for (let y = py - r; y <= py + r; y++) for (let x = px + 2; x <= px + r + 2; x++) if (G.planet.canPlace('workshop', x, y, 0)) return [x, y]; });
      await g.call('kardashev_place', { item: 'workshop', x: at[0], y: at[1] });
      await g.call('kardashev_set_recipe', { x: at[0], y: at[1], recipe: 'iron-gear' });
      await g.call('kardashev_insert', { x: at[0], y: at[1], item: 'coal', count: 10 });
      await g.call('kardashev_insert', { x: at[0], y: at[1], item: 'iron-plate', count: 40 });
      await g.wait(4);
    },
    look: () => __S.center('workshop'), at: { 24: () => KARDASHEV.openEntity(__S.one('workshop')) }, hud: 'win',
    caps: [[0, 'A workshop burns coal to make gears, cable, circuits and pipes'], [24, 'No power and no research needed: pick a part and feed it plates']] },
  assembly: { log: 'assembly', zoom: 2.4, frames: 50, ticks: 4,
    prep: async g => g.page.evaluate(() => { __S.fill('assembler', 'iron-plate', 30); __S.fill('assembler', 'copper-plate', 30); }),
    look: () => __S.center('assembler'), at: { 22: () => KARDASHEV.openEntity(__S.one('assembler')) }, hud: 'win',
    caps: [[0, 'Assembling machines craft for you, on power'], [22, 'Open one and pick what it makes']] },
  inserters: { log: 'inserters', zoom: 3, frames: 60, ticks: 3,
    prep: async g => g.page.evaluate(() => { for (const c of __S.ents('chest')) if ((c.inv['iron-plate'] || 0) > 0 || !(c.inv['iron-gear'])) handInsert0(c, 'iron-plate', 60); }),
    look: () => __S.center(['chest', 'inserter', 'assembler']),
    caps: [[0, 'An inserter takes from behind it and drops in front'], [30, 'Chest, inserter, machine, inserter, chest: it runs by itself']] },
  belts: { log: 'belts', zoom: 2.3, frames: 60, ticks: 2,
    prep: async g => g.page.evaluate(() => { for (const c of __S.ents('chest')) if ((c.inv['iron-plate'] || 0) > 0) handInsert0(c, 'iron-plate', 100); }),
    look: () => __S.center('belt'),
    caps: [[0, 'Belts carry items across your base'], [30, 'Inserters load them on at one end and off at the other']] },
  research: { log: 'research', zoom: 2.8, frames: 46, ticks: 4,
    prep: async g => { await g.page.evaluate(() => __S.fill('lab', 'red-science', 20)); await g.call('kardashev_research', { tech: 'logistics' }).catch(() => {}); },
    look: () => __S.center('lab'), at: { 20: () => KARDASHEV.openWin('tech') }, hud: 'win',
    caps: [[0, 'Labs on power turn research packs into new technology'], [20, 'Press T to choose what to research next']] },
  layout: { log: 'plan-row', zoom: 1.8, frames: 60, ticks: 3,
    prep: async g => g.page.evaluate(() => { for (const c of __S.ents('chest')) handInsert0(c, 'iron-plate', 100); }),
    look: () => __S.center(['assembler', 'belt']),
    caps: [[0, 'Plan a line: machines in a row, a belt in and a belt out'], [30, 'Ctrl+C copies a part of your base, Ctrl+V stamps it down again']] },
  production: { log: 'production', zoom: 2.2, frames: 40, ticks: 4,
    prep: async g => { await g.wait(150); },
    look: () => __S.center(['burner-drill', 'stone-furnace']), at: { 8: () => KARDASHEV.openWin('stats') }, hud: 'win',
    caps: [[0, 'Press O for production numbers'], [8, 'Made and used per minute: find the part that falls behind']] },
  caves: { log: 'caves', zoom: 2, frames: 40, ticks: 4,
    look: () => __S.center(['timber-prop', 'mine-stairs']),
    caps: [[0, 'Mine stairs lead down; dig halls in the rock'], [20, 'Timber props hold the roof up over wide halls']] },
  lift: { log: 'lift', zoom: 2.8, frames: 46, ticks: 4,
    look: () => __S.center('mine-lift'), at: { 20: () => KARDASHEV.openEntity(__S.one('mine-lift')) }, hud: 'win',
    caps: [[0, 'A mine lift joins a cave to the surface above'], [20, 'Items put in one end come out the other; power goes down']] },
  drainage: { log: 'drainage', zoom: 2.6, frames: 46, ticks: 4,
    prep: async g => g.page.evaluate(() => __S.fuel('newcomen-pump', 20)),
    look: () => __S.center('newcomen-pump'), at: { 22: () => KARDASHEV.openEntity(__S.one('newcomen-pump')) }, hud: 'win',
    caps: [[0, 'Water seeps into dug caves'], [22, 'A coal-fired Newcomen pump keeps the hall dry']] },
  fluids: { log: 'fluids', zoom: 2.4, frames: 46, ticks: 4,
    look: () => __S.center(['offshore-pump', 'pipe', 'storage-tank']), at: { 18: () => KARDASHEV.openEntity(__S.one('storage-tank')) }, hud: 'win',
    caps: [[0, 'An offshore pump fills pipes and tanks with water'], [18, 'One fluid per network; Flush empties it']] },
  oil: { log: 'oil', zoom: 1.9, frames: 50, ticks: 4,
    prep: async g => { await g.page.evaluate(() => __S.fill('reactor-vat', 'coal', 20)); await g.wait(4); },
    look: () => __S.center(['oil-well', 'distiller', 'reactor-vat']), 
    caps: [[0, 'Oil well, distiller, reactor vat: crude oil becomes plastic'], [25, 'Give each output of the distiller its own pipe, or it stops']] },
  trains: { log: 'trains', zoom: 1.7, frames: 70, ticks: 3,
    look: () => { const t = (G.trains || [])[0]; const c = t && t.cars && t.cars[0]; if (c && c.x != null) return [c.x, c.y]; if (t && t.trail && t.trail[0]) { const p = t.trail[0]; return Array.isArray(p) ? [p[0] + 0.5, p[1] + 0.5] : [p.x + 0.5, p.y + 0.5]; } return __S.center('train-stop'); },
    caps: [[0, 'Lay rails, a station at each end, and a train with fuel'], [35, 'It runs from station to station by itself']] },
  signals: { log: 'signals', zoom: 3, frames: 40, ticks: 4,
    look: () => __S.center(['chest', 'inserter']), at: { 14: () => KARDASHEV.openEntity(__S.one('inserter')) }, hud: 'win',
    caps: [[0, 'Signal wires read chests and belts'], [14, 'This inserter runs only while the chest holds fewer than 10 plates']] },
  solar: { log: 'solar', zoom: 2.4, frames: 46, ticks: 4,
    look: () => __S.center(['solar-panel', 'battery-bank', 'lab']), at: { 22: () => KARDASHEV.openEntity(__S.one('battery-bank')) }, hud: 'win',
    caps: [[0, 'Solar panels give clean power by day'], [22, 'Battery banks keep the spare for the night']] },
  climate: { log: 'climate', zoom: 2, frames: 46, ticks: 4, hud: true,
    look: () => __S.center(['scrubber', 'tree-nursery']), at: { 22: () => { const b = document.querySelector('[data-act="climate"]'); if (b) b.click(); } },
    caps: [[0, 'Smoke and shortcuts raise climate damage, and storms follow'], [22, 'Scrubbers and forests heal the sky']] },
  fission: { log: 'fission', zoom: 1.6, frames: 46, ticks: 4,
    prep: async g => { await g.page.evaluate(() => __S.fill('fission-reactor', 'fuel-rod', 2)); await g.wait(5); },
    look: () => { const [x, y] = __S.center('fission-reactor'); return [x + 3, y - 1]; },
    caps: [[0, 'A fission reactor gives 40 MW from fuel rods'], [20, 'Keep cooling water flowing, or it melts down']] },
  minds: { log: 'minds', zoom: 2.4, frames: 46, ticks: 4,
    look: () => __S.center(['fusion-reactor', 'compute-farm']), at: { 20: () => KARDASHEV.openEntity(__S.one('compute-farm')) }, hud: 'win',
    caps: [[0, 'Fusion power runs compute farms'], [20, 'They grow a machine mind: faster research, and a choice to make']] },
  drones: { log: 'drones', zoom: 2.4, frames: 64, ticks: 2,
    prep: async g => g.page.evaluate(() => { for (const c of __S.ents('requester-chest')) c.inv['iron-plate'] = 0; __S.fill('provider-chest', 'iron-plate', 50); }),
    look: () => __S.center(['drone-dock', 'provider-chest', 'requester-chest']),
    caps: [[0, 'Drones fly items from provider chests to requester chests'], [32, 'Set what a requester asks for; the dock sends drones']] },
  boosters: { log: 'boosters', zoom: 2.8, frames: 46, ticks: 4,
    prep: async g => g.page.evaluate(() => __S.fill('assembler', 'iron-plate', 40)),
    look: () => __S.center(['booster-tower', 'assembler']), at: { 22: () => KARDASHEV.openEntity(__S.one('booster-tower')) }, hud: 'win',
    caps: [[0, 'A booster tower lends upgrade chips to machines around it'], [22, 'Speed, efficiency or yield: pick what to put in']] },
  people: { log: 'people', zoom: 2.4, frames: 46, ticks: 4,
    look: () => __S.center(['cottage', 'market-hall']), at: { 22: () => KARDASHEV.openWin('people') }, hud: 'win',
    caps: [[0, 'People move into homes while they are fed and happy'], [22, 'Press P to see how they live and work']] },
  rivals: { log: 'rivals', zoom: 1.6, frames: 40, ticks: 4,
    look: () => __S.center(['rival-hall']), at: { 14: () => KARDASHEV.openWin('rivals') }, hud: 'win',
    caps: [[0, 'Every planet has its own people'], [14, 'Press V to trade, make pacts, or join them']] },
  war: { log: 'war', zoom: 1.7, frames: 70, ticks: 3,
    look: () => { const u = (G.units || []).filter(u => u.side === 'you' && !u.dead); if (!u.length) return __S.center('barracks'); return [u.reduce((a, v) => a + v.x, 0) / u.length, u.reduce((a, v) => a + v.y, 0) / u.length]; },
    caps: [[0, 'Barracks train squads from rifle rounds and iron'], [35, 'Declare war, and they march on the rival\'s buildings']] },
  rockets: { log: 'rockets', zoom: 1.5, frames: 76, ticks: 3,
    prep: async g => g.page.evaluate(() => { const s = __S.one('rocket-silo'); s.parts = partsNeeded(); s.payload = 'survey-satellite'; }),
    look: () => __S.center('rocket-silo'), at: { 10: () => launchOrbit(__S.one('rocket-silo')) },
    caps: [[0, 'A rocket silo builds a rocket from parts'], [10, 'Load a satellite and launch it to orbit']] },
  colonies: { log: 'colonies', zoom: 2, frames: 40, ticks: 4,
    prep: async g => { const id = await g.page.evaluate(() => (G.worlds.find(w => w.id !== 'home' && w.layers[0] && [...w.layers[0].ents.values()].some(e => e.type === 'colony-hub')) || {}).id); if (id) await g.call('kardashev_travel', { planet: id }); await g.wait(60); },
    look: () => __S.center(['colony-hub', 'cottage']),
    caps: [[0, 'A colony pod lands as a hub on another planet'], [20, 'Each world has its own rules: lava, ice, or no ground at all']] },
  platforms: { log: 'platforms', zoom: 1.7, frames: 40, ticks: 4,
    look: () => __S.center(['platform-helm']),
    caps: [[0, 'A platform keel unfolds into a base in orbit'], [20, 'Grow its deck plate by plate, then fly it between planets']] },
  dyson: { log: 'dyson', view: 'system', frames: 50, ticks: 6,
    caps: [[0, 'Dyson collectors launched to orbit circle the sun'], [25, '5,000 of them close the sphere and open the galaxy']] },
  galaxy: { log: 'galaxy', view: 'galaxy', frames: 40, ticks: 6,
    caps: [[0, 'Seed ships carry a starter factory to other stars'], [20, 'Press G for the galaxy: 30,000 stars to settle']] },
  mega: { log: 'mega', view: 'system', frames: 50, ticks: 6,
    caps: [[0, 'Megaprojects are built one rocket at a time'], [25, 'Ringworlds, thinking shells, and an engine at a black hole']] },
  ruins: { log: 'ruins', zoom: 2.6, frames: 56, ticks: 3, hud: 'win',
    prep: async g => g.page.evaluate(() => { const st = ruinState(); let best = null, bd = 1e9; for (const s of st.sites) { if (s.w !== G.player.w || siteDone(s)) continue; const [x, y] = siteCenter(s), d = Math.hypot(x - G.player.x, y - G.player.y); if (d < bd) { bd = d; best = s; } }
      if (!best) best = st.sites.find(s => s.w === G.player.w); const [x, y] = siteCenter(best); G.player.x = x - 2; G.player.y = y + 0.5; window.__ruin = [Math.floor(x), Math.floor(y)]; }),
    look: () => [__ruin[0] - 0.5, __ruin[1] + 0.5], every: () => { if (!G.player.mining) G.player.mining = { x: __ruin[0], y: __ruin[1], p: 0 }; },
    at: { 34: () => KARDASHEV.openWin('ruins') },
    caps: [[0, 'Thren ruins: dig them by hand for relics'], [34, 'Press J for your finds; labs study relics into strange machines']] },
  help: { start: 'warnings', zoom: 2.2, frames: 40, ticks: 4, hud: true,
    prep: async g => { await g.wait(75); await g.page.evaluate(() => KARDASHEV.warnTick && KARDASHEV.warnTick()); },
    look: () => __S.center(['stone-furnace', 'burner-drill', 'boiler', 'steam-engine', 'assembler', 'lab', 'inserter']),
    caps: [[0, 'The game tells you which machine stopped, and why'], [20, 'Each warning names what is missing; fix it and it clears']] },
};
export const SCENES = SC;

const logFor = id => { const f = fs.readdirSync(LOGS).filter(f => f.includes(`_gym-${id}_`)).sort().pop(); return f && path.join(LOGS, f); };

async function film(id) {
  const sc = SC[id], g = await Game.open();
  await g.page.setViewportSize({ width: W, height: H });
  await g.start(20261205);
  const scen = sc.log || sc.start;
  await g.page.evaluate(id => GYM.apply(id), scen);
  if (sc.log) {
    const acts = fs.readFileSync(logFor(sc.log), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(l => l.type === 'action');
    for (let i = 0; i < acts.length; i++) { await g.call(acts[i].tool, acts[i].input || {}); if (!acts[i + 1] || acts[i + 1].call !== acts[i].call) await g.page.evaluate(() => window.KARDASHEV.warnTick && window.KARDASHEV.warnTick()); }
    await g.wait(5);
  }
  await g.page.evaluate(HELP);
  if (sc.prep) await sc.prep(g);
  const hud = sc.hud; // true: the whole HUD; 'win': only the window; else nothing
  await g.page.evaluate(({ hud, view, zoom, look }) => {
    if (hud !== true) document.body.classList.add('nohud');
    if (view === 'system') KARDASHEV.space.open(); if (view === 'galaxy') KARDASHEV.space.galaxy();
    const [x, y] = look ? eval('(' + look + ')')() : [G.player.x, G.player.y]; __S.look(x, y, zoom);
  }, { hud, view: sc.view, zoom: sc.zoom, look: sc.look && sc.look.toString() });
  // let the screen settle with the simulation held, so pickup labels fade
  await g.page.evaluate(() => { const b = window.__bench; b.heldTick = window.tick; window.tick = () => {}; b.resume(); });
  await g.page.waitForTimeout(1500);
  await g.page.evaluate(() => window.__bench.pause());
  const dir = path.join(OUT, id); fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
  const caps = sc.caps || [], at = sc.at || {};
  await g.page.evaluate(t => { window.__T = t; }, sc.ticks || 4);
  for (let f = 0; f < sc.frames; f++) {
    const cap = [...caps].reverse().find(c => c[0] <= f);
    await g.page.evaluate(({ f, cap, atf, every, look, hud }) => {
      if (atf) { eval('(' + atf + ')')(); if (hud === 'win') { document.body.classList.remove('nohud'); document.body.classList.add('winonly'); } }
      if (every) eval('(' + every + ')')();
      const b = window.__bench; for (let i = 0; i < __T; i++) b.heldTick();
      if (look) { const [x, y] = eval('(' + look + ')')(); __S.look(x, y); }
      __S.caption(cap); b.resume();
    }, { f, cap: cap && cap[1], atf: at[f] && at[f].toString(), every: sc.every && sc.every.toString(), look: sc.look && sc.look.toString(), hud }).catch(e => { throw new Error(id + ' frame ' + f + ': ' + e.message); });
    await g.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await g.page.evaluate(() => window.__bench.pause());
    await g.page.screenshot({ path: path.join(dir, String(f).padStart(3, '0') + '.png') });
  }
  await g.close();
}

const want = process.argv.slice(2);
for (const id of (want.length ? want : Object.keys(SC))) {
  const t0 = Date.now();
  try { await film(id); console.log(id.padEnd(11), 'ok', ((Date.now() - t0) / 1000).toFixed(0) + 's'); }
  catch (e) { console.log(id.padEnd(11), 'FAILED', String(e.message).slice(0, 300)); }
}
