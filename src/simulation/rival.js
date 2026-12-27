// ============================================================
// Rivals and war. Every planet has a rival civilization that grows on its
// own clock, claims land and climbs the ages. Meet it, trade with it, sign
// treaties, or fight it. Win a war and wipe it out or assimilate it (its
// production and tech become yours). Lose one and you are assimilated.
// A peaceful path through trade and treaties is possible all game.
// ============================================================
'use strict';

const RIVAL_NAMES = { home: ['the Vey', '#9b6bd6'], ashen: ['the Kesh', '#e0703c'], velm: ['the Ilu', '#5fc4c9'], gorr: ['the Dravani', '#c9a23c'], nix: ['the Somm', '#8fa0ff'], moru: ['the Aune', '#6fd6c0'] };
const RIVAL = {
  growth: 0.1,                       // industry a second at age 0, times (1 + age)^1.5
  ageAt: [0, 300, 1500, 6000, 20000], // industry needed for each age
  contactTime: 1200,                 // seconds before their scouts find you anyway
  raidEvery: [100, 200],             // seconds between raids while hostile
  unitSpeed: 2.2,
};
// hostile means they raid: raids start below -40 (rivalTick), so -20 to -40 is cold, not hostile yet
// raids short of war are punishment, not conquest: a raid razes a few buildings (budget) and goes home,
// and it turns back at once if relations climb above -40 (a gift, a trade post) while it marches
const RAID = {
  truce: 1200,           // seconds without war or raids once peace is bought
  stuck: 30,             // seconds without getting closer before a raider turns back
  ransom: 500,           // goods that buy peace in a war a person is losing
  warLoss: 35,           // war score one raid can cost a person's game (G.play)
  warn: 90,              // seconds between turning hostile and the first raid
  budget: [3, 2, 4],     // buildings a raid razes before going home: 3 + 2 per rival age + 1 per earlier raid (up to 4 more)
  placedAnger: 0.01,     // relations a second for each building you put down inside their land
  overgrownAnger: 0.003, // ... and for each one their land grew over (it stood there first)
  soon: 600,             // seconds ahead the land forecast looks
};
const raidBudget = r => RAID.budget[0] + RAID.budget[1] * (r.age || 0) + Math.min(RAID.budget[2], Math.max(0, (r.raids || 1) - 1));
// the smoke their works put out a second: it grows with their industry and age, and falls when their
// works are razed (by war or storms); a climate accord holds it to the cap (links.js accordSmoke)
function rivalSmoke(r, works) {
  const want = Math.min(8, 1 + (r.age || 0) * 2), raw = r.ind * 1e-7 * (1 + r.age) * (0.25 + 0.75 * Math.min(1, works / want));
  return accordSmoke(r, raw);
}
// the claim radius their industry gives them s seconds from now (growth as now, no storms or war counted)
function claimIn(r, s) { const ind = r.ind + RIVAL.growth * Math.pow(1 + r.age, 1.5) * (r.state === 'war' ? 0.8 : 1) * s; return Math.min(42, 10 + Math.sqrt(ind) * 0.6); }
// your buildings their land will reach within RAID.soon seconds, nearest first
function landSoon(r) {
  const P = rivalWorldPlanet(r); if (!P) return { claim: r.claim, list: [] };
  const c = claimIn(r, RAID.soon), list = [];
  for (const e of yourEnts(P)) { const d = Math.hypot(e.x - r.hx, e.y - r.hy); if (d >= r.claim && d < c) list.push([d, e]); }
  list.sort((a, b) => a[0] - b[0]);
  // when each is reached: solve claim(t) = d for t
  const per = RIVAL.growth * Math.pow(1 + r.age, 1.5) * (r.state === 'war' ? 0.8 : 1);
  return { claim: c, list: list.map(([d, e]) => ({ e, inSeconds: Math.max(0, Math.round((Math.pow((d - 10) / 0.6, 2) - r.ind) / per)) })) };
}
// a raid in progress: ends when its fighters are gone; called off when relations recover (short of war)
function raidCheck(r) {
  const R = r.raid; if (!R) return;
  const left = (G.units || []).filter(u => !u.dead && u.w === r.w && u.side === 'rival');
  if (!R.recalled && r.state !== 'war' && (r.rel >= -40 || R.razed >= R.budget)) { R.recalled = r.rel >= -40 ? 'relations' : 'budget'; for (const u of left) u.home = true; }
  if (!left.length) { G.events.push({ type: 'raidover', id: r.w, razed: R.razed, why: R.recalled || 'beaten' }); r.raid = null; }
}
const REL_TEXT = r => r >= 60 ? 'friendly' : r >= 20 ? 'warm' : r > -20 ? 'wary' : r >= -40 ? 'cold' : r > -60 ? 'hostile' : 'furious';
const rivalOf = wid => G.rivals && G.rivals[wid];
const rivalAlive = r => r && !['gone', 'assimilated', 'ours'].includes(r.state);
const isRivalEnt = e => e && BUILD[e.type] && !!BUILD[e.type].rival;
function rivalWorldPlanet(r) { const w = worldOf(r.w); return w && w.layers[0]; }
function rivalHall(r) { const P = rivalWorldPlanet(r); return P && P.ents.get(r.hall); }
function hpMax(e) {
  const b = BUILD[e.type]; if (b.rival) { const r = rivalOf(e.rid); return b.hp * (1 + ((r && r.age) || 0)); }
  return b.hp || Math.round(60 * e.w * e.h + 40);
}
function hpOf(e) { return e.hp === undefined ? hpMax(e) : e.hp; }

// ---- founding a rival on a planet: far from where you start ----
function foundRival(w, at) {
  const P = w.layers[0], [name, color] = RIVAL_NAMES[w.id] || ['the Others', '#b06bd6'];
  const sx = (w.land ? w.land.x : P.W >> 1), sy = (w.land ? w.land.y : P.H >> 1);
  let spot = at || P.rivalAt || null;
  for (let tries = 0; !spot && tries < 400; tries++) {
    const a = hash2(tries, 3, w.seed) * 6.283, d = 70 + hash2(tries, 4, w.seed) * 25;
    const x = Math.round(sx + Math.cos(a) * d), y = Math.round(sy + Math.sin(a) * d);
    if (x < 12 || y < 12 || x > P.W - 18 || y > P.H - 18) continue;
    let ok = true; for (let j = -2; j < 7 && ok; j++) for (let i = -2; i < 7; i++) { const k = P.idx(x + i, y + j); if (!rivalTileOK(P, k) || P.grid[k]) { ok = false; break; } }
    if (ok) spot = [x, y];
  }
  if (!spot) return null;
  const r = { w: w.id, name, color, ind: 0, age: 0, rel: 0, contact: false, state: 'peace', treaty: null, score: 0, raidAt: 0, hx: spot[0], hy: spot[1], claim: 10, met: 0 };
  clearArea(P, spot[0] - 1, spot[1] - 1, 7, 7); rivalTilePrep(P, spot[0] - 1, spot[1] - 1, 7, 7);
  const h = P.place('rival-hall', spot[0], spot[1], 0); h.rid = w.id; h.inv = {}; r.hall = h.id;
  // a rival around another star may be ages ahead of the seed you land
  const st = typeof STAR !== 'undefined' && STAR[w.id]; if (st && !st.home) { r.age = st.rage; r.ind = RIVAL.ageAt[st.rage] + 1; }
  (G.rivals || (G.rivals = {}))[w.id] = r;
  return r;
}
function clearArea(P, x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (P.inb(x + i, y + j)) { const k = P.idx(x + i, y + j); if (P.feat[k]) { P.feat[k] = 0; if (P.z === 0) P.featGone.add(k); } } }
// a rival building near the hall, on open land
function rivalBuild(r, type, dist) {
  const P = rivalWorldPlanet(r), [w, h] = P.dims(type, 0);
  for (let t = 0; t < 60; t++) {
    const a = hash2(t, r.ind | 0, 17) * 6.283, d = dist * (0.8 + hash2(t, 9, 5) * 0.4);
    const x = Math.round(r.hx + 2 + Math.cos(a) * d), y = Math.round(r.hy + 2 + Math.sin(a) * d);
    if (!P.inb(x, y)) continue;
    let ok = true; for (let j = 0; j < h && ok; j++) for (let i = 0; i < w; i++) { if (!P.inb(x + i, y + j)) { ok = false; break; } const k = P.idx(x + i, y + j); if (!rivalTileOK(P, k) || P.grid[k]) { ok = false; break; } }
    if (!ok) continue;
    clearArea(P, x, y, w, h); rivalTilePrep(P, x, y, w, h); const e = P.place(type, x, y, 0); e.rid = r.w; return e;
  }
  return null;
}
// a ring of wall round the capital, with four gates; a few segments a build step
function rivalWalls(r, n) {
  const P = rivalWorldPlanet(r), cx = r.hx + 2.5, cy = r.hy + 2.5, R = 6.5; let made = 0;
  for (let k = 0; k < 56 && made < n; k++) {
    const a = k / 56 * 6.283; if (Math.abs(Math.sin(a * 2)) < 0.12) continue; // gates at the four points
    const x = Math.floor(cx + Math.cos(a) * R), y = Math.floor(cy + Math.sin(a) * R);
    if (!P.inb(x, y) || P.grid[P.idx(x, y)] || !rivalTileOK(P, P.idx(x, y))) continue;
    clearArea(P, x, y, 1, 1); rivalTilePrep(P, x, y, 1, 1); const e = P.place('rival-wall', x, y, 0); e.rid = r.w; made++;
  }
  return made;
}
function rivalEnts(r) { const P = rivalWorldPlanet(r); return P ? [...P.ents.values()].filter(e => isRivalEnt(e) && e.rid === r.w) : []; }
function yourEnts(P) { return [...P.ents.values()].filter(e => !isRivalEnt(e)); }
// how strong you look to them on that planet
function yourStrength(wid) {
  const w = worldOf(wid); if (!w) return 0; let s = 0;
  for (const P of w.layers) for (const e of P.ents.values()) if (!isRivalEnt(e)) s += e.w * e.h;
  return s * 2 + G.age * 400;
}

// ---- once a tick ----
function tickRivals() {
  if (!G.rivals) G.rivals = {};
  for (const w of G.worlds) if (!G.rivals[w.id] && !w.gone && !w.plat && (w.id === 'home' || w.land) && !(PLANET[w.id] && PLANET[w.id].norival) && !(G.dyson && G.dyson.planets.includes(w.id))) foundRival(w);
  const second = ((G.time * 60) | 0) % 60 === 0;
  for (const id in G.rivals) {
    const r = G.rivals[id], w = worldOf(id);
    if (!w || (G.dyson && G.dyson.planets.includes(id))) { if (rivalAlive(r)) r.state = 'gone'; continue; }
    if (r.state === 'assimilated') { if (second) tribute(r); continue; }
    if (!rivalAlive(r)) continue;
    const P = w.layers[0];
    if (!P.ents.has(r.hall)) { wipeOut(r, 'hall'); continue; }
    if (!second || r.hold) continue; // r.hold: the demo runs this rival by hand
    // growth: industry, ages, land, outposts and towers
    r.ind += RIVAL.growth * Math.pow(1 + r.age, 1.5) * (r.state === 'war' ? 0.8 : 1) * (stormActive(w) ? 0.5 : 1) * accordGrowth(r); // storms slow them too, and filters
    while (r.age < RIVAL.ageAt.length - 1 && r.ind >= RIVAL.ageAt[r.age + 1]) {
      const frac = rivalEnts(r).map(e => [e, hpOf(e) / hpMax(e)]); r.age++;
      for (const [e, f] of frac) e.hp = hpMax(e) * f;
      G.events.push({ type: 'rivalage', id });
    }
    r.claim = Math.min(42, 10 + Math.sqrt(r.ind) * 0.6);
    const mine = rivalEnts(r), outs = mine.filter(e => e.type === 'rival-outpost').length, towers = mine.filter(e => e.type === 'rival-tower').length, works = mine.filter(e => e.type === 'rival-works').length;
    if (G.time >= (r.buildAt || 0)) { // one new building at a time, slower while at war
      const before = mine.length;
      if (outs < Math.min(6, Math.floor(r.claim / 6))) rivalBuild(r, 'rival-outpost', r.claim * 0.7);
      else if (works < Math.min(8, 1 + r.age * 2)) rivalBuild(r, 'rival-works', Math.max(7, r.claim * 0.3));
      else if (towers < Math.min(8, outs + (r.state === 'war' ? 3 : 0))) rivalBuild(r, 'rival-tower', r.claim * 0.45);
      else if (r.age >= 1 || r.state === 'war') rivalWalls(r, 4);
      if (rivalEnts(r).length > before) r.buildAt = G.time + (r.state === 'war' ? 90 : 30);
    }
    r.theirSmoke = rivalSmoke(r, rivalEnts(r).filter(e => e.type === 'rival-works').length);
    climateAdd(w, r.theirSmoke, 'rival');
    // contact
    const p = G.player, here = p.w === id;
    if (!r.contact) {
      const near = here && Math.hypot(p.x - r.hx - 2.5, p.y - r.hy - 2.5) < r.claim + 30;
      const smoke = !near && (w.emit || 0) >= LINK.smokeContact; // they follow your smoke
      if (near || smoke || (G.time > RIVAL.contactTime && (id === 'home' || G.time - (r.born || (r.born = G.time)) > 300))) { r.contact = true; r.met = G.time; if (smoke) sendScouts(r); G.events.push({ type: 'contact', id, smoke }); }
      continue;
    }
    // relations drift
    // buildings their land grew over anger them less than ones you put down inside it (RAID.overgrown)
    const known = r.landKnown || (r.landKnown = {}), seen = {}, prev = r.claimPrev;
    let border = 0, placed = 0;
    for (const e of yourEnts(P)) { const d = Math.hypot(e.x - r.hx, e.y - r.hy); if (d >= r.claim) continue; border++;
      const k = e.x + ',' + e.y + ',' + e.type; if (known[k] === undefined) known[k] = prev === undefined || d >= prev ? 1 : 0; seen[k] = known[k]; if (!seen[k]) placed++; }
    r.landKnown = seen; r.claimPrev = r.claim; r.borderPlaced = placed;
    // each reason, per second, kept so the diplomacy window can show what moves them
    const why = [];
    if (placed) why.push(['Buildings you put in their land', -Math.min(0.5, placed * RAID.placedAnger)]);
    if (border - placed) why.push(['Your buildings their land grew over', -Math.min(0.2, (border - placed) * RAID.overgrownAnger)]);
    const sm = smokeAnger(w); if (sm >= 0.001) why.push(['Your smoke', -sm]);
    // climate damage angers them only for your share of the smoke lately: what they put out themselves is theirs
    const cl = w.climate || 0, share = climateShare(w); if (cl > 40 && share > 0.005) why.push(['Climate damage', -(cl - 40) * 0.004 * share]);
    if (typeof aiPath === 'function' && aiPath() === 'rsi') why.push(['Your self-improving AI', -0.03]);
    if (r.treaty) why.push([r.treaty === 'alliance' ? 'Alliance' : 'Pact', 0.02]);
    if (r.accord) why.push(['Climate accord', ACCORD.rel]);
    let d = why.reduce((s, x) => s + x[1], 0);
    r.why = why; r.settle = Math.max(-100, Math.min(100, d / LINK.cool)); // where relations drift to, left alone
    d += (0 - r.rel) * LINK.cool; // tempers cool slowly
    if (r.state !== 'war') r.rel = Math.max(-100, Math.min(100, r.rel + d));
    r.border = border;
    // war: declared by them when furious (a pact holds unless relations hit the floor)
    tickAccord(r, w);
    if (r.state !== 'war' && (r.rel <= -60 && !r.treaty || r.rel <= -90) && !(G.time < r.truce)) declareWar(r, 'them');
    // raids while hostile or at war
    // they strike when you are weak: a blackout or a storm brings the next raid forward
    // turning hostile: they say so first, and the first raid waits RAID.warn seconds (time to answer)
    const hostile = r.state === 'war' || r.rel < -40 && !(G.time < r.truce);
    if (hostile && !r.wasHostile && r.state !== 'war' && !r.surrender) { r.raidAt = Math.max(r.raidAt || 0, G.time + RAID.warn); r.warnedAt = G.time; G.events.push({ type: 'ultimatum', id, in: RAID.warn, rel: r.rel }); }
    if (!hostile && r.wasHostile && r.warnedAt && G.time < r.raidAt) G.events.push({ type: 'ultimatum-off', id });
    r.wasHostile = hostile;
    const weak = linkWeakness(w);
    if (hostile && !r.surrender && weak && G.time - r.met > 240 && r.raidAt - G.time > LINK.weakRaid && G.time - (r.weakAt || -1e9) > LINK.weakEvery && G.time - (r.warnedAt || -1e9) >= RAID.warn) { r.raidAt = G.time + LINK.weakRaid; r.weakAt = G.time; r.weak = weak; }
    if (hostile && !r.surrender && G.time >= r.raidAt) {
      r.raidAt = G.time + RIVAL.raidEvery[0] + Math.random() * (RIVAL.raidEvery[1] - RIVAL.raidEvery[0]);
      if (r.state === 'war' || G.time - r.met > 240) raid(r);
    }
    raidCheck(r);
    if (r.state === 'war' && r.peaceAsk && G.time > r.peaceAsk) { r.peaceAsk = 0; }
  }
}
// ---- diplomacy ----
const ransomFor = r => giftFor(r, RAID.ransom);
function rivalDo(id, act) {
  const r = rivalOf(id); if (!r || !r.contact || !rivalAlive(r)) return 'No such rival, or not met yet.';
  if (act === 'pact') { if (r.state === 'war') return 'Not during a war.'; if (r.rel < 0) return `They don't trust you enough yet (relations ${Math.round(r.rel)}, need 0).`; r.treaty = 'pact'; r.rel += 5; G.events.push({ type: 'treaty', id, kind: 'pact' }); return ''; }
  if (act === 'alliance') { if (r.treaty !== 'pact' && r.treaty !== 'alliance') return 'Sign a non-aggression pact first.'; if (r.rel < 60) return `Relations must reach 60 (now ${Math.round(r.rel)}).`; r.treaty = 'alliance'; G.events.push({ type: 'treaty', id, kind: 'alliance' }); return ''; }
  if (act === 'union') {
    if (r.treaty !== 'alliance') return 'Only allies can unite.'; if (r.rel < 90) return `Relations must reach 90 (now ${Math.round(r.rel)}).`;
    if (yourStrength(id) < r.ind * 0.5) return 'They will only join a civilization at least half as strong as theirs. Build up first.';
    assimilate(r, 'peace'); return '';
  }
  if (act === 'gift') return giveGift(r);
  if (act === 'accord') return signAccord(r);   // links.js
  if (act === 'leave-accord') return leaveAccord(r);
  if (act === 'relic') return returnRelic(r); // ruins.js
  if (act === 'war') { declareWar(r, 'you'); return ''; }
  if (act === 'peace') {
    if (r.state !== 'war') return 'You are not at war.';
    if (r.score < -10 && r.rel < -50) {
      if (!G.play) return 'They are winning and see no reason to stop.';
      const it = ransomFor(r); if (!it) return `They want ${RAID.ransom} of one good from your pockets, such as iron plates.`; // a losing war can be bought off in people's games
      invTake(G.inv, it, RAID.ransom); r.truce = G.time + RAID.truce;
    }
    r.state = 'peace'; r.treaty = null; r.rel = Math.max(r.rel, -30); r.score = 0; r.raidAt = Math.max(G.time + 300, r.truce || 0);
    for (const u of G.units) if (u.w === id) u.dead = true;
    G.events.push({ type: 'peace', id }); return '';
  }
  if (act === 'assimilate' || act === 'raze') { if (!r.surrender) return 'They have not surrendered.'; if (act === 'raze') wipeOut(r, 'raze'); else assimilate(r, 'war'); return ''; }
  if (act === 'attack') { const n = sendSquads(id); return n ? '' : 'No trained squads here: build barracks and feed them rifle rounds and iron.'; }
  return 'Unknown action.';
}
function declareWar(r, by) {
  if (r.state === 'war') return;
  const cause = by === 'you' && G.time < (r.cause || 0); // they walked out of the climate accord: the others see why
  if (r.accord) endAccord(r, 'war');
  delete r.truce; r.state = 'war'; r.treaty = null; r.score = 0; r.surrender = false; r.raidAt = G.time + (by === 'you' ? 90 : 20); r.rel = Math.min(r.rel, -60);
  if (by === 'you' && !cause) for (const k in G.rivals) if (k !== r.w && rivalAlive(G.rivals[k])) G.rivals[k].rel -= 15; // others take note
  if (!ui_isDemo()) keepPrewar();
  G.events.push({ type: 'war', id: r.w, by, ...(cause ? { cause: true } : {}) });
}
// the last autosave before the war, to go back to if it is lost; kept in memory too, for a browser with no room left
let prewarCopy = null;
function keepPrewar() {
  try { prewarCopy = localStorage.getItem('kardashev-save'); if (prewarCopy) localStorage.setItem('kardashev-save-prewar', prewarCopy); } catch (x) { /* the copy in memory is left */ }
}
// that copy as save data, or null when there is none of this game
function prewarData() {
  let stored = null; try { stored = localStorage.getItem('kardashev-save-prewar'); } catch (x) { /* no storage */ }
  for (const s of [prewarCopy, stored]) try { const d = s && JSON.parse(unpackSave(s)); if (d && d.seed === G.seed && !d.lost) return d; } catch (x) { /* a damaged copy: try the other */ }
  return null;
}
const ui_isDemo = () => !!(window.KARDASHEV && window.KARDASHEV.ui && window.KARDASHEV.ui.demo);
function warScore(r, n) {
  if (r.state !== 'war') return;
  if (n < 0 && G.play && r.raidFloor !== undefined) n = Math.min(0, Math.max(n, r.raidFloor - r.score)); // one raid can only take so much (raid)
  r.score = Math.max(-100, Math.min(100, r.score + n));
  if (r.score >= 100 && !r.surrender) { r.surrender = true; G.events.push({ type: 'surrender', id: r.w }); for (const u of G.units) if (u.w === r.w) u.dead = true; }
  if (r.score <= -100) lose(r);
}
function lose(r) { if (G.lost || ui_isDemo()) return; G.lost = { by: r.w, name: r.name, at: G.time }; G.events.push({ type: 'lost', id: r.w }); }
function wipeOut(r, how) {
  const P = rivalWorldPlanet(r); if (P) for (const e of rivalEnts(r)) { G.events.push({ type: 'fall', e: { ...e }, z: 0, w: r.w }); P.remove(e); }
  for (const u of G.units) if (u.w === r.w) u.dead = true;
  r.state = 'gone'; G.events.push({ type: 'wiped', id: r.w, how });
}
// their production and their tech become yours
function assimilate(r, how) {
  const P = rivalWorldPlanet(r);
  for (const e of rivalEnts(r)) if (e.type !== 'rival-hall') { G.events.push({ type: 'fall', e: { ...e }, z: 0, w: r.w }); P.remove(e); }
  for (const u of G.units) if (u.w === r.w) u.dead = true;
  r.state = 'assimilated'; r.how = how; r.treaty = null; r.surrender = false;
  ruinsAssimilated(r); // the relics they dug are yours (ruins.js)
  const h = rivalHall(r); if (h) { h.hp = hpMax(h); h.inv = h.inv || {}; }
  // their scholars: the cheapest research you can do now, done
  const got = [];
  // (never a choice between two paths, which stays yours to make, nor a repeating research; an age they bring you into counts as reached)
  for (let i = 0; i < 2 + r.age; i++) { const t = TECHS.filter(t => techAvailable(t) && !t.excl && !t.repeat).sort((a, b) => a.units - b.units)[0]; if (!t) break; techDone(t.id); got.push(t.name); }
  r.techs = got;
  G.events.push({ type: 'assimilated', id: r.w, how, techs: got });
}
const TRIBUTE = [['iron-plate', 'copper-plate', 'coal', 'stone-brick'], ['steel-plate', 'iron-gear', 'circuit', 'plastic'], ['processor', 'relay-board', 'battery', 'steel-plate'], ['low-density-structure', 'rocket-fuel', 'processor', 'battery'], ['tungsten-plate', 'processor', 'low-density-structure', 'rocket-control-unit']];
// an assimilated rival's capital ships goods: inserters can take them out
function tribute(r) {
  const h = rivalHall(r); if (!h) return; h.inv = h.inv || {};
  if (((G.time | 0) % 10) !== 0) return;
  const list = TRIBUTE[Math.min(r.age, TRIBUTE.length - 1)];
  for (const it of list) if ((h.inv[it] || 0) < 400) invAdd(h.inv, it, 2 + r.age * 2);
}
// trade posts sell what they hold and fill with what the rival sells
const TRADE_VALUE = it => ORE_ITEMS.has(it) || ['wood', 'stone', 'coal'].includes(it) ? 1 : /plate|brick/.test(it) ? 2 : (RECIPE[it] && Object.keys(RECIPE[it].in).length > 2) ? 8 : 4;
const ORE_ITEMS = new Set(['iron-ore', 'copper-ore', 'stone', 'coal', 'quartz', 'tungsten-ore', 'ice', 'uranium-ore', 'lithium-ore']);
function tickTradePost(e, P) {
  if (((G.time * 60) | 0) % 600 !== 0) return;
  const wid = curWorldIdOf(P), r = rivalOf(wid);
  if (!r || !r.contact || !rivalAlive(r) || r.state === 'war') { e.status = r && r.state === 'war' ? 'atwar' : 'nopartner'; return; }
  let value = 0, n = 0;
  for (const it of Object.keys(e.inv)) { while (e.inv[it] > 0 && n < 20) { invTake(e.inv, it); value += TRADE_VALUE(it); n++; } }
  if (!n) { e.status = 'idle'; return; }
  e.status = 'working';
  r.rel = Math.min(100, r.rel + Math.min(3, value * 0.04));
  const list = TRIBUTE[Math.min(r.age, TRIBUTE.length - 1)], it = list[(G.time / 10 | 0) % list.length];
  e.recv = e.recv || {}; invAdd(e.recv, it, Math.max(1, Math.floor(value * 0.6 / TRADE_VALUE(it))));
  r.traded = (r.traded || 0) + value;
}

// ---- units: raiders and your squads ----
let unitId = 1;
function spawnUnit(o) { while (G.units.some(u => u.id === unitId)) unitId++; const u = { id: unitId++, z: 0, cd: 0, ...o, max: o.hp }; G.units.push(u); return u; }
function raid(r) {
  const P = rivalWorldPlanet(r), yours = yourEnts(P); if (!yours.length) return;
  const cx = r.hx + 2.5, cy = r.hy + 2.5;
  const tgt = yours.reduce((b, e) => { const d = Math.hypot(e.x - cx, e.y - cy); return !b || d < b.d ? { e, d } : b; }, null).e;
  // raids grow with their age and with every raid before: columns come from more than one side
  r.raids = (r.raids || 0) + 1;
  r.raidFloor = r.score - RAID.warLoss; // people's games: a war lost takes at least three raids, so there is time to answer
  const n = Math.min(36, 4 + r.age * 3 + Math.min(5, r.raids - 1) * 2 + (r.state === 'war' ? 4 : 0)), hp = 40 * raiderTough(r.age), dmg = 5 * Math.pow(1 + r.age, 1.5);
  const kind = ['spear', 'rifle', 'motor', 'drone', 'drone'][Math.min(4, r.age)];
  const a = Math.atan2(tgt.y - cy, tgt.x - cx), cols = n >= 18 ? 3 : n >= 9 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const c = i % cols, fa = a + (c - (cols - 1) / 2) * 0.55, j = (i / cols) | 0;
    spawnUnit({ w: r.w, side: 'rival', kind, x: cx + Math.cos(fa) * 5 + (j % 3) * 0.7, y: cy + Math.sin(fa) * 5 + ((j / 3) | 0) * 0.7, hp, dmg, age: r.age, flank: fa });
  }
  const budget = r.state === 'war' ? 0 : raidBudget(r);
  r.raid = { at: G.time, n, razed: (r.raid && r.raid.razed) || 0, budget: ((r.raid && r.raid.budget) || 0) + budget, recalled: null };
  G.events.push({ type: 'raid', id: r.w, n, x: tgt.x, y: tgt.y, cols, weak: r.weak || null, budget }); r.weak = null;
}
function squadStats() {
  const k = G.tech.done['combat-drones'] ? 6 : G.tech.done['motor-columns'] ? 2.5 : 1;
  return { hp: 60 * k, dmg: 8 * k * (typeof aiMachineBonus === 'function' ? aiMachineBonus() : 1), kind: k >= 6 ? 'drone' : k > 1 ? 'motor' : 'militia' };
}
function squadCost() { const c = { 'rounds': 20, 'iron-plate': 10 }; if (G.tech.done['combat-drones']) c.drone = 2; else if (G.tech.done['motor-columns']) c['engine-unit'] = 2; return c; }
function tickBarracks(e, P) {
  if ((e.garrison || 0) >= 10) { e.status = 'garrisonfull'; return; }
  const c = squadCost();
  if (!(e.prog > 0)) { if (Object.keys(c).some(k => (e.inv[k] || 0) < c[k])) { e.status = 'noinput'; return; } for (const k in c) invTake(e.inv, k, c[k]); e.prog = 1e-6; }
  e.status = 'working'; e.prog += TICK / BUILD[e.type].t;
  if (e.prog >= 1) { e.prog = 0; e.garrison = (e.garrison || 0) + 1; }
}
function sendSquads(wid) {
  const w = worldOf(wid); if (!w) return 0; const P = w.layers[0], s = squadStats(); let n = 0;
  for (const e of P.ents.values()) if (e.k === 'barracks' && e.garrison > 0) { for (let i = 0; i < e.garrison; i++) { spawnUnit({ w: wid, side: 'you', x: e.x + 2 + (i % 3 - 1) * 0.7, y: e.y + 4.3 + (i / 3 | 0) * 0.6, hp: s.hp, dmg: s.dmg, kind: s.kind }); n++; } e.garrison = 0; }
  if (n) G.events.push({ type: 'attack', id: wid, n });
  return n;
}
const WAR_SHOTS = [], WAR_BLASTS = [];
// fireballs where buildings fall and machines die: drawn by render.js, gone in a second or two
function blast(w, x, y, size) { if (WAR_BLASTS.length < 120) WAR_BLASTS.push({ w, x, y, size, t: 0, seed: Math.random() * 1e4 }); }
function shoot(w, x1, y1, x2, y2, col) { if (WAR_SHOTS.length < 300) WAR_SHOTS.push({ w, x1, y1, x2, y2, t: 0.15, col }); }
function entCenter(e) { return [e.x + e.w / 2, e.y + e.h / 2]; }
function distToEnt(x, y, e) { const dx = Math.max(e.x - x, 0, x - (e.x + e.w)), dy = Math.max(e.y - y, 0, y - (e.y + e.h)); return Math.hypot(dx, dy); }
function damageEnt(P, e, n, wid) {
  e.hp = hpOf(e) - n; if (e.hp > 0) return;
  const rival = isRivalEnt(e), r = rivalOf(rival ? e.rid : wid);
  // a fallen capital means surrender: it stands, so it can be taken over
  if (e.type === 'rival-hall' && r && r.state === 'war') { e.hp = 1; warScore(r, 100); return; }
  blast(wid, e.x + e.w / 2, e.y + e.h / 2, Math.max(1, e.w));
  G.events.push({ type: 'fall', e: { ...e }, z: e.z, w: wid }); G.events.push({ type: 'warhit', w: wid, x: e.x + e.w / 2, y: e.y + e.h / 2, rival });
  // your losses leave a plan behind, so builder drones can put them back
  if (!rival && G.tech.done['builder-swarms'] && ITEMS[e.type] && ITEMS[e.type].place && !BUILD[e.type].link) G.ghosts.push({ id: 1e6 + (G.time * 1000 | 0) + e.id, w: wid, z: e.z, t: e.type, x: e.x, y: e.y, d: placeDir(e), r: e.recipe, q: e.req });
  P.remove(e); dropPair(e);
  if (!rival && r && r.raid) r.raid.razed++;
  if (r) { if (rival) warScore(r, e.type === 'rival-hall' ? 100 : e.type === 'rival-outpost' ? 15 : e.type === 'rival-works' ? 10 : e.type === 'rival-wall' ? 1 : 6); else warScore(r, -Math.min(8, 0.6 * e.w * e.h + 0.5)); }
}
function tickWar() {
  if (!G.units) G.units = [];
  for (let i = WAR_SHOTS.length - 1; i >= 0; i--) if ((WAR_SHOTS[i].t -= TICK) <= 0) WAR_SHOTS.splice(i, 1);
  for (let i = WAR_BLASTS.length - 1; i >= 0; i--) if ((WAR_BLASTS[i].t += TICK) > 1.6) WAR_BLASTS.splice(i, 1);
  for (const u of G.units) {
    if (u.dead) continue;
    const w = worldOf(u.w); if (!w) { u.dead = true; continue; }
    const P = w.layers[0], r = rivalOf(u.w);
    if (u.scout) { if (r) tickScout(u, r); else u.dead = true; continue; } // scouts only look
    if (r && r.surrender) { u.dead = true; continue; } // the fighting stops
    u.cd -= TICK;
    // called home (raid over): walk back to the capital, fighting nobody, and go in
    if (u.home && r) { unitStepFree(u, r.hx + 2.5, r.hy + 2.5); if (Math.hypot(u.x - r.hx - 2.5, u.y - r.hy - 2.5) < 3) u.dead = true; continue; }
    // the nearest enemy unit in reach comes first
    let foe = null, fd = 1e9;
    for (const v of G.units) if (!v.dead && !v.scout && v.w === u.w && v.side !== u.side) { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < fd) { fd = d; foe = v; } }
    if (foe && fd < 1.6) { u.tx = foe.x; u.ty = foe.y; if (u.cd <= 0) { u.cd = 1; foe.hp -= u.dmg; shoot(u.w, u.x, u.y, foe.x, foe.y, u.side === 'you' ? '#ffe08a' : '#d68bff'); if (foe.hp <= 0) { foe.dead = true; if (r && foe.side === 'rival') warScore(r, 1); } } continue; }
    // otherwise a building: raiders go for yours, your squads for theirs
    let tgt = u.tgt && P.ents.get(u.tgt);
    if (!tgt || (u.side === 'rival') === isRivalEnt(tgt) || (u.side === 'you' && tgt.rid !== u.w)) {
      tgt = null; let bd = 1e9;
      for (const e of P.ents.values()) { if (u.side === 'rival' ? isRivalEnt(e) : !(isRivalEnt(e) && e.rid === u.w)) continue; const d = distToEnt(u.x, u.y, e) + (u.side === 'you' && e.type === 'rival-hall' ? 8 : 0); if (d < bd) { bd = d; tgt = e; } }
      if (foe && fd < 8 && (!tgt || fd < bd)) tgt = null;
      u.tgt = tgt ? tgt.id : 0;
    }
    if (!tgt && foe) { unitStep(u, foe.x, foe.y, P); continue; }
    if (!tgt) { if (u.side === 'rival' && r) { unitStep(u, r.hx + 2.5, r.hy + 2.5, P); if (Math.hypot(u.x - r.hx - 2.5, u.y - r.hy - 2.5) < 3) u.dead = true; } continue; }
    if (distToEnt(u.x, u.y, tgt) < 1.1) { [u.tx, u.ty] = entCenter(tgt); if (u.cd <= 0) { u.cd = 1; const [cx, cy] = entCenter(tgt); shoot(u.w, u.x, u.y, cx, cy, u.side === 'you' ? '#ffe08a' : '#d68bff'); damageEnt(P, tgt, u.dmg, u.w); } }
    else {
      const [cx, cy] = entCenter(tgt); unitStep(u, cx, cy, P);
      // people's games: raiders that get no closer (deep water in the way) go home instead of piling up at the shore
      if (G.play && u.side === 'rival') { const d = Math.hypot(u.x - cx, u.y - cy); if (u.near === undefined || u.nearTo !== tgt.id || d < u.near - 0.5) { u.near = d; u.nearTo = tgt.id; u.nearAt = G.time; } else if (G.time - u.nearAt > RAID.stuck) u.home = true; }
    }
  }
  for (const u of G.units) if (u.hp <= 0 && !u.blown) { u.blown = true; blast(u.w, u.x, u.y, u.kind === 'motor' ? 0.9 : u.kind === 'drone' ? 0.6 : 0.35); }
  if (G.units.some(u => u.dead || u.hp <= 0)) G.units = G.units.filter(u => !u.dead && u.hp > 0);
}
// walk toward a point; anything of the other side in the way gets attacked instead
function unitStep(u, tx, ty, P) {
  u.tx = tx; u.ty = ty;
  const dx = tx - u.x, dy = ty - u.y, l = Math.hypot(dx, dy); if (l < 0.05) return;
  const s = Math.min(l, RIVAL.unitSpeed * (u.kind === 'drone' ? 1.6 : u.kind === 'motor' ? 1.3 : 1) * TICK), nx = u.x + dx / l * s, ny = u.y + dy / l * s;
  const e = P.entAt(Math.floor(nx), Math.floor(ny));
  if (e && u.kind !== 'drone') {
    const enemy = u.side === 'rival' ? !isRivalEnt(e) : isRivalEnt(e) && e.rid === u.w;
    if (enemy && ['wall', 'turret', 'rival'].includes(e.k) || (enemy && u.side === 'rival')) { u.tgt = e.id; return; }
    if (['wall'].includes(e.k)) { // walk round walls of your own side
      const sx = u.x + Math.sign(dx) * s, sy = u.y + Math.sign(dy) * s;
      if (!P.entAt(Math.floor(sx), Math.floor(u.y))) { u.x = sx; return; } if (!P.entAt(Math.floor(u.x), Math.floor(sy))) { u.y = sy; return; }
    }
  }
  if (P.inb(Math.floor(nx), Math.floor(ny)) && P.tile[P.idx(Math.floor(nx), Math.floor(ny))] === T_DEEP && u.kind !== 'drone') { u.x += -dy / l * s; u.y += dx / l * s; return; }
  u.x = nx; u.y = ny;
}
// walk straight toward a point, through anything (raiders going home cross what is left)
function unitStepFree(u, tx, ty) {
  u.tx = tx; u.ty = ty; const dx = tx - u.x, dy = ty - u.y, l = Math.hypot(dx, dy); if (l < 0.05) return;
  const s = Math.min(l, RIVAL.unitSpeed * (u.kind === 'drone' ? 1.6 : u.kind === 'motor' ? 1.3 : 1) * TICK); u.x += dx / l * s; u.y += dy / l * s;
}
// raiders get tougher with every age of their rival; in people's games your towers hit harder by as much
const raiderTough = age => Math.pow(1 + 0.9 * (age || 0), 2);
const towerDmg = (e, w) => { const r = G.play && rivalOf(w.id); return BUILD[e.type].dmg * (r ? raiderTough(r.age) : 1); };
// towers on both sides, every layer tick
function tickDefences(P, w, sat, want) {
  if (!G.units) G.units = [];
  const foesOf = side => G.units.filter(u => !u.dead && !u.scout && u.w === w.id && u.side !== side);
  const rivalsU = foesOf('you'), yoursU = foesOf('rival');
  for (const e of P.ents.values()) {
    const b = BUILD[e.type];
    if (e.k === 'turret') {
      e.cd = (e.cd || 0) - TICK;
      const [cx, cy] = entCenter(e); let t = null, td = b.range;
      for (const u of rivalsU) { const d = Math.hypot(u.x - cx, u.y - cy); if (d < td) { td = d; t = u; } }
      if (!t) { e.status = b.elec || (e.inv && e.inv.rounds > 0) ? 'armed' : 'noammo'; continue; }
      if (b.elec) { want(e, b.power); if (sat(e) < 0.5) { e.status = 'nopower'; continue; } }
      else if (!(e.inv && e.inv.rounds > 0)) { e.status = 'noammo'; continue; }
      e.status = 'firing'; e.aim = Math.atan2(t.y - cy, t.x - cx);
      if (e.cd <= 0) { e.cd = b.rate; if (!b.elec) invTake(e.inv, 'rounds'); t.hp -= towerDmg(e, w); shoot(w.id, cx, cy, t.x, t.y, b.elec ? '#ff5a5a' : '#ffe08a'); if (t.hp <= 0) { t.dead = true; const r = rivalOf(w.id); if (r) warScore(r, 1); } }
    } else if (e.type === 'rival-tower' && e.rid === w.id) {
      e.cd = (e.cd || 0) - TICK; if (e.cd > 0) continue;
      const r = rivalOf(w.id), [cx, cy] = entCenter(e); let t = null, td = b.range;
      for (const u of yoursU) { const d = Math.hypot(u.x - cx, u.y - cy); if (d < td) { td = d; t = u; } }
      if (!t) continue; e.cd = 1; t.hp -= b.dmg * Math.pow(1 + ((r && r.age) || 0), 1.5); shoot(w.id, cx, cy, t.x, t.y, '#d68bff'); if (t.hp <= 0) t.dead = true;
    } else if (e.k === 'barracks') tickBarracks(e, P);
    else if (e.k === 'tradepost') tickTradePost(e, P);
  }
}
// the rival on the planet you are on, met or not
function rivalHere() { return rivalOf(G.player.w); }
