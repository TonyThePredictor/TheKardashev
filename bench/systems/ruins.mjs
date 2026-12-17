/* global G, ST, BUILD, ITEMS, N, E, S, W, THREN, GALAXY, AGES, TECH, TECHS, RIVAL, curWorld, worldOf, rivalOf, rivalDo, ruinState, ruinsOn, ruinDig, ruinDigBlock, ruinDigTime, ruinAt, relightWard, ruinAct, ruinRecord, answerCall, keepSilent, callFrac, techAvailable, techResearchable, declareWar, warScore, startStorm, stormActive, aiCap */
// The Thren: ruins and relics, shrines in a rival's land, still engines, weather wards, vaults and star charts, and the Call.
export const RUINS = [
  // ruins stand on Ember from the start: two caches, a ward and a spire, 20 to 70 tiles out; nothing can be built on them; they come into view within 26 tiles
  { name: 'ruins-on-ember', run() {
    ST.run(3); const st = ruinState(), ss = ruinsOn('home'), P = G.planet, kinds = ss.map(s => s.kind).sort().join(), ds = ss.map(s => Math.hypot(s.x + 1.5 - (P.W >> 1), s.y + 1.5 - (P.H >> 1)));
    const s = ss[0], blocked = !P.canPlace('chest', s.x + 1, s.y + 1, 0), beside = P.canPlace('chest', s.x - 2, s.y - 2, 0) || P.canPlace('chest', s.x + 5, s.y + 5, 0), at = ruinAt(P, s.x + 2, s.y + 2) === s, seen0 = ss.filter(q => q.seen && Math.hypot(G.player.x - q.x - 1.5, G.player.y - q.y - 1.5) >= THREN.seeR).length;
    G.player.x = s.x - 20; G.player.y = s.y; ST.run(2); const seen1 = s.seen; ST.techs('thren-glyphs'); ST.run(2); const all = ss.every(q => q.seen);
    return [ss.length === 4 && kinds === 'cache,cache,spire,ward' && Math.min(...ds) >= 18 && Math.max(...ds) <= 72 && blocked && at && seen0 === 0 && seen1 && all, `${ss.length} ruins on Ember (${kinds}), ${Math.min(...ds).toFixed(0)} to ${Math.max(...ds).toFixed(0)} tiles from the landing; a chest on one: refused; unseen until you come within 26 tiles; Thren glyphs shows them all`];
  } },
  // digging by hand: 2.5 s a dig (half with glyphs), a relic each, six digs empty a cache; the first relic opens Thren research, which labs do with relics
  { name: 'digging-and-relic-research', run() {
    ST.yard(); ST.run(3); const s = ruinsOn('home').find(q => q.kind === 'cache'), P = G.planet, open0 = techResearchable(TECH['thren-glyphs']); G.player.x = s.x - 0.5; G.player.y = s.y + 1.5; G.inv = {};
    G.player.mining = { x: s.x + 1, y: s.y + 1, p: 0 }; const t1 = ST.until(() => (G.inv['thren-relic'] || 0) >= 1, 10), open1 = techResearchable(TECH['thren-glyphs']); ST.techs('thren-glyphs');
    const t2 = ST.until(() => { if (!G.player.mining) G.player.mining = { x: s.x + 1, y: s.y + 1, p: 0 }; return (G.inv['thren-relic'] || 0) >= 2; }, 10); const t6 = ST.until(() => { if (!G.player.mining && !ruinDigBlock(s)) G.player.mining = { x: s.x + 1, y: s.y + 1, p: 0 }; return !!ruinDigBlock(s); }, 30);
    const relics = G.inv['thren-relic'], why = ruinDigBlock(s), more = ruinDig(s, 'you'); delete G.tech.done['thren-glyphs']; const lab = ST.put('lab', 4, 4, 0, { inv: { 'thren-relic': 2 } }); ST.power(lab); G.tech.cur = 'thren-glyphs'; const tr = ST.until(() => G.tech.done['thren-glyphs'], 120);
    return [!open0 && ST.close(t1, 2.5, 0.05) && open1 && ST.close(t2, 1.25, 0.1) && relics === 6 && /dug out/.test(why) && more === null && ruinState().found === 6 && tr > 0 && !lab.inv['thren-relic'], `first dig ${t1.toFixed(2)} s, with glyphs ${t2.toFixed(2)} s; ${relics} relics and then "${why}"; Thren glyphs is closed before the first relic and open after; a lab studied it with 2 relics in ${tr.toFixed(0)} s`];
  } },
  // a ruin in a rival's land is a shrine: each dig costs 6 relations; a relic returned buys 12, less each time; they dig too, and it speeds their growth
  { name: 'shrines-and-returned-relics', run() {
    ST.run(3); const r = ST.meet(0), s = ruinsOn('home').find(q => q.kind === 'cache'); s.x = r.hx + 8; s.y = r.hy; ruinState().v++; ruinDig(s, 'you'); const d1 = r.rel; ruinDig(s, 'you'); const d2 = r.rel;
    G.inv['thren-relic'] = 2; r.rel = 0; const a = rivalDo('home', 'relic'), r1 = r.rel; r.rel = 0; rivalDo('home', 'relic'); const r2 = r.rel, none = rivalDo('home', 'relic'), held = r.relics;
    r.rel = 0; const i0 = r.ind; r.digAt = 0; ST.run(2); const dug = s.dug, gain = r.ind - i0, held2 = r.relics; ST.run(THREN.rivalDigEvery - 5); const wait = s.dug; ST.run(10); const next = s.dug;
    rivalDo('home', 'war'); const warNo = rivalDo('home', 'relic'); warScore(r, 100); rivalDo('home', 'assimilate'); const yours = G.inv['thren-relic'];
    return [d1 === -6 && d2 === -12 && a === '' && r1 === 12 && ST.close(r2, 12 / 1.3, 0.001) && !!none && held === 2 && dug === 3 && gain > 39 && gain < 41 && held2 === 3 && wait === 3 && next === 4 && !!warNo && yours === 4 && ruinState().returned === 2, `two digs in their land: relations ${d2}; a relic returned +${r1}, a second +${r2.toFixed(1)}; they dig the same cache every ${THREN.rivalDigEvery} s (+${gain.toFixed(0)} industry a relic); assimilated, the ${yours} relics they held are yours`];
  } },
  // a still engine gives 450 kW with no fuel and no smoke
  { name: 'still-engine', run() {
    ST.yard({ power: false }); const w = curWorld(); const e = ST.put('still-engine', 4, 4); ST.run(2); const lone = e.status; ST.put('pole', 6, 4); ST.put('lab', 7, 4); ST.run(60); const cap = w.nets.get(e.net).cap;
    return [lone === 'nopole' && e.status === 'working' && cap === THREN.still && !(w.emit > 0), `alone: ${lone}; by a pole: ${cap / 1e3} kW, no smoke`];
  } },
  // a weather ward: uncover it, research, 100 steel and 50 circuits, stand by it; lit it draws 0.04 climate damage a second (3 MW) and holds up to 60;
  // four seconds without power and everything it holds comes back at once
  { name: 'weather-ward', run() {
    ST.run(3); const w = curWorld(), P = G.planet, s = ruinsOn('home').find(q => q.kind === 'ward'); const m1 = relightWard(s); ruinDig(s, 'you'); ruinDig(s, 'you'); const m2 = relightWard(s); ST.techs('weather-wards'); const m3 = relightWard(s);
    G.player.x = s.x - 1; G.player.y = s.y + 1; G.player.z = 0; const m4 = relightWard(s); G.inv['steel-plate'] = 100; G.inv.circuit = 50; ST.ground(s.x - 8, s.y - 2, 8, 8); const ok = relightWard(s), ward = P.entAt(s.x + 1, s.y + 1), left = (G.inv['steel-plate'] || 0) + (G.inv.circuit || 0);
    const rc = P.place('fusion-reactor', s.x - 7, s.y - 1, 0); rc.fuel = { item: 'fusion-cell', n: 100 }; P.place('pole', s.x - 2, s.y + 1, 0); w.climate = 30; ST.run(100.5); const drawn = 30 - w.climate, held = ward.charge, draw = w.nets.get(ward.net).demand, st = ward.status;
    ward.charge = 59.9; ST.run(5); const full = ward.status; ward.charge = 20; w.climate = 10; P.remove(rc); ST.run(3.5); const still = w.climate; ST.run(1); const back = w.climate, storm = stormActive(w);
    return [/Uncover/.test(m1) && /Research/.test(m2) && /closer/.test(m3) && /need 100 steel/.test(m4) && ok === '' && ward && ward.type === 'thren-ward' && left === 0 && drawn >= 4 && drawn < 4.5 && ST.close(held, 3, 0.05) && ST.close(draw, 3e6, 0.01) && st === 'warding' && full === 'wardfull' && still < 10.1 && back > 29 && s.lit && ST.events('people').some(e => /ward broke/.test(e.html)),
      `"${m1}" / "${m2}" / "${m3}" / "${m4}"; lit: ${drawn.toFixed(2)} climate damage drawn in 100 s on ${draw / 1e6} MW (a quarter leaks into the deep: it holds ${held.toFixed(2)}); at 60 it says ${full}; power cut: nothing for 3.5 s, then ${(back - still).toFixed(1)} points back at once${storm ? ' and a storm' : ''}`];
  } },
  // homes within 14 tiles of an uncovered ruin are happier
  { name: 'wonder', run() {
    ST.run(3); const s = ruinsOn('home').find(q => q.kind === 'cache'), P = G.planet; ST.ground(s.x + 4, s.y, 3, 3); const h = P.place('cottage', s.x + 5, s.y, 0); h.pop = 6; h.inv = { bread: 50 }; ST.run(3); const before = Object.fromEntries(h.why);
    for (let i = 0; i < 6; i++) ruinDig(s, 'you'); ST.run(3); const after = Object.fromEntries(h.why), key = Object.keys(after).find(k => !(k in before));
    return [!!key && after[key] === THREN.wonder, `a cottage by a buried cache: nothing; once it is dug out: "${key}" +${after[key]}`];
  } },
  // vaults stand on other worlds, sealed until Thren keys: then three relics a dig, and an opened vault is a star chart (+2 light-years of reach, three at most)
  { name: 'vaults-and-star-charts', run() {
    const w = ST.colonize('velm'); ST.run(3); const ss = ruinsOn('velm'), v = ss.find(q => q.kind === 'vault'), kinds = ss.map(q => q.kind).sort().join(); if (!v) return [false, 'no vault on Velm: ' + kinds];
    const sealed = ruinDigBlock(v), no = ruinDig(v, 'you'); ST.techs('thren-keys'); const got = ruinDig(v, 'you'); for (let i = 0; i < 3; i++) ruinDig(v, 'you'); ST.run(2); const reach = GALAXY.reach, charts = ruinState().charts; ruinState().charts = 3; ST.run(2); const top = GALAXY.reach;
    return [/sealed/.test(sealed) && no === null && got['thren-relic'] === 3 && charts === 1 && reach === 14 && top === 18, `ruins on Velm: ${kinds}; "${sealed}"; with the keys: 3 relics a dig, and opened it is a star chart: seed ships reach ${reach} light-years (three charts: ${top})`];
  } },
  // the Call comes in the Solar System Age; dishes (8 MW) read it in 3,000 dish-seconds, pointed by the spire on Ember, in four parts
  { name: 'the-call-is-read', run() {
    ST.yard({ w: 40 }); ST.run(3); const w = curWorld(), c = ruinState().call, early = c.heardAt; G.age = AGES.findIndex(a => a.id === 'solar'); ST.run(2); const heard = !!c.heardAt, open = TECH['deep-listening'].req();
    const ds = [0, 1, 2, 3, 4].map(i => ST.put('listening-dish', 2 + i * 5, 6)); ST.power(...ds); ST.run(3); const noSpire = ds[0].status, idle = w.nets.get(ds[0].net).demand; const sp = ruinsOn('home').find(q => q.kind === 'spire'); ruinDig(sp, 'you'); ruinDig(sp, 'you');
    ST.run(3); const st = ds[0].status, draw = w.nets.get(ds[0].net).demand, a1 = answerCall(); const t = ST.until(() => c.decoded >= THREN.decode, 700); ST.run(2); const frags = c.frags, done = ds[0].status, a2 = answerCall(), s1 = ruinAct('bogus');
    return [early === null && heard && open && noSpire === 'nospire' && ST.close(idle, 5 * 0.4e6, 0.01) && st === 'listening' && ST.close(draw, 40e6, 0.01) && /not read yet/.test(a1) && ST.close(t, 3000 / 5, 0.02) && frags === 4 && done === 'callread' && /12 Thren relics/.test(a2) && s1 === 'Unknown action.', `nothing before the Solar System Age; then the Call is heard; dishes with the spire buried: ${noSpire}; uncovered: five dishes on ${draw / 1e6} MW read it in ${t.toFixed(0)} s, in ${frags} parts; answering: "${a2}"`];
  } },
  // answer with 12 relics and the Thren judge the air, the peoples you met and the minds you built; the verdict takes 512 s to come back
  { name: 'the-verdicts', run() {
    const go = (setup) => { ST.fresh(); ST.yard({ power: false }); ST.run(3); const w = curWorld(), c = ruinState().call, r = ST.meet(0); c.heardAt = 1; c.decoded = THREN.decode; ST.run(2); G.inv['thren-relic'] = 30; const e = ST.put('still-engine', 4, 4); ST.put('pole', 6, 4); setup(w, r);
      const rec = ruinRecord(), ok = answerCall(), again = answerCall(), wait = c.verdictAt - G.time, relics = G.inv['thren-relic'], rel0 = r.rel, n0 = ST.events('research').length; ST.run(wait - 2); w.climate = Math.max(w.climate, 50); const c0 = w.climate; const early = c.verdict; ST.run(4);
      return { score: rec.score, verdict: c.verdict, ok, again, wait, relics, early, dc: w.climate - c0, drel: r.rel - rel0, got: ST.events('research').length - n0, gift: G.inv['thren-relic'] - relics, still: e.status, reach: (ST.run(1), GALAXY.reach), age: G.age, path: !!(G.tech.done['bounded-ai'] || G.tech.done['self-improvement']) }; };
    const good = go((w, r) => { rivalDo('home', 'pact'); r.rel = 70; rivalDo('home', 'alliance'); for (const t of TECHS) if (!t.repeat && !t.age && !t.excl) G.tech.done[t.id] = true; }), mid = go((w) => { w.climate = 10; }), bad = go((w, r) => { w.climate = 60; rivalDo('home', 'war'); warScore(r, 100); rivalDo('home', 'raze'); });
    return [good.verdict === 'welcome' && good.ok === '' && /answered/.test(good.again) && ST.close(good.wait, 512, 0.001) && good.relics === 18 && good.early === null && good.dc < -39 && good.gift === 20 && good.reach === 20 && good.got === 3 && good.age === 3 && !good.path
      && mid.verdict === 'watched' && mid.got === 1 && mid.drel > 4 && mid.still === 'working' && bad.verdict === 'hush' && bad.dc > 14 && bad.still === 'hushed' && bad.score <= -30,
      `an ally and clean air (score ${good.score}): welcome after ${good.wait.toFixed(0)} s: climate ${good.dc.toFixed(0)}, 20 relics, 3 researches (the three ages still open: you are now in age ${good.age}), reach ${good.reach} light-years; a quiet record (${mid.score}): watched, one research; a people wiped out and foul air (${bad.score}): hush, climate +${bad.dc.toFixed(0)}, the still engine goes ${bad.still}`];
  } },
  // keep silent, and 15 minutes after the Call was read the strongest people you know answers instead and leaps an age
  { name: 'silence', run() {
    ST.run(3); const c = ruinState().call, r = ST.meet(0), w = curWorld(); const early = keepSilent(); c.heardAt = 1; c.decoded = THREN.decode; ST.run(2); w.climate = 30; const ok = keepSilent(), again = keepSilent(), ans = answerCall(), age0 = r.age;
    ST.until(() => { w.climate = 30; return false; }, THREN.silentWait - 10); const before = r.age; const c0 = 30; ST.run(15);
    return [!!early && ok === '' && /chosen already/.test(again) && /silence/.test(ans) && before === age0 && r.age === age0 + 1 && r.ind >= RIVAL.ageAt[r.age] && w.climate < c0 - 19 && c.rival === 'home' && ST.events('rivalage').length >= 1, `"${early}"; silent: ${THREN.silentWait} s after the Call was read ${r.name} answer it themselves: age ${age0} to ${r.age}, and their sky clears by ${(c0 - w.climate).toFixed(0)}`];
  } },
  // a self-improving AI learns from the Call as the dishes read it
  { name: 'the-ai-listens', run() {
    const go = dish => { ST.fresh(); ST.yard(); ST.run(3); const c = ruinState().call; c.heardAt = 1; const sp = ruinsOn('home').find(q => q.kind === 'spire'); ruinDig(sp, 'you'); ruinDig(sp, 'you'); ST.techs('machine-learning', 'self-improvement'); G.ai.align = 100;
      const f = ST.put('compute-farm', 2, 4, 0, { inv: { processor: 500 } }); const es = [f]; if (dish) es.push(ST.put('listening-dish', 10, 6)); ST.power(...es); ST.run(2); G.ai.cap = 0; ST.run(100); return { cap: aiCap(), note: c.aiNote === true, decoded: c.decoded }; };
    const a = go(false), b = go(true);
    return [b.cap - a.cap > 0.19 && b.cap - a.cap < 0.25 && b.note && !a.note && b.decoded > 100, `100 s with one compute farm: capability ${a.cap.toFixed(3)}; with a dish reading the Call as well: ${b.cap.toFixed(3)}; the dish read ${b.decoded.toFixed(0)} of ${THREN.decode} (a capable AI reads faster)`];
  } },
];
