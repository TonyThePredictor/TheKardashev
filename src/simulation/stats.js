// ============================================================
// Production statistics and blueprint strings.
//
// Every machine, hand craft and mining stroke reports what it made and
// what it used up, per planet (or platform). The numbers land in
// 5-second buckets, which roll up into three histories of 120 points:
// the last 10 minutes, hour and 10 hours of game time.
//
// Blueprint strings: a blueprint written as one line of text that can be
// copied, pasted into another game, or handed to an agent.
// ============================================================
'use strict';

// ---------- production ----------
const FLOW_RES = [
  { id: '10m', name: '10 minutes', sec: 5, n: 120 },
  { id: '1h', name: '1 hour', sec: 30, n: 120 },
  { id: '10h', name: '10 hours', sec: 300, n: 120 },
];
// G.flow: { t: start of the open 5 s bucket, cur: {world: {p: {}, c: {}}}, r: [res0, res1, res2] }
// res = { acc, k, b: [bucket...] }, a bucket = {world: {p: {item: n}, c: {item: n}}}
function newFlow() { return { t: 0, cur: {}, r: FLOW_RES.map(() => ({ acc: {}, k: 0, b: [] })) }; }
// the world being ticked, or (hand work, crafting) the engineer's
function flowWorld() { return typeof CLIMATE_W !== 'undefined' && CLIMATE_W ? CLIMATE_W.id : (G.player && G.player.w) || 'home'; }
function flowAdd(side, item, n, wid) {
  if (!item || !(n > 0) || !G.flow) return;
  const w = wid || flowWorld(), c = G.flow.cur[w] || (G.flow.cur[w] = { p: {}, c: {} }), m = c[side];
  m[item] = (m[item] || 0) + n;
  if (!wid && CLIMATE_W && CLIMATE_W.led) ledAdd(CLIMATE_W, side, item, n); // the books of a far world (farworlds.js)
}
const flowMade = (item, n = 1, wid) => flowAdd('p', item, n, wid);
const flowUsed = (item, n = 1, wid) => flowAdd('c', item, n, wid);
function flowUsedAll(map, times = 1, wid) { for (const k in map || {}) flowUsed(k, map[k] * times, wid); }
function mergeBucket(into, b) {
  for (const w in b) { const t = into[w] || (into[w] = { p: {}, c: {} });
    for (const s of ['p', 'c']) for (const k in b[w][s]) t[s][k] = (t[s][k] || 0) + b[w][s][k]; }
}
// round fluid trickles so saves stay small
function tidyBucket(b) { for (const w in b) for (const s of ['p', 'c']) for (const k in b[w][s]) { const v = b[w][s][k]; b[w][s][k] = v >= 100 ? Math.round(v) : Math.round(v * 100) / 100; if (!b[w][s][k]) delete b[w][s][k]; } return b; }
// called every tick: closes the 5 s bucket when its time is up
function tickFlow() {
  const F = G.flow || (G.flow = newFlow());
  if (G.time - F.t < FLOW_RES[0].sec) return;
  const b = tidyBucket(F.cur); F.cur = {}; F.t = G.time - ((G.time - F.t) % FLOW_RES[0].sec);
  FLOW_RES.forEach((R, i) => {
    const r = F.r[i]; mergeBucket(r.acc, b);
    if (++r.k >= R.sec / FLOW_RES[0].sec) { r.b.push(tidyBucket(r.acc)); if (r.b.length > R.n) r.b.shift(); r.acc = {}; r.k = 0; }
  });
}
// the history of one resolution, as [{p, c}] per bucket for one world or all of them (null)
function flowSeries(res, wid) {
  const i = Math.max(0, FLOW_RES.findIndex(R => R.id === res)), F = G.flow || newFlow();
  return F.r[i].b.map(b => { const o = { p: {}, c: {} }; for (const w in b) if (!wid || w === wid) for (const s of ['p', 'c']) for (const k in b[w][s]) o[s][k] = (o[s][k] || 0) + b[w][s][k]; return o; });
}
// per-minute rates over a resolution's whole window: [{item, made, used}] sorted by made
function flowTable(res, wid) {
  const R = FLOW_RES.find(r => r.id === res) || FLOW_RES[0], s = flowSeries(R.id, wid), mins = Math.max(1, s.length) * R.sec / 60, t = {};
  for (const b of s) for (const side of ['p', 'c']) for (const k in b[side]) { const o = t[k] || (t[k] = { item: k, made: 0, used: 0 }); o[side === 'p' ? 'made' : 'used'] += b[side][k]; }
  const rows = Object.values(t).map(o => ({ item: o.item, made: o.made / mins, used: o.used / mins, total: o.made, fluid: o.item.startsWith('fl-') }));
  return { res: R.id, minutes: +(s.length * R.sec / 60).toFixed(2), rows: rows.sort((a, b) => a.fluid - b.fluid || b.made - a.made || b.used - a.used) };
}
// worlds that have any history, for the planet picker
function flowWorlds() {
  const seen = new Set(); const F = G.flow || newFlow();
  for (const r of F.r) for (const b of r.b) for (const w in b) seen.add(w);
  for (const w in F.cur) seen.add(w);
  return G.worlds.map(w => w.id).filter(w => seen.has(w));
}
// fluids are kept as 'fl-<fluid>' so they get their droplet icon
const flowName = it => (ITEMS[it] && ITEMS[it].name) || (it.startsWith('fl-') && FLUIDS[it.slice(3)] ? FLUIDS[it.slice(3)].name : it);
function fmtRate(v) { return v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'k' : v >= 1000 ? (v / 1e3).toFixed(1) + 'k' : v >= 100 ? Math.round(v) + '' : v >= 10 ? String(+v.toFixed(1)) : v >= 0.05 ? String(+v.toFixed(2)) : v > 0 ? '<0.05' : '0'; }

// ---- the production window (ui.js calls these; ui.js is block-scoped) ----
// series colors: the chart palette for a dark surface, one per chosen item, never reassigned while it stays chosen
const FLOW_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'];
const flowUI = { res: '10m', w: null, side: 'both', pick: [], slot: {}, hover: null };
function flowPick(item) {
  const i = flowUI.pick.indexOf(item);
  if (i >= 0) { flowUI.pick.splice(i, 1); delete flowUI.slot[item]; return; }
  if (flowUI.pick.length >= FLOW_COLORS.length) { const old = flowUI.pick.shift(); delete flowUI.slot[old]; }
  const used = new Set(Object.values(flowUI.slot)); let s = 0; while (used.has(s)) s++;
  flowUI.pick.push(item); flowUI.slot[item] = s;
}
// first look: the four busiest products, so the chart is never empty
function flowDefaultPick(rows) { if (flowUI.pick.length || flowUI.auto) return; flowUI.auto = true; for (const r of rows.filter(r => !r.fluid).slice(0, 4)) flowPick(r.item); }
function flowChartSVG(esc) {
  const R = FLOW_RES.find(r => r.id === flowUI.res), s = flowSeries(R.id, flowUI.w), Wd = flowUI.wd = flowChartW(), Ht = 220, L = 46, T = 10, B = 24, Rm = 10;
  const per = 60 / R.sec, items = flowUI.pick;
  let max = 0;
  for (const b of s) for (const it of items) { if (flowUI.side !== 'used') max = Math.max(max, (b.p[it] || 0) * per); if (flowUI.side !== 'made') max = Math.max(max, (b.c[it] || 0) * per); }
  if (!s.length) return `<div class="fchart empty">The first point lands after ${R.sec} seconds of play. Keep building.</div>`;
  max = max || 1; const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p; return 10 * p; })();
  const N = flowSpan(R, s.length);
  const X = i => L + (Wd - L - Rm) * ((i + N - s.length) / (N - 1)), Y = v => T + (Ht - T - B) * (1 - v / nice);
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = nice * k / 4, y = Y(v).toFixed(1); g += `<line x1="${L}" x2="${Wd - Rm}" y1="${y}" y2="${y}" class="gl"/><text x="${L - 6}" y="${(+y + 4).toFixed(1)}" text-anchor="end">${fmtRate(v)}</text>`; }
  const spanMin = (N - 1) * R.sec / 60;
  const KX = Wd < 450 ? 2 : 4;
  for (let k = 0; k <= KX; k++) { const x = L + (Wd - L - Rm) * k / KX, ago = spanMin * (1 - k / KX); g += `<text x="${x.toFixed(1)}" y="${Ht - 6}" text-anchor="${k === 0 ? 'start' : k === KX ? 'end' : 'middle'}">${k === KX ? 'now' : ago >= 60 ? +(ago / 60).toFixed(1) + ' h ago' : ago >= 1 ? +ago.toFixed(1) + ' min ago' : Math.round(ago * 60) + ' s ago'}</text>`; }
  let lines = '';
  for (const it of items) {
    const col = FLOW_COLORS[flowUI.slot[it]];
    const path = side => s.map((b, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y((b[side][it] || 0) * per).toFixed(1)}`).join('');
    if (flowUI.side !== 'used') lines += `<path d="${path('p')}" stroke="${col}" class="ln"/>`;
    if (flowUI.side !== 'made') lines += `<path d="${path('c')}" stroke="${col}" class="ln used"/>`;
  }
  let hov = '';
  const h = flowUI.hover;
  if (h !== null && h >= 0 && h < s.length) { const x = X(h).toFixed(1); hov = `<line x1="${x}" x2="${x}" y1="${T}" y2="${Ht - B}" class="xh"/>` + items.map(it => { const col = FLOW_COLORS[flowUI.slot[it]], b = s[h];
    return (flowUI.side !== 'used' ? `<circle cx="${x}" cy="${Y((b.p[it] || 0) * per).toFixed(1)}" r="4" fill="${col}" class="dot"/>` : '') + (flowUI.side !== 'made' ? `<circle cx="${x}" cy="${Y((b.c[it] || 0) * per).toFixed(1)}" r="4" fill="#1e1813" stroke="${col}" stroke-width="2"/>` : ''); }).join(''); }
  return `<svg class="fchart" data-chart="1" viewBox="0 0 ${Wd} ${Ht}" preserveAspectRatio="none" role="img" aria-label="Items a minute over the last ${esc(R.name)}">${g}${lines}${hov}<rect x="${L}" y="${T}" width="${Wd - L - Rm}" height="${Ht - T - B}" fill="transparent" class="hit"/></svg>`;
}
// drawn at about its real width, so text is not squashed on a phone
function flowChartW() { return Math.round(Math.max(300, Math.min(640, (typeof innerWidth === 'number' ? innerWidth : 800) - 60))); }
// points across the chart: the whole window once it is full, at least 12 before that
function flowSpan(R, len) { return Math.max(12, Math.min(R.n, len)); }
// which bucket the pointer is over (clientX inside the chart's box)
function flowHoverAt(rect, clientX) {
  const R = FLOW_RES.find(r => r.id === flowUI.res), s = flowSeries(R.id, flowUI.w); if (!s.length) return null;
  const Wd = flowUI.wd || 640, L = 46, Rm = 10, N = flowSpan(R, s.length), x = (clientX - rect.left) / rect.width * Wd, k = Math.round((x - L) / (Wd - L - Rm) * (N - 1)) - (N - s.length);
  return k < 0 || k >= s.length ? null : k;
}
function flowHoverTip(k, esc) {
  const R = FLOW_RES.find(r => r.id === flowUI.res), s = flowSeries(R.id, flowUI.w), b = s[k]; if (!b) return '';
  const per = 60 / R.sec, ago = (s.length - 1 - k) * R.sec;
  return `<b>${ago ? (ago >= 3600 ? (ago / 3600).toFixed(1) + ' h' : ago >= 60 ? Math.round(ago / 60) + ' min' : ago + ' s') + ' ago' : 'Latest'}</b><table class="ftip">${flowUI.pick.map(it => `<tr><td><i style="background:${FLOW_COLORS[flowUI.slot[it]]}"></i>${esc(flowName(it))}</td><td>${fmtRate((b.p[it] || 0) * per)} made</td><td>${fmtRate((b.c[it] || 0) * per)} used</td></tr>`).join('')}</table><small>a minute</small>`;
}
function statsWinHTML(esc, img) {
  const t = flowTable(flowUI.res, flowUI.w), ws = flowWorlds();
  if (flowUI.w && !ws.includes(flowUI.w)) flowUI.w = null;
  flowDefaultPick(t.rows);
  const tab = (act, on, label) => `<button class="ctab${on ? ' on' : ''}" data-act="${act}">${label}</button>`;
  let h = `<div class="ctabs">${FLOW_RES.map(R => tab('fres:' + R.id, flowUI.res === R.id, 'Last ' + esc(R.name))).join('')}</div>`;
  if (ws.length > 1) h += `<div class="ctabs">${tab('fw:', !flowUI.w, 'Every world')}${ws.map(w => tab('fw:' + w, flowUI.w === w, esc(PLANET[w] ? PLANET[w].name : w))).join('')}</div>`;
  h += `<div class="ctabs">${tab('fside:both', flowUI.side === 'both', 'Made and used')}${tab('fside:made', flowUI.side === 'made', 'Made')}${tab('fside:used', flowUI.side === 'used', 'Used')}</div>`;
  h += flowChartSVG(esc);
  h += `<div class="flegend">${flowUI.pick.map(it => `<span class="fl" data-act="fpick:${it}" title="Take it off the chart"><i style="background:${FLOW_COLORS[flowUI.slot[it]]}"></i>${img(it, 18)}${esc(flowName(it))} ×</span>`).join('') || '<span style="color:var(--mute)">Pick items below to chart them.</span>'}<span class="fkey"><svg width="26" height="8"><line x1="0" x2="26" y1="4" y2="4" stroke="#b4a387" stroke-width="2"/></svg> made <svg width="26" height="8"><line x1="0" x2="26" y1="4" y2="4" stroke="#b4a387" stroke-width="2" stroke-dasharray="5 4"/></svg> used</span></div>`;
  const rows = t.rows;
  h += rows.length ? `<table class="ftab"><thead><tr><th>Item</th><th>Made / min</th><th>Used / min</th><th>Net</th><th></th></tr></thead><tbody>${rows.map(r => { const net = r.made - r.used, on = flowUI.pick.includes(r.item);
    return `<tr class="${on ? 'on' : ''}" data-act="fpick:${r.item}"><td>${on ? `<i style="background:${FLOW_COLORS[flowUI.slot[r.item]]}"></i>` : '<i></i>'}${img(r.item, 20)}${esc(flowName(r.item))}</td><td>${fmtRate(r.made)}</td><td>${fmtRate(r.used)}</td><td class="${net < -0.05 ? 'neg' : net > 0.05 ? 'pos' : ''}">${net < -0.05 ? '−' + fmtRate(-net) : net > 0.05 ? '+' + fmtRate(net) : '0'}</td><td>${r.fluid ? '' : `<button class="btn sm" data-act="trace:${r.item}" title="Find what holds it back">Why?</button>`}</td></tr>`; }).join('')}</tbody></table>`
    : '<p class="keep" style="color:var(--mute);font-size:14px">Nothing made yet in this window. Mine, smelt and craft and it shows here.</p>';
  h += `<p style="color:var(--mute);font-size:13px;margin:8px 0 0">Averages over the ${t.minutes < 1 ? 'last ' + Math.round(t.minutes * 60) + ' seconds' : 'last ' + (t.minutes >= 60 ? +(t.minutes / 60).toFixed(1) + ' hours' : Math.round(t.minutes) === 1 ? 'minute' : Math.round(t.minutes) + ' minutes')}. Below zero: you use it faster than you make it. ${document.body.classList.contains('touch') ? 'Tap' : 'Click'} a row to chart it.</p>`;
  return h;
}
function flowAct(act) {
  if (act.startsWith('fres:')) { flowUI.res = act.slice(5); flowUI.hover = null; return true; }
  if (act.startsWith('fw:')) { flowUI.w = act.slice(3) || null; return true; }
  if (act.startsWith('fside:')) { flowUI.side = act.slice(6); return true; }
  if (act.startsWith('fpick:')) { flowPick(act.slice(6)); return true; }
  return false;
}

// ---------- blueprint strings ----------
// "KDBP1." + base64url(JSON {n: name, t: [types], i: [[type index, x, y, dir, recipe?, request?]]})
const BP_PREFIX = 'KDBP1.';
const BP_MAX = 4000;
function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64url(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
function bpToString(bp) {
  const types = [...new Set(bp.items.map(i => i.t))];
  const items = bp.items.map(i => { const a = [types.indexOf(i.t), i.x, i.y, i.d || 0]; const o = i.f || i.p; if (i.r || i.q || o) a.push(i.r || 0); if (i.q || o) a.push(i.q || 0); if (o) a.push({ ...(i.f ? { f: i.f } : {}), ...(i.p ? { p: i.p } : {}) }); return a; });
  return BP_PREFIX + b64url(JSON.stringify({ n: bp.name, t: types, i: items }));
}
// returns {bp} (not saved yet) or {error}
function bpFromString(str) {
  str = String(str || '').trim().replace(/\s+/g, '');
  if (!str.startsWith(BP_PREFIX)) return { error: 'That is not a blueprint string: it starts with ' + BP_PREFIX };
  let d; try { d = JSON.parse(unb64url(str.slice(BP_PREFIX.length))); } catch (e) { return { error: 'The blueprint string is damaged: copy all of it.' }; }
  if (!d || !Array.isArray(d.t) || !Array.isArray(d.i) || !d.i.length) return { error: 'The blueprint string holds no buildings.' };
  if (d.i.length > BP_MAX) return { error: `At most ${BP_MAX} buildings in one blueprint.` };
  const bad = d.t.find(t => typeof t !== 'string' || !BUILD[t] || !ITEMS[t] || BP_SKIP.has(BUILD[t].kind) || BUILD[t].link);
  if (bad !== undefined) return { error: `Unknown building in the blueprint: ${String(bad).slice(0, 40)}` };
  const items = [];
  for (const a of d.i) {
    if (!Array.isArray(a)) return { error: 'The blueprint string is damaged.' };
    const [ti, x, y, dd, r, q, o] = a, t = d.t[ti];
    if (!t || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > 400 || y > 400) return { error: 'The blueprint string is damaged.' };
    const it = { t, x, y, d: (dd | 0) & 3 };
    if (r && RECIPE[r]) it.r = r;
    if (q && typeof q === 'object' && ITEMS[q.item]) it.q = { item: q.item, n: Math.max(1, Math.min(9999, q.n | 0)) };
    if (o && typeof o === 'object') { if (typeof o.f === 'string' && ITEMS[o.f]) it.f = o.f; if (o.p === 'left' || o.p === 'right') it.p = o.p; }
    items.push(it);
  }
  const dims = (t, dd) => { const b = BUILD[t]; return (dd & 1) ? [b.h, b.w] : [b.w, b.h]; };
  const mx = Math.min(...items.map(i => i.x)), my = Math.min(...items.map(i => i.y));
  for (const i of items) { i.x -= mx; i.y -= my; }
  const w = Math.max(...items.map(i => i.x + dims(i.t, i.d)[0])), h = Math.max(...items.map(i => i.y + dims(i.t, i.d)[1]));
  const name = String(d.n || 'Imported blueprint').replace(/[\u0000-\u001f]/g, '').slice(0, 40) || 'Imported blueprint';
  return { bp: { name, w, h, items } };
}
function bpImport(str) {
  const r = bpFromString(str); if (r.error) return r;
  const bp = { id: G.blueprints.reduce((m, b) => Math.max(m, b.id), 0) + 1, ...r.bp };
  G.blueprints.push(bp); return { bp };
}
// a small plan of the blueprint, for the list
const BP_TINT = { belt: '#c9973f', splitter: '#c9973f', inserter: '#e8c272', pole: '#8a7a62', drill: '#7d8fa3', furnace: '#d0703a', assembler: '#6fa36a', chest: '#a3784a', pipe: '#5b8fb8', rail: '#777' };
function bpMiniSVG(bp, size = 64) {
  const s = Math.min(size / bp.w, size / bp.h), W = bp.w * s, H = bp.h * s;
  return `<svg class="bpmini" width="${size}" height="${size}" viewBox="${-(size - W) / 2} ${-(size - H) / 2} ${size} ${size}" aria-hidden="true">${bp.items.map(i => { const b = BUILD[i.t], [w, h] = (i.d & 1) ? [b.h, b.w] : [b.w, b.h];
    return `<rect x="${(i.x * s + 0.4).toFixed(1)}" y="${(i.y * s + 0.4).toFixed(1)}" width="${Math.max(0.6, w * s - 0.8).toFixed(1)}" height="${Math.max(0.6, h * s - 0.8).toFixed(1)}" fill="${BP_TINT[b.kind] || '#9a8a70'}"/>`; }).join('')}</svg>`;
}
// build a planned building by hand from the engineer's pockets
function buildGhostByHand(P, g) {
  if (!(G.inv[g.t] > 0)) return 'noitem';
  if (!P.canPlace(g.t, g.x, g.y, g.d, true)) return 'blocked';
  const [w, h] = P.dims(g.t, g.d);
  for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) { const q = P.idx(g.x + k, g.y + j); if (P.feat[q]) { P.feat[q] = 0; if (P.z === 0) P.featGone.add(q); } }
  const e = P.place(g.t, g.x, g.y, g.d); e.net = -1;
  ghostSettings(e, g);
  invTake(G.inv, g.t); cancelGhost(g); bump(G.stats.built, g.t);
  return '';
}
// every planned building in reach that the pockets can supply
function buildGhostsInReach(P) {
  let n = 0, miss = {};
  for (const g of ghostsOn(P).slice()) {
    if (g.busy) continue;
    const [w, h] = P.dims(g.t, g.d);
    if (Math.hypot(g.x + w / 2 - G.player.x, g.y + h / 2 - G.player.y) > handReach()) continue;
    const r = buildGhostByHand(P, g); if (!r) n++; else if (r === 'noitem') miss[g.t] = (miss[g.t] || 0) + 1;
  }
  return { built: n, missing: miss };
}
