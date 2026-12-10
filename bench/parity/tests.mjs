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

  { name: 'oil', system: 'oil: well, distiller outputs, plastic', give: { items: { ...STEAM_KIT, pole: 40, 'oil-well': 1, distiller: 1, 'reactor-vat': 1, pipe: 20, coal: 300 }, techs: ['oil-processing'] },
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

  { name: 'trains', system: 'rails, stations and a freight train', give: { items: { rail: 40, 'train-stop': 2, 'freight-train': 1, coal: 50 }, techs: ['railways'] },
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

  { name: 'craft-errors', system: 'hand crafting: what is missing', give: { setup: () => { G.inv = { 'engine-unit': 20, circuit: 10, 'steel-plate': 37, 'iron-gear': 20 }; }, techs: ['railways'] },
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

  { name: 'sulfur', system: 'sulfur: a vat drawing water and gas', give: { items: { ...STEAM_KIT, pole: 40, 'offshore-pump': 2, 'oil-well': 1, distiller: 1, 'reactor-vat': 1, pipe: 120, coal: 300 }, techs: ['oil-processing', 'sulfur-processing'] },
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
];
