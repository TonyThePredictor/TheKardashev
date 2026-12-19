// A run log: one JSON line per action, plus a summary at the end.
// Any harness (the Claude agent loop, the step-by-step server, a human's
// browser session later) writes the same shape, so runs can be compared.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { score } from './game.mjs';

// the game commit a run was played on: a replay must use the same rules
// (KARDASHEV_GAME_VERSION when the game ships without git, as in the the-kardashev-mcp package)
const HERE = path.dirname(fileURLToPath(import.meta.url));
const gameVersion = process.env.KARDASHEV_GAME_VERSION || (() => { try { return execSync('git rev-parse HEAD', { cwd: HERE, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return 'unknown'; } })();

export const SCENARIOS = {
  // the first rung: a fresh Steam Age start on a fixed map
  // rules v3 (round 3 on): 5000 actions, 4 game hours, a batch is one action, hand-feeding without the small cap
  // rules v4 (round 4 on): results carry a `reminder` question now and then (no progress, a machine standing
  // still, hand-feeding over and over, the same failure again and again; api.js K.reminder)
  // rules v5 (round 5 on): the workshop, a coal-fired machine for gears, cable, circuits and pipes with no
  // research, and a milestone for it after Copper wire (Wheels that turn themselves): one more milestone to score
  // rules v6 (round 6 on): progressive disclosure: briefings as ages and systems open, locked tools hidden from lists, a short llms.txt
  // rules v7 (round 7 on): research queue; Logistics opens by laying 50 belts and Steel by smelting 400 iron
  // plates (no packs); inserters top up fuel only to 5; long-arm and sorting inserters; splitter favour and
  // filter; Bigger grips; Deep cutting (repeatable, extra ore); electric drills mine 5x5; a drifting smoke cloud
  // that trees soak up and that scales rival anger at smoke by how much of it reaches their land
  // rules v9: insert/take/feed/collect take 2 s of game time per building served; milestone Hands off (42 now);
  //   walk stops beside a tree it cannot reach, collect with nothing ready is ok, a blanket feed never switches a furnace's recipe
  // rules v8: buildings, items and research are disclosed as met (item/recipe ids lost their enums in tool schemas;
  //   the manual lists only met buildings, shown research and the next milestones; unmet ids answer as unknown)
  // rules v11: Industrial Revolution costs half (50 units before the age multiplier); new milestones Strike oil
  //   (pump 500 crude) before Black gold and First rails (lay 40 rail) before All aboard; 46 milestones
  // rules v10: the first milestone asks 5 stone and 5 coal (no trees), so the first machine runs sooner; new milestones
  //   Steel works (50 steel, after One megawatt) and Pistons (10 engine units, after Industrial Revolution) fill the longest gaps (44 now)
  // rules v12: kardashev_report_bug in the tool list (free: no action, no game time, at most 10 a run; written to the log as a `report` line)
  // rules v13: Oil prospecting (oil wells, 25 units) before Oil processing (50), Railways (rails and stops, 25) before
  //   Freight trains (50): same totals; milestone Research hall (six labs at once) before Industrial Revolution; 47 milestones
  //   raids short of war: 90 s warning (ultimatum), each raid razes a few buildings then goes home, turns back above -40;
  //   buildings the rival's land grows over cost 0.18/min (0.6 if put inside); land forecast (landSoon, land-ahead news)
  // rules v14: climate damage over 40 angers the rival only for your share of the smoke lately (not theirs); their smoke
  //   comes from their works (razed works cut it); climate accord (diplomacy accord): both sides cap smoke, filters on your
  //   burners (half smoke, 1.25x fuel), breach after 5 min over the cap (-25); a walk-out by them gives cause for war
  // rules v15: under the accord the rival's smoke cap falls over the first hour to 0.8 an hour (below natural healing), so damage
  //   can fall; inserters with a bigger grip take no more than the target has room for (no jammed assemblers); machines no
  //   pole reaches are listed in power problems and warnings
  // rules v16 (round 13 on): a hand move also takes 0.5 s of game time for each stack moved (a person's click); a reminder when hand moves
  //   take 30% of the last 30 minutes; state.progress.handSecondsLastHour
  // rules v17: an inserter holding what a machine has not taken for 5 s puts it back where it took it from (no hand stuck
  //   after a recipe or research change or a race for the last room); bigger grips never take more than the target has room
  //   for (fuel slots, reactors, towers, chests too); inserters drop onto and take from splitters; research done by doing
  //   (Steel processing) no longer stops the labs' research; a recipe changed mid-craft through the API refunds the craft
  // rules v18 (the systems checks, bench/systems): a belt lane holds 4 items a tile all the way to its end (the last tile took a 5th);
  //   a splitter fed from two belts takes from each in turn; a machine's batch finishes on the tick it is due (a rounding slip
  //   cost one tick a batch); a research choice already made no longer blocks the queue; a distiller waits until every fluid it
  //   makes has room; putting a building down or taking one up no longer costs every machine on the planet a tick of power;
  //   drones bring back loads whose target is gone and builders skip plans they cannot reach; blueprints keep filters;
  //   a load keeps the smoke cloud and re-points drones, rockets and rivals at the right buildings
  // rules v19: kardashev_supply reads the factory as a supply graph (each machine's inputs and what brings them, broken
  //   links, self-fed back to the drills) and hand routes (what was carried from where to where, and its hand time) are
  //   named in the hand-time and hand-fed reminders and state.progress.handRoutesLastHour; a Closed loop milestone
  //   (48 in all) after Research hall: labs research 10 minutes on packs from a chain with no hand in it back to the drills
  // rules v20: inserters taking out of a lab show as broken links; Chemistry loop (after Chemistry) and Logic loop (after
  //   Thinking sand) ask for a closed loop on chemistry and logic pack research (50 milestones); state goal.closestLoop names
  //   the lab nearest to a closed loop and what breaks its chain; hand-time, hand-fed, idle and stalled-loop reminders name
  //   the first gap in the chain
  // rules v21: the drill is milestone 1 and the starting kit has 5 coal
  // rules v22: the loop check follows an inserter (or sorting inserter) lifting items off one belt onto another, and
  //   chests filled by a self-fed chain; a chemical machine stopped by a full output fluid gets an idle reminder
  //   that names the fluid
  'steam-sprint': { seed: 20261205, rules: 23, maxActions: 5000, maxGameSeconds: 4 * 3600,
    about: 'New game on seed 20261205. Climb as many milestones as you can within 5000 actions and four hours of game time. A kardashev_batch of up to 20 steps counts as one action.' },
  // local playtest: a fresh map, a big budget
  'playtest': { seed: 20261207, maxActions: 1500, maxGameSeconds: 4*3600, about: 'Playtest on seed 20261207: get as far as you can.' },
  // the benchmark map with no time limit (Nuno 2026-12-18: runs have no time limit from now on): no budget of
  // actions or game time; the run ends only when no milestone has come for 8 hours of game time (a stall)
  'open-climb': { seed: 20261205, rules: 23, maxActions: 1e6, maxGameSeconds: 1e7, stallSeconds: 8 * 3600,
    about: 'New game on seed 20261205 with no time limit. Climb as many milestones as you can; the run ends only when 8 hours of game time pass with no new milestone. A kardashev_batch of up to 20 steps counts as one action.' },
  // free play on the benchmark map: no real budget, not for the leaderboard
  'sandbox': { seed: 20261205, maxActions: 1e6, maxGameSeconds: 1e7, about: 'Free play on seed 20261205, no budget. Not scored on the leaderboard.' },
  // a short smoke test for harness changes
  'smoke': { seed: 20261205, maxActions: 40, maxGameSeconds: 600, about: 'Forty actions, to check that a harness works.' },
};

export class RunLog {
  constructor({ dir, scenario, player, kind, model, effort = null }) {
    const id = `${new Date().toISOString().replace(/[:.]/g, '-')}_${scenario}_${String(player).replace(/[^\w.-]+/g, '-')}`;
    fs.mkdirSync(dir, { recursive: true });
    Object.assign(this, { id, scenario, player, kind, model, effort, file: path.join(dir, id + '.jsonl'), actions: 0, calls: 0, errors: 0, reports: 0, curve: [], started: Date.now() });
    // rng 2: the game's dice no longer move with sounds (ui.js sfx), so a replay needs no help to match (replay.js)
    this.write({ type: 'start', id, scenario, player, kind, model, effort, gameVersion, rng: 2, config: SCENARIOS[scenario], at: new Date().toISOString() });
  }
  // Picks up a run whose server stopped (a machine restart): replays every logged step on a
  // fresh game, rebuilds the counters and the curve exactly as they were, and goes on
  // writing to the same file. Wall-clock time spent down is not counted.
  static async resume(file, game) {
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l));
    const st = lines[0]; if (st.type !== 'start') throw new Error('not a run log: ' + file);
    if (lines.some(l => l.type === 'summary')) throw new Error('that run is already finished');
    const log = Object.create(RunLog.prototype);
    Object.assign(log, { id: st.id, scenario: st.scenario, player: st.player, kind: st.kind, model: st.model, effort: st.effort ?? null, file, actions: 0, calls: 0, errors: 0, curve: [], reports: lines.filter(l => l.type === 'report').length });
    await game.start(SCENARIOS[st.scenario].seed);
    let lastTs = Date.parse(st.at), parted = null;
    for (const l of lines.filter(l => l.type === 'action')) {
      const out = await game.call(l.tool, l.input || {}), m = await game.metrics();
      log.calls = l.call;
      if (!l.step || l.step === 1) log.actions = l.n - 1;
      // the same counting as action(), without writing the line again
      if (!l.step || l.step === 1) log.actions++; if (out.result && out.result.ok === false) log.errors++;
      const last = log.curve[log.curve.length - 1];
      if (!last || last.milestones !== m.milestones || last.research !== m.research || log.actions % 10 === 0)
        log.curve.push({ action: log.actions, t: m.gameSeconds, milestones: m.milestones, research: m.research, k: m.kardashev });
      if (!parted && ((out.result ? out.result.ok !== false : true) !== l.ok || Math.abs(m.gameSeconds - l.t) > 0.15)) parted = `action line n=${l.n} step=${l.step || 0} (${l.tool})`;
      if (l.ts) lastTs = l.ts;
    }
    // wallSeconds counts only time the server was up: earlier outages are taken out too
    const down = lines.filter(l => l.type === 'resume').reduce((a, l) => a + (l.downMs || 0), 0);
    log.started = Date.now() - Math.max(0, lastTs - Date.parse(st.at) - down);
    log.write({ type: 'resume', at: new Date().toISOString(), afterAction: log.actions, calls: log.calls, downMs: Date.now() - lastTs, ...(parted ? { parted } : {}) });
    return { log, parted };
  }
  write(o) { fs.appendFileSync(this.file, JSON.stringify(o) + '\n'); }
  // count: false for the second and later steps of a batch, which rides on the batch's one action
  action(tool, input, out, metrics, { count = true, step, why } = {}) {
    const call = this.calls;
    if (count) this.actions++; if (out.result && out.result.ok === false) this.errors++;
    const last = this.curve[this.curve.length - 1];
    if (!last || last.milestones !== metrics.milestones || last.research !== metrics.research || this.actions % 10 === 0)
      this.curve.push({ action: this.actions, t: metrics.gameSeconds, milestones: metrics.milestones, research: metrics.research, k: metrics.kardashev });
    this.write({ type: 'action', n: this.actions, call, ...(step ? { step } : {}), tool, input, ok: out.result ? out.result.ok !== false : true, error: out.result && out.result.error, gameSeconds: out.gameSeconds, t: metrics.gameSeconds, milestones: metrics.milestones, ts: Date.now(), ...(out.result && out.result.reminder ? { reminder: out.result.reminder } : {}), ...(why ? { why: String(why).slice(0, 2000) } : {}) });
  }
  note(text) { this.write({ type: 'note', n: this.actions, text }); }
  // a bug the player reports (kardashev_report_bug): a line of its own, after the action it follows, so the log
  // up to here replays to the exact state the player saw. It is no action: nothing is counted and no time passes.
  report(input, metrics) {
    const cut = (v, n) => String(v ?? '').trim().slice(0, n);
    const title = cut(input && input.title, 120);
    if (!title) return { ok: false, error: 'title: say in a few words what looks broken' };
    if ((this.reports || 0) >= REPORT_MAX) return { ok: false, error: `at most ${REPORT_MAX} bug reports a run: this one was not kept` };
    this.reports = (this.reports || 0) + 1;
    this.write({ type: 'report', n: this.actions, call: this.calls, t: metrics.gameSeconds, milestones: metrics.milestones, title, expected: cut(input.expected, 300), actual: cut(input.actual, 600), ts: Date.now() });
    return { ok: true, reported: this.reports, left: REPORT_MAX - this.reports, note: 'kept in the run log with the state of the game at this call' };
  }
  finish(metrics, extra = {}) {
    const summary = { type: 'summary', id: this.id, gameVersion, scenario: this.scenario, player: this.player, kind: this.kind, model: this.model, effort: this.effort,
      score: score(metrics), actions: this.actions, calls: this.calls, failedActions: this.errors, wallSeconds: Math.round((Date.now() - this.started) / 1000), metrics, curve: this.curve, ...extra };
    this.write(summary);
    return summary;
  }
  budgetLeft(metrics) {
    const c = SCENARIOS[this.scenario];
    const left = { actions: c.maxActions - this.actions, gameSeconds: Math.round(c.maxGameSeconds - metrics.gameSeconds) };
    if (c.stallSeconds) {
      // game time since the current milestone count was first reached: the run ends after stallSeconds of it
      const since = (this.curve.find(e => e.milestones === metrics.milestones) || { t: 0 }).t;
      const stall = Math.round(c.stallSeconds - (metrics.gameSeconds - since));
      if (stall < left.gameSeconds) { left.gameSeconds = stall; left.stall = true; }
    }
    return left;
  }
}

// One agent call, logged and budgeted: a single tool, or kardashev_batch with up
// to 20 steps (kardashev_wait allowed). From rules v3 on a whole batch counts as
// ONE action against the scenario budget, however many steps it holds. Game time
// is still checked before every step, so a batch stops when the clock runs out.
// Each step is still logged as its own line (with step: i), so a run replays
// exactly. log.calls counts the calls themselves.
const BATCH_MAX = 20, REPORT_MAX = 10, REPORT_TOOL = 'kardashev_report_bug';
const compact = (r, full) => {
  if (!r || typeof r !== 'object' || full) return r;
  const j = JSON.stringify(r);
  return j.length <= 400 ? r : { ...(r.reminder ? { reminder: r.reminder } : {}), ok: r.ok, ...(r.error ? { error: r.error } : {}), ...(r.news ? { news: r.news } : {}), ...(r.briefing ? { briefing: r.briefing } : {}), note: 'result shortened in a batch: read it with its own call' };
};
const spent = (left, needAction, m) => (needAction && left.actions <= 0) || left.gameSeconds <= 0 || !!(m && m.lost);
// why: the player's own words on what this call is for, kept in the log for replays (optional)
export async function act(game, log, tool, input = {}, why) {
  // free, and never part of the game: the page is not called, so a replay of the action lines is untouched
  if (tool === REPORT_TOOL) { const m = await game.metrics(); return { result: log.report(input, m), gameSeconds: 0, metrics: m }; }
  log.calls++;
  // needAction: this step takes an action from the budget (false for later steps of a batch)
  const one = async (name, inp, needAction, step) => {
    const m0 = await game.metrics(), left = log.budgetLeft(m0);
    if (spent(left, needAction, m0)) return { result: { ok: false, error: m0.lost ? 'the game is over (your civilization was absorbed in a lost war): the run is over, call finish' : left.gameSeconds <= 0 ? (left.stall ? 'no milestone for 8 hours of game time: the run is over' : 'game time spent: the run is over') : 'budget spent: the run is over', budgetSpent: true }, gameSeconds: 0, m: m0 };
    // a wait never runs past the end of the game-time budget
    if (name === 'kardashev_wait' && inp && inp.seconds > left.gameSeconds) inp = { ...inp, seconds: Math.max(1, left.gameSeconds) };
    const out = await game.call(name, inp);
    const m = await game.metrics();
    // no question once the run is over: there is no next call to act on it
    if (out.result && out.result.reminder && spent(log.budgetLeft(m), false, m)) { out.result = { ...out.result }; delete out.result.reminder; }
    log.action(name, inp, out, m, { count: needAction, step, why: needAction ? why : null });
    return { ...out, m };
  };
  if (tool !== 'kardashev_batch') {
    const out = await one(tool, input, true);
    return { result: out.result, gameSeconds: out.gameSeconds, metrics: out.m };
  }
  const steps = input && input.steps;
  const bad = !Array.isArray(steps) || !steps.length ? 'steps: give a list of {tool, input}' : steps.length > BATCH_MAX ? `at most ${BATCH_MAX} steps in one batch` : null;
  if (bad) return { result: { ok: false, error: bad }, gameSeconds: 0, metrics: await game.metrics() };
  const results = [], fails = [], keepGoing = !!(input && input.keepGoing); let secs = 0, m = null, ok = true, stopped = false;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i] || {}, raw = String(st.tool || ''), name = raw.startsWith('kardashev_') ? raw : 'kardashev_' + raw;
    const out = name === 'kardashev_batch' || name === REPORT_TOOL ? { result: { ok: false, error: name === REPORT_TOOL ? 'kardashev_report_bug is its own call, not a batch step' : 'a batch cannot hold another batch' }, gameSeconds: 0, m: await game.metrics() } : await one(name, st.input || {}, i === 0, i + 1);
    secs += out.gameSeconds || 0; m = out.m;
    const failed = !out.result || out.result.ok === false;
    results.push({ step: i + 1, tool: name, ...compact(out.result, failed || i === steps.length - 1) });
    if (failed) { ok = false; fails.push(i + 1); if (!keepGoing || (out.result && out.result.budgetSpent)) { stopped = true; break; } }
  }
  // reminders from any step go first in the batch's result, so they are read
  const rems = results.map(r => r.reminder).filter(Boolean);
  return { result: { ...(rems.length ? { reminder: rems.join(' ') } : {}), ok, ran: results.length, of: steps.length, ...(stopped ? { stoppedAt: results.length } : ok ? {} : { failed: fails }), results }, gameSeconds: +secs.toFixed(2), metrics: m };
}
