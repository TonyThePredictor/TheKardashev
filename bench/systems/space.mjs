/* global setShortcut, G, ST, BUILD, ITEMS, N, E, S, W, PLANET, TECHS, TECH, SPHERE, FLIGHT, COLONY_KIT, CLIMATE, ROCKET_PARTS, LAUNCH_STEPS, curWorld, worldOf, launchOrbit, launchCargo, launchRocket, launchCheck, travel, travelCheck, partsNeeded, plumeBlockers, techAvailable, sphereDone, sphereWatts, beamPerReceiver, dismantle, launches, rivalOf, popOf, colonized */
// The space programme: building rockets, satellites, colonies and travel, cargo routes, the asteroid belt, and the Dyson sphere.
export const SPACE = [
  // a silo turns one of each rocket part into a stage every 3 s on 600 kW; 100 stages make a rocket, fewer with reusable stages, twice as fast with the orbital yard
  { name: 'silo-builds-a-rocket', run() {
    ST.yard(); const w = curWorld(); ST.techs('rocket-silo'); const s = ST.put('rocket-silo', 10, 8, 0, { inv: { 'low-density-structure': 300, 'rocket-fuel': 300, 'rocket-control-unit': 300 }, parts: 0 }); ST.power(s);
    ST.run(30.1); const ten = s.parts, draw = w.nets.get(s.net).demand; const t = ST.until(() => s.parts >= 100, 300), st = (ST.run(1), s.status), used = 300 - s.inv['rocket-fuel'], ready = ST.events('rocketready').length; ST.run(20); const stop = s.parts;
    const need = [partsNeeded()]; for (const k of ['reusable-rockets-1', 'reusable-rockets-2', 'reusable-rockets-3']) { ST.techs(k); need.push(partsNeeded()); }
    s.parts = 0; ST.techs('orbital-yard'); ST.run(30.1); const fast = s.parts;
    return [ten === 10 && ST.close(draw, 600e3, 0.01) && ST.close(30 + t, 300, 0.01) && st === 'nopayload' && used === 100 && ready === 1 && stop === 100 && need.join() === '100,50,25,10' && fast === 10, `10 stages in 30 s on ${draw / 1e3} kW, the rocket (100) after ${(30 + t).toFixed(0)} s, then it waits (${st}) having used ${used} of each part; stages needed with reusable rockets 0 to 3: ${need.join(', ')}; with the orbital yard a 10-stage rocket in ${fast === 10 ? 'under 30' : 'over 30'} s`];
  } },
  // a survey satellite: up in 4 s, 1,000 orbit packs land in the silo's store, and an inserter takes them out
  { name: 'satellite', run() {
    ST.yard(); const w = curWorld(); ST.techs('rocket-silo'); const s = ST.put('rocket-silo', 10, 8, 0, { parts: 99, payload: 'survey-satellite' }); ST.put('inserter', 15, 10, E); const c = ST.put('chest', 16, 10); ST.power(s, ST.at(15, 10));
    const early = launchOrbit(s); s.parts = 100; s.payload = null; const empty = launchOrbit(s); s.payload = 'survey-satellite'; const c0 = w.emit || 0, ok = launchOrbit(s); const smoke = (w.emit || 0) - c0;
    ST.run(3.9); const before = G.sats; ST.run(0.2); const packs = ((s.store || {})['orbit-pack'] || 0) + (c.inv['orbit-pack'] || 0) + (ST.at(15, 10).hand ? 1 : 0), ev = ST.events('liftoff')[0] || {}; ST.run(60);
    return [!!early && !!empty && ok === '' && before === 0 && G.sats === 1 && packs === 1000 && s.parts === 0 && s.payload === null && launches() === 1 && ev.n === 1 && ST.close(smoke, CLIMATE.launch, 0.001) && c.inv['orbit-pack'] > 20 && ST.events('milestone-launch').length === 1,
      `99 stages: "${early}"; no payload: "${empty}"; launched: in orbit after 4 s, ${packs} orbit packs in the silo, ${c.inv['orbit-pack']} taken out by an inserter in a minute; the launch added ${smoke} climate damage; launch milestone 1 reached`];
  } },
  // the plume: no machine within 6 tiles of the pad, belts and chests are fine; and no launch in a lightning storm or super-storm
  { name: 'plume-and-weather-hold', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo'); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, payload: 'survey-satellite' }); ST.put('chest', 13, 12); ST.put('belt', 12, 12, N); const a = ST.put('assembler', 21, 12); ST.power(s); ST.run(2);
    const st = s.status, no = launchOrbit(s), n = plumeBlockers(s).length; ST.P.remove(a); const far = ST.put('assembler', 25, 12); ST.run(2); const st2 = s.status;
    ST.storm('lightning'); const hold = launchOrbit(s); curWorld().wx.cur = null; ST.storm('dust'); const dust = launchOrbit(s);
    return [st === 'plume' && /clear the launch area/.test(no) && n === 1 && st2 === 'ready' && !!hold && dust === '', `an assembler 2 tiles from the pad: ${st}, "${no}"; moved 6 tiles off: ${st2}; in a lightning storm: "${hold}"; in a dust storm it flies`];
  } },
  // the Space Age ladder: each step needs four times the launches of the one before
  { name: 'launch-ladder', run() {
    const gated = TECHS.filter(t => t.launches), bad = []; G.age = 8;
    for (const t of gated) { for (const o of TECHS) if (!o.repeat) G.tech.done[o.id] = true; delete G.tech.done[t.id]; if (t.excl) delete G.tech.done[t.excl]; G.stats.launches = t.launches - 1; const no = techAvailable(t); G.stats.launches = t.launches; if (no || !techAvailable(t)) bad.push(t.id); }
    const steps = LAUNCH_STEPS.map(s => s.n).join(), ns = [...new Set(gated.map(t => t.launches))].sort((a, b) => a - b).join();
    return [steps === '1,4,16,64,256,1024' && !bad.length && gated.length >= 20, `steps at ${steps} launches; ${gated.length} researches wait on launches (at ${ns}), each closed one launch short and open at its number${bad.length ? '; wrong: ' + bad.join() : ''}`];
  } },
  // a colony: pod, research and 20 colonists; the engineer rides along, a hub with the starter kit lands, home keeps working, and a shuttle flies back
  { name: 'colony-and-travel', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo', 'automation'); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, payload: 'survey-satellite' }); const a = ST.put('assembler', 30, 4, 0, { recipe: 'iron-gear', inv: { 'iron-plate': 100 } }); ST.power(s, a);
    const h = ST.put('row-houses', 30, 20, 0, { pop: 24, inv: { bread: 400 } }); const m1 = launchRocket(s, 'velm'); s.payload = 'colony-pod'; const m2 = launchRocket(s, 'velm'); ST.techs('colonization'); h.pop = 19; const m3 = launchRocket(s, 'velm'); h.pop = 24;
    const m4 = launchRocket(s, 'home'), m5 = launchRocket(s, 'nowhere'), far = travelCheck('velm'); const ok = launchRocket(s, 'velm'), pop = h.pop, busy = launchCheck(s, 'gorr');
    ST.run(FLIGHT.arrive + 0.1); const on = G.player.w; ST.run(FLIGHT.land - FLIGHT.arrive); const w = worldOf('velm'), P = w.layers[0], hub = [...P.ents.values()].find(e => e.k === 'hub');
    const kit = Object.keys(COLONY_KIT).every(k => (hub.inv[k] || 0) >= COLONY_KIT[k]), bread = hub.inv.bread, g0 = ST.count(a, 'iron-gear'); ST.run(1); const hp = hub.pop; ST.run(29); const g1 = ST.count(a, 'iron-gear'), rv = !!rivalOf('velm');
    const again = launchCheck(s, 'velm'); G.player.z = 0; const back = travel('home'); ST.run(FLIGHT.land); const home = G.player.w, again2 = travel('home');
    return [!!m1 && !!m2 && !!m3 && /already/.test(m4) && m5 === 'unknown planet' && /no colony/.test(far) && ok === '' && ST.close(pop, 4, 0.01) && /in flight/.test(busy) && on === 'velm' && hub && kit && bread === 60 && g1 > g0 && hp >= 20 && hp < 20.5 && rv && G.stats.colonies === 1 && ST.events('colony').length === 1 && back === '' && home === 'home' && /already there/.test(again2) && colonized('velm'),
      `refusals in turn: "${m1}" / "${m2}" / "${m3}" / "${m4}"; launched: 20 of 24 people left with the pod; on Velm after ${FLIGHT.arrive} s, a hub with the full kit (${bread} bread) and ${hp.toFixed(0)} colonists; home made ${g1 - g0} gears meanwhile; a rival lives on Velm too: ${rv}; the shuttle home: "${back}" and the engineer stands on ${home}`];
  } },
  // cargo: what is in the hold flies to a landing pad on the route's planet in 30 s; with no room it waits in orbit; auto-launch repeats
  { name: 'cargo-route', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo', 'colonization', 'interplanetary-trade'); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, cargo: { 'iron-plate': 500, 'circuit': 200 } }); ST.power(s);
    const no = launchCargo(s); s.route = 'velm'; const noWorld = launchCargo(s); const h = ST.put('row-houses', 30, 20, 0, { pop: 24 }); s.payload = 'colony-pod'; launchRocket(s, 'velm'); ST.run(FLIGHT.land + 1); G.player.z = 0; travel('home'); ST.run(FLIGHT.land + 1);
    s.parts = 100; s.cargo = { 'iron-plate': 500, 'circuit': 200 }; const ok = launchCargo(s), ship = G.shipments[0] || {}; ST.run(40); const waiting = G.shipments.length, velm = worldOf('velm'), VP = velm.layers[0];
    ST.ground(velm.land.x + 6, velm.land.y - 2, 5, 5, VP); const pad = VP.place('landing-pad', velm.land.x + 7, velm.land.y - 1, 0); ST.run(2); const got = { ...pad.inv }, done = ST.events('delivery').length, empty = launchCargo(s);
    return [!!no && !!noWorld && ok === '' && ST.close(ship.eta - G.time + 42, 30, 0.05) && waiting === 1 && got['iron-plate'] === 500 && got.circuit === 200 && done === 1 && G.shipments.length === 0 && !!empty && G.stats.deliveries === 1,
      `no route: "${no}"; launched: lands in 30 s; with no pad on Velm it waits in orbit (${waiting} shipment); a pad built: ${got['iron-plate']} plates and ${got.circuit} circuits land at once; an empty hold: "${empty}"`];
  } },
  // collectors join the swarm, each beams 5 MW to every receiver (up to 500 MW); mining ships send 4 ore a second each to the home pads
  { name: 'swarm-and-belt', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo', 'dyson-swarm', 'asteroid-mining', 'interplanetary-trade'); const w = curWorld(); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, payload: 'dyson-collector' }); ST.power(s);
    launchOrbit(s); ST.run(4.1); const swarm = G.dyson.swarm, beam = beamPerReceiver(); const rc = ST.put('beam-receiver', 30, 22); ST.put('pole', 33, 23); ST.put('lab', 34, 22); ST.run(1); const cap = w.nets.get(rc.net).cap; G.dyson.swarm = 200; const top = beamPerReceiver(); G.dyson.swarm = 1;
    s.parts = 100; s.payload = 'mining-ship'; launchOrbit(s); ST.run(4.1); const ships = G.dyson.ships; const pad = ST.put('landing-pad', 30, 12); ST.run(106); const ore = pad.inv['asteroid-ore'], belt = G.dyson.asteroids;
    return [swarm === 1 && beam === 5e6 && ST.close(cap, 5e6, 0.01) && top === 500e6 && ships === 1 && ore === 400 && belt === 400 && ST.close(sphereDone(), 0.3 / 5000 + 0.3 * 400 / 5e6, 0.001), `one collector: ${beam / 1e6} MW a receiver (the receiver's network has ${cap / 1e6} MW); 200 collectors: ${top / 1e6} MW (the cap); one mining ship: ${ore} ore on the home pad in 106 s (4 a second, in loads of 100); the sphere stands at ${(sphereDone() * 100).toFixed(4)}%`];
  } },
  // ore from the belt with no pad to land on waits in orbit as one growing shipment, not thousands
  { name: 'belt-ore-waits-in-orbit', run() {
    ST.yard({ w: 40, h: 30 }); G.dyson.ships = 100; ST.run(600); const n = G.shipments.length, ore = G.shipments.reduce((s, x) => s + (x.items['asteroid-ore'] || 0), 0); const pad = ST.put('landing-pad', 30, 20); ST.run(30);
    return [n <= 22 && ST.close(ore, 240000, 0.01) && pad.inv['asteroid-ore'] === 60 * ITEMS['asteroid-ore'].stack, `100 ships, ten minutes, no pad: ${n} shipments on the way or in orbit (20 in flight, one waiting) holding ${ore} ore; a pad built: it fills to ${pad.inv['asteroid-ore']} and the rest still waits (${G.shipments.length})`];
  } },
  // a planet breaker takes a colonized world apart in 10 minutes at 40 MW: the world is gone for good, with everything on it, and counts a tenth of the sphere
  { name: 'planet-breaker', run() {
    ST.yard({ w: 40, h: 30 }); ST.techs('rocket-silo', 'colonization', 'planet-breaking'); const s = ST.put('rocket-silo', 14, 12, 0, { parts: 100, payload: 'colony-pod', route: 'velm' }); ST.power(s); ST.put('row-houses', 30, 20, 0, { pop: 24 }); launchRocket(s, 'velm'); ST.run(FLIGHT.land + 1);
    const w = curWorld(), P = G.planet, L = w.land; ST.ground(L.x - 14, L.y - 10, 12, 20, P); const rc = P.place('fusion-reactor', L.x - 13, L.y - 9, 0); rc.fuel = { item: 'fusion-cell', n: 1000 }; P.place('pole', L.x - 9, L.y - 7, 0); const b = P.place('planet-breaker', L.x - 9, L.y - 3, 0); P.place('pole', L.x - 7, L.y - 4, 0);
    ST.run(2); const draw = w.nets.get(b.net).demand, fast = b.status, hc0 = worldOf('home').emit || 0; ST.run(60); const p1 = b.prog, debris = (worldOf('home').emit || 0) - hc0; ST.techs('shielded-breaking'); setShortcut('planet-breaking', false); ST.run(1); const hc1 = worldOf('home').emit || 0, p2 = b.prog; ST.run(60); const slow = b.status, p3 = b.prog - p2, clean = (worldOf('home').emit || 0) - hc1; setShortcut('planet-breaking', true); const hb = ST.put('planet-breaker', 30, 4); ST.power(hb); s.parts = 100; G.shipments.push({ from: 'home', dest: 'velm', items: { coal: 10 }, eta: G.time + 5 }); G.units.push({ id: 999, w: 'velm', side: 'you', kind: 'militia', x: L.x, y: L.y, hp: 40, dmg: 5, cd: 0, z: 0 });
    const t = ST.until(() => { for (const k in G.rivals) G.rivals[k].hold = true; for (const q of G.worlds) { q.climate = 0; if (q.wx) q.wx.cur = null; } return ST.events('dismantled').length > 0; }, 700), hs = hb.status, hp = hb.prog || 0; ST.run(5); const here = G.player.w, rv = G.rivals.velm && G.rivals.velm.state, again = launchCheck(s, 'velm'), tr = travelCheck('velm');
    return [ST.close(draw, 40e6, 0.01) && fast === 'working' && ST.close(p1, 62 / 600, 0.01) && debris > 0 && slow === 'shieldbreak' && ST.close(p3, 60 / 1200, 0.01) && clean === 0 && t > 0 && ST.close(b.prog || 1, 1, 0.01) && hs === 'home' && hp === 0 && here === 'home' && !worldOf('velm') && G.dyson.planets.join() === 'velm' && ST.close(sphereDone(), 0.1, 0.001) && rv === 'gone' && !G.shipments.length && !G.units.length && /taken apart|colony pod|not built/.test(again) && !!tr,
      `the breaker draws ${draw / 1e6} MW; flat out it takes 10 minutes (${(p1 * 100).toFixed(1)}% after 62 s) and its debris adds ${debris.toFixed(3)} climate damage a minute on every world, home too; shielded 20 minutes and none (${(p3 * 100).toFixed(1)}% a minute); a breaker on the home world does nothing (${hs}); Velm is gone, the engineer is back on ${here}, its rival is ${rv}, cargo bound for it is written off; the sphere stands at ${(sphereDone() * 100).toFixed(0)}%; flying there: "${tr}"`];
  } },
  // the sphere: 30% swarm (5,000 collectors), 30% belt, 40% four planets; complete, it opens the Galactic Age
  { name: 'sphere-completes', run() {
    ST.tick(2); const a0 = G.age; G.dyson.swarm = 5000; const a = sphereDone(); G.dyson.asteroids = SPHERE.belt; const b = sphereDone(); G.dyson.planets = ['velm', 'gorr', 'ashen']; ST.run(1); const c = sphereDone(), age1 = G.age; G.dyson.planets.push('nix'); ST.run(1);
    const ev = ST.events('age').map(e => e.id).join(), watts = sphereWatts(); G.dyson.ships = 5; G.shipments = []; ST.run(60);
    return [ST.close(a, 0.3, 1e-6) && ST.close(b, 0.6, 1e-6) && ST.close(c, 0.9, 1e-6) && age1 === a0 && sphereDone() === 1 && ev === 'galactic' && watts >= 3.8e26 && G.shipments.length === 0, `swarm alone ${a * 100}%, with the belt ${b * 100}%, with three planets ${c * 100}%; the fourth closes it: the ${ev} age, ${watts.toExponential(2)} W caught; mining ships stop when the belt is spent`];
  } },
];
