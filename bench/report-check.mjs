// The bug report recorder and dialog (src/modes/report.js), as a person's browser runs them:
// the rolling window keeps the last 30 minutes and folds the rest into its first snapshot, what is
// built and removed is listed, a script error is caught and offered as a report, and the bundle the
// dialog makes carries the note, the facts of the run and a recording that #replay can read.
//   node bench/report-check.mjs
import fs from 'node:fs';
import os from 'node:os';
import zlib from 'node:zlib';
import path from 'node:path';
import { Game } from './game.mjs';
import { RunLog, SCENARIOS, act } from './run-log.mjs';
import { readBundle, runBundle } from './kbug.mjs';
const g = await Game.open();
let fails = 0;
const ok = (what, pass, more) => { console.log((pass ? 'ok   ' : 'FAIL ') + what + (pass || !more ? '' : ': ' + more)); if (!pass) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = seconds => g.page.evaluate(n => { for (let i = 0; i < n * 60; i++) tick(); }, seconds);
await g.page.evaluate(() => { try { localStorage.clear(); } catch (e) {} window.KARDASHEV.startGame(false, 20261205); });
await wait(1500);
const B = () => g.page.evaluate(() => window.KARDASHEV.bugReport.state());
ok('the recorder takes a first snapshot when a game starts', (await B()).snaps === 1, JSON.stringify(await B()));

// build something, let a minute pass: one more snapshot and a "placed" line
await g.page.evaluate(() => { const p = G.player; for (let d = 2; d < 30; d++) { const x = Math.floor(p.x) + d, y = Math.floor(p.y); if (G.planet.canPlace('stone-furnace', x, y, 0)) { window.__e = G.planet.place('stone-furnace', x, y, 0); break; } } });
await wait(1300); await run(61); await wait(1300);
let text = await g.page.evaluate(() => window.KARDASHEV.bugReport.recordingText());
let lines = text.trim().split('\n').map(l => JSON.parse(l));
ok('a minute later there is a second snapshot holding only what changed', lines.filter(l => l.type === 'snap').length === 2 && !!lines.find(l => l.type === 'snap' && l.d));
ok('placing a building is listed', lines.some(l => l.kind === 'act' && l.a === 'place' && l.item === 'stone-furnace'), JSON.stringify(lines.filter(l => l.type === 'event')));
await g.page.evaluate(() => G.planet.remove(window.__e)); await wait(1300);
ok('removing it is listed', (await g.page.evaluate(() => window.KARDASHEV.bugReport.recordingText())).includes('"a":"remove"'));

// 40 more minutes: the window stays 30 minutes long and still starts with a full snapshot
for (let i = 0; i < 40; i++) { await run(61); await wait(1100); }
const st = await B();
text = await g.page.evaluate(() => window.KARDASHEV.bugReport.recordingText()); lines = text.trim().split('\n').map(l => JSON.parse(l));
const snaps = lines.filter(l => l.type === 'snap'), now = await g.page.evaluate(() => G.time);
ok('the window keeps about 30 minutes', st.baseT > now - 32 * 60 && st.baseT < now - 28 * 60 && snaps.length >= 28 && snaps.length <= 33, `baseT ${st.baseT} now ${now} snaps ${snaps.length}`);
ok('it starts with a full snapshot and events older than it are gone', !!snaps[0].full && snaps.slice(1).every(s => s.d) && lines.filter(l => l.type === 'event').every(e => e.t >= st.baseT));
// the folded first snapshot is the game as it stood then: rolling it forward gives the game as it stands now
const same = await g.page.evaluate(t => { const ls = t.trim().split('\n').map(l => JSON.parse(l)).filter(l => l.type === 'snap'); const cur = JSON.parse(JSON.stringify(ls[0].full)); for (const s of ls.slice(1)) KSNAP.apply(cur, s.d); window.KARDASHEV.bugReport.snapNow(); const last = JSON.parse(window.KARDASHEV.bugReport.recordingText().trim().split('\n').map(l => JSON.parse(l)).filter(l => l.type === 'snap').pop().d ? '1' : '0'); return last === 1 && loadGame(KSNAP.toSave(cur)) === true; }, text);
ok('the snapshots roll forward to a save the game loads', same);

// a recording cut to its last 10 minutes still starts with a full snapshot and ends in the same game
const short = await g.page.evaluate(t => { const K = window.KARDASHEV.bugReport, end = ls => { const cur = JSON.parse(JSON.stringify(ls[0].full)); for (const s of ls.slice(1)) KSNAP.apply(cur, s.d); return JSON.stringify(cur); };
  const a = t.trim().split('\n').map(l => JSON.parse(l)), want = end(a.filter(l => l.type === 'snap'));
  const b = K.shorten(t, 600).trim().split('\n').map(l => JSON.parse(l)), sn = b.filter(l => l.type === 'snap');
  return { same: end(sn) === want, snaps: sn.length, full: !!sn[0].full, span: sn[sn.length - 1].t - sn[0].t, window: b[0].window, old: b.filter(l => l.type === 'event').some(e => e.t < sn[0].t) }; }, text);
ok('a recording shortened to 10 minutes ends in the same game', short.same && short.full && short.snaps >= 9 && short.snaps <= 12 && short.span <= 660 && short.window === 600 && !short.old, JSON.stringify(short));

// a script error: caught, kept, and offered once as a report
await g.page.evaluate(() => { window.KARDASHEV.startGame(false, 20261205); });
await wait(1300);
await g.page.evaluate(() => { setTimeout(() => { throw new Error('test error 42'); }, 0); setTimeout(() => { throw new Error('test error 42'); }, 10); });
await wait(300);
const errs = await g.page.evaluate(() => window.KARDASHEV.bugReport.errors());
ok('a script error is caught once with its stack, repeats counted', errs.length === 1 && errs[0].n === 2 && /test error 42/.test(errs[0].msg) && errs[0].stack.length > 10, JSON.stringify(errs));
ok('the player is offered a report, once', await g.page.evaluate(() => document.querySelectorAll('#toasts [data-kbug]').length) === 1);

// the dialog and its bundle
await g.page.click('#toasts [data-kbug]');
ok('the offer opens the dialog with a picture', await g.page.evaluate(() => !!document.getElementById('kbug') && document.getElementById('kbPic').naturalWidth > 100));
await g.page.click('#kbSend');
ok('a report without a note is not sent', /Write a line/.test(await g.page.textContent('#kbMsg')));
await g.page.fill('#kbNote', 'The furnace ate my coal <b>twice</b>'); await g.page.fill('#kbExpect', 'One coal per plate');
await g.page.click('[data-type="confusing"]'); await g.page.click('#kbPicBox', { position: { x: 200, y: 120 } });
await g.page.keyboard.type('wasd'); // typed into the dialog, never walked
const b = await g.page.evaluate(() => window.KARDASHEV.bugReport.bundle());
const m = b.manifest;
ok('the bundle carries the note, the type, the mark and the facts of the run', m.kind === 'kbug' && m.schema === 1 && m.type === 'confusing' && /ate my coal/.test(m.note) && m.expected === 'One coal per plate' && m.mark && typeof m.mark.x === 'number' && m.seed === 20261205 && m.mode === 'play' && m.age && m.device.browser && m.errors.length === 1, JSON.stringify(m).slice(0, 600));
ok('no full user agent, name or address is in it', !/Mozilla|HeadlessChrome\/[\d.]+\.\d+\.\d+/.test(JSON.stringify(m)));
const first = JSON.parse(b.recording.split('\n')[0]);
ok('the recording starts with the report, as #replay reads it', first.type === 'start' && first.recording === 'snapshots' && first.report && first.report.type === 'confusing' && b.screenshot.startsWith('data:image/jpeg'));
// Save to file, then open the file in the replay viewer
const [dl] = await Promise.all([g.page.waitForEvent('download'), g.page.click('#kbFile')]);
const file = await dl.path();
ok('Save to file writes a .kbug file and says nothing was sent', /\.kbug$/.test(dl.suggestedFilename()) && /Nothing was sent/.test(await g.page.textContent('#kbMsg')));
{
  const v = await g.browser.newPage({ viewport: { width: 1280, height: 800 } }); const verr = [];
  v.on('pageerror', e => verr.push(String(e.message || e)));
  await v.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await v.goto(g.page.url().split('#')[0] + '#replay');
  await v.waitForSelector('#rpFile', { state: 'attached' });
  await v.setInputFiles('#rpFile', { name: 'report.kbug', mimeType: 'application/octet-stream', buffer: fs.readFileSync(file) });
  await v.waitForSelector('#rpHead .who', { timeout: 20000 }).catch(() => {});
  const head = await v.evaluate(() => (document.getElementById('rpHead') || {}).innerText || document.body.innerText.slice(0, 300));
  ok('#replay opens the file and shows the report', /Bug report/.test(head) && /ate my coal <b>twice<\/b>/.test(head) && /One coal per plate/.test(head), head.slice(0, 300));
  ok('the note is shown as text, never as markup', await v.evaluate(() => !document.querySelector('#rpHead b b')));
  await wait(800);
  ok('the viewer runs without page errors', !verr.length, verr.join(' | '));
  await v.close();
}
// the saved file loads into the headless game and runs on (bench/kbug.mjs), and an error the report recorded is recognised
{
  const kb = readBundle(file), h = await Game.open();
  const r1 = await runBundle(h, kb, { seconds: 30 });
  ok('kbug.mjs loads the report at its last snapshot and runs it on', !r1.error && r1.snaps >= 1 && r1.to - r1.from > 29 && r1.buildingsBefore > 0 && !r1.errors.length && r1.sameError === null, JSON.stringify(r1).slice(0, 400));
  await h.page.evaluate(() => { const real = tick; let n = 0; window.tick = () => { if (++n > 300) throw new Error('test error 42'); real(); }; });
  const r2 = await runBundle(h, kb, { seconds: 30 });
  ok('an error in the run is caught with its time and matched to the recorded one', r2.errors.length === 1 && r2.errors[0].t > r2.from && /test error 42/.test(r2.sameError || ''), JSON.stringify(r2).slice(0, 400));
  // a sent report is stored as { recording, save } with its manifest apart: that shape loads as well
  const sent = path.join(os.tmpdir(), 'kbug-sent-' + process.pid + '.gz');
  fs.writeFileSync(sent, zlib.gzipSync(JSON.stringify({ recording: kb.recording, save: null })));
  const kb2 = readBundle(sent); fs.rmSync(sent);
  ok('the file a sent report is stored as is read too', kb2.manifest === null && kb2.recording === kb.recording);
  await h.close();
}
await g.page.uncheck('#kbInRec'); await g.page.uncheck('#kbInPic');
const b2 = await g.page.evaluate(() => window.KARDASHEV.bugReport.bundle());
ok('left out when unticked: then the save rides along instead', b2.recording === null && b2.screenshot === null && b2.save && b2.save.v === 3);
// Send without the Tiny Games Lab behind it says so and keeps the dialog
await g.page.click('#kbSend'); await wait(500);
ok('a failed send says so and offers the file', /Could not send/.test(await g.page.textContent('#kbMsg')));
await g.page.keyboard.press('Escape');
ok('Escape closes the dialog', await g.page.evaluate(() => !document.getElementById('kbug')));
ok('the menu offers Report a bug', await g.page.evaluate(() => { window.KARDASHEV.openWin('menu'); return !!document.querySelector('[data-act="kbug:open"]'); }));
const stray = g.errors.filter(e => !/test error 42/.test(e));
ok('no other page errors', !stray.length, stray.join(' | '));
await g.close();

// an agent's report (kardashev_report_bug): a line in the run log, free, capped, and the run still replays
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kbug-')), game = await Game.open();
  await game.start(SCENARIOS.smoke.seed);
  const log = new RunLog({ dir, scenario: 'smoke', player: 'report-check', kind: 'ai', model: 'none' });
  ok('agents see the tool from the first call', (await game.openTools()).has('kardashev_report_bug'));
  await act(game, log, 'kardashev_state', {});
  const m0 = await game.metrics();
  const r = await act(game, log, 'kardashev_report_bug', { title: 'mine says rock on a tree', expected: 'wood', actual: 'error: nothing to mine' });
  const m1 = await game.metrics();
  ok('a report is kept and costs no action, call or game time', r.result.ok && r.result.left === 9 && log.actions === 1 && log.calls === 1 && m1.gameSeconds === m0.gameSeconds && r.gameSeconds === 0, JSON.stringify(r.result));
  ok('a report needs a title', (await act(game, log, 'kardashev_report_bug', {})).result.ok === false);
  const bt = await act(game, log, 'kardashev_batch', { steps: [{ tool: 'report_bug', input: { title: 'x' } }, { tool: 'look', input: {} }] });
  ok('a report cannot ride in a batch', bt.result.ok === false && /its own call/.test(JSON.stringify(bt.result)));
  for (let i = 0; i < 9; i++) await act(game, log, 'kardashev_report_bug', { title: 'again ' + i });
  ok('the eleventh report of a run is refused', (await act(game, log, 'kardashev_report_bug', { title: 'one too many' })).result.ok === false);
  const lines = fs.readFileSync(log.file, 'utf8').trim().split('\n').map(l => JSON.parse(l)), reps = lines.filter(l => l.type === 'report');
  ok('the log holds ten report lines with the call they follow', reps.length === 10 && reps[0].title === 'mine says rock on a tree' && reps[0].call === 1 && reps[0].n === 1 && reps[0].actual === 'error: nothing to mine');
  const game2 = await Game.open(), back = await RunLog.resume(log.file, game2);
  ok('a resumed run replays as logged and remembers its reports', !back.parted && back.log.reports === 10 && back.log.actions === log.actions);
  await game.close(); await game2.close(); fs.rmSync(dir, { recursive: true, force: true });
}
console.log(fails ? `${fails} report checks failed` : 'bug reports: recorder, error offer and bundle ok');
process.exit(fails ? 1 : 0);
