// ============================================================
// Bottleneck finder: "why is this slow?"
//
// Pick an item (Production window, or Trace on a machine's panel). The
// trace looks at every machine on this world that makes it: how many
// work, how many wait for input, how many are full or out of fuel or
// power. Where most wait for an input, it follows that input up the
// chain, and stops at the link that holds the rest back. It names that
// link and how many more machines would let it keep up. The machines of
// the chain are ringed on the map for half a minute: green working,
// amber waiting for input, blue full, red without fuel or power.
// Reads the game only; changes nothing. Loaded after ui.js.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, PLUG = K.PLUG, esc = K.esc, img = K.img, nm = K.name;
const fmt = v => v >= 100 ? Math.round(v).toLocaleString() : v >= 10 ? v.toFixed(1) : v.toFixed(2);
const BAD = { nofuel: 'fuel', nopower: 'power', nopole: 'power', flooded: 'power', dry: 'power' };
const KIND_OF = s => s === 'working' ? 'working' : s === 'noinput' || s === 'idle' ? 'starved' : s === 'blocked' || s === 'notarget' ? 'blocked' : BAD[s] ? 'power' : 'other';
const COLOR = { working: '#7ccf6a', starved: '#f0b040', blocked: '#6fb2ff', power: '#ff5a4a', other: '#b4a387' };

function ents() { const out = []; for (const L of curWorld().layers) for (const e of L.ents.values()) out.push(e); return out; }
// what a drill digs: the most common ore under it
function drillItem(e) {
  const P = curWorld().layers[-(e.z || 0)] || G.planet, n = {};
  try { for (const [x, y] of drillArea(e)) { const k = P.idx(x, y); if (P.ore[k] && P.amt[k] > 0 && ORE[P.ore[k]]) n[ORE[P.ore[k]]] = (n[ORE[P.ore[k]]] || 0) + 1; } } catch (x) { return null; }
  let best = null; for (const k in n) if (!best || n[k] > n[best]) best = k; return best;
}
const speedOf = e => (BUILD[e.type].speed || 1) * (1 + ((e.boost && e.boost.speed) || 0));
// what e makes, and how fast at full speed (a minute)
function makes(e) {
  const b = BUILD[e.type];
  if (e.k === 'drill') { const it = drillItem(e); return it ? { item: it, rate: 60 * speedOf(e), recipe: null } : null; }
  if ((e.k === 'assembler' || e.k === 'chem' || e.k === 'furnace') && e.recipe && RECIPE[e.recipe]) {
    const r = RECIPE[e.recipe], out = Object.keys(r.out)[0];
    return out ? { item: out, rate: 60 * r.out[out] * speedOf(e) / r.t, recipe: r } : null;
  }
  if (e.k === 'furnace' && e.out) return { item: e.out.item, rate: 60 * (b.speed || 1) / 3.2, recipe: null };
  return null;
}
// what e needs of item at full speed (a minute)
function needs(e, item) {
  const m = makes(e); if (!m || !m.recipe || !m.recipe.in[item]) return 0;
  return 60 * m.recipe.in[item] * speedOf(e) / m.recipe.t;
}
function missing(e) {
  const m = makes(e); if (!m || !m.recipe) return e.k === 'furnace' && e.inp ? [e.inp.item] : [];
  return Object.keys(m.recipe.in).filter(k => e.k === 'furnace' ? !e.inp || e.inp.item !== k || e.inp.n < m.recipe.in[k] : (e.inv && e.inv[k] || 0) < m.recipe.in[k]);
}
function rates(item) { const r = flowTable('10m', G.player.w).rows.find(o => o.item === item); return r ? { made: r.made, used: r.used } : { made: 0, used: 0 }; }

// one link: the makers of item and what holds them
function link(item, all) {
  const makers = all.filter(e => { const m = makes(e); return m && m.item === item; });
  const by = { working: [], starved: [], blocked: [], power: [], other: [] };
  for (const e of makers) by[KIND_OF(e.status)].push(e);
  const cap = makers.reduce((a, e) => a + makes(e).rate, 0), per = makers.length ? cap / makers.length : 0;
  const demand = all.reduce((a, e) => a + needs(e, item), 0);
  const L = { item, makers, by, cap, per, demand, ...rates(item), type: makers[0] && makers[0].type };
  const n = makers.length, top = Object.keys(by).sort((a, b) => by[b].length - by[a].length)[0];
  if (!n) { L.verdict = `Nothing on this world makes ${nm(item).toLowerCase()}.`; L.limit = true; return L; }
  if (top === 'power' && by.power.length) { const f = by.power.filter(e => e.status === 'nofuel').length;
    L.verdict = `${by.power.length} of ${n} ${f >= by.power.length / 2 ? 'have no fuel' : 'have no power'}. That holds ${nm(item).toLowerCase()} back.`; L.limit = true; return L; }
  if (top === 'starved' && by.starved.length) {
    const tally = {}; for (const e of by.starved) for (const k of missing(e)) tally[k] = (tally[k] || 0) + 1;
    const want = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
    L.verdict = `${by.starved.length} of ${n} wait for input${want ? `, most for ${nm(want).toLowerCase()}` : ''}.`; L.next = want; return L;
  }
  if (top === 'blocked' && by.blocked.length) { L.verdict = `${by.blocked.length} of ${n} are full: nothing takes ${nm(item).toLowerCase()} away fast enough. What uses it is the limit, or nothing needs more.`; L.limit = true; return L; }
  // most of them work
  const need = Math.max(demand, L.used);
  if (need > cap * 1.05 && per > 0) { const more = Math.ceil((need - cap) / per);
    L.verdict = `All busy: ${fmt(cap)} a minute at full speed, and the machines that use it could take ${fmt(need)}. Add ${more} more ${nm(L.type).toLowerCase()}${more > 1 && !/s$/.test(nm(L.type)) ? 's' : ''}.`; L.limit = true; L.more = more; return L; }
  L.verdict = `${by.working.length} of ${n} working, ${fmt(L.made)} a minute made. This link keeps up.`; L.limit = true; return L;
}
function trace(item) {
  const all = ents(), chain = [], seen = new Set();
  let it = item;
  while (it && !seen.has(it) && chain.length < 7) { seen.add(it); const L = link(it, all); chain.push(L); it = L.limit ? null : L.next; }
  // makers full while the machines after them wait for it: what carries it between them is the limit
  const last = chain[chain.length - 1], prev = chain[chain.length - 2];
  if (prev && last.by.blocked.length > last.makers.length / 2) last.verdict = `${last.by.blocked.length} of ${last.makers.length} ${nm(last.type).toLowerCase()}s are full while the ${nm(prev.type).toLowerCase()}s wait for ${nm(last.item).toLowerCase()}: what carries it between them is the limit. Check that belts reach them and add inserters.`;
  return { item, chain, at: performance.now() };
}

// ---------- window ----------
let cur = null;
PLUG.wins.trace = () => {
  if (!cur) return { title: 'Bottleneck', html: '<p>Pick an item in Production (O) and press Trace.</p>' };
  cur = trace(cur.item); // fresh numbers every refresh
  const last = cur.chain[cur.chain.length - 1];
  const chip = (k, n) => n ? `<span class="un" style="border-color:${COLOR[k]}"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${COLOR[k]};margin-right:5px"></i>${n} ${k === 'working' ? 'working' : k === 'starved' ? 'waiting for input' : k === 'blocked' ? 'full' : k === 'power' ? 'no fuel or power' : 'other'}</span>` : '';
  const rows = cur.chain.map((L, i) => `<div class="fact" style="${L === last ? 'border:1px solid var(--copper);border-radius:8px;padding:8px' : ''}">${img(L.item, 34)}<div><b>${i ? '↑ ' : ''}${esc(nm(L.item))}</b>
    <small>${L.makers.length ? `${L.makers.length} ${esc(nm(L.type).toLowerCase())}${L.makers.length > 1 ? 's' : ''} · made ${fmt(L.made)}/min · used ${fmt(L.used)}/min · full speed ${fmt(L.cap)}/min` : ''}</small>
    <div class="uns" style="margin:4px 0">${Object.keys(L.by).map(k => chip(k, L.by[k].length)).join('')}</div>
    <small style="color:${L === last ? 'var(--ink, #f3e6c8)' : 'var(--mute)'}">${esc(L.verdict)}</small></div></div>`).join('');
  return { title: `Why ${nm(cur.item).toLowerCase()}?`, html: `<p style="margin:0 0 10px;color:#d4c6aa">From ${esc(nm(cur.item).toLowerCase())} up its chain to the link that holds it back. The machines are ringed on the map: green working, amber waiting for input, blue full, red without fuel or power.</p>${rows}
    <div class="confirm" style="margin-top:10px">${last.makers.length ? '<button class="btn primary" data-act="tracego">Show me the limit</button>' : ''}<button class="btn" data-act="traceoff">Clear the rings</button></div>` };
};
PLUG.acts.push((a, e) => {
  if (a.startsWith('trace:')) { cur = trace(a.slice(6)); K.openWin('trace'); return true; }
  if (a === 'tracego' && cur) { const L = cur.chain[cur.chain.length - 1], m = L.makers[0]; if (m) { K.closeWin(); K.ui.pan = { x: m.x + (m.w || 1) / 2, y: m.y + (m.h || 1) / 2, until: performance.now() + 4000 }; cur.at = performance.now(); } return true; }
  if (a === 'traceoff') { cur = null; K.closeWin(); return true; }
  return false;
});
// a machine's own panel: trace what it makes
PLUG.entx = PLUG.entx || [];
PLUG.entx.push(e => { const m = makes(e); return m ? `<div class="confirm" style="margin-top:8px"><button class="btn sm" data-act="trace:${esc(m.item)}">Why so slow? Trace ${esc(nm(m.item).toLowerCase())}</button></div>` : ''; });

// ---------- rings on the map ----------
PLUG.draw = PLUG.draw || [];
PLUG.draw.push(() => {
  if (!cur || performance.now() - cur.at > 30000 || K.ui.demo) return;
  const S = 32 * cam.zoom, z = G.player.z || 0;
  ctx.save(); ctx.lineWidth = Math.max(2, 3 * cam.zoom);
  for (const L of cur.chain) for (const k in L.by) for (const e of L.by[k]) {
    if ((e.z || 0) !== z || !G.planet.ents.has(e.id)) continue;
    const w = (e.w || BUILD[e.type].w || 1), h = (e.h || BUILD[e.type].h || 1), x = (e.x - cam.x) * S + CW / 2, y = (e.y - cam.y) * S + CH / 2;
    if (x + w * S < 0 || y + h * S < 0 || x > CW || y > CH) continue;
    ctx.strokeStyle = COLOR[k]; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + 2, y + 2, w * S - 4, h * S - 4, 6) : ctx.rect(x + 2, y + 2, w * S - 4, h * S - 4); ctx.stroke();
  }
  ctx.restore();
});
K.trace = trace;
K.traceOpen = item => { cur = trace(item); K.openWin('trace'); };
}
