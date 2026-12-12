// The engineer must never start cut off by water. About one new world in twenty once started on a
// lone islet (the dry patch kept round the spawn sat in a sea). This makes 400 home worlds and 40
// of each other ground world, and checks that the start (or landing site) opens onto real land.
// It also floods a ring round the engineer in a game, saves and loads, and checks a causeway leads out.
// node bench/island-check.mjs
import { Game } from './game.mjs';
const g = await Game.open(); await g.start(20261205);
const bad = await g.page.evaluate(() => {
  const out = []; let s = 20261212;
  const next = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) % 1e9; // seeds the way Play picks them
  for (const p of PLANETS) {
    if (isGasW({ id: p.id, z: 0 })) continue; // gas giants: the engineer stands on decks over cloud by design
    for (let i = 0; i < (p.id === 'home' ? 400 : 40); i++) {
      const seed = next(), P = makeLayers(seed, p.id)[0];
      const [x, y] = p.id === 'home' ? [P.W >> 1, P.H >> 1] : landingSite(P).map(v => v + 1);
      const n = P.landAround(x, y);
      if (n < MAINLAND) out.push(`${p.id} seed ${seed}: the start at ${x},${y} reaches only ${n} tiles`);
    }
  }
  // an old save with the engineer cut off: drown everything 6-9 tiles out, then load it
  const P = G.planet, px = Math.floor(G.player.x), py = Math.floor(G.player.y);
  for (let y = py - 9; y <= py + 9; y++) for (let x = px - 9; x <= px + 9; x++) {
    const d = Math.hypot(x - px, y - py); if (d < 6 || d > 9 || !P.inb(x, y)) continue;
    const k = P.idx(x, y); P.tile[k] = T_WATER; P.feat[k] = 0; P.changed.add(k);
  }
  if (P.landAround(px, py) >= MAINLAND) out.push('the drowned ring did not cut the engineer off');
  loadGame(saveData());
  const Q = G.planet, n = Q.landAround(Math.floor(G.player.x), Math.floor(G.player.y));
  if (n < MAINLAND) out.push(`after loading a save cut off by water the engineer reaches only ${n} tiles`);
  if (!G.events.some(e => e.type === 'causeway')) out.push('no causeway message after loading a cut-off save');
  return out;
});
for (const b of bad) console.log('STUCK', b);
console.log(bad.length ? `${bad.length} starts leave the engineer stuck` : 'every start reaches the mainland, and a cut-off save gets a causeway');
await g.close();
process.exit(bad.length ? 1 : 0);
