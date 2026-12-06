// ============================================================
// The system view: a 3D look at the home system. It plays the flight
// of every rocket and shuttle, and (M key) lets you look around and
// travel between colonized planets. Canvas 2D with a perspective camera.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, { G, ui } = K;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sc = $('space'), sx = sc.getContext('2d'), box = $('spaceUI');
const view = { yaw: 0.7, pitch: 0.55, dist: 620, t: [0, 0, 0], sel: null, drag: null };
const SUN_R = 30, SCALE = 2;
const stars = Array.from({ length: 900 }, (_, i) => {
  const u = hash2(i, 1, 77) * 2 - 1, a = hash2(i, 2, 77) * 6.283, r = Math.sqrt(1 - u * u);
  return [r * Math.cos(a), u, r * Math.sin(a), 0.3 + hash2(i, 3, 77) * 0.9, hash2(i, 4, 77)];
});
// the asteroid belt between Velm and Gorr: mined asteroids disappear, in a scattered order
const BELT_IN = 112, BELT_OUT = 128;
const belt = Array.from({ length: 1100 }, (_, i) => ({ r: (BELT_IN + (BELT_OUT - BELT_IN) * (hash2(i, 5, 91) * 0.7 + hash2(i, 6, 91) * 0.3)) * SCALE, a: hash2(i, 7, 91) * 6.283, y: (hash2(i, 8, 91) - 0.5) * 7, s: 0.6 + hash2(i, 9, 91) * 1.6, k: hash2(i, 10, 91), tone: hash2(i, 11, 91) }));
const beltAt = (b, T) => { const a = b.a + T * (60 / (b.r / SCALE)); return [Math.cos(a) * b.r, b.y, Math.sin(a) * b.r]; };
const ease = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
function pos(p, T) { const i = PLANETS.indexOf(p), a = T * (60 / p.orbit) + i * 1.9; return [Math.cos(a) * p.orbit * SCALE, 0, Math.sin(a) * p.orbit * SCALE]; }
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, f = v => Math.round(clamp(k > 0 ? v + (255 - v) * k : v * (1 + k), 0, 255)); return `rgb(${f(r)},${f(g)},${f(b)})`; }

let W = 0, H = 0, F = 1;
function project(p) {
  const x = p[0] - view.t[0], y = p[1] - view.t[1], z = p[2] - view.t[2];
  const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
  const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
  const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp + view.dist;
  if (z2 < 2) return null;
  return { x: W / 2 + x1 * F / z2, y: H / 2 - y2 * F / z2, s: F / z2, z: z2 };
}
function dirProject(d) {
  const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
  const x1 = d[0] * cy - d[2] * sy, z1 = d[0] * sy + d[2] * cy, y2 = d[1] * cp - z1 * sp, z2 = d[1] * sp + z1 * cp;
  if (z2 < 0.05) return null; return { x: W / 2 + x1 / z2 * F, y: H / 2 - y2 / z2 * F };
}

// the flight clock: sim seconds -> orbital time, with months passing during the trip
function flightT(f, t) { return (G.time - (f.t - t)) * 0.05 + 1.4 * ease(clamp((t - FLIGHT.up) / (FLIGHT.arrive - FLIGHT.up))); }
function flightPath(f) {
  const A = pos(PLANET[f.from], flightT(f, FLIGHT.up)), B = pos(PLANET[f.dest], flightT(f, FLIGHT.arrive));
  const m = [(A[0] + B[0]) / 2, 0, (A[2] + B[2]) / 2], d = Math.hypot(A[0] - B[0], A[2] - B[2]), ml = Math.hypot(m[0], m[2]) || 1;
  const C = [m[0] + m[0] / ml * d * 0.25, d * 0.35 + 30, m[2] + m[2] / ml * d * 0.25];
  return u => { const a = 1 - u; return [a * a * A[0] + 2 * a * u * C[0] + u * u * B[0], a * a * A[1] + 2 * a * u * C[1] + u * u * B[1], a * a * A[2] + 2 * a * u * C[2] + u * u * B[2]]; };
}

function drawSphere(p, R, col, sun, ring) {
  let lx = sun.x - p.x, ly = sun.y - p.y; const l = Math.hypot(lx, ly) || 1; lx /= l; ly /= l;
  const g = sx.createRadialGradient(p.x + lx * R * 0.45, p.y + ly * R * 0.45, R * 0.05, p.x, p.y, R * 1.05);
  g.addColorStop(0, shade(col, 0.45)); g.addColorStop(0.45, col); g.addColorStop(0.85, shade(col, -0.65)); g.addColorStop(1, shade(col, -0.85));
  sx.fillStyle = g; sx.beginPath(); sx.arc(p.x, p.y, R, 0, 7); sx.fill();
  // thin atmosphere on the lit limb
  sx.strokeStyle = 'rgba(200,230,255,.25)'; sx.lineWidth = Math.max(1, R * 0.06); sx.beginPath(); sx.arc(p.x, p.y, R, Math.atan2(ly, lx) - 1.2, Math.atan2(ly, lx) + 1.2); sx.stroke();
  if (ring) { sx.strokeStyle = ring; sx.lineWidth = 2; sx.beginPath(); sx.arc(p.x, p.y, R + 6, 0, 7); sx.stroke(); }
}

function render(dt) {
  const f = G.flight, flying = f && f.t >= FLIGHT.up - 0.6 && f.t < FLIGHT.arrive;
  const u = f ? clamp((f.t - FLIGHT.up) / (FLIGHT.arrive - FLIGHT.up)) : 0;
  const T = flying ? flightT(f, f.t) : G.time * 0.05;
  W = sc.clientWidth; H = sc.clientHeight; const D = Math.min(2, devicePixelRatio || 1);
  if (sc.width !== W * D || sc.height !== H * D) { sc.width = W * D; sc.height = H * D; }
  sx.setTransform(D, 0, 0, D, 0, 0); F = Math.min(W, H) * 0.95;
  let path = null, rocket = null;
  if (flying) {
    // the camera rides with the rocket: close at launch, wide in transit, close again at arrival
    path = flightPath(f); rocket = path(ease(u));
    const A = pos(PLANET[f.from], T), B = pos(PLANET[f.dest], T);
    const tgt = u < 0.2 ? mix3(A, rocket, u / 0.2) : u > 0.75 ? mix3(rocket, B, (u - 0.75) / 0.25) : rocket;
    view.t = tgt;
    view.dist = u < 0.25 ? mix(90, 520, ease(u / 0.25)) : u > 0.7 ? mix(520, 34, ease((u - 0.7) / 0.3)) : 520;
    view.yaw += dt * 0.12; view.pitch = mix(0.35, 0.6, Math.sin(u * Math.PI));
  } else {
    const sel = view.sel && PLANET[view.sel], tgt = sel ? pos(sel, T) : [0, 0, 0];
    view.t = mix3(view.t, tgt, clamp(dt * 4));
    if (!view.drag) view.yaw += dt * 0.03;
  }
  // background
  const bg = sx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.8); bg.addColorStop(0, '#0d0b14'); bg.addColorStop(1, '#030206');
  sx.fillStyle = bg; sx.fillRect(0, 0, W, H);
  for (const s of stars) { const p = dirProject(s); if (!p) continue; sx.fillStyle = `rgba(${200 + s[4] * 55},${210 + s[4] * 30},255,${s[3] * (0.6 + 0.4 * Math.sin(G.time * 2 + s[4] * 50))})`; sx.fillRect(p.x, p.y, s[3] * 1.6, s[3] * 1.6); }
  // orbits
  for (const p of PLANETS) {
    if (G.dyson && G.dyson.planets.includes(p.id)) continue;
    sx.strokeStyle = colonized(p.id) ? 'rgba(232,194,114,.45)' : 'rgba(201,151,63,.2)'; sx.lineWidth = 1; sx.beginPath(); let first = true;
    for (let i = 0; i <= 96; i++) { const a = i / 96 * 6.283, q = project([Math.cos(a) * p.orbit * SCALE, 0, Math.sin(a) * p.orbit * SCALE]); if (!q) { first = true; continue; } if (first) sx.moveTo(q.x, q.y); else sx.lineTo(q.x, q.y); first = false; }
    sx.stroke();
  }
  const sun = project([0, 0, 0]) || { x: W / 2, y: H / 2, s: 1, z: 1 };
  drawBelt(T);
  // bodies, far to near
  const gone = (G.dyson && G.dyson.planets) || [];
  const bodies = PLANETS.filter(p => !gone.includes(p.id)).map(p => ({ p, q: project(pos(p, T)) })).filter(b => b.q);
  bodies.push({ sun: true, q: sun });
  if (rocket) { const q = project(rocket); if (q) bodies.push({ rocket: true, q }); }
  bodies.sort((a, b) => b.q.z - a.q.z);
  const hits = [];
  for (const b of bodies) {
    const q = b.q;
    if (b.sun) {
      const R = SUN_R * q.s, g = sx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R * 3.2);
      g.addColorStop(0, 'rgba(255,248,220,1)'); g.addColorStop(0.28, 'rgba(255,200,90,.95)'); g.addColorStop(0.35, 'rgba(240,140,50,.45)'); g.addColorStop(1, 'rgba(220,90,20,0)');
      sx.fillStyle = g; sx.beginPath(); sx.arc(q.x, q.y, R * 3.2, 0, 7); sx.fill();
      // the Dyson swarm and sphere: glinting collectors, then a lattice that closes over the sun
      const d = G.dyson; if (d && (d.swarm || d.planets.length || d.asteroids)) {
        const done = sphereDone(), n = Math.min(400, d.swarm);
        for (let i = 0; i < n; i++) { const a = i * 2.399 + G.time * (0.05 + (i % 7) * 0.01), e = Math.sin(i * 12.9898) * 1.2, rr2 = R * (1.9 + (i % 5) * 0.12); sx.fillStyle = `rgba(255,220,140,${0.5 + 0.5 * Math.sin(G.time * 3 + i)})`; sx.fillRect(q.x + Math.cos(a) * rr2 * Math.cos(e), q.y + Math.sin(e) * rr2 * 0.9 + Math.sin(a) * rr2 * 0.25, 2, 2); }
        if (done > 0.3) { sx.strokeStyle = `rgba(232,194,114,${Math.min(0.85, (done - 0.3) * 1.3)})`; sx.lineWidth = 1.2; const RR = R * 2.1;
          for (let k = 0; k < 8; k++) { sx.beginPath(); sx.ellipse(q.x, q.y, RR, RR * Math.abs(Math.cos(k / 8 * Math.PI + G.time * 0.05)), 0, 0, 7); sx.stroke(); }
          sx.beginPath(); sx.arc(q.x, q.y, RR, 0, 7); sx.stroke();
          if (done >= 1) { sx.fillStyle = 'rgba(40,30,10,.55)'; sx.beginPath(); sx.arc(q.x, q.y, RR, 0, 7); sx.fill(); } }
      }
    } else if (b.rocket) {
      // trail behind the ship
      sx.strokeStyle = 'rgba(255,210,140,.75)'; sx.lineWidth = 2; sx.beginPath(); let first = true;
      for (let i = 0; i <= 40; i++) { const k = ease(u) * i / 40, r = project(path(k)); if (!r) continue; if (first) sx.moveTo(r.x, r.y); else sx.lineTo(r.x, r.y); first = false; }
      sx.stroke();
      const g = sx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,200,120,.8)'); g.addColorStop(1, 'rgba(255,120,40,0)');
      sx.fillStyle = g; sx.beginPath(); sx.arc(q.x, q.y, 16, 0, 7); sx.fill();
    } else {
      const p = b.p, R = Math.max(3, p.r * 1.6 * q.s), here = p.id === G.player.w && !flying;
      drawSphere(q, R, p.color, sun, here ? '#f2d27a' : colonized(p.id) ? 'rgba(120,255,160,.7)' : view.sel === p.id ? 'rgba(255,255,255,.6)' : null);
      sx.font = `600 ${Math.round(clamp(12 + R * 0.08, 12, 22))}px Barlow Condensed, sans-serif`; sx.textAlign = 'center'; sx.textBaseline = 'top';
      sx.fillStyle = 'rgba(0,0,0,.6)'; sx.fillText(p.name, q.x + 1, q.y + R + 7); sx.fillStyle = colonized(p.id) ? '#f2e3bd' : '#b9a98a'; sx.fillText(p.name, q.x, q.y + R + 6);
      hits.push({ id: p.id, x: q.x, y: q.y, r: R + 12 });
    }
  }
  view.hits = hits;
  // flight caption and fade at the ends
  const cap = $('spaceCap');
  if (flying) {
    const from = PLANET[f.from].name, to = PLANET[f.dest].name, days = Math.round(ease(u) * (f.kind === 'shuttle' ? 90 : 212));
    cap.innerHTML = `<b>${f.kind === 'shuttle' ? 'Shuttle' : 'Colony rocket'}</b> ${esc(from)} → ${esc(to)} · day ${days}${u > 0.85 ? ' · entering orbit' : u < 0.12 ? ' · leaving orbit' : ''}`;
    cap.style.display = 'block';
    let a = 1; if (f.t < FLIGHT.up) a = clamp((f.t - (FLIGHT.up - 0.6)) / 0.6); else if (u > 0.94) a = clamp((1 - u) / 0.06);
    sc.style.opacity = a; box.style.opacity = a;
  } else { cap.style.display = 'none'; sc.style.opacity = 1; box.style.opacity = 1; }
}

function beltLeft() { return G.dyson ? clamp(1 - G.dyson.asteroids / SPHERE.belt) : 1; }
function drawBelt(T) {
  const left = beltLeft();
  // a faint dust band, so the belt reads even when mined out
  for (const [rad, a] of [[BELT_IN + 4, 0.08], [(BELT_IN + BELT_OUT) / 2, 0.12], [BELT_OUT - 4, 0.08]]) {
    sx.strokeStyle = `rgba(170,150,120,${a * (0.4 + 0.6 * left)})`; sx.lineWidth = 3; sx.beginPath(); let first = true;
    for (let i = 0; i <= 120; i++) { const t = i / 120 * 6.283, q = project([Math.cos(t) * rad * SCALE, 0, Math.sin(t) * rad * SCALE]); if (!q) { first = true; continue; } if (first) sx.moveTo(q.x, q.y); else sx.lineTo(q.x, q.y); first = false; }
    sx.stroke();
  }
  for (const b of belt) {
    if (b.k > left) continue;
    const q = project(beltAt(b, T)); if (!q) continue;
    const z = clamp(b.s * q.s * 2.2, 1, 4.5); sx.fillStyle = b.tone < 0.6 ? '#8d8172' : b.tone < 0.85 ? '#a3876a' : '#6f7682'; sx.fillRect(q.x - z / 2, q.y - z / 2, z, z);
  }
  // label on the near side of the belt
  const la = Math.atan2(-Math.cos(view.yaw), Math.sin(view.yaw)), lq = project([Math.cos(la) * BELT_OUT * SCALE, 0, Math.sin(la) * BELT_OUT * SCALE]);
  if (lq) { sx.font = '600 13px Barlow Condensed, sans-serif'; sx.textAlign = 'center'; sx.textBaseline = 'top'; sx.fillStyle = 'rgba(200,180,150,.75)'; sx.fillText(`Asteroid belt${G.dyson && G.dyson.asteroids ? ` · ${Math.round((1 - left) * 100)}% mined` : ''}`, lq.x, lq.y + 6); }
  drawMiners(T);
}
// mining ships: out from Ember to an asteroid, a while at the rock with the cutters on, then home with ore
function drawMiners(T) {
  const ships = (G.dyson && G.dyson.ships) || 0, left = beltLeft(); if (!ships || left <= 0) return;
  const home = pos(PLANET.home, T), now = performance.now() / 1000, n = Math.min(ships, 40), live = belt.filter(b => b.k <= left); if (!live.length) return;
  for (let j = 0; j < n; j++) {
    const c = now / 14 + j * 0.618, ph = c % 1, trip = Math.floor(c), b = live[(j * 37 + trip * 11) % live.length], A = beltAt(b, T);
    const out = A.map((v, i) => v + (i === 1 ? 4 : 0)), lift = [(home[0] + out[0]) / 2, 25 + (j % 5) * 4, (home[2] + out[2]) / 2];
    const curve = u => { const a = 1 - u; return [0, 1, 2].map(i => a * a * home[i] + 2 * a * u * lift[i] + u * u * out[i]); };
    let P, back = false, mining = false;
    if (ph < 0.3) P = curve(ease(ph / 0.3));
    else if (ph < 0.65) { P = out; mining = true; }
    else { P = curve(ease(1 - (ph - 0.65) / 0.35)); back = true; }
    const q = project(P); if (!q) continue;
    if (mining) {
      const r = project(A); if (r && Math.sin(now * 20 + j) > -0.3) { sx.strokeStyle = 'rgba(140,230,255,.85)'; sx.lineWidth = 1.2; sx.beginPath(); sx.moveTo(q.x, q.y); sx.lineTo(r.x, r.y); sx.stroke();
        sx.fillStyle = 'rgba(255,220,150,.9)'; for (let k = 0; k < 3; k++) sx.fillRect(r.x + Math.sin(now * 13 + k * 2 + j) * 4, r.y + Math.cos(now * 11 + k * 3 + j) * 3, 1.5, 1.5); }
    } else {
      // a short exhaust trail behind
      const u = ph < 0.3 ? ease(ph / 0.3) : ease(1 - (ph - 0.65) / 0.35), tq = project(curve(clamp(u + (back ? 0.05 : -0.05))));
      if (tq) { sx.strokeStyle = back ? 'rgba(255,170,90,.6)' : 'rgba(160,220,255,.55)'; sx.lineWidth = 1.5; sx.beginPath(); sx.moveTo(tq.x, tq.y); sx.lineTo(q.x, q.y); sx.stroke(); }
    }
    sx.fillStyle = back ? '#ffcf8a' : '#e8f6ff'; sx.beginPath(); sx.arc(q.x, q.y, clamp(q.s * 1.4, 1.5, 3.2), 0, 7); sx.fill();
  }
}

// ---------- the info panel when looking around ----------
function panel() {
  const p = view.sel && PLANET[view.sel], el = $('spaceInfo');
  const beltTxt = G.dyson && (G.dyson.ships || G.dyson.asteroids) ? `<p class="mute">Asteroid belt: ${Math.round(G.dyson.asteroids / SPHERE.belt * 100)}% mined by ${G.dyson.ships || 0} mining ship${G.dyson.ships === 1 ? '' : 's'}.</p>` : `<p class="mute">Between Velm and Gorr lies the asteroid belt. Mining ships (Asteroid mining, 256 launches) strip it for the Dyson sphere.</p>`;
  if (!p) { el.innerHTML = `<b>The home system</b><p>Drag to turn, scroll to zoom. Pick a planet for details.</p>${beltTxt}`; return; }
  const here = p.id === G.player.w, col = colonized(p.id), space = G.tech.done['rocketry'];
  let act = '';
  if (here) act = '<p class="ok">You are here.</p>';
  else if (col) { const why = travelCheck(p.id); act = why ? `<p class="mute">${esc(why)}</p>` : `<button class="btn primary" data-go="${p.id}">Fly the shuttle to ${esc(p.name)}</button>`; }
  else if (space) act = `<p class="mute">No colony yet. Build a rocket silo, fill it with 20 rocket parts and a colony pod, then launch at ${esc(p.name)}.</p>`;
  else act = `<p class="mute">Visible from the start. Colonization missions unlock in the Space Age.</p>`;
  el.innerHTML = `<b>${esc(p.name)}</b><p>${esc(p.about || '')}</p><p class="mute">Orbit ${p.orbit} · ${col ? 'colonized' : 'uncolonized'}</p>${act}`;
}
let shown = false;
function open(sel) { ui.system = true; view.sel = sel || G.player.w; view.dist = 420; K.closeWin(); panel(); }
function close() { ui.system = false; }
$('spaceX').onclick = close;
$('spaceInfo').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; const why = travel(b.dataset.go); if (why) K.toast(esc(why), 3000); else { close(); K.sfx('place'); } });
sc.addEventListener('pointerdown', e => { if (G.flight) return; view.drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: false }; sc.setPointerCapture(e.pointerId); });
sc.addEventListener('pointermove', e => { const d = view.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 4) d.moved = true; view.yaw = d.yaw + dx * 0.006; view.pitch = clamp(d.pitch + dy * 0.005, 0.05, 1.45); });
sc.addEventListener('pointerup', e => {
  const d = view.drag; view.drag = null; if (!d || d.moved) return;
  const r = sc.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const h = (view.hits || []).find(h => Math.hypot(h.x - x, h.y - y) < h.r); view.sel = h ? h.id : null; panel(); K.sfx('pick');
});
sc.addEventListener('wheel', e => { e.preventDefault(); if (!G.flight) view.dist = clamp(view.dist * (e.deltaY > 0 ? 1.12 : 0.9), 60, 1400); }, { passive: false });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.system) { close(); e.stopPropagation(); } }, true);

let panelT = 0;
function frame(dt) {
  const f = G.flight, active = (f && f.t >= FLIGHT.up - 0.6 && f.t < FLIGHT.arrive) || (ui.system && !f);
  if (f && ui.system) ui.system = false;
  if (active !== shown) { shown = active; sc.style.display = box.style.display = active ? 'block' : 'none'; $('spaceInfo').style.display = $('spaceX').style.display = f ? 'none' : ''; }
  if (!active) return;
  render(dt);
  if (!f && (panelT += dt) > 0.5) { panelT = 0; panel(); }
}
K.space = { open, close, frame, view };
}
