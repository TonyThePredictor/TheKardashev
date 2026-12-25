// The Kardashev: fluids. Pipes, pipe tunnels and tanks join into networks; each
// network holds one fluid. Machines touching a network draw from it or fill it.
'use strict';

const FLUIDS = {
  water:   { name: 'Water',     col: '#3f8fd6' },
  steam:   { name: 'Steam',     col: '#d9dde2' },
  crude:   { name: 'Crude oil', col: '#2a2320' },
  tar:     { name: 'Tar',       col: '#6b3d1e' },
  naphtha: { name: 'Naphtha',   col: '#d9a62e' },
  gas:     { name: 'Fuel gas',  col: '#8e6fb0' },
  acid:    { name: 'Acid',      col: '#b8d443' },
  lube:    { name: 'Lubricant', col: '#4fa66a' },
  deuterium: { name: 'Deuterium', col: '#7fd6e8' },
};
const PIPE_CAP = 100;

function isFluidMember(e) { return e && (e.k === 'pipe' || e.k === 'tank'); }
function isFluidMachine(e) { return e && !!BUILD[e.type].fluid; }

Planet.prototype.rebuildFluids = function (ents) {
  // hand each old network's fluid back to its members so nothing is lost when the shape changes
  syncFluidMembers(this);
  const members = ents.filter(isFluidMember), nets = [];
  for (const m of members) m.fnet = null;
  // pipe tunnels pair like belt tunnels, up to 10 tiles apart
  const tun = members.filter(m => BUILD[m.type].tunnel);
  for (const t of tun) { t.mate = null; t.tin = undefined; }
  tun.sort((a, b) => (a.x * DIRS[a.dir][0] + a.y * DIRS[a.dir][1]) - (b.x * DIRS[b.dir][0] + b.y * DIRS[b.dir][1]));
  for (const t of tun) {
    if (t.mate) continue;
    const [dx, dy] = DIRS[t.dir];
    for (let k = 1; k <= BUILD[t.type].tunnel; k++) { const o = this.entAt(t.x + dx * k, t.y + dy * k); if (o && o.k === 'pipe' && BUILD[o.type].tunnel && o.dir === t.dir) { if (!o.mate) { t.mate = o; o.mate = t; t.tin = true; o.tin = false; } break; } }
  }
  if (G.play) for (const t of tun) if (t.mate) t.end = t.dir * 2 + (t.tin ? 0 : 1); // which end it is, kept for when its partner is lost
  const nb = m => {
    const r = [];
    for (const [x, y] of edgeTiles(m)) { const o = this.entAt(x, y); if (isFluidMember(o) && pipeJoins(m, o)) r.push(o); }
    if (m.mate) r.push(m.mate);
    return r;
  };
  for (const s of members) {
    if (s.fnet) continue;
    const n = { id: nets.length, fluid: null, amt: 0, cap: 0, members: [], machines: [] };
    const q = [s]; s.fnet = n;
    while (q.length) { const m = q.pop(); n.members.push(m); for (const o of nb(m)) if (!o.fnet) { o.fnet = n; q.push(o); } }
    if (G.play) { // people's games: when two fluids meet, the pipe keeps the one there is most of
      const has = {}; for (const m of n.members) if (m.ffl) has[m.ffl] = (has[m.ffl] || 0) + (m.famt || 0);
      for (const f in has) if (!n.fluid || has[f] > has[n.fluid]) n.fluid = f;
    }
    for (const m of n.members) { n.cap += memberCap(m); if (m.ffl) { if (!n.fluid) n.fluid = m.ffl; if (m.ffl === n.fluid) n.amt += m.famt || 0; } }
    n.amt = Math.min(n.amt, n.cap);
    nets.push(n);
  }
  // machines see the networks they touch
  for (const e of ents) if (isFluidMachine(e)) {
    e.fnets = [];
    for (const [x, y] of edgeTiles(e)) { const o = this.entAt(x, y); if (isFluidMember(o) && pipeJoins(e, o) && !e.fnets.includes(o.fnet)) { e.fnets.push(o.fnet); o.fnet.machines.push(e); } }
  }
  this.fnets = nets;
};
function syncFluidMembers(P) { for (const n of P.fnets || []) { const each = n.cap ? n.amt / n.cap : 0; for (const m of n.members) { m.ffl = n.fluid; m.famt = each * memberCap(m); } } }
function memberCap(m) { return BUILD[m.type].fcap || PIPE_CAP; }
// a pipe tunnel only joins along its own axis
function pipeJoins(a, b) {
  for (const [p, o] of [[a, b], [b, a]]) if (p.k === 'pipe' && BUILD[p.type].tunnel) {
    const dx = Math.sign((o.x + o.w / 2) - (p.x + 0.5)), dy = Math.sign((o.y + o.h / 2) - (p.y + 0.5));
    const [ax, ay] = DIRS[p.dir]; if (!(ax && dx === -ax && !dy) && !(ay && dy === -ay && !dx) && !(ax && dx === ax && !dy) && !(ay && dy === ay && !dx)) return false;
    // the way in takes from behind, the way out gives in front
    if (p.tin && !(dx === -ax && dy === -ay)) return false;
    if (p.tin === false && !(dx === ax && dy === ay)) return false;
    // people's games: a tunnel whose partner broke stays shut underground, so two fluids do not run together
    if (G.play && p.tin === undefined && p.end !== undefined && p.end >> 1 === p.dir && !(p.end & 1) !== (dx === -ax && dy === -ay)) return false;
  }
  return true;
}
// tiles just outside an entity's edges (no corners)
function edgeTiles(e) {
  const r = [];
  for (let i = 0; i < e.w; i++) { r.push([e.x + i, e.y - 1]); r.push([e.x + i, e.y + e.h]); }
  for (let j = 0; j < e.h; j++) { r.push([e.x - 1, e.y + j]); r.push([e.x + e.w, e.y + j]); }
  return r;
}

// ---- what machines do with the networks they touch ----
function fluidAvail(e, f) { let s = 0; for (const n of e.fnets || []) if (n.fluid === f) s += n.amt; return s; }
function fluidTake(e, f, want) {
  let got = 0;
  for (const n of e.fnets || []) if (n.fluid === f && n.amt > 0) { const g = Math.min(n.amt, want - got); n.amt -= g; got += g; if (got >= want) break; }
  return got;
}
// outputs go into a network already holding that fluid, else an empty one this machine doesn't draw from
function fluidRoom(e, f) { let s = 0; for (const n of e.fnets || []) if (n.fluid === f || (!n.fluid && netAccepts(n, f, e))) s += n.cap - n.amt; return s; }
// is there room for every output of a batch at once? Each fluid needs its own network: an empty pipe counted
// for one product is not there for the next (a distiller with one free tank used to lose two of its three)
function fluidsFit(e, fout) {
  const claimed = new Set();
  for (const f in fout) {
    let room = 0; for (const n of e.fnets || []) if (n.fluid === f) room += n.cap - n.amt;
    if (room >= fout[f]) continue;
    const spare = (e.fnets || []).find(n => !n.fluid && !claimed.has(n) && netAccepts(n, f, e) && room + n.cap - n.amt >= fout[f]);
    if (!spare) return false; claimed.add(spare);
  }
  return true;
}
// fluids a machine draws: lets an empty pipe know what it is for
function machineWants(m) {
  if (m.k === 'boiler') return ['water'];
  if (m.k === 'engine') return ['steam'];
  if (m.k === 'chem' && m.recipe) return Object.keys(RECIPE[m.recipe].fin || {});
  return [];
}
function netAccepts(n, f, from) {
  if (n.fluid) return n.fluid === f;
  if (n.amt > 0) return false;
  let any = false;
  for (const m of n.machines) { if (m === from) continue; const w = machineWants(m); if (w.length) { any = true; if (w.includes(f)) return true; } }
  return !any;
}
function fluidPut(e, f, amt) {
  let left = amt;
  for (const pass of [0, 1]) for (const n of e.fnets || []) {
    if (left <= 0) break;
    if (pass === 0 ? n.fluid !== f : (n.fluid || !netAccepts(n, f, e))) continue;
    const g = Math.min(n.cap - n.amt, left); if (g <= 0) continue; n.fluid = f; n.amt += g; left -= g;
  }
  return amt - left;
}
// a network keeps its fluid until it is flushed (from any pipe's panel)
function tickFluids(P) { for (const n of P.fnets || []) if (n.amt < 0.001) n.amt = 0; }
// a pump for people: an empty pipe left with the name of another fluid takes water again, and a pipe that still
// holds another fluid is reported instead of passing for a working pump
function pumpBlocked(e) {
  const nets = e.fnets || []; if (!G.play || !nets.length) return false;
  for (const n of nets) if (n.fluid && n.fluid !== 'water' && !(n.amt > 0)) n.fluid = null;
  return nets.every(n => n.fluid && n.fluid !== 'water');
}
function flushNet(n) { n.amt = 0; n.fluid = null; }
