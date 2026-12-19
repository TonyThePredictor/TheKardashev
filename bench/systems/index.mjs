// The groups of systems cases, in the order they run (bench/systems-check.mjs).
import { DATA } from './data.mjs';
import { POWER } from './power.mjs';
import { BELTS } from './belts.mjs';
import { TUNNELS } from './tunnels.mjs';
import { MACHINES } from './machines.mjs';
import { HAND } from './hand.mjs';
import { RESEARCH } from './research.mjs';
import { FLUIDS } from './fluids.mjs';
import { CAVES } from './caves.mjs';
import { TRAINS } from './trains.mjs';
import { WIRES } from './wires.mjs';
import { LOGISTICS } from './logistics.mjs';
import { CLIMATE_CASES, NUCLEAR } from './climate.mjs';
import { AI_CASES } from './ai.mjs';
import { RIVALS } from './rivals.mjs';
import { WAR } from './war.mjs';
import { PEOPLE_CASES } from './people.mjs';
import { SPACE } from './space.mjs';
import { PLANETS } from './planets.mjs';
import { PLATFORMS } from './platforms.mjs';
import { GALAXY_CASES } from './galaxy.mjs';
import { RUINS } from './ruins.mjs';
import { SAVE } from './save.mjs';
import { TOOLS_CASES } from './tools.mjs';
import { UI } from './ui.mjs';
import { SOAK } from './soak.mjs';
export const GROUPS = [
  { name: 'data', about: 'the tables of items, buildings, recipes, research and milestones', cases: DATA },
  { name: 'power', about: 'steam, solar, batteries, poles and running short', cases: POWER },
  { name: 'belts', about: 'speed, room, lanes, corners, tunnels and splitters', cases: BELTS },
  { name: 'tunnels', about: 'belt tunnels: pairing, range, lanes, and every system that touches their two ends', cases: TUNNELS },
  { name: 'machines', about: 'every recipe, speeds, fuel, drills and backing up', cases: MACHINES },
  { name: 'hand', about: 'mining, crafting, pockets, walking, picking up, milestones', cases: HAND },
  { name: 'research', about: 'labs, the queue, research by doing, repeats, ages, choices', cases: RESEARCH },
  { name: 'fluids', about: 'pipes, tunnels, tanks, one fluid to a network, oil', cases: FLUIDS },
  { name: 'caves', about: 'stairs, digging, lifts, flooding, props and cave-ins', cases: CAVES },
  { name: 'trains', about: 'rails, stations, loading, fuel and semaphores', cases: TRAINS },
  { name: 'wires', about: 'signal wires, conditions and the logic boxes', cases: WIRES },
  { name: 'logistics', about: 'booster towers, drones, builder swarms and blueprints', cases: LOGISTICS },
  { name: 'climate', about: 'smoke, storms and defences, shortcuts, land care', cases: CLIMATE_CASES },
  { name: 'nuclear', about: 'fission, meltdown and fusion', cases: NUCLEAR },
  { name: 'ai', about: 'compute farms, the two paths, oversight and incidents', cases: AI_CASES },
  { name: 'rivals', about: 'the other people: growth, meeting, relations, treaties, gifts, the climate accord', cases: RIVALS },
  { name: 'war', about: 'raids, towers and walls, squads, surrender, tribute, trade and losing', cases: WAR },
  { name: 'people', about: 'homes, food, morale, workers, settlers and defectors', cases: PEOPLE_CASES },
  { name: 'space', about: 'rockets, satellites, colonies, cargo, the belt and the sphere', cases: SPACE },
  { name: 'planets', about: 'Ashen the lava world, Nix the ice world, Moru the gas giant', cases: PLANETS },
  { name: 'platforms', about: 'orbital platforms: deck, snares, flight, rocks, chutes, routes', cases: PLATFORMS },
  { name: 'galaxy', about: 'stars, seed ships, far worlds, megaprojects, the death of the stars and the ending', cases: GALAXY_CASES },
  { name: 'ruins', about: 'Thren ruins, relics, shrines, still engines, wards, vaults and the Call', cases: RUINS },
  { name: 'save', about: 'saving and loading every building and every system in mid-motion', cases: SAVE },
  { name: 'tools', about: 'the agent tools: nonsense in, words out; every tool on every building', cases: TOOLS_CASES },
  { name: 'ui', about: 'windows, buttons, panels, keys, clicks and the picture', cases: UI },
  { name: 'soak', about: 'everything at once, for a long time, with things going wrong on purpose', cases: SOAK },
];
