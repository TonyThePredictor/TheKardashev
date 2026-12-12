# The gym: every system on its own

The benchmark (`bench/`) asks an agent to climb the whole game. When an agent stalls there, it is hard to tell whether a system is broken, its tools say too little, or the agent just plans badly. The gym splits the question: one small scenario per system, with the parts already in the pockets (and sometimes a running power plant or a smelting line already built), one goal, and a check that reads the game state. If an agent cannot make a system work here, alone, the system or its tools are the problem.

- **The systems.** `gym.js` (`GYM.SYSTEMS`) lists every system with the code, buildings and agent tools it owns: 34 systems. `node bench/gym/coverage.mjs` fails if any building type, agent tool or game file in `index.html` has no system, or a system has no scenario.
- **The scenarios.** `GYM.SCENARIOS`: 35 (layout has two: a planned row and a blueprint copy). Same seed as the benchmark (20261205), a budget of calls and game time each. Checks count only what the system did: items put in by hand are tracked per building, so "gears in a chest" means gears an inserter put there.
- **Agents.** `node bench/gym/server.mjs --scenario <id> --port N --player .. --model ..` runs a scenario through the benchmark's own tools and fair clock (`bench/game.mjs`, `bench/run-log.mjs`). `BENCH_PORT=N node bench/play.mjs gym` shows the goal and how far you are; every result carries `gym: {passed, progress}`. The run ends when the goal is met or the budget is spent. `--list` prints every scenario. `agent-prompt.txt` is the prompt used for Claude Code subagents.
- **Watching.** The server serves the game: open `http://127.0.0.1:N/` to watch the run live in the replay viewer (`#replay&log=/log&live=1`). A finished log (`bench/gym/runs/*.jsonl`) replays in `#replay` like any benchmark run, with the goal and the check shown.
- **People.** Open the game with `#gym` for the list and `#gym=<id>` to play one: the same start, the same goal card and check, and your best game time per scenario kept in the browser, to set beside the agents'.
- **Self-test.** `node bench/gym/selftest.mjs` runs the parity tests' scripted engineers (`bench/parity`) in the gym starts and checks that the gym's check sees their work.

## Round 1: Claude Haiku 5.5, 2026-12-12 (game dd00c50 / 23528c6)

Haiku 5.5 as Claude Code subagents (Agent tool), one gym server each, reading only `llms.txt`. Logs: `results/2026-12-12_haiku/`.

**35 of 35 passed.** Every system works in isolation for Haiku, mostly in under 20 calls:

| system | scenario | calls | | system | scenario | calls |
|---|---|---|---|---|---|---|
| hand work | hand | 9 | | trains | trains | 8 |
| smelting | smelting | 10 | | signal logic | signals | 4 |
| drills | drills | 6 | | solar | solar | 8 |
| steam power | steam | 16 | | climate | climate | 18 |
| assemblers | assembly | 8 | | fission | fission | 24 |
| chests and inserters | inserters | 7 | | fusion and minds | minds | 10 |
| belts | belts | 6 | | drones | drones | 6 |
| research | research | 12 | | boosters | boosters | 17 |
| layout | plan-row | 11 | | people | people | 8 |
| layout | blueprints | 6 | | rivals | rivals | 8 |
| production stats | production | 6 | | war | war | 13 |
| caves | caves | 17 | | rockets | rockets | 27 |
| mine lifts | lift | 15 | | colonies | colonies | 21 |
| drainage | drainage | 17 | | platforms | platforms | 10 |
| fluids | fluids | 10 | | Dyson sphere | dyson | 13 |
| oil | oil | 36 | | galaxy | galaxy | 5 |
| ruins | ruins | 13 | | megaprojects | mega | 15 |
| warnings | warnings | 9 | | | | |

Two first-round checks were too loose and were tightened before re-running (both re-runs passed): the row of assemblers passed on layout alone with no power or production (now 20 gears made from the belt), and the cave passed before the roof had settled (now it must hold for a minute).

So the benchmark's troubles (hand-feeding instead of belts and inserters, plan_row unused, stuck before Chemistry) are not a system that fails alone: when told to, Haiku chains inserters and belts without hands in 6 to 11 calls. They come from putting systems together over a long run, deciding to automate unprompted, and keeping it fed.

What cost the agents calls, by how often it came up:
- **`llms.txt` is cut off.** It is 33 KB; most subagents' first read stopped at about 32 KB and they fell back on `kardashev_manual` and `help`. Keeping the guide under 30 KB (or splitting it) would let a whole read land.
- **Hand caps nobody states.** A silo takes 20 of each part per insert (rockets: about 15 inserts for one rocket), a barracks about 60 rounds and 30 plates, a compute farm refuses processors past 50. `item_info` could say each building's hand cap and point to an inserter.
- **Distiller outputs.** `inspect` names a distiller's output pipes only once pipes touch it; Haiku placed and inspected a pipe per side (about 8 calls).
- **Warnings come late.** A machine that never ran shows no warning until it has stood dry a minute, so a fresh unfuelled line looks fine on the HUD.
- **Payload first.** `launch` and `seed` refuse until the payload is in the silo; Haiku found it by trial (the error says so).
- **Argument names.** `craft` takes `recipe`, not `item`; `train` takes `id` and `action`. The usage in a failed call's answer fixed it in one step every time.

Known limit: the fission check counts a cooled, fuelled reactor on a pole as running even with no load drawing power.
