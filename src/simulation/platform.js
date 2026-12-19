// ============================================================
// Orbital platforms: factories that float in orbit and fly between planets.
// A platform keel launched from a silo unfolds into a small deck over that
// planet. Hull plates grow the deck, rock snares catch drifting rock for ore,
// thrusters fly it to other planets and the asteroid belt, rock deflectors
// shoot down what would hit it, and drop chutes send cargo down to the
// planet below. Each platform is a world of its own in G.worlds (id plat-N),
// with one layer and no ground: empty space (T_VOID) round a deck (T_DECK).
// ============================================================
'use strict';

const T_VOID = 8, T_DECK = 9;
SOLID[T_VOID] = 1; SOLID[T_DECK] = 0;
const PLAT = {
  W: 64, H: 64, start: 12,         // map size and the first deck
  thrust: 3e6,                     // watts of fuel a thruster burns while flying
  snare: { orbit: 12, flight: 6, belt: 4 },  // seconds per rock caught
  rocks: { orbit: 0, flight: 5.5, belt: 8 },  // seconds between rocks headed for the deck
  chute: 10, dwell: 20,            // drop chute cadence; seconds a route waits at each stop
  hit: 3.2,                        // seconds a rock takes from the edge to the deck
};
const PLAT_NAMES = ['Lantern', 'Heron', 'Anvil', 'Cinder', 'Tern', 'Kestrel', 'Lodestar', 'Wren', 'Ferryman', 'Halcyon', 'Bellwether', 'Plover'];
// where a platform can park: the home system's planets and the asteroid belt
const PLAT_BELT = { id: 'belt', name: 'the asteroid belt', orbit: 120 };
// rock mix by place: metal, ice, carbon
const ROCK_MIX = { home: [0.6, 0.1, 0.3], ashen: [0.5, 0, 0.5], velm: [0.4, 0.4, 0.2], gorr: [0.8, 0, 0.2], nix: [0.2, 0.8, 0], moru: [0.15, 0.45, 0.4], belt: [0.75, 0.1, 0.15] };
const ROCKS = ['metal-rock', 'ice-rock', 'carbon-rock'];
const PLAT_ONLY = new Set(['snare', 'thruster', 'deflector', 'chute']);
const PLAT_TYPES = new Set(['platform-helm', 'rock-snare', 'thruster', 'deflector', 'drop-chute']);
// nothing that needs ground, water, ore or a launch pad works on a deck
const NOT_ON_DECK = new Set(['silo', 'drill', 'well', 'pump', 'wheel', 'nursery', 'reclaimer', 'breaker', 'stairs', 'lift', 'mpump', 'prop', 'rail', 'stop', 'barracks', 'tradepost', 'forge', 'receiver', 'wall', 'turret', 'rod', 'field']);
const PLAT_KIT = { 'solar-panel': 6, 'rock-snare': 1, 'hull-plate': 60, 'pole': 12, 'inserter': 10, 'iron-chest': 4, 'assembler': 2, 'stone-furnace': 4, 'belt': 60 };

function isPlat(id) { return typeof id === 'string' && id.startsWith('plat-'); }
function platOf(id) { return (G.plats || []).find(p => p.id === id); }
function platName(id) { const n = +id.slice(5) || 1, b = PLAT_NAMES[(n - 1) % PLAT_NAMES.length]; return n > PLAT_NAMES.length ? b + ' ' + (1 + Math.floor((n - 1) / PLAT_NAMES.length)) : b; }
function platDef(pid) {
  if (!PLANET[pid]) PLANET[pid] = { id: pid, name: platName(pid), color: '#d8c49a', r: 1, orbit: 0, plat: true, about: 'An orbital platform: a factory floating in space.' };
  return PLANET[pid];
}
function locName(loc) { return loc === 'belt' ? PLAT_BELT.name : PLANET[loc] ? PLANET[loc].name : loc; }
function locOrbit(loc) { return loc === 'belt' ? PLAT_BELT.orbit : PLANET[loc] ? PLANET[loc].orbit : 100; }
// the places a platform can fly to: home-system planets still standing, and the belt
function platStops() { return PLANETS.filter(p => !(G.dyson && G.dyson.planets.includes(p.id))).map(p => p.id).concat('belt'); }

// one layer: empty space with a square of deck in the middle
function makePlatLayers(seed, pid) {
  platDef(pid);
  const P = new Planet(pid, seed, 0, PLAT.W, PLAT.H);
  P.tile.fill(T_VOID); P.ore.fill(0); P.amt.fill(0); P.feat.fill(0);
  for (let y = 0; y < P.H; y++) for (let x = 0; x < P.W; x++) P.shade[P.idx(x, y)] = (hash2(x, y, seed) - 0.5) * 0.3;
  const c = (P.W - PLAT.start) >> 1;
  for (let y = c; y < c + PLAT.start; y++) for (let x = c; x < c + PLAT.start; x++) P.tile[P.idx(x, y)] = T_DECK;
  P.plat = true;
  return [P];
}
function deckTiles(P) { let n = 0; for (let i = 0; i < P.tile.length; i++) if (P.tile[i] === T_DECK) n++; return n; }

// a keel reaches orbit: the platform unfolds over the planet its silo stands on
function foundPlatform(at) {
  if (!G.plats) G.plats = [];
  const n = G.plats.reduce((m, p) => Math.max(m, p.n), 0) + 1, pid = 'plat-' + n;
  G.plats.push({ id: pid, n, at, from: null, to: null, prog: 0, dist: 0, route: [], auto: false, leg: 0, wait: 0 });
  const w = makeWorld(pid, seedFor(pid)), P = w.layers[0], c = P.W >> 1;
  const helm = P.place('platform-helm', c - 2, c - 3, 0);
  for (const k in PLAT_KIT) invAdd(helm.inv, k, PLAT_KIT[k]);
  w.dock = { x: c + 0.5, y: c + 2.5 };
  bump(G.stats, 'platforms');
  G.events.push({ type: 'platform', id: pid, at });
  return w;
}

// ---------- placing ----------
// tile items: landfill fills sinkholes and water; hull plates grow a deck into empty space
function tileWhy(P, item, x, y) {
  const k = P.inb(x, y) ? P.tile[P.idx(x, y)] : -1;
  if (item === 'hull-plate') {
    if (!P.plat) return 'hull plates go next to the deck of an orbital platform';
    if (k !== T_VOID) return 'there is deck there already';
    for (const [dx, dy] of DIRS) if (P.inb(x + dx, y + dy) && P.tile[P.idx(x + dx, y + dy)] === T_DECK) return '';
    return 'lay hull plates against the edge of the deck';
  }
  return P.z === 0 && (k === T_PIT || k === T_WATER || k === T_DEEP) ? '' : 'landfill goes on sinkholes or water at the surface';
}
function tileLay(P, item, x, y) {
  const k = P.idx(x, y);
  P.tile[k] = item === 'hull-plate' ? T_DECK : T_GRASS;
  P.changed.add(k); if (P.col) setTileCol(P, k); P.dirty = true;
}
// what may not stand on a deck, and what stands only on one
function platPlaceBlock(P, type) {
  const k = BUILD[type] && BUILD[type].kind;
  if (P.plat) return NOT_ON_DECK.has(k);
  return PLAT_ONLY.has(k) || type === 'platform-helm';
}

// ---------- the sun out there: no night and no air, brighter toward the sun ----------
function platSunAt(loc) { return Math.max(0.45, Math.min(2, 1.25 * 70 / locOrbit(loc))); }
function platSun(w) {
  const p = platOf(w.id); if (!p) return 1;
  return p.at ? platSunAt(p.at) : platSunAt(p.from) * (1 - p.prog) + platSunAt(p.to) * p.prog;
}
function platWhere(p) { return p.at ? (p.at === 'belt' ? 'belt' : 'orbit') : 'flight'; }

// ---------- flying ----------
function platFlyCheck(p, dest) {
  if (!p) return 'no such platform';
  if (!G.tech.done['platform-thrusters']) return 'research Platform thrusters first';
  if (!platStops().includes(dest)) return 'a platform flies to the planets of the home system or the asteroid belt';
  if (p.at === dest) return `already at ${locName(dest)}`;
  if (p.to === dest) return `already on the way to ${locName(dest)}`;
  const w = worldOf(p.id); if (!w || ![...w.layers[0].ents.values()].some(e => e.k === 'thruster')) return 'build a thruster on the deck first';
  return '';
}
function platFly(p, dest) {
  const why = platFlyCheck(p, dest); if (why) return why;
  if (!p.at && p.from === dest) { // turn round: what is left is the way already come
    [p.from, p.to] = [p.to, p.from]; p.prog = 1 - p.prog;
  } else {
    const cur = p.at ? locOrbit(p.at) : locOrbit(p.from) + (locOrbit(p.to) - locOrbit(p.from)) * p.prog;
    p.from = p.at || (p.prog < 0.5 ? p.from : p.to); p.to = dest; p.at = null; p.prog = 0;
    p.dist = Math.abs(cur - locOrbit(dest)) + 24;
  }
  G.events.push({ type: 'platdepart', id: p.id, to: dest });
  return '';
}
function platRoute(p, stops, on) {
  if (stops) p.route = stops.filter(s => platStops().includes(s)).slice(0, 8);
  if (on !== undefined) p.auto = !!on && p.route.length >= 2;
  p.leg = Math.max(0, p.route.indexOf(p.at)); p.wait = 0;
  return '';
}
// mass: deck plus whatever stands on it; thrusters share the push
function platMass(P) { let m = deckTiles(P); for (const e of P.ents.values()) m += e.w * e.h * 1.5; return m; }
function platSpeed(thrust, mass) { return thrust ? 2.6 * thrust / Math.sqrt(Math.max(1, mass) / 150) : 0; }

// ---------- the tick: once per platform world, inside tickWorld (G.layers is this world's) ----------
function tickPlatform(w, sat, want) {
  const p = platOf(w.id); if (!p) return;
  const P = w.layers[0], where = platWhere(p);
  if (!w.rk) w.rk = { rocks: [], beams: [], booms: [], drops: [], nextRock: 3, chute: 0, massT: 0 };
  const R = w.rk;
  if ((R.massT -= TICK) <= 0) { R.massT = 1; p.mass = platMass(P); p.deck = deckTiles(P); }
  const thrusters = [], snares = [], defl = [], chutes = [];
  for (const e of P.ents.values()) {
    if (e.k === 'thruster') thrusters.push(e); else if (e.k === 'snare') snares.push(e);
    else if (e.k === 'deflector') defl.push(e); else if (e.k === 'chute') chutes.push(e);
  }
  // thrusters burn fuel only while the platform flies
  let thrust = 0;
  for (const e of thrusters) {
    e.working = false;
    if (where !== 'flight') { e.status = 'parked'; continue; }
    const f = burn(e, PLAT.thrust * TICK); thrust += f; e.working = f > 0; e.status = f > 0 ? 'working' : 'nofuel';
  }
  p.speed = platSpeed(thrust, p.mass || 150);
  if (where === 'flight') {
    p.prog = Math.min(1, p.prog + p.speed * TICK / p.dist);
    if (p.prog >= 1) { p.at = p.to; p.to = null; p.from = null; p.prog = 0; p.wait = 0; G.events.push({ type: 'platarrive', id: p.id, at: p.at }); }
  } else if (p.auto && p.route.length >= 2) {
    // a route: wait at each stop, let the chutes empty, then fly on
    p.wait += TICK;
    const busy = chutes.some(c => Object.keys(c.inv || {}).length) && worldOf(p.at) && !isPlat(p.at);
    if (p.wait >= PLAT.dwell && !busy) {
      const i = p.route.indexOf(p.at), next = p.route[((i < 0 ? p.leg : i) + 1) % p.route.length];
      if (next !== p.at && !platFlyCheck(p, next)) { p.leg = p.route.indexOf(next); platFly(p, next); }
      else p.wait = PLAT.dwell - 5; // try again in a few seconds (no thruster yet, say)
    }
  }
  // rock snares
  const mix = where === 'flight' ? ROCK_MIX[p.from] && ROCK_MIX[p.to] ? ROCK_MIX[p.from].map((v, i) => (v + ROCK_MIX[p.to][i]) / 2) : ROCK_MIX.belt : ROCK_MIX[p.at] || ROCK_MIX.belt;
  for (const e of snares) {
    if (!e.inv) e.inv = {};
    if (stacks(e.inv) >= BUILD[e.type].slots) { e.status = 'full'; e.working = false; want(e, BUILD[e.type].power * 0.05); continue; }
    want(e, BUILD[e.type].power); const f = sat(e);
    if (!f) { e.status = 'nopower'; e.working = false; continue; }
    e.status = 'working'; e.working = true;
    e.prog = (e.prog || 0) + TICK * f / PLAT.snare[where];
    if (e.prog >= 1) {
      e.prog -= 1; let r = Math.random(), k = 0; while (k < 2 && r >= mix[k]) { r -= mix[k]; k++; }
      invAdd(e.inv, ROCKS[k]); bump(G.stats.mined, ROCKS[k]); flowMade(ROCKS[k]); e.caught = 0.6;
    }
    if (e.caught > 0) e.caught -= TICK;
  }
  // drop chutes: parked over a colony, cargo falls to its landing pads
  const below = p.at && worldOf(p.at) && !isPlat(p.at) ? p.at : null;
  for (const e of chutes) { if (!e.inv) e.inv = {}; e.status = below ? (Object.keys(e.inv).length ? 'working' : 'idle') : 'nocolony'; }
  if ((R.chute += TICK) >= PLAT.chute) {
    R.chute = 0;
    if (below) for (const e of chutes) {
      if (!Object.keys(e.inv).length) continue;
      G.shipments.push({ from: w.id, dest: below, items: e.inv, eta: G.time + 6 }); e.inv = {};
      R.drops.push({ x: e.x + e.w / 2, y: e.y + e.h / 2, t: 0 }); bump(G.stats, 'drops');
    }
  }
  // rocks: in flight and in the belt, some come straight at the deck
  const every = PLAT.rocks[where];
  if (every && (R.nextRock -= TICK) <= 0) {
    R.nextRock = every * (0.5 + Math.random());
    const c = P.W >> 1; let tx = c, ty = c;
    for (let i = 0; i < 30; i++) { const x = (Math.random() * P.W) | 0, y = (Math.random() * P.H) | 0; if (P.tile[P.idx(x, y)] === T_DECK) { tx = x; ty = y; break; } }
    const a = Math.random() * Math.PI * 2;
    R.rocks.push({ sx: tx + 0.5 + Math.cos(a) * 30, sy: ty + 0.5 + Math.sin(a) * 30, tx: tx + 0.5, ty: ty + 0.5, t: 0, s: 0.3 + Math.random() * 0.3, spin: Math.random() * 6 });
  }
  // deflectors: shoot the nearest rock in range, one every half second
  for (const e of defl) {
    const busy = R.rocks.length > 0;
    want(e, BUILD[e.type].power * (busy ? 1 : 0.05)); const f = sat(e);
    e.status = f >= 0.25 ? 'working' : 'nopower'; e.working = f >= 0.25 && busy;
    e.cool = Math.max(0, (e.cool || 0) - TICK * f);
    if (f < 0.25 || e.cool > 0) continue;
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2, rng = BUILD[e.type].range;
    let best = null, bd = 1e9;
    for (const r of R.rocks) { if (r.dead) continue; const u = r.t / PLAT.hit, x = r.sx + (r.tx - r.sx) * u, y = r.sy + (r.ty - r.sy) * u, d = Math.hypot(x - cx, y - cy); if (d <= rng && d < bd) { bd = d; best = { r, x, y }; } }
    if (!best) continue;
    best.r.dead = true; e.cool = 0.5; e.aim = Math.atan2(best.y - cy, best.x - cx);
    R.beams.push({ x1: cx, y1: cy - 0.3, x2: best.x, y2: best.y, t: 0 }); R.booms.push({ x: best.x, y: best.y, t: 0, small: true });
    bump(G.stats, 'rocksShot');
  }
  for (const r of R.rocks) {
    if (r.dead) continue;
    r.t += TICK;
    if (r.t >= PLAT.hit) { r.dead = true; rockImpact(w, P, Math.floor(r.tx), Math.floor(r.ty)); R.booms.push({ x: r.tx, y: r.ty, t: 0 }); }
  }
  if (R.rocks.some(r => r.dead)) R.rocks = R.rocks.filter(r => !r.dead);
  for (const k of ['beams', 'booms', 'drops']) { for (const b of R[k]) b.t += TICK; if (R[k].some(b => b.t > 1.6)) R[k] = R[k].filter(b => b.t <= 1.6); }
}
// a rock gets through: it wrecks what it hits, or punches a hole in bare deck
function rockImpact(w, P, x, y) {
  const e = P.entAt(x, y);
  G.events.push({ type: 'rockhit', w: w.id, x: x + 0.5, y: y + 0.5, item: e ? e.type : null });
  bump(G.stats, 'rockHits');
  if (e) {
    if (e.type === 'platform-helm') return; // the helm is armoured
    G.events.push({ type: 'fall', z: P.z, w: w.id, e: { ...e } });
    if (ui_winEnt() === e) G.events.push({ type: 'closewin' });
    P.remove(e); return;
  }
  if (P.tile[P.idx(x, y)] !== T_DECK || Math.random() < 0.4) return;
  const k = P.idx(x, y); P.tile[k] = T_VOID; P.changed.add(k); if (P.col) setTileCol(P, k); P.dirty = true;
  // anyone standing there grabs the rail and is pulled back to the helm
  if (G.player.w === w.id && Math.floor(G.player.x) === x && Math.floor(G.player.y) === y && w.dock) { G.player.x = w.dock.x; G.player.y = w.dock.y; }
}

// ---------- reading a platform: the helm window, the agent tools ----------
function platInfo(p) {
  const w = worldOf(p.id), P = w && w.layers[0], ents = P ? [...P.ents.values()] : [];
  const n = k => ents.filter(e => e.k === k).length;
  const fuel = ents.filter(e => e.k === 'thruster').reduce((s, e) => s + (e.fuel ? e.fuel.n * ITEMS[e.fuel.item].fuel : 0) + e.energy, 0);
  const mass = p.mass || (P ? platMass(P) : 0), thr = n('thruster');
  return { id: p.id, name: platName(p.id), at: p.at, from: p.from, to: p.to, progress: p.at ? null : +p.prog.toFixed(3),
    where: p.at ? `over ${locName(p.at)}` : `flying from ${locName(p.from)} to ${locName(p.to)}`,
    deckTiles: P ? deckTiles(P) : 0, mass: Math.round(mass), thrusters: thr, snares: n('snare'), deflectors: n('deflector'), chutes: n('chute'),
    speed: +platSpeed(thr, mass).toFixed(2), fuelSeconds: thr ? Math.round(fuel / (PLAT.thrust * thr)) : 0,
    sun: +(P ? platSun(w) : 1).toFixed(2), route: p.route.slice(), routeOn: p.auto };
}
function tripSeconds(p, dest, thr, mass) { const d = Math.abs(locOrbit(p.at || p.to) - locOrbit(dest)) + 24, v = platSpeed(thr, mass); return v ? Math.round(d / v) : null; }
function platHelmHTML(e, esc, img) {
  const w = G.worlds.find(q => q.layers.includes(G.layers[-e.z])), p = w && platOf(w.id); if (!p) return '';
  const I = platInfo(p), canFly = !!G.tech.done['platform-thrusters'];
  let h = `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa;margin-bottom:8px"><b style="color:var(--ink);font-size:18px">${esc(I.name)} · ${esc(I.where)}</b>`;
  if (!p.at) h += `<div class="bar" style="width:100%;max-width:340px;height:10px;margin:4px 0"><i style="width:${(p.prog * 100).toFixed(1)}%"></i></div><span>${I.speed ? `${Math.round((1 - p.prog) * p.dist / I.speed)} s to go` : '<b style="color:var(--bad)">Out of fuel: drifting.</b> Put rocket fuel or propellant cells in the thrusters.'}</span>`;
  h += `<span>Deck ${I.deckTiles} tiles · mass ${I.mass.toLocaleString()} · ${I.thrusters} thruster${I.thrusters === 1 ? '' : 's'}${I.thrusters ? ` (${I.fuelSeconds} s of fuel)` : ''} · sunlight ${Math.round(I.sun * 100)}% of Ember's</span>`;
  h += `<span>${I.snares} rock snare${I.snares === 1 ? '' : 's'} · ${I.deflectors} deflector${I.deflectors === 1 ? '' : 's'} · ${I.chutes} drop chute${I.chutes === 1 ? '' : 's'}</span></div>`;
  if (!canFly) return h + `<p class="keep" style="color:var(--mute);font-size:13px;margin:0 0 10px">Research <b>Platform thrusters</b> to fly it between planets. Until then it stays over ${esc(locName(p.at))}: grow the deck with hull plates, catch rock with snares, and send cargo rockets up from the silos below.</p>`;
  h += `<h4>Fly to</h4><div class="confirm">${platStops().map(s => { const why = platFlyCheck(p, s), t = tripSeconds(p, s, I.thrusters, I.mass); return `<button class="btn${p.to === s || p.at === s ? ' primary' : ''}" data-act="plat:fly:${s}" ${why ? `title="${esc(why)}"` : ''}>${esc(locName(s).replace(/^the /, ''))}${t && p.at !== s ? ` · ${t} s` : ''}</button>`; }).join('')}</div>`;
  h += `<h4 style="margin-top:12px">Route</h4><p style="color:var(--mute);font-size:13px;margin:0 0 6px">Add stops in order. On a route the platform waits ${PLAT.dwell} s at each stop and lets its drop chutes empty, then flies on.</p>`;
  h += `<div style="font-size:14px;color:#d4c6aa;margin-bottom:6px">${p.route.length ? p.route.map(s => esc(locName(s).replace(/^the /, ''))).join(' → ') + ' → back' : 'No stops yet.'}</div>`;
  h += `<div class="confirm">${platStops().map(s => `<button class="btn sm" data-act="plat:add:${s}">+ ${esc(locName(s).replace(/^the /, ''))}</button>`).join('')}<button class="btn sm" data-act="plat:clear">Clear</button></div>`;
  h += `<label style="display:flex;gap:8px;align-items:center;margin:8px 0 10px;font-size:14px;color:#d4c6aa"><input type="checkbox" data-act="plat:auto" ${p.auto ? 'checked' : ''} ${p.route.length < 2 ? 'disabled' : ''}> Run the route</label>`;
  return h;
}
function platAction(e, act) {
  const w = G.worlds.find(q => q.layers.includes(G.layers[-e.z])), p = w && platOf(w.id); if (!p) return 'not a platform';
  const [cmd, arg] = act.split(':');
  if (cmd === 'fly') return platFly(p, arg);
  if (cmd === 'add') { if (p.route[p.route.length - 1] === arg) return 'that stop is already last'; return platRoute(p, p.route.concat(arg)); }
  if (cmd === 'clear') return platRoute(p, [], false);
  if (cmd === 'auto') return platRoute(p, null, !p.auto);
  return '';
}

// ---------- drawing (called from render.js; ctx, rr, lg, shadow and glow live there) ----------
const PSTARS = Array.from({ length: 260 }, (_, i) => [hash2(i, 1, 501), hash2(i, 2, 501), 0.4 + hash2(i, 3, 501) * 1.3, hash2(i, 4, 501)]);
const BG_ROCKS = Array.from({ length: 40 }, (_, i) => [hash2(i, 5, 502), hash2(i, 6, 502), 3 + hash2(i, 7, 502) * 14, hash2(i, 8, 502)]);
function platMotion(p) { // direction of travel on screen, and how fast it reads
  if (!p || p.at) return [0, 0, 0];
  return [0.12, -1, Math.min(1, (p.speed || 0) / 3)]; // the thrusters push north, so the sky streams south
}
function drawPlatGround(P, x0, y0, x1, y1, ox, oy, S, time) {
  const p = platOf(P.id), [mx, my, mv] = platMotion(p), W = CW, H = CH;
  const bg = ctx.createRadialGradient(W * 0.2, H * 0.15, 0, W * 0.5, H * 0.5, Math.max(W, H)); bg.addColorStop(0, '#16122a'); bg.addColorStop(1, '#030208');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // the sun's glare, warm from the top left like every other light in the game
  const sun = ctx.createRadialGradient(-W * 0.05, -H * 0.1, 0, -W * 0.05, -H * 0.1, Math.max(W, H) * 0.7); sun.addColorStop(0, 'rgba(255,214,150,.35)'); sun.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
  // stars: still in orbit, streaking past in flight
  const px = -cam.x * S * 0.04, py = -cam.y * S * 0.04, run = time * 900 * mv;
  for (const [sx, sy, r, k] of PSTARS) {
    const depth = 0.3 + k * 0.7;
    let x = ((sx * W * 1.2 + px * depth - mx * run * depth) % (W * 1.2) + W * 1.2) % (W * 1.2) - W * 0.1;
    let y = ((sy * H * 1.2 + py * depth - my * run * depth) % (H * 1.2) + H * 1.2) % (H * 1.2) - H * 0.1;
    ctx.fillStyle = `rgba(${215 + k * 40},${215 + k * 25},255,${0.35 + 0.5 * k})`;
    if (mv > 0.05) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = r * 0.6; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + mx * mv * 34 * depth, y + my * mv * 34 * depth); ctx.stroke(); ctx.globalAlpha = 1; }
    else ctx.fillRect(x, y, r, r);
  }
  // what lies below: a planet's limb, or the rocks of the belt
  if (p && p.at && p.at !== 'belt' && PLANET[p.at]) {
    const pl = PLANET[p.at], R = Math.max(W, H) * 1.1, cx = W * 0.92, cy = H + R * 0.62;
    const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R); g.addColorStop(0, shade2(pl.color, 0.25)); g.addColorStop(0.7, pl.color); g.addColorStop(1, shade2(pl.color, -0.55));
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.clip();
    // slow cloud bands and land under the platform
    for (let i = 0; i < 14; i++) { const a = hash2(i, 1, 77), b = hash2(i, 2, 77), yy = cy - R + (0.05 + a * 0.5) * R, xx = ((b * W * 2 + time * 6 * (0.5 + a)) % (W * 2.4)) - W * 0.4;
      ctx.fillStyle = i % 3 ? `rgba(255,255,255,${0.05 + b * 0.08})` : `rgba(0,0,0,${0.06 + a * 0.08})`; ctx.beginPath(); ctx.ellipse(xx, yy, W * (0.2 + b * 0.3), R * (0.01 + a * 0.02), -0.25, 0, 7); ctx.fill(); }
    const night = ctx.createLinearGradient(cx - R, cy - R, cx + R * 0.4, cy); night.addColorStop(0, 'rgba(0,0,10,0)'); night.addColorStop(1, 'rgba(0,0,12,.7)'); ctx.fillStyle = night; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    ctx.strokeStyle = 'rgba(160,210,255,.45)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R + 2, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,210,255,.15)'; ctx.lineWidth = 18; ctx.beginPath(); ctx.arc(cx, cy, R + 10, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();
  } else if (p && (p.at === 'belt' || (!p.at && (p.to === 'belt' || p.from === 'belt')))) {
    for (const [sx, sy, r, k] of BG_ROCKS) {
      const x = ((sx * W * 1.3 + px * 0.5 - mx * run * 0.25 + time * 4) % (W * 1.3) + W * 1.3) % (W * 1.3) - W * 0.15, y = ((sy * H * 1.3 + py * 0.5 - my * run * 0.25) % (H * 1.3) + H * 1.3) % (H * 1.3) - H * 0.15;
      ctx.fillStyle = k < 0.6 ? '#3f382f' : '#2c2f36'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.75, k * 6, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,150,.18)'; ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.3, r * 0.45, r * 0.3, k * 6, 0, 7); ctx.fill();
    }
  }
  // the deck: girders seen beneath its edge, then riveted plates with warning stripes along the rim
  const deck = (x, y) => P.inb(x, y) && P.tile[P.idx(x, y)] === T_DECK, D = S * 0.32;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (deck(x, y)) ctx.fillRect(ox + x * S + D * 1.4, oy + y * S + D * 1.8, S + 1, S + 1);
  ctx.fillStyle = '#2b2722';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (deck(x, y)) ctx.fillRect(ox + x * S + D * 0.5, oy + y * S + D * 0.7, S + 1, S + 1);
  ctx.strokeStyle = '#4a4238'; ctx.lineWidth = Math.max(1, S * 0.06);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (deck(x, y) && !deck(x, y + 1)) { const bx = ox + x * S, by = oy + (y + 1) * S; ctx.beginPath(); ctx.moveTo(bx + D * 0.5, by + D * 0.7); ctx.lineTo(bx + S + D * 0.5, by + D * 0.7); ctx.moveTo(bx + S * 0.5, by); ctx.lineTo(bx + S * 0.5 + D * 0.5, by + D * 0.7); ctx.stroke(); }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!deck(x, y)) continue;
    const i = P.idx(x, y), s = P.shade[i] * 40, bx = ox + x * S, by = oy + y * S;
    ctx.fillStyle = `rgb(${128 + s | 0},${124 + s | 0},${116 + s * 0.8 | 0})`; ctx.fillRect(bx, by, S + 0.6, S + 0.6);
    if (S < 10) continue;
    ctx.fillStyle = 'rgba(255,240,210,.12)'; ctx.fillRect(bx + S * 0.06, by + S * 0.06, S * 0.88, S * 0.08);
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(bx + S * 0.06, by + S * 0.86, S * 0.88, S * 0.08); ctx.fillRect(bx + S * 0.86, by + S * 0.06, S * 0.08, S * 0.88);
    if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(0,0,0,.07)'; ctx.fillRect(bx + S * 0.18, by + S * 0.18, S * 0.64, S * 0.64); }
    ctx.fillStyle = 'rgba(40,34,28,.55)';
    for (const [rx, ry] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) { ctx.beginPath(); ctx.arc(bx + rx * S, by + ry * S, S * 0.035, 0, 7); ctx.fill(); }
    // warning stripes on open edges
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIRS[d]; if (deck(x + dx, y + dy)) continue;
      ctx.save(); ctx.beginPath();
      const ex = d === 1 ? bx + S * 0.84 : bx, ey = d === 2 ? by + S * 0.84 : by, ew = d & 1 ? S * 0.16 : S, eh = d & 1 ? S : S * 0.16;
      if (d === 3) ctx.rect(bx, by, S * 0.16, S); else ctx.rect(ex, ey, ew, eh);
      ctx.clip(); ctx.fillStyle = '#d9a62e'; ctx.fillRect(bx, by, S, S); ctx.fillStyle = '#2a2420';
      for (let k = -2; k < 6; k++) { ctx.beginPath(); ctx.moveTo(bx + k * S * 0.25, by); ctx.lineTo(bx + k * S * 0.25 + S * 0.12, by); ctx.lineTo(bx + k * S * 0.25 + S * 0.12 + S, by + S); ctx.lineTo(bx + k * S * 0.25 + S, by + S); ctx.fill(); }
      ctx.restore();
    }
  }
}
function drawPlatOverlay(c, P, ox, oy, S, time) {
  const w = worldOf(P.id), R = w && w.rk; if (!R) return;
  for (const r of R.rocks) {
    const u = Math.min(1, r.t / PLAT.hit), x = ox + (r.sx + (r.tx - r.sx) * u) * S, y = oy + (r.sy + (r.ty - r.sy) * u) * S, rad = S * r.s;
    // a red mark where it will land, blinking faster as it comes
    const tx = ox + r.tx * S, ty = oy + r.ty * S;
    if (Math.sin(time * (8 + u * 20)) > -0.2) { c.strokeStyle = `rgba(255,80,60,${0.35 + u * 0.5})`; c.lineWidth = Math.max(1.5, S * 0.06); c.beginPath(); c.arc(tx, ty, S * (0.55 - u * 0.2), 0, 7); c.stroke(); c.beginPath(); c.moveTo(tx - S * 0.7, ty); c.lineTo(tx - S * 0.3, ty); c.moveTo(tx + S * 0.3, ty); c.lineTo(tx + S * 0.7, ty); c.stroke(); }
    const tl = c.createLinearGradient(x, y, x - (r.tx - r.sx) / 30 * S * 3, y - (r.ty - r.sy) / 30 * S * 3); tl.addColorStop(0, 'rgba(255,190,120,.5)'); tl.addColorStop(1, 'rgba(255,190,120,0)');
    c.strokeStyle = tl; c.lineWidth = rad * 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - (r.tx - r.sx) / 30 * S * 3, y - (r.ty - r.sy) / 30 * S * 3); c.stroke();
    c.fillStyle = '#4a3f33'; c.beginPath(); c.ellipse(x, y, rad, rad * 0.8, r.spin + time * 2, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,214,150,.45)'; c.beginPath(); c.ellipse(x - rad * 0.3, y - rad * 0.3, rad * 0.4, rad * 0.25, r.spin, 0, 7); c.fill();
  }
  for (const b of R.beams) if (b.t < 0.3) {
    const a = 1 - b.t / 0.3; c.save(); c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `rgba(120,220,255,${a * 0.5})`; c.lineWidth = S * 0.35; c.beginPath(); c.moveTo(ox + b.x1 * S, oy + b.y1 * S); c.lineTo(ox + b.x2 * S, oy + b.y2 * S); c.stroke();
    c.strokeStyle = `rgba(230,250,255,${a})`; c.lineWidth = S * 0.08; c.stroke(); c.restore();
  }
  for (const b of R.booms) if (b.t < 1) {
    const k = b.t, x = ox + b.x * S, y = oy + b.y * S, big = b.small ? 0.6 : 1.4;
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, 0, x, y, S * big * (0.4 + k * 1.6)); g.addColorStop(0, `rgba(255,230,180,${(1 - k) * 0.9})`); g.addColorStop(0.4, `rgba(255,140,60,${(1 - k) * 0.6})`); g.addColorStop(1, 'rgba(255,80,20,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, S * big * (0.4 + k * 1.6), 0, 7); c.fill(); c.restore();
    c.fillStyle = `rgba(90,80,70,${1 - k})`;
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + b.x, d = S * big * k * 1.8; c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, S * 0.1, S * 0.1); }
  }
  for (const d of R.drops) if (d.t < 1.6) {
    const k = d.t / 1.6, x = ox + (d.x + k * k * 6) * S, y = oy + (d.y + k * k * 9) * S, s = S * (0.5 - k * 0.35);
    c.fillStyle = 'rgba(255,170,80,.7)'; c.beginPath(); c.ellipse(x - s * 0.3, y - s * 0.9, s * 0.25, s * 0.7, -0.6, 0, 7); c.fill();
    c.fillStyle = '#d9cbb0'; rr(c, x - s / 2, y - s / 2, s, s * 1.2, s * 0.3); c.fill(); c.fillStyle = '#c9973f'; c.fillRect(x - s / 2, y + s * 0.2, s, s * 0.15);
  }
}
function drawPlatEnt(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2, t = e.anim || 0;
  shadow(c, px, py, w, h, S);
  switch (e.type) {
    case 'platform-helm': {
      c.fillStyle = lg(c, px, py, px, py + h, '#a7a093', '#5c564d'); rr(c, px + S * 0.12, py + S * 0.3, w - S * 0.24, h - S * 0.42, S * 0.5); c.fill();
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.08; rr(c, px + S * 0.24, py + S * 0.42, w - S * 0.48, h - S * 0.66, S * 0.4); c.stroke();
      // the bridge dome
      const dg = c.createRadialGradient(cx - S * 0.35, cy - S * 0.45, S * 0.1, cx, cy - S * 0.1, S * 1.2); dg.addColorStop(0, '#d9f2ff'); dg.addColorStop(0.45, '#4f86a8'); dg.addColorStop(1, '#1d3346');
      c.fillStyle = dg; c.beginPath(); c.ellipse(cx, cy - S * 0.1, S * 1.15, S * 0.95, 0, 0, 7); c.fill();
      c.strokeStyle = '#3a342d'; c.lineWidth = S * 0.06; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = S * 0.04; for (const k of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(cx + k * S * 1.15, cy - S * 1.0); c.quadraticCurveTo(cx + k * S * 1.4, cy - S * 0.1, cx + k * S * 1.15, cy + S * 0.8); c.stroke(); }
      if (!e.icon) { glow(c, cx, cy - S * 0.1, S * 1.3, 0.25, '255,214,130'); }
      // mast and beacon
      c.strokeStyle = '#3a342d'; c.lineWidth = S * 0.07; c.beginPath(); c.moveTo(px + w - S * 0.55, py + S * 0.55); c.lineTo(px + w - S * 0.55, py - S * 0.4); c.stroke();
      c.beginPath(); c.moveTo(px + w - S * 0.85, py - S * 0.1); c.lineTo(px + w - S * 0.25, py - S * 0.1); c.stroke();
      if (!e.icon && Math.sin(time * 3) > 0.3) glow(c, px + w - S * 0.55, py - S * 0.45, S * 0.5, 0.9, '255,90,70');
      c.fillStyle = '#e8c272'; c.beginPath(); c.arc(px + w - S * 0.55, py - S * 0.45, S * 0.09, 0, 7); c.fill();
      break;
    }
    case 'rock-snare': {
      c.fillStyle = lg(c, px, py, px, py + h, '#8f8778', '#4b453d'); rr(c, px + S * 0.2, py + S * 0.2, w - S * 0.4, h - S * 0.4, S * 0.3); c.fill();
      const rad = S * 1.25, spin = e.working ? t * 0.6 : 0;
      c.save(); c.translate(cx, cy); c.rotate(spin);
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.12; c.beginPath(); c.arc(0, 0, rad, 0, 7); c.stroke();
      c.strokeStyle = 'rgba(230,220,200,.55)'; c.lineWidth = S * 0.025;
      for (let k = -4; k <= 4; k++) { const o = k * rad / 4.5; c.beginPath(); c.moveTo(o, -Math.sqrt(Math.max(0, rad * rad - o * o))); c.lineTo(o, Math.sqrt(Math.max(0, rad * rad - o * o))); c.moveTo(-Math.sqrt(Math.max(0, rad * rad - o * o)), o); c.lineTo(Math.sqrt(Math.max(0, rad * rad - o * o)), o); c.stroke(); }
      c.fillStyle = '#5c564d'; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; c.beginPath(); c.arc(Math.cos(a) * rad, Math.sin(a) * rad, S * 0.16, 0, 7); c.fill(); }
      c.restore();
      const held = e.inv ? ROCKS.filter(k => e.inv[k]) : [];
      held.slice(0, 3).forEach((k, i) => { const s = S * 0.7; c.drawImage(icon(k), cx - s / 2 + (i - (held.length - 1) / 2) * S * 0.55, cy - s / 2, s, s); });
      if (!e.icon && e.caught > 0) glow(c, cx, cy, S * 1.4 * (1 - e.caught), 0.6, '160,220,255');
      break;
    }
    case 'thruster': {
      // engine block on top, two nozzles pointing south
      c.fillStyle = lg(c, px, py, px, py + h, '#9b9488', '#4f4a42'); rr(c, px + S * 0.15, py + S * 0.1, w - S * 0.3, h * 0.55, S * 0.25); c.fill();
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.06; for (let k = 1; k < 3; k++) { c.beginPath(); c.moveTo(px + S * 0.3, py + S * (0.35 + k * 0.45)); c.lineTo(px + w - S * 0.3, py + S * (0.35 + k * 0.45)); c.stroke(); }
      for (const nx of [w * 0.3, w * 0.7]) {
        c.fillStyle = lg(c, px + nx - S * 0.5, 0, px + nx + S * 0.5, 0, '#3a342d', '#8a8377'); c.beginPath(); c.moveTo(px + nx - S * 0.25, py + h * 0.6); c.lineTo(px + nx + S * 0.25, py + h * 0.6); c.lineTo(px + nx + S * 0.5, py + h - S * 0.05); c.lineTo(px + nx - S * 0.5, py + h - S * 0.05); c.closePath(); c.fill();
        c.fillStyle = '#1a1714'; c.beginPath(); c.ellipse(px + nx, py + h - S * 0.08, S * 0.45, S * 0.12, 0, 0, 7); c.fill();
        if (e.working && !e.icon) {
          const fl = S * (1.6 + Math.sin(t * 30 + nx) * 0.25), g = c.createLinearGradient(0, py + h, 0, py + h + fl);
          g.addColorStop(0, 'rgba(240,250,255,.95)'); g.addColorStop(0.3, 'rgba(140,200,255,.75)'); g.addColorStop(1, 'rgba(80,120,255,0)');
          c.fillStyle = g; c.beginPath(); c.moveTo(px + nx - S * 0.42, py + h - S * 0.06); c.lineTo(px + nx + S * 0.42, py + h - S * 0.06); c.lineTo(px + nx, py + h + fl); c.closePath(); c.fill();
          glow(c, px + nx, py + h + S * 0.3, S * 1.1, 0.5, '150,200,255');
        }
      }
      if (e.fuel && !e.icon) { const s = S * 0.6; c.drawImage(icon(e.fuel.item), cx - s / 2, py + S * 0.35, s, s); }
      break;
    }
    case 'deflector': {
      c.fillStyle = lg(c, px, py, px, py + h, '#8f8778', '#4b453d'); c.beginPath(); c.arc(cx, cy + S * 0.1, S * 0.85, 0, 7); c.fill();
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.06; c.stroke();
      c.save(); c.translate(cx, cy - S * 0.05); c.rotate((e.aim !== undefined ? e.aim : -Math.PI / 2) + Math.PI / 2);
      c.fillStyle = '#5c564d'; rr(c, -S * 0.42, -S * 0.3, S * 0.84, S * 0.7, S * 0.2); c.fill();
      c.fillStyle = '#3a342d'; c.fillRect(-S * 0.1, -S * 0.95, S * 0.2, S * 0.7);
      c.fillStyle = e.working ? '#bff0ff' : '#5f8aa0'; c.beginPath(); c.arc(0, -S * 0.95, S * 0.12, 0, 7); c.fill();
      c.restore();
      if (!e.icon && e.status === 'working') glow(c, cx, cy - S * 0.05, S * 0.5, 0.35, '120,220,255');
      break;
    }
    case 'drop-chute': {
      c.fillStyle = lg(c, px, py, px, py + h, '#9b9488', '#4f4a42'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.2); c.fill();
      c.save(); rr(c, px + S * 0.25, py + S * 0.25, w - S * 0.5, h - S * 0.5, S * 0.12); c.clip();
      c.fillStyle = '#d9a62e'; c.fillRect(px, py, w, h); c.fillStyle = '#2a2420';
      for (let k = -4; k < 8; k++) { c.beginPath(); c.moveTo(px + k * S * 0.3, py); c.lineTo(px + k * S * 0.3 + S * 0.15, py); c.lineTo(px + k * S * 0.3 + S * 0.15 + h, py + h); c.lineTo(px + k * S * 0.3 + h, py + h); c.fill(); }
      c.restore();
      c.fillStyle = '#1a1714'; rr(c, cx - S * 0.45, cy - S * 0.45, S * 0.9, S * 0.9, S * 0.1); c.fill();
      c.strokeStyle = e.status === 'working' ? '#8fe07a' : '#c9973f'; c.lineWidth = S * 0.08; const a = (time * 1.5) % 1;
      for (let k = 0; k < 2; k++) { const yy = cy - S * 0.25 + ((k * 0.5 + (e.status === 'working' ? a : 0)) % 1) * S * 0.4; c.beginPath(); c.moveTo(cx - S * 0.25, yy); c.lineTo(cx, yy + S * 0.18); c.lineTo(cx + S * 0.25, yy); c.stroke(); }
      break;
    }
  }
}
// item icons for what only platforms use (64x64 space, centred)
function drawPlatItem(g, item) {
  if (ROCKS.includes(item)) {
    const [d, m, l] = item === 'metal-rock' ? ['#3d4450', '#7c8696', '#d6dde8'] : item === 'ice-rock' ? ['#5a8aa6', '#bfe4f2', '#ffffff'] : ['#1c1916', '#3e352d', '#7a6a58'];
    g.fillStyle = d; g.beginPath(); g.moveTo(-22, 8); g.lineTo(-14, -16); g.lineTo(6, -22); g.lineTo(22, -8); g.lineTo(20, 14); g.lineTo(2, 22); g.lineTo(-16, 18); g.closePath(); g.fill();
    g.fillStyle = m; g.beginPath(); g.moveTo(-18, 4); g.lineTo(-12, -13); g.lineTo(5, -18); g.lineTo(17, -6); g.lineTo(14, 9); g.lineTo(-2, 14); g.closePath(); g.fill();
    g.fillStyle = l; g.beginPath(); g.moveTo(-10, -10); g.lineTo(2, -14); g.lineTo(-2, -6); g.closePath(); g.fill();
    if (item === 'metal-rock') { g.fillStyle = '#e8c272'; for (const [x, y] of [[6, 2], [-6, 6], [10, -8]]) { g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); } }
    return true;
  }
  if (item === 'hull-plate') {
    g.fillStyle = '#5c564d'; rr(g, -22, -18, 46, 42, 6); g.fill();
    g.fillStyle = '#9b9488'; rr(g, -24, -22, 46, 42, 6); g.fill();
    g.fillStyle = 'rgba(255,240,210,.3)'; g.fillRect(-20, -19, 38, 4);
    g.fillStyle = '#3a342d'; for (const [x, y] of [[-18, -16], [16, -16], [-18, 14], [16, 14]]) { g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); }
    g.fillStyle = '#d9a62e'; g.fillRect(-24, 12, 46, 6); g.fillStyle = '#2a2420'; for (let k = 0; k < 5; k++) g.fillRect(-22 + k * 10, 12, 4, 6);
    return true;
  }
  if (item === 'propellant-cell') {
    g.fillStyle = lg(g, -14, 0, 14, 0, '#3f7fc4', '#1d3a66'); rr(g, -13, -24, 26, 48, 8); g.fill();
    g.fillStyle = '#e8eef4'; g.fillRect(-13, -4, 26, 8); g.fillStyle = '#c9973f'; g.fillRect(-6, -29, 12, 6);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-9, -20, 4, 34);
    return true;
  }
  if (item === 'platform-keel') {
    g.strokeStyle = '#c9973f'; g.lineWidth = 3;
    g.fillStyle = '#9b9488'; rr(g, -10, -26, 20, 52, 5); g.fill();
    g.fillStyle = '#2d4f78'; for (const s of [-1, 1]) { g.fillRect(s > 0 ? 12 : -28, -18, 16, 36); g.strokeRect(s > 0 ? 12 : -28, -18, 16, 36); }
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1.5; for (let k = -12; k < 18; k += 6) { g.beginPath(); g.moveTo(-28, k); g.lineTo(-12, k); g.moveTo(12, k); g.lineTo(28, k); g.stroke(); }
    const dg = g.createRadialGradient(-2, -4, 1, 0, 0, 10); dg.addColorStop(0, '#d9f2ff'); dg.addColorStop(1, '#2d5878'); g.fillStyle = dg; g.beginPath(); g.arc(0, -2, 8, 0, 7); g.fill();
    return true;
  }
  return false;
}
