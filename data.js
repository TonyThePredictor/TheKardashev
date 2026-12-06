// ============================================================
// THE KARDASHEV — data tables
// Everything the game knows about lives here, so later ages
// (industrial, computer, space, ...) add rows, not new systems.
// ============================================================
'use strict';

// The age ladder. Steam through Space are playable (the later three in a compressed form).
// k = Kardashev index the age is themed around (display only for now).
const AGES = [
  { id: 'steam',      name: 'Steam Age',             blurb: 'Coal, iron and the first engines.', playable: true },
  { id: 'industrial', name: 'Industrial Age',        blurb: 'Steel, engines and faster furnaces.', playable: true },
  { id: 'computer',   name: 'Computer Age',          blurb: 'Quartz from the deep, silicon, processors and solar power.', playable: true },
  { id: 'space',      name: 'Space Age',             blurb: 'Rockets. Colonization missions unlock here.', playable: true },
  { id: 'solar',      name: 'Solar System Age',      blurb: 'Industry on every planet of the home system.' },
  { id: 'galactic',   name: 'Galactic Age',          blurb: 'Star lifting and interstellar logistics.' },
  { id: 'beyond',     name: 'Beyond',                blurb: 'Clusters, voids and stranger physics.' },
  { id: 'heatdeath',  name: 'Heat Death',            blurb: 'The last useful joule in the universe.' },
];

// Bodies visible in the sky from the start. Colonization needs the Space Age.
const PLANETS = [
  { id: 'home',   name: 'Ember',   color: '#6f9a4e', r: 9,  orbit: 70,  home: true, about: 'Your home world: temperate, forested, rich in coal.' },
  { id: 'ashen',  name: 'Ashen',   color: '#c46a3c', r: 6,  orbit: 40,  about: 'A scorched inner world. Copper everywhere, little wood.',
    ground: [[150, 92, 58], [170, 110, 66], [204, 160, 110]], trees: ['#5a3020', '#7a4128', '#a3562e'], ores: [2, 2, 1, 4, 3, 5] },
  { id: 'velm',   name: 'Velm',    color: '#7fb5c9', r: 7,  orbit: 100, about: 'A cold blue world of crystal forests and quartz plains.',
    ground: [[128, 158, 160], [146, 166, 168], [204, 216, 218]], trees: ['#1d4a5a', '#2d7088', '#7fd0e0'], ores: [1, 2, 5, 5, 4, 3] },
  { id: 'gorr',   name: 'Gorr',    color: '#c9a86b', r: 13, orbit: 140, about: 'A heavy dusty giant. Huge iron and stone fields.',
    ground: [[150, 128, 86], [166, 142, 96], [196, 176, 130]], trees: ['#4d4a2a', '#6b6636', '#8f8648'], ores: [1, 1, 4, 4, 3, 2] },
  { id: 'nix',    name: 'Nix',     color: '#9aa3c9', r: 5,  orbit: 172, about: 'A small frozen moon-world at the edge of the system.',
    ground: [[150, 156, 180], [170, 174, 196], [214, 218, 232]], trees: ['#4a4f70', '#6a72a0', '#b8c0e8'], ores: [5, 1, 2, 3, 4] },
];
const PLANET = Object.fromEntries(PLANETS.map(p => [p.id, p]));
const ROCKET_PARTS = 20; // parts a silo builds before a rocket can fly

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
  'blue-science':    { name: 'Industrial science', stack: 200 },
  'purple-science':  { name: 'Computing science',  stack: 200 },
  'quartz':          { name: 'Quartz',             stack: 50 },
  'silicon':         { name: 'Silicon',            stack: 100 },
  'engine-unit':     { name: 'Engine unit',        stack: 50 },
  'processor':       { name: 'Processor',          stack: 200 },
  'concrete':        { name: 'Concrete',           stack: 100 },
  'low-density-structure': { name: 'Low density structure', stack: 20 },
  'rocket-fuel':     { name: 'Rocket fuel',        stack: 20, fuel: 100e6 },
  'rocket-control-unit': { name: 'Rocket control unit', stack: 20 },
  'colony-pod':      { name: 'Colony pod',         stack: 1 },
  // placeables share their id with the building
  'chest':           { name: 'Wooden chest',       stack: 50,  place: 'chest' },
  'iron-chest':      { name: 'Iron chest',         stack: 50,  place: 'iron-chest' },
  'belt':            { name: 'Transport belt',     stack: 100, place: 'belt' },
  'fast-belt':       { name: 'Fast belt',          stack: 100, place: 'fast-belt' },
  'pipe':            { name: 'Pipe',               stack: 100, place: 'pipe' },
  'pipe-tunnel':     { name: 'Pipe tunnel',        stack: 50,  place: 'pipe-tunnel' },
  'storage-tank':    { name: 'Storage tank',       stack: 20,  place: 'storage-tank' },
  'splitter':        { name: 'Splitter',           stack: 50,  place: 'splitter' },
  'belt-tunnel':     { name: 'Belt tunnel',        stack: 50,  place: 'belt-tunnel' },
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
  'steel-furnace':   { name: 'Steel furnace',      stack: 50,  place: 'steel-furnace' },
  'solar-panel':     { name: 'Solar panel',        stack: 50,  place: 'solar-panel' },
  'rocket-silo':     { name: 'Rocket silo',        stack: 1,   place: 'rocket-silo' },
  'colony-hub':      { name: 'Colony hub',         stack: 1,   place: 'colony-hub' },
};

// Buildings. kind decides behaviour. power: watts drawn when working.
// burner: true = burns fuel items; elec: true = needs the electric network.
const BUILD = {
  'chest':           { kind: 'chest',    w: 1, h: 1, slots: 16 },
  'iron-chest':      { kind: 'chest',    w: 1, h: 1, slots: 32 },
  'belt':            { kind: 'belt',     w: 1, h: 1, speed: 1.875, rot: true },
  'fast-belt':       { kind: 'belt',     w: 1, h: 1, speed: 3.75,  rot: true },
  // two tiles wide: takes from both belts behind it, shares out to both belts in front
  'splitter':        { kind: 'splitter', w: 2, h: 1, speed: 3.75,  rot: true },
  // place two facing the same way, up to 4 tiles apart: items go under whatever is between
  'belt-tunnel':     { kind: 'belt',     w: 1, h: 1, speed: 1.875, rot: true, tunnel: 5 },
  'burner-inserter': { kind: 'inserter', w: 1, h: 1, rate: 0.6,  burner: true, power: 94e3, rot: true, color: '#5b4a3a' },
  'inserter':        { kind: 'inserter', w: 1, h: 1, rate: 0.83, elec: true, power: 13e3, rot: true, color: '#d9a62e' },
  'fast-inserter':   { kind: 'inserter', w: 1, h: 1, rate: 2.3,  elec: true, power: 46e3, rot: true, color: '#3f7fc4' },
  'burner-drill':    { kind: 'drill',    w: 2, h: 2, speed: 0.25, burner: true, power: 150e3, rot: true },
  'electric-drill':  { kind: 'drill',    w: 3, h: 3, speed: 0.5,  elec: true, power: 90e3, rot: true },
  'stone-furnace':   { kind: 'furnace',  w: 2, h: 2, speed: 1, burner: true, power: 90e3 },
  'pole':            { kind: 'pole',     w: 1, h: 1, reach: 7.5, supply: 2 },
  'offshore-pump':   { kind: 'pump',     w: 1, h: 1, rot: true, fluid: true, rate: 1200 },
  // fluids: pipes join into networks that hold one fluid each
  'pipe':            { kind: 'pipe',     w: 1, h: 1 },
  'pipe-tunnel':     { kind: 'pipe',     w: 1, h: 1, rot: true, tunnel: 10 },
  'storage-tank':    { kind: 'tank',     w: 3, h: 3, fcap: 25000 },
  'boiler':          { kind: 'boiler',   w: 2, h: 2, burner: true, out: 1.8e6, fluid: true, water: 6 },
  'steam-engine':    { kind: 'engine',   w: 2, h: 3, out: 0.9e6, rot: true, fluid: true },
  'lab':             { kind: 'lab',      w: 3, h: 3, elec: true, power: 60e3, speed: 1 },
  'assembler':       { kind: 'assembler',w: 3, h: 3, elec: true, power: 75e3, speed: 0.5 },
  'assembler-2':     { kind: 'assembler',w: 3, h: 3, elec: true, power: 150e3, speed: 0.75 },
  // link: placed as a pair, this layer and the one below
  'mine-stairs':     { kind: 'stairs',   w: 1, h: 1, link: true },
  'mine-lift':       { kind: 'lift',     w: 2, h: 2, link: true, elec: true, power: 40e3, rate: 6 },
  // a coal-fired beam engine that drains the cave it stands in
  'newcomen-pump':   { kind: 'mpump',    w: 2, h: 2, burner: true, power: 200e3, drain: 1.5 },
  'timber-prop':     { kind: 'prop',     w: 1, h: 1 },
  'steel-furnace':   { kind: 'furnace',  w: 2, h: 2, speed: 2, burner: true, power: 90e3 },
  'solar-panel':     { kind: 'solar',    w: 3, h: 3, out: 60e3, surface: true },
  // builds rocket parts from three ingredients, then flies a payload to another planet
  'rocket-silo':     { kind: 'silo',     w: 5, h: 5, elec: true, power: 600e3, speed: 1, surface: true },
  // what a colony pod becomes on landing: storage, a small reactor and a power pole in one
  'colony-hub':      { kind: 'hub',      w: 3, h: 3, slots: 48, out: 300e3, surface: true },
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
  { id: 'boiler',         out: { 'boiler': 1 },         in: { 'stone-furnace': 1, 'pipe': 4 }, t: 0.5 },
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
  { id: 'pipe',           out: { 'pipe': 1 },           in: { 'iron-plate': 1 }, t: 0.5 },
  { id: 'pipe-tunnel',    out: { 'pipe-tunnel': 2 },    in: { 'pipe': 10, 'iron-plate': 5 }, t: 0.5 },
  { id: 'storage-tank',   out: { 'storage-tank': 1 },   in: { 'iron-plate': 20, 'steel-plate': 5 }, t: 3, tech: 'steel' },
  { id: 'splitter',       out: { 'splitter': 1 },       in: { 'circuit': 5, 'iron-plate': 5, 'belt': 4 }, t: 1, tech: 'logistics' },
  { id: 'belt-tunnel',    out: { 'belt-tunnel': 2 },    in: { 'iron-plate': 10, 'belt': 5 }, t: 1, tech: 'logistics' },
  { id: 'fast-inserter',  out: { 'fast-inserter': 1 },  in: { 'circuit': 2, 'inserter': 1, 'iron-plate': 2 }, t: 0.5, tech: 'fast-inserter' },
  { id: 'green-science',  out: { 'green-science': 1 },  in: { 'inserter': 1, 'belt': 1 }, t: 6, tech: 'logistic-science' },
  { id: 'assembler-2',    out: { 'assembler-2': 1 },    in: { 'steel-plate': 2, 'circuit': 3, 'iron-gear': 5, 'assembler': 1 }, t: 0.5, tech: 'automation-2' },
  // Industrial Age
  { id: 'engine-unit',    out: { 'engine-unit': 1 },    in: { 'steel-plate': 1, 'iron-gear': 1, 'iron-plate': 2 }, t: 5, tech: 'engines' },
  { id: 'blue-science',   out: { 'blue-science': 2 },   in: { 'engine-unit': 1, 'steel-plate': 1, 'circuit': 2 }, t: 10, tech: 'industrial-science' },
  { id: 'steel-furnace',  out: { 'steel-furnace': 1 },  in: { 'steel-plate': 6, 'stone-brick': 10 }, t: 3, tech: 'advanced-smelting' },
  { id: 'concrete',       out: { 'concrete': 10 },      in: { 'stone-brick': 5, 'iron-ore': 1 }, t: 5, tech: 'advanced-smelting' },
  // Computer Age
  { id: 'processor',      out: { 'processor': 1 },      in: { 'silicon': 2, 'circuit': 2, 'copper-cable': 4 }, t: 6, tech: 'silicon' },
  { id: 'solar-panel',    out: { 'solar-panel': 1 },    in: { 'steel-plate': 5, 'silicon': 10, 'copper-plate': 5 }, t: 10, tech: 'solar-energy' },
  { id: 'purple-science', out: { 'purple-science': 2 }, in: { 'processor': 1, 'engine-unit': 1, 'steel-plate': 2 }, t: 12, tech: 'computing-science' },
  // Space Age
  { id: 'low-density-structure', out: { 'low-density-structure': 1 }, in: { 'steel-plate': 2, 'copper-plate': 10, 'concrete': 5 }, t: 10, tech: 'rocket-silo' },
  { id: 'rocket-fuel',    out: { 'rocket-fuel': 1 },    in: { 'coal': 10 }, t: 10, tech: 'rocket-silo' },
  { id: 'rocket-control-unit', out: { 'rocket-control-unit': 1 }, in: { 'processor': 1, 'circuit': 1 }, t: 10, tech: 'rocket-silo' },
  { id: 'rocket-silo',    out: { 'rocket-silo': 1 },    in: { 'concrete': 100, 'steel-plate': 50, 'processor': 20, 'engine-unit': 20 }, t: 20, tech: 'rocket-silo' },
  { id: 'colony-pod',     out: { 'colony-pod': 1 },     in: { 'steel-plate': 20, 'processor': 10, 'electric-drill': 4, 'solar-panel': 4, 'assembler': 2 }, t: 20, tech: 'colonization' },
  // built inside the rocket silo only
  { id: 'rocket-part',    out: {},                      in: { 'low-density-structure': 1, 'rocket-fuel': 1, 'rocket-control-unit': 1 }, t: 3, by: 'silo', tech: 'rocket-silo' },
  // furnace recipes
  { id: 'iron-plate',     out: { 'iron-plate': 1 },     in: { 'iron-ore': 1 }, t: 3.2, by: 'furnace' },
  { id: 'copper-plate',   out: { 'copper-plate': 1 },   in: { 'copper-ore': 1 }, t: 3.2, by: 'furnace' },
  { id: 'stone-brick',    out: { 'stone-brick': 1 },    in: { 'stone': 2 }, t: 3.2, by: 'furnace' },
  { id: 'steel-plate',    out: { 'steel-plate': 1 },    in: { 'iron-plate': 5 }, t: 16, by: 'furnace', tech: 'steel' },
  { id: 'silicon',        out: { 'silicon': 1 },        in: { 'quartz': 1 }, t: 3.2, by: 'furnace', tech: 'silicon' },
];
const RECIPE = Object.fromEntries(RECIPES.map(r => [r.id, r]));

// Research. cost = packs per unit, units = how many units, t = seconds per unit (per lab).
const TECHS = [
  { id: 'automation',       name: 'Automation',        cost: { 'red-science': 1 }, units: 10, t: 10, needs: [], text: 'Assembling machines craft for you.' },
  { id: 'logistics',        name: 'Logistics',         cost: { 'red-science': 1 }, units: 20, t: 10, needs: [], text: 'Splitters, belt tunnels, fast belts and iron chests.' },
  { id: 'logistic-science', name: 'Logistic science',  cost: { 'red-science': 1 }, units: 40, t: 5,  needs: ['automation'], text: 'Green science packs.' },
  { id: 'steel',            name: 'Steel processing',  cost: { 'red-science': 1 }, units: 50, t: 5,  needs: ['automation'], text: 'Smelt iron plates into steel.' },
  { id: 'fast-inserter',    name: 'Fast inserter',     cost: { 'red-science': 1 }, units: 30, t: 10, needs: ['automation'], text: 'Inserters three times as quick.' },
  { id: 'automation-2',     name: 'Automation 2',      cost: { 'red-science': 1, 'green-science': 1 }, units: 40, t: 5, needs: ['logistic-science', 'steel'], text: 'Faster assembling machines.' },
  { id: 'industrial-revolution', name: 'Industrial Revolution', cost: { 'red-science': 1, 'green-science': 1 }, units: 100, t: 10,
    needs: ['automation-2', 'logistics', 'fast-inserter'], age: 'industrial', text: 'Ends the Steam Age. Opens the Industrial Age.' },
  // Industrial Age
  { id: 'engines',            name: 'Engines',            cost: { 'red-science': 1, 'green-science': 1 }, units: 50, t: 10, needs: ['industrial-revolution'], text: 'Engine units from steel and gears.' },
  { id: 'advanced-smelting',  name: 'Advanced smelting',  cost: { 'red-science': 1, 'green-science': 1 }, units: 50, t: 10, needs: ['industrial-revolution'], text: 'Steel furnaces smelt twice as fast. Concrete.' },
  { id: 'industrial-science', name: 'Industrial science', cost: { 'red-science': 1, 'green-science': 1 }, units: 75, t: 10, needs: ['engines'], text: 'Blue science packs.' },
  { id: 'computing',          name: 'Computing',          cost: { 'red-science': 1, 'green-science': 1, 'blue-science': 1 }, units: 100, t: 10,
    needs: ['industrial-science', 'advanced-smelting'], age: 'computer', text: 'Ends the Industrial Age. Opens the Computer Age.' },
  // Computer Age
  { id: 'silicon',            name: 'Silicon',            cost: { 'red-science': 1, 'green-science': 1, 'blue-science': 1 }, units: 75, t: 10, needs: ['computing'], text: 'Smelt quartz from the deep layers into silicon, and make processors.' },
  { id: 'solar-energy',       name: 'Solar energy',       cost: { 'red-science': 1, 'green-science': 1, 'blue-science': 1 }, units: 75, t: 10, needs: ['silicon'], text: 'Solar panels: free power, no fuel.' },
  { id: 'computing-science',  name: 'Computing science',  cost: { 'red-science': 1, 'green-science': 1, 'blue-science': 1 }, units: 100, t: 10, needs: ['silicon'], text: 'Purple science packs.' },
  { id: 'rocketry',           name: 'Rocketry',           cost: { 'red-science': 1, 'green-science': 1, 'blue-science': 1, 'purple-science': 1 }, units: 150, t: 10,
    needs: ['computing-science', 'solar-energy'], age: 'space', text: 'Ends the Computer Age. Opens the Space Age.' },
  // Space Age
  { id: 'rocket-silo',        name: 'Rocket silo',        cost: { 'red-science': 1, 'green-science': 1, 'blue-science': 1, 'purple-science': 1 }, units: 200, t: 10, needs: ['rocketry'], text: 'The silo and the three rocket parts: structure, fuel and control.' },
  { id: 'colonization',       name: 'Colonization',       cost: { 'red-science': 1, 'green-science': 1, 'blue-science': 1, 'purple-science': 1 }, units: 150, t: 10, needs: ['rocket-silo'], text: 'Colony pods: a rocket payload that starts industry on another planet.' },
];
// research gets steeper with every age: a working science factory, not a few hand-made packs
const AGE_COST = { steam: 2, industrial: 3, computer: 4, space: 5 };
{ let a = 'steam'; for (const t of TECHS) { t.units = Math.round(t.units * AGE_COST[a]); if (t.age) a = t.age; } }
const TECH = Object.fromEntries(TECHS.map(t => [t.id, t]));
const PLAYER_SLOTS = 60; // stacks the player can carry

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
    check: g => [g.tech.done['industrial-revolution'] ? 1 : 0, 1], reward: { 'steel-plate': 20 } },
  { id: 'blue',    name: 'Blue skies',         hint: 'Research Engines and Industrial science, then automate blue science.',
    check: g => [g.stats.assembled['blue-science'] || 0, 50], reward: { 'assembler-2': 2 } },
  { id: 'computer', name: 'The Computer Age',  hint: 'Research Computing with red, green and blue science.',
    check: g => [g.tech.done['computing'] ? 1 : 0, 1], reward: { 'electric-drill': 2 } },
  { id: 'quartz',  name: 'Crystal seams',      hint: 'Quartz only lies underground. Go down the stairs and mine 50.',
    check: g => [(g.stats.mined['quartz'] || 0) + (g.stats.hand['quartz'] || 0), 50], reward: { 'mine-lift': 1 } },
  { id: 'chips',   name: 'Thinking sand',      hint: 'Smelt quartz into silicon and assemble 30 processors.',
    check: g => [g.stats.assembled['processor'] || 0, 30], reward: { 'solar-panel': 4 } },
  { id: 'space',   name: 'The Space Age',      hint: 'Research Rocketry with all four science packs.',
    check: g => [g.tech.done['rocketry'] ? 1 : 0, 1], reward: { 'processor': 20 } },
  { id: 'rocket',  name: 'Ready on the pad',   hint: 'Build a rocket silo and feed it structures, fuel and control units.',
    check: g => [Math.min(ROCKET_PARTS, g.stats.rocketParts || 0), ROCKET_PARTS], reward: {} },
  { id: 'colony',  name: 'A second world',     hint: 'Put a colony pod in the silo and launch it at another planet.',
    check: g => [g.stats.colonies || 0, 1], reward: {} },
];

const STARTING_KIT = { 'burner-drill': 1, 'stone-furnace': 1, 'iron-plate': 8, 'wood': 4 };
// What the hotbar offers, in order. Keys 1..0.
const HOTBAR = ['belt', 'burner-inserter', 'inserter', 'burner-drill', 'electric-drill', 'stone-furnace', 'mine-stairs', 'chest', 'pole', 'assembler', 'lab',
  'mine-lift', 'newcomen-pump', 'timber-prop', 'landfill', 'offshore-pump', 'boiler', 'steam-engine', 'fast-belt', 'splitter', 'belt-tunnel', 'pipe', 'pipe-tunnel', 'storage-tank', 'fast-inserter', 'iron-chest', 'assembler-2',
  'steel-furnace', 'solar-panel', 'rocket-silo'];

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
  'pipe': 'Carries fluids. Pipes that touch join into one network, and a network holds one fluid. Keep water, steam and oil products in separate pipes.',
  'pipe-tunnel': 'Place two facing the same way, up to 9 tiles apart, to run a pipe under belts and buildings.',
  'storage-tank': 'Holds 25,000 units of one fluid. Buffers oil and water between machines.',
  'splitter': 'Two tiles wide. Takes items from the belts behind it and shares them between the belts in front, lane by lane. If one side is blocked, everything goes to the other.',
  'belt-tunnel': 'Place two facing the same way, up to 4 tiles apart. The first takes items under the ground, the second brings them back up. Use it to cross other belts.',
  'burner-inserter': 'Grabs items from the tile behind it and drops them in front. Burns coal and feeds itself from the fuel it handles.',
  'inserter': 'Grabs items from the tile behind it and drops them in front. Runs on electricity.',
  'fast-inserter': 'An electric inserter almost three times as quick.',
  'burner-drill': 'Mines the ore under it and drops it in front: on a belt, into a chest or straight into a furnace. Burns coal.',
  'electric-drill': 'A bigger, faster drill (3×3) that runs on electricity.',
  'stone-furnace': 'Smelts ore into plates. Burns coal or wood. A drill pointing into it feeds it.',
  'pole': 'Carries electricity. Powers machines in the 5×5 area around it and links to poles up to 7.5 tiles away.',
  'offshore-pump': 'Placed at the shore, facing water. Pumps 1,200 water a second into pipes, or straight into a boiler that touches it.',
  'boiler': 'Burns fuel to boil water into steam for up to two steam engines. Water comes from a pipe or a pump touching it; steam goes out through another pipe, or straight into engines that touch it.',
  'steam-engine': 'Turns steam into electricity: up to 900 kW. Needs steam from a boiler (touching it or by a steam pipe) and a pole beside it.',
  'lab': 'Researches the selected technology by using up science packs. Needs electricity.',
  'assembler': 'Crafts any hand recipe on its own. Choose a recipe, then feed it with inserters. Needs electricity.',
  'assembler-2': 'A faster assembling machine.',
  'mine-stairs': 'Stairs down to the next underground layer. Stand next to them and press F.',
  'mine-lift': 'A shaft with a cage that carries items up and down between two layers, and power down. Its top needs electricity.',
  'newcomen-pump': 'A coal-fired beam engine from 1712 that drains water from the underground cave it stands in. Keep it fuelled or the mine floods.',
  'timber-prop': 'Holds up a cave roof within 2 tiles. Wide halls without props, or flooded ones, cave in.',
  'landfill': 'Fills a sinkhole or a water tile with solid ground.',
  'blue-science': 'Industrial science pack. Engine units, steel and circuits. Researches the Industrial Age.',
  'purple-science': 'Computing science pack. Processors and engines. Researches the Computer and Space Ages.',
  'quartz': 'A crystal found only in the underground layers, richest deep down. Smelts into silicon.',
  'silicon': 'Quartz smelted in a furnace. The base of processors and solar panels.',
  'engine-unit': 'Steel, a gear and plates. Goes into blue and purple science, and the rocket silo.',
  'processor': 'Silicon, circuits and cable. The brains of the Computer Age and of rockets.',
  'concrete': 'Bricks and a little iron ore. The rocket silo stands on 100 of it.',
  'low-density-structure': 'A light, strong frame of steel, copper and concrete. One per rocket part.',
  'rocket-fuel': 'Ten coal refined into dense fuel (100 MJ). One per rocket part.',
  'rocket-control-unit': 'Guidance for a rocket: a processor and a circuit. One per rocket part.',
  'colony-pod': 'A rocket payload. It lands on another planet and becomes a colony hub full of machines to start a factory there.',
  'steel-furnace': 'A furnace that smelts twice as fast as a stone one. Burns coal.',
  'solar-panel': 'Makes up to 60 kW from sunlight with no fuel. Needs a pole beside it.',
  'rocket-silo': 'Builds a rocket from 20 parts (structure, fuel and control unit each). Add a colony pod, choose a planet and launch.',
  'colony-hub': 'A landed colony pod: storage for 48 stacks, a 300 kW reactor and a power pole in one. The start of a new factory.',
};
// What a colony pod unpacks into when it lands (the recipe's machines plus a starter kit).
const COLONY_KIT = { 'electric-drill': 4, 'solar-panel': 4, 'assembler': 2, 'stone-furnace': 6, 'burner-inserter': 10, 'inserter': 10,
  'belt': 100, 'pole': 20, 'chest': 4, 'iron-plate': 100, 'copper-plate': 50, 'steel-plate': 20, 'coal': 50, 'processor': 10 };
