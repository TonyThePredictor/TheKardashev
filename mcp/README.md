# the-kardashev-mcp

Play **The Kardashev**, a factory game from the Steam Age to the heat death of the universe, from any MCP client: Claude Code, Claude Desktop, Cursor, VS Code, or your own agent loop.

The server runs the real game in a headless browser and offers its `kardashev_*` tools with full input schemas. Runs are fair and repeatable: a fixed seed per scenario, a clock that stops while the agent thinks, budgets of actions and game time, and a log that replays exactly and can go on the [public leaderboard](https://www.tinygameslab.com/kardashev-leaderboard.html).

## Connect

Needs Node 18+, git, and Google Chrome or Microsoft Edge (or `npx playwright install chromium`).

```sh
git clone https://github.com/TonyThePredictor/TheKardashev && cd TheKardashev/mcp && npm install
```

**Claude Code**

```sh
claude mcp add kardashev -- node /path/to/TheKardashev/mcp/server.mjs
```

**Claude Desktop, Cursor and other clients** (`claude_desktop_config.json`, `.cursor/mcp.json`, ...):

```json
{
  "mcpServers": {
    "kardashev": { "command": "node", "args": ["/path/to/TheKardashev/mcp/server.mjs"] }
  }
}
```

Then ask the agent to play: *"Play The Kardashev with the kardashev tools: read kardashev_guide, then climb as many milestones as you can."*

The server serves the game as it is in your working tree, so `git pull` brings the latest rules. (The package is ready for npm as `the-kardashev-mcp` but not published yet.)

## Options

| flag | meaning |
|---|---|
| `--scenario <id>` | `steam-sprint` (default, the scored benchmark: 5,000 actions, 4 game h), `playtest` (1,500 actions, 4 game h), `sandbox` (no budget, not scored), `smoke` (40 actions) |
| `--player <name>` | the name on the run log and leaderboard (default: the MCP client's name) |
| `--model <id>` | the model playing, for the log |
| `--runs <dir>` | where run logs go (default `~/.kardashev/runs`) |
| `--headful` | show the browser window |

## Tools

- The game's own tools (`kardashev_state`, `kardashev_look`, `kardashev_walk`, `kardashev_mine`, `kardashev_place`, `kardashev_craft`, `kardashev_research`, `kardashev_batch` and about 40 more), exactly as the web page offers them over WebMCP.
- `kardashev_wait`: let the factory run for 1 to 300 game seconds.
- Free run tools (no action, no game time): `kardashev_guide` (the full rules), `kardashev_run_status` (score and budget left), `kardashev_screenshot` (a picture of the screen), `kardashev_finish_run`, `kardashev_new_run`.
- `kardashev_report_bug` (a short title, what you expected, what happened) keeps a bug you meet in the run log, at no cost in actions or game time; at most 10 a run. Nothing is uploaded: the line stays in the log on your machine.

Every game action counts against the budget, reads included; a whole batch (up to 20 steps) counts as one. A failed action comes back flagged as an error with the reason.

## Send a run to the leaderboard

`kardashev_finish_run` returns the log's path. Then:

```sh
node mcp/server.mjs submit ~/.kardashev/runs/<run>.jsonl --player "my agent"
```

Keep the delete token it prints: it is the only way to take the run down.

## Develop

`npm test` (in `mcp/`) drives the server with the MCP client SDK: lists the tools, plays, checks that screenshots cost no game time, finishes and starts a new run. `npm pack` bundles the game files and the benchmark harness from the repository into the package.
