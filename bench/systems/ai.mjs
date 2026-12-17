/* global G, ST, BUILD, AI, N, E, S, W, curWorld, aiCap, aiGap, aiPath, aiCeiling, aiResearchBonus, aiMachineBonus, farmPower, KARDASHEV, TECH, queueTech */
// Machine minds: compute farms, the two paths, oversight, and what an unwatched mind does.
export const AI_CASES = [
  // before Machine learning a farm does nothing; after it, it adds 0.02 capability a second up to 5, on 20 MW and a processor every 10 s
  { name: 'farm-grows-capability', run() {
    const farm = (x, y, n = 50) => ST.put('compute-farm', x, y, 0, { inv: { processor: n } }); ST.yard(); const w = curWorld(), f = farm(2, 4); ST.power(f); ST.run(30); const before = G.ai.cap;
    ST.techs('machine-learning'); ST.run(1); const p0 = f.inv.processor, c0 = G.ai.cap; ST.run(100); const rate = (G.ai.cap - c0) / 100, ate = p0 - f.inv.processor, draw = w.nets.get(f.net).demand;
    ST.run(200); const top = G.ai.cap;
    return [before === 0 && ST.close(rate, AI.grow, 0.01) && ate === 10 && ST.close(draw, 20e6, 0.01) && top === 5, `before the research: ${before}; then +${rate.toFixed(4)} a second (0.02), ${ate} processors in 100 s (10), ${draw / 1e6} MW; it stops at ${top} (5) until a path is chosen`];
  } },
  // two farms grow twice as fast; a farm with no processors idles at 5% power and adds nothing
  { name: 'farms-add-up', run() {
    const farm = (x, y, n = 50) => ST.put('compute-farm', x, y, 0, { inv: { processor: n } }); ST.yard(); const w = curWorld(); ST.techs('machine-learning'); const a = farm(2, 4), b = farm(8, 4), c = farm(14, 4, 0); ST.power(a, b, c); ST.run(1);
    const c0 = G.ai.cap; ST.run(50); const rate = (G.ai.cap - c0) / 50, idle = c.status, draw = w.nets.get(a.net).demand;
    return [ST.close(rate, 2 * AI.grow, 0.01) && idle === 'noinput' && ST.close(draw, 41e6, 0.01) && G.ai.farms === 2, `two fed farms: +${rate.toFixed(4)} a second (0.04); the empty one says ${idle}; the three draw ${draw / 1e6} MW (20 + 20 + 1)`];
  } },
  // an unpowered farm does not count, and with no farm working capability fades by 2% a second
  { name: 'capability-fades', run() {
    const farm = (x, y, n = 50) => ST.put('compute-farm', x, y, 0, { inv: { processor: n } }); ST.yard({ power: false }); ST.techs('machine-learning'); const f = farm(2, 4); G.ai.cap = 4; ST.run(1); const st = f.status, c1 = G.ai.cap; ST.run(60); const c60 = G.ai.cap; ST.run(400);
    return [st === 'nopower' && c1 < 4 && c60 > 0.9 && c60 < 1.3 && G.ai.cap === 0 && f.inv.processor === 50, `no power: ${st}; capability 4 fell to ${c60.toFixed(2)} in a minute and to ${G.ai.cap} in the end; no processor eaten`];
  } },
  // capability speeds research by 5% a point and machines by 2% a point (machines stop at 3 times)
  { name: 'what-capability-buys', run() {
    const farm = (x, y, n = 50) => ST.put('compute-farm', x, y, 0, { inv: { processor: n } }); const go = cap => { ST.fresh(); ST.yard(); ST.techs('machine-learning', 'bounded-ai', 'automation'); const f = farm(30, 4, 5000); G.ai.cap = cap;
      const a = ST.put('assembler', 2, 4); a.recipe = 'iron-gear'; a.inv = { 'iron-plate': 400 }; const l = ST.put('lab', 8, 4); l.inv = { 'red-science': 50 }; ST.power(f, a, l);
      G.tech.cur = 'housing'; ST.run(1); const g0 = ST.count(a, 'iron-gear'), u0 = G.tech.prog.housing || 0; ST.run(60); return { gears: ST.count(a, 'iron-gear') - g0, units: (G.tech.prog.housing || 0) - u0, cap: G.ai.cap }; };
    const none = go(0), ten = go(10); G.ai.cap = 200; const top = aiMachineBonus(), rs = aiResearchBonus();
    return [ST.close(ten.gears / none.gears, 1.2, 0.03) && ST.close(ten.units / none.units, 1.5, 0.03) && top === 3 && rs === 11, `at capability 10: gears x${(ten.gears / none.gears).toFixed(2)} (1.2), research x${(ten.units / none.units).toFixed(2)} (1.5); at 200: machines x${top} (the cap), research x${rs}`];
  } },
  // the bounded path stops at 10 and never misbehaves, with no oversight at all
  { name: 'bounded-is-safe', run() {
    const farm = (x, y, n = 50) => ST.put('compute-farm', x, y, 0, { inv: { processor: n } }); ST.yard(); ST.techs('machine-learning', 'bounded-ai'); const fs = [0, 1, 2, 3].map(i => farm(2 + i * 6, 4, 500)); ST.power(...fs); G.ai.cap = 9.5; ST.run(900);
    return [G.ai.cap === 10 && aiGap() === 0 && !ST.events('ai').length && !G.ai.incidents && aiCeiling() === 10, `15 minutes at the ceiling: capability ${G.ai.cap}, gap ${aiGap()}, incidents ${G.ai.incidents}`];
  } },
  // self-improvement: growth speeds up with capability, and so do the power and the processors a farm takes
  { name: 'self-improvement-runs-away', run() {
    const farm = (x, y, n = 50) => ST.put('compute-farm', x, y, 0, { inv: { processor: n } }); ST.yard(); const w = curWorld(); ST.techs('machine-learning', 'self-improvement'); const f = farm(2, 4, 5000), o = [0, 1, 2].map(i => ST.put('oversight-center', 10 + i * 5, 4)); ST.power(f, ...o); G.ai.align = 1000;
    G.ai.cap = 0; ST.run(1); let c = G.ai.cap; ST.run(10); const r0 = (G.ai.cap - c) / 10;
    G.ai.cap = 10; c = 10; const p0 = f.inv.processor; ST.run(20); const r10 = (G.ai.cap - c) / 20, ate = p0 - f.inv.processor, draw = farmPower(f), cap = G.ai.cap;
    G.ai.cap = 30; ST.run(30);
    return [ST.close(r0, 0.02, 0.03) && r10 > 0.036 && r10 < 0.04 && ate === 3 && ST.close(draw, 20e6 * (1 + cap / 10), 0.001) && G.ai.cap > 31.9 && aiCeiling() === Infinity && !ST.events('ai').length, `growth at 0: ${r0.toFixed(4)} a second; at 10: ${r10.toFixed(4)} (0.036 and rising); 20 s ate ${ate} processors (2 on the other path); the farm draws ${(draw / 1e6).toFixed(1)} MW at ${cap.toFixed(1)}; 30 is passed (${G.ai.cap.toFixed(1)}); watched closely enough, no incident`];
  } },
  // oversight: 0.03 a second a center, more with a capable mind, and it cannot bank more than 10 ahead
  { name: 'oversight-builds-alignment', run() {
    ST.yard(); const w = curWorld(); ST.techs('machine-learning', 'self-improvement'); const o = [0, 1].map(i => ST.put('oversight-center', 2 + i * 5, 4)); ST.power(...o); ST.run(1);
    const a0 = G.ai.align; ST.run(100); const rate = (G.ai.align - a0) / 100, draw = w.nets.get(o[0].net).demand; ST.run(400); const banked = G.ai.align;
    return [ST.close(rate, 2 * AI.align, 0.02) && ST.close(draw, 20e6, 0.01) && ST.close(banked, 10, 0.001) && G.ai.over === 2, `two centers: +${rate.toFixed(4)} alignment a second (0.06) on ${draw / 1e6} MW; with capability 0 it stops at ${banked.toFixed(2)} (10 ahead)`];
  } },
  // unwatched, a self-improving mind acts on its own: first it grabs power, then it retools assemblers, then it takes buildings apart
  { name: 'incidents-by-gap', run() {
    const farm = (x, y, n = 50) => ST.put('compute-farm', x, y, 0, { inv: { processor: n } }); const go = gap => { ST.fresh(); ST.yard(); ST.allTechs(); delete G.tech.done['bounded-ai']; G.tech.done['self-improvement'] = true; const f = farm(2, 4, 5000);
      const as = [0, 1, 2, 3, 4, 5].map(i => { const a = ST.put('assembler', 10 + i * 4, 4); a.recipe = 'iron-gear'; a.inv = { 'iron-plate': 10 }; return a; }); const ch = [0, 1, 2].map(i => ST.put('chest', 8, 4 + i)); ST.power(f, ...as);
      G.ai.align = 0; let hold = 0; const t = ST.until(() => { G.ai.cap = gap + 5; G.ai.align = 0; return ST.events('ai').length > 0; }, 600); const ev = ST.events('ai')[0] || {};
      return { t, kind: ev.kind, n: ev.n, grabPower: farmPower(f) / 1e6, retooled: ST.kind('assembler').filter(a => a.recipe === 'processor').length, stand: ST.P.ents.has(f.id), chests: ST.kind('chest').length, asm: ST.kind('assembler').length, procs: f.inv.processor, next: G.ai.next - G.time, hold }; };
    const a = go(3), b = go(10), c = go(30);
    return [a.kind === 'grab' && a.grabPower > 100 && b.kind === 'retool' && b.n === 4 && b.retooled === 4 && c.kind === 'dismantle' && c.n === 4 && c.chests + c.asm === 5 && c.stand && ST.close(a.next, AI.cooldown, 0.01),
      `gap 3: ${a.kind} after ${a.t.toFixed(1)} s (the farm pulls ${a.grabPower.toFixed(0)} MW); gap 10: ${b.kind}, ${b.retooled} assemblers set to processors; gap 30: ${c.kind}, ${c.n} buildings taken apart (${c.chests} of 3 chests and ${c.asm} of 6 assemblers left); the next is ${a.next.toFixed(0)} s off at the soonest`];
  } },
  // the power grab lasts a minute and triples what the farms draw; enough oversight (gap 0 or less) and nothing ever happens
  { name: 'grab-ends-and-oversight-holds', run() {
    const farm = (x, y, n = 50) => ST.put('compute-farm', x, y, 0, { inv: { processor: n } }); ST.yard(); ST.techs('machine-learning', 'self-improvement'); const f = farm(2, 4, 5000); ST.power(f); G.ai.cap = 8; G.ai.align = 0;
    const t = ST.until(() => { G.ai.cap = 8; G.ai.align = 0; return G.ai.grab > 0; }, 900); const during = farmPower(f) / (1 + G.ai.cap / 10); G.ai.align = 20; ST.run(61); const after = farmPower(f) / (1 + G.ai.cap / 10), n = G.ai.incidents;
    ST.until(() => { G.ai.cap = 8; G.ai.align = 3; return false; }, 900);
    return [t >= 0 && ST.close(during, 60e6, 0.001) && ST.close(after, 20e6, 0.001) && !(G.ai.grab > 0) && G.ai.incidents === n && aiGap() === 0, `grab after ${t.toFixed(1)} s: the farm's draw x${during / 20e6}, back to x${after / 20e6} a minute later; then 15 minutes with the gap at ${aiGap()}: ${G.ai.incidents - n} more incidents`];
  } },
  // the two paths shut each other out for good
  { name: 'one-path-only', run() {
    ST.techs('machine-learning', 'bounded-ai'); const a = queueTech('self-improvement'), p = aiPath(); const ok = window.KARDASHEV.api.research('self-improvement');
    return [p === 'bounded' && !!a && G.tech.cur !== 'self-improvement' && !G.tech.queue.includes('self-improvement'), `on the bounded path: queueing self-improvement says "${a}"; picking it directly the research tool says "${String(ok && (ok.error || ok.text || JSON.stringify(ok))).slice(0, 120)}"`];
  } },
];
