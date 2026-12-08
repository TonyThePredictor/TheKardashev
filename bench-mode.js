// ============================================================
// Benchmark mode for people: open the game with #bench in the address.
// Same world and time limit as the agent benchmark (bench/ in the repo):
// seed 20261205, four hours of game time (rules v3; one hour before), scored the same way. At the end the
// player may submit the run to the Tiny Games Lab leaderboard under a display name.
// The player's own save is left alone: the bench run saves under its own key.
// ============================================================
'use strict';
{
const K = window.KARDASHEV;
const SCENARIO = { id: 'steam-sprint', seed: 20261205, maxGameSeconds: 4 * 3600 };
const SAVE = 'kardashev-save', BENCH_SAVE = 'kardashev-save-bench';
const API_URL = '/api/kardashev/runs';
const score = m => Math.round(m.milestones * 1000 + m.research * 100 + Math.max(0, (m.kardashev ?? -1) + 1) * 1000 + Math.log10(1 + m.launches) * 500);

if (/bench/.test(location.hash)) {
  // keep the player's normal save untouched while the bench run plays
  const set = Storage.prototype.setItem, get = Storage.prototype.getItem, del = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { return set.call(this, k === SAVE ? BENCH_SAVE : k, v); };
  Storage.prototype.getItem = function (k) { return get.call(this, k === SAVE ? BENCH_SAVE : k); };
  Storage.prototype.removeItem = function (k) { return del.call(this, k === SAVE ? BENCH_SAVE : k); };

  // the same seeded random rolls as the agent harness
  let s = SCENARIO.seed;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { localStorage.removeItem(SAVE); } catch (e) {}
  K.startGame(false); newGame(SCENARIO.seed);
  for (const w of G.worlds) for (const L of w.layers) L.col = null;
  rebuildAll(); K.cam.x = G.player.x; K.cam.y = G.player.y;

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:50;background:rgba(20,16,10,.88);color:#f1e6cf;border:1px solid #c9973f;border-radius:8px;padding:6px 12px;font:500 14px Barlow,system-ui,sans-serif;display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:calc(100% - 16px);box-sizing:border-box' + (innerWidth < 520 ? ';font-size:12px;gap:6px;padding:4px 8px;top:4px' : '');
  box.innerHTML = '<b>Benchmark</b><span id="bmTime"></span><span id="bmScore"></span><button id="bmEnd" style="font:inherit;background:#c9973f;color:#211b0e;border:0;border-radius:6px;padding:2px 10px;cursor:pointer">Finish</button>';
  document.body.appendChild(box);
  const curve = []; let ended = false, lastGoal = 0;

  const metrics = () => {
    const kIndex = w => w > 0 ? (Math.log10(w) - 6) / 10 : null;
    return { milestones: G.goal, research: Object.keys(G.tech.done).length, launches: launches(), kardashev: kIndex(Math.max(G.power.peak, G.power.smooth + sphereWatts())), gameSeconds: +Math.min(G.time, SCENARIO.maxGameSeconds).toFixed(1), age: AGES[G.age].name };
  };
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  setInterval(() => {
    if (ended) return;
    const m = metrics();
    if (G.goal !== lastGoal) { lastGoal = G.goal; curve.push({ t: m.gameSeconds, milestones: m.milestones, research: m.research }); }
    document.getElementById('bmTime').textContent = `${fmt(Math.max(0, SCENARIO.maxGameSeconds - G.time))} left`;
    document.getElementById('bmScore').textContent = `${m.milestones} of ${GOALS.length} milestones · score ${score(m).toLocaleString('en-US')}`;
    if (G.time >= SCENARIO.maxGameSeconds || G.lost) finish();
  }, 250);
  document.getElementById('bmEnd').onclick = () => finish();

  function finish() {
    if (ended) return; ended = true;
    K.ui.started = false; // stop the clock
    const m = metrics(), sc = score(m);
    const dlg = document.createElement('div');
    dlg.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font:15px Barlow,system-ui,sans-serif;color:#f1e6cf';
    dlg.innerHTML = `<div style="background:#1d1810;border:1px solid #c9973f;border-radius:10px;padding:20px;max-width:420px;width:calc(100% - 32px)">
      <h3 style="margin:0 0 8px;font-size:20px">Benchmark run over</h3>
      <p style="margin:0 0 12px">Score <b>${sc.toLocaleString('en-US')}</b>: ${m.milestones} of ${GOALS.length} milestones, ${m.research} technologies, ${fmt(m.gameSeconds)} of game time.</p>
      <p id="bmVs" style="margin:0 0 12px;color:#e8c272"></p>
      <p style="margin:0 0 8px;color:#d4c6aa;font-size:13px">Submit it to the public Tiny Games Lab leaderboard? It stores only the display name you type here and these results: no email, account or IP address. You get a code to delete it later.</p>
      <input id="bmName" maxlength="32" placeholder="Display name" style="font:inherit;width:100%;box-sizing:border-box;padding:6px 8px;margin:4px 0 10px;border-radius:6px;border:1px solid #6b5a3a;background:#120f0a;color:inherit">
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button id="bmSend" style="font:inherit;background:#c9973f;color:#211b0e;border:0;border-radius:6px;padding:6px 14px;cursor:pointer">Submit</button>
      <button id="bmShare" style="font:inherit;background:transparent;color:inherit;border:1px solid #c9973f;border-radius:6px;padding:6px 14px;cursor:pointer">Share</button>
      <button id="bmSkip" style="font:inherit;background:transparent;color:inherit;border:1px solid #6b5a3a;border-radius:6px;padding:6px 14px;cursor:pointer">Don't submit</button></div>
      <p id="bmMsg" style="margin:10px 0 0;font-size:13px;color:#d4c6aa"></p></div>`;
    document.body.appendChild(dlg);
    const msg = t => { document.getElementById('bmMsg').innerHTML = t; };
    document.getElementById('bmSkip').onclick = () => { dlg.remove(); };
    // you against the bots: the best AI run of the current round on the leaderboard
    let best = null;
    const shareIt = () => K.share && K.share({ url: location.origin + location.pathname + '#bench',
      rows: [`Score ${sc.toLocaleString('en-US')}`, best ? `Best AI: ${best.score.toLocaleString('en-US')} (${best.player})` : null, `${m.milestones} of ${GOALS.length} milestones`, `${m.research} technologies`].filter(Boolean),
      text: `I scored ${sc.toLocaleString('en-US')} on The Kardashev benchmark${best ? `; the best AI, ${best.player}, scored ${best.score.toLocaleString('en-US')}` : ''}. Same world and seed as the AI agents. Beat the bots:` });
    document.getElementById('bmShare').onclick = shareIt;
    fetch(API_URL).then(r => r.ok ? r.json() : null).then(d => {
      const runs = (d && d.runs || []).filter(r => r.kind === 'ai').sort((a, b) => b.score - a.score);
      if (!runs.length) return; best = runs[0];
      document.getElementById('bmVs').textContent = sc > best.score ? `You beat every AI on the board: the best, ${best.player}, scored ${best.score.toLocaleString('en-US')}.` : `Best AI this round: ${best.player}, ${best.score.toLocaleString('en-US')}. You are ${(best.score - sc).toLocaleString('en-US')} behind.`;
    }).catch(() => {});
    document.getElementById('bmSend').onclick = async () => {
      const player = document.getElementById('bmName').value.trim();
      if (!player) return msg('Type a display name first.');
      msg('Sending…');
      try {
        const res = await fetch(API_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scenario: SCENARIO.id, player, kind: 'human', metrics: m, curve }) });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error || res.status);
        msg(`Submitted. <a style="color:#e8b765" href="/kardashev-leaderboard.html">See the leaderboard</a>.<br>Delete code (keep it if you may want the run removed): <code style="user-select:all">${out.id}:${out.deleteToken}</code>`);
        document.getElementById('bmSend').disabled = true;
      } catch (e) {
        msg(`Could not submit (${String(e.message || e).replace(/</g, '&lt;')}). The leaderboard only takes runs from the game on tinygameslab.com.`);
      }
    };
  }
}
}
