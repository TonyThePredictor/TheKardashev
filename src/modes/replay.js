// ============================================================
// Replay viewer: open the game with #replay in the address and give it a
// benchmark run log (bench/run-log.mjs writes them, one JSON line per action).
// The game plays the run again on the same seed, call by call, through the same
// tools the player used, and paints it as it goes: play, pause, speed, step and
// scrub, with the player's calls, the tools' answers and any notes the player
// wrote alongside.
//   #replay                       pick a log file (or drop one on the page)
//   #replay&log=<url>             fetch a log (a run's log on the leaderboard API, a raw file)
//   &at=<call>&speed=<x>&play=1   start at a call, at a speed, playing
// A log can also come from a human #bench run (bench-mode.js records one).
// replay-boot.js keeps the game's dice apart from the painting's, so watching
// changes nothing: the replay ends where the run ended (it says so if not).
// ============================================================
'use strict';
{
const K = window.KARDASHEV;
if (/^#replay/.test(location.hash)) {
  K.replay = true;
  const RNG = window.__replayRng;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmtT = t => { t = Math.max(0, t); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = Math.floor(t % 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  const short = n => String(n || '').replace(/^kardashev_/, '');
  const score = m => Math.round(m.milestones * 1000 + m.research * 100 + Math.max(0, (m.kardashev ?? -1) + 1) * 1000 + Math.log10(1 + m.launches) * 500);
  const RULES = 4; // the steam-sprint rules this game plays (bench/run-log.mjs SCENARIOS)
  const sameRules = r => r === RULES || (r === 3 && RULES === 4); // v4 only adds reminders: v3 runs replay the same
  const SEEDS = { 'steam-sprint': 20261205, playtest: 20261207, sandbox: 20261205, smoke: 20261205 };

  // ---------- hands off: a replay is watched, not played ----------
  // the player's save is never touched, and no input reaches the game but the zoom wheel and hovering
  window.saveGame = () => {};
  try { Object.defineProperty(navigator, 'getGamepads', { value: () => [] }); } catch (e) {}
  const inPanel = el => el && el.closest && el.closest('#rp');
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend', 'touchmove', 'keydown', 'keyup', 'keypress'])
    window.addEventListener(type, e => {
      const field = e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
      if (type === 'keydown' && !field && hotkey(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (inPanel(e.target)) return;
      if (e.target && e.target.closest && e.target.closest('#alerts')) return; // the warning list only moves a marker
      e.stopImmediatePropagation(); if (type === 'contextmenu' || type.startsWith('key')) e.preventDefault();
    }, true);

  // ---------- the panel ----------
  const css = document.createElement('style');
  css.textContent = `
  body.replaying #tr, body.replaying #joy, body.replaying #tbtns, body.replaying #menu, body.replaying #stairs, body.replaying #intro { display: none !important; }
  #rp { position: fixed; top: 0; right: 0; bottom: 0; width: 380px; z-index: 70; display: flex; flex-direction: column; background: rgba(22,18,11,.94); color: #f1e6cf; border-left: 1px solid #6b5a3a; font: 14px Barlow, system-ui, sans-serif; box-sizing: border-box; }
  #rp * { box-sizing: border-box; }
  #rp h2 { font: 600 18px 'Barlow Condensed', Barlow, sans-serif; letter-spacing: .04em; text-transform: uppercase; margin: 0; color: #e8c272; }
  #rp .sec { padding: 10px 12px; border-bottom: 1px solid #3d3322; }
  #rp .who { font-weight: 600; font-size: 16px; margin-top: 2px; }
  #rp .dim { color: #b9a988; font-size: 12.5px; }
  #rp .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-top: 8px; text-align: center; }
  #rp .stats b { display: block; font: 600 17px 'Chakra Petch', Barlow, sans-serif; color: #f1e6cf; }
  #rp .stats span { font-size: 11px; color: #b9a988; text-transform: uppercase; letter-spacing: .05em; }
  #rp button, #rp select { font: inherit; background: #2b2416; color: #f1e6cf; border: 1px solid #6b5a3a; border-radius: 6px; padding: 4px 9px; cursor: pointer; }
  #rp button:hover { border-color: #c9973f; }
  #rp button.main { background: #c9973f; color: #211b0e; border-color: #c9973f; font-weight: 600; min-width: 74px; }
  #rp .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  #rp input[type=range] { width: 100%; accent-color: #c9973f; margin: 8px 0 0; }
  #rp .marks { position: relative; height: 10px; margin: 0 7px; }
  #rp .marks i { position: absolute; top: 0; width: 2px; height: 8px; background: #e8c272; cursor: pointer; }
  #rp .marks i.bad { background: #e0664a; }
  #rp .now { font-size: 13px; }
  #rp .now .tool { font: 600 15px 'Chakra Petch', Barlow, sans-serif; color: #e8c272; }
  #rp pre { margin: 6px 0 0; padding: 6px 8px; background: #120f0a; border: 1px solid #3d3322; border-radius: 6px; max-height: 190px; overflow: auto; font: 11.5px/1.35 ui-monospace, Menlo, Consolas, monospace; white-space: pre-wrap; word-break: break-word; color: #d9ccb0; }
  #rp .err { color: #f08a6c; }
  #rp .ok { color: #9fd38a; }
  #rp .note { margin: 6px 0 0; padding: 6px 8px; border-left: 3px solid #c9973f; background: #241d12; color: #e6d9bd; font-style: italic; white-space: pre-wrap; max-height: 150px; overflow: auto; }
  #rp .warn { background: #3a1f15; border: 1px solid #a2492f; color: #f5c9b6; border-radius: 6px; padding: 6px 8px; margin-top: 8px; font-size: 12.5px; }
  #rp .list { flex: 1; overflow-y: auto; padding: 4px 0; min-height: 80px; }
  #rp .it { display: grid; grid-template-columns: 42px 52px 1fr 14px; gap: 4px; padding: 2px 12px; cursor: pointer; font-size: 12.5px; color: #d9ccb0; }
  #rp .it:hover { background: #2b2416; }
  #rp .it.cur { background: #4a3a1c; color: #fff; }
  #rp .it.done { color: #9d9179; }
  #rp .it .n, #rp .it .t { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 11px; color: #8f8268; padding-top: 1px; }
  #rp .it.ms { color: #e8c272; font-weight: 600; cursor: default; grid-template-columns: 42px 52px 1fr; }
  #rp .it.nt { font-style: italic; color: #c8b58f; grid-template-columns: 42px 52px 1fr; }
  #rp .drop { border: 2px dashed #6b5a3a; border-radius: 10px; padding: 18px 12px; text-align: center; margin-top: 10px; }
  #rp .drop.on { border-color: #e8c272; background: #2b2416; }
  #rp input[type=text] { font: inherit; width: 100%; padding: 5px 8px; border-radius: 6px; border: 1px solid #6b5a3a; background: #120f0a; color: inherit; }
  #rp a { color: #e8b765; }
  #rpMark { position: fixed; inset: 0; z-index: 3; pointer-events: none; }
  @media (max-width: 760px) { #rp { top: auto; left: 0; width: auto; height: 48vh; border-left: 0; border-top: 1px solid #6b5a3a; } #rp .stats b { font-size: 15px; } }`;
  document.head.appendChild(css);
  document.body.classList.add('replaying');
  const panel = document.createElement('div'); panel.id = 'rp'; document.body.appendChild(panel);
  const mark = document.createElement('canvas'); mark.id = 'rpMark'; document.body.appendChild(mark);
  const mctx = mark.getContext('2d');

  // ---------- where the log comes from ----------
  const params = new URLSearchParams(location.hash.slice(1).replace(/^replay=?/, m => m === 'replay=' ? 'log=' : ''));
  const STORE = 'kardashev-replay-log';
  const keepParams = o => { for (const [k, v] of Object.entries(o)) v === null || v === undefined ? params.delete(k) : params.set(k, v); return '#replay&' + params.toString(); };

  // a file is a run log, or a bug report bundle (report.js: a .kbug file, gzipped JSON whose recording is such a log)
  async function readFile(f) {
    const buf = new Uint8Array(await f.arrayBuffer());
    let text = buf[0] === 0x1f && buf[1] === 0x8b ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(buf);
    if (/^\{"manifest"/.test(text)) {
      const b = JSON.parse(text);
      if (b && b.manifest && b.manifest.kind === 'kbug') {
        if (!b.recording) throw new Error('this bug report was saved without its recording, so there is nothing to replay');
        try { if (b.screenshot && b.screenshot.length < 1.5e6) sessionStorage.setItem(STORE + '-shot', b.screenshot); else sessionStorage.removeItem(STORE + '-shot'); } catch (e) { /* too big to keep: the replay still opens */ }
        return b.recording;
      }
    }
    try { sessionStorage.removeItem(STORE + '-shot'); } catch (e) { /* nothing kept */ }
    return text;
  }
  function loader(msg) {
    panel.innerHTML = `<div class="sec"><h2>Replay a run</h2>
      <p class="dim" style="margin:6px 0 0">Watch a benchmark run played again, call by call, on the same world: what the player did, what the game answered, and where it led. Run logs are the <code>.jsonl</code> files the benchmark writes (<code>bench/runs/</code>), or the log of a run on the leaderboard. A bug report saved from the game (a <code>.kbug</code> file) opens here too.</p>
      ${msg ? `<div class="warn">${msg}</div>` : ''}
      <div class="drop" id="rpDrop">Drop a run log here<br><span class="dim">or</span><br><label><button id="rpPick">Choose a file</button><input type="file" id="rpFile" accept=".jsonl,.json,.txt,.kbug,application/json" hidden></label></div>
      <p class="dim" style="margin:12px 0 4px">Or a link to a log:</p>
      <div class="row" style="flex-wrap:nowrap"><input type="text" id="rpUrl" placeholder="https://…/run.jsonl"><button id="rpGo">Open</button></div>
      <p class="dim" style="margin:14px 0 0"><a href="./">Back to the game</a></p></div>`;
    const take = text => { try { sessionStorage.setItem(STORE, text); } catch (e) {} params.delete('log'); params.set('src', 'file'); location.hash = keepParams({ at: null }); location.reload(); };
    $('rpPick').onclick = () => $('rpFile').click();
    const bad = e => loader(esc(e.message || e));
    $('rpFile').onchange = e => { const f = e.target.files[0]; if (f) readFile(f).then(take, bad); };
    const d = $('rpDrop');
    d.ondragover = e => { e.preventDefault(); d.classList.add('on'); };
    d.ondragleave = () => d.classList.remove('on');
    d.ondrop = e => { e.preventDefault(); d.classList.remove('on'); const f = e.dataTransfer.files[0]; if (f) readFile(f).then(take, bad); };
    $('rpGo').onclick = () => { const u = $('rpUrl').value.trim(); if (!u) return; params.delete('src'); location.hash = keepParams({ log: u, at: null }); location.reload(); };
  }
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f && !inPanel(e.target)) readFile(f).then(t => { try { sessionStorage.setItem(STORE, t); } catch (x) {} params.delete('log'); params.set('src', 'file'); location.hash = keepParams({ at: null }); location.reload(); }, x => loader(esc(x.message || x))); });

  // a log sent to the leaderboard from a person's #bench run is gzipped and base64 encoded (bench-mode.js)
  async function unpack(text) {
    if (!text || !text.startsWith('gz64:')) return text;
    const bin = atob(text.slice(5)), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function getLog() {
    if (params.get('log')) {
      const r = await fetch(params.get('log'));
      if (!r.ok) throw new Error(`could not fetch the log (${r.status})`);
      const ct = r.headers.get('content-type') || '';
      if (ct.includes('application/json')) { const j = await r.json(); if (j && typeof j.log === 'string') return j.log; if (Array.isArray(j)) return j.map(o => JSON.stringify(o)).join('\n'); return JSON.stringify(j); }
      return r.text();
    }
    if (params.get('src') === 'file') { const t = sessionStorage.getItem(STORE); if (t) return t; }
    return null;
  }

  // ---------- reading a log ----------
  // calls: what the player sent at once (one tool, or the steps of one batch); each step is one logged line
  function parse(text) {
    const lines = text.trim().split('\n').map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
    const start = lines.find(l => l.type === 'start');
    if (!start) throw new Error('this is not a run log: it has no start line');
    if (start.recording === 'snapshots') return parseHuman(lines, start);
    const summary = lines.find(l => l.type === 'summary') || null;
    const calls = []; let notes = [];
    for (const l of lines) {
      if (l.type === 'note') { notes.push(l.text); continue; }
      if (l.type === 'report') { const c = calls[calls.length - 1], t = 'BUG REPORT: ' + l.title + (l.actual ? ' | happened: ' + l.actual : '') + (l.expected ? ' | expected: ' + l.expected : ''); if (c) c.notes.push(t); else notes.push(t); continue; }
      if (l.type !== 'action') continue;
      const key = l.call !== undefined ? 'c' + l.call : 'n' + l.n + (l.step ? '' : ':' + calls.length);
      let c = calls[calls.length - 1];
      if (!c || c.key !== key || !l.step || l.step === 1) { c = { key, i: calls.length, steps: [], notes, ms: 0 }; calls.push(c); notes = []; }
      c.steps.push(l);
      if (l.why) c.notes.push(l.why);
    }
    let m = 0;
    for (const c of calls) { const last = c.steps[c.steps.length - 1]; c.t = last.t; c.ms = last.milestones ?? m; c.gain = c.ms > m ? c.ms - m : 0; m = c.ms; c.ok = c.steps.every(s => s.ok); }
    const tail = notes; // notes after the last call
    // watching a run live: its last call may still be under way (a batch writes a line per step)
    if (liveMode && !summary && calls.length) calls.pop();
    return { start, summary, calls, tail, legacy: start.rng !== 2 };
  }

  // ---------- a person's run: snapshots a minute apart, played back a minute at a time ----------
  // calls here are the stretches between snapshots; their words list what changed in each
  function parseHuman(lines, start) {
    const snaps = [], path = [], events = [];
    for (const l of lines) {
      if (l.type === 'snap') snaps.push(l);
      else if (l.type === 'path') path.push(...l.p);
      else if (l.type === 'event') events.push(l);
    }
    if (!snaps.length || !snaps[0].full) throw new Error('this recording has no first snapshot');
    const name = {}; for (const k in BUILD) name[k] = (ITEMS[k] && ITEMS[k].name) || k;
    const count = s => { const c = {}; for (const o of Object.values(s.ents)) if (!(BUILD[o.type] && BUILD[o.type].k === 'rival') && !/^rival/.test(o.type)) c[o.type] = (c[o.type] || 0) + 1; return c; };
    const goalOf = s => s.goalId === 'done' ? GOALS.length : Math.max(0, GOALS.findIndex(g => g.id === s.goalId));
    // roll forward once, keeping a copy every 10 snapshots so a seek never rolls far
    let cur = JSON.parse(JSON.stringify(snaps[0].full)); const keep = [], info = [];
    for (let i = 0; i < snaps.length; i++) {
      if (i) KSNAP.apply(cur, snaps[i].d);
      if (i % 10 === 0) keep[i] = JSON.stringify(cur);
      info.push({ count: count(cur), goal: goalOf(cur), research: Object.keys((cur.tech && cur.tech.done) || {}).length });
    }
    const calls = [];
    for (let i = 0; i < snaps.length; i++) {
      const t0 = snaps[i].t, t1 = snaps[i + 1] ? snaps[i + 1].t : t0, a = info[i], b = info[i + 1] || a;
      const ch = [];
      for (const k of new Set([...Object.keys(a.count), ...Object.keys(b.count)])) { const d = (b.count[k] || 0) - (a.count[k] || 0); if (d) ch.push(`${d > 0 ? '+' : '−'}${Math.abs(d)} ${name[k] || k}`); }
      const ev = events.filter(e => e.t >= t0 && (e.t < t1 || (!snaps[i + 1] && e.t <= t0 + 1)));
      const text = [ch.length ? ch.slice(0, 6).join(', ') + (ch.length > 6 ? ' …' : '') : 'no building changes', ...ev.filter(e => e.kind === 'research').map(e => 'researched ' + e.text)].join(' · ');
      calls.push({ i, t0, t: t1, text, changes: ch, events: ev, ok: true, ms: b.goal, gain: Math.max(0, b.goal - a.goal), notes: [], steps: [] });
    }
    calls.pop(); // the last snapshot ends the run: no stretch after it
    return { start, summary: lines.find(l => l.type === 'summary') || null, calls, tail: [], human: true, snaps, keep, path, events };
  }
  function snapAt(i) {
    let j = i - (i % 10); const s = JSON.parse(run.keep[j]);
    for (j++; j <= i; j++) KSNAP.apply(s, run.snaps[j].d);
    return s;
  }
  let hT = 0, hK = -1;
  function hLoad(i) {
    RNG.sim(true);
    loadGame(KSNAP.toSave(snapAt(i)));
    for (const w of G.worlds) for (const L of w.layers) L.col = null;
    rebuildAll(); hK = i; hT = run.snaps[i].t; cur = i; last = i;
    G.events.length = 0; $('toasts') && ($('toasts').innerHTML = '');
  }
  // where the engineer was at game time t (the path is sampled about four times a second)
  function hPlace(t) {
    const P = run.path; if (!P.length) return;
    let lo = 0, hi = P.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m][0] <= t) lo = m; else hi = m - 1; }
    const a = P[lo], b = P[lo + 1], f = b && b[0] > a[0] && b[3] === a[3] && b[4] === a[4] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0;
    if ((a[4] || 'home') !== G.player.w) return; // another world: wait for the next snapshot
    G.player.x = (a[1] + ((b ? b[1] : a[1]) - a[1]) * f) / 10; G.player.y = (a[2] + ((b ? b[2] : a[2]) - a[2]) * f) / 10;
    if ((a[3] || 0) !== G.player.z && G.layers[-(a[3] || 0)]) { G.player.z = a[3] || 0; G.planet = G.layers[-G.player.z]; }
  }
  function humanFrame(dt) {
    const n = run.calls.length;
    if (target !== null) { hLoad(Math.min(target, run.snaps.length - 1)); target = null; render(); return; }
    if (!playing) return;
    const end = run.snaps[run.snaps.length - 1].t;
    hT = Math.min(end, hT + dt * (speed || 300));
    const next = run.snaps[hK + 1];
    if (next && hT >= next.t) { hLoad(hK + 1); render(); }
    else {
      // the factory runs on between snapshots (the person's own clicks come with the next one)
      const want = Math.min(600, Math.round((hT - G.time) * 60));
      RNG.sim(true); for (let i = 0; i < want && !G.lost; i++) { realTick(); if (i % 15 === 0) hPlace(G.time); }
      hPlace(G.time);
    }
    if (hK >= n) { playing = false; render(); }
  }

  // ---------- one tool step, as the harness ran it (bench/game.mjs call and wait) ----------
  const realTick = window.tick;
  window.tick = () => {}; // the frame loop paints only; the replay moves the clock
  let paced = true; const waiters = []; let credit = 0;
  const pace = ticks => paced ? new Promise(res => waiters.push({ ticks, res })) : null;
  const runTicks = n => { RNG.sim(true); for (let i = 0; i < n && !G.lost; i++) realTick(); };
  K.manualClock = ms => { const n = Math.max(1, Math.round(ms / 1000 * 60)); runTicks(n); return pace(n); };

  async function step(s) {
    RNG.sim(true);
    if (s.tool === 'kardashev_wait') {
      const secs = Math.max(1, Math.min(300, (s.input && s.input.seconds) | 0)), t0 = G.time, g0 = G.goal;
      let left = Math.round(secs * 60);
      // until (bench/game.mjs): the same early stop, checked after every tick so a replay ends where the run did
      const u = s.input && s.input.until && K.waitDone && K.WAIT_UNTIL.includes(s.input.until) ? s.input.until : null, u0 = u ? K.waitStart() : null;
      if (u) { RNG.sim(true); while (left > 0 && !G.lost) { let k = 0; const cap = paced ? Math.min(left, 20) : left; while (k < cap && !G.lost) { realTick(); k++; if (K.waitDone(u, u0)) { left = k; break; } } left -= k; const p = pace(k * (fastWaits ? 1 / 6 : 1)); if (p) await p; } }
      while (left > 0 && !G.lost) { const k = paced ? Math.min(left, 20) : left; runTicks(k); left -= k; const p = pace(k * (fastWaits ? 1 / 6 : 1)); if (p) await p; }
      const g = GOALS[G.goal];
      return { ok: true, waited: +(G.time - t0).toFixed(1), milestonesReached: GOALS.slice(g0, G.goal).map(x => x.name), nextMilestone: g ? { name: g.name, progress: g.check(G) } : null };
    }
    const t = K.tools.find(t => t.name === s.tool);
    if (!t) return { ok: false, error: 'unknown tool ' + s.tool };
    let r;
    try { r = await t.run(s.input || {}); } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
    if (r && r.entity) { const { entity, ...rest } = r; r = rest; }
    return r;
  }

  // ---------- the run ----------
  let run = null, cur = 0, busy = false, playing = false, speed = 5, fastWaits = true, target = null, drift = null, last = null, follow = true;
  // &live=1: the run is still being played (a gym or benchmark server serves its log): fetch it again
  // every two seconds and play the new calls as they come
  const liveMode = params.get('live') === '1';
  let liveText = '';
  async function liveFetch() {
    if (!liveMode || !run || run.summary) return;
    try {
      const text = await unpack(await getLog()); if (!text || text === liveText) return; liveText = text;
      const r = parse(text); if (r.calls.length < run.calls.length) return;
      run.calls = r.calls; run.summary = r.summary; run.tail = r.tail;
      const h = $('rpHead'); if (h) { panel.innerHTML = ''; } render();
    } catch (e) {}
  }
  const live = []; // results per call, as the replay got them
  const SPEEDS = [1, 2, 5, 10, 30, 100, 0]; // 0: as fast as it goes

  async function playCall() {
    const c = run.calls[cur], out = [];
    busy = true;
    for (const s of c.steps) {
      const t0 = G.time, r = await step(s);
      const ok = r ? r.ok !== false : true;
      out.push({ tool: s.tool, input: s.input, r, ok, dt: +(G.time - t0).toFixed(2) });
      if (!drift && (ok !== s.ok || Math.abs(G.time - s.t) > 0.15)) drift = { call: cur, tool: s.tool, logOk: s.ok, logErr: s.error, logT: s.t, ok, err: r && r.error, t: G.time };
    }
    // the harness's warnings scan ran on the wall clock while the player thought, once between calls
    RNG.sim(true); if (K.warnTick) K.warnTick();
    live[cur] = out; last = cur; cur++; busy = false;
    if (!paced) G.events.length = 0; // nobody watches the calls a seek skips: no flood of toasts after it (the game never reads them back)
  }

  // as fast as the machine allows, painting now and then: seeking, and the Max speed
  async function rush(to) {
    paced = false; for (const w of waiters.splice(0)) w.res();
    const t0 = performance.now();
    while (cur < to && cur < run.calls.length && performance.now() - t0 < 40) await playCall();
  }

  function seek(k, keepPlaying) {
    k = Math.max(0, Math.min(run.calls.length, k | 0));
    if (run.human) { target = k; if (!keepPlaying) playing = false; render(); return; }
    if (k < cur || (k === cur && busy)) { // the past cannot be undone in place: start the run again and play up to there
      location.hash = keepParams({ at: k, speed: speedLabel(), play: playing && keepPlaying ? 1 : null }); location.reload(); return;
    }
    target = k; if (!keepPlaying) playing = false;
    render();
  }
  const speedLabel = () => speed || 'max';

  let lastNow = performance.now(), dwell = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now;
    if (run && run.human) { humanFrame(dt); if (now - (loop.hud || 0) > 250) { loop.hud = now; renderLive(); } }
    else if (run) {
      if (target !== null) {
        if (busy && waiters.length) { paced = false; for (const w of waiters.splice(0)) w.res(); } // finish the call under way at once
        if (!busy) { busy = true; Promise.resolve().then(() => rush(target)).then(() => { busy = false; if (cur >= target || cur >= run.calls.length) { target = null; paced = true; $('toasts').innerHTML = ''; } render(); }); }
      } else if (playing) {
        if (!speed && busy && waiters.length) { paced = false; for (const w of waiters.splice(0)) w.res(); }
        if (!speed) { if (!busy) { busy = true; Promise.resolve().then(() => rush(run.calls.length)).then(() => { busy = false; paced = true; render(); }); } }
        else {
          credit += dt * 60 * speed;
          while (waiters.length && credit >= waiters[0].ticks) { credit -= waiters[0].ticks; waiters.shift().res(); }
          if (!waiters.length && !busy) {
            dwell -= dt;
            if (cur >= run.calls.length) { if (!liveMode || run.summary) { playing = false; render(); } }
            else if (dwell <= 0) { credit = Math.min(credit, 60 * speed * 0.25); dwell = 0.6 / Math.sqrt(speed); Promise.resolve().then(playCall).then(render); }
          }
          if (credit > 60 * speed) credit = 60 * speed;
        }
      }
      drawMark();
      if (now - (loop.hud || 0) > 250) { loop.hud = now; renderLive(); }
    }
    requestAnimationFrame(loop);
  }

  // ---------- a ring on the tile the current call is about ----------
  function drawMark() {
    const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
    if (mark.width !== Math.round(W * dpr)) { mark.width = Math.round(W * dpr); mark.height = Math.round(H * dpr); }
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0); mctx.clearRect(0, 0, W, H);
    const k = busy ? cur : last; if (k === null || k === undefined || !run.calls[k]) return;
    const steps = run.calls[k].steps, s = [...steps].reverse().find(s => s.input && Number.isFinite(s.input.x) && Number.isFinite(s.input.y));
    if (!s || (Number.isFinite(s.input.z) && s.input.z !== G.player.z) || typeof CW === 'undefined') return;
    const S = 32 * K.cam.zoom, ox = CW / 2 - K.cam.x * S, oy = CH / 2 - K.cam.y * S;
    const x = ox + (s.input.x + 0.5) * S, y = oy + (s.input.y + 0.5) * S, ok = live[k] ? live[k].every(o => o.ok) : s.ok;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 160);
    mctx.lineWidth = 2.5; mctx.strokeStyle = ok ? `rgba(232,194,114,${0.6 + 0.4 * pulse})` : `rgba(240,110,80,${0.6 + 0.4 * pulse})`;
    mctx.beginPath(); mctx.arc(x, y, S * (0.75 + 0.15 * pulse), 0, Math.PI * 2); mctx.stroke();
    mctx.setLineDash([4, 4]); mctx.lineWidth = 1.2; mctx.strokeStyle = 'rgba(241,230,207,.5)';
    const px = ox + G.player.x * S, py = oy + G.player.y * S; mctx.beginPath(); mctx.moveTo(px, py); mctx.lineTo(x, y); mctx.stroke(); mctx.setLineDash([]);
  }

  // ---------- words for calls ----------
  function says(s) {
    const i = s.input || {}, n = short(s.tool), at = Number.isFinite(i.x) ? ` ${i.x},${i.y}` : '';
    switch (n) {
      case 'walk': return `walk to${at}`;
      case 'mine': return `mine${at}${i.times ? ' ×' + i.times : ''}`;
      case 'place': return `place ${i.item || ''}${at}${i.dir ? ' ' + i.dir : ''}`;
      case 'place_line': return `place a line of ${i.item || ''}`;
      case 'craft': return `craft ${i.count ? i.count + ' ' : ''}${i.recipe || ''}`;
      case 'insert': return `put ${i.count ? i.count + ' ' : ''}${i.item || ''} in${at}`;
      case 'take': return `take from${at}`;
      case 'wait': return `wait ${i.seconds}s`;
      case 'research': return `research ${i.tech || i.id || ''}`;
      case 'pick_up': return `pick up${at}`;
      case 'inspect': return `inspect${at}`;
      case 'look': return `look${i.radius ? ' r' + i.radius : ''}`;
      case 'feed': return `feed ${i.item || ''}`;
      case 'collect': return 'collect outputs';
      case 'recipe': case 'set_recipe': return `set recipe ${i.recipe || ''}${at}`;
      case 'diplomacy': return `${i.action || 'talk'} · ${i.planet || ''}`;
      default: { const j = JSON.stringify(i); return n + (j && j !== '{}' ? ' ' + (j.length > 60 ? j.slice(0, 57) + '…' : j) : ''); }
    }
  }
  const callSays = c => c.text ? c.text : c.steps.length > 1 ? `batch of ${c.steps.length}: ${c.steps.slice(0, 3).map(says).join(' · ')}${c.steps.length > 3 ? ' …' : ''}` : says(c.steps[0]);
  function showResult(r) {
    if (r === undefined) return '';
    if (r && Array.isArray(r.map)) { const { map, ...rest } = r; return JSON.stringify(rest, null, 1) + '\n' + map.join('\n'); }
    const j = JSON.stringify(r, null, 1) || ''; return j.length > 4000 ? j.slice(0, 4000) + '\n…' : j;
  }

  // ---------- painting the panel ----------
  function render() {
    if (!run) return;
    const st = run.start, sm = run.summary, n = run.calls.length;
    if (!$('rpHead')) {
      panel.innerHTML = `<div class="sec" id="rpHead"></div>
        <div class="sec"><div class="row"><button id="rpBack" title="Previous call (←)">◀</button><button class="main" id="rpPlay" title="Play or pause (space)">Play</button><button id="rpNext" title="Next call (→)">▶</button>
          <select id="rpSpeed" title="Game seconds per second">${SPEEDS.map(s => `<option value="${s}">${s ? s + '×' : 'Max'}</option>`).join('')}</select>
          <label class="dim" title="Waits play six times faster than the chosen speed"><input type="checkbox" id="rpFast"> fast waits</label></div>
          <input type="range" id="rpBar" min="0" max="${n}" step="1"><div class="marks" id="rpMarks"></div>
          <div class="row dim" style="justify-content:space-between"><span id="rpPos"></span><span id="rpClock"></span></div><div id="rpDrift"></div></div>
        <div class="sec now" id="rpNow"></div>
        <div class="list" id="rpList"></div>`;
      $('rpPlay').onclick = () => { if (cur >= n) return; playing = !playing; target = null; render(); };
      $('rpNext').onclick = () => { playing = false; seek(cur + 1); };
      $('rpBack').onclick = () => { playing = false; seek(Math.max(0, cur - 1)); };
      $('rpSpeed').value = String(speed); $('rpSpeed').onchange = e => { speed = +e.target.value; render(); };
      if (run.human) $('rpFast').parentNode.style.display = 'none';
      $('rpFast').checked = fastWaits; $('rpFast').onchange = e => { fastWaits = e.target.checked; };
      $('rpBar').oninput = e => { $('rpPos').textContent = `call ${+e.target.value} of ${n}`; };
      $('rpBar').onchange = e => seek(+e.target.value, playing);
      const to = r => +r.dataset.c + (run.human ? 0 : 1); // an agent's call is seen once played; a person's minute from its start
      $('rpList').onclick = e => { const r = e.target.closest('[data-c]'); if (r) seek(to(r), playing); };
      $('rpMarks').onclick = e => { const r = e.target.closest('[data-c]'); if (r) seek(to(r), playing); };
      $('rpList').onscroll = () => { follow = false; clearTimeout(render.ft); render.ft = setTimeout(() => { follow = true; }, 6000); };
      const who = esc(st.player || 'unknown player'), kind = st.kind === 'human' ? 'person' : 'AI';
      const logged = sm ? `Logged score <b>${sm.score.toLocaleString('en-US')}</b> · ${sm.metrics.milestones} milestones · ${sm.metrics.research} research${sm.actions ? ` · ${sm.actions} actions` : ''} · ${fmtT(sm.metrics.gameSeconds)} game time` : 'No summary line: the run did not finish.';
      const rulesNote = st.config && !sameRules(st.config.rules) && st.scenario === 'steam-sprint' ? `<div class="warn">This run was played under older rules (v${st.config.rules || 1}); this game plays v${RULES}, so the replay may part from the run.</div>` : '';
      const rp = st.report, shotUrl = (() => { try { return rp ? sessionStorage.getItem(STORE + '-shot') : null; } catch (e) { return null; } })();
      const reportBox = rp ? `<div class="warn" style="margin-top:8px"><b>Bug report</b> · ${esc(rp.type || 'bug')} · at ${fmtT(rp.gameTime || 0)} of game time${rp.mark && rp.mark.x !== undefined ? ` · marked tile ${rp.mark.x},${rp.mark.y}` : ''}<div style="margin-top:4px;white-space:pre-wrap">${esc(rp.note || '')}</div>${rp.expected ? `<div class="dim" style="margin-top:4px">Expected: ${esc(rp.expected)}</div>` : ''}${shotUrl && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(shotUrl) ? `<img src="${shotUrl}" alt="The game as the player saw it" style="width:100%;margin-top:6px;border-radius:4px">` : ''}<div class="dim" style="margin-top:4px">The recording ends where the report was made: the last minute is the one to look at.</div></div>` : '';
      $('rpHead').innerHTML = `<div class="row" style="justify-content:space-between"><h2>Replay</h2><a class="dim" href="#replay" id="rpOther">Open another log</a></div>
        <div class="who">${who}</div><div class="dim">${esc(st.scenario)} · ${kind}${st.model ? ' · ' + esc(st.model) : ''}${st.effort ? ' · effort ' + esc(st.effort) : ''} · ${esc((st.at || '').slice(0, 10))}${st.gameVersion ? ' · game ' + esc(st.gameVersion.slice(0, 7)) : ''}</div>
        <div class="dim" style="margin-top:4px">${rp ? '' : logged}</div>${reportBox}${rulesNote}${gymId() ? `<div style="margin-top:6px"><b style="color:#e8c272">Gym</b> · ${esc(st.config.about || '')}<div id="rpGym" class="dim" style="margin-top:3px"></div></div>` : ''}${liveMode && !sm ? '<div class="dim" style="margin-top:4px">● live: new calls appear as the player makes them</div>' : ''}
        <div class="stats"><div><b id="rpMs">0</b><span>milestones</span></div><div><b id="rpRes">0</b><span>research</span></div><div><b id="rpAge">Steam</b><span>age</span></div><div><b id="rpScore">0</b><span>score</span></div></div>`;
      $('rpOther').onclick = e => { e.preventDefault(); sessionStorage.removeItem(STORE); location.hash = '#replay'; location.reload(); };
      $('rpMarks').innerHTML = run.calls.filter(c => c.gain).map(c => `<i data-c="${c.i}" style="left:${(c.i + 1) / n * 100}%" title="${esc(GOALS[c.ms - 1] ? GOALS[c.ms - 1].name : 'milestone ' + c.ms)} (call ${c.i + 1}, ${fmtT(c.t)})"></i>`).join('');
    }
    $('rpPlay').textContent = target !== null && !run.human ? 'Seeking…' : playing ? 'Pause' : cur >= n ? 'Ended' : 'Play';
    $('rpBar').value = String(target !== null ? target : cur);
    $('rpPos').textContent = run.human ? `minute ${Math.min(cur + 1, n)} of ${n}` : target !== null ? `seeking: call ${cur} of ${target}` : `call ${cur} of ${n}`;
    if (drift && !$('rpDrift').firstChild) {
      $('rpDrift').innerHTML = `<div class="warn">The replay parted from the run at call ${drift.call + 1} (${esc(short(drift.tool))}): the run got ${drift.logOk ? 'ok' : 'a failure'} at ${fmtT(drift.logT)}, the replay ${drift.ok ? 'ok' : esc('"' + (drift.err || 'failed') + '"')} at ${fmtT(drift.t)}. From there on it shows what these calls would do now, not the run itself${run.start.config && !sameRules(run.start.config.rules) ? ' (older rules)' : ' (the game may have changed since this run)'}.</div>`;
    }
    // the call just played (or the next one)
    const k = busy ? cur : last, c = run.calls[k ?? 0];
    if (run.human) {
      $('rpNow').innerHTML = c ? `<div class="dim">Minute ${k + 1} · ${fmtT(c.t0)} to ${fmtT(c.t)}</div>
        <div class="tool" style="margin-top:6px">${c.changes.length ? esc(c.changes.join(', ')) : 'No building changes'}</div>
        ${c.events.map(e => `<div class="${e.kind === 'milestone' ? 'ok' : ''}" style="margin-top:4px">${e.kind === 'milestone' ? '★ Milestone: ' : 'Researched: '}${esc(e.text)} <span class="dim">${fmtT(e.t)}</span></div>`).join('')}
        <p class="dim" style="margin:8px 0 0">A person's run is replayed from snapshots a minute apart: the factory runs on between them, and what they built appears with the next one.</p>` : '';
      renderList(); return;
    }
    if (c) {
      const res = live[k];
      const notes = c.notes.map(t => `<div class="note">${esc(t)}</div>`).join('');
      const steps = c.steps.map((s, j) => {
        const o = res && res[j], ok = o ? o.ok : null;
        const err = o ? (o.r && o.r.error) : null;
        return `<div style="margin-top:6px"><span class="tool">${esc(says(s))}</span> ${ok === null ? (busy && k === cur ? '<span class="dim">…</span>' : '') : ok ? '<span class="ok">✓</span>' : '<span class="err">✗</span>'}${o && o.dt ? ` <span class="dim">${o.dt}s</span>` : ''}
          ${err ? `<div class="err">${esc(err)}</div>` : ''}${o && c.steps.length === 1 ? `<pre>${esc(showResult(o.r))}</pre>` : ''}</div>`;
      }).join('');
      $('rpNow').innerHTML = `<div class="dim">Call ${k + 1}${c.steps.length > 1 ? ` · batch of ${c.steps.length}` : ''} · ends at ${fmtT(c.t)}</div>${notes}${steps}`;
    } else $('rpNow').innerHTML = `<div class="dim">Press Play to start the run.</div>`;
    renderList();
  }

  function renderList() {
    const L = $('rpList'); if (!L) return;
    const a = Math.max(0, cur - 30), b = Math.min(run.calls.length, cur + 40);
    let h = a > 0 ? `<div class="it dim"><span></span><span></span><span>… ${a} earlier calls</span></div>` : '';
    for (let i = a; i < b; i++) {
      const c = run.calls[i], res = live[i], ok = res ? res.every(o => o.ok) : c.ok, done = i < cur;
      for (const t of c.notes) h += `<div class="it nt" data-c="${i - 1}"><span></span><span></span><span>“${esc(t.length > 160 ? t.slice(0, 157) + '…' : t)}”</span></div>`;
      h += `<div class="it${i === (busy ? cur : last) ? ' cur' : ''}${done ? ' done' : ''}" data-c="${i}"><span class="n">#${i + 1}</span><span class="t">${fmtT(run.human ? c.t0 : c.t)}</span><span>${esc(callSays(c))}</span><span class="${ok ? 'ok' : 'err'}">${ok ? '✓' : '✗'}</span></div>`;
      if (c.gain) h += `<div class="it ms"><span></span><span class="t">${fmtT(c.t)}</span><span>★ ${esc(GOALS[c.ms - 1] ? GOALS[c.ms - 1].name : 'Milestone ' + c.ms)}</span></div>`;
    }
    if (b < run.calls.length) h += `<div class="it dim"><span></span><span></span><span>… ${run.calls.length - b} more calls</span></div>`;
    else for (const t of run.tail) h += `<div class="it nt"><span></span><span></span><span>“${esc(t)}”</span></div>`;
    L.innerHTML = h;
    if (follow) { const el = L.querySelector('.cur') || L.querySelector('.done:last-of-type'); if (el) el.scrollIntoView({ block: 'center' }); }
  }

  function renderLive() {
    if (!$('rpMs')) return;
    if (gymId() && window.GYM && $('rpGym')) { const g = GYM.check(); if (g) $('rpGym').innerHTML = g.passed ? `<span class="ok">Passed at ${fmtT(g.passedAt)}</span> · ${esc(g.detail)}` : esc(g.detail); }
    const kIndex = w => w > 0 ? (Math.log10(w) - 6) / 10 : null;
    const m = { milestones: G.goal, research: Object.keys(G.tech.done).length, launches: typeof launches === 'function' ? launches() : 0, kardashev: kIndex(Math.max(G.power.peak, G.power.smooth + (typeof sphereWatts === 'function' ? sphereWatts() : 0))) };
    $('rpMs').textContent = m.milestones; $('rpRes').textContent = m.research; $('rpAge').textContent = AGES[G.age].name.replace(/ Age$/, '');
    $('rpScore').textContent = score(m).toLocaleString('en-US');
    $('rpClock').textContent = `game time ${fmtT(G.time)}`;
  }

  function hotkey(e) {
    if (!run || !$('rpPlay')) return false;
    if (e.key === ' ') { $('rpPlay').click(); return true; }
    if (e.key === 'ArrowRight') { playing = false; seek(cur + 1); return true; }
    if (e.key === 'ArrowLeft') { playing = false; seek(Math.max(0, cur - 1)); return true; }
    return false;
  }

  const gymId = () => run && run.start && run.start.config && run.start.config.gym;
  const pickSpeed = d => { const v = params.get('speed'); return v === 'max' ? 0 : v && SPEEDS.includes(+v) ? +v : d; };
  // ---------- start ----------
  (async () => {
    let text;
    try { text = await unpack(await getLog()); } catch (e) { loader(esc(e.message || e)); return; }
    if (!text) { loader(); return; }
    try { run = parse(text); } catch (e) { loader(esc(e.message || e)); return; }
    if (run.human) {
      K.startGame(false); hLoad(0);
      speed = pickSpeed(10);
      render(); renderLive();
      const at = +params.get('at') || (run.start.report ? run.calls.length : 0); if (at > 0) target = Math.min(at, run.calls.length);
      playing = params.get('play') === '1';
      render(); requestAnimationFrame(loop); return;
    }
    const seed = (run.start.config && run.start.config.seed) || SEEDS[run.start.scenario];
    if (!seed) { loader('This log does not name its seed.'); run = null; return; }
    // logs from before the sound fix drew one game roll per sound (ui.js sfx): draw it again
    if (run.legacy) window.__sfxLegacy = true;
    // the same start as bench/game.mjs Game.start
    RNG.sim(true); RNG.seed(seed);
    K.startGame(false); newGame(seed);
    for (const w of G.worlds) for (const L of w.layers) L.col = null;
    rebuildAll(); K.cam.x = G.player.x; K.cam.y = G.player.y;
    // a gym run (bench/gym): the scenario's pockets, research and buildings, as the gym server set them up
    if (gymId() && window.GYM) { GYM.apply(gymId()); K.cam.x = G.player.x; K.cam.y = G.player.y; }
    if (liveMode) { liveText = text; setInterval(liveFetch, 2000); }
    speed = pickSpeed(5);
    render(); renderLive();
    const at = +params.get('at') || 0;
    if (at > 0) { target = Math.min(at, run.calls.length); playing = params.get('play') === '1'; }
    else if (params.get('play') === '1') playing = true;
    render();
    requestAnimationFrame(loop);
  })();
}
}
