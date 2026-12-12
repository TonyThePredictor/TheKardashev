// The website's systems guide must cover every system: each system in src/modes/gym.js (GYM.SYSTEMS)
// has an entry in src/ui/systems-guide.js (name, what, steps, tips, when it opens) and a clip with its
// still in guide/clips/ (<id>.mp4 and <id>.webp, filmed by bench/gym/film-guide.mjs).
//   node bench/gym/guide-check.mjs        (exit 1 and a list when something is missing)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const gym = fs.readFileSync(path.join(ROOT, 'src', 'modes', 'gym.js'), 'utf8');
const block = gym.match(/const SYSTEMS = \[([\s\S]*?)\n\];/);
if (!block) { console.log('guide check: could not read SYSTEMS in gym.js'); process.exit(1); }
const systems = [...block[1].matchAll(/^\s*\{ id: '([^']+)'/gm)].map(m => m[1]);
const ctx = { window: { GUIDE_PAGE: true } }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', 'ui', 'systems-guide.js'), 'utf8') + ';this.S = GUIDE_SYSTEMS; this.Gr = GUIDE_GROUPS;', ctx);
const guide = ctx.S, groups = new Set(ctx.Gr.map(g => g.id)), problems = [];
for (const id of systems) {
  const e = guide.find(s => s.id === id);
  if (!e) { problems.push(`${id}: no entry in src/ui/systems-guide.js`); continue; }
  for (const k of ['name', 'what', 'needs']) if (!e[k]) problems.push(`${id}: no ${k}`);
  for (const k of ['build', 'use']) if (!Array.isArray(e[k]) || !e[k].length) problems.push(`${id}: no ${k} steps`);
  if (!groups.has(e.group)) problems.push(`${id}: unknown group ${e.group}`);
  if (!e.open || !Object.keys(e.open).length) problems.push(`${id}: no rule for when it opens`);
  for (const ext of ['mp4', 'webp']) if (!fs.existsSync(path.join(ROOT, 'guide', 'clips', `${id}.${ext}`))) problems.push(`${id}: no guide/clips/${id}.${ext} (film it: node bench/gym/film-guide.mjs ${id})`);
}
for (const e of guide) if (!systems.includes(e.id)) problems.push(`${e.id}: in src/ui/systems-guide.js but not a system in gym.js`);
const dup = guide.map(s => s.id).filter((id, i, a) => a.indexOf(id) !== i); if (dup.length) problems.push('twice in src/ui/systems-guide.js: ' + dup.join(', '));
console.log(`${systems.length} systems, ${guide.length} guide entries`);
for (const p of problems) console.log('MISSING ' + p);
console.log(problems.length ? 'guide check: FAILED' : 'guide check: every system has a guide entry and a clip');
process.exit(problems.length ? 1 : 0);
