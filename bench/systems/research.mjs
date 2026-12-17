/* global G, ST, BUILD, TECH, TECHS, N, E, S, W, queueTech, techDone, techAvailable, techResearchable, techUnits, techLevel, curTech, checkGoals, handInsert, accepts, ORE_ID, AGES, launches */
// Research: labs, packs, the queue, research by doing, repeats, ages and the either-or choices.
export const RESEARCH = [
  // a lab uses one pack a unit and takes the listed time; Automation is 20 units of 10 s
  { name: 'lab-pace', run() {
    ST.yard(); const l = ST.put('lab', 4, 4); ST.power(l); handInsert(l, 'red-science', 25); G.tech.cur = 'automation';
    const t = ST.until(() => G.tech.done.automation, 400);
    return [ST.close(t, 200, 0.01) && l.inv['red-science'] === 5 && G.tech.cur === null && ST.events('research').length === 1, `Automation took ${t.toFixed(1)} s in one lab (200) and 20 packs (${25 - (l.inv['red-science'] || 0)}); labs now on: ${G.tech.cur}`];
  } },
  // six labs finish six times sooner and share the count
  { name: 'labs-add-up', run() {
    ST.yard(); const ls = []; for (let i = 0; i < 6; i++) { const l = ST.put('lab', i * 4, 4); handInsert(l, 'red-science', 10); ls.push(l); } ST.power(...ls); G.tech.cur = 'automation';
    const t = ST.until(() => G.tech.done.automation, 400), used = ls.reduce((s, l) => s + 10 - (l.inv['red-science'] || 0), 0);
    // 20 units over 6 labs: the last finish together at 40 s; packs begun by labs still working are spent
    return [t >= 30 && t <= 41 && used >= 20 && used <= 24, `six labs: ${t.toFixed(1)} s (200 / 6 = 33 to 40), ${used} packs drawn for 20 units`];
  } },
  // labs take packs only, 20 from an inserter and any number by hand; a lab without power or packs says why
  { name: 'lab-rules', run() {
    ST.yard(); const l = ST.put('lab', 4, 4); const plates = handInsert(l, 'iron-plate', 5), byHand = handInsert(l, 'red-science', 60);
    const more = accepts(l, 'red-science'), other = accepts(l, 'green-science'); G.tech.cur = 'automation'; ST.run(2); const dark = l.status;
    ST.power(l); l.inv = {}; l.prog = 0; ST.run(2); const empty = l.status; G.tech.cur = null; ST.run(1);
    return [plates === 0 && byHand === 60 && !more && other && dark === 'nopower' && empty === 'noinput' && l.status === 'noresearch', `plates in: ${plates}; 60 packs by hand: ${byHand}; an inserter may add more: ${more}; no pole: ${dark}; no packs: ${empty}; nothing chosen: ${l.status}`];
  } },
  // research by doing: Logistics after 50 belts, Steel after 400 smelted plates once Automation is done
  { name: 'research-by-doing', run() {
    G.stats.built.belt = 49; G.stats.smelted['iron-plate'] = 400; ST.run(1); const early = !!G.tech.done.logistics, steelEarly = !!G.tech.done.steel;
    G.stats.built.belt = 50; ST.run(1); const lg = !!G.tech.done.logistics; G.tech.done.automation = true; ST.run(1);
    const q = queueTech('steel');
    return [!early && !steelEarly && lg && G.tech.done.steel && q.ok === false && /doing/.test(q.error), `49 belts: ${early}; 50: ${lg}; 400 plates before Automation: ${steelEarly}, after: ${!!G.tech.done.steel}; queueing it in labs: "${q.error}"`];
  } },
  // the queue: in order, refusing what is not yet reachable, moving on by itself
  { name: 'research-queue', run() {
    ST.yard(); const l = ST.put('lab', 4, 4); ST.power(l); handInsert(l, 'red-science', 400);
    const far = queueTech('logistic-science'), a = queueTech('automation'), b = queueTech('logistic-science'), c = queueTech('fast-inserter'), dup = queueTech('automation'), none = queueTech('nope');
    const first = G.tech.cur, q0 = [...G.tech.queue]; ST.until(() => G.tech.done.automation, 300); ST.run(1); const second = G.tech.cur;
    return [far.ok === false && /automation/.test(far.error) && a.ok && b.ok && c.ok && dup.ok && /already/.test(dup.note || '') && none.ok === false && first === 'automation' && q0.join() === 'logistic-science,fast-inserter' && second === 'logistic-science', `out of order: "${far.error}"; labs on ${first}, queue ${q0.join(' > ')}; when it finished: ${second}`];
  } },
  // a repeating research costs half as much again each level, and Deep cutting pays a tenth of an ore a level
  { name: 'repeat-research', run() {
    ST.yard(); ST.techs('automation', 'logistic-science'); const t = TECH['mining-yield'], u0 = techUnits(t);
    techDone('mining-yield'); const u1 = techUnits(t); techDone('mining-yield'); const u2 = techUnits(t), lvl = techLevel('mining-yield'), again = techResearchable(t), q = queueTech('mining-yield');
    const P = ST.P; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const k = P.idx(ST.X0 + 4 + x, ST.Y0 + 4 + y); P.ore[k] = ORE_ID['iron-ore']; P.amt[k] = 1000; }
    const d = ST.put('electric-drill', 4, 4, S), c = ST.put('chest', 5, 7); ST.power(d); ST.run(101); let left = 0; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) left += P.amt[P.idx(ST.X0 + 4 + x, ST.Y0 + 4 + y)];
    const dug = 9000 - left, got = (c.inv['iron-ore'] || 0) + (d.hold ? 1 + (d.extra || 0) : 0);
    return [u1 === Math.round(u0 * 1.5) && u2 === Math.round(u0 * 2.25) && lvl === 2 && again && q.ok && !G.tech.done['mining-yield'] && dug === 50 && got === 60, `units ${u0} > ${u1} > ${u2}; level ${lvl}, still researchable: ${again}; a drill dug ${dug} tiles' worth and gave ${got} ore (a fifth more at level 2)`];
  } },
  // finishing the research that opens an age moves the age on and says so, once
  { name: 'ages-advance', run() {
    const seen = [];
    for (const t of TECHS.filter(t => t.age)) { techDone(t.id); seen.push(`${t.id} > ${AGES[G.age].id}`); if (AGES[G.age].id !== t.age) return [false, `${t.id} left the age at ${AGES[G.age].id}`]; }
    const ev = ST.events('age').map(e => e.id);
    return [ev.length === seen.length && new Set(ev).size === ev.length && G.age >= 3, seen.join('; ')];
  } },
  // either-or research: taking one path closes the other for good
  { name: 'either-or', run() {
    const pairs = TECHS.filter(t => t.excl).map(t => t.id); ST.techs('machine-learning', 'computing-science');
    const a = techAvailable(TECH['bounded-ai']), b = techAvailable(TECH['self-improvement']);
    const q1 = queueTech('bounded-ai'), both = queueTech('self-improvement'); G.tech.queue = []; G.tech.cur = null; techDone('bounded-ai');
    const after = techAvailable(TECH['self-improvement']), q = queueTech('self-improvement'); G.tech.cur = 'self-improvement'; const cur = curTech();
    // an old save with the closed one already queued: the queue steps over it
    G.tech.queue = ['self-improvement', 'alignment-research']; G.tech.cur = null; const next = curTech();
    return [pairs.sort().join() === 'bounded-ai,self-improvement' && a && b && q1.ok && both.ok === false && !after && cur === null && q.ok === false && next && next.id === 'alignment-research', `both open at first: ${a && b}; queueing both: "${both.error}"; after Bounded AI, Self-improvement open: ${after}; queue says: "${q.error}"; a queue holding it moves on to ${next ? next.id : 'nothing'}`];
  } },
  // Space Age research waits for launches: 1, 4, 16, 64, 256, 1024
  { name: 'launch-gates', run() {
    ST.allTechs(); const gated = TECHS.filter(t => t.launches), bad = [];
    for (const t of gated) { delete G.tech.done[t.id]; G.stats.launches = t.launches - 1; const before = techAvailable(t); G.stats.launches = t.launches; const after = techAvailable(t); if (before || !after) bad.push(`${t.id}: at ${t.launches - 1} launches ${before}, at ${t.launches} ${after}`); G.tech.done[t.id] = true; }
    return [!bad.length && gated.length >= 15 && launches() > 0, bad.length ? bad.join('; ') : `${gated.length} researches open exactly at their launch count`];
  } },
  // every lab research can actually be finished by a lab given its packs
  { name: 'every-research-finishes', run() {
    const bad = []; let n = 0;
    for (const t of TECHS) {
      if (t.trigger || t.repeat) continue;
      ST.fresh(); ST.yard({ w: 12, h: 10 }); for (const x of TECHS) if (x.id !== t.id && !x.repeat && x.id !== t.excl) G.tech.done[x.id] = true;
      G.stats.launches = 2000; G.age = AGES.length - 1;
      const ok = techAvailable(t) || (t.req && !t.req()); if (t.req && !t.req()) continue; // needs something in the world: its system's own case covers it
      if (!ok) { bad.push(`${t.id}: not available with everything else done`); continue; }
      const l = ST.put('lab', 4, 4); ST.power(l); for (const k in t.cost) l.inv[k] = t.cost[k] * t.units; G.tech.cur = t.id;
      // time it at 1/60 of the listed pace by shrinking the count: one unit proves the lab takes these packs
      G.tech.prog[t.id] = t.units - 1; const s = ST.until(() => G.tech.done[t.id], t.t * 1.2 + 2);
      if (s < 0) bad.push(`${t.id}: a lab holding its packs did not finish a unit in ${(t.t * 1.2 + 2).toFixed(0)} s (${l.status})`); else n++;
    }
    return [!bad.length, bad.length ? bad.join('; ') : `${n} researches finished in a lab`];
  } },
];
