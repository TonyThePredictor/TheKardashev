// ============================================================
// Simulation: fixed 60 ticks per second.
// ============================================================
'use strict';

const TICK = 1 / 60;
const REACH = 14;
// Helpers (helpers.js, people only) can lift the hand's reach: mine, pick up and build anywhere in view.
let FAR_HAND = false;
const handReach = () => (FAR_HAND ? 1e9 : REACH);
const GAP = 0.25; // belt item spacing (4 items per tile)
const DONE = 1 - 1e-9; // a batch is done: sixty ticks of a sixtieth add up a hair short of one, and that hair cost every batch a tick

const G = {
  planet: null, player: null, inv: {}, queue: [], tech: { done: {}, cur: null, prog: {} },
  stats: { hand: {}, mined: {}, smelted: {}, assembled: {}, auto: {}, built: {}, crafted: {} },
  power: { now: 0, peak: 0, demand: 0, cap: 0, smooth: 0 }, goal: 0, time: 0, age: 0, events: [],
};

function newGame(seed) {
  World.nextId = 1; World.dirty = true; World.nets = new Map();
  G.layers = makeLayers(seed); G.planet = G.layers[0];
  G.worlds = [{ id: 'home', seed, layers: G.layers, nets: new Map(), land: null }]; G.flight = null;
  const W = G.planet.W, H = G.planet.H;
  G.player = { x: W / 2 + 0.5, y: H / 2 + 0.5, z: 0, w: 'home', face: 2, walk: 0, mining: null };
  G.inv = { ...STARTING_KIT };
  G.queue = []; G.tech = { done: {}, cur: null, prog: {} };
  G.stats = { hand: {}, mined: {}, smelted: {}, assembled: {}, auto: {}, built: {}, crafted: {} };
  G.power = { now: 0, peak: 0, demand: 0, cap: 0, smooth: 0 };
  G.goal = 0; G.time = 0; G.age = 0; G.seed = seed;
  G.changedFeat = new Set(); G._fresh = null; G.events = [];
  resetExt(); setPace();
}
// later-age state kept on G and saved as is
const EXT = { eco: () => ({ off: {}, scar: {}, planted: {} }), trains: () => [], trainId: () => 0, launches: () => ({}), routes: () => [], dyson: () => ({ swarm: 0, asteroids: 0, planets: [], ships: 0 }), sats: () => 0, drones: () => [], ghosts: () => [], blueprints: () => [], ai: () => ({ cap: 0, align: 0, grab: 0, incidents: 0 }), rivals: () => ({}), units: () => [], lost: () => null, galaxy: () => ({ fleets: [], spheres: {}, done: [], out: {} }), plats: () => [], flow: () => newFlow(), shipments: () => [], liftoffs: () => [], cwires: () => [] };
function resetExt() { for (const k in EXT) G[k] = EXT[k](); }

// ---------- inventory helpers ----------
function invAdd(inv, item, n = 1) { inv[item] = (inv[item] || 0) + n; }
function invTake(inv, item, n = 1) { if ((inv[item] || 0) < n) return false; inv[item] -= n; if (!inv[item]) delete inv[item]; return true; }
// would the player's pockets hold these extra items?
function roomFor(got) { const inv = { ...G.inv }; for (const k in got) inv[k] = (inv[k] || 0) + got[k]; return stacks(inv) <= PLAYER_SLOTS; }
function stacks(inv) { let s = 0; for (const k in inv) s += Math.ceil(inv[k] / ITEMS[k].stack); return s; }
function bump(map, k, n = 1) { map[k] = (map[k] || 0) + n; }

const isFuel = it => !!ITEMS[it].fuel;
function recipeIcon(r) { return Object.keys(r.out)[0] || 'fl-' + Object.keys(r.fout || r.fin || { water: 1 })[0]; }
function isPack(item) { return item.endsWith('-science') || item === 'orbit-pack' || item === 'thren-relic'; } // relics: ruins.js
function recipeUnlocked(r) { return !r.tech || G.tech.done[r.tech]; }
// can a machine of this type make recipe r? Assembling machines make every hand recipe;
// a workshop only the basic parts on its list (BUILD.only); chemical machines their own (by)
function machineMakes(type, r) {
  const b = BUILD[type]; if (!b || !r) return false;
  if (b.kind === 'chem') return r.by === b.makes;
  if (b.kind !== 'assembler' || r.by) return false;
  return !b.only || b.only.includes(r.id);
}
// a burner assembler (the workshop) takes fuel that is not an ingredient of its recipe
const shopFuel = (e, item) => !!(BUILD[e.type].burner && isFuel(item) && !(e.recipe && RECIPE[e.recipe].in[item]));
// a new recipe for an assembler: what it holds for the old one (and a craft under way) goes back to the inventory,
// from its panel and from kardashev_set_recipe alike
function setMachineRecipe(e, recipe) {
  if (e.recipe === recipe) return false;
  for (const k in e.inv) invAdd(G.inv, k, e.inv[k]); e.inv = {};
  if (e.out) { invAdd(G.inv, e.out.item, e.out.n); e.out = null; }
  if (e.prog > 0 && e.recipe && RECIPE[e.recipe]) for (const k in RECIPE[e.recipe].in) invAdd(G.inv, k, RECIPE[e.recipe].in[k]);
  e.prog = 0; e.fbuf = {}; e.recipe = recipe; return true;
}
function furnaceRecipeFor(item) { return RECIPES.find(r => r.by === 'furnace' && r.in[item] && recipeUnlocked(r)); }

// What can entity e accept of item? returns true/false (side-effect free)
function accepts(e, item) {
  const b = BUILD[e.type];
  switch (e.k) {
    case 'chest': case 'hub': case 'wagon': return stacks(e.inv) < b.slots || ((e.inv[item] || 0) % ITEMS[item].stack !== 0);
    case 'silo': if (payloadKind(item)) return !e.payload; if (RECIPE['rocket-part'].in[item]) return (e.inv[item] || 0) < 20; return !!e.route && stacks(e.cargo || {}) < 20 || (!!e.route && (e.cargo[item] || 0) % ITEMS[item].stack !== 0);
    case 'pad': case 'chute': if (!e.inv) e.inv = {}; return stacks(e.inv) < b.slots || ((e.inv[item] || 0) % ITEMS[item].stack !== 0);
    case 'furnace':
      if (!b.elec && isFuel(item) && (!e.fuel || (e.fuel.item === item && e.fuel.n < 50))) return true;
      if (furnaceRecipeFor(item)) { if (!e.inp) return !e.out || e.out.item === furnaceRecipeFor(item).id; return e.inp.item === item && e.inp.n < 50; }
      return false;
    case 'drill': case 'boiler': case 'thruster': case 'mpump': return !!(b.burner && isFuel(item) && (!e.fuel || (e.fuel.item === item && e.fuel.n < 50)));
    case 'inserter': return !!(BUILD[e.type].burner && isFuel(item) && (!e.fuel || (e.fuel.item === item && e.fuel.n < 5)));
    case 'reactor': return item === b.fuelItem && (!e.fuel || e.fuel.n < 10);
    case 'booster': return !!ITEMS[item].chip && Object.values(e.inv).reduce((a, b) => a + b, 0) < b.slots;
    case 'dock': return item === 'drone' && (e.inv.drone || 0) < 50;
    case 'compute': return item === 'processor' && (e.inv.processor || 0) < 50;
    case 'turret': return !b.elec && item === 'rounds' && (e.inv.rounds || 0) < 200;
    case 'barracks': { const c = squadCost(); return !!c[item] && (e.inv[item] || 0) < c[item] * 3; }
    case 'tradepost': return !ITEMS[item].place && stacks(e.inv) < 10;
    case 'assembler': case 'chem': { if (shopFuel(e, item)) return !e.fuel || (e.fuel.item === item && e.fuel.n < 50);
      if (!e.recipe) return false; const need = RECIPE[e.recipe].in[item]; return !!need && (e.inv[item] || 0) < need * 2 + 2; }
    case 'lab': return isPack(item) && (e.inv[item] || 0) < 20;
    case 'lift': return stacks(e.inv) < 8 || ((e.inv[item] || 0) % ITEMS[item].stack !== 0);
    case 'house': case 'market': return peopleAccepts(e, item);
  }
  return false;
}
// Putting items in by hand (the building's panel, or kardashev_insert): the
// same rules for people and agents. Assemblers take any amount of an ingredient
// of their recipe and labs any amount of science packs (inserters keep the small
// buffer in accepts()); burner inserters hold 10 fuel. Returns how many went in.
// made with no hand feeding the machine for 2 minutes (inserters, belts, drills, pipes brought it all)
function handsOff(e, item, n) { if (!(G.time - (e.handAt ?? -1e9) < 120)) bump(G.stats.auto || (G.stats.auto = {}), item, n); }
function handInsert(e, item, n) {
  const moved = handInsert0(e, item, n);
  // the reminders count hand-feeding by building and item (api.js)
  if (moved > 0) e.handAt = G.time; // Hands off counts only what machines make without a hand feeding them
  if (moved > 0 && window.KARDASHEV && window.KARDASHEV.onHandFed) window.KARDASHEV.onHandFed(e, item, moved);
  return moved;
}
function handInsert0(e, item, n) {
  let moved = 0;
  if (e.k === 'inserter') {
    if (!BUILD[e.type].burner || !isFuel(item) || (e.fuel && e.fuel.item !== item)) return 0;
    moved = Math.max(0, Math.min(n, 10 - (e.fuel ? e.fuel.n : 0))); if (moved) e.fuel ? e.fuel.n += moved : e.fuel = { item, n: moved };
    return moved;
  }
  if (e.k === 'assembler' && shopFuel(e, item)) { if (e.fuel && e.fuel.item !== item) return 0; moved = Math.max(0, Math.min(n, 50 - (e.fuel ? e.fuel.n : 0))); if (moved) e.fuel ? e.fuel.n += moved : e.fuel = { item, n: moved }; return moved; }
  if (e.k === 'assembler' || e.k === 'chem') { if (!e.recipe || !RECIPE[e.recipe].in[item]) return 0; invAdd(e.inv, item, n); return n; }
  if (e.k === 'lab') { if (!isPack(item)) return 0; invAdd(e.inv, item, n); return n; }
  while (moved < n && insert(e, item)) moved++;
  return moved;
}
function insert(e, item) {
  if (e.k === 'belt' || e.k === 'splitter') return beltInsert(e, item, 0.5, 1);
  if (!accepts(e, item)) return false;
  switch (e.k) {
    case 'assembler': if (shopFuel(e, item)) { e.fuel ? e.fuel.n++ : e.fuel = { item, n: 1 }; return true; } invAdd(e.inv, item); return true;
    case 'chest': case 'hub': case 'wagon': case 'chem': case 'lab': case 'lift': case 'booster': case 'dock': case 'compute': case 'turret': case 'barracks': case 'tradepost': invAdd(e.inv, item); return true;
    case 'house': case 'market': invAdd(e.inv || (e.inv = {}), item); return true;
    case 'silo': if (payloadKind(item)) e.payload = item; else if (RECIPE['rocket-part'].in[item]) invAdd(e.inv, item); else invAdd(e.cargo || (e.cargo = {}), item); return true;
    case 'pad': case 'chute': invAdd(e.inv, item); return true;
    case 'furnace':
      if (isFuel(item) && (!e.fuel || e.fuel.item === item) && !(furnaceRecipeFor(item))) { e.fuel ? e.fuel.n++ : e.fuel = { item, n: 1 }; return true; }
      if (furnaceRecipeFor(item)) { e.inp ? e.inp.n++ : e.inp = { item, n: 1 }; return true; }
      return false;
    case 'drill': case 'boiler': case 'thruster': case 'mpump': case 'inserter': e.fuel ? e.fuel.n++ : e.fuel = { item, n: 1 }; return true;
    case 'reactor': if (!accepts(e, item)) return false; e.fuel ? e.fuel.n++ : e.fuel = { item, n: 1 }; return true;
  }
  return false;
}
// items an inserter may take out of e
function provides(e) {
  switch (e.k) {
    case 'chest': case 'hub': case 'wagon': case 'pad': case 'forge': case 'skimmer': return Object.keys(e.inv);
    case 'snare': return Object.keys(e.inv || {});
    case 'farm': return Object.keys(e.inv || {});
    case 'silo': return Object.keys(e.store || {});
    case 'lift': case 'tradepost': return Object.keys(e.recv);
    case 'rival': { const r = rivalOf(e.rid); return r && r.state === 'assimilated' && e.inv ? Object.keys(e.inv) : []; }
    case 'furnace': case 'assembler': case 'chem': case 'reactor': return e.out ? [e.out.item] : [];
    case 'belt': case 'splitter': return [...new Set(e.items.filter(i => atMouth(e, i)).map(i => i.item))];
  }
  return [];
}
function takeFrom(e, item) {
  switch (e.k) {
    case 'chest': case 'hub': case 'wagon': case 'pad': case 'forge': case 'skimmer': return invTake(e.inv, item);
    case 'snare': return invTake(e.inv || {}, item);
    case 'farm': return !!e.inv && invTake(e.inv, item);
    case 'silo': return invTake(e.store || {}, item);
    case 'lift': case 'tradepost': return invTake(e.recv, item);
    case 'rival': return !!e.inv && invTake(e.inv, item);
    case 'furnace': case 'assembler': case 'chem': case 'reactor': if (e.out && e.out.item === item) { if (--e.out.n <= 0) e.out = null; return true; } return false;
    case 'belt': case 'splitter': { for (let i = 0; i < e.items.length; i++) if (e.items[i].item === item && atMouth(e, e.items[i])) { e.items.splice(i, 1); return true; } return false; }
  }
  return false;
}
// rules v17: an inserter stuck holding what its target will not take puts it back where it took it from
// (a recipe changed, a research changed, another inserter filled the last room), so it can pick up something else
function giveBack(e, item) {
  switch (e.k) {
    case 'chest': case 'hub': case 'wagon': case 'pad': return insert(e, item);
    case 'forge': case 'skimmer': case 'snare': case 'farm': case 'rival': invAdd(e.inv || (e.inv = {}), item); return true;
    case 'silo': invAdd(e.store || (e.store = {}), item); return true;
    case 'lift': case 'tradepost': invAdd(e.recv, item); return true;
    case 'furnace': case 'assembler': case 'chem': case 'reactor': if (e.out && e.out.item !== item) return false; e.out ? e.out.n++ : e.out = { item, n: 1 }; return true;
    case 'belt': return beltInsert(e, item, 0.5, 1) || beltInsert(e, item, 0.5, 0);
    case 'splitter': return beltInsert(e, item, 0, 1) || beltInsert(e, item, 0, 0);
  }
  return false;
}
// belts have two lanes: 0 left, 1 right, as seen facing the way the belt runs
function beltInsert(b, item, pos, lane = 1) {
  if (b.k === 'splitter') { let n = 0; for (const it of b.items) if (it.lane === lane) n++; if (n >= 2) return false; b.items.push({ item, pos: 0, lane }); return true; }
  for (const it of b.items) if (it.lane === lane && Math.abs(it.pos - pos) < GAP - 0.001) return false;
  b.items.push({ item, pos, lane }); b.items.sort((a, c) => c.pos - a.pos); return true;
}
// the lane an inserter or drill facing `d` drops onto: the far one
function dropLane(b, d) { return d === ((b.dir + 3) & 3) ? 0 : 1; }
// put onto a belt (or anything else) from something facing d
function insertFacing(t, item, d) { return t.k === 'belt' || t.k === 'splitter' ? beltInsert(t, item, 0.5, t.k === 'belt' ? dropLane(t, d) : 1) : insert(t, item); }
function beltLen(b) { return b.len || 1; }

// Belts join the way a player means them to. Placing belt e, the game turns one dead-end belt so the
// two meet in a corner instead of running past each other:
//  - behind: the belt behind e runs across e's way and ends in nothing: it turns to feed e.
//  - ahead (only at the end of a line, `end`): e itself ends in nothing, and a belt beside it starts
//    there running away from it: e turns into that belt. Carrying the line straight on undoes it.
// The rules read only tiles and directions, so a replay of the same calls joins the same belts.
const plainBelt = b => b && b.k === 'belt' && !BUILD[b.type].tunnel;
// Belt tunnels (rules v23). A way in carries its items under the ground (pos past 1) to its way out; only
// what is on its own tile (the mouth) can be reached by an inserter.
const atMouth = (b, it) => b.role !== 'in' || it.pos <= 1 + 1e-9;
// breaking a pair by hand (picking up, turning, a new end in the gap): what is under the ground goes to the pockets
function tunnelEmpty(e, keep = 1) {
  const t = e && e.role === 'in' ? e : e && e.role === 'out' ? e.mate : null; if (!t) return 0;
  let n = 0; t.items = t.items.filter(it => { if (it.pos <= keep + 1e-9) return true; invAdd(G.inv, it.item, 1); n++; return false; }); return n;
}
// re-pair tunnels now after a change by hand: any pair it breaks gives what was under the ground to the pockets
function tunnelRepair() { World.spill = it => invAdd(G.inv, it, 1); try { rebuildAll(); } finally { World.spill = null; } }
// what one tunnel end is, in words, for the agent tools and the place answer
function tunnelText(e) {
  if (!e || !BUILD[e.type] || !BUILD[e.type].tunnel || e.k !== 'belt') return null;
  const dn = ['north', 'east', 'south', 'west'][e.dir], r = BUILD[e.type].tunnel - 1, m = e.mate;
  if (e.role === 'in' && m) return `way in: items go under the ground here and come up at the way out at ${m.x},${m.y} (${e.len - 1} tiles between)`;
  if (e.role === 'out' && m) return `way out: items come up here from the way in at ${m.x},${m.y}`;
  return `alone, so it is a plain belt tile for now: place another ${ITEMS[e.type].name.toLowerCase()} facing ${dn} up to ${r} tiles ahead (the way out) or behind (the way in)`;
}
function beltDeadEnd(P, b) { const [dx, dy] = DIRS[b.dir], f = P.entAt(b.x + dx, b.y + dy); return !f || (f.k !== 'belt' && f.k !== 'splitter'); }
function beltAutoJoin(P, e, end = true) {
  // a tunnel's way in (or a lone end) takes the dead-end belt behind it like any belt; a way out never does: its back is shut
  if (e && e.k === 'belt' && BUILD[e.type].tunnel && e.role !== 'out') {
    G._beltTurn = null; const [dx, dy] = DIRS[e.dir], back = P.entAt(e.x - dx, e.y - dy);
    if (plainBelt(back) && (back.dir & 1) !== (e.dir & 1) && beltDeadEnd(P, back)) { back.dir = e.dir; P.dirty = true; return { turned: back, dir: e.dir }; }
    return null;
  }
  if (!plainBelt(e)) return null;
  const t = G._beltTurn; G._beltTurn = null;
  if (t && P.ents.has(t.e.id) && t.e.dir !== t.d && e.dir === t.d && e.x === t.e.x + DIRS[t.d][0] && e.y === t.e.y + DIRS[t.d][1]) { t.e.dir = t.d; P.dirty = true; }
  const [dx, dy] = DIRS[e.dir], back = P.entAt(e.x - dx, e.y - dy);
  if (plainBelt(back) && (back.dir & 1) !== (e.dir & 1) && beltDeadEnd(P, back)) { back.dir = e.dir; P.dirty = true; return { turned: back, dir: e.dir }; }
  if (!end || !beltDeadEnd(P, e)) return null;
  const outs = [(e.dir + 1) & 3, (e.dir + 3) & 3].filter(s => { const n = P.entAt(e.x + DIRS[s][0], e.y + DIRS[s][1]); return plainBelt(n) && n.dir === s; });
  if (outs.length !== 1) return null;
  G._beltTurn = { e, d: e.dir }; e.dir = outs[0]; P.dirty = true; return { turned: e, dir: outs[0] };
}

// burn fuel for `joules`; returns fraction actually available (0..1)
const OC = () => (shortcutOn('overclocking', CLIMATE_W) ? 1.3 : 1) * aiMachineBonus();
function burn(e, joules) {
  // under a climate accord (links.js) burners there have filters: half the smoke, a quarter more fuel
  const acc = CLIMATE_W && accordOn(CLIMATE_W), need = (acc ? joules * ACCORD.filterFuel : joules) * fuelRate(), smoke = acc ? ACCORD.filterSmoke : 1;
  if (e.energy < need && e.fuel) { e.energy += ITEMS[e.fuel.item].fuel; flowUsed(e.fuel.item); if (--e.fuel.n <= 0) e.fuel = null; }
  if (e.energy <= 0) return 0;
  const f = Math.min(1, e.energy / need); e.energy -= need * f;
  if (CLIMATE_W) climateAdd(CLIMATE_W, joules * f * CLIMATE.burn * burnStrain(e) * smoke); // smoke
  e.smog = (e.smog || 0) + joules * f * burnStrain(e) * smoke; // and the cloud over the map (links.js smogTick)
  return f;
}

// ---------- tick ----------
// daylight, 0..1: a 7-minute day with about two minutes of full dark
const DAY = 420;
function sunlight(t = G.time) { return Math.max(0, Math.min(1, (Math.cos(2 * Math.PI * t / DAY) + 0.6) / 0.8)); }
function curWorld() { return G.worlds.find(w => w.id === G.player.w) || G.worlds[0]; }
function worldOf(pid) { return G.worlds.find(w => w.id === pid); }
function tick() {
  if (G.lost) return; // assimilated: the game is over
  if (World.dirty || G.worlds.some(w => w.layers.some(L => L.dirty))) rebuildAll();
  G.time += TICK;
  // every colonized planet runs at once; G.layers points at the one being ticked
  let total = 0, cap = 0, dem = 0;
  const here = G.layers;
  tickSleep(); // farworlds.js: worlds around other stars that nobody is looking at run as summaries
  for (const w of G.worlds) {
    if (w.sleep) { const r = sleepWorld(w); total += r.total; cap += r.cap; dem += r.dem; continue; }
    G.layers = w.layers; World.nets = w.nets;
    const r = tickWorld(w); total += r.total; cap += r.cap; dem += r.dem;
    if (w.led) w.pow = r;
  }
  G.layers = here; World.nets = curWorld().nets;
  for (const w of G.worlds) { if (w.sleep) continue; tickPeople(w); if (w.plat) continue; tickWeather(w); tickTraits(w); }
  tickRivalPeople();
  tickAI();
  tickRivals(); tickWar(); tickLinks(); tickRuins();
  G.power.now = total; G.power.cap = cap; G.power.demand = dem;
  G.power.smooth += (total - G.power.smooth) * 0.02;
  if (G.power.smooth > G.power.peak) G.power.peak = G.power.smooth;
  if (G.flight) tickFlight();
  tickProgram(); tickGalaxy();
  tickFlow();
  updateCrafting();
  updatePlayer();
  tickPlay();
  if (((G.time * 60) | 0) % (CLOSED_LOOP_EVERY * 60) === 0) closedLoopTick(); // supply-graph.js
  if (((G.time * 60) | 0) % 30 === 0) checkGoals();
}
function tickWorld(w) {
  const NETS = w.nets; CLIMATE_W = w;
  for (const n of NETS.values()) n.demand = 0;
  const sat = e => { if (e.net < 0) return 0; return NETS.get(e.net).sat; };
  const want = (e, w) => { if (e.net >= 0) NETS.get(e.net).demand += w; };
  for (const P of G.layers) { tickCircuits(P); tickLayer(P, sat, want); tickClimateMachines(P, w, sat, want); tickTraitMachines(P, w, sat, want); tickAIMachines(P, w, sat, want); tickDefences(P, w, sat, want); tickPeopleMachines(P, w, sat, want); tickRuinMachines(P, w, sat, want); if (w.plat) tickPlatform(w, sat, want); tickFluids(P); tickTrains(P); if (P.z < 0) tickCaves(P); }
  // power: engines supply up to 900 kW each, a boiler feeds at most 1.8 MW; solar panels and colony hubs add their own
  for (const n of NETS.values()) { n.cap = 0; n.dry = null; }
  const sun = w.plat ? platSun(w) : sunlight() * solarFactor(w) * starSun(w.id);
  for (const P of G.layers) for (const e of P.ents.values()) if ((e.k === 'solar' || e.k === 'hub' || e.k === 'wheel' || e.k === 'magma' || e.k === 'still') && e.net >= 0) NETS.get(e.net).cap += e.k === 'magma' ? magmaOut(e, w) : e.k === 'still' ? stillOut(e) : BUILD[e.type].out * (e.k === 'solar' ? sun : 1) + (G.play && e.k === 'hub' ? SUPPLY.power * supplied(w.id) : 0);
  for (const P of G.layers) for (const e of P.ents.values()) if (e.k === 'receiver' && e.net >= 0) { e.beam = e.type === 'hole-tap' ? holeTapW() : beamPerReceiver(); NETS.get(e.net).cap += e.beam; }
  // reactors: fission and fusion
  const reactors = [];
  for (const P of G.layers) for (const e of P.ents.values()) if (e.k === 'reactor') { e.cap = 0; if (e.net < 0) { e.status = 'nopole'; continue; } e.cap = reactorCap(e); NETS.get(e.net).cap += e.cap; reactors.push(e); }
  const boilers = [];
  for (const P of G.layers) for (const e of P.ents.values()) if (e.k === 'boiler') {
    e.cap = 0;
    if (!e.water || (!e.fuel && e.energy <= 0)) {
      // remember why, so a blackout can name the boiler that went dry
      const why = !e.fuel && e.energy <= 0 ? 'fuel' : 'water';
      for (const en of e.engines || []) if (en.net >= 0) { const n = NETS.get(en.net); if (!(n.dry || (n.dry = [])).some(d => d.id === e.id)) n.dry.push({ id: e.id, type: e.type, x: e.x, y: e.y, why }); }
      continue;
    }
    const per = new Map();
    for (const en of e.engines) if (en.net >= 0) per.set(en.net, (per.get(en.net) || 0) + BUILD['steam-engine'].out);
    let left = boilerOut(w); e.split = [];
    for (const [net, c] of per) { const g = Math.min(c, left); left -= g; NETS.get(net).cap += g; e.split.push([net, g]); e.cap += g; }
    boilers.push(e);
  }
  if (G.play) for (const n of NETS.values()) n.cap *= gridRate();
  // battery banks: soak up spare power, give it back when the network runs short
  const accus = new Map();
  for (const P of G.layers) for (const e of P.ents.values()) if (e.k === 'accu') { if (e.charge === undefined) e.charge = 0; e.flow = 0; if (e.net >= 0) { if (!accus.has(e.net)) accus.set(e.net, []); accus.get(e.net).push(e); } }
  for (const [id, list] of accus) {
    const n = NETS.get(id), B = BUILD['battery-bank'];
    if (n.demand <= n.cap) {
      const room = list.reduce((s, a) => s + Math.min(B.rate, (B.store - a.charge) / TICK), 0), c = Math.min(n.cap - n.demand, room);
      if (c > 0) { n.demand += c; for (const a of list) { const g = room ? Math.min(B.rate, (B.store - a.charge) / TICK) / room * c : 0; a.charge += g * TICK; a.flow = g; } }
    } else {
      const avail = list.reduce((s, a) => s + Math.min(B.rate, a.charge / TICK), 0), d = Math.min(n.demand - n.cap, avail);
      if (d > 0) { n.cap += d; for (const a of list) { const g = avail ? Math.min(B.rate, a.charge / TICK) / avail * d : 0; a.charge = Math.max(0, a.charge - g * TICK); a.flow = -g; } }
    }
  }
  let total = 0, cap = 0, dem = 0;
  for (const n of NETS.values()) {
    n.sat = n.cap <= 0 ? 0 : n.demand <= 0 ? 1 : Math.min(1, n.cap / n.demand);
    n.load = n.cap > 0 ? Math.min(1, n.demand / n.cap) : 0;
    total += Math.min(n.demand, n.cap); cap += n.cap; dem += n.demand;
  }
  // boilers burn fuel only for the share of the load that steam carries (solar goes first)
  for (const bo of boilers) {
    let use = 0; for (const [net, g] of bo.split) use += g * NETS.get(net).load;
    bo.load = bo.cap ? use / bo.cap : 0; bo.useW = use; // watts drawn now (fuel-left warnings)
    if (use > 0) { burn(bo, use * TICK); const wa = BUILD.boiler.water * (use / BUILD.boiler.out) * TICK; flowUsed('fl-water', wa); if (!bo.pumpTouch) fluidTake(bo, 'water', wa); }
    for (const en of bo.engines) en.load = en.net >= 0 ? NETS.get(en.net).load : 0;
  }
  for (const P of G.layers) for (const e of P.ents.values()) if (e.k === 'solar' || e.k === 'hub' || e.k === 'wheel' || e.k === 'magma' || e.k === 'still') { const n = e.net >= 0 && NETS.get(e.net); e.load = n ? n.load : 0; }
  for (const r of reactors) reactorBurn(r, r.cap ? NETS.get(r.net).load : 0, w);
  if (shortcutOn('overclocking', w)) climateAdd(w, total * TICK * CLIMATE.heat); // waste heat
  CLIMATE_W = null;
  return { total, cap, dem };
}

// where an unpowered network comes closest to a powered one: the pole pair to bridge
function powerGap(w, id) {
  let best = null;
  for (const P of w.layers) {
    const mine = [], live = [];
    for (const e of P.ents.values()) if (e.k === 'pole' || e.k === 'hub') { if (e.net === id) mine.push(e); else if (e.net >= 0 && w.nets.get(e.net) && w.nets.get(e.net).cap > 0) live.push(e); }
    for (const a of mine) for (const b of live) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (!best || d < best.d) best = { d, a, b }; }
  }
  return best ? ` (its pole at ${best.a.x},${best.a.y} is ${best.d.toFixed(1)} tiles from a powered pole at ${best.b.x},${best.b.y}; poles link up to 7.5 tiles)` : ' (no powered network on this world)';
}
// power networks running short on a world, and why: a boiler out of fuel or water, too little supply, or no source at all
function powerTrouble(w = curWorld()) {
  const out = [];
  for (const [id, n] of w.nets) {
    if (!(n.demand > 0) || n.sat >= 0.5) continue;
    const dry = (n.dry || []).map(d => `${ITEMS[d.type].name} at ${d.x},${d.y} has no ${d.why}`);
    out.push({ net: id, satisfied: +n.sat.toFixed(2), why: dry.length ? dry.join('; ') : n.cap > 0 ? 'more machines than the generators can run: add engines, boilers or panels' : 'nothing makes power on this network: link a generator to it with poles' + powerGap(w, id) });
  }
  // machines no pole reaches at all belong to no network, so they show above nowhere
  const lone = [];
  for (const P of w.layers) for (const e of P.ents.values()) if (e.status === 'nopower' && !(e.net >= 0)) lone.push({ e, z: P.z });
  if (lone.length) out.push({ net: null, satisfied: 0, unlinked: lone.length, x: lone[0].e.x, y: lone[0].e.y, z: lone[0].z, why: `${lone.length} machine${lone.length === 1 ? '' : 's'} no power pole reaches: ${lone.slice(0, 6).map(({ e, z }) => `${ITEMS[e.type].name} at ${e.x},${e.y}${z ? ` (depth ${-z})` : ''}`).join(', ')}${lone.length > 6 ? ` and ${lone.length - 6} more` : ''}; place a pole within reach of each` });
  return out;
}

function tickLayer(P, sat, want) {
  if (((G.time * 60) | 0) % 30 === 0 || !P._boosted) { computeBoosts(P, sat); P._boosted = true; }
  tickDrones(P, sat, want);

  // belts, downstream first
  for (const b of P.beltOrder) {
    if (b.halt) continue; // switched off by its wire condition
    const sp = BUILD[b.type].speed * TICK * moveRate(), its = b.items, len = beltLen(b), lead = [null, null];
    for (let i = 0; i < its.length; i++) {
      const it = its[i], L = it.lane;
      let lim = lead[L] === null ? len : lead[L] - GAP;
      if (lead[L] === null) {
        const n = b.next;
        let entry = 0, lane = L;
        if (n && n.k === 'belt' && n.dir !== b.dir && n.inFrom < 0) { entry = 0.5; lane = ((b.dir + 2) & 3) === ((n.dir + 1) & 3) ? 1 : 0; } // side-loading: the near lane
        if (n && it.pos + sp >= len && (n.k === 'splitter' ? splitterIntake(n, b, it.item, lane) : beltInsert(n, it.item, entry, lane))) { its.splice(i, 1); i--; continue; }
        lim = beltEndLimit(b, n, len, entry, lane);
      }
      it.pos = Math.max(it.pos, Math.min(it.pos + sp, lim)); lead[L] = it.pos;
    }
  }
  // splitters: each lane alternates between the two belts in front
  for (const e of P.splitters || []) {
    for (let i = 0; i < e.items.length; i++) {
      const it = e.items[i], outs = e.outs, pref = splitterSide(e);
      // a filter sends its item only to the favoured side and everything else only to the other
      const only = e.filter && pref >= 0 ? (it.item === e.filter ? pref : pref ^ 1) : -1;
      for (let k = 0; k < 2; k++) {
        const side = only >= 0 ? only : pref >= 0 ? pref ^ k : (e.tog[it.lane] + k) & 1, o = outs[side];
        if (only >= 0 && k) break;
        if (o && beltInsert(o, it.item, 0, it.lane)) { e.tog[it.lane] = side ^ 1; e.items.splice(i, 1); i--; break; }
      }
    }
  }

  for (const e of P.ents.values()) {
    const b = BUILD[e.type];
    e.anim += TICK;
    if (P.z < 0 && !NO_FLOOD[e.k] && P.floodAt(e) > 0.4) { e.status = 'flooded'; e.working = false; continue; }
    switch (e.k) {
      case 'mpump': {
        const c = P.caveAt(e.x, e.y); e.working = false;
        if (!c || c.level <= 0.005) { e.status = 'dry'; break; }
        const f = burn(e, b.power * TICK); if (!f) { e.status = 'nofuel'; break; }
        e.status = 'working'; e.working = true;
        c.level = Math.max(0, c.level - b.drain * TICK * f / c.tiles.length);
        break;
      }
      case 'drill': {
        e.status = 'working';
        if (e.hold) { const t = outTarget(P, e); if (t && insertFacing(t, e.hold, e.dir)) dropHeld(e); if (e.hold) { e.status = t ? 'blocked' : 'notarget'; break; } }
        let f = 1;
        if (b.burner) { f = burn(e, b.power * TICK); if (!f) { e.status = 'nofuel'; break; } }
        else { want(e, b.power); f = sat(e); if (!f) { e.status = 'nopower'; break; } }
        const strip = shortcutOn('strip-mining', CLIMATE_W) && !b.burner;
        e.prog += b.speed * TICK * f * (1 + boostOf(e).speed) * (strip ? 2 : 1) * OC();
        if (e.prog >= DONE) {
          e.prog -= 1;
          const tiles = [];
          for (const [x, y] of drillArea(e)) { const k = P.idx(x, y); if (P.ore[k] && P.ore[k] !== OIL && P.amt[k] > 0) tiles.push(k); }
          if (!tiles.length) { e.status = 'depleted'; e.prog = 0; break; }
          const k = tiles[(Math.random() * tiles.length) | 0], item = ORE[P.ore[k]];
          if (--P.amt[k] <= 0) { P.ore[k] = 0; P.amt[k] = 0; }
          e.hold = item; bump(G.stats.mined, item); flowMade(item); if (strip && P.z === 0) { climateAdd(CLIMATE_W, CLIMATE.strip); scarTile(CLIMATE_W, P, k, e); }
          // Deep cutting: every level adds a tenth of an ore to each one dug, paid out whole
          const yl = techLevel('mining-yield'); if (yl) { e.ybank = (e.ybank || 0) + yl * 0.1; while (e.ybank >= 1) { e.ybank -= 1; e.extra = (e.extra || 0) + 1; bump(G.stats.mined, item); bump(G.stats.extraOre || (G.stats.extraOre = {}), item); flowMade(item); } }
          const t = outTarget(P, e); if (t && insertFacing(t, e.hold, e.dir)) dropHeld(e);
        }
        break;
      }
      case 'furnace': {
        e.status = 'idle';
        if (!e.inp) { e.prog = 0; e.working = false; break; }
        const r = furnaceRecipeFor(e.inp.item); const need = r.in[e.inp.item];
        if (e.inp.n < need) { e.working = false; break; }
        if (r.space && !P.plat) { e.status = 'needsorbit'; e.working = false; break; } // zero-g work: on a platform only
        const outItem = Object.keys(r.out)[0];
        if (e.out && (e.out.item !== outItem || e.out.n >= 100)) { e.status = 'blocked'; e.working = false; break; }
        const bf = boostOf(e);
        let f; if (b.elec) { want(e, b.power * (1 + bf.power)); f = sat(e); } else f = burn(e, b.power * (1 + bf.power) * TICK);
        e.working = f > 0;
        if (!f) { e.status = b.elec ? 'nopower' : 'nofuel'; break; }
        e.status = 'working'; e.recipe = r.id;
        e.prog += TICK * f * b.speed * (1 + bf.speed) * OC() / r.t;
        if (e.prog >= DONE) {
          e.prog = 0; flowUsed(e.inp.item, need); e.inp.n -= need; if (e.inp.n <= 0) e.inp = null;
          const nOut = 1 + yieldBonus(e); flowMade(outItem, nOut);
          e.out ? e.out.n += nOut : e.out = { item: outItem, n: nOut };
          bump(G.stats.smelted, outItem);
        }
        break;
      }
      case 'assembler': {
        e.working = false;
        if (!e.recipe) { e.status = 'norecipe'; break; }
        const r = RECIPE[e.recipe], outItem = Object.keys(r.out)[0], outN = r.out[outItem];
        if (r.space && !P.plat) { e.status = 'needsorbit'; break; }
        if (e.out && e.out.n + outN > ITEMS[outItem].stack) { e.status = 'blocked'; break; }
        if (e.prog === 0 && Object.keys(r.in).some(k => (e.inv[k] || 0) < r.in[k])) { e.status = 'noinput'; break; }
        if (e.prog === 0) { for (const k in r.in) invTake(e.inv, k, r.in[k]); flowUsedAll(r.in); }
        const ba = boostOf(e); let f;
        if (b.burner) f = burn(e, b.power * (1 + ba.power) * TICK); else { want(e, b.power * (1 + ba.power)); f = sat(e); }
        if (!f) { e.status = b.burner ? 'nofuel' : 'nopower'; if (e.prog === 0) e.prog = 1e-6; break; }
        e.status = 'working'; e.working = true;
        e.prog += TICK * f * b.speed * (1 + ba.speed) * OC() / r.t;
        if (e.prog >= DONE) { e.prog = 0; const n = outN * (1 + yieldBonus(e)); e.out ? e.out.n += n : e.out = { item: outItem, n }; bump(G.stats.assembled, outItem, n); handsOff(e, outItem, n); flowMade(outItem, n); if (b.only) G.stats.shop = (G.stats.shop || 0) + n; }
        break;
      }
      case 'booster': want(e, Object.keys(e.inv || {}).length ? b.power : b.power * 0.02); e.status = Object.keys(e.inv || {}).length ? (sat(e) ? 'working' : 'nopower') : 'nochips'; break;
      case 'dock': e.status = (e.inv.drone || 0) ? (sat(e) ? 'working' : 'nopower') : 'nodrones'; break;
      case 'forge': tickForge(e, P); break;
      case 'breaker': {
        e.working = false; if (e.done) { e.status = 'done'; break; }
        if (curWorldIdOf(P) === 'home') { e.status = 'home'; break; } // never the home world, wherever the engineer is
        want(e, b.power); const f = sat(e); if (!f) { e.status = 'nopower'; break; }
        const fast = shortcutOn('planet-breaking', CLIMATE_W); // off = inside a debris shield: half speed, no debris
        e.status = fast ? 'working' : 'shieldbreak'; e.working = true; e.prog += TICK * f / SPHERE.breakTime * (fast ? 1 : 0.5);
        if (fast) for (const ow of G.worlds) climateAdd(ow, CLIMATE.breaker * TICK); // debris storms everywhere
        if (e.prog >= DONE) { e.done = true; G.events.push({ type: 'breakerdone' }); }
        break;
      }
      case 'well': {
        e.working = false;
        let y = 0; for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) { const k = P.idx(e.x + i, e.y + j); if (P.ore[k] === OIL) y += P.amt[k]; }
        if (!y) { e.status = 'depleted'; break; }
        const rate = 2 + 8 * Math.min(1, y / 10000); // crude per second, falls as the seep tires
        if (fluidRoom(e, 'crude') < rate * TICK) { e.status = 'blocked'; break; }
        want(e, b.power); const f = sat(e); if (!f) { e.status = 'nopower'; break; }
        e.status = 'working'; e.working = true; e.rate = rate;
        fluidPut(e, 'crude', rate * TICK * f); flowMade('fl-crude', rate * TICK * f); bump(G.stats.fluids || (G.stats.fluids = {}), 'crude', rate * TICK * f);
        for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) { const k = P.idx(e.x + i, e.y + j); if (P.ore[k] === OIL) P.amt[k] = Math.max(300, P.amt[k] - rate * TICK * f * 0.02); }
        break;
      }
      case 'chem': {
        e.working = false;
        if (!e.recipe) { e.status = 'norecipe'; break; }
        const r = RECIPE[e.recipe], outItem = Object.keys(r.out)[0], outN = outItem ? r.out[outItem] : 0;
        if (outItem && e.out && e.out.n + outN > ITEMS[outItem].stack) { e.status = 'blocked'; break; }
        const vent = shortcutOn('gas-venting', CLIMATE_W);
        if (!vent && r.fout && !fluidsFit(e, r.fout)) { e.status = 'fullpipe'; break; }
        // fluids trickle into a small tank inside the machine, enough for two batches
        const fb = e.fbuf || (e.fbuf = {});
        for (const f in r.fin || {}) { const need = r.fin[f] * 2 - (fb[f] || 0); if (need > 0) fb[f] = (fb[f] || 0) + fluidTake(e, f, need); }
        if (e.prog === 0) {
          if (Object.keys(r.in).some(k => (e.inv[k] || 0) < r.in[k]) || Object.keys(r.fin || {}).some(f => (fb[f] || 0) < r.fin[f] - 1e-6)) { e.status = 'noinput'; break; }
          for (const k in r.in) invTake(e.inv, k, r.in[k]); flowUsedAll(r.in);
          for (const f in r.fin || {}) { fb[f] = Math.max(0, fb[f] - r.fin[f]); flowUsed('fl-' + f, r.fin[f]); }
          e.prog = 1e-6;
        }
        const bc = boostOf(e); want(e, b.power * (1 + bc.power)); const f = sat(e);
        if (!f) { e.status = 'nopower'; break; }
        e.status = 'working'; e.working = true;
        e.prog += TICK * f * b.speed * (1 + bc.speed) * OC() / r.t;
        if (e.prog >= DONE) {
          e.prog = 0;
          if (outItem) { const n = outN * (1 + yieldBonus(e)); e.out ? e.out.n += n : e.out = { item: outItem, n }; bump(G.stats.assembled, outItem, n); handsOff(e, outItem, n); flowMade(outItem, n); }
          for (const fl in r.fout || {}) {
            const fit = vent ? Math.min(r.fout[fl], fluidRoom(e, fl)) : r.fout[fl];
            if (fit > 0) { fluidPut(e, fl, fit); flowMade('fl-' + fl, fit); } bump(G.stats.fluids || (G.stats.fluids = {}), fl, fit);
            if (r.fout[fl] - fit > 0) climateAdd(CLIMATE_W, (r.fout[fl] - fit) * CLIMATE.vent); // vented into the sky
          }
        }
        break;
      }
      case 'lab': {
        e.working = false;
        const tc = curTech();
        if (!tc) { e.status = 'noresearch'; break; }
        if (e.prog === 0) {
          if (Object.keys(tc.cost).some(k => (e.inv[k] || 0) < tc.cost[k])) { e.status = 'noinput'; break; }
          for (const k in tc.cost) invTake(e.inv, k, tc.cost[k]); flowUsedAll(tc.cost);
          e.prog = 1e-6;
        }
        const bl = boostOf(e); want(e, b.power * (1 + bl.power)); const f = sat(e);
        if (!f) { e.status = 'nopower'; break; }
        e.status = 'working'; e.working = true;
        e.prog += TICK * f * b.speed * (1 + bl.speed) * aiResearchBonus() * megaResearchBonus() / tc.t;
        if (e.prog >= DONE) { e.prog = 0; researchUnit(tc.id); }
        break;
      }
      case 'inserter': updateInserter(P, e, b, sat, want); break;
      case 'solar': e.status = e.net < 0 ? 'nopole' : 'working'; break;
      case 'hub': e.status = 'working'; break;
      case 'silo': {
        e.working = false;
        if (e.parts >= partsNeeded()) {
          if (e.auto && launchHold(CLIMATE_W)) { e.status = 'weatherhold'; break; }
          if (e.auto && supplyFilling(e)) { e.status = 'supplywait'; break; }
          if (e.auto && cargoFilling(e)) { e.status = 'cargowait'; break; }
          if (e.auto && e.route && e.cargo && Object.keys(e.cargo).length) { launchCargo(e); break; }
          if (e.auto && payloadKind(e.payload) === 'orbit') { launchOrbit(e); break; }
          if (G.time - (e.plumeT || -9) > 1) { e.plumeT = G.time; e.plume = plumeBlockers(e).length; }
          if (e.plume) { e.status = 'plume'; break; }
          e.status = e.payload || (e.route && e.cargo && Object.keys(e.cargo).length) ? 'ready' : 'nopayload'; break;
        }
        const r = RECIPE['rocket-part'];
        if (e.prog === 0 && Object.keys(r.in).some(k => (e.inv[k] || 0) < r.in[k])) { e.status = 'noinput'; break; }
        if (e.prog === 0) { for (const k in r.in) invTake(e.inv, k, r.in[k]); flowUsedAll(r.in); e.prog = 1e-6; }
        want(e, b.power); const f = sat(e);
        if (!f) { e.status = 'nopower'; break; }
        e.status = 'working'; e.working = true;
        e.prog += TICK * f * b.speed * siloSpeed() * (1 + boostOf(e).speed) / r.t;
        if (e.prog >= DONE) { e.prog = 0; e.parts++; G.stats.rocketParts = Math.max(G.stats.rocketParts || 0, e.parts); if (e.parts >= partsNeeded() && !e.auto) G.events.push({ type: 'rocketready' }); }
        break;
      }
      case 'pump': if (pumpBlocked(e)) { e.status = 'wrongfluid'; break; } fluidPut(e, 'water', b.rate * TICK); flowMade('fl-water', b.rate * TICK); e.status = 'working'; break;
      case 'boiler': e.water = e.pumpTouch || fluidAvail(e, 'water') > 0; e.status = !e.water ? 'nowater' : (!e.fuel && e.energy <= 0) ? 'nofuel' : !e.engines.length ? 'noengine' : 'working'; break;
      case 'engine': e.status = !e.boiler ? 'noboiler' : e.net < 0 ? 'nopole' : 'working'; break;
      case 'lift': {
        if (!e.down || !e.pair) { e.status = e.up ? 'liftbottom' : ''; break; }
        const bot = e.pair, busy = stacks(bot.inv) > 0 || stacks(e.inv) > 0;
        want(e, busy ? b.power : b.power * 0.05); const f = sat(e);
        if (!f) { e.status = 'nopower'; e.moving = false; break; }
        e.status = busy ? 'working' : 'waiting'; e.moving = busy;
        if (!busy) break;
        e.acc += TICK * b.rate * f;
        while (e.acc >= 1) {
          e.acc -= 1;
          const up = Object.keys(bot.inv)[0], down = Object.keys(e.inv)[0];
          if (up && stacks(e.recv) < 16) { invTake(bot.inv, up); invAdd(e.recv, up); bump(G.stats, 'lifted'); }
          if (down && stacks(bot.recv) < 16) { invTake(e.inv, down); invAdd(bot.recv, down); }
        }
        e.anim2 = (e.anim2 || 0) + TICK * f;
        break;
      }
    }
  }

}

const NO_FLOOD = { mpump: 1, prop: 1, stairs: 1, lift: 1, pole: 1 };
const SEEP = [0, 0.0006, 0.0015, 0.003]; // water level per second, by depth
const STRAIN_MAX = 100;

// flooding and cave-ins
function tickCaves(P) {
  const d = -P.z;
  for (const c of P.comps) {
    if (!c.active) continue;
    c.level = Math.min(1, c.level + SEEP[d] * floodFactor(CLIMATE_W) * TICK);
    if (c.level > 0.15 && !c.wet) { c.wet = true; G.events.push({ type: 'wet', z: P.z }); }
    // strain: dug-out halls with no support creak; floodwater softens everything
    const u = c.unsup.length;
    let rate = c.unsupDug * 0.004 + u * 0.25 * c.level * c.level + c.tiles.length * 0.02 * Math.max(0, c.level - 0.5);
    if (rate < 0.001 && c.strain > 0) rate = -1;
    c.strain = Math.max(0, c.strain + rate * TICK);
    if (c.strain > STRAIN_MAX * 0.6 && !c.warned) { c.warned = true; G.events.push({ type: 'creak', z: P.z }); }
    if (c.strain < STRAIN_MAX * 0.4) c.warned = false;
    if (c.strain >= STRAIN_MAX) {
      const pool = c.unsup.length ? c.unsup : c.tiles, i = pool[(Math.random() * pool.length) | 0];
      collapse(P, i % P.W, (i / P.W) | 0, 2.5 + c.level * 1.5);
      settleCave(P, c);
      c.strain = 0; c.warned = false;
      return; // caves are rebuilt; carry on next tick
    }
  }
}
// after a cave-in the rest of the unpropped hall fills with rubble, so one cave-in
// opens one sinkhole instead of a chain of them across everything dug there.
// Floor under a building stays open (it now sits next to rubble, which holds it).
function settleCave(P, c) {
  let n = 0;
  for (const i of c.unsup) {
    if (P.tile[i] !== T_FLOOR || P.grid[i]) continue;
    if (P === G.planet && Math.hypot(i % P.W + 0.5 - G.player.x, ((i / P.W) | 0) + 0.5 - G.player.y) < 2) continue; // not on the engineer
    P.tile[i] = T_ROCK; P.wl[i] = 0; P.changed.add(i); n++;
    if (P.col) setTileCol(P, i);
  }
  if (n) P.dirty = true;
  return n;
}
// a cave-in: the roof falls here and in every layer above, up to a sinkhole on the surface
function collapse(P0, cx, cy, r) {
  const lost = []; let layers = 0;
  for (let z = P0.z; z <= 0; z++) {
    const P = G.layers[-z]; layers++;
    const gone = new Set();
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (!P.inb(x, y) || Math.hypot(x - cx, y - cy) > r + hash2(x, y, z) * 0.8 - 0.4) continue;
      const k = P.idx(x, y), e = P.entAt(x, y);
      if (e) gone.add(e);
      if (z < 0) { if (P.tile[k] === T_FLOOR) { P.tile[k] = T_ROCK; P.wl[k] = 0; P.changed.add(k); } }
      else if (P.tile[k] !== T_WATER && P.tile[k] !== T_DEEP) { P.tile[k] = T_PIT; P.feat[k] = 0; P.ore[k] = 0; P.amt[k] = 0; P.changed.add(k); P.featGone.add(k); }
      if (P.col) setTileCol(P, k);
      if (Math.random() < 0.5) G.events.push({ type: 'dust', z, x: x + Math.random(), y: y + Math.random() });
    }
    for (const e of gone) {
      if (!P.ents.has(e.id)) continue;
      lost.push(e.type); G.events.push({ type: 'fall', z, e: { ...e } });
      if (ui_winEnt() === e) G.events.push({ type: 'closewin' });
      P.remove(e);
      if (e.pair && G.layers[-e.pair.z].ents.has(e.pair.id)) { e.pair.pair = null; G.layers[-e.pair.z].remove(e.pair); lost.push(e.pair.type); }
    }
    P.dirty = true;
  }
  // get the engineer out of the rubble
  const p = G.player, P = G.planet;
  if (P0.id === P.id && !walkable(P, p.x, p.y)) {
    let best = null;
    for (let rad = 1; rad < 30 && !best; rad++) for (let a = 0; a < 24 && !best; a++) { const x = p.x + Math.cos(a / 24 * 6.283) * rad, y = p.y + Math.sin(a / 24 * 6.283) * rad; if (walkable(P, x, y)) best = [x, y]; }
    if (best) { p.x = best[0]; p.y = best[1]; }
    else { const S = G.layers[0]; p.z = 0; G.planet = S; p.x = S.W / 2 + 0.5; p.y = S.H / 2 + 0.5; G.events.push({ type: 'layer', z: 0 }); }
  }
  bump(G.stats, 'caveins');
  G.events.push({ type: 'cavein', z: P0.z, x: cx, y: cy, lost: lost.length });
}
let ui_winEnt = () => null;

function outTarget(P, e) {
  const [dx, dy] = DIRS[e.dir];
  let tx, ty;
  const mx = e.x + ((e.w - 1) >> 1), my = e.y + ((e.h - 1) >> 1);
  if (dx) { tx = dx > 0 ? e.x + e.w : e.x - 1; ty = my; } else { ty = dy > 0 ? e.y + e.h : e.y - 1; tx = mx; }
  return P.entAt(tx, ty);
}
// a splitter's favoured output as an index into its outs, or -1: outs run west to east (or north to south),
// so left of the way it faces is the first for north and east and the second for south and west
function splitterSide(e) { if (e.prio !== 'left' && e.prio !== 'right') return -1; const leftFirst = e.dir === 0 || e.dir === 1; return (e.prio === 'left') === leftFirst ? 0 : 1; }
// the tiles a drill mines: its footprint, or a wider square round its middle (BUILD.area)
function drillArea(e) {
  const b = BUILD[e.type], A = b.area || 0, out = [];
  if (!A) { for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) out.push([e.x + i, e.y + j]); return out; }
  const x0 = e.x + Math.floor((e.w - A) / 2), y0 = e.y + Math.floor((e.h - A) / 2);
  for (let j = 0; j < A; j++) for (let i = 0; i < A; i++) out.push([x0 + i, y0 + j]);
  return out;
}
// a drill hands over what it holds; Deep cutting's extra ore goes out one at a time after it
function dropHeld(e) { if (e.extra > 0) e.extra--; else e.hold = null; }
function inserterEnds(e) { const [dx, dy] = DIRS[e.dir], r = BUILD[e.type].reach || 1; return { sx: e.x - dx * r, sy: e.y - dy * r, tx: e.x + dx * r, ty: e.y + dy * r }; }
// items an electric inserter carries a swing (Bigger grips research); burner inserters always one
function gripOf(b) { return b.burner ? 1 : 1 + (G.tech.done['inserter-capacity'] ? 1 : 0) + (G.tech.done['inserter-capacity-2'] ? 1 : 0); }
// an inserter tops up a burner's fuel only to 5, so the rest of the coal on a belt goes on to the next one
function fuelFull(dst, it) {
  if (!isFuel(it) || !dst.fuel || dst.fuel.item !== it || dst.fuel.n < 5) return false;
  if (dst.k === 'furnace') return !furnaceRecipeFor(it);
  if (dst.k === 'assembler') return shopFuel(dst, it);
  return ['drill', 'boiler', 'mpump', 'thruster', 'inserter'].includes(dst.k);
}
const inserterTakes = (e, dst, it) => (!e.filter && !BUILD[e.type].sort || e.filter === it) && !fuelFull(dst, it);

const STUCK_S = 5; // seconds an inserter waits at a machine that will not take what it holds
function splitterHasRoom(sp) { let n = 0; for (const it of sp.items) if (it.lane === 1) n++; return n < 2; }
function updateInserter(P, e, b, sat, want) {
  const { sx, sy, tx, ty } = inserterEnds(e);
  const src = wagonAt(P, sx, sy) || P.entAt(sx, sy), dst = wagonAt(P, tx, ty) || P.entAt(tx, ty);
  let f = 1;
  const active = e.phase !== 0 || e.hand;
  if (b.elec) { want(e, active ? b.power : b.power * 0.05); f = sat(e); if (!f) { e.status = 'nopower'; return; } }
  if (e.phase === 0) {
    if (e.on === false) { e.status = 'off'; return; } // its wire condition says no
    e.status = 'waiting';
    if (!src || !dst) return;
    if (b.burner && e.energy < b.power * TICK && !e.fuel) {
      // a hungry burner inserter feeds itself from the fuel it handles
      for (const it of provides(src)) if (isFuel(it) && takeFrom(src, it)) { e.fuel = { item: it, n: 1 }; break; }
      if (!e.fuel) { e.status = 'nofuel'; return; }
    }
    if (b.sort && !e.filter) { e.status = 'nofilter'; return; }
    for (const it of provides(src)) {
      if (!inserterTakes(e, dst, it)) continue;
      if (dst.k === 'belt' ? beltHasRoom(dst, dropLane(dst, e.dir)) : dst.k === 'splitter' ? splitterHasRoom(dst) : accepts(dst, it)) {
        if (takeFrom(src, it)) {
          e.hand = it; e.hn = 1; e.phase = 1; e.t = 0; e.stuck = 0; wagonBusy(src);
          // a bigger grip takes more of the same item while there is some and the target would take it:
          // never more than the target still has room for, so nothing sits in the hand and blocks the others
          for (const grip = gripOf(b), room = grip > 1 ? gripRoom(dst, it, grip) : 1; e.hn < grip && e.hn < room && provides(src).includes(it) && takeFrom(src, it); ) e.hn++;
          break;
        }
      }
    }
    return;
  }
  if (b.burner) {
    let bf = burn(e, b.power * TICK);
    if (!bf) {
      // ran dry mid-swing: refuel from the fuel it handles, or burn the fuel in its hand
      if (src) for (const it of provides(src)) if (isFuel(it) && takeFrom(src, it)) { e.fuel = { item: it, n: 1 }; break; }
      if (!e.fuel && e.hand && isFuel(e.hand)) { e.fuel = { item: e.hand, n: e.hn || 1 }; e.hand = null; e.hn = 0; e.phase = 2; e.t = 0; }
      if (e.fuel) bf = burn(e, b.power * TICK);
    }
    if (!bf) { e.status = 'nofuel'; return; }
    f = bf;
  }
  e.status = 'working';
  e.t += TICK * f * b.rate * 2 * armRate();
  if (e.phase === 1 && e.t >= 1) {
    e.t = 1;
    if (!dst) return;
    while (e.hand && insertFacing(dst, e.hand, e.dir)) { wagonBusy(dst); if (--e.hn > 0) { if (dst.k === 'belt' || dst.k === 'splitter') break; } else { e.hand = null; e.hn = 0; } }
    if (!e.hand) { e.phase = 2; e.t = 0; e.stuck = 0; return; }
    e.status = 'blocked';
    // a machine that has not taken what it holds for STUCK_S seconds: put it back and look again
    // (a belt in front only needs a gap, so it waits)
    if (dst.k !== 'belt' && dst.k !== 'splitter' && (e.stuck = (e.stuck || 0) + TICK) >= STUCK_S && src) {
      while (e.hand && giveBack(src, e.hand)) { if (--e.hn <= 0) { e.hand = null; e.hn = 0; } }
      if (!e.hand) { e.phase = 2; e.t = 0; e.stuck = 0; }
    }
  } else if (e.phase === 2 && e.t >= 1) { e.t = 0; e.phase = 0; }
}
// how many more of an item the target takes right now, counting up to `max` on a copy of it, so a
// bigger grip never carries more than the target will take (rules v15 for capped ingredients; v17 for
// everything: fuel slots topped up to 5, reactors, turrets, chests, silos...)
function gripRoom(dst, it, max) {
  if (dst.k === 'belt' || dst.k === 'splitter') return max;
  const copy = { ...dst };
  for (const k of ['inv', 'cargo', 'store']) if (dst[k]) copy[k] = { ...dst[k] };
  for (const k of ['fuel', 'inp', 'out']) if (dst[k]) copy[k] = { ...dst[k] };
  let n = 0;
  while (n < max && !fuelFull(copy, it) && insert(copy, it)) n++;
  return n;
}
// How far the first item of a lane may ride on belt b: four items to a tile, at a standstill too. At a dead
// end it stops a gap short of the edge; behind a belt running the same way (or round a curve) it follows the
// last item there a gap behind, across the join; where it cannot get on (a side-load with no room, a full
// splitter) it waits a gap short. With room ahead it rides to the edge and crosses.
function beltEndLimit(b, n, len, entry, lane) {
  if (!n) return len - GAP;
  if (n.k === 'splitter') return splitterLaneRoom(n, lane) ? len : len - GAP;
  if (entry && G.play) { // people's games: a side belt closes up behind the item that just joined, so it fills the whole lane
    let ahead = Infinity;
    for (const o of n.items) if (o.lane === lane) { if (o.pos < entry - 0.001) { if (entry - o.pos < GAP - 0.001) return len - GAP; } else if (o.pos < ahead) ahead = o.pos; }
    return Math.min(len, len - GAP + ahead - entry);
  }
  if (entry) return beltHasRoom(n, lane) ? len : len - GAP;
  let rear = Infinity; for (const o of n.items) if (o.lane === lane && o.pos < rear) rear = o.pos;
  return Math.min(len, len - GAP + rear);
}
function splitterLaneRoom(sp, lane) { let c = 0; for (const o of sp.items) if (o.lane === lane) c++; return c < 2; }
// A splitter takes from the two belts behind it in turn: when both have an item waiting on a lane, the belt
// that gave the last one stands back, so two full belts merge half and half.
function splitterIntake(sp, from, item, lane) {
  if (!splitterLaneRoom(sp, lane)) return false;
  const side = sp.dir & 1 ? (from.y > sp.y ? 1 : 0) : (from.x > sp.x ? 1 : 0), turn = sp.inTog || (sp.inTog = [-1, -1]);
  if (turn[lane] === side) {
    const [dx, dy] = DIRS[sp.dir], ox = sp.dir & 1 ? sp.x - dx : sp.x + (side ^ 1), oy = sp.dir & 1 ? sp.y + (side ^ 1) : sp.y - dy;
    const P = G.layers[-sp.z], o = P && P.entAt(ox, oy);
    if (o && o !== from && o.k === 'belt' && o.next === sp) { const sp2 = BUILD[o.type].speed * TICK, ol = beltLen(o); if (o.items.some(q => q.lane === lane && q.pos + sp2 >= ol)) return false; }
  }
  sp.items.push({ item, pos: 0, lane }); turn[lane] = side; return true;
}
function beltHasRoom(b, lane = 1) { return !b.items.some(i => i.lane === lane && Math.abs(i.pos - 0.5) < GAP - 0.001); }

// ---------- research ----------
// a repeat research costs half as much again at every level
const techLevel = id => (G.tech.level && G.tech.level[id]) || 0;
function techUnits(t) { const n = paceUnits(t); return t.repeat ? Math.round(n * Math.pow(1.5, techLevel(t.id))) : n; }
// research the labs work on: the one chosen, or else the next in the queue that can start
// labs researching right now on this world (milestone Research hall)
function labsWorking() { let n = 0; for (const P of G.layers) for (const e of P.ents.values()) if (e.k === 'lab' && e.working) n++; return n; }
function curTech() {
  if (G.tech.cur && TECH[G.tech.cur] && techResearchable(TECH[G.tech.cur])) return TECH[G.tech.cur];
  G.tech.cur = null;
  const q = G.tech.queue || [];
  while (q.length) { const t = TECH[q[0]]; if (t && techResearchable(t)) { G.tech.cur = q.shift(); return t; } if (!t || G.tech.done[t.id] && !t.repeat || t.trigger || t.excl && G.tech.done[t.excl]) q.shift(); else break; }
  return null;
}
function techDone(id) {
  const t = TECH[id];
  // only the research that finished stops: one done by doing (a trigger) leaves the labs on theirs (rules v17)
  if (t.repeat) { G.tech.level = G.tech.level || {}; G.tech.level[id] = techLevel(id) + 1; G.tech.prog[id] = 0; if (G.tech.cur === id) G.tech.cur = null; G.techAt = G.time; G.events.push({ type: 'research', id, level: G.tech.level[id] }); return; }
  G.tech.done[id] = true; if (G.tech.cur === id) G.tech.cur = null; G.techAt = G.time;
  G.events.push({ type: 'research', id });
  if (t.age) { G.age = AGES.findIndex(a => a.id === t.age); G.events.push({ type: 'age', id: t.age }); }
}
function researchUnit(id) {
  G.tech.prog[id] = (G.tech.prog[id] || 0) + 1;
  if (CLIMATE_W && CLIMATE_W.led) ledAdd(CLIMATE_W, 'r', id, 1); // farworlds.js keeps the books of far worlds
  const t = TECH[id];
  if (G.tech.prog[id] >= techUnits(t) && (!G.tech.done[id] || t.repeat)) techDone(id);
}
// put a research at the end of the queue: once what it needs is done or queued ahead of it
function queueTech(id) {
  const t = TECH[id], Q = G.tech.queue || (G.tech.queue = []), list = () => [...(G.tech.cur ? [G.tech.cur] : []), ...Q];
  if (!t) return { ok: false, error: 'no research ' + id };
  if (t.trigger) return { ok: false, error: `${t.name} is unlocked by doing, not in labs: ${t.trigger.text}` };
  if (G.tech.done[t.id] && !t.repeat) return { ok: false, error: `${t.id} is already researched` };
  if (Q.includes(t.id) || G.tech.cur === t.id) return { ok: true, queue: list(), note: `${t.id} is already queued` };
  const ahead = new Set(list()), miss = t.needs.filter(n => !G.tech.done[n] && !ahead.has(n));
  // an either-or research whose other half is chosen (or queued ahead) can never start: it would sit at the head of the queue for good
  if (t.excl && (G.tech.done[t.excl] || ahead.has(t.excl))) return { ok: false, error: `${t.name} is closed: ${TECH[t.excl].name} is ${G.tech.done[t.excl] ? 'researched' : 'queued'}, and it is one or the other` };
  if (miss.length) return { ok: false, error: `queue ${miss.join(', ')} first: ${t.id} needs ${miss.length > 1 ? 'them' : 'it'}` };
  Q.push(t.id); curTech();
  return { ok: true, queued: t.name, queue: list() };
}
// research unlocked by doing: how far along, and done once its prerequisites are and the count is reached
function triggerCount(t) { const g = t.trigger; return Math.min(g.n, ((G.stats[g.stat] || {})[g.item]) || 0); }
function checkTriggers() {
  for (const t of TECHS) if (t.trigger && !G.tech.done[t.id] && t.needs.every(n => G.tech.done[n]) && triggerCount(t) >= t.trigger.n) techDone(t.id);
}
// can labs work on it now? (trigger research is done by doing, never in labs)
function techResearchable(t) { return !t.trigger && (t.repeat ? t.needs.every(n => G.tech.done[n]) && (!t.req || t.req()) : techAvailable(t)); }
// ---------- progressive disclosure of things: what you know exists ----------
// Players and agents are shown only what they have met: buildings and items they hold, made or
// built, made or used by a recipe they have unlocked, or paid for research they can start. One step
// ahead is a silhouette: what research you can start now would unlock (its shape, and the research
// that brings it). Research shows when its needs are done; the rest is a count.
// Read-only: nothing here changes the simulation. Cached for a game second.
let _knownAt = '', _known = null, _next = null;
function knownSets() {
  const key = G.time > 0 ? Math.floor(G.time) + ':' + Object.keys(G.tech.done).length + ':' + G.goal : '';
  if (_known && key && key === _knownAt) return;
  const s = new Set(), nx = new Map();
  for (const r of RECIPES) if (recipeUnlocked(r)) { for (const k in r.out) s.add(k); for (const k in r.in) s.add(k); }
  for (const k in G.inv) if (G.inv[k] > 0) s.add(k);
  for (const st of Object.values(G.stats || {})) if (st && typeof st === 'object') for (const k in st) if (ITEMS[k]) s.add(k);
  // what stands in your worlds, and what it holds
  for (const w of G.worlds || []) for (const L of w.layers || []) if (L.ents) for (const e of L.ents.values()) if (e.k !== 'rival' && ITEMS[e.type]) {
    s.add(e.type);
    for (const inv of [e.inv, e.recv]) if (inv && typeof inv === 'object') for (const k in inv) if (inv[k] > 0) s.add(k);
    for (const sl of [e.out, e.fuel, e.inp]) if (sl && sl.item) s.add(sl.item);
  }
  // the ground itself: ores, stone, wood (the map and its legend show them from the first minute)
  for (const k of Object.values(ORE)) if (k && ITEMS[k]) s.add(k);
  for (const k of ['wood', 'stone', 'coal']) if (ITEMS[k]) s.add(k);
  for (const t of TECHS) if (G.tech.done[t.id] || techAvailable(t)) for (const k in t.cost) s.add(k);
  for (const r of RECIPES) if (r.tech && !G.tech.done[r.tech] && TECH[r.tech] && techResearchable(TECH[r.tech])) for (const k in r.out) if (!s.has(k) && ITEMS[k] && !nx.has(k)) nx.set(k, r.tech);
  _known = s; _next = nx; _knownAt = key;
}
// have you met this item or building?
function itemKnown(it) { knownSets(); return _known.has(it); }
// the research you can start now that brings it, if it is one step away (a silhouette), else null
function itemNext(it) { knownSets(); return _next.get(it) || null; }
function knownItemIds() { knownSets(); return [..._known].filter(k => ITEMS[k]); }
function nextItemIds() { knownSets(); return [..._next.keys()]; }
// research is shown once all it needs is done (or it is done); a recipe once its research is shown
// (or is being researched, or queued: then what follows it can be queued too)
function techShown(t) { return !!t && (!!G.tech.done[t.id] || t.needs.every(n => G.tech.done[n] || G.tech.cur === n || (G.tech.queue || []).includes(n)) || goalTechs().has(t.id)); }
// research the current milestone names ("Research Railways"), and what it needs on the way, is met already
let goalTechMemo = { goal: -1, set: new Set() };
function goalTechs() {
  if (goalTechMemo.goal === G.goal) return goalTechMemo.set;
  const g = GOALS[G.goal], set = new Set(), hint = g && g.hint ? g.hint.toLowerCase() : '';
  const add = id => { if (set.has(id) || !TECH[id]) return; set.add(id); TECH[id].needs.forEach(add); };
  if (hint) for (const t of TECHS) if (new RegExp('\\b' + t.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(hint)) add(t.id);
  goalTechMemo = { goal: G.goal, set };
  return set;
}
function techAvailable(t) { return !G.tech.done[t.id] && !(t.excl && G.tech.done[t.excl]) && t.needs.every(n => G.tech.done[n]) && launches() >= (t.launches || 0) && (!t.minAge || G.age >= AGES.findIndex(a => a.id === t.minAge)) && (!t.req || t.req()); }

// ---------- hand crafting, with automatic intermediates ----------
function planCraft(recipeId, times, inv, steps, depth = 0) {
  const r = RECIPE[recipeId];
  if (depth > 6 || r.by || !recipeUnlocked(r)) return false;
  for (const k in r.in) {
    const need = r.in[k] * times, have = inv[k] || 0;
    if (have < need) {
      const sub = RECIPES.find(s => s.out[k] && !s.by && recipeUnlocked(s));
      if (!sub) return false;
      const t = Math.ceil((need - have) / sub.out[k]);
      if (!planCraft(sub.id, t, inv, steps, depth + 1)) return false;
    }
    inv[k] -= need;
  }
  for (const k in r.out) inv[k] = (inv[k] || 0) + r.out[k] * times;
  steps.push({ id: recipeId, n: times, final: depth === 0 });
  return true;
}
function maxCraftable(recipeId) {
  let lo = 0;
  for (const n of [1, 5, 10, 25, 50]) { const inv = { ...G.inv }; if (planCraft(recipeId, n, inv, [])) lo = n; else break; }
  return lo;
}
function craft(recipeId, times) {
  const inv = { ...G.inv }, steps = [];
  if (!planCraft(recipeId, times, inv, steps)) return false;
  const r = RECIPE[recipeId];
  for (const k in r.out) inv[k] -= r.out[k] * times; // delivered when done
  for (const k in inv) if (inv[k] <= 0) delete inv[k];
  G.inv = inv;
  for (const s of steps) G.queue.push({ id: s.id, n: s.n, left: s.n, p: 0, final: s.final });
  return true;
}
function updateCrafting() {
  const q = G.queue[0]; if (!q) return;
  const r = RECIPE[q.id];
  q.p += TICK * handRate() / Math.max(0.15, r.t * 0.75);
  if (q.p >= 1) {
    q.p = 0; q.left--;
    flowUsedAll(r.in); for (const k in r.out) flowMade(k, r.out[k]);
    if (q.final) for (const k in r.out) { invAdd(G.inv, k, r.out[k]); bump(G.stats.crafted, k, r.out[k]); G.events.push({ type: 'crafted', item: k, n: r.out[k] }); }
    if (q.left <= 0) G.queue.shift();
  }
}

// ---------- player ----------
const keys = {};
const analog = { x: 0, y: 0 }; // on-screen stick or gamepad, -1..1
function updatePlayer() {
  const p = G.player, P = G.planet;
  if (G.flight) { p.walk = 0; p.mining = null; return; } // riding the rocket
  let mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  let my = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  let mag = 1;
  if (!mx && !my && (analog.x || analog.y)) { mx = analog.x; my = analog.y; mag = Math.min(1, Math.hypot(mx, my)); }
  if (mx || my) {
    const wet = P.z < 0 ? (P.caveAt(Math.floor(p.x), Math.floor(p.y)) || { level: 0 }).level : 0;
    const under = P.entAt(Math.floor(p.x), Math.floor(p.y)), road = under && under.k === 'road' ? 1.5 : 1;
    const l = Math.hypot(mx, my), sp = 8.9 * walkRate() * TICK * (1 - 0.6 * wet) * mag * road * (P.z === 0 ? wxWalk(curWorld()) : 1);
    const nx = p.x + mx / l * sp, ny = p.y + my / l * sp;
    const stuck = !walkable(P, p.x, p.y); // e.g. an old save with a building on the player: let them walk out
    if (stuck || walkable(P, nx, p.y)) p.x = nx;
    if (stuck || walkable(P, p.x, ny)) p.y = ny;
    p.walk += TICK; p.face = Math.atan2(my, mx);
  } else p.walk = 0;
  // hand mining
  const m = p.mining;
  if (m) {
    const d = Math.hypot(m.x + 0.5 - p.x, m.y + 0.5 - p.y);
    if (d > handReach()) { p.mining = null; return; }
    const k = P.idx(m.x, m.y), ent0 = P.entAt(m.x, m.y), ent = isRivalEnt(ent0) ? null : ent0;
    if (ent0 && !ent) { p.mining = null; return; }
    // mining that started on ground (ore, trees, rock) never picks up a building it slides onto
    if (ent && m.noEnt) { p.mining = null; return; }
    const ruin = !ent && ruinAt(P, m.x, m.y); // Thren ruins (ruins.js): dig for relics
    const target = ent ? 'ent' : ruin ? (ruinDigBlock(ruin) ? null : 'ruin') : P.tile[k] === T_ROCK ? (canDig(P, m.x, m.y) ? 'rock' : null) : P.feat[k] ? 'feat' : P.ore[k] && P.ore[k] !== OIL ? 'ore' : null;
    if (!target) { p.mining = null; return; }
    const dur = target === 'ent' ? 0.35 : target === 'ruin' ? ruinDigTime() : target === 'rock' ? 0.9 : target === 'feat' ? (P.feat[k] === 2 ? 1.6 : 0.9) : 0.75;
    m.p += TICK * handRate() / dur; m.kind = target;
    if (m.p >= 1 && target !== 'ent') {
      const got = target === 'ruin' ? ruinDigYield(ruin) : target === 'rock' ? (P.ore[k] ? { stone: 2, [ORE[P.ore[k]]]: 3 } : { stone: 2 }) : target === 'feat' ? (P.feat[k] === 2 ? { stone: 20, coal: 4 } : { wood: 4 }) : { [ORE[P.ore[k]]]: 1 };
      if (!roomFor(got)) { m.p = 0; p.mining = null; G.events.push({ type: 'full' }); return; }
    }
    if (m.p >= 1) {
      m.p = 0; p.mined = (p.mined || 0) + 1;
      if (target === 'ent') { pickUp(ent); p.mining = null; }
      else if (target === 'ruin') {
        const got = ruinDig(ruin, 'you');
        for (const it in got) { invAdd(G.inv, it, got[it]); bump(G.stats.hand, it, got[it]); flowMade(it, got[it]); G.events.push({ type: 'gain', item: it, n: got[it], x: m.x, y: m.y }); }
        G.events.push({ type: 'dig', x: m.x, y: m.y }); if (ruinDigBlock(ruin)) p.mining = null;
      }
      else if (target === 'rock') {
        const got = { stone: 2 }; if (P.ore[k]) got[ORE[P.ore[k]]] = 3;
        P.dig(m.x, m.y);
        for (const it in got) { invAdd(G.inv, it, got[it]); bump(G.stats.hand, it, got[it]); flowMade(it, got[it]); G.events.push({ type: 'gain', item: it, n: got[it], x: m.x, y: m.y }); }
        bump(G.stats, 'dug'); G.events.push({ type: 'dig', x: m.x, y: m.y }); p.mining = null;
      }
      else if (target === 'feat') {
        const rock = P.feat[k] === 2; P.feat[k] = 0;
        const got = rock ? { stone: 20, coal: 4 } : { wood: 4 };
        for (const it in got) { invAdd(G.inv, it, got[it]); bump(G.stats.hand, it, got[it]); flowMade(it, got[it]); G.events.push({ type: 'gain', item: it, n: got[it], x: m.x, y: m.y }); }
        P.featGone.add(k); p.mining = null;
      } else {
        const it = ORE[P.ore[k]];
        if (--P.amt[k] <= 0) { P.ore[k] = 0; P.amt[k] = 0; }
        invAdd(G.inv, it); bump(G.stats.hand, it); flowMade(it); G.events.push({ type: 'gain', item: it, n: 1, x: m.x, y: m.y });
      }
    }
  }
}
// rock can be dug where it touches open floor (tunnels grow from where you are)
function canDig(P, x, y) {
  for (const [dx, dy] of DIRS) { const tx = x + dx, ty = y + dy; if (P.inb(tx, ty) && P.tile[P.idx(tx, ty)] === T_FLOOR) return true; }
  return false;
}
// take the stairs you stand next to; returns true if you moved
function useStairs() {
  const p = G.player, P = G.planet;
  // on the stairs or on any of the 8 tiles round them (it was 1.3 tiles from their middle, so a far corner of a tile next to them failed)
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  let best = null, bd = 1e9;
  for (const e of P.ents.values()) if (e.k === 'stairs' && e.pair && Math.abs(tx - e.x) <= 1 && Math.abs(ty - e.y) <= 1) { const d = Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y); if (d < bd) { bd = d; best = e; } }
  if (!best) return false;
  const to = best.pair;
  p.z = to.z; p.x = to.x + 0.5; p.y = to.y + 0.5; p.mining = null;
  G.planet = G.layers[-to.z];
  G.stats.deepest = Math.max(G.stats.deepest || 0, -to.z);
  G.events.push({ type: 'layer', z: to.z });
  return true;
}
// an engineer cut off on a patch of ground (an islet start from an older world, a lava flow) gets a sand causeway out
function freeEngineer() {
  const p = G.player, P = G.planet, w = curWorld();
  if (!P || P.z !== 0 || G.flight || !w || w.plat || isGasW(P)) return 0;
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (!P.inb(x, y) || SOLID[P.tile[P.idx(x, y)]] || P.landAround(x, y) >= MAINLAND) return 0;
  const laid = P.causeway(x, y);
  for (const k of laid) { P.changed.add(k); if (P.col) setTileCol(P, k); }
  if (!laid.length) return 0;
  P.shore = null; P.dirty = true; World.dirty = true;
  G.events.push({ type: 'causeway', n: laid.length });
  return laid.length;
}
function walkable(P, x, y) {
  for (const [ox, oy] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.3], [0.3, 0.3]]) {
    const tx = Math.floor(x + ox), ty = Math.floor(y + oy);
    if (!P.inb(tx, ty) || SOLID[P.tile[P.idx(tx, ty)]]) return false;
    const e = P.entAt(tx, ty); if (e && e.k !== 'belt' && e.k !== 'splitter' && e.k !== 'rail' && e.k !== 'road' && e.k !== 'inserter' && e.k !== 'pole' && e.k !== 'stairs' && e.k !== 'prop') return false;
    if (P.feat[P.idx(tx, ty)]) return false;
  }
  return true;
}
function pickUp(e, partner) {
  const P = G.layers[-e.z], give = (it, n) => { if (n > 0) invAdd(G.inv, it, n); };
  if (e.role === 'out') tunnelEmpty(e); // the way in keeps only what is on its own tile
  if (!partner) give(e.type, 1);
  if (e.recv) for (const k in e.recv) give(k, e.recv[k]);
  if (e.fuel) give(e.fuel.item, e.fuel.n);
  if (e.inp) give(e.inp.item, e.inp.n);
  if (e.out) give(e.out.item, e.out.n);
  if (e.inv) for (const k in e.inv) give(k, e.inv[k]);
  if (e.items) for (const i of e.items) give(i.item, 1);
  if (e.hand) give(e.hand, e.hn || 1);
  if (e.hold) give(e.hold, 1 + (e.extra || 0));
  if (e.payload) give(e.payload, 1);
  if (e.k === 'assembler' && e.prog > 0 && e.recipe) for (const k in RECIPE[e.recipe].in) give(k, RECIPE[e.recipe].in[k]);
  give('signal-wire', wireCount(e));
  peopleRehouse(P, e);
  P.remove(e);
  if (e.pair && !partner) { e.pair.pair = null; pickUp(e.pair, true); }
  // anyone standing on the other end of removed stairs is left where they are
  if (!partner) G.events.push({ type: 'pickup', item: e.type });
}

// ---------- rockets, flights and colonies ----------
// A flight: liftoff seen from the ground (0-4 s), the trip in the system view (4-14 s),
// then the pod falls onto the new world (14-18 s). The sim owns the clock; ui.js only draws it.
const FLIGHT = { up: 4, arrive: 14, land: 18 };
function colonized(pid) { return !!worldOf(pid) || (pid !== 'home' && !!(G.galaxy && G.galaxy.out && G.galaxy.out[pid])); } // a settled star counts before its base unfolds
function launchCheck(e, dest) {
  if (!e || e.k !== 'silo') return 'that is not a rocket silo';
  if (G.flight) return 'a rocket is already in flight';
  if (e.parts < partsNeeded()) return `the rocket is not built yet (${e.parts} of ${partsNeeded()} parts)`;
  if (e.payload !== 'colony-pod') return 'put a colony pod in the silo first';
  if (plumeBlockers(e).length) return PLUME_MSG;
  if (siloHold(e)) return HOLD_MSG;
  if (!G.tech.done.colonization) return 'research Colonization first';
  { const w = G.worlds.find(q => q.layers.includes(G.layers[-e.z])) || curWorld(), n = colonistsOn(w); if (n < PEOPLE.colonists) return `a colony needs ${PEOPLE.colonists} colonists, and only ${n} people live on ${PLANET[w.id].name}: build homes and feed them`; }
  if (!starOf(curWorldIdOf(G.layers[-e.z] || G.planet)).home) return 'colony pods only reach planets around the Hearth: send a seed ship to another star';
  const p = PLANET[dest]; if (!p) return 'unknown planet';
  if (p.home || colonized(dest)) return `${p.name} already has a colony`;
  if (G.dyson && G.dyson.planets.includes(dest)) return `${p.name} was taken apart for the sphere`;
  return '';
}
function launchRocket(e, dest) {
  const why = launchCheck(e, dest); if (why) return why;
  e.parts = 0; e.payload = null; e.status = 'nopayload';
  takeColonists(G.worlds.find(q => q.layers.includes(G.layers[-e.z])) || curWorld(), PEOPLE.colonists);
  const from = G.player.w; curWorld().dock = { x: G.player.x, y: G.player.y };
  // the engineer rides along in the capsule
  G.flight = { kind: 'colony', from, dest, t: 0, x: e.x + e.w / 2, y: e.y + e.h / 2, z: e.z };
  climateAdd(curWorld(), launchStrain());
  bump(G.stats, 'launches'); G.events.push({ type: 'launch', dest });
  return '';
}
// travel between colonized planets in a small shuttle (no rocket needed once a colony exists)
function travelCheck(dest) {
  if (G.flight) return 'already in flight';
  STAR[dest]; // a far star becomes known, with its world
  const p = PLANET[dest]; if (!p) return 'unknown planet';
  if (dest === G.player.w) return 'you are already there';
  if (!colonized(dest)) return `${p.name} has no colony yet: launch a colony pod from a rocket silo`;
  if (G.player.z !== 0) return 'go up to the surface first';
  return '';
}
function travel(dest) {
  const why = travelCheck(dest); if (why) return why;
  curWorld().dock = { x: G.player.x, y: G.player.y };
  // a courier between stars: the same shuttle ride, drawn on the galaxy map
  const jump = starOf(G.player.w) !== starOf(dest);
  G.flight = { kind: 'shuttle', jump, from: G.player.w, dest, t: FLIGHT.up - 1.5, x: G.player.x, y: G.player.y, z: 0 };
  G.events.push({ type: 'launch', dest, shuttle: true });
  return '';
}
function landingSite(P) {
  const cx = P.W >> 1, cy = P.H >> 1;
  for (let r = 0; r < 40; r++) for (let a = 0; a < Math.max(1, r * 6); a++) {
    const x = Math.round(cx - 1 + Math.cos(a / Math.max(1, r * 6) * 6.283) * r), y = Math.round(cy - 1 + Math.sin(a / Math.max(1, r * 6) * 6.283) * r);
    if (P.canPlace('colony-hub', x, y, 0) && P.canPlace('chest', x + 1, y + 4, 0)) return [x, y];
  }
  return [cx - 1, cy - 1];
}
function seedFor(pid) { let h = G.seed | 0; for (const ch of pid) h = Math.imul(h ^ ch.charCodeAt(0), 2654435761) >>> 0; return h; }
function makeWorld(pid, seed) {
  const w = { id: pid, seed, layers: makeLayers(seed, pid), nets: new Map(), land: null, plat: isPlat(pid) };
  G.worlds.push(w); World.dirty = true; return w;
}
function tickFlight() {
  const f = G.flight; f.t += TICK;
  if (f.t >= FLIGHT.arrive && !f.arrived) {
    f.arrived = true;
    let w = worldOf(f.dest);
    if (!w) w = materialize(f.dest); // a settled star's base unfolds as the courier lands
    if (!w) { w = makeWorld(f.dest, seedFor(f.dest)); const [x, y] = landingSite(w.layers[0]); w.land = { x, y }; }
    const L = w.land || { x: (w.layers[0].W >> 1) - 1, y: (w.layers[0].H >> 1) - 1 };
    G.player.w = f.dest; G.player.z = 0; G.layers = w.layers; G.planet = w.layers[0];
    G.player.x = L.x + 1.5; G.player.y = L.y + 4.5; G.player.mining = null;
    if (f.kind === 'shuttle' && w.dock) { G.player.x = w.dock.x; G.player.y = w.dock.y; }
    rebuildAll();
    G.events.push({ type: 'arrive', dest: f.dest, shuttle: f.kind === 'shuttle' });
  }
  if (f.t >= FLIGHT.land) {
    G.flight = null;
    if (f.kind === 'colony') {
      const w = worldOf(f.dest), P = w.layers[0], { x, y } = w.land;
      if (!P.entAt(x + 1, y + 1)) { const hub = P.place('colony-hub', x, y, 0); const kit = { ...COLONY_KIT, ...(TRAIT_KIT[f.dest] || {}) }; for (const k in kit) invAdd(hub.inv, k, kit[k]); }
      bump(G.stats, 'colonies');
      G.events.push({ type: 'colony', dest: f.dest });
    }
  }
}

// ---------- goals ----------
function checkGoals() {
  checkTriggers();
  while (G.goal < GOALS.length) {
    const g = GOALS[G.goal], [c, t] = g.check(G);
    if (c < t) break;
    for (const k in g.reward) invAdd(G.inv, k, g.reward[k]);
    G.events.push({ type: 'goal', goal: g });
    G.goal++; G.goalAt = G.time; // when the last milestone was reached (kardashev_state progress)
  }
}

// ---------- save / load (localStorage, this browser only) ----------
G.changedFeat = new Set();
const SAVE_KEYS = ['type', 'x', 'y', 'z', 'dir', 'energy', 'fuel', 'inp', 'out', 'prog', 'recipe', 'inv', 'recv', 'items', 'hand', 'phase', 't', 'hold', 'down', 'parts', 'payload', 'ffl', 'famt', 'fbuf', 'req', 'charge', 'bonus', 'route', 'auto', 'cargo', 'store', 'done', 'heat', 'melted', 'burn', 'hp', 'rid', 'garrison', 'cond', 'condMode', 'dial', 'dialOn', 'calc', 'sigOut', 'outCount', 'pop', 'mor', 'eat', 'rot', 'popCap', 'hn', 'stuck', 'filter', 'prio', 'extra', 'ybank', 'smog', 'end'];
function layerDiffs(layers, fresh) {
  return layers.map((P, d) => {
    const ore = [], F = fresh[d];
    for (let i = 0; i < P.amt.length; i++) if (P.amt[i] !== F.amt[i]) ore.push(i, P.amt[i]);
    const water = []; for (const c of P.comps || []) if (c.active && (c.level > 0 || c.strain > 0)) water.push([c.tiles[0], +c.level.toFixed(4), +c.strain.toFixed(2)]);
    return { ore, tiles: [...P.changed].map(k => [k, P.tile[k]]), water };
  });
}
function applyDiffs(layersOut, diffs) {
  diffs.forEach((L, i) => {
    const P = layersOut[i];
    for (const [k, t] of L.tiles) { P.tile[k] = t; P.changed.add(k); }
    for (let j = 0; j < L.ore.length; j += 2) { P.amt[L.ore[j]] = L.ore[j + 1]; if (L.ore[j + 1] <= 0) P.ore[L.ore[j]] = 0; }
  });
}
function applyWater(layersOut, diffs) {
  diffs.forEach((L, i) => { const P = layersOut[i]; for (const [k, lv, st] of L.water || []) { const c = P.comp[k] >= 0 && P.comps[P.comp[k]]; if (c) { c.level = lv; c.strain = st; c.wet = lv > 0.15; } } });
}
// the smoke cloud over a world's surface (links.js): the cells that hold any, so a load does not clear the air
function smogSave(P) { const out = []; if (P && P.smog) for (let i = 0; i < P.smog.length; i++) if (P.smog[i] > 1e-4) out.push(i, P.smog[i]); return out.length ? out : undefined; }
function smogLoad(P, list) { if (!P || !list || typeof smogGrid !== 'function') return; const g = smogGrid(P); for (let j = 0; j < list.length; j += 2) if (list[j] < g.length) g[list[j]] = list[j + 1]; }
// how well fed each power network was, by one member's place: a loaded game's machines do not miss a tick of power
function netSatSave(w) {
  const out = [], seen = new Set(); if (!w.nets) return undefined;
  for (const P of w.layers) for (const e of P.ents.values()) if (e.net >= 0 && !seen.has(e.net) && w.nets.has(e.net)) { seen.add(e.net); const v = w.nets.get(e.net).sat; if (v > 0) out.push([e.x, e.y, e.z || 0, v]); }
  return out.length ? out : undefined;
}
function netSatLoad(w, list) { for (const [x, y, z, v] of list || []) { const P = w.layers[-z], e = P && P.entAt(x, y), n = e && e.net >= 0 && w.nets.get(e.net); if (n) n.sat = v; } }
// the whole game as plain data: saveGame stores it, a #bench run's replay snapshots it (replay-snap.js)
function saveData() {
  {
    G._fresh = G._fresh || {};
    const worlds = G.worlds.map(w => {
      const fresh = G._fresh[w.id] || (G._fresh[w.id] = makeLayers(w.seed, w.id));
      return { id: w.id, seed: w.seed, land: w.land, dock: w.dock || undefined, climate: w.climate || 0, emit: w.emit || 0, remit: w.remit || 0, emitPrev: w._emitPrev, remitPrev: w._remitPrev, feat: [...w.layers[0].featGone], layers: layerDiffs(w.layers, fresh), sleep: w.sleep || undefined, led: w.led || undefined, pow: w.pow || undefined, emitRate: w.emitRate || undefined, smog: smogSave(w.layers[0]), nsat: netSatSave(w) };
    });
    const ents = [];
    for (const w of G.worlds) for (const P of w.layers) syncFluidMembers(P);
    for (const w of G.worlds) for (const P of w.layers) for (const e of P.ents.values()) { const o = { w: w.id, oid: e.id }; for (const k of SAVE_KEYS) if (e[k] !== undefined) o[k] = e[k]; ents.push(o); }
    const goalId = GOALS[G.goal] ? GOALS[G.goal].id : 'done';
    // a save made mid-flight lands you at the destination
    const flight = G.flight && !G.flight.arrived ? { ...G.flight, t: FLIGHT.arrive - TICK } : G.flight;
    const data = { v: 3, seed: G.seed, player: { ...G.player, mining: null }, inv: G.inv, queue: G.queue, tech: G.tech, stats: G.stats, peak: G.power.peak, goalId, time: G.time, age: G.age,
      worlds, ents, flight };
    for (const k in EXT) data[k] = G[k];
    return data;
  }
}
function saveGame() {
  try { localStorage.setItem('kardashev-save', packSave(JSON.stringify(saveData()))); return true; } catch (err) { return false; }
}
// data: a saveData() object to load instead of the stored save (a replay snapshot)
function loadGame(data) {
  let d = data; if (!d) try { d = JSON.parse(unpackSave(localStorage.getItem('kardashev-save'))); } catch (e) { return false; }
  if (!d || ![1, 2, 3].includes(d.v)) return false;
  newGame(d.seed);
  Object.assign(G.player, d.player); G.player.mining = null; G.player.z = G.player.z || 0; G.player.w = G.player.w || 'home';
  resetExt(); for (const k in EXT) if (d[k] !== undefined) G[k] = d[k];
  setPace(); // play.js
  G.inv = d.inv; G.queue = d.queue || []; G.tech = d.tech; G.stats = d.stats; G.power.peak = d.peak || 0; G.time = d.time; G.age = d.age || 0;
  G.goal = d.v === 1 ? d.goal : d.goalId === 'done' ? GOALS.length : Math.max(0, GOALS.findIndex(g => g.id === d.goalId));
  const worlds = d.v === 3 ? d.worlds : [{ id: 'home', seed: d.seed, layers: d.v === 1 ? [{ ore: d.ore, tiles: [] }] : d.layers }];
  for (const W of worlds) { STAR[W.id.replace(/^ring-/, '')]; const w = W.id === 'home' ? G.worlds[0] : makeWorld(W.id, W.seed); w.sleep = W.sleep || null; w.led = W.led || null; w.pow = W.pow || null; w.land = W.land || null; w.dock = W.dock || null; w.climate = W.climate || 0; w.emit = W.emit || 0; w.remit = W.remit || 0; w.emitRate = W.emitRate || 0; w._emitPrev = W.emitPrev; w._remitPrev = W.remitPrev; smogLoad(w.layers[0], W.smog); applyDiffs(w.layers, W.layers); ecoLoadWorld(w); traitsLoadWorld(w); for (const k of W.feat || d.feat || []) { w.layers[0].feat[k] = 0; w.layers[0].featGone.add(k); } }
  const idMap = new Map();
  for (const o of d.ents) { const w = worldOf(o.w || 'home'), P = w.layers[-(o.z || 0)]; const { w: _, oid, ...rest } = o; const e = P.place(o.type, o.x, o.y, o.dir); Object.assign(e, rest); e.z = P.z; if (oid) idMap.set(oid, e.id); }
  // signal wires name buildings by id, and ids are handed out afresh on load
  G.cwires = (G.cwires || []).filter(c => idMap.has(c.a) && idMap.has(c.b)).map(c => ({ ...c, a: idMap.get(c.a), b: idMap.get(c.b) }));
  // so does everything else that remembers a building by id: drones in flight, a rocket climbing, a rival's hall, a soldier's target
  const reId = id => idMap.get(id) || 0;
  for (const f of G.drones || []) { f.dock = reId(f.dock); f.src = reId(f.src); f.to = reId(f.to); }
  for (const l of G.liftoffs || []) if (l.silo) l.silo = reId(l.silo);
  for (const k in G.rivals || {}) if (G.rivals[k].hall !== undefined) G.rivals[k].hall = reId(G.rivals[k].hall);
  for (const u of G.units || []) if (u.tgt) u.tgt = reId(u.tgt);
  for (const w of G.worlds) linkPairs(w.layers);
  G.layers = curWorld().layers;
  rebuildAll();
  for (const W of worlds) netSatLoad(worldOf(W.id), W.nsat);
  for (const W of worlds) applyWater(worldOf(W.id).layers, W.layers);
  G.flight = d.flight || null;
  G.planet = G.layers[-G.player.z];
  freeEngineer();
  return true;
}
