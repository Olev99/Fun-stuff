// Runs the headless browser tests and prints a pass/fail summary.
//
//   cd zoomies/tools/tests && npm install      (once: playwright-core)
//   node run.mjs              quick suites (about 4 minutes)
//   node run.mjs node         pure node checks only (a second, no browser)
//   node run.mjs lint         every file parses (a second); lists unused exports
//   node run.mjs full         every suite (about 25 minutes)
//   node run.mjs release      backup codes, offline play, updates, About (own temp servers)
//   node run.mjs battle-sim crater   one suite, with its own arguments
//   node run.mjs balance      opt-in: seeded AI races, balance bands (report: node ../balance.mjs)
//
// It serves zoomies/ on http://localhost:8000 ($ZPORT if set; or uses a server already
// running there) and runs each script in zoomies/test-out/, where the
// screenshots land. A suite fails on a non-zero exit, a page error, a
// non-zero "errors N" line or a logged Content Security Policy violation.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = join(root, 'test-out');

const SUITES = {
  // name: [script, args, timeout minutes]
  node: ['node-tier.mjs', [], 2], // pure node: track builds, event schedules, save and setup checks
  lint: ['../lint.mjs', [], 2], // every module parses; unused exports listed as warnings
  tracks: ['tracks.mjs', [], 6],
  'battle-sim': ['battle-sim.mjs', ['pinball'], 8],
  items: ['items.mjs', [], 5],
  picker: ['picker.mjs', [], 5],
  ledger: ['ledger.mjs', ['1000'], 5], // pure node: save ledger property test and sync/backup scenarios
  'race-sim': ['race-sim.mjs', ['sprout,odyssey'], 15],
  rules: ['rules.mjs', [], 8],
  career: ['career.mjs', [], 15],
  league: ['league.mjs', [], 15],
  cup: ['cup.mjs', [], 10],
  racers: ['racers.mjs', [], 6],
  'battle-online': ['battle-online.mjs', [], 10],
  online: ['online.mjs', [], 10],
  syncflow: ['syncflow.mjs', [], 8],
  netsec: ['netsec.mjs', [], 15], // online hardening, GPU leaks, the crash screen
  events: ['events.mjs', [], 25],
  eventsint: ['eventsint.mjs', [], 20],
  shortcuts: ['shortcuts.mjs', [], 25],
  finish: ['finish.mjs', [], 12],
  phase2: ['phase2.mjs', [], 20],
  phase2b: ['phase2b.mjs', [], 20],
  onboarding: ['onboarding.mjs', [], 12],
  release: ['release.mjs', [], 20],
  qol: ['qol.mjs', [], 20], // stuck hint, attack warnings, custom rules, photo mode
  wave5: ['wave5.mjs', [], 25], // pass-and-play party, friends board, encore goals, seasons
  'visual-audit': ['visual-audit.mjs', [], 30], // opt-in: in neither quick nor full
  balance: ['balance-check.mjs', [], 12], // opt-in: seeded AI races, checks the balance bands
};
const QUICK = ['node', 'lint', 'tracks', 'battle-sim', 'items', 'picker', 'ledger'];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

function serve() {
  return new Promise((ok) => {
    const srv = http.createServer(async (req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      try {
        const body = await readFile(join(root, path === '/' ? '/index.html' : path));
        res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    srv.once('error', () => ok(null)); // port taken: use the server already there
    srv.listen(+process.env.ZPORT || 8000, () => ok(srv));
  });
}

function run(name, script, args, mins) {
  return new Promise((ok) => {
    const t0 = Date.now();
    const p = spawn(process.execPath, [join(here, script), ...args], { cwd: out });
    let log = '';
    p.stdout.on('data', (d) => (log += d));
    p.stderr.on('data', (d) => (log += d));
    const kill = setTimeout(() => { log += '\n[timeout]'; p.kill('SIGKILL'); }, mins * 60000);
    p.on('close', (code) => {
      clearTimeout(kill);
      const bad = code !== 0 || /\[pageerror\]|\[timeout\]|errors [1-9]|Content Security Policy/.test(log);
      ok({ name, ok: !bad, secs: Math.round((Date.now() - t0) / 1000), log });
    });
  });
}

const argv = process.argv.slice(2);
let plan;
if (argv[0] && SUITES[argv[0]]) plan = [[argv[0], argv.length > 1 ? argv.slice(1) : null]];
else plan = (argv[0] === 'full' ? Object.keys(SUITES).filter((n) => n !== 'visual-audit' && n !== 'balance') : QUICK).map((n) => [n, null]);

for (const d of ['', 'car', 'ui', 'bat', 'items', 'adv', 'fin', 'ev']) await mkdir(join(out, d), { recursive: true });
const srv = await serve();
const results = [];
for (const [name, args] of plan) {
  const [script, defArgs, mins] = SUITES[name];
  process.stdout.write(`${name} … `);
  const r = await run(name, script, args || defArgs, mins);
  console.log(`${r.ok ? 'PASS' : 'FAIL'} (${r.secs}s)`);
  if (!r.ok) { // the log can be long: always show the lines that say what failed, then the tail
    const why = r.log.split('\n').filter((l) => /^FAIL|\[pageerror\]|\[timeout\]|Content Security Policy/.test(l)).slice(0, 30);
    if (why.length) console.log('--- what failed:\n' + why.join('\n') + '\n--- end of log:');
  }
  if (!r.ok || plan.length === 1) console.log(r.log.split('\n').slice(-40).join('\n'));
  results.push(r);
}
if (srv) srv.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? ` · failed: ${failed.map((r) => r.name).join(', ')}` : ''} · screenshots in zoomies/test-out/`);
process.exit(failed.length ? 1 : 0);
