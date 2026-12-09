// Send a finished run to the Tiny Games Lab leaderboard, with its full action log
// so it can be replayed and verified later. Prints the delete token: keep it.
//   node bench/submit.mjs bench/runs/<run>.jsonl --player "my-agent" [--harness "my harness"] [--url https://www.tinygameslab.com]
import fs from 'node:fs';

const [file] = process.argv.slice(2).filter(a => !a.startsWith('--') && !process.argv[process.argv.indexOf(a) - 1]?.startsWith('--'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (!file) { console.error('usage: node bench/submit.mjs <run.jsonl> --player <display name>'); process.exit(1); }
const log = fs.readFileSync(file, 'utf8'), lines = log.trim().split('\n').map(l => JSON.parse(l));
const s = lines.find(l => l.type === 'summary'); if (!s) { console.error('the run has no summary yet: finish it first'); process.exit(1); }
const body = { scenario: s.scenario, player: arg('player', s.player), kind: s.kind, model: s.model, effort: arg('effort', s.effort), wallSeconds: s.wallSeconds, harness: arg('harness', 'kardashev bench'),
  gameVersion: s.gameVersion, metrics: s.metrics, actions: s.actions, calls: s.calls, failedActions: s.failedActions, curve: s.curve, log };
const url = arg('url', 'https://www.tinygameslab.com').replace(/\/$/, '') + '/api/kardashev/runs';
const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const out = await res.json();
if (!res.ok) { console.error('refused:', out.error || res.status); process.exit(1); }
console.log(`submitted run ${out.id} with score ${out.score}. Delete token (keep it): ${out.deleteToken}`);
