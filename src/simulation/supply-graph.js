// ============================================================
// Supply graph: what feeds each machine on a layer, and whether it is self-fed: every input
// it uses comes by belt, inserter or drill from buildings that are self-fed too, back to the
// drills (fuel included). Read by the Closed loop milestone (closedLoopTick) and, with the hand
// routes, by kardashev_supply (modes/supply.js). Reads the world, changes nothing but G.stats.closedLoop.
// ============================================================
'use strict';
let SUPPLY_CUR = null; // the graph being read, so supplyMakes() can see what a new furnace is fed
const SUPPLY_MACHINES = new Set(['furnace', 'assembler', 'lab', 'chem', 'boiler', 'silo', 'drill', 'mpump']);
const supplyFuel = e => !!(BUILD[e.type] && BUILD[e.type].burner);

// ---------- what a machine needs and makes ----------
// the ore a furnace smelts (what it holds or made last), the recipe's items, the packs the research uses, fuel
function supplyNeeds(e, Gr) {
  const out = [];
  if (supplyFuel(e) && !(e.k === 'assembler' && !BUILD[e.type].burner)) out.push({ item: (e.fuel && e.fuel.item) || 'coal', fuel: true });
  if (e.k === 'furnace') {
    let ore = e.inp && e.inp.item;
    if (!ore && e.out) { const r = RECIPES.find(r => r.by === 'furnace' && r.out[e.out.item]); if (r) ore = Object.keys(r.in)[0]; }
    if (!ore && e.recipe && RECIPE[e.recipe]) ore = Object.keys(RECIPE[e.recipe].in)[0];
    // nothing smelted yet: the ore its drills, belts and inserters bring
    if (!ore && Gr) for (const f of Gr.into.get(e) || []) { const its = f.from.k === 'belt' || f.from.k === 'splitter' ? supplyBeltSources(Gr, f.from).flatMap(x => x.items) : supplyGives(f.from); ore = its.find(it => furnaceRecipeFor(it)); if (ore) break; }
    if (ore) out.push({ item: ore }); else out.push({ item: null, note: 'ore: NOTHING brings any (nothing smelted yet)' });
  } else if ((e.k === 'assembler' || e.k === 'chem' || e.k === 'silo') && e.recipe && RECIPE[e.recipe]) {
    for (const it of Object.keys(RECIPE[e.recipe].in)) if (ITEMS[it] && !ITEMS[it].fluidOnly) out.push({ item: it });
  } else if (e.k === 'lab') {
    const t = G.tech.cur && TECH[G.tech.cur];
    const packs = t ? Object.keys(t.cost || {}) : Object.keys(e.inv || {}).filter(isPack);
    for (const p of packs) out.push({ item: p });
  }
  return out;
}
function supplyMakes(e, Gr = SUPPLY_CUR) {
  if (e.k === 'furnace') { if (e.out) return e.out.item; const n = supplyNeeds(e, Gr).find(n => !n.fuel && n.item); const r = n && furnaceRecipeFor(n.item); return r ? Object.keys(r.out)[0] : null; }
  if ((e.k === 'assembler' || e.k === 'chem') && e.recipe && RECIPE[e.recipe]) return Object.keys(RECIPE[e.recipe].out)[0] || null;
  return null;
}

// ---------- the graph on one layer ----------
// edges: inserters (source -> target), drills (-> the tile they face), belts (b.next, splitter outs)
function supplyGraph(P) {
  const ents = [...new Set(P.ents.values())];
  const into = new Map(), outOf = new Map(), up = new Map(); // ent -> [{via, from}] / [{via, to}] / belt -> belts feeding it
  const push = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const e of ents) {
    if (e.k === 'inserter') { const en = inserterEnds(e), s = P.entAt(en.sx, en.sy), t = P.entAt(en.tx, en.ty); if (s && t && s !== t) { push(into, t, { via: e, from: s }); push(outOf, s, { via: e, to: t }); } }
    else if (e.k === 'drill') { const t = outTarget(P, e); if (t) { push(into, t, { via: null, from: e }); push(outOf, e, { via: null, to: t }); } }
    else if (e.k === 'belt' && e.next) push(up, e.next, e);
    else if (e.k === 'splitter' && e.outs) for (const o of e.outs) if (o) push(up, o, e);
  }
  SUPPLY_CUR = { P, ents, into, outOf, up };
  return SUPPLY_CUR;
}
// every belt and splitter a line is made of, walking up (feeding it) or down (fed by it)
function supplyLine(Gr, b, dir) {
  const seen = new Set([b]), todo = [b];
  while (todo.length) {
    const c = todo.pop();
    const next = dir === 'up' ? (Gr.up.get(c) || []) : c.k === 'splitter' ? (c.outs || []).filter(Boolean) : c.next ? [c.next] : [];
    for (const n of next) if (!seen.has(n) && seen.size < 2000) { seen.add(n); todo.push(n); }
  }
  return seen;
}
// what puts items onto a belt line: drills and inserters dropping onto any belt of it, with the item
// (an inserter lifting off another belt line counts too: what that line carries, or only its filter for a sorting inserter)
function supplyBeltSources(Gr, b, seen = new Set()) {
  const out = [], line = supplyLine(Gr, b, 'up');
  for (const s of line) seen.add(s);
  for (const s of line) for (const f of Gr.into.get(s) || []) {
    if (f.from.k === 'belt' || f.from.k === 'splitter') {
      if (!f.via || seen.has(f.from)) continue;
      const flt = BUILD[f.via.type].sort && f.via.filter;
      const items = [...new Set(supplyBeltSources(Gr, f.from, seen).flatMap(x => x.items))].filter(it => !flt || it === flt);
      if (items.length) out.push({ from: f.from, items });
      continue;
    }
    const items = supplyGives(f.from); out.push({ from: f.from, items });
  }
  return out;
}
// what a building can hand on: a drill its ore, a machine its product, a chest what it holds
function supplyGives(e, P = (SUPPLY_CUR && SUPPLY_CUR.P) || G.planet) {
  if (e.k === 'drill') { const s = new Set(); for (const [x, y] of drillArea(e)) { const k = P.idx(x, y); if (P.ore[k] && P.ore[k] !== OIL && P.amt[k] > 0) s.add(ORE[P.ore[k]]); } return [...s]; }
  const m = supplyMakes(e); if (m) return [m];
  if (e.inv) return Object.keys(e.inv);
  if (e.recv) return Object.keys(e.recv);
  return [];
}

// how one input of a machine arrives: { how: 'belt'|'machine'|'drill'|'chest'|'hand'|'none', from, auto, note }
function supplyOf(Gr, e, item, memo, depth) {
  const feeds = Gr.into.get(e) || [];
  const found = [];
  for (const f of feeds) {
    const s = f.from, ins = f.via;
    if (ins && BUILD[ins.type].sort && ins.filter && ins.filter !== item) continue;
    if (s.k === 'drill') { if (supplyGives(s).includes(item)) found.push({ how: 'drill', from: s, auto: supplyRooted(Gr, s, memo, depth + 1) }); continue; }
    if (s.k === 'belt' || s.k === 'splitter') {
      const srcs = supplyBeltSources(Gr, s).filter(x => x.items.includes(item));
      const onIt = (s.items || []).some(i => i.item === item);
      if (srcs.length) found.push({ how: 'belt', from: s, via: ins, srcs: srcs.map(x => x.from), auto: srcs.some(x => supplyRooted(Gr, x.from, memo, depth + 1)) });
      else found.push({ how: 'belt', from: s, via: ins, srcs: [], auto: false, broken: onIt ? `nothing puts ${item} on that belt (what is on it was put there by hand)` : `nothing puts ${item} on that belt line` + (() => { const all = new Set(supplyBeltSources(Gr, s).flatMap(x => x.items)); return all.size ? `: it carries ${[...all].join(', ')}` : ': nothing feeds it'; })() });
      continue;
    }
    if (s.k === 'chest' || s.k === 'hub' || s.k === 'lift' || s.k === 'wagon' || s.k === 'tradepost' || s.k === 'pad') {
      const auto = (Gr.into.get(s) || []).filter(x => supplyGives(x.from).includes(item) || x.from.k === 'belt' || x.from.k === 'splitter');
      const has = (s.inv && s.inv[item] > 0) || (s.recv && s.recv[item] > 0);
      if (auto.length) found.push({ how: 'chest', from: s, auto: !handRecent(s) && auto.some(x => x.from.k === 'belt' || x.from.k === 'splitter' ? supplyBeltSources(Gr, x.from).some(y => y.items.includes(item) && supplyRooted(Gr, y.from, memo, depth + 1)) : supplyRooted(Gr, x.from, memo, depth + 1)) });
      else if (has || s.k === 'chest') found.push({ how: 'chest', from: s, auto: s.k === 'lift' || s.k === 'wagon' || s.k === 'pad', byHand: s.k === 'chest' || s.k === 'hub' });
      continue;
    }
    // an inserter never takes out of a lab: a lab-to-lab row passes nothing on
    if (s.k === 'lab') { if (isPack(item)) found.push({ how: 'machine', from: s, via: ins, auto: false, broken: 'inserters never take out of a lab: feed each lab from a belt or an assembler' }); continue; }
    if (supplyGives(s).includes(item)) found.push({ how: 'machine', from: s, via: ins, auto: supplyRooted(Gr, s, memo, depth + 1) });
  }
  if (!found.length) {
    return { how: 'none', auto: false };
  }
  found.sort((a, b) => (b.auto - a.auto));
  return { ...found[0], more: found.length - 1 };
}
// a building runs by itself back to the drills: every input comes by belt, inserter or drill from buildings that do too
// fed by hand in the last 2 minutes (e.handAt, sim.js handInsert)
const handRecent = e => G.time - (e.handAt ?? -1e9) < 120;
function supplyRooted(Gr, e, memo, depth = 0) {
  if (memo.has(e)) return memo.get(e);
  if (depth > 40) return false;
  memo.set(e, true); // a loop (coal belt feeding the drills that mine it) counts as running by itself
  let ok = !handRecent(e); // a hand that fed it in the last 2 minutes is in the chain (as for Hands off)
  if (e.k === 'drill') ok = !supplyFuel(e) || supplyOf(Gr, e, (e.fuel && e.fuel.item) || 'coal', memo, depth).auto;
  else if (SUPPLY_MACHINES.has(e.k)) { for (const n of supplyNeeds(e, Gr)) if (n.item && !supplyOf(Gr, e, n.item, memo, depth).auto) { ok = false; break; } }
  // a chest or a belt line runs by itself when no hand touched it lately and something that does fills it
  else if (e.k === 'chest' || e.k === 'hub') ok = ok && (Gr.into.get(e) || []).some(x => supplyRooted(Gr, x.from, memo, depth + 1));
  else if (e.k === 'belt' || e.k === 'splitter') ok = supplyBeltSources(Gr, e).some(x => supplyRooted(Gr, x.from, memo, depth + 1));
  memo.set(e, ok); return ok;
}

// What keeps a building from being self-fed: walks up its chain and names each gap, the
// furthest up first (fix those and the ones below start to run): [{ e, item, why }]
function supplyGaps(Gr, e, memo, out = [], seen = new Set(), depth = 0) {
  if (seen.has(e) || depth > 30 || out.length >= 12) return out;
  seen.add(e);
  const ins = e.k === 'drill' ? (supplyFuel(e) ? [{ item: (e.fuel && e.fuel.item) || 'coal', fuel: true }] : []) : supplyNeeds(e, Gr).filter(n => n.item);
  const mine = [];
  for (const n of ins) {
    const s = supplyOf(Gr, e, n.item, memo, 0);
    if (s.auto) continue;
    if (s.broken) { mine.push({ e, item: n.item, why: 'BROKEN: ' + s.broken }); continue; }
    if (s.how === 'none') { mine.push({ e, item: n.item, why: 'nothing brings it (an inserter from a machine that makes it, or from a belt that carries it)' }); continue; }
    if (s.how === 'chest' && s.byHand) { mine.push({ e, item: n.item, why: `it comes from chest ${s.from.x},${s.from.y}, which only a hand fills` }); continue; }
    // linked to something that is not self-fed itself: the gap is further up
    const up = s.how === 'belt' ? (s.srcs || []) : [s.from];
    for (const u of up) supplyGaps(Gr, u, memo, out, seen, depth + 1);
  }
  if (handRecent(e) && !mine.length) mine.push({ e, item: null, why: 'fed by hand in the last 2 minutes' });
  out.push(...mine);
  return out;
}
const gapLine = g => `${g.e.type} ${g.e.x},${g.e.y}${g.item ? ` (${g.item})` : ''}: ${g.why}`;
// the lab nearest to a closed loop on this world (fewest gaps) and what still breaks its chain
function closedLoopAdvice() {
  let best = null;
  const t = G.tech.cur && TECH[G.tech.cur];
  for (const P of G.layers) {
    const labs = [...new Set(P.ents.values())].filter(e => e.k === 'lab');
    if (!labs.length) continue;
    const Gr = supplyGraph(P), memo = new Map();
    for (const l of labs) {
      if (supplyRooted(Gr, l, memo)) return { lab: `lab ${l.x},${l.y}`, selfFed: true, gaps: [], packs: t ? Object.keys(t.cost || {}) : [] };
      // a pack nothing brings to the lab itself needs a whole chain built: it weighs as much as five gaps further up
      const gaps = supplyGaps(Gr, l, memo), cost = gaps.reduce((a, g) => a + (g.e === l && g.item ? 5 : 1), 0);
      if (!best || cost < best.cost || (cost === best.cost && l.working && !best.l.working)) best = { l, gaps, cost };
    }
  }
  if (!best) return null;
  return { lab: `lab ${best.l.x},${best.l.y}`, selfFed: false, packs: t ? Object.keys(t.cost || {}) : [], gaps: best.gaps.map(gapLine) };
}

// Closed loop milestones: every 5 s of game time, if a lab on this world is researching and is
// self-fed, 5 s count towards G.stats.closedLoop, and towards G.stats.loopPacks for each pack
// the current research uses (the later loops ask for chemistry and logic packs)
const CLOSED_LOOP_EVERY = 5;
function closedLoopTick() {
  let ok = false;
  for (const P of G.layers) {
    let labs = null;
    for (const e of P.ents.values()) if (e.k === 'lab' && e.working) (labs || (labs = [])).push(e);
    if (!labs) continue;
    const Gr = supplyGraph(P), memo = new Map();
    if (labs.some(e => supplyRooted(Gr, e, memo))) { ok = true; break; }
  }
  if (!ok) return;
  G.stats.closedLoop = (G.stats.closedLoop || 0) + CLOSED_LOOP_EVERY;
  const t = G.tech.cur && TECH[G.tech.cur], lp = G.stats.loopPacks || (G.stats.loopPacks = {});
  if (t) for (const p in t.cost || {}) lp[p] = (lp[p] || 0) + CLOSED_LOOP_EVERY;
}
