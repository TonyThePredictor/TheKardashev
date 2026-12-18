// The information budget: how a tool result is shown to an agent.
//
// Every harness (bench/server.mjs + play.mjs, mcp/server.mjs, agent-claude.mjs) shows results through
// present(), so an agent reads about the same amount whichever way it plays. Nothing the game knows is
// hidden: a terse view is the default and `"detail": true` on any call shows the result in full.
//   1. headline: at most one line before the result, the most urgent thing first
//      (buildings lost, a raid, power out, then a reminder, then where a batch stopped)
//   2. terse defaults: an argument schema only when the arguments were wrong, a one-line budget,
//      state's production table and look's building list as short lines
//   3. a cap: a result body over CAP characters is cut down, saying how to see the rest
// Game rules, scoring and replays are untouched: only the text an agent reads changes.

export const CAP = 2000;
// tools whose whole point is long text the agent asked for: never cut
const UNCAPPED = new Set(['kardashev_manual', 'kardashev_recipes', 'kardashev_guide', 'kardashev_blueprint_capture']);
// the tools that make up nearly all play (13-14 tools made 95% of calls in round 3): listed first, with arguments
export const CORE_TOOLS = ['state', 'look', 'walk', 'mine', 'craft', 'place', 'insert', 'take', 'collect', 'feed', 'inspect', 'supply', 'research', 'set_recipe', 'wait', 'batch', 'plan_row', 'build_planned', 'manual'].map(t => 'kardashev_' + t);

export const DETAIL_ARG = { type: 'boolean', description: 'optional: show the result in full (results are shortened by default)' };

const len = o => (JSON.stringify(o) || '').length;
const cut = (s, n) => (s = String(s || '')).length <= n ? s : s.slice(0, n - 1).trimEnd() + '…';

// does this error come from the arguments (then the agent needs the tool's schema), or from the world?
const ARG_ERROR = /\bunknown (tool|item|recipe|topic|building|tech|type|kind|planet|argument)|\bmissing\b|\brequired\b|\bgive (a|an|x|the|it|one|steps|both)\b|must be|expected|not a (number|valid|known)|did you mean|is not an? (item|id|argument)|Topics:|steps: give/i;
function schemaInputError(schema, input) {
  if (!schema || !schema.properties) return null;
  for (const k of schema.required || []) if (input[k] === undefined) return 'missing ' + k;
  for (const k of Object.keys(input)) if (!(k in schema.properties) && k !== 'detail') return 'unknown argument ' + k;
  for (const [k, p] of Object.entries(schema.properties)) {
    const v = input[k]; if (v === undefined) continue;
    if (p.enum && !p.enum.includes(v)) return k + ' is not one of its values';
    if ((p.type === 'integer' || p.type === 'number') && typeof v !== 'number') return k + ' must be a number';
  }
  return null;
}
// an argument schema, short: long id lists become a count and a pointer
export function shortSchema(schema) {
  if (!schema || !schema.properties) return schema;
  const props = {};
  for (const [k, p] of Object.entries(schema.properties)) {
    if (k === 'note' || k === 'detail') continue;
    const q = { ...p };
    if (Array.isArray(q.enum) && q.enum.length > 12) q.enum = `${q.enum.length} ids, e.g. ${q.enum.slice(0, 6).join(', ')} (kardashev_item_info lists every item)`;
    if (q.items && q.items.properties) q.items = shortSchema(q.items);
    props[k] = q;
  }
  return { ...schema, properties: props };
}

// a building as one line: "assembler 127,104 3x3 north noinput recipe green-science holds iron-gear 2"
const bLine = b => {
  const bits = [b.type, `${b.x},${b.y}`];
  if (b.w > 1 || b.h > 1) bits.push(`${b.w}x${b.h}`);
  if (b.dir && b.dir !== 'north') bits.push(b.dir);
  if (b.status) bits.push(b.status);
  if (b.recipe) bits.push('recipe ' + b.recipe);
  const held = { ...(b.contents || {}) };
  for (const k of ['fuel', 'input', 'output']) if (b[k] && b[k].item) bits.push(`${k} ${b[k].item} ${b[k].n}`);
  if (Object.keys(held).length) bits.push('holds ' + Object.entries(held).map(([i, n]) => `${i} ${n}`).join(', '));
  if (b.pipes && b.pipes.networks && b.pipes.networks.length) bits.push('pipes ' + b.pipes.networks.map(n => n.fluid || n.id || '?').join('/'));
  return bits.join(' ');
};

// the per-tool terse views (detail: true skips them)
const TERSE = {
  kardashev_state(r, seen) {
    const o = { ...r };
    if (o.progress && typeof o.progress === 'object') {
      const p = { ...o.progress };
      if (Array.isArray(p.production10m)) p.production10m = p.production10m.length ? p.production10m.map(x => `${x.item} ${x.madePerMin}/${x.usedPerMin}`).join(', ') + ' (made/used per min)' : 'nothing made yet';
      if (Array.isArray(p.falling)) p.falling = p.falling.length ? p.falling.map(x => `${x.item} ${x.netPerMin}/min (${x.inPockets} in pockets)`).join(', ') : 'none';
      o.progress = p;
    }
    if (o.research && typeof o.research === 'object') {
      const rs = { ...o.research };
      if (Array.isArray(rs.done)) rs.done = rs.done.length ? `${rs.done.length}: ${rs.done.join(', ')}` : 'none';
      if (Array.isArray(rs.available)) rs.available = rs.available.join(', ');
      o.research = rs;
    }
    if (o.inventory && typeof o.inventory === 'object') o.inventory = Object.entries(o.inventory).map(([i, n]) => `${i} ${n}`).join(', ') || 'empty';
    for (const k of ['flight', 'ai', 'cave']) if (o[k] === null) delete o[k];
    if (Array.isArray(o.colonies) && o.colonies.length === 1) delete o.colonies;
    if (Array.isArray(o.craftingQueue) && !o.craftingQueue.length) delete o.craftingQueue;
    return o;
  },
  kardashev_look(r, seen) {
    const o = { ...r };
    // the legend never changes: once a run, then on request
    if (o.legend) { if (seen.legend) { delete o.legend; o.legendNote = 'legend as in your first look (add "detail": true to see it again)'; } else seen.legend = true; }
    if (Array.isArray(o.buildings)) o.buildings = o.buildings.map(bLine);
    return o;
  },
};
// news: a note repeated on several items is kept once
function terseNews(news) {
  if (!Array.isArray(news)) return news;
  const notes = new Set();
  return news.map(n => {
    if (!n || !n.note) return n;
    if (notes.has(n.note)) { const { note, ...rest } = n; return rest; }
    notes.add(n.note); return n;
  });
}

// cut the largest list or text in a body until it fits the cap
function capBody(o, cap) {
  let size = len(o), guard = 0, cuts = 0;
  while (size > cap && guard++ < 40) {
    let best = null;
    const visit = (obj, depth) => {
      for (const [k, v] of Object.entries(obj)) {
        if (k === 'ok' || k === 'error' || k === 'reminder' || k === '_bench' || k === 'briefing' || k === 'ignored' || k === 'beyondThisMap' || k === 'theirLand') continue;
        const s = len(v);
        if ((Array.isArray(v) && v.length > 1) || (typeof v === 'string' && v.length > 200)) { if (!best || s > best.s) best = { obj, k, s }; }
        else if (v && typeof v === 'object' && depth < 2) visit(v, depth + 1);
      }
    };
    visit(o, 0);
    if (!best) break;
    const v = best.obj[best.k];
    if (Array.isArray(v)) {
      const real = v.filter(x => !(typeof x === 'string' && x.startsWith('…+'))), was = v.__total || real.length;
      const keep = Math.max(1, Math.floor(real.length * 0.6));
      const arr = real.slice(0, keep); arr.push(`…+${was - keep} more (add "detail": true to see all)`);
      Object.defineProperty(arr, '__total', { value: was, enumerable: false });
      best.obj[best.k] = arr;
    } else best.obj[best.k] = cut(v, Math.max(200, Math.floor(v.length * 0.6))) + ' (add "detail": true for all)';
    cuts++; size = len(o);
  }
  return cuts;
}

const plainCopy = o => JSON.parse(JSON.stringify(o));

// the one line an agent should not miss, picked by rank
export function headline(r) {
  if (!r || typeof r !== 'object') return null;
  const news = [...(r.news || []), ...(Array.isArray(r.results) ? r.results.flatMap(s => s.news || []) : [])];
  const items = [];
  for (const n of news) {
    if (n.type === 'buildings-lost') items.push([0, `LOST ${n.n} building${n.n === 1 ? '' : 's'} (${Object.entries(n.byType || {}).map(([t, k]) => `${k} ${t}`).join(', ')})${n.which ? ': ' + n.which : ' near ' + (n.near || []).slice(0, 3).join(' ')} (${n.cause})`]);
    else if (n.type === 'raid') items.push([1, 'RAID: ' + (n.note || 'raiders are coming')]);
    else if (n.type === 'power-out') items.push([2, 'POWER OUT: ' + n.why]);
    else if (n.type === 'rival-state' && n.to === 'war') items.push([1, 'WAR: the rival is now at war with you (kardashev_rivals)']);
    else if (n.type === 'their-land') items.push([3.6, 'IN THEIR LAND: ' + n.note]);
  }
  // a new age or a system that just opened: its briefing is in the result (never cut)
  const brief = [...(r.briefing || []), ...(Array.isArray(r.results) ? r.results.flatMap(s => s.briefing || []) : [])];
  if (brief.length) items.push([2.5, 'NEW: ' + brief.map(b => b.title).join('; ') + '. Read the briefing in this result (kardashev_manual repeats each topic).']);
  // a reminder is shown whole, here only (present() takes it out of the body)
  if (r.reminder) items.push([3, 'REMINDER (answer it in your next note): ' + r.reminder]);
  // an argument the tool does not take: the call did not do what was meant
  const ign = [r.ignored, ...(Array.isArray(r.results) ? r.results.map(s => s && s.ignored) : [])].filter(Boolean);
  if (ign.length) items.push([3.5, 'IGNORED ARGUMENT: ' + ign.join('; ')]);
  // a building placed inside a rival's land (it costs relations for as long as it stands)
  const land = [r.theirLand, ...(Array.isArray(r.results) ? r.results.map(s => s && s.theirLand) : [])].filter(t => t && / inside /.test(t));
  if (land.length) items.push([3.7, 'IN THEIR LAND: ' + land[0] + (land.length > 1 ? ` (and ${land.length - 1} more placed there in this batch)` : '')]);
  // a line that left tiles empty still counts as placed: the gaps break belts and pipes quietly
  const gaps = [r, ...(Array.isArray(r.results) ? r.results : [])].filter(s => s && s.ok !== false && Array.isArray(s.skipped) && s.skipped.length);
  if (gaps.length) { const sk = gaps.flatMap(s => s.skipped); items.push([3.8, `GAPS: the line left ${sk.length}${sk.length >= 8 ? '+' : ''} tile${sk.length === 1 ? '' : 's'} empty: ` + sk.slice(0, 4).map(k => `${k.x},${k.y} (${cut(k.why, 70)})`).join('; ')]); }
  if (Array.isArray(r.results) && r.ok === false && r.stoppedAt) {
    const s = r.results[r.results.length - 1] || {};
    items.push([4, `BATCH STOPPED at step ${r.stoppedAt} of ${r.of} (${String(s.tool || '').replace('kardashev_', '')}): ${s.error || 'failed'}`]);
  }
  // keepGoing: every step ran; name the ones that failed
  if (Array.isArray(r.results) && r.ok === false && Array.isArray(r.failed) && r.failed.length) {
    const f = r.failed.map(n => r.results.find(x => x && x.step === n) || { step: n });
    items.push([4, `BATCH: ${f.length} of ${r.of} steps failed: ` + f.slice(0, 3).map(x => `step ${x.step} (${String(x.tool || '').replace('kardashev_', '')}): ${cut(x.error || 'failed', 90)}`).join('; ') + (f.length > 3 ? `; +${f.length - 3} more` : '')]);
  }
  if (!items.length) return null;
  items.sort((a, b) => a[0] - b[0]);
  const [rank, line] = items[0], more = items.length - 1;
  // the reminder is never cut; when something more urgent leads, it follows on a second line
  const rem = rank < 3 && items.find(i => i[0] === 3);
  return cut(line, rank === 3 ? 2000 : 320) + (rem ? '\n' + rem[1] : '') + (more - (rem ? 1 : 0) > 0 ? ` (+${more - (rem ? 1 : 0)} more below)` : '');
}

// the budget in one line
export const benchLine = ({ gameSeconds, clock, maxGameSeconds, milestones, calls, budgetLeft }) =>
  budgetLeft.stall || maxGameSeconds >= 1e7
    ? `+${+(gameSeconds || 0).toFixed(1)} s · clock ${Math.round(clock)} s, no time limit · ${budgetLeft.gameSeconds} s left to reach the next milestone · ${milestones} milestones · call ${calls}`
    : `+${+(gameSeconds || 0).toFixed(1)} s · clock ${Math.round(clock)} of ${maxGameSeconds} s · ${budgetLeft.actions} actions and ${budgetLeft.gameSeconds} s left · ${milestones} milestones · call ${calls}`;

// result: the game's result; ctx: { tool, input, schema, bench (string or object), seen (per-run memory) }
// returns { headline, body, map, text } where text is exactly what a terminal agent reads
export function present(result, { tool, input = {}, schema, bench, seen = {}, cap = CAP } = {}) {
  let o = result && typeof result === 'object' ? plainCopy(result) : { ok: true, result };
  const detail = input && input.detail === true;
  const head = headline(o);
  // the reminder lives in the headline only, so it is read once and first
  if (head && o.reminder) { delete o.reminder; if (Array.isArray(o.results)) o.results = o.results.map(x => { if (!x || !x.reminder) return x; const { reminder, ...rest } = x; return rest; }); }
  // the argument schema only when the arguments were what went wrong
  if (o.ok === false && tool !== 'kardashev_batch' && schema) {
    const argErr = schemaInputError(schema, input || {}) || (ARG_ERROR.test(String(o.error || '')) ? 'argument' : null);
    if (argErr || detail) o.usage = detail ? schema : shortSchema(schema);
  }
  // briefings from a batch's steps are lifted to the top, so they are read once and whole
  if (Array.isArray(o.results) && o.results.some(x => x && x.briefing)) {
    o.briefing = [...(o.briefing || []), ...o.results.flatMap(x => (x && x.briefing) || [])];
    o.results = o.results.map(x => { if (!x || !x.briefing) return x; const { briefing, ...rest } = x; return rest; });
  }
  let map = null;
  if (Array.isArray(o.map)) { map = o.map; delete o.map; }
  if (!detail) {
    if (TERSE[tool]) o = TERSE[tool](o, seen);
    if (o.news) o.news = terseNews(o.news);
    if (Array.isArray(o.results)) o.results = o.results.map(s => {
      let x = s; if (x && TERSE[x.tool] && x.ok !== false) x = TERSE[x.tool](x, seen);
      if (x && x.news) x = { ...x, news: terseNews(x.news) };
      if (x && Array.isArray(x.map)) { map = x.map; x = { ...x }; delete x.map; }
      return x;
    });
    // a briefing is never cut and does not count against the cap
    const brief = o.briefing; delete o.briefing;
    if (!UNCAPPED.has(tool) && capBody(o, cap)) o.shortened = `cut to fit ${cap} characters; add "detail": true to see it all`;
    if (brief) o.briefing = brief;
  }
  // the headline rides on the budget line too: scripts that keep only _bench (or skip a first line that is not JSON) still see it
  if (bench !== undefined) o._bench = head && typeof bench === 'string' ? bench + ' · ALERT: ' + head.replace(/\n/g, ' / ') : head && bench && typeof bench === 'object' ? { ...bench, alert: head } : bench;
  const text = (head ? head + '\n' : '') + (map ? map.join('\n') + '\n' : '') + JSON.stringify(o);
  return { headline: head, body: o, map, text };
}

// the free tool list, short: core tools with their arguments, the rest by name
// open: the names of the tools open now (Game.openTools); the others are not listed
export function toolIndex(tools, open) {
  if (open) tools = tools.filter(t => open.has(t.name));
  const byName = new Map(tools.map(t => [t.name, t]));
  const args = t => Object.entries((t.inputSchema && t.inputSchema.properties) || {}).filter(([k]) => k !== 'note' && k !== 'detail')
    .map(([k, p]) => k + ((t.inputSchema.required || []).includes(k) ? '' : '?')).join(', ');
  const firstLine = d => cut(String(d || '').split(/(?<=\.)\s/)[0], 160);
  const core = CORE_TOOLS.filter(n => byName.has(n)).map(n => { const t = byName.get(n); return `${n.replace('kardashev_', '')}(${args(t)}): ${firstLine(t.description)}`; });
  const rest = tools.filter(t => !CORE_TOOLS.includes(t.name)).map(t => t.name.replace('kardashev_', ''));
  return { core, more: rest.join(', '), how: 'help <tool> shows one tool in full (free). Every tool also takes "note" (your reason, kept in the log) and "detail": true (the result in full). More tools are listed as their systems open (research, a new age, first contact).' };
}

// what an agent read over a run: kept in the run summary beside the score
export class LoadMeter {
  constructor() { this.calls = 0; this.chars = 0; this.max = 0; this.cut = 0; this.byTool = {}; }
  add(tool, text, cutDown) {
    const n = text.length; this.calls++; this.chars += n; this.max = Math.max(this.max, n); if (cutDown) this.cut++;
    const t = (this.byTool[tool.replace('kardashev_', '')] ||= { calls: 0, chars: 0 }); t.calls++; t.chars += n;
  }
  summary() { return { calls: this.calls, chars: this.chars, perCall: this.calls ? Math.round(this.chars / this.calls) : 0, maxCall: this.max, cutToCap: this.cut, byTool: this.byTool }; }
}
