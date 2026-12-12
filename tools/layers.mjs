// Layer check: a game file may use names from its own layer and the layers below it, never above.
// The simulation must not depend on drawing, the UI or the modes: that keeps it testable and
// keeps replays exact. Uses that were already there when this check was added are listed in
// KNOWN (system files that also draw themselves); the list may only shrink.
//   node tools/layers.mjs
import fs from 'node:fs';
import path from 'node:path';
import * as espree from 'espree';
import * as eslintScope from 'eslint-scope';
import { gameFiles, declaredBy, ROOT } from './game-files.mjs';

export const LAYERS = [
  ['boot', ['replay-boot.js']],
  ['simulation', ['data.js', 'world.js', 'fluids.js', 'trains.js', 'circuits.js', 'logistics.js', 'program.js', 'weather.js', 'ai.js', 'rival.js',
    'galaxy.js', 'platform.js', 'sim.js', 'planets.js', 'people.js', 'links.js', 'megaprojects.js', 'ruins.js', 'stats.js', 'farworlds.js']],
  ['view', ['render.js', 'diorama.js']],
  ['ui', ['guide.js', 'ui.js', 'space.js', 'manual.js', 'share.js', 'update.js', 'systems-guide.js']],
  ['modes', ['api.js', 'disclosure.js', 'demo.js', 'replay-snap.js', 'gym.js', 'bench-mode.js', 'replay.js']],
];

// file -> names it uses from a higher layer today (drawing helpers from render.js)
const KNOWN = {
  'world.js': ['setTileCol'],
  'sim.js': ['setTileCol'],
  'weather.js': ['setTileCol', 'shadow', 'lg', 'rr'],
  'platform.js': ['setTileCol', 'CW', 'CH', 'ctx', 'cam', 'shade2', 'rr', 'shadow', 'lg', 'glow', 'icon'],
  'planets.js': ['setTileCol', 'glow', 'parts', 'shadow', 'lg', 'rr'],
  'people.js': ['glow', 'shadow', 'lg', 'rr'],
  'megaprojects.js': ['rr'],
  'ruins.js': ['lg', 'glow', 'rr', 'shadow'],
};

const base = f => f.split('/').pop();
const layerOf = new Map(LAYERS.flatMap(([, fs_], i) => fs_.map(f => [f, i])));
const files = gameFiles();
const by = declaredBy();
const problems = [];
for (const f of files) if (!layerOf.has(base(f))) problems.push(`${f} has no layer: add it to LAYERS in tools/layers.mjs`);
for (const f of files) {
  const mine = layerOf.get(base(f)); if (mine === undefined) continue;
  const ast = espree.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'), { ecmaVersion: 'latest', sourceType: 'script', range: true });
  const up = new Set();
  for (const r of eslintScope.analyze(ast, { ecmaVersion: 2022, sourceType: 'script' }).globalScope.through) {
    const d = by.get(r.identifier.name);
    if (d && d !== f && layerOf.get(base(d)) > mine) up.add(r.identifier.name + ' (' + d + ')');
  }
  const known = new Set(KNOWN[base(f)] || []);
  for (const u of up) if (!known.has(u.split(' ')[0])) problems.push(`${f} (${LAYERS[mine][0]}) uses ${u} from a higher layer`);
  for (const k of known) if (![...up].some(u => u.startsWith(k + ' '))) problems.push(`${f} no longer uses ${k}: remove it from KNOWN in tools/layers.mjs`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`layers ok: ${files.length} game files in ${LAYERS.length} layers`);
