// The guided first hour: each early milestone gets small steps with counters, the
// exact key or gesture for the player's device, and a marker on the map that shows
// where to go. Ore patches near the player carry name labels while they matter.
// Loaded after render.js (draws on its canvas) and before ui.js (which renders the card).

const _n = (o, k) => (o && o[k]) || 0;
const _ents = (type) => { let n = 0; for (const w of G.worlds) for (const L of w.layers) for (const e of L.ents.values()) if (e.type === type) n++; return n; };
// a burner drill with a furnace at its arrow: 1, or 2 when both have fuel
const _fedFurnace = () => { let best = 0; for (const w of G.worlds) for (const L of w.layers) for (const e of L.ents.values()) {
  if (e.type !== 'burner-drill') continue; const f = outTarget(L, e); if (!f || BUILD[f.type].kind !== 'furnace') continue;
  best = Math.max(best, e.fuel && e.fuel.n > 0 && f.fuel && f.fuel.n > 0 ? 2 : 1); } return best; };
const _fuelled = (type) => { for (const w of G.worlds) for (const L of w.layers) for (const e of L.ents.values()) if (e.type === type && e.fuel && e.fuel.n > 0) return 1; return 0; };

// how: words for each way of playing. mouse / touch / pad
const HOW = {
  mine:  { mouse: 'Hold right mouse', touch: 'Press and hold', pad: 'Hold X' },
  place: { mouse: 'Left click', touch: 'Tap', pad: 'Press A' },
  open:  { mouse: 'Left click it', touch: 'Tap it', pad: 'Point and press A' },
  drag:  { mouse: 'Drag with left mouse', touch: 'Drag', pad: 'Hold A and walk' },
  craft: { mouse: 'Press E', touch: 'Tap Craft', pad: 'Press Start' },
  tech:  { mouse: 'Press T', touch: 'Tap ☰ then Research', pad: 'Press Back' },
  stairs:{ mouse: 'Press F', touch: 'Tap Go down', pad: 'Press Y' },
  rotate:{ mouse: 'Press R', touch: 'Tap Rotate', pad: 'Pull RT' },
};
// controller buttons by the names printed on the pad in hand (controls.js knows which one it is)
const PAD_WORDS = { ps: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', RT: 'R2', Start: 'Options', Back: 'Create' }, xbox: { Start: 'Menu', Back: 'View' } };
function padWords(t) { const c = window.KARDASHEV && window.KARDASHEV.controls, w = PAD_WORDS[c ? c.state.pad : 'xbox']; return t.replace(/\b(A|B|X|Y|LB|RB|RT|Start|Back)\b/g, b => w[b] || b); }
for (const h of Object.values(HOW)) { const t = h.pad; Object.defineProperty(h, 'pad', { get: () => padWords(t) }); }

// target: what the map marker points at. ore id (world.js ORE_ID), 'tree', 'water', or a building type
const GUIDE = {
  hand: { steps: [
      { it: 'coal', text: 'Mine coal', n: g => _n(g.stats.hand, 'coal'), of: 5, target: { ore: 'coal' }, how: 'mine', where: 'on coal' },
      { it: 'stone', text: 'Mine stone', n: g => _n(g.stats.hand, 'stone'), of: 5, target: { ore: 'stone' }, how: 'mine', where: 'on stone' } ],
    why: 'Coal is fuel. Stone makes furnaces.' },
  // the drill stops after one ore with nothing at its arrow, so the furnace you start with goes there now, not a milestone later
  drill: { steps: [
      { it: 'burner-drill', text: 'Place the drill on iron ore', n: g => Math.min(1, _ents('burner-drill')), of: 1, target: { ore: 'iron-ore' }, how: 'place', where: 'the drill in the hotbar, then the iron ore' },
      { it: 'stone-furnace', text: 'Put the furnace at its arrow', n: () => _fedFurnace() ? 1 : 0, of: 1, target: { ent: 'burner-drill' }, how: 'place', where: 'the furnace, then the tile the arrow points at' },
      { it: 'coal', text: 'Give both fuel', n: () => _fedFurnace() === 2 ? 1 : 0, of: 1, target: { ent: 'burner-drill' }, how: 'open', where: 'each one and add coal or wood' },
      { it: 'iron-ore', text: 'Let it dig iron ore', n: g => _n(g.stats.mined, 'iron-ore'), of: 10, target: { ent: 'burner-drill' }, how: null, where: 'It drops the ore into the furnace.' } ],
    why: '' },
  smelt: { steps: [
      { it: 'stone-furnace', text: 'Put a furnace at the drill\'s arrow', n: () => _fedFurnace() ? 1 : 0, of: 1, target: { ent: 'burner-drill' }, how: 'place', where: 'so the ore drops in' },
      { it: 'coal', text: 'Keep the furnace fuelled', n: g => _fuelled('stone-furnace'), of: 1, target: { ent: 'stone-furnace' }, how: 'open', where: 'and add coal or wood' },
      { it: 'iron-plate', text: 'Smelt iron plates', n: g => _n(g.stats.smelted, 'iron-plate'), of: 30, target: { ent: 'stone-furnace' }, how: 'open', where: 'to take the plates' } ],
    why: 'Almost everything is made from plates.' },
  copper: { steps: [
      { it: 'burner-drill', text: 'Put a drill and furnace on copper', n: g => _n(g.stats.mined, 'copper-ore') > 0 ? 1 : 0, of: 1, target: { ore: 'copper-ore' }, how: 'place', where: 'on the orange copper ore' },
      { it: 'copper-plate', text: 'Smelt copper plates', n: g => _n(g.stats.smelted, 'copper-plate'), of: 20, target: { ore: 'copper-ore' }, how: null, where: 'Keep both furnaces fed with coal.' } ],
    why: 'Copper makes cable. Cable makes circuits.' },
  shop: { steps: [
      { it: 'workshop', text: 'Craft a workshop', n: g => Math.min(1, _n(g.inv, 'workshop') + _n(g.stats.built, 'workshop') + _ents('workshop')), of: 1, how: 'craft', where: 'and pick Workshop' },
      { it: 'workshop', text: 'Place it and give it coal', n: g => _fuelled('workshop'), of: 1, how: 'place', where: 'near your furnaces, then add coal' },
      { it: 'iron-gear', text: 'Make 20 parts in it', n: g => Math.min(20, g.stats.shop || 0), of: 20, target: { ent: 'workshop' }, how: 'open', where: 'pick Iron gear wheel and add iron plates' } ],
    why: 'A workshop turns plates into parts.' },
  deep: { steps: [
      { it: 'mine-stairs', text: 'Craft mine stairs', n: g => Math.min(1, _n(g.inv, 'mine-stairs') + _n(g.stats.built, 'mine-stairs') + _ents('mine-stairs')), of: 1, how: 'craft', where: 'and pick Mine stairs' },
      { it: 'mine-stairs', text: 'Place them and go down', n: g => Math.min(1, g.stats.deepest || 0), of: 1, how: 'stairs', where: 'next to the stairs' } ],
    why: 'Richer ore lies deeper down.' },
  belts: { steps: [
      { it: 'belt', text: 'Lay transport belts', n: g => _n(g.stats.built, 'belt'), of: 20, how: 'drag', where: 'to lay a line' } ],
    why: 'Belts move items between machines.' },
  steam: { steps: [
      { it: 'offshore-pump', text: 'Offshore pump at the water\'s edge', n: g => Math.min(1, _ents('offshore-pump')), of: 1, target: { water: true }, how: 'place', where: 'on the shore, facing the water' },
      { it: 'boiler', text: 'Boiler next to the pump', n: g => Math.min(1, _ents('boiler')), of: 1, target: { ent: 'offshore-pump' }, how: 'place', where: 'touching the pump. Give it coal' },
      { it: 'steam-engine', text: 'Steam engine next to the boiler', n: g => Math.min(1, _ents('steam-engine')), of: 1, target: { ent: 'boiler' }, how: 'place', where: 'touching the boiler\'s steam end' },
      { it: 'pole', text: 'A pole to carry the power', n: g => g.power.peak > 0 ? 1 : 0, of: 1, target: { ent: 'steam-engine' }, how: 'place', where: 'by the engine, then more out to your machines' } ],
    why: 'Power runs labs, inserters and electric drills.' },
  lab: { steps: [
      { it: 'lab', text: 'Build a lab on power', n: g => Math.min(1, _ents('lab')), of: 1, how: 'place', where: 'within reach of a pole' },
      { it: 'red-science', text: 'Fill it with brass packs', n: g => g.tech.cur || g.tech.done.automation ? 1 : 0, of: 1, target: { ent: 'lab' }, how: 'open', where: 'and add brass packs' },
      { it: 'red-science', text: 'Research Automation', n: g => g.tech.done.automation ? 1 : 0, of: 1, how: 'tech', where: 'and pick Automation' } ],
    why: 'Research unlocks assembling machines.' },
};

// the milestone line on the card, for people: short, and in the words of the device in use. GOALS[].hint stays the
// agents' text (it names their tools), so a goal missing here shows its hint, cut to the first two sentences.
const GOAL_TIP = {
  hand: m => `${HOW.mine[m]} on coal and stone.`,
  drill: () => 'Put a burner drill on iron ore and the furnace at its arrow. Give both fuel.',
  smelt: () => 'Point a drill into a stone furnace.',
  shop: () => 'Craft a workshop, give it coal and plates, and make 20 parts.',
  deep: m => `Craft mine stairs, place them and go down (${HOW.stairs[m].toLowerCase()}).`,
  lab: m => `Build a lab on power, add brass packs, then research (${HOW.tech[m].toLowerCase()}).`,
  handsoff: () => 'Make 100 parts or packs in machines that only inserters and belts feed.',
  haul: () => 'Power a mine lift and send 100 items up it from below.',
  steelmade: () => 'Make 50 steel plates: 5 iron plates in a stone furnace make one.',
  labhall: () => 'Run six labs at once.',
  loop: () => 'Run labs for 10 minutes on packs that only belts and inserters bring, all the way back to the drills.',
  loopchem: () => 'Same as Closed loop, with chemistry packs.',
  looplogic: () => 'Same as Closed loop, with logic packs.',
  strike: () => 'Research Oil prospecting. Pump 500 crude from a well on a black seep into a tank.',
  rails: () => 'Research Railways and lay 40 rail.',
  relays: () => 'Make 30 relay boards and 20 engine units in assemblers.',
  colony: () => 'After 4 launches, research Colonization and launch a colony pod. It takes 20 people living in homes here.',
  trade: () => 'Reach 64 launches and research Interplanetary trade. Pick a colony as the cargo route in a silo and send what it asks for.',
  seed: () => 'Research Star lifting and Seed ships, build a star-lifting forge, and send a seed ship to a nearby star.',
};
function goalTip(g) {
  if (!g) return '';
  const f = GOAL_TIP[g.id]; if (f) return paceText(g.id, f(inputMode(window.KARDASHEV && window.KARDASHEV.ui && window.KARDASHEV.ui.pad)));
  return String(g.hint || '').split(/(?<=\.)\s/).filter(x => !/kardashev_/.test(x)).slice(0, 2).join(' ');
}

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
  const big = Math.min(3, Math.max(1, Math.min(CH / 800, CW / 1300))); // labels grow with a big screen
  ctx.save(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const st = guideStep(goal), tg = st && st.s.target;
  // ore names: always for the ores the current step needs; all of them early on or while Alt is held
  const early = G.goal < 4, wantOre = tg && tg.ore;
  if (G.player.z === 0 && (early || mode.alt || wantOre)) {
    const x0 = Math.max(0, Math.floor(cam.x - CW / 2 / S)), y0 = Math.max(0, Math.floor(cam.y - CH / 2 / S));
    const x1 = Math.min(G.planet.W - 1, Math.ceil(cam.x + CW / 2 / S)), y1 = Math.min(G.planet.H - 1, Math.ceil(cam.y + CH / 2 / S));
    const key = [G.planet.id, G.planet.z, x0, y0, x1, y1].join();
    if (key !== ORE_LABEL.key || now - ORE_LABEL.t > 2) { ORE_LABEL.key = key; ORE_LABEL.t = now; ORE_LABEL.list = orePatches(x0, y0, x1, y1); }
    ctx.font = `700 ${14 * big}px "Barlow Condensed", sans-serif`; ctx.textBaseline = 'middle';
    for (const p of ORE_LABEL.list) {
      const on = p.it === wantOre; if (!(early || mode.alt || on)) continue;
      const label = ITEMS[p.it] ? ITEMS[p.it].name : p.it, w = ctx.measureText(label).width + 16 * big, h = 11 * big;
      const hid = (X, Y) => X - w / 2 < 6 || X + w / 2 > CW - 6 || Y < 16 || Y > CH - 16 || (mode.avoid || []).some(r => X + w / 2 > r.left && X - w / 2 < r.right && Y + h > r.top && Y - h < r.bottom);
      const pt = p.pts.find(q => !hid(ox + q[0] * S, oy + q[1] * S)); if (!pt) continue;
      const X = ox + pt[0] * S, Y = oy + pt[1] * S;
      ctx.fillStyle = 'rgba(24,19,15,.8)'; ctx.strokeStyle = on ? '#e07b39' : 'rgba(201,151,63,.55)'; ctx.lineWidth = on ? 2 : 1;
      ctx.beginPath(); ctx.roundRect(X - w / 2, Y - h, w, h * 2, 6 * big); ctx.fill(); ctx.stroke();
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
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.scale(big, big); ctx.globalAlpha = 0.65 + 0.35 * pulse; ctx.fillStyle = '#e07b39';
        ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-10, -14); ctx.lineTo(-4, 0); ctx.lineTo(-10, 14); ctx.closePath(); ctx.fill(); ctx.restore();
        const dist = Math.round(Math.hypot(at[0] - G.player.x, at[1] - G.player.y));
        ctx.font = `700 ${14 * big}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#f4c49a'; ctx.globalAlpha = 1;
        const nm = tg.ore ? ITEMS[tg.ore].name : tg.ent ? (ITEMS[tg.ent] ? ITEMS[tg.ent].name : tg.ent) : tg.tree ? 'Trees' : 'Water';
        ctx.fillText(`${nm} · ${dist} tiles`, Math.max(80 * big, Math.min(CW - 80 * big, ex - Math.cos(a) * 34 * big)), ey - Math.sin(a) * 34 * big + 5);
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
// one short line on how to use what is in your hand. Rotating has its own button and key, so it is not spelled out here.
function handHint(it) {
  const b = BUILD[it] || {}, k = b.kind;
  const H = { drill: b.burner ? 'Place on ore. Needs coal.' : 'Place on ore.', furnace: b.burner ? 'Ore in, plates out. Needs coal.' : 'Ore in, plates out.', belt: 'Drag to lay a line.', inserter: 'Moves items from back to front.', chest: 'Stores items.', pole: 'Powers machines in its square.', pump: 'Place on the shore, facing water.', boiler: 'Water and coal in, steam out.', engine: 'Steam in, power out.', lab: 'Needs power and research packs.', assembler: 'Pick a recipe, then feed it.', stairs: 'Go down from here.', splitter: 'Splits or joins belts.', rail: 'Drag to lay track.' };
  if (b.tunnel) return `Two facing the same way, up to ${b.tunnel - 1} apart.`;
  if (H[k]) return H[k];
  const d = DESC[it] ? descOf(it).split('. ')[0].replace(/\.$/, '') + '.' : '';
  return d.length <= 70 ? d : ''; // a long description belongs in the tooltip, not over the map
}
