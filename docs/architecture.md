# Architecture

The game is plain browser JavaScript with no build step. `index.html` loads each script with a `<script>` tag, in a fixed order, and the scripts share one global scope: a file uses the functions and constants that files loaded before it declared. This keeps the source readable as-is (agents and people can read the shipped files directly) and lets the website copy the files without a build.

## Load order

The order in `index.html` is part of the program. A file may only use, at load time, names declared by files above it (inside functions it may use anything, since those run after every file has loaded).

1. `src/boot/replay-boot.js`
2. `src/simulation/data.js`
3. `src/simulation/world.js`
4. `src/simulation/fluids.js`
5. `src/simulation/trains.js`
6. `src/simulation/circuits.js`
7. `src/simulation/logistics.js`
8. `src/simulation/program.js`
9. `src/simulation/weather.js`
10. `src/simulation/ai.js`
11. `src/simulation/rival.js`
12. `src/simulation/galaxy.js`
13. `src/simulation/platform.js`
14. `src/simulation/savepack.js`
15. `src/simulation/sim.js`
16. `src/simulation/supply-graph.js`
17. `src/simulation/planets.js`
18. `src/simulation/people.js`
19. `src/simulation/links.js`
20. `src/simulation/megaprojects.js`
21. `src/simulation/ruins.js`
22. `src/simulation/stats.js`
23. `src/simulation/farworlds.js`
24. `src/simulation/play.js`
25. `src/view/render.js`
26. `src/view/machines.js`
27. `src/view/diorama.js`
28. `src/ui/guide.js`
29. `src/ui/ui.js`
30. `src/ui/space.js`
31. `src/ui/manual.js`
32. `src/ui/systems-guide.js`
33. `src/modes/api.js`
34. `src/modes/supply.js`
35. `src/modes/disclosure.js`
36. `src/modes/demo.js`
37. `src/ui/share.js`
38. `src/ui/sound.js`
39. `src/ui/flowtrace.js`
40. `src/ui/returns.js`
41. `src/ui/controls.js`
42. `src/ui/splits-ai.js`
43. `src/ui/splits.js`
44. `src/ui/watch.js`
45. `src/ui/perf.js`
46. `src/ui/helpers.js`
47. `src/ui/overdrive.js`
48. `src/modes/replay-snap.js`
49. `src/modes/report.js`
50. `src/modes/gym.js`
51. `src/modes/bench-mode.js`
52. `src/modes/replay.js`
53. `src/ui/update.js`

## Layers

Each layer is a folder, `src/<layer>/`, and a file's folder is its layer.

| Layer | Files | May use |
|---|---|---|
| Boot | `replay-boot.js` | nothing |
| Simulation | `data.js` to `play.js` in the load order: the rules of every system and the 60 tick/s loop | boot, simulation |
| View | `render.js`, `machines.js`, `diorama.js` | everything above |
| UI | `guide.js`, `ui.js`, `space.js`, `manual.js`, `share.js`, `sound.js`, `flowtrace.js`, `returns.js`, `controls.js`, `splits-ai.js`, `splits.js`, `watch.js`, `perf.js`, `helpers.js`, `overdrive.js`, `update.js` | everything above |
| Modes | `api.js`, `disclosure.js`, `demo.js`, `replay-snap.js`, `report.js`, `gym.js`, `bench-mode.js`, `replay.js` | everything above |

`npm run lint` checks this (`tools/layers.mjs`). Some system files still draw themselves with helpers from `render.js` (platform, planets, people, ruins, weather, megaprojects) and some update the terrain cache with `setTileCol`; those uses are listed as known in the check, and the list may only shrink. Moving that drawing code into the view layer is planned.

The simulation layer must never read the view, the UI or the wall clock: that is what keeps replays exact. In benchmark runs and replays `Math.random` is a seeded stream (`replay-boot.js`, `bench/game.mjs`); while a frame is painted, the replay switches to the browser's own stream so watching never moves the game's dice.

## Files

| File | What it holds |
|---|---|
| `data.js` | Ages, planets, items, buildings, recipes, research, milestones. New ages add rows here. |
| `world.js` | `Planet` (one layer: the surface or an underground level), digging, stairs/lift pairs, belt links, and power networks across layers. |
| `fluids.js` | Pipe, pipe-tunnel and tank networks (one fluid per network) and how machines take and give fluid. |
| `trains.js` | Rails, stations, freight trains, routes and wagon loading; rail semaphores and junction semaphores (blocks, claims, routing round held blocks). |
| `circuits.js` | The signal wire network: wires and networks, what chests, belts, stations, dial boxes, comparators and reckoners send, and conditions on inserters, belts, stations and lamps. |
| `logistics.js` | Booster towers (chip effects in range), drone docks with provider and requester chests, and blueprints: capture, stamp, and builder drones that build the planned buildings. |
| `program.js` | The space programme: parts per rocket, launch milestones, satellites and orbit packs, cargo routes, the Dyson swarm, mining ships and planet breakers. |
| `weather.js` | Climate damage per planet, storms, force fields, lightning rods, scrubbers, and fission and fusion reactors. Shortcut switches per planet and the clean paths: water wheels, tree nurseries, land reclaimers, barren ground and sinkholes, grounded launches, the climate panel. |
| `ai.js` | Machine minds: compute farms, oversight centers, AI capability and alignment, bounded vs self-improving AI, and incidents. |
| `rival.js` | Rival civilizations, one per planet (the Vey at home): growth through the ages, relations, pacts, alliances and union, trade posts, war (raids, towers, barracks and squads, war score), surrender, assimilation, wiping out, and losing to assimilation. |
| `links.js` | Links between systems (loaded after people.js): your smoke brings the rival's scouts and sours relations (with every reason listed), gifts, raids timed for your blackouts and storms, blackouts and raiders lowering morale, people moving between your towns and the rival's, and storms that hit the rival too, who blame you for your share of the smoke. |
| `platform.js` | Orbital platforms: a keel payload unfolds into a deck in orbit (a world of its own, empty space round the deck), hull plates to grow it, rock snares, thrusters and flight between planets and the asteroid belt, rocks that hit the deck and deflectors that shoot them, drop chutes to the planet below, routes, the helm window and how it is drawn. |
| `galaxy.js` | The Galactic Age: a spiral galaxy of about 30,000 stars. The 55 near home are listed up front; every other star is made from its 5 light-year cell of the sky when something looks at it (same in every game, nothing stored until touched). Each star has one world with its own light and special ore, and its own rival civilization. The star-lifting forge, seed ships, outposts (a settled star whose base unfolds when you land), Wildseeds and wild swarms (the frontier spreads by itself), a grid index of settled stars, and spheres around other stars. |
| `farworlds.js` | Far worlds: a base around another star sleeps while nobody is there and runs as a summary of its books (production, research and automatic launches per second over its last two minutes awake) until an input runs out; what it made waits in its hub when you come back. The home system always runs in full. |
| `planets.js` | Planets with character. Ashen is a lava world (lava seas and rivers, no water, magma taps for power, vents that erupt and bury what no force field covers, flows that cool into ore-rich basalt; the Deep taps shortcut). Nix is an ice world (frozen seas to build on, machines on the surface run at a quarter speed outside heat from the hub, heat coils or reactors; the ice thins over 40% climate damage). Moru is a gas giant (no ground: sky decks held up by the hub and powered lift cells, unlifted decks sag and fall; gas skimmers for helium-3, which makes fusion cells; lightning in any climate; the Aune live on a raft-town). |
| `megaprojects.js` | Beyond and the long fade. Megaprojects around stars, built a rocket at a time: thinking shells (research up to 10x), ringworlds (new worlds), and around the Maw (a black hole with one sunless world, Cinder) the accretion engine (Kardashev 3, hole taps) and the Last Lantern. Lighting the engine starts the Heat Death age: aeons, stars going out by class, the disk thinning, and the ending when the Lantern is full. Also its galaxy-map drawing, panel text, item icons and the ending screen. Loaded after planets.js. |
| `ruins.js` | The Thren: ruins on every world (caches, weather wards, sealed vaults, the listening spire on Ember) dug by hand for relics; Thren research paid in relics in labs (glyphs, still engines, weather wards, keys, deep listening); rivals who revere and dig the ruins (shrine anger, returned relics, relics handed over on assimilation); wonder near uncovered ruins; and the Call, a signal from Vigil in the Solar System Age, read by listening dishes, then answered (the Thren judge your record of climate, peoples and AI) or left to a rival. Also its drawing, window (J), agent tools and the `#thren` sandbox. Loaded after megaprojects.js. |
| `play.js` | People only, all of it on `G.play` (null in scored runs, replays of them, the gym and the demos, where every hook returns 1 or 0): overdrive (a charge that hand work fills; used, machines run 2.5 times and belts and inserters twice as fast for 20 s), upgrades (one of three after each milestone, five steps each), and pace (`quick` shrinks research, rocket parts, launch steps and megaprojects by changing the tables on load; `long` puts the full-size numbers back). `bench/play-check.mjs` tests it. |
| `stats.js` | Production statistics (what each planet makes and uses per minute, in 5-second buckets rolled up into 10-minute, 1-hour and 10-hour histories), the Production window and its chart (O), blueprint strings (`KDBP1.` text to share and paste) and building planned buildings by hand. |
| `share.js` | Warnings in the top-left card (burner buildings out of fuel, power short, cave roof strain) with a marker on the nearest one, and the "Share my run" card: a 1200x630 picture of the factory with age, K index and milestones, plus post text. |
| `sound.js` | All the game's sound, synthesized: clicks and chimes (`PLUG.play`, called by `ui.js` `sfx`), the sound bed (one loop per kind of working machine on screen, weighted by distance from the middle of the screen and panned; job-done clunks, belt grains, furnace crackle, inserter ticks; wind, water, birds or crickets) and generated music per age. Compressor and limiter on the master; the bed and music duck under big moments. Owns the volume (Menu, Sound). Only reads the game, never draws from its dice. |
| `flowtrace.js` | The bottleneck finder: Why? in Production and Trace on a machine's panel follow an item up its chain, name the link that holds it back and ring the machines on the map. Machines stuck 8 s or more show what they wait for; the stuck view (Stuck button, N, or Production) dims the map, colours every machine by state and pans to the problem that stops the most machines. Reads only. |
| `controls.js` | The Controls panel (H, the "?" button, R3): what each input does, for the input in use (keyboard and mouse, touch, Xbox or PlayStation names), switching live. Must match the bindings in `ui.js` and `space.js`. |
| `returns.js` | Coming back, people only: the shift report and shift crate (output while away at half pace, up to 8 hours, nothing lost), save slots, save codes and files, the weekly map. |
| `splits-ai.js` | Generated by `bench/build-splits.mjs`: the game seconds at which AI benchmark runs reached each milestone. |
| `splits.js` | Split times on each milestone card against your best and a histogram of AI runs; Best times; Feats (side goals that pay nothing and change no rules). |
| `watch.js` | Chips on the corner card before harm arrives (storm countdown, raids ahead), and the age reveal that lifts the camera over all the works; under the research bar, time left, labs working, what idle labs lack and what one more lab saves. |
| `perf.js` | `#perf` readout for real devices: frames a second, slowest frame, load and Play-to-world times. |
| `helpers.js` | Helpers (Menu > Helpers): far hand, walk there, look around, tap to mine, Gather button, tap to top up, long lines, Map button. Switches, on by default, people only. |
| `overdrive.js` | The buttons and windows for `play.js`: Overdrive (X), Upgrade (U), Menu > Pace, the glow over working machines, and the camera on the pad for launches that open something. |
| `savepack.js` | Packs a large save to about a tenth of its size for the browser's storage (autosave, save slots, the copy from before a war) and unpacks it; small and older saves are plain JSON. |
| `sim.js` | 60 tick/s simulation of every colonized planet: drills, furnaces, belts, inserters, assemblers, labs, steam and solar power, rocket silos, flights and colonies, crafting, goals, save/load. |
| `render.js` | 2D top-down canvas renderer and procedural sprites, including the liftoff and the landing pod. The look: blended ground with crisp shores, a lit building layer (sun rim, shade, outline), night lights, soft smoke. `#gfx1` in the address gives the old flat look; slow devices switch to a lighter mode on their own (`#lite` forces it). |
| `space.js` | The 3D system view (perspective canvas): rocket and shuttle flights, and a look-around view to travel between colonies. Planets have turning surfaces with day and night sides. |
| `ui.js` | HUD, windows, input (mouse, keyboard, touch, gamepad), sound and the main loop. |
| `api.js` | The shared action layer in tile coordinates (state, look, walk, mine, place, craft, insert, stairs...) and its WebMCP tools for AI agents. |
| `demo.js` | "Watch Claude play" (the Steam Age and a mine) and "Watch Claude reach the stars" (a time-lapse from the end of the Steam Age through a three-site factory, a spaceport, a colony on Velm, eruptions on Ashen, frost on Nix, a sky-deck works on Moru, and on to the finished Dyson sphere). Both are scripted; skipped hours are marked in the captions. |

## Agent interface (WebMCP)

When the browser supports [WebMCP](https://developer.chrome.com/docs/ai/webmcp/imperative-api) (`document.modelContext`), the page registers `kardashev_*` tools: `state`, `look` (text map), `inspect`, `walk`, `mine`, `place`, `rotate`, `recipes`, `craft`, `insert`, `take`, `set_recipe`, `research`, `stairs`, `planets`, `launch`, `travel`. They call the same functions as the human controls. Without WebMCP, the same calls are on `window.KARDASHEV.api`.

## Determinism

Benchmark runs and replays depend on the same actions on the same seed giving the same end state. `npm run test:replay` checks it; `npm run test:parity` checks every system works from the agent tools alone. See [benchmark.md](../bench/README.md).
