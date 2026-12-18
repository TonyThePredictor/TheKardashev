/* global G, ST, BUILD, ITEMS, RECIPE, GOALS, N, E, S, W, craft, maxCraftable, pickUp, insert, handInsert, keys, useStairs, checkGoals, PLAYER_SLOTS, stacks, roomFor, REACH, ORE_ID, walkable, STARTING_KIT, invAdd, T_ROCK */
// The engineer's own hands: mining, crafting, pockets, walking, picking things up, and the milestones.
export const HAND = [
  // ore by hand: one every 0.75 s; a tree gives 4 wood, a boulder 20 stone and 4 coal
  { name: 'hand-mining', run() {
    ST.yard({ power: false }); const P = ST.P, px = Math.floor(G.player.x), py = Math.floor(G.player.y);
    const k = P.idx(px + 2, py); P.ore[k] = ORE_ID['iron-ore']; P.amt[k] = 3; P.feat[P.idx(px + 3, py)] = 1; P.feat[P.idx(px + 4, py)] = 2;
    G.player.mining = { x: px + 2, y: py, p: 0 }; ST.run(0.76 * 3 + 0.1); const ore = G.inv['iron-ore'] || 0, gone = P.ore[k] === 0, stopped = !G.player.mining;
    G.player.mining = { x: px + 3, y: py, p: 0 }; ST.run(1); const wood = G.inv.wood - 4;
    G.player.mining = { x: px + 4, y: py, p: 0 }; ST.run(1.7);
    return [ore === 3 && gone && wood === 4 && G.inv.stone === 20 && G.inv.coal - (STARTING_KIT.coal || 0) === 4 && G.stats.hand['iron-ore'] === 3 && !P.feat[P.idx(px + 3, py)], `3 ore in 2.4 s: ${ore}, the tile is spent: ${gone}; tree: ${wood} wood; boulder: ${G.inv.stone} stone, ${G.inv.coal - (STARTING_KIT.coal || 0)} coal`];
  } },
  // nothing is mined from further than the engineer reaches
  { name: 'hand-reach', run() {
    ST.yard({ power: false }); const P = ST.P, px = Math.floor(G.player.x), py = Math.floor(G.player.y); delete G.inv.coal;
    for (const d of [REACH - 1, REACH + 1]) { const k = P.idx(px + d, py); P.ore[k] = ORE_ID.coal; P.amt[k] = 5; P.feat[k] = 0; P.tile[k] = 0; }
    G.player.mining = { x: px + REACH - 1, y: py, p: 0 }; ST.run(1); const near = G.inv.coal || 0;
    G.player.mining = { x: px + REACH + 1, y: py, p: 0 }; ST.run(2); const far = (G.inv.coal || 0) - near;
    return [near === 1 && far === 0 && !G.player.mining, `${REACH - 1} tiles off: mined ${near}; ${REACH + 1} tiles off: mined ${far}`];
  } },
  // pockets hold 60 stacks: mining stops when the next find would not fit, and nothing is destroyed
  { name: 'pockets-full', run() {
    ST.yard({ power: false }); const P = ST.P, px = Math.floor(G.player.x), py = Math.floor(G.player.y);
    G.inv = {}; const names = Object.keys(ITEMS).filter(k => ITEMS[k].stack > 1 && k !== 'coal').slice(0, PLAYER_SLOTS); for (const k of names) G.inv[k] = ITEMS[k].stack;
    const k = P.idx(px + 2, py); P.ore[k] = ORE_ID.coal; P.amt[k] = 5;
    const full = stacks(G.inv), fits = roomFor({ coal: 1 }); G.player.mining = { x: px + 2, y: py, p: 0 }; ST.run(2);
    const ev = ST.events('full').length; delete G.inv[names[0]]; G.player.mining = { x: px + 2, y: py, p: 0 }; ST.run(0.8);
    return [full === PLAYER_SLOTS && !fits && ev >= 1 && P.amt[k] === 4 && G.inv.coal === 1, `${full} stacks held: room for coal ${fits}, "full" told ${ev} time(s), ore left in the ground until a stack was freed: ${P.amt[k] + (G.inv.coal || 0)} of 5 accounted`];
  } },
  // crafting makes the parts in between by itself and takes exactly what the recipes say
  { name: 'craft-intermediates', run() {
    G.inv = { 'iron-plate': 10, 'copper-plate': 10 }; const r = RECIPE.circuit; // 1 plate + 3 cable; cable is 2 from 1 copper
    const can = maxCraftable('circuit'), ok = craft('circuit', 2), q = G.queue.map(s => `${s.n} ${s.id}`).join(', ');
    ST.until(() => !G.queue.length, 30);
    return [ok && G.inv.circuit === 2 && G.inv['iron-plate'] === 8 && G.inv['copper-plate'] === 7 && (G.inv['copper-cable'] || 0) === 0 && G.stats.crafted.circuit === 2 && !G.stats.crafted['copper-cable'] && can >= 5 && r.out.circuit === 1, `queue: ${q}; ended with ${G.inv.circuit} circuits, ${G.inv['iron-plate']} iron (8), ${G.inv['copper-plate']} copper (7), ${G.inv['copper-cable'] || 0} spare cable (0)`];
  } },
  // a craft that cannot be paid for is refused whole; pockets are untouched
  { name: 'craft-refused', run() {
    G.inv = { 'iron-plate': 1 }; const ok = craft('iron-gear', 1), locked = craft('engine-unit', 1), furn = craft('iron-plate', 1);
    return [!ok && !locked && !furn && G.inv['iron-plate'] === 1 && !G.queue.length && maxCraftable('iron-gear') === 0, `one plate: gear ${ok}, unresearched engine ${locked}, furnace recipe by hand ${furn}; pockets ${JSON.stringify(G.inv)}`];
  } },
  // crafts wait in line and take 0.75 of the recipe time each
  { name: 'craft-queue-time', run() {
    G.inv = { 'iron-plate': 100 }; craft('iron-gear', 4); craft('iron-gear', 2); const t = ST.until(() => !G.queue.length, 30);
    // gear: 0.5 s recipe > 0.375 s by hand
    return [G.inv['iron-gear'] === 6 && G.inv['iron-plate'] === 88 && ST.close(t, 6 * 0.375, 0.05), `6 gears in ${t.toFixed(2)} s (2.25), plates left ${G.inv['iron-plate']} (88)`];
  } },
  // picking a building up returns it and all it holds: every kind of building, stuffed with whatever it takes
  { name: 'pickup-returns-everything', run() {
    const bad = [], stuff = ['coal', 'wood', 'iron-ore', 'iron-plate', 'copper-plate', 'red-science', 'processor', 'drone', 'speed-chip', 'rounds', 'bread', 'grain', 'uranium-fuel', 'fusion-cell', 'low-density-structure', 'rocket-fuel', 'rocket-control-unit', 'survey-satellite', 'rifle', 'steel-plate'].filter(k => ITEMS[k]); let n = 0;
    for (const type in BUILD) {
      const b = BUILD[type]; if (b.kind === 'rival' || b.kind === 'wagon' || b.kind === 'trainitem' || ST.NOT_HELD.has(type)) continue;
      ST.fresh(); ST.yard({ w: 20, h: 12, power: false }); ST.allTechs(); G.inv = {};
      const e = ST.put(type, 6, 4); if (e.k === 'assembler' || e.k === 'chem') e.recipe = e.k === 'chem' ? null : 'iron-gear';
      const put = {}; for (const it of stuff) { let c = 0; while (c < 3 && insert(e, it)) c++; if (c) put[it] = c; }
      const before = {}; for (const it of [...stuff, type]) before[it] = ST.total(it);
      try { pickUp(e); } catch (err) { bad.push(`${type}: pickUp throws ${err.message}`); continue; }
      n++;
      for (const it of stuff) if (ST.total(it) !== before[it]) bad.push(`${type}: held ${put[it] || 0} ${it}, ${before[it] - ST.total(it)} lost`);
      if ((G.inv[type] || 0) !== (b.link ? 1 : 1)) bad.push(`${type}: ${G.inv[type] || 0} came back`);
      if ([...G.layers].some(L => [...L.ents.values()].some(x => x.type === type))) bad.push(`${type}: still standing`);
    }
    return [!bad.length, bad.length ? bad.join('; ') : `${n} kinds of building picked up with their contents`];
  } },
  // walking: 8.9 tiles a second, half as fast again on a road, stopped by water and buildings, not by belts
  { name: 'walking', run() {
    ST.yard({ power: false }); const P = ST.P, p = G.player; p.x = ST.X0 + 0.5; p.y = ST.Y0 + 5.5; const walk = (s) => { keys.d = true; ST.run(s); keys.d = false; return p.x; };
    const x0 = p.x; const open = walk(1) - x0;
    p.x = ST.X0 + 0.5; p.y = ST.Y0 + 7.5; for (let i = 0; i < 30; i++) ST.put('road', i, 7); const road = walk(1) - (ST.X0 + 0.5);
    p.x = ST.X0 + 0.5; p.y = ST.Y0 + 9.5; ST.put('belt', 3, 9, N); ST.put('chest', 6, 9); const stop = walk(2);
    p.x = ST.X0 + 0.5; p.y = ST.Y0 + 11.5; P.tile[P.idx(ST.X0 + 5, ST.Y0 + 11)] = 3; const wet = walk(2);
    return [ST.close(open, 8.9, 0.02) && ST.close(road, 8.9 * 1.5, 0.02) && stop > ST.X0 + 4 && stop < ST.X0 + 6 && wet < ST.X0 + 5 && walkable(P, ST.X0 + 3.5, ST.Y0 + 9.5), `open ground ${open.toFixed(2)} tiles/s (8.9), road ${road.toFixed(2)} (13.35); crossed the belt and stopped at the chest: x ${(stop - ST.X0).toFixed(2)} (chest at 6); stopped at the water: x ${(wet - ST.X0).toFixed(2)} (water at 5)`];
  } },
  // the first milestones pay their rewards in order, each exactly once
  { name: 'milestones-pay-in-order', run() {
    G.stats.hand.stone = 5; G.stats.hand.coal = 5; G.stats.mined['iron-ore'] = 10; G.stats.deepest = 1; // 1st (drill), 2nd (hand) and 6th met; 3rd is not
    ST.run(1); const g1 = G.goal, plates = G.inv['iron-plate'], drills = G.inv['burner-drill'];
    G.stats.smelted['iron-plate'] = 30; G.stats.smelted['copper-plate'] = 20; G.stats.shop = 20; ST.run(1);
    const ev = ST.events('goal').map(e => e.goal.id).join(' '); ST.run(5); const again = ST.events('goal').length;
    return [g1 === 2 && plates === 18 && drills === 2 && G.goal === 6 && ev === 'drill hand smelt copper shop deep' && again === 6 && G.inv['stone-furnace'] === 3 && G.inv['copper-cable'] === 20, `after two met: milestone ${g1}, plates ${plates}, drills ${drills}; then four more at once: ${ev}; paid again later: ${again - 6}`];
  } },
  // every milestone, when its count is reached, pays and passes on: all 50 in a row
  { name: 'milestones-all-reachable', run() {
    const bad = []; G.inv = {};
    // drive each check to its target through the state it reads, then let the game notice
    const meet = {
      hand: () => { G.stats.hand.stone = 5; G.stats.hand.coal = 5; }, drill: () => { G.stats.mined['iron-ore'] = 10; }, smelt: () => { G.stats.smelted['iron-plate'] = 30; }, copper: () => { G.stats.smelted['copper-plate'] = 20; },
      shop: () => { G.stats.shop = 20; }, deep: () => { G.stats.deepest = 1; }, belts: () => { G.stats.built.belt = 20; }, steam: () => { G.power.peak = 1; }, lab: () => { G.tech.done.automation = true; },
      autosci: () => { G.stats.assembled['red-science'] = 50; }, handsoff: () => { G.stats.auto = { 'iron-gear': 100 }; }, haul: () => { G.stats.lifted = 100; }, split: () => { G.stats.built.splitter = 1; G.stats.built['belt-tunnel'] = 1; },
      green: () => { G.stats.assembled['green-science'] = 30; }, mw: () => { G.power.peak = 1e6; }, steelmade: () => { G.stats.smelted['steel-plate'] = 50; },
      labhall: () => { ST.yard(); for (let i = 0; i < 6; i++) { const l = ST.put('lab', i * 4, 4); l.inv['red-science'] = 20; l.inv['green-science'] = 20; ST.power(l); } G.tech.cur = 'automation-2'; G.tech.done['logistic-science'] = true; G.tech.done.steel = true; },
      loop: () => { G.stats.closedLoop = 600; }, indus: () => { G.tech.done['industrial-revolution'] = true; }, pistons: () => { G.stats.assembled['engine-unit'] = 10; }, strike: () => { G.stats.fluids = { crude: 500 }; }, oil: () => { G.stats.fluids.naphtha = 1000; },
      plastic: () => { G.stats.assembled.plastic = 100; }, rails: () => { G.stats.built.rail = 40; }, train: () => { G.stats.built['freight-train'] = 1; }, sulfur: () => { G.stats.assembled.sulfur = 50; },
      relays: () => { G.stats.assembled['relay-board'] = 30; G.stats.assembled['engine-unit'] = 20; }, blue: () => { G.stats.assembled['blue-science'] = 50; }, loopchem: () => { G.stats.loopPacks = { 'blue-science': 600 }; }, computer: () => { G.tech.done.computing = true; },
      quartz: () => { G.stats.mined.quartz = 50; }, chips: () => { G.stats.assembled.processor = 30; }, looplogic: () => { G.stats.loopPacks['purple-science'] = 600; }, space: () => { G.tech.done.rocketry = true; }, rocket: () => { G.stats.rocketParts = 100; }, survey: () => { G.sats = 1; },
      colony: () => { G.stats.colonies = 1; }, l16: () => { G.stats.launches = 16; }, trade: () => { G.stats.deliveries = 1; }, swarm: () => { G.dyson.swarm = 100; },
      sphere: () => { G.dyson.swarm = 5000; G.dyson.asteroids = 5e6; G.dyson.planets = ['ashen', 'velm', 'gorr', 'nix']; }, seed: () => { G.stats.seeded = 1; }, spread: () => { G.stats.seeded = 5; }, starsphere: () => { G.galaxy.done = ['x']; },
    };
    let walked = 0;
    for (let i = 0; i < GOALS.length; i++) {
      const g = GOALS[i]; if (G.goal !== i) { bad.push(`${g.id}: the game is at milestone ${G.goal} (${GOALS[G.goal] ? GOALS[G.goal].id : 'end'}), not ${i}`); break; }
      if (!meet[g.id]) break; // the megaproject milestones have their own cases
      const have = { ...G.inv }; meet[g.id](); ST.run(g.id === 'labhall' ? 5 : 1);
      if (G.goal < i + 1) { bad.push(`${g.id}: met, but not passed (${g.check(G)})`); break; }
      for (const k in g.reward) if ((G.inv[k] || 0) - (have[k] || 0) < g.reward[k]) bad.push(`${g.id}: reward ${g.reward[k]} ${k} not paid`);
      walked++;
    }
    return [!bad.length && walked >= 41, bad.length ? bad.join('; ') : `${walked} milestones met and paid one after another, up to ${GOALS[walked - 1].id}`];
  } },
];
