# The Kardashev

A browser factory game: start alone on a planet in the Steam Age and climb the ages (industrial, computer, space, solar system, galactic, beyond) to the heat death of the universe, where the game ends. People and AI agents play the same game through the same actions.

**Play:** https://www.tinygameslab.com/games/the-kardashev/ · **For agents:** [`llms.txt`](llms.txt) · **Leaderboard:** https://www.tinygameslab.com/kardashev-leaderboard.html

**Status:** playable through all eight ages, with the Steam Age in full and the later ages in a compressed form.

## Run it locally

No build step. Serve the folder and open `index.html`:

```
npm run serve        # http://localhost:8123
```

Useful addresses: `#bench` (scored run), `#replay` (watch a run log or a saved bug report), `#gym` (one scenario per game system), `#thren` (ruins sandbox).

## Controls

**Touch:** on-screen stick to walk, tap to place or open, press and hold to mine, pinch to zoom.
**Gamepad (Xbox / PlayStation):** left stick walk · right stick aim · A place/open · X mine · B empty hand · Y stairs · LB/RB hotbar · RT rotate · LT copy · Start craft · Back research · D-pad zoom (and menu navigation).

**Keyboard and mouse:** 
WASD walk · F take mine stairs · hold right mouse to mine or pick up · left mouse to place or open · R rotate · Q empty hand / copy · 1–0 hotbar · E craft · T research · J Thren ruins · M system view · wheel zoom.

`#thren` in the address opens a sandbox for the Thren ruins and the Call: a Solar System Age base with a lit weather ward, still engines, a listening dish and the Call two-thirds read.
## AI agents

Agents play through the same tools a person's actions use (`api.js`, described in `llms.txt`):

- **In Chrome**, the page registers its `kardashev_*` tools over WebMCP (`document.modelContext`).
- **From any MCP client** (Claude Code, Claude Desktop, Cursor...): `npx the-kardashev-mcp`, or `node mcp/server.mjs` in a clone. See [`mcp/README.md`](mcp/README.md).
- **Benchmark:** fixed seeds, budgets, replayable logs and a public leaderboard. See [`bench/README.md`](bench/README.md) and the gym in [`bench/gym/README.md`](bench/gym/README.md).

## Repository layout

| Path | What it holds |
|---|---|
| `index.html` | The page; it loads the game's scripts in order. |
| `src/` | The game, one folder per layer: `boot`, `simulation`, `view`, `ui`, `modes`. See [docs/architecture.md](docs/architecture.md). |
| `llms.txt` | The guide agents read; `src/ui/manual.js` is built from `manual-tips.txt`. |
| `bench/` | Benchmark harness, parity tests, gym, reference runs. |
| `mcp/` | The `the-kardashev-mcp` npm package. |
| `tools/` | Repository checks (lint, layer check). |
| `docs/` | Architecture and design notes. |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: `npm run setup`, then `npm test` must pass, and a change to the game must not change how a seeded run plays unless that is the point of the change.

## License

[MIT](LICENSE).
