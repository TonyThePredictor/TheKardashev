/* global G, ST, BUILD, ITEMS, N, E, S, W, PLAT, PLAT_KIT, ROCK_MIX, T_VOID, T_DECK, FLIGHT, curWorld, worldOf, launchOrbit, launchCargo, foundPlatform, platOf, platFly, platFlyCheck, platRoute, platSpeed, platMass, platSunAt, tileItemCheck, tileItemApply, travel, rockImpact, isPlat, RECIPE, machineMakes, recipeUnlocked */
// Orbital platforms: the keel, the deck, rock snares, thrusters and flight, rocks and deflectors, drop chutes, routes.
export const PLATFORMS = [
  // a keel launched from a silo unfolds into a platform over that planet, with a helm and a starter kit; the shuttle reaches it
  { name: 'keel-becomes-a-platform', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo', 'orbital-platforms'); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, payload: 'platform-keel' }); ST.power(s); const ok = launchOrbit(s); ST.run(4.1);
    const p = platOf('plat-1'), w = worldOf('plat-1'), P = w.layers[0], helm = [...P.ents.values()].find(e => e.type === 'platform-helm'), kit = Object.keys(PLAT_KIT).every(k => helm.inv[k] === PLAT_KIT[k]);
    let deck = 0, voidT = 0; for (let i = 0; i < P.tile.length; i++) { if (P.tile[i] === T_DECK) deck++; else if (P.tile[i] === T_VOID) voidT++; } const go = travel('plat-1'); ST.run(FLIGHT.land + 0.1); const on = G.player.w, rv = !!G.rivals['plat-1'];
    return [ok === '' && p.at === 'home' && isPlat('plat-1') && kit && deck === PLAT.start * PLAT.start && voidT === P.tile.length - deck && go === '' && on === 'plat-1' && !rv && ST.events('platform').length === 1 && G.stats.platforms === 1, `the keel unfolds over ${p.at}: a ${PLAT.start} by ${PLAT.start} deck in empty space, a helm with the kit (${helm.inv['hull-plate']} hull plates, ${helm.inv['solar-panel']} solar panels); the shuttle lands the engineer on ${on}; no rival up there`];
  } },
  // the deck: hull plates grow it from its edge; nothing that needs ground stands on it, and platform machines stand nowhere else
  { name: 'deck-rules', run() {
    ST.yard({ power: false }); const hp = G.planet, w = foundPlatform('home'); ST.colonize('plat-1'); const P = G.planet, c = P.W >> 1, ex = c + PLAT.start / 2;
    let x = c; while (P.tile[P.idx(x + 1, c)] === T_DECK) x++; const ok = tileItemCheck(P, 'hull-plate', x + 1, c), far = tileItemCheck(P, 'hull-plate', x + 3, c), on = tileItemCheck(P, 'hull-plate', x, c), fill = tileItemCheck(P, 'landfill', x + 1, c), ground = tileItemCheck(hp, 'hull-plate', 5, 5);
    tileItemApply(P, 'hull-plate', x + 1, c); const laid = P.tile[P.idx(x + 1, c)] === T_DECK; const no = ['rocket-silo', 'electric-drill', 'mine-stairs', 'offshore-pump', 'gun-tower', 'rail', 'planet-breaker', 'barracks'].filter(t => P.canPlace(t, c + 2, c + 2, 0));
    const yes = ['assembler', 'chest', 'solar-panel', 'rock-snare', 'thruster', 'deflector', 'drop-chute', 'stone-furnace', 'lab'].filter(t => !P.canPlace(t, c + 2, c + 2, 0)), offDeck = P.canPlace('chest', x + 3, c, 0);
    const down = ['rock-snare', 'thruster', 'deflector', 'drop-chute', 'platform-helm'].filter(t => hp.canPlace(t, ST.X0 + 5, ST.Y0 + 5, 0)), sun = [platSunAt('home'), platSunAt('ashen'), platSunAt('belt')].map(v => v.toFixed(2)).join('/');
    return [ok === '' && !!far && !!on && !!fill && !!ground && laid && !no.length && !yes.length && !offDeck && !down.length && platSunAt('home') === 1.25, `a hull plate at the deck edge: fine; two tiles out: "${far}"; on the ground: "${ground}"; landfill up here: "${fill}"; silos, drills, stairs, pumps, towers, rails and breakers are refused on deck; snares, thrusters, deflectors and chutes are refused on the ground; sunlight at Ember/Ashen/the belt: x${sun}`];
  } },
  // a rock snare catches a rock every 12 s in orbit (300 kW), in the mix of the place, holds 8 stacks; rocks are crushed into ore
  { name: 'rock-snare', run() {
    const w = foundPlatform('home'); ST.colonize('plat-1'); const P = G.planet, c = P.W >> 1; ST.techs('orbital-platforms'); const sn = P.place('rock-snare', c + 2, c - 3, 0), sol = P.place('fusion-reactor', c - 6, c + 1, 0); sol.fuel = { item: 'fusion-cell', n: 10 }; P.place('pole', c + 1, c, 0); P.place('pole', c - 2, c + 2, 0);
    ST.run(120.1); const n = Object.values(sn.inv).reduce((a, b) => a + b, 0), draw = w.nets.get(sn.net).demand; sn.prog = 0; let m = 0, tot = 0; for (let i = 0; i < 400; i++) { sn.inv = {}; sn.prog = 0.9999; ST.tick(2); m += sn.inv['metal-rock'] || 0; tot += Object.values(sn.inv).reduce((a, b) => a + b, 0); }
    sn.inv = {}; for (const k of ['coal', 'stone', 'wood', 'iron-ore', 'copper-ore', 'iron-plate', 'copper-plate', 'belt']) sn.inv[k] = 1; ST.run(1); const full = sn.status; const rec = ['crush-metal', 'crush-copper', 'crush-carbon', 'melt-ice-rock'].filter(r => RECIPE[r]).length;
    return [n === 10 && ST.close(draw, 300e3, 0.01) && tot === 400 && m > 200 && m < 280 && full === 'full' && rec === 4, `10 rocks in two minutes on ${draw / 1e3} kW; of 400 caught over Ember ${m} are metal (60%); with 8 kinds aboard it says ${full}; ${rec} recipes turn rocks into ore, coal, stone and ice`];
  } },
  // flight: research, a thruster and fuel; a thruster burns 3 MW of fuel only while flying; a heavier platform is slower; it can turn round
  { name: 'thrusters-and-flight', run() {
    const w = foundPlatform('home'); ST.colonize('plat-1'); const P = G.planet, c = P.W >> 1, p = platOf('plat-1'); const no1 = platFly(p, 'velm'); ST.techs('orbital-platforms', 'platform-thrusters'); const no2 = platFly(p, 'velm');
    const th = P.place('thruster', c - 6, c - 2, 0); th.fuel = { item: 'rocket-fuel', n: 20 }; const no3 = platFly(p, 'home'), no4 = platFly(p, 'nowhere'); ST.run(5); const parked = th.status, f0 = th.fuel.n;
    const ok = platFly(p, 'velm'), dist = p.dist; ST.run(2); const speed = p.speed, mass = p.mass, st = th.status; const e0 = th.fuel.n * 1e8 + th.energy; ST.run(10); const burnt = (e0 - (th.fuel.n * 1e8 + th.energy)) / 10;
    const half = p.prog; platFly(p, 'home'); const back = p.to, rev = p.prog; platFly(p, 'velm'); const t = ST.until(() => p.at === 'velm', 300); ST.run(5); const after = th.status;
    return [!!no1 && !!no2 && /already at/.test(no3) && !!no4 && parked === 'parked' && f0 === 20 && ok === '' && dist === 54 && ST.close(speed, platSpeed(1, mass), 0.001) && st === 'working' && ST.close(burnt, PLAT.thrust, 0.02) && back === 'home' && ST.close(rev, 1 - half, 0.001) && t > 0 && after === 'parked' && ST.events('platarrive').length === 1,
      `"${no1}" / "${no2}" / "${no3}"; parked: no fuel burnt; flying to Velm (${dist} units): ${speed.toFixed(2)} a second at mass ${mass.toFixed(0)}, burning ${(burnt / 1e6).toFixed(1)} MW; turned round mid-way and back again; arrived ${t.toFixed(0)} s later`];
  } },
  // a thruster with no fuel: the platform drifts nowhere; more thrusters push harder, more mass slows
  { name: 'thrust-and-mass', run() {
    const w = foundPlatform('home'); ST.colonize('plat-1'); const P = G.planet, c = P.W >> 1, p = platOf('plat-1'); ST.techs('orbital-platforms', 'platform-thrusters'); const a = P.place('thruster', c - 6, c - 2, 0); platFly(p, 'velm'); ST.run(5); const dry = p.prog, st = a.status;
    a.fuel = { item: 'rocket-fuel', n: 50 }; ST.run(2); const one = p.speed; const b = P.place('thruster', c - 6, c + 2, 0); b.fuel = { item: 'rocket-fuel', n: 50 }; ST.run(2); const two = p.speed, m2 = p.mass;
    return [dry === 0 && st === 'nofuel' && one > 0 && two > one * 1.9 && ST.close(two, platSpeed(2, m2), 0.001) && platSpeed(1, 600) === platSpeed(1, 150) / 2, `no fuel: ${st}, no progress; one thruster ${one.toFixed(2)}, two ${two.toFixed(2)} (a little under double: the second adds mass); four times the mass halves the speed`];
  } },
  // rocks come at the deck in flight and in the belt, never in orbit: a hit wrecks a building or holes the deck, the helm is armoured, a powered deflector shoots them down
  { name: 'rocks-and-deflectors', run() {
    const go = defl => { ST.fresh(); const w = foundPlatform('home'); ST.colonize('plat-1'); const P = G.planet, c = P.W >> 1, p = platOf('plat-1'); ST.techs('orbital-platforms', 'platform-thrusters'); ST.run(60); const calm = G.stats.rockHits || 0;
      if (defl) { const rc = P.place('fusion-reactor', c - 6, c + 1, 0); rc.fuel = { item: 'fusion-cell', n: 10 }; P.place('pole', c - 2, c + 2, 0); P.place('deflector', c, c + 2, 0); P.place('pole', c + 2, c + 2, 0); P.place('deflector', c + 3, c - 4, 0); P.place('pole', c + 2, c - 2, 0); }
      for (let i = 0; i < 5; i++) P.place('chest', c - 5 + i * 2, c + 4, 0); p.at = 'belt'; ST.run(300); return { calm, hits: G.stats.rockHits || 0, shot: G.stats.rocksShot || 0, chests: [...P.ents.values()].filter(e => e.type === 'chest').length, helm: [...P.ents.values()].some(e => e.type === 'platform-helm'), deck: [...P.tile].filter(t => t === T_DECK).length }; };
    const a = go(false), b = go(true); const w = curWorld(), P = G.planet, helm = [...P.ents.values()].find(e => e.type === 'platform-helm'); rockImpact(w, P, helm.x, helm.y);
    return [a.calm === 0 && a.hits > 20 && a.shot === 0 && (a.chests < 5 || a.deck < 144) && a.helm && b.hits < a.hits / 4 && b.shot > 20 && P.ents.has(helm.id), `in orbit: no rocks; five minutes in the belt, no deflector: ${a.hits} hits, ${5 - a.chests} of 5 chests wrecked, ${144 - a.deck} holes in the deck; with two deflectors: ${b.shot} shot down, ${b.hits} got through; a rock on the helm does nothing`];
  } },
  // a drop chute sends its cargo down to the landing pads of the colony below every 10 s; over a world with no colony it waits
  { name: 'drop-chute', run() {
    ST.yard({ power: false }); const pad = ST.put('landing-pad', 10, 10); const w = foundPlatform('home'); ST.colonize('plat-1'); const P = G.planet, c = P.W >> 1, p = platOf('plat-1'); const ch = P.place('drop-chute', c + 2, c + 2, 0); ch.inv = { 'iron-plate': 150 };
    ST.run(1); const st = ch.status; ST.run(17); const got = pad.inv['iron-plate'], empty = ch.status; p.at = 'velm'; ch.inv = { coal: 5 }; ST.run(21); const over = ch.status, kept = ch.inv.coal;
    return [st === 'working' && got === 150 && empty === 'idle' && over === 'nocolony' && kept === 5 && G.stats.drops === 1, `over Ember: 150 plates land on the pad within 17 s; over Velm (no colony): ${over}, the cargo stays aboard`];
  } },
  // a cargo rocket reaches a platform only while it is overhead, in 8 s, and lands in the helm
  { name: 'cargo-to-a-platform', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo', 'orbital-platforms'); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, cargo: { 'iron-plate': 200 }, route: 'plat-1' }); ST.power(s); const w = foundPlatform('home'), p = platOf('plat-1'), helm = [...w.layers[0].ents.values()].find(e => e.type === 'platform-helm');
    p.at = 'velm'; const away = launchCargo(s); p.at = 'home'; const ok = launchCargo(s); ST.run(9);
    return [/not over this planet/.test(away) && ok === '' && helm.inv['iron-plate'] === 200, `platform elsewhere: "${away}"; overhead: 200 plates in the helm 9 s after launch`];
  } },
  // a route: it waits 20 s at each stop and flies on, round and round, without the engineer aboard
  { name: 'platform-route', run() {
    const w = foundPlatform('home'), P = w.layers[0], c = P.W >> 1, p = platOf('plat-1'); ST.techs('orbital-platforms', 'platform-thrusters'); const th = P.place('thruster', c - 6, c - 2, 0); th.fuel = { item: 'rocket-fuel', n: 100 };
    platRoute(p, ['home', 'belt', 'nowhere'], true); const stops = p.route.join(); const t1 = ST.until(() => !p.at, 40), t2 = ST.until(() => p.at === 'belt', 400), t3 = ST.until(() => !p.at, 40), t4 = ST.until(() => p.at === 'home', 400); platRoute(p, null, false); ST.run(30);
    return [stops === 'home,belt' && ST.close(t1, PLAT.dwell, 0.05) && t2 > 0 && ST.close(t3, PLAT.dwell, 0.05) && t4 > 0 && p.at === 'home' && G.player.w === 'home', `route ${stops} (an unknown stop is dropped): leaves after ${t1.toFixed(0)} s, reaches the belt in ${t2.toFixed(0)} s, waits ${t3.toFixed(0)} s, home again in ${t4.toFixed(0)} s; switched off it stays`];
  } },
  // zero-g work: orbit packs and frame alloy from metal rock, on a platform only
  { name: 'zero-g-recipes', run() {
    ST.yard(); ST.techs('zero-g-works', 'orbital-platforms', 'automation'); const hp = G.planet, w = foundPlatform('home'); const mk = (P, x, y) => { const a = P.place('assembler', x, y, 0); a.recipe = 'orbit-pack-zg'; a.inv = { processor: 5, 'metal-rock': 5 }; return a; };
    const down = mk(hp, ST.X0 + 4, ST.Y0 + 4); ST.power(down); ST.run(20); const st = down.status, made0 = ST.count(down, 'orbit-pack'); ST.colonize('plat-1'); const P = G.planet, c = P.W >> 1, up = mk(P, c + 2, c + 1); P.place('pole', c + 1, c, 0); ST.run(20);
    const made = ST.count(up, 'orbit-pack'), fa = RECIPE['frame-alloy-zg']; const fu = P.place('electric-furnace', c + 2, c - 4, 0); fu.inp = { item: 'metal-rock', n: 4 }; P.place('pole', c + 1, c - 2, 0); const fd = hp.place('electric-furnace', ST.X0 + 10, ST.Y0 + 4, 0); fd.inp = { item: 'metal-rock', n: 4 }; hp.place('pole', ST.X0 + 9, ST.Y0 + 3, 0); ST.run(20); const alloyUp = ST.count(fu, 'frame-alloy'), alloyDown = ST.count(fd, 'frame-alloy'), fst = fd.status;
    return [st === 'needsorbit' && made0 === 0 && made === 10 && fa.space === true && down.inv.processor === 5 && alloyUp >= 2 && alloyDown === 0 && fst === 'needsorbit', `orbit packs from a processor and a metal rock: on the ground the assembler says ${st} and makes ${made0}; on a platform ${made} in 20 s (one batch); frame alloy straight from metal rock: ${alloyUp} on the platform, ${alloyDown} on the ground (${fst})`];
  } },
];
