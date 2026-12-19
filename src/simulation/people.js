// ============================================================
// The Kardashev: people. Homes, food and morale.
// Homes fill with workers when they are fed and content. Workers lend
// speed to the machines within their commute, the way booster towers do,
// and on a bad day they strike. Colony pods carry colonists, so every new
// world starts with people from an old one. Nothing here is needed to run
// a factory: a base without homes runs exactly as before.
// ============================================================
'use strict';

const PEOPLE = {
  eatEvery: 60,            // seconds one person takes to eat one food point
  food: { grain: 1, bread: 4, 'meal-pack': 6 },
  growth: 0.01,            // share of a home's room filled per second at good morale
  colonists: 20,           // a colony pod carries this many people
  hubCap: 40, hubReach: 10, hubWork: 0.05,
  hallReach: 14, hallWork: 0.1,
  smokeR: 5,               // smoky buildings this close to a home spoil it
  maxBoost: 0.5, minBoost: -0.3,
  store: 20,               // minutes of food a home keeps in its pantry
  yield: { home: 1, velm: 0.6, gorr: 0.8, ashen: 0.25, nix: 0.2, moru: 0.15 }, // how well crops grow, by planet (other worlds 0.5)
};
const PPL_WORK = ['assembler', 'chem', 'furnace', 'lab', 'drill', 'silo', 'forge'];

// ---- data: items, buildings, recipes, research ----
Object.assign(ITEMS, {
  'grain':           { name: 'Grain',              stack: 100 },
  'bread':           { name: 'Bread',              stack: 100 },
  'meal-pack':       { name: 'Meal pack',          stack: 100 },
  'cottage':         { name: 'Cottage',            stack: 20, place: 'cottage' },
  'row-houses':      { name: 'Row houses',         stack: 20, place: 'row-houses' },
  'tower-block':     { name: 'Tower block',        stack: 10, place: 'tower-block' },
  'arcology':        { name: 'Arcology',           stack: 5,  place: 'arcology' },
  'farm':            { name: 'Farm',               stack: 20, place: 'farm' },
  'greenhouse':      { name: 'Greenhouse',         stack: 10, place: 'greenhouse' },
  'market-hall':     { name: 'Market hall',        stack: 10, place: 'market-hall' },
  'tavern':          { name: 'Tavern',             stack: 10, place: 'tavern' },
  'broadcast-tower': { name: 'Broadcast tower',    stack: 10, place: 'broadcast-tower' },
});
Object.assign(BUILD, {
  'cottage':         { kind: 'house',   w: 2, h: 2, cap: 6,    reach: 7,  work: 0.05, hp: 240 },
  'row-houses':      { kind: 'house',   w: 3, h: 3, cap: 24,   reach: 10, work: 0.08, hp: 500, elec: true, power: 100e3 },
  'tower-block':     { kind: 'house',   w: 3, h: 3, cap: 120,  reach: 14, work: 0.12, hp: 900, elec: true, power: 1e6, comfort: 5 },
  'arcology':        { kind: 'house',   w: 6, h: 6, cap: 1000, reach: 24, work: 0.2,  hp: 4000, elec: true, power: 8e6, comfort: 12 },
  'farm':            { kind: 'farm',    w: 4, h: 4, grow: 4, surface: true },
  'greenhouse':      { kind: 'farm',    w: 4, h: 4, grow: 1.2, elec: true, power: 400e3, indoor: true },
  'market-hall':     { kind: 'market',  w: 3, h: 3, reach: 12, slots: 10 },
  'tavern':          { kind: 'amenity', w: 2, h: 2, reach: 9,  cheer: 12 },
  'broadcast-tower': { kind: 'amenity', w: 2, h: 2, reach: 20, cheer: 15, elec: true, power: 300e3 },
});
{
  const add = (...rs) => { for (const r of rs) { RECIPES.push(r); RECIPE[r.id] = r; } };
  add(
    { id: 'bread',           name: 'Bake bread', out: { 'bread': 1 }, in: { 'grain': 2 }, t: 3.2, by: 'furnace', tech: 'housing' },
    { id: 'cottage',         out: { 'cottage': 1 },         in: { 'wood': 10, 'stone-brick': 10, 'iron-plate': 4 }, t: 2, tech: 'housing' },
    { id: 'farm',            out: { 'farm': 1 },            in: { 'wood': 10, 'iron-gear': 4, 'stone': 10 }, t: 2, tech: 'housing' },
    { id: 'market-hall',     out: { 'market-hall': 1 },     in: { 'wood': 20, 'stone-brick': 20, 'iron-plate': 10 }, t: 3, tech: 'housing' },
    { id: 'tavern',          out: { 'tavern': 1 },          in: { 'wood': 30, 'stone-brick': 10, 'iron-plate': 4 }, t: 3, tech: 'housing' },
    { id: 'row-houses',      out: { 'row-houses': 1 },      in: { 'stone-brick': 30, 'steel-plate': 10, 'wood': 20, 'copper-cable': 10 }, t: 4, tech: 'row-houses' },
    { id: 'tower-block',     out: { 'tower-block': 1 },     in: { 'concrete': 40, 'steel-plate': 20, 'circuit': 10 }, t: 6, tech: 'tower-blocks' },
    { id: 'broadcast-tower', out: { 'broadcast-tower': 1 }, in: { 'steel-plate': 10, 'circuit': 10, 'copper-cable': 20 }, t: 4, tech: 'tower-blocks' },
    { id: 'greenhouse',      out: { 'greenhouse': 1 },      in: { 'steel-plate': 10, 'concrete': 10, 'circuit': 6, 'pipe': 4 }, t: 4, tech: 'greenhouses' },
    { id: 'meal-pack',       out: { 'meal-pack': 3 },       in: { 'bread': 2, 'plastic': 1 }, t: 4, tech: 'greenhouses' },
    { id: 'arcology',        out: { 'arcology': 1 },        in: { 'concrete': 200, 'steel-plate': 100, 'processor': 40, 'low-density-structure': 20 }, t: 20, tech: 'arcologies' },
  );
  const R1 = { 'red-science': 1 }, RG = { ...R1, 'green-science': 1 }, RGB = { ...RG, 'blue-science': 1 };
  const at = (id, ...ts) => { TECHS.splice(TECHS.findIndex(t => t.id === id), 0, ...ts); for (const t of ts) TECH[t.id] = t; };
  // units are already scaled for their age here (data.js scales its own list before this file runs)
  at('industrial-revolution',
    { id: 'housing', name: 'Housing', cost: R1, units: 50, t: 5, needs: ['automation'], text: 'Cottages, farms, market halls and taverns. Fed and content workers move in and speed up the machines near their homes. Bake grain into bread in a furnace.' });
  at('computing',
    { id: 'row-houses', name: 'Row houses', cost: RG, units: 180, t: 10, needs: ['industrial-revolution', 'housing'], text: 'Row houses: 24 people each, with electric light (100 kW). They reach machines 10 tiles away.' });
  at('rocketry',
    { id: 'tower-blocks', name: 'Tower blocks', cost: RGB, units: 320, t: 10, needs: ['row-houses', 'computing'], text: 'Tower blocks (120 people, 1 MW) and broadcast towers that cheer up every home within 20 tiles.' },
    { id: 'greenhouses', name: 'Greenhouses', cost: RGB, units: 280, t: 10, needs: ['housing', 'computing'], text: 'Greenhouses grow grain three times as fast as a farm, on any world and underground, at 400 kW. Meal packs from bread and plastic.' });
  at('interplanetary-trade',
    { id: 'arcologies', name: 'Arcologies', cost: { 'purple-science': 1, 'orbit-pack': 1 }, units: 300, t: 10, needs: ['colonization', 'tower-blocks'], launches: 4, text: 'Arcologies: a city of 1,000 in one 6 by 6 building, 8 MW. Its workers reach 24 tiles.' });
}
Object.assign(DESC, {
  'grain': 'Grown on farms and in greenhouses. People eat it raw (1 food point), but bread is better: bake it in a furnace.',
  'bread': 'Baked from 2 grain in any furnace. 4 food points.',
  'meal-pack': 'Bread and plastic, sealed. 6 food points, and it keeps for the trip to a colony.',
  'cottage': 'A home for 6. When fed and content they speed up machines within 7 tiles. Smoky buildings close by spoil their mood.',
  'row-houses': 'A home for 24, with electric light (100 kW). Workers reach machines 10 tiles away.',
  'tower-block': 'A home for 120 (1 MW). Workers reach machines 14 tiles away.',
  'arcology': 'A city of 1,000 under one roof (8 MW). Workers reach machines 24 tiles away.',
  'farm': 'Grows grain in the open: one every 4 seconds on Ember, slower on harsher worlds, and much slower when climate damage is high. Take it out with an inserter.',
  'greenhouse': 'Grows grain under glass and lamps, three times as fast as a farm, on any world and underground. 400 kW.',
  'market-hall': 'Food put in here goes out to every home within 12 tiles. One market feeds a whole street.',
  'tavern': 'Homes within 9 tiles are happier (+12 morale).',
  'broadcast-tower': 'Homes within 20 tiles are happier (+15 morale). 300 kW.',
});
COLONY_KIT.bread = 60; COLONY_KIT.farm = 2;
if (typeof SEED_KIT !== 'undefined') { SEED_KIT['meal-pack'] = 100; SEED_KIT.greenhouse = 2; }
EXT.people = () => ({ grief: {}, peak: 0, warn: {} });

// ---- who lives where ----
const isHome = e => e.k === 'house' || e.k === 'hub' || (e.type === 'rival-hall' && e.popCap > 0);
function homeCap(e) { return e.k === 'house' ? BUILD[e.type].cap : e.k === 'hub' ? PEOPLE.hubCap : e.popCap || 0; }
function homeReach(e) { return e.k === 'house' ? BUILD[e.type].reach : e.k === 'hub' ? PEOPLE.hubReach : PEOPLE.hallReach; }
function homeWork(e) { return e.k === 'house' ? BUILD[e.type].work : e.k === 'hub' ? PEOPLE.hubWork : PEOPLE.hallWork; }
function foodPoints(inv) { let s = 0; for (const k in PEOPLE.food) s += (inv && inv[k] || 0) * PEOPLE.food[k]; return s; }
function homesOf(w) { const r = []; for (const P of w.layers) for (const e of P.ents.values()) if (isHome(e)) r.push(e); return r; }
function popOf(w) { let n = 0; for (const e of homesOf(w)) n += e.pop || 0; return n; }
function popTotal() { let n = 0; for (const w of G.worlds) n += popOf(w); return n; }
function peopleState() { return G.people || (G.people = EXT.people()); }
// distance from a point to the nearest tile of a building
const pplDist = (e, x, y) => Math.hypot(Math.max(e.x - x, 0, x - (e.x + e.w)), Math.max(e.y - y, 0, y - (e.y + e.h)));

// a world's mood, people-weighted, with the reasons that move it most
function moraleOf(w) {
  let n = 0, s = 0; const why = {};
  for (const e of homesOf(w)) { const p = e.pop || 0; if (p < 0.5) continue; n += p; s += (e.mor ?? 50) * p; for (const [k, v] of e.why || []) why[k] = (why[k] || 0) + v * p; }
  return { pop: n, morale: n ? s / n : 0, why: Object.entries(why).map(([k, v]) => [k, v / (n || 1)]).filter(([, v]) => Math.abs(v) >= 0.5).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])) };
}

// ---- inserters and belts ----
function peopleAccepts(e, item) {
  const v = PEOPLE.food[item]; if (!v) return false;
  if (e.k === 'market') return stacks(e.inv || {}) < BUILD[e.type].slots || ((e.inv[item] || 0) % ITEMS[item].stack !== 0);
  if (e.k === 'house') return foodPoints(e.inv) + v <= Math.max(40, homeCap(e) * PEOPLE.store);
  return false;
}

// ---- machines: farms, power for homes and towers ----
let PPL_SEC = 0;
function tickPeopleMachines(P, w, sat, want) {
  const sec = ((G.time * 60) | 0) % 60 === 0;
  for (const e of P.ents.values()) {
    const b = BUILD[e.type];
    if (e.k === 'farm') {
      if (!e.inv) e.inv = {};
      e.working = false;
      if ((e.inv.grain || 0) >= 50) { e.status = 'blocked'; continue; }
      let f = 1;
      if (b.elec) { want(e, b.power); f = sat(e); if (!f) { e.status = 'nopower'; continue; } }
      const y = farmYield(w, e);
      if (y <= 0) { e.status = 'stormcrop'; continue; }
      e.status = 'working'; e.working = true;
      e.prog = (e.prog || 0) + TICK * f * y * OC() / b.grow;
      if (e.prog >= 1) { e.prog -= 1; invAdd(e.inv, 'grain'); bump(G.stats, 'grain'); flowMade('grain'); }
    } else if ((e.k === 'house' || e.k === 'amenity') && b.elec) {
      const lit = e.k === 'amenity' || (e.pop || 0) > 0.5;
      want(e, lit ? b.power : b.power * 0.05); e.powered = sat(e) > 0.5; e.working = e.powered && lit; e.status = e.powered ? 'working' : 'nopower';
    } else if (e.k === 'amenity' || e.k === 'market' || e.k === 'house') e.status = 'working';
  }
}
function farmYield(w, e) {
  const b = BUILD[e.type]; if (b.indoor) return 1;
  let y = PEOPLE.yield[w.id] ?? 0.5;
  y *= Math.max(0.15, 1 - climateOf(w) / 120); // a damaged climate means failed harvests
  const s = weatherOf(w); if (s && (s.kind === 'super' || s.kind === 'acid' || (s.kind === 'dust' && e.z === 0))) y *= s.kind === 'dust' ? 0.5 : 0;
  return y;
}

// ---- once a second: feeding, mood, growth ----
function tickPeople(w) {
  if (((G.time * 60) | 0) % 60 !== 0) return;
  const S = peopleState(), homes = homesOf(w);
  if (!homes.length) return;
  // assimilated peoples keep their own town and join the count
  for (const e of homes) if (e.k === 'hub' && e.pop === undefined) e.pop = PEOPLE.colonists;
  const grief = S.grief[w.id] = Math.max(0, (S.grief[w.id] || 0) - 0.1);
  const clim = climateOf(w), storm = weatherOf(w), r = typeof rivalOf === 'function' ? rivalOf(w.id) : null, war = r && r.state === 'war';
  // markets hand food out to the homes around them
  for (const P of w.layers) for (const m of P.ents.values()) {
    if ((m.k !== 'market' && m.k !== 'hub') || !m.inv) continue;
    const R = m.k === 'hub' ? PEOPLE.hubReach : BUILD[m.type].reach, mx = m.x + m.w / 2, my = m.y + m.h / 2;
    for (const h of P.ents.values()) {
      if (h.k !== 'house' || pplDist(h, mx, my) > R) continue;
      h.inv = h.inv || {};
      const want = Math.max(20, homeCap(h) * 6); // keep six minutes on the shelf
      for (let guard = 0; guard < 40 && foodPoints(h.inv) < want; guard++) {
        let moved = false;
        for (const k in PEOPLE.food) if ((m.inv[k] || 0) > 0 && foodPoints(h.inv) < want) { invTake(m.inv, k); invAdd(h.inv, k); moved = true; }
        if (!moved) break;
      }
    }
  }
  for (const e of homes) {
    const cap = homeCap(e), b = BUILD[e.type], P = w.layers[-e.z] || w.layers[0];
    if (e.pop === undefined) e.pop = 0;
    if (e.mor === undefined) e.mor = 50;
    const self = e.type === 'rival-hall'; // their own fields feed them
    // eat
    let hungry = false;
    if (!self && e.pop > 0) {
      e.eat = Math.min(5, (e.eat || 0) + e.pop / PEOPLE.eatEvery);
      const inv = e.inv || (e.inv = {}), kinds = Object.keys(PEOPLE.food).filter(k => inv[k] > 0);
      let i = (e.rot || 0);
      while (e.eat > 0 && kinds.some(k => inv[k] > 0)) {
        const k = kinds[i++ % kinds.length]; if (!(inv[k] > 0)) continue;
        invTake(inv, k); flowUsed(k, 1, w.id); e.eat -= PEOPLE.food[k];
      }
      e.rot = i % 7; hungry = e.eat > 1;
    }
    const inv = e.inv || {}, kinds = Object.keys(PEOPLE.food).filter(k => inv[k] > 0).length;
    // mood: what helps and what hurts, kept so the window can say why
    const why = [];
    if (!self) {
      if (hungry) why.push(['Hungry', -35]);
      else if (kinds || (e.pop > 0.5 && e.eat <= 0)) why.push(['Fed', 10]);
      if (kinds > 1) why.push(['Varied food', 5 * (kinds - 1)]);
    } else why.push(['Their own fields', 10]);
    if (b && b.elec && !e.powered) why.push(['No power', -15]);
    else if (w.dark) why.push(['Power cut', -10]); // the works stand still and the streets go dark
    if (b && b.comfort) why.push(['Comfort', b.comfort]);
    if (e.z < 0) why.push(['No sky', -10]);
    let cheer = 0, smoke = 0, trees = 0;
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    for (const o of P.ents.values()) {
      if (o.k === 'amenity' && (!BUILD[o.type].elec || o.powered) && pplDist(e, o.x + o.w / 2, o.y + o.h / 2) <= BUILD[o.type].reach) cheer += BUILD[o.type].cheer;
      else if (pplSmoky(o) && pplDist(e, o.x + o.w / 2, o.y + o.h / 2) <= PEOPLE.smokeR) smoke += 4;
    }
    if (P.z === 0) for (let y = Math.floor(cy) - 4; y <= cy + 4; y++) for (let x = Math.floor(cx) - 4; x <= cx + 4; x++) if (P.inb(x, y) && P.feat[P.idx(x, y)] === 1) trees++;
    if (cheer) why.push(['Taverns and towers', Math.min(25, cheer)]);
    if (trees) why.push(['Trees nearby', Math.min(8, trees)]);
    if (smoke) why.push(['Smoke', -Math.min(24, smoke)]);
    if (clim >= 5) why.push(['Climate damage', -Math.round(clim * 0.3)]);
    if (storm) why.push(['Storm', -10]);
    if (war) why.push(['War', -15]);
    if (w.raiders) why.push(['Raiders', -10]);
    if (grief >= 1) why.push(['Mourning', -Math.round(Math.min(30, grief))]);
    ruinMood(w, e, why); // Thren ruins nearby, and the Call (ruins.js)
    let target = 50; for (const [, v] of why) target += v;
    target = Math.max(0, Math.min(100, target));
    e.mor += (target - e.mor) * 0.08; e.why = why; e.hungry = hungry;
    // grow or shrink
    if (self) { /* a town keeps its size */ }
    else if (hungry) e.pop = Math.max(0, e.pop - Math.max(0.1, e.pop * 0.02));
    else if (e.mor < 20) e.pop = Math.max(0, e.pop - e.pop * 0.005);
    else if (e.mor >= 40 && e.pop < cap && (e.pop > 0.5 || kinds)) e.pop = Math.min(cap, e.pop + Math.max(0.05, cap * PEOPLE.growth) * (e.mor - 30) / 50);
  }
  // warnings, at most one of each kind a few minutes apart
  const m = moraleOf(w), warn = (k, html) => { if (G.time - (S.warn[w.id + k] || -1e9) > 180) { S.warn[w.id + k] = G.time; G.events.push({ type: 'people', w: w.id, html }); } };
  if (homes.some(e => e.hungry && e.pop > 1)) warn('h', `<b>Hunger on ${pplEsc(PLANET[w.id].name)}</b> Homes have run out of food and people are leaving. Farms, a furnace for bread, and a market hall next to the homes.`);
  if (m.pop > 5 && m.morale < 25) warn('s', `<b>Strike on ${pplEsc(PLANET[w.id].name)}</b> Morale is ${Math.round(m.morale)}. Unhappy workers slow the machines near their homes. Open the people panel to see why.`);
  S.peak = Math.max(S.peak || 0, popTotal());
}
function pplSmoky(o) { const b = BUILD[o.type]; return b && !b.elec && o.status === 'working' && (o.k === 'furnace' || o.k === 'boiler' || o.k === 'mpump' || (o.k === 'drill' && b.burner)); }
const pplEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- workers: a boost on machines within each home's reach (called from computeBoosts) ----
function moraleFactor(m) { return m >= 50 ? 1 + (m - 50) / 100 : m >= 25 ? (m - 25) / 25 : -0.5; }
function peopleBoosts(P) {
  const homes = []; for (const e of P.ents.values()) if (isHome(e) && (e.pop || 0) >= 0.5) homes.push(e);
  if (!homes.length) return;
  const mach = []; for (const e of P.ents.values()) if (PPL_WORK.includes(e.k)) mach.push(e);
  for (const h of homes) {
    const R = homeReach(h), f = homeWork(h) * Math.min(1, h.pop / Math.max(1, homeCap(h))) * moraleFactor(h.mor ?? 50), cx = h.x + h.w / 2, cy = h.y + h.h / 2;
    h.jobs = [];
    for (const e of mach) {
      if (pplDist(e, cx, cy) > R + Math.max(h.w, h.h) / 2) continue;
      const b = e.boost || (e.boost = { speed: 0, power: 0, prod: 0 });
      b.work = (b.work || 0) + f; if (h.jobs.length < 6) h.jobs.push([e.x + e.w / 2, e.y + e.h / 2]);
    }
  }
  for (const e of mach) if (e.boost && e.boost.work) { const wk = Math.max(PEOPLE.minBoost, Math.min(PEOPLE.maxBoost, e.boost.work)); e.boost.speed += wk; e.boost.work = wk; }
}

// ---- homes lost, homes taken down ----
// a home picked up by the engineer: its people move to other homes on the planet, or leave
function peopleRehouse(P, e) {
  if (!isHome(e) || !(e.pop > 0)) return;
  const w = G.worlds.find(q => q.layers.includes(P)); let left = e.pop; e.pop = 0;
  if (w) for (const h of homesOf(w)) { if (h === e || left <= 0) continue; const room = homeCap(h) - (h.pop || 0); if (room > 0) { const n = Math.min(room, left); h.pop = (h.pop || 0) + n; left -= n; } }
}
// a home destroyed by a storm, a raid or a meltdown: the people in it are lost, and the planet mourns
{
  const rm = Planet.prototype.remove;
  Planet.prototype.remove = function (e) {
    if (isHome(e) && e.pop >= 1) {
      const w = G.worlds.find(q => q.layers.includes(this)), n = Math.round(e.pop), S = peopleState();
      if (w) { S.grief[w.id] = Math.min(40, (S.grief[w.id] || 0) + 5 + n * 0.5); G.events.push({ type: 'people', w: w.id, html: `<b>${n} ${n === 1 ? 'person' : 'people'} lost</b> ${ITEMS[e.type] ? pplEsc(ITEMS[e.type].name) : 'A home'} on ${pplEsc(PLANET[w.id].name)} was destroyed. The planet mourns: morale falls for a few minutes.`, ms: 7000 }); }
      bump(G.stats, 'peopleLost', n); e.pop = 0;
    }
    return rm.call(this, e);
  };
}

// ---- colonists ----
function colonistsOn(w) { return Math.floor(popOf(w)); }
function takeColonists(w, n) {
  const hs = homesOf(w).filter(h => h.k !== 'hub' && h.pop > 0); let tot = hs.reduce((s, h) => s + h.pop, 0);
  if (tot < n) { hs.push(...homesOf(w).filter(h => h.k === 'hub' && h.pop > 0)); tot = hs.reduce((s, h) => s + h.pop, 0); }
  if (tot <= 0) return;
  for (const h of hs) h.pop = Math.max(0, h.pop - n * h.pop / tot);
}

// ---- assimilated peoples become ours ----
function rivalPeople(r) { return Math.round(60 * Math.pow(2.2, Math.min(6, r.age || 0))); }
function tickRivalPeople() {
  if (((G.time * 60) | 0) % 60 !== 30) return;
  for (const r of Object.values(G.rivals || {})) {
    if (r.state !== 'assimilated' || r.joined) continue;
    const h = typeof rivalHall === 'function' && rivalHall(r); if (!h) continue;
    r.joined = true; h.popCap = h.pop = rivalPeople(r); h.mor = 60;
    G.events.push({ type: 'people', w: r.w, html: `<b>${h.pop.toLocaleString()} new citizens</b> ${pplEsc(r.name.replace(/^the /, 'The '))} keep their town and work for us now: their workers speed up machines within ${PEOPLE.hallReach} tiles of their capital.`, ms: 8000 });
  }
}

// ---- the window for one building ----
function peopleEntHTML(e, esc, img) {
  const w = G.worlds.find(q => q.id === G.player.w);
  if (e.k === 'farm') {
    const y = w ? farmYield(w, e) : 1, b = BUILD[e.type];
    return `<p style="color:#d4c6aa;font-size:14px;margin:0">${e.status === 'nopower' ? '<b style="color:var(--bad)">No power.</b> ' : e.status === 'blocked' ? '<b>Full.</b> Take the grain out with an inserter. ' : e.status === 'stormcrop' ? '<b style="color:var(--bad)">The storm is ruining the crop.</b> ' : ''}One grain every ${(b.grow / Math.max(0.01, y)).toFixed(1)} s here${b.indoor ? '' : ` (${Math.round(y * 100)}% of a good harvest on ${esc(PLANET[G.player.w].name)}${climateOf(w) >= 10 ? ', hurt by climate damage' : ''})`}.</p><div class="grid" style="margin-top:6px">${Object.keys(e.inv || {}).map(it => `<div class="slot" data-take="inv:${it}" data-tip="item:${it}">${img(it)}<span class="n">${e.inv[it]}</span></div>`).join('') || '<span style="color:var(--mute)">Growing</span>'}</div>`;
  }
  if (e.k === 'market') {
    const n = [...(G.layers[-e.z] || G.planet).ents.values()].filter(h => h.k === 'house' && pplDist(h, e.x + e.w / 2, e.y + e.h / 2) <= BUILD[e.type].reach).length;
    return `<p style="color:#d4c6aa;font-size:14px;margin:0">Feeds ${n} home${n === 1 ? '' : 's'} within ${BUILD[e.type].reach} tiles. Bread, grain and meal packs go in by inserter or by hand.</p><div class="grid" style="margin-top:6px">${Object.keys(e.inv || {}).map(it => `<div class="slot" data-take="inv:${it}" data-tip="item:${it}">${img(it)}<span class="n">${e.inv[it]}</span></div>`).join('') || '<span style="color:var(--mute)">Empty</span>'}</div>`;
  }
  if (e.k === 'amenity') return `<p style="color:#d4c6aa;font-size:14px;margin:0">+${BUILD[e.type].cheer} morale for every home within ${BUILD[e.type].reach} tiles${BUILD[e.type].elec && !e.powered ? '. <b style="color:var(--bad)">Needs power.</b>' : '.'}</p>`;
  if (!isHome(e)) return '';
  const cap = homeCap(e), pop = Math.floor(e.pop || 0), mor = Math.round(e.mor ?? 50), boost = homeWork(e) * Math.min(1, (e.pop || 0) / Math.max(1, cap)) * moraleFactor(e.mor ?? 50);
  let h = `<p style="margin:0 0 4px;font-size:15px"><b>${pop.toLocaleString()}</b> of ${cap.toLocaleString()} people · morale <b style="color:${mor < 25 ? 'var(--bad)' : mor < 50 ? 'var(--copper)' : '#9fd88a'}">${mor}</b></p>
    <div class="bar" style="max-width:360px;height:8px"><i style="width:${mor}%"></i></div>
    <p style="font-size:13px;margin:6px 0 0">${(e.why || []).map(([k, v]) => `<span style="white-space:nowrap;color:${v < 0 ? 'var(--bad)' : '#9fd88a'}">${esc(k)} ${v > 0 ? '+' : ''}${v}</span>`).join(' · ')}</p>
    <p style="font-size:13px;margin:4px 0 0;color:#d4c6aa">${pop < 1 ? 'Empty. ' : ''}Workers ${boost >= 0 ? 'add' : 'take'} ${Math.abs(Math.round(boost * 100))}% ${boost >= 0 ? 'to the speed of' : 'from'} machines within ${homeReach(e)} tiles${e.jobs ? ` (${e.jobs.length >= 6 ? '6 or more' : e.jobs.length} in reach)` : ''}.${mor < 25 ? ' <b style="color:var(--bad)">On strike.</b>' : ''}</p>`;
  if (e.type !== 'rival-hall' && e.k !== 'hub') h += `<h4 style="margin:8px 0 4px">Pantry ${Math.round(foodPoints(e.inv) / Math.max(0.1, (e.pop || 0) / PEOPLE.eatEvery) / 60) || 0} min</h4><div class="grid">${Object.keys(e.inv || {}).filter(k => e.inv[k] > 0).map(it => `<div class="slot" data-tip="item:${it}">${img(it)}<span class="n">${e.inv[it]}</span></div>`).join('') || `<span style="color:var(--mute)">${e.hungry ? '<b style="color:var(--bad)">No food.</b> ' : ''}Feed it with an inserter, or put a market hall within 12 tiles.</span>`}</div>`;
  if (e.k === 'hub') h += `<p style="font-size:13px;margin:4px 0 0;color:var(--mute)">The colonists live in the hub and eat food stored in it.</p>`;
  h += `<button class="btn" data-act="people" style="margin-top:8px">People on every planet (P)</button>`;
  if (e.type === 'rival-hall') h += `<p style="font-size:13px;margin:4px 0 0;color:var(--mute)">They feed themselves from their own fields.</p>`;
  return h;
}
function pplFeedButtons(e) {
  const have = Object.keys(PEOPLE.food).filter(k => (G.inv[k] || 0) > 0);
  return have.length ? `<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${have.map(k => `<button class="btn" data-act="feed:${k}">Put in ${pplEsc(ITEMS[k].name.toLowerCase())} (${G.inv[k]})</button>`).join('')}</div>` : '';
}
function peopleFeed(e, item) { let n = 0; while ((G.inv[item] || 0) > 0 && (e.k === 'hub' || peopleAccepts(e, item)) && n < 200) { invTake(G.inv, item); invAdd(e.inv || (e.inv = {}), item); n++; } return n; }

// ---- the people panel ----
// how your towns compare with the rival's: families move toward the happier side
function pplRivalLine(w, m, esc) {
  const r = typeof rivalOf === 'function' && rivalOf(w.id); if (!r || !r.contact || !rivalAlive(r) || typeof rivalMood !== 'function') return '';
  const t = rivalMood(r, w), gap = m.morale - t;
  return `<div style="font-size:12px;color:var(--mute);margin-top:2px">${esc(r.name.replace(/^the /, 'The '))}' towns: morale ${Math.round(t)}. ${r.state === 'war' ? 'Nobody moves during a war.' : gap >= LINK.migrateGap ? 'Yours are happier: their families move into your empty homes.' : m.morale < 25 ? 'Your people are leaving for them.' : `Their families move to you while your morale is ${LINK.migrateGap} or more above theirs.`}</div>`;
}
function peopleWinHTML(esc) {
  const worlds = G.worlds.filter(w => homesOf(w).length);
  let h = `<p class="dtl" style="margin:0 0 10px;color:#d4c6aa;font-size:14px">People live in homes. Fed and content, they move in and speed up the machines near their homes (up to +${PEOPLE.maxBoost * 100}%). Hungry, they leave; miserable, they strike and slow those machines down. A colony pod carries ${PEOPLE.colonists} of them to a new world.</p>`;
  if (!worlds.length) return h + `<p class="keep" style="color:var(--mute);font-size:14px">${G.tech.done.housing ? 'No homes yet. Craft a cottage and a farm (People group in the crafting menu).' : 'Research Housing to build cottages, farms, market halls and taverns.'}</p>`;
  for (const w of worlds) {
    const m = moraleOf(w), homes = homesOf(w), cap = homes.reduce((s, e) => s + homeCap(e), 0);
    let grow = 0, eat = m.pop / PEOPLE.eatEvery * 60;
    for (const P of w.layers) for (const e of P.ents.values()) if (e.k === 'farm' && e.working) grow += 60 / BUILD[e.type].grow * farmYield(w, e);
    h += `<div style="padding:8px 0;border-top:1px solid rgba(201,151,63,.2)"><div style="display:flex;gap:8px;align-items:baseline"><b style="flex:1;font-size:16px">${esc(PLANET[w.id].name)}</b><span>${Math.floor(m.pop).toLocaleString()} of ${cap.toLocaleString()} · morale <b style="color:${m.morale < 25 ? 'var(--bad)' : m.morale < 50 ? 'var(--copper)' : '#9fd88a'}">${Math.round(m.morale)}</b></span></div>
      <div style="font-size:13px;color:#d4c6aa">${homes.length} home${homes.length === 1 ? '' : 's'} · they eat ${Math.round(eat)} food points a minute · farms grow ${Math.round(grow)} grain a minute (${Math.round(grow * 2)} points as bread)${homes.some(e => e.hungry && e.pop > 1) ? ' · <b style="color:var(--bad)">hungry homes</b>' : ''}</div>
      ${m.why.length ? `<div style="font-size:13px;margin-top:2px">${m.why.slice(0, 7).map(([k, v]) => `<span style="white-space:nowrap;color:${v < 0 ? 'var(--bad)' : '#9fd88a'}">${esc(k)} ${v > 0 ? '+' : ''}${Math.round(v)}</span>`).join(' · ')}</div>` : ''}${pplRivalLine(w, m, esc)}</div>`;
  }
  return h + `<p style="font-size:12px;color:var(--mute);margin:8px 0 0">Tips: put homes near the works but out of the smoke (burner drills, stone furnaces and boilers within ${PEOPLE.smokeR} tiles), a market hall among them, and a tavern. Storms and raids that hit homes kill the people inside.</p>`;
}

// ---- drawing ----
function drawPeopleEnt(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2, night = e.icon ? 0 : 1 - sunlight(), lived = e.icon || (e.pop || 0) >= 0.5;
  const win = (x, y, ww, hh, k) => { const on = lived && (night > 0.3 ? hash2(e.x * 7 + k, e.y, 3) > 0.25 : hash2(e.x + k, e.y * 3, 9) > 0.7); c.fillStyle = on ? (night > 0.3 ? '#ffd58a' : '#f2e6c8') : '#2a2e36'; c.fillRect(x, y, ww, hh); if (on && night > 0.3) glow(c, x + ww / 2, y + hh / 2, S * 0.5, 0.35 * night, '255,200,120'); };
  shadow(c, px, py, w, h, S);
  switch (e.type) {
    case 'cottage': {
      c.fillStyle = lg(c, px, py, px, py + h, '#c9b08a', '#8a6f4c'); rr(c, px + S * 0.15, py + S * 0.5, w - S * 0.3, h - S * 0.6, S * 0.06); c.fill();
      c.fillStyle = lg(c, px, py, px, py + h * 0.6, '#b0533a', '#6e2e20'); c.beginPath(); c.moveTo(px + S * 0.05, py + S * 0.7); c.lineTo(cx, py + S * 0.1); c.lineTo(px + w - S * 0.05, py + S * 0.7); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.moveTo(cx, py + S * 0.1); c.lineTo(px + w - S * 0.05, py + S * 0.7); c.lineTo(cx, py + S * 0.7); c.closePath(); c.fill();
      c.fillStyle = '#5a4030'; c.fillRect(px + w - S * 0.55, py + S * 0.15, S * 0.18, S * 0.35); // chimney
      win(px + S * 0.35, py + S * 1.0, S * 0.35, S * 0.3, 1); win(px + w - S * 0.7, py + S * 1.0, S * 0.35, S * 0.3, 2);
      c.fillStyle = '#4a2f1c'; c.fillRect(cx - S * 0.15, py + h - S * 0.55, S * 0.3, S * 0.45);
      if (lived && !e.icon && (e.pop || 0) > 1) { const t = (time * 0.5 + e.x * 0.3) % 1; c.fillStyle = `rgba(200,200,200,${0.35 * (1 - t)})`; c.beginPath(); c.arc(px + w - S * 0.46 + t * S * 0.3, py + S * 0.1 - t * S * 0.5, S * (0.1 + t * 0.15), 0, 7); c.fill(); }
      break;
    }
    case 'row-houses': {
      for (let i = 0; i < 3; i++) {
        const x = px + S * 0.1 + i * (w - S * 0.2) / 3, ww = (w - S * 0.2) / 3;
        c.fillStyle = lg(c, x, py, x, py + h, ['#b87a5a', '#a86a4c', '#c08a66'][i], '#6a4030'); c.fillRect(x, py + S * 0.6, ww - S * 0.04, h - S * 0.7);
        c.fillStyle = ['#4a5a6a', '#56484a', '#4a5a6a'][i]; c.fillRect(x - S * 0.02, py + S * 0.3, ww, S * 0.4);
        for (let r = 0; r < 2; r++) win(x + ww * 0.25, py + S * (1.0 + r * 0.75), ww * 0.45, S * 0.35, i * 3 + r);
        c.fillStyle = '#3a2618'; c.fillRect(x + ww * 0.35, py + h - S * 0.45, ww * 0.3, S * 0.4);
      }
      break;
    }
    case 'tower-block': {
      c.fillStyle = lg(c, px, py, px + w, py + h, '#cfc8ba', '#7d776c'); rr(c, px + S * 0.15, py + S * 0.15, w - S * 0.3, h - S * 0.3, S * 0.1); c.fill();
      c.fillStyle = '#a8a092'; c.fillRect(px + S * 0.15, py + S * 0.15, w - S * 0.3, S * 0.25);
      for (let r = 0; r < 5; r++) for (let q = 0; q < 4; q++) win(px + S * (0.4 + q * 0.58), py + S * (0.55 + r * 0.45), S * 0.32, S * 0.24, r * 5 + q);
      break;
    }
    case 'arcology': {
      c.fillStyle = lg(c, px, py, px + w, py + h, '#d9d3c2', '#6f7a70'); c.beginPath(); c.ellipse(cx, cy, w * 0.46, h * 0.46, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(120,180,110,.85)'; for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(cx, cy, w * (0.4 - k * 0.11), h * (0.4 - k * 0.11), 0, 0, 7); c.strokeStyle = k % 2 ? '#7fb070' : '#e8e2d2'; c.lineWidth = S * 0.35; c.stroke(); }
      for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, rr2 = w * 0.36; win(cx + Math.cos(a) * rr2 - S * 0.1, cy + Math.sin(a) * rr2 * (h / w) - S * 0.08, S * 0.2, S * 0.16, k); }
      c.fillStyle = lg(c, cx, cy - S, cx, cy + S, '#bfe6ff', '#5f8fb0'); c.beginPath(); c.arc(cx, cy, S * 0.9, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(cx - S * 0.3, cy - S * 0.35, S * 0.35, S * 0.18, -0.5, 0, 7); c.fill();
      break;
    }
    case 'farm': {
      c.fillStyle = '#6a4a2c'; rr(c, px + S * 0.06, py + S * 0.06, w - S * 0.12, h - S * 0.12, S * 0.1); c.fill();
      const g = e.icon ? 0.7 : e.status === 'blocked' ? 1 : Math.min(1, e.prog || 0), ripe = g > 0.85;
      for (let r = 0; r < 7; r++) {
        const y = py + S * (0.35 + r * 0.52);
        c.fillStyle = '#4e3520'; c.fillRect(px + S * 0.25, y + S * 0.12, w - S * 0.5, S * 0.12);
        c.fillStyle = ripe ? '#e0b54a' : g > 0.5 ? '#b8b048' : '#6f9a46';
        for (let q = 0; q < 9; q++) { const x = px + S * (0.35 + q * 0.4), sway = Math.sin(time * 2 + q * 0.7 + r) * S * 0.03 * (e.icon ? 0 : 1); c.fillRect(x + sway, y - S * 0.12 * g, S * 0.1, S * (0.12 + 0.2 * g)); }
      }
      c.strokeStyle = '#8a6a44'; c.lineWidth = S * 0.06; rr(c, px + S * 0.06, py + S * 0.06, w - S * 0.12, h - S * 0.12, S * 0.1); c.stroke();
      break;
    }
    case 'greenhouse': {
      c.fillStyle = '#3e4a40'; rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.12); c.fill();
      for (let r = 0; r < 3; r++) { c.fillStyle = '#5f9a46'; c.fillRect(px + S * 0.4, py + S * (0.6 + r * 1.05), w - S * 0.8, S * 0.45); c.fillStyle = '#7fc05a'; for (let q = 0; q < 8; q++) { c.beginPath(); c.arc(px + S * (0.55 + q * 0.4), py + S * (0.82 + r * 1.05), S * 0.14, 0, 7); c.fill(); } }
      c.fillStyle = 'rgba(190,230,240,.28)'; rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.12); c.fill();
      c.strokeStyle = 'rgba(230,240,240,.55)'; c.lineWidth = S * 0.05; for (let q = 1; q < 4; q++) { c.beginPath(); c.moveTo(px + q * S, py + S * 0.1); c.lineTo(px + q * S, py + h - S * 0.1); c.stroke(); }
      if (e.working && night > 0.3) glow(c, cx, cy, S * 2, 0.25 * night, '255,150,220');
      break;
    }
    case 'market-hall': {
      c.fillStyle = lg(c, px, py, px, py + h, '#c9a57a', '#7a5a3a'); rr(c, px + S * 0.1, py + S * 0.2, w - S * 0.2, h - S * 0.3, S * 0.1); c.fill();
      const cols = ['#c0392b', '#e8d9b0', '#2f7a5a', '#e8d9b0', '#c0392b', '#e8d9b0'];
      for (let i = 0; i < 6; i++) { c.fillStyle = cols[i]; c.beginPath(); c.moveTo(px + S * 0.1 + i * (w - S * 0.2) / 6, py + S * 0.2); c.lineTo(px + S * 0.1 + (i + 1) * (w - S * 0.2) / 6, py + S * 0.2); c.lineTo(px + S * 0.1 + (i + 0.5) * (w - S * 0.2) / 6, py + S * 0.85); c.closePath(); c.fill(); }
      const st = [['#e0b54a', 0.7], ['#b8743a', 1.5], ['#d9c27a', 2.3]];
      for (const [col, x] of st) { c.fillStyle = '#5a3d24'; c.fillRect(px + x * S - S * 0.3, py + S * 1.6, S * 0.6, S * 0.35); c.fillStyle = col; c.beginPath(); c.arc(px + x * S, py + S * 1.6, S * 0.22, Math.PI, 0); c.fill(); }
      c.fillStyle = '#3a2618'; c.fillRect(cx - S * 0.25, py + h - S * 0.6, S * 0.5, S * 0.5);
      break;
    }
    case 'tavern': {
      c.fillStyle = lg(c, px, py, px, py + h, '#9a7048', '#5a3d24'); rr(c, px + S * 0.12, py + S * 0.4, w - S * 0.24, h - S * 0.5, S * 0.06); c.fill();
      c.fillStyle = '#3e5a3a'; c.beginPath(); c.moveTo(px + S * 0.02, py + S * 0.6); c.lineTo(cx, py + S * 0.05); c.lineTo(px + w - S * 0.02, py + S * 0.6); c.closePath(); c.fill();
      const lit = e.icon || night > 0.2 || hash2(e.x, e.y, (time | 0)) > 0.3; c.fillStyle = lit ? '#ffcf7a' : '#2a2e36';
      c.fillRect(px + S * 0.3, py + S * 0.95, S * 0.45, S * 0.35); c.fillRect(px + w - S * 0.75, py + S * 0.95, S * 0.45, S * 0.35);
      if (!e.icon && night > 0.2) glow(c, cx, py + S * 1.1, S * 1.4, 0.45 * night, '255,190,110');
      c.fillStyle = '#c9973f'; c.beginPath(); c.arc(px + w - S * 0.2, py + S * 0.75, S * 0.16, 0, 7); c.fill(); // the sign
      break;
    }
    case 'broadcast-tower': {
      c.fillStyle = '#4a4f58'; rr(c, px + S * 0.2, py + S * 1.1, w - S * 0.4, h - S * 1.2, S * 0.1); c.fill();
      c.strokeStyle = '#b9bec8'; c.lineWidth = S * 0.07; c.beginPath(); c.moveTo(cx - S * 0.5, py + h - S * 0.2); c.lineTo(cx, py - S * 0.4); c.lineTo(cx + S * 0.5, py + h - S * 0.2); c.moveTo(cx - S * 0.3, py + S * 0.8); c.lineTo(cx + S * 0.3, py + S * 0.8); c.moveTo(cx - S * 0.15, py + S * 0.2); c.lineTo(cx + S * 0.15, py + S * 0.2); c.stroke();
      const on = e.icon || (e.powered && (time * 1.2) % 1 < 0.5);
      c.fillStyle = on ? '#ff5a4a' : '#5a2a2a'; c.beginPath(); c.arc(cx, py - S * 0.4, S * 0.13, 0, 7); c.fill();
      if (on && !e.icon) { glow(c, cx, py - S * 0.4, S * 0.8, 0.5, '255,90,70'); const k = (time * 0.6) % 1; c.strokeStyle = `rgba(255,220,170,${0.4 * (1 - k)})`; c.lineWidth = S * 0.04; c.beginPath(); c.arc(cx, py - S * 0.4, S * (0.3 + k * 1.6), -2.4, -0.7); c.stroke(); }
      break;
    }
  }
}
// people walking between their homes and the machines they work at; fewer at night
function drawPeopleWalkers(c, P, vis, ox, oy, S, time) {
  if (S < 10) return;
  const day = sunlight();
  for (const h of vis) {
    if (!isHome(h) || !h.jobs || !h.jobs.length || !((h.pop || 0) >= 1)) continue;
    const n = Math.min(h.k === 'house' ? Math.ceil(BUILD[h.type].cap / 40) + 2 : 3, Math.ceil(h.pop / Math.max(1, homeCap(h)) * 5)) * (day > 0.3 ? 1 : 0.4) | 0;
    const hx = h.x + h.w / 2, hy = h.y + h.h - 0.2;
    for (let i = 0; i < n; i++) {
      const j = h.jobs[i % h.jobs.length], d = Math.hypot(j[0] - hx, j[1] - hy), per = 2 * d / 1.2 + 6;
      const ph = ((time + hash2(h.id, i, 5) * per) % per) / per; // out, work, back, home
      let k = ph < 0.4 ? ph / 0.4 : ph < 0.5 ? 1 : ph < 0.9 ? 1 - (ph - 0.5) / 0.4 : 0;
      if (k <= 0.02 || k >= 0.98) continue; // inside
      const off = (hash2(h.id, i, 9) - 0.5) * 0.8, x = hx + (j[0] - hx) * k + off, y = hy + (j[1] - hy) * k + off * 0.6;
      const bob = Math.sin(time * 9 + i) * S * 0.02, px = ox + x * S, py = oy + y * S;
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(px, py + S * 0.1, S * 0.08, S * 0.035, 0, 0, 7); c.fill();
      c.fillStyle = ['#5a6e8a', '#8a5a3a', '#6a7a4a', '#9a4a4a', '#4a4a5a'][(hash2(h.id, i, 2) * 5) | 0]; rr(c, px - S * 0.06, py - S * 0.2 + bob, S * 0.12, S * 0.24, S * 0.05); c.fill();
      c.fillStyle = '#e0b894'; c.beginPath(); c.arc(px, py - S * 0.26 + bob, S * 0.055, 0, 7); c.fill();
    }
  }
}
// the reach of a home, tavern or market while placing or hovering it
function drawPeopleReach(c, e, gx, gy, S) {
  const b = BUILD[e.type]; if (!b || !['house', 'market', 'amenity'].includes(b.kind)) return;
  const R = b.reach; c.save(); c.setLineDash([S * 0.3, S * 0.2]); c.strokeStyle = b.kind === 'house' ? 'rgba(150,230,140,.6)' : b.kind === 'market' ? 'rgba(240,200,110,.6)' : 'rgba(240,150,200,.6)'; c.lineWidth = Math.max(1, S * 0.05);
  if (b.kind === 'house') c.strokeRect(gx - R * S, gy - R * S, (e.w + 2 * R) * S, (e.h + 2 * R) * S);
  else { c.beginPath(); c.arc(gx + e.w * S / 2, gy + e.h * S / 2, R * S, 0, 7); c.stroke(); }
  c.restore();
}
function drawPeopleItem(g, item) {
  if (item === 'grain') {
    g.strokeStyle = '#8a6a2a'; g.lineWidth = 3; for (const a of [-0.35, 0, 0.35]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, 26); g.lineTo(0, -10); g.stroke(); g.fillStyle = '#e0b54a'; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(-4, -6 - k * 5, 4, 2.5, -0.6, 0, 7); g.fill(); g.beginPath(); g.ellipse(4, -6 - k * 5, 4, 2.5, 0.6, 0, 7); g.fill(); } g.restore(); }
    return true;
  }
  if (item === 'bread') {
    g.fillStyle = '#7a4a20'; g.beginPath(); g.ellipse(0, 6, 26, 15, 0, 0, 7); g.fill();
    g.fillStyle = lg(g, 0, -12, 0, 18, '#e8b064', '#a86a2c'); g.beginPath(); g.ellipse(0, 2, 25, 15, 0, 0, 7); g.fill();
    g.strokeStyle = '#f4d49a'; g.lineWidth = 3; for (const x of [-12, 0, 12]) { g.beginPath(); g.moveTo(x - 4, -6); g.lineTo(x + 4, 8); g.stroke(); }
    return true;
  }
  if (item === 'meal-pack') {
    g.fillStyle = '#4a5560'; rr(g, -22, -16, 44, 36, 6); g.fill(); g.fillStyle = lg(g, 0, -18, 0, 18, '#c8d2dc', '#7d8a96'); rr(g, -22, -19, 44, 34, 6); g.fill();
    g.fillStyle = '#c0392b'; g.fillRect(-22, -6, 44, 9); g.fillStyle = '#e0b54a'; g.beginPath(); g.arc(0, -1, 6, 0, 7); g.fill();
    return true;
  }
  return false;
}
