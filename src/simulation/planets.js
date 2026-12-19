// ============================================================
// Planets with character. Three worlds of the home system play by rules of their own,
// so the Space Age asks for a new approach on each:
//  Ashen, a lava world: lava seas and rivers, volcanic vents that erupt and bury what stands in
//    the flow, magma taps for power, and no water at all. Cooled flows leave rich ore.
//  Nix, an ice world: frozen seas you can build on, cold that slows every machine on the surface
//    outside a heated zone (underground stays warm), and ice that cracks as the climate warms.
//  Moru, a gas giant: no ground at all. Sky decks hold the base up, but only where a lift cell
//    keeps them aloft: an unlifted deck sags and falls into the clouds with whatever stands on it.
//    Gas skimmers pull helium-3 out of the clouds, and lightning never stops for long.
// Other worlds (Ember, Velm, Gorr and the worlds of other stars) keep the ordinary rules.
// ============================================================
'use strict';

const TRAIT = {
  ashen: { kind: 'lava', name: 'Lava world', rules: [
    'No water: offshore pumps and water wheels have nothing to draw on. Magma taps set against lava give power instead.',
    'Volcanic vents erupt every few minutes. The flow buries buildings in its path unless a force field covers them.',
    'Fresh lava crusts over into black basalt in about a minute and a half, often with rich copper or iron in it.',
    'Climate damage makes eruptions come sooner and run wider. Deep taps (a shortcut) doubles a tap and doubles the eruptions.'] },
  nix: { kind: 'ice', name: 'Ice world', rules: [
    'The seas are frozen solid: you can walk and build on the ice.',
    'Cold: drills, assemblers, chemistry machines, labs and silos on the surface run at a quarter speed unless something keeps them warm. Furnaces and boilers keep themselves warm.',
    'Heat: within 10 tiles of the colony hub, 7 tiles of a powered heat coil, or 12 tiles of a reactor. Underground is always warm.',
    'Over 40% climate damage the ice thins: buildings on the frozen sea break through and are lost.'] },
  moru: { kind: 'gas', name: 'Gas giant', rules: [
    'No ground and no ore: the colony stands on a raft of sky decks. Lay more decks beside it to grow.',
    'Decks only stay up within 14 tiles of the colony hub or 10 tiles of a powered lift cell. An unlifted deck sags and falls after 45 seconds, with whatever stands on it.',
    'Gas skimmers on the deck edge pull helium-3 out of the clouds. Helium-3 makes fusion cells without lithium or deuterium.',
    'Lightning storms come whatever the climate. Lightning rods are worth their weight here.'] },
};
const HOST = {
  eruptEvery: [300, 460], // seconds between eruptions on a lava world
  eruptFirst: 200,        // seconds after landing before the first one
  eruptWarn: 45,
  cool: 80,               // seconds before fresh lava crusts over
  flowR: [3.5, 6],
  coldSpeed: 0.25,
  heat: { hub: 10, heater: 7, reactor: 12 },
  hubLift: 14,
  liftR: 10,
  sag: 45,
  thinIce: 40,
  crackEvery: 25,
  skim: 4,                // seconds per helium-3 from a skimmer at full power
  skimCap: 50,
};
const TRAIT_KIT = { ashen: { 'magma-tap': 2 }, nix: { 'heat-coil': 8 }, moru: { 'lift-cell': 2, 'sky-deck': 120, 'gas-skimmer': 1, 'lightning-rod': 4 } };
const pEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pW = w => w >= 1e6 ? (w / 1e6).toFixed(1) + ' MW' : (w / 1e3).toFixed(0) + ' kW';
function traitOf(pid) { const t = TRAIT[pid]; return t ? t.kind : null; }
const isLavaW = P => traitOf(P.id) === 'lava' && P.z === 0;
const isGasW = P => traitOf(P.id) === 'gas';
const isIceW = P => traitOf(P.id) === 'ice' && P.z === 0;
function traitState() { if (!G.traits) G.traits = EXT.traits(); return G.traits; }
EXT.traits = () => ({ erupt: {}, flows: [], veins: {}, crack: {} });

// ---------- items, buildings, recipes, research ----------
Object.assign(ITEMS, {
  'magma-tap':   { name: 'Magma tap',   stack: 10, place: 'magma-tap' },
  'heat-coil':   { name: 'Heat coil',   stack: 50, place: 'heat-coil' },
  'sky-deck':    { name: 'Sky deck',    stack: 100, tile: 'deck' },
  'lift-cell':   { name: 'Lift cell',   stack: 20, place: 'lift-cell' },
  'gas-skimmer': { name: 'Gas skimmer', stack: 10, place: 'gas-skimmer' },
  'helium-3':    { name: 'Helium-3',    stack: 100 },
});
Object.assign(BUILD, {
  'magma-tap':   { kind: 'magma',   w: 2, h: 2, rot: true, out: 2e6, elec: true, surface: true },
  'heat-coil':   { kind: 'heater',  w: 1, h: 1, elec: true, power: 200e3 },
  'lift-cell':   { kind: 'lifter',  w: 2, h: 2, elec: true, power: 300e3, range: 10, surface: true },
  'gas-skimmer': { kind: 'skimmer', w: 2, h: 2, rot: true, elec: true, power: 500e3, surface: true },
});
RECIPES.push(
  { id: 'magma-tap',   out: { 'magma-tap': 1 },   in: { 'tungsten-plate': 10, 'steel-plate': 20, 'pipe': 10, 'circuit': 10 }, t: 5, tech: 'magma-taps' },
  { id: 'heat-coil',   out: { 'heat-coil': 1 },   in: { 'copper-cable': 20, 'steel-plate': 2, 'stone-brick': 4 }, t: 1, tech: 'heat-coils' },
  { id: 'sky-deck',    out: { 'sky-deck': 4 },    in: { 'steel-plate': 2, 'plastic': 2, 'low-density-structure': 1 }, t: 1, tech: 'sky-decks' },
  { id: 'lift-cell',   out: { 'lift-cell': 1 },   in: { 'plastic': 20, 'steel-plate': 10, 'helium-3': 5, 'electric-engine': 2 }, t: 4, tech: 'sky-decks' },
  { id: 'gas-skimmer', out: { 'gas-skimmer': 1 }, in: { 'steel-plate': 20, 'processor': 10, 'electric-engine': 4, 'pipe': 10 }, t: 6, tech: 'sky-decks' },
  { id: 'helium-fusion-cell', name: 'Fusion cells from helium-3', out: { 'fusion-cell': 2 }, in: { 'helium-3': 3, 'processor': 1 }, t: 8, tech: 'helium-fusion' },
);
for (const r of RECIPES.slice(-6)) RECIPE[r.id] = r;
{
  const SP = { 'purple-science': 1, 'orbit-pack': 1 };
  TECHS.push(
    { id: 'magma-taps',    name: 'Magma taps',    cost: SP, units: 150, t: 10, needs: ['colonization'], launches: 4, text: 'For Ashen, the lava world: a magma tap set against lava makes 2 MW with no fuel and no smoke. Ashen has no water for steam.' },
    { id: 'heat-coils',    name: 'Heat coils',    cost: SP, units: 150, t: 10, needs: ['colonization'], launches: 4, text: 'For Nix, the ice world: a heat coil (200 kW) keeps machines within 7 tiles warm, so they run at full speed instead of a quarter.' },
    { id: 'sky-decks',     name: 'Sky decks',     cost: SP, units: 250, t: 10, needs: ['colonization'], launches: 8, text: 'For Moru, the gas giant: sky decks to build on, lift cells (300 kW) that hold decks up within 10 tiles, and gas skimmers that pull helium-3 out of the clouds.' },
    { id: 'deep-taps',     name: 'Deep taps',     cost: SP, units: 200, t: 10, needs: ['magma-taps'], launches: 8, shortcut: true, text: 'Shortcut: magma taps reach deeper and give 4 MW each, but the vents of that planet erupt twice as often, and wider.' },
    { id: 'helium-fusion', name: 'Helium-3 fusion', cost: SP, units: 400, t: 10, needs: ['sky-decks', 'cold-fusion'], launches: 16, text: 'Fusion cells from helium-3 skimmed on Moru: two cells from three helium-3 and a processor, no lithium and no deuterium.' },
  );
  for (const t of TECHS.slice(-5)) TECH[t.id] = t;
}
SHORTCUTS.push({ id: 'deep-taps', buys: 'Magma taps give 4 MW instead of 2 MW.', costs: 'The vents of that planet erupt twice as often, and each flow runs wider.', clean: ['force-fields'] });
Object.assign(DESC, {
  'magma-tap': 'Set it against lava on Ashen, the lava world: 2 MW for ever, no fuel, no smoke (4 MW with Deep taps). Lava only; on other worlds there is none.',
  'heat-coil': 'Keeps machines within 7 tiles warm on Nix, the ice world, so they run at full speed. Draws 200 kW.',
  'sky-deck': 'Moru has no ground: lay a sky deck on the clouds next to an existing deck. It stays up within 14 tiles of the colony hub or 10 of a powered lift cell, and falls after 45 seconds anywhere else.',
  'lift-cell': 'Holds up every sky deck within 10 tiles on Moru. Draws 300 kW: without power its decks start to sag.',
  'gas-skimmer': 'Place it on a deck edge on Moru, facing the clouds. Pulls one helium-3 every 4 seconds at 500 kW; inserters take it out.',
  'helium-3': 'Skimmed from the clouds of Moru. Makes lift cells, and fusion cells without lithium or deuterium.',
});
HOTBAR.push('magma-tap', 'heat-coil', 'sky-deck', 'lift-cell', 'gas-skimmer');

// ---------- terrain ----------
// called at the end of Planet.generate (surface) and generateDeep
function traitGenerate(P, R) {
  const k = traitOf(P.id); if (!k) return;
  const { W, H, seed } = P, cx = W >> 1, cy = H >> 1;
  if (k === 'lava') {
    // the seas are smaller than water would be: their shallows are basalt, only the deep basins hold lava
    for (let i = 0; i < W * H; i++) { if (P.tile[i] === T_WATER) P.tile[i] = T_DRY; else if (P.tile[i] === T_DEEP) P.tile[i] = T_WATER; }
    // lava rivers wind across the plains, broken into reaches, clear of the landing ground
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = P.idx(x, y), d = Math.hypot(x - cx, y - cy); if (d < 20) continue;
      if (Math.abs(fbm(x / 46, y / 46, seed + 501, 3)) < 0.022 && fbm(x / 24, y / 24, seed + 503, 2) > -0.15) { P.tile[i] = T_WATER; P.ore[i] = 0; P.amt[i] = 0; P.feat[i] = 0; }
      if (P.tile[i] < T_WATER && P.feat[i] === 1 && hash2(x, y, seed + 7) < 0.8) P.feat[i] = 0; // a scorched world: few trees
    }
    // a white-hot core wherever lava lies two tiles deep
    const lava = i => P.tile[i] === T_WATER || P.tile[i] === T_DEEP, core = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const i = P.idx(x, y); if (!lava(i)) continue; let all = true; for (let j = -2; j <= 2 && all; j++) for (let q = -2; q <= 2; q++) if (!lava(P.idx(x + q, y + j))) { all = false; break; } if (all) core.push(i); }
    for (const i of core) P.tile[i] = T_DEEP;
    P.vents = [];
    for (let n = 0, tries = 0; n < 4 && tries < 200; tries++) {
      const a = R() * Math.PI * 2, d = 26 + R() * 40, vx = Math.round(cx + Math.cos(a) * d), vy = Math.round(cy + Math.sin(a) * d);
      if (vx < 12 || vy < 12 || vx > W - 12 || vy > H - 12 || P.vents.some(([x, y]) => Math.hypot(x - vx, y - vy) < 24)) continue;
      P.blob(vx, vy, 6, (i, dd) => { if (P.tile[i] < T_WATER) P.tile[i] = T_DRY; P.feat[i] = 0; if (dd < 0.75) { P.ore[i] = 0; P.amt[i] = 0; } });
      P.blob(vx, vy, 2.2, (i) => { P.tile[i] = T_DEEP; P.ore[i] = 0; P.amt[i] = 0; });
      P.vents.push([vx, vy]); n++;
    }
  } else if (k === 'ice') {
    // the seas freeze into sheets you can build on; only the deepest water stays open
    P.sheet = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = P.idx(x, y), t = P.tile[i];
      if (t === T_WATER || (t === T_DEEP && fbm(x / 9, y / 9, seed + 601, 2) < 0.2)) { P.tile[i] = T_SAND; P.sheet[i] = 1; }
    }
  } else if (k === 'gas') {
    P.tile.fill(T_DEEP); P.ore.fill(0); P.amt.fill(0); P.feat.fill(0);
    P.anchor = new Uint8Array(W * H);
    // the colony's raft at the middle, and the old raft-town of the people who live here
    P.blob(cx, cy, 11, (i) => { P.tile[i] = T_FLOOR; });
    const a = R() * Math.PI * 2, rx = Math.round(cx + Math.cos(a) * 78), ry = Math.round(cy + Math.sin(a) * 78);
    P.blob(rx + 2, ry + 2, 13, (i) => { P.tile[i] = T_FLOOR; P.anchor[i] = 1; });
    P.rivalAt = [rx, ry];
    // a few drifting wrecks of older rafts, held up by their own old lift
    for (let n = 0; n < 5; n++) { const b = R() * Math.PI * 2, d = 30 + R() * 40, wx = Math.round(cx + Math.cos(b) * d), wy = Math.round(cy + Math.sin(b) * d); if (Math.hypot(wx - rx, wy - ry) < 24) continue; P.blob(wx, wy, 2 + R() * 2, (i) => { P.tile[i] = T_FLOOR; P.anchor[i] = 1; }); }
  }
}
function traitGenerateDeep(P) { if (isGasW(P)) { P.tile.fill(T_ROCK); P.ore.fill(0); P.amt.fill(0); } }

// ---------- placing ----------
const frontTiles = (x, y, w, h, dir) => { const r = []; const [dx, dy] = DIRS[dir]; if (dx) for (let j = 0; j < h; j++) r.push([dx > 0 ? x + w : x - 1, y + j]); else for (let i = 0; i < w; i++) r.push([x + i, dy > 0 ? y + h : y - 1]); return r; };
function isLavaTile(P, x, y) { return isLavaW(P) && P.isWater(x, y); }
function isCloudTile(P, x, y) { return isGasW(P) && P.z === 0 && P.inb(x, y) && P.tile[P.idx(x, y)] === T_DEEP; }
// false when this world's rules forbid the placement
function traitCanPlace(P, type, x, y, dir) {
  const b = BUILD[type];
  if (isGasW(P) && b.link) return false; // no ground below the clouds
  if (isLavaW(P) && (b.kind === 'pump' || b.kind === 'wheel')) return false; // lava, not water
  if (b.kind === 'magma') { const [w, h] = P.dims(type, dir); return frontTiles(x, y, w, h, dir).some(([tx, ty]) => isLavaTile(P, tx, ty)); }
  if (b.kind === 'skimmer') { const [w, h] = P.dims(type, dir); return frontTiles(x, y, w, h, dir).some(([tx, ty]) => isCloudTile(P, tx, ty)); }
  return true;
}
function placeRule(type) { // a line for the tooltip when a placement fails
  const b = BUILD[type]; if (!b) return '';
  if (b.kind === 'pump' || b.kind === 'wheel') return 'Put it on land next to water.';
  if (b.kind === 'magma') return 'Face it against lava on Ashen.';
  if (b.kind === 'skimmer') return 'Put it on a deck edge on Moru, facing the clouds.';
  return '';
}
// tiles items: landfill on sinkholes and water (or lava), sky decks on the clouds of a gas giant
function tileItemCheck(P, item, x, y) {
  if (item === 'hull-plate' || P.plat) return item === 'hull-plate' ? tileWhy(P, item, x, y) : 'only hull plates go round a platform deck'; // orbital platforms (platform.js)
  const k = P.inb(x, y) ? P.tile[P.idx(x, y)] : -1;
  if (ITEMS[item].tile === 'deck') {
    if (!isGasW(P) || P.z !== 0) return 'sky decks are for gas giants: there is ground here';
    if (k !== T_DEEP) return 'a sky deck goes on open cloud';
    if (!DIRS.some(([dx, dy]) => P.inb(x + dx, y + dy) && P.tile[P.idx(x + dx, y + dy)] === T_FLOOR)) return 'a sky deck must join an existing deck';
    return '';
  }
  if (isGasW(P)) return 'landfill falls straight through the clouds: lay sky decks';
  return P.z === 0 && (k === T_PIT || k === T_WATER || k === T_DEEP) ? '' : 'landfill goes on sinkholes or water at the surface';
}
function tileItemApply(P, item, x, y) {
  if (item === 'hull-plate') return tileLay(P, item, x, y);
  const k = P.idx(x, y);
  P.tile[k] = ITEMS[item].tile === 'deck' ? T_FLOOR : isLavaW(P) ? T_DRY : T_GRASS;
  if (P.sag) P.sag[k] = 0;
  P.changed.add(k); if (P.col) setTileCol(P, k); P.dirty = true;
}

// ---------- rivals on a gas giant live on rafts of their own ----------
function rivalTileOK(P, k) { if (typeof ruinTile === 'function' && ruinTile(P, k)) return false; // they build round the ruins
  if (isGasW(P)) return P.tile[k] === T_FLOOR || P.tile[k] === T_DEEP; return !SOLID[P.tile[k]] && P.tile[k] < T_WATER; }
function rivalTilePrep(P, x, y, w, h) {
  if (!isGasW(P)) return;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (P.inb(x + i, y + j)) { const k = P.idx(x + i, y + j); if (P.tile[k] === T_DEEP) { P.tile[k] = T_FLOOR; P.changed.add(k); if (P.col) setTileCol(P, k); } if (P.anchor) P.anchor[k] = 1; }
}

// ---------- machines: magma taps, heat coils, lift cells, skimmers ----------
function magmaOut(e, w) { return BUILD[e.type].out * (shortcutOn('deep-taps', w) ? 2 : 1); }
function tickTraitMachines(P, w, sat, want) {
  for (const e of P.ents.values()) {
    const b = BUILD[e.type];
    if (e.k === 'heater' || e.k === 'lifter') { want(e, b.power); const f = sat(e); e.on = f >= 0.5; e.status = e.on ? 'working' : 'nopower'; }
    else if (e.k === 'skimmer') {
      if (!e.inv) e.inv = {};
      const full = (e.inv['helium-3'] || 0) >= HOST.skimCap;
      if (full) { e.status = 'skimfull'; e.working = false; continue; }
      want(e, b.power); const f = sat(e); e.working = f > 0;
      e.status = f > 0 ? 'working' : 'nopower';
      e.prog = (e.prog || 0) + TICK * f / HOST.skim;
      if (e.prog >= 1) { e.prog -= 1; invAdd(e.inv, 'helium-3', 1); bump(G.stats, 'helium3'); flowMade('helium-3'); }
    } else if (e.k === 'magma') e.status = e.net >= 0 ? 'working' : 'nopole';
  }
}

// ---------- the cold of an ice world (applied with the booster pass) ----------
const COLD_KINDS = ['assembler', 'chem', 'lab', 'drill', 'silo'];
function heatSources(P) {
  const r = [];
  for (const e of P.ents.values()) {
    if (e.k === 'hub') r.push([e, HOST.heat.hub]);
    else if (e.k === 'heater' && e.on) r.push([e, HOST.heat.heater]);
    else if (e.k === 'reactor' && e.load > 0) r.push([e, HOST.heat.reactor]);
  }
  return r;
}
function warmAt(src, x, y) { return src.some(([s, R]) => Math.hypot(s.x + s.w / 2 - x, s.y + s.h / 2 - y) <= R); }
function traitBoosts(P) {
  if (!isIceW(P)) return;
  const src = heatSources(P);
  for (const e of P.ents.values()) {
    e.cold = false;
    if (!COLD_KINDS.includes(e.k) || isRivalEnt(e)) continue;
    if (warmAt(src, e.x + e.w / 2, e.y + e.h / 2)) continue;
    e.cold = true;
    const b = e.boost || (e.boost = { speed: 0, power: 0, prod: 0 });
    b.speed = (1 + b.speed) * HOST.coldSpeed - 1;
  }
}

// ---------- once a tick, per world ----------
function tickTraits(w) {
  const k = traitOf(w.id); if (!k || w.gone) return;
  const P = w.layers[0], st = traitState();
  if (k === 'lava') tickEruptions(w, P, st);
  else if (k === 'ice') tickThinIce(w, P, st);
  else if (k === 'gas' && ((G.time * 60) | 0) % 60 === 0) tickDecks(w, P);
}
function tickEruptions(w, P, st) {
  if (!P.vents || !P.vents.length) return;
  const E = st.erupt[w.id] || (st.erupt[w.id] = { next: G.time + HOST.eruptFirst, warned: false, vent: 0 });
  // fresh flows crust over into basalt, often with ore in it
  for (let i = st.flows.length - 1; i >= 0; i--) {
    const f = st.flows[i]; if (f.w !== w.id || G.time - f.t < HOST.cool) continue;
    const veins = st.veins[w.id] || (st.veins[w.id] = []);
    for (const t of f.tiles) {
      if (P.tile[t] !== T_WATER) continue;
      P.tile[t] = T_DRY; P.changed.add(t); if (P.col) setTileCol(P, t);
      const h = hash2(t, f.t | 0, 77);
      if (h < 0.35) { P.ore[t] = h < 0.25 ? 2 : 1; P.amt[t] = Math.round(1500 + hash2(t, 3, 78) * 2500); veins.push([t, P.ore[t]]); }
    }
    P.shore = null; P.dirty = true; st.flows.splice(i, 1);
    G.events.push({ type: 'cooled', w: w.id });
  }
  const deep = shortcutOn('deep-taps', w);
  if (!E.warned && G.time >= E.next - HOST.eruptWarn) { E.warned = true; E.vent = Math.floor(Math.random() * P.vents.length); const [vx, vy] = P.vents[E.vent]; G.events.push({ type: 'eruptwarn', w: w.id, x: vx, y: vy }); }
  if (G.time >= E.next) {
    erupt(w, P, E.vent || 0, deep);
    const c = climateOf(w), base = HOST.eruptEvery[0] + Math.random() * (HOST.eruptEvery[1] - HOST.eruptEvery[0]);
    E.next = G.time + base * (1 - c / 200) / (deep ? 2 : 1); E.warned = false;
  }
}
function erupt(w, P, vi, deep, opts = {}) {
  const st = traitState(), [vx, vy] = P.vents[vi % P.vents.length], c = climateOf(w);
  const a = opts.angle !== undefined ? opts.angle : Math.random() * Math.PI * 2;
  const r = opts.r || (HOST.flowR[0] + Math.random() * (HOST.flowR[1] - HOST.flowR[0]) + c / 25) * (deep ? 1.35 : 1);
  const fx = vx + Math.cos(a) * r * 0.9, fy = vy + Math.sin(a) * r * 0.9;
  const fields = fieldsOn(P), tiles = [];
  for (let y = Math.floor(fy - r - 2); y <= fy + r + 2; y++) for (let x = Math.floor(fx - r - 2); x <= fx + r + 2; x++) {
    if (!P.inb(x, y)) continue;
    // a tongue of lava: wide near the vent, tapering down the slope
    const along = ((x - vx) * Math.cos(a) + (y - vy) * Math.sin(a)), side = Math.abs(-(x - vx) * Math.sin(a) + (y - vy) * Math.cos(a));
    const width = r * 0.75 * (1 - Math.max(0, along) / (r * 2.2)) + vnoise(x / 2.5, y / 2.5, 31) * 1.2;
    if (along < -1.5 || along > r * 2.1 || side > width) continue;
    const t = P.idx(x, y); if (P.tile[t] === T_WATER || P.tile[t] === T_DEEP) continue;
    if (shielded(fields, x + 0.5, y + 0.5)) continue;
    tiles.push(t);
  }
  let lost = 0;
  const hit = new Set();
  for (const t of tiles) { const id = P.grid[t]; if (id) hit.add(id - 1); }
  for (const id of hit) { const e = P.ents.get(id); if (e && stormDestroy(P, e, 'lava')) lost++; }
  for (const t of tiles) { P.tile[t] = T_WATER; P.feat[t] = 0; P.ore[t] = 0; P.amt[t] = 0; P.changed.add(t); if (P.col) setTileCol(P, t); }
  P.shore = null; P.dirty = true; World.dirty = true;
  st.flows.push({ w: w.id, tiles, t: G.time });
  climateAdd(w, 0.5, 'nature');
  bump(G.stats, 'eruptions');
  G.events.push({ type: 'erupt', w: w.id, x: vx + 0.5, y: vy + 0.5, lost, n: tiles.length });
  return { lost, tiles: tiles.length };
}
function tickThinIce(w, P, st) {
  if (climateOf(w) < HOST.thinIce || !P.sheet) return;
  const t = st.crack[w.id] || 0; if (G.time - t < HOST.crackEvery * (1 - (climateOf(w) - HOST.thinIce) / 120)) return;
  st.crack[w.id] = G.time;
  const on = [...P.ents.values()].filter(e => !isRivalEnt(e) && onSheet(P, e));
  if (!on.length) return;
  breakIce(w, P, on[(Math.random() * on.length) | 0]);
}
function onSheet(P, e) { for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) if (P.sheet[P.idx(e.x + i, e.y + j)] && P.tile[P.idx(e.x + i, e.y + j)] === T_SAND) return true; return false; }
function breakIce(w, P, e) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  stormDestroy(P, e, 'ice');
  for (let j = -1; j <= e.h; j++) for (let i = -1; i <= e.w; i++) { const x = e.x + i, y = e.y + j; if (!P.inb(x, y)) continue; const k = P.idx(x, y); if (P.sheet[k] && P.tile[k] === T_SAND && !P.grid[k] && (i >= 0 && j >= 0 && i < e.w && j < e.h || hash2(x, y, G.time | 0) < 0.5)) { P.tile[k] = T_DEEP; P.changed.add(k); if (P.col) setTileCol(P, k); } }
  P.shore = null; P.dirty = true;
  G.events.push({ type: 'thinice', w: w.id, x: cx, y: cy, item: e.type });
}
// gas giant: which decks are held up, and the slow fall of the rest
function liftedMap(P) {
  const N = P.W * P.H, up = new Uint8Array(N);
  const mark = (cx, cy, R) => { for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(P.H - 1, Math.ceil(cy + R)); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(P.W - 1, Math.ceil(cx + R)); x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= R) up[y * P.W + x] = 1; };
  for (const e of P.ents.values()) { if (e.k === 'hub') mark(e.x + e.w / 2, e.y + e.h / 2, HOST.hubLift); else if (e.k === 'lifter' && e.on) mark(e.x + e.w / 2, e.y + e.h / 2, BUILD[e.type].range); }
  return up;
}
function tickDecks(w, P) {
  const N = P.W * P.H; if (!P.sag) P.sag = new Float32Array(N);
  const up = liftedMap(P); let sagging = 0, fell = 0, lost = 0;
  for (let k = 0; k < N; k++) {
    if (P.tile[k] !== T_FLOOR) continue;
    if (up[k] || (P.anchor && P.anchor[k])) { P.sag[k] = 0; continue; }
    P.sag[k] += 1; sagging++;
    if (P.sag[k] >= HOST.sag) {
      const id = P.grid[k]; if (id) { const e = P.ents.get(id - 1); if (e && stormDestroy(P, e, 'fall')) lost++; }
      P.tile[k] = T_DEEP; P.sag[k] = 0; P.changed.add(k); if (P.col) setTileCol(P, k); fell++;
    }
  }
  P.sagging = sagging;
  if (fell) { P.dirty = true; G.events.push({ type: 'deckfall', w: w.id, n: fell, lost }); }
  const E = w.sagWarn || 0;
  if (sagging && G.time - E > 30) { w.sagWarn = G.time; G.events.push({ type: 'sagwarn', w: w.id, n: sagging }); }
}
// after a load: ore that cooled flows left behind
function traitsLoadWorld(w) {
  const st = traitState(), v = st.veins[w.id]; if (!v) return;
  const P = w.layers[0]; for (const [k, o] of v) if (P.amt[k] > 0) P.ore[k] = o;
}

// ---------- drawing ----------
const SEA_LOOK = {
  lava: { wet: 'rgba(40,18,10,.85)', fill: 'rgba(222,86,24,.95)', edge: 'rgba(255,170,60,.6)', deep: 'rgba(255,200,70,.55)', deepEdge: 'rgba(255,220,120,.35)', foam: [60, 28, 18] },
};
function shoreLook(P) { const k = traitOf(P.id); return k && SEA_LOOK[k]; }
// over the ground, under the buildings
function drawTraitGround(c, P, x0, y0, x1, y1, ox, oy, S, time) {
  const k = P.z === 0 && traitOf(P.id); if (!k) return;
  if (k === 'lava') {
    // the crust cracks and glows; bright veins crawl across every pool
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * P.W + x, t = P.tile[i]; if (t !== T_WATER && t !== T_DEEP) continue;
      const h = hash2(x, y, 5), p = Math.sin(time * 1.2 + h * 12 + x * 0.4 + y * 0.3) * 0.5 + 0.5;
      if (h > 0.7) { c.fillStyle = `rgba(255,${200 + (p * 50) | 0},110,${(0.1 + p * 0.25).toFixed(3)})`; c.beginPath(); c.ellipse(ox + (x + hash2(x, y, 9)) * S, oy + (y + hash2(x, y, 10)) * S, S * (0.4 + h * 0.4), S * 0.25, h * 6, 0, 7); c.fill(); }
      if (h < 0.45 && S > 10) { c.strokeStyle = `rgba(60,20,10,${(0.35 + (1 - p) * 0.3).toFixed(3)})`; c.lineWidth = Math.max(1, S * 0.05); c.beginPath(); c.moveTo(ox + (x + h) * S, oy + (y + hash2(x, y, 6)) * S); c.lineTo(ox + (x + hash2(x, y, 8)) * S, oy + (y + 1 - h) * S); c.stroke(); }
    }
    // fresh flows still steam and glow brighter than the old seas
    const st = traitState();
    for (const f of st.flows) if (f.w === P.id) { const age = Math.min(1, (G.time - f.t) / HOST.cool), path = new Path2D(); for (const t of f.tiles) { const x = t % P.W, y = (t / P.W) | 0; if (x < x0 || x > x1 || y < y0 || y > y1 || P.tile[t] !== T_WATER) continue; path.rect(ox + x * S, oy + y * S, S + 0.5, S + 0.5); } c.fillStyle = `rgba(255,225,130,${(0.32 * (1 - age)).toFixed(3)})`; c.fill(path); }
    // the vents: dark cones with a glowing throat
    for (const [vx, vy] of P.vents || []) {
      if (vx < x0 - 6 || vx > x1 + 6 || vy < y0 - 6 || vy > y1 + 6) continue;
      const cx = ox + (vx + 0.5) * S, cy = oy + (vy + 0.5) * S, E = traitState().erupt[P.id], warn = E && E.warned && P.vents[E.vent] && P.vents[E.vent][0] === vx && P.vents[E.vent][1] === vy;
      const g = c.createRadialGradient(cx, cy, S * 1.2, cx, cy, S * 5.5); g.addColorStop(0, 'rgba(30,18,14,.75)'); g.addColorStop(1, 'rgba(30,18,14,0)');
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * 5.5, 0, 7); c.fill();
      c.strokeStyle = 'rgba(20,12,10,.6)'; c.lineWidth = Math.max(1, S * 0.12); c.beginPath(); c.arc(cx, cy, S * 2.6, 0, 7); c.stroke();
      const pulse = warn ? 0.6 + Math.sin(time * 8) * 0.4 : 0.35 + Math.sin(time * 2) * 0.15;
      glow(c, cx, cy, S * (warn ? 4 : 2.6), pulse);
      if (Math.random() < (warn ? 0.5 : 0.08)) parts.push({ x: vx + 0.5 + (Math.random() - 0.5), y: vy + 0.5, vx: (Math.random() - 0.5) * 0.6, vy: -1 - Math.random() * 1.5, r: 0.12 + Math.random() * 0.2, life: 2, max: 2, col: warn ? 'rgba(255,150,60,A)' : 'rgba(70,60,60,A)', alpha: 0.6 });
    }
  } else if (k === 'ice') {
    // frozen sea: glassy blue with cracks, and rime along the shore
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * P.W + x; if (!P.sheet || !P.sheet[i] || P.tile[i] !== T_SAND) continue;
      const h = hash2(x, y, 11);
      if (h < 0.3 && S > 12) { c.strokeStyle = 'rgba(235,248,255,.55)'; c.lineWidth = Math.max(1, S * 0.03); c.beginPath(); c.moveTo(ox + (x + h * 2) * S, oy + y * S); c.lineTo(ox + (x + hash2(x, y, 12)) * S, oy + (y + 1) * S); c.stroke(); }
      if (h > 0.85 && S > 12) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(ox + (x + 0.2) * S, oy + (y + 0.4) * S, S * 0.35, S * 0.06); }
    }
  } else if (k === 'gas') {
    // clouds drift past far below; decks get planks, rails and, if they sag, a red warning
    const sx = time * 0.6;
    c.save(); c.globalAlpha = 0.5;
    for (let n = 0; n < 40; n++) {
      const bx = (hash2(n, 1, 3) * 260 + sx * (0.5 + hash2(n, 2, 3))) % 260 - 20, by = hash2(n, 4, 3) * 220;
      if (bx < x0 - 12 || bx > x1 + 12 || by < y0 - 8 || by > y1 + 8) continue;
      const rw = (4 + hash2(n, 5, 3) * 9) * S, cx = ox + bx * S, cy = oy + by * S, g = c.createRadialGradient(cx, cy, 0, cx, cy, rw);
      g.addColorStop(0, 'rgba(255,245,255,.55)'); g.addColorStop(1, 'rgba(255,245,255,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, rw, rw * 0.45, 0, 0, 7); c.fill();
    }
    c.restore();
    const sag = P.sag;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * P.W + x; if (P.tile[i] !== T_FLOOR) continue;
      const px = ox + x * S, py = oy + y * S;
      c.fillStyle = 'rgba(40,28,18,.35)'; for (let j = 1; j < 3; j++) c.fillRect(px, py + S * j / 3, S, Math.max(1, S * 0.03));
      if (y + 1 < P.H && P.tile[i + P.W] === T_DEEP) { c.fillStyle = 'rgba(30,22,40,.45)'; c.fillRect(px, py + S, S, S * 0.35); c.fillStyle = 'rgba(200,170,110,.9)'; c.fillRect(px, py + S * 0.9, S, S * 0.1); }
      if (y > 0 && P.tile[i - P.W] === T_DEEP) { c.fillStyle = 'rgba(220,190,130,.9)'; c.fillRect(px, py, S, S * 0.08); }
      if (x > 0 && P.tile[i - 1] === T_DEEP) { c.fillStyle = 'rgba(200,170,110,.8)'; c.fillRect(px, py, S * 0.08, S); }
      if (x + 1 < P.W && P.tile[i + 1] === T_DEEP) { c.fillStyle = 'rgba(160,130,90,.8)'; c.fillRect(px + S * 0.92, py, S * 0.08, S); }
    }
  }
}
// over the buildings: frost on cold machines, lift ranges when a lift cell or deck is in hand
function drawTraitOver(c, P, vis, ox, oy, S, time, ui) {
  const k = P.z === 0 && traitOf(P.id); if (!k) return;
  if (k === 'ice') for (const e of vis) if (e.cold) {
    const px = ox + e.x * S, py = oy + e.y * S, w = e.w * S, h = e.h * S;
    c.fillStyle = 'rgba(210,235,255,.32)'; c.fillRect(px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16);
    c.strokeStyle = 'rgba(240,250,255,.85)'; c.lineWidth = Math.max(1, S * 0.05);
    for (let n = 0; n < 3; n++) { const sx = px + w * (0.25 + n * 0.25), sy = py + S * 0.2; c.beginPath(); for (let a = 0; a < 3; a++) { const an = a * Math.PI / 3; c.moveTo(sx - Math.cos(an) * S * 0.12, sy - Math.sin(an) * S * 0.12); c.lineTo(sx + Math.cos(an) * S * 0.12, sy + Math.sin(an) * S * 0.12); } c.stroke(); }
  }
  const cur = ui && ui.cursor;
  if (k === 'gas' && (cur === 'lift-cell' || cur === 'sky-deck')) for (const e of P.ents.values()) {
    const R = e.k === 'hub' ? HOST.hubLift : e.k === 'lifter' ? BUILD[e.type].range : 0; if (!R) continue;
    const cx = ox + (e.x + e.w / 2) * S, cy = oy + (e.y + e.h / 2) * S;
    c.strokeStyle = 'rgba(150,220,255,.6)'; c.setLineDash([S * 0.3, S * 0.2]); c.lineWidth = Math.max(1, S * 0.05); c.beginPath(); c.arc(cx, cy, R * S, 0, 7); c.stroke(); c.setLineDash([]);
  }
  if (k === 'ice' && cur === 'heat-coil') for (const [e, R] of heatSources(P)) {
    const cx = ox + (e.x + e.w / 2) * S, cy = oy + (e.y + e.h / 2) * S;
    c.strokeStyle = 'rgba(255,170,90,.6)'; c.setLineDash([S * 0.3, S * 0.2]); c.lineWidth = Math.max(1, S * 0.05); c.beginPath(); c.arc(cx, cy, R * S, 0, 7); c.stroke(); c.setLineDash([]);
  }
}
// after night falls over the frame: lava keeps glowing in the dark
function drawTraitGlow(c, P, x0, y0, x1, y1, ox, oy, S, time) {
  if (isGasW(P) && P.z === 0 && P.sag && P.sagging) { // sagging decks, drawn over the night so they always show
    const path = new Path2D(); let k2 = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * P.W + x; if (P.tile[i] === T_FLOOR && P.sag[i] > 0) { path.rect(ox + x * S, oy + y * S, S + 0.5, S + 0.5); k2 = Math.max(k2, P.sag[i] / HOST.sag); } }
    c.fillStyle = `rgba(235,60,40,${(0.3 + k2 * 0.3 + 0.12 * Math.sin(time * 6)).toFixed(3)})`; c.fill(path);
    return;
  }
  if (!isLavaW(P)) return;
  const night = 1 - sunlight(); if (night < 0.05) return;
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) {
    const i = y * P.W + x, t = P.tile[i]; if (t !== T_WATER && t !== T_DEEP) continue;
    c.fillStyle = `rgba(255,110,30,${(0.16 * night).toFixed(3)})`; c.beginPath(); c.arc(ox + (x + 0.5) * S, oy + (y + 0.5) * S, S * 1.9, 0, 7); c.fill();
  }
  c.restore();
}
function drawTraitEnt(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2, t = e.anim || 0;
  shadow(c, px, py, w, h, S);
  if (e.k === 'magma') {
    c.fillStyle = lg(c, px, py, px, py + h, '#5a5f68', '#2b2e33'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.2); c.fill();
    c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.06; rr(c, px + S * 0.2, py + S * 0.2, w - S * 0.4, h - S * 0.4, S * 0.14); c.stroke();
    const [dx, dy] = DIRS[e.dir || 0]; c.fillStyle = '#3a2a22'; c.fillRect(cx + dx * w * 0.38 - S * 0.25, cy + dy * h * 0.38 - S * 0.25, S * 0.5, S * 0.5);
    c.fillStyle = '#ff8a2a'; c.beginPath(); c.arc(cx, cy, S * 0.42, 0, 7); c.fill(); c.fillStyle = '#ffd58a'; c.beginPath(); c.arc(cx - S * 0.08, cy - S * 0.08, S * 0.18, 0, 7); c.fill();
    if (!e.icon) glow(c, cx, cy, S * 1.4, 0.5 + Math.sin(time * 3 + t) * 0.15);
  } else if (e.k === 'heater') {
    c.fillStyle = lg(c, px, py, px, py + h, '#7a6a5a', '#3e342c'); rr(c, px + S * 0.18, py + S * 0.12, w - S * 0.36, h - S * 0.24, S * 0.12); c.fill();
    c.strokeStyle = e.on || e.icon ? '#ff7a3a' : '#6a4a3a'; c.lineWidth = S * 0.07;
    c.beginPath(); for (let j = 0; j < 4; j++) { const yy = py + S * (0.28 + j * 0.15); c.moveTo(px + S * 0.28, yy); c.lineTo(px + w - S * 0.28, yy); } c.stroke();
    if (e.on && !e.icon) glow(c, cx, cy, S * 1.6, 0.35 + Math.sin(time * 2 + t) * 0.1);
  } else if (e.k === 'lifter') {
    c.fillStyle = lg(c, px, py, px, py + h, '#8a7a5a', '#4a3e2a'); rr(c, px + S * 0.15, py + S * 0.9, w - S * 0.3, h - S * 1.0, S * 0.1); c.fill();
    const bob = e.icon ? 0 : Math.sin(time * 1.5 + t) * S * 0.08;
    c.strokeStyle = '#3a2e22'; c.lineWidth = S * 0.04; c.beginPath(); c.moveTo(px + S * 0.4, py + S * 1.0); c.lineTo(cx - S * 0.3, cy - S * 0.2 + bob); c.moveTo(px + w - S * 0.4, py + S * 1.0); c.lineTo(cx + S * 0.3, cy - S * 0.2 + bob); c.stroke();
    c.fillStyle = e.on || e.icon ? lg(c, px, py, px, py + h * 0.7, '#f1e6c8', '#b9a476') : lg(c, px, py, px, py + h * 0.7, '#a89c88', '#6e6452');
    c.beginPath(); c.ellipse(cx, cy - S * 0.35 + bob, w * 0.46, h * 0.34, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(90,70,40,.6)'; c.lineWidth = S * 0.04; for (const o of [-0.25, 0, 0.25]) { c.beginPath(); c.ellipse(cx + o * w, cy - S * 0.35 + bob, w * 0.08, h * 0.32, 0, 0, 7); c.stroke(); }
  } else if (e.k === 'skimmer') {
    c.fillStyle = lg(c, px, py, px, py + h, '#7d8fa3', '#3c4756'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.15); c.fill();
    const [dx, dy] = DIRS[e.dir || 0]; c.strokeStyle = '#2a3340'; c.lineWidth = S * 0.22; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + dx * w * 0.62, cy + dy * h * 0.62); c.stroke();
    c.fillStyle = '#c9973f'; c.beginPath(); c.arc(cx, cy, S * 0.35, 0, 7); c.fill();
    c.save(); c.translate(cx, cy); c.rotate(e.working && !e.icon ? time * 6 + t : t); c.fillStyle = '#e8eef4'; for (let b = 0; b < 3; b++) { c.rotate(2.094); c.fillRect(-S * 0.05, 0, S * 0.1, S * 0.32); } c.restore();
    if (e.inv && e.inv['helium-3'] && !e.icon) { c.fillStyle = 'rgba(160,230,255,.85)'; c.beginPath(); c.arc(px + w - S * 0.3, py + S * 0.3, S * 0.12, 0, 7); c.fill(); }
  }
}
const TRAIT_ICONS = {
  'helium-3': g => {
    g.fillStyle = '#2a3a4a'; rr(g, -14, -24, 28, 50, 8); g.fill();
    g.fillStyle = lg(g, -12, 0, 12, 0, '#9fe0ff', '#3a8ab8'); rr(g, -12, -20, 24, 42, 7); g.fill();
    g.fillStyle = '#c9973f'; g.fillRect(-7, -28, 14, 8); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-7, -14, 4, 26);
    g.fillStyle = '#0d2233'; g.font = 'bold 15px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('He3', 0, 4);
  },
  'sky-deck': g => {
    g.fillStyle = '#4a3a2a'; g.beginPath(); g.moveTo(-28, 4); g.lineTo(0, -12); g.lineTo(28, 4); g.lineTo(0, 20); g.closePath(); g.fill();
    g.fillStyle = '#b08a5a'; g.beginPath(); g.moveTo(-28, 0); g.lineTo(0, -16); g.lineTo(28, 0); g.lineTo(0, 16); g.closePath(); g.fill();
    g.strokeStyle = '#6e5030'; g.lineWidth = 2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-21 + i * 7 + 14, -12 + (i + 2) * 3.5 - 8); g.lineTo(-7 + i * 7 - 14 + 14, 12 + (i + 2) * 3.5 - 14); g.stroke(); }
    g.fillStyle = 'rgba(255,245,255,.8)'; g.beginPath(); g.ellipse(-14, 24, 12, 4, 0, 0, 7); g.ellipse(14, 26, 10, 3.5, 0, 0, 7); g.fill();
  },
};

// ---------- what the window and tooltips say ----------
function traitEntInfo(e) {
  const P = G.layers[-e.z] || G.planet, w = worldOf(curWorldIdOf(P));
  if (e.k === 'magma') return `<p style="color:#d4c6aa;font-size:14px;margin:0">Draws heat straight out of the lava: ${pW(magmaOut(e, w))}${shortcutOn('deep-taps', w) ? ' (Deep taps)' : ''}, no fuel, no smoke. ${e.net >= 0 ? '' : 'Put a pole next to it.'}</p>`;
  if (e.k === 'heater') return `<p style="color:#d4c6aa;font-size:14px;margin:0">${e.on ? 'Warm' : 'Cold: it needs 200 kW'}. Keeps machines within ${HOST.heat.heater} tiles running at full speed in the cold of ${pEsc(PLANET[P.id].name)}.</p>`;
  if (e.k === 'lifter') return `<p style="color:#d4c6aa;font-size:14px;margin:0">${e.on ? 'Holding up' : 'Without power: not holding up'} every deck within ${BUILD[e.type].range} tiles.${P.sagging ? ` ${P.sagging} deck tile${P.sagging > 1 ? 's are' : ' is'} sagging on this planet.` : ''}</p>`;
  if (e.k === 'skimmer') return `<p style="color:#d4c6aa;font-size:14px;margin:0">${e.status === 'skimfull' ? 'Full: take the helium-3 out.' : e.working ? 'Skimming helium-3 from the clouds.' : 'Needs 500 kW.'} Held: ${(e.inv && e.inv['helium-3']) || 0} of ${HOST.skimCap}.</p>${e.inv && e.inv['helium-3'] ? `<div class="confirm"><button class="btn" data-take="inv:helium-3">Take ${e.inv['helium-3']} helium-3</button></div>` : ''}`;
  if (e.cold) return `<p style="color:#9fd0ff;font-size:14px;margin:0">Frozen: running at a quarter speed. Bring it within ${HOST.heat.heater} tiles of a powered heat coil, ${HOST.heat.hub} of the colony hub, or move it underground.</p>`;
  return '';
}
function traitTileInfo(P, k) {
  const kind = P.z === 0 && traitOf(P.id); if (!kind) return '';
  const t = P.tile[k];
  if (kind === 'lava' && (t === T_WATER || t === T_DEEP)) return `<b>Lava</b><div style="color:var(--mute)">Set a magma tap against it for power. Landfill crusts it over.</div>`;
  if (kind === 'ice' && P.sheet && P.sheet[k] && t === T_SAND) return `<b>Frozen sea</b><div style="color:var(--mute)">Solid enough to build on, until climate damage passes ${HOST.thinIce}%.</div>`;
  if (kind === 'gas' && t === T_DEEP) return `<b>Clouds</b><div style="color:var(--mute)">No ground. Lay sky decks next to an existing deck.</div>`;
  if (kind === 'gas' && t === T_FLOOR) return `<b>Sky deck</b><div style="color:var(--mute)">${P.anchor && P.anchor[k] ? 'An old deck, held up by its own lift.' : P.sag && P.sag[k] ? `Sagging: it falls in ${Math.ceil(HOST.sag - P.sag[k])} s without a lift cell in reach.` : 'Held up.'}</div>`;
  return '';
}
function traitSummary(pid) { const t = TRAIT[pid]; return t ? { kind: t.kind, name: t.name, rules: t.rules } : null; }
