// ============================================================
// Fresh code for every player.
// A browser can show an old copy of the game: a tab left open across an update,
// a tab the browser restored from its own cache, or scripts cached apart from
// the page. The site stamps each published copy (scripts/sync-kardashev.mjs in
// the site repo): a <meta name="kardashev-build"> in index.html, ?v=<commit> on
// every script, and SOURCE.json beside the page with the live commit.
// - At load: if this page's stamp is not the live commit, load the page again
//   once, past the cache.
// - While playing: look again when the tab comes back and every 10 minutes; a
//   newer copy shows a card with a Reload button. Never reloads mid-game by itself.
// Does nothing where there is no SOURCE.json (a local copy, the benchmark harness).
// Loaded last; reads window.KARDASHEV.
// ============================================================
'use strict';
{
const K = window.KARDASHEV;
const meta = document.querySelector('meta[name="kardashev-build"]');
let mine = meta ? meta.content : null, told = false, lastAsk = 0;
const TRIED = 'kardashev-update-tried';

async function liveCommit() {
  if (!/^https?:$/.test(location.protocol)) return null;
  try { const r = await fetch('SOURCE.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; const j = await r.json(); return j && typeof j.commit === 'string' && /^[0-9a-f]{6,40}$/.test(j.commit) ? j.commit : null; } catch (e) { return null; }
}
function reloadFresh(commit) {
  if (K.ui.started && !K.ui.demo && !K.keepSave(true)) return; // it says why; reloading now would lose the game
  const u = new URL(location.href); u.searchParams.set('v', commit); location.replace(u.toString());
}
function card(commit) {
  if (told) return; told = true;
  const d = document.createElement('div'); d.id = 'upd'; d.className = 'card';
  d.style.cssText = 'position:fixed;z-index:30;left:50%;bottom:76px;transform:translateX(-50%);padding:10px 14px;display:flex;gap:12px;align-items:center;max-width:calc(100vw - 24px);font:600 15px/1.3 Barlow,sans-serif;border:1px solid var(--brass2)';
  const s = document.createElement('span'); s.textContent = 'A new version of the game is out. Reloading keeps your progress.';
  const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = 'Reload'; b.onclick = () => reloadFresh(commit);
  const x = document.createElement('button'); x.className = 'btn sm'; x.textContent = 'Later'; x.onclick = () => d.remove();
  d.append(s, b, x); document.body.appendChild(d);
}
async function check(atLoad) {
  if (/^#(bench|replay)/.test(location.hash) && !atLoad) return; // never interrupt a scored run or a replay
  const now = Date.now(); if (!atLoad && now - lastAsk < 60000) return; lastAsk = now;
  const live = await liveCommit(); if (!live) return;
  if (!mine) { mine = live; return; } // an unstamped copy: remember what was live when it loaded
  if (live === mine || live.startsWith(mine) || mine.startsWith(live)) { try { sessionStorage.removeItem(TRIED); } catch (e) {} return; }
  let tried = null; try { tried = sessionStorage.getItem(TRIED); } catch (e) { tried = live; }
  if (atLoad && meta && tried !== live && !K.ui.started) { try { sessionStorage.setItem(TRIED, live); } catch (e) {} reloadFresh(live); return; }
  card(live);
}
check(true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });
window.addEventListener('pageshow', e => { if (e.persisted) check(false); });
setInterval(() => check(false), 600000);
K.updateCheck = check;
}
