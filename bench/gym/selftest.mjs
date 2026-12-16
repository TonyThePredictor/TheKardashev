// Is every gym scenario passable, and does its check see it? For each scenario with a
// matching parity test (bench/parity), the parity test's scripted engineer builds the
// system in the gym's start (with the parity test's own items added, since it may build
// things the gym already set up), then the gym's check must pass. A scenario with no
// scripted engineer is listed as unchecked. Exit code 1 when any check fails.
//   node bench/gym/selftest.mjs [id...]
import { Game } from '../game.mjs';
import { agentOf } from '../parity/kit.mjs';
import { TESTS } from '../parity/tests.mjs';
const PARITY = { steam: 'steam-power', inserters: 'assembly-line', research: 'research', caves: 'caves', lift: 'mine-lift', trains: 'trains', signals: 'signals',
  people: 'people', rivals: 'rivals', accord: 'climate-accord', solar: 'solar', drainage: 'mine-drainage', rockets: 'rocket', minds: 'fusion-ai', fission: 'nuclear',
  ruins: 'ruins', fluids: 'fluids', drones: 'drones', boosters: 'boosters', war: 'war', platforms: 'platform', blueprints: 'blueprints', 'plan-row': 'plan-row', oil: 'oil', drills: 'drill-furnace', colonies: 'colony',
  sorting: 'sorting-inserter', 'splitter-sort': 'splitter-filter', 'research-queue': 'research-queue' };
// Where a scenario asks for more than its parity test proves, these steps finish the job with
// the same tools an agent has (the parity engineer only shows the system can be used).
const FINISH = {
  // the nuclear engineer cools and fuels the reactor; the gym also wants it on a grid
  fission: async a => {
    const r = await a.page.evaluate(() => { const e = [...G.planet.ents.values()].find(e => e.type === 'fission-reactor'); return e && { x: e.x, y: e.y }; });
    if (!r) return;
    for (const [dx, dy] of [[-1, 0], [5, 0], [0, -1], [0, 5], [-1, -1], [5, 5], [-2, 2], [6, 2], [2, -2], [2, 6]]) {
      const res = await a.call('place', { item: 'pole', x: r.x + dx, y: r.y + dy }); if (res.ok) return;
    }
  },
  // the rivals engineer proves one gift raises relations; the gym wants them above -10
  rivals: async a => {
    for (let i = 0; i < 12; i++) {
      const me = (await a.do('rivals')).rivals.find(q => q.met); if (!me || me.relations > -10) return;
      const res = await a.call('diplomacy', { planet: me.planet, action: 'gift' });
      if (res.ok === false) await a.call('wait', { seconds: Number((/(\d+) seconds/.exec(res.error) || [0, 60])[1]) + 1 });
    }
  },
};
// Scenarios whose parity engineer proves the tools work but stops short of the gym goal
// (fewer rows, copies or plates, no lab load). Reported as "short", not counted as failures;
// round 1 agents passed all of them. Give one a FINISH step to check it fully.
const SHORT = new Set(['plan-row', 'blueprints', 'signals', 'solar']);
const only = process.argv.slice(2);
const g = await Game.open();
const list = await g.page.evaluate(() => GYM.list());
let bad = 0;
for (const s of list.filter(s => !only.length || only.includes(s.id))) {
  const t = TESTS.find(t => t.name === PARITY[s.id]);
  if (!t) { console.log(`unchecked ${s.id.padEnd(12)} (no scripted engineer)`); continue; }
  await g.start(20261205);
  await g.page.evaluate(({ id, give }) => { GYM.apply(id); for (const k of give.techs || []) G.tech.done[k] = true; for (const [k, v] of Object.entries(give.items || {})) G.inv[k] = (G.inv[k] || 0) + v; }, { id: s.id, give: { items: t.give.items, techs: t.give.techs } });
  const trace = []; let err = '';
  const a = agentOf(g, trace); a.page = g.page;
  try { await t.play(a); if (FINISH[s.id]) await FINISH[s.id](a); } catch (e) { err = e.message; }
  let r = await g.page.evaluate(() => GYM.check());
  for (let i = 0; i < 10 && !r.passed; i++) { await g.wait(60); r = await g.page.evaluate(() => GYM.check()); }
  const short = !r.passed && SHORT.has(s.id) && !err;
  if (!r.passed && !short) bad++;
  console.log(`${r.passed ? 'passes ' : short ? 'short  ' : 'FAILS  '} ${s.id.padEnd(12)} ${r.detail}${err ? '  [engineer: ' + err.slice(0, 160) + ']' : ''}`);
}
await g.close();
process.exit(bad ? 1 : 0);
