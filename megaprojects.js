// ============================================================
// Beyond and the long fade. Megaprojects stand around stars and are built
// one rocket at a time: every segment launched from a silo on a world around
// a star adds to that star's project. A thinking shell (a matrioshka brain)
// speeds research; a ringworld is a new world to build on; the accretion
// engine around the Maw, a heavy black hole, lifts the civilization to
// Kardashev 3 and starts the Heat Death age. Then the stars go out in the
// order real stars do, the Maw's disk thins, and the Last Lantern has to
// bank enough of the engine's output to outlast them all.
// Loaded after sim.js: it adds its own items, recipes, techs and goals.
// ============================================================
'use strict';

const MEGA = {
  brain:   { name: 'Thinking shell',   item: 'thought-lattice', n: 400, shells: 4, tech: 'thinking-shells', color: '255,128,96',
    what: 'nested shells of thinking matter that run on the light of a star' },
  ring:    { name: 'Ringworld',        item: 'ring-span',       n: 600, tech: 'ringworlds', color: '159,210,122',
    what: 'a band of land around a star, spun for gravity: a new world to build on' },
  engine:  { name: 'Accretion engine', item: 'accretion-vane',  n: 300, tech: 'black-hole-engineering', maw: true, color: '255,170,90',
    what: 'vanes around the disk of the Maw that turn infalling matter into power' },
  lantern: { name: 'Last Lantern',     item: 'lantern-cell',    n: 200, tech: 'last-lantern', maw: true, color: '255,236,170',
    what: 'a sealed refuge that banks the engine\'s power to outlast every star' },
};
const MEGA_OF = {}; for (const id in MEGA) MEGA_OF[MEGA[id].item] = id;
// time in the Heat Death age runs in aeons; stars die by class, the biggest first
const FADE = { aeon: 120, floor: 0.05, decay: 0.55, order: { blue: 1, white: 2, yellow: 3, orange: 4, red: 5 }, homeAt: 3.5 };
const HOLE = { watts: 1.3e36, tap: 1e9 };
const LANTERN = { fill: 90 }; // seconds to fill the bank with the whole lantern standing and the disk at full

// ---------- the Maw: a heavy black hole thrown out of its own galaxy, and Cinder, its one world ----------
STAR_KINDS.push({ id: 'hole', name: 'Black hole', color: '#ffb070', lum: 0, sun: 0, r: 3.4, odds: 0 });
{
  let spot = null;
  for (let i = 0; i < 720 && !spot; i++) {
    const a = 0.4 + i / 720 * 6.283, d = 19 + (i % 3), x = Math.cos(a) * d, y = Math.sin(a) * d * 0.85;
    if (STARS.some(s => Math.hypot(s.x - x, s.y - y) < 3)) continue;
    if (!STARS.some(s => !s.home && Math.hypot(s.x - x, s.y - y) <= 10)) continue;
    spot = [+x.toFixed(2), +y.toFixed(2)];
  }
  spot = spot || [17, -9];
  const maw = { id: 'maw', name: 'the Maw', kind: 'hole', x: spot[0], y: spot[1], rage: 3, hole: true };
  STARS.push(maw); STAR.maw = maw;
  PLANET.maw = { id: 'maw', name: 'Cinder', color: '#5a4448', r: 7, orbit: 0, star: 'maw', ground: [[66, 54, 58], [78, 64, 66], [120, 98, 90]], trees: ['#2a1a22', '#3a2230', '#6a3a40'],
    ores: [7, 1, 2, 3, 4, 8, 10, 7], about: 'A captured world circling the Maw, a black hole of a hundred thousand suns. No sunlight at all: solar panels give nothing, so bring your own power. Rich in tungsten.' };
  RIVAL_NAMES.maw = ['the Hollow', '#c08aff'];
}
// a ring can stand around any settled star: its world is defined up front so saves load
function ringWorldOf(s) {
  if (s.hole) return;
  const nm = s.home ? 'the Hearth' : s.name, id = 'ring-' + s.id;
  PLANET[id] = { id, name: 'Ring of ' + nm.replace(/^the /, ''), color: '#9fd27a', r: 6, orbit: 0, star: s.id, ring: true, norival: true,
    ground: [[104, 150, 76], [122, 160, 88], [206, 196, 150]], trees: ['#1e4a2a', '#2a6a3a', '#5aa65a'], ores: [1, 2, 3, 4, 5, 7, 9, 10, 8, 1, 2, 7],
    about: `A ringworld around ${nm}: a band of land spun for gravity, laid with every ore the builders could bring. Nobody lived here before you.` };
}
for (const s of STARS) ringWorldOf(s);
STAR_HOOKS.push(ringWorldOf); // far stars get theirs when they become known

// ---------- items, buildings, recipes, techs ----------
Object.assign(ITEMS, {
  'thought-lattice': { name: 'Thought lattice', stack: 1, payload: 'orbit' },
  'ring-span':       { name: 'Ring span',       stack: 1, payload: 'orbit' },
  'accretion-vane':  { name: 'Accretion vane',  stack: 1, payload: 'orbit' },
  'lantern-cell':    { name: 'Lantern cell',    stack: 1, payload: 'orbit' },
  'hole-tap':        { name: 'Hole tap',        stack: 10, place: 'hole-tap' },
});
BUILD['hole-tap'] = { kind: 'receiver', w: 3, h: 3, surface: true };
const MEGA_PACKS = { 'purple-science': 1, 'orbit-pack': 1 };
for (const r of [
  { id: 'thought-lattice', out: { 'thought-lattice': 1 }, in: { 'star-matter': 10, 'processor': 40, 'frame-alloy': 10 }, t: 20, tech: 'thinking-shells' },
  { id: 'ring-span',       out: { 'ring-span': 1 },       in: { 'steel-plate': 60, 'concrete': 40, 'low-density-structure': 10, 'processor': 10 }, t: 20, tech: 'ringworlds' },
  { id: 'accretion-vane',  out: { 'accretion-vane': 1 },  in: { 'tungsten-plate': 40, 'processor': 30, 'low-density-structure': 10 }, t: 20, tech: 'black-hole-engineering' },
  { id: 'lantern-cell',    out: { 'lantern-cell': 1 },    in: { 'accretion-vane': 1, 'processor': 50, 'cryo-cell': 10 }, t: 30, tech: 'last-lantern' },
  { id: 'hole-tap',        out: { 'hole-tap': 1 },        in: { 'tungsten-plate': 30, 'processor': 30, 'cryo-cell': 10 }, t: 10, tech: 'hole-taps' },
]) { RECIPES.push(r); RECIPE[r.id] = r; }
for (const t of [
  { id: 'stellar-engineering', name: 'Stellar engineering', cost: MEGA_PACKS, units: 4000, t: 10, needs: ['seed-ships'], minAge: 'galactic', age: 'beyond',
    req: () => !!(G.galaxy && G.galaxy.done && G.galaxy.done.length), reqText: 'a finished sphere around another star',
    text: 'Ends the Galactic Age. Needs a finished sphere around another star. Megaprojects: whole structures around stars, built a rocket at a time.' },
  { id: 'thinking-shells', name: 'Thinking shells', cost: MEGA_PACKS, units: 3000, t: 10, needs: ['stellar-engineering'],
    text: `Thought lattice: launched from a world around a star with a finished sphere, each one adds to a thinking shell (a matrioshka brain). ${MEGA.brain.n} make four nested shells; each shell speeds research, to ten times.` },
  { id: 'ringworlds', name: 'Ringworlds', cost: MEGA_PACKS, units: 3000, t: 10, needs: ['stellar-engineering'],
    text: `Ring spans: launched from any settled star, ${MEGA.ring.n} close a ringworld around it, a new world with every ore and no one else on it.` },
  { id: 'black-hole-engineering', name: 'Black hole engineering', cost: MEGA_PACKS, units: 6000, t: 10, needs: ['thinking-shells'],
    req: () => megaCount('brain') > 0, reqText: 'a finished thinking shell (it computes the orbits)',
    text: `Accretion vanes: ${MEGA.engine.n} around the Maw make an engine that feeds on its disk, about 1.3 × 10^36 W: Kardashev 3. A finished thinking shell has to compute the orbits first. Lighting it starts the Heat Death age.` },
  { id: 'hole-taps', name: 'Hole taps', cost: MEGA_PACKS, units: 2000, t: 10, needs: ['black-hole-engineering'],
    text: 'Hole taps catch a sliver of the accretion engine\'s beam on any world: 1 GW each while the disk is bright.' },
  { id: 'last-lantern', name: 'The Last Lantern', cost: MEGA_PACKS, units: 4000, t: 10, needs: ['hole-taps'], req: () => engineLit(), reqText: 'a lit accretion engine',
    text: `Lantern cells: ${MEGA.lantern.n} around the Maw make a refuge that banks the engine's power while the disk still shines. The more of it stands, the faster it banks. Finish it and fill it to end the game.` },
]) { TECHS.push(t); TECH[t.id] = t; }
Object.assign(DESC, {
  'thought-lattice': 'A rocket payload: a segment of a thinking shell. Launch it to orbit from a world around a star with a finished Dyson sphere.',
  'ring-span': 'A rocket payload: a segment of a ringworld. Launch it to orbit from any world around a star.',
  'accretion-vane': 'A rocket payload for the Maw: launch it to orbit from Cinder to build the accretion engine. Also goes into lantern cells.',
  'lantern-cell': 'A rocket payload for the Maw: launch it to orbit from Cinder to build the Last Lantern.',
  'hole-tap': 'Catches the accretion engine\'s beam: 1 GW while the Maw\'s disk is bright, less as it thins. Works on any world.',
});
{
  const a = AGES.find(q => q.id === 'beyond'); a.name = 'Beyond'; a.blurb = 'Megaprojects around stars: thinking shells, ringworlds, and an engine around a black hole.'; a.playable = true;
  const h = AGES.find(q => q.id === 'heatdeath'); h.blurb = 'The stars go out one class at a time. Bank enough power in the Last Lantern to outlast them.'; h.playable = true;
}
GOALS.push(
  { id: 'beyond',  name: 'Beyond',             hint: 'Research Stellar engineering (after a sphere around another star).',
    check: g => [g.tech.done['stellar-engineering'] ? 1 : 0, 1], reward: {} },
  { id: 'brain',   name: 'A mind around a star', hint: `Research Thinking shells and launch ${MEGA.brain.n} thought lattices from a world around a star with a finished sphere.`,
    check: g => [Math.min(MEGA.brain.n, megaBest('brain')), MEGA.brain.n], reward: {} },
  { id: 'ring',    name: 'Room for everyone',  hint: `Research Ringworlds and launch ${MEGA.ring.n} ring spans from a world around any star.`,
    check: g => [Math.min(MEGA.ring.n, megaBest('ring')), MEGA.ring.n], reward: {} },
  { id: 'maw',     name: 'The Maw',            hint: 'Send a seed ship to the Maw, the black hole on the galaxy map. Its world, Cinder, has no sunlight.',
    check: g => [worldOf('maw') ? 1 : 0, 1], reward: {} },
  { id: 'engine',  name: 'Kardashev 3',        hint: `Research Black hole engineering and launch ${MEGA.engine.n} accretion vanes from Cinder.`,
    check: g => [Math.min(MEGA.engine.n, megaN('engine', 'maw')), MEGA.engine.n], reward: {} },
  { id: 'lantern', name: 'The last joule',     hint: `Build the Last Lantern (${MEGA.lantern.n} lantern cells from Cinder) and fill its bank before the Maw's disk fades.`,
    check: g => [Math.round(megaFrac('lantern', 'maw') * 50 + ((g.mega && g.mega.bank) || 0) * 50), 100], reward: {} },
);
EXT.mega = () => ({ brain: {}, ring: {}, engine: {}, lantern: {}, bank: 0, ended: false });
EXT.fade = () => null;

// ---------- state ----------
const megaN = (id, sid) => (G.mega && G.mega[id] && G.mega[id][sid]) || 0;
const megaFrac = (id, sid) => Math.min(1, megaN(id, sid) / MEGA[id].n);
const megaDone = (id, sid) => megaN(id, sid) >= MEGA[id].n;
const megaBest = id => { let b = 0; if (G.mega) for (const sid in G.mega[id]) b = Math.max(b, G.mega[id][sid]); return b; };
const megaCount = id => { let n = 0; if (G.mega) for (const sid in G.mega[id]) if (megaDone(id, sid)) n++; return n; };
const engineLit = () => megaDone('engine', 'maw');
const megaStarName = sid => sid === 'home' ? 'the Hearth' : STAR[sid] ? STAR[sid].name : sid;
function megaProjectOf(item) { return MEGA_OF[item] || null; }

// ---------- the fade ----------
function aeonNow() { return G.fade ? (G.time - G.fade.t0) / FADE.aeon : 0; }
// when a star goes out, in aeons after the engine is lit: blue giants first, red dwarfs last
function starDeath(sid) {
  const s = STAR[sid]; if (!s || s.hole) return Infinity;
  if (s.home) return FADE.homeAt;
  let h = 0; for (const ch of sid) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return (FADE.order[s.kind] || 5) + 0.1 + hash2(h, 7, 91) * 0.8;
}
// 1 while a star shines, 0 once it is out
function starLight(sid) { if (!G.fade) return 1; return Math.max(0, Math.min(1, (starDeath(sid) - aeonNow()) / 0.08)); }
// the disk around the Maw thins every aeon, down to the faint glow of the hole itself
function diskLevel() { return G.fade ? Math.max(FADE.floor, Math.pow(FADE.decay, aeonNow())) : 1; }
function megaWatts() { return engineLit() ? HOLE.watts * diskLevel() : 0; }
function holeTapW() { return engineLit() ? HOLE.tap * diskLevel() : 0; }
// the light in the sky where the engineer stands: Cinder never sees a sun, and dead stars leave the night
function skyLight() { const s = starOf(G.player.w); return s.hole ? 0 : sunlight() * starLight(s.id); }
// research: each standing shell around a living star adds 2.25x, so one whole brain makes it 10x
function megaShells() { let n = 0; if (G.mega) for (const sid in G.mega.brain) if (starLight(sid) > 0) n += Math.min(MEGA.brain.shells, Math.floor(G.mega.brain[sid] / (MEGA.brain.n / MEGA.brain.shells))); return n; }
function megaResearchBonus() { return 1 + 2.25 * megaShells(); }
// on the self-improvement path, a finished brain is the AI's new home: it grows twice as fast
function megaAIBoost() { return megaShells() >= MEGA.brain.shells && aiPath() === 'rsi' ? 2 : 1; }

// ---------- building: a segment lifts off, and joins the project of the star it left from ----------
function megaCheck(item, sid) {
  const id = MEGA_OF[item]; if (!id) return '';
  const M = MEGA[id], nm = megaStarName(sid);
  if (M.maw && sid !== 'maw') return `the ${M.name.toLowerCase()} can only be built around the Maw: launch it from Cinder`;
  if (megaDone(id, sid)) return `the ${M.name.toLowerCase()} around ${nm} is finished`;
  if (!M.maw && starLight(sid) <= 0) return `${nm} has gone out`;
  if (sid === 'maw' && !M.maw) return `a ${M.name.toLowerCase()} needs a star: the Maw gives no light`;
  if (id === 'brain' && starSphere(sid) < 1) return `a thinking shell runs on a finished Dyson sphere: ${nm} has none yet`;
  if (id === 'lantern' && !engineLit()) return 'light the accretion engine first';
  return '';
}
function megaArrive(item, wid) {
  const id = MEGA_OF[item]; if (!id) return false;
  const sid = starOf(wid).id; if (megaCheck(item, sid)) return true; // the star went out mid-flight: the segment is lost
  const M = MEGA[id], n = (G.mega[id][sid] = megaN(id, sid) + 1);
  if (id === 'brain' && n % (M.n / M.shells) === 0) G.events.push({ type: 'megashell', id: sid, n: n / (M.n / M.shells) });
  if (n === M.n) megaFinish(id, sid);
  return true;
}
function megaFinish(id, sid) {
  G.events.push({ type: 'megadone', id, star: sid });
  if (id === 'ring') makeRing(sid);
  if (id === 'engine' && !G.fade) {
    G.fade = { t0: G.time, aeon: 0, dead: [] };
    const hi = AGES.findIndex(a => a.id === 'heatdeath'); if (G.age < hi) { G.age = hi; G.events.push({ type: 'age', id: 'heatdeath' }); }
  }
}
function makeRing(sid) {
  const pid = 'ring-' + sid; if (worldOf(pid)) return worldOf(pid);
  const w = makeWorld(pid, seedFor(pid)), P = w.layers[0], [x, y] = landingSite(P); w.land = { x, y };
  const hub = P.place('colony-hub', x, y, 0); for (const k in SEED_KIT) invAdd(hub.inv, k, SEED_KIT[k]);
  return w;
}
// once a tick (from tickGalaxy): the aeons turn, stars go out, and the lantern banks what the disk gives
function tickMega() {
  const M = G.mega; if (!M || !G.fade) return;
  const F = G.fade; F.dead = F.dead || [];
  const a = Math.floor(aeonNow()); if (a > (F.aeon || 0)) { F.aeon = a; G.events.push({ type: 'aeon', n: a }); }
  if (((G.time * 60) | 0) % 15 === 0) for (const s of STARS) if (!s.hole && !F.dead.includes(s.id) && starLight(s.id) <= 0) { F.dead.push(s.id); if (settled(s.id)) G.events.push({ type: 'stardeath', id: s.id }); }
  const f = megaFrac('lantern', 'maw');
  if (f > 0 && M.bank < 1) M.bank = Math.min(1, M.bank + TICK * f * diskLevel() / LANTERN.fill);
  if (!M.ended && f >= 1 && M.bank >= 1) { M.ended = true; F.endT = G.time; G.events.push({ type: 'ending' }); }
}
// the stars we know: the ones near home and every settled one, however far
function starsKnown() { const m = new Map(); for (const s of STARS) if (!s.hole) m.set(s.id, s); for (const s of settledStars()) if (!s.hole) m.set(s.id, s); return [...m.values()]; }
function starsShining() { return starsKnown().filter(s => starLight(s.id) > 0).length; }

// ---------- what the toasts say ----------
const MEGA_TEXT = {
  megashell: ev => `<b>Shell ${ev.n} of ${MEGA.brain.shells} closes around ${mEsc(megaStarName(ev.id))}</b> Research runs ${megaResearchBonus().toFixed(2).replace(/\.?0+$/, '')} times as fast.`,
  megadone: ev => ev.id === 'brain' ? `<b>A thinking shell around ${mEsc(megaStarName(ev.star))}</b> A mind the size of a star: research ×${megaResearchBonus().toFixed(1)}.${aiPath() === 'rsi' ? ' Your self-improving AI moves in: it grows twice as fast now, so keep oversight up.' : ''} Black hole engineering can be researched.`
    : ev.id === 'ring' ? `<b>The ringworld around ${mEsc(megaStarName(ev.star))} is closed</b> ${mEsc(PLANET['ring-' + ev.star].name)} is a new world with every ore. A hub with a starter kit waits there: take the courier.`
    : ev.id === 'engine' ? `<b>The accretion engine is lit</b> ${fmtWatts(megaWatts())} from the disk of the Maw: Kardashev ${((Math.log10(megaWatts()) - 6) / 10).toFixed(2)}.`
    : `<b>The Last Lantern stands</b> Now it only has to fill.`,
  aeon: ev => `<b>Aeon ${ev.n}</b> ${ev.n === 1 ? 'The blue giants are going out.' : ev.n === 2 ? 'The white stars are going out.' : ev.n === 3 ? 'The yellow stars are going out, the Hearth among them.' : ev.n === 4 ? 'The orange dwarfs are going out.' : ev.n === 5 ? 'The red dwarfs, the last stars, are going out.' : 'No star shines. Only the Maw glows.'} ${starsShining()} stars left. The Maw's disk is at ${Math.round(diskLevel() * 100)}%.`,
  stardeath: ev => `<b>${mEsc(megaStarName(ev.id).replace(/^the /, 'The '))} has gone out</b> Its sphere, its forges and every solar panel around it are dark.`,
  ending: () => '<b>The last joule</b> The Lantern is full.',
};
function fmtWatts(w) { const e = Math.floor(Math.log10(Math.max(1, w))); return `${(w / Math.pow(10, e)).toFixed(1)} × 10<sup>${e}</sup> W`; }
function mEsc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

// ---------- the galaxy map ----------
// a star that is gone, dying or a black hole is drawn here; returns true if it drew the body
function drawStarBody(c, s, x, y, R, T) {
  if (s.hole) {
    const lit = engineLit(), d = diskLevel(), glow = (lit ? 1 : 0.6) * d;
    const g = c.createRadialGradient(x, y, R * 0.6, x, y, R * 4); g.addColorStop(0, `rgba(255,170,90,${0.5 * glow})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, R * 4, 0, 7); c.fill();
    c.save(); c.translate(x, y); c.rotate(-0.35);
    for (let i = 0; i < 3; i++) { c.strokeStyle = `rgba(${255 - i * 20},${190 - i * 40},${110 - i * 30},${(0.85 - i * 0.22) * Math.max(0.25, glow)})`; c.lineWidth = 2.6 - i * 0.6; c.beginPath(); c.ellipse(0, 0, R * (2.1 + i * 0.5), R * (0.55 + i * 0.14), 0, 0, 7); c.stroke(); }
    c.restore();
    c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, R * 0.95, 0, 7); c.fill();
    c.strokeStyle = `rgba(255,230,190,${0.7 * Math.max(0.3, glow)})`; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, R * 1.05, 0, 7); c.stroke(); c.lineWidth = 1;
    if (lit) { // jets from the poles
      c.strokeStyle = `rgba(140,220,255,${0.6 * d + 0.1})`; c.lineWidth = 2;
      for (const k of [-1, 1]) { const L = R * (5 + Math.sin(T * 3) * 0.4); c.beginPath(); c.moveTo(x, y + k * R); c.lineTo(x + k * R * 0.6, y + k * L); c.stroke(); }
      c.lineWidth = 1;
    }
    return true;
  }
  if (!G.fade) return false;
  const L = starLight(s.id), kd = starKind(s); if (L >= 1) return false;
  if (L > 0) { // swelling as it dies, redder and redder
    const big = R * 3.5 * (1 + (1 - L) * 1.6), g = c.createRadialGradient(x, y, 0, x, y, big);
    g.addColorStop(0, `rgba(255,140,90,${0.9 * L})`); g.addColorStop(0.4, `rgba(220,80,50,${0.5 * L})`); g.addColorStop(1, 'rgba(160,40,30,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, big, 0, 7); c.fill();
  }
  // what is left: a cooling ember of a star
  c.fillStyle = `rgba(150,150,175,${0.35 + 0.4 * L})`; c.beginPath(); c.arc(x, y, Math.max(1.4, R * 0.35), 0, 7); c.fill();
  return true;
}
// projects around a star: shells, a ring, vanes and the lantern
function drawMega(c, s, x, y, R, T) {
  if (!G.mega) return;
  const L = s.hole ? diskLevel() : starLight(s.id), dim = 0.35 + 0.65 * L;
  const nb = megaN('brain', s.id);
  if (nb) {
    const per = MEGA.brain.n / MEGA.brain.shells;
    for (let i = 0; i < MEGA.brain.shells; i++) {
      const k = Math.min(1, Math.max(0, (nb - i * per) / per)); if (k <= 0) break;
      c.strokeStyle = `rgba(${MEGA.brain.color},${(k >= 1 ? 0.75 : 0.95) * dim})`; c.lineWidth = k >= 1 ? 1.6 : 2.2; c.setLineDash(k >= 1 ? [2, 2] : []);
      c.beginPath(); c.arc(x, y, R * (2.15 + i * 0.32), T * 0.2 * (i % 2 ? -1 : 1), T * 0.2 * (i % 2 ? -1 : 1) + k * 6.283); c.stroke();
    }
    c.setLineDash([]); c.lineWidth = 1;
  }
  const nr = megaN('ring', s.id);
  if (nr) {
    const k = Math.min(1, nr / MEGA.ring.n);
    c.save(); c.translate(x, y); c.rotate(0.45);
    c.strokeStyle = `rgba(30,40,20,${0.7 * dim})`; c.lineWidth = 5; c.beginPath(); c.ellipse(0, 0, R * 3.9, R * 1.15, 0, Math.PI * 0.5, Math.PI * 0.5 + k * 6.283); c.stroke();
    c.strokeStyle = `rgba(${MEGA.ring.color},${0.9 * dim})`; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, R * 3.9, R * 1.15, 0, Math.PI * 0.5, Math.PI * 0.5 + k * 6.283); c.stroke();
    c.restore(); c.lineWidth = 1;
  }
  if (s.hole) {
    const ne = megaN('engine', 'maw');
    if (ne) {
      const k = Math.min(1, ne / MEGA.engine.n), n = Math.round(k * 36);
      c.save(); c.translate(x, y); c.rotate(-0.35);
      c.fillStyle = `rgba(${MEGA.engine.color},.95)`;
      for (let i = 0; i < n; i++) { const a = i / 36 * 6.283 + T * 0.4; c.fillRect(Math.cos(a) * R * 3.2 - 1.5, Math.sin(a) * R * 0.85 - 1.5, 3, 3); }
      c.restore();
    }
    const nl = megaN('lantern', 'maw');
    if (nl) {
      const k = Math.min(1, nl / MEGA.lantern.n), lx = x + R * 5.2, ly = y - R * 2.4, b = (G.mega.bank || 0), p = 0.6 + Math.sin(T * 2) * 0.15;
      const g = c.createRadialGradient(lx, ly, 0, lx, ly, R * 2.2); g.addColorStop(0, `rgba(255,240,190,${(0.3 + 0.7 * b) * p})`); g.addColorStop(1, 'rgba(255,220,140,0)');
      c.fillStyle = g; c.beginPath(); c.arc(lx, ly, R * 2.2, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,236,170,.9)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(lx, ly - R); c.lineTo(lx + R * 0.7, ly); c.lineTo(lx, ly + R); c.lineTo(lx - R * 0.7, ly); c.closePath(); c.stroke();
      c.strokeStyle = 'rgba(255,236,170,.6)'; c.beginPath(); c.arc(lx, ly, R * 1.4, -Math.PI / 2, -Math.PI / 2 + k * 6.283); c.stroke();
      if (b > 0) { c.fillStyle = 'rgba(255,250,220,.95)'; c.beginPath(); c.arc(lx, ly, R * 0.55 * b + 0.5, 0, 7); c.fill(); }
      c.lineWidth = 1;
    }
  }
}
// lines for the galaxy panel: the star's projects, or (no star picked) the state of the fade
function megaPanel(s) {
  const pct = (id, sid) => `${megaN(id, sid).toLocaleString()} of ${MEGA[id].n.toLocaleString()}`;
  if (!s) {
    if (!G.fade) return '';
    return `<p><b>Heat Death, aeon ${Math.floor(aeonNow()) + 1}.</b> ${starsShining().toLocaleString()} of the ${starsKnown().length.toLocaleString()} stars we know still shine. The Maw's disk: ${Math.round(diskLevel() * 100)}%. Lantern ${Math.round(megaFrac('lantern', 'maw') * 100)}% built, bank ${Math.round((G.mega.bank || 0) * 100)}% full.</p>`;
  }
  const out = [], beyond = G.tech.done['stellar-engineering'];
  if (G.fade && !s.hole) { const L = starLight(s.id), d = starDeath(s.id) - aeonNow(); out.push(L <= 0 ? '<p class="mute">This star has gone out.</p>' : `<p class="mute">Goes out in about ${Math.max(0, Math.round(d * FADE.aeon))} s (aeon ${Math.floor(starDeath(s.id)) + 1}).</p>`); }
  if (s.hole) {
    out.push(`<p>A black hole of a hundred thousand suns, thrown out of its own galaxy. Its disk could give ${fmtWatts(HOLE.watts)}.</p>`);
    if (megaN('engine', 'maw')) out.push(`<p>Accretion engine: ${pct('engine', 'maw')} vanes${engineLit() ? `, lit: ${fmtWatts(megaWatts())}` : ''}.</p>`);
    else if (G.tech.done['black-hole-engineering']) out.push(`<p class="mute">Launch accretion vanes from Cinder to build the engine.</p>`);
    if (megaN('lantern', 'maw')) out.push(`<p>Last Lantern: ${pct('lantern', 'maw')} cells, bank ${Math.round((G.mega.bank || 0) * 100)}% full.</p>`);
  } else {
    if (megaN('brain', s.id)) out.push(`<p>Thinking shell: ${pct('brain', s.id)} lattices (${Math.min(4, Math.floor(megaN('brain', s.id) / (MEGA.brain.n / 4)))} of 4 shells).</p>`);
    else if (G.tech.done['thinking-shells'] && settled(s.id)) out.push(`<p class="mute">${starSphere(s.id) >= 1 ? 'A thinking shell can go here: launch thought lattices from a world around this star.' : 'A thinking shell needs a finished sphere here first.'}</p>`);
    if (megaN('ring', s.id)) out.push(`<p>Ringworld: ${pct('ring', s.id)} spans${megaDone('ring', s.id) ? '.' : '.'}</p>`);
    else if (G.tech.done['ringworlds'] && settled(s.id)) out.push('<p class="mute">A ringworld can go here: launch ring spans from a world around this star.</p>');
    const rw = worldOf('ring-' + s.id);
    if (rw && G.player.w !== rw.id) { const why = travelCheck(rw.id); out.push(why ? `<p class="mute">${mEsc(why)}</p>` : `<button class="btn primary" data-go="${rw.id}">Take the courier to ${mEsc(PLANET[rw.id].name)}</button>`); }
  }
  if (!beyond && !out.length) return '';
  return out.join('');
}

// ---------- the ending ----------
function showEnding(onClose) {
  let el = document.getElementById('ending');
  if (!el) {
    el = document.createElement('div'); el.id = 'ending';
    el.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 45%,rgba(40,28,14,.92),rgba(0,0,0,.97));color:#f2e3bd;font-family:Barlow,sans-serif;padding:18px;opacity:0;transition:opacity 2.5s';
    document.body.appendChild(el);
  }
  const st = G.stats || {}, yrs = '10<sup>100</sup>';
  const nSet = STARS.filter(s => settled(s.id)).length, nRing = megaCount('ring'), nBrain = megaCount('brain');
  const peakK = ((Math.log10(Math.max(1e6, G.power.peak, HOLE.watts)) - 6) / 10).toFixed(2);
  el.innerHTML = `<div style="max-width:560px;text-align:center">
    <div style="width:22px;height:22px;margin:0 auto 18px;border-radius:50%;background:radial-gradient(circle,#fffbe8,#ffcf6a 40%,rgba(255,140,40,0) 70%);box-shadow:0 0 40px 10px rgba(255,200,110,.5)"></div>
    <h2 style="font:700 34px/1.1 'Barlow Condensed',sans-serif;margin:0 0 12px;letter-spacing:.02em">The last joule</h2>
    <p style="font-size:16px;line-height:1.5;margin:0 0 10px">${starsShining() ? 'The last stars are going out.' : 'Every star has gone out.'} Around the Maw, the Last Lantern holds what is left of your civilization, and will spend its bank one joule at a time across ${yrs} years of dark.</p>
    <p style="font-size:15px;line-height:1.5;color:#d4c6aa;margin:0 0 14px">From one burner drill on Ember: ${nSet} star systems settled, ${nBrain} thinking shell${nBrain === 1 ? '' : 's'}, ${nRing} ringworld${nRing === 1 ? '' : 's'}, ${(st.launches || 0).toLocaleString()} rocket launches, and Kardashev ${peakK} at the peak.</p>
    <p style="font-size:14px;color:#a8987c;margin:0 0 18px">Game time ${Math.floor(G.time / 3600)} h ${Math.floor(G.time / 60) % 60} min.</p>
    <button class="btn primary" id="endingClose">Keep playing in the dark</button></div>`;
  el.style.display = 'flex'; requestAnimationFrame(() => { el.style.opacity = 1; });
  document.getElementById('endingClose').onclick = () => { el.style.opacity = 0; setTimeout(() => { el.style.display = 'none'; }, 600); if (onClose) onClose(); };
}

// ---------- item icons (render.js asks here first) ----------
function megaIcon(g, item) {
  if (!MEGA_OF[item] && item !== 'hole-tap') return false;
  if (item === 'thought-lattice') {
    g.strokeStyle = '#ff8060'; g.lineWidth = 3; for (const r of [24, 17, 10]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    g.fillStyle = '#ffe2b0'; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill();
    g.strokeStyle = 'rgba(140,220,255,.9)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.beginPath(); g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); g.lineTo(Math.cos(a) * 24, Math.sin(a) * 24); g.stroke(); }
  } else if (item === 'ring-span') {
    g.fillStyle = '#4a5a3a'; g.beginPath(); g.ellipse(0, 4, 28, 12, 0, Math.PI, 0); g.lineTo(28, 10); g.ellipse(0, 10, 28, 12, 0, 0, Math.PI, true); g.closePath(); g.fill();
    g.fillStyle = '#9fd27a'; g.beginPath(); g.ellipse(0, 2, 26, 10, 0, Math.PI, 0); g.lineTo(26, 6); g.ellipse(0, 6, 26, 10, 0, 0, Math.PI, true); g.closePath(); g.fill();
    g.fillStyle = '#5aa6d0'; g.fillRect(-6, -9, 12, 4);
  } else if (item === 'accretion-vane') {
    g.fillStyle = '#3a3f4a'; g.beginPath(); g.moveTo(-26, 18); g.lineTo(0, -28); g.lineTo(26, 18); g.closePath(); g.fill();
    g.fillStyle = '#ffaa5a'; g.beginPath(); g.moveTo(-18, 12); g.lineTo(0, -18); g.lineTo(18, 12); g.closePath(); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(0, 4, 6, 0, 7); g.fill();
  } else if (item === 'lantern-cell') {
    g.fillStyle = '#2b2f36'; rr(g, -14, -24, 28, 48, 6); g.fill();
    const g2 = g.createRadialGradient(0, 0, 0, 0, 0, 16); g2.addColorStop(0, '#fffbe8'); g2.addColorStop(0.5, '#ffd88a'); g2.addColorStop(1, '#b07020'); g.fillStyle = g2; rr(g, -10, -18, 20, 36, 5); g.fill();
    g.fillStyle = '#c9973f'; g.fillRect(-16, -27, 32, 5); g.fillRect(-16, 22, 32, 5);
  } else if (item === 'hole-tap') {
    g.fillStyle = '#3b4248'; rr(g, -20, -10, 40, 30, 5); g.fill();
    g.fillStyle = '#b08aff'; g.beginPath(); g.ellipse(0, -6, 24, 14, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(0, -6, 5, 0, 7); g.fill();
  }
  return true;
}
// the silo panel: where a loaded segment would go
function megaSiloLine(e) {
  const id = MEGA_OF[e.payload]; if (!id) return '';
  const sid = starOf(curWorldIdOf(G.layers[-e.z] || G.planet)).id, why = megaCheck(e.payload, sid);
  return `<p style="color:${why ? 'var(--bad)' : '#d4c6aa'};font-size:14px;margin:0 0 6px">${why ? mEsc(why[0].toUpperCase() + why.slice(1)) + '.' : `It joins the ${MEGA[id].name.toLowerCase()} around ${mEsc(megaStarName(sid))}: ${megaN(id, sid).toLocaleString()} of ${MEGA[id].n.toLocaleString()} so far.`}</p>`;
}
