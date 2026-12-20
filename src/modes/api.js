// ============================================================
// Game actions for agents, in tile coordinates. The same calls back the
// mouse, touch, gamepad and demo controls (through ui.js), and are offered
// to AI agents through WebMCP when the browser supports it.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, { G, ui } = K;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// let the game run for ms: on real frames in the page, or as exact game ticks when a
// benchmark harness holds the clock (K.manualClock), so a run replays tick for tick
// (a replay's clock may hand back a promise, to play the step out on screen at its own pace)
// once the game is lost the clock stops (sim.js), so a loop waiting on game time would never end: stop it with the reason
const gameOverText = () => `the game is over: ${String(G.lost.name || 'the rival').replace(/^the /, 'The ')} won the war and absorbed your civilization at ${Math.round(G.lost.at)} s; no game time passes now`;
const advance = ms => { if (G.lost) throw new Error(gameOverText()); return K.manualClock ? Promise.resolve(K.manualClock(ms)) : sleep(ms); };
// distance from the engineer to the nearest tile of a building
// what fills the engineer's pockets, biggest stacks first (pockets hold PLAYER_SLOTS stacks)
function pocketsSay() {
  const st = Object.entries(G.inv).filter(([k, n]) => n > 0 && ITEMS[k]).map(([k, n]) => [k, n, Math.ceil(n / ITEMS[k].stack)]).sort((a, b) => b[2] - a[2]);
  return `your pockets are full: ${st.reduce((a, x) => a + x[2], 0)} of ${PLAYER_SLOTS} stacks. Most room goes to ` + st.slice(0, 4).map(([k, n, c]) => `${k} ${Math.floor(n)} (${c} stacks)`).join(', ') + '. kardashev_insert some into a chest, or kardashev_place what you carry, to make room.';
}
// "a" or "an" before a name
const an = n => (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n;
const reachTo = e => { const p = G.player, dx = Math.max(e.x - p.x, 0, p.x - (e.x + e.w)), dy = Math.max(e.y - p.y, 0, p.y - (e.y + e.h)); return Math.hypot(dx, dy); };
// a walking route around trees, rock, water and buildings: tile centres from here to x,y
function route(P, x, y) {
  const sx = Math.floor(G.player.x), sy = Math.floor(G.player.y), R = 90, W = 2 * R + 1;
  if (Math.abs(x - sx) > R || Math.abs(y - sy) > R) return null;
  const ok = (tx, ty) => P.inb(tx, ty) && walkable(P, tx + 0.5, ty + 0.5), key = (tx, ty) => (ty - sy + R) * W + (tx - sx + R);
  const from = new Map([[key(sx, sy), -1]]), q = [[sx, sy]];
  for (let i = 0; i < q.length && q.length < 40000; i++) {
    const [cx, cy] = q[i];
    if (cx === x && cy === y) { const path = []; let k = key(x, y); while (k !== -1) { path.push([k % W - R + sx, Math.floor(k / W) - R + sy]); k = from.get(k); } return path.reverse().slice(1); }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy, k = key(nx, ny);
      if (Math.abs(nx - sx) > R || Math.abs(ny - sy) > R || from.has(k) || !ok(nx, ny)) continue;
      from.set(k, key(cx, cy)); q.push([nx, ny]);
    }
  }
  return null;
}
const need = () => { if (!ui.started) K.startGame(false); };
const fail = msg => ({ ok: false, error: msg });
const layerOf = z => G.layers[-(z ?? G.player.z)];
const DIRN = { north: 0, east: 1, south: 2, west: 3, n: 0, e: 1, s: 2, w: 3 };
const dirOf = d => typeof d === 'number' ? d & 3 : DIRN[String(d || 'north').toLowerCase()] ?? 0;
const tileName = t => ['grass', 'dry grass', 'sand', 'water', 'deep water', 'sinkhole', 'rock', 'floor', 'empty space', 'deck'][t];
// What a hand craft lacks, in raw terms: walks the recipe down through intermediates the way craft() does
function craftShort(id, n) {
  const have = { ...G.inv }, short = {};
  const need = (item, k, depth) => {
    const got = Math.min(have[item] || 0, k); have[item] = (have[item] || 0) - got; k -= got; if (k <= 0) return;
    const r = depth < 6 && RECIPES.find(q => q.out[item] && !q.by && recipeUnlocked(q));
    if (!r) { short[item] = (short[item] || 0) + k; return; }
    const times = Math.ceil(k / r.out[item]);
    for (const [i, c] of Object.entries(r.in)) need(i, c * times, depth + 1);
  };
  const r = RECIPE[id]; if (!r) return '';
  for (const [i, c] of Object.entries(r.in)) need(i, c * n, 0);
  const miss = Object.entries(short).map(([k, v]) => `${v} ${k}`);
  return miss.length ? ': short of ' + miss.join(', ') : '';
}
// A fluid machine's pipe networks: any pipe touching any edge tile joins it. Each network holds one fluid;
// a machine fills an output into a network already holding it, else into an empty one it does not draw from.
function fluidPorts(e) {
  const r = e.recipe && RECIPE[e.recipe], fin = Object.keys((r && r.fin) || {}), fout = Object.keys((r && r.fout) || {});
  const wants = { boiler: ['water'], engine: ['steam'], reactor: ['water'] }[e.k] || fin;
  const makes = { boiler: ['steam'], pump: ['water'], well: ['crude'] }[e.k] || fout;
  const P = G.planet, at = n => { for (const [x, y] of edgeTiles(e)) { const o = P.entAt(x, y); if (o && o.fnet === n) return { x: o.x, y: o.y }; } return null; };
  const nets = (e.fnets || []).map(n => ({ fluid: n.fluid || 'empty', amount: Math.round(n.amt), capacity: n.cap, pipeAt: at(n) || undefined }));
  const out = { networks: nets, drawsFrom: wants, fillsInto: makes };
  const has = new Set((e.fnets || []).map(n => n.fluid).filter(Boolean)), missing = wants.filter(f => !has.has(f));
  if (missing.length) out.noNetworkWith = missing;
  const lacking = makes.filter(f => fluidRoom(e, f) <= 0);
  if (lacking.length) out.noRoomFor = lacking;
  out.how = 'A pipe touching any side tile joins this machine to that pipe network. Every fluid needs its own network: give each fluid it draws or makes a separate pipe network (pipes of different networks must not touch each other).';
  return out;
}
function entInfo(e) {
  const o = { type: e.type, x: e.x, y: e.y, w: e.w, h: e.h, dir: ['north', 'east', 'south', 'west'][e.dir], status: e.status || '' };
  { const st = e.status && K.statusText ? K.statusText(e.status) : ''; if (st && st !== e.status) o.statusText = st; }
  if (BUILD[e.type] && BUILD[e.type].fluid && e.fnets) o.pipes = fluidPorts(e);
  if ((e.k === 'belt' || e.k === 'splitter') && e.items && e.items.length) { const c = {}; for (const it of e.items) c[it.item] = (c[it.item] || 0) + 1; o.carrying = c; }
  if (typeof boostOf === 'function' && BUILD[e.type] && (BUILD[e.type].elec || e.k === 'furnace')) { const bo = boostOf(e); if (bo && (bo.speed || bo.power || bo.prod)) o.boostedBy = { speed: bo.speed, power: bo.power, extraOutput: bo.prod }; }
  if (e.fuel) o.fuel = e.fuel; if (e.inp) o.input = e.inp; if (e.out) o.output = e.out; if (e.recipe) o.recipe = e.recipe;
  if (e.inv && Object.keys(e.inv).length) o.contents = e.inv; if (e.recv && Object.keys(e.recv).length) o.arrived = e.recv;
  if (e.k === 'stairs') o.leads = e.down ? 'down' : 'up';
  if (e.k === 'inserter') { const en = inserterEnds(e); o.takesFrom = [en.sx, en.sy]; o.dropsOn = [en.tx, en.ty]; if (BUILD[e.type].sort) o.filter = e.filter || null; if (e.hand) o.holding = { item: e.hand, n: e.hn || 1 }; const g = gripOf(BUILD[e.type]); if (g > 1) o.carriesPerSwing = g; }
  if (e.k === 'splitter') { o.favours = e.prio || null; o.filter = e.filter || null; }
  if (e.k === 'belt' && BUILD[e.type].tunnel) { o.tunnel = tunnelText(e); if (e.role === 'in') o.underground = e.items.filter(i => i.pos > 1).length; }
  if (e.k === 'drill') { const A = drillArea(e); o.minesArea = { from: A[0], to: A[A.length - 1] }; if (e.extra) o.extraHeld = e.extra; }
  if (e.k === 'lift') o.carries = e.down
    ? 'Top end. Items put in here ride DOWN to the layer below. Items sent up from below wait here under arrived: take them, or let an inserter empty it. The top needs power. "Up the shaft" counts only items carried up, so feed the bottom end.'
    : 'Bottom end. Items put in here ride UP to the layer above (this is what "Up the shaft" counts), while the top end has power. Items sent down wait here under arrived.';
  if (e.status === 'nopower' && e.net >= 0) { const t = powerTrouble().find(p => p.net === e.net); if (t) o.powerProblem = t.why; }
  else if (e.status === 'nopower') o.powerProblem = 'no power pole reaches it: place a pole within reach, linked to a powered network';
  if (isHome(e)) { o.people = Math.floor(e.pop || 0); o.room = homeCap(e); o.morale = Math.round(e.mor ?? 50); o.moraleWhy = Object.fromEntries(e.why || []); o.workerBoost = +(homeWork(e) * Math.min(1, (e.pop || 0) / Math.max(1, homeCap(e))) * moraleFactor(e.mor ?? 50)).toFixed(3); o.reach = homeReach(e); if (e.hungry) o.hungry = true; }
  if (e.hp !== undefined) o.health = Math.round(e.hp) + '/' + Math.round(hpMax(e)); if (e.rid) o.rival = e.rid; if (e.k === 'barracks') o.squads = e.garrison || 0;
  if (e.cond && e.cond.a) o.condition = { text: condText(e.cond), ...e.cond, holds: e.k === 'lamp' ? !!e.lit : e.k === 'stop' ? !e.closed && e.holdTrain !== 'hold' : e.on !== false };
  if (e.k === 'stop') { o.condMode = e.condMode || 'open'; if (e.closed) o.closed = true; }
  if (e.k === 'dial') { o.dial = (e.dial || []).filter(d => d && d.s); o.on = e.dialOn !== false; }
  if (e.k === 'combi') { o.mode = BUILD[e.type].mode === 'cmp' ? 'comparator' : 'reckoner'; o.ends = combiEnds(e); if (e.calc) o.calc = e.calc; if (e.sigOut) { o.output = e.sigOut; o.outputCount = !!e.outCount; } o.sending = e.cout || {}; }
  if (e.k === 'sema') { const P = G.layers[-e.z]; o.state = semaState(P, e); o.guards = semaRail(P, e); }
  if (e.k === 'lamp') o.lit = !!e.lit;
  if (WIREABLE.has(e.k) && G.layers[-e.z]) { const P = G.layers[-e.z], w = wiresOf(e); if (w.length) { o.wires = w.length; o.signals = { ...netSignals(P, e, 0) }; if (e.k === 'combi') o.signalsFront = { ...netSignals(P, e, 1) }; } }
  if (e.k === 'silo') { o.rocketParts = e.parts; o.partsNeeded = partsNeeded(); o.partIngredients = { ...(e.inv || {}) }; o.holdsAtMost = '20 of each part ingredient at a time: top it up, or feed it with inserters'; o.payload = e.payload; o.autoLaunch = !!e.auto; o.cargoRoute = e.route || null; if (e.cargo && Object.keys(e.cargo).length) o.cargo = e.cargo; if (e.store && Object.keys(e.store).length) o.broughtBack = e.store; }
  if (e.k === 'chest' && BUILD[e.type].logi === 'requester') o.request = e.req || null;
  if ((e.k === 'pipe' || e.k === 'tank') && e.fnet) o.fluidNetwork = { fluid: e.fnet.fluid || null, amount: Math.round(e.fnet.amt), capacity: e.fnet.cap, pieces: e.fnet.members.length };
  if (e.k === 'stop' && G.layers[-e.z]) o.trains = trainsOn(G.layers[-e.z]).map(t => ({ id: t.id, state: t.state, headingFor: t.stop + 1, fuel: t.fuel || null, cargoStacks: t.invs.map(i => stacks(i)), wagonSlots: BUILD['cargo-wagon'].slots }));
  return o;
}

// Why a building cannot go at x,y: the first thing in the way, by tile, so an
// agent need not guess (the same checks as World.canPlace, in the same order).
function blockedWhy(P, item, x, y, d) {
  const b = BUILD[item], [w, h] = P.dims(item, d), at = (tx, ty) => `(${tx}, ${ty})`;
  const feats = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const tx = x + i, ty = y + j;
    if (!P.inb(tx, ty)) return `${at(tx, ty)} is off the map`;
    const k = P.idx(tx, ty);
    if (P.grid[k]) { const e = P.ents.get(P.grid[k] - 1); return `${at(tx, ty)} is taken by ${e ? `${an(e.type)} at ${at(e.x, e.y)}${e.w > 1 || e.h > 1 ? ` (${e.w}x${e.h})` : ''}` : 'a building'}`; }
    if (SOLID[P.tile[k]]) return `${at(tx, ty)} is ${tileName(P.tile[k])}${P.tile[k] === 5 ? ': fill it with landfill' : ''}`;
    if (P.feat[k]) feats.push(`${P.feat[k] === 2 ? 'boulder' : 'tree'} ${at(tx, ty)}`);
  }
  // every tree and boulder under the footprint at once, so one look at the error clears them all
  if (feats.length === 1) return `${feats[0].replace(/^(\w+) (.*)$/, '$2 has a $1')}: clear it with kardashev_mine first`;
  if (feats.length) return `${feats.length} trees or boulders are in the way: ${feats.join(', ')}. Clear them with kardashev_mine first`;
  if (b.link) {
    const B = P.below; if (!B) return 'there is no layer below this one';
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = B.idx(x + i, y + j); if (B.grid[k]) { const e = B.ents.get(B.grid[k] - 1); return `the layer below has ${e ? `${an(e.type)} at (${e.x}, ${e.y})` : 'a building'} under ${at(x + i, y + j)}`; } }
  }
  if (b.kind === 'pump' || b.kind === 'wheel') { const [dx, dy] = DIRS[d]; return `it must face water: the tile in front, (${x + dx}, ${y + dy}), is not water (turn it with dir, or move it to the shore)`; }
  if (b.surface && P.z !== 0) return 'it needs the surface (sunlight, sky), not a cave layer';
  if (platPlaceBlock(P, item)) return P.plat ? 'it cannot stand on a platform deck' : 'it stands only on an orbital platform deck';
  if (!traitCanPlace(P, item, x, y, d)) return 'this world\'s rules forbid it here';
  if (ruinBlocks(P, x, y, w, h)) return 'a Thren ruin is in the way: dig it with kardashev_mine first';
  if (b.kind === 'drill') return b.area ? `no ore in the ${b.area}x${b.area} square it mines (centred on its ${w}x${h} footprint)` : `no ore under its ${w}x${h} footprint`;
  if (b.kind === 'well') return `no oil seep under its ${w}x${h} footprint`;
  return 'something is in the way';
}
// stores and carriers that kardashev_feed fills only when named in types
const FEED_SKIP = new Set(['chest', 'hub', 'wagon', 'lift', 'tradepost', 'pad', 'chute', 'silo', 'barracks', 'turret', 'booster', 'dock', 'compute', 'house', 'market']);
// ---------- error messages that say what is there and how to go on (bench/parity error tests) ----------
// what stands on or covers a tile, in words
function tileSays(P, x, y) {
  if (!P.inb(x, y)) return 'off the map';
  const k = P.idx(x, y), e = P.entAt(x, y);
  if (e) return `${an((ITEMS[e.type] ? ITEMS[e.type].name : e.type).toLowerCase())} (top-left at ${e.x},${e.y})`;
  if (P.feat[k]) return P.feat[k] === 1 ? 'a tree' : 'a boulder';
  const t = P.tile[k], ore = P.ore[k] ? ORE[P.ore[k]] : null;
  if (t === T_ROCK) return ore ? `${ore} inside rock (dig it out from open floor next to it)` : 'rock';
  return tileName(t) + (ore ? ` with ${ore}` : '');
}
// the building nearest a tile, within d tiles (agents often aim one tile off a building's top-left)
function nearBuilding(x, y, d = 3, test = () => true) {
  let best = null, bd = 1e9;
  for (const e of G.planet.ents.values()) { if (e.k === 'rival' || !test(e)) continue; const dx = Math.max(e.x - x, 0, x - (e.x + e.w - 1)), dy = Math.max(e.y - y, 0, y - (e.y + e.h - 1)), dd = Math.max(dx, dy); if (dd <= d && dd < bd) { bd = dd; best = e; } }
  return best ? ` Nearest: ${an(ITEMS[best.type].name.toLowerCase())} with its top-left at ${best.x},${best.y} (${best.w}x${best.h}).` : '';
}
// "out of reach" with the numbers and a tile to stand on: target is a tile x,y or a building
function tooFar(x, y, e) {
  const P = G.planet, p = G.player, d = e ? reachTo(e) : Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
  const what = e ? `the ${ITEMS[e.type].name.toLowerCase()} at ${e.x},${e.y}` : `${x},${y}`;
  const cx = e ? e.x + Math.floor(e.w / 2) : x, cy = e ? e.y + Math.floor(e.h / 2) : y;
  let st = null;
  for (let r = e ? Math.max(e.w, e.h) : 1; r <= 12 && !st; r++) for (let j = -r; j <= r && !st; j++) for (let i = -r; i <= r && !st; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r && P.inb(cx + i, cy + j) && walkable(P, cx + i + 0.5, cy + j + 0.5)) st = [cx + i, cy + j];
  return `out of reach: ${what} is ${d.toFixed(1)} tiles from the engineer at ${p.x.toFixed(1)},${p.y.toFixed(1)}; reach is ${REACH}.` + (st ? ` kardashev_walk to ${st[0]},${st[1]} first.` : ' No open tile to stand on within 12 tiles of it.');
}
// the tile the engineer can walk to that is closest to x,y: [x, y, distance]
function closestReach(P, x, y) {
  const sx = Math.floor(G.player.x), sy = Math.floor(G.player.y), side = (tx, ty) => P.inb(tx, ty) && walkable(P, tx + 0.5, ty + 0.5);
  const R = 90, seen = new Set([sx + ',' + sy]), q = [[sx, sy]]; let best = [sx, sy], bd = Math.hypot(x - sx, y - sy);
  for (let i = 0; i < q.length && q.length < 40000; i++) { const [cx, cy] = q[i]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy, k = nx + ',' + ny; if (seen.has(k) || Math.abs(nx - sx) > R || Math.abs(ny - sy) > R || !side(nx, ny)) continue; seen.add(k); q.push([nx, ny]); const d = Math.hypot(x - nx, y - ny); if (d < bd) { bd = d; best = [nx, ny]; } } }
  return [best[0], best[1], bd];
}
// why kardashev_walk found no way: boxed in, too far, or what closes the way
function noRoute(P, x, y, boxOnly) {
  const sx = Math.floor(G.player.x), sy = Math.floor(G.player.y), side = (tx, ty) => P.inb(tx, ty) && walkable(P, tx + 0.5, ty + 0.5);
  const shut = [['east', 1, 0], ['west', -1, 0], ['south', 0, 1], ['north', 0, -1]].filter(([, dx, dy]) => !side(sx + dx, sy + dy));
  if (shut.length === 4) return `could not get there: the engineer at ${sx},${sy} is boxed in (east ${tileSays(P, sx + 1, sy)}, west ${tileSays(P, sx - 1, sy)}, south ${tileSays(P, sx, sy + 1)}, north ${tileSays(P, sx, sy - 1)}). kardashev_mine a tree or rock, or kardashev_pick_up a building, next to you.`;
  if (boxOnly) return '';
  if (Math.max(Math.abs(x - sx), Math.abs(y - sy)) > 90) return `could not get there: ${x},${y} is more than 90 tiles from the engineer at ${sx},${sy}; a walk goes at most 90 tiles each way. Walk to a tile on the way first.`;
  const [bx, by, bd] = closestReach(P, x, y);
  const stepx = Math.sign(x - bx), stepy = Math.sign(y - by), wx = bx + (Math.abs(x - bx) >= Math.abs(y - by) ? stepx : 0), wy = by + (Math.abs(x - bx) >= Math.abs(y - by) ? 0 : stepy);
  return `could not get there: no open route. The closest the engineer can get is ${bx},${by}, ${bd.toFixed(0)} tiles short; past it, ${wx},${wy} is ${tileSays(P, wx, wy)}.` + (shut.length ? ` Closed next to you: ${shut.map(s => s[0]).join(', ')}.` : '') + ' Clear that tile (kardashev_mine trees or rock, kardashev_pick_up a building) or pick another tile.';
}
// the nearest open tile the engineer can stand on
function standNear(P, x, y) {
  for (let r = 1; r <= 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r && P.inb(x + i, y + j) && walkable(P, x + i + 0.5, y + j + 0.5)) return [x + i, y + j];
  return null;
}
// the nearest tiles of each ore the engineer can hand-mine (on open ground, not inside rock)
function oreNear(P, x, y, R = 30) {
  const best = {};
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const tx = x + i, ty = y + j; if (!P.inb(tx, ty)) continue; const k = P.idx(tx, ty); if (!P.ore[k] || P.tile[k] === T_ROCK || P.entAt(tx, ty)) continue;
    const o = ORE[P.ore[k]], d = Math.hypot(i, j); if (o === 'crude-oil') continue; if (!best[o] || d < best[o].d) best[o] = { d, x: tx, y: ty }; }
  return Object.entries(best).sort((a, b) => a[1].d - b[1].d).slice(0, 5).map(([o, b]) => `${o} at ${b.x},${b.y}`).join(', ');
}
// close matches for an unknown id
// progressive disclosure (sim.js itemKnown): an id the agent has not met is not suggested, and is
// answered like an id that does not exist, unless it is one research away (then that research is named)
const slugOf = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// the ids of items a text names by a name unlike its id: 'brass, mechanism and chemistry packs' -> { 'Brass pack': 'red-science', ... }
const ID_NAMES = Object.keys(ITEMS).filter(k => ITEMS[k].name && slugOf(ITEMS[k].name) !== k);
function idsIn(text) {
  if (!text) return undefined;
  const t = String(text).toLowerCase(), packs = /\bpacks?\b/.test(t), out = {};
  for (const k of ID_NAMES) {
    const n = ITEMS[k].name, low = n.toLowerCase(), m = low.match(/^(\w+) pack$/);
    if (t.includes(low) || (packs && m && new RegExp('\\b' + m[1] + '\\b').test(t))) out[n] = k;
  }
  return Object.keys(out).length ? out : undefined;
}
const seenItem = k => !!ITEMS[k] && ((G.inv[k] || 0) > 0 || itemKnown(k));
const seenId = k => seenItem(k) || (!!RECIPE[k] && (recipeUnlocked(RECIPE[k]) || techShown(TECH[RECIPE[k].tech]))) || (!!TECH[k] && techShown(TECH[k]));
const unmet = (item, pool) => { const t = ITEMS[item] && itemNext(item); return t ? `${item} is not open yet: research ${TECH[t].name} (${t}) brings it` : `unknown item ${item}` + idHint(item, pool); };
function idHint(id, ids) {
  ids = ids.filter(k => k !== id && seenId(k));
  const w = String(id || '').toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 2);
  const m = ids.filter(k => w.some(x => k.includes(x) || x.includes(k))).slice(0, 6);
  return m.length ? `; did you mean ${m.join(', ')}?` : '';
}
// where an item you lack can be had: queued in crafting, or held by a building within reach
function whereToGet(item) {
  const q = G.queue.filter(q => q.id === item || (RECIPE[q.id] && RECIPE[q.id].out[item] && q.final));
  let out = '';
  if (q.length) { let secs = 0; for (const e of G.queue) { secs += (e.left - (e.p || 0)) * (RECIPE[e.id] ? RECIPE[e.id].t : 0); if (q.includes(e)) break; } out += ` ${q.reduce((a, e) => a + e.left, 0)} are queued in hand crafting, ready in about ${Math.ceil(secs)} s (kardashev_state shows the queue).`; }
  const has = [];
  for (const e of G.planet.ents.values()) { if (e.k === 'rival' || reachTo(e) > handReach()) continue; const n = (e.out && e.out.item === item ? e.out.n : 0) + ((e.k === 'chest' || e.k === 'hub' || e.k === 'lift') && e.inv ? e.inv[item] || 0 : 0) + (e.recv ? e.recv[item] || 0 : 0); if (n >= 1) has.push(`${ITEMS[e.type].name.toLowerCase()} at ${e.x},${e.y} holds ${Math.floor(n)}`); }
  if (has.length) out += ` Within reach: ${has.slice(0, 4).join('; ')} (kardashev_take or kardashev_collect).`;
  return out;
}
// where a hand recipe can be made besides by hand
const recipeWhere = r => Object.keys(BUILD).some(k => BUILD[k].only && BUILD[k].only.includes(r.id)) ? 'hand, workshop or assembler' : 'hand or assembler';
// why a building refused an item put in by hand
function whyRefused(e, item) {
  if (e.k === 'assembler' && BUILD[e.type].burner && isFuel(item)) return 'its fuel slot is full (50) or holds another fuel';
  if (e.k === 'assembler' || e.k === 'chem') return !e.recipe ? 'it has no recipe yet: kardashev_set_recipe first' : `${item} is not an ingredient of ${e.recipe} (it needs ${Object.keys(RECIPE[e.recipe].in).join(', ')})`;
  if (e.k === 'lab') return 'labs take only science packs';
  if (e.k === 'inserter') return BUILD[e.type].burner ? (isFuel(item) ? 'its fuel slot is full (10) or holds another fuel' : 'it burns fuel only') : 'electric inserters take no items';
  if (e.k === 'furnace') return isFuel(item) ? 'its fuel slot is full (50) or holds another fuel' : furnaceRecipeFor(item) ? 'its input is full (50) or holds another ore, or its output must be taken first' : `${item} is not fuel and cannot be smelted`;
  if (e.k === 'lift') return 'the lift is full (8 stacks): wait for it to carry them';
  if (e.k === 'belt' || e.k === 'splitter') return `this belt tile is full (${e.items ? e.items.length : 0} items on it): wait for them to move on, or put items on a belt tile further along`;
  const nmE = ITEMS[e.type].name.toLowerCase();
  if (e.k === 'drill' || e.k === 'boiler' || e.k === 'mpump' || e.k === 'thruster') return isFuel(item) && BUILD[e.type].burner ? 'its fuel slot is full (50) or holds another fuel' : `${an(nmE)} takes only fuel` + (BUILD[e.type].burner ? ' (coal, wood, solid fuel)' : ': it runs on electricity and takes nothing by hand');
  if (e.k === 'chest' || e.k === 'hub' || e.k === 'wagon' || e.k === 'pad' || e.k === 'chute') return `it is full (${BUILD[e.type].slots || ''} stacks)`;
  if (e.k === 'reactor') return `it takes only ${BUILD[e.type].fuelItem}, at most 10`;
  if (e.k === 'turret') return BUILD[e.type].elec ? 'a laser tower takes nothing: it runs on power' : 'it takes only rounds, at most 200';
  if (e.k === 'silo') return 'a silo takes rocket part ingredients (inspect it: partIngredients) and one payload, or cargo once it has a route';
  return `${an(nmE)} does not take ${item} by hand (kardashev_item_info ${e.type} says what it is for)`;
}
// the nearest top-left corner within reach where the building fits as it faces
function freeSpotNear(P, item, x, y, d) {
  const [w, h] = P.dims(item, d), p = G.player, solid = !['belt', 'splitter', 'rail', 'road', 'inserter', 'pole', 'stairs', 'prop'].includes(BUILD[item].kind);
  for (let r = 1; r <= 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    const tx = x + i, ty = y + j;
    if (Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y) > handReach()) continue;
    if (solid && p.x + 0.3 > tx && p.x - 0.3 < tx + w && p.y + 0.3 > ty && p.y - 0.2 < ty + h) continue;
    if (P.canPlace(item, tx, ty, d)) return [tx, ty];
  }
  return null;
}

// Links between buildings (pipe networks, power, caves) are worked out at the start of the next tick;
// a read right after a build does that work first, so it answers about what is there now.
function fresh() { if (World.dirty || G.worlds.some(w => w.layers.some(L => L.dirty))) rebuildAll(); }
// What the HUD shows a person at a glance, as data: the warnings card, the rival, climate,
// people, the AI and the Kardashev rating. Read-only, so it never touches the game's dice.
function hud() {
  const w = curWorld(), out = {};
  const watts = Math.max(G.power.peak, G.power.smooth + (typeof sphereWatts === 'function' ? sphereWatts() : 0));
  out.kardashev = watts > 0 ? +((Math.log10(watts) - 6) / 10).toFixed(4) : null;
  out.warnings = K.warnings ? K.warnings() : [];
  const r = rivalHere();
  if (r && r.contact && rivalAlive(r)) {
    const perMin = (r.why || []).reduce((a, [, v]) => a + v * 60, 0);
    out.rival = { name: r.name, relations: Math.round(r.rel), mood: REL_TEXT(r.rel), relationsPerMinute: +perMin.toFixed(2), state: r.state, treaty: r.treaty || null,
      warScore: r.state === 'war' ? Math.round(r.score) : undefined, raids: r.state !== 'war' && r.rel < -40 ? 'hostile: they raid (below -40)' : undefined };
  } else if (r && rivalAlive(r)) out.rival = { name: 'unknown', met: false };
  const c = climateOf(w), st = weatherOf(w);
  out.climate = { damagePct: Math.round(c), storm: st ? STORMS[st.kind].name : null };
  { const P = w && w.layers && w.layers[0]; if (P && P.smogOn) out.smoke = { overYou: Math.round(smogAt(P, G.player.x, G.player.y)), overRivalLand: Math.round(w.smogRival || 0), angerFactor: +smogFelt(w).toFixed(2), cloudTotal: Math.round(P.smogTotal || 0) }; }
  if (G.tech.done.housing || moraleOf(w).pop > 0) { const m = moraleOf(w); out.people = { pop: Math.floor(m.pop), morale: Math.round(m.morale), strike: m.pop >= 1 && m.morale < 25 }; }
  if (G.tech.done['machine-learning']) out.ai = aiStatusText();
  out.techsDone = `${TECHS.filter(t => G.tech.done[t.id]).length} of ${TECHS.length}`;
  return out;
}
// The manual: the goal, how each system works and how they feed each other, in the same words
// as the game's tooltips, panels and research texts. Facts only: what to do stays the agent's call.
const LINKS_TEXT = [
  `Smoke: stone furnaces, burner drills, boilers and other fuel burners put out climate damage on their world. When your smoke there reaches ${LINK.smokeContact} points of damage, the rival's scouts come looking (first contact).`,
  `After contact your smoke sours relations every second: kardashev_rivals lists every cause under relationsPerMinute, and kardashev_state hud.rival shows the total. Smoke alone pulls relations down to about -50, crossing -40 roughly 38 minutes after contact. Relations drift back toward 0 by themselves (about 24 minutes to settle). Scrubbers take smoke back out; water wheels, still engines and solar make power without it.`,
  `Raids: below -40 (hostile or furious) the rival raids your buildings; raiders destroy what they reach and destroyed buildings are gone. A blackout or a storm while they are hostile brings a raid ${LINK.weakRaid} s later (at most one such raid every ${LINK.weakEvery / 60} minutes). Gifts (diplomacy gift: ${LINK.giftN} of a good they value, every ${LINK.giftEvery} s, about +${LINK.giftRel}), trade posts and giving back relics raise relations; a pact (relations 0+) and an alliance (60+) keep the peace. Climate damage over 40 angers them only for your share of the smoke; a climate accord (diplomacy accord, relations -40+) caps both sides' smoke, with filters on your burners there (half the smoke, a quarter more fuel) and a price for breaking it. Gun towers with rifle rounds and laser towers (power) defend, walls slow raiders.`,
  `People: blackouts and raids lower morale in every home on that world; morale below 25 means strikes (machines near homes slow down) and people leaving for the rival. When your towns are 10+ morale happier than theirs, their families move into your homes.`,
  `Storms: above 25% climate damage storms come (see the climate topic). When most of the smoke on a world is yours, the rival blames you for each storm (-${LINK.blame} relations).`,
  `Digging: dug floor without support (keep halls 4 tiles wide, or place timber props) builds roof strain, much faster once the cave floods (kardashev_state cave.strain; a warning in hud.warnings from 30%). At full strain the roof falls in a circle about 5 to 8 tiles across, on that layer and every layer above it up to the surface: every building there is lost and a sinkhole opens on the surface. Newcomen pumps drain water.`,
  `Power: generators run only what poles link to them. When a network runs short every machine on it slows, and a boiler with no fuel or water stops making steam (hud.warnings and power.problems say which). A blackout also invites raids (above) and hurts morale.`,
  `Fuel: burner drills, stone furnaces, workshops, boilers and burner inserters stop when they run out of coal or wood; hud.warnings lists them with where they are. Inserters can feed them from a belt or chest.`,
];
// the buildings each manual topic shows with their tooltips (by building kind), and items it adds
const MANUAL_KINDS = {
  basics: ['drill', 'furnace', 'chest', 'assembler', 'road'], belts: ['belt', 'splitter', 'inserter'], fluids: ['pipe', 'tank', 'pump'],
  power: ['pole', 'boiler', 'engine', 'solar', 'accu', 'wheel', 'booster', 'dock'], research: ['lab'], caves: ['stairs', 'lift', 'mpump', 'prop'],
  oil: ['well', 'chem'], trains: ['rail', 'stop', 'trainitem', 'sema'], signals: ['dial', 'combi', 'lamp'],
  space: ['silo', 'pad', 'receiver', 'breaker', 'hub'], climate: ['rod', 'scrubber', 'field', 'nursery', 'reclaimer'], nuclear: ['reactor'],
  rivals: ['wall', 'turret', 'barracks', 'tradepost'], ai: ['compute', 'oversight'], galaxy: ['forge'], beyond: ['hole'],
  people: ['house', 'farm', 'market', 'amenity'], planets: ['magma', 'skimmer', 'lifter', 'heater'], platforms: ['snare', 'thruster', 'deflector', 'chute'],
  ruins: ['dish', 'still', 'ward'],
};
const MANUAL_ITEMS = {
  basics: ['wood', 'coal', 'stone', 'iron-ore', 'copper-ore', 'iron-plate', 'copper-plate', 'steel-plate', 'iron-gear', 'copper-cable', 'circuit'],
  research: ['red-science', 'green-science', 'blue-science', 'purple-science', 'orbit-pack'], caves: ['landfill', 'quartz'],
  oil: ['plastic', 'sulfur', 'solid-fuel'], trains: [], signals: ['signal-wire', 'sig-t'], power: ['drone', 'speed-chip', 'efficiency-chip', 'yield-chip', 'provider-chest', 'requester-chest'],
  space: ['survey-satellite', 'colony-pod', 'dyson-collector', 'mining-ship', 'low-density-structure', 'rocket-fuel', 'rocket-control-unit'],
  platforms: ['platform-keel', 'hull-plate'], galaxy: ['seed-ship', 'seed-core', 'star-matter'], nuclear: ['fuel-rod', 'spent-rod', 'fusion-cell', 'uranium-ore', 'lithium-ore'],
};
function manual(topic, id) {
  const tips = typeof MANUAL_TIPS === 'object' ? MANUAL_TIPS : {};
  // progressive disclosure (disclosure.js): a system's topic opens with the system; until then it says only what opens it
  const sys = K.systems ? K.systems() : {}, closed = id => !!(sys[id] && !sys[id].open);
  const topics = { goal: 'what the game is for, the ages, the milestones done and the next few', links: 'how the systems feed each other: smoke, relations, raids, blackouts, morale, storms, cave-ins', tech: 'the research you can see (done, open now, and the next step) with cost and prerequisites; with id, one research in full and what it unlocks', ...Object.fromEntries(Object.entries(tips).filter(([k]) => !closed(k)).map(([k, v]) => [k, v[0].slice(0, 90) + '...'])) };
  const nClosed = Object.keys(tips).filter(closed).length;
  if (!topic) return { ok: true, goal: 'Build industry on your home planet and climb the ages, from steam to the heat death of the universe. Milestones mark the way; the Kardashev rating measures the power you command.', topics, ...(nClosed ? { laterTopics: `${nClosed} more topics open as research, new ages and events open their systems` } : {}), use: 'kardashev_manual {"topic":"links"}; kardashev_item_info explains one item or building.' };
  if (topic === 'goal') return { ok: true, goal: 'Climb the ages by reaching milestones in order. Each milestone has a hint (the same as the card on the right of the screen); kardashev_state shows the current one with its steps.',
    ages: AGES.map(a => a.name + ': ' + a.blurb), milestones: GOALS.slice(0, G.goal + 4).map((g, i) => i < G.goal ? { n: i + 1, name: g.name, status: 'done' } : { n: i + 1, name: g.name, hint: g.hint, ids: idsIn(g.hint), status: i === G.goal ? 'current' : 'next' }),
    ...(GOALS.length > G.goal + 4 ? { laterMilestones: `${GOALS.length - G.goal - 4} more, told as you reach them` } : {}),
    benchmark: 'In the benchmark the score is 1000 per milestone + 100 per research + 1000 x (Kardashev index + 1, at least 0) + 500 x log10(1 + launches).' };
  if (topic === 'links') return { ok: true, links: LINKS_TEXT };
  if (topic === 'tech') {
    if (id) { const t = Object.prototype.hasOwnProperty.call(TECH, id) && TECH[id]; if (!t || !techShown(t)) return fail('no research ' + id + ': kardashev_manual {"topic":"tech"} lists them');
      return { ok: true, id: t.id, name: t.name, text: t.text, costPerUnit: t.cost, units: techUnits(t), ...(t.trigger ? { unlockedByDoing: `${t.trigger.text}: ${triggerCount(t)} of ${t.trigger.n}` } : {}), ...(t.repeat ? { repeat: true, level: techLevel(t.id) } : {}), secondsPerUnit: t.t, needs: t.needs, status: G.tech.done[t.id] ? 'done' : techAvailable(t) ? 'available' : 'locked',
        unlocksRecipes: RECIPES.filter(r => r.tech === t.id).map(r => r.id), neededBy: TECHS.filter(u => u.needs.includes(t.id) && techShown(u)).map(u => u.id),
        ...(TECHS.some(u => u.needs.includes(t.id) && !techShown(u)) ? { leadsFurther: true } : {}) }; }
    const hidden = TECHS.filter(t => !techShown(t)).length;
    return { ok: true, ...(hidden ? { furtherOn: `${hidden} more research, told when what each one needs is done` } : {}), research: TECHS.filter(techShown).map(t => ({ id: t.id, name: t.name, text: t.text, cost: t.trigger ? `unlocked by doing: ${t.trigger.text} (${triggerCount(t)} of ${t.trigger.n})` : Object.entries(t.cost).map(([k, v]) => `${v * techUnits(t)} ${k}`).join(' + ') + (t.repeat ? ` (repeatable, level ${techLevel(t.id)} done)` : ''), needs: t.needs.length ? t.needs : undefined, status: G.tech.done[t.id] ? 'done' : techAvailable(t) ? 'available' : undefined })) };
  }
  if (closed(topic)) return { ok: true, topic, title: sys[topic].title, notOpenYet: `this system ${sys[topic].how}; its manual opens with it` };
  if (!tips[topic]) return fail('no topic ' + topic + '. Topics: ' + Object.keys(topics).join(', '));
  const kinds = MANUAL_KINDS[topic] || [];
  const all = Object.keys(ITEMS).filter(k => DESC[k] && (ITEMS[k].place && BUILD[ITEMS[k].place] && kinds.includes(BUILD[ITEMS[k].place].kind) || (MANUAL_ITEMS[topic] || []).includes(k)));
  // only the buildings and items met so far, and those one research away by name
  const buildings = all.filter(seenItem).map(k => ({ id: k, name: ITEMS[k].name, about: DESC[k] }))
    .concat(all.filter(k => !seenItem(k) && itemNext(k)).map(k => ({ id: k, name: ITEMS[k].name, notOpenYet: `research ${TECH[itemNext(k)].name} (${itemNext(k)}) brings it` })));
  const later = all.length - buildings.length;
  const panel = { rivals: () => API.rivals().how, climate: () => API.climate().how, people: () => API.people().how }[topic];
  // tool notes for tools whose systems are not open yet stay out (disclosure.js)
  const text = topic === 'tools' && K.toolOpen ? tips[topic].filter(l => { const ns = l.match(/kardashev_[a-z_]+/g) || []; return !ns.length || ns.some(n => !K.tools.some(t => t.name === n) || K.toolOpen(n)); }) : tips[topic];
  return { ok: true, topic, text, buildings: buildings.length ? buildings : undefined, ...(later > 0 ? { laterBuildings: `${later} more, told when you meet them` } : {}), panel: panel ? panel() : undefined, related: topic === 'rivals' || topic === 'climate' || topic === 'people' || topic === 'caves' || topic === 'power' ? 'kardashev_manual {"topic":"links"}' : undefined };
}
// How the run is going, as plain facts: how long since the last milestone and research, and the
// busiest items over the last 10 minutes (the production window, O), with what is falling.
function progressFacts() {
  const ago = t => t === undefined ? null : Math.round(G.time - t);
  const out = { gameSeconds: Math.round(G.time), sinceLastMilestone: ago(G.goal ? G.goalAt : 0), sinceLastResearch: ago(G.techAt ?? (Object.keys(G.tech.done).length ? undefined : 0)) };
  if (RM && RM.spent && RM.spent.length) out.handSecondsLastHour = Math.round(handSince(G.time - 3600));
  // what that hand time carried, from where to where (supply.js): the links the factory lacks
  if (out.handSecondsLastHour && K.handRoutes) { const r = K.handRoutes(3600, 3); if (r.length) out.handRoutesLastHour = r.map(K.handRouteLine); }
  try {
    const t = flowTable('10m', null), r2 = v => v >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
    out.production10m = t.rows.slice(0, 12).map(r => ({ item: r.item, madePerMin: r2(r.made), usedPerMin: r2(r.used) }));
    out.falling = t.rows.filter(r => r.used > r.made + 0.05).slice(0, 6).map(r => ({ item: r.item, netPerMin: r2(r.made - r.used), inPockets: G.inv[r.item] || 0 }));
  } catch (e) { /* no production yet */ }
  return out;
}
// The step list beside the milestone (the guided first hour), with counters, as people see it
function goalSteps(g) {
  const gd = typeof guideFor === 'function' && guideFor(g); if (!gd) return {};
  const cur = guideStep(g);
  return { steps: gd.steps.map((s, i) => { const n = Math.min(s.of, Math.floor(s.n(G))); return { step: s.text, done: n, of: s.of, now: i === cur.i && n < s.of ? true : undefined, where: i === cur.i ? s.where : undefined }; }), why: gd.why };
}
const API = {
  state({ only } = {}) {
    const full = API.stateAll();
    if (!Array.isArray(only) || !only.length || !full.ok) return full;
    const o = { ok: true }, missing = only.filter(k => !(k in full));
    for (const k of only) if (k in full) o[k] = full[k];
    if (missing.length) o.unknownParts = `${missing.join(', ')}: not a part of state; its parts are ${Object.keys(full).filter(k => k !== 'ok').join(', ')}`;
    return o;
  },
  stateAll() {
    need();
    fresh();
    const p = G.player, P = G.planet, g = GOALS[G.goal], cave = P.z < 0 && P.caveAt(Math.floor(p.x), Math.floor(p.y));
    return { ok: true, player: { planet: p.w, x: +p.x.toFixed(2), y: +p.y.toFixed(2), tileX: Math.floor(p.x), tileY: Math.floor(p.y), depth: -p.z, reach: REACH },
      colonies: G.worlds.map(w => w.id), flight: G.flight ? { kind: G.flight.kind, from: G.flight.from, to: G.flight.dest, secondsLeft: +(FLIGHT.land - G.flight.t).toFixed(1) } : null,
      inventory: G.inv, craftingQueue: G.queue.map(q => ({ recipe: q.id, left: q.left })),
      goal: g ? { name: g.name, hint: g.hint, ids: idsIn(g.hint), progress: g.check(G), ...goalSteps(g), ...(/^loop/.test(g.id) ? { closestLoop: closedLoopAdvice() } : {}) } : null,
      research: { current: G.tech.cur, progress: G.tech.cur && TECH[G.tech.cur] ? +((G.tech.prog[G.tech.cur] || 0) / techUnits(TECH[G.tech.cur])).toFixed(2) : null, ...(G.tech.queue && G.tech.queue.length ? { queue: G.tech.queue } : {}), done: Object.keys(G.tech.done), ...(G.tech.level && Object.keys(G.tech.level).length ? { levels: G.tech.level } : {}), available: TECHS.filter(techResearchable).map(t => t.id),
        byDoing: TECHS.filter(t => t.trigger && !G.tech.done[t.id]).map(t => `${t.id}: ${t.trigger.text}${t.needs.some(n => !G.tech.done[n]) ? ' after ' + t.needs.join(', ') : ''} (${triggerCount(t)} of ${t.trigger.n})`) },
      hud: hud(),
      progress: progressFacts(),
      ai: G.tech.done['machine-learning'] ? { path: aiPath() || 'not chosen', capability: +G.ai.cap.toFixed(2), alignment: +G.ai.align.toFixed(2), researchSpeed: +aiResearchBonus().toFixed(2), machineSpeed: +aiMachineBonus().toFixed(2), aheadOfOversight: +Math.max(0, aiGap()).toFixed(2) } : null,
      power: { inUseW: Math.round(G.power.now), capacityW: Math.round(G.power.cap), problems: powerTrouble() }, age: AGES[G.age].name, ruins: ruinsBrief(),
      cave: cave ? { water: +cave.level.toFixed(3), strain: +(cave.strain / STRAIN_MAX).toFixed(3), unsupportedTiles: cave.unsup.length, unsupportedAt: cave.unsup.slice(0, 12).map(i => [i % P.W, (i / P.W) | 0]), rule: 'a cave floor tile is supported when rock or a timber prop is within 2 tiles of it' } : null };
  },
  // a text map around the engineer: one character per tile
  look(radius = 12) {
    need();
    const r = Math.max(3, Math.min(30, radius | 0)), P = G.planet, px = Math.floor(G.player.x), py = Math.floor(G.player.y), clipped = (radius | 0) > 30;
    const rows = [], ents = new Map();
    for (let y = py - r; y <= py + r; y++) {
      let row = '';
      for (let x = px - r; x <= px + r; x++) {
        if (!P.inb(x, y)) { row += ' '; continue; }
        if (x === px && y === py) { row += '@'; continue; }
        const k = P.idx(x, y), e = P.entAt(x, y);
        if (e) { ents.set(e.id, e); row += { belt: '=', splitter: '=', inserter: '%', pole: '|', stairs: '>', chest: '$', prop: '+', wall: '&', turret: '!', rival: 'X', rail: '-', sema: '/', stop: '[', lamp: ')' }[e.k] || 'B'; continue; }
        if (ruinAt(P, x, y)) { row += 'R'; continue; }
        const t = P.tile[k];
        if (P.feat[k]) row += P.feat[k] === 1 ? '^' : '0';
        else if (P.ore[k]) row += t === T_ROCK ? 'IKCSQOTWUL'[P.ore[k] - 1] : 'ikcsqotwul'[P.ore[k] - 1];
        else row += ['.', ',', ':', '~', '~', '*', '#', '_', ' ', 'd'][t];
      }
      rows.push(row);
    }
    // what a person sees zoomed all the way out (about 85 tiles each way): the nearest of each resource not on this map
    const far = {}, R2 = 85;
    for (let y = py - R2; y <= py + R2; y++) for (let x = px - R2; x <= px + R2; x++) {
      if (Math.abs(x - px) <= r && Math.abs(y - py) <= r || !P.inb(x, y)) continue;
      const k = P.idx(x, y), o = P.ore[k]; let name = null;
      if (o && P.tile[k] !== T_ROCK && !P.feat[k]) name = o === OIL ? 'oil seep' : ORE[o]; else if (ruinAt(P, x, y)) name = 'Thren ruin';
      if (!name) continue;
      const d = Math.hypot(x - px, y - py); if (!far[name] || d < far[name].d) far[name] = { x, y, d };
    }
    const farther = Object.entries(far).sort((a, b) => a[1].d - b[1].d).map(([n, f]) => `${n} ${f.x},${f.y} (${Math.round(f.d)} tiles)`);
    return { ok: true, origin: { x: px - r, y: py - r }, radius: r, ...(clipped ? { note: `radius is at most 30: this map shows 30 tiles around you; walk to see further` } : {}), depth: -G.player.z,
      ...(farther.length ? { beyondThisMap: 'nearest of each, out to 85 tiles: ' + farther.join('; ') } : {}),
      legend: 'Terrain: @ you, . grass, d platform deck, (blank) empty space round a platform, , dry grass, : sand, ~ water, * sinkhole, # rock, _ dug floor, ^ tree, 0 boulder. Letters are ore only (capital = ore inside rock): i iron, k copper, c coal, s stone, q quartz, o oil seep, t tungsten, w ice, u uranium, l lithium. R Thren ruin (mine it to dig for relics; kardashev_ruins). Buildings: = belt or splitter, % inserter, | pole, > stairs, $ chest, + timber prop, & wall, ! tower, X rival building, - rail, / rail semaphore, [ train station, ) signal lamp, B any other building (see buildings for type, top-left x,y and size).',
      map: rows, buildings: [...ents.values()].map(entInfo) };
  },
  inspect(x, y) {
    need(); fresh(); const P = G.planet; if (!P.inb(x, y)) return fail('off the map');
    const k = P.idx(x, y), e = P.entAt(x, y), c = P.z < 0 && P.caveAt(x, y);
    return { ok: true, tile: tileName(P.tile[k]), ore: P.ore[k] ? { type: ORE[P.ore[k]], amount: Math.round(P.amt[k]) } : null,
      feature: P.feat[k] ? (P.feat[k] === 1 ? 'tree' : 'boulder') : null, building: e ? entInfo(e) : null,
      ruin: (() => { const s = ruinAt(P, x, y); return s ? { kind: s.kind, name: ruinName(s), x: s.x, y: s.y, dug: s.dug, of: THREN.digs[s.kind], canDig: !ruinDigBlock(s), why: ruinDigBlock(s) || undefined } : null; })(),
      cave: c ? { water: +c.level.toFixed(3), strain: +(c.strain / STRAIN_MAX).toFixed(3) } : null };
  },
  async walkTo(x, y, { signal, timeoutMs = 20000, direct = false } = {}) {
    need(); const P = G.planet, t0 = G.time;
    // a route around obstacles when one exists; when the tile itself is closed (a tree, a building) or walled off
    // and an open tile within 3 of it can be reached, the engineer stops there instead (it is in reach all the same)
    let path = !direct && route(P, x, y), short = null;
    if (!path && !direct && P.inb(x, y) && Math.max(Math.abs(x - Math.floor(G.player.x)), Math.abs(y - Math.floor(G.player.y))) <= 90) {
      const [bx, by, bd] = closestReach(P, x, y);
      if (bd <= 3 && (bx !== Math.floor(G.player.x) || by !== Math.floor(G.player.y) || bd > 0)) { const p2 = route(P, bx, by); if (p2 || (bx === Math.floor(G.player.x) && by === Math.floor(G.player.y))) { path = p2 || [[bx, by]]; short = { x: bx, y: by, why: !walkable(P, x + 0.5, y + 0.5) ? `${x},${y} is ${tileSays(P, Math.floor(x), Math.floor(y))}` : `no open way reaches ${x},${y}`, d: bd }; } }
    }
    path = path || [[x, y]];
    if (short) { x = short.x; y = short.y; }
    // keep the corners only, so the engineer walks straight between them
    const dirAt = i => { const a = i ? path[i - 1] : [Math.floor(G.player.x), Math.floor(G.player.y)], b = path[i]; return (b[0] - a[0]) + ',' + (b[1] - a[1]); };
    const pts = path.filter((pt, i) => i === path.length - 1 || dirAt(i) !== dirAt(i + 1));
    for (const [wx, wy] of pts) {
      while ((G.time - t0) * 1000 < timeoutMs && !(signal && signal.aborted)) {
        const dx = wx + 0.5 - G.player.x, dy = wy + 0.5 - G.player.y; if (Math.hypot(dx, dy) < 0.4) break;
        const l = Math.hypot(dx, dy), px = G.player.x, py = G.player.y; analog.x = dx / l; analog.y = dy / l; await advance(30);
        if (Math.hypot(G.player.x - px, G.player.y - py) < 1e-4 && !K.manualClock) await sleep(30);
        if (Math.hypot(G.player.x - px, G.player.y - py) < 1e-4 && (G.time - t0) > 0.5) break; // stuck
      }
    }
    analog.x = analog.y = 0;
    const arrived = Math.hypot(x + 0.5 - G.player.x, y + 0.5 - G.player.y) < 0.8;
    if (arrived && short) return { ok: true, x: +G.player.x.toFixed(2), y: +G.player.y.toFixed(2), stoppedShort: `${short.why}: stopped at ${short.x},${short.y}, ${short.d.toFixed(1)} tiles from it` };
    return { ok: arrived, x: +G.player.x.toFixed(2), y: +G.player.y.toFixed(2), ...(arrived ? {} : { error: P.inb(x, y) && !walkable(P, x + 0.5, y + 0.5) && !/boxed in/.test(noRoute(P, x, y, true)) ? `${x},${y} cannot be stood on: it is ${tileSays(P, x, y)}.` + (standNear(P, x, y) ? ` Nearest tile you can stand on: ${standNear(P, x, y).join(',')}.` : ' Walk next to it instead.') : noRoute(P, x, y) }) };
  },
  // hold "mine" on a tile: ore, tree, boulder, diggable rock, or a building (picks it up)
  async mine(x, y, times = 1, { signal } = {}) {
    need(); const p = G.player;
    if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > handReach()) return fail(tooFar(x, y));
    const e0 = G.planet.entAt(x, y);
    if (e0 && e0.k !== 'rival') return fail(`${an(ITEMS[e0.type].name.toLowerCase())} stands on that tile: kardashev_pick_up removes it (mine only takes ore, trees and rock)`);
    const want = Math.max(1, Math.min(50, times | 0)), start = p.mined || 0, t0 = G.time, ev0 = G.events.length;
    p.mining = { x, y, p: 0, noEnt: true };
    const per = ruinAt(G.planet, x, y) ? ruinDigTime() + 1 : 2.5; // a ruin dig is slow
    while (!(signal && signal.aborted) && (p.mined || 0) - start < want && G.time - t0 < per * want) {
      if (!p.mining) { if ((p.mined || 0) - start === 0) break; if ((p.mined || 0) - start < want) p.mining = { x, y, p: 0, noEnt: true }; }
      await advance(40);
      if (!p.mining && (p.mined || 0) - start < want && (p.mined || 0) - start > 0) { const P = G.planet, k = P.idx(x, y), rs = ruinAt(P, x, y); if (rs ? !!ruinDigBlock(rs) : (!P.ore[k] && !P.feat[k] && !P.entAt(x, y) && !(P.tile[k] === T_ROCK && canDig(P, x, y)))) break; }
    }
    p.mining = null;
    const done = (p.mined || 0) - start;
    const rs = !done && ruinAt(G.planet, x, y);
    const full = !done && G.events.slice(ev0).some(ev => ev.type === 'full');
    return done ? { ok: true, mined: done, inventory: G.inv } : full ? fail(`could not mine ${x},${y} (${tileSays(G.planet, x, y)}): ` + pocketsSay()) : fail(rs ? (ruinDigBlock(rs) || 'could not dig the ruin') : (() => { const P = G.planet, here = tileSays(P, x, y), near = oreNear(P, Math.floor(G.player.x), Math.floor(G.player.y));
      return `nothing to mine at ${x},${y}: it is ${here}${P.tile[P.idx(x, y)] === T_ROCK && !canDig(P, x, y) ? ', and rock can only be dug from a dug-out floor tile next to it (grass or sand does not count)' : ''}.` + (near ? ` Nearest ore on open ground: ${near}.` : ' No ore on open ground within 30 tiles.'); })());
  },
  // pick a building back up, with whatever it holds
  async pickUp(x, y, { signal } = {}) {
    need(); const p = G.player, e = G.planet.entAt(x, y);
    if (!e || e.k === 'rival') return fail(`no building of yours at ${x},${y}.` + nearBuilding(x, y));
    if (reachTo(e) > handReach()) return fail(tooFar(0, 0, e));
    p.mining = { x, y, p: 0 }; const t0 = G.time;
    while (!(signal && signal.aborted) && G.planet.ents.has(e.id) && p.mining && G.time - t0 < 2) await advance(10);
    p.mining = null;
    return G.planet.ents.has(e.id) ? fail('could not pick it up') : { ok: true, picked: e.type, at: { x: e.x, y: e.y }, inventory: G.inv };
  },
  canPlace(item, x, y, dir) {
    const P = G.planet, d = dirOf(dir);
    if (!seenItem(item)) return unmet(item, Object.keys(ITEMS).filter(k => ITEMS[k].place || ITEMS[k].tile));
    if (ITEMS[item].tile) return tileItemCheck(P, item, x, y);
    if (!BUILD[item]) return 'not placeable';
    if (!(G.inv[item] > 0)) return 'none in inventory: craft it first.' + whereToGet(item);
    if (Math.hypot(x + 0.5 - G.player.x, y + 0.5 - G.player.y) > handReach()) return tooFar(x, y) + ' (Reach is measured to the top-left tile\'s centre.)';
    if (ITEMS[item].train) return !railAt(P, x, y) ? 'trains go on a rail' : trainOnTile(P, x, y) ? 'a train is already there' : '';
    const [w, h] = P.dims(item, d), p = G.player, solid = !['belt', 'splitter', 'rail', 'road', 'inserter', 'pole', 'stairs', 'prop'].includes(BUILD[item].kind);
    if (solid && p.x + 0.3 > x && p.x - 0.3 < x + w && p.y + 0.3 > y && p.y - 0.2 < y + h) { const st = (() => { for (let r = 1; r <= 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const tx = Math.floor(p.x) + i, ty = Math.floor(p.y) + j; if (Math.max(Math.abs(i), Math.abs(j)) === r && !(tx >= x && tx < x + w && ty >= y && ty < y + h) && P.inb(tx, ty) && walkable(P, tx + 0.5, ty + 0.5)) return [tx, ty]; } return null; })(); return `the engineer at ${p.x.toFixed(1)},${p.y.toFixed(1)} is standing inside that ${w}x${h} footprint` + (st ? `: kardashev_walk to ${st[0]},${st[1]} (outside it) and place again.` : '; no open tile next to it to step to.'); }
    if (P.canPlace(item, x, y, d)) return '';
    const why = blockedWhy(P, item, x, y, d), spot = freeSpotNear(P, item, x, y, d);
    return 'blocked: ' + why + (placeRule(item) ? '. ' + placeRule(item) : '') + (traitOf(P.id) ? ` ${PLANET[P.id].name} is a ${TRAIT[P.id].name.toLowerCase()}: see kardashev_planets.` : '')
      + (spot ? `. Nearest spot where it fits (${w}x${h}, facing ${['north', 'east', 'south', 'west'][d]}): x ${spot[0]}, y ${spot[1]}` : '');
  },
  // x, y = top-left tile of the building
  // end: false for a tile in the middle of a line (placeLine), so only the line's last tile turns into a belt beside it
  // your buildings inside a rival's land on its own surface, deepest first: "boiler 120,99 (4 tiles in)"
  theirLand(r) {
    const w = worldOf(r.w); if (!w) return [];
    const cx = r.hx, cy = r.hy;
    return yourEnts(w.layers[0]).map(e => [e, r.claim - Math.hypot(e.x - cx, e.y - cy)]).filter(([, d]) => d > 0).sort((a, b) => b[1] - a[1]).map(([e, d]) => `${(ITEMS[e.type] && ITEMS[e.type].name) || e.type} ${e.x},${e.y} (${Math.ceil(d)} tile${Math.ceil(d) === 1 ? '' : 's'} in)`);
  },
  place(item, x, y, dir = 'north', end = true) {
    need(); const why = API.canPlace(item, x, y, dir); if (why) return fail(why);
    const P = G.planet, d = dirOf(dir);
    if (ITEMS[item].tile) { tileItemApply(P, item, x, y); invTake(G.inv, item); K.sfx('place'); return { ok: true }; }
    if (ITEMS[item].train) {
      // the train sits on the tile given and the rails behind it (it faces dir); when they run out behind it, it slides
      // forward along the line, then is tried the other way round, so any straight run of 5 rail tiles takes it
      let t = placeTrain(P, x, y, d);
      for (const dd of [d, (d + 2) & 3]) for (let k = 1; !t && k <= 6; k++) { const tx = x + DIRS[dd][0] * k, ty = y + DIRS[dd][1] * k; if (!railAt(P, tx, ty)) break; t = placeTrain(P, tx, ty, dd === d ? d : (d + 2) & 3); }
      if (!t) t = placeTrain(P, x, y, (d + 2) & 3);
      if (!t) { let n = 0; const seen = new Set(), st = [[x, y]]; while (st.length && n < 50) { const [cx, cy] = st.pop(), k = cx + ',' + cy; if (seen.has(k) || !railAt(P, cx, cy)) continue; seen.add(k); n++; for (const nb of railNbrs(P, cx, cy)) st.push(nb); } return fail(`a train needs 5 rail tiles in a row (a locomotive at each end and 2 wagons): the rail at ${x},${y} joins ${n} rail tile${n === 1 ? '' : 's'}`); } invTake(G.inv, item); bump(G.stats.built, item); K.sfx('place'); return { ok: true, train: t.id, on: `${t.trail[0].join(',')} to ${t.trail[t.trail.length - 1].join(',')}` }; }
    const tun = BUILD[item].tunnel && BUILD[item].kind === 'belt';
    const e = BUILD[item].link ? P.placeLinked(item, x, y, d) : P.place(item, x, y, d);
    invTake(G.inv, item); bump(G.stats.built, item); K.sfx('place');
    // pair it now, so the answer can say which end it is; a pair it breaks gives what was under the ground to the pockets
    if (tun) tunnelRepair();
    const j = beltAutoJoin(P, e, end);
    const rv = rivalHere(), live = rv && rv.contact && rivalAlive(rv) && rv.state !== 'assimilated' && worldOf(rv.w) && worldOf(rv.w).layers[0] === P;
    const land = live ? rv.claim - Math.hypot(e.x - rv.hx, e.y - rv.hy) : null, vey = live ? (/^the /i.test(rv.name) ? '' : 'the ') + rv.name : '';
    const theirLand = land === null ? null : land > 0 ? `${e.x},${e.y} is ${Math.ceil(land)} tiles inside ${vey}'s land (${Math.round(rv.claim)} tiles round their capital at ${rv.hx},${rv.hy}; it grows with their industry, up to 42): each building you put down there lowers relations 0.6 a minute`
      : rv.claim - land < 42 ? `${e.x},${e.y} is ${Math.ceil(-land)} tiles outside ${vey}'s land, which grows with their industry up to 42 tiles round their capital at ${rv.hx},${rv.hy}` + (() => { const s = landSoon(rv).list.find(x => x.e === e); return s ? `: it reaches here in about ${Math.max(1, Math.round(s.inSeconds / 60))} minutes (then 0.18 a minute)` : ''; })() : null;
    return { ok: true, building: entInfo(e), entity: e, ...(theirLand ? { theirLand } : {}), ...(j ? { joined: `turned the belt at ${j.turned.x},${j.turned.y} to face ${['north', 'east', 'south', 'west'][j.dir]} so the belts meet in a corner` } : {}), ...(tun ? { tunnel: tunnelText(e) } : {}) };
  },
  // everything the game's tooltips tell a person about an item or building
  itemInfo(item) {
    const it = ITEMS[item];
    if (!seenItem(item)) { const nx = ITEMS[item] && itemNext(item); return nx ? { ok: true, id: item, name: it.name, notOpenYet: `research ${TECH[nx].name} (${nx}) brings it; the rest is told when it does` } : fail(unmet(item, Object.keys(ITEMS))); }
    const b = BUILD[item], r = RECIPES.find(r => r.out && r.out[item]);
    const o = { ok: true, id: item, name: it.name, stack: it.stack, about: DESC[item] || null };
    if (it.fuel) o.fuelJoules = it.fuel;
    if (b) { o.building = { kind: b.kind, width: b.w || 1, height: b.h || 1, rotates: !!b.rot, onePerTile: (b.w || 1) === 1 && (b.h || 1) === 1 };
      for (const k of ['power', 'out', 'burner', 'elec', 'slots', 'reach', 'supply', 'speed', 'rate', 'range', 'ammo', 'fuelItem', 'spent', 'cool', 'hp', 'dmg', 'surface', 'tunnel', 'water', 'store', 'fluid', 'only']) if (b[k] !== undefined && typeof b[k] !== 'function') o.building[k] = b[k]; }
    if (ITEMS[item].tile) o.placedOn = item === 'hull-plate' ? 'empty space next to the deck of an orbital platform' : ITEMS[item].tile === 'deck' ? 'open cloud on a gas giant, next to an existing deck' : 'sinkholes, water or lava at the surface';
    if (r && !recipeUnlocked(r) && !techShown(TECH[r.tech])) o.recipe = { research: 'further on: not open yet' };
    else if (r) o.recipe = { needs: r.in, makes: r.out, seconds: r.t, in: r.by || recipeWhere(r), research: r.tech ? (TECH[r.tech] ? TECH[r.tech].name : r.tech) : null, unlocked: recipeUnlocked(r) };
    return o;
  },
  // a straight row of one-tile buildings (belts, pipes, rails, roads, walls...) in one go
  placeLine(item, x0, y0, x1, y1, dir) {
    need(); const b = BUILD[item];
    if (!seenItem(item)) return fail(unmet(item, Object.keys(ITEMS)));
    if (![x0, y0, x1, y1].every(Number.isInteger)) return fail('give both ends as integers: x0, y0 (start) and x1, y1 (end)');
    if (b && ((b.w || 1) !== 1 || (b.h || 1) !== 1)) return fail('only one-tile buildings go in a line');
    if (x0 !== x1 && y0 !== y1) return fail('the line must be straight: same x or same y at both ends');
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) + 1; if (n > 60) return fail('at most 60 tiles at a time');
    const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0), d = dir ?? (sx > 0 ? 'east' : sx < 0 ? 'west' : sy > 0 ? 'south' : 'north');
    let placed = 0; const skipped = [], joined = [];
    for (let i = 0; i < n; i++) {
      const x = x0 + sx * i, y = y0 + sy * i, r = API.place(item, x, y, d, i === n - 1);
      if (r.ok) { placed++; if (r.joined) joined.push(r.joined); } else { skipped.push({ x, y, why: r.error }); if (/inventory|reach/.test(r.error)) break; }
    }
    return placed ? { ok: true, placed, dir: d, ...(joined.length ? { joined } : {}), ...(skipped.length ? { skipped: skipped.slice(0, 8) } : {}), left: G.inv[item] || 0 } : fail(skipped.length ? skipped[0].why : 'nothing placed');
  },
  rotate(x, y) { need(); const e = G.planet.entAt(x, y); if (!e || !BUILD[e.type].rot || e.w !== e.h) return fail('nothing rotatable there'); tunnelEmpty(e); e.dir = (e.dir + 1) & 3; G.planet.dirty = true; if (BUILD[e.type].tunnel && e.k === 'belt') tunnelRepair(); return { ok: true, building: entInfo(e) }; },
  craft(recipe, count = 1) {
    need(); const r = RECIPE[recipe]; if (!r || !seenId(recipe)) return fail(`unknown recipe ${recipe}` + idHint(recipe, RECIPES.map(q => q.id)) + ' (kardashev_recipes lists the unlocked ones)');
    if (r.by) return fail(r.by === 'silo' ? 'rocket parts are built inside a rocket silo' : 'smelted in a furnace, not crafted by hand');
    if (!recipeUnlocked(r)) return fail(`needs research: ${TECH[r.tech] ? TECH[r.tech].name + ' (' + r.tech + ')' : r.tech}`);
    const n = Math.max(1, Math.min(100, count | 0)); if (!craft(recipe, n)) return fail('not enough materials' + craftShort(recipe, n) + ' (missing parts are made automatically if the raw plates are there)');
    return { ok: true, queued: n, queue: G.queue.map(q => ({ recipe: q.id, left: q.left })), readyIn: Math.ceil(K.craftSeconds()), note: 'hand crafting runs only as game time passes: kardashev_wait {"seconds":300,"until":"crafted"} stops as soon as the queue is empty' };
  },
  recipes(search) {
    const row = r => ({ id: r.id, makes: r.out, needs: r.in, fluidsIn: r.fin, fluidsOut: r.fout, seconds: r.t, in: r.by || recipeWhere(r), canCraftNow: r.by === 'furnace' ? 0 : maxCraftable(r.id) });
    if (!search) return { ok: true, recipes: RECIPES.filter(recipeUnlocked).map(row) };
    // a search matches a recipe's id, the names and ids of what it makes and what it needs
    const q = String(search).toLowerCase(), hit = r => [r.id, ...Object.keys(r.out), ...Object.keys(r.in), ...Object.keys(r.fin || {}), ...Object.keys(r.fout || {})].some(k => k.toLowerCase().includes(q) || (ITEMS[k] && ITEMS[k].name.toLowerCase().includes(q)));
    const open = RECIPES.filter(r => recipeUnlocked(r) && hit(r)), later = RECIPES.filter(r => !recipeUnlocked(r) && r.tech && techShown(TECH[r.tech]) && hit(r));
    const res = { ok: true, search, recipes: open.map(row) };
    if (later.length) res.afterResearch = later.map(r => ({ id: r.id, makes: r.out, needs: r.in, research: `${TECH[r.tech].name} (${r.tech})${G.tech.cur === r.tech ? `, being researched: ${Math.round(100 * (G.tech.prog[r.tech] || 0) / techUnits(TECH[r.tech]))}% done` : (G.tech.queue || []).includes(r.tech) ? ', queued' : ''}` }));
    if (!open.length && !later.length) res.note = `no recipe you know of matches "${search}"; kardashev_recipes with no search lists every unlocked recipe`;
    return res;
  },
  insert(x, y, item, count = 1) {
    need(); const e = G.planet.entAt(x, y); if (!e) return fail(`no building at ${x},${y}.` + nearBuilding(x, y));
    if (reachTo(e) > handReach()) return fail(tooFar(0, 0, e));
    if (!seenItem(item)) return fail(unmet(item, Object.keys(ITEMS)));
    if (!(G.inv[item] > 0)) return fail(`you have no ${item}.` + whereToGet(item));
    const n = handInsert(e, item, Math.min(G.inv[item], Math.max(1, count | 0))); invTake(G.inv, item, n);
    return n ? { ok: true, inserted: n, building: entInfo(e) } : fail(whyRefused(e, item));
  },
  // one item into every building within reach that takes it, shared out evenly
  feed(item, { count, per, types } = {}) {
    need(); if (!seenItem(item)) return fail(unmet(item, Object.keys(ITEMS)));
    if (!(G.inv[item] > 0)) return fail(`you have no ${item}.` + whereToGet(item));
    const want = types && types.length ? new Set(types) : null, seen = new Set(), list = []; let far = 0, kept = 0;
    for (const e of G.planet.ents.values()) {
      if (seen.has(e.id) || e.k === 'belt' || e.k === 'splitter' || e.k === 'rival') continue;
      if (want ? !want.has(e.type) && !want.has(e.k) : FEED_SKIP.has(e.k)) continue;
      if (e.k === 'assembler' || e.k === 'chem' ? !(e.recipe && RECIPE[e.recipe].in[item]) && !shopFuel(e, item) : e.k === 'lab' ? !isPack(item) : e.k === 'inserter' ? !(BUILD[e.type].burner && isFuel(item)) : !accepts(e, item)) continue;
      // a blanket feed never turns a furnace over to another recipe (iron plates fed around made iron furnaces smelt steel and jam on ore)
      if (!want && e.k === 'furnace' && e.recipe && furnaceRecipeFor(item) && !isFuel(item) && e.recipe !== furnaceRecipeFor(item).id) { if (reachTo(e) <= handReach()) kept++; continue; }
      if (reachTo(e) > handReach()) { far++; continue; }
      seen.add(e.id); list.push(e);
    }
    // fuel slots hold one fuel at a time: say which buildings in reach burn another fuel, or are full of this one
    const fuelWhy = () => {
      if (!isFuel(item)) return '';
      const other = {}, full = []; let no = 0;
      for (const e of G.planet.ents.values()) {
        if (!e.fuel || !(e.fuel.n > 0) || e.k === 'rival' || (want && !want.has(e.type) && !want.has(e.k)) || reachTo(e) > handReach()) continue;
        if (e.fuel.item !== item) { (other[e.fuel.item] = other[e.fuel.item] || []).push(e); no++; } else if (!accepts(e, item)) full.push(e);
      }
      const parts = Object.entries(other).map(([f, es]) => `${es.length} hold ${f} in their fuel slot (${es.slice(0, 4).map(e => `${e.type} ${e.x},${e.y}`).join(', ')}${es.length > 4 ? ', ...' : ''})`);
      if (full.length) parts.push(`${full.length} already have a full fuel slot of ${item}`);
      return parts.length ? `: ${parts.join('; ')}${no ? `. A fuel slot takes one fuel at a time: feed ${Object.keys(other).join(' or ')} instead, or wait until it burns out` : ''}` : '';
    };
    if (!list.length) return fail(`nothing within reach (${REACH} tiles) takes ${item}${fuelWhy()}${kept ? ` (${kept} furnace${kept === 1 ? '' : 's'} smelting something else left alone: name stone-furnace in types to switch them)` : ''}${want ? ' among ' + [...want].join(', ') : ''}${far ? ` (${far} beyond reach do: walk closer)` : ''}`);
    list.sort((a, b) => a.y - b.y || a.x - b.x);
    let total = Math.min(G.inv[item], count ? Math.max(1, count | 0) : G.inv[item]);
    const each = per ? Math.max(1, per | 0) : Math.max(1, Math.floor(total / list.length)), fed = [];
    for (const e of list) {
      if (total <= 0) break;
      const n = handInsert(e, item, Math.min(each, total)); if (!n) continue;
      invTake(G.inv, item, n); total -= n; fed.push({ type: e.type, x: e.x, y: e.y, inserted: n });
    }
    return fed.length ? { ok: true, item, buildings: fed.length, inserted: fed.reduce((a, f) => a + f.inserted, 0), left: G.inv[item] || 0, fed, ...(far ? { outOfReach: `${far} more building(s) of those types are beyond reach: walk closer to feed them` } : {}), ...(kept ? { leftAlone: `${kept} furnace(s) smelting something else were not switched to ${furnaceRecipeFor(item).id}: name the furnace type in types to switch them` } : {}) } : fail(`every building within reach that takes ${item} is full${fuelWhy()}`);
  },
  // take the output of every furnace, assembler and other machine within reach (chests too if asked)
  collect({ chests = false, types } = {}) {
    need(); const want = types && types.length ? new Set(types) : null, got = {}, from = [], P = G.planet;
    // a chest an inserter loads a machine from is that machine's store: a blanket collect leaves it (it emptied feed chests)
    const feeds = new Set(); let keptFeed = 0;
    if (chests && !want) for (const i of P.ents.values()) { if (i.k !== 'inserter') continue; const en = inserterEnds(i), src = P.entAt(en.sx, en.sy), dst = P.entAt(en.tx, en.ty); if (src && dst && (src.k === 'chest' || src.k === 'hub') && dst.k !== 'chest' && dst.k !== 'hub' && dst.k !== 'belt') feeds.add(src.id); }
    for (const e of P.ents.values()) {
      if (want && !want.has(e.type) && !want.has(e.k)) continue;
      const box = e.k === 'chest' || e.k === 'hub';
      if (box && !chests && !want) continue;
      if (box && feeds.has(e.id)) { if (stacks(e.inv) > 0 && reachTo(e) <= handReach()) keptFeed++; continue; }
      if (!(e.out && e.out.n > 0) && !(box && stacks(e.inv) > 0) && !(e.recv && stacks(e.recv) > 0)) continue;
      if (reachTo(e) > handReach()) continue;
      const r = API.take(e.x, e.y); if (!r.ok || !Object.keys(r.took).length) continue;
      for (const k in r.took) got[k] = (got[k] || 0) + r.took[k];
      from.push({ type: e.type, x: e.x, y: e.y, took: r.took });
    }
    const itemTypes = want && [...want].filter(k => ITEMS[k] && !BUILD[k]);
    const kept = keptFeed ? { leftAlone: `${keptFeed} chest${keptFeed === 1 ? '' : 's'} an inserter loads a machine from (kardashev_take x,y empties one)` } : {};
    return from.length ? { ok: true, took: got, buildings: from.length, from: from.slice(0, 30), ...kept } : itemTypes && itemTypes.length ? fail(`types are building types (e.g. stone-furnace, assembler, iron-chest), not items: ${itemTypes.join(', ')}`) : { ok: true, took: {}, buildings: 0, ...kept, note: `took nothing: nothing within reach (${REACH} tiles) has output to take` + (() => { let b = null, bd = 1e9; for (const e of G.planet.ents.values()) { if (e.k === 'rival' || !(e.out && e.out.n >= 1 || e.recv && Object.keys(e.recv).length)) continue; const d = reachTo(e); if (d < bd) { bd = d; b = e; } } return b ? `: the nearest output waits in the ${ITEMS[b.type].name.toLowerCase()} at ${b.x},${b.y}, ${bd.toFixed(0)} tiles away` : ': no machine on this layer has output waiting'; })() };
  },
  // what: leave out for the output (and a chest's, lift's or silo's contents); or 'fuel', 'input',
  // 'payload' or an item id to take that back out of a machine, as its panel allows
  take(x, y, what, count) {
    need(); const e = G.planet.entAt(x, y); if (!e) return fail(`no building at ${x},${y}.` + nearBuilding(x, y));
    if (reachTo(e) > handReach()) return fail(tooFar(0, 0, e));
    // count caps how many items in all are taken (default: everything)
    let left = count > 0 ? Math.floor(count) : Infinity;
    const got = {}, give = (it, n) => { const k = Math.min(n, left); if (it && k > 0) { invAdd(G.inv, it, k); got[it] = (got[it] || 0) + k; left -= k; } return Math.max(0, k); };
    const fromSlot = key => { const sl = e[key]; if (!sl) return; sl.n -= give(sl.item, sl.n); if (!(sl.n > 0)) e[key] = null; };
    const fromInv = (inv, only) => { if (!inv) return; for (const k of Object.keys(inv)) { if (only && k !== only) continue; inv[k] -= give(k, inv[k]); if (!(inv[k] > 0)) delete inv[k]; } };
    if (what) {
      if (what === 'fuel') fromSlot('fuel');
      else if (what === 'input') fromSlot('inp');
      else if (what === 'payload') { if (e.payload) give(e.payload, 1); e.payload = null; }
      else if (ITEMS[what]) { for (const inv of [e.inv, e.recv, e.store, e.cargo]) fromInv(inv, what); for (const sl of ['out', 'inp', 'fuel']) if (e[sl] && e[sl].item === what) fromSlot(sl); }
      else return fail('what: fuel, input, payload, or an item id');
      if (Object.keys(got).length) return { ok: true, took: got };
      const hold = {}; for (const inv of [e.inv, e.store, e.cargo, e.recv]) if (inv) for (const k in inv) if (inv[k] > 0) hold[k] = (hold[k] || 0) + Math.floor(inv[k]);
      if (e.out) hold[e.out.item] = (hold[e.out.item] || 0) + Math.floor(e.out.n); if (e.fuel) hold[e.fuel.item + ' (fuel)'] = e.fuel.n; if (e.inp) hold[e.inp.item + ' (input)'] = e.inp.n;
      // a machine that makes it: say why none is ready (still crafting, or what it lacks)
      let why = '';
      const r = e.recipe && RECIPE[e.recipe];
      if (r && r.out[what]) {
        const miss = Object.keys(r.in).filter(k => ((e.inv && e.inv[k]) || 0) < r.in[k]);
        why = miss.length ? ` It makes ${what} but lacks ${miss.join(', ')} for its next craft.` : e.status === 'nopower' ? ` It makes ${what} but has no power.` : ` It makes ${what}: the next one is about ${Math.round(100 * Math.min(1, e.prog || 0))}% done.`;
      }
      return fail(`it holds no ${what}: it holds ${Object.entries(hold).map(([k, n]) => n + ' ' + k).join(', ') || 'nothing'}.${why}`);
    }
    fromSlot('out');
    if (e.k === 'silo' && e.store) fromInv(e.store);
    if (e.k === 'chest' || e.k === 'hub' || e.k === 'farm') fromInv(e.inv);
    fromInv(e.recv);
    if (Object.keys(got).length) return { ok: true, took: got };
    // nothing came out: say what the building holds and how to take it, as its panel shows
    const holds = {}, add = (it, n) => { if (it && n > 0) holds[it] = (holds[it] || 0) + n; };
    for (const inv of [e.inv, e.store, e.cargo]) if (inv) for (const k in inv) add(k, inv[k]);
    if (e.fuel) add(e.fuel.item, e.fuel.n); if (e.inp) add(e.inp.item, e.inp.n);
    if (!Object.keys(holds).length) return { ok: true, took: got, note: 'it holds nothing' };
    return { ok: true, took: got, holds, note: 'nothing came out: without what, take takes only output (and the contents of chests, lifts and silo stores). Name an item id in what to take it back out' + (e.fuel ? ', or what: "fuel"' : '') + (e.inp ? ', or what: "input"' : '') + '.' };
  },
  // a rocket silo's switches: launch by itself when ready, and the planet or platform its cargo hold flies to
  siloSettings(x, y, { auto, route } = {}) {
    need(); const e = G.planet.entAt(x, y); if (!e || e.k !== 'silo') return fail('no rocket silo there');
    if (route !== undefined) {
      if (route && !G.worlds.some(w => w.id === route)) return fail('route: the id of a colonized planet or platform (see kardashev_planets), or "" for none');
      if (route && !(G.tech.done['interplanetary-trade'] || G.plats.length)) return fail('cargo routes need Interplanetary trade research (or an orbital platform)');
      e.route = route || null; if (!e.cargo) e.cargo = {};
    }
    if (auto !== undefined) e.auto = !!auto;
    return { ok: true, building: entInfo(e) };
  },
  // what a requester chest asks the drones to bring (a stack of it)
  request(x, y, item) {
    need(); const e = G.planet.entAt(x, y); if (!e || e.k !== 'chest' || BUILD[e.type].logi !== 'requester') return fail('no requester chest there');
    if (!item) { e.req = null; return { ok: true, building: entInfo(e) }; }
    if (!ITEMS[item] || ITEMS[item].fluidOnly || ITEMS[item].payload) return fail('not an item drones can carry');
    e.req = { item, n: ITEMS[item].stack }; return { ok: true, building: entInfo(e) };
  },
  // empty a pipe network of its fluid, so another fluid can use it
  flush(x, y) {
    need(); const e = G.planet.entAt(x, y); if (!e || (e.k !== 'pipe' && e.k !== 'tank') || !e.fnet) return fail('no pipe or tank there');
    if (reachTo(e) > handReach()) return fail(tooFar(0, 0, e));
    const was = e.fnet.fluid; flushNet(e.fnet); return { ok: true, emptied: was || 'nothing' };
  },
  // refuel a freight train from the inventory, or pick it back up with its cargo (ids: inspect a station)
  train(id, action) {
    need(); const i = G.trains.findIndex(q => q.id === +id); if (i < 0) return fail('no train with that id: inspect a station to see its trains');
    const t = G.trains[i];
    if (action === 'fuel') {
      const f = ['solid-fuel', 'coal', 'wood'].find(k => G.inv[k] > 0 && (!t.fuel || t.fuel.item === k)); if (!f) return fail('you carry no solid fuel, coal or wood it can burn');
      const n = Math.min(G.inv[f], 50 - (t.fuel ? t.fuel.n : 0)); if (n <= 0) return fail('its tank is full (50)');
      invTake(G.inv, f, n); t.fuel ? t.fuel.n += n : t.fuel = { item: f, n }; return { ok: true, fuel: t.fuel };
    }
    if (action === 'pick_up') {
      for (const inv of t.invs) for (const k in inv) invAdd(G.inv, k, inv[k]); if (t.fuel) invAdd(G.inv, t.fuel.item, t.fuel.n);
      invAdd(G.inv, 'freight-train', 1); G.trains.splice(i, 1); return { ok: true, pickedUp: t.id };
    }
    return fail('action: fuel or pick_up');
  },
  // the one item a sorting inserter moves (null: none, so it stands still)
  setFilter(x, y, item) {
    need(); const e = G.planet.entAt(x, y);
    if (!e || e.k !== 'inserter' || !BUILD[e.type].sort) return fail(`no sorting inserter at ${x},${y}` + (e ? ` (it is ${tileSays(G.planet, x, y)})` : '') + '. Only sorting inserters take a filter; a splitter\'s filter is set with kardashev_splitter.' + nearBuilding(x, y, 3, b => b.k === 'inserter' && BUILD[b.type].sort));
    if (item && !seenItem(item)) return fail(unmet(item, Object.keys(ITEMS)));
    e.filter = item || null; return { ok: true, building: entInfo(e) };
  },
  // a splitter's favoured output (left or right of the way it faces) and the one item sent only that way
  splitter(x, y, favour, filter) {
    need(); const e = G.planet.entAt(x, y);
    if (!e || e.k !== 'splitter') return fail(`no splitter at ${x},${y}` + (e ? ` (it is ${tileSays(G.planet, x, y)})` : '') + '.' + nearBuilding(x, y, 3, b => b.k === 'splitter'));
    if (favour !== undefined) { if (!['left', 'right', 'none', null].includes(favour)) return fail('favour: left, right or none (left and right as seen looking the way the splitter faces)'); e.prio = favour === 'none' ? null : favour; }
    if (filter !== undefined) { if (filter && !seenItem(filter)) return fail(unmet(filter, Object.keys(ITEMS))); if (filter && !e.prio) return fail('a filter sends its item to the favoured side: give favour (left or right) as well'); e.filter = filter || null; }
    if (!e.prio) e.filter = null;
    return { ok: true, building: entInfo(e), note: e.prio ? `It fills its ${e.prio} output first${e.filter ? `; ${e.filter} goes only ${e.prio}, everything else only ${e.prio === 'left' ? 'right' : 'left'}` : ', and the other side gets the rest'}.` : 'It shares items evenly between both outputs.' };
  },
  setRecipe(x, y, recipe) {
    need(); const e = G.planet.entAt(x, y); if (!e || (e.k !== 'assembler' && e.k !== 'chem')) return fail(`no workshop, assembling machine, distiller, reactor vat or centrifuge at ${x},${y}` + (e ? ` (it is ${tileSays(G.planet, x, y)})` : '') + '.' + nearBuilding(x, y, 3, b => b.k === 'assembler' || b.k === 'chem'));
    // chemical machines (distiller, reactor vat, centrifuge) take the recipes made in them, as their panel does
    const by = e.k === 'chem' ? BUILD[e.type].makes : undefined, r = RECIPE[recipe], only = BUILD[e.type].only;
    if (only && r && !r.by && !only.includes(recipe)) return fail(`a workshop makes only basic parts: ${only.join(', ')}. ${recipe} needs an assembling machine (research Automation).`);
    if (!r || r.by !== by || !recipeUnlocked(r)) return fail(e.k === 'chem' ? `not a recipe for this machine: it makes ${RECIPES.filter(q => q.by === by && recipeUnlocked(q)).map(q => q.id).join(', ') || 'nothing unlocked yet'}` : !r || !seenId(recipe) ? `unknown recipe ${recipe}` + idHint(recipe, RECIPES.filter(q => !q.by).map(q => q.id)) : r.by ? `${recipe} is made in a ${r.by === 'vat' ? 'reactor vat' : r.by}, not an assembling machine` : `${recipe} needs research: ${r.tech}`);
    setMachineRecipe(e, recipe);
    return { ok: true, building: entInfo(e) };
  },
  research(tech, { queue = false, clear = false } = {}) { need();
    if (clear) { G.tech.queue = []; if (!tech) return { ok: true, queue: [] }; }
    const t = Object.prototype.hasOwnProperty.call(TECH, tech) && TECH[tech]; if (!t || !techShown(t)) return fail(`unknown technology ${tech}` + idHint(tech, TECHS.map(q => q.id)));
    if (t.trigger) return fail(`${t.id} is not researched in labs: it is unlocked by doing. ${t.trigger.text}${t.needs.length ? ' (after ' + t.needs.join(', ') + ')' : ''}: ${triggerCount(t)} of ${t.trigger.n} so far.${G.tech.done[t.id] ? ' It is already done.' : ''}`);
    if (queue) { const r = queueTech(t.id); return r.ok === false ? fail(r.error) : r; }
    if (!techResearchable(t)) {
      if (G.tech.done[t.id]) return fail(`${t.id} is already researched`);
      const miss = t.needs.filter(n => !G.tech.done[n]), why = [];
      if (miss.length) why.push('first research ' + miss.join(', '));
      if (t.excl && G.tech.done[t.excl]) why.push(`it excludes ${t.excl}, which you chose`);
      if (launches() < (t.launches || 0)) why.push(`it needs ${t.launches} rocket launches (you have ${launches()})`);
      if (t.minAge && G.age < AGES.findIndex(a => a.id === t.minAge)) why.push(`it needs the ${t.minAge} age`);
      return fail(`${t.id} is not available yet: ${why.join('; ') || 'its condition is not met (kardashev_manual tech says more)'}`);
    }
    // switching away from research under way pauses it: its progress is kept, and the result says so
    const was = G.tech.cur && G.tech.cur !== tech && TECH[G.tech.cur] && !G.tech.done[G.tech.cur] ? G.tech.cur : null;
    const paused = was ? { paused: `${TECH[was].name} (${was}) stopped at ${Math.round(100 * (G.tech.prog[was] || 0) / techUnits(TECH[was]))}%; its progress is kept: research it again to go on. To read a research's cost without switching, use kardashev_manual {"topic":"tech","id":"..."}; to add one after the current, queue: true` } : {};
    G.tech.cur = tech; if (G.tech.queue) G.tech.queue = G.tech.queue.filter(q => q !== tech); return { ok: true, researching: t.name, ...paused, cost: t.cost, units: techUnits(t), ...(t.repeat ? { level: techLevel(t.id) + 1 } : {}), ...(G.tech.queue && G.tech.queue.length ? { queue: G.tech.queue } : {}) }; },
  planets() {
    return { ok: true, here: G.player.w, launches: launches(), partsPerRocket: partsNeeded(), dysonSphere: Math.round(sphereDone() * 1000) / 10 + '%',
      planets: PLANETS.map(p => ({ id: p.id, name: p.name, about: p.about, orbit: p.orbit, colonized: colonized(p.id), home: !!p.home, dismantled: G.dyson.planets.includes(p.id), character: traitSummary(p.id) })),
      howToColonize: `Research Rocket silo, build a silo and feed it low density structures, rocket fuel and rocket control units (${partsNeeded()} parts a rocket). Launch survey satellites to orbit first: each brings 1,000 orbit packs. After 4 launches research Colonization, put a colony pod in the silo and launch at a planet.`,
      laterSteps: LAUNCH_STEPS.map(s => `${s.n} launches: ${s.name} (${s.text})`) };
  },
  launch(x, y, planet) {
    need(); const e = G.planet.entAt(x, y);
    if (planet === 'orbit') { const why = e && e.k === 'silo' ? launchOrbit(e) : 'that is not a rocket silo'; return why ? fail(why) : { ok: true, launched: 'orbit', launches: launches() }; }
    if (planet === 'cargo') { const why = e && e.k === 'silo' ? launchCargo(e) : 'that is not a rocket silo'; return why ? fail(why) : { ok: true, launched: 'cargo', to: e.route }; }
    const why = launchRocket(e, planet);
    return why ? fail(why) : { ok: true, launched: planet, note: `The engineer rides along. The pod lands in about ${FLIGHT.land} seconds and becomes a colony hub.` };
  },
  galaxy(near, radius) {
    const here = starOf(G.player.w), c = galaxyCounts();
    const center = near ? STAR[near] : null; if (near && !center) return fail('unknown star ' + near);
    const R = Math.max(1, Math.min(60, +radius || 15));
    const list = center ? starsNear(center.x, center.y, R).sort((a, b) => lyBetween(center, a) - lyBetween(center, b)).slice(0, 120) : STARS;
    const set = settledStars(), far = set.filter(s => s.far);
    return { ok: true, hereStar: here.id, reachLy: GALAXY.reach, yearsPerLy: 10, secondsPerLy: GALAXY.lyTime, starSphereCollectors: GALAXY.starSphere,
      galaxy: { stars: c.stars, settled: c.settled, basesYouHaveLandedOn: c.bases, spheres: c.spheres, seedShipsInFlight: c.fleets, wildSeedsInFlight: c.wild, wildSeedsShotDown: c.lost, centerLy: [+GAL.cx.toFixed(1), +GAL.cy.toFixed(1)], radiusLy: GAL.R,
        farSettledSample: far.slice(-40).map(s => ({ id: s.id, name: s.name, x: s.x, y: s.y, base: !!worldOf(s.id) })) },
      farWorlds: G.worlds.filter(w => sleepable(w)).map(w => ({ world: w.id, ...farSummary(w) })),
      stars: list.map(s => { const r = rivalOf(s.id), [near, d] = nearestSettled(s); return { id: s.id, name: s.home ? 'the Hearth' : s.name, kind: starKind(s).name, x: s.x, y: s.y, light: starKind(s).sun, settled: settled(s.id), world: s.home ? 'home' : s.id,
        lyFromNearestSettled: +d.toFixed(2), inReach: !settled(s.id) && d <= GALAXY.reach, sphere: Math.round(starSphere(s.id) * 1000) / 10 + '%', rival: r && (r.contact || settled(s.id)) ? { name: r.name, state: r.state, age: AGES[r.age].name } : null }; }),
      seedShipsInFlight: G.galaxy.fleets.filter(f => !f.wild).map(f => ({ from: f.from, to: f.to, yearsDone: Math.floor(fleetYears(f).done), yearsTotal: Math.round(fleetYears(f).total), secondsLeft: Math.max(0, Math.round(f.eta - gT())) })),
      howTo: 'Finish the Dyson sphere (Galactic Age). Research Star lifting, build a star-lifting forge (it runs on the sphere), make seed cores and a seed ship, put it in a rocket silo and launch it with kardashev_seed at a star in reach. When it lands the star is settled; travel there with kardashev_travel (world id = star id) and the seed\'s starter factory unfolds. Dyson collectors launched from a world around another star build that star\'s sphere. The galaxy holds about 26,000 stars: this list shows the 55 near home, or pass near (a star id) and radius (light-years, up to 60) to list the stars around any star. Far star ids look like g<column>_<row>. Wildseeds (research) make every settled star send seeds of its own; Wild swarms make each one build its own sphere. A base around another star runs as a summary while you are elsewhere (farWorlds): it keeps making what it made in its last two minutes, until an input runs out, and what it made waits in its hub.' };
  },
  megaprojects() {
    need();
    const list = []; for (const id in MEGA) for (const sid in G.mega[id]) list.push({ project: id, name: MEGA[id].name, star: sid, segments: megaN(id, sid), of: MEGA[id].n, done: megaDone(id, sid) });
    return { ok: true, projects: Object.entries(MEGA).map(([id, M]) => ({ id, name: M.name, what: M.what, segment: M.item, segmentsNeeded: M.n, tech: M.tech, researched: !!G.tech.done[M.tech], where: id === 'brain' ? 'a star with a finished Dyson sphere' : M.maw ? 'the Maw (launch from Cinder, world id maw)' : 'any settled star' })),
      building: list, researchSpeedFromShells: +megaResearchBonus().toFixed(2), engineLit: engineLit(), engineWatts: megaWatts(), holeTapWatts: holeTapW(),
      heatDeath: G.fade ? { aeon: Math.floor(aeonNow()) + 1, secondsPerAeon: FADE.aeon, starsShining: starsShining(), diskLevel: +diskLevel().toFixed(3), lanternBuilt: +megaFrac('lantern', 'maw').toFixed(3), lanternBank: +(G.mega.bank || 0).toFixed(3), ended: !!G.mega.ended,
        nextToGoOut: STARS.filter(s => !s.hole && starLight(s.id) > 0).sort((a, b) => starDeath(a.id) - starDeath(b.id)).slice(0, 5).map(s => ({ star: s.id, inSeconds: Math.max(0, Math.round((starDeath(s.id) - aeonNow()) * FADE.aeon)) })) } : null,
      howTo: 'Megaprojects come after Stellar engineering (Beyond age). Craft the segment item, put it in a rocket silo on a world around the star, and launch it with kardashev_launch planet "orbit": it joins that star\'s project. A finished thinking shell speeds research and unlocks Black hole engineering. A finished ringworld adds a world "ring-<star id>" you can travel to. The accretion engine around the Maw starts the Heat Death age: stars go out by class (blue first, red last) and the Maw\'s disk thins each aeon. The Last Lantern banks power while it is built: finish it and fill it to end the game.' };
  },
  seed(x, y, star) { need(); const e = G.planet.entAt(x, y); const why = launchSeed(e, star); return why ? fail(why) : { ok: true, launched: 'seed-ship', to: star, arrivesInSeconds: Math.round(G.galaxy.fleets[G.galaxy.fleets.length - 1].eta - gT()) }; },
  platforms() {
    need();
    return { ok: true, here: G.player.w, platforms: (G.plats || []).map(platInfo), stops: platStops().map(s => ({ id: s, name: locName(s), orbit: locOrbit(s), rocks: ROCK_MIX[s] ? { metal: ROCK_MIX[s][0], ice: ROCK_MIX[s][1], carbon: ROCK_MIX[s][2] } : null, sunlight: +platSunAt(s).toFixed(2) })),
      howTo: 'Research Orbital platforms, craft a platform keel, load it into a rocket silo as an orbit payload and launch it to orbit: a platform unfolds over that planet. Travel there with kardashev_travel (planet = platform id). Lay hull plates (kardashev_place) on empty space touching the deck to grow it. Rock snares catch metal, ice and carbon rock; crush them in assemblers. A silo cargo route to a platform flies cargo up while the platform is over that planet. With Platform thrusters: thrusters (fuel: rocket fuel or propellant cells) fly it with kardashev_platform_fly; rocks hit the deck in flight and in the belt unless rock deflectors shoot them down; drop chutes send what is put in them to the landing pads of the colonized planet below. A route (kardashev_platform_route) flies between stops on its own.' };
  },
  platformFly(id, to) { need(); const p = platOf(id || G.player.w); const why = p ? platFly(p, to) : 'no such platform'; return why ? fail(why) : { ok: true, platform: platInfo(p) }; },
  platformRoute(id, stops, run) { need(); const p = platOf(id || G.player.w); if (!p) return fail('no such platform'); const bad = (stops || []).find(s => !platStops().includes(s)); if (bad) return fail('unknown stop ' + bad); platRoute(p, stops, run); return { ok: true, platform: platInfo(p) }; },
  travel(planet) { need(); const why = travel(planet); return why ? fail(why) : { ok: true, travelling: planet, arrivesInSeconds: FLIGHT.land - (FLIGHT.up - 1.5) }; },
  blueprints() {
    need(); const P = G.planet, gs = ghostsOn(P);
    return { ok: true, drones: !!G.tech.done['builder-swarms'], blueprints: G.blueprints.map(b => ({ id: b.id, name: b.name, w: b.w, h: b.h, buildings: b.items.length, parts: b.items.reduce((m, i) => (m[i.t] = (m[i.t] || 0) + 1, m), {}) })),
      planned: gs.length, plannedInReach: gs.filter(g => Math.hypot(g.x + 0.5 - G.player.x, g.y + 0.5 - G.player.y) <= handReach()).length, waitingForParts: gs.filter(g => g.wait === 'nostock').length, noDockInRange: gs.filter(g => g.wait === 'nodock').length,
      how: 'Capture a box of the factory, then place the blueprint: it becomes planned buildings. Build them yourself from the inventory with kardashev_build_planned (in reach), or, after Builder swarms research, drones in a powered drone dock build each one in the dock range (12 tiles) as soon as any non-requester chest in that range holds the building. kardashev_blueprint_export gives a blueprint as a text string that kardashev_blueprint_import (in any game) turns back into a blueprint.' };
  },
  blueprintCapture(x0, y0, x1, y1, name) {
    need();
    const bp = bpCapture(G.planet, x0, y0, x1, y1, name); return bp ? { ok: true, id: bp.id, name: bp.name, w: bp.w, h: bp.h, buildings: bp.items.length } : fail('no buildings fully inside that box');
  },
  blueprintPlace(id, x, y, turns = 0) {
    need();
    const bp = G.blueprints.find(b => b.id === id); if (!bp) return fail('no blueprint with that id');
    const r = bpStamp(G.planet, bp, x, y, turns | 0); return r.planned || r.already ? { ok: true, ...r } : fail('nothing fits there');
  },
  blueprintExport(id) { need(); const bp = G.blueprints.find(b => b.id === id); return bp ? { ok: true, id: bp.id, name: bp.name, string: bpToString(bp) } : fail('no blueprint with that id'); },
  blueprintImport(str) { need(); const r = bpImport(str); return r.error ? fail(r.error) : { ok: true, id: r.bp.id, name: r.bp.name, w: r.bp.w, h: r.bp.h, buildings: r.bp.items.length }; },
  // plan a production row: buildings in a line, an inserter between each pair carrying the first's output into the
  // next, and (for electric ones) a pole in each gap. It becomes planned buildings, as a blueprint does.
  planRow(x, y, dir, steps, poles = true) {
    need(); const P = G.planet, d = dirOf(dir), horiz = d === 1 || d === 3, s = d === 1 || d === 2 ? 1 : -1;
    if (!Array.isArray(steps) || steps.length < 2 || steps.length > 12) return fail('steps: 2 to 12 buildings, each {item, recipe}');
    for (const st of steps) {
      if (!st || !BUILD[st.item] || !seenItem(st.item)) return fail(`no building ${st && st.item}` + idHint(st && st.item, Object.keys(BUILD)));
      if (['belt', 'splitter', 'rail', 'road', 'inserter', 'pole', 'stairs', 'prop', 'pipe'].includes(BUILD[st.item].kind)) return fail(`${st.item} is not a machine or chest: a row holds machines, labs and chests`);
      if (st.recipe && (!RECIPE[st.recipe] || !seenId(st.recipe))) return fail(`unknown recipe ${st.recipe}` + idHint(st.recipe, Object.keys(RECIPE)));
    }
    const items = []; let lo = null, hi = null;
    steps.forEach((st, i) => {
      const [w, h] = P.dims(st.item, 0), len = horiz ? w : h;
      let a0;
      if (i === 0) a0 = horiz ? x : y;
      else { const prev = steps[i - 1], [pw, ph] = P.dims(prev.item, 0), cross = Math.min(horiz ? ph : pw, horiz ? h : w);
        const gap = s > 0 ? hi + 1 : lo - 1; a0 = s > 0 ? gap + 1 : gap - len;
        const io = cross >= 2 ? 1 : 0, ins = horiz ? [gap, y + io] : [x + io, gap];
        items.push({ t: 'inserter', x: ins[0], y: ins[1], d });
        if (poles) { const po = io === 1 ? 0 : -1; items.push({ t: 'pole', x: horiz ? gap : x + po, y: horiz ? y + po : gap }); } }
      lo = a0; hi = a0 + len - 1;
      items.push({ t: st.item, x: horiz ? a0 : x, y: horiz ? y : a0, d: 0, r: st.recipe || undefined });
    });
    // everything must fit, or nothing is planned
    const bad = [];
    for (const it of items) { const e = P.entAt(it.x, it.y); if (e && e.type === it.t && e.x === it.x && e.y === it.y) continue;
      if (!P.canPlace(it.t, it.x, it.y, it.d, true)) { const [w, h] = P.dims(it.t, it.d); let why = ''; for (let j = 0; j < h && !why; j++) for (let k = 0; k < w && !why; k++) { const t = tileSays(P, it.x + k, it.y + j); if (!/^(grass|dry|sand|open)/.test(t) && !/tree|boulder/.test(t)) why = `${it.x + k},${it.y + j} is ${t}`; } bad.push(`${it.t} at ${it.x},${it.y}` + (why ? ` (${why})` : '')); } }
    if (bad.length) return fail(`the row does not fit, nothing planned: ${bad.slice(0, 6).join('; ')}. Pick another start, or clear the way (kardashev_pick_up old buildings).`);
    const r = bpStamp(P, { w: 1, h: 1, items }, 0, 0, 0);
    const needs = {}; for (const it of items) needs[it.t] = (needs[it.t] || 0) + 1;
    const missing = Object.fromEntries(Object.entries(needs).filter(([k, n]) => (G.inv[k] || 0) < n).map(([k, n]) => [k, n - (G.inv[k] || 0)]));
    return { ok: true, planned: r.planned, already: r.already, buildings: items.map(i => ({ item: i.t, x: i.x, y: i.y, ...(i.t === 'inserter' ? { dir: ['north', 'east', 'south', 'west'][i.d] } : {}), ...(i.r ? { recipe: i.r } : {}) })), needs, ...(Object.keys(missing).length ? { missing } : {}),
      note: 'Planned only. Stand within reach and run kardashev_build_planned to build them from your inventory (walk along the row for a long one). The first building still needs its input and the last one an output (a chest, belt or inserter); electric ones need the row\'s poles linked to your power.' };
  },
  buildPlanned() { need(); const r = buildGhostsInReach(G.planet); return { ok: true, built: r.built, missing: r.missing, left: ghostsOn(G.planet).length }; },
  // items made and used per minute, from the production history
  production(range = '10m', planet = null, limit = 30) {
    need(); if (!FLOW_RES.some(R => R.id === range)) return fail('range is one of ' + FLOW_RES.map(R => R.id).join(', '));
    if (planet && !G.worlds.some(w => w.id === planet)) return fail('no colony on ' + planet);
    const t = flowTable(range, planet), R = FLOW_RES.find(r => r.id === range);
    const r2 = v => v >= 100 ? Math.round(v) : Math.round(v * 100) / 100;
    return { ok: true, range, planet: planet || 'all', minutes: t.minutes, pointSeconds: R.sec, worlds: flowWorlds(),
      items: t.rows.slice(0, Math.max(1, limit | 0)).map(r => ({ item: r.item, madePerMin: r2(r.made), usedPerMin: r2(r.used), netPerMin: r2(r.made - r.used) })),
      note: 'Per-minute averages over the window. Fluids are named fl-<fluid>. A negative net means the stock of that item is falling.' };
  },
  productionHistory(item, range = '10m', planet = null) {
    need(); if (!FLOW_RES.some(R => R.id === range)) return fail('range is one of ' + FLOW_RES.map(R => R.id).join(', '));
    const R = FLOW_RES.find(r => r.id === range), per = 60 / R.sec, s = flowSeries(range, planet);
    const r2 = v => Math.round(v * per * 100) / 100;
    return { ok: true, item, range, pointSeconds: R.sec, oldestFirst: true, made: s.map(b => r2(b.p[item] || 0)), used: s.map(b => r2(b.c[item] || 0)) };
  },
  cancelPlans() { need(); const gs = ghostsOn(G.planet); for (const g of gs) cancelGhost(g); return { ok: true, cancelled: gs.length }; },
  rivals() {
    need();
    return { ok: true, rivals: Object.values(G.rivals || {}).map(r => ({ planet: r.w, name: r.name, met: r.contact, state: r.state, smogOverThem: (() => { const w = worldOf(r.w); return w ? `${Math.round(w.smogRival || 0)} (your smoke angers them x${smogFelt(w).toFixed(2)}; trees between soak it up)` : null; })(), treaty: r.treaty, relations: Math.round(r.rel), mood: REL_TEXT(r.rel), age: AGES[Math.min(r.age, AGES.length - 1)].name, industry: Math.round(r.ind), yourStrength: Math.round(yourStrength(r.w)), warScore: r.state === 'war' ? Math.round(r.score) : null, surrendered: !!r.surrender, capital: { x: r.hx, y: r.hy, w: 5, h: 5 }, claimRadius: Math.round(r.claim), yourBuildingsInTheirLand: r.border || 0, ...(r.border ? { whichInTheirLand: API.theirLand(r).slice(0, 12) } : {}), claimGrows: 'their land grows with their industry, up to 42 tiles round the capital', ...(rivalAlive(r) && r.contact && r.state !== 'assimilated' ? (() => { const s = landSoon(r); return { claimIn10Minutes: Math.round(s.claim), landSoon: s.list.slice(0, 12).map(x => `${(ITEMS[x.e.type] && ITEMS[x.e.type].name) || x.e.type} ${x.e.x},${x.e.y} in ~${Math.max(1, Math.round(x.inSeconds / 60))} min`) }; })() : {}), yourBuildingsTheyGrewOver: Math.max(0, (r.border || 0) - (r.borderPlaced || 0)), yourBuildingsYouPutInTheirLand: r.borderPlaced || 0,
      raids: r.state === 'war' ? 'at war: raids every few minutes until beaten or peace' : 'below -40 they raid. When they turn hostile they say so and the first raid waits 90 s. A raid razes a few buildings (3, +2 per age of theirs, +1 per earlier raid up to +4), nearest their capital first, then goes home; it turns back at once if relations climb above -40',
      ...(r.raid ? { raid: { fighters: (G.units || []).filter(u => !u.dead && u.w === r.w && u.side === 'rival').length, razed: r.raid.razed, goingHome: !!r.raid.recalled, ...(r.state === 'war' ? {} : { razesUpTo: r.raid.budget }) } } : {}),
      ...(r.wasHostile && r.state !== 'war' && r.raidAt > G.time && !r.raid ? { nextRaidIn: Math.ceil(r.raidAt - G.time) } : {}), relationsPerMinute: Object.fromEntries((r.why || []).map(([k, v]) => [k, +(v * 60).toFixed(2)])), settlesNear: Math.round(r.settle || 0), lately: (r.news || []).filter(n => G.time - n[2] < 600).map(([what, change]) => ({ what, change })), theirMorale: worldOf(r.w) ? Math.round(rivalMood(r, worldOf(r.w))) : null, yourSmokePerHour: worldOf(r.w) ? +smokePerHour(worldOf(r.w)).toFixed(2) : 0, yourShareOfSmoke: worldOf(r.w) ? +climateShare(worldOf(r.w)).toFixed(2) : 0, theirSmokePerHour: rivalAlive(r) && r.state !== 'assimilated' ? +((r.theirSmoke || 0) * 3600).toFixed(2) : 0,
      ...(r.accord ? { accord: accordInfo(r) } : rivalAlive(r) && r.contact && r.state !== 'assimilated' ? { accord: null, accordTalks: accordWhyNot(r) || `open: diplomacy accord. You keep under ${Math.round(accordCap() * 3600)} climate damage an hour on ${r.w}; they start under the same cap and cut theirs to ${ACCORD.theirFloor} an hour within ${ACCORD.theirCut / 60} minutes (below what the world heals by itself); your burners there burn ${ACCORD.filterFuel}x fuel for ${ACCORD.filterSmoke}x smoke; +${ACCORD.sign} relations now and +${+(ACCORD.rel * 60).toFixed(1)} a minute while it holds; the cap counts after ${ACCORD.grace / 60} minutes; over it for ${ACCORD.breach} s and it breaks (${ACCORD.broke}); leaving costs ${ACCORD.leave}` } : {}),
      ...(G.time < (r.cause || 0) ? { theyBrokeTheAccord: `a war you declare on them in the next ${Math.ceil((r.cause - G.time) / 60)} minutes costs nothing with the other peoples` } : {}), giftReadyIn: Math.max(0, Math.ceil((r.giftAt || -1e9) + LINK.giftEvery - G.time)) })),
      squads: G.units.filter(u => u.side === 'you').length, raiders: G.units.filter(u => u.side === 'rival').length, lost: G.lost,
      how: 'Your smoke (fuel burnt on their planet) brings their scouts early and sours relations a little every second; relationsPerMinute lists every reason. diplomacy gift hands over 20 of a good they value (from your pockets) for a quick boost, every 90 s. When hostile (relations < -40) they raid, and a blackout or a storm brings the next raid forward. If your towns are 10+ morale happier than theirs, their families move into your homes (that is also how your first cottages fill); below morale 25 your people leave for them. Storms they blame on you (when most of the smoke lately is yours) cost relations; climate damage over 40 angers them only for your share of the smoke (yourShareOfSmoke), never for theirs (theirSmokePerHour). Climate talks (diplomacy accord, relations -40 or better): both sides keep their smoke under one cap, your burners there burn more fuel for half the smoke, their growth slows; keep under the cap or it breaks (relations -25); if they walk out (relations below -40) a war on them costs nothing with the other peoples for 30 minutes. Their works make their smoke: razing works in a war cuts it, beating them ends it. Trade posts sell to the rival and raise relations; keep out of their land and keep climate damage low. Pact at relations >= 0, alliance at >= 60, union (peaceful assimilation) at >= 90 if you are at least half as strong. At war, gun towers (rifle rounds) and laser towers defend; barracks train squads, then attack. War score +100: they surrender (assimilate or raze). -100: you are assimilated and the game ends.' };
  },
  diplomacy(planet, action) {
    need(); const r = rivalOf(planet), before = r ? r.rel : 0, why = rivalDo(planet, action);
    if (why) return fail(why);
    const out = { ok: true, rival: API.rivals().rivals.find(q => q.planet === planet) };
    // a gift's worth falls with the gifts given lately (links.js giveGift): say what this one did and what the next will
    if (action === 'gift' && r) {
      const nx = giftFor(r), worth = nx ? LINK.giftRel * Math.max(1, TRADE_VALUE(nx) / 2) / (1 + Math.max(0, (r.gifts || 0) - LINK.giftEvery / 600) * 0.5) : 0;
      out.gift = { relationsGained: +(r.rel - before).toFixed(1), next: nx ? `the next gift (${nx}, in ${LINK.giftEvery} s) would add about ${worth.toFixed(1)}; gifts close together are worth less, and each 10 minutes without one restores one gift's worth` : `nothing they value left in your pockets (${LINK.giftN} of one good)` };
    }
    return out;
  },
  // join two buildings with a signal wire (or cut the wire if they are joined). For comparators and reckoners the tile picks the end: back tile reads, front tile sends.
  wire(ax, ay, bx, by) {
    need(); const P = G.planet, a = P.entAt(ax, ay), b = P.entAt(bx, by);
    if (!G.tech.done['signal-wiring'] && !(G.inv['signal-wire'] > 0)) return fail('research Signal wiring first');
    for (const [x, y] of [[ax, ay], [bx, by]]) if (Math.hypot(x + 0.5 - G.player.x, y + 0.5 - G.player.y) > handReach()) return fail(`out of reach: ${x},${y} is ${Math.hypot(x + 0.5 - G.player.x, y + 0.5 - G.player.y).toFixed(1)} tiles from the engineer; reach is ${REACH}`);
    const r = wireToggle(P, a, a ? portAt(a, ax, ay) : 0, b, b ? portAt(b, bx, by) : 0);
    return r.ok ? { ok: true, cut: r.cut, a: entInfo(a), b: entInfo(b) } : fail(r.error);
  },
  // set the wire logic of a building: a condition (inserter, belt, station, lamp, comparator), a station mode, a dial box's numbers, a comparator's output, a reckoner's sum
  logic(x, y, o = {}) {
    need(); const e = G.planet.entAt(x, y); if (!e || !['inserter', 'belt', 'stop', 'lamp', 'dial', 'combi'].includes(e.k)) return fail('no inserter, belt, station, lamp, dial box, comparator or reckoner there');
    const sigOk = k => !k || ITEMS[k]; const bad = [];
    const expr = (c, ops) => { if (!c) return undefined; if (!c.signal) return null; if (!sigOk(c.signal) || !sigOk(c.signal2)) bad.push('unknown signal'); const op = c.op || ops[0]; if (!ops.includes(op)) bad.push('op must be one of ' + ops.join(' ')); const r = { a: c.signal, op, b: c.value | 0 }; if (c.signal2) r.bs = c.signal2; return r; };
    const cond = expr(o.condition, COND_OPS), calc = o.calc && expr(o.calc, CALC_OPS);
    if (bad.length) return fail(bad[0]);
    if (cond !== undefined) { if (cond) e.cond = cond; else { delete e.cond; e.on = undefined; e.halt = false; e.closed = false; e.holdTrain = undefined; } }
    if (o.mode && e.k === 'stop') e.condMode = o.mode === 'leave' ? 'leave' : 'open';
    if (o.dial && e.k === 'dial') e.dial = o.dial.slice(0, 3).map(d => d && sigOk(d.signal) ? { s: d.signal, n: d.count | 0 } : null);
    if (o.on !== undefined && e.k === 'dial') e.dialOn = !!o.on;
    if (e.k === 'combi' && o.output) { if (!sigOk(o.output)) return fail('unknown signal'); if (BUILD[e.type].mode === 'cmp') { e.sigOut = o.output; e.outCount = !!o.outputCount; } else if (calc) calc.out = o.output; }
    if (e.k === 'combi' && calc && BUILD[e.type].mode === 'calc') e.calc = { ...calc, out: calc.out || o.output || (e.calc && e.calc.out) };
    return { ok: true, building: entInfo(e) };
  },
  climate() {
    need();
    return { ok: true, here: G.player.w, planets: G.worlds.map(w => { const s = weatherOf(w), sc = ecoState().scar[w.id]; return { planet: w.id, damage: +climateOf(w).toFixed(1), storm: s ? STORMS[s.kind].name : null, stormSecondsLeft: s ? Math.round(s.dur - s.t) : null, forest: +forestShare(w).toFixed(2), barrenTiles: sc ? Object.keys(sc).length : 0, ...((() => { const r = rivalOf(w.id); return r && r.contact ? { smokePerHour: { yours: +smokePerHour(w).toFixed(2), theirs: +((rivalAlive(r) && r.state !== 'assimilated' ? r.theirSmoke || 0 : 0) * 3600).toFixed(2), yourShareLately: +climateShare(w).toFixed(2) }, ...(r.accord ? { accord: accordInfo(r) } : {}) } : {}; })()) }; }),
      shortcuts: SHORTCUTS.filter(s => techShown(TECH[s.id])).map(s => ({ tech: s.id, researched: !!G.tech.done[s.id], onHere: shortcutOn(s.id, curWorld()), switchable: shortcutSwitchable(s.id), buys: s.buys, costs: s.costs, cleanPath: s.clean })),
      weather: RISK.map(r => ({ from: r[0], text: r[2] })),
      how: 'Damage is per planet. Shortcuts are switched per planet. Storms destroy surface buildings for good; force fields (4 MW, 16 MW in a storm) shield 12 tiles at full power; lightning rods draw lightning within 7. Water wheels, tree nurseries, land reclaimers, scrubbers, clean engines and shielded breaking are the clean paths. smokePerHour splits the smoke on a world between you and its rival: they blame you only for yours. A climate accord with them (kardashev_diplomacy accord) caps both.' };
  },
  shortcut(tech, on, planet) { need(); const why = setShortcut(tech, !!on, planet || G.player.w); return why ? fail(why) : API.climate(); },
  people() {
    need();
    return { ok: true, here: G.player.w, total: Math.floor(popTotal()), colonistsPerPod: PEOPLE.colonists,
      planets: G.worlds.filter(w => homesOf(w).length).map(w => { const m = moraleOf(w), hs = homesOf(w); return { planet: w.id, people: Math.floor(m.pop), room: hs.reduce((s, e) => s + homeCap(e), 0), morale: Math.round(m.morale), why: Object.fromEntries(m.why.map(([k, v]) => [k, Math.round(v)])), homes: hs.length, hungryHomes: hs.filter(e => e.hungry && e.pop > 1).map(e => ({ x: e.x, y: e.y, z: e.z })) }; }),
      foodPoints: PEOPLE.food, eatsPerPersonPerMinute: 60 / PEOPLE.eatEvery,
      how: `Research Housing. Homes (cottage 6, row houses 24, tower block 120, arcology 1000) fill with people while they are fed and morale is 40 or more. Each person eats 1 food point a minute: grain 1, bread 4 (2 grain in a furnace), meal pack 6. Feed homes by inserter, or put food in a market hall: it supplies every home within 12 tiles (a colony hub feeds homes within 10). Farms grow grain (slower on harsh worlds and with climate damage); greenhouses grow anywhere with power. Morale starts at 50: fed +10, varied food +5 a kind, taverns (+12, 9 tiles) and broadcast towers (+15, 20 tiles), trees nearby; hunger -35, smoke from burner drills, stone furnaces and boilers within ${PEOPLE.smokeR} tiles -4 each, no power, climate damage, storms, war and mourning hurt. Workers speed up assemblers, furnaces, drills, labs and silos within a home's reach, up to +${PEOPLE.maxBoost * 100}% a machine; below morale 25 they strike and slow them down. A colony pod takes ${PEOPLE.colonists} people from the planet it launches from. Assimilated rivals keep their town and join your workforce.` };
  },
  stairs() { need(); return useStairs() ? { ok: true, depth: -G.player.z, x: Math.floor(G.player.x), y: Math.floor(G.player.y) } : (() => { let b = null, bd = 1e9; for (const e of G.planet.ents.values()) if (e.k === 'stairs') { const d = Math.hypot(e.x + 0.5 - G.player.x, e.y + 0.5 - G.player.y); if (d < bd) { bd = d; b = e; } }
    return fail('stand on mine stairs or on a tile next to them first: ' + (b ? `the nearest stairs on this layer are at ${b.x},${b.y} and you stand on ${Math.floor(G.player.x)},${Math.floor(G.player.y)}${b.pair ? ` (kardashev_walk to ${b.x},${b.y})` : ' (not linked yet)'}` : 'there are none on this layer (craft and place mine-stairs)')); })(); },
};
K.api = API;
K.route = route; K.closestReach = closestReach; // the Try panel's tap-to-walk (lab.js)

// ---------- WebMCP: let AI agents in the browser play through the same actions ----------
const xy = { x: { type: 'integer', description: 'tile column' }, y: { type: 'integer', description: 'tile row' } };
const strip = o => { const { entity, ...rest } = o; return rest; };
const TOOLS = [
  { name: 'kardashev_state', description: 'Read the game state: engineer position and depth, inventory, crafting queue, current milestone, research, power, and cave water/strain when underground. Call this first. only: list the parts you want (e.g. ["inventory","goal","hud"]) to get just those.', inputSchema: { type: 'object', properties: { only: { type: 'array', items: { type: 'string' }, description: 'optional: the top-level parts to return, e.g. ["inventory","goal","research","power","hud","progress"]; leave out for all' } } }, annotations: { readOnlyHint: true }, run: a => API.state(a) },
  { name: 'kardashev_look', description: 'A text map of the tiles around the engineer (one character per tile, with a legend) plus the buildings in view. radius is at most 30 tiles; walk to see further. Coordinates are absolute: map row 0 column 0 is at origin.', inputSchema: { type: 'object', properties: { radius: { type: 'integer', minimum: 3, maximum: 30, default: 12 } } }, annotations: { readOnlyHint: true }, run: a => API.look(a.radius) },
  { name: 'kardashev_inspect', description: 'Details of one tile on the current layer: terrain, ore and amount, tree or boulder, building with status and contents, cave water.', inputSchema: { type: 'object', properties: xy, required: ['x', 'y'] }, annotations: { readOnlyHint: true }, run: a => API.inspect(a.x, a.y) },
  { name: 'kardashev_walk', description: 'Walk the engineer to a tile, routing around trees, rock, water and buildings (up to 90 tiles away). Fails if no open route exists.', inputSchema: { type: 'object', properties: xy, required: ['x', 'y'] }, run: (a, s) => API.walkTo(a.x, a.y, { signal: s }) },
  { name: 'kardashev_mine', description: 'Mine a tile within 14 tiles: ore, trees (wood), boulders, rock next to dug floor (digs a tunnel), or a Thren ruin (digs it for relics, about 2.5 s a dig). It refuses a tile with a building on it: use kardashev_pick_up for that.', inputSchema: { type: 'object', properties: { ...xy, times: { type: 'integer', minimum: 1, maximum: 50, default: 1 } }, required: ['x', 'y'] }, run: (a, s) => API.mine(a.x, a.y, a.times || 1, { signal: s }) },
  { name: 'kardashev_place', description: 'Place a building from the inventory with its top-left corner at x,y. dir is where it faces: drills and inserters output that way, belts move items that way.', inputSchema: { type: 'object', properties: { item: { type: 'string', description: 'id of a building in your inventory, e.g. stone-furnace (kardashev_state lists the inventory)' }, ...xy, dir: { type: 'string', enum: ['north', 'east', 'south', 'west'], default: 'north' } }, required: ['item', 'x', 'y'] }, run: a => strip(API.place(a.item, a.x, a.y, a.dir)) },
  { name: 'kardashev_place_line', description: 'Place a straight row of a one-tile building (belt, pipe, rail, road, wall, pole, landfill) from x0,y0 to x1,y1, every tile within reach. Belts face along the line unless dir is given. Skips blocked tiles and stops when out of items or reach.', inputSchema: { type: 'object', properties: { item: { type: 'string', description: 'id of a one-tile building in your inventory, e.g. belt' }, x0: { type: 'integer' }, y0: { type: 'integer' }, x1: { type: 'integer' }, y1: { type: 'integer' }, dir: { type: 'string', enum: ['north', 'east', 'south', 'west'] } }, required: ['item', 'x0', 'y0', 'x1', 'y1'] }, run: a => API.placeLine(a.item, a.x0, a.y0, a.x1, a.y1, a.dir) },
  { name: 'kardashev_manual', description: 'The game manual: with no topic, the goal and the list of topics; "goal" (the ages, and the milestones done, current and next few, with hints), "links" (how the systems feed each other: smoke, relations, raids, blackouts, morale, storms, cave-ins), "tech" (the research you can see so far, or one with id), and one topic per system (basics, caves, belts, fluids, power, oil, research, trains, signals, space, climate, people, rivals, ...). The same facts a person reads in tooltips, panels and research texts.', inputSchema: { type: 'object', properties: { topic: { type: 'string' }, id: { type: 'string', description: 'with topic "tech": a research id' } } }, annotations: { readOnlyHint: true }, run: a => manual(a.topic, a.id) },
  { name: 'kardashev_item_info', description: 'What an item or building is: its size in tiles, whether it rotates, how it is placed and used (the same text as the in-game tooltip), its recipe and the research that unlocks it.', inputSchema: { type: 'object', properties: { item: { type: 'string', description: 'item id, e.g. iron-plate' } }, required: ['item'] }, annotations: { readOnlyHint: true }, run: a => API.itemInfo(a.item) },
  { name: 'kardashev_pick_up', description: 'Pick a building back up (any tile of it) into the inventory, with its fuel and contents. kardashev_mine never removes buildings.', inputSchema: { type: 'object', properties: xy, required: ['x', 'y'] }, run: (a, s) => API.pickUp(a.x, a.y, { signal: s }) },
  { name: 'kardashev_rotate', description: 'Turn a placed belt, inserter or drill a quarter turn clockwise.', inputSchema: { type: 'object', properties: xy, required: ['x', 'y'] }, run: a => API.rotate(a.x, a.y) },
  { name: 'kardashev_recipes', description: 'List unlocked recipes with ingredients (fluidsIn and fluidsOut for distillers and reactor vats, by pipe), the machine that makes them and how many can be hand-crafted now. With search, only the recipes whose id, product or ingredient matches it (by id or name), plus matching ones that a known research will unlock and how far that research is.', inputSchema: { type: 'object', properties: { search: { type: 'string' } } }, annotations: { readOnlyHint: true }, run: a => API.recipes(a && a.search) },
  { name: 'kardashev_craft', description: 'Queue hand-crafting of a recipe. count is how many times the recipe runs, not how many items: a recipe that makes 2 gives 2 per run (kardashev_recipes shows what each run makes). Missing intermediates (gears, cables, circuits) are crafted automatically.', inputSchema: { type: 'object', properties: { recipe: { type: 'string', description: 'recipe id from kardashev_recipes, e.g. iron-gear' }, count: { type: 'integer', minimum: 1, maximum: 100, default: 1, description: 'how many times the recipe runs (default 1)' } }, required: ['recipe'] }, run: a => API.craft(a.recipe, a.count || 1) },
  { name: 'kardashev_insert', description: 'Put items from the inventory into a building within reach (fuel, ore, ingredients, science packs). By hand an assembler takes any amount of its recipe\'s ingredients and a lab any amount of packs; furnaces, boilers and drills hold 50 fuel. To fill many buildings at once use kardashev_feed.', inputSchema: { type: 'object', properties: { ...xy, item: { type: 'string', description: 'item id, e.g. iron-plate' }, count: { type: 'integer', minimum: 1, default: 1 } }, required: ['x', 'y', 'item'] }, run: a => API.insert(a.x, a.y, a.item, a.count || 1) },
  { name: 'kardashev_feed', description: 'Put one item into every machine within reach that takes it, shared out evenly: coal into all furnaces, boilers and burner drills, ore into furnaces, plates into the assemblers whose recipe needs them, packs into labs. count caps the total (default: all you carry), per sets how many each building gets, types limits it to some building types (e.g. ["stone-furnace"]); chests, lifts, silos, homes and other stores are filled only when named in types.', inputSchema: { type: 'object', properties: { item: { type: 'string', description: 'item id, e.g. iron-plate' }, count: { type: 'integer', minimum: 1 }, per: { type: 'integer', minimum: 1 }, types: { type: 'array', items: { type: 'string' } } }, required: ['item'] }, run: a => API.feed(a.item, a) },
  { name: 'kardashev_collect', description: 'Take the output of every furnace, assembler and other machine within reach, and what arrived at any lift end, into the inventory. chests: true empties chests too, except a chest an inserter loads a machine from; types limits it to some building types.', inputSchema: { type: 'object', properties: { chests: { type: 'boolean', default: false }, types: { type: 'array', items: { type: 'string' } } } }, run: a => API.collect(a || {}) },
  { name: 'kardashev_take', description: 'Take the output of a furnace or assembler, or everything in a chest, lift or silo store within reach, into the inventory. what takes something else back out instead: "fuel", "input" (a furnace\'s ore), "payload", or an item id (from an assembler, lab or other machine).', inputSchema: { type: 'object', properties: { ...xy, what: { type: 'string', description: 'optional: fuel, input, payload, or an item id to take back out' }, count: { type: 'integer', minimum: 1, description: 'optional: take at most this many items in all (default: everything)' } }, required: ['x', 'y'] }, run: a => API.take(a.x, a.y, a.what, a.count) },
  { name: 'kardashev_silo_settings', description: 'Set a rocket silo\'s switches: auto (true: launch by itself whenever a rocket is ready with an orbit payload or cargo for its route) and route (the planet or platform id its cargo hold flies to, "" for none; needs Interplanetary trade research or a platform).', inputSchema: { type: 'object', properties: { ...xy, auto: { type: 'boolean' }, route: { type: 'string' } }, required: ['x', 'y'] }, run: a => API.siloSettings(a.x, a.y, a) },
  { name: 'kardashev_request', description: 'Choose what a requester chest asks logistics drones to bring (a stack of that item). Leave item out to clear the request.', inputSchema: { type: 'object', properties: { ...xy, item: { type: 'string', description: 'item id, e.g. iron-plate' } }, required: ['x', 'y'] }, run: a => API.request(a.x, a.y, a.item) },
  { name: 'kardashev_flush', description: 'Empty the pipe network through the pipe or tank at x,y of its fluid, so it can carry another fluid.', inputSchema: { type: 'object', properties: xy, required: ['x', 'y'] }, run: a => API.flush(a.x, a.y) },
  { name: 'kardashev_train', description: 'Refuel a freight train from your inventory (action "fuel": solid fuel, coal or wood, up to 50) or pick it back up with its cargo and fuel (action "pick_up"). kardashev_inspect on a station lists the trains on that layer with their ids.', inputSchema: { type: 'object', properties: { id: { type: 'integer' }, action: { type: 'string', enum: ['fuel', 'pick_up'] } }, required: ['id', 'action'] }, run: a => API.train(a.id, a.action) },
  { name: 'kardashev_set_filter', description: 'Set the one item a sorting inserter moves (item null: nothing). It takes only that item, off a mixed belt or out of a chest.', inputSchema: { type: 'object', properties: { ...xy, item: { type: ['string', 'null'] } }, required: ['x', 'y', 'item'] }, run: a => API.setFilter(a.x, a.y, a.item) },
  { name: 'kardashev_splitter', description: 'Set a splitter: favour left or right (as seen looking the way it faces) fills that output first and sends the rest to the other; none shares evenly. filter (needs a favour) sends one item only to the favoured side and everything else only to the other.', inputSchema: { type: 'object', properties: { ...xy, favour: { type: 'string', enum: ['left', 'right', 'none'] }, filter: { type: ['string', 'null'] } }, required: ['x', 'y'] }, run: a => API.splitter(a.x, a.y, a.favour, a.filter) },
  { name: 'kardashev_set_recipe', description: 'Choose what an assembling machine, distiller, reactor vat or centrifuge makes.', inputSchema: { type: 'object', properties: { ...xy, recipe: { type: 'string' } }, required: ['x', 'y', 'recipe'] }, run: a => API.setRecipe(a.x, a.y, a.recipe) },
  { name: 'kardashev_research', description: 'Pick the technology labs work on. queue: true adds it to the end of the research queue instead (labs start the next one in the queue when one finishes; a research may be queued once what it needs is done or queued ahead of it). clear: true empties the queue. Research unlocked by doing (trigger) is never researched in labs.', inputSchema: { type: 'object', properties: { tech: { type: 'string', description: 'research id, e.g. automation (kardashev_state research.available lists what can start now)' }, queue: { type: 'boolean' }, clear: { type: 'boolean' } } }, run: a => API.research(a.tech, a) },
  { name: 'kardashev_planets', description: 'The planets of the home system: which are colonized, where the engineer is, how to colonize the others, and the rules of the strange worlds (Ashen is a lava world, Nix an ice world, Moru a gas giant with no ground).', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true }, run: () => API.planets() },
  { name: 'kardashev_launch', description: 'Launch the rocket in the silo at x,y (any tile of it). planet: a planet id to send a colony pod (the engineer rides along and a colony starts), "orbit" for a survey satellite, Dyson collector, mining ship or platform keel, or "cargo" to fly the cargo hold along the silo route to a landing pad. Call kardashev_planets for how many parts a rocket takes now.', inputSchema: { type: 'object', properties: { ...xy, planet: { type: 'string', enum: [...PLANETS.filter(p => !p.home).map(p => p.id), 'orbit', 'cargo'] } }, required: ['x', 'y', 'planet'] }, run: a => API.launch(a.x, a.y, a.planet) },
  { name: 'kardashev_galaxy', description: 'The galaxy map: the stars near home (or, with near and radius, the stars around any star), which are settled, in reach of a seed ship, their spheres and civilizations, seed ships in flight, counts for the whole galaxy of about 26,000 stars, and how each base around another star is doing while you are away.', inputSchema: { type: 'object', properties: { near: { type: 'string', description: 'a star id: list the stars around it instead of the ones near home' }, radius: { type: 'number', description: 'light-years around near, 1 to 60 (default 15)' } } }, run: a => API.galaxy(a.near, a.radius) },
  { name: 'kardashev_megaprojects', description: 'Megaprojects around stars (thinking shells, ringworlds, the accretion engine and the Last Lantern around the Maw): what each needs and gives, how far each one stands, and in the Heat Death age the aeon, the stars still shining and the Lantern\'s bank.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true }, run: () => API.megaprojects() },
  { name: 'kardashev_seed', description: 'Launch the seed ship in the silo at x,y (any tile of it) at a star id (see kardashev_galaxy). It flies for decades and lands a starter factory there.', inputSchema: { type: 'object', properties: { ...xy, star: { type: 'string' } }, required: ['x', 'y', 'star'] }, run: a => API.seed(a.x, a.y, a.star) },
  { name: 'kardashev_travel', description: 'Fly the shuttle to another colonized planet (from the surface), or take the courier to a settled star system (use the star id).', inputSchema: { type: 'object', properties: { planet: { type: 'string', description: 'planet id, star id, or platform id (plat-1, plat-2...)' } }, required: ['planet'] }, run: a => API.travel(a.planet) },
  { name: 'kardashev_platforms', description: 'Orbital platforms: where each is, deck size, mass, thrusters, fuel, snares, deflectors, chutes and route; the places a platform can fly to with their rock mix and sunlight; and how platforms work.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true }, run: () => API.platforms() },
  { name: 'kardashev_platform_fly', description: 'Fly an orbital platform (default: the one the engineer is on) to a planet of the home system or "belt" (the asteroid belt). Needs Platform thrusters research and a fuelled thruster on its deck.', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, to: { type: 'string', enum: [...PLANETS.map(p => p.id), 'belt'] } }, required: ['to'] }, run: a => API.platformFly(a.platform, a.to) },
  { name: 'kardashev_platform_route', description: 'Give an orbital platform a route: stops in order (planet ids or "belt"). With run true it waits 20 s at each stop (and lets its drop chutes empty), then flies on, round and round.', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, stops: { type: 'array', items: { type: 'string' } }, run: { type: 'boolean' } }, required: ['stops'] }, run: a => API.platformRoute(a.platform, a.stops, a.run) },
  { name: 'kardashev_blueprints', description: 'List saved blueprints and how many planned buildings on this layer are waiting for drones or parts.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true }, run: () => API.blueprints() },
  { name: 'kardashev_blueprint_capture', description: 'Save every building fully inside the box x0,y0 to x1,y1 (tile corners, inclusive) as a blueprint, with directions, recipes and requests.', inputSchema: { type: 'object', properties: { x0: { type: 'integer' }, y0: { type: 'integer' }, x1: { type: 'integer' }, y1: { type: 'integer' }, name: { type: 'string' } }, required: ['x0', 'y0', 'x1', 'y1'] }, run: a => API.blueprintCapture(a.x0, a.y0, a.x1, a.y1, a.name) },
  { name: 'kardashev_blueprint_place', description: 'Stamp a blueprint with its top-left corner at x,y, turned clockwise a number of quarter turns. It becomes planned buildings: build them from the inventory with kardashev_build_planned, or drones (after Builder swarms) build them from chests in their dock range as the parts arrive. Trees and boulders in the way are cleared.', inputSchema: { type: 'object', properties: { id: { type: 'integer' }, ...xy, turns: { type: 'integer', minimum: 0, maximum: 3, default: 0 } }, required: ['id', 'x', 'y'] }, run: a => API.blueprintPlace(a.id, a.x, a.y, a.turns || 0) },
  { name: 'kardashev_blueprint_export', description: 'A saved blueprint as one line of text (starts KDBP1.) that can be shared and pasted into any game with kardashev_blueprint_import.', inputSchema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] }, annotations: { readOnlyHint: true }, run: a => API.blueprintExport(a.id) },
  { name: 'kardashev_blueprint_import', description: 'Save a blueprint from a blueprint string (starts KDBP1.). Returns its new id for kardashev_blueprint_place.', inputSchema: { type: 'object', properties: { string: { type: 'string' } }, required: ['string'] }, run: a => API.blueprintImport(a.string) },
  { name: 'kardashev_plan_row', description: 'Plan a production row: 2 to 12 machines, labs or chests in a straight line from the first one\'s top-left x,y towards dir, with an inserter between each pair carrying items from one into the next (facing dir) and a pole in each gap. Each step is {item, recipe}. Nothing is built yet: it lays planned buildings, like a blueprint, for kardashev_build_planned. Fails, planning nothing, if any of it does not fit. Example: {"x":90,"y":80,"dir":"east","steps":[{"item":"assembler","recipe":"iron-gear"},{"item":"assembler","recipe":"red-science"},{"item":"lab"}]} plans a gear machine feeding a pack machine feeding a lab.', inputSchema: { type: 'object', properties: { ...xy, dir: { type: 'string', enum: ['north', 'east', 'south', 'west'] }, steps: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, recipe: { type: 'string' } }, required: ['item'] } }, poles: { type: 'boolean', default: true } }, required: ['x', 'y', 'dir', 'steps'] }, run: a => API.planRow(a.x, a.y, a.dir, a.steps, a.poles !== false) },
  { name: 'kardashev_build_planned', description: 'Build every planned (blueprint) building within reach of the engineer from the inventory, with its planned direction, recipe and requests. Says which buildings were missing.', inputSchema: { type: 'object', properties: {} }, run: () => API.buildPlanned() },
  { name: 'kardashev_production', description: 'Production statistics: items (and fluids, as fl-<fluid>) made and used per minute, averaged over the last 10 minutes, hour or 10 hours of game time, on one colonized planet or all of them. Busiest first.', inputSchema: { type: 'object', properties: { range: { type: 'string', enum: ['10m', '1h', '10h'], default: '10m' }, planet: { type: 'string', description: 'a colonized planet or platform id; leave out for all' }, limit: { type: 'integer', minimum: 1, maximum: 200, default: 30 } } }, annotations: { readOnlyHint: true }, run: a => API.production(a.range || '10m', a.planet || null, a.limit || 30) },
  { name: 'kardashev_production_history', description: 'The made and used per-minute history of one item (120 points at most, oldest first: 5 s apart for 10m, 30 s for 1h, 5 min for 10h).', inputSchema: { type: 'object', properties: { item: { type: 'string' }, range: { type: 'string', enum: ['10m', '1h', '10h'], default: '10m' }, planet: { type: 'string' } }, required: ['item'] }, annotations: { readOnlyHint: true }, run: a => API.productionHistory(a.item, a.range || '10m', a.planet || null) },
  { name: 'kardashev_cancel_plans', description: 'Cancel every planned (not yet built) building on the current layer.', inputSchema: { type: 'object', properties: {} }, run: () => API.cancelPlans() },
  { name: 'kardashev_rivals', description: 'The rival civilization on each planet: met or not, relations, treaties, age, strength, war score, where their capital is, and how diplomacy and war work.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true }, run: () => API.rivals() },
  { name: 'kardashev_diplomacy', description: 'Act toward the rival on a planet: gift (20 of the most valued good in your pockets, at most every 90 s, raises relations; gifts close together are worth less, the result says what the next would add), pact, alliance, union (peaceful assimilation), war, peace, attack (send every trained squad), relic (give back a Thren relic from your pockets: +12, less each time, and they grow from it), accord (climate talks: both sides cap their smoke on that planet; kardashev_rivals accordTalks says the terms), leave-accord, and after a surrender: assimilate or raze.', inputSchema: { type: 'object', properties: { planet: { type: 'string', description: 'a planet id, or the id of a star whose world you have landed on' }, action: { type: 'string', enum: ['gift', 'pact', 'alliance', 'union', 'accord', 'leave-accord', 'war', 'peace', 'attack', 'relic', 'assimilate', 'raze'] } }, required: ['planet', 'action'] }, run: a => API.diplomacy(a.planet, a.action) },
  { name: 'kardashev_wire', description: 'Join two buildings with a signal wire (12 tiles at most, uses one signal wire), or cut the wire if they are already joined. Wireable: chests, belts, inserters, train stations, lamps, dial boxes, comparators, reckoners and poles (poles relay). On a comparator or reckoner the tile you name picks the end: the back tile reads, the front tile (where it faces) sends. A network carries the sum of what its members send: chest contents, items on a belt, a stopped train\'s cargo plus sig-t = 1 at a station, dial box numbers and comparator/reckoner results.', inputSchema: { type: 'object', properties: { ax: { type: 'integer' }, ay: { type: 'integer' }, bx: { type: 'integer' }, by: { type: 'integer' } }, required: ['ax', 'ay', 'bx', 'by'] }, run: a => API.wire(a.ax, a.ay, a.bx, a.by) },
  { name: 'kardashev_logic', description: 'Set the wire logic of the building at x,y. condition {signal, op (> < = ≥ ≤ ≠), value or signal2} switches an inserter, belt or lamp, opens a station (mode "open": closed stations are skipped) or holds trains until it holds (mode "leave"); signal null clears it. Dial box: dial [{signal, count}] up to 3, on true/false. Comparator: condition plus output signal and outputCount (send the count read instead of 1). Reckoner: calc {signal, op (+ − × ÷ %), value or signal2} and output signal. Signals are item ids or sig-a, sig-b, sig-c, sig-t.', inputSchema: { type: 'object', properties: { ...xy, condition: { type: ['object', 'null'] }, mode: { type: 'string', enum: ['open', 'leave'] }, dial: { type: 'array' }, on: { type: 'boolean' }, output: { type: 'string' }, outputCount: { type: 'boolean' }, calc: { type: 'object' } }, required: ['x', 'y'] }, run: a => API.logic(a.x, a.y, a) },
  { name: 'kardashev_climate', description: 'Climate damage, current storm, forest cover and barren ground on every colonized planet; which shortcut techs are on here, what each buys and costs, and the clean path around it.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true }, run: () => API.climate() },
  { name: 'kardashev_shortcut', description: 'Switch a researched shortcut tech on or off on a planet (default: where the engineer is). Off is slower and cleaner. Planet breaking can only be shielded after Shielded breaking.', inputSchema: { type: 'object', properties: { tech: { type: 'string', description: 'id of a shortcut research you have done (kardashev_climate lists them)' }, on: { type: 'boolean' }, planet: { type: 'string' } }, required: ['tech', 'on'] }, run: a => API.shortcut(a.tech, a.on, a.planet) },
  { name: 'kardashev_people', description: 'People on every planet: how many live there, room in homes, morale and what moves it, hungry homes, and how housing, food and workers work.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true }, run: () => API.people() },
  { name: 'kardashev_ruins', description: 'Thren ruins and the Call: every ruin you have seen (planet, kind, top-left x,y of its 3x3, how far it is dug, who dug it, whether it lies in a rival\'s land), relics in your pockets and held by rivals, the Thren research (paid in relics in labs), and the signal from Vigil: how much is read, its fragments, the choice and the verdict.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true }, run: () => ruinsReport() },
  { name: 'kardashev_ruin_act', description: 'Act on the Thren ruins and the Call: relight (an uncovered weather ward at x,y, any tile of it: needs Weather wards research, 100 steel plates and 50 circuits, and the engineer near it), answer (reply to the fully read Call with 12 relics; the Thren then judge your record), or silence (do not answer; the strongest rival may answer instead).', inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['relight', 'answer', 'silence'] }, ...xy }, required: ['action'] }, run: a => { need(); let arg; if (a.action === 'relight') { const s = ruinAt(G.planet, a.x | 0, a.y | 0); if (!s) return fail('no ruin at that tile on this layer'); arg = s.id; } const why = ruinAct(a.action, arg); return why ? fail(why) : { ok: true, ruins: ruinsBrief() }; } },
  // a bug report: in a benchmark run the harness writes it into the run log (bench/run-log.mjs act), at no cost in
  // actions or game time; in a person's browser it opens the report dialog, filled in, for the person to send or save
  { name: 'kardashev_report_bug', description: 'Report something in the game or its tools that looks broken: a short title, what you expected and what happened instead. It costs no action and no game time, at most 10 a run, and cannot be a step of kardashev_batch.', inputSchema: { type: 'object', properties: { title: { type: 'string', maxLength: 120 }, expected: { type: 'string', maxLength: 300 }, actual: { type: 'string', maxLength: 600 } }, required: ['title'] },
    run: a => { if (!a || !String(a.title || '').trim()) return fail('title: say in a few words what looks broken'); if (K.bugReport && !K.manualClock) { K.bugReport.open({ note: [a.title, a.actual].filter(Boolean).join('\n').slice(0, 1000), expected: String(a.expected || '').slice(0, 300) }); return { ok: true, note: 'the report dialog is open, filled in: the person at this browser sends or saves it' }; } return { ok: true, note: 'noted' }; } },
  { name: 'kardashev_stairs', description: 'Take the mine stairs next to the engineer, down or up a layer.', inputSchema: { type: 'object', properties: {} }, run: () => API.stairs() },
];
// Several actions in one call: cheaper for an agent (one round trip, one reply to
// read) and the same game. Steps run in order and stop at the first failure,
// unless keepGoing: then every step runs and the failed ones are listed.
// Each step is still one action, for any budget a benchmark keeps.
const BATCH_MAX = 20;
const compact = (r, full) => {
  if (!r || typeof r !== 'object') return r;
  const o = { ...r }; delete o.entity;
  if (full) return o;
  const j = JSON.stringify(o);
  return j.length <= 400 ? o : { ok: o.ok, ...(o.error ? { error: o.error } : {}), ...(o.ignored ? { ignored: o.ignored } : {}), ...(o.theirLand ? { theirLand: o.theirLand } : {}), note: 'result shortened in a batch: read it with its own call' };
};
async function runBatch(steps, signal, one, keepGoing) {
  if (!Array.isArray(steps) || !steps.length) return fail('steps: give a list of {tool, input}');
  if (steps.length > BATCH_MAX) return fail('at most ' + BATCH_MAX + ' steps in one batch');
  const results = [], failed = [];
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i] || {}, name = String(st.tool || ''), extra = Object.keys(st).filter(k => k !== 'tool' && k !== 'input');
    const tool = name.startsWith('kardashev_') ? name : 'kardashev_' + name;
    let r;
    if (tool === 'kardashev_batch') r = fail('a batch cannot hold another batch');
    else if (extra.length) r = fail(`each step is {tool, input}: put ${extra.map(k => '"' + k + '"').join(', ')} inside "input" (e.g. {"tool":"mine","input":{"x":3,"y":4}})`);
    else if (signal && signal.aborted) r = fail('cancelled');
    else {
      try { r = await one(tool, st.input || {}, signal); } catch (e) { r = fail(String(e && e.message || e)); }
    }
    const bad = !r || r.ok === false, last = i === steps.length - 1 || bad;
    results.push({ step: i + 1, tool, ...compact(r, last) });
    if (bad) failed.push(i + 1);
    if (bad && (!keepGoing || (signal && signal.aborted))) return { ok: false, ran: i + 1, of: steps.length, stoppedAt: i + 1, results };
  }
  return failed.length ? { ok: false, ran: steps.length, of: steps.length, failed, results } : { ok: true, ran: steps.length, of: steps.length, results };
}
const runOne = (tool, input, signal) => {
  const t = TOOLS.find(t => t.name === tool);
  return t ? t.run(input, signal) : fail('unknown tool ' + tool);
};
TOOLS.push({ name: 'kardashev_batch', description: 'Run up to ' + BATCH_MAX + ' actions in order in one call, e.g. walk, mine, place, insert. Each step is {tool, input} with any other tool name and its input. Stops at the first step that fails, unless keepGoing is true: then every step runs and failed lists the steps that failed. Returns a short result per step (the last step and any failed one in full). In the benchmark a whole batch counts as one action.',
  inputSchema: { type: 'object', properties: { steps: { type: 'array', minItems: 1, maxItems: BATCH_MAX, items: { type: 'object', properties: { tool: { type: 'string', description: 'a tool name, e.g. kardashev_mine (the kardashev_ prefix may be left out)' }, input: { type: 'object' } }, required: ['tool'] } }, keepGoing: { type: 'boolean', description: 'optional: run the later steps even when one fails' } }, required: ['steps'] },
  run: (a, s) => runBatch(a.steps, s, runOne, !!a.keepGoing) });
K.runBatch = runBatch;
// seconds of hand crafting still queued (updateCrafting in sim.js)
K.craftSeconds = () => G.queue.reduce((a, q) => a + (q.left - q.p) * Math.max(0.15, RECIPE[q.id].t * 0.75), 0);
// kardashev_wait {until}: a wait that ends early, as a person stops watching when the thing they wait for happens.
// start() is read before the wait; done(s0) is checked after every tick (bench/game.mjs and replay.js)
K.WAIT_UNTIL = ['crafted', 'research', 'milestone'];
K.waitStart = () => ({ goal: G.goal, done: Object.keys(G.tech.done).length });
K.waitDone = (until, s0) => until === 'crafted' ? !G.queue.length : until === 'research' ? Object.keys(G.tech.done).length > s0.done : until === 'milestone' ? G.goal > s0.goal : false;
// WebMCP: the page offers the tools that are open (disclosure.js), and more as systems open
const registered = new Set();
async function registerWebMCP() {
  const mc = document.modelContext || navigator.modelContext;
  if (!mc || !mc.registerTool) return false;
  for (const t of TOOLS) {
    if (registered.has(t.name) || (K.toolOpen && !K.toolOpen(t.name))) continue;
    registered.add(t.name);
    const { run, ...def } = t;
    try {
      await mc.registerTool({ ...def, execute: async (input, opts) => { try { const r = await run(input || {}, opts && opts.signal); return JSON.stringify(r); } catch (e) { return JSON.stringify({ ok: false, error: String(e && e.message || e) }); } } });
    } catch (e) { console.warn('WebMCP tool not registered', t.name, e); }
  }
  return true;
}
// What happened while a call played out, in words an agent can act on: the game shows people
// these as toasts and sounds, which an agent never sees. Losses are summed up by building type.
const NEWS_SKIP = new Set(['gain', 'crafted', 'dig', 'dust', 'creak', 'closewin', 'pickup', 'layer', 'wet', 'sapling', 'dronebuilt', 'rockhit', 'stormhit', 'strike', 'warhit', 'full', 'collector', 'miner']);
const plain = h => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
K.news = evs => {
  const out = [], lost = {}, where = new Set(), which = [], theirs = {}; let raidHits = 0;
  for (const ev of evs) {
    if (ev.type === 'warhit' && !ev.rival) raidHits++;
    // a rival's own buildings coming down (a union, a war won, your squads) are not your losses
    if (ev.type === 'fall' && ev.e && BUILD[ev.e.type] && BUILD[ev.e.type].rival) { theirs[ev.e.type] = (theirs[ev.e.type] || 0) + 1; continue; }
    if (ev.type === 'fall' && ev.e) { lost[ev.e.type] = (lost[ev.e.type] || 0) + 1; where.add(`${ev.e.x},${ev.e.y}`); which.push(`${ev.e.type} ${ev.e.x},${ev.e.y}`); continue; }
    if (ev.type === 'full' && !out.some(o => o.type === 'full')) { out.push({ type: 'full', note: `pockets full: ${PLAYER_SLOTS} stacks is all the engineer can carry; what did not fit was not taken` }); continue; }
    if (NEWS_SKIP.has(ev.type)) continue;
    const o = { type: ev.type };
    for (const k in ev) if (k !== 'type' && k !== 'e' && k !== 'ms' && k !== 'cols' && typeof ev[k] !== 'object') o[k] = k === 'html' ? plain(ev[k]) : typeof ev[k] === 'number' ? Math.round(ev[k] * 10) / 10 : ev[k];
    if (ev.type === 'goal' && ev.goal && ev.goal.name) o.milestone = ev.goal.name;
    if (ev.type === 'contact') o.note = 'a rival people has met you: see kardashev_rivals';
    if (ev.type === 'raid') o.note = `raiders are coming for your buildings near ${Math.round(ev.x)}, ${Math.round(ev.y)}` + (ev.budget ? `: they mean to raze about ${ev.budget} buildings, nearest their capital first, then go home; they turn back at once if relations climb above -40 (kardashev_diplomacy gift, trade posts). Turrets and walls stop them` : ': at war they keep coming until beaten: turrets, walls, squads, or offer peace') + ' (kardashev_rivals raid)';
    if (ev.type === 'ultimatum') { const r = rivalOf(ev.id); o.note = `${r ? rivalCap(r) : 'The rival'} turned hostile (relations ${Math.round(ev.rel)}): their first raid comes in ${ev.in} seconds unless relations climb back above -40 first (a gift, a trade post, fewer buildings in their land). kardashev_rivals lists what moves them.`; }
    if (ev.type === 'lost') o.note = G.lost ? gameOverText() : 'the game is over: you lost the war';
    if (ev.type === 'accord') o.note = `climate accord signed: each side keeps its smoke on ${ev.id} under ${ev.cap} climate damage an hour; your burners there burn a quarter more fuel for half the smoke; the cap counts in ${Math.round(ev.grace / 60)} minutes (kardashev_rivals accord)`;
    if (ev.type === 'accord-offer') o.note = `the rival proposes climate talks: climate damage is ${ev.climate} and ${100 - ev.share}% of the smoke lately is theirs. kardashev_diplomacy accord caps both sides (kardashev_rivals accordTalks has the terms)`;
    if (ev.type === 'accord-warn') o.note = `over the climate accord's cap: your smoke ${ev.you} an hour, cap ${ev.cap}. It breaks in about ${Math.ceil(ev.left)} s over the cap (relations -25): scrubbers, fewer burners, clean power`;
    if (ev.type === 'accord-end') o.note = ev.why === 'them' ? 'the rival walked out of the climate accord (relations below -40): their smoke is unchecked again; for 30 minutes a war you declare on them costs nothing with the other peoples' : ev.why === 'breach' ? 'you broke the climate accord: your smoke stayed over the cap. Relations -25, no new talks for an hour' : 'you left the climate accord: relations -10';
    if (ev.type === 'ultimatum-off') o.note = 'relations climbed back above -40 in time: the raid they threatened is off';
    if (ev.type === 'raidover') o.note = `the raid is over: they razed ${ev.razed} building${ev.razed === 1 ? '' : 's'} and ` + (ev.why === 'relations' ? 'turned back because relations climbed above -40' : ev.why === 'budget' ? 'went home, their point made; the next comes while relations stay below -40' : 'the last of them fell');
    out.push(o);
  }
  const nTheirs = Object.values(theirs).reduce((a, b) => a + b, 0);
  if (nTheirs) { const joined = out.find(o => o.type === 'assimilated'); if (joined) { joined.theirBuildingsCleared = nTheirs; joined.note = `their outposts, works, towers and walls (${nTheirs}) came down; their capital stays and works for you now (none of your own buildings were lost)`; } else out.push({ type: 'rival-buildings-down', n: nTheirs, byType: theirs, note: 'buildings of a rival people came down; none of them were yours' }); }
  const n = Object.values(lost).reduce((a, b) => a + b, 0);
  if (n) out.unshift({ type: 'buildings-lost', n, byType: lost, cause: raidHits ? 'raiders destroyed them (see kardashev_rivals)' : 'cave-ins, storms, eruptions or sagging decks (see the other news)', near: [...where].slice(0, 6), which: which.slice(0, 16).join(', ') + (which.length > 16 ? ` and ${which.length - 16} more` : '') });
  return out.slice(0, 20);
};
// The things a person notices change on screen between two moments: power going out or back,
// a new warning in the warnings card, the rival's mood or war, a storm, a strike. game.mjs reads
// K.status() before each call and adds K.changes(before, after) to its news.
K.status = () => { const h = hud(), pt = powerTrouble().filter(p => p.net !== null), r = rivalHere(); return { power: pt.length ? pt[0].why : null, warnings: h.warnings.map(x => x.warning), mood: h.rival && h.rival.mood, war: h.rival && h.rival.state, storm: h.climate.storm, strike: !!(h.people && h.people.strike), land: r && r.contact && rivalAlive(r) ? r.border || 0 : 0, claim: r ? Math.round(r.claim || 0) : 0, soon: r && r.contact && rivalAlive(r) && r.state !== 'assimilated' ? landSoon(r).list.length : 0 }; };
K.changes = (a, b) => {
  const out = [];
  if (b.power && b.power !== a.power) out.push({ type: 'power-out', why: b.power });
  if (!b.power && a.power) out.push({ type: 'power-back' });
  for (const t of b.warnings) if (!a.warnings.includes(t)) out.push({ type: 'warning', text: t, note: 'kardashev_state hud.warnings says where' });
  if (b.mood && a.mood && b.mood !== a.mood) out.push({ type: 'relations', from: a.mood, to: b.mood, note: b.mood === 'hostile' || b.mood === 'furious' ? 'below -40 they raid: see kardashev_rivals' : b.mood === 'cold' ? 'cold (-20 to -40): below -40 they turn hostile and raid' : undefined });
  if (b.war !== a.war && a.war !== undefined && b.war) out.push({ type: 'rival-state', from: a.war, to: b.war });
  if (b.storm && b.storm !== a.storm) out.push({ type: 'storm', storm: b.storm });
  if (!b.storm && a.storm) out.push({ type: 'storm-over' });
  if (b.strike && !a.strike) out.push({ type: 'strike', note: 'morale below 25: workers slow machines down (kardashev_people)' });
  // the rival's land grows with their industry and can swallow buildings that stood outside it (a person sees the border move on the map);
  // a building placed inside it is told by the place result itself (theirLand)
  // ... and a person sees it coming: their land will reach these buildings in the next 10 minutes
  if ((b.soon || 0) > (a.soon || 0)) { const r = rivalHere(); if (r) { const s = landSoon(r); out.push({ type: 'land-ahead', n: s.list.length, note: `${rivalCap(r)}'s land grows with their industry (now ${Math.round(r.claim)} tiles round their capital at ${r.hx},${r.hy}, ${Math.round(s.claim)} in 10 minutes, up to 42). It will reach ${s.list.length} of your building${s.list.length === 1 ? '' : 's'}: ${s.list.slice(0, 4).map(x => `${(ITEMS[x.e.type] && ITEMS[x.e.type].name) || x.e.type} ${x.e.x},${x.e.y} in ~${Math.max(1, Math.round(x.inSeconds / 60))} min`).join(', ')}${s.list.length > 4 ? ` and ${s.list.length - 4} more (kardashev_rivals landSoon)` : ''}. Each one their land grows over lowers relations 0.18 a minute; one you put down inside it, 0.6.` }); } }
  if ((b.land || 0) > (a.land || 0) && (b.claim || 0) > (a.claim || 0)) { const r = rivalHere(); if (r) out.push({ type: 'their-land', n: b.land, added: b.land - (a.land || 0), note: `${b.land} of your buildings now stand in ${/^the /i.test(r.name) ? '' : 'the '}${r.name}'s land (${Math.round(r.claim)} tiles round their capital at ${r.hx},${r.hy}; it grows with their industry, up to 42): each one it grew over lowers relations 0.18 a minute, each you put down inside it 0.6. Which: ${API.theirLand(r).slice(0, 4).join(', ')}${b.land > 4 ? ` and ${b.land - 4} more (kardashev_rivals whichInTheirLand)` : ''}.` }); }
  return out;
};
// Reminders (benchmark rules v4): now and then, mostly when nothing moves, a question that asks the
// player to look into why: no milestone or research for a long time, a machine that has stood still,
// a building fed by hand over and over, the same failure again and again. Questions, never advice.
// Worked out from the game state and the calls alone, so a run replays exactly; not saved.
// the weakest link (supply-graph.js): where a machine's chain, or the nearest lab's, still needs a hand or has a gap
const gapMore = (gs, where) => gs.length > 1 ? ` (${gs.length - 1} more: ${where})` : '';
const gapOf = e => { try { const gs = supplyGaps(supplyGraph(G.planet), e, new Map()); return gs.length ? ` Its chain breaks at ${gapLine(gs[0])}${gapMore(gs, `kardashev_supply {"x":${e.x},"y":${e.y}}`)}.` : ''; } catch (err) { return ''; } };
const loopGap = () => { try { const a = closedLoopAdvice(); return a && !a.selfFed && a.gaps.length ? ` The lab nearest to a closed loop is ${a.lab}; its chain breaks at ${a.gaps[0]}${gapMore(a.gaps, 'kardashev_state goal.closestLoop')}.` : ''; } catch (err) { return ''; } };
// the hand routes behind a reminder (supply.js): what was carried from where to where, and what it cost
const handRoutesSay = () => { const r = K.handRoutes ? K.handRoutes(REMIND.handWin, 3) : []; return r.length ? ` Your busiest hand routes (each one is a link your factory lacks; kardashev_supply shows what feeds every machine): ${r.map(K.handRouteLine).join('; ')}.` : ''; };
const handFrom = (e, item) => { const r = K.handRoutes ? K.handRoutes(REMIND.handWin, 20).find(x => x.item === item && new RegExp(`(^|[ (])${e.x},${e.y}([ )]|$)`).test(x.to)) : null; return r ? ` You carried it from ${r.from}${r.tilesApart !== undefined ? `, ${r.tilesApart} tiles away` : ''} (${r.items} items, ${r.handSeconds} s of hand time).` : ''; };
const REMIND = { gap: 300, kindGap: 600, still: 1200, idle: 300, handN: 8, handWin: 1800, handShare: 0.3, failN: 3, waiting: 600, raidEta: 15 };
// calls that only read or let time pass: 10 minutes of nothing else is 'only waiting'
const RM_PASSIVE = new Set(['wait', 'state', 'look', 'inspect', 'manual', 'item_info', 'recipes', 'rivals', 'planets', 'galaxy', 'production', 'production_history', 'climate', 'people', 'blueprints', 'platforms', 'megaprojects', 'ruins', 'supply'].map(n => 'kardashev_' + n));
let RM = null;
const rmReset = () => { RM = { at: -1e9, kind: {}, hand: new Map(), idle: new Map(), fail: { sig: '', n: 0, said: 0 }, t: G.time, act: G.time, asked: new Map(), rp: [], spent: [] }; };
// game seconds spent moving items by hand, over the last hour
const handSpent = (t0, sec) => { if (!RM || G.time < RM.t) rmReset(); RM.spent.push([t0, sec]); while (RM.spent.length && RM.spent[0][0] < G.time - 3600) RM.spent.shift(); };
const handSince = from => RM && RM.spent ? RM.spent.reduce((a, [t, v]) => a + (t >= from ? v : 0), 0) : 0;
// one building is asked about again only after 30 minutes, then 60, 120... (per kind of question)
const rmAsk = (kind, id, t) => { const k = kind + ':' + id, a = RM.asked.get(k); return !a || t >= a.next; };
const rmAsked = (kind, id, t) => { const k = kind + ':' + id, a = RM.asked.get(k), n = a ? a.n + 1 : 0; RM.asked.set(k, { n, next: t + 1800 * 2 ** n }); };
K.onHandFed = (e, item) => {
  if (!RM || G.time < RM.t) rmReset(); RM.t = G.time;
  const key = e.id + ':' + item, l = RM.hand.get(key) || [];
  l.push(G.time); while (l.length && l[0] < G.time - REMIND.handWin) l.shift();
  RM.hand.set(key, l); RM.handEnt = RM.handEnt || new Map(); RM.handEnt.set(key, { e, item });
};
const IDLE_WHY = { noinput: 'has had no input', blocked: 'has had its output full', nopower: 'has had no power', nofuel: 'has had no fuel', norecipe: 'has had no recipe', fullpipe: 'has stopped with an output fluid that has nowhere to go' };
// sample machines that stand still (call this often: every call, and every 10 s of a wait)
K.remindSample = () => {
  if (!RM || G.time < RM.t) rmReset(); RM.t = G.time;
  const seen = new Set();
  for (const P of [G.planet]) for (const e of P.ents.values()) {
    seen.add(e.id);
    if (!(e.k === 'assembler' || e.k === 'chem' || e.k === 'lab' || e.k === 'furnace')) continue;
    const why = IDLE_WHY[e.status] && !(e.k === 'lab' && !G.tech.cur) && !(e.k === 'furnace' && e.status === 'noinput' && !e.inp && !e.out) ? e.status : null;
    const was = RM.idle.get(e.id);
    if (!why) RM.idle.delete(e.id); else if (!was || was.why !== why) RM.idle.set(e.id, { why, since: G.time });
  }
  for (const id of [...RM.idle.keys()]) if (!seen.has(id)) RM.idle.delete(id);
  // research progress over time, for its rate
  if (G.tech.cur) { const last = RM.rp[RM.rp.length - 1]; if (!last || G.time - last.t >= 30 || last.id !== G.tech.cur) RM.rp.push({ t: G.time, id: G.tech.cur, u: G.tech.prog[G.tech.cur] || 0 }); while (RM.rp.length && RM.rp[0].t < G.time - 900) RM.rp.shift(); }
};
// an item's name; for an agent also its id when the two differ (Brass pack is red-science)
let idNames = true;
const nm = it => { const n = (ITEMS[it] && ITEMS[it].name) || it; return idNames && n !== it && slugOf(n) !== it ? `${n} (${it})` : n; };
// where an item waits on this layer (machine outputs, chests, lift ends), nearest to a building first; or who makes it
const waitsFor = (item, near) => {
  const d = b => Math.hypot(b.x - near.x, b.y - near.y), got = [];
  for (const b of G.planet.ents.values()) { if (b === near || b.k === 'rival') continue; const n = (b.out && b.out.item === item ? b.out.n : 0) + ((b.k === 'chest' || b.k === 'hub') && b.inv ? b.inv[item] || 0 : 0) + (b.recv ? b.recv[item] || 0 : 0); if (n >= 1) got.push({ b, n: Math.floor(n) }); }
  got.sort((p, q) => d(p.b) - d(q.b));
  if (got.length) return ` ${got.slice(0, 2).map(g => `${g.n} ${nm(item)} wait in the ${where(g.b)}`).join('; ')}.`;
  const mk = [...G.planet.ents.values()].filter(m => m !== near && ((m.k === 'assembler' || m.k === 'chem') && m.recipe && RECIPE[m.recipe] && RECIPE[m.recipe].out[item] || m.k === 'furnace' && m.recipe && RECIPE[m.recipe] && RECIPE[m.recipe].out[item] || m.k === 'drill' && drillOre(m) === item)).slice(0, 2);
  return mk.length ? ` No ${nm(item)} waits on this layer; ${mk.map(m => 'the ' + where(m)).join(' and ')} make${mk.length === 1 ? 's' : ''} it.` : ` No ${nm(item)} waits on this layer and nothing here makes it.`;
};
// the ore a drill mines (the first ore under it)
const drillOre = m => { const P = G.planet; for (const [x, y] of drillArea(m)) { const k = P.idx(x, y); if (P.ore[k]) return ORE[P.ore[k]]; } return null; };
// research speed: percent of the current research gained in the last 10 minutes
const researchRate = () => { const id = G.tech.cur; if (!id) return null; const s = RM.rp.find(r => r.id === id && r.t >= G.time - 600 - 30); if (!s || G.time - s.t < 60) return null; return { pct: 100 * ((G.tech.prog[id] || 0) - s.u) / TECH[id].units, over: G.time - s.t }; };
const where = e => `${(ITEMS[e.type] && ITEMS[e.type].name) || e.type} at ${e.x},${e.y}` + (e.recipe && e.k !== 'furnace' ? ` (${nm(RECIPE[e.recipe] && Object.keys(RECIPE[e.recipe].out)[0] || e.recipe).replace(/ \((.*)\)$/, ', $1')})` : '');
// one call's reminder, or null. ctx: { tool, ok, error } of the call just made (none for a person)
// a person reads plain names in the toast; an agent's reminder names ids too
K.reminder = (ctx = {}) => { idNames = !!ctx.tool; try { return reminderFor(ctx); } finally { idNames = true; } };
const reminderFor = (ctx) => {
  if (!RM || G.time < RM.t) rmReset(); RM.t = G.time; // a new game starts afresh
  const t0 = G.time;
  if (ctx.tool && ctx.ok !== false && !RM_PASSIVE.has(ctx.tool)) RM.act = t0;
  if (ctx.tool) { const sig = ctx.ok === false ? ctx.tool + '|' + String(ctx.error || '').slice(0, 80) : ''; if (sig && sig === RM.fail.sig) RM.fail.n++; else RM.fail = { sig, n: sig ? 1 : 0, said: 0, tool: ctx.tool, error: ctx.error, input: ctx.input }; }
  K.remindSample();
  const t = G.time, can = k => t - RM.at >= REMIND.gap && t - (RM.kind[k] ?? -1e9) >= REMIND.kindGap, say = (k, text) => { RM.at = t; RM.kind[k] = t; return { kind: k, text }; };
  const mins = s => Math.floor(s / 60);
  // the same failure again and again
  // counted in calls, not game time (failing calls take none): asked at 3 in a row, then at 6, 12...
  if (RM.fail.n >= REMIND.failN && RM.fail.n >= 2 * RM.fail.said) { const f = RM.fail, at = f.input && f.input.x !== undefined ? ` at ${f.input.x},${f.input.y}` : '', it = f.input && (f.input.item || f.input.recipe || f.input.tech) ? ` (${f.input.item || f.input.recipe || f.input.tech})` : ''; f.said = f.n; RM.at = t;
    return { kind: 'repeated-failure', text: `${String(f.tool).replace('kardashev_', '')}${at}${it} has failed ${f.n} times in a row: "${String(f.error || '').slice(0, 140)}". Why?` }; }
  // a raid ahead: relations with the rival here fall toward -40, where raids begin
  { const r = rivalHere(); if (r && r.contact && rivalAlive(r) && r.state !== 'war' && r.rel > -40) { const per = ((r.why || []).reduce((a, [, v]) => a + v, 0) - r.rel * LINK.cool) * 60, eta = per < 0 ? (r.rel + 40) / -per : 1e9;
    if (eta <= REMIND.raidEta && rmAsk('raid', r.name, t) && can('raid-ahead')) { rmAsked('raid', r.name, t);
      const top = (r.why || []).filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([k, v]) => `${k} ${(v * 60).toFixed(1)}`).join(', ');
      return say('raid-ahead', `Relations with ${/^the /i.test(r.name) ? '' : 'the '}${r.name} are ${Math.round(r.rel)} and fall ${(-per).toFixed(1)} a minute: they reach -40, where raids begin, in about ${Math.max(1, Math.round(eta))} minutes.` + (top ? ` Per minute: ${top}.` : '') + (r.border ? ` In their land (${Math.round(r.claim)} tiles round ${r.hx},${r.hy}): ${API.theirLand(r).slice(0, 5).join(', ')}${r.border > 5 ? ` and ${r.border - 5} more` : ''}.` : '') + ' Why are they falling?'); } } }
  // only waiting: nothing but waits and reads for a while (an agent only)
  if (ctx.tool && t - RM.act >= REMIND.waiting && can('only-waiting')) return say('only-waiting', `You have only waited and looked for the last ${mins(t - RM.act)} minutes. Why is nothing being built?`);
  // a big share of game time goes into carrying items by hand
  { const sp = handSince(t - REMIND.handWin); if (t >= REMIND.handWin && sp >= REMIND.handShare * REMIND.handWin && can('hand-time')) return say('hand-time', `You spent ${mins(sp)} of the last ${mins(REMIND.handWin)} minutes of game time moving items by hand (feed, insert, take, collect). Hand-carrying grows with the factory; a line of belts and inserters, once built, runs on autopilot and moves items for no game time while you build the next thing.` + handRoutesSay() + loopGap() + ' Which of these will you link first?'); }
  // nothing moves
  const last = Math.max(G.goal ? (G.goalAt ?? 0) : 0, G.techAt ?? 0);
  const rr = researchRate(), soon = rr && rr.pct > 0 && G.tech.cur && (100 - 100 * (G.tech.prog[G.tech.cur] || 0) / techUnits(TECH[G.tech.cur])) / (rr.pct / rr.over) < 600;
  if (t - last >= REMIND.still && GOALS[G.goal] && !soon && can('no-progress')) return say('no-progress', `No milestone and no research finished for ${mins(t - last)} minutes. Why is ${GOALS[G.goal].name} not moving?` + (/^loop/.test(GOALS[G.goal].id) ? loopGap() : '') + (() => { try { const p = GOALS[G.goal].check(G); return Array.isArray(p) ? ` Its progress: ${p[0]} of ${p[1]}.` : ''; } catch (e) { return ''; } })() + (G.tech.cur ? ` Research ${TECH[G.tech.cur].name} is at ${Math.round(100 * (G.tech.prog[G.tech.cur] || 0) / TECH[G.tech.cur].units)}%` + (rr ? `, +${Math.round(rr.pct)}% in the last ${Math.round(rr.over / 60)} minutes.` : '.') : ' No research is selected.') + ` kardashev_state shows its steps, and kardashev_manual explains the systems it needs.`);
  // fed by hand over and over
  let hb = null; for (const [k, l] of RM.hand) { const r = l.filter(x => x >= t - REMIND.handWin).length, h = RM.handEnt.get(k); if (r >= REMIND.handN && G.planet.ents.has(h.e.id) && rmAsk('hand', k, t) && !(t < 600 && isFuel(h.item)) && (!hb || r > hb.n)) hb = { k, n: r }; }
  if (hb && can('hand-fed')) { const { e, item } = RM.handEnt.get(hb.k); RM.hand.delete(hb.k); rmAsked('hand', hb.k, t);
    return say('hand-fed', `You have put ${nm(item)} into the ${where(e)} by hand ${hb.n} times in the last ${mins(REMIND.handWin)} minutes.` + waitsFor(item, e) + handFrom(e, item) + gapOf(e) + ' Why is it not fed automatically? Hand-feeding does not scale: reworking the layout so inserters and belts carry this (picking up old buildings that are in the way; kardashev_plan_row lays out a linked row) would speed up production.' + (ctx.tool ? ' How: an inserter takes from the tile behind it and drops into the building it faces, so one between two machines moves the first one\'s output into the second. A drill drops what it mines on the tile it faces (a belt, a chest or a furnace); a belt carries items along, and an inserter beside it loads the machine next to it. kardashev_manual {"topic":"belts"} has the rest.' : '')); }
  // a machine that has stood still
  let still = null; for (const e of G.planet.ents.values()) { const w = RM.idle.get(e.id); if (w && t - w.since >= REMIND.idle && rmAsk('idle', e.id, t) && (!still || w.since < still.w.since)) still = { e, w }; }
  if (still && can('not-producing')) { RM.idle.delete(still.e.id); rmAsked('idle', still.e.id, t); const e = still.e, w = still.w.why; let fact = '';
    if (w === 'blocked' && e.out) fact = ` ${Math.floor(e.out.n)} ${nm(e.out.item)} wait in it and nothing takes them out.`;
    else if (w === 'noinput' && e.recipe && RECIPE[e.recipe]) { const miss = Object.keys(RECIPE[e.recipe].in).filter(k => (e.inv[k] || 0) < RECIPE[e.recipe].in[k]); if (miss.length) fact = ` It lacks ${miss.map(nm).join(', ')}.` + [...new Set(miss.slice(0, 2).map(k => waitsFor(k, e)))].join(''); }
    else if (w === 'nofuel') fact = ' Its fuel slot is empty.';
    else if (w === 'fullpipe' && e.recipe && RECIPE[e.recipe] && RECIPE[e.recipe].fout) {
      // name each output fluid with no room: a batch waits until every one of them fits
      const fout = RECIPE[e.recipe].fout, full = Object.keys(fout).filter(f => (e.fnets || []).filter(n => n.fluid === f).reduce((a, n) => a + n.cap - n.amt, 0) < fout[f]);
      fact = ` It makes ${Object.keys(fout).join(', ')} and waits until every one of them fits; no room for ${full.join(', ') || 'one of them'}. Each output fluid needs its own pipe to a storage tank or to a machine that uses it, and a full tank stops the whole machine: use it up (a vat recipe that takes it) or add tanks.`; }
    else if (w === 'noinput' && e.k === 'lab' && G.tech.cur) { const miss = Object.keys(TECH[G.tech.cur].cost).filter(k => !(e.inv[k] > 0)); if (miss.length) fact = ` It lacks ${miss.map(nm).join(', ')} for ${TECH[G.tech.cur].name}.` + [...new Set(miss.slice(0, 2).map(k => waitsFor(k, e)))].join(''); }
    return say('not-producing', `The ${where(e)} ${IDLE_WHY[w]} for ${mins(t - still.w.since)} minutes.${fact}` + gapOf(e) + ' Why is it not producing?'); }
  return null;
};
K.remindReset = rmReset;
// every tool takes an optional note: the agent's reason for the call, kept in the run log, ignored by the game
for (const t of TOOLS) {
  t.inputSchema = t.inputSchema || { type: 'object', properties: {} };
  t.inputSchema.properties = { ...(t.inputSchema.properties || {}), note: { type: 'string', description: 'optional: one short line on why you make this call (kept in the run log, ignored by the game)' } };
}
// every tool says which arguments are missing or misnamed, instead of failing on what it found there
for (const t of TOOLS) {
  const req = (t.inputSchema && t.inputSchema.required) || [], props = Object.keys((t.inputSchema && t.inputSchema.properties) || {}), run = t.run;
  if (!req.length) continue;
  t.run = (a, s) => {
    const miss = req.filter(k => !a || a[k] === undefined || a[k] === null);
    if (miss.length) { const odd = Object.keys(a || {}).filter(k => !props.includes(k)); return fail(`${t.name} needs ${miss.join(', ')}${odd.length ? ` (it has no argument ${odd.join(', ')})` : ''}; arguments: ${props.join(', ')}`); }
    return run(a, s);
  };
}
// an argument a tool does not take is never dropped in silence: the result says it was ignored
for (const t of TOOLS) {
  const props = Object.keys((t.inputSchema && t.inputSchema.properties) || {}), run = t.run;
  const tell = (r, odd) => { if (r && typeof r === 'object' && r.ok !== false) r.ignored = `${t.name} has no argument ${odd.join(', ')}, so it was ignored (its arguments: ${props.filter(k => k !== 'note').join(', ') || 'none'})`; return r; };
  t.run = (a, s) => {
    const odd = Object.keys(a || {}).filter(k => !props.includes(k) && k !== 'note' && k !== 'detail');
    const r = run(a, s);
    return !odd.length ? r : r && typeof r.then === 'function' ? r.then(x => tell(x, odd)) : tell(r, odd);
  };
}
// moving items by hand takes game time, as it takes a person at a building's panel (rules v16): HAND_S seconds
// for each building served (walk up, open it, aim) and HAND_STACK_S for each click, a click moving at most one
// stack (shift-click). Walking between places already takes game time at a person's pace (walk), and hand moves
// reach only REACH tiles, so the engineer's place limits an agent as it limits a person.
const HAND_S = 2, HAND_STACK_S = 0.5, stacksOf = (it, n) => n > 0 ? Math.ceil(n / ((ITEMS[it] && ITEMS[it].stack) || 50)) : 0;
const stacksIn = o => Object.entries(o || {}).reduce((a, [it, n]) => a + stacksOf(it, +n || 0), 0);
const HAND_TOOLS = {
  kardashev_insert: (r, a) => [1, Math.max(1, stacksOf(a && a.item, r.inserted || 0))],
  kardashev_take: r => [1, Math.max(1, stacksIn(r.took))],
  kardashev_feed: r => [r.buildings || 0, (r.fed || []).reduce((a, f) => a + Math.max(1, stacksOf(r.item, f.inserted)), 0)],
  kardashev_collect: r => [r.buildings || 0, Math.max(r.buildings || 0, stacksIn(r.took))],
};
for (const t of TOOLS) {
  const per = HAND_TOOLS[t.name]; if (!per) continue;
  const run = t.run;
  t.run = async (a, s) => {
    const r = await run(a, s); const [n, clicks] = r && r.ok !== false ? per(r, a) : [0, 0];
    if (n > 0) {
      const t0 = G.time; await advance((HAND_S * n + HAND_STACK_S * clicks) * 1000);
      r.handTime = +(G.time - t0).toFixed(1); handSpent(t0, G.time - t0);
    }
    return r;
  };
  t.description += ` Takes ${HAND_S} s of game time for each building served by hand, plus ${HAND_STACK_S} s for each stack moved, as it takes a person at the building's panel. Belts and inserters move items for no game time: a line, once built, runs on autopilot.`;
}
// disclosure.js reads which buildings and items each manual topic covers
K.manualKinds = MANUAL_KINDS; K.manualItems = MANUAL_ITEMS; K.manual = manual;
// a tool of a system that is not open yet still runs nothing: it says what opens it (disclosure.js)
// and a tool called with no input, or with something that is not an object, gets an empty one
for (const t of TOOLS) { const run0 = t.run; t.run = (a, s) => { const lock = K.toolLock && K.toolLock(t.name); return lock ? fail(lock) : run0(a && typeof a === 'object' && !Array.isArray(a) ? a : {}, s); }; }
K.tools = TOOLS;
// disclosure.js (loaded next) registers the open tools, and more as systems open
K.registerNewTools = () => registerWebMCP().then(ok => { K.webmcp = ok; });
}
