// ============================================================
// Links between systems. Each one is a cause the game names and a way to answer it:
//  1. Your smoke brings the rival's scouts (first contact), early.
//  2. Your smoke sours relations, and the diplomacy window says by how much. Gifts buy goodwill.
//  3. A hostile rival raids when you are weak: in a blackout or a storm.
//  4. Blackouts and raiders hurt morale in every home.
//  5. People move: to your homes when your towns are happier than theirs, to the rival when yours strike.
//  6. Storms hit the rival too, and they blame you when most of the smoke is yours.
// Loaded after people.js. Small hooks in weather.js, rival.js, people.js, sim.js, ui.js and api.js.
// No Math.random here, so seeded benchmark runs stay repeatable.
// ============================================================
'use strict';

const LINK = {
  smokeContact: 0.3,    // climate damage your smoke has added on a world before its people come looking
  smokeAnger: 90,       // relations lost a second per unit of climate damage a second you put out
  cool: 0.0007,         // tempers cool: relations drift back toward 0 at this rate a second (about 24 min to settle)
  smokeAngerMax: 0.035, // smoke alone settles relations near -50 (raids, not war), crossing -40 about 38 min after contact
  scouts: 3, scoutLinger: 12,
  giftN: 20, giftEvery: 90, giftRel: 8,
  weakRaid: 15,         // seconds from a blackout or storm to the raid it invites
  weakEvery: 300,       // at most one of those raids this often
  migrateEvery: 60, migrateGap: 10, firstSettlers: 4,
  blame: 12,            // relations a storm costs when all the smoke was yours
};

// ---- smoke: how much climate damage you put out on a world, per second (smoothed), net of scrubbers ----
function smokeRate(w) { return Math.max(0, (w && w.emitRate) || 0); }
function smokeShare(w) { const a = (w && w.emit) || 0, b = (w && w.remit) || 0; return a + b > 0 ? a / (a + b) : 0; }
function smokeAnger(w) { return Math.min(LINK.smokeAngerMax, smokeRate(w) * LINK.smokeAnger); }
const smokePerHour = w => smokeRate(w) * 3600; // in points of climate damage an hour

// ---- the state of a world each second: smoke, blackout, raiders ----
function linkWorld(w) {
  const prev = w._emitPrev === undefined ? (w.emit || 0) : w._emitPrev; w._emitPrev = w.emit || 0;
  let scrub = 0; const P = w.layers[0];
  if (P) for (const e of P.ents.values()) if (e.k === 'scrubber' && e.working) scrub += BUILD[e.type].clean;
  w.emitRate = (w.emitRate || 0) + ((w._emitPrev - prev - scrub) - (w.emitRate || 0)) * 0.1;
  let dem = 0, got = 0;
  for (const n of (w.nets || new Map()).values()) if (n.demand > 0) { dem += n.demand; got += Math.min(n.demand, n.cap || 0); }
  const dark = dem > 0 && got / dem < 0.5;
  if (dark && !w.dark) w.darkAt = G.time;
  w.dark = dark;
  w.raiders = (G.units || []).some(u => !u.dead && u.w === w.id && u.side === 'rival');
}
function linkWeakness(w) {
  if (!w) return null;
  if (w.dark && G.time - (w.darkAt || 0) >= 3) return 'blackout';
  if (typeof stormActive === 'function' && stormActive(w)) return 'storm';
  return null;
}

// ---- things that change relations at once: kept so the window can say what happened ----
function rivalNews(r, text, d) {
  r.news = (r.news || []).filter(n => G.time - n[2] < 600).slice(-4);
  r.news.push([text, Math.round(d), G.time]);
}
function rivalNote(r, html) { G.events.push({ type: 'people', w: r.w, html, ms: 7000 }); }
const rivalCap = r => r.name.replace(/^the /, 'The ');

// ---- 1. scouts follow the smoke to your smokiest building ----
function smokiest(P) {
  let best = null, bs = -1;
  for (const e of P.ents.values()) {
    if (isRivalEnt(e)) continue; const b = BUILD[e.type];
    const s = (e.k === 'boiler' ? 4 : b && b.burner ? 1 : e.k === 'furnace' && !b.elec ? 2 : 0) + (e.status === 'working' ? 1 : 0);
    if (s > bs) { bs = s; best = e; }
  }
  return best;
}
function sendScouts(r) {
  const P = rivalWorldPlanet(r); if (!P) return;
  const t = smokiest(P); if (!t) return;
  const cx = r.hx + 2.5, cy = r.hy + 2.5, [tx, ty] = entCenter(t), a = Math.atan2(ty - cy, tx - cx);
  for (let i = 0; i < LINK.scouts; i++) spawnUnit({ w: r.w, side: 'scout', scout: 'go', kind: 'scout', x: cx + Math.cos(a) * 4 + i * 0.6, y: cy + Math.sin(a) * 4 + i * 0.4, hp: 30, dmg: 0, gx: tx + (i - 1) * 1.2, gy: ty + 2.5 + (i % 2), linger: LINK.scoutLinger, lead: i === 0 });
}
function tickScout(u, r) {
  const back = u.scout === 'home', gx = back ? r.hx + 2.5 : u.gx, gy = back ? r.hy + 2.5 : u.gy;
  const dx = gx - u.x, dy = gy - u.y, l = Math.hypot(dx, dy); u.tx = gx; u.ty = gy;
  if (l > (back ? 2.5 : 2)) { const s = Math.min(l, RIVAL.unitSpeed * 0.9 * TICK); u.x += dx / l * s; u.y += dy / l * s; return; }
  if (back) { u.dead = true; return; }
  u.tx = u.x + Math.cos(G.time * 0.7 + u.id) ; u.ty = u.y + Math.sin(G.time * 0.7 + u.id); // look around
  if ((u.linger -= TICK) <= 0) u.scout = 'home';
}

// ---- 2. gifts ----
function giftFor(r) {
  const list = TRIBUTE[Math.min(r.age, TRIBUTE.length - 1)].concat(['iron-plate', 'copper-plate', 'stone-brick', 'coal', 'wood']);
  return list.filter(it => (G.inv[it] || 0) >= LINK.giftN).sort((a, b) => TRADE_VALUE(b) - TRADE_VALUE(a) || (G.inv[b] || 0) - (G.inv[a] || 0))[0] || null;
}
function giveGift(r) {
  if (r.state === 'war') return 'Not during a war: offer peace first.';
  const wait = (r.giftAt || -1e9) + LINK.giftEvery - G.time; if (wait > 0) return `They are still talking about your last gift. Try again in ${Math.ceil(wait)} seconds.`;
  const it = giftFor(r); if (!it) return `You need ${LINK.giftN} of something they value in your pockets: ${TRIBUTE[Math.min(r.age, TRIBUTE.length - 1)].concat(['iron-plate', 'copper-plate', 'stone-brick', 'coal', 'wood']).filter((v, i, a) => a.indexOf(v) === i).map(k => ITEMS[k] ? ITEMS[k].name.toLowerCase() : k).join(', ')}.`;
  invTake(G.inv, it, LINK.giftN);
  const d = LINK.giftRel * Math.max(1, TRADE_VALUE(it) / 2) / (1 + Math.max(0, (r.gifts || 0) - (G.time - (r.giftAt || 0)) / 600) * 0.5);
  r.gifts = (r.gifts || 0) + 1; r.giftAt = G.time;
  r.rel = Math.min(100, r.rel + d); rivalNews(r, `Gift of ${LINK.giftN} ${ITEMS[it].name.toLowerCase()}`, d);
  return '';
}

// ---- 5. people move ----
function rivalMood(r, w) {
  let m = 60 - climateOf(w) * 0.3;
  if (stormActive(w)) m -= 10;
  if (G.time - (r.stormHurt || -1e9) < 300) m -= 10;
  if (r.state === 'war') m -= 15;
  return Math.max(0, Math.min(100, m));
}
function tickMigration(w) {
  const r = rivalOf(w.id); if (!r || !r.contact || !rivalAlive(r) || r.state === 'war' || r.hold || ui_isDemo()) return;
  const homes = homesOf(w).filter(e => e.k === 'house'); if (!homes.length) return;
  const m = moraleOf(w), theirs = rivalMood(r, w), first = m.pop < 0.5 && !r.settled; // the first families come once
  const room = homes.reduce((s, e) => s + Math.max(0, homeCap(e) - (e.pop || 0)), 0);
  if (room >= 1 && (first ? theirs < 70 : m.morale - theirs >= LINK.migrateGap)) {
    let n = Math.min(Math.floor(room), first ? LINK.firstSettlers : Math.min(12, 2 + Math.floor((m.morale - theirs) / LINK.migrateGap))), left = n;
    for (const e of homes.slice().sort((a, b) => (homeCap(b) - (b.pop || 0)) - (homeCap(a) - (a.pop || 0)))) {
      const k = Math.min(left, Math.floor(homeCap(e) - (e.pop || 0))); if (k <= 0) continue;
      e.pop = (e.pop || 0) + k; if (e.mor === undefined) e.mor = 55; left -= k; if (!left) break;
    }
    n -= left; if (!n) return;
    r.ind = Math.max(0, r.ind - n * 3); bump(G.stats, 'settlers', n); r.settled = true;
    if (r.treaty !== 'alliance') { const d = -Math.min(3, 0.5 * n); r.rel += d; rivalNews(r, `${n} of their people moved to your towns`, d); }
    rivalNote(r, first ? `<b>Settlers from ${pplEsc(r.name)}</b> ${n} of them moved into your new home${homes.length > 1 ? 's' : ''}. Keep them fed (farms, bread, a market hall) and happy, and they speed up the machines nearby. Happier towns draw more of them.`
      : `<b>${n} settlers from ${pplEsc(r.name)}</b> Your towns are happier than theirs (morale ${Math.round(m.morale)} against ${Math.round(theirs)}), so families move over.${r.treaty !== 'alliance' ? ' They resent it a little.' : ''}`);
  } else if (m.pop > 5 && m.morale < 25) {
    let n = Math.max(1, Math.round(m.pop * 0.05)), left = n;
    for (const e of homes) { const k = Math.min(left, (e.pop || 0) * 0.5); e.pop -= k; left -= k; if (left <= 0) break; }
    n = Math.round(n - Math.max(0, left)); if (!n) return;
    r.ind += n * 3; bump(G.stats, 'defectors', n);
    rivalNote(r, `<b>${n} of your people left for ${pplEsc(r.name)}</b> Morale is ${Math.round(m.morale)}: they would rather live with them. Their industry grows. Open the people panel to see what hurts.`);
  }
}

// ---- 6. storms: they suffer too, and they blame you ----
function stormBlame(w, kind) {
  const r = rivalOf(w.id); if (!r || !r.contact || !rivalAlive(r) || r.hold || ui_isDemo()) return;
  const share = smokeShare(w); if (share < 0.5) return;
  const d = -Math.round(LINK.blame * share);
  r.rel = Math.max(-100, r.rel + d); rivalNews(r, `Blame for the ${STORMS[kind].name.toLowerCase()}`, d);
  rivalNote(r, `<b>${pplEsc(rivalCap(r))} blame you for the ${pplEsc(STORMS[kind].name.toLowerCase())}</b> ${Math.round(share * 100)}% of the smoke over ${pplEsc(PLANET[w.id].name)} is yours. Relations ${d}.`);
}
function stormHitsRival(P, e, why) {
  if (e.type === 'rival-hall') return;
  const r = rivalOf(e.rid); if (!r) return;
  e.hp = hpOf(e) - hpMax(e) * (why === 'super' ? 0.12 : 0.45); r.stormHurt = G.time;
  const wid = curWorldIdOf(P);
  if (e.hp <= 0) { blast(wid, e.x + e.w / 2, e.y + e.h / 2, Math.max(1, e.w)); G.events.push({ type: 'fall', z: P.z, w: wid, e: { ...e } }); P.remove(e); r.ind = Math.max(0, r.ind * 0.97); }
}

// ---- once a tick, after rivals and war ----
function tickLinks() {
  if (((G.time * 60) | 0) % 60 !== 0) return;
  for (const w of G.worlds) { if (w.plat || w.sleep) continue; linkWorld(w); }
  if (((G.time * 60) | 0) % (60 * LINK.migrateEvery) === 0) for (const w of G.worlds) if (!w.plat && !w.sleep && typeof homesOf === 'function') tickMigration(w);
}
