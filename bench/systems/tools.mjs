/* global ST, N, E, S, W */
// The agent tools (KARDASHEV.tools): every tool, fed nothing, nonsense and every building, answers in words
// and never throws; what the tools report matches the game; locked tools say what opens them.
export const TOOLS_CASES = [
  // every tool called with no input, an empty input and a pile of wrong ones, early and late in the game
  { name: 'no-tool-throws-on-nonsense', async run() {
    const K = KARDASHEV, junk = [undefined, null, {}, 7, 'x', [], { x: 'a', y: null }, { x: 1e9, y: -1e9 }, { x: NaN, y: Infinity }, { x: -5, y: -5 }, { x: 0.5, y: 0.5 }];
    const forProp = (k, p) => { const t = p && p.type; return t === 'number' || t === 'integer' ? [0, -1, 1e7, 2.5, NaN, '3', null] : t === 'boolean' ? [true, false, 'yes', 0] : t === 'array' ? [[], [null], [{}], ['a', 1], 'belt', [[1, 2], [3]]] : t === 'object' ? [{}, null, { a: 1 }, 5] : ['', 'no-such-thing', 'iron-plate', 'home', 'toString', '__proto__', 5, null, {}, 'x'.repeat(3000)]; };
    let calls = 0; const threw = [], odd = [];
    const call = async (t, a) => { calls++; try { const r = await t.run(a); if (r === undefined || r === null || (typeof r !== 'object' && typeof r !== 'string')) odd.push(`${t.name}(${JSON.stringify(a)}) answered ${r}`); else JSON.stringify(r); } catch (e) { threw.push(`${t.name}(${String(JSON.stringify(a)).slice(0, 80)}): ${String(e && e.message || e).slice(0, 120)}`); } };
    for (const stage of ['early', 'late']) {
      if (stage === 'late') { ST.fresh(); ST.yard({ w: 30, h: 20 }); ST.allTechs(); ST.put('chest', 2, 2); ST.put('assembler', 6, 2); ST.put('rocket-silo', 12, 6, 0, { parts: 100 }); G.player.x = ST.X0 + 4; G.player.y = ST.Y0 + 6; Object.assign(G.inv, { 'iron-plate': 200, coal: 50, belt: 50, chest: 5, 'signal-wire': 10 }); ST.meet(0); }
      for (const t of K.tools) {
        if (t.name === 'kardashev_batch') continue;
        for (const a of junk) await call(t, a);
        const props = (t.inputSchema && t.inputSchema.properties) || {}, keys = Object.keys(props);
        // each field in turn takes its wrong values while the others hold something plausible
        const base = {}; for (const k of keys) { const ty = props[k].type; base[k] = /^(x|x0|x1)$/.test(k) ? Math.round(G.player.x) + 2 : /^(y|y0|y1)$/.test(k) ? Math.round(G.player.y) : ty === 'number' || ty === 'integer' ? 1 : ty === 'boolean' ? true : ty === 'array' ? [] : ty === 'object' ? {} : (props[k].enum || ['iron-plate'])[0]; }
        for (const k of keys) for (const v of forProp(k, props[k])) await call(t, { ...base, [k]: v });
        if (G.lost) { G.lost = null; }
      }
      const batch = K.tools.find(t => t.name === 'kardashev_batch');
      for (const a of [undefined, {}, { steps: 'x' }, { steps: [null, 5, {}, { tool: 'nope' }, { tool: 'kardashev_batch', input: { steps: [] } }, { tool: 'kardashev_state' }, { tool: 'kardashev_place', input: null }] }, { steps: Array.from({ length: 500 }, () => ({ tool: 'kardashev_state' })) }]) await call(batch, a);
    }
    const neg = Object.keys(G.inv).filter(k => !(G.inv[k] >= 0));
    return [!threw.length && !odd.length && !neg.length && calls > 1500, threw.length || odd.length ? `${threw.length} threw, ${odd.length} gave no answer: ${threw.concat(odd).slice(0, 30).join(' | ')}` : `${calls} calls across ${K.tools.length} tools, early and late: every one answered, none threw, pockets hold nothing negative`];
  } },
  // every tool that takes a tile, pointed at every kind of building in the game
  { name: 'every-tool-on-every-building', async run() {
    ST.yard({ w: 70, h: 60 }); ST.allTechs(); const K = KARDASHEV, types = Object.keys(BUILD).filter(t => !['wagon', 'train'].includes(BUILD[t].kind)); let col = 0, row = 0, tall = 0; const placed = [];
    for (const t of types) { const b = BUILD[t], w = b.w || 1, h = b.h || 1; if (col + w > 66) { col = 0; row += tall + 1; tall = 0; } if (ST.P.canPlace(t, ST.X0 + col, ST.Y0 + row, 0)) placed.push(ST.put(t, col, row)); col += w + 1; tall = Math.max(tall, h); }
    Object.assign(G.inv, { 'iron-plate': 500, coal: 200, 'signal-wire': 50, 'solid-fuel': 50 });
    const tools = K.tools.filter(t => t.inputSchema && t.inputSchema.properties && t.inputSchema.properties.x && t.inputSchema.properties.y && !/place|walk|plan_row|blueprint|launch|seed/.test(t.name)).sort((p, q) => /pick_up/.test(p.name) - /pick_up/.test(q.name));
    let calls = 0; const threw = [];
    for (const e of placed) { if (!ST.P.ents.has(e.id)) continue; G.player.x = e.x - 1.5; G.player.y = e.y + 0.5;
      for (const t of tools) { if (!ST.P.ents.has(e.id)) break; calls++; try { const r = await t.run({ x: e.x, y: e.y, item: 'iron-plate', count: 1 }); JSON.stringify(r); } catch (err) { threw.push(`${t.name} on ${e.type}: ${String(err && err.message || err).slice(0, 100)}`); } if (G.lost) G.lost = null; } }
    return [placed.length > 70 && !threw.length, threw.length ? `${threw.length} of ${calls} calls threw: ${threw.slice(0, 5).join(' | ')}` : `${tools.length} tile tools on ${placed.length} kinds of building, ${calls} calls: none threw`];
  } },
  // what the reading tools say is what the game holds
  { name: 'reading-tools-tell-the-truth', async run() {
    ST.yard(); const K = KARDASHEV, T = n => K.tools.find(t => t.name === 'kardashev_' + n); ST.techs('automation'); const c = ST.put('chest', 2, 2, 0, { inv: { coal: 9 } }), a = ST.put('assembler', 5, 2, 0, { recipe: 'iron-gear', inv: { 'iron-plate': 10 } }); ST.power(a); G.player.x = ST.X0 + 3.5; G.player.y = ST.Y0 + 5.5; G.inv = { 'iron-plate': 12, coal: 3 };
    const st = await T('state').run({}), ins = await T('inspect').run({ x: c.x, y: c.y }), ins2 = await T('inspect').run({ x: a.x + 1, y: a.y + 1 }), look = await T('look').run({ radius: 6 }), rec = await T('recipes').run({}), info = await T('item_info').run({ item: 'assembler' });
    const s = JSON.stringify, okState = st.inventory && st.inventory['iron-plate'] === 12 && st.inventory.coal === 3, okIns = /chest/.test(s(ins)) && /9/.test(s(ins)) && /assembler/.test(s(ins2)) && /iron-gear|Iron gear/i.test(s(ins2)), okLook = /chest/.test(s(look)) && /assembler/.test(s(look)), okRec = /iron-gear/.test(s(rec)), okInfo = /3/.test(s(info));
    return [okState && okIns && okLook && okRec && okInfo, `state has the pockets (${okState}); inspect names the chest with 9 coal and the assembler with its recipe (${okIns}); look lists both (${okLook}); recipes has the gear (${okRec}); item info gives the assembler's size (${okInfo})`];
  } },
  // a few minutes of play through the tools alone: mine, craft, build, feed, collect
  { name: 'play-through-the-tools', async run() {
    const K = KARDASHEV, T = (n, a) => K.tools.find(t => t.name === 'kardashev_' + n).run(a || {}); const log = [];
    const P = G.planet; G.inv = { 'stone-furnace': 1, coal: 10, 'iron-ore': 10 }; let spot; for (let y = Math.round(G.player.y) - 5; y < G.player.y + 5 && !spot; y++) for (let x = Math.round(G.player.x) + 2; x < G.player.x + 5; x++) if (P.canPlace('stone-furnace', x, y, 0)) { spot = [x, y]; break; }
    const p = await T('place', { item: 'stone-furnace', x: spot[0], y: spot[1] }); log.push('place ' + (p.ok !== false));
    const f1 = await T('insert', { x: spot[0], y: spot[1], item: 'coal', count: 5 }), f2 = await T('insert', { x: spot[0], y: spot[1], item: 'iron-ore', count: 10 }); log.push('insert ' + (f1.ok !== false && f2.ok !== false));
    const t0 = G.time; ST.run(45); const tk = await T('take', { x: spot[0], y: spot[1] }); log.push('take ' + (tk.ok !== false));
    const plates = G.inv['iron-plate'] || 0; const cr = await T('craft', { recipe: 'iron-gear', count: 2 }); ST.run(10); const gears = G.inv['iron-gear'] || 0;
    const pu = await T('pick_up', { x: spot[0], y: spot[1] }); const back = G.inv['stone-furnace'] || 0;
    return [p.ok !== false && plates === 10 && gears === 2 && back === 1 && cr.ok !== false && pu.ok !== false, `placed a furnace, fed it by hand, took ${plates} plates of 10, crafted ${gears} gears of 2, picked the furnace back up (${back}); ${log.join(', ')}`];
  } },
  // a tool whose system is not open yet runs nothing and says what opens it; once open it runs
  { name: 'locked-tools-say-why', async run() {
    const K = KARDASHEV, locked = [], silent = [];
    for (const t of K.tools) { const why = K.toolLock && K.toolLock(t.name); if (!why) continue; locked.push(t.name); const r = await t.run({}); if (!(r && r.ok === false && /not open yet/.test(JSON.stringify(r)))) silent.push(t.name); }
    ST.allTechs(); ST.run(1); const still = K.tools.filter(t => K.toolLock && K.toolLock(t.name) && /research/.test(K.toolLock(t.name))).map(t => t.name);
    return [locked.length >= 10 && !silent.length && !still.length, `${locked.length} tools are locked at the start and each says what opens it${silent.length ? ' EXCEPT ' + silent.join() : ''}; with all research done none is still locked behind research${still.length ? ' EXCEPT ' + still.join() : ''}`];
  } },
];
