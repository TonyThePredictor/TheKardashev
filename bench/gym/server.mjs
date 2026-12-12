// The gym for agents: one scenario of one system, played through the same kardashev_* tools
// and the same fair clock as the benchmark (bench/server.mjs), with the scenario's goal checked
// after every call. Results carry `gym` (passed, and how far); the run ends when the goal is met
// or the budget is spent. The run log is a benchmark log, so the replay viewer plays it, live too.
//   node bench/gym/server.mjs --scenario belts --port 7411 --player "claude-haiku-5-5" --model claude-haiku-5-5
//   BENCH_PORT=7411 node bench/play.mjs gym                (the goal, the budget, and how far you are)
//   BENCH_PORT=7411 node bench/play.mjs look '{"radius":12}'
//   open http://127.0.0.1:7411/                            (watch it live in the replay viewer)
//   node bench/gym/server.mjs --list                       (every scenario)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../game.mjs';
import { RunLog, SCENARIOS, act } from '../run-log.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const game = await Game.open();
const list = await game.page.evaluate(() => GYM.list());
if (process.argv.includes('--list')) { for (const s of list) console.log(`${s.id.padEnd(12)} ${s.system.padEnd(48)} ${s.goal}`); await game.close(); process.exit(0); }
const id = arg('scenario'), sc = list.find(s => s.id === id);
if (!sc) { console.error('give --scenario, one of: ' + list.map(s => s.id).join(' ')); await game.close(); process.exit(2); }
const port = +arg('port', 7411), SEED = await game.page.evaluate(() => GYM.SEED);
// a gym scenario is a benchmark scenario of its own: its seed, budget and goal go in the log's start line
const name = 'gym-' + id;
SCENARIOS[name] = { seed: SEED, gym: id, maxActions: sc.budget.calls, maxGameSeconds: sc.budget.gameSeconds, about: sc.goal };
await game.start(SEED);
await game.page.evaluate(id => GYM.apply(id), id);
const log = new RunLog({ dir: path.resolve(arg('dir', 'bench/gym/runs')), scenario: name, player: arg('player', 'anonymous'), kind: arg('kind', 'ai'), model: arg('model', ''), effort: arg('effort', null) });
let done = null, toolList = null;
const tools = async () => (toolList ||= await game.tools());
const gymNow = () => game.page.evaluate(() => GYM.check());
const finish = async () => { if (!done) { const g = await gymNow(); done = log.finish(await game.metrics(), { gym: { ...sc, ...g }, pageErrors: game.errors.slice(0, 20) }); console.log(`gym ${id}: ${g.passed ? 'PASSED at ' + g.passedAt + ' s' : 'not passed'} (${g.detail}); ${log.calls} calls`); } return done; };

async function handle(body) {
  if (body.op === 'tools') return tools();
  if (body.op === 'help') { const t = (await tools()).find(t => t.name === body.tool); return t || { ok: false, error: 'unknown tool ' + body.tool }; }
  if (body.op === 'gym') { const m = await game.metrics(); return { ...sc, status: await gymNow(), budgetLeft: log.budgetLeft(m), calls: log.calls }; }
  if (body.op === 'metrics') { const m = await game.metrics(); return { ...m, budgetLeft: log.budgetLeft(m) }; }
  if (body.op === 'note') { log.note(body.text); return { ok: true }; }
  if (body.op === 'screenshot') { await game.screenshot(body.file); return { ok: true, file: body.file }; }
  if (body.op === 'finish' || done) return { ok: false, error: 'the gym run is over', summary: await finish() };
  const m0 = await game.metrics(), left = log.budgetLeft(m0);
  if (left.actions <= 0 || left.gameSeconds <= 0) return { ok: false, error: 'budget spent: the run is over', summary: await finish() };
  const out = await act(game, log, body.tool, body.input || {}, body.why), m = out.metrics;
  if (out.result && out.result.ok === false && body.tool !== 'kardashev_batch') { const t = (await tools()).find(t => t.name === body.tool); if (t) out.result.usage = t.inputSchema; }
  const g = await gymNow(), l2 = log.budgetLeft(m);
  if (g.passed || l2.actions <= 0 || l2.gameSeconds <= 0) await finish();
  return { ...out.result, gym: { passed: g.passed, progress: g.detail, ...(done ? { over: true } : {}) }, _bench: { gameSeconds: out.gameSeconds, clock: m.gameSeconds, calls: log.calls, budgetLeft: l2 } };
}

// the game's own files, so the replay viewer can watch this run live: / opens it
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
function serve(req, res) {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/') { res.writeHead(302, { location: '/index.html#replay&log=/log&live=1&play=1&speed=10' }); return res.end(); }
  if (u.pathname === '/log') { res.setHeader('content-type', 'text/plain'); res.setHeader('cache-control', 'no-store'); return res.end(fs.readFileSync(log.file)); }
  const f = path.join(ROOT, path.normalize(decodeURIComponent(u.pathname)).replace(/^([/\\])+/, ''));
  if (!f.startsWith(ROOT) || /[/\\]\.|node_modules|[/\\]runs[/\\]/.test(f.slice(ROOT.length)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
}
http.createServer((req, res) => {
  if (req.method === 'GET') return serve(req, res);
  let b = ''; req.on('data', c => b += c);
  req.on('end', async () => {
    let out; try { out = await handle(JSON.parse(b || '{}')); } catch (e) { out = { ok: false, error: String(e.message || e) }; }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out));
  });
}).listen(port, '127.0.0.1', () => console.log(`gym ${id} (${sc.system}) run ${log.id} on http://127.0.0.1:${port}\ngoal: ${sc.goal}`));
