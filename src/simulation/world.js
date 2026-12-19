// ============================================================
// World: one Planet = terrain + resources + entities.
// Later ages hold several planets; the sim runs whichever is active.
// ============================================================
'use strict';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W
const ORE = { 1: 'iron-ore', 2: 'copper-ore', 3: 'coal', 4: 'stone', 5: 'quartz', 6: 'crude-oil', 7: 'tungsten-ore', 8: 'ice', 9: 'uranium-ore', 10: 'lithium-ore' };
const OIL = 6; // oil seeps: only an oil well can use them
const ORE_ID = { 'iron-ore': 1, 'copper-ore': 2, 'coal': 3, 'stone': 4, 'quartz': 5, 'tungsten-ore': 7, 'ice': 8, 'uranium-ore': 9, 'lithium-ore': 10 };
const T_GRASS = 0, T_DRY = 1, T_SAND = 2, T_WATER = 3, T_DEEP = 4, T_PIT = 5, T_ROCK = 6, T_FLOOR = 7;
const SOLID = [0, 0, 0, 1, 1, 1, 1, 0]; // tiles nothing can stand or be built on
const DEPTHS = 3;                       // underground layers below the surface
const MAINLAND = 4000;                  // open tiles a start must reach: lone islets hold under 200, real land 20,000+

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, y, s, oct = 4) { let t = 0, a = 1, f = 1, n = 0; for (let i = 0; i < oct; i++) { t += vnoise(x * f, y * f, s + i * 17) * a; n += a; a *= 0.5; f *= 2; } return t / n; }

// Belt tunnels of one kind and facing pair along their line: taken upstream first, each end that has no
// role yet pairs with the first end of its kind facing its way up to `tunnel` tiles ahead (anything else in
// between is passed under). Returns end -> { role: 'in' | 'out' | null, mate, len }. Pure, so the placing
// preview can ask what an end not yet built would pair with.
function pairTunnels(ends) {
  const at = new Map(), out = new Map();
  for (const t of ends) { at.set(t.x + ',' + t.y, t); out.set(t, { role: null, mate: null, len: 1 }); }
  const line = t => t.x * DIRS[t.dir][0] + t.y * DIRS[t.dir][1];
  for (const t of [...ends].sort((a, b) => line(a) - line(b))) {
    const r = out.get(t); if (r.role) continue;
    const [dx, dy] = DIRS[t.dir];
    for (let k = 1; k <= BUILD[t.type].tunnel; k++) {
      const o = at.get((t.x + dx * k) + ',' + (t.y + dy * k));
      if (o && o.type === t.type && o.dir === t.dir) { const q = out.get(o); if (!q.role) { r.role = 'in'; q.role = 'out'; r.mate = o; q.mate = t; r.len = k; } break; }
    }
  }
  return out;
}
// what a belt tunnel placed at x,y facing dir would be: { role, mate } (mate: the end it pairs with, and the end that pair leaves alone)
function tunnelPreview(P, type, x, y, dir) {
  const fake = { type, x, y, dir }, ends = [fake];
  for (const e of P.ents.values()) if (e.type === type && e.dir === dir && (dir & 1 ? e.y === y : e.x === x) && !(e.x === x && e.y === y)) ends.push(e);
  const all = pairTunnels(ends), r = all.get(fake), lost = ends.find(e => e !== fake && e.role && !all.get(e).role) || null;
  return { role: r.role, mate: r.mate, lost };
}
class Planet {
  constructor(id, seed, z = 0, W = 220, H = 220) {
    this.id = id; this.seed = seed; this.z = z; this.W = W; this.H = H;
    this.above = null; this.below = null; this.changed = new Set(); this.featGone = new Set(); this.col = null;
    const N = W * H;
    this.tile = new Uint8Array(N);
    this.ore = new Uint8Array(N);
    this.amt = new Float32Array(N);
    this.feat = new Uint8Array(N);   // 1 = tree, 2 = rock
    this.shade = new Float32Array(N); // per-tile colour jitter
    this.grid = new Int32Array(N);   // entity id + 1, 0 = empty
    this.wl = new Float32Array(N);   // underground water level per tile, 0..1
    this.comp = new Int32Array(N).fill(-1); this.comps = [];
    this.ents = new Map();
    this.dirty = true;               // links need a rebuild
    if (z === 0) this.generate(); else this.generateDeep();
  }
  idx(x, y) { return y * this.W + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  isWater(x, y) { if (!this.inb(x, y)) return false; const t = this.tile[this.idx(x, y)]; return t === T_WATER || t === T_DEEP; }
  solidAt(x, y) { return !this.inb(x, y) || SOLID[this.tile[this.idx(x, y)]] === 1; }
  // underground: carve rock into floor, keeping any ore in it
  dig(x, y) {
    const k = this.idx(x, y); if (this.tile[k] !== T_ROCK) return false;
    this.tile[k] = T_FLOOR; this.changed.add(k); if (this.col) setTileCol(this, k); this.dirty = true; return true;
  }
  generateDeep() {
    const { W, H, seed, z } = this, d = -z, s = seed + d * 1000;
    this.tile.fill(T_ROCK);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = this.idx(x, y);
      this.shade[i] = fbm(x / 5, y / 5, s + 3, 2) * 0.6 + (hash2(x, y, s) - 0.5) * 0.12;
      // natural caverns get more common deeper down
      if (fbm(x / 11, y / 11, s + 41, 3) > 0.62 - d * 0.04) this.tile[i] = T_FLOOR;
      // ore veins: long winding bands, richer with depth
      let best = 0, bv = 0;
      for (let o = 1; o <= 5; o++) {
        // quartz is the deep resource of the Computer Age: rare at depth 1, common at 3
        const bias = o === 3 ? 0.06 : o === 4 ? -0.08 : o === 5 ? (d - 1) * 0.04 : d >= 2 && o === 2 ? 0.05 : 0;
        const v = fbm(x / 14 + o * 31, y / 9 - o * 17, s + o * 13, 3) + bias;
        if (v > 0.34 && v > bv) { bv = v; best = o; }
      }
      // uranium seams from depth 1 on Ember, lithium only at the deepest layer; they fill rock no other ore claimed
      if (!best && this.id === 'home') {
        if (fbm(x / 12 + 400, y / 12 - 90, s + 97, 3) > 0.66 - (d - 1) * 0.03) { best = 9; bv = 0.5; }
        else if (d >= 3 && fbm(x / 10 - 300, y / 10 + 70, s + 131, 3) > 0.7) { best = 10; bv = 0.5; }
      }
      if (best) { this.ore[i] = best; this.amt[i] = Math.round((1200 + 1600 * d) * (0.6 + (bv - 0.34) * 4) * (0.8 + 0.4 * hash2(x, y, s + 5))); }
    }
    // keep the area under the landing site solid so the first stairs start in rock
    traitGenerateDeep(this);
  }

  generate() {
    const { W, H, seed } = this, R = rng(seed);
    const cx = W >> 1, cy = H >> 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = this.idx(x, y);
      const e = fbm(x / 38, y / 38, seed, 4);
      const m = fbm(x / 22 + 50, y / 22, seed + 9, 3);
      let t = T_GRASS;
      if (e < -0.42) t = T_DEEP; else if (e < -0.3) t = T_WATER; else if (e < -0.25) t = T_SAND; else if (m > 0.25) t = T_DRY;
      this.tile[i] = t;
      this.shade[i] = fbm(x / 7, y / 7, seed + 3, 2) * 0.55 + (hash2(x, y, seed) - 0.5) * 0.1;
    }
    // a guaranteed lake near the start so steam power is always reachable
    this.blob(cx + 9, cy - 17, 6, (i, d) => { this.tile[i] = d < 0.62 ? T_DEEP : T_WATER; });
    this.blob(cx + 9, cy - 17, 8, (i, d) => { if (this.tile[i] < T_WATER) this.tile[i] = T_SAND; }, true);
    // keep the spawn dry
    this.blob(cx, cy, 7, (i) => { if (this.tile[i] >= T_SAND) this.tile[i] = T_GRASS; });
    // about one start in twenty landed on a lone islet in a sea: raise the land round it and walk a causeway to the mainland
    if (this.landAround(cx, cy) < MAINLAND) {
      this.blob(cx, cy, 20, (i) => { const x = i % W, y = (i / W) | 0; if (this.tile[i] >= T_WATER && Math.hypot(x - cx - 9, y - cy + 17) > 9.5) this.tile[i] = T_GRASS; });
      this.causeway(cx, cy);
    }
    // ore patches: four close to spawn, more further out
    // other planets mix their ores differently (Velm has quartz on the surface)
    const mix = (PLANET[this.id] && PLANET[this.id].ores) || [1, 2, 3, 4];
    const patches = [[mix[0], -14, -6, 6.5], [mix[1], 14, 5, 5.5], [mix[2], -6, 13, 5.5], [mix[3], 6, 15, 4.5], [mix[4] || 3, -17, 8, 4]];
    for (let k = 0; k < 26; k++) {
      const a = R() * Math.PI * 2, d = 32 + R() * 75;
      patches.push([mix[Math.floor(R() * mix.length)], Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d), 5 + R() * 8]);
    }
    for (const [o, dx, dy, r] of patches) {
      const px = cx + dx, py = cy + dy, rich = (o === 4 ? 500 : 900) * (1 + Math.hypot(dx, dy) / 40);
      for (let y = Math.floor(py - r - 3); y <= py + r + 3; y++) for (let x = Math.floor(px - r - 3); x <= px + r + 3; x++) {
        if (!this.inb(x, y)) continue;
        const i = this.idx(x, y); if (this.tile[i] >= T_WATER) continue;
        const d = Math.hypot(x - px, y - py) / r + fbm(x / 4, y / 4, seed + o * 31, 2) * 0.45;
        if (d < 1) { this.ore[i] = o; this.amt[i] = Math.round(rich * (1.25 - d) * (0.8 + 0.4 * hash2(x, y, seed + 5))); }
      }
    }
    // oil seeps: a few clusters, out past the starting ores
    for (let k = 0; k < 5; k++) {
      const a = R() * Math.PI * 2, d = 26 + R() * 50, ox = cx + Math.round(Math.cos(a) * d), oy = cy + Math.round(Math.sin(a) * d);
      for (let n = 0; n < 4 + Math.floor(R() * 4); n++) {
        const x = ox + Math.round((R() - 0.5) * 10), y = oy + Math.round((R() - 0.5) * 10);
        if (!this.inb(x, y)) continue; const i = this.idx(x, y); if (this.tile[i] >= T_WATER) continue;
        this.ore[i] = OIL; this.amt[i] = Math.round(6000 + R() * 9000); this.feat[i] = 0;
      }
    }
    // trees and rocks
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = this.idx(x, y);
      if (this.tile[i] >= T_SAND || this.ore[i]) continue;
      if (Math.hypot(x - cx, y - cy) < 6) continue;
      const f = fbm(x / 14 + 200, y / 14, seed + 77, 3);
      if (f > 0.18 && hash2(x, y, seed + 11) < 0.32 + f) this.feat[i] = 1;
      else if (hash2(x, y, seed + 13) < 0.006) this.feat[i] = 2;
    }
    traitGenerate(this, R); // lava, ice and gas worlds reshape their ground (planets.js)
  }
  // how many open tiles the engineer could walk to from x,y, never counting more than `cap`
  landAround(x, y, cap = MAINLAND) {
    const { W, H } = this, seen = new Uint8Array(W * H), q = [this.idx(x, y)]; seen[q[0]] = 1; let n = 0;
    while (q.length && n < cap) {
      const k = q.pop(), kx = k % W, ky = (k / W) | 0; n++;
      for (const [dx, dy] of DIRS) { const X = kx + dx, Y = ky + dy; if (!this.inb(X, Y)) continue; const j = this.idx(X, Y); if (seen[j] || SOLID[this.tile[j]]) continue; seen[j] = 1; q.push(j); }
    }
    return n;
  }
  // lay a two-tile sand path over water (or sinkholes) from x,y to the nearest ground that opens onto MAINLAND tiles;
  // returns the tiles it changed, [] when x,y already stands on such ground
  causeway(x, y) {
    const { W, H } = this, N = W * H, lab = new Int32Array(N).fill(-1), size = [];
    for (let s = 0; s < N; s++) {
      if (lab[s] >= 0 || SOLID[this.tile[s]]) continue;
      const id = size.length, q = [s]; lab[s] = id; let n = 0;
      while (q.length) { const k = q.pop(), kx = k % W, ky = (k / W) | 0; n++; for (const [dx, dy] of DIRS) { const X = kx + dx, Y = ky + dy; if (!this.inb(X, Y)) continue; const j = this.idx(X, Y); if (lab[j] < 0 && !SOLID[this.tile[j]]) { lab[j] = id; q.push(j); } } }
      size.push(n);
    }
    const big = Math.min(MAINLAND, Math.max(0, ...size)), start = this.idx(x, y), home = lab[start];
    if (home >= 0 && size[home] >= big) return [];
    // 0-1 search: open ground is free, each water tile crossed costs one
    const cost = new Int32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), dq = new Int32Array(4 * N);
    let head = 2 * N, tail = 2 * N, goal = -1;
    cost[start] = 0; dq[tail++] = start;
    while (head < tail) {
      const k = dq[head++];
      if (lab[k] >= 0 && lab[k] !== home && size[lab[k]] >= big) { goal = k; break; }
      const kx = k % W, ky = (k / W) | 0;
      for (const [dx, dy] of DIRS) {
        const X = kx + dx, Y = ky + dy; if (!this.inb(X, Y)) continue;
        const j = this.idx(X, Y), w = SOLID[this.tile[j]] ? 1 : 0, c = cost[k] + w;
        if (c < cost[j]) { cost[j] = c; from[j] = k; if (w) dq[tail++] = j; else dq[--head] = j; }
      }
    }
    if (goal < 0) return [];
    const laid = [];
    for (let k = goal; k >= 0; k = from[k]) {
      const kx = k % W, ky = (k / W) | 0;
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1]]) { if (!this.inb(kx + ox, ky + oy)) continue; const j = this.idx(kx + ox, ky + oy); if (SOLID[this.tile[j]]) { this.tile[j] = T_SAND; this.feat[j] = 0; this.ore[j] = 0; this.amt[j] = 0; laid.push(j); } }
    }
    return laid;
  }
  blob(cx, cy, r, fn, ring) {
    for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
      if (!this.inb(x, y)) continue;
      const d = (Math.hypot(x - cx, y - cy) + vnoise(x / 3, y / 3, 99) * 1.6) / r;
      if (d < 1) fn(this.idx(x, y), d);
    }
  }

  // ---------- entities ----------
  dims(type, dir) { const b = BUILD[type]; return (dir & 1) ? [b.h, b.w] : [b.w, b.h]; }
  entAt(x, y) { if (!this.inb(x, y)) return null; const id = this.grid[this.idx(x, y)]; return id ? this.ents.get(id - 1) : null; }
  canPlace(type, x, y, dir, overFeat) { // overFeat: builder drones clear trees and boulders first
    const [w, h] = this.dims(type, dir);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const tx = x + i, ty = y + j;
      if (!this.inb(tx, ty)) return false;
      const k = this.idx(tx, ty);
      if (SOLID[this.tile[k]] || this.grid[k] || (this.feat[k] && !overFeat)) return false;
    }
    if (BUILD[type].link) { // stairs and lifts need a free spot on the layer below
      const B = this.below; if (!B) return false;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (B.grid[B.idx(x + i, y + j)]) return false;
    }
    if (BUILD[type].kind === 'pump' || BUILD[type].kind === 'wheel') { const [dx, dy] = DIRS[dir]; if (!this.isWater(x + dx, y + dy)) return false; }
    if (BUILD[type].surface && this.z !== 0) return false; // sunlight, sky
    if (platPlaceBlock(this, type)) return false; // decks have no ground; platform machines need a deck
    if (!traitCanPlace(this, type, x, y, dir)) return false; // the rules of lava, ice and gas worlds
    if (ruinBlocks(this, x, y, w, h)) return false; // Thren ruins (ruins.js)
    if (BUILD[type].kind === 'drill') { let any = false; for (const [ax, ay] of drillArea({ type, x, y, w, h })) { const o = this.ore[this.idx(ax, ay)]; if (o && o !== OIL) any = true; } if (!any) return false; }
    if (BUILD[type].kind === 'well') { let any = false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.ore[this.idx(x + i, y + j)] === OIL) any = true; if (!any) return false; }
    return true;
  }
  place(type, x, y, dir) {
    const [w, h] = this.dims(type, dir);
    const e = { id: World.nextId++, type, x, y, z: this.z, w, h, dir: BUILD[type].rot ? dir : 0, k: BUILD[type].kind };
    initEntity(e);
    this.ents.set(e.id, e);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.grid[this.idx(x + i, y + j)] = e.id + 1;
    this.dirty = true; World.dirty = true;
    return e;
  }
  // stairs and lifts come in pairs: the top here, the bottom on the layer below
  placeLinked(type, x, y, dir) {
    const top = this.place(type, x, y, dir), B = this.below;
    for (let j = 0; j < top.h; j++) for (let i = 0; i < top.w; i++) B.dig(x + i, y + j);
    const bot = B.place(type, x, y, dir);
    top.down = true; bot.up = true; top.pair = bot; bot.pair = top;
    return top;
  }
  remove(e) {
    for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) this.grid[this.idx(e.x + i, e.y + j)] = 0;
    this.ents.delete(e.id); this.dirty = true; World.dirty = true;
    if (typeof wiresDropEnt === 'function') wiresDropEnt(e);
  }

  // Rebuild derived links: belt chains, power networks, boiler/engine groups.
  rebuild() {
    this.dirty = false; this.railBlocks = null; this.cnet = null;
    if (this.z < 0) this.rebuildCaves();
    const belts = [], ents = [...this.ents.values()];
    for (const e of ents) if (e.k === 'belt') { belts.push(e); for (const it of e.items) if (it.lane === undefined) it.lane = 1; }
    // belt tunnels pair up: the upstream one of two facing the same way, close enough, is the way in
    const tunnels = belts.filter(b => BUILD[b.type].tunnel);
    for (const [t, r] of pairTunnels(tunnels)) { t.role = r.role; t.mate = r.mate; t.len = r.len; }
    // a pair broken some other way (a storm, a new end in the gap): what no longer fits its belt closes up to the end, the rest is lost
    for (const b of tunnels) if (b.items.some(it => it.pos > (b.len || 1) + 1e-9)) {
      const keep = [];
      for (const l of [0, 1]) { let at = (b.len || 1) + GAP; for (const it of b.items.filter(i => i.lane === l).sort((p, q) => q.pos - p.pos)) { at = Math.min(it.pos, at - GAP); if (at >= -1e-9) { it.pos = Math.max(0, at); keep.push(it); } } }
      for (const it of b.items) if (!keep.includes(it) && World.spill) World.spill(it.item); // by hand: to the pockets
      b.items = keep.sort((p, q) => q.pos - p.pos);
    }
    // splitters: which belts they feed
    const splitters = ents.filter(e => e.k === 'splitter');
    const tilesOf = e => { const [w, h] = this.dims(e.type, e.dir), r = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) r.push([e.x + i, e.y + j]); return r; };
    for (const sp of splitters) {
      if (!sp.items) sp.items = []; if (!sp.tog) sp.tog = [0, 0];
      const [dx, dy] = DIRS[sp.dir];
      sp.outs = tilesOf(sp).map(([x, y]) => { const n = this.entAt(x + dx, y + dy); return n && n.k === 'belt' && n.dir === sp.dir && n.role !== 'out' ? n : null; });
    }
    this.splitters = splitters;
    // belts: who feeds whom, and curve shape
    for (const b of belts) {
      const [dx, dy] = DIRS[b.dir]; const n = this.entAt(b.x + dx, b.y + dy);
      if (b.role === 'in') { b.next = b.mate; continue; }
      if (n && n.k === 'splitter') { b.next = n.dir === b.dir ? n : null; continue; }
      // rules v23: a belt side-loads onto either tunnel end; only the back of a way out is shut
      b.next = (n && n.k === 'belt' && n.dir !== ((b.dir + 2) & 3) && !(n.role === 'out' && n.dir === b.dir)) ? n : null;
    }
    for (const b of belts) {
      const back = this.entAt(b.x - DIRS[b.dir][0], b.y - DIRS[b.dir][1]);
      const straight = back && back.k === 'belt' && back.next === b;
      let sides = [];
      if (b.role) { b.inFrom = -1; continue; }
      for (const s of [(b.dir + 1) & 3, (b.dir + 3) & 3]) {
        const n = this.entAt(b.x + DIRS[s][0], b.y + DIRS[s][1]);
        if (n && n.k === 'belt' && n.next === b) sides.push(s);
      }
      b.inFrom = (!straight && sides.length === 1) ? sides[0] : -1; // side the curve enters from
    }
    // downstream-first update order
    const depth = new Map();
    const dep = (b) => { if (depth.has(b)) return depth.get(b); depth.set(b, 0); let d = 0, c = b.next, n = 0; while (c && n < 4000) { if (depth.has(c) && c !== b) { d += depth.get(c) + 1; break; } d++; c = c.next; n++; if (c === b) break; } depth.set(b, d); return d; };
    for (const b of belts) dep(b);
    this.beltOrder = belts.sort((a, b) => depth.get(a) - depth.get(b));
    // fluids first: pipes, tunnels and tanks into networks
    this.rebuildFluids(ents);
    // steam: pump -> boiler -> engines, touching or joined by pipes
    const touching = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h &&
      !((a.x === b.x + b.w || b.x === a.x + a.w) && (a.y === b.y + b.h || b.y === a.y + a.h));
    const boilers = ents.filter(e => e.k === 'boiler'), engines = ents.filter(e => e.k === 'engine'), pumps = ents.filter(e => e.k === 'pump');
    for (const p of pumps) for (const n of p.fnets || []) if (!n.fluid) n.fluid = 'water';
    for (const en of engines) en.boiler = null;
    for (const bo of boilers) {
      bo.pumpTouch = pumps.some(p => touching(p, bo));
      bo.engines = [];
      const steamNets = (bo.fnets || []).filter(n => n.fluid !== 'water' && (!n.fluid || n.fluid === 'steam'));
      for (const n of steamNets) n.fluid = 'steam';
      const q = engines.filter(en => !en.boiler && (touching(en, bo) || (en.fnets || []).some(n => steamNets.includes(n))));
      while (q.length) { const en = q.shift(); if (en.boiler) continue; en.boiler = bo; bo.engines.push(en); for (const o of engines) if (!o.boiler && (touching(o, en) || (o.fnets || []).some(n => steamNets.includes(n)))) q.push(o); }
    }
  }
}

// Underground: open floor splits into connected caves. Each cave floods and
// strains as one body of water and rock.
Planet.prototype.rebuildCaves = function () {
  const { W, H } = this, N = W * H, old = this.comp, oldC = this.comps;
  for (let i = 0; i < N; i++) if (old[i] >= 0) this.wl[i] = oldC[old[i]].level;
  const comp = new Int32Array(N).fill(-1), comps = [];
  const props = new Uint8Array(N);
  for (const e of this.ents.values()) if (e.k === 'prop') props[this.idx(e.x, e.y)] = 1;
  const q = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (this.tile[s] !== T_FLOOR || comp[s] >= 0) continue;
    const id = comps.length, c = { id, tiles: [], level: 0, strain: 0, active: false, unsup: [], unsupDug: 0, warned: false, wet: false };
    let h = 0, t = 0; q[t++] = s; comp[s] = id;
    while (h < t) {
      const i = q[h++]; c.tiles.push(i);
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const k = ny * W + nx; if (this.tile[k] === T_FLOOR && comp[k] < 0) { comp[k] = id; q[t++] = k; } }
    }
    let wsum = 0;
    for (const i of c.tiles) {
      wsum += this.wl[i];
      if (this.changed.has(i) || this.grid[i]) c.active = true;
      if (old[i] >= 0 && oldC[old[i]]) { const o = oldC[old[i]]; c.strain = Math.max(c.strain, o.strain); c.warned = c.warned || o.warned; c.wet = c.wet || o.wet; }
      // supported if rock or a timber prop is within two tiles
      const x = i % W, y = (i / W) | 0; let sup = false;
      for (let dy = -2; dy <= 2 && !sup; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) { sup = true; break; } const k = ny * W + nx; if (this.tile[k] === T_ROCK || props[k]) { sup = true; break; } }
      if (!sup) { c.unsup.push(i); if (this.changed.has(i)) c.unsupDug++; }
    }
    c.level = wsum / c.tiles.length;
    comps.push(c);
  }
  this.comp = comp; this.comps = comps;
};
Planet.prototype.caveAt = function (x, y) { if (!this.inb(x, y)) return null; const c = this.comp[this.idx(x, y)]; return c >= 0 ? this.comps[c] : null; };
Planet.prototype.floodAt = function (e) { const c = this.caveAt(e.x + (e.w >> 1), e.y + (e.h >> 1)); return c ? c.level : 0; };

// ---------- the world: surface plus layers below, and power networks across them ----------
const World = { nextId: 1, dirty: true };
function makeLayers(seed, pid = 'home') {
  if (isPlat(pid)) return makePlatLayers(seed, pid);
  const L = [new Planet(pid, seed, 0)];
  for (let d = 1; d <= DEPTHS; d++) { const P = new Planet(pid, seed, -d); P.above = L[d - 1]; L[d - 1].below = P; L.push(P); }
  return L;
}
// pair up stairs/lifts by position (after loading a save)
function linkPairs(layers) {
  for (const P of layers) for (const e of P.ents.values()) if (e.down && P.below) {
    const b = P.below.entAt(e.x, e.y); if (b && b.type === e.type) { e.pair = b; b.pair = e; b.up = true; }
  }
}
// one end of a stairway or lift is destroyed (a storm, a raid, a meltdown): the other end goes with it,
// so nothing is left below that leads nowhere and nothing built later on the spot is cut loose with it
function dropPair(e) {
  const o = e.pair; if (!o) return; e.pair = null; o.pair = null;
  for (const w of G.worlds) for (const L of w.layers) if (L.ents.get(o.id) === o) { L.remove(o); return; }
}
// pole-like things: poles, and lifts (which also carry power down the shaft)
function poleArea(p) { return [p.x - 2, p.y - 2, p.x + p.w + 1, p.y + p.h + 1]; }
// old: the networks as they stood, so that a rebuild (any building put down or taken up) does not cost every machine a tick of power
function rebuildWorld(layers, old) {
  for (const P of layers) if (P.dirty) P.rebuild();
  World.dirty = false;
  const poles = [], was = new Map();
  for (const P of layers) { P.wires = []; for (const e of P.ents.values()) { if (old && e.net >= 0 && old.has(e.net)) was.set(e, old.get(e.net).sat); e.net = -1; if (e.k === 'pole' || e.k === 'lift' || e.k === 'hub') poles.push(e); } }
  const parent = poles.map((_, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  const ix = new Map(poles.map((p, i) => [p, i]));
  for (let i = 0; i < poles.length; i++) for (let j = i + 1; j < poles.length; j++) {
    const a = poles[i], b = poles[j]; if (a.z !== b.z) continue;
    if (Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) <= 7.5) { parent[find(i)] = find(j); layers[-a.z].wires.push([a, b]); }
  }
  for (const p of poles) if (p.k === 'lift' && p.pair && ix.has(p.pair)) parent[find(ix.get(p))] = find(ix.get(p.pair));
  const nets = new Map();
  poles.forEach((p, i) => { p.net = find(i); });
  for (const P of layers) for (const e of P.ents.values()) {
    if (!(BUILD[e.type].elec || e.k === 'engine' || e.k === 'solar' || e.k === 'wheel' || e.k === 'accu' || e.k === 'receiver' || e.k === 'reactor' || e.k === 'still') || e.k === 'lift') continue;
    for (const p of poles) {
      if (p.z !== e.z) continue;
      const [ax, ay, bx, by] = poleArea(p);
      if (ax <= e.x + e.w - 1 && bx >= e.x && ay <= e.y + e.h - 1 && by >= e.y) { e.net = p.net; break; }
    }
  }
  for (const P of layers) for (const e of P.ents.values()) if (e.net >= 0 && !nets.has(e.net)) nets.set(e.net, { id: e.net, sat: 0, demand: 0, cap: 0, load: 0 });
  // a network keeps the power it had: the lowest among the old networks its members came from (a network of all-new members starts with none)
  const seen = new Map();
  for (const P of layers) for (const e of P.ents.values()) if (e.net >= 0 && was.has(e)) { const v = was.get(e), c = seen.get(e.net); seen.set(e.net, c === undefined ? v : Math.min(c, v)); }
  for (const [id, v] of seen) nets.get(id).sat = v;
  World.nets = nets;
  return nets;
}
// every planet's layers, each with its own power networks
function rebuildAll() {
  for (const w of G.worlds) w.nets = rebuildWorld(w.layers, w.nets);
  World.dirty = false;
  World.nets = curWorld().nets;
}

function initEntity(e) {
  const b = BUILD[e.type];
  e.energy = 0; e.fuel = null; // {item,n}
  e.status = '';
  if (e.k === 'belt') e.items = [];        // {item,pos,lane}
  if (e.k === 'splitter') { e.items = []; e.tog = [0, 0]; }
  if (e.k === 'chest' || e.k === 'hub' || e.k === 'booster' || e.k === 'dock' || e.k === 'pad' || e.k === 'house' || e.k === 'market' || e.k === 'farm') e.inv = {};
  if (e.k === 'silo') { e.inv = {}; e.prog = 0; e.parts = 0; e.payload = null; e.cargo = {}; e.store = {}; }
  if (e.k === 'breaker') { e.prog = 0; e.done = false; }
  if (e.k === 'furnace') { e.inp = null; e.out = null; e.prog = 0; e.recipe = null; }
  if (e.k === 'assembler' || e.k === 'chem') { e.recipe = null; e.inv = {}; e.out = null; e.prog = 0; }
  if (e.k === 'lab' || e.k === 'compute' || e.k === 'turret' || e.k === 'rival' || e.k === 'forge' || e.k === 'skimmer') { e.inv = {}; e.prog = 0; }
  if (e.k === 'barracks') { e.inv = {}; e.prog = 0; e.garrison = 0; }
  if (e.k === 'tradepost') { e.inv = {}; e.recv = {}; }
  if (e.k === 'drill') { e.prog = 0; e.hold = null; e.extra = 0; }
  if (e.k === 'inserter') { e.hand = null; e.t = 0; e.phase = 0; } // phase 0 idle at pickup, 1 going to drop, 2 returning
  if (e.k === 'boiler' || e.k === 'engine') { e.load = 0; }
  if (e.k === 'lift') { e.inv = {}; e.recv = {}; e.acc = 0; }
  e.anim = Math.random() * 10;
}
