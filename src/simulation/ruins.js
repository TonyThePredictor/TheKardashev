// ============================================================
// The Thren: ruins and the Call.
// Long before your people, the Thren built on every world you can see, and
// left. Their ruins stand on each world: caches of relics, weather wards
// (old climate machines), sealed vaults and, on Ember, a listening spire.
//  - Dig ruins by hand (hold mine on them) for Thren relics. Labs study relics
//    like packs: Thren research is bought with relics, not packs.
//  - Rivals revere the ruins and dig them too: a dig inside their land angers
//    them, a relic returned pleases them, every relic they dig speeds their
//    growth, and an assimilated people hands over the relics it holds.
//  - Still engines: clean 450 kW from the ground, a relic each.
//  - Weather wards pull climate damage out of the sky and hold it. A blackout
//    lets it all go at once: a storm, smoke the rival blames you for, raids.
//  - Homes near uncovered ruins are happier (wonder).
//  - In the Solar System Age a signal arrives from Vigil, a star 64 light-years
//    out: the Call. Listening dishes decode it (a self-improving AI learns from
//    it as well). Answer it with 12 relics and the Thren judge how you treated
//    your worlds: climate, the peoples you met, the minds you built. Stay silent
//    and the strongest rival answers instead, and is lifted an age.
// Loaded after megaprojects.js. Hooks: world.js (placement), sim.js (digging,
// power, machines, labs), people.js (morale), rival.js (relics, diplomacy),
// render.js, ui.js, space.js, api.js. No Math.random here: placement and rival
// digs come from the world seed, so benchmark replays stay exact.
// ============================================================
'use strict';

const THREN = {
  dig: 2.5,                // seconds one dig takes by hand (half after Thren glyphs)
  digs: { cache: 6, ward: 2, spire: 2, vault: 4 },
  relics: { cache: 1, ward: 1, spire: 1, vault: 3 }, // relics a dig turns up
  shrine: 6,               // relations lost for each dig inside a rival's land
  seeR: 26,                // ruins come into view this close
  rivalDigEvery: 150,      // seconds between a rival's digs
  rivalDigInd: 40,         // industry each relic gives a rival, times 1 + their age (about 7 minutes of their growth at first)
  returnRel: 12,           // relations a returned relic buys
  wonderR: 14, wonder: 6,  // homes this close to an uncovered ruin are happier
  ward: { drain: 0.04, ground: 0.01, hold: 60, outage: 4, steel: 100, circuit: 50 },
  still: 450e3,
  vigil: { ly: 64, a: -0.62 }, // where the Call comes from
  lightSec: 4,             // game seconds a light-year at light speed (seed ships fly at a tenth: 40)
  decode: 3000,            // dish-seconds to read the whole Call
  rsiLearn: 0.002,         // AI capability a dish-second adds to a self-improving AI
  answerRelics: 12,
  silentWait: 900,         // seconds after the Call is read before someone else answers
};
const RUIN_KIND = {
  cache: { name: 'Thren cache', col: '232,182,92', text: 'A buried store. Each dig turns up a relic.' },
  ward:  { name: 'Weather ward', col: '110,214,200', text: 'An old Thren climate machine, cold. Uncover it, research Weather wards, and relight it.' },
  spire: { name: 'Listening spire', col: '190,150,255', text: 'A Thren spire that once pointed at a star. Uncover it: one day it will matter.' },
  vault: { name: 'Sealed vault', col: '240,120,90', text: 'A vault sealed with Thren keys. Research Thren keys to open it: three relics a dig and a star chart.' },
};

// ---------- data: items, buildings, recipes, research ----------
Object.assign(ITEMS, {
  'thren-relic':    { name: 'Thren relic',    stack: 50 },
  'still-engine':   { name: 'Still engine',   stack: 10, place: 'still-engine' },
  'thren-ward':     { name: 'Weather ward',   stack: 1,  place: 'thren-ward' },
  'listening-dish': { name: 'Listening dish', stack: 10, place: 'listening-dish' },
});
Object.assign(BUILD, {
  'still-engine':   { kind: 'still', w: 2, h: 2, out: THREN.still },
  'thren-ward':     { kind: 'ward',  w: 3, h: 3, elec: true, power: 3e6, surface: true, hp: 3000 },
  'listening-dish': { kind: 'dish',  w: 3, h: 3, elec: true, power: 8e6, surface: true },
});
for (const r of [
  { id: 'still-engine',   out: { 'still-engine': 1 },   in: { 'thren-relic': 1, 'iron-plate': 20, 'copper-cable': 20, 'stone-brick': 10 }, t: 5, tech: 'still-engines' },
  { id: 'listening-dish', out: { 'listening-dish': 1 }, in: { 'steel-plate': 40, 'processor': 20, 'copper-cable': 60 }, t: 10, tech: 'deep-listening' },
]) { RECIPES.push(r); RECIPE[r.id] = r; }
{
  const at = (id, ...ts) => { TECHS.splice(TECHS.findIndex(t => t.id === id), 0, ...ts); for (const t of ts) { t.thren = true; TECH[t.id] = t; } };
  const R = { 'thren-relic': 1 };
  at('industrial-revolution',
    { id: 'thren-glyphs', name: 'Thren glyphs', cost: R, units: 2, t: 15, needs: [], req: () => ruinState().found > 0 || relicsHeld() > 0, reqText: 'a Thren relic, dug from a ruin',
      text: 'Read the marks the Thren left. Every ruin on your worlds shows in the ruins window (J), and digging goes twice as fast. Labs study relics the way they study packs.' },
    { id: 'still-engines', name: 'Still engines', cost: R, units: 5, t: 20, needs: ['thren-glyphs'],
      text: 'A Thren power design, half understood: a still engine makes 450 kW from the warmth of the ground. No fuel, no smoke. Each one takes a relic to build.' });
  at('computing',
    { id: 'weather-wards', name: 'Weather wards', cost: R, units: 8, t: 20, needs: ['thren-glyphs'],
      text: `Relight a weather ward you have uncovered (${THREN.ward.steel} steel, ${THREN.ward.circuit} circuits). A lit ward pulls climate damage out of the sky four times as fast as a scrubber (3 MW) and holds it, up to ${THREN.ward.hold}. If it loses power for ${THREN.ward.outage} seconds, everything it holds comes back at once.` });
  at('rocketry',
    { id: 'thren-keys', name: 'Thren keys', cost: { ...R, 'blue-science': 1 }, units: 10, t: 30, needs: ['weather-wards', 'still-engines'],
      text: 'Open the sealed vaults on other worlds: three relics a dig, and a star chart that lets seed ships reach further.' });
  at('dyson-swarm',
    { id: 'deep-listening', name: 'Deep listening', cost: { ...R, 'purple-science': 1, 'orbit-pack': 1 }, units: 20, t: 30, needs: ['thren-keys'],
      req: () => !!ruinState().call.heardAt, reqText: 'the Call heard (it comes in the Solar System Age)',
      text: 'Listening dishes (8 MW) read the Call from Vigil, pointed by the spire on Ember, which must be uncovered. A self-improving AI learns from what they hear.' });
}
Object.assign(DESC, {
  'thren-relic': 'A palm-sized block of glassy stone, covered in marks and warm to the touch, dug from a Thren ruin. Labs study relics for Thren research. A still engine takes one, and a rival values one above any gift.',
  'still-engine': 'A Thren design: 450 kW from the warmth of the ground, no fuel and no smoke. Place it next to a power pole.',
  'thren-ward': 'A relit Thren weather ward: pulls climate damage out of the sky (3 MW) and holds it. If it loses power for four seconds, it all comes back at once.',
  'listening-dish': 'Listens to the Call from Vigil (8 MW). The spire on Ember must be uncovered to point it.',
});
const RUIN_STATUS = { warding: ['Drawing climate damage out of the sky', 'ok'], wardfull: ['Full: letting it go into the deep slowly', ''], wardidle: ['Clean sky: nothing to draw', ''], hushed: ['Dark: the Thren switched it off', 'bad'],
  listening: ['Listening to the Call', 'ok'], callread: ['The Call is read', ''], nocall: ['Listening to an empty sky', ''], nospire: ['Uncover the spire on Ember to point it', 'bad'] };
EXT.ruins = () => ({ sites: [], placed: {}, found: 0, returned: 0, v: 0, charts: 0, call: { heardAt: null, decoded: 0, frags: 0, choice: null, readAt: null, answeredAt: null, verdictAt: null, verdict: null, record: null, rival: null } });
const BASE_REACH = GALAXY.reach;

// ---------- state ----------
function ruinState() { if (!G.ruins) G.ruins = EXT.ruins(); return G.ruins; }
const ruinKindsFor = wid => wid === 'home' ? ['cache', 'ward', 'cache', 'spire'] : wid === 'maw' ? ['vault', 'cache'] : ['cache', 'ward', 'vault'];
function ruinsOn(wid) { return ruinState().sites.filter(s => s.w === wid); }
const siteDone = s => s.dug >= THREN.digs[s.kind];
const siteCenter = s => [s.x + 1.5, s.y + 1.5];
const relicsHeld = () => G.inv['thren-relic'] || 0;
const callOf = () => ruinState().call;
const hushed = () => callOf().verdict === 'hush';
function ruinName(s) { return RUIN_KIND[s.kind].name; }
const ruinLc = s => s.kind === 'cache' ? 'Thren cache' : ruinName(s).toLowerCase();
const rEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function ruinNote(html, ms = 8000) { G.events.push({ type: 'people', html, ms }); }

// ---------- placement: from the world's seed, once per world ----------
function ruinSpotOK(P, x, y, sites) {
  for (let j = -1; j <= 3; j++) for (let i = -1; i <= 3; i++) {
    const tx = x + i, ty = y + j; if (!P.inb(tx, ty)) return false;
    const k = P.idx(tx, ty), t = P.tile[k];
    if (t >= T_WATER || SOLID[t] || P.grid[k] || (P.sheet && P.sheet[k])) return false;
    if (i >= 0 && j >= 0 && i < 3 && j < 3 && P.ore[k]) return false;
  }
  return !sites.some(s => Math.abs(s.x - x) < 8 && Math.abs(s.y - y) < 8);
}
function placeRuins(w) {
  const st = ruinState(); st.placed[w.id] = true;
  const pl = PLANET[w.id]; if (w.plat || !pl || pl.ring || pl.gas) return;
  const P = w.layers[0], sx = w.land ? w.land.x + 1 : P.W >> 1, sy = w.land ? w.land.y + 1 : P.H >> 1, r = rivalOf(w.id);
  const kinds = ruinKindsFor(w.id), here = [];
  kinds.forEach((kind, i) => {
    const toward = w.id === 'home' && i === 2 && r; // one cache sits between you and your neighbours
    const band = w.id === 'home' ? [[20, 32], [34, 52], [50, 70], [40, 62]][i] : { cache: [22, 40], ward: [30, 55], vault: [45, 85] }[kind];
    for (let t = 0; t < 400; t++) {
      let a = hash2(t, i, w.seed + 911) * 6.283, d = band[0] + hash2(t, i + 7, w.seed + 917) * (band[1] - band[0]);
      if (toward) { const rd = Math.hypot(r.hx + 2.5 - sx, r.hy + 2.5 - sy); a = Math.atan2(r.hy + 2.5 - sy, r.hx + 2.5 - sx) + (hash2(t, 3, w.seed) - 0.5) * (0.4 + t / 200); d = rd * (0.55 + hash2(t, 5, w.seed) * 0.15); }
      const x = Math.round(sx + Math.cos(a) * d - 1.5), y = Math.round(sy + Math.sin(a) * d - 1.5);
      if (!ruinSpotOK(P, x, y, here)) continue;
      clearArea(P, x, y, 3, 3);
      here.push({ id: st.sites.length + here.length + 1, w: w.id, kind, x, y, dug: 0, you: 0, by: null, seen: false, lit: false });
      break;
    }
  });
  st.sites.push(...here); st.v++;
}

// which ruin covers a tile (fast lookup, rebuilt when sites change)
let RUIN_GRID = { key: '', st: null, map: new Map() };
function ruinGrid() {
  const st = ruinState(), key = st.v + ':' + st.sites.length;
  if (RUIN_GRID.st !== st || RUIN_GRID.key !== key) {
    const map = new Map();
    for (const s of st.sites) { if (s.lit) continue; let m = map.get(s.w); if (!m) map.set(s.w, m = new Map()); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) m.set((s.y + j) * 1000 + s.x + i, s); }
    RUIN_GRID = { key, st, map };
  }
  return RUIN_GRID.map;
}
function ruinAt(P, x, y) { if (!P || P.z !== 0 || P.plat) return null; const m = ruinGrid().get(P.id); return (m && m.get(y * 1000 + x)) || null; }
function ruinTile(P, k) { return ruinAt(P, k % P.W, Math.floor(k / P.W)); }
// placement hook (world.js): nothing is built on a ruin
function ruinBlocks(P, x, y, w, h) { if (P.z !== 0) return false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (ruinAt(P, x + i, y + j)) return true; return false; }

// ---------- digging ----------
function ruinDigTime() { return THREN.dig * (G.tech.done['thren-glyphs'] ? 0.5 : 1); }
// why a ruin cannot be dug now ('' when it can)
function ruinDigBlock(s) {
  if (siteDone(s)) return s.lit ? 'that ward is lit' : `the ${ruinLc(s)} is dug out`;
  if (s.kind === 'vault' && !G.tech.done['thren-keys']) return 'the vault is sealed: research Thren keys to open it';
  return '';
}
function ruinDigYield(s) { return { 'thren-relic': THREN.relics[s.kind] }; }
function ruinDig(s, who) {
  const st = ruinState(); if (ruinDigBlock(s)) return null;
  const n = THREN.relics[s.kind]; s.dug++; s.v = G.time;
  if (who === 'you') {
    s.you++; s.by = s.by && s.by !== 'you' ? s.by : 'you'; st.found += n; s.seen = true;
    if (st.found === n) ruinNote(`<b>A Thren relic</b> Glassy stone, covered in marks, warm to the touch. Someone built here long before your people. Labs can study relics (research Thren glyphs), and there are more ruins like this. Press J.`, 11000);
    const r = rivalOf(s.w);
    if (r && r.contact && rivalAlive(r) && r.state !== 'assimilated' && Math.hypot(s.x + 1.5 - r.hx - 2.5, s.y + 1.5 - r.hy - 2.5) < r.claim + 4) {
      r.rel = Math.max(-100, r.rel - THREN.shrine); rivalNews(r, 'You dug up a Thren shrine in their land', -THREN.shrine);
      if (!s.angry) { s.angry = true; ruinNote(`<b>${rEsc(rivalCap(r))} are angry</b> That ruin lies in their land, and they hold it sacred. Each dig there costs ${THREN.shrine} relations. Returning a relic (press V) wins them back.`, 9000); }
    }
  } else { s.by = who; }
  if (siteDone(s)) ruinFinished(s, who);
  return { 'thren-relic': n };
}
function ruinFinished(s, who) {
  if (who !== 'you') return;
  const st = ruinState();
  if (s.kind === 'ward') ruinNote(`<b>A weather ward</b> A ring of standing stones round a cold well. ${G.tech.done['weather-wards'] ? 'Open the ruins window (J) to relight it.' : 'Research Weather wards to relight it: it pulls climate damage out of the sky.'}`, 9000);
  else if (s.kind === 'spire') ruinNote(`<b>The spire</b> A needle of dark glass, taller than anything you have built. It points at an empty patch of sky. It is silent.`, 9000);
  else if (s.kind === 'vault') { st.charts = Math.min(3, st.charts + 1); ruinNote(`<b>The vault is open</b> Its walls are a map of the sky. Seed ships can reach ${2 * st.charts} light-years further.`, 9000); }
  else ruinNote(`<b>The cache is empty</b> The ground around it is quiet now. People like living near it.`, 5000);
}

// a rival digs the ruins in its land
function rivalDigs(r, w) {
  if (!rivalAlive(r) || r.state === 'assimilated' || r.hold || G.time < (r.digAt || 0)) return;
  const reach = r.claim + 12;
  const s = ruinsOn(w.id).filter(q => !siteDone(q) && !q.lit && (q.kind !== 'vault' || r.age >= 2) && Math.hypot(q.x + 1.5 - r.hx - 2.5, q.y + 1.5 - r.hy - 2.5) < reach)
    .sort((a, b) => Math.hypot(a.x - r.hx, a.y - r.hy) - Math.hypot(b.x - r.hx, b.y - r.hy))[0];
  r.digAt = G.time + THREN.rivalDigEvery;
  if (!s) return;
  const first = !s.rivalDug; s.rivalDug = (s.rivalDug || 0) + 1;
  const got = ruinDig(s, r.w); if (!got) return;
  r.relics = (r.relics || 0) + got['thren-relic']; r.ind += THREN.rivalDigInd * (1 + r.age) * got['thren-relic'];
  if (first && (r.contact || s.seen) && !ui_isDemo()) ruinNote(`<b>${rEsc(rivalCap(r))} are digging</b> at the ${rEsc(ruinLc(s))} at ${s.x + 1}, ${s.y + 1} on ${rEsc(PLANET[w.id].name)}. Every relic they find speeds their growth.`, 8000);
}
// diplomacy: give a relic back (rival.js calls this for the 'relic' action)
function returnRelic(r) {
  if (r.state === 'war') return 'Not during a war: offer peace first.';
  if (!invTake(G.inv, 'thren-relic', 1)) return 'You have no Thren relic in your pockets. Dig one from a ruin.';
  const st = ruinState(), d = THREN.returnRel / (1 + (r.returned || 0) * 0.3);
  r.returned = (r.returned || 0) + 1; st.returned++;
  r.rel = Math.min(100, r.rel + d); r.relics = (r.relics || 0) + 1; r.ind += THREN.rivalDigInd * (1 + r.age);
  rivalNews(r, 'You returned a Thren relic', d);
  return '';
}
function relicBtn(r, btn) { return (G.inv['thren-relic'] || 0) > 0 && r.state !== 'war' ? btn('relic', 'Return a Thren relic') : ''; }
function rivalRelicLine(r) { return r.relics ? ` They hold ${r.relics} Thren relic${r.relics === 1 ? '' : 's'}.` : ''; }
// an assimilated people hands over what it dug (rival.js)
function ruinsAssimilated(r) {
  if (!r.relics) return;
  invAdd(G.inv, 'thren-relic', r.relics); ruinNote(`<b>${r.relics} Thren relic${r.relics === 1 ? '' : 's'}</b> from ${rEsc(r.name)}'s shrines are yours now.`, 7000); r.relics = 0;
}

// ---------- relighting a ward ----------
function relightWard(s) {
  if (!s || s.kind !== 'ward') return 'That is not a weather ward.';
  if (s.lit) return 'It is lit already.';
  if (!siteDone(s)) return 'Uncover it first: dig it out.';
  if (!G.tech.done['weather-wards']) return 'Research Weather wards first.';
  if (hushed()) return 'The Thren have silenced their works. It will not wake.';
  if (G.player.w !== s.w || G.player.z !== 0) return `Go to it first: it is on ${PLANET[s.w].name}.`;
  if (Math.hypot(G.player.x - s.x - 1.5, G.player.y - s.y - 1.5) > REACH + 6) return 'Walk closer to it.';
  const need = { 'steel-plate': THREN.ward.steel, circuit: THREN.ward.circuit };
  const miss = Object.keys(need).filter(k => (G.inv[k] || 0) < need[k]); if (miss.length) return `You need ${need['steel-plate']} steel plates and ${need.circuit} electronic circuits in your pockets.`;
  const P = worldOf(s.w).layers[0];
  s.lit = true; ruinState().v++;
  if (!P.canPlace('thren-ward', s.x, s.y, 0, true)) { s.lit = false; ruinState().v++; return 'Something stands in the way: clear the ring first.'; }
  for (const k in need) invTake(G.inv, k, need[k]);
  clearArea(P, s.x, s.y, 3, 3); const e = P.place('thren-ward', s.x, s.y, 0); e.charge = 0;
  ruinNote(`<b>The ward wakes</b> Put a power pole beside it: 3 MW, and it draws the damage out of the sky. Keep its power steady.`, 8000);
  return '';
}
function ruinAct(act, arg) {
  if (act === 'relight') return relightWard(ruinState().sites.find(s => s.id === +arg));
  if (act === 'answer') return answerCall();
  if (act === 'silence') return keepSilent();
  return 'Unknown action.';
}

// ---------- the machines ----------
function stillOut(e) { return hushed() ? 0 : BUILD[e.type].out; }
function tickRuinMachines(P, w, sat, want) {
  for (const e of P.ents.values()) {
    const b = BUILD[e.type];
    if (e.k === 'still') { e.status = hushed() ? 'hushed' : e.net < 0 ? 'nopole' : 'working'; e.working = e.status === 'working'; }
    else if (e.k === 'ward') {
      if (hushed()) { e.status = 'hushed'; e.working = false; continue; }
      want(e, b.power); const f = sat(e), held = e.charge || 0, W = THREN.ward;
      if (f >= 0.9) {
        e.t = 0; const c = climateOf(w);
        const d = c > 0 && held < W.hold ? Math.min(c, W.drain * TICK, W.hold - held) : 0;
        if (d > 0) climateAdd(w, -d);
        e.charge = Math.max(0, held + d - W.ground * TICK);
        e.working = d > 0; e.status = held >= W.hold - 0.05 ? 'wardfull' : d > 0 ? 'warding' : 'wardidle';
      } else {
        e.working = false; e.status = f > 0 ? 'lowpower' : 'nopower';
        if (held > 0.5) { e.t = (e.t || 0) + TICK; if (e.t >= W.outage) wardBreak(P, w, e); }
      }
    } else if (e.k === 'dish') {
      const c = callOf();
      if (hushed()) { e.status = 'hushed'; e.working = false; continue; }
      if (!c.heardAt || c.decoded >= THREN.decode) { want(e, b.power * 0.05); e.working = false; e.status = c.heardAt ? 'callread' : 'nocall'; continue; }
      if (!spireUp()) { want(e, b.power * 0.05); e.working = false; e.status = 'nospire'; continue; }
      want(e, b.power); const f = sat(e);
      if (f < 0.5) { e.working = false; e.status = f > 0 ? 'lowpower' : 'nopower'; continue; }
      e.working = true; e.status = 'listening';
      c.decoded = Math.min(THREN.decode, c.decoded + TICK * f * (1 + 0.05 * aiCap()));
      if (aiPath() === 'rsi' && G.ai) { G.ai.cap += THREN.rsiLearn * TICK * f; if (!c.aiNote) { c.aiNote = true; ruinNote('<b>The AI is listening too</b> Your self-improving AI reads the Call as fast as the dishes hear it, and grows on it. Watch its lead over oversight.', 9000); } }
    }
  }
}
function wardBreak(P, w, e) {
  const n = e.charge || 0; e.charge = 0; e.t = 0;
  climateAdd(w, n);
  if (climateOf(w) >= 25 && !stormActive(w) && w.wx) startStorm(w, pickStorm(climateOf(w), w));
  G.events.push({ type: 'warhit', w: w.id, x: e.x + 1.5, y: e.y + 1.5, rival: true });
  ruinNote(`<b>The ward broke its hold</b>${w.id !== G.player.w ? ' on ' + rEsc(PLANET[w.id].name) : ''}: it lost power and let ${Math.round(n)} points of climate damage back into the sky at once. Battery banks keep a ward steady through a blackout.`, 10000);
}
const spireUp = () => ruinsOn('home').some(s => s.kind === 'spire' && s.you > 0 && siteDone(s));

// ---------- the Call ----------
const FRAGMENTS = [
  'The Call is made of the same marks as the ruins. The Thren built on Ember long before your people, and on every world you can see from it.',
  'They left for Vigil when their own worlds grew too hot to keep. They ask what became of the worlds they left behind: the air, the peoples who came after them, and the minds they built.',
  'They have listened for a long time. Every world that wakes up, they hear.',
  `The last mark is a question: are you there? Answering takes ${THREN.answerRelics} relics, written into the dishes' reply. Or stay silent, and someone else may answer.`,
];
function callFrac() { return Math.min(1, callOf().decoded / THREN.decode); }
function ruinRecord() {
  const parts = [];
  const ws = G.worlds.filter(w => !w.plat);
  const avg = ws.length ? ws.reduce((s, w) => s + climateOf(w), 0) / ws.length : 0;
  parts.push(['The air on your worlds', -Math.round(avg * 0.6)]);
  let gone = 0, war = 0, peace = 0, ally = 0;
  for (const id in G.rivals || {}) { const r = G.rivals[id]; if (r.state === 'gone') gone++; else if (r.state === 'assimilated') { if (r.how === 'peace') peace++; else war++; } else if (r.treaty === 'alliance') ally++; else if (r.treaty === 'pact') ally += 0.4; }
  if (gone) parts.push(['Peoples you wiped out', -20 * gone]);
  if (war) parts.push(['Peoples taken by war', -8 * war]);
  if (peace) parts.push(['Peoples joined in peace', 12 * peace]);
  if (ally) parts.push(['Allies and pacts', Math.round(8 * ally)]);
  const st = ruinState();
  if (st.returned) parts.push(['Relics given back', Math.min(15, 3 * st.returned)]);
  const wards = G.worlds.reduce((n, w) => n + (w.layers[0] ? [...w.layers[0].ents.values()].filter(e => e.k === 'ward').length : 0), 0);
  if (wards) parts.push(['Their wards, tended', Math.min(12, 4 * wards)]);
  const p = aiPath(); if (p === 'rsi') parts.push([aiGap() > 0 ? 'A mind you could not hold' : 'A mind without a ceiling', aiGap() > 0 ? -20 : -5]); else if (p === 'bounded') parts.push(['A mind kept bounded', 5]);
  const score = parts.reduce((s, q) => s + q[1], 0);
  return { score, parts, verdict: score >= 5 ? 'welcome' : score <= -30 ? 'hush' : 'watched' };
}
function answerCall() {
  const c = callOf();
  if (!c.heardAt) return 'Nothing to answer yet.';
  if (c.decoded < THREN.decode) return `The Call is not read yet (${Math.floor(callFrac() * 100)}%). Listening dishes read it.`;
  if (c.choice) return c.choice === 'answer' ? 'You have answered.' : 'You chose silence.';
  if (relicsHeld() < THREN.answerRelics) return `The reply is written in their own marks: it takes ${THREN.answerRelics} Thren relics in your pockets (you have ${relicsHeld()}).`;
  invTake(G.inv, 'thren-relic', THREN.answerRelics);
  c.choice = 'answer'; c.answeredAt = G.time; c.record = ruinRecord(); c.verdictAt = G.time + THREN.vigil.ly * THREN.lightSec * 2;
  ruinNote(`<b>The reply is on its way</b> to Vigil at the speed of light: ${THREN.vigil.ly} years there, and as long again for any answer.`, 9000);
  return '';
}
function keepSilent() {
  const c = callOf();
  if (!c.heardAt || c.decoded < THREN.decode) return 'There is nothing to keep silent about yet.';
  if (c.choice) return 'You have chosen already.';
  c.choice = 'silence'; c.silentAt = G.time;
  ruinNote('<b>You keep silent</b> The dishes go on listening. Somebody else on these worlds may not.', 7000);
  return '';
}
function applyVerdict(c) {
  const v = c.record.verdict; c.verdict = v;
  const cheapest = n => { const got = []; for (let i = 0; i < n; i++) { const t = TECHS.filter(t => techAvailable(t) && !t.excl && !t.repeat).sort((a, b) => a.units - b.units)[0]; if (!t) break; techDone(t.id); got.push(t.name); } return got; }; // as in assimilation: an age counts as reached, and never a choice between two paths
  const rivals = d => { for (const id in G.rivals || {}) { const r = G.rivals[id]; if (r.contact && rivalAlive(r) && r.state !== 'assimilated') { r.rel = Math.max(-100, Math.min(100, r.rel + d)); rivalNews(r, d > 0 ? 'The Thren answered you' : 'The Thren judged you', d); } } };
  if (v === 'welcome') {
    for (const w of G.worlds) if (!w.plat) climateAdd(w, -40);
    const got = cheapest(3); rivals(10); invAdd(G.inv, 'thren-relic', 20);
    ruinNote(`<b>Vigil answers: welcome</b> The Thren read what you made of their worlds and they are glad. Their weather craft clears 40 points of climate damage from every world; their charts let seed ships reach 8 light-years further; 20 relics, and ${rEsc(got.join(', ') || 'nothing new')}.`, 16000);
  } else if (v === 'watched') {
    const got = cheapest(1); rivals(5);
    ruinNote(`<b>Vigil answers: we are watching</b> Not a welcome and not a warning. A gift of knowledge: ${rEsc(got.join(', ') || 'nothing new')}. They will keep listening.`, 14000);
  } else {
    for (const w of G.worlds) if (!w.plat) climateAdd(w, 15);
    rivals(-10);
    ruinNote('<b>Vigil answers: hush</b> The Thren read what you made of their worlds, and they switch off what they left you. Every still engine, ward and dish goes dark, and the skies thicken on every world.', 16000);
  }
}
function rivalAnswers() {
  const c = callOf(); c.choice = c.choice || 'silence';
  const r = Object.values(G.rivals || {}).filter(q => rivalAlive(q) && q.state !== 'assimilated' && q.contact).sort((a, b) => b.ind - a.ind)[0];
  c.rival = r ? r.w : 'none';
  if (!r) return;
  if (r.age < RIVAL.ageAt.length - 1) { r.age++; r.ind = Math.max(r.ind, RIVAL.ageAt[r.age] + 1); G.events.push({ type: 'rivalage', id: r.w }); }
  else r.ind *= 1.5;
  climateAdd(worldOf(r.w), -20);
  ruinNote(`<b>${rEsc(rivalCap(r))} answered the Call</b> You kept silent, so they spoke to Vigil themselves, and Vigil answered them: their people leap ahead${r.age < AGES.length ? ' to the ' + rEsc(AGES[Math.min(r.age, AGES.length - 1)].name) : ''}, and the skies over ${rEsc(PLANET[r.w].name)} clear.`, 14000);
}
function tickCall() {
  const c = callOf();
  if (!c.heardAt && G.age >= AGES.findIndex(a => a.id === 'solar')) {
    c.heardAt = G.time;
    ruinNote(`<b>A signal from beyond the stars you know</b> Something ${THREN.vigil.ly} light-years out, a star you will call Vigil, is calling, in the same marks as the ruins. ${spireUp() ? 'The spire on Ember hums.' : 'Uncover the spire in the ruins on Ember to point dishes at it.'} Research Deep listening. Press J.`, 16000);
  }
  if (!c.heardAt) return;
  const f = Math.floor(callFrac() * 4);
  while (c.frags < f) { c.frags++; ruinNote(`<b>The Call, ${c.frags} of 4</b> ${rEsc(FRAGMENTS[c.frags - 1])}`, 14000); if (c.frags === 4) c.readAt = G.time; }
  if (c.choice === 'answer' && !c.verdict && G.time >= c.verdictAt) applyVerdict(c);
  if (c.readAt && !c.rival && c.choice !== 'answer' && G.time - c.readAt >= THREN.silentWait) rivalAnswers();
}

// ---------- once a tick, after rivals and links ----------
function tickRuins() {
  const st = ruinState();
  for (const w of G.worlds) if (!st.placed[w.id] && (w.id === 'home' || w.land) && (w.id !== 'home' || (G.rivals && G.rivals.home) || G.time > 2)) { if (ui_isDemo()) st.placed[w.id] = true; else placeRuins(w); } // the scripted demos build where they like
  if (((G.time * 60) | 0) % 60 !== 0) return;
  GALAXY.reach = BASE_REACH + 2 * st.charts + (callOf().verdict === 'welcome' ? 8 : 0);
  // ruins come into view as you walk near them; glyphs mark every ruin on your worlds
  const p = G.player, glyphs = !!G.tech.done['thren-glyphs'];
  for (const s of st.sites) if (!s.seen && (glyphs || (s.w === p.w && p.z === 0 && Math.hypot(p.x - s.x - 1.5, p.y - s.y - 1.5) < THREN.seeR))) {
    s.seen = true;
  }
  for (const s of st.sites) if (s.seen && !st.firstSeen && !ui_isDemo() && s.w === p.w && p.z === 0 && Math.hypot(p.x - s.x - 1.5, p.y - s.y - 1.5) < 12) { st.firstSeen = true; ruinNote('<b>Ruins</b> Stones cut by no hand you know, older than any forest here. Hold right mouse on them to dig.', 9000); }
  for (const id in G.rivals || {}) { const w = worldOf(id); if (w) rivalDigs(G.rivals[id], w); }
  tickCall();
}

// ---------- people: wonder, and what the Call does to them (people.js) ----------
// uncovered ruins and lit wards on a world, worked out once a tick
const WONDER = { t: -1, by: new Map() };
function wonderSpots(w) {
  if (WONDER.t !== G.time) { WONDER.t = G.time; WONDER.by.clear(); }
  let l = WONDER.by.get(w.id); if (l) return l;
  l = ruinsOn(w.id).filter(s => s.you > 0 && siteDone(s)).map(siteCenter);
  for (const o of w.layers[0].ents.values()) if (o.k === 'ward') l.push([o.x + 1.5, o.y + 1.5]);
  WONDER.by.set(w.id, l); return l;
}
function ruinMood(w, e, why) {
  if (e.z !== 0) return;
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  if (wonderSpots(w).some(([x, y]) => Math.hypot(cx - x, cy - y) <= THREN.wonderR)) why.push(['Thren ruins nearby', THREN.wonder]);
  const c = callOf();
  if (c.verdict === 'welcome') why.push(['The Thren answered', 8]);
  else if (c.verdict === 'hush') why.push(['Judged by the stars', -8]);
  else if (c.heardAt && !c.choice) why.push(['The Call', 2]);
}

// ---------- text ----------
function ruinTileInfo(P, x, y) {
  const s = ruinAt(P, x, y); if (!s) return '';
  const K = RUIN_KIND[s.kind], d = THREN.digs[s.kind], block = ruinDigBlock(s), r = s.by && s.by !== 'you' ? rivalOf(s.by) : null;
  return `<b>${rEsc(K.name)}</b><div>${rEsc(K.text)}</div><div style="color:var(--mute)">Dug ${s.dug} of ${d}${r ? ` · ${rEsc(rivalCap(r))} have dug here` : ''} · ${block ? rEsc(block[0].toUpperCase() + block.slice(1)) : `hold right mouse to dig (${THREN.relics[s.kind]} relic${THREN.relics[s.kind] > 1 ? 's' : ''} a dig)`}</div>`;
}
function ruinEntInfo(e) {
  if (e.k === 'ward') {
    const held = e.charge || 0;
    return `<p style="font-size:14px;margin:4px 0 0;color:#d4c6aa">${hushed() ? 'Dark: the Thren switched it off.' : `Holding <b>${held.toFixed(1)}</b> of ${THREN.ward.hold} points of climate damage. ${e.status === 'warding' ? 'Drawing it out of the sky.' : e.status === 'wardfull' ? 'Full: it lets it go into the deep slowly, and draws more as room frees up.' : e.status === 'wardidle' ? 'The sky is clean: nothing to draw.' : 'No power!'} If it loses power for ${THREN.ward.outage} seconds, all of it comes back at once.`}</p>`;
  }
  if (e.k === 'still') return `<p style="font-size:14px;margin:4px 0 0;color:#d4c6aa">${hushed() ? 'Dark: the Thren switched it off.' : e.net >= 0 ? `Humming: ${Math.round(THREN.still / 1000)} kW of clean power, no fuel, no smoke.` : 'Not connected: put a power pole next to it.'}</p>`;
  if (e.k === 'dish') { const c = callOf(); return `<p style="font-size:14px;margin:4px 0 0;color:#d4c6aa">${!c.heardAt ? 'Listening to an empty sky. Something will come in the Solar System Age.' : !spireUp() ? 'It does not know where to point: uncover the spire in the ruins on Ember.' : `The Call: ${Math.floor(callFrac() * 100)}% read. Press J.`}</p>`; }
  return '';
}
function ruinsBrief() {
  const st = ruinState(), c = st.call;
  return { relics: relicsHeld(), found: st.found, sitesKnown: st.sites.filter(s => s.seen).length, call: c.heardAt ? (c.verdict || c.choice || (c.decoded >= THREN.decode ? 'read' : Math.floor(callFrac() * 100) + '% read')) : null };
}
// for agents (api.js): every ruin you know of, the Thren research and the Call
function ruinsReport() {
  const st = ruinState(), c = st.call;
  const sites = st.sites.filter(s => s.seen).map(s => ({ planet: s.w, kind: s.kind, name: ruinName(s), x: s.x, y: s.y, size: '3x3', dug: s.dug, of: THREN.digs[s.kind], relicsPerDig: THREN.relics[s.kind], lit: s.lit, lastDugBy: s.by ? (s.by === 'you' ? 'you' : rivalOf(s.by) ? rivalOf(s.by).name : s.by) : null, canDig: !ruinDigBlock(s), why: ruinDigBlock(s) || undefined,
    inRivalLand: (() => { const r = rivalOf(s.w); return !!(r && rivalAlive(r) && r.state !== 'assimilated' && Math.hypot(s.x + 1.5 - r.hx - 2.5, s.y + 1.5 - r.hy - 2.5) < r.claim + 4); })() }));
  const rv = {}; for (const id in G.rivals || {}) if (G.rivals[id].relics) rv[id] = G.rivals[id].relics;
  return { ok: true, relicsInPockets: relicsHeld(), relicsFound: st.found, relicsReturned: st.returned, rivalsHold: rv, starCharts: st.charts, seedReach: GALAXY.reach,
    research: TECHS.filter(t => t.thren).map(t => ({ id: t.id, name: t.name, done: !!G.tech.done[t.id], available: techAvailable(t), relics: t.units, cost: t.cost, text: t.text })),
    sites, unseen: st.sites.filter(s => !s.seen).length,
    call: c.heardAt ? { from: 'Vigil', lightYears: THREN.vigil.ly, read: +callFrac().toFixed(3), fragments: FRAGMENTS.slice(0, c.frags), spireUncovered: spireUp(), choice: c.choice, replyArrivesIn: c.choice === 'answer' && !c.verdict ? Math.max(0, Math.round(c.verdictAt - G.time)) : undefined,
      verdict: c.verdict, record: c.verdict ? c.record : undefined, answeredBy: c.rival && c.rival !== 'none' ? (rivalOf(c.rival) || {}).name : undefined,
      someoneElseAnswersIn: c.readAt && !c.choice ? Math.max(0, Math.round(THREN.silentWait - (G.time - c.readAt))) : c.choice === 'silence' && !c.rival ? Math.max(0, Math.round(THREN.silentWait - (G.time - c.readAt))) : undefined } : null,
    how: `Ruins stand on every world (3x3, R on the look map). Mine a ruin tile to dig: ${THREN.dig} s a dig, ${THREN.dig / 2} s after Thren glyphs. Relics go into labs for Thren research (kardashev_research), like packs. Digging inside a rival's land costs ${THREN.shrine} relations a dig; kardashev_diplomacy action relic returns one (+${THREN.returnRel}). Rivals dig the ruins in their land too, and grow faster for it. Relight an uncovered weather ward with kardashev_ruin_act relight (needs Weather wards, ${THREN.ward.steel} steel, ${THREN.ward.circuit} circuits, standing near it). The Call arrives in the Solar System Age: listening dishes read it; then answer (${THREN.answerRelics} relics) or stay silent.` };
}

// ---------- the ruins window (J) ----------
function ruinsWinHTML(esc) {
  const st = ruinState(), c = st.call, here = G.player.w;
  const P = worldOf(here) && worldOf(here).layers[0];
  let h = `<p class="dtl" style="margin:0 0 10px;color:#d4c6aa">Long before your people, the Thren built on every world you can see, and left. Dig their ruins for relics (mine them, like ore); labs study relics for Thren research. Rivals hold the ruins sacred, and dig them too.</p>`;
  h += `<p style="margin:0 0 12px"><b>${relicsHeld()}</b> relic${relicsHeld() === 1 ? '' : 's'} in your pockets · ${st.found} dug in all${st.returned ? ` · ${st.returned} given back` : ''}${st.charts ? ` · ${st.charts} star chart${st.charts > 1 ? 's' : ''}` : ''}</p>`;
  const known = st.sites.filter(s => s.seen);
  const worlds = [...new Set(known.map(s => s.w))].sort((a, b) => (b === here) - (a === here));
  h += '<h4>Ruins you know of</h4>';
  if (!known.length) h += `<p class="keep" style="color:var(--mute);margin:0">None yet. Walk out from your base: they show as rings of grey standing stones.${G.tech.done['thren-glyphs'] ? '' : ' Thren glyphs mark every ruin on your worlds.'}</p>`;
  for (const wid of worlds) {
    h += `<div style="font-size:13px;color:var(--mute);margin:8px 0 2px">${esc(PLANET[wid].name)}${wid === here ? ' (here)' : ''}</div>`;
    for (const s of known.filter(q => q.w === wid)) {
      const K = RUIN_KIND[s.kind], d = THREN.digs[s.kind], r = s.by && s.by !== 'you' ? rivalOf(s.by) : null, block = ruinDigBlock(s);
      const dist = wid === here && P ? Math.round(Math.hypot(G.player.x - s.x - 1.5, G.player.y - s.y - 1.5)) : null;
      let act = '';
      if (s.kind === 'ward' && siteDone(s) && !s.lit && G.tech.done['weather-wards']) act = `<button class="btn sm" data-act="ruin:relight:${s.id}">Relight (${THREN.ward.steel} steel, ${THREN.ward.circuit} circuits)</button>`;
      h += `<div style="display:flex;gap:10px;align-items:center;padding:4px 0;border-top:1px solid rgba(201,151,63,.15)"><i style="width:10px;height:10px;border-radius:50%;background:rgb(${K.col});flex:none"></i><div style="flex:1"><b>${esc(K.name)}</b> <span style="color:var(--mute);font-size:13px">at ${s.x + 1}, ${s.y + 1}${dist !== null ? ` · ${dist} tiles away` : ''}</span><div style="font-size:13px;color:#d4c6aa">${s.lit ? 'Lit.' : siteDone(s) ? 'Uncovered.' : `Dug ${s.dug} of ${d}.`}${r ? ` ${esc(rivalCap(r))} dug here.` : ''} ${block && !siteDone(s) ? esc(block[0].toUpperCase() + block.slice(1)) + '.' : ''}</div></div>${act}</div>`;
    }
  }
  if (st.sites.some(s => !s.seen) && !G.tech.done['thren-glyphs']) h += `<p style="color:var(--mute);font-size:13px;margin:6px 0 0">More ruins wait unseen. Thren glyphs mark them all.</p>`;
  const rv = Object.values(G.rivals || {}).filter(r => r.relics && r.contact);
  if (rv.length) h += `<p style="font-size:13px;margin:8px 0 0;color:#d4c6aa">${rv.map(r => `${esc(rivalCap(r))} hold ${r.relics}`).join(' · ')}. Assimilate a people and its relics are yours.</p>`;
  h += '<h4 style="margin-top:14px">Thren research</h4><div style="font-size:13px">' + TECHS.filter(t => t.thren).map(t => `<div style="padding:2px 0">${G.tech.done[t.id] ? '✓' : techAvailable(t) ? '○' : '·'} <b>${esc(t.name)}</b> <span style="color:var(--mute)">${t.units} relic${t.units > 1 ? 's' : ''}${Object.keys(t.cost).length > 1 ? ' and packs' : ''}</span></div>`).join('') + '</div>';
  h += '<h4 style="margin-top:14px">The Call</h4>';
  if (!c.heardAt) h += `<p class="keep" style="color:var(--mute);margin:0">${spireUp() ? 'The spire on Ember is silent. It points at an empty patch of sky.' : 'Nothing yet.'}</p>`;
  else {
    h += `<p style="margin:0 0 6px">From Vigil, ${THREN.vigil.ly} light-years out. ${c.decoded >= THREN.decode ? 'Read in full.' : `${Math.floor(callFrac() * 100)}% read. ${!G.tech.done['deep-listening'] ? 'Research Deep listening for listening dishes.' : !spireUp() ? 'Uncover the spire on Ember: it points the dishes.' : 'Listening dishes read it.'}`}</p><div class="bar"><i style="width:${callFrac() * 100}%"></i></div>`;
    for (let i = 0; i < c.frags; i++) h += `<p style="font-size:14px;margin:6px 0 0;color:#e8dcc0;font-style:italic">${esc(FRAGMENTS[i])}</p>`;
    if (c.decoded >= THREN.decode && !c.choice) {
      const left = Math.max(0, Math.round(THREN.silentWait - (G.time - c.readAt)));
      h += `<div class="confirm" style="margin-top:10px"><button class="btn primary" data-act="ruin:answer">Answer (${THREN.answerRelics} relics)</button><button class="btn" data-act="ruin:silence">Stay silent</button></div><p style="font-size:13px;color:var(--mute);margin:6px 0 0">Whoever answers, the Thren will weigh what they made of their worlds. If nobody here answers in ${Math.ceil(left / 60)} min, the strongest people you have met will.</p><p id="ruinmsg" style="color:var(--bad);font-size:13px;margin:4px 0 0"></p>`;
    } else if (c.choice === 'answer' && !c.verdict) {
      const k = Math.min(1, (G.time - c.answeredAt) / (c.verdictAt - c.answeredAt));
      h += `<p style="margin:8px 0 0">Your reply is ${k < 0.5 ? 'on its way out' : 'there; their answer is on its way back'}: year ${Math.floor(k * THREN.vigil.ly * 2)} of ${THREN.vigil.ly * 2}.</p>`;
    } else if (c.verdict) {
      const T = { welcome: 'Welcome.', watched: 'We are watching.', hush: 'Hush.' };
      h += `<p style="margin:8px 0 4px"><b>Vigil answered: ${T[c.verdict]}</b></p><div style="font-size:13px">${c.record.parts.map(([k, v]) => `<span style="white-space:nowrap;color:${v < 0 ? 'var(--bad)' : '#9fd88a'}">${esc(k)} ${v > 0 ? '+' : ''}${v}</span>`).join(' · ')}</div>`;
    } else if (c.rival) h += `<p style="margin:8px 0 0">${c.rival === 'none' ? 'Nobody answered. Vigil went on calling, then stopped.' : `${esc(rivalCap(rivalOf(c.rival)))} answered instead, and were lifted an age for it.`}</p>`;
    else if (c.choice === 'silence') h += `<p style="margin:8px 0 0;color:var(--mute)">You keep silent. Someone else may answer within ${Math.ceil(Math.max(0, THREN.silentWait - (G.time - c.readAt)) / 60)} min.</p>`;
  }
  return h;
}

// ---------- drawing ----------
// the ruins on the ground: a worn octagonal plinth, a ring of glyphs that light as it is dug, standing stones round it
function drawRuinsGround(c, P, x0, y0, x1, y1, ox, oy, S, time) {
  if (P.z !== 0 || P.plat) return;
  for (const s of ruinState().sites) {
    if (s.w !== P.id || s.lit || s.x + 3 < x0 || s.x > x1 || s.y + 3 < y0 || s.y > y1) continue;
    const K = RUIN_KIND[s.kind], f = s.dug / THREN.digs[s.kind], done = f >= 1, cx = ox + (s.x + 1.5) * S, cy = oy + (s.y + 1.5) * S, R = S * 1.42, col = K.col;
    const hum = s.kind === 'spire' && done && callOf().heardAt ? 1 : 0;
    const oct = r => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.3927; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.closePath(); };
    // the plinth: worn slabs, darker at the rim
    c.fillStyle = 'rgba(0,0,0,.28)'; oct(R * 1.04); c.save(); c.translate(S * 0.08, S * 0.1); c.fill(); c.restore();
    c.fillStyle = lg(c, cx - R, cy - R, cx + R, cy + R, '#9a9384', '#5b564d'); oct(R); c.fill();
    c.save(); oct(R); c.clip();
    c.strokeStyle = 'rgba(40,36,30,.45)'; c.lineWidth = Math.max(1, S * 0.035); c.beginPath();
    for (let k = -2; k <= 2; k++) { c.moveTo(cx + k * S * 0.62, cy - R); c.lineTo(cx + k * S * 0.62 + S * 0.1, cy + R); c.moveTo(cx - R, cy + k * S * 0.62); c.lineTo(cx + R, cy + k * S * 0.62 - S * 0.08); }
    c.stroke();
    for (let k = 0; k < 6; k++) { const mx = cx + (hash2(s.id, k, 31) - 0.5) * R * 1.8, my = cy + (hash2(s.id, k, 37) - 0.5) * R * 1.8; c.fillStyle = 'rgba(70,96,48,.55)'; c.beginPath(); c.ellipse(mx, my, S * (0.15 + hash2(s.id, k, 41) * 0.25), S * 0.1, hash2(s.id, k, 43) * 3, 0, 7); c.fill(); }
    c.restore();
    c.strokeStyle = 'rgba(30,26,22,.7)'; c.lineWidth = Math.max(1, S * 0.05); oct(R); c.stroke();
    // the glyph ring: dark until dug, then the kind's colour
    const ringR = R * 0.68, glyphs = 14;
    c.fillStyle = 'rgba(30,26,22,.55)'; c.beginPath(); c.arc(cx, cy, ringR + S * 0.13, 0, 7); c.arc(cx, cy, ringR - S * 0.13, 0, 7, true); c.fill();
    for (let i = 0; i < glyphs; i++) {
      const a = i / glyphs * 6.283 - 1.571, on = i / glyphs < f || hum, gx = cx + Math.cos(a) * ringR, gy = cy + Math.sin(a) * ringR, gs = S * 0.09, sh = Math.floor(hash2(s.id, i, 53) * 4);
      c.save(); c.translate(gx, gy); c.rotate(a + 1.571);
      c.strokeStyle = on ? `rgba(${col},${(0.75 + Math.sin(time * 2 + i) * 0.2).toFixed(3)})` : 'rgba(150,142,128,.5)'; c.lineWidth = Math.max(1, S * 0.035); c.beginPath();
      if (sh === 0) { c.moveTo(-gs, -gs); c.lineTo(gs, -gs); c.lineTo(0, gs); c.closePath(); } else if (sh === 1) { c.moveTo(-gs, 0); c.lineTo(gs, 0); c.moveTo(0, -gs); c.lineTo(0, gs); } else if (sh === 2) { c.arc(0, 0, gs, 0, 4.5); } else { c.moveTo(-gs, gs); c.lineTo(-gs, -gs); c.lineTo(gs, -gs); c.moveTo(gs * 0.2, 0); c.lineTo(gs, gs); }
      c.stroke(); c.restore();
    }
    if (f > 0 || hum) glow(c, cx, cy, R * 1.3, (0.18 + f * 0.2 + hum * 0.25) * (0.85 + Math.sin(time * 1.7 + s.id) * 0.15), col);
    // the heart of each kind
    if (s.kind === 'spire') {
      const hg = S * (0.5 + f * 1.9);
      c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.moveTo(cx - S * 0.2, cy + S * 0.15); c.lineTo(cx + hg * 0.6, cy + S * 0.15 + hg * 0.2); c.lineTo(cx + S * 0.2, cy + S * 0.15); c.fill();
      c.fillStyle = lg(c, cx - S * 0.22, cy, cx + S * 0.22, cy, '#4a4266', '#141120'); c.beginPath(); c.moveTo(cx - S * 0.24, cy + S * 0.2); c.lineTo(cx - S * 0.05, cy - hg); c.lineTo(cx + S * 0.05, cy - hg); c.lineTo(cx + S * 0.24, cy + S * 0.2); c.closePath(); c.fill();
      c.strokeStyle = `rgba(${col},${hum ? 0.95 : 0.35})`; c.lineWidth = Math.max(1, S * 0.03); c.beginPath(); c.moveTo(cx, cy + S * 0.1); c.lineTo(cx, cy - hg * 0.9); c.stroke();
      if (hum) glow(c, cx, cy - hg, S * (0.8 + Math.sin(time * 4) * 0.2), 0.7, col);
    } else if (s.kind === 'vault') {
      c.fillStyle = done ? '#16120f' : lg(c, cx, cy - S * 0.55, cx, cy + S * 0.55, '#a39c8e', '#55504a'); rr(c, cx - S * 0.62, cy - S * 0.52, S * 1.24, S * 1.04, S * 0.14); c.fill();
      c.strokeStyle = 'rgba(30,26,22,.8)'; c.lineWidth = Math.max(1, S * 0.04); rr(c, cx - S * 0.62, cy - S * 0.52, S * 1.24, S * 1.04, S * 0.14); c.stroke();
      if (!done) { c.strokeStyle = `rgba(${col},${(0.7 + Math.sin(time * 1.5) * 0.25).toFixed(3)})`; c.lineWidth = Math.max(1, S * 0.05); c.beginPath(); c.moveTo(cx, cy - S * 0.46); c.lineTo(cx, cy + S * 0.46); c.moveTo(cx + S * 0.28, cy); c.arc(cx, cy, S * 0.28, 0, 6.283); c.stroke(); }
      else { c.fillStyle = `rgba(${col},.25)`; c.fillRect(cx - S * 0.5, cy - S * 0.4, S * 1.0, S * 0.8); }
    } else if (s.kind === 'ward') {
      c.fillStyle = '#2a2622'; c.beginPath(); c.arc(cx, cy, S * 0.46, 0, 7); c.fill();
      c.fillStyle = done ? '#10201f' : `rgba(60,56,50,${(1 - f * 0.6).toFixed(3)})`; c.beginPath(); c.arc(cx, cy, S * 0.38, 0, 7); c.fill();
      if (done) { c.strokeStyle = `rgba(${col},.55)`; c.lineWidth = Math.max(1, S * 0.04); for (const r0 of [0.28, 0.16]) { c.beginPath(); c.arc(cx, cy, S * r0, time * 0.3, time * 0.3 + 4.5); c.stroke(); } }
    } else {
      if (f > 0) { // a pit with the dug earth heaped beside it
        c.fillStyle = 'rgba(96,74,52,.95)'; c.beginPath(); c.ellipse(cx + S * 0.55, cy + S * 0.5, S * (0.2 + f * 0.3), S * (0.12 + f * 0.16), 0, 0, 7); c.fill();
        c.fillStyle = '#17120e'; c.beginPath(); c.ellipse(cx, cy, S * (0.18 + f * 0.36), S * (0.13 + f * 0.26), 0, 0, 7); c.fill();
        if (!done) { c.fillStyle = `rgba(${col},.9)`; c.fillRect(cx - S * 0.06, cy - S * 0.05, S * 0.12, S * 0.1); }
      } else { c.fillStyle = 'rgba(60,54,46,.85)'; rr(c, cx - S * 0.32, cy - S * 0.32, S * 0.64, S * 0.64, S * 0.08); c.fill(); c.strokeStyle = `rgba(${col},.45)`; c.lineWidth = Math.max(1, S * 0.03); c.strokeRect(cx - S * 0.2, cy - S * 0.2, S * 0.4, S * 0.4); }
    }
    // standing stones round the rim, some broken
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.283 + 0.52 + s.id, sx = cx + Math.cos(a) * R * 0.98, sy = cy + Math.sin(a) * R * 0.9, broken = hash2(s.id, i, 77) < 0.35;
      const hg = S * (broken ? 0.28 : 0.75 + hash2(s.id, i, 79) * 0.4), wd = S * 0.26;
      c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(sx + S * 0.16, sy + S * 0.06, wd * 0.9, S * 0.1, 0, 0, 7); c.fill();
      if (broken) { c.fillStyle = '#6f695e'; c.beginPath(); c.ellipse(sx + S * 0.28, sy + S * 0.04, S * 0.12, S * 0.07, 0.4, 0, 7); c.fill(); }
      c.fillStyle = lg(c, sx - wd / 2, sy, sx + wd / 2, sy, '#b9b2a2', '#5d584f'); c.beginPath(); c.moveTo(sx - wd / 2, sy); c.lineTo(sx - wd * 0.42, sy - hg); c.lineTo(sx + (broken ? wd * 0.1 : 0), sy - hg - (broken ? 0 : S * 0.1)); c.lineTo(sx + wd * 0.42, sy - hg + (broken ? S * 0.08 : 0)); c.lineTo(sx + wd / 2, sy); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(30,26,22,.55)'; c.lineWidth = Math.max(1, S * 0.025); c.stroke();
      if (!broken) { c.strokeStyle = f > i / 6 || hum ? `rgba(${col},.9)` : 'rgba(70,64,56,.8)'; c.lineWidth = Math.max(1, S * 0.035); c.beginPath(); c.moveTo(sx, sy - hg * 0.85); c.lineTo(sx, sy - hg * 0.35); c.stroke(); }
    }
    // a rival's banner where they dig
    if (s.by && s.by !== 'you' && rivalOf(s.by) && !done) { const r = rivalOf(s.by), bx = cx + R * 0.55, by = cy - R * 0.45; c.strokeStyle = '#2a2018'; c.lineWidth = Math.max(1, S * 0.05); c.beginPath(); c.moveTo(bx, by + S * 0.5); c.lineTo(bx, by - S * 0.5); c.stroke(); c.fillStyle = r.color; c.beginPath(); c.moveTo(bx, by - S * 0.5); c.lineTo(bx + S * 0.45 + Math.sin(time * 3) * S * 0.04, by - S * 0.33); c.lineTo(bx, by - S * 0.16); c.fill(); }
  }
}
function drawRuinEnt(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2, dark = hushed() && !e.icon;
  shadow(c, px, py, w, h, S);
  if (e.k === 'still') {
    c.fillStyle = lg(c, px, py, px, py + h, '#5e5a66', '#2a2830'); rr(c, px + S * 0.1, py + S * 0.15, w - S * 0.2, h - S * 0.25, S * 0.25); c.fill();
    c.strokeStyle = '#c4bdae'; c.lineWidth = S * 0.05; c.beginPath(); c.arc(cx, cy, S * 0.62, 0, 7); c.stroke();
    c.save(); c.translate(cx, cy); c.rotate(dark ? 0.3 : time * 0.4 + (e.anim || 0)); c.strokeStyle = dark ? '#555' : 'rgba(232,182,92,.95)'; c.lineWidth = S * 0.08;
    for (let k = 0; k < 3; k++) { c.rotate(2.094); c.beginPath(); c.arc(0, 0, S * 0.45, 0, 1.2); c.stroke(); } c.restore();
    c.fillStyle = dark ? '#333' : '#ffe2a8'; c.beginPath(); c.arc(cx, cy, S * 0.16, 0, 7); c.fill();
    if (!dark && !e.icon) glow(c, cx, cy, S * 1.1, 0.35 + Math.sin(time * 2 + (e.anim || 0)) * 0.08, '232,182,92');
  } else if (e.k === 'ward') {
    const held = Math.min(1, (e.charge || 0) / THREN.ward.hold);
    c.fillStyle = 'rgba(40,46,48,.85)'; c.beginPath(); c.ellipse(cx, cy, w * 0.46, h * 0.44, 0, 0, 7); c.fill();
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, sx = cx + Math.cos(a) * w * 0.4, sy = cy + Math.sin(a) * h * 0.38, hg = S * 0.65; c.fillStyle = lg(c, sx - S * 0.1, sy, sx + S * 0.1, sy, '#b6b0a2', '#625d55'); c.fillRect(sx - S * 0.11, sy - hg, S * 0.22, hg); c.fillStyle = dark ? '#555' : 'rgba(110,214,200,.9)'; c.fillRect(sx - S * 0.05, sy - hg * 0.8, S * 0.1, S * 0.12); }
    // the vortex: brighter the more it holds
    c.save(); c.translate(cx, cy); c.rotate(dark ? 0 : -time * (0.6 + held * 2));
    c.strokeStyle = dark ? 'rgba(80,80,80,.6)' : `rgba(${Math.round(110 + held * 120)},${Math.round(214 - held * 120)},${Math.round(200 - held * 120)},.85)`; c.lineWidth = S * 0.08;
    for (let k = 0; k < 3; k++) { c.rotate(2.094); c.beginPath(); for (let t = 0; t < 1; t += 0.05) { const r = S * (0.15 + t * 0.85); c.lineTo(Math.cos(t * 4) * r, Math.sin(t * 4) * r * 0.9); } c.stroke(); }
    c.restore();
    if (!dark && !e.icon && e.working) glow(c, cx, cy, S * 2.2, 0.3 + held * 0.4, held > 0.7 ? '240,120,90' : '110,214,200');
  } else if (e.k === 'dish') {
    c.fillStyle = lg(c, px, py, px, py + h, '#8a8f96', '#4a4e54'); rr(c, px + S * 0.9, py + S * 1.6, w - S * 1.8, h - S * 1.7, S * 0.1); c.fill();
    const tilt = e.icon ? 0 : Math.sin(time * 0.2 + (e.anim || 0)) * 0.15;
    c.save(); c.translate(cx, cy - S * 0.3); c.rotate(-0.5 + tilt);
    c.fillStyle = lg(c, -w * 0.45, 0, w * 0.45, 0, '#eef1f4', '#9aa2ac'); c.beginPath(); c.ellipse(0, 0, w * 0.46, h * 0.3, 0, 0, 7); c.fill();
    c.strokeStyle = '#5a6068'; c.lineWidth = S * 0.05; c.beginPath(); c.ellipse(0, 0, w * 0.3, h * 0.19, 0, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -h * 0.42); c.stroke(); c.fillStyle = e.working && !dark ? '#c9a0ff' : '#666'; c.beginPath(); c.arc(0, -h * 0.42, S * 0.14, 0, 7); c.fill();
    c.restore();
    if (e.working && !dark && !e.icon) glow(c, cx, cy - S * 1.2, S * 1.2, 0.4 + Math.sin(time * 5) * 0.15, '190,150,255');
  }
}
function ruinIcon(g, item) {
  if (item !== 'thren-relic') return false;
  g.fillStyle = '#1e1a24'; g.beginPath(); g.moveTo(-18, -24); g.lineTo(18, -20); g.lineTo(22, 22); g.lineTo(-20, 24); g.closePath(); g.fill();
  g.fillStyle = lg(g, -16, -20, 16, 20, '#6a6478', '#2e2a38'); g.beginPath(); g.moveTo(-15, -20); g.lineTo(15, -17); g.lineTo(18, 18); g.lineTo(-16, 20); g.closePath(); g.fill();
  g.strokeStyle = '#e8b65c'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-8, -10); g.lineTo(6, -10); g.moveTo(-1, -10); g.lineTo(-1, 10); g.moveTo(-8, 4); g.arc(-1, 4, 7, 3.14, 6.28); g.moveTo(-8, 12); g.lineTo(8, 12); g.stroke();
  return true;
}
// Vigil on the galaxy map, far past the stars you can reach, once the Call is heard (space.js)
function drawCallStar(sx, gx, T, zoom) {
  const c = callOf(); if (!c.heardAt) return;
  const [x, y] = gx(Math.cos(THREN.vigil.a) * THREN.vigil.ly, Math.sin(THREN.vigil.a) * THREN.vigil.ly * 0.85), W = sx.canvas.clientWidth || sx.canvas.width, H = sx.canvas.clientHeight || sx.canvas.height;
  const pulse = 0.6 + Math.sin(T * 3) * 0.4, on = x > -40 && y > -40 && x < W + 40 && y < H + 40;
  const px = Math.max(90, Math.min(W - 110, x)), py = Math.max(80, Math.min(H - 60, y));
  const g = sx.createRadialGradient(px, py, 0, px, py, 26); g.addColorStop(0, `rgba(220,190,255,${(0.9 * pulse).toFixed(3)})`); g.addColorStop(1, 'rgba(160,110,255,0)'); sx.fillStyle = g; sx.beginPath(); sx.arc(px, py, 26, 0, 7); sx.fill();
  if (on) { sx.strokeStyle = `rgba(200,160,255,${(0.35 * pulse).toFixed(3)})`; for (let i = 1; i <= 3; i++) { sx.beginPath(); sx.arc(px, py, ((T * 20 + i * 18) % 60) + 8, 0, 7); sx.stroke(); } }
  sx.font = '600 13px Barlow Condensed, sans-serif'; sx.textAlign = 'center'; sx.textBaseline = 'top'; sx.fillStyle = 'rgba(220,200,255,.9)';
  sx.fillText(`Vigil · ${THREN.vigil.ly} ly${on ? '' : ' →'}${c.verdict ? '' : c.decoded >= THREN.decode ? ' · the Call, read' : ' · the Call'}`, px, py + 20);
}

// ---------- #thren: a sandbox to try all of this at once ----------
// Opens a Solar System Age base on the benchmark seed with the ward and spire uncovered,
// a ward lit, still engines for power, two dishes, and the Call two-thirds read.
function threnSandbox() {
  const K = window.KARDASHEV; K.startGame(false); newGame(20261205);
  for (let i = 0; i < 3; i++) tick();
  const P = G.layers[0], st = ruinState();
  const stop = TECHS.findIndex(t => t.id === 'dyson-swarm');
  TECHS.slice(0, stop).forEach(t => { if (!t.excl || !G.tech.done[t.excl]) G.tech.done[t.id] = true; });
  delete G.tech.done['self-improvement'];
  G.age = AGES.findIndex(a => a.id === 'solar');
  const ward = st.sites.find(s => s.kind === 'ward'), spire = st.sites.find(s => s.kind === 'spire');
  for (const s of [ward, spire]) { s.dug = THREN.digs[s.kind]; s.you = s.dug; }
  for (const s of st.sites) s.seen = true; st.found = 16; st.firstSeen = true;
  Object.assign(G.inv, { 'thren-relic': 14, 'steel-plate': 400, circuit: 200, processor: 100, 'still-engine': 10, 'listening-dish': 1, pole: 50, 'battery-bank': 10, cottage: 6, bread: 100 });
  G.player.x = ward.x + 1.5; G.player.y = ward.y + 6.5; relightWard(ward);
  const put = (t, x, y) => { clearArea(P, x, y, BUILD[t].w, BUILD[t].h); return P.canPlace(t, x, y, 0) ? P.place(t, x, y, 0) : null; };
  for (const row of [8, 11, 14]) for (let i = 0; i < 10; i++) put('still-engine', ward.x - 13 + i * 2, ward.y + row);
  for (const row of [10, 13]) for (let i = 0; i < 4; i++) put('pole', ward.x - 10 + i * 5, ward.y + row);
  put('pole', ward.x + 3, ward.y + 4); put('pole', ward.x + 8, ward.y + 4); put('battery-bank', ward.x + 4, ward.y + 5);
  put('listening-dish', ward.x + 5, ward.y);
  put('cottage', ward.x - 5, ward.y - 2); put('cottage', ward.x - 5, ward.y + 1);
  for (const w of G.worlds) { w.climate = 40; for (const L of w.layers) L.col = null; }
  rebuildAll(); st.call.heardAt = G.time; st.call.decoded = THREN.decode * 0.66; st.call.frags = 2;
  K.cam.x = ward.x - 1; K.cam.y = ward.y + 6; K.cam.zoom = 0.75; G.events.length = 0;
  ruinNote('<b>Thren sandbox</b> A Solar System Age base: a weather ward lit on still-engine power, a listening dish on the Call, and 14 relics. Press J to see the ruins and the Call; answer it when it is read.', 14000);
}
if (/thren/.test(location.hash)) window.addEventListener('load', () => setTimeout(threnSandbox, 100));
