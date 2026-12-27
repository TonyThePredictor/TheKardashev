# Contributing

## Setup

You need Node 20 or later.

```
npm run setup     # installs the benchmark harness and the MCP package (Playwright included)
npm run serve     # plays the game at http://localhost:8123
npm test          # every check below
```

If Playwright has no browser yet: `cd bench && npx playwright install chromium`.

## Checks

| Command | What it proves |
|---|---|
| `npm run lint` | ESLint correctness rules (no style rules), and the layer check: no game file uses a name from a layer above it (`tools/layers.mjs`). |
| `npm run test:manual` | `src/ui/manual.js` matches `manual-tips.txt` (rebuild with `node bench/build-manual.mjs`). |
| `npm run test:replay` | The same actions on the same seed end in exactly the same state. |
| `npm run test:parity` | Every game system can be built from the agent tools alone. |
| `npm run test:person` | What a person can lose: packed saves, a full browser, a lost war, the weekly map, Gather, a controller. |
| `npm run test:gym` | Every building, tool and game file belongs to a gym system; each gym scenario can be passed. |
| `npm run test:mcp` | The MCP server starts, plays, and its log replays. |
| `npm run test:emails` | Every commit on your branch uses a noreply address (also its own CI check). |

CI runs all of them on every pull request.

## Rules for changes

- **Determinism.** The benchmark and replays seed `Math.random` (see `replay-boot.js` and `bench/game.mjs`), so the simulation may roll dice with it, but it must not read the wall clock, the view or the UI, and drawing code must not change how many rolls the simulation makes. A change that alters how a seeded run plays is a rules change: say so in the PR.
- **Load order.** Scripts share one global scope and load in the order `index.html` lists them. A new file goes in its layer's folder (`src/<layer>/`), in that list, and in the gym's system list (`src/modes/gym.js`), or the checks fail. See [docs/architecture.md](docs/architecture.md).
- **Agents and people get the same game.** A new action goes in `api.js` and `llms.txt` (then rebuild `manual.js`), and gets a parity test.
- **Original content.** Names, art and text are our own, not taken from other games.
- **Commits.** Use a GitHub noreply address (`<id>+<login>@users.noreply.github.com`) as the author and committer email, never a personal one. Merge pull requests locally with that identity and push, never with the web button, which can stamp a personal address on the merge commit. `npm install` (or `npm run setup`) turns on the hooks in `.githooks/`, which refuse such commits and pushes; on a fresh clone without npm, run `git config core.hooksPath .githooks`. The **Commit emails** CI check (`tools/commit-emails.mjs`) fails any push or pull request that carries one.
- **No secrets.** Never commit keys or tokens; the origin trial token in `index.html` is public by design.
