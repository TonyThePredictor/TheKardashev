// Systems checks: every game system, and the ways systems push on each other, as small cases.
// Each case starts a new game on a fixed seed, builds what it needs straight into the world,
// runs the simulation and judges the outcome: [ok, detail]. A case fails when the game does not
// do what its rules say, when items appear or vanish, or when the page throws.
// node bench/systems-check.mjs [group or case ...]     --list prints the names
import { Game } from './game.mjs';
import { GROUPS } from './systems/index.mjs';
import { KIT } from './systems/kit.mjs';

const args = process.argv.slice(2), list = args.includes('--list'), only = args.filter(a => !a.startsWith('--'));
const pick = (g, c) => !only.length || only.includes(g.name) || only.includes(c.name) || only.includes(g.name + '/' + c.name);
if (list) { for (const g of GROUPS) console.log(g.name + ': ' + g.cases.map(c => c.name).join(' ')); process.exit(0); }
const g = await Game.open(); await g.start(20261205);
await g.page.evaluate('(' + KIT.toString() + ')()');
const bad = []; let n = 0;
for (const grp of GROUPS) {
  const cases = grp.cases.filter(c => pick(grp, c)); if (!cases.length) continue;
  console.log(`\n== ${grp.name}: ${grp.about}`);
  for (const c of cases) {
    let ok, detail; const errs = g.errors.length;
    try { [ok, detail] = await g.page.evaluate('(async () => { ST.fresh(); const N = 0, E = 1, S = 2, W = 3; const r = await ({' + c.run.toString() + '}).run(); const bad = ST.badNumbers(); return bad.length && r[0] ? [false, "bad numbers in the game state: " + bad.slice(0, 5).join(", ") + " | " + r[1]] : r; })()'); }
    catch (e) { ok = false; detail = 'error: ' + String(e.message || e).split('\n').slice(0, 3).join(' / '); }
    if (g.errors.length > errs) { ok = false; detail = 'page error: ' + g.errors.slice(errs).join(' | ') + ' | ' + detail; }
    n++; if (!ok) bad.push(grp.name + '/' + c.name);
    console.log(`${ok ? 'ok    ' : 'FAILED'} ${c.name.padEnd(30)} ${String(detail).slice(0, 3000)}`);
  }
}
console.log(`\n${n - bad.length} of ${n} system cases work` + (bad.length ? '\nfailed: ' + bad.join(' ') : ''));
await g.close();
process.exit(bad.length ? 1 : 0);
