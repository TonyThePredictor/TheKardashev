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
const scr = (tx, ty) => { const S = 32 * cam.zoom; return dioProject((tx + 0.5 - cam.x) * S + innerWidth / 2, (ty + 0.5 - cam.y) * S + innerHeight / 2); };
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
// a rival grown for the camera: an age, and a base to match (works with smoke, outposts, towers, a walled capital)
function growRival(r, age, outs, works, towers, walls) {
  r.age = age; r.ind = RIVAL.ageAt[age] + 1; r.claim = Math.min(42, 10 + Math.sqrt(r.ind) * 0.6);
  for (let i = 0; i < outs; i++) rivalBuild(r, 'rival-outpost', r.claim * 0.7);
  for (let i = 0; i < works; i++) rivalBuild(r, 'rival-works', Math.max(7, r.claim * 0.3));
  for (let i = 0; i < towers; i++) rivalBuild(r, 'rival-tower', r.claim * 0.45);
  if (walls) rivalWalls(r, walls);
}
const centroid = side => { const us = G.units.filter(u => u.side === side && u.w === G.player.w); return us.length ? [us.reduce((a, u) => a + u.x, 0) / us.length, us.reduce((a, u) => a + u.y, 0) / us.length] : null; };
// a battle followed by the camera until one side is gone or time runs out
async function battle(ms, side, keep) { const t0 = performance.now(); ui.warp = 3; while (!stop && performance.now() - t0 < ms && G.units.some(u => u.side === side && u.w === G.player.w)) { const c = centroid(side); if (c) ui.look = c; if (keep) keep(); await sleep(150); } ui.warp = 0; }
// our own squads, for scenes where the barracks are off camera
function squad(n, x, y, kind, hp, dmg) { for (let i = 0; i < n; i++) spawnUnit({ w: G.player.w, side: 'you', kind, x: x + (i % 5) * 0.8, y: y + ((i / 5) | 0) * 0.8, hp, dmg }); }

// ---- three strange worlds: a lava world, an ice world and a gas giant, each asking for its own approach ----
async function goWorld(pid) { if (G.player.w === pid) return; const why = travel(pid); if (why) { console.warn('demo: travel', pid, why); return; } while (!stop && G.flight) await sleep(100); await sleep(600); }
function polesBetween(P, ax, ay, bx, by) { // a pole every five tiles from a to b, nudged round anything in the way
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 5)), made = [];
  for (let k = 0; k <= n; k++) { const x = Math.round(ax + (bx - ax) * k / n), y = Math.round(ay + (by - ay) * k / n), s = ring(x, y, 2, (u, v) => P.canPlace('pole', u, v, 0)); if (s) { const e = put('pole', ...s); if (e) made.push(e); } }
  return made;
}
function tapSpot(P, cx, cy, R) { for (let r = 2; r <= R; r++) for (let a = 0; a < r * 8; a++) { const x = Math.round(cx + Math.cos(a / (r * 8) * 6.283) * r), y = Math.round(cy + Math.sin(a / (r * 8) * 6.283) * r); for (let d = 0; d < 4; d++) if (P.canPlace('magma-tap', x, y, d)) return [x, y, d]; } return null; }
async function strangeWorlds() {
  const st = traitState();
  // ---- Ashen: lava ----
  await goWorld('ashen'); if (stop) return;
  const AP = G.planet, aw = worldOf('ashen'), AL = aw.land;
  ui.look = [AL.x + 1.5, AL.y + 1.5]; ui.zoomTo = 0.5;
  say('Ashen is a lava world. There is no water anywhere: the seas are molten rock, and an offshore pump has nothing to draw on.'); await sleep(6000);
  const near = tapSpot(AP, AL.x + 1, AL.y + 1, 40);
  if (near) {
    ui.look = [near[0] + 1, near[1] + 1];
    say('Power comes from the lava itself. Magma taps set against the shore: no fuel, no smoke. Deep taps is on, so each gives 4 MW instead of 2.');
    const taps = [];
    for (let i = 0; i < 3; i++) { const s = tapSpot(AP, near[0] + 1, near[1] + 1, 12); if (!s) break; at(s[0], s[1]); const t = put('magma-tap', s[0], s[1], s[2]); if (t) taps.push(t); await step(500); }
    if (taps.length) polesBetween(AP, taps[0].x + 1, taps[0].y + 1, AL.x + 1, AL.y + 1); rebuildAll(); await sleep(3500);
  }
  // the vent nearest the colony, with two small outposts on its flanks
  const [vx, vy] = AP.vents.slice().sort((a, b) => Math.hypot(a[0] - AL.x, a[1] - AL.y) - Math.hypot(b[0] - AL.x, b[1] - AL.y))[0];
  const vi = AP.vents.findIndex(v => v[0] === vx && v[1] === vy);
  for (let j = vy - 14; j < vy + 12; j++) for (let i = vx - 18; i < vx + 16; i++) if (AP.inb(i, j) && Math.hypot(i - vx, j - vy) > 2.6 && Math.hypot(i - vx, (j - vy) * 1.3) < 17 + vnoise(i / 3, j / 3, 5) * 2) { const k = AP.idx(i, j); if (AP.grid[k]) continue; AP.tile[k] = T_DRY; AP.feat[k] = 0; AP.ore[k] = 0; AP.amt[k] = 0; AP.changed.add(k); }
  for (const L of G.layers) L.col = null; AP.shore = null;
  ui.look = [vx + 0.5, vy + 0.5]; ui.zoomTo = 0.42;
  say('A volcanic vent, forty tiles out. Ashen\'s copper runs richest around them, so outposts end up on their flanks.'); await sleep(5000);
  const east = [], west = [];
  for (const [x, y] of [[4, -4], [4, 1], [8, -4], [8, 1]]) { at(vx + x, vy + y); const e = put('assembler', vx + x, vy + y); if (e) east.push(e); await step(250); }
  for (const [x, y] of [[-7, -4], [-7, 1], [-11, -4], [-11, 1]]) { at(vx + x, vy + y); const e = put('assembler', vx + x, vy + y); if (e) west.push(e); await step(250); }
  // the crater tap sits on the side the field covers, so no flow can cut the field's power
  let vt = null; for (let y = vy - 5; y <= vy + 5; y++) for (let x = vx - 5; x <= vx + 5; x++) for (let d = 0; d < 4; d++) if (AP.canPlace('magma-tap', x, y, d) && Math.hypot(x + 1 - (vx - 8.5), y + 1 - (vy - 7.5)) < 10 && (!vt || Math.hypot(x + 1 - (vx - 8.5), y + 1 - (vy - 7.5)) < Math.hypot(vt[0] + 1 - (vx - 8.5), vt[1] + 1 - (vy - 7.5)))) vt = [x, y, d];
  let field = null;
  if (vt) { at(vt[0], vt[1]); put('magma-tap', vt[0], vt[1], vt[2]); at(vx - 10, vy - 9); field = put('force-field', vx - 10, vy - 9); polesBetween(AP, vt[0] + 1, vt[1] + 1, vx - 8, vy - 7); rebuildAll(); }
  say('The west outpost gets a force field, fed by a tap on the vent\'s own crater. The east one does not.'); await warp(3, 2);
  // the ground rumbles, then the east flank goes under
  st.erupt.ashen = { next: G.time + 1e9, warned: true, vent: vi };
  G.events.push({ type: 'eruptwarn', w: 'ashen', x: vx, y: vy });
  say('The ground rumbles. The vent glows: about a minute until it goes.'); await sleep(4500);
  const r1 = erupt(aw, AP, vi, true, { angle: 0, r: 7 });
  await sleep(2500);
  const goneE = east.filter(e => !AP.ents.has(e.id)).length;
  say(`Eruption! Lava runs ${r1.tiles} tiles down the east flank and buries ${goneE} of the ${east.length} machines there.`); await sleep(5500);
  const r2 = erupt(aw, AP, vi, true, { angle: Math.PI, r: 10 });
  await sleep(2500);
  const keptW = west.filter(e => AP.ents.has(e.id)).length;
  say(`A second flow, west this time. It parts round the field: ${keptW} of ${west.length} machines still standing. Shields cost 4 MW, but the taps pay for them.`); await sleep(6000);
  say('Time-lapse: fresh lava crusts over into black basalt in about a minute and a half.'); for (let i = 0; i < 20 && !stop && st.flows.some(f => f.w === 'ashen'); i++) await warp(1, 30);
  const veins = (st.veins.ashen || []).length;
  say(`The new basalt is rich: ${veins} tiles of fresh copper and iron where the flows cooled. Climate damage makes eruptions come sooner, and Deep taps doubles them.`); await sleep(6500);
  st.erupt.ashen.next = 1e12;
  // ---- Nix: ice ----
  await goWorld('nix'); if (stop) return;
  const NP = G.planet, nw = worldOf('nix'), NL = nw.land;
  ui.look = [NL.x + 1.5, NL.y + 1.5]; ui.zoomTo = 0.5;
  say('Nix is an ice world. Its seas are frozen solid: plenty of flat ground to build on.'); await sleep(5000);
  // a row of assemblers out on the frozen sea, well away from the hub's warmth
  const onIce = (x, y) => { for (let j = -1; j < 5; j++) for (let i = -1; i < 17; i++) { const k = NP.inb(x + i, y + j) && NP.idx(x + i, y + j); if (!k || !NP.sheet[k] || NP.tile[k] !== T_SAND || NP.grid[k]) return false; } return Math.hypot(x - NL.x, y - NL.y) > 16; };
  let ice = null; for (let r = 16; r < 70 && !ice; r += 2) for (let a = 0; a < 24 && !ice; a++) { const x = Math.round(NL.x + Math.cos(a / 24 * 6.283) * r), y = Math.round(NL.y + Math.sin(a / 24 * 6.283) * r); if (onIce(x, y)) ice = [x, y]; }
  if (!ice) { ice = [NL.x + 20, NL.y + 2]; prepRegion(NP, ice[0] - 1, ice[1] - 1, 18, 6); for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) { const k = NP.idx(ice[0] + i, ice[1] + j); NP.tile[k] = T_SAND; NP.sheet[k] = 1; NP.changed.add(k); } NP.col = null; }
  ui.look = [ice[0] + 6, ice[1] + 1.5];
  const nf = ring(NL.x - 7, NL.y - 6, 5, (x, y) => NP.canPlace('fusion-reactor', x, y, 0));
  if (nf) { const r = put('fusion-reactor', ...nf); if (r) { r.fuel = { item: 'fusion-cell', n: 10 }; polesBetween(NP, nf[0] + 2, nf[1] + 2, NL.x + 1, NL.y + 1); } }
  say('Four gear assemblers out on the ice, with plates to work and power from a fusion reactor by the hub.');
  const row = [];
  for (let i = 0; i < 4; i++) { at(ice[0] + i * 4, ice[1]); const e = put('assembler', ice[0] + i * 4, ice[1]); if (e) { e.recipe = 'iron-gear'; e.inv['iron-plate'] = 200; row.push(e); } await step(300); }
  for (let i = 0; i < 3; i++) put('pole', ice[0] + 3 + i * 4, ice[1] + 3); polesBetween(NP, ice[0] + 3, ice[1] + 3, NL.x + 1, NL.y + 1);
  rebuildAll(); await warp(2, 2);
  const cold = row.filter(e => e.cold).length;
  say(`Frost on all ${cold} of them. On Nix's surface, drills, assemblers and labs run at a quarter speed unless something keeps them warm.`); await sleep(6000);
  say('Heat coils between them: 200 kW each, and everything within 7 tiles runs at full speed. Furnaces and boilers keep themselves warm, and underground is always warm.');
  for (let i = 0; i < 3; i++) { const x = ice[0] + 3 + i * 4; at(x, ice[1] + 1); put('heat-coil', x, ice[1] + 1); await step(300); }
  rebuildAll(); await warp(2, 2);
  say(`${row.filter(e => !e.cold).length} of ${row.length} thawed and back at full speed.`); await sleep(4000);
  nw.climate = 48;
  say('But Nix has its own smelters, and its own climate. Time-lapse: climate damage passes 40%, and the frozen sea starts to thin.'); await warp(2, 10);
  const sunk = row.filter(e => NP.ents.has(e.id)).slice(0, 2); for (const e of sunk) { breakIce(nw, NP, e); await sleep(1800); }
  say(`The ice gave way under ${sunk.length} of them. On an ice world, a warming climate takes the ground itself.`); await sleep(5500);
  nw.climate = 15; st.crack.nix = 1e12;
  // ---- Moru: a gas giant ----
  if (!worldOf('moru')) { const w = makeWorld('moru', seedFor('moru')); const [x, y] = landingSite(w.layers[0]); w.land = { x, y }; const hub = w.layers[0].place('colony-hub', x, y, 0); const kit = { ...COLONY_KIT, ...TRAIT_KIT.moru }; for (const k in kit) invAdd(hub.inv, k, kit[k]); w.wx = { next: 1e12, cur: null, warned: false }; rebuildAll(); }
  say('One more colony pod, to Moru: the gas giant beyond Nix. It has no ground at all.'); await sleep(3500);
  await goWorld('moru'); if (stop) return;
  const MP = G.planet, mw = worldOf('moru'), ML = mw.land, hubM = MP.entAt(ML.x, ML.y);
  ui.look = [ML.x + 1.5, ML.y + 1.5]; ui.zoomTo = 0.45;
  say('The pod unfolds into a raft of sky decks. The colony hub holds it up: every deck within 14 tiles stays aloft.'); await sleep(6000);
  // decks out east past the hub's reach
  let ex = ML.x + 1; while (MP.tile[MP.idx(ex, ML.y + 1)] === T_FLOOR) ex++;
  say('I lay decks east, out past the hub\'s reach, for a gas works.');
  for (let pass = 0; pass < 2; pass++) for (let i = -2; i < 16; i++) for (let j = -3; j <= 4; j++) { const x = ex + i, y = ML.y + 1 + j; if (!tileItemCheck(MP, 'sky-deck', x, y)) { tileItemApply(MP, 'sky-deck', x, y); } if (j === 4 && !pass) { at(x, ML.y + 1); await step(60); } }
  rebuildAll(); await warp(3, 2);
  say(`Out of reach, the decks sag: ${MP.sagging || 0} tiles turn red. In 45 seconds they fall into the clouds.`); await sleep(4500);
  const lc = ring(ex + 8, ML.y, 2, (x, y) => MP.canPlace('lift-cell', x, y, 0));
  let lift = null; if (lc) { at(...lc); lift = put('lift-cell', ...lc); }
  const fx = ring(ML.x - 6, ML.y - 6, 4, (x, y) => MP.canPlace('fusion-reactor', x, y, 0)); let fus = null; if (fx) { at(...fx); fus = put('fusion-reactor', ...fx); if (fus) fus.fuel = { item: 'fusion-cell', n: 10 }; }
  polesBetween(MP, ML.x + 1, ML.y + 1, lc ? lc[0] + 1 : ex + 8, ML.y); if (fus) polesBetween(MP, fus.x + 2, fus.y + 2, ML.x + 1, ML.y + 1);
  rebuildAll(); await warp(1, 2);
  say('A lift cell: a gasbag that holds every deck within 10 tiles, as long as it has power. Power here comes from fusion.'); await sleep(5500);
  // skimmers on the far edge
  const sks = [];
  for (let j = -2; j <= 3 && sks.length < 3; j += 2) { const x = ex + 14, y = ML.y + 1 + j; for (let d = 0; d < 4; d++) if (MP.canPlace('gas-skimmer', x, y, d)) { at(x, y); const s = put('gas-skimmer', x, y, d); if (s) sks.push(s); break; } await step(300); }
  if (sks.length) polesBetween(MP, sks[0].x, sks[0].y + 1, lc ? lc[0] + 1 : ex + 8, ML.y); rebuildAll();
  say('Gas skimmers on the deck edge reach down into the clouds for helium-3.'); await warp(6, 12);
  const he = sks.reduce((a, s) => a + ((s.inv && s.inv['helium-3']) || 0), 0);
  say(`${he} helium-3 already. Three of it and a processor make two fusion cells, with no lithium and no deuterium. The reactor that runs this raft burns them.`); await sleep(6000);
  // lightning cuts the lift cell's power
  const lpoles = lift ? [...MP.ents.values()].filter(e => { if (e.k !== 'pole') return false; const [ax, ay, bx, by] = poleArea(e); return ax <= lift.x + 1 && bx >= lift.x && ay <= lift.y + 1 && by >= lift.y; }) : [], lpole = lpoles[0];
  if (lpole) {
    ui.look = [lift.x + 1, lift.y + 1];
    say('Moru is never calm for long. Lightning storms come whatever the climate…'); await sleep(2500);
    startStorm(mw, 'lightning'); mw.wx.cur.hit = -1e9;
    for (const p of lpoles) { G.events.push({ type: 'strike', w: 'moru', x: p.x + 0.5, y: p.y + 0.5 }); stormDestroy(MP, p, 'lightning'); await sleep(500); } rebuildAll(); await sleep(1500);
    say('…and strikes take out the poles that fed the lift cell. Without power it lets go, and the decks start to sag.'); await warp(4, 4);
    const before = sks.filter(s => MP.ents.has(s.id)).length;
    say('Time-lapse: forty-five seconds.'); for (let i = 0; i < 25 && !stop && MP.sagging; i++) await warp(1, 12);
    const after = sks.filter(s => MP.ents.has(s.id)).length;
    say(`The outer decks fell into the clouds, and ${before - after} skimmer${before - after === 1 ? '' : 's'} went with them.`); await sleep(5000);
    endStorm(mw); mw.wx.next = 1e12;
    say('The lesson of a gas giant: lightning rods by every lift cell, and lift cells that overlap, so one lost pole cannot drop the deck.'); await sleep(6000);
  }
  // the people of the clouds
  const aune = G.rivals.moru || foundRival(mw);
  if (aune) {
    aune.hold = true; growRival(aune, 2, 3, 4, 3, 30); aune.contact = true; aune.met = G.time;
    ui.look = [aune.hx + 2.5, aune.hy + 2.5]; ui.zoomTo = 0.42;
    say('Moru has people too. The Aune have lived on their raft-town for thousands of years, adding decks as they grow.'); await sleep(6000);
    aune.rel = 30; rivalDo('moru', 'pact'); say('They trade helium-3 for steel. A pact.'); await sleep(3500);
  }
  ui.look = null; ui.zoomTo = 0.8;
  await goWorld('home');
}

// ---- Beyond and the long fade: megaprojects around stars, the Maw, and the end of the stars ----
// a project grows on the galaxy map as its segments arrive, one launch each, sped up
async function growMega(id, sid, ms, label) {
  const M = MEGA[id], t0 = performance.now();
  for (;;) { if (stop) return; const k = Math.min(1, (performance.now() - t0) / ms), want = Math.round(M.n * k); while (megaN(id, sid) < want && !megaCheck(M.item, sid)) megaArrive(M.item, sid); if (label) say(label(k)); if (k >= 1) break; await sleep(150); }
}
// seed ships in flight, their decades squeezed into seconds
async function hurryFleets(list, ms, label) {
  const t0 = performance.now(), dur = list.map(f => f.eta - f.t0);
  for (;;) { if (stop) return; const k = Math.min(1, (performance.now() - t0) / ms); list.forEach((f, i) => { f.t0 = gT() - k * dur[i]; f.eta = f.t0 + dur[i]; }); if (label) say(label(k)); if (k >= 1) break; await sleep(150); }
  for (const f of list) f.eta = Math.min(f.eta, gT()); await sleep(500);
}
function sendSeed(from, to) { const ly = lyBetween(from, to), f = { from: from.id, to: to.id, t0: gT(), eta: gT() + ly * GALAXY.lyTime, ly: +ly.toFixed(2) }; G.galaxy.fleets.push(f); return f; }
// load a payload into silos and fire them, with the camera on the first
async function volley(sl, item, caption) {
  if (!sl.length) return;
  ui.look = [sl[0].x + 2.5, sl[0].y + 2.5]; ui.zoomTo = 0.55; await sleep(900);
  for (const s of sl) { s.parts = partsNeeded(); s.payload = item; const why = launchOrbit(s); if (why) console.warn('demo: orbit', why); }
  if (caption) say(caption); await warp(2.5, 4);
}
async function beyondScene() {
  const GV = K.space.gal, kNow = () => ((Math.log10(Math.max(1, G.power.smooth + sphereWatts())) - 6) / 10).toFixed(2);
  const many_ = (k, n) => { const w = ((ITEMS[k] || {}).name || k).toLowerCase(); return `${n.toLocaleString()} ${n > 1 && !/(alloy|s|matter|concrete)$/.test(w) ? w + 's' : w}`; };
  const bill = item => Object.entries(RECIPE[item].in).map(([k, n]) => many_(k, n)).join(', ');
  const nm = sid => megaStarName(sid);
  // ---- Beyond ----
  K.space.close();
  G.tech.done['stellar-engineering'] = true;
  const bi = AGES.findIndex(a => a.id === 'beyond'); if (G.age < bi) { G.age = bi; G.events.push({ type: 'age', id: 'beyond' }); }
  say('Time-lapse: Stellar engineering. The Galactic Age ends. Beyond it, the build sites are stars: megaprojects, built one rocket at a time.'); await sleep(6500);
  // ---- a thinking shell around the Hearth ----
  G.tech.done['thinking-shells'] = true;
  await goWorld('home'); if (stop) return;
  const homeSilos = [...G.planet.ents.values()].filter(e => e.k === 'silo').slice(0, 6);
  say(`First, a thinking shell: a brain the size of a star, running on the light the sphere already catches. Each thought lattice is ${bill('thought-lattice')}.`); await sleep(6500);
  await volley(homeSilos, 'thought-lattice', `${MEGA.brain.n} lattices make four nested shells. The first six go up.`);
  K.space.galaxy('home'); GV.zoom = 34; GV.cx = STAR.home.x; GV.cy = STAR.home.y; await sleep(1200);
  await growMega('brain', 'home', 13000, k => `Time-lapse, centuries: ${megaN('brain', 'home')} of ${MEGA.brain.n} lattices around the Hearth, ${megaShells()} of ${MEGA.brain.shells} shells closed. Research ×${megaResearchBonus().toFixed(2).replace(/\.?0+$/, '')}.`);
  say(aiPath() === 'rsi' ? 'The shells close. The self-improving AI moves into them and grows twice as fast now, so the oversight centers matter more than ever.' : `The shells close. Research runs ${megaResearchBonus().toFixed(0)} times as fast, and the brain can compute what comes next: the orbits around a black hole.`); await sleep(7000);
  // ---- a ringworld ----
  G.tech.done['ringworlds'] = true;
  const rs = STARS.find(s => !s.home && !s.hole && settled(s.id) && starKind(s).sun >= 0.8) || STARS.find(s => !s.home && !s.hole && settled(s.id));
  if (rs) {
    K.space.galaxy(rs.id); GV.zoom = 30; GV.sel = rs.id; await sleep(1000);
    say(`Then a ringworld around ${nm(rs.id)}: a band of land as wide as a continent, spun for gravity. Each ring span is ${bill('ring-span')}: no star matter, so any settled star can build one.`); await sleep(7000);
    await growMega('ring', rs.id, 11000, k => `Time-lapse: ${megaN('ring', rs.id)} of ${MEGA.ring.n} ring spans around ${nm(rs.id)}.`);
    const rid = 'ring-' + rs.id;
    if (worldOf(rid)) {
      say(`The ring closes. ${PLANET[rid].name} is a new world, with every ore of the galaxy laid into it, and nobody living on it.`); await sleep(5500);
      K.space.close(); await goWorld(rid); if (stop) return;
      const RP = G.planet, L = worldOf(rid).land;
      ui.look = [L.x + 1.5, L.y + 1.5]; ui.zoomTo = 0.55;
      const sol = ring(L.x - 12, L.y + 6, 20, (x, y) => rectOK(RP, x, y, 9, 6));
      if (sol) { for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { at(sol[0] + i * 3, sol[1] + j * 3); put('solar-panel', sol[0] + i * 3, sol[1] + j * 3); await step(220); } polesBetween(RP, sol[0] + 9, sol[1] + 2, L.x + 1, L.y + 1); }
      const asm = ring(L.x + 6, L.y - 2, 16, (x, y) => rectOK(RP, x, y, 10, 4));
      if (asm) { for (let i = 0; i < 3; i++) { at(asm[0] + i * 4, asm[1]); put('assembler-2', asm[0] + i * 4, asm[1]); await step(250); } polesBetween(RP, asm[0] + 1, asm[1] + 3, L.x + 1, L.y + 1); }
      rebuildAll(); ui.zoomTo = 0.4;
      say(`Flat land, wide water, rich ore in every direction, and no one to share it with: the biggest factories of the age go up on the ring.`); await sleep(6000);
    }
  }
  // ---- the Maw ----
  K.space.galaxy('maw'); GV.zoom = 14; GV.sel = 'maw'; await sleep(1200);
  say(`Out past the settled stars lies the Maw: a black hole of a hundred thousand suns, thrown out of its own galaxy. Its disk could give ${fmtWatts(HOLE.watts)}. That is Kardashev 3.`); await sleep(8000);
  for (let hop = 0; hop < 4 && !stop && !settled('maw'); hop++) {
    const [near, d] = nearestSettled(STAR.maw);
    if (d <= GALAXY.reach) { const f = sendSeed(near, STAR.maw); await hurryFleets([f], 7000, k => `A seed ship from ${nm(near.id)} to the Maw: year ${Math.round(k * f.ly * 10)} of ${Math.round(f.ly * 10)}.`); break; }
    const step_ = STARS.filter(s => !s.hole && !settled(s.id) && nearestSettled(s)[1] <= GALAXY.reach && !G.galaxy.fleets.some(f => f.to === s.id)).sort((a, b) => lyBetween(a, STAR.maw) - lyBetween(b, STAR.maw))[0];
    if (!step_) break;
    const f = sendSeed(nearestSettled(step_)[0], step_); await hurryFleets([f], 4000, () => `The Maw is out of reach: a stepping stone first, ${nm(step_.id)}.`);
  }
  for (let i = 0; i < 10 && !stop && !settled('maw'); i++) { tickGalaxy(); await sleep(100); }
  if (!settled('maw')) { console.warn('demo: the Maw was not settled'); return; }
  K.space.close(); await goWorld('maw'); if (stop) return;
  const CP = G.planet, CL = worldOf('maw').land;
  ui.look = [CL.x + 1.5, CL.y + 1.5]; ui.zoomTo = 0.5;
  say('Cinder, the one world around the Maw. There is no sun here, ever: solar panels give nothing. The seed\'s hub is the only light.'); await sleep(7000);
  const hol = G.rivals.maw;
  if (hol) { hol.contact = true; hol.met = G.time; hol.rel = Math.max(hol.rel, 10); say(`${hol.name.replace(/^the /, 'The ')} live here, on the heat of the disk. They have watched the Maw for longer than we have had fire. We sign a pact.`); rivalDo('maw', 'pact'); await sleep(6000); }
  // silos on Cinder, far enough apart for the plume
  G.tech.done['black-hole-engineering'] = true;
  const cs = [];
  for (const [dx, dy] of [[14, -6], [14, 8], [-16, 8]]) { const s = ring(CL.x + dx, CL.y + dy, 10, (x, y) => rectOK(CP, x - 1, y - 1, 7, 7) && cs.every(o => Math.hypot(o.x - x, o.y - y) > 13) && Math.hypot(CL.x - x, CL.y - y) > 9); if (s) { at(s[0] + 2, s[1] + 6); const e = put('rocket-silo', s[0], s[1]); if (e) cs.push(e); await step(400); } }
  for (const s of cs) polesBetween(CP, s.x + 2, s.y + 5, CL.x + 1, CL.y + 1);
  rebuildAll();
  say(`Black hole engineering: the thinking shell computed the orbits. ${MEGA.engine.n} accretion vanes, each ${bill('accretion-vane')}, all from Cinder's tungsten.`); await sleep(7000);
  await volley(cs, 'accretion-vane', 'The first vanes go up into the dark.');
  K.space.galaxy('maw'); GV.zoom = 40; GV.cx = STAR.maw.x; GV.cy = STAR.maw.y; await sleep(1000);
  await growMega('engine', 'maw', 12000, k => `Time-lapse: ${megaN('engine', 'maw')} of ${MEGA.engine.n} vanes in orbit around the Maw.`);
  await sleep(500);
  say(`The accretion engine is lit: ${fmtWatts(megaWatts())}. Kardashev ${kNow()}. More than every star we will ever reach, together.`); await sleep(7500);
  say('And this is where the clock starts. The Heat Death age: time now runs in aeons, and the stars begin to go out.'); await sleep(6500);
  // ---- hole taps on Cinder ----
  K.space.close(); G.tech.done['hole-taps'] = true;
  ui.look = [CL.x + 1.5, CL.y + 1.5]; ui.zoomTo = 0.5;
  const taps = [];
  for (const [dx, dy] of [[-8, -9], [-4, -9], [0, -9], [4, -9]]) { const s = ring(CL.x + dx, CL.y + dy, 4, (x, y) => rectOK(CP, x, y, 3, 3)); if (s) { at(s[0] + 1, s[1] + 3); const e = put('hole-tap', s[0], s[1]); if (e) taps.push(e); await step(300); } }
  for (const t of taps) polesBetween(CP, t.x + 1, t.y + 1, CL.x + 1, CL.y + 1);
  rebuildAll(); await warp(1.5, 4);
  say(`Hole taps catch the engine's beam: ${Math.round(holeTapW() / 1e6)} MW each while the disk is this bright. Cinder's factories run on the Maw now, and so will everything else.`); await sleep(6500);
  // ---- the long fade ----
  G.tech.done['last-lantern'] = true;
  say(`The Last Lantern: ${MEGA.lantern.n} cells around the Maw, a refuge that banks the engine's power. It banks faster the more of it stands, and the disk is thinning. Each cell is ${bill('lantern-cell')}.`); await sleep(8000);
  await volley(cs, 'lantern-cell', 'Lantern cells go up.');
  K.space.galaxy('maw'); GV.zoom = 8; GV.cx = (STAR.maw.x + STAR.home.x) / 2; GV.cy = (STAR.maw.y + STAR.home.y) / 2; GV.sel = null; await sleep(1000);
  const F = G.fade, A1 = 6.2, MS = 50000, a0 = aeonNow(), t0 = performance.now();
  const lines = [[0.9, 'The blue giants go first: they burn hottest and live shortest.'], [1.9, 'Then the white stars.'], [3.2, 'The yellow stars. The Hearth, our own sun, is one of them.'], [3.6, 'The Hearth is out. Ember is dark, and every solar panel on it is dead weight. The factories that matter run on hole taps now.'], [4.2, 'The orange dwarfs.'], [5.1, 'The red dwarfs last: they burned slow for trillions of years, but they go out too.'], [6, 'No star shines anywhere. Only the Maw\'s disk still glows, thinner every aeon.']];
  let li = 0, lastA = a0;
  for (;;) {
    if (stop) return;
    const k = Math.min(1, (performance.now() - t0) / MS), a = a0 + (A1 - a0) * k;
    // the lantern goes up through the first aeons, and banks what the disk gives as it does
    const lt = Math.min(MEGA.lantern.n, Math.round(MEGA.lantern.n * Math.min(1, k / 0.45))); while (megaN('lantern', 'maw') < lt) megaArrive('lantern-cell', 'maw');
    F.t0 = G.time - a * FADE.aeon;
    G.mega.bank = Math.min(1, G.mega.bank + (a - lastA) * FADE.aeon * megaFrac('lantern', 'maw') * diskLevel() / LANTERN.fill * 1.35); lastA = a;
    if (k > 0.3 && k < 0.5) { GV.cx += (STAR.home.x - GV.cx) * 0.05; GV.cy += (STAR.home.y - GV.cy) * 0.05; GV.zoom += (13 - GV.zoom) * 0.05; }
    else if (k >= 0.6) { GV.cx += (STAR.maw.x - GV.cx) * 0.03; GV.cy += (STAR.maw.y - GV.cy) * 0.03; GV.zoom += (11 - GV.zoom) * 0.03; }
    if (li < lines.length && a >= lines[li][0]) { say(lines[li][1]); li++; }
    else if (performance.now() % 3000 < 160 && li > 0 && a - lines[li - 1][0] > 0.35) say(`Aeon ${Math.floor(a) + 1}: ${starsShining().toLocaleString()} stars left. Lantern ${Math.round(megaFrac('lantern', 'maw') * 100)}% built, bank ${Math.round(G.mega.bank * 100)}% full. The disk: ${Math.round(diskLevel() * 100)}%.`);
    if (k >= 1) break; await sleep(160);
  }
  G.mega.bank = Math.max(G.mega.bank, 0.999); for (let i = 0; i < 400 && !stop && !G.mega.ended; i++) { G.mega.bank = 1; tickMega(); await sleep(20); }
  say('The Lantern is full. The last joule is banked.'); await sleep(4000);
  K.space.close();
  showEnding(); await sleep(14000);
  const ov = document.getElementById('ending'); if (ov) { ov.style.opacity = 0; await sleep(700); ov.style.display = 'none'; }
}
// Wildseeds and wild swarms: the galaxy fills by itself, hours of it in under a minute, on the map
async function wildScene() {
  const ease = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const GV = K.space.gal, kNow = () => ((Math.log10(Math.max(1, G.power.smooth + sphereWatts())) - 6) / 10).toFixed(2);
  G.tech.done.wildseeds = true;
  K.space.galaxy('home'); GV.sel = null; GV.zoom = 10; GV.cx = 0; GV.cy = 0; await sleep(800);
  say(`Wildseeds. Every settled star now builds seed ships of its own once it has rooted, and sends them to the nearest free stars. Nobody has to launch them. The galaxy has about ${galaxyStarCount().toLocaleString()} stars.`); await sleep(7500);
  const total = 14 * 3600, MS = 50000, t0 = performance.now(), z0 = GV.zoom, z1 = 0.42;
  let done = 0, swarm = false, said = 0;
  for (;;) {
    if (stop) return;
    const k = Math.min(1, (performance.now() - t0) / MS), want = total * k;
    if (want > done) { galaxyLeap(want - done, 10); done = want; }
    if (!swarm && k > 0.3) { swarm = true; G.tech.done['wild-swarms'] = true; say('Wild swarms. Every settled star builds its own collectors too, and closes a sphere around itself.'); said = performance.now() + 5000; }
    GV.zoom = z0 * Math.pow(z1 / z0, ease(k)); GV.cx = GAL.cx * 0.3 * ease(k); GV.cy = GAL.cy * 0.3 * ease(k);
    if (performance.now() > said) { const c = galaxyCounts(); say(`Time-lapse, millennia: ${c.settled.toLocaleString()} stars settled, ${c.wild.toLocaleString()} seeds in flight, ${c.spheres.toLocaleString()} spheres. K ${kNow()}.`); said = performance.now() + 600; }
    if (k >= 1) break; await sleep(120);
  }
  const c = galaxyCounts();
  say(`${c.settled.toLocaleString()} stars. Only the world you stand on runs in full: every other base keeps its books, what it made, ate and launched each second, and carries on from them while nobody watches.`); await sleep(9000);
  if (c.lost) { say(`${c.lost.toLocaleString()} seeds were shot down on the way: some peoples out there are far ahead of a seed. The frontier flows around them.`); await sleep(6000); }
}
async function wildAlone() { // the wildseeds time-lapse by itself, for tests
  stop = false; K.startGame(false); ui.demo = true; newGame(20261205);
  for (const t of TECHS) if (!['wildseeds', 'wild-swarms', 'stellar-engineering', 'thinking-shells', 'ringworlds', 'black-hole-engineering', 'hole-taps', 'last-lantern', 'self-improvement'].includes(t.id)) G.tech.done[t.id] = true;
  G.age = AGES.findIndex(a => a.id === 'galactic'); G.dyson.swarm = SPHERE.collectors;
  for (const s of seedTargets('home').slice(0, 4)) settle(s.id);
  await wildScene(); ui.demo = false; $('cap').style.display = 'none'; // the map stays open to explore
}
// #galaxy-demo in the address opens straight into the wildseeds time-lapse
if (/galaxy-demo/.test(location.hash)) setTimeout(() => wildAlone().catch(e => console.error(e)), 600);
async function beyondAlone() { // the megaprojects scene by itself, for tests: a galaxy fast-forwarded to the edge of Beyond
  stop = false; K.startGame(false); ui.demo = true; newGame(20261205);
  for (const t of TECHS) if (!['stellar-engineering', 'thinking-shells', 'ringworlds', 'black-hole-engineering', 'hole-taps', 'last-lantern', 'self-improvement'].includes(t.id)) G.tech.done[t.id] = true;
  G.age = AGES.findIndex(a => a.id === 'galactic'); G.dyson.swarm = SPHERE.collectors; G.dyson.asteroids = SPHERE.belt; G.dyson.planets = ['ashen', 'velm', 'gorr', 'nix'];
  for (const s of seedTargets('home').slice(0, 4)) settle(s.id);
  const sp = STARS.find(s => !s.home && settled(s.id)); G.galaxy.spheres[sp.id] = GALAXY.starSphere; tickGalaxySecond(0);
  const HP = G.planet, cx = HP.W >> 1, cy = HP.H >> 1;
  for (const [dx, dy] of [[20, -20], [20, 0], [20, 20]]) { const s = ring(cx + dx, cy + dy, 12, (x, y) => rectOK(HP, x - 1, y - 1, 7, 7)); if (s) { clearRect(HP, s[0], s[1], 5, 5); HP.place('rocket-silo', s[0], s[1], 0); } }
  rebuildAll();
  await beyondScene(); ui.demo = false; $('cap').style.display = 'none';
}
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
  const vey = foundRival(G.worlds[0], R(55, -30)); if (vey) { vey.hold = true; vey.ind = 400; vey.age = 1; vey.claim = 18; for (let i = 0; i < 3; i++) rivalBuild(vey, 'rival-outpost', 13); for (let i = 0; i < 4; i++) rivalBuild(vey, 'rival-tower', 8); for (let i = 0; i < 3; i++) rivalBuild(vey, 'rival-works', 8); rivalWalls(vey, 40); }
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
  await sleep(600);
  // the clean path, from the start: water wheels on the shore and a nursery replanting the cleared land
  G.tech.done['water-wheels'] = G.tech.done.forestry = true;
  say('A clean path from the start: three water wheels on the lake shore. 100 kW each, no fuel, no smoke.');
  await many([['water-wheel', ...R(30, 3), 0], ['water-wheel', ...R(32, 3), 0], ['water-wheel', ...R(34, 3), 0], ['pole', ...R(28, 4)], ['pole', ...R(33, 4)]], 160);
  ui.zoomTo = 0.7;
  say('And a tree nursery west of the works. Every forest I clear stops soaking up smoke; the nursery plants it back.');
  { const ns = ring(...R(-12, 22), 6, (x, y) => P.canPlace('tree-nursery', x, y, 0)); if (ns) { at(...ns); put('tree-nursery', ...ns); await warp(4, 30); } else fails++; }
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
    while (!stop && !G.tech.done[id] && performance.now() - t0 < 20000) { feed(); await sleep(120); }
    if (!G.tech.done[id] && !stop) { G.tech.done[id] = true; G.tech.cur = null; } // the time-lapse covers what the labs had left
    ui.warp = 0; await sleep(Math.max(900, 3200 - (performance.now() - t0)));
  }
  // ---- people: a village for the miners, fed from its own farms ----
  ui.zoomTo = 0.75;
  say('People. Housing research gives me cottages, farms and market halls. Miners will live right beside the iron drills.');
  const homes = [], markets = [];
  { const L = []; for (const y of [15, 18, 21, 24, 27, 30]) for (const x of [-8, -5]) L.push(['cottage', ...R(x, y)]);
    for (const [t, x, y] of L) { at(x, y); const c = put(t, x, y); if (c) homes.push(c); else fails++; await step(120); } }
  say('Two farms to the west. Grain goes into a furnace, bread comes out, and inserters fill a market hall.');
  for (const y0 of [16, 24]) {
    await many([['farm', ...R(-25, y0)], ['inserter', ...R(-21, y0 + 1), 1], ['electric-furnace', ...R(-20, y0)], ['inserter', ...R(-17, y0 + 1), 1]], 160);
    at(...R(-16, y0)); const m = put('market-hall', ...R(-16, y0)); if (m) markets.push(m); else fails++; await step(200);
  }
  await many(poles([[-21, 15], [-17, 15], [-17, 20], [-21, 23], [-17, 23], [-11, 13], [-4, 13]].map(([x, y]) => R(x, y))), 60);
  for (const m of markets) stock(m, 'bread', 300);
  // the time-lapse covers the harvests the camera skips
  const pplFeed = setInterval(() => { if (stop) return clearInterval(pplFeed); for (const m of markets) if (G.worlds[0].layers[0].ents.has(m.id)) stock(m, 'bread', 200); for (const w of G.worlds) for (const h of homesOf(w)) if (h.k === 'hub') stock(h, 'meal-pack', 100); }, 1500);
  say('A market hall hands food out to every home within 12 tiles. And a tavern, because a content village works harder.');
  await many([['tavern', ...R(-11, 28)]], 200);
  say('Time-lapse: people move in. Fed and content, they lend speed to the drills and furnaces within reach of their homes.'); ui.look = [...R(-8, 23)]; ui.zoomTo = 0.9; await warp(6, 40);
  { const c = homes.find(h => G.planet.ents.has(h.id)); if (c) { K.openWin('ent', c); await sleep(5500); K.closeWin(); } }
  say(`${Math.floor(popOf(G.worlds[0]))} people on Ember, morale ${Math.round(moraleOf(G.worlds[0]).morale)}. Smoke from burner drills, stone furnaces and boilers would spoil it, so the village sits upwind of the boilers.`); await sleep(5000);
  ui.zoomTo = 0.7;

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
  G.tech.done['oil-wells'] = true; // Oil prospecting, folded into the same time-lapse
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
  G.tech.done.locomotives = true; // Freight trains, folded into the same time-lapse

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
  // ---- semaphores: a passing loop so two trains share the line ----
  await research('rail-semaphores', 'Time-lapse: Rail semaphores. One train can\'t carry enough coal, and a second one on the same track would collide.');
  ui.zoomTo = 0.6;
  say('A passing loop halfway along: a second track beside the main line, joined at both ends.');
  await lay('rail', ...R(-20, 62), ...R(-20, 63), 0, 60); await lay('rail', ...R(-19, 63), ...R(-5, 63), 0, 40); await lay('rail', ...R(-4, 63), ...R(-4, 62), 0, 60);
  say('Semaphores at each end of both tracks cut the line into blocks. A train only rolls into a block that no other train holds.');
  await many([['semaphore', ...R(-17, 60), 2], ['semaphore', ...R(-7, 60), 2], ['semaphore', ...R(-17, 64), 0], ['semaphore', ...R(-7, 64), 0]], 450);
  rebuildAll();
  { // the second train starts on a free stretch of main line, away from the first
    // a stretch whose whole block is empty, so the semaphores keep the two apart from the start
    const RB = railBlocks(P), occ = blockOcc(P, RB);
    // send it the opposite way to the first, so they meet on the single track
    const t1 = trains[0]; if (t1 && t1.state === 'stopped') t1.waitT = TRAIN.maxWait + 1; // the first train sets off now
    const goWest = !t1 || (t1.state === 'stopped' ? (t1.stop + 1) % 2 : t1.stop) === 1;
    const spots = (goWest ? [[2, 61, 3, 0], [-30, 61, 1, 1]] : [[-30, 61, 1, 1], [2, 61, 3, 0]]).map(([x, y, d, st]) => [...R(x, y), d, st]);
    const free = spots.find(([x, y]) => !occ.has(RB.block.get(x + ',' + y)));
    const t2 = free && placeTrain(P, free[0], free[1], free[2], 3); if (t2) { trains.push(t2); t2.fuel = { item: 'coal', n: 50 }; t2.stop = free[3]; } else fails++;
  }
  say('A second coal train on the same line. Watch them meet: one waits in the loop while the other goes by.');
  // follow the trains until they pass each other in the loop (or time runs out)
  { const t0 = performance.now(); let saidLoop = false; ui.warp = 2; ui.zoomTo = 0.8; ui.look = [...R(-12, 62)];
    while (!stop && performance.now() - t0 < 16000) { const lp = trains.find(t => t.trail[0][1] === R(0, 63)[1]); const mid = trains.length > 1 ? [Math.max(R(-24, 0)[0], Math.min(R(0, 0)[0], (trains[0].trail[0][0] + trains[1].trail[0][0]) / 2 + 0.5)), R(0, 62)[1]] : [...R(-12, 62)]; ui.look = lp ? [Math.max(R(-24, 0)[0], Math.min(R(0, 0)[0], lp.trail[0][0] + 0.5)), lp.trail[0][1] - 1] : mid; if (lp && !saidLoop && performance.now() - t0 > 2200) { saidLoop = true; say('One train takes the loop and waits at the far semaphore; the other passes on the main line.'); } await sleep(120); }
    ui.warp = 0; }
  // ---- signal wires at the works station ----
  await research('signal-wiring', 'Time-lapse: Signal wiring. Stations, chests and inserters can talk.');
  ui.zoomTo = 0.9; ui.look = [...R(9, 61)];
  say('A signal lamp by the works station, wired to it. The station sends T = 1 while a train stands there, so the lamp lights.');
  const lampS = put('signal-lamp', ...R(12, 62)); await step(500);
  const stW = P.entAt(...R(10, 62)), chestW = P.entAt(...R(9, 59)), insW = P.entAt(...R(9, 60));
  if (lampS && stW) { wireToggle(P, stW, 0, lampS, 0, true); lampS.cond = { a: 'sig-t', op: '>', b: 0 }; K.sfx('place'); }
  await step(800);
  say('The unloading inserter is wired to its chest: it only works while the chest holds under 1,500 coal, so the chest never jams.');
  if (chestW && insW) { wireToggle(P, chestW, 0, insW, 0, true); insW.cond = { a: 'coal', op: '<', b: 1500 }; K.sfx('place'); }
  await step(800);
  say('A comparator reads the chest: when coal drops under 200 it sends A, and a second lamp warns that the works is running short.');
  const cmpW = put('comparator', ...R(12, 58), 0), lampL = put('signal-lamp', ...R(12, 56));
  if (cmpW && chestW && lampL) { wireToggle(P, chestW, 0, cmpW, 0, true); wireToggle(P, cmpW, 1, lampL, 0, true); cmpW.cond = { a: 'coal', op: '<', b: 200 }; cmpW.sigOut = 'sig-a'; K.sfx('place'); }
  ui.look = [...R(10, 60)]; await warp(8, 8);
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

  // ---- the village becomes a town ----
  G.tech.done['row-houses'] = G.tech.done['tower-blocks'] = true;
  say('The village becomes a town: two tower blocks of 120 people each, and a broadcast tower that cheers every home within 20 tiles.'); ui.zoomTo = 0.7;
  await many([['pole', ...R(0, 28)], ['pole', ...R(-2, 33)], ['pole', ...R(-9, 33)], ['tower-block', ...R(-8, 34)], ['tower-block', ...R(-4, 34)], ['broadcast-tower', ...R(-11, 34)]], 200);
  ui.look = [...R(-6, 30)]; await warp(5, 40); ui.look = null;
  say(`${Math.floor(popOf(G.worlds[0]))} people now. Tower blocks reach machines 14 tiles away, so the iron drills and furnaces run faster.`); await sleep(4500);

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
  // strip mining: a shortcut with a cost that stays in the ground
  await research('strip-mining', 'Time-lapse: Strip mining. A shortcut: the electric drills dig twice as fast.');
  ui.look = [...R(10, 19)]; ui.zoomTo = 0.7;
  say('Twice the ore. But the pits spread, and the ground around the drills turns barren.'); await warp(5, 60);
  K.openWin('climate');
  say('The climate panel lists every shortcut I have taken, what each one buys, what it costs, and the clean path around it. Each one switches per planet.'); await sleep(6000);
  K.closeWin();
  ui.look = [...R(40, 30)]; ui.zoomTo = 0.45;
  W0.climate = 58;
  say('All those hours of coal smoke have a cost. Climate damage on Ember is at 58%, and the weather is turning.'); await sleep(4500);
  let before = snapshot();
  startStorm(W0, 'lightning');
  ui.warp = 6; await sleep(4500); ui.warp = 0;
  endStorm(W0); W0.wx.next = 1e12;
  const hit = before.filter(o => !P.ents.has(o.id)).length, sunk = G.stats.sinkholes || 0;
  say(`A lightning storm. ${hit} building${hit === 1 ? '' : 's'} gone${sunk ? `, ${sunk} of them swallowed by sinkholes in the barren ground of the strip mines` : ''}. Rockets could not have flown through it either.`); await sleep(4500);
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
  await research('land-reclamation', 'Time-lapse: Land reclamation, the clean path around strip mining.');
  setShortcut('strip-mining', false, 'home');
  ui.look = [...R(10, 12)]; ui.zoomTo = 0.6;
  say('I switch strip mining off on Ember. Two land reclaimers heal the barren ground around the iron field and plant trees on it.');
  for (const [rx, ry] of [[-4, 16], [9, 25]]) {
    const spot = ring(...R(rx, ry), 4, (x, y) => P.canPlace('reclaimer', x, y, 0)); if (!spot) { fails++; continue; }
    at(...spot); const rc = put('reclaimer', ...spot); await step(250); rebuildAll();
    if (rc && rc.net < 0) { const pp = ring(spot[0] + 1, spot[1] + 1, 3, (x, y) => P.canPlace('pole', x, y, 0)); if (pp) put('pole', ...pp); rebuildAll(); }
  }
  ui.look = [...R(8, 19)]; await warp(6, 25);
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
    raid(vey); raid(vey); for (const u of G.units) if (u.side === 'rival') u.hp = u.max = 45;
    say('Their raiders come over the hill. The towers open up.');
    { const t0 = performance.now(); ui.warp = 3; while (!stop && performance.now() - t0 < 12000 && G.units.some(u => u.side === 'rival')) { for (const t of towers) if (P.ents.has(t.id)) t.inv.rounds = 200; await sleep(150); } ui.warp = 0; }
    say(vey.score < -10 ? `The raid breaks on the wall, but not before it burns some of ours. War score ${Math.round(vey.score)}.` : `The raid breaks on the wall. War score ${Math.round(vey.score)}.`); await sleep(3000);
    const bks = []; for (const x of [46, 62]) { const s = ring(...R(x, -6), 5, (a, b) => P.canPlace('barracks', a, b, 0)); if (!s) { fails++; continue; } at(...s); const b = put('barracks', ...s); if (b) bks.push(b); await step(300); }
    say('Two barracks train motor columns from rifle rounds, iron and engines.');
    for (const b of bks) { b.garrison = 10; }
    await warp(2, 10); rivalDo('home', 'attack'); for (const u of G.units) if (u.side === 'you') { u.hp = u.max = 450; u.dmg = Math.max(u.dmg, 45); }
    say('Twenty columns roll north into the land of the Vey.'); ui.look = [vey.hx + 2.5, vey.hy + 8];
    { const t0 = performance.now(); ui.warp = 4; while (!stop && !vey.surrender && performance.now() - t0 < 25000) { ui.look = (() => { const us = G.units.filter(u => u.side === 'you'); if (!us.length) return [vey.hx + 2.5, vey.hy + 4]; return [us.reduce((a, u) => a + u.x, 0) / us.length, us.reduce((a, u) => a + u.y, 0) / us.length]; })(); if (!G.units.some(u => u.side === 'you')) { for (const b of bks) b.garrison = 10; rivalDo('home', 'attack'); for (const u of G.units) if (u.side === 'you') { u.hp = u.max = 450; u.dmg = Math.max(u.dmg, 45); } } await sleep(200); } ui.warp = 0; }
    if (!vey.surrender) warScore(vey, 100);
    ui.look = [vey.hx + 2.5, vey.hy + 3];
    say('The Vey surrender. I could wipe them out. Instead I assimilate them: their foundries and their scholars become ours.'); await sleep(5000);
    rivalDo('home', 'assimilate'); await sleep(1500);
    if (rivalHall(vey)) say(`${(rivalHall(vey).pop || rivalPeople(vey)).toLocaleString()} Vey keep their town and join our workforce: their workers speed up our machines within ${PEOPLE.hallReach} tiles of their capital.`), await sleep(5000);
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
  await research('clean-engines', 'Time-lapse: Clean engines. A thousand launches will not cook the sky.');
  ui.look = [...R(145, 44)]; ui.zoomTo = 0.8;
  await buildRockets([silo], 'the colony rocket');
  say('Now the payload. I craft a colony pod: drills, solar panels, assemblers and processors packed for another world.');
  G.player.x = OX + 145.5; G.player.y = OY + 49.5; ui.look = null;
  Object.assign(G.inv, { 'steel-plate': Math.max(G.inv['steel-plate'] || 0, 20), processor: 10, 'electric-drill': 4, 'solar-panel': 4, assembler: 2 });
  craft('colony-pod', 1); ui.warp = 4; await sleep(5000); ui.warp = 0;
  if (G.inv['colony-pod']) { insert(silo, 'colony-pod'); invTake(G.inv, 'colony-pod'); } else silo.payload = 'colony-pod';
  { const w0 = G.worlds[0], n = Math.floor(popOf(w0)); if (n < PEOPLE.colonists + 5) { const tb = homesOf(w0).find(h => h.k === 'house'); if (tb) tb.pop = Math.min(homeCap(tb), (tb.pop || 0) + PEOPLE.colonists + 5 - n); }
    say(`A colony needs people too. ${PEOPLE.colonists} of Ember's ${Math.floor(popOf(w0))} volunteer and board with the pod.`); await sleep(4500); }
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
  say(`Twenty colonists live in the hub for now. The pod packed bread and two farms; Velm's cold soil gives ${Math.round((PEOPLE.yield.velm) * 100)}% of an Ember harvest.`); await sleep(5000);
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
  // ---- Velm has people too ----
  const ilu = G.rivals.velm;
  if (ilu && !stop) {
    ilu.hold = true; growRival(ilu, 2, 4, 5, 5, 44); ilu.contact = true; ilu.met = G.time;
    ui.look = [ilu.hx + 2.5, ilu.hy + 2.5]; ui.zoomTo = 0.42;
    say(`Velm is not empty. The Ilu got here first, by a few thousand years: they are in the ${AGES[ilu.age].name} already, ahead of where we were when we landed.`); await sleep(6500);
    say('A walled capital, works pouring smoke, watchtowers on every rise. Their scouts watched our pod come down.'); await sleep(5500);
    ilu.rel = 10; rivalDo('velm', 'pact'); say('I send traders before soldiers. A pact, for now.'); await sleep(4000);
    ui.look = null; ui.zoomTo = 0.8;
  }
  // ---- the long game: years of time-lapse to the Dyson sphere ----
  say('Time-lapse: from here on, years instead of hours.'); await sleep(3000);
  travel('home'); while (!stop && G.flight) await sleep(100); await sleep(800);
  const home = G.worlds[0].layers[0];
  const doneUpTo = n => { G.stats.launches = Math.max(G.stats.launches || 0, n); for (const t of TECHS) if ((t.launches || 0) <= n && t.id !== 'planet-breaking' && t.id !== 'dyson-swarm') G.tech.done[t.id] = true; };
  for (const [n, txt] of [[16, 'Reusable rockets: a launch now needs 25 parts, then 10.'], [64, 'Colonies on Gorr for tungsten, Nix for ice, Ashen for copper. Cargo rockets trade between them.'], [256, 'Mining ships and the orbital yard.'], [1024, 'The swarm can begin.']]) {
    doneUpTo(n);
    if (n === 64) { for (const pid of ['gorr', 'nix', 'ashen']) if (!worldOf(pid)) { const w = makeWorld(pid, seedFor(pid)); const [x, y] = landingSite(w.layers[0]); w.land = { x, y }; w.layers[0].place('colony-hub', x, y, 0); } traitState().erupt.ashen = { next: 1e12, warned: false, vent: 0 }; }
    say(`${n.toLocaleString()} launches. ${txt}`); await sleep(3200);
  }
  rebuildAll();
  // ---- the Dravani of Gorr do not want us there ----
  const drv = G.rivals.gorr || (worldOf('gorr') && foundRival(worldOf('gorr')));
  if (drv && !stop && !travel('gorr')) {
    while (!stop && G.flight) await sleep(100); await sleep(600);
    const GP = G.planet, gw = worldOf('gorr'), L = gw.land;
    drv.hold = true; growRival(drv, 2, 4, 5, 6, 44); drv.contact = true; drv.met = G.time;
    say('Gorr is rich in tungsten, and the Dravani have held it for centuries. They want our colony gone.'); ui.look = [drv.hx + 2.5, drv.hy + 2.5]; ui.zoomTo = 0.45; await sleep(5500);
    ui.look = [L.x + 1.5, L.y + 1.5]; ui.zoomTo = 0.55;
    say('Gun towers and a wall go up around the colony hub before they come.');
    const gt = [];
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, s = ring(Math.round(L.x + 1 + Math.cos(a) * 8), Math.round(L.y + 1 + Math.sin(a) * 8), 3, (x, y) => GP.canPlace('gun-tower', x, y, 0)); if (!s) continue; at(...s); const t = put('gun-tower', ...s); if (t) { t.inv.rounds = 200; gt.push(t); } await step(150); }
    for (let k = 0; k < 70; k++) { const a = k / 70 * 6.283, x = Math.floor(L.x + 1.5 + Math.cos(a) * 11), y = Math.floor(L.y + 1.5 + Math.sin(a) * 11); if (GP.canPlace('stone-wall', x, y, 0)) { put('stone-wall', x, y); if (k % 4 === 0) await step(20); } }
    rebuildAll();
    drv.rel = -80; declareWar(drv, 'them'); drv.score = 0; drv.raids = 4;
    const ammo = () => { for (const t of gt) if (GP.ents.has(t.id)) t.inv.rounds = 200; };
    raid(drv); for (const u of G.units) if (u.w === 'gorr' && u.side === 'rival') { u.hp = u.max = 150; }
    const nr = G.units.filter(u => u.w === 'gorr' && u.side === 'rival').length;
    say(`War. ${nr} Dravani tanks roll out of their gates in three columns.`); await sleep(1500);
    await battle(22000, 'rival', ammo);
    const lost = gt.filter(t => !GP.ents.has(t.id)).length;
    say(`The columns break on the wall${lost ? `, but ${lost} tower${lost > 1 ? 's' : ''} burned` : ''}. War score ${Math.round(drv.score)}.`); await sleep(4000);
    say('Our answer: combat drones from the orbital yard, forty of them.');
    squad(40, L.x - 3, L.y - 6, 'drone', 220, 40);
    await battle(30000, 'you', () => { if (drv.surrender) G.units.filter(u => u.side === 'you' && u.w === 'gorr').forEach(u => { u.dead = true; }); });
    if (!drv.surrender && drv.state === 'war') warScore(drv, 100);
    ui.look = [drv.hx + 2.5, drv.hy + 2.5];
    say('The Dravani surrender. This time I do not take them in: they would never stop. I raze them, and Gorr is ours alone.'); await sleep(5500);
    rivalDo('gorr', 'raze'); await sleep(2500);
    say('That is the other ending a war can have. It is not the one I like.'); await sleep(3500);
    travel('home'); while (!stop && G.flight) await sleep(100); await sleep(600);
    G.units = G.units.filter(u => u.w !== 'gorr');
  }
  rebuildAll();
  if (!stop) await strangeWorlds();
  rebuildAll();
  // ---- an orbital platform: a factory that never touches the ground ----
  if (!stop && silos[0]) {
    G.tech.done['orbital-platforms'] = G.tech.done['platform-thrusters'] = true;
    const ks = silos[0]; ui.look = [ks.x + 2.5, ks.y + 2.5]; ui.zoomTo = 0.55;
    say('Next, a factory that never touches the ground. A platform keel goes into the first silo: a deck, a helm and a rock snare, folded small.');
    ks.parts = partsNeeded(); ks.payload = 'platform-keel'; await sleep(4500);
    const why = launchOrbit(ks); if (why) console.warn('demo: keel', why);
    const n0 = G.plats.length; for (let t = 0; t < 120 && !stop && G.plats.length === n0; t++) await sleep(100); await sleep(1200);
    const pl = G.plats[G.plats.length - 1];
    if (pl && !travel(pl.id)) {
      say(`In orbit the keel unfolds over Ember: the platform ${PLANET[pl.id].name}. I take the shuttle up.`);
      while (!stop && G.flight) await sleep(100); await sleep(600);
      const PP = G.planet, c = PP.W >> 1, pw = worldOf(pl.id); ui.look = [c, c]; ui.zoomTo = 0.62;
      say('No ground up here: no ore, no water, no air. Just a deck, and sunlight that never sets.'); await sleep(5000);
      say('Hull plates grow the deck a strip at a time. Every plate adds mass, so a big platform flies slower.');
      const plate = async (xs, dir) => { for (const x of xs) { for (let y = c - 6; y < c + 6; y++) if (!tileWhy(PP, 'hull-plate', x, y)) tileLay(PP, 'hull-plate', x, y); at(x, c); K.sfx('place'); await step(160); } };
      await plate([c - 7, c - 8, c - 9, c - 10, c - 11, c - 12]); await plate([c + 6, c + 7, c + 8, c + 9, c + 10, c + 11]);
      ui.look = [c - 8, c]; ui.zoomTo = 0.8;
      await many([['solar-panel', c - 12, c - 6], ['solar-panel', c - 9, c - 6], ['solar-panel', c - 12, c - 3], ['solar-panel', c - 9, c - 3], ['pole', c - 6, c - 1], ['pole', c - 10, c]], 220);
      say('Solar panels give 25% more up here, day and night. Rock snares net the rock that drifts past: over Ember, mostly metal and carbon.');
      await many([['rock-snare', c - 12, c + 1], ['rock-snare', c - 9, c + 1], ['assembler', c - 5, c + 2]], 300);
      const asm = PP.entAt(c - 5, c + 2); if (asm) { asm.recipe = 'crush-metal'; asm.inv['metal-rock'] = 6; }
      rebuildAll(); await warp(6, 6);
      const caught = () => [...PP.ents.values()].filter(e => e.k === 'snare').reduce((s, e) => s + Object.values(e.inv || {}).reduce((a, b) => a + b, 0), 0);
      for (let t = 0; t < 12 && !stop && caught() < 2; t++) await warp(0.5, 6);
      say(`${caught()} rocks caught already. An assembler crushes metal rock into iron ore: a mine with no ground under it.`); await sleep(5000);
      ui.look = [c + 8, c]; ui.zoomTo = 0.7;
      say('Now the engines. Two thrusters on rocket fuel, two rock deflectors, more panels, and a drop chute.');
      await many([['solar-panel', c + 9, c - 6], ['solar-panel', c + 9, c - 3], ['deflector', c + 6, c - 6], ['deflector', c + 6, c - 2], ['pole', c + 4, c - 1], ['pole', c + 8, c - 1], ['thruster', c + 6, c + 2], ['thruster', c + 9, c + 2], ['drop-chute', c + 3, c + 2]], 260);
      for (const e of PP.ents.values()) if (e.k === 'thruster') e.fuel = { item: 'rocket-fuel', n: 20 };
      rebuildAll(); ui.look = [c, c]; ui.zoomTo = 0.55;
      const shot0 = G.stats.rocksShot || 0, hit0 = G.stats.rockHits || 0;
      platFly(pl, 'belt');
      say('Off to the asteroid belt. Out here rocks come straight at the deck: the red marks show where they will land, and the deflectors shoot them down.');
      for (let t = 0; t < 40 && !stop && !pl.at; t++) { ui.warp = 4; await sleep(500); } ui.warp = 0;
      const shot = (G.stats.rocksShot || 0) - shot0, hit = (G.stats.rockHits || 0) - hit0;
      say(`Over the belt. ${shot} rock${shot === 1 ? '' : 's'} shot down on the way${hit ? `, ${hit} got through` : ', none got through'}. Snares here catch a rock every 4 seconds.`); await warp(6, 4);
      // the catch goes down to Gorr, where the colony has a landing pad
      const gw = worldOf('gorr');
      if (gw) {
        const GL = gw.layers[0], L = gw.land; if (![...GL.ents.values()].some(e => e.k === 'pad')) { const s = ring(L.x + 6, L.y, 8, (x, y) => GL.canPlace('landing-pad', x, y, 0)); if (s) GL.place('landing-pad', ...s, 0); }
        const ch = [...PP.ents.values()].find(e => e.k === 'chute'); if (ch) { ch.inv = {}; for (const e of PP.ents.values()) if (e.k === 'snare') { for (const k in e.inv) invAdd(ch.inv, k, e.inv[k]); e.inv = {}; } invAdd(ch.inv, 'metal-rock', 40); }
        say('The catch goes into the drop chute, and the platform sets course for Gorr.');
        platFly(pl, 'gorr');
        for (let t = 0; t < 40 && !stop && !pl.at; t++) { ui.warp = 4; await sleep(500); } ui.warp = 0;
        say('Over Gorr. The chute lets go: the rock falls to the landing pad of the colony below. No rocket needed to come down.');
        await warp(5, 3); await sleep(2500);
        platRoute(pl, ['home', 'belt', 'gorr'], true);
        say('A route: Ember, the belt, Gorr, and round again. Cargo rockets fill it over Ember, the snares fill it in the belt, the chute empties it over Gorr.'); await sleep(6000);
      }
      K.space.open(pl.id); say(`${PLANET[pl.id].name} in the system view, on its way round.`); await sleep(6000); K.space.close();
      travel('home'); while (!stop && G.flight) await sleep(100); await sleep(600);
    }
  }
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
  G.tech.done['shielded-breaking'] = true; for (const w of G.worlds) setShortcut('planet-breaking', false, w.id);
  say('Breaking a planet fast throws debris storms over every world. With Shielded breaking each breaker works inside a debris shield, at half the speed. I shield them all.'); await sleep(5500);
  for (const pid of ['ashen', 'velm', 'gorr', 'nix']) {
    const w = worldOf(pid); if (!w || w.gone) continue;
    dismantle(w); say(`${PLANET[pid].name} is taken apart for the sphere.`); await sleep(3000);
  }
  for (let i = 0; i < 20 && !stop; i++) { tickProgram && tickProgram(); await sleep(100); }
  say(`The Dyson sphere is complete: ${Math.round(sphereDone() * 100)}% of the sun's light caught. The Galactic Age begins.`); await sleep(8000);
  K.space.close();
  // ---- the Galactic Age: star lifting, a seed ship to another star, and the spread ----
  if (!stop) {
    const HP = G.worlds[0].layers[0], GV = K.space.gal;
    const kNow = () => ((Math.log10(Math.max(1, G.power.smooth + sphereWatts())) - 6) / 10).toFixed(3);
    G.tech.done['star-lifting'] = true;
    say('Time-lapse: Star lifting. With the whole sun caught, the sphere can pull matter straight off it.'); await sleep(4500);
    const far = (x, y) => silos.every(sl => Math.hypot(sl.x - x, sl.y - y) > 14);
    const fs = ring(...R(120, 40), 50, (x, y) => far(x, y) && x > 8 && y > 8 && x + 14 < HP.W && y + 14 < HP.H && rectOK(HP, x, y, 5, 5));
    if (fs) {
      ui.look = [fs[0] + 2.5, fs[1] + 2.5]; ui.zoomTo = 0.7; await sleep(1200);
      at(fs[0] + 2, fs[1] + 6); const fg = put('star-forge', ...fs);
      say('A star-lifting forge. It runs on the sphere itself, so it needs no power lines: a beam of plasma comes down, and star matter comes out. No planet has it.');
      await warp(3, 8); await sleep(3500);
      if (fg) say(`${(fg.inv['star-matter'] || 0)} star matter already. Hydrogen, helium, and heavy elements from the core of a star.`); await sleep(4000);
    }
    G.tech.done['seed-ships'] = true;
    const sb = Object.entries(RECIPE['seed-ship'].in).map(([k, n]) => many_(k, n)).join(', ');
    say(`Time-lapse: Seed ships. Each one is ${sb}: a whole factory folded small, with drones to unfold it.`); await sleep(6500);
    const tg = seedTargets('home'), first = tg[0], sl0 = silos[0];
    if (first && sl0) {
      sl0.parts = partsNeeded(); sl0.payload = 'seed-ship';
      ui.look = [sl0.x + 2.5, sl0.y + 2.5]; ui.zoomTo = 0.8; await sleep(1000);
      const why = launchSeed(sl0, first.id); if (why) console.warn('demo: seed', why);
      say(`The first seed ship lifts off, bound for ${first.name}, a ${starKind(first).name.toLowerCase()} ${lyBetween(STAR.home, first).toFixed(1)} light-years away.`); await sleep(4500);
      K.space.galaxy('home'); GV.zoom = 26; await sleep(1500);
      const hurry = async (list, ms, label) => {
        const t0 = performance.now(), dur = list.map(f => f.eta - f.t0);
        for (;;) { if (stop) return; const k = Math.min(1, (performance.now() - t0) / ms); list.forEach((f, i) => { f.t0 = gT() - k * dur[i]; f.eta = f.t0 + dur[i]; }); if (label) say(label(k)); if (k >= 1) break; await sleep(150); }
        for (const f of list) f.eta = Math.min(f.eta, gT()); await sleep(400);
      };
      const f1 = G.galaxy.fleets.find(f => f.to === first.id);
      say(`Ten years a light-year: ${Math.round(f1.ly * 10)} years in flight. Ember keeps working while it crosses.`); await sleep(4500);
      await hurry([f1], 9000, k => `Time-lapse, decades: year ${Math.round(k * f1.ly * 10)} of ${Math.round(f1.ly * 10)}.`);
      await sleep(800); GV.sel = first.id;
      say(`The seed lands on ${PLANET[first.id].name}. ${PLANET[first.id].about.split('. ').slice(1).join('. ')}`); await sleep(6000);
      K.space.close();
      // ---- the engineer follows by courier ----
      const why2 = travel(first.id); if (why2) console.warn('demo: travel', why2);
      say('Couriers fold the trip into days: only people and plans ride them.');
      while (!stop && G.flight) await sleep(100); await sleep(800);
      const SW = worldOf(first.id), SP = SW.layers[0], L = SW.land, hub = SP.entAt(L.x + 1, L.y + 1);
      if (hub) { say('The seed unfolded into a hub packed with machines: drills, furnaces, solar panels, drones, and a rocket silo.'); K.openWin('ent', hub); await sleep(5000); K.closeWin(); }
      // a quick start: a solar field, drills on the nearest ore, and a silo out past the plume line
      const okAt = (x, y, w, h) => rectOK(SP, x, y, w, h);
      const sol = ring(L.x - 10, L.y + 6, 20, (x, y) => okAt(x, y, 9, 6));
      if (sol) { ui.look = [sol[0] + 4, sol[1] + 3]; for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { at(sol[0] + i * 3, sol[1] + j * 3); if (!put('solar-panel', sol[0] + i * 3, sol[1] + j * 3)) fails++; await step(250); } }
      let dr = null, bd = 1e9;
      for (let y = L.y - 22; y <= L.y + 22; y++) for (let x = L.x - 22; x <= L.x + 22; x++) { if (!SP.canPlace('electric-drill', x, y, 2) || !LAND(SP, x + 1, y + 3)) continue; let n = 0; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (SP.ore[SP.idx(x + i, y + j)]) n++; if (n < 8) continue; const d = Math.hypot(x - L.x, y - L.y); if (d < bd) { bd = d; dr = [x, y]; } }
      if (dr) { ui.look = [dr[0] + 1.5, dr[1] + 1.5]; at(dr[0] + 1, dr[1] - 1); put('electric-drill', dr[0], dr[1], 2); await step(300); put('chest', dr[0] + 1, dr[1] + 3); await step(300); }
      // poles from the hub to the field and the drill
      const chain = async (tx, ty) => { let ax = L.x + 1, ay = L.y + 1, guard = 0; while (Math.hypot(tx - ax, ty - ay) > 6 && guard++ < 10) { const k = 6 / Math.hypot(tx - ax, ty - ay); const q = ring(Math.round(ax + (tx - ax) * k), Math.round(ay + (ty - ay) * k), 2, (x, y) => SP.canPlace('pole', x, y, 0)); if (!q) break; put('pole', ...q); [ax, ay] = q; await step(200); } const q = ring(tx, ty, 2, (x, y) => SP.canPlace('pole', x, y, 0)); if (q) put('pole', ...q); };
      if (sol) await chain(sol[0] + 9, sol[1] + 2);
      if (dr) await chain(dr[0] + 3, dr[1] + 1);
      rebuildAll(); ui.warp = 6; await sleep(2500); ui.warp = 0;
      say(`Light here is ${Math.round(starSun(first.id) * 100)}% of home, so solar panels give that much. Every star has its own rules.`); await sleep(5000);
      // ---- the people of this star ----
      const rv = G.rivals[first.id];
      if (rv) {
        rv.contact = true; rv.met = G.time; rv.hold = true;
        ui.look = [rv.hx + 2.5, rv.hy + 2.5]; ui.zoomTo = 0.6;
        say(`We are not alone here either. ${rv.name.replace(/^the /, 'The ')} have lived on ${PLANET[first.id].name} all along, in their own ${AGES[rv.age].name}. Every star system has a civilization of its own.`); await sleep(7000);
        rv.rel = Math.max(rv.rel, 5); const pw = rivalDo(first.id, 'pact');
        say(pw ? `They keep their distance: ${pw}` : `We sign a non-aggression pact. This time, no war: there is a galaxy to share.`); await sleep(5500);
        rv.hold = false; ui.look = null; ui.zoomTo = 0.8;
      }
      // ---- centuries: seed ships leave from every settled star ----
      K.space.galaxy(first.id); GV.zoom = 13; await sleep(1200);
      say('Time-lapse, centuries. Every settled star builds silos and sends seed ships of its own.'); await sleep(4500);
      const launchWave = n => { const out = []; for (const s of STARS.filter(q => settled(q.id))) for (const t of seedTargets(s.id).slice(0, 2)) { if (out.length >= n) break; if (G.galaxy.fleets.some(f => f.to === t.id)) continue; const ly = lyBetween(s, t); const f = { from: s.id, to: t.id, t0: gT(), eta: gT() + ly * GALAXY.lyTime, ly: +ly.toFixed(2) }; G.galaxy.fleets.push(f); out.push(f); } return out; };
      const hostileWave = 1;
      for (let wave = 0; wave < 3 && !stop; wave++) {
        if (wave === hostileWave) {
          // one of the new stars belongs to people far ahead of its seed
          const hs = STARS.find(q => settled(q.id) && !q.home && !q.hole && q.id !== first.id);
          if (hs) K.space.close();
          if (hs && !travel(hs.id)) { while (!stop && G.flight) await sleep(100); await sleep(600); } // the seed's base unfolds as we land, and its people find us
          const hr = hs && G.rivals[hs.id];
          if (hr) {
            const HPl = G.planet, HL = worldOf(hs.id).land;
            hr.hold = true; growRival(hr, 3, 5, 6, 6, 48); hr.contact = true; hr.met = G.time;
            ui.look = [hr.hx + 2.5, hr.hy + 2.5]; ui.zoomTo = 0.4;
            say(`${hs.name} is different. ${hr.name.replace(/^the /, 'The ')} have been in the ${AGES[3].name} for centuries, and they see our seed as an invasion.`); await sleep(6000);
            const ht = []; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, s = ring(Math.round(HL.x + 1 + Math.cos(a) * 7), Math.round(HL.y + 1 + Math.sin(a) * 7), 3, (x, y) => HPl.canPlace('gun-tower', x, y, 0)); if (s) { const t = put('gun-tower', ...s); if (t) { t.inv.rounds = 200; ht.push(t); } } }
            rebuildAll(); ui.look = [HL.x + 1.5, HL.y + 1.5]; ui.zoomTo = 0.55;
            hr.rel = -90; declareWar(hr, 'them'); hr.raids = 5; raid(hr);
            for (const u of G.units) if (u.w === hs.id && u.side === 'rival') u.hp = u.max = 120;
            say(`A drone swarm comes over the horizon: ${G.units.filter(u => u.w === hs.id && u.side === 'rival').length} of them, straight at the seed base.`); await sleep(1200);
            await battle(18000, 'rival', () => { for (const t of ht) if (HPl.ents.has(t.id)) t.inv.rounds = 200; });
            say(`The seed base holds, barely. War score ${Math.round(hr.score)}. We bring our own swarm.`); await sleep(3500);
            squad(50, HL.x - 4, HL.y - 6, 'drone', 260, 60);
            await battle(30000, 'you', () => { if (hr.surrender) G.units.filter(u => u.side === 'you' && u.w === hs.id).forEach(u => { u.dead = true; }); });
            if (!hr.surrender && hr.state === 'war') warScore(hr, 100);
            ui.look = [hr.hx + 2.5, hr.hy + 2.5];
            rivalDo(hs.id, 'assimilate');
            say(`${hr.name.replace(/^the /, 'The ')} surrender, and join us. Their drone works and their science are ours now${hr.techs && hr.techs.length ? `: ${hr.techs.slice(0, 2).join(' and ')}` : ''}.`); await sleep(6000);
            G.units = G.units.filter(u => u.w !== hs.id);
            K.space.galaxy(hs.id); GV.zoom = 11; await sleep(1000);
          }
        }
        const fl = launchWave(wave === 0 ? 3 : 4); GV.zoom = Math.max(7, GV.zoom - 2);
        // the spheres grow behind them
        const sph = STARS.filter(q => settled(q.id) && !q.home).slice(0, wave + 1);
        await hurry(fl, 7000, k => { for (const q of sph) G.galaxy.spheres[q.id] = Math.max(G.galaxy.spheres[q.id] || 0, Math.round(GALAXY.starSphere * k)); return `Time-lapse: ${fl.length} seed ships in flight. ${STARS.filter(q => settled(q.id)).length} stars settled.`; });
        await sleep(1200);
      }
      const set = STARS.filter(q => settled(q.id)), nS = set.filter(q => starSphere(q.id) >= 1).length;
      const peoples = set.filter(q => !q.home).map(q => (G.rivals[q.id] || {}).name || (RIVAL_NAMES[q.id] || [])[0]).filter(Boolean).slice(0, 4);
      GV.sel = null;
      say(`${set.length} stars settled, ${nS} of them in a shell. ${peoples.length ? peoples.join(', ').replace(/^the /, 'The ') + ' and others share them with us.' : ''} K ${kNow()}.`); await sleep(8000);
      if (!stop) await wildScene();
      K.space.close();
      if (!stop) await beyondScene();
    }
  }
  say('That was the whole road, from one burner drill to the last joule. This time-lapse is not saved: start a new game from Menu to play it yourself.'); await sleep(7000);
  $('cap').style.display = 'none';
}
$('bDemo2').addEventListener('click', () => { K.sfx('place'); run2().catch(e => { console.error(e); ui.warp = 0; $('cap').style.display = 'none'; }); });
K.demo2 = run2; K.demoWorlds = strangeWorlds; K.demoBeyond = beyondAlone; K.demoWild = wildAlone; // the strange-worlds scene alone, for tests
$('bDemo').addEventListener('click', () => { K.sfx('place'); run().catch(e => { console.error(e); ui.warp = 0; $('cap').style.display = 'none'; }); });
}
