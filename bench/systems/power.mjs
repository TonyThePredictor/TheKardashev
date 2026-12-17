/* global G, ST, BUILD, ITEMS, N, E, S, W, sunlight, DAY, powerTrouble, TICK, rebuildAll, boilerOut, curWorld */
// Power: steam, solar, batteries, poles and what a network does when it runs short.
export const POWER = [
  // pump > boiler > engine > pole > assembler: the first power plant
  { name: 'steam-chain', run() {
    ST.yard({ power: false });
    ST.put('offshore-pump', 0, 0, W); const bo = ST.put('boiler', 1, 0), en = ST.put('steam-engine', 3, 0); ST.put('pole', 5, 1);
    const a = ST.put('assembler', 6, 0, 0, { recipe: 'iron-gear' }); a.inv['iron-plate'] = 40; bo.fuel = { item: 'coal', n: 10 };
    ST.run(30); const net = curWorld().nets.get(a.net);
    return [a.out && a.out.n >= 7 && en.status === 'working' && bo.status === 'working' && net.cap === 0.9e6, `gears ${a.out ? a.out.n : 0}, engine ${en.status}, boiler ${bo.status}, network ${net ? net.cap / 1e3 : '?'} kW of 900`];
  } },
  // one boiler makes steam for two engines (1.8 MW); a third engine adds nothing
  { name: 'boiler-two-engines', run() {
    ST.yard({ power: false });
    ST.put('offshore-pump', 0, 0, W); const bo = ST.put('boiler', 1, 0); bo.fuel = { item: 'coal', n: 50 };
    ST.put('steam-engine', 3, 0); ST.put('steam-engine', 5, 0); ST.put('pole', 5, 3); const lab = ST.put('lab', 7, 2);
    ST.run(1); const two = curWorld().nets.get(lab.net).cap;
    ST.put('steam-engine', 1, 2); ST.put('pole', 0, 3); ST.run(1); const three = curWorld().nets.get(lab.net).cap;
    return [two === 1.8e6 && three === 1.8e6 && bo.engines.length === 3, `two engines ${two / 1e6} MW, three engines ${three / 1e6} MW (a boiler gives 1.8); engines on the boiler: ${bo.engines.length}`];
  } },
  // a boiler with no water, then no fuel, says so and gives nothing
  { name: 'boiler-dry-and-cold', run() {
    ST.yard({ power: false });
    const bo = ST.put('boiler', 1, 0), en = ST.put('steam-engine', 3, 0); ST.put('pole', 5, 1); const a = ST.put('assembler', 6, 0, 0, { recipe: 'iron-gear' }); a.inv['iron-plate'] = 10;
    bo.fuel = { item: 'coal', n: 5 }; ST.run(5); const s1 = bo.status, a1 = a.status, t1 = powerTrouble().map(t => t.why).join(' / ');
    ST.put('offshore-pump', 0, 0, W); bo.fuel = null; bo.energy = 0; ST.run(5); const s2 = bo.status, t2 = powerTrouble().map(t => t.why).join(' / ');
    return [s1 === 'nowater' && a1 === 'nopower' && /no water/.test(t1) && s2 === 'nofuel' && /no fuel/.test(t2) && !a.out, `no pump: boiler ${s1}, assembler ${a1}, "${t1}"; no coal: boiler ${s2}, "${t2}"`];
  } },
  // coal burnt matches the energy the machines drew; an idle network burns none
  { name: 'fuel-follows-load', run() {
    ST.yard({ power: false });
    ST.put('offshore-pump', 0, 0, W); const bo = ST.put('boiler', 1, 0); ST.put('steam-engine', 3, 0); ST.put('pole', 5, 1);
    const labs = [ST.put('lab', 6, 0), ST.put('lab', 6, 3)]; bo.fuel = { item: 'coal', n: 50 };
    ST.run(120); const idleBurnt = 50 - bo.fuel.n;
    // two electric furnaces smelting flat out: 2 x 180 kW for 200 s = 72 MJ = 18 coal
    G.tech.done['electric-smelting'] = true; const fs = [ST.put('electric-furnace', 10, 0), ST.put('electric-furnace', 10, 4)]; for (const f of fs) f.inp = { item: 'iron-ore', n: 50 };
    ST.put('pole', 9, 3); ST.run(1); const before = bo.fuel.n * 4e6 + bo.energy; let drawn = 0;
    for (let i = 0; i < 200 * 60; i++) { for (const f of fs) { f.inp.n = 50; if (f.out && f.out.n > 50) f.out.n = 1; } ST.tick(); drawn += G.power.now * TICK; }
    const burnt = before - (bo.fuel.n * 4e6 + bo.energy);
    return [idleBurnt <= 1 && ST.close(burnt, drawn, 0.02) && ST.close(drawn, 72e6, 0.03), `idle labs burnt ${idleBurnt} coal in 2 min; then two furnaces drew ${(drawn / 1e6).toFixed(1)} MJ (72 expected) and the boiler burnt ${(burnt / 1e6).toFixed(1)} MJ; labs ${labs[0].status}`];
  } },
  // more machines than power: everything slows by the same share, nothing stops
  { name: 'brownout-slows', run() {
    const mk = (n) => { ST.fresh(); ST.yard({ power: false }); G.tech.done['electric-smelting'] = true; ST.put('offshore-pump', 0, 0, W); ST.put('boiler', 1, 0).fuel = { item: 'coal', n: 50 }; ST.put('steam-engine', 3, 0); ST.put('pole', 5, 3);
      const fs = []; for (let i = 0; i < n; i++) { const f = ST.put('electric-furnace', 6 + i * 3, 0); f.inp = { item: 'iron-ore', n: 50 }; fs.push(f); ST.put('pole', 7 + i * 3, 3); }
      ST.run(60); return { made: fs.reduce((s, f) => s + (f.out ? f.out.n : 0), 0), sat: curWorld().nets.get(fs[0].net).sat, un: fs.filter(f => f.net < 0).length }; };
    const a = mk(5), b = mk(10); // 5 x 180 kW = 900 kW: all of it; 10 = 1.8 MW on a 900 kW engine: half speed
    return [!a.un && !b.un && a.sat === 1 && ST.close(b.sat, 0.5, 0.01) && ST.close(b.made / 10, a.made / 5 / 2, 0.12), `5 furnaces: ${a.made} plates at ${a.sat}; 10 furnaces: ${b.made} plates at ${b.sat.toFixed(2)} (unpowered ${a.un}/${b.un})`];
  } },
  // poles link up to 7.5 tiles apart and feed machines within 2 tiles
  { name: 'pole-reach', run() {
    ST.yard({ power: false });
    const p1 = ST.put('pole', 3, 3), p2 = ST.put('pole', 10, 3), p3 = ST.put('pole', 18, 3); // 7 apart links, 8 does not
    const near = ST.put('inserter', 12, 5), far = ST.put('inserter', 13, 5), lone = ST.put('inserter', 20, 3);
    rebuildAll();
    return [p1.net === p2.net && p2.net !== p3.net && near.net === p2.net && far.net === -1 && lone.net === p3.net, `7 apart ${p1.net === p2.net ? 'linked' : 'apart'}, 8 apart ${p2.net === p3.net ? 'linked' : 'apart'}; 2 tiles off ${near.net >= 0 ? 'fed' : 'unfed'}, 3 tiles off ${far.net >= 0 ? 'fed' : 'unfed'}`];
  } },
  // a machine no pole reaches says so, and the power report names it
  { name: 'no-pole-named', run() {
    ST.yard(); const a = ST.put('assembler', 10, 10, 0, { recipe: 'iron-gear' }); a.inv['iron-plate'] = 10; ST.run(2);
    const t = powerTrouble().find(t => t.unlinked);
    return [a.status === 'nopower' && !!t && /no power pole reaches/.test(t.why) && t.why.includes(`${a.x},${a.y}`), `assembler ${a.status}; report: ${t ? t.why : 'nothing'}`];
  } },
  // two networks side by side do not share power until a pole joins them
  { name: 'networks-join', run() {
    ST.yard(); ST.put('pole', 20, 12); const a = ST.put('assembler', 21, 12, 0, { recipe: 'iron-gear' }); a.inv['iron-plate'] = 100;
    ST.run(5); const before = a.status; ST.put('pole', 20, 7); ST.put('pole', 20, 2); ST.run(5);
    return [before === 'nopower' && a.status === 'working', `island network: ${before}; after a pole line: ${a.status}`];
  } },
  // solar: full by day, nothing in the dark, and the day is 7 minutes long
  { name: 'solar-day-night', run() {
    ST.yard({ power: false }); G.tech.done['solar-energy'] = true;
    const s = ST.put('solar-panel', 0, 0); ST.put('pole', 3, 1); const lab = ST.put('lab', 4, 0);
    ST.run(1); const noon = curWorld().nets.get(s.net).cap; ST.run(DAY / 2 - 1); const night = curWorld().nets.get(s.net).cap; ST.run(DAY / 2); const next = curWorld().nets.get(s.net).cap;
    return [ST.close(noon, 60e3, 0.01) && night === 0 && ST.close(next, 60e3, 0.01) && sunlight(0) === 1 && sunlight(DAY / 2) === 0 && lab.net === s.net, `noon ${noon / 1e3} kW, midnight ${night / 1e3} kW, next noon ${(next / 1e3).toFixed(1)} kW`];
  } },
  // a battery bank soaks up spare power (300 kW at most, 5 MJ) and gives it back when supply falls short
  { name: 'battery-cycle', run() {
    ST.yard(); G.tech.done['battery-banks'] = true;
    const b = ST.put('battery-bank', 4, 3); ST.pole(3, 2); ST.run(10); const c10 = b.charge; ST.run(20); const full = b.charge;
    // cut the reactor off: the bank alone runs an assembler (75 kW) for 5 MJ / 75 kW = 66 s
    ST.P.remove(ST.reactor); const a = ST.put('assembler', 6, 0, 0, { recipe: 'iron-gear' }); a.inv['iron-plate'] = 400;
    const ran = ST.until(() => a.status === 'nopower' && b.charge < 1, 200);
    return [ST.close(c10, 3e6, 0.02) && full === 5e6 && ran > 60 && ran < 72 && b.charge >= 0, `10 s charged ${(c10 / 1e6).toFixed(2)} MJ (300 kW), full at ${(full / 1e6)} MJ, then ran an assembler ${ran.toFixed(0)} s (66 expected)`];
  } },
  // solar by day, banks by night: the assembler never stops
  { name: 'battery-night', run() {
    ST.yard({ power: false }); G.tech.done['battery-banks'] = true; G.tech.done['solar-energy'] = true;
    for (let i = 0; i < 4; i++) ST.put('solar-panel', i * 3, 0); ST.put('pole', 5, 3); ST.put('pole', 11, 3);
    const bs = [0, 2, 4, 6].map(x => ST.put('battery-bank', x, 4)); ST.put('pole', 2, 6); ST.put('pole', 6, 6); const a = ST.put('assembler', 8, 4, 0, { recipe: 'iron-gear' }); a.inv['iron-plate'] = 4000;
    const hold = () => { a.inv['iron-plate'] = 4000; if (a.out) a.out.n = 0; };
    for (let i = 0; i < DAY * 60; i++) { ST.tick(); hold(); }
    let on = 0, tot = 0, lo = 1e9; for (let i = 0; i < DAY * 60; i++) { ST.tick(); hold(); if (sunlight() === 0) { tot++; if (a.status === 'working' && curWorld().nets.get(a.net).sat === 1) on++; } lo = Math.min(lo, ...bs.map(x => x.charge)); }
    return [bs.every(b => b.net >= 0) && on === tot && tot > 0 && lo >= 0 && bs.every(x => x.charge <= 5e6), `through the dark the assembler ran at full power ${(on / tot * 100).toFixed(0)}% of the time on four banks; lowest charge ${(lo / 1e6).toFixed(2)} MJ`];
  } },
  // a water wheel turns on the shore: steady power, no fuel
  { name: 'water-wheel', run() {
    ST.yard({ power: false }); G.tech.done['water-wheels'] = true;
    const P = ST.P; P.tile[P.idx(ST.X0 + 2, ST.Y0 - 1)] = 3; P.tile[P.idx(ST.X0 + 3, ST.Y0 - 1)] = 3;
    const ok = P.canPlace('water-wheel', ST.X0 + 2, ST.Y0, N), inland = P.canPlace('water-wheel', ST.X0 + 2, ST.Y0 + 6, N);
    const w = ST.put('water-wheel', 2, 0, N); ST.put('pole', 2 + w.w, 1); const a = ST.put('assembler', 3 + w.w, 0, 0, { recipe: 'iron-gear' }); a.inv['iron-plate'] = 20;
    ST.run(10); const cap = curWorld().nets.get(a.net) ? curWorld().nets.get(a.net).cap : 0;
    return [ok && !inland && cap === BUILD['water-wheel'].out && a.status === 'working', `fits on the shore ${ok}, inland ${inland}; gives ${cap / 1e3} kW of ${BUILD['water-wheel'].out / 1e3}; assembler ${a.status}`];
  } },
  // the power figures the HUD shows add up: now = min(demand, supply) summed over networks
  { name: 'power-readout', run() {
    ST.yard(); const a = ST.put('assembler', 3, 3, 0, { recipe: 'iron-gear' }); a.inv['iron-plate'] = 100; ST.power(a); ST.run(5);
    const p = G.power;
    return [ST.close(p.now, 75e3, 0.05) && p.demand >= p.now && p.cap >= p.now && p.peak > 0 && p.peak <= p.cap, `now ${(p.now / 1e3).toFixed(1)} kW, demand ${(p.demand / 1e3).toFixed(1)}, supply ${(p.cap / 1e6).toFixed(1)} MW, peak ${(p.peak / 1e3).toFixed(1)} kW`];
  } },
  // putting buildings down and taking them up rebuilds the networks: the machines must not miss power for it
  { name: 'building-does-not-cut-power', run() {
    const go = busy => { ST.fresh(); ST.yard({ w: 30, h: 14 }); ST.techs('automation'); const a = ST.put('assembler', 4, 4, 0, { recipe: 'iron-gear', inv: { 'iron-plate': 90 } }); ST.power(a); ST.run(2);
      for (let i = 0; i < 1200; i++) { if (busy && i % 2 === 0) ST.put(busy, 3, -1); else if (busy) ST.P.remove(ST.at(3, -1)); ST.tick(1); } return a.out ? a.out.n : 0; };
    const calm = go(null), chest = go('chest'), lab = go('lab');
    return [calm > 15 && chest === calm && lab === calm, `20 s of gears: ${calm} left alone, ${chest} while a chest is put down and taken up every other tick, ${lab} while a lab is`];
  } },
];
