// ============================================================
// Snapshots for replays of human #bench runs.
// A person's clicks cannot be played again the way an agent's tool calls can, so
// a #bench run records the game itself: a full snapshot (saveData, sim.js) at the
// start, then every minute or so only what changed since the one before, plus the
// engineer's path. The replay viewer (replay.js) rebuilds any snapshot from these,
// loads it, and lets the factory run between snapshots.
// ============================================================
'use strict';
window.KSNAP = (() => {
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  // the game as plain JSON, buildings keyed by world and id so a change touches only its own entry
  function take() {
    const d = JSON.parse(JSON.stringify(saveData()));
    delete d.flow; // the production graphs' history (stats.js): a replay does not need it, and it changes every second
    const ents = {}; for (const o of d.ents) ents[o.w + ':' + o.oid] = o;
    d.ents = ents; return d;
  }
  // back to the shape loadGame takes (a fresh copy: loading keeps references to what it is given)
  function toSave(s) { const d = JSON.parse(JSON.stringify(s)); d.ents = Object.values(d.ents); return d; }
  // what changed from a to b: [path, value] sets, [path] deletes, [path, {"+": [...]}] appends to a list
  function diff(a, b, path = [], out = []) {
    if (isObj(a) && isObj(b)) {
      for (const k in a) if (!(k in b)) out.push([[...path, k]]);
      for (const k in b) if (!(k in a)) out.push([[...path, k], b[k]]); else diff(a[k], b[k], [...path, k], out);
      return out;
    }
    if (a === b) return out;
    if (Array.isArray(a) && Array.isArray(b) && b.length > a.length && a.length && JSON.stringify(a) === JSON.stringify(b.slice(0, a.length))) { out.push([[...path], { '+': b.slice(a.length) }]); return out; }
    if (JSON.stringify(a) !== JSON.stringify(b)) out.push([[...path], b]);
    return out;
  }
  function apply(o, ops) {
    for (const op of ops) {
      const p = op[0]; let t = o;
      for (let i = 0; i < p.length - 1; i++) t = t[p[i]];
      const k = p[p.length - 1];
      if (op.length === 1) { delete t[k]; continue; }
      const v = op[1];
      if (isObj(v) && Array.isArray(v['+']) && Object.keys(v).length === 1 && Array.isArray(t[k])) t[k].push(...JSON.parse(JSON.stringify(v['+'])));
      else t[k] = JSON.parse(JSON.stringify(v));
    }
    return o;
  }
  return { take, toSave, diff, apply };
})();
