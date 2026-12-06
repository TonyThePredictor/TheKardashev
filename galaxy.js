// ============================================================
// The Galactic Age. A finished Dyson sphere powers a star-lifting forge,
// which pulls star matter off the sun. Star matter goes into seed ships:
// slow interstellar ships that cross light-years (decades of game time)
// and land a fresh base around another star. Every star system has its
// own rival civilization, its own sun (red dwarfs are dim, blue giants
// fierce), and can grow its own sphere. The galaxy map (G key) shows the
// spread.
// ============================================================
'use strict';

const GALAXY = {
  reach: 12,         // light-years a seed ship can cross from a settled star
  lyTime: 40,        // game seconds per light-year (a seed ship flies at a tenth of light speed: 10 years a light-year)
  starSphere: 1000,  // collectors that close a sphere around a settled star (the first one, at home, was the hard one)
  forgeRate: 0.5,    // star matter a second from each forge
  forgeCap: 400,
};
const STAR_KINDS = [
  { id: 'red',    name: 'Red dwarf',    color: '#ff8a5c', lum: 0.04, sun: 0.5, r: 2.2, odds: 0.42 },
  { id: 'orange', name: 'Orange dwarf', color: '#ffbf78', lum: 0.3,  sun: 0.8, r: 2.8, odds: 0.26 },
  { id: 'yellow', name: 'Yellow star',  color: '#fff0b0', lum: 1,    sun: 1,   r: 3.2, odds: 0.16 },
  { id: 'white',  name: 'White star',   color: '#eef3ff', lum: 6,    sun: 1.4, r: 3.8, odds: 0.11 },
  { id: 'blue',   name: 'Blue giant',   color: '#9cc2ff', lum: 40,   sun: 2.2, r: 4.8, odds: 0.05 },
];
// star systems near home, the same in every game; each has one world to land on and one rival civilization
const STARS = [];
const STAR = {};
{
  const SY = ['ta', 'mir', 'ol', 've', 'sha', 'ren', 'kor', 'ae', 'lun', 'dra', 'is', 'cal', 'no', 'thu', 'bel', 'yr', 'quo', 'zen', 'ar', 'em', 'osk', 'phe', 'ri', 'vash'];
  const PEOPLE = ['Orrin', 'Hask', 'Tueli', 'Marrow', 'Sef', 'Quill', 'Ondra', 'Vasht', 'Ebb', 'Corran', 'Lysse', 'Tarn', 'Ivo', 'Nethe', 'Ruun', 'Saal', 'Pell', 'Ghast', 'Aun', 'Wend'];
  const PAL = ['#d65a8a', '#5ad6a0', '#d6c15a', '#5a8ad6', '#d6895a', '#a05ad6', '#5ac8d6', '#c6d65a', '#d65a5a', '#8ad65a'];
  const h = (i, k) => hash2(i, k, 4242);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  STARS.push({ id: 'home', name: 'the Hearth', kind: 'yellow', x: 0, y: 0, home: true });
  for (let i = 1, tries = 0; STARS.length < 56 && tries < 4000; tries++) {
    const a = h(tries, 1) * 6.283, d = 3.2 + Math.pow(h(tries, 2), 0.8) * 40, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.85;
    if (STARS.some(s => Math.hypot(s.x - x, s.y - y) < 2.6)) continue;
    let u = h(tries, 3), kind = STAR_KINDS[0];
    for (const k of STAR_KINDS) { if (u < k.odds) { kind = k; break; } u -= k.odds; }
    const a1 = SY[Math.floor(h(tries, 4) * SY.length)], a2 = SY[Math.floor(h(tries, 5) * SY.length)], a3 = h(tries, 6) < 0.3 ? SY[Math.floor(h(tries, 7) * SY.length)] : '';
    if (a1 === a2 || a2 === a3) continue;
    const nm = cap(a1 + a2 + a3);
    if (STARS.some(s => s.name === nm)) continue;
    STARS.push({ id: 's' + i, name: nm, kind: kind.id, x: +x.toFixed(2), y: +y.toFixed(2), rage: Math.min(3, Math.floor(h(tries, 8) * 4)) });
    i++;
  }
  // each star's world: ground, trees and ores follow the star's light; a special ore besides the basics
  const SPECIAL = [5, 7, 8, 9, 10, 5, 7];
  STARS.forEach((s, i) => {
    STAR[s.id] = s; if (s.home) return;
    const k = STAR_KINDS.find(q => q.id === s.kind), t = h(i, 11), dim = k.sun < 1;
    const g = dim ? [[118 + t * 40, 84, 70], [134 + t * 40, 98, 80], [180, 150, 130]] : k.sun > 1.3 ? [[96, 150, 150 + t * 40], [110, 166, 170], [190, 214, 220]] : [[96 + t * 80, 132 - t * 10, 64 + t * 30], [116 + t * 70, 146 - t * 6, 80 + t * 24], [200, 190, 150]];
    const trees = dim ? ['#3a1f28', '#5a2a3a', '#8a3a5a'] : k.sun > 1.3 ? ['#1d3a5a', '#2d5a88', '#7fb0e0'] : t > 0.5 ? ['#5a4a1e', '#7a6a2a', '#c6a64a'] : ['#1e4a3a', '#2a6a52', '#4aa686'];
    const sp = SPECIAL[Math.floor(h(i, 12) * SPECIAL.length)];
    const col = `rgb(${g[1].map(v => Math.round(v)).join(',')})`;
    PLANET[s.id] = { id: s.id, name: s.name + ' Prime', color: col, r: 6 + Math.round(t * 6), orbit: 0, star: s.id, ground: g.map(c => c.map(Math.round)), trees, ores: [1, 2, 3, 4, sp, 1, 2, sp],
      about: `The one world worth landing on around ${s.name}, a ${k.name.toLowerCase()} ${starDistText(s)}. ${k.sun < 1 ? 'Dim light: solar panels give ' + Math.round(k.sun * 100) + '%.' : k.sun > 1 ? 'Fierce light: solar panels give ' + Math.round(k.sun * 100) + '%.' : 'Light like home.'} Its special ore: ${ITEMS[ORE[sp]] ? ITEMS[ORE[sp]].name.toLowerCase() : "none"}.` };
    RIVAL_NAMES[s.id] = ['the ' + PEOPLE[i % PEOPLE.length], PAL[i % PAL.length]];
  });
}
function starDistText(s) { return `${Math.hypot(s.x, s.y).toFixed(1)} light-years from home`; }
function starKind(s) { return STAR_KINDS.find(k => k.id === s.kind); }
// which star a world circles: the home system's planets all circle the Hearth
function starOf(wid) { const p = PLANET[wid], sid = p && p.star; if (sid && STAR[sid]) return STAR[sid]; return STAR[wid] && !STAR[wid].home ? STAR[wid] : STAR.home; }
function starSun(wid) { const s = starOf(wid); return starKind(s).sun * starLight(s.id); }
const lyBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function settled(sid) { return sid === 'home' || !!worldOf(sid); }
// how far a sphere around this star has come: home uses the full sphere rules
function starSphere(sid) { return sid === 'home' ? sphereDone() : Math.min(1, ((G.galaxy && G.galaxy.spheres[sid]) || 0) / GALAXY.starSphere); }
function galaxyWatts() { let w = 0; if (G.galaxy) for (const sid in G.galaxy.spheres) w += Math.pow(starSphere(sid), 6) * starKind(STAR[sid]).lum * SUN_W * starLight(sid); return w; }
// the nearest settled star a seed ship could leave from, and how far
function nearestSettled(s) { let best = null, bd = 1e9; for (const o of STARS) if (settled(o.id) && o !== s) { const d = lyBetween(o, s); if (d < bd) { bd = d; best = o; } } return [best, bd]; }
function seedTargets(fromSid) {
  const f = STAR[fromSid] || STAR.home;
  return STARS.filter(s => !settled(s.id) && !G.galaxy.fleets.some(q => q.to === s.id) && lyBetween(f, s) <= GALAXY.reach).sort((a, b) => lyBetween(f, a) - lyBetween(f, b));
}
function seedCheck(e, sid) {
  if (!e || e.k !== 'silo') return 'that is not a rocket silo';
  if (!G.tech.done['seed-ships']) return 'research Seed ships first';
  if (e.payload !== 'seed-ship') return 'put a seed ship in the silo first';
  if (e.parts < partsNeeded()) return `the rocket is not built yet (${e.parts} of ${partsNeeded()} parts)`;
  if (plumeBlockers(e).length) return PLUME_MSG;
  const s = STAR[sid]; if (!s || s.home) return 'unknown star';
  if (settled(sid)) return `${s.name} is settled already`;
  if (G.galaxy.fleets.some(q => q.to === sid)) return `a seed ship is already on its way to ${s.name}`;
  const from = starOf(curWorldIdOf(G.layers[-e.z] || G.planet)), d = lyBetween(from, s);
  if (d > GALAXY.reach) return `${s.name} is ${d.toFixed(1)} light-years away: a seed ship reaches ${GALAXY.reach}`;
  if (siloHold(e)) return HOLD_MSG;
  return '';
}
function launchSeed(e, sid) {
  const why = seedCheck(e, sid); if (why) return why;
  const from = starOf(curWorldIdOf(G.layers[-e.z] || G.planet)), d = lyBetween(from, STAR[sid]);
  e.payload = null; e.parts = 0;
  liftoff(e, 'seed-ship');
  G.galaxy.fleets.push({ from: from.id, to: sid, t0: G.time, eta: G.time + d * GALAXY.lyTime, ly: +d.toFixed(2) });
  G.events.push({ type: 'seedaway', id: sid, years: Math.round(d * 10) });
  return '';
}
// what a seed unpacks into: a whole starter factory, with drones to build it
const SEED_KIT = { 'electric-drill': 12, 'solar-panel': 40, 'battery-bank': 8, 'assembler-2': 6, 'electric-furnace': 8, 'inserter': 40, 'fast-inserter': 20,
  'belt': 300, 'pole': 50, 'iron-chest': 10, 'drone-dock': 2, 'drone': 40, 'lab': 4, 'rocket-silo': 1, 'iron-plate': 400, 'copper-plate': 300, 'steel-plate': 200, 'processor': 100 };
function settle(sid) {
  if (worldOf(sid)) return worldOf(sid);
  const w = makeWorld(sid, seedFor(sid)), P = w.layers[0], [x, y] = landingSite(P); w.land = { x, y };
  const hub = P.place('colony-hub', x, y, 0); for (const k in SEED_KIT) invAdd(hub.inv, k, SEED_KIT[k]);
  bump(G.stats, 'seeded');
  G.events.push({ type: 'seeded', id: sid });
  return w;
}
function tickGalaxy() {
  const g = G.galaxy; if (!g) return;
  for (const f of g.fleets) if (G.time >= f.eta && !f.done) { f.done = true; settle(f.to); }
  if (g.fleets.some(f => f.done)) g.fleets = g.fleets.filter(f => !f.done);
  // spheres around other stars: the first finished one opens the next age's door a crack
  for (const sid in g.spheres) if (starSphere(sid) >= 1 && !g.done.includes(sid)) { g.done.push(sid); G.events.push({ type: 'starsphere', id: sid }); }
  tickMega(); // megaprojects.js: the aeons of the Heat Death age
}
// the forge: lifts matter off a star whose sphere is finished, using the sphere's own power
function tickForge(e, P) {
  const sid = starOf(curWorldIdOf(P)).id;
  e.working = false;
  if (starSphere(sid) < 1) { e.status = 'nosphere'; return; }
  if (starLight(sid) <= 0) { e.status = 'deadstar'; return; }
  const n = Object.values(e.inv).reduce((a, b) => a + b, 0);
  if (n >= GALAXY.forgeCap) { e.status = 'blocked'; return; }
  e.status = 'working'; e.working = true; e.prog = (e.prog || 0) + TICK * GALAXY.forgeRate;
  if (e.prog >= 1) { e.prog -= 1; invAdd(e.inv, 'star-matter'); bump(G.stats.assembled, 'star-matter'); }
}
function fleetYears(f) { return { done: Math.max(0, (G.time - f.t0) / GALAXY.lyTime * 10), total: f.ly * 10 }; }
