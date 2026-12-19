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
  // what more would be used: today's use, plus what the machines now waiting for it would take
  const demand = all.reduce((a, e) => a + (KIND_OF(e.status) === 'starved' && missing(e).includes(item) ? needs(e, item) : 0), 0);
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
  const need = L.used + demand;
  if (need > cap * 1.05 && per > 0) { const more = Math.ceil((need - cap) / per);
    L.verdict = `All busy: ${fmt(cap)} a minute at full speed, and the machines that use it would take ${fmt(need)}. Add ${more} more ${nm(L.type).toLowerCase()}${more > 1 && !/s$/.test(nm(L.type)) ? 's' : ''}.`; L.limit = true; L.more = more; return L; }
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
// One answer first (what holds the item back, and what to do), then the
// chain from raw to finished as small steps, the limiting one marked.
let cur = null;
const KIND_WORD = { working: 'working', starved: 'waiting', blocked: 'full', power: 'no power' };
const tcss = document.createElement('style');
tcss.textContent = `.tr-ans{display:grid;grid-template-columns:44px 1fr;gap:12px;align-items:center;padding:12px 14px;border-radius:10px;background:rgba(240,176,64,.12);border:1px solid #f0b040}
.tr-ans.ok{background:rgba(124,207,106,.1);border-color:#7ccf6a}.tr-ans.bad{background:rgba(255,90,74,.1);border-color:#ff5a4a}
.tr-ans b{display:block;font-size:18px;line-height:1.25;color:var(--ink)}.tr-ans p{margin:2px 0 0;color:#d4c6aa}
.tr-chain{display:flex;align-items:stretch;gap:6px;margin:14px 0 8px}
.tr-step{flex:1 1 0;min-width:0;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.tr-step.lim{border-color:#f0b040;box-shadow:0 0 0 1px #f0b040 inset}
.tr-step .tr-n{display:flex;gap:7px;align-items:center;font-weight:600}.tr-step .tr-n span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tr-step small{display:block;color:var(--mute);font-size:12.5px;margin-top:2px}
.tr-bar{display:flex;height:6px;border-radius:3px;overflow:hidden;margin:6px 0 2px;background:rgba(255,255,255,.08)}
.tr-arr{align-self:center;color:var(--mute);font-size:18px}
.tr-key{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--mute)}.tr-key i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
@media(max-width:700px){.tr-chain{flex-direction:column;gap:0}.tr-arr{transform:rotate(90deg);font-size:13px;line-height:14px}.tr-step{padding:7px 10px}.tr-ans b{font-size:16px}}`;
document.head.appendChild(tcss);
// the one thing to tell: what holds the item back, what to do, and where to look
function answer(t) {
  const L = t.chain[t.chain.length - 1], P = t.chain[t.chain.length - 2], it = lower(L.item), m = L.makers.length, by = L.by;
  const makers = m ? plural(m, lower(L.type)) : '', users = P ? plural(2, lower(P.type)) : '';
  if (!m) return { kind: 'bad', title: `Nothing makes ${it}`, fix: P ? `Your ${users} need it. Build something that makes it.` : 'Build something that makes it.', at: P ? near(P.by.starved.length ? P.by.starved : P.makers) : null };
  if (by.power.length > m / 2 || (by.power.length && !by.working.length)) {
    const fuel = by.power.some(e => e.status === 'nofuel');
    return { kind: 'bad', title: `${by.power.length} of ${m} ${makers} have no ${fuel ? 'fuel' : 'power'}`, fix: fuel ? 'Feed them coal with inserters from a belt, or by hand.' : 'Put a power pole in reach, linked to your engines.', at: near(by.power) };
  }
  if (L.more) return { kind: 'warn', title: `Too few ${makers}`, fix: `All ${m} are busy. Build about ${L.more} more.`, at: near(by.working) };
  if (P && (by.blocked.length || by.working.length)) return { kind: 'warn', title: `${cap(it)} does not reach the ${users}`, fix: 'Enough is made. Link them with belts and inserters.', at: near(by.blocked.length ? by.blocked : P.by.starved.length ? P.by.starved : L.makers) };
  if (by.blocked.length > m / 2) return { kind: 'ok', title: `${by.blocked.length} of ${m} ${makers} are full`, fix: `Nothing takes the ${it} away. That is fine if you need no more.`, at: near(by.blocked) };
  if (by.starved.length) return { kind: 'warn', title: `${by.starved.length} of ${m} ${makers} wait for input`, fix: 'Check what feeds them.', at: near(by.starved) };
  return { kind: 'ok', title: `Nothing holds ${it} back`, fix: `${by.working.length} of ${m} ${makers} are working.`, at: near(L.makers) };
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function stepLine(L) {
  const m = L.makers.length; if (!m) return 'none built';
  const top = ['power', 'starved', 'blocked'].find(k => L.by[k].length);
  if (!top) return L.by.working.length === m ? 'all working' : `${L.by.working.length} of ${m} working`;
  const fuel = top === 'power' && L.by.power.some(e => e.status === 'nofuel');
  return `${L.by[top].length} of ${m} ${fuel ? 'no fuel' : KIND_WORD[top]}`;
}
PLUG.wins.trace = () => {
  if (!cur) return { title: 'Why so slow?', html: '<p>Pick an item in Production (O) and press Trace.</p>' };
  cur = trace(cur.item); // fresh numbers every refresh
  const last = cur.chain[cur.chain.length - 1], A = answer(cur); cur.ans = A;
  const steps = cur.chain.slice().reverse().map(L => { const m = L.makers.length;
    const bar = m ? Object.keys(L.by).filter(k => k !== 'other' && L.by[k].length).map(k => `<i style="flex:${L.by[k].length};background:${COLOR[k]}"></i>`).join('') : '';
    return `<div class="tr-step${L === last && A.kind !== 'ok' ? ' lim' : ''}"><div class="tr-n">${img(L.item, 24)}<span>${esc(nm(L.item))}</span></div>
      <div class="tr-bar">${bar}</div><small>${m ? `${m} ${esc(plural(m, lower(L.type)))} · ` : ''}${esc(stepLine(L))}</small></div>`; }).join('<span class="tr-arr">→</span>');
  const kinds = new Set(); for (const L of cur.chain) for (const k in L.by) if (k !== 'other' && L.by[k].length) kinds.add(k);
  const key = [...kinds].map(k => `<span><i style="background:${COLOR[k]}"></i>${KIND_WORD[k]}</span>`).join('');
  const rings = performance.now() - cur.at < 30000;
  return { title: `Why so slow? ${nm(cur.item)}`, html: `<div class="tr-ans ${A.kind === 'ok' ? 'ok' : A.kind === 'bad' ? 'bad' : ''}">${img(last.item, 40)}<div><b>${esc(A.title)}</b><p>${esc(A.fix)}</p></div></div>
    <div class="tr-chain">${steps}</div>${key ? `<div class="tr-key">${key}</div>` : ''}
    <div class="confirm" style="margin-top:12px">${A.at ? '<button class="btn primary" data-act="tracego">Show on map</button>' : ''}${rings ? '<button class="btn" data-act="traceoff">Hide rings</button>' : ''}</div>` };
};
PLUG.acts.push((a, e) => {
  if (a.startsWith('trace:')) { cur = trace(a.slice(6)); K.openWin('trace'); return true; }
  if (a === 'tracego' && cur) { const m = (cur.ans && cur.ans.at) || cur.chain[cur.chain.length - 1].makers[0]; if (m) { K.closeWin(); K.ui.pan = { x: m.x + (m.w || 1) / 2, y: m.y + (m.h || 1) / 2, until: performance.now() + 4000 }; cur.at = performance.now(); } return true; }
  if (a === 'traceoff') { cur = null; K.closeWin(); return true; }
  return false;
});
// a machine's own panel: trace what it makes
PLUG.entx = PLUG.entx || [];
PLUG.entx.push(e => { const m = makes(e); return m ? `<div class="confirm" style="margin-top:8px"><button class="btn sm" data-act="trace:${esc(m.item)}">Why so slow?</button></div>` : ''; });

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
// ---------- stuck machines, at a glance ----------
// Every quarter second the machines on this world are looked at. One that
// has not been seen working for 8 s is stuck: waiting for input, full, or
// without fuel or power. A machine waiting for input carries a small mark
// with what it lacks. The bottleneck view (button, N, or Production) dims
// the map and colours every machine by its state, then pans to the problem
// that stops the most machines and says what holds it back.
const STUCK = 8, WATCHED = new Set(['assembler', 'furnace', 'chem', 'lab', 'drill']);
const seen = new Map(); // id -> { since: game time last seen working (or first seen), kind, want }
function watched(e) { return WATCHED.has(e.k) || !!makes(e); }
function stateOf(e) { const k = KIND_OF(e.status); return k === 'power' && e.status === 'nofuel' ? 'fuel' : k; }
// the one item a waiting machine lacks most
function wantOf(e) {
  if (e.k === 'lab') { const t = G.tech.cur && TECH[G.tech.cur]; if (!t) return null; const k = Object.keys(t.cost).find(k => ((e.inv && e.inv[k]) || 0) < t.cost[k]); return k || null; }
  if (e.k === 'furnace') { if (e.inp) return e.inp.item; const m = makes(e); if (m) { const r = RECIPES.find(r => r.by === 'furnace' && r.out[m.item]); if (r) return Object.keys(r.in)[0]; } return null; }
  const miss = missing(e); return miss.find(k => !((e.inv && e.inv[k]) || 0)) || miss[0] || null;
}
let sT = 0;
function sample() {
  const w = curWorld(), ids = new Set();
  for (const L of w.layers) for (const e of L.ents.values()) {
    if (!watched(e)) continue; ids.add(e.id);
    const k = stateOf(e); let r = seen.get(e.id);
    if (!r) { r = { since: G.time, kind: k, want: null }; seen.set(e.id, r); }
    if (k === 'working') { r.since = G.time; r.kind = k; r.want = null; continue; }
    if (k !== r.kind && r.kind !== 'working') r.since = Math.max(r.since, G.time - STUCK / 2); // a new trouble counts from about now
    r.kind = k; r.want = k === 'starved' ? wantOf(e) : null;
  }
  for (const id of seen.keys()) if (!ids.has(id)) seen.delete(id);
}
const stuck = e => { const r = seen.get(e.id); return r && r.kind !== 'working' && r.kind !== 'other' && G.time - r.since >= STUCK ? r : null; };

// the problems, worst first: no power, no fuel, or one missing input
function problems() {
  const all = ents(), G0 = {};
  for (const e of all) {
    const r = stuck(e); if (!r || r.kind === 'blocked') continue; // full is often fine: a mall with nobody to take its output
    const key = r.kind === 'starved' ? (r.want ? 'item:' + r.want : null) : r.kind;
    if (!key) continue;
    const g = G0[key] || (G0[key] = { key, kind: r.kind, item: r.want, list: [], score: 0 });
    g.list.push(e); g.score += e.k === 'lab' ? 3 : 1; // idle labs stall research: they count for more
  }
  return Object.values(G0).sort((a, b) => b.score - a.score || b.list.length - a.list.length);
}
const near = list => { const p = G.player; let best = null, bd = 1e18; for (const e of list) { if ((e.z || 0) !== (G.player.z || 0)) continue; const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2; if (d < bd) { bd = d; best = e; } } return best || list[0]; };
const plural = (n, w) => n === 1 ? w : /s$/.test(w) ? w : /y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
const lower = it => nm(it).toLowerCase();
function whoWord(list) { const t = list[0].type; return list.every(e => e.type === t) ? lower(t) : 'machine'; }
// what to say about one problem, and where to look
function explain(g) {
  const n = g.list.length, who = plural(n, whoWord(g.list));
  if (g.kind === 'power') {
    const e = near(g.list), net = e.net >= 0 && World.nets.get(e.net);
    return { title: `${n} ${who} have no power`, cause: !net ? 'No power pole reaches them. Put one in reach, linked to your engines.' : 'Their poles reach nothing that makes power. Link them to your engines.', at: e };
  }
  if (g.kind === 'fuel') return { title: `${n} ${who} are out of fuel`, cause: 'Feed them coal with inserters from a belt, or put some in by hand.', at: near(g.list) };
  const t = trace(g.item), L = t.chain[t.chain.length - 1], it = lower(L.item), m = L.makers.length;
  const makers = m ? plural(m, lower(L.type)) : '', by = L.by;
  let cause, at;
  if (!m) { cause = `Nothing here makes ${it}. Build something that does.`; at = near(g.list); }
  else if (by.power.length > m / 2) { cause = `The ${makers} that make ${it} have no ${by.power.some(e => e.status === 'nofuel') ? 'fuel' : 'power'}.`; at = near(by.power); }
  else if (by.blocked.length >= Math.max(2, m / 4) || !L.more && by.working.length >= m / 2) {
    // made, but not carried to the machines one step down the chain
    const P = t.chain[t.chain.length - 2], them = P ? P.by.starved : g.list, who2 = P ? `the ${plural(2, lower(P.type))} that need it` : 'them';
    cause = by.blocked.length >= Math.max(2, m / 4) ? `${by.blocked.length} of ${m} ${makers} that make ${it} are full: it does not reach ${who2}. Link them with belts and inserters.` : `Enough ${it} is made, but it does not reach ${who2}. Link them with belts and inserters.`;
    at = near(by.blocked.length >= Math.max(2, m / 4) ? by.blocked : them.length ? them : g.list);
  }
  else if (L.more) { cause = `Too little ${it}: all ${m} ${makers} are busy. Build about ${L.more} more.`; at = near(by.working); }
  else { cause = `The ${makers} that make ${it} wait too${L.next ? `, for ${lower(L.next)}` : ''}.`; at = near(by.starved.length ? by.starved : L.makers); }
  return { title: `${n} ${who} ${n === 1 ? 'waits' : 'wait'} for ${lower(g.item)}`, cause, at, item: g.item };
}

// ---------- the view ----------
const NK = { on: false, list: [], i: 0, cur: null, pan: null };
const $ = id => document.getElementById(id);
const css = document.createElement('style');
css.textContent = `#neck{position:fixed;left:50%;bottom:134px;transform:translateX(-50%);width:min(440px,calc(100vw - 24px));padding:10px 12px;z-index:6;font-size:14px;color:var(--ink)}
#neck .nk-h{display:flex;gap:8px;align-items:center;font:600 12px/1.2 Barlow,sans-serif;color:var(--mute);flex-wrap:wrap;padding-right:26px}
#neck .nk-h i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px;vertical-align:-1px}
#neck b.nk-t{display:block;font-size:16px;margin:6px 0 2px}#neck .nk-c{margin:0;color:#d4c6aa;line-height:1.35}
#neck .confirm{margin-top:8px;display:flex;gap:6px}
#bNeck .nn{display:inline-block;min-width:18px;padding:0 5px;margin-right:4px;border-radius:9px;background:#f0b040;color:#1e1813;font-weight:700}
#bNeck.ok .nn{background:#5b6b4a;color:#e6efd8}#bNeck.on{border-color:var(--copper);box-shadow:0 0 0 2px var(--copper) inset}
body.touch #neck{bottom:196px}@media (max-width:700px){#neck{bottom:96px}body.touch #neck{bottom:192px}}`;
document.head.appendChild(css);
const card = document.createElement('div'); card.id = 'neck'; card.className = 'card'; card.hidden = true; document.body.appendChild(card);
const btn = document.createElement('button'); btn.className = 'btn'; btn.id = 'bNeck'; btn.hidden = true; btn.dataset.tip = 'Bottlenecks: machines that are stuck, and why';
const menu = $('menu'); if (menu) menu.insertBefore(btn, $('bInv') ? $('bInv').nextSibling : null);
btn.addEventListener('click', ev => { ev.stopPropagation(); toggleView(); });
const LEGEND = [['working', 'working'], ['starved', 'waiting'], ['blocked', 'full'], ['power', 'no power or fuel']];
function show() {
  const p = NK.list[NK.i];
  NK.cur = p ? explain(p) : null;
  const legend = LEGEND.map(([k, t]) => `<span><i style="background:${COLOR[k]}"></i>${t}</span>`).join('');
  card.innerHTML = `<button class="tx" data-nk="off" aria-label="Close">×</button><div class="nk-h">${legend}</div>` + (NK.cur
    ? `<b class="nk-t">${esc(NK.cur.title)}</b><p class="nk-c">${esc(NK.cur.cause)}</p><div class="confirm">${NK.cur.item ? `<button class="btn sm" data-nk="why">Why?</button>` : ''}${NK.list.length > 1 ? `<button class="btn sm" data-nk="next">Next (${NK.i + 1} of ${NK.list.length})</button>` : ''}</div>`
    : '<b class="nk-t">Nothing is stuck</b><p class="nk-c">Every machine is working, or full with nothing waiting for what it makes.</p>');
  card.hidden = false;
  const at = NK.cur && NK.cur.at;
  // step back a little so the problem shows with what is around it; the zoom comes back on close
  if (at && !K.ui.zoomHome) K.ui.zoomHome = cam.zoom;
  NK.pan = at ? { x: at.x + (at.w || 1) / 2, y: at.y + (at.h || 1) / 2, zoom: Math.min(K.ui.zoomHome || cam.zoom, 0.7), t0: performance.now(), until: performance.now() + 1500 } : null;
  if (NK.pan) K.ui.pan = NK.pan;
}
function toggleView(on = !NK.on) {
  NK.on = on; btn.classList.toggle('on', on);
  if (!on) { card.hidden = true; NK.cur = NK.pan = null; if (K.ui.pan && K.ui.pan.zoom) K.ui.pan.until = 0; return; }
  if (K.ui.win) K.closeWin();
  sample(); NK.list = problems(); NK.i = 0; show();
}
card.addEventListener('click', ev => {
  const b = ev.target.closest('[data-nk]'); if (!b) return; ev.stopPropagation();
  const a = b.dataset.nk;
  if (a === 'off') toggleView(false);
  else if (a === 'next') { NK.list = problems(); NK.i = (NK.i + 1) % Math.max(1, NK.list.length); show(); }
  else if (a === 'why' && NK.cur) { cur = trace(NK.cur.item); K.openWin('trace'); }
});
window.addEventListener('keydown', e => {
  if (!K.ui.started || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.key === 'n' || e.key === 'N') { if (!btn.hidden) toggleView(); }
  else if (e.key === 'Escape' && NK.on && !K.ui.win) toggleView(false);
});
// a controller closes the view with B
let padB = false;
function padClose() { const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null; const b = !!(gp && gp.buttons[1] && gp.buttons[1].pressed); if (b && !padB && NK.on && !K.ui.win) toggleView(false); padB = b; }
// the Production window opens the view too (the way in for a controller)
PLUG.statsTop = () => btn.hidden ? '' : `<div class="confirm" style="margin:0 0 10px"><button class="btn primary" data-act="neck">Show bottlenecks</button><span style="color:var(--mute);font-size:13px;align-self:center">${stuckCount()} stuck</span></div>`;
PLUG.acts.push(a => { if (a === 'neck') { K.closeWin(); toggleView(true); return true; } return false; });
let nCount = 0;
function stuckCount() { return nCount; }
let lastLabel = '';
PLUG.frame.push(dt => {
  const off = K.ui.demo || K.ui.gym || K.ui.system || G.flight || !curWorld();
  if (off) { if (NK.on) toggleView(false); if (!btn.hidden) btn.hidden = true; return; }
  sT += dt;
  if (sT >= 0.25) {
    sT = 0; sample();
    let n = 0, m = 0; for (const e of ents()) { if (!watched(e)) continue; m++; const r = stuck(e); if (r && r.kind !== 'blocked') n++; }
    nCount = n;
    const want = m >= 4 || NK.on; if (btn.hidden === want) btn.hidden = !want;
    const label = `<span class="nn">${n}</span>stuck<span class="kh"> (N)</span>`;
    if (label !== lastLabel) { lastLabel = label; btn.innerHTML = label; btn.classList.toggle('ok', !n); }
  }
  padClose();
  // keep looking at the problem until the player walks
  if (NK.pan) { if (K.ui.pan !== NK.pan) NK.pan = null; else { const now = performance.now(); NK.pan.until = now + 800; if (NK.pan.zoom && now - NK.pan.t0 > 1500) delete NK.pan.zoom; } } // then the player may zoom as they like
});

// ---------- drawing ----------
function box(e, S) {
  const w = (e.w || BUILD[e.type].w || 1), h = (e.h || BUILD[e.type].h || 1);
  return [(e.x - cam.x) * S + CW / 2, (e.y - cam.y) * S + CH / 2, w * S, h * S];
}
function itemMark(x, y, q, item, col) {
  ctx.fillStyle = 'rgba(20,14,10,.82)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, q, q, q * 0.22) : ctx.rect(x, y, q, q); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, q * 0.07); ctx.stroke();
  if (item) try { ctx.drawImage(icon(item), x + q * 0.12, y + q * 0.12, q * 0.76, q * 0.76); } catch (x) { /* no icon */ }
}
PLUG.draw.push(() => {
  if (K.ui.demo || K.ui.gym || K.ui.system || G.flight) return;
  const S = 32 * cam.zoom, z = G.player.z || 0, t = performance.now() / 1000;
  const vis = [];
  for (const e of G.planet.ents.values()) {
    if ((e.z || 0) !== z || !watched(e)) continue;
    const b = box(e, S); if (b[0] + b[2] < 0 || b[1] + b[3] < 0 || b[0] > CW || b[1] > CH) continue;
    vis.push([e, b]);
  }
  ctx.save();
  if (NK.on) {
    // dim the map; each machine is a block of the colour of its state
    ctx.fillStyle = 'rgba(12,9,7,.58)'; ctx.fillRect(0, 0, CW, CH);
    for (const [e, [x, y, w, h]] of vis) {
      const r = seen.get(e.id), k = !r ? 'other' : r.kind === 'working' || stuck(e) ? (r.kind === 'fuel' ? 'power' : r.kind) : 'working';
      const col = COLOR[k] || COLOR.other;
      ctx.globalAlpha = k === 'working' ? 0.28 : 0.45; ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
      ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, 2.5 * cam.zoom); ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      if (k === 'starved' && r.want && S >= 8) { const q = Math.max(14, Math.min(w, h) * 0.55); itemMark(x + (w - q) / 2, y + (h - q) / 2, q, r.want, col); }
    }
    // the machine the card is about
    const at = NK.cur && NK.cur.at;
    if (at && (at.z || 0) === z) { const [x, y, w, h] = box(at, S), p = 4 + 3 * Math.sin(t * 5);
      ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - p, y - p, w + 2 * p, h + 2 * p, 8) : ctx.rect(x - p, y - p, w + 2 * p, h + 2 * p); ctx.stroke(); }
  } else if (S >= 14) {
    // the everyday marks: what a stuck machine waits for, in its corner
    for (const [e, [x, y, w, h]] of vis) {
      const r = stuck(e); if (!r || r.kind !== 'starved' || !r.want || e.k === 'drill') continue;
      const q = Math.max(13, Math.min(w, h) * 0.36);
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 3 + e.x); itemMark(x + S * 0.1, y + S * 0.1, q, r.want, COLOR.starved);
    }
  }
  ctx.restore();
});
K.bottlenecks = { problems: () => (sample(), problems().map(explain)), toggle: toggleView };
K.trace = trace;
K.traceOpen = item => { cur = trace(item); K.openWin('trace'); };
}
