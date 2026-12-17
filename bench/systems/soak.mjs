/* global ST, N, E, S, W */
// Everything at once, for a long time, and things going wrong on purpose. Each case ends by looking for
// numbers gone wrong (the runner does that) and for anything out of joint in the worlds (ST.broken).
export const SOAK = [
  // one of every building running together for ten minutes, with a storm, a war and a raid in the middle
  { name: 'all-buildings-ten-minutes', run() {
    const placed = ST.everything(), n0 = placed.length; ST.run(120); const r = ST.meet(-80); ST.run(60); ST.storm('lightning'); ST.run(120); raid(r); ST.run(300);
    const b = ST.broken(), alive = placed.filter(e => ST.P.ents.has(e.id)).length, busy = placed.filter(e => e.working).length;
    return [!b.length && n0 > 80, b.length ? b.slice(0, 5).join(' | ') : `${n0} kinds of building ran together for ten minutes through a lightning storm and a raid: ${alive} still stand, ${busy} at work, nothing out of joint`];
  } },
  // every way a building can be lost, on every kind of building, in a random order, with the game running
  { name: 'wreck-everything', run() {
    const placed = ST.everything({ gap: 1 }); ST.run(10); window.__bench.seedRandom(5); let storm = 0, war = 0, ai = 0; ST.put('compute-farm', 0, 66);
    const order = placed.map((e, i) => [Math.random(), e]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    for (let i = 0; i < order.length; i++) { const e = order[i]; if (!ST.P.ents.has(e.id)) continue; if (i % 9 === 8) { aiIncident(20); ai++; } else if (i % 2 === 0) { stormDestroy(ST.P, e, 'lightning'); storm++; } else { damageEnt(ST.P, e, 1e9, 'home'); war++; } ST.tick(7); }
    ST.run(30); const b = ST.broken(), left = [...ST.P.ents.values()].length;
    return [!b.length && storm > 20 && war > 20, b.length ? b.slice(0, 5).join(' | ') : `${storm} buildings struck by storms, ${war} razed by raiders, ${ai} AI dismantlings (4 buildings each) while everything ran: ${left} buildings left, nothing out of joint`];
  } },
  // two thousand random moves through the agent tools on a busy base: building, picking up, turning, feeding, wiring, planning
  { name: 'random-play', async run() {
    ST.city(); ST.allTechs(); const K = KARDASHEV, T = n => K.tools.find(t => t.name === 'kardashev_' + n); window.__bench.seedRandom(11);
    const things = Object.keys(ITEMS).filter(it => ITEMS[it].place), items = Object.keys(ITEMS), recipes = RECIPES.map(r => r.id), rnd = a => a[(Math.random() * a.length) | 0], dirs = ['north', 'east', 'south', 'west'];
    for (const it of things) G.inv[it] = 30; for (const it of ['iron-plate', 'coal', 'iron-ore', 'copper-plate', 'wood', 'stone', 'signal-wire']) G.inv[it] = 500;
    const moves = ['place', 'place', 'place', 'place_line', 'pick_up', 'rotate', 'insert', 'take', 'set_recipe', 'feed', 'collect', 'wire', 'craft', 'walk', 'mine', 'set_filter', 'request', 'logic', 'plan_row', 'build_planned', 'blueprint_capture', 'blueprint_place', 'cancel_plans', 'splitter', 'flush'];
    let done = 0, ok = 0; const threw = [], by = {};
    for (let i = 0; i < 2000; i++) {
      const m = rnd(moves), x = ST.X0 + ((Math.random() * 56) | 0), y = ST.Y0 + ((Math.random() * 40) | 0), a = { x, y, x0: x, y0: y, x1: x + ((Math.random() * 6) | 0), y1: Math.random() < 0.5 ? y : y + ((Math.random() * 6) | 0), item: rnd(m === 'place' || m === 'place_line' ? things : items), dir: rnd(dirs), count: 1 + ((Math.random() * 5) | 0), recipe: rnd(recipes), id: 1, turns: (Math.random() * 4) | 0, x2: x + 2, y2: y + 1, machines: 3, favour: rnd(['left', 'right', 'none']), condition: { signal: 'iron-plate', op: '>', value: 5 } };
      if (Math.random() < 0.6) { G.player.x = x - 1.5; G.player.y = y + 0.5; }
      try { const r = await T(m).run(a); done++; if (r && r.ok !== false) { ok++; by[m] = (by[m] || 0) + 1; } } catch (e) { threw.push(`${m}: ${String(e && e.message || e).slice(0, 100)}`); }
      if (G.lost) G.lost = null; if (i % 3 === 0) ST.tick(5);
      for (const it of things) if (!(G.inv[it] > 5)) G.inv[it] = 30;
    }
    ST.run(60); const b = ST.broken();
    return [!threw.length && !b.length && ok > 300, threw.length ? `${threw.length} moves threw: ${[...new Set(threw)].slice(0, 5).join(' | ')}` : b.length ? b.slice(0, 5).join(' | ') : `${done} random moves, ${ok} of them took (${Object.keys(by).length} kinds of move), then a minute of running: nothing threw, nothing out of joint, ${G.planet.ents.size} buildings stand`];
  } },
  // a game nobody touches for two hours: the clock, the world and the engineer are all still there
  { name: 'untouched-two-hours', run() {
    ST.run(7200); const b = ST.broken();
    return [!b.length && !G.lost && ST.close(G.time, 7200, 0.001) && G.events.length < 5000, `two hours with no hand on the game: clock at ${G.time.toFixed(0)} s, ${G.planet.ents.size} buildings, ${G.events.length} events waiting, lost: ${!!G.lost}`];
  } },
  // a small coal base left alone for an hour runs dry and stops without anything going wrong
  { name: 'base-left-alone-an-hour', run() {
    ST.city(); ST.run(3600); const b = ST.broken(), r = rivalOf('home');
    return [!b.length, b.length ? b.slice(0, 5).join(' | ') : `the busy test base left alone for an hour: ${G.planet.ents.size} buildings stand, ${G.units.length} soldiers about, relations ${r ? r.rel.toFixed(0) : 'none'}, lost: ${!!G.lost}; nothing out of joint`];
  } },
  // bases on every world at once, a platform and a far world, with a save and a load in the middle
  { name: 'all-worlds-at-once', run() {
    ST.yard(); ST.allTechs(); const ids = ['velm', 'gorr', 'nix', 'ashen', 'moru'];
    for (const id of ids) { ST.colonize(id); const P = G.planet, x = Math.round(G.player.x) + 3, y = Math.round(G.player.y) + 3; for (const [t, dx, dy] of [['chest', 0, 0], ['assembler', 2, 0], ['solar-panel', 6, 0], ['pole', 5, 3], ['cottage', 0, 4], ['lab', 6, 4]]) if (P.canPlace(t, x + dx, y + dy, 0)) { const e = P.place(t, x + dx, y + dy, 0); if (t === 'assembler') { e.recipe = 'iron-gear'; e.inv = { 'iron-plate': 200 }; } if (t === 'cottage') { e.pop = 4; e.inv = { bread: 50 }; } } }
    window.foundPlatform('home'); const t = seedTargets('home')[0]; settle(t.id); ST.colonize('home'); ST.run(150); const ok = ST.reload(); ST.run(150);
    for (const id of ids) { ST.colonize(id); ST.run(20); } ST.colonize('home'); ST.run(20);
    const b = ST.broken(), gears = G.worlds.map(w => w.id + ' ' + [...w.layers[0].ents.values()].filter(e => e.type === 'assembler').map(e => (e.out && e.out.n) || 0).join()).join('; ');
    return [ok && !b.length && G.worlds.length >= 6, b.length ? b.slice(0, 5).join(' | ') : `${G.worlds.length} worlds ran side by side for six minutes with a save and a load half way (gears made: ${gears}): nothing out of joint`];
  } },
];
