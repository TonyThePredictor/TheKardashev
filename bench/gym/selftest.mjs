// Is every gym scenario passable, and does its check see it? For each scenario with a
// matching parity test (bench/parity), the parity test's scripted engineer builds the
// system in the gym's start (with the parity test's own items added, since it may build
// things the gym already set up), then the gym's check must pass. A scenario with no
// scripted engineer is listed as unchecked.
//   node bench/gym/selftest.mjs [id...]
import { Game } from '../game.mjs';
import { agentOf } from '../parity/kit.mjs';
import { TESTS } from '../parity/tests.mjs';
const PARITY = { steam: 'steam-power', inserters: 'assembly-line', research: 'research', caves: 'caves', lift: 'mine-lift', trains: 'trains', signals: 'signals',
  people: 'people', rivals: 'rivals', solar: 'solar', drainage: 'mine-drainage', rockets: 'rocket', minds: 'fusion-ai', fission: 'nuclear',
  ruins: 'ruins', fluids: 'fluids', drones: 'drones', boosters: 'boosters', war: 'war', platforms: 'platform', blueprints: 'blueprints', 'plan-row': 'plan-row', oil: 'oil', drills: 'drill-furnace', colonies: 'colony' };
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
  try { await t.play(agentOf(g, trace)); } catch (e) { err = e.message; }
  let r = await g.page.evaluate(() => GYM.check());
  for (let i = 0; i < 10 && !r.passed; i++) { await g.wait(60); r = await g.page.evaluate(() => GYM.check()); }
  if (!r.passed) bad++;
  console.log(`${r.passed ? 'passes ' : 'FAILS  '} ${s.id.padEnd(12)} ${r.detail}${err ? '  [engineer: ' + err.slice(0, 160) + ']' : ''}`);
}
await g.close();
process.exit(bad ? 1 : 0);
