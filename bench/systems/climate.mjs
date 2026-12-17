/* global G, ST, BUILD, ITEMS, N, E, S, W, CLIMATE, STORMS, ECO, startStorm, endStorm, curWorld, climateAdd, stormDestroy, setShortcut, shortcutOn, boilerOut, launchHold, floodFactor, ecoState, pickStorm, keys, ORE_ID, handInsert, T_DRY, T_GRASS, rebuildAll, useStairs, pickUp, meltdown, DAY, accepts, treeCount */
// Climate and weather: smoke, the four storms and the defences, shortcuts and their price, land care, and reactors.
export const CLIMATE_CASES = [
  // every joule burnt is tallied as your smoke; forests and time soak up a small fire for good
  { name: 'smoke-is-counted', run() {
    ST.yard({ power: false }); const w = curWorld(), fs = []; for (let i = 0; i < 4; i++) { const f = ST.put('stone-furnace', i * 3, 2); f.fuel = { item: 'coal', n: 50 }; f.inp = { item: 'iron-ore', n: 50 }; fs.push(f); }
    ST.run(120); const burnt = fs.reduce((s, f) => s + (50 - f.fuel.n) * 4e6 - f.energy, 0);
    return [ST.close(w.emit, burnt * CLIMATE.burn, 0.001) && w.climate === 0 && burnt > 40e6, `four furnaces burnt ${(burnt / 1e6).toFixed(1)} MJ in 2 minutes: smoke tally ${w.emit.toFixed(5)} (${(burnt * CLIMATE.burn).toFixed(5)}); climate damage still ${w.climate} (the woods soak it up)`];
  } },
  // below 25% damage no storm ever comes; above it one does, and Meteorology warns a minute ahead
  { name: 'storms-need-damage', run() {
    ST.yard({ power: false }); ST.put('chest', 2, 2); const w = curWorld(); ST.run(600); const calm = ST.events('storm').length;
    G.tech.done.meteorology = true; w.climate = 30; const hold = () => { w.climate = Math.max(w.climate, 30); };
    let warnAt = -1, stormAt = -1; for (let i = 0; i < 400 * 60 && stormAt < 0; i++) { ST.tick(); hold(); if (warnAt < 0 && ST.events('stormwarn').length) warnAt = G.time; if (ST.events('storm').length) stormAt = G.time; }
    const kind = w.wx.cur && w.wx.cur.kind, warned = ST.events('stormwarn')[0];
    return [calm === 0 && stormAt > 0 && warnAt > 0 && ST.close(stormAt - warnAt, 60, 0.05) && ['dust', 'acid'].includes(kind) && warned.kind === kind, `ten clean minutes: ${calm} storms; at 30% damage: warned ${(stormAt - warnAt).toFixed(0)} s ahead of a ${kind} storm (the warning named ${warned && warned.kind})`];
  } },
  // which storms come at which damage: dust and acid from 25, lightning from 50, super-storms from 75
  { name: 'storm-kinds-by-damage', run() {
    const at = c => { const s = new Set(); for (let i = 0; i < 400; i++) s.add(pickStorm(c, curWorld())); return [...s].sort().join(); };
    const a = at(30), b = at(60), c = at(80);
    return [a === 'acid,dust' && b === 'acid,dust,lightning' && c === 'acid,lightning,super', `30%: ${a}; 60%: ${b}; 80%: ${c}`];
  } },
  // a dust storm cuts solar to 40% and slows the engineer to 70%, then passes
  { name: 'dust-storm', run() {
    ST.yard({ power: false }); const w = curWorld(); const s = ST.put('solar-panel', 0, 2); ST.put('pole', 3, 3); ST.put('lab', 4, 2); ST.run(1);
    const clear = w.nets.get(s.net).cap; ST.storm('dust'); ST.run(1); const dust = w.nets.get(s.net).cap;
    G.player.x = ST.X0 + 0.5; G.player.y = ST.Y0 + 8.5; keys.d = true; ST.run(1); keys.d = false; const walked = G.player.x - ST.X0 - 0.5;
    const t = ST.until(() => !w.wx.cur, 120), lost = G.stats.stormLosses || 0;
    return [ST.close(dust / clear, 0.4, 0.02) && ST.close(walked, 8.9 * 0.7, 0.02) && ST.close(t + 2, STORMS.dust.dur, 0.03) && !lost && ST.events('stormend').length === 1, `solar ${(dust / clear * 100).toFixed(0)}% of clear sky (40); walking ${walked.toFixed(2)} tiles/s (6.23); over after ${(t + 2).toFixed(0)} s (90); buildings lost: ${lost}`];
  } },
  // acid rain eats belts, pipes, poles, inserters, splitters and rails in the open, one every 5 s, and nothing else
  { name: 'acid-rain', run() {
    ST.yard({ power: false }); const w = curWorld(); for (let i = 0; i < 10; i++) { ST.put('belt', i, 2, E); ST.put('pipe', i, 4); ST.put('chest', i, 6); ST.put('stone-furnace', i * 2, 8); } ST.put('assembler', 0, 11);
    const n0 = ST.P.ents.size; ST.storm('acid'); ST.run(STORMS.acid.dur + 1);
    const lost = ST.events('stormhit'), kinds = [...new Set(lost.map(e => BUILD[e.item].kind))].sort().join();
    return [lost.length >= 11 && lost.length <= 12 && n0 > 0 && lost.every(e => ['belt', 'pipe'].includes(BUILD[e.item].kind)) && ST.kind('chest').length === 10 && ST.kind('furnace').length === 10, `a minute of acid rain took ${lost.length} buildings (one every 5 s), all of them: ${kinds}; chests and furnaces untouched`];
  } },
  // lightning strikes every 3 s: a rod within 7 tiles takes the strike, and what stands beyond its reach burns
  { name: 'lightning-and-rods', run() {
    ST.yard({ w: 60, h: 20, power: false }); const w = curWorld(); G.tech.done.meteorology = true;
    for (let i = 0; i < 6; i++) ST.put('chest', 2 + i, 4); ST.put('lightning-rod', 4, 6); for (let i = 0; i < 6; i++) ST.put('chest', 40 + i, 4);
    ST.storm('lightning'); ST.run(STORMS.lightning.dur + 1); const strikes = ST.events('strike'), safe = strikes.filter(s => s.safe).length;
    const near = ST.kind('chest').filter(c => c.x < ST.X0 + 20).length, far = ST.kind('chest').filter(c => c.x > ST.X0 + 20).length, rod = ST.kind('rod').length;
    return [strikes.length >= 19 && strikes.length <= 20 && near === 6 && rod === 1 && far < 6 && safe >= 6, `${strikes.length} strikes in a minute: ${safe} drawn off by the rod; chests by the rod: ${near} of 6 stand; chests 36 tiles off: ${far} of 6 stand`];
  } },
  // a super-storm wrecks what its cell passes over; a force field with its power plant inside keeps a 12-tile dome whole, at 16 MW
  { name: 'super-storm-and-field', run() {
    const go = (field) => { ST.fresh(); ST.yard({ w: 40, h: 30, power: false }); const w = curWorld(); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) ST.put('chest', 14 + i * 2, 12 + j * 2);
      let f = null; if (field) { f = ST.put('force-field', 18, 20); ST.put('fusion-reactor', 22, 20).fuel = { item: 'fusion-cell', n: 10 }; ST.put('pole', 21, 21); ST.run(2); }
      const idle = f ? w.nets.get(f.net).demand : 0; const s = ST.storm('super', [ST.X0 + 17, ST.Y0 + 15]); ST.run(1); const drawn = f ? w.nets.get(f.net).demand : 0, st = f && f.status; ST.run(STORMS.super.dur);
      return { left: ST.kind('chest').length, idle, drawn, st, r: s.r }; };
    const bare = go(false), held = go(true);
    return [bare.left < 16 && held.left === 16 && held.st === 'shielding' && ST.close(held.idle, 4e6, 0.01) && ST.close(held.drawn, 16e6, 0.01), `no field: ${16 - bare.left} of 16 chests wrecked; under a field: ${16 - held.left} lost; the field drew ${held.idle / 1e6} MW idle and ${held.drawn / 1e6} MW in the storm`];
  } },
  // a field fed by a pole line from outside its dome: the storm cuts the line, the field drops, and what it covered is wrecked
  { name: 'storm-cuts-field-power', run() {
    ST.yard({ w: 40, h: 30 }); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) ST.put('chest', 14 + i * 2, 12 + j * 2);
    const f = ST.put('force-field', 18, 20); ST.power(f); ST.run(2); const before = f.status; ST.storm('super', [ST.X0 + 17, ST.Y0 + 15]); ST.run(STORMS.super.dur);
    const poles = ST.events('stormhit').filter(e => e.item === 'pole').length;
    return [before === 'working' && poles > 0 && f.status === 'nopower' && ST.kind('chest').length < 16 && ST.P.ents.has(f.id), `the storm took ${poles} poles of the line; the field went ${f.status}; ${16 - ST.kind('chest').length} of 16 chests under it wrecked`];
  } },
  // a field short of power is down, and the storm goes through it
  { name: 'field-needs-power', run() {
    ST.yard({ w: 40, h: 30, power: false }); const w = curWorld(); for (let i = 0; i < 4; i++) ST.put('chest', 14 + i * 2, 12);
    const f = ST.put('force-field', 18, 16); for (let i = 0; i < 6; i++) ST.put('solar-panel', i * 3, 2); for (let i = 0; i < 4; i++) ST.put('pole', 2 + i * 5, 5); ST.put('pole', 17, 9); ST.put('pole', 17, 15); ST.run(2);
    const st = f.status; ST.storm('super', [ST.X0 + 17, ST.Y0 + 12]); ST.run(STORMS.super.dur);
    return [st !== 'working' && !f.on && ST.kind('chest').length < 4, `six solar panels for a 4 MW field: ${st}; chests left after the storm: ${ST.kind('chest').length} of 4`];
  } },
  // storms never reach underground
  { name: 'caves-are-safe', run() {
    ST.yard({ power: false }); const w = curWorld(); ST.put('mine-stairs', 4, 4); const B = ST.P.below; for (let i = 5; i < 12; i++) B.dig(ST.X0 + i, ST.Y0 + 4); for (let i = 5; i < 12; i++) B.place('chest', ST.X0 + i, ST.Y0 + 4, 0);
    w.climate = 90; ST.storm('super', [ST.X0 + 8, ST.Y0 + 4]); ST.run(STORMS.super.dur); const a = [...B.ents.values()].filter(e => e.k === 'chest').length;
    ST.storm('lightning'); ST.run(STORMS.lightning.dur);
    return [a === 7 && [...B.ents.values()].filter(e => e.k === 'chest').length === 7, `seven chests one layer down, under a super-storm and a lightning storm: ${[...B.ents.values()].filter(e => e.k === 'chest').length} stand`];
  } },
  // a storm that takes the top of a stairway or lift takes the bottom with it, so nothing is left hanging below
  { name: 'storm-takes-both-ends', run() {
    ST.yard({ power: false }); const top = ST.put('mine-stairs', 4, 4), bot = top.pair, lift = ST.put('mine-lift', 8, 4), lbot = lift.pair, B = ST.P.below;
    stormDestroy(ST.P, top, 'lightning'); stormDestroy(ST.P, lift, 'super'); const c = ST.put('chest', 4, 4); G.inv = {};
    const gone = !B.ents.has(bot.id) && !B.ents.has(lbot.id); if (B.ents.has(bot.id)) pickUp(bot);
    return [gone && ST.at(4, 4) === c, `bottom ends gone with the tops: ${gone}; a chest built where the stairs stood is still on the map: ${ST.at(4, 4) === c}`];
  } },
  // a scrubber takes 0.01 off the damage every second it has its 2 MW
  { name: 'scrubber', run() {
    ST.yard(); const w = curWorld(); G.tech.done.scrubbers = true; const s = ST.put('scrubber', 4, 4); w.climate = 50; ST.run(1); const off = s.status; ST.power(s); ST.run(1);
    const c0 = w.climate; ST.run(100); const drop = c0 - w.climate, natural = (CLIMATE.decay + ECO.forest * Math.min(1.5, w._trees / w._trees0)) * 100;
    return [off === 'nopower' && s.status === 'working' && ST.close(drop - natural, 1, 0.03), `without power: ${off}; 100 s working: damage fell ${drop.toFixed(3)}, of which ${natural.toFixed(3)} by itself and ${(drop - natural).toFixed(3)} by the scrubber (1.0)`];
  } },
  // rockets stay on the pad through lightning and super-storms; caves flood faster on a damaged world
  { name: 'storm-side-effects', run() {
    const w = curWorld(); const holds = ['dust', 'acid', 'lightning', 'super'].map(k => { ST.storm(k); const h = launchHold(w); endStorm(w); return k + ':' + h; }).join(' ');
    const flood = [10, 60, 80].map(c => { w.climate = c; return floodFactor(w); }).join();
    return [holds === 'dust:false acid:false lightning:true super:true' && flood === '1,1.5,2', `launch held: ${holds}; cave flooding at 10/60/80% damage: x${flood}`];
  } },
  // Forced draught: boilers give half as much again and smoke twice as much; it can be switched off per world
  { name: 'shortcut-forced-draught', run() {
    ST.yard({ power: false }); const w = curWorld(); G.tech.done['forced-draught'] = true; G.tech.done['electric-smelting'] = true;
    ST.put('offshore-pump', 0, 0, W); const bo = ST.put('boiler', 1, 0); bo.fuel = { item: 'coal', n: 50 }; for (let i = 0; i < 3; i++) ST.put('steam-engine', 3 + i * 2, 0); ST.put('pole', 5, 3);
    for (let i = 0; i < 16; i++) { const f = ST.put('electric-furnace', i * 3, 5); f.inp = { item: 'iron-ore', n: 50 }; ST.put('pole', 1 + i * 3, 4); }
    ST.run(2); const cap = w.nets.get(bo.engines[0].net).cap, e0 = w.emit, j0 = bo.fuel.n * 4e6 + bo.energy; ST.run(10); const perJ = (w.emit - e0) / (j0 - bo.fuel.n * 4e6 - bo.energy);
    const why = setShortcut('forced-draught', false); ST.run(2); const cap2 = w.nets.get(bo.engines[0].net).cap, unknown = setShortcut('strip-mining', false);
    return [cap === 2.7e6 && ST.close(perJ, CLIMATE.burn * 2, 0.01) && why === '' && cap2 === 1.8e6 && !shortcutOn('forced-draught', w) && /research/.test(unknown) && ST.events('shortcut').length === 1, `on: ${cap / 1e6} MW from one boiler, smoke ${(perJ / CLIMATE.burn).toFixed(2)}x a joule; switched off here: ${cap2 / 1e6} MW; switching an unresearched one: "${unknown}"`];
  } },
  // Strip mining: electric drills dig twice as fast, each ore adds damage and scars the ground; a reclaimer heals it
  { name: 'shortcut-strip-mining', run() {
    const dig = strip => { ST.fresh(); ST.yard(); if (strip) G.tech.done['strip-mining'] = true; const P = ST.P; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const k = P.idx(ST.X0 + 3 + x, ST.Y0 + 3 + y); P.ore[k] = ORE_ID['iron-ore']; P.amt[k] = 500; }
      const d = ST.put('electric-drill', 4, 4, S); ST.put('chest', 5, 7); ST.power(d); ST.run(61); return { n: G.stats.mined['iron-ore'], emit: curWorld().emit || 0, scars: Object.keys(ecoState().scar.home || {}).length, d }; };
    const a = dig(false), b = dig(true);
    G.tech.done['land-reclamation'] = true; ST.P.remove(b.d); const r = ST.put('reclaimer', 10, 3); ST.power(r); const t = ST.until(() => r.status === 'noscars', 300), left = Object.keys(ecoState().scar.home).filter(k => !ST.P.grid[k]).length;
    return [a.n === 30 && b.n === 60 && a.scars === 0 && b.scars > 10 && ST.close(b.emit, 60 * CLIMATE.strip, 0.02) && t > 0 && left === 0 && G.stats.reclaimed >= b.scars - 2, `a minute: ${a.n} ore plain, ${b.n} stripped; scars ${b.scars}, damage ${b.emit.toFixed(4)} (${(60 * CLIMATE.strip).toFixed(4)}); a reclaimer healed them all in ${t.toFixed(0)} s`];
  } },
  // Overclocking: every machine 30% faster, and the power they draw heats the sky
  { name: 'shortcut-overclocking', run() {
    const go = oc => { ST.fresh(); ST.yard(); if (oc) G.tech.done.overclocking = true; const m = ST.put('assembler', 4, 4, 0, { recipe: 'iron-gear' }); m.inv['iron-plate'] = 1000; ST.power(m); ST.run(1); const g0 = G.stats.assembled['iron-gear'] || 0, e0 = curWorld().emit || 0; let j = 0; for (let i = 0; i < 3600; i++) { ST.tick(); j += G.power.now / 60; if (m.out && m.out.n > 50) m.out.n = 0; } return { n: G.stats.assembled['iron-gear'] - g0, heat: (curWorld().emit || 0) - e0, j }; };
    const a = go(false), b = go(true);
    return [a.n === 60 && b.n >= 76 && b.n <= 78 && a.heat === 0 && ST.close(b.heat, b.j * CLIMATE.heat, 0.02), `gears a minute: ${a.n} plain, ${b.n} overclocked (78 less the ticks lost to rounding); waste heat ${b.heat.toExponential(2)} for ${(b.j / 1e6).toFixed(1)} MJ drawn (${(b.j * CLIMATE.heat).toExponential(2)})`];
  } },
  // a tree nursery plants a sapling every 6 s within 8 tiles until the ground is full
  { name: 'tree-nursery', run() {
    ST.yard({ w: 30, h: 30, power: false }); G.tech.done.forestry = true; const w = curWorld(), P = ST.P; const n = ST.put('tree-nursery', 12, 12);
    ST.run(61); const planted = ecoState().planted.home || [], t0 = 0, t1 = planted.filter(k => P.feat[k] === 1).length, far = planted.filter(k => Math.max(Math.abs(k % P.W - (n.x + 1)), Math.abs(((k / P.W) | 0) - (n.y + 1))) > ECO.reachN).length;
    return [t1 - t0 === 10 && planted.length === 10 && far === 0 && n.status === 'planting' && w.climate === 0, `a minute: ${t1 - t0} saplings (10), ${far} beyond 8 tiles; nursery ${n.status}`];
  } },
  // rain on strip-mined ground opens sinkholes under what stands on it
  { name: 'sinkholes', run() {
    ST.yard({ power: false }); const w = curWorld(), P = ST.P, sc = ecoState().scar; sc.home = {}; const cs = []; for (let i = 0; i < 6; i++) { const c = ST.put('chest', 2 + i * 2, 4); sc.home[P.idx(c.x, c.y)] = 1; cs.push(c); } for (let i = 0; i < 6; i++) ST.put('chest', 2 + i * 2, 8);
    ST.storm('dust'); ST.run(30); const dust = G.stats.sinkholes || 0; endStorm(w); ST.storm('acid'); ST.run(30);
    const onScar = cs.filter(c => P.ents.has(c.id)).length, off = ST.kind('chest').length - onScar;
    return [dust === 0 && G.stats.sinkholes >= 5 && onScar <= 1 && off === 6, `dust storm: ${dust} sinkholes; 30 s of rain: ${G.stats.sinkholes}; chests on scarred ground left: ${onScar} of 6; on sound ground: ${off} of 6`];
  } },
];

export const NUCLEAR = [
  // a fission reactor: 40 MW from fuel rods, 60 water a second at full load, spent rods out
  { name: 'fission-runs', run() {
    ST.yard({ w: 60, h: 30, power: false }); ST.techs('nuclear-power', 'laser-defence'); const w = curWorld();
    ST.put('offshore-pump', 0, 0, W); for (let i = 1; i <= 3; i++) ST.put('pipe', i, 0); const tank = ST.put('storage-tank', 4, 0); const r = ST.put('fission-reactor', 7, 0); ST.put('pole', 12, 2);
    const took = handInsert(r, 'fuel-rod', 20), junk = handInsert(r, 'coal', 5), more = accepts(r, 'fuel-rod');
    for (let i = 0; i < 20; i++) ST.put('scrubber', 14 + (i % 10) * 4, 4 + Math.floor(i / 10) * 5); for (let i = 0; i < 10; i++) { ST.put('pole', 15 + i * 4, 3); ST.put('pole', 15 + i * 4, 8); } ST.put('pole', 13, 6);
    ST.run(30); const net = w.nets.get(r.net), nfuel = ITEMS['fuel-rod'].nfuel, w0 = tank.fnet.amt; ST.P.remove(ST.at(0, 0)); rebuildAll(); const a = tank.fnet.amt; ST.run(10); const drank = (a - tank.fnet.amt) / 10;
    return [took === 10 && junk === 0 && !more && net.cap === 40e6 && net.load === 1 && r.status === 'working' && (r.heat || 0) < 1 && ST.close(drank, 60, 0.02) && w0 > 0 && nfuel > 0, `took ${took} of 20 rods (10 fit), no coal; ${net.cap / 1e6} MW at load ${(net.load * 100).toFixed(0)}% with 20 scrubbers; it drinks ${drank.toFixed(1)} water a second (60); heat ${(r.heat || 0).toFixed(1)}; a rod holds ${(nfuel / 1e9).toFixed(0)} GJ`];
  } },
  // without cooling water a loaded reactor overheats and melts down: 10 tiles flattened and 30 points of climate damage
  { name: 'meltdown', run() {
    ST.yard({ w: 60, h: 40, power: false }); ST.techs('nuclear-power', 'scrubbers'); const w = curWorld();
    const r = ST.put('fission-reactor', 20, 16); r.fuel = { item: 'fuel-rod', n: 10 }; ST.put('pole', 25, 18);
    for (let i = 0; i < 10; i++) { ST.put('scrubber', 1 + i * 4, 1); ST.put('pole', 2 + i * 4, 4); } for (let j = 0; j < 3; j++) ST.put('pole', 26, 8 + j * 4); ST.put('pole', 30, 5);
    const nearC = ST.put('chest', 28, 18), farC = ST.put('chest', 40, 18); ST.run(2); const load = w.nets.get(r.net).load, c0 = w.climate;
    const warn = ST.until(() => ST.events('overheat').length > 0, 600), boom = ST.until(() => G.stats.meltdowns > 0, 600);
    return [ST.close(load, 0.5, 0.02) && warn >= 7.5 && warn <= 10.5 && ST.close(boom, 40, 0.05) && !ST.P.ents.has(r.id) && !ST.P.ents.has(nearC.id) && ST.P.ents.has(farC.id) && w.climate - c0 >= 29, `load ${(load * 100).toFixed(0)}%, no water: overheat warning after ${warn.toFixed(0)} s (10), meltdown ${boom.toFixed(0)} s later (40); reactor and a chest 6 tiles off gone, a chest 18 tiles off stands; climate damage +${(w.climate - c0).toFixed(1)}`];
  } },
  // a reactor idles at no cost: no load, no fuel burnt, no heat; and stops when its spent rods are not taken away
  { name: 'reactor-idle-and-spent', run() {
    ST.yard({ power: false }); ST.techs('nuclear-power'); const r = ST.put('fission-reactor', 4, 4); r.fuel = { item: 'fuel-rod', n: 10 }; ST.put('pole', 9, 6); ST.put('lab', 10, 4);
    ST.run(120); const idle = r.status, used = 10 - r.fuel.n, heat = r.heat || 0;
    r.out = { item: 'spent-rod', n: ITEMS['spent-rod'].stack }; ST.run(2); const full = r.status, cap = curWorld().nets.get(r.net).cap;
    return [used <= 1 && heat === 0 && full === 'spentfull' && cap === 0, `two idle minutes: ${idle}, ${used} rod started, heat ${heat}; spent rods piled to a stack: ${full}, ${cap} W`];
  } },
  // fusion: 250 MW, no water, no waste; a cell lasts 4 minutes flat out
  { name: 'fusion-runs', run() {
    ST.yard({ power: false }); ST.techs('cold-fusion'); const r = ST.put('fusion-reactor', 4, 4); ST.put('pole', 8, 5);
    const took = handInsert(r, 'fusion-cell', 3), rod = handInsert(r, 'fuel-rod', 1); ST.put('lab', 9, 4); ST.run(2);
    const cap = curWorld().nets.get(r.net).cap, life = ITEMS['fusion-cell'].nfuel / BUILD['fusion-reactor'].out;
    return [took === 3 && rod === 0 && cap === 250e6 && life === 240 && !r.out && !BUILD['fusion-reactor'].cool, `took ${took} cells and no fuel rods; ${cap / 1e6} MW; a cell lasts ${life} s at full load; no cooling, no waste`];
  } },
];
