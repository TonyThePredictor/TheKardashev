// Runs on `npm install` / `npm ci` (the "prepare" script): points git at .githooks/.
import { execFileSync } from 'node:child_process';
try {
  execFileSync('git', ['rev-parse', '--git-dir'], { stdio: 'ignore' });
  execFileSync('git', ['config', 'core.hooksPath', '.githooks']);
} catch {
  // Not a git checkout (e.g. a published package): nothing to do.
}
