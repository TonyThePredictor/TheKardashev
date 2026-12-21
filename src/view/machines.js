// ============================================================
// Tall machines: the buildings drawn as objects that stand on the ground.
// Each has a roof and a front face, lit from the upper left, with one ink
// outline weight and a shadow on the ground. The front face carries the
// fire door, hatch, windows and lamps, so a machine's state reads from
// its art: a lit firebox has fuel, moving parts mean it is working.
// drawTall() draws the types it knows and returns true; drawEntity
// (render.js) draws the rest. Steam Age set first; later ages follow.
// ============================================================
'use strict';
const tallLive = e => !e.icon && (e.working || e.status === 'working' || (e.k === 'boiler' && e.load > 0.01));
const lw = S => Math.max(1, S * 0.045);
const ink = (c, S) => { c.strokeStyle = INK; c.lineWidth = lw(S); c.lineJoin = 'round'; c.stroke(); };
const gshadow = (c, x, y, w, h, S) => { c.fillStyle = 'rgba(10,14,8,.32)'; rr(c, x + S * 0.16, y + S * 0.2, w, h - S * 0.1, S * 0.12); c.fill(); };
// a box seen from above and in front: roof rect lifted by H, front face H tall
function box(c, x, y, w, h, H, S, top, top2, front, front2, r = 0.1) {
  const fy = y + h - H;
  c.fillStyle = lg(c, 0, fy, 0, fy + H, front, front2); rr(c, x, fy - S * 0.1, w, H + S * 0.1, S * 0.05); c.fill(); ink(c, S);
  c.fillStyle = lg(c, x, y - H * 0.5, x + w, fy, top, top2); rr(c, x, y - H * 0.5, w, h - H * 0.5, S * r); c.fill(); ink(c, S);
  c.strokeStyle = 'rgba(255,240,210,.35)'; c.lineWidth = lw(S); c.beginPath(); c.moveTo(x + S * 0.12, y - H * 0.5 + S * 0.07); c.lineTo(x + w - S * 0.12, y - H * 0.5 + S * 0.07); c.stroke();
  return { ty: y - H * 0.5, th: h - H * 0.5, fy, H };
}
function cyl(c, cx, by, r, H, S, a, b, hole) {
  c.fillStyle = lg(c, cx - r, 0, cx + r, 0, a, b); c.beginPath(); c.ellipse(cx, by, r, r * 0.42, 0, 0, Math.PI); c.lineTo(cx - r, by - H); c.lineTo(cx + r, by - H); c.closePath(); c.fill(); ink(c, S);
  c.fillStyle = hole || a; c.beginPath(); c.ellipse(cx, by - H, r, r * 0.42, 0, 0, 7); c.fill(); ink(c, S);
}
const rivets = (c, x0, x1, y, n, S) => { c.fillStyle = 'rgba(30,22,16,.55)'; for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x0 + (x1 - x0) * i / (n - 1), y, S * 0.035, 0, 7); c.fill(); } };
function wheel(c, cx, cy, R, a, S, rim, spoke) {
  c.fillStyle = '#231b16'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill(); ink(c, S);
  c.strokeStyle = spoke; c.lineWidth = S * 0.07; c.lineCap = 'round'; for (let i = 0; i < 4; i++) { const t = a + i * Math.PI / 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(t) * R * 0.82, cy + Math.sin(t) * R * 0.82); c.stroke(); }
  c.strokeStyle = rim; c.lineWidth = S * 0.09; c.beginPath(); c.arc(cx, cy, R * 0.86, 0, 7); c.stroke();
  c.fillStyle = rim; c.beginPath(); c.arc(cx, cy, R * 0.2, 0, 7); c.fill();
}
function gear(c, cx, cy, R, a, n, col, S) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < n * 2; i++) { const t = a + i * Math.PI / n, r = i % 2 ? R : R * 0.78; c.lineTo(cx + Math.cos(t - 0.09) * r, cy + Math.sin(t - 0.09) * r * 0.9); c.lineTo(cx + Math.cos(t + 0.09) * r, cy + Math.sin(t + 0.09) * r * 0.9); }
  c.closePath(); c.fill(); ink(c, S); c.fillStyle = '#2a2019'; c.beginPath(); c.ellipse(cx, cy, R * 0.28, R * 0.25, 0, 0, 7); c.fill();
}
const firedoor = (c, cx, y, w, h, S, lit, t) => {
  c.fillStyle = '#1c1410'; rr(c, cx - w / 2, y, w, h, Math.min(w / 2, S * 0.14)); c.fill(); ink(c, S);
  if (lit) { const f = 0.8 + Math.sin(t * 13) * 0.12 + Math.sin(t * 31) * 0.08; c.fillStyle = lg(c, 0, y, 0, y + h, '#ffd27a', '#e2571c'); rr(c, cx - w * 0.36, y + h * 0.22, w * 0.72, h * 0.66, S * 0.08); c.fill(); glow(c, cx, y + h * 0.7, S * 0.75 * f, 0.75); }
};
function drawTall(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, t = e.anim || 0, m = S * 0.07, live = tallLive(e), tt = live ? time : 0;
  const x = px + m, y = py + m, W = w - m * 2, Hh = h - m * 2;
  switch (e.type) {
    case 'chest': case 'iron-chest': case 'provider-chest': case 'requester-chest': {
      const iron = e.type !== 'chest', logi = BUILD[e.type].logi; gshadow(c, x, y + S * 0.1, W, Hh - S * 0.1, S);
      if (logi) { // drone chests: red gives, blue asks; the mast lamp is how a drone finds it
        const pv = logi === 'provider', b = box(c, x + S * 0.04, y + S * 0.12, W - S * 0.08, Hh - S * 0.12, S * 0.36, S, pv ? '#e07a68' : '#73a4de', pv ? '#b04a3a' : '#3f6fae', pv ? '#a84434' : '#3a68a6', pv ? '#5e1c14' : '#1b3660');
        c.fillStyle = '#f1ead8'; rr(c, cx - S * 0.2, b.fy + S * 0.06, S * 0.4, S * 0.16, S * 0.03); c.fill(); ink(c, S);
        c.fillStyle = pv ? '#b04a3a' : '#3f6fae'; c.beginPath(); if (pv) { c.moveTo(cx, b.fy + S * 0.08); c.lineTo(cx + S * 0.07, b.fy + S * 0.19); c.lineTo(cx - S * 0.07, b.fy + S * 0.19); } else { c.moveTo(cx, b.fy + S * 0.2); c.lineTo(cx + S * 0.07, b.fy + S * 0.09); c.lineTo(cx - S * 0.07, b.fy + S * 0.09); } c.closePath(); c.fill();
        const ax = x + W - S * 0.2, ay = b.ty + S * 0.14; c.strokeStyle = INK; c.lineWidth = S * 0.07; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax, ay - S * 0.3); c.stroke(); c.strokeStyle = '#c9cfd4'; c.lineWidth = S * 0.03; c.stroke();
        const bl = e.icon || Math.sin(time * 4 + e.x) > 0; c.fillStyle = bl ? '#8ff3ff' : '#2a4a55'; c.beginPath(); c.arc(ax, ay - S * 0.32, S * 0.06, 0, 7); c.fill(); ink(c, S); if (bl && !e.icon) glow(c, ax, ay - S * 0.32, S * 0.22, 0.4, '143,243,255');
        break;
      }
      const b = box(c, x + S * 0.04, y + S * 0.12, W - S * 0.08, Hh - S * 0.12, S * 0.36, S, iron ? '#b9c3cb' : '#c98f4c', iron ? '#8b96a0' : '#a66f35', iron ? '#7d8791' : '#99622c', iron ? '#525b64' : '#6a401b');
      c.strokeStyle = iron ? '#3f4850' : '#5a3616'; c.lineWidth = S * 0.06; for (const o of [0.24, 0.76]) { c.beginPath(); c.moveTo(x + W * o, b.ty + S * 0.03); c.lineTo(x + W * o, y + Hh - S * 0.03); c.stroke(); }
      c.fillStyle = '#e2bd58'; rr(c, cx - S * 0.07, b.fy + S * 0.02, S * 0.14, S * 0.16, S * 0.03); c.fill(); ink(c, S); break;
    }
    case 'stone-furnace': {
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y, W, Hh, S * 0.8, S, '#b3a797', '#8d8173', '#8b7f72', '#5d5349', 0.22);
      // stone courses on the front
      c.strokeStyle = 'rgba(42,32,25,.5)'; c.lineWidth = lw(S) * 0.8;
      for (let j = 1; j < 3; j++) { const yy = b.fy + b.H * j / 3; c.beginPath(); c.moveTo(x + S * 0.04, yy); c.lineTo(x + W - S * 0.04, yy); c.stroke(); for (let i = 0; i < 4; i++) { const xx = x + W * (i + (j % 2 ? 0.5 : 1)) / 4.5; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx, yy - b.H / 3); c.stroke(); } }
      firedoor(c, cx, b.fy + b.H * 0.2, S * 0.74, b.H * 0.72, S, live, t);
      // domed top with a flue
      { const g = c.createRadialGradient(cx - W * 0.12, b.ty + b.th * 0.35, 0, cx, b.ty + b.th * 0.5, W * 0.42); g.addColorStop(0, 'rgba(235,225,208,.9)'); g.addColorStop(1, 'rgba(235,225,208,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(cx, b.ty + b.th * 0.52, W * 0.42, b.th * 0.42, 0, 0, 7); c.fill(); }
      cyl(c, cx + S * 0.18, b.ty + b.th * 0.42, S * 0.2, S * 0.42, S, '#7d7266', '#52483f', '#1c1410');
      if (live) glow(c, cx + S * 0.18, b.ty + b.th * 0.42 - S * 0.42, S * 0.28, 0.45); break;
    }
    case 'burner-drill': {
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y + S * 0.25, W, Hh - S * 0.25, S * 0.42, S, '#8d7a66', '#6d5c4b', '#6b5a49', '#3f342a', 0.08);
      rivets(c, x + S * 0.15, x + W - S * 0.15, b.fy + b.H * 0.5, 6, S);
      // bore with the turning bit
      const bx = cx - S * 0.22, byy = b.ty + b.th * 0.52, R = S * 0.5;
      c.fillStyle = '#1b1512'; c.beginPath(); c.ellipse(bx, byy, R, R * 0.62, 0, 0, 7); c.fill(); ink(c, S);
      // derrick: two legs to a head block, shaft down the middle with a screw
      const hy = byy - S * 1.25;
      c.strokeStyle = INK; c.lineWidth = S * 0.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(bx - R * 0.95, byy); c.lineTo(bx - S * 0.1, hy); c.moveTo(bx + R * 0.95, byy); c.lineTo(bx + S * 0.1, hy); c.stroke();
      c.strokeStyle = '#a8783e'; c.lineWidth = S * 0.12; c.beginPath(); c.moveTo(bx - R * 0.95, byy); c.lineTo(bx - S * 0.1, hy); c.moveTo(bx + R * 0.95, byy); c.lineTo(bx + S * 0.1, hy); c.stroke();
      c.fillStyle = '#c9cfd4'; c.fillRect(bx - S * 0.08, hy, S * 0.16, byy - hy + S * 0.08); c.strokeStyle = INK; c.lineWidth = lw(S); c.strokeRect(bx - S * 0.08, hy, S * 0.16, byy - hy + S * 0.08);
      c.strokeStyle = '#6c757d'; c.lineWidth = S * 0.05; for (let i = 0; i < 6; i++) { const yy = hy + ((i / 6 + tt * 1.6) % 1) * (byy - hy); c.beginPath(); c.moveTo(bx - S * 0.08, yy); c.lineTo(bx + S * 0.08, yy + S * 0.07); c.stroke(); }
      c.fillStyle = '#d2a24a'; rr(c, bx - S * 0.2, hy - S * 0.1, S * 0.4, S * 0.2, S * 0.05); c.fill(); ink(c, S);
      // firebox and flywheel on the right
      wheel(c, x + W - S * 0.42, b.ty + b.th * 0.5, S * 0.3, tt * 5, S, '#d2a24a', '#c9b48a');
      firedoor(c, x + W - S * 0.42, b.fy + S * 0.05, S * 0.4, b.H - S * 0.12, S, live, t);
      chute(c, e, px, py, S, '#5d4e40'); break;
    }
    case 'workshop': {
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y, W, Hh, S * 0.75, S, '#8b5a3a', '#6f4429', '#b98a55', '#7c5730', 0.04);
      // plank front, door, window
      c.strokeStyle = 'rgba(42,32,25,.35)'; c.lineWidth = lw(S) * 0.8; for (let i = 1; i < 7; i++) { c.beginPath(); c.moveTo(x + W * i / 7, b.fy); c.lineTo(x + W * i / 7, b.fy + b.H); c.stroke(); }
      c.fillStyle = '#4a3320'; rr(c, cx - S * 0.55, b.fy + b.H * 0.25, S * 0.42, b.H * 0.75, S * 0.04); c.fill(); ink(c, S);
      c.fillStyle = live ? '#ffd27a' : '#39424a'; rr(c, cx + S * 0.1, b.fy + b.H * 0.28, S * 0.5, b.H * 0.4, S * 0.03); c.fill(); ink(c, S); if (live) glow(c, cx + S * 0.35, b.fy + b.H * 0.5, S * 0.5, 0.4);
      // pitched roof: ridge and shingle rows
      c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x + S * 0.03, b.ty + b.th * 0.5, W - S * 0.06, b.th * 0.5 - S * 0.03);
      c.strokeStyle = INK; c.lineWidth = lw(S); c.beginPath(); c.moveTo(x, b.ty + b.th * 0.5); c.lineTo(x + W, b.ty + b.th * 0.5); c.stroke();
      c.strokeStyle = 'rgba(42,32,25,.3)'; for (const o of [0.25, 0.75]) { c.beginPath(); c.moveTo(x + S * 0.05, b.ty + b.th * o); c.lineTo(x + W - S * 0.05, b.ty + b.th * o); c.stroke(); }
      cyl(c, x + W - S * 0.42, b.ty + b.th * 0.36, S * 0.16, S * 0.5, S, '#8d8173', '#5d5349', '#1c1410');
      gear(c, x + S * 0.5, b.ty + b.th * 0.5, S * 0.3, tt * 1.5, 8, '#d2a24a', S); break;
    }
    case 'boiler': {
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y + S * 0.3, W, Hh - S * 0.3, S * 0.45, S, '#8d5a44', '#6f4433', '#7d4f3c', '#4f3125', 0.05);
      firedoor(c, cx, b.fy + S * 0.04, S * 0.6, b.H - S * 0.1, S, live, t);
      // riveted drum lying across the top
      const dy = b.ty - S * 0.15, dh = b.th * 0.95;
      c.fillStyle = lg(c, 0, dy, 0, dy + dh, '#d0915a', '#6e4326'); rr(c, x + S * 0.05, dy, W - S * 0.1, dh, dh * 0.45); c.fill(); ink(c, S);
      c.fillStyle = 'rgba(255,235,200,.35)'; rr(c, x + S * 0.3, dy + dh * 0.14, W - S * 0.6, dh * 0.12, dh * 0.06); c.fill();
      c.strokeStyle = 'rgba(42,32,25,.6)'; c.lineWidth = lw(S); for (const o of [0.3, 0.7]) { c.beginPath(); c.moveTo(x + W * o, dy + S * 0.02); c.lineTo(x + W * o, dy + dh - S * 0.02); c.stroke(); }
      cyl(c, x + S * 0.45, dy + dh * 0.3, S * 0.17, S * 0.55, S, '#6b6f73', '#3c4044', '#1c1410');
      c.fillStyle = '#f1ead8'; c.beginPath(); c.arc(x + W - S * 0.42, dy + dh * 0.55, S * 0.15, 0, 7); c.fill(); ink(c, S);
      c.strokeStyle = '#c0392b'; c.lineWidth = S * 0.04; const ga = live ? -0.6 + Math.sin(t * 3) * 0.15 : -2.4; c.beginPath(); c.moveTo(x + W - S * 0.42, dy + dh * 0.55); c.lineTo(x + W - S * 0.42 + Math.cos(ga) * S * 0.12, dy + dh * 0.55 + Math.sin(ga) * S * 0.12); c.stroke(); break;
    }
    case 'steam-engine': {
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y + S * 0.35, W, Hh - S * 0.35, S * 0.4, S, '#77808a', '#59626b', '#5d666e', '#373e45', 0.05);
      rivets(c, x + S * 0.15, x + W - S * 0.15, b.fy + b.H * 0.5, Math.round(W / S * 3), S);
      const hz = e.w > e.h, L = hz ? W : Hh, tt = (e.icon ? 0.07 : time) * 6 * (e.load || 0) / 6;
      if (hz) {
        const cyy = b.ty + b.th * 0.45, ph = Math.sin(tt * 6) * S * 0.18;
        c.fillStyle = lg(c, 0, cyy - S * 0.32, 0, cyy + S * 0.32, '#c8d0d6', '#59626b'); rr(c, x + S * 0.12, cyy - S * 0.32, L * 0.45, S * 0.64, S * 0.2); c.fill(); ink(c, S);
        c.fillStyle = '#d2a24a'; c.fillRect(x + S * 0.12 + L * 0.12, cyy - S * 0.32, S * 0.08, S * 0.64); c.fillRect(x + S * 0.12 + L * 0.33, cyy - S * 0.32, S * 0.08, S * 0.64);
        c.strokeStyle = '#dfe5e9'; c.lineWidth = S * 0.09; c.beginPath(); c.moveTo(x + L * 0.5, cyy); c.lineTo(x + L * 0.66 + ph, cyy); c.stroke();
        const wx = x + L - S * 0.75; c.strokeStyle = '#3a2a1e'; c.lineWidth = S * 0.07; c.beginPath(); c.moveTo(x + L * 0.66 + ph, cyy); c.lineTo(wx + Math.cos(tt * 6) * S * 0.35, cyy - S * 0.15 + Math.sin(tt * 6) * S * 0.35); c.stroke();
        wheel(c, wx, cyy - S * 0.15, S * 0.62, tt * 6, S, '#b5442e', '#e0cfa8');
      } else {
        const ph = Math.sin(tt * 6) * S * 0.14, wy = b.ty + b.th - S * 0.72;
        c.fillStyle = lg(c, cx - S * 0.34, 0, cx + S * 0.34, 0, '#c8d0d6', '#59626b'); rr(c, cx - S * 0.34, b.ty + S * 0.1, S * 0.68, b.th * 0.4, S * 0.2); c.fill(); ink(c, S);
        c.fillStyle = '#d2a24a'; c.fillRect(cx - S * 0.34, b.ty + S * 0.1 + b.th * 0.1, S * 0.68, S * 0.08); c.fillRect(cx - S * 0.34, b.ty + S * 0.1 + b.th * 0.28, S * 0.68, S * 0.08);
        c.strokeStyle = '#dfe5e9'; c.lineWidth = S * 0.09; c.beginPath(); c.moveTo(cx, b.ty + S * 0.1 + b.th * 0.4); c.lineTo(cx, wy - S * 0.5 + ph); c.stroke();
        wheel(c, cx, wy, S * 0.62, tt * 6, S, '#b5442e', '#e0cfa8');
      }
      break;
    }
    case 'lab': {
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y + S * 0.3, W, Hh - S * 0.3, S * 0.6, S, '#8a6a52', '#6c513d', '#a27a58', '#6b4d36', 0.06);
      c.fillStyle = '#4a3320'; rr(c, cx - S * 0.25, b.fy + b.H * 0.25, S * 0.5, b.H * 0.75, S * 0.2); c.fill(); ink(c, S);
      for (const o of [-0.95, 0.95]) { c.fillStyle = live ? '#bfe9ff' : '#3c4a55'; c.beginPath(); c.arc(cx + o * S, b.fy + b.H * 0.48, S * 0.17, 0, 7); c.fill(); ink(c, S); }
      // glass house on the roof with coloured flasks inside
      const gx = x + S * 0.3, gy = b.ty - S * 0.25, gw = W - S * 0.6, gh = b.th * 0.92;
      c.fillStyle = lg(c, gx, gy, gx + gw, gy + gh, 'rgba(200,235,245,.95)', 'rgba(95,150,170,.95)'); c.beginPath(); c.moveTo(gx, gy + gh); c.lineTo(gx, gy + gh * 0.4); c.quadraticCurveTo(cx, gy - gh * 0.25, gx + gw, gy + gh * 0.4); c.lineTo(gx + gw, gy + gh); c.closePath(); c.fill(); ink(c, S);
      const cols = ['#e0563f', '#4fbf7b', '#e2b340'];
      for (let i = 0; i < 3; i++) { const fx = gx + gw * (0.25 + i * 0.25), fy = gy + gh * 0.72, bob = live ? Math.sin(t * 3 + i * 2) * S * 0.03 : 0; c.fillStyle = cols[i]; c.beginPath(); c.moveTo(fx - S * 0.05, fy - S * 0.3 + bob); c.lineTo(fx + S * 0.05, fy - S * 0.3 + bob); c.lineTo(fx + S * 0.17, fy); c.lineTo(fx - S * 0.17, fy); c.closePath(); c.fill(); ink(c, S); if (live) glow(c, fx, fy - S * 0.1, S * 0.3, 0.25); }
      c.strokeStyle = 'rgba(42,32,25,.7)'; c.lineWidth = lw(S); for (const o of [1 / 3, 2 / 3]) { c.beginPath(); c.moveTo(gx + gw * o, gy + gh); c.lineTo(gx + gw * o, gy + gh * 0.13); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = S * 0.05; c.beginPath(); c.moveTo(gx + S * 0.14, gy + gh * 0.5); c.lineTo(gx + S * 0.14, gy + gh * 0.85); c.stroke(); break;
    }
    case 'assembler': case 'assembler-2': {
      gshadow(c, x, y, W, Hh, S);
      const a2 = e.type === 'assembler-2'; // the faster model: blue casing, a third gear
      const b = a2 ? box(c, x, y + S * 0.2, W, Hh - S * 0.2, S * 0.7, S, '#86a6c6', '#587a9c', '#56779a', '#2d445c', 0.12) : box(c, x, y + S * 0.2, W, Hh - S * 0.2, S * 0.7, S, '#8f9aa3', '#69747d', '#69747d', '#3c444b', 0.12);
      // front: hatch, vents, lamp
      c.fillStyle = '#2f363c'; rr(c, cx - S * 0.5, b.fy + b.H * 0.22, S, b.H * 0.6, S * 0.06); c.fill(); ink(c, S);
      c.fillStyle = '#e0a23a'; for (let i = 0; i < 4; i++) c.fillRect(cx - S * 0.42 + i * S * 0.22, b.fy + b.H * 0.3, S * 0.11, b.H * 0.44);
      c.strokeStyle = 'rgba(30,22,16,.6)'; c.lineWidth = S * 0.05; for (let i = 0; i < 3; i++) for (const sx of [x + S * 0.2, x + W - S * 0.65]) { c.beginPath(); c.moveTo(sx, b.fy + b.H * (0.3 + i * 0.2)); c.lineTo(sx + S * 0.45, b.fy + b.H * (0.3 + i * 0.2)); c.stroke(); }
      rivets(c, x + S * 0.12, x + W - S * 0.12, b.fy + b.H * 0.1, 9, S);
      // roof: sunken deck with two meshing gears and a press arm
      c.fillStyle = '#39424a'; rr(c, x + S * 0.28, b.ty + S * 0.22, W - S * 0.56, b.th - S * 0.44, S * 0.1); c.fill(); ink(c, S);
      gear(c, cx - S * 0.32, b.ty + b.th * 0.52, S * 0.62, tt * 1.4, 10, '#d2a24a', S); gear(c, cx + S * 0.6, b.ty + b.th * 0.4, S * 0.36, -tt * 2.42 + 0.3, 6, '#c9cfd4', S);
      if (a2) gear(c, cx + S * 0.62, b.ty + b.th * 0.74, S * 0.26, tt * 3.3, 5, '#e0a23a', S);
      const lamp = live ? '#6fe08a' : '#e2b340'; c.fillStyle = lamp; c.beginPath(); c.arc(x + W - S * 0.22, b.ty + S * 0.2, S * 0.08, 0, 7); c.fill(); ink(c, S); if (live) glow(c, x + W - S * 0.22, b.ty + S * 0.2, S * 0.25, 0.5);
      break;
    }
    case 'burner-inserter': case 'inserter': case 'fast-inserter': case 'long-inserter': case 'sorting-inserter': {
      const cy = py + h / 2, col = BUILD[e.type].color;
      c.fillStyle = 'rgba(10,14,8,.3)'; c.beginPath(); c.ellipse(cx + S * 0.08, cy + S * 0.14, S * 0.32, S * 0.22, 0, 0, 7); c.fill();
      cyl(c, cx, cy + S * 0.12, S * 0.28, S * 0.16, S, '#5a524b', '#35302c', '#4a433d');
      c.fillStyle = col; c.beginPath(); c.ellipse(cx, cy - S * 0.04, S * 0.15, S * 0.12, 0, 0, 7); c.fill(); ink(c, S); break;
    }
    case 'pole': {
      // an upright post: the wires meet at the crossarm, the foot stands on the tile
      const cy = py + h / 2, top = cy - S * 0.33, foot = cy + S * 0.3;
      c.strokeStyle = 'rgba(10,14,8,.3)'; c.lineWidth = S * 0.12; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx, foot); c.lineTo(cx + S * 0.75, foot + S * 0.32); c.stroke();
      c.strokeStyle = INK; c.lineWidth = S * 0.17; c.beginPath(); c.moveTo(cx, foot); c.lineTo(cx, top - S * 0.12); c.stroke();
      c.strokeStyle = '#8a5f37'; c.lineWidth = S * 0.1; c.stroke();
      c.strokeStyle = INK; c.lineWidth = S * 0.16; c.beginPath(); c.moveTo(cx - S * 0.36, top); c.lineTo(cx + S * 0.36, top); c.stroke();
      c.strokeStyle = '#a8783e'; c.lineWidth = S * 0.09; c.stroke();
      for (const o of [-0.3, 0.3]) { c.fillStyle = '#d5e6ef'; c.beginPath(); c.arc(cx + o * S, top - S * 0.08, S * 0.065, 0, 7); c.fill(); ink(c, S); }
      break;
    }
    case 'pipe': case 'pipe-tunnel': {
      // a raised steel pipe: butt-ended arms to whatever it joins, a bolted collar at each joint, and a sight glass
      // at the middle that shows which fluid is inside and how full the line is
      const cy = py + h / 2, P = e.icon ? null : G.layers[-e.z], arms = [], tun = BUILD[e.type].tunnel;
      for (let d = 0; d < 4; d++) {
        if (e.icon) { if (d === 1 || d === 3) arms.push(d); continue; }
        const o = P && P.entAt(e.x + DIRS[d][0], e.y + DIRS[d][1]);
        if (o && (isFluidMember(o) || isFluidMachine(o)) && pipeJoins(e, o)) arms.push(d);
      }
      const n = e.fnet, col = n && n.fluid ? FLUIDS[n.fluid].col : null, lv = n && n.cap ? Math.min(1, n.amt / n.cap) : 0;
      const seg = (wd, st, ox = 0, oy = 0) => { c.lineCap = 'butt'; c.strokeStyle = st; c.lineWidth = S * wd; c.beginPath(); for (const d of arms) { c.moveTo(cx + ox, cy + oy); c.lineTo(cx + ox + DIRS[d][0] * S / 2, cy + oy + DIRS[d][1] * S / 2); } c.stroke(); c.fillStyle = st; c.beginPath(); c.arc(cx + ox, cy + oy, S * wd / 2, 0, 7); c.fill(); };
      seg(0.38, 'rgba(10,14,8,.3)', S * 0.08, S * 0.11); seg(0.4, INK); seg(0.31, '#85919c'); seg(0.1, '#c6cfd6', -S * 0.055, -S * 0.065);
      for (const d of arms) { const [dx, dy] = DIRS[d], fx = cx + dx * S * 0.43, fy = cy + dy * S * 0.43; c.fillStyle = '#69747e'; rr(c, fx - (dx ? S * 0.06 : S * 0.24), fy - (dy ? S * 0.06 : S * 0.24), dx ? S * 0.12 : S * 0.48, dy ? S * 0.12 : S * 0.48, S * 0.03); c.fill(); ink(c, S); }
      const straight = arms.length === 2 && ((arms[0] + 2) & 3) === arms[1];
      if (straight && !tun) { // a slot of glass along the run
        const hz = arms[0] & 1, gw = S * 0.34, gh = S * 0.13;
        c.fillStyle = '#1c2228'; rr(c, cx - (hz ? gw : gh) / 2, cy - (hz ? gh : gw) / 2, hz ? gw : gh, hz ? gh : gw, gh / 2); c.fill(); ink(c, S);
        if (col && lv > 0.01) { c.fillStyle = col; c.globalAlpha = 0.5 + lv * 0.5; const f = (gw - S * 0.05) * lv; rr(c, cx - (hz ? gw / 2 - S * 0.025 : gh / 2 - S * 0.025), hz ? cy - gh / 2 + S * 0.025 : cy + gw / 2 - S * 0.025 - f, hz ? f : gh - S * 0.05, hz ? gh - S * 0.05 : f, S * 0.03); c.fill(); c.globalAlpha = 1; }
      } else if (!tun) { // a hub where the line turns, branches or ends
        c.fillStyle = lg(c, cx - S * 0.2, cy - S * 0.2, cx + S * 0.2, cy + S * 0.2, '#a9b4bd', '#5f6a74'); c.beginPath(); c.arc(cx, cy, S * 0.22, 0, 7); c.fill(); ink(c, S);
        c.fillStyle = '#1c2228'; c.beginPath(); c.arc(cx, cy, S * 0.11, 0, 7); c.fill();
        if (col && lv > 0.01) { c.fillStyle = col; c.globalAlpha = 0.45 + lv * 0.55; c.beginPath(); c.arc(cx, cy, S * 0.085, 0, 7); c.fill(); c.globalAlpha = 1; }
      } else { // the mouth where the pipe goes under
        c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2);
        const y0 = e.tin === false ? 0 : -S * 0.5;
        c.fillStyle = lg(c, -S * 0.36, 0, S * 0.36, 0, '#5d554c', '#38322c'); rr(c, -S * 0.37, y0, S * 0.74, S * 0.5, S * 0.1); c.fill(); ink(c, S);
        c.fillStyle = '#85919c'; c.fillRect(-S * 0.33, e.tin === false ? S * 0.03 : -S * 0.14, S * 0.66, S * 0.11);
        if (!e.mate && !e.icon) { c.fillStyle = 'rgba(255,90,60,.8)'; c.beginPath(); c.arc(0, S * 0.25, S * 0.07, 0, 7); c.fill(); }
        c.restore();
      }
      break;
    }
    case 'offshore-pump': {
      // a pump house on the bank: the intake reaches out over the water it faces, the hand wheel on the roof turns while it pumps
      const cy = py + h / 2, [dx, dy] = DIRS[e.dir || 0];
      const intake = () => {
        const x1 = cx + dx * S * 0.2, y1 = cy + dy * S * 0.2 - S * 0.08, x2 = cx + dx * S * 0.86, y2 = cy + dy * S * 0.86;
        c.lineCap = 'butt'; const st = (wd, col) => { c.strokeStyle = col; c.lineWidth = S * wd; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
        st(0.3, INK); st(0.21, '#6d7882'); c.strokeStyle = '#b4bec7'; c.lineWidth = S * 0.06; c.beginPath(); c.moveTo(x1 - S * 0.04, y1 - S * 0.05); c.lineTo(x2 - S * 0.04, y2 - S * 0.05); c.stroke();
        c.fillStyle = '#c9973f'; c.beginPath(); c.arc(x2, y2, S * 0.16, 0, 7); c.fill(); ink(c, S); c.fillStyle = '#1d3d55'; c.beginPath(); c.arc(x2, y2, S * 0.08, 0, 7); c.fill();
        if (live) { c.strokeStyle = 'rgba(190,230,255,.55)'; c.lineWidth = Math.max(1, S * 0.03); const r = S * (0.2 + (time * 0.5 % 1) * 0.22); c.globalAlpha = 1 - (time * 0.5 % 1); c.beginPath(); c.arc(x2, y2, r, 0, 7); c.stroke(); c.globalAlpha = 1; }
      };
      gshadow(c, x + S * 0.08, y + S * 0.16, W - S * 0.16, Hh - S * 0.16, S);
      if (e.dir !== 2) intake();
      const b = box(c, x + S * 0.08, y + S * 0.2, W - S * 0.16, Hh - S * 0.2, S * 0.36, S, '#a3afb9', '#7b8791', '#727e88', '#434c54', 0.12);
      rivets(c, x + S * 0.16, x + W - S * 0.16, b.fy + S * 0.05, 4, S);
      c.fillStyle = '#16222b'; rr(c, cx - S * 0.2, b.fy + S * 0.12, S * 0.4, S * 0.13, S * 0.04); c.fill(); ink(c, S);
      c.fillStyle = '#3d9bd6'; rr(c, cx - S * 0.17, b.fy + S * 0.145, S * 0.34 * (live ? 0.75 + Math.sin(time * 5) * 0.2 : e.icon ? 0.7 : 0.15), S * 0.08, S * 0.02); c.fill();
      wheel(c, cx, b.ty + b.th * 0.5, S * 0.17, tt * 3, S, '#d2a24a', '#a8783e');
      if (e.dir === 2) intake();
      break;
    }
    case 'splitter': {
      // two belt beds pass under a red gearbox that stands across both lanes
      const cy = py + h / 2, hz = !(e.dir & 1), Wd = hz ? w : h; // hz: the lanes run north-south, the box lies east-west
      c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2);
      for (const o of [-Wd / 4, Wd / 4]) {
        c.fillStyle = INK; c.fillRect(o - S * 0.49, -S / 2, S * 0.98, S); c.fillStyle = BELT_COL.splitter; c.fillRect(o - S * 0.45, -S / 2, S * 0.9, S);
        c.fillStyle = INK; c.fillRect(o - S * 0.35, -S / 2, S * 0.7, S); c.fillStyle = '#2b2824'; c.fillRect(o - S * 0.32, -S / 2, S * 0.64, S);
        c.strokeStyle = 'rgba(226,212,180,.9)'; c.lineWidth = Math.max(1, S * 0.065); c.lineJoin = 'round'; c.beginPath(); c.moveTo(o - S * 0.12, -S * 0.3); c.lineTo(o, -S * 0.42); c.lineTo(o + S * 0.12, -S * 0.3); c.stroke();
      }
      c.restore();
      const bx = hz ? px + S * 0.05 : cx - S * 0.27, by = hz ? cy - S * 0.2 : py + S * 0.3, bw = hz ? w - S * 0.1 : S * 0.54, bh = hz ? S * 0.52 : h - S * 0.36;
      gshadow(c, bx, by + S * 0.06, bw, bh - S * 0.04, S);
      const b = box(c, bx, by, bw, bh, S * 0.3, S, '#d2584a', '#a53a2e', '#9a362b', '#5e1c14', 0.08);
      rivets(c, bx + S * 0.1, bx + bw - S * 0.1, b.fy + b.H * 0.5, hz ? 6 : 3, S);
      // the brass mark on the roof points the way the lanes run
      c.save(); c.translate(bx + bw / 2, b.ty + b.th / 2); c.rotate(e.dir * Math.PI / 2); const q = hz ? 1 : 0.8;
      c.strokeStyle = INK; c.lineWidth = S * 0.13; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-Wd / 4, S * 0.07 * q); c.lineTo(0, -S * 0.07 * q); c.lineTo(Wd / 4, S * 0.07 * q); c.stroke(); c.strokeStyle = '#f1d27a'; c.lineWidth = S * 0.07; c.stroke();
      c.restore();
      // a favoured output: a bright arrow over that lane (left is -x when the frame faces up), and its filter item
      if (e.prio === 'left' || e.prio === 'right') {
        c.save(); c.translate(cx, cy); c.rotate(e.dir * Math.PI / 2); const o = e.prio === 'left' ? -Wd / 4 : Wd / 4;
        c.fillStyle = '#ffd36a'; c.beginPath(); c.moveTo(o - S * 0.18, -S * 0.26); c.lineTo(o, -S * 0.46); c.lineTo(o + S * 0.18, -S * 0.26); c.closePath(); c.fill(); ink(c, S);
        if (e.filter && !e.icon) { c.rotate(-e.dir * Math.PI / 2); const s2 = S * 0.42, [rx, ry] = [[o, S * 0.3], [-S * 0.3, o], [-o, -S * 0.3], [S * 0.3, -o]][e.dir]; c.drawImage(icon(e.filter), rx - s2 / 2, ry - s2 / 2, s2, s2); }
        c.restore();
      }
      break;
    }
    // ---- Industrial Age ----
    case 'steel-furnace': {
      // plate steel where the stone furnace is brick: a riveted shell, a wide fire door, two stacks
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y, W, Hh, S * 0.85, S, '#a9b4bd', '#7b8791', '#75818b', '#3f474e', 0.14);
      rivets(c, x + S * 0.12, x + W - S * 0.12, b.fy + S * 0.07, 7, S); rivets(c, x + S * 0.12, x + W - S * 0.12, b.fy + b.H - S * 0.07, 7, S);
      c.fillStyle = '#c9973f'; c.fillRect(x + lw(S), b.fy - S * 0.06, W - lw(S) * 2, S * 0.07);
      firedoor(c, cx, b.fy + b.H * 0.2, S * 1.0, b.H * 0.6, S, live, t);
      c.fillStyle = '#5c6770'; rr(c, x + S * 0.2, b.ty + S * 0.16, W - S * 0.4, b.th - S * 0.32, S * 0.08); c.fill(); ink(c, S);
      for (const o of [-0.3, 0.3]) { cyl(c, cx + o * S, b.ty + b.th * 0.5, S * 0.17, S * 0.5, S, '#8b96a0', '#4a535b', '#1c1410'); if (live) glow(c, cx + o * S, b.ty + b.th * 0.5 - S * 0.5, S * 0.26, 0.45); }
      break;
    }
    case 'electric-drill': {
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y + S * 0.3, W, Hh - S * 0.3, S * 0.5, S, '#8996a0', '#63707a', '#5f6c76', '#363e45', 0.08);
      rivets(c, x + S * 0.15, x + W - S * 0.15, b.fy + b.H * 0.5, 9, S);
      c.fillStyle = '#3f9a92'; c.fillRect(x + lw(S), b.fy - S * 0.06, W - lw(S) * 2, S * 0.08);
      // the bore, and a steel mast with the turning screw
      const bx = cx - S * 0.4, byy = b.ty + b.th * 0.55, R = S * 0.72, hy = byy - S * 1.7;
      c.fillStyle = '#1b1512'; c.beginPath(); c.ellipse(bx, byy, R, R * 0.62, 0, 0, 7); c.fill(); ink(c, S);
      const legs = () => { c.beginPath(); c.moveTo(bx - R * 0.95, byy); c.lineTo(bx - S * 0.12, hy); c.moveTo(bx + R * 0.95, byy); c.lineTo(bx + S * 0.12, hy); c.moveTo(bx - R * 0.62, byy - S * 0.65); c.lineTo(bx + R * 0.62, byy - S * 0.65); c.moveTo(bx - R * 0.34, byy - S * 1.15); c.lineTo(bx + R * 0.34, byy - S * 1.15); c.stroke(); };
      c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = S * 0.2; legs(); c.strokeStyle = '#c5d2d8'; c.lineWidth = S * 0.11; legs();
      c.fillStyle = '#dfe5e9'; c.fillRect(bx - S * 0.09, hy, S * 0.18, byy - hy + S * 0.1); c.strokeStyle = INK; c.lineWidth = lw(S); c.strokeRect(bx - S * 0.09, hy, S * 0.18, byy - hy + S * 0.1);
      c.strokeStyle = '#6c757d'; c.lineWidth = S * 0.05; for (let i = 0; i < 8; i++) { const yy = hy + ((i / 8 + tt * 2.4) % 1) * (byy - hy); c.beginPath(); c.moveTo(bx - S * 0.09, yy); c.lineTo(bx + S * 0.09, yy + S * 0.08); c.stroke(); }
      c.fillStyle = '#3f9a92'; rr(c, bx - S * 0.24, hy - S * 0.12, S * 0.48, S * 0.24, S * 0.06); c.fill(); ink(c, S);
      // the motor house on the right: cooling fins, a lamp that is green while it mines
      const mx = x + W - S * 1.05, mb = box(c, mx, b.ty + b.th * 0.2, S * 0.9, b.th * 0.62, S * 0.34, S, '#3f9a92', '#2c7670', '#2f7d76', '#184541', 0.08);
      c.strokeStyle = 'rgba(20,40,38,.6)'; c.lineWidth = S * 0.045; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(mx + S * 0.18 * i, mb.fy + S * 0.05); c.lineTo(mx + S * 0.18 * i, mb.fy + mb.H - S * 0.05); c.stroke(); }
      c.fillStyle = live ? '#6fe08a' : '#e2b340'; c.beginPath(); c.arc(mx + S * 0.45, mb.ty + mb.th * 0.5, S * 0.1, 0, 7); c.fill(); ink(c, S); if (live) glow(c, mx + S * 0.45, mb.ty + mb.th * 0.5, S * 0.3, 0.5, '110,224,138');
      chute(c, e, px, py, S, '#566269'); break;
    }
    case 'storage-tank': {
      // an upright steel tank: the gauge on its front shows the fluid and how full it is
      const r = W * 0.46, by = y + Hh - r * 0.42 - S * 0.02, H = S * 1.45, n = e.fnet, col = n && n.fluid ? FLUIDS[n.fluid].col : null, lv = n && n.cap ? Math.min(1, n.amt / n.cap) : 0, cy = py + h / 2;
      c.fillStyle = 'rgba(10,14,8,.32)'; c.beginPath(); c.ellipse(cx + S * 0.25, by + S * 0.12, r, r * 0.45, 0, 0, 7); c.fill();
      c.fillStyle = '#c9973f'; for (const [ax, ay] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { rr(c, cx + ax * (w / 2 - S * 0.16) - S * 0.15, cy + ay * (h / 2 - S * 0.16) - S * 0.15, S * 0.3, S * 0.3, S * 0.05); c.fill(); ink(c, S); }
      cyl(c, cx, by, r, H, S, '#b7c1c9', '#6a757e', '#9aa6af');
      c.strokeStyle = 'rgba(42,32,25,.5)'; c.lineWidth = lw(S); for (const o of [0.33, 0.66]) { c.beginPath(); c.ellipse(cx, by - H * o, r, r * 0.42, 0, 0.02, Math.PI - 0.02); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = S * 0.09; c.beginPath(); c.moveTo(cx - r * 0.72, by - H + r * 0.3); c.lineTo(cx - r * 0.72, by + r * 0.22); c.stroke();
      c.fillStyle = '#7f8b95'; c.beginPath(); c.ellipse(cx, by - H, r * 0.36, r * 0.15, 0, 0, 7); c.fill(); ink(c, S);
      const gx = cx - S * 0.13, gy = by - H + r * 0.48, gh = H - S * 0.12;
      c.fillStyle = '#16222b'; rr(c, gx, gy, S * 0.26, gh, S * 0.08); c.fill(); ink(c, S);
      if (col && lv > 0.005) { const fh = (gh - S * 0.08) * lv; c.fillStyle = col; rr(c, gx + S * 0.05, gy + gh - S * 0.04 - fh, S * 0.16, fh, S * 0.04); c.fill(); }
      break;
    }
    case 'oil-well': {
      // a pumpjack: the beam nods on its post while the well draws, the crank turns beside the motor
      gshadow(c, x, y + S * 0.9, W, Hh - S * 0.9, S);
      const b = box(c, x, y + S * 1.0, W, Hh - S * 1.0, S * 0.24, S, '#5d554c', '#443d36', '#4a433c', '#2a2520', 0.06);
      const pvx = cx + S * 0.1, pvy = b.ty - S * 0.55, a = live ? Math.sin(t * 3) * 0.3 : -0.12, L = S * 1.15;
      const hxh = pvx - Math.cos(a) * L, hyh = pvy - Math.sin(a) * L, tx = pvx + Math.cos(a) * L * 0.8, ty = pvy + Math.sin(a) * L * 0.8, wy = b.ty + b.th * 0.55, wx = x + S * 0.45;
      // wellhead and the rod down into it
      cyl(c, wx, wy, S * 0.2, S * 0.3, S, '#8b96a0', '#4a535b', '#1c1410');
      c.strokeStyle = INK; c.lineWidth = S * 0.09; c.beginPath(); c.moveTo(hxh - S * 0.1, hyh + S * 0.1); c.lineTo(wx, wy - S * 0.3); c.stroke(); c.strokeStyle = '#dfe5e9'; c.lineWidth = S * 0.04; c.stroke();
      // motor house and crank
      const mb = box(c, x + W - S * 0.95, b.ty + S * 0.2, S * 0.8, b.th - S * 0.3, S * 0.4, S, '#b5442e', '#8a2f20', '#8d3122', '#551a11', 0.08);
      const kx = x + W - S * 1.15, ky = b.ty + b.th * 0.3, ka = live ? t * 3 : 0.6;
      c.strokeStyle = INK; c.lineWidth = S * 0.11; c.lineCap = 'round'; c.beginPath(); c.moveTo(tx, ty); c.lineTo(kx + Math.cos(ka) * S * 0.2, ky + Math.sin(ka) * S * 0.2); c.stroke(); c.strokeStyle = '#8b96a0'; c.lineWidth = S * 0.05; c.stroke();
      wheel(c, kx, ky, S * 0.3, ka, S, '#d2a24a', '#c9b48a');
      c.fillStyle = live ? '#6fe08a' : '#e2b340'; c.beginPath(); c.arc(x + W - S * 0.55, mb.ty + mb.th * 0.5, S * 0.08, 0, 7); c.fill(); ink(c, S);
      // post and beam with the horse head
      const post = () => { c.beginPath(); c.moveTo(pvx - S * 0.45, b.ty + b.th * 0.75); c.lineTo(pvx, pvy); c.lineTo(pvx + S * 0.45, b.ty + b.th * 0.75); c.moveTo(pvx - S * 0.25, b.ty + b.th * 0.3); c.lineTo(pvx + S * 0.25, b.ty + b.th * 0.3); c.stroke(); };
      c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = S * 0.2; post(); c.strokeStyle = '#8b96a0'; c.lineWidth = S * 0.11; post();
      c.save(); c.translate(pvx, pvy); c.rotate(a);
      c.fillStyle = lg(c, 0, -S * 0.13, 0, S * 0.13, '#e0b45c', '#a8783e'); rr(c, -L, -S * 0.13, L * 1.85, S * 0.26, S * 0.06); c.fill(); ink(c, S);
      c.fillStyle = '#2f363c'; c.beginPath(); c.moveTo(-L - S * 0.02, -S * 0.3); c.quadraticCurveTo(-L - S * 0.4, 0, -L - S * 0.02, S * 0.36); c.lineTo(-L + S * 0.16, S * 0.13); c.lineTo(-L + S * 0.16, -S * 0.13); c.closePath(); c.fill(); ink(c, S);
      c.fillStyle = '#2f363c'; rr(c, L * 0.62, -S * 0.2, S * 0.3, S * 0.4, S * 0.05); c.fill(); ink(c, S);
      c.restore();
      c.fillStyle = '#d2a24a'; c.beginPath(); c.arc(pvx, pvy, S * 0.1, 0, 7); c.fill(); ink(c, S);
      break;
    }
    case 'distiller': {
      // a small refinery: a tall column, a second column, a squat drum, and a flare that burns while it runs
      gshadow(c, x, y + S * 0.6, W, Hh - S * 0.6, S);
      const b = box(c, x, y + S * 0.7, W, Hh - S * 0.7, S * 0.45, S, '#7d858d', '#5a626a', '#575f67', '#31373d', 0.06);
      rivets(c, x + S * 0.15, x + W - S * 0.15, b.fy + b.H * 0.5, 12, S);
      const band = (tx, by, r, H, n) => { c.strokeStyle = 'rgba(42,32,25,.55)'; c.lineWidth = lw(S); for (let i = 1; i <= n; i++) { c.beginPath(); c.ellipse(tx, by - H * i / (n + 1), r, r * 0.42, 0, 0.02, Math.PI - 0.02); c.stroke(); } c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = r * 0.16; c.beginPath(); c.moveTo(tx - r * 0.62, by - H + r * 0.34); c.lineTo(tx - r * 0.62, by + r * 0.2); c.stroke(); };
      const t1x = x + W * 0.27, t1y = b.ty + b.th * 0.5, t2x = x + W * 0.62, t2y = b.ty + b.th * 0.42, fx = x + W * 0.88, fy = b.ty + b.th * 0.62;
      // flare stack at the back right
      cyl(c, fx, fy, S * 0.13, S * 1.9, S, '#6b6f73', '#3c4044', '#1c1410');
      if (live) { const f = 0.85 + Math.sin(t * 13) * 0.1 + Math.sin(t * 29) * 0.06; c.fillStyle = '#ffd27a'; c.beginPath(); c.moveTo(fx - S * 0.12, fy - S * 1.9); c.quadraticCurveTo(fx - S * 0.2 * f, fy - S * 2.2, fx + S * 0.03, fy - S * (2.25 + 0.3 * f)); c.quadraticCurveTo(fx + S * 0.2, fy - S * 2.15, fx + S * 0.12, fy - S * 1.9); c.closePath(); c.fill(); glow(c, fx, fy - S * 2.05, S * 0.9 * f, 0.7); }
      // second column, then the pipe across, then the tall column in front of it
      cyl(c, t2x, t2y, S * 0.44, S * 1.35, S, '#c3ccd3', '#69747d', '#a3adb6'); band(t2x, t2y, S * 0.44, S * 1.35, 2);
      c.lineCap = 'butt'; c.strokeStyle = INK; c.lineWidth = S * 0.2; c.beginPath(); c.moveTo(t1x + S * 0.3, t1y - S * 1.5); c.lineTo(t2x - S * 0.2, t1y - S * 1.5); c.stroke(); c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.11; c.stroke();
      cyl(c, t1x, t1y, S * 0.56, S * 2.0, S, '#d3dbe1', '#737e88', '#b3bdc5'); band(t1x, t1y, S * 0.56, S * 2.0, 4);
      c.fillStyle = '#c9973f'; c.beginPath(); c.ellipse(t1x, t1y - S * 2.0, S * 0.22, S * 0.09, 0, 0, 7); c.fill(); ink(c, S);
      // the squat drum in front, with its fire port
      const dx = x + W * 0.6, dy = b.ty + b.th * 0.88;
      cyl(c, dx, dy, S * 0.62, S * 0.6, S, '#9aa6af', '#525c65', '#7f8b95');
      c.fillStyle = '#1c1410'; rr(c, dx - S * 0.2, dy - S * 0.28, S * 0.4, S * 0.26, S * 0.08); c.fill(); ink(c, S);
      if (live) { c.fillStyle = lg(c, 0, dy - S * 0.26, 0, dy - S * 0.04, '#ffd27a', '#e2571c'); rr(c, dx - S * 0.15, dy - S * 0.24, S * 0.3, S * 0.18, S * 0.05); c.fill(); glow(c, dx, dy - S * 0.15, S * 0.5, 0.6); }
      if (e.recipe && !e.icon) { const ic = icon(recipeIcon(RECIPE[e.recipe])), s2 = S * 0.8; c.drawImage(ic, px + w - s2 - S * 0.1, py + h - s2 - S * 0.1, s2, s2); }
      break;
    }
    case 'reactor-vat': {
      // a glass-banded vat on a green frame: the band shows what it is making, and bubbles while it works
      gshadow(c, x, y + S * 0.5, W, Hh - S * 0.5, S);
      const b = box(c, x, y + S * 0.6, W, Hh - S * 0.6, S * 0.45, S, '#8aa39b', '#627a72', '#5f7770', '#34443f', 0.08);
      rivets(c, x + S * 0.15, x + W - S * 0.15, b.fy + b.H * 0.5, 8, S);
      const vx = cx - S * 0.15, vy = b.ty + b.th * 0.7, r = S * 0.95, H = S * 1.1;
      const rc = e.recipe && RECIPE[e.recipe], fl = rc && (Object.keys(rc.fout || {})[0] || Object.keys(rc.fin || {})[0]), col = fl ? FLUIDS[fl].col : '#5a6a66';
      cyl(c, vx, vy, r, H, S, '#e3eae7', '#8d9a96', '#c5cfcb');
      // the glass band
      c.fillStyle = '#16222b'; c.beginPath(); c.ellipse(vx, vy - H * 0.22, r * 0.86, r * 0.36, 0, 0, Math.PI); c.lineTo(vx - r * 0.86, vy - H * 0.72); c.ellipse(vx, vy - H * 0.72, r * 0.86, r * 0.36, 0, Math.PI, 0, true); c.closePath(); c.fill(); ink(c, S);
      c.fillStyle = col; c.globalAlpha = live || e.icon ? 0.95 : 0.55; c.beginPath(); c.ellipse(vx, vy - H * 0.25, r * 0.78, r * 0.32, 0, 0, Math.PI); c.lineTo(vx - r * 0.78, vy - H * 0.55); c.ellipse(vx, vy - H * 0.55, r * 0.78, r * 0.32, 0, Math.PI, 0, true); c.closePath(); c.fill(); c.globalAlpha = 1;
      if (live) { c.fillStyle = 'rgba(255,255,255,.6)'; for (let k = 0; k < 4; k++) { const ph = (t * 1.5 + k / 4) % 1; c.beginPath(); c.arc(vx + Math.sin(k * 2.1) * r * 0.5, vy - H * 0.1 - ph * H * 0.4, S * 0.05, 0, 7); c.fill(); } }
      // stirrer motor on the lid, and a feed pipe to a small header tank
      c.fillStyle = '#3f9a92'; rr(c, vx - S * 0.22, vy - H - S * 0.3, S * 0.44, S * 0.34, S * 0.06); c.fill(); ink(c, S);
      c.fillStyle = live ? '#6fe08a' : '#e2b340'; c.beginPath(); c.arc(vx, vy - H - S * 0.13, S * 0.07, 0, 7); c.fill(); ink(c, S);
      cyl(c, x + W - S * 0.45, b.ty + b.th * 0.45, S * 0.26, S * 0.75, S, '#c9973f', '#8a6226', '#a8783e');
      if (e.recipe && !e.icon) { const ic = icon(recipeIcon(RECIPE[e.recipe])), s2 = S * 0.8; c.drawImage(ic, px + w - s2 - S * 0.1, py + h - s2 - S * 0.1, s2, s2); }
      break;
    }
    case 'train-stop': {
      // a station post: the red board carries the stop's number
      const cy = py + h / 2, foot = cy + S * 0.34, top = py - S * 0.2;
      c.strokeStyle = 'rgba(10,14,8,.3)'; c.lineWidth = S * 0.12; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx, foot); c.lineTo(cx + S * 0.7, foot + S * 0.3); c.stroke();
      c.strokeStyle = INK; c.lineWidth = S * 0.17; c.beginPath(); c.moveTo(cx, foot); c.lineTo(cx, top + S * 0.2); c.stroke(); c.strokeStyle = '#6d7882'; c.lineWidth = S * 0.09; c.stroke();
      c.fillStyle = lg(c, 0, top, 0, top + S * 0.46, '#d2584a', '#9a362b'); rr(c, cx - S * 0.38, top, S * 0.76, S * 0.46, S * 0.08); c.fill(); ink(c, S);
      c.fillStyle = '#f3e6c8'; c.font = `bold ${Math.max(6, S * 0.3)}px Barlow, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e.icon ? 'S' : String(stopNum(e)), cx, top + S * 0.24);
      break;
    }
    // ---- Computer Age: cream enamel casings, green screens, small blinking lamps ----
    case 'fabricator': {
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y + S * 0.2, W, Hh - S * 0.2, S * 0.75, S, '#efe8d6', '#cfc6ae', '#d8cfb8', '#8f866f', 0.14);
      c.fillStyle = '#c0463a'; c.fillRect(x + lw(S), b.fy - S * 0.06, W - lw(S) * 2, S * 0.08);
      // front: a green screen that scrolls while it works, a row of lamps, a tape reel
      const sx = x + S * 0.25, sy = b.fy + b.H * 0.2, sw = S * 1.25, sh = b.H * 0.62;
      c.fillStyle = '#0d1f14'; rr(c, sx, sy, sw, sh, S * 0.08); c.fill(); ink(c, S);
      c.strokeStyle = live || e.icon ? '#7dff96' : '#2f6b40'; c.lineWidth = Math.max(1, S * 0.035); for (let i = 0; i < 3; i++) { const ly = sy + sh * (0.25 + i * 0.25), ln = sw * (0.35 + 0.5 * Math.abs(Math.sin(i * 2.3 + Math.floor(tt * 3)))); c.beginPath(); c.moveTo(sx + S * 0.1, ly); c.lineTo(sx + S * 0.1 + ln * 0.8, ly); c.stroke(); }
      if (live) glow(c, sx + sw / 2, sy + sh / 2, S * 0.8, 0.22, '125,255,150');
      for (let i = 0; i < 4; i++) { const on = live && Math.sin(tt * 6 + i * 1.7) > 0; c.fillStyle = on ? ['#ffd36a', '#7dff96', '#8ff3ff', '#ff8a6a'][i] : '#4a4538'; c.beginPath(); c.arc(x + W - S * 0.95 + i * S * 0.2, b.fy + b.H * 0.3, S * 0.055, 0, 7); c.fill(); }
      for (const o of [0, 0.42]) { const rx2 = x + W - S * 0.85 + o * S, ry2 = b.fy + b.H * 0.66; c.fillStyle = '#2f363c'; c.beginPath(); c.arc(rx2, ry2, S * 0.15, 0, 7); c.fill(); ink(c, S); c.strokeStyle = '#c9cfd4'; c.lineWidth = S * 0.03; c.beginPath(); c.moveTo(rx2, ry2); c.lineTo(rx2 + Math.cos(tt * 4 + o) * S * 0.12, ry2 + Math.sin(tt * 4 + o) * S * 0.12); c.stroke(); }
      // roof: a work plate and a jointed arm that sweeps over it
      c.fillStyle = '#39424a'; rr(c, x + S * 0.3, b.ty + S * 0.25, W - S * 0.6, b.th - S * 0.5, S * 0.1); c.fill(); ink(c, S);
      c.fillStyle = '#d2a24a'; rr(c, cx - S * 0.3, b.ty + b.th * 0.55, S * 0.6, S * 0.36, S * 0.04); c.fill(); ink(c, S);
      const a1 = -0.9 + Math.sin(tt * 2.2) * 0.5, jx = cx + S * 0.7 + Math.cos(Math.PI + a1) * S * 0.6, jy = b.ty + b.th * 0.4 + Math.sin(Math.PI + a1) * S * 0.3, hx2 = jx - S * 0.35, hy2 = jy + S * 0.28 + Math.sin(tt * 4.4) * S * 0.06;
      const arm = (wd, col) => { c.strokeStyle = col; c.lineWidth = S * wd; c.beginPath(); c.moveTo(cx + S * 0.7, b.ty + b.th * 0.4); c.lineTo(jx, jy); c.lineTo(hx2, hy2); c.stroke(); };
      c.lineCap = 'round'; c.lineJoin = 'round'; arm(0.2, INK); arm(0.11, '#e8dfc8');
      c.fillStyle = '#c0463a'; c.beginPath(); c.arc(cx + S * 0.7, b.ty + b.th * 0.4, S * 0.14, 0, 7); c.fill(); ink(c, S); c.fillStyle = '#2f363c'; c.beginPath(); c.arc(jx, jy, S * 0.08, 0, 7); c.fill();
      if (live && Math.sin(tt * 4.4) > 0.6) glow(c, hx2, hy2, S * 0.3, 0.6, '143,243,255');
      break;
    }
    case 'electric-furnace': {
      // no fire: heating bars glow behind a window, three insulators take the power in on the roof
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y + S * 0.2, W, Hh - S * 0.2, S * 0.85, S, '#5f6a73', '#434c54', '#4a535b', '#262c31', 0.12);
      c.fillStyle = '#e8dfc8'; c.fillRect(x + lw(S), b.fy - S * 0.06, W - lw(S) * 2, S * 0.08);
      const wx = cx - S * 0.85, wy = b.fy + b.H * 0.2, ww = S * 1.7, wh = b.H * 0.6;
      c.fillStyle = '#1c1410'; rr(c, wx, wy, ww, wh, S * 0.1); c.fill(); ink(c, S);
      for (let i = 0; i < 5; i++) { const bx2 = wx + ww * (0.14 + i * 0.18), f = live ? 0.8 + Math.sin(t * 9 + i) * 0.2 : 0; c.fillStyle = live ? `rgb(255,${Math.round(150 + 70 * f)},${Math.round(60 + 40 * f)})` : '#4a3a30'; rr(c, bx2 - S * 0.045, wy + wh * 0.15, S * 0.09, wh * 0.7, S * 0.04); c.fill(); }
      if (live) glow(c, cx, wy + wh * 0.5, S * 1.3, 0.7);
      rivets(c, x + S * 0.14, x + W - S * 0.14, b.fy + b.H - S * 0.08, 9, S);
      c.fillStyle = '#2f363c'; rr(c, x + S * 0.3, b.ty + S * 0.25, W - S * 0.6, b.th - S * 0.5, S * 0.08); c.fill(); ink(c, S);
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = S * 0.05; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(x + S * 0.45, b.ty + S * 0.25 + (b.th - S * 0.5) * i / 6); c.lineTo(x + W - S * 1.2, b.ty + S * 0.25 + (b.th - S * 0.5) * i / 6); c.stroke(); }
      for (let i = 0; i < 3; i++) { const ix = x + W - S * 0.75, iy = b.ty + b.th * (0.36 + i * 0.22); cyl(c, ix, iy, S * 0.14, S * 0.34, S, '#f1ead8', '#b5ab94', '#d2a24a'); }
      c.fillStyle = live ? '#6fe08a' : '#e2b340'; c.beginPath(); c.arc(x + S * 0.22, b.ty + S * 0.18, S * 0.08, 0, 7); c.fill(); ink(c, S);
      break;
    }
    case 'booster-tower': {
      // a short mast: the emitter on top pulses blue while its chips are lending speed
      gshadow(c, x + S * 0.1, y + S * 0.6, W - S * 0.2, Hh - S * 0.6, S);
      const b = box(c, x + S * 0.12, y + S * 0.75, W - S * 0.24, Hh - S * 0.78, S * 0.4, S, '#efe8d6', '#cfc6ae', '#d8cfb8', '#8f866f', 0.12);
      for (let i = 0; i < 2; i++) { c.fillStyle = e.inv && Object.keys(e.inv).length > i ? '#7dff96' : '#4a4538'; rr(c, cx - S * 0.3 + i * S * 0.36, b.fy + b.H * 0.3, S * 0.24, b.H * 0.4, S * 0.03); c.fill(); ink(c, S); }
      const fy2 = b.ty + b.th * 0.6, ty2 = fy2 - S * 1.35;
      const mast = () => { c.beginPath(); c.moveTo(cx - S * 0.42, fy2); c.lineTo(cx - S * 0.1, ty2); c.moveTo(cx + S * 0.42, fy2); c.lineTo(cx + S * 0.1, ty2); for (const o of [0.3, 0.62]) { const yy = fy2 + (ty2 - fy2) * o, hw = S * (0.42 - 0.32 * o); c.moveTo(cx - hw, yy); c.lineTo(cx + hw, yy); } c.stroke(); };
      c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = S * 0.17; mast(); c.strokeStyle = '#c9cfd4'; c.lineWidth = S * 0.09; mast();
      const on = live || e.working, pul = on ? 0.6 + Math.sin(t * 4) * 0.4 : 0;
      if (on) for (let k = 0; k < 2; k++) { const ph = (t * 0.7 + k / 2) % 1; c.strokeStyle = `rgba(143,220,255,${0.6 * (1 - ph)})`; c.lineWidth = Math.max(1, S * 0.04); c.beginPath(); c.ellipse(cx, ty2, S * (0.25 + ph * 0.6), S * (0.12 + ph * 0.28), 0, 0, 7); c.stroke(); }
      c.fillStyle = on ? lg(c, 0, ty2 - S * 0.2, 0, ty2 + S * 0.2, '#e6fbff', '#58b8e8') : lg(c, 0, ty2 - S * 0.2, 0, ty2 + S * 0.2, '#aab4bb', '#5d666e'); c.beginPath(); c.arc(cx, ty2, S * 0.2, 0, 7); c.fill(); ink(c, S);
      if (on) glow(c, cx, ty2, S * (0.7 + pul * 0.3), 0.5, '143,220,255');
      break;
    }
    case 'drone-dock': {
      // a landing deck with four charging posts; the lamp is green when a drone is home
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.35, W, Hh - S * 0.35, S * 0.4, S, '#9aa593', '#6f7a69', '#6b7665', '#3a4236', 0.1);
      rivets(c, x + S * 0.15, x + W - S * 0.15, b.fy + b.H * 0.5, 12, S);
      const px2 = cx, py2 = b.ty + b.th * 0.5, home = e.icon || (e.inv && e.inv.drone);
      c.fillStyle = '#2f363c'; c.beginPath(); c.ellipse(px2, py2, W * 0.34, b.th * 0.36, 0, 0, 7); c.fill(); ink(c, S);
      c.strokeStyle = '#e2b340'; c.lineWidth = S * 0.08; c.beginPath(); c.ellipse(px2, py2, W * 0.27, b.th * 0.28, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(px2 - S * 0.45, py2); c.lineTo(px2 + S * 0.45, py2); c.moveTo(px2, py2 - S * 0.4); c.lineTo(px2, py2 + S * 0.4); c.stroke();
      for (const [ox2, oy2] of [[0.1, 0.16], [0.9, 0.16], [0.1, 0.86], [0.9, 0.86]]) { const qx = x + W * ox2, qy = b.ty + b.th * oy2; cyl(c, qx, qy, S * 0.13, S * 0.45, S, '#efe8d6', '#a8a08a', '#d8cfb8'); const bl = Math.sin(time * 3 + ox2 * 5 + oy2 * 3) > 0; c.fillStyle = bl ? '#8ff3ff' : '#2a4a55'; c.beginPath(); c.arc(qx, qy - S * 0.47, S * 0.06, 0, 7); c.fill(); }
      if (home) { // the drone at rest: four rotors on a small body
        const dy2 = py2 - S * 0.12; c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(px2 + S * 0.06, py2 + S * 0.08, S * 0.4, S * 0.2, 0, 0, 7); c.fill();
        c.strokeStyle = INK; c.lineWidth = S * 0.1; c.beginPath(); c.moveTo(px2 - S * 0.36, dy2 - S * 0.2); c.lineTo(px2 + S * 0.36, dy2 + S * 0.2); c.moveTo(px2 + S * 0.36, dy2 - S * 0.2); c.lineTo(px2 - S * 0.36, dy2 + S * 0.2); c.stroke(); c.strokeStyle = '#c9cfd4'; c.lineWidth = S * 0.05; c.stroke();
        for (const [qx, qy] of [[-0.36, -0.2], [0.36, -0.2], [-0.36, 0.2], [0.36, 0.2]]) { c.fillStyle = 'rgba(220,235,240,.75)'; c.beginPath(); c.ellipse(px2 + qx * S, dy2 + qy * S, S * 0.16, S * 0.08, 0, 0, 7); c.fill(); ink(c, S); }
        c.fillStyle = '#e2b340'; rr(c, px2 - S * 0.16, dy2 - S * 0.12, S * 0.32, S * 0.24, S * 0.07); c.fill(); ink(c, S);
      }
      c.fillStyle = home ? '#6fcf6a' : '#c0392b'; c.beginPath(); c.arc(x + W - S * 0.3, b.fy + b.H * 0.5, S * 0.1, 0, 7); c.fill(); ink(c, S);
      break;
    }
    case 'solar-panel': {
      // a tilted array on a frame: nine blue cells, a glint that tells you the sun is on it
      gshadow(c, x, y + S * 0.5, W, Hh - S * 0.5, S);
      const b = box(c, x, y + S * 0.5, W, Hh - S * 0.5, S * 0.5, S, '#22303f', '#141d28', '#4a535b', '#262c31', 0.05);
      for (const o of [0.2, 0.5, 0.8]) { c.fillStyle = '#8b96a0'; c.fillRect(x + W * o - S * 0.05, b.fy + S * 0.04, S * 0.1, b.H - S * 0.06); }
      const gx = x + S * 0.1, gy = b.ty + S * 0.1, gw = W - S * 0.2, gh = b.th - S * 0.2, sun = e.icon ? 1 : sunlight();
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const qx = gx + gw * i / 3, qy = gy + gh * j / 3; c.fillStyle = lg(c, qx, qy, qx + gw / 3, qy + gh / 3, '#4f86cc', '#17305a'); c.fillRect(qx + S * 0.03, qy + S * 0.03, gw / 3 - S * 0.06, gh / 3 - S * 0.06);
        c.strokeStyle = 'rgba(170,205,255,.28)'; c.lineWidth = 1; c.beginPath(); c.moveTo(qx + gw / 6, qy + S * 0.03); c.lineTo(qx + gw / 6, qy + gh / 3 - S * 0.03); c.moveTo(qx + S * 0.03, qy + gh / 6); c.lineTo(qx + gw / 3 - S * 0.03, qy + gh / 6); c.stroke(); }
      c.fillStyle = `rgba(255,255,255,${0.06 + 0.16 * sun})`; c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + gw * 0.55, gy); c.lineTo(gx, gy + gh * 0.55); c.closePath(); c.fill();
      break;
    }
    // ---- Space Age: white ceramic, hazard stripes, lattice gantries ----
    case 'landing-pad': {
      gshadow(c, x, y + S * 0.2, W, Hh - S * 0.2, S);
      const b = box(c, x, y + S * 0.22, W, Hh - S * 0.22, S * 0.26, S, '#8d9398', '#6a7075', '#5c6166', '#33373a', 0.08);
      for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#2a2724' : '#e0b43a'; c.fillRect(x + lw(S) + (W - lw(S) * 2) * i / 9, b.fy + b.H * 0.35, (W - lw(S) * 2) / 9, b.H * 0.4); }
      const py2 = b.ty + b.th * 0.5;
      c.fillStyle = '#4a4f54'; c.beginPath(); c.arc(cx, py2, W * 0.4, 0, 7); c.fill(); ink(c, S);
      c.strokeStyle = '#e0b43a'; c.lineWidth = S * 0.12; c.beginPath(); c.arc(cx, py2, W * 0.31, 0, 7); c.stroke();
      c.fillStyle = '#f3e6c8'; c.font = `bold ${S * 0.9}px Barlow, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', cx, py2 + S * 0.04);
      for (const [ox2, oy2] of [[0.08, 0.1], [0.92, 0.1], [0.08, 0.9], [0.92, 0.9]]) { const bl = e.icon || Math.sin(time * 3 + ox2 * 4 + oy2 * 2) > 0, lx = x + W * ox2, ly = b.ty + b.th * oy2; c.fillStyle = bl ? '#ff8a6a' : '#4a2a22'; c.beginPath(); c.arc(lx, ly, S * 0.08, 0, 7); c.fill(); ink(c, S); if (bl && !e.icon) glow(c, lx, ly, S * 0.25, 0.4, '255,138,106'); }
      break;
    }
    case 'rocket-silo': {
      // a concrete apron around the shaft; the rocket stands in it and grows as its parts are built, a gantry beside it
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.35, W, Hh - S * 0.35, S * 0.45, S, '#c9c6bd', '#9a978e', '#8d8a82', '#55534d', 0.08);
      for (let i = 0; i < 15; i++) { c.fillStyle = i % 2 ? '#2a2724' : '#e0b43a'; c.fillRect(x + lw(S) + (W - lw(S) * 2) * i / 15, b.fy + b.H * 0.55, (W - lw(S) * 2) / 15, b.H * 0.3); }
      const cy2 = b.ty + b.th * 0.52, R = S * 1.7, F = G.flight; e.launching = !e.icon && !!F && F.kind === 'colony' && F.t < FLIGHT.up && G.planet.id === F.from && F.x === e.x + e.w / 2 && F.y === e.y + e.h / 2;
      for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#2a2724' : '#e0b43a'; c.beginPath(); c.moveTo(cx, cy2); c.arc(cx, cy2, R, i / 16 * 6.283, (i + 1) / 16 * 6.283); c.closePath(); c.fill(); }
      c.beginPath(); c.arc(cx, cy2, R, 0, 7); ink(c, S);
      c.fillStyle = '#141210'; c.beginPath(); c.arc(cx, cy2, R * 0.82, 0, 7); c.fill(); ink(c, S);
      const ready = e.parts >= partsNeeded(), open = ready || e.launching ? 1 : 0, gap = R * 0.82 * (open ? 0.75 : e.parts > 0 ? 0.36 : 0);
      c.fillStyle = '#6f6c66'; c.save(); c.beginPath(); c.arc(cx, cy2, R * 0.82, 0, 7); c.clip(); c.fillRect(cx - R - gap, cy2 - R, R, R * 2); c.fillRect(cx + gap, cy2 - R, R, R * 2);
      c.strokeStyle = INK; c.lineWidth = lw(S); c.beginPath(); c.moveTo(cx - gap, cy2 - R); c.lineTo(cx - gap, cy2 + R); c.moveTo(cx + gap, cy2 - R); c.lineTo(cx + gap, cy2 + R); c.stroke(); c.restore();
      // gantry at the back right
      const gx = x + W - S * 0.75, gy = b.ty + b.th * 0.3, gt = gy - S * 3.3;
      const lat = () => { c.beginPath(); c.moveTo(gx - S * 0.22, gy); c.lineTo(gx - S * 0.22, gt); c.moveTo(gx + S * 0.22, gy); c.lineTo(gx + S * 0.22, gt); for (let i = 0; i < 6; i++) { const y0 = gy + (gt - gy) * i / 6, y1 = gy + (gt - gy) * (i + 1) / 6; c.moveTo(gx - S * 0.22, y0); c.lineTo(gx + S * 0.22, y1); c.moveTo(gx - S * 0.22, y1); c.lineTo(gx + S * 0.22, y1); } c.stroke(); };
      c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = S * 0.15; lat(); c.strokeStyle = '#c0463a'; c.lineWidth = S * 0.07; lat();
      const bl = e.icon || Math.sin(time * 4) > 0; c.fillStyle = bl ? '#ff5a4a' : '#4a2a22'; c.beginPath(); c.arc(gx, gt - S * 0.08, S * 0.09, 0, 7); c.fill(); ink(c, S); if (bl && !e.icon) glow(c, gx, gt - S * 0.08, S * 0.35, 0.5, '255,90,74');
      // the rocket
      if (e.parts > 0 && !e.launching) { const k = e.icon ? 1 : Math.min(1, e.parts / partsNeeded()), rw = S * 0.5, Hr = S * (0.8 + 2.4 * k), by = cy2 + S * 0.25, top = by - Hr;
        c.strokeStyle = INK; c.lineWidth = S * 0.12; c.beginPath(); c.moveTo(gx - S * 0.22, top + S * 0.5); c.lineTo(cx + rw, top + S * 0.5); c.stroke(); c.strokeStyle = '#c0463a'; c.lineWidth = S * 0.06; c.stroke();
        for (const sgn of [-1, 1]) { c.fillStyle = '#c0463a'; c.beginPath(); c.moveTo(cx + sgn * rw, by - S * 0.6); c.lineTo(cx + sgn * (rw + S * 0.4), by + S * 0.1); c.lineTo(cx + sgn * rw, by - S * 0.05); c.closePath(); c.fill(); ink(c, S); }
        cyl(c, cx, by, rw, Hr, S, '#f4f1ea', '#aaa69c', '#f4f1ea');
        if (k > 0.6) { c.fillStyle = lg(c, cx - rw, 0, cx + rw, 0, '#e0563f', '#8a2f20'); c.beginPath(); c.moveTo(cx - rw, top + S * 0.02); c.quadraticCurveTo(cx - rw * 0.9, top - S * 0.75, cx, top - S * 1.0); c.quadraticCurveTo(cx + rw * 0.9, top - S * 0.75, cx + rw, top + S * 0.02); c.closePath(); c.fill(); ink(c, S); }
        c.fillStyle = '#2a2724'; c.fillRect(cx - rw + lw(S) / 2, by - Hr * 0.45, rw * 2 - lw(S), S * 0.12);
        if (Hr > S * 1.6) { c.fillStyle = '#7fb5c9'; c.beginPath(); c.arc(cx, top + S * 0.45, S * 0.15, 0, 7); c.fill(); ink(c, S); } }
      if (live) { c.fillStyle = `rgba(255,190,80,${0.5 + 0.4 * Math.sin(t * 8)})`; c.beginPath(); c.arc(x + S * 0.35, b.ty + S * 0.35, S * 0.12, 0, 7); c.fill(); ink(c, S); }
      break;
    }
    case 'colony-hub': {
      // a lander that stays: legs, a white hull with lit windows, the reactor glowing under the dome
      const cy = py + h / 2, by = cy + S * 0.75, r = S * 1.12, H = S * 0.6;
      c.fillStyle = 'rgba(10,14,8,.32)'; c.beginPath(); c.ellipse(cx + S * 0.2, by + S * 0.2, r * 1.05, r * 0.5, 0, 0, 7); c.fill();
      c.lineCap = 'round'; for (const sgn of [-1, 1]) { const fx2 = cx + sgn * S * 1.3, fy2 = by + S * 0.38; c.strokeStyle = INK; c.lineWidth = S * 0.16; c.beginPath(); c.moveTo(cx + sgn * r * 0.7, by - H * 0.3); c.lineTo(fx2, fy2); c.stroke(); c.strokeStyle = '#8b96a0'; c.lineWidth = S * 0.08; c.stroke(); c.fillStyle = '#2d3036'; c.beginPath(); c.ellipse(fx2, fy2, S * 0.17, S * 0.08, 0, 0, 7); c.fill(); ink(c, S); }
      cyl(c, cx, by, r, H, S, '#f4f1ea', '#a8a498', '#f4f1ea');
      c.fillStyle = lg(c, cx - r, by - H - r, cx + r, by - H, '#ffffff', '#b9b5a8'); c.beginPath(); c.moveTo(cx - r, by - H); c.bezierCurveTo(cx - r, by - H - r * 1.15, cx + r, by - H - r * 1.15, cx + r, by - H); c.ellipse(cx, by - H, r, r * 0.42, 0, 0, Math.PI); c.closePath(); c.fill(); ink(c, S);
      c.fillStyle = '#c0463a'; c.beginPath(); c.ellipse(cx, by - H * 0.9, r, r * 0.42, 0, 0.12, Math.PI - 0.12); c.lineTo(cx - r * 0.99, by - H * 0.9 - S * 0.09); c.ellipse(cx, by - H * 0.9 - S * 0.09, r, r * 0.42, 0, Math.PI - 0.12, 0.12, true); c.closePath(); c.fill();
      const pu = e.icon ? 0.8 : 0.5 + 0.5 * Math.sin(t * 4);
      for (const o of [-0.55, 0, 0.55]) { const wx2 = cx + o * r, wy2 = by - H * 0.32 + (1 - o * o) * r * 0.3; c.fillStyle = `rgb(${Math.round(120 + 80 * pu)},${Math.round(210 + 30 * pu)},255)`; rr(c, wx2 - S * 0.13, wy2 - S * 0.12, S * 0.26, S * 0.22, S * 0.07); c.fill(); ink(c, S); }
      if (!e.icon) glow(c, cx, by - H * 0.2, S * 1.0, 0.25 + pu * 0.2, '160,225,255');
      c.fillStyle = '#ffe08a'; const mx = cx - S * 0.05, my = by - H - r * 0.42; c.beginPath(); c.moveTo(mx + S * 0.08, my - S * 0.3); c.lineTo(mx - S * 0.16, my + S * 0.04); c.lineTo(mx, my + S * 0.04); c.lineTo(mx - S * 0.08, my + S * 0.3); c.lineTo(mx + S * 0.16, my - S * 0.04); c.lineTo(mx, my - S * 0.04); c.closePath(); c.fill(); ink(c, S);
      const ax = cx + r * 0.55, ay = by - H - r * 0.62; c.strokeStyle = INK; c.lineWidth = S * 0.08; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + S * 0.1, ay - S * 0.6); c.stroke(); c.strokeStyle = '#c9cfd4'; c.lineWidth = S * 0.035; c.stroke();
      const bl = e.icon ? 1 : (Math.sin(t * 3) > 0 ? 1 : 0.25); c.fillStyle = `rgba(120,255,160,${bl})`; c.beginPath(); c.arc(ax + S * 0.1, ay - S * 0.62, S * 0.08, 0, 7); c.fill(); ink(c, S);
      break;
    }
    case 'beam-receiver': case 'hole-tap': {
      // a dish on a pedestal; the feed glows and a beam stands on it while power arrives
      const tap = e.type === 'hole-tap', cy = py + h / 2;
      gshadow(c, x + S * 0.2, y + S * 1.2, W - S * 0.4, Hh - S * 1.2, S);
      const b = box(c, x + S * 0.3, y + S * 1.5, W - S * 0.6, Hh - S * 1.5, S * 0.4, S, '#5f6a73', '#434c54', '#4a535b', '#262c31', 0.1);
      const dcx = cx, dcy = cy - S * 0.35, rx2 = w * 0.44, ry2 = h * 0.3;
      c.strokeStyle = INK; c.lineWidth = S * 0.3; c.lineCap = 'butt'; c.beginPath(); c.moveTo(cx, b.ty + b.th * 0.5); c.lineTo(cx, dcy + ry2 * 0.6); c.stroke(); c.strokeStyle = '#8b96a0'; c.lineWidth = S * 0.2; c.stroke();
      c.fillStyle = tap ? '#4a2f7a' : '#8a6226'; c.beginPath(); c.ellipse(dcx, dcy + S * 0.14, rx2, ry2, 0, 0, 7); c.fill(); ink(c, S);
      c.fillStyle = tap ? lg(c, px, py, px + w, py + h, '#d9c0ff', '#7a50c0') : lg(c, px, py, px + w, py + h, '#f8e09a', '#c9973f'); c.beginPath(); c.ellipse(dcx, dcy, rx2, ry2, 0, 0, 7); c.fill(); ink(c, S);
      c.strokeStyle = 'rgba(42,32,25,.35)'; c.lineWidth = lw(S); for (const f of [0.66, 0.33]) { c.beginPath(); c.ellipse(dcx, dcy + ry2 * 0.08 * (1 - f), rx2 * f, ry2 * f, 0, 0, 7); c.stroke(); }
      const fx2 = dcx, fy2 = dcy - S * 0.75; c.strokeStyle = INK; c.lineWidth = S * 0.09; c.lineCap = 'round'; c.beginPath(); for (const a of [-0.7, 0, 0.7]) { c.moveTo(dcx + Math.sin(a) * rx2 * 0.8, dcy + Math.cos(a) * ry2 * 0.3); c.lineTo(fx2, fy2); } c.stroke(); c.strokeStyle = '#c9cfd4'; c.lineWidth = S * 0.04; c.stroke();
      const on = e.beam > 0 && !e.icon; c.fillStyle = tap ? (on ? '#e6d4ff' : '#120a1a') : (on ? '#fff3c0' : '#6a5020'); c.beginPath(); c.arc(fx2, fy2, S * 0.15, 0, 7); c.fill(); ink(c, S);
      if (on) { c.strokeStyle = tap ? `rgba(190,150,255,${0.35 + Math.sin(t * 6) * 0.15})` : `rgba(255,230,140,${0.35 + Math.sin(t * 6) * 0.15})`; c.lineWidth = S * 0.3; c.beginPath(); c.moveTo(fx2, fy2); c.lineTo(fx2 + S * 2, fy2 - S * 12); c.stroke(); glow(c, fx2, fy2, S * 0.7, 0.5, tap ? '190,150,255' : '255,230,140'); }
      break;
    }
    // ---- Reactors, climate and defence ----
    case 'lightning-rod': {
      const cy = py + h / 2, foot = cy + S * 0.3, top = py - S * 0.75;
      c.strokeStyle = 'rgba(10,14,8,.3)'; c.lineWidth = S * 0.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx, foot); c.lineTo(cx + S * 0.9, foot + S * 0.38); c.stroke();
      c.fillStyle = '#6d7882'; rr(c, cx - S * 0.24, foot - S * 0.1, S * 0.48, S * 0.2, S * 0.05); c.fill(); ink(c, S);
      c.strokeStyle = INK; c.lineWidth = S * 0.15; c.beginPath(); c.moveTo(cx, foot - S * 0.05); c.lineTo(cx, top + S * 0.2); c.stroke(); c.strokeStyle = '#d9a640'; c.lineWidth = S * 0.08; c.stroke();
      for (const o of [0.35, 0.6]) { c.fillStyle = '#f1ead8'; c.beginPath(); c.ellipse(cx, foot + (top - foot) * o, S * 0.13, S * 0.06, 0, 0, 7); c.fill(); ink(c, S); }
      c.fillStyle = '#f3d27a'; c.beginPath(); c.moveTo(cx, top - S * 0.1); c.lineTo(cx + S * 0.1, top + S * 0.22); c.lineTo(cx - S * 0.1, top + S * 0.22); c.closePath(); c.fill(); ink(c, S);
      break;
    }
    case 'scrubber': {
      // an air cleaner: four fans in the roof turn while it runs, louvres on the front
      gshadow(c, x, y, W, Hh, S);
      const b = box(c, x, y + S * 0.2, W, Hh - S * 0.2, S * 0.7, S, '#9cb8a4', '#6f8c78', '#688572', '#35493c', 0.12);
      c.strokeStyle = 'rgba(20,32,25,.6)'; c.lineWidth = S * 0.06; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(x + S * 0.2, b.fy + b.H * i / 5); c.lineTo(x + W - S * 0.2, b.fy + b.H * i / 5); c.stroke(); }
      for (const [fx2, fy2] of [[0.28, 0.3], [0.72, 0.3], [0.28, 0.74], [0.72, 0.74]]) { const qx = x + W * fx2, qy = b.ty + b.th * fy2, R = S * 0.42;
        c.fillStyle = '#1e2a22'; c.beginPath(); c.arc(qx, qy, R, 0, 7); c.fill(); ink(c, S);
        c.save(); c.translate(qx, qy); c.rotate(live ? time * 8 : 0.4); c.fillStyle = '#d5e4da'; for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(R * 0.5, R * 0.15, R * 0.2, R * 0.85); c.quadraticCurveTo(-R * 0.1, R * 0.5, 0, 0); c.fill(); } c.restore();
        c.fillStyle = '#c9973f'; c.beginPath(); c.arc(qx, qy, R * 0.16, 0, 7); c.fill(); }
      break;
    }
    case 'force-field': {
      // a projector: two rings and a lens that pulses while the field is up
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.4, W, Hh - S * 0.4, S * 0.55, S, '#66788f', '#44536a', '#3f4d62', '#1d2530', 0.14);
      rivets(c, x + S * 0.15, x + W - S * 0.15, b.fy + b.H * 0.5, 8, S);
      const on = e.icon || e.on, pulse = on ? 0.6 + 0.4 * Math.sin(time * 4) : 0.12, qy = b.ty + b.th * 0.42;
      cyl(c, cx, qy + S * 0.35, S * 0.95, S * 0.4, S, '#8fa3bb', '#4b5a6e', '#2a3340');
      c.strokeStyle = '#c9d6e6'; c.lineWidth = S * 0.06; c.beginPath(); c.ellipse(cx, qy - S * 0.05, S * 0.72, S * 0.3, 0, 0, 7); c.stroke();
      const g = c.createRadialGradient(cx, qy - S * 0.2, 0, cx, qy - S * 0.2, S * 0.6); g.addColorStop(0, `rgba(220,245,255,${Math.min(1, pulse + 0.2)})`); g.addColorStop(1, `rgba(60,150,255,${pulse * 0.5})`);
      c.fillStyle = g; c.beginPath(); c.arc(cx, qy - S * 0.2, S * 0.48, Math.PI, 0); c.ellipse(cx, qy - S * 0.2, S * 0.48, S * 0.2, 0, 0, Math.PI); c.closePath(); c.fill(); ink(c, S);
      if (on && !e.icon) glow(c, cx, qy - S * 0.3, S * 1.3, 0.35 * pulse, '120,200,255');
      break;
    }
    case 'centrifuge': {
      // two drums that spin: the stripe on each shows the turning
      gshadow(c, x, y + S * 0.4, W, Hh - S * 0.4, S);
      const b = box(c, x, y + S * 0.5, W, Hh - S * 0.5, S * 0.45, S, '#8f9aa3', '#69747d', '#5f6a73', '#343b42', 0.1);
      for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#2a2724' : '#e0b43a'; c.fillRect(x + lw(S) + (W - lw(S) * 2) * i / 6, b.fy + b.H * 0.6, (W - lw(S) * 2) / 6, b.H * 0.25); }
      for (const o of [-0.62, 0.62]) { const qx = cx + o * S, qy = b.ty + b.th * 0.62, r = S * 0.52, H = S * 0.95;
        cyl(c, qx, qy, r, H, S, '#e6ecef', '#8d99a2', '#c5cfd5');
        const ph = ((live ? time * 3 : 0.3) + o) % 1, sx2 = qx - r + ph * r * 2; c.fillStyle = '#7dd66a'; c.fillRect(Math.max(qx - r + lw(S), sx2 - S * 0.07), qy - H + r * 0.42, Math.min(S * 0.14, qx + r - lw(S) - sx2 + S * 0.07), H - r * 0.2);
        c.fillStyle = live ? '#7dff96' : '#4a4538'; c.beginPath(); c.ellipse(qx, qy - H, r * 0.3, r * 0.13, 0, 0, 7); c.fill(); ink(c, S); }
      if (live) glow(c, cx, b.ty + b.th * 0.2, S * 0.9, 0.2, '125,255,150');
      if (e.recipe && !e.icon) { const ic = icon(recipeIcon(RECIPE[e.recipe])), s2 = S * 0.8; c.drawImage(ic, px + w - s2 - S * 0.1, py + h - s2 - S * 0.1, s2, s2); }
      break;
    }
    case 'fission-reactor': {
      // a containment dome between four cooling stacks; the core window goes from blue to red as it heats
      gshadow(c, x, y + S * 0.4, W, Hh - S * 0.4, S);
      const b = box(c, x, y + S * 0.5, W, Hh - S * 0.5, S * 0.6, S, '#c2beb3', '#96928a', '#8b877e', '#4e4b45', 0.1);
      const hot = Math.min(1, (e.heat || 0) / 100), run = e.icon ? 0.8 : (e.load || 0), cy2 = b.ty + b.th * 0.6, r = S * 1.45;
      for (let i = 0; i < 15; i++) { c.fillStyle = i % 2 ? '#2a2724' : '#e0b43a'; c.fillRect(x + lw(S) + (W - lw(S) * 2) * i / 15, b.fy + b.H * 0.62, (W - lw(S) * 2) / 15, b.H * 0.22); }
      for (const o of [0.12, 0.88]) cyl(c, x + W * o, b.ty + b.th * 0.22, S * 0.34, S * 0.9, S, '#d6d2c8', '#8f8b82', '#1c1410');
      cyl(c, cx, cy2, r, S * 0.5, S, '#e6e2d8', '#9a968c', '#e6e2d8');
      c.fillStyle = lg(c, cx - r, cy2 - S * 2, cx + r, cy2, '#ffffff', '#aaa69c'); c.beginPath(); c.moveTo(cx - r, cy2 - S * 0.5); c.bezierCurveTo(cx - r, cy2 - S * 0.5 - r * 1.2, cx + r, cy2 - S * 0.5 - r * 1.2, cx + r, cy2 - S * 0.5); c.ellipse(cx, cy2 - S * 0.5, r, r * 0.42, 0, 0, Math.PI); c.closePath(); c.fill(); ink(c, S);
      const wy = cy2 - S * 0.5 + r * 0.05; c.fillStyle = '#1c2228'; rr(c, cx - S * 0.5, wy - S * 0.2, S, S * 0.4, S * 0.12); c.fill(); ink(c, S);
      c.fillStyle = `rgb(${Math.round(60 + 190 * hot)},${Math.round(190 - 120 * hot)},${Math.round(255 - 200 * hot)})`; c.globalAlpha = 0.3 + 0.7 * run; rr(c, cx - S * 0.42, wy - S * 0.13, S * 0.84, S * 0.26, S * 0.08); c.fill(); c.globalAlpha = 1;
      if (run > 0.05 && !e.icon) glow(c, cx, wy, S * 1.1, 0.3 * run, hot > 0.5 ? '255,120,70' : '110,200,255');
      for (const o of [0.12, 0.88]) cyl(c, x + W * o, b.ty + b.th * 0.92, S * 0.34, S * 0.9, S, '#d6d2c8', '#8f8b82', '#1c1410');
      if (hot > 0.2 && (time * 4 | 0) % 2) { c.strokeStyle = '#ff4a2a'; c.lineWidth = S * 0.12; rr(c, x, b.ty, W, b.th, S * 0.1); c.stroke(); }
      break;
    }
    case 'fusion-reactor': {
      // a torus in a cradle: the plasma ring brightens with the load
      gshadow(c, x, y + S * 0.4, W, Hh - S * 0.4, S);
      const b = box(c, x, y + S * 0.5, W, Hh - S * 0.5, S * 0.55, S, '#7f7d9c', '#565472', '#514f6c', '#252338', 0.12);
      rivets(c, x + S * 0.15, x + W - S * 0.15, b.fy + b.H * 0.5, 10, S);
      const run = e.icon ? 0.8 : (e.load || 0), cy2 = b.ty + b.th * 0.45, rx2 = W * 0.42, ry2 = b.th * 0.36, fl = 0.7 + 0.3 * Math.sin(time * 9);
      c.fillStyle = lg(c, cx - rx2, cy2 - ry2, cx + rx2, cy2 + ry2, '#e6e4f2', '#77749a'); c.beginPath(); c.ellipse(cx, cy2, rx2, ry2, 0, 0, 7); c.fill(); ink(c, S);
      c.fillStyle = '#2d2b40'; c.beginPath(); c.ellipse(cx, cy2, rx2 * 0.42, ry2 * 0.42, 0, 0, 7); c.fill(); ink(c, S);
      c.strokeStyle = '#1c1a2a'; c.lineWidth = S * 0.24; c.beginPath(); c.ellipse(cx, cy2, rx2 * 0.71, ry2 * 0.71, 0, 0, 7); c.stroke();
      c.strokeStyle = `rgba(${Math.round(150 + 80 * run)},${Math.round(90 + 90 * run)},255,${0.35 + 0.65 * run * fl})`; c.lineWidth = S * 0.15; c.stroke();
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; c.fillStyle = '#c9973f'; rr(c, cx + Math.cos(a) * rx2 * 0.71 - S * 0.09, cy2 + Math.sin(a) * ry2 * 0.71 - S * 0.2, S * 0.18, S * 0.4, S * 0.05); c.fill(); ink(c, S); }
      if (run > 0.05 && !e.icon) glow(c, cx, cy2, S * 1.8, 0.35 * run * fl, '200,150,255');
      break;
    }
    case 'stone-wall': {
      // dressed stone with a top course: neighbours join into one run
      c.fillStyle = 'rgba(10,14,8,.28)'; c.fillRect(px + S * 0.14, py + S * 0.2, w, h);
      const b = box(c, px, py + S * 0.1, w, h - S * 0.1, S * 0.4, S, '#c8bba6', '#a39682', '#9a8d78', '#5e5446', 0.02);
      c.strokeStyle = 'rgba(42,32,25,.45)'; c.lineWidth = lw(S) * 0.8; c.beginPath(); c.moveTo(px, b.fy + b.H * 0.5); c.lineTo(px + w, b.fy + b.H * 0.5); c.moveTo(px + w * 0.5, b.fy); c.lineTo(px + w * 0.5, b.fy + b.H * 0.5); c.moveTo(px + w * 0.25, b.fy + b.H * 0.5); c.lineTo(px + w * 0.25, b.fy + b.H); c.moveTo(px + w * 0.75, b.fy + b.H * 0.5); c.lineTo(px + w * 0.75, b.fy + b.H); c.stroke();
      break;
    }
    case 'gun-tower': case 'laser-tower': {
      // a squat tower; the turret on top turns to where it aims
      const laser = !!BUILD[e.type].elec;
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = laser ? box(c, x + S * 0.05, y + S * 0.4, W - S * 0.1, Hh - S * 0.4, S * 0.7, S, '#737c8c', '#4b5362', '#454d5b', '#1f232b', 0.12) : box(c, x + S * 0.05, y + S * 0.4, W - S * 0.1, Hh - S * 0.4, S * 0.7, S, '#a89a80', '#7c6f58', '#75684f', '#40382a', 0.08);
      rivets(c, x + S * 0.2, x + W - S * 0.2, b.fy + b.H * 0.3, 5, S);
      c.fillStyle = '#17130f'; rr(c, cx - S * 0.22, b.fy + b.H * 0.5, S * 0.44, b.H * 0.5, S * 0.05); c.fill(); ink(c, S);
      const qy = b.ty + b.th * 0.45, aim = e.aim !== undefined ? e.aim : e.icon ? -0.6 : time * 0.3;
      c.fillStyle = laser ? '#1b1e25' : '#3a3228'; c.beginPath(); c.ellipse(cx, qy + S * 0.08, S * 0.62, S * 0.5, 0, 0, 7); c.fill(); ink(c, S);
      c.save(); c.translate(cx, qy); c.rotate(aim);
      c.fillStyle = INK; c.fillRect(S * 0.1, -S * 0.13, S * 0.95, S * 0.26); c.fillStyle = laser ? '#c9d2e0' : '#a7a9ad'; c.fillRect(S * 0.1, -S * 0.085, S * 0.9, S * 0.17); c.fillStyle = laser ? '#ff5a5a' : '#6b6e73'; c.fillRect(S * 0.85, -S * 0.1, S * 0.14, S * 0.2);
      c.restore();
      c.fillStyle = laser ? lg(c, cx - S * 0.4, 0, cx + S * 0.4, 0, '#9aa4b6', '#4b5362') : lg(c, cx - S * 0.4, 0, cx + S * 0.4, 0, '#c9b48a', '#75684f'); c.beginPath(); c.arc(cx, qy, S * 0.4, 0, 7); c.fill(); ink(c, S);
      c.fillStyle = laser ? '#ff7070' : '#d9a640'; c.beginPath(); c.arc(cx, qy, S * 0.14, 0, 7); c.fill(); ink(c, S);
      if (laser && !e.icon) glow(c, cx, qy, S * 0.4, 0.3, '255,110,110');
      break;
    }
    case 'barracks': {
      // a long hall with a pitched roof and a flag; the yard lamps count the garrison
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.4, W, Hh - S * 0.4, S * 1.0, S, '#8b4a36', '#6b3526', '#a39682', '#6a5f4e', 0.04);
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + S * 0.03, b.ty + b.th * 0.5, W - S * 0.06, b.th * 0.5 - S * 0.03);
      c.strokeStyle = INK; c.lineWidth = lw(S); c.beginPath(); c.moveTo(x, b.ty + b.th * 0.5); c.lineTo(x + W, b.ty + b.th * 0.5); c.stroke();
      c.strokeStyle = 'rgba(42,32,25,.3)'; for (const o of [0.25, 0.75]) { c.beginPath(); c.moveTo(x + S * 0.05, b.ty + b.th * o); c.lineTo(x + W - S * 0.05, b.ty + b.th * o); c.stroke(); }
      c.fillStyle = '#2b241c'; rr(c, cx - S * 0.45, b.fy + b.H * 0.25, S * 0.9, b.H * 0.75, S * 0.06); c.fill(); ink(c, S);
      const gar = Math.min(10, e.garrison || 0); for (let i = 0; i < 10; i++) { const wx2 = x + S * 0.3 + (i < 5 ? i : i + 3.2) * S * 0.28; c.fillStyle = i < gar ? '#ffd27a' : '#3c342a'; rr(c, wx2, b.fy + b.H * 0.35, S * 0.18, b.H * 0.3, S * 0.03); c.fill(); ink(c, S); }
      const fx2 = x + S * 0.6, fy2 = b.ty + b.th * 0.4; c.strokeStyle = INK; c.lineWidth = S * 0.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(fx2, fy2); c.lineTo(fx2, fy2 - S * 1.2); c.stroke(); c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.05; c.stroke();
      const wv = Math.sin(time * 3) * S * 0.04; c.fillStyle = '#b8402e'; c.beginPath(); c.moveTo(fx2, fy2 - S * 1.2); c.quadraticCurveTo(fx2 + S * 0.3, fy2 - S * 1.25 + wv, fx2 + S * 0.6, fy2 - S * 1.15); c.lineTo(fx2 + S * 0.6, fy2 - S * 0.8); c.quadraticCurveTo(fx2 + S * 0.3, fy2 - S * 0.9 + wv, fx2, fy2 - S * 0.85); c.closePath(); c.fill(); ink(c, S);
      break;
    }
    case 'trade-post': {
      // a market stall: striped awning, crates of goods out front
      gshadow(c, x, y + S * 0.4, W, Hh - S * 0.4, S);
      const b = box(c, x + S * 0.1, y + S * 0.6, W - S * 0.2, Hh - S * 0.6, S * 0.8, S, '#b08a56', '#8a683c', '#a27a48', '#6a5030', 0.05);
      c.fillStyle = '#2b241c'; rr(c, x + S * 0.3, b.fy + b.H * 0.15, W - S * 0.6, b.H * 0.5, S * 0.05); c.fill(); ink(c, S);
      const ay = b.ty - S * 0.1, ah = b.th * 0.75; for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#f1ead8' : '#c0463a'; c.beginPath(); c.moveTo(x + W * i / 6, ay + ah); c.lineTo(x + W * (i + 1) / 6, ay + ah); c.lineTo(x + S * 0.3 + (W - S * 0.6) * (i + 1) / 6, ay); c.lineTo(x + S * 0.3 + (W - S * 0.6) * i / 6, ay); c.closePath(); c.fill(); }
      c.beginPath(); c.moveTo(x, ay + ah); c.lineTo(x + W, ay + ah); c.lineTo(x + W - S * 0.3, ay); c.lineTo(x + S * 0.3, ay); c.closePath(); ink(c, S);
      for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#f1ead8' : '#c0463a'; c.beginPath(); c.arc(x + W * (i + 0.5) / 6, ay + ah, W / 12, 0, Math.PI); c.fill(); ink(c, S); }
      for (const [ox2, col] of [[0.5, '#b07a3a'], [1.3, '#7c8894'], [2.1, '#9a5530']]) { c.fillStyle = col; rr(c, x + S * ox2, b.fy + b.H * 0.7, S * 0.5, S * 0.42, S * 0.04); c.fill(); ink(c, S); }
      break;
    }
    case 'cottage': case 'row-houses': case 'tower-block': case 'arcology': case 'farm': case 'greenhouse': case 'market-hall': case 'tavern': case 'broadcast-tower':
      return drawTallPeople(c, e, px, py, S, time);
    case 'timber-prop': case 'newcomen-pump': case 'mine-stairs': case 'mine-lift': case 'signal-lamp': case 'water-wheel': case 'tree-nursery': case 'reclaimer':
    case 'rival-hall': case 'rival-outpost': case 'rival-tower': case 'rival-works': case 'rival-wall':
      return drawTallOutskirts(c, e, px, py, S, time);
    case 'planet-breaker': case 'star-forge': case 'compute-farm': case 'oversight-center': case 'platform-helm': case 'rock-snare': case 'thruster': case 'deflector': case 'drop-chute':
    case 'magma-tap': case 'heat-coil': case 'lift-cell': case 'gas-skimmer': case 'still-engine': case 'thren-ward': case 'listening-dish':
      return drawTallFar(c, e, px, py, S, time);
    case 'battery-bank': {
      // a rack of four cells: the bar on each cell's face is the charge, yellow while it drains
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.35, W, Hh - S * 0.35, S * 0.7, S, '#8f9aa3', '#69747d', '#5f6a73', '#343b42', 0.08);
      const lv = e.charge ? Math.min(1, e.charge / BUILD['battery-bank'].store) : e.icon ? 0.7 : 0, cw = (W - S * 0.3) / 4;
      for (let k = 0; k < 4; k++) { const bx = x + S * 0.15 + k * cw;
        c.fillStyle = '#16222b'; rr(c, bx + cw * 0.14, b.fy + S * 0.1, cw * 0.72, b.H - S * 0.2, S * 0.04); c.fill(); ink(c, S);
        const hh = (b.H - S * 0.28) * lv; if (hh > 0.5) { c.fillStyle = e.flow < 0 ? '#e8c22e' : '#6fcf6a'; c.fillRect(bx + cw * 0.22, b.fy + b.H - S * 0.14 - hh, cw * 0.56, hh); }
        cyl(c, bx + cw / 2, b.ty + b.th * 0.62, cw * 0.36, S * 0.18, S, '#c9cfd4', '#7d8791', '#a9b4bd');
        c.fillStyle = '#c9973f'; c.beginPath(); c.ellipse(bx + cw / 2, b.ty + b.th * 0.62 - S * 0.2, cw * 0.14, cw * 0.07, 0, 0, 7); c.fill(); ink(c, S); }
      break;
    }
    case 'dial-box': {
      // a small brown cabinet: three dials on its face, a lamp that is green while it sends
      gshadow(c, x + S * 0.08, y + S * 0.2, W - S * 0.16, Hh - S * 0.2, S);
      const b = box(c, x + S * 0.08, y + S * 0.22, W - S * 0.16, Hh - S * 0.24, S * 0.36, S, '#9a8468', '#75624a', '#6e5c45', '#3e3326', 0.1);
      for (let i = 0; i < 3; i++) { const dx = cx + (i - 1) * S * 0.2, dy = b.fy + b.H * 0.5, ang = -2.4 + ((e.dial && e.dial[i] && e.dial[i].n) ? Math.min(1, Math.abs(e.dial[i].n) / 100) * 1.6 + 0.4 : 0.2);
        c.fillStyle = '#f1ead8'; c.beginPath(); c.arc(dx, dy, S * 0.075, 0, 7); c.fill(); ink(c, S);
        c.strokeStyle = '#b8382c'; c.lineWidth = Math.max(1, S * 0.03); c.beginPath(); c.moveTo(dx, dy); c.lineTo(dx + Math.cos(ang) * S * 0.06, dy + Math.sin(ang) * S * 0.06); c.stroke(); }
      const on = e.icon || e.dialOn !== false, lx = cx, ly = b.ty + b.th * 0.5; c.fillStyle = on ? '#7dff96' : '#3a2a22'; c.beginPath(); c.arc(lx, ly, S * 0.08, 0, 7); c.fill(); ink(c, S);
      if (on && !e.icon) glow(c, lx, ly, S * 0.28, 0.4, '125,255,150');
      break;
    }
    case 'comparator': case 'reckoner': {
      // a two-tile cabinet: the dull terminal reads, the brass one sends and is lit while sending
      const calc = BUILD[e.type].mode === 'calc';
      gshadow(c, x + S * 0.04, y + S * 0.2, W - S * 0.08, Hh - S * 0.2, S);
      const b = calc ? box(c, x + S * 0.04, y + S * 0.22, W - S * 0.08, Hh - S * 0.24, S * 0.36, S, '#86a48c', '#5d7a64', '#57735e', '#2c3f33', 0.1) : box(c, x + S * 0.04, y + S * 0.22, W - S * 0.08, Hh - S * 0.24, S * 0.36, S, '#9488ac', '#6a5f82', '#655a7c', '#342d42', 0.1);
      const { back, front } = e.icon ? { back: { x: 0, y: e.h - 1 }, front: { x: 0, y: 0 } } : combiEnds(e), up = S * 0.2;
      const bx = px + (back.x - e.x + 0.5) * S, by = py + (back.y - e.y + 0.5) * S - up, fx = px + (front.x - e.x + 0.5) * S, fy = py + (front.y - e.y + 0.5) * S - up;
      const sending = !e.icon && e.cout && Object.keys(e.cout).length;
      c.fillStyle = '#2b2724'; c.beginPath(); c.arc(bx, by, S * 0.16, 0, 7); c.fill(); ink(c, S); c.fillStyle = '#8b8f92'; c.beginPath(); c.arc(bx, by, S * 0.09, 0, 7); c.fill();
      c.fillStyle = '#2b2724'; c.beginPath(); c.arc(fx, fy, S * 0.16, 0, 7); c.fill(); ink(c, S); c.fillStyle = sending ? '#ffe08a' : '#c9973f'; c.beginPath(); c.arc(fx, fy, S * 0.09, 0, 7); c.fill();
      if (sending) glow(c, fx, fy, S * 0.45, 0.5, '255,214,120');
      c.fillStyle = '#f3e6c8'; c.font = `bold ${Math.max(6, S * 0.34)}px Barlow, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(calc ? '±' : '≷', (bx + fx) / 2, (by + fy) / 2);
      break;
    }
    default: return false;
  }
  return true;
}
// Homes, farms and gathering places (rules in people.js). Windows light up
// when people live there; more of them at night.
function drawTallPeople(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, m = S * 0.07, x = px + m, y = py + m, W = w - m * 2, Hh = h - m * 2;
  const night = e.icon ? 0 : 1 - sunlight(), lived = e.icon || (e.pop || 0) >= 0.5;
  const win = (wx, wy, ww, hh, k) => {
    const on = lived && (night > 0.3 ? hash2(e.x * 7 + k, e.y, 3) > 0.25 : hash2(e.x + k, e.y * 3, 9) > 0.7);
    c.fillStyle = on ? (night > 0.3 ? '#ffd58a' : '#f4ead0') : '#2c3038'; rr(c, wx, wy, ww, hh, S * 0.03); c.fill(); ink(c, S);
    if (on && night > 0.3) glow(c, wx + ww / 2, wy + hh / 2, S * 0.5, 0.35 * night, '255,200,120');
  };
  const door = (dx, dy, dw, dh, col = '#4a2f1c') => { c.fillStyle = col; rr(c, dx, dy, dw, dh, S * 0.04); c.fill(); ink(c, S); };
  const pitch = (b, rx, rw) => { // a ridge along the roof, the near slope in shade
    c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(rx + S * 0.03, b.ty + b.th * 0.5, rw - S * 0.06, b.th * 0.5 - S * 0.03);
    c.strokeStyle = 'rgba(42,32,25,.28)'; c.lineWidth = lw(S); for (const o of [0.25, 0.75]) { c.beginPath(); c.moveTo(rx + S * 0.05, b.ty + b.th * o); c.lineTo(rx + rw - S * 0.05, b.ty + b.th * o); c.stroke(); }
    c.strokeStyle = INK; c.beginPath(); c.moveTo(rx, b.ty + b.th * 0.5); c.lineTo(rx + rw, b.ty + b.th * 0.5); c.stroke();
  };
  const smoke = (sx, sy, ph) => { const k = (time * 0.5 + ph) % 1; c.fillStyle = `rgba(215,215,210,${0.4 * (1 - k)})`; c.beginPath(); c.arc(sx + k * S * 0.3, sy - k * S * 0.6, S * (0.1 + k * 0.16), 0, 7); c.fill(); };
  const rod = (pts, col, wd) => { c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = INK; c.lineWidth = wd + lw(S) * 2; c.stroke(); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); };
  switch (e.type) {
    case 'cottage': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.4, W, Hh - S * 0.4, S * 0.75, S, '#b9573c', '#8a3a28', '#e4d3ae', '#b39a72', 0.04);
      pitch(b, x, W);
      win(x + S * 0.22, b.fy + b.H * 0.25, S * 0.36, b.H * 0.42, 1); win(x + W - S * 0.58, b.fy + b.H * 0.25, S * 0.36, b.H * 0.42, 2);
      door(cx - S * 0.17, b.fy + b.H * 0.25, S * 0.34, b.H * 0.75);
      cyl(c, x + W - S * 0.45, b.ty + b.th * 0.35, S * 0.13, S * 0.4, S, '#8a6a52', '#5a4030', '#2a2019');
      if (lived && !e.icon && (e.pop || 0) > 1) smoke(x + W - S * 0.45, b.ty + b.th * 0.35 - S * 0.45, e.x * 0.3);
      break;
    }
    case 'row-houses': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      for (let i = 0; i < 3; i++) {
        const ww = W / 3, hx = x + i * ww;
        const b = box(c, hx, y + S * 0.5, ww, Hh - S * 0.5, S * 1.1, S, ['#56636f', '#6a5a5c', '#56636f'][i], ['#3c4650', '#4a3e40', '#3c4650'][i], ['#bb7f5e', '#d9c9a4', '#a9694b'][i], ['#7a4a36', '#9a8a68', '#6e4030'][i], 0.03);
        pitch(b, hx, ww);
        for (let r = 0; r < 2; r++) win(hx + ww * 0.14, b.fy + b.H * (0.08 + r * 0.42), ww * 0.3, b.H * 0.28, i * 3 + r);
        win(hx + ww * 0.58, b.fy + b.H * 0.08, ww * 0.3, b.H * 0.28, i * 3 + 2);
        door(hx + ww * 0.58, b.fy + b.H * 0.5, ww * 0.28, b.H * 0.5, ['#2f4a5a', '#6e2e20', '#2f5a3a'][i]);
        cyl(c, hx + ww * 0.78, b.ty + b.th * 0.3, S * 0.1, S * 0.3, S, '#8a6a52', '#5a4030', '#2a2019');
      }
      break;
    }
    case 'tower-block': {
      gshadow(c, x, y + S * 0.2, W + S * 0.25, Hh - S * 0.1, S);
      const b = box(c, x, y + S * 0.3, W, Hh - S * 0.3, S * 1.9, S, '#d6d0c2', '#a9a294', '#c4bdae', '#857e70', 0.04);
      const cw = (W - S * 0.3) / 5;
      for (let r = 0; r < 3; r++) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(x + S * 0.05, b.fy + b.H * (0.24 + r * 0.24), W - S * 0.1, S * 0.05); for (let q = 0; q < 5; q++) win(x + S * 0.15 + q * cw + cw * 0.14, b.fy + b.H * (0.06 + r * 0.24), cw * 0.72, b.H * 0.15, r * 5 + q); }
      c.fillStyle = '#5d6f7a'; rr(c, x + S * 0.2, b.fy + b.H * 0.8, W - S * 0.4, b.H * 0.13, S * 0.03); c.fill(); ink(c, S);
      door(cx - S * 0.22, b.fy + b.H * 0.78, S * 0.44, b.H * 0.22, '#2b3138');
      c.strokeStyle = 'rgba(42,32,25,.35)'; c.lineWidth = lw(S); rr(c, x + S * 0.12, b.ty + S * 0.12, W - S * 0.24, b.th - S * 0.24, S * 0.03); c.stroke();
      box(c, x + S * 0.35, b.ty + S * 0.5, S * 0.9, S * 0.75, S * 0.3, S, '#b3ac9e', '#8f887a', '#9a9386', '#6e685c', 0.03);
      cyl(c, x + W - S * 0.65, b.ty + b.th * 0.62, S * 0.28, S * 0.35, S, '#9fb0ba', '#5c6a74');
      break;
    }
    case 'arcology': {
      // three garden terraces under a glass dome
      const cyv = y + Hh / 2;
      c.fillStyle = 'rgba(10,14,8,.32)'; c.beginPath(); c.ellipse(cx + S * 0.3, cyv + S * 0.75, W * 0.5, Hh * 0.41, 0, 0, 7); c.fill();
      const tier = (by, rx, ry, H, n, k0) => {
        c.fillStyle = lg(c, cx - rx, 0, cx + rx, 0, '#f1ead8', '#a9a590'); c.beginPath(); c.ellipse(cx, by, rx, ry, 0, 0, Math.PI); c.lineTo(cx - rx, by - H); c.lineTo(cx + rx, by - H); c.closePath(); c.fill(); ink(c, S);
        for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * Math.PI, sq = Math.max(0.35, Math.sin(a)); win(cx + Math.cos(a) * rx * 0.97 - S * 0.13 * sq, by + Math.sin(a) * ry - H * 0.72, S * 0.26 * sq, H * 0.4, k0 + k); }
        c.fillStyle = lg(c, cx - rx, by - H - ry, cx + rx, by - H + ry, '#86b872', '#4f8450'); c.beginPath(); c.ellipse(cx, by - H, rx, ry, 0, 0, 7); c.fill(); ink(c, S);
        c.strokeStyle = 'rgba(241,234,216,.8)'; c.lineWidth = S * 0.07; c.beginPath(); c.ellipse(cx, by - H, rx * 0.95, ry * 0.95, 0, 0, 7); c.stroke();
        for (let k = 0; k < n * 2; k++) { const a = k / (n * 2) * 6.283 + k0, tx = cx + Math.cos(a) * rx * 0.86, ty2 = by - H + Math.sin(a) * ry * 0.86; c.fillStyle = k % 3 ? '#3f7a44' : '#5fa058'; c.beginPath(); c.arc(tx, ty2, S * 0.17, 0, 7); c.fill(); }
      };
      tier(cyv + S * 0.45, W * 0.49, Hh * 0.4, S * 0.9, 13, 0);
      tier(cyv - S * 0.45, W * 0.36, Hh * 0.29, S * 0.9, 9, 20);
      tier(cyv - S * 1.35, W * 0.22, Hh * 0.18, S * 0.8, 5, 40);
      const dy = cyv - S * 2.15, drx = W * 0.17, dry = Hh * 0.14;
      c.fillStyle = lg(c, cx - drx, dy - drx, cx + drx, dy + dry, '#d6f0ff', '#5f8fb0'); c.beginPath(); c.ellipse(cx, dy, drx, dry, 0, 0, Math.PI); c.ellipse(cx, dy, drx, drx * 0.95, 0, Math.PI, 0); c.closePath(); c.fill(); ink(c, S);
      c.strokeStyle = 'rgba(42,32,25,.3)'; c.lineWidth = lw(S); for (const o of [-0.5, 0, 0.5]) { c.beginPath(); c.ellipse(cx, dy, drx * Math.abs(o) + 0.01, drx * 0.95, 0, o < 0 ? Math.PI : -Math.PI / 2, o < 0 ? Math.PI * 1.5 : 0); if (o) c.stroke(); else { c.beginPath(); c.moveTo(cx, dy - drx * 0.95); c.lineTo(cx, dy + dry); c.stroke(); } }
      c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(cx - drx * 0.4, dy - drx * 0.45, drx * 0.3, drx * 0.14, -0.6, 0, 7); c.fill();
      if (lived && night > 0.3) glow(c, cx, dy, S * 2.2, 0.3 * night, '190,230,255');
      break;
    }
    case 'farm': {
      c.fillStyle = lg(c, 0, y, 0, y + Hh, '#7a5632', '#5e4024'); rr(c, x, y, W, Hh, S * 0.08); c.fill(); ink(c, S);
      const g = e.icon ? 0.7 : e.status === 'blocked' ? 1 : Math.min(1, e.prog || 0), ripe = g > 0.85, sway = e.icon ? 0 : 1;
      for (let r = 0; r < 7; r++) {
        const ry = y + S * (0.42 + r * 0.5), n = r < 2 ? 6 : 9;
        c.fillStyle = '#4a321e'; rr(c, x + S * 0.2, ry + S * 0.1, S * (0.06 + n * 0.4), S * 0.14, S * 0.06); c.fill();
        for (let q = 0; q < n; q++) { const qx = x + S * (0.36 + q * 0.4) + Math.sin(time * 2 + q * 0.7 + r) * S * 0.03 * sway, hh = S * (0.12 + 0.22 * g); c.fillStyle = 'rgba(30,22,12,.45)'; c.fillRect(qx - S * 0.015, ry + S * 0.14 - hh - S * 0.015, S * 0.15, hh + S * 0.03); c.fillStyle = ripe ? '#e6bd52' : g > 0.5 ? '#bcb44c' : '#74a34a'; c.fillRect(qx, ry + S * 0.14 - hh, S * 0.12, hh); }
      }
      c.fillStyle = '#c9a878'; for (let i = 0; i <= e.w * 2; i++) for (const fy2 of [y - S * 0.04, y + Hh - S * 0.1]) { rr(c, x - S * 0.04 + i * (W - S * 0.04) / (e.w * 2), fy2, S * 0.09, S * 0.16, S * 0.02); c.fill(); ink(c, S); }
      { const b = box(c, x + W - S * 1.2, y + S * 0.3, S * 1.05, S * 0.9, S * 0.5, S, '#a84f38', '#7a3626', '#b08a56', '#7a5c38', 0.04); pitch(b, x + W - S * 1.2, S * 1.05); door(x + W - S * 0.83, b.fy + b.H * 0.2, S * 0.3, b.H * 0.8); }
      break;
    }
    case 'greenhouse': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.35, W, Hh - S * 0.35, S * 0.7, S, '#3e5a44', '#2c4232', '#b9a58c', '#857460', 0.04);
      for (let r = 0; r < 3; r++) { const ry = b.ty + b.th * (0.14 + r * 0.3); c.fillStyle = '#5f9a46'; rr(c, x + S * 0.25, ry, W - S * 0.5, b.th * 0.16, S * 0.06); c.fill(); c.fillStyle = '#86c860'; for (let q = 0; q < 9; q++) { c.beginPath(); c.arc(x + S * 0.45 + q * (W - S * 0.9) / 8, ry + b.th * 0.08, S * 0.13, 0, 7); c.fill(); } }
      c.fillStyle = 'rgba(200,235,245,.3)'; rr(c, x + S * 0.04, b.ty + S * 0.04, W - S * 0.08, b.th - S * 0.08, S * 0.04); c.fill();
      c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.moveTo(x + W * 0.12, b.ty + b.th * 0.48); c.lineTo(x + W * 0.3, b.ty + S * 0.06); c.lineTo(x + W * 0.42, b.ty + S * 0.06); c.lineTo(x + W * 0.24, b.ty + b.th * 0.48); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(240,246,246,.8)'; c.lineWidth = S * 0.05; for (let q = 1; q < 6; q++) { c.beginPath(); c.moveTo(x + W * q / 6, b.ty + S * 0.05); c.lineTo(x + W * q / 6, b.ty + b.th - S * 0.05); c.stroke(); }
      c.strokeStyle = '#f0f6f6'; c.lineWidth = S * 0.09; c.beginPath(); c.moveTo(x + S * 0.05, b.ty + b.th * 0.5); c.lineTo(x + W - S * 0.05, b.ty + b.th * 0.5); c.stroke();
      c.fillStyle = 'rgba(150,215,170,.75)'; rr(c, x + S * 0.12, b.fy + b.H * 0.02, W - S * 0.24, b.H * 0.5, S * 0.03); c.fill(); ink(c, S);
      c.strokeStyle = INK; c.lineWidth = lw(S); for (let q = 1; q < 8; q++) { c.beginPath(); c.moveTo(x + S * 0.12 + (W - S * 0.24) * q / 8, b.fy + b.H * 0.02); c.lineTo(x + S * 0.12 + (W - S * 0.24) * q / 8, b.fy + b.H * 0.52); c.stroke(); }
      door(cx - S * 0.2, b.fy + b.H * 0.1, S * 0.4, b.H * 0.9, '#3e5a44');
      if (e.working && night > 0.3) glow(c, cx, b.ty + b.th / 2, S * 2, 0.3 * night, '255,150,220');
      break;
    }
    case 'market-hall': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.4, W, Hh - S * 0.4, S * 1.0, S, '#d0a84e', '#a07a32', '#d2b088', '#8e6c48', 0.04);
      pitch(b, x, W);
      box(c, cx - S * 0.4, b.ty + b.th * 0.5 - S * 0.25, S * 0.8, S * 0.6, S * 0.35, S, '#2f7a5a', '#1f5a40', '#efe6cc', '#b8ac90', 0.03);
      const aw = W * 0.115, cols = ['#e0b54a', '#b8402e', '#7fb070'];
      for (let i = 0; i < 3; i++) { const ax = x + W * (i + 0.5) / 3, ay = b.fy + b.H * 0.52; c.fillStyle = '#2b241c'; c.beginPath(); c.moveTo(ax - aw, b.fy + b.H - S * 0.02); c.lineTo(ax - aw, ay); c.arc(ax, ay, aw, Math.PI, 0); c.lineTo(ax + aw, b.fy + b.H - S * 0.02); c.closePath(); c.fill(); ink(c, S);
        c.fillStyle = '#6a4a2c'; rr(c, ax - aw * 0.8, b.fy + b.H * 0.78, aw * 1.6, b.H * 0.2, S * 0.03); c.fill(); ink(c, S); c.fillStyle = cols[i]; c.beginPath(); c.arc(ax, b.fy + b.H * 0.8, aw * 0.62, Math.PI, 0); c.closePath(); c.fill(); ink(c, S); }
      for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#f1ead8' : '#2f7a5a'; c.beginPath(); c.arc(x + W * (i + 0.5) / 6, b.fy - S * 0.04, W / 12, 0, Math.PI); c.closePath(); c.fill(); ink(c, S); }
      break;
    }
    case 'tavern': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.4, W, Hh - S * 0.4, S * 0.85, S, '#4f7048', '#35503a', '#e6d8b4', '#b8a47c', 0.04);
      pitch(b, x, W);
      c.strokeStyle = '#5a3d24'; c.lineWidth = S * 0.07; c.lineCap = 'butt'; c.beginPath(); for (const o of [0.04, 0.33, 0.67, 0.96]) { c.moveTo(x + W * o, b.fy); c.lineTo(x + W * o, b.fy + b.H); } c.moveTo(x, b.fy + b.H * 0.18); c.lineTo(x + W, b.fy + b.H * 0.18); c.stroke();
      const lit = e.icon || night > 0.2 || hash2(e.x, e.y, (time | 0)) > 0.3;
      for (const o of [0.09, 0.72]) { c.fillStyle = lit ? '#ffcf7a' : '#2c3038'; rr(c, x + W * o, b.fy + b.H * 0.3, W * 0.19, b.H * 0.36, S * 0.03); c.fill(); ink(c, S); }
      door(cx - S * 0.2, b.fy + b.H * 0.32, S * 0.4, b.H * 0.68);
      if (!e.icon && night > 0.2) glow(c, cx, b.fy + b.H * 0.5, S * 1.4, 0.45 * night, '255,190,110');
      c.fillStyle = '#c9973f'; c.beginPath(); c.arc(cx, b.fy + b.H * 0.12, S * 0.15, 0, 7); c.fill(); ink(c, S); c.fillStyle = INK; c.fillRect(cx - S * 0.05, b.fy + b.H * 0.12 - S * 0.06, S * 0.1, S * 0.12);
      cyl(c, x + S * 0.45, b.ty + b.th * 0.35, S * 0.13, S * 0.4, S, '#8a6a52', '#5a4030', '#2a2019');
      if (lit && !e.icon) smoke(x + S * 0.45, b.ty + b.th * 0.35 - S * 0.45, e.x * 0.3);
      break;
    }
    case 'broadcast-tower': {
      gshadow(c, x + S * 0.2, y + S * 0.9, W - S * 0.4, Hh - S * 0.9, S);
      const b = box(c, x + S * 0.2, y + S * 1.0, W - S * 0.4, Hh - S * 1.0, S * 0.5, S, '#6a707a', '#4a4f58', '#7d838e', '#4a4f58', 0.05);
      door(cx - S * 0.15, b.fy + b.H * 0.15, S * 0.3, b.H * 0.85, '#2b3138');
      const by = b.ty + b.th * 0.55, ty2 = py - S * 0.9, on = e.icon || (e.powered && (time * 1.2) % 1 < 0.5);
      const at = (side, k) => [cx + side * S * (0.36 - 0.3 * k), by + (ty2 - by) * k];
      for (let i = 0; i < 5; i++) rod([at(i % 2 ? 1 : -1, i / 5), at(i % 2 ? -1 : 1, (i + 1) / 5)], '#aeb4be', S * 0.03);
      rod([at(-1, 0), at(-1, 1)], '#d6dae0', S * 0.05); rod([at(1, 0), at(1, 1)], '#aeb4be', S * 0.05);
      for (const [k, col] of [[0.34, '#c0463a'], [0.67, '#c0463a']]) rod([at(-1, k), at(1, k)], col, S * 0.05);
      const dq = at(1, 0.55); c.fillStyle = lg(c, dq[0], dq[1] - S * 0.2, dq[0] + S * 0.3, dq[1] + S * 0.2, '#f1ead8', '#a9a590'); c.beginPath(); c.ellipse(dq[0] + S * 0.12, dq[1], S * 0.12, S * 0.2, 0.3, 0, 7); c.fill(); ink(c, S);
      c.fillStyle = on ? '#ff5a4a' : '#5a2a2a'; c.beginPath(); c.arc(cx, ty2 - S * 0.05, S * 0.11, 0, 7); c.fill(); ink(c, S);
      if (on && !e.icon) { glow(c, cx, ty2 - S * 0.05, S * 0.8, 0.5, '255,90,70'); const k = (time * 0.6) % 1; c.strokeStyle = `rgba(255,220,170,${0.45 * (1 - k)})`; c.lineWidth = S * 0.04; c.beginPath(); c.arc(cx, ty2 - S * 0.05, S * (0.3 + k * 1.6), -2.4, -0.7); c.stroke(); }
      break;
    }
  }
  return true;
}
// The mine workings, the land-care buildings and the rivals' camp.
function drawTallOutskirts(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2, t = e.anim || 0, m = S * 0.07, x = px + m, y = py + m, W = w - m * 2, Hh = h - m * 2;
  const rod = (pts, col, wd) => { c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = INK; c.lineWidth = wd + lw(S) * 2; c.stroke(); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); };
  const puff = (sx, sy, n, sp, col) => { for (let i = 0; i < n; i++) { const k = (time * sp + i / n) % 1; c.fillStyle = `rgba(${col},${0.5 * (1 - k)})`; c.beginPath(); c.arc(sx + k * S * 0.9, sy - k * S * 1.8, S * (0.18 + k * 0.5), 0, 7); c.fill(); } };
  switch (e.type) {
    case 'timber-prop': {
      c.fillStyle = 'rgba(10,14,8,.32)'; c.beginPath(); c.ellipse(cx + S * 0.1, y + Hh * 0.82, S * 0.34, S * 0.16, 0, 0, 7); c.fill();
      cyl(c, cx, y + Hh * 0.8, S * 0.19, S * 0.6, S, '#a87a48', '#6b4626', '#8a6038');
      c.fillStyle = lg(c, 0, y, 0, y + S * 0.3, '#b08450', '#7a5530'); rr(c, cx - S * 0.42, y + Hh * 0.8 - S * 0.78, S * 0.84, S * 0.22, S * 0.04); c.fill(); ink(c, S);
      break;
    }
    case 'newcomen-pump': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x + S * 0.75, y + S * 0.35, W - S * 0.75, Hh - S * 0.35, S * 0.9, S, '#5d6670', '#434a52', '#a5654a', '#6e3e2c', 0.04);
      c.strokeStyle = 'rgba(40,20,10,.35)'; c.lineWidth = lw(S); for (let j = 1; j < 4; j++) { c.beginPath(); c.moveTo(b.fy ? x + S * 0.8 : 0, b.fy + b.H * j / 4); c.lineTo(x + W - S * 0.05, b.fy + b.H * j / 4); c.stroke(); }
      firedoor(c, x + S * 0.75 + (W - S * 0.75) / 2, b.fy + b.H * 0.4, S * 0.5, b.H * 0.52, S, !e.icon && e.working, time);
      cyl(c, x + W - S * 0.3, b.ty + b.th * 0.35, S * 0.12, S * 0.5, S, '#6b6460', '#3a3532', '#1c1410');
      cyl(c, x + S * 0.36, y + Hh - S * 0.16, S * 0.3, S * 0.22, S, '#a39682', '#6a5f4e', '#3d86b8');
      const pvx = x + S * 0.85, pvy = b.ty + b.th * 0.45, a = e.working ? Math.sin(t * 3) * 0.28 : 0.16, ex = pvx - Math.cos(a) * S * 0.62, ey = pvy + Math.sin(a) * S * 0.62;
      rod([[ex, ey], [x + S * 0.36, y + Hh - S * 0.4]], '#3a3532', S * 0.03);
      rod([[pvx, pvy + S * 0.5], [pvx, pvy]], '#7a5530', S * 0.12);
      c.save(); c.translate(pvx, pvy); c.rotate(-a); c.fillStyle = lg(c, 0, -S * 0.1, 0, S * 0.1, '#a87a48', '#6b4626'); rr(c, -S * 0.7, -S * 0.1, S * 1.5, S * 0.2, S * 0.05); c.fill(); ink(c, S); c.fillStyle = '#c9973f'; c.beginPath(); c.arc(0, 0, S * 0.09, 0, 7); c.fill(); ink(c, S); c.restore();
      if (e.working && !e.icon) puff(x + W - S * 0.3, b.ty + b.th * 0.35 - S * 0.55, 3, 0.4, '225,225,220');
      break;
    }
    case 'mine-stairs': {
      c.fillStyle = e.up ? '#2b231d' : '#6d5a44'; rr(c, x, y, W, Hh, S * 0.08); c.fill(); ink(c, S);
      for (let i = 0; i < 4; i++) { const v = e.up ? 120 + i * 25 : 112 - i * 25; c.fillStyle = `rgb(${v},${v * 0.86 | 0},${v * 0.7 | 0})`; c.fillRect(x + S * 0.12, y + S * (0.08 + i * 0.19), W - S * 0.24, S * 0.16); }
      c.fillStyle = '#c9973f'; for (const rx of [x + S * 0.03, x + W - S * 0.11]) { rr(c, rx, y + S * 0.04, S * 0.08, Hh - S * 0.08, S * 0.03); c.fill(); ink(c, S); }
      break;
    }
    case 'mine-lift': {
      gshadow(c, x, y + S * 0.1, W, Hh, S);
      c.fillStyle = lg(c, 0, y, 0, y + Hh, '#8a6038', '#5a3d22'); rr(c, x, y, W, Hh, S * 0.08); c.fill(); ink(c, S);
      c.fillStyle = '#17110d'; rr(c, x + S * 0.22, y + S * 0.22, W - S * 0.44, Hh - S * 0.44, S * 0.05); c.fill(); ink(c, S);
      const ph = e.icon ? 0.3 : Math.sin(((e.down ? e.anim2 : e.pair && e.pair.anim2) || 0) * 3) * 0.5 + 0.5;
      c.fillStyle = `rgba(201,151,63,${0.4 + 0.5 * ph})`; rr(c, x + S * 0.4, y + S * 0.45, W - S * 0.8, Hh - S * 0.85, S * 0.05); c.fill(); ink(c, S);
      c.strokeStyle = INK; c.lineWidth = lw(S); for (let i = 1; i < 4; i++) { const bx = x + S * 0.4 + (W - S * 0.8) * i / 4; c.beginPath(); c.moveTo(bx, y + S * 0.45); c.lineTo(bx, y + Hh - S * 0.4); c.stroke(); }
      if (e.down || e.icon) {
        const wy = y - S * 0.25;
        rod([[cx, wy], [cx, y + S * 0.45]], '#3a3532', S * 0.03);
        rod([[x + S * 0.12, y + Hh - S * 0.08], [cx - S * 0.3, wy + S * 0.1]], '#8a6038', S * 0.11); rod([[x + W - S * 0.12, y + Hh - S * 0.08], [cx + S * 0.3, wy + S * 0.1]], '#6b4626', S * 0.11);
        rod([[cx - S * 0.5, y + Hh * 0.45], [cx + S * 0.5, y + Hh * 0.45]], '#7a5530', S * 0.08);
        wheel(c, cx, wy, S * 0.4, (e.anim2 || 0) * 4, S, '#c9973f', '#8a6a3a');
      }
      break;
    }
    case 'signal-lamp': {
      const lit = !e.icon && e.lit, gy = cy - S * 0.2;
      c.fillStyle = 'rgba(10,14,8,.3)'; c.beginPath(); c.ellipse(cx + S * 0.1, cy + S * 0.3, S * 0.3, S * 0.14, 0, 0, 7); c.fill();
      cyl(c, cx, cy + S * 0.3, S * 0.2, S * 0.18, S, '#5a524a', '#3a3532');
      rod([[cx, cy + S * 0.1], [cx, gy + S * 0.15]], '#c9973f', S * 0.07);
      c.fillStyle = lit ? lg(c, 0, gy - S * 0.24, 0, gy + S * 0.24, '#fff6d0', '#f0b44a') : lg(c, 0, gy - S * 0.24, 0, gy + S * 0.24, '#9aa29c', '#4b524d'); c.beginPath(); c.arc(cx, gy, S * 0.23, 0, 7); c.fill(); ink(c, S);
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.04; c.beginPath(); c.ellipse(cx, gy, S * 0.09, S * 0.23, 0, 0, 7); c.moveTo(cx - S * 0.23, gy); c.lineTo(cx + S * 0.23, gy); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(cx - S * 0.09, gy - S * 0.1, S * 0.06, S * 0.04, -0.5, 0, 7); c.fill();
      if (lit) glow(c, cx, gy, S * (1.2 + (1 - sunlight()) * 1.6), 0.55 + (1 - sunlight()) * 0.3, '255,214,130');
      break;
    }
    case 'water-wheel': {
      const [dx, dy] = DIRS[e.dir || 0], wx = cx + dx * S * 0.3, wy = cy + dy * S * 0.3, a = (e.icon ? 0.3 : time * 1.6) * (dx || dy);
      c.fillStyle = lg(c, 0, y, 0, y + Hh, '#8a6038', '#5a3d22'); rr(c, x, y, W, Hh, S * 0.08); c.fill(); ink(c, S);
      c.fillStyle = '#9a6d3f'; for (let k = 0; k < 8; k++) { const q = a + k * Math.PI / 4; c.save(); c.translate(wx + Math.cos(q) * S * 0.4, wy + Math.sin(q) * S * 0.4); c.rotate(q); rr(c, -S * 0.07, -S * 0.1, S * 0.14, S * 0.2, S * 0.02); c.fill(); ink(c, S); c.restore(); }
      wheel(c, wx, wy, S * 0.38, a, S, '#c9973f', '#9a6d3f');
      break;
    }
    case 'tree-nursery': {
      gshadow(c, x, y + S * 0.1, W, Hh, S);
      c.fillStyle = lg(c, 0, y, 0, y + Hh, '#8a6a44', '#5a4028'); rr(c, x, y, W, Hh, S * 0.1); c.fill(); ink(c, S);
      for (let j = 0; j < 3; j++) {
        const by = y + S * (0.5 + j * 0.85); c.fillStyle = '#3b2a1a'; rr(c, x + S * 0.2, by, W - S * 0.4 - (j ? 0 : S * 0.75), S * 0.34, S * 0.06); c.fill(); ink(c, S);
        for (let i = 0; i < (j ? 5 : 4); i++) { const tx = x + S * (0.45 + i * 0.5), g = (0.55 + j * 0.22) * (0.92 + 0.08 * Math.sin(time * 1.5 + i + j * 2)), ty2 = by + S * 0.12; c.strokeStyle = '#5a3d22'; c.lineWidth = S * 0.06; c.beginPath(); c.moveTo(tx, ty2 + S * 0.08); c.lineTo(tx, ty2 - S * 0.25 * g); c.stroke(); c.fillStyle = j % 2 ? '#5f9a46' : '#4d8a3a'; c.beginPath(); c.arc(tx, ty2 - S * 0.3 * g, S * 0.2 * g, 0, 7); c.fill(); ink(c, S); c.fillStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(tx - S * 0.05 * g, ty2 - S * 0.36 * g, S * 0.07 * g, 0, 7); c.fill(); }
      }
      cyl(c, x + W - S * 0.48, y + S * 0.78, S * 0.26, S * 0.4, S, '#7c8f9a', '#4c5a64', '#3d86b8');
      break;
    }
    case 'reclaimer': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.3, W, Hh - S * 0.3, S * 0.65, S, '#98a074', '#6c7450', '#7e8660', '#4a4f34', 0.12);
      const ry = b.ty + b.th / 2, R = Math.min(W, b.th) * 0.38;
      c.fillStyle = '#3c2c1c'; c.beginPath(); c.ellipse(cx, ry, R, R * 0.85, 0, 0, 7); c.fill(); ink(c, S);
      c.save(); c.translate(cx, ry); c.scale(1, 0.85); c.rotate(e.working ? time * 2 : 0);
      for (let k = 0; k < 3; k++) { c.rotate(Math.PI * 2 / 3); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(R * 0.5, R * 0.3, R * 0.88, 0); c.strokeStyle = INK; c.lineWidth = S * 0.2; c.lineCap = 'round'; c.stroke(); c.strokeStyle = '#d6c49a'; c.lineWidth = S * 0.11; c.stroke(); }
      c.restore(); c.fillStyle = '#c9973f'; c.beginPath(); c.arc(cx, ry, S * 0.12, 0, 7); c.fill(); ink(c, S);
      c.fillStyle = '#2b241c'; rr(c, cx - S * 0.5, b.fy + b.H * 0.35, S * 1.0, b.H * 0.65, S * 0.05); c.fill(); ink(c, S);
      c.fillStyle = '#5f9a46'; for (const o of [-0.25, 0, 0.25]) { c.beginPath(); c.arc(cx + o * S, b.fy + b.H * 0.85, S * 0.1, Math.PI, 0); c.fill(); }
      c.fillStyle = e.working ? '#7fe08a' : '#3c4a34'; c.beginPath(); c.arc(x + S * 0.3, b.fy + b.H * 0.4, S * 0.08, 0, 7); c.fill(); ink(c, S);
      break;
    }
    default: {
      // the rivals' buildings wear their colour; a gold trim marks a camp that has joined you
      const r = rivalOf(e.rid), col = (r && r.color) || '#9b6bd6', kind = BUILD[e.type].rival, ours = r && r.state === 'assimilated';
      const lite = shade2(col, 0.3), mid = shade2(col, -0.2), dark = shade2(col, -0.55), stone = '#8d8478', stone2 = '#5a5348';
      if (kind === 'hall') {
        gshadow(c, x, y + S * 0.5, W, Hh - S * 0.5, S);
        const b = box(c, x, y + S * 0.7, W, Hh - S * 0.7, S * 1.3, S, mid, dark, stone, stone2, 0.08);
        for (const [ox, oy, R] of [[-1.35, 0.25, 0.75], [1.35, 0.25, 0.75], [0, -0.1, 1.15]]) { const dx2 = cx + ox * S, dy2 = b.ty + b.th * 0.55 + oy * S; c.fillStyle = lg(c, dx2 - R * S, dy2 - R * S, dx2 + R * S, dy2, lite, dark); c.beginPath(); c.ellipse(dx2, dy2, R * S, R * S * 0.4, 0, 0, Math.PI); c.ellipse(dx2, dy2, R * S, R * S * 1.05, 0, Math.PI, 0); c.closePath(); c.fill(); ink(c, S); c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.ellipse(dx2 - R * S * 0.4, dy2 - R * S * 0.55, R * S * 0.22, R * S * 0.12, -0.6, 0, 7); c.fill(); rod([[dx2, dy2 - R * S * 1.05], [dx2, dy2 - R * S * 1.05 - S * 0.3]], '#c9973f', S * 0.05); }
        for (let i = -3; i <= 3; i++) if (i) { c.fillStyle = 'rgba(255,236,190,.95)'; rr(c, cx + i * S * 0.62 - S * 0.12, b.fy + b.H * 0.25, S * 0.24, b.H * 0.4, S * 0.1); c.fill(); ink(c, S); }
        c.fillStyle = '#2b241c'; c.beginPath(); c.moveTo(cx - S * 0.4, b.fy + b.H); c.lineTo(cx - S * 0.4, b.fy + b.H * 0.5); c.arc(cx, b.fy + b.H * 0.5, S * 0.4, Math.PI, 0); c.lineTo(cx + S * 0.4, b.fy + b.H); c.closePath(); c.fill(); ink(c, S);
        if (ours) { c.strokeStyle = '#f2d27a'; c.lineWidth = S * 0.1; rr(c, x + S * 0.1, b.ty + S * 0.1, W - S * 0.2, b.th - S * 0.2, S * 0.06); c.stroke(); }
      } else if (kind === 'works') {
        gshadow(c, x, y + S * 0.4, W, Hh - S * 0.4, S);
        const b = box(c, x, y + S * 0.5, W, Hh - S * 0.5, S * 0.95, S, mid, dark, stone, stone2, 0.05);
        for (let i = 0; i < 3; i++) { const sx = x + W * i / 3; c.fillStyle = lg(c, sx, 0, sx + W / 3, 0, lite, dark); c.beginPath(); c.moveTo(sx + S * 0.04, b.ty + b.th - S * 0.05); c.lineTo(sx + S * 0.04, b.ty + S * 0.1); c.lineTo(sx + W / 3 - S * 0.04, b.ty + b.th - S * 0.05); c.closePath(); c.fill(); ink(c, S); }
        const lit = 0.6 + 0.4 * Math.sin(time * 3 + e.x); for (let i = 0; i < 4; i++) { c.fillStyle = '#2b241c'; rr(c, x + S * 0.25 + i * (W - S * 0.5) / 4 + S * 0.06, b.fy + b.H * 0.3, (W - S * 0.5) / 4 - S * 0.12, b.H * 0.45, S * 0.04); c.fill(); c.fillStyle = `rgba(255,170,80,${lit})`; c.fill(); ink(c, S); }
        cyl(c, x + W - S * 0.5, b.ty + S * 0.45, S * 0.2, S * 1.1, S, '#6b6460', '#3a3330', '#1c1410');
        if (!e.icon) puff(x + W - S * 0.5, b.ty - S * 0.7, 4, 0.35, '70,64,62');
      } else if (kind === 'wall') {
        const b = box(c, px, py + S * 0.3, w, h - S * 0.3, S * 0.5, S, mid, dark, shade2(col, -0.45), shade2(col, -0.7), 0.03);
        for (let i = 0; i < 3; i++) { c.fillStyle = dark; rr(c, px + S * (0.1 + i * 0.31), b.ty - S * 0.12, S * 0.18, S * 0.2, S * 0.02); c.fill(); ink(c, S); }
      } else if (kind === 'outpost') {
        gshadow(c, x + S * 0.2, y + S * 1.2, W - S * 0.3, Hh - S * 1.2, S);
        const by = y + Hh - S * 0.1, ax = cx, ay = y + S * 0.15;
        c.fillStyle = lg(c, x, 0, x + W, 0, lite, mid); c.beginPath(); c.moveTo(x + S * 0.15, by); c.lineTo(ax, ay); c.lineTo(x + W - S * 0.15, by); c.closePath(); c.fill(); ink(c, S);
        c.fillStyle = dark; c.beginPath(); c.moveTo(ax, ay); c.lineTo(x + W - S * 0.15, by); c.lineTo(cx + S * 0.35, by); c.closePath(); c.fill(); ink(c, S);
        c.fillStyle = 'rgba(255,236,190,.92)'; c.beginPath(); c.moveTo(cx - S * 0.3, by); c.lineTo(cx, by - S * 0.9); c.lineTo(cx + S * 0.3, by); c.closePath(); c.fill(); ink(c, S);
        rod([[ax, ay], [ax, ay - S * 0.55]], '#c9973f', S * 0.05); const wv = Math.sin(time * 3 + e.x) * S * 0.04; c.fillStyle = col; c.beginPath(); c.moveTo(ax, ay - S * 0.55); c.lineTo(ax + S * 0.5, ay - S * 0.42 + wv); c.lineTo(ax, ay - S * 0.28); c.closePath(); c.fill(); ink(c, S);
      } else {
        c.fillStyle = 'rgba(10,14,8,.32)'; c.beginPath(); c.ellipse(cx + S * 0.15, y + Hh - S * 0.25, S * 0.7, S * 0.3, 0, 0, 7); c.fill();
        cyl(c, cx, y + Hh - S * 0.3, S * 0.52, S * 1.05, S, stone, stone2, stone2);
        const ty2 = y + Hh - S * 1.35; c.fillStyle = lg(c, cx - S * 0.7, 0, cx + S * 0.7, 0, lite, dark); c.beginPath(); c.ellipse(cx, ty2, S * 0.7, S * 0.28, 0, 0, Math.PI); c.lineTo(cx, ty2 - S * 0.85); c.closePath(); c.fill(); ink(c, S);
        c.fillStyle = '#ffe9b0'; rr(c, cx - S * 0.1, y + Hh - S * 0.95, S * 0.2, S * 0.3, S * 0.1); c.fill(); ink(c, S);
        if (!e.icon) glow(c, cx, y + Hh - S * 0.8, S * 0.5, 0.35, '255,220,150');
      }
    }
  }
  return true;
}
// The late game: megaprojects, the thinking machines, orbital platforms,
// the machines of the other planets and what was learned from the Thren.
function drawTallFar(c, e, px, py, S, time) {
  const w = e.w * S, h = e.h * S, cx = px + w / 2, cy = py + h / 2, t = e.anim || 0, m = S * 0.07, x = px + m, y = py + m, W = w - m * 2, Hh = h - m * 2;
  const rod = (pts, col, wd) => { c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = INK; c.lineWidth = wd + lw(S) * 2; c.stroke(); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); };
  const disc = (dx, dy, rx, ry, fill) => { c.fillStyle = fill; c.beginPath(); c.ellipse(dx, dy, rx, ry, 0, 0, 7); c.fill(); ink(c, S); };
  const lamp = (lx, ly, on, col = '#7fe08a') => disc(lx, ly, S * 0.08, S * 0.08, on ? col : '#3c4038');
  const hazard = (hx, hy, hw, hh) => { c.save(); rr(c, hx, hy, hw, hh, S * 0.03); c.clip(); c.fillStyle = '#e0b030'; c.fillRect(hx, hy, hw, hh); c.fillStyle = '#2a2420'; for (let k = -2; k < hw / (S * 0.3) + 1; k++) { c.beginPath(); c.moveTo(hx + k * S * 0.3, hy); c.lineTo(hx + k * S * 0.3 + S * 0.15, hy); c.lineTo(hx + k * S * 0.3 + S * 0.15 + hh, hy + hh); c.lineTo(hx + k * S * 0.3 + hh, hy + hh); c.fill(); } c.restore(); rr(c, hx, hy, hw, hh, S * 0.03); ink(c, S); };
  switch (e.type) {
    case 'planet-breaker': {
      gshadow(c, x, y + S * 0.5, W, Hh - S * 0.5, S);
      const b = box(c, x, y + S * 0.6, W, Hh - S * 0.6, S * 1.1, S, '#8a5238', '#5a3222', '#6e4430', '#3a2016', 0.1);
      const ry = b.ty + b.th / 2, R = Math.min(W, b.th) * 0.4;
      disc(cx, ry, R, R * 0.88, '#17100c');
      if (e.working && !e.icon) { const g = c.createRadialGradient(cx, ry, 0, cx, ry, R); g.addColorStop(0, 'rgba(255,190,90,.9)'); g.addColorStop(1, 'rgba(255,90,30,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(cx, ry, R, R * 0.88, 0, 0, 7); c.fill(); }
      c.save(); c.translate(cx, ry); c.scale(1, 0.88); c.rotate(e.working ? t * 3 : 0.3);
      for (let k = 0; k < 6; k++) { c.rotate(Math.PI / 3); c.fillStyle = k % 2 ? '#aab4bd' : '#7d8790'; c.beginPath(); c.moveTo(0, 0); c.lineTo(R * 0.28, -R * 0.9); c.lineTo(-R * 0.28, -R * 0.9); c.closePath(); c.fill(); ink(c, S); }
      c.restore(); disc(cx, ry, R * 0.16, R * 0.14, '#c9973f');
      for (const [ox, oy] of [[0.4, 0.4], [W / S - 0.4, 0.4], [0.4, b.th / S - 0.3], [W / S - 0.4, b.th / S - 0.3]]) cyl(c, x + ox * S, b.ty + oy * S, S * 0.22, S * 0.3, S, '#9aa4ad', '#5a646d');
      hazard(x + S * 0.2, b.fy + b.H * 0.62, W - S * 0.4, b.H * 0.26);
      for (let i = 0; i < 5; i++) { c.fillStyle = '#2b241c'; rr(c, x + S * 0.3 + i * (W - S * 0.6) / 5 + S * 0.08, b.fy + b.H * 0.14, (W - S * 0.6) / 5 - S * 0.16, b.H * 0.3, S * 0.04); c.fill(); ink(c, S); }
      if (e.working) glow(c, cx, ry, S * 2.5, 0.8);
      break;
    }
    case 'star-forge': {
      // a ring of magnet towers around a well of light: the beam goes up to the star
      gshadow(c, x, y + S * 0.5, W, Hh - S * 0.5, S);
      const b = box(c, x, y + S * 0.6, W, Hh - S * 0.6, S * 1.0, S, '#5a5068', '#2e283a', '#463e54', '#1c1824', 0.3);
      const ry = b.ty + b.th / 2, R = Math.min(W, b.th) * 0.3, on = e.working && !e.icon;
      disc(cx, ry, R, R * 0.88, '#0c0a12');
      if (on) { const g = c.createRadialGradient(cx, ry, 0, cx, ry, R); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.5, 'rgba(255,200,110,.8)'); g.addColorStop(1, 'rgba(255,140,60,.1)'); c.fillStyle = g; c.beginPath(); c.ellipse(cx, ry, R, R * 0.88, 0, 0, 7); c.fill(); } else if (e.icon) disc(cx, ry, R * 0.55, R * 0.5, '#f2d27a');
      const tw = []; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + (e.working ? t * 0.6 : 0); tw.push([cx + Math.cos(a) * R * 1.45, ry + Math.sin(a) * R * 1.28]); }
      tw.sort((p, q) => p[1] - q[1]); for (const [tx, ty2] of tw) { cyl(c, tx, ty2 + S * 0.1, S * 0.2, S * 0.45, S, '#aab4bd', '#5a646d', e.working ? '#8ce0ff' : '#3b4248'); }
      for (let i = 0; i < 6; i++) lamp(x + S * 0.5 + i * (W - S) / 5, b.fy + b.H * 0.3, e.working && (i + (time * 4 | 0)) % 6 < 3, '#8ce0ff');
      c.fillStyle = '#2b241c'; rr(c, cx - S * 0.5, b.fy + b.H * 0.5, S, b.H * 0.5, S * 0.05); c.fill(); ink(c, S);
      if (on) { c.lineCap = 'butt'; c.strokeStyle = `rgba(255,225,150,${0.45 + Math.sin(t * 8) * 0.15})`; c.lineWidth = S * 0.5; c.beginPath(); c.moveTo(cx, ry); c.lineTo(cx + S * 3, ry - S * 16); c.stroke(); c.strokeStyle = 'rgba(140,224,255,.5)'; c.lineWidth = S * 0.12; c.beginPath(); c.moveTo(cx, ry); c.lineTo(cx + S * 3, ry - S * 16); c.stroke(); }
      break;
    }
    case 'compute-farm': {
      gshadow(c, x, y + S * 0.4, W, Hh - S * 0.4, S);
      const b = box(c, x, y + S * 0.5, W, Hh - S * 0.5, S * 1.2, S, '#3d4552', '#252b34', '#2f3540', '#151a21', 0.06), on = e.working || e.icon, hot = aiGap() > 0;
      for (const o of [0.27, 0.73]) { const fx = x + W * o, fy2 = b.ty + b.th * 0.5, R = S * 0.62; disc(fx, fy2, R, R * 0.85, '#151a21'); c.save(); c.translate(fx, fy2); c.scale(1, 0.85); c.rotate(on && !e.icon ? time * 5 : 0.4); c.fillStyle = '#8a96a4'; for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.ellipse(R * 0.45, 0, R * 0.42, R * 0.16, 0.5, 0, 7); c.fill(); } c.restore(); disc(fx, fy2, S * 0.1, S * 0.09, '#c9973f'); }
      for (let q = 0; q < 4; q++) { const rx = x + S * 0.18 + q * (W - S * 0.36) / 4, rw = (W - S * 0.36) / 4 - S * 0.08; c.fillStyle = '#0b0e13'; rr(c, rx, b.fy + b.H * 0.1, rw, b.H * 0.8, S * 0.04); c.fill(); ink(c, S);
        for (let r = 0; r < 4; r++) { for (let l = 0; l < 3; l++) { const lit = on && hash2(l + q * 7, r, ((time * 6) | 0) % 50) > 0.45; c.fillStyle = lit ? (hot ? '#ff6a5a' : '#6fd6ff') : '#22303c'; c.fillRect(rx + rw * (0.14 + l * 0.27), b.fy + b.H * (0.17 + r * 0.19), rw * 0.17, b.H * 0.07); } } }
      if (on && !e.icon) glow(c, cx, b.fy + b.H * 0.5, S * 1.6, 0.18, hot ? '255,106,90' : '111,214,255');
      break;
    }
    case 'oversight-center': {
      gshadow(c, x, y + S * 0.4, W, Hh - S * 0.4, S);
      const b = box(c, x, y + S * 0.5, W, Hh - S * 0.5, S * 0.95, S, '#efe8d6', '#c4bca8', '#d8d2c4', '#9a9282', 0.1), on = e.working || e.icon;
      const ey = b.ty + b.th * 0.52, look = Math.sin(time * 0.7) * S * 0.22;
      disc(cx, ey, S * 0.95, S * 0.72, '#47505c'); disc(cx, ey, S * 0.7, S * 0.4, '#f2efe6'); disc(cx + look, ey, S * 0.28, S * 0.28, on ? '#2f8f6b' : '#666'); c.fillStyle = '#111'; c.beginPath(); c.arc(cx + look, ey, S * 0.12, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(cx + look - S * 0.08, ey - S * 0.08, S * 0.05, 0, 7); c.fill();
      for (let i = 0; i < 3; i++) { c.fillStyle = on ? '#1f4a3a' : '#2c3038'; rr(c, x + S * 0.2 + i * (W - S * 0.4) / 3 + S * 0.06, b.fy + b.H * 0.15, (W - S * 0.4) / 3 - S * 0.12, b.H * 0.4, S * 0.04); c.fill(); ink(c, S); if (on) { c.strokeStyle = '#7fe08a'; c.lineWidth = lw(S); c.beginPath(); for (let k = 0; k <= 6; k++) { const gx = x + S * 0.2 + i * (W - S * 0.4) / 3 + S * 0.1 + k * ((W - S * 0.4) / 3 - S * 0.2) / 6; c.lineTo(gx, b.fy + b.H * (0.35 + 0.12 * Math.sin(k * 1.7 + i * 2 + (e.icon ? 0 : time * 2)))); } c.stroke(); } }
      c.fillStyle = '#2b241c'; rr(c, cx - S * 0.22, b.fy + b.H * 0.65, S * 0.44, b.H * 0.35, S * 0.04); c.fill(); ink(c, S);
      break;
    }
    case 'platform-helm': {
      gshadow(c, x, y + S * 0.4, W, Hh - S * 0.4, S);
      const b = box(c, x, y + S * 0.5, W, Hh - S * 0.5, S * 0.9, S, '#b3ac9e', '#7d776c', '#a7a093', '#5c564d', 0.2);
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.07; rr(c, x + S * 0.18, b.ty + S * 0.18, W - S * 0.36, b.th - S * 0.36, S * 0.2); c.stroke();
      const dy = b.ty + b.th * 0.55, R = S * 1.1; const dg = c.createRadialGradient(cx - S * 0.35, dy - S * 0.6, S * 0.1, cx, dy - S * 0.2, S * 1.3); dg.addColorStop(0, '#d9f2ff'); dg.addColorStop(0.45, '#4f86a8'); dg.addColorStop(1, '#1d3346');
      c.fillStyle = dg; c.beginPath(); c.ellipse(cx, dy, R, R * 0.42, 0, 0, Math.PI); c.ellipse(cx, dy, R, R * 0.95, 0, Math.PI, 0); c.closePath(); c.fill(); ink(c, S);
      c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = S * 0.04; for (const k of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(cx + k * R, dy - R * 0.8 * (1 - Math.abs(k) * 0.3)); c.quadraticCurveTo(cx + k * R * 1.3, dy - R * 0.2, cx + k * R, dy + R * 0.36); c.stroke(); }
      if (!e.icon) glow(c, cx, dy - S * 0.2, S * 1.3, 0.25, '255,214,130');
      for (let i = 0; i < 6; i++) { c.fillStyle = '#ffd58a'; rr(c, x + S * 0.35 + i * (W - S * 0.7) / 6 + S * 0.08, b.fy + b.H * 0.25, (W - S * 0.7) / 6 - S * 0.16, b.H * 0.3, S * 0.05); c.fill(); ink(c, S); }
      const mx = x + W - S * 0.5, my = b.ty + S * 0.5; rod([[mx, my], [mx, my - S * 1.0]], '#8a8377', S * 0.06); rod([[mx - S * 0.3, my - S * 0.65], [mx + S * 0.3, my - S * 0.65]], '#8a8377', S * 0.05);
      disc(mx, my - S * 1.05, S * 0.09, S * 0.09, '#e8c272'); if (!e.icon && Math.sin(time * 3) > 0.3) glow(c, mx, my - S * 1.05, S * 0.5, 0.9, '255,90,70');
      break;
    }
    case 'rock-snare': {
      gshadow(c, x + S * 0.1, y + S * 0.4, W - S * 0.2, Hh - S * 0.4, S);
      const b = box(c, x + S * 0.15, y + S * 0.5, W - S * 0.3, Hh - S * 0.5, S * 0.55, S, '#9b9488', '#6a645a', '#8f8778', '#4b453d', 0.15);
      const ry = b.ty + b.th * 0.5 - S * 0.1, rad = S * 1.2, spin = e.working ? t * 0.6 : 0;
      c.save(); c.translate(cx, ry); c.scale(1, 0.85); c.rotate(spin);
      c.fillStyle = 'rgba(20,24,30,.55)'; c.beginPath(); c.arc(0, 0, rad, 0, 7); c.fill();
      c.strokeStyle = 'rgba(230,220,200,.6)'; c.lineWidth = S * 0.03; for (let k = -4; k <= 4; k++) { const o = k * rad / 4.5, q = Math.sqrt(Math.max(0, rad * rad - o * o)); c.beginPath(); c.moveTo(o, -q); c.lineTo(o, q); c.moveTo(-q, o); c.lineTo(q, o); c.stroke(); }
      c.beginPath(); c.arc(0, 0, rad, 0, 7); c.strokeStyle = INK; c.lineWidth = S * 0.2; c.stroke(); c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.11; c.stroke();
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; c.fillStyle = '#6a645a'; c.beginPath(); c.arc(Math.cos(a) * rad, Math.sin(a) * rad, S * 0.17, 0, 7); c.fill(); ink(c, S); }
      c.restore();
      const held = e.inv ? ROCKS.filter(k => e.inv[k]) : [];
      held.slice(0, 3).forEach((k, i) => { const s = S * 0.7; c.drawImage(icon(k), cx - s / 2 + (i - (held.length - 1) / 2) * S * 0.55, ry - s / 2, s, s); });
      lamp(x + S * 0.45, b.fy + b.H * 0.5, e.working);
      if (!e.icon && e.caught > 0) glow(c, cx, ry, S * 1.4 * (1 - e.caught), 0.6, '160,220,255');
      break;
    }
    case 'thruster': {
      // engine block on top, two bells pointing south
      gshadow(c, x, y + S * 0.3, W, Hh * 0.62, S);
      for (const nx of [w * 0.3, w * 0.7]) {
        const bx = px + nx, y0 = py + h * 0.58, y1 = py + h - S * 0.1;
        if (e.working && !e.icon) { const fl = S * (1.6 + Math.sin(t * 30 + nx) * 0.25), g = c.createLinearGradient(0, y1, 0, y1 + fl); g.addColorStop(0, 'rgba(240,250,255,.95)'); g.addColorStop(0.3, 'rgba(140,200,255,.75)'); g.addColorStop(1, 'rgba(80,120,255,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(bx - S * 0.42, y1); c.lineTo(bx + S * 0.42, y1); c.lineTo(bx, y1 + fl); c.closePath(); c.fill(); glow(c, bx, y1 + S * 0.3, S * 1.1, 0.5, '150,200,255'); }
        c.fillStyle = lg(c, bx - S * 0.5, 0, bx + S * 0.5, 0, '#8a8377', '#3a342d'); c.beginPath(); c.moveTo(bx - S * 0.24, y0); c.lineTo(bx + S * 0.24, y0); c.lineTo(bx + S * 0.52, y1); c.ellipse(bx, y1, S * 0.52, S * 0.14, 0, 0, Math.PI); c.closePath(); c.fill(); ink(c, S);
        c.strokeStyle = 'rgba(42,32,25,.4)'; c.lineWidth = lw(S); for (const k of [0.35, 0.7]) { c.beginPath(); c.moveTo(bx - S * (0.24 + 0.28 * k), y0 + (y1 - y0) * k); c.lineTo(bx + S * (0.24 + 0.28 * k), y0 + (y1 - y0) * k); c.stroke(); }
      }
      const b = box(c, x + S * 0.08, y + S * 0.35, W - S * 0.16, Hh * 0.6 - S * 0.35, S * 0.7, S, '#a7a093', '#7d776c', '#9b9488', '#4f4a42', 0.1);
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.06; for (const k of [0.3, 0.6]) { c.beginPath(); c.moveTo(x + S * 0.25, b.fy + b.H * k); c.lineTo(x + W - S * 0.25, b.fy + b.H * k); c.stroke(); }
      cyl(c, x + S * 0.55, b.ty + b.th * 0.7, S * 0.3, S * 0.25, S, '#c9973f', '#8a6a3a'); cyl(c, x + W - S * 0.55, b.ty + b.th * 0.7, S * 0.3, S * 0.25, S, '#c9973f', '#8a6a3a');
      if (e.fuel && !e.icon) { const s = S * 0.6; c.drawImage(icon(e.fuel.item), cx - s / 2, b.ty + b.th * 0.5 - s / 2, s, s); }
      break;
    }
    case 'deflector': {
      c.fillStyle = 'rgba(10,14,8,.32)'; c.beginPath(); c.ellipse(cx + S * 0.15, y + Hh - S * 0.35, S * 0.9, S * 0.4, 0, 0, 7); c.fill();
      cyl(c, cx, y + Hh - S * 0.4, S * 0.8, S * 0.5, S, '#9b9488', '#4b453d', '#8f8778');
      const hy = y + Hh - S * 1.0; c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.05; c.beginPath(); c.ellipse(cx, hy + S * 0.1, S * 0.62, S * 0.26, 0, 0, 7); c.stroke();
      c.save(); c.translate(cx, hy); c.rotate((e.aim !== undefined ? e.aim : -Math.PI / 2) + Math.PI / 2);
      c.fillStyle = '#3a342d'; rr(c, -S * 0.1, -S * 0.95, S * 0.2, S * 0.75, S * 0.05); c.fill(); ink(c, S);
      c.fillStyle = lg(c, -S * 0.4, 0, S * 0.4, 0, '#7d776c', '#4b453d'); rr(c, -S * 0.42, -S * 0.32, S * 0.84, S * 0.72, S * 0.2); c.fill(); ink(c, S);
      c.fillStyle = e.working ? '#bff0ff' : '#5f8aa0'; c.beginPath(); c.arc(0, -S * 0.95, S * 0.13, 0, 7); c.fill(); ink(c, S);
      c.restore();
      if (!e.icon && e.status === 'working') glow(c, cx, hy, S * 0.5, 0.35, '120,220,255');
      break;
    }
    case 'drop-chute': {
      gshadow(c, x, y + S * 0.2, W, Hh - S * 0.2, S);
      const b = box(c, x, y + S * 0.25, W, Hh - S * 0.25, S * 0.45, S, '#a7a093', '#7d776c', '#9b9488', '#4f4a42', 0.1), go = e.status === 'working';
      hazard(x + S * 0.14, b.ty + S * 0.14, W - S * 0.28, b.th - S * 0.28);
      const hy = b.ty + b.th / 2; c.fillStyle = '#1a1714'; rr(c, cx - S * 0.45, hy - S * 0.4, S * 0.9, S * 0.8, S * 0.1); c.fill(); ink(c, S);
      c.strokeStyle = go ? '#8fe07a' : '#c9973f'; c.lineWidth = S * 0.08; c.lineCap = 'round'; const a = (time * 1.5) % 1;
      for (let k = 0; k < 2; k++) { const yy = hy - S * 0.25 + ((k * 0.5 + (go ? a : 0)) % 1) * S * 0.36; c.beginPath(); c.moveTo(cx - S * 0.25, yy); c.lineTo(cx, yy + S * 0.18); c.lineTo(cx + S * 0.25, yy); c.stroke(); }
      lamp(x + S * 0.3, b.fy + b.H * 0.55, go); lamp(x + W - S * 0.3, b.fy + b.H * 0.55, go);
      break;
    }
    case 'magma-tap': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const [dx, dy] = DIRS[e.dir || 0];
      const b = box(c, x, y + S * 0.35, W, Hh - S * 0.35, S * 0.7, S, '#666c76', '#3c4048', '#5a5f68', '#2b2e33', 0.1), ry = b.ty + b.th / 2;
      c.fillStyle = '#3a2a22'; rr(c, cx + dx * W * 0.38 - S * 0.25, ry + dy * b.th * 0.38 - S * 0.2, S * 0.5, S * 0.4, S * 0.05); c.fill(); ink(c, S);
      c.strokeStyle = '#c9973f'; c.lineWidth = S * 0.06; c.beginPath(); c.ellipse(cx, ry, S * 0.62, S * 0.52, 0, 0, 7); c.stroke();
      disc(cx, ry, S * 0.46, S * 0.38, '#ff8a2a'); c.fillStyle = '#ffd58a'; c.beginPath(); c.ellipse(cx - S * 0.08 + Math.sin(time * 2 + t) * S * 0.05, ry - S * 0.06, S * 0.2, S * 0.14, 0, 0, 7); c.fill();
      for (let i = 0; i < 5; i++) { c.fillStyle = '#e2571c'; rr(c, x + S * 0.3 + i * (W - S * 0.6) / 5 + S * 0.05, b.fy + b.H * 0.3, (W - S * 0.6) / 5 - S * 0.1, b.H * 0.4, S * 0.03); c.fill(); ink(c, S); }
      if (!e.icon) { glow(c, cx, ry, S * 1.4, 0.5 + Math.sin(time * 3 + t) * 0.15); glow(c, cx, b.fy + b.H * 0.5, S * 0.9, 0.3); }
      break;
    }
    case 'heat-coil': {
      const on = e.on || e.icon;
      gshadow(c, x + S * 0.1, y + S * 0.3, W - S * 0.2, Hh - S * 0.3, S);
      const b = box(c, x + S * 0.1, y + S * 0.3, W - S * 0.2, Hh - S * 0.3, S * 0.42, S, '#8a7a68', '#5e5044', '#7a6a5a', '#3e342c', 0.08);
      c.lineCap = 'round'; for (let j = 0; j < 3; j++) { const yy = b.ty + b.th * (0.25 + j * 0.25); c.beginPath(); c.moveTo(x + S * 0.25, yy); c.lineTo(x + W - S * 0.25, yy); c.strokeStyle = INK; c.lineWidth = S * 0.11; c.stroke(); c.strokeStyle = on ? '#ff7a3a' : '#6a4a3a'; c.lineWidth = S * 0.06; c.stroke(); }
      lamp(cx, b.fy + b.H * 0.5, on, '#ffb060');
      if (e.on && !e.icon) glow(c, cx, cy, S * 1.6, 0.35 + Math.sin(time * 2 + t) * 0.1);
      break;
    }
    case 'lift-cell': {
      const on = e.on || e.icon, bob = e.icon ? 0 : Math.sin(time * 1.5 + t) * S * 0.08, by = cy - S * 0.4 + bob;
      gshadow(c, x + S * 0.15, y + S * 1.0, W - S * 0.3, Hh - S * 1.0, S);
      const b = box(c, x + S * 0.15, y + S * 1.15, W - S * 0.3, Hh - S * 1.15, S * 0.4, S, '#9a8a68', '#6a5c42', '#8a7a5a', '#4a3e2a', 0.08);
      rod([[x + S * 0.4, b.ty + S * 0.15], [cx - S * 0.35, by + S * 0.3]], '#5a4a36', S * 0.03); rod([[x + W - S * 0.4, b.ty + S * 0.15], [cx + S * 0.35, by + S * 0.3]], '#5a4a36', S * 0.03);
      c.fillStyle = on ? lg(c, 0, by - h * 0.34, 0, by + h * 0.34, '#f6ecd0', '#b9a476') : lg(c, 0, by - h * 0.34, 0, by + h * 0.34, '#a89c88', '#6e6452'); c.beginPath(); c.ellipse(cx, by, w * 0.47, h * 0.34, 0, 0, 7); c.fill(); ink(c, S);
      c.strokeStyle = 'rgba(90,70,40,.55)'; c.lineWidth = lw(S); for (const o of [0.14, 0.3]) { c.beginPath(); c.ellipse(cx, by, w * o, h * 0.335, 0, 0, 7); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(cx - w * 0.2, by - h * 0.16, w * 0.12, h * 0.06, -0.4, 0, 7); c.fill();
      lamp(cx, b.fy + b.H * 0.5, on);
      break;
    }
    case 'gas-skimmer': {
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const [dx, dy] = DIRS[e.dir || 0];
      const b = box(c, x, y + S * 0.35, W, Hh - S * 0.35, S * 0.65, S, '#8fa1b5', '#5c6b7c', '#7d8fa3', '#3c4756', 0.1), ry = b.ty + b.th / 2;
      rod([[cx, ry], [cx + dx * W * 0.6, ry + dy * b.th * 0.6]], '#3c4756', S * 0.2);
      disc(cx + dx * W * 0.6, ry + dy * b.th * 0.6, S * 0.2, S * 0.18, '#1a2028');
      disc(cx, ry, S * 0.4, S * 0.34, '#c9973f');
      c.save(); c.translate(cx, ry); c.scale(1, 0.85); c.rotate(e.working && !e.icon ? time * 6 + t : t); for (let k = 0; k < 3; k++) { c.rotate(2.094); c.fillStyle = '#e8eef4'; rr(c, -S * 0.06, 0, S * 0.12, S * 0.34, S * 0.04); c.fill(); ink(c, S); } c.restore();
      for (let i = 0; i < 4; i++) { c.fillStyle = '#2a3340'; rr(c, x + S * 0.3 + i * S * 0.22, b.fy + b.H * 0.3, S * 0.12, b.H * 0.45, S * 0.03); c.fill(); }
      const he = e.inv && e.inv['helium-3'] && !e.icon; cyl(c, x + W - S * 0.4, b.fy + b.H * 0.9, S * 0.16, b.H * 0.55, S, he ? '#a0e6ff' : '#5c6b7c', he ? '#3a8ab8' : '#3c4756');
      break;
    }
    case 'still-engine': {
      const dark = hushed() && !e.icon;
      gshadow(c, x, y + S * 0.3, W, Hh - S * 0.3, S);
      const b = box(c, x, y + S * 0.35, W, Hh - S * 0.35, S * 0.7, S, '#6e6a78', '#444050', '#5e5a66', '#2a2830', 0.14), ry = b.ty + b.th / 2;
      disc(cx, ry, S * 0.66, S * 0.56, '#1e1a24');
      c.save(); c.translate(cx, ry); c.scale(1, 0.85); c.rotate(dark ? 0.3 : time * 0.4 + t); c.strokeStyle = dark ? '#555' : 'rgba(232,182,92,.95)'; c.lineWidth = S * 0.08; c.lineCap = 'round';
      for (let k = 0; k < 3; k++) { c.rotate(2.094); c.beginPath(); c.arc(0, 0, S * 0.45, 0, 1.2); c.stroke(); } c.restore();
      disc(cx, ry, S * 0.16, S * 0.14, dark ? '#333' : '#ffe2a8');
      c.strokeStyle = dark ? '#555' : '#e8b65c'; c.lineWidth = S * 0.05; c.beginPath(); c.moveTo(x + S * 0.3, b.fy + b.H * 0.3); c.lineTo(x + W - S * 0.3, b.fy + b.H * 0.3); c.moveTo(cx, b.fy + b.H * 0.3); c.lineTo(cx, b.fy + b.H * 0.8); c.moveTo(cx - S * 0.3, b.fy + b.H * 0.75); c.arc(cx, b.fy + b.H * 0.75, S * 0.3, Math.PI, 0); c.stroke();
      if (!dark && !e.icon) glow(c, cx, ry, S * 1.1, 0.35 + Math.sin(time * 2 + t) * 0.08, '232,182,92');
      break;
    }
    case 'thren-ward': {
      const dark = hushed() && !e.icon, held = Math.min(1, (e.charge || 0) / THREN.ward.hold);
      disc(cx, cy + S * 0.1, w * 0.46, h * 0.4, '#282e30');
      const stone = i => { const a = i / 8 * 6.283, sx = cx + Math.cos(a) * w * 0.4, sy = cy + S * 0.1 + Math.sin(a) * h * 0.34, hg = S * 0.75; c.fillStyle = 'rgba(10,14,8,.3)'; c.beginPath(); c.ellipse(sx + S * 0.1, sy, S * 0.2, S * 0.08, 0, 0, 7); c.fill(); c.fillStyle = lg(c, sx - S * 0.13, 0, sx + S * 0.13, 0, '#c2bcae', '#625d55'); rr(c, sx - S * 0.13, sy - hg, S * 0.26, hg, S * 0.06); c.fill(); ink(c, S); c.fillStyle = dark ? '#555' : 'rgba(110,214,200,.95)'; rr(c, sx - S * 0.07, sy - hg + S * 0.1, S * 0.14, S * 0.16, S * 0.03); c.fill(); };
      for (const i of [5, 6, 7, 4, 0]) stone(i);
      c.save(); c.translate(cx, cy + S * 0.1); c.scale(1, 0.85); c.rotate(dark ? 0 : -time * (0.6 + held * 2));
      c.strokeStyle = dark ? 'rgba(80,80,80,.6)' : `rgba(${Math.round(110 + held * 120)},${Math.round(214 - held * 120)},${Math.round(200 - held * 120)},.85)`; c.lineWidth = S * 0.08; c.lineCap = 'round';
      for (let k = 0; k < 3; k++) { c.rotate(2.094); c.beginPath(); for (let q = 0; q < 1; q += 0.05) { const r = S * (0.15 + q * 0.85); c.lineTo(Math.cos(q * 4) * r, Math.sin(q * 4) * r); } c.stroke(); }
      c.restore();
      for (const i of [3, 1, 2]) stone(i);
      if (!dark && !e.icon && e.working) glow(c, cx, cy, S * 2.2, 0.3 + held * 0.4, held > 0.7 ? '240,120,90' : '110,214,200');
      break;
    }
    case 'listening-dish': {
      const dark = hushed() && !e.icon, tilt = e.icon ? 0 : Math.sin(time * 0.2 + t) * 0.15;
      gshadow(c, x + S * 0.3, y + S * 1.2, W - S * 0.6, Hh - S * 1.2, S);
      const b = box(c, x + S * 0.7, y + S * 1.7, W - S * 1.4, Hh - S * 1.7, S * 0.55, S, '#9aa0a8', '#6a7078', '#8a8f96', '#4a4e54', 0.08);
      lamp(cx, b.fy + b.H * 0.5, e.working && !dark, '#c9a0ff');
      rod([[cx, b.ty + b.th * 0.5], [cx, cy - S * 0.2]], '#6a7078', S * 0.16);
      c.save(); c.translate(cx, cy - S * 0.45); c.rotate(-0.5 + tilt);
      c.fillStyle = lg(c, -w * 0.45, 0, w * 0.45, 0, '#f4f6f8', '#9aa2ac'); c.beginPath(); c.ellipse(0, 0, w * 0.47, h * 0.3, 0, 0, 7); c.fill(); ink(c, S);
      c.fillStyle = 'rgba(60,70,84,.25)'; c.beginPath(); c.ellipse(S * 0.08, S * 0.05, w * 0.36, h * 0.21, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(42,32,25,.4)'; c.lineWidth = lw(S); c.beginPath(); c.ellipse(0, 0, w * 0.3, h * 0.19, 0, 0, 7); c.stroke();
      c.lineCap = 'round'; c.beginPath(); c.moveTo(-w * 0.2, 0); c.lineTo(0, -h * 0.42); c.lineTo(w * 0.2, 0); c.moveTo(0, 0); c.lineTo(0, -h * 0.42); c.strokeStyle = INK; c.lineWidth = S * 0.09; c.stroke(); c.strokeStyle = '#8a8f96'; c.lineWidth = S * 0.04; c.stroke();
      c.fillStyle = e.working && !dark ? '#c9a0ff' : '#666'; c.beginPath(); c.arc(0, -h * 0.42, S * 0.14, 0, 7); c.fill(); ink(c, S);
      c.restore();
      if (e.working && !dark && !e.icon) glow(c, cx - S * 0.6, cy - S * 1.6, S * 1.2, 0.4 + Math.sin(time * 5) * 0.15, '190,150,255');
      break;
    }
  }
  return true;
}
