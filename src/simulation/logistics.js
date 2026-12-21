// The Kardashev: Computer Age logistics. Booster towers lend upgrade chips to
// nearby machines; drones fly items from provider to requester chests.
'use strict';

const NO_BOOST = { speed: 0, power: 0, prod: 0 };
// every half second: what each machine gets from the powered towers around it
function computeBoosts(P, sat) {
  const towers = [];
  for (const e of P.ents.values()) { e.boost = null; if (e.k === 'booster') towers.push(e); }
  for (const t of towers) {
    const f = sat(t); t.working = f > 0 && Object.keys(t.inv || {}).length > 0; if (!t.working) continue;
    const fx = { speed: 0, power: 0, prod: 0 };
    for (const it in t.inv) { const c = ITEMS[it].chip; if (!c) continue; for (let n = 0; n < t.inv[it]; n++) for (const k in c) fx[k] += c[k]; }
    const R = BUILD[t.type].range, seen = new Set();
    for (let y = t.y - R; y < t.y + t.h + R; y++) for (let x = t.x - R; x < t.x + t.w + R; x++) {
      const e = P.entAt(x, y); if (!e || seen.has(e) || !['assembler', 'chem', 'furnace', 'lab', 'drill', 'silo'].includes(e.k)) continue;
      seen.add(e); const b = e.boost || (e.boost = { speed: 0, power: 0, prod: 0 });
      for (const k in fx) b[k] += fx[k];
    }
  }
  peopleBoosts(P);
  for (const e of P.ents.values()) if (e.boost) { e.boost.speed = Math.max(-0.5, e.boost.speed); e.boost.power = Math.max(-0.8, e.boost.power); }
  traitBoosts(P); // the cold of an ice world
  playBoosts(P); // upgrades and overdrive (play.js)
}
function boostOf(e) { return e.boost || NO_BOOST; }
// yield chips: a share of a free extra product on every finished craft
function yieldBonus(e) { const p = boostOf(e).prod; if (!p) return 0; e.bonus = (e.bonus || 0) + p; if (e.bonus >= 1) { e.bonus -= 1; return 1; } return 0; }

// ---- drones ----
const DRONE = { speed: 8, carry: 4 };
function docksOf(P) { return [...P.ents.values()].filter(e => e.k === 'dock'); }
function inDock(d, e) { const R = BUILD[d.type].range, cx = d.x + d.w / 2, cy = d.y + d.h / 2; return Math.abs(e.x + 0.5 - cx) <= R && Math.abs(e.y + 0.5 - cy) <= R; }
function dronesOn(P) { return (G.drones || []).filter(f => f.z === P.z && f.w === curWorldIdOf(P)); }
function tickDrones(P, sat, want) {
  const docks = docksOf(P);
  if (docks.length && ((G.time * 60) | 0) % 20 === 0) {
    if (G.tech.done['builder-swarms']) dispatchBuilders(P, docks, sat);
    const chests = [...P.ents.values()].filter(e => e.k === 'chest' && BUILD[e.type].logi);
    const prov = chests.filter(c => BUILD[c.type].logi === 'provider'), reqs = chests.filter(c => BUILD[c.type].logi === 'requester' && c.req);
    for (const r of reqs) {
      const d = docks.find(d => inDock(d, r) && (d.inv.drone || 0) - (d.out || 0) > 0 && sat(d) > 0); if (!d) continue;
      const it = r.req.item, coming = dronesOn(P).filter(f => f.to === r.id && f.item === it).reduce((s, f) => s + f.n, 0);
      const short = r.req.n - (r.inv[it] || 0) - coming; if (short <= 0) continue;
      const p = prov.find(c => c.inv[it] > 0 && inDock(d, c)); if (!p) { r.status = 'nosupply'; continue; }
      const n = Math.min(DRONE.carry, short, p.inv[it]); invTake(p.inv, it, n); r.status = '';
      d.out = (d.out || 0) + 1;
      (G.drones || (G.drones = [])).push({ w: curWorldIdOf(P), z: P.z, dock: d.id, from: [p.x + 0.5, p.y + 0.5], src: p.id, to: r.id, tx: r.x + 0.5, ty: r.y + 0.5, x: d.x + d.w / 2, y: d.y + d.h / 2, item: it, n, leg: 0 });
    }
  }
  for (const d of docks) want(d, BUILD[d.type].power + (d.out || 0) * 30e3);
  for (const f of dronesOn(P)) {
    const tgt = f.leg === 0 ? f.from : f.leg === 1 ? [f.tx, f.ty] : (() => { const d = P.ents.get(f.dock); return d ? [d.x + d.w / 2, d.y + d.h / 2] : [f.x, f.y]; })();
    const dx = tgt[0] - f.x, dy = tgt[1] - f.y, l = Math.hypot(dx, dy), st = DRONE.speed * TICK;
    if (l > st) { f.x += dx / l * st; f.y += dy / l * st; continue; }
    f.x = tgt[0]; f.y = tgt[1];
    if (f.leg === 0) f.leg = 1;
    else if (f.leg === 1 && f.build) { buildGhost(P, f); f.n = 0; f.leg = 2; }
    else if (f.leg === 1) {
      // the chest that asked is gone (picked up, burnt, fallen in): the load goes back where it came from, or to the engineer
      const r = P.ents.get(f.to), back = !(r && r.inv) && P.ents.get(f.src);
      if (r && r.inv) invAdd(r.inv, f.item, f.n); else if (back && back.inv) invAdd(back.inv, f.item, f.n); else invAdd(G.inv, f.item, f.n);
      f.n = 0; f.leg = 2;
    }
    else { const d = P.ents.get(f.dock); if (d) d.out = Math.max(0, (d.out || 0) - 1); f.done = true; }
  }
  if (G.drones && G.drones.some(f => f.done)) G.drones = G.drones.filter(f => !f.done);
}

// ---- blueprints and builder swarms ----
// A blueprint is a saved group of buildings. Stamping one leaves ghosts:
// planned buildings that drones from a dock in range build, one by one,
// as soon as a chest in that dock's range holds the building.
const BP_SKIP = new Set(['hub', 'stairs', 'lift', 'rival']);
// the dir a building was placed with (non-rotating buildings keep dir 0 but may be turned on their side)
function placeDir(e) { return BUILD[e.type].rot ? e.dir : e.w !== BUILD[e.type].w ? 1 : 0; }
function bpCapture(P, x0, y0, x1, y1, name) {
  const ax = Math.min(x0, x1), ay = Math.min(y0, y1), bx = Math.max(x0, x1), by = Math.max(y0, y1), items = [];
  for (const e of P.ents.values()) {
    if (e.x < ax || e.y < ay || e.x + e.w - 1 > bx || e.y + e.h - 1 > by || BP_SKIP.has(e.k) || BUILD[e.type].link || !ITEMS[e.type]) continue;
    const it = { t: e.type, x: e.x - ax, y: e.y - ay, d: placeDir(e) };
    if (e.recipe) it.r = e.recipe; if (e.req) it.q = { ...e.req };
    if (e.filter) it.f = e.filter; if (e.prio === 'left' || e.prio === 'right') it.p = e.prio; // a sorting inserter's item, a splitter's filter and favoured side
    items.push(it);
  }
  if (!items.length) return null;
  // trim the box to what was caught
  const mx = Math.min(...items.map(i => i.x)), my = Math.min(...items.map(i => i.y));
  for (const i of items) { i.x -= mx; i.y -= my; }
  const w = Math.max(...items.map(i => i.x + P.dims(i.t, i.d)[0])), h = Math.max(...items.map(i => i.y + P.dims(i.t, i.d)[1]));
  const bp = { id: (G.blueprints.reduce((m, b) => Math.max(m, b.id), 0) + 1), name: name || `Blueprint ${G.blueprints.length + 1}`, w, h, items };
  G.blueprints.push(bp); return bp;
}
// a blueprint turned a quarter turn clockwise rot times
function bpTurned(bp, rot) {
  let w = bp.w, h = bp.h, items = bp.items.map(i => ({ ...i }));
  for (let r = 0; r < (rot & 3); r++) {
    items = items.map(i => { const [iw, ih] = BUILD[i.t].rot || BUILD[i.t].w !== BUILD[i.t].h ? [(i.d & 1) ? BUILD[i.t].h : BUILD[i.t].w, (i.d & 1) ? BUILD[i.t].w : BUILD[i.t].h] : [BUILD[i.t].w, BUILD[i.t].h];
      return { ...i, x: h - i.y - ih, y: i.x, d: BUILD[i.t].rot ? (i.d + 1) & 3 : BUILD[i.t].w !== BUILD[i.t].h ? (i.d + 1) & 1 : 0 }; });
    [w, h] = [h, w];
  }
  return { ...bp, w, h, items };
}
function ghostsOn(P) { const w = curWorldIdOf(P); return G.ghosts.filter(g => g.w === w && g.z === P.z); }
function ghostAt(P, x, y) { return ghostsOn(P).find(g => { const [w, h] = P.dims(g.t, g.d); return x >= g.x && x < g.x + w && y >= g.y && y < g.y + h; }) || null; }
let ghostId = 1;
// lay ghosts for a blueprint with its top-left corner at x, y. Returns how many were planned.
function bpStamp(P, bp, x, y, rot = 0) {
  const b = bpTurned(bp, rot), wid = curWorldIdOf(P), taken = new Set(), res = { planned: 0, already: 0, blocked: 0 };
  for (const g of ghostsOn(P)) { const [w, h] = P.dims(g.t, g.d); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) taken.add((g.y + j) * P.W + g.x + i); }
  for (const i of b.items) {
    const gx = x + i.x, gy = y + i.y, e = P.entAt(gx, gy);
    if (e && e.type === i.t && e.x === gx && e.y === gy) { res.already++; continue; }
    const [w, h] = P.dims(i.t, i.d); let clash = false;
    for (let j = 0; j < h && !clash; j++) for (let k = 0; k < w; k++) if (taken.has((gy + j) * P.W + gx + k)) { clash = true; break; }
    if (clash || !P.canPlace(i.t, gx, gy, i.d, true)) { res.blocked++; continue; }
    for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) taken.add((gy + j) * P.W + gx + k);
    while (G.ghosts.some(g => g.id === ghostId)) ghostId++;
    G.ghosts.push({ id: ghostId++, w: wid, z: P.z, t: i.t, x: gx, y: gy, d: i.d, r: i.r, q: i.q, f: i.f, p: i.p }); // a splitter's left and right are told along the way it runs, so they turn with the blueprint
    res.planned++;
  }
  return res;
}
function bpPreview(P, bp, x, y, rot) { const b = bpTurned(bp, rot); return b.items.map(i => ({ ...i, x: x + i.x, y: y + i.y, ok: P.canPlace(i.t, x + i.x, y + i.y, i.d, true) || (P.entAt(x + i.x, y + i.y) || {}).type === i.t })); }
// every 20 ticks: idle drones take buildings out of chests and fly them to ghosts
function dispatchBuilders(P, docks, sat) {
  const gs = ghostsOn(P); if (!gs.length) return;
  const chests = [...P.ents.values()].filter(e => e.k === 'chest' && BUILD[e.type].logi !== 'requester');
  let sent = 0;
  for (const g of gs) {
    if (g.busy) continue;
    if (!P.canPlace(g.t, g.x, g.y, g.d, true)) { g.wait = 'blocked'; continue; } // no drone flies a building out to a spot that is taken
    const ds = docks.filter(d => inDock(d, g) && (d.inv.drone || 0) - (d.out || 0) > 0 && sat(d) > 0.5);
    g.wait = ds.length ? 'nostock' : 'nodock';
    let d = null, src = null;
    for (const dd of ds) { src = chests.find(c => c.inv[g.t] > 0 && inDock(dd, c)); if (src) { d = dd; break; } }
    if (!src) continue;
    invTake(src.inv, g.t); g.busy = true; g.wait = ''; d.out = (d.out || 0) + 1;
    const [w, h] = P.dims(g.t, g.d);
    G.drones.push({ w: g.w, z: P.z, dock: d.id, from: [src.x + 0.5, src.y + 0.5], src: src.id, to: 0, build: g.id, tx: g.x + w / 2, ty: g.y + h / 2, x: d.x + d.w / 2, y: d.y + d.h / 2, item: g.t, n: 1, leg: 0 });
    if (++sent >= 12) break;
  }
}
function buildGhost(P, f) {
  const i = G.ghosts.findIndex(g => g.id === f.build), g = G.ghosts[i];
  const giveBack = () => { const s = P.ents.get(f.src); if (s && s.inv) invAdd(s.inv, f.item, f.n); };
  if (!g) { giveBack(); return; }
  g.busy = false;
  if (!P.canPlace(g.t, g.x, g.y, g.d, true)) { g.wait = 'blocked'; giveBack(); return; }
  const [w, h] = P.dims(g.t, g.d);
  for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) { const q = P.idx(g.x + k, g.y + j); if (P.feat[q]) { P.feat[q] = 0; if (P.z === 0) P.featGone.add(q); } }
  const e = P.place(g.t, g.x, g.y, g.d); e.net = -1; // joins a power network at the next rebuild
  ghostSettings(e, g);
  G.ghosts.splice(i, 1); bump(G.stats.built, g.t); bump(G.stats, 'droneBuilt');
  G.events.push({ type: 'dronebuilt', x: g.x + w / 2, y: g.y + h / 2, w: g.w, z: g.z });
}
// what a planned building carries over from the one it was copied from: recipe, request, filter, favoured side
function ghostSettings(e, g) {
  if (g.r && (e.k === 'assembler' || e.k === 'chem') && machineMakes(e.type, RECIPE[g.r])) e.recipe = g.r;
  if (g.q) e.req = { ...g.q };
  if (g.f && ITEMS[g.f] && (e.k === 'splitter' || BUILD[e.type].sort)) e.filter = g.f;
  if (g.p && e.k === 'splitter') e.prio = g.p;
}
function cancelGhost(g) { const i = G.ghosts.indexOf(g); if (i >= 0) G.ghosts.splice(i, 1); }
// blueprint under the cursor: centred on the hovered tile
function bpOrigin(bp, ui) { const b = bpTurned(bp, (ui.bp && ui.bp.rot) || 0); return { x: ui.hover.x - ((b.w - 1) >> 1), y: ui.hover.y - ((b.h - 1) >> 1) }; }
