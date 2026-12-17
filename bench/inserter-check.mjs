// Inserter checks: small factories built straight into the world, run for a while, then judged.
// Each case is one way an inserter can be used (or misused); a case fails when items stop moving
// that should move, an inserter holds something its target will never take, or items vanish.
// node bench/inserter-check.mjs [case...]
import { Game } from './game.mjs';
import { CASES } from './inserter-cases.mjs';

const only = process.argv.slice(2);
const g = await Game.open(); await g.start(20261205);
await g.page.evaluate(() => {
  // a 40 x 14 test yard north-east of the engineer, with a fusion reactor and a row of poles along
  // its top edge; each case clears the yard and builds into it (coordinates are yard-relative)
  let P = G.planet; const X0 = Math.floor(G.player.x) + 6, Y0 = Math.floor(G.player.y) - 20, W = 40, H = 14;
  const st = ruinState(); st.v++; st.sites = st.sites.filter(r => r.w !== P.id || Math.hypot(r.x - X0 - 20, r.y - Y0 - 6) > 50);
  const ground = (x0, y0, w, h) => { P = G.planet; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const k = P.idx(x, y); P.tile[k] = T_GRASS; P.feat[k] = 0; P.ore[k] = 0; P.amt[k] = 0; P.changed.add(k); const id = P.grid[k]; if (id) { const e = P.ents.get(id - 1); if (e) P.remove(e); } } };
  ground(X0 - 8, Y0 - 4, W + 12, H + 8);
  P.place('fusion-reactor', X0 - 7, Y0 - 4, 0).fuel = { item: 'fusion-cell', n: 1000 };
  for (let x = X0 - 2; x <= X0 + W; x += 6) P.place('pole', x, Y0 - 2, 0);
  const IT = window.IT = {
    X0, Y0, W, H,
    reset(techs = []) {
      G.tech.done = { automation: true }; for (const t of techs) G.tech.done[t] = true; G.tech.cur = null; G.tech.queue = []; G.tech.prog = {};
      IT.sinks = []; ground(X0, Y0, W, H); for (const e of [...G.planet.ents.values()]) if (e.k === 'reactor') e.fuel = { item: 'fusion-cell', n: 1000 };
    },
    put(type, x, y, dir = 0, set = {}) { const e = G.planet.place(type, X0 + x, Y0 + y, dir); Object.assign(e, set); return e; },
    // a pole at yard x on row 3 (reaches the bus) and, if asked, more below it
    pole(x, y = 3) { return IT.put('pole', x, y); },
    run(s) { for (let i = 0, n = Math.round(s * 60); i < n; i++) IT.tick(); },
    tick() { tick(); for (const b of IT.sinks) b.items.length = 0; },
    // the end of a belt line: what reaches tile x,y (running dir) goes away, as if a long belt took it on
    sink(x, y, dir) { const b = IT.put('belt', x, y, dir); b.sink = true; IT.sinks.push(b); return b; },
    sinks: [],
    // run s seconds, putting items on belt b's start in turn (seq cycles) whenever its lane has room
    runFeed(s, b, seq, lane = 1) { let k = 0; for (let i = 0, n = Math.round(s * 60); i < n; i++) { if (beltInsert(b, seq[k % seq.length], 0, lane)) k++; IT.tick(); } return k; },
    inv(e, it) { return it ? (e.inv && e.inv[it]) || 0 : e.inv; },
    count(e, it) { let n = 0; if (e.inv && e.inv[it]) n += e.inv[it]; if (e.out && e.out.item === it) n += e.out.n; if (e.inp && e.inp.item === it) n += e.inp.n; if (e.fuel && e.fuel.item === it) n += e.fuel.n; if (e.items) for (const i of e.items) if (i.item === it) n++; if (e.hand === it) n += e.hn || 1; return n; },
    hand(e) { return e.hand ? `${e.hn || 1} ${e.hand} (${e.status})` : 'empty (' + e.status + ')'; },
  };
});
const results = [];
for (const c of CASES.filter(c => !only.length || only.includes(c.name))) {
  let ok, detail;
  try { [ok, detail] = await g.page.evaluate('(() => { const N = 0, E = 1, S = 2, W = 3; return ({' + c.run.toString() + '}).run(); })()'); }
  catch (e) { ok = false; detail = 'error: ' + String(e.message || e).split('\n')[0]; }
  results.push({ name: c.name, ok });
  console.log(`${ok ? 'ok    ' : 'FAILED'} ${c.name.padEnd(24)} ${String(detail).slice(0, 400)}`);
}
if (g.errors.length) console.log('page errors:', g.errors.slice(0, 5).join(' | '));
const bad = results.filter(r => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} inserter cases work`);
await g.close();
process.exit(bad.length ? 1 : 0);
