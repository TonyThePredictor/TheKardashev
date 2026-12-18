/* global Y, N, E, S, KARDASHEV, G, closedLoopAdvice */
// Supply checks (kardashev_supply, src/modes/supply.js): small factories built straight into the world,
// then read back as a supply graph. Each case says what the view must call each input, and the
// hand-route case moves items by hand through the real tools and checks the route is named.
// node bench/supply-check.mjs [case...]
import { Game } from './game.mjs';

const CASES = [
  // drill > electric furnace > inserter > assembler > inserter > chest: self-fed back to the drill
  { name: 'linked-chain', run() {
    Y.reset(); Y.ore(0, 0, 5, 5, 'iron-ore'); Y.put('electric-drill', 1, 1, E); Y.put('electric-furnace', 4, 1);
    Y.put('inserter', 7, 2, E); const a = Y.put('assembler', 8, 1); a.recipe = 'iron-gear'; Y.put('inserter', 11, 2, E); Y.put('chest', 12, 2);
    const r = KARDASHEV.api.supply({ x: a.x, y: a.y });
    return [r.ok && r.runsByItself === true && /iron-plate: inserter from electric-furnace/.test(r.inputs[0]) && /chest/.test(r.output), JSON.stringify(r)];
  } },
  // the same assembler fed from a chest that only a hand fills: not self-fed, the input says HAND
  { name: 'hand-chest', run() {
    Y.reset(); const c = Y.put('chest', 0, 2); c.inv['iron-plate'] = 50; Y.put('inserter', 1, 2, E); const a = Y.put('assembler', 2, 1); a.recipe = 'iron-gear'; Y.pole(3, 4);
    const r = KARDASHEV.api.supply({ x: a.x, y: a.y });
    return [r.runsByItself === false && /chest .* only you fill \(HAND\)/.test(r.inputs[0]) && /HAND/.test(r.output), JSON.stringify(r)];
  } },
  // drill > belt > inserter > furnace: the input names the belt and the drill that puts ore on it
  { name: 'belt-from-drill', run() {
    Y.reset(); Y.ore(0, 0, 5, 3, 'iron-ore'); Y.put('electric-drill', 0, 0, S); for (let x = 1; x <= 6; x++) Y.put('belt', x, 3, E);
    const f = Y.put('electric-furnace', 5, 5); Y.put('inserter', 6, 4, S); Y.pole(3, 5);
    const r = KARDASHEV.api.supply({ x: f.x, y: f.y });
    return [r.runsByItself === true && /belt from electric-drill/.test(r.inputs.join(' ')), JSON.stringify(r)];
  } },
  // drill > belt > sorting inserter > second belt > inserter > furnace: an inserter lifting off one belt onto
  // another carries the first line's items (its filter only, for a sorting inserter); a wrong filter breaks it
  { name: 'belt-to-belt', run() {
    const build = flt => {
      Y.reset(); Y.ore(0, 0, 5, 3, 'iron-ore'); Y.put('electric-drill', 0, 0, S); for (let x = 1; x <= 6; x++) Y.put('belt', x, 3, E);
      const si = Y.put('sorting-inserter', 6, 4, S); si.filter = flt; for (let x = 6; x <= 10; x++) Y.put('belt', x, 5, E);
      const f = Y.put('electric-furnace', 8, 7); f.inp = { item: 'iron-ore', n: 1 }; Y.put('inserter', 9, 6, S); Y.pole(7, 6);
      return KARDASHEV.api.supply({ x: f.x, y: f.y });
    };
    const a = build('iron-ore'), b = build('copper-ore');
    return [a.runsByItself === true && b.runsByItself === false, JSON.stringify({ a, b })];
  } },
  // a furnace that smelts iron loaded from a belt only copper ore reaches: a broken link
  { name: 'belt-wrong-item', run() {
    Y.reset(); Y.ore(0, 0, 5, 3, 'copper-ore'); Y.put('electric-drill', 0, 0, S); for (let x = 1; x <= 6; x++) Y.put('belt', x, 3, E);
    const f = Y.put('electric-furnace', 5, 5); f.inp = { item: 'iron-ore', n: 1 }; Y.put('inserter', 6, 4, S); Y.pole(3, 5);
    const r = KARDASHEV.api.supply({ x: f.x, y: f.y });
    return [r.runsByItself === false && /BROKEN.*it carries copper-ore/.test(r.inputs.join(' ')), JSON.stringify(r)];
  } },
  // a burner furnace whose ore comes from a drill but whose coal only you bring: partly fed, coal is HAND
  { name: 'fuel-by-hand', async run() {
    Y.reset(); Y.ore(0, 0, 2, 2, 'iron-ore'); const d = Y.put('burner-drill', 0, 0, E); d.fuel = { item: 'coal', n: 50 }; const f = Y.put('stone-furnace', 2, 0);
    G.inv.coal = 20; const ins = KARDASHEV.tools.find(t => t.name === 'kardashev_insert');
    await ins.run({ x: f.x, y: f.y, item: 'coal', count: 10 });
    const r = KARDASHEV.api.supply({ x: f.x, y: f.y });
    return [r.runsByItself === false && /coal \(fuel\): HAND \(1x/.test(r.inputs.join(' ')) && /iron-ore: drill/.test(r.inputs.join(' ')), JSON.stringify(r)];
  } },
  // take plates out of a furnace and put them in an assembler by hand, through the tools: a hand route
  { name: 'hand-route', async run() {
    Y.reset(); const f = Y.put('electric-furnace', 0, 0); f.out = { item: 'iron-plate', n: 40 }; const a = Y.put('assembler', 6, 0); a.recipe = 'iron-gear'; Y.pole(4, 3);
    const tool = n => KARDASHEV.tools.find(t => t.name === 'kardashev_' + n);
    await tool('take').run({ x: f.x, y: f.y }); await tool('insert').run({ x: a.x, y: a.y, item: 'iron-plate', count: 40 });
    const r = KARDASHEV.api.supply({}), st = KARDASHEV.api.state({ only: ['progress'] });
    const line = (r.handRoutes || []).find(l => l.startsWith('iron-plate:')) || '';
    return [new RegExp(`electric-furnace ${f.x},${f.y} -> assembler ${a.x},${a.y}, 40 items, [0-9]+ s of hand time, 6 tiles apart`).test(line) && (st.progress.handRoutesLastHour || []).some(l => l.startsWith('iron-plate:')), line + ' | ' + JSON.stringify(st.progress.handRoutesLastHour)];
  } },
  // the layer summary counts self-fed machines and lists the others first
  { name: 'summary', run() {
    Y.reset(); Y.ore(0, 0, 5, 5, 'iron-ore'); Y.put('electric-drill', 1, 1, E); Y.put('electric-furnace', 4, 1);
    const a = Y.put('assembler', 10, 1); a.recipe = 'iron-gear'; Y.pole(4, 4); Y.pole(9, 4);
    const r = KARDASHEV.api.supply({ x: Y.X0 + 5, y: Y.Y0 + 2, radius: 12 });
    return [/3 machines within 12 tiles: 2 self-fed/.test(r.summary) && r.machines.length === 1 && /^assembler/.test(r.machines[0]), JSON.stringify(r)];
  } },
  // labs in a row passing packs lab to lab: an inserter never takes out of a lab, so the second lab's link is broken
  { name: 'lab-to-lab', run() {
    Y.reset(); const a = Y.put('assembler', 0, 0); a.recipe = 'red-science'; Y.put('inserter', 3, 1, E); Y.put('lab', 4, 0); Y.put('inserter', 7, 1, E); const l2 = Y.put('lab', 8, 0);
    G.tech.cur = 'logistic-science';
    const r = KARDASHEV.api.supply({ x: l2.x, y: l2.y });
    return [r.runsByItself === false && /BROKEN: inserter .* takes from lab .*never take out of a lab/.test(r.inputs[0]) && /never take out of a lab/.test(r.chainBreaks[0]), JSON.stringify(r)];
  } },
  // the Closed loop milestone: ore to plates to gears to packs to a researching lab with no hand in the chain
  { name: 'closed-loop', run() {
    const build = copperByDrill => {
      Y.reset(); Y.ore(0, 0, 5, 5, 'iron-ore');
      Y.put('electric-drill', 1, 1, E); Y.put('electric-furnace', 4, 1); Y.put('inserter', 7, 2, E);
      const g = Y.put('assembler', 8, 1); g.recipe = 'iron-gear'; Y.put('inserter', 11, 2, E);
      const r = Y.put('assembler', 12, 1); r.recipe = 'red-science'; Y.put('inserter', 15, 2, E); const lab = Y.put('lab', 16, 1);
      const cf = Y.put('electric-furnace', 12, 5); Y.put('inserter', 13, 4, N);
      if (copperByDrill) { Y.ore(11, 7, 5, 5, 'copper-ore'); Y.put('electric-drill', 12, 8, N); } else cf.out = { item: 'copper-plate', n: 100 };
      for (const [x, y] of [[3, 0], [7, 0], [10, 0], [15, 0], [11, 6]]) Y.pole(x, y);
      G.tech.cur = 'logistic-science'; G.stats.closedLoop = 0;
      G.stats.loopPacks = {}; Y.run(900); return { lab, loop: G.stats.closedLoop, packs: G.stats.loopPacks['red-science'] || 0, prog: G.tech.prog['logistic-science'] || 0, advice: closedLoopAdvice() };
    };
    const a = build(true), b = build(false);
    const ok = a.loop >= 300 && a.packs === a.loop && a.prog > 0 && a.advice.selfFed && b.loop === 0 && b.prog > 0 && !b.advice.selfFed && /electric-furnace .*copper-ore.*nothing brings it/.test(b.advice.gaps[0] || '');
    return [ok, `drill-fed copper: ${a.loop} s counted (${a.packs} s on brass research), ${a.prog} units; copper stocked by hand: ${b.loop} s counted, ${b.prog} units, nearest loop ${JSON.stringify(b.advice)}`];
  } },
];

const only = process.argv.slice(2);
const g = await Game.open(); await g.start(20261205);
await g.page.evaluate(() => {
  let P = G.planet; const X0 = Math.floor(G.player.x) + 2, Y0 = Math.floor(G.player.y) - 4, W = 22, H = 14;
  const st = ruinState(); st.v++; st.sites = st.sites.filter(r => r.w !== P.id || Math.hypot(r.x - X0 - 8, r.y - Y0 - 4) > 40);
  const ground = () => { P = G.planet; for (const e of [...P.ents.values()]) if (e.x >= X0 - 3 && e.x < X0 + W && e.y >= Y0 - 3 && e.y < Y0 + H) P.remove(e); for (let y = Y0 - 3; y < Y0 + H; y++) for (let x = X0 - 3; x < X0 + W; x++) { const k = P.idx(x, y); P.tile[k] = T_GRASS; P.feat[k] = 0; P.ore[k] = 0; P.amt[k] = 0; } };
  window.Y = {
    X0, Y0,
    reset() { ground(); G.tech.done = { automation: true }; G.tech.cur = null; G.tech.queue = []; G.tech.prog = {}; G.inv = {}; if (!Y.power) { Y.power = P.place('fusion-reactor', X0 - 8, Y0 - 3, 0); Y.power.fuel = { item: 'fusion-cell', n: 1000 }; } if (!P.entAt(X0 - 3, Y0 - 3)) P.place('pole', X0 - 3, Y0 - 3, 0); rebuildAll(); },
    put(type, x, y, dir = 0) { const e = G.planet.place(type, X0 + x, Y0 + y, dir); if (!e) throw new Error(`cannot place ${type} at ${x},${y}`); rebuildAll(); return e; },
    pole(x, y) { return Y.put('pole', x, y); },
    ore(x, y, w, h, item) { const i = +Object.keys(ORE).find(k => ORE[k] === item); for (let j = y; j < y + h; j++) for (let k = x; k < x + w; k++) { const q = P.idx(X0 + k, Y0 + j); P.ore[q] = i; P.amt[q] = 5000; } },
    run(s) { for (let i = 0, n = Math.round(s * 60); i < n; i++) tick(); },
  };
});
const results = [];
for (const c of CASES.filter(c => !only.length || only.includes(c.name))) {
  let ok, detail;
  try { [ok, detail] = await g.page.evaluate('(async () => { const N = 0, E = 1, S = 2, W = 3; return ({' + c.run.toString() + '}).run(); })()'); }
  catch (e) { ok = false; detail = 'error: ' + String(e.message || e).split('\n')[0]; }
  results.push({ name: c.name, ok });
  console.log(`${ok ? 'ok    ' : 'FAILED'} ${c.name.padEnd(18)} ${String(detail).slice(0, 600)}`);
}
if (g.errors.length) console.log('page errors:', g.errors.slice(0, 5).join(' | '));
const bad = results.filter(r => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} supply cases work`);
await g.close();
process.exit(bad.length || g.errors.length ? 1 : 0);
