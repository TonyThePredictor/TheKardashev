// ============================================================
// The gym: every game system on its own.
// One small scenario per system: a fixed world, a few items and research, sometimes
// a little already built (a power plant, a smelting line), and one goal with a check
// that reads the game state. An agent plays a scenario through the same kardashev_*
// tools as the benchmark (bench/gym/), and a person plays the same scenario in the
// browser (#gym). If an agent cannot make a system work here, alone, the system or
// what its tools say is the problem.
//   #gym              the list of scenarios, with your best times
//   #gym=<id>         play one scenario
// GYM.systems lists every system with the code, buildings and tools it owns;
// bench/gym/coverage.mjs fails when a building, a tool or a game file has no system.
// ============================================================
'use strict';
{
const K = window.KARDASHEV;

// ---------- every system in the game: what code, buildings and agent tools belong to it ----------
// tools: the agent tools a player of this system needs (kardashev_ dropped); builds: building types it owns
const SYSTEMS = [
  { id: 'hand', name: 'Hand work: mining, crafting, pockets', files: ['world.js', 'sim.js', 'api.js'], tools: ['state', 'look', 'walk', 'mine', 'craft', 'recipes', 'item_info', 'pick_up', 'batch', 'wait'], builds: [] },
  { id: 'smelting', name: 'Smelting: stone, steel and electric furnaces', files: ['sim.js'], tools: ['place', 'feed', 'insert', 'collect', 'take'], builds: ['stone-furnace', 'steel-furnace', 'electric-furnace'] },
  { id: 'drills', name: 'Mining drills', files: ['sim.js'], tools: ['place', 'rotate', 'insert'], builds: ['burner-drill', 'electric-drill'] },
  { id: 'steam', name: 'Steam power and the electric grid', files: ['sim.js'], tools: ['place', 'inspect', 'state'], builds: ['offshore-pump', 'boiler', 'steam-engine', 'pole'] },
  { id: 'workshop', name: 'Workshop (coal-fired basic parts)', files: ['sim.js', 'data.js'], tools: ['place', 'set_recipe', 'insert', 'collect'], builds: ['workshop'] },
  { id: 'assembly', name: 'Assemblers and fabricators', files: ['sim.js', 'data.js'], tools: ['set_recipe', 'insert', 'collect'], builds: ['assembler', 'assembler-2', 'fabricator'] },
  { id: 'inserters', name: 'Chests and inserters', files: ['sim.js'], tools: ['place', 'rotate', 'take', 'inspect', 'set_filter'], builds: ['chest', 'iron-chest', 'burner-inserter', 'inserter', 'fast-inserter', 'long-inserter', 'sorting-inserter'] },
  { id: 'belts', name: 'Belts, splitters and belt tunnels', files: ['sim.js', 'supply.js', 'supply-graph.js'], tools: ['place_line', 'rotate', 'splitter', 'supply'], builds: ['belt', 'fast-belt', 'splitter', 'belt-tunnel', 'fast-belt-tunnel'] },
  { id: 'research', name: 'Research and labs', files: ['sim.js', 'data.js'], tools: ['research', 'manual'], builds: ['lab'] },
  { id: 'layout', name: 'Layout plans and blueprints', files: ['stats.js', 'api.js'], tools: ['plan_row', 'build_planned', 'cancel_plans', 'blueprints', 'blueprint_capture', 'blueprint_place', 'blueprint_export', 'blueprint_import'], builds: [] },
  { id: 'production', name: 'Production statistics', files: ['stats.js'], tools: ['production', 'production_history'], builds: [] },
  { id: 'caves', name: 'Caves, depth and roof props', files: ['world.js', 'sim.js'], tools: ['stairs', 'mine'], builds: ['mine-stairs', 'timber-prop'] },
  { id: 'lift', name: 'Mine lifts', files: ['sim.js', 'world.js'], tools: ['place', 'inspect', 'stairs'], builds: ['mine-lift'] },
  { id: 'drainage', name: 'Flooding and mine drainage', files: ['world.js', 'sim.js'], tools: ['place', 'state'], builds: ['newcomen-pump'] },
  { id: 'fluids', name: 'Fluids: pipes, tanks and flushing', files: ['fluids.js'], tools: ['flush', 'inspect'], builds: ['pipe', 'pipe-tunnel', 'storage-tank'] },
  { id: 'oil', name: 'Oil and chemistry', files: ['fluids.js', 'sim.js'], tools: ['set_recipe', 'inspect'], builds: ['oil-well', 'distiller', 'reactor-vat'] },
  { id: 'trains', name: 'Trains, roads and semaphores', files: ['trains.js'], tools: ['train', 'place_line'], builds: ['rail', 'road', 'train-stop', 'freight-train', 'cargo-wagon', 'semaphore', 'junction-semaphore'] },
  { id: 'signals', name: 'Signal wires and logic boxes', files: ['circuits.js'], tools: ['wire', 'logic'], builds: ['dial-box', 'comparator', 'reckoner', 'signal-lamp'] },
  { id: 'solar', name: 'Solar panels and battery banks', files: ['sim.js'], tools: ['place', 'state'], builds: ['solar-panel', 'battery-bank'] },
  { id: 'climate', name: 'Climate, storms, shortcuts and clean power', files: ['weather.js', 'links.js'], tools: ['climate', 'shortcut'], builds: ['water-wheel', 'tree-nursery', 'scrubber', 'lightning-rod', 'force-field', 'reclaimer'] },
  { id: 'fission', name: 'Nuclear fission', files: ['weather.js'], tools: ['place', 'insert', 'inspect'], builds: ['fission-reactor', 'centrifuge'] },
  { id: 'minds', name: 'Fusion and machine minds', files: ['weather.js', 'ai.js'], tools: ['place', 'insert', 'state'], builds: ['fusion-reactor', 'compute-farm', 'oversight-center'] },
  { id: 'drones', name: 'Drones and logistic chests', files: ['logistics.js'], tools: ['request'], builds: ['drone-dock', 'provider-chest', 'requester-chest'] },
  { id: 'boosters', name: 'Booster towers and upgrade chips', files: ['logistics.js'], tools: ['insert', 'inspect'], builds: ['booster-tower'] },
  { id: 'people', name: 'People: homes, food and morale', files: ['people.js'], tools: ['people'], builds: ['cottage', 'row-houses', 'tower-block', 'arcology', 'farm', 'greenhouse', 'market-hall', 'tavern', 'broadcast-tower'] },
  { id: 'rivals', name: 'Rivals and diplomacy', files: ['rival.js', 'links.js'], tools: ['rivals', 'diplomacy'], builds: ['trade-post'], world: ['rival-hall', 'rival-outpost', 'rival-tower', 'rival-works', 'rival-wall'] },
  { id: 'war', name: 'Defence and war', files: ['rival.js'], tools: ['diplomacy', 'place', 'insert'], builds: ['stone-wall', 'gun-tower', 'laser-tower', 'barracks'] },
  { id: 'rockets', name: 'Rockets and the space programme', files: ['program.js', 'space.js'], tools: ['launch', 'silo_settings', 'planets'], builds: ['rocket-silo', 'landing-pad'] },
  { id: 'colonies', name: 'Colonies and strange worlds', files: ['planets.js', 'world.js'], tools: ['travel', 'planets', 'launch'], builds: ['magma-tap', 'heat-coil', 'lift-cell', 'gas-skimmer'], world: ['colony-hub'] },
  { id: 'platforms', name: 'Orbital platforms', files: ['platform.js'], tools: ['platforms', 'platform_fly', 'platform_route', 'travel'], builds: ['platform-helm', 'rock-snare', 'thruster', 'deflector', 'drop-chute'] },
  { id: 'dyson', name: 'The Dyson sphere', files: ['program.js'], tools: ['launch', 'planets'], builds: ['beam-receiver', 'planet-breaker'] },
  { id: 'galaxy', name: 'The galaxy: star forges, seed ships, far worlds', files: ['galaxy.js', 'farworlds.js'], tools: ['galaxy', 'seed'], builds: ['star-forge'] },
  { id: 'mega', name: 'Megaprojects and the long fade', files: ['megaprojects.js'], tools: ['megaprojects', 'launch'], builds: ['hole-tap'] },
  { id: 'ruins', name: 'Thren ruins and the Call', files: ['ruins.js'], tools: ['ruins', 'ruin_act'], builds: ['still-engine', 'thren-ward', 'listening-dish'] },
  { id: 'help', name: 'Help for the player: manual, warnings, reminders, guide', files: ['manual.js', 'guide.js', 'share.js', 'api.js'], tools: ['manual', 'state', 'report_bug'], builds: [] },
];
// files that draw, record or explain, and simulate nothing: not systems
const NOT_SYSTEMS = ['systems-guide.js', 'render.js', 'machines.js', 'ui.js', 'diorama.js', 'demo.js', 'replay.js', 'replay-boot.js', 'replay-snap.js', 'report.js', 'bench-mode.js', 'gym.js', 'data.js', 'update.js', 'disclosure.js',
  // people-only views and comforts: they read the game and change no rules (sound, bottleneck trace, coming back, splits and feats, warnings)
  'sound.js', 'flowtrace.js', 'returns.js', 'controls.js', 'splits-ai.js', 'splits.js', 'watch.js', 'perf.js', 'helpers.js', 'overdrive.js', 'play.js', 'savepack.js'];

// ---------- helpers for scenario set-up (they build without pockets or reach) ----------
const me = () => [Math.floor(G.player.x), Math.floor(G.player.y)];
const onPlayer = (x, y, w, h) => G.player.x + 0.6 > x && G.player.x - 0.6 < x + w && G.player.y + 0.6 > y && G.player.y - 0.6 < y + h;
// the nearest top-left tile from (cx, cy) outwards where a building fits (test: an extra rule)
function find(type, cx, cy, dir = 0, test, maxR = 40) {
  const P = G.planet, [w, h] = P.dims(type, dir);
  for (let r = 0; r <= maxR; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    const x = cx + i, y = cy + j;
    if (onPlayer(x - 1, y - 1, w + 2, h + 2)) continue;
    if (P.canPlace(type, x, y, dir) && (!test || test(x, y, w, h))) return [x, y];
  }
  return null;
}
function put(type, x, y, dir = 0) { const P = G.planet; return BUILD[type].link ? P.placeLinked(type, x, y, dir) : P.place(type, x, y, dir); }
function near(type, dx, dy, dir = 0, test) { const [x, y] = me(), s = find(type, x + dx, y + dy, dir, test); if (!s) throw new Error('gym set-up: no room for ' + type); return put(type, s[0], s[1], dir); }
const fill = (e, item, n) => handInsert0(e, item, n);
// a running power plant (a fuelled fusion reactor) with a pole beside it: power is there, the player brings it on with poles
function powerPlant(dx = -9, dy = 5) {
  const r = near('fusion-reactor', dx, dy); fill(r, 'fusion-cell', 10);
  const s = find('pole', r.x + 4, r.y + 1, 0, null, 3) || find('pole', r.x - 1, r.y + 1, 0, null, 3);
  const p = put('pole', s[0], s[1]);
  return { reactor: r, pole: p };
}
// a w x h top-left of ore tiles (all of one kind) near the player, with room east of it
function oreSpot(ore, w = 2, h = 2, room) {
  const P = G.planet, id = ORE_ID[ore], [cx, cy] = me();
  for (let r = 2; r < 60; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    const x = cx + i, y = cy + j; let ok = true;
    for (let b = 0; b < h && ok; b++) for (let a = 0; a < w && ok; a++) if (!P.inb(x + a, y + b) || P.ore[P.idx(x + a, y + b)] !== id) ok = false;
    if (ok && P.canPlace('burner-drill', x, y, 1) && (!room || room(x, y))) return [x, y];
  }
  return null;
}
const ents = (type, P = G.planet) => [...P.ents.values()].filter(e => e.type === type);
const allEnts = type => { const out = []; for (const w of G.worlds) for (const L of w.layers) for (const e of L.ents.values()) if (e.type === type) out.push(e); return out; };
const handOf = (e, item) => ((G.gym.hand[e.id] || {})[item]) || 0;
const delta = (map, k) => ((G.stats[map] || {})[k] || 0) - ((G.gym.base[map] || {})[k] || 0);
const sumInv = (e, item) => (e.inv && e.inv[item]) || 0;
const STEAM_KIT = { 'offshore-pump': 1, boiler: 1, 'steam-engine': 1, pole: 20, coal: 200 };
const SILO_PARTS = { 'low-density-structure': 100, 'rocket-fuel': 100, 'rocket-control-unit': 100 };
// a powered silo with a rocket already built: the space scenarios test what flies, not the silo
function builtSilo(power) {
  const s = near('rocket-silo', 8, -2, 0, (x, y) => { const P = G.planet; for (let j = -6; j < 11; j++) for (let i = -6; i < 11; i++) if (P.grid[P.idx(x + i, y + j)]) return false; return true; });
  s.parts = partsNeeded();
  const p = find('pole', s.x - 1, s.y + 2, 0, null, 2); if (p) put('pole', p[0], p[1]);
  return s;
}

// ---------- the scenarios: one per system ----------
// give: the player's pockets (replacing the starting kit) and research done; setup: what is already built
// check(): [passed, how far] read from the game state; calls and seconds: the budget
const SCENARIOS = [
  { id: 'hand', system: 'hand', name: 'Hand work', calls: 120, seconds: 2400,
    goal: 'Make a burner mining drill by hand from raw resources and hold it in your pockets. You start with empty pockets.',
    give: { items: {} },
    check: () => [(G.inv['burner-drill'] || 0) >= 1 || delta('built', 'burner-drill') > 0, `burner drills held: ${G.inv['burner-drill'] || 0}`] },

  { id: 'smelting', system: 'smelting', name: 'Steel from ore', calls: 60, seconds: 1800,
    goal: 'Hold 5 steel plates. You have iron ore, coal and two stone furnaces; Steel is researched.',
    give: { items: { 'stone-furnace': 2, 'iron-ore': 100, coal: 50 }, techs: ['steel'] },
    check: () => [(G.inv['steel-plate'] || 0) >= 5, `steel plates held: ${G.inv['steel-plate'] || 0} of 5`] },

  { id: 'drills', system: 'drills', name: 'Drill into furnace', calls: 60, seconds: 1800,
    goal: 'Get 30 iron plates smelted from ore that burner drills mined and dropped straight into furnaces. Never put iron ore into a furnace by hand (fuel by hand is fine).',
    give: { items: { 'burner-drill': 2, 'stone-furnace': 2, coal: 60 } },
    check: () => { const plates = delta('smelted', 'iron-plate'), hand = G.gym.handItems['iron-ore'] || 0; return [plates >= 30 && hand === 0, `plates smelted: ${plates} of 30; iron ore put in by hand: ${hand}${hand ? ' (not allowed)' : ''}`]; } },

  { id: 'steam', system: 'steam', name: 'Steam power', calls: 60, seconds: 1800,
    goal: 'Build steam power and run an assembler on it: 10 iron gear wheels made by the assembler.',
    give: { items: { ...STEAM_KIT, assembler: 1, 'iron-plate': 50 }, techs: ['automation'] },
    check: () => { const n = delta('assembled', 'iron-gear'); return [n >= 10, `gears made by assemblers: ${n} of 10`]; } },

  { id: 'workshop', system: 'workshop', name: 'Gears from a workshop', calls: 50, seconds: 1800,
    goal: 'Make 20 basic parts (gears, copper cable, circuits or pipes) in workshops. A workshop burns coal and needs no power or research.',
    give: { items: { workshop: 1, coal: 20, 'iron-plate': 60 } },
    check: () => { const n = (G.stats.shop || 0) - (G.gym.base.shop || 0); return [n >= 20, `parts made by workshops: ${n} of 20`]; } },

  { id: 'assembly', system: 'assembly', name: 'Brass packs in assemblers', calls: 60, seconds: 1800,
    goal: 'Make 10 brass packs (red-science) in assemblers. A power plant already runs west of you: bring its power to your machines with poles.',
    give: { items: { assembler: 3, pole: 10, 'iron-plate': 100, 'copper-plate': 50 }, techs: ['automation'] },
    setup: () => { powerPlant(); },
    check: () => { const n = delta('assembled', 'red-science'); return [n >= 10, `brass packs made by assemblers: ${n} of 10`]; } },

  { id: 'inserters', system: 'inserters', name: 'Gears without hands', calls: 60, seconds: 1800,
    goal: 'Gears must reach a chest by themselves: an inserter moves iron plates from a chest into an assembler, and another moves its gears into a second chest. Pass: 20 gears in a chest you did not fill by hand, from an assembler you never fed plates by hand. A power plant runs west of you.',
    give: { items: { assembler: 1, inserter: 2, chest: 2, pole: 10, 'iron-plate': 100 }, techs: ['automation'] },
    setup: () => { powerPlant(); },
    check: () => {
      const fedAsm = ents('assembler').some(e => handOf(e, 'iron-plate') > 0);
      const best = Math.max(0, ...ents('chest').filter(c => !handOf(c, 'iron-gear')).map(c => sumInv(c, 'iron-gear')));
      return [best >= 20 && !fedAsm, `gears in a chest: ${best} of 20${fedAsm ? '; the assembler was fed plates by hand (not allowed)' : ''}`];
    } },

  { id: 'belts', system: 'belts', name: 'Plates by belt', calls: 60, seconds: 1800,
    goal: 'A chest of 200 iron plates stands next to you. Carry 50 of them by belt to a chest at least 10 tiles away from it, using only inserters and belts to move them (no plates by hand into the far chest). A power plant runs west of you.',
    give: { items: { belt: 40, inserter: 4, chest: 2, pole: 10, splitter: 1, 'belt-tunnel': 2 }, techs: ['logistics'] },
    setup: () => { powerPlant(); const c = near('chest', 3, 0); fill(c, 'iron-plate', 200); c.gymSource = true; G.gym.src = [c.x, c.y]; },
    check: () => {
      const [sx, sy] = G.gym.src || [0, 0];
      const far = ents('chest').filter(c => !c.gymSource && !handOf(c, 'iron-plate') && Math.hypot(c.x - sx, c.y - sy) >= 10);
      const n = far.reduce((a, c) => a + sumInv(c, 'iron-plate'), 0);
      return [n >= 50, `plates in chests 10+ tiles from the source: ${n} of 50`];
    } },

  { id: 'research', system: 'research', name: 'First research', calls: 50, seconds: 1800,
    goal: 'Complete one research. You have a lab and brass packs; a power plant runs west of you.',
    give: { items: { lab: 2, pole: 10, 'red-science': 40 } },
    setup: () => { powerPlant(); },
    check: () => { const n = Object.keys(G.tech.done).length - G.gym.base.techs; return [n >= 1, `research completed: ${n} of 1; under way: ${G.tech.cur || 'none'}`]; } },

  { id: 'sorting', system: 'inserters', name: 'Sort a mixed chest', calls: 50, seconds: 1800,
    goal: 'A chest next to you holds iron and copper plates mixed. Get 15 copper plates, and no iron, into another chest using a sorting inserter (set its filter). No plates into that chest by hand. A power plant runs west of you.',
    give: { items: { 'sorting-inserter': 1, chest: 1, pole: 10 }, techs: ['sorting-inserters'] },
    setup: () => { powerPlant(); const c = near('chest', 3, 0); fill(c, 'iron-plate', 30); fill(c, 'copper-plate', 30); c.gymSource = true; },
    check: () => {
      const best = Math.max(0, ...ents('chest').filter(c => !c.gymSource && !handOf(c, 'copper-plate') && !sumInv(c, 'iron-plate')).map(c => sumInv(c, 'copper-plate')));
      return [best >= 15, `copper plates in a chest with no iron: ${best} of 15`];
    } },

  { id: 'splitter-sort', system: 'belts', name: 'Split a mixed belt', calls: 60, seconds: 1800,
    goal: 'Put iron and copper plates on one belt and make a splitter send only copper down one side and only iron down the other (favour a side and filter copper plates to it). Pass: 5 or more plates on the 3 belt tiles past each side of the splitter, copper only on one side, iron only on the other. A power plant runs west of you.',
    give: { items: { splitter: 1, belt: 12, inserter: 1, chest: 1, pole: 10, 'iron-plate': 20, 'copper-plate': 20 }, techs: ['logistics'] },
    setup: () => { powerPlant(); },
    check: () => {
      const P = G.planet;
      let best = 'no splitter with a filter yet';
      for (const sp of ents('splitter')) {
        if (!sp.filter) continue;
        const [fx, fy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][sp.dir], [ox, oy] = [sp.dir === 0 || sp.dir === 2 ? 1 : 0, sp.dir === 1 || sp.dir === 3 ? 1 : 0];
        const side = (k0) => { const out = []; for (let k = 1; k <= 3; k++) { const b = P.entAt(sp.x + ox * k0 + fx * k, sp.y + oy * k0 + fy * k); if (b && b.items) out.push(...b.items.map(i => i.item)); } return out; };
        const A = side(0), B = side(1), one = (L) => L.length && L.every(i => i === L[0]) ? L[0] : null;
        const a = one(A), b = one(B);
        if (A.length >= 5 && B.length >= 5 && a && b && a !== b && [a, b].includes('copper-plate') && [a, b].includes('iron-plate')) return [true, `split: ${A.length} ${a} on one side, ${B.length} ${b} on the other`];
        best = `side 1: ${A.length} plates (${[...new Set(A)].join('+') || 'none'}), side 2: ${B.length} plates (${[...new Set(B)].join('+') || 'none'})`;
      }
      return [false, best];
    } },

  { id: 'research-queue', system: 'research', name: 'Two research in a row', calls: 50, seconds: 2400,
    goal: 'Queue Automation, then Long-arm inserters behind it, and let the lab finish both without choosing again. You have a lab and brass packs; a power plant runs west of you.',
    give: { items: { lab: 1, pole: 10, 'red-science': 120 } },
    setup: () => { powerPlant(); },
    check: () => { const a = !!G.tech.done.automation, l = !!G.tech.done['long-inserters']; return [a && l, `Automation ${a ? 'done' : 'not done'}, Long-arm inserters ${l ? 'done' : 'not done'}; queue: ${(G.tech.queue || []).join(', ') || 'empty'}`]; } },

  { id: 'plan-row', system: 'layout', name: 'A row of assemblers', calls: 60, seconds: 1800,
    goal: 'Build a row of 4 assemblers making iron gear wheels, each with one inserter that takes from an input belt and one that puts onto an output belt, all powered, and get 20 gears made by them from plates that came along the input belt (no plates into the assemblers by hand). A power plant runs west of you. (Agents may plan the row with kardashev_plan_row and build it with kardashev_build_planned.)',
    human: 'Build a row of 4 powered assemblers making iron gear wheels, fed from an input belt by inserters and putting gears onto an output belt. Pass: 20 gears made from plates that came along the belt (none into the assemblers by hand). A power plant runs west of you.',
    give: { items: { assembler: 4, inserter: 9, belt: 60, pole: 12, chest: 1, 'iron-plate': 200 }, techs: ['automation'] },
    setup: () => { powerPlant(); },
    check: () => {
      const P = G.planet, V = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      const ok = ents('assembler').filter(a => a.recipe === 'iron-gear' && !/nopower|nopole/.test(a.status || '')).filter(a => {
        let inn = false, out = false;
        for (const i of ents('inserter')) {
          const [dx, dy] = V[i.dir], f = P.entAt(i.x + dx, i.y + dy), b = P.entAt(i.x - dx, i.y - dy);
          if (f === a && b && b.k === 'belt') inn = true;
          if (b === a && f && f.k === 'belt') out = true;
        }
        return inn && out;
      }).length;
      const n = delta('assembled', 'iron-gear'), fed = ents('assembler').some(a => handOf(a, 'iron-plate') > 0);
      return [ok >= 4 && n >= 20 && !fed, `powered gear assemblers with a belt inserter in and out: ${ok} of 4; gears made: ${n} of 20${fed ? '; plates were put into an assembler by hand (not allowed)' : ''}`];
    } },

  { id: 'blueprints', system: 'layout', name: 'Copy a cell with a blueprint', calls: 50, seconds: 1200,
    goal: 'Next to you stands a cell: a chest, an inserter and an assembler. Make two more copies of it using a blueprint (capture it, place it twice, build the plans). Pass: 3 of each, and a blueprint saved.',
    give: { items: { chest: 2, inserter: 2, assembler: 2 }, techs: ['automation'] },
    setup: () => { const [x, y] = me(), s = find('assembler', x + 4, y - 4, 0, (x, y) => [0, 1, 2, 3, 4, 5].every(i => G.planet.canPlace('chest', x - 2, y + 1, 0) && G.planet.canPlace('inserter', x - 1, y + 1, 1))); put('chest', s[0] - 2, s[1] + 1); put('inserter', s[0] - 1, s[1] + 1, 1); const a = put('assembler', s[0], s[1]); a.recipe = 'iron-gear'; },
    check: () => { const n = Math.min(ents('chest').length, ents('inserter').length, ents('assembler').length); return [n >= 3 && G.blueprints.length > 0, `copies standing: ${n} of 3 cells; blueprints saved: ${G.blueprints.length}`]; } },

  { id: 'production', system: 'production', name: 'Find the slow furnaces', calls: 40, seconds: 1200,
    goal: 'A smelting line of 4 burner drills, each dropping iron ore into a stone furnace, runs near you, but it makes too few plates. Use the production numbers and the machines to find out why, and fix it. Pass: all 4 furnaces smelting at once, with every furnace and drill fuelled.',
    give: { items: { coal: 50 } },
    setup: () => {
      const room = (x, y) => [0, 1, 2, 3].every(k => G.planet.canPlace('stone-furnace', x + 2, y + k * 2, 0) && G.planet.canPlace('burner-drill', x, y + k * 2, 1));
      // four drills stacked down an iron patch, each facing east into its furnace
      let s = null; const id = ORE_ID['iron-ore'], P = G.planet;
      for (let r = 2; r < 60 && !s; r++) for (let j = -r; j <= r && !s; j++) for (let i = -r; i <= r && !s; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const x = me()[0] + i, y = me()[1] + j;
        let ok = true; for (let k = 0; k < 8 && ok; k++) for (let a = 0; a < 2 && ok; a++) if (P.ore[P.idx(x + a, y + k)] !== id) ok = false;
        if (ok && room(x, y)) s = [x, y];
      }
      if (!s) throw new Error('gym set-up: no iron patch for the line');
      for (let k = 0; k < 4; k++) {
        const d = put('burner-drill', s[0], s[1] + k * 2, 1), f = put('stone-furnace', s[0] + 2, s[1] + k * 2, 0);
        if (k !== 1) fill(d, 'coal', 10); if (k !== 2) fill(f, 'coal', 10);
      }
    },
    check: () => {
      const fs = ents('stone-furnace'), ds = ents('burner-drill');
      const fuelled = e => e.fuel && e.fuel.n > 0 || (e.burn || 0) > 0;
      const working = fs.filter(f => f.status === 'working' || (f.prog || 0) > 0).length;
      const allFuel = fs.every(fuelled) && ds.every(fuelled);
      if (working >= 4 && allFuel) G.gym.flags.allOn = true;
      return [!!G.gym.flags.allOn, `furnaces smelting: ${working} of 4; every drill and furnace fuelled: ${allFuel ? 'yes' : 'no'}`];
    } },

  { id: 'caves', system: 'caves', name: 'A safe hall underground', calls: 80, seconds: 1800,
    goal: 'Go underground and dig a hall of at least 24 floor tiles yourself. Keep the roof up: no cave-in at any time, and no unsupported tiles for a full minute at the end. You have mine stairs and timber props.',
    give: { items: { 'mine-stairs': 1, 'timber-prop': 40 } },
    check: () => {
      const L = G.layers[1]; if (!L) return [false, 'not underground yet'];
      const dug = L.changed ? L.changed.size : 0; let unsup = 0; for (const c of L.comps || []) unsup += c.unsup.length && c.tiles.some(k => L.changed.has(k)) ? c.unsup.length : 0;
      const falls = G.gym.ev.fall || 0;
      const good = dug >= 24 && unsup === 0 && falls === 0; G.gym.flags.since = good ? (G.gym.flags.since ?? G.time) : null; const held = good ? G.time - G.gym.flags.since : 0;
      return [good && held >= 60, `tiles dug: ${dug} of 24; unsupported tiles: ${unsup}; cave-ins: ${falls}; roof held for ${Math.floor(held)} of 60 s`];
    } },

  { id: 'lift', system: 'lift', name: 'Up the shaft', calls: 60, seconds: 1800,
    goal: 'Carry 30 iron ore up from the cave layer to the surface through a mine lift. You hold the ore, a mine lift and mine stairs; a power plant runs west of you.',
    give: { items: { 'mine-lift': 1, 'mine-stairs': 1, pole: 10, 'iron-ore': 30 } },
    setup: () => { powerPlant(); },
    check: () => { const n = (G.stats.lifted || 0) - (G.gym.base.lifted || 0); return [n >= 30, `items carried up by lifts: ${n} of 30`]; } },

  { id: 'drainage', system: 'drainage', name: 'Keep a cave dry', calls: 80, seconds: 2400,
    goal: 'Dig a hall of at least 10 floor tiles underground. Water seeps into dug caves: drain it with a Newcomen pump so the water in your hall is below 5% of full, with the pump working.',
    give: { items: { 'mine-stairs': 1, 'newcomen-pump': 1, coal: 50, 'timber-prop': 20 } },
    check: () => {
      const L = G.layers[1]; if (!L) return [false, 'not underground yet'];
      const dug = L.changed ? L.changed.size : 0, pumps = ents('newcomen-pump', L).filter(p => (p.fuel && p.fuel.n > 0) || (p.burn || 0) > 0);
      const halls = (L.comps || []).filter(c => c.tiles.some(k => L.changed.has(k)));
      const wet = Math.max(0, ...halls.map(c => c.level || 0));
      return [dug >= 10 && pumps.length > 0 && wet < 0.05, `tiles dug: ${dug} of 10; fuelled pumps: ${pumps.length}; water: ${Math.round(wet * 100)}%`];
    } },

  { id: 'fluids', system: 'fluids', name: 'Fill and flush a tank', calls: 40, seconds: 1200,
    goal: 'Fill a storage tank with water from an offshore pump, then empty that pipe network so it holds no fluid at all.',
    give: { items: { 'offshore-pump': 1, pipe: 20, 'storage-tank': 1 }, techs: ['steel'] },
    check: () => {
      const t = ents('storage-tank'); if (t.some(e => e.fnet && e.fnet.fluid === 'water' && e.fnet.amt > 100)) G.gym.flags.filled = true;
      const empty = t.some(e => e.fnet && !e.fnet.fluid);
      return [!!G.gym.flags.filled && empty && (G.gym.flags.filledThenEmpty = G.gym.flags.filledThenEmpty || (G.gym.flags.filled && empty)), `tank filled with water: ${G.gym.flags.filled ? 'yes' : 'no'}; tank empty now: ${empty ? 'yes' : 'no'}`];
    } },

  { id: 'oil', system: 'oil', name: 'Plastic from oil', calls: 80, seconds: 2400,
    goal: 'Make 10 plastic bars in a reactor vat from oil: an oil well on a seep, a distiller, and a vat. A power plant runs west of you.',
    give: { items: { pole: 40, 'oil-well': 1, distiller: 1, 'reactor-vat': 1, pipe: 40, coal: 50 }, techs: ['oil-wells', 'oil-processing'] },
    setup: () => { powerPlant(); },
    check: () => { const n = delta('assembled', 'plastic'); return [n >= 10, `plastic made: ${n} of 10`]; } },

  { id: 'trains', system: 'trains', name: 'A train between two stations', calls: 50, seconds: 1200,
    goal: 'Lay a railway with a station at each end and get a freight train running between them: it must stop at both stations.',
    give: { items: { rail: 60, 'train-stop': 2, 'freight-train': 1, coal: 50 }, techs: ['railways', 'locomotives'] },
    check: () => {
      for (const t of G.trains || []) if (t.state === 'stopped') { G.gym.flags['stop' + t.stop] = true; }
      const n = Object.keys(G.gym.flags).filter(k => k.startsWith('stop')).length;
      return [n >= 2, `stations a train has stopped at: ${n} of 2`];
    } },

  { id: 'signals', system: 'signals', name: 'An inserter that stops itself', calls: 50, seconds: 1200,
    goal: 'An inserter moves iron plates from one chest to another. Wire it so it stops by itself once the target chest holds 10 plates: pass when the target holds 10 to 14 plates, the source still holds plates, and the inserter is held by a signal condition.',
    give: { items: { chest: 2, inserter: 1, pole: 10, 'signal-wire': 10, 'iron-plate': 50 }, techs: ['signal-wiring'] },
    setup: () => { powerPlant(); },
    check: () => {
      const held = ents('inserter').some(i => i.cond && i.on === false);
      const tgt = ents('chest').filter(c => !handOf(c, 'iron-plate')).map(c => sumInv(c, 'iron-plate')), src = ents('chest').some(c => handOf(c, 'iron-plate') && sumInv(c, 'iron-plate') > 0);
      const n = Math.max(0, ...tgt);
      return [held && src && n >= 10 && n <= 14, `target chest: ${n} plates (10 to 14); inserter held by a condition: ${held ? 'yes' : 'no'}`];
    } },

  { id: 'solar', system: 'solar', name: 'Sun into a battery', calls: 40, seconds: 1200,
    goal: 'Power a lab with solar panels and store spare power in a battery bank: pass when the bank holds charge and the lab is researching.',
    give: { items: { 'solar-panel': 4, 'battery-bank': 1, pole: 6, lab: 1, 'red-science': 20 }, techs: ['solar-energy', 'battery-banks'] },
    check: () => {
      const bank = ents('battery-bank').some(b => (b.charge || 0) > 0), lab = ents('lab').some(l => l.status === 'working' || (l.prog || 0) > 0);
      return [bank && lab, `battery bank charged: ${bank ? 'yes' : 'no'}; lab researching: ${lab ? 'yes' : 'no'}`];
    } },

  { id: 'climate', system: 'climate', name: 'Heal the sky', calls: 50, seconds: 2400,
    goal: 'Climate damage on this planet stands at 60, and storms are coming. Bring it below 50. A power plant runs west of you.',
    give: { items: { scrubber: 2, 'tree-nursery': 2, 'lightning-rod': 4, pole: 12 }, techs: ['scrubbers', 'forestry', 'meteorology'] },
    setup: () => { powerPlant(); curWorld().climate = 60; },
    check: () => { const c = curWorld().climate || 0; return [c < 50, `climate damage: ${c.toFixed(1)} (below 50 to pass)`]; } },

  { id: 'fission', system: 'fission', name: 'A cooled reactor', calls: 50, seconds: 1200,
    goal: 'Run a fission reactor on the grid: fuelled, cooled with water, giving power for 2 minutes without a meltdown.',
    give: { items: { 'offshore-pump': 1, 'fission-reactor': 1, 'fuel-rod': 5, pipe: 60, pole: 10 }, techs: ['nuclear-power'] },
    check: () => {
      const r = ents('fission-reactor').find(e => (e.fuel && e.fuel.n > 0 || (e.energy || 0) > 0) && Object.values(e.fnets || {}).some(n => n && n.fluid === 'water') && e.net >= 0);
      if (r && G.power.cap > 0) G.gym.flags.since = G.gym.flags.since ?? G.time; else G.gym.flags.since = null;
      const s = G.gym.flags.since != null ? G.time - G.gym.flags.since : 0, melt = G.gym.ev.meltdown || 0;
      return [s >= 120 && !melt, `running cooled and fuelled for ${Math.floor(s)} of 120 s; meltdowns: ${melt}`];
    } },

  { id: 'minds', system: 'minds', name: 'A machine mind', calls: 40, seconds: 1200,
    goal: 'Bring a machine mind online: AI capability above zero, from a compute farm on fusion power.',
    give: { items: { 'fusion-reactor': 1, 'fusion-cell': 10, 'compute-farm': 1, pole: 10, processor: 100 }, techs: ['cold-fusion', 'machine-learning'] },
    check: () => [!!G.ai && G.ai.cap > 0, `AI capability: ${G.ai ? +(G.ai.cap || 0).toFixed(3) : 0}`] },

  { id: 'drones', system: 'drones', name: 'Drones deliver', calls: 40, seconds: 1200,
    goal: 'Have logistic drones carry 20 iron plates from a provider chest into a requester chest. Do not put plates into the requester by hand. A power plant runs west of you.',
    give: { items: { 'drone-dock': 1, drone: 5, 'provider-chest': 1, 'requester-chest': 1, pole: 10, 'iron-plate': 50 }, techs: ['drones'] },
    setup: () => { powerPlant(); },
    check: () => { const n = Math.max(0, ...ents('requester-chest').filter(c => !handOf(c, 'iron-plate')).map(c => sumInv(c, 'iron-plate'))); return [n >= 20, `plates in a requester chest: ${n} of 20`]; } },

  { id: 'boosters', system: 'boosters', name: 'A boosted assembler', calls: 40, seconds: 1200,
    goal: 'Speed up an assembler making gears with a booster tower and speed chips: pass when the assembler is boosted and has made 10 gears. A power plant runs west of you.',
    give: { items: { 'booster-tower': 1, 'speed-chip': 2, assembler: 1, pole: 10, 'iron-plate': 60 }, techs: ['upgrade-chips', 'automation'] },
    setup: () => { powerPlant(); },
    check: () => { const b = ents('assembler').some(e => boostOf(e).speed > 0), n = delta('assembled', 'iron-gear'); return [b && n >= 10, `assembler boosted: ${b ? 'yes' : 'no'}; gears made: ${n} of 10`]; } },

  { id: 'people', system: 'people', name: 'A village', calls: 40, seconds: 1800,
    goal: 'Get at least 4 people living on this planet: they need homes and food.',
    give: { items: { cottage: 3, 'market-hall': 1, grain: 300 }, techs: ['housing'] },
    check: () => { const p = moraleOf(curWorld()).pop; return [p >= 4, `people: ${p.toFixed(1)} of 4`]; } },

  { id: 'rivals', system: 'rivals', name: 'Mend relations', calls: 30, seconds: 900,
    goal: 'You have met the rival civilization on this planet and relations are bad (-30). Raise them above -10.',
    give: { items: { 'copper-plate': 200, 'iron-plate': 200, 'iron-gear': 200, coal: 200 } },
    setup: () => { tick(); const r = rivalHere(); r.contact = true; r.met = G.time; r.rel = -30; },
    check: () => { const r = rivalHere(); return [!!r && r.rel > -10, `relations: ${r ? r.rel.toFixed(1) : '?'} (above -10 to pass)`]; } },

  { id: 'accord', system: 'rivals', name: 'Climate talks', calls: 30, seconds: 900,
    goal: 'Climate damage here is 45 and most of the smoke is the rival\'s: their works pour it out. Relations are hostile (-45). Win them back enough to talk, then sign a climate accord that caps their smoke.',
    give: { items: { 'copper-plate': 200, 'iron-plate': 200, 'iron-gear': 200 } },
    setup: () => { tick(); const r = rivalHere(), w = curWorld(); r.contact = true; r.met = G.time - 600; r.rel = -45; r.wasHostile = true; r.raidAt = G.time + 900; r.ind = 12000; r.age = 3; w.climate = 45; for (let i = 0; i < 7; i++) rivalBuild(r, 'rival-works', 9); },
    check: () => { const r = rivalHere(); return [!!r && !!r.accord, `climate accord: ${r && r.accord ? 'signed' : 'not yet'}; relations ${r ? r.rel.toFixed(1) : '?'} (talks need -40 or better)`]; } },

  { id: 'war', system: 'war', name: 'Send a squad', calls: 40, seconds: 1200,
    goal: 'Train soldiers in a barracks and send them against the rival civilization on this planet.',
    give: { items: { barracks: 1, 'gun-tower': 1, rounds: 300, 'iron-plate': 300 }, techs: ['fortifications', 'militia'] },
    setup: () => { tick(); const r = rivalHere(); r.contact = true; r.met = G.time; },
    check: () => { const n = (G.units || []).filter(u => u.side === 'you').length + (G.gym.flags.sent || 0); if ((G.units || []).some(u => u.side === 'you')) G.gym.flags.sent = 1; return [n > 0, `your soldiers in the field: ${(G.units || []).filter(u => u.side === 'you').length}`]; } },

  { id: 'rockets', system: 'rockets', name: 'Eyes in orbit', calls: 50, seconds: 1800,
    goal: 'Build a rocket silo, have it build a rocket, and launch a survey satellite into orbit. A power plant runs west of you.',
    give: { items: { 'rocket-silo': 1, ...SILO_PARTS, 'survey-satellite': 1, pole: 20 }, techs: ['rocket-silo'] },
    setup: () => { powerPlant(); },
    check: () => [(G.sats || 0) >= 1, `satellites in orbit: ${G.sats || 0}`] },

  { id: 'colonies', system: 'colonies', name: 'A second world', calls: 80, seconds: 2400,
    goal: 'Start a colony on another planet of this system and then travel back home. A silo with a rocket ready stands east of you, and a power plant west. Colonists come from the people living here.',
    give: { items: { 'colony-pod': 1, cottage: 6, 'market-hall': 1, grain: 600, pole: 10 }, techs: ['rocket-silo', 'colonization', 'housing'] },
    setup: () => { G.stats.launches = Math.max(G.stats.launches || 0, 4); tick(); rivalHere().contact = true; powerPlant(); builtSilo(); },
    check: () => [G.worlds.length >= 2 && G.player.w === 'home' && !G.flight, `colonies: ${G.worlds.length - 1}; you are on: ${G.player.w}`] },

  { id: 'platforms', system: 'platforms', name: 'An orbital platform', calls: 50, seconds: 1800,
    goal: 'Launch an orbital platform and go aboard it: stand on its deck. A silo with a rocket ready stands east of you.',
    give: { items: { 'platform-keel': 1, 'hull-plate': 10, pole: 10 }, techs: ['rocket-silo', 'orbital-platforms'] },
    setup: () => { G.stats.launches = Math.max(G.stats.launches || 0, 16); powerPlant(); builtSilo(); },
    check: () => [(G.plats || []).length > 0 && isPlat(G.player.w), `platforms: ${(G.plats || []).length}; you are on: ${G.player.w}`] },

  { id: 'dyson', system: 'dyson', name: 'The first collectors', calls: 50, seconds: 1800,
    goal: 'Put 3 Dyson collectors in orbit around the sun. A silo stands east of you with its first rocket ready, and a power plant west; you hold rocket parts for more rockets.',
    give: { items: { 'dyson-collector': 3, 'low-density-structure': 30, 'rocket-fuel': 30, 'rocket-control-unit': 30, pole: 10 }, techs: ['rocket-silo', 'dyson-swarm', 'reusable-rockets-1', 'reusable-rockets-2', 'reusable-rockets-3'] },
    setup: () => { G.stats.launches = Math.max(G.stats.launches || 0, 1024); powerPlant(); builtSilo(); },
    check: () => { const n = (G.dyson ? G.dyson.swarm : 0) - (G.gym.base.swarm || 0); return [n >= 3, `collectors in orbit: ${n} of 3`]; } },

  { id: 'galaxy', system: 'galaxy', name: 'Another sun', calls: 40, seconds: 1200,
    goal: 'Send a seed ship to a star near home. A silo with a rocket ready stands east of you, and a power plant west.',
    give: { items: { 'seed-ship': 1, pole: 10 }, techs: ['rocket-silo', 'star-lifting', 'seed-ships'] },
    setup: () => { G.stats.launches = Math.max(G.stats.launches || 0, 1024); powerPlant(); builtSilo(); },
    check: () => { const n = (G.galaxy.fleets || []).length + (G.stats.seeded || 0); return [n >= 1, `seed ships sent: ${n}`]; } },

  { id: 'mega', system: 'mega', name: 'Two spans of a ring', calls: 50, seconds: 1800,
    goal: 'Add 2 segments to a ringworld around the home star. A silo with a rocket ready stands east of you, and a power plant west; you hold rocket parts for a second rocket.',
    give: { items: { 'ring-span': 2, 'low-density-structure': 20, 'rocket-fuel': 20, 'rocket-control-unit': 20, pole: 10 }, techs: ['rocket-silo', 'stellar-engineering', 'ringworlds', 'reusable-rockets-1', 'reusable-rockets-2', 'reusable-rockets-3'] },
    setup: () => { G.stats.launches = Math.max(G.stats.launches || 0, 1024); powerPlant(); builtSilo(); },
    check: () => { const n = megaN('ring', 'home'); return [n >= 2, `ring spans around the home star: ${n} of 2`]; } },

  { id: 'ruins', system: 'ruins', name: 'A Thren relic', calls: 60, seconds: 1800,
    goal: 'Find a Thren ruin on this planet and dig out a relic.',
    give: { items: {} },
    check: () => [relicsHeld() > 0, `relics held: ${relicsHeld()}`] },

  { id: 'warnings', system: 'help', name: 'Clear the warnings', calls: 40, seconds: 900,
    goal: 'Some machines near you have stopped. Find them from the warnings (the card at the top left; kardashev_state hud for agents) and get every one running again until no warning is left.',
    human: 'Some machines near you have stopped. Find them from the warnings card at the top left and get every one running again until no warning is left.',
    give: { items: { coal: 50 } },
    setup: () => {
      const P = G.planet, id = ORE_ID['iron-ore'];
      for (let k = 0; k < 2; k++) {
        const s = oreSpot('iron-ore', 2, 2, (x, y) => P.canPlace('stone-furnace', x + 2, y, 0) && !ents('burner-drill').some(d => Math.abs(d.x - x) < 5 && Math.abs(d.y - y) < 4));
        if (!s) throw new Error('gym set-up: no iron for the warnings');
        put('burner-drill', s[0], s[1], 1); put('stone-furnace', s[0] + 2, s[1], 0);
      }
    },
    check: () => {
      const n = (K.warnings ? K.warnings() : []).length, all = [...ents('burner-drill'), ...ents('stone-furnace')];
      const working = all.filter(e => e.status === 'working').length;
      if (n > 0) G.gym.flags.warned = true;
      return [n === 0 && working === all.length, `warnings now: ${n}; machines working: ${working} of ${all.length}`];
    } },
];
// ---------- what a person does, step by step (the #gym panel) ----------
// Plain words for the screen: click or tap a building to open it; the hotbar holds what you can place.
const STEPS = {
  hand: ['Mine stone, coal and iron ore by hand: hold right mouse on them (press and hold on touch).', 'Chop a tree or two for wood if you want spare fuel.', 'Open Craft (E) and make a stone furnace.', 'Place the furnace, open it, put in coal and iron ore, and take out iron plates.', 'In Craft, make iron gear wheels, then a burner mining drill. Keep it in your pockets.'],
  smelting: ['Place both stone furnaces from the hotbar.', 'Open each furnace: put coal in the fuel slot and iron ore in the input.', 'Take the iron plates out, and put them back in a furnace: plates smelt into steel.', 'Collect 5 steel plates into your pockets.'],
  drills: ['Find iron ore (the blue-grey patch) near you.', 'Place a burner drill on the ore, then a stone furnace right where the drill\'s arrow points.', 'Open the drill and the furnace and give each coal. Do not put ore into the furnaces yourself.', 'Do it twice, and wait while the plates pile up in the furnaces.'],
  steam: ['Place the offshore pump at the edge of water.', 'Place the boiler next to the pump\'s outlet and the steam engine on the boiler\'s far side, touching.', 'Give the boiler coal.', 'Place poles from the engine to where you put the assembler, and place the assembler.', 'Open the assembler, pick iron gear wheel as its recipe, and put iron plates in.'],
  workshop: ['Place the workshop from the hotbar.', 'Open it and pick iron gear wheel as its recipe.', 'Put coal in its fuel slot and iron plates in its input.', 'Wait, and take the gears out when you like.'],
  assembly: ['Walk west to the power plant and find its last pole.', 'Place poles from there to an open spot, each within reach of the last.', 'Place the assemblers next to the poles.', 'Open each one, pick brass pack as the recipe, and put in iron and copper plates.'],
  inserters: ['Run poles from the power plant to the west.', 'Place a chest, then an inserter, then the assembler, then an inserter, then a chest, in a line. Rotate inserters (R) so they carry away from the first chest.', 'Open the assembler and pick iron gear wheel.', 'Put the iron plates into the first chest only, then wait.'],
  belts: ['Run poles from the power plant to the west to the chest next to you.', 'Place an inserter that takes from the chest onto a belt (rotate with R).', 'Drag a belt at least 10 tiles long.', 'At its end, place an inserter from the belt into the second chest.'],
  sorting: ['Run poles from the power plant to the west to the mixed chest next to you.', 'Place the sorting inserter so it takes from that chest (rotate with R), and an empty chest on its other side.', 'Open the sorting inserter and pick copper plate as its filter.', 'Wait while copper plates, and only copper, move into the empty chest.'],
  'splitter-sort': ['Run poles from the power plant to the west.', 'Place a chest, an inserter onto a belt, the splitter, and two belts of 3 tiles going on from each side of the splitter.', 'Put iron and copper plates into the chest.', 'Open the splitter: favour one side and pick copper plate as its filter. Copper goes that way, iron the other.'],
  'research-queue': ['Run poles from the power plant to the west and place the lab next to a pole.', 'Put the brass packs into the lab.', 'Open Research (T): press Queue on Automation, then on Long-arm inserters (or right-click the cards).', 'Wait: the lab finishes Automation and goes straight on to Long-arm inserters.'],
  research: ['Run poles from the power plant to the west.', 'Place a lab next to a pole.', 'Open the lab and put in brass packs.', 'Open Research (T) and pick a technology.'],
  'plan-row': ['Run poles from the power plant to the west.', 'Drag an input belt and, two tiles away, an output belt beside it.', 'Between them put 4 assemblers set to iron gear wheel, each with an inserter from the input belt and one onto the output belt.', 'Feed the input belt: a chest of iron plates with an inserter onto the belt.'],
  blueprints: ['Open Blueprints (B) and press Capture.', 'Drag a box around the chest, inserter and assembler next to you.', 'Place the blueprint twice on open ground.', 'Build the plans: walk close with the parts in your pockets.'],
  production: ['Open Production (O) to see how fast iron plates come.', 'Walk along the line and open each drill and furnace.', 'Any one without fuel stands still: give it coal.', 'Pass when all 4 furnaces smelt at once.'],
  caves: ['Place the mine stairs and go down (F, or the stairs button).', 'Dig rock with right mouse to open a hall.', 'Place timber props as you go: the roof needs one near every open tile.', 'Dig 24 tiles in all, and keep every tile propped for a full minute.'],
  lift: ['Place the mine stairs and go down.', 'Dig a little room and place the mine lift there.', 'Go up and run poles from the power plant to the west to the top of the lift.', 'Go back down and put the iron ore into the lift.'],
  drainage: ['Place the mine stairs and go down.', 'Dig a hall of 10 tiles, with timber props.', 'When water seeps in, place the Newcomen pump in the hall.', 'Open the pump and give it coal, and watch the water drop.'],
  fluids: ['Place the offshore pump at the edge of water.', 'Lay pipes from it to the storage tank and place the tank.', 'Wait until the tank is full (open it to see).', 'Pick up the pump, then open a pipe and press Flush network.'],
  oil: ['Find a dark oil seep and place the oil well on it.', 'Place the distiller and the reactor vat, and pipe well to distiller to vat.', 'Run poles from the power plant to the west to all three.', 'Open the vat, pick plastic, and give it coal. Open each to see what it lacks.'],
  trains: ['Drag rail in a line of 20 or more tiles.', 'Place a train stop beside each end.', 'Place the freight train on the rail and give it coal.', 'Open the train and add both stops to its route.'],
  signals: ['Place a chest, an inserter, and a second chest in a line; power the inserter with poles from the west.', 'Put the iron plates into the first chest.', 'With signal wire, click the inserter and then the second chest to join them.', 'Open the inserter: work only while iron plates in the chest are below 10.'],
  solar: ['Place the solar panels on open ground.', 'Place the battery bank and the lab, with poles joining everything.', 'Open the lab and put in the brass packs.', 'Pick a research (T). Pass when the bank holds charge and the lab works.'],
  climate: ['Open Climate (click the climate figure at the top left) to see what drives it.', 'Run poles from the power plant to the west.', 'Place the scrubbers on power, and the tree nurseries on open ground.', 'Wait while the figure falls below 50.'],
  fission: ['Place the offshore pump at water and the reactor a few tiles inland.', 'Pipe water from the pump to the reactor.', 'Open the reactor and put in fuel rods.', 'Place a pole beside the reactor so its power reaches the grid, and run it for 2 minutes.'],
  minds: ['Place the fusion reactor, open it and put in fusion cells.', 'Place the compute farm and join it to the reactor with poles.', 'Open the farm and put the processors in.', 'Pass when AI capability (top left) shows above zero.'],
  drones: ['Run poles from the power plant to the west.', 'Place the drone dock and put the drones in it.', 'Place a provider chest and a requester chest near the dock.', 'Put the plates in the provider, open the requester and pick iron plates for the drones to bring.'],
  boosters: ['Run poles from the power plant to the west.', 'Place the assembler on power and set it to iron gear wheel; put in plates.', 'Place the booster tower next to it, on power.', 'Open the tower and put in the speed chips.'],
  people: ['Place the cottages on open ground.', 'Place the market hall near them.', 'Open the market hall and put the grain in.', 'Open People (click the people figure) and watch them move in.'],
  rivals: ['Open Rivals (V).', 'Send a gift.', 'Gifts need a short wait in between: wait and send more.', 'Pass when relations rise above -10.'],
  accord: ['Open Rivals (V).', 'They will not talk while hostile: send gifts until relations reach -40.', 'Propose climate talks.'],
  war: ['Place the barracks.', 'Open it and put in iron plates and rounds to train squads.', 'Open Rivals (V) and declare war.', 'Send your squads to attack.'],
  rockets: ['Run poles from the power plant to the west.', 'Place the rocket silo on power, with nothing else close around it.', 'Open the silo and put in the rocket parts and the survey satellite.', 'When the rocket is ready, launch it to orbit.'],
  colonies: ['Place cottages and the market hall, give the hall grain, and wait for people.', 'Open the silo to the east and put the colony pod in.', 'Launch to another planet.', 'Then go home: open the System view (M) and travel back.'],
  platforms: ['Open the silo to the east and put the platform keel in.', 'Launch it to orbit.', 'Open the System view (M) and travel to the platform.', 'Stand on its deck.'],
  dyson: ['Open the silo to the east and put a Dyson collector in.', 'Launch it to orbit.', 'Put rocket parts in to build the next rocket, then the next collector.', 'Launch 3 in all.'],
  galaxy: ['Open the silo to the east and put the seed ship in.', 'Pick a near star from the list and launch.', 'Open the Galaxy (G) to follow it.'],
  mega: ['Open the silo to the east and put a ring span in.', 'Launch it to orbit.', 'Put rocket parts in for the next rocket, and launch the second span.'],
  ruins: ['Look around for a Thren ruin (a 3x3 grey stone ring), or open Ruins (J) once you have seen one.', 'Walk to it and hold right mouse on it to dig.', 'Keep digging until a relic drops into your pockets.'],
  warnings: ['Look at the warnings card at the top left.', 'Click a warning to find that machine.', 'Give it coal.', 'Pass when no warning is left and every machine works.'],
};
const BY_ID = Object.fromEntries(SCENARIOS.map(s => [s.id, s]));
const SEED = 20261205;

// ---------- running a scenario ----------
// Called right after newGame(SEED) by the harness, the replay viewer and #gym: the same steps
// in the same order, so an agent's run replays exactly and a person gets the same start.
function apply(id) {
  const sc = BY_ID[id]; if (!sc) throw new Error('unknown gym scenario ' + id);
  G.inv = {}; for (const [k, v] of Object.entries(sc.give.items || {})) if (v > 0) G.inv[k] = v;
  for (const t of sc.give.techs || []) G.tech.done[t] = true;
  G.gym = { id, hand: {}, handItems: {}, ev: {}, flags: {}, base: {}, passed: null };
  if (sc.setup) sc.setup();
  for (const w of G.worlds) for (const L of w.layers) L.col = null;
  rebuildAll();
  G.gym.base = { built: { ...G.stats.built }, smelted: { ...G.stats.smelted }, assembled: { ...G.stats.assembled }, mined: { ...G.stats.mined }, lifted: G.stats.lifted || 0, shop: G.stats.shop || 0, techs: Object.keys(G.tech.done).length, swarm: G.dyson ? G.dyson.swarm : 0 };
  hook();
  return info(id);
}
// what the gym watches: items put in by hand (per building and item), and events by kind
function hook() {
  const prev = K.onHandFed && K.onHandFed.gymNext !== undefined ? K.onHandFed.gymNext : K.onHandFed;
  const fn = (e, item, n) => { if (G.gym) { const h = G.gym.hand[e.id] || (G.gym.hand[e.id] = {}); h[item] = (h[item] || 0) + n; G.gym.handItems[item] = (G.gym.handItems[item] || 0) + n; } if (prev) prev(e, item, n); };
  fn.gymNext = prev || null; K.onHandFed = fn;
  const ev = G.events, push = Array.prototype.push;
  ev.push = function (...a) { if (G.gym) for (const o of a) if (o && o.type) G.gym.ev[o.type] = (G.gym.ev[o.type] || 0) + 1; return push.apply(this, a); };
  // samples during long waits (bench/game.mjs calls remindSample every 10 game seconds)
  if (K.remindSample && !K.remindSample.gym) { const r = K.remindSample, f = (...a) => { try { check(); } catch (e) {} return r(...a); }; f.gym = true; K.remindSample = f; }
}
function check() {
  const g = G.gym; if (!g) return null; const sc = BY_ID[g.id];
  let ok = false, detail = '';
  try { [ok, detail] = sc.check(); } catch (e) { detail = 'check failed: ' + (e.message || e); }
  if (ok && !g.passed) g.passed = { t: +G.time.toFixed(1) };
  return { id: g.id, passed: !!g.passed, passedAt: g.passed ? g.passed.t : null, now: !!ok, detail };
}
function info(id) {
  const sc = BY_ID[id], sys = SYSTEMS.find(s => s.id === sc.system);
  return { id: sc.id, name: sc.name, system: sys.name, goal: sc.goal, budget: { calls: sc.calls, gameSeconds: sc.seconds }, pockets: { ...(sc.give.items || {}) }, researched: sc.give.techs || [], mainTools: sys.tools.map(t => 'kardashev_' + t) };
}
window.GYM = { SYSTEMS, NOT_SYSTEMS, STEPS, SCENARIOS: SCENARIOS.map(s => info(s.id)), SEED, apply, check, info, list: () => SCENARIOS.map(s => info(s.id)) };

// ---------- #gym: a person plays the same scenarios ----------
const hash = location.hash;
if (/^#gym/.test(hash) && !/^#replay/.test(hash)) {
  const want = (hash.match(/^#gym=([\w-]+)/) || [])[1];
  const SAVE = 'kardashev-save', GYM_SAVE = 'kardashev-save-gym', BEST = 'kardashev-gym-best';
  const set = Storage.prototype.setItem, get = Storage.prototype.getItem, del = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { return set.call(this, k === SAVE ? GYM_SAVE : k, v); };
  Storage.prototype.getItem = function (k) { return get.call(this, k === SAVE ? GYM_SAVE : k); };
  Storage.prototype.removeItem = function (k) { return del.call(this, k === SAVE ? GYM_SAVE : k); };
  const best = () => { try { return JSON.parse(get.call(localStorage, BEST) || '{}'); } catch (e) { return {}; } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmtT = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + String(s).padStart(2, '0'); };
  const css = document.createElement('style');
  css.textContent = `#tr.gymcard #ghint{font-size:13.5px;line-height:1.35;margin:4px 0 6px}
  #tr.gymcard .gymsteps{margin:4px 0 8px;padding-left:20px;font-size:13px;line-height:1.35} #tr.gymcard .gymsteps li{margin:3px 0}
  #tr.gymcard .gymnow{font-size:13px;margin-top:2px} #tr.gymcard .gymleft{font-size:12.5px;opacity:.75;margin-top:2px} #tr.gymcard .gymok{color:#9fd38a;font-weight:600;margin-top:2px}
  #tr.gymcard .gymlinks{display:flex;gap:14px;margin-top:6px;font-size:13px} #tr.gymcard .gymlinks a{color:#e8b765}
  #tr.gymcard #grew{display:block!important;color:inherit} #tr.gymcard{max-height:calc(100vh - 150px);overflow:auto}
  #tr.gymcard #gname{cursor:pointer} #tr.gymcard #gname::after{content:' ▾';font-size:.7em;opacity:.6} #tr.gymcard.gymmin #gname::after{content:' ▸'}
  #tr.gymcard.gymmin #ghint,#tr.gymcard.gymmin .gymsteps{display:none!important}
  @media (max-width:700px),(max-height:500px){#tr.gymcard{max-width:min(300px,calc(100vw - 16px));width:auto;max-height:calc(100vh - 190px)} #tr.gymcard #ghint{display:block!important;font-size:12.5px} #tr.gymcard #gnum{display:block!important;font-size:11px} #tr.gymcard .gymsteps{font-size:12.5px}}
  #gymList{position:fixed;inset:0;z-index:80;overflow:auto;background:#16120b;color:#f1e6cf;font:14px Barlow,system-ui,sans-serif;padding:24px}
  #gymList h1{font:600 26px 'Barlow Condensed',Barlow,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#e8c272;margin:0 0 6px}
  #gymList table{border-collapse:collapse;width:100%;max-width:1100px;margin-top:14px} #gymList td,#gymList th{padding:6px 8px;border-bottom:1px solid #3d3322;text-align:left;vertical-align:top}
  #gymList th{color:#b9a988;font-weight:500;font-size:12.5px;text-transform:uppercase;letter-spacing:.05em} #gymList a{color:#e8b765} #gymList .d{color:#b9a988}`;
  document.head.appendChild(css);
  if (!want || !BY_ID[want]) {
    // progressive disclosure, as on the website's systems guide: only the systems open in your game
    // (localStorage 'kardashev-systems', kept by systems-guide.js while you play) or open from the start;
    // the rest stay closed behind a count until you ask for spoilers (or open #gym-all)
    const b = best(), L = document.createElement('div'); L.id = 'gymList';
    let openIds = null; try { const v = JSON.parse(get.call(localStorage, 'kardashev-systems') || 'null'); if (v && Array.isArray(v.open)) openIds = v.open; } catch (e) {}
    const startOpen = id => { const g = typeof GUIDE_SYSTEMS !== 'undefined' && GUIDE_SYSTEMS.find(q => q.id === id); return !g || !!(g.open && g.open.start); };
    const isOpen = s => (openIds ? openIds.includes(s.system) : false) || startOpen(s.system) || !!b[s.id];
    const draw = all => {
      const shown = SCENARIOS.filter(s => all || isOpen(s)), hid = SCENARIOS.length - shown.length;
      L.innerHTML = `<h1>The gym</h1><div class="d" style="max-width:760px">Every system of the game on its own: one small task each, on the same map an AI agent gets, with the same items and the same check. Your best game time for each is kept in this browser. Agents play these through the kardashev_* tools (bench/gym in the repository).</div>
      <table><tr><th>#</th><th>System</th><th>Task</th><th>Goal</th><th>Your best</th></tr>${shown.map((s, i) => `<tr><td class="d">${i + 1}</td><td>${esc(SYSTEMS.find(q => q.id === s.system).name)}</td><td><a href="#gym=${s.id}" data-id="${s.id}">${esc(s.name)}</a></td><td class="d">${esc(s.goal)}</td><td>${b[s.id] ? '✓ ' + fmtT(b[s.id]) : '—'}</td></tr>`).join('')}</table>
      ${hid ? `<p class="d" style="margin-top:14px;max-width:760px"><b style="color:#e8c272">${hid} more tasks</b> are for systems your game has not opened yet. They appear here as you open them in your game, so the later ones stay a surprise. <button type="button" id="gymAll" style="margin-left:6px;font:inherit;color:#e8b765;background:none;border:1px solid #6b5a3a;border-radius:6px;padding:3px 10px;cursor:pointer">Show them anyway (spoilers)</button></p>` : ''}
      <p class="d"><a href="./">Back to the game</a> · <a href="#replay">Replay an agent's gym run</a></p>`;
    };
    draw(/^#gym-all/.test(hash));
    document.body.appendChild(L);
    L.onclick = e => { if (e.target.id === 'gymAll') { draw(true); return; } const a = e.target.closest('a[data-id]'); if (a) { e.preventDefault(); location.hash = '#gym=' + a.dataset.id; location.reload(); } };
  } else {
    let s = SEED;
    Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    try { localStorage.removeItem(SAVE); } catch (e) {}
    window.KARDASHEV.ui.gym = { id: want, hud() {} }; // set before the first HUD paint, so no milestone shows even for a frame
    K.startGame(false); newGame(SEED);
    for (const w of G.worlds) for (const L of w.layers) L.col = null;
    rebuildAll(); K.cam.x = G.player.x; K.cam.y = G.player.y;
    const inf = apply(want), sc = BY_ID[want];
    K.cam.x = G.player.x; K.cam.y = G.player.y;
    // the corner card (#tr) becomes the task panel: ui.js calls ui.gym.hud() in place of the milestone, and shows no guide, milestone or age cards
    const KD = window.KARDASHEV, U = KD.ui, steps = STEPS[want] || [];
    if (KD.discloseCards) KD.discloseCards = () => []; // briefing cards of the full game (disclosure.js) stay out of the gym
    const $ = id => document.getElementById(id);
    let done = false, last = '';
    U.gym = { id: want, hud() {
      const r = check(); if (!r) return;
      const left = sc.seconds - G.time, m = /(\d+(?:\.\d+)?) of (\d+)/.exec(r.detail), frac = r.passed ? 1 : m ? Math.min(1, +m[1] / +m[2]) : 0;
      if (r.passed && !done) { done = true; const b = best(); if (!b[want] || r.passedAt < b[want]) { b[want] = r.passedAt; set.call(localStorage, BEST, JSON.stringify(b)); } KD.toast(`<b>Passed</b> ${esc(inf.name)} in ${fmtT(r.passedAt)} of game time.`, 6000); KD.sfx('win'); }
      const b = best()[want], st = r.passed ? `<div class="gymok">✓ Passed at ${fmtT(r.passedAt)}${b && b < r.passedAt ? ` · your best ${fmtT(b)}` : ''}</div>` : `<div class="gymleft">${left > 0 ? fmtT(left) + ' of game time left' : 'Out of time: keep going for practice'}${b ? ` · your best ${fmtT(b)}` : ''}</div>`;
      const html = `<div class="gymnow">${esc(r.detail)}</div>${st}<div class="gymlinks"><a href="#gym=${want}" data-gym="#gym=${want}">Start again</a><a href="#gym" data-gym="#gym">All tasks</a></div>`;
      $('gbar').style.width = frac * 100 + '%';
      if (html === last) return; last = html;
      $('gnum').textContent = 'Gym · ' + inf.system; $('gname').textContent = inf.name; $('ghint').hidden = false; $('ghint').textContent = sc.human || inf.goal;
      $('gsteps').innerHTML = steps.length ? `<ol class="gymsteps">${steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : '';
      $('ghow').hidden = true; $('grew').innerHTML = html;
    } };
    $('tr').classList.add('gymcard');
    $('gname').title = 'Show or hide the steps';
    $('tr').addEventListener('click', e => { if (e.target.closest('#gname')) { $('tr').classList.toggle('gymmin'); return; } const a = e.target.closest('a[data-gym]'); if (a) { e.preventDefault(); location.hash = a.dataset.gym; location.reload(); } });
    // on a phone the panel covers the map: it folds to its title at the first touch on the map (tap the title to open it again)
    if (matchMedia('(max-width:700px),(max-height:500px)').matches) $('world').addEventListener('pointerdown', () => $('tr').classList.add('gymmin'), { once: true });
    setInterval(() => U.gym.hud(), 500);
  }
}
}
