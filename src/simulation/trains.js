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

// ---- semaphores: the track is cut into blocks, one train to a block ----
// A semaphore guards the rail it faces (or, failing that, any rail beside it): that rail is a gate.
// Blocks are the runs of rail between gates. A train may roll onto a gate only once the block
// beyond it is free of other trains and nobody else has claimed it. A junction semaphore also
// needs the next gate along the train's way to be clear, so trains never wait across a junction.
const RK = (x, y) => x + ',' + y;
function semaRail(P, e) {
  const [dx, dy] = DIRS[e.dir]; if (railAt(P, e.x + dx, e.y + dy)) return [e.x + dx, e.y + dy];
  for (const [ax, ay] of DIRS) if (railAt(P, e.x + ax, e.y + ay)) return [e.x + ax, e.y + ay];
  return null;
}
function railBlocks(P) {
  if (P.railBlocks) return P.railBlocks;
  const gates = new Map(), block = new Map();
  for (const e of P.ents.values()) {
    if (e.k !== 'sema') continue;
    const r = semaRail(P, e); if (!r) continue;
    const k = RK(...r), g = gates.get(k);
    if (!g) gates.set(k, { chain: !!BUILD[e.type].chain, ents: [e] }); else { g.ents.push(e); g.chain = g.chain && !!BUILD[e.type].chain; }
  }
  let n = 0;
  if (gates.size) for (const e of P.ents.values()) {
    if (e.k !== 'rail') continue; const k0 = RK(e.x, e.y); if (gates.has(k0) || block.has(k0)) continue;
    const id = n++, q = [[e.x, e.y]]; block.set(k0, id);
    while (q.length) { const [x, y] = q.pop(); for (const [nx, ny] of railNbrs(P, x, y)) { const k = RK(nx, ny); if (gates.has(k) || block.has(k)) continue; block.set(k, id); q.push([nx, ny]); } }
  }
  for (const t of trainsOn(P)) { t.resv = new Map(); t.cleared = new Set(); }
  return (P.railBlocks = { gates, block, n });
}
// which blocks each train stands in this tick
function blockOcc(P, RB) {
  const occ = new Map();
  for (const t of trainsOn(P)) for (const [x, y] of trainTiles(t)) { const b = RB.block.get(RK(x, y)); if (b === undefined) continue; if (!occ.has(b)) occ.set(b, new Set()); occ.get(b).add(t); }
  return occ;
}
function blockTaken(P, RB, occ, b, t) {
  const o = occ.get(b); if (o) for (const u of o) if (u !== t) return true;
  for (const u of trainsOn(P)) if (u !== t && u.resv && u.resv.has(b)) return true;
  return false;
}
// can train t pass the gate at path[i]? Returns the blocks it would claim, or null.
function gateClear(P, RB, occ, t, path, i, depth = 0) {
  let j = i + 1; while (j < path.length && RB.gates.has(RK(...path[j]))) j++;
  if (j >= path.length) return [];
  const b = RB.block.get(RK(...path[j]));
  if (b === undefined || blockTaken(P, RB, occ, b, t)) return null;
  const claim = [b];
  if (RB.gates.get(RK(...path[i])).chain && depth < 8) {
    let k = j; while (k < path.length && !RB.gates.has(RK(...path[k]))) k++;
    if (k < path.length) { const more = gateClear(P, RB, occ, t, path, k, depth + 1); if (!more) return null; claim.push(...more); t.cleared.add(RK(...path[k])); }
  }
  return claim;
}
function semaState(P, e) {
  const RB = railBlocks(P), r = semaRail(P, e); if (!r) return 'norail';
  const occ = blockOcc(P, RB);
  for (const [nx, ny] of railNbrs(P, r[0], r[1])) { const b = RB.block.get(RK(nx, ny)); if (b !== undefined && blockTaken(P, RB, occ, b, null)) return 'busy'; }
  return 'clear';
}

// shortest route over the rails, never turning straight back; with semaphores about, it steers round blocks other trains hold
function railPath(P, from, prev, goal, avoid) {
  const key = p => p[0] + ',' + p[1], gk = key(goal);
  if (key(from) === gk) return [];
  const dist = new Map([[key(from), 0]]), came = new Map([[key(from), null]]), heap = [[0, from]];
  const push = (d, p) => { heap.push([d, p]); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  while (heap.length) {
    const [d, c] = pop(), ck = key(c); if (d > dist.get(ck)) continue;
    if (ck === gk) { const path = []; let p = c; while (p && key(p) !== key(from)) { path.unshift(p); p = came.get(key(p)); } return path; }
    for (const n of railNbrs(P, c[0], c[1])) {
      if (c === from && prev && n[0] === prev[0] && n[1] === prev[1]) continue;
      const k = key(n), nd = d + 1 + (avoid ? avoid(n) : 0);
      if (dist.has(k) && dist.get(k) <= nd) continue;
      dist.set(k, nd); came.set(k, c); push(nd, n);
    }
  }
  return null;
}
// route for a train: round other trains' blocks when the track is signalled
function trainRoute(P, t, from, prev, goal) {
  const RB = railBlocks(P);
  let avoid = null;
  if (RB.gates.size) { const occ = blockOcc(P, RB); avoid = n => { const b = RB.block.get(RK(...n)); return b !== undefined && blockTaken(P, RB, occ, b, t) ? 40 : 0; }; }
  return railPath(P, from, prev, goal, avoid);
}
// drop claims on blocks the train has passed through, and claims it no longer needs
function trainForget(t) { if (t.resv) for (const [b, inn] of t.resv) if (!inn) t.resv.delete(b); if (t.cleared) t.cleared.clear(); }
function tickTrains(P) {
  const all = stopsOf(P), stops = all, RB = railBlocks(P), sig = RB.gates.size > 0, occ = sig ? blockOcc(P, RB) : null;
  const open = i => stops[i] && !stops[i].closed;
  for (const t of trainsOn(P)) {
    const L = t;
    if (!t.resv) t.resv = new Map(); if (!t.cleared) t.cleared = new Set();
    // claims: mark blocks entered; let go of those left behind
    if (sig) { const mine = new Set(); for (const [b, set] of occ) if (set.has(t)) mine.add(b); for (const [b, inn] of t.resv) { if (mine.has(b)) t.resv.set(b, true); else if (inn) t.resv.delete(b); } }
    // fuel
    const burnFor = j => { if (L.energy < j && L.fuel) { L.energy += ITEMS[L.fuel.item].fuel; if (--L.fuel.n <= 0) L.fuel = null; } if (L.energy <= 0) return 0; const f = Math.min(1, L.energy / j); L.energy -= j * f; return f; };
    if (!stops.length) { t.state = 'nostop'; t.v = 0; continue; }
    if (t.stop < 0 || t.stop >= stops.length) t.stop = 0;
    if (t.state === 'stopped') {
      t.waitT += TICK; t.idleT += TICK;
      const hold = stops[t.stop] && stops[t.stop].holdTrain; // a wired station can keep the train until its condition says go
      if (hold ? hold === 'go' && t.waitT > 1 : t.idleT > TRAIN.wait || t.waitT > TRAIN.maxWait) { t.state = 'go'; t.stop = (t.stop + 1) % stops.length; t.path = null; trainForget(t); }
      continue;
    }
    // stations switched off by their wire condition are skipped
    if (!open(t.stop)) {
      let k = 1; while (k < stops.length && !open((t.stop + k) % stops.length)) k++;
      if (k >= stops.length) { t.state = 'closed'; t.v = 0; t.path = null; if (!t.next) continue; } else { t.stop = (t.stop + k) % stops.length; t.path = null; trainForget(t); }
    }
    const target = stopRail(P, stops[t.stop]);
    if (!target) { t.state = 'nopath'; t.v = 0; continue; }
    if (!t.next) {
      if (!t.path || !t.path.length) { t.path = trainRoute(P, t, t.trail[0], t.trail[1], target); trainForget(t); }
      if (t.path === null) { // no way ahead: turn the train round and try from the other end
        const tiles = []; for (let i = 0; i < t.cars; i++) { const p = carPos(t, i); tiles.push([Math.floor(p.x), Math.floor(p.y)]); }
        tiles.reverse();
        const back = trainRoute(P, t, tiles[0], tiles[1], target);
        // stops on another line can't be reached: move on to the next stop in the list
        if (back) { t.trail = tiles; t.invs.reverse(); t.path = back; t.prog = 0; t.v = 0; trainForget(t); } else { t.state = 'nopath'; t.v = 0; t.stop = (t.stop + 1) % stops.length; t.path = null; continue; }
        if (!t.path.length) { t.state = 'stopped'; t.waitT = 0; t.idleT = 0; continue; }
      }
      if (!t.path.length) { t.state = 'stopped'; t.waitT = 0; t.idleT = 0; t.v = 0; G.events.push({ type: 'trainstop', id: t.id }); continue; }
      const n = t.path[0];
      const block = trainOnTile(P, n[0], n[1]);
      if (block && block !== t) { t.state = 'blocked'; t.v = 0; t.redT = (t.redT || 0) + TICK; if (t.redT > 6 + (t.id % 4)) { t.redT = 0; turnRound(P, RB, occ, t, target); } continue; }
      if (sig && !passGate(P, RB, occ, t, 0)) { waitAtGate(P, RB, occ, t, target); continue; }
      t.next = t.path.shift(); t.prog = 0;
    }
    t.state = 'moving'; t.gateT = 0; t.redT = 0;
    const left = (t.path ? t.path.length : 0) + (1 - t.prog);
    let want = Math.min(TRAIN.top, Math.sqrt(2 * TRAIN.brake * Math.max(0, left)) + 0.3);
    // look ahead: claim the blocks past the gates in braking range, and brake for a gate that stays red
    if (sig && t.path) {
      const reach = t.v * t.v / (2 * TRAIN.brake) + 8; // claim early, so a train can still pick the other track before it is past the junction
      for (let i = 0; i < t.path.length && i + (1 - t.prog) <= reach + 1; i++) {
        const k = RK(...t.path[i]); if (!RB.gates.has(k) || t.cleared.has(k)) continue;
        if (!passGate(P, RB, occ, t, i)) {
          // red ahead: look for a way round the held block while there is still time to take it
          if (G.time - (t.rpT || -9) > 0.5) { t.rpT = G.time; const old = t.path; if (replan(P, RB, occ, t, target) && t.path !== old) break; }
          want = Math.min(want, Math.sqrt(2 * TRAIN.brake * Math.max(0, i + (1 - t.prog)))); break;
        }
      }
    }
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
        if (sig && !passGate(P, RB, occ, t, 0)) { t.prog = 0; t.v = 0; break; }
        t.next = t.path.shift();
      } else { t.prog = 0; }
    }
  }
}
// path[i] is a gate the train wants to roll onto: claim the way, or say no
function passGate(P, RB, occ, t, i) {
  const k = RK(...t.path[i]);
  if (!RB.gates.has(k) || t.cleared.has(k)) return true;
  const claim = gateClear(P, RB, occ, t, t.path, i);
  if (!claim) return false;
  t.cleared.add(k); for (const b of claim) if (!t.resv.has(b)) t.resv.set(b, false);
  return true;
}
// a fresh route from where the train is, keeping its claim on the gate it is already rolling onto
function replan(P, RB, occ, t, target) {
  const from = t.next || t.trail[0], prev = t.next ? t.trail[0] : t.trail[1];
  const np = trainRoute(P, t, from, prev, target); if (!np) return false;
  const same = t.path && np.length === t.path.length && np.every((q, i) => q[0] === t.path[i][0] && q[1] === t.path[i][1]);
  if (same) return true;
  trainForget(t);
  if (t.next && RB.gates.has(RK(...t.next))) { const claim = gateClear(P, RB, occ, t, [t.next, ...np], 0); t.cleared.add(RK(...t.next)); if (claim) for (const b of claim) if (!t.resv.has(b)) t.resv.set(b, false); }
  t.path = np; return true;
}
// red ahead: wait; every two seconds look for another way round the held block,
// and if two trains hold each other up for long, turn round (every train has a locomotive at each end)
function waitAtGate(P, RB, occ, t, target) {
  t.state = 'signal'; t.v = 0; t.gateT = (t.gateT || 0) + TICK; t.redT = (t.redT || 0) + TICK;
  if (t.gateT > 2) { t.gateT = 0; replan(P, RB, occ, t, target); }
  if (t.redT > 6 + (t.id % 4)) { t.redT = 0; turnRound(P, RB, occ, t, target); }
}
function turnRound(P, RB, occ, t, target) {
  {
    const tiles = []; for (let i = 0; i < t.cars; i++) { const p = carPos(t, i); tiles.push([Math.floor(p.x), Math.floor(p.y)]); }
    tiles.reverse();
    let back = trainRoute(P, t, tiles[0], tiles[1], target), skip = 0;
    // no way round to its station: serve the next one it can reach going the other way
    const stops = stopsOf(P);
    for (let k = 1; (!back || !back.length) && k < stops.length; k++) { const r = stopRail(P, stops[(t.stop + k) % stops.length]); if (!r || stops[(t.stop + k) % stops.length].closed) continue; back = trainRoute(P, t, tiles[0], tiles[1], r); skip = k; }
    if (back && back.length) { if (skip) t.stop = (t.stop + skip) % stops.length; const keep = { cleared: t.cleared }; t.cleared = new Set(); const first = back.findIndex(q => RB.gates.has(RK(...q)));
      if (first < 0 || gateClear(P, RB, occ, t, back, first)) { t.trail = tiles; t.invs.reverse(); t.path = back; t.prog = 0; t.v = 0; trainForget(t); t.state = 'moving'; }
      else t.cleared = keep.cleared; }
  }
}
// inserters touching a stopped wagon reset its idle timer so it waits while loading
function wagonBusy(w) { if (w && w.train) w.train.idleT = 0; }
