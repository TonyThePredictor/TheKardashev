/* global G, ST, BUILD, N, E, S, W, beltInsert, pickUp, GAP */
// Belts: speed, room, lanes, corners, side-loading, tunnels and splitters.
export const BELTS = [
  // an item rides 10 tiles of belt in 10 / 1.875 s; a fast belt takes half that
  { name: 'belt-speed', run() {
    ST.yard({ power: false }); G.tech.done.logistics = true;
    const time = (type, row) => { const bs = ST.belts(0, row, E, 11, type); beltInsert(bs[0], 'iron-plate', 0, 1); return ST.until(() => bs[10].items.length > 0, 20); };
    const slow = time('belt', 0), fast = time('fast-belt', 2);
    return [ST.close(slow, 10 / 1.875, 0.03) && ST.close(fast, 10 / 3.75, 0.05), `10 tiles: belt ${slow.toFixed(2)} s (5.33), fast belt ${fast.toFixed(2)} s (2.67)`];
  } },
  // a full belt carries 7.5 items a second on each lane
  { name: 'belt-throughput', run() {
    ST.yard({ power: false });
    const bs = ST.belts(0, 0, E, 6); ST.sink(6, 0, E); let fed = 0;
    const go = s => { for (let i = 0; i < s * 60; i++) { for (const l of [0, 1]) if (beltInsert(bs[0], 'iron-plate', 0, l)) fed++; ST.tick(); } };
    go(10); fed = 0; go(60);
    return [ST.close(fed / 60, 15, 0.01), `${(fed / 60).toFixed(2)} items a second through a full belt (15 expected)`];
  } },
  // a blocked belt fills to 4 items a lane a tile and loses nothing
  { name: 'belt-fills-up', run() {
    ST.yard({ power: false });
    const bs = ST.belts(0, 0, E, 10); let fed = 0;
    for (let i = 0; i < 60 * 60; i++) { for (const l of [0, 1]) if (beltInsert(bs[0], l ? 'iron-plate' : 'copper-plate', 0, l)) fed++; ST.tick(); }
    const on = bs.reduce((s, b) => s + b.items.length, 0), gaps = bs.every(b => [0, 1].every(l => { const p = b.items.filter(i => i.lane === l).map(i => i.pos).sort((a, c) => a - c); return p.every((v, i) => !i || v - p[i - 1] >= GAP - 0.002); }));
    return [on === 80 && fed === 80 && gaps, `${on} items on 10 blocked tiles (80 expected), ${fed} went on, spacing kept: ${gaps}`];
  } },
  // each lane keeps its own items down a straight line and round a corner
  { name: 'lanes-stay-apart', run() {
    ST.yard({ power: false });
    const a = ST.belts(0, 0, E, 5), b = ST.belts(5, 0, S, 5), c = ST.belts(5, 5, W, 5); let k = 0;
    for (let i = 0; i < 40 * 60; i++) { if (i % 20 === 0 && k < 40) { beltInsert(a[0], 'iron-plate', 0, 1); beltInsert(a[0], 'copper-plate', 0, 0); k++; } ST.tick(); }
    const all = [...a, ...b, ...c].flatMap(x => x.items), mixed = all.filter(i => (i.item === 'iron-plate') !== (i.lane === 1)).length;
    const end = c[4].items.length;
    return [all.length === 80 && !mixed && end === 8 && c[4].items.every(i => i.pos <= 0.75 + 1e-6), `${all.length} of 80 items still on the belts, ${mixed} changed lane over two corners, last tile holds ${end}`];
  } },
  // a belt running into the side of another puts everything on the near lane
  { name: 'side-loading', run() {
    ST.yard({ power: false });
    const main = ST.belts(0, 3, E, 10); ST.sink(10, 3, E); const fromN = ST.belts(4, 0, S, 3), fromS = ST.belts(6, 6, N, 3);
    for (let i = 0; i < 20 * 60; i++) { if (i % 30 === 0) { beltInsert(fromN[0], 'iron-plate', 0, 0); beltInsert(fromN[0], 'iron-plate', 0, 1); beltInsert(fromS[0], 'copper-plate', 0, 0); beltInsert(fromS[0], 'copper-plate', 0, 1); } ST.tick(); }
    const on = main.flatMap(b => b.items), iron = on.filter(i => i.item === 'iron-plate'), cu = on.filter(i => i.item === 'copper-plate');
    // heading east, the left lane (0) is the north side
    const ok = iron.length > 0 && cu.length > 0 && iron.every(i => i.lane === 0) && cu.every(i => i.lane === 1);
    return [ok, `from the north side: ${iron.length} items on lanes ${[...new Set(iron.map(i => i.lane))]}; from the south side: ${cu.length} on lanes ${[...new Set(cu.map(i => i.lane))]} (0 = left = north when running east)`];
  } },
  // two belts facing each other pass nothing; a belt into the back of another does
  { name: 'head-on-belts', run() {
    ST.yard({ power: false });
    const a = ST.belts(0, 0, E, 3), b = ST.belts(5, 0, W, 3); for (let i = 0; i < 5; i++) { beltInsert(a[0], 'iron-plate', 0, 1); beltInsert(b[0], 'copper-plate', 0, 1); ST.run(1); }
    ST.run(20); const aI = a.flatMap(x => x.items), bI = b.flatMap(x => x.items);
    return [aI.length === 5 && bI.length === 5 && aI.every(i => i.item === 'iron-plate') && bI.every(i => i.item === 'copper-plate'), `eastbound holds ${aI.length} iron, westbound holds ${bI.length} copper: nothing crossed`];
  } },
  // belt tunnels: 4 tiles under whatever stands between; 5 is too far
  { name: 'belt-tunnel', run() {
    ST.yard({ power: false }); G.tech.done.logistics = true;
    const lay = (row, gap) => { const a = ST.belts(0, row, E, 2); const tin = ST.put('belt-tunnel', 2, row, E); for (let i = 0; i < gap; i++) ST.put('chest', 3 + i, row); const tout = ST.put('belt-tunnel', 3 + gap, row, E); const z = ST.belts(4 + gap, row, E, 2); return { a, z, tin, tout }; };
    const near = lay(0, 4), far = lay(2, 5);
    for (let i = 0; i < 6; i++) { beltInsert(near.a[0], 'iron-plate', 0, 1); beltInsert(near.a[0], 'iron-plate', 0, 0); beltInsert(far.a[0], 'iron-plate', 0, 1); ST.run(0.5); }
    ST.run(20); const got = near.z.flatMap(b => b.items).length, gotFar = far.z.flatMap(b => b.items).length, chests = ST.kind('chest').reduce((s, c) => s + (c.inv['iron-plate'] || 0), 0);
    return [got === 12 && gotFar === 0 && near.tin.role === 'in' && near.tout.role === 'out' && !far.tin.role && chests === 0, `4 tiles under: ${got} of 12 came out the far end; 5 tiles: ${gotFar} (the ends do not pair: ${far.tin.role || 'no role'}); chests between took ${chests}`];
  } },
  // tunnel travel time counts the tiles underground
  { name: 'belt-tunnel-time', run() {
    ST.yard({ power: false }); G.tech.done.logistics = true;
    const a = ST.put('belt-tunnel', 0, 0, E); ST.put('belt-tunnel', 5, 0, E); const z = ST.belts(6, 0, E, 2);
    beltInsert(a, 'iron-plate', 0, 1); const t = ST.until(() => z[0].items.length > 0, 20);
    return [ST.close(t, 6 / 1.875, 0.06), `6 tiles through a tunnel took ${t.toFixed(2)} s (3.2 on open belt)`];
  } },
  // a splitter shares one belt between two, item by item
  { name: 'splitter-shares', run() {
    ST.yard({ power: false }); G.tech.done.logistics = true;
    const inp = ST.belts(0, 0, S, 3); const sp = ST.put('splitter', 0, 3, S); const l = ST.belts(0, 4, S, 6), r = ST.belts(1, 4, S, 6);
    const fed = ST.feed(30, inp[0], ['iron-plate']); ST.run(1);
    const nl = l.flatMap(b => b.items).length, nr = r.flatMap(b => b.items).length, inside = sp.items.length + inp.flatMap(b => b.items).length;
    return [nl + nr + inside === fed && Math.abs(nl - nr) <= 1 && nl > 10, `${fed} fed: ${nl} left, ${nr} right, ${inside} still on the way`];
  } },
  // one way out blocked: everything takes the other
  { name: 'splitter-one-blocked', run() {
    ST.yard({ power: false }); G.tech.done.logistics = true;
    const inp = ST.belts(0, 0, S, 3); ST.put('splitter', 0, 3, S); const l = ST.belts(0, 4, S, 1); ST.belts(1, 4, S, 3); ST.sink(1, 7, S);
    const fed = ST.feed(60, inp[0], ['iron-plate']);
    return [l[0].items.length === 4 && fed > 400, `${fed} fed in a minute with the left way blocked (7.5 a second = 450); the blocked belt holds ${l[0].items.length}`];
  } },
  // two belts in, one out: a splitter merges
  { name: 'splitter-merges', run() {
    ST.yard({ power: false }); G.tech.done.logistics = true;
    const a = ST.belts(0, 0, S, 3), b = ST.belts(1, 0, S, 3); ST.put('splitter', 0, 3, S); const out = ST.belts(0, 4, S, 4); ST.sink(0, 8, S);
    let fa = 0, fb = 0, seen = { 'iron-plate': 0, 'copper-plate': 0 }, last = new Set();
    for (let i = 0; i < 60 * 60; i++) { if (beltInsert(a[0], 'iron-plate', 0, 1)) fa++; if (beltInsert(b[0], 'copper-plate', 0, 1)) fb++; ST.tick(); const now = new Set(out[3].items); for (const it of now) if (!last.has(it)) seen[it.item]++; last = now; }
    return [seen['iron-plate'] > 150 && Math.abs(seen['iron-plate'] - seen['copper-plate']) < 30, `out of one belt: ${seen['iron-plate']} iron and ${seen['copper-plate']} copper in a minute (fed ${fa} and ${fb})`];
  } },
  // priority: a splitter told to favour one side fills it first
  { name: 'splitter-priority', run() {
    ST.yard({ power: false }); G.tech.done.logistics = true;
    const res = {};
    for (const [prio, col] of [['left', 0], ['right', 4]]) {
      const inp = ST.belts(col, 0, S, 3); const sp = ST.put('splitter', col, 3, S); sp.prio = prio; const east = ST.belts(col + 1, 4, S, 3), west = ST.belts(col, 4, S, 3); ST.sink(col, 7, S); ST.sink(col + 1, 7, S);
      let k = 0, e = 0, w = 0, le = new Set(), lw = new Set();
      for (let i = 0; i < 30 * 60; i++) { if (i % 30 === 0 && beltInsert(inp[0], 'iron-plate', 0, 1)) k++; ST.tick(); for (const it of east[2].items) if (!le.has(it)) { le.add(it); e++; } for (const it of west[2].items) if (!lw.has(it)) { lw.add(it); w++; } }
      res[prio] = { east: e, west: w, fed: k };
    }
    // running south, left is east
    return [res.left.east > 50 && res.left.west === 0 && res.right.west > 50 && res.right.east === 0, `favour left (east, running south): ${res.left.east} east / ${res.left.west} west; favour right: ${res.right.east} east / ${res.right.west} west`];
  } },
  // a filter sends its item one way and everything else the other
  { name: 'splitter-filter', run() {
    ST.yard({ power: false }); G.tech.done.logistics = true;
    const inp = ST.belts(0, 0, S, 3); const sp = ST.put('splitter', 0, 3, S); sp.prio = 'left'; sp.filter = 'copper-plate'; const west = ST.belts(0, 4, S, 8), east = ST.belts(1, 4, S, 8);
    ST.feed(20, inp[0], ['iron-plate', 'copper-plate', 'stone']); ST.run(3);
    const e = east.flatMap(b => b.items), w = west.flatMap(b => b.items);
    return [e.length > 5 && e.every(i => i.item === 'copper-plate') && w.length > 10 && w.every(i => i.item !== 'copper-plate'), `filter side: ${e.length} items, all copper: ${e.every(i => i.item === 'copper-plate')}; other side: ${w.length} items, copper among them: ${w.filter(i => i.item === 'copper-plate').length}`];
  } },
  // a ring of belts carries its items round for ever
  { name: 'belt-loop', run() {
    ST.yard({ power: false });
    const ring = [...ST.belts(0, 0, E, 4), ...ST.belts(4, 0, S, 4), ...ST.belts(4, 4, W, 4), ...ST.belts(0, 4, N, 4)];
    for (let i = 0; i < 30; i++) { beltInsert(ring[0], i % 2 ? 'iron-plate' : 'coal', 0, i % 2); ST.run(0.3); }
    const n0 = ring.reduce((s, b) => s + b.items.length, 0), first = ring[0].items.length; ST.run(300);
    const n1 = ring.reduce((s, b) => s + b.items.length, 0); let moved = false; for (let i = 0; i < 120; i++) { const a = JSON.stringify(ring[8].items.map(x => x.pos)); ST.tick(); if (a !== JSON.stringify(ring[8].items.map(x => x.pos))) moved = true; }
    return [n0 === 30 && n1 === 30 && moved, `${n0} items put on a ring, ${n1} after 5 minutes, still moving: ${moved}`];
  } },
  // picking a belt up gives back the belt and everything on it
  { name: 'belt-pickup', run() {
    ST.yard({ power: false }); const b = ST.put('belt', 0, 0, E); for (const l of [0, 1]) for (const p of [0, 0.25, 0.5, 0.75]) beltInsert(b, 'iron-plate', p, l);
    const had = G.inv['iron-plate'] || 0; pickUp(b);
    return [(G.inv['iron-plate'] || 0) - had === 8 && G.inv.belt === 1 && !ST.at(0, 0), `picked up: ${(G.inv['iron-plate'] || 0) - had} plates of 8 and ${G.inv.belt || 0} belt`];
  } },
  // a belt carries on from where another ends at a right angle (a corner), not past it
  { name: 'belt-corner-feeds', run() {
    ST.yard({ power: false });
    const a = ST.belts(0, 0, E, 3), b = ST.belts(3, 0, S, 3); const c = ST.belts(6, 0, E, 2), miss = ST.belts(8, 1, S, 2); // c ends beside miss, not into it
    beltInsert(a[0], 'iron-plate', 0, 1); beltInsert(c[0], 'iron-plate', 0, 1); ST.run(10);
    return [b[2].items.length === 1 && miss.flatMap(x => x.items).length === 0 && c[1].items.length === 1, `into a corner: arrived ${b[2].items.length}; a belt ending beside another line: ${miss.flatMap(x => x.items).length} crossed, ${c[1].items.length} waits at the end`];
  } },
];
