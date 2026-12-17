/* global G, ST, BUILD, ITEMS, N, E, S, W, HOST, TRAIT, TRAIT_KIT, curWorld, worldOf, erupt, traitState, pickStorm, tileItemCheck, tileItemApply, magmaOut, setShortcut, T_WATER, T_DEEP, T_DRY, T_FLOOR, T_SAND, isRivalEnt, breakIce, onSheet, traitSummary */
// The three strange worlds: Ashen (lava), Nix (ice) and Moru (a gas giant), each with rules of its own.
export const PLANETS = [
  // Ashen has no water: no pumps, no water wheels. A magma tap against lava gives 2 MW for nothing, 4 MW with Deep taps
  { name: 'ashen-magma-power', run() {
    const w = ST.colonize('ashen'), P = G.planet, L = w.land; ST.techs('magma-taps', 'deep-taps'); setShortcut('deep-taps', false);
    let spot = null; for (let d = 0; d < 4 && !spot; d++) { const at = ST.find(L.x, L.y, 70, (x, y) => P.canPlace('magma-tap', x, y, d)); if (at) spot = [at, d]; }
    const pumps = ST.find(L.x, L.y, 70, (x, y) => [0, 1, 2, 3].some(d => P.canPlace('offshore-pump', x, y, d) || P.canPlace('water-wheel', x, y, d))), inland = P.canPlace('magma-tap', L.x + 4, L.y + 4, 0);
    const [[x, y], d] = spot, tap = P.place('magma-tap', x, y, d), pole = ST.find(x, y, 3, (a, b) => P.canPlace('pole', a, b, 0)); P.place('pole', pole[0], pole[1], 0); ST.run(2);
    const cap = w.nets.get(tap.net).cap, st = tap.status, kit = [...P.ents.values()].find(e => e.k === 'hub').inv['magma-tap']; setShortcut('deep-taps', true); ST.run(2); const deep = w.nets.get(tap.net).cap, e0 = w.emit || 0; ST.run(60);
    return [!pumps && !inland && ST.close(cap, 2e6, 0.001) && st === 'working' && kit === 2 && ST.close(deep, 4e6, 0.001) && (w.emit || 0) === e0 && TRAIT.ashen.kind === 'lava', `no spot within 70 tiles takes a pump or a water wheel; a magma tap away from lava: refused; against lava: ${cap / 1e6} MW, no fuel, no smoke; with Deep taps ${deep / 1e6} MW; the colony kit brings ${kit} taps`];
  } },
  // eruptions: a warning 45 s ahead, the flow buries what stands in it (nothing is left standing in lava), a force field keeps it out,
  // and 80 s later it crusts over into basalt, a third of it ore
  { name: 'ashen-eruptions', run() {
    const w = ST.colonize('ashen'), P = G.planet, st = traitState(); const t = ST.until(() => ST.events('eruptwarn').length > 0, 400), t2 = ST.until(() => ST.events('erupt').length > 0, 100);
    const [vx, vy] = P.vents[0]; const land = (x, y) => P.inb(x, y) && P.tile[P.idx(x, y)] !== T_WATER && P.tile[P.idx(x, y)] !== T_DEEP && !P.grid[P.idx(x, y)]; let n = 0;
    for (let j = -8; j <= 8; j += 2) for (let i = 2; i <= 12; i += 2) if (land(vx + i, vy + j) && P.canPlace('chest', vx + i, vy + j, 0)) { P.place('chest', vx + i, vy + j, 0); n++; }
    const r = erupt(w, P, 0, false, { angle: 0, r: 5 }); const inLava = [...P.ents.values()].filter(e => !isRivalEnt(e) && P.tile[P.idx(e.x, e.y)] === T_WATER).length, left = [...P.ents.values()].filter(e => e.type === 'chest').length;
    const flow = st.flows[st.flows.length - 1], k0 = flow.tiles[0], lava = flow.tiles.every(k => P.tile[k] === T_WATER); ST.run(HOST.cool + 1); const cooled = flow.tiles.filter(k => P.tile[k] === T_DRY).length, ore = flow.tiles.filter(k => P.amt[k] > 0).length;
    const ff = P.canPlace('force-field', vx + 5, vy - 1, 0);
    return [ST.close(t, HOST.eruptFirst - HOST.eruptWarn, 0.03) && ST.close(t2, HOST.eruptWarn, 0.03) && n > 5 && r.lost > 0 && r.lost === n - left && inLava === 0 && lava && cooled === flow.tiles.length && ore > flow.tiles.length * 0.15 && ore < flow.tiles.length * 0.55 && ST.events('cooled').length >= 1,
      `first warning ${t.toFixed(0)} s after landing, the eruption ${t2.toFixed(0)} s later; a flow of ${r.tiles} tiles buried ${r.lost} of ${n} chests, none left standing in lava; ${HOST.cool} s on, all ${cooled} tiles are basalt and ${ore} hold ore`];
  } },
  // a force field with power keeps the lava off what it covers; Deep taps brings eruptions twice as often
  { name: 'ashen-field-and-deep-taps', run() {
    const w = ST.colonize('ashen'), P = G.planet; const [vx, vy] = P.vents[0]; ST.techs('magma-taps', 'deep-taps', 'force-fields'); setShortcut('deep-taps', false);
    const at = ST.find(vx + 6, vy, 6, (x, y) => P.canPlace('force-field', x, y, 0) && P.canPlace('fusion-reactor', x, y + 4, 0) && P.canPlace('pole', x + 3, y + 3, 0)); const f = P.place('force-field', at[0], at[1], 0), rc = P.place('fusion-reactor', at[0], at[1] + 4, 0); rc.fuel = { item: 'fusion-cell', n: 100 }; P.place('pole', at[0] + 3, at[1] + 3, 0);
    ST.run(3); const n0 = P.ents.size; const r = erupt(w, P, 0, false, { angle: 0, r: 6 }), kept = P.ents.size; P.remove(f); const r2 = erupt(w, P, 0, false, { angle: 0, r: 6 }); for (const e of [...P.ents.values()]) if (!isRivalEnt(e) && e.k !== 'hub') P.remove(e);
    const st = traitState().erupt.ashen; const gaps = deep => { setShortcut('deep-taps', deep); let s = 0; for (let i = 0; i < 200; i++) { w.climate = 0; st.next = G.time; st.warned = true; ST.tick(); s += st.next - G.time; } return s / 200; };
    const calm = gaps(false), wild = gaps(true);
    return [r.lost === 0 && kept === n0 && r2.tiles > r.tiles + 10 && calm > 350 && calm < 410 && ST.close(wild / calm, 0.5, 0.1), `under a powered field the flow covers ${r.tiles} tiles and takes ${r.lost} buildings; the same flow with the field gone: ${r2.tiles} tiles, ${r2.lost} buildings; eruptions every ${calm.toFixed(0)} s on average, every ${wild.toFixed(0)} s with Deep taps`];
  } },
  // Nix: machines in the cold run at a quarter speed; the hub warms 10 tiles, a powered heat coil 7; furnaces keep themselves warm
  { name: 'nix-cold-and-heat', run() {
    const w = ST.colonize('nix'), P = G.planet, L = w.land; ST.techs('heat-coils', 'automation'); ST.ground(L.x + 16, L.y - 6, 30, 16, P); ST.X0 = L.x + 16; ST.Y0 = L.y - 6; ST.ground(L.x + 4, L.y - 2, 6, 6, P);
    const rc = ST.put('fusion-reactor', 0, 0, 0, { fuel: { item: 'fusion-cell', n: 100 } }); ST.put('pole', 5, 2); for (let x = 11; x < 30; x += 6) ST.put('pole', x, 2);
    const mk = (x, y) => ST.put('assembler', x, y, 0, { recipe: 'iron-gear', inv: { 'iron-plate': 400 } }); const cold = mk(18, 4), warm = mk(26, 4), coil = ST.put('heat-coil', 29, 4), f = ST.put('stone-furnace', 18, 8, 0, { fuel: { item: 'coal', n: 20 }, inp: { item: 'iron-ore', n: 50 } });
    const byHub = P.place('assembler', L.x + 5, L.y, 0); byHub.recipe = 'iron-gear'; byHub.inv = { 'iron-plate': 400 }; ST.put('pole', 17, 3); ST.put('pole', 25, 3); P.place('pole', L.x + 8, L.y + 1, 0); for (let x = L.x + 12; x < L.x + 18; x += 4) P.place('pole', x, L.y - 2, 0);
    ST.run(4); let c = 0, wm = 0, h = 0; const drain = () => { for (const [a, k] of [[cold, 'c'], [warm, 'w'], [byHub, 'h']]) if (a.out) { if (k === 'c') c += a.out.n; else if (k === 'w') wm += a.out.n; else h += a.out.n; a.out = null; } return false; }; drain(); c = wm = h = 0; ST.until(drain, 120);
    const draw = BUILD['heat-coil'].power, plates = ST.count(f, 'iron-plate'), flag = [cold.cold, warm.cold, byHub.cold].join();
    return [flag === 'true,false,false' && ST.close(c / wm, HOST.coldSpeed, 0.05) && h >= wm && ST.close(h / wm, 1, 0.06) && coil.status === 'working' && plates >= 36 && draw === 200e3, `two minutes: an assembler in the cold made ${c} gears, one by a heat coil ${wm}, one by the hub ${h} (its colonists help); a stone furnace in the cold smelted ${plates} plates as usual; cold flags: ${flag}`];
  } },
  // Nix: over 40% climate damage the ice thins and what stands on the frozen sea breaks through; below that, never
  { name: 'nix-thin-ice', run() {
    const w = ST.colonize('nix'), P = G.planet, L = w.land; const ice = (x, y) => P.inb(x, y) && P.sheet && P.sheet[P.idx(x, y)] && P.tile[P.idx(x, y)] === T_SAND && !P.grid[P.idx(x, y)];
    const at = ST.find(L.x, L.y, 90, (x, y) => ice(x, y) && ice(x + 1, y) && ice(x + 2, y) && ice(x, y + 1)); if (!at) return [false, 'no frozen sea within 90 tiles of the landing'];
    const walk = P.canPlace('chest', at[0], at[1], 0); const cs = [0, 1, 2].map(i => P.place('chest', at[0] + i, at[1], 0)); const land = P.place('chest', L.x + 5, L.y + 5, 0); w.climate = 39; ST.until(() => { w.climate = 39; return false; }, 120); const calm = ST.events('thinice').length;
    const t = ST.until(() => { w.climate = 60; if (w.wx) w.wx.cur = null; return ST.events('thinice').length >= 3; }, 200); const sea = cs.filter(c => P.tile[P.idx(c.x, c.y)] === T_DEEP).length, gone = cs.filter(c => !P.ents.has(c.id)).length;
    return [walk && calm === 0 && t > 0 && t < 80 && gone === 3 && sea === 3 && P.ents.has(land.id), `you can build on the frozen sea; at 39% damage: ${calm} breaks in two minutes; at 60%: three chests on the ice gone within ${t.toFixed(0)} s, open water where they stood; a chest on land is safe`];
  } },
  // Moru: no ground. Decks join existing decks on open cloud; nothing goes below; landfill falls through
  { name: 'moru-decks', run() {
    const w = ST.colonize('moru'), P = G.planet, L = w.land; ST.techs('sky-decks'); const edge = ST.find(L.x, L.y, 40, (x, y) => P.inb(x, y) && P.tile[P.idx(x, y)] === T_DEEP && P.inb(x - 1, y) && P.tile[P.idx(x - 1, y)] === T_FLOOR);
    const ok = tileItemCheck(P, 'sky-deck', edge[0], edge[1]), apart = tileItemCheck(P, 'sky-deck', edge[0] + 3, edge[1]), onDeck = tileItemCheck(P, 'sky-deck', edge[0] - 1, edge[1]), fill = tileItemCheck(P, 'landfill', edge[0], edge[1]);
    tileItemApply(P, 'sky-deck', edge[0], edge[1]); const laid = P.tile[P.idx(edge[0], edge[1])] === T_FLOOR, chest = P.canPlace('chest', edge[0], edge[1], 0), cloud = P.canPlace('chest', edge[0] + 1, edge[1], 0), stairs = P.canPlace('mine-stairs', L.x + 4, L.y + 1, 0), kit = [...P.ents.values()].find(e => e.k === 'hub').inv;
    const home = worldOf('home'), hp = home.layers[0], hw = tileItemCheck(hp, 'sky-deck', 5, 5);
    return [ok === '' && !!apart && !!onDeck && !!fill && laid && chest && !cloud && !stairs && kit['sky-deck'] === 120 && kit['lift-cell'] === 2 && !!hw, `beside a deck: allowed; three tiles out: "${apart}"; on a deck: "${onDeck}"; landfill: "${fill}"; on Ember: "${hw}"; a chest goes on the new deck, not on cloud, and mine stairs go nowhere; the kit brings ${kit['sky-deck']} decks`];
  } },
  // Moru: decks stay up within 14 tiles of the hub or 10 of a powered lift cell; anywhere else they sag and fall after 45 s with what stands on them
  { name: 'moru-lift-and-fall', run() {
    const w = ST.colonize('moru'), P = G.planet, L = w.land; ST.techs('sky-decks'); const y = L.y + 1; let x = L.x; while (P.tile[P.idx(x + 1, y)] === T_FLOOR) x++; const x0 = x;
    for (let i = 1; i <= 34; i++) for (let j = -1; j <= 2; j++) { P.tile[P.idx(x0 + i, y + j)] = T_FLOOR; } P.dirty = true;
    const hubX = L.x + 1.5, near = P.place('chest', Math.floor(hubX + 12), y, 0), lone = P.place('chest', Math.floor(hubX + 15), y, 0), cell = P.place('lift-cell', Math.floor(hubX + 26), y, 0), held = P.place('chest', Math.floor(hubX + 31), y, 0), sol = P.place('fusion-reactor', Math.floor(hubX + 20), y - 1, 0);
    sol.fuel = { item: 'fusion-cell', n: 10 }; P.place('pole', Math.floor(hubX + 24), y, 0); ST.run(40); const warn = ST.events('sagwarn').length, sag = P.sagging; ST.run(8); const fall = ST.events('deckfall')[0] || {};
    const a = P.ents.has(near.id), b = P.ents.has(lone.id), c = P.ents.has(held.id), st = cell.status, open = P.tile[P.idx(lone.x, lone.y)] === T_DEEP; sol.fuel = null; sol.energy = 0; P.remove(sol); ST.run(50);
    return [warn >= 1 && sag > 0 && fall.lost === 1 && a && !b && c && st === 'working' && open && !P.ents.has(held.id) && !P.ents.has(cell.id) && P.ents.has(near.id), `decks out to 34 tiles: ${sag} sagging and a warning; at 45 s ${fall.n} tiles fall with ${fall.lost} building (the chest 15 tiles out); the chest 12 tiles out and the one by a powered lift cell stay; lift cell loses power: 50 s later it and its chest are gone too`];
  } },
  // Moru: a skimmer on the deck edge facing cloud pulls a helium-3 every 4 s at 500 kW, holds 50, and inserters take it out; lightning comes at any climate
  { name: 'moru-skimmer-and-lightning', run() {
    const w = ST.colonize('moru'), P = G.planet, L = w.land; ST.techs('sky-decks'); let spot = null; for (let d = 0; d < 4 && !spot; d++) { const at = ST.find(L.x, L.y, 14, (x, y) => P.canPlace('gas-skimmer', x, y, d) && Math.hypot(x - L.x, y - L.y) < 11); if (at) spot = [at, d]; }
    const inner = P.canPlace('gas-skimmer', L.x + 4, L.y + 1, 0) || P.canPlace('gas-skimmer', L.x + 4, L.y + 1, 2); const [[x, y], d] = spot, sk = P.place('gas-skimmer', x, y, d); const pole = ST.find(x, y, 3, (a, b) => P.canPlace('pole', a, b, 0)); P.place('pole', pole[0], pole[1], 0);
    const hub = [...P.ents.values()].find(e => e.k === 'hub'); let px = pole[0], py = pole[1]; for (let i = 0; i < 6 && Math.hypot(px - hub.x - 1, py - hub.y - 1) > 4; i++) { const nx = ST.find(Math.round(px + (hub.x + 1 - px) * 0.5), Math.round(py + (hub.y + 1 - py) * 0.5), 2, (a, b) => P.canPlace('pole', a, b, 0)); if (!nx) break; P.place('pole', nx[0], nx[1], 0); px = nx[0]; py = nx[1]; }
    ST.run(40.2); const got = sk.inv['helium-3'], st = sk.status, draw = BUILD['gas-skimmer'].power; sk.inv['helium-3'] = 50; ST.run(1); const full = sk.status; const kinds = new Set(); for (let i = 0; i < 300; i++) kinds.add(pickStorm(0, w));
    return [!inner && st === 'working' && got === 6 && full === 'skimfull' && draw === 500e3 && [...kinds].sort().join() === 'dust,lightning', `a skimmer needs the deck edge (refused mid-deck); on the edge, on the hub's 300 kW (60% of what it wants): ${got} helium-3 in 40 s (${st}; 10 at full power), then at 50 it stops (${full}); storms at 0% climate damage: ${[...kinds].sort().join(' and ')}`];
  } },
  // each strange world explains itself, and the colony kit brings what it needs
  { name: 'worlds-explain-themselves', run() {
    const a = traitSummary('ashen'), n = traitSummary('nix'), m = traitSummary('moru'), v = traitSummary('velm');
    return [a.kind === 'lava' && n.kind === 'ice' && m.kind === 'gas' && v === null && a.rules.length >= 4 && TRAIT_KIT.nix['heat-coil'] === 8 && TRAIT_KIT.ashen['magma-tap'] === 2 && TRAIT_KIT.moru['lift-cell'] === 2, `Ashen: ${a.name}, Nix: ${n.name}, Moru: ${m.name} (${a.rules.length + n.rules.length + m.rules.length} rules told); Velm: ordinary`];
  } },
];
