// The Kardashev: rails and freight trains. Rails join their four neighbours;
// a train runs from station to station on the shortest track, and inserters
// load and unload its wagons while it waits.
'use strict';

const TRAIN = { accel: 2, brake: 3, top: 9, power: 600e3, wait: 4, maxWait: 30 };
const CAR_GAP = 1.0;

function railAt(P, x, y) { const e = P.entAt(x, y); return e && e.k === 'rail' ? e : null; }
function railNbrs(P, x, y) { const r = []; for (const [dx, dy] of DIRS) if (railAt(P, x + dx, y + dy)) r.push([x + dx, y + dy]); return r; }
// the rail tile a station serves: a rail beside it
function stopRail(P, s) { for (const [dx, dy] of DIRS) if (railAt(P, s.x + dx, s.y + dy)) return [s.x + dx, s.y + dy]; return null; }
function trainsOn(P) { return (G.trains || []).filter(t => t.w === curWorldIdOf(P) && t.z === P.z); }
function curWorldIdOf(P) { for (const w of G.worlds) if (w.layers.includes(P)) return w.id; return G.player.w; }
function stopsOf(P) { return [...P.ents.values()].filter(e => e.k === 'stop').sort((a, b) => a.id - b.id); }

// place a train: locomotive on the tile, wagons and a rear locomotive trail back along the rails
function placeTrain(P, x, y, dir, wagons = 2) {
  if (!railAt(P, x, y)) return null;
  const trail = [[x, y]], seen = new Set([x + ',' + y]);
  let cx = x, cy = y, pref = (dir + 2) & 3;
  while (trail.length < wagons + 3) { // a locomotive at each end, so it can run both ways
    let nx = null;
    const back = [cx + DIRS[pref][0], cy + DIRS[pref][1]];
    if (railAt(P, ...back) && !seen.has(back.join(','))) nx = back;
    else for (const n of railNbrs(P, cx, cy)) if (!seen.has(n.join(','))) { nx = n; break; }
    if (!nx) break;
    pref = DIRS.findIndex(([dx, dy]) => dx === nx[0] - cx && dy === nx[1] - cy);
    trail.push(nx); seen.add(nx.join(',')); cx = nx[0]; cy = nx[1];
  }
  if (trail.length < wagons + 3) return null;
  const t = { id: (G.trainId = (G.trainId || 0) + 1), w: curWorldIdOf(P), z: P.z, cars: wagons + 2, invs: Array.from({ length: wagons }, () => ({})),
    fuel: null, energy: 0, trail, next: null, prog: 0, v: 0, stop: -1, state: 'wait', waitT: 0, idleT: 0, path: [], fwd: dir };
  (G.trains || (G.trains = [])).push(t);
  return t;
}

// where along the track a car sits: distance from the front of the polyline
function trainPoly(t) { return t.next ? [t.next, ...t.trail] : t.trail; }
function pointAt(poly, d) {
  const i = Math.min(poly.length - 2, Math.max(0, Math.floor(d))), f = Math.min(1, d - i);
  const a = poly[i], b = poly[i + 1] || a;
  return { x: a[0] + (b[0] - a[0]) * f + 0.5, y: a[1] + (b[1] - a[1]) * f + 0.5, ang: Math.atan2(a[1] - b[1], a[0] - b[0]) };
}
function carPos(t, i) { const off = t.next ? 1 - t.prog : 0; return pointAt(trainPoly(t), off + i * CAR_GAP); }
// tiles a train covers
function trainTiles(t) { const r = []; for (let i = 0; i < t.cars; i++) { const p = carPos(t, i); r.push([Math.floor(p.x), Math.floor(p.y)]); } if (t.next) r.push(t.next); return r; }
function trainOnTile(P, x, y) { for (const t of trainsOn(P)) for (const [a, b] of trainTiles(t)) if (a === x && b === y) return t; return null; }
// a wagon an inserter can reach: only while the train stands at a station
function wagonAt(P, x, y) {
  for (const t of trainsOn(P)) {
    if (t.state !== 'stopped') continue;
    for (let i = 1; i < t.cars - 1; i++) { const p = carPos(t, i); if (Math.floor(p.x) === x && Math.floor(p.y) === y) return wagonObj(t, i - 1); }
  }
  return null;
}
function wagonObj(t, i) { return { k: 'wagon', type: 'cargo-wagon', inv: t.invs[i], train: t }; }

// breadth-first route over the rails, never turning straight back
function railPath(P, from, prev, goal) {
  const key = p => p[0] + ',' + p[1], gk = key(goal);
  if (key(from) === gk) return [];
  const came = new Map([[key(from), null]]), q = [from];
  while (q.length) {
    const c = q.shift();
    for (const n of railNbrs(P, c[0], c[1])) {
      const k = key(n); if (came.has(k)) continue;
      if (c === from && prev && n[0] === prev[0] && n[1] === prev[1]) continue;
      came.set(k, c); if (k === gk) { const path = [n]; let p = c; while (p && key(p) !== key(from)) { path.unshift(p); p = came.get(key(p)); } return path; }
      q.push(n);
    }
  }
  return null;
}

function tickTrains(P) {
  const stops = stopsOf(P);
  for (const t of trainsOn(P)) {
    const L = t;
    // fuel
    const burnFor = j => { if (L.energy < j && L.fuel) { L.energy += ITEMS[L.fuel.item].fuel; if (--L.fuel.n <= 0) L.fuel = null; } if (L.energy <= 0) return 0; const f = Math.min(1, L.energy / j); L.energy -= j * f; return f; };
    if (!stops.length) { t.state = 'nostop'; t.v = 0; continue; }
    if (t.stop < 0 || t.stop >= stops.length) t.stop = 0;
    const target = stopRail(P, stops[t.stop]);
    if (t.state === 'stopped') {
      t.waitT += TICK; t.idleT += TICK;
      if (t.idleT > TRAIN.wait || t.waitT > TRAIN.maxWait) { t.state = 'go'; t.stop = (t.stop + 1) % stops.length; t.path = null; }
      continue;
    }
    if (!target) { t.state = 'nopath'; t.v = 0; continue; }
    if (!t.next) {
      if (!t.path || !t.path.length) t.path = railPath(P, t.trail[0], t.trail[1], target);
      if (t.path === null) { // no way ahead: turn the train round and try from the other end
        const tiles = []; for (let i = 0; i < t.cars; i++) { const p = carPos(t, i); tiles.push([Math.floor(p.x), Math.floor(p.y)]); }
        tiles.reverse();
        const back = railPath(P, tiles[0], tiles[1], target);
        // stops on another line can't be reached: move on to the next stop in the list
        if (back) { t.trail = tiles; t.invs.reverse(); t.path = back; t.prog = 0; t.v = 0; } else { t.state = 'nopath'; t.v = 0; t.stop = (t.stop + 1) % stops.length; t.path = null; continue; }
        if (!t.path.length) { t.state = 'stopped'; t.waitT = 0; t.idleT = 0; continue; }
      }
      if (!t.path.length) { t.state = 'stopped'; t.waitT = 0; t.idleT = 0; t.v = 0; G.events.push({ type: 'trainstop', id: t.id }); continue; }
      const n = t.path[0];
      const block = trainOnTile(P, n[0], n[1]);
      if (block && block !== t) { t.state = 'blocked'; t.v = 0; continue; }
      t.next = t.path.shift(); t.prog = 0;
    }
    t.state = 'moving';
    const left = (t.path ? t.path.length : 0) + (1 - t.prog);
    const want = Math.min(TRAIN.top, Math.sqrt(2 * TRAIN.brake * Math.max(0, left)) + 0.3);
    const f = t.v < want ? burnFor(TRAIN.power * TICK) : 1;
    if (!f && t.v < 0.05) { t.state = 'nofuel'; continue; }
    t.v = t.v < want ? Math.min(want, t.v + TRAIN.accel * TICK * f) : Math.max(want, t.v - TRAIN.brake * TICK);
    t.prog += t.v * TICK;
    while (t.prog >= 1 && t.next) {
      t.prog -= 1; t.trail.unshift(t.next); t.trail.length = Math.min(t.trail.length, t.cars + 2);
      t.next = null;
      if (t.path && t.path.length) {
        const n = t.path[0], block = trainOnTile(P, n[0], n[1]);
        if (block && block !== t) { t.prog = 0; t.v = 0; break; }
        if (!railAt(P, n[0], n[1])) { t.path = null; t.prog = 0; break; }
        t.next = t.path.shift();
      } else { t.prog = 0; }
    }
  }
}
// inserters touching a stopped wagon reset its idle timer so it waits while loading
function wagonBusy(w) { if (w && w.train) w.train.idleT = 0; }
