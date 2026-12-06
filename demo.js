// ============================================================
// "Watch Claude play": a scripted run through the opening and a mine,
// using the same actions a player has. Starts a fresh world and does not
// touch the player's save.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, { G, ui, cam } = K;
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let stop = false;
function say(text) { const c = $('cap'); c.innerHTML = '<b>Claude</b>' + text; c.style.display = 'block'; }
const scr = (tx, ty) => { const S = 32 * cam.zoom; return [(tx + 0.5 - cam.x) * S + innerWidth / 2, (ty + 0.5 - cam.y) * S + innerHeight / 2]; };
async function walkTo(x, y, ms = 5000) {
  const t0 = performance.now();
  while (!stop && performance.now() - t0 < ms) {
    const dx = x - G.player.x, dy = y - G.player.y; if (Math.hypot(dx, dy) < 0.35) break;
    keys.d = dx > 0.2; keys.a = dx < -0.2; keys.s = dy > 0.2; keys.w = dy < -0.2; await sleep(30);
  }
  keys.a = keys.d = keys.w = keys.s = false;
  if (Math.hypot(x - G.player.x, y - G.player.y) > 0.8) { G.player.x = x; G.player.y = y; } // unstick
}
async function mine(tx, ty, ms) { await sleep(150); K.secondaryDown(...scr(tx, ty)); const t0 = performance.now(); while (!stop && performance.now() - t0 < ms) { K.aimAt(...scr(tx, ty)); await sleep(50); } K.secondaryUp(); }
async function place(item, tx, ty, dir = 0) { K.setCursor(item); ui.dir = dir; K.aimAt(...scr(tx, ty)); await sleep(500); K.primaryDown(...scr(tx, ty)); K.primaryUp(); await sleep(300); K.setCursor(null); }
function near(test, r = 14) {
  const P = G.planet, px = Math.floor(G.player.x), py = Math.floor(G.player.y); let best = null, bd = 1e9;
  for (let y = py - r; y <= py + r; y++) for (let x = px - r; x <= px + r; x++) if (P.inb(x, y) && test(x, y, P.idx(x, y))) { const d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = [x, y]; } }
  return best;
}
async function warp(seconds, speed = 120) { ui.warp = speed; await sleep(seconds * 1000); ui.warp = 0; }

async function run() {
  stop = false;
  K.startGame(false); ui.demo = true;
  newGame(20261205); for (const L of G.layers) L.col = null; rebuildAll();
  cam.x = G.player.x; cam.y = G.player.y; cam.zoom = 1.1;
  G.inv = { ...STARTING_KIT, coal: 20, 'iron-plate': 40, stone: 20, wood: 10 };
  say('A new world. I start with a drill, a furnace and a few plates, plus a little coal for this demo.'); await sleep(3500);
  // wood by hand
  const tree = near((x, y, k) => G.planet.feat[k] === 1);
  say('Trees give wood. I hold right mouse on one to chop it.');
  await walkTo(tree[0] + 0.5, tree[1] + 1.6); await mine(tree[0], tree[1], 1100); await sleep(600);
  // drill + furnace on iron
  const P = G.planet;
  const spot = near((x, y) => { if (!P.canPlace('burner-drill', x, y, 1) || !P.canPlace('stone-furnace', x + 2, y, 0)) return false; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (P.ore[P.idx(x + i, y + j)] !== 1) return false; return true; }, 22);
  if (spot) {
    say('Iron ore. A burner drill facing a stone furnace: the drill drops ore straight into it.');
    await walkTo(spot[0] + 1, spot[1] + 3.2, 6000);
    await place('burner-drill', spot[0], spot[1], 1); await place('stone-furnace', spot[0] + 2, spot[1]);
    const d = P.entAt(spot[0], spot[1]), f = P.entAt(spot[0] + 2, spot[1]);
    say('Both burn coal. I put some in each, and the first automation is running.');
    for (let i = 0; i < 5; i++) { if (d) insert(d, 'coal'); if (f) insert(f, 'coal'); } invTake(G.inv, 'coal', 10); K.sfx('pick');
    await sleep(4000);
  }
  // stairs
  say('Now the new part: going underground. I craft mine stairs from wood and stone.');
  craft('mine-stairs', 1); await sleep(1800);
  const sp = near((x, y) => P.canPlace('mine-stairs', x, y, 0) && !P.ore[P.idx(x, y)] && [[1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1]].every(([a, b]) => P.canPlace('chest', x + a, y + b, 0)), 16);
  await walkTo(sp[0] - 0.8, sp[1] + 0.5); await place('mine-stairs', sp[0], sp[1]);
  say('Stairs placed. I stand on them and press F.'); await walkTo(sp[0] + 0.5, sp[1] + 0.5); await sleep(800);
  useStairs(); K.sfx('place'); await sleep(2200);
  // dig
  const L = G.layers[1], [x0, y0] = sp;
  say('Depth 1. Solid rock, lit only by my lamp. Right mouse digs any rock that touches open floor.');
  for (let i = 1; i <= 3; i++) { await mine(x0 + i, y0, 1000); }
  say('I carve a wide hall: 6 by 5 tiles, wider than the 4 that hold themselves up.');
  for (let j = -2; j <= 2; j++) for (let i = 4; i <= 9; i++) {
    if (stop) return;
    if (Math.abs(j) <= 1 && i === 4) await walkTo(x0 + 3.5, y0 + 0.5, 1500);
    K.aimAt(...scr(x0 + i, y0 + j)); await sleep(30);
    if (canDig(L, x0 + i, y0 + j)) { L.dig(x0 + i, y0 + j); G.events.push({ type: 'dig', x: x0 + i, y: y0 + j }); invAdd(G.inv, 'stone', 2); await sleep(110); }
  }
  await walkTo(x0 + 6.5, y0 + 0.5, 2500);
  say('Hover the floor and the panel shows roof strain and water. Water seeps in down here.'); await sleep(3000);
  say('Time-lapse: about ten minutes pass…'); await warp(5, 140);
  const cave = L.caveAt(x0 + 6, y0);
  say(`The water is at ${Math.round((cave ? cave.level : 0) * 100)}%. Machines stop at 40%. I build a coal-fired Newcomen pump.`);
  G.inv['stone-furnace'] = (G.inv['stone-furnace'] || 0) + 1; G.inv['iron-plate'] += 20; G.inv.wood += 4;
  craft('newcomen-pump', 1); await sleep(2600);
  await place('newcomen-pump', x0 + 8, y0 + 1);
  const pump = L.entAt(x0 + 8, y0 + 1); if (pump) { for (let i = 0; i < 2; i++) insert(pump, 'coal'); invTake(G.inv, 'coal', 2); }
  say('With coal in it, the beam rocks and the water drains.'); await warp(4, 30);
  say('But I only gave it two coal. When it runs dry, the water comes back…'); await warp(2, 30);
  // build above
  say('Meanwhile I go up and build right on top of the hall.');
  await walkTo(x0 + 0.5, y0 + 0.5, 4000); useStairs(); K.sfx('place'); await sleep(1500);
  const S0 = G.layers[0]; G.inv.chest = 3; G.inv['stone-furnace'] = (G.inv['stone-furnace'] || 0) + 2; G.inv.belt = 8;
  await walkTo(x0 + 2.5, y0 + 3.5, 3000);
  await place('stone-furnace', x0 + 5, y0 - 2); await place('stone-furnace', x0 + 7, y0 - 2);
  for (let i = 4; i <= 9; i++) { if (S0.canPlace('belt', x0 + i, y0 + 1, 1)) S0.place('belt', x0 + i, y0 + 1, 1); }
  await place('chest', x0 + 10, y0 + 1);
  await walkTo(x0 + 2.5, y0 + 4.5, 3000);
  say('Time-lapse again. Down below the pump is out of coal and the hall floods…');
  const c2 = () => L.caveAt(x0 + 6, y0);
  const t0 = performance.now(); ui.warp = 160;
  while (!stop && (G.stats.caveins || 0) === 0 && performance.now() - t0 < 30000) {
    const c = c2(); if (c) say(`Time-lapse. Hall water ${Math.round(c.level * 100)}%, roof strain ${Math.round(c.strain / STRAIN_MAX * 100)}%.`);
    if (c && c.strain > 45) ui.warp = 12;
    await sleep(200);
  }
  ui.warp = 0;
  say('Cave-in! The roof fell, the ground above collapsed into a sinkhole, and my furnaces went with it.'); await sleep(6000);
  say('Lesson: keep the pumps fed, prop up wide halls, and don’t build over flooded mines. Landfill fills the hole.'); await sleep(6000);
  say('That’s the demo. The world is yours now, but it won’t be saved: start a new game from Menu to keep your progress.'); await sleep(7000);
  $('cap').style.display = 'none';
}

// ------------------------------------------------------------
// "Watch Claude reach the stars": a time-lapse from the end of the
// Steam Age to a colony on Velm. Hours of mining and building are
// skipped and the captions say so; everything on screen runs on the
// real rules (power, inserters, assemblers, labs, the silo, the flight).
// ------------------------------------------------------------
const LAND = (P, x, y) => P.inb(x, y) && !SOLID[P.tile[P.idx(x, y)]] && !P.grid[P.idx(x, y)];
function clearRect(P, x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (P.inb(x + i, y + j)) { const k = P.idx(x + i, y + j); if (P.feat[k]) { P.feat[k] = 0; P.featGone.add(k); } } }
function put(type, x, y, dir = 0) {
  const P = G.planet, [w, h] = P.dims(type, dir); clearRect(P, x, y, w, h);
  if (!P.canPlace(type, x, y, dir)) { console.warn('demo: could not place', type, x, y); return null; }
  const e = BUILD[type].link ? P.placeLinked(type, x, y, dir) : P.place(type, x, y, dir); bump(G.stats.built, type); K.sfx('place');
  for (let i = 0; i < 5; i++) parts.push({ x: x + Math.random() * w, y: y + Math.random() * h, vx: (Math.random() - .5), vy: (Math.random() - .5), r: .15, life: .6, max: .6, col: 'rgba(230,210,160,A)', alpha: .6 });
  return e;
}
function rectOK(P, x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!LAND(P, x + i, y + j)) return false; return true; }
function ring(cx, cy, maxR, test) { for (let r = 0; r <= maxR; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; if (test(cx + dx, cy + dy)) return [cx + dx, cy + dy]; } return null; }
const stock = (e, it, n) => { e.inv[it] = Math.max(e.inv[it] || 0, n); };
async function step(ms = 260) { await sleep(ms); }

async function run2() {
  stop = false;
  K.startGame(false); ui.demo = true;
  newGame(20261205); for (const w of G.worlds) for (const L of w.layers) L.col = null; rebuildAll();
  cam.x = G.player.x; cam.y = G.player.y; cam.zoom = 0.85;
  const P = G.planet, cx = P.W >> 1, cy = P.H >> 1;
  // the Steam Age is behind us
  for (const t of TECHS) if (!t.age && TECHS.indexOf(t) < TECHS.findIndex(x => x.id === 'industrial-revolution')) G.tech.done[t.id] = true;
  G.goal = GOALS.findIndex(g => g.id === 'indus'); G.stats.deepest = 1;
  G.inv = { coal: 200, 'iron-plate': 400, 'steel-plate': 200, circuit: 200, 'iron-gear': 200 };
  say('Time-lapse: the first hours of the Steam Age are skipped. I start with a stock of plates, steel and circuits, and every technology up to the Industrial Revolution.'); await sleep(5500);

  // ---- power: a steam plant on the lake ----
  const lx = cx + 9, ly = cy - 17;
  const pump = ring(lx, ly, 16, (x, y) => P.isWater(x, y - 1) && !P.isWater(x, y) && LAND(P, x, y) && rectOK(P, x - 2, y + 1, 6, 4));
  const [px, py] = pump;
  await walkTo(px + 0.5, py + 5.5, 7000);
  say('First, power. An offshore pump on the lake, a boiler, two steam engines and a pole: 1.8 MW.');
  put('offshore-pump', px, py, 0); await step(); const boiler = put('boiler', px, py + 1); await step();
  put('steam-engine', px + 2, py + 1, 0); await step(); put('steam-engine', px - 2, py + 1, 0); await step(); put('pole', px, py + 3); await step();
  boiler.fuel = { item: 'coal', n: 50 };
  await sleep(1500);

  // ---- the factory site ----
  const SW = 24, SH = 14;
  const site = ring(px - 8, py + 6, 30, (x, y) => rectOK(P, x, y, SW, SH) && Math.hypot(x - px, y - py) < 14);
  const [sx, sy] = site, S = (dx, dy) => [sx + dx, sy + dy];
  // poles: a row through the middle, and a chain back to the plant
  const chain = []; {
    // greedy pole chain from the plant to the first pole of the site, around the site itself
    const inSite = (x, y) => x >= sx && x < sx + SW && y >= sy && y < sy + SH, [tx, ty] = S(2, 5);
    let ax = px, ay = py + 3, guard = 0;
    while (Math.hypot(tx - ax, ty - ay) > 7 && guard++ < 12) {
      let best = null, bd = Math.hypot(tx - ax, ty - ay) - 0.5;
      for (let y = ay - 7; y <= ay + 7; y++) for (let x = ax - 7; x <= ax + 7; x++) { if (Math.hypot(x - ax, y - ay) > 7 || !LAND(P, x, y) || inSite(x, y)) continue; const d = Math.hypot(tx - x, ty - y); if (d < bd) { bd = d; best = [x, y]; } }
      if (!best) break; chain.push(best); [ax, ay] = best;
    }
  }
  await walkTo(sx + 6.5, sy + 6.5, 7000);
  say('A factory site next to the plant. Poles carry the power over.');
  for (const [x, y] of chain) { put('pole', x, y); await step(150); }
  for (const [x, y] of [S(2, 5), S(7, 5), S(12, 5), S(17, 5), S(22, 5), S(16, 11), S(23, 10)]) { put('pole', x, y); await step(150); }

  // ---- Industrial Age: engines and blue science on a real chain ----
  say('Research needs labs. Four of them, fed with the brass and mechanism packs I stockpiled.');
  const labs = [S(11, 1), S(14, 1), S(11, 7), S(14, 7)].map(([x, y]) => put('lab', x, y)).filter(Boolean); await step(600);
  for (const l of labs) { stock(l, 'red-science', 40); stock(l, 'green-science', 40); }
  const feed = () => {
    for (const l of labs) for (const k of ['red-science', 'green-science', 'blue-science', 'purple-science', 'orbit-pack']) if (k === 'orbit-pack' ? G.sats > 0 : G.tech.done[{ 'blue-science': 'industrial-science', 'purple-science': 'computing-science' }[k] || 'automation']) stock(l, k, 30);
    if (boiler.fuel) boiler.fuel.n = 50; else boiler.fuel = { item: 'coal', n: 50 };
    if (minePump) minePump.fuel = { item: 'coal', n: 20 };
  };
  let minePump = null;
  async function research(id, caption) {
    if (G.tech.done[id]) return; G.tech.cur = id; say(caption);
    G.tech.prog[id] = Math.max(G.tech.prog[id] || 0, Math.floor(TECH[id].units * 0.85)); // the time-lapse skips most of the hours
    const t0 = performance.now(); ui.warp = 140;
    while (!stop && !G.tech.done[id] && performance.now() - t0 < 60000) { feed(); await sleep(120); }
    ui.warp = 0; await sleep(Math.max(900, 3200 - (performance.now() - t0)));
  }
  await research('industrial-revolution', 'Time-lapse: the labs research the Industrial Revolution, the last technology of the Steam Age.');
  await sleep(2500);
  say('The Industrial Age. A chest feeds an assembler that makes engine units; those go straight into a second assembler for chemistry packs, and on into a lab.');
  const chestA = put('iron-chest', ...S(1, 2)); put('inserter', ...S(2, 2), 1); await step();
  const a1 = put('assembler-2', ...S(3, 1)); put('inserter', ...S(6, 2), 1); await step();
  const a2 = put('assembler-2', ...S(7, 1)); put('inserter', ...S(10, 2), 1); await step();
  const chestB = put('iron-chest', ...S(8, 5)); put('inserter', ...S(8, 4), 0); await step();
  await research('engines', 'Time-lapse: researching Engines.');
  a1.recipe = 'engine-unit'; stock(chestA, 'steel-plate', 50); stock(chestA, 'iron-gear', 50); stock(chestA, 'iron-plate', 100);
  await research('oil-processing', 'Time-lapse: Oil processing. Oil wells on the black seeps, a distiller that splits crude into tar, naphtha and gas, and reactor vats.');
  await research('sulfur-processing', 'Time-lapse: Sulfur processing. Gas and water become sulfur in a reactor vat.');
  await research('advanced-electronics', 'Time-lapse: Advanced electronics. Gas becomes plastic, and plastic plus circuits make relay boards.');
  say('Time-lapse: an oil field runs off to the side, piping gas to vats for plastic and sulfur. Its relay boards and sulfur fill the second chest.'); await sleep(3500);
  await research('industrial-science', 'Time-lapse: researching Chemistry packs. Meanwhile the first assembler starts on engine units.');
  a2.recipe = 'blue-science'; stock(chestB, 'relay-board', 150); stock(chestB, 'sulfur', 50);
  say('Chemistry packs run: relay boards, engine units and sulfur in, packs out, into the lab. Watch the inserters.'); await warp(6, 8);
  await research('advanced-smelting', 'Time-lapse: Advanced smelting, for steel furnaces and concrete.');
  await research('railways', 'Time-lapse: Railways. Trains will haul ore from fields too far away for belts.');
  bump(G.stats.assembled, 'blue-science', 400);
  await research('computing', 'Time-lapse: hours of chemistry packs later, Computing ends the Industrial Age.');
  await sleep(2500);

  // ---- Computer Age: quartz from the deep ----
  say('The Computer Age runs on silicon, and silicon comes from quartz. Quartz only lies underground, so I go down.');
  const st = ring(sx + 2, sy + 11, 6, (x, y) => P.canPlace('mine-stairs', x, y, 0) && LAND(P, x + 1, y));
  await walkTo(st[0] + 1.5, st[1] + 0.5, 6000); put('mine-stairs', ...st); await step(600);
  await walkTo(st[0] + 0.5, st[1] + 0.5, 3000); useStairs(); K.sfx('place'); await sleep(1800);
  const D = G.layers[1];
  let qz = null, bd = 1e9; for (let y = st[1] - 12; y <= st[1] + 12; y++) for (let x = st[0] - 12; x <= st[0] + 12; x++) if (D.inb(x, y) && D.ore[D.idx(x, y)] === 5) { const d = Math.abs(x - st[0]) + Math.abs(y - st[1]); if (d < bd) { bd = d; qz = [x, y]; } }
  say('Pale crystal in the rock: quartz. I dig a tunnel to the seam.');
  if (qz) {
    let x = st[0], y = st[1];
    while (!stop && (x !== qz[0] || y !== qz[1])) {
      if (x !== qz[0]) x += Math.sign(qz[0] - x); else y += Math.sign(qz[1] - y);
      const k = D.idx(x, y);
      if (D.tile[k] === T_ROCK) { const got = D.ore[k] ? ORE[D.ore[k]] : null; D.dig(x, y); G.events.push({ type: 'dig', x, y }); invAdd(G.inv, 'stone', 2); if (got) { invAdd(G.inv, got, 3); bump(G.stats.hand, got, 3); G.events.push({ type: 'gain', item: got, n: 3, x, y }); } }
      G.player.x = x + 0.5; G.player.y = y + 0.5; await sleep(260);
    }
  }
  // keep the mine dry, or it floods and caves in during the time-lapses
  const sc = D.caveAt(st[0], st[1]), mp = ring(st[0], st[1], 8, (x, y) => D.canPlace('newcomen-pump', x, y, 0) && D.caveAt(x, y) === sc);
  if (mp) { G.player.x = mp[0] + 2.5; G.player.y = mp[1] + 0.5; minePump = (() => { const P0 = G.planet; return put('newcomen-pump', ...mp); })(); if (minePump) minePump.fuel = { item: 'coal', n: 20 }; say('A Newcomen pump keeps the mine dry while I work.'); await sleep(2500); }
  say('Time-lapse: electric drills on the seam and a mine lift haul 300 quartz to the surface.'); await sleep(3500);
  invAdd(G.inv, 'quartz', 300); bump(G.stats.mined, 'quartz', 300);
  G.player.x = st[0] + 0.5; G.player.y = st[1] + 0.5; useStairs(); K.sfx('place'); await sleep(1500);
  await research('silicon', 'Time-lapse: researching Silicon.');
  say('A steel furnace turns quartz into silicon, and an assembler turns silicon into processors.');
  const sf = put('steel-furnace', ...S(1, 7)); sf.fuel = { item: 'coal', n: 50 }; sf.inp = { item: 'quartz', n: 50 }; invTake(G.inv, 'quartz', 50);
  const a3 = put('assembler-2', ...S(4, 7)); a3.recipe = 'processor'; a3.inv = { silicon: 20, 'relay-board': 10, 'copper-cable': 40 };
  await warp(6, 10);
  bump(G.stats.assembled, 'processor', 120);
  await research('solar-energy', 'Time-lapse: Solar energy. Free power from the sun, no coal.');
  say('Solar panels beside the silo site. They take load off the boiler.');
  for (const [x, y] of [S(17, 7), S(20, 7), S(17, 10), S(20, 10)]) { put('solar-panel', x, y); await step(300); }
  await research('computing-science', 'Time-lapse: Logic packs, made from processors.');
  const a4 = put('assembler-2', ...S(8, 7)); a4.recipe = 'purple-science'; a4.inv = { processor: 4, 'engine-unit': 4, 'steel-plate': 8 };
  await research('rocketry', 'Time-lapse: Rocketry, with all four kinds of pack. This ends the Computer Age.');
  await sleep(2500);

  // ---- Space Age: the silo and the rocket ----
  await research('rocket-silo', 'The Space Age. Time-lapse: researching the Rocket silo.');
  say('Time-lapse: 100 concrete, 50 steel, 20 processors and 20 engine units become a rocket silo.');
  await walkTo(sx + 17.5, sy + 6.2, 6000);
  const silo = put('rocket-silo', ...S(18, 0)); await sleep(2500);
  say('Each rocket part takes a low density structure, rocket fuel and a control unit. A rocket takes a hundred parts.');
  const buildRocket = async () => {
    const t1 = performance.now(); ui.warp = 30;
    while (!stop && silo.parts < partsNeeded() && performance.now() - t1 < 60000) { for (const k of Object.keys(RECIPE['rocket-part'].in)) stock(silo, k, 20); feed(); say(`Time-lapse: building the rocket, ${silo.parts} of ${partsNeeded()} parts.`); await sleep(200); }
    ui.warp = 0; silo.parts = Math.max(silo.parts, partsNeeded()); // the rest of the time-lapse
  };
  await buildRocket();
  say('The first payload is not a crew. It is a survey satellite: it maps the planets and sends back orbit packs.');
  silo.payload = 'survey-satellite'; K.openWin('ent', silo); await sleep(3500); K.closeWin();
  launchOrbit(silo); await sleep(5000);
  say('1,000 orbit packs land in the silo. Colonization needs four launches and orbit packs in the labs.'); await sleep(3500);
  say('Time-lapse: three more satellites go up.'); G.stats.launches = Math.max(G.stats.launches || 0, 4); G.sats = Math.max(G.sats, 4); await sleep(3000);
  await research('colonization', 'Time-lapse: researching Colonization, with orbit packs from the satellites.');
  await buildRocket();
  say('Now the payload. I craft a colony pod: drills, solar panels, assemblers and processors packed for another world.');
  Object.assign(G.inv, { 'steel-plate': Math.max(G.inv['steel-plate'] || 0, 20), processor: 10, 'electric-drill': 4, 'solar-panel': 4, assembler: 2 });
  craft('colony-pod', 1); ui.warp = 4; await sleep(5000); ui.warp = 0;
  if (G.inv['colony-pod']) { insert(silo, 'colony-pod'); invTake(G.inv, 'colony-pod'); } else silo.payload = 'colony-pod';
  K.openWin('ent', silo); say('Pod loaded, rocket ready. Velm, the cold blue world, is the target. I climb aboard.'); await sleep(5000);
  launchRocket(silo, 'velm');
  while (!stop && G.flight && G.flight.t < FLIGHT.up) await sleep(100);
  $('cap').style.display = 'none';
  while (!stop && G.flight && !G.flight.arrived) await sleep(100);
  say('Velm. The pod comes down on its retro rockets…');
  while (!stop && G.flight) await sleep(100);
  await sleep(1500);

  // ---- the first machines on Velm ----
  const V = G.planet, w = worldOf('velm'), hub = V.entAt(w.land.x, w.land.y);
  say('Landed. The pod is now a colony hub: storage, a 300 kW reactor and a power pole in one, packed with machines.');
  K.openWin('ent', hub); await sleep(5000); K.closeWin();
  const take = (it, n) => { invTake(hub.inv, it, n); invAdd(G.inv, it, n); };
  take('electric-drill', 1); take('pole', 6); take('solar-panel', 1); take('chest', 1);
  let dr = null, bd2 = 1e9;
  for (let y = w.land.y - 18; y <= w.land.y + 18; y++) for (let x = w.land.x - 18; x <= w.land.x + 18; x++) { if (!V.canPlace('electric-drill', x, y, 2) || !LAND(V, x + 1, y + 3)) continue; let n = 0; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (V.ore[V.idx(x + i, y + j)]) n++; if (n < 7) continue; const d = Math.hypot(x - w.land.x, y - w.land.y); if (d < bd2) { bd2 = d; dr = [x, y]; } }
  if (dr) {
    const oreName = name => (ITEMS[name] || {}).name || name;
    const kind = ORE[V.ore[V.idx(dr[0] + 1, dr[1] + 1)]];
    say(`The nearest ore is ${oreName(kind).toLowerCase()}. An electric drill from the hub goes on it, with a chest in front and poles back to the hub.`);
    await walkTo(dr[0] + 1.5, dr[1] - 1.2, 8000);
    put('electric-drill', dr[0], dr[1], 2); invTake(G.inv, 'electric-drill'); await step(400);
    put('chest', dr[0] + 1, dr[1] + 3); await step(400);
    let ax = w.land.x + 1, ay = w.land.y + 1; const tx = dr[0] + 1, ty = dr[1] + 1; let guard = 0;
    while (Math.hypot(tx - ax, ty - ay) > 6 && guard++ < 8) { const k = 6 / Math.hypot(tx - ax, ty - ay); const q = ring(Math.round(ax + (tx - ax) * k), Math.round(ay + (ty - ay) * k), 2, (x, y) => V.canPlace('pole', x, y, 0) && !(x >= dr[0] && x < dr[0] + 3 && y >= dr[1] && y < dr[1] + 4)); if (!q) break; put('pole', ...q); [ax, ay] = q; await step(300); }
    const near = ring(dr[0] + 3, dr[1] + 1, 2, (x, y) => V.canPlace('pole', x, y, 0)); if (near) put('pole', ...near);
    await sleep(800); ui.warp = 6; await sleep(4000); ui.warp = 0;
    const d0 = V.entAt(dr[0], dr[1]), ch = V.entAt(dr[0] + 1, dr[1] + 3);
    say(d0 && d0.status === 'working' ? `The first drill on Velm is running: ${ch ? Object.values(ch.inv).reduce((a, b) => a + b, 0) : 0} ore in the chest already.` : 'The drill is in place; it needs a pole within reach of the hub to run.');
    await sleep(5000);
  }
  say('That is the arc: steam, industry, computers, a rocket and a second world. Press M to see the system. The Solar System Age is next.'); await sleep(8000);
  say('This was a time-lapse demo and it is not saved. Start a new game from Menu to play it yourself.'); await sleep(7000);
  $('cap').style.display = 'none';
}
$('bDemo2').addEventListener('click', () => { K.sfx('place'); run2().catch(e => { console.error(e); ui.warp = 0; $('cap').style.display = 'none'; }); });
K.demo2 = run2;
$('bDemo').addEventListener('click', () => { K.sfx('place'); run().catch(e => { console.error(e); ui.warp = 0; $('cap').style.display = 'none'; }); });
}
