import { chromium } from 'playwright-core';
import { CHROME_PATH } from './chrome.mjs';
const b = await chromium.launch({ executablePath: CHROME_PATH, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 640, height: 300 }, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('zoomies.settings.v1', JSON.stringify({ quality: 'low' })); } catch (e) {} });
const A = await ctx.newPage(), B = await ctx.newPage();
for (const [n, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', e => console.log(`[${n} pageerror]`, e.message, e.stack?.slice(0, 400)));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('Failed to load')) console.log(`[${n}]`, m.text().slice(0, 300)); });
}
const url = 'http://localhost:' + (process.env.ZPORT || 8000) + '/index.html?net=local&lag=40';
// Load A first and freeze its menu demo race before B loads: a running software-rendered demo
// starves the second page's load (it took ~28 s of the 30 s limit once the world got richer).
await A.goto(url); await A.waitForFunction(() => window.zoomies && window.zoomies.race, null, { timeout: 30000 });
await A.evaluate(() => { window.zoomies.paused = true; });
await B.goto(url); await B.waitForFunction(() => window.zoomies && window.zoomies.race, null, { timeout: 30000 });
await B.evaluate(() => { window.zoomies.paused = true; });
await A.tap('[data-go="mp"]'); await A.waitForTimeout(400);
await A.tap('#scr-lobby [data-go="host"]'); await A.waitForTimeout(1200);
const code = await A.textContent('#room-code');
console.log('room code', code);
await B.tap('[data-go="mp"]'); await B.waitForTimeout(400);
await B.fill('#join-code', code);
await B.tap('#scr-lobby [data-go="join"]'); await B.waitForTimeout(1500);
console.log('A players:', await A.$$eval('#lobby-players .pl:not(.empty)', els => els.map(e => e.textContent)));
console.log('B players:', await B.$$eval('#lobby-players .pl:not(.empty)', els => els.map(e => e.textContent)));
// guest changes racer
await B.tap('#scr-lobby [data-go="char"]'); await B.waitForTimeout(800);
await B.tap('#char-grid .card:nth-child(7)'); await B.waitForTimeout(300);
await B.tap('#scr-char [data-go="next"]'); await B.waitForTimeout(1000);
await A.selectOption('#lobby-settings select[data-lb="track"]', 'coral'); await A.waitForTimeout(800);
// the host sets custom rules; the guest's lobby shows them
await A.tap('#lobby-settings [data-lb="laps-2"]'); await A.tap('#lobby-settings [data-lb="items-noattack"]'); await A.tap('#lobby-settings [data-lb="ev-wild"]'); await A.waitForTimeout(800);
console.log('guest rules line:', (await B.textContent('#lobby-settings')).match(/Rules: [^T]*/)?.[0]);
if (!/2 laps/.test(await B.textContent('#lobby-settings'))) console.log('FAIL the guest lobby does not show the rules; errors 1');
console.log('A players after pick:', await A.$$eval('#lobby-players .pl:not(.empty)', els => els.map(e => e.textContent)));
await A.screenshot({ path: 'mp-lobby-host.png' });
await B.screenshot({ path: 'mp-lobby-guest.png' });
await A.tap('#scr-lobby [data-go="start"]');
// Step both games by hand (headless rendering is far too slow for real time here).
const tick = (p, n) => p.evaluate((n) => { const a = window.zoomies; a.paused = true; for (let i = 0; i < n; i++) if (a.race) a.race.update(1 / 30); return a.race ? a.race.mode + ' ' + a.race.state + ' ' + a.race.raceTime.toFixed(1) : '-'; }, n);
for (let i = 0; i < 60; i++) {
  const sa = await tick(A, 6); const sb = await tick(B, 6);
  await A.waitForTimeout(60);
  if (i % 10 === 0) console.log('tick', sa, '|', sb);
  if (sa.startsWith('mp race') && parseFloat(sa.split(' ')[2]) > 3) break;
}
const st = async (p) => p.evaluate(() => { const r = window.zoomies.race; return { mode: r.mode, state: r.state, rt: r.raceTime.toFixed(1), slot: r.mySlot, me: r.player.ch.id, karts: r.karts.map(k => `${k.ch.id}${k.isPlayer ? '*' : ''}${k.remote ? 'R' : ''}${k.ai ? 'A' : ''}:${k.total.toFixed(0)}/${k.place}`).join(' ') }; });
console.log('A', JSON.stringify(await st(A)));
console.log('B', JSON.stringify(await st(B)));
// Track events: the guest computes the same schedule from the host's seed and mode.
const ruleOf = (p) => p.evaluate(() => { const r = window.zoomies.race; return JSON.stringify({ laps: r.laps, set: r.itemSet, ev: r.opts.evMode, xp: +r.xpScale.toFixed(3) }); });
const ruA = await ruleOf(A), ruB = await ruleOf(B);
console.log('custom rules host:', ruA, '| guest:', ruB);
if (ruA !== ruB || ruA !== JSON.stringify({ laps: 2, set: 'noattack', ev: 'wild', xp: 0.667 })) console.log('FAIL custom rules differ or are wrong; errors 1');
const evOf = (p) => p.evaluate(() => { const r = window.zoomies.race; return JSON.stringify({ evs: !!r.evs, track: r.trackDef.id, sched: r.evs ? r.evs.sched : [] }); });
const evA = await evOf(A), evB = await evOf(B);
console.log('track events host:', evA.slice(0, 160), '| same on guest:', evA === evB);
if (evA !== evB) console.log('events errors 1');
await A.screenshot({ path: 'mp-race-host.png' });
await B.screenshot({ path: 'mp-race-guest.png' });
// Guest uses honey; host should spawn it (the host only spawns what it granted, so grant it there first)
await A.evaluate(() => { const r = window.zoomies.race; r._granted(r.karts.find((q) => q.remote && q.human), 'honey'); });
await B.evaluate(() => { const k = window.zoomies.race.player; k.item = 'honey'; k.itemCount = 1; window.zoomies.race.items.use(k); });
await A.waitForTimeout(1500);
console.log('A hazards:', await A.evaluate(() => window.zoomies.race.items.hazards.map(p => p.type + ' owner=' + (p.owner && p.owner.ch.id))));
console.log('B hazards:', await B.evaluate(() => window.zoomies.race.items.hazards.map(p => p.type + ' owner=' + (p.owner && p.owner.ch.id))));
if (!(await A.evaluate(() => window.zoomies.race.items.hazards.length + window.zoomies.race.items.projectiles.length))) console.log('FAIL the host did not spawn the guest item; errors 1');
console.log('A', JSON.stringify(await st(A)));
console.log('B', JSON.stringify(await st(B)));
// finish both quickly
for (const p of [B, A]) await p.evaluate(() => { const r = window.zoomies.race; const k = r.player; k.laps = r.laps; r._checkLap(k); });
for (let i = 0; i < 80; i++) { await tick(A, 6); await tick(B, 6); await A.waitForTimeout(120); if (await B.evaluate(() => window.zoomies.ui.current === 'results')) break; }
console.log('A screen:', await A.evaluate(() => window.zoomies.ui.current), 'B screen:', await B.evaluate(() => window.zoomies.ui.current));
console.log('A results:', await A.$$eval('#res-body .res', els => els.map(e => e.textContent.replace(/\s+/g, ' ')).slice(0, 8)));
console.log('B results:', await B.$$eval('#res-body .res', els => els.map(e => e.textContent.replace(/\s+/g, ' ')).slice(0, 8)));
await B.screenshot({ path: 'mp-results-guest.png' });
await A.tap('#res-buttons [data-go="lobby"]'); await A.waitForTimeout(1500);
console.log('after lobby: A', await A.evaluate(() => window.zoomies.ui.current), 'B', await B.evaluate(() => window.zoomies.ui.current));
// host leaves: guest should be notified
await A.tap('#scr-lobby [data-go="leave"]'); await A.waitForTimeout(1500);
console.log('guest after host left:', await B.evaluate(() => window.zoomies.ui.current), await B.textContent('#lobby-error'));
await b.close();
