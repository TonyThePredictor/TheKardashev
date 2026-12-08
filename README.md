# The Kardashev

A browser factory game: start alone on a planet in the Steam Age and climb the ages (industrial, computer, space, solar system, galactic, beyond) to the heat death of the universe, where the game ends.

**Status:** playable through all eight ages, from the Steam Age to the Heat Death of the universe, with the Steam Age in full and the later ages in a compressed form.

## Run it

No build step. Serve the folder and open `index.html`:

```
npx http-server -p 8123
```

## AI agents

Agents play through the same tools a person's actions use (`api.js`, described in `llms.txt`):

- **In Chrome**, the page registers its `kardashev_*` tools over WebMCP (`document.modelContext`). On www.tinygameslab.com an origin trial token in `index.html` turns WebMCP on; elsewhere, enable chrome://flags "Experimental Web Platform features".
- **From any MCP client** (Claude Code, Claude Desktop, Cursor...): `node mcp/server.mjs`, a standard MCP server in `mcp/` that runs the game headless with the benchmark's fair clock. See `mcp/README.md`.
- **Benchmark:** fixed seeds, budgets, replayable logs and a public leaderboard. See `bench/README.md`.

## Controls

**Touch:** on-screen stick to walk, tap to place or open, press and hold to mine, pinch to zoom.
**Gamepad (Xbox / PlayStation):** left stick walk · right stick aim · A place/open · X mine · B empty hand · Y stairs · LB/RB hotbar · RT rotate · LT copy · Start craft · Back research · D-pad zoom (and menu navigation).

**Keyboard and mouse:** 
WASD walk · F take mine stairs · hold right mouse to mine or pick up · left mouse to place or open · R rotate · Q empty hand / copy · 1–0 hotbar · E craft · T research · J Thren ruins · M system view · wheel zoom.

`#thren` in the address opens a sandbox for the Thren ruins and the Call: a Solar System Age base with a lit weather ward, still engines, a listening dish and the Call two-thirds read.

## Code layout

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
| `stats.js` | Production statistics (what each planet makes and uses per minute, in 5-second buckets rolled up into 10-minute, 1-hour and 10-hour histories), the Production window and its chart (O), blueprint strings (`KDBP1.` text to share and paste) and building planned buildings by hand. |
| `share.js` | Warnings in the top-left card (burner buildings out of fuel, power short, cave roof strain) with a marker on the nearest one, and the "Share my run" card: a 1200x630 picture of the factory with age, K index and milestones, plus post text. |
| `sim.js` | 60 tick/s simulation of every colonized planet: drills, furnaces, belts, inserters, assemblers, labs, steam and solar power, rocket silos, flights and colonies, crafting, goals, save/load. |
| `render.js` | 2D top-down canvas renderer and procedural sprites, including the liftoff and the landing pod. The look: blended ground with crisp shores, a lit building layer (sun rim, shade, outline), night lights, soft smoke. `#gfx1` in the address gives the old flat look; slow devices switch to a lighter mode on their own (`#lite` forces it). |
| `space.js` | The 3D system view (perspective canvas): rocket and shuttle flights, and a look-around view to travel between colonies. Planets have turning surfaces with day and night sides. |
| `ui.js` | HUD, windows, input (mouse, keyboard, touch, gamepad), sound and the main loop. |
| `api.js` | The shared action layer in tile coordinates (state, look, walk, mine, place, craft, insert, stairs...) and its WebMCP tools for AI agents. |
| `demo.js` | "Watch Claude play" (the Steam Age and a mine) and "Watch Claude reach the stars" (a time-lapse from the end of the Steam Age through a three-site factory, a spaceport, a colony on Velm, eruptions on Ashen, frost on Nix, a sky-deck works on Moru, and on to the finished Dyson sphere). Both are scripted; skipped hours are marked in the captions. |

## Prototype guesses (to revisit)

- Fluids pool per network (no pressure or flow speed); a network holds one fluid and can be flushed.
- Belts have two lanes; inserters and drills drop on the far lane.
- Pockets hold 60 stacks.
- Saves live in the browser's localStorage.
- Trains are double-headed and reverse at dead ends. Rail semaphores sit beside the track and work both ways (no one-way signals): a gate tile splits blocks, and a train claims the block past a gate before rolling onto it. Junction semaphores also need the next gate on the train's way. Routes avoid blocks other trains hold; two trains that hold each other up turn round after 6 to 9 seconds.
- Signal wires: one wire colour, 12 tiles a wire, poles relay. Comparator and reckoner results arrive a tick later. Wire logic needs no power. A lamp with no condition lights while anything on its wire is above zero.
- Rockets need 100 parts (down to 10 with reusable-stage techs). Launch milestones 1, 4, 16, 64, 256 and 1024 gate techs. Colonization needs 4 launches. The engineer rides along with the colony pod, which lands as a colony hub. Once a colony exists, a free shuttle flies between colonies. Every colonized planet keeps running.
- Trade: a silo's cargo route launches its store to landing pads on another planet. Gorr has tungsten, Nix has ice.
- Climate damage per planet drives storms that destroy buildings on the surface (no peaceful mode, per Nuno); force fields cost 4 MW idle and 16 MW in a storm. Fission reactors melt down without cooling water.
- Shortcuts are switches per planet, on by default once researched, so a colony can stay clean while the home world runs dirty. Every age has a clean path that never needs the shortcut. Fast planet breaking can only be shielded after its clean tech. Forest cover counts: clearing it removes a natural sink.
- Blueprints are per player save (not shared between saves). Builder drones take parts from any chest in their dock's range except requester chests.
- AI: Self-improvement and Bounded AI exclude each other. A self-improving AI that outruns its oversight by more than 5 points causes incidents (power grab, retooled assemblers, dismantled buildings).
- Rivals: one civilization per planet (the Vey, Kesh, Ilu, Dravani, Somm), met when they grow close or after 20 minutes. Relations drift with borders, climate damage and self-improving AI; trade posts raise them. Rival bases grow works (with smoke), outposts, watchtowers and, from their second age, a walled capital. Raids grow with their age and with every raid (up to 36 units, in up to three columns: spearmen, riflemen, tanks, then drones); a red arrow points to raiders off screen. A rival at war raids you; win by war score (towers, walls, barracks squads) and then assimilate them (their capital ships tribute and they hand over techs) or raze them. If they win, you are assimilated and the game is lost (a pre-war save lets you go back). Peace all the way is possible. Every star system settled by seed ships has its own rival too.
- Orbital platforms: one layer, 64×64, starting with a 12×12 deck. Mass is deck tiles plus 1.5 per building tile; speed grows with thrusters and falls with the square root of mass. Each thruster burns 3 MW of fuel in flight only. Rocks come every ~5.5 s in flight and ~8 s in the belt, none while parked over a planet; a rock that gets through wrecks the building it hits (never the helm) or holes bare deck. Platforms have no weather, rivals or climate.
- Thren ruins: placed from the world seed (Ember 4, other worlds 3, Cinder 2, none on Moru, rings or platforms), at least 20 tiles from where you land; nothing is built on them. A dig takes 2.5 s by hand (1.25 after Thren glyphs). Rivals dig ruins within their land + 12 tiles every 150 s, +40 industry a relic times (1 + their age). A weather ward drains 0.04 climate damage a second, lets 0.01 a second go into the deep, holds up to 60, and dumps it all after 4 s without power. The Call needs the Solar System Age; light takes 4 game seconds a light-year (seed ships fly at a tenth of that). Verdict thresholds: welcome at a record of +5 or more, hush at -30 or less.
- Galactic Age (after the sphere): the star-lifting forge runs on a finished sphere and makes star matter; seed ships cross up to 12 light-years at ten years a light-year (40 game seconds) and land a starter factory. A courier carries the engineer between settled stars. A sphere around another star takes 1,000 collectors launched from its world. Each star system's rival is a per-system rival. Beyond: Stellar engineering opens megaprojects (thinking shell 400 lattices, ringworld 600 spans, accretion engine 300 vanes, Last Lantern 200 cells). Heat Death: an aeon is 120 game seconds; blue stars die in aeon 1, white 2, yellow 3 (the Hearth at 3.5), orange 4, red 5; the Maw's disk falls to 0.55 per aeon, floor 5%; the Lantern banks frac x disk / 90 per second.
- Silos need 6 tiles clear of machines and other silos to launch (the plume), so spaceports sit apart. Paved roads speed walking.
- Dyson sphere progress is 30% swarm (5,000 collectors), 30% belt (5 million asteroid ore from mining ships) and 40% dismantled planets (planet breakers). Its power counts toward the Kardashev rating; finishing it opens the Galactic Age.
- Quartz (for silicon) lies only underground on Ember.
- Three underground layers; rock is dug by hand from open floor; mine lifts carry items and power between layers.
- Caves seep water (faster deeper down). Coal-fired Newcomen pumps drain them. Flooded caves, and wide halls without timber props within 2 tiles, build roof strain until they cave in. A cave-in collapses every layer above and opens a sinkhole on the surface that swallows buildings. Landfill fills sinkholes and water.

## Agents (WebMCP)

When the browser supports [WebMCP](https://developer.chrome.com/docs/ai/webmcp/imperative-api) (`document.modelContext`), the page registers `kardashev_*` tools: `state`, `look` (text map), `inspect`, `walk`, `mine`, `place`, `rotate`, `recipes`, `craft`, `insert`, `take`, `set_recipe`, `research`, `stairs`, `planets`, `launch`, `travel`. They call the same functions as the human controls. Without WebMCP, the same calls are on `window.KARDASHEV.api`.

## The look: Night shift diorama

Days are bright; through dusk the planet sinks into deep blue and at night only what you build gives light: furnaces, running machines, lit belts, lamps, live power lines. Idle machines stay dark, so a stopped line shows at a glance. Zoom out on a planet's surface and the map tilts into a slab of land whose front face cuts through the mine layers below (`diorama.js`). Menu > Look switches to the older daylight look; `#day` in the address does the same for one visit.
