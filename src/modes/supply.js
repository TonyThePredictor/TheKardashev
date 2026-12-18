// ============================================================
// Supply chains: what feeds each machine, read as a graph (kardashev_supply), and the routes
// you carry by hand (hand routes). A person sees at a glance which machines no belt or inserter
// reaches and walks the same path again and again with an armful of gears; an agent reads lists.
// This gives it the same picture in words: for every machine, each input and where it comes from
// (a belt, an inserter from another machine, a drill, a chest, your hands, nothing), whether the
// chain runs by itself all the way back to the drills, and the hand routes with the time they eat.
// Read only: nothing here changes the simulation, so run logs replay exactly as before.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, { G } = K;
const P_ = () => G.planet;
const nameOf = e => ((ITEMS[e.type] && ITEMS[e.type].name) || e.type).toLowerCase();
const at = e => `${e.type} ${e.x},${e.y}`;
// ---------- hand routes: where what you carry comes from and goes ----------
// HR.events: [t, key, n, sec] for the last hour; HR.meta: key -> { item, src, dsts: Map id -> ent }
// HR.pocket: item -> [{ src, n, sec }] what you took out of buildings, oldest first
let HR = null;
const hrReset = () => { HR = { t: G.time, events: [], meta: new Map(), pocket: {}, fed: new Map() }; };
const hrCheck = () => { if (!HR || G.time < HR.t) hrReset(); HR.t = G.time; while (HR.events.length && HR.events[0][0] < G.time - 3600) HR.events.shift(); };
const desc = e => ({ id: e.id, type: e.type, x: e.x, y: e.y });
function tookFrom(e, took, sec) {
  const total = Object.values(took || {}).reduce((a, b) => a + b, 0); if (!total) return;
  for (const [it, n] of Object.entries(took)) { const l = HR.pocket[it] || (HR.pocket[it] = []); l.push({ src: desc(e), n, sec: sec * n / total }); }
}
function putInto(e, item, n, sec) {
  if (!(n > 0)) return;
  // what is in your pockets beyond what you took out of buildings was crafted, mined or picked up by hand
  const l = HR.pocket[item] || [], have = (G.inv[item] || 0) + n;
  let tracked = l.reduce((a, c) => a + c.n, 0);
  while (tracked > have && l.length) { const d = Math.min(l[0].n, tracked - have); l[0].n -= d; tracked -= d; if (!(l[0].n > 0)) l.shift(); }
  let left = n;
  const credit = (src, k, s) => {
    const key = (src ? src.id : 'hand') + '>' + e.type + ':' + item;
    const m = HR.meta.get(key) || { item, src, dsts: new Map() }; m.dsts.set(e.id, desc(e)); HR.meta.set(key, m);
    HR.events.push([G.time, key, k, s]);
  };
  while (left > 0 && l.length) { const c = l[0], k = Math.min(left, c.n), s = c.sec * k / c.n; c.n -= k; c.sec -= s; left -= k; credit(c.src, k, s + sec * k / n); if (!(c.n > 0)) l.shift(); }
  if (left > 0) credit(null, left, sec * left / n);
  const fk = e.id + ':' + item, f = HR.fed.get(fk) || []; f.push(G.time); while (f.length && f[0] < G.time - 1800) f.shift(); HR.fed.set(fk, f);
}
// an input as supply-graph.js reads it, with how often your hands brought it lately
const feedOf = (Gr, e, item, memo) => { const s = supplyOf(Gr, e, item, memo, 0), h = handCount(e, item); return s.how === 'none' && h ? { ...s, how: 'hand', hand: h } : { ...s, hand: h }; };
function handCount(e, item) { if (!HR) return 0; const f = HR.fed.get(e.id + ':' + item); return f ? f.filter(t => t >= G.time - 1800).length : 0; }
// the hand routes of the last `win` seconds, busiest first
function handRoutes(win = 1800, n = 5) {
  if (!HR) return [];
  hrCheck();
  const sum = new Map();
  for (const [t, key, k, s] of HR.events) if (t >= G.time - win) { const a = sum.get(key) || { n: 0, sec: 0 }; a.n += k; a.sec += s; sum.set(key, a); }
  const P = P_();
  return [...sum.entries()].map(([key, a]) => {
    const m = HR.meta.get(key), dsts = [...m.dsts.values()].filter(d => P.ents.has(d.id)), d0 = dsts[0] || [...m.dsts.values()][0];
    const src = m.src ? `${m.src.type} ${m.src.x},${m.src.y}` : 'your pockets (crafted or mined by hand)';
    const to = dsts.length > 1 ? `${dsts.length} ${d0.type}s (${dsts.slice(0, 3).map(d => d.x + ',' + d.y).join(' ')}${dsts.length > 3 ? ' ...' : ''})` : `${d0.type} ${d0.x},${d0.y}`;
    const apart = m.src && d0 ? Math.round(Math.hypot(m.src.x - d0.x, m.src.y - d0.y)) : null;
    return { item: m.item, from: src, to, items: a.n, handSeconds: Math.round(a.sec), ...(apart !== null ? { tilesApart: apart } : {}) };
  }).filter(r => r.items > 0).sort((a, b) => b.handSeconds - a.handSeconds || b.items - a.items).slice(0, n);
}
const routeLine = r => `${r.item}: ${r.from} -> ${r.to}, ${r.items} items, ${r.handSeconds >= 90 ? Math.round(r.handSeconds / 60) + ' min' : r.handSeconds + ' s'} of hand time${r.tilesApart !== undefined ? `, ${r.tilesApart} tiles apart` : ''}`;

// watch the hand tools (the outermost wrapper: their results already carry handTime)
const HAND = new Set(['kardashev_insert', 'kardashev_feed', 'kardashev_take', 'kardashev_collect']);
for (const t of K.tools) {
  if (!HAND.has(t.name)) continue;
  const run = t.run;
  t.run = async (a, s) => {
    const r = await run(a, s);
    try {
      if (r && r.ok !== false) {
        hrCheck(); const sec = r.handTime || 0, P = P_();
        if (t.name === 'kardashev_insert' && r.inserted) { const e = P.entAt(a.x, a.y); if (e) putInto(e, a.item, r.inserted, sec); }
        else if (t.name === 'kardashev_feed' && r.fed) { const tot = r.fed.reduce((x, f) => x + f.inserted, 0) || 1; for (const f of r.fed) { const e = P.entAt(f.x, f.y); if (e) putInto(e, r.item, f.inserted, sec * f.inserted / tot); } }
        else if (t.name === 'kardashev_take' && r.took) { const e = P.entAt(a.x, a.y); if (e) tookFrom(e, r.took, sec); }
        else if (t.name === 'kardashev_collect' && r.from) { const tot = r.from.length || 1; for (const f of r.from) { const e = P.entAt(f.x, f.y); if (e) tookFrom(e, f.took, sec / tot); } }
      }
    } catch (e) { /* bookkeeping only: never fail a hand move */ }
    return r;
  };
}

// ---------- the view ----------
function inputWords(e, n, s) {
  const it = n.fuel ? `${n.item} (fuel)` : n.item;
  const hand = s.hand ? `, HAND ${s.hand}x in 30 min` : '';
  switch (s.how) {
    case 'drill': return `${it}: drill ${s.from.x},${s.from.y}${s.auto ? '' : ' (drill not self-fed)'}`;
    case 'machine': return s.broken ? `${it}: BROKEN: inserter ${s.via.x},${s.via.y} takes from ${at(s.from)}, but ${s.broken}${hand}` : `${it}: inserter from ${at(s.from)}${s.auto ? '' : ' (not self-fed)'}`;
    case 'belt': return s.broken ? `${it}: BROKEN: inserter ${s.via.x},${s.via.y} takes from a belt where ${s.broken}${hand}` : `${it}: belt from ${s.srcs.slice(0, 2).map(at).join(', ')}${s.srcs.length > 2 ? ' ...' : ''}${s.auto ? '' : ' (not self-fed further up)'}`;
    case 'chest': return `${it}: chest ${s.from.x},${s.from.y}${s.byHand ? ' that only you fill (HAND)' : s.auto ? ' (filled by inserters)' : ' (filled from machines not self-fed)'}${hand}`;
    case 'hand': return `${it}: HAND (${s.hand}x in 30 min)`;
    default: return `${it}: NOTHING brings it`;
  }
}
function outputWords(Gr, e) {
  if (e.k === 'lab' || e.k === 'boiler' || e.k === 'silo' || e.k === 'mpump') return null;
  const outs = (Gr.outOf.get(e) || []);
  if (!outs.length) return e.k === 'drill' ? 'out: drops on nothing (no belt, chest or furnace in front)' : 'out: HAND (no inserter takes it)';
  const words = outs.slice(0, 3).map(o => {
    const t = o.to;
    if (t.k === 'belt' || t.k === 'splitter') {
      const users = new Set(); for (const b of supplyLine(Gr, t, 'down')) for (const x of Gr.outOf.get(b) || []) if (x.to.k !== 'belt' && x.to.k !== 'splitter') users.add(x.to);
      return users.size ? `belt to ${[...users].slice(0, 3).map(at).join(', ')}${users.size > 3 ? ` +${users.size - 3}` : ''}` : 'a belt nobody takes from (it fills up)';
    }
    return t.k === 'chest' ? `chest ${t.x},${t.y}` : at(t);
  });
  return 'out: ' + words.join('; ');
}

const API = K.api;
API.supply = ({ x, y, radius = 0, all = false } = {}) => {
  if (!G.tech) return { ok: false, error: 'no game yet' };
  hrCheck();
  const P = P_(), Gr = supplyGraph(P), memo = new Map();
  const near = e => !(radius > 0) || Math.hypot(e.x - (x ?? G.player.x), e.y - (y ?? G.player.y)) <= radius;
  if (x !== undefined && y !== undefined && !(radius > 0)) {
    const e = P.entAt(x, y); if (!e || !SUPPLY_MACHINES.has(e.k)) return { ok: false, error: `no machine at ${x},${y}: give a furnace, assembler, lab, drill, boiler or chemical machine (or radius to see an area)` };
    const ns = supplyNeeds(e, Gr), auto = supplyRooted(Gr, e, memo);
    return { ok: true, machine: `${nameOf(e)} ${e.x},${e.y}${supplyMakes(e) ? ' makes ' + supplyMakes(e) : ''}`, runsByItself: auto, inputs: ns.map(n => n.item ? inputWords(e, n, feedOf(Gr, e, n.item, memo)) : n.note), output: outputWords(Gr, e), ...(auto ? {} : { chainBreaks: supplyGaps(Gr, e, memo).slice(0, 6).map(gapLine) }) };
  }
  const ms = Gr.ents.filter(e => SUPPLY_MACHINES.has(e.k) && e.k !== 'mpump' && near(e) && !(e.k === 'drill' && !Gr.outOf.get(e)));
  const rows = [];
  let auto = 0, partly = 0, hand = 0;
  for (const e of ms) {
    const ns = supplyNeeds(e, Gr).filter(n => n.item), sup = ns.map(n => feedOf(Gr, e, n.item, memo)), ok = supplyRooted(Gr, e, memo);
    const gaps = sup.filter(s => !s.auto).length;
    if (ok) auto++; else if (gaps < ns.length) partly++; else hand++;
    if (all || !ok) rows.push({ e, ok, line: `${at(e)}${supplyMakes(e) ? ' -> ' + supplyMakes(e) : ''}${ok ? ' self-fed' : ''}: ` + ns.map((n, i) => inputWords(e, n, sup[i])).join('; ') + (() => { const o = outputWords(Gr, e); return o ? '; ' + o : ''; })() });
  }
  // the hungriest first: hand-fed labs and assemblers before drills
  const rank = r => (r.ok ? 3 : 0) + (r.e.k === 'lab' ? 0 : r.e.k === 'assembler' || r.e.k === 'chem' ? 1 : 2);
  rows.sort((a, b) => rank(a) - rank(b));
  const routes = handRoutes(1800, 5), LIM = all ? 60 : 15;
  return { ok: true,
    summary: `${ms.length} machines${radius > 0 ? ` within ${radius} tiles` : ' on this layer'}: ${auto} self-fed all the way back to the drills, ${partly} partly, ${hand} need you for every input`,
    ...(routes.length ? { handRoutes: routes.map(routeLine) } : {}),
    machines: rows.slice(0, LIM).map(r => r.line), ...(rows.length > LIM ? { more: `${rows.length - LIM} more: give x, y and radius to look at an area` } : {}),
    how: 'Each input says what brings it: a drill, an inserter from another machine, a belt (and what puts the item on it), a chest, HAND (only you) or NOTHING. Self-fed: every input comes by belt, inserter or drill from buildings that are self-fed too, back to the drills (fuel included). handRoutes: what you carried by hand in the last 30 minutes, from where to where.' };
};
K.handRoutes = handRoutes; K.handRouteLine = routeLine;
K.supplyCounts = () => { const P = P_(), Gr = supplyGraph(P), memo = new Map(); let n = 0, a = 0; for (const e of Gr.ents) if (SUPPLY_MACHINES.has(e.k) && e.k !== 'drill' && e.k !== 'mpump') { n++; if (supplyRooted(Gr, e, memo)) a++; } return { machines: n, runByThemselves: a }; };

K.tools.push({ name: 'kardashev_supply', description: 'Your factory as a supply graph: for each machine on this layer (furnaces, assemblers, labs, chemical machines, boilers, drills), every input and what brings it (a drill, an inserter from another machine, a belt and what puts the item on it, a chest, your hands, or nothing), where its output goes, and whether it runs by itself all the way back to the drills. Lists the machines that do not first; all: true lists every one. x, y alone: one machine. x, y, radius: an area. Also your hand routes of the last 30 minutes (what you carried from where to where, and the hand time it cost). Free of game time.',
  inputSchema: { type: 'object', properties: { x: { type: 'integer' }, y: { type: 'integer' }, radius: { type: 'integer', minimum: 1, maximum: 60, description: 'optional: only machines within this many tiles of x,y (or of you)' }, all: { type: 'boolean', default: false, description: 'optional: list machines that run by themselves too' } } },
  annotations: { readOnlyHint: true }, run: a => API.supply(a || {}) });
}
