// Rank every finished run in bench/results (and bench/runs) by scenario.
//   node bench/leaderboard.mjs            -> a text table
//   node bench/leaderboard.mjs --json     -> leaderboard.json shape, for a site to show
import fs from 'node:fs';
import path from 'node:path';

const dirs = ['bench/results', 'bench/runs'].filter(d => fs.existsSync(d));
const runs = [];
for (const d of dirs) for (const f of fs.readdirSync(d).filter(f => f.endsWith('.jsonl'))) {
  const lines = fs.readFileSync(path.join(d, f), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  const s = lines.find(l => l.type === 'summary'); if (s && !runs.some(r => r.id === s.id)) runs.push(s);
}
// score first, then less game time, then fewer actions
runs.sort((a, b) => a.scenario.localeCompare(b.scenario) || b.score - a.score || a.metrics.gameSeconds - b.metrics.gameSeconds || a.actions - b.actions);
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(runs.map(({ curve, pageErrors, ...r }) => r), null, 1));
} else {
  let sc = '';
  for (const r of runs) {
    if (r.scenario !== sc) { sc = r.scenario; console.log(`\n${sc}\n${'player'.padEnd(36)} kind  score  miles  research  K       actions  fails  game-min`); }
    const m = r.metrics;
    console.log(`${r.player.slice(0, 35).padEnd(36)} ${r.kind.padEnd(5)} ${String(r.score).padStart(5)}  ${String(m.milestones).padStart(5)}  ${String(m.research).padStart(8)}  ${m.kardashev == null ? '  -   ' : m.kardashev.toFixed(3)}  ${String(r.actions).padStart(7)}  ${String(r.failedActions).padStart(5)}  ${(m.gameSeconds / 60).toFixed(1).padStart(8)}`);
  }
}
