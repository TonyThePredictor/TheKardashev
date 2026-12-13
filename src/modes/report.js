// ============================================================
// Bug reports: a rolling recording of the last 30 minutes, and "Report a bug".
//
// The recorder keeps, on this device only, what a fixer needs to see the lead-up to a
// bug: a snapshot of the game a minute (replay-snap.js, the same shape a #bench run
// records, so #replay opens it), what was built, removed and turned, the engineer's path,
// milestones and research, script errors, and how long frames took. Older than 30 minutes
// is folded into the first snapshot and forgotten. Nothing leaves the device until the
// player presses Send or Save to file on the report dialog, which lists what is included.
//
// A report is one bundle: the note, the facts of the run (build, seed, game time, age,
// browser family, screen size), the recording, and a picture of the game canvas.
// "Save to file" writes it as a .kbug file; "Send" posts it to the Tiny Games Lab
// (/api/kardashev/reports), which answers with a report code and a delete token kept in
// this browser ("My reports" in the menu shows their status and deletes them).
//
// No name, email or account is asked for, and no raw key or mouse input is recorded.
// Off in #replay and the demos, and in the headless benchmark harness (agents report
// with kardashev_report_bug, which the harness writes into the run log).
// ============================================================
'use strict';
{
const K = window.KARDASHEV, PLUG = K.PLUG, ui = K.ui, esc = K.esc, $ = id => document.getElementById(id);
const WINDOW_S = 30 * 60, EVERY = 60, NOTE_MAX = 1000, EXPECT_MAX = 300, SHOT_W = 1600;
const API_URL = '/api/kardashev/reports', MINE = 'kardashev-reports', SEND_MAX = 2.4e6;
const TYPES = [['bug', 'Bug'], ['slow', 'Slow or frozen'], ['confusing', 'Confusing'], ['idea', 'Idea']];
const off = () => /^#replay/.test(location.hash) || ui.demo || !!K.manualClock || !window.KSNAP;
const mode = () => /bench/.test(location.hash) ? 'bench' : ui.gym || /gym/.test(location.hash) ? 'gym' : 'play';
const build = () => { const m = document.querySelector('meta[name="kardashev-build"]'); return (m && m.content) || 'dev'; };
const T = () => +(G.time || 0).toFixed(1);
const plainText = html => String(html).replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

// ---------- the recorder ----------
// base: the game at the start of the window; diffs: what changed each minute since
const rec = { base: null, baseT: 0, prev: null, diffs: [], next: 0, every: EVERY, bytes: 0, path: [], last: null, events: [], errors: [], frames: [], perf: [], seen: null, seenOf: null, win: null, goal: 0, tech: 0, at: 0 };
function reset() {
  Object.assign(rec, { base: null, baseT: 0, prev: null, diffs: [], next: 0, every: EVERY, bytes: 0, path: [], last: null, events: [], frames: [], perf: [], seen: null, seenOf: null, win: null, goal: G.goal || 0, tech: Object.keys((G.tech && G.tech.done) || {}).length, at: 0 });
}
const event = (kind, text, more) => { rec.events.push({ type: 'event', t: T(), kind, text, ...more }); if (rec.events.length > 4000) rec.events.splice(0, 500); };
function snap() {
  try {
    const s = KSNAP.take(), t = +G.time.toFixed(2);
    if (!rec.base) { rec.base = JSON.parse(JSON.stringify(s)); rec.baseT = t; rec.bytes = 0; }
    else { const d = KSNAP.diff(rec.prev, s); rec.diffs.push({ t, d, n: JSON.stringify(d).length }); rec.bytes += rec.diffs[rec.diffs.length - 1].n; }
    rec.prev = s;
    // older than the window: fold into the first snapshot
    while (rec.diffs.length && rec.diffs[0].t < G.time - WINDOW_S) { const o = rec.diffs.shift(); KSNAP.apply(rec.base, o.d); rec.baseT = o.t; rec.bytes -= o.n; }
    rec.path = rec.path.filter(p => p[0] >= rec.baseT); rec.events = rec.events.filter(e => e.t >= rec.baseT);
    // a huge factory changes a lot a minute: fewer snapshots keep the window small
    rec.every = rec.bytes > 3e6 ? 180 : rec.bytes > 1.5e6 ? 120 : EVERY;
    rec.next = G.time + rec.every;
  } catch (e) { rec.next = G.time + EVERY; /* a recording problem never stops the game */ }
}
// what stands on the layer the engineer is on, to tell what was placed, removed, turned or set
const keyOf = e => `${e.type}|${e.x}|${e.y}|${e.dir || 0}|${e.recipe || ''}`;
function watchEnts() {
  const P = G.planet; if (!P || !P.ents) return;
  if (rec.seenOf !== P) { rec.seenOf = P; rec.seen = new Map(); for (const e of P.ents.values()) rec.seen.set(e.id, keyOf(e)); return; }
  const out = [];
  for (const e of P.ents.values()) {
    const k = keyOf(e), was = rec.seen.get(e.id);
    if (was === k) continue;
    if (was === undefined) out.push(['place', e, `placed ${e.type} at ${e.x},${e.y}${e.dir ? ' dir ' + e.dir : ''}`]);
    else { const a = was.split('|'); out.push(+a[3] !== (e.dir || 0) ? ['rotate', e, `turned ${e.type} at ${e.x},${e.y} to dir ${e.dir || 0}`] : ['set_recipe', e, `${e.type} at ${e.x},${e.y} set to ${e.recipe || 'nothing'}`]); }
    rec.seen.set(e.id, k);
  }
  if (rec.seen.size !== P.ents.size) for (const [id, k] of rec.seen) if (!P.ents.has(id)) { const a = k.split('|'); out.push(['remove', { type: a[0], x: +a[1], y: +a[2] }, `${a[0]} at ${a[1]},${a[2]} is gone`]); rec.seen.delete(id); }
  if (out.length > 24) event('act', `${out.length} buildings changed at once (${out.filter(o => o[0] === 'place').length} placed, ${out.filter(o => o[0] === 'remove').length} gone)`, { a: 'many' });
  else for (const [a, e, text] of out) event('act', text, { a, item: e.type, x: e.x, y: e.y });
}
let secT = 0, minT = 0;
PLUG.frame.push(dt => {
  if (off()) return;
  rec.frames.push(dt * 1000);
  if (G.time < rec.at - 5) reset(); // another save was loaded
  rec.at = G.time;
  secT += dt; if (secT < 1) return; secT = 0;
  const p = G.player, at = [T(), Math.round(p.x * 10), Math.round(p.y * 10), p.z || 0, p.w || 'home'];
  const l = rec.last; if (!l || Math.abs(l[1] - at[1]) + Math.abs(l[2] - at[2]) > 20 || l[3] !== at[3] || l[4] !== at[4]) { rec.path.push(at); rec.last = at; }
  watchEnts();
  if (ui.win !== rec.win) { rec.win = ui.win; if (ui.win) event('act', 'opened ' + ui.win, { a: 'open' }); }
  if (G.goal > rec.goal) { for (let k = rec.goal; k < G.goal; k++) if (GOALS[k]) event('milestone', GOALS[k].name); rec.goal = G.goal; }
  const done = Object.keys(G.tech.done); if (done.length > rec.tech) { for (const id of done.slice(rec.tech)) event('research', (TECHS.find(t => t.id === id) || { name: id }).name); rec.tech = done.length; }
  minT += 1; if (minT >= 60) { minT = 0; perfNow(); }
  if (!rec.base || G.time >= rec.next) { snap(); keep(); }
});
PLUG.start.push(() => { reset(); setTimeout(lastTime, 1500); });
function perfNow() {
  const f = rec.frames.sort((a, b) => a - b); if (!f.length) return;
  let ents = 0; for (const w of G.worlds) for (const L of w.layers) ents += L.ents.size;
  rec.perf.push({ t: T(), p50: +f[f.length >> 1].toFixed(1), p95: +f[Math.floor(f.length * 0.95)].toFixed(1), max: +f[f.length - 1].toFixed(0), buildings: ents, lite: typeof GFX !== 'undefined' && !!GFX.lite });
  if (rec.perf.length > 30) rec.perf.shift(); rec.frames = [];
}

// ---------- errors ----------
// the game had no handler for these: a script error was seen by nobody but the player's console
const tidy = s => String(s || '').replace(/https?:\/\/[^\s)]*\//g, '').replace(/\?v=[0-9a-f]+/g, '').split('\n').slice(0, 9).join('\n').slice(0, 1500);
let asked = 0; const askedFor = new Set();
function caught(msg, stack, where) {
  msg = String(msg || 'error').slice(0, 300);
  const old = rec.errors.find(e => e.msg === msg);
  if (old) { old.n++; old.t = T(); return; }
  rec.errors.push({ t: T(), msg, stack: tidy(stack), where, n: 1 }); if (rec.errors.length > 20) rec.errors.shift();
  if (off() || !ui.started) return;
  event('error', msg);
  keep(true);
  if (asked < 3 && !askedFor.has(msg) && !$('kbug')) { asked++; askedFor.add(msg); K.toast('<b>Something broke.</b> A report helps to fix it. <button class="btn sm" data-kbug="1" style="margin-left:6px;pointer-events:auto">Report it</button>', 12000); }
}
window.addEventListener('error', e => { if (e && (e.error || e.message)) caught(e.message || (e.error && e.error.message), e.error && e.error.stack, (e.filename || '').split('/').pop().split('?')[0] + ':' + (e.lineno || 0)); });
window.addEventListener('unhandledrejection', e => { const r = e && e.reason; caught(r && r.message || r, r && r.stack, 'promise'); });
// the game's own loops catch their exceptions and print them: those are bugs too
const printErr = console.error;
console.error = function (...a) { try { const x = a.find(v => v instanceof Error); if (x) caught(x.message, x.stack, 'caught'); } catch (e) { /* never break the page over a report */ } return printErr.apply(console, a); };
document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-kbug]'); if (b) { const t = b.closest('.toast'); if (t) t.remove(); open(null, b.dataset.kbug === 'held'); } });

// ---------- the recording as text (the lines #replay reads) ----------
function recordingText(report) {
  if (!rec.base) return null;
  const lines = [];
  const id = new Date().toISOString().replace(/[:.]/g, '-') + '_report_human';
  lines.push({ type: 'start', id, scenario: mode() === 'bench' ? 'steam-sprint' : mode(), player: 'You', kind: 'human', rng: 2, recording: 'snapshots', window: WINDOW_S, gameVersion: build(), config: { seed: G.seed }, at: new Date().toISOString(), ...(report ? { report } : {}) });
  lines.push({ type: 'snap', t: rec.baseT, full: rec.base });
  for (const d of rec.diffs) lines.push({ type: 'snap', t: d.t, d: d.d });
  if (rec.path.length) lines.push({ type: 'path', p: rec.path });
  for (const e of rec.events) lines.push(e);
  for (const e of rec.errors) lines.push({ type: 'error', ...e });
  for (const p of rec.perf) lines.push({ type: 'perf', ...p });
  return lines.map(l => JSON.stringify(l)).join('\n') + '\n';
}

// The same recording with only its last keepS seconds: the minutes before are folded into the first
// snapshot. A very large factory can make 30 minutes too big to send; the end of the window is what matters most.
function shorten(text, keepS) {
  const lines = text.trim().split('\n').map(l => JSON.parse(l)), snaps = lines.filter(l => l.type === 'snap');
  const from = snaps[snaps.length - 1].t - keepS, base = snaps[0].full; let t0 = snaps[0].t, cut = 0;
  for (const sn of snaps.slice(1)) { if (sn.t > from) break; KSNAP.apply(base, sn.d); t0 = sn.t; cut++; }
  if (!cut) return text;
  const out = [];
  for (const l of lines) {
    if (l.type === 'start') out.push({ ...l, window: keepS });
    else if (l.type === 'snap') { if (l.full) out.push({ type: 'snap', t: t0, full: base }); else if (l.t > t0) out.push(l); }
    else if (l.type === 'path') out.push({ type: 'path', p: l.p.filter(q => q[0] >= t0) });
    else if (l.type === 'event') { if (l.t >= t0) out.push(l); }
    else out.push(l);
  }
  return out.map(l => JSON.stringify(l)).join('\n') + '\n';
}

// ---------- kept on this device across a crash or a reload ----------
let db = null; const SID = Math.random().toString(36).slice(2);
const idb = () => db || (db = new Promise((res, rej) => { try { const r = indexedDB.open('kardashev-report', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
const idbPut = (k, v) => idb().then(d => new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); })).catch(() => {});
const idbGet = k => idb().then(d => new Promise((res, rej) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })).catch(() => null);
function keep(broke) {
  if (off() || !rec.base) return;
  if (broke) snapQuiet();
  const text = recordingText(); if (!text) return;
  idbPut('last', { at: Date.now(), sid: SID, build: build(), seed: G.seed, broke: !!broke || rec.errors.length > 0, facts: facts(), text });
}
function snapQuiet() { if (rec.prev && G.time - (rec.diffs.length ? rec.diffs[rec.diffs.length - 1].t : rec.baseT) > 2) snap(); }
// the game broke last time and no report was made: offer one now, from what was kept
let held = null, looked = false;
async function lastTime() {
  if (looked || off() || mode() !== 'play') return; looked = true;
  const l = await idbGet('last'); if (!l || !l.broke || l.sid === SID || l.build !== build() || Date.now() - l.at > 7 * 864e5) return;
  held = l; await idbPut('last', { ...l, broke: false });
  K.toast('<b>The game hit an error last time.</b> What it recorded is still here. <button class="btn sm" data-kbug="held" style="margin-left:6px;pointer-events:auto">Report it</button>', 12000);
}

// ---------- the facts of the run and the picture ----------
function facts() {
  const ua = navigator.userAgent || '', p = G.player || {};
  const browser = (/Edg\/(\d+)/.exec(ua) && 'Edge ' + RegExp.$1) || (/OPR\/(\d+)/.exec(ua) && 'Opera ' + RegExp.$1) || (/Firefox\/(\d+)/.exec(ua) && 'Firefox ' + RegExp.$1) || (/Chrome\/(\d+)/.exec(ua) && 'Chrome ' + RegExp.$1) || (/Version\/(\d+).*Safari/.exec(ua) && 'Safari ' + RegExp.$1) || 'other';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'other';
  let buildings = 0; for (const w of G.worlds || []) for (const L of w.layers) buildings += L.ents.size;
  return { build: build(), mode: mode(), seed: G.seed, gameTime: T(), age: (AGES[G.age] || {}).name || String(G.age), milestone: GOALS[G.goal] ? GOALS[G.goal].id : 'done', milestones: G.goal, research: Object.keys((G.tech && G.tech.done) || {}).length,
    world: p.w || 'home', level: p.z || 0, at: [Math.round(p.x || 0), Math.round(p.y || 0)], camera: { x: +K.cam.x.toFixed(1), y: +K.cam.y.toFixed(1), zoom: +K.cam.zoom.toFixed(2) }, window: ui.win || null, holding: ui.cursor || null, buildings,
    device: { browser, os, screen: [innerWidth, innerHeight], pixelRatio: +(devicePixelRatio || 1).toFixed(2), input: document.body.classList.contains('touch') ? 'touch' : ui.pad ? 'gamepad' : 'mouse' },
    settings: { lite: typeof GFX !== 'undefined' && !!GFX.lite, night: typeof NIGHT !== 'undefined' && !!NIGHT.on } };
}
// the game canvas only: no page around it, no browser frame
function shot() {
  try {
    const sp = $('space'), src = sp && sp.style.display === 'block' ? sp : $('world');
    const k = Math.min(1, SHOT_W / src.width), c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    // the zoomed-out slab is tilted: a spot on it is not a tile by plain arithmetic
    let tilted = false; try { if (typeof dioUnproject === 'function') { const q = dioUnproject(100, 100); tilted = Math.abs(q[0] - 100) + Math.abs(q[1] - 100) > 0.5; } } catch (e) { tilted = true; }
    return { url: c.toDataURL('image/jpeg', 0.8), w: c.width, h: c.height, css: [src.clientWidth, src.clientHeight], flat: src !== sp && !tilted };
  } catch (e) { return null; }
}
async function gzip(text) {
  if (typeof CompressionStream !== 'function') return null;
  return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
const kb = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB';

// ---------- the dialog ----------
let draft = null;
// useHeld: report the session that broke last time, from what was kept, not this fresh one
function open(pre, useHeld) {
  if ($('kbug') || /^#replay/.test(location.hash)) return;
  // the picture and the recording are taken now, before the dialog covers anything
  const old = useHeld ? held : null; held = null;
  if (!old && !off()) snapQuiet();
  const pic = old ? null : shot();
  draft = { pic, facts: old ? old.facts : facts(), mark: null, type: (pre && pre.type) || 'bug', log: old ? [] : (ui.log || []).slice(0, 50).map(n => ({ t: +(n.t || 0).toFixed(1), text: plainText(n.html), n: n.n })), rec: old ? old.text : null };
  if (K.closeWin && ui.win) K.closeWin();
  const d = document.createElement('div'); d.id = 'kbug';
  d.style.cssText = 'position:fixed;inset:0;z-index:70;background:rgba(0,0,0,.62);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:12px;font:15px Barlow,system-ui,sans-serif;color:#f1e6cf';
  const field = 'font:inherit;width:100%;box-sizing:border-box;padding:7px 9px;border-radius:6px;border:1px solid #6b5a3a;background:#120f0a;color:inherit';
  d.innerHTML = `<div role="dialog" aria-label="Report a bug" style="background:#1d1810;border:1px solid #c9973f;border-radius:10px;padding:16px;max-width:520px;width:100%;margin:auto">
    <h3 style="margin:0 0 10px;font-size:20px">Report a bug</h3>
    ${pic ? `<div id="kbPicBox" style="position:relative;cursor:crosshair;max-width:${Math.round(40 * pic.w / pic.h)}vh;margin:0 auto;border:1px solid #6b5a3a;border-radius:6px;overflow:hidden;line-height:0"><img id="kbPic" src="${pic.url}" alt="The game as it looked when you opened this" style="width:100%;display:block"><i id="kbMark" hidden style="position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border:3px solid #ff5a3c;border-radius:50%;box-shadow:0 0 0 2px #000;pointer-events:none"></i></div>
    <p style="margin:4px 0 10px;font-size:13px;color:#d4c6aa">Tap the picture to mark where the problem is.</p>` : ''}
    <div id="kbTypes" role="radiogroup" aria-label="Kind of report" style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px">${TYPES.map(([id, label]) => `<button class="btn sm" role="radio" data-type="${id}">${label}</button>`).join('')}</div>
    <label for="kbNote" style="display:block;margin:0 0 4px">What went wrong?</label>
    <textarea id="kbNote" maxlength="${NOTE_MAX}" rows="4" style="${field};resize:vertical">${esc((pre && pre.note) || '')}</textarea>
    <label for="kbExpect" style="display:block;margin:8px 0 4px">What did you expect? <span style="color:#a89a80">(optional)</span></label>
    <input id="kbExpect" maxlength="${EXPECT_MAX}" style="${field}" value="${esc((pre && pre.expected) || '')}">
    <p style="margin:10px 0 6px;font-size:13px;color:#d4c6aa">The report holds what is listed here and nothing else: no name, email or account. Please leave personal details out of the note. <a href="/kardashev-privacy.html" target="_blank" rel="noopener" style="color:#e8b765">What is stored and how to delete it</a></p>
    <div style="font-size:14px;display:grid;gap:4px;margin:0 0 12px">
      <label><input type="checkbox" checked disabled> Your note, and the run: game version, map seed, game time, age, browser and screen size</label>
      ${pic ? `<label><input type="checkbox" id="kbInPic" checked> The picture above <span id="kbPicSize" style="color:#a89a80"></span></label>` : ''}
      <label><input type="checkbox" id="kbInRec" checked> The last 30 minutes of play: the factory a minute at a time, what was built, messages, errors <span id="kbRecSize" style="color:#a89a80"></span></label>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="kbSend">Send</button><button class="btn" id="kbFile" title="Save the report as a file you can pass on yourself">Save to file</button><button class="btn" id="kbCancel">Cancel</button></div>
    <p id="kbMsg" aria-live="polite" style="margin:10px 0 0;font-size:14px;color:#e8c272"></p></div>`;
  document.body.appendChild(d);
  // typing here must not walk the engineer or open windows
  for (const t of ['keydown', 'keyup', 'keypress', 'wheel', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'contextmenu', 'touchstart']) d.addEventListener(t, e => e.stopPropagation());
  const types = () => { for (const b of d.querySelectorAll('[data-type]')) { const on = b.dataset.type === draft.type; b.classList.toggle('primary', on); b.setAttribute('aria-checked', on); } };
  types(); d.querySelector('#kbTypes').onclick = e => { const b = e.target.closest('[data-type]'); if (b) { draft.type = b.dataset.type; types(); } };
  if (pic) {
    $('kbPicSize').textContent = '(' + kb(pic.url.length * 0.75) + ')';
    $('kbPicBox').onclick = e => { const r = $('kbPic').getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height, m = $('kbMark'); m.hidden = false; m.style.left = fx * 100 + '%'; m.style.top = fy * 100 + '%'; draft.mark = markAt(fx, fy); };
  }
  const text = draft.rec || recordingText();
  draft.rec = text; if (text) gzip(text).then(z => { const el = $('kbRecSize'); if (el) el.textContent = '(' + kb(z ? z.length : text.length) + ')'; }); else { $('kbInRec').checked = false; $('kbInRec').disabled = true; $('kbRecSize').textContent = '(nothing recorded yet)'; }
  $('kbCancel').onclick = close;
  $('kbFile').onclick = () => finish('file');
  $('kbSend').onclick = () => finish('send');
  setTimeout(() => $('kbNote') && $('kbNote').focus(), 50);
}
function close() { const d = $('kbug'); if (d) d.remove(); draft = null; }
// the tile under a spot of the picture (flat map only: the tilted slab and the space view give the spot alone)
function markAt(fx, fy) {
  const m = { fx: +fx.toFixed(4), fy: +fy.toFixed(4) }, p = draft.pic, c = draft.facts.camera;
  if (p.flat && c) { const S = 32 * c.zoom; m.x = Math.floor((fx * p.css[0] - p.css[0] / 2) / S + c.x); m.y = Math.floor((fy * p.css[1] - p.css[1] / 2) / S + c.y); }
  return m;
}
function bundle() {
  const note = $('kbNote').value.trim().slice(0, NOTE_MAX), expected = $('kbExpect').value.trim().slice(0, EXPECT_MAX);
  const withPic = draft.pic && $('kbInPic') && $('kbInPic').checked, withRec = draft.rec && $('kbInRec').checked;
  const manifest = { schema: 1, kind: 'kbug', source: 'player', type: draft.type, note, expected, mark: draft.mark, createdAt: new Date().toISOString(), ...draft.facts, errors: rec.errors.slice(-20), messages: draft.log };
  let recording = null;
  if (withRec) { // the report rides in the recording's first line, so #replay shows it
    const nl = draft.rec.indexOf('\n'), st = JSON.parse(draft.rec.slice(0, nl));
    st.report = { type: draft.type, note, expected, mark: draft.mark, gameTime: manifest.gameTime, build: manifest.build };
    recording = JSON.stringify(st) + draft.rec.slice(nl);
  }
  // without the recording, the game as it stands (what the recording's last snapshot would hold)
  const save = withRec || off() ? null : KSNAP.toSave(KSNAP.take());
  return { manifest, recording, save, screenshot: withPic ? draft.pic.url : null };
}
async function finish(how) {
  const msg = t => { const m = $('kbMsg'); if (m) m.innerHTML = t; };
  if (!$('kbNote').value.trim()) { msg('Write a line on what went wrong first.'); $('kbNote').focus(); return; }
  const b = bundle();
  if (how === 'file') {
    const text = JSON.stringify(b), z = await gzip(text).catch(() => null);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([z || text], { type: 'application/octet-stream' }));
    a.download = `kardashev-report-${b.manifest.createdAt.slice(0, 19).replace(/[:T]/g, '-')}.kbug`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    msg(`Saved as <b>${esc(a.download)}</b> (${kb((z || text).length)}). Nothing was sent: pass the file on yourself.`);
    idbPut('last', null); return;
  }
  $('kbSend').disabled = true; msg('Sending…');
  try {
    const out = await send(b);
    remember(out); idbPut('last', null);
    msg(`Sent. Your report is <b style="user-select:all">${esc(out.code)}</b>. Menu, then My reports, shows what became of it and can delete it.`);
    $('kbCancel').textContent = 'Close'; $('kbFile').hidden = true; $('kbSend').hidden = true;
  } catch (e) {
    $('kbSend').disabled = false;
    msg(`Could not send (${esc(String(e.message || e))}). Save to file keeps the report so you can pass it on yourself.`);
  }
}
async function send(b) {
  const fd = new FormData();
  fd.append('manifest', JSON.stringify(b.manifest));
  // the Tiny Games Lab takes a recording up to SEND_MAX: a bigger one is sent with fewer of its early minutes
  let body = JSON.stringify({ recording: b.recording, save: b.save }), z = await gzip(body).catch(() => null);
  for (let keep = WINDOW_S / 2; b.recording && (z || body).length > SEND_MAX && keep >= 120; keep /= 2) {
    body = JSON.stringify({ recording: shorten(b.recording, keep), save: null }); z = await gzip(body).catch(() => null);
  }
  if ((z || body).length > SEND_MAX) throw new Error('the recording is too large to send');
  if (b.recording || b.save) fd.append('bundle', new Blob([z || body], { type: z ? 'application/gzip' : 'application/json' }), z ? 'bundle.json.gz' : 'bundle.json');
  if (b.screenshot) fd.append('screenshot', await (await fetch(b.screenshot)).blob(), 'screenshot.jpg');
  const res = await fetch(API_URL, { method: 'POST', body: fd });
  let out = null; try { out = await res.json(); } catch (e) { /* not the report service */ }
  if (!res.ok || !out || !out.code) throw new Error((out && out.error) || (res.status === 404 || res.status === 405 ? 'reports are taken only by the game on tinygameslab.com' : 'status ' + res.status));
  return out;
}

// ---------- my reports ----------
const mine = () => { try { return JSON.parse(localStorage.getItem(MINE) || '[]'); } catch (e) { return []; } };
const saveMine = l => { try { localStorage.setItem(MINE, JSON.stringify(l.slice(0, 40))); } catch (e) { /* private mode */ } };
function remember(out) { const l = mine(); l.unshift({ code: out.code, id: out.id, token: out.deleteToken, at: Date.now(), type: draft ? draft.type : 'bug', note: draft ? $('kbNote').value.trim().slice(0, 80) : '' }); saveMine(l); }
const STATUS = { received: 'Received', 'needs-info': 'Could not be reproduced yet', reproduced: 'Reproduced', 'fix-open': 'A fix is being reviewed', fixed: 'Fixed', 'not-a-bug': 'Works as meant', 'wont-fix': 'Will not be changed', deleted: 'Deleted' };
let statuses = null, statusAt = 0;
function refresh() {
  const l = mine(); if (!l.length || Date.now() - statusAt < 30000) return;
  statusAt = Date.now();
  fetch(API_URL + '/status?codes=' + encodeURIComponent(l.map(r => r.code).join(','))).then(r => r.ok ? r.json() : null).then(d => { if (d && d.reports) { statuses = d.reports; if (ui.win === 'reports') K.renderWin(true); } }).catch(() => {});
}
PLUG.menu.push(() => /^#replay/.test(location.hash) ? '' : `<button class="btn" data-act="kbug:open">Report a bug</button>${mine().length ? '<button class="btn" data-act="kbug:mine">My reports</button>' : ''}`);
PLUG.wins.reports = () => {
  refresh();
  const l = mine(), st = c => { const s = statuses && statuses[c]; return s ? (STATUS[s.status] || s.status) + (s.status === 'fixed' && s.fixedIn ? (s.fixedIn === build() ? ' in the version you are playing' : ' in a newer version: reload to get it') : '') : statuses ? 'No longer stored' : '…'; };
  return { title: 'My reports', html: l.length ? `<div class="mlog">${l.map(r => `<div class="mrow"><span>${new Date(r.at).toLocaleDateString()}</span><div><b>${esc(r.code)}</b> ${esc(r.note || '')}<br><i>${esc(st(r.code))}</i> <button class="btn sm" data-act="kbug:del:${esc(r.code)}" style="margin-left:6px">Delete</button></div></div>`).join('')}</div><p id="kbMine" style="color:var(--mute);font-size:13px;margin:10px 0 0">Reports sent from this browser. Deleting one removes it from the Tiny Games Lab too.</p>` : '<p style="color:var(--mute)">No reports sent from this browser.</p>' };
};
PLUG.acts.push(a => {
  if (a === 'kbug:open') { open(); return true; }
  if (a === 'kbug:mine') { K.openWin('reports'); return true; }
  if (!a.startsWith('kbug:del:')) return false;
  const code = a.slice(9), r = mine().find(x => x.code === code); if (!r) return true;
  const drop = () => { saveMine(mine().filter(x => x.code !== code)); K.renderWin(true); };
  fetch(`${API_URL}?id=${encodeURIComponent(r.id)}&token=${encodeURIComponent(r.token)}`, { method: 'DELETE' }).then(res => { if (res.ok || res.status === 404) drop(); else { const m = $('kbMine'); if (m) m.textContent = 'Could not delete it just now. Try again later.'; } }).catch(() => { const m = $('kbMine'); if (m) m.textContent = 'Could not reach the Tiny Games Lab. Try again later.'; });
  return true;
});
// F8 opens the dialog from anywhere in the game
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('kbug')) { e.stopPropagation(); close(); return; }
  if (e.key === 'F8' && ui.started && !ui.demo) { e.preventDefault(); open(); }
}, true);

// for agents in a browser (kardashev_report_bug in api.js) and for tests
K.bugReport = { open, close, recordingText, shorten, facts, bundle: () => draft && bundle(), errors: () => rec.errors, state: () => ({ snaps: rec.diffs.length + (rec.base ? 1 : 0), baseT: rec.baseT, bytes: rec.bytes, events: rec.events.length }), snapNow: () => { snap(); }, WINDOW_S };
}
