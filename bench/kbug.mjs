// Loads a bug report (.kbug, from "Report a bug" in the game) into the headless game and runs it on,
// so a reported problem can be seen again and a fix can be checked against the same factory.
//
//   node bench/kbug.mjs report.kbug                  the facts of the report, then the game run on for 60 s
//   node bench/kbug.mjs report.kbug --at 1500        start from the recording at game second 1500 (default: its last snapshot)
//   node bench/kbug.mjs report.kbug --run 300        run on for 300 game seconds (0: only load)
//   node bench/kbug.mjs report.kbug --shot out.png   a picture of the game after the run
//   node bench/kbug.mjs report.kbug --json           the result as one JSON object
//   node bench/kbug.mjs report.kbug --manifest m.json   the manifest from a file, for a sent report whose file has none
//
// The game it runs is the one in this folder: for a faithful run, use a git worktree at the build the
// report names. A report is a player's data: keep the file outside the repository and never commit it,
// nor a save or test cut from it (docs/bug-reports.md).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from './game.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// A .kbug file is gzipped JSON { manifest, recording, save, screenshot }. A sent report's stored file
// ({ recording, save }, its manifest kept apart) and a bare recording (jsonl) are read too.
export function readBundle(file) {
  let buf = fs.readFileSync(file);
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  const text = buf.toString('utf8');
  if (/^\{"type":"start"/.test(text)) return { manifest: null, recording: text, save: null, screenshot: null };
  // a file saved from the dialog carries its manifest; the file a sent report is stored as holds { recording, save } only
  if (text[0] === '{') { const b = JSON.parse(text); if ((b.manifest && b.manifest.kind === 'kbug') || b.recording || b.save) return { manifest: b.manifest || null, recording: b.recording || null, save: b.save || null, screenshot: b.screenshot || null }; }
  throw new Error('not a bug report: expected a .kbug file or a recording');
}

// Loads the report into an open game at game second `at` (null: the last snapshot), runs it on for
// `seconds`, and tells what went wrong on the way. Errors thrown by a tick stop the run at that tick.
export async function runBundle(game, bundle, { at = null, seconds = 60 } = {}) {
  const logged = [];
  const onConsole = m => { if (m.type() === 'error') logged.push(m.text().slice(0, 500)); };
  game.page.on('console', onConsole);
  const res = await game.page.evaluate(({ recording, save, at, seconds }) => {
    const K = window.KARDASHEV;
    let data = save, from = null, snaps = 0, seed = save ? save.seed : 0;
    if (recording) {
      const lines = recording.trim().split('\n').map(l => JSON.parse(l)), all = lines.filter(l => l.type === 'snap');
      if (!all.length || !all[0].full) return { error: 'the recording has no first snapshot' };
      const cur = JSON.parse(JSON.stringify(all[0].full)); from = all[0].t; snaps = all.length;
      for (const sn of all.slice(1)) { if (at !== null && sn.t > at) break; window.KSNAP.apply(cur, sn.d); from = sn.t; }
      data = window.KSNAP.toSave(cur); seed = data.seed;
    }
    if (!data) return { error: 'the report holds neither a recording nor a save' };
    window.__bench.seedRandom(seed);
    try { localStorage.clear(); } catch (e) { /* no storage: nothing to clear */ }
    K.startGame(false);
    if (!loadGame(data)) return { error: 'the save in the report could not be loaded by this build' };
    for (const w of G.worlds) for (const L of w.layers) L.col = null;
    rebuildAll(); K.cam.x = G.player.x; K.cam.y = G.player.y;
    window.__bench.pause();
    K.manualClock = ms => { const n = Math.max(1, Math.round(ms / 1000 * 60)); for (let i = 0; i < n && !G.lost; i++) tick(); };
    const count = () => { let n = 0; for (const w of G.worlds) for (const L of w.layers) n += L.ents.size; return n; };
    const t0 = G.time, b0 = count(), i0 = G.events.length, errors = [];
    for (let i = 0, n = Math.round(seconds * 60); i < n && !G.lost; i++) {
      try { tick(); } catch (e) { errors.push({ t: +G.time.toFixed(1), message: String(e && e.message || e).slice(0, 300), stack: String(e && e.stack || '').split('\n').slice(0, 6).join('\n') }); break; }
    }
    const news = K.news ? K.news(G.events.slice(i0)) : [];
    return { from: +t0.toFixed(1), to: +G.time.toFixed(1), recordedFrom: from, snaps, buildingsBefore: b0, buildingsAfter: count(), lost: !!G.lost,
      age: (AGES[G.age] || {}).name || String(G.age), milestone: GOALS[G.goal] ? GOALS[G.goal].id : 'done', research: Object.keys((G.tech && G.tech.done) || {}).length,
      errors, news: news.slice(0, 40) };
  }, { recording: bundle.recording, save: bundle.save, at, seconds });
  await game.page.waitForTimeout(50);
  game.page.off('console', onConsole);
  if (res.error) return res;
  res.pageErrors = game.errors.slice(); res.consoleErrors = logged;
  // seen again: an error of this run carries the same message as one the report recorded
  const reported = ((bundle.manifest && bundle.manifest.errors) || []).map(e => String(e.msg || '').trim()).filter(Boolean);
  const now = [...res.errors.map(e => e.message), ...res.pageErrors, ...res.consoleErrors];
  res.sameError = reported.find(r => now.some(n => n.includes(r) || r.includes(n))) || null;
  return res;
}

const head = () => { try { return execFileSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch (e) { return ''; } };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = n => { const i = args.indexOf('--' + n); return i < 0 ? null : args[i + 1]; };
  const file = args.find((a, i) => !a.startsWith('--') && !(i && ['--at', '--run', '--shot', '--manifest'].includes(args[i - 1])));
  if (!file) { console.error('usage: node bench/kbug.mjs <report.kbug> [--at <game s>] [--run <s>] [--shot out.png] [--manifest m.json] [--json]'); process.exit(2); }
  const bundle = readBundle(file); if (opt('manifest')) bundle.manifest = JSON.parse(fs.readFileSync(opt('manifest'), 'utf8'));
  const m = bundle.manifest, asJson = args.includes('--json');
  const say = (...a) => { if (!asJson) console.log(...a); };
  if (m) {
    say(`${m.type} report from a ${m.source || 'player'} · build ${m.build} · ${m.mode} · seed ${m.seed} · game time ${m.gameTime} s · ${m.age} · milestone ${m.milestone}`);
    say(`note: ${m.note}`); if (m.expected) say(`expected: ${m.expected}`);
    say(`at ${m.world} level ${m.level} (${(m.at || []).join(', ')}) · window ${m.window || 'none'} · ${m.buildings} buildings · ${m.device ? `${m.device.browser}, ${m.device.os}, ${m.device.input}, ${(m.device.screen || []).join('x')}` : ''}`);
    for (const e of m.errors || []) say(`recorded error at ${e.t} s${e.n > 1 ? ` (${e.n} times)` : ''}: ${e.msg}${e.stack ? '\n  ' + String(e.stack).split('\n').slice(0, 4).join('\n  ') : ''}`);
    const h = head();
    if (m.build && m.build !== 'dev' && h && !h.startsWith(m.build) && !m.build.startsWith(h.slice(0, 7))) say(`NOTE: the report was made on build ${m.build}; this folder is at ${h.slice(0, 7)}. For a faithful run use a worktree at that build.`);
  }
  const game = await Game.open();
  const res = await runBundle(game, bundle, { at: opt('at') === null ? null : Number(opt('at')), seconds: opt('run') === null ? 60 : Number(opt('run')) });
  if (!res.error && opt('shot')) { await game.page.evaluate(() => window.__bench.resume()); await game.page.waitForTimeout(400); await game.page.screenshot({ path: opt('shot') }); }
  await game.close();
  if (asJson) console.log(JSON.stringify({ manifest: m, result: res }));
  else if (res.error) console.log('could not run it: ' + res.error);
  else {
    say(`loaded at ${res.from} s${res.snaps ? ` (recording of ${res.snaps} snapshots)` : ' (from the save)'}, ran to ${res.to} s · ${res.buildingsBefore} buildings, then ${res.buildingsAfter} · ${res.age} · milestone ${res.milestone}${res.lost ? ' · the game was lost' : ''}`);
    for (const e of res.errors) say(`ERROR in the simulation at ${e.t} s: ${e.message}\n  ${e.stack.split('\n').join('\n  ')}`);
    for (const e of res.pageErrors) say('page error: ' + e);
    for (const e of res.consoleErrors) say('console error: ' + e);
    for (const n of res.news) say('news: ' + (typeof n === 'string' ? n : JSON.stringify(n)));
    say(res.sameError ? `SEEN AGAIN: "${res.sameError}"` : (res.errors.length || res.pageErrors.length || res.consoleErrors.length) ? 'errors, but none the report recorded' : 'no errors in this run');
  }
  process.exit(res.error ? 1 : 0);
}
