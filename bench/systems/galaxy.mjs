/* global G, ST, BUILD, ITEMS, N, E, S, W, GALAXY, STARS, STAR, PLANET, WILD, SEED_KIT, MEGA, FADE, HOLE, LANTERN, SPHERE, AGES, FLIGHT, SLEEP, curWorld, worldOf, starOf, starKind, starSun, starSphere, starLight, starDeath, seedTargets, seedCheck, launchSeed, settle, settled, materialize, lyBetween, galaxyStarCount, galaxyCounts, galaxyWatts, galaxyLeap, travel, launchOrbit, megaCheck, megaArrive, megaShells, megaResearchBonus, megaAIBoost, megaWatts, holeTapW, diskLevel, aeonNow, sphereDone, sphereWatts, rivalOf, farSummary, gT */
// The galaxy and what lies beyond: stars, the forge, seed ships, spheres round other stars, wildseeds, far worlds that sleep,
// thinking shells, ringworlds, the Maw, the death of the stars and the Last Lantern.
export const GALAXY_CASES = [
  // the stars near home are fixed, each with one world and its own people; the rest of the galaxy is made as it is looked at
  { name: 'the-stars', run() {
    const near = STARS.filter(s => !s.home && !s.hole), kinds = [...new Set(near.map(s => s.kind))].sort().join(), worlds = near.every(s => PLANET[s.id] && starOf(s.id) === s), ages = [...new Set(near.map(s => s.rage))].sort().join();
    const reach = seedTargets('home'), far = STAR.g_0_0 === undefined, n = galaxyStarCount(), maw = STAR.maw, dMaw = Math.hypot(maw.x, maw.y);
    const lum = starKind(near.find(s => s.kind === 'red')).sun, sunRed = starSun(near.find(s => s.kind === 'red').id);
    return [near.length === 55 && worlds && reach.length > 0 && reach.every(s => lyBetween(STAR.home, s) <= GALAXY.reach) && n > 20000 && n < 40000 && maw.hole && dMaw > 12 && lum === 0.5 && sunRed === 0.5,
      `${near.length} stars near home (${kinds}), each with a world; rival ages there: ${ages}; ${reach.length} within a seed ship's ${GALAXY.reach} light-years; ${n.toLocaleString()} stars in the galaxy; the Maw lies ${dMaw.toFixed(1)} light-years off; a red dwarf gives half the sunlight`];
  } },
  // a star forge needs a finished sphere: then half a unit of star matter a second, up to 400, which inserters take out
  { name: 'star-forge', run() {
    ST.yard({ power: false }); const f = ST.put('star-forge', 4, 4); ST.put('burner-inserter', 9, 6, E, { fuel: { item: 'coal', n: 5 } }); const c = ST.put('chest', 10, 6); ST.run(5); const st = f.status;
    G.dyson.swarm = SPHERE.collectors; G.dyson.asteroids = SPHERE.belt; G.dyson.planets = ['velm', 'gorr', 'ashen', 'nix']; ST.run(60); const made = ST.count(f, 'star-matter') + ST.count(c, 'star-matter') + (ST.at(9, 6).hand ? 1 : 0), taken = c.inv['star-matter'] || 0;
    f.inv['star-matter'] = 400; ST.run(1); const full = f.status;
    return [st === 'nosphere' && made >= 29 && made <= 30 && taken > 10 && full === 'blocked', `no sphere: ${st}; with one: ${made} star matter a minute (30), ${taken} taken out by an inserter; at 400 it stops (${full})`];
  } },
  // a seed ship: research, a seed in a built rocket, a free star within 12 light-years; it flies 40 s a light-year, and the star is settled when it lands
  { name: 'seed-ship', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo'); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, payload: 'survey-satellite' }); ST.power(s); const t = seedTargets('home')[0], far = STARS.filter(q => !q.home && !q.hole).sort((a, b) => lyBetween(STAR.home, b) - lyBetween(STAR.home, a))[0];
    const m1 = launchSeed(s, t.id); ST.techs('seed-ships'); const m2 = launchSeed(s, t.id); s.payload = 'seed-ship'; const m3 = launchSeed(s, 'home'), m4 = launchSeed(s, far.id), noTravel = travel(t.id);
    const ok = launchSeed(s, t.id), fl = G.galaxy.fleets[0], ly = lyBetween(STAR.home, t); s.parts = 100; s.payload = 'seed-ship'; const m5 = launchSeed(s, t.id); const tt = ST.until(() => settled(t.id), ly * GALAXY.lyTime + 10), unfolded = !!worldOf(t.id);
    const m6 = launchSeed(s, t.id); G.player.z = 0; const go = travel(t.id), jump = G.flight && G.flight.jump; ST.run(FLIGHT.land + 0.5); const w = worldOf(t.id), hub = w && [...w.layers[0].ents.values()].find(e => e.k === 'hub'); ST.run(2); const rv = rivalOf(t.id);
    return [!!m1 && !!m2 && m3 === 'unknown star' && /light-years away/.test(m4) && !!noTravel && ok === '' && ST.close(fl.eta - fl.t0, ly * GALAXY.lyTime, 0.001) && /already on its way/.test(m5) && ST.close(tt, ly * GALAXY.lyTime, 0.02) && !unfolded && /settled already/.test(m6) && go === '' && jump && G.player.w === t.id && hub && hub.inv['rocket-silo'] === 1 && hub.inv.drone === SEED_KIT.drone && rv && rv.age === t.rage && ST.events('seeded').length === 1,
      `"${m1}" / "${m2}" / "${m4}"; launched for ${t.name}, ${ly.toFixed(1)} light-years: lands after ${tt.toFixed(0)} s (${Math.round(ly * 10)} years); a second ship: "${m5}"; the courier takes the engineer there and the base unfolds from the seed kit; its people are in age ${rv && rv.age}`];
  } },
  // collectors launched under another star build that star's sphere: 1,000 close it, and its light counts by the kind of star
  { name: 'sphere-round-another-star', run() {
    const t = seedTargets('home')[0]; settle(t.id); materialize(t.id); const w = ST.colonize(t.id), P = G.planet, L = w.land; ST.techs('rocket-silo', 'dyson-swarm'); ST.ground(L.x + 6, L.y - 8, 16, 16, P);
    const s = P.place('rocket-silo', L.x + 10, L.y - 4, 0); s.parts = 100; s.payload = 'dyson-collector'; const ok = launchOrbit(s); ST.run(4.2); const one = G.galaxy.spheres[t.id], home = G.dyson.swarm;
    G.galaxy.spheres[t.id] = 999; s.parts = 100; s.payload = 'dyson-collector'; launchOrbit(s); ST.run(5.2); const done = starSphere(t.id), ev = ST.events('starsphere').length, watts = galaxyWatts(), lum = starKind(t).lum;
    return [ok === '' && one === 1 && home === 0 && done === 1 && ev === 1 && ST.close(watts, lum * 3.8e26, 0.001) && G.galaxy.done.includes(t.id), `a collector from ${t.name} joins its own swarm (home's stays ${home}); the 1,000th closes the sphere: ${watts.toExponential(2)} W caught from a ${starKind(t).name.toLowerCase()} (${lum} suns)`];
  } },
  // wildseeds: settled stars send seed ships of their own to the nearest free stars, some are lost to hostile peoples, and the frontier spreads by itself
  { name: 'wildseeds', run() {
    ST.tick(2); galaxyLeap(600); const idle = galaxyCounts().settled; ST.techs('wildseeds'); galaxyLeap(3600); const c1 = galaxyCounts(); ST.techs('wild-swarms'); galaxyLeap(3600); const c2 = galaxyCounts();
    const out = G.galaxy.out, maxSent = Math.max(...Object.values(out).map(o => o.sent)), sph = Object.keys(G.galaxy.spheres).length; ST.run(2);
    return [idle === 1 && c1.settled > 10 && c2.settled > c1.settled && maxSent <= WILD.max && c2.spheres > 0 && sph > 10 && c2.bases === 1, `without the research an hour changes nothing (${idle} settled); with it: ${c1.settled} stars settled after an hour and ${c2.settled} after two, ${c2.lost} seeds lost on the way, ${c2.fleets} in flight; no star sends more than ${maxSent}; with wild swarms ${c2.spheres} spheres closed; only home has a real base`];
  } },
  // a world round another star sleeps 30 s after you leave: it keeps making and eating at the rate of its last two minutes, and hands it over when you come back
  { name: 'far-world-sleeps', run() {
    const t = seedTargets('home')[0]; settle(t.id); materialize(t.id); const w = ST.colonize(t.id), P = G.planet, L = w.land; ST.ground(L.x + 6, L.y - 8, 20, 16, P); const farm = P.place('greenhouse', L.x + 8, L.y - 6, 0), rc = P.place('fusion-reactor', L.x + 14, L.y - 6, 0); rc.fuel = { item: 'fusion-cell', n: 100 }; P.place('pole', L.x + 13, L.y - 5, 0);
    P.place('inserter', L.x + 9, L.y - 2, S); const c = P.place('chest', L.x + 9, L.y - 1, 0); const home = P.place('cottage', L.x + 8, L.y + 4, 0); home.pop = 6; home.mor = 60; home.inv = { bread: 100 }; P.place('pole', L.x + 11, L.y - 2, 0);
    ST.run(150); const awakeRate = (c.inv.grain || 0) / 150; const hub = [...P.ents.values()].find(e => e.k === 'hub'); ST.colonize('home'); const hw = worldOf('home'); ST.run(SLEEP.settle + 2); const asleep = !!w.sleep, sum = w.sleep && { make: w.sleep.make.grain };
    const g0 = (c.inv.grain || 0) + (hub.inv.grain || 0), b0 = home.inv.bread, pw = w.sleep && w.sleep.pow; ST.run(600); const frozen = (c.inv.grain || 0) + (hub.inv.grain || 0) === g0; ST.colonize(t.id); ST.run(1);
    const ev = ST.events('farwake')[0] || {}, got = (hub.inv.grain || 0) + (c.inv.grain || 0) - g0, ate = b0 - home.inv.bread;
    return [asleep && sum.make > 0.7 && sum.make < 0.9 && frozen && !w.sleep && ST.close(got, sum.make * ev.secs, 0.05) && ate === 0 && ev.id === t.id && ev.secs >= 600, `awake it grew ${awakeRate.toFixed(2)} grain a second; asleep its books say ${sum.make.toFixed(2)} a second; ${ev.secs} s later the hub holds ${got} more grain (people on a sleeping world eat nothing: ${ate} bread gone); the return note counts ${ev.secs} s away`];
  } },
  // a sleeping world stops when the first thing it eats runs out, and says what
  { name: 'far-world-runs-dry', run() {
    const t = seedTargets('home')[0]; settle(t.id); materialize(t.id); const w = ST.colonize(t.id), P = G.planet, L = w.land; ST.ground(L.x + 6, L.y - 8, 20, 16, P); const rc = P.place('fusion-reactor', L.x + 10, L.y - 7, 0); rc.fuel = { item: 'fusion-cell', n: 100 };
    const c = P.place('chest', L.x + 16, L.y, 0); c.inv = { 'iron-ore': 200 }; P.place('inserter', L.x + 17, L.y, E); const f = P.place('electric-furnace', L.x + 18, L.y - 1, 0); P.place('pole', L.x + 17, L.y + 1, 0); P.place('pole', L.x + 14, L.y - 3, 0);
    const hub = [...P.ents.values()].find(e => e.k === 'hub'), p0 = hub.inv['iron-plate'] || 0; ST.run(125); const left = c.inv['iron-ore']; ST.colonize('home'); ST.run(2); const S0 = w.sleep, short = S0 && S0.short, until = S0 && S0.until - G.time; ST.run(Math.max(10, until + 60)); const starved = w.sleep && w.sleep.starved; ST.colonize(t.id); ST.run(1);
    const ev = ST.events('farwake')[0] || {}, plates = (hub.inv['iron-plate'] || 0) - p0, ore = c.inv['iron-ore'] || 0;
    return [!!S0 && short === 'iron-ore' && until > 100 && until < 3000 && starved && ev.short === 'iron-ore' && ore <= 1 && ST.close(plates, left, 0.1), `asleep with ${left} ore in the chest: its books say ${short} runs out in ${until.toFixed(0)} s; after that it stands still; on return the chest holds ${ore} ore, the hub ${plates} more plates, and the note names ${ev.short}`];
  } },
  // a thinking shell runs on a finished sphere: every 100 lattices is a shell worth +2.25x research, four make 10x, and a self-improving AI grows twice as fast in it
  { name: 'thinking-shell', run() {
    ST.tick(2); const no = megaCheck('thought-lattice', 'home'); G.dyson.swarm = SPHERE.collectors; G.dyson.asteroids = SPHERE.belt; G.dyson.planets = ['velm', 'gorr', 'ashen', 'nix']; const ok = megaCheck('thought-lattice', 'home');
    for (let i = 0; i < 99; i++) megaArrive('thought-lattice', 'home'); const b0 = megaResearchBonus(); megaArrive('thought-lattice', 'home'); const b1 = megaResearchBonus(), ev = ST.events('megashell').length; for (let i = 0; i < 300; i++) megaArrive('thought-lattice', 'home');
    const b4 = megaResearchBonus(), done = megaCheck('thought-lattice', 'home'), a0 = megaAIBoost(); ST.techs('machine-learning', 'self-improvement'); const a1 = megaAIBoost(), atMaw = megaCheck('thought-lattice', 'maw');
    return [/finished Dyson sphere/.test(no) && ok === '' && b0 === 1 && b1 === 3.25 && ev === 1 && b4 === 10 && /finished/.test(done) && a0 === 1 && a1 === 2 && /needs a star/.test(atMaw) && ST.events('megadone').length === 1, `no sphere: "${no}"; 99 lattices x${b0}, 100 x${b1}, 400 x${b4} research; the AI grows x${a1} on the self-improvement path; round the Maw: "${atMaw}"`];
  } },
  // 600 ring spans make a ringworld: a new world with a seed kit and nobody on it, reached by shuttle
  { name: 'ringworld', run() {
    ST.tick(2); for (let i = 0; i < 599; i++) megaArrive('ring-span', 'home'); const before = !!worldOf('ring-home'); megaArrive('ring-span', 'home'); const w = worldOf('ring-home'), hub = w && [...w.layers[0].ents.values()].find(e => e.k === 'hub');
    G.player.z = 0; const go = travel('ring-home'); ST.run(FLIGHT.land + 1); ST.run(5); const on = G.player.w, rv = !!rivalOf('ring-home'), ores = new Set(w.layers[0].ore).size;
    return [!before && w && hub.inv['rocket-silo'] === 1 && go === '' && on === 'ring-home' && !rv && ores > 5 && PLANET['ring-home'].norival, `599 spans: nothing yet; the 600th: ${PLANET['ring-home'].name} exists, with a hub and the seed kit; the shuttle lands there; ${ores - 1} kinds of ore, no rival`];
  } },
  // the Maw: its engine can only be built from Cinder; lit, it starts the Heat Death age; the stars go out biggest first, the sun at aeon 3.5, and the disk thins
  { name: 'the-maw-and-the-fade', run() {
    ST.tick(2); const wrong = megaCheck('accretion-vane', 'home'), early = megaCheck('lantern-cell', 'maw'); settle('maw'); materialize('maw'); const w = ST.colonize('maw'), P = G.planet, L = w.land; ST.ground(L.x + 6, L.y - 6, 10, 10, P);
    const sol = P.place('solar-panel', L.x + 7, L.y - 4, 0); P.place('pole', L.x + 10, L.y - 3, 0); const lab = P.place('lab', L.x + 11, L.y - 5, 0); ST.run(2); const sun = w.nets.get(sol.net).cap;
    for (let i = 0; i < MEGA.engine.n; i++) megaArrive('accretion-vane', 'maw'); const age = AGES[G.age].id, w0 = megaWatts(), tap0 = holeTapW(); const order = ['blue', 'white', 'yellow', 'orange', 'red'].map(k => { const s = STARS.find(q => q.kind === k && !q.home); return s ? Math.floor(starDeath(s.id)) : -1; }).join();
    const blue = STARS.find(q => q.kind === 'blue'); ST.run(FADE.aeon * 2.2); const a = aeonNow(), disk = diskLevel(), blueOut = blue ? starLight(blue.id) : 0, homeLit = starLight('home'), dead = G.fade.dead.length;
    ST.run(FADE.aeon * 1.5); const homeOut = starLight('home'), hw = worldOf('home'), aeons = ST.events('aeon').length;
    return [/only be built around the Maw/.test(wrong) && /light the accretion engine/.test(early) && sun === 0 && age === 'heatdeath' && w0 === HOLE.watts && tap0 === HOLE.tap && order === '1,2,3,4,5' && ST.close(a, 2.2, 0.01) && ST.close(disk, Math.pow(FADE.decay, 2.2), 0.01) && blueOut === 0 && homeLit === 1 && dead > 0 && homeOut === 0 && aeons === 3 && megaCheck('ring-span', 'home') !== '',
      `from Ember: "${wrong}"; on Cinder a solar panel gives ${sun} W; the 300th vane lights the engine: the ${age} age, ${w0.toExponential(1)} W; stars die in aeons ${order} by kind (blue to red); at aeon ${a.toFixed(1)} the disk is at ${(disk * 100).toFixed(0)}% and ${dead} near stars are out; the sun goes out by aeon 3.7; then: "${megaCheck('ring-span', 'home')}"`];
  } },
  // the Last Lantern: 200 cells and a full bank end the game; a part-built lantern banks more slowly, a thin disk more slowly still, and it ends once
  { name: 'last-lantern', run() {
    ST.tick(2); settle('maw'); materialize('maw'); for (let i = 0; i < MEGA.engine.n; i++) megaArrive('accretion-vane', 'maw'); for (let i = 0; i < 100; i++) megaArrive('lantern-cell', 'maw'); ST.run(9); const half = G.mega.bank, d = diskLevel();
    for (let i = 0; i < 100; i++) megaArrive('lantern-cell', 'maw'); const t = ST.until(() => ST.events('ending').length > 0, 400), end = G.mega.ended; ST.run(30); const once = ST.events('ending').length, t0 = G.time; ST.run(5); const goal = megaCheck('lantern-cell', 'maw');
    return [half > 0.045 && half < 0.05 && t > 60 && t < 200 && end && once === 1 && G.time > t0 && /finished/.test(goal) && G.mega.bank === 1, `half a lantern banks ${(half * 100).toFixed(1)}% in 9 s (5% at a full disk); whole, the bank fills ${t.toFixed(0)} s later and the game ends, once; the world keeps running after it`];
  } },
];
