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
// orbital platforms: a small circle round the planet they park over, or on their way between two places
function locPos(loc, T) { if (loc === 'belt') { const a = T * 0.5 + 2.2; return [Math.cos(a) * PLAT_BELT.orbit * SCALE, 0, Math.sin(a) * PLAT_BELT.orbit * SCALE]; } return PLANET[loc] ? pos(PLANET[loc], T) : [0, 0, 0]; }
function platPos3(pid, T) {
  const s = platOf(pid); if (!s) return [0, 0, 0];
  if (s.at) { const c = locPos(s.at, T), a = T * 6 + s.n * 2.1, r = s.at === 'belt' ? 10 : PLANET[s.at].r * 1.6 + 9; return [c[0] + Math.cos(a) * r, 3 + Math.sin(a * 0.7) * 2, c[2] + Math.sin(a) * r]; }
  const A = locPos(s.from, T), B = locPos(s.to, T), k = s.prog, m = mix3(A, B, k); m[1] += Math.sin(k * Math.PI) * 18; return m;
}
function pos(p, T) { if (p.plat) return platPos3(p.id, T); const i = PLANETS.indexOf(p), a = T * (60 / p.orbit) + i * 1.9; return [Math.cos(a) * p.orbit * SCALE, 0, Math.sin(a) * p.orbit * SCALE]; }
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

// a turning surface for each planet: noise continents and cloud bands in its own colours, wrapped around the disc
const TEX = {};
function planetTex(id, col) {
  if (TEX[id]) return TEX[id]; const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
  const n = parseInt(col.slice(1), 16), r0 = n >> 16, g0 = (n >> 8) & 255, b0 = n & 255, seed = [...id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 997, gas = id === 'gorr' || !!(PLANET[id] && PLANET[id].gas), sea = id === 'home', lava = traitOf(id) === 'lava', cold = traitOf(id) === 'ice';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = x / W * 6.283, cx = Math.cos(a) * 3, cz = Math.sin(a) * 3; // sample on a cylinder so the seam does not show
    let v = gas ? (Math.sin(y / H * 26 + fbm(cx + seed, y / 22 + cz, 3, 2) * 1.2) * 0.4 + fbm(cx * 2 + seed, y / 9, 3, 2) * 0.4) : fbm(cx + seed, cz + y / 20, 4, 2) * 1.6 + fbm(cx * 3 + seed, y / 7 + cz * 3, 3, 2) * 0.5;
    const k = Math.max(-0.55, Math.min(0.5, v * 0.55)), lat = Math.abs(y / H - 0.5) * 2, ice = !gas && !lava && lat > (cold ? 0.55 : 0.86) ? Math.min(1, (lat - (cold ? 0.55 : 0.86)) * 5) : 0, o = (y * W + x) * 4;
    const f = c2 => Math.max(0, Math.min(255, k > 0 ? c2 + (255 - c2) * k * 0.6 : c2 * (1 + k)));
    if (lava && (Math.abs(v) < 0.05 || v < -0.45)) { const hot = Math.abs(v) < 0.05 ? 1 - Math.abs(v) / 0.05 : 0.7; im.data[o] = 180 + 75 * hot; im.data[o + 1] = 60 + 120 * hot; im.data[o + 2] = 20 + 40 * hot; im.data[o + 3] = 255; continue; }
    if (sea && v < -0.08) { const d = Math.min(1, -v); im.data[o] = 40 - d * 20 + 215 * ice; im.data[o + 1] = 92 - d * 30 + 163 * ice; im.data[o + 2] = 140 - d * 20 + 115 * ice; im.data[o + 3] = 255; continue; }
    im.data[o] = f(r0) + (255 - f(r0)) * ice; im.data[o + 1] = f(g0) + (255 - f(g0)) * ice; im.data[o + 2] = f(b0) + (255 - f(b0)) * ice; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); return TEX[id] = c;
}
function drawSphere(p, R, col, sun, ring, id) {
  let lx = sun.x - p.x, ly = sun.y - p.y; const l = Math.hypot(lx, ly) || 1; lx /= l; ly /= l;
  if (GFX.hd && id && R > 5) {
    const tex = planetTex(id, col), off = ((performance.now() / 1000) * 6 / Math.max(1, Math.sqrt(R))) % 1, w = R * 4;
    sx.save(); sx.beginPath(); sx.arc(p.x, p.y, R, 0, 7); sx.clip(); sx.imageSmoothingEnabled = true;
    for (let k = -1; k <= 1; k++) sx.drawImage(tex, p.x - R * 2 + (k - off) * w, p.y - R, w, R * 2);
    const g = sx.createLinearGradient(p.x + lx * R, p.y + ly * R, p.x - lx * R, p.y - ly * R); // day side, terminator, night side
    g.addColorStop(0, 'rgba(255,245,220,.25)'); g.addColorStop(0.4, 'rgba(0,0,10,0)'); g.addColorStop(0.62, 'rgba(0,0,12,.62)'); g.addColorStop(1, 'rgba(0,0,12,.96)');
    sx.fillStyle = g; sx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
    const lm = sx.createRadialGradient(p.x, p.y, R * 0.55, p.x, p.y, R); lm.addColorStop(0, 'rgba(0,0,12,0)'); lm.addColorStop(1, 'rgba(0,0,12,.5)');
    sx.fillStyle = lm; sx.fillRect(p.x - R, p.y - R, R * 2, R * 2); sx.restore();
    const a = sx.createRadialGradient(p.x, p.y, R * 0.92, p.x, p.y, R * 1.22); a.addColorStop(0, 'rgba(150,200,255,0)'); a.addColorStop(0.35, 'rgba(150,200,255,.28)'); a.addColorStop(1, 'rgba(150,200,255,0)');
    sx.save(); sx.globalCompositeOperation = 'lighter'; sx.fillStyle = a; sx.beginPath(); sx.arc(p.x + lx * R * 0.12, p.y + ly * R * 0.12, R * 1.22, 0, 7); sx.fill(); sx.restore();
    if (ring) { sx.strokeStyle = ring; sx.lineWidth = 2; sx.beginPath(); sx.arc(p.x, p.y, R + 6, 0, 7); sx.stroke(); }
    return;
  }
  const g = sx.createRadialGradient(p.x + lx * R * 0.45, p.y + ly * R * 0.45, R * 0.05, p.x, p.y, R * 1.05);
  g.addColorStop(0, shade(col, 0.45)); g.addColorStop(0.45, col); g.addColorStop(0.85, shade(col, -0.65)); g.addColorStop(1, shade(col, -0.85));
  sx.fillStyle = g; sx.beginPath(); sx.arc(p.x, p.y, R, 0, 7); sx.fill();
  // thin atmosphere on the lit limb
  sx.strokeStyle = 'rgba(200,230,255,.25)'; sx.lineWidth = Math.max(1, R * 0.06); sx.beginPath(); sx.arc(p.x, p.y, R, Math.atan2(ly, lx) - 1.2, Math.atan2(ly, lx) + 1.2); sx.stroke();
  if (ring) { sx.strokeStyle = ring; sx.lineWidth = 2; sx.beginPath(); sx.arc(p.x, p.y, R + 6, 0, 7); sx.stroke(); }
}


// ---------- the galaxy map: our corner of the galaxy, flat, seen from above ----------
const gal = { cx: 0, cy: 0, zoom: 13, sel: null, drag: null, hits: [] };
// the galaxy's picture, drawn once from the same density the stars are made from
let GIMG = null;
function galaxyImage() {
  if (GIMG) return GIMG;
  const N = 384, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), im = g.createImageData(N, N), GR = GAL.R * 1.1, top = galDensity(GAL.cx, GAL.cy);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = GAL.cx - GR + (i + 0.5) / N * GR * 2, y = GAL.cy - GR + (j + 0.5) / N * GR * 2, d = galDensity(x, y);
    const v = Math.min(1, Math.sqrt(d / top) * 1.15 + (hash2(i, j, 77) - 0.5) * 0.06 * Math.sqrt(d / top)), core = Math.min(1, d / top * 2), o = (j * N + i) * 4;
    im.data[o] = 120 + 135 * core; im.data[o + 1] = 110 + 100 * core; im.data[o + 2] = 190 - 40 * core; im.data[o + 3] = Math.round(255 * Math.min(1, v * 0.85));
  }
  g.putImageData(im, 0, 0); return (GIMG = c);
}
const gx = (x, y) => [W / 2 + (x - gal.cx) * gal.zoom, H / 2 + (y - gal.cy) * gal.zoom];
const starName = s => s.home ? 'the Hearth' : s.name;
// the star under a click: the nearest one within a few pixels, near or far
function galPick(px, py) {
  const x = gal.cx + (px - W / 2) / gal.zoom, y = gal.cy + (py - H / 2) / gal.zoom, r = Math.max(0.6, 14 / gal.zoom);
  let best = null, bd = 1e9; for (const s of starsNear(x, y, Math.min(r, 60))) { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
  return best ? best.id : null;
}
function renderGalaxy(dt, f, u) {
  const bg = sx.createRadialGradient(W * 0.3, H * 0.2, 0, W / 2, H / 2, Math.max(W, H)); bg.addColorStop(0, '#0f0c1a'); bg.addColorStop(1, '#030207');
  sx.fillStyle = bg; sx.fillRect(0, 0, W, H);
  const T = performance.now() / 1000;
  // during a courier jump the camera rides along
  let from = null, to = null, ship = null;
  if (f && f.jump) {
    from = starOf(f.from); to = starOf(f.dest); const k = ease(u);
    ship = [mix(from.x, to.x, k), mix(from.y, to.y, k)];
    gal.cx = mix(gal.cx, ship[0], clamp(dt * 3)); gal.cy = mix(gal.cy, ship[1], clamp(dt * 3)); gal.zoom = mix(gal.zoom, 22, clamp(dt * 2));
  }
  // the whole galaxy at true scale: a picture of its density, then the stars themselves as you zoom in
  const img = galaxyImage(), GR = GAL.R * 1.1, [ix, iy] = gx(GAL.cx - GR, GAL.cy - GR), isz = GR * 2 * gal.zoom;
  sx.save(); sx.globalAlpha = clamp(1.05 - Math.log2(Math.max(1, gal.zoom)) * 0.22, 0.22, 1); sx.globalCompositeOperation = 'lighter'; sx.drawImage(img, ix, iy, isz, isz); sx.restore();
  const vx0 = gal.cx - W / 2 / gal.zoom, vx1 = gal.cx + W / 2 / gal.zoom, vy0 = gal.cy - H / 2 / gal.zoom, vy1 = gal.cy + H / 2 / gal.zoom;
  const cells = (vx1 - vx0) * (vy1 - vy0) / (GAL.cell * GAL.cell), farOn = gal.zoom >= 1.1 && cells < 90000;
  const hits = [];
  if (farOn) {
    const big = gal.zoom >= 6, fade = clamp((gal.zoom - 1.1) / 2);
    starsInBox(vx0 - 2, vy0 - 2, vx1 + 2, vy1 + 2, s => {
      if (s.far === undefined) return;
      const [x, y] = gx(s.x, s.y), kd = starKind(s), own = settled(s.id);
      if (big) { const R = kd.r * clamp(gal.zoom / 13, 0.6, 1.6); const g = sx.createRadialGradient(x, y, 0, x, y, R * 3); g.addColorStop(0, kd.color); g.addColorStop(1, kd.color + '00'); sx.fillStyle = g; sx.beginPath(); sx.arc(x, y, R * 3, 0, 7); sx.fill(); sx.fillStyle = '#fff'; sx.beginPath(); sx.arc(x, y, R * 0.5, 0, 7); sx.fill(); }
      else { const r = 0.6 + kd.r * 0.25 * fade; sx.globalAlpha = 0.35 + 0.65 * fade; sx.fillStyle = kd.color; sx.fillRect(x - r, y - r, r * 2, r * 2); sx.globalAlpha = 1; }
      if (own && big) { sx.strokeStyle = 'rgba(120,255,160,.8)'; sx.lineWidth = 2; sx.beginPath(); sx.arc(x, y, kd.r * 4, 0, 7); sx.stroke(); sx.lineWidth = 1; }
      else if (own) { sx.fillStyle = 'rgba(120,255,160,.9)'; sx.fillRect(x - 1.6, y - 1.6, 3.2, 3.2); }
      const sp = starSphere(s.id); if (big && sp > 0) { sx.strokeStyle = 'rgba(242,210,122,.9)'; sx.lineWidth = 2; sx.beginPath(); sx.arc(x, y, kd.r * 2.6, -Math.PI / 2, -Math.PI / 2 + sp * 6.283); sx.stroke(); sx.lineWidth = 1; }
      if (gal.zoom > 11 || gal.sel === s.id) { sx.font = '600 12px Barlow Condensed, sans-serif'; sx.textAlign = 'center'; sx.textBaseline = 'top'; sx.fillStyle = own ? '#f2e3bd' : 'rgba(200,190,170,.7)'; sx.fillText(s.name, x, y + kd.r * 3 + 2); }
      if (gal.sel === s.id) { sx.strokeStyle = 'rgba(255,255,255,.7)'; sx.setLineDash([3, 3]); sx.beginPath(); sx.arc(x, y, Math.max(8, kd.r * 3.4), 0, 7); sx.stroke(); sx.setLineDash([]); }
    });
  }
  // settled stars: green when the map is too wide for single stars, so the spread reads as territory
  const set = settledStars();
  if (!farOn) { sx.fillStyle = 'rgba(120,255,160,.85)'; for (const s of set) { const [x, y] = gx(s.x, s.y); if (x > -4 && y > -4 && x < W + 4 && y < H + 4) sx.fillRect(x - 1.5, y - 1.5, 3, 3); } }
  // reach: a seed ship crosses this far from any settled star (drawn while it stays readable)
  const inView = set.filter(s => s.x > vx0 - 12 && s.x < vx1 + 12 && s.y > vy0 - 12 && s.y < vy1 + 12);
  if (gal.zoom >= 2.5 && inView.length <= 80) {
    sx.fillStyle = 'rgba(232,194,114,.04)'; sx.strokeStyle = 'rgba(232,194,114,.22)'; sx.lineWidth = 1; sx.setLineDash([4, 6]);
    for (const s of inView) { const [x, y] = gx(s.x, s.y); sx.beginPath(); sx.arc(x, y, GALAXY.reach * gal.zoom, 0, 7); sx.fill(); sx.stroke(); }
    sx.setLineDash([]);
  }
  // seed ships in flight
  const fleets = (G.galaxy && G.galaxy.fleets) || [], cheap = fleets.length > 150 || gal.zoom < 3;
  if (cheap) {
    sx.strokeStyle = 'rgba(140,220,255,.5)'; sx.fillStyle = 'rgba(200,240,255,.95)'; sx.beginPath();
    for (const q of fleets) { const a = STAR[q.from], b = STAR[q.to]; if (!a || !b) continue; const p = clamp((gT() - q.t0) / (q.eta - q.t0)), mx = mix(a.x, b.x, p), my = mix(a.y, b.y, p);
      if (mx < vx0 - 15 || mx > vx1 + 15 || my < vy0 - 15 || my > vy1 + 15) continue; const [ax, ay] = gx(a.x, a.y), [px, py] = gx(mx, my); sx.moveTo(ax, ay); sx.lineTo(px, py); }
    sx.stroke();
    for (const q of fleets) { const a = STAR[q.from], b = STAR[q.to]; if (!a || !b) continue; const p = clamp((gT() - q.t0) / (q.eta - q.t0)), [px, py] = gx(mix(a.x, b.x, p), mix(a.y, b.y, p)); if (px > -3 && py > -3 && px < W + 3 && py < H + 3) sx.fillRect(px - 1, py - 1, 2, 2); }
  }
  for (const q of cheap ? [] : fleets) {
    const a = STAR[q.from], b = STAR[q.to], p = clamp((gT() - q.t0) / (q.eta - q.t0)), [ax, ay] = gx(a.x, a.y), [bx, by] = gx(b.x, b.y);
    sx.strokeStyle = 'rgba(140,220,255,.35)'; sx.setLineDash([3, 5]); sx.beginPath(); sx.moveTo(ax, ay); sx.lineTo(bx, by); sx.stroke(); sx.setLineDash([]);
    const sxp = mix(ax, bx, p), syp = mix(ay, by, p);
    sx.strokeStyle = 'rgba(140,220,255,.9)'; sx.lineWidth = 2; sx.beginPath(); sx.moveTo(ax, ay); sx.lineTo(sxp, syp); sx.stroke(); sx.lineWidth = 1;
    const g = sx.createRadialGradient(sxp, syp, 0, sxp, syp, 9); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(140,220,255,0)'); sx.fillStyle = g; sx.beginPath(); sx.arc(sxp, syp, 9, 0, 7); sx.fill();
    const yrs = fleetYears(q); sx.font = '600 12px Barlow Condensed, sans-serif'; sx.textAlign = 'left'; sx.textBaseline = 'bottom'; sx.fillStyle = 'rgba(180,230,255,.9)'; sx.fillText(`seed ship · year ${Math.floor(yrs.done)} of ${Math.round(yrs.total)}`, sxp + 8, syp - 4);
  }
  // the stars near home, drawn in full
  for (const s of STARS) {
    const [x, y] = gx(s.x, s.y); if (x < -60 || y < -60 || x > W + 60 || y > H + 60) continue;
    const kd = starKind(s), R = kd.r * clamp(gal.zoom / 13, 0.6, 1.8), here = starOf(G.player.w) === s && !f, own = settled(s.id), sp = G.galaxy ? starSphere(s.id) : 0;
    if (!drawStarBody(sx, s, x, y, R, T)) { // megaprojects.js draws black holes and dying stars
      const g = sx.createRadialGradient(x, y, 0, x, y, R * 3.5); g.addColorStop(0, kd.color); g.addColorStop(0.3, kd.color + '88'); g.addColorStop(1, kd.color + '00');
      sx.fillStyle = g; sx.beginPath(); sx.arc(x, y, R * 3.5, 0, 7); sx.fill();
      sx.fillStyle = '#fff'; sx.beginPath(); sx.arc(x, y, R * 0.6, 0, 7); sx.fill();
    }
    // a sphere: an arc that closes as the swarm grows, then a dark shell
    if (sp > 0) {
      sx.strokeStyle = 'rgba(242,210,122,.95)'; sx.lineWidth = 2.5; sx.beginPath(); sx.arc(x, y, R * 1.9, -Math.PI / 2, -Math.PI / 2 + sp * 6.283); sx.stroke(); sx.lineWidth = 1;
      if (sp >= 1) { sx.fillStyle = 'rgba(30,22,10,.75)'; sx.beginPath(); sx.arc(x, y, R * 1.8, 0, 7); sx.fill(); sx.strokeStyle = 'rgba(242,210,122,.6)'; for (let i = 0; i < 3; i++) { sx.beginPath(); sx.ellipse(x, y, R * 1.8, R * 1.8 * Math.abs(Math.cos(T * 0.3 + i)), 0, 0, 7); sx.stroke(); } }
    }
    drawMega(sx, s, x, y, R, T);
    if (own) { sx.strokeStyle = here ? '#f2d27a' : 'rgba(120,255,160,.8)'; sx.lineWidth = 2; sx.beginPath(); sx.arc(x, y, R * 2.5, 0, 7); sx.stroke(); sx.lineWidth = 1; }
    if (gal.sel === s.id) { sx.strokeStyle = 'rgba(255,255,255,.7)'; sx.setLineDash([3, 3]); sx.beginPath(); sx.arc(x, y, R * 3.1, 0, 7); sx.stroke(); sx.setLineDash([]); }
    // the civilization of that system, once you are there
    const r = rivalOf(s.id); if (r && (r.contact || own)) { sx.fillStyle = r.state === 'assimilated' ? '#f2d27a' : r.state === 'gone' ? '#555' : r.color; sx.beginPath(); sx.moveTo(x + R * 2.4, y - R * 2.4 - 4); sx.lineTo(x + R * 2.4 + 4, y - R * 2.4); sx.lineTo(x + R * 2.4, y - R * 2.4 + 4); sx.lineTo(x + R * 2.4 - 4, y - R * 2.4); sx.closePath(); sx.fill(); }
    if (gal.zoom > 9 || (own && (gal.zoom > 5 || here)) || gal.sel === s.id) {
      sx.font = `600 ${own ? 15 : 12}px Barlow Condensed, sans-serif`; sx.textAlign = 'center'; sx.textBaseline = 'top';
      sx.fillStyle = 'rgba(0,0,0,.6)'; sx.fillText(starName(s), x + 1, y + R * 2.6 + 3); sx.fillStyle = own ? '#f2e3bd' : 'rgba(200,190,170,.75)'; sx.fillText(starName(s), x, y + R * 2.6 + 2);
    }
    hits.push({ id: s.id, x, y, r: Math.max(12, R * 3) });
  }
  drawCallStar(sx, gx, T, gal.zoom); // Vigil, once the Call is heard (ruins.js)
  // the courier
  if (ship) {
    const [x, y] = gx(...ship), [ax, ay] = gx(from.x, from.y);
    sx.strokeStyle = 'rgba(255,210,140,.8)'; sx.lineWidth = 2; sx.beginPath(); sx.moveTo(ax, ay); sx.lineTo(x, y); sx.stroke(); sx.lineWidth = 1;
    const g = sx.createRadialGradient(x, y, 0, x, y, 14); g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,200,120,.8)'); g.addColorStop(1, 'rgba(255,120,40,0)'); sx.fillStyle = g; sx.beginPath(); sx.arc(x, y, 14, 0, 7); sx.fill();
  }
  gal.hits = hits;
  // scale bar
  const bar = [5, 50, 500].find(n => n * gal.zoom >= 40) || 500;
  sx.strokeStyle = 'rgba(232,194,114,.6)'; sx.beginPath(); sx.moveTo(W - 30 - bar * gal.zoom, H - 30); sx.lineTo(W - 30, H - 30); sx.stroke();
  sx.font = '600 12px Barlow Condensed, sans-serif'; sx.textAlign = 'right'; sx.textBaseline = 'bottom'; sx.fillStyle = 'rgba(232,194,114,.8)'; sx.fillText(bar + ' light-years', W - 30, H - 34);
  const cap = $('spaceCap');
  if (ship) {
    const ly = lyBetween(from, to);
    cap.innerHTML = `<b>Courier</b> ${esc(starName(from))} → ${esc(starName(to))} · ${ly.toFixed(1)} light-years, folded into days`; cap.style.display = 'block';
    let a = 1; if (f.t < FLIGHT.up) a = clamp((f.t - (FLIGHT.up - 0.6)) / 0.6); else if (u > 0.94) a = clamp((1 - u) / 0.06);
    sc.style.opacity = a; box.style.opacity = a;
  } else { cap.style.display = 'none'; sc.style.opacity = 1; box.style.opacity = 1; }
}
function galaxyPanel() {
  const el = $('spaceInfo'), s = gal.sel && STAR[gal.sel], g = G.galaxy || { fleets: [], spheres: {} };
  const nav = `<div class="confirm" style="margin-top:6px"><button class="btn" data-gal="home">The Hearth</button><button class="btn" data-gal="all">The whole galaxy</button><button class="btn" data-gal="in">+</button><button class="btn" data-gal="out">−</button></div>`;
  if (!s) {
    const c = galaxyCounts(), asleep = G.worlds.filter(w => w.sleep).length;
    el.innerHTML = `<b>${gal.zoom < 2 ? 'The galaxy' : 'Our corner of the galaxy'}</b><p>${c.settled.toLocaleString()} of about ${c.stars.toLocaleString()} stars settled · ${c.spheres.toLocaleString()} sphere${c.spheres === 1 ? '' : 's'} · ${c.fleets.toLocaleString()} seed ship${c.fleets === 1 ? '' : 's'} in flight${c.wild ? ` (${c.wild.toLocaleString()} wild)` : ''}.</p>${c.lost ? `<p class="mute">${c.lost.toLocaleString()} wild seeds shot down by people far ahead of them.</p>` : ''}${asleep ? `<p class="mute">${asleep} base${asleep === 1 ? '' : 's'} around other stars run${asleep === 1 ? 's' : ''} as a summary while you are away: ${asleep === 1 ? 'it keeps' : 'they keep'} making what ${asleep === 1 ? 'it' : 'they'} made.</p>` : ''}${megaPanel(null)}<p class="mute">Seed ships reach ${GALAXY.reach} light-years from a settled star (the dashed rings). Drag to pan, scroll or −/+ to zoom, pick a star.</p>${nav}`; return;
  }
  const kd = starKind(s), own = settled(s.id), here = starOf(G.player.w) === s, fleet = g.fleets.find(q => q.to === s.id), [near, d] = nearestSettled(s);
  let act = '';
  if (here) act = '<p class="ok">You are here.</p>';
  else if (own) { const why = travelCheck(s.home ? 'home' : s.id); act = why ? `<p class="mute">${esc(why)}</p>` : `<button class="btn primary" data-go="${s.home ? 'home' : s.id}">Take the courier to ${esc(starName(s))}</button>`; }
  else if (fleet) { const y = fleetYears(fleet); act = `<p class="mute">A seed ship is on its way: year ${Math.floor(y.done)} of ${Math.round(y.total)}.</p>`; }
  else if (d <= GALAXY.reach) act = `<p class="mute">In reach: ${d.toFixed(1)} light-years from ${esc(starName(near))}. ${G.tech.done['seed-ships'] ? 'Load a seed ship in a silo there and launch it here.' : 'Seed ships (after Star lifting) can fly here.'}</p>`;
  else act = `<p class="mute">Out of reach: ${d.toFixed(1)} light-years from the nearest settled star. Settle a star closer to it first.</p>`;
  const r = rivalOf(s.id), RN = RIVAL_NAMES[s.id];
  const riv = r && (r.contact || own) ? `<p>${esc(r.name.replace(/^the /, 'The '))}: ${r.state === 'assimilated' ? 'part of us now' : r.state === 'gone' ? 'gone' : `${esc(AGES[r.age].name)}, ${r.state === 'war' ? 'at war with us' : REL_TEXT(r.rel)}`}.</p>`
    : own && RN && !s.home ? `<p>${esc(RN[0].replace(/^the /, 'The '))} live here, in their ${esc(AGES[s.rage || 0].name)}. Our seed's base waits for us to land before they meet us.</p>` : own ? '' : '<p class="mute">Every star system has a civilization of its own. Nobody knows what waits there.</p>';
  const sp = starSphere(s.id), sph = sp > 0 ? `<p>Sphere: ${Math.round(sp * 100)}%${s.home ? '' : ` (${Math.floor((g.spheres[s.id]) || 0).toLocaleString()} of ${GALAXY.starSphere.toLocaleString()} collectors)`}.</p>` : '';
  const fw = worldOf(s.id), fs = fw && farSummary(fw), top = fs && fs.asleep ? Object.entries(fs.madePerMinute).slice(0, 3).map(([k, v]) => `${v.toLocaleString()} ${esc((ITEMS[k] || { name: k }).name.toLowerCase())}`).join(', ') : '';
  const farTxt = fs && fs.asleep ? `<p class="mute">Runs as a summary while you are away${top ? `: ${top} a minute` : ', making nothing yet'}${fs.stopped ? `. Stopped: out of ${esc((ITEMS[fs.runsOutOf] || { name: fs.runsOutOf }).name.toLowerCase())}` : ''}.</p>` : own && !fw && !s.home ? '<p class="mute">An outpost: the seed has rooted, and its starter factory unfolds when you land.</p>' : '';
  el.innerHTML = `<b>${esc(starName(s).replace(/^the /, 'The '))}</b><p class="mute">${esc(kd.name)} · ${s.home ? 'home' : starDistText(s)} · light ${Math.round(kd.sun * 100)}% of home</p>${s.home ? '' : `<p>${esc(PLANET[s.id].about)}</p>`}${sph}${farTxt}${megaPanel(s)}${riv}${act}`;
}
// the new look: soft nebulae on a sky sphere behind the stars, drawn from a few big blobs of colour
const NEB = Array.from({ length: 26 }, (_, i) => { const u = hash2(i, 1, 55) * 2 - 1, a = hash2(i, 2, 55) * 6.283, r = Math.sqrt(1 - u * u); return [r * Math.cos(a), u * 0.6, r * Math.sin(a), 0.2 + hash2(i, 3, 55) * 0.5, ['120,70,180', '60,110,200', '200,90,120', '70,160,170'][i % 4]]; });
function drawNebula() {
  sx.save(); sx.globalCompositeOperation = 'lighter';
  for (const n of NEB) { const p = dirProject(n); if (!p) continue; const R = n[3] * Math.max(W, H) * 0.6, g = sx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R); g.addColorStop(0, `rgba(${n[4]},.10)`); g.addColorStop(1, `rgba(${n[4]},0)`); sx.fillStyle = g; sx.fillRect(p.x - R, p.y - R, R * 2, R * 2); }
  sx.restore();
}
function render(dt) {
  const f = G.flight, flying = f && f.t >= FLIGHT.up - 0.6 && f.t < FLIGHT.arrive;
  const u = f ? clamp((f.t - FLIGHT.up) / (FLIGHT.arrive - FLIGHT.up)) : 0;
  W = sc.clientWidth; H = sc.clientHeight; { const D = Math.min(2, devicePixelRatio || 1); if (sc.width !== W * D || sc.height !== H * D) { sc.width = W * D; sc.height = H * D; } sx.setTransform(D, 0, 0, D, 0, 0); }
  if ((flying && f.jump) || (!f && view.mode === 'galaxy')) return renderGalaxy(dt, f, u);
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
  if (GFX.hd) drawNebula();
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
  for (const s of G.plats || []) { const q = project(platPos3(s.id, T)); if (q) bodies.push({ plat: s, q }); }
  bodies.sort((a, b) => b.q.z - a.q.z);
  const hits = [];
  for (const b of bodies) {
    const q = b.q;
    if (b.sun) {
      if (GFX.hd) { const R9 = SUN_R * q.s * 10, gb = sx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R9); gb.addColorStop(0, 'rgba(255,210,140,.35)'); gb.addColorStop(0.25, 'rgba(255,160,80,.10)'); gb.addColorStop(1, 'rgba(255,120,40,0)'); sx.save(); sx.globalCompositeOperation = 'lighter'; sx.fillStyle = gb; sx.fillRect(q.x - R9, q.y - R9, R9 * 2, R9 * 2); sx.restore(); }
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
    } else if (b.plat) {
      // a platform: a lit cross of deck and panels, with its course drawn ahead of it in flight
      const s = b.plat, here = s.id === G.player.w && !flying, z = clamp(q.s * 6, 3, 9);
      if (!s.at) { const B = project(locPos(s.to, T)); if (B) { sx.strokeStyle = 'rgba(150,210,255,.35)'; sx.setLineDash([4, 5]); sx.lineWidth = 1; sx.beginPath(); sx.moveTo(q.x, q.y); sx.lineTo(B.x, B.y); sx.stroke(); sx.setLineDash([]); }
        const tq = project(locPos(s.from, T)); if (tq) { const dx = q.x - tq.x, dy = q.y - tq.y, l = Math.hypot(dx, dy) || 1; const g = sx.createLinearGradient(q.x, q.y, q.x - dx / l * 26, q.y - dy / l * 26); g.addColorStop(0, 'rgba(150,200,255,.8)'); g.addColorStop(1, 'rgba(150,200,255,0)'); sx.strokeStyle = g; sx.lineWidth = 2.5; sx.beginPath(); sx.moveTo(q.x, q.y); sx.lineTo(q.x - dx / l * 26, q.y - dy / l * 26); sx.stroke(); } }
      sx.fillStyle = '#2d4f78'; sx.fillRect(q.x - z * 2, q.y - z * 0.35, z * 4, z * 0.7);
      sx.fillStyle = '#d8c49a'; sx.fillRect(q.x - z * 0.6, q.y - z * 0.6, z * 1.2, z * 1.2);
      const gl = sx.createRadialGradient(q.x, q.y, 0, q.x, q.y, z * 2.2); gl.addColorStop(0, 'rgba(255,230,170,.5)'); gl.addColorStop(1, 'rgba(255,230,170,0)'); sx.fillStyle = gl; sx.beginPath(); sx.arc(q.x, q.y, z * 2.2, 0, 7); sx.fill();
      if (here || view.sel === s.id) { sx.strokeStyle = here ? '#f2d27a' : 'rgba(255,255,255,.6)'; sx.lineWidth = 1.5; sx.beginPath(); sx.arc(q.x, q.y, z * 2.4, 0, 7); sx.stroke(); }
      sx.font = '600 12px Barlow Condensed, sans-serif'; sx.textAlign = 'center'; sx.textBaseline = 'bottom';
      sx.fillStyle = 'rgba(0,0,0,.6)'; sx.fillText(PLANET[s.id].name, q.x + 1, q.y - z * 1.2 + 1); sx.fillStyle = '#cfe6ff'; sx.fillText(PLANET[s.id].name, q.x, q.y - z * 1.2);
      hits.push({ id: s.id, x: q.x, y: q.y, r: z * 2.5 + 6 });
    } else {
      const p = b.p, R = Math.max(3, p.r * 1.6 * q.s), here = p.id === G.player.w && !flying;
      drawSphere(q, R, p.color, sun, here ? '#f2d27a' : colonized(p.id) ? 'rgba(120,255,160,.7)' : view.sel === p.id ? 'rgba(255,255,255,.6)' : null, p.id);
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
  if (view.mode === 'galaxy') return galaxyPanel();
  const p = view.sel && PLANET[view.sel], el = $('spaceInfo');
  const beltTxt = G.dyson && (G.dyson.ships || G.dyson.asteroids) ? `<p class="mute">Asteroid belt: ${Math.round(G.dyson.asteroids / SPHERE.belt * 100)}% mined by ${G.dyson.ships || 0} mining ship${G.dyson.ships === 1 ? '' : 's'}.</p>` : `<p class="mute">Between Velm and Gorr lies the asteroid belt. Mining ships (Asteroid mining, 256 launches) strip it for the Dyson sphere.</p>`;
  if (!p) { el.innerHTML = `<b>The home system</b><p>Drag to turn, scroll to zoom. Pick a planet for details.</p>${beltTxt}`; return; }
  if (p.plat) { const I = platInfo(platOf(p.id)), why = p.id === G.player.w ? '' : travelCheck(p.id);
    el.innerHTML = `<b>${esc(p.name)}</b><p>Orbital platform, ${esc(I.where)}. Deck ${I.deckTiles} tiles, ${I.thrusters} thruster${I.thrusters === 1 ? '' : 's'}${I.routeOn ? ', on a route' : ''}.</p>${p.id === G.player.w ? '<p class="ok">You are here.</p>' : why ? `<p class="mute">${esc(why)}</p>` : `<button class="btn primary" data-go="${p.id}">Fly the shuttle to ${esc(p.name)}</button>`}`; return; }
  const here = p.id === G.player.w, col = colonized(p.id), space = G.tech.done['rocketry'];
  let act = '';
  if (here) act = '<p class="ok">You are here.</p>';
  else if (col) { const why = travelCheck(p.id); act = why ? `<p class="mute">${esc(why)}</p>` : `<button class="btn primary" data-go="${p.id}">Fly the shuttle to ${esc(p.name)}</button>`; }
  else if (space) act = `<p class="mute">No colony yet. Build a rocket silo, fill it with 20 rocket parts and a colony pod, then launch at ${esc(p.name)}.</p>`;
  else act = `<p class="mute">Visible from the start. Colonization missions unlock in the Space Age.</p>`;
  el.innerHTML = `<b>${esc(p.name)}</b><p>${esc(p.about || '')}</p><p class="mute">Orbit ${p.orbit} · ${col ? 'colonized' : 'uncolonized'}</p>${act}`;
}
let shown = false;
function open(sel) { if (!STAR[G.player.w] || STAR[G.player.w].home) { ui.system = true; view.mode = 'system'; view.sel = sel || G.player.w; view.dist = 420; K.closeWin(); panel(); } else galaxy(); }
function galaxy(sel) { ui.system = true; view.mode = 'galaxy'; const s = STAR[sel] || starOf(G.player.w); gal.sel = s.id; gal.cx = s.x; gal.cy = s.y; K.closeWin(); panel(); }
function close() { ui.system = false; view.mode = 'system'; }
$('spaceX').onclick = close;
$('spaceInfo').addEventListener('click', e => {
  const n = e.target.closest('[data-gal]');
  if (n) { const k = n.dataset.gal; if (k === 'home') { gal.cx = 0; gal.cy = 0; gal.zoom = 13; gal.sel = 'home'; } else if (k === 'all') { gal.cx = GAL.cx; gal.cy = GAL.cy; gal.zoom = clamp(Math.min(W, H) / (GAL.R * 2.3), 0.15, 1); gal.sel = null; } else gal.zoom = clamp(gal.zoom * (k === 'in' ? 1.6 : 1 / 1.6), 0.15, 60); panel(); return; }
  const b = e.target.closest('[data-go]'); if (!b) return; const why = travel(b.dataset.go); if (why) K.toast(esc(why), 3000); else { close(); K.sfx('place'); } });
sc.addEventListener('pointerdown', e => { if (G.flight) return; if (view.mode === 'galaxy') { gal.drag = { x: e.clientX, y: e.clientY, cx: gal.cx, cy: gal.cy, moved: false }; sc.setPointerCapture(e.pointerId); return; } view.drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: false }; sc.setPointerCapture(e.pointerId); });
sc.addEventListener('pointermove', e => { const q = gal.drag; if (q) { const dx = e.clientX - q.x, dy = e.clientY - q.y; if (Math.hypot(dx, dy) > 4) q.moved = true; gal.cx = q.cx - dx / gal.zoom; gal.cy = q.cy - dy / gal.zoom; return; } const d = view.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 4) d.moved = true; view.yaw = d.yaw + dx * 0.006; view.pitch = clamp(d.pitch + dy * 0.005, 0.05, 1.45); });
sc.addEventListener('pointerup', e => {
  const q = gal.drag; if (q) { gal.drag = null; if (q.moved) return; const r = sc.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; gal.sel = galPick(x, y); panel(); K.sfx('pick'); return; }
  const d = view.drag; view.drag = null; if (!d || d.moved) return;
  const r = sc.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const h = (view.hits || []).find(h => Math.hypot(h.x - x, h.y - y) < h.r); view.sel = h ? h.id : null; panel(); K.sfx('pick');
});
sc.addEventListener('wheel', e => { e.preventDefault(); if (view.mode === 'galaxy') { if (!G.flight) gal.zoom = clamp(gal.zoom * (e.deltaY > 0 ? 0.88 : 1.12), 0.15, 60); return; } if (!G.flight) view.dist = clamp(view.dist * (e.deltaY > 0 ? 1.12 : 0.9), 60, 1400); }, { passive: false });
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
K.space = { open, close, galaxy, frame, view, gal };
}
