// Runs the parity tests: node bench/parity/run.mjs [name...]
// Each test: { name, system, give: { items, techs }, play(a), judge: () => [ok, detail] (runs in the page) }
import { Game } from '../game.mjs';
import { agentOf, Gap } from './kit.mjs';
import { TESTS } from './tests.mjs';
const only = process.argv.slice(2);
const results = [];
for (const t of TESTS.filter(t => !only.length || only.includes(t.name))) {
  const g = await Game.open(); await g.start(t.seed || 20261205); const trace = [];
  await g.page.evaluate(give => {
    for (const id of give.techs || []) G.tech.done[id] = true;
    for (const [k, v] of Object.entries(give.items || {})) G.inv[k] = (G.inv[k] || 0) + v;
    if (give.setup) (0, eval)('(' + give.setup + ')')();
  }, { techs: t.give.techs, items: t.give.items, setup: t.give.setup && t.give.setup.toString() });
  let verdict, detail = '';
  try { await t.play(agentOf(g, trace)); const [ok, d] = await g.page.evaluate('(' + t.judge.toString() + ')()'); verdict = ok ? 'works' : 'FAILED'; detail = d; }
  catch (e) { verdict = e instanceof Gap ? 'GAP' : 'ERROR'; detail = e.message; }
  results.push({ name: t.name, system: t.system, verdict, detail, calls: trace.length });
  console.log(`${verdict.padEnd(6)} ${t.name.padEnd(18)} ${String(detail).slice(0, 300)}`);
  if (verdict !== 'works' && process.env.TRACE) for (const l of trace.slice(-8)) console.log('   ', JSON.stringify(l).slice(0, 300));
  await g.close();
}
const bad = results.filter(r => r.verdict !== 'works');
console.log(`\n${results.length - bad.length} of ${results.length} systems work from what the tools tell`);
process.exit(bad.length ? 1 : 0);
