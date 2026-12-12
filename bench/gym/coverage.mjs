// The gym must cover every system: every building type, every agent tool and every
// game file belongs to a system, and every system has at least one scenario.
//   node bench/gym/coverage.mjs        (exit 1 and a list when something is left out)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../game.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const g = await Game.open();
const r = await g.page.evaluate(() => ({ build: Object.keys(BUILD), tools: KARDASHEV.tools.map(t => t.name.replace(/^kardashev_/, '')), systems: GYM.SYSTEMS, not: GYM.NOT_SYSTEMS, scen: GYM.SCENARIOS.map(s => ({ id: s.id, system: s.system })), noSteps: GYM.SCENARIOS.filter(s => !(GYM.STEPS[s.id] || []).length).map(s => s.id), extraSteps: Object.keys(GYM.STEPS).filter(k => !GYM.SCENARIOS.some(s => s.id === k)), scenSys: GYM.SCENARIOS.map(s => s.system), badIds: GYM.list().flatMap(s => [...s.researched.filter(t => !TECH[t]).map(t => s.id + ': research ' + t), ...Object.keys(s.pockets).filter(i => !ITEMS[i]).map(i => s.id + ': item ' + i)]) }));
await g.close();
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// gym.js names game files without their folder (src/<layer>/)
const files = [...html.matchAll(/<script src="([\w./-]+\.js)"/g)].map(m => m[1].split('/').pop());
const owned = (key) => new Set(r.systems.flatMap(s => s[key] || []));
const builds = new Set([...owned('builds'), ...owned('world')]), tools = owned('tools'), fl = new Set([...owned('files'), ...r.not]);
const sysNames = new Set(r.systems.map(s => s.name));
const missing = {
  buildings: r.build.filter(b => !builds.has(b)),
  tools: r.tools.filter(t => !tools.has(t) && t !== 'wait'),
  files: files.filter(f => !fl.has(f)),
  scenarioIds: r.badIds,
  scenarioStepsForPeople: r.noSteps,
  systemsWithoutScenario: r.systems.filter(s => !r.scen.some(c => r.systems.find(q => q.name === c.system || q.id === c.system) === s)).map(s => s.id),
};
const extra = { buildings: [...builds].filter(b => !r.build.includes(b)), tools: [...tools].filter(t => t !== 'wait' && !r.tools.includes(t)), steps: r.extraSteps };
console.log(`${r.systems.length} systems, ${r.scen.length} scenarios; ${r.build.length} building types, ${r.tools.length} tools, ${files.length} game files`);
let bad = 0;
for (const [k, v] of Object.entries(missing)) if (v.length) { bad++; console.log(`NOT COVERED ${k}: ${v.join(', ')}`); }
for (const [k, v] of Object.entries(extra)) if (v.length) { bad++; console.log(`UNKNOWN ${k} named by a system: ${v.join(', ')}`); }
console.log(bad ? 'coverage: FAILED' : 'coverage: 100% (every building, tool and game file has a system, every system a scenario)');
process.exit(bad ? 1 : 0);
