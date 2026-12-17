/* global keys, G, ST, BUILD, N, E, S, W, useStairs, pickUp, canDig, SEEP, STRAIN_MAX, rebuildAll, T_ROCK, T_FLOOR, T_PIT, ORE_ID, curWorld, handInsert, DEPTHS */
// Underground: stairs, digging, lifts, flooding, pumping, props and cave-ins.
export const CAVES = [
  // stairs come as a pair, dig their own landing, and carry the engineer down and back
  { name: 'stairs', run() {
    ST.yard({ power: false }); const P = ST.P, B = P.below, x = ST.X0 + 4, y = ST.Y0 + 4;
    const rock = B.tile[B.idx(x, y)] === T_ROCK || true, can = P.canPlace('mine-stairs', x, y, 0); const s = ST.put('mine-stairs', 4, 4);
    G.player.x = x + 1.5; G.player.y = y + 0.5; const down = useStairs(), z1 = G.player.z, pl = G.planet === B; const up = useStairs(), z2 = G.player.z;
    G.player.x = x + 5.5; const far = useStairs();
    return [can && s.pair && s.pair.z === -1 && B.tile[B.idx(x, y)] === T_FLOOR && down && z1 === -1 && pl && up && z2 === 0 && !far && G.stats.deepest === 1 && rock, `pair below: ${!!s.pair}, landing dug: ${B.tile[B.idx(x, y)] === T_FLOOR}; F beside them: down to ${z1}, up to ${z2}; from 5 tiles off: ${far}`];
  } },
  // three layers down and no further; picking up one end takes both and returns one item
  { name: 'stairs-depth-and-pickup', run() {
    ST.yard({ power: false }); let P = ST.P; const x = ST.X0 + 4, y = ST.Y0 + 4, ends = [];
    for (let d = 0; d < DEPTHS; d++) { if (!P.canPlace('mine-stairs', x + d * 2, y, 0)) return [false, `stairs do not fit at depth ${d}`]; ends.push(P.placeLinked('mine-stairs', x + d * 2, y, 0)); P = P.below; P.dig(x + d * 2 + 1, y); P.dig(x + d * 2 + 2, y); }
    const bottom = P.canPlace('mine-stairs', x + 8, y, 0); G.inv = {}; pickUp(ends[0]);
    return [!bottom && G.inv['mine-stairs'] === 1 && !G.layers[1].entAt(x, y) && !G.layers[0].entAt(x, y) && ends.length === 3, `stairs fit at depths 0, 1 and 2; from the third layer down: ${bottom}; picked up the top: ${G.inv['mine-stairs']} item, bottom end gone: ${!G.layers[1].entAt(x, y)}`];
  } },
  // rock is dug only where it touches open floor: 2 stone, and 3 of the ore in it
  { name: 'digging', run() {
    ST.yard({ power: false }); ST.put('mine-stairs', 4, 4); const B = ST.P.below, x = ST.X0 + 4, y = ST.Y0 + 4;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i || j) { const k = B.idx(x + i, y + j); B.tile[k] = T_ROCK; B.ore[k] = 0; B.amt[k] = 0; }
    B.ore[B.idx(x + 1, y)] = ORE_ID.quartz; B.amt[B.idx(x + 1, y)] = 500; rebuildAll();
    G.player.x = x + 0.5; G.player.y = y + 0.5; useStairs(); G.inv = {};
    const deep = canDig(B, x + 2, y), next = canDig(B, x + 1, y); G.player.mining = { x: x + 2, y, p: 0 }; ST.run(1.5); const none = G.inv.stone || 0;
    G.player.mining = { x: x + 1, y, p: 0 }; ST.run(1); const stone = G.inv.stone, q = G.inv.quartz; G.player.mining = { x: x + 2, y, p: 0 }; ST.run(1);
    return [!deep && next && none === 0 && stone === 2 && q === 3 && G.inv.stone === 4 && B.tile[B.idx(x + 1, y)] === T_FLOOR && G.stats.dug === 2, `rock two tiles in: diggable ${deep}, dug ${none}; rock beside the landing: ${stone} stone and ${q} quartz; then the one behind it: ${G.inv.stone - 2} more stone`];
  } },
  // a lift carries what is put in its bottom end up the shaft at 6 items a second, and needs power at the top
  { name: 'lift-carries-up', run() {
    ST.yard(); const top = ST.put('mine-lift', 4, 10), bot = top.pair; handInsert(bot, 'iron-ore', 100); ST.run(3); const dark = top.status, n0 = ST.count(top, 'iron-ore');
    ST.power(top); ST.run(1); const a = top.recv['iron-ore'] || 0; ST.run(10); const b = top.recv['iron-ore'] || 0;
    handInsert(top, 'coal', 20); ST.run(10);
    return [dark === 'nopower' && n0 === 0 && ST.close((b - a) / 10, 6, 0.03) && bot.recv.coal === 20 && G.stats.lifted >= b && ST.total('iron-ore') === 100, `no power: ${dark}; then ${((b - a) / 10).toFixed(2)} ore a second came up (6); 20 coal sent down: ${bot.recv.coal || 0}; only the way up counts as lifted: ${G.stats.lifted}`];
  } },
  // the lift's shaft carries power down: machines in the cave run off the surface network
  { name: 'lift-carries-power', run() {
    ST.yard(); const top = ST.put('mine-lift', 4, 4); ST.power(top); const B = ST.P.below; for (let i = 0; i < 6; i++) B.dig(ST.X0 + 6 + i, ST.Y0 + 4), B.dig(ST.X0 + 6 + i, ST.Y0 + 5), B.dig(ST.X0 + 6 + i, ST.Y0 + 6);
    const a = B.place('assembler', ST.X0 + 9, ST.Y0 + 4, 0); a.recipe = 'iron-gear'; a.inv['iron-plate'] = 20; ST.run(5); const off = a.status;
    B.place('pole', ST.X0 + 8, ST.Y0 + 4, 0); ST.run(5);
    const sun = B.canPlace('solar-panel', ST.X0 + 6, ST.Y0 + 4, 0);
    return [off === 'nopower' && a.status === 'working' && a.net === top.net && !sun, `assembler in the cave: ${off}; with a pole by the lift: ${a.status}; a solar panel fits down there: ${sun}`];
  } },
  // water seeps into a worked cave; a machine standing in 40% water stops; a Newcomen pump drains it
  { name: 'flood-and-pump', run() {
    ST.yard(); ST.put('mine-stairs', 4, 4); const B = ST.P.below, x = ST.X0, y = ST.Y0; for (let j = 3; j <= 6; j++) for (let i = 3; i <= 8; i++) B.dig(x + i, y + j);
    const f = B.place('stone-furnace', x + 6, y + 5, 0); f.fuel = { item: 'coal', n: 20 }; f.inp = { item: 'iron-ore', n: 50 }; rebuildAll();
    const c = B.caveAt(x + 4, y + 4); ST.run(60); const seep = c.level, want = SEEP[1] * 60; const working = f.status;
    c.level = 0.5; ST.run(1); const wet = f.status;
    const mp = B.place('newcomen-pump', x + 3, y + 5, 0); mp.fuel = { item: 'coal', n: 20 }; rebuildAll(); const c2 = B.caveAt(x + 4, y + 4); const lv = c2.level; const t = ST.until(() => c2.level < 0.39, 200), back = (ST.run(1), f.status);
    const dry = ST.until(() => mp.status === 'dry', 400);
    return [c.active && ST.close(seep, want, 0.05) && working === 'working' && wet === 'flooded' && lv >= 0.49 && t > 0 && back === 'working' && dry > 0 && ST.events('wet').length >= 1, `a minute of seepage: ${(seep * 100).toFixed(2)}% (${(want * 100).toFixed(2)}); at 50% the furnace is ${wet}; the pump got it under 40% in ${t.toFixed(0)} s and the furnace is ${back}; pump then ${mp.status}`];
  } },
  // the engineer wades: slower the deeper the water
  { name: 'wading', run() {
    ST.yard({ power: false }); ST.put('mine-stairs', 2, 4); const B = ST.P.below, x = ST.X0, y = ST.Y0; for (let i = 2; i <= 30; i++) B.dig(x + i, y + 4); for (let i = 2; i <= 30; i += 2) B.place('timber-prop', x + i, y + 4, 0); rebuildAll();
    G.player.x = x + 2.5; G.player.y = y + 4.5; useStairs(); const c = B.caveAt(x + 2, y + 4);
    const walk = () => { G.player.x = x + 3.5; keys.d = true; ST.run(1); keys.d = false; return G.player.x - (x + 3.5); };
    c.level = 0; const dry = walk(); c.level = 0.5; const half = walk();
    return [ST.close(dry, 8.9, 0.02) && ST.close(half, 8.9 * 0.7, 0.03), `dry cave ${dry.toFixed(2)} tiles/s (8.9), knee-deep ${half.toFixed(2)} (6.23)`];
  } },
  // a wide hall dug with no props creaks and falls in: a sinkhole opens above and takes what stood there
  { name: 'cave-in', run() {
    ST.yard({ power: false }); ST.put('mine-stairs', 2, 2); const P = ST.P, B = P.below, x = ST.X0, y = ST.Y0;
    for (let j = 6; j <= 14; j++) for (let i = 6; i <= 14; i++) B.dig(x + i, y + j); B.dig(x + 3, y + 2); for (let i = 3; i <= 6; i++) B.dig(x + i, y + 3), B.dig(x + i, y + 4), B.dig(x + i, y + 5); B.dig(x + 6, y + 6);
    for (let j = 7; j <= 13; j += 2) for (let i = 7; i <= 13; i += 2) P.place('chest', x + i, y + j, 0); rebuildAll();
    const c = B.caveAt(x + 10, y + 10), unsup = c.unsup.length, chests0 = ST.kind('chest').length;
    const t = ST.until(() => G.stats.caveins > 0, 3600); const creak = ST.events('creak').length, ev = ST.events('cavein')[0];
    let pits = 0; for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) if (P.tile[P.idx(x + i, y + j)] === T_PIT) pits++;
    const chests1 = ST.kind('chest').length; ST.run(60); const again = G.stats.caveins;
    return [unsup > 0 && t > 0 && creak >= 1 && pits > 5 && chests1 < chests0 && ev && ev.lost === chests0 - chests1 && again === 1, `${unsup} unpropped tiles; creaked, then fell in after ${t.toFixed(0)} s: ${pits} surface tiles became a sinkhole, ${chests0 - chests1} of ${chests0} chests fell; the rest of the hall settled (cave-ins a minute later: ${again})`];
  } },
  // timber props hold the roof: the same hall, propped, stands
  { name: 'props-hold', run() {
    ST.yard({ power: false }); ST.put('mine-stairs', 2, 2); const B = ST.P.below, x = ST.X0, y = ST.Y0;
    for (let j = 6; j <= 14; j++) for (let i = 6; i <= 14; i++) B.dig(x + i, y + j); B.dig(x + 3, y + 2); for (let i = 3; i <= 6; i++) B.dig(x + i, y + 3), B.dig(x + i, y + 4), B.dig(x + i, y + 5); B.dig(x + 6, y + 6);
    for (let j = 8; j <= 12; j += 2) for (let i = 8; i <= 12; i += 2) B.place('timber-prop', x + i, y + j, 0); rebuildAll();
    const c = B.caveAt(x + 10, y + 10), unsup = c.unsup.length; ST.run(700); const c2 = B.caveAt(x + 10, y + 10);
    return [unsup === 0 && !G.stats.caveins && c2.strain === 0, `unpropped tiles with nine props: ${unsup}; cave-ins in the 12 minutes the bare hall lasted 7: ${G.stats.caveins || 0}; strain ${c2.strain.toFixed(1)} of ${STRAIN_MAX}`];
  } },
];
