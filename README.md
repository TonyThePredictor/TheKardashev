# The Kardashev

A browser factory game: start alone on a planet in the Steam Age and climb the ages (industrial, computer, space, solar system, galactic, beyond) toward the heat death of the universe.

**Status:** playable prototype from the Steam Age to the Space Age: the Steam Age in full, compressed Industrial, Computer and Space Ages, a rocket silo, a 3D flight to another planet and a colony there.

## Run it

No build step. Serve the folder and open `index.html`:

```
npx http-server -p 8123
```

## Controls

**Touch:** on-screen stick to walk, tap to place or open, press and hold to mine, pinch to zoom.
**Gamepad (Xbox / PlayStation):** left stick walk · right stick aim · A place/open · X mine · B empty hand · Y stairs · LB/RB hotbar · RT rotate · LT copy · Start craft · Back research · D-pad zoom (and menu navigation).

**Keyboard and mouse:** 
WASD walk · F take mine stairs · hold right mouse to mine or pick up · left mouse to place or open · R rotate · Q empty hand / copy · 1–0 hotbar · E craft · T research · M system view · wheel zoom.

## Code layout

| File | What it holds |
|---|---|
| `data.js` | Ages, planets, items, buildings, recipes, research, milestones. New ages add rows here. |
| `world.js` | `Planet` (one layer: the surface or an underground level), digging, stairs/lift pairs, belt links, and power networks across layers. |
| `sim.js` | 60 tick/s simulation of every colonized planet: drills, furnaces, belts, inserters, assemblers, labs, steam and solar power, rocket silos, flights and colonies, crafting, goals, save/load. |
| `render.js` | 2D top-down canvas renderer and procedural sprites, including the liftoff and the landing pod. |
| `space.js` | The 3D system view (perspective canvas): rocket and shuttle flights, and a look-around view to travel between colonies. |
| `ui.js` | HUD, windows, input (mouse, keyboard, touch, gamepad), sound and the main loop. |
| `api.js` | The shared action layer in tile coordinates (state, look, walk, mine, place, craft, insert, stairs...) and its WebMCP tools for AI agents. |
| `demo.js` | "Watch Claude play" (the Steam Age and a mine) and "Watch Claude reach the stars" (a time-lapse from the end of the Steam Age to a colony on Velm). Both are scripted; skipped hours are marked in the captions. |

## Prototype guesses (to revisit)

- No pipes: offshore pump, boiler and steam engines connect by touching.
- Belts have a single lane.
- Player inventory is unlimited.
- Saves live in the browser's localStorage.
- The Industrial, Computer and Space Ages are compressed: a few technologies each, no oil or fluids. Quartz (for silicon) lies only underground on Ember.
- A rocket is 20 parts; the engineer rides along with the colony pod, which lands as a colony hub (storage, 300 kW reactor, power pole). Once a colony exists, a free shuttle flies between colonies. Every colonized planet keeps running while you are away.
- Three underground layers; rock is dug by hand from open floor; mine lifts carry items and power between layers.
- Caves seep water (faster deeper down). Coal-fired Newcomen pumps drain them. Flooded caves, and wide halls without timber props within 2 tiles, build roof strain until they cave in. A cave-in collapses every layer above and opens a sinkhole on the surface that swallows buildings. Landfill fills sinkholes and water.

## Agents (WebMCP)

When the browser supports [WebMCP](https://developer.chrome.com/docs/ai/webmcp/imperative-api) (`document.modelContext`), the page registers `kardashev_*` tools: `state`, `look` (text map), `inspect`, `walk`, `mine`, `place`, `rotate`, `recipes`, `craft`, `insert`, `take`, `set_recipe`, `research`, `stairs`, `planets`, `launch`, `travel`. They call the same functions as the human controls. Without WebMCP, the same calls are on `window.KARDASHEV.api`.
