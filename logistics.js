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
  for (const e of P.ents.values()) if (e.boost) { e.boost.speed = Math.max(-0.5, e.boost.speed); e.boost.power = Math.max(-0.8, e.boost.power); }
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
    const chests = [...P.ents.values()].filter(e => e.k === 'chest' && BUILD[e.type].logi);
    const prov = chests.filter(c => BUILD[c.type].logi === 'provider'), reqs = chests.filter(c => BUILD[c.type].logi === 'requester' && c.req);
    for (const r of reqs) {
      const d = docks.find(d => inDock(d, r) && (d.inv.drone || 0) - (d.out || 0) > 0 && sat(d) > 0); if (!d) continue;
      const it = r.req.item, coming = dronesOn(P).filter(f => f.to === r.id && f.item === it).reduce((s, f) => s + f.n, 0);
      const short = r.req.n - (r.inv[it] || 0) - coming; if (short <= 0) continue;
      const p = prov.find(c => c.inv[it] > 0 && inDock(d, c)); if (!p) { r.status = 'nosupply'; continue; }
      const n = Math.min(DRONE.carry, short, p.inv[it]); invTake(p.inv, it, n); r.status = '';
      d.out = (d.out || 0) + 1;
      (G.drones || (G.drones = [])).push({ w: curWorldIdOf(P), z: P.z, dock: d.id, from: [p.x + 0.5, p.y + 0.5], to: r.id, tx: r.x + 0.5, ty: r.y + 0.5, x: d.x + d.w / 2, y: d.y + d.h / 2, item: it, n, leg: 0 });
    }
  }
  for (const d of docks) want(d, BUILD[d.type].power + (d.out || 0) * 30e3);
  for (const f of dronesOn(P)) {
    const tgt = f.leg === 0 ? f.from : f.leg === 1 ? [f.tx, f.ty] : (() => { const d = P.ents.get(f.dock); return d ? [d.x + d.w / 2, d.y + d.h / 2] : [f.x, f.y]; })();
    const dx = tgt[0] - f.x, dy = tgt[1] - f.y, l = Math.hypot(dx, dy), st = DRONE.speed * TICK;
    if (l > st) { f.x += dx / l * st; f.y += dy / l * st; continue; }
    f.x = tgt[0]; f.y = tgt[1];
    if (f.leg === 0) f.leg = 1;
    else if (f.leg === 1) { const r = P.ents.get(f.to); if (r && r.inv) invAdd(r.inv, f.item, f.n); f.n = 0; f.leg = 2; }
    else { const d = P.ents.get(f.dock); if (d) d.out = Math.max(0, (d.out || 0) - 1); f.done = true; }
  }
  if (G.drones && G.drones.some(f => f.done)) G.drones = G.drones.filter(f => !f.done);
}
