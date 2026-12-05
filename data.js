// ============================================================
// THE KARDASHEV — data tables
// Everything the game knows about lives here, so later ages
// (industrial, computer, space, ...) add rows, not new systems.
// ============================================================
'use strict';

// The age ladder. Only 'steam' is playable in this prototype.
// k = Kardashev index the age is themed around (display only for now).
const AGES = [
  { id: 'steam',      name: 'Steam Age',             blurb: 'Coal, iron and the first engines.', playable: true },
  { id: 'industrial', name: 'Industrial Age',        blurb: 'Steel, oil and electric everything.' },
  { id: 'computer',   name: 'Computer Age',          blurb: 'Silicon, logic and self-running factories.' },
  { id: 'space',      name: 'Space Age',             blurb: 'Rockets. Colonization missions unlock here.' },
  { id: 'solar',      name: 'Solar System Age',      blurb: 'Industry on every planet of the home system.' },
  { id: 'galactic',   name: 'Galactic Age',          blurb: 'Star lifting and interstellar logistics.' },
  { id: 'beyond',     name: 'Beyond',                blurb: 'Clusters, voids and stranger physics.' },
  { id: 'heatdeath',  name: 'Heat Death',            blurb: 'The last useful joule in the universe.' },
];

// Bodies visible in the sky from the start. Colonization needs the Space Age.
const PLANETS = [
  { id: 'home',   name: 'Ember',   color: '#6f9a4e', r: 9,  orbit: 70,  home: true },
  { id: 'ashen',  name: 'Ashen',   color: '#c46a3c', r: 6,  orbit: 40 },
  { id: 'velm',   name: 'Velm',    color: '#7fb5c9', r: 7,  orbit: 100 },
  { id: 'gorr',   name: 'Gorr',    color: '#c9a86b', r: 13, orbit: 140 },
  { id: 'nix',    name: 'Nix',     color: '#9aa3c9', r: 5,  orbit: 172 },
];

// Items. fuel = joules per item. stack = max per stack.
const ITEMS = {
  'wood':            { name: 'Wood',               stack: 100, fuel: 2e6 },
  'coal':            { name: 'Coal',               stack: 50,  fuel: 4e6 },
  'stone':           { name: 'Stone',              stack: 50 },
  'iron-ore':        { name: 'Iron ore',           stack: 50 },
  'copper-ore':      { name: 'Copper ore',         stack: 50 },
  'iron-plate':      { name: 'Iron plate',         stack: 100 },
  'copper-plate':    { name: 'Copper plate',       stack: 100 },
  'steel-plate':     { name: 'Steel plate',        stack: 100 },
  'stone-brick':     { name: 'Stone brick',        stack: 100 },
  'iron-gear':       { name: 'Iron gear wheel',    stack: 100 },
  'copper-cable':    { name: 'Copper cable',       stack: 200 },
  'circuit':         { name: 'Electronic circuit', stack: 200 },
  'red-science':     { name: 'Automation science', stack: 200 },
  'green-science':   { name: 'Logistic science',   stack: 200 },
  // placeables share their id with the building
  'chest':           { name: 'Wooden chest',       stack: 50,  place: 'chest' },
  'iron-chest':      { name: 'Iron chest',         stack: 50,  place: 'iron-chest' },
  'belt':            { name: 'Transport belt',     stack: 100, place: 'belt' },
  'fast-belt':       { name: 'Fast belt',          stack: 100, place: 'fast-belt' },
  'burner-inserter': { name: 'Burner inserter',    stack: 50,  place: 'burner-inserter' },
  'inserter':        { name: 'Inserter',           stack: 50,  place: 'inserter' },
  'fast-inserter':   { name: 'Fast inserter',      stack: 50,  place: 'fast-inserter' },
  'burner-drill':    { name: 'Burner mining drill',stack: 50,  place: 'burner-drill' },
  'electric-drill':  { name: 'Electric mining drill', stack: 50, place: 'electric-drill' },
  'stone-furnace':   { name: 'Stone furnace',      stack: 50,  place: 'stone-furnace' },
  'pole':            { name: 'Wooden pole',        stack: 50,  place: 'pole' },
  'offshore-pump':   { name: 'Offshore pump',      stack: 20,  place: 'offshore-pump' },
  'boiler':          { name: 'Boiler',             stack: 50,  place: 'boiler' },
  'steam-engine':    { name: 'Steam engine',       stack: 10,  place: 'steam-engine' },
  'lab':             { name: 'Lab',                stack: 10,  place: 'lab' },
  'assembler':       { name: 'Assembling machine', stack: 50,  place: 'assembler' },
  'assembler-2':     { name: 'Assembling machine 2', stack: 50, place: 'assembler-2' },
  'mine-stairs':     { name: 'Mine stairs',        stack: 20,  place: 'mine-stairs' },
  'mine-lift':       { name: 'Mine lift',          stack: 10,  place: 'mine-lift' },
  'newcomen-pump':   { name: 'Newcomen pump',      stack: 10,  place: 'newcomen-pump' },
  'timber-prop':     { name: 'Timber prop',        stack: 50,  place: 'timber-prop' },
  'landfill':        { name: 'Landfill',           stack: 100, tile: true },
};

// Buildings. kind decides behaviour. power: watts drawn when working.
// burner: true = burns fuel items; elec: true = needs the electric network.
const BUILD = {
  'chest':           { kind: 'chest',    w: 1, h: 1, slots: 16 },
  'iron-chest':      { kind: 'chest',    w: 1, h: 1, slots: 32 },
  'belt':            { kind: 'belt',     w: 1, h: 1, speed: 1.875, rot: true },
  'fast-belt':       { kind: 'belt',     w: 1, h: 1, speed: 3.75,  rot: true },
  'burner-inserter': { kind: 'inserter', w: 1, h: 1, rate: 0.6,  burner: true, power: 94e3, rot: true, color: '#5b4a3a' },
  'inserter':        { kind: 'inserter', w: 1, h: 1, rate: 0.83, elec: true, power: 13e3, rot: true, color: '#d9a62e' },
  'fast-inserter':   { kind: 'inserter', w: 1, h: 1, rate: 2.3,  elec: true, power: 46e3, rot: true, color: '#3f7fc4' },
  'burner-drill':    { kind: 'drill',    w: 2, h: 2, speed: 0.25, burner: true, power: 150e3, rot: true },
  'electric-drill':  { kind: 'drill',    w: 3, h: 3, speed: 0.5,  elec: true, power: 90e3, rot: true },
  'stone-furnace':   { kind: 'furnace',  w: 2, h: 2, speed: 1, burner: true, power: 90e3 },
  'pole':            { kind: 'pole',     w: 1, h: 1, reach: 7.5, supply: 2 },
  'offshore-pump':   { kind: 'pump',     w: 1, h: 1, rot: true },
  'boiler':          { kind: 'boiler',   w: 2, h: 2, burner: true, out: 1.8e6 },
  'steam-engine':    { kind: 'engine',   w: 2, h: 3, out: 0.9e6, rot: true },
  'lab':             { kind: 'lab',      w: 3, h: 3, elec: true, power: 60e3, speed: 1 },
  'assembler':       { kind: 'assembler',w: 3, h: 3, elec: true, power: 75e3, speed: 0.5 },
  'assembler-2':     { kind: 'assembler',w: 3, h: 3, elec: true, power: 150e3, speed: 0.75 },
  // link: placed as a pair, this layer and the one below
  'mine-stairs':     { kind: 'stairs',   w: 1, h: 1, link: true },
  'mine-lift':       { kind: 'lift',     w: 2, h: 2, link: true, elec: true, power: 40e3, rate: 6 },
  // a coal-fired beam engine that drains the cave it stands in
  'newcomen-pump':   { kind: 'mpump',    w: 2, h: 2, burner: true, power: 200e3, drain: 1.5 },
  'timber-prop':     { kind: 'prop',     w: 1, h: 1 },
};

// Recipes. by: hand / furnace / assembler. Hand recipes also run in assemblers.
const RECIPES = [
  { id: 'iron-gear',      out: { 'iron-gear': 1 },      in: { 'iron-plate': 2 }, t: 0.5 },
  { id: 'copper-cable',   out: { 'copper-cable': 2 },   in: { 'copper-plate': 1 }, t: 0.5 },
  { id: 'circuit',        out: { 'circuit': 1 },        in: { 'iron-plate': 1, 'copper-cable': 3 }, t: 0.5 },
  { id: 'stone-furnace',  out: { 'stone-furnace': 1 },  in: { 'stone': 5 }, t: 0.5 },
  { id: 'chest',          out: { 'chest': 1 },          in: { 'wood': 2 }, t: 0.5 },
  { id: 'iron-chest',     out: { 'iron-chest': 1 },     in: { 'iron-plate': 8 }, t: 0.5, tech: 'logistics' },
  { id: 'burner-drill',   out: { 'burner-drill': 1 },   in: { 'iron-gear': 3, 'iron-plate': 3, 'stone-furnace': 1 }, t: 2 },
  { id: 'belt',           out: { 'belt': 2 },           in: { 'iron-gear': 1, 'iron-plate': 1 }, t: 0.5 },
  { id: 'burner-inserter',out: { 'burner-inserter': 1 },in: { 'iron-gear': 1, 'iron-plate': 1 }, t: 0.5 },
  { id: 'inserter',       out: { 'inserter': 1 },       in: { 'circuit': 1, 'iron-gear': 1, 'iron-plate': 1 }, t: 0.5 },
  { id: 'pole',           out: { 'pole': 2 },           in: { 'wood': 1, 'copper-cable': 2 }, t: 0.5 },
  { id: 'offshore-pump',  out: { 'offshore-pump': 1 },  in: { 'circuit': 2, 'iron-gear': 1, 'iron-plate': 2 }, t: 0.5 },
  { id: 'boiler',         out: { 'boiler': 1 },         in: { 'stone-furnace': 1, 'iron-plate': 6 }, t: 0.5 },
  { id: 'steam-engine',   out: { 'steam-engine': 1 },   in: { 'iron-gear': 8, 'iron-plate': 15 }, t: 2 },
  { id: 'electric-drill', out: { 'electric-drill': 1 }, in: { 'circuit': 3, 'iron-gear': 5, 'iron-plate': 10 }, t: 2 },
  { id: 'lab',            out: { 'lab': 1 },            in: { 'circuit': 10, 'iron-gear': 10, 'belt': 4 }, t: 2 },
  { id: 'mine-stairs',    out: { 'mine-stairs': 1 },    in: { 'wood': 6, 'stone': 10 }, t: 1 },
  { id: 'mine-lift',      out: { 'mine-lift': 1 },      in: { 'wood': 10, 'iron-gear': 10, 'iron-plate': 20, 'circuit': 4 }, t: 2 },
  { id: 'newcomen-pump',  out: { 'newcomen-pump': 1 },  in: { 'stone-furnace': 1, 'iron-gear': 6, 'iron-plate': 10, 'wood': 4 }, t: 2 },
  { id: 'timber-prop',    out: { 'timber-prop': 2 },    in: { 'wood': 2 }, t: 0.5 },
  { id: 'landfill',       out: { 'landfill': 1 },       in: { 'stone': 20 }, t: 0.5 },
  { id: 'red-science',    out: { 'red-science': 1 },    in: { 'copper-plate': 1, 'iron-gear': 1 }, t: 5 },
  { id: 'assembler',      out: { 'assembler': 1 },      in: { 'circuit': 3, 'iron-gear': 5, 'iron-plate': 9 }, t: 0.5, tech: 'automation' },
  { id: 'fast-belt',      out: { 'fast-belt': 1 },      in: { 'iron-gear': 5, 'belt': 1 }, t: 0.5, tech: 'logistics' },
  { id: 'fast-inserter',  out: { 'fast-inserter': 1 },  in: { 'circuit': 2, 'inserter': 1, 'iron-plate': 2 }, t: 0.5, tech: 'fast-inserter' },
  { id: 'green-science',  out: { 'green-science': 1 },  in: { 'inserter': 1, 'belt': 1 }, t: 6, tech: 'logistic-science' },
  { id: 'assembler-2',    out: { 'assembler-2': 1 },    in: { 'steel-plate': 2, 'circuit': 3, 'iron-gear': 5, 'assembler': 1 }, t: 0.5, tech: 'automation-2' },
  // furnace recipes
  { id: 'iron-plate',     out: { 'iron-plate': 1 },     in: { 'iron-ore': 1 }, t: 3.2, by: 'furnace' },
  { id: 'copper-plate',   out: { 'copper-plate': 1 },   in: { 'copper-ore': 1 }, t: 3.2, by: 'furnace' },
  { id: 'stone-brick',    out: { 'stone-brick': 1 },    in: { 'stone': 2 }, t: 3.2, by: 'furnace' },
  { id: 'steel-plate',    out: { 'steel-plate': 1 },    in: { 'iron-plate': 5 }, t: 16, by: 'furnace', tech: 'steel' },
];
const RECIPE = Object.fromEntries(RECIPES.map(r => [r.id, r]));

// Research. cost = packs per unit, units = how many units, t = seconds per unit (per lab).
const TECHS = [
  { id: 'automation',       name: 'Automation',        cost: { 'red-science': 1 }, units: 10, t: 10, needs: [], text: 'Assembling machines craft for you.' },
  { id: 'logistics',        name: 'Logistics',         cost: { 'red-science': 1 }, units: 20, t: 10, needs: [], text: 'Fast belts and iron chests.' },
  { id: 'logistic-science', name: 'Logistic science',  cost: { 'red-science': 1 }, units: 40, t: 5,  needs: ['automation'], text: 'Green science packs.' },
  { id: 'steel',            name: 'Steel processing',  cost: { 'red-science': 1 }, units: 50, t: 5,  needs: ['automation'], text: 'Smelt iron plates into steel.' },
  { id: 'fast-inserter',    name: 'Fast inserter',     cost: { 'red-science': 1 }, units: 30, t: 10, needs: ['automation'], text: 'Inserters three times as quick.' },
  { id: 'automation-2',     name: 'Automation 2',      cost: { 'red-science': 1, 'green-science': 1 }, units: 40, t: 5, needs: ['logistic-science', 'steel'], text: 'Faster assembling machines.' },
  { id: 'industrial-revolution', name: 'Industrial Revolution', cost: { 'red-science': 1, 'green-science': 1 }, units: 100, t: 10,
    needs: ['automation-2', 'logistics', 'fast-inserter'], age: 'industrial', text: 'Ends the Steam Age. Opens the Industrial Age.' },
];
const TECH = Object.fromEntries(TECHS.map(t => [t.id, t]));

// Milestones guide the first hours and pay out small rewards.
// check(g) returns [current, target].
const GOALS = [
  { id: 'hand',    name: 'Gather by hand',     hint: 'Hold right mouse on stone, coal and trees.',
    check: g => [Math.min(10, g.stats.hand['stone'] || 0) + Math.min(10, g.stats.hand['coal'] || 0) + Math.min(8, g.stats.hand['wood'] || 0), 28], reward: { 'iron-plate': 10 } },
  { id: 'drill',   name: 'First automation',   hint: 'Place a burner drill on iron ore. Click it and add coal.',
    check: g => [g.stats.mined['iron-ore'] || 0, 10], reward: { 'burner-drill': 1 } },
  { id: 'smelt',   name: 'Iron from fire',     hint: 'Point a drill into a stone furnace: it feeds itself.',
    check: g => [g.stats.smelted['iron-plate'] || 0, 30], reward: { 'stone-furnace': 2 } },
  { id: 'copper',  name: 'Copper wire',        hint: 'Mine copper and smelt 20 copper plates.',
    check: g => [g.stats.smelted['copper-plate'] || 0, 20], reward: { 'copper-cable': 20 } },
  { id: 'deep',    name: 'Break ground',       hint: 'Craft mine stairs, place them, stand on them and press F. Dig rock with right mouse.',
    check: g => [g.stats.deepest || 0, 1], reward: { 'iron-plate': 20 } },
  { id: 'belts',   name: 'Things that move',   hint: 'Place 20 transport belts. Drag to lay a line.',
    check: g => [g.stats.built['belt'] || 0, 20], reward: { 'burner-inserter': 4 } },
  { id: 'steam',   name: 'Steam power',        hint: 'Offshore pump by water, then boiler, then steam engine, then a pole.',
    check: g => [g.power.peak > 0 ? 1 : 0, 1], reward: { 'pole': 10 } },
  { id: 'lab',     name: 'Science!',           hint: 'Build a lab on power, fill it with red science, press T.',
    check: g => [g.tech.done['automation'] ? 1 : 0, 1], reward: { 'red-science': 10 } },
  { id: 'autosci', name: 'Science that makes itself', hint: 'Assembling machines can craft red science.',
    check: g => [g.stats.assembled['red-science'] || 0, 50], reward: { 'assembler': 2 } },
  { id: 'haul',    name: 'Up the shaft',       hint: 'A powered mine lift carries items between layers. Inserters fill and empty it.',
    check: g => [g.stats.lifted || 0, 100], reward: { 'electric-drill': 2 } },
  { id: 'green',   name: 'Green light',        hint: 'Research Logistic science and automate it.',
    check: g => [g.stats.assembled['green-science'] || 0, 30], reward: { 'inserter': 10 } },
  { id: 'mw',      name: 'One megawatt',       hint: 'Run 1 MW at once. That is Kardashev 0.00.',
    check: g => [Math.min(1e6, g.power.peak), 1e6], fmt: 'power', reward: { 'steam-engine': 2 } },
  { id: 'indus',   name: 'Industrial Revolution', hint: 'Research the last steam age technology.',
    check: g => [g.tech.done['industrial-revolution'] ? 1 : 0, 1], reward: {} },
];

const STARTING_KIT = { 'burner-drill': 1, 'stone-furnace': 1, 'iron-plate': 8, 'wood': 4 };
// What the hotbar offers, in order. Keys 1..0.
const HOTBAR = ['belt', 'burner-inserter', 'inserter', 'burner-drill', 'electric-drill', 'stone-furnace', 'mine-stairs', 'chest', 'pole', 'assembler', 'lab',
  'mine-lift', 'newcomen-pump', 'timber-prop', 'landfill', 'offshore-pump', 'boiler', 'steam-engine', 'fast-belt', 'fast-inserter', 'iron-chest', 'assembler-2'];

// What each thing is and what it is for (tooltips, windows, agent tools).
const DESC = {
  'wood': 'Chopped from trees. Burns as fuel (2 MJ) and builds chests, poles, stairs and props.',
  'coal': 'The fuel of the Steam Age (4 MJ). Burned by drills, furnaces, boilers, burner inserters and Newcomen pumps.',
  'stone': 'From stone ore, boulders and digging. Makes furnaces, mine stairs, bricks and landfill.',
  'iron-ore': 'Smelt it in a stone furnace to get iron plates.',
  'copper-ore': 'Smelt it in a stone furnace to get copper plates.',
  'iron-plate': 'The basic metal. Most machines, gears and belts start here.',
  'copper-plate': 'Becomes copper cable, and goes into red science.',
  'steel-plate': 'Five iron plates smelted again. Needed for Assembling machine 2. Unlocked by Steel processing.',
  'stone-brick': 'Two stone smelted together. A building material for later ages.',
  'iron-gear': 'Two iron plates. Goes into almost every machine.',
  'copper-cable': 'Copper plate drawn into wire. Makes circuits and power poles.',
  'circuit': 'Iron plate and copper cable. The brains of inserters, pumps, labs and assemblers.',
  'red-science': 'Automation science pack. Labs consume it to research technology.',
  'green-science': 'Logistic science pack. Needed for later research. Make it in assemblers.',
  'chest': 'Stores 16 stacks of items. Inserters can fill it and empty it.',
  'iron-chest': 'Stores 32 stacks of items.',
  'belt': 'Moves items in the direction it faces, 7.5 a second. Drag to lay lines; corners form on their own.',
  'fast-belt': 'A belt twice as fast as the basic one.',
  'burner-inserter': 'Grabs items from the tile behind it and drops them in front. Burns coal and feeds itself from the fuel it handles.',
  'inserter': 'Grabs items from the tile behind it and drops them in front. Runs on electricity.',
  'fast-inserter': 'An electric inserter almost three times as quick.',
  'burner-drill': 'Mines the ore under it and drops it in front: on a belt, into a chest or straight into a furnace. Burns coal.',
  'electric-drill': 'A bigger, faster drill (3×3) that runs on electricity.',
  'stone-furnace': 'Smelts ore into plates. Burns coal or wood. A drill pointing into it feeds it.',
  'pole': 'Carries electricity. Powers machines in the 5×5 area around it and links to poles up to 7.5 tiles away.',
  'offshore-pump': 'Placed at the shore, facing water. Supplies water to a boiler that touches it.',
  'boiler': 'Burns fuel to boil water into steam for up to two steam engines that touch it.',
  'steam-engine': 'Turns steam into electricity: up to 900 kW. Needs a boiler touching it and a pole beside it.',
  'lab': 'Researches the selected technology by using up science packs. Needs electricity.',
  'assembler': 'Crafts any hand recipe on its own. Choose a recipe, then feed it with inserters. Needs electricity.',
  'assembler-2': 'A faster assembling machine.',
  'mine-stairs': 'Stairs down to the next underground layer. Stand next to them and press F.',
  'mine-lift': 'A shaft with a cage that carries items up and down between two layers, and power down. Its top needs electricity.',
  'newcomen-pump': 'A coal-fired beam engine from 1712 that drains water from the underground cave it stands in. Keep it fuelled or the mine floods.',
  'timber-prop': 'Holds up a cave roof within 2 tiles. Wide halls without props, or flooded ones, cave in.',
  'landfill': 'Fills a sinkhole or a water tile with solid ground.',
};
