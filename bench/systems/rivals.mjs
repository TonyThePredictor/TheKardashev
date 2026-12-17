/* global G, ST, BUILD, N, E, S, W, RIVAL, RAID, LINK, ACCORD, curWorld, rivalOf, rivalHall, rivalEnts, rivalDo, declareWar, hpMax, hpOf, yourStrength, accordCap, accordTheirCap, smokeRate, CLIMATE, climateShare, TECHS */
// The other people on the planet: how they grow, how you meet, what moves relations, treaties, gifts and the climate accord.
export const RIVALS = [
  // one rival on the home planet, its capital 70 to 95 tiles from your landing, unmet, at peace
  { name: 'rival-founded', run() {
    ST.tick(2); const r = rivalOf('home'), h = rivalHall(r), P = G.planet, d = Math.hypot(r.hx - (P.W >> 1), r.hy - (P.H >> 1));
    return [Object.keys(G.rivals).join() === 'home' && d >= 69 && d <= 96 && !r.contact && r.state === 'peace' && r.rel === 0 && h.type === 'rival-hall' && hpMax(h) === 3000 && h.rid === 'home', `${r.name}: capital ${d.toFixed(0)} tiles from the landing, ${hpMax(h)} hp, relations ${r.rel}, met: ${r.contact}`];
  } },
  // they grow 0.1 industry a second, claim land by its square root, and put up outposts, works and towers one at a time, inside their land
  { name: 'rival-grows', run() {
    ST.run(600); const r = rivalOf('home'), es = rivalEnts(r), n = t => es.filter(e => e.type === t).length, far = Math.max(...es.map(e => Math.hypot(e.x - r.hx, e.y - r.hy)));
    const claim = 10 + Math.sqrt(r.ind) * 0.6, w = curWorld();
    return [ST.close(r.ind, 60, 0.01) && ST.close(r.claim, claim, 0.001) && n('rival-outpost') === 2 && n('rival-works') === 1 && n('rival-tower') === 2 && n('rival-wall') === 0 && far <= r.claim && w.remit > 0 && !r.contact,
      `10 minutes: industry ${r.ind.toFixed(1)} (60), land ${r.claim.toFixed(1)} tiles; ${n('rival-outpost')} outposts, ${n('rival-works')} works, ${n('rival-tower')} towers, the farthest ${far.toFixed(1)} tiles out; their smoke so far ${w.remit.toExponential(2)}`];
  } },
  // at 300 industry they reach the next age: faster growth, tougher buildings (damage keeps its share), walls round the capital
  { name: 'rival-ages', run() {
    ST.run(200); const r = rivalOf('home'), h = rivalHall(r); h.hp = 1500; r.ind = 299.95; ST.run(2); const aged = ST.events('rivalage').length, hp = h.hp, max = hpMax(h);
    const i0 = r.ind; ST.run(10); const rate = (r.ind - i0) / 10; ST.run(500); const walls = rivalEnts(r).filter(e => e.type === 'rival-wall').length, works = rivalEnts(r).filter(e => e.type === 'rival-works').length;
    return [aged === 1 && r.age === 1 && max === 6000 && hp === 3000 && ST.close(rate, 0.1 * Math.pow(2, 1.5), 0.01) && walls > 0 && works === 3, `age ${r.age}: capital ${hp} of ${max} hp (was half, still half); growth ${rate.toFixed(3)} a second (0.283); ${works} works (3) and ${walls} wall pieces`];
  } },
  // you meet when 20 minutes have passed, or when you walk near their land, whichever is first
  { name: 'contact-by-time-or-walking', run() {
    const t = ST.until(() => ST.events('contact').length > 0, 1300), a = rivalOf('home').met, ev = ST.events('contact')[0];
    ST.fresh(); ST.run(5); const r = rivalOf('home'); G.player.x = r.hx - 45; G.player.y = r.hy + 2; ST.run(2); const far = r.contact; G.player.x = r.hx - 35; ST.run(2);
    return [ST.close(a, RIVAL.contactTime, 0.01) && ev.smoke === false && !far && r.contact && r.met < 10, `left alone: they turn up after ${a.toFixed(0)} s (1200); walking: unmet at 47 tiles from the capital, met at 37 (their land plus 30)`];
  } },
  // or your smoke brings three scouts to your smokiest building: they look for 12 s and walk home, and nothing shoots at them
  { name: 'contact-by-smoke', run() {
    ST.yard({ power: false }); ST.run(2); const w = curWorld(), r = rivalOf('home'); const f = ST.put('stone-furnace', 4, 4, 0, { fuel: { item: 'coal', n: 50 }, inp: { item: 'iron-ore', n: 50 } }); const t = ST.put('gun-tower', 8, 4, 0, { inv: { rounds: 50 } });
    w.emit = LINK.smokeContact - 0.001; ST.run(3); const before = r.contact; w.emit = LINK.smokeContact + 0.001; ST.run(2); const ev = ST.events('contact')[0] || {}, scouts = G.units.filter(u => u.scout).length;
    const arrive = ST.until(() => G.units.some(u => u.scout && Math.hypot(u.x - f.x, u.y - f.y) < 5), 120), raiders = w.raiders; const gone = ST.until(() => !G.units.length, 200);
    return [!before && ev.smoke === true && scouts === 3 && arrive > 20 && gone > 12 && t.inv.rounds === 50 && !raiders && ST.P.ents.has(f.id), `smoke tally under 0.3: unmet; over it: met by smoke, ${scouts} scouts; they reach the furnace in ${arrive.toFixed(0)} s and are home ${gone.toFixed(0)} s after that; the gun tower fired ${50 - t.inv.rounds} rounds`];
  } },
  // nothing happens before you meet: no relations drift, no raids, however much you build in their land
  { name: 'unmet-means-untouched', run() {
    ST.run(2); const r = rivalOf('home'); for (const [x, y] of ST.inLand(r, 10)) G.planet.place('chest', x, y, 0); r.rel = -80; ST.run(300);
    return [!r.contact && r.rel === -80 && r.state === 'peace' && !G.units.length && !ST.events('raid').length, `five minutes with 10 chests in their land and relations forced to -80, unmet: relations ${r.rel}, ${r.state}, raids ${ST.events('raid').length}`];
  } },
  // what moves relations, a second: buildings you put in their land (-0.01 each), ones their land grew over (-0.003), a pact (+0.02); tempers cool toward 0
  { name: 'relations-reasons', run() {
    ST.run(2); const r = rivalOf('home'), P = G.planet; for (const [x, y] of ST.inLand(r, 10)) P.place('chest', x, y, 0);
    r.contact = true; r.met = G.time; ST.run(100); const grown = r.rel, w1 = r.why.map(x => x[0]).join();
    for (const [x, y] of ST.inLand(r, 5)) P.place('chest', x, y, 0); r.rel = 0; ST.run(100); const placed = r.rel, settle = r.settle, border = r.border;
    for (const e of [...P.ents.values()]) if (e.type === 'chest') P.remove(e); r.rel = -30; ST.run(100); const cooled = r.rel; r.rel = 0; rivalDo('home', 'pact'); r.rel = 0; ST.run(100); const pact = r.rel;
    return [ST.close(grown, -3, 0.05) && ST.close(placed, -8, 0.05) && border === 15 && ST.close(settle, -100, 0.01) && ST.close(cooled, -30 * Math.pow(1 - LINK.cool, 100), 0.002) && ST.close(pact, 2, 0.05),
      `100 s each: 10 chests their land grew over ${grown.toFixed(2)} (-3; "${w1}"); 5 more put down inside ${placed.toFixed(2)} (-8), heading for ${settle.toFixed(0)}; all removed, -30 cools to ${cooled.toFixed(2)}; a pact +${pact.toFixed(2)}`];
  } },
  // your smoke angers them in step with how much you put out, up to a ceiling, and a self-improving AI of yours angers them too
  { name: 'smoke-and-ai-anger', run() {
    ST.yard({ power: false }); ST.run(2); const r = rivalOf('home'), w = curWorld(); r.contact = true; r.met = G.time;
    for (let i = 0; i < 12; i++) ST.put('stone-furnace', i * 3, 4, 0, { fuel: { item: 'coal', n: 5000 }, inp: { item: 'iron-ore', n: 5000 } }); ST.run(120);
    const sm = (r.why.find(x => x[0] === 'Your smoke') || [0, 0])[1], rate = smokeRate(w); ST.techs('machine-learning', 'self-improvement'); ST.run(2); const ai = (r.why.find(x => /AI/.test(x[0])) || [0, 0])[1];
    return [sm < 0 && sm >= -LINK.smokeAngerMax * 1.5 && rate > 0 && ai === -0.03 && r.rel < 0, `12 stone furnaces: smoke ${(rate * 3600).toFixed(2)} points an hour costs ${sm.toFixed(4)} relations a second; the AI ${ai}; relations ${r.rel.toFixed(2)} after two minutes`];
  } },
  // the ladder: pact from 0, alliance from 60 with a pact, union from 90 with an alliance and half their strength
  { name: 'treaty-ladder', run() {
    ST.yard({ power: false }); for (let i = 0; i < 30; i++) ST.put('chest', i, 4); ST.run(2); const r = rivalOf('home'), no0 = rivalDo('home', 'pact'); r.contact = true; r.met = G.time; r.rel = -1; const no1 = rivalDo('home', 'pact'); r.rel = 0; const ok1 = rivalDo('home', 'pact'), rel1 = r.rel;
    const noA = rivalDo('home', 'union'); r.rel = 59; const no2 = rivalDo('home', 'alliance'); r.rel = 60; const ok2 = rivalDo('home', 'alliance');
    r.rel = 89; const no3 = rivalDo('home', 'union'); r.rel = 95; r.ind = 5000; const no4 = rivalDo('home', 'union'), mine = yourStrength('home'); r.ind = 100; const ok3 = rivalDo('home', 'union');
    const kinds = ST.events('treaty').map(e => e.kind).join(), as = ST.events('assimilated')[0] || {};
    return [!!no0 && !!no1 && ok1 === '' && rel1 === 5 && !!noA && !!no2 && ok2 === '' && !!no3 && !!no4 && ok3 === '' && kinds === 'pact,alliance' && r.state === 'assimilated' && r.how === 'peace' && as.how === 'peace',
      `unmet: "${no0}" at -1: "${no1}" at 0: pact (+5). Alliance at 59: "${no2}" Union at 89: "${no3}" Against 5000 industry with strength ${mine}: "${no4}" Then the union: they are ${r.state} by ${r.how}`];
  } },
  // a gift is 20 of something they value from your pockets, worth about +8, once every 90 s, and worth less when they come often
  { name: 'gifts', run() {
    ST.run(2); const r = rivalOf('home'); r.contact = true; r.met = G.time; G.inv = {}; const none = rivalDo('home', 'gift'); G.inv = { 'iron-plate': 30, coal: 100, wood: 5 };
    const ok = rivalDo('home', 'gift'), rel1 = r.rel, plates = G.inv['iron-plate'], soon = rivalDo('home', 'gift'); ST.run(LINK.giftEvery + 1); const r0 = r.rel; const ok2 = rivalDo('home', 'gift'), d2 = r.rel - r0, coal = G.inv.coal;
    declareWar(r, 'you'); ST.run(91); const war = rivalDo('home', 'gift');
    return [!!none && ok === '' && ST.close(rel1, 8, 0.001) && plates === 10 && !!soon && ok2 === '' && ST.close(d2, 8 / (1 + (1 - 91 / 600) * 0.5), 0.01) && coal === 80 && !!war && r.news.length >= 2,
      `empty pockets: "${none.slice(0, 60)}..."; 20 iron plates: +${rel1.toFixed(1)}; again at once: "${soon}"; 90 s later 20 coal: +${d2.toFixed(2)} (5.61, the second in ten minutes); at war: "${war}"`];
  } },
  // they declare war at -60, unless a pact holds: then only at -90. A war you start costs you 15 with every other people
  { name: 'who-declares-war', run() {
    ST.run(2); const r = rivalOf('home'); r.contact = true; r.met = G.time; r.rel = -59; ST.run(2); const s1 = r.state; r.rel = -61; ST.run(2); const s2 = r.state, by = (ST.events('war')[0] || {}).by;
    ST.fresh(); ST.run(2); const q = rivalOf('home'); q.contact = true; q.met = G.time; rivalDo('home', 'pact'); q.rel = -80; ST.run(2); const p1 = q.state; q.rel = -91; ST.run(2); const p2 = q.state, treaty = q.treaty;
    ST.fresh(); ST.run(2); const z = rivalOf('home'); z.contact = true; G.rivals.other = { w: 'other', rel: 10, state: 'peace', name: 'the Others' }; rivalDo('home', 'war'); const other = G.rivals.other.rel, rel = z.rel; delete G.rivals.other;
    return [s1 === 'peace' && s2 === 'war' && by === 'them' && p1 === 'peace' && p2 === 'war' && treaty === null && other === -5 && rel === -60 && ST.events('war')[0].by === 'you', `no pact: ${s1} at -59, ${s2} at -61 (declared by ${by}); with a pact: ${p1} at -80, ${p2} at -91; you declare: relations ${rel}, another people 10 to ${other}`];
  } },
  // the climate accord: they will not talk while hostile; signing is worth +10 and +0.015 a second, and leaving costs 10
  { name: 'accord-sign-and-leave', run() {
    ST.run(2); const r = rivalOf('home'); r.contact = true; r.met = G.time; r.rel = -41; const no = rivalDo('home', 'accord'); r.rel = -20; const ok = rivalDo('home', 'accord'), rel = r.rel, twice = rivalDo('home', 'accord');
    ST.run(100); const up = r.rel - rel + (r.rel + rel) / 2 * LINK.cool * 100, ev = ST.events('accord')[0] || {}; const r1 = r.rel, left = rivalDo('home', 'leave-accord'), d = r.rel - r1, again = rivalDo('home', 'accord'), none = rivalDo('home', 'leave-accord');
    return [!!no && ok === '' && rel === -10 && !!twice && ST.close(up, 1.5, 0.1) && ev.cap === 6 && ev.grace === 600 && left === '' && d === -10 && /30 minutes/.test(again) && !!none && ST.events('accord-end')[0].why === 'left',
      `at -41: "${no.slice(0, 50)}..."; at -20 signed: ${rel} (cap ${ev.cap} points an hour each); 100 s of accord: +${up.toFixed(2)}; leaving: ${d}; new talks: "${again}"`];
  } },
  // under the accord your burners get filters: half the smoke for a quarter more fuel; their smoke is held to the cap and their growth slows
  { name: 'accord-filters', run() {
    const go = accord => { ST.fresh(); ST.yard({ power: false }); ST.run(2); const r = rivalOf('home'), w = curWorld(); r.contact = true; r.met = G.time; r.age = 4; r.ind = 30000; if (accord) rivalDo('home', 'accord');
      const fs = []; for (let i = 0; i < 4; i++) fs.push(ST.put('stone-furnace', i * 3, 4, 0, { fuel: { item: 'coal', n: 50 }, inp: { item: 'iron-ore', n: 100 } })); const e0 = w.emit || 0, i0 = r.ind; ST.run(200);
      return { smoke: w.emit - e0, fuel: fs.reduce((s, f) => s + (50 - f.fuel.n) * 4e6 - f.energy, 0), plates: fs.reduce((s, f) => s + ST.count(f, 'iron-plate'), 0), theirs: r.theirSmoke * 3600, raw: r.theirRaw * 3600, grew: r.ind - i0, cap: accordTheirCap(r) * 3600 }; };
    const a = go(false), b = go(true);
    return [a.plates === b.plates && ST.close(b.fuel / a.fuel, ACCORD.filterFuel, 0.02) && ST.close(b.smoke / a.smoke, ACCORD.filterSmoke, 0.02) && ST.close(a.theirs, a.raw, 0.001) && b.theirs <= b.cap + 1e-9 && b.theirs < a.theirs && b.grew < a.grew,
      `same ${a.plates} plates: fuel x${(b.fuel / a.fuel).toFixed(2)} (1.25), smoke x${(b.smoke / a.smoke).toFixed(3)} (0.5); their smoke ${a.theirs.toFixed(1)} points an hour without, ${b.theirs.toFixed(1)} with (cap ${b.cap.toFixed(1)}); their growth ${a.grew.toFixed(1)} against ${b.grew.toFixed(1)}`];
  } },
  // over the cap after the 10 minutes of grace: a warning at 2 minutes, broken at 5, relations -25, and no talks for an hour
  { name: 'accord-breach', run() {
    ST.yard({ w: 62, power: false }); ST.run(2); const r = rivalOf('home'), w = curWorld(); r.contact = true; r.met = G.time; rivalDo('home', 'accord');
    for (let i = 0; i < 20; i++) for (let j = 0; j < 6; j++) ST.put('stone-furnace', i * 3, 2 + j * 3, 0, { fuel: { item: 'coal', n: 5000 }, inp: { item: 'iron-ore', n: 50000 }, out: null });
    const keep = () => { r.rel = 20; for (const f of ST.kind('furnace')) f.out = null; return ST.events('accord-end').length > 0; };
    const warn = ST.until(() => { keep(); return ST.events('accord-warn').length > 0; }, 1500), rate = smokeRate(w) * 3600, relB = r.rel; const end = ST.until(keep, 600); const ev = ST.events('accord-end')[0] || {}, again = rivalDo('home', 'accord');
    return [rate > 6 && ST.close(warn, ACCORD.grace + ACCORD.warnAt, 0.03) && ST.close(warn + end, ACCORD.grace + ACCORD.breach, 0.03) && ev.why === 'breach' && ev.rel === -25 && !r.accord && /6[01] minutes/.test(again), `120 stone furnaces put out ${rate.toFixed(1)} points an hour (cap 6): warned ${warn.toFixed(0)} s after signing (720), broken at ${(warn + end).toFixed(0)} s (900), relations ${ev.rel}; "${again}"`];
  } },
  // if they turn hostile they walk out: the breach is theirs, and for half an hour a war you declare costs you nothing with other peoples
  { name: 'accord-they-walk-out', run() {
    ST.run(2); const r = rivalOf('home'); r.contact = true; r.met = G.time; rivalDo('home', 'accord'); ST.run(2); r.rel = -45; ST.run(2); const ev = ST.events('accord-end')[0] || {};
    G.rivals.other = { w: 'other', rel: 10, state: 'peace', name: 'the Others' }; rivalDo('home', 'war'); const other = G.rivals.other.rel; delete G.rivals.other; const war = ST.events('war')[0] || {};
    return [ev.why === 'them' && ev.rel === 0 && !r.accord && other === 10 && war.cause === true, `at -45 the accord ends (why: ${ev.why}, no penalty); the war you then declare: another people's relations stay ${other}`];
  } },
  // they offer talks themselves once climate damage reaches 20, at most every half hour
  { name: 'accord-offer', run() {
    ST.run(2); const r = rivalOf('home'), w = curWorld(); r.contact = true; r.met = G.time; w.climate = 19; ST.run(5); const a = ST.events('accord-offer').length; w.climate = 25; ST.run(5); const b = ST.events('accord-offer').length; ST.run(300); w.climate = 25; ST.run(5);
    return [a === 0 && b === 1 && ST.events('accord-offer').length === 1, `climate 19: ${a} offers; 25: ${b}; five minutes later still ${ST.events('accord-offer').length}`];
  } },
];
