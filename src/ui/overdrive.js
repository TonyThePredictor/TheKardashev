// ============================================================
// The buttons and windows for overdrive, upgrades and pace (rules: play.js).
//
//   Overdrive button  fills as you play; X on a keyboard, Y on a controller
//                     away from stairs. While it runs, working machines glow.
//   Upgrade button    shows when a milestone has left a choice open.
//   Pace              Menu > Pace: quick or long.
//   Launch moments    the camera goes to the pad for the first launch and for
//                     each launch that opens new research.
//
// People only: off in #bench, #gym, #replay and the demos, and in automated
// browsers unless the address says #play. Loaded after helpers.js.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, { PLUG, ui, esc, img } = K, $ = id => document.getElementById(id);
const OFF = /bench|gym|replay/.test(location.hash) || (navigator.webdriver && !/play/.test(location.hash));
const live = () => !OFF && !!G.play && !ui.demo && !ui.gym;

const css = document.createElement('style'); css.textContent = `
#tOver,#tUp{position:relative;overflow:hidden}
#tOver i{position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(240,150,50,.34);transition:width .3s linear}
#tOver span{position:relative}
#tbtns #tOver{border-color:#c97a2f;color:#f2c48a}
#tbtns #tOver.ready{border-color:#ffb347;color:#1a120a;background:#f0962e;animation:odReady 1.4s ease-in-out infinite}
#tOver.ready i{width:0!important}
#tbtns #tOver.on{border-color:#fff0c8;color:#fff}#tOver.on i{background:#d2641a;transition:none}
#tbtns #tUp{border-color:#8fe08a;color:#dcffd8;background:rgba(30,70,34,.9)}
@keyframes odReady{50%{box-shadow:0 0 18px 3px rgba(255,170,60,.75)}}
body.touch #tbtns #tOver,body.touch #tbtns #tUp{grid-column:1/-1}
#odGlow{position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;transition:opacity .5s;box-shadow:inset 0 0 90px 10px rgba(255,130,30,.5)}
#odGlow.on{opacity:1}
.ups{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.upc{display:grid;justify-items:center;align-content:start;gap:8px;text-align:center;padding:18px 12px;border:1px solid rgba(201,151,63,.5);border-radius:10px;background:rgba(255,255,255,.04);color:var(--ink);font:inherit;cursor:pointer}
.upc:hover,.upc.pf{border-color:var(--brass2);background:rgba(201,151,63,.16)}
.upc b{font:700 21px/1.1 var(--fc);color:var(--brass2)}.upc span{font-size:15px;line-height:1.35}
.pips{display:flex;gap:4px;height:7px}.pips i{width:14px;height:6px;border-radius:3px;background:rgba(255,255,255,.16)}.pips i.f{background:var(--brass2)}
@media(max-width:640px) and (min-height:501px){body.touch.odn1:not(.holding) #toasts{bottom:256px}body.touch.odn2:not(.holding) #toasts{bottom:308px}}
@media(max-width:640px){.ups{grid-template-columns:1fr;gap:8px}.upc{grid-template-columns:52px 1fr;justify-items:start;text-align:left;padding:12px;gap:2px 12px}.upc img{grid-row:1/4;align-self:center}}
@media(prefers-reduced-motion:reduce){#tOver.ready{animation:none}}`;
document.head.appendChild(css);

const mk = (id, cls, html, go) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'btn ease ' + cls; b.innerHTML = html; b.hidden = true;
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); go(); }); return b; };
const bOver = mk('tOver', '', '<i></i><span></span>', fire), bUp = mk('tUp', '', '', () => K.openWin('upgrade'));
{ const tb = $('tbtns'); tb.insertBefore(bOver, tb.firstChild); tb.insertBefore(bUp, tb.firstChild); }
const glow = document.createElement('div'); glow.id = 'odGlow'; document.body.appendChild(glow);

function fire() {
  if (!live() || G.play.od.left > 0) return;
  if (!overdrive()) { K.sfx('deny'); K.toast(`<b>Overdrive ${Math.floor(G.play.od.charge * 100)}%</b> Building and mining fill it.`, 2200); return; }
  draw();
}

// ---------- each frame ----------
let shown = '';
function draw() {
  const on = live(), p = G.play;
  // nothing to speed up yet: the button comes with the first milestone
  const over = on && (G.goal > 0 || p.od.uses > 0); if (bOver.hidden === over) bOver.hidden = !over;
  const n = on ? p.picks.length : 0; if (bUp.hidden === n > 0) bUp.hidden = !n;
  { const c = document.body.classList, k = (over ? 1 : 0) + (n ? 1 : 0); c.toggle('odn1', k === 1); c.toggle('odn2', k === 2); }
  const act = over && p.od.left > 0; if (glow.classList.contains('on') !== act) glow.classList.toggle('on', act);
  if (!over) return;
  const ready = !act && p.od.charge >= 1, k = act ? p.od.left / overdriveTime() : p.od.charge;
  const key = `${act ? Math.ceil(p.od.left) : ready}|${Math.round(k * 200)}|${n}`; if (key === shown) return; shown = key;
  bOver.classList.toggle('ready', ready); bOver.classList.toggle('on', act);
  bOver.firstChild.style.width = k * 100 + '%';
  bOver.lastChild.textContent = act ? `${Math.ceil(p.od.left)} s` : document.body.classList.contains('touch') || ui.pad ? 'Overdrive' : 'Overdrive (X)';
  bUp.textContent = n > 1 ? `${n} upgrades` : 'Upgrade';
}
PLUG.frame.push(draw);
// working machines glow and throw sparks while it runs
PLUG.draw.push(() => {
  if (!live() || !overdriven() || ui.system || G.flight) return;
  const S = 32 * cam.zoom, now = performance.now(), hw = CW / 2, hh = CH / 2, P = G.planet;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  let left = 160;
  for (const e of P.ents.values()) {
    if (e.k === 'belt' || e.k === 'inserter' || !(e.working || e.k === 'drill' && e.status === 'working')) continue;
    const x = (e.x + e.w / 2 - cam.x) * S + hw, y = (e.y + e.h / 2 - cam.y) * S + hh, r = e.w * S * 0.85;
    if (x < -r || y < -r || x > CW + r || y > CH + r) continue;
    if (!left--) break;
    const a = 0.15 + 0.07 * Math.sin(now / 110 + e.id);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,160,60,${a})`); g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
});

// ---------- keys and controller ----------
window.addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !ui.started || ui.win || ui.system) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (k === 'x') fire(); else if (k === 'u' && live() && G.play.picks.length) K.openWin('upgrade');
});
let yWas = false;
PLUG.frame.push(() => {
  if (!ui.pad || !live()) return;
  const gp = [...navigator.getGamepads()].find(g => g && g.connected), y = !!(gp && gp.buttons[3] && gp.buttons[3].pressed), hit = y && !yWas; yWas = y;
  if (!hit || ui.win || ui.system || !$('stairs').hidden) return;
  if (G.play.picks.length && G.play.od.charge < 1) K.openWin('upgrade'); else fire();
});

// ---------- upgrades ----------
const pips = (id, next) => `<div class="pips">${Array.from({ length: PERK_MAX }, (_, i) => `<i class="${i < perk(id) + (next ? 1 : 0) ? 'f' : ''}"></i>`).join('')}</div>`;
function card(id) {
  if (id === 'crate') return `<button type="button" class="upc" data-act="up:crate">${img('chest', 48)}<b>Supply crate</b><span>${Object.entries(crateNow()).map(([k, n]) => `${n} ${esc(K.name(k).toLowerCase())}`).join(', ')}</span></button>`;
  const p = PERK[id]; return `<button type="button" class="upc" data-act="up:${id}">${img(p.icon, 48)}<b>${esc(p.name)}</b><span>${esc(p.text)}</span>${pips(id, true)}</button>`;
}
PLUG.wins.upgrade = () => {
  const o = live() ? perkOffer() : null, have = PERKS.filter(p => perk(p.id));
  const owned = have.map(p => `<div class="fact">${img(p.icon, 36)}<div><b>${esc(p.name)}</b><small class="keep">${esc(p.text)}, ${perk(p.id)} of ${PERK_MAX}</small></div></div>`).join('');
  if (!o) return { title: 'Upgrades', html: owned || '<p class="keep">Every milestone lets you pick one.</p>' };
  const n = G.play.picks.length;
  return { title: n > 1 ? `Pick an upgrade (${n} left)` : 'Pick an upgrade', html: `<div class="ups">${o.map(card).join('')}</div>` };
};
PLUG.acts.push(act => {
  if (act === 'up:open') { K.openWin('upgrade'); return true; }
  if (act.startsWith('up:')) {
    const id = act.slice(3); if (!live() || !takePerk(id)) return true;
    K.sfx('research'); K.toast(`<b>${id === 'crate' ? 'Supply crate' : esc(PERK[id].name)}</b>`, 2000);
    if (G.play.picks.length) K.renderWin(true); else K.closeWin();
    draw(); return true;
  }
  if (act === 'pace:open') { K.openWin('pace'); return true; }
  if (act.startsWith('pace:')) { if (live() && choosePace(act.slice(5))) K.sfx('place'); K.renderWin(true); return true; }
  return false;
});
PLUG.menu.push(() => live() ? '<button class="btn" data-act="up:open">Upgrades</button><button class="btn" data-act="pace:open">Pace</button>' : '');

// ---------- pace ----------
PLUG.wins.pace = () => {
  const row = (id, name, text) => `<div class="tryrow"><button class="btn${G.play && G.play.pace === id ? ' on' : ''}" data-act="pace:${id}">${G.play && G.play.pace === id ? 'On' : 'Use'}</button><div><b>${name}</b><span class="keep">${text}</span></div></div>`;
  return { title: 'Pace', html: row('quick', 'Quick', 'Cheaper research, and far fewer rockets for the space ages. 120 launches to the Dyson swarm.') + row('long', 'Long', 'The full-size game. 1,024 launches to the Dyson swarm.') };
};

// ---------- a game starts ----------
PLUG.start.push(loaded => {
  if (OFF || ui.demo || G.play) return;
  G.play = newPlay(loaded ? 'long' : 'quick'); setPace();
  if (!loaded) return;
  // a game from before all this: it keeps its size, and a few upgrades wait for the milestones already done
  for (let i = Math.max(0, G.goal - 5); i < G.goal; i++) G.play.picks.push(i);
  K.toast('<b>New: Quick pace</b> Research and rockets cost less. Menu, Pace.', 9000);
});

// ---------- events ----------
function toPad(ms) {
  const l = G.liftoffs[G.liftoffs.length - 1]; if (!l || l.w !== G.player.w || G.player.z !== 0 || G.flight || ui.system) return;
  ui.zoomHome = cam.zoom; ui.pan = { x: l.x, y: l.y - 5, zoom: Math.max(0.7, Math.min(1.2, cam.zoom)), until: performance.now() + ms };
}
PLUG.ev.push(ev => {
  if (!live()) return;
  if (ev.type === 'overdrive') K.sfx(ev.on ? 'overdrive' : 'rotate');
  else if (ev.type === 'charged') K.sfx('made');
  else if (ev.type === 'liftoff' && ev.n === 1) { K.closeWin(); toPad(5500); K.moment('age', '<small>Launch 1</small><b>Liftoff</b>', 4500); }
  else if (ev.type === 'milestone-launch' && ev.step.n > 1) { K.closeWin(); toPad(5000); K.moment('age', `<small>Launch ${ev.step.n.toLocaleString()}</small><b>${esc(ev.step.name)}</b><p>${esc(ev.step.text)}</p>`, 5000); K.sfx('win'); }
  else if (ev.type === 'goal') setTimeout(() => { // the choice sits on the milestone card itself
    const m = $('moment'); if (!m || m.hidden || m.querySelector('.mb') || !live()) return;
    const d = document.createElement('div'); d.className = 'mb'; d.innerHTML = '<button class="btn sm primary">Pick an upgrade</button>';
    d.firstChild.onclick = () => { m.hidden = true; K.openWin('upgrade'); }; m.insertBefore(d, m.querySelector('.tx'));
  }, 0);
});
K.overdrive = { fire, draw };
}
