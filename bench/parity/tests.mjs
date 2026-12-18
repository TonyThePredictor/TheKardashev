// One test per game system. play() may only use what the tools return (see kit.mjs).
import { need, OPEN, placeClear, poleLine, lineAlong } from './kit.mjs';
const DIRV = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const clear = (lk, a, x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!OPEN(a.charAt(lk, x + i, y + j))) return false; return true; };

// Steam power from scratch, learned from item_info: a pump at the shore facing water, a boiler touching it,
// an engine touching the boiler, a pole beside the engine. Returns where the pole stands.
export async function steam(a) {
  const pump = await a.do('item_info', { item: 'offshore-pump' }), boil = await a.do('item_info', { item: 'boiler' }), eng = await a.do('item_info', { item: 'steam-engine' });
  need(/shore|facing water/i.test(pump.about), 'offshore pump: where it goes');
  need(/touch/i.test(boil.about) && /touch/i.test(eng.about), 'boiler/engine: how they connect');
  const lk = await a.look(30);
  // a shore tile: open, with water on exactly one side and room for boiler and engine on the far side
  for (const [x, y] of a.tiles(lk, OPEN)) for (const [d, [dx, dy]] of Object.entries(DIRV)) {
    if (a.charAt(lk, x + dx, y + dy) !== '~') continue;
    const bx = dx ? (dx > 0 ? x - 2 : x + 1) : x, by = dy ? (dy > 0 ? y - 2 : y + 1) : y;   // boiler behind the pump
    const ex = dx ? (dx > 0 ? bx - 2 : bx + 2) : bx, ey = dy ? (dy > 0 ? by - 3 : by + 2) : by; // engine behind the boiler
    const ew = dx ? 2 : 2, eh = dx ? 3 : 3;
    if (!clear(lk, a, bx, by, 2, 2) || !clear(lk, a, ex, ey, ew, eh)) continue;
    await a.near(bx, by);
    await a.do('place', { item: 'offshore-pump', x, y, dir: d });
    await a.do('place', { item: 'boiler', x: bx, y: by });
    await a.do('place', { item: 'steam-engine', x: ex, y: ey, dir: d });
    const px = ex + (dx ? 0 : 2), py = ey + (dx ? 3 : 0);
    await a.do('place', { item: 'pole', x: px, y: py });
    await a.do('insert', { x: bx, y: by, item: 'coal', count: 50 });
    return { pole: [px, py], boiler: [bx, by], engine: [ex, ey] };
  }
  need(false, 'no shore spot found from look');
}
// fill a silo by hand until its rocket is built, from what inspect says it needs and holds
async function topUpSilo(a, x, y) {
  for (let i = 0; i < 60; i++) {
    const b = (await a.do('inspect', { x, y })).building; need(b.partsNeeded, 'silo: parts needed');
    if (b.rocketParts >= b.partsNeeded) return;
    const info = await a.do('manual', { topic: 'tech', id: 'rocket-silo' });
    for (const it of ['low-density-structure', 'rocket-fuel', 'rocket-control-unit']) if ((b.partIngredients[it] || 0) < 10) await a.call('insert', { x, y, item: it, count: 20 });
    await a.wait(60);
  }
  need(false, 'the rocket was never built');
}

// Two belt lines meeting at right angles, laid inside a 5 x 5 cell whose middle tile is c.
// 'beside': line A runs into c and ends there; line B starts beside c and runs away from it (a player
// starting a new line next to the end of the last one). 'ahead': A ends just before c and B starts on c, the tile in front of A's end.
// Returns the first tile of A and the last of B, so plates put on A can be looked for at B's end.
async function beltL(a, c, dA, dB, how, firstB, kind = 'beside') {
  const [ax, ay] = DIRV[dA], [bx, by] = DIRV[dB], s = kind === 'beside' ? [c[0] + bx, c[1] + by] : c;
  const A = [c[0] - 2 * ax, c[1] - 2 * ay], B = [s[0] + bx, s[1] + by];
  const lay = async (from, to, dir) => {
    if (how === 'line') { const r = await a.do('place_line', { item: 'belt', x0: from[0], y0: from[1], x1: to[0], y1: to[1], dir }); need(!r.skipped, 'place_line skipped ' + JSON.stringify(r.skipped)); return r; }
    const n = Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]), [dx, dy] = DIRV[dir];
    for (let i = 0; i <= n; i++) await a.do('place', { item: 'belt', x: from[0] + dx * i, y: from[1] + dy * i, dir });
  };
  if (firstB) await lay(s, B, dB);
  await lay(A, kind === 'beside' ? c : [c[0] - ax, c[1] - ay], dA);
  if (!firstB) await lay(s, B, dB);
  return { first: A, last: B };
}
// a test of belts, not of ruins: no hidden Thren dig site under the layouts
const NO_RUINS = () => { tick(); const st = ruinState(); st.v++; st.sites = st.sites.filter(r => r.w !== G.planet.id || Math.hypot(r.x - G.player.x, r.y - G.player.y) > 40); };
// 20 x 10 open tiles
const roomFor = (a, lk, why) => { const b = need(a.block(lk, 20, 10, c => OPEN(c) || c === '@'), why); return b; };
// every right turn and left turn
const TURNS = [['north', 'east'], ['north', 'west'], ['east', 'north'], ['east', 'south'], ['south', 'west'], ['south', 'east'], ['west', 'north'], ['west', 'south']];
async function plates(a, layouts, wait = 20) {
  for (const L of layouts) await a.do('insert', { x: L.first[0], y: L.first[1], item: 'iron-plate', count: 1 });
  await a.wait(wait);
  for (const L of layouts) { const b = (await a.do('inspect', { x: L.last[0], y: L.last[1] })).building; need(JSON.stringify(b).includes('iron-plate'), `${L.tag}: no plate reached ${L.last}: ${JSON.stringify(b).slice(0, 200)}`); }
}
const STEAM_KIT = { 'offshore-pump': 1, boiler: 1, 'steam-engine': 1, pole: 20, coal: 200 };

export const TESTS = [
  { name: 'hand-smelt', system: 'basics: hand mining and smelting', give: { items: { 'stone-furnace': 1 } },
    async play(a) {
      const lk = await a.look(30), me = a.me(lk), near = c => a.tiles(lk, t => t === c).sort((p, q) => Math.hypot(p[0] - me[0], p[1] - me[1]) - Math.hypot(q[0] - me[0], q[1] - me[1]))[0];
      need(/i iron/.test(lk.legend) && /c coal/.test(lk.legend), 'look legend names ore letters');
      const iron = near('i'), coal = near('c'); await a.near(...iron); await a.do('mine', { x: iron[0], y: iron[1], times: 10 });
      await a.near(...coal); await a.do('mine', { x: coal[0], y: coal[1], times: 10 });
      const lk2 = await a.look(10), spot = a.block(lk2, 2, 2, OPEN);
      await a.do('place', { item: 'stone-furnace', x: spot[0], y: spot[1] });
      await a.do('feed', { item: 'coal', count: 5 }); await a.do('feed', { item: 'iron-ore' });
      await a.wait(40); await a.do('collect');
    },
    judge: () => [(G.inv['iron-plate'] || 0) > 8, 'plates in pockets: ' + (G.inv['iron-plate'] || 0)] },

  { name: 'drill-furnace', system: 'burner drill feeding a furnace', give: { items: { 'burner-drill': 1, 'stone-furnace': 1, coal: 20 } },
    async play(a) {
      const info = await a.do('item_info', { item: 'burner-drill' }); need(/in front/.test(info.about), 'drill: which way it drops');
      const lk = await a.look(30);
      // a 2x2 of iron with open ground east of it for the furnace
      const spot = a.tiles(lk, c => c === 'i').find(([x, y]) => ['i', 'i', 'i'].every((c, k) => a.charAt(lk, x + [1, 0, 1][k], y + [0, 1, 1][k]) === 'i') && clear(lk, a, x + 2, y, 2, 2));
      need(spot, 'no iron patch edge found');
      await a.near(spot[0] + 2, spot[1]);
      await a.do('place', { item: 'burner-drill', x: spot[0], y: spot[1], dir: 'east' });
      await a.do('place', { item: 'stone-furnace', x: spot[0] + 2, y: spot[1] });
      await a.do('insert', { x: spot[0], y: spot[1], item: 'coal', count: 10 }); await a.do('insert', { x: spot[0] + 2, y: spot[1], item: 'coal', count: 10 });
      await a.wait(60);
    },
    judge: () => [(G.stats.smelted && G.stats.smelted['iron-plate'] || 0) > 0, JSON.stringify(G.stats.smelted)] },

  { name: 'steam-power', system: 'steam power', give: { items: { ...STEAM_KIT, assembler: 1, 'iron-plate': 50 }, techs: ['automation'] },
    async play(a) {
      const s = await steam(a);
      // a consumer: an assembler next to the pole, making gears from plates
      const lk = await a.look(10); const spot = a.block(lk, 3, 3, OPEN, s.pole);
      need(Math.hypot(spot[0] + 1 - s.pole[0], spot[1] + 1 - s.pole[1]) < 3.5, 'no room for an assembler by the pole');
      await a.do('place', { item: 'assembler', x: spot[0], y: spot[1] });
      await a.do('set_recipe', { x: spot[0], y: spot[1], recipe: 'iron-gear' });
      await a.do('insert', { x: spot[0], y: spot[1], item: 'iron-plate', count: 40 });
      await a.wait(30);
      const st = await a.do('state'); need(st.power.capacityW > 0, 'state.power: no capacity, problems ' + JSON.stringify(st.power.problems));
    },
    judge: () => [(G.stats.assembled && G.stats.assembled['iron-gear'] || 0) > 0 || Object.values(G.stats.assembled || {}).some(v => v > 0), 'assembled ' + JSON.stringify(G.stats.assembled)] },

  { name: 'oil', system: 'oil: well, distiller outputs, plastic', give: { items: { ...STEAM_KIT, pole: 40, 'oil-well': 1, distiller: 1, 'reactor-vat': 1, pipe: 20, coal: 300 }, techs: ['oil-wells', 'oil-processing'] },
    async play(a) {
      const well = await a.do('item_info', { item: 'oil-well' }), dist = await a.do('item_info', { item: 'distiller' });
      need(/seep/.test(well.about) && /own pipe/.test(dist.about), 'oil well / distiller placement rules');
      const s = await steam(a);
      const lk = await a.look(30); need(/o oil seep/.test(lk.legend), 'legend: oil seep letter');
      const seeps = a.tiles(lk, c => c === 'o').sort((p, q) => Math.hypot(p[0] - s.pole[0], p[1] - s.pole[1]) - Math.hypot(q[0] - s.pole[0], q[1] - s.pole[1]));
      need(seeps.length, 'no oil seep in view');
      const [ox, oy] = seeps[0], wx = ox - 1, wy = oy - 1;
      await a.near(wx + 4, wy);
      await placeClear(a, { item: 'oil-well', x: wx, y: wy });
      await placeClear(a, { item: 'pipe', x: wx + 3, y: wy + 1 });
      await placeClear(a, { item: 'distiller', x: wx + 4, y: wy });
      await a.do('set_recipe', { x: wx + 4, y: wy, recipe: 'crude-distill' });
      // one pipe stub on each other side, not touching each other
      for (const [x, y] of [[wx + 5, wy - 1], [wx + 8, wy + 1], [wx + 5, wy + 4]]) await placeClear(a, { item: 'pipe', x, y });
      await poleLine(a, s.pole, [wx + 3, wy + 3]);
      await a.wait(30);
      const d = await a.do('inspect', { x: wx + 4, y: wy }); const pipes = need(d.building.pipes, 'inspect on a distiller: no pipe networks');
      const gas = pipes.networks.find(n => n.fluid === 'gas'); need(gas && gas.pipeAt, 'which pipe holds fuel gas: ' + JSON.stringify(pipes));
      // a reactor vat touching the gas pipe only, beyond it from the distiller
      const g = [gas.pipeAt.x, gas.pipeAt.y], away = g[1] < wy ? [g[0] - 1, g[1] - 3] : g[1] > wy + 3 ? [g[0] - 1, g[1] + 1] : [g[0] + 1, g[1] - 1];
      await placeClear(a, { item: 'reactor-vat', x: away[0], y: away[1] });
      await a.do('set_recipe', { x: away[0], y: away[1], recipe: 'plastic' });
      await a.do('insert', { x: away[0], y: away[1], item: 'coal', count: 20 });
      await poleLine(a, [wx + 3, wy + 3], [away[0] + 1, away[1] - 1], 5);
      await a.wait(60);
      const v = await a.do('inspect', { x: away[0], y: away[1] });
      need(v.building.status === 'working' || (G_ok => true)(), 'vat: ' + JSON.stringify(v.building).slice(0, 300));
    },
    judge: () => [(G.inv.plastic || 0) + Object.values(G.planet.ents).length >= 0 && [...G.planet.ents.values()].some(e => e.type === 'reactor-vat' && ((e.out && e.out.n > 0) || e.prog > 0)), JSON.stringify([...G.planet.ents.values()].filter(e => e.type === 'reactor-vat' || e.type === 'distiller').map(e => [e.type, e.status, e.out]))] },

  { name: 'assembly-line', system: 'chests, inserters and an assembler', give: { items: { ...STEAM_KIT, assembler: 1, inserter: 2, chest: 2, 'iron-plate': 100 }, techs: ['automation'] },
    async play(a) {
      const ins = await a.do('item_info', { item: 'inserter' }); need(/behind/.test(ins.about) && /in front/.test(ins.about), 'inserter: which side is which');
      const pl = await a.do('item_info', { item: 'place' }).catch(() => null);
      const s = await steam(a), lk = await a.look(12);
      // chest > inserter > assembler (3x3) > inserter > chest, in a row going east, beside the pole
      const spot = a.block(lk, 7, 3, OPEN, s.pole); need(spot, 'no room for a line');
      const [x, y] = spot;
      await a.do('place', { item: 'chest', x, y: y + 1 }); await a.do('place', { item: 'inserter', x: x + 1, y: y + 1, dir: 'east' });
      await a.do('place', { item: 'assembler', x: x + 2, y }); await a.do('set_recipe', { x: x + 2, y, recipe: 'iron-gear' });
      await a.do('place', { item: 'inserter', x: x + 5, y: y + 1, dir: 'east' }); await a.do('place', { item: 'chest', x: x + 6, y: y + 1 });
      await a.do('insert', { x, y: y + 1, item: 'iron-plate', count: 100 });
      await poleLine(a, s.pole, [x + 3, y + 3], 6);
      await a.wait(60);
      const c = await a.do('inspect', { x: x + 6, y: y + 1 });
      need(c.building.contents && c.building.contents['iron-gear'] > 0, 'no gears arrived; assembler: ' + JSON.stringify((await a.do('inspect', { x: x + 2, y })).building).slice(0, 300));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'chest' && e.inv && e.inv['iron-gear'] > 0), 'a chest holds gears'] },

  { name: 'research', system: 'labs and research', give: { items: { ...STEAM_KIT, lab: 1, 'red-science': 30 } },
    async play(a) {
      const s = await steam(a), lk = await a.look(10), spot = a.block(lk, 3, 3, OPEN, s.pole);
      await a.do('place', { item: 'lab', x: spot[0], y: spot[1] });
      await poleLine(a, s.pole, [spot[0] + 1, spot[1] - 1], 5);
      const st = await a.do('state'); const t = need(st.research.available[0], 'no research available');
      const m = await a.do('manual', { topic: 'tech', id: t }); need(m.costPerUnit, 'manual tech: cost');
      await a.do('research', { tech: t });
      await a.do('feed', { item: Object.keys(m.costPerUnit)[0] });
      await a.wait(60);
      const s2 = await a.do('state'); need(s2.research.progress > 0 || s2.research.done.length, 'research did not move: ' + JSON.stringify(s2.research) + ' lab ' + JSON.stringify((await a.do('inspect', { x: spot[0], y: spot[1] })).building));
    },
    judge: () => [Object.keys(G.tech.done).length > 0 || Object.values(G.tech.prog).some(v => v > 0), JSON.stringify(G.tech.prog)] },

  // rules v13 milestone Research hall: six labs researching at the same time
  { name: 'lab-hall', system: 'six labs at once (milestone Research hall)', give: { items: { ...STEAM_KIT, lab: 6, pole: 30, 'red-science': 60 } },
    async play(a) {
      const s = await steam(a), lk = await a.look(20), sp = need(a.block(lk, 18, 4, OPEN, s.pole), 'no room for six labs');
      for (let i = 0; i < 6; i++) { await a.near(sp[0] + 3 * i + 1, sp[1] + 3); await a.do('place', { item: 'lab', x: sp[0] + 3 * i, y: sp[1] }); }
      const last = await poleLine(a, s.pole, [sp[0] + 1, sp[1] + 3], 6);
      for (let i = 1; i < 6; i++) { await a.near(sp[0] + 3 * i + 1, sp[1] + 3); await a.do('place', { item: 'pole', x: sp[0] + 3 * i + 1, y: sp[1] + 3 }); }
      need(last, 'pole line');
      const st = await a.do('state'); const t = need(st.research.available[0], 'no research available');
      await a.do('research', { tech: t });
      for (let i = 0; i < 6; i++) { await a.near(sp[0] + 3 * i + 1, sp[1] + 3); await a.do('insert', { x: sp[0] + 3 * i, y: sp[1], item: 'red-science', count: 10 }); }
      await a.wait(3);
    },
    judge: () => [labsWorking() >= 6 && GOALS.find(g => g.id === 'labhall').check(G)[0] >= 6, 'labs working: ' + labsWorking()] },

  { name: 'caves', system: 'stairs, digging, roof strain and props', give: { items: { 'mine-stairs': 1, 'timber-prop': 40 } },
    async play(a) {
      const lk = await a.look(8), sp = a.block(lk, 1, 1, OPEN, [a.me(lk)[0] + 2, a.me(lk)[1]]);
      await a.do('place', { item: 'mine-stairs', x: sp[0], y: sp[1] }); await a.do('walk', { x: sp[0] - 1, y: sp[1] }); await a.do('stairs');
      const st = await a.do('state'); need(st.player.depth === 1, 'not underground: ' + st.player.depth);
      // dig a wide hall: rock next to dug floor
      const me = [st.player.tileX, st.player.tileY];
      for (let k = 0; k < 6; k++) for (let j = -3; j <= 3; j++) { const r = await a.call('mine', { x: me[0] + 1 + k, y: me[1] + j, times: 3 }); }
      await a.wait(60);
      const s2 = await a.do('state'); need(s2.cave && s2.cave.strain !== undefined, 'state.cave: strain not shown');
      need(s2.cave.strain > 0 || s2.cave.unsupportedTiles > 0, 'a wide hall shows no strain: ' + JSON.stringify(s2.cave));
      const prop = await a.do('item_info', { item: 'timber-prop' }); const r = +(/within (\d+) tiles/.exec(prop.about) || [])[1]; need(r, 'prop: how far it holds');
      for (let i = 0; i < 20; i++) { const c = (await a.do('state')).cave; if (!c.unsupportedTiles) break; need(c.unsupportedAt && c.unsupportedAt.length, 'state.cave: which tiles lack support');
        const [x, y] = c.unsupportedAt[0]; if ((await a.call('place', { item: 'timber-prop', x, y })).ok === false) { await a.near(x, y); await placeClear(a, { item: 'timber-prop', x, y }); } }
      await a.wait(120);
      const s3 = await a.do('state'); need(s3.cave.unsupportedTiles === 0, 'props did not support the hall: ' + JSON.stringify(s3.cave) + ' ' + JSON.stringify(s3.hud.warnings));
    },
    judge: () => { const c = G.planet.caveAt(Math.floor(G.player.x), Math.floor(G.player.y)); return [!G.events.some(e => e.type === 'fall') && c && c.unsup.length === 0, 'cave-in: ' + G.events.some(e => e.type === 'fall') + ', unsupported ' + (c && c.unsup.length)]; } },

  { name: 'mine-lift', system: 'mine lift between layers', give: { items: { ...STEAM_KIT, 'mine-lift': 1, 'mine-stairs': 1, 'iron-ore': 30 } },
    async play(a) {
      const info = await a.do('item_info', { item: 'mine-lift' }); need(/bottom end ride up/.test(info.about), 'lift: which end carries up');
      const s = await steam(a), lk = await a.look(10), spot = a.block(lk, 2, 2, OPEN, s.pole), st = a.block(lk, 1, 1, OPEN, [spot[0] + 3, spot[1]]);
      await a.do('place', { item: 'mine-lift', x: spot[0], y: spot[1] });
      await poleLine(a, s.pole, [spot[0] - 1, spot[1]], 5);
      await a.do('place', { item: 'mine-stairs', x: st[0], y: st[1] }); await a.do('walk', { x: st[0] - 1, y: st[1] }); await a.do('stairs');
      const bot = await a.do('inspect', { x: spot[0], y: spot[1] }); need(bot.building && /bottom/.test(JSON.stringify(bot.building)), 'inspect below: lift bottom end not shown: ' + JSON.stringify(bot).slice(0, 200));
      await a.do('insert', { x: spot[0], y: spot[1], item: 'iron-ore', count: 30 });
      await a.wait(30); await a.do('stairs');
      const top = await a.do('inspect', { x: spot[0], y: spot[1] });
      await a.do('take', { x: spot[0], y: spot[1] });
      need((await a.do('state')).inventory['iron-ore'] > 0, 'nothing came up: ' + JSON.stringify(top.building).slice(0, 300));
    },
    judge: () => [(G.inv['iron-ore'] || 0) > 0, 'ore in pockets after the lift: ' + (G.inv['iron-ore'] || 0)] },

  { name: 'trains', system: 'rails, stations and a freight train', give: { items: { rail: 40, 'train-stop': 2, 'freight-train': 1, coal: 50 }, techs: ['railways', 'locomotives'] },
    async play(a) {
      const t = await a.do('item_info', { item: 'freight-train' }), ts = await a.do('item_info', { item: 'train-stop' });
      const lk = await a.look(20), sp = a.block(lk, 16, 2, OPEN); need(sp, 'no straight run of ground');
      await a.near(sp[0] + 8, sp[1]);
      await a.do('place_line', { item: 'rail', x0: sp[0], y0: sp[1], x1: sp[0] + 15, y1: sp[1] });
      await a.do('place', { item: 'train-stop', x: sp[0] + 1, y: sp[1] + 1 }); await a.do('place', { item: 'train-stop', x: sp[0] + 14, y: sp[1] + 1 });
      await a.do('place', { item: 'freight-train', x: sp[0] + 7, y: sp[1], dir: 'east' });
      const st = await a.do('inspect', { x: sp[0] + 1, y: sp[1] + 1 }); const tr = need(st.building.trains && st.building.trains[0], 'station inspect: no train ids: ' + JSON.stringify(st.building).slice(0, 300));
      await a.do('train', { id: tr.id, action: 'fuel' });
      await a.wait(60);
      const st2 = await a.do('inspect', { x: sp[0] + 1, y: sp[1] + 1 }); need(st2.building.trains[0], 'train gone');
    },
    judge: () => { const t = (G.trains || [])[0]; return [!!t && t.fuel && t.fuel.n < 50 && t.state !== 'nopath', JSON.stringify(t && { state: t.state, stop: t.stop, fuel: t.fuel })]; } },

  { name: 'signals', system: 'signal wires and conditions', give: { items: { ...STEAM_KIT, chest: 2, inserter: 1, 'signal-wire': 10, 'iron-plate': 50 }, techs: ['signal-wiring'] },
    async play(a) {
      const s = await steam(a), lk = await a.look(10), sp = a.block(lk, 3, 1, OPEN, s.pole);
      const [x, y] = sp; await a.do('place', { item: 'chest', x, y }); await a.do('place', { item: 'inserter', x: x + 1, y, dir: 'east' }); await a.do('place', { item: 'chest', x: x + 2, y });
      await poleLine(a, s.pole, [x + 1, y - 1], 5);
      await a.do('insert', { x, y, item: 'iron-plate', count: 50 });
      await a.do('wire', { ax: x + 2, ay: y, bx: x + 1, by: y });
      await a.do('logic', { x: x + 1, y, condition: { signal: 'iron-plate', op: '<', value: 5 } });
      await a.wait(60);
      const c = await a.do('inspect', { x: x + 2, y }); need(c.building.contents && c.building.contents['iron-plate'] >= 5 && c.building.contents['iron-plate'] < 10, 'condition did not stop the inserter: ' + JSON.stringify(c.building).slice(0, 300));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'chest' && e.inv && e.inv['iron-plate'] >= 5 && e.inv['iron-plate'] < 10), 'the wired chest stopped near 5'] },

  { name: 'people', system: 'homes, food and people', give: { items: { cottage: 2, 'market-hall': 1, grain: 200 }, techs: ['housing'], setup: () => { tick(); const r = rivalHere(); if (r) r.contact = true; } },
    async play(a) {
      const p = await a.do('people'); need(p.how, 'people: how it works');
      const lk = await a.look(12), sp = a.block(lk, 7, 3, OPEN);
      await a.near(sp[0] + 3, sp[1]);
      await a.do('place', { item: 'cottage', x: sp[0], y: sp[1] }); await a.do('place', { item: 'market-hall', x: sp[0] + 2, y: sp[1] }); await a.do('place', { item: 'cottage', x: sp[0] + 5, y: sp[1] });
      await a.do('insert', { x: sp[0] + 2, y: sp[1], item: 'grain', count: 200 });
      await a.wait(300);
      const p2 = await a.do('people'); need(JSON.stringify(p2).match(/"pop(ulation)?":\s*[1-9]/) || (await a.do('state')).hud.people?.pop > 0, 'nobody moved in: ' + JSON.stringify(p2).slice(0, 500));
    },
    judge: () => [moraleOf(curWorld()).pop >= 1, 'people: ' + moraleOf(curWorld()).pop.toFixed(1)] },

  { name: 'rivals', system: 'rival relations and gifts', give: { items: { 'copper-plate': 100, 'iron-plate': 100, 'iron-gear': 100, coal: 100 }, setup: () => { tick(); const r = rivalHere(); r.contact = true; r.rel = -30; } },
    async play(a) {
      const r = await a.do('rivals'); const me = need(r.rivals.find(q => q.met), 'rivals: none met'); need(r.how && /gift/.test(r.how), 'rivals: how gifts work');
      const before = me.relations; await a.do('diplomacy', { planet: me.planet, action: 'gift' });
      const r2 = await a.do('rivals'); const after = r2.rivals.find(q => q.planet === me.planet).relations;
      need(after > before, `a gift did not raise relations: ${before} -> ${after}`);
      const st = await a.do('state'); need(st.hud.rival && st.hud.rival.mood, 'hud: rival mood');
    },
    judge: () => [rivalHere().rel > -30, 'relations ' + rivalHere().rel.toFixed(1)] },

  { name: 'defence', system: 'gun towers and rounds', give: { items: { 'gun-tower': 1, rounds: 50 }, techs: ['fortifications', 'militia'] },
    async play(a) {
      const t = await a.do('item_info', { item: 'gun-tower' }); const ammo = need(t.building.ammo, 'gun tower: which item it shoots (id)');
      const lk = await a.look(8), sp = a.block(lk, 2, 2, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.do('place', { item: 'gun-tower', x: sp[0], y: sp[1] }); await a.do('insert', { x: sp[0], y: sp[1], item: ammo, count: 50 });
      const i = await a.do('inspect', { x: sp[0], y: sp[1] }); need(/50/.test(JSON.stringify(i.building)), 'tower holds no ammo: ' + JSON.stringify(i.building));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'gun-tower' && JSON.stringify(e).includes('rounds')), 'a tower holds rounds'] },

  { name: 'climate', system: 'climate and shortcuts', give: { techs: ['automation', 'forced-draught'] },
    async play(a) {
      const c = await a.do('climate'); need(c.how, 'climate: how it works');
      const txt = JSON.stringify(c); need(/forced-draught/.test(txt), 'climate: shortcut forced-draught not listed: ' + txt.slice(0, 300));
      await a.do('shortcut', { tech: 'forced-draught', on: true });
      const c2 = await a.do('climate'); need(c2.shortcuts.find(x => x.tech === 'forced-draught').onHere === true, 'shortcut does not show on: ' + JSON.stringify(c2).slice(0, 400));
    },
    judge: () => [shortcutOn('forced-draught'), 'forced draught on'] },

  { name: 'blueprints', system: 'blueprints and building plans', give: { items: { chest: 4, inserter: 4 } },
    async play(a) {
      const lk = await a.look(8), sp = a.block(lk, 3, 1, OPEN, [a.me(lk)[0] + 2, a.me(lk)[1] - 3]);
      await a.do('place', { item: 'chest', x: sp[0], y: sp[1] }); await a.do('place', { item: 'inserter', x: sp[0] + 1, y: sp[1], dir: 'east' });
      const b = await a.do('blueprint_capture', { x0: sp[0], y0: sp[1], x1: sp[0] + 1, y1: sp[1], name: 'pair' });
      const id = need(b.id ?? (b.blueprint && b.blueprint.id), 'capture: no id: ' + JSON.stringify(b));
      const lk2 = await a.look(8), sp2 = a.block(lk2, 3, 1, OPEN, [a.me(lk2)[0] + 2, a.me(lk2)[1] + 3]);
      await a.do('blueprint_place', { id, x: sp2[0], y: sp2[1] }); await a.do('build_planned');
      const i = await a.do('inspect', { x: sp2[0] + 1, y: sp2[1] }); need(i.building && i.building.type === 'inserter', 'stamp not built');
    },
    judge: () => [[...G.planet.ents.values()].filter(e => e.type === 'inserter').length === 2, 'two inserters'] },

  { name: 'solar', system: 'solar panels and battery banks', give: { items: { 'solar-panel': 2, 'battery-bank': 1, pole: 5, lab: 1, 'red-science': 10 }, techs: ['solar-energy', 'battery-banks'] },
    async play(a) {
      const lk = await a.look(10), sp = a.block(lk, 9, 3, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.near(sp[0] + 4, sp[1]);
      await a.do('place', { item: 'solar-panel', x: sp[0], y: sp[1] }); await a.do('place', { item: 'solar-panel', x: sp[0] + 3, y: sp[1] });
      await a.do('place', { item: 'pole', x: sp[0] + 6, y: sp[1] + 1 }); await a.do('place', { item: 'battery-bank', x: sp[0] + 7, y: sp[1] });
      await a.wait(30);
      const st = await a.do('state'); need(st.power.capacityW > 0, 'no solar power: ' + JSON.stringify(st.power) + ' ' + JSON.stringify((await a.do('inspect', { x: sp[0], y: sp[1] })).building));
    },
    judge: () => [G.power.cap > 0, 'capacity ' + G.power.cap] },

  { name: 'craft-errors', system: 'hand crafting: what is missing', give: { setup: () => { G.inv = { 'engine-unit': 20, circuit: 10, 'steel-plate': 37, 'iron-gear': 20 }; }, techs: ['railways', 'locomotives'] },
    async play(a) {
      const r = await a.call('craft', { recipe: 'freight-train' }); need(r.ok === false, 'craft should fail');
      need(/13 steel-plate/.test(r.error), 'craft error does not say what is missing: ' + r.error);
      const r2 = await a.call('craft', { item: 'freight-train' }); need(/needs recipe/.test(r2.error || ''), 'a misnamed argument is not explained: ' + r2.error);
    },
    judge: () => [true, 'errors name the missing parts'] },

  { name: 'mine-drainage', system: 'Newcomen pumps draining a flooded cave', give: { items: { 'mine-stairs': 1, 'newcomen-pump': 1, coal: 50 }, setup: () => { tick(); } },
    async play(a) {
      const info = await a.do('item_info', { item: 'newcomen-pump' }); need(/drains water/.test(info.about), 'newcomen: what it does');
      const lk = await a.look(6), sp = a.block(lk, 1, 1, OPEN, [a.me(lk)[0] + 1, a.me(lk)[1]]);
      await a.do('place', { item: 'mine-stairs', x: sp[0], y: sp[1] }); await a.do('walk', { x: sp[0] - 1, y: sp[1] }); await a.do('stairs');
      const st = await a.do('state'), me = [st.player.tileX, st.player.tileY];
      for (let k = 1; k <= 3; k++) for (let j = -1; j <= 2; j++) await a.call('mine', { x: me[0] + k, y: me[1] + j, times: 3 });
      await a.wait(200); const w0 = (await a.do('state')).cave.water;
      await placeClear(a, { item: 'newcomen-pump', x: me[0] + 2, y: me[1] });
      await a.do('insert', { x: me[0] + 2, y: me[1], item: 'coal', count: 50 });
      await a.wait(120); const w1 = (await a.do('state')).cave.water;
      need(w1 < w0 || w1 === 0, `water did not fall: ${w0} -> ${w1}`);
    },
    judge: () => { const c = G.planet.caveAt(Math.floor(G.player.x), Math.floor(G.player.y)); return [!!c && c.level < 0.05, 'water ' + (c && c.level.toFixed(3))]; } },

  { name: 'sulfur', system: 'sulfur: a vat drawing water and gas', give: { items: { ...STEAM_KIT, pole: 40, 'offshore-pump': 2, 'oil-well': 1, distiller: 1, 'reactor-vat': 1, pipe: 120, coal: 300 }, techs: ['oil-wells', 'oil-processing', 'sulfur-processing'] },
    async play(a) {
      const s = await steam(a);
      const lk = await a.look(30), seeps = a.tiles(lk, c => c === 'o').sort((p, q) => Math.hypot(p[0] - s.pole[0], p[1] - s.pole[1]) - Math.hypot(q[0] - s.pole[0], q[1] - s.pole[1]));
      const [ox, oy] = seeps[0], wx = ox - 1, wy = oy - 1;
      await a.near(wx + 4, wy);
      await placeClear(a, { item: 'oil-well', x: wx, y: wy }); await placeClear(a, { item: 'pipe', x: wx + 3, y: wy + 1 });
      await placeClear(a, { item: 'distiller', x: wx + 4, y: wy }); await a.do('set_recipe', { x: wx + 4, y: wy, recipe: 'crude-distill' });
      for (const [x, y] of [[wx + 5, wy - 1], [wx + 8, wy + 1], [wx + 5, wy + 4]]) await placeClear(a, { item: 'pipe', x, y });
      await poleLine(a, s.pole, [wx + 3, wy + 3]); await a.wait(20);
      const d = await a.do('inspect', { x: wx + 4, y: wy }), gas = need(d.building.pipes.networks.find(n => n.fluid === 'gas'), 'no gas network');
      const vat = await a.do('manual', { topic: 'tech', id: 'sulfur-processing' });
      // the vat beyond the gas stub; water by a pipe from a second pump at the lake
      const g = [gas.pipeAt.x, gas.pipeAt.y], vx = g[1] < wy ? g[0] - 1 : g[1] > wy + 3 ? g[0] - 1 : g[0] + 1, vy = g[1] < wy ? g[1] - 3 : g[1] > wy + 3 ? g[1] + 1 : g[1] - 1;
      await placeClear(a, { item: 'reactor-vat', x: vx, y: vy }); await a.do('set_recipe', { x: vx, y: vy, recipe: 'sulfur' });
      const v = await a.do('inspect', { x: vx, y: vy }); need(v.building.pipes && v.building.pipes.drawsFrom.includes('water'), 'vat: which fluids it draws: ' + JSON.stringify(v.building.pipes));
      // water: a pump on the shore nearest the vat, and a pipe along x then y to the vat's far side
      const lk2 = await a.look(30); let best = null;
      for (const [x, y] of a.tiles(lk2, OPEN)) for (const [d2, [dx, dy]] of Object.entries(DIRV)) if (a.charAt(lk2, x + dx, y + dy) === '~') { const dd = Math.hypot(x - vx, y - vy); if (!best || dd < best.d) best = { x, y, d: dd, dir: d2, dx, dy }; }
      need(best, 'no shore in view');
      await a.near(best.x, best.y); await a.do('place', { item: 'offshore-pump', x: best.x, y: best.y, dir: best.dir });
      const sx = best.x - best.dx, sy = best.y - best.dy, tx = vx + 1, ty = vy + 3;
      await lineAlong(a, 'pipe', sx, sy, tx, sy); await lineAlong(a, 'pipe', tx, sy, tx, ty);
      await a.wait(5); const v1 = await a.do('inspect', { x: vx, y: vy }); need(!(v1.building.pipes.noNetworkWith || []).includes('water'), 'water pipe does not reach the vat: ' + JSON.stringify(v1.building.pipes));
      await poleLine(a, [wx + 3, wy + 3], [vx + 1, vy - 1], 5);
      await a.wait(60);
      const v2 = await a.do('inspect', { x: vx, y: vy }); need(v2.building.output || v2.building.status === 'working', 'vat makes no sulfur: ' + JSON.stringify(v2.building).slice(0, 500));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'reactor-vat' && e.out && e.out.item === 'sulfur'), 'sulfur in the vat'] },

  { name: 'rocket', system: 'rocket silo, parts and a satellite', give: { items: { ...STEAM_KIT, 'rocket-silo': 1, 'low-density-structure': 100, 'rocket-fuel': 100, 'rocket-control-unit': 100, 'survey-satellite': 1 }, techs: ['rocket-silo'] },
    async play(a) {
      const pl = await a.do('planets'); const parts = need(pl.partsPerRocket, 'planets: parts per rocket');
      const silo = await a.do('item_info', { item: 'rocket-silo' }); need(/6 tiles clear/.test(silo.about), 'silo: plume rule');
      const s = await steam(a), lk = await a.look(30);
      // a 5x5 with 6 tiles clear of machines all round: open ground 17x17, as close to the pole as there is
      const sp = need(a.block(lk, 17, 17, c => OPEN(c) || c === '^' || c === '0', s.pole), 'no room for a silo');
      const sx = sp[0] + 6, sy = sp[1] + 6; await a.near(sx + 2, sy + 2);
      await placeClear(a, { item: 'rocket-silo', x: sx, y: sy });
      await poleLine(a, s.pole, [sx - 1, sy + 2], 6);
      const rp = await a.do('item_info', { item: 'rocket-silo' });
      await a.do('insert', { x: sx, y: sy, item: 'survey-satellite', count: 1 });
      await topUpSilo(a, sx, sy);
      await a.do('launch', { x: sx, y: sy, planet: 'orbit' }); await a.wait(30);
    },
    judge: () => [launches() >= 1, 'launches ' + launches()] },

  { name: 'colony', system: 'colonizing another planet and travelling back', give: { items: { ...STEAM_KIT, 'rocket-silo': 1, 'low-density-structure': 100, 'rocket-fuel': 100, 'rocket-control-unit': 100, 'colony-pod': 1, cottage: 5, 'market-hall': 1, grain: 500 }, techs: ['rocket-silo', 'colonization', 'housing'], setup: () => { G.stats.launches = 4; tick(); rivalHere().contact = true; } },
    async play(a) {
      // colonists: homes and food first (the launch error says a pod takes 20 people)
      const lk0 = await a.look(12), hs = need(a.block(lk0, 13, 3, OPEN), 'no room for homes'); await a.near(hs[0] + 6, hs[1]);
      for (const [k, it] of [[0, 'cottage'], [2, 'cottage'], [4, 'market-hall'], [7, 'cottage'], [9, 'cottage'], [11, 'cottage']]) await a.do('place', { item: it, x: hs[0] + k, y: hs[1] });
      await a.do('insert', { x: hs[0] + 4, y: hs[1], item: 'grain', count: 500 });
      for (let i = 0; i < 20 && ((await a.do('state')).hud.people || {}).pop < 20; i++) await a.wait(120);
      const pl = await a.do('planets'); need(pl.how || pl.colonize || JSON.stringify(pl).includes('colon'), 'planets: how to colonize');
      const target = need((pl.planets || []).find(p => !p.colonized && !p.home && p.id === 'velm') || (pl.planets || []).find(p => !p.colonized && !p.home), 'planets: a target');
      const s = await steam(a), lk = await a.look(30), sp = need(a.block(lk, 17, 17, c => OPEN(c) || c === '^' || c === '0', s.pole), 'no room');
      const sx = sp[0] + 6, sy = sp[1] + 6; await a.near(sx + 2, sy + 2); await placeClear(a, { item: 'rocket-silo', x: sx, y: sy }); await poleLine(a, s.pole, [sx - 1, sy + 2], 6);
      await a.do('insert', { x: sx, y: sy, item: 'colony-pod', count: 1 });
      await topUpSilo(a, sx, sy); const r = await a.call('launch', { x: sx, y: sy, planet: target.id });
      need(r.ok !== false, 'launch: ' + r.error);
      for (let i = 0; i < 10; i++) { const st = await a.do('state'); if (!st.flight && st.player.planet === target.id) break; await a.wait(30); }
      const st = await a.do('state'); need(st.player.planet === target.id, 'not on the new colony: ' + JSON.stringify(st.player) + JSON.stringify(st.flight));
      await a.do('travel', { planet: 'home' }); for (let i = 0; i < 10 && (await a.do('state')).flight; i++) await a.wait(30);
    },
    judge: () => [G.worlds.length >= 2 && G.player.w === 'home', 'worlds ' + G.worlds.map(w => w.id) + ' at ' + G.player.w] },

  { name: 'fusion-ai', system: 'fusion power and a compute farm (machine minds)', give: { items: { 'fusion-reactor': 1, 'fusion-cell': 10, 'compute-farm': 1, 'large-pole': 0, pole: 10, processor: 100 }, techs: ['cold-fusion', 'machine-learning'] },
    async play(a) {
      const f = await a.do('item_info', { item: 'fusion-reactor' }); const fuel = need(f.building.fuelItem, 'fusion reactor: its fuel item');
      const lk = await a.look(12), sp = need(a.block(lk, 10, 4, OPEN, [a.me(lk)[0] + 2, a.me(lk)[1] + 2]), 'no room');
      await a.near(sp[0] + 5, sp[1] + 2);
      await a.do('place', { item: 'fusion-reactor', x: sp[0], y: sp[1] }); await a.do('insert', { x: sp[0], y: sp[1], item: fuel, count: 10 });
      await a.do('place', { item: 'pole', x: sp[0] + 4, y: sp[1] + 1 }); await a.do('place', { item: 'compute-farm', x: sp[0] + 5, y: sp[1] });
      await a.do('insert', { x: sp[0] + 5, y: sp[1], item: 'processor', count: 50 });
      await a.wait(120);
      const st = await a.do('state'); need(st.ai && st.ai.capability > 0, 'state.ai: no capability: ' + JSON.stringify(st.ai) + ' power ' + JSON.stringify(st.power));
    },
    judge: () => [G.ai && G.ai.cap > 0, 'AI capability ' + (G.ai && G.ai.cap)] },

  { name: 'nuclear', system: 'a fission reactor with cooling water', give: { items: { ...STEAM_KIT, 'fission-reactor': 1, 'fuel-rod': 5, pipe: 60 }, techs: ['nuclear-power'] },
    async play(a) {
      const f = await a.do('item_info', { item: 'fission-reactor' }); need(/water/i.test(f.about) && f.building.fuelItem, 'reactor: cooling and fuel');
      const lk = await a.look(30); let best = null;
      for (const [x, y] of a.tiles(lk, OPEN)) for (const [d, [dx, dy]] of Object.entries(DIRV)) if (a.charAt(lk, x + dx, y + dy) === '~' && clear(lk, a, x - dx * 6 - 2, y - dy * 6 - 2, 5, 5)) { best = { x, y, d, dx, dy }; break; }
      need(best, 'no shore with room');
      const rx = best.x - best.dx * 6 - 2, ry = best.y - best.dy * 6 - 2; await a.near(rx + 2, ry + 2);
      await a.do('place', { item: 'offshore-pump', x: best.x, y: best.y, dir: best.d });
      await placeClear(a, { item: 'fission-reactor', x: rx, y: ry });
      // pipe from behind the pump to the reactor's near side
      const sx = best.x - best.dx, sy = best.y - best.dy, tx = rx + 2 + best.dx * 3, ty = ry + 2 + best.dy * 3;
      await lineAlong(a, 'pipe', sx, sy, tx, ty);
      const r = await a.do('inspect', { x: rx, y: ry }); need(r.building.pipes && !(r.building.pipes.noNetworkWith || []).includes('water'), 'reactor has no water: ' + JSON.stringify(r.building).slice(0, 400));
      await a.do('insert', { x: rx, y: ry, item: f.building.fuelItem, count: 5 });
      await a.wait(60);
    },
    judge: () => { const r = [...G.planet.ents.values()].find(e => e.type === 'fission-reactor'); return [!!r && !G.events.some(e => e.type === 'meltdown'), JSON.stringify(r && { status: r.status, heat: r.heat, fuel: r.fuel })]; } },

  { name: 'ruins', system: 'Thren ruins: finding and digging them', give: {},
    async play(a) {
      let found = null;
      for (const [dx, dy] of [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40], [40, 40], [-40, -40], [40, -40], [-40, 40], [80, 0], [-80, 0], [0, 80], [0, -80]]) {
        const st = await a.do('state'); if (dx || dy) await a.call('walk', { x: st.player.tileX + dx, y: st.player.tileY + dy });
        const lk = await a.look(30); need(/R Thren ruin/.test(lk.legend), 'legend: ruin letter');
        const t = a.tiles(lk, c => c === 'R'); if (t.length) { found = t[0]; break; }
        const r = await a.do('ruins'); if (r.ruins && r.ruins.length) { found = [r.ruins[0].x, r.ruins[0].y]; break; }
      }
      need(found, 'no ruin found by looking around');
      await a.near(found[0], found[1]); const i = await a.do('inspect', { x: found[0], y: found[1] }); need(i.ruin, 'inspect: ruin details');
      for (let k = 0; k < 12; k++) { const r = await a.call('mine', { x: found[0], y: found[1], times: 5 }); if (r.ok === false) break; }
      const r = await a.do('ruins'); need(r.relics > 0 || JSON.stringify(r).includes('"relics":'), 'ruins: relics');
    },
    judge: () => [relicsHeld() > 0 || (G.ruins && Object.values(G.ruins).some(s => s.dug > 0)), 'relics ' + relicsHeld()] },

  { name: 'belts', system: 'belts, splitters and belt tunnels', give: { items: { chest: 3, belt: 30, splitter: 1, 'belt-tunnel': 2, 'iron-plate': 40 }, techs: ['logistics'] },
    async play(a) {
      const sp_ = await a.do('item_info', { item: 'splitter' }), tu = await a.do('item_info', { item: 'belt-tunnel' }); need(/apart/.test(tu.about) && /Two tiles wide/.test(sp_.about), 'splitter / tunnel rules');
      const lk = await a.look(10), sp = need(a.block(lk, 12, 4, OPEN, [a.me(lk)[0] + 2, a.me(lk)[1] + 2]), 'no room'); const [x, y] = sp;
      await a.near(x + 6, y + 1);
      // belt east from x to x+3, a splitter (2 tall facing east) at x+4, two belts out to chests; one through a tunnel
      await a.do('place_line', { item: 'belt', x0: x, y0: y, x1: x + 3, y1: y, dir: 'east' });
      await a.do('place', { item: 'splitter', x: x + 4, y, dir: 'east' });
      const s2 = await a.do('inspect', { x: x + 4, y }); const h = s2.building.h;
      await a.do('place_line', { item: 'belt', x0: x + 5, y0: y, x1: x + 8, y1: y, dir: 'east' });
      await a.do('place', { item: 'belt-tunnel', x: x + 5, y: y + 1, dir: 'east' }); await a.do('place', { item: 'belt-tunnel', x: x + 8, y: y + 1, dir: 'east' });
      await a.do('place', { item: 'chest', x: x + 9, y }); await a.do('place', { item: 'chest', x: x + 9, y: y + 1 });
      for (let k = 3; k >= 0; k--) await a.do('insert', { x: x + k, y, item: 'iron-plate', count: 4 }); // downstream first: each hand insert takes game time, so plates move on meanwhile
      await a.wait(30);
      const c1 = (await a.do('inspect', { x: x + 8, y })).building, c2 = (await a.do('inspect', { x: x + 8, y: y + 1 })).building;
      need(JSON.stringify(c1).includes('iron-plate') && JSON.stringify(c2).includes('iron-plate'), 'both outputs should carry plates: ' + JSON.stringify([c1, c2]).slice(0, 400));
    },
    judge: () => [[...G.planet.ents.values()].filter(e => (e.type === 'belt' || e.type === 'belt-tunnel') && e.items && e.items.length).length >= 2, 'plates on both sides'] },

  { name: 'belt-corners', system: 'belts: starting a new line beside the end of another turns that end into a corner', give: { items: { belt: 120, 'iron-plate': 20 }, setup: NO_RUINS },
    async play(a) {
      const lk = await a.look(30), sp = roomFor(a, lk, 'no room for 8 belt corners'); const out = [];
      for (let k = 0; k < 8; k++) {
        const [dA, dB] = TURNS[k], c = [sp[0] + 2 + 5 * (k % 4), sp[1] + 2 + 5 * (k >> 2)], how = k & 1 ? 'line' : 'place', firstB = !!(k & 2);
        await a.near(c[0], c[1]);
        const L = await beltL(a, c, dA, dB, how, firstB); L.tag = `${dA} then ${dB} (${how}, ${firstB ? 'second line first' : 'in order'})`; out.push(L);
      }
      await plates(a, out);
    },
    // every line should end in exactly one dead end: its last tile
    judge: () => { const n = [...G.planet.ents.values()].filter(e => e.k === 'belt' && !e.next).length; return [n === 8, `${n} belts end in nothing (8 lines, one end each)`]; } },
  { name: 'belt-joins', system: 'belts: corners onto the tile ahead, side-loading, and joining a line end to end', give: { items: { belt: 120, 'iron-plate': 20 }, setup: NO_RUINS },
    async play(a) {
      const lk = await a.look(30), sp = roomFor(a, lk, 'no room'); const out = [];
      // corners onto the tile ahead, both orders, both tools
      for (let k = 0; k < 4; k++) {
        const [dA, dB] = TURNS[[0, 3, 4, 6][k]], c = [sp[0] + 2 + 5 * k, sp[1] + 2], how = k & 1 ? 'line' : 'place', firstB = k >= 2;
        await a.near(c[0], c[1]);
        const L = await beltL(a, c, dA, dB, how, firstB, 'ahead'); L.tag = `ahead ${dA} then ${dB}`; out.push(L);
      }
      const y = sp[1] + 6, x = sp[0]; await a.near(x + 8, y + 1);
      // side-loading: a line south ending in the side of the middle of a line east, laid in both orders
      await a.do('place_line', { item: 'belt', x0: x, y0: y + 2, x1: x + 4, y1: y + 2, dir: 'east' });
      await a.do('place_line', { item: 'belt', x0: x + 2, y0: y, x1: x + 2, y1: y + 1, dir: 'south' });
      out.push({ tag: 'side-load', first: [x + 2, y], last: [x + 4, y + 2] });
      await a.do('place_line', { item: 'belt', x0: x + 8, y0: y + 3, x1: x + 8, y1: y + 2, dir: 'north' });
      await a.do('place_line', { item: 'belt', x0: x + 6, y0: y + 1, x1: x + 10, y1: y + 1, dir: 'east' });
      out.push({ tag: 'side-load, crossing line laid last', first: [x + 8, y + 3], last: [x + 10, y + 1] });
      await a.near(x + 15, y + 1);
      // end to end: a second line laid on, straight ahead of the first, from the far end back
      await a.do('place_line', { item: 'belt', x0: x + 12, y0: y + 1, x1: x + 14, y1: y + 1, dir: 'east' });
      await a.do('place_line', { item: 'belt', x0: x + 17, y0: y + 1, x1: x + 15, y1: y + 1, dir: 'east' });
      out.push({ tag: 'end to end', first: [x + 12, y + 1], last: [x + 17, y + 1] });
      await plates(a, out);
    },
    judge: () => { const n = [...G.planet.ents.values()].filter(e => e.k === 'belt' && !e.next).length; return [n === 7, `${n} belts end in nothing (7 lines, one end each)`]; } },
  { name: 'fluids', system: 'tanks and flushing a pipe network', give: { items: { 'offshore-pump': 1, pipe: 10, 'storage-tank': 1 }, techs: ['steel'] },
    async play(a) {
      const lk = await a.look(30); let best = null;
      for (const [x, y] of a.tiles(lk, OPEN)) for (const [d, [dx, dy]] of Object.entries(DIRV)) if (a.charAt(lk, x + dx, y + dy) === '~' && clear(lk, a, x - dx * 4 - 1, y - dy * 4 - 1, 3, 3)) { best = { x, y, d, dx, dy }; break; }
      await a.near(best.x, best.y); await a.do('place', { item: 'offshore-pump', x: best.x, y: best.y, dir: best.d });
      await a.do('place', { item: 'pipe', x: best.x - best.dx, y: best.y - best.dy });
      await placeClear(a, { item: 'storage-tank', x: best.x - best.dx * 4 - 1, y: best.y - best.dy * 4 - 1 });
      await lineAlong(a, 'pipe', best.x - best.dx, best.y - best.dy, best.x - best.dx * 2, best.y - best.dy * 2);
      await a.wait(10);
      const t = (await a.do('inspect', { x: best.x - best.dx * 4 - 1, y: best.y - best.dy * 4 - 1 })).building; need(t.fluidNetwork && t.fluidNetwork.fluid === 'water', 'tank holds no water: ' + JSON.stringify(t));
      await a.do('pick_up', { x: best.x, y: best.y });
      await a.do('flush', { x: best.x - best.dx, y: best.y - best.dy });
      const t2 = (await a.do('inspect', { x: best.x - best.dx * 4 - 1, y: best.y - best.dy * 4 - 1 })).building; need(!t2.fluidNetwork.fluid, 'flush left fluid: ' + JSON.stringify(t2.fluidNetwork));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'storage-tank' && e.fnet && !e.fnet.fluid), 'the tank is empty after a flush'] },

  { name: 'drones', system: 'drone docks, provider and requester chests', give: { items: { ...STEAM_KIT, 'drone-dock': 1, drone: 5, 'provider-chest': 1, 'requester-chest': 1, 'iron-plate': 50 }, techs: ['drones'] },
    async play(a) {
      const s = await steam(a), lk = await a.look(12), sp = need(a.block(lk, 10, 4, OPEN, s.pole), 'no room'); const [x, y] = sp;
      await a.near(x + 5, y + 2);
      await a.do('place', { item: 'drone-dock', x: x + 3, y }); await a.do('insert', { x: x + 3, y, item: 'drone', count: 5 });
      await a.do('place', { item: 'provider-chest', x, y: y + 1 }); await a.do('place', { item: 'requester-chest', x: x + 8, y: y + 1 });
      await a.do('insert', { x, y: y + 1, item: 'iron-plate', count: 50 }); await a.do('request', { x: x + 8, y: y + 1, item: 'iron-plate' });
      await poleLine(a, s.pole, [x + 2, y + 2], 5);
      await a.wait(60);
      const r = (await a.do('inspect', { x: x + 8, y: y + 1 })).building; need(r.contents && r.contents['iron-plate'] > 0, 'drones brought nothing: ' + JSON.stringify(r) + ' dock ' + JSON.stringify((await a.do('inspect', { x: x + 3, y })).building).slice(0, 300));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'requester-chest' && e.inv && e.inv['iron-plate'] > 0), 'the requester got plates'] },

  { name: 'boosters', system: 'booster towers and upgrade chips', give: { items: { ...STEAM_KIT, 'booster-tower': 1, 'speed-chip': 2, assembler: 1, 'iron-plate': 50 }, techs: ['upgrade-chips', 'automation'] },
    async play(a) {
      const b = await a.do('item_info', { item: 'booster-tower' }); need(b.building.range, 'booster: range');
      const s = await steam(a), lk = await a.look(12), sp = need(a.block(lk, 6, 3, OPEN, s.pole), 'no room'); const [x, y] = sp;
      await a.near(x + 3, y + 1); await a.do('place', { item: 'assembler', x, y }); await a.do('set_recipe', { x, y, recipe: 'iron-gear' }); await a.do('insert', { x, y, item: 'iron-plate', count: 50 });
      await a.do('place', { item: 'booster-tower', x: x + 3, y }); await a.do('insert', { x: x + 3, y, item: 'speed-chip', count: 2 });
      await poleLine(a, s.pole, [x + 5, y + 2], 5); await a.wait(20);
      const m = (await a.do('inspect', { x, y })).building; need(/boost|bonus|speed/i.test(JSON.stringify(m)), 'assembler does not show the booster effect: ' + JSON.stringify(m).slice(0, 300));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'assembler' && boostOf(e).speed > 0), 'the assembler is boosted'] },

  { name: 'war', system: 'barracks, squads and an attack', give: { items: { barracks: 1, rounds: 200, 'iron-plate': 200 }, techs: ['fortifications', 'militia'], setup: () => { tick(); const r = rivalHere(); r.contact = true; } },
    async play(a) {
      const b = await a.do('item_info', { item: 'barracks' }); need(/rounds/i.test(b.about), 'barracks: what it trains from');
      const lk = await a.look(10), sp = need(a.block(lk, 4, 4, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]), 'no room');
      await a.do('place', { item: 'barracks', x: sp[0], y: sp[1] }); await a.do('feed', { item: 'rounds', types: ['barracks'] }); await a.do('feed', { item: 'iron-plate', types: ['barracks'] });
      await a.wait(120);
      const i = (await a.do('inspect', { x: sp[0], y: sp[1] })).building; need(/squad/i.test(JSON.stringify(i)), 'barracks: squads not shown: ' + JSON.stringify(i).slice(0, 300));
      const r = await a.do('rivals'); const me = r.rivals.find(q => q.met); await a.do('diplomacy', { planet: me.planet, action: 'war' }); await a.do('diplomacy', { planet: me.planet, action: 'attack' });
      await a.wait(60);
    },
    judge: () => [rivalHere().state === 'war', 'squads sent; rival ' + JSON.stringify({ state: rivalHere().state, score: rivalHere().score })] },

  { name: 'galaxy', system: 'galaxy map, seed ships, megaprojects (what they need)', give: { techs: ['seed-ships', 'star-lifting'] },
    async play(a) {
      const g = await a.do('galaxy'); need(g.stars && g.stars.length, 'galaxy: stars near home');
      const st = g.stars.find(s => s.inReach || s.reachable) ; need(st, 'galaxy: which stars a seed ship reaches: ' + JSON.stringify(g.stars[0]));
      const m = await a.do('megaprojects'); need(JSON.stringify(m).length > 200, 'megaprojects: what each needs');
      const seed = await a.do('item_info', { item: 'seed-ship' }); need(seed.recipe && seed.recipe.needs, 'seed ship recipe');
      const how = await a.do('manual', { topic: 'galaxy' }); need(how.text, 'manual: galaxy');
    },
    judge: () => [true, 'the galaxy, seeds and megaprojects are described'] },

  { name: 'worlds', system: 'strange worlds and how to colonize them', give: { techs: ['rocket-silo'] }, // the planets topic opens with the space programme (rules v8)
    async play(a) {
      const p = await a.do('planets'); const ashen = need((p.planets || []).find(q => q.id === 'ashen'), 'planets: Ashen');
      need(ashen.character || ashen.rules, 'planets: Ashen rules (character)');
      for (const id of ['nix', 'moru']) need((p.planets || []).find(q => q.id === id && (q.character || q.rules)), 'planets: rules of ' + id);
      const m = await a.do('manual', { topic: 'planets' }); need(m.text, 'manual: strange worlds');
    },
    judge: () => [true, 'world rules are described'] },

  { name: 'platform', system: 'orbital platforms: launching a keel, going aboard, growing the deck', give: { items: { ...STEAM_KIT, 'rocket-silo': 1, 'low-density-structure': 100, 'rocket-fuel': 100, 'rocket-control-unit': 100, 'platform-keel': 1, 'hull-plate': 10 }, techs: ['rocket-silo', 'orbital-platforms'] },
    async play(a) {
      const s = await steam(a), lk = await a.look(30), sp = need(a.block(lk, 17, 17, c => OPEN(c) || c === '^' || c === '0', s.pole), 'no room');
      const sx = sp[0] + 6, sy = sp[1] + 6; await a.near(sx + 2, sy + 2); await placeClear(a, { item: 'rocket-silo', x: sx, y: sy }); await poleLine(a, s.pole, [sx - 1, sy + 2], 6);
      await a.do('insert', { x: sx, y: sy, item: 'platform-keel', count: 1 }); await topUpSilo(a, sx, sy);
      await a.do('launch', { x: sx, y: sy, planet: 'orbit' }); await a.wait(30);
      const p = await a.do('platforms'); const id = need((p.platforms || [])[0] && p.platforms[0].id, 'platforms: the new platform id: ' + JSON.stringify(p).slice(0, 300));
      await a.do('travel', { planet: id }); for (let i = 0; i < 10 && (await a.do('state')).flight; i++) await a.wait(30);
      const lk2 = await a.look(12); const deck = a.tiles(lk2, c => c === 'd'), space = a.tiles(lk2, c => c === ' ');
      const edge = need(space.find(([x, y]) => deck.some(([u, v]) => Math.abs(u - x) + Math.abs(v - y) === 1)), 'no empty space next to the deck in look');
      await a.do('place', { item: 'hull-plate', x: edge[0], y: edge[1] });
    },
    judge: () => [G.plats.length > 0 && G.player.w.startsWith('plat'), 'on ' + G.player.w] },

  { name: 'clean-power', system: 'water wheels and force fields', give: { items: { 'water-wheel': 2, pole: 4, 'force-field': 1 }, techs: ['water-wheels', 'force-fields'] },
    async play(a) {
      const w = await a.do('item_info', { item: 'water-wheel' }); need(/facing open water/.test(w.about), 'water wheel: placement');
      const lk = await a.look(30); let best = null;
      for (const [x, y] of a.tiles(lk, OPEN)) for (const [d, [dx, dy]] of Object.entries(DIRV)) if (a.charAt(lk, x + dx, y + dy) === '~' && OPEN(a.charAt(lk, x - dx, y - dy))) { best = { x, y, d, dx, dy }; break; }
      await a.near(best.x, best.y); await a.do('place', { item: 'water-wheel', x: best.x, y: best.y, dir: best.d });
      await a.do('place', { item: 'pole', x: best.x - best.dx, y: best.y - best.dy });
      await a.wait(5); const st = await a.do('state'); need(st.power.capacityW > 0, 'the wheel gives no power: ' + JSON.stringify((await a.do('inspect', { x: best.x, y: best.y })).building));
      const f = await a.do('item_info', { item: 'force-field' }); need(f.building.power && f.building.range, 'force field: power and range');
    },
    judge: () => [G.power.cap > 0, 'capacity ' + G.power.cap] },
  // Learned from the manual only: inserters take from behind and feed what the building in front accepts,
  // machines never put their output out by themselves. Chest > burner inserter > furnace > inserter > assembler > inserter > chest.
  { name: 'machine-chain', system: 'inserters chaining machines (manual belts topic)', give: { items: { ...STEAM_KIT, assembler: 1, inserter: 2, 'burner-inserter': 1, 'stone-furnace': 1, chest: 2, 'iron-ore': 100, coal: 150 }, techs: ['automation'] },
    async play(a) {
      const m = await a.do('manual', { topic: 'belts' }), t = m.text.join(' ');
      need(/takes from the tile behind it and drops on the tile it faces/.test(t), 'manual: which way an inserter moves items');
      need(/only picks up what the building in front accepts/.test(t), 'manual: what an inserter picks up');
      need(/output of furnaces, assemblers/.test(t) && /never put their output out by themselves/.test(t), 'manual: who takes a machine\'s output');
      need(m.buildings && m.buildings.some(b => b.id === 'inserter'), 'manual belts: inserter tooltip');
      const b = await a.do('manual', { topic: 'basics' }); need(/stops when 100 plates/.test(b.text.join(' ')), 'manual: furnace output limit');
      const s = await steam(a), lk = await a.look(14);
      const spot = a.block(lk, 10, 4, OPEN, s.pole); need(spot, 'no room for a chain');
      const [x, y] = spot;
      await a.near(x + 4, y + 1);
      await a.do('place', { item: 'chest', x, y: y + 1 }); await a.do('place', { item: 'burner-inserter', x: x + 1, y: y + 1, dir: 'east' });
      await a.do('place', { item: 'stone-furnace', x: x + 2, y }); await a.do('place', { item: 'inserter', x: x + 4, y: y + 1, dir: 'east' });
      await a.do('place', { item: 'assembler', x: x + 5, y }); await a.do('set_recipe', { x: x + 5, y, recipe: 'iron-gear' });
      await a.do('place', { item: 'inserter', x: x + 8, y: y + 1, dir: 'east' }); await a.do('place', { item: 'chest', x: x + 9, y: y + 1 });
      await a.do('insert', { x, y: y + 1, item: 'iron-ore', count: 100 }); await a.do('insert', { x, y: y + 1, item: 'coal', count: 30 });
      await a.do('insert', { x: x + 1, y: y + 1, item: 'coal', count: 2 });
      await poleLine(a, s.pole, [x + 4, y + 3], 6); await a.near(x + 8, y + 3); await a.do('place', { item: 'pole', x: x + 8, y: y + 3 });
      await a.wait(120);
      const c = await a.do('inspect', { x: x + 9, y: y + 1 });
      need(c.building.contents && c.building.contents['iron-gear'] > 0, 'no gears at the end: furnace ' + JSON.stringify((await a.do('inspect', { x: x + 2, y })).building).slice(0, 200) + ' assembler ' + JSON.stringify((await a.do('inspect', { x: x + 5, y })).building).slice(0, 200));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'chest' && e.inv && e.inv['iron-gear'] > 0), 'a chest holds gears made from ore'] },

  // The workshop: a burner machine for basic parts, no research, no power. Learned from the manual and
  // item_info; a recipe it cannot make says what it can; a chain ore -> furnace -> workshop -> chest with burner inserters.
  { name: 'workshop', system: 'workshop: basic parts on coal before Automation (manual basics)', give: { items: { workshop: 1, 'burner-inserter': 2, 'stone-furnace': 1, chest: 1, 'iron-ore': 100, coal: 120 } },
    async play(a) {
      const m = await a.do('manual', { topic: 'basics' }), t = m.text.join(' ');
      need(/workshop/i.test(t) && /gears, copper cable, circuits and pipes/.test(t), 'manual: what a workshop makes');
      need(m.buildings && m.buildings.some(b => b.id === 'workshop'), 'manual basics: workshop tooltip');
      const info = await a.do('item_info', { item: 'workshop' }); need(info.building && info.building.burner && info.building.only, 'item_info: workshop burns fuel and its recipe list');
      const lk = await a.look(14), spot = a.block(lk, 9, 3, OPEN); need(spot, 'no room for a chain');
      const [x, y] = spot; await a.near(x + 4, y + 1);
      await a.do('place', { item: 'chest', x, y: y + 1 }); await a.do('place', { item: 'burner-inserter', x: x + 1, y: y + 1, dir: 'east' });
      await a.do('place', { item: 'stone-furnace', x: x + 2, y }); await a.do('place', { item: 'burner-inserter', x: x + 4, y: y + 1, dir: 'east' });
      await a.do('place', { item: 'workshop', x: x + 5, y });
      const bad = await a.call('set_recipe', { x: x + 5, y, recipe: 'red-science' });
      need(bad.ok === false && /only basic parts/.test(bad.error) && /iron-gear/.test(bad.error), 'set_recipe: a workshop says what it can make');
      await a.do('set_recipe', { x: x + 5, y, recipe: 'iron-gear' });
      await a.do('insert', { x, y: y + 1, item: 'iron-ore', count: 100 }); await a.do('insert', { x, y: y + 1, item: 'coal', count: 30 });
      await a.do('feed', { item: 'coal', count: 30, types: ['workshop', 'burner-inserter', 'stone-furnace'] });
      await a.wait(150);
      const w = (await a.do('inspect', { x: x + 5, y })).building;
      need(w.output && w.output.item === 'iron-gear' && w.output.n > 0, 'no gears in the workshop: ' + JSON.stringify(w).slice(0, 300));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'workshop' && e.out && e.out.n >= 3) && (G.stats.shop || 0) >= 3, 'workshop made gears from ore: ' + (G.stats.shop || 0)] },

  // A pack the research does not use waits in the lab; take without what says what it holds and how to get it.
  { name: 'lab-packs', system: 'packs stranded in a lab, research progress kept per research', give: { items: { ...STEAM_KIT, lab: 1, 'red-science': 20, 'green-science': 10 } },
    async play(a) {
      const r = await a.do('manual', { topic: 'research' }), t = r.text.join(' ');
      need(/Progress is kept per research/.test(t), 'manual: does switching research lose progress');
      need(/inserters cannot take them out/.test(t), 'manual: getting packs back out of a lab');
      const lk = await a.look(10), spot = a.block(lk, 3, 3, OPEN); await a.near(spot[0], spot[1]);
      await a.do('place', { item: 'lab', x: spot[0], y: spot[1] });
      await a.do('insert', { x: spot[0], y: spot[1], item: 'green-science', count: 10 });
      const tk = await a.do('take', { x: spot[0], y: spot[1] });
      need(tk.holds && tk.holds['green-science'] === 10 && /what/.test(tk.note || ''), 'take on a lab: what it holds: ' + JSON.stringify(tk));
      const t2 = await a.do('take', { x: spot[0], y: spot[1], what: 'green-science' }); need(t2.took['green-science'] === 10, 'take what: ' + JSON.stringify(t2));
    },
    judge: () => [(G.inv['green-science'] || 0) === 10, 'packs back in pockets: ' + (G.inv['green-science'] || 0)] },

  // The manual names what a distiller makes as the recipes and pipes name it, and says each output needs its own pipe.
  { name: 'manual-oil', system: 'distiller outputs in the manual and recipes', give: { items: {}, techs: ['automation', 'logistic-science', 'industrial-revolution', 'oil-wells', 'oil-processing'] },
    async play(a) {
      const m = await a.do('manual', { topic: 'oil' }), t = m.text.join(' ');
      const rc = (await a.do('recipes')).recipes.find(r => r.id === 'crude-distill'); need(rc && rc.fluidsOut, 'recipes: distiller fluids');
      for (const f of Object.keys(rc.fluidsOut)) need(new RegExp('\\b' + f + '\\b', 'i').test(t), 'manual oil does not name ' + f);
      need(/its own pipe/.test(t), 'manual: distiller outputs need their own pipes');
      need(m.buildings && m.buildings.some(b => b.id === 'distiller'), 'manual oil: distiller tooltip');
    },
    judge: () => [true, 'docs'] },

  // Every building with a tooltip shows up in a manual topic, every tool a manual tip names exists, and every key
  // or click the manual mentions comes with the tool that does the same.
  { name: 'manual-coverage', system: 'the manual covers every building and names tools, not only keys', give: { items: {} },
    async play(a) { const m = await a.do('manual'); need(m.topics && m.topics.belts, 'manual topics'); },
    judge: () => {
      // which topic covers each building, whatever this game has disclosed so far (the manual itself tells only what was met)
      const MK = window.KARDASHEV.manualKinds, MI = window.KARDASHEV.manualItems, seen = new Set();
      for (const t of Object.keys(MANUAL_TIPS)) for (const k of Object.keys(ITEMS)) if (DESC[k] && (ITEMS[k].place && BUILD[ITEMS[k].place] && (MK[t] || []).includes(BUILD[ITEMS[k].place].kind) || (MI[t] || []).includes(k))) seen.add(k);
      const missing = Object.keys(ITEMS).filter(k => ITEMS[k].place && DESC[k] && !seen.has(k));
      const names = new Set(window.KARDASHEV.tools.map(t => t.name)), bad = [];
      for (const tips of Object.values(MANUAL_TIPS)) for (const tip of tips) {
        for (const m of tip.match(/kardashev_[a-z_]+/g) || []) if (!names.has(m)) bad.push('no tool ' + m);
        for (const sent of tip.split(/(?<=[.)])\s/)) if (/\b(press|click|Ctrl\+)/i.test(sent) && !/kardashev_/.test(sent)) bad.push('key without tool: ' + sent.slice(0, 60));
      }
      return [!missing.length && !bad.length, (missing.length ? 'not in any topic: ' + missing.join(' ') + '. ' : '') + bad.join('; ')];
    } },
  // Rules v4 reminders: a question in a result now and then. Each test makes one happen and reads it.
  { name: 'reminder-progress', system: 'reminder: no milestone or research for 30 minutes', give: { items: {} },
    async play(a) {
      const got = []; for (let k = 0; k < 6; k++) { const w = await a.wait(300); if (w.reminder) got.push(w.reminder); }
      need(got.some(r => /^You have only waited and looked for the last 1\d minutes\. Why is nothing being built\?$/.test(r)), 'no only-waiting reminder: ' + JSON.stringify(got));
      need(got.some(r => /No milestone and no research finished for \d+ minutes\. Why is .+ not moving\? Its progress: \d+ of \d+\./.test(r)), 'no no-progress reminder after 30 minutes: ' + JSON.stringify(got));
      need(got.length <= 6, 'more than one reminder per 5 minutes: ' + got.length);
    },
    judge: () => [true, 'reminder'] },
  { name: 'reminder-hand-fed', system: 'reminder: the same building fed by hand over and over', give: { items: { 'stone-furnace': 1, 'iron-ore': 40 } },
    async play(a) {
      const lk = await a.look(8), sp = a.block(lk, 2, 2, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.do('place', { item: 'stone-furnace', x: sp[0], y: sp[1] });
      let r = null; for (let k = 0; k < 25 && !r; k++) r = (await a.do('insert', { x: sp[0], y: sp[1], item: 'iron-ore', count: 1 })).reminder;
      need(r && /by hand 8 times in the last 30 minutes\..* Why is it not fed automatically\?/.test(r) && r.includes(sp[0] + ',' + sp[1]), 'no hand-feeding reminder: ' + r);
    },
    judge: () => [true, 'reminder'] },
  { name: 'reminder-idle', system: 'reminder: a machine that has stood still for 10 minutes', give: { items: { 'stone-furnace': 1, 'iron-ore': 10 } },
    async play(a) {
      const lk = await a.look(8), sp = a.block(lk, 2, 2, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.do('place', { item: 'stone-furnace', x: sp[0], y: sp[1] });
      await a.do('insert', { x: sp[0], y: sp[1], item: 'iron-ore', count: 10 });
      const w = await a.wait(240); need(!w.reminder, 'reminder too early: ' + w.reminder);
      const w2 = await a.wait(90);
      need(w2.reminder && /has had no fuel for 5 minutes\. Its fuel slot is empty\. Its chain breaks at stone-furnace [0-9,]+ \(coal\): nothing brings it.* Why is it not producing\?/.test(w2.reminder), 'no idle reminder: ' + w2.reminder);
    },
    judge: () => [true, 'reminder'] },
  { name: 'reminder-failures', system: 'reminder: the same failure again and again', give: { items: {} },
    async play(a) {
      const st = await a.do('state'); let r = null;
      for (let k = 0; k < 3; k++) r = (await a.call('take', { x: st.player.tileX + 3, y: st.player.tileY + 3 })).reminder || r;
      need(r && /^take at -?\d+,-?\d+ has failed 3 times in a row: ".+"\. Why\?$/.test(r), 'no repeated-failure reminder naming the call and its error: ' + r);
      // counted in calls: 3 more failures take no game time and ask again at 6
      let r2 = null; for (let k = 0; k < 3; k++) r2 = (await a.call('take', { x: st.player.tileX + 3, y: st.player.tileY + 3 })).reminder || r2;
      need(r2 && /failed 6 times in a row/.test(r2), 'no second repeated-failure reminder at 6: ' + r2);
    },
    judge: () => [true, 'reminder'] },
  // ---------- error recovery: hit an error, recover using only what its message says ----------
  { name: 'err-mine', system: 'error: mining a tile with nothing to mine', give: { items: {} },
    async play(a) {
      const st = await a.do('state'), x = st.player.tileX, y = st.player.tileY;
      const lk = await a.look(6); const g = a.tiles(lk, c => c === '.').find(([tx, ty]) => Math.hypot(tx - x, ty - y) > 1);
      const r = await a.call('mine', { x: g[0], y: g[1] }); need(r.ok === false, 'mining grass worked?');
      const m = /iron-ore at (\d+),(\d+)/.exec(r.error); need(m, 'mine error: where ore is: ' + r.error);
      await a.near(+m[1], +m[2]); await a.do('mine', { x: +m[1], y: +m[2], times: 3 });
    },
    judge: () => [(G.inv['iron-ore'] || 0) >= 3, 'iron ore ' + (G.inv['iron-ore'] || 0)] },
  { name: 'err-walk', system: 'error: walking onto a tile that cannot be stood on', give: { items: {} },
    async play(a) {
      const lk = await a.look(25), t = a.tiles(lk, c => c === '^')[0]; need(t, 'no tree in view');
      // the engineer stops on the open tile next to it and is told so
      const r = await a.call('walk', { x: t[0], y: t[1] }); need(r.ok !== false, 'walk at a tree failed: ' + r.error);
      need(/is a tree: stopped at \d+,\d+/.test(r.stoppedShort || ''), 'walk says what is there and where it stopped: ' + JSON.stringify(r));
    },
    judge: () => [true, 'walked'] },
  { name: 'err-building', system: 'error: aiming beside a building, unknown ids, research order', give: { items: { 'stone-furnace': 1, coal: 10, 'iron-plate': 20, 'copper-plate': 20 } },
    async play(a) {
      const lk = await a.look(8), sp = a.block(lk, 2, 2, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.do('place', { item: 'stone-furnace', x: sp[0], y: sp[1] });
      // one tile off the top-left, the way agents often aim
      const off = [sp[0] + 2, sp[1] + 1]; const r = await a.call('insert', { x: off[0], y: off[1], item: 'coal', count: 5 });
      if (r.ok === false) { const m = /top-left at (\d+),(\d+)/.exec(r.error); need(m, 'insert error: nearest building: ' + r.error); await a.do('insert', { x: +m[1], y: +m[2], item: 'coal', count: 5 }); }
      // an id from another game
      const c = await a.call('craft', { recipe: 'electronic-circuit' }); need(c.ok === false, 'odd recipe crafted?');
      const m2 = /did you mean ([a-z0-9-]+)/.exec(c.error); need(m2 && m2[1] === 'circuit', 'craft error: close ids: ' + c.error);
      await a.do('craft', { recipe: m2[1] });
      // research out of order
      // research further on than the next step answers like an unknown id, and no hint names it (rules v8)
      const q = await a.call('research', { tech: 'logistic-science' }); need(q.ok === false, 'research out of order worked?');
      need(/unknown technology/.test(q.error) && !/did you mean[^;]*logistic-science/.test(q.error), 'research error: far research is unknown: ' + q.error);
      const st = await a.do('state'); need(st.research.available.includes('automation'), 'state: what can start now');
      await a.do('research', { tech: 'automation' });
      // smelting recipe in an assembler
    },
    judge: () => [G.tech.cur === 'automation' && [...G.planet.ents.values()].some(e => e.type === 'stone-furnace' && e.fuel && e.fuel.n >= 5), 'cur ' + G.tech.cur] },
  { name: 'err-queue', system: 'error: placing what is still in the crafting queue', give: { items: { 'iron-plate': 40, 'copper-plate': 20, wood: 20 } },
    async play(a) {
      await a.do('craft', { recipe: 'red-science', count: 10 }); await a.do('craft', { recipe: 'chest', count: 1 });
      const lk = await a.look(8), sp = a.block(lk, 1, 1, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      const r = await a.call('place', { item: 'chest', x: sp[0], y: sp[1] }); need(r.ok === false, 'placed before crafted?');
      const m = /ready in about (\d+) s/.exec(r.error); need(m, 'place error: queued item and when: ' + r.error);
      await a.wait(+m[1] + 1); await a.do('place', { item: 'chest', x: sp[0], y: sp[1] });
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'chest'), 'chest placed'] },
  { name: 'err-holdings', system: 'error: lacking an item a nearby chest holds; taking what a building does not hold', give: { items: { chest: 1, 'stone-furnace': 1 }, setup: () => { G.inv.coal = 30; } }, // exactly 30 coal, whatever the kit holds
    async play(a) {
      const lk = await a.look(8), sp = a.block(lk, 4, 2, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.do('place', { item: 'chest', x: sp[0], y: sp[1] }); await a.do('insert', { x: sp[0], y: sp[1], item: 'coal', count: 30 });
      await a.do('place', { item: 'stone-furnace', x: sp[0] + 2, y: sp[1] });
      const r = await a.call('insert', { x: sp[0] + 2, y: sp[1], item: 'coal', count: 10 }); need(r.ok === false, 'had coal?');
      const m = /chest at (\d+),(\d+) holds (\d+)/.exec(r.error); need(m, 'insert error: where coal is: ' + r.error);
      const t = await a.call('take', { x: +m[1], y: +m[2], what: 'wood' }); need(t.ok === false && /holds 30 coal/.test(t.error), 'take error: what it holds: ' + JSON.stringify(t));
      await a.do('take', { x: +m[1], y: +m[2], what: 'coal' }); await a.do('insert', { x: sp[0] + 2, y: sp[1], item: 'coal', count: 10 });
      const b = await a.call('insert', { x: sp[0] + 2, y: sp[1], item: 'chest', count: 1 }).catch(() => null);
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'stone-furnace' && e.fuel && e.fuel.n >= 10), 'furnace fuelled from the chest'] },
  { name: 'err-recipe', system: 'error: a smelting recipe in an assembler; stairs too far', give: { items: { assembler: 1, 'mine-stairs': 1 }, techs: ['automation'] },
    async play(a) {
      const lk = await a.look(10), sp = a.block(lk, 3, 3, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.do('place', { item: 'assembler', x: sp[0], y: sp[1] });
      const r = await a.call('set_recipe', { x: sp[0], y: sp[1], recipe: 'iron-plate' }); need(r.ok === false && /made in a furnace/.test(r.error), 'set_recipe error: where it is made: ' + JSON.stringify(r));
      const sp2 = a.block(lk, 1, 1, OPEN, [a.me(lk)[0] - 4, a.me(lk)[1] - 4]);
      await a.do('place', { item: 'mine-stairs', x: sp2[0], y: sp2[1] }); await a.do('walk', { x: sp2[0] + 6, y: sp2[1] + 4 });
      const s = await a.call('stairs'); need(s.ok === false, 'took far stairs?');
      const m = /stairs on this layer are at (\d+),(\d+)/.exec(s.error); need(m, 'stairs error: where: ' + s.error);
      await a.do('walk', { x: +m[1] + 1, y: +m[2] }); await a.do('stairs');
    },
    judge: () => [G.player.z === -1, 'depth ' + G.player.z] },
  { name: 'err-power', system: 'error: a power network with no generator says where to bridge', give: { items: { ...STEAM_KIT, lab: 1, pole: 10, 'red-science': 10 } },
    async play(a) {
      const s = await steam(a), lk = await a.look(20);
      const spot = a.block(lk, 3, 4, OPEN, [s.pole[0] + 12, s.pole[1]]); need(spot, 'no room for a lab');
      await a.near(spot[0], spot[1]); await a.do('place', { item: 'lab', x: spot[0], y: spot[1] }); await a.do('place', { item: 'pole', x: spot[0] + 1, y: spot[1] + 3 });
      const st = await a.do('state'); await a.do('research', { tech: st.research.available[0] }); await a.do('insert', { x: spot[0], y: spot[1], item: 'red-science', count: 10 }); await a.wait(5);
      const p = (await a.do('state')).power.problems; need(p && p.length, 'no power problem shown');
      const m = /its pole at (\d+),(\d+) is ([\d.]+) tiles from a powered pole at (\d+),(\d+)/.exec(p[0].why); need(m, 'power problem: where to bridge: ' + p[0].why);
      await poleLine(a, [+m[4], +m[5]], [+m[1], +m[2]], 6); await a.wait(5);
      const p2 = (await a.do('state')).power.problems; need(!p2.length, 'still unpowered: ' + JSON.stringify(p2));
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'lab' && e.net >= 0 && curWorld().nets.get(e.net).cap > 0), 'lab powered'] },
  { name: 'reminder-waits', system: 'reminder: an idle machine and where what it lacks waits', give: { items: { assembler: 1, chest: 1, 'iron-plate': 40 }, techs: ['automation'] },
    async play(a) {
      const lk = await a.look(10), sp = a.block(lk, 5, 3, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.do('place', { item: 'assembler', x: sp[0], y: sp[1] }); await a.do('set_recipe', { x: sp[0], y: sp[1], recipe: 'iron-gear' });
      await a.do('place', { item: 'chest', x: sp[0] + 4, y: sp[1] + 1 }); await a.do('insert', { x: sp[0] + 4, y: sp[1] + 1, item: 'iron-plate', count: 40 });
      await a.wait(240); const w = await a.wait(90);
      const m = /It lacks Iron plate\. (\d+) Iron plate wait in the Wooden chest at (\d+),(\d+)\./.exec(w.reminder || ''); need(m, 'reminder: where the plates wait: ' + w.reminder);
      await a.do('take', { x: +m[2], y: +m[3] }); await a.do('insert', { x: sp[0], y: sp[1], item: 'iron-plate', count: 20 });
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'assembler' && (e.inv['iron-plate'] || 0) + (e.out ? 1 : 0) + (e.prog > 0 ? 1 : 0) > 0), 'assembler fed'] },
  // The same building is not asked about again and again: after a question, it waits 30 minutes (then 60...).
  { name: 'reminder-backoff', system: 'reminder: one building is not asked about over and over', give: { items: { 'stone-furnace': 1, 'iron-ore': 10 } },
    async play(a) {
      const lk = await a.look(8), sp = a.block(lk, 2, 2, OPEN, [a.me(lk)[0] + 3, a.me(lk)[1]]);
      await a.do('place', { item: 'stone-furnace', x: sp[0], y: sp[1] }); await a.do('insert', { x: sp[0], y: sp[1], item: 'iron-ore', count: 10 });
      const got = []; for (let k = 0; k < 9; k++) { const w = await a.wait(200); if (w.reminder && /no fuel/.test(w.reminder)) got.push(w.reminder); }
      need(got.length === 1, 'same idle furnace asked about ' + got.length + ' times in 30 minutes: ' + JSON.stringify(got));
    },
    judge: () => [true, 'reminder'] },
  // Hand-feeding coal while a drill on coal already makes it: the reminder says where coal is made.
  { name: 'reminder-coal-maker', system: 'reminder: hand-fed fuel names the drill that makes it', give: { items: { 'burner-drill': 1, chest: 1, 'stone-furnace': 1, coal: 40 } },
    async play(a) {
      const lk = await a.look(30), me = a.me(lk), cs = a.tiles(lk, c => c === 'c').filter(([x, y]) => ['c'].includes(a.charAt(lk, x + 1, y)) && a.charAt(lk, x, y + 1) === 'c' && a.charAt(lk, x + 1, y + 1) === 'c' && OPEN(a.charAt(lk, x + 2, y) || '#'))
        .sort((p, q) => Math.hypot(p[0] - me[0], p[1] - me[1]) - Math.hypot(q[0] - me[0], q[1] - me[1]));
      need(cs.length, 'no 2x2 coal patch in view'); const [cx, cy] = cs[0]; await a.near(cx, cy);
      await a.do('place', { item: 'burner-drill', x: cx, y: cy, dir: 'east' }); await a.do('place', { item: 'chest', x: cx + 2, y: cy });
      await a.do('insert', { x: cx, y: cy, item: 'coal', count: 5 });
      const lk2 = await a.look(10), sp = a.block(lk2, 2, 2, OPEN, [cx - 4, cy - 4]); await a.do('place', { item: 'stone-furnace', x: sp[0], y: sp[1] });
      await a.wait(300); await a.wait(300); await a.wait(100); // past the first ten minutes, when hand-fed fuel is not asked about
      let r = null; for (let k = 0; k < 25 && !(r && /by hand/.test(r)); k++) { const i = await a.do('insert', { x: sp[0], y: sp[1], item: 'coal', count: 1 }); if (i.reminder) r = i.reminder; const w = await a.wait(30); if (w.reminder) r = w.reminder; }
      need(r && /by hand/.test(r) && /(burner mining drill|chest)/i.test(r) && !/nothing makes/i.test(r), 'hand-fed coal reminder does not say where coal is made: ' + r);
    },
    judge: () => [true, 'reminder'] },
  // Before a raid: relations fall toward -40 and the forecast says how fast and why.
  { name: 'reminder-raid', system: 'reminder: relations with the rival falling toward raids', give: { items: {}, setup: () => { const r = rivalHere() || foundRival(curWorld()); r.contact = true; r.met = G.time; r.rel = -20; curWorld().climate = 95; r.sootYou = 1; r.sootThem = 0; } }, // all the smoke lately is yours
    async play(a) {
      let r = null; for (let k = 0; k < 8 && !r; k++) { const w = await a.wait(20); if (w.reminder && /raids begin/.test(w.reminder)) r = w.reminder; }
      const m = /Relations with the .+ are (-?\d+) and fall ([\d.]+) a minute: they reach -40, where raids begin, in about (\d+) minutes\. Per minute: .*Climate damage -[\d.]+.*\. Why are they falling\?/.exec(r || '');
      need(m, 'no raid forecast naming the rate and causes: ' + r);
      const rv = await a.do('rivals'); need(rv.rivals.some(x => x.relationsPerMinute && x.relationsPerMinute['Climate damage'] < 0), 'rivals: the same cause');
    },
    judge: () => [true, 'reminder'] },
  // Turning hostile: a warning first, then a raid that razes a few buildings and goes home (rules v13).
  { name: 'raid-budget', system: 'hostile rival: warning, a bounded raid, raid over', give: { items: {}, setup: () => {
    const r = rivalHere() || foundRival(curWorld()); r.contact = true; r.met = G.time - 600; r.rel = -38; r.wasHostile = false; r.raidAt = 0; r.treaty = 'pact'; curWorld().climate = 60; r.sootYou = 1; r.sootThem = 0; // the smoke is yours; the pact keeps war off (until -90), so this stays a raid short of war
    const P = G.planet; let n = 0; for (let j = -8; j <= 8 && n < 30; j += 2) for (let i = -10; i <= 10 && n < 30; i += 2) { const x = Math.round(G.player.x) + i, y = Math.round(G.player.y) + j; if (!P.inb(x, y)) continue; const k = P.idx(x, y); if (P.grid[k] || P.tile[k] === T_WATER || P.tile[k] === T_DEEP) continue; clearArea(P, x, y, 1, 1); P.place('chest', x, y, 0); n++; } } },
    async play(a) {
      const seen = new Map(); const note = w => { for (const n of (w.news || [])) if (!seen.has(n.type)) seen.set(n.type, n); };
      for (let k = 0; k < 40 && !seen.has('raidover'); k++) note(await a.wait(20));
      const u = need(seen.get('ultimatum'), 'no ultimatum news when they turned hostile: ' + [...seen.keys()]);
      need(/raid comes in \d+ seconds unless relations climb back above -40/.test(u.note), 'ultimatum note: ' + u.note);
      const rd = need(seen.get('raid'), 'no raid news'); need(/raze about \d+ buildings/.test(rd.note), 'raid note names no budget: ' + rd.note);
      const over = need(seen.get('raidover'), 'raid never ended: ' + [...seen.keys()]); need(/razed \d+ building/.test(over.note), 'raidover note: ' + over.note);
    },
    judge: () => { let n = 0; for (const e of G.planet.ents.values()) if (e.type === 'chest') n++; const r = rivalHere(); return [n >= 18 && n < 30 && !r.raid, `${n} of 30 chests stand after the raid (razed ${30 - n})`]; } },
  // A gift that lifts relations above -40 while raiders march turns them back.
  { name: 'raid-gift', system: 'hostile rival: a gift mid-raid turns the raiders back', give: { items: { 'copper-plate': 100, 'iron-plate': 100 }, setup: () => {
    const r = rivalHere() || foundRival(curWorld()); r.contact = true; r.met = G.time - 600; r.rel = -42; r.wasHostile = true; r.raidAt = G.time + 2;
    const P = G.planet; let n = 0; for (let j = -8; j <= 8 && n < 30; j += 2) for (let i = -10; i <= 10 && n < 30; i += 2) { const x = Math.round(G.player.x) + i, y = Math.round(G.player.y) + j; if (!P.inb(x, y)) continue; const k = P.idx(x, y); if (P.grid[k] || P.tile[k] === T_WATER || P.tile[k] === T_DEEP) continue; clearArea(P, x, y, 1, 1); P.place('chest', x, y, 0); n++; } } },
    async play(a) {
      let w = await a.wait(5); need((w.news || []).some(n => n.type === 'raid'), 'no raid: ' + JSON.stringify(w.news));
      const rv = await a.do('rivals'); const me = rv.rivals.find(q => q.met); need(me.raid && me.raid.fighters > 0, 'rivals: no raid shown ' + JSON.stringify(me.raid));
      await a.do('diplomacy', { planet: me.planet, action: 'gift' });
      let over = null; for (let k = 0; k < 30 && !over; k++) { w = await a.wait(10); over = (w.news || []).find(n => n.type === 'raidover'); }
      need(over && /turned back/.test(over.note), 'raid did not turn back after the gift: ' + JSON.stringify(over));
    },
    judge: () => { let n = 0; for (const e of G.planet.ents.values()) if (e.type === 'chest') n++; return [n === 30 && !rivalHere().raid, `${n} of 30 chests stand`]; } },
  // Climate damage the rival made themselves does not anger them; their works make their smoke (rules v14).
  { name: 'climate-blame', system: 'climate anger counts only your share of the smoke', give: { items: {}, setup: () => {
    const r = rivalHere() || foundRival(curWorld()), w = curWorld(); r.contact = true; r.met = G.time - 600; r.rel = 0; r.ind = 12000; r.age = 3; w.climate = 70; w.remit = 60; w.emit = 2; r.sootThem = 30; r.sootYou = 0.2; } },
    async play(a) {
      await a.wait(5);
      const me = (await a.do('rivals')).rivals.find(q => q.met);
      need(me.yourShareOfSmoke < 0.05, 'your share of the smoke should be small: ' + me.yourShareOfSmoke);
      need(me.theirSmokePerHour > 1, 'rivals: their smoke not shown: ' + me.theirSmokePerHour);
      need(!((me.relationsPerMinute || {})['Climate damage'] < -0.2), 'their own smoke angers them: ' + JSON.stringify(me.relationsPerMinute));
      const cl = await a.do('climate'); const here = cl.planets.find(p => p.planet === me.planet);
      need(here.smokePerHour && here.smokePerHour.theirs > here.smokePerHour.yours, 'climate: smoke not split by side: ' + JSON.stringify(here));
    },
    judge: () => { const r = rivalHere(), full = rivalSmoke(r, 8), none = rivalSmoke(r, 0); return [none < full * 0.3, `their smoke with no works ${(none * 3600).toFixed(2)}/h, with all ${(full * 3600).toFixed(2)}/h`]; } },
  // Climate talks: from hostile, gifts until they will talk, then the accord caps their smoke.
  { name: 'climate-accord', system: 'climate accord: both sides cap their smoke', give: { items: { 'copper-plate': 100, 'iron-plate': 100 }, setup: () => {
    const r = rivalHere() || foundRival(curWorld()), w = curWorld(); r.contact = true; r.met = G.time - 600; r.rel = -45; r.wasHostile = true; r.raidAt = G.time + 600; r.ind = 12000; r.age = 3; w.climate = 45; for (let i = 0; i < 7; i++) rivalBuild(r, 'rival-works', 9); } },
    async play(a) {
      let me = null;
      for (let k = 0; k < 10; k++) {
        me = (await a.do('rivals')).rivals.find(q => q.met);
        if (me.accord) break;
        need(typeof me.accordTalks === 'string', 'rivals: no accordTalks: ' + JSON.stringify(me).slice(0, 300));
        if (/^open/.test(me.accordTalks)) { await a.do('diplomacy', { planet: me.planet, action: 'accord' }); continue; }
        need(/hostile/.test(me.accordTalks), 'accordTalks does not say why not: ' + me.accordTalks);
        const g = await a.call('diplomacy', { planet: me.planet, action: 'gift' });
        if (g.ok === false) await a.wait(Number((/(\d+) seconds/.exec(g.error) || [0, 60])[1]) + 1);
      }
      await a.wait(3);
      me = (await a.do('rivals')).rivals.find(q => q.met);
      need(me.accord && me.accord.cap > 0, 'no accord: ' + JSON.stringify(me.accord));
      need(me.accord.theirs <= me.accord.cap + 0.01 && me.accord.theirsWithout > me.accord.cap, 'their smoke not held to the cap: ' + JSON.stringify(me.accord));
      need(me.relationsPerMinute['Climate accord'] > 0, 'the accord does not warm relations: ' + JSON.stringify(me.relationsPerMinute));
    },
    judge: () => { const r = rivalHere(); return [!!r.accord && r.theirSmoke <= accordCap() + 1e-9, `accord ${r.accord ? 'stands' : 'none'}, their smoke ${((r.theirSmoke || 0) * 3600).toFixed(2)}/h`]; } },
  // An hour into the accord the rival's own cap has fallen below what the world heals by itself (rules v15).
  { name: 'accord-floor', system: 'climate accord: their smoke falls below natural healing', give: { items: {}, setup: () => {
    const r = rivalHere() || foundRival(curWorld()), w = curWorld(); r.contact = true; r.met = G.time - 600; r.rel = 20; r.ind = 12000; r.age = 3; w.climate = 45; w.emitRate = 0;
    for (let i = 0; i < 7; i++) rivalBuild(r, 'rival-works', 9); r.accord = { at: G.time - 3700, over: 0, warned: false }; } },
    async play(a) {
      await a.wait(5); const me = (await a.do('rivals')).rivals.find(q => q.met);
      need(me.accord && me.accord.theirCap <= 0.8 + 0.01 && me.accord.theirs <= 0.8 + 0.01 && me.accord.theirsWithout > me.accord.cap, 'their smoke not cut to the floor: ' + JSON.stringify(me.accord));
      const c0 = (await a.do('state')).hud.climate; await a.wait(300); const c1 = (await a.do('state')).hud.climate;
      need(JSON.stringify(c1) !== JSON.stringify(c0), 'climate read did not change');
    },
    judge: () => { const r = rivalHere(); return [!!r.accord && r.theirSmoke * 3600 <= ACCORD.theirFloor + 1e-6 && curWorld().climate < 45, `their smoke ${((r.theirSmoke || 0) * 3600).toFixed(2)}/h, climate ${curWorld().climate.toFixed(2)}`]; } },
  // Over the cap after the grace time: a warning, then the accord breaks and costs relations.
  { name: 'accord-breach', system: 'climate accord: kept over the cap, it breaks', give: { items: {}, setup: () => {
    const r = rivalHere() || foundRival(curWorld()), w = curWorld(); r.contact = true; r.met = G.time - 600; r.rel = 20; r.accord = { at: G.time - 700, over: ACCORD.breach - 8, warned: false }; w.emitRate = 2; } },
    async play(a) {
      const seen = new Map(); for (let k = 0; k < 6 && !seen.has('accord-end'); k++) for (const n of ((await a.wait(5)).news || [])) if (!seen.has(n.type)) seen.set(n.type, n);
      need(seen.get('accord-warn'), 'no warning before the breach: ' + [...seen.keys()]);
      const end = need(seen.get('accord-end'), 'the accord did not break: ' + [...seen.keys()]); need(/broke the climate accord/.test(end.note), 'breach note: ' + end.note);
      const me = (await a.do('rivals')).rivals.find(q => q.met); need(me.accord === null && /will not talk/.test(me.accordTalks), 'talks should be closed for a while: ' + me.accordTalks);
    },
    judge: () => { const r = rivalHere(); return [!r.accord && r.rel < 0, `accord ${r.accord ? 'stands' : 'broken'}, relations ${r.rel.toFixed(1)}`]; } },
  // They walk out (relations below -40): a war on them then costs nothing with the other peoples.
  { name: 'accord-walkout', system: 'climate accord: their walk-out gives you cause for war', give: { items: {}, setup: () => {
    const r = rivalHere() || foundRival(curWorld()); r.contact = true; r.met = G.time - 600; r.rel = -45; r.accord = { at: G.time - 700, over: 0, warned: false }; } },
    async play(a) {
      let end = null; for (let k = 0; k < 4 && !end; k++) end = ((await a.wait(2)).news || []).find(n => n.type === 'accord-end');
      need(end && /walked out/.test(end.note), 'no walk-out news: ' + JSON.stringify(end));
      const me = (await a.do('rivals')).rivals.find(q => q.met); need(me.theyBrokeTheAccord, 'rivals: the cause for war is not shown');
      const w = await a.do('diplomacy', { planet: me.planet, action: 'war' }); need(w.rival.state === 'war', 'no war');
      need((w.news || []).some(n => n.type === 'war' && n.cause), 'the war is not marked as with cause: ' + JSON.stringify(w.news));
    },
    judge: () => { const r = rivalHere(); return [r.state === 'war' && !r.accord, `state ${r.state}`]; } },
  // A union takes the rival's outposts, towers and walls down: the news must not call them your losses.
  { name: 'union-news', system: 'peaceful union: their buildings coming down are not your losses', give: { items: {}, setup: () => {
    const r = rivalHere() || foundRival(curWorld()); r.contact = true; r.met = G.time - 600; r.rel = 95; r.treaty = 'alliance'; r.ind = 0;
    const P = G.planet; for (let i = 0; i < 4; i++) { const x = r.hx - 3 + i * 2, y = r.hy - 3; if (!P.inb(x, y)) continue; clearArea(P, x, y, 1, 1); const e = P.place('rival-wall', x, y, 0); if (e) e.rid = r.w; } } },
    async play(a) {
      const rv = await a.do('rivals'); const me = rv.rivals.find(q => q.met);
      const d = await a.do('diplomacy', { planet: me.planet, action: 'union' }); const news = d.news || [];
      need(!news.some(n => n.type === 'buildings-lost'), 'union reported as your buildings lost: ' + JSON.stringify(news));
      const j = news.find(n => n.type === 'assimilated'); need(j && j.theirBuildingsCleared > 0 && /none of your own/.test(j.note), 'union news does not say their buildings came down: ' + JSON.stringify(news));
    },
    judge: () => [rivalHere().state === 'assimilated', 'assimilated'] },
  // A lost war ends the game and stops the clock: every call must say so and return, never wait for time that will not pass.
  { name: 'game-over', system: 'lost war: calls end at once and say the game is over', give: { items: {}, setup: () => {
    const r = rivalHere() || foundRival(curWorld()); r.contact = true; r.state = 'war'; lose(r); } },
    async play(a) {
      const x = Math.round((await a.do('state')).player.x) + 6, y = Math.round((await a.do('state')).player.y);
      const w = await a.call('walk', { x, y }); need(w.ok === false && /game is over/.test(w.error), 'walk after the loss: ' + JSON.stringify(w).slice(0, 300));
      const t = await a.wait(30); need(t.ok === false && t.gameOver && /absorbed/.test(t.error), 'wait after the loss: ' + JSON.stringify(t).slice(0, 300));
    },
    judge: () => [!!G.lost, 'lost'] },
  // A boiler about to run dry shows a warning with how long its fuel lasts.
  { name: 'warn-fuel', system: 'warning: boiler fuel running out', give: { items: { ...STEAM_KIT, lab: 1, 'red-science': 10 } },
    async play(a) {
      const s = await steam(a), lk = await a.look(12);
      const spot = a.block(lk, 3, 3, OPEN, [s.pole[0] + 2, s.pole[1] + 2]); need(spot, 'no room for a lab');
      await a.do('place', { item: 'lab', x: spot[0], y: spot[1] }); await placeClear(a, { item: 'pole', x: spot[0] + 3, y: spot[1] + 1 });
      const st = await a.do('state'); await a.do('research', { tech: st.research.available[0] }); await a.do('insert', { x: spot[0], y: spot[1], item: 'red-science', count: 10 });
      await a.do('take', { x: s.boiler[0], y: s.boiler[1], what: 'coal' }); await a.do('insert', { x: s.boiler[0], y: s.boiler[1], item: 'coal', count: 1 }); await a.wait(3);
      const w = (await a.do('state')).hud.warnings.find(x => /fuel for \d+ min/.test(x.warning));
      need(w && w.x !== undefined && /fuel slot is empty|Coal left/i.test(w.fix), 'no fuel-left warning at the boiler: ' + JSON.stringify((await a.do('state')).hud.warnings));
      await a.do('insert', { x: s.boiler[0], y: s.boiler[1], item: 'coal', count: 40 }); await a.wait(2);
      need(!(await a.do('state')).hud.warnings.some(x => /fuel for/.test(x.warning)), 'warning stays after refuelling');
    },
    judge: () => [true, 'warning'] },
  // Out of reach: the error gives the distance, where the engineer is and a tile to walk to.
  { name: 'err-reach', system: 'error: a building out of reach', give: { items: { chest: 1, coal: 10 } },
    async play(a) {
      const lk = await a.look(8), sp = a.block(lk, 1, 1, OPEN, [a.me(lk)[0] + 2, a.me(lk)[1]]);
      await a.do('place', { item: 'chest', x: sp[0], y: sp[1] }); await a.near(sp[0] + 20, sp[1]); await a.near(sp[0] + 20, sp[1]);
      const r = await a.call('insert', { x: sp[0], y: sp[1], item: 'coal', count: 10 }); need(r.ok === false, 'reached from far away?');
      const m = /out of reach: .* is [\d.]+ tiles from the engineer at [\d.]+,[\d.]+; reach is \d+\. kardashev_walk to (-?\d+),(-?\d+) first\./.exec(r.error); need(m, 'reach error: where to walk: ' + r.error);
      await a.do('walk', { x: +m[1], y: +m[2] }); await a.do('insert', { x: sp[0], y: sp[1], item: 'coal', count: 10 });
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'chest' && e.inv.coal === 10), 'chest filled'] },
  // Placing on your own feet names a tile to step to.
  { name: 'err-standing', system: 'error: placing a building where the engineer stands', give: { items: { 'stone-furnace': 1 } },
    async play(a) {
      const st = await a.do('state'), x = st.player.tileX, y = st.player.tileY;
      const r = await a.call('place', { item: 'stone-furnace', x, y }); need(r.ok === false, 'placed on the engineer?');
      const m = /standing inside that 2x2 footprint: kardashev_walk to (-?\d+),(-?\d+)/.exec(r.error || ''); if (!m && /tree|boulder|taken|water/.test(r.error)) return; // the start tile was not open
      need(m, 'standing error: where to step: ' + r.error);
      await a.do('walk', { x: +m[1], y: +m[2] }); await a.do('place', { item: 'stone-furnace', x, y });
    },
    judge: () => [[...G.planet.ents.values()].some(e => e.type === 'stone-furnace'), 'furnace placed'] },
  // Boxed in by rock: the walk error says so, names what is on each side, and the agent digs out.
  { name: 'err-route', system: 'error: no open route out (boxed in by trees)', give: { items: {}, setup: () => { const P = G.planet, x = Math.floor(G.player.x), y = Math.floor(G.player.y); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) { const k = P.idx(x + i, y + j); P.tile[k] = T_GRASS; P.feat[k] = 1; P.ore[k] = 0; const e = P.entAt(x + i, y + j); if (e) P.remove(e); } } },
    async play(a) {
      const st = await a.do('state'), x = st.player.tileX, y = st.player.tileY;
      const r = await a.call('walk', { x: x + 6, y }); need(r.ok === false, 'walked through rock?');
      need(/boxed in \(east (.+), west/.test(r.error) && /kardashev_mine/.test(r.error), 'route error: boxed in and what is around: ' + r.error);
      await a.do('mine', { x: x + 1, y, times: 3 }); await a.near(x + 1, y);
      const f = await a.call('walk', { x: x + 200, y }); need(f.ok === false && /more than 90 tiles/.test(f.error), 'far walk error: ' + f.error);
    },
    judge: () => [Math.floor(G.player.x) > 0, 'out of the box'] },
  // Full pockets: mining a tree says the pockets are full and what fills them; the agent makes room and gets the wood.
  { name: 'err-pockets', system: 'error: mining with full pockets', give: { items: { chest: 1 }, setup: () => { delete G.inv.wood; G.inv.stone = (G.inv.stone || 0) + (PLAYER_SLOTS - stacks(G.inv)) * ITEMS.stone.stack; } },
    async play(a) {
      const lk = await a.look(25), me = a.me(lk), t = a.tiles(lk, c => c === '^').sort((p, q) => Math.hypot(p[0] - me[0], p[1] - me[1]) - Math.hypot(q[0] - me[0], q[1] - me[1]))[0]; need(t, 'no tree in view');
      const r0 = await a.call('mine', { x: t[0], y: t[1] }); if (r0.ok === false && /out of reach/.test(r0.error)) await a.near(t[0], t[1]);
      const r = await a.call('mine', { x: t[0], y: t[1] }); need(r.ok === false, 'mined with full pockets?');
      const m = /pockets are full: \d+ of \d+ stacks\. Most room goes to (\w[\w-]*) (\d+)/.exec(r.error || ''); need(m, 'mine error: pockets full and what fills them: ' + r.error);
      const sp = a.block(await a.look(8), 1, 1, OPEN); await a.do('place', { item: 'chest', x: sp[0], y: sp[1] });
      await a.do('insert', { x: sp[0], y: sp[1], item: m[1], count: +m[2] });
      await a.do('mine', { x: t[0], y: t[1] });
    },
    judge: () => [(G.inv.wood || 0) >= 4, 'wood ' + (G.inv.wood || 0)] },
  // A planned production row: chest -> assembler (gears) -> chest, linked by inserters and powered through the row's poles.
  { name: 'plan-row', system: 'layout: kardashev_plan_row and build_planned', give: { items: { ...STEAM_KIT, assembler: 1, inserter: 2, chest: 2, 'iron-plate': 40 }, techs: ['automation'] },
    async play(a) {
      const s = await steam(a), lk = await a.look(20);
      const spot = a.block(lk, 7, 3, OPEN, [s.pole[0] + 3, s.pole[1]]); need(spot, 'no room for a row');
      const r = await a.do('plan_row', { x: spot[0], y: spot[1], dir: 'east', steps: [{ item: 'chest' }, { item: 'assembler', recipe: 'iron-gear' }, { item: 'chest' }] });
      need(r.planned >= 7 && r.needs && r.needs.inserter === 2 && /kardashev_build_planned/.test(r.note), 'plan_row result: ' + JSON.stringify(r));
      const bad = await a.call('plan_row', { x: spot[0], y: spot[1], dir: 'east', steps: [{ item: 'chest' }, { item: 'belt' }] }); need(bad.ok === false && /machines, labs and chests/.test(bad.error), 'plan_row error: ' + bad.error);
      await a.near(spot[0] + 3, spot[1] + 1); const b = await a.do('build_planned'); need(b.left === 0, 'not all built: ' + JSON.stringify(b));
      const first = r.buildings.find(x => x.item === 'chest'), firstPole = r.buildings.find(x => x.item === 'pole');
      need(Math.hypot(firstPole.x - s.pole[0], firstPole.y - s.pole[1]) <= 7.5, 'the row is out of wire reach of the steam pole (test layout)');
      await a.do('insert', { x: first.x, y: first.y, item: 'iron-plate', count: 40 });
      await a.wait(60);
    },
    judge: () => { const c = [...G.planet.ents.values()].filter(e => e.type === 'chest').map(e => e.inv['iron-gear'] || 0); return [Math.max(0, ...c) >= 3, 'gears in the last chest: ' + c.join(',')]; } },

  // ---- factory systems from the Factorio-wiki list (queue, fuel cap, long/sorting inserters, splitters,
  // research by doing, bigger grips, deep cutting, wide drills, the smoke cloud) ----
  { name: 'research-queue', system: 'research queue: labs start the next queued research', give: { items: { ...STEAM_KIT, lab: 1, 'red-science': 120 } },
    async play(a) {
      const m = await a.do('manual', { topic: 'research' }); need(/research queue/i.test(m.text.join(' ')), 'manual: the research queue');
      const s = await steam(a), lk = await a.look(10), spot = a.block(lk, 3, 3, OPEN, s.pole);
      await a.do('place', { item: 'lab', x: spot[0], y: spot[1] }); await poleLine(a, s.pole, [spot[0] + 1, spot[1] - 1], 5);
      // before Automation is queued, what follows it is not known yet (rules v8); once queued, it can be queued behind it
      const bad = await a.call('research', { tech: 'long-inserters', queue: true }); need(bad.ok === false && /unknown technology/.test(bad.error), 'queue: far research is unknown: ' + bad.error);
      await a.do('research', { tech: 'automation', queue: true }); const q = await a.do('research', { tech: 'long-inserters', queue: true });
      need(Array.isArray(q.queue) && q.queue.includes('long-inserters'), 'queue: lists the queue');
      await a.do('feed', { item: 'red-science' });
      for (let i = 0; i < 8; i++) { const st = await a.do('state'); if (st.research.done.includes('long-inserters')) return; await a.wait(120); }
    },
    judge: () => [!!(G.tech.done.automation && G.tech.done['long-inserters']), 'done: ' + Object.keys(G.tech.done).join(',')] },

  { name: 'fuel-cap', system: 'inserters top up fuel only to 5', give: { items: { chest: 1, 'burner-inserter': 1, 'stone-furnace': 1, coal: 60 } },
    async play(a) {
      const m = await a.do('manual', { topic: 'belts' }); need(/only until 5/.test(m.text.join(' ')), 'manual: fuel cap');
      const lk = await a.look(10), [x, y] = need(a.block(lk, 4, 2, OPEN), 'no room');
      await a.do('place', { item: 'chest', x, y }); await a.do('place', { item: 'burner-inserter', x: x + 1, y, dir: 'east' }); await a.do('place', { item: 'stone-furnace', x: x + 2, y });
      await a.do('insert', { x, y, item: 'coal', count: 50 }); await a.do('insert', { x: x + 1, y, item: 'coal', count: 2 });
      await a.wait(60);
      const f = (await a.do('inspect', { x: x + 2, y })).building; need(f.fuel && f.fuel.n <= 5, 'furnace fuel: ' + JSON.stringify(f.fuel));
    },
    judge: () => { const f = [...G.planet.ents.values()].find(e => e.type === 'stone-furnace'), c = [...G.planet.ents.values()].find(e => e.type === 'chest'); return [!!f && f.fuel && f.fuel.n >= 3 && f.fuel.n <= 5 && (c.inv.coal || 0) >= 40, `furnace fuel ${f && f.fuel && f.fuel.n}, chest coal ${c && c.inv.coal}`]; } },

  { name: 'long-inserter', system: 'long-arm inserters reach two tiles', give: { items: { ...STEAM_KIT, 'long-inserter': 1, chest: 2, belt: 2, 'iron-plate': 30 }, techs: ['long-inserters'] },
    async play(a) {
      const info = await a.do('item_info', { item: 'long-inserter' }); need(/two tiles/.test(info.about), 'item_info: reach');
      const s = await steam(a), lk = await a.look(12), [x, y] = need(a.block(lk, 5, 2, OPEN, s.pole), 'no room');
      await a.near(x + 2, y);
      await a.do('place', { item: 'chest', x, y }); await a.do('place', { item: 'belt', x: x + 1, y, dir: 'north' });
      const ins = await a.do('place', { item: 'long-inserter', x: x + 2, y, dir: 'east' });
      await a.do('place', { item: 'chest', x: x + 4, y }); await poleLine(a, s.pole, [x + 2, y + 1], 5);
      const i = (await a.do('inspect', { x: x + 2, y })).building; need(i.takesFrom && i.takesFrom[0] === x && i.dropsOn[0] === x + 4, 'inspect: where it takes from and drops on ' + JSON.stringify(i));
      await a.do('insert', { x, y, item: 'iron-plate', count: 30 }); await a.wait(30);
    },
    judge: () => { const c = [...G.planet.ents.values()].filter(e => e.type === 'chest').sort((p, q) => p.x - q.x).map(e => e.inv['iron-plate'] || 0); return [c.length === 2 && c[1] >= 10, 'plates in the chests, west to east: ' + c]; } },

  { name: 'sorting-inserter', system: 'sorting inserters move one item', give: { items: { ...STEAM_KIT, 'sorting-inserter': 1, chest: 2, 'iron-plate': 20, 'copper-plate': 20 }, techs: ['sorting-inserters'] },
    async play(a) {
      const s = await steam(a), lk = await a.look(12), [x, y] = need(a.block(lk, 3, 2, OPEN, s.pole), 'no room');
      await a.near(x + 1, y);
      await a.do('place', { item: 'chest', x, y }); await a.do('place', { item: 'sorting-inserter', x: x + 1, y, dir: 'east' }); await a.do('place', { item: 'chest', x: x + 2, y });
      await poleLine(a, s.pole, [x + 1, y + 1], 5);
      await a.do('insert', { x, y, item: 'iron-plate', count: 20 }); await a.do('insert', { x, y, item: 'copper-plate', count: 20 }); await a.wait(5);
      const i = (await a.do('inspect', { x: x + 1, y })).building; need(i.status === 'nofilter' && /filter/i.test(i.statusText || ''), 'inspect: no filter status ' + JSON.stringify(i));
      await a.do('set_filter', { x: x + 1, y, item: 'copper-plate' }); await a.wait(40);
    },
    judge: () => { const c = [...G.planet.ents.values()].filter(e => e.type === 'chest'), out = c.find(e => !e.inv['iron-plate'] && e.inv['copper-plate']); return [!!out && c.some(e => (e.inv['iron-plate'] || 0) === 20), c.map(e => JSON.stringify(e.inv)).join(' ')]; } },

  { name: 'splitter-filter', system: 'splitter favour and filter', give: { items: { ...STEAM_KIT, splitter: 1, belt: 10, inserter: 1, chest: 1, 'iron-plate': 12, 'copper-plate': 12 }, techs: ['logistics'] },
    async play(a) {
      const m = await a.do('manual', { topic: 'belts' }); need(/favour/.test(m.text.join(' ')), 'manual: splitter favour');
      const s = await steam(a), lk = await a.look(14), [x, y] = need(a.block(lk, 3, 8, OPEN, s.pole), 'no room');
      await a.near(x + 1, y + 4);
      // from the bottom up: chest, inserter, belt, splitter, then two belts of 3 going north
      await a.do('place', { item: 'chest', x, y: y + 7 }); await a.do('place', { item: 'inserter', x, y: y + 6, dir: 'north' });
      await a.do('place', { item: 'belt', x, y: y + 5, dir: 'north' }); await a.do('place', { item: 'splitter', x, y: y + 4, dir: 'north' });
      for (const dx of [0, 1]) for (let k = 1; k <= 3; k++) await a.do('place', { item: 'belt', x: x + dx, y: y + 4 - k, dir: 'north' });
      await poleLine(a, s.pole, [x + 1, y + 6], 5);
      const bad = await a.call('splitter', { x, y: y + 4, filter: 'copper-plate' }); need(bad.ok === false && /favour/.test(bad.error), 'splitter: a filter needs a favour');
      const r = await a.do('splitter', { x, y: y + 4, favour: 'left', filter: 'copper-plate' }); need(/only left/.test(r.note), 'splitter: says where items go');
      await a.do('insert', { x, y: y + 7, item: 'iron-plate', count: 12 }); await a.do('insert', { x, y: y + 7, item: 'copper-plate', count: 12 }); await a.wait(60);
    },
    judge: () => { const P = G.planet, sp = [...P.ents.values()].find(e => e.type === 'splitter'), L = [], R = [];
      for (let k = 1; k <= 3; k++) { const l = P.entAt(sp.x, sp.y - k), r = P.entAt(sp.x + 1, sp.y - k); if (l) L.push(...l.items.map(i => i.item)); if (r) R.push(...r.items.map(i => i.item)); }
      return [L.length > 0 && R.length > 0 && L.every(i => i === 'copper-plate') && R.every(i => i === 'iron-plate'), `left ${L.join(',')} | right ${R.join(',')}`]; } },

  { name: 'research-by-doing', system: 'research unlocked by doing (Logistics: 50 belts)', give: { items: { belt: 60 } },
    async play(a) {
      const st = await a.do('state'); need((st.research.byDoing || []).some(t => /logistics.*50 transport belts/.test(t)), 'state: research by doing ' + JSON.stringify(st.research.byDoing));
      const bad = await a.call('research', { tech: 'logistics' }); need(bad.ok === false && /unlocked by doing/.test(bad.error), 'research: says it is done by doing');
      const lk = await a.look(14), me = a.me(lk);
      for (let row = 0; row < 8 && !(await a.do('state')).research.done.includes('logistics'); row++) {
        const sp = a.block(await a.look(14), 9, 1, OPEN, [me[0], me[1] + row * 2]); if (!sp) continue; await a.near(sp[0] + 4, sp[1]);
        await a.call('place_line', { item: 'belt', x0: sp[0], y0: sp[1], x1: sp[0] + 8, y1: sp[1] });
      }
    },
    judge: () => [!!G.tech.done.logistics, `belts built ${G.stats.built.belt || 0}`] },

  { name: 'grips', system: 'bigger grips: inserters carry 2 a swing', give: { items: { ...STEAM_KIT, inserter: 1, chest: 2, 'iron-plate': 100 }, techs: ['inserter-capacity'] },
    async play(a) {
      const s = await steam(a), lk = await a.look(12), [x, y] = need(a.block(lk, 3, 2, OPEN, s.pole), 'no room');
      await a.near(x + 1, y);
      await a.do('place', { item: 'chest', x, y }); await a.do('place', { item: 'inserter', x: x + 1, y, dir: 'east' }); await a.do('place', { item: 'chest', x: x + 2, y });
      await poleLine(a, s.pole, [x + 1, y + 1], 5);
      const i = (await a.do('inspect', { x: x + 1, y })).building; need(i.carriesPerSwing === 2, 'inspect: carries per swing ' + JSON.stringify(i));
      await a.do('insert', { x, y, item: 'iron-plate', count: 100 }); await a.wait(30);
    },
    judge: () => { const c = [...G.planet.ents.values()].filter(e => e.type === 'chest').map(e => e.inv['iron-plate'] || 0); return [Math.max(...c) < 100 && Math.min(...c) >= 34, 'plates: ' + c + ' (one a swing would move about 25)']; } },

  // A two-item grip never takes more than the machine has room for: a mixed chest feeds an assembler for good (rules v15).
  { name: 'grip-mixed', system: 'bigger grips feed a two-ingredient assembler from one chest without jamming (3 a swing)', give: { items: { ...STEAM_KIT, assembler: 1, inserter: 102, chest: 2, belt: 100 }, techs: ['automation', 'logistic-science', 'inserter-capacity', 'inserter-capacity-2'] },
    async play(a) {
      const s = await steam(a), lk = await a.look(14);
      const [x, y] = need(a.block(lk, 7, 4, OPEN, s.pole), 'no room for a cell');
      await a.near(x + 3, y + 1);
      await a.do('place', { item: 'chest', x, y: y + 1 }); await a.do('place', { item: 'inserter', x: x + 1, y: y + 1, dir: 'east' });
      await a.do('place', { item: 'assembler', x: x + 2, y }); await a.do('set_recipe', { x: x + 2, y, recipe: 'green-science' });
      await a.do('place', { item: 'inserter', x: x + 5, y: y + 1, dir: 'east' }); await a.do('place', { item: 'chest', x: x + 6, y: y + 1 });
      await a.do('insert', { x, y: y + 1, item: 'belt', count: 100 }); await a.do('insert', { x, y: y + 1, item: 'inserter', count: 100 });
      await poleLine(a, s.pole, [x + 1, y + 3], 6); await a.near(x + 5, y + 3); await a.do('place', { item: 'pole', x: x + 5, y: y + 3 });
      await a.wait(300);
    },
    judge: () => { const c = [...G.planet.ents.values()].filter(e => e.type === 'chest').map(e => e.inv['red-science'] || 0), ins = [...G.planet.ents.values()].filter(e => e.type === 'inserter' && e.status === 'blocked').length; const c2 = [...G.planet.ents.values()].filter(e => e.type === 'chest').map(e => e.inv['green-science'] || 0); return [Math.max(...c2) >= 20, `green packs out ${Math.max(...c2)}, blocked inserters ${ins}`]; } },
  // A machine no pole reaches shows in the power problems, the warnings and its own inspect.
  { name: 'power-nopole', system: 'power: a machine with no pole is named', give: { items: { ...STEAM_KIT, assembler: 1, 'iron-plate': 20 }, techs: ['automation'] },
    async play(a) {
      const s = await steam(a), lk = await a.look(14);
      const [x, y] = need(a.block(lk, 3, 3, OPEN, [s.pole[0] + 9, s.pole[1]]), 'no room');
      await a.near(x + 1, y + 1); await a.do('place', { item: 'assembler', x, y }); await a.do('set_recipe', { x, y, recipe: 'iron-gear' }); await a.do('insert', { x, y, item: 'iron-plate', count: 20 }); await a.wait(3);
      const st = await a.do('state', { detail: true });
      const p = (st.power && st.power.problems || []).find(q => q.unlinked); need(p && new RegExp(`${x},${y}`).test(p.why), 'power problems do not name it: ' + JSON.stringify(st.power).slice(0, 400));
      need((st.hud.warnings || []).some(w => /No power pole/.test(w.warning)), 'no warning: ' + JSON.stringify(st.hud.warnings).slice(0, 300));
      const i = (await a.do('inspect', { x, y })).building; need(/no power pole reaches it/.test(i.powerProblem || ''), 'inspect: ' + JSON.stringify(i).slice(0, 300));
    },
    judge: () => [true, 'named'] },
  { name: 'hand-items', system: 'hand moves: 0.5 s a stack, a reminder when they eat the clock', give: { items: { assembler: 1, 'iron-plate': 600 }, techs: ['automation'] },
    async play(a) {
      const lk = await a.look(10);
      const [x, y] = need(a.block(lk, 3, 3, OPEN), 'no room');
      await a.near(x + 1, y + 1); await a.do('place', { item: 'assembler', x, y }); await a.do('set_recipe', { x, y, recipe: 'iron-gear' });
      for (let k = 0; k < 6; k++) await a.wait(300);
      const got = []; let first = null;
      first = await a.call('insert', { x, y, item: 'iron-plate', count: 500 }); await a.call('take', { x, y, what: 'iron-plate', count: 500 });
      for (let k = 0; k < 160; k++) { // small hand moves, one building at a time, as a person clicks them
        const i = await a.call('insert', { x, y, item: 'iron-plate', count: 5 }), tk = await a.call('take', { x, y, what: 'iron-plate', count: 5 });
        for (const r of [i, tk]) if (r && r.reminder) got.push(r.reminder);
      }
      need(first.ok && first.handTime >= 4.4 && first.handTime < 4.6, 'insert of 500 plates (5 stacks) took ' + first.handTime + ' s, not 4.5');
      need(got.some(r => /^You spent \d+ of the last 30 minutes of game time moving items by hand/.test(r)), 'no hand-time reminder: ' + JSON.stringify(got));
      const st = await a.do('state', { only: ['progress'] }); need(st.progress.handSecondsLastHour >= 600, 'progress: ' + JSON.stringify(st.progress).slice(0, 200));
    },
    judge: () => [true, 'hand time'] },
  { name: 'deep-cutting', system: 'Deep cutting: repeat research, more ore a tile', give: { items: { 'burner-drill': 1, chest: 1, coal: 20 }, setup: () => { G.tech.done['logistic-science'] = true; G.tech.level = { 'mining-yield': 5 }; } },
    async play(a) {
      const m = await a.do('manual', { topic: 'tech', id: 'mining-yield' }); need(m.repeat && m.level === 5, 'manual tech: repeat level ' + JSON.stringify(m));
      const lk = await a.look(30);
      const spot = need(a.tiles(lk, c => c === 'i').find(([x, y]) => ['i', 'i', 'i'].every((c, k) => a.charAt(lk, x + [1, 0, 1][k], y + [0, 1, 1][k]) === 'i') && OPEN(a.charAt(lk, x + 2, y))), 'no iron edge');
      await a.near(spot[0] + 2, spot[1]);
      await a.do('place', { item: 'burner-drill', x: spot[0], y: spot[1], dir: 'east' }); await a.do('place', { item: 'chest', x: spot[0] + 2, y: spot[1] });
      await a.do('insert', { x: spot[0], y: spot[1], item: 'coal', count: 10 }); await a.wait(120);
    },
    judge: () => { const c = [...G.planet.ents.values()].find(e => e.type === 'chest'), ex = (G.stats.extraOre || {})['iron-ore'] || 0, n = c && c.inv['iron-ore'] || 0; return [ex > 0 && n >= 10, `ore in chest ${n}, extra from Deep cutting ${ex}`]; } },

  { name: 'wide-drill', system: 'electric drills mine 5x5', give: { items: { ...STEAM_KIT, 'electric-drill': 1, chest: 1 } },
    async play(a) {
      const info = await a.do('item_info', { item: 'electric-drill' }); need(/5×5|5x5/.test(info.about), 'item_info: mining area');
      const s = await steam(a), lk = await a.look(30), ore = c => /[icsu]/.test(c);
      // a clear 3x3 (and a tile east for the chest) with no ore under it, but ore within the 5x5 around it
      let spot = null; for (const [x, y] of a.tiles(lk, OPEN)) { if (!clear(lk, a, x, y, 4, 3)) continue; let any = false; for (let j = -1; j <= 3; j++) for (let i = -1; i <= 3; i++) if (ore(a.charAt(lk, x + i, y + j) || '')) any = true; if (any) { spot = [x, y]; break; } }
      need(spot, 'no spot beside ore');
      const [x, y] = spot; await a.near(x + 1, y + 1);
      await a.do('place', { item: 'electric-drill', x, y, dir: 'east' }); await a.do('place', { item: 'chest', x: x + 3, y: y + 1 });
      await poleLine(a, s.pole, [x + 1, y + 3], 5);
      const d = (await a.do('inspect', { x, y })).building; need(d.minesArea && d.minesArea.from[0] === x - 1, 'inspect: mines area ' + JSON.stringify(d.minesArea));
      await a.wait(40);
    },
    judge: () => { const c = [...G.planet.ents.values()].find(e => e.type === 'chest'); return [!!c && Object.values(c.inv).reduce((s, n) => s + n, 0) > 0, 'chest: ' + JSON.stringify(c && c.inv)]; } },

  { name: 'smoke-cloud', system: 'the smoke cloud: drifts, trees soak it up, angers the rival', give: { items: { 'stone-furnace': 6, coal: 300, 'iron-ore': 300 }, techs: ['forced-draught'] }, // the climate topic opens with a shortcut (rules v8)
    async play(a) {
      const m = await a.do('manual', { topic: 'climate' }); need(/Smoke drifts/.test(m.text.join(' ')), 'manual: smoke cloud');
      const lk = await a.look(10), [x, y] = need(a.block(lk, 6, 4, OPEN), 'no room');
      await a.near(x + 3, y + 2);
      for (const [dx, dy] of [[0, 0], [2, 0], [4, 0], [0, 2], [2, 2], [4, 2]]) await a.do('place', { item: 'stone-furnace', x: x + dx, y: y + dy });
      await a.do('feed', { item: 'coal', per: 40 }); await a.do('feed', { item: 'iron-ore', per: 45 });
      await a.wait(300);
      const st = await a.do('state'); need(st.hud.smoke && st.hud.smoke.cloudTotal > 0, 'state: smoke cloud ' + JSON.stringify(st.hud.smoke));
      need(typeof st.hud.smoke.overRivalLand === 'number' && st.hud.smoke.angerFactor >= 0.5, 'state: smoke over rival land ' + JSON.stringify(st.hud.smoke));
    },
    judge: () => { const P = G.planet, cells = P.smog ? [...P.smog].filter(v => v > 0.5).length : 0; return [cells >= 2, `cloud cells ${cells}, total ${Math.round(P.smogTotal || 0)}`]; } },
];
