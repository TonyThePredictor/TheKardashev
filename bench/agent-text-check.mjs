// Checks fixes found by watching benchmark agents play (thread "Iterate Haiku runs"): node bench/agent-text-check.mjs
// - an argument a tool does not take is reported, never dropped in silence (Haiku sent recipes {"search"} 38 times
//   and read the whole 7 KB list each time)
// - kardashev_recipes takes a search, and tells which matching recipes a known research will unlock
// - item names unlike their ids (Brass pack = red-science) carry the id wherever an agent reads them
// - research the current milestone names is known (Railways was "unknown technology" while the hint said "Research Railways")
import assert from 'node:assert/strict';
import { Game } from './game.mjs';
import { present } from './present.mjs';
import { RunLog, act } from './run-log.mjs';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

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

// it2: research switches say what they paused; take says why nothing is ready; walk stops next to a closed tile; collect of nothing is no failure
await g.page.evaluate(() => { G.tech.done = { automation: true }; G.tech.cur = 'logistic-science'; G.tech.prog['logistic-science'] = 10; G.tech.queue = []; });
const sw = await call('kardashev_research', { tech: 'fast-inserter' });
ok('switching research says what it paused and how far it got', sw.ok && /Mechanism packs \(logistic-science\) stopped at \d+%/.test(sw.paused || ''), JSON.stringify(sw));
const same = await call('kardashev_research', { tech: 'fast-inserter' });
ok('picking the current research again pauses nothing', same.ok && !same.paused);
const col = await call('kardashev_collect', {});
ok('collect with nothing ready is not a failure', col.ok && /took nothing/.test(col.note || ''), JSON.stringify(col));
const tree = await g.page.evaluate(() => {
  const P = G.planet, px = Math.floor(G.player.x), py = Math.floor(G.player.y);
  for (let r = 3; r < 25; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = px + i, y = py + j; if (P.inb(x, y) && P.feat[P.idx(x, y)] === 1) return [x, y]; }
  return null;
});
if (tree) {
  const w = await call('kardashev_walk', { x: tree[0], y: tree[1] });
  ok('walking onto a tree stops next to it', w.ok && /stopped at/.test(w.stoppedShort || ''), JSON.stringify(w));
} else ok('a tree near the start to walk at', false);

const spot = await g.page.evaluate(() => { G.inv.assembler = 1; return [Math.floor(G.player.x), Math.floor(G.player.y)]; });
let placed = null;
for (const [dx, dy] of [[2, 0], [-4, 0], [0, 2], [0, -4], [3, 3], [-5, -5]]) { const r = await call('kardashev_place', { item: 'assembler', x: spot[0] + dx, y: spot[1] + dy }); if (r.ok) { placed = [spot[0] + dx, spot[1] + dy]; break; } }
await call('kardashev_set_recipe', { x: placed[0], y: placed[1], recipe: 'iron-gear' });
const tk = await call('kardashev_take', { x: placed[0], y: placed[1], what: 'iron-gear' });
ok('taking what a machine has not made yet says what it lacks', !tk.ok && /makes iron-gear but lacks iron-plate/.test(tk.error), tk.error);

// it5: a freight train on a 7-tile line goes on wherever along it it is placed
const line = await g.page.evaluate(() => {
  G.tech.done.railways = true; G.inv.rail = 20; G.inv['freight-train'] = 2;
  const P = G.planet, px = Math.floor(G.player.x), py = Math.floor(G.player.y);
  for (let r = 2; r < 12; r++) for (const [ox, oy] of [[0, r], [0, -r], [r, 0], [-r, 0]]) {
    const x0 = px - 3 + ox, y0 = py + oy; let ok = true;
    for (let k = 0; k < 7; k++) { const x = x0 + k; if (!P.inb(x, y0) || P.solidAt(x, y0) || P.isWater(x, y0) || P.feat[P.idx(x, y0)] || P.entAt(x, y0)) { ok = false; break; } }
    if (ok) return [x0, y0];
  }
  return null;
});
const pl = await call('kardashev_place_line', { item: 'rail', x0: line[0], y0: line[1], x1: line[0] + 6, y1: line[1] });
ok('a 7-tile rail line is laid', pl.ok, JSON.stringify(pl).slice(0, 200));
const tr = await call('kardashev_place', { item: 'freight-train', x: line[0] + 2, y: line[1], dir: 'east' });
ok('a train placed near the west end facing east still goes on the line', tr.ok && tr.train, JSON.stringify(tr));

// it6: look names the nearest resources beyond its map, as a person zoomed out sees them (oil seeps were never found)
const lk = await call('kardashev_look', { radius: 5 });
ok('look names the nearest oil seep beyond its map', /oil seep \d+,\d+ \(\d+ tiles\)/.test(lk.beyondThisMap || ''), lk.beyondThisMap);

// it7: a gift says what it did and what the next one would (gifts every 90 s fell to +1 and agents kept at it)
await g.page.evaluate(() => { for (const r of Object.values(G.rivals || {})) r.contact = true; G.inv['iron-plate'] = 200; });
const gf = await call('kardashev_diplomacy', { planet: 'home', action: 'gift' });
ok('a gift says what it raised relations by and what the next would add', gf.ok && gf.gift && gf.gift.relationsGained > 0 && /would add about [\d.]+/.test(gf.gift.next), JSON.stringify(gf.gift));

// it8: feeding iron plates around never turns an iron furnace into a steel one
const fpos = await g.page.evaluate(() => { G.inv['stone-furnace'] = 1; return [Math.floor(G.player.x), Math.floor(G.player.y)]; });
let fz = null;
for (const [dx, dy] of [[-3, 0], [3, 2], [0, -3], [-3, 3], [2, -4]]) { const r = await call('kardashev_place', { item: 'stone-furnace', x: fpos[0] + dx, y: fpos[1] + dy }); if (r.ok) { fz = [fpos[0] + dx, fpos[1] + dy]; break; } }
await g.page.evaluate(([x, y]) => { const e = G.planet.entAt(x, y); e.recipe = 'iron-plate'; G.tech.done.steel = true; G.inv['iron-plate'] = 50; }, fz);
const fd = await call('kardashev_feed', { item: 'iron-plate', count: 10 });
const fin = await g.page.evaluate(([x, y]) => { const e = G.planet.entAt(x, y); return e.inp ? e.inp.item : null; }, fz);
ok('a blanket feed leaves an iron furnace smelting iron', fin !== 'iron-plate' && (/left alone|not switched/.test(JSON.stringify(fd))), JSON.stringify(fd).slice(0, 300));

// it9: raids came from "Your buildings in their land" (-3 a minute) and agents only knew the count; placing there
// now says so, and the rivals tool and the raid reminder name which buildings
const lpos = await g.page.evaluate(() => { const r = G.rivals.home; r.contact = true; r.state = 'peace'; r.claim = 12; r.hx = Math.floor(G.player.x) + 6; r.hy = Math.floor(G.player.y); G.inv.chest = 3; return [Math.floor(G.player.x), Math.floor(G.player.y)]; });
let ch = null;
for (const [dx, dy] of [[2, 0], [2, 2], [0, 2], [-2, 0], [0, -2], [3, 3], [-3, -3]]) { const r = await call('kardashev_place', { item: 'chest', x: lpos[0] + dx, y: lpos[1] + dy }); if (r.ok) { ch = r; break; } }
ok('placing inside a rival\'s land says so', ch && / inside the Vey's land/.test(ch.theirLand || ''), JSON.stringify(ch && ch.theirLand));
const lh = present(ch, { tool: 'kardashev_place', input: {}, bench: '' }).headline;
ok('a building in their land leads what the agent reads', /IN THEIR LAND/.test(lh || ''), lh);
await call('kardashev_wait', { seconds: 2 });
const rv = await call('kardashev_rivals');
const vr = rv.rivals.find(r => r.planet === 'home');
ok('the rivals tool names your buildings in their land', vr.yourBuildingsInTheirLand > 0 && (vr.whichInTheirLand || []).some(t => /Wooden chest \d+,\d+ \(\d+ tiles? in\)/.test(t)), JSON.stringify(vr.whichInTheirLand));

// round 6: their land grew over buildings that stood outside it and every raid followed; that is news now
await g.page.evaluate(([x, y]) => { const r = G.rivals.home; r.ind = 0; r.hx = x + 11; r.hy = y; }, [ch.x ?? lpos[0], ch.y ?? lpos[1]]);
const before = await call('kardashev_wait', { seconds: 2 });
await g.page.evaluate(() => { G.rivals.home.ind = 400; });
const grew = await call('kardashev_wait', { seconds: 2 });
const ln = (grew.news || []).find(x => x.type === 'their-land');
ok('their land growing over a building is news', !(before.news || []).some(x => x.type === 'their-land') && ln && /now stand in the Vey's land/.test(ln.note) && /Wooden chest/.test(ln.note), JSON.stringify(grew.news));
// round 7: loss news named only rough spots; now each lost building and where
const lostN = await g.page.evaluate(() => { const e = [...G.planet.ents.values()].find(e => e.type === 'stone-furnace'); return KARDASHEV.news([{ type: 'fall', e: { type: e.type, x: e.x, y: e.y } }]).find(x => x.type === 'buildings-lost'); });
ok('loss news names each lost building and where', lostN && /^stone-furnace \d+,\d+$/.test(lostN.which), JSON.stringify(lostN));
// round 7: Haiku waited 3,863 s with a hand-craft queue, 1,818 s of it after the queue was empty
await g.page.evaluate(() => { G.queue.length = 0; G.inv['iron-plate'] = 200; });
const cr = await call('kardashev_craft', { recipe: 'iron-gear', count: 10 });
ok('craft says when the queue is ready', cr.ok && cr.readyIn > 0 && cr.readyIn < 30, JSON.stringify(cr));
const wu = await call('kardashev_wait', { seconds: 300, until: 'crafted' });
const qn = await g.page.evaluate(() => G.queue.length);
ok('wait until crafted stops when the queue is empty', wu.ok && wu.waited < 30 && /crafted/.test(wu.stopped || '') && qn === 0 && !wu.ignored, JSON.stringify(wu));
await call('kardashev_craft', { recipe: 'iron-gear', count: 4 });
const wl = await call('kardashev_wait', { seconds: 60 });
ok('a long wait says when hand crafting ran dry', /queue was empty after [\d.]+ s/.test(wl.handCrafting || ''), JSON.stringify(wl));
// round 7: Sonnet stood on a tile next to its stairs and was refused 7 times (the rule was 1.3 tiles from their middle)
const sp = await g.page.evaluate(() => { const p = G.player, P = G.planet, x = Math.floor(p.x) + 1, y = Math.floor(p.y) + 1, id = 'test-stairs';
  P.ents.set(id, { id, k: 'stairs', type: 'mine-stairs', x, y, pair: { z: 0, x: x + 5, y } }); p.x = x - 1 + 0.02; p.y = y - 1 + 0.02;
  const ok = useStairs(), far = +Math.hypot(x + 0.5 - (x - 1 + 0.02), y + 0.5 - (y - 1 + 0.02)).toFixed(2), moved = Math.floor(p.x) === x + 5; P.ents.delete(id); p.x = x - 1 + 0.5; p.y = y - 1 + 0.5; return { ok, far, moved }; });
ok('stairs work from the far corner of a tile next to them', sp.ok && sp.moved && sp.far > 1.3, JSON.stringify(sp));
// round 7: "2 Stone furnaces out of fuel" gave one spot; a person sees an icon over each
await g.page.evaluate(() => { G.inv['stone-furnace'] = 2; });
{ const pp = await g.page.evaluate(() => [Math.floor(G.player.x), Math.floor(G.player.y)]); let k = 0;
  for (const [dx, dy] of [[-3, 3], [3, 3], [-3, -3], [3, -3], [0, 4], [4, 0], [-4, 0], [0, -4]]) { if (k >= 2) break; if ((await call('kardashev_place', { item: 'stone-furnace', x: pp[0] + dx, y: pp[1] + dy })).ok) k++; } }
await g.page.evaluate(() => { for (const e of [...G.planet.ents.values()]) if (e.k === 'furnace') { e.fuel = null; e.energy = 0; e.inp = { item: 'iron-ore', n: 5 }; } });
await call('kardashev_wait', { seconds: 70 });
const fw = (await g.page.evaluate(() => KARDASHEV.warnings())).find(w => /furnaces? out of fuel/.test(w.warning));
const nf = await g.page.evaluate(() => [...G.planet.ents.values()].filter(e => e.k === 'furnace').length);
ok('a fuel warning lists each building out of fuel', nf >= 2 && fw && (fw.each || '').split(';').length === nf, JSON.stringify({ fw, nf }));
const sto = await call('kardashev_state', { only: ['inventory', 'goal', 'nope'] });
ok('state returns only the parts asked for', sto.ok && sto.inventory && sto.goal && !sto.research && !sto.power && /nope: not a part of state/.test(sto.unknownParts || ''), JSON.stringify(sto).slice(0, 300));

// it10 (Nuno's pick): hand moves take game time, and a milestone counts what machines make with no hand feeding them
await g.page.evaluate(() => { G.inv.coal = 20; });
const hx = await g.page.evaluate(() => { const e = [...G.planet.ents.values()].find(e => e.type === 'stone-furnace'); return [e.x, e.y]; });
const t0 = await g.page.evaluate(() => G.time);
const hi = await call('kardashev_insert', { x: hx[0], y: hx[1], item: 'coal', count: 5 });
const t1 = await g.page.evaluate(() => G.time);
ok('a hand insert of 5 takes 2.5 s of game time (2 s a building, 0.1 s an item)', hi.ok && hi.handTime >= 2.4 && t1 - t0 >= 2.4 && t1 - t0 < 3, JSON.stringify({ handTime: hi.handTime, dt: t1 - t0 }));
const ho = await g.page.evaluate(() => {
  const i = GOALS.findIndex(x => x.id === 'handsoff'), gl = GOALS[i];
  const P = G.planet, a = { handAt: G.time - 10 }, b = {};
  const before = gl.check(G)[0]; handsOff(a, 'iron-gear', 5); const mid = gl.check(G)[0]; handsOff(b, 'iron-gear', 5); const after = gl.check(G)[0];
  return { i, after: GOALS[i - 1].id, before, mid, last: after };
});
ok('Hands off follows Science that makes itself and counts only machines no hand fed for 2 minutes', ho.after === 'autosci' && ho.mid === ho.before && ho.last === ho.before + 5, JSON.stringify(ho));

// it11: collect with chests emptied the chest an inserter fed an assembler from
const fc = await g.page.evaluate(() => {
  const P = G.planet, x0 = Math.floor(G.player.x), y0 = Math.floor(G.player.y);
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const x = x0 + dx, y = y0 + dy;
    const ok = [[x, y], [x + 1, y], [x + 2, y], [x + 3, y], [x + 4, y], [x + 2, y + 1], [x + 3, y + 1], [x + 4, y + 1], [x + 2, y + 2], [x + 3, y + 2], [x + 4, y + 2], [x + 2, y - 1], [x + 3, y - 1], [x + 4, y - 1]].every(([a, b]) => P.inb(a, b) && !P.solidAt(a, b) && !P.isWater(a, b) && !P.feat[P.idx(a, b)] && !P.entAt(a, b) && Math.hypot(a - G.player.x, b - G.player.y) > 1.5);
    if (ok) { const c = P.place('chest', x, y, 1); c.inv['iron-plate'] = 20; P.place('burner-inserter', x + 1, y, 1); const as = P.place('assembler', x + 2, y, 1); return [x, y, !!as]; } }
  return null; });
const cl = await call('kardashev_collect', { chests: true });
const left = await g.page.evaluate(([x, y]) => G.planet.entAt(x, y).inv['iron-plate'] || 0, fc);
ok('collect with chests leaves a chest an inserter loads a machine from', fc && left === 20 && /inserter loads a machine/.test(cl.leftAlone || ''), JSON.stringify({ fc, left, cl }).slice(0, 300));

// round 8: Opus and Sonnet wrote their own runners because a batch stops at the first failure
const bad = { tool: 'mine', input: { x: -5, y: -5 } }, good = { tool: 'state', input: { only: ['inventory'] } };
const bs = await call('kardashev_batch', { steps: [bad, good] });
ok('a batch still stops at the first failure', bs.ok === false && bs.stoppedAt === 1 && bs.ran === 1, JSON.stringify(bs).slice(0, 300));
const bk = await call('kardashev_batch', { steps: [bad, good, bad], keepGoing: true });
ok('keepGoing runs every step and lists the failed ones', bk.ok === false && bk.ran === 3 && !bk.stoppedAt && JSON.stringify(bk.failed) === '[1,3]' && bk.results[1].ok && !bk.ignored, JSON.stringify(bk).slice(0, 300));
const bkh = present(bk, { tool: 'kardashev_batch', input: { keepGoing: true }, bench: '' }).headline;
ok('the failed steps of a keepGoing batch lead what the agent reads', /^BATCH: 2 of 3 steps failed: step 1 \(mine\)/.test(bkh || ''), bkh);
const rdir = fs.mkdtempSync(path.join(os.tmpdir(), 'kgo-'));
const rlog = new RunLog({ dir: rdir, scenario: 'sandbox', player: 'agent-text-check', kind: 'ai', model: 'none' });
const hk = (await act(g, rlog, 'kardashev_batch', { steps: [bad, good], keepGoing: true })).result;
const hs = (await act(g, rlog, 'kardashev_batch', { steps: [bad, good] })).result;
ok('the benchmark harness runs keepGoing batches the same way', hk.ran === 2 && JSON.stringify(hk.failed) === '[1]' && !hk.stoppedAt && hs.ran === 1 && hs.stoppedAt === 1, JSON.stringify({ hk, hs }).slice(0, 400));
fs.rmSync(rdir, { recursive: true, force: true });

// round 8: feeding wood to furnaces burning coal said only "nothing within reach takes wood"
const fzc = await g.page.evaluate(() => { let k = 0; for (const e of G.planet.ents.values()) if (e.k === 'furnace' && Math.hypot(e.x + 0.5 - G.player.x, e.y + 0.5 - G.player.y) < 8) { e.fuel = { item: 'coal', n: 5 }; k++; } G.inv.wood = 10; return k; });
const fdw = await call('kardashev_feed', { item: 'wood', types: ['stone-furnace'] });
ok('feeding a fuel says which buildings hold another fuel', fzc > 0 && !fdw.ok && /hold coal in their fuel slot \(stone-furnace \d+,\d+/.test(fdw.error) && /feed coal instead/.test(fdw.error), JSON.stringify({ fzc, fdw }));

// round 8: the mood said hostile from -20, but raids start below -40
const moods = await g.page.evaluate(() => [-10, -30, -40, -41, -70].map(REL_TEXT));
ok('hostile starts where raids do (below -40), cold before it', JSON.stringify(moods) === '["wary","cold","cold","hostile","furious"]', JSON.stringify(moods));

await g.close();
console.log(n + ' checks passed');
