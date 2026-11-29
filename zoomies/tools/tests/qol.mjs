// Quality-of-life features: the stuck-player hint, incoming-attack warnings, custom rules for
// Quick Race and the online lobby, and photo mode. Screenshots land in test-out/qol/.
//   node run.mjs qol
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { CHROME_PATH } from './chrome.mjs';
const b = await chromium.launch({ executablePath: CHROME_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await mkdir('qol', { recursive: true });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' ' + extra : ''}`); };
const URL = 'http://localhost:' + (process.env.ZPORT || 8000) + '/index.html';
const open = async (touch, init = null) => {
  const ctx = await b.newContext(touch ? { viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true } : { viewport: { width: 1470, height: 860 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('zoomies.settings.v1', JSON.stringify({ quality: 'low', introDone: true, lessonsDone: true })); } catch (e) {} });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => { fails++; console.log('[pageerror]', e.message, e.stack?.slice(0, 500)); });
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) console.log('[console]', m.text().slice(0, 300)); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => window.zoomies && window.zoomies.race, null, { timeout: 90000 });
  await p.waitForTimeout(600);
  return p;
};
// Step the (paused) race by hand: headless rendering is too slow for real time.
const step = (p, secs) => p.evaluate((secs) => { const a = window.zoomies; for (let t = 0; t < secs; t += 1 / 30) a.race.update(1 / 30); return a.race.state; }, secs);
const toRace = async (p, cfg = {}) => {
  await p.evaluate((cfg) => { const a = window.zoomies; a.startRace({ mode: 'quick', trackId: 'sprout', player: 'mochi', speedClass: 'zoom', ...cfg }); a.paused = true; }, cfg);
  for (let i = 0; i < 30 && (await p.evaluate(() => window.zoomies.race.state)) !== 'race'; i++) await step(p, 1);
};
// Let the real loop draw one frame for a screenshot, then pause again.
const shot = async (p, path) => {
  await p.evaluate(() => { window.zoomies.paused = false; });
  await p.waitForTimeout(900);
  await p.screenshot({ path });
  await p.evaluate(() => { window.zoomies.paused = true; });
};

for (const touch of [true, false]) {
  const tag = touch ? 'phone' : 'desktop';

  // ---------------- 1. stuck-player hint ----------------
  let p = await open(touch);
  await toRace(p);
  await step(p, 2);
  const vis = () => p.evaluate(() => { const e = document.getElementById('hud-help'); return { shown: !e.hidden, text: document.getElementById('hh-tx').textContent, arrow: document.getElementById('hh-arrow').style.transform, arrowOn: !document.getElementById('hh-arrow').hidden }; });
  check(`${tag}: no hint on a normal drive`, !(await vis()).shown);
  // face the road's opposite way: wrong way for a few seconds
  await p.evaluate(() => { const k = window.zoomies.race.player; k.yaw += Math.PI * 0.85; k.vel.set(0, 0, 0); k.wrongWay = 3; });
  await step(p, 0.1);
  let v = await vis();
  check(`${tag}: wrong way shows the hint with an arrow`, v.shown && /Wrong way/.test(v.text) && v.arrowOn && /rotate\(-?\d+deg\)/.test(v.arrow), JSON.stringify(v));
  await shot(p, `qol/hint-wrong-${tag}.png`);
  await p.evaluate(() => { window.zoomies.race.player.wrongWay = 0; });
  await p.evaluate(() => { const b = document.getElementById('hh-btn'); if (!window.zoomies.race.player.rescueReq && !b.hidden) b.click(); });
  const rq = await p.evaluate(() => window.zoomies.race.player.rescueReq || window.zoomies.race.player.respawnT > 0);
  check(`${tag}: the button asks for the rescue`, rq);
  await step(p, 3);
  check(`${tag}: it hides after the tap`, !(await vis()).shown);
  await p.evaluate(() => { const k = window.zoomies.race.player; k.wrongWay = 3; });
  await step(p, 0.2);
  check(`${tag}: it shows once per race`, !(await vis()).shown);
  await p.evaluate(() => { const a = window.zoomies; a.startRace(a.lastCfg); a.paused = true; });
  for (let i = 0; i < 30 && (await p.evaluate(() => window.zoomies.race.state)) !== 'race'; i++) await step(p, 1);
  await step(p, 1);
  await p.evaluate(() => { const k = window.zoomies.race.player; k.stuck = 2; });
  await step(p, 0.1);
  check(`${tag}: a new race can show it again (stuck)`, /Stuck/.test((await vis()).text));
  await p.context().close();

  // ---------------- 2. incoming-attack warning ----------------
  p = await open(touch);
  await toRace(p);
  await step(p, 2);
  const beeps = () => p.evaluate(() => window.__beeps);
  await p.evaluate(() => { window.__beeps = 0; const a = window.zoomies, orig = a.audio.play.bind(a.audio); a.audio.play = (n, x) => { if (n === 'warn') window.__beeps++; return orig(n, x); }; });
  // a Bumper Ball from a rival, 30 m behind and to the left, coming at us
  const fire = () => p.evaluate(() => {
    const r = window.zoomies.race, k = r.player, rival = r.karts.find((q) => q !== k);
    const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), lx = fz, lz = -fx; // +x is to the left of a kart facing +z, so left = (fz, -fx)
    const pr = r.items.addProjectile('ball', rival, k.pos.x - fx * 30 + lx * 4, k.pos.z - fz * 30 + lz * 4, fx * 60 - lx * 5, fz * 60 - lz * 5);
    pr.vel.set(fx * 60 - lx * 5, 0, fz * 60 - lz * 5);
    pr.grace = 0;
    return pr.id;
  });
  await fire();
  await step(p, 0.1);
  const w = () => p.evaluate(() => { const e = document.getElementById('hud-warn'); return { shown: !e.hidden, left: parseFloat(e.style.left), top: parseFloat(e.style.top) }; });
  let wv = await w();
  check(`${tag}: a ball coming from behind shows a marker at the bottom edge`, wv.shown && wv.top >= 70, JSON.stringify(wv));
  check(`${tag}: and beeps once`, (await beeps()) === 1, String(await beeps()));
  await shot(p, `qol/warn-${tag}.png`);
  await p.evaluate(() => { const r = window.zoomies.race; for (const q of [...r.items.projectiles]) r.items.projectiles.splice(r.items.projectiles.indexOf(q), 1), r.items.group.remove(q.mesh); });
  await step(p, 0.1);
  check(`${tag}: the marker goes when the threat is gone`, !(await w()).shown);
  await p.evaluate(() => { window.zoomies.settings.attackWarn = 'visual'; });
  await fire(); await step(p, 0.1);
  check(`${tag}: Visual only: marker but no new beep`, (await w()).shown && (await beeps()) === 1);
  await p.evaluate(() => { window.zoomies.settings.attackWarn = 'off'; });
  await step(p, 0.1);
  check(`${tag}: Off: no marker`, !(await w()).shown);
  await p.evaluate(() => { window.zoomies.ui.overlay('settings', 'title'); });
  check(`${tag}: Settings has the warnings row`, await p.isVisible('#set-awarn') && (await p.$$eval('#set-awarn button', (b) => b.map((x) => x.textContent))).join() === 'Full,Visual,Off');
  await p.context().close();

  // ---------------- 3. Quick Race custom rules ----------------
  p = await open(touch);
  const tap = (sel) => (touch ? p.tap(sel) : p.click(sel));
  await tap('#scr-title [data-go="quick"]');
  await p.waitForTimeout(500);
  await tap('#scr-char [data-go="next"]');
  await p.waitForTimeout(500);
  check(`${tag}: the Rules button is on the Quick Race track screen`, await p.isVisible('#rules-btn') && (await p.textContent('#rules-btn')) === 'Rules');
  await tap('#rules-btn');
  await p.waitForTimeout(300);
  check(`${tag}: it opens the rules panel`, await p.isVisible('#rules-pop'));
  await tap('#rule-laps [data-v="laps-2"]');
  await tap('#rule-items [data-v="items-boosts"]');
  await tap('#rule-ev [data-v="ev-off"]');
  await p.waitForTimeout(200);
  await shot(p, `qol/rules-quick-${tag}.png`);
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('zoomies.settings.v1')).rules);
  check(`${tag}: the choices are saved`, sv && sv.laps === 2 && sv.items === 'boosts' && sv.ev === 'off', JSON.stringify(sv));
  check(`${tag}: the button shows custom rules are on`, /\u2731/.test(await p.textContent('#rules-btn')));
  await p.evaluate(() => { window.zoomies.paused = true; });
  await tap('#scr-track [data-go="race"]');
  await p.waitForTimeout(800);
  const rr = await p.evaluate(async () => {
    const r = window.zoomies.race, C = await import('./src/custom.js');
    const rolls = new Set();
    for (let i = 0; i < 300; i++) rolls.add(r.items.roll(r.player));
    return { mode: r.mode, laps: r.laps, set: r.itemSet, ev: r.evs ? r.evs.sched.length : 0, xp: r.xpScale, rolls: [...rolls], okBoost: [...rolls].every((k) => ['chili', 'chili3', 'rainbow', 'rocket', 'warp', 'magnet', 'pogo', 'gems'].includes(k)) };
  });
  check(`${tag}: Quick Race runs 2 laps, boosts only, no events`, rr.mode === 'quick' && rr.laps === 2 && rr.set === 'boosts' && rr.ev === 0 && rr.okBoost, JSON.stringify(rr));
  check(`${tag}: two laps on a 3-lap track pay two thirds XP`, Math.abs(rr.xp - 2 / 3) < 1e-9, String(rr.xp));
  // No attacks, and the rule survives a retry
  await p.evaluate(() => { window.zoomies.settings.rules = { laps: 0, items: 'noattack', ev: 'wild' }; window.zoomies.ui.mode = 'quick'; window.zoomies.startFromMenu('quick'); window.zoomies.paused = true; });
  await p.waitForTimeout(500);
  const rn = await p.evaluate(() => {
    const r = window.zoomies.race;
    const bad = new Set(['honey', 'oil', 'ball', 'bee', 'storm', 'boomerang', 'bomb', 'horn', 'firework', 'twister', 'mirror', 'freeze', 'drum']);
    let n = 0;
    for (let i = 0; i < 400; i++) if (bad.has(r.items.roll(r.karts[(i % 7) + 1]))) n++;
    return { laps: r.laps, set: r.itemSet, attacks: n, ev: r.opts.evMode, xp: r.xpScale };
  });
  check(`${tag}: No attacks never rolls an attack; laps 0 = the track's own; events Wild`, rn.laps === 3 && rn.set === 'noattack' && rn.attacks === 0 && rn.ev === 'wild' && rn.xp === 1, JSON.stringify(rn));
  // Time Trial ignores the rules
  await p.evaluate(() => { window.zoomies.settings.rules = { laps: 1, items: 'boosts', ev: 'wild' }; window.zoomies.ui.mode = 'tt'; window.zoomies.startFromMenu('tt'); window.zoomies.paused = true; });
  await p.waitForTimeout(500);
  const tt = await p.evaluate(() => { const r = window.zoomies.race; return { mode: r.mode, laps: r.laps, set: r.itemSet, ev: r.opts.evMode, xp: r.xpScale }; });
  check(`${tag}: Time Trial keeps the fixed rules`, tt.mode === 'tt' && tt.laps === 3 && tt.set === 'all' && tt.ev === 'off' && tt.xp === 1, JSON.stringify(tt));
  await p.context().close();
}

await b.close();
console.log(`errors ${fails}`);
process.exit(fails ? 1 : 0);
