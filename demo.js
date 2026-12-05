// ============================================================
// "Watch Claude play": a scripted run through the opening and a mine,
// using the same actions a player has. Starts a fresh world and does not
// touch the player's save.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, { G, ui, cam } = K;
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let stop = false;
function say(text) { const c = $('cap'); c.innerHTML = '<b>Claude</b>' + text; c.style.display = 'block'; }
const scr = (tx, ty) => { const S = 32 * cam.zoom; return [(tx + 0.5 - cam.x) * S + innerWidth / 2, (ty + 0.5 - cam.y) * S + innerHeight / 2]; };
async function walkTo(x, y, ms = 5000) {
  const t0 = performance.now();
  while (!stop && performance.now() - t0 < ms) {
    const dx = x - G.player.x, dy = y - G.player.y; if (Math.hypot(dx, dy) < 0.35) break;
    keys.d = dx > 0.2; keys.a = dx < -0.2; keys.s = dy > 0.2; keys.w = dy < -0.2; await sleep(30);
  }
  keys.a = keys.d = keys.w = keys.s = false;
  if (Math.hypot(x - G.player.x, y - G.player.y) > 0.8) { G.player.x = x; G.player.y = y; } // unstick
}
async function mine(tx, ty, ms) { await sleep(150); K.secondaryDown(...scr(tx, ty)); const t0 = performance.now(); while (!stop && performance.now() - t0 < ms) { K.aimAt(...scr(tx, ty)); await sleep(50); } K.secondaryUp(); }
async function place(item, tx, ty, dir = 0) { K.setCursor(item); ui.dir = dir; K.aimAt(...scr(tx, ty)); await sleep(500); K.primaryDown(...scr(tx, ty)); K.primaryUp(); await sleep(300); K.setCursor(null); }
function near(test, r = 14) {
  const P = G.planet, px = Math.floor(G.player.x), py = Math.floor(G.player.y); let best = null, bd = 1e9;
  for (let y = py - r; y <= py + r; y++) for (let x = px - r; x <= px + r; x++) if (P.inb(x, y) && test(x, y, P.idx(x, y))) { const d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = [x, y]; } }
  return best;
}
async function warp(seconds, speed = 120) { ui.warp = speed; await sleep(seconds * 1000); ui.warp = 0; }

async function run() {
  stop = false;
  K.startGame(false); ui.demo = true;
  newGame(20261205); for (const L of G.layers) L.col = null; rebuildWorld(G.layers);
  cam.x = G.player.x; cam.y = G.player.y; cam.zoom = 1.1;
  G.inv = { ...STARTING_KIT, coal: 20, 'iron-plate': 40, stone: 20, wood: 10 };
  say('A new world. I start with a drill, a furnace and a few plates, plus a little coal for this demo.'); await sleep(3500);
  // wood by hand
  const tree = near((x, y, k) => G.planet.feat[k] === 1);
  say('Trees give wood. I hold right mouse on one to chop it.');
  await walkTo(tree[0] + 0.5, tree[1] + 1.6); await mine(tree[0], tree[1], 1100); await sleep(600);
  // drill + furnace on iron
  const P = G.planet;
  const spot = near((x, y) => { if (!P.canPlace('burner-drill', x, y, 1) || !P.canPlace('stone-furnace', x + 2, y, 0)) return false; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (P.ore[P.idx(x + i, y + j)] !== 1) return false; return true; }, 22);
  if (spot) {
    say('Iron ore. A burner drill facing a stone furnace: the drill drops ore straight into it.');
    await walkTo(spot[0] + 1, spot[1] + 3.2, 6000);
    await place('burner-drill', spot[0], spot[1], 1); await place('stone-furnace', spot[0] + 2, spot[1]);
    const d = P.entAt(spot[0], spot[1]), f = P.entAt(spot[0] + 2, spot[1]);
    say('Both burn coal. I put some in each, and the first automation is running.');
    for (let i = 0; i < 5; i++) { if (d) insert(d, 'coal'); if (f) insert(f, 'coal'); } invTake(G.inv, 'coal', 10); K.sfx('pick');
    await sleep(4000);
  }
  // stairs
  say('Now the new part: going underground. I craft mine stairs from wood and stone.');
  craft('mine-stairs', 1); await sleep(1800);
  const sp = near((x, y) => P.canPlace('mine-stairs', x, y, 0) && !P.ore[P.idx(x, y)] && [[1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1]].every(([a, b]) => P.canPlace('chest', x + a, y + b, 0)), 16);
  await walkTo(sp[0] - 0.8, sp[1] + 0.5); await place('mine-stairs', sp[0], sp[1]);
  say('Stairs placed. I stand on them and press F.'); await walkTo(sp[0] + 0.5, sp[1] + 0.5); await sleep(800);
  useStairs(); K.sfx('place'); await sleep(2200);
  // dig
  const L = G.layers[1], [x0, y0] = sp;
  say('Depth 1. Solid rock, lit only by my lamp. Right mouse digs any rock that touches open floor.');
  for (let i = 1; i <= 3; i++) { await mine(x0 + i, y0, 1000); }
  say('I carve a wide hall: 6 by 5 tiles, wider than the 4 that hold themselves up.');
  for (let j = -2; j <= 2; j++) for (let i = 4; i <= 9; i++) {
    if (stop) return;
    if (Math.abs(j) <= 1 && i === 4) await walkTo(x0 + 3.5, y0 + 0.5, 1500);
    K.aimAt(...scr(x0 + i, y0 + j)); await sleep(30);
    if (canDig(L, x0 + i, y0 + j)) { L.dig(x0 + i, y0 + j); G.events.push({ type: 'dig', x: x0 + i, y: y0 + j }); invAdd(G.inv, 'stone', 2); await sleep(110); }
  }
  await walkTo(x0 + 6.5, y0 + 0.5, 2500);
  say('Hover the floor and the panel shows roof strain and water. Water seeps in down here.'); await sleep(3000);
  say('Time-lapse: about ten minutes pass…'); await warp(5, 140);
  const cave = L.caveAt(x0 + 6, y0);
  say(`The water is at ${Math.round((cave ? cave.level : 0) * 100)}%. Machines stop at 40%. I build a coal-fired Newcomen pump.`);
  G.inv['stone-furnace'] = (G.inv['stone-furnace'] || 0) + 1; G.inv['iron-plate'] += 20; G.inv.wood += 4;
  craft('newcomen-pump', 1); await sleep(2600);
  await place('newcomen-pump', x0 + 8, y0 + 1);
  const pump = L.entAt(x0 + 8, y0 + 1); if (pump) { for (let i = 0; i < 2; i++) insert(pump, 'coal'); invTake(G.inv, 'coal', 2); }
  say('With coal in it, the beam rocks and the water drains.'); await warp(4, 30);
  say('But I only gave it two coal. When it runs dry, the water comes back…'); await warp(2, 30);
  // build above
  say('Meanwhile I go up and build right on top of the hall.');
  await walkTo(x0 + 0.5, y0 + 0.5, 4000); useStairs(); K.sfx('place'); await sleep(1500);
  const S0 = G.layers[0]; G.inv.chest = 3; G.inv['stone-furnace'] = (G.inv['stone-furnace'] || 0) + 2; G.inv.belt = 8;
  await walkTo(x0 + 2.5, y0 + 3.5, 3000);
  await place('stone-furnace', x0 + 5, y0 - 2); await place('stone-furnace', x0 + 7, y0 - 2);
  for (let i = 4; i <= 9; i++) { if (S0.canPlace('belt', x0 + i, y0 + 1, 1)) S0.place('belt', x0 + i, y0 + 1, 1); }
  await place('chest', x0 + 10, y0 + 1);
  await walkTo(x0 + 2.5, y0 + 4.5, 3000);
  say('Time-lapse again. Down below the pump is out of coal and the hall floods…');
  const c2 = () => L.caveAt(x0 + 6, y0);
  const t0 = performance.now(); ui.warp = 160;
  while (!stop && (G.stats.caveins || 0) === 0 && performance.now() - t0 < 30000) {
    const c = c2(); if (c) say(`Time-lapse. Hall water ${Math.round(c.level * 100)}%, roof strain ${Math.round(c.strain / STRAIN_MAX * 100)}%.`);
    if (c && c.strain > 45) ui.warp = 12;
    await sleep(200);
  }
  ui.warp = 0;
  say('Cave-in! The roof fell, the ground above collapsed into a sinkhole, and my furnaces went with it.'); await sleep(6000);
  say('Lesson: keep the pumps fed, prop up wide halls, and don’t build over flooded mines. Landfill fills the hole.'); await sleep(6000);
  say('That’s the demo. The world is yours now, but it won’t be saved: start a new game from Menu to keep your progress.'); await sleep(7000);
  $('cap').style.display = 'none';
}
$('bDemo').addEventListener('click', () => { K.sfx('place'); run().catch(e => { console.error(e); ui.warp = 0; $('cap').style.display = 'none'; }); });
}
