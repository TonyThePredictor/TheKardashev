# Working on a bug report

A report made with "Report a bug" in the game (F8) is a `.kbug` file: gzipped JSON with the facts of
the run (`manifest`), a recording of the last minutes as snapshots (`recording`), and sometimes a save
and a picture. `src/modes/report.js` makes it, `#replay` opens it, and `bench/kbug.mjs` loads it into
the headless game.

## Reports are private

A report is a player's data. The note, the picture, the recording and the game state in it are never
published.

- Keep report files outside the repository (`/tmp`, or a `bug-reports/` folder, which git ignores).
- Never commit a `.kbug` file, nor a save, recording or fixture cut from one. `npm run lint` fails on a
  tracked report file.
- Never quote a player's note in a commit, a pull request, an issue or a code comment. Name the
  report by its code (`KB-XXXXXX`) and describe the bug in your own words.
- A test for the fix is built by hand: a small factory placed by the test itself, as the parity tests
  do, that shows the same fault. It holds nothing copied from the report.

## From a report to a fix

0. **Get it.** A report sent from the game is fetched by the steps in the site repository's
   `docs/kardashev-triage.md` (a one-time download pass). Its file holds the recording; its manifest
   comes from the database row: save it to a file and pass `--manifest m.json`.
1. **Read it.** `node bench/kbug.mjs report.kbug --run 0` prints the facts, the note and the errors
   the game recorded. `index.html#replay` opens the same file to watch the minutes before the report.
2. **Use the reported build.** The manifest names the game commit. Make a worktree there
   (`git worktree add /tmp/kb <commit>`), copy the current `bench/kbug.mjs` into it if that build has
   none, and run it from that worktree.
3. **See it again.** `node bench/kbug.mjs report.kbug --run 300` loads the last snapshot and runs the
   game on. `--at <game seconds>` starts earlier in the recording. It prints errors thrown by the
   simulation, page errors and console errors, and says `SEEN AGAIN` when one matches an error the
   report recorded. For a report without an error, compare what the note describes with the state:
   `--shot out.png` takes a picture, and `--json` gives the result to a script.
4. **Check main.** Run the same command in a checkout of main. If the fault is gone, the bug is
   already fixed: note the build and stop.
5. **Write the test first.** A parity or gym test that places the smallest factory showing the fault
   and fails on main.
6. **Fix it.** Then `npm run lint`, the new test, `npm run test:parity` and `npm run test:replay`.
   If the fix changes what the simulation does, say so in the pull request: scored runs are compared
   by rules version.
7. **Open a pull request.** It names the report code, the test and what changed. It is merged and
   published by the project's usual rules.

If the fault cannot be seen again after an honest try at the reported build, say what was tried and
leave the report as "could not be reproduced yet".
