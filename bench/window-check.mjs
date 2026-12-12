// Opens the window of every machine that takes a recipe, once for each recipe it can make, and
// checks the text a player reads there has no "NaN" or "undefined" in it (a fluid-only recipe,
// such as a distiller's, once showed "NaN undefined/min"). node bench/window-check.mjs
import { Game } from './game.mjs';
const g = await Game.open(); await g.start(20261205);
const bad = await g.page.evaluate(() => {
  const P = G.planet, K = window.KARDASHEV, out = [];
  for (const id in TECH) G.tech.done[id] = true;
  const x = Math.floor(G.player.x) + 4, y = Math.floor(G.player.y) + 4;
  for (const type of Object.keys(BUILD)) {
    const b = BUILD[type], recipes = RECIPES.filter(r => r.by ? r.by === b.makes || (b.kind === 'furnace' && r.by === 'furnace') : b.kind === 'assembler');
    if (!['assembler', 'chem'].includes(b.kind) || !recipes.length) continue;
    const e = P.place(type, x, y, 0);
    for (const r of recipes) {
      e.recipe = r.id; K.openEntity(e);
      const text = document.getElementById('win').innerText;
      const m = /NaN|undefined/.exec(text); if (m) out.push(`${type} making ${r.id}: "${text.slice(Math.max(0, m.index - 40), m.index + 30).replace(/\s+/g, ' ')}"`);
    }
    K.closeWin(); P.remove(e);
  }
  return out;
});
if (g.errors.length) bad.push(...g.errors.map(e => 'page error: ' + e));
for (const b of bad) console.log('BAD  ' + b);
console.log(bad.length ? `${bad.length} windows show NaN or undefined` : 'machine windows: no NaN or undefined');
await g.close(); process.exit(bad.length ? 1 : 0);
