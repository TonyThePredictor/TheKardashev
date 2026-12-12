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
const STARS = [];      // the stars near home, made by hand-tuned rules: always in memory
const STAR_REG = {};   // every star the game has had to name: the nearby ones, plus far ones as they come up
// STAR[id] knows every star in the galaxy: a far star is made from its id the first time anything asks for it
const STAR = new Proxy(STAR_REG, { get(t, k) { if (typeof k === 'string' && !(k in t) && k.charCodeAt(0) === 103 /* g */) knowStar(k); return t[k]; } });
const STAR_HOOKS = []; // other files add to a far star's world as it becomes known (megaprojects.js: its ring)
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
  STARS.forEach((s, i) => { STAR[s.id] = s; if (!s.home) starWorld(s, i, PEOPLE[i % PEOPLE.length], PAL[i % PAL.length]); });
}
// a star's one world: ground, trees and ores follow the star's light; a special ore besides the basics
function starWorld(s, i, people, color) {
  const h = (i, k) => hash2(i, k, 4242), SPECIAL = [5, 7, 8, 9, 10, 5, 7];
  {
    const k = STAR_KINDS.find(q => q.id === s.kind), t = h(i, 11), dim = k.sun < 1;
    const g = dim ? [[118 + t * 40, 84, 70], [134 + t * 40, 98, 80], [180, 150, 130]] : k.sun > 1.3 ? [[96, 150, 150 + t * 40], [110, 166, 170], [190, 214, 220]] : [[96 + t * 80, 132 - t * 10, 64 + t * 30], [116 + t * 70, 146 - t * 6, 80 + t * 24], [200, 190, 150]];
    const trees = dim ? ['#3a1f28', '#5a2a3a', '#8a3a5a'] : k.sun > 1.3 ? ['#1d3a5a', '#2d5a88', '#7fb0e0'] : t > 0.5 ? ['#5a4a1e', '#7a6a2a', '#c6a64a'] : ['#1e4a3a', '#2a6a52', '#4aa686'];
    const sp = SPECIAL[Math.floor(h(i, 12) * SPECIAL.length)];
    const col = `rgb(${g[1].map(v => Math.round(v)).join(',')})`;
    PLANET[s.id] = { id: s.id, name: s.name + ' Prime', color: col, r: 6 + Math.round(t * 6), orbit: 0, star: s.id, ground: g.map(c => c.map(Math.round)), trees, ores: [1, 2, 3, 4, sp, 1, 2, sp],
      about: `The one world worth landing on around ${s.name}, a ${k.name.toLowerCase()} ${starDistText(s)}. ${k.sun < 1 ? 'Dim light: solar panels give ' + Math.round(k.sun * 100) + '%.' : k.sun > 1 ? 'Fierce light: solar panels give ' + Math.round(k.sun * 100) + '%.' : 'Light like home.'} Its special ore: ${ITEMS[ORE[sp]] ? ITEMS[ORE[sp]].name.toLowerCase() : "none"}.` };
    RIVAL_NAMES[s.id] = ['the ' + people, color];
  }
}
function starDistText(s) { return `${Math.hypot(s.x, s.y).toFixed(1)} light-years from home`; }
function starKind(s) { return STAR_KINDS.find(k => k.id === s.kind); }
// which star a world circles: the home system's planets all circle the Hearth
function starOf(wid) { const p = PLANET[wid], sid = p && p.star; if (sid && STAR[sid]) return STAR[sid]; return STAR[wid] && !STAR[wid].home ? STAR[wid] : STAR.home; }
function starSun(wid) { const s = starOf(wid); return starKind(s).sun * starLight(s.id); }
const lyBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- the whole galaxy ----------
// Tens of thousands of stars in a four-armed spiral 2,800 light-years across, with the Hearth out on an arm.
// Only the 55 stars near home are listed up front. Every other star belongs to a 5 light-year cell of
// the sky and is made from that cell's numbers whenever something looks at it: the same in every game,
// and nothing is kept for a star nobody has touched. Its id names its cell (g<column>_<row>).
const GAL = { R: 1400, cell: 5, core: 46, home: 0.0095, arms: 4, wind: 5.2 };
GAL.hx = GAL.R * 0.62 * Math.cos(Math.PI / 2 + 0.62 * GAL.wind); GAL.hy = GAL.R * 0.62 * Math.sin(Math.PI / 2 + 0.62 * GAL.wind);
GAL.cx = -GAL.hx; GAL.cy = -GAL.hy; // the galactic centre, in light-years from home
// star density by distance from the centre (0..1 of the radius) and angle off the nearest arm
function galRaw(rn, d) {
  if (rn > 1.08) return 0;
  const edge = rn > 0.95 ? (1.08 - rn) / 0.13 : 1;
  return (Math.exp(-rn * 1.6) * (0.45 + Math.exp(-((d / 0.2) ** 2))) + 2.5 * Math.exp(-((rn / 0.1) ** 2))) * edge;
}
GAL.norm = GAL.home / galRaw(0.62, 0);
function galDensity(x, y) { // stars per square light-year
  const qx = x + GAL.hx, qy = y + GAL.hy, rn = Math.hypot(qx, qy) / GAL.R, Q = Math.PI * 2 / GAL.arms;
  let ph = Math.atan2(qy, qx) - rn * GAL.wind; ph = ((ph % Q) + Q) % Q;
  return GAL.norm * galRaw(rn, Math.min(ph, Q - ph));
}
const FAR_SY = ['ka', 'th', 'or', 'vel', 'ish', 'mon', 'ra', 'eth', 'ul', 'pry', 'zan', 'oc', 'ne', 'du', 'sar', 'il', 'quen', 'yo', 'ast', 'em', 'bri', 'cor', 'ha', 'lix', 'mu', 'tor'];
const FAR_NUM = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'IX'];
const FAR_PAL = ['#d65a8a', '#5ad6a0', '#d6c15a', '#5a8ad6', '#d6895a', '#a05ad6', '#5ac8d6', '#c6d65a', '#d65a5a', '#8ad65a', '#e08ac0', '#8ae0d0'];
// the star in one cell of the sky, or null: at most one, kept 1.3 ly from the cell's edges so stars never crowd
function cellStar(ci, cj) {
  const C = GAL.cell, p = Math.min(0.92, galDensity(ci * C + C / 2, cj * C + C / 2) * C * C);
  if (!(p > 0) || hash2(ci, cj, 9001) >= p) return null;
  const x = ci * C + 1.3 + hash2(ci, cj, 9002) * (C - 2.6), y = cj * C + 1.3 + hash2(ci, cj, 9003) * (C - 2.6);
  if (Math.hypot(x, y) < GAL.core) return null; // the near stars are listed by hand
  let u = hash2(ci, cj, 9004), kind = STAR_KINDS[0];
  for (const k of STAR_KINDS) { if (u < k.odds) { kind = k; break; } u -= k.odds; }
  const sy = k => FAR_SY[Math.floor(hash2(ci, cj, k) * FAR_SY.length)];
  let nm = sy(9005) + sy(9006) + (hash2(ci, cj, 9007) < 0.4 ? sy(9008) : '');
  nm = nm[0].toUpperCase() + nm.slice(1) + (hash2(ci, cj, 9009) < 0.3 ? ' ' + FAR_NUM[Math.floor(hash2(ci, cj, 9010) * FAR_NUM.length)] : '');
  return { id: `g${ci}_${cj}`, name: nm, kind: kind.id, x: +x.toFixed(2), y: +y.toFixed(2), rage: Math.min(3, Math.floor(hash2(ci, cj, 9011) * 4)), far: true };
}
// cells already looked at, for the map; a known star always comes back as the same object
const CELLS = new Map();
function cellAt(ci, cj) {
  const key = (ci + 2048) * 4096 + (cj + 2048);
  let s = CELLS.get(key);
  if (s === undefined) { if (CELLS.size > 300000) CELLS.clear(); s = cellStar(ci, cj); if (s && STAR_REG[s.id]) s = STAR_REG[s.id]; CELLS.set(key, s); }
  return s;
}
// make a far star known by its id: its world and its people, so it can be settled, visited and saved
function knowStar(id) {
  if (id in STAR_REG) return STAR_REG[id];
  const m = /^g(-?\d+)_(-?\d+)$/.exec(id); if (!m) return undefined;
  const s = cellAt(+m[1], +m[2]); if (!s) return undefined;
  STAR_REG[id] = s;
  const sy = k => FAR_SY[Math.floor(hash2(+m[1], +m[2], k) * FAR_SY.length)], ppl = sy(9012) + sy(9013) + 'i';
  starWorld(s, (hash2(+m[1], +m[2], 9014) * 1e6) | 0, ppl[0].toUpperCase() + ppl.slice(1), FAR_PAL[Math.floor(hash2(+m[1], +m[2], 9015) * FAR_PAL.length)]);
  for (const f of STAR_HOOKS) f(s);
  return s;
}
// every star within r light-years of x,y
function starsNear(x, y, r, out = []) {
  for (const s of STARS) if (Math.hypot(s.x - x, s.y - y) <= r) out.push(s);
  if (Math.hypot(x, y) + r < GAL.core - 2) return out; // inside the near bubble
  const C = GAL.cell, i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((y - r) / C), j1 = Math.floor((y + r) / C);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const s = cellAt(i, j); if (s && Math.hypot(s.x - x, s.y - y) <= r) out.push(s); }
  return out;
}
// every star whose cell lies in a box, for the map (far stars only when asked)
function starsInBox(x0, y0, x1, y1, fn) {
  const C = GAL.cell;
  for (let j = Math.floor(y0 / C); j <= Math.floor(y1 / C); j++) for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) { const s = cellAt(i, j); if (s) fn(s); }
}
// every star in the galaxy, counted once when first asked (about 30 ms: every cell of the disk)
function galaxyStarCount() {
  if (GAL.count) return GAL.count;
  const C = GAL.cell, R = GAL.R * 1.1; let n = STARS.length;
  for (let j = Math.floor((GAL.cy - R) / C); j <= Math.floor((GAL.cy + R) / C); j++) for (let i = Math.floor((GAL.cx - R) / C); i <= Math.floor((GAL.cx + R) / C); i++) if (cellStar(i, j)) n++;
  return (GAL.count = n);
}

// ---------- settled stars ----------
// galaxy time: the game clock, plus any centuries the demo skips ahead on the galaxy map alone
function gT() { return G.time + ((G.galaxy && G.galaxy.skip) || 0); }
function galOut() { const g = G.galaxy; return g ? g.out || (g.out = {}) : {}; }
// a star is settled once a seed has landed there (an outpost), or it has a world you have stood on
function settled(sid) { return sid === 'home' || !!(G.galaxy && G.galaxy.out && G.galaxy.out[sid]) || !!worldOf(sid); }
// settled stars on a 12 light-year grid, so "the nearest settled star" stays quick with thousands of them
let SETIDX = null;
function settledIndex() {
  const g = G.galaxy || {};
  if (SETIDX && SETIDX.g === g && SETIDX.ver === (g.ver || 0) && SETIDX.nw === G.worlds.length) return SETIDX;
  const grid = new Map(), list = [], seen = new Set(), C = GALAXY.reach;
  const add = s => { if (!s || seen.has(s.id)) return; seen.add(s.id); list.push(s); const k = Math.floor(s.x / C) + ',' + Math.floor(s.y / C); (grid.get(k) || grid.set(k, []).get(k)).push(s); };
  add(STAR.home);
  for (const s of STARS) if (!s.home && worldOf(s.id)) add(s);
  for (const w of G.worlds) if (STAR_REG[w.id] || /^g-?\d/.test(w.id)) add(STAR[w.id]);
  for (const sid in (g.out || {})) add(STAR[sid]);
  return (SETIDX = { g, ver: g.ver || 0, nw: G.worlds.length, grid, list, C });
}
function settledStars() { return settledIndex().list; }
// the nearest settled star a seed ship could leave from, and how far
function nearestSettled(s) {
  const I = settledIndex(), C = I.C, ci = Math.floor(s.x / C), cj = Math.floor(s.y / C);
  let best = null, bd = 1e9;
  for (let k = 0; k < 400; k++) {
    if (best && (k - 1) * C > bd) break;
    for (let j = cj - k; j <= cj + k; j++) for (let i = ci - k; i <= ci + k; i += (j === cj - k || j === cj + k || !k) ? 1 : 2 * k) { // the ring of cells k out
      const L = I.grid.get(i + ',' + j); if (L) for (const o of L) if (o.id !== s.id) { const d = lyBetween(o, s); if (d < bd) { bd = d; best = o; } }
    }
  }
  return [best, bd];
}
function seedTargets(fromSid, taken, reach = GALAXY.reach) {
  const f = STAR[fromSid] || STAR.home;
  taken = taken || new Set(G.galaxy.fleets.map(q => q.to));
  return starsNear(f.x, f.y, reach).filter(s => !settled(s.id) && !taken.has(s.id)).sort((a, b) => lyBetween(f, a) - lyBetween(f, b));
}
// how far a sphere around this star has come: home uses the full sphere rules
function starSphere(sid) { return sid === 'home' ? sphereDone() : Math.min(1, ((G.galaxy && G.galaxy.spheres[sid]) || 0) / GALAXY.starSphere); }
const GWATTS = { t: -1, g: null, w: 0 };
function galaxyWatts() {
  if (!G.galaxy) return 0;
  if (GWATTS.t === G.time && GWATTS.g === G.galaxy) return GWATTS.w;
  let w = 0; for (const sid in G.galaxy.spheres) w += Math.pow(starSphere(sid), 6) * starKind(STAR[sid]).lum * SUN_W * starLight(sid);
  GWATTS.t = G.time; GWATTS.g = G.galaxy; GWATTS.w = w; return w;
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
  G.galaxy.fleets.push({ from: from.id, to: sid, t0: gT(), eta: gT() + d * GALAXY.lyTime, ly: +d.toFixed(2) });
  G.events.push({ type: 'seedaway', id: sid, years: Math.round(d * 10) });
  return '';
}
// what a seed unpacks into: a whole starter factory, with drones to build it
const SEED_KIT = { 'electric-drill': 12, 'solar-panel': 40, 'battery-bank': 8, 'assembler-2': 6, 'electric-furnace': 8, 'inserter': 40, 'fast-inserter': 20,
  'belt': 300, 'pole': 50, 'iron-chest': 10, 'drone-dock': 2, 'drone': 40, 'lab': 4, 'rocket-silo': 1, 'iron-plate': 400, 'copper-plate': 300, 'steel-plate': 200, 'processor': 100 };
// Wildseeds: a settled star roots, then builds seed ships of its own and sends them to the nearest free stars
// in reach. The frontier grows by itself, star to star, and the galaxy fills over hours of play.
const WILD = { reach: 20, root: 180, every: 90, max: 6, swarm: 1000 / 2400, hostile: 0.35 };
// a seed lands: the star is settled at once, as an outpost; its base unfolds when someone goes to look
function settle(sid, wild) {
  const g = G.galaxy, out = galOut();
  if (settled(sid)) return worldOf(sid) || null;
  if (!STAR[sid]) return null;
  out[sid] = { t: gT(), sent: 0, next: gT() + WILD.root }; if (wild) out[sid].wild = 1;
  g.ver = (g.ver || 0) + 1; g.nOut = (g.nOut || 0) + 1;
  bump(G.stats, 'seeded');
  if (!wild) G.events.push({ type: 'seeded', id: sid });
  else if ([10, 100, 1000, 5000, 10000, 20000].includes(g.nOut)) G.events.push({ type: 'wildmark', n: g.nOut });
  return null;
}
// the base at a settled star: made the first time anyone lands there, from the seed's starter kit
function materialize(sid) {
  let w = worldOf(sid); if (w) return w;
  if (!STAR[sid] || !settled(sid)) return null;
  w = makeWorld(sid, seedFor(sid)); const P = w.layers[0], [x, y] = landingSite(P); w.land = { x, y };
  const hub = P.place('colony-hub', x, y, 0); for (const k in SEED_KIT) invAdd(hub.inv, k, SEED_KIT[k]);
  G.galaxy.ver = (G.galaxy.ver || 0) + 1;
  return w;
}
function tickGalaxy() {
  const g = G.galaxy; if (!g) return;
  const now = gT();
  for (const f of g.fleets) if (now >= f.eta && !f.done) { f.done = true; seedLands(f); }
  if (g.fleets.some(f => f.done)) g.fleets = g.fleets.filter(f => !f.done);
  if (((G.time * 60) | 0) % 60 === 0) tickGalaxySecond(1);
  tickMega(); // megaprojects.js: the aeons of the Heat Death age
}
// a wild seed can be shot down by people far ahead of it; the player's own seed ships always land
function seedLands(f) {
  const g = G.galaxy, s = STAR[f.to];
  if (f.wild && s && s.rage >= 3 && hash2(seedFor(f.to) & 0xffff, Math.floor(f.t0), 7707) < WILD.hostile) {
    g.lost = (g.lost || 0) + 1;
    if (g.lost === 1 || g.lost % 50 === 0) G.events.push({ type: 'seedlost', id: f.to, n: g.lost });
    return;
  }
  settle(f.to, f.wild);
}
const DONESET = new WeakMap();
// once a galaxy second: wild seeds leave, wild swarms grow, finished spheres are counted
function tickGalaxySecond(dt) {
  const g = G.galaxy, out = galOut(), now = gT();
  if (G.tech.done.wildseeds) {
    if (!out.home) { out.home = { t: now, sent: 0, next: now + 30 }; g.ver = (g.ver || 0) + 1; }
    for (const w of G.worlds) if (STAR_REG[w.id] && !out[w.id]) { out[w.id] = { t: now, sent: 0, next: now + WILD.root }; g.ver = (g.ver || 0) + 1; }
    let taken = null;
    for (const sid in out) {
      const o = out[sid]; if (o.sent >= WILD.max || o.next > now) continue;
      if (!taken) taken = new Set(g.fleets.map(f => f.to));
      const t = seedTargets(sid, taken, WILD.reach)[0];
      if (!t) { // everything in reach is settled (rest), or only spoken for by seeds in flight (look again later)
        if (taken.size && seedTargets(sid, new Set(), WILD.reach).length) o.next = now + WILD.every; else o.sent = WILD.max;
        continue;
      }
      const from = STAR[sid], ly = lyBetween(from, t);
      g.fleets.push({ from: sid, to: t.id, t0: now, eta: now + ly * GALAXY.lyTime, ly: +ly.toFixed(2), wild: 1 }); taken.add(t.id);
      o.sent++; o.next = now + WILD.every;
    }
  }
  if (G.tech.done['wild-swarms']) for (const sid in out) {
    if (sid === 'home' || starKind(STAR[sid]).lum <= 0) continue;
    const n = g.spheres[sid] || 0; if (n < GALAXY.starSphere) g.spheres[sid] = Math.min(GALAXY.starSphere, Math.round((n + WILD.swarm * dt) * 100) / 100);
  }
  // spheres around other stars: the first finished one opens the next age's door a crack
  let ds = DONESET.get(g); if (!ds || ds.size !== g.done.length) DONESET.set(g, ds = new Set(g.done));
  for (const sid in g.spheres) if (!ds.has(sid) && starSphere(sid) >= 1) {
    g.done.push(sid); ds.add(sid);
    if (g.done.length <= 3 || worldOf(sid)) G.events.push({ type: 'starsphere', id: sid });
  }
}
// the demo's time-lapse: run the galaxy alone (fleets, outposts, swarms) ahead by some seconds
function galaxyLeap(sec, step = 5) {
  const g = G.galaxy;
  for (let t = 0; t < sec; t += step) {
    g.skip = (g.skip || 0) + step; const now = gT();
    for (const f of g.fleets) if (now >= f.eta && !f.done) { f.done = true; seedLands(f); }
    if (g.fleets.some(f => f.done)) g.fleets = g.fleets.filter(f => !f.done);
    tickGalaxySecond(step);
  }
}
function galaxyCounts() {
  const g = G.galaxy || { fleets: [], done: [] }, out = (g && g.out) || {};
  let wild = 0; for (const f of g.fleets) if (f.wild) wild++;
  return { settled: settledStars().length, bases: settledStars().filter(s => worldOf(s.id)).length, spheres: g.done.length + (sphereDone() >= 1 ? 1 : 0), fleets: g.fleets.length, wild, lost: g.lost || 0, stars: galaxyStarCount() };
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
function fleetYears(f) { return { done: Math.max(0, (gT() - f.t0) / GALAXY.lyTime * 10), total: f.ly * 10 }; }
