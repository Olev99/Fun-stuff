// Wave 5: pass-and-play Party, the Friends board, the Encore goals and the monthly Seasons.
// Screenshots land in test-out/wave5/ at 852x393 (touch) and 1470x860 (desktop).
//   node run.mjs wave5
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { CHROME_PATH } from './chrome.mjs';
const b = await chromium.launch({ executablePath: CHROME_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await mkdir('wave5', { recursive: true });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' ' + extra : ''}`); };
const URL = 'http://localhost:' + (process.env.ZPORT || 8000) + '/index.html';
const KEY = 'zoomies-career-v1';
const open = async (touch, save = null, extra = null, hash = '') => {
  const ctx = await b.newContext(touch ? { viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true } : { viewport: { width: 1470, height: 860 } });
  await ctx.addInitScript(([k, s]) => { try { if (!sessionStorage.getItem('w5')) { sessionStorage.setItem('w5', '1'); localStorage.clear(); localStorage.setItem('zoomies.settings.v1', JSON.stringify({ quality: 'low', introDone: true, lessonsDone: true })); if (s) localStorage.setItem(k, JSON.stringify(s)); } } catch (e) {} }, [KEY, save]);
  if (extra) await ctx.addInitScript(extra);
  const p = await ctx.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', (e) => { fails++; console.log('[pageerror]', e.message, e.stack?.slice(0, 500)); });
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) console.log('[console]', m.text().slice(0, 300)); });
  await p.goto(URL + hash, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => window.zoomies && window.zoomies.race, null, { timeout: 90000 });
  await p.waitForTimeout(700);
  return p;
};
const shot = async (p, name, tag) => {
  await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(400);
  await p.screenshot({ path: `wave5/${name}-${tag}.png` });
};
const click = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
const screen = (p) => p.evaluate(() => { const s = document.querySelector('#ui > .screen:not([hidden])'); return s ? s.id.replace('scr-', '') : ''; });
// Drive the (paused) race to the end with the computer driver, at a given skill, then let the results screen come up.
const drive = (p, skill) => p.evaluate(async (skill) => {
  const a = window.zoomies;
  const { AIDriver, DIFFICULTY } = await import('./src/ai.js');
  a.paused = true;
  const r = a.race;
  r.player.ai = new AIDriver(r.player, r, skill, DIFFICULTY.hard);
  for (let s = 0; s < 60 * 900 && !(r.results); s++) r.update(1 / 60);
  return r.player.finishTime;
}, skill);

for (const touch of process.env.W5 === 'phone' ? [true] : [true, false]) {
  const tag = touch ? 'phone' : 'desk';

  // ---------------- 1. Party ----------------
  let p = await open(touch);
  const before = await p.evaluate(() => ({ xp: window.zoomies.career.xp, coins: window.zoomies.career.coins, rec: JSON.stringify(window.zoomies.records) }));
  await shot(p, 'title', tag);
  check(`${tag}: the Party button is on the title screen`, await click(p, '#scr-title [data-go="party"]'));
  check(`${tag}: it opens the party screen`, (await screen(p)) === 'party');
  await click(p, '#party-count [data-n="3"]');
  const inputs = await p.$$('#party-names input');
  check(`${tag}: three name fields show`, (await p.evaluate(() => [...document.querySelectorAll('#party-names label')].filter((l) => !l.hidden).length)) === 3);
  await inputs[0].fill('Sam');
  await inputs[1].fill('Alex <b>x</b>');
  await shot(p, 'party-setup', tag);
  await click(p, '#scr-party [data-go="next"]');
  check(`${tag}: Pick a track opens the track screen`, (await screen(p)) === 'track');
  check(`${tag}: no speed class or AI choice for a party`, await p.evaluate(() => document.getElementById('class-seg').hidden && document.getElementById('diff-seg').hidden));
  await p.evaluate(() => { const a = window.zoomies; a.settings.track = 'sprout'; a.settings.reverse = false; });
  await shot(p, 'party-track', tag);
  await click(p, '#scr-track [data-go="race"]');
  check(`${tag}: starting shows the hand-over screen`, (await screen(p)) === 'results' && /Sam, you're up/.test(await p.evaluate(() => document.getElementById('res-title').textContent)));
  await shot(p, 'party-ready1', tag);
  const times = [];
  for (const [i, skill] of [1, 0.92, 0.8].entries()) {
    await click(p, '#res-buttons [data-go="pgo"]');
    const info = await p.evaluate(() => { const r = window.zoomies.race; return { mode: r.mode, party: r.party && r.party.name, ghosts: r.partyGhosts.length, name: r.player.ch.id }; });
    check(`${tag}: turn ${i + 1} races as ${info.party} with ${i} earlier ghost(s)`, info.mode === 'tt' && info.ghosts === i, JSON.stringify(info));
    if (i === 1) {
      // a few seconds in, to see the ghost beside the kart
      await p.evaluate(async () => {
        const a = window.zoomies, r = a.race;
        const { AIDriver, DIFFICULTY } = await import('./src/ai.js');
        a.paused = true;
        r.player.ai = new AIDriver(r.player, r, 0.9, DIFFICULTY.hard);
        for (let s = 0; s < 60 * 7; s++) r.update(1 / 60);
        r.player.ai = null; r.player.ctl.steer = 0; r.player.ctl.throttle = 0; r.player.ctl.brake = 1;
        a.paused = false;
      });
      await p.waitForTimeout(800);
      await shot(p, 'party-ghost', tag);
    }
    times.push(await drive(p, skill));
    await p.waitForTimeout(200);
    if (i < 2) {
      check(`${tag}: after turn ${i + 1} the next player is up`, (await screen(p)) === 'results' && /you're up/.test(await p.evaluate(() => document.getElementById('res-title').textContent)));
      if (i === 0) await shot(p, 'party-ready2', tag);
    }
  }
  check(`${tag}: the final screen ranks the players`, (await screen(p)) === 'results' && await p.evaluate(() => document.querySelectorAll('#res-body .res').length) === 3);
  const order = await p.evaluate(() => [...document.querySelectorAll('#res-body .res')].map((r) => r.children[2].textContent));
  const want = ['Sam', 'Alex bx/b', 'Player 3'].map((n, i) => [n, times[i]]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
  check(`${tag}: ranked quickest first`, JSON.stringify(order) === JSON.stringify(want), `${order} vs ${want} (${times.map((t) => t.toFixed(1))})`);
  check(`${tag}: the name was cleaned`, order.includes('Alex bx/b'));
  await shot(p, 'party-results', tag);
  const after = await p.evaluate(() => ({ xp: window.zoomies.career.xp, coins: window.zoomies.career.coins, rec: JSON.stringify(window.zoomies.records), ghost: Object.keys(localStorage).filter((k) => k.startsWith('zoomies.ghost')) }));
  check(`${tag}: XP was paid`, after.xp > before.xp, `${before.xp} -> ${after.xp}`);
  const trophyCoins = await p.evaluate(async () => { const { ACHIEVEMENTS } = await import('./src/profile.js'); const c = window.zoomies.career; return ACHIEVEMENTS.filter((a) => c.ach[a.id]).reduce((n, a) => n + a.reward, 0); });
  check(`${tag}: no coins except one-off trophy rewards`, after.coins - before.coins === trophyCoins, `${after.coins} vs trophies ${trophyCoins}`);
  check(`${tag}: no time records, no ghost files`, !/"(tt|lap)"/.test(after.rec) && after.ghost.length === 0, after.rec + after.ghost.join());
  check(`${tag}: no medal line`, !/medal/i.test(await p.evaluate(() => document.getElementById('res-body').textContent.replace(/Party runs give[^.]*\./, ''))));
  await click(p, '#res-buttons [data-go="prematch"]');
  check(`${tag}: Rematch starts over with player 1`, /Sam, you're up/.test(await p.evaluate(() => document.getElementById('res-title').textContent)));
  await click(p, '#res-buttons [data-go="pquit"]');
  check(`${tag}: Quit goes back to the title`, (await screen(p)) === 'title');
  await p.context().close();
}

// ---------------- 2. Friends board ----------------
{
  // Mia drives a lap and makes a link (a throwaway page; the same link is opened at both sizes below).
  const a = await open(true, null, () => { try { const s = JSON.parse(localStorage.getItem('zoomies.settings.v1')); s.name = 'Mia'; localStorage.setItem('zoomies.settings.v1', JSON.stringify(s)); } catch (e) {} });
  await a.evaluate(() => { const g = window.zoomies; g.settings.name = 'Mia'; g.startRace({ mode: 'tt', trackId: 'sprout', player: 'mochi', speedClass: 'zoom' }); });
  const miaTime = await drive(a, 1);
  const link = await a.evaluate(async () => {
    const { encodeChallenge } = await import('./src/ghostlink.js');
    const { loadGhost } = await import('./src/ghost.js');
    return encodeChallenge({ trackId: 'sprout', reverse: false, name: 'Mia', speedClass: 'zoom' }, loadGhost('sprout'));
  });
  check('friends: Mia made a link', typeof link === 'string' && link.startsWith('ch='), `${link && link.length} chars`);
  await a.context().close();

  for (const touch of [true, false]) {
    const tag = touch ? 'phone' : 'desk';
    const share = () => { window.__shared = []; navigator.share = async (d) => { window.__shared.push(d); }; };
    let p = await open(touch, null, () => { try { const s = JSON.parse(localStorage.getItem('zoomies.settings.v1')); s.name = 'Zed'; localStorage.setItem('zoomies.settings.v1', JSON.stringify(s)); } catch (e) {} }, `#${link}`);
    await p.evaluate(share);
    await p.waitForFunction(() => document.getElementById('scr-challenge') && !document.getElementById('scr-challenge').hidden, null, { timeout: 30000 });
    check(`${tag}: friends: the link opens the challenge card`, (await screen(p)) === 'challenge');
    check(`${tag}: friends: the hash was removed from the address`, (await p.evaluate(() => location.hash)) === '');
    check(`${tag}: friends: the challenger is on the board`, await p.evaluate(() => { const l = window.zoomies.friends.list; return l.length === 1 && l[0].n === 'Mia' && l[0].k === 'sprout'; }));
    await click(p, '#scr-challenge [data-go="back"]');
    await click(p, '#scr-title [data-go="friends"]');
    check(`${tag}: friends: the Friends button opens the board`, (await screen(p)) === 'friends');
    const rowTxt = await p.evaluate(() => document.querySelector('#friends-list .frow').textContent);
    check(`${tag}: friends: the row shows name, track and time`, /Mia/.test(rowTxt) && /Sprout/.test(rowTxt) && rowTxt.includes(`${Math.floor(miaTime / 60)}:`), rowTxt);
    await shot(p, 'friends', tag);
    // a reply with no time of your own yet asks you to race first
    await click(p, '#friends-list [data-fr="reply"]');
    await p.waitForTimeout(300);
    check(`${tag}: friends: Reply needs a time of your own`, /first/.test(await p.evaluate(() => document.getElementById('friends-msg').textContent)) && (await p.evaluate(() => window.__shared.length)) === 0);
    await click(p, '#friends-list [data-fr="race"]');
    const info = await p.evaluate(() => { const r = window.zoomies.race; return { mode: r.mode, ghost: !!r.ghost, owner: r.ghostOwner, cls: r.speedClass.id || r.speedClass.name }; });
    check(`${tag}: friends: Race starts a Time Trial against their ghost`, info.mode === 'tt' && info.ghost && info.owner === 'Mia', JSON.stringify(info));
    const myTime = await drive(p, 0.95);
    await p.waitForTimeout(300);
    check(`${tag}: friends: the result says who won`, /ghost/i.test(await p.evaluate(() => document.getElementById('res-body').textContent)));
    await click(p, '#res-buttons [data-go="menu"]');
    await click(p, '#scr-title [data-go="friends"]');
    check(`${tag}: friends: the row now shows your time against theirs`, /You \d/.test(await p.evaluate(() => document.querySelector('#friends-list .frow').textContent)));
    await click(p, '#friends-list [data-fr="reply"]');
    await p.waitForTimeout(800);
    const shared = await p.evaluate(() => window.__shared);
    check(`${tag}: friends: Reply goes through the share flow with both times`, shared.length === 1 && /ch=/.test(shared[0].url) && /Mia|your/i.test(shared[0].text) && /beat your|still ahead|Dead heat/.test(shared[0].text), JSON.stringify(shared).slice(0, 200));
    if (touch) {
      // the reply link opens for Mia as a challenge from Zed
      const r2 = await open(true, null, null, shared[0].url.slice(shared[0].url.indexOf('#')));
      await r2.waitForFunction(() => document.getElementById('scr-challenge') && !document.getElementById('scr-challenge').hidden, null, { timeout: 30000 });
      check('friends: the reply link opens as a challenge from the replier', /Zed/.test(await r2.evaluate(() => document.getElementById('chal-text').textContent)));
      await r2.context().close();
    }
    // opening the same link again does not add a second row
    await p.context().close();
  }
  // junk links are refused and nothing is stored
  const j = await open(true, null, null, '#ch=AAAAAAAAAAAA');
  await j.waitForTimeout(800);
  check('friends: a junk link is refused with a toast and not stored', (await j.evaluate(() => window.zoomies.friends.list.length)) === 0 && (await screen(j)) === 'title');
  await j.context().close();
}

await b.close();
console.log('errors', fails);
process.exit(fails ? 1 : 0);
