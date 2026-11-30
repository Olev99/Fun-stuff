// Stamps every code file's URL with a hash of its contents, so browsers never
// run a mix of old and new files after an update (GitHub Pages lets them
// cache each file for 10 minutes). Run it before committing:
//
//   node tools/stamp.mjs
//
// It rewrites the import map, the modulepreload links, main script tag and the CSP's inline-script
// hashes in index.html, and writes
// version.json, which the game checks on startup to reload itself once when
// a newer version is live, and precache.json plus the VERSION line of sw.js
// (the offline cache, see sw.js).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 8);
const files = [
  ...readdirSync(`${root}/src`).filter((f) => f.endsWith('.js')).sort().map((f) => `src/${f}`),
  'vendor/three.module.min.js',
  'vendor/qrcode.mjs',
];
const v = {};
for (const f of files) v[f] = hash(readFileSync(`${root}/${f}`));
// Files the offline cache keeps without a ?v= stamp count towards the version too, so changing only one of them still reaches installed phones.
const assets = ['manifest.webmanifest', 'vendor/peerjs.min.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...readdirSync(`${root}/vendor/fonts`).filter((f) => f.endsWith('.woff2')).sort().map((f) => `vendor/fonts/${f}`)];
const version = hash([...Object.entries(v), ...assets.map((f) => [f, hash(readFileSync(`${root}/${f}`))])].map(([f, h]) => f + h).join('|')).slice(0, 7);

const imports = { three: `./vendor/three.module.min.js?v=${v['vendor/three.module.min.js']}` };
for (const f of files) if (f !== 'vendor/three.module.min.js') imports[`./${f}`] = `./${f}?v=${v[f]}`;

// Every module main.js imports, however deep, as a modulepreload link: the browser fetches the
// whole chain at once instead of finding it one level (of about ten) at a time.
const deps = [];
const walk = (f) => {
  if (deps.includes(f)) return;
  deps.push(f);
  for (const m of readFileSync(`${root}/${f}`, 'utf8').matchAll(/^\s*(?:import|export)\b[^'";]*?from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)) {
    const spec = m[1] || m[2];
    walk(spec === 'three' ? 'vendor/three.module.min.js' : resolve(dirname(`${root}/${f}`), spec).slice(root.length + 1));
  }
};
walk('src/main.js');
const preload = deps.filter((f) => f !== 'src/main.js').map((f) => `<link rel="modulepreload" href="./${f}?v=${v[f]}">`).join('\n');

let html = readFileSync(`${root}/index.html`, 'utf8');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\n(?:<link rel="modulepreload"[^>]*>\n)*/, `<script type="importmap">${JSON.stringify({ imports }, null, 1).replace(/\n\s*/g, ' ')}</script>\n${preload}\n`);
html = html.replace(/<script type="module" src="\.\/src\/main\.js[^"]*"><\/script>/, `<script type="module" src="./src/main.js?v=${v['src/main.js']}"></script>`);
html = html.replace(/<meta name="zoomies-version" content="[^"]*">/, `<meta name="zoomies-version" content="${version}">`);
if (!html.includes('name="zoomies-version"')) html = html.replace('<title>', `<meta name="zoomies-version" content="${version}">\n<title>`);
// The Content-Security-Policy only runs inline scripts (the import map and the
// loading watchdog) whose exact text it lists, so re-hash them every time.
const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => sha(m[1]));
html = html.replace(/(<meta http-equiv="Content-Security-Policy" content="[^"]*?script-src )[^;"]*/, `$1'self' ${inline.join(' ')}`);
writeFileSync(`${root}/index.html`, html);
writeFileSync(`${root}/version.json`, `${JSON.stringify({ v: version })}\n`);
// The offline cache (sw.js): the exact URLs the page loads, and the version the worker is stamped with.
const urls = ['index.html', 'version.json', ...assets, ...Object.values(imports).map((u) => u.replace(/^\.\//, ''))];
writeFileSync(`${root}/precache.json`, `${JSON.stringify({ v: version, urls }, null, 1)}\n`);
if (existsSync(`${root}/sw.js`)) writeFileSync(`${root}/sw.js`, readFileSync(`${root}/sw.js`, 'utf8').replace(/^const VERSION = '[^']*';/m, `const VERSION = '${version}';`));
if (deps.some((f) => !v[f])) throw new Error(`stamp: imported but not stamped: ${deps.filter((f) => !v[f]).join(', ')}`);
console.log(`version ${version}, ${files.length} files stamped, ${deps.length - 1} modulepreload links`);
