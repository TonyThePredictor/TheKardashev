// Copies the game (index.html, its scripts, llms.txt) and the benchmark harness
// into this package, so `npx the-kardashev-mcp` runs without the repository.
// Runs on `npm pack` / `npm publish`, and on every start from a clone.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function bundle({ quiet = false } = {}) {
  const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const REPO = path.resolve(PKG, '..');
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]+\.js)"/g)].map(m => m[1]).filter(s => !/^https?:/.test(s));
  const game = path.join(PKG, 'game'), lib = path.join(PKG, 'lib');
  fs.rmSync(game, { recursive: true, force: true }); fs.mkdirSync(game, { recursive: true });
  fs.mkdirSync(lib, { recursive: true });
  for (const f of ['index.html', 'llms.txt', ...scripts]) { fs.mkdirSync(path.dirname(path.join(game, f)), { recursive: true }); fs.copyFileSync(path.join(REPO, f), path.join(game, f)); }
  for (const f of ['game.mjs', 'run-log.mjs', 'submit.mjs', 'present.mjs']) fs.copyFileSync(path.join(REPO, 'bench', f), path.join(lib, f));
  let version = 'unknown';
  try { version = execSync('git rev-parse HEAD', { cwd: REPO, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) {}
  fs.writeFileSync(path.join(game, 'VERSION'), version + '\n');
  if (!quiet) console.error(`bundled game ${version.slice(0, 7)}: ${scripts.length} scripts`);
  return version;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) bundle();
