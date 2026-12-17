/* global G, ST, BUILD, ITEMS, N, E, S, W, FLIGHT, SLEEP, saveData, loadGame, saveGame, insert, curWorld, worldOf, rivalOf, rivalHall, rivalAlive, launchOrbit, launchRocket, seedTargets, settle, materialize, raid, handInsert, pickUp, placeTrain, DRONE */
// Saving and loading: every building, every system in mid-motion, and a loaded game that runs on exactly as the saved one would have.
export const SAVE = [
  // one of every building with things in it: saved and loaded, each is back where it stood holding what it held, and the game runs on
  { name: 'every-building-round-trips', run() {
    ST.yard({ w: 96, h: 80, power: false }); ST.allTechs(); const stuff = ['coal', 'iron-ore', 'iron-plate', 'red-science', 'processor', 'drone', 'speed-chip', 'rounds', 'bread', 'uranium-fuel', 'fusion-cell', 'low-density-structure', 'survey-satellite'].filter(k => ITEMS[k]);
    let n = 0, i = 0; const skipped = [];
    for (const type in BUILD) { const b = BUILD[type]; if (b.kind === 'rival' || b.kind === 'wagon' || b.kind === 'trainitem' || ST.NOT_HELD.has(type)) continue; const x = 2 + (i % 11) * 8, y = 2 + Math.floor(i / 11) * 8; i++;
      if (!ST.P.canPlace(type, ST.X0 + x, ST.Y0 + y, 0)) { skipped.push(type); continue; } const e = ST.put(type, x, y); if (e.k === 'assembler') e.recipe = 'iron-gear'; for (const it of stuff) { let c = 0; while (c < 3 && insert(e, it)) c++; } n++; }
    ST.tick(3); const key = e => `${e.w}/${e.z || 0}/${e.type}@${e.x},${e.y}`, strip = d => Object.fromEntries(d.ents.map(e => { const { oid, ...rest } = e; return [key(e), rest]; }));
    const a = ST.snap(), ok = ST.reload(), b = ST.snap(), diff = ST.diff(strip(a), strip(b)), same = a.ents.length === b.ents.length; ST.run(20); const bad = ST.badNumbers();
    return [ok && n >= 80 && same && !diff.length && !bad.length && skipped.length < 12, `${n} kinds of building saved and loaded (${skipped.length} need special ground: ${skipped.join(', ')}): ${b.ents.length} of ${a.ents.length} back${diff.length ? '; differences: ' + diff.join('; ') : ', every saved field the same'}; 20 s on, no bad numbers`];
  } },
  // the same seed and the same base give the same game, tick for tick (the yardstick for the next case)
  { name: 'same-seed-same-game', run() {
    const go = () => { ST.fresh(); ST.city(); ST.run(150); return ST.snap(); }; const a = go(), b = go(), d = ST.diff(a, b);
    return [!d.length, d.length ? 'two runs of the same base differ: ' + d.join('; ') : `two runs of the same busy base, 150 s each: identical saves (${a.ents.length} buildings, ${Object.keys(a).length} sections)`];
  } },
  // a game saved mid-motion and loaded runs on exactly as it would have: belts, hands, furnaces, research, the train, drones, people, the AI, the raid on its way
  { name: 'a-loaded-game-runs-on-the-same', run() {
    ST.city(); ST.run(60); window.__bench.seedRandom(77); const s0 = ST.snap(); ST.run(120); const a = ST.snap(), evA = ST.events('raid').length;
    const ok = loadGame(JSON.parse(JSON.stringify(s0))); ST.P = G.planet; window.__bench.seedRandom(77); ST.run(120); const b = ST.snap();
    const d = ST.diff(a, b, 14);
    return [ok && !d.length, d.length ? `after 120 s the loaded game differs from the one that was never saved: ${d.join('; ')}` : `saved at 60 s, then 120 s more both ways: the loaded game and the unbroken one end identical (${a.ents.length} buildings; the raid came in both: ${evA})`];
  } },
  // drones in the air when the game is saved finish their errands after loading: nothing lost, the dock gets its drones back
  { name: 'drones-in-flight', run() {
    ST.yard({ w: 40, h: 24 }); ST.techs('drones'); ST.put('chest', 0, 0); ST.put('chest', 1, 0); const d = ST.put('drone-dock', 10, 8), p = ST.put('provider-chest', 4, 8), r = ST.put('requester-chest', 20, 14); p.inv['iron-plate'] = 100; r.req = { item: 'iron-plate', n: 40 }; handInsert(d, 'drone', 3); ST.power(d);
    ST.until(() => G.drones.length >= 2 && G.drones.some(f => f.item), 30); const flying = G.drones.length, before = ST.total('iron-plate'), dr = ST.total('drone'); ST.P.remove(ST.at(0, 0)); ST.P.remove(ST.at(1, 0)); ST.reload(); const kept = G.drones.length; ST.run(60);
    const dock = ST.kind('dock')[0], req = ST.ents('requester-chest')[0];
    return [flying >= 2 && kept === flying && ST.total('iron-plate') === before && req.inv['iron-plate'] === 40 && !G.drones.length && (dock.out || 0) === 0 && ST.total('drone') === dr, `saved with ${flying} drones in the air; loaded: ${kept} still flying; a minute later the chest holds ${req.inv['iron-plate']} of 40, plates in the world ${ST.total('iron-plate')} of ${before}, drones home (${ST.total('drone')} of ${dr}, dock counts ${dock.out || 0} away)`];
  } },
  // the rival survives a load: its capital, its land, relations, a war and the raiders already marching
  { name: 'rival-and-raid', run() {
    ST.yard({ power: false }); ST.put('pole', 0, 0); for (let i = 0; i < 6; i++) ST.put('chest', 30 + i, 10); ST.run(400); const r = ST.meet(-70); ST.run(3); raid(r); ST.run(5); const a = { n: G.units.length, state: r.state, ents: [...G.planet.ents.values()].filter(e => e.rid).length, ind: r.ind, claim: r.claim };
    ST.P.remove(ST.at(0, 0)); ST.reload(); ST.run(2); const q = rivalOf('home'), b = { n: G.units.length, state: q.state, ents: [...G.planet.ents.values()].filter(e => e.rid).length, hall: !!rivalHall(q), alive: rivalAlive(q) }; const t = ST.until(() => ST.kind('chest').length < 6, 120);
    return [a.state === 'war' && b.state === 'war' && b.n === a.n && b.ents === a.ents && b.hall && b.alive && t >= 0 && !ST.events('wiped').length, `at war with ${a.n} raiders marching and ${a.ents} rival buildings: after loading ${b.n} raiders, ${b.ents} buildings, the capital stands; the raid arrives ${t.toFixed(0)} s later`];
  } },
  // a satellite on its way up when the game is saved still delivers its orbit packs to its own silo
  { name: 'satellite-in-flight', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo'); for (let i = 0; i < 7; i++) ST.put('chest', 30 + i, 2); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, payload: 'survey-satellite' }); ST.power(s); launchOrbit(s); ST.run(1); ST.P.remove(ST.at(30, 2)); ST.reload(); ST.run(5);
    const silo = ST.kind('silo')[0], packs = (silo.store || {})['orbit-pack'] || 0, stray = [...ST.P.ents.values()].filter(e => e !== silo && e.store && e.store['orbit-pack']).map(e => e.type);
    return [G.sats === 1 && packs === 1000 && !stray.length && ST.total('orbit-pack') === 1000, `saved a second after lift-off: the satellite reaches orbit after loading, ${packs} orbit packs in the silo${stray.length ? '; and packs in a ' + stray.join() : ''}`];
  } },
  // a train keeps its place, its cargo, its fuel and its timetable
  { name: 'train-in-motion', run() {
    ST.yard({ w: 40, h: 14 }); ST.techs('railways', 'locomotives'); ST.put('chest', 0, 0); for (let i = 0; i < 30; i++) ST.put('rail', i, 5); ST.put('train-stop', 5, 4); ST.put('train-stop', 24, 4); const t = placeTrain(ST.P, ST.X0 + 12, ST.Y0 + 5, E); t.fuel = { item: 'coal', n: 50 }; t.invs[0]['iron-plate'] = 30;
    ST.until(() => ST.events('trainstop').length >= 1, 120); ST.run(6); ST.P.remove(ST.at(0, 0)); const tot = ST.total('iron-plate'), a = JSON.stringify(G.trains.map(q => [q.invs, q.fuel && q.fuel.n])); ST.reload(); const b = JSON.stringify(G.trains.map(q => [q.invs, q.fuel && q.fuel.n])); const n = ST.until(() => ST.events('trainstop').length >= 2, 200);
    return [a === b && G.trains.length === 1 && n >= 0 && ST.total('iron-plate') === tot, `saved between stations: after loading the train has the same cargo and fuel and makes its next two stops within ${n.toFixed(0)} s`];
  } },
  // a save made mid-flight lands you where you were going; the colony still gets founded
  { name: 'saved-in-flight', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo', 'colonization'); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, payload: 'colony-pod' }); ST.power(s); ST.put('row-houses', 30, 20, 0, { pop: 24 }); launchRocket(s, 'velm'); ST.run(3); const ok = ST.reload(); ST.run(FLIGHT.land - FLIGHT.arrive + 2);
    const w = worldOf('velm'), hub = w && [...w.layers[0].ents.values()].find(e => e.k === 'hub');
    return [ok && G.player.w === 'velm' && !!hub && !G.flight && G.stats.colonies === 1, `saved three seconds after launch: loaded, the engineer is on ${G.player.w}, the hub stands, colonies: ${G.stats.colonies}`];
  } },
  // other worlds, sleeping far worlds, platforms, ruins and the galaxy all come back
  { name: 'many-worlds', run() {
    ST.yard({ power: false }); ST.techs('orbital-platforms', 'wildseeds'); const t = seedTargets('home')[0]; settle(t.id); materialize(t.id); ST.colonize(t.id); ST.colonize('nix'); ST.colonize('moru'); window.foundPlatform('home'); ST.colonize('home'); ST.run(SLEEP.settle + 40);
    const sum = () => ({ worlds: G.worlds.map(w => w.id + (w.sleep ? '(asleep)' : '')).join(), ents: G.worlds.map(w => w.layers.reduce((n, L) => n + L.ents.size, 0)).join(), ruins: G.ruins.sites.length, rivals: Object.keys(G.rivals).sort().join(), plats: G.plats.length, out: Object.keys(G.galaxy.out).length, fleets: G.galaxy.fleets.length });
    const a = sum(); ST.reload(); const b = sum(); ST.run(30); const bad = ST.badNumbers(), c = sum();
    return [JSON.stringify(a) === JSON.stringify(b) && /asleep/.test(a.worlds) && !bad.length && c.ruins === a.ruins && c.rivals === a.rivals, `worlds ${a.worlds}; buildings a world ${a.ents}; ${a.ruins} ruins, rivals on ${a.rivals}, ${a.plats} platform, ${a.out} settled stars, ${a.fleets} wild seeds in flight: all the same after loading, and 30 s on`];
  } },
  // the browser's stored save: saving, loading, and a damaged save that is refused without touching the running game
  { name: 'stored-save', run() {
    ST.yard({ power: false }); ST.put('chest', 2, 2, 0, { inv: { coal: 7 } }); ST.run(5); const t = G.time, ok = saveGame(); ST.run(5); ST.P.remove(ST.at(2, 2)); const loaded = loadGame(); ST.P = G.planet; const c = ST.kind('chest')[0], back = c && c.inv.coal === 7 && Math.abs(G.time - t) < 0.02;
    const n = G.planet.ents.size; localStorage.setItem('kardashev-save', '{"v":3,"see'); const bad1 = loadGame(); localStorage.setItem('kardashev-save', '{"v":99}'); const bad2 = loadGame(); localStorage.removeItem('kardashev-save'); const none = loadGame();
    return [ok && loaded && back && !bad1 && !bad2 && !none && G.planet.ents.size === n, `saved at ${t.toFixed(0)} s, played on, loaded: the chest and the clock are back; a cut-off save, a save from an unknown version and no save at all are refused and the running game is untouched`];
  } },
];
