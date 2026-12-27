// What a person can lose or trip over, in the page as a person's browser runs it: a packed autosave,
// a full browser, the way back from a lost war, the weekly map with every slot full, Gather beside an
// inserter, a controller's cursor and button names.   node bench/person-check.mjs
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { launchBrowser } from './game.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), url = pathToFileURL(path.join(ROOT, 'index.html')).href + '#hq-helpers-play';
const browser = await launchBrowser(true), page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors = [];
page.on('pageerror', e => errors.push(String(e.message || e)));
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
// a controller the test can hold: window.__pad
await page.addInitScript(() => { window.__pad = null; navigator.getGamepads = () => [window.__pad]; });
let fails = 0;
const ok = (what, pass, more) => { console.log((pass ? 'ok   ' : 'FAIL ') + what + (pass || more === undefined ? '' : ': ' + JSON.stringify(more))); if (!pass) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms)), ev = (f, a) => page.evaluate(f, a);
const open = async () => { await page.goto('about:blank'); await page.goto(url); await page.waitForFunction(() => window.KARDASHEV && window.KARDASHEV.week); };
await open(); await ev(() => localStorage.clear());

// ---------- packing ----------
const pack = await ev(() => {
  let seed = 7; const rnd = n => { seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff; return seed % n; }, bad = [];
  for (let i = 0; i < 400; i++) { let s = ''; const len = rnd(500), abc = 1 + rnd(90); while (s.length < len) s += rnd(3) ? String.fromCharCode(32 + rnd(abc)) : rnd(4) ? s.slice(0, rnd(300)) : 'é∞'; const p = packSave(s, 0); if (unpackSave(p) !== s || /[\ud800-\udfff]/.test(p)) bad.push(i); }
  const big = JSON.stringify({ v: 3, ents: Array.from({ length: 9000 }, (_, i) => ({ w: 'home', oid: i, type: 'fast-belt', x: i % 300, y: i / 300 | 0, dir: rnd(4), lanes: [[{ item: 'iron-plate', p: rnd(1e6) / 1e6 }], []] })) });
  const p = packSave(big); let cut = 0; for (let i = 0; i < 20; i++) try { unpackSave(p.slice(0, 40 + rnd(p.length - 41))); } catch (e) { cut++; }
  return { bad, same: unpackSave(p) === big, ratio: big.length / p.length, cut, small: packSave('{"v":3}'), old: unpackSave('{"v":3}'), none: unpackSave(null) };
});
ok('any text comes back exactly, with no broken characters', !pack.bad.length, pack.bad);
ok('9,000 belts pack to under a fifth', pack.same && pack.ratio > 5, pack.ratio);
ok('a packed save that was cut off is refused', pack.cut === 20, pack.cut);
ok('small and older saves stay plain, no save stays none', pack.small === '{"v":3}' && pack.old === '{"v":3}' && pack.none === null);

// ---------- saving and loading in the running game ----------
await ev(() => { KARDASHEV.startGame(false, 20261205); }); await wait(300);
const saved = await ev(() => {
  const from = SAVEPACK.from, read = () => localStorage.getItem('kardashev-save'); SAVEPACK.from = 0; const a = saveGame(), raw = read(), d = JSON.parse(unpackSave(raw)); SAVEPACK.from = from;
  G.inv = { coal: 1 }; const b = loadGame(), inv = JSON.stringify(G.inv); localStorage.setItem('kardashev-save', JSON.stringify(d)); const c = loadGame();
  return { a, packed: raw.startsWith('KDLZ1.'), b, back: inv === JSON.stringify(d.inv), c };
});
ok('a packed autosave loads', saved.a && saved.packed && saved.b && saved.back, saved);
ok('a plain autosave loads', saved.c);

// ---------- a browser with no room ----------
const noRoom = on => ev(on => { const S = Storage.prototype; S.__set = S.__set || S.setItem; S.setItem = on ? function () { throw new Error('QuotaExceededError'); } : S.__set; }, on);
await noRoom(true);
const full = await ev(() => { const r = [KARDASHEV.keepSave(), KARDASHEV.keepSave()]; const n = document.querySelectorAll('#nosave').length; document.querySelector('#nosave .tx').click(); KARDASHEV.keepSave(); const quiet = !document.getElementById('nosave'); KARDASHEV.keepSave(true); return { r, n, quiet, asked: !!document.getElementById('nosave') }; });
ok('a save that fails says so once, and again when asked', !full.r[0] && !full.r[1] && full.n === 1 && full.quiet && full.asked, full);
await page.click('#nosave .btn'); ok('its button opens the saves', await ev(() => KARDASHEV.ui.win) === 'saves'); await ev(() => KARDASHEV.closeWin());
// war with no room: the way back is kept in memory
const lose = () => ev(() => { const r = Object.values(G.rivals)[0]; G.lost = { by: r.w, name: r.name, at: G.time }; });
await ev(() => { localStorage.removeItem('kardashev-save-prewar'); window.__t = G.time; const r = Object.values(G.rivals)[0]; r.state = 'peace'; declareWar(r, 'you'); }); await lose();
await page.waitForSelector('#over.open'); await page.click('#overBack'); await wait(100);
ok('a lost war goes back to the same game in a full browser', await ev(() => G.seed === 20261205 && !G.lost && !Object.values(G.rivals).some(r => r.state === 'war')));
await noRoom(false); ok('the warning goes once saving works', await ev(() => KARDASHEV.keepSave() && !document.getElementById('nosave')));
// no copy at all: never a new game in its place
await ev(() => { prewarCopy = null; localStorage.removeItem('kardashev-save-prewar'); }); await lose(); await page.waitForSelector('#over.open');
ok('with no copy from before the war there is no button for it', await ev(() => document.getElementById('overBack').hidden && getComputedStyle(document.getElementById('overBack')).display === 'none' && /no save from before/.test(document.getElementById('overTxt').textContent)));
await ev(() => { localStorage.setItem('kardashev-save-prewar', JSON.stringify({ ...saveData(), seed: 5, lost: null })); });
ok('a copy of another game does not count', await ev(() => prewarData() === null));
await ev(() => { G.lost = null; document.getElementById('over').classList.remove('open'); });

// ---------- Gather beside an inserter ----------
const gather = await ev(() => {
  const P = G.planet, p = G.player, at = []; const x0 = Math.floor(p.x), y0 = Math.floor(p.y);
  for (let y = y0 - 7; y < y0 + 8 && at.length < 2; y++) for (let x = x0 - 12; x < x0 + 12 && at.length < 2; x++) if (P.canPlace('stone-furnace', x, y, 0) && P.canPlace('burner-inserter', x + 2, y, 1) && P.canPlace('chest', x + 3, y, 0) && !at.some(q => Math.abs(q[0] - x) < 5 && Math.abs(q[1] - y) < 3)) at.push([x, y]);
  const f = at.map(([x, y]) => { const e = P.place('stone-furnace', x, y, 0); e.out = { item: 'iron-plate', n: 9 }; return e; });
  P.place('burner-inserter', at[0][0] + 2, at[0][1], 1); P.place('chest', at[0][0] + 3, at[0][1], 0); rebuildAll();
  G.inv = { coal: 40 }; document.getElementById('tGather').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  return { fed: f[0].out && f[0].out.n, free: f[1].out ? f[1].out.n : 0, inv: G.inv['iron-plate'], fuel: f.map(e => e.fuel && e.fuel.n > 0) };
});
ok('Gather leaves a machine its inserter empties, takes the rest, fuels both', gather.fed >= 8 && !gather.free && gather.inv === 9 && gather.fuel.every(Boolean), gather);

// ---------- controller ----------
const pad = async (id, axes, ms) => { await ev(([id, axes]) => { window.__pad = { connected: true, id, axes, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; }, [id, axes]); await wait(ms); return ev(() => ({ x: KARDASHEV.ui.mouse.x, y: KARDASHEV.ui.mouse.y, pad: KARDASHEV.controls.state.pad })); };
const far = await pad('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', [0, 0, 1, 1], 3500);
ok('the aim stops at the edge of the screen', far.x > 900 && far.x <= 1440 && far.y > 500 && far.y <= 900, far);
ok('an Xbox Wireless Controller has Xbox buttons', far.pad === 'xbox', far);
ok('a PlayStation one has its own', (await pad('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', [0, 0, 0, 0], 200)).pad === 'ps' && (await pad('DualSense Wireless Controller', [0, 0, 0, 0], 200)).pad === 'ps');
const boxes = await ev(() => ['hotbar', 'menu', 'tbtns'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.top, r.bottom]; }));
ok('hotbar, menu and quick buttons do not overlap with the controller strip', boxes[1][1] <= boxes[0][0] && boxes[2][1] <= boxes[1][0], boxes);
await ev(() => { window.__pad = null; });

// ---------- the ground tooltip and the space view ----------
await page.mouse.move(700, 300); await wait(200);
await ev(() => { document.getElementById('tip').style.display = 'block'; KARDASHEV.space.open(); }); await wait(300);
ok('no ground tooltip over the space view', await ev(() => document.getElementById('tip').style.display === 'none')); await ev(() => KARDASHEV.space.close());

// ---------- the weekly map ----------
await ev(() => { saveGame(); for (const i of [1, 2, 3]) localStorage.setItem('kardashev-slot-' + i, JSON.stringify({ at: 1, d: { v: 3, seed: i } })); });
await open(); await page.click('#bWeek');
ok('with every slot full the weekly map offers none', await ev(() => !document.getElementById('wkSlot') && /slots are full/.test(document.getElementById('weekAsk').textContent)));
await page.click('#wkNo'); await ev(() => localStorage.removeItem('kardashev-slot-2')); await page.click('#bWeek'); await noRoom(true); await page.click('#wkSlot');
ok('it does not start when the copy fails', await ev(() => !KARDASHEV.ui.started && /nothing was started/.test(document.getElementById('weekAsk').textContent)));
await noRoom(false); await page.click('#wkSlot'); await wait(300);
const week = await ev(() => ({ seeds: [1, 2, 3].map(i => JSON.parse(unpackSave(localStorage.getItem('kardashev-slot-' + i))).d.seed), on: KARDASHEV.ui.started && G.seed === KARDASHEV.week.seed }));
ok('a free slot takes the game and the others stay', week.on && week.seeds.join() === '1,20261205,3', week);

// ---------- New game on the title screen ----------
await open(); const kept = await ev(() => localStorage.getItem('kardashev-save')); await page.click('#bStart');
ok('New game asks first when there is a saved game', await ev(() => !KARDASHEV.ui.started && !document.getElementById('weekAsk').hidden && /A new game replaces your saved game/.test(document.getElementById('weekAsk').textContent)));
await page.click('#wkNo'); ok('Cancel keeps it', await ev(k => !KARDASHEV.ui.started && localStorage.getItem('kardashev-save') === k, kept));
await page.click('#bStart'); await page.click('#wkGo'); ok('Start anyway starts', await ev(() => KARDASHEV.ui.started && G.seed !== KARDASHEV.week.seed && G.time < 5));
await ev(() => localStorage.clear()); await open(); await ev(() => localStorage.clear()); await page.click('#bStart'); ok('with no saved game it starts at once', await ev(() => KARDASHEV.ui.started));

ok('no script errors', !errors.length, errors);
await browser.close(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
