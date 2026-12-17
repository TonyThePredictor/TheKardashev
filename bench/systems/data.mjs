/* global G, ST, ITEMS, BUILD, RECIPES, RECIPE, TECHS, TECH, GOALS, AGES, PLANETS, HOTBAR, STARTING_KIT, COLONY_KIT, DESC, FLUIDS, ORE, isPack, machineMakes, checkGoals, PLAYER_SLOTS, stacks, TRAIT_KIT, SEED_KIT */
// The data tables: every row points at rows that exist, everything can be made by someone, and the
// research tree can be climbed to the top with what each step unlocks.

export const DATA = [
  { name: 'recipes-point-at-items', run() {
    const bad = [];
    for (const r of RECIPES) {
      for (const k of [...Object.keys(r.in), ...Object.keys(r.out)]) if (!ITEMS[k]) bad.push(`${r.id}: no item ${k}`);
      for (const k of [...Object.keys(r.fin || {}), ...Object.keys(r.fout || {})]) if (!FLUIDS[k]) bad.push(`${r.id}: no fluid ${k}`);
      for (const k of [...Object.values(r.in), ...Object.values(r.out), ...Object.values(r.fin || {}), ...Object.values(r.fout || {})]) if (!(k > 0)) bad.push(`${r.id}: amount ${k}`);
      if (!(r.t > 0)) bad.push(`${r.id}: time ${r.t}`);
      if (r.tech && !TECH[r.tech]) bad.push(`${r.id}: no research ${r.tech}`);
      if (!Object.keys(r.out).length && !Object.keys(r.fout || {}).length && r.by !== 'silo') bad.push(`${r.id}: makes nothing`);
      if (RECIPE[r.id] !== r) bad.push(`${r.id}: two recipes share the id`);
    }
    return [!bad.length, bad.length ? bad.join('; ') : `${RECIPES.length} recipes`];
  } },
  { name: 'recipes-have-a-maker', run() {
    const bad = [];
    for (const r of RECIPES) {
      const makers = r.by === 'furnace' ? Object.keys(BUILD).filter(k => BUILD[k].kind === 'furnace') : r.by === 'silo' ? ['rocket-silo'] : Object.keys(BUILD).filter(k => machineMakes(k, r));
      if (!makers.length) bad.push(`${r.id} (by ${r.by || 'hand'}): no machine makes it`);
      // a furnace picks its recipe by the one thing put in: two unlocked furnace recipes must not share an ingredient
      if (r.by === 'furnace') { if (Object.keys(r.in).length !== 1) bad.push(`${r.id}: a furnace recipe takes one ingredient`); }
    }
    const furn = RECIPES.filter(r => r.by === 'furnace'), byIn = {};
    for (const r of furn) (byIn[Object.keys(r.in)[0]] = byIn[Object.keys(r.in)[0]] || []).push(r.id);
    for (const k in byIn) if (byIn[k].length > 1) bad.push(`furnace recipes ${byIn[k].join(' and ')} both smelt ${k}`);
    // a finished craft must fit the output slot: one batch never exceeds a stack
    for (const r of RECIPES) for (const k in r.out) if (r.out[k] > ITEMS[k].stack) bad.push(`${r.id}: makes ${r.out[k]} ${k}, a stack holds ${ITEMS[k].stack}`);
    return [!bad.length, bad.length ? bad.join('; ') : 'every recipe has a machine'];
  } },
  { name: 'items-and-buildings-agree', run() {
    const bad = [], NOT = ST.NOT_HELD;
    for (const k in ITEMS) { const it = ITEMS[k]; if (!it.name) bad.push(`${k}: no name`); if (!(it.stack >= 1)) bad.push(`${k}: stack ${it.stack}`); if (it.place && !BUILD[it.place]) bad.push(`${k}: places ${it.place}, which is no building`); if (it.fuel !== undefined && !(it.fuel > 0)) bad.push(`${k}: fuel ${it.fuel}`); }
    for (const k in BUILD) { const b = BUILD[k]; if (!(b.w >= 1 && b.h >= 1)) bad.push(`${k}: size`); if (k === 'cargo-wagon') continue; if (!ITEMS[k]) bad.push(`${k}: a building with no item`); else if (!NOT.has(k) && ITEMS[k].place !== k) bad.push(`${k}: its item does not place it`); if ((b.elec || b.burner) && !(b.power > 0) && !(b.out > 0) && b.kind !== 'magma') bad.push(`${k}: draws no power and makes none`); }
    const names = {}; for (const k in ITEMS) { const n = ITEMS[k].name.toLowerCase(); if (names[n]) bad.push(`"${ITEMS[k].name}" names both ${names[n]} and ${k}`); names[n] = k; }
    const noDesc = Object.keys(BUILD).filter(k => ITEMS[k] && !NOT.has(k) && k !== 'cargo-wagon' && !DESC[k]);
    if (noDesc.length) bad.push('buildings with no description: ' + noDesc.join(', '));
    for (const k of HOTBAR) if (!ITEMS[k]) bad.push(`hotbar: ${k} is no item`);
    for (const kit of [STARTING_KIT, COLONY_KIT, ...Object.values(TRAIT_KIT), typeof SEED_KIT !== 'undefined' ? SEED_KIT : {}]) for (const k in kit) if (!ITEMS[k]) bad.push(`a kit holds ${k}, which is no item`);
    return [!bad.length, bad.length ? bad.join('; ') : `${Object.keys(ITEMS).length} items, ${Object.keys(BUILD).length} buildings`];
  } },
  // from ore, wood and what the worlds give, every item can be made
  { name: 'every-item-can-be-made', run() {
    const GIV = ST.GIVEN, NOT = ST.NOT_HELD, have = new Set([...Object.values(ORE).filter(k => ITEMS[k] && !ITEMS[k].fluidOnly)]);
    for (const k in GIV) if (!GIV[k]) have.add(k);
    for (let ch = true; ch;) { ch = false; for (const k in GIV) if (GIV[k] && have.has(GIV[k]) && !have.has(k)) { have.add(k); ch = true; } for (const r of RECIPES) if (Object.keys(r.in).every(k => have.has(k))) for (const k in r.out) if (!have.has(k)) { have.add(k); ch = true; } }
    const miss = Object.keys(ITEMS).filter(k => !have.has(k) && !NOT.has(k) && !ITEMS[k].fluidOnly);
    return [!miss.length, miss.length ? 'nothing makes: ' + miss.join(', ') : `${have.size} items reachable`];
  } },
  { name: 'research-tree-is-sound', run() {
    const bad = [], ids = new Set();
    for (const t of TECHS) {
      if (ids.has(t.id)) bad.push(`${t.id}: twice`); ids.add(t.id);
      for (const n of t.needs) if (!TECH[n]) bad.push(`${t.id} needs ${n}, which does not exist`);
      if (t.excl && (!TECH[t.excl] || TECH[t.excl].excl !== t.id)) bad.push(`${t.id} excludes ${t.excl}, which does not exclude it back`);
      if (t.age && !AGES.some(a => a.id === t.age)) bad.push(`${t.id}: age ${t.age}`);
      if (t.minAge && !AGES.some(a => a.id === t.minAge)) bad.push(`${t.id}: minAge ${t.minAge}`);
      if (t.trigger) { if (!(t.trigger.n > 0) || !t.trigger.stat || !ITEMS[t.trigger.item]) bad.push(`${t.id}: trigger`); }
      else { if (!(t.units > 0) || !(t.t > 0)) bad.push(`${t.id}: units ${t.units}, time ${t.t}`); if (!Object.keys(t.cost).length) bad.push(`${t.id}: lab research that costs nothing`); for (const k in t.cost) if (!isPack(k) || !ITEMS[k]) bad.push(`${t.id}: costs ${k}, which is no pack`); }
      if (!t.name || !t.text) bad.push(`${t.id}: no name or text`);
    }
    // no research needs itself, however far round
    const seen = {}; const walk = (id, path) => { if (path.includes(id)) { bad.push('a loop: ' + [...path, id].join(' > ')); return; } if (seen[id]) return; seen[id] = 1; for (const n of TECH[id].needs) if (TECH[n]) walk(n, [...path, id]); };
    for (const t of TECHS) walk(t.id, []);
    // each age is entered by exactly one research
    for (const a of AGES.slice(1, 4)) { const by = TECHS.filter(t => t.age === a.id); if (by.length !== 1) bad.push(`${a.name}: entered by ${by.length} researches`); }
    return [!bad.length, bad.length ? bad.join('; ') : `${TECHS.length} researches`];
  } },
  // climb the tree with only what each step unlocks: packs for a research must be makeable before it
  { name: 'research-tree-can-be-climbed', run() {
    const GIV = ST.GIVEN, done = new Set(), order = [];
    const makeable = () => {
      const have = new Set([...Object.values(ORE).filter(k => ITEMS[k] && !ITEMS[k].fluidOnly)]); for (const k in GIV) if (!GIV[k]) have.add(k);
      for (const k in STARTING_KIT) have.add(k);
      const fl = new Set(['water']); // fluids on tap: water, then what unlocked chemistry gives
      for (let ch = true; ch;) {
        ch = false;
        if (have.has('oil-well') && !fl.has('crude')) { fl.add('crude'); ch = true; }
        for (const k in GIV) if (GIV[k] && have.has(GIV[k]) && !have.has(k)) { have.add(k); ch = true; }
        for (const r of RECIPES) {
          if (r.tech && !done.has(r.tech)) continue;
          if (!Object.keys(r.in).every(k => have.has(k)) || !Object.keys(r.fin || {}).every(f => fl.has(f))) continue;
          // someone must be able to make it: hands, or a machine you can build by now
          const maker = !r.by || (r.by === 'furnace' ? true : r.by === 'silo' ? have.has('rocket-silo') : Object.keys(BUILD).some(k => machineMakes(k, r) && have.has(k)));
          if (!maker) continue;
          for (const k in r.out) if (!have.has(k)) { have.add(k); ch = true; }
          for (const f in r.fout || {}) if (!fl.has(f)) { fl.add(f); ch = true; }
        }
      }
      return have;
    };
    for (let ch = true; ch;) {
      ch = false; const have = makeable();
      for (const t of TECHS) {
        if (done.has(t.id) || !t.needs.every(n => done.has(n))) continue;
        if (!t.trigger && !Object.keys(t.cost).every(k => have.has(k))) continue;
        done.add(t.id); order.push(t.id); ch = true;
      }
    }
    const stuck = TECHS.filter(t => !done.has(t.id)).map(t => `${t.id} (needs ${t.needs.filter(n => !done.has(n)).join('+') || 'packs: ' + Object.keys(t.cost).join('+')})`);
    return [!stuck.length, stuck.length ? 'cannot be reached: ' + stuck.join(', ') : `all ${order.length} researches reachable in order`];
  } },
  { name: 'milestones-are-sound', run() {
    const bad = [], ids = new Set();
    for (const g of GOALS) {
      if (ids.has(g.id)) bad.push(`${g.id}: twice`); ids.add(g.id);
      if (!g.name || !g.hint) bad.push(`${g.id}: no name or hint`);
      let r; try { r = g.check(G); } catch (e) { bad.push(`${g.id}: check throws on a new game: ${e.message}`); continue; }
      if (!Array.isArray(r) || !Number.isFinite(r[0]) || !Number.isFinite(r[1]) || !(r[1] > 0)) bad.push(`${g.id}: check returns ${JSON.stringify(r)}`);
      for (const k in g.reward || {}) if (!ITEMS[k] || !(g.reward[k] > 0)) bad.push(`${g.id}: reward ${k}`);
      // a reward must fit the pockets of someone carrying nothing else
      if (g.reward && stacks(g.reward) > PLAYER_SLOTS) bad.push(`${g.id}: reward is more than pockets hold`);
    }
    const first = GOALS[0].check(G);
    if (first[0] >= first[1]) bad.push('the first milestone is already met on a new game');
    return [!bad.length, bad.length ? bad.join('; ') : `${GOALS.length} milestones`];
  } },
  // a new game: the kit, the clock, the first milestone, and not a single milestone handed out by a tick
  { name: 'new-game-state', run() {
    const kit = JSON.stringify(G.inv) === JSON.stringify(STARTING_KIT); ST.tick(60);
    const bad = [];
    if (!kit) bad.push('pockets are not the starting kit');
    if (G.goal !== 0) bad.push(`milestone ${G.goal} after one second`);
    if (Object.keys(G.tech.done).length) bad.push('research done at the start: ' + Object.keys(G.tech.done));
    if (G.age !== 0) bad.push('age ' + G.age);
    if (Math.abs(G.time - 1) > 1e-6) bad.push('one second of ticks made time ' + G.time);
    if (G.worlds.length !== 1 || G.worlds[0].layers.length !== 4) bad.push('worlds/layers');
    if (!PLANETS.find(p => p.home)) bad.push('no home planet');
    return [!bad.length, bad.length ? bad.join('; ') : 'kit, clock and milestones start clean'];
  } },
];
