// Lint without dependencies (a few seconds):
//
//   node tools/lint.mjs
//
// 1. Every game module (src/*.js, parsed as an ES module) and every tool and test
//    script parses: a syntax error fails here instead of on a phone.
// 2. A warning list of exports nothing else names (dead code, or an export that
//    could be local). Warnings never fail the run.
// Prints FAIL lines and "errors N" (run.mjs fails on N > 0).
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ls = (d, ext) => readdirSync(join(root, d)).filter((f) => f.endsWith(ext)).sort().map((f) => `${d}/${f}`);
const game = ls('src', '.js');
const tools = [...ls('tools', '.mjs'), ...ls('tools/tests', '.mjs')];

// `node --check` alone does not catch every error in a .js file with import/export (it is not
// read as a module), so game modules go through stdin as --input-type=module.
const check = (f) => new Promise((ok) => {
  const mod = f.endsWith('.js');
  const p = execFile(process.execPath, mod ? ['--input-type=module', '--check'] : ['--check', join(root, f)], (err, out, errOut) => ok(err ? `${f}: ${(errOut || err.message).split('\n').filter(Boolean).slice(0, 4).join(' | ')}` : null));
  if (mod) p.stdin.end(readFileSync(join(root, f)));
});
const t0 = Date.now();
const bad = [];
for (let i = 0; i < game.length + tools.length; i += 8) {
  bad.push(...(await Promise.all([...game, ...tools].slice(i, i + 8).map(check))).filter(Boolean));
}
for (const b of bad) console.log(`FAIL syntax ${b}`);

// Exports no other file names.
const text = Object.fromEntries([...game, ...tools].map((f) => [f, readFileSync(join(root, f), 'utf8')]));
const unused = [];
for (const f of game) {
  const names = new Set();
  for (const m of text[f].matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([\w$]+)/gm)) names.add(m[1]);
  for (const m of text[f].matchAll(/^export\s*\{([^}]*)\}/gm)) for (const n of m[1].split(',')) { const x = n.trim().split(/\s+as\s+/).pop(); if (x) names.add(x); }
  for (const n of names) { // a name used only through a namespace import (TX.roadTexture) counts as used
    const re = new RegExp(`(^|[^\\w$])${n.replace(/\$/g, '\\$')}(?![\\w$])`);
    if (!Object.keys(text).some((g) => g !== f && re.test(text[g]))) unused.push(`${f} ${n}`);
  }
}
if (unused.length) console.log(`warning: ${unused.length} exports nothing else names (dead, or could be local):\n  ${unused.join('\n  ')}`);
console.log(`lint: ${game.length + tools.length} files parsed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log('errors', bad.length);
process.exit(bad.length ? 1 : 0);
