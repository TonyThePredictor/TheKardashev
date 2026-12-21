// ============================================================
// Splits and feats.
//
// Splits: at every milestone the card shows the game time it took, your
// best time for it, and where it falls among the AI benchmark runs (a
// small histogram, as puzzle games show where a solution sits among all
// players). The weekly map keeps its own bests.
//
// Feats: side goals beside the milestone chain: output a minute, speed,
// restraint. They pay nothing and change no rules; they are there to
// aim at. Kept in this browser across games.
//
// People only: off in #bench, #gym, #replay and the demos. Loaded after
// returns.js (the weekly map) and splits-ai.js (the AI times).
// ============================================================
'use strict';
{
const K = window.KARDASHEV, PLUG = K.PLUG, ui = K.ui, esc = K.esc, $ = id => document.getElementById(id);
const plain = () => !/bench|gym|replay/.test(location.hash) && !ui.demo && !ui.gym;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
const AI = typeof AI_SPLITS === 'object' ? AI_SPLITS : {};

// ---------- splits ----------
// { best: {goal: s}, week: {id, best: {goal: s}}, runs: {seed: {goal: s}} }
const SP = load('kardashev-splits', { best: {}, week: null, runs: {} });
// the quick pace (play.js) is another race: its bests are kept apart, and the AI runs, which play the full-size game, are not compared
const quick = () => quickPace(), bests = () => quick() ? SP.quick || (SP.quick = {}) : SP.best;
const weekly = () => K.week && G.seed === K.week.seed;
function histSVG(times, me) {
  const W = 220, H = 40, lo = Math.log(Math.max(5, Math.min(times[0], me) * 0.8)), hi = Math.log(Math.max(times[times.length - 1], me) * 1.15), N = 16, bins = new Array(N).fill(0);
  const X = t => Math.max(1.5, Math.min(W - 1.5, (Math.log(t) - lo) / (hi - lo) * W));
  for (const t of times) bins[Math.min(N - 1, Math.max(0, Math.floor(X(t) / W * N)))]++;
  const top = Math.max(...bins), bw = W / N;
  return `<svg width="${W}" height="${H + 12}" viewBox="0 0 ${W} ${H + 12}" role="img" aria-label="AI times for this milestone, and yours" style="display:block;margin:6px auto 0">${bins.map((n, i) => n ? `<rect x="${(i * bw + 1).toFixed(1)}" y="${(H - n / top * (H - 4)).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${(n / top * (H - 4)).toFixed(1)}" rx="2" fill="rgba(201,151,63,.55)"/>` : '').join('')}
    <line x1="${X(me).toFixed(1)}" x2="${X(me).toFixed(1)}" y1="0" y2="${H}" stroke="#7fe0ff" stroke-width="3"/><text x="${Math.min(W - 18, Math.max(14, X(me))).toFixed(1)}" y="${H + 11}" fill="#7fe0ff" font-size="11" text-anchor="middle">you</text></svg>`;
}
function splitHTML(goal, t) {
  const best = weekly() && !quick() ? (SP.week && SP.week.best[goal.id]) : bests()[goal.id], ai = quick() ? [] : AI[goal.id] || [];
  let h = `<div class="split" style="margin-top:8px;font-size:14px;color:#e6d9bf"><b style="font-size:15px">${clock(t)}</b>`;
  if (best !== undefined) h += t <= best ? ` · <span style="color:#8fe08a">new best${best !== t ? ', ' + clock(best - t) + ' faster' : ''}</span>` : ` · best ${clock(best)}`;
  if (ai.length >= 3) { const slower = ai.filter(x => x > t).length; h += `<br><span>Faster than ${slower} of ${ai.length} AI runs</span>${histSVG(ai, t)}`; }
  return h + '</div>';
}
PLUG.ev.push(ev => {
  if (ev.type !== 'goal' || !plain()) return;
  const g = ev.goal, t = G.time, html = splitHTML(g, t);
  const run = SP.runs[G.seed] || (SP.runs[G.seed] = {}); if (run[g.id] === undefined) run[g.id] = t;
  const seeds = Object.keys(SP.runs); if (seeds.length > 20) delete SP.runs[seeds[0]];
  { const B = bests(); if (B[g.id] === undefined || t < B[g.id]) B[g.id] = t; }
  if (weekly() && !quick()) { if (!SP.week || SP.week.id !== K.week.id) SP.week = { id: K.week.id, best: {} }; if (SP.week.best[g.id] === undefined || t < SP.week.best[g.id]) SP.week.best[g.id] = t; }
  store('kardashev-splits', SP);
  setTimeout(() => { const m = $('moment'); if (m && !m.hidden && !m.querySelector('.split')) { const d = document.createElement('div'); d.innerHTML = html; const x = m.querySelector('.tx'); m.insertBefore(d.firstChild, x || null); } }, 0);
});

// ---------- feats ----------
const rate = (item) => { const r = flowTable('10m', null).rows.find(o => o.item === item); return r ? r.made : 0; };
const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const runT = id => (SP.runs[G.seed] || {})[id];
// per game: buildings lost to weather, cave-ins and raids (for Unbroken)
const RUN = load('kardashev-feat-run', { seed: null, lost: 0, burner: false });
const FEATS = [
  { id: 'plates30', name: 'Plate river', text: '30 iron plates a minute, over ten minutes', check: () => [rate('iron-plate'), 30] },
  { id: 'plates150', name: 'Iron tide', text: '150 iron plates a minute', check: () => [rate('iron-plate'), 150] },
  { id: 'gears60', name: 'Clockwork', text: '60 iron gears a minute', check: () => [rate('iron-gear'), 60] },
  { id: 'circ20', name: 'Wired', text: '20 electronic circuits a minute', check: () => [rate('circuit'), 20] },
  { id: 'circ100', name: 'Copper brain', text: '100 electronic circuits a minute', check: () => [rate('circuit'), 100] },
  { id: 'burner', name: 'Before the wire', text: 'Smelt 500 iron plates before any electricity runs', check: () => [RUN.burner ? 500 : G.power.peak > 0 ? 0 : Math.min(500, (G.stats.smelted || {})['iron-plate'] || 0), 500] },
  { id: 'steam25', name: 'Full steam', text: 'Steam power within 25 minutes of play', check: () => [runT('steam') !== undefined && runT('steam') <= 1500 ? 1 : 0, 1] },
  { id: 'lab45', name: 'Quick study', text: 'Science! within 45 minutes of play', check: () => [runT('lab') !== undefined && runT('lab') <= 2700 ? 1 : 0, 1] },
  { id: 'mw2h', name: 'Megawatt hour', text: 'One megawatt within 2 hours of play', check: () => [runT('mw') !== undefined && runT('mw') <= 7200 ? 1 : 0, 1] },
  { id: 'clean', name: 'Clean hands', text: 'Reach Science! having crafted fewer than 300 things by hand', check: () => [runT('lab') !== undefined && sum(G.stats.crafted) < 300 ? 1 : 0, 1] },
  { id: 'belts1k', name: 'Long haul', text: 'Lay 1,000 belts', check: () => [(G.stats.built || {}).belt || 0, 1000] },
  { id: 'deep3', name: 'Deep delver', text: 'Dig down to depth 3', check: () => [G.stats.deepest || 0, 3] },
  { id: 'unbroken', name: 'Unbroken', text: 'Reach the Industrial Age without losing a building to weather, cave-ins or raids', check: () => [G.age >= 1 && !RUN.lost ? 1 : 0, 1] },
  { id: 'friends', name: 'Good neighbours', text: 'Sign a pact with another people', check: () => [Object.values(G.rivals || {}).some(r => r.treaty) ? 1 : 0, 1] },
  { id: 'space', name: 'Up and out', text: 'Reach the Space Age', check: () => [G.age >= 3 ? 1 : 0, 1] },
];
const GOT = load('kardashev-feats', {});
let featT = 0;
PLUG.frame.push(dt => {
  if (!plain()) return;
  if (RUN.seed !== G.seed) { RUN.seed = G.seed; RUN.lost = 0; RUN.burner = false; store('kardashev-feat-run', RUN); }
  featT += dt; if (featT < 3) return; featT = 0;
  if (!RUN.burner && G.power.peak === 0 && ((G.stats.smelted || {})['iron-plate'] || 0) >= 500) { RUN.burner = true; store('kardashev-feat-run', RUN); }
  const now = [];
  for (const f of FEATS) {
    if (GOT[f.id]) continue;
    let c, t; try { [c, t] = f.check(); } catch (e) { continue; }
    if (c >= t) { GOT[f.id] = { at: Date.now(), t: G.time }; now.push(f); }
  }
  // several at once (an old save, a new browser) make one toast
  if (now.length) { store('kardashev-feats', GOT); K.toast(now.length > 1 ? `<b>${now.length} feats</b> ${now.map(f => esc(f.name)).join(', ')}.` : `<b>Feat: ${esc(now[0].name)}</b> ${esc(now[0].text)}.`, 5000, true); K.sfx('research'); }
});
PLUG.ev.push(ev => {
  if (!plain()) return;
  const hit = ev.type === 'stormhit' || ev.type === 'sinkhole' || ev.type === 'meltdown' || (ev.type === 'cavein' && ev.lost > 0) || (ev.type === 'warhit' && !ev.rival);
  if (hit) { RUN.lost++; store('kardashev-feat-run', RUN); }
});
PLUG.menu.push(() => plain() ? `<button class="btn" data-act="feats">Feats ${Object.keys(GOT).length}/${FEATS.length}</button><button class="btn" data-act="splits">Best times</button>` : '');
PLUG.wins.feats = () => ({ title: 'Feats', html: `<p class="dtl" style="margin:0 0 10px;color:#d4c6aa">Side goals beside the milestones. They pay nothing: they are there to aim at. Kept in this browser across games.</p>${FEATS.map(f => {
  let c = 0, t = 1; try { [c, t] = f.check(); } catch (e) {}
  const got = GOT[f.id], p = got ? 1 : Math.max(0, Math.min(1, c / t));
  return `<div class="fact" style="${got ? '' : 'background:rgba(255,255,255,.03);border-color:rgba(201,151,63,.35)'}"><div style="font:700 20px/1 var(--fc);color:${got ? 'var(--brass2)' : 'var(--mute)'};text-align:center">${got ? '✓' : Math.round(p * 100) + '%'}</div><div><b>${esc(f.name)}</b><small>${esc(f.text)}${got ? ' · done ' + esc(new Date(got.at).toLocaleDateString()) : ''}</small></div></div>`; }).join('')}` });
PLUG.wins.splits = () => {
  const wk = SP.week && K.week && SP.week.id === K.week.id ? SP.week.best : {};
  const B = bests(), rows = GOALS.filter(g => B[g.id] !== undefined || AI[g.id]).map(g => { const ai = AI[g.id] || [], b = B[g.id];
    return `<tr><td>${esc(g.name)}</td><td>${b !== undefined ? clock(b) : ''}</td><td>${wk[g.id] !== undefined ? clock(wk[g.id]) : ''}</td><td>${ai.length ? clock(ai[Math.floor(ai.length / 2)]) : ''}</td></tr>`; }).join('');
  return { title: 'Best times', html: `<p class="dtl" style="margin:0 0 10px;color:#d4c6aa">Game time to each milestone. Weekly map ${esc(K.week ? K.week.id : '')} is the same map for every player this week. AI median: the middle time of ${Object.values(AI).reduce((a, b) => Math.max(a, b.length), 0)} benchmark runs by AI agents on the benchmark map.</p><div style="overflow-x:auto"><table class="ftab"><thead><tr><th>Milestone</th><th>Your best</th><th>This week</th><th>AI median</th></tr></thead><tbody>${rows}</tbody></table></div>` };
};
PLUG.acts.push(a => { if (a === 'feats' || a === 'splits') { K.openWin(a); return true; } return false; });
K.feats = { FEATS, GOT, SP };
}
