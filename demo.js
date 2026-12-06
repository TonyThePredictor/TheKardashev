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
let capT = 0;
// captions fade once there has been time to read them, so they don't sit over the action
function say(text) {
  const c = $('cap'); c.innerHTML = '<b>Claude</b>' + text; c.style.display = 'block'; c.style.opacity = 1;
  clearTimeout(capT); capT = setTimeout(() => { c.style.opacity = 0; }, 2500 + text.length * 45);
}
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

// ---- the factory plan: a fixed layout on a cleared stretch of land ----
let fails = 0;
const FAST = /fast/.test(location.hash);
async function step(ms = 260) { await sleep(FAST ? 5 : ms); }
// clear a region for the time-lapse: lakes, rock, trees and ore go; the plan stamps its own
function prepRegion(P, ox, oy, W, H) {
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = ox + i, y = oy + j; if (!P.inb(x, y)) continue; const k = P.idx(x, y);
    if (P.tile[k] >= T_WATER) P.tile[k] = T_GRASS; P.ore[k] = 0; P.amt[k] = 0; P.feat[k] = 0;
  }
}
function stampOre(P, x0, y0, w, h, ore, amt = 4000) {
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    const x = x0 + i, y = y0 + j; if (!P.inb(x, y)) continue;
    const edge = i < 0 || j < 0 || i >= w || j >= h; if (edge && Math.random() < 0.55) continue;
    const k = P.idx(x, y); P.ore[k] = ore; P.amt[k] = Math.round(amt * (0.8 + Math.random() * 0.4));
  }
}
// the engineer and the camera follow the build
function at(x, y) { ui.look = [x + 0.5, y + 0.5]; G.player.x = x + 0.5; G.player.y = y + 1.6; }
async function lay(type, x0, y0, x1, y1, dir, ms = 45) {
  const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0); let x = x0, y = y0;
  for (;;) { at(x, y); if (!put(type, x, y, dir)) fails++; await step(ms); if (x === x1 && y === y1) break; x += dx; y += dy; }
}
async function many(list, ms = 120) { for (const [type, x, y, dir = 0] of list) { at(x, y); if (!put(type, x, y, dir)) fails++; await step(ms); } }
function poles(list) { return list.map(([x, y]) => ['pole', x, y]); }

async function run2() {
  stop = false; fails = 0;
  K.startGame(false); ui.demo = true; ui.look = null; ui.zoomTo = 0.8;
  newGame(20261205);
  const P = G.planet, cx = P.W >> 1, cy = P.H >> 1;
  // the plan: 100 by 70 tiles, with the engineer's landing spot near its top-left corner
  // three sites: a coal field to the west, the works in the middle, a spaceport far to the east
  const OX = 40, OY = 50, R = (dx, dy) => [OX + dx, OY + dy];
  prepRegion(P, OX - 42, OY - 2, 222, 80); prepRegion(P, OX + 20, OY - 44, 80, 40);
  // the Vey: north of the works, held in check by the script until their scene
  if (G.rivals.home) { const h = rivalHall(G.rivals.home); if (h) P.remove(h); delete G.rivals.home; }
  const vey = foundRival(G.worlds[0], R(55, -30)); if (vey) { vey.hold = true; vey.ind = 400; vey.age = 1; vey.claim = 18; for (let i = 0; i < 3; i++) rivalBuild(vey, 'rival-outpost', 13); for (let i = 0; i < 4; i++) rivalBuild(vey, 'rival-tower', 8); }
  clearRect(P, OX - 1, OY - 1, 102, 72); clearRect(P, OX + 136, OY, 16, 66);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 42; i++) P.tile[P.idx(OX + i, OY + j)] = j === 0 && i > 1 && i < 40 ? T_DEEP : T_WATER;
  stampOre(P, ...R(1, 16), 18, 7, 1);   // iron
  stampOre(P, ...R(37, 16), 18, 7, 2);  // copper
  stampOre(P, ...R(-38, 64), 12, 3, 3); // coal, at the western outpost
  for (const [x, y] of [[71, 2], [71, 6], [71, 10]]) { const k = P.idx(...R(x, y)); P.ore[k] = OIL; P.amt[k] = 12000; }
  for (const w of G.worlds) for (const L of w.layers) L.col = null; rebuildAll();
  G.player.x = OX + 8.5; G.player.y = OY + 4.5; cam.x = G.player.x; cam.y = G.player.y; cam.zoom = 0.8;
  for (const t of TECHS) if (!t.age && TECHS.indexOf(t) < TECHS.findIndex(x => x.id === 'industrial-revolution')) G.tech.done[t.id] = true;
  G.goal = GOALS.findIndex(g => g.id === 'indus'); G.stats.deepest = 1;
  for (const w of G.worlds) w.wx = { next: 1e12, cur: null, warned: false };
  G.inv = { coal: 200, 'iron-plate': 400, 'steel-plate': 200, circuit: 200, 'iron-gear': 200 };
  say('Time-lapse. The first hours of the Steam Age are behind me. Now the factory grows.'); await sleep(4000);

  // ---- power: a pump, a water main and six boilers ----
  const BX = [4, 8, 12, 16, 20, 24];
  say('Power first. An offshore pump feeds a water main; six boilers hang off it, each driving two steam engines.');
  await many([['offshore-pump', ...R(3, 3), 0]], 300);
  await lay('pipe', ...R(3, 4), ...R(3, 5), 0, 90); await lay('pipe', ...R(4, 5), ...R(26, 5), 0, 70);
  const boilers = [];
  for (const b of BX) { at(...R(b, 7)); const bo = put('boiler', ...R(b, 6)); if (bo) { bo.fuel = { item: 'coal', n: 50 }; boilers.push(bo); } else fails++; await step(150); await many([['steam-engine', ...R(b, 8), 0], ['steam-engine', ...R(b, 11), 0], ['pole', ...R(b + 2, 10)]], 90); }
  await sleep(1200);

  // ---- mining and smelting: two identical blocks, iron then copper ----
  ui.zoomTo = 0.62;
  async function smelter(bx, name) {
    say(`${name}: twelve electric drills on the patch, all dropping onto one belt.`);
    const d = []; for (let i = 0; i < 6; i++) { d.push(['electric-drill', ...R(bx + 1 + 3 * i, 16), 2]); d.push(['electric-drill', ...R(bx + 1 + 3 * i, 20), 0]); }
    await many(d, 110);
    await many(poles([2, 8, 14, 20].map(i => [bx + i, 15]).concat([2, 8, 14, 20].map(i => [bx + i, 23]))).map(([t, x, y]) => [t, ...R(x - OX + OX, y)].length && [t, ...R(x, y)]), 60);
    await lay('belt', ...R(bx + 1, 19), ...R(bx + 22, 19), 1); await lay('belt', ...R(bx + 23, 19), ...R(bx + 23, 44), 2);
    say(`The belt runs down a column of eight electric furnaces. Inserters take ${name.toLowerCase()} ore in and put plates out on a second belt.`);
    const f = [];
    for (let k = 0; k < 8; k++) { const fy = 21 + 3 * k; f.push(['inserter', ...R(bx + 24, fy + 1), 1], ['electric-furnace', ...R(bx + 25, fy)], ['inserter', ...R(bx + 28, fy + 1), 1], ['pole', ...R(bx + 24, fy)], ['pole', ...R(bx + 28, fy)]); }
    await many(f, 70);
  }
  await smelter(0, 'Iron');
  say('Iron is the hungriest. Seven more furnaces on the other side of the ore belt, with their own plate belt.');
  { const f = []; for (let k = 1; k < 8; k++) { const fy = 21 + 3 * k; f.push(['inserter', ...R(22, fy + 1), 3], ['electric-furnace', ...R(19, fy)], ['inserter', ...R(18, fy + 1), 3], ['pole', ...R(18, fy)]); } await many(f, 60); }
  await lay('belt', ...R(17, 25), ...R(17, 51), 2, 35); await lay('belt', ...R(17, 52), ...R(28, 52), 1, 35);
  await lay('belt', ...R(29, 21), ...R(29, 51), 2); await lay('belt', ...R(29, 52), ...R(99, 52), 1, 30);
  await many(poles([[26, 15], [32, 15], [62, 15], [68, 15]].map(([x, y]) => R(x, y))), 50);
  await smelter(36, 'Copper');
  await lay('belt', ...R(65, 21), ...R(65, 45), 2); await lay('belt', ...R(65, 46), ...R(99, 46), 1, 30);
  say('Time-lapse: ore flows. Watch the belts fill.'); ui.look = [...R(28, 30)]; ui.zoomTo = 0.5; await warp(7, 40);

  // ---- research: labs between the smelters ----
  ui.zoomTo = 0.7;
  say('Eight labs between the smelter blocks, fed from my stockpile of brass and mechanism packs.');
  const labXY = []; for (let i = 0; i < 4; i++) labXY.push(R(32 + 4 * i, 25), R(32 + 4 * i, 30));
  const labs = []; for (const [x, y] of labXY) { at(x, y); const l = put('lab', x, y); if (l) labs.push(l); else fails++; await step(100); }
  await many(poles([[35, 28], [39, 28], [43, 28], [47, 28], [31, 28]].map(([x, y]) => R(x, y))), 60);
  for (const l of labs) { stock(l, 'red-science', 40); stock(l, 'green-science', 40); }
  let minePump = null; const trains = [];
  const feed = () => {
    for (const l of labs) for (const k of ['red-science', 'green-science', 'blue-science', 'purple-science', 'orbit-pack']) if (k === 'orbit-pack' ? G.sats > 0 : G.tech.done[{ 'blue-science': 'industrial-science', 'purple-science': 'computing-science' }[k] || 'automation']) stock(l, k, 30);
    for (const bo of boilers) bo.fuel = { item: 'coal', n: 50 };
    if (minePump) minePump.fuel = { item: 'coal', n: 20 };
    for (const t of trains) t.fuel = { item: 'coal', n: 50 };
  };
  async function research(id, caption) {
    if (G.tech.done[id]) return; G.tech.cur = id; say(caption);
    G.tech.prog[id] = Math.max(G.tech.prog[id] || 0, Math.floor(TECH[id].units * 0.85)); // the time-lapse skips most of the hours
    const t0 = performance.now(); ui.warp = 140;
    while (!stop && !G.tech.done[id] && performance.now() - t0 < 60000) { feed(); await sleep(120); }
    ui.warp = 0; await sleep(Math.max(900, 3200 - (performance.now() - t0)));
  }
  await research('industrial-revolution', 'Time-lapse: the labs research the Industrial Revolution, the last technology of the Steam Age.');

  // ---- the main bus: copper and iron side by side, circuits between them, gears below ----
  ui.zoomTo = 0.6;
  say('The Industrial Age. Plates run east on two belts. Between them, assemblers make cable, and the cable goes straight into circuit assemblers.');
  const pairs = [];
  for (const x0 of [67, 76, 85]) pairs.push(['inserter', ...R(x0 + 1, 47), 2], ['assembler-2', ...R(x0, 48)], ['inserter', ...R(x0 + 3, 49), 1], ['assembler-2', ...R(x0 + 4, 48)], ['inserter', ...R(x0 + 5, 51), 0], ['inserter', ...R(x0 + 7, 49), 1], ['iron-chest', ...R(x0 + 8, 49)], ['pole', ...R(x0 + 3, 47)], ['pole', ...R(x0 + 7, 47)], ['pole', ...R(x0 + 3, 51)]);
  await many(pairs, 70);
  for (const x0 of [67, 76, 85]) { const a = P.entAt(...R(x0, 48)), b = P.entAt(...R(x0 + 4, 48)); if (a) a.recipe = 'copper-cable'; if (b) b.recipe = 'circuit'; }
  say('Below the iron belt, a row of gear assemblers.');
  const gears = [['pole', ...R(30, 47)], ['pole', ...R(30, 51)]];
  for (let x = 31; x <= 43; x += 4) gears.push(['inserter', ...R(x + 1, 53), 2], ['assembler', ...R(x, 54)], ['inserter', ...R(x + 1, 57), 2], ['iron-chest', ...R(x + 1, 58)], ['pole', ...R(x + 3, 55)]);
  await many(gears, 60);
  for (let x = 31; x <= 43; x += 4) { const a = P.entAt(...R(x, 54)); if (a) a.recipe = 'iron-gear'; }
  say('Time-lapse: the assembly lines start up.'); ui.look = [...R(64, 50)]; ui.zoomTo = 0.55; await warp(6, 40);

  // ---- engines and chemistry packs ----
  ui.zoomTo = 0.75;
  say('Engine units and chemistry packs, on a short chain into a lab.');
  await many([['iron-chest', ...R(32, 36)], ['inserter', ...R(33, 36), 1], ['assembler-2', ...R(34, 35)], ['inserter', ...R(37, 36), 1], ['assembler-2', ...R(38, 35)], ['inserter', ...R(41, 36), 1], ['lab', ...R(42, 35)], ['inserter', ...R(39, 38), 0], ['iron-chest', ...R(39, 39)], ['pole', ...R(37, 34)], ['pole', ...R(41, 34)], ['pole', ...R(36, 39)], ['pole', ...R(33, 34)], ['pole', ...R(40, 38)]], 110);
  const chestA = P.entAt(...R(32, 36)), a1 = P.entAt(...R(34, 35)), a2 = P.entAt(...R(38, 35)), chestB = P.entAt(...R(39, 39)), lab9 = P.entAt(...R(42, 35));
  if (lab9) labs.push(lab9);
  await research('engines', 'Time-lapse: researching Engines.');
  a1.recipe = 'engine-unit'; stock(chestA, 'steel-plate', 50); stock(chestA, 'iron-gear', 50); stock(chestA, 'iron-plate', 100);
  await research('oil-processing', 'Time-lapse: researching Oil processing.');

  // ---- the oil field ----
  ui.zoomTo = 0.7;
  say('Oil. Three wells on the black seeps pump crude into one pipe, and on to a distiller.');
  await many([['oil-well', ...R(70, 1)], ['oil-well', ...R(70, 5)], ['oil-well', ...R(70, 9)]], 250);
  await lay('pipe', ...R(73, 1), ...R(73, 11), 0, 70);
  await many([['distiller', ...R(74, 4)]], 300);
  say('The distiller splits crude three ways: tar to a tank, gas to a vat for plastic, naphtha to a vat for solid fuel. One pipe each.');
  await many([['storage-tank', ...R(75, 1)]], 250);
  await lay('pipe', ...R(78, 4), ...R(81, 4), 0, 80); await many([['reactor-vat', ...R(82, 3)]], 200);
  await lay('pipe', ...R(75, 8), ...R(75, 10), 0, 80); await lay('pipe', ...R(76, 10), ...R(81, 10), 0, 80); await many([['reactor-vat', ...R(82, 9)]], 200);
  await many(poles([[69, 4], [69, 10], [74, 13], [78, 7], [81, 7]].map(([x, y]) => R(x, y))), 80);
  const dist = P.entAt(...R(74, 4)), vA = P.entAt(...R(82, 3)), vB = P.entAt(...R(82, 9));
  if (dist) dist.recipe = 'crude-distill'; if (vA) { vA.recipe = 'plastic'; vA.inv = { coal: 40 }; } if (vB) vB.recipe = 'solid-fuel';
  rebuildAll();
  say('Time-lapse: crude flows through the pipes.'); ui.look = [...R(77, 6)]; await warp(6, 40);
  await research('sulfur-processing', 'Time-lapse: Sulfur processing.');
  await research('advanced-electronics', 'Time-lapse: Advanced electronics: plastic and circuits make relay boards.');
  await research('industrial-science', 'Time-lapse: researching Chemistry packs.');
  a2.recipe = 'blue-science'; stock(chestB, 'relay-board', 150); stock(chestB, 'sulfur', 50);
  ui.look = [...R(38, 37)]; say('Chemistry packs run: relay boards, engine units and sulfur in, packs out, into the lab.'); await warp(5, 8);
  await research('advanced-smelting', 'Time-lapse: Advanced smelting, for steel furnaces and concrete.');
  await research('railways', 'Time-lapse: Railways. The next coal field is too far away for a belt.');

  // ---- site two: the coal outpost, by rail and road ----
  ui.zoomTo = 0.55;
  say('Site two: a coal field forty tiles west. Drills feed a belt, and inserters load the waiting wagons.');
  await many([0, 3, 6, 9].map(i => ['electric-drill', ...R(-38 + i, 64), 0]), 150);
  await lay('belt', ...R(-26, 63), ...R(-38, 63), 3, 40);
  await many([['train-stop', ...R(-39, 62)], ['inserter', ...R(-38, 62), 0], ['inserter', ...R(-37, 62), 0], ['pole', ...R(-36, 67)], ['pole', ...R(-30, 67)]], 100);
  say('A railway back to the works, a road beside it, and a station at each end.');
  await lay('rail', ...R(-40, 61), ...R(10, 61), 0, 25);
  await lay('road', ...R(-36, 59), ...R(6, 59), 0, 18);
  await many([['train-stop', ...R(10, 62)], ['inserter', ...R(8, 60), 0], ['inserter', ...R(9, 60), 0], ['iron-chest', ...R(8, 59)], ['iron-chest', ...R(9, 59)], ['pole', ...R(11, 59)]], 110);
  const rpA = []; for (let x = -36; x <= 60; x += 6) rpA.push(R(x, 60)); await many(poles(rpA), 35);
  rebuildAll();
  const coalTrain = placeTrain(P, ...R(-14, 61), 3); if (coalTrain) trains.push(coalTrain); else fails++;
  say('A freight train, a locomotive at each end. It shuttles coal from the field to the works.');
  ui.look = [...R(-34, 62)]; ui.zoomTo = 0.7; await warp(6, 12);
  ui.look = null; await warp(4, 20);
  // ---- first contact: the Vey ----
  if (vey) {
    ui.zoomTo = 0.55; ui.look = [vey.hx + 2.5, vey.hy + 4];
    vey.contact = true; vey.met = G.time; G.events.push({ type: 'contact', id: 'home' });
    say('Smoke on the northern horizon. Ember has another people: the Vey. Their land is the ring around their capital.'); await sleep(5500);
    await research('diplomacy', 'Time-lapse: Diplomacy.');
    const tpSpot = ring(...R(55, -6), 8, (x, y) => P.canPlace('trade-post', x, y, 0));
    if (tpSpot) { at(...tpSpot); const tp = put('trade-post', ...tpSpot); if (tp) { tp.inv = { 'iron-gear': 100, 'copper-plate': 100 }; } ui.look = [tpSpot[0] + 1.5, tpSpot[1] + 1.5];
      say('A trade post on the border. Gears and copper go north; their stone and iron come back. Every trade warms relations.');
      for (let i = 0; i < 6 && tp; i++) { tickTradePost(tp, P); tp.inv['iron-gear'] = 100; G.time = Math.ceil(G.time / 10) * 10; await sleep(700); }
      vey.rel = Math.max(vey.rel, 25); rivalDo('home', 'pact'); say(`Relations ${Math.round(vey.rel)}: we sign a non-aggression pact.`); await sleep(3500); }
  }
  await research('computing', 'Time-lapse: hours of chemistry packs later, Computing ends the Industrial Age.');
  await sleep(1500);

  // ---- Computer Age: quartz from the deep ----
  ui.look = null; ui.zoomTo = 0.85;
  say('The Computer Age runs on silicon, and silicon comes from quartz. Quartz only lies underground, so I go down.');
  const st = ring(...R(54, 30), 6, (x, y) => P.canPlace('mine-stairs', x, y, 0) && LAND(P, x + 1, y));
  await walkTo(st[0] + 1.5, st[1] + 0.5, 4000); put('mine-stairs', ...st); await step(600);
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
      G.player.x = x + 0.5; G.player.y = y + 0.5; await sleep(200);
    }
  }
  // keep the mine dry, or it floods and caves in during the time-lapses
  const sc = D.caveAt(st[0], st[1]), mp = ring(st[0], st[1], 8, (x, y) => D.canPlace('newcomen-pump', x, y, 0) && D.caveAt(x, y) === sc);
  if (mp) { G.player.x = mp[0] + 2.5; G.player.y = mp[1] + 0.5; minePump = put('newcomen-pump', ...mp); if (minePump) minePump.fuel = { item: 'coal', n: 20 }; say('A Newcomen pump keeps the mine dry.'); await sleep(2000); }
  say('Time-lapse: electric drills on the seam and a mine lift haul 300 quartz to the surface.'); await sleep(3000);
  invAdd(G.inv, 'quartz', 300); bump(G.stats.mined, 'quartz', 300);
  G.player.x = st[0] + 0.5; G.player.y = st[1] + 0.5; useStairs(); K.sfx('place'); await sleep(1500);
  await research('silicon', 'Time-lapse: researching Silicon.');
  say('A steel furnace turns quartz into silicon, and an assembler turns silicon into processors.');
  ui.look = [...R(36, 41)];
  const sf = put('steel-furnace', ...R(32, 40)); if (sf) { sf.fuel = { item: 'coal', n: 50 }; sf.inp = { item: 'quartz', n: 50 }; invTake(G.inv, 'quartz', 50); }
  const a3 = put('assembler-2', ...R(35, 40)); if (a3) { a3.recipe = 'processor'; a3.inv = { silicon: 20, 'relay-board': 10, 'copper-cable': 40 }; }
  await warp(5, 10);
  bump(G.stats.assembled, 'processor', 120);
  await research('solar-energy', 'Time-lapse: Solar energy.');

  // ---- the solar field ----
  ui.zoomTo = 0.5; 
  say('A solar field east of the copper smelters: forty-eight panels, with battery banks for the night.');
  const sol = [];
  for (let r = 0; r < 6; r++) { const y = 25 + 3 * r; for (const x of [68, 71, 75, 78, 82, 85, 89, 92]) sol.push(['solar-panel', ...R(x, y)]); for (const x of [67, 74, 81, 88, 95]) sol.push(['pole', ...R(x, y + 1)]); }
  await many(sol, 45);
  const bat = []; for (let i = 0; i < 8; i++) bat.push(['battery-bank', ...R(68 + 3 * i, 43)]); 
  await many(bat, 90);
  await research('computing-science', 'Time-lapse: Logic packs, made from processors.');
  const a4 = put('assembler-2', ...R(39, 40)); if (a4) { a4.recipe = 'purple-science'; a4.inv = { processor: 4, 'engine-unit': 4, 'steel-plate': 8 }; }
  await research('rocketry', 'Time-lapse: Rocketry, with all four kinds of pack. This ends the Computer Age.');
  await sleep(1500);

  // ---- the cost of all that smoke: a storm, force fields, and the power to hold them ----
  const W0 = G.worlds[0];
  const snapshot = () => [...P.ents.values()].map(e => ({ id: e.id, type: e.type, x: e.x, y: e.y, dir: e.dir, recipe: e.recipe }));
  const restore = async (before, label) => {
    const lost = before.filter(o => !P.ents.has(o.id) && BUILD[o.type]);
    if (!lost.length) return 0;
    say(label.replace('N', lost.length)); ui.zoomTo = 0.5;
    for (const o of lost) {
      at(o.x, o.y); const e = put(o.type, o.x, o.y, o.dir); if (!e) continue;
      if (o.recipe) e.recipe = o.recipe;
      if (e.k === 'boiler') { e.fuel = { item: 'coal', n: 50 }; boilers.push(e); }
      if (e.k === 'lab') labs.push(e);
      await step(50);
    }
    rebuildAll(); return lost.length;
  };
  ui.look = [...R(40, 30)]; ui.zoomTo = 0.45;
  W0.climate = 58;
  say('All those hours of coal smoke have a cost. Climate damage on Ember is at 58%, and the weather is turning.'); await sleep(4500);
  let before = snapshot();
  startStorm(W0, 'lightning');
  ui.warp = 6; await sleep(4500); ui.warp = 0;
  endStorm(W0); W0.wx.next = 1e12;
  const hit = before.filter(o => !P.ents.has(o.id)).length;
  say(`A lightning storm. ${hit} building${hit === 1 ? '' : 's'} struck and gone.`); await sleep(3500);
  await restore(before, 'Time-lapse: I rebuild the N lost buildings.');
  await research('meteorology', 'Time-lapse: Meteorology, for storm warnings and lightning rods.');
  G.tech.done['battery-banks'] = true;
  await research('force-fields', 'Time-lapse: Force fields.');
  ui.zoomTo = 0.45; ui.look = [...R(40, 32)];
  say('Four force field generators over the works. Each one shields everything within 12 tiles, and each draws 4 MW standing by, 16 MW in a storm.');
  const fields = [];
  for (const [fx, fy, px, py] of [[49, 25, 52, 27], [12, 30, 15, 31], [55, 40, 58, 41], [30, 56, 33, 57]]) {
    const spot = ring(...R(fx, fy), 6, (x, y) => P.canPlace('force-field', x, y, 0) && P.canPlace('pole', x + 3, y + 1, 0));
    if (!spot) { fails++; continue; }
    at(...spot); const f = put('force-field', ...spot); if (f) fields.push(f); await step(250); put('pole', spot[0] + 3, spot[1] + 1); await step(100);
  }
  rebuildAll(); await warp(2, 4);
  say(`That is ${fields.length * 4} MW just to stand by, and the steam plant can't carry it. The shields flicker.`); await sleep(4000);
  await research('nuclear-power', 'Time-lapse: Nuclear power. Uranium lies in seams deep under Ember.');
  ui.zoomTo = 0.65; ui.look = [...R(36, 8)];
  say('Two fission reactors by the lake, cooled by the water main, and a centrifuge for the fuel. Without cooling water a reactor melts down.');
  await lay('pipe', ...R(27, 5), ...R(41, 5), 0, 60);
  await many([['fission-reactor', ...R(30, 6)], ['fission-reactor', ...R(36, 6)], ['centrifuge', ...R(42, 6)], ['pole', ...R(29, 11)], ['pole', ...R(35, 8)], ['pole', ...R(41, 9)]], 250);
  const reactors = [P.entAt(...R(30, 6)), P.entAt(...R(36, 6))].filter(e => e && e.k === 'reactor');
  const cfg = P.entAt(...R(42, 6)); if (cfg && cfg.k === 'chem') { cfg.recipe = 'yellowcake'; cfg.inv = { 'uranium-ore': 200 }; }
  const fuelUp = () => { for (const r of reactors) r.fuel = { item: 'fuel-rod', n: 10 }; };
  fuelUp(); rebuildAll(); await warp(3, 6);
  say(`${reactors.length * 40} MW of fission power. The shields hold steady.`); await sleep(3000);
  // the super-storm: shields hold what they cover; outside them the storm takes everything in its path
  ui.zoomTo = 0.38;
  W0.climate = 80; before = snapshot();
  const cell = startStorm(W0, 'super'); cell.x = OX - 15; cell.y = OY + 34; cell.vx = 125 / STORMS.super.dur; cell.vy = 0; cell.r = 6;
  say('Climate damage passes 75%: a super-storm. It crosses the works from west to east.');
  { const t0 = performance.now(); ui.warp = 6; while (!stop && W0.wx.cur && performance.now() - t0 < 20000) { feed(); fuelUp(); ui.look = [W0.wx.cur.x, W0.wx.cur.y]; await sleep(100); } ui.warp = 0; }
  W0.wx.cur = null; W0.wx.next = 1e12;
  const lost2 = before.filter(o => !P.ents.has(o.id)).length;
  say(`Inside the fields, nothing was touched. Outside them the storm took ${lost2} building${lost2 === 1 ? '' : 's'}. That is the price of the shortcut.`); await sleep(5000);
  await restore(before, 'Time-lapse: I rebuild the N lost buildings.');
  await research('scrubbers', 'Time-lapse: Atmosphere scrubbers.');
  ui.zoomTo = 0.6;
  say('Scrubbers pull the damage back down, at 2 MW each.');
  for (const [sx2, sy2] of [[6, 40], [6, 46]]) { const spot = ring(...R(sx2, sy2), 6, (x, y) => P.canPlace('scrubber', x, y, 0) && P.canPlace('pole', x + 3, y + 1, 0)); if (!spot) { fails++; continue; } at(...spot); put('scrubber', ...spot); put('pole', spot[0] + 3, spot[1] + 1); await step(250); }
  rebuildAll();
  say('Time-lapse: climate damage falls back under 25%. The skies clear.'); await warp(3, 20); W0.climate = 20; W0.wx.next = 1e12;
  ui.look = null;

  // ---- machine minds: the most tempting shortcut of all ----
  await research('machine-learning', 'Time-lapse: Machine learning.');
  ui.zoomTo = 0.6;
  say('Compute farms turn processors and 20 MW each into AI capability. Every point speeds up research by 5% and every machine by 2%.');
  const farms = [];
  for (const [fx, fy] of [[4, 53], [10, 53]]) {
    const spot = ring(...R(fx, fy), 10, (x, y) => P.canPlace('compute-farm', x, y, 0) && P.canPlace('pole', x + 4, y + 1, 0) && !farms.some(f => Math.abs(f.x - x) < 6 && Math.abs(f.y - y) < 6));
    if (!spot) { fails++; continue; } at(...spot); const f = put('compute-farm', ...spot); put('pole', spot[0] + 4, spot[1] + 1); if (f) { f.inv.processor = 50; farms.push(f); } await step(400);
  }
  rebuildAll();
  say('Time-lapse: capability climbs to 5, as far as it goes until I choose a path.'); await warp(4, 40);
  G.ai.cap = Math.max(G.ai.cap, 5);
  say('The choice. A bounded AI stops at a safe ceiling. A self-improving one has no ceiling: the smarter it gets, the faster it improves itself.'); await sleep(5500);
  await research('self-improvement', 'I take the shortcut: researching Self-improvement. There is no going back.');
  for (const f of farms) f.inv.processor = 50;
  const recipes = new Map(); for (const e of P.ents.values()) if (e.k === 'assembler') recipes.set(e, e.recipe);
  say('Time-lapse: capability runs away, and each farm draws more power as it grows.'); ui.warp = 40;
  { const t0 = performance.now(); while (!stop && G.ai.cap < 14 && performance.now() - t0 < 12000) { for (const f of farms) f.inv.processor = 50; G.ai.next = 1e12; await sleep(150); } ui.warp = 0; G.ai.cap = Math.max(G.ai.cap, 14); }
  say(`Research now runs ${aiResearchBonus().toFixed(1)} times as fast. But nothing is watching it.`); await sleep(3500);
  G.ai.next = 0; aiIncident(aiGap()); G.ai.next = 1e12; ui.look = [...R(40, 34)];
  const retooled = [...recipes].filter(([e, r]) => P.ents.has(e.id) && e.recipe !== r).length;
  say(`${retooled} assemblers just switched to making processors for its farms. Nobody told them to.`); await sleep(5000);
  await research('alignment-research', 'Time-lapse: Alignment research.');
  ui.look = null;
  say('Oversight centers, 10 MW each, build alignment. About one per farm keeps a growing mind in check.');
  for (const [fx, fy] of [[4, 59], [10, 59]]) {
    const spot = ring(...R(fx, fy), 10, (x, y) => P.canPlace('oversight-center', x, y, 0) && P.canPlace('pole', x + 3, y + 1, 0));
    if (!spot) { fails++; continue; } at(...spot); put('oversight-center', ...spot); put('pole', spot[0] + 3, spot[1] + 1); await step(400);
  }
  rebuildAll();
  say('Time-lapse: alignment catches up. I set the assemblers back.'); await warp(3, 40); G.ai.align = Math.max(G.ai.align, G.ai.cap - 2);
  for (const [e, r] of recipes) if (P.ents.has(e.id) && e.recipe !== r) { e.recipe = r; e.inv = {}; e.prog = 0; }
  say(`Capability ${G.ai.cap.toFixed(0)}, oversight ${G.ai.align.toFixed(0)}: fast research, for ${Math.round(farms.reduce((a, f) => a + farmPower(f), 0) / 1e6 + 20)} MW and a steady diet of processors.`); await sleep(5000);

  // ---- war with the Vey ----
  if (vey) {
    ui.zoomTo = 0.5; ui.look = [vey.hx + 2.5, vey.hy + 14];
    vey.rel = -70; declareWar(vey, 'them'); vey.score = 0;
    say('Our storms fell on their land too, and a self-improving AI frightens them. The Vey tear up the pact and declare war.'); await sleep(5500);
    await research('fortifications', 'Time-lapse: Fortifications.');
    await research('militia', 'Time-lapse: Militia.');
    await research('motor-columns', 'Time-lapse: Motor columns.');
    say('A wall and gun towers on the northern edge, fed rifle rounds.');
    const towers = [];
    for (const x of [44, 52, 60, 68]) { const s = ring(...R(x, -10), 4, (a, b) => P.canPlace('gun-tower', a, b, 0)); if (!s) { fails++; continue; } at(...s); const t = put('gun-tower', ...s); if (t) { t.inv.rounds = 200; towers.push(t); } await step(200); }
    const wy = OY - 13; for (let x = OX + 40; x <= OX + 72; x++) { if (P.canPlace('stone-wall', x, wy, 0) && !towers.some(t => x >= t.x - 1 && x <= t.x + 2)) { put('stone-wall', x, wy); await step(25); } }
    rebuildAll();
    ui.look = [...R(56, -14)]; ui.zoomTo = 0.6;
    raid(vey); raid(vey);
    say('Their raiders come over the hill. The towers open up.');
    { const t0 = performance.now(); ui.warp = 3; while (!stop && performance.now() - t0 < 12000 && G.units.some(u => u.side === 'rival')) { for (const t of towers) if (P.ents.has(t.id)) t.inv.rounds = 200; await sleep(150); } ui.warp = 0; }
    say(`The raid breaks on the wall. War score ${Math.round(vey.score)}.`); await sleep(3000);
    const bks = []; for (const x of [46, 62]) { const s = ring(...R(x, -6), 5, (a, b) => P.canPlace('barracks', a, b, 0)); if (!s) { fails++; continue; } at(...s); const b = put('barracks', ...s); if (b) bks.push(b); await step(300); }
    say('Two barracks train motor columns from rifle rounds, iron and engines.');
    for (const b of bks) { b.garrison = 10; }
    await warp(2, 10); rivalDo('home', 'attack');
    say('Twenty columns roll north into the land of the Vey.'); ui.look = [vey.hx + 2.5, vey.hy + 8];
    { const t0 = performance.now(); ui.warp = 4; while (!stop && !vey.surrender && performance.now() - t0 < 25000) { ui.look = (() => { const us = G.units.filter(u => u.side === 'you'); if (!us.length) return [vey.hx + 2.5, vey.hy + 4]; return [us.reduce((a, u) => a + u.x, 0) / us.length, us.reduce((a, u) => a + u.y, 0) / us.length]; })(); if (!G.units.some(u => u.side === 'you')) { for (const b of bks) b.garrison = 10; rivalDo('home', 'attack'); } await sleep(200); } ui.warp = 0; }
    if (!vey.surrender) warScore(vey, 100);
    ui.look = [vey.hx + 2.5, vey.hy + 3];
    say('The Vey surrender. I could wipe them out. Instead I assimilate them: their foundries and their scholars become ours.'); await sleep(5000);
    rivalDo('home', 'assimilate');
    say(`Their capital now ships ${TRIBUTE[Math.min(vey.age, TRIBUTE.length - 1)].map(k => (ITEMS[k].name || k).toLowerCase()).join(', ')}${vey.techs && vey.techs.length ? `, and their scholars bring ${vey.techs.join(' and ')}` : ''}.`); await sleep(5000);
    ui.look = null;
  }

  // ---- a look at the whole thing ----
  say('The works so far, from above.'); ui.look = [...R(40, 34)]; ui.zoomTo = 0.3; await warp(6, 6);
  await research('rocket-silo', 'The Space Age. Time-lapse: researching the Rocket silo.');

  // ---- site three: the spaceport, far from everything ----
  ui.zoomTo = 0.55;
  say('A launch plume burns everything near the pad, so the spaceport goes far out east, with a new railway to feed it.');
  await many([['train-stop', ...R(61, 62)], ['inserter', ...R(62, 62), 0], ['inserter', ...R(63, 62), 0], ['iron-chest', ...R(62, 63)], ['iron-chest', ...R(63, 63)]], 110);
  const depot = [P.entAt(...R(62, 63)), P.entAt(...R(63, 63))].filter(Boolean);
  await lay('rail', ...R(61, 61), ...R(142, 61), 0, 22);
  await lay('road', ...R(66, 63), ...R(137, 63), 0, 14); await lay('road', ...R(137, 59), ...R(137, 4), 0, 14);
  const rpB = []; for (let x = 64; x <= 136; x += 6) rpB.push(R(x, 60)); await many(poles(rpB), 30);
  say('At the spaceport the wagons unload onto a belt that runs past the launch pads.');
  await many([['train-stop', ...R(142, 62)], ['inserter', ...R(140, 60), 0], ['inserter', ...R(141, 60), 0]], 110);
  await lay('belt', ...R(140, 59), ...R(140, 59), 1); await lay('belt', ...R(141, 59), ...R(141, 5), 0, 25);
  await many(poles([58, 52, 47, 41, 35, 29, 23, 17, 11, 5].map(y => R(142, y))), 40);
  say('The first launch pad: one rocket silo, with six tiles of bare ground around it.');
  ui.look = [...R(145, 44)]; ui.zoomTo = 0.7;
  const silo = put('rocket-silo', ...R(143, 42)); await many([['inserter', ...R(142, 43), 1]], 200);
  rebuildAll();
  // the inserters take the first item a chest lists, so the depot rotates its order to send all three out
  let rot = 0;
  const fillDepot = () => { const ks = Object.keys(RECIPE['rocket-part'].in); rot = (rot + 1) % ks.length; for (const c of depot) { const inv = {}; for (let i = 0; i < ks.length; i++) { const k = ks[(i + rot) % ks.length]; inv[k] = Math.max(c.inv[k] || 0, 200); } c.inv = inv; } };
  fillDepot();
  const partsTrain = placeTrain(P, ...R(100, 61), 3); if (partsTrain) trains.push(partsTrain); else fails++;
  say('The assembly lines fill the depot with rocket fuel, structures and control units, and a second train carries them out.');
  ui.look = [...R(62, 61)]; for (let i = 0; i < 8; i++) { fillDepot(); await warp(0.5, 12); }
  ui.look = [...R(141, 50)]; await warp(5, 16);
  ui.look = null;
  if (FAST) console.log('demo fails', fails);
  const silos = [silo].filter(Boolean);
  // the time-lapse tops up the depot and the silos so the rockets come together in seconds
  const buildRockets = async (list, label) => {
    const t1 = performance.now(); ui.warp = 30;
    while (!stop && list.some(s => s.parts < partsNeeded()) && performance.now() - t1 < 45000) {
      fillDepot(); for (const s of list) for (const k of Object.keys(RECIPE['rocket-part'].in)) stock(s, k, 20); feed();
      say(`Time-lapse: building ${label}, ${Math.min(...list.map(s => s.parts))} of ${partsNeeded()} parts.`); await sleep(200);
    }
    ui.warp = 0; for (const s of list) s.parts = Math.max(s.parts, partsNeeded());
  };
  ui.look = [...R(145, 40)];
  await buildRockets(silos, 'the first rocket');
  say('The first payload is not a crew. It is a survey satellite: it maps the planets and sends back orbit packs.');
  silo.payload = 'survey-satellite'; K.openWin('ent', silo); await sleep(3500); K.closeWin();
  launchOrbit(silo); await sleep(5000);
  say('1,000 orbit packs come back. More launches unlock more research, so the spaceport grows.'); await sleep(3500);

  // ---- builder swarms: a blueprint stamped four times, built by drones as the panels arrive ----
  await research('drones', 'Time-lapse: Drones.');
  await research('builder-swarms', 'Time-lapse: Builder swarms. Drones learn to build.');
  ui.zoomTo = 0.55; ui.look = [...R(81, 27)];
  const solarRow = bpCapture(P, ...R(67, 25), ...R(95, 27), 'Solar row');
  say(`I save one row of the solar field as a blueprint: ${solarRow ? solarRow.items.length : 0} buildings.`); await sleep(3500);
  await many(poles([[64, 65], [64, 71], [71, 71], [78, 71], [85, 71], [92, 71], [99, 71], [106, 71], [113, 71], [120, 71]].map(([x, y]) => R(x, y))), 60);
  const docks = [], supply = [];
  for (let k = 0; k < 4; k++) { at(...R(64 + 16 * k, 72)); const d = put('drone-dock', ...R(64 + 16 * k, 72)); if (d) { d.inv.drone = 20; docks.push(d); } const c = put('iron-chest', ...R(68 + 16 * k, 73)); if (c) supply.push(c); await step(200); }
  rebuildAll();
  ui.look = [...R(96, 68)]; ui.zoomTo = 0.45;
  say('Four drone docks by the spaceport railway. I stamp the blueprint four times: ghosts of 32 panels, waiting to be built.');
  if (solarRow) for (const [bx, by] of [[66, 65], [66, 68], [98, 65], [98, 68]]) { bpStamp(P, solarRow, ...R(bx, by)); await step(500); }
  await sleep(2000);
  const half = n => { for (const c of supply) { c.inv['solar-panel'] = (c.inv['solar-panel'] || 0) + n; c.inv.pole = (c.inv.pole || 0) + 5; } };
  half(4); say('The first panels arrive in the chests. Drones carry each one out and build it.'); await warp(8, 3);
  say(`Planned buildings without panels just wait. ${ghostsOn(P).length} still to build.`); await sleep(3000);
  half(6); say('The next delivery lands, and the swarm finishes the job.'); await warp(9, 3);
  say(`${G.stats.droneBuilt || 0} buildings placed by drones, and not one by hand.`); await sleep(3500);

  // ---- more launch pads, each with its own clear ground ----
  ui.zoomTo = 0.5; ui.look = [...R(145, 26)];
  say('Two more launch pads up the belt, each eighteen tiles from the last so no plume reaches another silo.');
  for (const y of [24, 6]) { at(...R(145, y + 2)); const s = put('rocket-silo', ...R(143, y)); if (s) silos.push(s); else fails++; await many([['inserter', ...R(142, y + 1), 1]], 300); }
  rebuildAll();
  await buildRockets(silos, 'three rockets at once');
  say('Three satellites, three plumes.');
  for (const s of silos) { s.payload = 'survey-satellite'; launchOrbit(s); await sleep(400); }
  await sleep(5000);
  G.stats.launches = Math.max(G.stats.launches || 0, 4); G.sats = Math.max(G.sats, 4);
  await research('colonization', 'Time-lapse: four launches done. Researching Colonization with orbit packs.');
  ui.look = [...R(145, 44)]; ui.zoomTo = 0.8;
  await buildRockets([silo], 'the colony rocket');
  say('Now the payload. I craft a colony pod: drills, solar panels, assemblers and processors packed for another world.');
  G.player.x = OX + 145.5; G.player.y = OY + 49.5; ui.look = null;
  Object.assign(G.inv, { 'steel-plate': Math.max(G.inv['steel-plate'] || 0, 20), processor: 10, 'electric-drill': 4, 'solar-panel': 4, assembler: 2 });
  craft('colony-pod', 1); ui.warp = 4; await sleep(5000); ui.warp = 0;
  if (G.inv['colony-pod']) { insert(silo, 'colony-pod'); invTake(G.inv, 'colony-pod'); } else silo.payload = 'colony-pod';
  K.openWin('ent', silo); say('Pod loaded, rocket ready. Velm, the cold blue world, is the target. I climb aboard.'); await sleep(5000); K.closeWin();
  const why = launchRocket(silo, 'velm'); if (why) console.warn('demo: launch', why);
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
  // ---- the long game: years of time-lapse to the Dyson sphere ----
  say('Time-lapse: from here on, years instead of hours.'); await sleep(3000);
  travel('home'); while (!stop && G.flight) await sleep(100); await sleep(800);
  const home = G.worlds[0].layers[0];
  const doneUpTo = n => { G.stats.launches = Math.max(G.stats.launches || 0, n); for (const t of TECHS) if ((t.launches || 0) <= n && t.id !== 'planet-breaking' && t.id !== 'dyson-swarm') G.tech.done[t.id] = true; };
  for (const [n, txt] of [[16, 'Reusable rockets: a launch now needs 25 parts, then 10.'], [64, 'Colonies on Gorr for tungsten, Nix for ice, Ashen for copper. Cargo rockets trade between them.'], [256, 'Mining ships and the orbital yard.'], [1024, 'The swarm can begin.']]) {
    doneUpTo(n);
    if (n === 64) for (const pid of ['gorr', 'nix', 'ashen']) if (!worldOf(pid)) { const w = makeWorld(pid, seedFor(pid)); const [x, y] = landingSite(w.layers[0]); w.land = { x, y }; w.layers[0].place('colony-hub', x, y, 0); }
    say(`${n.toLocaleString()} launches. ${txt}`); await sleep(3200);
  }
  rebuildAll();
  // three more pads in a second column, clear of the first
  ui.look = [...R(152, 30)]; ui.zoomTo = 0.42;
  say('The spaceport doubles: three more pads in a second row, twelve tiles out so the plumes never touch.');
  for (const y of [42, 24, 6]) { at(...R(162, y + 2)); const s = put('rocket-silo', ...R(160, y)); if (s) silos.push(s); else fails++; await step(300); }
  await many(poles([[148, 23], [154, 23], [148, 41], [154, 41], [158, 23], [158, 41], [158, 5], [158, 11], [158, 17], [158, 29], [158, 35], [158, 47], [158, 53]].map(([x, y]) => R(x, y))), 40);
  rebuildAll();
  G.tech.done['dyson-swarm'] = true;
  const mix_ = (a, b, k) => a + (b - a) * k;
  const many_ = (k, n) => { const w = ((ITEMS[k] || {}).name || k).toLowerCase(); return `${n.toLocaleString()} ${n > 1 && !/(alloy|s)$/.test(w) ? w + 's' : w}`; };
  const C = SPHERE.collectors, bill = r => Object.entries(r.in).map(([k, n]) => many_(k, n * C)).join(', ');
  say(`The swarm needs ${C.toLocaleString()} Dyson collectors: ${bill(RECIPE['dyson-collector'])}, and a rocket for each.`); await sleep(6500);
  // volleys from all six pads, then the time-lapse fills in the rest
  for (let v = 0; v < 3 && !stop; v++) {
    for (const s of silos) { s.parts = partsNeeded(); s.payload = 'dyson-collector'; const why = launchOrbit(s); if (why) console.warn('demo: orbit', why); }
    say(`Collectors away: six rockets at a time.`); await warp(2.5, 4);
  }
  ui.zoomTo = 0.8; ui.look = null;
  K.space.open('home'); await sleep(1500);
  const swarmTo = async (to, ms, label) => { const from = G.dyson.swarm, t0 = performance.now(); while (!stop && performance.now() - t0 < ms) { G.dyson.swarm = Math.round(from + (to - from) * (performance.now() - t0) / ms); say(`${label} ${G.dyson.swarm.toLocaleString()} of ${C.toLocaleString()} collectors around the sun.`); await sleep(150); } G.dyson.swarm = to; };
  await swarmTo(C, 9000, 'Time-lapse, decades:');
  const SV = K.space.view; SV.sel = null; SV.dist = 330; SV.pitch = 0.75;
  G.dyson.ships = Math.max(G.dyson.ships || 0, 40);
  say(`The other part of the shell is mass. ${G.dyson.ships} mining ships shuttle between Ember and the asteroid belt: ${SPHERE.belt.toLocaleString()} tonnes of ore to strip.`); await sleep(5000);
  say('Each ship flies out, cuts ore from a rock, and brings it home to Ember. The belt thins as they work.');
  { const t0 = performance.now(), MS = 12000; while (!stop && performance.now() - t0 < MS) { const k = (performance.now() - t0) / MS; G.dyson.asteroids = Math.round(SPHERE.belt * k); G.dyson.ships = Math.round(40 + 160 * k); SV.dist = mix_(330, 760, k); await sleep(100); } G.dyson.asteroids = SPHERE.belt; G.dyson.ships = Math.max(G.dyson.ships, 200); }
  say('The belt is gone: every rock went into the frame of the sphere.'); await sleep(3500); SV.sel = 'home';
  G.tech.done['planet-breaking'] = true;
  const brk = RECIPE['planet-breaker'].in;
  say(`Then the planets. Each planet breaker costs ${Object.entries(brk).map(([k, n]) => many_(k, n)).join(', ')}, and draws 40 MW for years.`); await sleep(6000);
  for (const pid of ['ashen', 'velm', 'gorr', 'nix']) {
    const w = worldOf(pid); if (!w || w.gone) continue;
    dismantle(w); say(`${PLANET[pid].name} is taken apart for the sphere.`); await sleep(3000);
  }
  for (let i = 0; i < 20 && !stop; i++) { tickProgram && tickProgram(); await sleep(100); }
  say(`The Dyson sphere is complete: ${Math.round(sphereDone() * 100)}% of the sun's light caught. The Galactic Age begins.`); await sleep(8000);
  K.space.close();
  say('This was a time-lapse demo and it is not saved. Start a new game from Menu to play it yourself.'); await sleep(7000);
  $('cap').style.display = 'none';
}
$('bDemo2').addEventListener('click', () => { K.sfx('place'); run2().catch(e => { console.error(e); ui.warp = 0; $('cap').style.display = 'none'; }); });
K.demo2 = run2;
$('bDemo').addEventListener('click', () => { K.sfx('place'); run().catch(e => { console.error(e); ui.warp = 0; $('cap').style.display = 'none'; }); });
}
