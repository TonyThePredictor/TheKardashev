// Overdrive, upgrades and pace (src/simulation/play.js): off without G.play, right with it, and
// the full-size numbers come back exactly. node bench/play-check.mjs
import { Game } from './game.mjs';
const g = await Game.open(); await g.start(20261205);
const bad = await g.page.evaluate(() => {
  const out = [], ok = (name, v, more = '') => { if (!v) out.push(`${name} ${more}`); };
  const run = s => { for (let i = 0; i < s * 60; i++) tick(); };
  const tables = () => JSON.stringify([LAUNCH_STEPS, TECHS.map(t => [t.id, t.launches, t.text, techUnits(t)]), GOALS.map(q => [q.id, q.hint, q.check(G)]), SPHERE, GALAXY, FADE, Object.values(MEGA), partsNeeded()]);
  const full = tables();
  ok('a scored run has no play state', G.play === null);
  run(5); ok('and gets none', G.play === null && !overdriven() && armRate() === 1 && fuelRate() === 1 && gridRate() === 1);

  // a drill that digs into a chest, on ore with nothing in the way
  const P = G.planet; let at = null;
  for (let y = 5; y < P.H - 8 && !at; y++) for (let x = 5; x < P.W - 8 && !at; x++) if (P.ore[P.idx(x, y)] === ORE_ID['iron-ore'] && P.canPlace('burner-drill', x, y, 0) && P.canPlace('chest', x, y - 1, 0)) at = [x, y];
  const d = P.place('burner-drill', at[0], at[1], 0), t = outTarget(P, d) || P.place('chest', at[0], at[1] - 1, 0);
  rebuildAll();
  const dug = s => { d.fuel = { item: 'coal', n: 50 }; const n = G.stats.mined['iron-ore'] || 0; run(s); return (G.stats.mined['iron-ore'] || 0) - n; };
  ok('the test drill has a target', !!t); const base = dug(60);
  G.goal = 4; G.play = newPlay('long'); setPace(); ok('long pace changes no number', tables().length && JSON.stringify(SPHERE) === JSON.stringify(FULL.sphere) && partsNeeded() === ROCKET_PARTS);
  ok('no overdrive before it is full', !overdrive());
  G.play.od.charge = 1; ok('overdrive starts', overdrive() && overdriven());
  const f0 = d.fuel; const fast = dug(20); ok('overdrive digs 2.5 times as fast', fast >= base / 3 * 2.2 && fast <= base / 3 * 2.8, `${fast} in 20 s against ${base} in 60 s ${f0 ? '' : ''}`);
  run(1); ok('and ends', !overdriven() && G.play.od.charge < 0.1);
  const slow = dug(60); ok('back to the old speed', Math.abs(slow - base) <= 1, `${slow} against ${base}`);
  const c0 = G.play.od.charge; bump(G.stats.built, 'stone-furnace', 5); run(1.1); ok('building fills the charge', G.play.od.charge > c0 + 0.05);
  G.play.od.charge = 0; run(OVERDRIVE.fill + 5); ok('it fills by itself too', G.play.od.charge >= 1);

  // a milestone gives a choice of three, the same after a reload
  G.goal++; run(0.1); const o = perkOffer(); ok('a milestone owes a choice of three', o && o.length === 3 && new Set(o).size === 3, JSON.stringify(o));
  { const s = JSON.parse(JSON.stringify(saveData())); G.play.seen = null; ok('the offer does not change', perkOffer().join() === o.join()); G.play.perks.arm = 2; ok('a load brings back the saved state', loadGame(s) && perk('arm') === 0 && perkOffer().join() === o.join()); }
  ok('only an offered upgrade can be taken', !takePerk('no-such'));
  ok('taking one', takePerk(o[0]) && (o[0] === 'crate' || perk(o[0]) === 1) && !perkOffer());
  for (const age of [0, 1, 2, 3, 5]) { G.age = age; for (const k in crateNow()) ok('crate item ' + k, !!ITEMS[k]); }
  G.age = 0;
  // every upgrade to the top: the offers run dry into crates and nothing breaks
  for (let n = 0; n < 80; n++) { G.play.picks.push(n); const q = perkOffer(); ok('offer ' + n, q.length >= 1 && new Set(q).size === q.length && q.every(id => id === 'crate' || PERK[id]), JSON.stringify(q)); takePerk(q[0]); }
  ok('no upgrade passes its top', Object.values(G.play.perks).every(n => n <= PERK_MAX));
  for (const p of PERKS) ok('icon of ' + p.id, !!ITEMS[p.icon], p.icon);

  // satellites speed labs up, launch steps pay a choice, and a planet taken apart sends its ore home (people only)
  { const p = G.play, sats = G.sats, n0 = G.stats.launches || 0;
    G.sats = 1; ok('the first satellite only maps', satLab() === 0); G.sats = 4; ok('more make labs faster', Math.abs(satLab() - 0.15) < 1e-9, satLab()); G.sats = 99; ok('up to a top', satLab() === SAT.each * SAT.most);
    run(0.1); const picks = p.picks.length, next = LAUNCH_STEPS.find(q => q.n > n0); G.stats.launches = next.n; run(0.1); ok('a launch step owes a choice', p.picks.length === picks + 1, p.picks.length - picks); run(0.1); ok('once', p.picks.length === picks + 1);
    ok('gorr sends tungsten home', salvageOf('gorr')['tungsten-ore'] >= 12000 && Object.values(SALVAGE).every(o => Object.keys(o).every(it => ITEMS[it])));
    // a war a person is losing can be bought off, in goods
    { const r = Object.values(G.rivals)[0], keep = { ...r }, inv = G.inv; Object.assign(r, { contact: 1, state: 'war', score: -40, rel: -60 }); G.inv = {};
      ok('no goods, no peace', /500/.test(rivalDo(r.w, 'peace')) && r.state === 'war'); G.inv = { 'iron-plate': 520 }; const pl = G.play; G.play = null;
      ok('a scored game cannot buy peace', !!rivalDo(r.w, 'peace') && G.inv['iron-plate'] === 520); G.play = pl;
      ok('500 plates buy peace', rivalDo(r.w, 'peace') === '' && r.state === 'peace' && G.inv['iron-plate'] === 20 && r.truce > G.time + 1000 && r.raidAt >= r.truce); for (const k in r) delete r[k]; Object.assign(r, keep); G.inv = inv; }
    // raiders that cannot reach anything go home
    { const P0 = G.planet, bx = P0.ents.values().next().value, u = { w: G.player.w, side: 'rival', kind: 'motor', x: bx.x + 20, y: bx.y, hp: 1e6, dmg: 0, cd: 0, id: 1 }, us = G.units, step = unitStep; G.units = [u]; unitStep = () => {};
      const before = G.time; for (let i = 0; i < 40 * 60 && !u.home; i++) { G.time += 1 / 60; tickWar(); } unitStep = step; G.time = before; G.units = us; ok('stuck raiders turn back', u.home === true); }
    // a supply run: the colony takes what it asked for and speeds up
    { const q = PLANET.gorr && (() => { G.worlds.push({ id: 'gorr', layers: [] }); const w = supplyWant('gorr'); return w; })();
      const s = { dest: 'gorr', items: { [q.item]: q.n - 1 } }; supplyArrives(s); ok('too little is not a supply run', supplied('gorr') === 0 && s.items[q.item] === q.n - 1);
      s.items[q.item] = q.n + 5; supplyArrives(s); ok('a supply run counts once and leaves the rest', supplied('gorr') === 1 && s.items[q.item] === 5, JSON.stringify(s.items)); ok('the next asks for more', supplyWant('gorr').n > q.n);
      const w = supplyWant('gorr'), si = { route: 'gorr', cargo: { [w.item]: 3 } }; ok('auto-launch waits for a full supply run', supplyFilling(si)); si.cargo[w.item] = w.n; ok('and then goes', !supplyFilling(si)); p.supply.gorr = SUPPLY.most; const sj = { route: 'gorr', cargo: { coal: 1 } }; ok('auto-launch gives the hold two minutes to fill', cargoFilling(sj) && (sj.fillT -= 200, !cargoFilling(sj))); ok('and it ends', supplyWant('gorr') === null); G.worlds.pop(); p.supply = {};
      const p2 = p.picks.length; G.stats.seeded = 2; run(0.1); ok('a settled star owes a choice', p.picks.length === p2 + 2); G.stats.seeded = 0; }
    G.play = null; ok('none of it in scored games', satLab() === 0 && salvageOf('gorr') === null && descOf('tungsten-ore') === DESC['tungsten-ore']);
    G.play = p; G.sats = sats; G.stats.launches = n0; }

  // a war is not lost in one raid (people only)
  { const r = { w: 'nowhere', state: 'war', score: 0, raidFloor: -RAID.warLoss };
    for (let i = 0; i < 40; i++) warScore(r, -8); ok('one raid takes only so much', r.score === -RAID.warLoss && !G.lost, r.score);
    r.raidFloor = r.score - RAID.warLoss; warScore(r, -80); warScore(r, 10); ok('the next raid takes more, and wins still count', r.score === -2 * RAID.warLoss + 10, r.score);
    { const g = { type: 'gun-tower' }, w = { id: 'nowhere' }, old = G.rivals.nowhere, shots = age => { r.age = age; return Math.ceil(40 * raiderTough(age) / towerDmg(g, w)); }; G.rivals.nowhere = r;
      ok('a gun tower needs as many shots against a late rival', shots(0) === shots(3) && shots(3) === 4, shots(3)); const p = G.play; G.play = null; ok('but not in scored games', towerDmg(g, w) === BUILD['gun-tower'].dmg); G.play = p; if (old) G.rivals.nowhere = old; else delete G.rivals.nowhere; }
    const p = G.play; G.play = null; r.score = 0; r.raidFloor = -RAID.warLoss; for (let i = 0; i < 5; i++) warScore(r, -8); ok('scored games keep the old rule', r.score === -40, r.score); G.play = p; }

  // belts and pipes (people only): a side belt fills its lane, a lost tunnel does not mix two fluids, a pump says when its pipe is wrong
  { const p0 = G.play, P = worldOf('home').layers[0], X = 60, Y = 60;
    for (let y = Y - 3; y < Y + 30; y++) for (let x = X - 3; x < X + 25; x++) { const e = P.entAt(x, y); if (e) P.remove(e); const k = P.idx(x, y); P.tile[k] = T_GRASS; P.feat[k] = 0; P.ore[k] = 0; }
    const side = play => { G.play = play; const mine = []; const put = (t, x, y, d) => { const e = P.place(t, x, y, d); mine.push(e); return e; };
      let last; for (let i = 0; i < 6; i++) last = put('fast-belt', X + i, Y + 5, 1); const from = []; for (let i = 0; i < 4; i++) from.push(put('fast-belt', X + 2, Y + 1 + i, 2)); rebuildAll();
      let n = 0; for (let t = 0; t < 1200; t++) { for (const lane of [0, 1]) if (from[0].items.filter(i => i.lane === lane).length < 4) beltInsert(from[0], 'coal', 0, lane); const k = last.items.length; last.items = last.items.filter(i => i.pos < 0.7); if (t >= 600) n += k - last.items.length; tick(); }
      for (const e of mine) P.remove(e); rebuildAll(); return n / 10; };
    const slow = side(null), quick = side(p0); ok('a side belt fills its lane', quick > 14.5, quick); ok('and keeps its old rate in scored games', slow < 11.5, slow);
    G.play = p0; const main = []; for (let y = 0; y < 5; y++) main.push(P.place('pipe', X + 4, Y + 12 + y, 0));
    const near = [P.place('pipe', X + 8, Y + 14, 0), P.place('pipe', X + 9, Y + 14, 0)], a = P.place('pipe-tunnel', X + 7, Y + 14, 3); let b = P.place('pipe-tunnel', X + 3, Y + 14, 3); const far = P.place('pipe', X + 2, Y + 14, 0);
    // the tunnel stands one tile off the main on one side and right against it on the other
    rebuildAll(); near[0].fnet.fluid = 'tar'; near[0].fnet.amt = 300; main[0].fnet.fluid = 'water'; main[0].fnet.amt = 200;
    ok('a tunnel passes under a pipe', main[0].fnet !== near[0].fnet && far.fnet === near[0].fnet);
    P.remove(a); rebuildAll(); ok('its end stays shut when the partner breaks', main[0].fnet !== far.fnet && main[0].fnet.fluid === 'water', main[0].fnet.fluid);
    P.place('pipe-tunnel', X + 7, Y + 14, 3); rebuildAll(); ok('and it is whole again after the repair', far.fnet === near[0].fnet && far.fnet.fluid === 'tar' && main[0].fnet.fluid === 'water');
    const q = { fnets: [{ fluid: 'tar', amt: 5 }] }; ok('a pump reports a pipe with another fluid', pumpBlocked(q)); q.fnets[0].amt = 0; ok('and takes it over once it is empty', !pumpBlocked(q) && q.fnets[0].fluid === null);
    G.play = null; q.fnets[0].fluid = 'tar'; ok('not in scored games', !pumpBlocked(q) && q.fnets[0].fluid === 'tar'); G.play = p0; }

  // pace
  G.play = newPlay('quick'); G.play.goal = G.goal; setPace();
  ok('quick: launches', LAUNCH_STEPS.map(s => s.n).join() === '1,3,8,14,20,36'); ok('quick: parts', partsNeeded() === 40);
  for (const [q, , hint] of FULL.goals) if (QUICK.goalText[q.id]) { const l = QUICK.goalText[q.id], names = l.filter((_, i) => i % 2 === 0); ok('the words of ' + q.id, !names.some(w => q.hint.includes(w)) || !hint, q.hint); }
  for (const [q, , text] of FULL.tech) if (QUICK.techText[q.id]) ok('the words of ' + q.id, q.text !== text);
  for (const q of TECHS) if (!q.trigger) ok('units of ' + q.id, techUnits(q) >= 1 && techUnits(q) <= Math.max(q.units, 1) * (q.repeat ? 1.5 ** techLevel(q.id) : 1));
  for (const q of TECHS) if (q.launches) ok('launches of ' + q.id, LAUNCH_STEPS.some(s => s.n >= q.launches));
  run(2); newGame(20261205); ok('a new scored game has the full-size numbers', tables() === full); ok('and no play state', G.play === null);
  return out;
});
if (g.errors.length) bad.push(...g.errors.map(e => 'page error: ' + e));
for (const b of bad) console.log('BAD  ' + b);
console.log(bad.length ? `${bad.length} play checks failed` : 'overdrive, upgrades and pace: all checks pass');
await g.close(); process.exit(bad.length ? 1 : 0);
