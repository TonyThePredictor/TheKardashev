// The game's scripts in load order, read from index.html, and the top-level names each declares.
// Classic scripts share one global scope, so lint needs to know every name the other files declare.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';
import globals from 'globals';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function gameFiles(root = ROOT) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  return [...html.matchAll(/<script src="([\w./-]+\.js)"/g)].map(m => m[1]);
}

// top-level declarations: function, class, const/let/var (with destructuring)
export function topLevelNames(code) {
  const ast = espree.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
  const names = [];
  const pat = p => {
    if (!p) return;
    if (p.type === 'Identifier') names.push(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach(q => pat(q.type === 'RestElement' ? q.argument : q.value));
    else if (p.type === 'ArrayPattern') p.elements.forEach(pat);
    else if (p.type === 'AssignmentPattern') pat(p.left);
    else if (p.type === 'RestElement') pat(p.argument);
  };
  for (const n of ast.body) {
    if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) names.push(n.id.name);
    else if (n.type === 'VariableDeclaration') n.declarations.forEach(d => pat(d.id));
  }
  // window.NAME = ... (often inside a file's block) also makes a global
  for (const m of code.matchAll(/^\s*window\.([A-Za-z_$][\w$]*)\s*=[^=]/gm)) if (!(m[1] in globals.browser)) names.push(m[1]);
  return names;
}

export function declaredBy(root = ROOT) {
  const by = new Map();
  for (const f of gameFiles(root)) for (const n of topLevelNames(fs.readFileSync(path.join(root, f), 'utf8'))) if (!by.has(n)) by.set(n, f);
  return by;
}
