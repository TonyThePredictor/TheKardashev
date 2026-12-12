// ============================================================
// The diorama view: zoom out on a planet's surface and the map tilts
// back into a slab of land on a dark table. The slab's front face is a
// cut through the ground under the bottom edge of the view: the soil,
// each mine layer with its halls, lamps, water and ore seams.
// It is a CSS 3D transform on the world canvas, so the frame is drawn
// as before; tileAt() runs clicks back through the same transform.
// ============================================================
'use strict';
const DIO = { t: 0, m: null, inv: null, on: false, faceH: 0 };
const dioCut = document.createElement('canvas'); dioCut.id = 'cut';
dioCut.setAttribute('aria-hidden', 'true');
document.body.insertBefore(dioCut, cv.nextSibling);
// where the tilt starts and is complete, as camera zoom
const DIO_Z0 = 0.78, DIO_Z1 = 0.5, DIO_ANGLE = 34, DIO_SHRINK = 0.2;
// Off unless the player turns it on (Menu, "Zoomed out"), or the page is opened with #slab: zooming out gives a flat map.
const DIO_PREF = { on: /slab/.test(location.hash) };
try { if (localStorage.getItem('kardashev-slab') === 'on') DIO_PREF.on = true; } catch (e) { /* no storage */ }
function setSlab(on) { DIO_PREF.on = !!on; try { localStorage.setItem('kardashev-slab', on ? 'on' : 'off'); } catch (e) { /* no storage */ } }
function dioWanted(ui) {
  const P = G.planet;
  return DIO_PREF.on && NIGHT.on && GFX.hd && ui.started !== false && !P.plat && P.z === 0 && !G.flight && !ui.system && !GFX.lite;
}
function dioMatrix(t) {
  // perspective about the screen centre, tilt back about a line low on the screen, and shrink so the front face fits
  const ox = CW / 2, oy = CH * 0.62, a = (CH > CW ? 24 : DIO_ANGLE) * t, s = 1 - DIO_SHRINK * t, d = Math.max(CW, CH) * 1.5;
  const per = new DOMMatrix(); per.m34 = -1 / d;
  return new DOMMatrix().translate(ox, oy - CH * 0.1 * t).multiply(per).rotate(a, 0, 0).scale(s, s).translate(-ox, -oy);
}
// canvas (CSS px) -> screen, and back
function dioProject(x, y) { if (!DIO.m) return [x, y]; const p = DIO.m.transformPoint(new DOMPoint(x, y, 0, 1)); return [p.x / p.w, p.y / p.w]; }
function dioUnproject(X, Y) {
  const h = DIO.inv; if (!h) return [X, Y];
  const x = h[0] * X + h[1] * Y + h[2], y = h[3] * X + h[4] * Y + h[5], w = h[6] * X + h[7] * Y + h[8];
  return [x / w, y / w];
}
function inv3(m) { // 3x3, row-major
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
function dioFrame(ui, time) {
  const want = dioWanted(ui) ? Math.max(0, Math.min(1, (DIO_Z0 - cam.zoom) / (DIO_Z0 - DIO_Z1))) : 0;
  DIO.t += (want - DIO.t) * 0.18; if (Math.abs(want - DIO.t) < 0.002) DIO.t = want;
  const on = DIO.t > 0.001;
  if (!on) {
    if (DIO.on) { cv.style.transform = ''; dioCut.style.display = 'none'; document.body.classList.remove('dio'); DIO.m = DIO.inv = null; DIO.on = false; }
    return;
  }
  if (!DIO.on) { document.body.classList.add('dio'); dioCut.style.display = 'block'; DIO.on = true; }
  const m = dioMatrix(DIO.t); DIO.m = m;
  cv.style.transformOrigin = '0 0'; cv.style.transform = m.toString();
  // the plane z=0 as a homography: (x, y, 1) -> (X w, Y w, w)
  DIO.inv = inv3([m.m11, m.m21, m.m41, m.m12, m.m22, m.m42, m.m14, m.m24, m.m44]);
  // the front face hangs from the canvas's bottom edge, turned down to face the viewer
  const fh = Math.round(Math.min(190, CH * 0.24)); DIO.faceH = fh;
  const fm = m.multiply(new DOMMatrix().translate(0, CH).rotate(-90, 0, 0));
  dioCut.style.transformOrigin = '0 0'; dioCut.style.transform = fm.toString();
  dioCut.style.width = CW + 'px'; dioCut.style.height = fh + 'px';
  const W = Math.round(CW * DPR), H = Math.round(fh * DPR); if (dioCut.width !== W || dioCut.height !== H) { dioCut.width = W; dioCut.height = H; }
  drawCut(dioCut.getContext('2d'), fh, time);
}
// the cut: one column per tile across the view, one band per layer
const CUT_ROCK = [['#4a3a3c', '#3d3036'], ['#3f3240', '#342a38'], ['#2f2838', '#28222f'], ['#221d2a', '#1c1823']];
function drawCut(c, fh, time) {
  const P0 = G.planet, S = 32 * cam.zoom, ox = CW / 2 - cam.x * S;
  c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, CW, fh);
  const L = G.layers || [P0], n = Math.min(L.length - 1, DEPTHS), soil = fh * 0.16, band = (fh - soil) / Math.max(1, n);
  const yb = Math.min(P0.H - 1, Math.floor(cam.y + CH / 2 / S)), x0 = Math.max(0, Math.floor(cam.x - CW / 2 / S) - 1), x1 = Math.min(P0.W - 1, Math.ceil(cam.x + CW / 2 / S) + 1);
  // soil: the surface's own colour darkened, then a root line
  const sg = c.createLinearGradient(0, 0, 0, soil); sg.addColorStop(0, '#5a4234'); sg.addColorStop(1, '#3f3030'); c.fillStyle = sg; c.fillRect(0, 0, CW, soil);
  c.fillStyle = 'rgba(160,190,255,.22)'; c.fillRect(0, 0, CW, 1.5);
  for (let d = 1; d <= n; d++) {
    const P = L[d], y0 = soil + (d - 1) * band, rk = CUT_ROCK[Math.min(d, 3)];
    const g = c.createLinearGradient(0, y0, 0, y0 + band); g.addColorStop(0, rk[0]); g.addColorStop(1, rk[1]); c.fillStyle = g; c.fillRect(0, y0, CW, band);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, y0, CW, 1);
    if (!P) continue;
    // a hall shows in the cut when it reaches within a few rows of the front
    for (let x = x0; x <= x1; x++) {
      const px = ox + x * S; let hall = -1;
      for (let k = 0; k < 7 && hall < 0; k++) { const yy = yb - k; if (yy < 0) break; const i = yy * P.W + x; if (P.tile[i] === T_FLOOR || P.tile[i] === T_PIT) hall = i; }
      if (hall >= 0) {
        const top = y0 + band * 0.2, h = band * 0.66, comp = P.comp[hall], lv = comp >= 0 && P.comps[comp] ? P.comps[comp].level : 0;
        const hg = c.createLinearGradient(0, top, 0, top + h); hg.addColorStop(0, '#07050a'); hg.addColorStop(1, '#1a1420'); c.fillStyle = hg; c.fillRect(px, top, S + 0.6, h); c.fillStyle = 'rgba(150,120,110,.45)'; c.fillRect(px, top + h - 1.5, S + 0.6, 1.5);
        if (lv > 0.02) { c.fillStyle = `rgba(60,140,200,${0.55 + lv * 0.3})`; c.fillRect(px, top + h * (1 - Math.min(1, lv)), S + 0.6, h * Math.min(1, lv)); c.fillStyle = 'rgba(170,220,255,.5)'; c.fillRect(px, top + h * (1 - Math.min(1, lv)), S + 0.6, 1); }
      } else {
        const i = yb * P.W + x, o = P.ore[i];
        if (o && ORE_COL[o]) { const h = hash2(x, d, 5); c.fillStyle = ORE_COL[o][1]; c.globalAlpha = 0.75; c.beginPath(); c.ellipse(px + S * (0.3 + h * 0.4), y0 + band * (0.3 + hash2(x, d, 6) * 0.4), S * 0.32, Math.max(2, band * 0.12), 0, 0, 7); c.fill(); c.globalAlpha = 1; }
      }
    }
    // light in the halls: lamps, stairs and running machines near the front
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const e of P.ents.values()) {
      if (e.x + e.w < x0 || e.x > x1 || e.y + e.h < yb - 7 || e.y > yb) continue;
      const lit = e.k === 'stairs' || (e.k === 'lamp' && e.lit) || e.status === 'working';
      if (!lit) continue;
      const cx = ox + (e.x + e.w / 2) * S, cy = y0 + band * 0.5, r = S * (e.k === 'lamp' ? 3 : e.w + 1.2), fl = 1 + Math.sin(time * 7 + e.x) * 0.03;
      const gg = c.createRadialGradient(cx, cy, 0, cx, cy, r * fl); gg.addColorStop(0, 'rgba(255,190,110,.55)'); gg.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = gg; c.fillRect(cx - r, y0, r * 2, band);
    }
    c.restore();
  }
  // the engineer's own lamp when they are standing near the front edge underground is shown by the layer itself; shade the face's lower edge
  const sh = c.createLinearGradient(0, fh * 0.6, 0, fh); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = sh; c.fillRect(0, fh * 0.6, CW, fh * 0.4);
  // edge light along the top of the cut
  c.fillStyle = 'rgba(255,190,120,.12)'; c.fillRect(0, soil - 1, CW, 1);
}
