// ============================================================
// Sound: the clicks and chimes, the factory's sound bed, and music.
//
// Every sound is synthesized here; there are no audio files.
//
// Clicks and chimes (PLUG.play, called by ui.js sfx): a placed building
// lands with a thunk, and a run of them (dragging a belt) ratchets up in
// pitch. Mining knocks on wood, cracks stone and clinks on ore. Hand
// crafts pluck a note that climbs while a batch comes out. Research,
// milestones and new ages ring bells through a soft room, and the
// factory ducks under them.
//
// The bed: each kind of working machine on screen feeds one loop
// (furnace roar and crackle, drill chug, engine hum, assembler whir,
// electric drone), weighted by how close each machine is to the middle
// of the screen and panned to where they stand. Machines also clunk
// when they finish a job, and belts rattle with small grains of sound,
// so a busy factory has a beat rather than a hiss. Wind, water and
// birds (crickets at night) sit under it. Music is a calm generated
// piece per age that comes and goes.
//
// Everything runs through a compressor and a limiter, so a big moment
// never clips, and a high-pass, so phone speakers aren't asked for bass
// they can't play. Low parts carry upper harmonics for the same reason.
//
// Nothing here draws from the game's dice (Math.random is seeded in a
// benchmark run): the sound has its own generator, and it only reads the
// game. Off under automation (navigator.webdriver) unless #sound is in
// the address. Loaded after ui.js, which owns the audio context.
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
const vary = (f, p) => f * (1 + (rnd() * 2 - 1) * p);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const MUSIC_GAIN = 0.4, BED_GAIN = 0.6;
let A = null, master = null, sfxBus = null, bedBus = null, musicBus = null, duckG = null, verb = null, noise = null;
const ch = {}; // name -> { g: gain node, p: panner, base, level }
PLUG.out = ac => { if (!master) build(ac); return sfxBus; };
PLUG.sfxOff = () => muted || !SND.sfx;

function build(ac) {
  A = ac;
  // master -> high-pass -> compressor -> limiter -> speakers
  const hp = A.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38; hp.Q.value = 0.7;
  const comp = A.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.25;
  const lim = A.createDynamicsCompressor(); lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
  master = A.createGain(); master.gain.value = muted ? 0 : SND.vol; master.connect(hp); hp.connect(comp); comp.connect(lim); lim.connect(A.destination);
  sfxBus = A.createGain(); sfxBus.connect(master);
  // the bed and the music go through one duck, which dips under the big moments
  duckG = A.createGain(); duckG.connect(master);
  // the bed keeps out of the deep bass: it would only muddy the clicks, and phones can't play it
  const bedHp = A.createBiquadFilter(); bedHp.type = 'highpass'; bedHp.frequency.value = 85; bedHp.connect(duckG);
  bedBus = A.createGain(); bedBus.gain.value = SND.bed ? BED_GAIN : 0; bedBus.connect(bedHp);
  musicBus = A.createGain(); musicBus.gain.value = SND.music ? MUSIC_GAIN : 0; musicBus.connect(duckG);
  // a small room: two seconds of decaying stereo noise
  verb = A.createConvolver(); { const n = Math.floor(A.sampleRate * 2.2), ir = A.createBuffer(2, n, A.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) { const t = i / A.sampleRate; d[i] = (rnd() * 2 - 1) * Math.exp(-t * 3.2) * (t < 0.01 ? t / 0.01 : 1); } }
    verb.buffer = ir; }
  const wet = A.createGain(); wet.gain.value = 0.5; verb.connect(wet); wet.connect(master);
  // two seconds of noise for everything that hisses, roars or rattles
  noise = A.createBuffer(1, A.sampleRate * 2, A.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  const src = () => { const s = A.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, rnd() * 1.9); return s; };
  const filt = (type, f, q = 0.7) => { const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const lfo = (rate, depth, target, type = 'sine') => { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return o; };
  const osc = (type, f, to) => { const o = A.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
  const out = (name, node, base) => { const g = A.createGain(); g.gain.value = 0; const p = A.createStereoPanner(); node.connect(g); g.connect(p); p.connect(bedBus); ch[name] = { g, p, base, level: 0, pan: 0 }; return g; };
  // furnaces: a low roar with some body a phone can play
  { const s = src(), f = filt('lowpass', 520), b = filt('bandpass', 320, 0.9), m = A.createGain(), lo = A.createGain(); lo.gain.value = 0.5; s.connect(f); s.connect(b); f.connect(lo); lo.connect(m); b.connect(m); lfo(0.4, 120, f.frequency); out('furnace', m, 0.22); }
  // drills: grinding noise that chugs, over a low knock
  { const s = src(), f = filt('bandpass', 900, 2), am = A.createGain(); am.gain.value = 0.55; s.connect(f); f.connect(am); lfo(5.5, 0.45, am.gain, 'square');
    const k = A.createGain(); k.gain.value = 0.3; const ko = filt('lowpass', 520); osc('triangle', 170, ko); ko.connect(k); lfo(5.5, 0.5, k.gain, 'square');
    const m = A.createGain(); am.connect(m); k.connect(m); out('drill', m, 0.2); }
  // steam engines and boilers: a hum with a piston beat; its harmonics reach phone speakers
  { const m = A.createGain(); osc('sawtooth', 55, m); osc('triangle', 82.5, m); const h = A.createGain(); h.gain.value = 0.35; osc('square', 165, h); h.connect(m);
    const f = filt('lowpass', 520), am = A.createGain(); am.gain.value = 0.6; m.connect(f); f.connect(am); lfo(2.1, 0.4, am.gain); out('engine', am, 0.12); }
  // assemblers, labs and chemistry: a soft whir
  { const m = A.createGain(); for (const fr of [196, 293.7, 392]) { const o = A.createOscillator(); o.type = 'triangle'; o.frequency.value = fr; lfo(0.3 + rnd() * 0.3, 3, o.frequency); o.connect(m); o.start(); }
    const f = filt('bandpass', 330, 1.2); m.connect(f); out('assembler', f, 0.09); }
  // belts: a low running rumble under the grains (the grains are played one by one in bed())
  { const s = src(), f = filt('bandpass', 380, 1.4); s.connect(f); out('belt', f, 0.07); }
  // electric drills, pumps, reactors: a steady electrical drone, 100 Hz and its overtones
  { const m = A.createGain(); osc('sawtooth', 100, m); const f = filt('lowpass', 650), bp = filt('peaking', 300, 2); bp.gain.value = 6; m.connect(f); f.connect(bp); out('electric', bp, 0.05); }
  // wind, louder from high up; water near shores
  { const s = src(), f = filt('lowpass', 500); s.connect(f); ch.windF = f; out('wind', f, 0.1); }
  { const s = src(), f = filt('bandpass', 520, 0.8), am = A.createGain(); am.gain.value = 0.7; s.connect(f); f.connect(am); lfo(0.18, 0.3, am.gain); out('water', am, 0.09); }
}

// ---------- small voices ----------
// a cap on voices playing at once, so a huge factory on a slow phone never stacks hundreds of nodes
let live = 0; const MAX_LIVE = 40;
const room = () => live < MAX_LIVE;
function track(node, end) { live++; node.onended = () => { live--; }; node.stop(end); }
function route(g, pan, bus, rev) {
  let n = g; if (pan) { const p = A.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); n = p; }
  n.connect(bus || sfxBus); if (rev) { const s = A.createGain(); s.gain.value = rev; n.connect(s); s.connect(verb); }
}
// a tone with a fast attack and an exponential fall; f2 glides the pitch
function tone(f, t, dur, { type = 'sine', vol = 0.2, f2 = 0, att = 0.004, pan = 0, bus, rev = 0 } = {}) {
  if (!room()) return; const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); route(g, pan, bus, rev); o.start(t); track(o, t + dur + 0.02);
}
// a burst of filtered noise
function burst(t, dur, { f = 1500, q = 1, type = 'bandpass', vol = 0.2, f2 = 0, att = 0.002, pan = 0, bus, rev = 0 } = {}) {
  if (!room()) return; const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = noise; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b); b.connect(g); route(g, pan, bus, rev); s.start(t, rnd() * 1.5); track(s, t + dur + 0.02);
}
// a struck bell: a few partials, the high ones dying first
function bell(f, t, dur, vol, { pan = 0, rev = 0.3, bus, metal = false } = {}) {
  const parts = metal ? [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]] : [[1, 1], [2, 0.35], [3, 0.18], [4.2, 0.08]];
  for (const [m, v] of parts) tone(f * m, t, dur / Math.sqrt(m), { vol: vol * v, att: 0.003, pan, rev, bus });
}
// a swell: a chord that fades in and out through a filter that opens
function swell(freqs, t, dur, vol, { type = 'sawtooth', from = 300, to = 2200, rev = 0.5 } = {}) {
  const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(from, t); lp.frequency.exponentialRampToValueAtTime(to, t + dur * 0.55); lp.frequency.exponentialRampToValueAtTime(from, t + dur);
  const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  lp.connect(g); route(g, 0, sfxBus, rev);
  for (const f of freqs) for (const dt of [-4, 4]) { const o = A.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = dt; o.connect(lp); o.start(t); track(o, t + dur + 0.05); }
}
// the bed and music dip for a moment, so a milestone or a new age rings clear
function duck(db, secs) {
  if (!duckG) return; const t = A.currentTime, g = Math.pow(10, -db / 20);
  duckG.gain.cancelScheduledValues(t); duckG.gain.setTargetAtTime(g, t, 0.05); duckG.gain.setTargetAtTime(1, t + secs, 0.6);
}
const st = semis => Math.pow(2, semis / 12);

// ---------- clicks and chimes ----------
let placeRun = 0, placeAt = -1, madeRun = 0, madeAt = -1;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
const ORE_CLINK = { 'iron-ore': 2300, 'copper-ore': 1900, 'tin-ore': 2600, 'uranium-ore': 1500, 'gold-ore': 2900 };
const SOUNDS = {
  // a building lands: a low thunk with a knock on top; a quick run of them climbs a little
  place(t) {
    placeRun = t - placeAt < 0.35 ? Math.min(placeRun + 1, 10) : 0; placeAt = t;
    const p = st(placeRun * 0.7) * vary(1, 0.03), v = placeRun ? 0.75 : 1;
    tone(200 * p, t, 0.11, { f2: 85 * p, vol: 0.45 * v });
    tone(400 * p, t, 0.06, { type: 'triangle', f2: 220 * p, vol: 0.22 * v });
    burst(t, 0.035, { f: 2100 * p, q: 1.4, vol: 0.32 * v });
    burst(t + 0.004, 0.08, { f: 700, type: 'lowpass', vol: 0.18 * v });
  },
  // a ratchet: two quick clicks
  rotate(t) {
    burst(t, 0.012, { f: 3200, q: 5, vol: 0.4 }); tone(950, t, 0.03, { type: 'triangle', vol: 0.08 });
    burst(t + 0.05, 0.014, { f: 3900, q: 5, vol: 0.35 }); tone(1180, t + 0.05, 0.035, { type: 'triangle', vol: 0.08 });
  },
  // into the pockets: a soft pop that rises
  pick(t) {
    tone(330, t, 0.09, { type: 'triangle', f2: 720, vol: 0.22 });
    burst(t, 0.02, { f: 4200, q: 1, type: 'highpass', vol: 0.06 });
  },
  // a pick on wood, stone or ore
  mine(t, item) {
    const p = vary(1, 0.06);
    if (item === 'wood') { tone(190 * p, t, 0.09, { type: 'triangle', f2: 120 * p, vol: 0.28 }); burst(t, 0.05, { f: 800 * p, q: 2, vol: 0.25 }); return; }
    burst(t, 0.03, { f: 1700 * p, q: 1.2, vol: 0.3 }); burst(t + 0.002, 0.09, { f: 500, type: 'lowpass', vol: 0.12 });
    tone(160 * p, t, 0.07, { f2: 90, vol: 0.18 });
    const cl = ORE_CLINK[item]; if (cl) bell(cl * p, t + 0.005, 0.25, 0.07, { metal: true, rev: 0.12 });
    else if (item === 'coal') burst(t + 0.01, 0.06, { f: 1100 * p, q: 3, vol: 0.12 });
  },
  // a click for a button that starts something
  craft(t) { tone(1250, t, 0.035, { vol: 0.13 }); tone(1870, t + 0.008, 0.025, { vol: 0.07 }); burst(t, 0.008, { f: 5000, q: 2, vol: 0.06 }); },
  // a hand craft comes out: a pluck that climbs while a batch keeps coming
  made(t) {
    madeRun = t - madeAt < 2.5 ? (madeRun + 1) % PENTA.length : 0; madeAt = t;
    const f = 523 * st(PENTA[madeRun]);
    tone(f, t, 0.22, { type: 'triangle', vol: 0.2, rev: 0.12 }); tone(f * 2, t, 0.1, { vol: 0.06 });
    burst(t, 0.015, { f: 3000, q: 2, vol: 0.06 });
  },
  // no: two soft low knocks, not a buzzer
  deny(t) { tone(240, t, 0.08, { type: 'triangle', vol: 0.3 }); tone(196, t + 0.09, 0.12, { type: 'triangle', vol: 0.3 }); burst(t, 0.03, { f: 600, q: 1, vol: 0.1 }); },
  // research done: four bells
  research(t) { duck(4, 1.2); [784, 1047, 1319, 1568].forEach((f, i) => bell(f, t + i * 0.09, i === 3 ? 1.4 : 0.6, 0.16, { rev: 0.35 })); },
  // a smaller milestone in a demo, a contact, a ruin opened
  goal(t) { duck(4, 1.2); [659, 784, 988].forEach((f, i) => bell(f, t + i * 0.1, i === 2 ? 1.1 : 0.5, 0.17, { rev: 0.35 })); tone(165, t, 0.9, { type: 'triangle', vol: 0.1, rev: 0.2 }); },
  // a milestone: bells up a major chord over a warm swell
  win(t) {
    duck(7, 2);
    [523, 659, 784, 1047].forEach((f, i) => bell(f, t + i * 0.11, i === 3 ? 1.8 : 0.7, 0.18, { rev: 0.4 }));
    swell([131, 196, 262, 330], t, 2.2, 0.06, { type: 'triangle', from: 400, to: 1800 });
    tone(65.4, t, 1.6, { vol: 0.08, att: 0.02 }); tone(130.8, t, 1.2, { type: 'triangle', vol: 0.1, att: 0.02 });
  },
  // a new age: a low boom, a big opening swell, then bells
  age(t) {
    duck(10, 4);
    tone(70, t, 2.2, { f2: 38, vol: 0.13, att: 0.01 }); burst(t, 1.6, { f: 1400, type: 'lowpass', f2: 160, vol: 0.3, att: 0.01, rev: 0.4 });
    swell([98, 147, 196, 247, 294], t + 0.1, 4, 0.09, { from: 250, to: 3000, rev: 0.6 });
    [392, 494, 587, 784, 988, 1175].forEach((f, i) => bell(f, t + 0.7 + i * 0.16, i === 5 ? 2.5 : 1, 0.15, { rev: 0.5 }));
  },
  // a rocket: a roar that builds, with crackle; mid frequencies so a phone carries it
  launch(t) {
    duck(5, 3);
    burst(t, 3.6, { f: 220, type: 'lowpass', f2: 1400, q: 0.8, vol: 0.4, att: 0.5, rev: 0.3 });
    burst(t + 0.3, 3, { f: 1800, q: 0.7, vol: 0.12, att: 0.6, f2: 900 });
    tone(55, t, 3.2, { type: 'sawtooth', vol: 0.07, att: 0.4 });
    for (let i = 0; i < 22; i++) burst(t + 0.5 + rnd() * 2.6, 0.02, { f: 2500 + rnd() * 2500, q: 2, vol: 0.12, pan: rnd() * 1.2 - 0.6 });
  },
  // overdrive: the works spin up, a rising whine over a thump
  overdrive(t) {
    duck(5, 1.5);
    tone(60, t, 0.5, { f2: 38, vol: 0.2 }); burst(t, 1.2, { f: 300, type: 'lowpass', f2: 3200, vol: 0.3, att: 0.5, rev: 0.3 });
    tone(110, t, 1.3, { type: 'sawtooth', f2: 660, vol: 0.07, att: 0.2 }); [523, 784, 1047].forEach((f, i) => bell(f, t + 0.8 + i * 0.07, 0.9, 0.13, { rev: 0.3 }));
  },
  // a mine groans: a slow creak of wood under load
  creak(t) {
    for (const [d, f] of [[0, 1], [0.55, 0.8]]) { if (!room()) return; const o = A.createOscillator(), b = A.createBiquadFilter(), g = A.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(70 * f, t + d); for (let i = 1; i < 8; i++) o.frequency.linearRampToValueAtTime((70 + rnd() * 40) * f, t + d + i * 0.07);
      b.type = 'bandpass'; b.frequency.value = 700 * f; b.Q.value = 5; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.35, t + d + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.55);
      o.connect(b); b.connect(g); route(g, 0, sfxBus, 0.3); o.start(t + d); track(o, t + d + 0.6); }
  },
  // rock falls: a rumble and a clatter of stones
  cavein(t) {
    duck(6, 2);
    burst(t, 1.8, { f: 700, type: 'lowpass', f2: 150, vol: 0.5, att: 0.02, rev: 0.3 }); tone(48, t, 1.4, { f2: 32, vol: 0.15 });
    for (let i = 0; i < 16; i++) { const d = rnd() * 1.4; burst(t + d, 0.04 + rnd() * 0.05, { f: 700 + rnd() * 2000, q: 2, vol: 0.25 * (1 - d / 1.6), pan: rnd() * 1.4 - 0.7 }); }
  },
  // lightning: a crack, then thunder rolling away
  thunder(t) {
    duck(6, 2.5);
    burst(t, 0.12, { f: 2500, type: 'highpass', vol: 0.5 }); burst(t + 0.02, 0.3, { f: 1200, q: 0.6, vol: 0.35 });
    burst(t + 0.08, 2.6, { f: 600, type: 'lowpass', f2: 90, vol: 0.45, att: 0.08, rev: 0.5 }); tone(45, t + 0.1, 2, { f2: 30, vol: 0.12, att: 0.1 });
  },
};
PLUG.play = (kind, arg) => {
  if (!A || muted || !SND.sfx) return; const f = SOUNDS[kind]; if (!f) return;
  try { f(A.currentTime + 0.005, arg); } catch (e) { /* audio is optional */ }
};

// ---------- what is on screen ----------
const KIND_CH = { furnace: 'furnace', boiler: 'engine', engine: 'engine', assembler: 'assembler', lab: 'assembler', chem: 'assembler', reactor: 'electric', pump: 'electric', mpump: 'electric', lift: 'electric', forge: 'furnace' };
// what a finished job sounds like, by kind of machine
const CYCLE = { assembler: 'clunk', chem: 'clunk', furnace: 'clink', forge: 'clink', drill: 'drop', lab: 'blip' };
const lastProg = new WeakMap();
let scanT = 0, tickN = 0, chirpT = 0, tickPan = [], grainRate = 0, grainPan = 0, crackle = 0, cracklePan = 0;
function scan() {
  const P = G.planet; if (!P || !CW) return null;
  const S = 32 * cam.zoom, hw = CW / 2 / S, hh = CH / 2 / S, m = 0.15, x0 = cam.x - hw * (1 + m), x1 = cam.x + hw * (1 + m), y0 = cam.y - hh * (1 + m), y1 = cam.y + hh * (1 + m);
  const R = Math.hypot(hw, hh);
  const n = { furnace: 0, drill: 0, engine: 0, assembler: 0, belt: 0, electric: 0 }, px = { ...n }, ins = [], jobs = [];
  // a machine at the middle of the screen counts 1, one at a corner about a third
  const near = (cx, cy) => 1 / (1 + Math.pow(Math.hypot(cx - cam.x, cy - cam.y) / (0.55 * R), 2));
  const add = (k, w, cx) => { n[k] += w; px[k] += w * clamp((cx - cam.x) / hw, -1, 1); };
  for (const e of P.ents.values()) {
    if (e.x > x1 || e.x + (e.w || 1) < x0 || e.y > y1 || e.y + (e.h || 1) < y0) continue;
    const cx = e.x + (e.w || 1) / 2, cy = e.y + (e.h || 1) / 2;
    if (e.k === 'belt') { if (e.items && e.items.length) add('belt', near(cx, cy), cx); continue; }
    // a job finished since the last look: its progress fell back
    if (CYCLE[e.k] && typeof e.prog === 'number') { const was = lastProg.get(e); lastProg.set(e, e.prog); if (was !== undefined && e.prog < was - 0.2) jobs.push({ s: CYCLE[e.k], w: near(cx, cy), pan: clamp((cx - cam.x) / hw, -1, 1) }); }
    if (!e.working && e.status !== 'working') continue;
    const w = near(cx, cy);
    if (e.k === 'drill') { if (BUILD[e.type].burner) add('drill', w, cx); else { add('electric', w, cx); add('drill', w * 0.5, cx); } }
    else if (e.k === 'inserter') ins.push(clamp((cx - cam.x) / hw, -1, 1));
    else if (KIND_CH[e.k]) add(KIND_CH[e.k], w, cx);
  }
  const pan = {}; for (const k in n) pan[k] = n[k] ? px[k] / n[k] * 0.75 : 0;
  // a rough look at the ground: water and trees in a coarse grid over the screen
  let water = 0, trees = 0, cells = 0;
  const step = Math.max(1, Math.floor(Math.max(hw, hh) / 8));
  for (let y = Math.floor(cam.y - hh); y < cam.y + hh; y += step) for (let x = Math.floor(cam.x - hw); x < cam.x + hw; x += step) {
    if (!P.inb(x, y)) continue; cells++; const i = P.idx(x, y);
    if (P.z === 0 && P.isWater(x, y)) water++;
    if (P.feat && P.feat[i] === 1) trees++;
  }
  return { n, pan, ins, jobs, water: cells ? water / cells : 0, trees: cells ? trees / cells : 0 };
}
const fill = (k, half) => 1 - Math.exp(-k / half); // a few machines are heard, many more barely louder

function setLevel(name, v, pan) {
  const c = ch[name]; if (!c) return;
  const t = clamp(v, 0, 1) * c.base;
  if (pan !== undefined && Math.abs(pan - c.pan) > 0.03) { c.pan = pan; c.p.pan.setTargetAtTime(pan, A.currentTime, 0.3); }
  if (Math.abs(t - c.level) < 0.002) return;
  c.level = t; c.g.gain.setTargetAtTime(t, A.currentTime, 0.4);
}
// how close the camera is: zoomed out, everything is further away
const nearZoom = () => clamp(cam.zoom, 0.25, 1.3);
function bed(dt) {
  if (!A || muted) return;
  scanT += dt; if (scanT < 0.25) return; scanT = 0;
  const s = scan(); if (!s) return;
  const quiet = ui.win ? 0.6 : 1, near = nearZoom() * quiet, under = G.player.z < 0, N = s.n, Pn = s.pan;
  setLevel('furnace', fill(N.furnace, 3) * near, Pn.furnace);
  setLevel('drill', fill(N.drill, 3) * near, Pn.drill);
  setLevel('engine', fill(N.engine, 2.5) * near, Pn.engine);
  setLevel('assembler', fill(N.assembler, 4) * near, Pn.assembler);
  setLevel('belt', fill(N.belt, 12) * near, Pn.belt);
  setLevel('electric', fill(N.electric, 5) * near, Pn.electric);
  const space = G.planet.plat || G.flight;
  setLevel('wind', space || under ? 0.1 : (0.35 + 0.65 * Math.max(0, (1.2 - cam.zoom) / 0.85)) * quiet);
  if (ch.windF) ch.windF.frequency.setTargetAtTime(380 + 260 * rnd(), A.currentTime, 2);
  setLevel('water', under || space ? 0 : Math.min(1, s.water * 3) * quiet);
  // belts rattle in grains, furnaces crackle, inserters tick: a few a second, where they stand
  grainRate = SND.bed ? fill(N.belt, 10) * 22 * near : 0; grainPan = Pn.belt;
  crackle = SND.bed ? fill(N.furnace, 3) * 7 * near : 0; cracklePan = Pn.furnace;
  tickPan = s.ins; tickN = SND.bed ? Math.min(6, s.ins.length) * near : 0;
  // finished jobs: the nearest few clunk, softer the more there are
  if (SND.bed && s.jobs.length) {
    s.jobs.sort((a, b) => b.w - a.w); const k = Math.min(4, s.jobs.length), v = near / Math.sqrt(Math.max(1, s.jobs.length / 2));
    for (let i = 0; i < k; i++) job(s.jobs[i], A.currentTime + rnd() * 0.24, v * s.jobs[i].w);
  }
  // birds by day, crickets by night, near trees
  chirpT -= 0.25;
  if (!under && !space && s.trees > 0.05 && chirpT <= 0) { chirpT = 1.5 + rnd() * 4; chirp(typeof skyLight === 'function' && skyLight() < 0.3, Math.min(1, s.trees * 4) * quiet); }
}
function job(j, t, v) {
  if (v < 0.05) return; const o = { pan: j.pan * 0.75, bus: bedBus };
  if (j.s === 'clunk') { tone(vary(140, 0.05), t, 0.09, { f2: 80, vol: 0.22 * v, ...o }); burst(t, 0.025, { f: 1600, q: 2, vol: 0.12 * v, ...o }); }
  else if (j.s === 'clink') bell(vary(2100, 0.08), t, 0.18, 0.05 * v, { metal: true, rev: 0, ...o });
  else if (j.s === 'drop') { burst(t, 0.05, { f: vary(900, 0.1), q: 1.5, vol: 0.16 * v, ...o }); tone(vary(110, 0.08), t, 0.06, { f2: 70, vol: 0.12 * v, ...o }); }
  else if (j.s === 'blip') tone(vary(1568, 0.02), t, 0.08, { vol: 0.05 * v, ...o });
}
function chirp(night, v) {
  const t = A.currentTime, o = { bus: bedBus, pan: rnd() * 1.2 - 0.6 };
  if (night) { for (let i = 0; i < 3; i++) tone(4200 + rnd() * 300, t + i * 0.09, 0.06, { vol: 0.02 * v, att: 0.02, ...o }); return; }
  const n = 2 + ((rnd() * 3) | 0), f0 = 2200 + rnd() * 1600;
  for (let i = 0; i < n; i++) { const s = t + i * (0.11 + rnd() * 0.06); tone(f0, s, 0.09, { f2: f0 * (1.3 + rnd() * 0.4), vol: 0.03 * v, att: 0.015, ...o }); }
}
let tickAcc = 0, grainAcc = 0, crackAcc = 0;
function ticks(dt) {
  if (!A || muted) return;
  const t = A.currentTime;
  // inserters: a small two-part click as the arm swings
  tickAcc += dt * tickN; while (tickAcc >= 1) { tickAcc -= 1; const s = t + rnd() * 0.2, pan = (tickPan[(rnd() * tickPan.length) | 0] || 0) * 0.75, v = 0.6 + rnd() * 0.4;
    burst(s, 0.01, { f: 2600 + rnd() * 600, q: 4, vol: 0.12 * v, pan, bus: bedBus }); burst(s + 0.03, 0.008, { f: 1900, q: 4, vol: 0.07 * v, pan, bus: bedBus }); }
  grainAcc += dt * grainRate; while (grainAcc >= 1) { grainAcc -= 1; burst(t + rnd() * 0.1, 0.006 + rnd() * 0.008, { f: 1400 + rnd() * 2400, q: 3, vol: 0.05 + rnd() * 0.05, pan: clamp(grainPan + rnd() * 0.6 - 0.3, -1, 1), bus: bedBus }); }
  crackAcc += dt * crackle; while (crackAcc >= 1) { crackAcc -= 1; burst(t + rnd() * 0.1, 0.004 + rnd() * 0.006, { f: 2500 + rnd() * 3000, q: 1.5, vol: 0.05 + rnd() * 0.1, pan: clamp(cracklePan + rnd() * 0.5 - 0.25, -1, 1), bus: bedBus }); }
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
const semis = (root, s) => root * Math.pow(2, s / 12);
let musicNext = 25, musicEnd = 0, barT = 0, bar = 0, echo = null;
function pad(f, t, dur, wave, vol) {
  const o = A.createOscillator(), g = A.createGain(), lp = A.createBiquadFilter(); o.type = wave; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 1100;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(lp); lp.connect(g); g.connect(musicBus); if (echo) g.connect(echo); o.start(t); o.stop(t + dur + 0.1);
}
function music() {
  if (!A || muted || !SND.music) return;
  if (!echo) { echo = A.createDelay(2); echo.delayTime.value = 0.6; const fb = A.createGain(); fb.gain.value = 0.35; const wet = A.createGain(); wet.gain.value = 0.4; echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(musicBus); const sv = A.createGain(); sv.gain.value = 0.25; wet.connect(sv); sv.connect(verb); }
  const now = A.currentTime;
  if (now < musicNext) return;
  if (!musicEnd) { musicEnd = now + 70 + rnd() * 60; bar = 0; barT = now; }
  if (now > musicEnd) { musicEnd = 0; musicNext = now + 60 + rnd() * 90; return; }
  if (now < barT) return;
  const M = AGE_MUSIC[Math.min(G.age || 0, AGE_MUSIC.length - 1)], deg = M.prog[bar % M.prog.length], sc = M.scale, L = M.beat * 2;
  const note = i => { const o = Math.floor(i / sc.length); return semis(M.root, sc[((i % sc.length) + sc.length) % sc.length] + 12 * o); };
  for (const k of [0, 2, 4]) pad(note(deg + k), barT, L * 1.1, M.wave, 0.045);
  pad(note(deg) / 2, barT, L * 1.1, 'sine', 0.05);
  const mel = 1 + ((rnd() * 3) | 0);
  for (let i = 0; i < mel; i++) if (rnd() < 0.8) pad(note(deg + 5 + ((rnd() * 5) | 0)), barT + (i + rnd() * 0.5) * M.beat * 0.66, M.beat * 0.9, 'sine', 0.035);
  bar++; barT += L;
}

// ---------- life cycle ----------
// Phones only let sound start inside a touch: resume on every kind of first touch or key, and play one silent
// sample, which is what unlocks Safari. A phone call or another app can stop the context ("interrupted"): the
// next touch starts it again.
let unlocked = false;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function wake() {
  try {
    if (muted) return; const ac = K.audio(); if (!master) build(ac);
    if (A.state !== 'running') A.resume();
    if (!unlocked) { unlocked = true; const b = A.createBuffer(1, 1, A.sampleRate), s = A.createBufferSource(); s.buffer = b; s.connect(A.destination); s.start(0); }
  } catch (e) {}
}
for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click']) document.addEventListener(ev, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!A) return; if (document.hidden) A.suspend(); else A.resume(); });
PLUG.frame.push(dt => { bed(dt); ticks(dt); music(dt); });
// the demos run outside ui.started: keep the bed going there too
let lastT = performance.now();
(function demoLoop(now) { const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; if (ui.demo && !ui.started) { bed(dt); ticks(dt); } requestAnimationFrame(demoLoop); })(lastT);

// ---------- the Sound window (Menu) ----------
PLUG.menu.push(() => '<button class="btn" data-act="sound">Sound</button>');
PLUG.wins.sound = () => {
  const row = (k, label) => `<button class="btn${SND[k] ? ' primary' : ''}" data-act="snd:${k}" aria-pressed="${SND[k]}">${label}: ${SND[k] ? 'on' : 'off'}</button>`;
  return { title: 'Sound', html: `<div class="confirm">${row('bed', 'Machines')}${row('music', 'Music')}${row('sfx', 'Clicks and chimes')}</div>
    <label style="display:flex;gap:10px;align-items:center;margin-top:12px">Volume <input id="sndVol" type="range" min="0" max="1" step="0.05" value="${SND.vol}" style="flex:1;min-width:0"></label>
    <p style="color:var(--mute);font-size:13px;margin:10px 0 0">You hear the machines on screen.${IOS ? ' The silent switch mutes the game.' : ''}</p>` };
};
PLUG.acts.push(a => {
  if (a === 'sound') { K.openWin('sound'); return true; }
  if (!a.startsWith('snd:')) return false;
  const k = a.slice(4); SND[k] = !SND[k]; saveSnd(); wake();
  if (bedBus) bedBus.gain.setTargetAtTime(SND.bed ? BED_GAIN : 0, A.currentTime, 0.2);
  if (musicBus) musicBus.gain.setTargetAtTime(SND.music ? MUSIC_GAIN : 0, A.currentTime, 0.4);
  if (k === 'sfx' && SND.sfx) PLUG.play('place');
  K.renderWin(true); return true;
});
let volAt = 0;
document.addEventListener('input', ev => {
  if (!ev.target || ev.target.id !== 'sndVol') return;
  SND.vol = +ev.target.value; saveSnd(); if (master) master.gain.setTargetAtTime(muted ? 0 : SND.vol, A.currentTime, 0.05);
  // a click at the new volume, now and then while the slider moves
  const now = performance.now(); if (now - volAt > 150) { volAt = now; PLUG.play('craft'); }
});
K.sound = SND; K.soundLevels = () => Object.fromEntries(Object.entries(ch).filter(([, c]) => c.g).map(([k, c]) => [k, +c.level.toFixed(3)]));
}
