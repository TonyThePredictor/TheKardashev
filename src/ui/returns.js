// ============================================================
// Coming back: the shift report, save slots and the weekly map.
//
// Shift report: Continue after time away shows what the factory made
// meanwhile, at half the pace of its last ten minutes (net output of
// every item it was piling up), for up to 8 hours. The goods wait in a
// shift crate and go straight to the pockets; what does not fit waits in
// the crate (Menu). The card
// also names the one thing that had stopped (the worst group of stuck
// machines, with a Show button) and the next milestone. A break under 15
// minutes gets no card: the goods go straight to the pockets. Nothing
// is ever lost while away: no storms, raids or breakdowns are played
// out, and a player who never comes back loses nothing.
//
// Saves: three slots beside the autosave, a save code to copy and paste,
// and a save file to download and open.
//
// Weekly map: one seed for everyone each week (the same map for every
// player); splits.js keeps its best times.
//
// People only: off in #bench, #gym, #replay and the demos. Loaded after ui.js.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, PLUG = K.PLUG, ui = K.ui, esc = K.esc, img = K.img, nm = K.name, $ = id => document.getElementById(id);
const plain = () => !/bench|gym|replay/.test(location.hash) && !ui.demo && !ui.gym;
const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } };
const AWAY = { pace: 0.5, capH: 8, minS: 120 };
const fmtDur = s => { const m = Math.max(1, Math.round(s / 60)), h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };

// ---------- the clock of the autosave ----------
setInterval(() => { if (ui.started && plain()) put('kardashev-save-at', String(Date.now())); }, 5000);
// a tab left in the background is time away too: the game stops while it is hidden
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (!ui.started || !plain()) return;
  if (document.hidden) { hiddenAt = Date.now(); put('kardashev-save-at', String(hiddenAt)); return; }
  const secs = hiddenAt ? (Date.now() - hiddenAt) / 1000 : 0; hiddenAt = 0; put('kardashev-save-at', String(Date.now()));
  if (secs >= AWAY.minS) setTimeout(() => awayReport(secs), 400);
});

// ---------- shift crate ----------
// {seed, items: {item: n}} kept beside the save; a new game (another seed) empties it
function crate() { try { const c = JSON.parse(get('kardashev-crate') || 'null'); return c && c.seed === G.seed ? c : { seed: G.seed, items: {} }; } catch (e) { return { seed: G.seed, items: {} }; } }
const saveCrate = c => put('kardashev-crate', JSON.stringify(c));
const crateN = c => Object.values(c.items).reduce((a, b) => a + b, 0);
// move what fits into the pockets
function takeCrate() {
  const c = crate(); let moved = 0;
  for (const k of Object.keys(c.items)) {
    let n = c.items[k];
    while (n > 0) { const s = Math.min(n, ITEMS[k].stack); if (!roomFor({ [k]: s })) break; invAdd(G.inv, k, s); n -= s; moved += s; }
    // a part stack that fits
    if (n > 0) { let lo = 0, hi = Math.min(n, ITEMS[k].stack); while (lo < hi) { const m = (lo + hi + 1) >> 1; if (roomFor({ [k]: m })) lo = m; else hi = m - 1; } if (lo) { invAdd(G.inv, k, lo); n -= lo; moved += lo; } }
    if (n > 0) c.items[k] = n; else delete c.items[k];
  }
  saveCrate(c); return { moved, left: crateN(c) };
}
// what the factory piled up a minute over its last ten minutes of play, items only
function pileRates() {
  const t = flowTable('10m', null); if (t.minutes < 1) return [];
  return t.rows.filter(r => !r.fluid && ITEMS[r.item] && r.made - r.used > 0.05).map(r => ({ item: r.item, per: r.made - r.used })).sort((a, b) => b.per - a.per);
}
// what stopped: machines that were stuck on two looks a second apart (a furnace between two loads of coal is not
// stuck), grouped by type and cause, worst cause first. Only what needs the player: machines waiting for input or
// with a full output are a busy factory finding its balance, not a stop. Read only.
const STUCK = [['nofuel', 'no fuel'], ['nopower', 'no power'], ['lowpower', 'no power'], ['depleted', 'ore ran out']];
function stuckNow() {
  const m = new Map(); for (const L of curWorld().layers) for (const e of L.ents.values()) if (e.k !== 'rival' && STUCK.some(s => s[0] === e.status)) m.set(e.id, e.status);
  return m;
}
function stuckGroup(before) {
  const now = stuckNow(), groups = {}, p = G.player;
  for (const L of curWorld().layers) for (const e of L.ents.values()) {
    const st = now.get(e.id); if (!st || before.get(e.id) !== st) continue;
    const r = STUCK.findIndex(s => s[0] === st), k = r + ':' + e.type, g = groups[k] || (groups[k] = { r, why: STUCK[r][1], type: e.type, n: 0, d: Infinity });
    g.n++; const cx = e.x + (e.w || 1) / 2, cy = e.y + (e.h || 1) / 2, d = Math.hypot(cx - p.x, cy - p.y) + ((L.z || 0) !== (p.z || 0) ? 1e5 : 0);
    if (d < g.d) { g.d = d; g.x = cx; g.y = cy; g.same = (L.z || 0) === (p.z || 0); }
  }
  return Object.values(groups).sort((a, b) => a.r - b.r || b.n - a.n)[0] || null;
}
const plural = (n, t) => { const s = nm(t).toLowerCase(); return n > 1 ? `${n} ${s}${/s$/.test(s) ? '' : 's'}` : `1 ${s}`; };
const crateLine = r => !r.moved ? `Pockets full: ${r.left.toLocaleString()} items wait in the shift crate (Menu).`
  : `+${r.moved.toLocaleString()} items to your pockets.${r.left ? ` ${r.left.toLocaleString()} wait in the shift crate (Menu).` : ''}`;
const SHORT_S = 15 * 60; // a short break: no card, the goods go straight to the pockets
function awayReport(secs) {
  const before = stuckNow();
  setTimeout(() => showReport(secs, before), 1000);
}
function showReport(secs, before) {
  const mins = Math.min(secs, AWAY.capH * 3600) / 60, got = {};
  for (const r of pileRates()) { const n = Math.min(Math.floor(r.per * mins * AWAY.pace), ITEMS[r.item].stack * 20); if (n > 0) got[r.item] = n; }
  const c = crate(); for (const k in got) c.items[k] = (c.items[k] || 0) + got[k]; saveCrate(c);
  const keys = Object.keys(got).sort((a, b) => got[b] - got[a]);
  // the goods go straight to the pockets; what does not fit waits in the crate (Menu)
  const r = keys.length ? takeCrate() : { moved: 0, left: 0 };
  if (secs < SHORT_S) {
    if (keys.length) K.toast(`<b>Back after ${fmtDur(secs)}</b> ${crateLine(r)}`, 4000);
    return;
  }
  const small = matchMedia('(max-width:700px),(max-height:500px)').matches, show = small ? 4 : 6;
  const stuck = stuckGroup(before), goal = GOALS[G.goal];
  const list = keys.slice(0, show).map(k => `<span title="${esc(nm(k))}">${img(k, small ? 24 : 28)}${got[k].toLocaleString()}${small ? '' : ` ${esc(nm(k))}`}</span>`).join('');
  const lines = [
    stuck ? `<li class="bad"><i>Stopped</i><span>${esc(plural(stuck.n, stuck.type))}: ${esc(stuck.why)}</span>${stuck.same ? ' <button class="btn sm" id="mStuck">Show</button>' : ''}</li>` : '',
    goal ? `<li><i>Next</i><span>${esc(goal.name)}</span></li>` : '',
  ].join('');
  K.moment('goal shift', `<small>Away ${fmtDur(secs)}${secs > AWAY.capH * 3600 ? ' (8 h counted)' : ''}</small><b>Welcome back</b>${keys.length
    ? `<p>Made while you were away:</p><div class="rw">${list}</div>${keys.length > show ? `<p class="mk">+${keys.length - show} more kinds</p>` : ''}<p class="mk">${!r.left ? 'Added to your pockets.' : r.moved ? `Your pockets filled up: ${r.left.toLocaleString()} items wait in the shift crate (Menu).` : 'Your pockets are full: it all waits in the shift crate (Menu).'}</p>`
    : '<p>Nothing was filling a chest, so nothing was made.</p>'}${lines ? `<ul class="away">${lines}</ul>` : ''}`, 20000);
  const m = $('moment'), close = () => { m.hidden = true; document.removeEventListener('keydown', esck, true); };
  const esck = e => { if (e.key === 'Escape' && !m.hidden && m.classList.contains('shift')) { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', esck, true);
  const s = $('mStuck');
  if (r.moved) K.sfx('pick');
  if (s) s.onclick = () => { close(); ui.pan = { x: stuck.x, y: stuck.y, until: performance.now() + 4000 }; };
}
PLUG.start.push(loaded => {
  if (!plain()) return;
  if (!loaded) { put('kardashev-crate', null); put('kardashev-save-at', String(Date.now())); return; }
  const at = +get('kardashev-save-at') || 0, secs = at ? (Date.now() - at) / 1000 : 0;
  put('kardashev-save-at', String(Date.now()));
  if (secs >= AWAY.minS) setTimeout(() => awayReport(secs), 600);
});

// ---------- save slots, codes and files ----------
const SLOTS = [1, 2, 3], slotKey = i => 'kardashev-slot-' + i;
const AGE_NAME = a => (AGES[a] || AGES[0]).name;
function meta(d) { const g = d.goalId === 'done' ? GOALS.length : Math.max(0, GOALS.findIndex(x => x.id === d.goalId)); return `${AGE_NAME(d.age || 0)} · milestone ${g + 1} of ${GOALS.length} · ${fmtDur(d.time || 0)} played`; }
const slotData = raw => { try { return JSON.parse(unpackSave(raw) || 'null'); } catch (e) { return null; } };
// a slot's line in the window: {at, text}, read again only when the slot has changed
const slotSeen = {};
function slotInfo(i) { const raw = get(slotKey(i)); if (!raw) return null;
  if (!slotSeen[i] || slotSeen[i].raw !== raw) { const s = slotData(raw); slotSeen[i] = { raw, info: s && s.d ? { at: s.at, text: meta(s.d) } : null }; }
  return slotSeen[i].info; }
const putSlot = (i, d) => put(slotKey(i), packSave(JSON.stringify({ at: Date.now(), d })));
function loadData(d, msg) {
  if (!d || ![1, 2, 3].includes(d.v)) { setMsg(msg || 'That is not a save of this game.'); return false; }
  if (!put('kardashev-save', packSave(JSON.stringify(d)))) { setMsg('This browser would not store it.'); return false; }
  put('kardashev-crate', null); put('kardashev-save-at', String(Date.now()));
  K.closeWin(); K.startGame(true); K.toast('<b>Save loaded</b>', 2500); return true;
}
let lastMsg = '', code = '';
const setMsg = m => { lastMsg = m; const e = $('svmsg'); if (e) e.textContent = m; };
// save code: "KDSAVE1." + base64 of gzip(JSON), or "KDSAVE0." + base64 of the JSON where the browser has no gzip
async function toCode(d) {
  const json = JSON.stringify(d);
  if (typeof CompressionStream === 'function') {
    const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return 'KDSAVE1.' + btoa(s);
  }
  return 'KDSAVE0.' + btoa(unescape(encodeURIComponent(json)));
}
async function fromCode(str) {
  str = String(str || '').trim().replace(/\s+/g, '');
  if (str.startsWith('{')) return JSON.parse(str);
  if (str.startsWith('KDSAVE0.')) return JSON.parse(decodeURIComponent(escape(atob(str.slice(8)))));
  if (!str.startsWith('KDSAVE1.')) throw new Error('A save code starts with KDSAVE1.');
  const bin = atob(str.slice(8)), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot open packed save codes.');
  return JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
PLUG.menu.push(() => { const n = plain() ? crateN(crate()) : 0; return `<button class="btn" data-act="saves">Saves</button>${n ? `<button class="btn" data-act="crate">Shift crate (${n.toLocaleString()})</button>` : ''}`; });
PLUG.wins.saves = () => {
  const rows = SLOTS.map(i => { const s = slotInfo(i);
    return `<div class="bprow"><div class="bpinfo"><b>Slot ${i}</b><span>${s ? esc(s.text) + ' · saved ' + esc(new Date(s.at).toLocaleString()) : 'Empty'}</span></div><div class="bpbtns"><button class="btn" data-act="sv:save:${i}">Save here</button>${s ? `<button class="btn primary" data-act="sv:load:${i}">Load</button><button class="btn" data-act="sv:del:${i}">Clear</button>` : ''}</div></div>`; }).join('');
  return { title: 'Saves', html: `<p class="dtl" style="margin:0 0 10px;color:#d4c6aa">The game autosaves every 20 seconds. Slots keep other moments to go back to. A save code or file moves a factory to another browser or device.</p>${rows}
    <h4 style="margin-top:14px">Move a save</h4><div class="confirm"><button class="btn" data-act="sv:code">Copy save code</button><button class="btn" data-act="sv:file">Download save file</button><label class="btn" style="cursor:pointer">Open save file<input id="svFile" type="file" accept=".json,.txt,application/json" hidden></label></div>
    ${code ? `<textarea id="svOut" class="bpstr" rows="2" readonly>${esc(code)}</textarea>` : ''}
    <h4 style="margin-top:12px">Load a save code</h4><textarea id="svIn" class="bpstr" rows="2" placeholder="KDSAVE1.…" autocomplete="off" spellcheck="false"></textarea>
    <div class="confirm" style="margin-top:6px"><button class="btn" data-act="sv:in">Load this code</button><span id="svmsg" style="color:var(--mute);font-size:13px">${esc(lastMsg)}</span></div>` };
};
PLUG.wins.crate = () => { const c = crate(), ks = Object.keys(c.items);
  return { title: 'Shift crate', html: ks.length ? `<p class="dtl" style="margin:0 0 10px;color:#d4c6aa">What your factory made while you were away.</p><div class="uns">${ks.map(k => `<span class="un">${img(k, 22)} ${c.items[k].toLocaleString()} ${esc(nm(k))}</span>`).join('')}</div><div class="confirm"><button class="btn primary" data-act="sv:take">Take what fits</button></div>` : '<p>The crate is empty.</p>' }; };
PLUG.acts.push(a => {
  if (a === 'saves') { code = ''; lastMsg = ''; K.openWin('saves'); return true; }
  if (a === 'crate') { K.openWin('crate'); return true; }
  if (!a.startsWith('sv:')) return false;
  const [, act, i] = a.split(':');
  if (act === 'save') { saveGame(); setMsg(putSlot(i, saveData()) ? `Saved to slot ${i}.` : 'This browser would not store it: it may be full.'); K.sfx('place'); }
  else if (act === 'load') { const s = slotData(get(slotKey(i))); if (s) loadData(s.d); return true; }
  else if (act === 'del') { put(slotKey(i), null); setMsg(`Slot ${i} cleared.`); }
  else if (act === 'take') { const r = takeCrate(); K.toast(`<b>Shift crate</b> ${crateLine(r)}`, 4000); K.sfx('pick'); }
  else if (act === 'code') { saveGame(); toCode(saveData()).then(s => { code = s; let ok = false; try { if (navigator.clipboard) { navigator.clipboard.writeText(s).catch(() => {}); ok = true; } } catch (e) {} lastMsg = ok ? `Copied: ${Math.round(s.length / 1024)} KB of text. Paste it into "Load a save code" on another device.` : 'Select the code below and copy it.'; K.renderWin(true); const o = $('svOut'); if (o) { o.focus(); o.select(); } }); return true; }
  else if (act === 'file') { saveGame(); const blob = new Blob([JSON.stringify(saveData())], { type: 'application/json' }), u = URL.createObjectURL(blob), el = document.createElement('a');
    el.href = u; el.download = `kardashev-${AGE_NAME(G.age).toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); setMsg('Downloaded.'); }
  else if (act === 'in') { const v = $('svIn') ? $('svIn').value : ''; fromCode(v).then(d => loadData(d)).catch(err => setMsg(err.message || 'That code is damaged: copy all of it.')); return true; }
  K.renderWin(true); return true;
});
document.addEventListener('change', ev => {
  if (!ev.target || ev.target.id !== 'svFile' || !ev.target.files[0]) return;
  ev.target.files[0].text().then(t => fromCode(t)).then(d => loadData(d)).catch(() => setMsg('That file is not a save of this game.'));
});

// ---------- the weekly map ----------
// weeks start on Monday, UTC; the seed is the same everywhere for the whole week
function weekOf(ms = Date.now()) {
  const d = new Date(ms), day = (d.getUTCDay() + 6) % 7, mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
  const th = new Date(mon + 3 * 864e5), y = th.getUTCFullYear(), wk = Math.ceil(((th - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return { id: `${y}-W${String(wk).padStart(2, '0')}`, mon };
}
function weekSeed(id) { let h = 2166136261; for (const c of 'kardashev-weekly-' + id) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return (h % 999999937) + 1; }
const week = weekOf(), WEEK = { id: week.id, seed: weekSeed(week.id), ends: week.mon + 7 * 864e5 };
K.week = WEEK;
const acts = document.querySelector('#intro .acts');
if (acts && !/bench|gym|replay/.test(location.hash)) {
  const b = document.createElement('button'); b.className = 'btn'; b.id = 'bWeek'; b.textContent = 'Weekly map'; b.title = `Map ${WEEK.id}: the same for every player this week. Your best times are kept.`;
  acts.appendChild(b);
  const ask = document.createElement('div'); ask.id = 'weekAsk'; ask.hidden = true; ask.className = 'confirm'; ask.style.marginTop = '10px'; acts.after(ask);
  // a new map takes the place of the autosave: with a saved game, ask first and offer to keep it in a slot
  const askFirst = (what, start) => {
    if (!get('kardashev-save')) return start();
    ask.hidden = false;
    const free = SLOTS.find(i => !get(slotKey(i)));
    ask.innerHTML = `<span id="wkSay">${what} replaces your saved game.${free ? '' : ' All three save slots are full. To keep this game, continue it and clear a slot first.'}</span>${free ? '<button class="btn primary" id="wkSlot">Keep my game in a free slot, then start</button>' : ''}<button class="btn" id="wkGo">Start anyway</button><button class="btn" id="wkNo">Cancel</button>`;
    $('wkNo').onclick = () => { ask.hidden = true; };
    $('wkGo').onclick = start;
    if (free) $('wkSlot').onclick = () => {
      let d = null; try { d = JSON.parse(unpackSave(get('kardashev-save'))); } catch (e) { /* damaged */ }
      if (d && putSlot(free, d)) start(); else $('wkSay').textContent = 'Your game could not be copied to a slot, so nothing was started.';
    };
  };
  b.onclick = () => askFirst('The weekly map', () => { K.sfx('place'); K.startGame(false, WEEK.seed); K.toast(`<b>Weekly map ${esc(WEEK.id)}</b> Same map for everyone until Monday.`, 6000); });
  $('bStart').onclick = () => askFirst('A new game', () => { K.sfx('place'); K.startGame(false); });
}
}
