// Step-by-step play: keeps one benchmark game open and takes tool calls over
// local HTTP, so any agent (or a person with curl) can play a scored run.
//   node bench/server.mjs --scenario steam-sprint --player "claude-opus-5-5 (Claude Code)" --kind ai --model claude-opus-5-5 --effort high
//   node bench/server.mjs --resume bench/runs/<run>.jsonl --port 7311   (bring a stopped run back where it was)
//   node bench/play.mjs kardashev_look '{"radius":10}'
import http from 'node:http';
import path from 'node:path';
import { Game } from './game.mjs';
import { RunLog, SCENARIOS, act } from './run-log.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const port = +arg('port', 7311), resume = arg('resume', null);
const game = await Game.open();
let log;
if (resume) {
  // --resume <run.jsonl>: bring back a run whose server stopped, by replaying its log (RunLog.resume)
  const r = await RunLog.resume(path.resolve(resume), game); log = r.log;
  console.log(`resumed ${log.id} after action ${log.actions} (call ${log.calls})` + (r.parted ? `; WARNING the replay parted from the log at ${r.parted}` : '; every step came out as logged'));
} else {
  const scenario = arg('scenario', 'steam-sprint'), cfg = SCENARIOS[scenario]; if (!cfg) throw new Error('unknown scenario ' + scenario);
  await game.start(cfg.seed);
  log = new RunLog({ dir: path.resolve('bench/runs'), scenario, player: arg('player', 'anonymous'), kind: arg('kind', 'ai'), model: arg('model', ''), effort: arg('effort', null) });
}
const scenario = log.scenario;
let done = null, toolList = null;
const tools = async () => (toolList ||= await game.tools());

async function handle(body) {
  if (body.op === 'tools') return tools();
  if (body.op === 'help') { const t = (await tools()).find(t => t.name === body.tool); return t || { ok: false, error: 'unknown tool ' + body.tool }; }
  if (body.op === 'metrics') { const m = await game.metrics(); return { ...m, budgetLeft: log.budgetLeft(m) }; }
  if (body.op === 'note') { log.note(body.text); return { ok: true }; }
  if (body.op === 'screenshot') { await game.screenshot(body.file); return { ok: true, file: body.file }; }
  if (body.op === 'finish' || done) { if (!done) done = log.finish(await game.metrics(), { pageErrors: game.errors.slice(0, 20) }); return done; }
  const m0 = await game.metrics(), left = log.budgetLeft(m0);
  if (left.actions <= 0 || left.gameSeconds <= 0) { done = log.finish(m0, { pageErrors: game.errors.slice(0, 20) }); return { ok: false, error: 'budget spent: the run is over', summary: done }; }
  const out = await act(game, log, body.tool, body.input || {}, body.why), m = out.metrics;
  // a failed call shows the tool's arguments, so an agent need not guess them
  if (out.result && out.result.ok === false && body.tool !== 'kardashev_batch') {
    const t = (await tools()).find(t => t.name === body.tool);
    if (t) out.result.usage = t.inputSchema;
  }
  return { ...out.result, _bench: { gameSeconds: out.gameSeconds, clock: m.gameSeconds, milestones: m.milestones, calls: log.calls, budgetLeft: log.budgetLeft(m) } };
}

http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c);
  req.on('end', async () => {
    let out; try { out = await handle(JSON.parse(b || '{}')); } catch (e) { out = { ok: false, error: String(e.message || e) }; }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out));
  });
}).listen(port, '127.0.0.1', () => console.log(`benchmark ${scenario} run ${log.id} on http://127.0.0.1:${port}`));
