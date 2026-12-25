// ============================================================
// Play: what makes a person's game quicker and livelier, and nothing else touches.
//
//   Overdrive  a charge that building, mining and running machines fill;
//              used, every machine on every world runs faster for a while.
//   Upgrades   every milestone offers three; one is kept for the rest of the game.
//   Pace       'quick' shrinks research and the space programme so all eight
//              ages can be reached; 'long' is the full-size game.
//
// It all hangs on G.play, saved with the game. G.play is null in scored runs,
// replays of them, the gym, the demos and for agents: every hook here then does
// nothing, so the benchmark rules are untouched. The buttons and windows are in
// src/ui/overdrive.js. Loaded after megaprojects.js, whose numbers it scales.
// ============================================================
'use strict';

EXT.play = () => null;
function newPlay(pace) { return { pace, perks: {}, picks: [], goal: G.goal, od: { charge: 0.5, left: 0, uses: 0 }, seen: null }; }

// ---------- upgrades ----------
const PERK_MAX = 5;
const PERKS = [
  { id: 'drill',   name: 'Sharper drills',   text: 'Drills dig 15% faster',              icon: 'electric-drill', by: { drill: 0.15 } },
  { id: 'smelt',   name: 'Hotter furnaces',  text: 'Furnaces smelt 15% faster',          icon: 'stone-furnace',  by: { furnace: 0.15 } },
  { id: 'make',    name: 'Quicker machines', text: 'Workshops, assemblers and vats work 15% faster', icon: 'assembler', by: { assembler: 0.15, chem: 0.15 } },
  { id: 'lab',     name: 'Bright labs',      text: 'Labs research 15% faster',           icon: 'lab',            by: { lab: 0.15 }, from: 6 },
  { id: 'silo',    name: 'Rocket crews',     text: 'Silos build rockets 25% faster',     icon: 'rocket-silo',    by: { silo: 0.25 }, age: 3 },
  { id: 'arm',     name: 'Swift arms',       text: 'Inserters swing 20% faster',         icon: 'inserter' },
  { id: 'yield',   name: 'Nothing wasted',   text: 'Machines make 4% extra for free',    icon: 'iron-gear' },
  { id: 'fuel',    name: 'Lean burners',     text: 'Burners use 15% less fuel',          icon: 'coal' },
  { id: 'grid',    name: 'Better wiring',    text: 'Every power network gives 10% more', icon: 'pole',           from: 7 },
  { id: 'legs',    name: 'Good boots',       text: 'Walk 12% faster',                    icon: 'belt' },
  { id: 'hands',   name: 'Strong hands',     text: 'Mine and craft by hand 40% faster',  icon: 'burner-drill' },
  { id: 'odlong',  name: 'Long overdrive',   text: 'Overdrive lasts 5 s longer',         icon: 'engine-unit' },
  { id: 'odfast',  name: 'Fast charge',      text: 'Overdrive fills 25% faster',         icon: 'copper-cable' },
];
const PERK = Object.fromEntries(PERKS.map(p => [p.id, p]));
// a crate of goods, by age: worth the most right now, worth nothing later
const CRATES = [{ 'belt': 60, 'iron-plate': 60, 'iron-gear': 30 }, { 'belt': 100, 'steel-plate': 60, 'circuit': 60, 'assembler': 3 }, { 'steel-plate': 150, 'relay-board': 50, 'engine-unit': 40 }, { 'steel-plate': 300, 'processor': 100, 'low-density-structure': 40 }];
const crateNow = () => CRATES[Math.min(G.age, CRATES.length - 1)];
const perk = id => (G.play && G.play.perks[id]) || 0;
// three different offers for a milestone. They come from the map's seed, so reloading does not deal new ones.
function offerFor(n) {
  const left = PERKS.filter(p => perk(p.id) < PERK_MAX && G.age >= (p.age || 0) && n >= (p.from || 0)), out = [];
  const roll = k => { let h = Math.imul((G.seed | 0) ^ Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b), 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x27d4eb2f); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  while (out.length < 3 && left.length) out.push(left.splice(Math.floor(roll(out.length) * left.length), 1)[0].id);
  if (n % 3 === 2 || out.length < 3) out[Math.min(2, out.length)] = 'crate';
  return out;
}
// the offer on the table: the first milestone still owed a choice
function perkOffer() {
  const p = G.play; if (!p || !p.picks.length) return null;
  if (!p.seen) p.seen = offerFor(p.picks[0]);
  return p.seen;
}
function takePerk(id) {
  const o = perkOffer(); if (!o || !o.includes(id)) return false;
  if (id === 'crate') { const c = crateNow(); for (const k in c) invAdd(G.inv, k, c[k]); }
  else G.play.perks[id] = perk(id) + 1;
  G.play.picks.shift(); G.play.seen = null; reboost();
  return true;
}

// ---------- overdrive ----------
const OVERDRIVE = { time: 20, speed: 1.5, move: 2, fill: 240 };
const overdriven = () => !!(G.play && G.play.od.left > 0);
const overdriveTime = () => OVERDRIVE.time + 5 * perk('odlong');
function reboost() { for (const w of G.worlds) for (const L of w.layers) L._boosted = false; }
function overdrive() {
  const p = G.play; if (!p || p.od.left > 0 || p.od.charge < 1) return false;
  p.od.left = overdriveTime(); p.od.charge = 0; p.od.uses++; reboost();
  G.events.push({ type: 'overdrive', on: true });
  return true;
}
// what the player's own hands have done so far: the charge grows with it
function handwork() {
  let n = 0; const s = G.stats;
  for (const k in s.hand) n += s.hand[k] * 0.4;
  for (const k in s.built) n += s.built[k] * (k === 'belt' || k === 'pipe' || k === 'rail' ? 0.4 : 1.5);
  return n;
}
function tickPlay() {
  const p = G.play; if (!p) return;
  const od = p.od;
  if (od.left > 0) { od.left -= TICK; if (od.left <= 0) { od.left = 0; reboost(); G.events.push({ type: 'overdrive', on: false }); } }
  if (p.goal < G.goal) { // milestones reached since: a choice for each, and a full charge
    while (p.goal < G.goal) p.picks.push(p.goal++);
    if (od.left <= 0) od.charge = 1;
    G.events.push({ type: 'upgrade' });
  }
  const steps = LAUNCH_STEPS.filter(s => s.n <= launches()).length;
  if (p.steps === undefined) p.steps = steps; // a save from before launch steps paid
  if (p.steps < steps) { while (p.steps < steps) p.picks.push(100 + p.steps++); G.events.push({ type: 'upgrade' }); } // a launch step pays a choice too
  const stars = Math.min(STAR_PICKS, G.stats.seeded || 0);
  if (p.stars === undefined) p.stars = stars;
  if (p.stars < stars) { while (p.stars < stars) p.picks.push(200 + p.stars++); G.events.push({ type: 'upgrade' }); } // so does each of the first stars settled
  if (((G.time * 60) | 0) % 60) return;
  const w = handwork(), did = p.work === undefined ? 0 : Math.max(0, w - p.work); p.work = w;
  if (od.left > 0 || od.charge >= 1) return;
  od.charge = Math.min(1, od.charge + (1 / OVERDRIVE.fill + Math.min(0.1, did / 100)) * (1 + 0.25 * perk('odfast')));
  if (od.charge >= 1) G.events.push({ type: 'charged' });
}
// speed and yield for every machine, on top of booster towers, workers and the cold (logistics.js computeBoosts)
function playBoosts(P) {
  if (!G.play) return;
  const add = {}, od = overdriven() ? OVERDRIVE.speed : 0, y = 0.04 * perk('yield');
  for (const p of PERKS) if (p.by) for (const k in p.by) add[k] = (add[k] || 0) + p.by[k] * perk(p.id);
  add.lab = (add.lab || 0) + satLab();
  const runs = supplied(curWorldIdOf(P));
  if (runs) for (const e of P.ents.values()) if (['drill', 'assembler', 'furnace', 'chem', 'lab', 'silo'].includes(e.k)) {
    const b = e.boost || (e.boost = { speed: 0, power: 0, prod: 0 });
    b.speed = (1 + b.speed) * (1 + SUPPLY.speed * runs) / (e.cold ? HOST.coldSpeed : 1) - 1; e.cold = false;
  }
  for (const e of P.ents.values()) {
    if (add[e.k] === undefined) continue;
    const s = add[e.k] + od, yy = e.k === 'lab' || e.k === 'drill' || e.k === 'silo' ? 0 : y; if (!s && !yy) continue;
    const b = e.boost || (e.boost = { speed: 0, power: 0, prod: 0 });
    b.speed = (1 + b.speed) * (1 + s) - 1; b.prod += yy;
  }
}
// satellites: after the first, each one in orbit makes every lab 5% faster, up to ten of them
const SAT = { each: 0.05, most: 10 };
const satLab = () => G.play ? SAT.each * Math.min(SAT.most, Math.max(0, (G.sats || 0) - 1)) : 0;
// what a planet taken apart sends home, so its special ore is not gone with it
const SALVAGE = { gorr: { 'tungsten-ore': 12000 }, nix: { ice: 4000 }, velm: { quartz: 8000 }, ashen: { 'copper-ore': 8000 } };
const salvageOf = id => { if (!G.play || !SALVAGE[id]) return null; const k = quickPace() ? 1 : 5, o = {}; for (const it in SALVAGE[id]) o[it] = SALVAGE[id][it] * k; return o; };
// supply runs: each colony asks for one good. A cargo rocket with enough of it makes the colony's machines faster
// for good, keeps them warm on an ice world, and adds power at its hub. Each run asks for more than the last.
const SUPPLY = { wants: { gorr: ['steel-plate', 400], nix: ['battery', 200], velm: ['circuit', 400], ashen: ['concrete', 300] }, most: 3, speed: 0.5, power: 1e6 };
const STAR_PICKS = 8; // stars settled that pay a choice of upgrade
const supplied = id => (G.play && G.play.supply && G.play.supply[id]) || 0;
function supplyWant(id) { const q = G.play && SUPPLY.wants[id], n = supplied(id); return q && worldOf(id) && n < SUPPLY.most ? { item: q[0], n: q[1] * (n + 1) } : null; }
// a silo that launches by itself waits while the good its colony asked for is still being loaded
function supplyFilling(e) { const q = e.route && !e.payload && e.cargo && supplyWant(e.route); return !!q && e.cargo[q.item] > 0 && e.cargo[q.item] < q.n; }
// other cargo leaves when the hold is full, or CARGO_WAIT seconds after the rocket and the first goods are there
const CARGO_WAIT = 120;
function cargoFilling(e) {
  if (!G.play || e.payload || !e.route || !e.cargo || !Object.keys(e.cargo).length || stacks(e.cargo) >= 20) { delete e.fillT; return false; }
  if (e.fillT === undefined) e.fillT = G.time;
  return G.time - e.fillT < CARGO_WAIT;
}
// a cargo rocket reached a colony: the colony takes what it asked for, the rest goes to the landing pads
function supplyArrives(s) {
  const q = supplyWant(s.dest); if (!q || (s.items[q.item] || 0) < q.n) return;
  s.items[q.item] -= q.n; if (!s.items[q.item]) delete s.items[q.item];
  (G.play.supply || (G.play.supply = {}))[s.dest] = supplied(s.dest) + 1; reboost();
  G.events.push({ type: 'supplied', dest: s.dest, n: supplied(s.dest) });
}
// words that are only true in people's games, or that agents' text says otherwise
const PLAY_DESC = {
  'tungsten-ore': 'Found on Gorr, on Cinder by the Maw, on ringworlds and around some stars. Smelts into tungsten plate.',
  'survey-satellite': 'A rocket payload. The first maps every planet. Each one brings 1,000 orbit packs, and each after the first makes labs 5% faster, up to 50%.',
};
PLAY_DESC['star-forge'] = 'Runs on the finished Dyson sphere of its star, so it needs no power lines. Lifts star matter off the sun. Inserters take it out.';
const descOf = id => (G.play && PLAY_DESC[id]) || DESC[id];
// plain factors the simulation multiplies by; all 1 without G.play
const moveRate = () => G.play ? (overdriven() ? OVERDRIVE.move : 1) : 1;           // belts
const armRate = () => G.play ? moveRate() * (1 + 0.2 * perk('arm')) : 1;           // inserters
const walkRate = () => G.play ? (1 + 0.12 * perk('legs')) * (overdriven() ? 1.3 : 1) : 1;
const handRate = () => G.play ? (1 + 0.4 * perk('hands')) * (overdriven() ? 2 : 1) : 1;
const fuelRate = () => G.play ? Math.pow(0.85, perk('fuel')) : 1;
const gridRate = () => G.play ? 1 + 0.1 * perk('grid') : 1;

// ---------- pace ----------
// Every number the quick pace changes, and the words that name it. The full-size values are read
// from the tables once, here, so they stay written in one place.
const QUICK = {
  // each gate opens on the launches the step before it needs: satellites to 14, colonies' cargo to 20, 16 mining ships to 36
  launches: { 1: 1, 4: 3, 8: 5, 16: 8, 32: 10, 64: 14, 256: 20, 1024: 36 },
  parts: 0.4, // of the parts a rocket takes
  sphere: { collectors: 200, belt: 1.5e5, breakTime: 300 },
  star: 80, forge: 2, lyTime: 20, mega: { brain: 60, ring: 60, engine: 50, lantern: 20 },
  floor: 0.25, // the disk of the Maw never gets dimmer than this, so the Last Lantern fills in minutes, not half an hour
  goals: { loop: 180, loopchem: 180, looplogic: 180, rocket: 40, l16: 8, swarm: 25, spread: 3 },
  // research units, by the dearest pack the research takes
  units: t => t.thren ? 1 : t.cost['orbit-pack'] ? 0.2 : t.cost['purple-science'] ? 0.3 : t.cost['blue-science'] ? 0.4 : t.cost['green-science'] ? 0.55 : 0.75,
  // the long line of research between the first colonies and cargo flights
  tech: { 'drones': 80, 'reusable-rockets-2': 100, 'orbital-yard': 40, 'reusable-rockets-3': 100, 'interplanetary-trade': 60 },
  goalText: { loop: ['10 minutes', '3 minutes'], loopchem: ['10 minutes', '3 minutes'], looplogic: ['10 minutes', '3 minutes'], colony: ['4 launches', '3 launches'], l16: ['16 launches', '8 launches'], trade: ['64 launches', '14 launches'],
    swarm: ['1,024', '36', '100 collectors', '25 collectors'], starsphere: ['1,000', '80'], spread: ['five', 'three'], brain: ['400', '60'], ring: ['600', '60'], engine: ['300', '50'], lantern: ['200', '20'] },
  techText: { 'rocket-silo': ['takes 100', 'takes 40'], 'reusable-rockets-1': ['50 parts', '20 parts', 'of 100', 'of 40'], 'reusable-rockets-2': ['25 parts', '10 parts'], 'reusable-rockets-3': ['10 parts', '4 parts'], 'clean-engines': ['a thousand', 'a hundred'],
    'wild-swarms': ['40 minutes', '3 minutes'], 'thinking-shells': ['400', '60'], 'ringworlds': ['600', '60'], 'black-hole-engineering': ['300', '50'], 'last-lantern': ['200', '20'] },
};
const FULL = { steps: LAUNCH_STEPS.map(s => s.n), tech: TECHS.map(t => [t, t.launches, t.text]), goals: GOALS.map(g => [g, g.check, g.hint]), sphere: { ...SPHERE }, star: GALAXY.starSphere, forge: GALAXY.forgeRate, lyTime: GALAXY.lyTime, floor: FADE.floor, mega: Object.fromEntries(Object.keys(MEGA).map(k => [k, MEGA[k].n])) };
const reword = (s, list) => { for (let i = 0; list && i < list.length; i += 2) s = s.replaceAll(list[i], list[i + 1]); return s; };
const quickPace = () => !!(G.play && G.play.pace === 'quick');
const paceParts = n => quickPace() ? Math.round(n * QUICK.parts) : n;
const paceUnits = t => quickPace() ? QUICK.tech[t.id] || Math.max(Math.min(t.units, 5), Math.round(t.units * QUICK.units(t))) : t.units;
const paceText = (goalId, s) => quickPace() ? reword(s, QUICK.goalText[goalId]) : s;
let _pace = false;
// called on every new game and load: the tables follow the game that is open
function setPace() {
  const q = quickPace(); if (q === _pace) return; _pace = q;
  LAUNCH_STEPS.forEach((s, i) => { s.n = q ? QUICK.launches[FULL.steps[i]] : FULL.steps[i]; });
  for (const [t, n, text] of FULL.tech) { if (n) t.launches = q ? QUICK.launches[n] : n; t.text = q ? reword(text, QUICK.techText[t.id]) : text; }
  for (const [g, check, hint] of FULL.goals) { const of = q && QUICK.goals[g.id]; g.check = of ? s => [Math.min(of, check(s)[0]), of] : check; g.hint = q ? reword(hint, QUICK.goalText[g.id]) : hint; }
  Object.assign(SPHERE, q ? QUICK.sphere : FULL.sphere); { const f = q ? QUICK : FULL; GALAXY.starSphere = f.star; GALAXY.forgeRate = f.forge; GALAXY.lyTime = f.lyTime; } FADE.floor = q ? QUICK.floor : FULL.floor;
  for (const k in MEGA) MEGA[k].n = q ? QUICK.mega[k] : FULL.mega[k];
}
function choosePace(pace) { if (!G.play || !['quick', 'long'].includes(pace)) return false; G.play.pace = pace; setPace(); return true; }
