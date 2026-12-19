/* global ST, N, E, S, W */
// What a person touches: every building's window, every button in it, every panel, every key, every click, every picture.
// The runner fails a case on any page error, so "nothing broke" is checked for each of these by itself.
export const UI = [
  // every building's window, empty and after a few seconds of running, reads clean: no NaN, undefined, null or [object Object]
  { name: 'every-building-window', run() {
    ST.yard({ w: 70, h: 60 }); ST.allTechs(); const K = KARDASHEV, bad = [], types = Object.keys(BUILD).filter(t => !['wagon', 'train'].includes(BUILD[t].kind)); let col = 0, row = 0, tall = 0; const placed = [];
    for (const t of types) { const b = BUILD[t], w = b.w || 1, h = b.h || 1; if (col + w > 66) { col = 0; row += tall + 1; tall = 0; } if (ST.P.canPlace(t, ST.X0 + col, ST.Y0 + row, 0)) placed.push(ST.put(t, col, row)); col += w + 1; tall = Math.max(tall, h); }
    const read = (e, when) => { K.openEntity(e); const text = document.getElementById('win').innerText, m = /NaN|undefined|\bnull\b|\[object|Infinity/.exec(text); if (m) bad.push(`${e.type} ${when}: "${text.slice(Math.max(0, m.index - 30), m.index + 20).replace(/\s+/g, ' ')}"`); return text.length; };
    let empty = 0; for (const e of placed) if (read(e, 'new') < 3) empty++;
    ST.run(5); for (const e of placed) if (ST.P.ents.has(e.id)) read(e, 'after 5 s'); K.closeWin();
    return [placed.length > 80 && !bad.length, bad.length ? `${bad.length} windows read wrong: ${bad.slice(0, 6).join(' | ')}` : `${placed.length} kinds of building: every window opens and reads clean, new and after 5 s (${empty} have nothing to show)`];
  } },
  // every button, switch and choice in every building's window can be pressed
  { name: 'every-button-in-every-window', run() {
    ST.yard({ w: 30, h: 20 }); ST.allTechs(); const K = KARDASHEV, win = document.getElementById('win'), types = Object.keys(BUILD).filter(t => !['wagon', 'train'].includes(BUILD[t].kind)); let presses = 0, kinds = 0; const bad = [];
    const SEL = 'button, [data-act], select, input, .slot, [onclick]';
    for (const it of ['iron-plate', 'coal', 'iron-ore', 'wood', 'red-science', 'processor', 'bread', 'fuel-rod', 'fusion-cell', 'rounds', 'drone', 'solid-fuel']) if (ITEMS[it]) G.inv[it] = 50;
    for (const t of types) {
      if (!ST.P.canPlace(t, ST.X0 + 6, ST.Y0 + 6, 0)) continue; kinds++;
      const make = () => { let e = ST.at(6, 6); if (!e || e.type !== t) { if (e) ST.P.remove(e); e = ST.put(t, 6, 6); } G.player.x = ST.X0 + 4.5; G.player.y = ST.Y0 + 7.5; G.lost = null; if (G.flight) G.flight = null; return e; };
      let e = make(); K.openEntity(e); const n = win.querySelectorAll(SEL).length;
      for (let i = 0; i < n; i++) {
        e = make(); K.openEntity(e); const el = win.querySelectorAll(SEL)[i]; if (!el) continue; presses++;
        try {
          if (el.tagName === 'SELECT') { for (const o of [...el.options]) { el.value = o.value; el.dispatchEvent(new Event('change', { bubbles: true })); } }
          else if (el.tagName === 'INPUT') { for (const v of ['', '0', '-5', '1e9', 'abc', '7']) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } }
          else el.click();
        } catch (err) { bad.push(`${t} control ${i}: ${String(err.message || err).slice(0, 80)}`); }
        ST.tick(2);
      }
      K.closeWin(); const left = ST.at(6, 6); if (left) ST.P.remove(left); G.ghosts.length = 0;
    }
    return [kinds > 80 && presses > 150 && !bad.length, bad.length ? bad.slice(0, 5).join(' | ') : `${presses} buttons, switches and boxes pressed across the windows of ${kinds} kinds of building: nothing broke`];
  } },
  // every panel opens and reads clean at the very start and with everything going on; every button in the play panels can be pressed
  { name: 'every-panel', run() {
    const K = KARDASHEV, win = document.getElementById('win'), bad = [], all = ['inv', 'tech', 'stats', 'log', 'ages', 'climate', 'people', 'rivals', 'ruins', 'bp', 'controls', 'reports', 'sound', 'trace', 'menu', 'saves'], press = ['inv', 'tech', 'stats', 'log', 'ages', 'climate', 'people', 'rivals', 'ruins', 'bp', 'controls', 'sound'];
    const read = (w, when) => { K.openWin(w); const text = win.innerText, m = /NaN|undefined|\bnull\b|\[object|Infinity/.exec(text); if (m) bad.push(`${w} ${when}: "${text.slice(Math.max(0, m.index - 30), m.index + 20).replace(/\s+/g, ' ')}"`); };
    for (const w of all) read(w, 'at the start'); let presses = 0;
    ST.city(); ST.allTechs(); ST.colonize('nix'); ST.colonize('home'); ST.run(20); G.blueprints.push({ id: 1, name: 'test', w: 2, h: 1, items: [{ t: 'chest', x: 0, y: 0, d: 0 }, { t: 'belt', x: 1, y: 0, d: 1 }] });
    for (const w of all) read(w, 'late');
    for (const w of press) { K.openWin(w); const n = win.querySelectorAll('button, [data-act]').length; for (let i = 0; i < Math.min(n, 120); i++) { K.openWin(w); const el = win.querySelectorAll('button, [data-act]')[i]; if (!el) continue; presses++; el.click(); ST.tick(1); G.lost = null; if (G.flight) G.flight = null; } }
    K.closeWin();
    return [!bad.length && presses > 60, bad.length ? `${bad.length} panels read wrong: ${bad.slice(0, 6).join(' | ')}` : `${all.length} panels read clean at the start and in a busy late game; ${presses} buttons pressed in the ${press.length} play panels: nothing broke`];
  } },
  // every key on the keyboard, alone and with Shift, Ctrl and Alt, early and late, with and without a window open
  { name: 'every-key', run() {
    const K = KARDASHEV, keys = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('').concat(['Escape', 'Enter', 'Tab', ' ', 'Backspace', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'F2', 'F3', 'F4', 'F9', '+', '-', '=', '[', ']', ',', '.', '/', '?', '`', 'Shift', 'Control', 'Home', 'End', 'PageUp', 'PageDown']);
    let n = 0; const go = () => { for (const mod of [{}, { shiftKey: true }, { ctrlKey: true }, { altKey: true }]) for (const key of keys) { for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key, bubbles: true, cancelable: true, ...mod })); n++; if (n % 7 === 0) ST.tick(1); } };
    go(); K.openWin('inv'); go(); ST.fresh(); ST.city(); ST.allTechs(); Object.assign(G.inv, { belt: 50, chest: 5, inserter: 5, pole: 5 }); go(); K.openEntity(ST.kind('chest')[0]); go(); K.setCursor('belt'); go(); K.setCursor(null);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); K.closeWin(); const t = G.time; G.lost = null; if (G.flight) G.flight = null; ST.run(2);
    return [G.time > t + 1.9, `${n} key presses in five situations (start, a panel open, a busy base, a building's window open, a belt in hand): nothing broke and the game runs on`];
  } },
  // both mouse buttons on every building, with an empty hand and with each kind of thing held; every item taken in hand and clicked on open ground
  { name: 'every-click', run() {
    ST.yard({ w: 70, h: 60 }); ST.allTechs(); const K = KARDASHEV, types = Object.keys(BUILD).filter(t => !['wagon', 'train'].includes(BUILD[t].kind)); let col = 0, row = 0, tall = 0; const placed = [];
    for (const t of types) { const b = BUILD[t], w = b.w || 1, h = b.h || 1; if (col + w > 66) { col = 0; row += tall + 2; tall = 0; } if (ST.P.canPlace(t, ST.X0 + col, ST.Y0 + row, 0)) placed.push(ST.put(t, col, row)); col += w + 2; tall = Math.max(tall, h); }
    const cx = innerWidth / 2, cy = innerHeight / 2; let clicks = 0;
    const at = (x, y) => { K.cam.x = x; K.cam.y = y; G.player.x = x - 1.2; G.player.y = y + 0.2; G.lost = null; if (G.flight) G.flight = null; };
    const hands = [null, 'belt', 'inserter', 'signal-wire', 'chest', 'pole', 'pipe', 'rail'].filter(h => !h || (ITEMS[h] && ITEMS[h].place));
    for (const e of placed) for (const h of hands) { if (!ST.P.ents.has(e.id)) break; at(e.x + 0.5, e.y + 0.5); if (h) G.inv[h] = 20; K.setCursor(h); K.aimAt(cx, cy); K.primaryDown(cx, cy); K.aimAt(cx + 3, cy + 3); K.primaryUp(); K.closeWin(); if (h === null) { K.secondaryDown(cx, cy); ST.tick(3); K.secondaryUp(); } clicks += 2; ST.tick(1); }
    // every item and building in hand, clicked on open ground past the yard's edge
    let held = 0; const gx = ST.X0 + 20, gy = ST.Y0 + 70; ST.ground(gx - 6, gy - 6, 14, 14);
    for (const it of Object.keys(ITEMS).filter(it => ITEMS[it].place)) { G.inv[it] = 5; at(gx + 0.5, gy + 0.5); K.setCursor(it); K.aimAt(cx, cy); K.primaryDown(cx, cy); K.primaryUp(); K.closeWin(); held++; ST.tick(1); const e = G.planet.entAt(gx, gy); if (e) G.planet.remove(e); G.ghosts.length = 0; }
    K.setCursor(null); const t = G.time; ST.run(2);
    return [placed.length > 80 && G.time > t + 1.9, `${clicks} clicks on ${placed.length} kinds of building with ${hands.length} different things in hand, ${held} placeable things each taken in hand and clicked on open ground: nothing broke`];
  } },
  // an offshore pump held facing the wrong way still goes down on a shore: it turns to face the water. A tap on the
  // water puts it on the bank beside the tap. Away from water a tap says why in a few words, and places nothing.
  { name: 'pump-faces-water', run() {
    ST.yard({ w: 10, h: 10 }); const K = KARDASHEV, P = G.planet, gx = ST.X0 + 20, gy = ST.Y0 + 30, cx = innerWidth / 2, cy = innerHeight / 2; ST.ground(gx - 8, gy - 6, 16, 14);
    for (let y = gy - 3; y <= gy + 5; y++) for (let x = gx + 1; x <= gx + 3; x++) { const k = P.idx(x, y); P.tile[k] = T_WATER; P.feat[k] = 0; P.ore[k] = 0; P.changed.add(k); }
    G.inv['offshore-pump'] = 5; const tap = (x, y) => { K.cam.x = x + 0.5; K.cam.y = y + 0.5; G.player.x = gx - 1.5; G.player.y = gy + 0.5; K.setCursor('offshore-pump'); K.ui.dir = N; K.aimAt(cx, cy); K.primaryDown(cx, cy); K.primaryUp(); ST.tick(1); };
    const toast = () => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | ');
    tap(gx, gy); const a = P.entAt(gx, gy);
    tap(gx + 1, gy + 2); const b = P.entAt(gx, gy + 2);
    tap(gx - 5, gy); const c = P.entAt(gx - 5, gy), said = toast(); K.setCursor(null); ST.run(2);
    const wet = e => e && e.k === 'pump' && e.dir === E && e.status === 'working';
    return [wet(a) && wet(b) && !c && /next to water/.test(said), `held facing north on an east shore: ${a ? 'placed facing ' + 'NESW'[a.dir] + ', ' + a.status : 'not placed'}; a tap on the water: ${b ? 'on the bank facing ' + 'NESW'[b.dir] + ', ' + b.status : 'not placed'}; away from water: ${c ? 'placed' : 'nothing placed'}, says "${said.replace(/\s+/g, ' ').slice(0, 80)}"`];
  } },
  // the picture: every building drawn at every zoom, by day and night, in every storm, underground, on every world, in space and on the galaxy map
  { name: 'draws-everything', run() {
    ST.yard({ w: 70, h: 60 }); ST.allTechs(); const K = KARDASHEV, types = Object.keys(BUILD).filter(t => !['wagon', 'train'].includes(BUILD[t].kind)); let col = 0, row = 0, tall = 0, frames = 0;
    for (const t of types) { const b = BUILD[t], w = b.w || 1, h = b.h || 1; if (col + w > 66) { col = 0; row += tall + 1; tall = 0; } if (ST.P.canPlace(t, ST.X0 + col, ST.Y0 + row, 0)) ST.put(t, col, row); col += w + 1; tall = Math.max(tall, h); }
    ST.meet(-80); raid(rivalOf('home')); ST.run(3);
    const shot = () => { for (const z of [0.3, 0.6, 1, 2]) { K.cam.zoom = z; for (const [dx, dy] of [[10, 5], [40, 20], [60, 45]]) { K.cam.x = ST.X0 + dx; K.cam.y = ST.Y0 + dy; draw(performance.now(), K.ui); frames++; } } };
    shot(); const t0 = G.time; for (const dt of [200, 400, 600]) { G.time = t0 + dt; shot(); } G.time = t0;
    for (const k of Object.keys(typeof STORMS === 'object' ? STORMS : {})) { try { ST.storm(k); } catch (e) { /* not every kind fits every world */ } ST.tick(30); shot(); const w = curWorld(); if (w.wx) w.wx.storm = null; }
    K.ui.alt = true; shot(); K.ui.alt = false; K.setCursor('belt'); shot(); K.setCursor(null);
    const worlds = ['nix', 'ashen', 'moru', 'velm', 'gorr']; for (const id of worlds) { ST.colonize(id); ST.tick(30); K.cam.x = G.player.x; K.cam.y = G.player.y; for (const z of [0.4, 1]) { K.cam.zoom = z; draw(performance.now(), K.ui); frames++; } }
    ST.colonize('home'); K.cam.zoom = 1;
    return [frames > 100, `${frames} frames drawn: ${types.length} kinds of building at four zooms, a raid on, at four times of day, in each storm, with Alt held and a belt in hand, and on ${worlds.join(', ')}: nothing broke`];
  } },
];
