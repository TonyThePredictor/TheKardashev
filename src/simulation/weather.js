// The Kardashev: climate damage, storms and the defences against them; fission and fusion reactors.
// Each planet keeps its own climate damage, 0 to 100. Burning fuel, venting, strip mining, waste heat
// and launches raise it; time and scrubbers bring it down. The worse it gets, the worse the weather,
// and storms on the surface destroy what they hit unless a force field covers it. Underground is safe.
'use strict';

const CLIMATE = {
  burn: 7e-10,        // per joule of fuel burnt
  vent: 0.004,        // per unit of fluid vented
  strip: 0.0006,      // per ore dug with strip mining
  heat: 1.2e-10,      // per joule of power used while overclocked
  launch: 0.03,       // per rocket
  breaker: 0.02,      // per second a planet breaker works, on every world
  meltdown: 30,
  decay: 0.0004,      // per second, on its own
};
// storms: how long they last and what they do
const STORMS = {
  dust:      { name: 'Dust storm',  dur: 90, min: 25, text: 'Solar output drops by 60% until it passes.' },
  acid:      { name: 'Acid rain',   dur: 60, min: 25, text: 'Belts, pipes, poles and inserters in the open corrode and fall apart.' },
  lightning: { name: 'Lightning storm', dur: 60, min: 50, text: 'Strikes destroy what they hit. Lightning rods draw them off.' },
  super:     { name: 'Super-storm', dur: 70, min: 75, text: 'A storm cell crosses the base and wrecks everything in its path.' },
};
let CLIMATE_W = null; // the world being ticked, so burn() can charge it

// who: what the damage came from (none: you). Yours is tallied (w.emit), the rival's apart (w.remit), so the rival on that world blames you only for yours.
function climateAdd(w, n, who) {
  if (!w) return; w.climate = Math.max(0, Math.min(100, (w.climate || 0) + n));
  if (n > 0) { if (who === 'rival') w.remit = (w.remit || 0) + n; else if (!who) w.emit = (w.emit || 0) + n; } // 'nature' (eruptions) is nobody's
}
function climateOf(w) { return (w && w.climate) || 0; }
function weatherOf(w) { return w && w.wx && w.wx.cur; }
function solarFactor(w) { const s = weatherOf(w); return s && (s.kind === 'dust' || s.kind === 'super') ? 0.4 : 1; }
function stormActive(w) { return !!weatherOf(w); }

// ---- shields ----
function fieldsOn(P) { const r = []; for (const e of P.ents.values()) if (e.k === 'field' && e.on) r.push(e); return r; }
function shielded(fields, x, y) { return fields.some(f => Math.hypot(f.x + f.w / 2 - x, f.y + f.h / 2 - y) <= BUILD[f.type].range); }
function rodNear(P, x, y) { for (const e of P.ents.values()) if (e.k === 'rod' && Math.hypot(e.x + 0.5 - x, e.y + 0.5 - y) <= BUILD[e.type].range) return e; return null; }

function stormDestroy(P, e, why) {
  if (!P.ents.has(e.id)) return false;
  if (BUILD[e.type] && BUILD[e.type].rival) { stormHitsRival(P, e, why); return false; } // their towns suffer too, more slowly
  G.events.push({ type: 'fall', z: P.z, w: curWorldIdOf(P), e: { ...e } });
  if (ui_winEnt() === e) G.events.push({ type: 'closewin' });
  P.remove(e); dropPair(e); bump(G.stats, 'stormLosses');
  G.events.push({ type: 'stormhit', w: curWorldIdOf(P), x: e.x + e.w / 2, y: e.y + e.h / 2, item: e.type, why });
  return true;
}

// ---- the weather, per world ----
function pickStorm(c, w) {
  const r = Math.random();
  if (w && traitOf(w.id) === 'gas' && c < 50) return r < 0.75 ? 'lightning' : 'dust'; // a gas giant is never calm for long
  if (c >= 75) return r < 0.5 ? 'super' : r < 0.8 ? 'lightning' : 'acid';
  if (c >= 50) return r < 0.5 ? 'lightning' : r < 0.8 ? 'acid' : 'dust';
  return r < 0.5 ? 'dust' : 'acid';
}
function startStorm(w, kind, at) {
  const P = w.layers[0], d = STORMS[kind];
  const s = { kind, t: 0, dur: d.dur, hit: 0 };
  if (kind === 'super') {
    // the cell crosses the middle of the base: start off to one side, end off the other
    let cx = at ? at[0] : 0, cy = at ? at[1] : 0;
    if (!at) { let n = 0; for (const e of P.ents.values()) { if (BUILD[e.type].rival) continue; cx += e.x; cy += e.y; n++; } if (n) { cx /= n; cy /= n; } else { cx = P.W / 2; cy = P.H / 2; } }
    const a = Math.random() * Math.PI * 2, R = 40;
    s.x = cx - Math.cos(a) * R; s.y = cy - Math.sin(a) * R; s.vx = Math.cos(a) * 2 * R / d.dur; s.vy = Math.sin(a) * 2 * R / d.dur; s.r = 7;
  }
  w.wx.cur = s; w.wx.warned = false;
  G.events.push({ type: 'storm', kind, w: w.id });
  stormBlame(w, kind);
  return s;
}
function endStorm(w) { if (!w.wx || !w.wx.cur) return; const k = w.wx.cur.kind; w.wx.cur = null; G.events.push({ type: 'stormend', kind: k, w: w.id }); }
function tickWeather(w) {
  const P = w.layers[0];
  if (w.climate === undefined) w.climate = 0;
  climateAdd(w, -CLIMATE.decay * TICK);
  for (const e of P.ents.values()) if (e.k === 'scrubber' && e.working) climateAdd(w, -BUILD[e.type].clean * TICK);
  tickEco(w); tickSinkholes(w);
  const wx = w.wx || (w.wx = { next: G.time + 240 + Math.random() * 240, cur: null, warned: false });
  const c = w.climate;
  if (!wx.cur) {
    const gas = traitOf(w.id) === 'gas';
    if (c < 25 && !gas) { wx.next = Math.max(wx.next, G.time + 60); return; }
    if (!wx.warned && G.tech.done.meteorology && G.time > wx.next - 60) { wx.warned = true; wx.kind = pickStorm(c, w); G.events.push({ type: 'stormwarn', kind: wx.kind, w: w.id }); }
    if (G.time >= wx.next) startStorm(w, wx.kind || pickStorm(c, w));
    return;
  }
  const s = wx.cur; s.t += TICK;
  if (s.t >= s.dur) { wx.cur = null; wx.kind = null; wx.next = G.time + 600 - c * 4 + Math.random() * 120; G.events.push({ type: 'stormend', kind: s.kind, w: w.id }); return; }
  const fields = fieldsOn(P), ents = [...P.ents.values()];
  if (!ents.length) return;
  s.hit += TICK;
  if (s.kind === 'acid' && s.hit >= 5) {
    s.hit = 0;
    const open = ents.filter(e => ['belt', 'pipe', 'pole', 'inserter', 'splitter', 'rail'].includes(e.k) && !shielded(fields, e.x + 0.5, e.y + 0.5));
    if (open.length) stormDestroy(P, open[(Math.random() * open.length) | 0], 'acid');
  } else if (s.kind === 'lightning' && s.hit >= 3) {
    s.hit = 0;
    const e = ents[(Math.random() * ents.length) | 0], x = e.x + e.w / 2, y = e.y + e.h / 2;
    const rod = rodNear(P, x, y);
    if (rod) G.events.push({ type: 'strike', w: w.id, x: rod.x + 0.5, y: rod.y + 0.5, safe: true });
    else if (shielded(fields, x, y)) G.events.push({ type: 'strike', w: w.id, x, y, safe: true, field: true });
    else { G.events.push({ type: 'strike', w: w.id, x, y }); stormDestroy(P, e, 'lightning'); }
  } else if (s.kind === 'super') {
    s.x += s.vx * TICK; s.y += s.vy * TICK;
    if (s.hit >= 0.25) {
      s.hit = 0;
      for (const e of ents) {
        const x = e.x + e.w / 2, y = e.y + e.h / 2;
        if (Math.hypot(x - s.x, y - s.y) > s.r) continue;
        if (shielded(fields, x, y)) continue;
        stormDestroy(P, e, 'super');
      }
    }
  }
}

// ---- machines: force fields, scrubbers, reactors ----
// called from tickWorld for every layer; reactors add their output to the network capacity
function tickClimateMachines(P, w, sat, want) {
  for (const e of P.ents.values()) {
    const b = BUILD[e.type];
    if (e.k === 'field') {
      const storm = stormActive(w) && P.z === 0;
      want(e, storm ? b.stormPower : b.power);
      const f = sat(e); e.on = f >= 0.95; e.status = e.on ? (storm ? 'shielding' : 'working') : f > 0 ? 'lowpower' : 'nopower';
    } else if (e.k === 'scrubber') {
      want(e, b.power); const f = sat(e); e.working = f >= 0.5; e.status = e.working ? 'working' : 'nopower';
    } else if (e.k === 'reclaimer' && P.z === 0) tickReclaimer(P, w, e, sat, want);
  }
}
// fuel a reactor can still burn, in joules
function reactorFuel(e) { const b = BUILD[e.type]; return (e.energy || 0) + (e.fuel && e.fuel.item === b.fuelItem ? e.fuel.n * ITEMS[b.fuelItem].nfuel : 0); }
function reactorCap(e) {
  const b = BUILD[e.type];
  if (e.melted) return 0;
  if (reactorFuel(e) <= 0) { e.status = 'nofuel'; return 0; }
  if (b.spent && e.out && e.out.n >= ITEMS[b.spent].stack) { e.status = 'spentfull'; return 0; }
  return b.out;
}
function reactorBurn(e, load, w) {
  const b = BUILD[e.type], P = G.layers[-e.z];
  const use = b.out * load * TICK;
  e.load = load;
  if (use <= 0) { if (e.status !== 'nofuel' && e.status !== 'spentfull') e.status = 'idle'; return; }
  if (e.energy === undefined) e.energy = 0;
  while (e.energy < use && e.fuel && e.fuel.n > 0) {
    e.energy += ITEMS[b.fuelItem].nfuel; flowUsed(b.fuelItem); if (--e.fuel.n <= 0) e.fuel = null;
    if (b.spent) e.out ? e.out.n++ : e.out = { item: b.spent, n: 1 };
  }
  e.energy = Math.max(0, e.energy - use);
  e.status = 'working';
  // fission needs cooling water in proportion to its load, or it heats up
  if (b.cool) {
    const need = b.cool * load * TICK, got = fluidTake(e, 'water', need);
    const short = need > 0 ? 1 - got / need : 0;
    e.heat = Math.max(0, (e.heat || 0) + (short > 0.05 ? short * load * 4 : -2) * TICK);
    if (e.heat > 20) { e.status = 'overheat'; if (!e.warned) { e.warned = true; G.events.push({ type: 'overheat', w: w && w.id }); } } else if (e.heat < 5) e.warned = false;
    if (e.heat >= 100 && b.meltdown) meltdown(P, e, w);
  }
}
function meltdown(P, e, w) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2, R = 10;
  for (const o of [...P.ents.values()]) if (Math.hypot(o.x + o.w / 2 - cx, o.y + o.h / 2 - cy) <= R) stormDestroy(P, o, 'meltdown');
  climateAdd(w, CLIMATE.meltdown);
  bump(G.stats, 'meltdowns');
  G.events.push({ type: 'meltdown', x: cx, y: cy, w: w && w.id });
}

// ---- drawing: weather over the surface, and the shield domes ----
function drawWeather(c, P, ox, oy, S, time, CW, CH) {
  if (P.z !== 0) return;
  const w = G.worlds.find(x => x.layers[0] === P); if (!w) return;
  drawScars(c, P, w, ox, oy, S, CW, CH);
  // shields first, under the weather
  const storm = weatherOf(w);
  for (const f of P.ents.values()) if (f.k === 'field' && f.on) {
    const cx = ox + (f.x + f.w / 2) * S, cy = oy + (f.y + f.h / 2) * S, r = BUILD[f.type].range * S;
    const a = storm ? 0.22 + 0.08 * Math.sin(time * 6) : 0.08;
    const g = c.createRadialGradient(cx, cy, r * 0.6, cx, cy, r);
    g.addColorStop(0, `rgba(90,170,255,${a * 0.2})`); g.addColorStop(1, `rgba(120,200,255,${a})`);
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill();
    c.strokeStyle = `rgba(160,220,255,${a * 2})`; c.lineWidth = Math.max(1, S * 0.06); c.stroke();
  }
  if (!storm) return;
  const k = Math.min(1, storm.t / 4, (storm.dur - storm.t) / 4);
  if (storm.kind === 'dust') {
    c.fillStyle = `rgba(170,120,60,${0.35 * k})`; c.fillRect(0, 0, CW, CH);
    c.fillStyle = `rgba(220,180,120,${0.5 * k})`;
    for (let i = 0; i < 120; i++) { const x = ((i * 97 + time * 220) % (CW + 40)) - 20, y = (i * 53 + Math.sin(i + time) * 30) % CH; c.fillRect(x, y, 3, 1.5); }
  } else {
    const dark = storm.kind === 'acid' ? `rgba(60,80,30,${0.3 * k})` : `rgba(15,20,35,${0.45 * k})`;
    c.fillStyle = dark; c.fillRect(0, 0, CW, CH);
    c.strokeStyle = storm.kind === 'acid' ? `rgba(200,240,90,${0.45 * k})` : `rgba(180,200,230,${0.4 * k})`; c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i < 160; i++) { const x = (i * 131 + time * 90) % CW, y = (i * 71 + time * 700) % CH; c.moveTo(x, y); c.lineTo(x - 4, y + 14); }
    c.stroke();
  }
  if (storm.kind === 'super') {
    const cx = ox + storm.x * S, cy = oy + storm.y * S, r = storm.r * S;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r * 1.6);
    g.addColorStop(0, 'rgba(10,10,20,.75)'); g.addColorStop(0.6, 'rgba(20,24,40,.5)'); g.addColorStop(1, 'rgba(20,24,40,0)');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r * 1.6, 0, 7); c.fill();
    c.strokeStyle = 'rgba(200,210,240,.35)'; c.lineWidth = Math.max(1, S * 0.08);
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(cx, cy, r * (0.4 + i * 0.3), time * 3 + i, time * 3 + i + 2.2); c.stroke(); }
  }
  // lightning bolts live briefly
  for (const b of WX_BOLTS) {
    if (b.P !== P) continue;
    const x = ox + b.x * S, y = oy + b.y * S, a = Math.max(0, 1 - b.t / 0.35);
    c.strokeStyle = b.field ? `rgba(140,210,255,${a})` : `rgba(255,255,230,${a})`; c.lineWidth = Math.max(2, S * 0.1);
    c.beginPath(); let px = x + 30, py = y - CH; c.moveTo(px, py);
    for (let j = 1; j <= 8; j++) { const ny = py + (y - py) * j / 8 - (y - py) * (j - 1) / 8; px = x + (Math.sin(b.seed + j * 7) * 26) * (1 - j / 8); c.lineTo(px, y - (y - (y - CH)) * (1 - j / 8)); }
    c.lineTo(x, y); c.stroke();
    if (b.t < 0.08) { c.fillStyle = `rgba(255,255,240,${0.25 * a})`; c.fillRect(0, 0, CW, CH); }
  }
}
const WX_BOLTS = [];
function addBolt(P, x, y, field) { WX_BOLTS.push({ P, x, y, t: 0, seed: Math.random() * 100, field }); }
function tickBolts(dt) { for (let i = WX_BOLTS.length - 1; i >= 0; i--) { WX_BOLTS[i].t += dt; if (WX_BOLTS[i].t > 0.4) WX_BOLTS.splice(i, 1); } }

// ---- shortcuts with a real cost, and the clean paths around them ----
// A shortcut tech is a switch per planet: on by default once researched, so one world can run dirty
// while another stays clean. Clean-path techs give the slower answer to each shortcut.
// G.eco (saved): off[world][tech] = true when a shortcut is switched off there; scar[world] = strip-mined
// tiles (barren until reclaimed); planted[world] = tiles where nurseries or reclaimers grew a tree.
const ECO = {
  forest: 0.0015,     // per second, a planet's full original forest; less as it is cut down
  nursery: 0.0004,    // per second, each tree nursery while its young woods grow
  plantEvery: 6,      // seconds between saplings from one nursery
  reachN: 8,          // nursery reach in tiles
  reclaimEvery: 1.5,  // seconds per scarred tile a reclaimer heals
  reachR: 10,
  sinkEvery: 4,       // seconds between sinkholes in a rainstorm on scarred ground
  wheel: 100e3,       // watts from one water wheel
};
// the shortcut switches: what each one buys and what it costs
const SHORTCUTS = [
  { id: 'forced-draught', buys: 'Boilers feed 2.7 MW (three engines) instead of 1.8 MW.', costs: 'Every boiler smokes twice as much per joule.', clean: ['water-wheels', 'forestry'] },
  { id: 'gas-venting', buys: 'Distillers and vats vent surplus fluid instead of stopping.', costs: 'Every unit vented raises climate damage.', clean: [] },
  { id: 'strip-mining', buys: 'Electric drills dig twice as fast.', costs: 'Mined ground turns barren, and in rainstorms barren ground opens sinkholes under the drills.', clean: ['land-reclamation'] },
  { id: 'overclocking', buys: 'Every machine runs 30% faster.', costs: 'Waste heat from all power used raises climate damage.', clean: [] },
  { id: 'planet-breaking', buys: 'Planet breakers work at full speed.', costs: 'Debris storms raise climate damage on every world while one works.', clean: ['shielded-breaking'], needs: 'shielded-breaking' },
];
// looked up live: later files (planets.js) add their own shortcuts to SHORTCUTS
const SHORTCUT = new Proxy({}, { get: (_, id) => SHORTCUTS.find(s => s.id === id) });
function ecoState() { return G.eco || (G.eco = { off: {}, scar: {}, planted: {} }); }
function shortcutOn(id, w) {
  if (!G.tech.done[id]) return false;
  const wid = w ? w.id : G.player.w, off = ecoState().off[wid];
  return !(off && off[id]);
}
// can the player switch this one here? planet breaking needs Shielded breaking first
function shortcutSwitchable(id) { const s = SHORTCUT[id]; return !!s && !!G.tech.done[id] && (!s.needs || !!G.tech.done[s.needs]); }
function setShortcut(id, on, wid = G.player.w) {
  if (!SHORTCUT[id]) return 'unknown shortcut';
  if (!G.tech.done[id]) return `research ${TECH[id].name} first`;
  if (SHORTCUT[id].needs && !G.tech.done[SHORTCUT[id].needs]) return `research ${TECH[SHORTCUT[id].needs].name} first: until then it can only run flat out`;
  const off = ecoState().off; off[wid] = off[wid] || {};
  if (on) delete off[wid][id]; else off[wid][id] = true;
  G.events.push({ type: 'shortcut', id, on: !!on, w: wid });
  return '';
}
// weather that reaches past the buildings
function wxWalk(w) { const s = weatherOf(w); return s && (s.kind === 'dust' || s.kind === 'super') ? 0.7 : 1; }
function floodFactor(w) { const c = climateOf(w); return c >= 75 ? 2 : c >= 50 ? 1.5 : 1; }
function launchHold(w) { const s = weatherOf(w); return !!s && (s.kind === 'lightning' || s.kind === 'super'); }
const HOLD_MSG = 'grounded by the storm: rockets do not fly through lightning or a super-storm. Wait for it to pass, or bring climate damage down';
function siloHold(e) { const P = G.layers[-e.z] || G.planet; return launchHold(worldOf(curWorldIdOf(P))); }
function launchStrain() { return G.tech.done['clean-engines'] ? 0 : CLIMATE.launch; }
function boilerOut(w) { return BUILD.boiler.out * (shortcutOn('forced-draught', w) ? 1.5 : 1); }
function burnStrain(e) { return e.k === 'boiler' && shortcutOn('forced-draught', CLIMATE_W) ? 2 : 1; }
// strip mining scars the ground it digs
function scarTile(w, P, k, e) {
  if (!w || P.z !== 0) return;
  const sc = ecoState().scar, m = sc[w.id] || (sc[w.id] = {});
  // spoil: the pit spreads a tile past the drill's footprint
  if (e && Math.random() < 0.5) { const x = e.x - 1 + ((Math.random() * (e.w + 2)) | 0), y = e.y - 1 + ((Math.random() * (e.h + 2)) | 0); if (P.inb(x, y)) { const j = P.idx(x, y); if (!m[j] && !SOLID[P.tile[j]] && P.tile[j] < T_WATER) { m[j] = 1; if (P.feat[j] === 1) { P.feat[j] = 0; P.featGone.add(j); } if (P.tile[j] === T_GRASS || P.tile[j] === T_SAND) { P.tile[j] = T_DRY; P.changed.add(j); if (P.col) setTileCol(P, j); } } } }
  if (m[k]) return;
  m[k] = 1;
  if (P.tile[k] === T_GRASS || P.tile[k] === T_SAND) { P.tile[k] = T_DRY; P.changed.add(k); if (P.col) setTileCol(P, k); }
}
function plantTree(w, P, k) {
  P.feat[k] = 1; P.featGone.delete(k);
  const pl = ecoState().planted; (pl[w.id] || (pl[w.id] = [])).push(k);
}
// applied while a save loads, before the felled trees are taken away again
function ecoLoadWorld(w) {
  const P = w.layers[0], pl = ecoState().planted[w.id] || [];
  for (const k of pl) P.feat[k] = 1;
}
function treeCount(w) {
  const P = w.layers[0];
  if (w._trees === undefined || G.time - (w._treesT || 0) > 10) {
    let n = 0; for (let i = 0; i < P.feat.length; i++) if (P.feat[i] === 1) n++;
    w._trees = n; w._treesT = G.time;
    if (w._trees0 === undefined) w._trees0 = Math.max(1, n + P.featGone.size);
  }
  return w._trees;
}
function forestShare(w) { treeCount(w); return Math.min(1.5, w._trees / w._trees0); }
// a free tile a sapling can take: open ground, no building, not barren, not water
function plantable(P, k, scars) { const t = P.tile[k]; return (t === T_GRASS || t === T_DRY) && !P.feat[k] && !P.grid[k] && !(scars && scars[k]) && !P.ore[k]; }
function tickEco(w) {
  const P = w.layers[0];
  // standing forests soak up some of the damage
  if (P.feat) climateAdd(w, -ECO.forest * forestShare(w) * TICK);
  const scars = ecoState().scar[w.id];
  for (const e of P.ents.values()) {
    if (e.k === 'wheel') { e.status = e.net >= 0 ? 'working' : 'nopole'; e.working = e.net >= 0; continue; }
    if (e.k === 'nursery') {
      e.t = (e.t || 0) + TICK;
      if (e.t < ECO.plantEvery) continue;
      e.t = 0;
      let done = false;
      for (let tries = 0; tries < 24 && !done; tries++) {
        const x = e.x + 1 + Math.round((Math.random() * 2 - 1) * ECO.reachN), y = e.y + 1 + Math.round((Math.random() * 2 - 1) * ECO.reachN);
        if (!P.inb(x, y)) continue;
        const k = P.idx(x, y);
        if (plantable(P, k, scars)) { plantTree(w, P, k); done = true; G.events.push({ type: 'sapling', w: w.id, x: x + 0.5, y: y + 0.5 }); }
      }
      e.status = done ? 'planting' : 'woodsfull'; e.working = done;
      if (done) climateAdd(w, -ECO.nursery * ECO.plantEvery);
    }
  }
}
// reclaimers draw power, so they tick with the other climate machines
function tickReclaimer(P, w, e, sat, want) {
  const b = BUILD[e.type], scars = ecoState().scar[w.id];
  // the next barren tile in reach that no building stands on
  let pick = -1;
  if (scars) for (const ks in scars) { const k = +ks, x = k % P.W, y = (k / P.W) | 0; if (!P.grid[k] && Math.hypot(x + 0.5 - (e.x + 1.5), y + 0.5 - (e.y + 1.5)) <= ECO.reachR) { pick = k; break; } }
  if (pick < 0) { want(e, b.power * 0.05); e.status = 'noscars'; e.working = false; return; }
  want(e, b.power); const f = sat(e);
  if (!f) { e.status = 'nopower'; e.working = false; return; }
  e.status = 'reclaiming'; e.working = true;
  e.prog = (e.prog || 0) + TICK * f / ECO.reclaimEvery;
  if (e.prog < 1) return;
  e.prog = 0;
  const k = pick;
  delete scars[k];
  if (P.tile[k] === T_DRY) { P.tile[k] = T_GRASS; P.changed.add(k); if (P.col) setTileCol(P, k); }
  if (!P.ore[k] && !P.feat[k] && Math.random() < 0.5) plantTree(w, P, k);
  bump(G.stats, 'reclaimed');
  G.events.push({ type: 'sapling', w: w.id, x: k % P.W + 0.5, y: ((k / P.W) | 0) + 0.5 });
}
// rain on barren ground: sinkholes open under whatever stands on it
function tickSinkholes(w) {
  const s = weatherOf(w); if (!s || s.kind === 'dust') return;
  const scars = ecoState().scar[w.id]; if (!scars) return;
  s.sink = (s.sink || 0) + TICK;
  if (s.sink < ECO.sinkEvery) return;
  s.sink = 0;
  const P = w.layers[0], keys = Object.keys(scars); if (!keys.length) return;
  const fields = fieldsOn(P);
  for (let tries = 0; tries < 30; tries++) {
    const k = +keys[(Math.random() * keys.length) | 0], e = P.grid[k] && P.ents.get(P.grid[k] - 1);
    if (!e) continue;
    const x = k % P.W + 0.5, y = ((k / P.W) | 0) + 0.5;
    if (shielded(fields, x, y)) continue;
    G.events.push({ type: 'sinkhole', w: w.id, x, y });
    stormDestroy(P, e, 'sinkhole'); bump(G.stats, 'sinkholes');
    return;
  }
}
// the climate window: every planet's damage, what the weather does at each level, and the switches here
const RISK = [[0, 'Under 25%', 'Clear skies. A clean base never sees weather.'], [25, '25 to 50%', 'Dust storms dim solar panels and slow the engineer. Acid rain eats belts, pipes, poles and inserters in the open.'],
  [50, '50 to 75%', 'Lightning destroys what it hits. Caves flood half again as fast. Rockets stay grounded while it lasts.'], [75, 'Over 75%', 'Super-storms wreck everything in their path that no force field covers. Caves flood twice as fast.']];
function climateWinHTML(esc) {
  const w = curWorld(), c = climateOf(w), here = PLANET[w.id].name;
  const band = c >= 75 ? 3 : c >= 50 ? 2 : c >= 25 ? 1 : 0;
  let h = `<p class="dtl" style="margin:0 0 10px;color:#d4c6aa">Each planet keeps its own climate damage. Smoke, venting, strip mining, waste heat and launches raise it; forests, nurseries, scrubbers and time bring it down. The worse it gets, the worse the weather. Storms destroy buildings for good; underground is safe, and force fields hold them off while they have full power.</p>`;
  h += `<div class="cols"><div><h4>Planets</h4>${G.worlds.map(o => { const v = climateOf(o), s = weatherOf(o); return `<div style="display:flex;gap:10px;align-items:center;margin:4px 0"><b style="min-width:70px">${esc(PLANET[o.id].name)}</b><div class="bar" style="flex:1;height:10px"><i style="width:${v}%;background:${v >= 50 ? 'var(--bad)' : v >= 25 ? 'var(--copper)' : ''}"></i></div><span style="min-width:120px;font-size:13px">${Math.round(v)}%${s ? ' · ' + esc(STORMS[s.kind].name) : ''}</span></div>`; }).join('')}
    <p style="font-size:13px;color:var(--mute);margin:6px 0 0">Forest on ${esc(here)}: ${Math.round(forestShare(w) * 100)}% of what it was.${ecoState().scar[w.id] ? ` Barren ground from strip mining: ${Object.keys(ecoState().scar[w.id]).length} tiles.` : ''}</p>
    <h4 style="margin-top:12px">What the weather does</h4>${RISK.map((r, i) => `<div${i === band ? '' : ' class="dtl"'} style="margin:4px 0;${i === band ? 'color:var(--ink)' : 'color:var(--mute)'}"><b>${r[1]}${i === band ? ' · now' : ''}</b><div style="font-size:13px">${r[2]}</div></div>`).join('')}</div>`;
  h += `<div><h4>Shortcuts on ${esc(here)}</h4>`;
  const known = SHORTCUTS.filter(s => G.tech.done[s.id]);
  if (!known.length) h += `<p style="font-size:14px;color:var(--mute);margin:0">None researched. Shortcut techs are marked in the research tree: each one is faster, and each one costs climate damage for as long as it runs.</p>`;
  for (const s of known) {
    const on = shortcutOn(s.id, w), can = shortcutSwitchable(s.id);
    h += `<div style="padding:8px 0;border-top:1px solid rgba(201,151,63,.2)"><div style="display:flex;gap:8px;align-items:center"><b style="flex:1">${esc(TECH[s.id].name)}</b>${can ? `<button class="btn${on ? '' : ' primary'}" data-act="eco:${s.id}">${s.id === 'planet-breaking' ? (on ? 'Shield the breaking here' : 'Break fast here') : on ? 'Switch off here' : 'Switch on here'}</button>` : `<span style="font-size:12px;color:var(--mute)">always on until ${esc(s.needs && TECH[s.needs] ? TECH[s.needs].name : 'its clean tech')}</span>`}</div>
      <div style="font-size:13px;color:${on ? 'var(--copper)' : 'var(--mute)'}">${s.id === 'planet-breaking' ? (on ? 'Breaking fast.' : 'Shielded: half speed, no debris.') : on ? 'On.' : 'Off.'}<span class="dtl"> ${esc(s.buys)} ${esc(s.costs)}</span></div>${s.clean.length ? `<div class="dtl" style="font-size:12px;color:var(--mute)">Clean path: ${s.clean.map(id => esc(TECH[id].name) + (G.tech.done[id] ? ' ✓' : '')).join(', ')}</div>` : ''}</div>`;
  }
  return h + '</div></div>';
}
function drawEcoEnt(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2;
  if (e.k === 'wheel') {
    const [dx, dy] = DIRS[e.dir || 0], wx = cx + dx * S * 0.35, wy = cy + dy * S * 0.35;
    c.fillStyle = '#5a3d24'; c.fillRect(px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2);
    c.save(); c.translate(wx, wy); c.rotate((e.icon ? 0.3 : time * 1.6) * (dx || dy));
    c.strokeStyle = '#3a2615'; c.lineWidth = S * 0.08; c.beginPath(); c.arc(0, 0, S * 0.42, 0, 7); c.stroke();
    c.fillStyle = '#9a6d3f'; for (let k = 0; k < 8; k++) { c.rotate(Math.PI / 4); c.fillRect(-S * 0.05, S * 0.12, S * 0.1, S * 0.36); }
    c.fillStyle = '#c9973f'; c.beginPath(); c.arc(0, 0, S * 0.12, 0, 7); c.fill(); c.restore();
  } else if (e.k === 'nursery') {
    shadow(c, px, py, w, h, S);
    c.fillStyle = lg(c, px, py, px, py + h, '#7a5a3a', '#4a3420'); rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.15); c.fill();
    c.fillStyle = '#3b2a1a'; for (let j = 0; j < 3; j++) c.fillRect(px + S * 0.25, py + S * (0.35 + j * 0.5), w - S * 0.5, S * 0.22);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const x = px + S * (0.4 + i * 0.4), y = py + S * (0.42 + j * 0.5), g = 0.8 + 0.2 * Math.sin(time * 1.5 + i + j * 2); c.fillStyle = j % 2 ? '#5f9a46' : '#4d8a3a'; c.beginPath(); c.arc(x, y, S * 0.13 * g, 0, 7); c.fill(); }
  } else if (e.k === 'reclaimer') {
    shadow(c, px, py, w, h, S);
    c.fillStyle = lg(c, px, py, px, py + h, '#8a8f6a', '#4a4f34'); rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.2); c.fill();
    c.fillStyle = '#3c2c1c'; c.beginPath(); c.arc(cx, cy, S * 0.9, 0, 7); c.fill();
    c.save(); c.translate(cx, cy); c.rotate(e.working ? time * 2 : 0);
    c.strokeStyle = '#c9b48a'; c.lineWidth = S * 0.12; for (let k = 0; k < 3; k++) { c.rotate(Math.PI * 2 / 3); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(S * 0.4, S * 0.2, S * 0.75, 0); c.stroke(); }
    c.restore();
    c.fillStyle = '#5f9a46'; for (const [ox, oy] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) { c.beginPath(); c.arc(cx + ox * S, cy + oy * S, S * 0.18, 0, 7); c.fill(); }
  }
}

// barren strip-mined ground: dug-over earth with spoil, drawn where no building stands on it
function drawScars(c, P, w, ox, oy, S, CW, CH) {
  const sc = G.eco && G.eco.scar[w.id]; if (!sc) return;
  const x0 = Math.floor(-ox / S) - 1, y0 = Math.floor(-oy / S) - 1, x1 = x0 + CW / S + 2, y1 = y0 + CH / S + 2;
  for (const ks in sc) {
    const k = +ks, x = k % P.W, y = (k / P.W) | 0;
    if (x < x0 || x > x1 || y < y0 || y > y1 || P.grid[k]) continue;
    const px = ox + x * S, py = oy + y * S, h = hash2(x, y, 77);
    c.fillStyle = `rgba(${92 + h * 20 | 0},${66 + h * 12 | 0},40,.82)`; c.fillRect(px - 0.3, py - 0.3, S + 0.6, S + 0.6);
    if (S > 8) {
      c.fillStyle = 'rgba(40,26,14,.55)'; c.beginPath(); c.ellipse(px + S * (0.3 + h * 0.4), py + S * (0.35 + h * 0.3), S * 0.22, S * 0.12, h * 3, 0, 7); c.fill();
      c.fillStyle = 'rgba(170,140,100,.5)'; c.fillRect(px + S * h * 0.7, py + S * (1 - h) * 0.7, S * 0.12, S * 0.08);
    }
  }
}
