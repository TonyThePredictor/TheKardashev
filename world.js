// ============================================================
// World: one Planet = terrain + resources + entities.
// Later ages hold several planets; the sim runs whichever is active.
// ============================================================
'use strict';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W
const ORE = { 1: 'iron-ore', 2: 'copper-ore', 3: 'coal', 4: 'stone' };
const ORE_ID = { 'iron-ore': 1, 'copper-ore': 2, 'coal': 3, 'stone': 4 };
const T_GRASS = 0, T_DRY = 1, T_SAND = 2, T_WATER = 3, T_DEEP = 4;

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

class Planet {
  constructor(id, seed, W = 220, H = 220) {
    this.id = id; this.seed = seed; this.W = W; this.H = H;
    const N = W * H;
    this.tile = new Uint8Array(N);
    this.ore = new Uint8Array(N);
    this.amt = new Float32Array(N);
    this.feat = new Uint8Array(N);   // 1 = tree, 2 = rock
    this.shade = new Float32Array(N); // per-tile colour jitter
    this.grid = new Int32Array(N);   // entity id + 1, 0 = empty
    this.ents = new Map();
    this.nextId = 1;
    this.dirty = true;               // networks need a rebuild
    this.generate();
  }
  idx(x, y) { return y * this.W + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  isWater(x, y) { return this.inb(x, y) && this.tile[this.idx(x, y)] >= T_WATER; }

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
    // ore patches: four close to spawn, more further out
    const patches = [[1, -14, -6, 6.5], [2, 14, 5, 5.5], [3, -6, 13, 5.5], [4, 6, 15, 4.5], [3, -17, 8, 4]];
    for (let k = 0; k < 26; k++) {
      const a = R() * Math.PI * 2, d = 32 + R() * 75;
      patches.push([1 + Math.floor(R() * 4), Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d), 5 + R() * 8]);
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
    // trees and rocks
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = this.idx(x, y);
      if (this.tile[i] >= T_SAND || this.ore[i]) continue;
      if (Math.hypot(x - cx, y - cy) < 6) continue;
      const f = fbm(x / 14 + 200, y / 14, seed + 77, 3);
      if (f > 0.18 && hash2(x, y, seed + 11) < 0.32 + f) this.feat[i] = 1;
      else if (hash2(x, y, seed + 13) < 0.006) this.feat[i] = 2;
    }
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
  canPlace(type, x, y, dir) {
    const [w, h] = this.dims(type, dir);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const tx = x + i, ty = y + j;
      if (!this.inb(tx, ty)) return false;
      const k = this.idx(tx, ty);
      if (this.tile[k] >= T_WATER || this.grid[k] || this.feat[k]) return false;
    }
    if (BUILD[type].kind === 'pump') { const [dx, dy] = DIRS[dir]; if (!this.isWater(x + dx, y + dy)) return false; }
    if (BUILD[type].kind === 'drill') { let any = false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.ore[this.idx(x + i, y + j)]) any = true; if (!any) return false; }
    return true;
  }
  place(type, x, y, dir) {
    const [w, h] = this.dims(type, dir);
    const e = { id: this.nextId++, type, x, y, w, h, dir: BUILD[type].rot ? dir : 0, k: BUILD[type].kind };
    initEntity(e);
    this.ents.set(e.id, e);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.grid[this.idx(x + i, y + j)] = e.id + 1;
    this.dirty = true;
    return e;
  }
  remove(e) {
    for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) this.grid[this.idx(e.x + i, e.y + j)] = 0;
    this.ents.delete(e.id); this.dirty = true;
  }

  // Rebuild derived links: belt chains, power networks, boiler/engine groups.
  rebuild() {
    this.dirty = false;
    const belts = [], poles = [], ents = [...this.ents.values()];
    for (const e of ents) { if (e.k === 'belt') belts.push(e); if (e.k === 'pole') poles.push(e); }
    // belts: who feeds whom, and curve shape
    for (const b of belts) {
      const [dx, dy] = DIRS[b.dir]; const n = this.entAt(b.x + dx, b.y + dy);
      b.next = (n && n.k === 'belt' && n.dir !== ((b.dir + 2) & 3)) ? n : null;
    }
    for (const b of belts) {
      const back = this.entAt(b.x - DIRS[b.dir][0], b.y - DIRS[b.dir][1]);
      const straight = back && back.k === 'belt' && back.next === b;
      let sides = [];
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
    // power: poles connect within reach; consumers join the net of a pole whose area touches them
    const parent = poles.map((_, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
    this.wires = [];
    for (let i = 0; i < poles.length; i++) for (let j = i + 1; j < poles.length; j++) {
      const a = poles[i], b = poles[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) <= 7.5) { parent[find(i)] = find(j); this.wires.push([a, b]); }
    }
    this.nets = new Map();
    for (const e of ents) e.net = -1;
    poles.forEach((p, i) => { p.net = find(i); });
    for (const e of ents) {
      if (!(BUILD[e.type].elec || e.k === 'engine')) continue;
      for (const p of poles) {
        if (p.x + 2.5 > e.x - 0.5 && p.x - 2.5 < e.x + e.w - 0.5 && p.y + 2.5 > e.y - 0.5 && p.y - 2.5 < e.y + e.h - 0.5) { e.net = p.net; break; }
      }
    }
    for (const e of ents) if (e.net >= 0 && !this.nets.has(e.net)) this.nets.set(e.net, { id: e.net, sat: 0, demand: 0, cap: 0, load: 0 });
    // steam: pump -> boiler -> engines (touching)
    const touching = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h &&
      !((a.x === b.x + b.w || b.x === a.x + a.w) && (a.y === b.y + b.h || b.y === a.y + a.h));
    const boilers = ents.filter(e => e.k === 'boiler'), engines = ents.filter(e => e.k === 'engine'), pumps = ents.filter(e => e.k === 'pump');
    for (const en of engines) en.boiler = null;
    for (const bo of boilers) {
      bo.water = pumps.some(p => touching(p, bo));
      bo.engines = [];
      const q = engines.filter(en => !en.boiler && touching(en, bo));
      while (q.length) { const en = q.shift(); if (en.boiler) continue; en.boiler = bo; bo.engines.push(en); for (const o of engines) if (!o.boiler && touching(o, en)) q.push(o); }
    }
  }
}

function initEntity(e) {
  const b = BUILD[e.type];
  e.energy = 0; e.fuel = null; // {item,n}
  e.status = '';
  if (e.k === 'belt') e.items = [];        // {item,pos}
  if (e.k === 'chest') e.inv = {};
  if (e.k === 'furnace') { e.inp = null; e.out = null; e.prog = 0; e.recipe = null; }
  if (e.k === 'assembler') { e.recipe = null; e.inv = {}; e.out = null; e.prog = 0; }
  if (e.k === 'lab') { e.inv = {}; e.prog = 0; }
  if (e.k === 'drill') { e.prog = 0; e.hold = null; }
  if (e.k === 'inserter') { e.hand = null; e.t = 0; e.phase = 0; } // phase 0 idle at pickup, 1 going to drop, 2 returning
  if (e.k === 'boiler' || e.k === 'engine') { e.load = 0; }
  e.anim = Math.random() * 10;
}
