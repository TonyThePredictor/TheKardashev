/* global G, ST, BUILD, N, E, S, W, RIVAL, RAID, LINK, TRIBUTE, curWorld, rivalOf, rivalHall, rivalEnts, rivalDo, declareWar, raid, warScore, hpMax, hpOf, squadStats, squadCost, sendSquads, stormDestroy, TECHS, techAvailable, rivalPeople, PEOPLE */
// Raids and war: the warning, bounded raids, towers and walls, blackouts, barracks and squads, surrender, tribute, trade, and losing.
export const WAR = [
  // turning hostile (below -40) they say so, the first raid comes 90 s later for your building nearest their capital,
  // four spearmen who raze three buildings and go home
  { name: 'ultimatum-raid-and-budget', run() {
    ST.yard({ power: false }); for (let i = 0; i < 10; i++) ST.put('chest', 30 + (i % 5), 10 + (i / 5 | 0)); const r = ST.meet(-45), keep = () => { r.rel = -45; };
    const t0 = G.time, tu = ST.until(() => { keep(); return ST.events('ultimatum').length > 0; }, 5), ul = ST.events('ultimatum')[0] || {};
    const tr = ST.until(() => { keep(); return ST.events('raid').length > 0; }, 120), ev = ST.events('raid')[0] || {}, us = G.units.filter(u => u.side === 'rival'), u0 = us[0] || {};
    const yours = [...ST.P.ents.values()].filter(e => !e.rid), near = yours.reduce((b, e) => Math.hypot(e.x - r.hx - 2.5, e.y - r.hy - 2.5) < Math.hypot(b.x - r.hx - 2.5, b.y - r.hy - 2.5) ? e : b), n0 = yours.length;
    const to = ST.until(() => { keep(); return ST.events('raidover').length > 0; }, 300), over = ST.events('raidover')[0] || {}, lost = n0 - [...ST.P.ents.values()].filter(e => !e.rid).length;
    return [ul.in === 90 && ST.close(tr, 90, 0.03) && ev.n === 4 && ev.budget === 3 && us.length === 4 && u0.kind === 'spear' && u0.hp === 40 && u0.dmg === 5 && ev.x === near.x && ev.y === near.y && over.why === 'budget' && over.razed === 3 && lost === 3 && !G.units.length && curWorld().raiders === false,
      `warned ${tu.toFixed(0)} s after turning hostile ("in ${ul.in} s"); the raid ${tr.toFixed(0)} s later: ${ev.n} ${u0.kind}men (${u0.hp} hp, ${u0.dmg} damage) for the building nearest their capital, meaning to raze ${ev.budget}; over after ${to.toFixed(0)} s: ${over.razed} razed, why: ${over.why}; ${lost} of your buildings gone`];
  } },
  // relations back above -40 before the raid sets out: it is called off; during a raid: the raiders turn round at once
  { name: 'raid-called-off', run() {
    ST.yard({ power: false }); for (let i = 0; i < 6; i++) ST.put('chest', 30 + i, 10); const r = ST.meet(-45); ST.run(30); r.rel = -30; ST.run(120); const off = ST.events('ultimatum-off').length, raids = ST.events('raid').length;
    r.rel = -45; ST.until(() => { r.rel = -45; return ST.events('raid').length > 0; }, 200); ST.run(10); r.rel = -30; const home = ST.until(() => ST.events('raidover').length > 0, 120), over = ST.events('raidover')[0] || {};
    return [off === 1 && raids === 0 && over.why === 'relations' && over.razed === 0 && ST.kind('chest').length === 6 && home > 0, `back to -30 inside the 90 s: ${off} "called off" notice, ${raids} raids; back to -30 ten seconds into a raid: over in ${home.toFixed(0)} s, why: ${over.why}, ${over.razed} razed`];
  } },
  // no raid in the first four minutes after you meet, however hostile
  { name: 'no-raid-right-after-meeting', run() {
    ST.yard({ power: false }); ST.put('chest', 30, 10); ST.tick(2); const r = rivalOf('home'); r.contact = true; r.met = G.time; ST.until(() => { r.rel = -45; return false; }, 235); const early = ST.events('raid').length;
    const t = ST.until(() => { r.rel = -45; return ST.events('raid').length > 0; }, 300);
    return [early === 0 && t >= 0, `hostile from the first second: ${early} raids in 235 s; the first comes ${(235 + t).toFixed(0)} s after meeting`];
  } },
  // raids grow with their age and with each raid before, in up to three columns, and at war they bring four more
  { name: 'raid-sizes', run() {
    ST.yard({ power: false }); ST.put('chest', 30, 10); const r = ST.meet(-45); const go = (age, raids, war) => { G.units = []; r.age = age; r.raids = raids; r.state = war ? 'war' : 'peace'; r.raid = null; const n0 = G.events.length; raid(r); const ev = G.events.slice(n0).find(e => e.type === 'raid'), u = G.units[0]; return [ev.n, ev.cols, u.kind, Math.round(u.hp), +u.dmg.toFixed(1), ev.budget, G.units.length].join('/'); };
    const a = go(0, 0, false), b = go(1, 2, false), c = go(2, 5, true), d = go(4, 9, true); r.state = 'peace'; G.units = []; r.raid = null; r.age = 0;
    return [a === '4/1/spear/40/5/3/4' && b === '11/2/rifle/144/14.1/7/11' && c === '24/3/motor/314/26/0/24' && d === '30/3/drone/846/55.9/0/30', `number/columns/kind/hp/damage/budget: first raid ${a}; age 1, third raid ${b}; age 2 at war ${c}; age 4 at war ${d}`];
  } },
  // a gun tower with rounds shoots raiders within 11 tiles (4 rounds a spearman); with none it says so and falls
  { name: 'gun-tower', run() {
    const go = rounds => { ST.fresh(); ST.yard({ power: false }); const c = ST.put('chest', 34, 10), t = ST.put('gun-tower', 31, 10, 0, { inv: rounds ? { rounds } : {} }); for (let i = 0; i < 4; i++) ST.put('chest', 30 + i, 14); const r = ST.meet(-45); r.raidAt = 0; r.wasHostile = true;
      ST.run(1); const idle = t.status; ST.until(() => { r.rel = -45; return ST.events('raidover').length > 0; }, 300); const over = ST.events('raidover')[0] || {}; return { idle, used: rounds - ((t.inv && t.inv.rounds) || 0), why: over.why, razed: over.razed, tower: ST.P.ents.has(t.id), chest: ST.P.ents.has(c.id) }; };
    const a = go(50), b = go(0);
    return [a.idle === 'armed' && a.used === 16 && a.why === 'beaten' && a.razed === 0 && a.tower && a.chest && b.idle === 'noammo' && b.razed === 3 && b.why === 'budget', `50 rounds: ${a.idle}, ${a.used} fired (16), raid ${a.why}, ${a.razed} razed; no rounds: ${b.idle}, ${b.razed} razed, tower stands: ${b.tower}`];
  } },
  // a laser tower needs no rounds but 1.5 MW while it fires; unpowered it does nothing. A stone wall in the way has to be broken first
  { name: 'laser-tower-and-walls', run() {
    const go = power => { ST.fresh(); ST.yard({ power }); const w = curWorld(); const c = ST.put('chest', 20, 10), t = ST.put('laser-tower', 17, 10); if (power) ST.power(t); for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if (i === 0 || j === 0 || i === 8 || j === 8) ST.put('stone-wall', 14 + i, 6 + j);
      const r = ST.meet(-45); r.raidAt = 0; r.wasHostile = true; ST.run(1); const idle = power ? w.nets.get(t.net).demand : 0; let peak = 0;
      ST.until(() => { r.rel = -45; if (power) peak = Math.max(peak, w.nets.get(t.net).demand); return ST.events('raidover').length > 0; }, 400); const over = ST.events('raidover')[0] || {};
      return { idle, peak, st: t.status, why: over.why, razed: over.razed, walls: ST.kind('wall').length, chest: ST.P.ents.has(c.id) }; };
    const a = go(true), b = go(false);
    return [a.idle === 0 && ST.close(a.peak, 1.5e6, 0.01) && a.why === 'beaten' && a.walls === 32 && a.chest && b.why === 'budget' && b.walls === 29 && b.chest, `powered: ${a.idle} W waiting, ${a.peak / 1e6} MW firing, raid ${a.why}, ${a.walls} of 32 wall pieces stand; unpowered: raid over by ${b.why}, ${b.walls} wall pieces left and the chest inside ${b.chest ? 'untouched' : 'gone'}`];
  } },
  // hostile, they strike when you are weak: a blackout (under half your demand met for 3 s) or a storm brings the next raid to 15 s, once in 5 minutes
  { name: 'blackout-and-storm-invite-raids', run() {
    const go = weak => { ST.fresh(); ST.yard({ power: false }); const w = curWorld(); ST.put('solar-panel', 2, 4); ST.put('pole', 5, 5);
      const r = ST.meet(-45); r.wasHostile = true; r.warnedAt = G.time - 200; r.raidAt = G.time + 5000; ST.until(() => { r.rel = -45; return false; }, 20); const calm = ST.events('raid').length;
      if (weak === 'blackout') { for (let i = 0; i < 3; i++) ST.put('scrubber', 6 + i * 4, 4); } else ST.storm('dust');
      const t = ST.until(() => { r.rel = -45; return ST.events('raid').length > 0; }, 120), ev = ST.events('raid')[0] || {}; r.raidAt = G.time + 5000; G.units = []; ST.until(() => { r.rel = -45; return false; }, 200);
      return { calm, t, weak: ev.weak, dark: w.dark, again: ST.events('raid').length }; };
    const a = go('blackout'), b = go('storm');
    return [a.calm === 0 && a.weak === 'blackout' && a.t > 15 && a.t < 25 && a.again === 1 && b.weak === 'storm' && b.t > 14 && b.t < 20 && b.again === 1, `blackout: raid ${a.t.toFixed(0)} s later (why: ${a.weak}), and no second one in the next 200 s (${a.again}); dust storm: raid ${b.t.toFixed(0)} s later (why: ${b.weak})`];
  } },
  // barracks: a squad costs 20 rounds and 10 iron plates and takes 15 s; ten wait inside; research makes them motor columns, then drones
  { name: 'barracks-train-squads', run() {
    ST.yard({ power: false }); const b = ST.put('barracks', 4, 4, 0, { inv: { rounds: 260, 'iron-plate': 130 } }), e = ST.put('barracks', 12, 4, 0, { inv: { rounds: 19, 'iron-plate': 100 } }); const r = ST.meet(0);
    const none = rivalDo('home', 'attack'); ST.run(31); const two = b.garrison, st = e.status; ST.run(140); const ten = b.garrison, full = b.status, left = b.inv.rounds;
    const s0 = squadStats(), c0 = JSON.stringify(squadCost()); ST.techs('motor-columns'); const s1 = squadStats(), c1 = JSON.stringify(squadCost()); ST.techs('combat-drones'); const s2 = squadStats(), c2 = JSON.stringify(squadCost());
    return [!!none && two === 2 && st === 'noinput' && ten === 10 && full === 'garrisonfull' && left === 60 && s0.kind === 'militia' && s0.hp === 60 && s0.dmg === 8 && s1.kind === 'motor' && s1.hp === 150 && s2.kind === 'drone' && s2.hp === 360 && s2.dmg === 48 && /engine-unit/.test(c1) && /"drone":2/.test(c2),
      `no squads: "${none}"; 2 squads in 31 s, 10 after 171 s and then ${full} with ${left} rounds unspent; 19 rounds: ${st}; militia ${s0.hp} hp/${s0.dmg}, motor columns ${s1.hp}/${s1.dmg} (${c1}), drones ${s2.hp}/${s2.dmg} (${c2})`];
  } },
  // war: squads march on their land and take it apart; every building counts toward surrender, and a fallen capital ends it
  { name: 'war-to-surrender', run() {
    ST.yard({ power: false }); ST.techs('combat-drones'); const bs = [0, 1, 2].map(i => ST.put('barracks', 4 + i * 6, 4, 0, { garrison: 10 })); ST.run(600); const r = ST.meet(0), es = rivalEnts(r).length, hall = rivalHall(r);
    rivalDo('home', 'war'); const sent = rivalDo('home', 'attack'), n = G.units.filter(u => u.side === 'you').length, ev = ST.events('attack')[0] || {};
    let peak = 0; const t = ST.until(() => { peak = Math.max(peak, r.score); return r.surrender; }, 900), left = rivalEnts(r).length, raiders = G.units.filter(u => u.side === 'rival').length;
    const early = rivalDo('home', 'bogus'); ST.run(120); const quiet = ST.events('raid').filter(e => e.id === 'home').length;
    return [sent === '' && n === 30 && ev.n === 30 && bs.every(b => b.garrison === 0) && t > 0 && r.score === 100 && ST.events('surrender').length === 1 && ST.P.ents.has(hall.id) && hall.hp === 1 && raiders === 0 && left < es && early === 'Unknown action.' && r.state === 'war',
      `30 drone squads sent; they surrender after ${t.toFixed(0)} s with ${left} of ${es} buildings standing; the capital stands at ${hall.hp} hp; raiders left: ${raiders}; raids in all: ${quiet}`];
  } },
  // after surrender: assimilate (their cheapest open research is yours, the capital pays tribute every 10 s and houses their people) or raze (nothing left)
  { name: 'assimilate-or-raze', run() {
    ST.yard({ power: false }); ST.techs('automation'); ST.run(300); const r = ST.meet(0); const no = rivalDo('home', 'assimilate'); rivalDo('home', 'war'); warScore(r, 100);
    const open = TECHS.filter(techAvailable).sort((a, b) => a.units - b.units).slice(0, 2).map(t => t.name).join(); const ok = rivalDo('home', 'assimilate'), ev = ST.events('assimilated')[0] || {}, left = rivalEnts(r).map(e => e.type).join(), h = rivalHall(r);
    const learnt = ev.techs.every(n => TECHS.find(t => t.name === n && G.tech.done[t.id])) && ST.events('research').length === 2; ST.run(31); const inv = JSON.stringify(h.inv), pop = h.pop; ST.run(2100); const cap = Math.max(...Object.values(h.inv));
    ST.fresh(); ST.run(300); const q = ST.meet(0); rivalDo('home', 'war'); warScore(q, 100); rivalDo('home', 'raze'); ST.run(60); const gone = q.state, rest = [...G.planet.ents.values()].filter(e => e.rid).length, wiped = (ST.events('wiped')[0] || {}).how;
    return [!!no && ok === '' && r.state === 'assimilated' && r.how === 'war' && ev.techs.join() === open && learnt && left === 'rival-hall' && h.hp === 3000 && inv === '{"iron-plate":6,"copper-plate":6,"coal":6,"stone-brick":6}' && pop === 60 && cap === 400 && gone === 'gone' && rest === 0 && wiped === 'raze',
      `before surrender: "${no}"; assimilated: you learn ${ev.techs.join(' and ')}; only the ${left} stands, repaired; 31 s of tribute: ${inv}, stopping at ${cap} each; ${pop} new citizens. Razed instead: state ${gone}, ${rest} of their buildings left`];
  } },
  // what their scholars bring: an age research counts as reaching that age; never one of an either-or pair, never a repeating research
  { name: 'assimilation-research', run() {
    ST.tick(2); const r = ST.meet(0); r.age = 3; for (const t of TECHS) if (!t.repeat && !t.age && !t.excl) G.tech.done[t.id] = true; rivalDo('home', 'war'); warScore(r, 100); rivalDo('home', 'assimilate');
    const got = ST.events('assimilated')[0].techs.join(', '), ages = ST.events('age').map(e => e.id).join();
    return [got === 'Industrial Revolution, Computing, Rocketry' && G.age === 3 && ages === 'industrial,computer,space' && !G.tech.done['bounded-ai'] && !G.tech.done['self-improvement'] && !G.tech.done['mining-yield'], `an age-3 people with only the age researches left open: you learn ${got}; your age is now ${G.age} (${ages}); the AI choice is still yours`];
  } },
  // inserters take tribute out of an assimilated capital, and its people speed up machines within 14 tiles
  { name: 'tribute-by-inserter', run() {
    ST.run(100); const r = ST.meet(0); rivalDo('home', 'war'); warScore(r, 100); rivalDo('home', 'assimilate'); const P = G.planet, h = rivalHall(r); ST.ground(h.x - 12, h.y - 6, 12, 16);
    const rc = P.place('fusion-reactor', h.x - 11, h.y - 5, 0); rc.fuel = { item: 'fusion-cell', n: 100 }; P.place('pole', h.x - 6, h.y - 2, 0); P.place('pole', h.x - 3, h.y + 1, 0);
    P.place('inserter', h.x - 1, h.y + 2, W); const c = P.place('chest', h.x - 2, h.y + 2, 0); const a = P.place('assembler', h.x - 6, h.y + 3, 0); a.recipe = 'iron-gear'; a.inv = { 'iron-plate': 400 }; P.place('pole', h.x - 3, h.y + 5, 0);
    ST.run(120); const got = Object.values(c.inv).reduce((s, n) => s + n, 0), boost = a.boost && a.boost.work;
    return [got > 50 && ST.close(boost, PEOPLE.hallWork * 1.1, 0.02), `two minutes: the inserter took ${got} tribute goods out of their capital; an assembler beside it works ${(boost * 100).toFixed(0)}% faster (their people)`];
  } },
  // you lose the war when the score reaches -100: every building of yours they raze counts, and then the game stops
  { name: 'losing-the-war', run() {
    ST.yard({ power: false }); for (let i = 0; i < 5; i++) ST.put('chest', 30 + i, 10); const r = ST.meet(0); declareWar(r, 'them'); const first = r.raidAt - G.time;
    ST.until(() => ST.kind('chest').length === 0, 300); const score = r.score, n = (ST.events('raid')[0] || {}).n, bud = (ST.events('raid')[0] || {}).budget;
    warScore(r, -100); const lost = G.lost && G.lost.by, t0 = G.time; ST.run(5); const stopped = G.time === t0;
    return [ST.close(first, 20, 0.01) && n === 8 && bud === 0 && score <= -5.5 && score > -40 && lost === 'home' && stopped && ST.events('lost').length === 1, `they declare: first raid in ${first.toFixed(0)} s with ${n} raiders and no limit; 5 chests razed: score ${score.toFixed(1)}; at -100: lost to ${lost}, and the clock stands still (${stopped})`];
  } },
  // peace: they refuse while winning; otherwise the fighting stops, relations rise to -30 and raids pause for 5 minutes
  { name: 'peace', run() {
    ST.yard({ power: false }); ST.put('chest', 30, 10); const r = ST.meet(0); const no0 = rivalDo('home', 'peace'); rivalDo('home', 'war'); r.score = -20; const no = rivalDo('home', 'peace'); r.score = 0; raid(r); const n = G.units.length;
    const ok = rivalDo('home', 'peace'); ST.run(1); const after = G.units.length; ST.run(200);
    return [!!no0 && !!no && n === 8 && ok === '' && after === 0 && r.state === 'peace' && r.rel >= -30 && r.rel < -25 && ST.events('raid').length === 1 && ST.events('peace').length === 1 && ST.kind('chest').length === 1, `not at war: "${no0}" losing: "${no}" then peace: ${n} raiders gone, relations ${r.rel.toFixed(1)}, no raid in the next 200 s`];
  } },
  // squads and raiders fight each other when they meet, and a kill counts toward the war
  { name: 'squads-fight-raiders', run() {
    ST.yard({ power: false }); ST.techs('combat-drones'); const b = ST.put('barracks', 30, 8, 0, { garrison: 10 }); const r = ST.meet(0); rivalDo('home', 'war'); r.buildAt = 1e9; raid(r); const raiders = G.units.length; sendSquads('home');
    const t = ST.until(() => !G.units.some(u => u.side === 'rival'), 200), yours = G.units.filter(u => u.side === 'you').length;
    return [raiders === 8 && t > 0 && yours === 10 && r.score >= 8, `8 raiders against 10 drone squads: all raiders dead after ${t.toFixed(0)} s, ${yours} squads left, war score ${r.score}`];
  } },
  // a trade post sells up to 20 goods every 10 s, fills with what they sell back, and trade raises relations; not unmet, not at war
  { name: 'trade-post', run() {
    ST.yard({ power: false }); const t = ST.put('trade-post', 4, 4, 0, { inv: { 'iron-plate': 30 } }), c = ST.put('chest', 8, 6); ST.put('burner-inserter', 7, 6, E, { fuel: { item: 'coal', n: 5 } }); ST.run(11); const unmet = t.status;
    const r = ST.meet(0); ST.run(10); const rel = r.rel, left = t.inv['iron-plate'], st = t.status; ST.run(30); const got = Object.entries(c.inv).map(([k, n]) => n + ' ' + k).join(', '), traded = r.traded;
    rivalDo('home', 'war'); t.inv = { 'iron-plate': 20 }; ST.run(11);
    return [unmet === 'nopartner' && left === 10 && st === 'working' && ST.close(rel, 1.6, 0.02) && traded === 60 && Object.values(c.inv).reduce((s, n) => s + n, 0) >= 18 && t.status === 'atwar' && t.inv['iron-plate'] === 20, `unmet: ${unmet}; then 20 of 30 plates sold in the first 10 s (+${rel.toFixed(2)} relations), 30 in all for ${traded} value; an inserter took out what they sold back: ${got}; at war: ${t.status}`];
  } },
  // storms hit them too (not the capital), and when most of the smoke is yours they blame you for it
  { name: 'storms-and-blame', run() {
    ST.yard({ power: false }); ST.put('chest', 2, 2); ST.run(300); const r = ST.meet(0), w = curWorld(), out = rivalEnts(r).find(e => e.type === 'rival-outpost'), h = rivalHall(r);
    stormDestroy(G.planet, out, 'lightning'); const hp1 = out.hp; stormDestroy(G.planet, h, 'lightning'); const i0 = r.ind; stormDestroy(G.planet, out, 'lightning'); stormDestroy(G.planet, out, 'lightning'); const gone = !G.planet.ents.has(out.id);
    w.emit = 1; w.remit = 0.1; r.sootYou = 0; r.sootThem = 0; r.rel = 0; ST.storm('dust'); const blamed = r.rel; ST.run(1);
    return [ST.close(hp1, 600 * 0.55, 0.001) && hpOf(h) === 3000 && gone && ST.close(r.ind, i0 * 0.97, 0.01) && blamed === -11 && r.stormHurt > 0, `a strike leaves an outpost at ${hp1} of 600, three destroy it (their industry -3%); the capital is never hit; a storm with 91% of the smoke yours: relations ${blamed}`];
  } },
  // with Builder swarms, what raiders raze leaves a plan behind for the drones
  { name: 'raids-leave-plans', run() {
    ST.yard({ power: false }); ST.techs('builder-swarms'); const c = ST.put('chest', 30, 10), a = ST.put('assembler', 32, 10, 0, { recipe: 'iron-gear' }); const r = ST.meet(-45); r.raidAt = 0; r.wasHostile = true;
    ST.until(() => { r.rel = -45; return ST.events('raidover').length > 0; }, 300); const gs = G.ghosts.map(g => g.t + (g.r ? ':' + g.r : '')).sort().join();
    return [gs === 'assembler:iron-gear,chest' && !ST.P.ents.has(c.id), `razed: a chest and an assembler; plans left for the drones: ${gs}`];
  } },
];
