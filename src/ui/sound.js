// ============================================================
// Sound bed and music.
//
// The factory is heard as well as seen: every kind of working machine on
// screen feeds one synthesized loop (furnace roar, drill chug, engine
// hum, assembler whir, belt rattle), louder the more of them work and
// the closer the camera. Wind, water and birds (crickets at night) sit
// under it. Inserters tick. Music is a calm generated piece per age:
// slow chords and a few notes, then a long quiet stretch, as in the
// factory games people play for hours.
//
// Nothing here draws from the game's dice (Math.random is seeded in a
// benchmark run): the sound has its own generator. Off under automation
// (navigator.webdriver) unless #sound is in the address.
// Loaded after ui.js, which owns the audio context and the small sfx.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, PLUG = K.PLUG, ui = K.ui;
const SND = { sfx: true, bed: true, music: true, vol: 0.8 };
try { Object.assign(SND, JSON.parse(localStorage.getItem('kardashev-sound') || '{}')); } catch (e) {}
const saveSnd = () => { try { localStorage.setItem('kardashev-sound', JSON.stringify(SND)); } catch (e) {} };
const muted = navigator.webdriver && !/sound/.test(location.hash);
let seed = 0x9e3779b9 ^ (Date.now() & 0xffffff);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

let A = null, master = null, sfxBus = null, bedBus = null, musicBus = null, noise = null;
const ch = {}; // name -> { g: gain node, level }
PLUG.out = ac => { if (!master) build(ac); return sfxBus; };
PLUG.sfxOff = () => muted || !SND.sfx;

function build(ac) {
  A = ac;
  master = A.createGain(); master.gain.value = muted ? 0 : SND.vol; master.connect(A.destination);
  sfxBus = A.createGain(); sfxBus.connect(master);
  bedBus = A.createGain(); bedBus.gain.value = SND.bed ? 1 : 0; bedBus.connect(master);
  musicBus = A.createGain(); musicBus.gain.value = SND.music ? 0.55 : 0; musicBus.connect(master);
  // two seconds of noise for everything that hisses, roars or rattles
  noise = A.createBuffer(1, A.sampleRate * 2, A.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  const src = () => { const s = A.createBufferSource(); s.buffer = noise; s.loop = true; s.loopStart = rnd(); s.start(0, rnd() * 1.9); return s; };
  const filt = (type, f, q = 0.7) => { const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const lfo = (rate, depth, target) => { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return o; };
  const out = (name, node, base) => { const g = A.createGain(); g.gain.value = 0; node.connect(g); g.connect(bedBus); ch[name] = { g, base, level: 0 }; return g; };
  // furnaces: a low roar
  { const s = src(), f = filt('lowpass', 380); s.connect(f); out('furnace', f, 0.16); }
  // drills: grinding noise that chugs
  { const s = src(), f = filt('bandpass', 850, 2.2), am = A.createGain(); am.gain.value = 0.6; s.connect(f); f.connect(am); lfo(5.5, 0.4, am.gain); out('drill', am, 0.12); }
  // steam engines and boilers: a hum with a piston beat
  { const m = A.createGain(); for (const [fr, ty] of [[55, 'sawtooth'], [82.5, 'triangle']]) { const o = A.createOscillator(); o.type = ty; o.frequency.value = fr; o.connect(m); o.start(); }
    const f = filt('lowpass', 260), am = A.createGain(); am.gain.value = 0.65; m.connect(f); f.connect(am); lfo(2.1, 0.35, am.gain); out('engine', am, 0.05); }
  // assemblers, labs and chemistry: a soft whir
  { const m = A.createGain(); for (const fr of [196, 293.7]) { const o = A.createOscillator(); o.type = 'triangle'; o.frequency.value = fr; lfo(0.3 + rnd() * 0.3, 3, o.frequency); o.connect(m); o.start(); }
    const f = filt('bandpass', 260, 1.5); m.connect(f); out('assembler', f, 0.035); }
  // belts: a light rattle
  { const s = src(), f = filt('bandpass', 3200, 1.2), am = A.createGain(); am.gain.value = 0.5; s.connect(f); f.connect(am); lfo(17, 0.45, am.gain); out('belt', am, 0.05); }
  // electric drills, pumps, reactors: a steady electrical drone
  { const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100; const f = filt('lowpass', 180); o.connect(f); o.start(); out('electric', f, 0.025); }
  // wind, louder from high up; water near shores
  { const s = src(), f = filt('lowpass', 500); s.connect(f); ch.windF = f; out('wind', f, 0.07); }
  { const s = src(), f = filt('bandpass', 420, 0.8), am = A.createGain(); am.gain.value = 0.7; s.connect(f); f.connect(am); lfo(0.18, 0.3, am.gain); out('water', am, 0.05); }
}

// ---------- what is on screen ----------
const KIND_CH = { furnace: 'furnace', boiler: 'engine', engine: 'engine', assembler: 'assembler', lab: 'assembler', chem: 'assembler', reactor: 'electric', pump: 'electric', mpump: 'electric', lift: 'electric', forge: 'furnace' };
let scanT = 0, tickN = 0, chirpT = 0;
function scan() {
  const P = G.planet; if (!P || !CW) return null;
  const S = 32 * cam.zoom, hw = CW / 2 / S, hh = CH / 2 / S, x0 = cam.x - hw, x1 = cam.x + hw, y0 = cam.y - hh, y1 = cam.y + hh;
  const n = { furnace: 0, drill: 0, engine: 0, assembler: 0, belt: 0, electric: 0, inserter: 0 };
  for (const e of P.ents.values()) {
    if (e.x > x1 || e.x + (e.w || 1) < x0 || e.y > y1 || e.y + (e.h || 1) < y0) continue;
    if (e.k === 'belt') { if (e.items && e.items.length) n.belt++; continue; }
    if (!e.working && e.status !== 'working') continue;
    if (e.k === 'drill') { if (BUILD[e.type].burner) n.drill++; else n.electric++, n.drill += 0.5; }
    else if (e.k === 'inserter') n.inserter++;
    else if (KIND_CH[e.k]) n[KIND_CH[e.k]]++;
  }
  // a rough look at the ground: water and trees in a coarse grid over the screen
  let water = 0, trees = 0, cells = 0;
  const step = Math.max(1, Math.floor(Math.max(hw, hh) / 8));
  for (let y = Math.floor(y0); y < y1; y += step) for (let x = Math.floor(x0); x < x1; x += step) {
    if (!P.inb(x, y)) continue; cells++; const i = P.idx(x, y);
    if (P.z === 0 && P.isWater(x, y)) water++;
    if (P.feat && P.feat[i] === 1) trees++;
  }
  return { n, water: cells ? water / cells : 0, trees: cells ? trees / cells : 0 };
}
const fill = (k, half) => 1 - Math.exp(-k / half); // a few machines are heard, many more barely louder

function setLevel(name, v) {
  const c = ch[name]; if (!c) return;
  const t = Math.max(0, Math.min(1, v)) * c.base;
  if (Math.abs(t - c.level) < 0.002) return;
  c.level = t; c.g.gain.setTargetAtTime(t, A.currentTime, 0.4);
}
function bed(dt) {
  if (!A || muted) return;
  scanT += dt; if (scanT < 0.25) return; scanT = 0;
  const s = scan(); if (!s) return;
  const quiet = ui.win ? 0.6 : 1, z = Math.max(0.25, Math.min(1.3, cam.zoom)), near = z * quiet, under = G.player.z < 0;
  setLevel('furnace', fill(s.n.furnace, 4) * near);
  setLevel('drill', fill(s.n.drill, 4) * near);
  setLevel('engine', fill(s.n.engine, 3) * near);
  setLevel('assembler', fill(s.n.assembler, 5) * near);
  setLevel('belt', fill(s.n.belt, 25) * near);
  setLevel('electric', fill(s.n.electric, 6) * near);
  const space = G.planet.plat || G.flight;
  setLevel('wind', space || under ? 0.1 : (0.35 + 0.65 * Math.max(0, (1.2 - cam.zoom) / 0.85)) * quiet);
  if (ch.windF) ch.windF.frequency.setTargetAtTime(380 + 260 * rnd(), A.currentTime, 2);
  setLevel('water', under || space ? 0 : Math.min(1, s.water * 3) * quiet);
  // inserters tick, a few times a second at most
  tickN = Math.min(6, s.n.inserter) * near;
  // birds by day, crickets by night, near trees
  chirpT -= 0.25;
  if (!under && !space && s.trees > 0.05 && chirpT <= 0) { chirpT = 1.5 + rnd() * 4; chirp(typeof skyLight === 'function' && skyLight() < 0.3, Math.min(1, s.trees * 4) * quiet); }
}
function click(t, v) {
  const o = A.createOscillator(), g = A.createGain(); o.type = 'square'; o.frequency.value = 1400 + rnd() * 500;
  g.gain.setValueAtTime(0.012 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  o.connect(g); g.connect(bedBus); o.start(t); o.stop(t + 0.05);
}
function chirp(night, v) {
  const t = A.currentTime;
  if (night) { for (let i = 0; i < 3; i++) { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = 4200 + rnd() * 300; g.gain.setValueAtTime(0, t + i * 0.09); g.gain.linearRampToValueAtTime(0.008 * v, t + i * 0.09 + 0.02); g.gain.linearRampToValueAtTime(0, t + i * 0.09 + 0.06); o.connect(g); g.connect(bedBus); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.08); } return; }
  const n = 2 + ((rnd() * 3) | 0), f0 = 2200 + rnd() * 1600;
  for (let i = 0; i < n; i++) { const o = A.createOscillator(), g = A.createGain(), s = t + i * (0.11 + rnd() * 0.06);
    o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * (1.3 + rnd() * 0.4), s + 0.07);
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.012 * v, s + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
    o.connect(g); g.connect(bedBus); o.start(s); o.stop(s + 0.12); }
}
let tickAcc = 0;
function ticks(dt) {
  if (!A || muted || !tickN) return;
  tickAcc += dt * tickN; while (tickAcc >= 1) { tickAcc -= 1; click(A.currentTime + rnd() * 0.2, 0.6 + rnd() * 0.4); }
}

// ---------- music ----------
// each age its own key and colour: a root, a scale, chord steps, a pace. Played as slow pads with a few
// melody notes through a soft echo, for a minute or two; then quiet for a minute or two.
const AGE_MUSIC = [
  { root: 146.8, scale: [0, 2, 4, 7, 9], prog: [0, 5, 3, 4], beat: 4.2, wave: 'triangle' },  // steam: D major pentatonic
  { root: 130.8, scale: [0, 2, 3, 7, 8], prog: [0, 5, 3, 6], beat: 3.8, wave: 'triangle' },  // industrial: C minor colour
  { root: 164.8, scale: [0, 2, 4, 7, 11], prog: [0, 4, 5, 3], beat: 3.4, wave: 'sine' },     // computer
  { root: 110.0, scale: [0, 2, 4, 6, 9], prog: [0, 2, 4, 5], beat: 5.0, wave: 'sine' },      // space: lydian air
  { root: 123.5, scale: [0, 3, 5, 7, 10], prog: [0, 3, 5, 2], beat: 5.4, wave: 'sine' },     // solar system
  { root: 98.0, scale: [0, 2, 5, 7, 9], prog: [0, 4, 2, 5], beat: 6.0, wave: 'sine' },       // galactic
  { root: 87.3, scale: [0, 1, 5, 7, 8], prog: [0, 3, 1, 4], beat: 6.5, wave: 'sine' },       // beyond
  { root: 73.4, scale: [0, 3, 7, 10, 14], prog: [0, 2, 1, 0], beat: 7.5, wave: 'sine' },     // heat death
];
const semis = (root, st) => root * Math.pow(2, st / 12);
let musicNext = 25, musicEnd = 0, barT = 0, bar = 0, echo = null;
function pad(f, t, dur, wave, vol) {
  const o = A.createOscillator(), g = A.createGain(), lp = A.createBiquadFilter(); o.type = wave; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 900;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(lp); lp.connect(g); g.connect(musicBus); if (echo) g.connect(echo); o.start(t); o.stop(t + dur + 0.1);
}
function music(dt) {
  if (!A || muted || !SND.music) return;
  if (!echo) { echo = A.createDelay(2); echo.delayTime.value = 0.6; const fb = A.createGain(); fb.gain.value = 0.35; const wet = A.createGain(); wet.gain.value = 0.4; echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(musicBus); }
  const now = A.currentTime;
  if (now < musicNext) return;
  if (!musicEnd) { musicEnd = now + 70 + rnd() * 60; bar = 0; barT = now; }
  if (now > musicEnd) { musicEnd = 0; musicNext = now + 60 + rnd() * 90; return; }
  if (now < barT) return;
  const M = AGE_MUSIC[Math.min(G.age || 0, AGE_MUSIC.length - 1)], deg = M.prog[bar % M.prog.length], sc = M.scale, L = M.beat * 2;
  const note = i => { const o = Math.floor(i / sc.length); return semis(M.root, sc[((i % sc.length) + sc.length) % sc.length] + 12 * o); };
  for (const k of [0, 2, 4]) pad(note(deg + k), barT, L * 1.1, M.wave, 0.03);
  pad(note(deg) / 2, barT, L * 1.1, 'sine', 0.04);
  const mel = 1 + ((rnd() * 3) | 0);
  for (let i = 0; i < mel; i++) if (rnd() < 0.8) pad(note(deg + 5 + ((rnd() * 5) | 0)), barT + (i + rnd() * 0.5) * M.beat * 0.66, M.beat * 0.9, 'sine', 0.022);
  bar++; barT += L;
}

// ---------- life cycle ----------
function wake() { try { K.audio(); if (!master) build(A || K.audio()); if (A.state === 'suspended') A.resume(); } catch (e) {} }
document.addEventListener('pointerdown', wake, { capture: true });
document.addEventListener('keydown', wake, { capture: true });
document.addEventListener('visibilitychange', () => { if (!A) return; if (document.hidden) A.suspend(); else A.resume(); });
PLUG.frame.push(dt => { bed(dt); ticks(dt); music(dt); });
// the demos run outside ui.started: keep the bed going there too
let lastT = performance.now();
(function demoLoop(now) { const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; if (ui.demo && !ui.started) { bed(dt); ticks(dt); } requestAnimationFrame(demoLoop); })(lastT);

// ---------- the Sound window (Menu) ----------
PLUG.menu.push(() => '<button class="btn" data-act="sound">Sound</button>');
PLUG.wins.sound = () => {
  const row = (k, label) => `<button class="btn${SND[k] ? ' primary' : ''}" data-act="snd:${k}" aria-pressed="${SND[k]}">${label}: ${SND[k] ? 'on' : 'off'}</button>`;
  return { title: 'Sound', html: `<div class="confirm">${row('bed', 'Factory sounds')}${row('music', 'Music')}${row('sfx', 'Clicks and chimes')}</div>
    <label style="display:flex;gap:10px;align-items:center;margin-top:12px">Volume <input id="sndVol" type="range" min="0" max="1" step="0.05" value="${SND.vol}" style="flex:1;min-width:0"></label>
    <p style="color:var(--mute);font-size:13px;margin:10px 0 0">Machines on screen are heard, louder the more of them run and the closer you are. Music comes and goes.</p>` };
};
PLUG.acts.push(a => {
  if (a === 'sound') { K.openWin('sound'); return true; }
  if (!a.startsWith('snd:')) return false;
  const k = a.slice(4); SND[k] = !SND[k]; saveSnd(); wake();
  if (bedBus) bedBus.gain.setTargetAtTime(SND.bed ? 1 : 0, A.currentTime, 0.2);
  if (musicBus) musicBus.gain.setTargetAtTime(SND.music ? 0.55 : 0, A.currentTime, 0.4);
  K.renderWin(true); return true;
});
document.addEventListener('input', ev => { if (ev.target && ev.target.id === 'sndVol') { SND.vol = +ev.target.value; saveSnd(); if (master) master.gain.setTargetAtTime(muted ? 0 : SND.vol, A.currentTime, 0.05); } });
K.sound = SND; K.soundLevels = () => Object.fromEntries(Object.entries(ch).filter(([, c]) => c.g).map(([k, c]) => [k, +c.level.toFixed(3)]));
}
