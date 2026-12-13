// Checks the information budget (present.mjs) without a browser: node bench/present-check.mjs
import assert from 'node:assert/strict';
import { present, headline, toolIndex, CAP } from './present.mjs';

const schema = { type: 'object', properties: { x: { type: 'integer' }, y: { type: 'integer' }, item: { type: 'string', enum: Array.from({ length: 200 }, (_, i) => 'item' + i) }, note: { type: 'string' } }, required: ['x', 'y', 'item'] };
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok  ' + name); };

ok('a world error gets no schema', () => {
  const p = present({ ok: false, error: 'its fuel slot is full (50) or holds another fuel' }, { tool: 'kardashev_insert', input: { x: 1, y: 2, item: 'item3' }, schema });
  assert.equal(p.body.usage, undefined);
});
ok('a missing argument gets the short schema', () => {
  const p = present({ ok: false, error: 'give x and y' }, { tool: 'kardashev_insert', input: { x: 1 }, schema });
  assert.ok(p.body.usage && typeof p.body.usage.properties.item.enum === 'string' && !p.body.usage.properties.note);
});
ok('detail gives the full schema on any failure', () => {
  const p = present({ ok: false, error: 'its fuel slot is full' }, { tool: 'kardashev_insert', input: { x: 1, y: 2, item: 'item3', detail: true }, schema });
  assert.equal(p.body.usage.properties.item.enum.length, 200);
});
ok('the headline ranks losses over a reminder, and keeps the reminder whole on its own line', () => {
  const rem = 'You have put Coal into the Stone furnace at 1,2 by hand 8 times in the last 30 minutes. Why is it not fed automatically? Hand-feeding does not scale: kardashev_plan_row lays out a linked row.';
  const p = present({ reminder: rem, ok: true, news: [{ type: 'buildings-lost', n: 3, byType: { pole: 3 }, near: ['1,2'], cause: 'cave-ins' }] }, { tool: 'kardashev_wait' });
  const [l1, l2] = p.headline.split('\n');
  assert.match(l1, /^LOST 3 buildings/); assert.ok(l2.endsWith(rem)); assert.equal(p.body.reminder, undefined);
  assert.ok(p.text.startsWith('LOST'));
});
ok('a stopped batch names its step and error', () => {
  assert.match(headline({ ok: false, ran: 2, of: 5, stoppedAt: 2, results: [{ step: 1, tool: 'kardashev_walk', ok: true }, { step: 2, tool: 'kardashev_place', ok: false, error: 'blocked' }] }), /BATCH STOPPED at step 2 of 5 \(place\): blocked/);
});
ok('look: legend once, buildings as lines', () => {
  const seen = {}, r = { ok: true, legend: 'L'.repeat(600), buildings: [{ type: 'assembler', x: 5, y: 6, w: 3, h: 3, dir: 'north', status: 'noinput', recipe: 'iron-gear', contents: { 'iron-plate': 2 } }], map: ['..@..'] };
  const a = present(r, { tool: 'kardashev_look', seen }), b = present(r, { tool: 'kardashev_look', seen });
  assert.ok(a.body.legend && !b.body.legend);
  assert.equal(a.body.buildings[0], 'assembler 5,6 3x3 noinput recipe iron-gear holds iron-plate 2');
  assert.ok(a.text.includes('..@..'));
  assert.ok(present(r, { tool: 'kardashev_look', seen, input: { detail: true } }).body.legend);
});
ok('a long result is cut to the cap and says how to see it all', () => {
  const r = { ok: true, list: Array.from({ length: 300 }, (_, i) => ({ id: i, name: 'thing ' + i })) };
  const p = present(r, { tool: 'kardashev_rivals' });
  assert.ok(JSON.stringify(p.body).length <= CAP + 200, 'size ' + JSON.stringify(p.body).length);
  assert.match(p.body.list[p.body.list.length - 1], /more \(add "detail": true/);
  assert.equal(present(r, { tool: 'kardashev_rivals', input: { detail: true } }).body.list.length, 300);
  assert.equal(present({ ok: true, text: 'x'.repeat(9000) }, { tool: 'kardashev_manual' }).body.text.length, 9000);
});
ok('the tool index lists core tools with arguments', () => {
  const ix = toolIndex([{ name: 'kardashev_state', description: 'Read it. More.', inputSchema: { properties: { note: {} } } }, { name: 'kardashev_rotate', description: 'x', inputSchema: {} }]);
  assert.equal(ix.core[0], 'state(): Read it.'); assert.equal(ix.more, 'rotate');
});
ok('a briefing leads the headline, is never cut, and is lifted out of a batch', () => {
  const br = [{ kind: 'system', id: 'oil', title: 'Oil', text: 'x'.repeat(5000) }];
  const p = present({ ok: true, ran: 1, of: 1, results: [{ step: 1, tool: 'kardashev_wait', ok: true, briefing: br }] }, { tool: 'kardashev_batch' });
  assert.match(p.headline, /^NEW: Oil\./); assert.equal(p.body.briefing[0].text.length, 5000); assert.equal(p.body.results[0].briefing, undefined);
});
ok('the headline also rides on the _bench line, for scripts that keep only _bench', () => {
  const rem = 'Relations with the Vey are -5 and fall 3.0 a minute. Why are they falling?';
  const p = present({ ok: true, reminder: rem, news: [{ type: 'raid', note: 'raiders near 10, 12' }] }, { tool: 'kardashev_wait', bench: '+60 s · clock 100 of 14400 s' });
  assert.match(p.body._bench, /^\+60 s · clock 100 of 14400 s · ALERT: RAID: raiders near 10, 12 \/ REMINDER/); assert.ok(p.body._bench.endsWith(rem));
  assert.equal(present({ ok: true }, { tool: 'kardashev_wait', bench: 'b' }).body._bench, 'b');
});
ok('their land reaching your buildings makes a headline', () => {
  assert.match(headline({ ok: true, news: [{ type: 'their-land', n: 3, note: '3 of your buildings now stand in the Vey\'s land' }] }), /^IN THEIR LAND: 3 of your buildings/);
});
ok('a lost-buildings headline names each building and where', () => {
  const h = headline({ ok: true, news: [{ type: 'buildings-lost', n: 2, byType: { pole: 1, pipe: 1 }, near: ['1,2', '3,4'], which: 'pole 1,2, pipe 3,4', cause: 'storms' }] });
  assert.equal(h, 'LOST 2 buildings (1 pole, 1 pipe): pole 1,2, pipe 3,4 (storms)');
});
ok('a line that left gaps says where, alone or in a batch', () => {
  const line = { ok: true, placed: 8, skipped: [{ x: 5, y: 7, why: 'blocked: (5, 7) has a tree' }] };
  assert.match(headline(line), /^GAPS: the line left 1 tile empty: 5,7 \(blocked: \(5, 7\) has a tree\)/);
  assert.match(headline({ ok: true, ran: 1, of: 1, results: [{ step: 1, tool: 'kardashev_place_line', ...line }] }), /^GAPS/);
  assert.equal(headline({ ok: true, placed: 8 }), null);
});
console.log(`${n} checks passed`);
