// The Kardashev: the signal wire network. Signal wires join buildings into
// networks; every network carries a set of numbers (one per item or letter
// signal). Chests, belts and stations send what they hold; dial boxes send
// fixed numbers; comparators and reckoners read one end and write the other
// (a tick later). Inserters, belts, stations and lamps switch on a condition.
'use strict';

const WIRE_REACH = 12;
const WIREABLE = new Set(['chest', 'belt', 'inserter', 'stop', 'lamp', 'dial', 'combi', 'pole']);
const LETTERS = ['sig-a', 'sig-b', 'sig-c', 'sig-t'];
const COND_OPS = ['>', '<', '=', '≥', '≤', '≠'];
const CALC_OPS = ['+', '−', '×', '÷', '%'];

function wiresOn(P) { const w = curWorldIdOf(P); return (G.cwires || []).filter(c => c.w === w && c.z === P.z); }
function wiresOf(e) { return (G.cwires || []).filter(c => (c.a === e.id || c.b === e.id) && c.z === e.z); }
function wireCount(e) { return wiresOf(e).length; }
// a comparator or reckoner is two tiles long: the back tile reads (port 0), the front tile writes (port 1)
function combiEnds(e) {
  const [dx, dy] = DIRS[e.dir], front = { x: e.x + (dx > 0 ? 1 : 0), y: e.y + (dy > 0 ? 1 : 0) };
  const back = { x: e.x + (e.w - 1) - (front.x - e.x), y: e.y + (e.h - 1) - (front.y - e.y) };
  return { back, front };
}
function portAt(e, x, y) { if (e.k !== 'combi') return 0; const { front } = combiEnds(e); return front.x === x && front.y === y ? 1 : 0; }
function wirePoint(e, port) {
  if (e.k === 'combi') { const { back, front } = combiEnds(e), p = port ? front : back; return { x: p.x + 0.5, y: p.y + 0.5 }; }
  return { x: e.x + e.w / 2, y: e.y + e.h / 2 };
}
function wireLen(a, ap, b, bp) { const p = wirePoint(a, ap), q = wirePoint(b, bp); return Math.hypot(p.x - q.x, p.y - q.y); }
function findWire(a, ap, b, bp) { return (G.cwires || []).find(c => c.z === a.z && ((c.a === a.id && c.ap === ap && c.b === b.id && c.bp === bp) || (c.b === a.id && c.bp === ap && c.a === b.id && c.ap === bp))); }
// join two ends with a wire, or cut the wire if they are already joined. free: no wire item needed (demo, agents with cheats off still pay)
function wireToggle(P, a, ap, b, bp, free) {
  if (!a || !b || !WIREABLE.has(a.k) || !WIREABLE.has(b.k)) return { ok: false, error: 'signal wires join chests, belts, inserters, stations, lamps, dial boxes, comparators, reckoners and poles' };
  if (a === b && ap === bp) return { ok: false, error: 'pick a second building' };
  const old = findWire(a, ap, b, bp);
  if (old) { G.cwires.splice(G.cwires.indexOf(old), 1); if (!free) invAdd(G.inv, 'signal-wire', 1); P.cnet = null; return { ok: true, cut: true }; }
  if (wireLen(a, ap, b, bp) > WIRE_REACH) return { ok: false, error: `too far: a wire reaches ${WIRE_REACH} tiles (poles pass signals along)` };
  if (!free && !invTake(G.inv, 'signal-wire', 1)) return { ok: false, error: 'no signal wire: craft some first' };
  (G.cwires || (G.cwires = [])).push({ w: curWorldIdOf(P), z: P.z, a: a.id, ap, b: b.id, bp });
  P.cnet = null;
  return { ok: true, cut: false };
}
// a building is gone: its wires go with it
function wiresDropEnt(e) {
  if (!G.cwires || !G.cwires.length) return;
  const n = G.cwires.length; G.cwires = G.cwires.filter(c => !(c.z === e.z && (c.a === e.id || c.b === e.id)));
  if (G.cwires.length !== n) for (const w of G.worlds || []) for (const L of w.layers) L.cnet = null;
}

// networks on one layer: union the wire ends
function circuitNets(P) {
  if (P.cnet) return P.cnet;
  const par = new Map(), f = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  const add = k => { if (!par.has(k)) par.set(k, k); };
  for (const c of wiresOn(P)) {
    if (!P.ents.has(c.a) || !P.ents.has(c.b)) continue;
    const a = c.a + ':' + c.ap, b = c.b + ':' + c.bp; add(a); add(b);
    const ra = f(a), rb = f(b); if (ra !== rb) par.set(ra, rb);
  }
  const node = new Map(), ids = new Map(); let n = 0;
  for (const k of par.keys()) { const r = f(k); if (!ids.has(r)) ids.set(r, n++); node.set(k, ids.get(r)); }
  const ctl = [];
  for (const e of P.ents.values()) if (e.k === 'lamp' || e.k === 'combi' || e.k === 'dial' || e.k === 'stop' || ((e.k === 'inserter' || e.k === 'belt') && (e.cond || node.has(e.id + ':0')))) ctl.push(e);
  return (P.cnet = { node, n, ctl, sig: [] });
}
const NO_SIG = Object.freeze({});
// the numbers on the network an end of e is wired to (empty if it is not wired)
function netSignals(P, e, port = 0) { const CN = circuitNets(P), i = CN.node.get(e.id + ':' + port); return i === undefined ? NO_SIG : CN.sig[i] || NO_SIG; }
function isWired(P, e, port = 0) { return circuitNets(P).node.has(e.id + ':' + port); }
function trainAtStop(P, e) { const all = stopsOf(P), i = all.indexOf(e); return trainsOn(P).find(t => t.state === 'stopped' && t.stop === i) || null; }
function addTo(s, k, n) { if (n) s[k] = (s[k] || 0) + n; }

function evalCond(sig, c) {
  if (!c || !c.a) return true;
  const A = sig[c.a] || 0, B = c.bs ? sig[c.bs] || 0 : c.b || 0;
  switch (c.op) { case '<': return A < B; case '=': return A === B; case '≥': return A >= B; case '≤': return A <= B; case '≠': return A !== B; default: return A > B; }
}
function calcValue(sig, c) {
  if (!c || !c.a) return 0;
  const A = sig[c.a] || 0, B = c.bs ? sig[c.bs] || 0 : c.b || 0;
  switch (c.op) { case '−': return A - B; case '×': return A * B; case '÷': return B ? Math.trunc(A / B) : 0; case '%': return B ? A % B : 0; default: return A + B; }
}

function tickCircuits(P) {
  const CN = circuitNets(P);
  if (!CN.ctl.length && !CN.n) return;
  // 1. what every network carries this tick
  const sig = Array.from({ length: CN.n }, () => ({}));
  for (const [k, net] of CN.node) {
    const i = k.indexOf(':'), e = P.ents.get(+k.slice(0, i)), port = +k.slice(i + 1); if (!e) continue;
    const s = sig[net];
    if (e.k === 'chest') { for (const it in e.inv) addTo(s, it, e.inv[it]); }
    else if (e.k === 'belt') { for (const it of e.items) addTo(s, it.item, 1); }
    else if (e.k === 'stop') { const t = trainAtStop(P, e); if (t) { addTo(s, 'sig-t', 1); for (const inv of t.invs) for (const it in inv) addTo(s, it, inv[it]); } }
    else if (e.k === 'dial') { if (e.dialOn !== false) for (const d of e.dial || []) { if (d && d.s) addTo(s, d.s, d.n | 0); } }
    else if (e.k === 'combi') { if (port === 1 && e.cout) for (const it in e.cout) addTo(s, it, e.cout[it]); }
  }
  CN.sig = sig;
  // 2. everything that listens
  for (const e of CN.ctl) {
    const net = CN.node.get(e.id + ':0'), s = net === undefined ? NO_SIG : sig[net];
    switch (e.k) {
      case 'inserter': case 'belt': e.on = e.cond ? evalCond(s, e.cond) : true; e.halt = e.k === 'belt' && !e.on; break;
      case 'lamp': e.lit = e.cond && e.cond.a ? evalCond(s, e.cond) : Object.values(s).some(v => v > 0); e.status = e.lit ? 'lit' : 'dark'; break;
      case 'stop': {
        if (!e.cond || !e.cond.a) { e.closed = false; e.holdTrain = undefined; break; }
        const on = evalCond(s, e.cond);
        if (e.condMode === 'leave') { e.closed = false; e.holdTrain = on ? 'go' : 'hold'; } else { e.closed = !on; e.holdTrain = undefined; }
        break;
      }
      case 'dial': e.status = e.dialOn === false ? 'off' : 'on'; break;
      case 'combi': {
        // the result shows on the front end next tick
        const out = {};
        if (BUILD[e.type].mode === 'cmp') { if (e.cond && e.cond.a && evalCond(s, e.cond) && e.sigOut) out[e.sigOut] = e.outCount ? (s[e.sigOut] || 0) : 1; }
        else if (e.calc && e.calc.a && e.calc.out) { const v = calcValue(s, e.calc); if (v) out[e.calc.out] = v; }
        e.cout = out; e.status = Object.keys(out).length ? 'sending' : 'quiet';
        break;
      }
    }
  }
}
// short text for a condition, for windows and agents
const sigName = k => (ITEMS[k] && ITEMS[k].name) || k;
function condText(c) { if (!c || !c.a) return "always"; return `${sigName(c.a)} ${c.op || ">"} ${c.bs ? sigName(c.bs) : c.b || 0}`; }
function sigList(s) { return Object.keys(s).filter(k => s[k]).sort((a, b) => Math.abs(s[b]) - Math.abs(s[a])); }
