// One place that finds and starts Chromium for every suite: $CHROME wins, else the newest
// /opt/pw-browsers/chromium-*/ build (either chrome-linux64 or chrome-linux layout).
import { readdirSync, existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
const root = '/opt/pw-browsers';
function find() {
  if (process.env.CHROME) return process.env.CHROME;
  try {
    const dirs = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.slice(9)) - parseInt(a.slice(9)));
    for (const d of dirs) for (const sub of ['chrome-linux64', 'chrome-linux']) {
      const p = `${root}/${d}/${sub}/chrome`;
      if (existsSync(p)) return p;
    }
  } catch { /* fall through */ }
  return `${root}/chromium/chrome-linux/chrome`;
}
export const CHROME_PATH = find();

// Software WebGL (SwiftShader through ANGLE): the same GPU on every machine and in CI.
export const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
export function launch(opts = {}) {
  return chromium.launch({ executablePath: CHROME_PATH, args: GL_ARGS, ...opts });
}
