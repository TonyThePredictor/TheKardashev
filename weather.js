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

function climateAdd(w, n) { if (!w) return; w.climate = Math.max(0, Math.min(100, (w.climate || 0) + n)); }
function climateOf(w) { return (w && w.climate) || 0; }
function weatherOf(w) { return w && w.wx && w.wx.cur; }
function solarFactor(w) { const s = weatherOf(w); return s && (s.kind === 'dust' || s.kind === 'super') ? 0.4 : 1; }
function stormActive(w) { return !!weatherOf(w); }

// ---- shields ----
function fieldsOn(P) { const r = []; for (const e of P.ents.values()) if (e.k === 'field' && e.on) r.push(e); return r; }
function shielded(fields, x, y) { return fields.some(f => Math.hypot(f.x + f.w / 2 - x, f.y + f.h / 2 - y) <= BUILD[f.type].range); }
function rodNear(P, x, y) { for (const e of P.ents.values()) if (e.k === 'rod' && Math.hypot(e.x + 0.5 - x, e.y + 0.5 - y) <= BUILD[e.type].range) return e; return null; }

function stormDestroy(P, e, why) {
  if (!P.ents.has(e.id) || (BUILD[e.type] && BUILD[e.type].rival)) return false; // rival towns ride storms out
  G.events.push({ type: 'fall', z: P.z, w: curWorldIdOf(P), e: { ...e } });
  if (ui_winEnt() === e) G.events.push({ type: 'closewin' });
  P.remove(e); bump(G.stats, 'stormLosses');
  G.events.push({ type: 'stormhit', w: curWorldIdOf(P), x: e.x + e.w / 2, y: e.y + e.h / 2, item: e.type, why });
  return true;
}

// ---- the weather, per world ----
function pickStorm(c) {
  const r = Math.random();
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
  return s;
}
function endStorm(w) { if (!w.wx || !w.wx.cur) return; const k = w.wx.cur.kind; w.wx.cur = null; G.events.push({ type: 'stormend', kind: k, w: w.id }); }
function tickWeather(w) {
  const P = w.layers[0];
  if (w.climate === undefined) w.climate = 0;
  climateAdd(w, -CLIMATE.decay * TICK);
  for (const e of P.ents.values()) if (e.k === 'scrubber' && e.working) climateAdd(w, -BUILD[e.type].clean * TICK);
  const wx = w.wx || (w.wx = { next: G.time + 240 + Math.random() * 240, cur: null, warned: false });
  const c = w.climate;
  if (!wx.cur) {
    if (c < 25) { wx.next = Math.max(wx.next, G.time + 60); return; }
    if (!wx.warned && G.tech.done.meteorology && G.time > wx.next - 60) { wx.warned = true; wx.kind = pickStorm(c); G.events.push({ type: 'stormwarn', kind: wx.kind, w: w.id }); }
    if (G.time >= wx.next) startStorm(w, wx.kind || pickStorm(c));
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
    }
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
    e.energy += ITEMS[b.fuelItem].nfuel; if (--e.fuel.n <= 0) e.fuel = null;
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
