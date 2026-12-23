// The Kardashev: the space programme. Rocket payloads, launch milestones that
// grow four times each step, cargo routes between planets, and the Dyson sphere.
'use strict';

// launches needed before each Space Age milestone technology can start
const LAUNCH_STEPS = [
  { n: 1, name: 'Survey', text: 'Orbit packs and planet scans' },
  { n: 4, name: 'First colony', text: 'Colony pods' },
  { n: 16, name: 'Orbital yard', text: 'Silos build parts twice as fast' },
  { n: 64, name: 'Interplanetary trade', text: 'Landing pads and cargo routes' },
  { n: 256, name: 'Asteroid mining', text: 'Mining ships strip the belt for alloy' },
  { n: 1024, name: 'Dyson swarm', text: 'Collectors around the sun' },
];
const SPHERE = { collectors: 5000, belt: 5e6, breakTime: 600, breakPower: 40e6 };

function launches() { return (G.stats && G.stats.launches) || 0; }
// parts a rocket takes: reusable stages make each launch cheaper
function partsNeeded() {
  const d = G.tech && G.tech.done;
  return paceParts(d && d['reusable-rockets-3'] ? 10 : d && d['reusable-rockets-2'] ? 25 : d && d['reusable-rockets-1'] ? 50 : ROCKET_PARTS);
}
function siloSpeed() { return G.tech && G.tech.done['orbital-yard'] ? 2 : 1; }
function payloadKind(item) { return item && ITEMS[item] && ITEMS[item].payload; }

// a rocket with no crew: up it goes, and its payload does its job at the top
// the launch plume burns machines near the pad: a silo only launches with this much clear ground around it
const PLUME = 6, PLUME_SAFE = new Set(['belt', 'splitter', 'inserter', 'pole', 'rail', 'road', 'stop', 'pipe', 'chest', 'stairs', 'prop', 'pad', 'silo']);
const PLUME_MSG = `clear the launch area first: no machines within ${PLUME} tiles of the silo, or the plume burns them`;
function plumeBlockers(e) {
  const P = G.layers[-e.z] || G.planet, seen = new Set(), out = [];
  for (let y = e.y - PLUME; y < e.y + e.h + PLUME; y++) for (let x = e.x - PLUME; x < e.x + e.w + PLUME; x++) {
    if (!P.inb(x, y)) continue; const o = P.entAt(x, y);
    if (!o || o === e || seen.has(o)) continue; seen.add(o);
    if (!PLUME_SAFE.has(o.k) || (o.k === 'silo' && o !== e)) out.push(o);
  }
  return out;
}
function launchOrbit(e) {
  if (e.parts < partsNeeded()) return 'the rocket is not built yet';
  if (plumeBlockers(e).length) return PLUME_MSG;
  if (siloHold(e)) return HOLD_MSG;
  if (payloadKind(e.payload) !== 'orbit') return 'load a satellite, collector, mining ship or platform keel first';
  if (e.payload === 'platform-keel' && !starOf(curWorldIdOf(G.layers[-e.z] || G.planet)).home) return 'platforms fly round the Hearth only';
  { const why = megaCheck(e.payload, starOf(curWorldIdOf(G.layers[-e.z] || G.planet)).id); if (why) return why; }
  const item = e.payload; e.payload = null; e.parts = 0;
  liftoff(e, item);
  return '';
}
// cargo rockets: whatever is in the silo's cargo hold flies to a landing pad on the route's planet
function launchCargo(e) {
  if (!e.route || !worldOf(e.route)) return 'set a route to a colonized planet';
  if (isPlat(e.route) && platOf(e.route).at !== curWorldIdOf(G.layers[-e.z] || G.planet)) return `${platName(e.route)} is not over this planet`;
  if (e.parts < partsNeeded()) return 'the rocket is not built yet';
  if (!e.cargo || !Object.keys(e.cargo).length) return 'the cargo hold is empty';
  if (plumeBlockers(e).length) return PLUME_MSG;
  if (siloHold(e)) return HOLD_MSG;
  const items = e.cargo; e.cargo = {}; e.parts = 0; delete e.fillT;
  liftoff(e, null);
  G.shipments.push({ from: curWorldIdOf(G.layers[-e.z] || G.planet), dest: e.route, items, eta: G.time + (isPlat(e.route) ? 8 : 30) });
  return '';
}
function liftoff(e, payload) {
  const P = G.layers[-e.z];
  G.liftoffs.push({ w: curWorldIdOf(P), x: e.x + e.w / 2, y: e.y + e.h / 2, t: 0, payload, silo: e.id });
  if (CLIMATE_W && CLIMATE_W.led && payload) ledAdd(CLIMATE_W, 'L', payload, 1); // an automatic launch: far worlds keep it up while asleep
  climateAdd(worldOf(curWorldIdOf(P)), launchStrain());
  bump(G.stats, 'launches');
  G.events.push({ type: 'liftoff', payload, n: launches() });
  const step = LAUNCH_STEPS.find(s => s.n === launches()); if (step) G.events.push({ type: 'milestone-launch', step });
}
function tickProgram() {
  // rockets in the sky; at 4 seconds the payload is in orbit
  for (const l of G.liftoffs) {
    l.t += TICK;
    if (l.t >= 4 && !l.done) {
      l.done = true;
      if (l.payload === 'survey-satellite') {
        G.sats++; if (G.play) reboost();
        const w = worldOf(l.w), s = w && w.layers[0].ents.get(l.silo);
        if (s) invAdd(s.store || (s.store = {}), 'orbit-pack', 1000); else invAdd(G.inv, 'orbit-pack', 1000);
        G.events.push({ type: 'satellite' });
      } else if (l.payload === 'dyson-collector') {
        // a collector joins the swarm of the star its silo stands under
        const st = starOf(l.w);
        if (!st.home) { G.galaxy.spheres[st.id] = (G.galaxy.spheres[st.id] || 0) + 1; G.events.push({ type: 'collector', n: G.galaxy.spheres[st.id], star: st.id }); }
        else { G.dyson.swarm++; G.events.push({ type: 'collector', n: G.dyson.swarm }); }
      }
      else if (l.payload === 'platform-keel') foundPlatform(l.w);
      else if (megaArrive(l.payload, l.w)) { /* a megaproject segment (megaprojects.js) */ }
      else if (l.payload === 'mining-ship') { G.dyson.ships = (G.dyson.ships || 0) + 1; G.events.push({ type: 'miner', n: G.dyson.ships }); }
    }
  }
  if (G.liftoffs.some(l => l.t > 6)) G.liftoffs = G.liftoffs.filter(l => l.t <= 6);
  // cargo arrives at landing pads; it waits in orbit if there is no room
  for (const s of G.shipments) {
    if (G.time < s.eta) continue;
    const w = worldOf(s.dest); if (!w) { s.lost = true; continue; }
    if (G.play) supplyArrives(s);
    const pads = [...w.layers[0].ents.values()].filter(e => e.k === 'pad' || (w.plat && e.type === 'platform-helm'));
    for (const k in s.items) for (const p of pads) { while (s.items[k] > 0 && (stacks(p.inv) < BUILD[p.type].slots || (p.inv[k] || 0) % ITEMS[k].stack)) { invAdd(p.inv, k); s.items[k]--; } if (!s.items[k]) { delete s.items[k]; break; } }
    if (!Object.keys(s.items).length) { s.done = true; bump(G.stats, 'deliveries'); G.events.push({ type: 'delivery', dest: s.dest }); }
  }
  if (G.shipments.some(s => s.done || s.lost)) G.shipments = G.shipments.filter(s => !s.done && !s.lost);
  // mining ships strip the asteroid belt and send alloy ore home to the landing pads of the home planet
  const ships = G.dyson.ships || 0;
  if (ships && G.dyson.asteroids < SPHERE.belt) {
    G.dyson.acc = (G.dyson.acc || 0) + ships * 4 * TICK; // ore a second per ship
    if (G.dyson.acc >= 100) {
      const n = Math.min(Math.floor(G.dyson.acc), SPHERE.belt - G.dyson.asteroids); G.dyson.acc -= n;
      G.dyson.asteroids += n;
      // ore already waiting in orbit for room on a pad takes the new load too: one shipment, not one more every few seconds for ever
      const wait = G.shipments.find(s => s.from === 'belt' && s.dest === 'home' && G.time >= s.eta && !s.done && !s.lost);
      if (wait) wait.items['asteroid-ore'] = (wait.items['asteroid-ore'] || 0) + n;
      else G.shipments.push({ from: 'belt', dest: 'home', items: { 'asteroid-ore': n }, eta: G.time + 5 });
    }
  }
  // a finished sphere ends the Solar System Age
  const gi = AGES.findIndex(a => a.id === 'galactic');
  if (G.age < gi && sphereDone() >= 1) { G.age = gi; G.events.push({ type: 'age', id: 'galactic' }); }
  // planet breakers take a world apart
  for (const w of G.worlds) for (const e of w.layers[0].ents.values()) if (e.k === 'breaker' && e.done && !w.gone) dismantle(w);
}
function dismantle(w) {
  if (w.id === 'home') return;
  w.gone = true;
  G.dyson.planets.push(w.id);
  if (G.player.w === w.id) { // the engineer rides the last shuttle home
    const h = worldOf('home'); G.player.w = 'home'; G.player.z = 0; G.layers = h.layers; G.planet = h.layers[0];
    if (h.dock) { G.player.x = h.dock.x; G.player.y = h.dock.y; }
  }
  G.worlds = G.worlds.filter(q => q !== w);
  rebuildAll();
  const haul = salvageOf(w.id); if (haul) G.shipments.push({ from: w.id, dest: 'home', items: haul, eta: G.time + 30 });
  G.events.push({ type: 'dismantled', id: w.id });
}
// how much of the sphere stands: swarm 30%, the belt 30%, the planets 40%
function sphereDone() {
  const d = G.dyson; if (!d) return 0;
  return Math.min(1, d.swarm / SPHERE.collectors) * 0.3 + Math.min(1, d.asteroids / SPHERE.belt) * 0.3 + Math.min(1, d.planets.length / 4) * 0.4;
}
// power the sphere catches: counted on the Kardashev scale; receivers bring a sliver of it down to the factory
const SUN_W = 3.8e26;
// the first collectors catch a sliver; the last shells close in on the whole star
function sphereWatts() { return Math.pow(sphereDone(), 6) * SUN_W * starLight('home') + galaxyWatts() + megaWatts(); }
function beamPerReceiver() { return Math.min(500e6, (G.dyson ? G.dyson.swarm : 0) * 5e6) * starLight('home'); }
