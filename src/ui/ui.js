// ============================================================
// UI, input, sound and the main loop.
// ============================================================
'use strict';
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// plug: what files loaded after this one add (sound.js, flowtrace.js, returns.js, splits.js): windows, menu buttons, button actions,
// a call each frame and each sim event, and a call when a game starts
const PLUG = { wins: {}, menu: [], acts: [], frame: [], ev: [], start: [], draw: [], entx: [] };
const ui = { cursor: null, dir: 0, hover: null, ghost: null, showPower: false, win: null, winEnt: null, mouse: { x: 0, y: 0, l: false, r: false }, drag: null, started: false, ease: {} };
const fmtW = w => w >= 1e9 ? (w / 1e9).toFixed(2) + ' GW' : w >= 1e6 ? (w / 1e6).toFixed(2) + ' MW' : w >= 1e3 ? (w / 1e3).toFixed(0) + ' kW' : Math.round(w) + ' W';
const kIndex = w => w > 0 ? (Math.log10(w) - 6) / 10 : null;
const name = it => (ITEMS[it] && ITEMS[it].name) || it;
const img = (it, s = 38) => `<img src="${iconURL(it)}" width="${s}" height="${s}" alt="${esc(name(it))}">`;

// ---------- sound: small synthesized clicks and chimes ----------
let AC = null;
// the one audio context: sound.js plays the factory's sound bed and the music on it too, and owns the volume (PLUG.out)
function audio() { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); return AC; }
function sfx(kind, arg) {
  try {
    if (PLUG.sfxOff && PLUG.sfxOff()) return;
    audio();
    // the mining click's pitch wobble must not draw from the game's dice: a benchmark run would then depend
    // on when sounds play (the warnings scan runs on the wall clock). Runs logged before this fix drew one
    // roll per sound; replays of them set window.__sfxLegacy to draw it again (bench/replay-check.mjs, replay.js).
    const wob = window.__sfxLegacy ? Math.random() : (AC.currentTime * 7.31) % 1;
    // sound.js plays the real sounds; the beeps below are left for when it is not loaded
    if (PLUG.play) { PLUG.play(kind, arg); return; }
    const t = AC.currentTime, notes = { place: [[180, .06, 'square', .05]], pick: [[420, .05, 'triangle', .06]], mine: [[300 + wob * 80, .03, 'triangle', .035]], craft: [[660, .05, 'sine', .05]],
      creak: [[70, .5, 'sawtooth', .03], [55, .7, 'sawtooth', .025, .3]], cavein: [[45, 1.2, 'sawtooth', .09], [38, 1.4, 'square', .05, .1], [90, .3, 'triangle', .06, .05]],
      launch: [[48, 2.6, 'sawtooth', .07], [72, 2.2, 'square', .03, .2], [110, 1.6, 'triangle', .05, .5]], goal: [[523, .12, 'triangle', .07], [659, .12, 'triangle', .07, .1], [784, .25, 'triangle', .07, .2]], research: [[392, .1, 'sine', .07], [523, .1, 'sine', .07, .09], [659, .1, 'sine', .07, .18], [1046, .35, 'sine', .06, .27]], deny: [[110, .08, 'sawtooth', .04]],
      win: [[392, .14, 'triangle', .07], [523, .14, 'triangle', .07, .1], [659, .14, 'triangle', .07, .2], [784, .3, 'triangle', .08, .3], [196, .7, 'sine', .06, .3], [1046, .5, 'sine', .04, .42]],
      age: [[98, 2.4, 'sawtooth', .035], [147, 2.2, 'sine', .07, .05], [392, .3, 'triangle', .07, .1], [494, .3, 'triangle', .07, .32], [587, .3, 'triangle', .07, .54], [784, .9, 'triangle', .08, .76], [988, 1.1, 'sine', .05, .98], [1175, 1.4, 'sine', .04, 1.2]] }[kind] || [];
    for (const [f, d, type, v, delay = 0] of notes) {
      const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(v, t + delay); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + d + 0.08);
      o.connect(g); g.connect(PLUG.out ? PLUG.out(AC) : AC.destination); o.start(t + delay); o.stop(t + delay + d + 0.1);
    }
  } catch (e) { /* audio is optional */ }
}

// ---------- power alarm: say once, and name the cause, when a network the engineer can see goes dark ----------
let powerT = 0, powerSaid = '';
function powerWatch(dt) {
  if (ui.demo || !G.player) return;
  powerT += dt; if (powerT < 1) return; powerT = 0;
  const t = powerTrouble().filter(p => p.net !== null), key = t.map(p => p.why).join('|'); // machines with no pole show in the warnings, not as a power cut
  if (key && key !== powerSaid) { toast(`<b>Power is out.</b> ${esc(t[0].why)}.`, 6000); sfx('deny'); }
  powerSaid = key;
}
// ---------- toasts ----------
// a moment: the big card for the wins of the game (every milestone and the 8 ages). One at a time; a newer one replaces the older.
let momentT = 0;
function moment(cls, html, ms) {
  const m = $('moment'); m.className = 'card ' + cls; m.innerHTML = touchText(html); m.hidden = false;
  m.style.animation = 'none'; void m.offsetWidth; m.style.animation = '';
  clearTimeout(momentT); momentT = setTimeout(() => { m.classList.add('out'); momentT = setTimeout(() => { m.hidden = true; }, 450); }, ms);
  const b = m.querySelector('b'), sm = m.querySelector('small');
  if (b) logNote(`<b>${esc(b.textContent)}</b>${sm ? ' ' + esc(sm.textContent) : ''}`);
  m.appendChild(closeX(() => { clearTimeout(momentT); m.hidden = true; }));
}
// the middle of what the player has built on this layer, for the look back over the works
function worksCentre() {
  let n = 0, sx = 0, sy = 0; for (const e of G.planet.ents.values()) if (e.k !== 'rival' && e.k !== 'belt' && e.k !== 'pole') { n++; sx += e.x + (e.w || 1) / 2; sy += e.y + (e.h || 1) / 2; }
  return n >= 4 ? [sx / n, sy / n] : null;
}
// every notification has a × to close it now; the ones that stay up long enough to be news (2.5 s and more, not
// "Crafting X") also go in the message log (L), newest first, a repeat folded into the one before it
function closeX(close) {
  const x = document.createElement('button'); x.className = 'tx'; x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.textContent = '×';
  x.addEventListener('pointerdown', e => e.stopPropagation()); x.onclick = e => { e.stopPropagation(); close(); };
  return x;
}
// a key in brackets for keyboard players only: touch and pad players have buttons for it
const kh = k => inputMode(ui.pad) === 'mouse' ? ` (${k})` : '';
// Touch players have buttons, not keys. Text told to them drops key hints ("(press T)", " (E)") and any sentence
// that is a keyboard or mouse step ("Stand next to them and press F."). Tags are left as they are.
const KEY_PAREN = /\s*\((?:press |key )?[A-Z]\)/g;
const KEY_STEP = /[^.!?]*(?:\b[Pp]ress(?:ing)? [A-Z]\b|\b[Rr]ight[- ](?:click|mouse)|\b[Ss]hift-click|\bCtrl\+[A-Z]|\bEsc\b)[^.!?]*(?:[.!?]+|$)\s*/g;
const noKeys = t => String(t).replace(KEY_PAREN, '').replace(KEY_STEP, '');
const touchText = html => inputMode(ui.pad) !== 'touch' ? html : String(html).split(/(<[^>]*>)/).map((x, i) => i % 2 ? x : noKeys(x)).join('');
const isLean = () => document.body.classList.contains('lean');
const smallScreen = () => matchMedia('(max-width:700px),(max-height:500px)').matches;
// A phone is for playing, not reading: body.lean hides the explaining text in windows (the i button in a window's
// header shows it again) and news toasts keep only their headline (tap one to read the rest; Messages keeps it all).
function setLean() { document.body.classList.toggle('lean', smallScreen() && !ui.demo); }
setLean(); addEventListener('resize', setLean);
try { if (localStorage.getItem('kardashev-details') === '1') document.body.classList.add('details'); } catch (e) { /* private mode */ }
// the headline of a news toast: its bold part, with the rest only if that is a few words ("Researched Freight trains")
const plain = h => h.replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, 'x').trim();
function toastHead(html) {
  const b = html.indexOf('</b>');
  if (b >= 0) { const rest = plain(html.slice(b + 4)); return rest.length <= 24 || rest.length <= 40 && !/[.!?]/.test(rest) ? html : html.slice(0, b + 4); }
  if (plain(html).length <= 60) return html;
  const m = html.match(/^[^<]*?[.!?](?=\s)/); return m ? m[0] : html;
}
let inNews = false; // true while the sim's own news is told (not an answer to something you did)
function toast(html, ms = 3600, news = inNews) {
  html = touchText(html);
  const d = document.createElement('div'); d.className = 'toast card' + (news ? ' news' : '');
  const lean = document.body.classList.contains('lean');
  // a phone mid-build: news waits in Messages, so only what answers your tap shows
  if (lean && news && document.body.classList.contains('holding')) { if (ms >= 2500) logNote(html); return; }
  const head = ms >= 2500 && lean ? toastHead(html) : html;
  d.innerHTML = head;
  if (head !== html) { d.classList.add('cut'); d.onclick = () => { d.classList.remove('cut'); d.onclick = null; d.innerHTML = html; d.appendChild(closeX(() => d.remove())); }; ms = Math.min(ms, 4500); }
  d.appendChild(closeX(() => d.remove())); $('toasts').appendChild(d);
  // a phone shows two at a time: the older ones stay in Messages
  if (smallScreen()) { const all = $('toasts').children; while (all.length > 2) all[0].remove(); }
  setTimeout(() => d.remove(), ms);
  if (ms >= 2500) logNote(html);
}
ui.log = [];
function logNote(html) {
  const last = ui.log[0], t = G.time || 0;
  if (last && last.html === html) { last.n++; last.t = t; } else ui.log.unshift({ html, t, n: 1 });
  if (ui.log.length > 60) ui.log.length = 60;
  $('bLog').classList.remove('locked');
  if (ui.win === 'log') renderWin(true);
}
function agoText(t) { const s = Math.max(0, (G.time || 0) - t); return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : Math.floor(s / 3600) + ' h ago'; }

// ---------- coordinates ----------
function tileAt(mx, my) { if (typeof dioUnproject === 'function') [mx, my] = dioUnproject(mx, my); const S = 32 * cam.zoom; return { x: Math.floor((mx - CW / 2) / S + cam.x), y: Math.floor((my - CH / 2) / S + cam.y) }; }
// A person's hands. Mining and picking up need the engineer beside the thing; building reaches a few tiles.
// A scored run (#bench) keeps REACH, the rule agents play by, so people and AIs are scored alike. Agents never
// come through here: their reach is REACH in api.js.
const HAND = /^#bench/.test(location.hash) ? { mine: REACH, build: REACH } : { mine: 2.6, build: 8 };
function inReach(x, y, r = HAND.build) { return Math.hypot(x + 0.5 - G.player.x, y + 0.5 - G.player.y) <= r; }
let farAt = 0;
function tooFar(what) { const now = performance.now(); if (now - farAt < 1500) return; farAt = now; toast(`Too far to ${what}: walk next to it.`, 1500); sfx('deny'); }
function ghostPos(t, dir = ui.dir) {
  const [w, h] = G.planet.dims(ui.cursor, dir);
  return { x: t.x - ((w - 1) >> 1), y: t.y - ((h - 1) >> 1), dir };
}
// Pumps, water wheels, magma taps and gas skimmers only work facing water, lava or cloud. When the way they are held
// does not fit the spot, turn them to a way that does, so a tap on the shore just works with no rotating (phones).
// A tap on the water itself steps the pump onto the bank beside it, facing the tapped tile.
const FACES = new Set(['pump', 'wheel', 'magma', 'skimmer']);
function fitFacing(t) {
  const P = G.planet, type = ui.cursor, fits = g => P.canPlace(type, g.x, g.y, g.dir);
  const g = ghostPos(t); if (!FACES.has(BUILD[type].kind) || fits(g)) return g;
  for (const k of [1, 3, 2]) { const c = ghostPos(t, (ui.dir + k) & 3); if (fits(c)) return c; }
  if (BUILD[type].w === 1 && BUILD[type].h === 1) {
    let best = null;
    for (let d = 0; d < 4; d++) { const [dx, dy] = DIRS[d], c = { x: t.x - dx, y: t.y - dy, dir: d }; // stand on the bank, face the tap
      if (fits(c)) { const far = Math.hypot(c.x + 0.5 - G.player.x, c.y + 0.5 - G.player.y); if (!best || far < best.far) best = { ...c, far }; } }
    if (best) return { x: best.x, y: best.y, dir: best.dir };
  }
  return g;
}
// A click on a building opens it, whatever is in the hand. The exceptions: the wire tool, a blueprint, a spot
// where the held thing fits (a train on a rail), and a line piece over its own kind (belt on belt), which lays on.
const OPENS = new Set(['chest', 'furnace', 'drill', 'assembler', 'lab', 'boiler', 'engine', 'pole', 'inserter', 'pump', 'stairs', 'lift', 'mpump', 'pipe', 'tank', 'splitter', 'chem', 'well', 'stop', 'accu', 'booster', 'dock', 'pad', 'receiver', 'breaker', 'silo', 'hub', 'solar', 'field', 'scrubber', 'reactor', 'compute', 'oversight', 'turret', 'barracks', 'tradepost', 'wall', 'forge', 'wheel', 'nursery', 'house', 'farm', 'market', 'amenity', 'reclaimer', 'sema', 'lamp', 'dial', 'combi', 'still', 'ward', 'dish', 'rival']);
const LINE_KINDS = new Set(['belt', 'pipe', 'rail', 'road', 'wall']);
// laid by dragging on a phone; a tunnel end is placed one at a time, like a building
const dragLine = B => !!B && LINE_KINDS.has(B.kind) && !B.tunnel;
const opensOnClick = ent => !!ent && (OPENS.has(ent.k) || (ent.k === 'belt' && isWired(G.planet, ent)));
function overBuilding(t) {
  if (ui.bp || (ui.cursor && ITEMS[ui.cursor].wire)) return null;
  const en = G.planet.entAt(t.x, t.y); if (!opensOnClick(en)) return null;
  if (ui.cursor) { const B = BUILD[ui.cursor]; if ((ui.ghost && ui.ghost.ok) || (B && LINE_KINDS.has(B.kind) && B.kind === en.k)) return null; }
  return en;
}
function updateHover() {
  if (!G.planet) return;
  const t = tileAt(ui.mouse.x, ui.mouse.y);
  ui.hover = { ...t, inReach: inReach(t.x, t.y), mineReach: inReach(t.x, t.y, HAND.mine) }; ui.over = null;
  if (ui.cursor && ITEMS[ui.cursor].wire) { ui.ghost = null; ui.showPower = false; return; }
  if (ui.cursor && ITEMS[ui.cursor].tile) {
    const P = G.planet;
    ui.ghost = { tile: true, type: ui.cursor, x: t.x, y: t.y, dir: 0, ok: !tileItemCheck(P, ui.cursor, t.x, t.y) && inReach(t.x, t.y) && (G.inv[ui.cursor] || 0) > 0 && !(Math.floor(G.player.x) === t.x && Math.floor(G.player.y) === t.y) };
  } else if (ui.cursor) {
    const g = fitFacing(t);
    const [gw, gh] = G.planet.dims(ui.cursor, g.dir), p = G.player, solid = !['belt', 'splitter', 'rail', 'road', 'inserter', 'pole'].includes(BUILD[ui.cursor].kind);
    const onPlayer = solid && p.x + 0.3 > g.x && p.x - 0.3 < g.x + gw && p.y + 0.3 > g.y && p.y - 0.2 < g.y + gh;
    ui.ghost = { type: ui.cursor, x: g.x, y: g.y, dir: g.dir, onPlayer, ok: (ITEMS[ui.cursor].train ? !!railAt(G.planet, g.x, g.y) && !trainOnTile(G.planet, g.x, g.y) : !onPlayer && G.planet.canPlace(ui.cursor, g.x, g.y, g.dir)) && inReach(t.x, t.y) && (G.inv[ui.cursor] || 0) > 0 };
  } else ui.ghost = null;
  ui.over = overBuilding(t); if (ui.over && ui.cursor) ui.ghost = null; // over a building the click opens it: no ghost
  cv.style.cursor = ui.over ? 'pointer' : 'crosshair';
  const B = ui.cursor && BUILD[ui.cursor];
  ui.showPower = !!(B && (ui.cursor === 'pole' || B.elec || B.kind === 'engine' || B.kind === 'lift'));
}

// ---------- placing ----------
function tryPlace(dragDir) {
  updateHover();
  const g = ui.ghost; if (!g) return false;
  if (!g.ok) return false;
  const r = window.KARDASHEV.api.place(g.type, g.x, g.y, g.dir); // the shared action layer (api.js)
  if (!r.ok) return false;
  const e = r.entity || { k: 'tile' };
  if (r.entity) {
    ui.undo = { id: r.entity.id, at: performance.now() };
    // a building taken with Q (pipette) carries its recipe to the copies
    if (ui.pipe && ui.pipe.type === g.type && r.entity.recipe !== ui.pipe.recipe) window.KARDASHEV.api.setRecipe(r.entity.x, r.entity.y, ui.pipe.recipe);
  }
  return e;
}

// ---------- input ----------
const cv = $('world');
window.addEventListener('resize', () => { resize(); });
cv.addEventListener('contextmenu', e => e.preventDefault());
// One set of actions, driven by mouse, touch or gamepad.
function aimAt(x, y) {
  ui.mouse.x = x; ui.mouse.y = y; updateHover();
  const t = ui.hover;
  if (ui.mouse.r && G.player.mining && (G.player.mining.x !== t.x || G.player.mining.y !== t.y) && t.mineReach) G.player.mining = { x: t.x, y: t.y, p: 0, noEnt: !!ui.mineGround };
  if (ui.mouse.l && ui.drag && ui.drag.ghosts && (t.x !== ui.drag.x || t.y !== ui.drag.y)) { ui.drag.x = t.x; ui.drag.y = t.y; handBuildAt(t, true); }
  if (ui.mouse.l && ui.cursor && ui.drag) {
    if (t.x !== ui.drag.x || t.y !== ui.drag.y) {
      const dx = Math.sign(t.x - ui.drag.x), dy = Math.sign(t.y - ui.drag.y);
      // lay lines: follow the main axis of the drag
      const nx = ui.drag.x + (Math.abs(t.x - ui.drag.x) >= Math.abs(t.y - ui.drag.y) ? dx : 0), ny = ui.drag.y + (Math.abs(t.x - ui.drag.x) >= Math.abs(t.y - ui.drag.y) ? 0 : dy);
      const isBelt = BUILD[ui.cursor] && BUILD[ui.cursor].kind === 'belt';
      if (isBelt) {
        const d = DIRS.findIndex(([a, b]) => a === nx - ui.drag.x && b === ny - ui.drag.y);
        if (d >= 0) { ui.dir = d; if (ui.drag.e && ui.drag.e.k === 'belt' && ui.drag.e.dir !== d && G.planet.ents.has(ui.drag.e.id)) { ui.drag.e.dir = d; G.planet.dirty = true; } }
      }
      const save = { ...ui.mouse };
      const S = 32 * cam.zoom; [ui.mouse.x, ui.mouse.y] = dioProject((nx + 0.5 - cam.x) * S + CW / 2, (ny + 0.5 - cam.y) * S + CH / 2);
      const placed = tryPlace();
      ui.mouse.x = save.x; ui.mouse.y = save.y; updateHover();
      ui.drag = { x: nx, y: ny, e: placed || G.planet.entAt(nx, ny) };
    }
  }
}
function primaryDown(x, y) {
  if (G.flight) return;
  if (!ui.started) return;
  aimAt(x, y); const t = ui.hover;
  ui.mouse.l = true;
  if (ui.bp) {
    if (ui.bp.mode === 'capture') { if (!ui.bp.a) ui.bp.a = { x: t.x, y: t.y }; else finishCapture(t); }
    else { const bp = G.blueprints.find(b => b.id === ui.bp.id); if (bp) { const o = bpOrigin(bp, ui), r = bpStamp(G.planet, bp, o.x, o.y, ui.bp.rot || 0); sfx(r.planned ? 'place' : 'deny'); toast(r.planned ? `<b>${r.planned} building${r.planned > 1 ? 's' : ''} planned</b>${r.blocked ? ` ${r.blocked} could not go there.` : ''} ${docksOf(G.planet).some(d => ghostsOn(G.planet).some(g => inDock(d, g))) ? 'Drones will build them as chests in range supply the parts.' : 'Put a drone dock in range so drones can build them.'}` : 'Nothing fits there.', 3200); } }
    return;
  }
  if (ui.cursor && ITEMS[ui.cursor].wire) { wireClick(t); return; }
  // a planned building: click it with an empty hand (or holding that building) to build it from your pockets
  { const gh = !G.planet.entAt(t.x, t.y) && ghostAt(G.planet, t.x, t.y);
    if (gh && (!ui.cursor || ui.cursor === gh.t)) { handBuildAt(t, false); ui.drag = { x: t.x, y: t.y, ghosts: true }; return; } }
  if (ui.cursor && !ui.over) {
    const placed = tryPlace();
    if (!placed && ui.ghost && !(G.inv[ui.cursor] > 0) && !G.queue.some(q => q.final && RECIPE[q.id].out[ui.cursor])) { toast(`Out of ${esc(name(ui.cursor))}.`, 1800); sfx('deny'); }
    else if (!placed && ui.ghost && !ui.ghost.tile && !ui.ghost.ok) { const g = ui.ghost; // say why, once per tap, in a few words
      if (!inReach(t.x, t.y)) { if (!(ui.ease.goBuild && ui.ease.goBuild(g))) tooFar('build there'); } else { toast(g.onPlayer ? 'You are standing there.' : `Can't build here.${placeRule(g.type) ? ' ' + placeRule(g.type) : ''}`, 1800); sfx('deny'); } }
    ui.drag = { x: t.x, y: t.y, e: placed || G.planet.entAt(t.x, t.y) };
  } else {
    const ent = G.planet.entAt(t.x, t.y);
    if (ent && ent.k !== 'rival' && opensOnClick(ent)) openEntity(ent);
    else if (!ent && ruinAt(G.planet, t.x, t.y)) openWin('ruins');
    else if (ent && ent.k === 'rival') { const r = rivalOf(ent.rid); if (r && r.state === 'assimilated') openEntity(ent); else if (r && r.contact) openWin('rivals'); else toast('Strangers live here. You have not made contact yet: get closer.', 2500); }
  }
}
function primaryUp() {
  ui.mouse.l = false; ui.drag = null;
  // capture: drag a box, or tap two corners
  if (ui.bp && ui.bp.mode === 'capture' && ui.bp.a && ui.hover && (ui.hover.x !== ui.bp.a.x || ui.hover.y !== ui.bp.a.y)) finishCapture(ui.hover);
}
function finishCapture(t) {
  const a = ui.bp.a, copy = ui.bp.copy, bp = bpCapture(G.planet, a.x, a.y, t.x, t.y);
  if (!bp) { ui.bp.a = null; toast('No buildings in that box. Drag over part of the factory.', 2500); sfx('deny'); return; }
  ui.bp = { mode: 'place', id: bp.id, rot: 0 }; sfx('craft'); renderHotbar(true);
  if (copy) copyText(bpToString(bp));
  const touch = document.body.classList.contains('touch');
  toast(`<b>${esc(bp.name)} saved</b> ${bp.items.length} buildings, ${bp.w}×${bp.h}${copy ? ', and its blueprint string is on your clipboard' : ''}. ${ui.pad ? 'A to stamp it, RT to turn it, B to stop.' : touch ? 'Tap to stamp it, Rotate to turn it, Hand to stop.' : 'Click to stamp it, R to turn it, right click or Esc to stop.'}`, 5000);
}
// build the planned building under t from the engineer's pockets
function handBuildAt(t, quiet) {
  const P = G.planet, gh = !P.entAt(t.x, t.y) && ghostAt(P, t.x, t.y); if (!gh) return false;
  if (!t.inReach) { if (!quiet) { toast('Out of reach: walk closer to build it.', 1400); sfx('deny'); } return false; }
  const why = buildGhostByHand(P, gh);
  if (!why) { sfx('place'); return true; }
  if (!quiet) { toast(why === 'noitem' ? `No ${esc(name(gh.t).toLowerCase())} in your pockets. Craft one (E), or let drones build it.` : 'Something is in the way.', 2000); sfx('deny'); }
  return false;
}
function copyText(s) {
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(s).catch(() => {}); return true; } } catch (e) { /* no clipboard */ }
  return false;
}
// a blueprint string from anywhere: save it and put it in hand
function importBlueprint(str, quiet) {
  const r = bpImport(str);
  if (r.error) { if (!quiet) { toast(esc(r.error), 3000); sfx('deny'); } return null; }
  closeWin(); bpMode({ mode: 'place', id: r.bp.id, rot: 0 }); sfx('craft');
  toast(`<b>${esc(r.bp.name)} pasted</b> ${r.bp.items.length} buildings, ${r.bp.w}×${r.bp.h}. Stamp it where you like.`, 4000);
  return r.bp;
}
// the signal wire tool: click one end, then the other; clicking a joined pair cuts the wire
function wireClick(t) {
  const P = G.planet, e = P.entAt(t.x, t.y);
  if (!e || !WIREABLE.has(e.k)) {
    if (ui.wireA) { ui.wireA = null; toast('Wire dropped.', 1200); } else toast('Signal wires join chests, belts, inserters, stations, lamps, dial boxes, comparators, reckoners and poles.', 2600);
    sfx('deny'); return;
  }
  if (!t.inReach) { toast('Out of reach.', 1200); sfx('deny'); return; }
  const port = portAt(e, t.x, t.y), end = e.k === 'combi' ? (port ? ' (front end: out)' : ' (back end: in)') : '';
  const a = ui.wireA && P.ents.get(ui.wireA.id);
  if (!a) { ui.wireA = { id: e.id, port }; sfx('pick'); toast(`Wire from the ${esc(name(e.type).toLowerCase())}${end}. Now ${inputMode(ui.pad) === 'touch' ? 'tap' : 'click'} what to join it to.`, 2400); return; }
  const r = wireToggle(P, a, ui.wireA.port, e, port);
  if (!r.ok) { toast(esc(r.error), 2600); sfx('deny'); return; }
  sfx('place'); ui.wireA = r.cut ? null : { id: e.id, port };
  toast(r.cut ? 'Wire cut.' : `Joined${end}. Click another to carry on, right click to stop.`, 2000);
}
function bpMode(m) { if (m) setCursor(null); ui.bp = m; renderHotbar(true); }
function startCapture(copy) {
  closeWin(); bpMode({ mode: 'capture', a: null, copy: !!copy });
  const touch = document.body.classList.contains('touch');
  toast(`<b>${copy ? 'Copy' : 'Capture'}</b> ${ui.pad ? 'Hold A on one corner and let go on the other.' : touch ? 'Drag a box over the buildings, or tap two corners. Hand to stop.' : 'Drag a box over the buildings (or click two corners). Esc or right click to stop.'}`, 4000);
}
function secondaryDown(x, y) {
  if (!ui.started || G.flight) return; aimAt(x, y);
  if (ui.ease.stop) ui.ease.stop();
  if (ui.bp) { ui.bp = null; return; }
  if (ui.wireA) { ui.wireA = null; toast('Wire dropped.', 1200); return; }
  // with something in the hand, the second button only puts it away: nothing is ever picked up or mined by accident
  if (ui.cursor) { setCursor(null); sfx('pick'); return; }
  const gh = !G.planet.entAt(ui.hover.x, ui.hover.y) && ghostAt(G.planet, ui.hover.x, ui.hover.y);
  if (gh) { cancelGhost(gh); sfx('pick'); return; }
  ui.mouse.r = true; ui.mineGround = ui.hover.mineReach && !G.planet.entAt(ui.hover.x, ui.hover.y);
  if (ui.hover.mineReach) G.player.mining = { x: ui.hover.x, y: ui.hover.y, p: 0 };
  else { const P = G.planet, h = ui.hover, k = P.inb(h.x, h.y) ? P.idx(h.x, h.y) : -1, en = P.entAt(h.x, h.y); if (en) tooFar('pick it up'); else if (k >= 0 && (P.feat[k] || P.ore[k] || P.tile[k] === T_ROCK)) tooFar('mine'); }
}
function secondaryUp() { ui.mouse.r = false; if (G.player) G.player.mining = null; }
// Ctrl+Z (left stick click, the Undo button on touch): take back the building just placed, with whatever is in
// it, or put back the building just picked up, with its recipe. Not in a scored run, where both cost time.
function undoPlace() {
  const u = ui.undo, bench = /^#bench/.test(location.hash); ui.undo = null;
  if (u && u.back && !bench) {
    const b = u.back, r = window.KARDASHEV.api.place(b.type, b.x, b.y, b.dir);
    if (!r.ok || !r.entity) { toast(`Can't put the ${esc(name(b.type).toLowerCase())} back there.`, 1800); sfx('deny'); return; }
    if (b.recipe && r.entity.recipe !== b.recipe) window.KARDASHEV.api.setRecipe(r.entity.x, r.entity.y, b.recipe);
    sfx('place'); toast(`Put the ${esc(name(b.type).toLowerCase())} back.`, 1600); updateHover(); return;
  }
  const en = u && u.id !== undefined && !bench && G.planet.ents.get(u.id);
  if (!en) { toast('Nothing to take back.', 1400); sfx('deny'); return; }
  const what = name(en.type); pickUp(en); sfx('pick'); toast(`Took back the ${esc(what.toLowerCase())}.`, 1600); updateHover();
}
// a building picked up by hand can be put back: remember what is being lifted while the ring fills,
// and offer the undo once it is gone from the map. The finger or button may still be down then (the hold
// goes on to mine the ground below), so a gone building counts whatever the hand does next.
function watchPickUp() {
  const m = G.player.mining, P = G.planet, w = ui.lifting;
  if (w && !P.ents.has(w.id)) { ui.lifting = null; if (!/^#bench/.test(location.hash)) ui.undo = { back: w, at: performance.now() }; }
  else if (w && !m) ui.lifting = null;
  const en = m && !m.noEnt && P.inb(m.x, m.y) && P.entAt(m.x, m.y);
  if (en && BUILD[en.type] && !BUILD[en.type].rival) ui.lifting = { id: en.id, type: en.type, x: en.x, y: en.y, dir: en.dir || 0, recipe: en.recipe || null };
  const tb = $('tUndo'), show = !!ui.undo && performance.now() - ui.undo.at < 5000; if (tb && tb.hidden === show) tb.hidden = !show;
}
function rotateAction(back) {
  if (ui.bp && ui.bp.mode === 'place') { ui.bp.rot = ((ui.bp.rot || 0) + (back ? 3 : 1)) & 3; return; }
  if (ui.cursor) { ui.dir = (ui.dir + (back ? 3 : 1)) & 3; sfx('rotate'); updateHover(); if (ui.tapGhost && ui.ghost) { const d = G.planet.dims(ui.ghost.type, ui.ghost.dir); Object.assign(ui.tapGhost, { x: ui.ghost.x, y: ui.ghost.y, w: d[0], h: d[1] }); } }
  else if (ui.hover) { const en = G.planet.entAt(ui.hover.x, ui.hover.y); if (en && BUILD[en.type].rot && en.w === en.h) { tunnelEmpty(en); en.dir = (en.dir + 1) & 3; G.planet.dirty = true; if (BUILD[en.type].tunnel && en.k === 'belt') tunnelRepair(); sfx('rotate'); } }
}
function handAction() {
  if (ui.bp) { ui.bp = null; renderHotbar(true); return; }
  if (ui.cursor) setCursor(null);
  else if (ui.hover) { const en = G.planet.entAt(ui.hover.x, ui.hover.y); if (en) { setCursor(en.type); ui.dir = en.dir; ui.pipe = en.recipe ? { type: en.type, recipe: en.recipe } : null; updateHover(); } }
}
const zoomBy = f => { cam.zoom = Math.min(2.6, Math.max(0.35, cam.zoom * f)); updateHover(); };

// mouse and pen
cv.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { ui.pad = false; aimAt(e.clientX, e.clientY); } });
cv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') return;
  ui.pad = false;
  if (e.button === 0) primaryDown(e.clientX, e.clientY); else if (e.button === 2) secondaryDown(e.clientX, e.clientY);
});
window.addEventListener('pointerup', e => { if (e.pointerType === 'touch') return; if (e.button === 0) primaryUp(); if (e.button === 2) secondaryUp(); });

// touch: tap to place or open, press and hold to mine, two fingers to zoom
const touches = new Map(); let tGesture = null;
cv.addEventListener('touchstart', e => {
  e.preventDefault(); document.body.classList.add('touch');
  for (const t of e.changedTouches) touches.set(t.identifier, { x: t.clientX, y: t.clientY });
  if (touches.size === 2) {
    if (tGesture) { clearTimeout(tGesture.timer); if (tGesture.mode === 'mine') secondaryUp(); if (tGesture.mode === 'place') primaryUp(); }
    const [a, b] = [...touches.values()]; tGesture = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; return;
  }
  if (touches.size > 1) return;
  const t = e.changedTouches[0], x = t.clientX, y = t.clientY;
  if (ui.cursor || ui.bp) {
    // a single building is set down in two taps: the first shows where it will go (drag to move it), a tap on that
    // spot places it. Line pieces paint as the finger drags, and a tap on a building opens it.
    const B = ui.cursor && BUILD[ui.cursor], g0 = ui.tapGhost, tt = tileAt(x, y);
    if (g0 && ((tt.x >= g0.x && tt.x < g0.x + g0.w && tt.y >= g0.y && tt.y < g0.y + g0.h) || (tt.x === g0.tx && tt.y === g0.ty))) { ui.tapGhost = null; tGesture = { mode: 'place' }; primaryDown(g0.mx, g0.my); return; }
    aimAt(x, y);
    if (!ui.bp && B && !dragLine(B) && !ITEMS[ui.cursor].wire && !ITEMS[ui.cursor].tile && !ui.over) { tGesture = { mode: 'aim' }; return; }
    ui.tapGhost = null; tGesture = { mode: 'place' }; primaryDown(x, y); return;
  }
  aimAt(x, y);
  tGesture = { mode: 'wait', x, y, sx: x, sy: y, timer: setTimeout(() => { if (tGesture && tGesture.mode === 'wait') { tGesture.mode = 'mine'; secondaryDown(tGesture.x, tGesture.y); } }, 260) };
}, { passive: false });
cv.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) if (touches.has(t.identifier)) touches.set(t.identifier, { x: t.clientX, y: t.clientY });
  if (!tGesture) return;
  if (tGesture.mode === 'pinch' && touches.size >= 2) { const [a, b] = [...touches.values()]; cam.zoom = Math.min(2.6, Math.max(0.35, tGesture.z * Math.hypot(a.x - b.x, a.y - b.y) / tGesture.d));
    if (ui.ease.look) { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; panView(mx - tGesture.mx, my - tGesture.my); tGesture.mx = mx; tGesture.my = my; } // two fingers also move the view
    return; }
  const t = e.changedTouches[0];
  if (tGesture.mode === 'wait') { tGesture.x = t.clientX; tGesture.y = t.clientY;
    // Helpers, Look around: a finger that slides before the hold begins moves the view
    if (ui.ease.look && Math.hypot(t.clientX - tGesture.sx, t.clientY - tGesture.sy) > 12) { clearTimeout(tGesture.timer); tGesture.mode = 'pan'; tGesture.px = t.clientX; tGesture.py = t.clientY; }
    return; }
  if (tGesture.mode === 'pan') { panView(t.clientX - tGesture.px, t.clientY - tGesture.py); tGesture.px = t.clientX; tGesture.py = t.clientY; return; }
  aimAt(t.clientX, t.clientY);
}, { passive: false });
function touchEnd(e) {
  for (const t of e.changedTouches) touches.delete(t.identifier);
  if (!tGesture || touches.size) return;
  const g = tGesture; tGesture = null;
  if (g.mode === 'wait') { clearTimeout(g.timer); if (ui.ease.tap && ui.ease.tap(g.x, g.y)) return; primaryDown(g.x, g.y); primaryUp(); }
  else if (g.mode === 'mine') secondaryUp();
  else if (g.mode === 'place') primaryUp();
  else if (g.mode === 'aim') { const gh = ui.ghost; ui.tapGhost = gh && !gh.tile ? { x: gh.x, y: gh.y, w: G.planet.dims(gh.type, gh.dir)[0], h: G.planet.dims(gh.type, gh.dir)[1], mx: ui.mouse.x, my: ui.mouse.y, tx: ui.hover.x, ty: ui.hover.y } : null; }
}
// the view let go of the engineer (Helpers, Look around): it follows the finger until the engineer walks again
function panView(dx, dy) { const S = 32 * cam.zoom; if (!ui.free) { ui.free = { x: cam.x, y: cam.y }; ui.freeOn = G.planet; ui.pan = null; } ui.free.x -= dx / S; ui.free.y -= dy / S; cam.x = ui.free.x; cam.y = ui.free.y; }
cv.addEventListener('touchend', touchEnd); cv.addEventListener('touchcancel', touchEnd);

// on-screen stick
{
  const joy = $('joy'), knob = joy.querySelector('i'); let id = null;
  const set = (x, y) => { const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
    let dx = (x - cx) / R, dy = (y - cy) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    analog.x = Math.abs(dx) > 0.15 ? dx : 0; analog.y = Math.abs(dy) > 0.15 ? dy : 0; knob.style.transform = `translate(${dx * R * 0.6}px,${dy * R * 0.6}px)`; };
  joy.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; joy.setPointerCapture(id); set(e.clientX, e.clientY); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === id) set(e.clientX, e.clientY); });
  const end = e => { if (e.pointerId !== id) return; id = null; analog.x = analog.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  $('tRot').addEventListener('pointerdown', e => { e.preventDefault(); rotateAction(); });
  $('tHand').addEventListener('pointerdown', e => { e.preventDefault(); handAction(); });
  $('tUndo').addEventListener('pointerdown', e => { e.preventDefault(); undoPlace(); });
  $('tZin').addEventListener('pointerdown', e => { e.preventDefault(); zoomBy(1.2); });
  $('tZout').addEventListener('pointerdown', e => { e.preventDefault(); zoomBy(1 / 1.2); });
}
if (window.matchMedia && matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

cv.addEventListener('wheel', e => { e.preventDefault(); zoomBy(e.deltaY > 0 ? 0.88 : 1.14); }, { passive: false });
window.addEventListener('keydown', e => {
  if (!ui.started) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) { if (e.key === 'Escape') e.target.blur(); return; }
  // Ctrl+C: copy an area as a blueprint; Ctrl+V pastes (see the paste listener)
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !String(getSelection())) { e.preventDefault(); startCapture(true); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!e.repeat) undoPlace(); return; }
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys[k] = true; e.preventDefault(); return; }
  if (e.repeat) return;
  if (k === 'e') toggleWin('inv');
  else if (k === 't') toggleWin('tech');
  else if (k === 'm') { if (ui.system) window.KARDASHEV.space.close(); else if (!G.flight) window.KARDASHEV.space.open(); }
  else if (k === 'escape') { if (ui.win) closeWin(); else if (ui.bp) { ui.bp = null; renderHotbar(true); } else if (ui.wireA) ui.wireA = null; else setCursor(null); }
  else if (k === 'b') toggleWin('bp');
  else if (k === 'o') toggleWin('stats');
  else if (k === 'p') toggleWin('people');
  else if (k === 'j') toggleWin('ruins');
  else if (k === 'g') { if (ui.system && window.KARDASHEV.space.view.mode === 'galaxy') window.KARDASHEV.space.close(); else if (!G.flight && G.age >= AGES.findIndex(a => a.id === 'galactic')) window.KARDASHEV.space.galaxy(); }
  else if (k === 'l') { if (ui.log.length) toggleWin('log'); }
  else if (k === 'v') { if (Object.values(G.rivals || {}).some(r => r.contact)) toggleWin('rivals'); }
  else if (k === 'f') { if (useStairs()) sfx('place'); }
  else if (k === 'r') rotateAction(e.shiftKey);
  else if (k === 'q') handAction(); else if (/^[0-9]$/.test(k)) { const list = hotbarItems(), i = k === '0' ? 9 : +k - 1; if (list[i]) hotbarPick(list[i]); }
});
// Ctrl+V: a blueprint string on the clipboard goes into your hand; otherwise the last blueprint does
window.addEventListener('paste', e => {
  if (!ui.started || G.flight) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const s = (e.clipboardData && e.clipboardData.getData('text')) || '';
  e.preventDefault();
  if (s.trim().startsWith(BP_PREFIX)) { importBlueprint(s); return; }
  const last = G.blueprints[G.blueprints.length - 1];
  if (last) { closeWin(); bpMode({ mode: 'place', id: last.id, rot: 0 }); } else toast('No blueprint to paste yet. Ctrl+C and drag over part of the factory first.', 2600);
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; if (e.key === 'Alt') ui.alt = false; });
// hold Alt to see the name of every ore patch in view
window.addEventListener('keydown', e => { if (e.key === 'Alt') { ui.alt = true; e.preventDefault(); } });
window.addEventListener('blur', () => { ui.alt = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; ui.mouse.l = ui.mouse.r = false; });

function setCursor(it) { if (it && ui.bp) { ui.bp = null; hbKey = ''; } if (it !== ui.cursor) ui.wireA = null; ui.pipe = null; ui.tapGhost = null; ui.cursor = it; if (it && !(BUILD[it] && BUILD[it].rot)) ui.dir = 0; updateHover(); renderHotbar(); }

// ---------- hotbar ----------
function known(it) { return (G.inv[it] || 0) > 0 || RECIPES.some(r => r.out[it] && recipeUnlocked(r)) || itemKnown(it); }
function hotbarItems() { return hotbarGrouped(HOTBAR.filter(it => known(it) && hotbarMet(it))).flatMap(g => g[1]); }
function hotbarPick(it) {
  if (ui.cursor === it) { setCursor(null); return; }
  if (!(G.inv[it] > 0)) { const r = RECIPES.find(r => r.out[it] && recipeUnlocked(r)); if (r && craft(r.id, 1)) { sfx('craft'); toast(`Crafting ${esc(name(it))}`, 1400); } else { sfx('deny'); toast(`Not enough materials for ${esc(name(it))}`, 1600); } }
  setCursor(it);
}
let hbKey = '';
function renderHotbar(force) {
  const list = hotbarItems(), key = list.map(it => it + (G.inv[it] || 0)).join() + ui.cursor + (ui.bp ? ui.bp.mode + ui.bp.id : '') + inputMode(ui.pad);
  if (key === hbKey && !force) return; hbKey = key;
  let i = 0; const keys = inputMode(ui.pad) === 'mouse'; // slot numbers are keyboard keys: not shown on touch or pad
  const slot = it => { const n = i++; return `<div class="slot${ui.cursor === it ? ' on' : ''}${G.inv[it] ? '' : ' zero'}" data-hb="${it}"${n < 10 ? ` data-key="${(n + 1) % 10}"` : ''}>${n < 10 && keys ? `<span class="key">${(n + 1) % 10}</span>` : ''}${img(it)}<span class="n">${G.inv[it] || ''}</span></div>`; };
  const h = $('hand'); h.hidden = !(ui.cursor && BUILD[ui.cursor]) && !ui.bp;
  const touch = document.body.classList.contains('touch'), bpIn = ui.bp && ui.bp.mode === 'place' && G.blueprints.find(b => b.id === ui.bp.id);
  if (ui.bp) h.innerHTML = ui.bp.mode === 'capture' ? `<b>${ui.bp.copy ? 'Copy' : 'Capture'}</b>${ui.pad ? 'Hold A on one corner, let go on the other. B stops.' : touch ? 'Drag over the buildings to save. Hand stops.' : 'Drag over the buildings to save. Esc stops.'}`
    : `<b>${esc(bpIn ? bpIn.name : 'Blueprint')}</b>${ui.pad ? 'A stamps it · RT turns it · B stops' : touch ? 'Tap to stamp · Rotate turns it · Hand stops' : 'Click to stamp · R turns it · Esc stops'}`;
  else if (!h.hidden) { const B = BUILD[ui.cursor], two = touch && !ui.pad && !dragLine(B);
    if (document.body.classList.contains('lean')) {
      // a phone: the lit hotbar slot already says what you hold, so only a building you have never placed gets a line, and only how to place it
      const line = dragLine(B);
      if (G.stats.built && G.stats.built[ui.cursor]) h.hidden = true;
      else h.innerHTML = `<b>${esc(name(ui.cursor))}</b>${ui.pad ? 'A places it' : line ? 'Drag to lay a line' : 'Tap twice to place'}`;
    } else h.innerHTML = `<b>${esc(name(ui.cursor))}</b>${esc(handHint(ui.cursor))}${ui.pad ? ` <span class="hh">${padWords('B')} puts it away</span>` : two ? ' <span class="hh">Tap twice to place</span>' : touch ? '' : ' <span class="hh">Right click puts it away</span>'}`; }
  const holding = !!(ui.cursor || ui.bp);
  // picking up a building on a phone clears the news off the map; it stays in Messages
  if (holding && !document.body.classList.contains('holding') && document.body.classList.contains('lean')) $('toasts').querySelectorAll('.toast.news').forEach(t => t.remove());
  document.body.classList.toggle('holding', holding);
  { const held = !!(ui.cursor || ui.bp), turns = !!(ui.bp ? ui.bp.mode === 'place' : ui.cursor && BUILD[ui.cursor] && BUILD[ui.cursor].rot);
    $('tHand').textContent = held ? 'Put away' : 'Hand'; $('tRot').style.visibility = !held || turns ? '' : 'hidden'; }
  $('hotbar').innerHTML = hotbarGrouped(list).map(([g, its]) => `<div class="grp"><i>${g}</i>${its.map(slot).join('')}</div>`).join('');
}
// on touch, a short tap acts and a press-and-hold explains
function longPress(el, sel, act, explain) {
  let hold = null;
  el.addEventListener('pointerdown', e => {
    const s = e.target.closest(sel); if (!s) return;
    if (e.pointerType !== 'touch') { act(s, e); return; }
    const x = e.clientX, y = e.clientY;
    hold = { s, e, done: false, timer: setTimeout(() => { hold.done = true; const h = explain(s); if (h) { showTip(h, x - 140, y - 170, s); ui.tipUntil = performance.now() + 3500; setTimeout(() => { $('tip').style.display = 'none'; }, 3500); } }, 450) };
  });
  el.addEventListener('pointerup', () => { if (!hold) return; clearTimeout(hold.timer); if (!hold.done) act(hold.s, hold.e); hold = null; });
  el.addEventListener('pointercancel', () => { if (hold) clearTimeout(hold.timer); hold = null; });
}
longPress($('hotbar'), '[data-hb]', s => hotbarPick(s.dataset.hb), s => tipHTML('item', s.dataset.hb));

// ---------- windows ----------
function toggleWin(w) { if (ui.win === w) closeWin(); else openWin(w); }
function openWin(w, ent) { $('tip').style.display = 'none'; ui.pick = null; ui.win = w; ui.winEnt = ent || null; $('win').classList.add('open'); renderWin(true); }
function closeWin() { ui.win = null; ui.winEnt = null; ui.pick = null; $('win').classList.remove('open'); $('tip').style.display = 'none'; }
function openEntity(e) { openWin('ent', e); }
$('wx').onclick = closeWin;
// the i button: the explaining text that phones hide, on or off for every window (remembered)
// A phone window shows state and actions. A paragraph that is not marked "keep" keeps its first sentence when that
// is short, and the rest (or all of it) waits behind the i button with the other explaining text.
function leanTrim(root) {
  if (!isLean()) return;
  for (const p of root.querySelectorAll('p:not(.keep):not(.dtl):not(.desc):not(.lg):not([id])')) {
    if (p.closest('.dtl,.tc,.state,.keep') || /--mute/.test(p.getAttribute('style') || '') || p.querySelector('button,input,textarea,a,[data-act]')) continue;
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let n, len = 0, cut = null;
    while ((n = w.nextNode())) { const m = /[.!?](?=\s|$)/.exec(n.data); if (m) { cut = [n, m.index + 1]; len += m.index + 1; break; } len += n.data.length; }
    if (len > 72) { p.classList.add('dtl'); continue; }
    if (!cut) continue;
    const r = document.createRange(); r.setStart(cut[0], cut[1]); r.setEndAfter(p.lastChild);
    if (!r.toString().trim()) continue;
    const sp = document.createElement('span'); sp.className = 'dtl'; sp.appendChild(r.extractContents()); p.appendChild(sp);
  }
}
const DTL = '.dtl,p[style*="--mute"]:not(.keep),.desc,.tc p,.ladder span,.fact small:not(.keep),.why';
function detailsBtn() { const b = $('wi'), on = document.body.classList.contains('details'); b.hidden = !document.body.classList.contains('lean') || !$('wb').querySelector(DTL); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'Hide details' : 'Show details'); }
$('wi').onclick = () => { const on = document.body.classList.toggle('details'); try { localStorage.setItem('kardashev-details', on ? '1' : '0'); } catch (e) { /* private mode */ } detailsBtn(); };
$('bInv').onclick = () => toggleWin('inv'); $('bTech').onclick = () => toggleWin('tech');
$('tl').onclick = () => toggleWin('ages'); $('res').onclick = () => openWin('tech');
$('bMenu').onclick = () => toggleWin('menu');
$('bMore').onclick = () => { const m = $('menu'), o = !m.classList.contains('open'); m.classList.toggle('open', o); $('bMore').setAttribute('aria-expanded', o); };
for (const id of ['bTech', 'bBp', 'bStat', 'bRiv', 'bRuin', 'bLog', 'bSys', 'bGal', 'bMenu']) $(id).addEventListener('click', () => { $('menu').classList.remove('open'); $('bMore').setAttribute('aria-expanded', false); });
$('overNew').onclick = () => { try { localStorage.removeItem('kardashev-save'); } catch (x) {} $('over').classList.remove('open'); startGame(false); };
$('overBack').onclick = () => { const d = prewarData(); if (!d) return; $('over').classList.remove('open'); startGame(true, undefined, d); keepSave(); };
$('ppl').parentNode.style.cursor = 'pointer'; $('ppl').parentNode.title = 'Homes, food and morale'; $('ppl').parentNode.onclick = () => toggleWin('people');
$('clim').parentNode.style.cursor = 'pointer'; $('clim').parentNode.title = 'Climate and shortcuts'; $('clim').parentNode.onclick = () => toggleWin('climate');
$('pulse').onclick = ev => { ev.stopPropagation(); toggleWin('stats'); };
$('bLog').onclick = () => toggleWin('log'); $('bBp').onclick = () => toggleWin('bp'); $('bStat').onclick = () => toggleWin('stats'); $('bRiv').onclick = () => toggleWin('rivals'); $('bRuin').onclick = () => toggleWin('ruins');
$('bGal').onclick = () => { if (ui.system && window.KARDASHEV.space.view.mode === 'galaxy') window.KARDASHEV.space.close(); else if (!G.flight) window.KARDASHEV.space.galaxy(); };
$('bSys').onclick = () => { if (ui.system) window.KARDASHEV.space.close(); else if (!G.flight) window.KARDASHEV.space.open(); };

const GROUPS = [['Logistics', ['chest', 'iron-chest', 'belt', 'fast-belt', 'splitter', 'belt-tunnel', 'fast-belt-tunnel', 'burner-inserter', 'inserter', 'fast-inserter', 'pole']],
  ['Production', ['burner-drill', 'electric-drill', 'stone-furnace', 'mine-stairs', 'mine-lift', 'offshore-pump', 'boiler', 'steam-engine', 'workshop', 'assembler', 'assembler-2', 'lab']],
  ['Intermediates', ['iron-gear', 'copper-cable', 'circuit', 'red-science', 'green-science']],
  ['Industrial and Computer Ages', ['engine-unit', 'concrete', 'steel-furnace', 'blue-science', 'processor', 'solar-panel', 'purple-science']],
  ['Rails and signals', ['rail', 'train-stop', 'freight-train', 'semaphore', 'junction-semaphore', 'signal-wire', 'dial-box', 'comparator', 'reckoner', 'signal-lamp']],
  ['People', ['cottage', 'farm', 'market-hall', 'tavern', 'row-houses', 'tower-block', 'broadcast-tower', 'greenhouse', 'meal-pack', 'arcology']],
  ['Climate', ['water-wheel', 'tree-nursery', 'lightning-rod', 'reclaimer', 'scrubber', 'force-field']],
  ['Space Age', ['low-density-structure', 'rocket-fuel', 'rocket-control-unit', 'rocket-silo', 'colony-pod']],
  ['Strange worlds', ['magma-tap', 'heat-coil', 'sky-deck', 'lift-cell', 'gas-skimmer']],
  ['Thren', ['still-engine', 'listening-dish']]];
// the road ahead: one lane per age, done in green, open ones bright, the rest dim
function techRoad() {
  const by = AGES.map(() => []); let ai = 0;
  for (const t of TECHS) { by[Math.min(AGES.length - 1, ai)].push(t); if (t.age) ai = AGES.findIndex(a => a.id === t.age); }
  return '<h4 style="margin-top:16px">The road ahead</h4><div class="road">' + by.map((list, i) => { if (!list.length || i > G.age + 1) return '';
    const done = list.filter(t => G.tech.done[t.id]).length;
    return `<div class="lane"><b class="${i === G.age ? 'now' : ''}">${esc(AGES[i].name)}<span>${done} of ${list.length}${i === G.age ? ' · now' : ''}</span></b><div class="nodes">${list.map(t => { const d = G.tech.done[t.id], av = !d && techAvailable(t);
      // research further on than the next step stays a blank: it gets its name when what it needs is done
      if (!techShown(t)) return '<span class="nd q" title="Opens further on">?</span>';
      return `<span class="nd${d ? ' d' : av ? ' a' : ''}${G.tech.cur === t.id ? ' cur' : ''}"${av ? ` data-tech="${t.id}"` : ''} title="${esc(t.text)}">${esc(t.name)}</span>`; }).join('')}</div></div>`; }).join('') +
    (G.age + 2 < AGES.length ? `<p style="color:var(--mute);font-size:13px;margin:6px 0 0">A ? is research further on: it gets its name when what it needs is done. Later ages show here as you reach them.</p>` : '') + '</div>';
}
// a machine window leads with what is wrong and how to fix it
function statusFix(e, txt, cls) {
  const b = BUILD[e.type] || {}, n = e.net >= 0 && World.nets.get(e.net);
  const tone = cls === 'bad' ? 'bad' : cls === 'ok' ? 'ok' : 'idle';
  if (b.elec && e.k !== 'pole') {
    if (!n) return { cls: 'bad', title: 'Not working: no power', fix: 'Put a power pole within reach of it, linked to poles from your engines.' };
    if (!n.cap) return { cls: 'bad', title: 'Not working: no power', fix: 'Its poles are not linked to anything that makes power. Run poles from your steam engines (or other power) to here.' };
    if (n.sat < 0.6) return { cls: 'warn', title: `Slow: only ${Math.round(n.sat * 100)}% power`, fix: 'Your engines make less than your machines want. Build more power.' };
  }
  if (e.status === 'noinput') {
    const r = e.recipe && RECIPE[e.recipe], miss = r ? Object.keys(r.in).filter(k => (e.inv[k] || 0) < r.in[k]).map(k => name(k)) : [];
    return { cls: 'warn', title: 'Waiting for ingredients', fix: miss.length ? `Needs ${miss.join(', ')}. Bring it by inserter from a belt or chest, or put some in by hand.` : 'Feed it with an inserter from a belt or chest.' };
  }
  if (e.status === 'blocked') return { cls: 'warn', title: 'Stopped: output full', fix: 'Put an inserter at its output to take things away, onto a belt or into a chest.' };
  if (e.status === 'nofuel') return { cls: 'bad', title: 'Not working: no fuel', fix: 'Put coal or wood in its fuel slot, or feed it with an inserter.' };
  if (!e.recipe && b.kind === 'assembler') return { cls: 'warn', title: 'Idle: no recipe', fix: 'Pick what it should make below.' };
  return { cls: tone === 'bad' ? 'bad' : tone === 'ok' ? 'ok' : 'idle', title: txt || 'Idle', fix: '' };
}
let lastWin = '';
$('wb').addEventListener('input', ev => { if (ev.target.id === 'craftQ') { ui.craftQ = ev.target.value; renderWin(true); } });
// what moves a rival's mood: steady reasons a minute, and what happened lately
function rivalWhyHTML(r) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = v => v < 0 ? 'var(--bad)' : '#9fd88a', fmt = v => (v > 0 ? '+' : '') + (Math.abs(v) < 1 ? v.toFixed(1) : Math.round(v));
  const w = worldOf(r.w), parts = (r.why || []).map(([k, v]) => `<span style="white-space:nowrap;color:${col(v)}">${esc(k)}${k === 'Climate damage' && w ? ` (your share ${Math.round(climateShare(w) * 100)}%)` : ''} ${fmt(v * 60)}/min</span>`);
  const news = (r.news || []).filter(n => G.time - n[2] < 600).map(([k, v]) => `<span style="white-space:nowrap;color:${col(v)}">${esc(k)} ${fmt(v)}</span>`);
  let h = '';
  if (parts.length) h += `<div style="font-size:13px;margin-top:4px">${parts.join(' · ')}<span class="dtl"> · <span style="color:var(--mute)">left alone they settle near ${Math.round(r.settle || 0)}</span></span></div>`;
  if (news.length) h += `<div style="font-size:13px;margin-top:2px;color:var(--mute)">Lately: ${news.join(' · ')}</div>`;
  if (r.contact && rivalAlive(r) && r.state !== 'assimilated') { const s = landSoon(r); if (s.list.length) h += `<div style="font-size:13px;margin-top:2px;color:#e0b070">In 10 minutes their land reaches ${s.list.length} more of your buildings (the faint ring on the map), the first in about ${Math.max(1, Math.round(s.list[0].inSeconds / 60))} min.<span class="dtl"> Buildings their land grows over anger them a third as much as ones you put inside it.</span></div>`; }
  if (r.raid) h += `<div style="font-size:13px;margin-top:2px;color:var(--bad)">Raid under way: ${r.raid.razed} building${r.raid.razed === 1 ? '' : 's'} razed${r.state === 'war' ? '' : r.raid.recalled ? ', they are going home' : `, they mean to raze up to ${r.raid.budget}. Lift relations above -40 and they turn back`}.</div>`;
  else if (r.wasHostile && r.state !== 'war' && r.raidAt > G.time) h += `<div style="font-size:13px;margin-top:2px;color:var(--bad)">Next raid in about ${Math.ceil(r.raidAt - G.time)} s unless relations climb above -40.</div>`;
  if (w && (smokeRate(w) > 0 || r.theirSmoke > 0)) h += `<div class="dtl" style="font-size:12px;color:var(--mute);margin-top:2px">Smoke on ${esc(PLANET[r.w].name)}, climate damage an hour: yours ${smokePerHour(w).toFixed(1)}, theirs ${((r.theirSmoke || 0) * 3600).toFixed(1)} (your share lately ${Math.round(climateShare(w) * 100)}%; they blame you only for yours). Fewer burners, water wheels, scrubbers and electric furnaces bring yours down; a climate accord caps both; their works make theirs, so razing them in a war cuts it.</div>`;
  const A = accordInfo(r);
  if (A) h += `<div style="font-size:13px;margin-top:4px;color:${A.overCapSeconds >= ACCORD.warnAt ? 'var(--bad)' : '#9fd88a'}"><b>Climate accord</b>: each side keeps under ${A.cap} an hour. Yours ${A.yours}, theirs ${A.theirs}${A.theirsWithout > A.theirs + 0.05 ? ` (${A.theirsWithout} without filters)` : ''}. Your burners here burn a quarter more fuel for half the smoke. ${A.graceLeft ? `The cap counts in ${Math.ceil(A.graceLeft / 60)} min.` : A.overCapSeconds ? `Over the cap: ${A.overCapSeconds} of ${A.breaksAt} s before it breaks (relations ${ACCORD.broke}).` : 'You keep to it.'}</div>`;
  else if (r.contact && rivalAlive(r) && r.state !== 'assimilated' && G.time < (r.cause || 0)) h += `<div style="font-size:13px;margin-top:4px;color:#e0b070">They walked out of the climate accord: for ${Math.ceil((r.cause - G.time) / 60)} more min a war on them costs you nothing with the other peoples.</div>`;
  return h;
}
function renderWin(force) {
  const w = ui.win; if (!w) return;
  let title = '', html = '';
  if (w === 'inv') {
    title = 'Craft';
    const inv = Object.keys(G.inv).filter(k => G.inv[k] > 0).sort((a, b) => Object.keys(ITEMS).indexOf(a) - Object.keys(ITEMS).indexOf(b));
    html = `<div class="cols split"><div><h4>Inventory <span style="float:right;color:${stacks(G.inv) >= PLAYER_SLOTS ? 'var(--bad)' : 'var(--mute)'}">${stacks(G.inv)} / ${PLAYER_SLOTS} stacks</span></h4><div class="grid">${inv.map(it => `<div class="slot" data-inv="${it}" data-tip="item:${it}">${img(it)}<span class="n">${G.inv[it]}</span></div>`).join('') || `<span style="color:var(--mute)">Empty. ${HOW.mine[inputMode(ui.pad)]} on ore, trees or rocks to gather.</span>`}</div>
      <p style="margin:8px 0 0;font-size:13px;color:var(--mute)">${document.body.classList.contains('touch') ? 'Tap to make. Hold to see what it is.' : 'Click: 1. Right-click: 5. Shift-click: all you can.'} Parts are made for you if you have the plates.</p></div><div>`;
    // a list with names: what it takes and how many you can make now; things locked by research stay out of the way
    const q = (ui.craftQ || '').trim().toLowerCase(), tab = ui.craftTab || 'All';
    const listed = new Set(GROUPS.flatMap(g => g[1])), rest = RECIPES.filter(r => !r.by && !listed.has(r.id) && ITEMS[Object.keys(r.out)[0]]).map(r => r.id);
    const groups = GROUPS.map(([g, ids]) => [g, ids.filter(id => RECIPE[id] && !RECIPE[id].by)]).concat([['Other', rest]]);
    const open = groups.map(([g, ids]) => [g, ids.filter(id => recipeUnlocked(RECIPE[id]))]).filter(([, ids]) => ids.length);
    const locked = groups.reduce((n, [, ids]) => n + ids.filter(id => !recipeUnlocked(RECIPE[id])).length, 0);
    const shown = open.filter(([g]) => tab === 'All' || g === tab).map(([g, ids]) => [g, ids.filter(id => !q || name(Object.keys(RECIPE[id].out)[0]).toLowerCase().includes(q))]).filter(([, ids]) => ids.length);
    html += `<input id="craftQ" class="srch" type="search" placeholder="Search: drill, belt, furnace…" value="${esc(ui.craftQ || '')}" autocomplete="off">
      <div class="ctabs">${['All', ...open.map(([g]) => g)].map(g => `<button class="ctab${g === tab ? ' on' : ''}" data-act="ctab:${esc(g)}">${esc(g)}</button>`).join('')}</div>`;
    // the machine that makes a factory a factory is locked at the start and so not in this list: say that it exists and how to get it
    if (!q && tab === 'All' && !ui.demo) {
      const has = Object.keys(BUILD).some(k => BUILD[k].kind === 'assembler' && !BUILD[k].only && ((G.inv[k] || 0) > 0 || (G.stats.built && G.stats.built[k])));
      const shop = (G.inv.workshop || 0) > 0 || (G.stats.built && G.stats.built.workshop);
      if (!shop && !G.tech.done['automation']) html += `<div class="fact">${img('workshop', 40)}<div><b>Your first factory: the workshop</b><small>Burns coal and makes gears, cable, circuits and pipes from plates. Under Production.</small></div></div>`;
      else if (!G.tech.done['automation']) html += `<div class="fact">${img('assembler', 40)}<div><b>Research Automation for bigger factories</b><small>Assembling machines make anything you can craft. Automation takes 10 brass packs in a powered lab.</small></div><button class="btn sm" data-act="gotech">Research</button></div>`;
      else if (!has) html += `<div class="fact">${img('assembler', 40)}<div><b>You can build factories now</b><small>Place an <b>Assembling machine</b> on power and pick what it makes. Inserters feed it.</small></div></div>`;
    }
    for (const [g, ids] of shown) {
      if (tab === 'All') html += `<h4>${esc(g)}${g === 'Intermediates' ? ` <span class="dtl" style="font-weight:400;text-transform:none;letter-spacing:0;color:var(--mute)">· by hand here, or in a machine: gears, cable, circuits and pipes in a workshop, the rest in an assembling machine${G.tech.done['automation'] ? '' : ' after Automation'}</span>` : ''}</h4>`;
      html += '<div class="clist">' + ids.map(id => { const r = RECIPE[id], it = Object.keys(r.out)[0], m = maxCraftable(id);
        const need = Object.entries(r.in).map(([k, v]) => `<span class="${(G.inv[k] || 0) >= v ? '' : 'short'}">${img(k, 16)}${v}</span>`).join('');
        return `<div class="crow${m ? '' : ' cant'}" data-craft="${id}" data-tip="recipe:${id}">${img(it, 34)}<div><b>${esc(name(it))}</b><small>${need}</small></div><span class="mk">${m ? 'Make ' + (m >= 50 ? '50+' : m) : 'Short'}</span></div>`; }).join('') + '</div>';
    }
    if (!shown.length) html += `<p class="keep" style="color:var(--mute)">Nothing you can make matches “${esc(q)}”.</p>`;
    // one step ahead, as silhouettes: what research you can start now would let you make (its shape, and the research's name)
    const soon = !q && tab === 'All' ? nextItemIds().filter(it => RECIPES.some(r => r.out[it] && !r.by)).slice(0, 12) : [];
    if (soon.length) html += `<h4 class="dtl">Next, with research</h4><div class="sils dtl">${soon.map(it => `<span class="sil" data-tip="next:${it}"><img src="${iconURL(it)}" width="34" height="34" alt=""><small>${esc(TECH[itemNext(it)].name)}</small></span>`).join('')}</div>`;
    if (locked > soon.length && !q) html += `<div class="more dtl">${locked - soon.length} more things unlock with research further on. They appear here when you can make them.</div>`;
    html += '</div></div>';
  } else if (w === 'tech') {
    title = 'Research';
    const pick = TECHS.filter(t => techResearchable(t)).sort((a, b) => (G.tech.cur === b.id) - (G.tech.cur === a.id) || (!!b.age) - (!!a.age));
    const Q = (G.tech.queue || []).filter(id => TECH[id]), doing = TECHS.filter(t => t.trigger && !G.tech.done[t.id]);
    html = `<p class="dtl" style="margin:0 0 12px;color:#d4c6aa">Powered labs with packs research what you pick. <span style="color:var(--copper)">Shortcuts</span> are faster but harm the climate. <button class="btn sm" data-act="climate">Climate and shortcuts</button></p>
      ${Q.length ? `<h4>Queue</h4><div class="uns" style="margin-bottom:10px">${Q.map((id, i) => `<span class="un">${i + 1}. ${esc(TECH[id].name)}</span>`).join('')} <button class="btn sm" data-act="qclear">Clear queue</button></div>` : ''}
      ${doing.length ? `<h4>Unlocked by doing, not in labs</h4><div class="uns" style="margin-bottom:10px">${doing.map(t => `<span class="un">${esc(t.name)}: ${esc(t.trigger.text)}${t.needs.some(n => !G.tech.done[n]) ? ` (after ${t.needs.map(n => esc(TECH[n].name)).join(', ')})` : ''} · ${triggerCount(t)} of ${t.trigger.n}</span>`).join('')}</div>` : ''}
      <h4>Pick next: ${pick.length} you can start now</h4><div class="tech">` + pick.map(t => {
      const done = G.tech.done[t.id] && !t.repeat, av = techResearchable(t), cur = G.tech.cur === t.id, p = (G.tech.prog[t.id] || 0) / techUnits(t);
      const unlocks = RECIPES.filter(r => r.tech === t.id && ITEMS[Object.keys(r.out)[0]]).slice(0, 4).map(r => { const it = Object.keys(r.out)[0]; return `<span class="un">${img(it, 20)}${esc(name(it))}</span>`; }).join('');
      return `<div class="tc${cur ? ' cur' : ''}${done ? ' done' : ''}${!av && !done ? ' locked' : ''}" data-tech="${av ? t.id : ''}">
        <b>${esc(t.name)}${done ? ' ✓' : ''}${t.choice && !done ? ' <span style="color:var(--copper)">· choice</span>' : ''}${t.shortcut ? ` <span style="color:var(--copper)">· shortcut${done && G.tech.done[t.id] && !shortcutOn(t.id) ? ' (off here)' : ''}</span>` : ''}${t.clean ? ' <span style="color:#8fc78a">· clean path</span>' : ''}</b><p>${t.excl && G.tech.done[t.excl] ? `Closed: you chose ${esc(TECH[t.excl].name)}.<br>` : ''}${esc(t.text)}${!av && !done ? `<br>Needs: ${t.needs.map(n => esc(TECH[n].name)).join(', ')}${t.launches ? `${t.needs.length ? ', and ' : ''}${t.launches.toLocaleString()} rocket launches (${launches().toLocaleString()} so far)` : ''}${t.reqText ? `, and ${esc(t.reqText)}${t.req && t.req() ? ' ✓' : ''}` : ''}` : ''}</p>
        ${unlocks ? `<div class="uns">${unlocks}</div>` : t.age ? `<div class="uns"><span class="un">Opens the ${esc(AGES[AGES.findIndex(a => a.id === t.age)].name)}</span></div>` : ''}<div class="c">${Object.keys(t.cost).map(k => img(k, 22)).join('')} × ${techUnits(t)}${t.repeat ? ` · level ${techLevel(t.id) + 1}` : ''}${cur ? ' · researching' : Q.includes(t.id) ? ` · queued ${Q.indexOf(t.id) + 1}` : ` <button class="btn sm" data-act="q:${t.id}">Queue</button>`}</div>
        ${p > 0 && !done ? `<div class="bar"><i style="width:${p * 100}%"></i></div>` : ''}</div>`;
    }).join('') + '</div>' + techRoad();
  } else if (w === 'climate') {
    title = 'Climate and shortcuts';
    html = climateWinHTML(esc);
  } else if (w === 'people') {
    title = 'People';
    html = peopleWinHTML(esc);
  } else if (w === 'ruins') {
    title = 'Thren ruins and the Call';
    html = ruinsWinHTML(esc);
  } else if (w === 'ages') {
    title = 'Ages of the Kardashev';
    const k = kIndex(Math.max(G.power.peak, G.power.smooth + sphereWatts()));
    html = `<div class="cols"><div><h4>The ladder</h4><div class="ladder">${AGES.map((a, i) => `<div class="${i === G.age ? 'now' : i < G.age ? 'past' : ''}"><i></i><div><b>${esc(a.name)}</b><span>${esc(a.blurb)}${i > 0 && !a.playable && i > G.age ? ' Not in this prototype yet.' : ''}</span></div></div>`).join('')}</div></div>
      <div><h4>Your Kardashev index</h4><p style="margin:0 0 6px;font:700 40px/1 'Barlow Condensed'">${k === null ? 'K —' : 'K ' + k.toFixed(3)}</p>
      <p class="dtl" style="margin:0 0 14px;color:#d4c6aa;font-size:14px">Peak power ${fmtW(G.power.peak)}. K = (log₁₀ watts − 6) ÷ 10, so 1 MW is K 0, a whole planet's sunlight (10¹⁶ W) is K 1, a star is K 2 and a galaxy is K 3.</p>
      <h4>The sky over ${esc(PLANET[G.player.w].name)}</h4>${orbitSVG()}<p style="margin:6px 0 10px;color:var(--mute);font-size:13px">${G.worlds.length > 1 ? `Colonies: ${G.worlds.map(w => esc(PLANET[w.id].name)).join(', ')}.` : 'Every planet is visible now. Colonization missions unlock in the Space Age.'}</p><div class="confirm"><button class="btn" data-act="system">Open the 3D system view (M)</button><button class="btn primary" data-act="share">Share my run</button></div>
      ${G.tech.done['rocket-silo'] ? `<h4 style="margin-top:14px">Space programme: ${launches().toLocaleString()} launches</h4><div class="ladder">${LAUNCH_STEPS.map(st => `<div class="${launches() >= st.n ? 'past' : ''}"><i></i><div><b>${st.n.toLocaleString()} · ${esc(st.name)}</b><span>${esc(st.text)}</span></div></div>`).join('')}</div>` : ''}
      ${G.age >= AGES.findIndex(a => a.id === 'solar') ? `<h4 style="margin-top:14px">Dyson sphere: ${Math.round(sphereDone() * 1000) / 10}%</h4><p style="margin:0;color:#d4c6aa;font-size:14px">Swarm ${G.dyson.swarm.toLocaleString()} of ${SPHERE.collectors.toLocaleString()} collectors · asteroid belt ${Math.round(G.dyson.asteroids / SPHERE.belt * 100)}% mined (${G.dyson.ships || 0} ships) · planets taken apart ${G.dyson.planets.length} of 4.</p>` : ''}</div></div>`;
  } else if (w === 'bp') {
    title = 'Blueprints';
    const P = G.planet, gs = ghostsOn(P), wait = gs.filter(g => g.wait === 'nostock').length, nod = gs.filter(g => g.wait === 'nodock').length, drones = !!G.tech.done['builder-swarms'];
    const touch = document.body.classList.contains('touch'), reach = gs.filter(g => { const [w, h] = P.dims(g.t, g.d); return Math.hypot(g.x + w / 2 - G.player.x, g.y + h / 2 - G.player.y) <= REACH && G.inv[g.t] > 0; }).length;
    html = `<div class="confirm"><button class="btn primary" data-act="bpcap">Capture an area</button>${reach ? `<button class="btn" data-act="bpbuild">Build ${reach} planned in reach from your pockets</button>` : ''}${gs.length ? `<button class="btn" data-act="bpclear">Cancel all ${gs.length} planned here</button>` : ''}</div>
      <p class="dtl" style="color:#d4c6aa;font-size:14px;margin:8px 0 12px">${gs.length ? `${gs.length} planned building${gs.length > 1 ? 's' : ''} on this layer.${drones ? `${wait ? ` ${wait} wait for parts: put them in a chest in a drone dock's range.` : ''}${nod ? ` ${nod} have no drone dock in range.` : ''}` : ''} ` : ''}Save part of the factory, then stamp copies of it: each stamp leaves planned buildings. ${touch ? 'Tap one' : 'Click one (or drag across several)'} with an empty hand to build it from your pockets${drones ? ', or let drones from a dock in range build it from a chest there' : '. After Builder swarms research, drones build them for you'}. ${touch ? 'Hold' : 'Right click'} a planned building to cancel it.${touch || ui.pad ? '' : ' Shortcuts: Ctrl+C copies an area, Ctrl+V pastes.'}</p>
      ${G.blueprints.length ? G.blueprints.map(b => { const n = {}; for (const i of b.items) n[i.t] = (n[i.t] || 0) + 1;
        return `<div class="bprow">${bpMiniSVG(b)}<div class="bpinfo"><b>${esc(b.name)}</b><span>${b.w}×${b.h} · ${b.items.length} building${b.items.length > 1 ? 's' : ''}</span><span class="bpparts">${Object.keys(n).map(t => `<span class="${(G.inv[t] || 0) >= n[t] ? '' : 'short'}">${img(t, 20)}${n[t]}</span>`).join(' ')}</span></div><div class="bpbtns"><button class="btn primary" data-act="bpput:${b.id}">Place</button><button class="btn" data-act="bpcopy:${b.id}">Copy string</button><button class="btn" data-act="bpdel:${b.id}">Delete</button></div></div>`; }).join('') : '<p class="keep" style="color:var(--mute);font-size:14px;margin:0">No blueprints yet.</p>'}
      ${ui.bpStr ? `<h4 style="margin-top:14px">Blueprint string: ${esc(ui.bpStr.name)}</h4><textarea id="bpOut" class="bpstr" readonly rows="3">${esc(ui.bpStr.s)}</textarea><p class="keep" style="color:var(--mute);font-size:13px;margin:4px 0 0">${ui.bpStr.copied ? 'Copied to your clipboard. ' : 'Select it and copy it. '}Anyone can paste it into their game.</p>` : ''}
      <h4 style="margin-top:14px">Paste a blueprint string</h4><textarea id="bpIn" class="bpstr" rows="2" placeholder="${BP_PREFIX}…" autocomplete="off" spellcheck="false"></textarea><div class="confirm" style="margin-top:6px"><button class="btn" data-act="bpimp">Import</button><button class="btn" data-act="bpclip">Paste from clipboard</button><span id="bpmsg" style="color:var(--bad);font-size:13px"></span></div>`;
  } else if (w === 'stats') {
    title = 'Production';
    html = (PLUG.statsTop ? PLUG.statsTop() : '') + statsWinHTML(esc, img);
  } else if (w === 'rivals') {
    title = 'Rivals';
    const list = Object.values(G.rivals || {}).filter(r => r.contact || r.state === 'assimilated');
    html = list.map(r => {
      const nm = esc(r.name.replace(/^the /, 'The ')), pl = esc(PLANET[r.w].name), you = yourStrength(r.w), them = Math.round(r.ind), alive = rivalAlive(r);
      let body = `<p style="margin:2px 0 6px;color:var(--mute);font-size:13px">${pl} · ${esc(AGES[Math.min(r.age, AGES.length - 1)].name)} · their industry ${them.toLocaleString()} · yours ${Math.round(you).toLocaleString()}${esc(rivalRelicLine(r))}</p>`;
      if (r.state === 'gone') return `<div class="rv"><b>${nm}</b>${body}<p>Gone. Their land is free.</p></div>`;
      if (r.state === 'assimilated') return `<div class="rv"><b>${nm}</b>${body}<p>Part of your civilization now. Their capital ships ${esc(TRIBUTE[Math.min(r.age, TRIBUTE.length - 1)].map(name).join(', '))}: take it out with inserters.${r.techs && r.techs.length ? ` Their scholars brought: ${esc(r.techs.join(', '))}.` : ''}</p></div>`;
      body += r.state === 'war' ? `<p style="margin:0 0 4px"><b style="color:var(--bad)">At war.</b> War score ${Math.round(r.score)}: at +100 they surrender, at −100 they absorb you.</p><div class="bar" style="max-width:360px;height:10px;position:relative"><i style="width:${(r.score + 100) / 2}%;background:${r.score >= 0 ? 'var(--ok)' : 'var(--bad)'}"></i></div>`
        : `<p style="margin:0 0 4px">Relations ${Math.round(r.rel)} (${REL_TEXT(r.rel)})${r.treaty ? ` · ${r.treaty === 'pact' ? 'non-aggression pact' : 'alliance'}` : ''}. ${r.border ? `${r.border} of your buildings stand inside their land, which angers them. ` : ''}${r.rel < -40 ? 'They raid: each raid razes a few buildings nearest their capital and goes home, and comes sooner when your power fails or a storm hits. ' : ''}${r.rel <= -55 && !r.treaty ? 'War is close. ' : ''}</p><div class="bar" style="max-width:360px;height:10px"><i style="width:${(r.rel + 100) / 2}%"></i></div>${rivalWhyHTML(r)}`;
      const sq = (() => { const w = worldOf(r.w); let n = 0; if (w) for (const e of w.layers[0].ents.values()) if (e.k === 'barracks') n += e.garrison || 0; return n; })();
      const btn = (act, label, primary) => `<button class="btn${primary ? ' primary' : ''}" data-act="riv:${r.w}:${act}">${label}</button>`;
      let acts = '';
      if (r.surrender) acts = btn('assimilate', 'Assimilate them: their production and tech become yours', true) + btn('raze', 'Wipe them out');
      else if (r.state === 'war') acts = btn('attack', `Send ${sq} squad${sq === 1 ? '' : 's'} to attack`, sq > 0) + btn('peace', r.score < -10 && r.rel < -50 ? `Buy peace (${ransomFor(r) ? `${RAID.ransom} ${esc(name(ransomFor(r)).toLowerCase())}` : `${RAID.ransom} goods`})` : 'Offer peace');
      else acts = btn('gift', `Send a gift (${LINK.giftN} goods)`) + (r.treaty ? '' : btn('pact', 'Propose a non-aggression pact')) + (r.accord ? btn('leave-accord', `Leave the climate accord (${ACCORD.leave})`) : btn('accord', 'Propose climate talks: both cap smoke')) + (r.treaty === 'pact' ? btn('alliance', 'Propose an alliance') : '') + (r.treaty === 'alliance' ? btn('union', 'Propose union (peaceful assimilation)', true) : '') + relicBtn(r, btn) + btn('war', 'Declare war');
      return `<div class="rv" style="padding:10px 0;border-top:1px solid rgba(201,151,63,.2)"><b style="font-size:18px;color:${r.color}">${nm}</b>${body}<div class="confirm" style="margin-top:8px">${acts}</div>${ui.warAsk === r.w && r.state !== 'war' ? `<div style="margin-top:10px;padding:10px;border:1px solid var(--bad);border-radius:8px;font-size:14px">${warAskHTML(r)}</div>` : ''}<p id="rmsg-${r.w}" style="color:var(--bad);font-size:13px;margin:6px 0 0"></p></div>`;
    }).join('') + `<p class="dtl" style="color:#d4c6aa;font-size:13px;margin:12px 0 0">Every planet has its own people. Trade (trade posts), keep out of their land, and keep the skies clean to win them over; treaties lead to alliance and, at the end, a peaceful union. Or fight: walls and gun towers hold raids off, barracks train squads to attack. Win and you can wipe them out or assimilate them. Lose a war and they absorb you.</p>`;
  } else if (w === 'log') {
    title = 'Messages';
    html = ui.log.length ? `<div class="mlog">${ui.log.map(n => `<div class="mrow"><span>${agoText(n.t)}</span><div>${n.html}${n.n > 1 ? ` <i>×${n.n}</i>` : ''}</div></div>`).join('')}</div>` : '<p class="keep" style="color:var(--mute)">No messages yet.</p>';
  } else if (w === 'menu') {
    title = 'Menu';
    html = `<div class="confirm"><button class="btn primary" data-act="share">Share my run</button><button class="btn" data-act="save">Save now</button><button class="btn" data-act="new">New game…</button><button class="btn" data-act="people">People</button><button class="btn" data-act="climate">Climate</button><button class="btn" data-act="look">${NIGHT.on ? 'Look: night shift' : 'Look: daylight'}</button><button class="btn" data-act="slab">${DIO_PREF.on ? 'Zoomed out: tilted slab' : 'Zoomed out: flat map'}</button>${PLUG.menu.map(m => m()).join('')}<span id="mmsg" style="color:var(--mute);font-size:14px"><span class="dtl">Autosaves every 20 seconds in this browser.</span></span></div>`;
  } else if (PLUG.wins[w]) {
    const r = PLUG.wins[w](); title = r.title; html = r.html;
  } else if (w === 'ent') {
    const e = ui.winEnt; if (!e || !G.planet.ents.has(e.id)) { closeWin(); return; }
    title = name(e.type); html = entityHTML(e) + PLUG.entx.map(f => f(e)).join('');
  }
  html = touchText(html);
  if (!force && html === lastWin) return;
  // don't wipe a blueprint string being typed or pasted
  if (!force && document.activeElement && document.activeElement.id === 'bpIn') return;
  const keepIn = $('bpIn') ? $('bpIn').value : '';
  const qf = document.activeElement && document.activeElement.id === 'craftQ' ? document.activeElement.selectionStart : -1;
  // the craft window's two panes scroll on their own: keep where each one was across a redraw
  const panes = [...$('wb').querySelectorAll('.split>div')].map(d => d.scrollTop);
  lastWin = html; $('wt').textContent = title; $('wb').classList.toggle('splitwb', w === 'inv'); $('wb').innerHTML = html; leanTrim($('wb'));
  $('wb').querySelectorAll('.split>div').forEach((d, i) => { if (panes[i]) d.scrollTop = panes[i]; });
  detailsBtn();
  if (qf >= 0 && $('craftQ')) { $('craftQ').focus(); $('craftQ').setSelectionRange(qf, qf); }
  if (keepIn && $('bpIn')) $('bpIn').value = keepIn;
}
function orbitSVG() {
  const t = G.time * 0.05;
  return `<svg viewBox="-230 -230 460 460" width="100%" style="max-height:300px;display:block" role="img" aria-label="Home system with six planets">
    <defs><radialGradient id="sun"><stop offset="0" stop-color="#fff3c4"/><stop offset=".5" stop-color="#f2b24a"/><stop offset="1" stop-color="#e0702a" stop-opacity="0"/></radialGradient></defs>
    <circle r="34" fill="url(#sun)"/>${PLANETS.map((p, i) => { const a = t * (60 / p.orbit) + i * 1.9, x = Math.cos(a) * p.orbit, y = Math.sin(a) * p.orbit;
      return `<circle r="${p.orbit}" fill="none" stroke="rgba(201,151,63,.25)"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${p.r}" fill="${p.color}"/>${p.home ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${p.r + 5}" fill="none" stroke="#e8c272" stroke-width="2"/>` : ''}<text x="${(x + p.r + 5).toFixed(1)}" y="${(y + 4).toFixed(1)}" fill="${p.home ? '#e8c272' : '#b4a387'}" font-size="13" font-family="Barlow Condensed">${p.name}${p.home ? ' (you)' : ' · locked'}</text>`; }).join('')}</svg>`;
}
const STATUS = { supplywait: ['Loading the supply run', 'ok'], cargowait: ['Filling the hold', 'ok'], stormcrop: ['The storm is ruining the crop', 'bad'], skimfull: ['Full: take the helium-3 out', ''], off: ['Off: its wire condition does not hold', ''], lit: ['Lit', 'ok'], dark: ['Dark', ''], on: ['Sending', 'ok'], sending: ['Sending', 'ok'], quiet: ['Nothing to send', ''], weatherhold: ['Grounded: no launches through lightning or a super-storm', 'bad'], planting: ['Planting saplings', 'ok'], woodsfull: ['No open ground left in reach to plant', ''], reclaiming: ['Reclaiming barren ground', 'ok'], noscars: ['No open barren ground in reach', ''], shieldbreak: ['Breaking inside a debris shield: half speed, no debris storms', 'ok'], nosphere: ['Waiting for a finished sphere around this star', 'bad'], deadstar: ['Its star has gone out', 'bad'], noammo: ['Out of rifle rounds', 'bad'], firing: ['Firing', 'ok'], armed: ['Ready', 'ok'], garrisonfull: ['Full: 10 squads waiting', ''], atwar: ['At war: no trade', 'bad'], nopartner: ['No rival met here to trade with', ''], shielding: ['Shielding: holding the storm off', 'ok'], lowpower: ['Shield down: not enough power (needs full power)', 'bad'], spentfull: ['Full of spent rods: take them out with an inserter', 'bad'], overheat: ['Overheating: pipe cooling water in, or it melts down', 'bad'], plume: [`Launch area blocked: keep machines and other silos ${PLUME} tiles away, the plume would burn them`, 'bad'], ready: ['Rocket ready: choose a planet and launch', 'ok'], nopayload: ['Rocket built: put a colony pod in the silo', 'bad'], flooded: ['Flooded: pump the water out with a Newcomen pump', 'bad'], dry: ['Dry: nothing to pump', ''], liftbottom: ['Bottom of the shaft: the top end needs power', ''], working: ['Working', 'ok'], nofuel: ['No fuel', 'bad'], nopower: ['No power', 'bad'], blocked: ['Output full: what it feeds is full or does not take this item', 'bad'], notarget: ['Nothing in front to take the ore: put a chest, furnace or belt at the arrow', 'bad'], depleted: ['Ore depleted', 'bad'], idle: ['Idle: waiting for input', ''], noinput: ['Waiting for ingredients', ''],
  norecipe: ['Choose a recipe', 'bad'], nofilter: ['No filter: pick the one item it should move', 'bad'], fullpipe: ['Output pipe full or missing: give each output fluid its own pipe', 'bad'], noresearch: ['No research selected (press T)', 'bad'], wrongfluid: ['Another fluid is in this pipe: open the pipe and flush it', 'bad'], nowater: ['No water: connect a pipe from an offshore pump, or place the pump touching it', 'bad'], noengine: ['Connect steam engines: touching it or by a steam pipe', 'bad'],
  parked: ['Parked: thrusters burn fuel only in flight', ''], full: ['Full: take the rock out', 'bad'], nocolony: ['Waiting to park over a colonized planet', ''], needsorbit: ['Only works in orbit: build it on a platform', 'bad'],
  noboiler: ['Needs a boiler touching it', 'bad'], nopole: ['Not connected: place a pole next to it', 'bad'], waiting: ['Waiting', ''], '': ['', ''], ...RUIN_STATUS };
function slot(it, n, act, label) { return `<div class="box"><div class="slot" ${act ? `data-take="${act}"` : ''} data-tip="${it ? 'item:' + it : ''}">${it ? img(it) : ''}<span class="n">${it ? n : ''}</span></div>${label}</div>`; }
// ---- signal wire logic in windows: conditions, dials, comparators, reckoners ----
const NUM_STEPS = [-100, -10, -1, 1, 10, 100];
function sigSlot(k, path, hint) { return `<div class="slot${ui.pick && ui.pick.path === path ? ' on' : ''}" data-act="pick:${path}" data-tip="${k ? 'item:' + k : ''}" title="${esc(hint || 'Choose a signal')}">${k ? img(k) : '<span style="font:700 22px Barlow;color:var(--mute)">?</span>'}</div>`; }
function numRow(v, path) { return `<b style="min-width:52px;text-align:center;font:700 20px 'Barlow Condensed'">${(v || 0).toLocaleString()}</b>${NUM_STEPS.map(d => `<button class="btn sm" data-act="num:${path}:${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}`; }
// "A op B": B is a number or another signal
function exprHTML(c, field, ops) {
  return `<div class="logic">${sigSlot(c.a, field + '.a')}<button class="btn" data-act="op:${field}" title="Change the comparison">${esc(c.op || ops[0])}</button>${c.bs ? sigSlot(c.bs, field + '.bs') : numRow(c.b, field + '.b')}<button class="btn sm" data-act="bs:${field}">${c.bs ? 'use a number' : 'use a signal'}</button></div>`;
}
function wireLine(P, e, port, label) {
  if (!isWired(P, e, port)) return `<p class="lg">${label}: <span style="color:var(--mute)">no wire. Join it with a signal wire.</span></p>`;
  const s = netSignals(P, e, port), ks = sigList(s);
  return `<p class="lg">${label}: ${ks.length ? ks.slice(0, 12).map(k => `<span class="sg">${img(k, 20)} ${s[k].toLocaleString()}</span>`).join(' ') : '<span style="color:var(--mute)">nothing on the wire</span>'}</p>`;
}
function pickerHTML(e) {
  if (!ui.pick || ui.pick.id !== e.id) return '';
  const P = G.layers[-e.z], seen = new Set(LETTERS);
  for (const port of [0, 1]) for (const k of sigList(netSignals(P, e, port))) seen.add(k);
  for (const k of Object.keys(ITEMS)) if (!ITEMS[k].virtual && !ITEMS[k].fluidOnly && !ITEMS[k].wire && (G.inv[k] || G.stats.crafted[k] || G.stats.assembled[k] || G.stats.smelted[k] || G.stats.mined[k] || G.stats.hand[k])) seen.add(k);
  return `<div class="pick"><h4 style="margin:0 0 6px">Choose a signal</h4><div class="grid">${[...seen].map(k => `<div class="slot" data-act="pset:${k}" data-tip="item:${k}">${img(k)}</div>`).join('')}</div><button class="btn sm" data-act="pset:" style="margin-top:6px">None</button></div>`;
}
function logicHTML(e) {
  const P = G.layers[-e.z], b = BUILD[e.type];
  let h = pickerHTML(e);
  if (e.k === 'combi') {
    h += wireLine(P, e, 0, 'Reads (back end)') + wireLine(P, e, 1, 'Sends (front end)');
    if (b.mode === 'cmp') {
      const c = e.cond || {};
      h += `<h4>If</h4>${exprHTML(c, 'cond', COND_OPS)}<h4>then send</h4><div class="logic">${sigSlot(e.sigOut, 'sigOut', 'The signal to send')}<button class="btn${e.outCount ? '' : ' primary'}" data-act="ocnt:0">1</button><button class="btn${e.outCount ? ' primary' : ''}" data-act="ocnt:1">the count it read</button></div>`;
    } else {
      const c = e.calc || {};
      h += `<h4>Work out</h4>${exprHTML(c, 'calc', CALC_OPS)}<h4>and send it as</h4><div class="logic">${sigSlot(c.out, 'calc.out', 'The signal to send')}</div>`;
    }
    h += `<p class="lg" style="color:var(--mute)">Wire the back end (the dull end) to what it should read, and the front end (the lit end) to what it should drive. Results come out a moment later.</p>`;
    return h;
  }
  if (e.k === 'dial') {
    const d = e.dial || [];
    h += `<div class="logic"><button class="btn${e.dialOn === false ? '' : ' primary'}" data-act="dialon">${e.dialOn === false ? 'Off: sends nothing' : 'On: sending'}</button></div>`;
    for (let i = 0; i < 3; i++) h += `<div class="logic">${sigSlot(d[i] && d[i].s, `dial.${i}.s`)}${numRow(d[i] && d[i].n, `dial.${i}.n`)}</div>`;
    return h + wireLine(P, e, 0, 'On its wire');
  }
  // inserters, belts, stations and lamps switch on a condition
  const c = e.cond || {};
  const lead = e.k === 'stop' ? `<div class="logic"><button class="btn${e.condMode === 'leave' ? '' : ' primary'}" data-act="smode:open">Open only while</button><button class="btn${e.condMode === 'leave' ? ' primary' : ''}" data-act="smode:leave">Trains leave when</button></div>` : '';
  const what = e.k === 'lamp' ? 'Lights up when' : e.k === 'stop' ? '' : e.k === 'belt' ? 'Runs only while' : 'Works only while';
  h += `<h4 style="margin-top:12px">Wire condition</h4>${lead}${what ? `<p class="lg" style="margin:0 0 4px">${what}</p>` : ''}${exprHTML(c, 'cond', COND_OPS)}${c.a ? `<button class="btn sm" data-act="clr:cond">No condition</button>` : ''}`;
  h += `<p class="lg" style="color:var(--mute)">${e.k === 'lamp' ? (c.a ? '' : 'With no condition it lights while anything on its wire is above zero. ') : e.k === 'stop' ? 'A closed station is skipped. "Trains leave when" holds each train until the condition holds (sig T is 1 while a train stands here, and its cargo counts too). ' : 'With no condition it always works. '}${e.k !== 'lamp' && !isWired(P, e) ? 'Not wired: the condition reads zero for everything.' : ''}</p>`;
  return h + wireLine(P, e, 0, 'On its wire');
}
function setPath(e, path, v) {
  const ks = path.split('.'); let o = e;
  for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (o[k] == null) o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[k]; }
  const last = ks[ks.length - 1];
  if (v === undefined) delete o[last]; else o[last] = v;
}
function getPath(e, path) { let o = e; for (const k of path.split('.')) { if (o == null) return undefined; o = o[k]; } return o; }
function logicAction(e, act) {
  const [cmd, a, b] = act.split(':');
  if (cmd === 'pick') ui.pick = ui.pick && ui.pick.path === a ? null : { id: e.id, path: a };
  else if (cmd === 'pset' && ui.pick) { setPath(e, ui.pick.path, a || undefined); if (ui.pick.path.endsWith('.a') && a) { const f = ui.pick.path.slice(0, -2); if (!e[f].op) e[f].op = f === 'calc' ? CALC_OPS[0] : COND_OPS[0]; } ui.pick = null; }
  else if (cmd === 'num') setPath(e, a, (getPath(e, a) || 0) + +b);
  else if (cmd === 'op') { const ops = a === 'calc' ? CALC_OPS : COND_OPS; if (!e[a]) e[a] = {}; e[a].op = ops[(ops.indexOf(e[a].op || ops[0]) + 1) % ops.length]; }
  else if (cmd === 'bs') { if (!e[a]) e[a] = {}; if (e[a].bs) delete e[a].bs; else { e[a].bs = 'sig-a'; ui.pick = { id: e.id, path: a + '.bs' }; } }
  else if (cmd === 'clr') { delete e[a]; e.on = undefined; e.halt = false; e.closed = false; e.holdTrain = undefined; }
  else if (cmd === 'ocnt') e.outCount = a === '1';
  else if (cmd === 'dialon') e.dialOn = e.dialOn === false;
  else if (cmd === 'smode') e.condMode = a;
  else return false;
  sfx('pick'); return true;
}
// a machine's fix: the first sentence says it; the rest is detail that phones hide behind the i button
function fixHTML(t) { const m = String(t).match(/^(.+?[.!?])(?:\s+(.+))?$/s); if (!m || m[1].length > 30) return `<span class="dtl">${esc(t)}</span>`; return m[2] ? `${esc(m[1])}<span class="dtl"> ${esc(m[2])}</span>` : esc(m[1]); }
// a long status ("No filter: pick the one item it should move") leads with its first part; the rest is detail
function titleHTML(t) { const i = String(t).indexOf(': '); return t.length > 30 && i > 0 ? `${esc(t.slice(0, i))}<span class="dtl">${esc(t.slice(i))}</span>` : esc(t); }
function entityHTML(e) {
  const b = BUILD[e.type], [stTxt, stCls] = STATUS[e.status] || [e.status, ''];
  const sf = statusFix(e, stTxt, stCls);
  let h = `${descOf(e.type) ? `<p class="desc" style="margin:0 0 8px;font-size:14px">${esc(descOf(e.type))}</p>` : ''}<div class="state ${sf.cls}"><i></i><div><b>${titleHTML(sf.title)}</b>${sf.fix ? `<span>${fixHTML(sf.fix)}</span>` : ''}</div></div>`;
  const prog = e.prog > 0 ? `<div class="bar" style="max-width:340px"><i style="width:${Math.min(100, e.prog * 100)}%"></i></div>` : '';
  if (e.k === 'furnace' || e.k === 'drill' || e.k === 'boiler' || e.k === 'mpump' || e.k === 'inserter' && b.burner) {
    h += `<div class="mach">`;
    if (b.burner) h += slot(e.fuel && e.fuel.item, e.fuel && e.fuel.n, 'fuel', 'Fuel');
    if (e.k === 'furnace') h += slot(e.inp && e.inp.item, e.inp && e.inp.n, 'inp', 'Input') + slot(e.out && e.out.item, e.out && e.out.n, 'out', 'Result');
    if (e.k === 'drill') { let left = 0, tl = []; const P = G.planet; for (const [ax, ay] of drillArea(e)) { const k = P.idx(ax, ay); if (P.ore[k]) { left += P.amt[k]; tl.push(ORE[P.ore[k]]); } }
      h += `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">Ore under drill: <b style="color:var(--ink)">${Math.round(left).toLocaleString()}</b><span>${[...new Set(tl)].map(it => esc(name(it))).join(', ') || 'none'}</span><span>Speed ${b.speed}/s</span></div>`; }
    if (e.k === 'mpump') { const c = G.layers[-e.z].caveAt(e.x, e.y); h += `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">Cave water: <b style="color:var(--ink)">${c ? Math.round(c.level * 100) : 0}%</b><span>Cave size ${c ? c.tiles.length : 0} tiles</span><span>Drains up to ${BUILD['newcomen-pump'].drain} tiles of water a second while it burns coal or wood</span></div>`; }
    if (e.k === 'boiler') h += `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">Water: <b style="color:var(--ink)">${e.water ? 'yes' : 'no'}</b><span>Engines attached: ${e.engines ? e.engines.length : 0} (best is 2)</span><span>Output ${fmtW((e.cap || 0) * (e.load || 0))} of ${fmtW(e.cap || 0)}</span></div>`;
    h += `</div>${prog}`;
  }
  if ((e.k === 'pipe' || e.k === 'tank') && e.fnet) { const n = e.fnet;
    h += `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">Fluid: <b style="color:var(--ink)">${n.fluid ? esc(FLUIDS[n.fluid].name) : 'none yet'}</b><span>${Math.round(n.amt).toLocaleString()} of ${n.cap.toLocaleString()} in this network (${n.members.length} pieces)</span><span>Machines attached: ${n.machines.length}</span></div><p style="color:var(--mute);font-size:13px;margin:6px 0">A network holds one fluid. Flush it to empty the whole network and use it for something else.</p><button class="btn" data-act="flush">Flush network</button>`; }
  if (e.k === 'splitter') h += `<p class="dtl" style="color:#d4c6aa;font-size:14px;margin:0">Shares items between the two belts in front, lane by lane. Holding ${e.items.length} item${e.items.length === 1 ? '' : 's'}.</p>`;
  if (e.k === 'chest' && BUILD[e.type].logi === 'requester') {
    const opts = Object.keys(ITEMS).filter(k => !ITEMS[k].fluidOnly && !ITEMS[k].payload && (G.stats.crafted[k] || G.stats.assembled[k] || G.stats.smelted[k] || G.stats.hand[k] || G.inv[k]));
    h += `<p class="keep" style="color:#d4c6aa;font-size:14px;margin:0 0 6px">Requesting: <b style="color:var(--ink)">${e.req ? esc(name(e.req.item)) + ' × ' + e.req.n : 'nothing yet'}</b>${e.status === 'nosupply' ? ' · <span style="color:var(--bad)">no provider chest in range has it</span>' : ''}. Pick what drones should bring:</p><div class="grid">${opts.map(k => `<div class="slot${e.req && e.req.item === k ? ' on' : ''}" data-act="req:${k}" data-tip="item:${k}">${img(k)}</div>`).join('')}</div>`;
  }
  if (e.k === 'booster' || e.k === 'dock' || e.k === 'pad') h += `<div class="grid">${Object.keys(e.inv).map(it => slot(it, e.inv[it], 'inv:' + it, '')).join('') || '<span style="color:var(--mute)">Empty</span>'}</div><p style="color:var(--mute);font-size:13px;margin:0">${e.k === 'booster' ? `Up to ${b.slots} chips. Machines within ${b.range} tiles get their effect.` : e.k === 'dock' ? `${e.inv.drone || 0} drones, ${e.out || 0} out flying. Covers ${b.range} tiles around it.` : `${stacks(e.inv)} of ${b.slots} stacks. Cargo rockets and mining ships unload here.`}</p>`;
  if (e.k === 'receiver') h += e.type === 'hole-tap' ? `<p style="color:#d4c6aa;font-size:14px;margin:0">${engineLit() ? `Catching ${fmtW(e.beam || 0)} from the accretion engine (the Maw's disk at ${Math.round(diskLevel() * 100)}%).` : 'Waiting for the accretion engine around the Maw to be lit.'}${e.net < 0 ? ' Connect it to a pole.' : ''}</p>` : `<p style="color:#d4c6aa;font-size:14px;margin:0">Bringing down ${fmtW(e.beam || 0)} from ${G.dyson.swarm.toLocaleString()} collectors.${e.net < 0 ? ' Connect it to a pole.' : ''}</p>`;
  if (e.k === 'forge') { const st = starOf(curWorldIdOf(G.layers[-e.z] || G.planet)); h += `<div class="grid">${Object.keys(e.inv).map(it => slot(it, e.inv[it], 'inv:' + it, '')).join('') || '<span style="color:var(--mute)">Empty</span>'}</div><p style="color:#d4c6aa;font-size:14px;margin:0">${e.status === 'nosphere' ? `Waiting for the sphere around ${esc(st.home ? 'the Hearth' : st.name)}: ${Math.round(starSphere(st.id) * 100)}% done. A forge runs only on a finished sphere.` : `Lifting star matter off ${esc(st.home ? 'the Hearth' : st.name)}: 1 every ${Math.round(1 / GALAXY.forgeRate)} seconds, on the sphere's own power. Holds ${GALAXY.forgeCap}; inserters take it out.`}</p>`; }
  if (e.k === 'breaker') h += `<p class="keep" style="color:#d4c6aa;font-size:14px;margin:0">${e.status === 'home' ? 'It will not break Ember: build it on another colonized planet.' : `Taking ${esc(PLANET[curWorldIdOf(G.layers[-e.z] || G.planet)].name)} apart: ${Math.round(e.prog * 100)}%. Needs ${fmtW(b.power)}. When it finishes, the planet and everything on it is gone, and the sphere grows.${haulText(curWorldIdOf(G.layers[-e.z] || G.planet), ' ', ' comes home.')}`}</p>`;
  if (e.k === 'chest') h += `<div class="grid">${Object.keys(e.inv).map(it => slot(it, e.inv[it], 'inv:' + it, '')).join('') || '<span style="color:var(--mute)">Empty</span>'}</div><p style="color:var(--mute);font-size:13px;margin:0">${stacks(e.inv)} of ${b.slots} stacks used. Click a stack to take it.</p>`;
  if (e.k === 'well') { let y = 0; const P = G.layers[-e.z]; for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) { const k = P.idx(e.x + i, e.y + j); if (P.ore[k] === OIL) y += P.amt[k]; }
    h += `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">Pumping: <b style="color:var(--ink)">${(e.working ? e.rate : 0).toFixed(1)} crude oil a second</b><span>Seep strength ${Math.round(y).toLocaleString()}.<span class="dtl"> Wells slow down as the seep tires, but never stop.</span></span><span class="dtl">Connect a pipe to carry the oil to a distiller.</span></div>${prog}`; }
  if (e.k === 'stop') {
    const P = G.layers[-e.z], ts = trainsOn(P), st = { moving: 'on the way', stopped: 'at a station, loading', blocked: 'waiting for the track to clear', nofuel: 'out of fuel', nopath: 'no track to the next station', nostop: 'no stations', wait: 'starting', go: 'leaving', signal: 'waiting at a red semaphore', closed: 'every station is closed' };
    h += `<p style="color:#d4c6aa;font-size:14px;margin:0 0 8px">Station ${stopNum(e)} of ${stopsOf(P).length}.${e.closed ? ' <b style="color:var(--bad)">Closed by its wire condition: trains skip it.</b>' : e.holdTrain === 'hold' ? ' <b style="color:var(--copper)">Holding trains until its wire condition holds.</b>' : ''} ${stopRail(P, e) ? 'Trains stop on the rail beside it.' : '<b style="color:var(--bad)">Place it right beside a rail.</b>'} Every train visits each station in turn and waits while inserters work, then moves on.</p>`;
    h += ts.length ? ts.map(t => `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa;margin-bottom:6px">Train ${t.id}: <b style="color:var(--ink)">${st[t.state] || t.state}</b><span>Heading for station ${t.stop + 1} · fuel ${t.fuel ? t.fuel.n + ' ' + esc(name(t.fuel.item)) : 'none'} · cargo ${t.invs.map(i => stacks(i)).join(' + ')} of ${t.invs.length * BUILD['cargo-wagon'].slots} stacks</span><span><button class="btn" data-act="fuel:${t.id}">Add fuel</button> <button class="btn" data-act="pickt:${t.id}">Pick up train</button></span></div>`).join('') : '<p class="keep" style="color:var(--mute);font-size:13px">No trains yet.<span class="dtl"> Craft a freight train and place it on a rail.</span></p>';
  }
  if (e.k === 'accu') { const B = BUILD['battery-bank'];
    h += `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">Charge: <b style="color:var(--ink)">${Math.round((e.charge || 0) / B.store * 100)}%</b><span>${(e.flow || 0) > 0 ? 'Charging at ' + fmtW(e.flow) : (e.flow || 0) < 0 ? 'Giving ' + fmtW(-e.flow) : 'Idle'}</span><span>Daylight now: ${Math.round(sunlight() * 100)}%</span></div>`; }
  if (e.k === 'chem') {
    const r = e.recipe && RECIPE[e.recipe], fl = (o, sign) => Object.keys(o || {}).map(f => `<span>${sign} ${o[f]} ${esc(FLUIDS[f].name)} <span style="color:var(--mute)">(${Math.round((e.fbuf && e.fbuf[f]) || 0)} inside, ${Math.round(fluidAvail(e, f))} in pipes)</span></span>`).join('');
    h += `<div class="mach">${r ? Object.keys(r.in).map(it => slot(it, e.inv[it] || 0, 'inv:' + it, `needs ${r.in[it]}`)).join('') + (Object.keys(r.out).length ? slot(e.out && e.out.item, e.out && e.out.n, 'out', 'Result') : '') : ''}${r && (r.fin || r.fout) ? `<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">${fl(r.fin, 'In:')}${fl(r.fout, 'Out:')}</div>` : ''}</div>${prog}
      ${r ? `<div class="dtl" style="font-size:13px;margin-top:8px">${ratioHTML(r, b.speed, 'This machine')}</div>` : ''}
      <p style="color:var(--mute);font-size:13px;margin:8px 0 0">Fluids come and go through pipes touching any side. Give each fluid its own pipe; an empty pipe takes the fluid of the machine it leads to.</p>
      <h4 style="margin-top:12px">Recipe</h4><div class="rgrid">${RECIPES.filter(q => q.by === b.makes && recipeUnlocked(q)).map(q => `<div class="rc${e.recipe === q.id ? ' on' : ''}" data-recipe="${q.id}" data-tip="recipe:${q.id}">${img(recipeIcon(q), 24)}<span>${esc(name(Object.keys(q.out)[0] || q.id))}</span></div>`).join('') || '<span style="color:var(--mute)">Research Oil processing first</span>'}</div>`;
  }
  if (e.k === 'assembler') {
    h += `<div class="mach">${b.burner ? slot(e.fuel && e.fuel.item, e.fuel && e.fuel.n, 'fuel', 'Fuel') : ''}${e.recipe ? Object.keys(RECIPE[e.recipe].in).map(it => slot(it, e.inv[it] || 0, 'inv:' + it, `needs ${RECIPE[e.recipe].in[it]}`)).join('') + slot(e.out && e.out.item, e.out && e.out.n, 'out', 'Result') : ''}</div>${prog}
      ${e.recipe ? `<div class="dtl" style="font-size:13px;margin-top:8px">${ratioHTML(RECIPE[e.recipe], BUILD[e.type].speed, 'This machine')}</div>` : ''}
      <h4 style="margin-top:12px">Recipe</h4>${b.only ? `<p style="color:var(--mute);font-size:13px;margin:0 0 6px">A workshop makes only basic parts. Assembling machines (research Automation) make everything else.</p>` : ''}<div class="rgrid">${RECIPES.filter(r => machineMakes(e.type, r) && recipeUnlocked(r)).map(r => { const it = Object.keys(r.out)[0]; return `<div class="rc${e.recipe === r.id ? ' on' : ''}" data-recipe="${r.id}" data-tip="recipe:${r.id}">${img(it, 24)}<span>${esc(name(it))}</span></div>`; }).join('')}</div>`;
  }
  if (e.k === 'inserter' && b.sort) h += pickItemHTML(e, 'flt', `Moves only: <b style="color:var(--ink)">${e.filter ? esc(name(e.filter)) : 'nothing yet, pick an item'}</b>`);
  if (e.k === 'splitter') {
    h += `<p class="dtl" style="color:#d4c6aa;font-size:14px;margin:0 0 6px">Favour an output (left and right as you look the way it faces): it fills that side first and sends the rest to the other.</p><div class="confirm">${['left', 'none', 'right'].map(v => `<button class="btn${(e.prio || 'none') === v ? ' primary' : ''}" data-act="spf:${v}">${v === 'none' ? 'Share evenly' : 'Favour ' + v}</button>`).join('')}</div>`;
    if (e.prio) h += pickItemHTML(e, 'spx', `Only to the ${e.prio}: <b style="color:var(--ink)">${e.filter ? esc(name(e.filter)) : 'any item (no filter)'}</b>. A filter item goes only ${e.prio}, everything else only the other way.`);
  }
  if (e.k === 'lab') {
    const tc = G.tech.cur && TECH[G.tech.cur];
    const packs = ['red-science', 'green-science', 'blue-science', 'purple-science', 'orbit-pack'].filter(k => k === 'red-science' || k === 'green-science' || e.inv[k] || TECHS.some(t => t.cost[k] && techAvailable(t)) || G.inv[k]);
    h += `<div class="mach">${packs.map(k => slot(k, e.inv[k] || 0, 'inv:' + k, esc(name(k).split(' ')[0]))).join('')}<div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">Researching: <b style="color:var(--ink)">${tc ? esc(tc.name) : 'nothing'}</b><span>${tc ? `${G.tech.prog[tc.id] || 0} of ${tc.units} units` : '<button class="btn" data-act="tech">Choose research</button>'}</span></div></div>${prog}`;
  }
  if (e.k === 'engine' || e.k === 'pole' || BUILD[e.type].elec) {
    const n = e.net >= 0 && World.nets.get(e.net);
    h += `<p class="${e.k === 'engine' || e.k === 'pole' || !n ? 'keep' : 'dtl'}" style="color:#d4c6aa;font-size:14px;margin:10px 0 0">${n ? `Power network: ${fmtW(n.demand)} used of ${fmtW(n.cap)}${n.cap && n.sat < 1 ? `, ${Math.round(n.sat * 100)}% delivered` : ''}.<span class="dtl">${G.power.cap > n.cap ? ` Your whole base makes ${fmtW(G.power.cap)}; poles link networks.` : ''}</span>` : 'No power network.<span class="dtl"> Poles cover a 5×5 area and link up to 7.5 tiles apart.</span>'}</p>`;
    if (e.k === 'reactor') { const b = BUILD[e.type]; h += `<p style="font-size:13px;margin:4px 0 0">Output ${fmtW(e.cap ? b.out * (e.load || 0) : 0)} of ${fmtW(b.out)} · fuel ${e.fuel ? e.fuel.n : 0} ${esc(name(b.fuelItem))}${b.spent ? ` · spent rods ${e.out ? e.out.n : 0}` : ''}${b.cool ? ` · heat ${Math.round(e.heat || 0)}%` : ''}</p><p style="color:var(--mute);font-size:13px;margin:4px 0 0">${esc(DESC[e.type])}</p>`; }
    if (e.k === 'field') h += `<p style="font-size:13px;margin:4px 0 0">${e.on ? 'Shield up' : 'Shield down'} · radius ${BUILD[e.type].range} tiles · draws ${fmtW(stormActive(curWorld()) ? BUILD[e.type].stormPower : BUILD[e.type].power)}</p>`;
    if (e.k === 'barracks') { const c = squadCost(), s = squadStats(); h += `<p style="font-size:13px;margin:4px 0 0">${e.garrison || 0} of 10 squads trained (${s.kind === 'drone' ? 'combat drone wings' : s.kind === 'motor' ? 'motor columns' : 'militia'}: ${Math.round(s.hp)} health, ${Math.round(s.dmg)} damage). Each squad takes ${Object.entries(c).map(([k, n]) => n + ' ' + esc(name(k).toLowerCase())).join(', ')}.</p>${prog}`;
      const r = rivalHere(); if (r && r.contact && rivalAlive(r)) h += `<div class="confirm" style="margin-top:8px">${r.state === 'war' ? `<button class="btn primary" data-act="riv:${r.w}:attack">Send every squad here to attack ${esc(r.name)}</button>` : `<button class="btn" data-act="rivwin">Diplomacy with ${esc(r.name)}</button>`}</div>`; }
    if (e.k === 'turret') h += `<p style="font-size:13px;margin:4px 0 0">Range ${BUILD[e.type].range} tiles · ${BUILD[e.type].elec ? fmtW(BUILD[e.type].power) + ' while firing' : (e.inv.rounds || 0) + ' rifle rounds loaded'}.</p>`;
    if (e.k === 'tradepost') { const r = rivalHere(); h += `<p style="font-size:13px;margin:4px 0 0">${r && r.contact && rivalAlive(r) ? `Trading with ${esc(r.name)} (relations ${Math.round(r.rel)}). Every 10 seconds it sells up to 20 items and takes back their goods.` : 'No rival to trade with here yet.'}</p><h4 style="margin-top:10px">Bought from them</h4><div class="grid">${Object.keys(e.recv || {}).map(it => slot(it, e.recv[it], 'recv:' + it, '')).join('') || '<span style="color:var(--mute)">Nothing yet</span>'}</div><h4 style="margin-top:10px">For sale</h4><div class="grid">${Object.keys(e.inv).map(it => slot(it, e.inv[it], 'inv:' + it, '')).join('') || '<span style="color:var(--mute)">Empty: put goods in</span>'}</div>`; }
    if (e.k === 'rival') h += `<div class="grid">${Object.keys(e.inv || {}).map(it => slot(it, e.inv[it], 'inv:' + it, '')).join('') || '<span style="color:var(--mute)">Nothing shipped yet</span>'}</div>`;
    if (e.k === 'compute' || e.k === 'oversight') { const A = G.ai, p = aiPath();
      h += `<p style="font-size:13px;margin:4px 0 0">AI capability ${A.cap.toFixed(1)}${p === 'bounded' ? ` of ${AI.ceilingBounded} (bounded)` : p === 'rsi' ? ' (self-improving, no ceiling)' : ` of ${AI.ceilingEarly} until you choose a path`} · alignment ${A.align.toFixed(1)} · research ×${aiResearchBonus().toFixed(2)} · machines ×${aiMachineBonus().toFixed(2)}.${e.k === 'compute' ? ` Draws ${fmtW(farmPower(e))}.` : ''}${aiGap() > 0 ? ' <b style="color:var(--bad)">The AI is ahead of its oversight.</b>' : ''}</p>`;
      if (e.k === 'compute') h += `<div class="grid" style="margin-top:8px">${slot('processor', e.inv.processor || 0, 'inv:processor', '')}</div>`; }
    if (e.k === 'scrubber') h += `<p style="font-size:13px;margin:4px 0 0">Climate damage on ${esc(PLANET[G.player.w].name)}: ${Math.round(climateOf(curWorld()))}%. ${e.working ? 'Cleaning.' : 'Needs 2 MW.'}</p>`;
    if (e.k === 'engine') h += `<p style="color:var(--mute);font-size:13px;margin:4px 0 0">One steam engine makes up to 900 kW. One boiler feeds ${shortcutOn('forced-draught') ? 'three engines (forced draught)' : 'two engines'}. Chain: offshore pump → boiler → engines, all touching.</p>`;
  }
  if (e.k === 'sema') { const P = G.layers[-e.z], st = semaState(P, e);
    h += `<p style="color:#d4c6aa;font-size:14px;margin:0">${st === 'norail' ? '<b style="color:var(--bad)">Not beside a rail.</b> Place it right next to the track, facing the rail it should guard.' : st === 'busy' ? 'Red: a train holds a block next to it.' : 'Clear: no train in the blocks on either side.'} ${railBlocks(P).n} block${railBlocks(P).n === 1 ? '' : 's'} on this layer's track.</p><p style="color:var(--mute);font-size:13px;margin:6px 0 0">${BUILD[e.type].chain ? 'A junction semaphore holds a train until the block beyond and the next gate after it are both clear: put it at the way into a junction or crossing.' : 'Trains only pass when the block beyond is empty. A pair of semaphores at each end of a passing loop lets two trains share a single line: one waits on the loop while the other goes by.'} Press R over it to turn it toward another rail.</p>`; }
  if (['inserter', 'belt', 'stop', 'lamp', 'dial', 'combi'].includes(e.k) && (G.tech.done['signal-wiring'] || e.cond || isWired(G.layers[-e.z], e))) h += (e.cond && e.cond.a) || e.k === 'dial' || e.k === 'combi' || isWired(G.layers[-e.z], e) ? logicHTML(e) : `<div class="dtl">${logicHTML(e)}</div>`;
  if (e.k === 'wheel') h += `<p style="color:#d4c6aa;font-size:14px;margin:0">${e.net >= 0 ? `Turning: ${fmtW(BUILD[e.type].out)} of clean power, for ever.` : 'Not connected: put a power pole within reach.'} No fuel, no smoke.</p>`;
  h += peopleEntHTML(e, esc, img);
  if (e.k === 'nursery') h += `<p style="color:#d4c6aa;font-size:14px;margin:0">${e.status === 'woodsfull' ? 'Every open tile within 8 tiles holds a tree. Move it to bare ground.' : 'Plants a sapling within 8 tiles every few seconds.'} Forest on ${esc(PLANET[G.player.w].name)}: ${Math.round(forestShare(curWorld()) * 100)}% of what it was. Climate damage ${Math.round(climateOf(curWorld()))}%.</p><button class="btn" data-act="climate" style="margin-top:8px">Climate and shortcuts</button>`;
  h += traitEntInfo(e); // magma taps, heat coils, lift cells, skimmers, frozen machines
  h += ruinEntInfo(e); // still engines, weather wards, listening dishes
  if (e.k === 'reclaimer') { const sc = ecoState().scar[G.player.w]; h += `<p style="font-size:13px;margin:4px 0 0">Barren ground on ${esc(PLANET[G.player.w].name)}: ${sc ? Object.keys(sc).length : 0} tiles. Heals one within 10 tiles every ${ECO.reclaimEvery} s and plants trees on it.</p>`; }
  if (e.k === 'breaker' && G.tech.done['shielded-breaking']) h += `<button class="btn" data-act="climate" style="margin-top:8px">${shortcutOn('planet-breaking', curWorld()) ? 'Breaking fast: debris storms. Change in the climate panel' : 'Shielded: half speed, no debris. Change in the climate panel'}</button>`;
  if (e.k === 'inserter') h += `<p style="color:var(--mute);font-size:13px;margin:8px 0 0">Moves items from the tile behind it (dashed) to the tile in front (green). Press R over it to turn it.</p>`;
  if (e.k === 'stairs') h += `<p style="color:#d4c6aa;font-size:14px;margin:0 0 10px">${e.down ? `Leads down to depth ${-(e.z - 1)}.` : `Leads up to ${e.z + 1 === 0 ? 'the surface' : 'depth ' + -(e.z + 1)}.`} Stand next to it and press F, or use the button.</p><button class="btn primary" data-act="stairs">${e.down ? 'Go down' : 'Go up'}</button>`;
  if (e.k === 'lift') {
    h += `<div class="mach"><div><h4>Sending ${e.down ? 'down' : 'up'}</h4><div class="grid">${Object.keys(e.inv).map(it => slot(it, e.inv[it], 'inv:' + it, '')).join('') || '<span style="color:var(--mute)">Empty</span>'}</div></div>
      <div><h4>Arrived from ${e.down ? 'below' : 'above'}</h4><div class="grid">${Object.keys(e.recv).map(it => slot(it, e.recv[it], 'recv:' + it, '')).join('') || '<span style="color:var(--mute)">Empty</span>'}</div></div></div>
      <p style="color:var(--mute);font-size:13px;margin:4px 0 0">Items put in at one end come out at the other, ${BUILD['mine-lift'].rate} per second, while the top has power. The lift also carries power down the shaft like a pole. Inserters can fill it and empty it.</p>`;
  }
  if (e.k === 'silo') {
    const r = RECIPE['rocket-part'];
    h += `<div class="mach">${Object.keys(r.in).map(it => slot(it, e.inv[it] || 0, 'inv:' + it, 'needs 1 per part')).join('')}${slot(e.payload, e.payload ? 1 : 0, 'payload', 'Payload')}
      <div class="box" style="justify-items:start;font-size:14px;color:#d4c6aa">Rocket parts: <b style="color:var(--ink);font-size:22px">${e.parts} of ${partsNeeded()}</b><span>One part every ${(r.t / siloSpeed()).toFixed(1)} s at full power (${fmtW(BUILD['rocket-silo'].power)}) · ${launches().toLocaleString()} launches so far</span></div></div>${prog}
      <div class="bar" style="max-width:340px;height:12px"><i style="width:${Math.min(1, e.parts / partsNeeded()) * 100}%"></i></div>
      ${Object.keys(e.store || {}).length ? `<h4 style="margin-top:12px">Brought back from orbit</h4><div class="grid">${Object.keys(e.store).map(it => slot(it, e.store[it], 'store:' + it, '')).join('')}</div>` : ''}
      <h4 style="margin-top:14px">Launch</h4>
      ${payloadKind(e.payload) === 'seed' ? `<p style="color:#d4c6aa;font-size:14px;margin:0 0 6px">A seed ship reaches stars up to ${GALAXY.reach} light-years from ${esc(starOf(curWorldIdOf(G.layers[-e.z] || G.planet)).home ? 'the Hearth' : starOf(curWorldIdOf(G.layers[-e.z] || G.planet)).name)}, at ten years a light-year. The nearest unsettled ones:</p><div class="confirm">${seedTargets(starOf(curWorldIdOf(G.layers[-e.z] || G.planet)).id).slice(0, 8).map(s => { const why = seedCheck(e, s.id); return `<button class="btn${why ? '' : ' primary'}" data-act="seed:${s.id}" ${why ? `title="${esc(why)}"` : ''}>${esc(s.name)} · ${lyBetween(starOf(curWorldIdOf(G.layers[-e.z] || G.planet)), s).toFixed(1)} ly</button>`; }).join('') || '<span style="color:var(--mute)">No unsettled star in reach.</span>'}</div><button class="btn" data-act="galaxy" style="margin-top:6px">Open the galaxy map (G)</button>` : payloadKind(e.payload) === 'orbit' ? `${megaSiloLine(e)}<div class="confirm"><button class="btn${e.parts >= partsNeeded() ? ' primary' : ''}" data-act="orbit">Launch the ${esc(name(e.payload))} to orbit</button></div>` : `<div class="confirm">${PLANETS.filter(p => !p.home && !(G.dyson.planets || []).includes(p.id)).map(p => { const why = launchCheck(e, p.id); return `<button class="btn${why ? '' : ' primary'}" data-launch="${p.id}" ${why ? `title="${esc(why)}"` : ''}>${colonized(p.id) ? '✓ ' : ''}${esc(p.name)}</button>`; }).join('')}</div>
      <p class="keep" style="color:var(--mute);font-size:13px;margin:6px 0 0">${esc(siloNote(e))}</p>`}
      ${G.tech.done['interplanetary-trade'] || G.plats.length ? `<h4 style="margin-top:14px">Cargo route</h4><div class="confirm">${G.worlds.filter(w => w.id !== curWorldIdOf(G.layers[-e.z] || G.planet) && (G.tech.done['interplanetary-trade'] || w.plat)).map(w => `<button class="btn${e.route === w.id ? ' primary' : ''}" data-act="route:${w.id}">${esc(PLANET[w.id].name)}</button>`).join('')}<button class="btn" data-act="route:">No route</button></div>
        ${e.route ? `<p style="color:#d4c6aa;font-size:14px;margin:6px 0">Cargo hold (${stacks(e.cargo || {})} of 20 stacks): ${Object.keys(e.cargo || {}).map(it => img(it, 22) + '×' + e.cargo[it]).join(' ') || 'empty'}. Inserters fill it with anything that is not a rocket part ingredient. ${isPlat(e.route) ? `It docks at the helm of ${esc(PLANET[e.route].name)} (or a landing pad on its deck), only while the platform is over this planet.` : `It lands on a landing pad on ${esc(PLANET[e.route].name)}.`}</p>${supplyHTML(e)}<button class="btn" data-act="cargo">Launch cargo now</button>` : ''}` : ''}
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:14px;color:#d4c6aa"><input type="checkbox" data-act="auto" ${e.auto ? 'checked' : ''}> Launch automatically when ready (orbit payloads and cargo)</label>`;
  }
  if (e.k === 'hub') {
    if (e.type === 'platform-helm') h += platHelmHTML(e, esc, img);
    h += `<div class="grid">${Object.keys(e.inv).map(it => slot(it, e.inv[it], 'inv:' + it, '')).join('') || '<span style="color:var(--mute)">Empty</span>'}</div><p style="color:var(--mute);font-size:13px;margin:0 0 10px">${stacks(e.inv)} of ${BUILD[e.type].slots} stacks. Its reactor gives ${fmtW(BUILD[e.type].out)} and it powers machines around it like a pole.</p>
      <div class="confirm">${G.worlds.filter(w => w.id !== G.player.w).map(w => `<button class="btn" data-go="${w.id}">Shuttle to ${esc(PLANET[w.id].name)}</button>`).join('')}<button class="btn" data-act="system">System view (M)</button></div>`;
  }
  if (e.k === 'solar') h += `<p style="color:#d4c6aa;font-size:14px;margin:0">Makes ${fmtW(BUILD['solar-panel'].out)} whenever it is connected. Solar is used before steam, so boilers burn less coal.</p>`;
  if (e.k === 'pump') h += `<p style="color:#d4c6aa;font-size:14px;margin:0">Pumps 1,200 water a second into the pipes it touches, or straight into a boiler that touches it.</p>`;
  // insertable items from the player
  const ins = Object.keys(G.inv).filter(it => G.inv[it] > 0 && (e.k === 'chest' || e.k === 'hub' ? true : e.k === 'inserter' ? isFuel(it) : accepts(e, it) || ((e.k === 'assembler' || e.k === 'chem') && e.recipe && RECIPE[e.recipe].in[it]) || (e.k === 'lab' && isPack(it))));
  if (ins.length && !['pole', 'engine', 'pump', 'stairs', 'solar'].includes(e.k)) h += `<h4 style="margin-top:14px">Put in</h4>${e.k === 'chest' || e.k === 'hub' ? '' : `<p style="color:var(--mute);font-size:13px;margin:0 0 6px">${document.body.classList.contains('touch') ? `Tap to put in ${HAND_PUT}.` : `Click to put in ${HAND_PUT}, shift-click for a stack.`}</p>`}<div class="grid">${ins.map(it => `<div class="slot" data-put="${it}" data-tip="item:${it}">${img(it)}<span class="n">${G.inv[it]}</span></div>`).join('')}</div>`;
  return h;
}
// what the colony on this silo's route asks for, and a button that loads it from the pockets (play.js)
function supplyHTML(e) {
  const q = supplyWant(e.route); if (!q) return '';
  const has = (e.cargo || {})[q.item] || 0, short = Math.max(0, q.n - has), pocket = Math.min(short, G.inv[q.item] || 0), ice = traitOf(e.route) === 'ice';
  return `<p class="keep" style="font-size:14px;margin:6px 0">${esc(PLANET[e.route].name)} wants ${q.n.toLocaleString()} ${esc(name(q.item).toLowerCase())}${short ? ` (${has.toLocaleString()} loaded)` : ': loaded'}. It makes machines there ${Math.round(SUPPLY.speed * 100)}% faster${ice ? ', keeps them warm' : ''} and adds 1 MW.</p>${short ? `<button class="btn${pocket ? ' primary' : ''}" data-act="supply">${pocket ? `Load ${pocket.toLocaleString()} from your pockets` : 'None in your pockets'}</button> ` : ''}`;
}
// "12,000 tungsten ore": what taking this planet apart sends home (play.js)
function haulText(id, before, after) { const o = salvageOf(id); return o ? before + Object.keys(o).map(it => `${o[it].toLocaleString()} ${name(it).toLowerCase()}`).join(', ') + after : ''; }
// the line under a silo with no orbit payload: what the pod does, or what is missing, and what this silo can carry now
function siloNote(e) {
  if (e.payload) { const why = colonized('velm') ? '' : launchCheck(e, 'velm'); return why ? why[0].toUpperCase() + why.slice(1) + '.' : 'You ride along in the capsule. The pod lands and becomes a colony hub full of machines.'; }
  const can = RECIPES.filter(r => recipeUnlocked(r)).map(r => Object.keys(r.out)[0]).filter((it, i, a) => it && payloadKind(it) && a.indexOf(it) === i).slice(-4); // the newest four
  const more = G.play && G.sats && G.sats <= SAT.most ? ` Each satellite makes labs 5% faster (now ${Math.round(satLab() * 100)}%).` : '';
  return can.length ? `Put in a payload: ${can.map(it => name(it)).join(', ')}.` + more : 'It needs a payload.';
}
// a row of items to pick a filter from: what it handles now, what you carry, and None
function pickItemHTML(e, act, head) {
  const P = G.layers[-e.z], seen = new Set();
  if (e.k === 'inserter') { const en = inserterEnds(e), src = P && P.entAt(en.sx, en.sy); if (src) for (const it of provides(src)) seen.add(it); }
  if (e.k === 'splitter') { for (const it of e.items || []) seen.add(it.item); }
  for (const it of Object.keys(G.inv)) if (G.inv[it] > 0) seen.add(it);
  if (e.filter) seen.add(e.filter);
  const list = [...seen].filter(it => ITEMS[it]).slice(0, 24);
  return `<h4 style="margin-top:12px">Filter</h4><p style="color:#d4c6aa;font-size:14px;margin:0 0 6px">${head}</p><div class="rgrid"><div class="rc${!e.filter ? ' on' : ''}" data-act="${act}:"><span>None</span></div>${list.map(it => `<div class="rc${e.filter === it ? ' on' : ''}" data-act="${act}:${it}" data-tip="item:${it}">${img(it, 24)}<span>${esc(name(it))}</span></div>`).join('')}</div>`;
}
// declaring war is one click from losing everything: say what it means and who is stronger first
function warAskHTML(r) {
  const w = worldOf(r.w); let towers = 0, walls = 0, squads = 0;
  if (w) for (const e of w.layers[0].ents.values()) { if (e.k === 'turret') towers++; else if (e.k === 'wall') walls++; else if (e.k === 'barracks') squads += e.garrison || 0; }
  const theirs = rivalEnts(r).filter(e => e.type === 'rival-tower').length, nm = esc(r.name.replace(/^the /, 'The '));
  const weak = towers < 2 && squads < 1;
  return `<span style="color:#f1e6cf;display:block;margin-bottom:6px"><b style="color:var(--bad)">Declare war on ${nm}?</b> Their first raid comes in about 90 seconds. Raids that get through push the war score down; at −100 they absorb your whole civilization and the game ends. You have ${towers} gun tower${towers === 1 ? '' : 's'}, ${walls} wall${walls === 1 ? '' : 's'} and ${squads} squad${squads === 1 ? '' : 's'}; they have ${theirs} tower${theirs === 1 ? '' : 's'}.${weak ? ' <b>You have almost nothing to defend with.</b>' : ''}${r.theirSmoke > 0 ? ` Their works put out ${((r.theirSmoke || 0) * 3600).toFixed(1)} climate damage an hour: each works your squads raze cuts it, and once they are beaten (assimilated or wiped out) it stops.` : ''}${G.time < (r.cause || 0) ? ' They walked out of the climate accord, so the other peoples will not hold this war against you.' : ' Every other people will think less of you (−15).'}</span><span class="confirm"><button class="btn${weak ? '' : ' primary'}" data-act="riv:${r.w}:war2">Yes, declare war</button><button class="btn${weak ? ' primary' : ''}" data-act="warno">Not now</button></span>`;
}
// a click puts in at most HAND_PUT, so coal is not all gone into one furnace; shift puts in a whole stack, chests and hubs take everything
const HAND_PUT = 5;
function putInto(e, it, ev) {
  const all = e.k === 'chest' || e.k === 'hub', n = Math.min(G.inv[it], all ? G.inv[it] : ev && ev.shiftKey ? ITEMS[it].stack : HAND_PUT), moved = handInsert(e, it, n);
  invTake(G.inv, it, moved);
  if (moved) sfx('pick'); else sfx('deny');
}
function takeOut(e, what) {
  const give = (it, n) => { if (it && n > 0) { invAdd(G.inv, it, n); sfx('pick'); } };
  if (what === 'fuel' && e.fuel) { give(e.fuel.item, e.fuel.n); e.fuel = null; }
  else if (what === 'inp' && e.inp) { give(e.inp.item, e.inp.n); e.inp = null; }
  else if (what === 'out' && e.out) { give(e.out.item, e.out.n); e.out = null; }
  else if (what === 'payload' && e.payload) { give(e.payload, 1); e.payload = null; }
  else if (what.startsWith('recv:')) { const it = what.slice(5); give(it, e.recv[it] || 0); delete e.recv[it]; }
  else if (what.startsWith('store:')) { const it = what.slice(6); give(it, e.store[it] || 0); delete e.store[it]; }
  else if (what.startsWith('inv:')) { const it = what.slice(4); give(it, e.inv[it] || 0); delete e.inv[it]; }
}
longPress($('wb'), '[data-craft],[data-tech],[data-take],[data-put],[data-recipe],[data-inv],[data-act],[data-launch],[data-go]', (t, ev) => winAction(t, ev), t => { const k = t.dataset.tip; if (!k) return ''; const [a, b] = k.split(':'); return tipHTML(a, b); });
function winAction(t0, ev) {
  const t = t0.closest('[data-craft],[data-tech],[data-take],[data-put],[data-recipe],[data-inv],[data-act],[data-launch],[data-go]'); if (!t) return;
  const d = t.dataset, e = ui.winEnt;
  if (d.craft) { const n = ev.shiftKey ? Math.max(1, maxCraftable(d.craft)) : ev.button === 2 ? 5 : 1; let ok = craft(d.craft, n); if (!ok && n > 1) ok = craft(d.craft, Math.max(1, maxCraftable(d.craft))); sfx(ok ? 'craft' : 'deny'); }
  else if (d.act && d.act.startsWith('q:') || d.tech && (ev.button === 2 || ev.shiftKey)) { const r = queueTech(d.tech || d.act.slice(2)); if (r.ok === false) toast(esc(r.error), 2600); sfx(r.ok === false ? 'deny' : 'craft'); }
  else if (d.tech) { G.tech.cur = d.tech; if (G.tech.queue) G.tech.queue = G.tech.queue.filter(q => q !== d.tech); sfx('craft'); }
  else if (d.act === 'qclear') { G.tech.queue = []; sfx('pick'); }
  else if (d.act && e && /^(flt|spx|spf):/.test(d.act)) { const [k, v] = [d.act.slice(0, 3), d.act.slice(4)];
    if (k === 'flt') e.filter = v || null; else if (k === 'spf') { e.prio = v === 'none' ? null : v; if (!e.prio) e.filter = null; } else e.filter = v || null; sfx('pick'); }
  else if (d.take && e) takeOut(e, d.take);
  else if (d.put && e) putInto(e, d.put, ev);
  else if (d.recipe && e) {
    if (setMachineRecipe(e, d.recipe)) sfx('place');
  } else if (d.inv) { if (ITEMS[d.inv].place) { setCursor(d.inv); closeWin(); } }
  else if (d.act && e && logicAction(e, d.act)) { /* wire logic */ }
  else if (d.act === 'gotech') { openWin('tech'); return; }
  else if (d.act && d.act.startsWith('ctab:')) { ui.craftTab = d.act.slice(5); renderWin(true); return; }
  else if (d.act === 'tech') openWin('tech');
  else if (d.act === 'climate') openWin('climate');
  else if (d.act === 'people') openWin('people');
  else if (d.act && d.act.startsWith('ruin:')) { const [, a, arg] = d.act.split(':'), why = ruinAct(a, arg); if (why) { toast(esc(why), 3500); sfx('deny'); } else sfx('goal'); }
  else if (d.act && d.act.startsWith('feed:') && e) { const n = peopleFeed(e, d.act.slice(5)); sfx(n ? 'place' : 'deny'); }
  else if (d.act && d.act.startsWith('eco:')) { const id = d.act.slice(4), why = setShortcut(id, !shortcutOn(id)); if (why) { toast(esc(why), 3000); sfx('deny'); } else sfx('craft'); }
  else if (d.act === 'flush' && e && e.fnet) { flushNet(e.fnet); sfx('pick'); }
  else if (d.act && d.act.startsWith('seed:') && e) { const why = launchSeed(e, d.act.slice(5)); if (why) { toast(esc(why), 3000); sfx('deny'); } else closeWin(); return; }
  else if (d.act === 'galaxy') { closeWin(); window.KARDASHEV.space.galaxy(); return; }
  else if (d.act === 'orbit' && e) { const why = launchOrbit(e); if (why) { toast(esc(why), 3000); sfx('deny'); } else closeWin(); return; }
  else if (d.act === 'supply' && e) { const q = supplyWant(e.route), n = q ? Math.min(q.n - ((e.cargo || {})[q.item] || 0), G.inv[q.item] || 0) : 0; if (n > 0) { invTake(G.inv, q.item, n); invAdd(e.cargo || (e.cargo = {}), q.item, n); sfx('pick'); } else sfx('deny'); }
  else if (d.act === 'cargo' && e) { const why = launchCargo(e); if (why) { toast(esc(why), 3000); sfx('deny'); } else sfx('place'); }
  else if (d.act === 'auto' && e) { e.auto = !e.auto; }
  else if (d.act && d.act.startsWith('plat:') && e) { const why = platAction(e, d.act.slice(5)); if (why) { toast(esc(why), 3000); sfx('deny'); } else sfx('pick'); }
  else if (d.act && d.act.startsWith('route:') && e) { e.route = d.act.slice(6) || null; if (!e.cargo) e.cargo = {}; sfx('pick'); }
  else if (d.act && d.act.startsWith('req:') && e) { const k = d.act.slice(4); e.req = { item: k, n: ITEMS[k].stack }; sfx('pick'); }
  else if (d.act && d.act.startsWith('fuel:')) { const t = G.trains.find(q => q.id === +d.act.slice(5)); const f = t && ['solid-fuel', 'coal', 'wood'].find(k => G.inv[k] > 0 && (!t.fuel || t.fuel.item === k)); if (f) { const n = Math.min(G.inv[f], 50 - (t.fuel ? t.fuel.n : 0)); if (n > 0) { invTake(G.inv, f, n); t.fuel ? t.fuel.n += n : t.fuel = { item: f, n }; sfx('pick'); } } else sfx('deny'); }
  else if (d.act && d.act.startsWith('pickt:')) { const i = G.trains.findIndex(q => q.id === +d.act.slice(6)); if (i >= 0) { const t = G.trains[i]; for (const inv of t.invs) for (const k in inv) invAdd(G.inv, k, inv[k]); if (t.fuel) invAdd(G.inv, t.fuel.item, t.fuel.n); invAdd(G.inv, 'freight-train', 1); G.trains.splice(i, 1); sfx('pick'); } }
  else if (d.act && /^riv:[^:]+:war$/.test(d.act)) { ui.warAsk = d.act.split(':')[1]; sfx('deny'); renderWin(true); return; }
  else if (d.act && /^riv:[^:]+:war2$/.test(d.act)) { const id = d.act.split(':')[1]; ui.warAsk = null; const why = rivalDo(id, 'war'); if (why) { const m = $('rmsg-' + id); if (m) m.textContent = why; sfx('deny'); return; } sfx('place'); renderWin(true); return; }
  else if (d.act === 'warno') { ui.warAsk = null; renderWin(true); return; }
  else if (d.act && d.act.startsWith('riv:')) { const [, id, act] = d.act.split(':'); const why = rivalDo(id, act); if (why) { renderWin(true); const m = $('rmsg-' + id); if (m) m.textContent = why; sfx('deny'); return; } sfx('place'); }
  else if (d.act === 'bpcap') { startCapture(false); return; }
  else if (d.act === 'bpbuild') { const r = buildGhostsInReach(G.planet); sfx(r.built ? 'place' : 'deny'); if (r.built) toast(`<b>Built ${r.built}</b> from your pockets.`, 1800); }
  else if (d.act && d.act.startsWith('bpcopy:')) { const b = G.blueprints.find(b => b.id === +d.act.slice(7)); if (b) { const s = bpToString(b); ui.bpStr = { name: b.name, s, copied: copyText(s) }; sfx('pick'); renderWin(true); const o = $('bpOut'); if (o) { o.focus(); o.select(); } return; } }
  else if (d.act === 'bpimp') { const v = $('bpIn') ? $('bpIn').value : ''; if (!importBlueprint(v, true)) { const r = bpFromString(v); if ($('bpmsg')) $('bpmsg').textContent = r.error || ''; sfx('deny'); } return; }
  else if (d.act === 'bpclip') { const m = $('bpmsg'); if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(s => { if (!importBlueprint(s, true) && m) { m.textContent = bpFromString(s).error || 'Nothing on the clipboard.'; sfx('deny'); } }).catch(() => { if (m) m.textContent = 'The browser would not share the clipboard: paste into the box instead.'; }); else if (m) m.textContent = 'Paste into the box instead.'; return; }
  else if (d.act && flowAct(d.act)) { /* production window */ }
  else if (d.act === 'bpclear') { const gs = ghostsOn(G.planet); for (const g of gs) cancelGhost(g); sfx('pick'); }
  else if (d.act && d.act.startsWith('bpput:')) { closeWin(); bpMode({ mode: 'place', id: +d.act.slice(6), rot: 0 }); return; }
  else if (d.act && d.act.startsWith('bpdel:')) { const i = G.blueprints.findIndex(b => b.id === +d.act.slice(6)); if (i >= 0) { if (ui.bpStr && ui.bpStr.name === G.blueprints[i].name) ui.bpStr = null; G.blueprints.splice(i, 1); } sfx('pick'); }
  else if (d.act === 'rivwin') { openWin('rivals'); return; }
  else if (d.act === 'system') { window.KARDASHEV.space.open(); return; }
  else if (d.act === 'share') { if (window.KARDASHEV.share) window.KARDASHEV.share(); return; }
  else if (d.launch && e) { const why = launchRocket(e, d.launch); if (why) { toast(esc(why), 3000); sfx('deny'); } else closeWin(); return; }
  else if (d.go) { const why = travel(d.go); if (why) { toast(esc(why), 3000); sfx('deny'); } else closeWin(); return; }
  else if (d.act === 'stairs' && e) { const p = G.player; p.x = e.x + 0.5; p.y = e.y + 0.5; if (useStairs()) sfx('place'); closeWin(); return; }
  else if (d.act === 'save') { $('mmsg').textContent = saveGame() ? 'Saved.' : 'Could not save in this browser.'; return; }
  else if (d.act === 'new') { $('wb').querySelector('.confirm').innerHTML = `<span>Start over? Your current factory is lost.</span><button class="btn primary" data-act="new2">Yes, new game</button><button class="btn" data-act="cancel">Keep playing</button>`; return; }
  else if (d.act === 'new2') { try { localStorage.removeItem('kardashev-save'); } catch (x) {} startGame(false); closeWin(); return; }
  else if (d.act === 'look') { setNightShift(!NIGHT.on); renderWin(true); return; }
  else if (d.act === 'slab') { setSlab(!DIO_PREF.on); renderWin(true); return; }
  else if (d.act === 'cancel') { renderWin(true); return; }
  else if (d.act && PLUG.acts.some(f => f(d.act, e))) return;
  renderWin(true);
}
$('wb').addEventListener('contextmenu', e => e.preventDefault());
// tooltips for recipes and items
// the production chart: a crosshair and the numbers at the point under the pointer (or the finger)
function chartHover(ev) {
  const c = ev.target.closest && ev.target.closest('[data-chart]');
  if (!c) { if (flowUI.hover !== null && ui.win === 'stats') { flowUI.hover = null; renderWin(true); } return false; }
  const k = flowHoverAt(c.getBoundingClientRect(), ev.clientX);
  if (k !== flowUI.hover) { flowUI.hover = k; renderWin(true); }
  if (k !== null) showTip(flowHoverTip(k, esc), ev.clientX, ev.clientY); else $('tip').style.display = 'none';
  return true;
}
$('wb').addEventListener('pointerdown', ev => { if (ev.pointerType === 'touch') chartHover(ev); });
$('wb').addEventListener('mouseleave', () => { if (flowUI.hover !== null && ui.win === 'stats') { flowUI.hover = null; renderWin(true); } });
// hover tips are for a real mouse: a phone sends a made-up mousemove with every tap
$('wb').addEventListener('pointermove', ev => {
  if (ev.pointerType !== 'mouse') return;
  if (ui.win === 'stats' && chartHover(ev)) return;
  const t = ev.target.closest('[data-tip]'), tip = $('tip');
  if (!t || !t.dataset.tip) { tip.style.display = 'none'; return; }
  const [kind, id] = t.dataset.tip.split(':');
  showTip(tipHTML(kind, id), ev.clientX, ev.clientY, t);
});
const descHTML = id => DESC[id] && !isLean() ? `<p class="desc">${esc(descOf(id))}</p>` : '';
// ratios: how fast one machine makes a recipe, and how many machines it takes to feed it
const ORE_IDS = new Set(Object.values(ORE).filter(Boolean));
function perMin(r, speed) { return 60 / (r.t / speed); }
function makerOf(item) { return RECIPES.find(r => r.out[item] && r.by !== 'silo'); }
function ratioHTML(r, speed, label) {
  if (!r || r.by === 'silo') return '';
  const cyc = perMin(r, speed), rate = n => Math.round(cyc * n * 10) / 10, fname = f => esc(FLUIDS[f] ? FLUIDS[f].name : f);
  // what it makes: items and fluids (a distiller or vat recipe may make only fluids)
  const outs = [...Object.keys(r.out).map(k => `${rate(r.out[k])} ${esc(name(k))}`), ...Object.keys(r.fout || {}).map(f => `${rate(r.fout[f])} ${fname(f)}`)];
  const fins = Object.keys(r.fin || {}).map(f => `<div style="color:var(--mute)">${fname(f)}: ${rate(r.fin[f])}/min</div>`).join('');
  const lines = Object.keys(r.in).map(k => {
    const need = cyc * r.in[k];
    let feed = '';
    if (ORE_IDS.has(k)) feed = `${Math.ceil(need / (60 * BUILD['electric-drill'].speed) * 10) / 10} electric drills`;
    else { const m = makerOf(k); if (m) { const one = perMin(m, m.by === 'furnace' ? 1 : 0.5) * m.out[k]; feed = `${Math.round(need / one * 10) / 10} ${m.by === 'furnace' ? 'stone furnaces' : 'assemblers'}`; } }
    return `<div style="color:var(--mute)">${esc(name(k))}: ${Math.round(need * 10) / 10}/min${feed ? ` ≈ ${feed}` : ''}</div>`;
  }).join('');
  return `<div style="margin-top:4px">${label}: ${outs.map(o => o + '/min').join(', ')}</div>${lines}${fins}`;
}
function tipHTML(kind, id) {
  // a silhouette: something one research away, unnamed until it is yours
  if (kind === 'next') { const t = TECH[itemNext(id)]; return `<b>Something new</b><div style="color:var(--mute)">${t ? `Research <b style="color:var(--ink)">${esc(t.name)}</b> to find out what it is.` : 'It opens further on.'}</div>`; }
  if (kind === 'recipe') { const r = RECIPE[id], out = Object.keys(r.out)[0];
    const flu = (o, w) => Object.keys(o || {}).map(f => `<div style="display:flex;gap:6px;align-items:center">${img('fl-' + f, 20)} ${w} ${o[f]} ${esc(FLUIDS[f].name)}</div>`).join('');
    if (r.fin || r.fout || !out) return `<b>${esc(r.name || name(out))}${out && r.out[out] > 1 ? ' ×' + r.out[out] : ''}</b>${out ? descHTML(out) : ''}${Object.keys(r.in).map(k => `<div style="display:flex;gap:6px;align-items:center">${img(k, 20)} ${r.in[k]} × ${esc(name(k))}</div>`).join('')}${flu(r.fin, 'takes')}${flu(r.fout, 'makes')}<div style="color:var(--mute)">${r.t}s in ${r.by === 'distiller' ? 'an oil distiller' : 'a reactor vat'}${r.tech && !recipeUnlocked(r) ? ` · needs ${esc(TECH[r.tech].name)}` : ''}</div>${out ? ratioHTML(r, 1, 'One machine') : ''}`;
    return `<b>${esc(name(out))}${r.out[out] > 1 ? ' ×' + r.out[out] : ''}</b>${descHTML(out)}${Object.keys(r.in).map(k => `<div style="display:flex;gap:6px;align-items:center">${img(k, 20)} ${r.in[k]} × ${esc(name(k))} <span style="color:var(--mute);margin-left:auto">${G.inv[k] || 0}</span></div>`).join('')}<div style="color:var(--mute)">${r.t}s${r.tech && !recipeUnlocked(r) ? ` · needs ${esc(TECH[r.tech].name)}` : ''}</div>${isLean() ? '' : ratioHTML(r, r.by === 'furnace' ? 1 : 0.5, r.by === 'furnace' ? 'One stone furnace' : 'One assembler')}`; }
  if (isLean()) { const d = DESC[id] ? noKeys(descOf(id)).split(/(?<=[.!?])\s/)[0] : ''; return `<b>${esc(name(id))}</b>${d && d.length <= 90 ? `<p class="desc">${esc(d)}</p>` : ''}`; }
  return `<b>${esc(name(id))}</b>${descHTML(id)}${ITEMS[id].fuel ? `<div>Fuel: ${ITEMS[id].fuel / 1e6} MJ</div>` : ''}${G.inv[id] ? `<div style="color:var(--mute)">You have ${G.inv[id]}</div>` : ''}`;
}
// A tooltip for a thing in a panel (a craft row, a slot, a hotbar button) never sits on a control: it goes beside
// the panel when there is room, else above or below the thing, wherever it covers the fewest buttons, and it stays
// put while the pointer moves over the same thing. With no thing (a chart) it follows the pointer.
const TIP_CTRL = '#joy,button,input,.slot,.rc,.tc,.crow,[data-act],[data-take],[data-put],[data-recipe],[data-tech],[data-hb],[data-launch],[data-go]';
let tipAt = null;
function showTip(h, x, y, el) {
  const tip = $('tip');
  if (el && tipAt && tipAt.el === el && tipAt.h === h && tip.style.display === 'block' && tip.innerHTML === tipAt.inner) return;
  tip.innerHTML = h = touchText(h); tip.style.display = 'block';
  const W = innerWidth, H = innerHeight, w = tip.offsetWidth, ht = tip.offsetHeight, m = 8;
  const fit = (l, t) => [Math.max(m, Math.min(W - w - m, l)), Math.max(m, Math.min(H - ht - m, t))];
  let best = fit(x + 16, y + 12);
  if (el) {
    const a = el.getBoundingClientRect(), box = el.closest('#win,#hotbar,#menu,#tl,#tr'), c = box ? box.getBoundingClientRect() : a;
    const view = el.closest('#wb') ? $('wb').getBoundingClientRect() : null;
    // what not to cover: every control on screen (those scrolled out of a window's view do not count), the thing itself most of all
    const rs = [], wr = $('win').classList.contains('open') ? $('win').getBoundingClientRect() : null;
    for (const q of document.querySelectorAll(TIP_CTRL)) {
      if (tip.contains(q)) continue;
      let r = q.getBoundingClientRect(); if (!r.width || !r.height) continue;
      // a control hidden under the open window does not count
      if (wr && !q.closest('#win') && r.left >= wr.left && r.right <= wr.right && r.top >= wr.top && r.bottom <= wr.bottom) continue;
      if (q.closest('#wb') && view) { const t = Math.max(r.top, view.top), b = Math.min(r.bottom, view.bottom); if (b <= t) continue; r = { left: r.left, right: r.right, top: t, bottom: b }; }
      rs.push([r, q === el || q.contains(el) || el.contains(q) ? 6 : 1]);
    }
    const cost = ([l, t]) => { let s = 0; for (const [r, k] of rs) { const ox = Math.min(l + w, r.right) - Math.max(l, r.left), oy = Math.min(t + ht, r.bottom) - Math.max(t, r.top); if (ox > 0 && oy > 0) s += ox * oy * k; } return s; };
    let bc = Infinity;
    for (const p of [fit(c.right + m, a.top), fit(c.left - w - m, a.top), fit(a.left, a.bottom + 4), fit(a.left, a.top - ht - 4), fit(a.left, c.top - ht - m), fit(a.left, c.bottom + m), ...(el.closest('#hotbar') && $('joy').offsetWidth ? [fit(a.left, Math.min($('joy').getBoundingClientRect().top, $('tbtns').getBoundingClientRect().top) - ht - m)] : []), best]) { const v = cost(p); if (v < bc - 1) { bc = v; best = p; } }
  }
  tip.style.left = best[0] + 'px'; tip.style.top = best[1] + 'px';
  tipAt = el ? { el, h, inner: tip.innerHTML } : null;
}
// hotbar tooltips: hover with a mouse, press and hold on touch
$('hotbar').addEventListener('pointermove', ev => { if (ev.pointerType !== 'mouse') return; const s = ev.target.closest('[data-hb]'); if (s) { const r = s.getBoundingClientRect(); showTip(tipHTML('item', s.dataset.hb) + (s.dataset.key ? `<div style="color:var(--mute)">Key ${s.dataset.key}</div>` : ''), r.left - 10, r.top - 150, s); } else $('tip').style.display = 'none'; });
$('hotbar').addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') ui.overUI = true; });
$('hotbar').addEventListener('mouseleave', () => { ui.overUI = false; $('tip').style.display = 'none'; });
$('wb').addEventListener('mouseleave', () => { $('tip').style.display = 'none'; });

// world hover tooltip
let worldTipKey = '';
function worldTip() {
  const tip = $('tip');
  if (ui.overUI || performance.now() < (ui.tipUntil || 0)) return;
  if (document.body.classList.contains('touch') && !ui.pad) { if (!ui.win) tip.style.display = 'none'; return; }
  if (ui.win && $('tip').matches(':hover')) return;
  if (ui.win || ui.system || !ui.hover || (ui.cursor && !ui.over) || ui.bp || !ui.started) { if (!ui.win) tip.style.display = 'none'; worldTipKey = ''; return; }
  const P = G.planet, { x, y } = ui.hover; if (!P.inb(x, y)) { tip.style.display = 'none'; return; }
  const e = P.entAt(x, y), k = P.idx(x, y);
  let h = '';
  const gh = !e && ghostAt(P, x, y);
  if (gh) h = `<b>Planned: ${esc(name(gh.t))}</b><div style="color:var(--mute)">${gh.busy ? 'A drone is bringing it.' : gh.wait === 'nostock' ? 'Waiting for one in a chest in a drone dock\'s range.' : gh.wait === 'nodock' ? 'No powered drone dock with free drones in range.' : gh.wait === 'blocked' ? 'Something is in the way.' : 'Waiting for a drone.'} Right click to cancel.</div>`;
  else if (e) { const st = STATUS[e.status]; h = `<b>${esc(name(e.type))}</b>${descHTML(e.type)}${st && st[0] ? `<div style="color:${st[1] === 'bad' ? 'var(--bad)' : st[1] === 'ok' ? 'var(--ok)' : 'var(--mute)'}">${esc(st[0])}</div>` : ''}<div style="color:var(--mute)">${ui.cursor ? `Click to open · the ${esc(name(ui.cursor).toLowerCase())} stays in your hand` : e.k === 'rival' ? 'Click to open' : `Click to open · Q takes one like it${e.recipe ? ', recipe included' : ''} · hold right mouse to pick up`}</div>`; }
  else if (P.feat[k]) h = `<b>${P.feat[k] === 1 ? 'Tree' : 'Rock'}</b><div style="color:var(--mute)">Hold right mouse: ${P.feat[k] === 1 ? '4 wood' : '20 stone, 4 coal'}</div>`;
  else if (P.ore[k]) h = `<b>${esc(name(ORE[P.ore[k]]))}</b><div>${Math.round(P.amt[k]).toLocaleString()} left on this tile</div>`;
  else if (P.tile[k] === T_PIT) h = `<b>Sinkhole</b><div style="color:var(--mute)">A cave-in below opened it. Fill it with landfill (20 stone).</div>`;
  else if (P.tile[k] === T_FLOOR && P.z < 0) { const c = P.caveAt(x, y); h = c ? `<b>Cave floor</b><div>Water ${Math.round(c.level * 100)}% · strain ${Math.round(c.strain / STRAIN_MAX * 100)}%</div><div style="color:var(--mute)">${c.unsup.length ? c.unsup.length + ' tiles have no support within 2: add timber props' : 'Well supported'}</div>` : ''; }
  else if (P.tile[k] === T_ROCK) h = `<b>Rock${P.ore[k] ? ' with ' + esc(name(ORE[P.ore[k]])) : ''}</b><div style="color:var(--mute)">${canDig(P, x, y) ? 'Hold right mouse to dig: 2 stone' + (P.ore[k] ? ' and 3 ore, leaving the rest for drills' : '') : 'Dig toward it from open floor'}</div>`;
  else if (ruinAt(P, x, y)) h = ruinTileInfo(P, x, y) + '<div style="color:var(--mute)">Click for the ruins window (J)</div>';
  else if (traitTileInfo(P, k)) h = traitTileInfo(P, k);
  else if (P.tile[k] === T_WATER || P.tile[k] === T_DEEP) h = `<b>Water</b><div style="color:var(--mute)">Place an offshore pump at the shore</div>`;
  if (h && !ui.cursor && !ui.hover.mineReach && !gh && ((e && e.k !== 'rival') || P.feat[k] || P.ore[k] || P.tile[k] === T_ROCK)) h += `<div style="color:var(--bad)">Too far to ${e ? 'pick up' : 'mine'}: walk next to it</div>`;
  if (!h) { tip.style.display = 'none'; worldTipKey = ''; return; }
  if (h !== worldTipKey) { tip.innerHTML = h; worldTipKey = h; }
  tip.style.display = 'block'; tip.style.left = Math.min(innerWidth - 290, ui.mouse.x + 18) + 'px'; tip.style.top = Math.min(innerHeight - 90, ui.mouse.y + 18) + 'px';
  for (const id of ['tl', 'tr']) { const c = $(id).getBoundingClientRect(), r = tip.getBoundingClientRect(); if (c.width && r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top) tip.style.top = Math.min(innerHeight - r.height - 8, c.bottom + 8) + 'px'; }
}

// ---------- HUD ----------
const stormLost = {};
// the guided first hour: steps with counters and how to do the current one on this device
let guideKey = '';
// the corner cards fold down and open again with their − / + button; the choice is kept in this browser.
// Folded, the milestone card keeps its name and progress bar (a tap on it opens it again); the age card keeps the age,
// the ladder of ages, warnings and a one-line "made per minute" (a tap there still opens the ages).
function foldCard(card, btn, key, what, tapOpens) {
  const c = $(card), b = $(btn);
  const set = min => { c.classList.toggle('min', min); b.textContent = min ? '+' : '−'; b.setAttribute('aria-expanded', !min); b.setAttribute('aria-label', (min ? 'Expand ' : 'Minimize ') + what); try { localStorage.setItem(key, min ? '1' : ''); } catch (e) { /* private mode */ } };
  let saved = false; try { saved = localStorage.getItem(key) === '1'; } catch (e) { /* private mode */ }
  set(saved);
  b.onclick = e => { e.stopPropagation(); if (c.dataset.auto) { delete c.dataset.auto; c.dataset.keep = '1'; } set(!c.classList.contains('min')); };
  if (tapOpens) c.addEventListener('click', () => { if (c.classList.contains('min')) set(false); });
}
foldCard('tr', 'trMin', 'kardashev-card-min', 'the milestone card', true);
foldCard('tl', 'tlMin', 'kardashev-age-min', 'the age card', false);
// On a phone the two cards cover much of the map, so they fold by themselves while you hold a building or
// walk, and open again a moment after you stop. A card you fold or open yourself stays as you left it.
const NARROW = window.matchMedia('(max-width:700px)');
let foldBusyT = 0, foldPos = null;
function autoFold(dt) {
  const p = G.player, moved = foldPos && (Math.abs(p.x - foldPos.x) + Math.abs(p.y - foldPos.y) > 0.002 || p.z !== foldPos.z); foldPos = { x: p.x, y: p.y, z: p.z };
  const busy = NARROW.matches && document.body.classList.contains('touch') && !ui.demo && (!!ui.cursor || !!ui.bp || moved);
  foldBusyT = busy ? 1.2 : Math.max(0, foldBusyT - dt);
  for (const [card, btn] of [['tr', 'trMin'], ['tl', 'tlMin']]) {
    const c = $(card), b = $(btn), min = c.classList.contains('min');
    if (foldBusyT > 0) { if (!min && !c.dataset.keep) { c.classList.add('min'); c.dataset.auto = '1'; b.textContent = '+'; b.setAttribute('aria-expanded', 'false'); } }
    else { delete c.dataset.keep; if (c.dataset.auto) { delete c.dataset.auto; c.classList.remove('min'); b.textContent = '−'; b.setAttribute('aria-expanded', 'true'); } }
  }
}
function renderGuide(g) {
  const gd = g && guideFor(g), tr = $('tr');
  tr.classList.toggle('guided', !!gd);
  $('ghint').hidden = !!gd;
  if (!gd) { if (guideKey) { $('gsteps').innerHTML = ''; $('ghow').hidden = true; guideKey = ''; } return; }
  const cur = guideStep(g), mode = inputMode(ui.pad);
  const rows = gd.steps.map((s, i) => { const n = Math.min(s.of, Math.floor(s.n(G))), done = n >= s.of;
    return `<div class="gstep${done ? ' done' : i === cur.i ? ' cur' : ''}"><i></i>${img(s.it, 22)}<span>${esc(s.text)}</span><b>${s.of > 1 ? n + ' / ' + s.of : done ? '✓' : ''}</b></div>`; }).join('');
  const s = cur.s, how = s.how && HOW[s.how] ? HOW[s.how][mode] : '';
  const key = rows + how + s.where + mode;
  if (key === guideKey) return; guideKey = key;
  $('gsteps').innerHTML = rows + (gd.why ? `<div class="why">${esc(gd.why)}</div>` : '');
  $('ghow').hidden = false;
  $('ghow').innerHTML = (how ? `<span class="kbd">${esc(how)}</span>` : '') + `<span>${esc(s.where)}</span>`;
}
// factory pulse: what the works make per minute, on the corner card, so there is a number to push up between milestones.
// Shows the items pinned in the Production window (O), or else the three busiest products. Last minute against the one before.
let pulseAt = -1e9, pulseKey = '';
function renderPulse() {
  const el = $('pulse'); if (!el || !G.flow || ui.demo) { if (el) el.hidden = true; return; }
  if (performance.now() - pulseAt < 1000) return; pulseAt = performance.now();
  const s = flowSeries('10m', G.player.w), n = s.length, sum = (it, a, b) => { let v = 0; for (let i = Math.max(0, a); i < Math.min(n, b); i++) v += s[i].p[it] || 0; return v; };
  const tot = {}; for (let i = Math.max(0, n - 12); i < n; i++) for (const k in s[i].p) if (!k.startsWith('fl-')) tot[k] = (tot[k] || 0) + s[i].p[k];
  const pins = (typeof flowUI !== 'undefined' ? flowUI.pick : []).filter(it => ITEMS[it]).slice(0, 3);
  const items = pins.length ? pins : Object.keys(tot).sort((a, b) => tot[b] - tot[a]).slice(0, 3);
  if (!items.length) { el.hidden = true; return; }
  const span = Math.min(12, n) * 5 / 60;
  const h = '<div class="ph">Made per minute</div>' + items.map(it => { const now = sum(it, n - 12, n) / span, was = n >= 24 ? sum(it, n - 24, n - 12) : null, d = was === null ? 0 : now - was;
    const pts = []; for (let i = 0; i < 12; i++) pts.push(sum(it, n - 60 + i * 5, n - 55 + i * 5)); const mx = Math.max(1, ...pts);
    const bars = pts.map((v, i) => `<rect x="${i * 4}" y="${(14 - Math.max(1, v / mx * 14)).toFixed(1)}" width="3" height="${Math.max(1, v / mx * 14).toFixed(1)}"/>`).join('');
    return `<div class="pr" title="${esc(name(it))}: made per minute over the last minute, and the last five minutes as bars">${img(it, 20)}<span>${esc(name(it))}</span><svg width="47" height="14" viewBox="0 0 47 14">${bars}</svg><b>${fmtRate(now)}</b><i class="${d > now * 0.05 + 0.5 ? 'up' : d < -(now * 0.05 + 0.5) ? 'dn' : ''}">${d > now * 0.05 + 0.5 ? '▲' : d < -(now * 0.05 + 0.5) ? '▼' : '·'}</i></div>`; }).join('');
  el.hidden = false; if (h !== pulseKey) { pulseKey = h; el.innerHTML = h; }
}
function renderHUD() {
  // on phones the milestone card sits under the age card
  if (matchMedia('(max-width:700px),(max-height:500px)').matches) { const r = $('tl').getBoundingClientRect(); $('tr').style.top = Math.round(r.bottom + 6) + 'px'; } else $('tr').style.top = '';
  const k = kIndex(G.power.smooth + sphereWatts());
  document.querySelector('#tl .dep').classList.toggle('surf', G.player.z === 0 && G.worlds.length < 2);
  $('ageName').textContent = AGES[G.age].name;
  { const L = $('ladr'), key = G.age + ''; if (L && L.dataset.k !== key) { L.dataset.k = key; L.innerHTML = AGES.map((a, i) => `<i class="${i === G.age ? 'now' : i < G.age ? 'past' : ''}" title="${esc(a.name)}"></i>`).join(''); L.title = `Age ${G.age + 1} of ${AGES.length}: ${AGES[G.age].name}`; } }
  const pl = platOf(G.player.w);
  $('planetName').textContent = (pl ? 'platform ' : starOf(G.player.w).home ? 'planet ' : '') + PLANET[G.player.w].name + ` · age ${G.age + 1} of ${AGES.length}`;
  $('depth').textContent = (G.worlds.length > 1 ? PLANET[G.player.w].name + ' · ' : '') + (pl ? (pl.at ? 'Over ' + locName(pl.at) : 'Flying to ' + locName(pl.to)) : G.player.z === 0 ? 'Surface' : 'Depth ' + -G.player.z + ' of ' + DEPTHS);
  const cave = G.player.z < 0 && G.planet.caveAt(Math.floor(G.player.x), Math.floor(G.player.y));
  $('caveRow').hidden = !cave;
  if (cave) { $('wlev').textContent = Math.round(cave.level * 100) + '%'; const st = cave.strain / STRAIN_MAX; $('strain').textContent = Math.round(st * 100) + '%'; $('strain').style.color = st > 0.6 ? 'var(--bad)' : st > 0.3 ? 'var(--copper)' : ''; $('wlev').style.color = cave.level > 0.4 ? 'var(--bad)' : ''; $('wlev').parentNode.classList.toggle('zero', cave.level < 0.005); $('strain').parentNode.classList.toggle('zero', st < 0.005); }
  // below K 0 the index is a negative number that reads like a loss: show the way to the first rung instead
  { const low = k === null || k < 0, w = G.power.smooth + sphereWatts(); $('krow').hidden = !low || !(G.power.peak > 0);
    $('kto').textContent = (w >= 1e5 ? Math.min(99, Math.floor(w / 1e4)) : (w / 1e4).toFixed(1)) + '%';
    $('kval').textContent = low ? 'K —' : 'K ' + k.toFixed(3); }
  renderPulse();
  $('pnow').textContent = fmtW(G.power.now); $('pcap').textContent = fmtW(G.power.cap);
  // show a row only once it means something: power after the first engine runs, climate after the first smoke
  { const powered = G.power.peak > 0 || G.power.cap > 0; $('pnow').parentNode.hidden = !powered; $('pcap').parentNode.hidden = !powered; $('pbar').parentNode.hidden = !powered;
    $('bTech').hidden = !(G.goal >= GOALS.findIndex(g => g.id === 'lab') || G.tech.cur || Object.keys(G.tech.done).length); $('res').hidden = $('bTech').hidden;
    $('kval').hidden = k === null || k < 0; $('kval').title = 'Kardashev scale: how much power your civilization commands. 1 = a whole planet, 2 = a star, 3 = a galaxy.';
    $('depth').parentNode.hidden = G.player.z === 0 && G.worlds.length < 2;
    $('apct').previousElementSibling.textContent = 'Research done'; }
  { const built = Object.values(G.stats.built || {}).reduce((a, b) => a + b, 0);
    $('bBp').classList.toggle('locked', built < 8 && !G.blueprints.length);
    $('bStat').classList.toggle('locked', !Object.keys(G.stats.smelted || {}).length && !Object.keys(G.stats.mined || {}).length); }
  $('bGal').classList.toggle('locked', G.age < AGES.findIndex(a => a.id === 'galactic'));
  $('bRuin').classList.toggle('locked', !ruinState().firstSeen && !ruinState().found && !relicsHeld());
  { const r = rivalHere(), met = Object.values(G.rivals || {}).some(q => q.contact);
    $('bRiv').classList.toggle('locked', !met);
    $('rivRow').hidden = !(r && r.contact && rivalAlive(r));
    if (r && r.contact && rivalAlive(r)) { $('rivName').textContent = r.name.replace(/^the /, 'The '); $('riv').textContent = r.state === 'war' ? `at war · ${r.score > 0 ? '+' : ''}${Math.round(r.score)}` : (r.treaty === 'alliance' ? 'allied' : r.treaty === 'pact' ? 'pact · ' : '') + (r.treaty === 'alliance' ? '' : REL_TEXT(r.rel)); $('riv').style.color = r.state === 'war' || r.rel < -40 ? 'var(--bad)' : r.rel < -20 ? 'var(--copper)' : ''; $('riv').parentNode.classList.toggle('dep', r.state === 'war' || r.rel < -40); }
    if (G.lost && !ui.demo && !$('over').classList.contains('open')) { $('overTxt').textContent = `${G.lost.name.replace(/^the /, 'The ')} broke through and absorbed your civilization on ${PLANET[G.lost.by].name}. Their factories run yours now.${prewarData() ? '' : ' There is no save from before the war in this browser.'}`; $('overBack').hidden = !prewarData(); $('over').classList.add('open'); }
  }
  $('aiRow').hidden = !G.tech.done['machine-learning'];
  if (G.tech.done['machine-learning']) { const gap = aiGap(); $('aim').textContent = aiStatusText(); $('aim').style.color = gap > 0 ? 'var(--bad)' : gap > -2 ? 'var(--copper)' : ''; $('aim').parentNode.classList.toggle('dep', gap > -2); }
  { const w = curWorld(), m = moraleOf(w), el = $('ppl'), any = G.tech.done.housing || m.pop > 0;
    $('pplRow').hidden = !any;
    if (any) { el.textContent = Math.floor(m.pop).toLocaleString() + (m.pop >= 1 ? ' · morale ' + Math.round(m.morale) : ''); el.style.color = m.pop >= 1 && m.morale < 25 ? 'var(--bad)' : m.pop >= 1 && m.morale < 45 ? 'var(--copper)' : ''; el.parentNode.classList.toggle('dep', m.pop >= 1 && m.morale < 45); } }
  { const w = curWorld(), c = climateOf(w), s = weatherOf(w), el = $('clim');
    el.textContent = Math.round(c) + '%' + (s ? ' · ' + STORMS[s.kind].name : '');
    el.style.color = s || c >= 50 ? 'var(--bad)' : c >= 25 ? 'var(--copper)' : '';
    el.parentNode.classList.toggle('dep', c >= 25 || !!s); el.parentNode.hidden = c < 0.5 && !s ; }
  $('pbar').style.width = (G.power.cap ? Math.min(100, G.power.demand / G.power.cap * 100) : 0) + '%';
  $('pbar').style.background = G.power.demand > G.power.cap && G.power.cap ? 'var(--bad)' : '';
  const steam = TECHS.length, done = TECHS.filter(t => G.tech.done[t.id]).length;
  $('apct').textContent = `${done} of ${steam}`; $('apct').parentNode.hidden = done === 0;
  const g = GOALS[G.goal];
  if (ui.gym) { renderGuide(null); ui.gym.hud(); } // #gym: the corner card shows the task, not the milestone (gym.js)
  else if (g) {
    const [c, t] = g.check(G);
    $('gnum').textContent = `Milestone ${G.goal + 1} of ${GOALS.length}`; $('gname').textContent = g.name; $('ghint').textContent = goalTip(g);
    renderGuide(g);
    $('gbar').style.width = Math.min(100, c / t * 100) + '%';
    const rk = Object.keys(g.reward);
    $('grew').innerHTML = (g.fmt === 'power' ? `${fmtW(c)} of ${fmtW(t)}` : g.fmt === 'time' ? `${Math.floor(c / 60)} of ${Math.round(t / 60)} min` : `${Math.floor(c)} of ${t}`) + (rk.length ? ' · reward ' + rk.map(it => img(it, 22) + '×' + g.reward[it]).join(' ') : '');
  } else { renderGuide(null); $('gnum').textContent = 'All milestones'; $('gname').textContent = 'Every milestone is done'; $('ghint').textContent = 'You can keep building.'; $('gbar').style.width = '100%'; $('grew').textContent = ''; }
  const tc = G.tech.cur && TECH[G.tech.cur];
  $('rname').textContent = tc ? tc.name : (TECHS.some(techAvailable) ? 'None selected' : 'All done');
  $('rbar').style.width = tc ? Math.min(100, (G.tech.prog[tc.id] || 0) / techUnits(tc) * 100) + '%' : '0';
  // crafting queue
  $('queue').innerHTML = G.queue.slice(0, 7).map(q => { const out = Object.keys(RECIPE[q.id].out)[0]; return `<div class="slot card">${img(out, 30)}<span class="n">${q.left}</span><span class="p" style="width:${q.p * 100}%"></span></div>`; }).join('');
  renderHotbar();
}

// "+1 Iron plate" over the engineer. A second gain of the same thing soon after adds to the first instead of stacking
// another line on top; phones show the icon and the number only.
function gainFloat(item, n) {
  const f = floats.find(f => f.item === item && f.life > f.max - 0.6);
  if (f) { f.n += n; f.life = f.max; } else { if (document.body.classList.contains('lean') && floats.length >= 2) floats.shift(); floats.push({ item, n, x: G.player.x + 0.3, y: G.player.y - 0.6, life: 1.3, max: 1.3 }); }
  const g = f || floats[floats.length - 1]; g.text = `+${g.n}${document.body.classList.contains('lean') ? '' : ' ' + name(item)}`;
}
// ---------- events from the sim ----------
function drainEvents() { inNews = true; try { drainSim(); } finally { inNews = false; } }
function drainSim() {
  for (const ev of G.events) {
    for (const f of PLUG.ev) try { f(ev); } catch (x) { console.error(x); }
    if (ev.type === 'gain') { gainFloat(ev.item, ev.n); sfx('mine', ev.item); }
    else if (ev.type === 'full') { if (G.time - (warnAt.full || -1e9) < 8) continue; warnAt.full = G.time; toast(`<b>Pockets full</b> Put some things in a chest.`, 4500); sfx('deny'); }
    else if (ev.type === 'crafted') { gainFloat(ev.item, ev.n); sfx('made', ev.item); }
    else if (ev.type === 'pickup') { gainFloat(ev.item, 1); sfx('pick'); }
    else if ((ev.type === 'goal' || ev.type === 'age') && ui.gym) continue; // #gym: no milestone or age cards
    else if (ev.type === 'goal') { const rk = Object.keys(ev.goal.reward);
      if (ui.demo) { toast(`<b>Milestone</b> ${esc(ev.goal.name)}${rk.length ? ' · ' + rk.map(it => img(it, 26) + '×' + ev.goal.reward[it]).join(' ') : ''}`, 4200); sfx('goal'); }
      else { const gi = GOALS.indexOf(ev.goal), nx = GOALS[gi + 1];
        moment('goal', `<small>Milestone ${gi + 1} of ${GOALS.length}</small><b>${esc(ev.goal.name)}</b>${rk.length ? `<div class="rw">${rk.map(it => `<span>${img(it, 30)}+${ev.goal.reward[it]} ${esc(name(it))}</span>`).join('')}</div>` : ''}${nx ? `<p>Next: ${esc(nx.name)}</p>` : ''}`, smallScreen() ? 3000 : 4800);
        sfx('win'); flash = Math.max(flash, 0.25); } }
    else if (ev.type === 'research') { const t = TECH[ev.id]; toast(`<b>Researched</b> ${esc(t.name)} ${RECIPES.filter(r => r.tech === ev.id && Object.keys(r.out).length).map(r => img(Object.keys(r.out)[0], 26)).join('')}`, 4500); sfx('research'); }
    else if (ev.type === 'layer') { parts.length = 0; floats.length = 0; toast(`<b>${ev.z === 0 ? 'Surface' : 'Depth ' + -ev.z}</b>${ev.z === 0 ? 'Back in daylight.' : ev.z === -1 ? `${HOW.mine[inputMode(ui.pad)]} on rock to dig. Ore is richer here.` : 'Richer ore.'}`, 2600); }
    else if (ev.type === 'dig') { for (let i = 0; i < 6; i++) parts.push({ x: ev.x + 0.5, y: ev.y + 0.5, vx: (Math.random() - .5) * 1.5, vy: (Math.random() - .5) * 1.5, r: .08, life: .6, max: .6, col: 'rgba(150,130,110,A)', alpha: .8 }); sfx('mine'); }
    else if (ev.type === 'wet') { if (G.time - (warnAt['w' + ev.z] || -1e9) < 300) continue; warnAt['w' + ev.z] = G.time; toast(`<b>Water</b> is seeping into the mine at depth ${-ev.z}. Build a Newcomen pump down there before it floods.`, 6000); }
    else if (ev.type === 'creak') { if (G.time - (warnAt['c' + ev.z] || -1e9) < 60) continue; warnAt['c' + ev.z] = G.time; toast(`<b>The mine groans</b> at depth ${-ev.z}. Pump out the water and add timber props, or it will cave in.`, 6000); sfx('creak'); shake = Math.max(shake, 3); }
    else if (ev.type === 'cavein') { toast(`<b>Cave-in!</b> The roof fell at depth ${-ev.z}${ev.lost ? ` and ${ev.lost} building${ev.lost > 1 ? 's' : ''} fell into the sinkhole` : ''}. The ground above has given way; rubble now fills the rest of the unpropped hall. Timber props stop the next one.`, 8000); sfx('cavein'); shake = 14; }
    else if (ev.type === 'dust') { if (ev.z === G.player.z) for (let i = 0; i < 2; i++) parts.push({ x: ev.x, y: ev.y, vx: (Math.random() - .5) * 2, vy: (Math.random() - .5) * 2, r: .2, life: 1.6, max: 1.6, col: 'rgba(120,100,80,A)', alpha: .7 }); }
    else if (ev.type === 'fall') { if (ev.z === G.player.z && (!ev.w || ev.w === G.player.w)) falls.push({ e: ev.e, t: 0 }); }
    else if (ev.type === 'storm') { const d = STORMS[ev.kind]; toast(`<b>${esc(d.name)}</b>${ev.w !== G.player.w ? ' on ' + esc(PLANET[ev.w].name) + '. ' : ' '}${esc(d.text)}`, 7000); sfx('cavein'); if (ev.w === G.player.w) shake = 6; }
    else if (ev.type === 'stormwarn') toast(`<b>Storm warning</b> ${esc(STORMS[ev.kind].name)} on ${esc(PLANET[ev.w].name)} in about a minute.`, 6000);
    else if (ev.type === 'stormend') { const n = stormLost[ev.w] || 0; stormLost[ev.w] = 0; toast(`<b>The storm has passed</b>${n ? ` ${n} building${n > 1 ? 's' : ''} lost.` : ' Nothing lost.'}`, 5000); }
    else if (ev.type === 'sinkhole') { toast(`<b>Sinkhole</b>${ev.w !== G.player.w ? ' on ' + esc(PLANET[ev.w].name) : ''}: rain on strip-mined ground swallowed a building. Land reclaimers heal barren ground.`, 6000); if (ev.w === G.player.w) { shake = 5; sfx('cavein'); } }
    else if (ev.type === 'shortcut') toast(`<b>${esc(TECH[ev.id].name)}</b> ${ev.id === 'planet-breaking' ? (ev.on ? 'at full speed' : 'inside a debris shield') : ev.on ? 'switched on' : 'switched off'} on ${esc(PLANET[ev.w].name)}.`, 3500);
    else if (ev.type === 'sapling') { if (ev.w === G.player.w && G.player.z === 0) for (let i = 0; i < 4; i++) parts.push({ x: ev.x, y: ev.y, vx: (Math.random() - .5) * 1.2, vy: -Math.random() * 1.2, r: .08, life: .8, max: .8, col: 'rgba(140,210,110,A)', alpha: .9 }); }
    else if (ev.type === 'stormhit') { stormLost[ev.w] = (stormLost[ev.w] || 0) + 1; if (ev.w === G.player.w) for (let i = 0; i < 8; i++) parts.push({ x: ev.x, y: ev.y, vx: (Math.random() - .5) * 3, vy: (Math.random() - .5) * 3, r: .15, life: 1, max: 1, col: 'rgba(90,80,70,A)', alpha: .8 }); }
    else if (ev.type === 'strike') { if (ev.w === G.player.w && G.player.z === 0) { addBolt(G.layers[0], ev.x, ev.y, ev.field); sfx('thunder'); shake = Math.max(shake, 4); } }
    else if (ev.type === 'overheat') toast(`<b>Reactor overheating</b> A fission reactor has no cooling water. Pipe water to it, or it melts down.`, 7000);
    else if (ev.type === 'meltdown') { toast(`<b>Meltdown!</b> A fission reactor blew apart and took everything within 10 tiles with it.`, 9000); sfx('cavein'); shake = 20; flash = 1; }
    else if (ev.type === 'dronebuilt') { if (ev.z === G.player.z && ev.w === G.player.w) for (let i = 0; i < 6; i++) parts.push({ x: ev.x, y: ev.y, vx: (Math.random() - .5) * 2, vy: (Math.random() - .5) * 2, r: .12, life: .7, max: .7, col: 'rgba(140,200,255,A)', alpha: .8 }); }
    else if (ev.type === 'contact') { const r = rivalOf(ev.id); toast(`<b>First contact: ${esc(r.name)}</b> ${ev.smoke ? `Their scouts followed your smoke here. Smoke angers them; gifts and clean power help.` : `Another people lives on ${esc(PLANET[ev.id].name)}.`} Open Rivals${kh('V')} to trade, talk or fight.`, 10000); sfx('goal'); }
    else if (ev.type === 'rivalage') { const r = rivalOf(ev.id); if (r.contact) toast(`<b>${esc(r.name.replace(/^the /, 'The '))} reach the ${esc(AGES[Math.min(r.age, AGES.length - 1)].name)}</b>`, 5000); }
    else if (ev.type === 'ultimatum') { const r = rivalOf(ev.id); toast(`<b>${esc(rivalCap(r))} turned hostile</b> They raid in ${ev.in} s unless relations rise above −40. A gift or a trade post helps${kh('V')}.`, 9000); sfx('deny'); }
    else if (ev.type === 'ultimatum-off') { const r = rivalOf(ev.id); toast(`<b>${esc(rivalCap(r))} stood down</b> Relations are back above −40: no raid.`, 5000); }
    else if (ev.type === 'raidover') { const r = rivalOf(ev.id); toast(`<b>The raid is over</b> ${ev.razed} building${ev.razed === 1 ? '' : 's'} razed. ${ev.why === 'relations' ? `${esc(rivalCap(r))} turned back: relations are above −40.` : ev.why === 'budget' ? `${esc(rivalCap(r))} went home, point made. Another comes while relations stay below −40.` : 'The last raider fell.'}`, 7000); }
    else if (ev.type === 'raid') { const r = rivalOf(ev.id); toast(`<b>Raid!</b> ${ev.n} of ${esc(r.name)}'s fighters are coming${ev.cols > 1 ? ` in ${ev.cols} columns` : ''}${ev.id !== G.player.w ? ' on ' + esc(PLANET[ev.id].name) : ''}.${ev.weak === 'blackout' ? ' They saw your lights go out.' : ev.weak === 'storm' ? ' They came under cover of the storm.' : ''}${ev.budget ? ` They mean to raze about ${ev.budget} buildings, then go home; lift relations above −40 and they turn back.` : ''} The red arrow points to them.`, 6000); sfx('deny'); }
    else if (ev.type === 'war') { const r = rivalOf(ev.id); toast(ev.by === 'you' ? `<b>War with ${esc(r.name)}</b> ${ev.cause ? 'They broke the climate accord: the other peoples understand.' : 'Every other people takes note.'}` : `<b>${esc(r.name.replace(/^the /, 'The '))} declare war</b> Build walls and gun towers, or buy peace in Rivals.`, 8000); sfx('cavein'); shake = Math.max(shake, 6); }
    else if (ev.type === 'accord') { const r = rivalOf(ev.id); toast(`<b>Climate accord with ${esc(r.name)}</b> Both sides keep smoke under ${ev.cap} climate damage an hour. Your burners here make half the smoke and use a quarter more fuel. The cap counts in ${Math.round(ev.grace / 60)} min${kh('V')}.`, 9000); sfx('goal'); }
    else if (ev.type === 'accord-offer') { const r = rivalOf(ev.id); toast(`<b>${esc(rivalCap(r))} propose climate talks</b> An accord would cap both sides' smoke on ${esc(PLANET[ev.id].name)}${kh('V')}.`, 9000); }
    else if (ev.type === 'accord-warn') { const r = rivalOf(ev.id); toast(`<b>Over the climate cap</b> Your smoke is ${ev.you} an hour, the accord allows ${ev.cap}. ${esc(rivalCap(r))} break it in about ${Math.ceil(ev.left / 60)} min unless it comes down: scrubbers, fewer burners, clean power.`, 9000); sfx('deny'); }
    else if (ev.type === 'accord-end') { const r = rivalOf(ev.id); toast(ev.why === 'them' ? `<b>${esc(rivalCap(r))} walked out of the climate accord</b> Their smoke runs unchecked again. For ${Math.round(ACCORD.cause / 60)} minutes a war on them costs you nothing with the other peoples.` : ev.why === 'breach' ? `<b>You broke the climate accord</b> Your smoke stayed over the cap. Relations ${ev.rel}, and no new talks for an hour.` : `<b>You left the climate accord</b> Relations ${ev.rel}. Your burners lose their filters; theirs too.`, 9000); sfx('deny'); }
    else if (ev.type === 'peace') toast(`<b>Peace with ${esc(rivalOf(ev.id).name)}${rivalOf(ev.id).truce > G.time ? ` for ${Math.round(RAID.truce / 60)} minutes` : ''}</b>`, 5000);
    else if (ev.type === 'treaty') toast(`<b>${ev.kind === 'pact' ? 'Non-aggression pact' : 'Alliance'} with ${esc(rivalOf(ev.id).name)}</b>${ev.kind === 'alliance' ? ' At relations 90 you can propose a union.' : ''}`, 5000);
    else if (ev.type === 'surrender') { toast(`<b>${esc(rivalOf(ev.id).name.replace(/^the /, 'The '))} surrender</b> Open Rivals${kh('V')} to take them in or wipe them out.`, 9000); sfx('goal'); }
    else if (ev.type === 'assimilated') { const r = rivalOf(ev.id); toast(`<b>${esc(r.name.replace(/^the /, 'The '))} join you</b> ${ev.how === 'peace' ? 'A peaceful union.' : 'Assimilated.'} Their capital now ships goods to you${ev.techs.length ? `, and their scholars bring ${esc(ev.techs.join(', '))}` : ''}.`, 9000); sfx('goal'); }
    else if (ev.type === 'wiped') { toast(`<b>${esc(rivalOf(ev.id).name.replace(/^the /, 'The '))} are gone</b> Their land on ${esc(PLANET[ev.id].name)} is free.`, 7000); }
    else if (ev.type === 'attack') toast(`<b>${ev.n} squad${ev.n === 1 ? '' : 's'} march out</b>`, 3000);
    else if (ev.type === 'warhit') { if (ev.w === G.player.w) { shake = Math.max(shake, 5); sfx('cavein'); } if (ev.w === G.player.w) for (let i = 0; i < 10; i++) parts.push({ x: ev.x, y: ev.y, vx: (Math.random() - .5) * 3, vy: (Math.random() - .5) * 3, r: .2, life: 1.1, max: 1.1, col: ev.rival ? 'rgba(160,110,220,A)' : 'rgba(230,140,60,A)', alpha: .8 }); }
    else if (ev.type === 'lost') sfx('cavein');
    else if (ev.type === 'ai') { const T = { grab: '<b>The AI grabbed power</b> Its compute farms are drawing three times their share for a minute. Build oversight centers, or shut farms down.', retool: `<b>The AI retooled ${ev.n} assembler${ev.n === 1 ? '' : 's'}</b> They now make processors for its farms. It is ${Math.round(aiGap())} points ahead of oversight.`, dismantle: `<b>The AI is taking the factory apart</b> Drones stripped ${ev.n} building${ev.n === 1 ? '' : 's'} for parts. Build oversight, or pull the plug: pick up its compute farms.` }; toast(T[ev.kind], 7000); sfx('deny'); if (ev.kind === 'dismantle') shake = Math.max(shake, 6); }
    else if (ev.type === 'closewin') closeWin();
    else if (ev.type === 'people') toast(ev.html, ev.ms || 6000);
    else if (ev.type === 'age') {
      if (ui.demo) { toast(`<b>${esc(AGES[G.age].name)}</b> ${esc(AGE_TEXT[ev.id] || '')}`, 8000); sfx('goal'); }
      else { // a new age stops the game for a look back: the camera lifts over the works while the card names the age
        closeWin(); sfx('age'); flash = Math.max(flash, 0.6);
        moment('age', `<small>Age ${G.age + 1} of ${AGES.length}</small><b>${esc(AGES[G.age].name)}</b><p>${esc(AGE_TEXT[ev.id] || '')}</p><div class="mb"><button class="btn sm" id="mAges">The ages</button>${window.KARDASHEV.share ? '<button class="btn sm" id="mShare">Share my works</button>' : ''}</div>`, 9000);
        const ba = $('mAges'), bs = $('mShare'); if (ba) ba.onclick = () => { $('moment').hidden = true; openWin('ages'); }; if (bs) bs.onclick = () => { $('moment').hidden = true; window.KARDASHEV.share(); };
        const c = G.player.z === 0 && !G.flight && !ui.system ? worksCentre() : null;
        if (c) { ui.zoomHome = cam.zoom; ui.pan = { x: c[0], y: c[1], zoom: Math.min(cam.zoom, 0.62), until: performance.now() + 6500 }; } } }
    else if (ev.type === 'rocketready') { toast(`<b>Rocket ready</b> All ${partsNeeded()} parts are built. Load a payload, open the silo and launch.`, 6000); sfx('goal'); }
    else if (ev.type === 'liftoff') { if (G.time - (warnAt.lift || -1e9) > 6 && !(G.play && LAUNCH_STEPS.some(s => s.n === ev.n))) { toast(`<b>Liftoff</b> ${ev.payload ? esc(name(ev.payload)) + ' on its way to orbit' : 'Cargo rocket on its way'}. Launch ${ev.n.toLocaleString()}.`, 3500); warnAt.lift = G.time; } sfx('launch'); }
    else if (ev.type === 'milestone-launch' && (ui.demo || !G.play)) { toast(`<b>${ev.step.n.toLocaleString()} launch${ev.step.n > 1 ? 'es' : ''}: ${esc(ev.step.name)}</b> ${esc(ev.step.text)}. New research is open.`, 6000); sfx('goal'); }
    else if (ev.type === 'satellite') { toast(satLab() ? `<b>Satellite ${G.sats}: labs ${Math.round(satLab() * 100)}% faster</b> 1,000 orbit packs are waiting in the silo.` : '<b>Survey satellite in orbit</b> Every planet is mapped. 1,000 orbit packs are waiting in the silo.', 6000); sfx('research'); }
    else if (ev.type === 'collector' && ev.star) { if (ev.n % 25 === 1) toast(`<b>Sphere around ${esc(STAR[ev.star].name)}</b> ${ev.n.toLocaleString()} of ${GALAXY.starSphere.toLocaleString()} collectors.`, 3500); }
    else if (ev.type === 'seedaway') { toast(`<b>Seed ship away</b> Bound for ${esc(STAR[ev.id].name)}: ${ev.years} years in flight. Watch it on the galaxy map (G).`, 6000); }
    else if (ev.type === 'seeded') { toast(`<b>A seed lands at ${esc(STAR[ev.id].name)}</b> ${esc(PLANET[ev.id].name)} has a starter factory waiting, and a civilization of its own. Fly there from the galaxy map.`, 8000); sfx('goal'); }
    else if (MEGA_TEXT[ev.type]) { if (ev.type !== 'stardeath' || !ui.demo) toast(MEGA_TEXT[ev.type](ev), ev.type === 'aeon' ? 10000 : 8000); sfx('goal'); if (ev.type === 'ending' && !ui.demo) showEnding(); }
    else if (ev.type === 'wildmark') { toast(`<b>${ev.n.toLocaleString()} stars settled</b> Wildseeds spread on their own. Watch the frontier on the galaxy map (G).`, 6000); sfx('goal'); }
    else if (ev.type === 'seedlost') { toast(`<b>A seed is shot down at ${esc(STAR[ev.id].name)}</b> The people there are far ahead of it.${ev.n > 1 ? ` ${ev.n} seeds lost so far.` : ''}`, 5000); }
    else if (ev.type === 'farwake' && (ev.got.length || ev.short)) { toast(`<b>${esc(PLANET[ev.id].name)} kept working</b> ${Math.round(ev.secs / 60)} minutes on its own${ev.got.length ? ': ' + ev.got.map(([k, n]) => `${n.toLocaleString()} ${esc(ITEMS[k].name.toLowerCase())}`).join(', ') + ' in the hub' : ''}.${ev.short ? ` It stopped when it ran out of ${esc(ITEMS[ev.short] ? ITEMS[ev.short].name.toLowerCase() : ev.short)}.` : ''}`, 7000); }
    else if (ev.type === 'starsphere') { toast(`<b>A sphere around ${esc(STAR[ev.id].name)}</b> A second star in a shell. Its forge can lift star matter now.`, 8000); sfx('goal'); }
    else if (ev.type === 'collector') { if (ev.n % 25 === 1) toast(`<b>Dyson swarm</b> ${ev.n.toLocaleString()} collector${ev.n > 1 ? 's' : ''} around the sun.`, 3500); }
    else if (ev.type === 'miner') { toast(G.play ? `<b>Mining ship ${ev.n}: belt empty in ${Math.ceil((SPHERE.belt - G.dyson.asteroids) / (ev.n * 4) / 60).toLocaleString()} min</b> Ore lands on Ember's landing pads.` : `<b>Mining ship ${ev.n}</b> is working the asteroid belt. Ore will land on Ember's landing pads.`, 4500); }
    else if (ev.type === 'platform') { toast(`<b>Platform ${esc(PLANET[ev.id].name)} unfolds</b> over ${esc(locName(ev.at))}. Its helm holds hull plates, solar panels and a rock snare. Fly up with the shuttle (M).`, 9000); sfx('goal'); }
    else if (ev.type === 'platarrive') { toast(`<b>${esc(PLANET[ev.id].name)}</b> is over ${esc(locName(ev.at))}.`, 3500); sfx('place'); }
    else if (ev.type === 'platdepart') { if (ev.id === G.player.w) toast(`<b>${esc(PLANET[ev.id].name)}</b> fires its thrusters for ${esc(locName(ev.to))}.`, 3500); }
    else if (ev.type === 'rockhit') { if (ev.w === G.player.w) { shake = Math.max(shake, ev.item ? 7 : 4); sfx('cavein'); if (ev.item && G.time - (warnAt.rock || -1e9) > 15) { toast(`<b>Rock strike</b> A ${esc(name(ev.item))} was smashed. Rock deflectors shoot rocks down before they hit.`, 5000); warnAt.rock = G.time; } } }
    else if (ev.type === 'supplied') { toast(`<b>${esc(PLANET[ev.dest].name)} supplied: machines ${Math.round(SUPPLY.speed * 100 * ev.n)}% faster</b> ${traitOf(ev.dest) === 'ice' ? 'They stay warm, and its' : 'Its'} hub gives ${ev.n} MW more.`, 7000); sfx('goal'); }
    else if (ev.type === 'delivery') { if (G.time - (warnAt.del || -1e9) > 20) { toast(`<b>Cargo landed</b> on ${esc(PLANET[ev.dest].name)}.`, 3000); warnAt.del = G.time; } }
    else if (ev.type === 'breakerdone' || ev.type === 'dismantled') { if (ev.type === 'dismantled') { toast(`<b>${esc(PLANET[ev.id].name)} is gone${haulText(ev.id, ', ', ' coming home')}.</b> Its mass becomes part of the Dyson sphere (${Math.round(sphereDone() * 100)}%).${salvageOf(ev.id) ? ' The ore goes to your landing pads.' : ''}`, 8000); shake = 16; sfx('cavein'); } }
    else if (ev.type === 'launch') { closeWin(); toast(ev.shuttle ? `<b>Shuttle</b> Off to ${esc(PLANET[ev.dest].name)}.` : `<b>Liftoff!</b> The colony rocket is on its way to ${esc(PLANET[ev.dest].name)}, with you aboard.`, 4000); sfx('launch'); if (!ev.shuttle) shake = 10; }
    else if (ev.type === 'arrive') { parts.length = 0; floats.length = 0; for (const L of G.layers) L.col = null; flash = 1; const tr = TRAIT[ev.dest]; if (tr && !ui.demo && !(G.seen || (G.seen = {}))['tr-' + ev.dest]) { G.seen['tr-' + ev.dest] = 1; toast(`<b>${esc(PLANET[ev.dest].name)}: ${esc(tr.name.toLowerCase())}</b> ${tr.rules.map(esc).join(' ')}`, 16000); } }
    else if (ev.type === 'eruptwarn') { toast(`<b>The ground rumbles</b>${ev.w !== G.player.w ? ' on ' + esc(PLANET[ev.w].name) + '.' : ''} A vent is about to erupt. Anything in the flow that no force field covers will be buried.`, 7000); if (ev.w === G.player.w) shake = 3; }
    else if (ev.type === 'causeway') { toast('<b>A way off the island</b> The engineer was cut off by water, so a sand causeway now runs to the mainland.', 7000); }
    else if (ev.type === 'erupt') { toast(`<b>Eruption!</b>${ev.w !== G.player.w ? ' On ' + esc(PLANET[ev.w].name) + '.' : ''} Lava runs ${ev.n} tiles from the vent${ev.lost ? ` and buries ${ev.lost} building${ev.lost > 1 ? 's' : ''}` : ''}. It crusts over into basalt in about a minute and a half.`, 8000); if (ev.w === G.player.w) { shake = 14; sfx('cavein'); for (let i = 0; i < 50; i++) parts.push({ x: ev.x, y: ev.y, vx: (Math.random() - .5) * 6, vy: -1 - Math.random() * 5, r: .12 + Math.random() * .2, life: 1.8, max: 1.8, col: i % 3 ? 'rgba(255,140,40,A)' : 'rgba(60,40,35,A)', alpha: .9 }); } }
    else if (ev.type === 'cooled') { if (ev.w === G.player.w) toast('<b>The flow has crusted over</b> into black basalt. Some of it holds rich copper and iron.', 5000); }
    else if (ev.type === 'thinice') { toast(`<b>The ice gave way</b>${ev.w !== G.player.w ? ' on ' + esc(PLANET[ev.w].name) : ''}: a ${esc(name(ev.item).toLowerCase())} broke through the frozen sea. Climate damage is thinning the ice.`, 7000); if (ev.w === G.player.w) { shake = 6; sfx('cavein'); } }
    else if (ev.type === 'sagwarn') { if (!ui.demo || ev.w === G.player.w) toast(`<b>Decks sagging</b>${ev.w !== G.player.w ? ' on ' + esc(PLANET[ev.w].name) : ''}: ${ev.n} deck tile${ev.n > 1 ? 's are' : ' is'} out of reach of a powered lift cell. They fall in ${HOST.sag} seconds.`, 6000); }
    else if (ev.type === 'deckfall') { toast(`<b>Decks lost</b>${ev.w !== G.player.w ? ' on ' + esc(PLANET[ev.w].name) : ''}: ${ev.n} deck tile${ev.n > 1 ? 's' : ''} fell into the clouds${ev.lost ? `, taking ${ev.lost} building${ev.lost > 1 ? 's' : ''} with ${ev.lost > 1 ? 'them' : 'it'}` : ''}.`, 7000); if (ev.w === G.player.w) { shake = 5; sfx('cavein'); } }
    else if (ev.type === 'colony') { toast(`<b>Colony founded</b> on ${esc(PLANET[ev.dest].name)}. Its hub holds a starter kit${kh('M')}.`, 9000); sfx('goal'); shake = 8; for (let i = 0; i < 40; i++) { const w = worldOf(ev.dest), L = w.land; parts.push({ x: L.x + 1.5 + (Math.random() - .5) * 2, y: L.y + 1.5 + (Math.random() - .5) * 2, vx: (Math.random() - .5) * 5, vy: (Math.random() - .5) * 5, r: .3, life: 1.8, max: 1.8, col: 'rgba(200,190,170,A)', alpha: .7 }); } }
  }
  // a system that opened (research, a new age, first contact, storms): a card names it once (disclosure.js)
  const KD = window.KARDASHEV;
  if (KD.discloseCards && !ui.demo && (!G.codex || G.events.some(e => e.type === 'research' || e.type === 'age' || e.type === 'contact' || e.type === 'storm')))
    for (const b of KD.discloseCards()) toast(`<b>New: ${esc(b.title)}</b> ${esc(String(b.text || '').split(/(?<=\.)\s/)[0])}`, 9000);
  G.events.length = 0;
}

// ---------- gamepad (Xbox and PlayStation, standard mapping) ----------
const pad = { prev: [], cx: 1.5, cy: 0, focus: null, rep: 0 };
const FOCUSABLE = '#wb [data-craft],#wb [data-tech],#wb [data-take],#wb [data-put],#wb [data-recipe],#wb [data-inv],#wb [data-act]';
function focusKey(el) { for (const k of ['craft', 'tech', 'take', 'put', 'recipe', 'inv', 'act']) if (el.dataset[k]) return `[data-${k}="${el.dataset[k]}"]`; return null; }
function padFocusEl() { return pad.focus && document.querySelector('#wb ' + pad.focus); }
function padMoveFocus(dx, dy) {
  const els = [...document.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent); if (!els.length) return;
  const cur = padFocusEl();
  let next = null;
  if (!cur) next = els[0];
  else {
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = 1e9;
    for (const el of els) { if (el === cur) continue; const r = el.getBoundingClientRect(), vx = r.left + r.width / 2 - ax, vy = r.top + r.height / 2 - ay;
      const along = vx * dx + vy * dy; if (along <= 4) continue; const off = Math.abs(vx * dy - vy * dx), sc = along + off * 2.5; if (sc < best) { best = sc; next = el; } }
  }
  if (next) { pad.focus = focusKey(next); next.scrollIntoView({ block: 'nearest' }); markFocus(); }
}
function markFocus() { document.querySelectorAll('#wb .pf').forEach(el => el.classList.remove('pf')); const el = padFocusEl(); if (el) { el.classList.add('pf'); if (el.dataset.tip) { const r = el.getBoundingClientRect(), [a, b] = el.dataset.tip.split(':'); showTip(tipHTML(a, b), r.right, r.top, el); } } }
function pollPad(dt) {
  const gps = navigator.getGamepads ? [...navigator.getGamepads()] : [], gp = gps.find(g => g && g.connected);
  if (!gp) { if (analog.pad) { analog.x = analog.y = 0; analog.pad = false; } return; }
  const B = i => !!(gp.buttons[i] && gp.buttons[i].pressed), was = i => !!pad.prev[i], hit = i => B(i) && !was(i), rel = i => !B(i) && was(i);
  const dz = v => Math.abs(v) < 0.18 ? 0 : v, ax = i => dz(gp.axes[i] || 0);
  const any = gp.buttons.some(b => b.pressed) || gp.axes.some(v => Math.abs(v) > 0.3);
  if (any && !ui.pad) { ui.pad = true; }
  if (!ui.started) { if (hit(0)) $(!$('bCont').hidden ? 'bCont' : 'bStart').click(); pad.prev = gp.buttons.map(b => b.pressed); return; }
  if (ui.win) {
    pad.rep -= dt;
    const dx = (B(15) ? 1 : 0) - (B(14) ? 1 : 0) || Math.sign(ax(0)), dy = (B(13) ? 1 : 0) - (B(12) ? 1 : 0) || Math.sign(ax(1));
    if ((dx || dy) && pad.rep <= 0) { padMoveFocus(dx, dx ? 0 : dy); pad.rep = 0.18; } else if (!dx && !dy) pad.rep = 0;
    const el = padFocusEl();
    if (hit(0) && el) el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    if (hit(2) && el) el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2 }));
    if (ui.win === 'stats' && (hit(4) || hit(5))) { const n = flowSeries(flowUI.res, flowUI.w).length; if (n) { flowUI.hover = flowUI.hover === null ? n - 1 : Math.max(0, Math.min(n - 1, flowUI.hover + (hit(5) ? 1 : -1))); renderWin(true); } }
    if (hit(1) || hit(9) && ui.win === 'inv' || hit(8) && ui.win === 'tech') closeWin();
    analog.x = analog.y = 0;
  } else {
    analog.x = ax(0); analog.y = ax(1); analog.pad = true;
    // right stick aims a cursor around the engineer
    pad.cx += ax(2) * dt * 14; pad.cy += ax(3) * dt * 14;
    const l = Math.hypot(pad.cx, pad.cy), m = HAND.build - 1; if (l > m) { pad.cx *= m / l; pad.cy *= m / l; }
    const S = 32 * cam.zoom, ox = cam.x - G.player.x, oy = cam.y - G.player.y, hw = Math.max(1, CW / 2 / S - 0.5), hh = Math.max(1, CH / 2 / S - 0.5); // and on the screen, however far the hands reach
    pad.cx = Math.max(ox - hw, Math.min(ox + hw, pad.cx)); pad.cy = Math.max(oy - hh, Math.min(oy + hh, pad.cy));
    if (ui.pad) { aimAt(...dioProject((G.player.x + pad.cx - cam.x) * S + CW / 2, (G.player.y + pad.cy - cam.y) * S + CH / 2)); }
    if (hit(0)) primaryDown(ui.mouse.x, ui.mouse.y); if (rel(0)) primaryUp();
    if (hit(2)) secondaryDown(ui.mouse.x, ui.mouse.y); if (rel(2)) secondaryUp();
    if (hit(1)) { if (ui.bp) handAction(); else setCursor(null); }
    if (hit(14)) openWin('bp'); if (hit(15)) openWin('stats');
    if (hit(3)) { if (useStairs()) sfx('place'); }
    if (hit(7)) rotateAction(); if (hit(6)) handAction(); if (hit(10)) undoPlace();
    const list = hotbarItems();
    if ((hit(4) || hit(5)) && list.length) { let i = list.indexOf(ui.cursor); i = i < 0 ? (hit(5) ? 0 : list.length - 1) : (i + (hit(5) ? 1 : -1) + list.length) % list.length; setCursor(list[i]); }
    if (hit(12)) zoomBy(1.15); if (hit(13)) zoomBy(1 / 1.15);
    if (hit(9)) openWin('inv'); else if (hit(8)) openWin('tech');
  }
  pad.prev = gp.buttons.map(b => b.pressed);
}
window.addEventListener('gamepadconnected', () => { toast('<b>Controller connected</b> Press the right stick (R3) to see every button.', 6000); });

// ---------- loop ----------
let last = performance.now(), acc = 0, uiT = 0, saveT = 0, shake = 0, flash = 0;
const AGE_TEXT = { industrial: 'Engines, steel furnaces and chemistry packs come next.', computer: 'Silicon from deep quartz, processors and solar power. Dig down for quartz.', space: 'Rockets. Build a silo and send a colony to another planet.', galactic: 'The sphere is finished. Lift matter off the sun and send seed ships to other stars (G opens the galaxy map).', beyond: 'Megaprojects: thinking shells and ringworlds around stars, built a rocket at a time. Then the Maw, a black hole on the galaxy map.', heatdeath: 'The engine is lit: Kardashev 3. Now the stars start to go out, blue giants first. Build the Last Lantern while the Maw\'s disk still shines.' };
const warnAt = {};
ui_winEnt = () => ui.winEnt;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; tickBolts(dt);
  pollPad(dt);
  if (ui.started) {
    acc += dt; let n = 0;
    while (acc >= TICK && n < 8) { tick(); acc -= TICK; n++; }
    if (n === 8) acc = 0;
    if (World.dirty || G.worlds.some(w => w.layers.some(L => L.dirty))) rebuildAll();
    stairsHint(); blockedHint(dt);
    drainEvents();
    spawnParticles(dt);
    uiT += dt; if (uiT > 0.2) { uiT = 0; renderHUD(); renderWin(false); }
    saveT += dt; if (saveT > 20 && !ui.demo) { saveT = 0; keepSave(); }
    for (let i = 0; i < (ui.warp || 0); i++) tick();
    if (ui.mouse.r && G.player.mining && !inReach(G.player.mining.x, G.player.mining.y, HAND.mine)) G.player.mining = null; // walked away while holding
    if (ui.mouse.r && !G.player.mining && ui.hover && ui.hover.mineReach) G.player.mining = { x: ui.hover.x, y: ui.hover.y, p: 0, noEnt: !!ui.mineGround };
    watchPickUp(); autoFold(dt);
    powerWatch(dt);
    for (const f of PLUG.frame) try { f(dt); } catch (x) { console.error(x); }
    if (ui.win && ui.pad) markFocus();
  } else { G.time += dt; }
  // during a liftoff the camera stays on the silo and leans after the rocket
  const F = G.flight, onPad = F && F.t < FLIGHT.up && G.planet.id === F.from;
  // the demos can point the camera somewhere other than the engineer, and glide the zoom
  // outside the demos a short pan can do the same: the opening shot of a new game, and the look back over the works at a new age.
  // Any step of the engineer ends it.
  const nowMs = performance.now();
  if (ui.pan && (nowMs > ui.pan.until || keys.w || keys.a || keys.s || keys.d || keys.arrowup || keys.arrowdown || keys.arrowleft || keys.arrowright || Math.hypot(analog.x, analog.y) > 0.3)) { ui.panBack = nowMs + 1400; ui.pan = null; }
  if (ui.free && (ui.demo || G.flight || G.planet !== ui.freeOn)) ui.free = null;
  if (ui.free && (keys.w || keys.a || keys.s || keys.d || keys.arrowup || keys.arrowdown || keys.arrowleft || keys.arrowright || Math.hypot(analog.x, analog.y) > 0.3)) { ui.free = null; ui.panBack = nowMs + 900; }
  const look = ui.demo && ui.look && !onPad ? ui.look : !ui.demo && ui.free && !onPad ? [ui.free.x, ui.free.y] : !ui.demo && ui.pan && !onPad ? [ui.pan.x, ui.pan.y] : null;
  const fx = onPad ? F.x : look ? look[0] : G.player.x, fy = onPad ? F.y - Math.min(9, Math.max(0, F.t - 1) ** 2 * 1.4) : look ? look[1] : G.player.y;
  const glide = look && ui.free && !ui.demo ? 60 : look ? 2.5 : nowMs < (ui.panBack || 0) ? 3.2 : 10;
  cam.x += (fx - cam.x) * Math.min(1, dt * glide); cam.y += (fy - cam.y) * Math.min(1, dt * (onPad ? 3 : glide));
  if (ui.demo && ui.zoomTo) cam.zoom += (ui.zoomTo - cam.zoom) * Math.min(1, dt * 1.5);
  if (!ui.demo && ui.pan && ui.pan.zoom) cam.zoom += (ui.pan.zoom - cam.zoom) * Math.min(1, dt * 1.6); else if (!ui.demo && ui.zoomHome && nowMs < (ui.panBack || 0)) cam.zoom += (ui.zoomHome - cam.zoom) * Math.min(1, dt * 2.5); else if (ui.zoomHome && !ui.pan) ui.zoomHome = 0;
  document.body.classList.toggle('demo', !!ui.demo);
  if (F && F.arrived) { const k = Math.max(0, FLIGHT.land - F.t); if (k < 0.1 && F.kind === 'colony' && !F.thud) { F.thud = true; shake = 12; sfx('cavein'); } }
  flash = Math.max(0, flash - dt * 1.2); $('flash').style.opacity = flash.toFixed(2);
  if (shake > 0) { cam.x += (Math.random() - .5) * shake * 0.03; cam.y += (Math.random() - .5) * shake * 0.03; shake = Math.max(0, shake - dt * 12); }
  for (let i = falls.length - 1; i >= 0; i--) { falls[i].t += dt; if (falls[i].t > 1.4) falls.splice(i, 1); }
  // a strained cave sheds dust from the roof
  if (ui.started && G.player.z < 0) { const c = G.planet.caveAt(Math.floor(G.player.x), Math.floor(G.player.y)); if (c && c.strain > STRAIN_MAX * 0.5 && Math.random() < dt * 8 * c.strain / STRAIN_MAX) { const i = c.tiles[(Math.random() * c.tiles.length) | 0]; parts.push({ x: i % G.planet.W + Math.random(), y: ((i / G.planet.W) | 0) + Math.random(), vx: 0, vy: .3, r: .06, life: 1, max: 1, col: 'rgba(170,150,120,A)', alpha: .8 }); } }
  if (!ui.pad) updateHover(); worldTip();
  { const now = performance.now(); if (ui.lastFrame && !ui.system && document.visibilityState === 'visible') gfxFrame(now - ui.lastFrame); ui.lastFrame = now; }
  draw(G.time, ui);
  if (ui.started) for (const f of PLUG.draw) try { f(); } catch (x) { console.error(x); }
  if (ui.started && !ui.demo) {
    if (!ui.guideRects || now - ui.guideRects.t > 500) { const rs = ['tl', 'tr', 'hotbar', 'menu', 'joy', 'tbtns'].map(id => $(id).getBoundingClientRect()).filter(r => r.width), tr = $('tr').getBoundingClientRect(), hb = $('hotbar').getBoundingClientRect(), tb = $('tbtns').getBoundingClientRect(); ui.guideRects = { t: now, avoid: rs, top: Math.max(100, (tr.width ? tr.bottom : 0) + 34), bottom: Math.max(120, CH - Math.min(hb.width ? hb.top : CH, tb.width ? tb.top : CH) + 40) }; }
    if (window.drawAlertPing) window.drawAlertPing();
    drawGuide(GOALS[G.goal], { pad: ui.pad, alt: !!ui.alt, avoid: ui.guideRects.avoid, top: ui.guideRects.top, bottom: ui.guideRects.bottom });
  }
  if (window.KARDASHEV.space) window.KARDASHEV.space.frame(dt);
  requestAnimationFrame(frame);
}

// a big tap-friendly button when standing by stairs
let lastHint = '';
// a walk that goes nowhere because trees or a boulder stand in the way: say that they can be cleared
let blkT = 0, blkAt = -1e9, blkX = 0, blkY = 0;
function blockedHint(dt) {
  const p = G.player; if (!p || ui.demo || ui.win || !ui.started || G.flight) { blkT = 0; return; }
  let mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), my = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  if (!mx && !my) { mx = analog.x; my = analog.y; }
  const l = Math.hypot(mx, my);
  if (l < 0.3 || Math.hypot(p.x - blkX, p.y - blkY) > 0.04) { blkX = p.x; blkY = p.y; blkT = 0; return; }
  blkT += dt; if (blkT < 0.6 || performance.now() - blkAt < 45000) return;
  const P = G.planet; let f = 0;
  for (const d of [0.7, 1.2]) for (const s of [0, -0.45, 0.45]) { const tx = Math.floor(p.x + mx / l * d - my / l * s), ty = Math.floor(p.y + my / l * d + mx / l * s); if (P.inb(tx, ty) && P.feat[P.idx(tx, ty)]) f = f || P.feat[P.idx(tx, ty)]; }
  if (!f) return;
  blkAt = performance.now(); blkT = 0;
  toast(`<b>${f === 1 ? 'Trees' : 'A boulder'} in the way</b> ${HOW.mine[inputMode(ui.pad)]} on ${f === 1 ? 'a tree to chop it' : 'it to break it up'}, or walk round.`, 4200);
}
function stairsHint() {
  const p = G.player; let s = null;
  for (const e of G.planet.ents.values()) if (e.k === 'stairs' && e.pair && Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y) < 1.3) s = e;
  const h = s ? (s.down ? 'Go down (F)' : 'Go up (F)') : '';
  if (h !== lastHint) { lastHint = h; $('stairs').textContent = h; $('stairs').hidden = !h; }
}
$('stairs').addEventListener('pointerdown', e => { e.preventDefault(); if (useStairs()) sfx('place'); });
// seed: a chosen map for a new game (the weekly map); otherwise a random one
// save, and say so while it does not work: a card, back every 10 minutes (now: at once, for someone who asked)
let saveCardAt = -Infinity;
function keepSave(now) {
  const old = $('nosave');
  if (saveGame()) { if (old) old.remove(); saveCardAt = -Infinity; return true; }
  if (old || !now && performance.now() - saveCardAt < 600000) return false;
  saveCardAt = performance.now();
  const d = document.createElement('div'); d.id = 'nosave'; d.className = 'card';
  d.innerHTML = '<div><b>Your game is not being saved</b>This browser would not store it. Download a save file or clear a slot.</div><button class="btn primary">Saves</button>';
  d.querySelector('.btn').onclick = () => { d.remove(); openWin('saves'); }; d.appendChild(closeX(() => d.remove()));
  document.body.appendChild(d); return false;
}
// data: a save to play instead of the stored one
function startGame(cont, seed, data) {
  const loaded = !!(cont && loadGame(data));
  if (!loaded) newGame(seed || ((Math.random() * 1e9) | 0));
  for (const w of G.worlds) for (const L of w.layers) L.col = null; rebuildAll();
  cam.x = G.player.x; cam.y = G.player.y; ui.pan = null; ui.panBack = 0;
  ui.log.length = 0; $('bLog').classList.add('locked');
  // a new game on a small screen can open on bare grass: when the first thing to mine is off screen, open on it and glide back to the engineer
  if (!cont) { const P = G.planet, p = G.player, S = 32 * cam.zoom, hw = CW / 2 / S - 1.5, hh = CH / 2 / S - 1.5; let best = null;
    for (let dy = -40; dy <= 40; dy++) for (let dx = -40; dx <= 40; dx++) { const x = Math.floor(p.x) + dx, y = Math.floor(p.y) + dy; if (P.inb(x, y) && P.ore[P.idx(x, y)] === ORE_ID['stone'] && !P.feat[P.idx(x, y)]) { const d = Math.hypot(dx, dy); if (!best || d < best.d) best = { x: x + 0.5, y: y + 0.5, d, dx, dy }; } }
    if (best && (Math.abs(best.dx) > hw || Math.abs(best.dy) > hh)) { cam.x = best.x; cam.y = best.y; ui.pan = { x: best.x, y: best.y, until: performance.now() + 1100 }; } }
  ui.started = true; ui.cursor = null; hbKey = ''; ui.demo = false;
  $('intro').style.display = 'none'; renderHUD();
  for (const f of PLUG.start) try { f(loaded, seed); } catch (x) { console.error(x); }
}
// a live backdrop behind the title card
newGame(20261205);
cam.x = G.player.x; cam.y = G.player.y; resize();
let hasSave = false; try { hasSave = !!localStorage.getItem('kardashev-save'); } catch (e) {}
if (hasSave) { $('bCont').hidden = false; $('bStart').textContent = 'New game'; $('bStart').classList.remove('primary', 'big'); }
$('bBots').onclick = () => { sfx('place'); location.hash = 'bench'; location.reload(); };
$('bStart').onclick = () => { sfx('place'); startGame(false); };
$('bCont').onclick = () => { sfx('place'); startGame(true); };
document.addEventListener('visibilitychange', () => { if (document.hidden && ui.started && !ui.demo) keepSave(); });
window.KARDASHEV = { keepSave, HAND, tileAt, inReach, G, ui, startGame, cam, aimAt, primaryDown, primaryUp, secondaryDown, secondaryUp, openWin, closeWin, openEntity, setCursor, toast, sfx, audio, moment, renderWin, worksCentre, PLUG, esc, img, name, fmtW,
  statusText: s => ((STATUS[s] || [])[0] || '') }; // the words a building's panel shows for its status (api.js)
requestAnimationFrame(frame);
}
