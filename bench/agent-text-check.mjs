// Checks fixes found by watching benchmark agents play (thread "Iterate Haiku runs"): node bench/agent-text-check.mjs
// - an argument a tool does not take is reported, never dropped in silence (Haiku sent recipes {"search"} 38 times
//   and read the whole 7 KB list each time)
// - kardashev_recipes takes a search, and tells which matching recipes a known research will unlock
// - item names unlike their ids (Brass pack = red-science) carry the id wherever an agent reads them
// - research the current milestone names is known (Railways was "unknown technology" while the hint said "Research Railways")
import assert from 'node:assert/strict';
import { Game } from './game.mjs';
import { present } from './present.mjs';

const g = await Game.open();
let n = 0; const ok = (name, c, detail = '') => { assert.ok(c, name + ' ' + detail); n++; console.log('ok  ' + name); };
await g.start(20261205);
await g.call('kardashev_wait', { seconds: 2 });
const call = async (t, a = {}) => (await g.call(t, a)).result;

// ignored arguments
const look = await call('kardashev_look', { radius: 3, zoom: 2 });
ok('an argument a tool does not take is reported', look.ok && /no argument zoom/.test(look.ignored || ''), JSON.stringify(look.ignored));
const plain = await call('kardashev_look', { radius: 3, note: 'why', detail: true });
ok('note and detail are never reported', plain.ok && !plain.ignored);
const head = present(look, { tool: 'kardashev_look', input: { radius: 3, zoom: 2 }, bench: '' }).headline;
ok('an ignored argument leads what the agent reads', /IGNORED ARGUMENT/.test(head || ''), head);
const b = await call('kardashev_batch', { steps: [{ tool: 'state', input: { verbose: true } }] });
ok('an ignored argument in a batch step is reported', /no argument verbose/.test(JSON.stringify(b)), JSON.stringify(b).slice(0, 300));

// recipes search
const all = await call('kardashev_recipes');
const gear = await call('kardashev_recipes', { search: 'gear' });
ok('recipes takes a search', gear.ok && !gear.ignored && gear.recipes.length > 0 && gear.recipes.length < all.recipes.length && gear.recipes.some(r => r.id === 'iron-gear'));
ok('a search matches ingredients too', gear.recipes.some(r => r.needs['iron-gear']));
const byName = await call('kardashev_recipes', { search: 'Brass' });
ok('a search matches item names', byName.recipes.some(r => r.id === 'red-science'), JSON.stringify(byName).slice(0, 300));
const asm = await call('kardashev_recipes', { search: 'assembler' });
ok('a recipe a known research unlocks is named with that research', (asm.afterResearch || []).some(r => r.id === 'assembler' && /Automation/.test(r.research)), JSON.stringify(asm).slice(0, 300));
const none = await call('kardashev_recipes', { search: 'rocket' });
ok('a search never names what is not met yet', !none.recipes.length && !none.afterResearch && /no recipe/.test(none.note || ''), JSON.stringify(none));

// pack names and ids
await g.page.evaluate(() => { G.goal = GOALS.findIndex(x => x.id === 'computer'); });
const st = await call('kardashev_state');
ok('the milestone hint names the ids of the packs it calls by name', st.goal.ids && st.goal.ids['Brass pack'] === 'red-science' && st.goal.ids['Mechanism pack'] === 'green-science' && st.goal.ids['Chemistry pack'] === 'blue-science', JSON.stringify(st.goal));
const mg = await call('kardashev_manual', { topic: 'goal' });
const cur = mg.milestones.find(m => m.status === 'current');
ok('the manual goal names the pack ids too, and done milestones are short', cur.ids && cur.ids['Brass pack'] === 'red-science' && mg.milestones.filter(m => m.status === 'done').every(m => !m.hint));

// research the milestone names
await g.page.evaluate(() => { G.goal = GOALS.findIndex(x => x.id === 'train'); G.tech.done = { automation: true }; });
const rail = await call('kardashev_manual', { topic: 'tech', id: 'railways' });
ok('research the current milestone names can be read', rail.ok && rail.id === 'railways', JSON.stringify(rail).slice(0, 200));
const list = await call('kardashev_manual', { topic: 'tech' });
ok('and what it needs on the way is listed', list.research.some(t => t.id === 'railways') && rail.needs.every(nd => list.research.some(t => t.id === nd)));
const far = await call('kardashev_research', { tech: 'rocket-silo' });
ok('research far off still answers like an unknown id', !far.ok && /unknown technology/.test(far.error));

await g.close();
console.log(n + ' checks passed');
