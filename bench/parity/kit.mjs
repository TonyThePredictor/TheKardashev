// Parity tests: can an agent make each system work from what the tools tell it?
// Each test gives the engineer some items and research (the "given", like a scenario start), then a
// scripted agent plays it using ONLY tool results: every coordinate, recipe, port and number it needs
// must come out of kardashev_* answers. When it cannot find something, that is a gap in what the
// agent API tells, and the test fails with Gap. A judge then reads the game state to see it worked.
export class Gap extends Error { constructor(m) { super(m); this.name = 'Gap'; } }
export const need = (cond, msg) => { if (!cond) throw new Gap(msg); return cond; };

export function agentOf(g, trace) {
  const call = async (tool, input = {}) => {
    const name = tool.startsWith('kardashev_') ? tool : 'kardashev_' + tool;
    const r = (await g.call(name, input)).result;
    trace.push([name, input, r && r.ok === false ? r.error : 'ok']);
    return r;
  };
  const a = {
    call,
    // a call that must work: a failure is reported with its error (the error text itself is under test)
    async do(tool, input = {}) { const r = await call(tool, input); need(r && r.ok !== false, `${tool} ${JSON.stringify(input)} failed: ${r && r.error}`); return r; },
    async look(radius = 30) { return a.do('look', { radius }); },
    // tiles of the look map whose character passes test, as absolute [x, y]
    tiles(lk, test) { const out = []; lk.map.forEach((row, j) => [...row].forEach((c, i) => { if (test(c)) out.push([lk.origin.x + i, lk.origin.y + j]); })); return out; },
    charAt(lk, x, y) { const row = lk.map[y - lk.origin.y]; return row ? row[x - lk.origin.x] : undefined; },
    // the nearest top-left corner of a w x h block of tiles that all pass test
    block(lk, w, h, test, from) {
      const me = from || a.me(lk); let best = null, bd = 1e9;
      for (let j = 0; j < lk.map.length - h + 1; j++) for (let i = 0; i < lk.map[0].length - w + 1; i++) {
        let ok = true; for (let y = 0; y < h && ok; y++) for (let x = 0; x < w && ok; x++) if (!test(lk.map[j + y][i + x])) ok = false;
        if (!ok) continue; const X = lk.origin.x + i, Y = lk.origin.y + j, d = Math.hypot(X - me[0], Y - me[1]);
        if (d < bd) { bd = d; best = [X, Y]; }
      }
      return best;
    },
    me(lk) { return a.tiles(lk, c => c === '@')[0]; },
    // walk next to a spot (a few tiles off, as a person would stand)
    async near(x, y) { for (const [dx, dy] of [[-5, -5], [5, 5], [-5, 5], [5, -5], [0, -6], [0, 6], [-6, 0], [6, 0]]) { const r = await call('walk', { x: x + dx, y: y + dy }); if (r && r.ok !== false && !r.stoppedShort) return r; } need(false, `cannot walk near ${x},${y}`); },
    async wait(s) { return call('wait', { seconds: s }); },
  };
  return a;
}
// open ground the agent can build on, by the look legend
export const OPEN = c => c === '.' || c === ',' || c === ':';

// place, clearing a tree or boulder the error names (the error text is what is under test)
export async function placeClear(a, input, tries = 6) {
  for (let i = 0; i < tries; i++) {
    const r = await a.call('place', input); if (r && r.ok !== false) return r;
    const all = [...(r.error || '').matchAll(/(?:tree|boulder) \((\d+), (\d+)\)|\((\d+), (\d+)\) has a (?:tree|boulder)/g)];
    if (!all.length) need(false, `place ${JSON.stringify(input)}: ${r.error}`);
    for (const m of all) { const x = +(m[1] ?? m[3]), y = +(m[2] ?? m[4]); const q = await a.call('mine', { x, y, times: 3 }); if (q.ok === false) { await a.near(x, y); await a.do('mine', { x, y, times: 3 }); } }
  }
  need(false, 'place kept failing: ' + JSON.stringify(input));
}
// a line of poles from one pole to a spot, every `step` tiles, each placed where the error's nearest free spot says
export async function poleLine(a, from, to, step = 6) {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.ceil(d / step); let last = from;
  for (let k = 1; k <= n; k++) {
    const x = Math.round(from[0] + (to[0] - from[0]) * k / n), y = Math.round(from[1] + (to[1] - from[1]) * k / n);
    await a.near(x, y);
    let r = await a.call('place', { item: 'pole', x, y });
    if (r.ok === false) { const m = /Nearest spot where it fits[^:]*: x (\d+), y (\d+)/.exec(r.error || ''); need(m, 'pole: ' + r.error); r = await a.do('place', { item: 'pole', x: +m[1], y: +m[2] }); last = [+m[1], +m[2]]; }
    else last = [x, y];
  }
  return last;
}

// a straight line of one-tile pieces, walking along it in reach-sized pieces; returns how many were laid
export async function lineAlong(a, item, x0, y0, x1, y1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0); let laid = 0;
  for (let k = 0; k <= n; k += 10) {
    const ax = x0 + sx * k, ay = y0 + sy * k, bx = x0 + sx * Math.min(n, k + 9), by = y0 + sy * Math.min(n, k + 9);
    await a.near(Math.round((ax + bx) / 2), Math.round((ay + by) / 2));
    const r = await a.call('place_line', { item, x0: ax, y0: ay, x1: bx, y1: by }); if (r.ok !== false) laid += r.placed || 0;
  }
  return laid;
}
