// Let a Claude model play a scored benchmark run through the game's own tools.
//   npm i @anthropic-ai/sdk playwright   (once, in bench/)
//   ant auth login        # or set ANTHROPIC_API_KEY
//   node bench/agent-claude.mjs --scenario steam-sprint --model claude-opus-5-5 --effort high
//
// The loop is written out by hand (not the SDK tool runner) because the
// benchmark needs to own it: the action budget, the fair clock and the run log.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Game } from './game.mjs';
import { RunLog, SCENARIOS, act } from './run-log.mjs';
import { present, benchLine, LoadMeter } from './present.mjs';

const require = createRequire(import.meta.url);
const Anthropic = require('@anthropic-ai/sdk');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const scenario = arg('scenario', 'steam-sprint'), model = arg('model', 'claude-opus-5-5'), effort = arg('effort', 'high');
const cfg = SCENARIOS[scenario]; if (!cfg) throw new Error('unknown scenario ' + scenario);

const game = await Game.open();
await game.start(cfg.seed);
const log = new RunLog({ dir: path.resolve('bench/runs'), scenario, player: `${model} (${effort})`, kind: 'ai', model, effort });
const guide = fs.readFileSync(new URL('../llms.txt', import.meta.url), 'utf8');
const seen = {}, load = new LoadMeter();
const tools = (await game.tools()).map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));

const system = `You are playing The Kardashev, a factory game, through tools. This is a scored benchmark run.
Goal: climb as many milestones as you can (kardashev_state shows the current one and its progress). The ultimate goal is at least a Dyson sphere around your sun (kardashev_manual {"topic":"goal"} lists the milestones done and the next few on the way). Never give up: after a raid, a cave-in, a blackout or any other setback, rebuild and carry on. Keep playing until the game time runs out, and the run ends by itself when the budget is spent.
Budget: ${cfg.maxActions} actions (a kardashev_batch of up to 20 steps is one action) and ${cfg.maxGameSeconds} seconds of game time. Game time is frozen while you think; it moves only while an action plays out or when you call kardashev_wait. Each tool result ends with _bench: the budget left. Results are short by default; add "detail": true to any call's input to see its result in full. The first line of a result, when there is one, is the most urgent thing: buildings lost, a raid, power out, or a reminder question.
Play on your own until the budget runs out; nobody will answer questions. Keep notes short.

The game's guide for agents:
${guide}`;

const client = new Anthropic();
const messages = [{ role: 'user', content: `Scenario ${scenario}: ${cfg.about} Start now.` }];
let usage = { input: 0, output: 0, cacheRead: 0 }, end = 'budget';

loop: while (true) {
  let r;
  // only the tools whose systems are open (disclosure.js); the list grows as systems open
  const open = await game.openTools();
  try {
    r = await client.beta.messages.create({
      model, max_tokens: 16000, system, tools: tools.filter(t => open.has(t.name)), messages,
      thinking: { type: 'adaptive' }, output_config: { effort },
      cache_control: { type: 'ephemeral' },
      // old map dumps are the bulk of the context; let the server drop the oldest ones
      betas: ['context-management-2025-06-27'],
      context_management: { edits: [{ type: 'clear_tool_uses_20250919' }] },
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) { await new Promise(s => setTimeout(s, 30000)); continue; }
    throw e;
  }
  usage.input += r.usage.input_tokens; usage.output += r.usage.output_tokens; usage.cacheRead += r.usage.cache_read_input_tokens || 0;
  // the model's words and its (summarized) thinking go in the log, so a replay can show why it acted
  for (const b of r.content) {
    if (b.type === 'text' && b.text.trim()) log.note(b.text.trim().slice(0, 2000));
    else if (b.type === 'thinking' && b.thinking && b.thinking.trim()) log.note('(thinking) ' + b.thinking.trim().slice(0, 2000));
  }
  messages.push({ role: 'assistant', content: r.content });
  // no model fallback: a refusal ends the run, so a score always belongs to one model
  if (r.stop_reason === 'refusal') { end = 'refusal'; break; }
  if (r.stop_reason === 'end_turn') {
    const m = await game.metrics(), left = log.budgetLeft(m);
    if (left.actions <= 0 || left.gameSeconds <= 0) break;
    messages.push({ role: 'user', content: `Budget left: ${left.actions} actions, ${left.gameSeconds} game seconds. Keep playing.` });
    continue;
  }
  const results = [];
  for (const b of r.content.filter(b => b.type === 'tool_use')) {
    const m0 = await game.metrics(), left = log.budgetLeft(m0);
    if (left.actions <= 0 || left.gameSeconds <= 0) { end = 'budget'; break loop; }
    const out = await act(game, log, b.name, b.input), m = out.metrics;
    // the information budget (present.mjs): a headline first, terse results unless "detail": true
    const p = present(out.result, { tool: b.name, input: b.input, schema: (tools.find(t => t.name === b.name) || {}).input_schema, bench: benchLine({ gameSeconds: out.gameSeconds, clock: m.gameSeconds, maxGameSeconds: cfg.maxGameSeconds, milestones: m.milestones, calls: log.calls, budgetLeft: log.budgetLeft(m) }), seen });
    load.add(b.name, p.text, !!p.body.shortened);
    results.push({ type: 'tool_result', tool_use_id: b.id, content: p.text, ...(out.result && out.result.ok === false ? { is_error: true } : {}) });
    process.stdout.write(`${log.actions} ${b.name} ${JSON.stringify(b.input)} -> ${out.result && out.result.ok === false ? 'FAIL ' + out.result.error : 'ok'} | t=${m.gameSeconds}s milestones=${m.milestones}\n`);
  }
  messages.push({ role: 'user', content: results });
}

const summary = log.finish(await game.metrics(), { end, usage, pageErrors: game.errors.slice(0, 20), load: load.summary() });
await game.screenshot(log.file.replace(/\.jsonl$/, '.png'));
console.log(JSON.stringify({ score: summary.score, milestones: summary.metrics.milestones, milestone: summary.metrics.milestone, actions: summary.actions, usage }, null, 1));
await game.close();
