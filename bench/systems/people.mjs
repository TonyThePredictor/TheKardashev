/* global G, ST, BUILD, N, E, S, W, PEOPLE, LINK, curWorld, rivalOf, moraleOf, popOf, homesOf, farmYield, peopleAccepts, peopleFeed, pickUp, stormDestroy, takeColonists, colonistsOn, moraleFactor, rivalMood, handInsert */
// People: homes, food, morale, what workers do for machines, and how people move between you and the rival.
export const PEOPLE_CASES = [
  // a fed cottage fills to 6; each person eats one food point a minute; bread is 4 points, grain 1, a meal pack 6
  { name: 'cottage-fills-and-eats', run() {
    ST.yard({ power: false }); ST.techs('housing'); const h = ST.put('cottage', 4, 4, 0, { inv: { bread: 100 } }); const t = ST.until(() => h.pop >= 6, 600); const b0 = h.inv.bread; ST.run(600); const ate = b0 - h.inv.bread;
    const g = ST.put('cottage', 10, 4, 0, { inv: { grain: 200 }, pop: 6 }), m = ST.put('cottage', 16, 4, 0, { inv: { 'meal-pack': 100 }, pop: 6 }); ST.run(600);
    return [t > 30 && t < 200 && h.pop === 6 && ate === 15 && 200 - g.inv.grain === 60 && 100 - m.inv['meal-pack'] === 10 && !h.hungry, `empty to 6 people in ${t.toFixed(0)} s; then in ten minutes six people eat ${ate} bread (15), or ${200 - g.inv.grain} grain (60), or ${100 - m.inv['meal-pack']} meal packs (10)`];
  } },
  // out of food: hungry (-35 morale), people leave at 2% a second or more, and a warning comes once
  { name: 'hunger', run() {
    ST.yard({ power: false }); const h = ST.put('cottage', 4, 4, 0, { inv: { bread: 1 }, pop: 6, mor: 60 }); ST.run(30); const fed = h.hungry; const t = ST.until(() => h.hungry, 300); ST.run(30); const why = (h.why.find(x => x[0] === 'Hungry') || [])[1], pop = h.pop, mor = h.mor;
    ST.run(200); const warn = ST.events('people').filter(e => /Hunger/.test(e.html)).length;
    return [!fed && t > 0 && why === -35 && pop < 4 && mor < 40 && h.pop === 0 && warn === 1, `one loaf lasts ${(30 + t).toFixed(0)} s; then: Hungry ${why}, ${pop.toFixed(1)} people left after 30 s (morale ${mor.toFixed(0)}), nobody after 4 minutes; ${warn} warning`];
  } },
  // a home takes food by inserter or by hand up to 20 minutes' worth; a market hall hands food to every home within 12 tiles and no further
  { name: 'pantry-and-market', run() {
    ST.yard({ w: 50, power: false }); const near = ST.put('cottage', 4, 4, 0, { pop: 6 }), far = ST.put('cottage', 30, 4, 0, { pop: 6 }), m = ST.put('market-hall', 10, 4, 0, { inv: { bread: 200 } });
    const c = ST.put('chest', 40, 8, 0, { inv: { bread: 200 } }); ST.put('burner-inserter', 41, 8, E, { fuel: { item: 'coal', n: 5 } }); const fed = ST.put('cottage', 42, 8, 0, { pop: 0.4 });
    ST.run(120); const full = (fed.inv.bread || 0) * 4 + (fed.eat < 0 ? 0 : 0), a = peopleAccepts(fed, 'bread'), coalNo = peopleAccepts(fed, 'coal'); G.inv = { grain: 500 }; const byHand = peopleFeed(near, 'grain');
    return [near.inv.bread > 0 && !near.hungry && near.pop === 6 && far.pop < 1 && !(far.inv && far.inv.bread) && full >= 116 && full <= 120 && !a && !coalNo && byHand > 0 && byHand < 200, `home 6 tiles from the market: ${near.inv.bread} bread on the shelf; home 20 tiles away: ${far.pop.toFixed(1)} of 6 people left; an inserter filled a pantry to ${full} food points (120 = 20 minutes for 6) and stopped; by hand ${byHand} grain went in before it was full`];
  } },
  // a farm grows a grain every 4 s on Ember, holds 50, yields less as the climate suffers, half in a dust storm and nothing in acid rain; a greenhouse does not care
  { name: 'farms', run() {
    ST.yard(); const w = curWorld(); const f = ST.put('farm', 2, 4), gh = ST.put('greenhouse', 8, 4); ST.power(gh); ST.run(10); const draw = w.nets.get(gh.net).demand; ST.run(50.1); const a = f.inv.grain, g = gh.inv.grain; ST.run(200); const full = f.inv.grain, st = f.status;
    f.inv = {}; gh.inv = {}; w.climate = 60; const y60 = farmYield(w, f), g60 = farmYield(w, gh); w.climate = 0; ST.storm('dust'); const yd = farmYield(w, f); ST.run(1); w.wx.cur = null; ST.storm('acid'); ST.run(1); const ya = farmYield(w, f), sta = f.status, ga = farmYield(w, gh);
    return [a === 15 && g === 50 && ST.close(draw, 400e3, 0.01) && full === 50 && st === 'blocked' && y60 === 0.5 && g60 === 1 && yd === 0.5 && ya === 0 && sta === 'stormcrop' && ga === 1, `a minute: farm ${a} grain (15), greenhouse ${g} (50, on ${draw / 1e3} kW); the farm stops at ${full} (${st}); yield at 60% climate damage x${y60}, in dust x${yd}, in acid rain x${ya} (${sta}); greenhouse x${ga} throughout`];
  } },
  // what moves morale: taverns (+12 within 9), smoke (-4 a smoky building within 5), no power, food variety, climate, storms, mourning
  { name: 'morale-reasons', run() {
    ST.yard({ w: 64, power: false }); const w = curWorld(); const home = (x, set) => ST.put('cottage', x, 10, 0, { pop: 6, inv: { bread: 100 }, ...set });
    const plain = home(2), tav = home(20), smoky = home(36), varied = home(46, { inv: { bread: 50, grain: 50, 'meal-pack': 50 } }), row = ST.put('row-houses', 56, 10, 0, { pop: 24, inv: { bread: 400 } });
    ST.put('tavern', 23, 10); for (let i = 0; i < 3; i++) ST.put('stone-furnace', 34 + i * 2, 13, 0, { fuel: { item: 'coal', n: 50 }, inp: { item: 'iron-ore', n: 100 } });
    ST.run(120); const why = h => Object.fromEntries(h.why), p = why(plain), t = why(tav), s = why(smoky), v = why(varied), r = why(row), mor = [plain.mor, tav.mor, smoky.mor];
    w.climate = 30; ST.storm('dust'); ST.run(2); const c = why(plain);
    return [p.Fed === 10 && t['Taverns and towers'] === 12 && !p['Taverns and towers'] && s.Smoke === -12 && !p.Smoke && v['Varied food'] === 10 && r['No power'] === -15 && c['Climate damage'] === -9 && c.Storm === -10 && ST.close(mor[0], 60, 0.01) && ST.close(mor[1], 72, 0.01) && ST.close(mor[2], 48, 0.01),
      `fed +${p.Fed}; a tavern +${t['Taverns and towers']}; three working stone furnaces beside the home ${s.Smoke}; three kinds of food +${v['Varied food']}; row houses without power ${r['No power']}; 30% climate damage ${c['Climate damage']}, a storm ${c.Storm}; morale settles at: plain ${mor[0].toFixed(0)}, tavern ${mor[1].toFixed(0)}, smoky ${mor[2].toFixed(0)}`];
  } },
  // lit homes: row houses draw 100 kW when lived in and 5 kW empty; a broadcast tower cheers homes within 20 tiles only when powered
  { name: 'homes-and-towers-on-power', run() {
    const go = power => { ST.fresh(); ST.yard({ w: 50, power }); const w = curWorld(); const lived = ST.put('row-houses', 4, 6, 0, { pop: 24, inv: { bread: 400 } }), empty = ST.put('row-houses', 10, 6), far = ST.put('cottage', 40, 6, 0, { pop: 6, inv: { bread: 100 } }), tw = ST.put('broadcast-tower', 16, 6);
      if (power) ST.power(lived, empty, tw); ST.run(60); const net = power ? w.nets.get(lived.net) : null; return { demand: net ? net.demand : 0, cheer: Object.fromEntries(lived.why)['Taverns and towers'] || 0, farCheer: Object.fromEntries(far.why)['Taverns and towers'] || 0, np: Object.fromEntries(lived.why)['No power'] || 0, pop: empty.pop }; };
    const a = go(true), b = go(false);
    return [ST.close(a.demand, 100e3 + 5e3 + 300e3, 0.03) && a.cheer === 15 && a.farCheer === 0 && a.np === 0 && b.cheer === 0 && b.np === -15, `powered: the three draw ${(a.demand / 1e3).toFixed(0)} kW (100 lived in + 5 empty + 300 tower), tower +${a.cheer} (a home 24 tiles off: +${a.farCheer}); unpowered: tower +${b.cheer}, homes ${b.np}`];
  } },
  // content workers speed up machines within reach of their home (a full cottage at morale 60: +5.5% within 7 tiles); on strike they slow them
  { name: 'workers-speed-machines', run() {
    const go = (pop, mor) => { ST.fresh(); ST.yard(); const h = ST.put('cottage', 10, 6, 0, { pop, mor, inv: { bread: 100 } }); const mk = x => ST.put('assembler', x, 6, 0, { recipe: 'iron-gear', inv: { 'iron-plate': 800 } }), near = mk(13), far = mk(24); ST.power(near, far);
      let nn = 0, fn = 0; const hold = () => { h.mor = mor; h.pop = pop; if (near.out) { nn += near.out.n; near.out = null; } if (far.out) { fn += far.out.n; far.out = null; } }; ST.until(() => { hold(); return false; }, 2); nn = fn = 0; ST.until(() => { hold(); return false; }, 240);
      return { near: nn, far: fn, work: near.boost && near.boost.work, farWork: (far.boost && far.boost.work) || 0, jobs: (h.jobs || []).length }; };
    const a = go(6, 60), b = go(6, 10), c = go(3, 100);
    return [ST.close(a.work, 0.055, 0.001) && a.farWork === 0 && ST.close(a.near / a.far, 1.055, 0.02) && a.jobs === 1 && ST.close(b.work, -0.025, 0.001) && b.near < b.far && ST.close(c.work, 0.05 * 0.5 * 1.5, 0.001) && moraleFactor(25) === 0 && moraleFactor(50) === 1,
      `full cottage, morale 60: +${(a.work * 100).toFixed(1)}% (gears ${a.near} against ${a.far} out of reach); on strike at morale 10: ${(b.work * 100).toFixed(1)}% (${b.near} against ${b.far}); half full at morale 100: +${(c.work * 100).toFixed(2)}%`];
  } },
  // many homes stack on one machine, up to +50%; strikes stack down to -30%
  { name: 'worker-boost-limits', run() {
    const go = mor => { ST.fresh(); ST.yard({ power: false }); const a = ST.put('assembler', 12, 8); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) ST.put('row-houses', 2 + i * 4, 2 + j * 10, 0, { pop: 24, mor, powered: true }); ST.tick(2); return a.boost.work; };
    const hi = go(100), lo = go(0);
    return [hi === PEOPLE.maxBoost && lo === PEOPLE.minBoost, `12 full row houses round one assembler: at morale 100 +${hi * 100}% (the cap), at morale 0 ${lo * 100}% (the floor)`];
  } },
  // a home destroyed with people in it: they are lost and the planet mourns; a home you pick up: its people move to the other homes
  { name: 'losing-a-home', run() {
    ST.yard({ power: false }); const a = ST.put('cottage', 4, 4, 0, { pop: 6, inv: { bread: 50 } }), b = ST.put('cottage', 10, 4, 0, { pop: 2, inv: { bread: 50 } }), c = ST.put('cottage', 16, 4, 0, { pop: 0, inv: { bread: 50 } }); ST.run(2);
    G.player.x = a.x - 1; G.player.y = a.y; pickUp(a); const moved = b.pop + c.pop, lost0 = G.stats.peopleLost || 0; ST.run(2);
    stormDestroy(ST.P, b, 'lightning'); const lost = G.stats.peopleLost || 0; ST.run(2); const why = Object.fromEntries(c.why).Mourning, ev = ST.events('people').filter(e => /lost/.test(e.html)).length;
    return [ST.close(moved, 8, 0.02) && lost0 === 0 && lost === 6 && why <= -7 && ev === 1 && G.inv.cottage >= 1, `picked up a home of 6: the other two now hold ${moved.toFixed(1)} (8), nobody lost; lightning takes a home of 6: ${lost} lost, mourning ${why} in the homes left`];
  } },
  // the first four settlers come from the rival once you have met and a cottage stands; they cost the rival industry and a little goodwill
  { name: 'first-settlers', run() {
    ST.yard({ power: false }); const h = ST.put('cottage', 4, 4), h2 = ST.put('cottage', 8, 4); ST.run(130); const unmet = popOf(curWorld());
    const r = ST.meet(0), i0 = (r.ind = 100); const t = ST.until(() => ST.events('people').some(e => /Settlers/.test(e.html)), 70); const pop = h.pop + h2.pop, d = r.ind - i0, rel = r.rel; ST.run(1);
    return [unmet === 0 && t >= 0 && pop === 4 && r.settled && d < -6 && d >= -12 && rel < -1.9 && rel > -2.1 && G.stats.settlers === 4, `unmet, an unfed empty cottage stays empty; met: ${pop} settlers within ${t.toFixed(0)} s, their industry ${d.toFixed(1)}, relations ${rel.toFixed(2)}`];
  } },
  // after that families move over while your morale is 10 above theirs; allies do not resent it; nobody moves in a war
  { name: 'migration-by-morale', run() {
    const go = (mor, treaty, war) => { ST.fresh(); ST.yard({ power: false }); const hs = [0, 1, 2, 3].map(i => ST.put('row-houses', 2 + i * 4, 4, 0, { pop: i ? 0 : 12, mor, powered: true, inv: i ? {} : { bread: 400 } })); const r = ST.meet(0); r.settled = true; r.ind = 500; r.treaty = treaty; if (war) r.state = 'war';
      const theirs = rivalMood(r, curWorld()); const p0 = popOf(curWorld()); r.raidAt = 1e9; ST.until(() => { hs[0].mor = mor; r.rel = war ? -70 : 0; return G.time % 60 < 0.02 && G.time > 60; }, 70); ST.tick(2); return { came: (G.stats.settlers || 0), ind: r.ind, theirs, news: (r.news || []).length }; };
    const a = go(75, null), b = go(65, null), c = go(95, 'alliance'), d = go(95, null, true);
    return [a.theirs === 60 && a.came === 3 && a.news === 1 && b.came === 0 && c.came === 5 && c.news === 0 && d.came === 0, `their morale ${a.theirs}; yours 75: ${a.came} move over (and they resent it); yours 65: ${b.came}; yours 95 with an alliance: ${c.came}, no resentment; at war: ${d.came}`];
  } },
  // on strike (morale under 25) a twentieth of your people leave for the rival each minute, and its industry grows
  { name: 'defectors', run() {
    ST.yard({ power: false }); const hs = [0, 1].map(i => ST.put('row-houses', 2 + i * 4, 4, 0, { pop: 24, mor: 10, powered: true, inv: { bread: 400 } })); const r = ST.meet(0); r.settled = true; r.ind = 500; r.buildAt = 1e9;
    ST.until(() => { for (const h of hs) h.mor = 10; return (G.stats.defectors || 0) > 0; }, 70); const left = G.stats.defectors, pop = popOf(curWorld()), strike = ST.events('people').filter(e => /Strike/.test(e.html)).length;
    return [left === 2 && pop < 46.5 && r.ind > 505 && strike === 1, `48 people at morale 10: ${left} leave in the first minute (${pop.toFixed(1)} stay), the rival's industry rises to ${r.ind.toFixed(1)}; ${strike} strike warning`];
  } },
  // a colony pod takes 20 colonists, drawn from every home in proportion
  { name: 'colonists-leave-evenly', run() {
    ST.yard({ power: false }); const a = ST.put('row-houses', 2, 4, 0, { pop: 24 }), b = ST.put('cottage', 8, 4, 0, { pop: 6 }); const n = colonistsOn(curWorld()); takeColonists(curWorld(), 20);
    return [n === 30 && ST.close(a.pop, 8, 0.001) && ST.close(b.pop, 2, 0.001), `30 people; after a pod leaves: ${a.pop.toFixed(1)} of 24 and ${b.pop.toFixed(1)} of 6 stay`];
  } },
  // homes underground work but people miss the sky; trees near a home lift it
  { name: 'no-sky-and-trees', run() {
    ST.yard({ power: false }); const P = ST.P, h = ST.put('cottage', 20, 10, 0, { pop: 6, inv: { bread: 100 } }); for (let i = 0; i < 5; i++) P.feat[P.idx(ST.X0 + 18 + i, ST.Y0 + 8)] = 1; ST.run(3); const trees = Object.fromEntries(h.why)['Trees nearby'];
    const st = ST.put('mine-stairs', 30, 10); const L = G.layers[1]; ST.ground(st.x - 4, st.y - 4, 9, 9, L); const u = L.place('cottage', st.x + 2, st.y, 0); u.pop = 6; u.inv = { bread: 100 }; ST.run(3); const sky = Object.fromEntries(u.why)['No sky'];
    return [trees === 5 && sky === -10, `five trees by the home +${trees}; a home a level down: No sky ${sky}`];
  } },
];
