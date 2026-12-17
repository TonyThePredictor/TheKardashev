// The groups of systems cases, in the order they run (bench/systems-check.mjs).
import { DATA } from './data.mjs';
import { POWER } from './power.mjs';
import { BELTS } from './belts.mjs';
import { MACHINES } from './machines.mjs';
import { HAND } from './hand.mjs';
import { RESEARCH } from './research.mjs';
export const GROUPS = [
  { name: 'data', about: 'the tables of items, buildings, recipes, research and milestones', cases: DATA },
  { name: 'power', about: 'steam, solar, batteries, poles and running short', cases: POWER },
  { name: 'belts', about: 'speed, room, lanes, corners, tunnels and splitters', cases: BELTS },
  { name: 'machines', about: 'every recipe, speeds, fuel, drills and backing up', cases: MACHINES },
  { name: 'hand', about: 'mining, crafting, pockets, walking, picking up, milestones', cases: HAND },
  { name: 'research', about: 'labs, the queue, research by doing, repeats, ages, choices', cases: RESEARCH },
];
