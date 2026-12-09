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
// legacy: logs from before rng 2, when each game sound drew a roll from the game's dice and the
// warnings scan (share.js, on the wall clock) played a sound for each new warning while the player
// thought. Running that scan once after each call, with the old sound, plays such a run as it went.
let legacy = false, logged = null;
if (file) {
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  seed = SCENARIOS[lines[0].scenario].seed; legacy = lines[0].rng !== 2;
  logged = lines.filter(l => l.type === 'action');
  actions = logged.map((l, i) => [l.tool, l.input || {}, !logged[i + 1] || logged[i + 1].call !== l.call || l.call === undefined]);
}
let parted = null;
async function play() {
  const g = await Game.open();
  if (legacy) await g.page.evaluate(() => { window.__sfxLegacy = true; });
  await g.start(seed);
  const fails = [];
  for (let i = 0; i < actions.length; i++) {
    const [t, a, endOfCall] = actions[i];
    const r = await g.call(t, a); const ok = !(r.result && r.result.ok === false); if (!ok) fails.push(t);
    if (endOfCall) await g.page.evaluate(() => { window.KARDASHEV.warnTick(); });
    // the first call that came out differently from the run itself
    if (logged && !parted) { const l = logged[i], gt = await g.page.evaluate(() => G.time); if (ok !== l.ok || Math.abs(gt - l.t) > 0.15) parted = `action line ${i + 1} (${t}): the run got ${l.ok ? 'ok' : 'a failure'} at ${l.t}s, the replay ${ok ? 'ok' : 'a failure'} at ${gt.toFixed(1)}s`; }
  }
  const snap = await g.page.evaluate(() => JSON.stringify({ t: G.time.toFixed(4), x: G.player.x.toFixed(4), y: G.player.y.toFixed(4), inv: G.inv, goal: G.goal, stats: G.stats, ents: G.worlds.map(w => w.layers.map(L => L.ents.size)) }));
  const m = await g.metrics(); await g.close();
  return { snap, m, fails };
}
const a = await play(), b = await play();
console.log(`${actions.length} actions, ${a.fails.length} failed; milestones ${a.m.milestones}, game time ${a.m.gameSeconds}s`);
console.log(a.snap === b.snap ? 'two replays match exactly' : 'replays DIFFER\n' + a.snap.slice(0, 400) + '\n' + b.snap.slice(0, 400));
if (logged) console.log(parted ? 'the replay parts from the logged run at ' + parted : 'every call came out as in the logged run' + (legacy ? ' (legacy log: sounds drew game rolls)' : ''));
process.exit(a.snap === b.snap && !parted ? 0 : 1);
