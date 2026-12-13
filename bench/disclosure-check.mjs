// Checks progressive disclosure (disclosure.js): node bench/disclosure-check.mjs
// For every system: locked at the start unless it is a start system, its tools refuse with what opens
// them, it opens when its research or age comes, the next result briefs it once with its manual text,
// and its tools are then listed and run. Also: every manual topic belongs to a system (or is general).
import assert from 'node:assert/strict';
import { Game } from './game.mjs';

const g = await Game.open();
let n = 0; const ok = (name, c, detail = '') => { assert.ok(c, name + ' ' + detail); n++; console.log('ok  ' + name); };
await g.start(20261205);
await g.call('kardashev_wait', { seconds: 2 }); // rivals are founded on the first ticks
const first = { result: { briefing: (await g.page.evaluate(() => { G.codex = null; return window.KARDASHEV.disclose(); })) } };
const b0 = first.result.briefing || [];
ok('the first result briefs the Steam Age', b0[0] && b0[0].kind === 'age' && b0[0].id === 'steam' && b0[0].nextMilestones.length === 5);
const systems = await g.page.evaluate(() => window.KARDASHEV.systems());
const startOpen = Object.entries(systems).filter(([, s]) => s.open).map(([id]) => id);
ok('the start systems are briefed at once, except belts', startOpen.filter(id => id !== 'belts').every(id => b0.some(b => b.id === id && b.text)) && !b0.some(b => b.id === 'belts'), startOpen.join(','));
ok('nothing is briefed twice', !(await g.call('kardashev_state')).result.briefing);
// belts and inserters are told in full when the first machine that wants feeding is down
const bb = await g.page.evaluate(() => { G.stats.built.workshop = 1; return window.KARDASHEV.disclose(); });
ok('belts are briefed with the first workshop, assembler or lab', bb.length === 1 && bb[0].id === 'belts' && /takes from the tile behind it/.test(bb[0].text) && /plan_row/.test(bb[0].text), JSON.stringify(bb).slice(0, 200));
const topics = await g.page.evaluate(() => Object.keys(MANUAL_TIPS));
ok('every manual topic is a system, or general (tools)', topics.every(t => systems[t] || t === 'tools'), topics.filter(t => !systems[t]).join(','));
const all = (await g.tools()).map(t => t.name), open0 = await g.openTools();
ok(`fewer tools are listed at the start (${open0.size} of ${all.length})`, open0.size < all.length);

// open each locked system in turn the way the game does (research, age, contact, climate) and check its briefing
const briefed = new Set([...b0, ...bb].map(b => b.id));
const opener = {
  rivals: () => { for (const r of Object.values(G.rivals || {})) r.contact = true; },
  climate: () => { G.worlds[0].climate = 6; },
};
for (const [id, s] of Object.entries(systems)) {
  if (s.open) continue;
  if (briefed.has(id)) { ok(`${id}: opened and briefed together with an earlier system`, true); continue; }
  const locked = await g.page.evaluate(() => window.KARDASHEV.tools.map(t => t.name).filter(t => !window.KARDASHEV.toolOpen(t)));
  const mine = [];
  for (const t of locked) { const r = (await g.call(t, {})).result; if (r.error && r.error.includes(s.title)) mine.push(t); }
  if (mine.length) ok(`${id}: its locked tools say what opens them (${mine.join(', ')})`, mine.every(t => !open0.has(t)));
  await g.page.evaluate(({ id, how }) => {
    const sys = window.KARDASHEV.systems()[id];
    const m = /research (.+?) \(([a-z0-9-]+)\)/.exec(sys.how || '');
    if (m) G.tech.done[m[2]] = true;
    else if (/opens in the (.+)$/.test(sys.how)) { const name = /opens in the (.+)$/.exec(sys.how)[1]; G.age = AGES.findIndex(a => a.name === name); }
    else if (how) (0, eval)('(' + how + ')')();
  }, { id, how: opener[id] && opener[id].toString() });
  const r = (await g.call('kardashev_state')).result, br = (r.briefing || []).find(b => b.id === id);
  // a system can open with another one (the same research); then it was briefed with that one
  ok(`${id}: briefed once when it opens, with its manual text`, br ? br.text && br.text.length > 40 && !briefed.has(id) : briefed.has(id), JSON.stringify(r.briefing || []).slice(0, 200));
  for (const b of r.briefing || []) briefed.add(b.id);
  const open = await g.openTools();
  ok(`${id}: its tools are listed now`, mine.every(t => open.has(t)));
}
console.log(`${n} checks passed`);
await g.close();
