// ============================================================
// Far worlds. A world around another star runs in full only while it
// matters: while you stand on it, fly to or from it, or fight on it, or a
// storm is still blowing there. The rest of the time it sleeps and runs as a
// summary: per second, what it made, ate, researched and launched in its
// last two minutes awake (its books). A sleeping world keeps that up until
// the first thing it eats from its chests runs out. When you come back, what
// it made is waiting in its hub and what it ate has left its chests.
//
// A sleeping world costs a few additions a second, so a galaxy of bases
// costs about the same as the one you are looking at. Worlds in the home
// system (planets, platforms, the Hearth's ring) always run in full.
// ============================================================
'use strict';

const SLEEP = { bucket: 10, keep: 12, settle: 30 };
const NOPOW = { total: 0, cap: 0, dem: 0 };

// a world around another star (or that star's ring); never the home system
function sleepable(w) {
  if (w.plat || w.gone) return false;
  const s = STAR_REG[w.id.replace(/^ring-/, '')];
  return !!s && !s.home;
}
// the books: 10-second buckets of what the world's machines made (p), used (c), researched (r) and launched (L)
function ledAdd(w, side, k, n) {
  const L = w.led; if (!L || !(n > 0)) return;
  const b = L.b[L.b.length - 1], m = b[side] || (b[side] = {});
  m[k] = (m[k] || 0) + n;
}
function ledRoll(w) {
  const L = w.led;
  if (G.time - L.t >= SLEEP.bucket) { L.t = G.time; L.b.push({}); if (L.b.length > SLEEP.keep) L.b.shift(); }
}
// why a world has to run in full right now, or '' if it may sleep
function mustWake(w) {
  if (w.id === G.player.w) return 'here';
  const f = G.flight; if (f && (f.dest === w.id || f.from === w.id)) return 'flight';
  if (G.units && G.units.some(u => !u.dead && u.w === w.id)) return 'battle';
  const r = G.rivals && G.rivals[w.id]; if (r && r.state === 'war') return 'war';
  if (stormActive(w)) return 'storm';
  return '';
}
// once a tick, before the worlds run
function tickSleep() {
  for (const w of G.worlds) {
    if (!sleepable(w)) continue;
    const why = mustWake(w);
    if (w.sleep) { if (why) wakeWorld(w, why); continue; }
    if (!w.led) { w.led = { t: G.time, b: [{}] }; w.awake = G.time; }
    if (w.awake === undefined) w.awake = G.time;
    ledRoll(w);
    if (!why && G.time - w.awake >= SLEEP.settle) fallAsleep(w);
  }
}
function fallAsleep(w) {
  const L = w.led, secs = Math.max(SLEEP.bucket, (L.b.length - 1) * SLEEP.bucket + (G.time - L.t));
  const sum = { p: {}, c: {}, r: {}, L: {} };
  for (const b of L.b) for (const side in b) for (const k in b[side]) sum[side][k] = (sum[side][k] || 0) + b[side][k];
  // net rates; fluids are piped and pumped on the spot, so they look after themselves
  const make = {}, use = {};
  for (const k of new Set([...Object.keys(sum.p), ...Object.keys(sum.c)])) {
    if (k.startsWith('fl-')) continue;
    const net = ((sum.p[k] || 0) - (sum.c[k] || 0)) / secs;
    if (net > 1e-6) make[k] = net; else if (net < -1e-6) use[k] = -net;
  }
  // how long it can keep that up: what its chests, hub and machines hold of everything it eats
  const stock = {}; for (const k in use) stock[k] = 0;
  let farms = 0, over = 0;
  for (const P of w.layers) for (const e of P.ents.values()) {
    for (const inv of [e.inv, e.store]) if (inv) for (const k in use) stock[k] += inv[k] || 0;
    if (e.k === 'compute' && e.working) farms++; else if (e.k === 'oversight' && e.working) over++;
  }
  let until = Infinity, short = null;
  for (const k in use) { const t = stock[k] / use[k]; if (t < until) { until = t; short = k; } }
  let res = 0; for (const k in sum.r) res += sum.r[k];
  const launch = {}; for (const k in sum.L) if (payloadKind(k) === 'orbit' && k !== 'survey-satellite') launch[k] = sum.L[k] / secs;
  w.sleep = { t: G.time, secs: Math.round(secs), make, use, short, until: until === Infinity ? null : G.time + until, res: res / secs, packs: Object.keys(sum.c), launch,
    pow: w.pow || NOPOW, farms, over, got: {}, spent: {}, racc: 0, lacc: {} };
}
// a sleeping world, once a tick: power as it was, and once a second its books
function sleepWorld(w) {
  const S = w.sleep;
  if (((G.time * 60) | 0) % 60 === 0) sleepSecond(w, S);
  return S.pow || NOPOW;
}
function sleepSecond(w, S) {
  const dt = S.until === null ? 1 : Math.max(0, Math.min(1, S.until - G.time));
  if (dt <= 0) { S.starved = true; return; }
  for (const k in S.make) { const v = S.make[k] * dt; S.got[k] = (S.got[k] || 0) + v; flowMade(k, v, w.id); }
  for (const k in S.use) { const v = S.use[k] * dt; S.spent[k] = (S.spent[k] || 0) + v; flowUsed(k, v, w.id); }
  // research, while the labs there are fed the packs the current research needs
  const tc = G.tech.cur && TECH[G.tech.cur];
  if (S.res > 0 && tc && Object.keys(tc.cost).every(k => S.packs.includes(k))) {
    S.racc += S.res * dt;
    while (S.racc >= 1 && G.tech.cur) { S.racc -= 1; researchUnit(G.tech.cur); }
  }
  // automatic launches to orbit: collectors for its star's sphere, megaproject segments
  for (const k in S.launch) {
    S.lacc[k] = (S.lacc[k] || 0) + S.launch[k] * dt;
    while (S.lacc[k] >= 1) { S.lacc[k] -= 1; farLaunch(w, k); }
  }
}
function farLaunch(w, payload) {
  G.liftoffs.push({ w: w.id, x: 0, y: 0, t: 0, payload, silo: null, far: true });
  bump(G.stats, 'launches');
  const step = LAUNCH_STEPS.find(s => s.n === launches()); if (step) G.events.push({ type: 'milestone-launch', step });
}
function hubOf(w) {
  const P = w.layers[0], L = w.land, e = L && P.entAt(L.x + 1, L.y + 1);
  if (e && e.k === 'hub') return e;
  for (const q of P.ents.values()) if (q.k === 'hub') return q;
  for (const q of P.ents.values()) if (q.type === 'iron-chest' || q.type === 'chest') return q;
  return null;
}
function wakeWorld(w, why) {
  const S = w.sleep; w.sleep = null; w.awake = G.time; w.led = { t: G.time, b: [{}] };
  if (!S) return;
  // what it made waits in the hub; what it ate comes out of its chests
  const hub = hubOf(w), got = [];
  for (const k in S.got) { const n = Math.floor(S.got[k]); if (n > 0 && hub && ITEMS[k]) { invAdd(hub.inv, k, n); got.push([k, n]); } }
  for (const k in S.spent) {
    let n = Math.floor(S.spent[k]);
    for (const P of w.layers) for (const e of P.ents.values()) for (const inv of [e.inv, e.store]) {
      if (n <= 0 || !inv || !(inv[k] > 0)) continue;
      const t = Math.min(n, inv[k]); inv[k] -= t; if (!inv[k]) delete inv[k]; n -= t;
    }
  }
  if (why === 'here' || why === 'flight') G.events.push({ type: 'farwake', id: w.id, secs: Math.round(G.time - S.t), got: got.sort((a, b) => b[1] - a[1]).slice(0, 4), short: S.starved ? S.short : null });
}
// for the panels and agents: what a far world does while nobody watches
function farSummary(w) {
  const S = w.sleep;
  if (!sleepable(w)) return null;
  if (!S) return { asleep: false, why: mustWake(w) || 'just visited' };
  const per = m => Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [k, +(v * 60).toFixed(1)]));
  return { asleep: true, since: Math.round(G.time - S.t), madePerMinute: per(S.make), usedPerMinute: per(S.use), researchPerMinute: +(S.res * 60).toFixed(2),
    launchesPerMinute: Object.fromEntries(Object.entries(S.launch).map(([k, v]) => [k, +(v * 60).toFixed(2)])), runsOutOf: S.short, stopped: !!S.starved,
    secondsLeft: S.until === null ? null : Math.max(0, Math.round(S.until - G.time)) };
}
