// A run log: one JSON line per action, plus a summary at the end.
// Any harness (the Claude agent loop, the step-by-step server, a human's
// browser session later) writes the same shape, so runs can be compared.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { score } from './game.mjs';

// the game commit a run was played on: a replay must use the same rules
const gameVersion = (() => { try { return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return 'unknown'; } })();

export const SCENARIOS = {
  // the first rung: a fresh Steam Age start on a fixed map
  'steam-sprint': { seed: 20261205, maxActions: 400, maxGameSeconds: 3600,
    about: 'New game on seed 20261205. Climb as many milestones as you can within 400 actions and one hour of game time.' },
  // a short smoke test for harness changes
  'smoke': { seed: 20261205, maxActions: 40, maxGameSeconds: 600, about: 'Forty actions, to check that a harness works.' },
};

export class RunLog {
  constructor({ dir, scenario, player, kind, model }) {
    const id = `${new Date().toISOString().replace(/[:.]/g, '-')}_${scenario}_${String(player).replace(/[^\w.-]+/g, '-')}`;
    fs.mkdirSync(dir, { recursive: true });
    Object.assign(this, { id, scenario, player, kind, model, file: path.join(dir, id + '.jsonl'), actions: 0, errors: 0, curve: [], started: Date.now() });
    this.write({ type: 'start', id, scenario, player, kind, model, gameVersion, config: SCENARIOS[scenario], at: new Date().toISOString() });
  }
  write(o) { fs.appendFileSync(this.file, JSON.stringify(o) + '\n'); }
  action(tool, input, out, metrics) {
    this.actions++; if (out.result && out.result.ok === false) this.errors++;
    const last = this.curve[this.curve.length - 1];
    if (!last || last.milestones !== metrics.milestones || last.research !== metrics.research || this.actions % 10 === 0)
      this.curve.push({ action: this.actions, t: metrics.gameSeconds, milestones: metrics.milestones, research: metrics.research, k: metrics.kardashev });
    this.write({ type: 'action', n: this.actions, tool, input, ok: out.result ? out.result.ok !== false : true, error: out.result && out.result.error, gameSeconds: out.gameSeconds, t: metrics.gameSeconds, milestones: metrics.milestones });
  }
  note(text) { this.write({ type: 'note', n: this.actions, text }); }
  finish(metrics, extra = {}) {
    const summary = { type: 'summary', id: this.id, gameVersion, scenario: this.scenario, player: this.player, kind: this.kind, model: this.model,
      score: score(metrics), actions: this.actions, failedActions: this.errors, wallSeconds: Math.round((Date.now() - this.started) / 1000), metrics, curve: this.curve, ...extra };
    this.write(summary);
    return summary;
  }
  budgetLeft(metrics) {
    const c = SCENARIOS[this.scenario];
    return { actions: c.maxActions - this.actions, gameSeconds: Math.round(c.maxGameSeconds - metrics.gameSeconds) };
  }
}
