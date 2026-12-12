#!/usr/bin/env node
// the-kardashev-mcp: The Kardashev as a standard MCP server (stdio).
//
// Any MCP client (Claude Code, Claude Desktop, Cursor, an Agent SDK loop...)
// plays the real game: the server opens index.html in a headless browser and
// offers the page's own kardashev_* tools with their full input schemas, plus
// kardashev_wait and a few run tools. Same rules as the benchmark harness in
// bench/: a fixed seed per scenario, a clock that stops while the agent thinks,
// budgets of actions and game time, and a run log that replays exactly.
//
//   node mcp/server.mjs                              steam-sprint, the scored scenario
//   node mcp/server.mjs --scenario sandbox           free play, no budget
//   node mcp/server.mjs submit <run.jsonl> --player "name"   send a finished run to the leaderboard
//
// Everything human-readable goes to stderr: stdout belongs to the protocol.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const flag = k => argv.includes('--' + k);

// From a clone of the repository, take the game as it is in the working tree
if (fs.existsSync(path.join(PKG, '..', 'index.html')) && fs.existsSync(path.join(PKG, 'scripts', 'bundle.mjs'))) {
  const { bundle } = await import('./scripts/bundle.mjs');
  bundle({ quiet: true });
}
if (!fs.existsSync(path.join(PKG, 'game', 'index.html'))) { console.error('the-kardashev-mcp: the game files are missing (run `npm run bundle` in a clone)'); process.exit(1); }
process.env.KARDASHEV_GAME_VERSION ||= fs.readFileSync(path.join(PKG, 'game', 'VERSION'), 'utf8').trim();

if (argv[0] === 'submit') { process.argv.splice(2, 1); await import('./lib/submit.mjs'); }
else if (argv[0] === 'help' || flag('help') || argv[0] === '-h') {
  console.error(`the-kardashev-mcp: play The Kardashev over MCP (stdio).
  --scenario <id>   steam-sprint (default, scored), playtest, sandbox (no budget), smoke
  --player <name>   name on the run log and leaderboard (default: the MCP client's name)
  --model <id>      the model playing, for the log
  --kind ai|human   default ai
  --runs <dir>      where run logs go (default ~/.kardashev/runs)
  --headful         show the browser window
  submit <run.jsonl> --player <name>   send a finished run to the public leaderboard`);
} else await serve();

async function serve() {
  const { Server } = await import('@modelcontextprotocol/sdk/server/index.js');
  const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
  const { ListToolsRequestSchema, CallToolRequestSchema } = await import('@modelcontextprotocol/sdk/types.js');
  const { Game, score } = await import('./lib/game.mjs');
  const { RunLog, SCENARIOS, act } = await import('./lib/run-log.mjs');
  const { present, benchLine, LoadMeter } = await import('./lib/present.mjs');

  const runsDir = path.resolve(arg('runs', path.join(os.homedir(), '.kardashev', 'runs')));
  const guide = fs.readFileSync(path.join(PKG, 'game', 'llms.txt'), 'utf8');
  let scenario = arg('scenario', 'steam-sprint');
  if (!SCENARIOS[scenario]) { console.error('unknown scenario ' + scenario + '. Known: ' + Object.keys(SCENARIOS).join(', ')); process.exit(1); }

  const server = new Server({ name: 'kardashev', version: JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8')).version }, {
    capabilities: { tools: { listChanged: true } },
    instructions: `You are playing The Kardashev, a factory game: build industry on the planet Ember from the Steam Age to the stars and climb its milestone ladder.
The ultimate goal is at least a Dyson sphere around your sun (kardashev_manual {"topic":"goal"} lists the milestones done and the next few on the way). Never give up: after a raid, a cave-in, a blackout or any other setback, rebuild and carry on. Keep playing until the game time runs out, and only call kardashev_finish_run when no game time is left.
Call kardashev_guide once for the full rules, then kardashev_state and kardashev_look. Coordinates are tiles; everything you touch must be within 14 tiles of the engineer.
Fair clock: game time is frozen while you think. It moves only while an action plays out (walking, mining, crafting) or when you call kardashev_wait (1 to 300 game seconds), which is how machines, smelting and research get work done.
Each scenario has a budget of actions and game time; every game action counts, reads included, and a whole kardashev_batch (up to 20 steps) counts as one. kardashev_run_status, kardashev_screenshot, kardashev_guide, kardashev_finish_run and kardashev_new_run are free. Finish with kardashev_finish_run to get the score and the run log.
Results are short by default; add "detail": true to any call's arguments to see its result in full. When a result has more than one text part, the first is the most urgent thing (buildings lost, a raid, power out, a reminder question).`,
  });

  // one game for the life of the server; kardashev_new_run starts it again
  let game = null, log = null, done = null, gameTools = [], opening = null, seen = {}, load = new LoadMeter(), listed = 0;
  const who = () => {
    const c = server.getClientVersion && server.getClientVersion();
    return arg('player', c ? `${c.name}${c.version ? ' ' + c.version : ''} (MCP)` : 'anonymous (MCP)');
  };
  async function open() {
    if (!game) { game = await Game.open({ headless: !flag('headful'), root: path.join(PKG, 'game') }); gameTools = await game.tools(); }
    await game.start(SCENARIOS[scenario].seed);
    log = null; done = null; seen = {}; load = new LoadMeter();
  }
  // the log starts with the first call, once the client has said who it is
  const ensureLog = () => {
    if (!log) { log = new RunLog({ dir: runsDir, scenario, player: who(), kind: arg('kind', 'ai'), model: arg('model', '') }); console.error(`the-kardashev-mcp: ${scenario} run ${log.id}`); }
    return log;
  };
  const ready = () => (opening ||= open());

  const free = n => ['kardashev_run_status', 'kardashev_screenshot', 'kardashev_guide', 'kardashev_finish_run', 'kardashev_new_run'].includes(n);
  const RUN_TOOLS = [
    { name: 'kardashev_guide', description: 'The full game guide for agents (llms.txt): every tool, the rules of each system, and tips. Free: costs no action and no game time.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
    { name: 'kardashev_run_status', description: 'The run so far: scenario, score, milestones, age, research, Kardashev index, buildings, and the actions and game seconds left in the budget. Free.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
    { name: 'kardashev_screenshot', description: 'A picture of the game screen around the engineer (JPEG). Free: the game clock does not move while it is taken.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
    { name: 'kardashev_finish_run', description: 'End the run: returns the final score, metrics and the path of the run log (which can be sent to the public leaderboard with `node mcp/server.mjs submit <log> --player <name>`). Game tools stop working until kardashev_new_run.', inputSchema: { type: 'object', properties: {} } },
    { name: 'kardashev_new_run', description: 'Start a fresh run from the scenario\'s fixed seed (the current one is finished first if it was not). Scenarios: ' + Object.entries(SCENARIOS).map(([k, v]) => `${k} (${v.maxActions >= 1e6 ? 'no budget' : v.maxActions + ' actions, ' + v.maxGameSeconds / 60 + ' game min'})`).join(', ') + '.',
      inputSchema: { type: 'object', properties: { scenario: { type: 'string', enum: Object.keys(SCENARIOS), description: 'default: the current scenario' } } } },
  ];

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    await ready();
    // only the tools whose systems are open (disclosure.js); the list grows as systems open
    const open = await game.openTools(); listed = open.size;
    return { tools: [...gameTools.filter(t => open.has(t.name)).map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema: inputSchema || { type: 'object', properties: {} }, ...(annotations ? { annotations } : {}) })), ...RUN_TOOLS] };
  });

  const text = (o, isError = false) => {
    const content = [];
    if (o && Array.isArray(o.map)) { const { map, ...rest } = o; content.push({ type: 'text', text: map.join('\n') }); o = rest; }
    content.unshift({ type: 'text', text: JSON.stringify(o) });
    return { content, ...(isError ? { isError: true } : {}) };
  };
  async function finish() {
    if (!done) done = log.finish(await game.metrics(), { pageErrors: game.errors.slice(0, 20), load: load.summary() });
    return { ...done, log: log.file, submit: `node "${path.join(PKG, 'server.mjs')}" submit "${log.file}" --player "<your name>"` };
  }

  server.setRequestHandler(CallToolRequestSchema, async req => {
    const name = req.params.name, input = req.params.arguments || {};
    try {
      await ready(); ensureLog();
      if (name === 'kardashev_guide') return { content: [{ type: 'text', text: guide }] };
      if (name === 'kardashev_run_status') { const m = await game.metrics(); return text({ scenario, about: SCENARIOS[scenario].about, runId: log.id, finished: !!done, score: score(m), budgetLeft: log.budgetLeft(m), actions: log.actions, calls: log.calls, ...m }); }
      if (name === 'kardashev_screenshot') { const buf = await game.screenshot(null, { type: 'jpeg', quality: 70 }); return { content: [{ type: 'image', data: buf.toString('base64'), mimeType: 'image/jpeg' }] }; }
      if (name === 'kardashev_finish_run') return text(await finish());
      if (name === 'kardashev_new_run') {
        if (input.scenario && !SCENARIOS[input.scenario]) return text({ ok: false, error: 'unknown scenario ' + input.scenario }, true);
        const prev = done ? null : await finish();
        scenario = input.scenario || scenario; opening = open(); await opening; ensureLog();
        return text({ ok: true, scenario, about: SCENARIOS[scenario].about, runId: log.id, previousRun: prev && { score: prev.score, log: prev.log } });
      }
      if (done) return text({ ok: false, error: 'the run is finished: call kardashev_new_run to play again', summary: { score: done.score, log: log.file } }, true);
      if (name !== 'kardashev_batch' && !gameTools.some(t => t.name === name)) return text({ ok: false, error: 'unknown tool ' + name }, true);
      const m0 = await game.metrics(), left = log.budgetLeft(m0);
      if (left.actions <= 0 || left.gameSeconds <= 0) { const s = await finish(); return text({ ok: false, error: 'budget spent: the run is over', summary: s }, true); }
      const out = await act(game, log, name, input), m = out.metrics, r = out.result || {};
      // the information budget (present.mjs): a headline first, terse results unless "detail": true
      const schema = (gameTools.find(t => t.name === name) || {}).inputSchema;
      const p = present(r, { tool: name, input, schema, bench: benchLine({ gameSeconds: out.gameSeconds, clock: m.gameSeconds, maxGameSeconds: SCENARIOS[scenario].maxGameSeconds, milestones: m.milestones, calls: log.calls, budgetLeft: log.budgetLeft(m) }), seen });
      load.add(name, p.text, !!p.body.shortened);
      // a system opened: tell the client its tool list changed
      if (listed && (await game.openTools()).size !== listed) { listed = 0; server.sendToolListChanged().catch(() => {}); }
      const content = [...(p.headline ? [{ type: 'text', text: p.headline }] : []), { type: 'text', text: JSON.stringify(p.body) }, ...(p.map ? [{ type: 'text', text: p.map.join('\n') }] : [])];
      return { content, ...(r.ok === false ? { isError: true } : {}) };
    } catch (e) {
      return text({ ok: false, error: String(e && e.message || e) }, true);
    }
  });

  const shutdown = async () => { try { if (log && !done) await finish(); } catch (e) {} try { if (game) await game.close(); } catch (e) {} process.exit(0); };
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
  process.stdin.on('close', shutdown);
  ready().catch(e => console.error('the-kardashev-mcp: ' + (e.message || e)));
  await server.connect(new StdioServerTransport());
}
