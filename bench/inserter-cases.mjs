/* global IT, N, E, S, W */
// The inserter cases (bench/inserter-check.mjs). Each run() executes in the page: it builds into the
// test yard with IT.put (yard-relative tiles; N, E, S, W are 0..3 there), runs the game with
// IT.run(seconds) and returns [ok, detail]. A pole on row 3 or nearer the top reaches the power bus.
export const CASES = [
  // the basic row: chest > inserter > assembler > inserter > chest
  { name: 'basic-row', run() {
    IT.reset(); IT.pole(3, 0);
    const c = IT.put('chest', 0, 2), a = IT.put('assembler', 2, 1); IT.put('inserter', 1, 2, E); IT.put('inserter', 5, 2, E); const d = IT.put('chest', 6, 2);
    a.recipe = 'iron-gear'; c.inv['iron-plate'] = 60; IT.run(90);
    return [IT.inv(d, 'iron-gear') === 30, `gears out ${IT.inv(d, 'iron-gear')} of 30, plates left ${IT.inv(c, 'iron-plate')}`];
  } },
  // a chest of plates and stuff the assembler never uses: the inserter must not pick up the stuff
  { name: 'mixed-chest-1', run() {
    IT.reset(); IT.pole(3, 0);
    const c = IT.put('chest', 0, 2), a = IT.put('assembler', 2, 1), i = IT.put('inserter', 1, 2, E);
    a.recipe = 'iron-gear'; c.inv['copper-plate'] = 50; c.inv.stone = 50; c.inv['iron-plate'] = 20; IT.run(40);
    return [!c.inv['iron-plate'] && c.inv['copper-plate'] === 50 && c.inv.stone === 50, `chest ${JSON.stringify(c.inv)}, hand ${IT.hand(i)}`];
  } },
  // two ingredients from one mixed chest with bigger grips: circuits need 3 cable and 1 plate
  { name: 'mixed-chest-grip3', run() {
    IT.reset(['logistic-science', 'inserter-capacity', 'inserter-capacity-2']); IT.pole(3, 0);
    const c = IT.put('chest', 0, 2), a = IT.put('assembler', 2, 1), i = IT.put('inserter', 1, 2, E); IT.put('inserter', 5, 2, E); const d = IT.put('chest', 6, 2);
    a.recipe = 'circuit'; c.inv['iron-plate'] = 200; c.inv['copper-cable'] = 300; IT.run(240);
    return [IT.inv(d, 'circuit') >= 60, `circuits ${IT.inv(d, 'circuit')}, inserter ${IT.hand(i)}, asm ${JSON.stringify(a.inv)} ${a.status}`];
  } },
  // two inserters feed one assembler from two chests of the same mix: they race for the last room
  { name: 'two-feeders-race', run() {
    IT.reset(['logistic-science', 'inserter-capacity']); IT.pole(1, 1); IT.pole(5, 1);
    const a = IT.put('assembler', 2, 2), c1 = IT.put('chest', 0, 3), c2 = IT.put('chest', 3, 0), i1 = IT.put('inserter', 1, 3, E), i2 = IT.put('inserter', 3, 1, S);
    IT.put('inserter', 5, 3, E); const d = IT.put('chest', 6, 3);
    a.recipe = 'circuit'; for (const c of [c1, c2]) { c.inv['iron-plate'] = 100; c.inv['copper-cable'] = 300; }
    IT.run(300);
    return [IT.inv(d, 'circuit') >= 100, `circuits ${IT.inv(d, 'circuit')}, feeders ${IT.hand(i1)} / ${IT.hand(i2)}, asm ${JSON.stringify(a.inv)} ${a.status}`];
  } },
  // a lab beside a belt carrying red and green packs, researching something that needs both
  { name: 'lab-mixed-belt', run() {
    IT.reset(['logistic-science']); IT.pole(1, 0);
    const l = IT.put('lab', 2, 1), i = IT.put('inserter', 1, 2, E); let top; for (let y = 0; y < 8; y++) { const b = IT.put('belt', 0, y, S); if (!y) top = b; } IT.sink(0, 8, S);
    G.tech.cur = 'automation-2'; G.tech.done.steel = true;
    const fed = IT.runFeed(400, top, ['red-science', 'red-science', 'red-science', 'green-science']);
    const p = G.tech.prog['automation-2'] || 0;
    return [p >= 15, `fed ${fed}, units ${p}, lab ${JSON.stringify(l.inv)} ${l.status}, inserter ${IT.hand(i)}`];
  } },
  // the same with two labs side by side and bigger grips
  { name: 'labs-mixed-belt-grip', run() {
    IT.reset(['logistic-science', 'inserter-capacity', 'inserter-capacity-2']); IT.pole(1, 0); IT.pole(1, 3);
    const l1 = IT.put('lab', 2, 0), l2 = IT.put('lab', 2, 4), i1 = IT.put('inserter', 1, 1, E), i2 = IT.put('inserter', 1, 5, E); IT.pole(1, 7); let top; for (let y = 0; y < 9; y++) { const b = IT.put('belt', 0, y, S); if (!y) top = b; } IT.sink(0, 9, S);
    G.tech.cur = 'automation-2'; G.tech.done.steel = true;
    const fed = IT.runFeed(400, top, ['red-science', 'red-science', 'green-science']);
    const p = G.tech.prog['automation-2'] || 0;
    return [p >= 25, `fed ${fed}, units ${p}, labs ${JSON.stringify(l1.inv)} / ${JSON.stringify(l2.inv)}, inserters ${IT.hand(i1)} / ${IT.hand(i2)}`];
  } },
  // the recipe is changed while the feeding inserter holds an ingredient of the old one
  { name: 'recipe-change-holding', run() {
    IT.reset(); IT.pole(3, 0);
    const c = IT.put('chest', 0, 2), a = IT.put('assembler', 2, 1), i = IT.put('inserter', 1, 2, E); IT.put('inserter', 5, 2, E); const d = IT.put('chest', 6, 2);
    a.recipe = 'iron-gear'; c.inv['iron-plate'] = 30; c.inv['copper-plate'] = 30;
    for (let n = 0; n < 600 && !(i.hand === 'iron-plate' && i.phase === 1); n++) IT.tick();
    const held = IT.hand(i); KARDASHEV.api.setRecipe(IT.X0 + 2, IT.Y0 + 1, 'copper-cable'); IT.run(60);
    return [IT.inv(d, 'copper-cable') >= 40 && !i.hand, `held ${held} at the switch; cable out ${IT.inv(d, 'copper-cable')}, inserter now ${IT.hand(i)}`];
  } },
  // the recipe is changed mid-craft through the API: the ingredients already in use come back, as from the panel
  { name: 'recipe-change-refund', run() {
    IT.reset(); IT.pole(3, 0);
    const a = IT.put('assembler', 2, 1); a.recipe = 'iron-gear'; a.inv['iron-plate'] = 2; IT.run(0.3);
    const before = G.inv['iron-plate'] || 0, prog = a.prog; KARDASHEV.api.setRecipe(IT.X0 + 2, IT.Y0 + 1, 'copper-cable');
    const got = (G.inv['iron-plate'] || 0) - before;
    return [prog > 0 && got === 2, `progress ${prog.toFixed(2)} at the switch, plates back ${got} of 2`];
  } },
  // a lab fed from a mixed belt and from a mixed chest by two inserters; then its research changes to a red-only one
  { name: 'lab-two-feeders-switch', run() {
    IT.reset(['logistic-science']); IT.pole(1, 0); IT.pole(5, 0); IT.pole(5, 4);
    const l = IT.put('lab', 2, 1), i1 = IT.put('inserter', 1, 2, E), i2 = IT.put('inserter', 3, 4, N); let top; for (let y = 0; y < 8; y++) { const b = IT.put('belt', 0, y, S); if (!y) top = b; }
    IT.sink(0, 8, S); const c = IT.put('chest', 3, 5); c.inv = { 'red-science': 200, 'green-science': 200 };
    G.tech.cur = 'automation-2'; G.tech.done.steel = true;
    IT.runFeed(200, top, ['red-science', 'green-science']);
    G.tech.cur = 'fast-inserter'; G.tech.prog['fast-inserter'] = 0;
    IT.runFeed(200, top, ['red-science', 'green-science']);
    const p = G.tech.prog['fast-inserter'] || 0, done = G.tech.done['fast-inserter'];
    return [done || p >= 20, `fast-inserter units ${done ? 'done' : p}, lab ${JSON.stringify(l.inv)} ${l.status}, inserters ${IT.hand(i1)} / ${IT.hand(i2)}`];
  } },
  // a furnace fed from a belt carrying iron and copper ore mixed, with an output inserter
  { name: 'furnace-mixed-ore-belt', run() {
    IT.reset(); const f = IT.put('stone-furnace', 2, 2); f.fuel = { item: 'coal', n: 50 };
    let top; for (let y = 0; y < 8; y++) { const b = IT.put('belt', 0, y, S); if (!y) top = b; } IT.sink(0, 8, S);
    const i = IT.put('burner-inserter', 1, 2, E, { fuel: { item: 'coal', n: 10 } }), o = IT.put('burner-inserter', 4, 2, E, { fuel: { item: 'coal', n: 10 } }), d = IT.put('chest', 5, 2);
    IT.runFeed(300, top, ['iron-ore', 'copper-ore']);
    return [IT.inv(d, 'iron-plate') + IT.inv(d, 'copper-plate') >= 50, `plates ${JSON.stringify(d.inv)}, furnace in ${JSON.stringify(f.inp)} out ${JSON.stringify(f.out)} ${f.status}, inserters ${IT.hand(i)} / ${IT.hand(o)}`];
  } },
  // ore and coal from one chest into a furnace: coal goes in as fuel up to 5, ore as input
  { name: 'furnace-ore-and-coal', run() {
    IT.reset(); const c = IT.put('chest', 0, 2), i = IT.put('burner-inserter', 1, 2, E, { fuel: { item: 'coal', n: 2 } }), f = IT.put('stone-furnace', 2, 2);
    c.inv.coal = 30; c.inv['iron-ore'] = 100; IT.put('burner-inserter', 4, 2, E, { fuel: { item: 'coal', n: 10 } }); const d = IT.put('chest', 5, 2);
    IT.run(300);
    return [IT.inv(d, 'iron-plate') >= 70, `plates ${IT.inv(d, 'iron-plate')}, chest ${JSON.stringify(c.inv)}, furnace fuel ${JSON.stringify(f.fuel)} in ${JSON.stringify(f.inp)}, inserter ${IT.hand(i)} fuel ${JSON.stringify(i.fuel)}`];
  } },
  // a chain of burner inserters fuelling furnaces from one coal belt: every furnace gets coal
  { name: 'coal-belt-shared', run() {
    IT.reset(); let top; for (let x = 0; x < 13; x++) { const b = IT.put('belt', x, 0, E); if (!x) top = b; }
    const fs = []; for (let k = 0; k < 4; k++) { IT.put('burner-inserter', 1 + k * 3, 1, S); const f = IT.put('stone-furnace', 1 + k * 3, 2); f.inp = { item: 'iron-ore', n: 50 }; fs.push(f); }
    IT.runFeed(120, top, ['coal']);
    const fuel = fs.map(f => f.fuel ? f.fuel.n : 0);
    return [fuel.every(n => n > 0), `furnace fuel west to east: ${fuel.join(', ')}; plates ${fs.map(f => f.out ? f.out.n : 0).join(', ')}`];
  } },
  // an inserter dropping onto a splitter
  { name: 'onto-splitter', run() {
    IT.reset(['logistics']); IT.pole(0, 0);
    const c = IT.put('chest', 1, 0), i = IT.put('inserter', 1, 1, S); IT.put('splitter', 1, 2, S);
    for (let y = 3; y < 6; y++) { IT.put('belt', 1, y, S); IT.put('belt', 2, y, S); } IT.sink(1, 6, S); IT.sink(2, 6, S);
    c.inv['iron-plate'] = 20; IT.run(40);
    return [!c.inv['iron-plate'], `left in the chest ${IT.inv(c, 'iron-plate')} of 20, inserter ${IT.hand(i)}`];
  } },
  // an inserter taking from a splitter
  { name: 'from-splitter', run() {
    IT.reset(['logistics']); IT.pole(3, 2);
    let top; for (let y = 0; y < 3; y++) { const b = IT.put('belt', 1, y, S); if (!y) top = b; } IT.put('splitter', 1, 3, S);
    IT.put('belt', 1, 4, S); IT.put('belt', 2, 4, S); // both outputs end: the splitter backs up and the inserter takes from it
    const i = IT.put('inserter', 2, 2, N), d = IT.put('chest', 2, 1);
    IT.runFeed(60, top, ['iron-plate']);
    return [IT.inv(d, 'iron-plate') >= 20, `chest ${IT.inv(d, 'iron-plate')}, inserter ${IT.hand(i)}`];
  } },
  // a burner drill fuelled by an inserter from a coal belt: topped up, not filled to 50
  { name: 'drill-fuel-cap', run() {
    IT.reset(); const P = G.planet; for (let y = 2; y < 4; y++) for (let x = 2; x < 4; x++) { const k = P.idx(IT.X0 + x, IT.Y0 + y); P.ore[k] = ORE_ID['iron-ore']; P.amt[k] = 5000; }
    let top; for (let x = 0; x < 6; x++) { const b = IT.put('belt', x, 0, E); if (!x) top = b; } IT.sink(6, 0, E);
    IT.put('burner-inserter', 2, 1, S, { fuel: { item: 'coal', n: 5 } }); const dr = IT.put('burner-drill', 2, 2, S); IT.put('chest', 2, 4);
    IT.runFeed(120, top, ['coal']);
    return [dr.fuel && dr.fuel.n >= 1 && dr.fuel.n <= 6, `drill fuel ${JSON.stringify(dr.fuel)} ${dr.status}`];
  } },
  // a long-arm inserter passes over a belt
  { name: 'long-over-belt', run() {
    IT.reset(['long-inserters']); IT.pole(2, 0);
    const c = IT.put('chest', 0, 2); IT.put('belt', 1, 2, N); const i = IT.put('long-inserter', 2, 2, E); IT.put('belt', 3, 2, N); const d = IT.put('chest', 4, 2);
    c.inv['iron-plate'] = 30; IT.run(40);
    return [IT.inv(d, 'iron-plate') === 30, `far chest ${IT.inv(d, 'iron-plate')} of 30, inserter ${IT.hand(i)}`];
  } },
  // a sorting inserter whose filter is changed while it holds the old item
  { name: 'sorting-filter-change', run() {
    IT.reset(['sorting-inserters']); IT.pole(1, 0);
    const c = IT.put('chest', 0, 2), i = IT.put('sorting-inserter', 1, 2, E, { filter: 'iron-plate' }), d = IT.put('chest', 2, 2);
    c.inv['iron-plate'] = 20; c.inv['copper-plate'] = 20;
    for (let n = 0; n < 600 && !(i.hand && i.phase === 1); n++) IT.tick();
    KARDASHEV.api.setFilter ? KARDASHEV.api.setFilter(IT.X0 + 1, IT.Y0 + 2, 'copper-plate') : (i.filter = 'copper-plate');
    IT.run(40);
    return [IT.inv(d, 'copper-plate') === 20, `target ${JSON.stringify(d.inv)}, source ${JSON.stringify(c.inv)}, inserter ${IT.hand(i)}`];
  } },
  // picking an inserter up mid-swing gives back what it held
  { name: 'pickup-holding', run() {
    IT.reset(); IT.pole(1, 0);
    const c = IT.put('chest', 0, 2), i = IT.put('inserter', 1, 2, E); IT.put('chest', 2, 2); c.inv['iron-plate'] = 5;
    for (let n = 0; n < 600 && !(i.hand && i.phase === 1); n++) IT.tick();
    const before = G.inv['iron-plate'] || 0; pickUp(i); const got = (G.inv['iron-plate'] || 0) - before;
    return [got === 1, `got back ${got} plate`];
  } },
  // a save and load mid-swing keeps the item in the hand
  { name: 'save-load-holding', run() {
    IT.reset(); IT.pole(1, 0);
    const c = IT.put('chest', 0, 2), i = IT.put('inserter', 1, 2, E); const d = IT.put('chest', 2, 2); c.inv['iron-plate'] = 5;
    for (let n = 0; n < 600 && !(i.hand && i.phase === 1); n++) IT.tick();
    const at = [i.x, i.y]; loadGame(saveData()); const j = G.planet.entAt(at[0], at[1]);
    const held = j && j.hand; IT.run(20); const k = G.planet.entAt(at[0] + 1, at[1]);
    return [held === 'iron-plate' && k && k.inv['iron-plate'] === 5, `after load: hand ${j && IT.hand(j)}, target ${k && JSON.stringify(k.inv)}`];
  } },
  // a gear assembler feeding a brass-pack assembler directly, which feeds a lab directly
  { name: 'machine-to-machine', run() {
    IT.reset(); IT.pole(3, 0); IT.pole(7, 0); IT.pole(11, 0); IT.pole(8, 4);
    const c = IT.put('chest', 0, 2), g1 = IT.put('assembler', 2, 1), r1 = IT.put('assembler', 6, 1), l = IT.put('lab', 10, 1); c.inv['iron-plate'] = 100;
    const cc = IT.put('chest', 7, 5); cc.inv['copper-plate'] = 50; IT.put('inserter', 7, 4, N);
    IT.put('inserter', 1, 2, E); IT.put('inserter', 5, 2, E); IT.put('inserter', 9, 2, E);
    g1.recipe = 'iron-gear'; r1.recipe = 'red-science'; G.tech.cur = 'fast-inserter'; IT.run(300);
    const ci = G.planet.entAt(IT.X0 + 7, IT.Y0 + 4); return [(G.tech.prog['fast-inserter'] || 0) >= 10, `copper inserter ${ci && IT.hand(ci)} chest ${JSON.stringify(cc.inv)}, units ${G.tech.prog['fast-inserter']}, packs in lab ${JSON.stringify(l.inv)}, pack asm ${JSON.stringify(r1.inv)} ${r1.status}`];
  } },
  // chest to belt: fills the far lane, at the inserter's speed
  { name: 'chest-to-belt-rate', run() {
    IT.reset(); IT.pole(1, 0);
    const c = IT.put('chest', 1, 1), i = IT.put('inserter', 1, 2, S); for (let x = 0; x < 6; x++) IT.put('belt', x, 3, E); IT.sink(6, 3, E);
    c.inv['iron-plate'] = 200; IT.run(60);
    const moved = 200 - IT.inv(c, 'iron-plate');
    return [moved >= 45 && moved <= 52, `moved ${moved} in 60 s (rate ${BUILD.inserter.rate} swings/s), inserter ${IT.hand(i)}`];
  } },
  // belt to belt
  { name: 'belt-to-belt', run() {
    IT.reset(); IT.pole(1, 3);
    let top; for (let x = 0; x < 6; x++) { const b = IT.put('belt', x, 0, E); if (!x) top = b; } IT.sink(6, 0, E);
    const i = IT.put('inserter', 2, 1, S); for (let x = 0; x < 7; x++) IT.put('belt', x, 2, E);
    IT.runFeed(60, top, ['iron-plate']);
    const lower = [...G.planet.ents.values()].filter(e => e.k === 'belt' && e.y === IT.Y0 + 2).reduce((n, b) => n + b.items.length, 0);
    return [lower >= 10, `items on the lower belt ${lower}, inserter ${IT.hand(i)}`];
  } },
  // a burner inserter with no fuel takes coal from the chest it serves for itself, then moves the ore
  { name: 'burner-self-fuel', run() {
    IT.reset(); const c = IT.put('chest', 0, 2), i = IT.put('burner-inserter', 1, 2, E), d = IT.put('chest', 2, 2);
    c.inv.coal = 3; c.inv['iron-ore'] = 20; IT.run(60);
    return [IT.inv(d, 'iron-ore') === 20, `target ${JSON.stringify(d.inv)}, inserter fuel ${JSON.stringify(i.fuel)} ${IT.hand(i)}`];
  } },
  // a burner inserter feeding a boiler from a coal chest keeps it at 5 and no more
  { name: 'boiler-fuel', run() {
    IT.reset(); const c = IT.put('chest', 0, 2), i = IT.put('burner-inserter', 1, 2, E), b = IT.put('boiler', 2, 2); c.inv.coal = 50; IT.run(30);
    return [b.fuel && b.fuel.n === 5 && !i.hand, `boiler fuel ${JSON.stringify(b.fuel)}, inserter ${IT.hand(i)}, chest ${IT.inv(c, 'coal')}`];
  } },
  // grip 3 onto a burner's fuel: never more in the hand than the fuel slot takes
  { name: 'grip-fuel', run() {
    IT.reset(['logistic-science', 'inserter-capacity', 'inserter-capacity-2']); IT.pole(1, 0);
    const c = IT.put('chest', 0, 2), i = IT.put('inserter', 1, 2, E), f = IT.put('burner-inserter', 2, 2, E); f.fuel = { item: 'coal', n: 4 }; c.inv.coal = 50; IT.run(10);
    return [!i.hand, `burner inserter fuel ${JSON.stringify(f.fuel)}, feeder ${IT.hand(i)}`];
  } },
  // grip 3 onto a stone furnace with steel: 5 plates make one, it holds up to 50 of input
  { name: 'steel-chain', run() {
    IT.reset(['steel', 'logistic-science', 'inserter-capacity', 'inserter-capacity-2']); IT.pole(1, 0); IT.pole(4, 0); IT.pole(7, 1);
    const c = IT.put('chest', 0, 2), f1 = IT.put('stone-furnace', 2, 2), f2 = IT.put('stone-furnace', 5, 2); f1.fuel = { item: 'coal', n: 50 }; f2.fuel = { item: 'coal', n: 50 };
    IT.put('inserter', 1, 2, E); IT.put('inserter', 4, 2, E); IT.put('inserter', 7, 2, E); const d = IT.put('chest', 8, 2); c.inv['iron-ore'] = 100;
    IT.run(400);
    return [IT.inv(d, 'steel-plate') >= 15, `steel ${IT.inv(d, 'steel-plate')}, f1 ${JSON.stringify(f1.inp)}>${JSON.stringify(f1.out)}, f2 ${JSON.stringify(f2.inp)}>${JSON.stringify(f2.out)}`];
  } },
  // an inserter turned while holding drops at its new target
  { name: 'rotate-holding', run() {
    IT.reset(); IT.pole(1, 0);
    const c = IT.put('chest', 0, 2), i = IT.put('inserter', 1, 2, E), a = IT.put('chest', 2, 2), b = IT.put('chest', 1, 3); c.inv['iron-plate'] = 1;
    for (let n = 0; n < 600 && !(i.hand && i.phase === 1); n++) IT.tick();
    i.dir = S; G.planet.dirty = true; IT.run(5);
    return [IT.inv(b, 'iron-plate') === 1 && !IT.inv(a, 'iron-plate'), `south chest ${IT.inv(b, 'iron-plate')}, east chest ${IT.inv(a, 'iron-plate')}, inserter ${IT.hand(i)}`];
  } },
  // bigger grips at capped targets: a fusion reactor (10 cells) and a gun tower (200 rounds) never leave a jammed hand
  { name: 'grip-capped-targets', run() {
    IT.reset(['logistic-science', 'inserter-capacity', 'inserter-capacity-2']); IT.pole(1, 0); IT.pole(9, 0);
    const c1 = IT.put('chest', 0, 2), i1 = IT.put('inserter', 1, 2, E), r = IT.put('fusion-reactor', 2, 1); r.fuel = { item: 'fusion-cell', n: 9 }; c1.inv['fusion-cell'] = 10;
    const c2 = IT.put('chest', 8, 2), i2 = IT.put('inserter', 9, 2, E), t = IT.put('gun-tower', 10, 2); t.inv.rounds = 199; c2.inv.rounds = 10;
    IT.run(4);
    return [!i1.hand && !i2.hand && r.fuel.n === 10 && t.inv.rounds === 200, `reactor ${r.fuel.n} cells, feeder ${IT.hand(i1)}; tower ${t.inv.rounds} rounds, feeder ${IT.hand(i2)}`];
  } },
  // a bigger grip into a chest with room for only part of it
  { name: 'grip-nearly-full-chest', run() {
    IT.reset(['logistic-science', 'inserter-capacity', 'inserter-capacity-2']); IT.pole(1, 0);
    const c = IT.put('chest', 0, 2), i = IT.put('inserter', 1, 2, E), d = IT.put('chest', 2, 2);
    for (let k = 0; k < 15; k++) d.inv['item' + k] = 0; d.inv = { stone: 15 * 50 + 49 }; c.inv.stone = 20; IT.run(5);
    return [!i.hand && d.inv.stone === 800 && c.inv.stone === 19, `target ${d.inv.stone} of 800, source ${c.inv.stone}, inserter ${IT.hand(i)}`];
  } },
  // an inserter puts plates into a gear assembler while another takes gears to a chest that fills up:
  // once the chest is full and the assembler backs up, no plate is lost or stuck in a hand for good
  { name: 'backed-up-output', run() {
    IT.reset(); IT.pole(1, 2); IT.pole(5, 2);
    const a = IT.put('assembler', 2, 2), c = IT.put('chest', 0, 3), i = IT.put('inserter', 1, 3, E); IT.put('inserter', 5, 3, E); const d = IT.put('chest', 6, 3);
    a.recipe = 'iron-gear'; c.inv['iron-plate'] = 500; d.inv = { stone: 15 * 50, 'iron-gear': ITEMS['iron-gear'].stack - 10 }; const g0 = d.inv['iron-gear']; IT.run(400);
    const plates = IT.count(c, 'iron-plate') + IT.count(a, 'iron-plate') + IT.count(i, 'iron-plate') + 2 * (IT.count(a, 'iron-gear') + IT.count(d, 'iron-gear') - g0) + (a.prog > 0 ? 2 : 0);
    return [d.inv['iron-gear'] - g0 === 10 && a.status === 'blocked' && plates === 500, `gears into the chest ${d.inv['iron-gear'] - g0}, asm ${a.status} ${JSON.stringify(a.inv)} out ${JSON.stringify(a.out)}, feeder ${IT.hand(i)}, plates accounted ${plates}`];
  } },
  // two inserters swing the last green pack a lab has room for while it researches a red-only tech:
  // the one that loses the race puts its pack back and goes on with red
  { name: 'race-last-slot', run() {
    IT.reset(['logistic-science']); IT.pole(1, 0); IT.pole(5, 0); IT.pole(5, 4);
    const l = IT.put('lab', 2, 1), c1 = IT.put('chest', 0, 2), c2 = IT.put('chest', 3, 5), i1 = IT.put('inserter', 1, 2, E), i2 = IT.put('inserter', 3, 4, N);
    c1.inv = { 'red-science': 30 }; c2.inv = { 'red-science': 30 }; l.inv = { 'green-science': 19 };
    for (const i of [i1, i2]) Object.assign(i, { hand: 'green-science', hn: 1, phase: 1, t: 0.9 });
    G.tech.cur = 'fast-inserter'; IT.run(120);
    return [!i1.hand && !i2.hand && (G.tech.prog['fast-inserter'] || 0) >= 8, `lab ${JSON.stringify(l.inv)} ${l.status}, units ${G.tech.prog['fast-inserter']}, chests ${JSON.stringify(c1.inv)} / ${JSON.stringify(c2.inv)}, inserters ${IT.hand(i1)} / ${IT.hand(i2)}`];
  } },
  // found by these cases: research done by doing (Steel processing after 400 plates) used to stop the labs' research
  { name: 'trigger-keeps-research', run() {
    IT.reset(); G.tech.cur = 'fast-inserter'; G.stats.smelted = { ...(G.stats.smelted || {}), 'iron-plate': 400 }; IT.run(1);
    return [!!G.tech.done.steel && G.tech.cur === 'fast-inserter', `steel ${G.tech.done.steel}, labs on ${G.tech.cur}`];
  } },
];
