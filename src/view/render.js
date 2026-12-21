// ============================================================
// Rendering: 2D top-down canvas. (The 3D interplanetary view of later
// ages will be a separate renderer that swaps in for this one.)
// ============================================================
'use strict';

const cv = document.getElementById('world');
const ctx = cv.getContext('2d');
const cam = { x: 0, y: 0, zoom: 1.15 };
let CW = 0, CH = 0, DPR = 1;
const parts = [], floats = [], falls = [];

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  CW = cv.clientWidth; CH = cv.clientHeight;
  cv.width = CW * DPR; cv.height = CH * DPR;
}

const ORE_COL = { 1: ['#55687c', '#9fb2c6', '#c9d6e3'], 2: ['#9a4f2b', '#d98650', '#f2b98c'], 3: ['#161616', '#3c3b39', '#6b6965'], 4: ['#8d7b5e', '#c2ae8b', '#e0d1b3'], 5: ['#7d6a8e', '#d6c4ea', '#fbf4ff'], 6: ['#0d0b09', '#2a2320', '#6a5a80'], 7: ['#3a3f4a', '#6f7a8c', '#c9d2e0'], 8: ['#8fb8d0', '#d8eef8', '#ffffff'], 9: ['#24401a', '#6fc23a', '#d4ff8a'], 10: ['#6a6072', '#cdbfd8', '#fbf4ff'] };
const TILE_BASE = [[78, 104, 52], [112, 108, 62], [194, 172, 120], [46, 102, 130], [30, 72, 104], [24, 19, 15], [96, 84, 72], [52, 43, 35], [6, 6, 12], [118, 120, 126]];
function tileColor(P, i) {
  const t = P.tile[i], pl = PLANET[P.id], b = P.z === 0 && pl && pl.tiles && pl.tiles[t] ? pl.tiles[t] : t <= T_SAND && pl && pl.ground ? pl.ground[t] : TILE_BASE[t], s = P.shade[i] * (t === T_WATER || t === T_DEEP ? 8 : t >= T_ROCK ? 22 : 16);
  return `rgb(${b[0] + s | 0},${b[1] + s | 0},${b[2] + s * 0.6 | 0})`;
}
function buildTileColors(P) { P.col = new Array(P.W * P.H); P.rgb = new Uint8ClampedArray(P.W * P.H * 4); for (let i = 0; i < P.col.length; i++) { P.col[i] = tileColor(P, i); const m = P.col[i].match(/\d+/g); P.rgb[i * 4] = +m[0]; P.rgb[i * 4 + 1] = +m[1]; P.rgb[i * 4 + 2] = +m[2]; P.rgb[i * 4 + 3] = 255; } }
function setTileCol(P, k) { P.shore = null; P.col[k] = tileColor(P, k); if (P.rgb) { const m = P.col[k].match(/\d+/g); P.rgb[k * 4] = +m[0]; P.rgb[k * 4 + 1] = +m[1]; P.rgb[k * 4 + 2] = +m[2]; } }
// ---- the new look: on by default; #gfx1 in the address brings back the flat look. lite drops the costly passes on slow devices ----
const GFX = { hd: !/gfx1/.test(location.hash), lite: /lite/.test(location.hash), ft: 16, slow: 0 };
function gfxFrame(ms) { // watch the frame time and go lite when a device keeps struggling
  GFX.ft = GFX.ft * 0.95 + Math.min(100, ms) * 0.05;
  if (!GFX.lite && !/hq/.test(location.hash) && GFX.ft > 34) { if ((GFX.slow += ms) > 4000) { GFX.lite = true; GFX.slow = 0; } } else GFX.slow = 0;
}
const TERR = document.createElement('canvas'), TERRX = TERR.getContext('2d');
// a tile of soft noise, laid over the ground so it reads as soil and grass rather than squares
const DETAIL = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const v = 128 + (fbm(x / 9, y / 9, 3, 3) * 70 + fbm(x / 3, y / 3, 5, 2) * 40 + (hash2(x, y, 9) - 0.5) * 50); const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return c; })();
let DETAIL_PAT = null;
function drawTerrainHD(P, x0, y0, x1, y1, ox, oy, S) {
  const w = x1 - x0 + 3, h = y1 - y0 + 3; if (TERR.width !== w || TERR.height !== h) { TERR.width = w; TERR.height = h; }
  const im = TERRX.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const tx = Math.min(P.W - 1, Math.max(0, x0 - 1 + x)), ty = Math.min(P.H - 1, Math.max(0, y0 - 1 + y)), i = (ty * P.W + tx) * 4, o = (y * w + x) * 4; im.data[o] = P.rgb[i]; im.data[o + 1] = P.rgb[i + 1]; im.data[o + 2] = P.rgb[i + 2]; im.data[o + 3] = 255; }
  TERRX.putImageData(im, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  // each tile's colour sits at its centre; the scaled image blends neighbours, so shores and fields have soft edges
  ctx.drawImage(TERR, 0, 0, w, h, ox + (x0 - 1) * S, oy + (y0 - 1) * S, w * S, h * S);
  if (!DETAIL_PAT) DETAIL_PAT = ctx.createPattern(DETAIL, 'repeat');
  const k = S / 48; DETAIL_PAT.setTransform(new DOMMatrix([k, 0, 0, k, ox, oy]));
  ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.75; ctx.fillStyle = DETAIL_PAT; ctx.fillRect(0, 0, CW, CH); ctx.restore();
}
// crisp shores: a contour through the tile centres (marching squares) gives water a clean, rounded edge with foam on it
function contour(P, inside) {
  const fill = new Path2D(), edge = new Path2D(), W = P.W, H = P.H;
  const m = (x, y) => inside(P.tile[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))]);
  for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) {
    const c = [m(x, y), m(x + 1, y), m(x + 1, y + 1), m(x, y + 1)], n = c[0] + c[1] + c[2] + c[3]; if (!n) continue;
    const X = x + 0.5, Y = y + 0.5;
    if (n === 4) { fill.rect(X, Y, 1, 1); continue; }
    const pt = [[X, Y], [X + 1, Y], [X + 1, Y + 1], [X, Y + 1]], poly = [];
    for (let i = 0; i < 4; i++) { const j = (i + 1) & 3; if (c[i]) poly.push([pt[i][0], pt[i][1], 0]); if (c[i] !== c[j]) poly.push([(pt[i][0] + pt[j][0]) / 2, (pt[i][1] + pt[j][1]) / 2, 1]); }
    fill.moveTo(poly[0][0], poly[0][1]); for (let i = 1; i < poly.length; i++) fill.lineTo(poly[i][0], poly[i][1]); fill.closePath();
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (a[2] && b[2]) { edge.moveTo(a[0], a[1]); edge.lineTo(b[0], b[1]); } }
  }
  return { fill, edge };
}
function drawShores(P, ox, oy, S, time) {
  if (traitOf(P.id) === 'gas') return; // all cloud: decks draw their own edges
  if (!P.shore) P.shore = { w: contour(P, t => t === T_WATER || t === T_DEEP), d: contour(P, t => t === T_DEEP) };
  const pl = PLANET[P.id], sand = pl && pl.ground ? pl.ground[T_SAND] : TILE_BASE[T_SAND], L = shoreLook(P);
  if (L) { // lava: a scorched rim, molten fill, a white-hot core and a crust that breathes
    ctx.save(); ctx.translate(ox, oy); ctx.scale(S, S); ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = L.wet; ctx.lineWidth = 0.7; ctx.stroke(P.shore.w.edge);
    ctx.fillStyle = L.fill; ctx.fill(P.shore.w.fill);
    ctx.strokeStyle = L.edge; ctx.lineWidth = 0.3; ctx.stroke(P.shore.w.edge);
    ctx.fillStyle = L.deep; ctx.fill(P.shore.d.fill); ctx.strokeStyle = L.deepEdge; ctx.lineWidth = 0.5; ctx.stroke(P.shore.d.edge);
    const a = 0.5 + Math.sin(time * 1.1) * 0.2; ctx.strokeStyle = `rgba(${L.foam.join(',')},${a.toFixed(3)})`; ctx.lineWidth = 0.12; ctx.setLineDash([0.35, 0.3]); ctx.lineDashOffset = time * 0.08; ctx.stroke(P.shore.w.edge); ctx.setLineDash([]);
    ctx.restore(); return;
  }
  ctx.save(); ctx.translate(ox, oy); ctx.scale(S, S); ctx.lineJoin = ctx.lineCap = 'round';
  // wet sand just outside the water, then the water itself, then the deep shelf
  ctx.strokeStyle = `rgba(${sand[0] * 0.62 | 0},${sand[1] * 0.6 | 0},${sand[2] * 0.55 | 0},.85)`; ctx.lineWidth = 0.62; ctx.stroke(P.shore.w.edge);
  ctx.fillStyle = 'rgba(52,112,138,.92)'; ctx.fill(P.shore.w.fill);
  ctx.strokeStyle = 'rgba(96,160,170,.55)'; ctx.lineWidth = 0.34; ctx.stroke(P.shore.w.edge);
  ctx.fillStyle = 'rgba(22,60,96,.65)'; ctx.fill(P.shore.d.fill);
  ctx.strokeStyle = 'rgba(22,60,96,.35)'; ctx.lineWidth = 0.5; ctx.stroke(P.shore.d.edge);
  // foam that breathes in and out along the beach
  const a = 0.45 + Math.sin(time * 1.6) * 0.2;
  ctx.strokeStyle = `rgba(235,245,240,${a.toFixed(3)})`; ctx.lineWidth = 0.07 + Math.sin(time * 1.6) * 0.025; ctx.setLineDash([0.5, 0.22]); ctx.lineDashOffset = time * 0.15; ctx.stroke(P.shore.w.edge); ctx.setLineDash([]);
  ctx.restore();
}
// light and air over the finished frame: a warm sun from the top left, cool shade toward the bottom right, a soft vignette
function gradeHD() {
  ctx.save(); ctx.globalCompositeOperation = 'soft-light'; const g = ctx.createLinearGradient(0, 0, CW, CH); g.addColorStop(0, 'rgba(255,214,150,.55)'); g.addColorStop(0.55, 'rgba(255,240,220,0)'); g.addColorStop(1, 'rgba(40,60,110,.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);
  ctx.globalCompositeOperation = 'source-over'; const v = ctx.createRadialGradient(CW / 2, CH / 2, Math.min(CW, CH) * 0.35, CW / 2, CH / 2, Math.max(CW, CH) * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,8,20,.42)'); ctx.fillStyle = v; ctx.fillRect(0, 0, CW, CH); ctx.restore();
}

function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function lg(c, x0, y0, x1, y1, a, b) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }

// ---------- item icons (drawn once, reused on belts and in the UI) ----------
const ICON = {}, ICON_URL = {};
function icon(item) {
  if (!item) item = '?';
  if (ICON[item]) return ICON[item];
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  drawItem(g, item, 32, 32, 64);
  ICON[item] = c; return c;
}
function iconURL(item) { return ICON_URL[item] || (ICON_URL[item] = icon(item).toDataURL()); }
function drawItem(g, item, x, y, s) {
  const u = s / 64; g.save(); g.translate(x, y); g.scale(u, u); g.lineJoin = 'round';
  if (drawPlatItem(g, item)) { g.restore(); return; }
  const ore = ORE_ID[item];
  if (drawPeopleItem(g, item)) { /* food */ }
  else if (ore) {
    const [d, m, l] = ORE_COL[ore];
    for (const [ox, oy, r] of [[-11, 6, 13], [10, 8, 11], [0, -10, 12]]) {
      g.fillStyle = d; g.beginPath(); g.ellipse(ox, oy + 2, r, r * 0.82, 0, 0, 7); g.fill();
      g.fillStyle = m; g.beginPath(); g.ellipse(ox - 1, oy, r * 0.88, r * 0.7, 0, 0, 7); g.fill();
      g.fillStyle = l; g.beginPath(); g.ellipse(ox - r * 0.3, oy - r * 0.3, r * 0.3, r * 0.2, -0.5, 0, 7); g.fill();
    }
  } else if (item.startsWith('fl-')) {
    const col = (FLUIDS[item.slice(3)] || { col: '#888' }).col;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(0, -26); g.bezierCurveTo(14, -6, 22, 4, 22, 12); g.arc(0, 12, 22, 0, Math.PI); g.bezierCurveTo(-22, 4, -14, -6, 0, -26); g.fill();
    g.fillStyle = col; g.beginPath(); g.moveTo(0, -28); g.bezierCurveTo(13, -8, 20, 2, 20, 10); g.arc(0, 10, 20, 0, Math.PI); g.bezierCurveTo(-20, 2, -13, -8, 0, -28); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-7, 6, 4, 8, 0.3, 0, 7); g.fill();
  } else if (item === 'plastic') {
    for (const o of [8, -4]) { g.fillStyle = '#b9b2a6'; rr(g, -22, -14 + o, 44, 20, 6); g.fill(); g.fillStyle = lg(g, 0, -14 + o, 0, 4 + o, '#f4f1ea', '#c9c3b8'); rr(g, -22, -16 + o, 44, 18, 6); g.fill(); }
  } else if (item === 'sulfur') {
    for (const [ox, oy, r] of [[-10, 8, 13], [10, 8, 12], [0, -9, 13]]) { g.fillStyle = '#a89a1e'; g.beginPath(); g.arc(ox, oy + 2, r, 0, 7); g.fill(); g.fillStyle = '#ece04a'; g.beginPath(); g.arc(ox - 1, oy, r * 0.88, 0, 7); g.fill(); }
  } else if (item === 'battery') {
    g.fillStyle = '#2b2f36'; rr(g, -14, -22, 28, 46, 5); g.fill(); g.fillStyle = lg(g, -14, 0, 14, 0, '#c9973f', '#7a5a24'); rr(g, -12, -20, 24, 42, 4); g.fill();
    g.fillStyle = '#d9d9d9'; g.fillRect(-5, -28, 10, 7); g.fillStyle = '#2b2f36'; g.fillRect(-12, -2, 24, 6);
  } else if (item === 'relay-board') {
    g.fillStyle = '#6b1f1a'; rr(g, -24, -20, 48, 40, 5); g.fill(); g.fillStyle = '#a8352b'; rr(g, -22, -20, 44, 36, 4); g.fill();
    g.strokeStyle = '#d7b84a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-16, -10); g.lineTo(16, -10); g.moveTo(-16, 8); g.lineTo(16, 8); g.stroke();
    g.fillStyle = '#222'; for (const x of [-12, 4]) { rr(g, x, -6, 10, 10, 2); g.fill(); }
  } else if (item === 'solid-fuel') {
    for (const [ox, oy] of [[-10, 6], [10, 6], [0, -10]]) { g.fillStyle = '#3e3328'; rr(g, ox - 12, oy - 9, 24, 20, 4); g.fill(); g.fillStyle = '#6d5a44'; rr(g, ox - 12, oy - 11, 24, 18, 4); g.fill(); g.fillStyle = '#d9a62e'; g.fillRect(ox - 8, oy - 6, 16, 3); }
  } else if (item === 'landfill') {
    g.fillStyle = '#4e3b28'; g.beginPath(); g.ellipse(0, 10, 26, 13, 0, 0, 7); g.fill();
    g.fillStyle = '#7a5d3c'; g.beginPath(); g.moveTo(-24, 10); g.quadraticCurveTo(0, -30, 24, 10); g.closePath(); g.fill();
    g.fillStyle = '#9c7b52'; g.beginPath(); g.ellipse(-6, -6, 8, 4, -0.4, 0, 7); g.fill();
    g.fillStyle = '#5e8a3a'; g.fillRect(-4, -14, 3, 7); g.fillRect(2, -16, 3, 8);
  } else if (item === 'silicon') {
    g.fillStyle = '#3c4656'; g.beginPath(); g.arc(0, 2, 26, 0, 7); g.fill();
    g.fillStyle = lg(g, -20, -20, 20, 20, '#b9c6dc', '#5d6b86'); g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill();
    g.strokeStyle = 'rgba(40,50,70,.5)'; g.lineWidth = 1.5; for (let i = -16; i <= 16; i += 8) { g.beginPath(); g.moveTo(i, -20); g.lineTo(i, 20); g.moveTo(-20, i); g.lineTo(20, i); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-9, -10, 9, 4, -0.6, 0, 7); g.fill();
  } else if (item === 'engine-unit') {
    g.fillStyle = '#4a5560'; rr(g, -24, -14, 48, 32, 5); g.fill(); g.fillStyle = '#8a98a6'; rr(g, -22, -18, 44, 28, 5); g.fill();
    g.fillStyle = '#c9973f'; for (const x of [-14, -2, 10]) { rr(g, x, -26, 8, 12, 2); g.fill(); }
    g.fillStyle = '#2d3238'; g.beginPath(); g.arc(-12, 2, 6, 0, 7); g.arc(12, 2, 6, 0, 7); g.fill();
  } else if (item === 'processor') {
    g.fillStyle = '#c9a54a'; for (let i = -18; i <= 18; i += 6) { g.fillRect(i - 1.5, -27, 3, 54); g.fillRect(-27, i - 1.5, 54, 3); }
    g.fillStyle = '#123a6e'; rr(g, -21, -21, 42, 42, 4); g.fill(); g.fillStyle = '#2b6cc4'; rr(g, -19, -21, 38, 38, 4); g.fill();
    g.fillStyle = '#9cc8ff'; rr(g, -9, -11, 18, 18, 2); g.fill();
  } else if (item === 'concrete') {
    for (const [x, y] of [[-12, 8], [12, 8], [0, -10]]) { g.fillStyle = '#6b6d6e'; rr(g, x - 13, y - 9, 26, 20, 3); g.fill(); g.fillStyle = '#a5a8a9'; rr(g, x - 13, y - 11, 26, 18, 3); g.fill(); }
  } else if (item === 'low-density-structure') {
    g.strokeStyle = '#d98650'; g.lineWidth = 4; g.beginPath();
    for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI * 2 + 0.52; g.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); } g.stroke();
    g.strokeStyle = '#a7b6c6'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI + 0.52; g.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); g.lineTo(-Math.cos(a) * 24, -Math.sin(a) * 24); } g.stroke();
  } else if (item === 'rocket-fuel') {
    g.fillStyle = '#7a1e16'; rr(g, -16, -20, 32, 46, 6); g.fill(); g.fillStyle = lg(g, -16, 0, 16, 0, '#e2513c', '#9a2a1e'); rr(g, -14, -22, 28, 44, 6); g.fill();
    g.fillStyle = '#ddd'; g.fillRect(-6, -30, 12, 9); g.fillStyle = '#f2d27a'; g.fillRect(-14, -4, 28, 6);
  } else if (item === 'rocket-control-unit') {
    g.fillStyle = '#1e5e2c'; rr(g, -24, -12, 48, 34, 5); g.fill(); g.fillStyle = '#2f8a44'; rr(g, -22, -12, 44, 30, 4); g.fill();
    g.fillStyle = '#9fd8ff'; g.beginPath(); g.arc(0, -12, 14, Math.PI, 0); g.fill(); g.strokeStyle = '#d7b84a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -26); g.lineTo(0, -32); g.stroke();
    g.fillStyle = '#e8573c'; g.beginPath(); g.arc(0, -33, 3, 0, 7); g.fill();
  } else if (item === 'colony-pod') {
    g.fillStyle = '#3a3f46'; g.beginPath(); g.moveTo(-22, 24); g.lineTo(22, 24); g.lineTo(12, -22); g.quadraticCurveTo(0, -32, -12, -22); g.closePath(); g.fill();
    g.fillStyle = lg(g, -20, 0, 20, 0, '#e8e2d4', '#9a9486'); g.beginPath(); g.moveTo(-19, 22); g.lineTo(19, 22); g.lineTo(10, -20); g.quadraticCurveTo(0, -29, -10, -20); g.closePath(); g.fill();
    g.fillStyle = '#7fb5c9'; g.beginPath(); g.arc(0, -4, 7, 0, 7); g.fill(); g.fillStyle = '#c9973f'; g.fillRect(-19, 14, 38, 5);
  } else if ((item.endsWith('-plate') && item !== 'tungsten-plate') || item === 'stone-brick') {
    const col = { 'iron-plate': ['#7c8894', '#c5cfd8'], 'copper-plate': ['#9a5530', '#f0a46c'], 'steel-plate': ['#4d5966', '#a7b6c6'], 'stone-brick': ['#7c3f2a', '#c27455'] }[item];
    for (const o of [8, -4]) {
      g.fillStyle = col[0]; rr(g, -22, -14 + o, 44, 20, 4); g.fill();
      g.fillStyle = lg(g, 0, -14 + o, 0, 4 + o, col[1], col[0]); rr(g, -22, -16 + o, 44, 18, 4); g.fill();
    }
    if (item === 'stone-brick') { g.strokeStyle = '#5c2c1c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -20); g.lineTo(0, -2); g.stroke(); }
  } else if (item === 'iron-gear') {
    g.fillStyle = '#6f7a85'; g.beginPath();
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, r = i % 2 ? 22 : 27; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
    g.fillStyle = '#aab6c1'; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill(); g.fillStyle = '#4b545d'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill();
  } else if (item === 'copper-cable') {
    g.strokeStyle = '#b8642f'; g.lineWidth = 6; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(0, -8 + i * 8, 22, 9, 0, 0, 7); g.stroke(); }
    g.strokeStyle = '#f3b07b'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, -10, 20, 8, 0, 3.4, 6); g.stroke();
  } else if (item === 'circuit') {
    g.fillStyle = '#1e5e2c'; rr(g, -24, -20, 48, 40, 5); g.fill(); g.fillStyle = '#2f8a44'; rr(g, -22, -20, 44, 36, 4); g.fill();
    g.strokeStyle = '#d7b84a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-16, -10); g.lineTo(-4, -10); g.lineTo(4, 0); g.lineTo(16, 0); g.moveTo(-16, 6); g.lineTo(10, 6); g.stroke();
    g.fillStyle = '#222'; rr(g, -6, -16, 12, 10, 2); g.fill();
  } else if (item === 'wood') {
    for (const o of [6, -8]) { g.fillStyle = '#6e4423'; rr(g, -24, o - 7, 46, 14, 7); g.fill(); g.fillStyle = '#c8955b'; g.beginPath(); g.ellipse(20, o, 6, 7, 0, 0, 7); g.fill(); g.strokeStyle = '#8a5a2d'; g.lineWidth = 1.5; g.beginPath(); g.arc(20, o, 3, 0, 7); g.stroke(); }
  } else if (ITEMS[item] && ITEMS[item].virtual) { // a letter signal: a brass token
    g.fillStyle = '#2a2018'; g.beginPath(); g.arc(0, 2, 26, 0, 7); g.fill();
    g.fillStyle = lg(g, 0, -24, 0, 24, '#e6c56a', '#8a6420'); g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill();
    g.strokeStyle = 'rgba(60,40,15,.6)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 19, 0, 7); g.stroke();
    g.fillStyle = '#2a1d0e'; g.font = 'bold 30px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(item.slice(4).toUpperCase(), 0, 2);
  } else if (item === 'signal-wire') { // a coil of green-sheathed wire
    g.strokeStyle = '#1d3a2a'; g.lineWidth = 9; for (const r of [20, 13]) { g.beginPath(); g.ellipse(0, 4, r + 2, r * 0.75, 0, 0, 7); g.stroke(); }
    g.strokeStyle = '#5fbf86'; g.lineWidth = 5; for (const r of [20, 13]) { g.beginPath(); g.ellipse(0, 2, r + 2, r * 0.75, 0, 0, 7); g.stroke(); }
    g.strokeStyle = '#d98a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(18, -6); g.lineTo(26, -20); g.stroke();
  } else if (ITEMS[item] && ITEMS[item].chip) {
    const col = { 'speed-chip': '#3f7fc4', 'efficiency-chip': '#2f9e4f', 'yield-chip': '#c2473a' }[item];
    g.fillStyle = '#c9a54a'; for (let i = -16; i <= 16; i += 8) { g.fillRect(i - 1.5, -26, 3, 52); }
    g.fillStyle = '#222'; rr(g, -20, -20, 40, 40, 5); g.fill(); g.fillStyle = col; rr(g, -17, -17, 34, 34, 4); g.fill();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); if (item === 'speed-chip') { g.moveTo(-8, -10); g.lineTo(8, 0); g.lineTo(-8, 10); } else if (item === 'yield-chip') { g.moveTo(-3, -11); g.lineTo(3, -11); g.lineTo(3, -3); g.lineTo(11, -3); g.lineTo(11, 3); g.lineTo(3, 3); g.lineTo(3, 11); g.lineTo(-3, 11); g.lineTo(-3, 3); g.lineTo(-11, 3); g.lineTo(-11, -3); g.lineTo(-3, -3); } else { g.arc(0, 0, 9, 0, 7); } g.closePath(); g.fill();
  } else if (item === 'electric-engine' || item === 'drone') {
    g.fillStyle = '#3f5a7a'; rr(g, -22, -14, 44, 28, 6); g.fill(); g.fillStyle = '#7fa6cc'; rr(g, -20, -16, 40, 24, 6); g.fill();
    g.fillStyle = '#c9973f'; g.beginPath(); g.arc(0, -4, 7, 0, 7); g.fill();
    if (item === 'drone') { g.strokeStyle = '#d9e3ea'; g.lineWidth = 4; g.beginPath(); g.moveTo(-28, -22); g.lineTo(28, -22); g.stroke(); g.fillStyle = '#d9e3ea'; g.fillRect(-2, -22, 4, 8); }
  } else if (item === 'survey-satellite' || item === 'dyson-collector' || item === 'mining-ship') {
    const body = item === 'mining-ship' ? '#7a5d3c' : '#d9dde2', wing = item === 'dyson-collector' ? '#d9a62e' : '#2d6fc4';
    g.fillStyle = wing; g.fillRect(-30, -8, 18, 16); g.fillRect(12, -8, 18, 16);
    g.fillStyle = body; rr(g, -12, -16, 24, 32, 5); g.fill(); g.fillStyle = '#3b4248'; g.beginPath(); g.arc(0, -2, 6, 0, 7); g.fill();
  } else if (megaIcon(g, item) || ruinIcon(g, item)) { // megaprojects.js and ruins.js draw their own
  } else if (item === 'star-matter') {
    const g2 = g.createRadialGradient(0, 0, 0, 0, 0, 26); g2.addColorStop(0, '#fffbe8'); g2.addColorStop(0.4, '#ffcf6a'); g2.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = g2; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill();
    g.strokeStyle = '#8ce0ff'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 24, 9, 0.5, 0, 7); g.stroke();
  } else if (item === 'seed-core') {
    g.fillStyle = '#2b2f36'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.lineTo(Math.cos(a) * 24, Math.sin(a) * 24); } g.fill();
    g.fillStyle = lg(g, 0, -20, 0, 20, '#bfe6a0', '#4a8a3a'); g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); } g.fill();
    g.fillStyle = '#ffcf6a'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill();
  } else if (item === 'seed-ship') {
    g.fillStyle = '#d9dde2'; g.beginPath(); g.moveTo(0, -30); g.lineTo(12, -6); g.lineTo(12, 18); g.lineTo(-12, 18); g.lineTo(-12, -6); g.closePath(); g.fill();
    g.fillStyle = '#4a8a3a'; g.fillRect(-8, -4, 16, 14); g.fillStyle = '#c9973f'; g.fillRect(-20, 8, 8, 16); g.fillRect(12, 8, 8, 16);
    g.fillStyle = '#8ce0ff'; g.beginPath(); g.arc(0, 26, 5, 0, 7); g.fill();
  } else if (item === 'tungsten-plate' || item === 'frame-alloy') {
    const col = item === 'tungsten-plate' ? ['#3a3f4a', '#8b96a8'] : ['#5a4a6a', '#b8a6d0'];
    for (const o of [8, -4]) { g.fillStyle = col[0]; rr(g, -22, -14 + o, 44, 20, 3); g.fill(); g.fillStyle = lg(g, 0, -14 + o, 0, 4 + o, col[1], col[0]); rr(g, -22, -16 + o, 44, 18, 3); g.fill(); }
  } else if (item === 'cryo-cell') {
    g.fillStyle = '#2b2f36'; rr(g, -14, -22, 28, 46, 6); g.fill(); g.fillStyle = lg(g, -14, 0, 14, 0, '#d8eef8', '#7fb5c9'); rr(g, -12, -20, 24, 42, 5); g.fill(); g.fillStyle = '#fff'; g.fillRect(-2, -14, 4, 28); g.fillRect(-10, -2, 20, 4);
  } else if (item === 'asteroid-ore') {
    g.fillStyle = '#4a4040'; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, r = 20 + (i % 3) * 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.fillStyle = '#b8a6d0'; g.beginPath(); g.arc(-6, -4, 5, 0, 7); g.arc(8, 6, 4, 0, 7); g.fill();
  } else if (item === 'orbit-pack') {
    g.fillStyle = 'rgba(210,230,240,.35)'; g.strokeStyle = '#d9e3ea'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-7, -26); g.lineTo(-7, -8); g.lineTo(-22, 20); g.quadraticCurveTo(-24, 26, -16, 26); g.lineTo(16, 26); g.quadraticCurveTo(24, 26, 22, 20); g.lineTo(7, -8); g.lineTo(7, -26); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#f4f6ff'; g.beginPath(); g.moveTo(-13, 4); g.lineTo(13, 4); g.lineTo(21, 20); g.quadraticCurveTo(23, 25, 16, 25); g.lineTo(-16, 25); g.quadraticCurveTo(-23, 25, -21, 20); g.closePath(); g.fill();
    g.fillStyle = '#2d6fc4'; g.beginPath(); g.arc(0, 15, 4, 0, 7); g.fill(); g.fillStyle = '#8a6a3a'; g.fillRect(-9, -30, 18, 7);
  } else if (item.endsWith('-science')) {
    const liq = { 'red-science': ['#a8741e', '#f2c45a'], 'green-science': ['#2f8a8a', '#7fe0d8'], 'blue-science': ['#5f8a1e', '#c4e85a'], 'purple-science': ['#7b3fb0', '#c792f0'] }[item] || ['#888', '#ccc'];
    g.fillStyle = 'rgba(210,230,240,.35)'; g.strokeStyle = '#d9e3ea'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-7, -26); g.lineTo(-7, -8); g.lineTo(-22, 20); g.quadraticCurveTo(-24, 26, -16, 26); g.lineTo(16, 26); g.quadraticCurveTo(24, 26, 22, 20); g.lineTo(7, -8); g.lineTo(7, -26); g.closePath(); g.fill();
    g.fillStyle = lg(g, 0, 0, 0, 26, liq[1], liq[0]); g.beginPath(); g.moveTo(-13, 4); g.lineTo(13, 4); g.lineTo(21, 20); g.quadraticCurveTo(23, 25, 16, 25); g.lineTo(-16, 25); g.quadraticCurveTo(-23, 25, -21, 20); g.closePath(); g.fill();
    g.stroke(); g.fillStyle = '#8a6a3a'; g.fillRect(-9, -30, 18, 7);
  } else if (TRAIT_ICONS[item]) { TRAIT_ICONS[item](g);
  } else if (BUILD[item] && BUILD[item].kind === 'inserter') {
    // a picture of what it does: a swivel base, a jointed arm, a claw with a plate in it, and the way the plate goes
    const col = item === 'burner-inserter' ? '#b0703c' : BUILD[item].color || '#c99a2e';
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(-10, 22, 19, 7, 0, 0, 7); g.fill();
    g.fillStyle = '#4a4440'; g.strokeStyle = '#1f1b19'; g.lineWidth = 2.5; g.beginPath(); g.roundRect(-26, 8, 30, 14, 4); g.fill(); g.stroke();
    g.fillStyle = '#6b625b'; g.beginPath(); g.roundRect(-20, 2, 18, 9, 3); g.fill(); g.stroke();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#1f1b19'; g.lineWidth = 12; g.beginPath(); g.moveTo(-11, 4); g.lineTo(-4, -18); g.lineTo(16, -10); g.stroke();
    g.strokeStyle = col; g.lineWidth = 7.5; g.beginPath(); g.moveTo(-11, 4); g.lineTo(-4, -18); g.lineTo(16, -10); g.stroke();
    g.fillStyle = '#2b2725'; g.beginPath(); g.arc(-4, -18, 4.5, 0, 7); g.fill(); g.beginPath(); g.arc(-11, 4, 5, 0, 7); g.fill();
    g.strokeStyle = '#1f1b19'; g.lineWidth = 4; g.beginPath(); g.moveTo(14, -12); g.lineTo(12, 1); g.moveTo(18, -10); g.lineTo(25, 1); g.stroke();
    g.fillStyle = '#b9c4cc'; g.strokeStyle = '#3a4046'; g.lineWidth = 2; g.beginPath(); g.roundRect(11, 1, 15, 9, 2); g.fill(); g.stroke();
    g.strokeStyle = '#f4e3b0'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(-24, -27); g.lineTo(20, -27); g.moveTo(13, -32); g.lineTo(21, -27); g.lineTo(13, -22); g.stroke();
    if (item === 'burner-inserter') { g.fillStyle = '#e8772e'; g.beginPath(); g.moveTo(-22, 8); g.quadraticCurveTo(-27, 0, -21, -6); g.quadraticCurveTo(-20, -1, -17, -3); g.quadraticCurveTo(-13, 3, -16, 8); g.closePath(); g.fill(); }
    if (BUILD[item].sort) { g.fillStyle = '#f4e3b0'; g.strokeStyle = '#1f1b19'; g.lineWidth = 2; g.beginPath(); g.moveTo(-30, -14); g.lineTo(-14, -14); g.lineTo(-20, -6); g.lineTo(-20, 2); g.lineTo(-24, 0); g.lineTo(-24, -6); g.closePath(); g.fill(); g.stroke(); }
    if (BUILD[item].reach > 1) { g.strokeStyle = '#f4e3b0'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(-30, -27); g.lineTo(-24, -27); g.stroke(); }
  } else if (BUILD[item]) {
    const b = BUILD[item], dir = b.rot ? (b.kind === 'engine' ? 1 : (b.kind === 'inserter' || b.kind === 'pump' || b.kind === 'combi' || b.kind === 'sema' ? 0 : 1)) : 0;
    const w = (dir & 1) ? b.h : b.w, h = (dir & 1) ? b.w : b.h, S = Math.min(56 / w, 56 / h);
    const e = { type: item, k: b.kind, w, h, dir, x: 0, y: 0, anim: 0.3, items: [], hand: null, phase: 0, t: 0, inFrom: -1, load: 0, icon: true };
    drawEntity(g, e, -w * S / 2, -h * S / 2, S, 0);
  } else { g.fillStyle = '#999'; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill(); }
  g.restore();
}

// ---------- entity drawing ----------
const BELT_COL = { 'belt': '#c99a2e', 'fast-belt': '#c2473a', 'belt-tunnel': '#c99a2e', 'fast-belt-tunnel': '#c2473a', 'splitter': '#c2473a' };
function beltPath(e, px, py, S) {
  // quadratic path from entry edge midpoint, via centre, to exit edge midpoint
  const cx = px + S / 2, cy = py + S / 2, [dx, dy] = DIRS[e.dir];
  const inD = e.inFrom >= 0 ? DIRS[e.inFrom] : [-dx, -dy];
  return [cx + inD[0] * S / 2, cy + inD[1] * S / 2, cx, cy, cx + dx * S / 2, cy + dy * S / 2];
}
function bez(p, t) { const a = 1 - t; return [a * a * p[0] + 2 * a * t * p[2] + t * t * p[4], a * a * p[1] + 2 * a * t * p[3] + t * t * p[5]]; }
// Belts are a low conveyor: two painted rails with an ink edge, a dark bed of slats that travel with the cargo, and
// pale arrows that show the way. beltShadow() is its own pass so one tile's shadow never lands on its neighbour's bed.
function beltShadow(c, e, px, py, S) {
  const p = beltPath(e, px + S * 0.07, py + S * 0.1, S);
  c.lineCap = 'butt'; c.strokeStyle = 'rgba(10,14,8,.3)'; c.lineWidth = S * 0.96; c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[2], p[3], p[4], p[5]); c.stroke();
}
function drawBelt(c, e, px, py, S, time) {
  if (e.halt) time = (e.haltT ??= time); else e.haltT = undefined; // a belt switched off by its wire stands still
  const p = beltPath(e, px, py, S), col = BELT_COL[e.type];
  c.lineCap = 'butt';
  c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[2], p[3], p[4], p[5]);
  const band = (w, st) => { c.strokeStyle = st; c.lineWidth = S * w; c.stroke(); };
  band(0.98, INK); band(0.9, col);
  if (GFX.hd) { band(0.84, shade2(col, 0.38)); band(0.79, col); band(0.74, shade2(col, -0.3)); }
  band(0.7, INK); band(0.64, '#2b2824');
  if (GFX.hd) band(0.5, '#34302b');
  if (BUILD[e.type].tunnel) { drawTunnelHood(c, e, px, py, S); return; }
  // slats and arrows ride the bed at belt speed, one of each every half tile
  const off = (time * BUILD[e.type].speed) % 0.5;
  for (let t = off - 0.25; t < 1; t += 0.25) {
    if (t < 0.02 || t > 0.98) continue;
    const [x, y] = bez(p, t), [x2, y2] = bez(p, Math.min(1, t + 0.01)), a = Math.atan2(y2 - y, x2 - x), arrow = Math.round((t - off) / 0.25) % 2 === 0;
    if (arrow) {
      c.strokeStyle = 'rgba(226,212,180,.9)'; c.lineWidth = Math.max(1, S * 0.065); c.lineJoin = 'round';
      c.beginPath(); c.moveTo(x - Math.cos(a - 0.95) * S * 0.17, y - Math.sin(a - 0.95) * S * 0.17); c.lineTo(x, y); c.lineTo(x - Math.cos(a + 0.95) * S * 0.17, y - Math.sin(a + 0.95) * S * 0.17); c.stroke();
    } else if (S > 12) {
      const nx = -Math.sin(a) * S * 0.3, ny = Math.cos(a) * S * 0.3;
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = Math.max(1, S * 0.05); c.beginPath(); c.moveTo(x - nx, y - ny); c.lineTo(x + nx, y + ny); c.stroke();
      c.strokeStyle = 'rgba(255,244,220,.13)'; c.lineWidth = Math.max(1, S * 0.025); c.beginPath(); c.moveTo(x - nx + Math.cos(a) * S * 0.035, y - ny + Math.sin(a) * S * 0.035); c.lineTo(x + nx + Math.cos(a) * S * 0.035, y + ny + Math.sin(a) * S * 0.035); c.stroke();
    }
  }
}
// where a belt ends: a lip reaching into the side of the belt it loads onto, or a stop bar where it
// runs into nothing, so a player can see at a glance which belts join and which do not
function drawBeltJoin(c, e, px, py, S) {
  if (BUILD[e.type].tunnel || e.icon) return;
  const n = e.next, [dx, dy] = DIRS[e.dir], cx = px + S / 2 + dx * S / 2, cy = py + S / 2 + dy * S / 2;
  if (n && n.k === 'belt' && n.dir !== e.dir && n.inFrom < 0) { // side-loading onto n's near lane
    c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2); // facing up: the lip goes to y < 0
    c.fillStyle = INK; c.fillRect(-S * 0.49, -S * 0.16, S * 0.98, S * 0.16);
    c.fillStyle = BELT_COL[e.type]; c.fillRect(-S * 0.45, -S * 0.16, S * 0.9, S * 0.16);
    c.fillStyle = INK; c.fillRect(-S * 0.35, -S * 0.2, S * 0.7, S * 0.2);
    c.fillStyle = '#2b2824'; c.fillRect(-S * 0.32, -S * 0.2, S * 0.64, S * 0.2);
    c.strokeStyle = 'rgba(240,214,150,.95)'; c.lineWidth = Math.max(1.5, S * 0.08); c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-S * 0.18, S * 0.02); c.lineTo(0, -S * 0.16); c.lineTo(S * 0.18, S * 0.02); c.stroke();
    c.restore();
  } else if (!n && S > 10) { // a dead end
    c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2);
    c.fillStyle = INK; c.fillRect(-S * 0.49, -S * 0.04, S * 0.98, S * 0.15);
    c.fillStyle = BELT_COL[e.type]; c.fillRect(-S * 0.45, -S * 0.005, S * 0.9, S * 0.075);
    c.restore();
  }
}
// a belt tunnel in hand: the end it would pair with (a dashed line under the ground), or, alone, the tiles
// ahead where its way out may go; an end whose pair it would break is marked red
function drawTunnelPreview(c, gh, dir, pv, ox, oy, S) {
  const [dx, dy] = DIRS[dir], cx = ox + (gh.x + 0.5) * S, cy = oy + (gh.y + 0.5) * S, r = BUILD[gh.type].tunnel;
  c.save(); c.lineWidth = Math.max(1.5, S * 0.07); c.setLineDash([S * 0.18, S * 0.14]);
  if (pv.mate) {
    c.strokeStyle = 'rgba(120,230,140,.9)'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(ox + (pv.mate.x + 0.5) * S, oy + (pv.mate.y + 0.5) * S); c.stroke();
    c.setLineDash([]); c.strokeRect(ox + pv.mate.x * S + 2, oy + pv.mate.y * S + 2, S - 4, S - 4);
  } else {
    c.strokeStyle = 'rgba(242,210,122,.75)';
    for (let k = 1; k <= r; k++) c.strokeRect(ox + (gh.x + dx * k) * S + 3, oy + (gh.y + dy * k) * S + 3, S - 6, S - 6);
  }
  if (pv.lost) { c.setLineDash([]); c.strokeStyle = 'rgba(240,70,60,.9)'; const lx = ox + pv.lost.x * S, ly = oy + pv.lost.y * S; c.beginPath(); c.moveTo(lx + S * 0.2, ly + S * 0.2); c.lineTo(lx + S * 0.8, ly + S * 0.8); c.moveTo(lx + S * 0.8, ly + S * 0.2); c.lineTo(lx + S * 0.2, ly + S * 0.8); c.stroke(); }
  c.restore();
}
// paired tunnel ends: a dashed line where the belt runs under the ground (shown while a tunnel is in hand or pointed at)
function drawTunnelLinks(c, vis, ox, oy, S, only) {
  c.save(); c.lineWidth = Math.max(1.5, S * 0.06); c.setLineDash([S * 0.18, S * 0.14]); c.strokeStyle = 'rgba(242,210,122,.7)';
  for (const e of vis) if (e.role === 'in' && e.mate && (!only || e === only || e.mate === only)) { c.beginPath(); c.moveTo(ox + (e.x + 0.5) * S, oy + (e.y + 0.5) * S); c.lineTo(ox + (e.mate.x + 0.5) * S, oy + (e.mate.y + 0.5) * S); c.stroke(); }
  c.restore();
}
// a hood over the half of the tile where items go under (way in) or come up (way out)
function drawTunnelHood(c, e, px, py, S) {
  const cx = px + S / 2, cy = py + S / 2;
  c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2);
  const out = e.role === 'out', y0 = out ? 0 : -S / 2;
  c.fillStyle = lg(c, -S * 0.46, 0, S * 0.46, 0, '#5d554c', '#38322c'); rr(c, -S * 0.47, y0, S * 0.94, S / 2, S * 0.1); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1, S * 0.045); c.stroke();
  c.fillStyle = BELT_COL[e.type]; c.fillRect(-S * 0.44, out ? S * 0.36 : y0 + S * 0.03, S * 0.88, S * 0.11);
  c.fillStyle = '#141210'; c.fillRect(-S * 0.32, out ? 0 : -S * 0.07, S * 0.64, S * 0.07);
  if (!e.role && !e.icon) { c.fillStyle = 'rgba(255,90,60,.8)'; c.beginPath(); c.arc(0, -S * 0.25, S * 0.07, 0, 7); c.fill(); }
  c.restore();
}
function drawBeltItems(c, e, px, py, S) {
  const p = beltPath(e, px, py, S), s = S * 0.38, len = e.len || 1, hood = BUILD[e.type].tunnel && e.role;
  for (const it of e.items) {
    if (hood === 'in' && it.pos > 0.45) continue; // under the ground
    if (hood === 'out' && it.pos < 0.5) continue;
    const t = Math.min(1, it.pos / (hood === 'in' ? 1 : len));
    const [x, y] = bez(p, t), [x2, y2] = bez(p, Math.min(1, t + 0.02)), [x0, y0] = bez(p, Math.max(0, t - 0.02));
    const tx = x2 - x0, ty = y2 - y0, l = Math.hypot(tx, ty) || 1, sg = it.lane ? 1 : -1, o = S * 0.17;
    const ix = x - ty / l * o * sg, iy = y + tx / l * o * sg;
    if (S > 12) { c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(ix + s * 0.06, iy + s * 0.3, s * 0.4, s * 0.17, 0, 0, 7); c.fill(); }
    c.drawImage(icon(it.item), ix - s / 2, iy - s * 0.56, s, s);
  }
}
function stopNum(e) { const P = G.layers[-e.z]; return P ? stopsOf(P).indexOf(e) + 1 : 0; }
function drawRail(c, e, px, py, S) {
  const cx = px + S / 2, cy = py + S / 2, P = e.icon ? null : G.layers[-e.z];
  const arms = []; for (let d = 0; d < 4; d++) { if (e.icon ? d % 2 === 1 : P && railAt(P, e.x + DIRS[d][0], e.y + DIRS[d][1])) arms.push(d); }
  if (!arms.length) arms.push(1, 3);
  if (arms.length === 1) arms.push((arms[0] + 2) & 3);
  const seg = (wd, st, o) => { c.strokeStyle = st; c.lineWidth = S * wd; c.beginPath(); for (const d of arms) { const [dx, dy] = DIRS[d]; c.moveTo(cx + dy * S * o, cy + dx * S * o); c.lineTo(cx + dx * S / 2 + dy * S * o, cy + dy * S / 2 + dx * S * o); } c.stroke(); };
  c.lineCap = 'butt'; if (GFX.hd) { seg(0.9, 'rgba(10,14,8,.22)', 0); seg(0.8, '#7a7268', 0); seg(0.66, '#8d857a', 0); c.fillStyle = '#7a7268'; c.beginPath(); c.arc(cx, cy, S * 0.4, 0, 7); c.fill(); } // ballast
  for (const d of arms) { // sleepers
    const [dx, dy] = DIRS[d];
    for (const f of [0.14, 0.38]) { const x = cx + dx * S * f, y = cy + dy * S * f, sw = dy ? S * 0.78 : S * 0.13, sh = dx ? S * 0.78 : S * 0.13; c.fillStyle = INK; c.fillRect(x - sw / 2 - 1, y - sh / 2 - 1, sw + 2, sh + 2); c.fillStyle = '#7a5632'; c.fillRect(x - sw / 2, y - sh / 2, sw, sh); }
  }
  c.lineCap = 'round';
  for (const o of [-0.22, 0.22]) { seg(0.13, INK, o); seg(0.065, '#c3ccd3', o); }
}
function drawLoco(c, x, y, S, ang, icon) {
  c.save(); c.translate(x, y); c.rotate(ang);
  c.fillStyle = 'rgba(0,0,0,.3)'; rr(c, -S * 0.5, -S * 0.32, S * 1.0, S * 0.7, S * 0.1); c.fill();
  c.fillStyle = GFX.hd ? lg(c, 0, -S * 0.34, 0, S * 0.34, '#d2584a', '#7a2318') : '#8a2f24'; rr(c, -S * 0.48, -S * 0.34, S * 0.96, S * 0.68, S * 0.12); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1, S * 0.045); c.stroke();
  c.fillStyle = '#2a2724'; rr(c, -S * 0.42, -S * 0.22, S * 0.5, S * 0.44, S * 0.06); c.fill();
  if (GFX.hd) { // cab glass, a boiler barrel with bands, and a lamp that throws light ahead
    c.fillStyle = lg(c, 0, -S * 0.2, 0, S * 0.2, '#9fc6d8', '#35505e'); rr(c, -S * 0.38, -S * 0.18, S * 0.18, S * 0.36, S * 0.04); c.fill();
    c.fillStyle = lg(c, 0, -S * 0.2, 0, S * 0.2, '#5a5550', '#1c1a18'); rr(c, -S * 0.16, -S * 0.2, S * 0.3, S * 0.4, S * 0.15); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1, S * 0.035); c.stroke();
    c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.04; for (const bx of [-0.08, 0.04]) { c.beginPath(); c.moveTo(S * bx, -S * 0.19); c.lineTo(S * bx, S * 0.19); c.stroke(); }
    const lt = c.createLinearGradient(S * 0.4, 0, S * 1.6, 0); lt.addColorStop(0, 'rgba(255,240,190,.35)'); lt.addColorStop(1, 'rgba(255,240,190,0)'); c.fillStyle = lt; c.beginPath(); c.moveTo(S * 0.45, -S * 0.05); c.lineTo(S * 1.6, -S * 0.35); c.lineTo(S * 1.6, S * 0.35); c.lineTo(S * 0.45, S * 0.05); c.fill();
  }
  c.fillStyle = '#c9973f'; c.fillRect(S * 0.18, -S * 0.3, S * 0.08, S * 0.6);
  c.fillStyle = '#17130f'; c.beginPath(); c.arc(S * 0.04, 0, S * 0.1, 0, 7); c.fill(); c.strokeStyle = '#c9973f'; c.lineWidth = Math.max(1, S * 0.04); c.stroke(); // chimney
  c.fillStyle = '#f3e6c8'; c.beginPath(); c.arc(S * 0.4, 0, S * 0.07, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1, S * 0.03); c.stroke();
  c.restore();
}
function drawTrain(c, t, ox, oy, S) {
  for (let i = t.cars - 1; i >= 0; i--) {
    const p = carPos(t, i), x = ox + p.x * S, y = oy + p.y * S;
    if (i === 0 || i === t.cars - 1) { drawLoco(c, x, y, S, p.ang + (i ? Math.PI : 0)); continue; }
    c.save(); c.translate(x, y); c.rotate(p.ang);
    c.fillStyle = 'rgba(0,0,0,.3)'; rr(c, -S * 0.44, -S * 0.3, S * 0.96, S * 0.7, S * 0.08); c.fill();
    c.fillStyle = GFX.hd ? lg(c, 0, -S * 0.34, 0, S * 0.34, '#8b96a0', '#434b53') : '#4e565e'; rr(c, -S * 0.46, -S * 0.34, S * 0.92, S * 0.68, S * 0.08); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1, S * 0.045); c.stroke();
    c.fillStyle = '#2f353b'; c.fillRect(-S * 0.38, -S * 0.24, S * 0.76, S * 0.48);
    if (GFX.hd) { c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = Math.max(1, S * 0.03); for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(S * k * 0.15, -S * 0.24); c.lineTo(S * k * 0.15, S * 0.24); c.stroke(); } }
    const inv = t.invs[i - 1], n = inv ? Object.keys(inv) : [];
    if (n.length) { const ic = icon(n[0]), s2 = S * 0.42; c.rotate(-p.ang); c.drawImage(ic, -s2 / 2, -s2 / 2, s2, s2); }
    c.restore();
  }
}
// pipes reach toward neighbours they join
function drawPipe(c, e, px, py, S) {
  const cx = px + S / 2, cy = py + S / 2, P = e.icon ? null : G.layers[-e.z], tun = BUILD[e.type].tunnel;
  const arms = [];
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIRS[d];
    if (e.icon) { if (d === 1 || d === 3) arms.push(d); continue; }
    const o = P && P.entAt(e.x + dx, e.y + dy);
    if (o && (isFluidMember(o) || isFluidMachine(o)) && pipeJoins(e, o)) arms.push(d);
  }
  const n = e.fnet, col = n && n.fluid ? FLUIDS[n.fluid].col : null, lv = n && n.cap ? n.amt / n.cap : 0;
  c.lineCap = 'round';
  const seg = (lw, st) => { c.strokeStyle = st; c.lineWidth = lw; c.beginPath(); for (const d of arms) { c.moveTo(cx, cy); c.lineTo(cx + DIRS[d][0] * S / 2, cy + DIRS[d][1] * S / 2); } if (!arms.length) { c.moveTo(cx - 0.01, cy); c.lineTo(cx, cy); } c.stroke(); };
  seg(S * 0.42, '#3e454c'); seg(S * 0.32, '#8d99a4');
  if (col && lv > 0.01) { c.globalAlpha = 0.35 + lv * 0.65; seg(S * 0.14, col); c.globalAlpha = 1; }
  c.fillStyle = '#6d7882'; c.beginPath(); c.arc(cx, cy, S * 0.2, 0, 7); c.fill();
  if (tun) {
    c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2);
    c.fillStyle = '#3b3631'; rr(c, -S * 0.36, e.tin === false ? 0 : -S * 0.5, S * 0.72, S * 0.5, S * 0.1); c.fill();
    c.fillStyle = '#8d99a4'; c.fillRect(-S * 0.36, e.tin === false ? 0 : -S * 0.12, S * 0.72, S * 0.12);
    if (!e.mate && !e.icon) { c.fillStyle = 'rgba(255,90,60,.8)'; c.beginPath(); c.arc(0, S * 0.25, S * 0.07, 0, 7); c.fill(); }
    c.restore();
  }
}
function drawSplitter(c, e, px, py, S) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2, along = (e.dir & 1) ? h : w;
  c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2);
  const W = (e.dir & 1) ? h : w;
  for (const ox of [-W / 4, W / 4]) {
    c.fillStyle = BELT_COL.splitter; c.fillRect(ox - S * 0.43, -S / 2, S * 0.86, S);
    c.fillStyle = '#2a2724'; c.fillRect(ox - S * 0.33, -S / 2, S * 0.66, S);
  }
  c.fillStyle = '#4a4540'; rr(c, -W / 2 + S * 0.06, -S * 0.2, W - S * 0.12, S * 0.4, S * 0.08); c.fill();
  c.fillStyle = '#c2473a'; rr(c, -W / 2 + S * 0.1, -S * 0.16, W - S * 0.2, S * 0.1, S * 0.04); c.fill();
  c.strokeStyle = '#d9c38a'; c.lineWidth = S * 0.06; c.beginPath(); c.moveTo(-W / 4, S * 0.1); c.lineTo(0, -S * 0.02); c.lineTo(W / 4, S * 0.1); c.stroke();
  // a favoured output: a bright chevron over that lane (left is -x here, the frame faces up), and its filter item
  if (e.prio === 'left' || e.prio === 'right') { const ox = e.prio === 'left' ? -W / 4 : W / 4;
    c.fillStyle = '#ffd36a'; c.beginPath(); c.moveTo(ox - S * 0.18, -S * 0.22); c.lineTo(ox, -S * 0.42); c.lineTo(ox + S * 0.18, -S * 0.22); c.closePath(); c.fill();
    if (e.filter && !e.icon) { c.rotate(-e.dir * Math.PI / 2); const s2 = S * 0.42, [rx, ry] = [[ox, S * 0.28], [-S * 0.28, ox], [-ox, -S * 0.28], [S * 0.28, -ox]][e.dir]; c.drawImage(icon(e.filter), rx - s2 / 2, ry - s2 / 2, s2, s2); } }
  c.restore();
}
// the building layer: machines are drawn on their own canvas, then lit as a set: a warm rim where the sun falls (top left),
// a dark rim on the far side, and a thin outline, so every machine reads as a solid object on a phone too
const ENT = document.createElement('canvas'), ENTX = ENT.getContext('2d'), SIL = document.createElement('canvas'), SILX = SIL.getContext('2d'), RIM = document.createElement('canvas'), RIMX = RIM.getContext('2d');
function layerBegin() {
  for (const c of [ENT, SIL, RIM]) if (c.width !== cv.width || c.height !== cv.height) { c.width = cv.width; c.height = cv.height; }
  ENTX.setTransform(1, 0, 0, 1, 0, 0); ENTX.clearRect(0, 0, ENT.width, ENT.height); ENTX.setTransform(DPR, 0, 0, DPR, 0, 0); return ENTX;
}
function layerEnd(S, night) {
  const W = ENT.width, H = ENT.height, d = Math.max(1, Math.round(Math.min(4, S * 0.07) * DPR));
  ENTX.setTransform(1, 0, 0, 1, 0, 0);
  SILX.globalCompositeOperation = 'copy'; SILX.drawImage(ENT, 0, 0); SILX.globalCompositeOperation = 'source-in'; SILX.fillStyle = '#000'; SILX.fillRect(0, 0, W, H);
  const rim = (dx, dy, col, a) => {
    RIMX.globalCompositeOperation = 'copy'; RIMX.drawImage(SIL, 0, 0); RIMX.globalCompositeOperation = 'destination-out'; RIMX.drawImage(SIL, dx, dy);
    RIMX.globalCompositeOperation = 'source-in'; RIMX.fillStyle = col; RIMX.fillRect(0, 0, W, H);
    ENTX.globalCompositeOperation = 'source-atop'; ENTX.globalAlpha = a; ENTX.drawImage(RIM, 0, 0); ENTX.globalAlpha = 1; ENTX.globalCompositeOperation = 'source-over';
  };
  rim(d, d, '#fff1cf', 0.42 * (1 - night * 0.7));
  rim(-d, -d, '#0a0814', 0.5);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const o = Math.max(1, Math.round(DPR)); ctx.globalAlpha = 0.55;
  for (const [x, y] of [[o, 0], [-o, 0], [0, o], [0, -o]]) ctx.drawImage(SIL, x, y);
  ctx.globalAlpha = 1; ctx.drawImage(ENT, 0, 0); ctx.restore();
}
function shadow(c, px, py, w, h, S) {
  if (GFX.hd && (c === ctx || c === ENTX)) { c = ctx; for (const [o, a] of [[0.55, 0.08], [0.38, 0.1], [0.22, 0.16]]) { c.fillStyle = `rgba(10,8,20,${a})`; rr(c, px + S * o * 0.9, py + S * o, w + S * o * 0.2, h + S * o * 0.2, S * (0.15 + o)); c.fill(); } return; }
  c.fillStyle = 'rgba(0,0,0,.28)'; rr(c, px + S * 0.18, py + S * 0.22, w - S * 0.1, h - S * 0.1, S * 0.15); c.fill();
}
// the one tile a drill drops onto: the middle of its front edge, and for an even side the upper or left of the two middle tiles (sim.js outTarget)
function dropTile(e) {
  const [dx, dy] = DIRS[e.dir], mx = e.x + ((e.w - 1) >> 1), my = e.y + ((e.h - 1) >> 1);
  return dx ? [dx > 0 ? e.x + e.w : e.x - 1, my] : [mx, dy > 0 ? e.y + e.h : e.y - 1];
}
// the spout sits on the edge of that tile and nowhere else, with an arrow out of it, so the art says where the ore lands
function chute(c, e, px, py, S, col) {
  const [dx, dy] = DIRS[e.dir], [tx, ty] = dropTile({ x: 0, y: 0, w: e.w, h: e.h, dir: e.dir });
  c.save(); c.translate(px + (tx + 0.5 - dx * 0.5) * S, py + (ty + 0.5 - dy * 0.5) * S); c.rotate(e.dir * Math.PI / 2);
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.moveTo(-S * 0.36, S * 0.2); c.lineTo(S * 0.36, S * 0.2); c.lineTo(S * 0.3, -S * 0.2); c.lineTo(-S * 0.3, -S * 0.2); c.closePath(); c.fill();
  c.fillStyle = col; c.beginPath(); c.moveTo(-S * 0.33, S * 0.2); c.lineTo(S * 0.33, S * 0.2); c.lineTo(S * 0.25, -S * 0.17); c.lineTo(-S * 0.25, -S * 0.17); c.closePath(); c.fill();
  c.fillStyle = '#17130f'; c.beginPath(); c.moveTo(-S * 0.22, S * 0.14); c.lineTo(S * 0.22, S * 0.14); c.lineTo(S * 0.17, -S * 0.12); c.lineTo(-S * 0.17, -S * 0.12); c.closePath(); c.fill();
  c.fillStyle = '#f2d27a'; c.beginPath(); c.moveTo(0, -S * 0.1); c.lineTo(S * 0.13, S * 0.08); c.lineTo(-S * 0.13, S * 0.08); c.closePath(); c.fill();
  c.restore();
}
// the drop tile marked on the ground: while a drill is being placed, under the mouse, or dropping onto nothing
function dropMark(c, e, ox, oy, S, a) {
  const [tx, ty] = dropTile(e), x = ox + tx * S, y = oy + ty * S;
  c.save(); c.fillStyle = `rgba(120,230,140,${0.16 * a})`; c.fillRect(x + 2, y + 2, S - 4, S - 4);
  c.strokeStyle = `rgba(120,230,140,${0.9 * a})`; c.lineWidth = 2; c.setLineDash([4, 4]); c.strokeRect(x + 2, y + 2, S - 4, S - 4); c.setLineDash([]);
  c.translate(x + S / 2, y + S / 2); c.rotate(e.dir * Math.PI / 2); c.fillStyle = `rgba(190,255,200,${0.9 * a})`;
  c.beginPath(); c.moveTo(0, -S * 0.2); c.lineTo(S * 0.17, S * 0.02); c.lineTo(S * 0.06, S * 0.02); c.lineTo(S * 0.06, S * 0.2); c.lineTo(-S * 0.06, S * 0.2); c.lineTo(-S * 0.06, S * 0.02); c.lineTo(-S * 0.17, S * 0.02); c.closePath(); c.fill();
  c.restore();
}
function shade2(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.round(Math.max(0, Math.min(255, k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
// glows asked for while drawing the building layer wait and are laid on after it, so the layer's outline never darkens them
const DEFER = [];
function glow(c, x, y, r, a, rgb) { if (c === ENTX) { DEFER.push([x, y, r, a, rgb]); return; } if (rgb) return tglow(c, x, y, r, a, rgb); glow0(c, x, y, r, a); }
function tglow(c, x, y, r, a, rgb) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
// a status lamp on every powered machine: green blinking while it works, amber idle, red without power
function machineLamp(c, e, px, py, S, time) {
  const B = BUILD[e.type]; if (!B || !B.elec || e.w < 2 || e.icon) return;
  const st = e.status, on = st === 'working', col = on ? '125,255,150' : st === 'nopower' ? '255,90,70' : '255,200,90';
  const x = px + e.w * S - S * 0.3, y = py + S * 0.3, r = Math.max(1.4, S * 0.065), lit = !on || (time * 1.3 + e.x * 0.37 + e.y * 0.21) % 1 < 0.8;
  c.fillStyle = '#16120f'; c.beginPath(); c.arc(x, y, r * 1.7, 0, 7); c.fill();
  c.fillStyle = lit ? `rgb(${col})` : '#2c3a2e'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  if (lit) glow(c, x, y, r * 5, 0.35 + (1 - sunlight()) * 0.4, col);
}
function glow0(c, x, y, r, a) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,190,80,${a})`); g.addColorStop(0.5, `rgba(255,110,30,${a * 0.5})`); g.addColorStop(1, 'rgba(255,80,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }

// a rail semaphore: a post with an arm and a lamp facing the rail it guards (arm up and green: clear; level and red: held)
function semaLook(P) { // block states, worked out once a frame
  if (P._semaT === G.time && P._semaL) return P._semaL;
  const m = new Map(); for (const e of P.ents.values()) if (e.k === 'sema') m.set(e.id, semaState(P, e));
  P._semaT = G.time; return (P._semaL = m);
}
function drawSema(c, e, px, py, S, time) {
  const cx = px + S / 2, cy = py + S / 2, chain = BUILD[e.type].chain;
  const st = e.icon ? 'clear' : (semaLook(G.layers[-e.z]).get(e.id) || 'norail'), clear = st === 'clear';
  const [dx, dy] = DIRS[e.dir || 0];
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(cx + S * 0.12, cy + S * 0.2, S * 0.26, S * 0.14, 0, 0, 7); c.fill();
  c.fillStyle = '#6d665c'; rr(c, cx - S * 0.2, cy + S * 0.08, S * 0.4, S * 0.22, S * 0.05); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1, S * 0.04); c.stroke(); // concrete foot
  c.fillStyle = lg(c, cx - S * 0.06, 0, cx + S * 0.06, 0, '#4a443e', '#25211d'); c.fillRect(cx - S * 0.05, cy - S * 0.36, S * 0.1, S * 0.5); c.strokeRect(cx - S * 0.05, cy - S * 0.36, S * 0.1, S * 0.5); // post
  // the head, turned toward the guarded rail
  c.save(); c.translate(cx, cy - S * 0.22); c.rotate(Math.atan2(dy, dx));
  c.fillStyle = chain ? lg(c, 0, -S * 0.16, 0, S * 0.16, '#5c7a96', '#2c3c4c') : lg(c, 0, -S * 0.16, 0, S * 0.16, '#c9973f', '#6a4a1c');
  rr(c, -S * 0.1, -S * 0.15, S * 0.24, S * 0.3, S * 0.06); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1, S * 0.04); c.stroke();
  const lamps = chain ? [-0.07, 0.07] : [0], col = clear ? '125,255,150' : st === 'norail' ? '150,150,150' : '255,80,60';
  for (const o of lamps) { c.fillStyle = '#141110'; c.beginPath(); c.arc(S * 0.06, S * o, S * 0.065, 0, 7); c.fill(); c.fillStyle = `rgb(${col})`; c.beginPath(); c.arc(S * 0.06, S * o, S * 0.045, 0, 7); c.fill(); }
  c.restore();
  // the arm: a striped blade, raised when clear
  const ang = clear ? -0.8 : 0, side = dx !== 0 ? -1 : 1;
  c.save(); c.translate(cx, cy - S * 0.34); c.rotate(ang * side);
  c.fillStyle = INK; c.fillRect((side > 0 ? 0 : -S * 0.36) - S * 0.025, -S * 0.065, S * 0.41, S * 0.13);
  c.fillStyle = '#e9dcc2'; c.fillRect(side > 0 ? 0 : -S * 0.36, -S * 0.04, S * 0.36, S * 0.08);
  c.fillStyle = '#b8382c'; for (const f of [0.08, 0.22]) c.fillRect((side > 0 ? 1 : -1) * S * f - (side > 0 ? 0 : S * 0.06), -S * 0.04, S * 0.06, S * 0.08);
  c.restore();
  if (!e.icon && st !== 'norail') glow(c, cx + dx * S * 0.06, cy - S * 0.22 + dy * S * 0.06, S * 0.4, 0.35 + (1 - sunlight()) * 0.4, col);
}
// comparators and reckoners: a two-tile cabinet; the back end reads (dull terminal), the front end sends (brass terminal, lit while sending)
function drawCombi(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, calc = BUILD[e.type].mode === 'calc';
  shadow(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S);
  c.fillStyle = calc ? lg(c, 0, py, 0, py + h, '#6f8a74', '#33473a') : lg(c, 0, py, 0, py + h, '#7a6f8e', '#3a3348'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.1); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = Math.max(1, S * 0.03); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.1); c.stroke();
  const { back, front } = e.icon ? { back: { x: 0, y: e.h - 1 }, front: { x: 0, y: 0 } } : combiEnds(e);
  const bx = px + (back.x - e.x + 0.5) * S, by = py + (back.y - e.y + 0.5) * S, fx = px + (front.x - e.x + 0.5) * S, fy = py + (front.y - e.y + 0.5) * S;
  const sending = !e.icon && e.cout && Object.keys(e.cout).length;
  c.fillStyle = '#2b2724'; c.beginPath(); c.arc(bx, by, S * 0.16, 0, 7); c.fill(); c.fillStyle = '#8b8f92'; c.beginPath(); c.arc(bx, by, S * 0.09, 0, 7); c.fill();
  c.fillStyle = '#2b2724'; c.beginPath(); c.arc(fx, fy, S * 0.16, 0, 7); c.fill(); c.fillStyle = sending ? '#ffe08a' : '#c9973f'; c.beginPath(); c.arc(fx, fy, S * 0.09, 0, 7); c.fill();
  if (sending) glow(c, fx, fy, S * 0.45, 0.5, '255,214,120');
  // the face: its symbol between the two ends
  c.fillStyle = '#f3e6c8'; c.font = `bold ${Math.max(6, S * 0.34)}px Barlow, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(calc ? '±' : '≷', (bx + fx) / 2, (by + fy) / 2);
}
// signal wires: a gentle sag between the ends
function drawCircuitWires(ctx, P, ox, oy, S, time, ui) {
  const ws = wiresOn(P);
  if (ws.length && S > 8) {
    ctx.lineCap = 'round';
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass ? 'rgba(110,210,150,.9)' : 'rgba(10,30,20,.55)'; ctx.lineWidth = Math.max(1, S * (pass ? 0.045 : 0.09));
      ctx.beginPath();
      for (const wv of ws) {
        const a = P.ents.get(wv.a), b = P.ents.get(wv.b); if (!a || !b) continue;
        const p = wirePoint(a, wv.ap), q = wirePoint(b, wv.bp), x1 = ox + p.x * S, y1 = oy + (p.y - 0.25) * S, x2 = ox + q.x * S, y2 = oy + (q.y - 0.25) * S;
        if (Math.max(x1, x2) < -S || Math.min(x1, x2) > CW + S || Math.max(y1, y2) < -S || Math.min(y1, y2) > CH + S) continue;
        const sag = Math.min(S * 0.9, Math.hypot(x2 - x1, y2 - y1) * 0.12);
        ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + sag, x2, y2);
      }
      ctx.stroke();
    }
    for (const wv of ws) for (const [id, port] of [[wv.a, wv.ap], [wv.b, wv.bp]]) { const e = P.ents.get(id); if (!e) continue; const p = wirePoint(e, port); ctx.fillStyle = '#d98a3a'; ctx.beginPath(); ctx.arc(ox + p.x * S, oy + (p.y - 0.25) * S, Math.max(1.5, S * 0.06), 0, 7); ctx.fill(); }
  }
  // the wire tool: outline what can take a wire, and run a loose wire to the pointer
  if (ui.cursor && ITEMS[ui.cursor] && ITEMS[ui.cursor].wire) {
    ctx.strokeStyle = 'rgba(110,210,150,.55)'; ctx.lineWidth = Math.max(1, S * 0.04); ctx.setLineDash([S * 0.12, S * 0.1]);
    for (const e of P.ents.values()) if (WIREABLE.has(e.k) && e.k !== 'belt' && Math.abs(e.x - cam.x) < CW / S && Math.abs(e.y - cam.y) < CH / S) ctx.strokeRect(ox + e.x * S + 2, oy + e.y * S + 2, e.w * S - 4, e.h * S - 4);
    ctx.setLineDash([]);
    const a = ui.wireA && P.ents.get(ui.wireA.id);
    if (a && ui.hover) {
      const p = wirePoint(a, ui.wireA.port), x1 = ox + p.x * S, y1 = oy + (p.y - 0.25) * S, x2 = ox + (ui.hover.x + 0.5) * S, y2 = oy + (ui.hover.y + 0.25) * S;
      const far = Math.hypot(ui.hover.x + 0.5 - p.x, ui.hover.y + 0.5 - p.y) > WIRE_REACH;
      ctx.strokeStyle = far ? 'rgba(255,110,90,.9)' : 'rgba(150,240,180,.95)'; ctx.lineWidth = Math.max(1.5, S * 0.06);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + S * 0.4, x2, y2); ctx.stroke();
    }
  }
}
// Each ore has its own lump, so a patch reads by shape as well as colour: iron in blocky chunks, copper in
// round nuggets, coal in sharp shards, stone in flat slabs, quartz in crystal points, tungsten in cubes.
const ORE_SHAPE = {
  1: [[-1, -0.1], [-0.45, -0.8], [0.5, -0.7], [1, 0], [0.6, 0.7], [-0.6, 0.65]],
  3: [[-1, 0.5], [-0.5, -0.55], [0, -0.1], [0.45, -0.95], [1, 0.5]],
  4: [[-1.1, 0.1], [-0.8, -0.4], [0.7, -0.45], [1.1, 0], [0.9, 0.45], [-0.85, 0.5]],
  5: [[-0.75, 0.6], [-0.6, -0.3], [-0.3, -0.75], [0, -0.3], [0.15, -1.2], [0.5, -0.45], [0.75, 0.6]],
  7: [[-0.8, -0.35], [0, -0.8], [0.8, -0.35], [0.8, 0.45], [0, 0.85], [-0.8, 0.45]],
};
function oreLump(c, o, x, y, r, col, h) {
  const sh = ORE_SHAPE[o], flip = h > 0.5 ? -1 : 1;
  if (!sh) { // copper and the rest: round nuggets, two to a lump
    for (const [dx, dy, q] of o === 2 ? [[0.3, 0.1, 0.75], [-0.3, -0.05, 0.85]] : [[0, 0, 1]]) {
      const nx = x + dx * r * flip, ny = y + dy * r, nr = r * q * 0.85;
      c.fillStyle = col[0]; c.beginPath(); c.ellipse(nx, ny + nr * 0.25, nr, nr * 0.8, 0, 0, 7); c.fill();
      c.fillStyle = col[1]; c.beginPath(); c.ellipse(nx - nr * 0.1, ny, nr * 0.85, nr * 0.65, 0, 0, 7); c.fill();
      c.fillStyle = col[2]; c.beginPath(); c.ellipse(nx - nr * 0.35, ny - nr * 0.25, nr * 0.3, nr * 0.2, -0.5, 0, 7); c.fill();
    }
    return;
  }
  const poly = (k, oy2) => { c.beginPath(); for (const [px2, py2] of sh) c.lineTo(x + px2 * r * k * flip, y + oy2 + py2 * r * k); c.closePath(); c.fill(); };
  c.fillStyle = col[0]; poly(1, r * 0.22); c.fillStyle = col[1]; poly(0.9, 0);
  // one lit facet toward the upper left
  const a = sh[flip > 0 ? 1 : 2], b = sh[flip > 0 ? 2 : 1]; c.fillStyle = col[2]; c.beginPath(); c.moveTo(x + a[0] * r * 0.8 * flip, y + a[1] * r * 0.8); c.lineTo(x + b[0] * r * 0.8 * flip, y + b[1] * r * 0.8); c.lineTo(x + (a[0] + b[0]) * 0.2 * r * flip, y + (a[1] + b[1]) * 0.12 * r); c.closePath(); c.fill();
}
// what a wire stays fully visible over: its own poles and the flat things on the ground
const WIRE_OVER = new Set(['pole', 'belt', 'pipe', 'rail', 'road', 'wall', 'prop', 'lamp']);
function drawEntity(c, e, px, py, S, time) {
  if (drawTall(c, e, px, py, S, time)) return; // machines.js: the buildings redrawn as tall machines
  if (PLAT_TYPES.has(e.type)) return drawPlatEnt(c, e, px, py, S, time);
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2, t = e.anim || 0;
  switch (e.k) {
    case 'belt': drawBelt(c, e, px, py, S, time); break;
    case 'splitter': drawSplitter(c, e, px, py, S); break;
    case 'chest': {
      shadow(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S);
      const iron = e.type !== 'chest', logi = BUILD[e.type].logi;
      c.fillStyle = logi ? lg(c, 0, py, 0, py + h, logi === 'provider' ? '#d06a5a' : '#5a8fd0', logi === 'provider' ? '#7a2f24' : '#24467a') : iron ? lg(c, 0, py, 0, py + h, '#9aa4ad', '#5d666e') : lg(c, 0, py, 0, py + h, '#b07a3e', '#6f4520');
      rr(c, px + S * 0.12, py + S * 0.12, w - S * 0.24, h - S * 0.24, S * 0.08); c.fill();
      c.strokeStyle = iron ? '#40474e' : '#4f3016'; c.lineWidth = S * 0.05;
      for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(px + S * 0.14, py + S * (0.12 + i * 0.25)); c.lineTo(px + w - S * 0.14, py + S * (0.12 + i * 0.25)); c.stroke(); }
      c.fillStyle = '#d4b45a'; c.fillRect(cx - S * 0.06, py + S * 0.4, S * 0.12, S * 0.14);
      break;
    }
    case 'furnace': {
      shadow(c, px, py, w, h, S);
      const stl = e.type !== 'stone-furnace';
      c.fillStyle = stl ? lg(c, px, py, px, py + h, '#8f98a3', '#454c55') : lg(c, px, py, px, py + h, '#9b8f80', '#5a5047'); rr(c, px + S * 0.1, py + S * 0.08, w - S * 0.2, h - S * 0.16, S * (stl ? 0.15 : 0.3)); c.fill();
      if (stl) { c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.05; rr(c, px + S * 0.16, py + S * 0.14, w - S * 0.32, h - S * 0.28, S * 0.12); c.stroke(); }
      c.strokeStyle = 'rgba(40,30,25,.35)'; c.lineWidth = S * 0.04;
      for (let j = 0; j < 4; j++) { c.beginPath(); c.moveTo(px + S * 0.2, py + S * (0.45 + j * 0.35)); c.lineTo(px + w - S * 0.2, py + S * (0.45 + j * 0.35)); c.stroke(); }
      c.fillStyle = '#2a201b'; c.beginPath(); c.arc(cx, cy - S * 0.15, S * 0.45, 0, 7); c.fill();
      c.fillStyle = '#3b2e26'; rr(c, cx - S * 0.4, cy + S * 0.4, S * 0.8, S * 0.38, S * 0.1); c.fill();
      if (e.working) { const f = 0.75 + Math.sin(t * 13) * 0.12 + Math.sin(t * 31) * 0.08; glow(c, cx, cy + S * 0.55, S * 0.9 * f, 0.9); glow(c, cx, cy - S * 0.15, S * 0.4, 0.5); }
      break;
    }
    case 'drill': {
      shadow(c, px, py, w, h, S);
      const el = e.type === 'electric-drill';
      c.fillStyle = el ? lg(c, px, py, px, py + h, '#6f7d86', '#3d474e') : lg(c, px, py, px, py + h, '#7a6a5a', '#3f352c');
      rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.18); c.fill();
      c.strokeStyle = el ? '#3f9a92' : '#b88a3e'; c.lineWidth = S * 0.08; rr(c, px + S * 0.2, py + S * 0.2, w - S * 0.4, h - S * 0.4, S * 0.12); c.stroke();
      const R = Math.min(w, h) * 0.3, spin = (e.status === 'working' ? t * 5 : 0);
      c.fillStyle = '#2b2622'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
      c.strokeStyle = el ? '#c5d2d8' : '#c9b48a'; c.lineWidth = S * 0.1; c.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const a = spin + i * 2.094; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R * 0.85, cy + Math.sin(a) * R * 0.85); c.stroke(); }
      c.fillStyle = el ? '#3f9a92' : '#b88a3e'; c.beginPath(); c.arc(cx, cy, R * 0.25, 0, 7); c.fill();
      chute(c, e, px, py, S, el ? '#566269' : '#5d4e40');
      if (!el && e.status === 'working') glow(c, px + w - S * 0.35, py + h - S * 0.35, S * 0.3, 0.7);
      break;
    }
    case 'inserter': {
      const col = BUILD[e.type].color;
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(cx + S * 0.08, cy + S * 0.1, S * 0.3, 0, 7); c.fill();
      c.fillStyle = '#3a3532'; rr(c, cx - S * 0.28, cy - S * 0.28, S * 0.56, S * 0.56, S * 0.1); c.fill();
      c.fillStyle = col; c.beginPath(); c.arc(cx, cy, S * 0.16, 0, 7); c.fill();
      if (BUILD[e.type].reach > 1) { c.strokeStyle = col; c.lineWidth = S * 0.05; c.beginPath(); c.arc(cx, cy, S * 0.24, 0, 7); c.stroke(); }
      if (e.filter && !e.icon) { const s2 = S * 0.36; c.drawImage(icon(e.filter), cx + S * 0.05, cy + S * 0.05, s2, s2); }
      break;
    }
    case 'pole': {
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = S * 0.16; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + S * 0.9, cy + S * 0.5); c.stroke();
      c.fillStyle = '#6b4626'; c.beginPath(); c.arc(cx, cy, S * 0.17, 0, 7); c.fill();
      c.fillStyle = '#8a5f37'; c.fillRect(cx - S * 0.36, cy - S * 0.33, S * 0.72, S * 0.12);
      c.fillStyle = '#d5e6ef'; for (const o of [-0.3, 0.3]) { c.beginPath(); c.arc(cx + o * S, cy - S * 0.33, S * 0.06, 0, 7); c.fill(); }
      break;
    }
    case 'pipe': drawPipe(c, e, px, py, S); break;
    case 'booster': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#7b8590', '#3b4248'); rr(c, px + S * 0.15, py + S * 0.15, w - S * 0.3, h - S * 0.3, S * 0.2); c.fill();
      const on = e.working, pul = on ? 0.5 + Math.sin(t * 4) * 0.3 : 0.15;
      c.fillStyle = `rgba(120,200,255,${pul})`; c.beginPath(); c.arc(cx, cy, S * 0.45, 0, 7); c.fill();
      c.fillStyle = '#d9e3ea'; c.beginPath(); c.arc(cx, cy, S * 0.22, 0, 7); c.fill();
      break;
    }
    case 'dock': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#8a9584', '#4b5447'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.25); c.fill();
      c.fillStyle = '#2a2724'; rr(c, px + S * 0.6, py + S * 0.6, w - S * 1.2, h - S * 1.2, S * 0.2); c.fill();
      c.strokeStyle = '#d9a62e'; c.lineWidth = S * 0.08; c.beginPath(); c.moveTo(cx - S * 0.5, cy); c.lineTo(cx + S * 0.5, cy); c.moveTo(cx, cy - S * 0.5); c.lineTo(cx, cy + S * 0.5); c.stroke();
      c.fillStyle = (e.inv && e.inv.drone) ? '#6fcf6a' : '#c0392b'; c.beginPath(); c.arc(px + w - S * 0.45, py + S * 0.45, S * 0.12, 0, 7); c.fill();
      break;
    }
    case 'pad': {
      c.fillStyle = '#5c5f62'; rr(c, px + S * 0.05, py + S * 0.05, w - S * 0.1, h - S * 0.1, S * 0.2); c.fill();
      c.strokeStyle = '#d9a62e'; c.lineWidth = S * 0.12; c.beginPath(); c.arc(cx, cy, w * 0.32, 0, 7); c.stroke();
      c.fillStyle = '#f3e6c8'; c.font = `bold ${S * 0.9}px Barlow, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', cx, cy + S * 0.04);
      break;
    }
    case 'receiver': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = '#3b4248'; rr(c, px + S * 0.3, py + S * 0.3, w - S * 0.6, h - S * 0.6, S * 0.2); c.fill();
      const tap = e.type === 'hole-tap';
      c.fillStyle = tap ? lg(c, px, py, px + w, py + h, '#c9a8ff', '#7a50c0') : lg(c, px, py, px + w, py + h, '#f2d27a', '#c9973f'); c.beginPath(); c.ellipse(cx, cy - S * 0.2, w * 0.42, h * 0.3, 0, 0, 7); c.fill();
      c.fillStyle = tap ? '#120a1a' : '#6a5020'; c.beginPath(); c.arc(cx, cy - S * 0.2, S * 0.18, 0, 7); c.fill();
      if (e.beam > 0 && !e.icon) { c.strokeStyle = tap ? `rgba(190,150,255,${0.35 + Math.sin(t * 6) * 0.15})` : `rgba(255,230,140,${0.35 + Math.sin(t * 6) * 0.15})`; c.lineWidth = S * 0.3; c.beginPath(); c.moveTo(cx, cy - S * 0.2); c.lineTo(cx + S * 2, cy - S * 12); c.stroke(); }
      break;
    }
    case 'forge': {
      // a ring of magnetic towers around a well of light: the beam goes up to the star
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#4a4258', '#1c1824'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.6); c.fill();
      c.fillStyle = '#0c0a12'; c.beginPath(); c.arc(cx, cy, S * 1.4, 0, 7); c.fill();
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + (e.working ? t * 0.6 : 0), x = cx + Math.cos(a) * S * 1.85, y = cy + Math.sin(a) * S * 1.85; c.fillStyle = '#9aa4ad'; c.beginPath(); c.arc(x, y, S * 0.28, 0, 7); c.fill(); c.fillStyle = e.working ? '#8ce0ff' : '#3b4248'; c.beginPath(); c.arc(x, y, S * 0.13, 0, 7); c.fill(); }
      if (e.working && !e.icon) {
        const g = c.createRadialGradient(cx, cy, 0, cx, cy, S * 1.4); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.5, 'rgba(255,200,110,.8)'); g.addColorStop(1, 'rgba(255,140,60,.1)'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * 1.4, 0, 7); c.fill();
        c.strokeStyle = `rgba(255,225,150,${0.45 + Math.sin(t * 8) * 0.15})`; c.lineWidth = S * 0.5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + S * 3, cy - S * 16); c.stroke();
        c.strokeStyle = 'rgba(140,224,255,.5)'; c.lineWidth = S * 0.12; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + S * 3, cy - S * 16); c.stroke();
      } else if (e.icon) { c.fillStyle = '#f2d27a'; c.beginPath(); c.arc(cx, cy, S * 0.8, 0, 7); c.fill(); }
      break;
    }
    case 'breaker': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#6b3d2a', '#2a1810'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.4); c.fill();
      c.save(); c.translate(cx, cy); c.rotate(e.working ? t * 3 : 0);
      c.fillStyle = '#9aa4ad'; for (let k = 0; k < 6; k++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(S * 0.5, -S * 1.6); c.lineTo(-S * 0.5, -S * 1.6); c.closePath(); c.fill(); }
      c.restore();
      if (e.working) glow(c, cx, cy, S * 2.5, 0.9);
      break;
    }
    case 'rail': drawRail(c, e, px, py, S); break;
    case 'rod': {
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(cx + S * 0.08, py + S * 0.85, S * 0.28, S * 0.1, 0, 0, 7); c.fill();
      c.fillStyle = '#5b5f66'; c.fillRect(cx - S * 0.2, py + S * 0.72, S * 0.4, S * 0.14);
      c.fillStyle = lg(c, cx - S * 0.05, 0, cx + S * 0.05, 0, '#d9a640', '#8a6420'); c.fillRect(cx - S * 0.05, py - S * 0.5, S * 0.1, S * 1.25);
      c.fillStyle = '#f3d27a'; c.beginPath(); c.moveTo(cx, py - S * 0.75); c.lineTo(cx + S * 0.1, py - S * 0.45); c.lineTo(cx - S * 0.1, py - S * 0.45); c.closePath(); c.fill();
      break;
    }
    case 'field': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#4b5a6e', '#232b36'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.3); c.fill();
      c.strokeStyle = '#8fa3bb'; c.lineWidth = S * 0.06; for (const r of [0.95, 0.7]) { c.beginPath(); c.arc(cx, cy, S * r, 0, 7); c.stroke(); }
      const on = e.icon || e.on, pulse = on ? 0.6 + 0.4 * Math.sin(time * 4) : 0.15;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, S * 0.6); g.addColorStop(0, `rgba(200,240,255,${pulse})`); g.addColorStop(1, `rgba(60,150,255,${pulse * 0.3})`);
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * 0.55, 0, 7); c.fill();
      break;
    }
    case 'wall': {
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(px + S * 0.12, py + S * 0.18, w, h);
      c.fillStyle = lg(c, px, py, px, py + h, '#b3a58f', '#7a6e5c'); c.fillRect(px, py, w, h);
      c.strokeStyle = '#5e5446'; c.lineWidth = Math.max(1, S * 0.04);
      for (const yy of [0.33, 0.66]) { c.beginPath(); c.moveTo(px, py + h * yy); c.lineTo(px + w, py + h * yy); c.stroke(); }
      c.beginPath(); c.moveTo(px + w * 0.5, py); c.lineTo(px + w * 0.5, py + h * 0.33); c.moveTo(px + w * 0.25, py + h * 0.33); c.lineTo(px + w * 0.25, py + h * 0.66); c.moveTo(px + w * 0.75, py + h * 0.33); c.lineTo(px + w * 0.75, py + h * 0.66); c.stroke();
      break;
    }
    case 'turret': {
      shadow(c, px, py, w, h, S);
      const laser = !!BUILD[e.type].elec;
      c.fillStyle = lg(c, px, py, px, py + h, laser ? '#59606e' : '#8b7d66', laser ? '#2b303a' : '#4e4536'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.25); c.fill();
      c.fillStyle = laser ? '#1b1e25' : '#3a3228'; c.beginPath(); c.arc(cx, cy, S * 0.62, 0, 7); c.fill();
      const aim = e.aim !== undefined ? e.aim : time * 0.3;
      c.save(); c.translate(cx, cy); c.rotate(aim); c.fillStyle = laser ? '#c9d2e0' : '#a7a9ad'; c.fillRect(0, -S * 0.09, S * 0.95, S * 0.18); c.fillStyle = laser ? '#ff5a5a' : '#6b6e73'; c.fillRect(S * 0.85, -S * 0.1, S * 0.14, S * 0.2); c.restore();
      c.fillStyle = laser ? '#ff7070' : '#d9a640'; c.beginPath(); c.arc(cx, cy, S * 0.22, 0, 7); c.fill();
      break;
    }
    case 'barracks': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#8a8070', '#5b5244'); rr(c, px + S * 0.1, py + S * 0.3, w - S * 0.2, h - S * 0.4, S * 0.15); c.fill();
      c.fillStyle = '#6b3d2e'; c.beginPath(); c.moveTo(px + S * 0.05, py + S * 0.45); c.lineTo(cx, py - S * 0.15); c.lineTo(px + w - S * 0.05, py + S * 0.45); c.closePath(); c.fill();
      c.fillStyle = '#2b241c'; c.fillRect(cx - S * 0.45, py + h - S * 1.1, S * 0.9, S * 1.0);
      c.fillStyle = '#c9973f'; c.fillRect(px + S * 0.5, py + S * 0.1, S * 0.06, S * 0.9); c.fillStyle = '#b8402e'; c.fillRect(px + S * 0.56, py + S * 0.1, S * 0.5, S * 0.32);
      for (let i = 0; i < Math.min(10, e.garrison || 0); i++) { c.fillStyle = '#e8d9b0'; c.beginPath(); c.arc(px + S * (0.6 + (i % 5) * 0.65), py + S * (1.6 + (i / 5 | 0) * 0.55), S * 0.13, 0, 7); c.fill(); }
      break;
    }
    case 'tradepost': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#9a7a4e', '#6a5030'); rr(c, px + S * 0.1, py + S * 0.4, w - S * 0.2, h - S * 0.5, S * 0.12); c.fill();
      c.fillStyle = '#c9973f'; c.beginPath(); c.moveTo(px, py + S * 0.55); c.lineTo(px + w * 0.25, py + S * 0.05); c.lineTo(px + w * 0.75, py + S * 0.05); c.lineTo(px + w, py + S * 0.55); c.closePath(); c.fill();
      c.strokeStyle = '#7a3e1e'; c.lineWidth = S * 0.06; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(px + w * i / 5, py + S * 0.1); c.lineTo(px + w * i / 5 + (i - 2.5) * S * 0.1, py + S * 0.55); c.stroke(); }
      for (const [ox, col] of [[0.7, '#b07a3a'], [1.5, '#7c8894'], [2.3, '#9a5530']]) { c.fillStyle = col; c.fillRect(px + S * ox - S * 0.25, py + h - S * 1.0, S * 0.5, S * 0.5); }
      break;
    }
    case 'rival': {
      const r = rivalOf(e.rid), col = (r && r.color) || '#9b6bd6', kind = BUILD[e.type].rival, ours = r && r.state === 'assimilated';
      shadow(c, px, py, w, h, S);
      if (kind === 'hall') {
        c.fillStyle = lg(c, px, py, px, py + h, shade2(col, 0.25), shade2(col, -0.55)); c.beginPath(); c.ellipse(cx, cy + S * 0.3, w * 0.48, h * 0.42, 0, 0, 7); c.fill();
        c.fillStyle = shade2(col, -0.3); for (const [ox, oy, rr2] of [[-1.3, -0.6, 0.7], [1.3, -0.6, 0.7], [0, -1.2, 0.95]]) { c.beginPath(); c.arc(cx + ox * S, cy + oy * S, rr2 * S, Math.PI, 0); c.fill(); }
        c.fillStyle = shade2(col, 0.45); c.beginPath(); c.arc(cx, cy - S * 1.2, S * 0.35, 0, 7); c.fill();
        c.fillStyle = 'rgba(255,240,200,.85)'; for (let i = -2; i <= 2; i++) c.fillRect(cx + i * S * 0.5 - S * 0.08, cy + S * 0.5, S * 0.16, S * 0.3);
        if (ours) { c.strokeStyle = '#f2d27a'; c.lineWidth = S * 0.1; c.beginPath(); c.ellipse(cx, cy + S * 0.3, w * 0.5, h * 0.44, 0, 0, 7); c.stroke(); }
      } else if (kind === 'works') {
        c.fillStyle = lg(c, px, py, px, py + h, shade2(col, -0.2), shade2(col, -0.7)); rr(c, px + S * 0.1, py + S * 0.3, w - S * 0.2, h - S * 0.4, S * 0.2); c.fill();
        c.fillStyle = shade2(col, -0.5); for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(px + S * (0.15 + i * 0.9), py + S * 0.9); c.lineTo(px + S * (0.6 + i * 0.9), py + S * 0.35); c.lineTo(px + S * (1.05 + i * 0.9), py + S * 0.9); c.fill(); }
        c.fillStyle = '#3a3330'; c.fillRect(px + w - S * 0.75, py - S * 0.6, S * 0.4, S * 1.4);
        const lit = 0.6 + 0.4 * Math.sin(time * 3 + e.x); c.fillStyle = `rgba(255,170,80,${lit})`; for (let i = 0; i < 4; i++) c.fillRect(px + S * (0.35 + i * 0.6), py + h - S * 0.9, S * 0.3, S * 0.35);
        if (!e.icon) for (let i = 0; i < 4; i++) { const k = ((time * 0.35 + i / 4) % 1); c.fillStyle = `rgba(70,64,62,${0.5 * (1 - k)})`; c.beginPath(); c.arc(px + w - S * 0.55 + k * S * 1.2, py - S * 0.6 - k * S * 2.2, S * (0.25 + k * 0.6), 0, 7); c.fill(); }
      } else if (kind === 'wall') {
        c.fillStyle = shade2(col, -0.65); c.fillRect(px + S * 0.05, py + S * 0.2, S * 0.9, S * 0.75);
        c.fillStyle = shade2(col, -0.3); c.fillRect(px + S * 0.05, py + S * 0.05, S * 0.9, S * 0.3);
        c.fillStyle = shade2(col, -0.8); for (let i = 0; i < 3; i++) c.fillRect(px + S * (0.12 + i * 0.3), py - S * 0.08, S * 0.16, S * 0.16);
      } else if (kind === 'outpost') {
        c.fillStyle = lg(c, px, py, px, py + h, shade2(col, 0.1), shade2(col, -0.6)); c.beginPath(); c.moveTo(px + S * 0.2, py + h - S * 0.2); c.lineTo(cx, py + S * 0.1); c.lineTo(px + w - S * 0.2, py + h - S * 0.2); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,240,200,.8)'; c.fillRect(cx - S * 0.15, cy + S * 0.3, S * 0.3, S * 0.5);
      } else {
        c.fillStyle = shade2(col, -0.5); c.fillRect(cx - S * 0.35, py + S * 0.2, S * 0.7, h - S * 0.3);
        c.fillStyle = shade2(col, 0.2); c.beginPath(); c.moveTo(cx - S * 0.6, py + S * 0.35); c.lineTo(cx, py - S * 0.25); c.lineTo(cx + S * 0.6, py + S * 0.35); c.closePath(); c.fill();
        c.fillStyle = '#ffe9b0'; c.beginPath(); c.arc(cx, py + S * 0.55, S * 0.12, 0, 7); c.fill();
      }
      break;
    }
    case 'compute': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#2f3540', '#151a21'); rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.2); c.fill();
      for (let r = 0; r < 3; r++) for (let q = 0; q < 2; q++) {
        const rx = px + S * (0.4 + q * 1.7), ry = py + S * (0.45 + r * 1.1);
        c.fillStyle = '#0b0e13'; c.fillRect(rx, ry, S * 1.5, S * 0.8);
        for (let l = 0; l < 6; l++) { const on = (e.working || e.icon) && hash2(l + q * 7, r, ((time * 6) | 0) % 50) > 0.45; c.fillStyle = on ? (aiGap() > 0 ? '#ff6a5a' : '#6fd6ff') : '#22303c'; c.fillRect(rx + S * (0.12 + l * 0.22), ry + S * 0.15, S * 0.12, S * 0.12); }
        c.fillStyle = '#3b4552'; c.fillRect(rx + S * 0.1, ry + S * 0.45, S * 1.3, S * 0.06); c.fillRect(rx + S * 0.1, ry + S * 0.6, S * 1.3, S * 0.06);
      }
      break;
    }
    case 'oversight': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#d8d2c4', '#9a9282'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.3); c.fill();
      c.fillStyle = '#47505c'; c.beginPath(); c.arc(cx, cy, S * 1.0, 0, 7); c.fill();
      c.fillStyle = '#f2efe6'; c.beginPath(); c.ellipse(cx, cy, S * 0.7, S * 0.42, 0, 0, 7); c.fill();
      const look = Math.sin(time * 0.7) * S * 0.25;
      c.fillStyle = e.working || e.icon ? '#2f8f6b' : '#555'; c.beginPath(); c.arc(cx + look, cy, S * 0.3, 0, 7); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(cx + look, cy, S * 0.13, 0, 7); c.fill();
      break;
    }
    case 'wheel': case 'nursery': case 'reclaimer': drawEcoEnt(c, e, px, py, S, time); break;
    case 'house': case 'farm': case 'market': case 'amenity': drawPeopleEnt(c, e, px, py, S, time); break;
    case 'magma': case 'heater': case 'lifter': case 'skimmer': drawTraitEnt(c, e, px, py, S, time); break;
    case 'still': case 'ward': case 'dish': drawRuinEnt(c, e, px, py, S, time); break;
    case 'scrubber': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#7f9a86', '#3d5546'); rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.2); c.fill();
      for (const [fx, fy] of [[0.9, 0.9], [2.1, 0.9], [0.9, 2.1], [2.1, 2.1]]) {
        const x = px + fx * S, y = py + fy * S; c.fillStyle = '#26342b'; c.beginPath(); c.arc(x, y, S * 0.42, 0, 7); c.fill();
        c.save(); c.translate(x, y); c.rotate(e.working ? time * 8 : 0); c.fillStyle = '#b8cfc0'; for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.fillRect(-S * 0.05, 0, S * 0.1, S * 0.36); } c.restore();
      }
      break;
    }
    case 'reactor': {
      shadow(c, px, py, w, h, S);
      const fus = e.type === 'fusion-reactor';
      c.fillStyle = lg(c, px, py, px, py + h, fus ? '#6c6a86' : '#a9a59b', fus ? '#2d2b40' : '#5e5a52'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.35); c.fill();
      const hot = Math.min(1, (e.heat || 0) / 100), run = e.icon ? 0.8 : (e.load || 0);
      if (fus) {
        c.strokeStyle = `rgba(190,120,255,${0.4 + 0.5 * run})`; c.lineWidth = S * 0.35; c.beginPath(); c.ellipse(cx, cy, w * 0.32, h * 0.22, 0, 0, 7); c.stroke();
        c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(220,170,255,${0.2 + 0.5 * run * (0.7 + 0.3 * Math.sin(time * 9))})`; c.beginPath(); c.arc(cx, cy, S * 0.45, 0, 7); c.fill(); c.restore();
      } else {
        c.fillStyle = '#3d3a35'; c.beginPath(); c.arc(cx, cy, w * 0.3, 0, 7); c.fill();
        c.fillStyle = `rgb(${60 + 190 * hot},${190 - 120 * hot},${255 - 200 * hot})`; c.globalAlpha = 0.3 + 0.6 * run; c.beginPath(); c.arc(cx, cy, w * 0.2, 0, 7); c.fill(); c.globalAlpha = 1;
        c.fillStyle = '#6f6b62'; for (const [qx, qy] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) { c.beginPath(); c.arc(px + w * qx, py + h * qy, S * 0.3, 0, 7); c.fill(); }
        if (hot > 0.2 && (time * 4 | 0) % 2) { c.strokeStyle = '#ff4a2a'; c.lineWidth = S * 0.12; rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.35); c.stroke(); }
      }
      break;
    }
    case 'road': {
      c.fillStyle = '#7b7469'; c.fillRect(px, py, S, S);
      c.fillStyle = 'rgba(0,0,0,.16)'; for (let k = 0; k < 4; k++) { const a = ((((e.x | 0) * 7 + (e.y | 0) * 13 + k * 5) % 9) + 9) % 9 / 9; c.fillRect(px + S * (0.08 + (k % 2) * 0.5), py + S * (0.08 + (k >> 1) * 0.5), S * (0.3 + a * 0.1), S * 0.34); }
      c.fillStyle = 'rgba(255,240,210,.10)'; c.fillRect(px, py, S, S * 0.06); c.fillRect(px, py, S * 0.06, S);
      break;
    }
    case 'stop': {
      c.fillStyle = '#3b3631'; c.fillRect(cx - S * 0.08, py + S * 0.2, S * 0.16, S * 0.75);
      c.fillStyle = '#c2473a'; rr(c, cx - S * 0.34, py + S * 0.06, S * 0.68, S * 0.36, S * 0.06); c.fill();
      c.fillStyle = '#f3e6c8'; c.font = `bold ${Math.max(6, S * 0.26)}px Barlow, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e.icon ? 'S' : String(stopNum(e)), cx, py + S * 0.25);
      break;
    }
    case 'sema': drawSema(c, e, px, py, S, time); break;
    case 'dial': {
      shadow(c, px + S * 0.12, py + S * 0.12, w - S * 0.24, h - S * 0.24, S);
      c.fillStyle = lg(c, 0, py, 0, py + h, '#7c6a52', '#3e3326'); rr(c, px + S * 0.12, py + S * 0.12, w - S * 0.24, h - S * 0.24, S * 0.08); c.fill();
      c.fillStyle = '#1c1712'; rr(c, px + S * 0.2, py + S * 0.22, w - S * 0.4, h - S * 0.46, S * 0.05); c.fill();
      for (let i = 0; i < 3; i++) { const dx = px + S * (0.32 + i * 0.18), dy = py + S * 0.42, ang = -2.4 + ((e.dial && e.dial[i] && e.dial[i].n) ? Math.min(1, Math.abs(e.dial[i].n) / 100) * 1.6 + 0.4 : 0.2);
        c.strokeStyle = '#c9973f'; c.lineWidth = Math.max(1, S * 0.03); c.beginPath(); c.arc(dx, dy, S * 0.07, 0, 7); c.stroke();
        c.strokeStyle = '#f3e6c8'; c.beginPath(); c.moveTo(dx, dy); c.lineTo(dx + Math.cos(ang) * S * 0.06, dy + Math.sin(ang) * S * 0.06); c.stroke(); }
      const on = e.icon || e.dialOn !== false; c.fillStyle = on ? '#7dff96' : '#3a2a22'; c.beginPath(); c.arc(px + w / 2, py + h - S * 0.24, S * 0.05, 0, 7); c.fill();
      if (on && !e.icon) glow(c, px + w / 2, py + h - S * 0.24, S * 0.25, 0.4, '125,255,150');
      break;
    }
    case 'combi': drawCombi(c, e, px, py, S, time); break;
    case 'lamp': {
      const lit = !e.icon && e.lit;
      c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(cx + S * 0.1, cy + S * 0.22, S * 0.3, S * 0.16, 0, 0, 7); c.fill();
      c.fillStyle = '#3a3532'; rr(c, cx - S * 0.2, cy + S * 0.05, S * 0.4, S * 0.3, S * 0.06); c.fill();
      c.fillStyle = '#5a524a'; c.fillRect(cx - S * 0.05, cy - S * 0.1, S * 0.1, S * 0.2);
      c.fillStyle = lit ? lg(c, 0, cy - S * 0.42, 0, cy, '#fff6d0', '#f0b44a') : lg(c, 0, cy - S * 0.42, 0, cy, '#8d958f', '#4b524d'); c.beginPath(); c.arc(cx, cy - S * 0.18, S * 0.22, 0, 7); c.fill();
      c.strokeStyle = '#2a2420'; c.lineWidth = Math.max(1, S * 0.035); c.beginPath(); c.arc(cx, cy - S * 0.18, S * 0.22, 0, 7); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(cx - S * 0.07, cy - S * 0.26, S * 0.06, S * 0.04, -0.5, 0, 7); c.fill();
      if (lit) glow(c, cx, cy - S * 0.18, S * (1.2 + (1 - sunlight()) * 1.6), 0.55 + (1 - sunlight()) * 0.3, '255,214,130');
      break;
    }
    case 'trainitem': drawLoco(c, cx, cy, S, -Math.PI / 2 + e.dir * Math.PI / 2, true); break;
    case 'accu': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#6d7882', '#3b4248'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.12); c.fill();
      const lv = e.charge ? e.charge / BUILD['battery-bank'].store : 0;
      for (let k = 0; k < 4; k++) { const bx = px + S * 0.3 + k * S * 0.36; c.fillStyle = '#22272c'; c.fillRect(bx, py + S * 0.35, S * 0.24, h - S * 0.7); c.fillStyle = e.flow < 0 ? '#e8c22e' : '#6fcf6a'; const hh = (h - S * 0.74) * lv; c.fillRect(bx + S * 0.02, py + h - S * 0.37 - hh, S * 0.2, hh); }
      break;
    }
    case 'well': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = '#3b3631'; rr(c, px + S * 0.2, py + S * 0.2, w - S * 0.4, h - S * 0.4, S * 0.15); c.fill();
      const a = e.working ? Math.sin(t * 3) * 0.35 : 0;
      c.save(); c.translate(cx, cy); c.fillStyle = '#6d7882'; c.fillRect(-S * 0.12, -S * 0.2, S * 0.24, S * 0.9);
      c.rotate(a); c.fillStyle = '#c9973f'; rr(c, -S * 1.2, -S * 0.32, S * 2.4, S * 0.26, S * 0.08); c.fill();
      c.fillStyle = '#2a2320'; c.beginPath(); c.arc(-S * 1.15, -S * 0.19, S * 0.22, 0, 7); c.fill(); c.restore();
      c.fillStyle = '#2a2320'; c.beginPath(); c.arc(px + S * 0.6, py + h - S * 0.6, S * 0.22, 0, 7); c.fill();
      break;
    }
    case 'chem': {
      shadow(c, px, py, w, h, S);
      const dist = e.type === 'distiller';
      c.fillStyle = lg(c, px, py, px, py + h, dist ? '#8a8f96' : '#7b8f88', dist ? '#454b52' : '#3e504a'); rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.2); c.fill();
      if (dist) {
        for (const [ox2, oy2, r] of [[0.32, 0.32, 0.22], [0.7, 0.4, 0.16], [0.4, 0.72, 0.16]]) { c.fillStyle = '#c9cdd2'; c.beginPath(); c.arc(px + w * ox2, py + h * oy2, w * r, 0, 7); c.fill(); c.fillStyle = '#6d737a'; c.beginPath(); c.arc(px + w * ox2, py + h * oy2, w * r * 0.55, 0, 7); c.fill(); }
        c.fillStyle = '#3b3631'; c.fillRect(px + w * 0.72, py + h * 0.62, S * 0.5, S * 1.1);
        if (e.working) glow(c, px + w * 0.72 + S * 0.25, py + h * 0.62, S * 0.5, 0.8);
      } else {
        c.fillStyle = '#d8e0dc'; c.beginPath(); c.arc(cx, cy - S * 0.1, w * 0.3, 0, 7); c.fill();
        const r = e.recipe && RECIPE[e.recipe], fl = r && (Object.keys(r.fout || {})[0] || Object.keys(r.fin || {})[0]);
        c.fillStyle = fl ? FLUIDS[fl].col : '#5a6a66'; c.beginPath(); c.arc(cx, cy - S * 0.1, w * 0.22, 0, 7); c.fill();
        if (e.working) { c.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 3; k++) { const ph = (t * 1.5 + k / 3) % 1; c.beginPath(); c.arc(cx + Math.sin(k * 2.1) * w * 0.1, cy - S * 0.1 + w * 0.15 - ph * w * 0.3, S * 0.06, 0, 7); c.fill(); } }
      }
      if (e.recipe && !e.icon) { const ic = icon(recipeIcon(RECIPE[e.recipe])), s2 = S * 0.8; c.drawImage(ic, px + w - s2 - S * 0.1, py + h - s2 - S * 0.1, s2, s2); }
      break;
    }
    case 'tank': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px + w, py + h, '#9aa4ad', '#4f575e'); c.beginPath(); c.arc(cx, cy, w * 0.46, 0, 7); c.fill();
      c.fillStyle = '#3b4248'; c.beginPath(); c.arc(cx, cy, w * 0.36, 0, 7); c.fill();
      const n = e.fnet, f = n && n.fluid ? FLUIDS[n.fluid].col : '#222', lv = n && n.cap ? n.amt / n.cap : 0;
      c.fillStyle = f; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, w * 0.3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lv); c.closePath(); c.fill();
      c.fillStyle = '#c9973f'; for (const [ax, ay] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { c.fillRect(cx + ax * w * 0.46 - S * 0.12, cy + ay * h * 0.46 - S * 0.12, S * 0.24, S * 0.24); }
      break;
    }
    case 'pump': {
      shadow(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S);
      c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2);
      c.fillStyle = '#5b6770'; c.fillRect(-S * 0.13, -S * 0.75, S * 0.26, S * 0.6);
      c.fillStyle = lg(c, 0, -S * 0.4, 0, S * 0.4, '#8b98a2', '#4a545c'); rr(c, -S * 0.38, -S * 0.3, S * 0.76, S * 0.7, S * 0.12); c.fill();
      c.fillStyle = '#3d86b8'; c.fillRect(-S * 0.38, -S * 0.02, S * 0.76, S * 0.12);
      c.restore(); break;
    }
    case 'boiler': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px + w, py, '#5a2f22', '#5a2f22'); rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.35); c.fill();
      c.fillStyle = lg(c, px, py, px + w, py, '#4a261a', '#a65a3c'); rr(c, px + S * 0.18, py + S * 0.12, w - S * 0.36, h - S * 0.5, S * 0.3); c.fill();
      c.fillStyle = '#c9973f'; for (const o of [0.35, 0.7, 1.05]) c.fillRect(px + S * 0.18, py + S * o, w - S * 0.36, S * 0.05);
      c.fillStyle = '#251612'; rr(c, cx - S * 0.35, py + h - S * 0.5, S * 0.7, S * 0.3, S * 0.08); c.fill();
      if (e.load > 0.01) { const f = 0.7 + Math.sin(t * 11) * 0.15; glow(c, cx, py + h - S * 0.35, S * (0.5 + e.load * 0.5) * f, 0.95); }
      c.fillStyle = '#c9973f'; c.beginPath(); c.arc(px + w - S * 0.4, py + S * 0.4, S * 0.12, 0, 7); c.fill();
      break;
    }
    case 'engine': {
      shadow(c, px, py, w, h, S);
      const horiz = w > h;
      c.fillStyle = horiz ? lg(c, 0, py, 0, py + h, '#8a9584', '#4b5447') : lg(c, px, 0, px + w, 0, '#8a9584', '#4b5447');
      rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.3); c.fill();
      // cylinder
      c.fillStyle = '#c9973f';
      if (horiz) c.fillRect(px + S * 0.3, cy - S * 0.08, w - S * 1.6, S * 0.16); else c.fillRect(cx - S * 0.08, py + S * 0.3, S * 0.16, h - S * 1.6);
      // flywheel
      const fx = horiz ? px + w - S * 0.75 : cx, fy = horiz ? cy : py + h - S * 0.75, R = S * 0.55, a = t * 6 * (e.load || 0) + (e.spin || 0);
      e.spin = a;
      c.fillStyle = '#2d302b'; c.beginPath(); c.arc(fx, fy, R, 0, 7); c.fill();
      c.strokeStyle = '#a8b2a0'; c.lineWidth = S * 0.07;
      for (let i = 0; i < 4; i++) { const b = (e.icon ? 0.4 : time * 6 * (e.load || 0)) + i * 1.571; c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + Math.cos(b) * R * 0.9, fy + Math.sin(b) * R * 0.9); c.stroke(); }
      c.beginPath(); c.arc(fx, fy, R * 0.92, 0, 7); c.stroke();
      break;
    }
    case 'lab': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#6a6270', '#3c3640'); rr(c, px + S * 0.12, py + S * 0.12, w - S * 0.24, h - S * 0.24, S * 0.6); c.fill();
      const g = c.createRadialGradient(cx - S * 0.3, cy - S * 0.3, S * 0.1, cx, cy, S * 1.05);
      g.addColorStop(0, '#d9f4ff'); g.addColorStop(0.5, e.working ? '#4fb3d9' : '#5d8aa0'); g.addColorStop(1, '#1d3c50');
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * 1.0, 0, 7); c.fill();
      if (e.working) for (let i = 0; i < 6; i++) { const a = t * 2.5 + i * 1.05, r = S * (0.35 + 0.25 * Math.sin(t * 3 + i)); c.fillStyle = i % 2 ? '#ff7a66' : '#7be08f'; c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, S * 0.09, 0, 7); c.fill(); }
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.08; c.beginPath(); c.arc(cx, cy, S * 1.0, 0, 7); c.stroke();
      break;
    }
    case 'prop': {
      c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(cx + S * 0.08, cy + S * 0.1, S * 0.3, 0, 7); c.fill();
      c.fillStyle = '#5a3d22'; c.fillRect(cx - S * 0.36, cy - S * 0.1, S * 0.72, S * 0.2);
      c.fillStyle = '#8a6038'; c.beginPath(); c.arc(cx, cy, S * 0.2, 0, 7); c.fill();
      c.strokeStyle = '#5a3d22'; c.lineWidth = S * 0.03; c.beginPath(); c.arc(cx, cy, S * 0.12, 0, 7); c.stroke();
      break;
    }
    case 'mpump': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#8f5a3d', '#5a3424'); rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.12); c.fill();
      c.strokeStyle = 'rgba(40,20,10,.4)'; c.lineWidth = S * 0.04; for (let j = 1; j < 4; j++) { c.beginPath(); c.moveTo(px + S * 0.12, py + S * 0.45 * j); c.lineTo(px + w - S * 0.12, py + S * 0.45 * j); c.stroke(); }
      c.fillStyle = '#2a201b'; c.beginPath(); c.arc(px + w - S * 0.55, py + S * 0.55, S * 0.28, 0, 7); c.fill(); // cylinder
      c.fillStyle = '#3d86b8'; c.beginPath(); c.arc(px + S * 0.5, py + h - S * 0.5, S * 0.22, 0, 7); c.fill(); // pump well
      // rocking beam
      const a = e.working ? Math.sin(t * 3) * 0.35 : 0.2;
      c.save(); c.translate(cx, cy); c.rotate(-0.78 + a); c.fillStyle = '#6b4626'; c.fillRect(-S * 0.95, -S * 0.11, S * 1.9, S * 0.22); c.fillStyle = '#c9973f'; c.beginPath(); c.arc(0, 0, S * 0.13, 0, 7); c.fill(); c.restore();
      if (e.working) glow(c, px + w - S * 0.55, py + h - S * 0.45, S * 0.35, 0.7);
      break;
    }
    case 'stairs': {
      if (e.up) {
        c.fillStyle = '#2b231d'; c.fillRect(px + S * 0.05, py + S * 0.05, w - S * 0.1, h - S * 0.1);
        for (let i = 0; i < 4; i++) { c.fillStyle = `rgb(${120 + i * 25},${104 + i * 22},${86 + i * 18})`; c.fillRect(px + S * 0.1, py + S * (0.1 + i * 0.2), w - S * 0.2, S * 0.16); }
      } else {
        c.fillStyle = '#6d5a44'; rr(c, px + S * 0.02, py + S * 0.02, w - S * 0.04, h - S * 0.04, S * 0.1); c.fill();
        for (let i = 0; i < 4; i++) { c.fillStyle = `rgb(${110 - i * 25},${92 - i * 21},${72 - i * 17})`; c.fillRect(px + S * 0.12, py + S * (0.12 + i * 0.19), w - S * 0.24, S * 0.17); }
        c.fillStyle = '#c9973f'; c.fillRect(px + S * 0.06, py + S * 0.06, S * 0.06, h - S * 0.12); c.fillRect(px + w - S * 0.12, py + S * 0.06, S * 0.06, h - S * 0.12);
      }
      break;
    }
    case 'lift': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = '#1a1410'; rr(c, px + S * 0.1, py + S * 0.1, w - S * 0.2, h - S * 0.2, S * 0.1); c.fill();
      const ph = e.icon ? 0.3 : Math.sin(((e.down ? e.anim2 : e.pair && e.pair.anim2) || 0) * 3) * 0.5 + 0.5;
      c.fillStyle = `rgba(201,151,63,${0.35 + 0.5 * ph})`; rr(c, px + S * 0.35, py + S * 0.35, w - S * 0.7, h - S * 0.7, S * 0.06); c.fill();
      c.strokeStyle = '#2a1e14'; c.lineWidth = S * 0.05; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(px + S * (0.35 + i * 0.32), py + S * 0.35); c.lineTo(px + S * (0.35 + i * 0.32), py + h - S * 0.35); c.stroke(); }
      c.strokeStyle = '#7a5530'; c.lineWidth = S * 0.16; c.lineCap = 'round';
      c.beginPath(); c.moveTo(px + S * 0.15, py + S * 0.15); c.lineTo(px + w - S * 0.15, py + h - S * 0.15); c.moveTo(px + w - S * 0.15, py + S * 0.15); c.lineTo(px + S * 0.15, py + h - S * 0.15); c.stroke();
      if (e.down || e.icon) {
        c.fillStyle = '#3a3532'; c.beginPath(); c.arc(cx, cy, S * 0.42, 0, 7); c.fill();
        c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.06; const a = (e.anim2 || 0) * 4;
        for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a + i * 2.09) * S * 0.38, cy + Math.sin(a + i * 2.09) * S * 0.38); c.stroke(); }
        c.beginPath(); c.arc(cx, cy, S * 0.38, 0, 7); c.stroke();
      }
      break;
    }
    case 'solar': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = '#2a2f36'; rr(c, px + S * 0.06, py + S * 0.06, w - S * 0.12, h - S * 0.12, S * 0.08); c.fill();
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const x = px + S * (0.14 + i * 0.94), y = py + S * (0.14 + j * 0.94);
        c.fillStyle = lg(c, x, y, x + S * 0.86, y + S * 0.86, '#3d6fb0', '#13284a'); c.fillRect(x, y, S * 0.86, S * 0.86);
        c.strokeStyle = 'rgba(160,200,255,.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + S * 0.43, y); c.lineTo(x + S * 0.43, y + S * 0.86); c.moveTo(x, y + S * 0.43); c.lineTo(x + S * 0.86, y + S * 0.43); c.stroke();
      }
      c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(px + S * 0.2, py + S * 0.2); c.lineTo(px + w * 0.5, py + S * 0.2); c.lineTo(px + S * 0.2, py + h * 0.5); c.closePath(); c.fill();
      break;
    }
    case 'silo': {
      shadow(c, px, py, w, h, S);
      c.fillStyle = lg(c, px, py, px, py + h, '#b9b6ae', '#7c7972'); rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.3); c.fill();
      c.strokeStyle = 'rgba(60,55,50,.35)'; c.lineWidth = S * 0.04; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(px + i * S, py + S * 0.1); c.lineTo(px + i * S, py + h - S * 0.1); c.moveTo(px + S * 0.1, py + i * S); c.lineTo(px + w - S * 0.1, py + i * S); c.stroke(); }
      // hazard ring and the shaft
      const R = S * 1.85, F = G.flight; e.launching = !e.icon && !!F && F.kind === 'colony' && F.t < FLIGHT.up && G.planet.id === F.from && F.x === e.x + e.w / 2 && F.y === e.y + e.h / 2;
      for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#2a2724' : '#e0b43a'; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, i / 16 * 6.283, (i + 1) / 16 * 6.283); c.closePath(); c.fill(); }
      c.fillStyle = '#141210'; c.beginPath(); c.arc(cx, cy, R * 0.82, 0, 7); c.fill();
      const ready = e.parts >= partsNeeded(), open = ready || e.launching ? 1 : 0;
      // the rocket being built, seen from above: a nose cone that grows with the parts
      if (e.parts > 0 && !e.launching) { const k = e.icon ? 1 : Math.min(1, e.parts / partsNeeded()); c.fillStyle = '#d9d4c8'; c.beginPath(); c.arc(cx, cy, R * 0.42 * (0.3 + 0.7 * k), 0, 7); c.fill(); c.fillStyle = '#c0392b'; c.beginPath(); c.arc(cx, cy, R * 0.14 * (0.4 + 0.6 * k), 0, 7); c.fill(); }
      // hatch doors slide apart when the rocket is ready
      const gap = R * 0.82 * (open ? 0.75 : e.parts > 0 ? 0.32 : 0);
      c.fillStyle = '#5c5a55'; c.save(); c.beginPath(); c.arc(cx, cy, R * 0.82, 0, 7); c.clip();
      c.fillRect(cx - R - gap, cy - R, R, R * 2); c.fillRect(cx + gap, cy - R, R, R * 2); c.restore();
      c.fillStyle = '#e0b43a'; for (const [ox, oy] of [[0.35, 0.35], [w / S - 0.35, 0.35], [0.35, h / S - 0.35], [w / S - 0.35, h / S - 0.35]]) { c.beginPath(); c.arc(px + ox * S, py + oy * S, S * 0.1, 0, 7); c.fill(); }
      if (e.working) { c.fillStyle = `rgba(255,190,80,${0.4 + 0.4 * Math.sin(t * 8)})`; c.beginPath(); c.arc(px + w - S * 0.35, py + S * 0.35, S * 0.12, 0, 7); c.fill(); }
      break;
    }
    case 'hub': {
      shadow(c, px, py, w, h, S);
      c.strokeStyle = '#4a4f57'; c.lineWidth = S * 0.12; c.lineCap = 'round';
      for (const [a, b] of [[0.2, 0.2], [w / S - 0.2, 0.2], [0.2, h / S - 0.2], [w / S - 0.2, h / S - 0.2]]) { c.beginPath(); c.moveTo(cx, cy); c.lineTo(px + a * S, py + b * S); c.stroke(); c.fillStyle = '#2d3036'; c.beginPath(); c.arc(px + a * S, py + b * S, S * 0.14, 0, 7); c.fill(); }
      c.fillStyle = '#3a3f46'; c.beginPath(); c.arc(cx, cy + S * 0.06, S * 1.18, 0, 7); c.fill();
      c.fillStyle = lg(c, px, py, px + w, py + h, '#efe9dc', '#8f897c'); c.beginPath(); c.arc(cx, cy, S * 1.1, 0, 7); c.fill();
      c.strokeStyle = 'rgba(60,55,45,.4)'; c.lineWidth = S * 0.04; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; c.beginPath(); c.moveTo(cx + Math.cos(a) * S * 0.5, cy + Math.sin(a) * S * 0.5); c.lineTo(cx + Math.cos(a) * S * 1.08, cy + Math.sin(a) * S * 1.08); c.stroke(); }
      c.fillStyle = '#c9973f'; c.beginPath(); c.arc(cx, cy, S * 0.5, 0, 7); c.fill();
      c.fillStyle = '#7fb5c9'; c.beginPath(); c.arc(cx, cy, S * 0.32, 0, 7); c.fill();
      // the built-in reactor: a pulsing core and a lightning mark, so it reads as a power source
      if (!e.icon) { const pu = 0.5 + 0.5 * Math.sin(t * 4); const g = c.createRadialGradient(cx, cy, 0, cx, cy, S * 0.5); g.addColorStop(0, `rgba(180,240,255,${0.6 + pu * 0.4})`); g.addColorStop(1, 'rgba(120,200,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * 0.5, 0, 7); c.fill(); }
      c.fillStyle = '#ffe08a'; c.beginPath(); c.moveTo(cx + S * 0.06, cy - S * 0.28); c.lineTo(cx - S * 0.14, cy + S * 0.04); c.lineTo(cx, cy + S * 0.04); c.lineTo(cx - S * 0.06, cy + S * 0.28); c.lineTo(cx + S * 0.14, cy - S * 0.04); c.lineTo(cx, cy - S * 0.04); c.closePath(); c.fill();
      const bl = e.icon ? 1 : (Math.sin(t * 3) > 0 ? 1 : 0.25); c.fillStyle = `rgba(120,255,160,${bl})`; c.beginPath(); c.arc(cx + S * 0.75, cy - S * 0.75, S * 0.1, 0, 7); c.fill();
      break;
    }
    case 'assembler': {
      shadow(c, px, py, w, h, S);
      if (e.type === 'workshop') {
        // a brick-and-timber bench: firebox at the back, a chimney, a flywheel on the side
        c.fillStyle = lg(c, px, py, px, py + h, '#a0714a', '#5b3a22'); rr(c, px + S * 0.08, py + S * 0.1, w - S * 0.16, h - S * 0.18, S * 0.18); c.fill();
        c.strokeStyle = 'rgba(40,24,14,.4)'; c.lineWidth = S * 0.035;
        for (let j = 0; j < 3; j++) { const yy = py + S * (0.5 + j * 0.42); c.beginPath(); c.moveTo(px + S * 0.18, yy); c.lineTo(px + w - S * 0.18, yy); c.stroke(); }
        c.fillStyle = '#6e5a44'; rr(c, px + S * 0.25, py + S * 0.28, w - S * 0.5, S * 0.55, S * 0.08); c.fill(); // workbench top
        c.fillStyle = '#2a1d15'; rr(c, px + S * 0.3, py + h - S * 0.62, S * 0.62, S * 0.4, S * 0.08); c.fill(); // firebox mouth
        if (e.working) { const f = 0.7 + Math.sin(t * 11) * 0.15; glow(c, px + S * 0.61, py + h - S * 0.42, S * 0.55 * f, 0.85); }
        c.fillStyle = '#4a4440'; rr(c, px + w - S * 0.55, py + S * 0.02, S * 0.34, S * 0.5, S * 0.06); c.fill(); // chimney
        c.save(); c.translate(px + w - S * 0.62, py + h - S * 0.55); c.rotate(e.working ? t * 2.2 : 0);
        c.fillStyle = '#c9b48a'; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? S * 0.26 : S * 0.34; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill();
        c.fillStyle = '#5b3a22'; c.beginPath(); c.arc(0, 0, S * 0.1, 0, 7); c.fill(); c.restore();
        if (e.recipe && !e.icon) { const s = S * 0.62; c.drawImage(icon(Object.keys(RECIPE[e.recipe].out)[0]), px + S * 0.4, py + S * 0.24, s, s); }
        break;
      }
      const two = e.type === 'assembler-2', fab = e.type === 'fabricator';
      c.fillStyle = lg(c, px, py, px, py + h, fab ? '#b88a4a' : two ? '#5f7a9a' : '#7b8590', fab ? '#5e3f1c' : two ? '#2f4057' : '#434b54'); rr(c, px + S * 0.08, py + S * 0.08, w - S * 0.16, h - S * 0.16, S * 0.2); c.fill();
      c.fillStyle = 'rgba(0,0,0,.25)'; rr(c, px + S * 0.4, py + S * 0.4, w - S * 0.8, h - S * 0.8, S * 0.15); c.fill();
      c.save(); c.translate(cx, cy); c.rotate(e.working ? t * 1.6 : 0);
      c.fillStyle = '#b3bcc4'; c.beginPath();
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = i % 2 ? S * 0.62 : S * 0.74; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill();
      c.fillStyle = '#4b545d'; c.beginPath(); c.arc(0, 0, S * 0.25, 0, 7); c.fill(); c.restore();
      if (e.recipe && !e.icon) { const s = S * 0.9; c.drawImage(icon(Object.keys(RECIPE[e.recipe].out)[0]), cx - s / 2, cy - s / 2, s, s); }
      c.fillStyle = '#c9973f'; for (const [ox, oy] of [[0.25, 0.25], [w / S - 0.25, 0.25], [0.25, h / S - 0.25], [w / S - 0.25, h / S - 0.25]]) { c.beginPath(); c.arc(px + ox * S, py + oy * S, S * 0.07, 0, 7); c.fill(); }
      break;
    }
  }
}

function inserterHand(e, S, px, py) {
  const cx = px + S / 2, cy = py + S / 2;
  const a0 = ((e.dir + 2) & 3) * Math.PI / 2 - Math.PI / 2, s = e.phase === 1 ? e.t : e.phase === 2 ? 1 - e.t : 0;
  const a = a0 + Math.PI * s, L = S * (0.78 + ((BUILD[e.type].reach || 1) - 1));
  return [cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L, a];
}
function drawInserterArm(c, e, px, py, S) {
  const [cx, cy, hx, hy, a] = inserterHand(e, S, px, py);
  const ex = (cx + hx) / 2 + Math.cos(a + 1.57) * S * 0.14, ey = (cy + hy) / 2 + Math.sin(a + 1.57) * S * 0.14;
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = S * 0.12; c.beginPath(); c.moveTo(cx + S * .1, cy + S * .14); c.lineTo(ex + S * .1, ey + S * .14); c.lineTo(hx + S * .1, hy + S * .14); c.stroke();
  c.strokeStyle = BUILD[e.type].color; c.lineWidth = S * 0.11; c.beginPath(); c.moveTo(cx, cy); c.lineTo(ex, ey); c.lineTo(hx, hy); c.stroke();
  c.fillStyle = '#2b2725'; c.beginPath(); c.arc(hx, hy, S * 0.08, 0, 7); c.fill();
  if (e.hand) { const s = S * 0.42; c.drawImage(icon(e.hand), hx - s / 2, hy - s / 2, s, s); }
}

// The engineer: an upright figure in a teal boiler suit and a cream hat with a red band, colours nothing else in
// the game uses, so it is found at a glance. Eight facings: side, front and back views, and for the diagonals the
// front or back view turned a little (head, tank, buckle and lean shift toward the way it walks). The brass tank
// on its back shows which way that is. Never smaller than about 32 px on screen.
const INK = '#2a2019';
// The engineer: a brass-helmed suit. Every part sits on the facing vectors (F ahead, R to the right) and is drawn far side first,
// so the figure turns smoothly through any angle instead of snapping between a few poses.
const ENG = { h: 1.3, legH: 0.3, bodyW: 0.46, bodyH: 0.46, headR: 0.2, suit: '#34507a', suit2: '#263c5e', legs: '#232c3d', brass: '#d08a4a', trim: '#f1d27a', pack: '#c9cfd4', visor: '#8ff3ff' };
function engUnit(S) { return S * Math.max(ENG.h, 32 / S); }
function drawPlayer(c, p, S, time) {
  const st = ENG, x0 = (p.x - cam.x) * S + CW / 2, y0 = (p.y - cam.y) * S + CH / 2, u = engUnit(S);
  const fx = Math.cos(p.face), fy = Math.sin(p.face), rx = -fy, ry = fx, sw = Math.sin(p.walk * 14), mining = p.mining && p.mining.p > 0;
  const lw = Math.max(1, u * 0.03);
  const k = (col, path) => { c.fillStyle = col; path(); c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); };
  const limb = (x1, y1, x2, y2, w, col) => { c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = w + lw * 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
  c.fillStyle = 'rgba(10,14,8,.35)'; c.beginPath(); c.ellipse(x0 + u * 0.04, y0 + u * 0.27, u * st.bodyW * 0.62, u * 0.1, 0, 0, 7); c.fill();
  c.save(); c.translate(x0, y0 + u * 0.25);
  const hipY = -u * st.legH, shY = hipY - u * st.bodyH * 0.86, headY = hipY - u * st.bodyH - u * st.headR * 0.72, bw = u * st.bodyW * (0.76 + 0.24 * Math.abs(fy));
  // legs and boots, far one first
  for (const s of [-1, 1].sort((a, b) => ry * a - ry * b)) {
    const hx = rx * s * u * st.bodyW * 0.24, stride = s * sw, footX = hx + fx * stride * u * 0.13, lift = Math.max(0, stride) * Math.abs(fy) * u * 0.07 + Math.max(0, -stride) * Math.abs(fx) * u * 0.03;
    limb(hx, hipY, footX, -lift - u * 0.04, u * 0.11, st.legs); k('#1c1a1e', () => { c.beginPath(); c.ellipse(footX + fx * u * 0.03, -lift, u * 0.075, u * 0.05, 0, 0, 7); });
  }
  c.translate(0, -Math.abs(sw) * u * 0.025);
  const tank = () => { const tx = -fx * bw * 0.52, tw = u * 0.2 * (0.55 + 0.45 * Math.abs(fy)); k(st.pack, () => rr(c, tx - tw / 2, shY + u * 0.02, tw, u * st.bodyH * 0.62, u * 0.06)); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(tx - tw * 0.25, shY + u * 0.07, tw * 0.16, u * st.bodyH * 0.4); };
  const arm = s => {
    const sx = rx * s * bw * 0.52, raise = mining && s === 1; let hx, hy;
    if (raise) { hx = sx + fx * u * 0.24; hy = shY + u * 0.05 + Math.sin(time * 16) * u * 0.1; }
    else { hx = sx - fx * s * sw * u * 0.12; hy = shY + u * st.bodyH * 0.7 - Math.abs(sw) * u * 0.03; }
    limb(sx, shY + u * 0.05, hx, hy, u * 0.1, st.suit2); k(st.brass, () => { c.beginPath(); c.arc(hx, hy, u * 0.055, 0, 7); });
    if (raise) { // the pick swings on the side the engineer faces
      const a = -0.9 + Math.sin(time * 16) * 0.6, dx = Math.abs(fx) > 0.3 ? Math.sign(fx) : 0.5, ex = hx + Math.cos(a) * dx * u * 0.36, ey = hy + Math.sin(a) * u * 0.36;
      limb(hx, hy, ex, ey, u * 0.045, '#a8783e'); c.save(); c.translate(ex, ey); c.rotate(Math.atan2(ey - hy, ex - hx));
      k('#c9cfd4', () => { c.beginPath(); c.moveTo(-u * 0.02, -u * 0.17); c.quadraticCurveTo(u * 0.1, 0, -u * 0.02, u * 0.17); c.quadraticCurveTo(u * 0.04, 0, -u * 0.02, -u * 0.17); }); c.restore();
    }
  };
  if (fy >= -0.3) tank();
  for (const s of [-1, 1]) if (ry * s < 0) arm(s);
  // suit, belt, buckle and the brass chest valve
  k(st.suit, () => rr(c, -bw / 2, shY - u * 0.02, bw, u * st.bodyH + u * 0.02, u * 0.11)); c.fillStyle = st.suit2; c.fillRect(-bw / 2 + lw, hipY - u * 0.1, bw - lw * 2, u * 0.055);
  if (fy > -0.3) { const bx = fx * bw * 0.4; c.fillStyle = '#e2bd58'; c.fillRect(bx - u * 0.035, hipY - u * 0.11, u * 0.07, u * 0.075); k(st.trim, () => { c.beginPath(); c.arc(bx * 0.8, shY + u * 0.16, u * 0.05, 0, 7); }); }
  if (fy < -0.3) tank();
  for (const s of [-1, 1]) if (ry * s >= 0) arm(s);
  // helmet: collar, copper dome, side ports, lit visor, top valve
  const hr = u * st.headR, hx = fx * u * 0.015;
  k('#8a5a2c', () => rr(c, hx - hr * 0.8, headY + hr * 0.6, hr * 1.6, hr * 0.5, hr * 0.15));
  const g = c.createRadialGradient(hx - hr * 0.35, headY - hr * 0.4, hr * 0.1, hx, headY, hr * 1.1); g.addColorStop(0, '#f0b06a'); g.addColorStop(1, '#a8642c'); k(g, () => { c.beginPath(); c.arc(hx, headY, hr, 0, 7); });
  for (const s of [-1, 1]) if (ry * s > -0.5) k('#7a4a22', () => { c.beginPath(); c.ellipse(hx + rx * s * 0.95 * hr, headY, hr * 0.14, hr * 0.2, 0, 0, 7); });
  if (fy > -0.45) {
    const px = hx + fx * hr * 0.62, pw = Math.max(hr * 0.12, hr * 0.52 * (0.35 + 0.65 * Math.max(0, fy) + 0.25 * (1 - Math.abs(fx))));
    k('#3a2a1e', () => { c.beginPath(); c.ellipse(px, headY + hr * 0.05, pw + hr * 0.1, hr * 0.6, 0, 0, 7); }); k(st.visor, () => { c.beginPath(); c.ellipse(px, headY + hr * 0.05, pw, hr * 0.48, 0, 0, 7); });
    glow(c, px, headY, hr * 1.2, 0.25, '143,243,255');
  }
  k(st.trim, () => { c.beginPath(); c.arc(hx - fx * hr * 0.2, headY - hr * 0.98, hr * 0.16, 0, 7); });
  c.restore();
}

// the network keeps every link in reach; on screen each network shows only its shortest spanning wires (same connections, no web)
function tidyWires(P) {
  const ws = P.wires || []; if (P.tidy && P.tidy.src === ws && P.tidy.n === ws.length) return P.tidy.out;
  const par = new Map(), f = x => { while (par.has(x) && par.get(x) !== x) x = par.get(x); return x; }, d = ([a, b]) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const out = [];
  for (const w of [...ws].sort((p, q) => d(p) - d(q))) { const ra = f(w[0]), rb = f(w[1]); if (ra === rb) continue; par.set(ra, rb); if (!par.has(rb)) par.set(rb, rb); out.push(w); }
  P.tidy = { src: ws, n: ws.length, out }; return out;
}
// ---------- main draw ----------
function draw(time, ui) {
  const P = G.planet, S = 32 * cam.zoom, deep = P.z < 0;
  if (!P.col) buildTileColors(P);
  const tileCol = P.col;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  const x0 = Math.max(0, Math.floor(cam.x - CW / 2 / S) - 1), y0 = Math.max(0, Math.floor(cam.y - CH / 2 / S) - 1);
  const x1 = Math.min(P.W - 1, Math.ceil(cam.x + CW / 2 / S) + 1), y1 = Math.min(P.H - 1, Math.ceil(cam.y + CH / 2 / S) + 1);
  const ox = CW / 2 - cam.x * S, oy = CH / 2 - cam.y * S;
  ctx.fillStyle = deep ? '#120e0b' : '#1b2a1a'; ctx.fillRect(0, 0, CW, CH);
  const S1 = S + 0.6;
  if (P.plat) drawPlatGround(P, x0, y0, x1, y1, ox, oy, S, time);
  else if (GFX.hd && !deep) { drawTerrainHD(P, x0, y0, x1, y1, ox, oy, S); drawShores(P, ox, oy, S, time); }
  else for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * P.W + x; ctx.fillStyle = tileCol[i]; ctx.fillRect(ox + x * S, oy + y * S, S1, S1);
  }
  // water shimmer + grass flecks
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * P.W + x, t = P.tile[i], h = hash2(x, y, 7);
    if (t === T_ROCK) {
      ctx.fillStyle = 'rgba(185,165,140,.45)';
      if (y + 1 < P.H && P.tile[i + P.W] === T_FLOOR) ctx.fillRect(ox + x * S, oy + (y + 0.82) * S, S, S * 0.18);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      if (y > 0 && P.tile[i - P.W] === T_FLOOR) ctx.fillRect(ox + x * S, oy + y * S, S, S * 0.12);
      if (x > 0 && P.tile[i - 1] === T_FLOOR) ctx.fillRect(ox + x * S, oy + y * S, S * 0.1, S);
      if (x + 1 < P.W && P.tile[i + 1] === T_FLOOR) ctx.fillRect(ox + (x + 0.9) * S, oy + y * S, S * 0.1, S);
      if (h < 0.3 && S > 18) { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(ox + (x + h * 2) * S, oy + (y + hash2(x, y, 9)) * S, S * 0.25, S * 0.05); }
    } else if (t === T_PIT) {
      for (let k = 0; k < 3; k++) { const hx = hash2(x, y, k + 40), hy = hash2(x, y, k + 50); ctx.fillStyle = k ? 'rgba(80,64,50,.8)' : 'rgba(10,8,6,.6)'; ctx.beginPath(); ctx.arc(ox + (x + hx) * S, oy + (y + hy) * S, S * (0.08 + hx * 0.1), 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(120,95,70,.5)';
      if (y > 0 && P.tile[i - P.W] !== T_PIT) ctx.fillRect(ox + x * S, oy + y * S, S, S * 0.14);
    } else if (t === T_FLOOR) { if (h < 0.4 && S > 18) { ctx.fillStyle = 'rgba(40,30,20,.25)'; ctx.beginPath(); ctx.arc(ox + (x + h * 2.2) * S, oy + (y + hash2(x, y, 9)) * S, S * 0.05, 0, 7); ctx.fill(); } }
    else if (t === T_WATER || t === T_DEEP) { const a = Math.sin(time * 1.5 + h * 20 + x * 0.6) * 0.5 + 0.5; if (h < 0.35) { ctx.fillStyle = `rgba(200,230,255,${0.12 * a})`; ctx.fillRect(ox + (x + h * 1.6) * S, oy + (y + 0.3 + h) * S, S * 0.4, S * 0.06); } }
    else if (GFX.hd && t <= T_DRY && S > 16) { // tufts of grass that sway a little
      ctx.strokeStyle = t === T_DRY ? 'rgba(150,140,70,.5)' : 'rgba(40,70,25,.5)'; ctx.lineWidth = Math.max(1, S * 0.035); ctx.beginPath();
      for (let k = 0; k < 3; k++) { const bx = ox + (x + hash2(x, y, 60 + k)) * S, by = oy + (y + hash2(x, y, 70 + k)) * S, sw = Math.sin(time * 1.3 + x * 0.7 + y) * S * 0.04; for (let b = -1; b <= 1; b++) { ctx.moveTo(bx + b * S * 0.05, by); ctx.lineTo(bx + b * S * 0.09 + sw, by - S * 0.16); } }
      ctx.stroke();
    }
    else if (t <= T_DRY && h < 0.5 && S > 18) { ctx.fillStyle = h < 0.25 ? 'rgba(160,190,90,.25)' : 'rgba(30,50,20,.22)'; ctx.fillRect(ox + (x + h * 1.7) * S, oy + (y + hash2(x, y, 9)) * S, S * 0.07, S * 0.18); }
  }
  drawTraitGround(ctx, P, x0, y0, x1, y1, ox, oy, S, time);
  drawRuinsGround(ctx, P, x0, y0, x1, y1, ox, oy, S, time); // Thren ruins (ruins.js)
  // ore
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * P.W + x, o = P.ore[i]; if (!o) continue;
    if (o === OIL) { // a black seep with a sheen
      const cxs = ox + (x + 0.5) * S, cys = oy + (y + 0.5) * S;
      ctx.fillStyle = 'rgba(10,8,6,.85)'; ctx.beginPath(); ctx.ellipse(cxs, cys, S * 0.42, S * 0.3, hash2(x, y, 7) * 3, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(120,90,160,.35)'; ctx.beginPath(); ctx.ellipse(cxs - S * 0.1, cys - S * 0.06, S * 0.16, S * 0.07, -0.4, 0, 7); ctx.fill();
      continue;
    }
    const col = ORE_COL[o], n = P.amt[i] > 600 ? 4 : P.amt[i] > 200 ? 3 : P.amt[i] > 40 ? 2 : 1;
    if (P.tile[i] === T_ROCK) ctx.globalAlpha = 0.55;
    for (let k = 0; k < n; k++) {
      const rx = ox + (x + 0.15 + hash2(x, y, k * 3 + 1) * 0.7) * S, ry = oy + (y + 0.15 + hash2(x, y, k * 3 + 2) * 0.7) * S, r = S * (0.12 + hash2(x, y, k * 3 + 3) * 0.1);
      oreLump(ctx, o, rx, ry, r * 1.15, col, hash2(x, y, k * 3 + 4));
    }
    ctx.globalAlpha = 1;
  }
  // collect visible entities
  const vis = [];
  for (const e of P.ents.values()) if (e.x + e.w >= x0 && e.x <= x1 && e.y + e.h >= y0 && e.y <= y1) vis.push(e);
  // power overlay
  if (ui.showPower) {
    ctx.fillStyle = 'rgba(80,170,255,.13)';
    for (const e of vis) if (e.k === 'pole' || e.k === 'lift') ctx.fillRect(ox + (e.x - 2) * S, oy + (e.y - 2) * S, S * (e.w + 4), S * (e.h + 4));
  }
  for (const e of vis) if (e.k === 'belt') beltShadow(ctx, e, ox + e.x * S, oy + e.y * S, S);
  for (const e of vis) if (e.k === 'belt') drawBelt(ctx, e, ox + e.x * S, oy + e.y * S, S, time);
  for (const e of vis) if (e.k === 'belt') drawBeltJoin(ctx, e, ox + e.x * S, oy + e.y * S, S);
  for (const e of vis) if (e.k === 'belt') drawBeltItems(ctx, e, ox + e.x * S, oy + e.y * S, S);
  vis.sort((a, b) => (a.y + a.h) - (b.y + b.h));
  const layered = GFX.hd && !GFX.lite && !deep, L = layered ? layerBegin() : ctx; ENT.fresh = layered; const night = P.plat ? 0 : 1 - skyLight();
  if (P.z === 0 || deep) drawPeopleWalkers(ctx, P, vis, ox, oy, S, time);
  for (const e of vis) if (e.k !== 'belt') { drawEntity(L, e, ox + e.x * S, oy + e.y * S, S, time); if (GFX.hd && S > 14) machineLamp(L, e, ox + e.x * S, oy + e.y * S, S, time); }
  for (const t of trainsOn(P)) drawTrain(L, t, ox, oy, S);
  if (layered) layerEnd(S, deep ? 1 : night);
  const nsLit = NIGHT.on && !deep; if (!nsLit) { for (const g of DEFER) glow(ctx, ...g); DEFER.length = 0; }
  // buildings falling into a cave-in
  for (const f of falls) {
    const e = f.e, k = Math.min(1, f.t / 1.2), sc = 1 - k * 0.7, w = e.w * S, h = e.h * S, cx = ox + (e.x + e.w / 2) * S, cy = oy + (e.y + e.h / 2) * S + k * k * S;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.translate(cx, cy); ctx.rotate(k * 0.6); ctx.scale(sc, sc);
    drawEntity(ctx, { ...e, icon: true }, -w / 2, -h / 2, S, time); ctx.restore();
  }
  drawCraft(ctx, P, ox, oy, S, time);
  if (P.plat) drawPlatOverlay(ctx, P, ox, oy, S, time);
  for (const l of G.liftoffs || []) if (l.w === P.id && l.t < FLIGHT.up) drawCraft(ctx, P, ox, oy, S, time, { kind: 'colony', from: l.w, t: l.t, x: l.x, y: l.y });
  // planned buildings (ghosts) waiting for builder drones
  if (G.ghosts && G.ghosts.length) for (const g of ghostsOn(P)) {
    const [w, h] = P.dims(g.t, g.d); if (g.x + w < x0 || g.x > x1 + 1 || g.y + h < y0 || g.y > y1 + 1) continue;
    drawGhostShape(ctx, g, ox + g.x * S, oy + g.y * S, S, time, g.wait && g.wait !== '' ? 'wait' : 'ok');
  }
  for (const f of (G.drones || [])) if (f.z === P.z && f.w === curWorldIdOf(P)) { const x = ox + f.x * S, y = oy + f.y * S - S * 0.6; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + S * 0.7, S * 0.18, S * 0.08, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#d9e3ea'; ctx.beginPath(); ctx.arc(x, y, S * 0.16, 0, 7); ctx.fill(); ctx.fillStyle = '#d9a62e'; ctx.fillRect(x - S * 0.26, y - S * 0.04, S * 0.52, S * 0.08); if (f.n) { const s2 = S * 0.3; ctx.drawImage(icon(f.item), x - s2 / 2, y + S * 0.1, s2, s2); } }
  if (P.z === 0) drawWar(ctx, P, ox, oy, S, time, vis);
  if (!G.flight) drawPlayer(ctx, G.player, S, time);
  // standing water in caves
  if (deep) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * P.W + x, c = P.comp[i]; if (c < 0) continue;
    const lv = P.comps[c].level; if (lv < 0.02) continue;
    ctx.fillStyle = `rgba(40,95,140,${(0.12 + lv * 0.55).toFixed(3)})`; ctx.fillRect(ox + x * S, oy + y * S, S + 0.6, S + 0.6);
    const hh = hash2(x, y, 7); if (hh < 0.3) { ctx.fillStyle = `rgba(200,230,255,${0.12 * lv * (Math.sin(time * 2 + hh * 30) * 0.5 + 0.5)})`; ctx.fillRect(ox + (x + hh * 2) * S, oy + (y + 0.4) * S, S * 0.4, S * 0.05); }
  }
  for (const e of vis) if (e.k === 'inserter') drawInserterArm(ctx, e, ox + e.x * S, oy + e.y * S, S);
  drawTraitOver(ctx, P, vis, ox, oy, S, time, ui);
  drawCircuitWires(ctx, P, ox, oy, S, time, ui);
  // trees and rocks over everything flat
  for (let y = y0; y <= y1 + 1 && y < P.H; y++) for (let x = x0; x <= x1; x++) {
    const f = P.feat[y * P.W + x]; if (!f) continue;
    const cx = ox + (x + 0.5) * S, cy = oy + (y + 0.5) * S, h = hash2(x, y, 21);
    if (f === 1) {
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(cx + S * 0.35, cy + S * 0.3, S * 0.6, S * 0.4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#4a3220'; ctx.fillRect(cx - S * 0.07, cy - S * 0.1, S * 0.14, S * 0.4);
      const g = 0.75 + h * 0.4, pt = PLANET[P.id] && PLANET[P.id].trees, cols = pt ? pt : h < 0.5 ? ['#24401f', '#335a2a', '#4d7a3a'] : ['#2f3d1c', '#4a5a26', '#6d7d36'];
      if (GFX.hd && S > 10) { // a fuller crown: lobes around a centre, dark underside, sunlit top, a little sway
        const sw = Math.sin(time * 0.9 + x * 0.5 + y * 0.3) * S * 0.025, tx = cx + sw, ty = cy - S * 0.22;
        ctx.fillStyle = 'rgba(10,14,8,.5)'; ctx.beginPath(); ctx.arc(tx + S * 0.04, ty + S * 0.06, S * 0.6 * g, 0, 7); ctx.fill();
        ctx.fillStyle = cols[0]; ctx.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.257 + h * 6; ctx.moveTo(tx + Math.cos(a) * S * 0.28 * g + S * 0.3 * g, ty + Math.sin(a) * S * 0.28 * g); ctx.arc(tx + Math.cos(a) * S * 0.28 * g, ty + Math.sin(a) * S * 0.28 * g, S * 0.3 * g, 0, 7); } ctx.fill();
        ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.arc(tx - S * 0.08, ty - S * 0.1, S * 0.4 * g, 0, 7); ctx.fill();
        ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.arc(tx - S * 0.16, ty - S * 0.2, S * 0.22 * g, 0, 7); ctx.arc(tx + S * 0.12, ty - S * 0.24, S * 0.12 * g, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,190,.18)'; ctx.beginPath(); ctx.arc(tx - S * 0.2, ty - S * 0.26, S * 0.1 * g, 0, 7); ctx.fill();
      } else {
      ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.arc(cx, cy - S * 0.2, S * 0.55 * g, 0, 7); ctx.fill();
      ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.arc(cx - S * 0.08, cy - S * 0.3, S * 0.42 * g, 0, 7); ctx.fill();
      ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.arc(cx - S * 0.18, cy - S * 0.42, S * 0.2 * g, 0, 7); ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(cx + S * 0.2, cy + S * 0.25, S * 0.6, S * 0.35, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6b665d'; ctx.beginPath(); ctx.ellipse(cx, cy + S * 0.05, S * 0.62, S * 0.45, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#948d80'; ctx.beginPath(); ctx.ellipse(cx - S * 0.08, cy - S * 0.05, S * 0.5, S * 0.34, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#b8b0a2'; ctx.beginPath(); ctx.ellipse(cx - S * 0.22, cy - S * 0.18, S * 0.18, S * 0.1, -0.4, 0, 7); ctx.fill();
    }
  }
  // wires
  ctx.strokeStyle = GFX.hd ? 'rgba(30,20,14,.6)' : 'rgba(40,25,15,.85)'; ctx.lineWidth = Math.max(1, S * (GFX.hd ? 0.03 : 0.04));
  // wires run at full strength over open ground and belts, and faint where they cross a machine
  const wireList = GFX.hd ? tidyWires(P) : P.wires || [], strokeWires = () => {
  for (const [a, b] of wireList) {
    if (a.k !== 'pole' || b.k !== 'pole') { const ax = ox + (a.x + a.w / 2) * S, ay = oy + (a.y + 0.2) * S, bx = ox + (b.x + b.w / 2) * S, by = oy + (b.y + 0.2) * S; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + S * 0.6, bx, by); ctx.stroke(); continue; }
    for (const o of [-0.3, 0.3]) {
      const ax = ox + (a.x + 0.5 + o) * S, ay = oy + (a.y + 0.17) * S, bx = ox + (b.x + 0.5 + o) * S, by = oy + (b.y + 0.17) * S;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + S * 0.6, bx, by); ctx.stroke();
    }
  }
  };
  const under = wireList.length ? vis.filter(e => !WIRE_OVER.has(e.k)) : [];
  if (!under.length) strokeWires();
  else {
    const rects = () => { for (const e of under) ctx.rect(ox + e.x * S, oy + e.y * S, e.w * S, e.h * S); };
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, CW, CH); rects(); ctx.clip('evenodd'); strokeWires(); ctx.restore();
    ctx.save(); ctx.beginPath(); rects(); ctx.clip(); ctx.globalAlpha = 0.28; strokeWires(); ctx.restore();
  }
  drawSmog(ctx, P, ox, oy, S, x0, y0, x1, y1);
  drawWeather(ctx, P, ox, oy, S, time, CW, CH);
  if (deep) drawDark(P, vis, ox, oy, S, time);
  else { if (GFX.hd) { if (NIGHT.on && !P.plat) { const sk = NIGHT.hold ? 0 : skyLight(); if (sk > 0.02) { ctx.globalAlpha = sk; gradeHD(); } if (sk < 0.98) { ctx.globalAlpha = 1 - sk; gradeNight(); } ctx.globalAlpha = 1; const gold = Math.max(0, 1 - Math.abs(sk - 0.55) * 2.4); if (gold > 0.02) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; const g = ctx.createLinearGradient(0, 0, 0, CH); g.addColorStop(0, `rgba(255,150,70,${(0.55 * gold).toFixed(3)})`); g.addColorStop(1, `rgba(170,80,120,${(0.35 * gold).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH); ctx.restore(); } } else if (NIGHT.on) gradeNight(); else gradeHD(); } const nt = nightLevel(P); if (nt > 0.02) drawDark(P, vis, ox, oy, S, time, nt); if (NIGHT.on) nightLights(P, vis, x0, y0, x1, y1, ox, oy, S, time); drawTraitGlow(ctx, P, x0, y0, x1, y1, ox, oy, S, time); }
  if (DEFER.length) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const g of DEFER) glow(ctx, ...g); ctx.restore(); DEFER.length = 0; }
  // status alerts
  const blink = (time * 2 | 0) % 2;
  for (const e of vis) {
    const st = e.status; let sym = null;
    if (st === 'nofuel' && (e.k !== 'inserter' || e.phase)) sym = ['#e8772e', 'fuel'];
    else if (st === 'nopower' && e.k !== 'inserter') sym = ['#e8c22e', 'power'];
    else if (st === 'nowater' || st === 'flooded') sym = ['#3d9be0', 'water'];
    else if ((st === 'blocked' || st === 'notarget' || st === 'depleted') && e.k === 'drill') sym = ['#e8573c', 'x'];
    else if (st === 'norecipe' || st === 'noresearch') {
      // nothing chosen yet: an empty slot where the recipe would show, not a badge over the art
      const q = Math.max(9, S * 0.62), sx = ox + (e.x + e.w) * S - q - S * 0.14, sy = oy + (e.y + e.h) * S - q - S * 0.14;
      ctx.fillStyle = 'rgba(20,14,10,.72)'; rr(ctx, sx, sy, q, q, q * 0.18); ctx.fill();
      ctx.strokeStyle = 'rgba(236,228,210,.75)'; ctx.lineWidth = Math.max(1, S * 0.04); ctx.setLineDash([q * 0.18, q * 0.14]); ctx.stroke(); ctx.setLineDash([]);
      continue;
    }
    if (!sym || !blink) continue;
    const cx = ox + (e.x + e.w / 2) * S, cy = oy + (e.y + e.h / 2) * S, r = Math.max(7, S * 0.26);
    ctx.fillStyle = 'rgba(20,14,10,.8)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = sym[0]; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = sym[0]; ctx.font = `700 ${r * 1.1}px Barlow Condensed, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sym[1] === 'fuel' ? '!' : sym[1] === 'power' ? 'ϟ' : sym[1] === 'water' ? '≈' : sym[1] === 'x' ? '×' : '', cx, cy + 1);
  }
  // particles
  if (GFX.hd) for (const p of parts) { // soft puffs that swell as they rise; sparks glow
    const a = p.life / p.max, R = p.r * S * (p.spark ? 1.2 : 2.6 - a * 1.4) * 1.6;
    ctx.globalAlpha = Math.min(1, (p.spark ? a : Math.min(1, (1 - a) * 6) * a) * p.alpha * (p.spark ? 1 : 1.3));
    if (p.spark) ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(puff(p.col), ox + p.x * S - R, oy + p.y * S - R, R * 2, R * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  else for (const p of parts) {
    const a = p.life / p.max;
    ctx.fillStyle = p.col.replace('A', (a * p.alpha).toFixed(3));
    ctx.beginPath(); ctx.arc(ox + p.x * S, oy + p.y * S, p.r * S * (1.6 - a * 0.6), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // hover / ghost
  for (const e of vis) if (e.k === 'drill' && e.status === 'notarget') dropMark(ctx, e, ox, oy, S, 0.7 + 0.3 * Math.sin(time / 300));
  if (ui.hover) {
    const h = ui.hover;
    { const cb = ui.cursor && BUILD[ui.cursor], he = !cb && P.entAt(h.x, h.y); if (cb && cb.tunnel && cb.kind === 'belt') drawTunnelLinks(ctx, vis, ox, oy, S); else if (he && he.k === 'belt' && he.role) drawTunnelLinks(ctx, [he.role === 'in' ? he : he.mate], ox, oy, S); }
    if (ui.ghost) {
      const gh = ui.ghost;
      if (gh.tile) { ctx.fillStyle = gh.ok ? 'rgba(120,90,60,.75)' : 'rgba(240,70,60,.3)'; ctx.fillRect(ox + gh.x * S, oy + gh.y * S, S, S); }
      else {
      const [w, hh] = P.dims(gh.type, gh.dir), gx = ox + gh.x * S, gy = oy + gh.y * S;
      ctx.globalAlpha = 0.6;
      const fake = { type: gh.type, k: BUILD[gh.type].kind, w, h: hh, dir: BUILD[gh.type].rot ? gh.dir : 0, anim: 0, items: [], inFrom: -1, phase: 0, t: 0, load: 0 };
      const tpv = BUILD[gh.type].tunnel && fake.k === 'belt' ? tunnelPreview(P, gh.type, gh.x, gh.y, fake.dir) : null; if (tpv) fake.role = tpv.role;
      drawEntity(ctx, fake, gx, gy, S, time); if (fake.k === 'inserter') drawInserterArm(ctx, fake, gx, gy, S);
      if (tpv) drawTunnelPreview(ctx, gh, fake.dir, tpv, ox, oy, S);
      // a drill that mines wider than it stands: the square it will mine
      if (BUILD[gh.type].area) { const A = BUILD[gh.type].area, ax = gx + Math.floor((w - A) / 2) * S, ay = gy + Math.floor((hh - A) / 2) * S; ctx.save(); ctx.globalAlpha = 0.8; ctx.setLineDash([S * 0.2, S * 0.15]); ctx.strokeStyle = '#7fd0ff'; ctx.lineWidth = Math.max(1, S * 0.05); ctx.strokeRect(ax, ay, A * S, A * S); ctx.restore(); }
      // a long-arm inserter: where it takes from and drops to
      if (BUILD[gh.type].reach > 1) { const { sx, sy, tx, ty } = inserterEnds({ type: gh.type, x: gh.x, y: gh.y, dir: fake.dir }); ctx.save(); ctx.globalAlpha = 0.7; ctx.strokeStyle = '#ffd36a'; ctx.lineWidth = Math.max(1, S * 0.06); ctx.strokeRect(ox + sx * S + 2, oy + sy * S + 2, S - 4, S - 4); ctx.strokeStyle = '#8fe08a'; ctx.strokeRect(ox + tx * S + 2, oy + ty * S + 2, S - 4, S - 4); ctx.restore(); }
      ctx.globalAlpha = 1; drawPeopleReach(ctx, fake, gx, gy, S);
      ctx.fillStyle = gh.ok ? 'rgba(90,220,120,.18)' : 'rgba(240,70,60,.3)'; ctx.fillRect(gx, gy, w * S, hh * S);
      // direction arrow
      if (BUILD[gh.type].rot && BUILD[gh.type].kind !== 'drill') {
        const [dx, dy] = DIRS[gh.dir], ax = gx + w * S / 2 + dx * (w * S / 2 + S * 0.3), ay = gy + hh * S / 2 + dy * (hh * S / 2 + S * 0.3);
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(gh.dir * Math.PI / 2); ctx.fillStyle = '#f2d27a';
        ctx.beginPath(); ctx.moveTo(0, -S * 0.25); ctx.lineTo(S * 0.22, S * 0.08); ctx.lineTo(-S * 0.22, S * 0.08); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      if (BUILD[gh.type].kind === 'drill') dropMark(ctx, { x: gh.x, y: gh.y, w, h: hh, dir: gh.dir }, ox, oy, S, 1);
      if (BUILD[gh.type].kind === 'inserter') {
        const [dx, dy] = DIRS[gh.dir];
        ctx.strokeStyle = 'rgba(242,210,122,.7)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
        ctx.strokeRect(ox + (gh.x - dx) * S + 2, oy + (gh.y - dy) * S + 2, S - 4, S - 4);
        ctx.strokeStyle = 'rgba(120,230,140,.8)'; ctx.strokeRect(ox + (gh.x + dx) * S + 2, oy + (gh.y + dy) * S + 2, S - 4, S - 4); ctx.setLineDash([]);
      }
      if (gh.type === 'pole') {
        ctx.strokeStyle = 'rgba(120,200,255,.6)'; ctx.lineWidth = 2;
        for (const e of vis) if (e.k === 'pole' && Math.hypot(e.x - gh.x, e.y - gh.y) <= 7.5) { ctx.beginPath(); ctx.moveTo(gx + S / 2, gy + S / 2); ctx.lineTo(ox + (e.x + .5) * S, oy + (e.y + .5) * S); ctx.stroke(); }
        ctx.fillStyle = 'rgba(80,170,255,.15)'; ctx.fillRect(gx - 2 * S, gy - 2 * S, 5 * S, 5 * S);
      }
      }
    } else {
      const e = P.entAt(h.x, h.y), bx = e ? e.x : h.x, by = e ? e.y : h.y, bw = e ? e.w : 1, bh = e ? e.h : 1;
      const x = ox + bx * S, y = oy + by * S, L = Math.max(5, S * 0.25);
      ctx.strokeStyle = h.mineReach ? '#f2d27a' : h.inReach ? 'rgba(242,210,122,.45)' : 'rgba(240,120,100,.8)'; ctx.lineWidth = 2; // bright: close enough to mine or pick up; pale: only to open; red: too far
      ctx.beginPath();
      for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + bw * S, y, -1, 1], [x, y + bh * S, 1, -1], [x + bw * S, y + bh * S, -1, -1]]) { ctx.moveTo(cx + sx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * L); }
      ctx.stroke();
      if (e) drawPeopleReach(ctx, e, x, y, S);
      if (e && e.k === 'drill') dropMark(ctx, e, ox, oy, S, 1);
      if (e && e.k === 'inserter') {
        const { sx, sy, tx, ty } = inserterEnds(e);
        ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(242,210,122,.7)'; ctx.strokeRect(ox + sx * S + 2, oy + sy * S + 2, S - 4, S - 4);
        ctx.strokeStyle = 'rgba(120,230,140,.8)'; ctx.strokeRect(ox + tx * S + 2, oy + ty * S + 2, S - 4, S - 4); ctx.setLineDash([]);
      }
    }
  }
  // blueprint tools: the box being captured, or the blueprint under the cursor
  if (ui.bp && ui.hover) {
    const h = ui.hover;
    if (ui.bp.mode === 'capture') {
      const a = ui.bp.a || h, ax = Math.min(a.x, h.x), ay = Math.min(a.y, h.y), bw = Math.abs(a.x - h.x) + 1, bh = Math.abs(a.y - h.y) + 1;
      ctx.fillStyle = 'rgba(90,170,255,.12)'; ctx.fillRect(ox + ax * S, oy + ay * S, bw * S, bh * S);
      ctx.strokeStyle = '#7cc4ff'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.strokeRect(ox + ax * S, oy + ay * S, bw * S, bh * S); ctx.setLineDash([]);
    } else {
      const bp = G.blueprints.find(b => b.id === ui.bp.id);
      if (bp) { const o = bpOrigin(bp, ui); for (const it of bpPreview(P, bp, o.x, o.y, ui.bp.rot || 0)) drawGhostShape(ctx, it, ox + it.x * S, oy + it.y * S, S, time, it.ok ? 'ok' : 'bad'); }
    }
  }
  if (ui.pad && ui.started) { const [mx, my] = typeof dioUnproject === 'function' ? dioUnproject(ui.mouse.x, ui.mouse.y) : [ui.mouse.x, ui.mouse.y]; ctx.strokeStyle = '#f2d27a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, 9, 0, 7); ctx.moveTo(mx - 14, my); ctx.lineTo(mx - 5, my); ctx.moveTo(mx + 5, my); ctx.lineTo(mx + 14, my); ctx.stroke(); }
  // hand-mining progress ring
  const m = G.player.mining;
  if (m && m.p > 0) {
    const x = ox + (m.x + 0.5) * S, y = oy + (m.y + 0.5) * S;
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, S * 0.45, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#f2d27a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, S * 0.45, -Math.PI / 2, -Math.PI / 2 + m.p * Math.PI * 2); ctx.stroke();
  }
  // floating pickup text
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  for (const f of floats) {
    const a = Math.min(1, f.life / 0.4), x = ox + f.x * S, y = oy + f.y * S - (1 - f.life / f.max) * 30;
    ctx.globalAlpha = a; ctx.drawImage(icon(f.item), x - 10, y - 10, 20, 20);
    ctx.font = '600 15px Barlow, sans-serif'; ctx.fillStyle = '#000'; ctx.fillText(f.text, x + 13, y + 1.5); ctx.fillStyle = '#fff4d6'; ctx.fillText(f.text, x + 12, y);
    ctx.globalAlpha = 1;
  }
  if (typeof dioFrame === 'function') dioFrame(ui, time);
}

// the rocket leaving the silo, and the pod (or shuttle) coming down on the far side
function drawCraft(c, P, ox, oy, S, time, f = G.flight) {
  if (!f || P.z !== 0) return;
  let x, y, alt, k, flame, sc = 1;
  if (f.t < FLIGHT.up && P.id === f.from) {
    const ig = f.kind === 'colony' ? 0.9 : 0.2, u = Math.max(0, f.t - ig);
    x = f.x; y = f.y; alt = u * u * 2.2; flame = f.t > ig * 0.5; sc = 1 + u * 0.3; k = 'up';
  } else if (f.arrived && f.t < FLIGHT.land && P.id === f.dest) {
    const w = worldOf(f.dest), L = w && w.land, u = Math.max(0, FLIGHT.land - f.t);
    x = L ? L.x + 1.5 : f.x; y = L ? L.y + 1.5 : f.y; if (f.kind === 'shuttle') { x = G.player.x; y = G.player.y - 1.5; }
    alt = u * u * 1.6; flame = u > 0.15; sc = 1 + u * 0.25; k = 'down';
  } else return;
  const px = ox + x * S, py = oy + y * S, sy = py - alt * S;
  // shadow on the ground shrinks as it climbs
  c.fillStyle = `rgba(0,0,0,${Math.max(0, 0.35 - alt * 0.01)})`; c.beginPath(); c.ellipse(px + alt * S * 0.15, py + S * 0.3, S * 0.8, S * 0.4, 0, 0, 7); c.fill();
  if (flame) {
    const fl = 0.8 + Math.sin(time * 40) * 0.2, L = S * (k === 'up' ? 2.6 : 1.4) * fl * sc;
    const gr = c.createLinearGradient(0, sy, 0, sy + L + S); gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.35, 'rgba(255,170,60,.9)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(px - S * 0.35 * sc, sy + S * 0.9 * sc); c.quadraticCurveTo(px, sy + S * 0.9 * sc + L * 1.6, px + S * 0.35 * sc, sy + S * 0.9 * sc); c.closePath(); c.fill();
    glow(c, px, sy + S * 1.2 * sc, S * 2.2 * sc, 0.8);
  }
  c.save(); c.translate(px, sy); c.scale(sc, sc);
  if (f.kind === 'colony' && k === 'up') {
    // a tall white rocket seen at a slant
    c.fillStyle = '#8a8478'; rr(c, -S * 0.42, -S * 2.6, S * 0.84, S * 3.5, S * 0.3); c.fill();
    c.fillStyle = lg(c, -S * 0.4, 0, S * 0.4, 0, '#fffaf0', '#b8b2a4'); rr(c, -S * 0.38, -S * 2.5, S * 0.76, S * 3.3, S * 0.28); c.fill();
    c.fillStyle = '#c0392b'; c.beginPath(); c.moveTo(-S * 0.38, -S * 2.0); c.quadraticCurveTo(0, -S * 3.3, S * 0.38, -S * 2.0); c.closePath(); c.fill();
    c.fillStyle = '#2a2724'; c.fillRect(-S * 0.38, -S * 0.7, S * 0.76, S * 0.12);
    c.fillStyle = '#c0392b'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * S * 0.36, S * 0.2); c.lineTo(s * S * 0.75, S * 0.9); c.lineTo(s * S * 0.36, S * 0.75); c.closePath(); c.fill(); }
  } else {
    // the colony pod (or a shuttle) under its retro rockets
    drawItem(c, 'colony-pod', 0, 0, S * 2.2);
  }
  c.restore();
  // exhaust smoke
  if (flame && (k === 'up' || alt < 3)) for (let i = 0; i < (k === 'up' ? 3 : 1); i++) parts.push({ x: x + (Math.random() - .5) * (k === 'up' ? 0.8 : 3), y: y + 0.4 + (k === 'up' ? 0 : 1), vx: (Math.random() - .5) * 3, vy: (Math.random() - .3) * 1.2, r: .35 + Math.random() * .3, life: 2.2, max: 2.2, col: 'rgba(225,220,210,A)', alpha: .55 });
}

let darkCv = null;
function drawDark(P, vis, ox, oy, S, time, night = 0) {
  if (!darkCv) darkCv = document.createElement('canvas');
  if (darkCv.width !== cv.width || darkCv.height !== cv.height) { darkCv.width = cv.width; darkCv.height = cv.height; }
  const d = darkCv.getContext('2d');
  d.setTransform(DPR, 0, 0, DPR, 0, 0); d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, CW, CH); d.fillStyle = night ? (NIGHT.on ? `rgba(5,11,38,${night})` : `rgba(6,10,26,${night})`) : 'rgba(8,6,4,.9)'; d.fillRect(0, 0, CW, CH);
  d.globalCompositeOperation = 'destination-out';
  if (NIGHT.on && night) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; { const k = Math.min(1, night / 0.62), ch = (v, t) => Math.round(255 - (255 - t) * k); ctx.fillStyle = `rgb(${ch(0, 116)},${ch(0, 136)},${ch(0, 196)})`; } ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); }
  const NSK = NIGHT.on && night ? 0.72 : 1;
  const light = (x, y, r, a) => { a *= NSK; const g = d.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.7})`); g.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g; d.beginPath(); d.arc(x, y, r, 0, 7); d.fill(); };
  const p = G.player, fl = 1 + Math.sin(time * 9) * 0.02;
  light(ox + p.x * S, oy + p.y * S, S * 8 * fl, 1);
  for (const e of vis) {
    const x = ox + (e.x + e.w / 2) * S, y = oy + (e.y + e.h / 2) * S;
    if (e.k === 'stairs' && e.up) light(x, y, S * 3.5, 0.8);
    else if ((e.k === 'furnace' && e.working) || (e.k === 'boiler' && e.load > 0)) light(x, y, S * 4, 0.9);
    else if (e.k === 'lift' || (e.status === 'working' && BUILD[e.type].elec)) light(x, y, S * 3, 0.75);
    else if (e.k === 'pole' && e.net >= 0) light(x, y, S * 2.5, 0.5);
    if (NIGHT.on && night) { // night shift: everything that runs gives light; what stands idle stays dark
      if (e.k === 'lamp' && e.lit) light(x, y, S * 5.5, 1);
      else if (e.k === 'belt' && e.items && e.items.length) { d.fillStyle = 'rgba(0,0,0,.42)'; d.fillRect(ox + e.x * S, oy + e.y * S, S, S); }
      else if (e.status === 'working' && e.w >= 2) light(x, y, S * (e.w * 0.9 + 1.4), 0.85);
      else if (e.status === 'working') light(x, y, S * 1.3, 0.55);
    }
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(darkCv, 0, 0); ctx.restore();
  if (!night || !GFX.hd) return;
  // the lights themselves: furnace mouths and lit windows throw coloured light onto the ground around them
  const k = Math.min(1, night / 0.6); ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const e of vis) {
    const x = ox + (e.x + e.w / 2) * S, y = oy + (e.y + e.h / 2) * S, B = BUILD[e.type] || {};
    if ((e.k === 'furnace' && e.working) || (e.k === 'boiler' && e.load > 0)) tglow(ctx, x, y + S * 0.3, S * (NIGHT.on ? 3.2 : 2.6) * (1 + Math.sin(time * 11 + e.x) * 0.04), (NIGHT.on ? 0.46 : 0.32) * k, '255,140,50');
    else if (e.status === 'working' && B.elec && e.w >= 2) { tglow(ctx, x, oy + (e.y + e.h + 0.3) * S, S * e.w * 0.8, 0.09 * k, '255,215,150'); for (let i = 0; i < Math.min(3, e.w); i++) tglow(ctx, ox + (e.x + 0.6 + i * (e.w - 1.2) / Math.max(1, Math.min(3, e.w) - 1)) * S, oy + (e.y + e.h - 0.2) * S, S * 0.3, 0.32 * k, '255,220,140'); }
    else if (e.k === 'pole' && e.net >= 0) tglow(ctx, x, y - S * 0.33, S * 1.4, 0.3 * k, '255,210,140');
  }
  tglow(ctx, ox + G.player.x * S, oy + G.player.y * S, S * 3, 0.2 * k, '255,200,130');
  if (!G.flight && Math.sin(G.player.face) > -0.45) { const u = engUnit(S); tglow(ctx, ox + G.player.x * S + Math.cos(G.player.face) * u * 0.14, oy + G.player.y * S - u * 0.65, u * 0.9, 0.5 * k, '143,243,255'); } // the visor is a small lamp
  ctx.restore();
}
// ---- Night shift: the world is dark, and what you build is the light ----
// Default look. #day in the address, or the menu switch, brings back the daylight look.
const NIGHT = { on: !/day/.test(location.hash), hold: /night/.test(location.hash) }; // #night: always night, for the home page's attract loop (looks only, the clock runs as ever)
try { const v = localStorage.getItem('kardashev-look'); if (v === 'day') NIGHT.on = false; } catch (e) {}
if (document.body) document.body.classList.toggle('ns', NIGHT.on);
function setNightShift(on) { NIGHT.on = !!on; try { localStorage.setItem('kardashev-look', on ? 'night' : 'day'); } catch (e) {} document.body.classList.toggle('ns', NIGHT.on); }
// how dark: never full daylight; deeper after sunset. Platforms in orbit get a steady dusk.
function nightLevel(P) {
  if (!NIGHT.on) return P.plat ? 0 : (1 - skyLight()) * 0.6;
  if (P.plat) return 0.45;
  // a real day: bright at noon, the dark comes in through dusk and the factory's glow takes over at night
  // seen from far off there are few lamps per screen, so the night is held lighter there: the works must stay readable at every zoom
  const far = Math.max(0, Math.min(1, (1.15 - cam.zoom) / 0.6));
  const dark = NIGHT.hold ? 1 : 1 - skyLight(); return dark < 0.02 ? 0 : ((GFX.hd ? 0.76 : 0.67) - 0.2 * far) * Math.pow(dark, 0.85);
}
function gradeNight() { // cool air and a deep vignette instead of the warm sun
  ctx.save(); const v = ctx.createRadialGradient(CW / 2, CH / 2, Math.min(CW, CH) * 0.3, CW / 2, CH / 2, Math.max(CW, CH) * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(2,4,14,.5)'); ctx.fillStyle = v; ctx.fillRect(0, 0, CW, CH); ctx.restore();
}
// light laid on after the dark: ore glints so patches stay readable, moonlight on water, belts and wires that carry something
// the smoke cloud (links.js smogTick): soft brown-grey blobs, one per 8x8 cell, thicker where more hangs
function drawSmog(c, P, ox, oy, S, x0, y0, x1, y1) {
  if (!P.smog || !P.smogOn || P.z !== 0) return;
  const C = SMOG.cell, i0 = Math.max(0, Math.floor(x0 / C) - 1), i1 = Math.min(P.smogW - 1, Math.ceil(x1 / C) + 1), j0 = Math.max(0, Math.floor(y0 / C) - 1), j1 = Math.min(P.smogH - 1, Math.ceil(y1 / C) + 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const v = P.smog[j * P.smogW + i]; if (v < 0.5) continue;
    const a = Math.min(0.42, 0.08 + v / 30), cx = ox + (i + 0.5) * C * S, cy = oy + (j + 0.5) * C * S, R = C * S * 0.95;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, `rgba(78,70,62,${a.toFixed(3)})`); g.addColorStop(1, 'rgba(78,70,62,0)');
    c.fillStyle = g; c.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
}
function nightLights(P, vis, x0, y0, x1, y1, ox, oy, S, time) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (S > 7) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * P.W + x, o = P.ore[i], t = P.tile[i];
    if (o && o !== OIL && P.tile[i] !== T_ROCK) { const h = hash2(x, y, 31), tw = 0.6 + 0.4 * Math.sin(time * 1.7 + h * 40); ctx.fillStyle = ORE_COL[o][2]; ctx.globalAlpha = 0.16 * tw; ctx.beginPath(); ctx.arc(ox + (x + 0.25 + h * 0.5) * S, oy + (y + 0.3 + hash2(x, y, 32) * 0.4) * S, S * 0.14, 0, 7); ctx.fill(); ctx.globalAlpha = 0.05; ctx.fillRect(ox + x * S, oy + y * S, S, S); }
    else if ((t === T_WATER || t === T_DEEP) && hash2(x, y, 7) < 0.3) { const a = Math.sin(time * 1.2 + hash2(x, y, 7) * 30 + x * 0.5) * 0.5 + 0.5; ctx.globalAlpha = 0.14 * a; ctx.fillStyle = '#7fa6e8'; ctx.fillRect(ox + (x + hash2(x, y, 8)) * S, oy + (y + 0.4) * S, S * 0.5, Math.max(1, S * 0.05)); }
  }
  ctx.globalAlpha = 1;
  // moonlight: every building keeps a pale face and a brighter top-left edge, so a dark or unpowered machine is still a shape
  const lv = nightLevel(P), moon = Math.min(1, lv / 0.5);
  if (moon > 0.05) {
    if (ENT.fresh) { // the building layer's own outline: tall parts are lit too, and no square shows around a machine
      const d = Math.max(1, Math.round(Math.min(4, S * 0.07) * DPR)), W = ENT.width, H = ENT.height;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      RIMX.globalCompositeOperation = 'copy'; RIMX.drawImage(SIL, 0, 0); RIMX.globalCompositeOperation = 'source-in'; RIMX.fillStyle = `rgba(110,140,215,${0.13 * moon})`; RIMX.fillRect(0, 0, W, H); ctx.drawImage(RIM, 0, 0);
      RIMX.globalCompositeOperation = 'copy'; RIMX.drawImage(SIL, 0, 0); RIMX.globalCompositeOperation = 'destination-out'; RIMX.drawImage(SIL, d, d); RIMX.globalCompositeOperation = 'source-in'; RIMX.fillStyle = `rgba(175,200,255,${0.4 * moon})`; RIMX.fillRect(0, 0, W, H); ctx.drawImage(RIM, 0, 0);
      RIMX.globalCompositeOperation = 'source-over'; ctx.restore();
    }
    ctx.lineWidth = Math.max(1, S * 0.05);
    for (const e of vis) { if (e.k === 'belt' || e.k === 'rail' || e.k === 'road' || e.k === 'pipe' || e.k === 'pole' || e.k === 'inserter' || e.k === 'rival' || !e.w) continue;
      const px = ox + e.x * S, py = oy + e.y * S, w = e.w * S, h = e.h * S, m = S * 0.07;
      if (!ENT.fresh) { ctx.fillStyle = `rgba(110,140,215,${0.11 * moon})`; ctx.fillRect(px + m, py + m, w - 2 * m, h - 2 * m);
        ctx.strokeStyle = `rgba(175,200,255,${0.34 * moon})`; ctx.beginPath(); ctx.moveTo(px + m, py + h - m); ctx.lineTo(px + m, py + m); ctx.lineTo(px + w - m, py + m); ctx.stroke(); }
      if (e.k === 'house' && (e.pop || 0) >= 0.5) tglow(ctx, px + w / 2, py + h * 0.62, S * (1.1 + e.w * 0.45), 0.3 * moon, '255,205,130'); } }
  for (const e of vis) {
    if (e.k === 'belt' && e.items && e.items.length) { ctx.fillStyle = 'rgba(255,150,60,.09)'; ctx.fillRect(ox + e.x * S, oy + e.y * S, S, S); }
    else if (e.k === 'lamp' && e.lit) tglow(ctx, ox + (e.x + 0.5) * S, oy + (e.y + 0.32) * S, S * 3.2, 0.35, '255,214,130');
  }
  // live power lines hum faintly
  ctx.strokeStyle = 'rgba(255,190,110,.16)'; ctx.lineWidth = Math.max(1, S * 0.04);
  for (const [a, b] of GFX.hd ? tidyWires(P) : P.wires || []) {
    if (a.k !== 'pole' || b.k !== 'pole' || a.net < 0) continue;
    const ax = ox + (a.x + 0.5) * S, ay = oy + (a.y + 0.17) * S, bx = ox + (b.x + 0.5) * S, by = oy + (b.y + 0.17) * S;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + S * 0.6, bx, by); ctx.stroke();
  }
  ctx.restore();
}
// soft round sprites for smoke and sparks, one per colour
const PUFF = {};
function puff(col) { if (PUFF[col]) return PUFF[col]; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, col.replace('A', '1')); r.addColorStop(0.45, col.replace('A', '.6')); r.addColorStop(1, col.replace('A', '0')); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return PUFF[col] = c; }

function spawnParticles(dt) {
  const P = G.planet;
  for (const e of P.ents.values()) {
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    if (GFX.hd && (e.k === 'furnace' && e.working || e.k === 'boiler' && e.load > 0.3) && Math.random() < dt * 2.5) parts.push({ x: cx + (Math.random() - .5) * .5, y: cy + .4, vx: (Math.random() - .5) * .8, vy: -.6 - Math.random() * .8, r: .05, life: .7, max: .7, col: 'rgba(255,170,70,A)', alpha: .9, spark: true });
    if (e.k === 'furnace' && e.working && Math.random() < dt * 5) parts.push({ x: cx + (Math.random() - .5) * .3, y: cy - .3, vx: .15 + Math.random() * .1, vy: -.5, r: .14, life: 2.4, max: 2.4, col: 'rgba(70,64,60,A)', alpha: .55 });
    if (e.type === 'workshop' && e.working && Math.random() < dt * 3) parts.push({ x: e.x + e.w - .38, y: e.y + .1, vx: .12, vy: -.45, r: .11, life: 2, max: 2, col: 'rgba(66,58,52,A)', alpha: .5 });
    if (e.k === 'drill' && e.status === 'working' && BUILD[e.type].burner && Math.random() < dt * 3) parts.push({ x: cx + .4, y: cy + .3, vx: .15, vy: -.4, r: .1, life: 1.8, max: 1.8, col: 'rgba(60,55,50,A)', alpha: .5 });
    if (e.k === 'boiler' && e.load > 0.02 && Math.random() < dt * (2 + 6 * e.load)) parts.push({ x: e.x + e.w - .4, y: e.y + .3, vx: .2, vy: -.6, r: .16, life: 2.6, max: 2.6, col: 'rgba(60,50,45,A)', alpha: .6 });
    if (e.k === 'engine' && e.load > 0.02 && Math.random() < dt * 4 * e.load) parts.push({ x: cx + (Math.random() - .5), y: cy + (Math.random() - .5), vx: (Math.random() - .5) * .6, vy: -.5, r: .14, life: 1.4, max: 1.4, col: 'rgba(235,240,245,A)', alpha: .55 });
  }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life <= 0) parts.splice(i, 1); }
  for (let i = floats.length - 1; i >= 0; i--) { floats[i].life -= dt; if (floats[i].life <= 0) floats.splice(i, 1); }
  if (parts.length > 600) parts.splice(0, parts.length - 600);
}

// a planned building: the building drawn faintly, tinted blue (or red where it cannot go)
function drawGhostShape(ctx, g, gx, gy, S, time, look) {
  const type = g.t, B = BUILD[type], [w, h] = (g.d & 1) ? [B.h, B.w] : [B.w, B.h];
  ctx.globalAlpha = look === 'wait' ? 0.28 : 0.42;
  const fake = { type, k: B.kind, w, h, dir: B.rot ? g.d : 0, anim: 0, items: [], inFrom: -1, phase: 0, t: 0, load: 0 };
  drawEntity(ctx, fake, gx, gy, S, time);
  ctx.globalAlpha = 1;
  ctx.fillStyle = look === 'bad' ? 'rgba(240,70,60,.3)' : 'rgba(80,160,255,.22)'; ctx.fillRect(gx, gy, w * S, h * S);
  ctx.strokeStyle = look === 'bad' ? 'rgba(240,90,70,.7)' : 'rgba(130,200,255,.65)'; ctx.lineWidth = 1; ctx.strokeRect(gx + 0.5, gy + 0.5, w * S - 1, h * S - 1);
}

// rivals: claimed land, raiders and squads, shots, and damage bars
function drawWar(ctx, P, ox, oy, S, time, vis) {
  const wid = curWorldIdOf(P), r = G.rivals && G.rivals[wid];
  if (r && rivalAlive(r)) {
    const cx = ox + (r.hx + 2.5) * S, cy = oy + (r.hy + 2.5) * S, R = r.claim * S;
    ctx.save(); ctx.globalAlpha = r.contact ? 0.55 : 0.25; ctx.strokeStyle = r.state === 'war' ? '#ff5a4a' : r.color; ctx.lineWidth = Math.max(1.5, S * 0.08); ctx.setLineDash([S * 0.5, S * 0.35]);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 0.06; ctx.fillStyle = r.color; ctx.fill(); ctx.restore();
    // where their land will reach in 10 minutes: a fainter, finer ring, so growth over your buildings is seen coming
    if (r.contact && r.state !== 'assimilated' && r.claim < 42) { const R2 = claimIn(r, RAID.soon) * S; if (R2 - R > S * 0.3) { ctx.save(); ctx.globalAlpha = 0.3; ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1, S * 0.04); ctx.setLineDash([S * 0.15, S * 0.45]); ctx.beginPath(); ctx.arc(cx, cy, R2, 0, 7); ctx.stroke(); ctx.restore(); } }
    if (r.contact && S > 10) { ctx.font = `700 ${Math.max(12, S * 0.5)}px Barlow Condensed, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(r.name.replace(/^the /, 'The ') + (r.state === 'war' ? ' · at war' : ''), cx + 1, cy - 3.2 * S + 1); ctx.fillStyle = r.state === 'war' ? '#ff8a7a' : '#efe2ff'; ctx.fillText(r.name.replace(/^the /, 'The ') + (r.state === 'war' ? ' · at war' : ''), cx, cy - 3.2 * S); }
  }
  for (const u of G.units || []) {
    if (u.w !== wid || u.dead) continue;
    const x = ox + u.x * S, y = oy + u.y * S, you = u.side === 'you', rc = r ? r.color : '#9b6bd6';
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + S * 0.25, S * 0.26, S * 0.1, 0, 0, 7); ctx.fill();
    const face = Math.atan2((u.ty || 0) - u.y, (u.tx || 0) - u.x);
    if (u.kind === 'spear' || u.kind === 'rifle' || (!u.kind && !you) || u.kind === 'militia' || u.kind === 'scout') {
      // a soldier: body, head, and a spear or rifle pointing where they go
      const bc = you ? '#3d5a8a' : shade2(rc, -0.35), hc = you ? '#e8d9b0' : shade2(rc, 0.4), step = Math.sin(time * 12 + u.id) * S * 0.05;
      ctx.strokeStyle = you ? '#2a3a55' : shade2(rc, -0.6); ctx.lineWidth = Math.max(1.5, S * 0.08); ctx.beginPath(); ctx.moveTo(x - S * 0.1, y + S * 0.1); ctx.lineTo(x - S * 0.12 + step, y + S * 0.32); ctx.moveTo(x + S * 0.1, y + S * 0.1); ctx.lineTo(x + S * 0.12 - step, y + S * 0.32); ctx.stroke();
      ctx.fillStyle = bc; ctx.beginPath(); ctx.ellipse(x, y, S * 0.22, S * 0.26, 0, 0, 7); ctx.fill();
      ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(x, y - S * 0.3, S * 0.14, 0, 7); ctx.fill();
      const ca = Math.cos(face), sa = Math.sin(face);
      if (u.kind !== 'scout') { ctx.strokeStyle = u.kind === 'spear' ? '#b89a6a' : '#2b2b2b'; ctx.lineWidth = Math.max(1.5, S * 0.07); ctx.beginPath(); ctx.moveTo(x, y - S * 0.05); ctx.lineTo(x + ca * S * 0.55, y - S * 0.05 + sa * S * 0.55); ctx.stroke(); }
      else if (u.lead && S > 8) { const t = `${r ? r.name.replace(/^the /, 'The ') : 'Their'} scouts`; ctx.font = `700 ${Math.max(12, S * 0.42)}px Barlow Condensed, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(t, x + 1, y - S * 0.75 + 1); ctx.fillStyle = '#efe2ff'; ctx.fillText(t, x, y - S * 0.75); }
      if (!you) { ctx.fillStyle = rc; ctx.fillRect(x - S * 0.05, y - S * 0.62, S * 0.24, S * 0.14); ctx.fillStyle = '#5a4a3a'; ctx.fillRect(x - S * 0.06, y - S * 0.62, S * 0.03, S * 0.3); }
    }
    else if (u.kind === 'drone') { const yy = y - S * 0.5; ctx.fillStyle = '#d9e3ea'; ctx.beginPath(); ctx.moveTo(x, yy - S * 0.25); ctx.lineTo(x + S * 0.25, yy + S * 0.15); ctx.lineTo(x - S * 0.25, yy + S * 0.15); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ff5a4a'; ctx.fillRect(x - S * 0.05, yy, S * 0.1, S * 0.1); }
    else if (u.kind === 'motor') {
      // a tracked machine with a turret that turns toward the target
      ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#222'; ctx.fillRect(-S * 0.42, -S * 0.3, S * 0.84, S * 0.12); ctx.fillRect(-S * 0.42, S * 0.18, S * 0.84, S * 0.12);
      ctx.fillStyle = you ? '#4f5a3a' : shade2(rc, -0.45); ctx.fillRect(-S * 0.36, -S * 0.22, S * 0.72, S * 0.44);
      ctx.rotate(face); ctx.fillStyle = you ? '#6f7a4e' : shade2(rc, -0.1); ctx.beginPath(); ctx.arc(0, 0, S * 0.18, 0, 7); ctx.fill(); ctx.fillRect(0, -S * 0.04, S * 0.5, S * 0.08); ctx.restore();
    }
    else { ctx.fillStyle = you ? '#3d5a8a' : shade2(rc, -0.35); ctx.beginPath(); ctx.arc(x, y, S * 0.2, 0, 7); ctx.fill(); ctx.fillStyle = you ? '#e8d9b0' : shade2(rc, 0.4); ctx.beginPath(); ctx.arc(x, y - S * 0.2, S * 0.11, 0, 7); ctx.fill(); }
    if (u.hp < u.max) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - S * 0.3, y - S * 0.55, S * 0.6, 3); ctx.fillStyle = you ? '#7fe08a' : '#ff7a6a'; ctx.fillRect(x - S * 0.3, y - S * 0.55, S * 0.6 * Math.max(0, u.hp / u.max), 3); }
  }
  for (const s of WAR_SHOTS) {
    if (s.w !== wid) continue; const a = Math.min(1, s.t / 0.1), x2 = ox + s.x2 * S, y2 = oy + s.y2 * S;
    ctx.globalAlpha = a; ctx.strokeStyle = s.col; ctx.lineWidth = Math.max(2, S * 0.08); ctx.beginPath(); ctx.moveTo(ox + s.x1 * S, oy + s.y1 * S); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(ox + s.x1 * S, oy + s.y1 * S, S * 0.14, 0, 7); ctx.fill(); // muzzle flash
    ctx.fillStyle = s.col; ctx.beginPath(); ctx.arc(x2, y2, S * 0.22 * (1.2 - a * 0.5), 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  }
  // fireballs, smoke and debris where things blow up
  for (const b of WAR_BLASTS) {
    if (b.w !== wid) continue; const x = ox + b.x * S, y = oy + b.y * S, k = b.t / 1.6, R = S * (0.6 + b.size * 0.9) * (0.4 + Math.sqrt(k));
    ctx.globalAlpha = Math.max(0, 0.55 * (1 - k)); ctx.fillStyle = '#3a3430'; ctx.beginPath(); ctx.arc(x, y - k * S * 1.5, R * 1.2, 0, 7); ctx.fill();
    if (k < 0.45) { const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.35, 'rgba(255,190,80,.95)'); g.addColorStop(1, 'rgba(230,80,30,0)'); ctx.globalAlpha = 1 - k / 0.45; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); }
    ctx.globalAlpha = Math.max(0, 1 - k); ctx.fillStyle = '#2a2420';
    for (let i = 0; i < 6 + b.size * 4; i++) { const a = hash2(i, 1, b.seed | 0) * 6.283, d = k * S * (1 + b.size) * (1 + hash2(i, 2, b.seed | 0) * 2); ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d - Math.sin(k * 3.14) * S * 0.8, S * 0.12, S * 0.12); }
    ctx.globalAlpha = 1;
  }
  // a raid off screen: a red arrow at the edge points to it
  { const foes = (G.units || []).filter(u => u.w === wid && !u.dead && u.side === 'rival'); if (foes.length) {
    const W = ctx.canvas.clientWidth || innerWidth, H = ctx.canvas.clientHeight || innerHeight, mx = foes.reduce((a, u) => a + u.x, 0) / foes.length, my = foes.reduce((a, u) => a + u.y, 0) / foes.length, sx = ox + mx * S, sy = oy + my * S;
    if (sx < 0 || sy < 0 || sx > W || sy > H) { const a = Math.atan2(sy - H / 2, sx - W / 2), ex = Math.max(40, Math.min(W - 40, W / 2 + Math.cos(a) * W)), ey = Math.max(90, Math.min(H - 110, H / 2 + Math.sin(a) * H)), pulse = 0.6 + 0.4 * Math.sin(time * 8);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.globalAlpha = pulse; ctx.fillStyle = '#ff4a3a'; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-10, -14); ctx.lineTo(-4, 0); ctx.lineTo(-10, 14); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.globalAlpha = 1; ctx.font = '700 14px Barlow Condensed, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffb0a0'; ctx.fillText(`${foes.length} raiders`, ex - Math.cos(a) * 30, ey - Math.sin(a) * 30 + 5); } } }
  for (const e of vis) { if (e.hp === undefined) continue; const m = hpMax(e); if (e.hp >= m) continue; const x = ox + e.x * S, y = oy + e.y * S - 6; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y, e.w * S, 4); ctx.fillStyle = isRivalEnt(e) ? '#ff7a6a' : '#7fe08a'; ctx.fillRect(x, y, e.w * S * Math.max(0, e.hp / m), 4); }
}
