/* global G, ST, BUILD, ITEMS, RECIPES, RECIPE, TECH, N, E, S, W, machineMakes, setMachineRecipe, pickUp, handInsert, accepts, insert, ORE_ID, OIL, rebuildAll, techDone */
// Machines: every recipe in the machine that makes it, speeds, fuel, drills and what happens when they back up.
export const MACHINES = [
  // the sweep: each of the 160-odd recipes, given its ingredients and fluids, comes out of a machine built for it
  { name: 'every-recipe-runs', run() {
    const bad = [], seen = { hand: 0, furnace: 0, chem: 0, orbit: 0 };
    for (const r of RECIPES) {
      if (r.by === 'silo') continue; // the silo has its own cases (space)
      ST.fresh(); ST.yard({ w: 24, h: 16 }); if (r.tech) G.tech.done[r.tech] = true;
      const type = r.by === 'furnace' ? 'electric-furnace' : r.by ? Object.keys(BUILD).find(k => machineMakes(k, r)) : 'assembler-2';
      const b = BUILD[type], m = ST.put(type, 8, 6), fl = [...Object.keys(r.fin || {}).map(f => [f, r.fin[f] * 3]), ...Object.keys(r.fout || {}).map(f => [f, 0])];
      const sides = [[-3, 0], [b.w, 0], [0, -3], [0, b.h]]; const tanks = {};
      fl.forEach(([f, amt], i) => { const t = ST.put('storage-tank', 8 + sides[i][0], 6 + sides[i][1]); if (amt) { t.ffl = f; t.famt = amt; } tanks[f + (amt ? '' : '>')] = t; });
      ST.power(m);
      if (r.by === 'furnace') { const k = Object.keys(r.in)[0]; m.inp = { item: k, n: r.in[k] * 2 }; } else { m.recipe = r.id; for (const k in r.in) m.inv[k] = r.in[k] * 2; }
      const outItem = Object.keys(r.out)[0], made = () => (outItem ? (m.out && m.out.item === outItem ? m.out.n : 0) >= r.out[outItem] : Object.keys(r.fout).every(f => m.fnets.some(n => n.fluid === f && n.amt >= r.fout[f] - 1e-6 && !(r.fin || {})[f])));
      const t = ST.until(made, r.t / b.speed * 3 + 5);
      if (r.space) { seen.orbit++; if (m.status !== 'needsorbit' || t >= 0) bad.push(`${r.id}: an orbit-only recipe ran on the ground (${m.status})`); continue; }
      seen[r.by === 'furnace' ? 'furnace' : r.by ? 'chem' : 'hand']++;
      if (t < 0) { bad.push(`${r.id} in ${type}: nothing after ${(r.t / b.speed * 3 + 5).toFixed(0)} s (${m.status})`); continue; }
      // one batch takes its time: not faster than the recipe allows
      if (t < r.t / b.speed * 0.9 - 0.1) bad.push(`${r.id}: done in ${t.toFixed(2)} s, the recipe takes ${(r.t / b.speed).toFixed(2)}`);
    }
    return [!bad.length, bad.length ? bad.join('; ') : `ran ${seen.hand} assembler, ${seen.furnace} furnace and ${seen.chem} chemical recipes; ${seen.orbit} orbit-only recipes refused on the ground`];
  } },
  // the three assembling machines and the workshop work at their listed speeds
  { name: 'assembler-speeds', run() {
    const res = {};
    for (const type of ['workshop', 'assembler', 'assembler-2', 'fabricator']) {
      ST.fresh(); ST.yard(); const m = ST.put(type, 4, 4, 0, { recipe: 'iron-gear' }); m.inv['iron-plate'] = 1000; if (BUILD[type].burner) m.fuel = { item: 'coal', n: 20 }; ST.power(m);
      ST.run(1); const a = G.stats.assembled['iron-gear'] || 0; for (let i = 0; i < 3600; i++) { if (m.out && m.out.n > 50) m.out.n = 0; ST.tick(); }
      res[type] = (G.stats.assembled['iron-gear'] || 0) - a;
    }
    const want = t => 60 * BUILD[t].speed / 0.5, ok = Object.keys(res).every(t => Math.abs(res[t] - want(t)) <= 1);
    return [ok, Object.keys(res).map(t => `${t} ${res[t]} gears a minute (${want(t)})`).join(', ')];
  } },
  // a workshop makes only its four basic parts, and burns fuel to do it
  { name: 'workshop-limits', run() {
    ST.yard({ power: false }); const m = ST.put('workshop', 2, 2);
    const can = RECIPES.filter(r => machineMakes('workshop', r)).map(r => r.id), cannot = machineMakes('workshop', RECIPE['red-science']) || machineMakes('workshop', RECIPE.inserter);
    m.recipe = 'copper-cable'; m.inv['copper-plate'] = 10; ST.run(10); const cold = m.status, made0 = m.out ? m.out.n : 0;
    const took = handInsert(m, 'coal', 60); ST.run(30);
    return [can.sort().join() === 'circuit,copper-cable,iron-gear,pipe' && !cannot && cold === 'nofuel' && !made0 && took === 50 && m.out && m.out.n === 20, `makes ${can.join(', ')}; without fuel: ${cold}; took ${took} of 60 coal (50 fit); then made ${m.out ? m.out.n : 0} cable from 10 plates`];
  } },
  // wood as an ingredient is not burnt as fuel, and fuel that is an ingredient goes to the recipe
  { name: 'workshop-fuel-vs-ingredient', run() {
    ST.yard({ power: false }); const m = ST.put('workshop', 2, 2); m.recipe = 'pipe';
    const before = { ...m.inv }; const r = RECIPE.pipe, ing = Object.keys(r.in)[0]; const n1 = handInsert(m, ing, 5), n2 = handInsert(m, 'wood', 5);
    return [n1 === 5 && m.inv[ing] === 5 && n2 === 5 && m.fuel && m.fuel.item === 'wood' && m.fuel.n === 5 && !Object.keys(before).length, `pipe takes ${ing}: ${n1} went to the recipe; 5 wood went to ${m.fuel ? 'fuel' : 'nowhere'}`];
  } },
  // furnaces: stone 1x, steel 2x, electric 2x; a stone furnace burns 90 kW of coal
  { name: 'furnace-speeds', run() {
    const res = {}; let coalJ = 0;
    for (const type of ['stone-furnace', 'steel-furnace', 'electric-furnace']) {
      ST.fresh(); ST.yard(); const f = ST.put(type, 4, 4); if (BUILD[type].burner) f.fuel = { item: 'coal', n: 50 }; ST.power(f);
      f.inp = { item: 'iron-ore', n: 50 }; for (let i = 0; i < 3200 * 6 / 100; i++) { /* warm */ } const e0 = BUILD[type].burner ? f.fuel.n * 4e6 + f.energy : 0;
      for (let i = 0; i < 64 * 60; i++) { f.inp.n = 50; ST.tick(); }
      res[type] = f.out ? f.out.n : 0; if (type === 'stone-furnace') coalJ = e0 - (f.fuel.n * 4e6 + f.energy);
    }
    // 64 s: 20 plates at speed 1 (3.2 s each), 40 at speed 2
    return [res['stone-furnace'] === 20 && res['steel-furnace'] === 40 && res['electric-furnace'] >= 39 && ST.close(coalJ, 64 * 90e3, 0.02), `64 s of iron: stone ${res['stone-furnace']} (20), steel ${res['steel-furnace']} (40), electric ${res['electric-furnace']} (40); the stone furnace burnt ${(coalJ / 1e6).toFixed(2)} MJ (5.76)`];
  } },
  // a furnace holds one kind of ore at a time, 50 of it, stops at 100 products, and takes no ore while another kind's product sits in it
  { name: 'furnace-slots', run() {
    ST.yard({ power: false }); const f = ST.put('stone-furnace', 2, 2); f.fuel = { item: 'coal', n: 5 };
    const a = handInsert(f, 'iron-ore', 80), b = handInsert(f, 'copper-ore', 10); ST.run(4); const c = accepts(f, 'copper-ore');
    f.out = { item: 'iron-plate', n: 100 }; ST.run(5); const st = f.status, inp = f.inp ? f.inp.n : 0;
    f.inp = null; const d = accepts(f, 'copper-ore'), e = accepts(f, 'iron-ore'), w = handInsert(f, 'wood', 3);
    return [a === 50 && b === 0 && !c && st === 'blocked' && !d && e && w === 0 && inp > 0, `took ${a} of 80 iron ore, ${b} copper ore on top; full of plates: ${st}; empty with iron plates waiting: takes copper ore ${d}, iron ore ${e}; wood on top of coal: ${w}`];
  } },
  // what goes in comes out: ore smelted, plates made, nothing gained or lost when a furnace is picked up mid-smelt
  { name: 'furnace-conserves', run() {
    ST.yard({ power: false }); const f = ST.put('stone-furnace', 2, 2); f.fuel = { item: 'coal', n: 5 }; handInsert(f, 'iron-ore', 20); ST.run(20);
    const plates = f.out ? f.out.n : 0, ore = f.inp ? f.inp.n : 0; pickUp(f);
    return [plates + ore === 20 && G.inv['iron-plate'] === 8 + plates && (G.inv['iron-ore'] || 0) === ore && G.inv['stone-furnace'] === 2 && G.inv.coal >= 4, `after 20 s: ${plates} plates + ${ore} ore = 20; picked up: ${G.inv['iron-plate'] - 8} plates, ${G.inv['iron-ore'] || 0} ore, ${G.inv.coal} coal back`];
  } },
  // steel needs the Steel research; before it, a furnace does not take plates
  { name: 'steel-gated', run() {
    ST.yard({ power: false }); const f = ST.put('stone-furnace', 2, 2); f.fuel = { item: 'coal', n: 5 };
    const before = handInsert(f, 'iron-plate', 5); G.tech.done.steel = true; const after = handInsert(f, 'iron-plate', 5); ST.run(17);
    return [before === 0 && after === 5 && f.out && f.out.item === 'steel-plate' && f.out.n === 1, `before Steel a furnace took ${before} plates; after: ${after}, and made ${f.out ? f.out.n + ' ' + f.out.item : 'nothing'} in 17 s`];
  } },
  // a burner drill digs an ore every 4 s into the chest it faces; the ground loses exactly what it digs
  { name: 'burner-drill', run() {
    ST.yard({ power: false }); const P = ST.P; for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const k = P.idx(ST.X0 + 2 + x, ST.Y0 + 2 + y); P.ore[k] = ORE_ID['iron-ore']; P.amt[k] = 100; }
    const can = P.canPlace('burner-drill', ST.X0 + 2, ST.Y0 + 2, E), cannot = P.canPlace('burner-drill', ST.X0 + 8, ST.Y0 + 8, E);
    const d = ST.put('burner-drill', 2, 2, E), c = ST.put('chest', 4, 2); d.fuel = { item: 'coal', n: 5 }; ST.run(60.5);
    let left = 0; for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) left += P.amt[P.idx(ST.X0 + 2 + x, ST.Y0 + 2 + y)];
    const got = (c.inv['iron-ore'] || 0) + (d.hold ? 1 : 0);
    return [can && !cannot && got === 15 && left === 400 - 15 && G.stats.mined['iron-ore'] === 15, `fits on ore ${can}, off ore ${cannot}; a minute: ${got} ore (15), ground lost ${400 - left}`];
  } },
  // an electric drill reaches the 5 x 5 square round it, twice as fast, and stops when the ore is gone
  { name: 'electric-drill-area', run() {
    ST.yard(); const P = ST.P; const k = P.idx(ST.X0 + 4, ST.Y0 + 4); P.ore[k] = ORE_ID['copper-ore']; P.amt[k] = 12; // one tile, at the corner of the square
    const can = P.canPlace('electric-drill', ST.X0 + 5, ST.Y0 + 5, S); const d = ST.put('electric-drill', 5, 5, S), c = ST.put('chest', 6, 8); ST.power(d);
    const t = ST.until(() => d.status === 'depleted', 60);
    return [can && c.inv['copper-ore'] === 12 && P.ore[k] === 0 && ST.close(t, 26, 0.1), `a drill beside the ore fits: ${can}; dug ${c.inv['copper-ore'] || 0} of 12, then ${d.status} after ${t.toFixed(1)} s (12 ore at 0.5 a second, then one more stroke)`];
  } },
  // a drill with nowhere to put its ore holds one and waits; facing a belt it uses the far lane
  { name: 'drill-output', run() {
    ST.yard({ power: false }); const P = ST.P; for (let y = 0; y < 2; y++) for (let x = 0; x < 6; x++) { const k = P.idx(ST.X0 + x, ST.Y0 + 2 + y); P.ore[k] = ORE_ID.coal; P.amt[k] = 500; }
    const a = ST.put('burner-drill', 0, 2, S, { fuel: { item: 'coal', n: 5 } }), b = ST.put('burner-drill', 3, 2, S, { fuel: { item: 'coal', n: 5 } }); const belt = ST.put('belt', 3, 4, E);
    ST.run(30); const lanes = [...new Set(belt.items.map(i => i.lane))];
    return [a.status === 'notarget' && a.hold === 'coal' && G.stats.mined.coal === 4 && belt.items.length === 2 && lanes.join() === '1' && b.status === 'blocked', `nothing in front: ${a.status}, holds ${a.hold}; onto a belt running east from the north: lane ${lanes} (far side = right = 1), ${belt.items.length} on the dead-end tile ahead of where it drops, then ${b.status}`];
  } },
  // oil never runs dry, but a tired seep gives less: 10 crude a second fresh, 2 at the floor
  { name: 'oil-well-rate', run() {
    const rate = amt => { ST.fresh(); ST.yard(); G.tech.done['oil-wells'] = true; const P = ST.P; P.ore[P.idx(ST.X0 + 5, ST.Y0 + 5)] = OIL; P.amt[P.idx(ST.X0 + 5, ST.Y0 + 5)] = amt; const w = ST.put('oil-well', 4, 4), t = ST.put('storage-tank', 7, 4); ST.power(w); ST.run(1); const a = t.fnet.amt; ST.run(20); return { r: (t.fnet.amt - a) / 20, st: w.status, fl: t.fnet.fluid, left: P.amt[P.idx(ST.X0 + 5, ST.Y0 + 5)] }; };
    const fresh = rate(12000), tired = rate(300), off = (() => { ST.fresh(); ST.yard(); return ST.P.canPlace('oil-well', ST.X0 + 4, ST.Y0 + 4, 0); })();
    return [ST.close(fresh.r, 10, 0.02) && fresh.fl === 'crude' && ST.close(tired.r, 2 + 8 * 0.03, 0.03) && tired.left === 300 && !off, `fresh seep ${fresh.r.toFixed(2)} crude a second (10), tired seep ${tired.r.toFixed(2)} (2.24) and never below 300; fits off a seep: ${off}`];
  } },
  // a machine with a full output stops and starts again when it is emptied; nothing is lost meanwhile
  { name: 'assembler-backs-up', run() {
    ST.yard(); const m = ST.put('assembler', 4, 4, 0, { recipe: 'copper-cable' }); m.inv['copper-plate'] = 300; ST.power(m);
    ST.run(260); const st = m.status, out = m.out.n, left = m.inv['copper-plate'] || 0; m.out = null; ST.run(5);
    return [st === 'blocked' && out === 200 && left === 200 && m.status === 'working', `after 260 s: ${st} with ${out} cable (a stack is 200) and ${left} plates untouched; emptied: ${m.status}`];
  } },
  // changing a recipe hands back what the machine held, a batch under way included
  { name: 'recipe-change-refund', run() {
    ST.yard(); const m = ST.put('assembler', 4, 4, 0, { recipe: 'circuit' }); m.inv['iron-plate'] = 10; m.inv['copper-cable'] = 30; ST.power(m); ST.run(1.5);
    const made = m.out ? m.out.n : 0, inv0 = { ...G.inv }; setMachineRecipe(m, 'iron-gear');
    const plates = (G.inv['iron-plate'] || 0) - (inv0['iron-plate'] || 0), cable = G.inv['copper-cable'] || 0, circ = G.inv.circuit || 0;
    return [plates === 10 - made && cable === 30 - 3 * made && circ === made && !Object.keys(m.inv).length && !m.out && m.prog === 0, `${made} circuit made before the switch; back in pockets: ${plates} plates, ${cable} cable, ${circ} circuit (10 and 30 went in)`];
  } },
  // a machine without power keeps the batch it started, and picking it up gives every ingredient back
  { name: 'unpowered-keeps-batch', run() {
    ST.yard({ power: false }); const m = ST.put('assembler', 4, 4, 0, { recipe: 'iron-gear' }); m.inv['iron-plate'] = 6; ST.run(10);
    const st = m.status, held = m.inv['iron-plate'] || 0; pickUp(m);
    return [st === 'nopower' && G.inv['iron-plate'] === 8 + 6 && !G.inv['iron-gear'], `status ${st}, ${held} plates still in the hopper (2 in the works); picked up: ${G.inv['iron-plate'] - 8} of 6 plates back`];
  } },
  // research done mid-game opens a recipe at once; a machine set to a recipe of unknown research does not run it
  { name: 'recipe-needs-research', run() {
    ST.yard(); const m = ST.put('assembler', 4, 4); ST.power(m);
    const r = window.KARDASHEV.api.setRecipe(m.x, m.y, 'engine-unit'); const refused = r && r.ok === false;
    techDone('engines'); const r2 = window.KARDASHEV.api.setRecipe(m.x, m.y, 'engine-unit');
    return [refused && r2.ok !== false && m.recipe === 'engine-unit', `before Engines: ${refused ? 'refused (' + r.error + ')' : 'allowed'}; after: ${m.recipe}`];
  } },
];
