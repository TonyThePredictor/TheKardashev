/* global curWorld, startStorm, G, BUILD, rebuildAll, ITEMS, tick, newGame, rebuildAll, ruinState, T_GRASS, saveData, loadGame, TECHS, beltInsert */
// The kit every systems case builds with (bench/systems-check.mjs). It runs in the page as window.ST.
// ST.fresh() starts a new game; ST.yard() flattens a field north-east of the engineer and (unless
// told not to) powers it with a fusion reactor and a row of poles above its top edge. Cases place
// buildings with ST.put at yard-relative tiles; N, E, S, W are 0..3.
export function KIT() {
  const SEED = 20261205;
  const ST = window.ST = {
    // Things the worlds give without a recipe, and the building or payload that brings each (null: from the start).
    // Each has its own case in the group of the system that makes it.
    GIVEN: {
      'wood': null, 'stone': null, 'coal': null, 'thren-relic': null, 'thren-ward': null, // relics are dug from ruins, a ward is a ruin relit
      'orbit-pack': 'survey-satellite', 'asteroid-ore': 'mining-ship', 'star-matter': 'star-forge', 'spent-rod': 'fission-reactor',
      'metal-rock': 'rock-snare', 'ice-rock': 'rock-snare', 'carbon-rock': 'rock-snare', 'helium-3': 'gas-skimmer', 'grain': 'farm',
    },
    // not things a player can hold: wire signals, the rival's buildings, and the two hubs a landing puts down
    NOT_HELD: new Set(['sig-a', 'sig-b', 'sig-c', 'sig-t', 'rival-hall', 'rival-outpost', 'rival-tower', 'rival-works', 'rival-wall', 'colony-hub', 'platform-helm']),
    fresh(seed = SEED) {
      window.__bench.seedRandom(seed); try { localStorage.clear(); } catch (e) { /* no storage */ }
      newGame(seed); for (const w of G.worlds) for (const L of w.layers) L.col = null; rebuildAll();
      window.KARDASHEV.cam.x = G.player.x; window.KARDASHEV.cam.y = G.player.y;
      ST.sinks = []; ST.X0 = ST.Y0 = undefined; ST.P = G.planet;
    },
    // flat grass, no ore, no trees, no ruins, nothing built: x0, y0 absolute
    ground(x0, y0, w, h, P = G.planet) {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        const k = P.idx(x, y); P.tile[k] = P.z < 0 ? 7 : T_GRASS; if (P.feat[k] && P.featGone) P.featGone.add(k); P.feat[k] = 0; P.ore[k] = 0; P.amt[k] = 0; P.changed.add(k);
        const id = P.grid[k]; if (id) { const e = P.ents.get(id - 1); if (e) P.remove(e); }
      }
      P.dirty = true;
    },
    // the test field: w x h tiles, its top-left at ST.X0, ST.Y0
    yard({ w = 40, h = 20, power = true } = {}) {
      const P = G.planet, X0 = ST.X0 = Math.floor(G.player.x) + 6, Y0 = ST.Y0 = Math.floor(G.player.y) - 26;
      const st = ruinState(); st.v++; st.sites = st.sites.filter(r => r.w !== G.player.w || Math.hypot(r.x - X0 - w / 2, r.y - Y0 - h / 2) > Math.max(w, h) + 20);
      ST.ground(X0 - 8, Y0 - 5, w + 12, h + 9); ST.W = w; ST.H = h; ST.P = P;
      if (power) { ST.reactor = P.place('fusion-reactor', X0 - 7, Y0 - 5, 0); ST.reactor.fuel = { item: 'fusion-cell', n: 100000 }; for (let x = X0 - 2; x <= X0 + w; x += 6) P.place('pole', x, Y0 - 2, 0); }
      return ST;
    },
    // stand on another planet with a colony hub and its starter kit, without the flight; rivals there are held still
    colonize(pid) {
      let w = worldOf(pid);
      if (!w) { w = makeWorld(pid, seedFor(pid)); const [x, y] = landingSite(w.layers[0]); w.land = { x, y }; const hub = w.layers[0].place('colony-hub', x, y, 0); const kit = { ...COLONY_KIT, ...(TRAIT_KIT[pid] || {}) }; for (const k in kit) invAdd(hub.inv, k, kit[k]); }
      G.player.w = pid; G.player.z = 0; G.layers = w.layers; G.planet = w.layers[0]; if (w.land) { G.player.x = w.land.x + 1.5; G.player.y = w.land.y + 4.5; } else if (w.dock) { G.player.x = w.dock.x; G.player.y = w.dock.y; } else { G.player.x = (G.planet.W >> 1) + 0.5; G.player.y = (G.planet.H >> 1) + 0.5; } rebuildAll(); ST.P = G.planet; ST.X0 = 0; ST.Y0 = 0;
      tick(); for (const k in G.rivals) G.rivals[k].hold = true; return w;
    },
    // the nearest spot to (cx, cy) where test(x, y) holds, within R tiles
    find(cx, cy, R, test) { for (let d = 0; d <= R; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (Math.max(Math.abs(i), Math.abs(j)) === d && test(cx + i, cy + j)) return [cx + i, cy + j]; return null; },
    // the rival of this planet, met five minutes ago, relations as given
    meet(rel = 0) { ST.tick(2); const r = rivalOf(G.player.w); r.contact = true; r.met = G.time - 300; r.rel = rel; return r; },
    // n free tiles of open ground inside a rival's land (under 9.3 tiles from the capital's corner), nearest first
    inLand(r, n) {
      const P = G.planet, out = [];
      for (let y = r.hy - 9; y <= r.hy + 9; y++) for (let x = r.hx - 9; x <= r.hx + 9; x++) if (P.inb(x, y) && !P.grid[P.idx(x, y)] && Math.hypot(x - r.hx, y - r.hy) < 9.3) out.push([x, y]);
      out.sort((a, b) => Math.hypot(a[0] - r.hx, a[1] - r.hy) - Math.hypot(b[0] - r.hx, b[1] - r.hy)); out.length = Math.min(out.length, n);
      for (const [x, y] of out) ST.ground(x, y, 1, 1); return out;
    },
    put(type, x, y, dir = 0, set = {}) { const P = ST.P, e = BUILD[type].link ? P.placeLinked(type, ST.X0 + x, ST.Y0 + y, dir) : P.place(type, ST.X0 + x, ST.Y0 + y, dir); Object.assign(e, set); return e; },
    // a pole on row y (rows up to 3 reach the bus above the yard)
    pole(x, y = 2) { return ST.put('pole', x, y); },
    // power these buildings: a pole on a free tile within reach of each, and a line of poles from it up to the bus.
    // Call it after the layout stands, so the poles take only tiles nothing else wants.
    power(...ents) {
      const P = ST.P, free = (x, y) => P.inb(x, y) && !P.grid[P.idx(x, y)] && P.tile[P.idx(x, y)] !== 3;
      const spot = (cx, cy, r) => { for (let d = 0; d <= r; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (Math.max(Math.abs(i), Math.abs(j)) === d && free(cx + i, cy + j)) return [cx + i, cy + j]; return null; };
      for (const e of ents) {
        let at = null;
        for (let d = 1; d <= 2 && !at; d++) for (let y = e.y - d; y <= e.y + e.h - 1 + d && !at; y++) for (let x = e.x - d; x <= e.x + e.w - 1 + d; x++) if (free(x, y)) { at = [x, y]; break; }
        if (!at) throw new Error('no free tile for a pole beside ' + e.type);
        P.place('pole', at[0], at[1], 0);
        while (at[1] > ST.Y0 + 3) { const nx = spot(at[0], at[1] - 5, 2); if (!nx) throw new Error('no room for the pole line'); P.place('pole', nx[0], nx[1], 0); at = nx; }
      }
      rebuildAll();
    },
    at(x, y) { return ST.P.entAt(ST.X0 + x, ST.Y0 + y); },
    techs(...ids) { for (const t of ids) G.tech.done[t] = true; },
    allTechs() { for (const t of TECHS) if (!t.repeat) G.tech.done[t.id] = true; G.tech.done['bounded-ai'] = false; delete G.tech.done['bounded-ai']; },
    tick(n = 1) { for (let i = 0; i < n; i++) { tick(); for (const b of ST.sinks) b.items.length = 0; } },
    run(s) { ST.tick(Math.round(s * 60)); },
    // run until test() is true, at most s seconds; returns the seconds it took, or -1
    until(test, s) { for (let i = 0, n = Math.round(s * 60); i < n; i++) { if (test()) return i / 60; ST.tick(); } return test() ? s : -1; },
    // the end of a belt line: what reaches this tile goes away, as if a long belt carried it on
    sink(x, y, dir) { const b = ST.put('belt', x, y, dir); ST.sinks.push(b); return b; },
    sinks: [],
    belts(x, y, dir, n, type = 'belt') { const out = [], d = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir]; for (let i = 0; i < n; i++) out.push(ST.put(type, x + d[0] * i, y + d[1] * i, dir)); return out; },
    // run s seconds, putting items on belt b's start in turn whenever its lane has room; returns how many went on
    feed(s, b, seq, lane = 1) { let k = 0; for (let i = 0, n = Math.round(s * 60); i < n; i++) { if (beltInsert(b, seq[k % seq.length], 0, lane)) k++; ST.tick(); } return k; },
    // how many of an item one building holds, wherever it holds it
    count(e, it) { let n = 0; for (const k of ['inv', 'recv', 'cargo', 'store']) if (e[k] && e[k][it]) n += e[k][it]; for (const k of ['out', 'inp', 'fuel']) if (e[k] && e[k].item === it) n += e[k].n; if (e.items) for (const i of e.items) if (i.item === it) n++; if (e.hand === it) n += e.hn || 1; if (e.hold === it) n += 1 + (e.extra || 0); if (e.payload === it) n++; return n; },
    // how many of an item exist in the whole game: pockets, every building on every world, trains, drones in flight
    total(it) {
      let n = G.inv[it] || 0;
      for (const w of G.worlds) for (const L of w.layers) for (const e of L.ents.values()) n += ST.count(e, it);
      for (const t of G.trains || []) for (const inv of t.invs) n += inv[it] || 0;
      for (const d of G.drones || []) if (d.item === it) n += d.n || 0;
      for (const s of G.shipments || []) n += (s.items && s.items[it]) || 0;
      return n;
    },
    // weather on the current world, now: one tick first, so the world has its weather record
    storm(kind, at) { if (!curWorld().wx) tick(); return startStorm(curWorld(), kind, at); },
    ents(type, P = ST.P) { return [...P.ents.values()].filter(e => e.type === type); },
    kind(k, P = ST.P) { return [...P.ents.values()].filter(e => e.k === k); },
    close(a, b, tol = 0.05) { return Math.abs(a - b) <= Math.abs(b) * tol + 1e-9; },
    events(type) { return G.events.filter(e => e.type === type); },
    // a small working base with a bit of everything in motion: belts, inserters, furnaces, an assembler, a lab at research,
    // solar and a battery, pipes with water, a train between two stops, drones on an errand, homes and a farm, a compute farm,
    // signal wires, a silo building a rocket, planned buildings, the rival met and hostile with a gun tower waiting
    city() {
      ST.yard({ w: 60, h: 44 }); ST.techs('automation', 'railways', 'locomotives', 'drones', 'housing', 'machine-learning', 'rocket-silo', 'fast-inserter', 'signal-wiring', 'builder-swarms', 'fortifications'); const o = {};
      // a belt loop with ore, a splitter, furnaces fed and emptied by inserters
      ST.belts(2, 6, 1, 10); ST.belts(12, 6, 2, 4); ST.belts(12, 10, 3, 10); ST.belts(2, 10, 0, 4); for (let i = 0; i < 12; i++) beltInsert(ST.at(3 + (i % 8), 6), i % 2 ? 'iron-ore' : 'copper-ore', 0, i % 2);
      o.src = ST.put('chest', 4, 3, 0, { inv: { 'iron-ore': 400, coal: 100 } }); o.ins = [ST.put('inserter', 4, 4, 2), ST.put('inserter', 8, 4, 0), ST.put('burner-inserter', 6, 12, 2, { fuel: { item: 'coal', n: 5 } })];
      o.fur = ST.put('stone-furnace', 8, 2, 0, { fuel: { item: 'coal', n: 30 }, inp: { item: 'iron-ore', n: 40 } }); o.box = ST.put('chest', 6, 13);
      o.asm = ST.put('assembler', 16, 4, 0, { recipe: 'iron-gear', inv: { 'iron-plate': 300 } }); o.lab = ST.put('lab', 20, 4, 0, { inv: { 'red-science': 60 } }); G.tech.cur = 'housing'; delete G.tech.done.housing;
      // power: solar and a battery on their own little network with a lamp; the rest runs off the yard's reactor
      o.sol = ST.put('solar-panel', 50, 4); ST.put('pole', 53, 5); o.acc = ST.put('battery-bank', 54, 4); o.lamp = ST.put('signal-lamp', 53, 7);
      // water in pipes and a tank
      o.tank = ST.put('storage-tank', 26, 4); for (let i = 0; i < 5; i++) ST.put('pipe', 29 + i, 5); fluidPut(o.tank, 'water', 5000);
      // a train with cargo between two stops
      for (let i = 0; i < 30; i++) ST.put('rail', 4 + i, 17); ST.put('train-stop', 9, 16); ST.put('train-stop', 28, 16); o.train = placeTrain(ST.P, ST.X0 + 16, ST.Y0 + 17, 1); o.train.fuel = { item: 'coal', n: 50 }; o.train.invs[0]['iron-plate'] = 40;
      // drones carrying plates to a requester
      o.dock = ST.put('drone-dock', 40, 12); o.prov = ST.put('provider-chest', 37, 12, 0, { inv: { 'iron-plate': 200 } }); o.reqc = ST.put('requester-chest', 48, 16, 0, { req: { item: 'iron-plate', n: 150 } }); handInsert(o.dock, 'drone', 3);
      // people, food, a farm
      o.home = ST.put('cottage', 4, 22, 0, { pop: 5, mor: 60, inv: { bread: 40, grain: 20 } }); o.farm = ST.put('farm', 8, 22); o.market = ST.put('market-hall', 13, 22, 0, { inv: { bread: 30 } });
      // a mind, a silo, wires, plans, defence
      o.farmAI = ST.put('compute-farm', 20, 22, 0, { inv: { processor: 40 } }); o.silo = ST.put('rocket-silo', 40, 24, 0, { inv: { 'low-density-structure': 50, 'rocket-fuel': 50, 'rocket-control-unit': 50 }, parts: 3 });
      o.dial = ST.put('dial-box', 26, 22, 0, { dial: [{ s: 'sig-a', n: 7 }], dialOn: true }); o.lamp2 = ST.put('signal-lamp', 30, 22, 0, { cond: { a: 'sig-a', op: '>', b: 5 } }); wireToggle(ST.P, o.dial, 0, o.lamp2, 0, true);
      G.ghosts.push({ id: 5e6, w: 'home', z: 0, t: 'chest', x: ST.X0 + 50, y: ST.Y0 + 30, d: 0 }); o.tower = ST.put('gun-tower', 56, 36, 0, { inv: { rounds: 100 } }); for (let i = 0; i < 4; i++) ST.put('stone-wall', 58, 34 + i);
      ST.power(o.ins[0], o.ins[1], o.asm, o.lab, o.dock, o.farmAI, o.silo, o.lamp2);
      const r = ST.meet(-45); r.raidAt = G.time + 40; r.wasHostile = true; o.rival = r; return o;
    },
    // one of every kind of building in rows across a big yard, wired to the reactor, with fuel and a recipe's worth of stock where it takes any
    everything({ stock = true, gap = 2 } = {}) {
      ST.yard({ w: 76, h: 70 }); ST.allTechs(); const types = Object.keys(BUILD).filter(t => !['wagon', 'train'].includes(BUILD[t].kind)); let col = 0, row = 0, tall = 0; const placed = [];
      for (const t of types) { const b = BUILD[t], w = b.w || 1, h = b.h || 1; if (col + w > 72) { col = 0; row += tall + gap; tall = 0; } if (ST.P.canPlace(t, ST.X0 + col, ST.Y0 + row, 0)) placed.push(ST.put(t, col, row)); col += w + gap; tall = Math.max(tall, h); }
      for (const e of placed) { try { if (BUILD[e.type].elec) ST.power(e); } catch (err) { /* boxed in: runs unpowered */ } }
      if (stock) for (const e of placed) {
        const r = ['assembler', 'chem', 'furnace'].includes(e.k) && RECIPES.find(q => machineMakes(e.type, q) && recipeUnlocked(q));
        if (r && e.k !== 'furnace') { e.recipe = r.id; e.inv = e.inv || {}; for (const it in r.in) e.inv[it] = r.in[it] * 20; }
        if (e.k === 'furnace') e.inp = { item: 'iron-ore', n: 50 };
        if (BUILD[e.type].burner || e.k === 'boiler') e.fuel = { item: 'coal', n: 20 };
        if (e.k === 'chest') e.inv = { 'iron-plate': 50, coal: 20 };
        if (e.k === 'lab') e.inv = { 'red-science': 20 };
      }
      return placed;
    },
    // things out of joint in the worlds: a tile that points at no building, a building its tiles do not point at, half a pair, a number gone wrong on a train or a soldier
    broken() {
      const out = [];
      for (const w of G.worlds) for (const P of w.layers) {
        for (const e of P.ents.values()) {
          for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) if (P.grid[P.idx(e.x + i, e.y + j)] !== e.id + 1) { out.push(`${w.id}: ${e.type} at ${e.x},${e.y} is not on the grid`); i = j = 99; }
          if (e.pair) { const Q = w.layers[-(e.pair.z || 0)]; if (!Q || Q.ents.get(e.pair.id) !== e.pair) out.push(`${w.id}: ${e.type} at ${e.x},${e.y} is paired with a building that is gone`); else if (e.pair.pair !== e) out.push(`${w.id}: ${e.type} at ${e.x},${e.y}: its pair does not point back`); }
        }
        for (let k = 0; k < P.grid.length; k++) if (P.grid[k] && !P.ents.has(P.grid[k] - 1)) { out.push(`${w.id}: tile ${k % P.W},${(k / P.W) | 0} points at a building that is gone`); break; }
      }
      for (const t of G.trains || []) if (![t.prog, t.v, t.trail && t.trail[0] && t.trail[0][0]].every(Number.isFinite)) out.push(`train ${t.id} has lost its place`);
      for (const u of G.units || []) if (!Number.isFinite(u.x) || !Number.isFinite(u.y) || !Number.isFinite(u.hp)) out.push('a soldier has lost its place');
      for (const k in G.inv) if (!(G.inv[k] >= 0) || !ITEMS[k] && !BUILD[k]) out.push(`pockets: ${k} ${G.inv[k]}`);
      return out;
    },
    // where two saved games differ: paths, up to a limit (numbers within a millionth count as equal)
    diff(a, b, limit = 12) {
      const out = [], walk = (x, y, path) => {
        if (out.length >= limit) return;
        if (typeof x === 'number' && typeof y === 'number') { if (Math.abs(x - y) > 1e-6 * Math.max(1, Math.abs(x))) out.push(`${path}: ${+x.toFixed(4)} / ${+y.toFixed(4)}`); return; }
        if (x === null || y === null || typeof x !== 'object' || typeof y !== 'object') { if (x !== y) out.push(`${path}: ${JSON.stringify(x)} / ${JSON.stringify(y)}`.slice(0, 160)); return; }
        for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { if (!(k in x) || !(k in y)) { if ((x[k] ?? null) !== (y[k] ?? null) || typeof (x[k] ?? y[k]) === 'object') out.push(`${path}.${k}: ${k in x ? 'only before' : 'only after'}`); if (out.length >= limit) return; continue; } walk(x[k], y[k], path + '.' + k); }
      };
      walk(a, b, ''); return out;
    },
    // the saved game as plain data (what a save file holds)
    snap() { return JSON.parse(JSON.stringify(saveData())); },
    // save, wipe and load the game through JSON, as a browser reload would
    reload() { const d = JSON.parse(JSON.stringify(saveData())); const ok = loadGame(d); ST.P = G.planet; ST.sinks = []; return ok; },
    // numbers gone wrong anywhere in the saved state: NaN or Infinity (JSON turns them to null) and negative stock
    badNumbers() {
      const out = [], seen = new Set();
      const walk = (v, path, d) => {
        if (out.length > 20 || d > 7) return;
        if (typeof v === 'number') { if (!Number.isFinite(v)) out.push(path + '=' + v); return; }
        if (!v || typeof v !== 'object' || seen.has(v) || ArrayBuffer.isView(v) || v instanceof Set || v instanceof Map) return; seen.add(v);
        if (Array.isArray(v)) { for (let i = 0; i < Math.min(v.length, 400); i++) walk(v[i], path + '[' + i + ']', d + 1); return; }
        for (const k in v) { if (k === 'pair' || k === 'next' || k === 'mate' || k === 'boiler' || k === 'engines' || k === 'fnets' || k === 'fnet' || k === 'outs' || k[0] === '_') continue; walk(v[k], path + '.' + k, d + 1); }
      };
      for (const k of ['inv', 'tech', 'stats', 'power', 'ai', 'dyson', 'people', 'rivals', 'galaxy', 'mega', 'eco', 'units', 'trains', 'drones', 'shipments', 'plats', 'ruins', 'traits', 'player']) walk(G[k], 'G.' + k, 0);
      for (const w of G.worlds) { for (const k of ['climate', 'emit', 'remit']) if (w[k] !== undefined && !Number.isFinite(w[k])) out.push(w.id + '.' + k + '=' + w[k]); for (const L of w.layers) for (const e of L.ents.values()) { walk({ ...e, pair: 0 }, e.type + '@' + e.x + ',' + e.y, 1); for (const inv of [e.inv, e.recv, e.cargo, e.store]) if (inv) for (const it in inv) if (inv[it] < 0) out.push(`${e.type}@${e.x},${e.y} holds ${inv[it]} ${it}`); } }
      for (const it in G.inv) if (G.inv[it] < 0) out.push('pockets hold ' + G.inv[it] + ' ' + it);
      return out;
    },
  };
}
