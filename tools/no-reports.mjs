// A bug report is a player's data: no report file, and no save or recording cut from one, belongs in
// this repository (docs/bug-reports.md). Fails when one is tracked.
//   node tools/no-reports.mjs
import { execFileSync } from 'node:child_process';
const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(f => /\.kbug$/i.test(f) || /(^|\/)bug-reports\//.test(f));
if (files.length) { console.error('bug report data must not be committed:\n  ' + files.join('\n  ')); process.exit(1); }
console.log('no bug report data in the repository');
