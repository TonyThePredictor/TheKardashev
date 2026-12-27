// ============================================================
// Helpers: easier hands, made for phones and on for everyone.
//   far    Far hand: mine, pick up and build anywhere in view
//   walk   Walk there: tap the ground to walk; tap a far thing and the engineer goes to it
//   look   Look around: slide a finger to move the view
//   latch  Tap to mine: one tap, and it carries on to the next tree or ore
//   gather Gather button: takes what the machines made, tops up their fuel
//   topup  Tap to top up: a tap on a machine also takes its output and refuels it
//   edge   Long lines: a belt dragged to the screen edge pulls the view along
//   map    Map button: the land around; a tap looks there
// Each is a switch in Menu > Helpers. People only: off in scored runs and
// replays, and agents keep their own reach (api.js).
// ============================================================
'use strict';
{
const K = window.KARDASHEV, { ui, PLUG, HAND } = K;
// automated browsers (tests, agents) play without them unless the address says #helpers
const OFF = /^#(bench|replay)/.test(location.hash) || (navigator.webdriver && !/helpers/.test(location.hash));
const IDEAS = [
  ['far', 'Far hand', 'Mine, pick up and build anywhere you can see.'],
  ['walk', 'Walk there', 'Tap the ground to walk. Tap something out of reach and the engineer goes to it.'],
  ['look', 'Look around', 'Slide a finger to move the view. Two fingers work while you hold a building.'],
  ['latch', 'Tap to mine', 'One tap, no holding. It carries on to the next tree or ore. Tap again to stop.'],
  ['gather', 'Gather button', 'Takes what the machines in view made and tops up their fuel.'],
];
const MORE = [
  ['topup', 'Tap to top up', 'A tap on a machine also takes what it made and refuels it.'],
  ['edge', 'Long lines', 'Drag a belt to the edge of the screen and the view follows.'],
  ['map', 'Map button', 'A map of the land. Tap a spot to look there.'],
];
const flags = { far: true, walk: true, look: true, latch: true, gather: true, topup: true, edge: true, map: true };
try { Object.assign(flags, JSON.parse(localStorage.getItem('kardashev-helpers') || '{}')); } catch (e) { /* private mode */ }
const NEAR = { mine: HAND.mine, build: HAND.build };
let job = null; // { path, near: {x,y,r}, mine: {x,y,kind}, then }

function apply() {
  const on = k => !OFF && !!flags[k];
  FAR_HAND = on('far'); HAND.mine = on('far') ? 1e9 : NEAR.mine; HAND.build = on('far') ? 1e9 : NEAR.build;
  ui.ease.look = on('look'); ui.ease.tap = OFF ? null : tap; ui.ease.stop = stop; ui.ease.goBuild = on('walk') && !on('far') ? goBuild : null;
  if (!on('look')) ui.free = null;
  btnG.hidden = !on('gather'); btnM.hidden = !on('map'); btnG.style.gridColumn = btnM.hidden ? '' : 'auto'; btnM.style.gridColumn = btnG.hidden ? '1/-1' : 'auto';
  if (btnM.hidden) mapBox.hidden = true;
  try { localStorage.setItem('kardashev-helpers', JSON.stringify(flags)); } catch (e) { /* private mode */ }
}
function stop() { if (job) { if (job.path) analog.x = analog.y = 0; if (job.mine && !ui.mouse.r) G.player.mining = null; job = null; } }

// ---------- what a tile holds for the hand ----------
function kindAt(P, x, y) {
  if (!P.inb(x, y) || P.entAt(x, y)) return null;
  const k = P.idx(x, y);
  if (P.tile[k] === T_ROCK) return null; // digging is aimed tile by tile: keep it a hold
  if (P.feat[k]) return 'f' + P.feat[k];
  if (P.ore[k] && P.ore[k] !== OIL) return 'o' + P.ore[k];
  return null;
}
const dist = (x, y) => Math.hypot(x + 0.5 - G.player.x, y + 0.5 - G.player.y);
// a way to a tile, or to the nearest open tile beside it
function wayTo(P, x, y) {
  let path = walkable(P, x + 0.5, y + 0.5) ? K.route(P, x, y) : null;
  if (!path) { const [bx, by, bd] = K.closestReach(P, x, y); if (bd > 3) return null; path = bx === Math.floor(G.player.x) && by === Math.floor(G.player.y) ? [] : K.route(P, bx, by); }
  return path;
}

// ---------- taps ----------
// a tap with an empty hand that the game would do nothing with
function tap(sx, sy) {
  const P = G.planet, t = K.tileAt(sx, sy), had = job; stop();
  if (ui.cursor || ui.bp || G.flight || !P.inb(t.x, t.y)) return false;
  { const e = P.entAt(t.x, t.y); if (e && flags.topup && e.k !== 'rival') { const got = {}, fed = {}; if (serve(e, got, fed)) { K.sfx('craft'); say(got, fed); } } }
  if (P.entAt(t.x, t.y) || ghostAt(P, t.x, t.y) || ruinAt(P, t.x, t.y)) return false;
  const kind = kindAt(P, t.x, t.y);
  if (had && had.mine && !had.path && !kind) return true; // a tap on the ground while mining only stops it
  if (kind && flags.latch) {
    if (had && had.mine && had.mine.x === t.x && had.mine.y === t.y) return true; // a tap on what is being mined stops it
    if (dist(t.x, t.y) <= HAND.mine) { job = { mine: { x: t.x, y: t.y, kind } }; return true; }
    if (flags.walk) { const path = wayTo(P, t.x, t.y); if (path) { job = { path, near: { x: t.x, y: t.y, r: HAND.mine - 0.6 }, mine: { x: t.x, y: t.y, kind } }; mark(t.x, t.y); return true; } }
    return false;
  }
  if (flags.walk && !kind) {
    const path = wayTo(P, t.x, t.y);
    if (path && path.length) { job = { path }; const e = path[path.length - 1]; mark(e[0], e[1]); return true; }
    return !!had;
  }
  return !!had && !kind;
}
// a building set down out of reach (Walk there, without the far hand): go into reach, then place it
function goBuild(g) {
  const P = G.planet; if (g.tile || !P.canPlace(g.type, g.x, g.y, g.dir)) return false;
  const path = wayTo(P, g.x, g.y); if (!path) return false;
  job = { path, near: { x: g.x, y: g.y, r: HAND.build - 2 }, then: () => { const r = K.api.place(g.type, g.x, g.y, g.dir); K.sfx(r.ok ? 'place' : 'deny'); } };
  mark(g.x, g.y); return true;
}
let marks = [];
function mark(x, y) { marks = [{ x, y, t: performance.now() }]; }

// ---------- each frame ----------
let stuckT = 0, lastX = 0, lastY = 0;
PLUG.frame.push(dt => {
  if (!job || OFF) return;
  const p = G.player, P = G.planet;
  if (ui.demo || G.flight || ui.win) { if (job.path) analog.x = analog.y = 0; if (ui.demo || G.flight) job = null; return; }
  if (job.path) {
    if (job.near && dist(job.near.x, job.near.y) <= job.near.r) job.path = null;
    while (job.path && job.path.length && Math.hypot(job.path[0][0] + 0.5 - p.x, job.path[0][1] + 0.5 - p.y) < 0.35) job.path.shift();
    if (job.path && !job.path.length) job.path = null;
    if (job.path) {
      const dx = job.path[0][0] + 0.5 - p.x, dy = job.path[0][1] + 0.5 - p.y, l = Math.hypot(dx, dy);
      analog.x = dx / l; analog.y = dy / l;
      stuckT = Math.hypot(p.x - lastX, p.y - lastY) < 0.01 ? stuckT + dt : 0; lastX = p.x; lastY = p.y;
      if (stuckT > 0.7) { stuckT = 0; stop(); }
      return;
    }
    analog.x = analog.y = 0; stuckT = 0;
    if (job.then) { const f = job.then; job = null; f(); return; }
    if (!job.mine) { job = null; return; }
  }
  const m = job.mine; if (!m) { job = null; return; }
  if (p.mining && p.mining.x === m.x && p.mining.y === m.y) return;
  if (ui.mouse.r) { job = null; return; }
  if (kindAt(P, m.x, m.y) === m.kind && dist(m.x, m.y) <= HAND.mine) { p.mining = { x: m.x, y: m.y, p: 0, noEnt: true }; return; }
  // that one is done: the nearest of the same kind close by
  let best = null;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const x = m.x + dx, y = m.y + dy; if (kindAt(P, x, y) !== m.kind) continue;
    const d = Math.hypot(dx, dy) + dist(x, y) * 0.05; if (!best || d < best.d) best = { x, y, d };
  }
  if (!best) { job = null; return; }
  if (dist(best.x, best.y) <= HAND.mine) { job = { mine: { x: best.x, y: best.y, kind: m.kind } }; return; }
  const path = flags.walk ? wayTo(P, best.x, best.y) : null;
  job = path ? { path, near: { x: best.x, y: best.y, r: HAND.mine - 0.6 }, mine: { x: best.x, y: best.y, kind: m.kind } } : null;
});
PLUG.ev.push(ev => { if (ev.type === 'full' && job && job.mine) stop(); });
// the stick, or a key, takes over from a walk the tap began
document.getElementById('joy').addEventListener('pointerdown', () => { if (job && job.path) stop(); }, true);
window.addEventListener('keydown', e => { if (job && job.path && /^(w|a|s|d|arrow)/i.test(e.key)) stop(); });

// ---------- drawing: the far hand's beam, the walk marker ----------
function scr(x, y) { const S = 32 * K.cam.zoom, cv = document.getElementById('world'); const r = cv.getBoundingClientRect(); return [(x - K.cam.x) * S + r.width / 2, (y - K.cam.y) * S + r.height / 2, S]; }
PLUG.draw.push(() => {
  if (OFF || ui.demo || typeof ctx === 'undefined') return;
  const p = G.player, m = p.mining, now = performance.now();
  if (m && Math.hypot(m.x + 0.5 - p.x, m.y + 0.5 - p.y) > NEAR.mine) beam(p.x, p.y - 0.55, m.x + 0.5, m.y + 0.5, now);
  for (const b of beams) beam(p.x, p.y - 0.55, b.x, b.y, now, 1 - (now - b.t) / 380);
  beams = beams.filter(b => now - b.t < 380);
  for (const k of marks) {
    const a = 1 - (now - k.t) / 900; if (a <= 0) continue;
    const [x, y, S] = scr(k.x + 0.5, k.y + 0.5);
    ctx.save(); ctx.strokeStyle = `rgba(242,210,122,${a})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, S * (0.18 + 0.3 * (1 - a)), 0, 7); ctx.stroke(); ctx.restore();
  }
  marks = marks.filter(k => now - k.t < 900);
  if (job && job.path && job.path.length) { // the way the engineer will walk
    ctx.save(); ctx.strokeStyle = 'rgba(242,210,122,.45)'; ctx.lineWidth = 2; ctx.setLineDash([4, 6]); ctx.beginPath();
    let [x, y] = scr(p.x, p.y); ctx.moveTo(x, y);
    for (const q of job.path) { [x, y] = scr(q[0] + 0.5, q[1] + 0.5); ctx.lineTo(x, y); }
    ctx.stroke(); ctx.restore();
  }
});
let beams = [];
function beam(ax, ay, bx, by, now, a = 1) {
  const [x0, y0, S] = scr(ax, ay), [x1, y1] = scr(bx, by), dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const [w, col] of [[S * 0.22, `rgba(80,220,255,${0.16 * a})`], [S * 0.09, `rgba(150,240,255,${0.5 * a})`], [S * 0.03, `rgba(255,255,255,${0.9 * a})`]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0);
    const n = Math.max(4, Math.round(L / 18));
    for (let i = 1; i <= n; i++) { const t = i / n, wob = Math.sin(t * 9 - now / 70) * S * 0.07 * Math.sin(t * Math.PI); ctx.lineTo(x0 + dx * t + nx * wob, y0 + dy * t + ny * wob); }
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(150,240,255,${0.35 * a})`; ctx.beginPath(); ctx.arc(x1, y1, S * (0.22 + 0.05 * Math.sin(now / 90)), 0, 7); ctx.fill();
  ctx.restore();
}
// a flash of the beam when something is built or picked up far away
{ const place = K.api.place;
  K.api.place = function (type, x, y, dir) { const r = place.apply(this, arguments); if (r && r.ok && FAR_HAND && dist(x, y) > NEAR.mine + 1) beams.push({ x: x + 0.5, y: y + 0.5, t: performance.now() }); return r; }; }

// ---------- Gather ----------
function inView(e) { const [x, y, S] = scr(e.x + e.w / 2, e.y + e.h / 2); return x > -S && y > -S && x < innerWidth + S && y < innerHeight + S; }
const handy = e => FAR_HAND || (() => { const p = G.player, dx = Math.max(e.x - p.x, 0, p.x - (e.x + e.w)), dy = Math.max(e.y - p.y, 0, p.y - (e.y + e.h)); return Math.hypot(dx, dy) <= NEAR.build; })();
// one machine: take what it made, then fuel a burner up to 10 with what it burns, else coal, else wood
// machines an inserter empties: their goods are already on the way somewhere, so Gather and a tap leave them alone
function fedOn() { const P = G.planet, out = new Set(); for (const i of P.ents.values()) if (i.k === 'inserter') { const n = inserterEnds(i), e = P.entAt(n.sx, n.sy); if (e) out.add(e); } return out; }
function serve(e, got, fed, busy = fedOn()) {
  let did = false; if (!handy(e)) return false;
  const flash = () => { did = true; if (FAR_HAND) beams.push({ x: e.x + e.w / 2, y: e.y + e.h / 2, t: performance.now() }); };
  if (e.k !== 'chest' && e.k !== 'hub' && e.out && e.out.n >= 1 && !busy.has(e)) {
    const r = K.api.take(e.x, e.y);
    if (r.ok && r.took) for (const k in r.took) { got[k] = (got[k] || 0) + r.took[k]; flash(); }
  }
  if (BUILD[e.type] && BUILD[e.type].burner) {
    const have = e.fuel ? e.fuel.n : 0, cap = e.k === 'inserter' ? 5 : 10;
    const item = e.fuel && e.fuel.n > 0 ? e.fuel.item : ['coal', 'wood'].find(k => G.inv[k] > 0);
    if (have < cap && item && G.inv[item] > 0) { const r = K.api.insert(e.x, e.y, item, Math.ceil(cap - have)); if (r.ok) { fed[item] = (fed[item] || 0) + r.inserted; flash(); } }
  }
  return did;
}
function say(got, fed) {
  const list = o => Object.entries(o).map(([k, v]) => `${Math.floor(v)} ${K.esc(K.name(k).toLowerCase())}`).join(', ');
  const a = Object.keys(got).length, b = Object.keys(fed).length;
  K.toast((a ? `<b>Took</b> ${list(got)}` : '') + (a && b ? '<br>' : '') + (b ? `<b>Fuelled</b> ${list(fed)}` : ''), 2200);
}
function gather() {
  const got = {}, fed = {}; let any = false;
  const mine = [...G.planet.ents.values()].filter(e => e.k !== 'rival' && (FAR_HAND ? inView(e) : handy(e)));
  const busy = fedOn(); for (const e of mine) any = serve(e, got, fed, busy) || any;
  if (!any) { K.toast(mine.length ? 'Nothing to take yet.' : FAR_HAND ? 'No machines in view.' : 'No machines close by.', 1500); K.sfx('deny'); return; }
  K.sfx('craft'); say(got, fed);
}

// ---------- Long lines: the view follows a belt dragged to the edge of the screen ----------
PLUG.frame.push(dt => {
  if (OFF || !flags.edge || !ui.mouse.l || !ui.drag || !ui.cursor || ui.drag.ghosts || !document.body.classList.contains('touch')) return;
  const B = BUILD[ui.cursor]; if (!B || !['belt', 'pipe', 'rail', 'road', 'wall'].includes(B.kind) || B.tunnel) return;
  const x = ui.mouse.x, y = ui.mouse.y, W = innerWidth, H = innerHeight, m = 46, push = (d, lim) => (d < lim ? (lim - d) / lim : 0);
  const vx = push(W - x, m) - push(x, m), vy = push(H - y, 150) - push(y, 96); if (!vx && !vy) return;
  const sp = 9 * 32 * K.cam.zoom * dt; // up to 9 tiles a second
  if (!ui.free) { ui.free = { x: K.cam.x, y: K.cam.y }; ui.freeOn = G.planet; ui.pan = null; }
  ui.free.x += vx * sp / (32 * K.cam.zoom); ui.free.y += vy * sp / (32 * K.cam.zoom); K.cam.x = ui.free.x; K.cam.y = ui.free.y;
  K.aimAt(x, y);
});

// ---------- Map: the land around, a tap looks there ----------
const mapBox = document.createElement('div'); mapBox.id = 'easeMap'; mapBox.hidden = true;
mapBox.innerHTML = '<div class="card"><div class="mh"><b>Map</b><span>Tap a spot to look there</span><button class="btn" aria-label="Close">×</button></div><canvas></canvas></div>';
document.body.appendChild(mapBox);
const mapCv = mapBox.querySelector('canvas'), mapOff = document.createElement('canvas');
const SPAN = 96; let mapAt = null; // tiles shown across; the tile at the top-left corner
function drawMap() {
  const P = G.planet, p = G.player, n = SPAN; if (!P.rgb) return;
  const x0 = Math.max(0, Math.min(P.W - n, Math.floor(p.x - n / 2))), y0 = Math.max(0, Math.min(P.H - n, Math.floor(p.y - n / 2))); mapAt = { x0, y0 };
  mapOff.width = mapOff.height = n; const c = mapOff.getContext('2d'), im = c.createImageData(n, n), d = im.data;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const tx = x0 + x, ty = y0 + y, o = (y * n + x) * 4; if (!P.inb(tx, ty)) { d[o + 3] = 255; continue; }
    const k = P.idx(tx, ty); let r = P.rgb[k * 4], g = P.rgb[k * 4 + 1], b = P.rgb[k * 4 + 2];
    if (P.ore[k] && ORE_COL[P.ore[k]]) { const m = ORE_COL[P.ore[k]][1]; r = parseInt(m.slice(1, 3), 16); g = parseInt(m.slice(3, 5), 16); b = parseInt(m.slice(5, 7), 16); }
    else if (P.feat[k] === 1) { r = r * 0.55; g = g * 0.7; b = b * 0.5; }
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  for (const e of P.ents.values()) { c.fillStyle = e.k === 'rival' ? '#e0483c' : '#ffd866'; c.fillRect(e.x - x0, e.y - y0, e.w || 1, e.h || 1); }
  const px = Math.min(innerWidth - 40, innerHeight - 220, 420), dpr = Math.min(2, devicePixelRatio || 1);
  mapCv.style.width = mapCv.style.height = px + 'px'; mapCv.width = mapCv.height = px * dpr;
  const g2 = mapCv.getContext('2d'), s = px * dpr / n; g2.imageSmoothingEnabled = false; g2.drawImage(mapOff, 0, 0, px * dpr, px * dpr);
  const S = 32 * K.cam.zoom, vw = innerWidth / S, vh = innerHeight / S;
  g2.strokeStyle = 'rgba(255,255,255,.85)'; g2.lineWidth = 1.5 * dpr; g2.strokeRect((K.cam.x - vw / 2 - x0) * s, (K.cam.y - vh / 2 - y0) * s, vw * s, vh * s);
  g2.fillStyle = '#fff'; g2.strokeStyle = '#000'; g2.lineWidth = dpr; g2.beginPath(); g2.arc((p.x - x0) * s, (p.y - y0) * s, 3.5 * dpr, 0, 7); g2.fill(); g2.stroke();
}
let mapT = 0;
PLUG.frame.push(dt => { if (mapBox.hidden) return; if (ui.demo || G.flight) { mapBox.hidden = true; return; } mapT += dt; if (mapT > 0.5) { mapT = 0; drawMap(); } });
mapBox.addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  if (e.target === mapCv && mapAt) {
    const r = mapCv.getBoundingClientRect(), tx = mapAt.x0 + (e.clientX - r.left) / r.width * SPAN, ty = mapAt.y0 + (e.clientY - r.top) / r.height * SPAN;
    ui.free = { x: tx, y: ty }; ui.freeOn = G.planet; ui.pan = null; K.cam.x = tx; K.cam.y = ty; K.sfx('pick');
  }
  mapBox.hidden = true;
});
for (const t of ['touchstart', 'touchend', 'click']) mapBox.addEventListener(t, e => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }, { passive: false });

// ---------- the panel ----------
const css = document.createElement('style');
css.textContent = `#tGather{grid-column:1/-1;border-color:#55c8e0;color:#aeeaf6}
#tGather[hidden],#tMap[hidden]{display:none}
#tMap{border-color:#55c8e0;color:#aeeaf6}\nbody.touch #tbtns .ease{font-size:13px;padding:6px 2px}
body:not(.touch) #tbtns{display:flex;position:fixed;right:14px;bottom:calc(150px*var(--ui,1));gap:8px;z-index:3}
body.padstrip:not(.touch) #tbtns{bottom:calc(194px*var(--ui,1))}
body:not(.touch) #tbtns>:not(.ease){display:none}
#easeMap{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45)}
#easeMap[hidden]{display:none}
#easeMap .card{padding:10px;border-radius:10px;background:rgba(18,14,10,.96);border:1px solid rgba(201,151,63,.5)}
#easeMap .mh{display:flex;align-items:center;gap:10px;margin-bottom:8px}#easeMap .mh b{font-size:17px;color:#f2d27a}#easeMap .mh span{flex:1;font-size:13px;color:#cdbf9f}
#easeMap .mh .btn{min-width:44px;min-height:40px}#easeMap canvas{display:block;border-radius:6px;image-rendering:pixelated;touch-action:none}
#bCentre{position:fixed;left:10px;bottom:190px;z-index:5;min-height:34px;padding:4px 12px;font-size:13px;border-color:#55c8e0;color:#aeeaf6;background:rgba(14,30,36,.85)}
body:not(.touch) #bCentre{bottom:70px}
#bCentre[hidden],body.demo #bCentre{display:none}
.tryrow{display:flex;gap:12px;align-items:center;padding:10px 2px;border-bottom:1px solid rgba(201,151,63,.18)}
.tryrow b{display:block;font-size:15px}.tryrow span{display:block;font-size:13px;color:#cdbf9f;margin-top:2px}
.tryrow .btn{min-width:62px;min-height:44px;flex:none}.tryrow .btn.on{border-color:#55c8e0;color:#aeeaf6;background:rgba(20,60,72,.7)}`;
document.head.appendChild(css);
const btnG = document.createElement('button'); btnG.className = 'btn ease'; btnG.id = 'tGather'; btnG.textContent = 'Gather'; btnG.hidden = true;
btnG.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); gather(); });
const btnM = document.createElement('button'); btnM.className = 'btn ease'; btnM.id = 'tMap'; btnM.textContent = 'Map'; btnM.hidden = true;
btnM.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); mapBox.hidden = false; mapT = 0; drawMap(); });
const tb = document.getElementById('tbtns'); tb.insertBefore(btnM, tb.firstChild); tb.insertBefore(btnG, tb.firstChild);
// back to the engineer after looking around
const btnC = document.createElement('button'); btnC.className = 'btn'; btnC.id = 'bCentre'; btnC.textContent = 'Back to me'; btnC.hidden = true;
btnC.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); ui.free = null; ui.panBack = performance.now() + 900; });
document.body.appendChild(btnC);
PLUG.frame.push(() => { const far = !!ui.free && Math.hypot(ui.free.x - G.player.x, ui.free.y - G.player.y) > 3; if (btnC.hidden === far) btnC.hidden = !far; });
const row = ([k, n, d]) => `<div class="tryrow"><button class="btn${flags[k] ? ' on' : ''}" data-act="ease:${k}">${flags[k] ? 'On' : 'Off'}</button><div><b>${n}</b><span class="keep">${d}</span></div></div>`;
PLUG.wins.helpers = () => ({ title: 'Helpers', html: IDEAS.map(row).join('') +
  MORE.map(row).join('') +
  `<div class="confirm" style="margin-top:12px"><button class="btn" data-act="ease:none">All off</button><button class="btn" data-act="ease:all">All on</button></div>` });
PLUG.acts.push(act => {
  if (act === 'ease:open') { K.openWin('helpers'); return true; }
  if (!/^ease:/.test(act)) return false;
  const k = act.slice(5); stop();
  if (k === 'none' || k === 'all') for (const [id] of IDEAS.concat(MORE)) flags[id] = k === 'all'; else flags[k] = !flags[k];
  apply(); K.renderWin(true); return true;
});
PLUG.start.push(() => { job = null; });
if (!OFF) PLUG.menu.push(() => '<button class="btn" data-act="ease:open">Helpers</button>');
apply();
window.KARDASHEV.helpers = { flags, apply, gather, job: () => job };
}
