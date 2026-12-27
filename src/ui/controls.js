// ============================================================
// Controls: one panel listing what each input does, for the input in use.
//
// The panel follows the last input touched: keyboard and mouse, touch, or a
// controller (Xbox or PlayStation names, read from the pad's id). It switches
// while open; picking a tab by hand keeps that tab until the panel closes.
// Opened with H (or ?), the "?" button by the menu, Controls in the Menu, or
// R3 (right stick click) on a controller.
//
// Every line here must match the real bindings: ui.js (keydown, primaryDown,
// secondaryDown, the touch handlers, pollPad) and space.js (the maps).
// People-facing only: it reads the input and changes no rules. Loaded after ui.js.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, PLUG = K.PLUG, ui = K.ui, $ = id => document.getElementById(id);

// ---------- which input is in use ----------
const ctl = { mode: 'keys', pad: 'xbox', pick: null, shown: null, prev: [] };
// a PlayStation pad can call itself just "Wireless Controller"; an Xbox one says "Xbox Wireless Controller"
const PS_ID = /054c|playstation|dualshock|dualsense|^wireless controller/i;
const setMode = m => { ctl.mode = m; };
window.addEventListener('keydown', e => { if (!e.repeat) setMode('keys'); }, true);
window.addEventListener('pointerdown', e => e.isTrusted && setMode(e.pointerType === 'touch' ? 'touch' : 'keys'), true);
window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) setMode('keys'); }, true);
window.addEventListener('touchstart', () => setMode('touch'), { capture: true, passive: true });
if (window.matchMedia && matchMedia('(pointer: coarse)').matches) ctl.mode = 'touch';

function pollPad() {
  const gps = navigator.getGamepads ? [...navigator.getGamepads()] : [], gp = gps.find(g => g && g.connected);
  if (!gp) { ctl.prev = []; ctl.seen = false; if (ctl.mode === 'pad') setMode('keys'); return; }
  ctl.pad = PS_ID.test(gp.id) ? 'ps' : 'xbox';
  const down = gp.buttons.map(b => b.pressed);
  if (!ctl.seen) { ctl.seen = true; setMode('pad'); } // browsers show a controller once a button on it is pressed
  if (down.some(Boolean) || gp.axes.some(v => Math.abs(v) > 0.3)) setMode('pad');
  const hit = i => down[i] && !ctl.prev[i];
  if (ui.started) {
    if (hit(11)) toggle(); // R3: the controls
    else if (hit(1) && ui.system && !ui.win && K.space) K.space.close(); // B / Circle leaves the maps
  }
  ctl.prev = down;
}
function toggle() { if (ui.win === 'controls') K.closeWin(); else K.openWin('controls'); }
window.addEventListener('keydown', e => {
  if (!ui.started || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.key === 'h' || e.key === 'H' || e.key === '?') { e.preventDefault(); toggle(); }
});

// ---------- the bindings ----------
// [keys, what it does]; keys is a list of glyph tokens joined by "or"/"then" words in plain text
const PAD = {
  xbox: { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', Back: 'View', Start: 'Menu', L3: 'L3 (press left stick)', R3: 'R3 (press right stick)' },
  ps: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Back: 'Create', Start: 'Options', L3: 'L3 (press left stick)', R3: 'R3 (press right stick)' },
};
const FACE = { xbox: { A: '#3f9b3a', B: '#c8382e', X: '#2f6fc9', Y: '#d1a51c' }, ps: { A: '#5b8fd8', B: '#d1504a', X: '#d77fb3', Y: '#3fae95' } };

function sections(mode, pad) {
  if (mode === 'touch') return [
    ['Moving', [
      [['Stick'], 'Walk'],
      [['Tap the ground'], 'Walk there'],
      [['Slide a finger'], 'Move the view. Two fingers while you hold a building'],
      [['Map'], 'See the land around. Tap a spot to look there'],
      [['Pinch'], 'Zoom'],
      [['Go up / Go down'], 'Take the mine stairs you stand next to'],
    ]],
    ['Building', [
      [['Tap a hotbar slot'], 'Take that building in hand'],
      [['Tap'], 'Show where it goes. Tap again to place'],
      [['Drag'], 'Lay a line of belts, pipes, rails or walls. At the screen edge the view follows'],
      [['Rotate'], 'Turn the building'],
      [['Hand'], 'Empty your hand, or copy the last building you touched'],
      [['Undo'], 'Take back what you just placed or picked up'],
      [['Tap a planned building'], 'Build it from your pockets'],
    ]],
    ['Machines and mining', [
      [['Tap a building'], 'Open it. A machine also gives what it made and takes fuel'],
      [['Tap a tree or ore'], 'Mine it and the next ones. Tap again to stop'],
      [['Press and hold'], 'Dig rock, or pick up a building'],
      [['Gather'], 'Take what the machines in view made and top up their fuel'],
      [['Overdrive'], 'Run every machine faster for a while. Building and mining fill it'],
      [['☰ then Helpers'], 'Switch any of these off'],
    ]],
    ['Windows', [
      [['Buttons at the top'], 'Craft, and the rest behind ☰'],
      [['Stuck'], 'Show which machines are stuck, and why'],
      [['Press and hold a button'], 'Explain it'],
      [['×'], 'Close a window'],
    ]],
    ['Maps', [
      [['System'], 'Open the 3D view of the planets'],
      [['Drag'], 'Turn the system view, or move across the galaxy'],
      [['+', '−'], 'Zoom the galaxy'],
      [['Tap'], 'Choose a planet or a star'],
      [['×'], 'Close the map'],
    ]],
  ];
  if (mode === 'pad') {
    const p = PAD[pad];
    return [
      ['Moving', [
        [['Left stick'], 'Walk'],
        [['Right stick'], 'Move the aiming cursor around the engineer'],
        [['D-pad ↑', 'D-pad ↓'], 'Zoom in and out'],
        [[p.Y], 'Take the mine stairs you stand next to. Away from stairs: overdrive'],
      ]],
      ['Building', [
        [[p.LB, p.RB], 'Step through the hotbar'],
        [[p.A], 'Place the building in hand. Hold it and move the right stick to lay a line'],
        [[p.RT], 'Rotate'],
        [[p.B], 'Put the item in hand away'],
        [[p.LT], 'Empty your hand. With an empty hand: copy the building under the cursor, with its recipe'],
        [[p.L3], 'Take back the building you just placed, or put back the one you just picked up'],
        [['D-pad ←'], 'Blueprints'],
      ]],
      ['Machines and mining', [
        [[p.A], 'Open the building under the cursor'],
        [[p.X, '(hold)'], 'Mine ore, trees and rocks. On a building: pick it up. On a planned building: cancel it'],
      ]],
      ['Windows', [
        [[p.Start], 'Crafting and inventory'],
        [[p.Back], 'Research'],
        [['D-pad →'], 'Production. Its top button shows which machines are stuck, and why'],
        [['D-pad', 'Left stick'], 'Move between buttons'],
        [[p.A], 'Press the button'],
        [[p.X], 'Craft five, or add the research to the queue'],
        [[p.LB, p.RB], 'Step along the production chart'],
        [[p.B], 'Close the window, or the stuck machines view'],
        [[p.R3], 'This list'],
      ]],
      ['Maps', [
        [[p.B], 'Close the map'],
        [['Mouse or touch'], 'Turning, zooming and choosing on the maps are not on the controller yet'],
      ]],
    ];
  }
  return [
    ['Moving', [
      [['W', 'A', 'S', 'D'], 'Walk (arrow keys too)'],
      [['Mouse wheel'], 'Zoom'],
      [['F'], 'Take the mine stairs you stand next to'],
      [['X'], 'Overdrive: every machine runs faster for a while. Building and mining fill it'],
      [['U'], 'Pick an upgrade, when a milestone has left one'],
      [['Alt', '(hold)'], 'Show the names of the ore patches in view'],
    ]],
    ['Building', [
      [['1', '…', '0'], 'Take a building from the hotbar (crafts one if you have none)'],
      [['Left click'], 'Place the building in hand. Drag to lay a line'],
      [['R'], 'Rotate. Shift+R turns the other way'],
      [['Right click', 'Q'], 'Put the item in hand away'],
      [['Q'], 'With an empty hand: copy the building under the cursor, with its recipe'],
      [['Ctrl+Z'], 'Take back the building you just placed, or put back the one you just picked up'],
      [['Left click a planned building'], 'Build it from your pockets'],
      [['B'], 'Blueprints'],
      [['Ctrl+C'], 'Copy an area: drag a box over the buildings'],
      [['Ctrl+V'], 'Paste the last blueprint, or a blueprint string'],
    ]],
    ['Machines and mining', [
      [['Left click'], 'Open the building under the cursor'],
      [['Right mouse', '(hold)'], 'Mine ore, trees and rocks. On a building: pick it up. On a planned building: cancel it'],
    ]],
    ['Windows', [
      [['E'], 'Crafting and inventory'],
      [['T'], 'Research'],
      [['O'], 'Production'],
      [['N'], 'Show which machines are stuck, and why'],
      [['P'], 'People'],
      [['J'], 'Ruins'],
      [['V'], 'Rivals, once you have met them'],
      [['L'], 'Messages'],
      [['H'], 'This list'],
      [['Right click a recipe'], 'Craft five. Shift+click: as many as you can'],
      [['Right click a research'], 'Add it to the queue'],
      [['Esc'], 'Close the window, or stop what is in hand'],
    ]],
    ['Maps', [
      [['M'], 'Open or close the 3D view of the planets'],
      [['G'], 'The galaxy map, from the Galactic Age'],
      [['Drag'], 'Turn the system view, or move across the galaxy'],
      [['Mouse wheel'], 'Zoom'],
      [['Click'], 'Choose a planet or a star'],
      [['Esc'], 'Close the map'],
    ]],
  ];
}

const TABS = [['keys', 'Keyboard and mouse'], ['touch', 'Touch'], ['pad', 'Controller']];
function glyph(t, mode, pad) {
  const face = mode === 'pad' && Object.entries(PAD[pad]).find(([k, v]) => v === t && FACE[pad][k]);
  if (face) return `<span class="ck cf" style="background:${FACE[pad][face[0]]}">${K.esc(t)}</span>`;
  if (t === '…') return '<span class="cor">to</span>';
  if (t[0] === '(') return `<span class="cor">${K.esc(t.slice(1, -1))}</span>`;
  return `<span class="ck">${K.esc(t)}</span>`;
}
// "or" between alternatives; none inside W A S D, "1 to 0", or before a "(hold)" note
const sep = (ks, i) => ks[0] !== 'W' && ks[1] !== '…' && ks[i][0] !== '(';
function render() {
  const mode = ctl.pick || ctl.mode, pad = ctl.pad;
  ctl.shown = mode + pad;
  const tabs = TABS.map(([id, label]) => `<button class="btn${id === mode ? ' primary' : ''}" data-act="ctl:${id}">${label}${id === ctl.mode ? ' (in use)' : ''}</button>`).join('');
  const padPick = mode === 'pad' ? `<div class="confirm" style="margin-top:6px"><button class="btn${pad === 'xbox' ? ' primary' : ''}" data-act="ctl:xbox">Xbox names</button><button class="btn${pad === 'ps' ? ' primary' : ''}" data-act="ctl:ps">PlayStation names</button></div>` : '';
  const body = sections(mode, pad).map(([h, rows]) => `<h4>${K.esc(h)}</h4><dl class="cdl">${rows.map(([ks, what]) =>
    `<dt>${ks.map((t, i) => (i && sep(ks, i) ? '<span class="cor">or</span>' : '') + glyph(t, mode, pad)).join('')}</dt><dd>${K.esc(what)}</dd>`).join('')}</dl>`).join('');
  return { title: 'Controls', html: `<div class="confirm ctabs">${tabs}</div>${padPick}<div class="ctls">${body}</div>` };
}
PLUG.wins.controls = render;
PLUG.acts.push(act => {
  if (!act.startsWith('ctl:')) return false;
  const v = act.slice(4);
  if (v === 'xbox' || v === 'ps') { ctl.pad = v; ctl.pick = 'pad'; } else ctl.pick = v;
  K.renderWin(true); return true;
});
PLUG.menu.push(() => '<button class="btn" data-act="ctl:open">Controls</button>');
PLUG.acts.push(act => { if (act !== 'ctl:open') return false; K.openWin('controls'); return true; });
let zoomed = false;
PLUG.frame.push(() => {
  // the first look at the map is as close on a big screen as on a small one
  if (!zoomed && ui.started) { zoomed = true; if (K.cam.zoom === 1.15) K.cam.zoom *= Math.min(1.5, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1); }
  pollPad(); showStrip();
  if (ui.win !== 'controls') { ctl.pick = null; return; }
  if (!ctl.pick && ctl.shown !== ctl.mode + ctl.pad) K.renderWin(true);
});
// pollPad also runs before the game starts, so the first screen knows the input
requestAnimationFrame(function early() { if (!ui.started) { pollPad(); showStrip(); requestAnimationFrame(early); } });

// ---------- the strip of buttons along the bottom, while a controller is in use ----------
const strip = document.createElement('div'); strip.id = 'padstrip'; document.body.appendChild(strip);
let stripKey = '';
function stripRows() {
  const p = PAD[ctl.pad], b = document.body;
  if (ctl.mode !== 'pad' || b.classList.contains('demo')) return [];
  if (!ui.started) return [[[p.A], $('bCont').hidden ? 'Play' : 'Continue']];
  if (ui.system) return [[[p.B], 'Close the map']];
  if (ui.win) return [[['D-pad'], 'Choose'], [[p.A], 'Press'], ...(ui.win === 'inv' ? [[[p.X], 'Craft five']] : ui.win === 'tech' ? [[[p.X], 'Add to queue']] : []), [[p.B], 'Close']];
  const rest = [[[p.LB, p.RB], 'Hotbar'], [[p.Start], 'Craft'], [[p.Back], 'Research'], [['R3'], 'All buttons']];
  return ui.cursor || ui.bp ? [[['Left stick'], 'Walk'], [['Right stick'], 'Aim'], [[p.A], 'Place'], [[p.RT], 'Rotate'], [[p.B], 'Put away'], ...rest]
    : [[['Left stick'], 'Walk'], [['Right stick'], 'Aim'], [[p.A], 'Open'], [[p.X], 'Hold to mine'], ...rest];
}
function showStrip() {
  const rows = stripRows(), key = ctl.pad + rows.map(r => r[0] + r[1]).join();
  if (key === stripKey) return;
  stripKey = key;
  strip.innerHTML = rows.map(([ks, what]) => `<span>${ks.map(t => glyph(t, 'pad', ctl.pad)).join('')}${K.esc(what)}</span>`).join('');
  document.body.classList.toggle('padstrip', !!rows.length);
}

// ---------- big screens: the panels were drawn for a small window, so they grow with it ----------
function grow() {
  const touch = document.body.classList.contains('touch');
  document.documentElement.style.setProperty('--ui', touch ? 1 : Math.min(3, Math.max(1, Math.min(innerHeight / 800, innerWidth / 1300))).toFixed(3));
}
window.addEventListener('resize', grow); grow();

// the "?" button by the menu
const q = document.createElement('button');
q.className = 'btn'; q.id = 'bKeys'; q.textContent = '?'; q.title = 'Controls (H)'; q.setAttribute('aria-label', 'Controls');
q.onclick = () => { $('menu').classList.remove('open'); toggle(); };
const m = $('menu'), more = $('bMore'); if (m) m.insertBefore(q, more || null);

const css = document.createElement('style');
css.textContent = `.ctabs .btn{flex:1 1 auto}.ctls h4{margin:14px 0 6px}
.cdl{display:grid;grid-template-columns:240px 1fr;gap:6px 12px;margin:0;font-size:14px;align-items:center}
.cdl dt{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.cdl dd{margin:0;color:#d4c6aa}
.ck{display:inline-flex;align-items:center;justify-content:center;min-width:22px;font:700 13px var(--fc);padding:2px 7px;border-radius:5px;background:#f3e9d4;color:#1d150c;box-shadow:0 2px 0 #9c8763;white-space:nowrap}
.ck.cf{border-radius:50%;width:26px;height:26px;min-width:0;padding:0;color:#fff;box-shadow:0 2px 0 rgba(0,0,0,.45);font-size:14px}
.cor{font-size:12px;color:var(--mute)}
#bKeys{min-width:40px;font-weight:700}
#tl,#tr,#hotbar,#menu,#queue,#hand,#stairs,#toasts,#moment,#cap,#win,#intro .card{zoom:var(--ui,1)}
#win{width:min(860px,calc(100vw/var(--ui,1) - 24px));max-height:calc(100vh/var(--ui,1) - 150px)}#hotbar,#hand{max-width:calc(100vw/var(--ui,1) - 24px)}
#tip{font-size:calc(13px*var(--ui,1));max-width:calc(280px*var(--ui,1))}#tip b{font-size:1.23em}#tip .desc{font-size:1em}
#padstrip{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:11;display:none;gap:6px 18px;align-items:center;padding:5px 12px;border-radius:9px;background:rgba(20,15,11,.82);font:600 15px/1.2 Barlow,sans-serif;color:var(--ink);white-space:nowrap;pointer-events:none;zoom:var(--ui,1)}
body.padstrip #padstrip{display:flex}body.demo #padstrip{display:none}#padstrip span{display:inline-flex;gap:6px;align-items:center}
body.padstrip #hotbar{bottom:56px}body.padstrip #hand{bottom:140px}body.padstrip #stairs{bottom:130px}body.padstrip #queue{bottom:56px}body.padstrip:not(.touch) #menu{bottom:150px}
@media (max-width:700px){.cdl{grid-template-columns:1fr;gap:2px 0}.cdl dd{margin-bottom:6px}}`;
document.head.appendChild(css);
K.controls = { state: ctl, toggle };
}
