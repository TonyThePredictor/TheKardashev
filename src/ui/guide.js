// The guided first hour: each early milestone gets small steps with counters, the
// exact key or gesture for the player's device, and a marker on the map that shows
// where to go. Ore patches near the player carry name labels while they matter.
// Loaded after render.js (draws on its canvas) and before ui.js (which renders the card).

const _n = (o, k) => (o && o[k]) || 0;
const _ents = (type) => { let n = 0; for (const w of G.worlds) for (const L of w.layers) for (const e of L.ents.values()) if (e.type === type) n++; return n; };
const _fuelled = (type) => { for (const w of G.worlds) for (const L of w.layers) for (const e of L.ents.values()) if (e.type === type && e.fuel && e.fuel.n > 0) return 1; return 0; };

// how: words for each way of playing. mouse / touch / pad
const HOW = {
  mine:  { mouse: 'Hold right mouse', touch: 'Press and hold', pad: 'Hold X' },
  place: { mouse: 'Left click', touch: 'Tap', pad: 'Press A' },
  open:  { mouse: 'Left click it', touch: 'Tap it', pad: 'Point and press A' },
  drag:  { mouse: 'Drag with left mouse', touch: 'Tap tile by tile', pad: 'Hold A and walk' },
  craft: { mouse: 'Press E', touch: 'Tap Craft', pad: 'Press Start' },
  tech:  { mouse: 'Press T', touch: 'Tap ☰ then Research', pad: 'Press Back' },
  stairs:{ mouse: 'Press F', touch: 'Tap the stairs button', pad: 'Press Y' },
  rotate:{ mouse: 'Press R', touch: 'Tap Rotate', pad: 'Pull RT' },
};

// target: what the map marker points at. ore id (world.js ORE_ID), 'tree', 'water', or a building type
const GUIDE = {
  hand: { steps: [
      { it: 'stone', text: 'Mine stone', n: g => _n(g.stats.hand, 'stone'), of: 10, target: { ore: 'stone' }, how: 'mine', where: 'on the pale rocks marked Stone' },
      { it: 'coal', text: 'Mine coal', n: g => _n(g.stats.hand, 'coal'), of: 10, target: { ore: 'coal' }, how: 'mine', where: 'on the black lumps marked Coal' },
      { it: 'wood', text: 'Chop trees', n: g => _n(g.stats.hand, 'wood'), of: 8, target: { tree: true }, how: 'mine', where: 'on a tree' } ],
    why: 'Stone makes furnaces, coal feeds them, wood burns too.' },
  drill: { steps: [
      { it: 'burner-drill', text: 'Place the burner drill on iron', n: g => Math.min(1, _ents('burner-drill')), of: 1, target: { ore: 'iron-ore' }, how: 'place', where: 'on the blue-grey ore marked Iron ore. Pick the drill from the hotbar first' },
      { it: 'coal', text: 'Give it coal', n: g => _fuelled('burner-drill'), of: 1, target: { ent: 'burner-drill' }, how: 'open', where: 'then put coal in its fuel slot' },
      { it: 'iron-ore', text: 'Let it dig iron ore', n: g => _n(g.stats.mined, 'iron-ore'), of: 10, target: { ent: 'burner-drill' }, how: null, where: 'It works on its own while it has coal.' } ],
    why: '' },
  smelt: { steps: [
      { it: 'stone-furnace', text: 'Place a stone furnace at the drill\'s arrow', n: g => Math.min(1, _ents('stone-furnace')), of: 1, target: { ent: 'burner-drill' }, how: 'place', where: 'right where the drill\'s arrow points, so ore drops straight in' },
      { it: 'coal', text: 'Give the furnace coal', n: g => _fuelled('stone-furnace'), of: 1, target: { ent: 'stone-furnace' }, how: 'open', where: 'then put coal in its fuel slot' },
      { it: 'iron-plate', text: 'Smelt iron plates', n: g => _n(g.stats.smelted, 'iron-plate'), of: 30, target: { ent: 'stone-furnace' }, how: 'open', where: 'to take the plates out when you need them' } ],
    why: 'Plates are what almost everything is made of.' },
  copper: { steps: [
      { it: 'burner-drill', text: 'Put a drill and furnace on copper', n: g => _n(g.stats.mined, 'copper-ore') > 0 ? 1 : 0, of: 1, target: { ore: 'copper-ore' }, how: 'place', where: 'on the orange ore marked Copper ore. Craft another drill if you need one' },
      { it: 'copper-plate', text: 'Smelt copper plates', n: g => _n(g.stats.smelted, 'copper-plate'), of: 20, target: { ore: 'copper-ore' }, how: null, where: 'Keep both fires fed with coal.' } ],
    why: 'Copper becomes cable, and cable becomes circuits.' },
  shop: { steps: [
      { it: 'workshop', text: 'Craft a workshop', n: g => Math.min(1, _n(g.inv, 'workshop') + _n(g.stats.built, 'workshop') + _ents('workshop')), of: 1, how: 'craft', where: 'and pick Workshop (a furnace, gears and plates)' },
      { it: 'workshop', text: 'Place it and give it coal', n: g => _fuelled('workshop'), of: 1, how: 'place', where: 'near your furnaces, then open it and put coal in its fuel slot' },
      { it: 'iron-gear', text: 'Pick gears and feed it plates', n: g => Math.min(20, g.stats.shop || 0), of: 20, target: { ent: 'workshop' }, how: 'open', where: 'choose Iron gear wheel, put iron plates in. Later, a burner inserter from a furnace does it for you' } ],
    why: 'A workshop makes parts from the plates you feed it.' },
  deep: { steps: [
      { it: 'mine-stairs', text: 'Craft mine stairs', n: g => Math.min(1, _n(g.inv, 'mine-stairs') + _n(g.stats.built, 'mine-stairs') + _ents('mine-stairs')), of: 1, how: 'craft', where: 'and pick Mine stairs' },
      { it: 'mine-stairs', text: 'Place them and go down', n: g => Math.min(1, g.stats.deepest || 0), of: 1, how: 'stairs', where: 'standing on the stairs' } ],
    why: 'Richer ore and later quartz lie in the layers below.' },
  belts: { steps: [
      { it: 'belt', text: 'Lay transport belts', n: g => _n(g.stats.built, 'belt'), of: 20, how: 'drag', where: 'to lay a line. Corners form on their own' } ],
    why: 'Belts carry ore to furnaces and plates to machines.' },
  steam: { steps: [
      { it: 'offshore-pump', text: 'Offshore pump at the water\'s edge', n: g => Math.min(1, _ents('offshore-pump')), of: 1, target: { water: true }, how: 'place', where: 'on the shore, facing the water' },
      { it: 'boiler', text: 'Boiler next to the pump', n: g => Math.min(1, _ents('boiler')), of: 1, target: { ent: 'offshore-pump' }, how: 'place', where: 'touching the pump\'s pipe end. Feed it coal' },
      { it: 'steam-engine', text: 'Steam engine next to the boiler', n: g => Math.min(1, _ents('steam-engine')), of: 1, target: { ent: 'boiler' }, how: 'place', where: 'touching the boiler\'s steam outlet' },
      { it: 'pole', text: 'A pole to carry the power', n: g => g.power.peak > 0 ? 1 : 0, of: 1, target: { ent: 'steam-engine' }, how: 'place', where: 'beside the engine, then poles out to your machines' } ],
    why: 'Power runs labs, inserters and electric drills.' },
  lab: { steps: [
      { it: 'lab', text: 'Build a lab on power', n: g => Math.min(1, _ents('lab')), of: 1, how: 'place', where: 'within reach of a pole' },
      { it: 'red-science', text: 'Fill it with brass packs', n: g => g.tech.cur || g.tech.done.automation ? 1 : 0, of: 1, target: { ent: 'lab' }, how: 'open', where: 'and put brass packs in. Craft them first' },
      { it: 'red-science', text: 'Research Automation', n: g => g.tech.done.automation ? 1 : 0, of: 1, how: 'tech', where: 'and pick Automation' } ],
    why: 'Research unlocks assembling machines and the next age.' },
};

// how the player is playing right now
function inputMode(pad) { return pad ? 'pad' : document.body.classList.contains('touch') ? 'touch' : 'mouse'; }
// the #gym has its own panel: no milestone guide and no map marker there
function guideFor(goal) { const K = window.KARDASHEV; return goal && !(K && K.ui && K.ui.gym) && GUIDE[goal.id]; }
function guideStep(goal) {
  const gd = guideFor(goal); if (!gd) return null;
  for (let i = 0; i < gd.steps.length; i++) { const s = gd.steps[i]; if (s.n(G) < s.of) return { i, s }; }
  return { i: gd.steps.length - 1, s: gd.steps[gd.steps.length - 1] };
}

// ---------- the map marker ----------
const GUIDE_T = { key: '', at: null, t: 0 };
function findTarget(tg) {
  const P = G.planet, px = Math.floor(G.player.x), py = Math.floor(G.player.y);
  if (tg.ent) { let best = null, bd = 1e9; for (const e of P.ents.values()) if (e.type === tg.ent) { const d = (e.x - px) ** 2 + (e.y - py) ** 2; if (d < bd) { bd = d; best = [e.x + e.w / 2, e.y + e.h / 2, Math.max(e.w, e.h)]; } } return best; }
  const want = tg.ore ? ORE_ID[tg.ore] : 0;
  for (let r = 1; r < 60; r++) {
    let best = null, bd = 1e9;
    for (let y = py - r; y <= py + r; y++) for (let x = px - r; x <= px + r; x++) {
      if (Math.max(Math.abs(x - px), Math.abs(y - py)) !== r || !P.inb(x, y)) continue;
      const i = P.idx(x, y);
      const hit = want ? P.ore[i] === want && !P.grid[i] : tg.tree ? P.feat[i] === 1 : tg.water ? (P.isWater(x, y) && [[1,0],[-1,0],[0,1],[0,-1]].some(([a, b]) => P.inb(x + a, y + b) && !P.isWater(x + a, y + b))) : false;
      if (hit) { const d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = [x + 0.5, y + 0.5, 1]; } }
    }
    if (best) return best;
  }
  return null;
}

// ---------- ore labels ----------
const ORE_LABEL = { t: -1, key: '', list: [] };
function orePatches(x0, y0, x1, y1) {
  const P = G.planet, seen = new Uint8Array((x1 - x0 + 1) * (y1 - y0 + 1)), out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const li = (y - y0) * (x1 - x0 + 1) + (x - x0); if (seen[li]) continue; seen[li] = 1;
    const o = P.ore[P.idx(x, y)]; if (!o || !ORE[o]) continue;
    let sx = 0, sy = 0, n = 0; const st = [x, y], tiles = [];
    while (st.length) { const b = st.pop(), a = st.pop(); sx += a; sy += b; n++; if (n % 3 === 0) tiles.push([a + 0.5, b + 0.5]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = a + dx, d = b + dy; if (c < x0 || c > x1 || d < y0 || d > y1) continue; const lj = (d - y0) * (x1 - x0 + 1) + (c - x0); if (seen[lj] || P.ore[P.idx(c, d)] !== o) continue; seen[lj] = 1; st.push(c, d); } }
    if (n >= 6) { const cx = sx / n + 0.5, cy = sy / n + 0.5; tiles.sort((p, q) => Math.hypot(p[0] - cx, p[1] - cy) - Math.hypot(q[0] - cx, q[1] - cy)); out.push({ it: ORE[o], pts: [[cx, cy], ...tiles.slice(0, 40)] }); }
  }
  return out;
}

// draws over the finished frame. mode: { pad, alt } from ui.js; goal is the current milestone
function drawGuide(goal, mode) {
  if (!G.planet || G.flight) return;
  const S = 32 * cam.zoom, ox = CW / 2 - cam.x * S, oy = CH / 2 - cam.y * S, now = performance.now() / 1000;
  ctx.save(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const st = guideStep(goal), tg = st && st.s.target;
  // ore names: always for the ores the current step needs; all of them early on or while Alt is held
  const early = G.goal < 4, wantOre = tg && tg.ore;
  if (G.player.z === 0 && (early || mode.alt || wantOre)) {
    const x0 = Math.max(0, Math.floor(cam.x - CW / 2 / S)), y0 = Math.max(0, Math.floor(cam.y - CH / 2 / S));
    const x1 = Math.min(G.planet.W - 1, Math.ceil(cam.x + CW / 2 / S)), y1 = Math.min(G.planet.H - 1, Math.ceil(cam.y + CH / 2 / S));
    const key = [G.planet.id, G.planet.z, x0, y0, x1, y1].join();
    if (key !== ORE_LABEL.key || now - ORE_LABEL.t > 2) { ORE_LABEL.key = key; ORE_LABEL.t = now; ORE_LABEL.list = orePatches(x0, y0, x1, y1); }
    ctx.font = '700 14px "Barlow Condensed", sans-serif'; ctx.textBaseline = 'middle';
    for (const p of ORE_LABEL.list) {
      const on = p.it === wantOre; if (!(early || mode.alt || on)) continue;
      const label = ITEMS[p.it] ? ITEMS[p.it].name : p.it, w = ctx.measureText(label).width + 16;
      const hid = (X, Y) => X - w / 2 < 6 || X + w / 2 > CW - 6 || Y < 16 || Y > CH - 16 || (mode.avoid || []).some(r => X + w / 2 > r.left && X - w / 2 < r.right && Y + 11 > r.top && Y - 11 < r.bottom);
      const pt = p.pts.find(q => !hid(ox + q[0] * S, oy + q[1] * S)); if (!pt) continue;
      const X = ox + pt[0] * S, Y = oy + pt[1] * S;
      ctx.fillStyle = 'rgba(24,19,15,.8)'; ctx.strokeStyle = on ? '#e07b39' : 'rgba(201,151,63,.55)'; ctx.lineWidth = on ? 2 : 1;
      ctx.beginPath(); ctx.roundRect(X - w / 2, Y - 11, w, 22, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f3e9d4'; ctx.textAlign = 'center'; ctx.fillText(label, X, Y + 1);
    }
  }
  // the marker: a pulsing ring on the target, or an arrow at the screen edge when it is off screen
  if (tg && !ui_isDemoGuide()) {
    const key = G.goal + ':' + st.i + ':' + Math.floor(G.player.x / 3) + ':' + Math.floor(G.player.y / 3);
    if (key !== GUIDE_T.key || now - GUIDE_T.t > 1) { GUIDE_T.key = key; GUIDE_T.t = now; GUIDE_T.at = findTarget(tg); }
    const at = GUIDE_T.at;
    if (at) {
      const X = ox + at[0] * S, Y = oy + at[1] * S, R = S * (0.55 + at[2] * 0.45), pulse = 0.5 + 0.5 * Math.sin(now * 4);
      if (X > 30 && Y > 30 && X < CW - 30 && Y < CH - 30) {
        ctx.strokeStyle = '#e07b39'; ctx.lineWidth = 3; ctx.shadowColor = 'rgba(224,123,57,.9)'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(X, Y, R, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(232,194,114,${0.4 + 0.5 * pulse})`; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.arc(X, Y, R + 6 + pulse * 4, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        const ay = Y - R - 10 - pulse * 6; ctx.fillStyle = '#e07b39';
        ctx.beginPath(); ctx.moveTo(X, ay); ctx.lineTo(X - 11, ay - 18); ctx.lineTo(X + 11, ay - 18); ctx.closePath(); ctx.fill();
      } else {
        const a = Math.atan2(Y - CH / 2, X - CW / 2), ex = Math.max(44, Math.min(CW - 44, CW / 2 + Math.cos(a) * CW)), ey = Math.max(mode.top || 100, Math.min(CH - (mode.bottom || 120), CH / 2 + Math.sin(a) * CH));
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.globalAlpha = 0.65 + 0.35 * pulse; ctx.fillStyle = '#e07b39';
        ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-10, -14); ctx.lineTo(-4, 0); ctx.lineTo(-10, 14); ctx.closePath(); ctx.fill(); ctx.restore();
        const dist = Math.round(Math.hypot(at[0] - G.player.x, at[1] - G.player.y));
        ctx.font = '700 14px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#f4c49a'; ctx.globalAlpha = 1;
        const nm = tg.ore ? ITEMS[tg.ore].name : tg.ent ? (ITEMS[tg.ent] ? ITEMS[tg.ent].name : tg.ent) : tg.tree ? 'Trees' : 'Water';
        ctx.fillText(`${nm} · ${dist} tiles`, Math.max(80, Math.min(CW - 80, ex - Math.cos(a) * 34)), ey - Math.sin(a) * 34 + 5);
      }
    }
  }
  ctx.restore();
}
const ui_isDemoGuide = () => document.body.classList.contains('demo');

// ---------- the hotbar: grouped by job, only what you have met ----------
// kind (BUILD[].kind) -> group label. Anything not listed goes in "More".
const HOT_GROUPS = [
  ['Move', ['belt', 'splitter', 'inserter', 'chest', 'pipe', 'tank', 'rail', 'road', 'stop', 'trainitem', 'sema', 'lift', 'dock', 'pad', 'stairs', 'prop']],
  ['Make', ['drill', 'furnace', 'assembler', 'lab', 'well', 'chem', 'mpump', 'compute', 'oversight', 'forge', 'breaker', 'booster']],
  ['Power', ['pole', 'pump', 'boiler', 'engine', 'solar', 'accu', 'reactor', 'receiver', 'silo']],
  ['Signals', ['dial', 'combi', 'lamp']],
  ['Weather', ['rod', 'field', 'scrubber']],
  ['Defend', ['wall', 'turret', 'barracks', 'tradepost']],
];
const HOT_GROUP_OF = {}; for (const [g, ks] of HOT_GROUPS) for (const k of ks) HOT_GROUP_OF[k] = g;
function hotGroup(it) { const b = BUILD[it]; return (b && HOT_GROUP_OF[b.kind]) || (it === 'signal-wire' ? 'Signals' : 'More'); }
// met: you hold it, have built or crafted it, research unlocked it, or the guide asks for it now
function hotbarMet(it) {
  if ((G.inv[it] || 0) > 0 || (G.stats.built && G.stats.built[it]) || (G.stats.crafted && G.stats.crafted[it])) return true;
  const r = RECIPES.find(r => r.out[it]); if (!r) return false;
  if (r.tech) return !!G.tech.done[r.tech];
  const st = guideStep(GOALS[G.goal]); if (st && st.s.it === it) return true;
  // later milestones name what they need in their hint
  const g = GOALS[G.goal]; return !!(g && ITEMS[it] && g.hint && g.hint.toLowerCase().includes(ITEMS[it].name.toLowerCase()));
}
function hotbarGrouped(list) {
  const order = HOT_GROUPS.map(g => g[0]).concat('More'), by = {};
  for (const it of list) (by[hotGroup(it)] = by[hotGroup(it)] || []).push(it);
  return order.filter(g => by[g]).map(g => [g, by[g]]);
}
// one line on how to use what is in your hand
function handHint(it) {
  const b = BUILD[it] || {}, k = b.kind;
  const H = { drill: 'Place on ore. Burner drills need coal.', furnace: 'Ore in, plates out. Burner ones need coal.', belt: 'Drag to lay a line. R turns it.', inserter: 'Moves items from behind it to the front. R turns it.', chest: 'Storage. Inserters can fill and empty it.', pole: 'Carries power to anything in its square.', pump: 'Place on the shore, facing the water.', boiler: 'Water and coal in, steam out.', engine: 'Steam in, power out.', lab: 'Needs power and research packs.', assembler: 'Pick a recipe; feed it with inserters.', stairs: 'Stand on them and press F to go down.', splitter: 'Splits or joins two belts.', rail: 'Drag to lay track.' };
  return H[k] || (DESC[it] ? DESC[it].split('. ')[0] + '.' : '');
}
