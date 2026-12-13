// ============================================================
// Warnings before harm, and the age reveal.
//
// Warnings: small chips on the corner card say what is coming before it
// hits: a storm (with Meteorology: its time to arrival; without it,
// that storms are possible and what research would warn of them), and
// a people whose relations are sliding toward raids, with the minutes
// left and the main reason. A tap opens the window to act in.
//
// Age reveal: a new age lifts the camera until all of the works fit on
// screen, and the age card names their size and output.
// Loaded after ui.js. Reads the game only.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, PLUG = K.PLUG, ui = K.ui, esc = K.esc, $ = id => document.getElementById(id);
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- warnings ----------
const box = document.createElement('div'); box.id = 'watch'; box.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-top:6px';
const tl = $('tl'); if (tl) tl.appendChild(box);
box.addEventListener('click', ev => { const c = ev.target.closest('[data-w]'); if (!c) return; ev.stopPropagation(); K.openWin(c.dataset.w); });
const chip = (w, tone, html) => `<button type="button" class="wchip" data-w="${w}" style="font:600 12px/1.2 inherit;padding:4px 8px;border-radius:12px;border:1px solid ${tone === 'bad' ? 'var(--bad, #e0604a)' : 'var(--brass, #c9973f)'};background:${tone === 'bad' ? 'rgba(224,96,74,.18)' : 'rgba(201,151,63,.14)'};color:#f3e6c8;cursor:pointer;text-align:left">${html}</button>`;
function warnings() {
  const out = [], w = curWorld(); if (!w) return out;
  // storms on this world
  const wx = w.wx;
  if (wx && wx.cur && typeof STORMS === 'object') out.push(chip('climate', 'bad', `${esc(STORMS[wx.cur.kind].name)}: ${mmss(Math.max(0, wx.cur.dur - wx.cur.t))} left`));
  else if (wx && (w.climate || 0) >= 25) {
    if (G.tech.done.meteorology) { const s = wx.next - G.time; if (s <= 180 && s > 0) out.push(chip('climate', 'bad', `${wx.kind && STORMS[wx.kind] ? esc(STORMS[wx.kind].name) : 'Storm'} in ${mmss(s)}`)); }
    else out.push(chip('tech', '', 'Storms possible: Meteorology warns of them'));
  }
  // a people on this world sliding toward raids
  const r = G.rivals && G.rivals[G.player.w];
  if (r && r.contact && (typeof rivalAlive !== 'function' || rivalAlive(r))) {
    if (r.state === 'war') out.push(chip('rivals', 'bad', `At war with ${esc(r.name)}`));
    else if (r.rel <= -40) out.push(chip('rivals', 'bad', `${esc(r.name.replace(/^the /, 'The '))} may raid now (relations ${Math.round(r.rel)})`));
    else {
      const per = ((r.why || []).reduce((a, [, v]) => a + v, 0) - r.rel * LINK.cool) * 60, eta = per < 0 ? (r.rel + 40) / -per : 1e9;
      if (eta <= 20) { const top = (r.why || []).filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1])[0];
        out.push(chip('rivals', '', `Raids in ~${Math.max(1, Math.round(eta))} min: ${esc(r.name)}${top ? ` (${esc(String(top[0]).toLowerCase())})` : ''}`)); }
    }
  }
  return out;
}
let wT = 0, lastHTML = '';
PLUG.frame.push(dt => {
  wT += dt; if (wT < 0.5) return; wT = 0;
  const html = ui.demo || ui.gym ? '' : warnings().join('');
  if (html !== lastHTML) { lastHTML = html; box.innerHTML = html; box.hidden = !html; }
});

// ---------- the age reveal ----------
function worksBox() {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0;
  for (const e of G.planet.ents.values()) { if (e.k === 'rival' || (BUILD[e.type] && BUILD[e.type].rival)) continue; n++; x0 = Math.min(x0, e.x); y0 = Math.min(y0, e.y); x1 = Math.max(x1, e.x + (e.w || 1)); y1 = Math.max(y1, e.y + (e.h || 1)); }
  return n ? { x0, y0, x1, y1, n } : null;
}
PLUG.ev.push(ev => {
  if (ev.type !== 'age' || ui.demo || ui.gym) return;
  setTimeout(() => {
    const b = G.player.z === 0 && !G.flight && !ui.system ? worksBox() : null; if (!b) return;
    const w = b.x1 - b.x0 + 6, h = b.y1 - b.y0 + 6, z = Math.max(0.35, Math.min(cam.zoom, 0.62, CW / (w * 32), CH / (h * 32)));
    if (ui.pan) { ui.pan.x = (b.x0 + b.x1) / 2; ui.pan.y = (b.y0 + b.y1) / 2; ui.pan.zoom = z; ui.pan.until = performance.now() + 7000; }
    const rows = flowTable('10m', null).rows.filter(r => !r.fluid), made = rows.reduce((a, r) => a + r.made, 0);
    const m = $('moment'); if (m && !m.hidden && !m.querySelector('.reveal')) { const d = document.createElement('p'); d.className = 'reveal'; d.style.cssText = 'margin:6px 0 0;color:#e6d9bf;font-size:14px';
      d.textContent = `Your works: ${b.n.toLocaleString()} buildings over ${Math.round(b.x1 - b.x0)} × ${Math.round(b.y1 - b.y0)} tiles, ${Math.round(made).toLocaleString()} items a minute.`;
      const mb = m.querySelector('.mb'); m.insertBefore(d, mb || m.querySelector('.tx')); }
  }, 0);
});

// ---------- research pace ----------
// Under the research bar: time left at the pace of the last two minutes,
// how many labs work, what the idle ones lack, and what one more lab saves.
const res = $('res'), pace = document.createElement('div');
pace.id = 'rpace'; pace.style.cssText = 'font-size:13px;color:#d4c6aa;margin-top:4px;line-height:1.35';
if (res) res.appendChild(pace);
pace.addEventListener('click', ev => { const b = ev.target.closest('[data-trace]'); if (!b || !K.traceOpen) return; ev.stopPropagation(); K.traceOpen(b.dataset.trace); });
const hist = []; let pT = 0, lastP = '';
const fmtMin = s => s >= 5400 ? `${(s / 3600).toFixed(1)} h` : s >= 90 ? `${Math.round(s / 60)} min` : `${Math.max(1, Math.round(s))} s`;
function paceLine() {
  const tc = G.tech.cur && TECH[G.tech.cur]; if (!tc) { hist.length = 0; return ''; }
  const units = typeof techUnits === 'function' ? techUnits(tc) : tc.units, done = G.tech.prog[tc.id] || 0;
  hist.push([G.time, tc.id, done]); while (hist.length && (hist[0][1] !== tc.id || G.time - hist[0][0] > 120)) hist.shift();
  let work = 0, wait = 0, dark = 0; const lack = {};
  for (const e of G.planet.ents.values()) { if (e.type !== 'lab') continue;
    if (e.status === 'working') work++; else if (e.status === 'nopower') dark++;
    else if (e.status === 'noinput') { wait++; for (const k in tc.cost) if ((e.inv[k] || 0) < tc.cost[k]) lack[k] = (lack[k] || 0) + 1; } }
  const all = work + wait + dark; if (!all) return '';
  const h0 = hist[0], span = h0 ? G.time - h0[0] : 0, rate = span >= 20 ? (done - h0[2]) / span : 0, left = units - done;
  const parts = [];
  if (rate > 0) parts.push(`<b style="color:var(--ink)">${fmtMin(left / rate)} left</b>`); else if (span >= 20) parts.push('<b style="color:var(--ink)">stalled</b>');
  parts.push(`${work} of ${all} lab${all > 1 ? 's' : ''} working`);
  const short = Object.keys(lack).sort((a, b) => lack[b] - lack[a])[0];
  let tail = '';
  if (short) tail = ` · <span role="button" tabindex="0" data-trace="${esc(short)}" style="color:var(--amber2, #f0c060);text-decoration:underline;cursor:pointer">short of ${esc(K.name(short).toLowerCase())}: why?</span>`;
  else if (dark) tail = ` · ${dark} without power`;
  else if (rate > 0 && work === all && left / rate > 120) tail = ` · one more lab saves ${fmtMin(left / rate / (all + 1))}`;
  return parts.join(' · ') + tail;
}
PLUG.frame.push(dt => {
  pT += dt; if (pT < 1) return; pT = 0;
  const html = ui.demo || ui.gym ? '' : paceLine();
  if (html !== lastP) { lastP = html; pace.innerHTML = html; }
});
}
