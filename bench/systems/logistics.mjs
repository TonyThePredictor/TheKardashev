/* global G, ST, BUILD, ITEMS, N, E, S, W, handInsert, boostOf, bpCapture, bpStamp, bpTurned, bpToString, bpFromString, bpImport, buildGhostByHand, pickUp, DRONE, rebuildAll, cancelGhost, ghostsOn */
// Computer Age logistics: booster towers and chips, drones between chests, builder swarms, blueprints.
export const LOGISTICS = [
  // a speed chip in a powered tower: +25% speed and +40% power for every machine within 4 tiles, none beyond
  { name: 'booster-speed-chip', run() {
    ST.yard(); ST.techs('upgrade-chips'); const t = ST.put('booster-tower', 8, 6); const near = ST.put('assembler', 3, 6, 0, { recipe: 'iron-gear' }), far = ST.put('assembler', 15, 6, 0, { recipe: 'iron-gear' });
    near.inv['iron-plate'] = far.inv['iron-plate'] = 2000; ST.power(t, near, far); const none = (ST.run(1), t.status);
    const took = handInsert(t, 'speed-chip', 3), junk = handInsert(t, 'iron-plate', 1); ST.run(1); const g0 = G.stats.assembled['iron-gear'] || 0;
    const hold = () => { for (const m of [near, far]) if (m.out && m.out.n > 50) m.out.n = 0; }; let nNear = 0, nFar = 0, last = [0, 0];
    for (let i = 0; i < 3600; i++) { const a = near.out ? near.out.n : 0, b = far.out ? far.out.n : 0; ST.tick(); const a2 = near.out ? near.out.n : 0, b2 = far.out ? far.out.n : 0; if (a2 > a) nNear += a2 - a; if (b2 > b) nFar += b2 - b; hold(); }
    return [none === 'nochips' && took === 2 && junk === 0 && boostOf(near).speed === 0.5 && ST.close(boostOf(near).power, 0.8, 1e-9) && !far.boost && Math.abs(nNear - 90) <= 2 && Math.abs(nFar - 60) <= 1 && g0 >= 0, `empty tower: ${none}; it took ${took} of 3 chips (2 slots); 4 tiles off: +${boostOf(near).speed * 100}% speed, +${(boostOf(near).power * 100).toFixed(0)}% power, ${nNear} gears a minute (90); 5 tiles off: ${nFar} (60)`];
  } },
  // efficiency chips cut power, yield chips give a free product now and then; a tower without power lends nothing
  { name: 'booster-other-chips', run() {
    ST.yard(); ST.techs('upgrade-chips'); const t = ST.put('booster-tower', 8, 6), m = ST.put('assembler', 4, 6, 0, { recipe: 'iron-gear' }); m.inv['iron-plate'] = 4000;
    handInsert(t, 'yield-chip', 2); ST.run(1); const dark = !m.boost; ST.power(t, m); ST.run(1); const b = { ...boostOf(m) };
    const used0 = 4000 - m.inv['iron-plate']; let made = 0; for (let i = 0; i < 300 * 60; i++) { const a = m.out ? m.out.n : 0; ST.tick(); const a2 = m.out ? m.out.n : 0; if (a2 > a) made += a2 - a; if (m.out && m.out.n > 50) m.out.n = 0; }
    const crafts = (4000 - m.inv['iron-plate'] - used0) / 2, bonus = made / crafts - 1;
    t.inv = { 'efficiency-chip': 2 }; ST.run(1); const eff = { ...boostOf(m) };
    return [dark && ST.close(b.prod, 0.12, 1e-9) && ST.close(b.speed, -0.2, 1e-9) && ST.close(bonus, 0.12, 0.08) && ST.close(eff.power, -0.6, 1e-9), `tower without power lends nothing: ${dark}; two yield chips: +${(b.prod * 100).toFixed(0)}% products, ${(b.speed * 100).toFixed(0)}% speed; ${crafts.toFixed(0)} crafts gave ${made} gears (+${(bonus * 100).toFixed(1)}%); two efficiency chips: ${(eff.power * 100).toFixed(0)}% power`];
  } },
  // drones carry what a requester chest asks for from a provider chest, four at a time, and no more than asked
  { name: 'drones-deliver', run() {
    ST.yard({ w: 40, h: 24 }); ST.techs('drones'); const d = ST.put('drone-dock', 10, 8), p = ST.put('provider-chest', 4, 8), r = ST.put('requester-chest', 18, 12), out = ST.put('requester-chest', 30, 12);
    p.inv['iron-plate'] = 100; r.req = { item: 'iron-plate', n: 30 }; out.req = { item: 'iron-plate', n: 10 }; ST.power(d); ST.run(10); const idle = d.status, none = r.inv['iron-plate'] || 0;
    handInsert(d, 'drone', 5); let maxFly = 0, tot = true; for (let i = 0; i < 60 * 60; i++) { ST.tick(); maxFly = Math.max(maxFly, G.drones.length); if (i % 60 === 0 && ST.total('iron-plate') !== 108) tot = false; }
    return [idle === 'nodrones' && none === 0 && r.inv['iron-plate'] === 30 && !out.inv['iron-plate'] && p.inv['iron-plate'] === 70 && tot && !G.drones.length && (d.out || 0) === 0 && maxFly >= 2 && DRONE.carry === 4, `no drones: ${idle}; with 5: the chest asked for 30 and holds ${r.inv['iron-plate']}; a chest out of range (13 tiles) got ${out.inv['iron-plate'] || 0}; plates in the world stayed 100 throughout: ${tot}; drones back in the dock: ${!G.drones.length}`];
  } },
  // a requester chest picked up while its drone is on the way: the plates are not lost
  { name: 'drone-target-gone', run() {
    ST.yard({ w: 40, h: 24 }); ST.techs('drones'); const d = ST.put('drone-dock', 10, 8), p = ST.put('provider-chest', 4, 8), r = ST.put('requester-chest', 20, 14);
    p.inv['iron-plate'] = 20; r.req = { item: 'iron-plate', n: 4 }; handInsert(d, 'drone', 1); ST.power(d); G.inv = {};
    ST.until(() => G.drones.some(f => f.leg === 1), 30); pickUp(r); ST.run(20);
    return [ST.total('iron-plate') === 20 && !G.drones.length && (d.out || 0) === 0, `20 plates before; after the chest was taken away mid-flight: ${ST.total('iron-plate')} (provider ${p.inv['iron-plate'] || 0}, pockets ${G.inv['iron-plate'] || 0}); drones still out: ${G.drones.length}, dock counts ${d.out || 0} away`];
  } },
  // builder swarms: drones build a stamped blueprint from the buildings in a chest, recipe and all
  { name: 'builder-swarm', run() {
    ST.yard({ w: 40, h: 24 }); ST.techs('drones', 'builder-swarms');
    const a = ST.put('assembler', 2, 14, 0, { recipe: 'iron-gear' }), i1 = ST.put('inserter', 5, 15, E), c1 = ST.put('chest', 6, 15), sp = ST.put('sorting-inserter', 1, 15, E, { filter: 'iron-plate' });
    const bp = bpCapture(ST.P, ST.X0 + 1, ST.Y0 + 14, ST.X0 + 6, ST.Y0 + 16, 'cell');
    const d = ST.put('drone-dock', 12, 6), stock = ST.put('chest', 10, 6); stock.inv = { assembler: 1, inserter: 1, chest: 1, 'sorting-inserter': 1 }; handInsert(d, 'drone', 4); ST.power(d);
    const res = bpStamp(ST.P, bp, ST.X0 + 16, ST.Y0 + 8, 0), again = bpStamp(ST.P, bp, ST.X0 + 16, ST.Y0 + 8, 0); const t = ST.until(() => !G.ghosts.length, 60);
    const b = ST.at(17, 8), s2 = ST.at(16, 9);
    return [bp.items.length === 4 && res.planned === 4 && again.planned === 0 && t > 0 && b && b.type === 'assembler' && b.recipe === 'iron-gear' && s2 && s2.filter === 'iron-plate' && G.stats.droneBuilt === 4 && !Object.keys(stock.inv).length && [a, i1, c1, sp].every(Boolean), `blueprint of ${bp.items.length} buildings stamped: ${res.planned} planned, stamping it again plans ${again.planned}; drones built all in ${t.toFixed(0)} s; the copy makes ${b && b.recipe} and its sorting inserter is set to ${s2 && s2.filter}`];
  } },
  // ghosts wait when no dock reaches them or no chest holds the building, and say which
  { name: 'ghosts-wait', run() {
    ST.yard({ w: 40, h: 24 }); ST.techs('drones', 'builder-swarms'); ST.put('chest', 2, 14); const bp = bpCapture(ST.P, ST.X0 + 2, ST.Y0 + 14, ST.X0 + 2, ST.Y0 + 14);
    const d = ST.put('drone-dock', 12, 6); handInsert(d, 'drone', 2); ST.power(d); bpStamp(ST.P, bp, ST.X0 + 14, ST.Y0 + 12); bpStamp(ST.P, bp, ST.X0 + 36, ST.Y0 + 20); ST.run(2);
    const w = G.ghosts.map(g => g.wait).sort().join(); ST.put('chest', 14, 12); const stock = ST.put('chest', 10, 6); stock.inv.chest = 2; ST.run(10);
    const blocked = G.ghosts.map(g => g.wait).sort().join(), back = stock.inv.chest, flew = G.stats.droneBuilt || 0;
    G.inv = { chest: 1 }; const far = G.ghosts.find(g => g.x === ST.X0 + 36), hand = buildGhostByHand(ST.P, far);
    return [w === 'nodock,nostock' && blocked === 'blocked,nodock' && back === 2 && !flew && !G.drones.length && hand === '' && !G.inv.chest && ST.at(36, 20).type === 'chest', `two plans: ${w}; a chest put on one plan's spot: ${blocked}, and no drone set out with a chest (${back} of 2 in stock); the far one built by hand: ${hand === '' ? 'yes' : hand}`];
  } },
  // a blueprint turned a quarter keeps every building touching the way it did
  { name: 'blueprint-turns', run() {
    ST.yard({ w: 40, h: 24, power: false }); ST.put('assembler', 2, 2, 0, { recipe: 'circuit' }); ST.put('inserter', 5, 3, E); ST.put('belt', 6, 2, S); ST.put('belt', 6, 3, S); ST.put('belt', 6, 4, S); ST.put('splitter', 2, 5, S, { prio: 'left', filter: 'coal' }); ST.put('comparator', 0, 2, N);
    const bp = bpCapture(ST.P, ST.X0, ST.Y0 + 2, ST.X0 + 6, ST.Y0 + 5), bad = [];
    for (let rot = 0; rot < 4; rot++) {
      const t = bpTurned(bp, rot), cells = new Set(); let over = 0;
      for (const i of t.items) { const [w, h] = ST.P.dims(i.t, i.d); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (i.x + x) + ',' + (i.y + y); if (cells.has(k)) over++; cells.add(k); if (i.x + x >= t.w || i.y + y >= t.h || i.x < 0 || i.y < 0) bad.push(`turn ${rot}: ${i.t} outside the box`); } }
      if (over) bad.push(`turn ${rot}: ${over} tiles claimed twice`);
      const ins = t.items.find(i => i.t === 'inserter'), asm = t.items.find(i => i.t === 'assembler'), [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][ins.d];
      // the inserter still takes from the assembler behind it and drops on a belt in front
      const behind = [ins.x - dx, ins.y - dy], ahead = [ins.x + dx, ins.y + dy];
      if (!(behind[0] >= asm.x && behind[0] < asm.x + 3 && behind[1] >= asm.y && behind[1] < asm.y + 3)) bad.push(`turn ${rot}: the inserter no longer backs onto the assembler`);
      if (!t.items.some(i => i.t === 'belt' && i.x === ahead[0] && i.y === ahead[1] && i.d === (ins.d + 1) % 4)) bad.push(`turn ${rot}: no belt in front of the inserter, running to its right`);
    }
    const four = bpTurned(bp, 4);
    return [!bad.length && JSON.stringify(four.items) === JSON.stringify(bp.items), bad.length ? bad.join('; ') : `${bp.items.length} buildings keep their places through four quarter turns, and four turns give the first plan back`];
  } },
  // a blueprint string carries the plan, with recipes, requests, filters and favoured sides, to another game
  { name: 'blueprint-string', run() {
    ST.yard({ w: 40, h: 24, power: false }); ST.put('assembler', 2, 2, 0, { recipe: 'circuit' }); ST.put('requester-chest', 5, 3, 0, { req: { item: 'copper-cable', n: 40 } }); ST.put('sorting-inserter', 6, 3, E, { filter: 'stone' }); ST.put('splitter', 2, 5, S, { prio: 'right', filter: 'coal' }); ST.put('mine-stairs', 9, 2);
    const bp = bpCapture(ST.P, ST.X0, ST.Y0, ST.X0 + 12, ST.Y0 + 8, 'Séries ✓'), str = bpToString(bp); ST.fresh(); const r = bpImport(str), b2 = r.bp;
    const same = b2 && JSON.stringify(b2.items) === JSON.stringify(bp.items) && b2.w === bp.w && b2.h === bp.h && b2.name === bp.name;
    const junk = [bpFromString('hello'), bpFromString('KDBP1.!!!'), bpFromString('KDBP1.' + btoa('{"t":["rival-hall"],"i":[[0,0,0,0]]}')), bpFromString('KDBP1.' + btoa('{"t":["chest"],"i":[[0,-5,0,0]]}')), bpFromString('KDBP1.' + btoa('{"t":["mine-stairs"],"i":[[0,0,0,0]]}'))];
    return [same && !bp.items.some(i => i.t === 'mine-stairs') && bp.items.find(i => i.t === 'splitter').p === 'right' && junk.every(j => j.error) && G.blueprints.length === 1 && str.startsWith('KDBP1.'), `${bp.items.length} buildings (stairs left out) > ${str.length} characters > the same plan in a new game: ${!!same}; five damaged or forbidden strings refused: ${junk.every(j => j.error)}`];
  } },
];
