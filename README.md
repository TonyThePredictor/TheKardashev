# The Kardashev

A browser factory game: start alone on a planet in the Steam Age and climb the ages (industrial, computer, space, solar system, galactic, beyond) toward the heat death of the universe.

**Status:** playable Steam Age prototype.

## Run it

No build step. Serve the folder and open `index.html`:

```
npx http-server -p 8123
```

## Controls

**Touch:** on-screen stick to walk, tap to place or open, press and hold to mine, pinch to zoom.
**Gamepad (Xbox / PlayStation):** left stick walk · right stick aim · A place/open · X mine · B empty hand · Y stairs · LB/RB hotbar · RT rotate · LT copy · Start craft · Back research · D-pad zoom (and menu navigation).

**Keyboard and mouse:** 
WASD walk · F take mine stairs · hold right mouse to mine or pick up · left mouse to place or open · R rotate · Q empty hand / copy · 1–0 hotbar · E craft · T research · wheel zoom.

## Code layout

| File | What it holds |
|---|---|
| `data.js` | Ages, planets, items, buildings, recipes, research, milestones. New ages add rows here. |
| `world.js` | `Planet` (one layer: the surface or an underground level), digging, stairs/lift pairs, belt links, and power networks across layers. |
| `sim.js` | 60 tick/s simulation: drills, furnaces, belts, inserters, assemblers, labs, steam power, crafting, goals, save/load. |
| `render.js` | 2D top-down canvas renderer and procedural sprites. The later 3D interplanetary view will be a separate renderer. |
| `ui.js` | HUD, windows, input (mouse, keyboard, touch, gamepad), sound and the main loop. |
| `api.js` | The shared action layer in tile coordinates (state, look, walk, mine, place, craft, insert, stairs...) and its WebMCP tools for AI agents. |
| `demo.js` | "Watch Claude play": a scripted run that uses the same actions as a player. |

## Prototype guesses (to revisit)

- No pipes: offshore pump, boiler and steam engines connect by touching.
- Belts have a single lane.
- Player inventory is unlimited.
- Saves live in the browser's localStorage.
- Three underground layers; rock is dug by hand from open floor; mine lifts carry items and power between layers.
- Caves seep water (faster deeper down). Coal-fired Newcomen pumps drain them. Flooded caves, and wide halls without timber props within 2 tiles, build roof strain until they cave in. A cave-in collapses every layer above and opens a sinkhole on the surface that swallows buildings. Landfill fills sinkholes and water.

## Agents (WebMCP)

When the browser supports [WebMCP](https://developer.chrome.com/docs/ai/webmcp/imperative-api) (`document.modelContext`), the page registers `kardashev_*` tools: `state`, `look` (text map), `inspect`, `walk`, `mine`, `place`, `rotate`, `recipes`, `craft`, `insert`, `take`, `set_recipe`, `research`, `stairs`. They call the same functions as the human controls. Without WebMCP, the same calls are on `window.KARDASHEV.api`.
