// Lint for correctness only: no style rules, so it never reformats anyone's code.
// The game's scripts share one global scope (see docs/architecture.md), so every
// top-level name any game file declares is a known global for all of them.
import js from '@eslint/js';
import globals from 'globals';
import { gameFiles, declaredBy } from './tools/game-files.mjs';

const shared = Object.fromEntries([...declaredBy().keys()].map(n => [n, 'writable']));

export default [
  { ignores: ['**/node_modules/', 'mcp/game/', 'mcp/lib/', 'bench/runs/'] },
  js.configs.recommended,
  {
    files: gameFiles(),
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.browser, ...shared } },
  },
  {
    files: ['**/*.mjs', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } },
  },
  {
    // the harness passes functions to page.evaluate: they run in the game page
    files: ['bench/**/*.mjs'],
    languageOptions: { globals: { ...globals.browser, ...shared } },
  },
  {
    rules: {
      'no-unused-vars': 'off',
      'no-redeclare': ['error', { builtinGlobals: false }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  // Known issues found when lint was added (2026-12-12), left as they are so this change
  // stays free of game changes. Remove an entry when its issue is fixed.
  // - ui.js STATUS repeats the keys 'ready', 'full' and 'nopole': the later text wins.
  { files: ['ui.js'], rules: { 'no-dupe-keys': 'off' } },
  // - bench-mode.js calls toast(), which ui.js declares inside its block, so the call is
  //   guarded by typeof and never runs: #bench reminders are not shown on screen.
  { files: ['bench-mode.js'], languageOptions: { globals: { toast: 'readonly' } } },
  // - stats.js strips control characters from pasted blueprint strings on purpose.
  { files: ['stats.js'], rules: { 'no-control-regex': 'off' } },
];
