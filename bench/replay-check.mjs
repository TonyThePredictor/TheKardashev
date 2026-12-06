// Plays the same actions twice on the same seed and checks that the game ends in
// exactly the same state. A run log can only be verified by replay if this holds.
//   node bench/replay-check.mjs [run.jsonl]   (default: a short built-in script)
import fs from 'node:fs';
import { Game } from './game.mjs';
import { SCENARIOS } from './run-log.mjs';

const file = process.argv[2];
let seed = SCENARIOS['steam-sprint'].seed, actions = [
  ['kardashev_mine', { x: 105, y: 118, times: 10 }], ['kardashev_mine', { x: 112, y: 103, times: 2 }],
  ['kardashev_walk', { x: 103, y: 107 }], ['kardashev_place', { item: 'burner-drill', x: 98, y: 104, dir: 'east' }],
  ['kardashev_place', { item: 'stone-furnace', x: 100, y: 104 }], ['kardashev_insert', { x: 98, y: 104, item: 'coal', count: 5 }],
  ['kardashev_wait', { seconds: 60 }], ['kardashev_take', { x: 100, y: 104 }], ['kardashev_walk', { x: 118, y: 104 }],
];
if (file) {
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  seed = SCENARIOS[lines[0].scenario].seed;
  actions = lines.filter(l => l.type === 'action').map(l => [l.tool, l.input || {}]);
}
async function play() {
  const g = await Game.open(); await g.start(seed);
  const fails = [];
  for (const [t, a] of actions) { const r = await g.call(t, a); if (r.result && r.result.ok === false) fails.push(t); }
  const snap = await g.page.evaluate(() => JSON.stringify({ t: G.time.toFixed(4), x: G.player.x.toFixed(4), y: G.player.y.toFixed(4), inv: G.inv, goal: G.goal, stats: G.stats, ents: G.worlds.map(w => w.layers.map(L => L.ents.size)) }));
  const m = await g.metrics(); await g.close();
  return { snap, m, fails };
}
const a = await play(), b = await play();
console.log(`${actions.length} actions, ${a.fails.length} failed; milestones ${a.m.milestones}, game time ${a.m.gameSeconds}s`);
console.log(a.snap === b.snap ? 'replay matches exactly' : 'replay DIFFERS\n' + a.snap.slice(0, 400) + '\n' + b.snap.slice(0, 400));
process.exit(a.snap === b.snap ? 0 : 1);
