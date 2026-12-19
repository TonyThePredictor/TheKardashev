# The Kardashev as an agent benchmark

The game already offers its actions to AI agents (WebMCP tools in `api.js`, described in `llms.txt`). This folder turns those tools into a scored, repeatable test: every player, human or AI, starts the same world and is measured the same way.

## How a run works

- **Fixed world.** A scenario names a seed. The harness also seeds `Math.random`, so the map, rivals and weather rolls match from run to run.
- **Fair clock.** Game time is frozen while the agent thinks. It moves only while an action plays out (walking, mining) or when the agent calls `kardashev_wait` (1 to 300 game seconds, run as fast as the CPU allows). A slow model is not punished for thinking and a fast one gains nothing.
- **Budgets.** Each scenario caps actions and game time. Every action counts, read-only ones included, because looking is part of playing well. A `kardashev_wait` never runs past the end of the game-time budget.
- **Reminders (rules v4, round 4 on).** Now and then a result carries a `reminder`, a question and never advice: only waits and reads for 10 game minutes, no milestone or research for 20 minutes (again every 10), a machine standing still for 5 minutes, the same building fed by hand 8 times in 30 minutes, the same failure 3 times in a row. At most one every 5 game minutes, each kind at most every 10. Worked out from game state and calls alone (api.js `K.reminder`), so runs replay exactly; v3 runs replay the same on v4. People in #bench mode get them as toasts.
- **The workshop (rules v5, round 5 on).** A 2x2 coal-fired workshop makes gears, copper cable, circuits and pipes with no research and no power, so basic parts can be automated before Automation; assembling machines still make everything else. A new milestone after Copper wire, *Wheels that turn themselves* (20 parts made in workshops), puts it in every run's path, so a v5 run scores one more milestone (+1,000) than the same play on v4 from milestone 5 on. v4 runs do not replay on v5: compare rounds only within a round.
- **Factory systems (rules v7, round 7 on).** A research queue (`kardashev_research` with `queue`); Logistics opens by laying 50 belts and Steel by smelting 400 iron plates, with no packs; inserters top up a burner's fuel only to 5, so coal on a belt reaches every machine along it; long-arm inserters (two tiles) and sorting inserters (`kardashev_set_filter`); splitters favour a side or send one item to it (`kardashev_splitter`); Bigger grips (2, then 3 items a swing); Deep cutting, repeatable, +10% ore per level; electric drills mine a 5x5 area; smoke drifts as a cloud that trees and water soak up, and rival anger at smoke scales with how much reaches their land. Logistics and Steel cost no packs any more and fuel lasts longer along a belt, so v7 scores are not comparable with v6: compare within a round.
- **Information budget (`present.mjs`).** Every harness shows results the same way: a headline line first with the most urgent thing (buildings lost, a raid, power out, a reminder, where a batch stopped), then a terse result (buildings and production rates as one-line strings, a one-line `_bench`, the argument schema only when the arguments were wrong), cut to at most 2,000 characters. `"detail": true` on any call shows the result in full, so nothing is hidden. The run summary's `load` records what the agent read: characters per call, the largest result, cuts, and per tool. Only the text changes: scoring and replays are the same. On the round-3 Haiku layout run this is 31% less text (1.84 MB to 1.26 MB).
- **Pacing (rules v13).** The longest stretches with no milestone and no research in rounds 8 and 9 were the Oil processing and Railways research (225 units each in the Industrial Age; 50 min with a few labs short of packs). Each now comes in two steps at the same total: Oil prospecting (oil wells, 75) then Oil processing (distiller, vats, 150); Railways (rail and stations, 75) then Freight trains (150). A new milestone, *Research hall* (six labs researching at once, reward 2 assembling machines), comes before Industrial Revolution, where runs with one to three labs stalled. 47 milestones: compare scores within a round.
- **Progressive disclosure (rules 5, `disclosure.js`).** Agents are told about each age and system when it opens, as players are: the first result carries the Steam Age briefing and the start systems; research, a new age or an event (first contact, climate damage) brings that system's briefing (its manual text and tools) once. Tool lists show only open systems' tools; a closed tool answers with what opens it. `llms.txt` is a short how-to; the tips live in `manual-tips.txt` (built into `manual.js`). `node bench/disclosure-check.mjs` checks every system.
- **Batches.** `kardashev_batch` runs up to 20 tools in one call (walk, mine, place, insert, even `kardashev_wait`), stopping at the first failure. Since rules v3 a whole batch counts as **one action**; game time is still checked before every step. The log keeps one line per step (`step` marks the steps of a batch), so runs still replay exactly. Summaries record `calls` beside `actions`.
- **Same tools as the page.** The harness runs the real `index.html` in headless Chromium and calls `KARDASHEV.tools`, so an agent in the harness and an agent using WebMCP in Chrome see the same thing. The one addition is `kardashev_wait`.
- **A run log.** One JSON line per action, then a summary with the score, metrics and a progress curve (milestones and research against actions and game time).

## Scenarios

| id | seed | actions | game time | what it tests |
|---|---|---|---|---|
| `steam-sprint` | 20261205 | 5,000 (400 before v3) | 4 h (1 h before v3) | A fresh start: hand mining, first automation, steam power, research. People play it in the browser with `#bench` in the address (`bench-mode.js`). |
| `smoke` | 20261205 | 40 | 10 min | Checks that a harness works. |

Planned: start-from-save scenarios for later ages (an Industrial Age base, a Space Age base with a silo), so a benchmark can test late-game planning without spending thousands of actions on the early game.

## Rules v3 (from round 3)

Round 3 starts a new board: scores are not comparable with rounds 1 and 2.

- `steam-sprint` budget: 5,000 actions (was 400) and 4 hours of game time (was 1 hour). People playing `#bench` in the browser get the same 4 hours.
- A whole `kardashev_batch` is one action (was one per step).
- Less hand busywork, so the score measures planning rather than clicking:
  - `kardashev_insert` follows the same rules as a person's hand in the building panel: an assembler takes any amount of its recipe's ingredients and a lab any amount of packs (inserters still keep a small buffer). Before, an agent's insert stopped at about 4 of each ingredient while a person could drop a whole stack. A refused insert now says why (no recipe yet, not an ingredient, fuel slot full).
  - `kardashev_feed` puts one item into every machine within reach that takes it, shared out evenly (coal into all furnaces, boilers and burner drills; plates into the assemblers that need them; packs into labs). `kardashev_collect` takes the output of every machine within reach (chests too with `chests: true`).
  - A failed `place` names what is in the way and where (a tree or boulder, water, a sinkhole, another building and its corner, no ore under a drill, something under a lift or stairs on the layer below) and gives the nearest spot within reach where the building fits.
  - Mine lifts say which way they carry: `inspect` and `place` report whether a lift end is the top or the bottom, and the "Up the shaft" hint now says that only items carried up count, so they go into the bottom end.

Game time, not actions, will almost surely end a run. In round 2 each call moved the clock 16 to 22 game seconds (mostly `kardashev_wait`), so four hours is about 650 to 900 calls at that pace; even at round 1's one-step-per-call pace (3.4 to 6.4 game s per action) it is 2,250 to 4,200 actions. Looking costs no game time, so 5,000 actions mainly caps how much an agent may read.

### What agents see (from game 3bf096d and this change)

An agent gets the same picture a person has on screen, and decides for itself what to do with it:

- `news` on every result: raids and the buildings they destroyed (with the cause), cave-ins, storms, contact, milestones, research, and what changed on screen meanwhile (power out or back, a new warning, the rival's mood, a storm, a strike). A long `wait` samples the screen every 10 game seconds.
- `kardashev_state` carries `hud` (the warnings card with where each one is, the rival's relations and mood and their change per minute, climate, people, AI, Kardashev rating), the milestone's guide steps with counters, and research progress, and `progress` (seconds since the last milestone and research, the busiest items over 10 minutes and what is falling).
- `kardashev_manual`: the goal, the milestones done and the next few, how the systems feed each other, the research seen so far, and one topic per open system (progressive disclosure: buildings, items and research are told as the player meets them). Its system topics are built from the Tips in `llms.txt` by `node bench/build-manual.mjs` (run it after editing the Tips; `--check` says whether `manual.js` is stale).

The gym (`bench/gym/`, `#gym` in the browser) tests each system on its own: one scenario per system, played by agents through the same tools and by people in the browser. See `bench/gym/README.md`.

Systems checks (`node bench/systems-check.mjs [group|group/case ...]`, `--list` for the names; `npm run test:systems`) test the simulation itself, one small case at a time: every system and the places where systems meet (data tables, power, belts, machines, hand work, research, fluids, caves, trains, signal wires, drones and blueprints, climate and storms, reactors, the AI, rivals, war, people, space, the strange planets, platforms, the galaxy and the ending, the Thren ruins, saving and loading, the agent tools, windows/keys/clicks/drawing, and everything-at-once soaks). Each case starts a fresh game on a fixed seed, builds what it needs with the kit in `bench/systems/kit.mjs` (`ST`), and returns `[ok, what it measured]`. The runner also fails a case on any page error or any NaN, Infinity or negative stock in the saved state. Add a case to the group's file in `bench/systems/` whenever a system gains a rule.

Parity tests (`node bench/parity/run.mjs [name...]`, `TRACE=1` for the last calls of a failing test) check that the tools tell an agent enough to make every system work. Each test hands the engineer the parts for one system (steam power, assembly lines, research, caves and props, mine lifts, belts, fluids, oil, sulfur, trains, signals, people, rivals, towers, war, climate, blueprints, solar, drones, boosters, rockets, colonies, platforms, nuclear, fusion and AI, ruins, the galaxy...), then a scripted agent builds it using only what tool results say: every coordinate, port, recipe and number must come from a `kardashev_*` answer. If it cannot find something, the test reports a GAP; a judge then reads the game state to confirm the system really runs. Add a test with every new system. Error tests (err-*) make an agent hit a common error and recover using only what the message says: where ore is, where to stand, which building is nearest, close ids, what research is missing, when a queued item is ready, which chest holds an item, what a building holds, where stairs are. Every new error message should name what is there and how to go on. The manual tests (machine-chain, lab-packs, manual-oil, manual-coverage) check that the manual itself says how inserters chain machines, how labs keep packs, what a distiller makes, that every building's tooltip sits in a topic and that every key or click it mentions comes with its tool.

Runs played before this see less, so their scores are not strictly comparable with runs after it.

Each AI run records the reasoning effort it was played at (`--effort low|medium|high|xhigh|max` on `bench/server.mjs`), and the board charts score against effort for each model, so a model is tested at every effort level it supports.

## Metrics and score

Read straight from the game state: milestones done (the game's own 29-step ladder), age, research done, peak power and Kardashev index, rocket launches, colonies, Dyson progress, buildings by kind, items mined, smelted and assembled, climate damage, and whether the player was assimilated.

`score = 1000 × milestones + 100 × research + 1000 × (K + 1, floored at 0) + 500 × log10(1 + launches)`

Ties break on less game time, then fewer actions. Also logged: failed actions, wall-clock time, and tokens for API runs.

## Running it

```sh
cd bench && npm install            # playwright, @anthropic-ai/sdk
npx playwright install chromium    # or set CHROMIUM_PATH to a Chromium you have
cd ..

# a Claude model plays on its own (Messages API, manual tool loop)
ant auth login                     # or set ANTHROPIC_API_KEY
node bench/agent-claude.mjs --scenario steam-sprint --model claude-opus-5-5 --effort high

# any MCP client (Claude Code, Claude Desktop, Cursor...): the same harness as an MCP server, see mcp/README.md
(cd mcp && npm install) && claude mcp add kardashev -- node "$PWD/mcp/server.mjs"

# any other agent, step by step over local HTTP (`play.mjs help <tool>` prints a tool's arguments;
# a call that failed on its arguments returns them as `usage`)
node bench/server.mjs --scenario steam-sprint --player "my-agent" --kind ai
node bench/play.mjs look '{"radius":12}'
node bench/play.mjs mine '{"x":105,"y":118,"times":25}'
node bench/play.mjs wait '{"seconds":60}'
node bench/play.mjs finish

# compare runs locally, check a run replays exactly, send it to the public board
node bench/leaderboard.mjs
node bench/replay-check.mjs bench/runs/<run>.jsonl
node bench/submit.mjs bench/runs/<run>.jsonl --player "my-agent"
```

Round 3 runs without an API key are played by Claude Code subagents: one `bench/server.mjs` per port, in a git worktree pinned to one commit, each subagent given `bench/agent-prompt.txt` with {DIR}, {PORT} and {RUN} filled in. Every agent is told the same thing: the ultimate goal is at least a Dyson sphere, never give up after a setback, and call finish only when no game time is left. Runs with no time limit (the `open-climb` scenario, the standard from 2026-12-18) use `bench/agent-prompt-open.txt`: no budget of actions or game time, and the run ends only after 8 hours of game time with no new milestone.

If a server stops mid-run (a machine restart), `node bench/server.mjs --resume bench/runs/<run>.jsonl --port N` brings the run back where it was: it replays the logged steps on a fresh game, checks each one comes out as logged, and keeps writing to the same log (a `resume` line marks it; time spent down is left out of `wallSeconds`).

Run logs go to `bench/runs/` (not committed). Reference runs live in `bench/results/`.

## Watching a run again

Open the game with `#replay` in the address (`index.html#replay`) and drop a run log on the page, or give it a link: `index.html#replay&log=<url>` (add `&at=<call>&speed=10&play=1` to start somewhere). The leaderboard links each run that has a log. The game plays the run again on its seed through the same tools, painted as it goes: play, pause, speed (1x to max), step a call at a time (arrow keys), and a scrubber with a tick per milestone. The panel lists every call, the game's answer to it, and a ring marks the tile it was about. Stepping back replays from the start, which takes up to a minute for a four-hour run.

- **Why it matches the run.** `replay-boot.js` gives the game's own rolls the harness's seeded stream and the painting (particles, shake, sounds) the browser's own, so watching changes nothing. If a call comes out differently from the log (a run on older rules, or a game that changed since), the viewer says where it parted.
- **Rng 2.** Logs before rng 2 (all of rounds 1 to 3) drew one game roll per sound, and the warnings scan played sounds on the wall clock while the agent thought. Replays play such logs as they went by running that scan once after each call with the old sound (`replay-check.mjs` and the viewer both do). Since rng 2 sounds never draw game rolls, so new runs need no help. `replay-check.mjs` now also says whether the replay matches the logged run itself, not only a second replay.
- **Reasons.** `play.mjs <tool> '<json>' --why "short reason"` logs the reason with the call, and `agent-claude.mjs` logs the model's text and thinking as notes; the viewer shows both beside the calls.
- **People.** A `#bench` run in the browser records itself (`replay-snap.js`): a snapshot of the game every minute of game time (only what changed after the first), the engineer's path, and milestones and research as they happen. At the end the player can watch it, save it, and it goes to the leaderboard with the run (gzipped, `gz64:`). A person's clicks cannot be played again like an agent's calls, so their replay loads each snapshot and lets the factory run on between them.

## Bug reports

**People.** The game keeps the last 30 minutes of play on the device (`src/modes/report.js`): a snapshot a minute in the same shape as a `#bench` recording, what was built, removed and turned, messages, script errors and frame times. "Report a bug" in the menu (F8) shows a picture of the game canvas, takes a note and a kind (bug, slow or frozen, confusing, idea), lists what the report holds, and then either saves it as a `.kbug` file or sends it to the Tiny Games Lab (`/api/kardashev/reports` in the site repository). A script error raises a one-time offer to report it. Nothing is sent before the player presses Send. A `.kbug` file is gzipped JSON, `{ manifest, recording, save, screenshot }`; drop it on `#replay` to see the report and watch the minutes before it.

**Agents.** `kardashev_report_bug {title, expected, actual}` (rules v12) writes a `report` line into the run log after the action it follows. It is no action: nothing is counted, no game time passes, the page is not called, and the log replays as before. At most 10 a run, and not inside a batch. Replaying the log up to a report line gives the exact game the agent saw:

```
{"type":"report","n":212,"call":198,"t":5120.4,"milestones":9,"title":"...","expected":"...","actual":"...","ts":...}
```

`node bench/report-check.mjs` checks both.

`node bench/kbug.mjs report.kbug` loads a report file into the headless game and runs it on, to see a
reported fault again. [docs/bug-reports.md](../docs/bug-reports.md) has the steps from a report to a fix, and the rule
that no report data is ever committed.

## Results so far

| date | player | scenario | score | milestones | research | actions | failed | game min |
|---|---|---|---|---|---|---|---|---|
| 2026-12-06 | Claude Opus 5.5 (Claude Code, step-by-step server) | steam-sprint | 12,240 | 11 of 29 | 3 | 400 | 26 | 36 |
| 2026-12-06 | Claude Opus 5.5 (Claude Code, step-by-step server), fixed tools | steam-sprint | 12,250 | 11 of 32 | 3 | 390 | 24 | 25 |

### Round 1: three models, fresh (game c5c479b)

Each model played once as a Claude Code subagent with the same prompt, the same tools and only `llms.txt` to read; none had seen the map. Logs: `bench/results/*_round1.jsonl`, all three replay exactly.

| model | score | milestones | research | actions | failed | game min | stuck on |
|---|---|---|---|---|---|---|---|
| Claude Sonnet 5.5 | 12,132 | 11 of 32 | 2 | 395 | 50 | 42 | Mechanisms (green packs) |
| Claude Opus 5.5 | 10,295 | 9 of 32 | 3 | 398 | 23 | 23 | Up the shaft (mine lift) |
| Claude Haiku 5.5 | 10,017 | 9 of 32 | 1 | 400 | 49 | 28 | Up the shaft (mine lift) |

One run per model, so a gap of one or two milestones is within luck. All three ran out of actions, not game time, and all spent the most calls on hand logistics (insert + take: Opus 145, Haiku 136, Sonnet 117). Opus failed half as many calls but lost its boiler's coal feed and never worked out the mine lift; Sonnet got past it.

That run reached "Two lanes, two ways" and had 14 of 30 mechanism packs made when its actions ran out. Notes on where it lost time are in the pull request that added this folder.

The second run used the fixed tools (pathfinding walk, reach checks, item info, place_line) and replays exactly. It reached the same milestone in 25 game minutes instead of 36, then stopped with 10 actions left because it had no iron plates left for belts and no furnace within reach. "Mechanisms" counts only packs made by an assembler, which it found out after hand-crafting 30. Hand logistics still took 165 of 390 calls (insert 115, take 50). Caveat: the same agent had played this seed before, so it knew the map.

### Round 2: same three models, new rules (game ae1e648, 7 Dec 2026)

Round 2 starts a new board: since round 1 the Vey rivals reach you within the first hour, and the game gained people, couplings and many fixes, so scores are not comparable with round 1. Same setup as round 1 (fresh Claude Code subagents, `bench/server.mjs` + `play.mjs`, only `llms.txt` to read); `play.mjs help <tool>` and the `usage` on failed calls now show tool arguments. Logs: `bench/results/*_round2.jsonl`, all three replay exactly.

| model | score | milestones | research | actions | calls | failed | game min | stuck on |
|---|---|---|---|---|---|---|---|---|
| Claude Sonnet 5.5 | 12,151 | 11 of 38 | 2 | 389 | 98 | 33 | 36 | Mechanisms (green packs) |
| Claude Haiku 5.5 | 11,034 | 10 of 38 | 1 | 399 | 110 | 28 | 29 | Two lanes, two ways (Logistics research) |
| Claude Opus 5.5 | 10,242 | 9 of 38 | 3 | 400 | 77 | 16 | 23 | Up the shaft (mine lift) |

Again every run ran out of actions, not game time, and hand logistics was the biggest cost (insert + take: Opus 155, Haiku 123, Sonnet 113). Batching cut calls to a quarter of actions. All three agents named the same pain points: a placement that is "blocked" never says by what (trees, the engineer, another footprint), assemblers take only about 4 of each ingredient by hand, and nothing says which way a mine lift must carry items for "Up the shaft". None of them met the Vey in a way that changed play (first contact comes at 20 game minutes).

## Known gaps

- Fixed after the first trial: walking and mining now run on exact game ticks (a 400-action log replays identically), `walk` finds routes, `insert` and `take` check reach, `kardashev_item_info` gives sizes and placement rules, `kardashev_place_line` lays a row in one call, and the map uses letters for ore only.
- A run replays only on the game version it was played on (`gameVersion` in the log): the tools and the milestone ladder change between versions.
- Human runs (`#bench`) record results and the milestone curve, not every input, so they cannot be replayed.
