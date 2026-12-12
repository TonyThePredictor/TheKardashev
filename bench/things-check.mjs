// Checks progressive disclosure of things (sim.js itemKnown / itemNext / techShown): node bench/things-check.mjs
// An agent, like a player, is told only about the buildings, items and research it has met: one step ahead
// (what research it can start now brings) by name only; anything further on answers like an id that
// does not exist, and no tool schema lists the whole catalogue.
import assert from 'node:assert/strict';
import { Game } from './game.mjs';

const g = await Game.open();
let n = 0; const ok = (name, c, detail = '') => { assert.ok(c, name + ' ' + detail); n++; console.log('ok  ' + name); };
await g.start(20261205);
await g.call('kardashev_wait', { seconds: 2 });
const call = async (t, a = {}) => (await g.call(t, a)).result;

// tool schemas: no enum of items or recipes (that would be the whole catalogue)
const tools = await g.tools(), big = tools.flatMap(t => Object.entries((t.inputSchema && t.inputSchema.properties) || {}).filter(([, p]) => Array.isArray(p.enum) && p.enum.length > 12).map(([k]) => t.name + '.' + k));
ok('no tool schema lists every item or recipe', !big.length, big.join(', '));

// items
const furnace = await call('kardashev_item_info', { item: 'stone-furnace' });
ok('a start building is described in full', furnace.ok && furnace.about && furnace.building);
const silo = await call('kardashev_item_info', { item: 'rocket-silo' });
ok('a far-off building answers like an unknown id', !silo.ok && /unknown item rocket-silo/.test(silo.error) && !/research/.test(silo.error), silo.error);
const asm = await call('kardashev_item_info', { item: 'assembler' });
ok('a building one research away gives its name and that research only', asm.ok && asm.name && /Automation/.test(asm.notOpenYet) && !asm.about && !asm.building, JSON.stringify(asm));
const hint = await call('kardashev_craft', { recipe: 'rocket' });
ok('a mistyped id is never answered with an unmet one', !hint.ok && !/rocket-silo|rocket-fuel|rocket-control/.test(hint.error), hint.error);
const place = await call('kardashev_place', { item: 'fusion-reactor', x: 1, y: 1 });
ok('placing an unmet building answers like an unknown id', !place.ok && /unknown item/.test(place.error), place.error);

// research
const tech = await call('kardashev_manual', { topic: 'tech' }), all = await g.page.evaluate(() => TECHS.length);
ok(`the manual lists only the research that can be seen (${tech.research.length} of ${all})`, tech.research.length < all / 3 && /more research/.test(tech.furtherOn || ''));
ok('research whose needs are done is listed', tech.research.some(t => t.id === 'automation') && !tech.research.some(t => t.id === 'rocket-silo'));
const far = await call('kardashev_manual', { topic: 'tech', id: 'rocket-silo' });
ok('far research answers like an unknown id', !far.ok);
const farR = await call('kardashev_research', { tech: 'rocket-silo' });
ok('picking far research answers like an unknown id', !farR.ok && /unknown technology/.test(farR.error), farR.error);

// manual
const goal = await call('kardashev_manual', { topic: 'goal' }), goals = await g.page.evaluate(() => GOALS.length);
ok(`the goal topic lists the next few milestones, not all ${goals}`, goal.milestones.length <= 4 && /more/.test(goal.laterMilestones || ''));
const top = await call('kardashev_manual');
ok('closed systems are a count in the topic list', !top.topics.oil && !top.topics.galaxy && /more topics/.test(top.laterTopics || ''));
const oil = await call('kardashev_manual', { topic: 'oil' });
ok('a closed system\'s topic says only what opens it', oil.ok && oil.notOpenYet && !oil.text && !oil.buildings, JSON.stringify(oil));
const basics = await call('kardashev_manual', { topic: 'basics' });
ok('a topic lists only met buildings (and next ones by name)', (basics.buildings || []).every(b => b.about || b.notOpenYet));
const toolsTopic = await call('kardashev_manual', { topic: 'tools' });
ok('tool notes of closed systems stay out', !toolsTopic.text.some(l => /kardashev_galaxy|kardashev_megaprojects/.test(l)));

// research brings things into view
await g.page.evaluate(() => { techDone('automation'); });
const asm2 = await call('kardashev_item_info', { item: 'assembler' });
ok('after its research a building is described in full', asm2.ok && asm2.about && asm2.building);
const tech2 = await call('kardashev_manual', { topic: 'tech' });
ok('after a research the next research shows', tech2.research.length > tech.research.length && tech2.research.some(t => t.id === 'logistic-science'));

// holding something is meeting it
await g.page.evaluate(() => { G.inv['fusion-reactor'] = 1; });
const held = await call('kardashev_item_info', { item: 'fusion-reactor' });
ok('a building in your pockets is described, however far off', held.ok && held.building);

console.log(`${n} checks passed`);
await g.close();
