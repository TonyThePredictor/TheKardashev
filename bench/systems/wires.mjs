/* global beltInsert, G, ST, BUILD, N, E, S, W, wireToggle, netSignals, WIRE_REACH, pickUp, placeTrain, calcValue, evalCond, COND_OPS, CALC_OPS, wireCount */
// Signal wires: what buildings send, conditions on inserters, belts, lamps and stations, and the logic boxes.
export const WIRES = [
  // a chest sends its contents; a lamp wired to it lights on its condition
  { name: 'chest-to-lamp', run() {
    ST.yard({ power: false }); const c = ST.put('chest', 2, 2), l = ST.put('signal-lamp', 6, 2); const w = wireToggle(ST.P, c, 0, l, 0, true);
    ST.run(0.1); const dark = l.lit; c.inv['iron-plate'] = 30; ST.run(0.1); const any = l.lit;
    l.cond = { a: 'iron-plate', op: '>', b: 50 }; ST.run(0.1); const below = l.lit; c.inv['iron-plate'] = 51; ST.run(0.1);
    return [w.ok && !dark && any && !below && l.lit && netSignals(ST.P, l)['iron-plate'] === 51, `empty chest: lit ${dark}; 30 plates, no condition: ${any}; condition plates > 50: ${below} at 30, ${l.lit} at 51`];
  } },
  // an inserter with a condition fills a chest to the number and stops
  { name: 'inserter-condition', run() {
    ST.yard(); const src = ST.put('chest', 2, 4), ins = ST.put('fast-inserter', 3, 4, E), dst = ST.put('chest', 4, 4); src.inv['iron-plate'] = 200; ST.power(ins);
    wireToggle(ST.P, ins, 0, dst, 0, true); ins.cond = { a: 'iron-plate', op: '<', b: 25 }; ST.run(60); const held = dst.inv['iron-plate'], st = ins.status;
    dst.inv['iron-plate'] = 5; ST.run(30);
    return [held === 25 && st === 'off' && dst.inv['iron-plate'] === 25 && ST.total('iron-plate') === 8 + 180, `filled to ${held} (25) and went ${st}; emptied to 5, it topped up to ${dst.inv['iron-plate']}`];
  } },
  // a belt with a condition stops and starts on it, keeping what it carries
  { name: 'belt-condition', run() {
    ST.yard({ power: false }); const bs = ST.belts(0, 2, E, 8), d = ST.put('dial-box', 3, 4); d.dial = [{ s: 'sig-a', n: 1 }]; wireToggle(ST.P, bs[3], 0, d, 0, true); bs[3].cond = { a: 'sig-a', op: '=', b: 0 };
    for (let i = 0; i < 6; i++) { beltInsert(bs[0], 'iron-plate', 0, 1); ST.run(0.5); } ST.run(10); const past = bs.slice(4).reduce((s, b) => s + b.items.length, 0), held = bs.slice(0, 4).reduce((s, b) => s + b.items.length, 0);
    d.dialOn = false; ST.run(10); const after = bs.slice(4).reduce((s, b) => s + b.items.length, 0);
    return [past === 0 && held === 6 && after === 6, `dial on: ${held} items held before the stopped belt, ${past} past it; dial off: ${after} went through`];
  } },
  // a wire reaches 12 tiles, costs one wire item, and comes back when cut or when a building is picked up
  { name: 'wire-reach-and-cost', run() {
    ST.yard({ power: false }); G.inv = { 'signal-wire': 3 }; const a = ST.put('chest', 0, 2), b = ST.put('chest', 12, 2), c = ST.put('chest', 13, 2), f = ST.put('stone-furnace', 3, 5);
    const far = wireToggle(ST.P, a, 0, c, 0), ok = wireToggle(ST.P, a, 0, b, 0), w1 = G.inv['signal-wire'], bad = wireToggle(ST.P, a, 0, f, 0), self = wireToggle(ST.P, a, 0, a, 0);
    const cut = wireToggle(ST.P, a, 0, b, 0), w2 = G.inv['signal-wire']; wireToggle(ST.P, a, 0, b, 0); wireToggle(ST.P, b, 0, c, 0); pickUp(b);
    const w3 = G.inv['signal-wire'] || 0, left = G.cwires.length; delete G.inv['signal-wire']; const d2 = ST.put('chest', 5, 2), none = wireToggle(ST.P, a, 0, d2, 0);
    return [far.ok === false && ok.ok && w1 === 2 && bad.ok === false && self.ok === false && cut.cut && w2 === 3 && w3 === 3 && left === 0 && none.ok === false && WIRE_REACH === 12, `13 tiles: "${far.error}"; 12 tiles: joined for 1 wire; a furnace: refused; cut: wire back (${w2}); chest with two wires picked up: ${w3} wires back, ${left} left hanging; no wire in pockets: "${none.error}"`];
  } },
  // poles pass signals along, so a chain of them joins far-off buildings
  { name: 'poles-carry-signals', run() {
    ST.yard({ power: false }); const c = ST.put('chest', 0, 2), l = ST.put('signal-lamp', 30, 2), ps = [ST.put('pole', 10, 2), ST.put('pole', 20, 2)]; c.inv.coal = 7;
    wireToggle(ST.P, c, 0, ps[0], 0, true); wireToggle(ST.P, ps[0], 0, ps[1], 0, true); wireToggle(ST.P, ps[1], 0, l, 0, true); l.cond = { a: 'coal', op: '=', b: 7 }; ST.run(0.1);
    return [l.lit === true, `a lamp 30 tiles from the chest, wired over two poles: lit ${l.lit}`];
  } },
  // a comparator passes a signal on when its condition holds; a reckoner does sums; both answer a tick later
  { name: 'comparator-and-reckoner', run() {
    ST.yard({ power: false }); const d = ST.put('dial-box', 0, 2); d.dial = [{ s: 'sig-a', n: 12 }, { s: 'sig-b', n: 5 }];
    const cmp = ST.put('comparator', 2, 2, S), calc = ST.put('reckoner', 4, 2, S), l1 = ST.put('signal-lamp', 2, 6), l2 = ST.put('signal-lamp', 4, 6);
    // port 0 is the back (reads), port 1 the front (writes)
    wireToggle(ST.P, d, 0, cmp, 0, true); wireToggle(ST.P, d, 0, calc, 0, true); wireToggle(ST.P, cmp, 1, l1, 0, true); wireToggle(ST.P, calc, 1, l2, 0, true);
    cmp.cond = { a: 'sig-a', op: '>', bs: 'sig-b' }; cmp.sigOut = 'sig-c'; calc.calc = { a: 'sig-a', op: '×', bs: 'sig-b', out: 'sig-t' };
    ST.tick(1); const first = netSignals(ST.P, l2)['sig-t'] || 0; ST.tick(1); const s1 = { ...netSignals(ST.P, l1) }, s2 = { ...netSignals(ST.P, l2) };
    cmp.outCount = true; cmp.sigOut = 'sig-a'; d.dial[0].n = 3; ST.tick(2); const s3 = { ...netSignals(ST.P, l1) };
    const ops = { '+': 17, '−': 7, '×': 60, '÷': 2, '%': 2 }, sig = { 'sig-a': 12, 'sig-b': 5 }, opsOk = Object.keys(ops).every(o => calcValue(sig, { a: 'sig-a', op: o, bs: 'sig-b' }) === ops[o]) && calcValue(sig, { a: 'sig-a', op: '÷', b: 0 }) === 0;
    const conds = { '>': true, '<': false, '=': false, '≥': true, '≤': false, '≠': true }, condOk = Object.keys(conds).every(o => evalCond(sig, { a: 'sig-a', op: o, bs: 'sig-b' }) === conds[o]);
    return [first === 0 && s1['sig-c'] === 1 && s2['sig-t'] === 60 && !s3['sig-a'] && opsOk && condOk && COND_OPS.length === 6 && CALC_OPS.length === 5, `tick 1: nothing yet; tick 2: comparator sends C=${s1['sig-c']}, reckoner sends 12 × 5 = ${s2['sig-t']}; A dropped to 3 (not > B): ${JSON.stringify(s3)}; all five sums and six comparisons right: ${opsOk && condOk}`];
  } },
  // a station can be closed by its wire, and trains skip a closed station
  { name: 'station-condition', run() {
    ST.yard({ w: 40, h: 14 }); for (let i = 0; i < 30; i++) ST.put('rail', i, 5); const A = ST.put('train-stop', 5, 4), B = ST.put('train-stop', 24, 4), d = ST.put('dial-box', 24, 2);
    wireToggle(ST.P, B, 0, d, 0, true); d.dial = [{ s: 'sig-a', n: 0 }]; B.cond = { a: 'sig-a', op: '>', b: 0 }; // open only while A > 0
    const t = placeTrain(ST.P, ST.X0 + 12, ST.Y0 + 5, E); t.fuel = { item: 'coal', n: 50 }; ST.run(60);
    const reached = Math.max(...t.trail.map(p => p[0])) - ST.X0, closed = B.closed; d.dial[0].n = 1; ST.run(60); const now = ST.events('trainstop').length;
    // the stopped train shows on the station's wire
    ST.until(() => t.state === 'stopped' && t.stop === 1, 60); ST.tick(2); const sig = netSignals(ST.P, B)['sig-t'];
    return [closed === true && reached < 20 && now >= 2 && sig === 1 && A.closed !== true, `station 2 closed: ${closed}, the train stayed west of tile ${reached}; opened: it called there (${now} stops); a train at the station sends T=${sig}`];
  } },
];
