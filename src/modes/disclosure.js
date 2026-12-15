// ============================================================
// Progressive disclosure: what a player and an agent are told, and when.
// Each system (a manual topic) opens when the research, age or event that brings it happens.
// Then, once:
//   - an agent gets a briefing in its next tool result (the topic's tips, its new tools), and
//     locked systems' tools stay out of tool lists until then (still callable: a call says what opens them);
//   - a player gets a card naming the new system.
// A new age brings an age briefing: what the age is about, what ends it, the next milestones.
// The texts are the manual's (manual.js, from llms.txt), so nothing is written twice.
// Nothing here touches the simulation: G.codex only records what was told.
// ============================================================
'use strict';
{
const K = window.KARDASHEV, { G } = K;
const done = id => !!G.tech.done[id];
const techName = id => (TECH[id] ? `${TECH[id].name} (${id})` : id);
const ageIdx = id => AGES.findIndex(a => a.id === id);
const anyContact = () => Object.values(G.rivals || {}).some(r => r && r.contact);
const climateFelt = () => (G.worlds || []).some(w => climateOf(w) >= 5) || SHORTCUTS.some(s => done(s.id));

// when each system opens: open(G) -> bool, and how a locked one is opened, in words
const SYSTEMS = {
  basics:     { title: 'Basics: mining, smelting, machines', start: true },
  // told in full when the first machine that wants feeding is down (a workshop, an assembler or a lab), not in the pile at the start
  belts:      { title: 'Belts and inserters', start: true, brief: () => ['workshop', 'assembler', 'lab', 'inserter', 'burner-inserter'].some(t => (G.stats.built[t] || 0) > 0) },
  research:   { title: 'Research and science packs', start: true },
  power:      { title: 'Power: boilers, engines and poles', start: true },
  fluids:     { title: 'Fluids and pipes', start: true, short: true },
  caves:      { title: 'Caves: digging down', start: true, short: true },
  blueprints: { title: 'Blueprints and plans', start: true, short: true },
  ruins:      { title: 'Thren ruins and relics', start: true, short: true },
  rivals:     { title: 'Rivals: the people next door', open: anyContact, how: 'opens at first contact with a rival people' },
  climate:    { title: 'Climate damage, storms and shortcuts', open: climateFelt, how: 'opens when climate damage reaches 5% or a shortcut research (Forced draught, Gas venting...) is done' },
  people:     { title: 'People: homes, food, workers', tech: ['housing'] },
  oil:        { title: 'Oil, the distiller and chemistry', tech: ['oil-wells', 'oil-processing'] },
  trains:     { title: 'Trains', tech: ['railways'] },
  signals:    { title: 'Signal wiring', tech: ['signal-wiring'] },
  nuclear:    { title: 'Nuclear power', tech: ['nuclear-power', 'cold-fusion'] },
  ai:         { title: 'Machine minds', tech: ['machine-learning'] },
  space:      { title: 'Space programme', tech: ['rocket-silo'] },
  planets:    { title: 'The other planets', tech: ['rocket-silo'], age: 'space' },
  platforms:  { title: 'Orbital platforms', tech: ['orbital-platforms'] },
  galaxy:     { title: 'The galaxy', tech: ['star-lifting', 'seed-ships'], age: 'galactic' },
  beyond:     { title: 'Beyond', age: 'beyond' },
};
for (const s of Object.values(SYSTEMS)) {
  if (s.start) s.open = () => true;
  else if (s.tech || s.age) {
    // open with any of its research, or once its age has come
    s.open = () => (s.tech || []).some(done) || (!!s.age && G.age >= ageIdx(s.age));
    s.how = [s.tech ? 'opens with research ' + s.tech.map(techName).join(' or ') : null, s.age ? (s.tech ? 'or ' : 'opens ') + 'in the ' + AGES[ageIdx(s.age)].name : null].filter(Boolean).join(' ');
  }
}
// the tools that belong to a system that is not open from the start (the rest are always listed;
// kardashev_planets too: the other planets are in the sky from the first day)
const TOOL_SYSTEM = {
  kardashev_rivals: 'rivals', kardashev_diplomacy: 'rivals',
  kardashev_climate: 'climate', kardashev_shortcut: 'climate',
  kardashev_people: 'people',
  kardashev_train: 'trains',
  kardashev_wire: 'signals', kardashev_logic: 'signals',
  kardashev_silo_settings: 'space', kardashev_launch: 'space',
  kardashev_travel: ['planets', 'platforms', 'galaxy'],
  kardashev_platforms: 'platforms', kardashev_platform_fly: 'platforms', kardashev_platform_route: 'platforms',
  kardashev_galaxy: 'galaxy', kardashev_seed: 'galaxy',
  kardashev_megaprojects: ['beyond', 'galaxy'],
};
// a few tools open with their own research rather than their system
const TOOL_TECH = { kardashev_request: ['drones'], kardashev_set_filter: ['sorting-inserters'], kardashev_splitter: ['logistics'] };

const isOpen = id => { const s = SYSTEMS[id]; try { return !s || s.open(); } catch (e) { return false; } };
function toolOpen(name) {
  if (TOOL_TECH[name]) return TOOL_TECH[name].some(done);
  const sys = TOOL_SYSTEM[name];
  return !sys || [].concat(sys).some(isOpen);
}
// why a tool is not listed yet, in words an agent can act on
function toolLock(name) {
  if (toolOpen(name)) return null;
  if (TOOL_TECH[name]) return `${name} is not open yet: it opens with research ${TOOL_TECH[name].map(techName).join(' or ')}.`;
  const sys = [].concat(TOOL_SYSTEM[name])[0], s = SYSTEMS[sys];
  return `${name} belongs to ${s.title}, which is not open yet: it ${s.how}.`;
}

// the next milestones, as a person sees them on the goal card
const nextGoals = n => GOALS.slice(G.goal, G.goal + n).map((g, i) => `${G.goal + i + 1}. ${g.name}: ${g.hint}`);
function ageBriefing() {
  const a = AGES[G.age] || AGES[0], next = AGES[G.age + 1];
  const ender = next && TECHS.find(t => t.age === next.id);
  return { kind: 'age', id: a.id, title: `Age ${G.age + 1} of ${AGES.length}: ${a.name}`,
    text: [a.blurb, ender ? `The age ends with research ${techName(ender.id)}, which opens the ${next.name}.` : null].filter(Boolean).join(' '),
    nextMilestones: nextGoals(5) };
}
function systemBriefing(id) {
  const s = SYSTEMS[id], tips = (typeof MANUAL_TIPS === 'object' && MANUAL_TIPS[id]) || [];
  const tools = Object.keys(TOOL_SYSTEM).filter(t => [].concat(TOOL_SYSTEM[t]).includes(id));
  // a system that is open from the start but not needed in the first hour is told in one sentence
  const text = s.short ? String(tips[0] || '').split(/(?<=\.)\s/)[0] : tips.join(' ');
  return { kind: 'system', id, title: s.title, text, ...(tools.length ? { tools } : {}), more: `kardashev_manual {"topic":"${id}"} repeats this with its buildings` };
}

// What is newly open since the last look: briefings, once each. Records them in G.codex.
// G.codex = { age: <index told>, topics: [...], tools: [...] }
K.disclose = () => {
  if (!G.tech) return [];
  const c = G.codex || (G.codex = { age: -1, topics: [], tools: [] }), out = [];
  if (c.age !== G.age) { c.age = G.age; out.push(ageBriefing()); }
  for (const id of Object.keys(SYSTEMS)) if (!c.topics.includes(id) && isOpen(id) && (!SYSTEMS[id].brief || SYSTEMS[id].brief())) { out.push(systemBriefing(id)); c.topics.push(id); }
  // a tool that opens with its own research is announced on its own
  for (const t of Object.keys(TOOL_TECH)) if (!c.tools.includes(t) && toolOpen(t)) { c.tools.push(t); out.push({ kind: 'tool', id: t, title: 'New tool: ' + t, text: (K.tools.find(x => x.name === t) || {}).description || '' }); }
  if (out.length && K.registerNewTools) K.registerNewTools();
  return out;
};
// for players: a card for each system that opens mid-game (the first hour has its own guide)
K.discloseCards = () => {
  if (!G.codex) { K.disclose(); return []; } // a new or loaded game: what is open now is known, not announced
  return K.disclose().filter(b => b.kind === 'system' && !SYSTEMS[b.id].start); // the first hour's guide covers the start systems
};
K.toolOpen = toolOpen; K.toolLock = toolLock;
if (K.registerNewTools) K.registerNewTools();
K.systems = () => Object.fromEntries(Object.entries(SYSTEMS).map(([id, s]) => [id, { title: s.title, open: isOpen(id), ...(isOpen(id) ? {} : { how: s.how }) }]));
}
