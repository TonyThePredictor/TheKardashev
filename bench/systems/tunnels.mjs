/* global G, ST, BUILD, N, E, S, W, beltInsert, pickUp, GAP, rebuildAll, KARDASHEV, T_ROCK, supplyGraph, supplyBeltSources, wireToggle, insert */
// Belt tunnels (the underground belt): pairing and range, what passes under, lanes, speed and room, and how
// the two ends work with everything that touches a belt: inserters, side-loading, splitters, wires, the
// corner rule, picking up and undo, turning, saves, blueprints, caves and stairs, the supply view and the agent tools.
// The way in is the upstream end of two facing the same way; its belt runs under the ground to the way out.
export const TUNNELS = [
  // ends pair up to 4 tiles apart, whatever stands between; 5 apart they stay two lone ends
  { name: 'tunnel-range', run() {
    ST.yard({ power: false }); ST.techs('logistics'); const got = [];
    for (let gap = 0; gap <= 5; gap++) { const y = gap * 2, a = ST.put('belt-tunnel', 0, y, E); for (let i = 0; i < gap; i++) ST.put('chest', 1 + i, y); const b = ST.put('belt-tunnel', 1 + gap, y, E); rebuildAll(); got.push(`${gap}: ${a.role || '-'}/${b.role || '-'}${a.mate === b ? ' len ' + a.len : ''}`); if ((gap <= 4) !== (a.role === 'in' && b.role === 'out' && a.mate === b && b.mate === a && a.len === gap + 1)) return [false, got.join(', ')]; }
    return [true, `tiles between: role of each end: ${got.join(', ')}`];
  } },
  // a way in pairs with the first end facing its way; a third end stays alone until a fourth comes
  { name: 'tunnel-nearest-pairs', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const a = ST.put('belt-tunnel', 0, 0, E), b = ST.put('belt-tunnel', 2, 0, E), c = ST.put('belt-tunnel', 4, 0, E); rebuildAll();
    const first = a.mate === b && b.role === 'out' && !c.role; const d = ST.put('belt-tunnel', 6, 0, E); rebuildAll();
    return [first && c.mate === d && c.role === 'in' && d.role === 'out' && a.mate === b, `three in a row: ${a.role}/${b.role}/${c.role || 'alone'}; a fourth: the third pairs with it (${c.role}/${d.role})`];
  } },
  // ends facing other ways do not get in the way: a crossing pair, and a backwards end and a belt in the gap
  { name: 'tunnel-crossing', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const ea = ST.belts(0, 3, E, 2), ei = ST.put('belt-tunnel', 2, 3, E), eo = ST.put('belt-tunnel', 7, 3, E), ez = ST.belts(8, 3, E, 10);
    const sa = ST.belts(4, 0, S, 1), si = ST.put('belt-tunnel', 4, 1, S), so = ST.put('belt-tunnel', 4, 5, S), sz = ST.belts(4, 6, S, 10);
    ST.put('belt-tunnel', 5, 3, W); ST.put('belt', 3, 3, N); rebuildAll();
    for (let i = 0; i < 20; i++) { beltInsert(ea[0], 'iron-plate', 0, 1); beltInsert(sa[0], 'copper-plate', 0, 1); ST.run(0.3); }
    ST.run(12); const east = ez.flatMap(b => b.items).filter(i => i.item === 'iron-plate').length, south = sz.flatMap(b => b.items).filter(i => i.item === 'copper-plate').length;
    return [ei.mate === eo && si.mate === so && east === 20 && south === 20, `east pair ${ei.role}/${eo.role} and south pair ${si.role}/${so.role} cross under each other, a west-facing end and a belt stand in the gap: ${east} of 20 iron came out east, ${south} of 20 copper south`];
  } },
  // each lane keeps its own items through the tunnel
  { name: 'tunnel-lanes', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const a = ST.belts(0, 0, E, 2); ST.put('belt-tunnel', 2, 0, E); ST.put('belt-tunnel', 6, 0, E); const z = ST.belts(7, 0, E, 6);
    for (let i = 0; i < 12; i++) { beltInsert(a[0], 'iron-plate', 0, 1); beltInsert(a[0], 'copper-plate', 0, 0); ST.run(0.3); }
    ST.run(10); const all = z.flatMap(b => b.items), mixed = all.filter(i => (i.item === 'iron-plate') !== (i.lane === 1)).length;
    return [all.length === 24 && !mixed, `${all.length} of 24 came out, ${mixed} changed lane`];
  } },
  // a full belt keeps its 15 items a second through a tunnel, and a fast tunnel carries 30
  { name: 'tunnel-throughput', run() {
    ST.yard({ power: false }); ST.techs('logistics'); const rate = (type, belt, y) => {
      const bs = ST.belts(0, y, E, 2, belt); ST.put(type, 2, y, E); ST.put(type, 7, y, E); ST.belts(8, y, E, 2, belt); ST.sink(10, y, E); let fed = 0;
      const go = s => { for (let i = 0; i < s * 60; i++) { for (const l of [0, 1]) if (beltInsert(bs[0], 'iron-plate', 0, l)) fed++; ST.tick(); } };
      go(10); fed = 0; go(30); return fed / 30;
    };
    const slow = rate('belt-tunnel', 'belt', 0), fast = rate('fast-belt-tunnel', 'fast-belt', 3);
    return [ST.close(slow, 15, 0.02) && ST.close(fast, 30, 0.02), `${slow.toFixed(2)} items a second through a belt tunnel (15), ${fast.toFixed(2)} through a fast one (30)`];
  } },
  // a fast tunnel runs at fast-belt speed, and the two kinds never pair with each other
  { name: 'fast-tunnel', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const a = ST.put('fast-belt-tunnel', 0, 0, E); ST.put('fast-belt-tunnel', 5, 0, E); const z = ST.belts(6, 0, E, 2, 'fast-belt');
    beltInsert(a, 'iron-plate', 0, 1); const t = ST.until(() => z[0].items.length > 0, 20);
    const m1 = ST.put('belt-tunnel', 0, 2, E), m2 = ST.put('fast-belt-tunnel', 3, 2, E), m3 = ST.put('belt-tunnel', 5, 2, E); rebuildAll();
    return [ST.close(t, 6 / 3.75, 0.06) && m1.mate === m3 && !m2.role, `6 tiles through a fast tunnel: ${t.toFixed(2)} s (1.6); a fast end between two plain ones is passed by: ${m1.role}/${m3.role}, fast end ${m2.role || 'alone'}`];
  } },
  // a tunnel with its way out blocked fills up and loses nothing; nothing sits past the end of its belt
  { name: 'tunnel-backs-up', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const a = ST.belts(0, 0, E, 2), ti = ST.put('belt-tunnel', 2, 0, E), to = ST.put('belt-tunnel', 6, 0, E); let fed = 0;
    for (let i = 0; i < 40 * 60; i++) { for (const l of [0, 1]) if (beltInsert(a[0], 'iron-plate', 0, l)) fed++; ST.tick(); }
    const on = [...a, ti, to].reduce((s, b) => s + b.items.length, 0), spaced = [...a, ti, to].every(b => [0, 1].every(l => { const p = b.items.filter(i => i.lane === l).map(i => i.pos).sort((x, y) => x - y); return p.every((v, i) => !i || v - p[i - 1] >= GAP - 0.002) && p.every(v => v <= (b.len || 1) + 1e-9); }));
    return [on === fed && spaced && to.items.length === 8 && ti.items.length >= 32, `fed ${fed}, on the belts ${on}: ${ti.items.length} in the way in (4 tiles long), ${to.items.length} in the way out, spacing kept and nothing past a belt's end: ${spaced}`];
  } },
  // an inserter beside a way in takes only what is at its mouth, never what is under the ground
  { name: 'inserter-at-tunnel-mouth', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const ti = ST.put('belt-tunnel', 2, 0, E); ST.put('belt-tunnel', 6, 0, E); const z = ST.belts(7, 0, E, 6);
    ST.put('burner-inserter', 4, 1, N, { fuel: { item: 'coal', n: 5 } }); ST.put('burner-inserter', 2, 1, S, { fuel: { item: 'coal', n: 5 } }); const box = ST.put('chest', 2, 2), box2 = ST.put('chest', 4, 2); rebuildAll();
    // items already under the ground
    for (let k = 0; k < 6; k++) beltInsert(ti, 'iron-plate', 1.5 + k * 0.4, 1);
    ST.run(8); const under = ST.count(box, 'iron-plate'), out = z.flatMap(b => b.items).length;
    // and one at the mouth: that one it may take
    beltInsert(ti, 'copper-plate', 0.1, 1); ST.run(4); const mouth = ST.count(box, 'copper-plate');
    return [under === 0 && out === 6 && mouth === 1 && ST.count(box2, 'iron-plate') === 0, `items under the ground taken by the inserter at the mouth: ${under} (0), came out the far end: ${out} of 6; one at the mouth: taken ${mouth}`];
  } },
  // inserters drop onto both ends (the far lane) and take from the way out
  { name: 'inserters-on-both-ends', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const src = ST.put('chest', 2, 2, 0, { inv: { 'iron-plate': 10 } }), src2 = ST.put('chest', 6, 2, 0, { inv: { 'copper-plate': 10 } });
    ST.put('burner-inserter', 2, 1, N, { fuel: { item: 'coal', n: 5 } }); ST.put('burner-inserter', 6, 1, N, { fuel: { item: 'coal', n: 5 } });
    const ti = ST.put('belt-tunnel', 2, 0, E), to = ST.put('belt-tunnel', 6, 0, E); const z = ST.belts(7, 0, E, 3); ST.put('burner-inserter', 9, 1, S, { fuel: { item: 'coal', n: 5 } }); const box = ST.put('chest', 9, 2); rebuildAll();
    ST.run(30); const got = ST.count(box, 'iron-plate') + ST.count(box, 'copper-plate'), on = [ti, to, ...z].flatMap(b => b.items), lanes = new Set(on.map(i => i.lane));
    return [ti.mate === to && got + on.length === 20 && got >= 14 && [...lanes].every(l => l === 0), `${got} of 20 plates reached the far chest, ${on.length} still riding; dropped from the south onto lane ${[...lanes].join(',') || 'none'} (the far, north lane is 0)`];
  } },
  // belts can side-load onto the open half of either end, as onto any belt; a belt into the back of the way out stops
  { name: 'side-loading-tunnel-ends', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const ti = ST.put('belt-tunnel', 2, 3, E), to = ST.put('belt-tunnel', 6, 3, E); const z = ST.belts(7, 3, E, 6);
    const n1 = ST.belts(2, 0, S, 3), n2 = ST.belts(6, 0, S, 3); const back = ST.put('belt', 5, 3, E); rebuildAll();
    for (let i = 0; i < 6; i++) { beltInsert(n1[0], 'iron-plate', 0, 1); beltInsert(n2[0], 'copper-plate', 0, 1); if (i < 4) beltInsert(back, 'stone', 0.75 - i * 0.25, 1); ST.run(0.6); }
    ST.run(15); const on = z.flatMap(b => b.items), iron = on.filter(i => i.item === 'iron-plate'), cu = on.filter(i => i.item === 'copper-plate');
    return [iron.length === 6 && cu.length === 6 && [...iron, ...cu].every(i => i.lane === 0) && back.items.length === 4 && !on.some(i => i.item === 'stone'), `from the north onto the way in: ${iron.length} of 6, onto the way out: ${cu.length} of 6, all on the near lane: ${[...iron, ...cu].every(i => i.lane === 0)}; a belt into the back of the way out holds its ${back.items.length} stone`];
  } },
  // a way out feeds a splitter, the splitter gives into two ways in, and their ways out turn into a belt's side
  { name: 'tunnel-and-splitter', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const a = ST.belts(0, 0, E, 2); ST.put('belt-tunnel', 2, 0, E); ST.put('belt-tunnel', 5, 0, E); const sp = ST.put('splitter', 6, 0, E);
    ST.put('belt-tunnel', 7, 0, E); const o1 = ST.put('belt-tunnel', 10, 0, E); ST.put('belt-tunnel', 7, 1, E); const o2 = ST.put('belt-tunnel', 10, 1, E);
    ST.belts(11, 0, S, 2); ST.sink(11, 2, S); rebuildAll(); const seen = [0, 0];
    let fed = 0; for (let i = 0; i < 30 * 60; i++) { if (beltInsert(a[0], 'iron-plate', 0, 1)) fed++; seen[0] = Math.max(seen[0], o1.items.length); seen[1] = Math.max(seen[1], o2.items.length); ST.tick(); }
    const ins = sp.outs.map(o => o && o.role), left = [...ST.P.ents.values()].filter(e => e.k === 'belt' || e.k === 'splitter').reduce((s, b) => s + b.items.length, 0);
    return [ins.every(r => r === 'in') && seen.every(n => n > 0) && fed - left > 150, `the splitter gives into ${ins.join(' and ')}; both ways out carried plates (${seen}); ${fed} fed, ${fed - left} reached the end`];
  } },
  // a wire condition on a way in stops the whole tunnel; when it holds again, items move
  { name: 'wired-tunnel', run() {
    ST.yard({ power: false }); ST.techs('logistics', 'signal-wiring');
    const a = ST.belts(0, 0, E, 2), ti = ST.put('belt-tunnel', 2, 0, E); ST.put('belt-tunnel', 6, 0, E); const z = ST.belts(7, 0, E, 4);
    const dial = ST.put('dial-box', 2, 2, 0, { dial: [{ s: 'sig-a', n: 1 }], dialOn: true }); ti.cond = { a: 'sig-a', op: '>', b: 5 }; wireToggle(ST.P, dial, 0, ti, 0, true); rebuildAll();
    for (let k = 0; k < 4; k++) beltInsert(ti, 'iron-plate', 0.2 + k * 0.6, 1);
    ST.run(6); const held = z.flatMap(b => b.items).length; dial.dial[0].n = 9; ST.run(6); const moved = z.flatMap(b => b.items).length;
    return [held === 0 && moved === 4, `condition false: ${held} came out; true: ${moved} of 4`];
  } },
  // picking up either end with items under the ground puts every item in the pockets; undo is a pick-up
  { name: 'pick-up-mid-tunnel', run() {
    ST.yard({ power: false }); ST.techs('logistics'); const res = [];
    for (const which of ['in', 'out']) {
      ST.fresh(); ST.yard({ power: false }); ST.techs('logistics'); G.inv = {};
      const a = ST.belts(0, 0, E, 2), ti = ST.put('belt-tunnel', 2, 0, E), to = ST.put('belt-tunnel', 6, 0, E), z = ST.belts(7, 0, E, 1); rebuildAll();
      for (let i = 0; i < 60 * 8; i++) { for (const l of [0, 1]) beltInsert(a[0], 'iron-plate', 0, l); ST.tick(); }
      const before = ST.total('iron-plate'), under = ti.items.filter(i => i.pos > 1).length;
      pickUp(which === 'in' ? ti : to); ST.run(3);
      const after = ST.total('iron-plate'), spaced = [...a, ti, z[0]].filter(b => ST.P.ents.has(b.id)).every(b => b.items.every(i => i.pos <= (b.len || 1) + 1e-9));
      res.push({ which, ok: before === after && under > 10 && spaced && G.inv['belt-tunnel'] === 1, text: `way ${which}: ${under} under the ground, plates ${before} before / ${after} after, pockets hold ${G.inv['iron-plate'] || 0}` });
    }
    return [res.every(r => r.ok), res.map(r => r.text).join('; ')];
  } },
  // a new end placed behind a way in, or in the gap, takes the pair over by the pairing rule; what was under the ground goes to the pockets
  { name: 'new-end-takes-a-pair', run() {
    const K = KARDASHEV, T = (n, a) => K.tools.find(t => t.name === 'kardashev_' + n).run(a), res = [];
    for (const [where, dx] of [['behind', 0], ['in the gap', 4]]) {
      ST.fresh(); ST.yard({ power: false }); ST.techs('logistics'); G.inv = { 'belt-tunnel': 1 }; G.player.x = ST.X0 + 4.5; G.player.y = ST.Y0 + 2.5;
      const a = ST.put('belt-tunnel', 2, 0, E), b = ST.put('belt-tunnel', 7, 0, E); rebuildAll();
      for (let i = 0; i < 60 * 8; i++) { for (const l of [0, 1]) beltInsert(a, 'iron-plate', 0, l); ST.tick(); }
      const before = ST.total('iron-plate'), r = T('place', { item: 'belt-tunnel', x: ST.X0 + dx, y: ST.Y0, dir: 'east' }); ST.run(2);
      const c = ST.at(dx, 0), after = ST.total('iron-plate'), past = [a, b, c].some(t => t.items.some(i => i.pos > (t.len || 1) + 1e-9));
      res.push({ ok: r.ok && before === after && !past && !b.role && (dx === 0 ? c.mate === a : a.mate === c), text: `${where}: new end ${c.role}, old pair ${a.role || 'alone'}/${b.role || 'alone'}, plates ${before} before / ${after} after (pockets ${G.inv['iron-plate'] || 0})` });
    }
    return [res.every(r => r.ok), res.map(r => r.text).join('; ')];
  } },
  // turning one end of a full tunnel breaks the pair and loses nothing
  { name: 'turn-mid-tunnel', run() {
    ST.yard({ power: false }); ST.techs('logistics'); const K = KARDASHEV, T = (n, a) => K.tools.find(t => t.name === 'kardashev_' + n).run(a);
    const a = ST.belts(0, 0, E, 2), ti = ST.put('belt-tunnel', 2, 0, E), to = ST.put('belt-tunnel', 6, 0, E); rebuildAll(); G.player.x = ST.X0 + 4.5; G.player.y = ST.Y0 + 2.5;
    for (let i = 0; i < 60 * 6; i++) { for (const l of [0, 1]) beltInsert(a[0], 'iron-plate', 0, l); ST.tick(); }
    const before = ST.total('iron-plate'); const r = T('rotate', { x: to.x, y: to.y }); ST.run(3); const after = ST.total('iron-plate');
    const past = [...a, ti, to].some(b => b.items.some(i => i.pos > (b.len || 1) + 1e-9));
    return [r.ok && !ti.role && before === after && !past, `turned the way out: pair broken (${ti.role || 'no role'}), plates ${before} before / ${after} after, any past its belt's end: ${past}`];
  } },
  // a save in mid-flight loads into the same tunnel, items under the ground included
  { name: 'tunnel-save-load', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const a = ST.belts(0, 0, E, 2); ST.put('belt-tunnel', 2, 0, E); ST.put('belt-tunnel', 6, 0, E); ST.put('fast-belt-tunnel', 2, 2, E); ST.put('fast-belt-tunnel', 6, 2, E); const z = ST.belts(7, 0, E, 30);
    for (let i = 0; i < 12; i++) { beltInsert(a[0], 'iron-plate', 0, i % 2); ST.run(0.25); }
    const snap = ST.snap(); ST.reload(); const ti = ST.at(2, 0), fi = ST.at(2, 2), d = ST.diff(snap, ST.snap());
    const under = ti.items.length; ST.run(10); const out = ST.P.entAt(z[0].x, z[0].y), all = [];
    for (let i = 0; i < 30; i++) all.push(...ST.P.entAt(z[0].x + i, z[0].y).items);
    return [!d.length && ti.role === 'in' && ti.mate && fi.role === 'in' && under > 0 && all.length === 12 && out, `after loading: ${d.length ? d.join('; ') : 'same save'}, way in ${ti.role} with ${under} on it; 10 s later ${all.length} of 12 came out`];
  } },
  // a blueprint of a tunnel, stamped turned a quarter, builds a working tunnel facing the new way
  { name: 'tunnel-blueprint', run() {
    ST.yard({ power: false }); ST.techs('logistics'); const K = KARDASHEV, T = (n, a) => K.tools.find(t => t.name === 'kardashev_' + n).run(a);
    ST.put('belt', 0, 0, E); ST.put('belt-tunnel', 1, 0, E); ST.put('chest', 2, 0); ST.put('chest', 3, 0); ST.put('belt-tunnel', 4, 0, E); ST.put('belt', 5, 0, E); rebuildAll();
    G.player.x = ST.X0 + 3.5; G.player.y = ST.Y0 + 4.5; G.inv = { belt: 5, 'belt-tunnel': 5, chest: 5 };
    const cap = T('blueprint_capture', { x0: ST.X0, y0: ST.Y0, x1: ST.X0 + 5, y1: ST.Y0, name: 'under' }); const bp = G.blueprints.find(b => b.name === 'under');
    const pl = T('blueprint_place', { id: bp.id, x: ST.X0 + 10, y: ST.Y0 + 2, turns: 1 }); const built = T('build_planned', {}); rebuildAll();
    const ins = ST.ents('belt-tunnel').filter(t => t.x === ST.X0 + 10), first = ins.find(t => t.role === 'in'), last = ins.find(t => t.role === 'out');
    let came = 0; if (first) { const top = ST.P.entAt(first.x, first.y - 1); beltInsert(top || first, 'iron-plate', 0, 1); ST.run(6); const bot = ST.P.entAt(last.x, last.y + 1); came = bot ? bot.items.length + last.items.length : 0; }
    return [cap.ok !== false && pl.ok !== false && ins.length === 2 && first && last && first.dir === S && first.mate === last && came === 1, `captured, stamped a quarter turn, built: ${ins.length} ends facing ${ins.map(t => ['north', 'east', 'south', 'west'][t.dir])}, paired ${!!(first && first.mate === last)}, a plate went through: ${came}`];
  } },
  // in a mine the tunnel runs under undug rock; ends on different layers never pair; stairs in the gap do not matter
  { name: 'tunnel-in-a-mine', run() {
    ST.yard({ power: false }); ST.techs('logistics'); const P0 = ST.P; ST.put('mine-stairs', 0, 6); const B = P0.below, x = ST.X0, y = ST.Y0;
    for (let i = -1; i <= 12; i++) { const k = B.idx(x + i, y); B.tile[k] = T_ROCK; B.ore[k] = 0; } for (const i of [0, 1, 2, 7, 8, 9]) B.dig(x + i, y); rebuildAll();
    const bi = B.place('belt-tunnel', x + 2, y, E), bo = B.place('belt-tunnel', x + 7, y, E), z = B.place('belt', x + 8, y, E), a = B.place('belt', x + 1, y, E);
    // on the surface: an end right above the way in below
    const si = P0.place('belt-tunnel', x + 2, y, E); rebuildAll();
    for (let k = 0; k < 4; k++) beltInsert(a, 'iron-ore', 0.1 + k * 0.3, 1); for (let i = 0; i < 8 * 60; i++) { ST.tick(); }
    const came = z.items.length + bo.items.length, rock = [3, 4, 5, 6].every(i => B.tile[B.idx(x + i, y)] === T_ROCK);
    return [bi.mate === bo && came === 4 && rock && !si.role, `below: pair ${bi.role}/${bo.role} under ${rock ? 'undug' : 'dug'} rock, ${came} of 4 ore came through; the surface end above it pairs with nothing below: ${si.role || 'alone'}`];
  } },
  // stairs and the tunnel share the gap: a surface tunnel runs over the top of stairs
  { name: 'tunnel-over-stairs', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const a = ST.belts(0, 0, E, 2); ST.put('belt-tunnel', 2, 0, E); const st = ST.put('mine-stairs', 3, 0); const to = ST.put('belt-tunnel', 6, 0, E); const z = ST.belts(7, 0, E, 2); rebuildAll();
    for (let k = 0; k < 4; k++) { beltInsert(a[0], 'iron-plate', 0, 1); ST.run(0.5); } ST.run(8);
    return [to.mate && st.pair && z.flatMap(b => b.items).length === 4 && ST.broken().length === 0, `stairs (pair below: ${!!st.pair}) in the gap, tunnel ${to.role}: ${z.flatMap(b => b.items).length} of 4 crossed`];
  } },
  // placing a way in at the dead end of a belt that runs across it turns that belt into the tunnel, like any corner
  { name: 'tunnel-joins-corner', run() {
    ST.yard({ power: false }); ST.techs('logistics'); const K = KARDASHEV, T = (n, a) => K.tools.find(t => t.name === 'kardashev_' + n).run(a);
    G.player.x = ST.X0 + 4.5; G.player.y = ST.Y0 + 5.5; G.inv = { belt: 10, 'belt-tunnel': 6 };
    T('place_line', { item: 'belt', x0: ST.X0 + 1, y0: ST.Y0, x1: ST.X0 + 1, y1: ST.Y0 + 3 }); const r = T('place', { item: 'belt-tunnel', x: ST.X0 + 2, y: ST.Y0 + 3, dir: 'east' });
    const bent = ST.at(1, 3).dir === E; const out = T('place', { item: 'belt-tunnel', x: ST.X0 + 6, y: ST.Y0 + 3, dir: 'east' });
    // a way out never pulls a crossing belt into its shut back
    G.player.x = ST.X0 + 8.5; T('place', { item: 'belt-tunnel', x: ST.X0 + 6, y: ST.Y0 + 6, dir: 'east' }); T('place_line', { item: 'belt', x0: ST.X0 + 9, y0: ST.Y0 + 4, x1: ST.X0 + 9, y1: ST.Y0 + 6 });
    const r2 = T('place', { item: 'belt-tunnel', x: ST.X0 + 10, y: ST.Y0 + 6, dir: 'east' }); const kept = ST.at(9, 6).dir === S && /way out/.test(r2.tunnel || '');
    rebuildAll(); beltInsert(ST.at(1, 0), 'iron-plate', 0, 1); ST.run(8);
    return [r.ok && bent && out.ok && ST.at(6, 3).items.length + (ST.at(7, 3) ? ST.at(7, 3).items.length : 0) === 1 && r2.ok && kept, `a line south, then a way in east at its end: the end turned east ${bent} (${r.joined ? 'told' : 'not told'}); a plate rode the corner and the tunnel: ${ST.at(6, 3).items.length}; a way out never turns a belt into its back: ${kept}`];
  } },
  // the supply view follows a belt line through a tunnel back to the inserter that fills it
  { name: 'supply-through-tunnel', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const src = ST.put('chest', 0, 2, 0, { inv: { 'iron-plate': 50 } }); const ins = ST.put('burner-inserter', 0, 1, N, { fuel: { item: 'coal', n: 5 } });
    ST.belts(0, 0, E, 2); ST.put('belt-tunnel', 2, 0, E); ST.put('chest', 3, 0); ST.put('belt-tunnel', 6, 0, E); const end = ST.belts(7, 0, E, 2); rebuildAll();
    const Gr = supplyGraph(ST.P), srcs = supplyBeltSources(Gr, end[1]);
    return [srcs.some(s => s.from === src && s.items.includes('iron-plate')), `belt after the tunnel is fed by: ${srcs.map(s => `${s.from.type} (${s.items})`).join(', ') || 'nothing'}`];
  } },
  // the agent tools: placing tells whether an end paired and where its mate is; inspect says which end it is
  { name: 'tunnel-agent-tools', run() {
    ST.yard({ power: false }); const K = KARDASHEV, T = (n, a) => K.tools.find(t => t.name === 'kardashev_' + n).run(a);
    const closed = T('item_info', { item: 'belt-tunnel' }); ST.techs('logistics'); G.player.x = ST.X0 + 4.5; G.player.y = ST.Y0 + 3.5; G.inv = { 'belt-tunnel': 4 };
    const one = T('place', { item: 'belt-tunnel', x: ST.X0 + 2, y: ST.Y0, dir: 'east' }), two = T('place', { item: 'belt-tunnel', x: ST.X0 + 6, y: ST.Y0, dir: 'east' }), far = T('place', { item: 'belt-tunnel', x: ST.X0 + 2, y: ST.Y0 + 1, dir: 'east' });
    rebuildAll(); const look = T('inspect', { x: ST.X0 + 6, y: ST.Y0 }), info = T('item_info', { item: 'belt-tunnel' });
    const said = [one.tunnel, two.tunnel, far.tunnel, look.building && look.building.tunnel].map(s => s || '-');
    const ok = (closed.ok === false || closed.notOpenYet || closed.recipe && !closed.recipe.unlocked) && info.recipe && info.recipe.unlocked === true && /no (mate|partner)|alone/i.test(one.tunnel || '') && /way out/i.test(two.tunnel || '') && /2,|\b\d+,\d+/.test(two.tunnel || '') && /way out/i.test((look.building && look.building.tunnel) || '') && /apart/.test(info.about || '');
    return [ok, `before Logistics: ${closed.error || closed.notOpenYet || "told"}; place answers: ${said.join(' | ')}`];
  } },
  // a storm that wrecks one end leaves the other a plain belt tile with nothing past its end
  { name: 'tunnel-end-wrecked', run() {
    ST.yard({ power: false }); ST.techs('logistics');
    const a = ST.belts(0, 0, E, 2), ti = ST.put('belt-tunnel', 2, 0, E), to = ST.put('belt-tunnel', 6, 0, E); rebuildAll();
    for (let i = 0; i < 60 * 6; i++) { for (const l of [0, 1]) beltInsert(a[0], 'iron-plate', 0, l); ST.tick(); }
    ST.P.remove(to); ST.run(2); const past = ti.items.filter(i => i.pos > 1 + 1e-9).length, spaced = [0, 1].every(l => { const p = ti.items.filter(i => i.lane === l).map(i => i.pos).sort((x, y) => x - y); return p.every((v, i) => !i || v - p[i - 1] >= GAP - 0.002); });
    return [!ti.role && past === 0 && spaced && ST.badNumbers().length === 0, `way out wrecked: way in is now ${ti.role || 'a plain tile'} holding ${ti.items.length}, ${past} past its end, spacing kept ${spaced}`];
  } },
];
