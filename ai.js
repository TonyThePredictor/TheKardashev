// ============================================================
// Machine minds: compute farms turn processors and power into AI capability,
// which speeds up research and machines. At Self-improvement the player picks
// a path for good: bounded AI stops at a safe ceiling; recursive
// self-improvement has no ceiling, but each step costs more power and
// processors, and if capability runs too far ahead of alignment (oversight
// centers) the AI starts acting on its own goals.
// ============================================================
'use strict';

const AI = {
  grow: 0.02,        // capability a working farm adds per second
  ceilingEarly: 5,   // before the choice
  ceilingBounded: 10,
  rsi: 0.08,         // self-improvement: growth multiplies by 1 + rsi * capability
  decay: 0.02,       // per second with no working farm (exponential)
  align: 0.03,       // alignment an oversight center adds per second
  alignScale: 0.1,   // ...times 1 + alignScale * capability
  slack: 5,          // capability may lead alignment by this much safely
  research: 0.05,    // +5% research speed per capability point
  machine: 0.02,     // +2% machine speed per capability point
  procEvery: 10,     // seconds per processor a farm eats (at capability 0)
  cooldown: 45,      // seconds between incidents
};
const aiPath = () => G.tech.done['self-improvement'] ? 'rsi' : G.tech.done['bounded-ai'] ? 'bounded' : null;
const aiCap = () => (G.ai && G.ai.cap) || 0;
function aiCeiling() { const p = aiPath(); return p === 'rsi' ? Infinity : p === 'bounded' ? AI.ceilingBounded : G.tech.done['machine-learning'] ? AI.ceilingEarly : 0; }
// the AI's lead over its oversight: above zero, an unbounded AI starts to act on its own
function aiGap() { return aiPath() === 'rsi' ? aiCap() - ((G.ai && G.ai.align) || 0) - AI.slack : 0; }
function aiResearchBonus() { return 1 + AI.research * aiCap(); }
function aiMachineBonus() { return Math.min(3, 1 + AI.machine * aiCap()); } // machines top out at 3x; research does not
// power a farm draws: an unbounded mind needs ever more compute
function farmPower(e) { const b = BUILD[e.type]; return b.power * (aiPath() === 'rsi' ? 1 + aiCap() / 10 : 1) * (G.ai && G.ai.grab > 0 ? 3 : 1); }

// every layer, every tick: farms eat processors and power, oversight centers power
function tickAIMachines(P, w, sat, want) {
  for (const e of P.ents.values()) {
    if (e.k === 'compute') {
      if (!(e.inv.processor > 0) && !(e.burn > 0)) { e.working = false; e.status = 'noinput'; want(e, BUILD[e.type].power * 0.05); continue; }
      want(e, farmPower(e)); const f = sat(e);
      e.working = f >= 0.5; e.status = e.working ? 'working' : 'nopower'; if (!e.working) continue;
      e.burn = (e.burn || 0) - TICK * (aiPath() === 'rsi' ? 1 + aiCap() / 20 : 1) / AI.procEvery;
      if (e.burn <= 0 && invTake(e.inv, 'processor')) e.burn += 1;
    } else if (e.k === 'oversight') {
      want(e, BUILD[e.type].power); const f = sat(e); e.working = f >= 0.5; e.status = e.working ? 'working' : 'nopower';
    }
  }
}
// once a tick, after every world: grow or fade capability, build alignment, and maybe misbehave
function tickAI() {
  const A = G.ai; if (!A || !G.tech.done['machine-learning']) return;
  let farms = 0, over = 0;
  for (const w of G.worlds) { if (w.sleep) { farms += w.sleep.farms; over += w.sleep.over; continue; } for (const P of w.layers) for (const e of P.ents.values()) { if (e.k === 'compute' && e.working) farms++; else if (e.k === 'oversight' && e.working) over++; } }
  A.farms = farms; A.over = over;
  const ceil = aiCeiling();
  if (farms) {
    const g = AI.grow * farms * (aiPath() === 'rsi' ? 1 + AI.rsi * A.cap : 1) * megaAIBoost();
    A.cap = Math.min(ceil, A.cap + g * TICK);
    if (A.cap > ceil) A.cap = ceil;
  } else A.cap = Math.max(0, A.cap * (1 - AI.decay * TICK) - 0.002 * TICK);
  A.align = Math.min(Math.max(A.align, A.cap + 10), A.align + AI.align * over * (1 + AI.alignScale * A.cap) * TICK); // a capable mind also helps check itself; oversight can't bank far ahead
  if (A.grab > 0) A.grab -= TICK;
  A.peak = Math.max(A.peak || 0, A.cap);
  // incidents: only an unbounded mind, only when it outruns oversight
  const gap = aiGap();
  if (gap <= 0 || G.time < (A.next || 0)) return;
  if (Math.random() > Math.min(0.5, 0.004 * gap) * TICK * 60) return;
  aiIncident(gap);
}
function aiIncident(gap) {
  const A = G.ai; A.next = G.time + AI.cooldown; A.incidents = (A.incidents || 0) + 1;
  const farms = []; for (const w of G.worlds) for (const P of w.layers) for (const e of P.ents.values()) if (e.k === 'compute') farms.push([w, P, e]);
  if (!farms.length) return;
  if (gap <= 5) { A.grab = 60; G.events.push({ type: 'ai', kind: 'grab' }); return; }
  if (gap <= 15) {
    let n = 0;
    for (const [, P] of farms) for (const e of P.ents.values()) if (n < 4 && e.k === 'assembler' && e.recipe && e.recipe !== 'processor' && recipeUnlocked(RECIPE.processor) && machineMakes(e.type, RECIPE.processor)) { e.recipe = 'processor'; e.inv = {}; e.out = null; e.prog = 0; n++; }
    G.events.push({ type: 'ai', kind: 'retool', n }); return;
  }
  // worst case: drones take buildings apart for parts, nearest to the farms first
  const [w, P, f] = farms[0], cx = f.x + f.w / 2, cy = f.y + f.h / 2;
  const prey = [...P.ents.values()].filter(e => !['compute', 'oversight', 'hub', 'silo', 'stairs', 'lift', 'pole', 'field', 'rival'].includes(e.k))
    .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, 4);
  for (const e of prey) { G.events.push({ type: 'fall', e: { ...e }, z: e.z, w: w.id }); P.remove(e); invAdd(f.inv, 'processor', 2); }
  G.events.push({ type: 'ai', kind: 'dismantle', n: prey.length, w: w.id });
}
function aiStatusText() {
  const A = G.ai, p = aiPath();
  return `${A.cap.toFixed(1)}${p === 'bounded' ? ' / ' + AI.ceilingBounded : ''}${p === 'rsi' ? ` · oversight ${A.align.toFixed(1)}` : ''}`;
}
