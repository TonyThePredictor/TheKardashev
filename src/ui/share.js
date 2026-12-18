// ============================================================
// Warnings and sharing.
// - Warnings: a short list in the top-left card for things that stopped on their
//   own (burner buildings out of fuel, power short, a cave roof under strain).
//   Clicking one puts a marker on the nearest building it is about.
// - Share my run: a 1200x630 picture of the factory with the age, the Kardashev
//   index and the milestones, plus a line of text, to post anywhere.
// Loaded after ui.js; reads window.KARDASHEV.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, ui = K.ui;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SITE = 'https://www.tinygameslab.com';
const kOf = () => { const w = Math.max(G.power.peak, G.power.smooth + (typeof sphereWatts === 'function' ? sphereWatts() : 0)); return w > 0 ? (Math.log10(w) - 6) / 10 : null; };
const nm = t => (ITEMS[t] && ITEMS[t].name) || t;
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
function where(x, y, z) {
  const p = G.player, d = Math.round(Math.hypot(x - p.x, y - p.y));
  const deep = z !== p.z ? (z < 0 ? ` · depth ${-z}` : ' · surface') : '';
  if (d < 3 && !deep) return 'here';
  return `${d} tiles ${COMPASS[((Math.round(Math.atan2(y - p.y, x - p.x) / (Math.PI / 4)) % 8) + 8) % 8]}${deep}`;
}

// ---------- warnings ----------
const ran = new WeakSet(), dryAt = new WeakMap(), said = {};
let list = [], ping = null;
function scan() {
  const out = [], w = curWorld(), now = G.time, p = G.player;
  const fuel = {};
  for (const L of w.layers) for (const e of L.ents.values()) {
    const b = BUILD[e.type]; if (!b || !b.burner) continue;
    if (e.status === 'working') { ran.add(e); dryAt.delete(e); continue; }
    if (e.status !== 'nofuel' || (e.k === 'inserter' && !e.phase && !ran.has(e))) continue;
    if (!dryAt.has(e)) dryAt.set(e, now);
    // flag what ran and then went dry, or anything left dry for a minute
    if (!(ran.has(e) && now - dryAt.get(e) > 2) && now - dryAt.get(e) < 60) continue;
    const cx = e.x + (e.w || 1) / 2, cy = e.y + (e.h || 1) / 2, d = Math.hypot(cx - p.x, cy - p.y) + (L.z !== p.z ? 1e4 : 0);
    const f = fuel[e.type] || (fuel[e.type] = { n: 0, d: Infinity });
    f.n++; (f.all || (f.all = [])).push(`${e.x},${e.y}${L.z ? ' depth ' + -L.z : ''}`); if (d < f.d) { f.d = d; f.x = cx; f.y = cy; f.z = L.z; }
  }
  for (const [t, f] of Object.entries(fuel)) out.push({ key: 'fuel:' + t, cls: '', n: f.n, x: f.x, y: f.y, z: f.z, ...(f.n > 1 ? { all: f.all.slice(0, 12).join('; ') + (f.n > 12 ? ` and ${f.n - 12} more` : '') } : {}),
    text: `<b>${f.n > 1 ? f.n + ' ' : ''}${esc(nm(t))}${f.n > 1 ? 's' : ''}</b> out of fuel`, tip: 'Put coal or wood in, or feed it with an inserter from a fuel chest or belt.' });
  // boilers that will run dry soon at what they burn now
  for (const L of w.layers) for (const e of L.ents.values()) {
    if (e.k !== 'boiler' || !(e.useW > 0)) continue;
    const f = e.fuel && ITEMS[e.fuel.item] && ITEMS[e.fuel.item].fuel ? e.fuel : null, mins = ((f ? f.n * ITEMS[f.item].fuel : 0) + (e.energy || 0)) / e.useW / 60;
    // an inserter that keeps feeding it holds its slot at about 5 coal: that is not running dry
    if (mins > 0 && mins < 5 && [...L.ents.values()].some(i => {
      if (i.k !== 'inserter') return false;
      const { sx, sy, tx, ty } = inserterEnds(i); if (L.entAt(tx, ty) !== e) return false;
      if (i.hand && isFuel(i.hand)) return true;
      const src = L.entAt(sx, sy); return !!src && provides(src).some(isFuel);
    })) continue;
    if (mins > 0 && mins < 5) out.push({ key: 'fuelsoon:' + e.id, cls: 'warn', x: e.x + 1, y: e.y + 1, z: L.z, text: `<b>${esc(nm(e.type))}</b> fuel for ${Math.max(1, Math.round(mins))} min`, tip: (f ? `${f.n} ${nm(f.item)} left in its fuel slot` : 'Its fuel slot is empty; only what it already burns is left') + ` at the rate it burns now (${Math.round(e.useW / 1000)} kW).` });
  }
  const all = typeof powerTrouble === 'function' ? powerTrouble(w) : [], pt = all.filter(p => p.net !== null), lone = all.find(p => p.net === null);
  if (lone) out.push({ key: 'nopole', cls: 'warn', x: lone.x + 1, y: lone.y + 1, z: lone.z, text: `<b>No power pole</b> ${lone.unlinked} machine${lone.unlinked === 1 ? '' : 's'}`, tip: lone.why });
  if (pt.length) {
    let at = null; for (const L of w.layers) for (const e of L.ents.values()) if (!at && (e.k === 'boiler' || e.k === 'engine') && e.status !== 'working') at = { x: e.x + 1, y: e.y + 1, z: L.z };
    out.push({ key: 'power', cls: '', x: at && at.x, y: at && at.y, z: at && at.z, text: `<b>Power short</b> ${Math.round(pt[0].satisfied * 100)}% supplied`, tip: pt[0].why });
  }
  for (const L of w.layers) if (L.z < 0) for (const c of L.comps || []) {
    if (!c.active || c.strain < STRAIN_MAX * 0.3) continue;
    const i = (c.unsup[0] ?? c.tiles[0]); const s = Math.round(c.strain / STRAIN_MAX * 100);
      // say what drives the strain: unpropped floor, or water (past half full, props no longer hold it: only pumping does)
      const wet = Math.round(c.level * 100), un = c.unsup.length;
      const why = [wet >= 15 ? `flooded ${wet}%` : null, un ? `${un} unpropped tile${un === 1 ? '' : 's'}` : null].filter(Boolean).join(', ');
      const tip = [wet >= 15 ? `Water softens the roof${wet > 50 ? ' and, past half full, strains even a propped hall' : ''}: drain it with a fuelled Newcomen pump in the hall.` : null,
        un ? 'Unpropped floor strains it: place timber props within 2 tiles of open floor.' : null].filter(Boolean).join(' ') || 'Wide halls without timber props cave in and open a sinkhole above. Place props within 2 tiles of open floor.';
      out.push({ key: 'roof:' + L.z, cls: s < 60 ? 'warn' : '', x: i % L.W + 0.5, y: ((i / L.W) | 0) + 0.5, z: L.z,
      text: `<b>Cave roof ${s}%</b> at depth ${-L.z}${why ? ` (${why})` : ''}`, tip });
  }
  return out.slice(0, 4);
}
function render() {
  const box = $('alerts'); if (!box) return;
  const html = list.map((a, i) => `<button data-al="${i}" title="${esc(a.tip)}"><em>${a.text}</em>${a.x !== undefined && a.x !== null ? `<span>${where(a.x, a.y, a.z)}</span>` : ''}</button>`).join('');
  if (box.innerHTML !== html) box.innerHTML = html;
}
function tick() {
  if (!ui.started || ui.demo || !G.player || G.flight) { if (list.length) { list = []; render(); } return; }
  list = scan(); render();
  for (const a of list) if (!said[a.key] && a.key.startsWith('fuel:')) { said[a.key] = G.time; K.toast(`${a.text}, ${where(a.x, a.y, a.z)}. ${document.body.classList.contains('touch') ? 'Tap' : 'Click'} the warning at the top to find it.`, 5000); K.sfx('deny'); }
  for (const k of Object.keys(said)) if (!list.some(a => a.key === k) && G.time - said[k] > 60) delete said[k];
}
// a replay runs the scan itself, once after each call, as the benchmark harness's clock did (replay.js)
setInterval(() => { if (!K.replay) tick(); }, 1000);
K.warnTick = tick;
// the same warnings for agents (kardashev_state's hud): a fresh scan, as plain text with where they are
K.warnings = () => scan().map(a => ({ warning: a.text.replace(/<[^>]+>/g, ''), ...(a.x !== undefined && a.x !== null ? { x: Math.floor(a.x), y: Math.floor(a.y), depth: -(a.z || 0), where: where(a.x, a.y, a.z) } : {}), ...(a.all ? { each: a.all } : {}), fix: a.tip }));
$('alerts').addEventListener('click', ev => {
  const b = ev.target.closest('[data-al]'); if (!b) return; ev.stopPropagation();
  const a = list[+b.dataset.al]; if (!a || a.x === undefined || a.x === null) return;
  ping = { x: a.x, y: a.y, z: a.z, w: G.player.w, until: performance.now() + 10000 };
  if (a.z !== G.player.z) K.toast(`It is ${a.z < 0 ? 'at depth ' + -a.z : 'on the surface'}: take the mine stairs.`, 3500);
  K.sfx('pick');
});
// drawn each frame on the world canvas, like the guide's marker
window.drawAlertPing = function () {
  if (!ping || performance.now() > ping.until || ping.w !== G.player.w || ping.z !== G.player.z || !G.planet) { if (ping && performance.now() > ping.until) ping = null; return; }
  const S = 32 * cam.zoom, X = CW / 2 + (ping.x - cam.x) * S, Y = CH / 2 + (ping.y - cam.y) * S, t = performance.now() / 1000, pu = 0.5 + 0.5 * Math.sin(t * 6);
  ctx.save(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.strokeStyle = '#ff5a3c'; ctx.fillStyle = '#ff5a3c'; ctx.lineWidth = 3;
  if (X > 30 && Y > 30 && X < CW - 30 && Y < CH - 30) {
    ctx.shadowColor = 'rgba(255,90,60,.9)'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(X, Y, S * 1.1 + pu * 6, 0, 7); ctx.stroke();
    ctx.beginPath(); const ay = Y - S * 1.1 - 12 - pu * 6; ctx.moveTo(X, ay); ctx.lineTo(X - 11, ay - 18); ctx.lineTo(X + 11, ay - 18); ctx.closePath(); ctx.fill();
  } else {
    const a = Math.atan2(Y - CH / 2, X - CW / 2), ex = Math.max(44, Math.min(CW - 44, CW / 2 + Math.cos(a) * CW)), ey = Math.max(110, Math.min(CH - 120, CH / 2 + Math.sin(a) * CH));
    ctx.translate(ex, ey); ctx.rotate(a); ctx.globalAlpha = 0.6 + 0.4 * pu;
    ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(-10, -15); ctx.lineTo(-4, 0); ctx.lineTo(-10, 15); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
};

// ---------- share my run ----------
const fmtT = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${m} min` : `${Math.max(1, m)} min`; };
function runFacts() {
  const k = kOf();
  return { age: AGES[G.age].name, ageN: G.age + 1, k: k === null ? null : k.toFixed(3), goals: Math.min(G.goal, GOALS.length), research: Object.keys(G.tech.done).length, time: fmtT(G.time), worlds: G.worlds.length };
}
function drawCard(cv, f, extra) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height, src = document.getElementById('world');
  c.fillStyle = '#16110c'; c.fillRect(0, 0, W, H);
  try { // the factory as it looks now, cropped to fill
    const sw = src.width, sh = src.height, r = Math.max(W / sw, H / sh), dw = sw * r, dh = sh * r;
    c.drawImage(src, (W - dw) / 2 + W * 0.12, (H - dh) / 2, dw, dh);
  } catch (e) { /* no picture: the text still works */ }
  const g = c.createLinearGradient(0, 0, W * 0.72, 0); g.addColorStop(0, 'rgba(14,10,8,.94)'); g.addColorStop(0.62, 'rgba(14,10,8,.72)'); g.addColorStop(1, 'rgba(14,10,8,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const F = '"Barlow Condensed", Barlow, sans-serif';
  c.textBaseline = 'alphabetic'; c.fillStyle = '#e8c272'; c.font = `700 40px ${F}`; c.fillText('The Kardashev', 64, 96);
  c.fillStyle = '#b4a387'; c.font = `600 26px ${F}`; c.fillText(`Age ${f.ageN} of ${AGES.length}`, 64, 178);
  c.fillStyle = '#f3e9d4'; c.font = `700 84px ${F}`; c.fillText(f.age, 60, 258);
  const rows = extra ? extra : [f.k === null ? null : `K ${f.k}`, `${f.goals} of ${GOALS.length} milestones`, `${f.research} technologies`, `${f.time} of game time`].filter(Boolean);
  c.font = `600 34px ${F}`; rows.forEach((t, i) => { c.fillStyle = i === 0 ? '#e8c272' : '#e6d9bf'; c.fillText(t, 64, 322 + i * 46); });
  // the ladder: where this run stands among the eight ages
  const y = H - 108, w = (W * 0.6 - 64) / AGES.length;
  AGES.forEach((a, i) => { c.fillStyle = i < G.age ? '#b4a387' : i === G.age ? '#e8c272' : 'rgba(201,151,63,.25)'; c.fillRect(64 + i * w, y, w - 6, 8); });
  c.fillStyle = '#b4a387'; c.font = `500 24px ${F}`; c.fillText('From one steam engine to the heat death of the universe', 64, y + 44);
  c.fillStyle = '#e8c272'; c.font = `700 26px ${F}`; c.fillText('Free in your browser: tinygameslab.com', 64, y + 78);
}
let cur = { text: '', url: SITE };
function openShare(opt = {}) {
  ping = null; // let one clean frame draw first, so the picture has no warning marker on it
  requestAnimationFrame(() => requestAnimationFrame(() => showShare(opt)));
}
function showShare(opt) {
  const f = runFacts(), cv = $('shareCv');
  drawCard(cv, f, opt.rows);
  cur = { url: opt.url || SITE, text: opt.text || `I reached the ${f.age} (age ${f.ageN} of ${AGES.length}) in The Kardashev${f.k === null ? '' : `, K ${f.k}`}, ${f.goals} of ${GOALS.length} milestones in ${f.time}. A free browser factory game that runs from steam power to the heat death of the universe.` };
  $('shareTxt').textContent = cur.text + ' ' + cur.url;
  $('shareMsg').textContent = '';
  try { $('shareDl').href = cv.toDataURL('image/png'); } catch (e) { $('shareDl').hidden = true; }
  $('shareGo').hidden = !navigator.share;
  $('share').classList.add('open');
}
$('shareX').onclick = () => $('share').classList.remove('open');
$('share').addEventListener('click', ev => { if (ev.target.id === 'share') $('share').classList.remove('open'); });
$('shareCopy').onclick = () => {
  const t = cur.text + ' ' + cur.url;
  const ok = () => { $('shareMsg').textContent = 'Copied. Paste it with the image anywhere.'; };
  try { navigator.clipboard.writeText(t).then(ok, () => { $('shareMsg').textContent = 'Select the text above and copy it.'; }); } catch (e) { $('shareMsg').textContent = 'Select the text above and copy it.'; }
};
$('shareGo').onclick = async () => {
  const data = { title: 'The Kardashev', text: cur.text, url: cur.url };
  try {
    const blob = await new Promise(r => $('shareCv').toBlob(r, 'image/png'));
    const file = blob && new File([blob], 'the-kardashev.png', { type: 'image/png' });
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file];
    await navigator.share(data);
  } catch (e) { if (e && e.name !== 'AbortError') $('shareMsg').textContent = 'This browser would not share it: use Copy text and Save image.'; }
};
K.share = openShare;
}
