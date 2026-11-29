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
const open = async (touch, save = null, extra = null, hash = '', fixed = null) => {
  const ctx = await b.newContext(touch ? { viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true } : { viewport: { width: 1470, height: 860 } });
  if (fixed) await ctx.clock.setFixedTime(new Date(fixed)); // the date the game sees (seasons)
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

const only = process.env.W5ONLY || ''; // run one section: party, friends, encore, seasons
const run = (n) => !only || only === n;
if (run('party')) for (const touch of [true, false]) {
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
if (run('friends')) {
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
    await p.waitForFunction(() => window.zoomies.race && window.zoomies.race.mode === 'tt', null, { timeout: 30000 }); // the stored link is decoded first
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

// ---------------- 3. Encore: reverse medals, Reverse Cups, the Gauntlet ----------------
if (run('encore')) {
  const leagueDone = async (p) => p.evaluate(async () => {
    const a = window.zoomies;
    const { LEAGUE } = await import('./src/league.js');
    const { saveCareer, CHAPTERS } = await import('./src/career.js');
    a.career.champion = true;
    for (const ch of [...CHAPTERS, ...LEAGUE]) { a.career.seen[`${ch.id}-intro`] = true; a.career.seen[`${ch.id}-prologue`] = true; } // no story scenes in the way
    for (const s of LEAGUE) for (const e of s.events) if (e.boss) a.career.done[e.id] = true;
    saveCareer(a.career);
    a.settings.difficulty = 'easy';
  });
  const trophyCoins = (p) => p.evaluate(async () => { const { ACHIEVEMENTS } = await import('./src/profile.js'); const c = window.zoomies.career; return ACHIEVEMENTS.filter((x) => c.ach[x.id]).reduce((n, x) => n + x.reward, 0); });
  const text = (p, sel) => p.evaluate((s) => document.querySelector(s).textContent, sel);

  for (const touch of [true, false]) {
    const tag = touch ? 'phone' : 'desk';
    const p = await open(touch);
    // locked until the League is cleared
    await p.evaluate(() => window.zoomies.openCareer());
    check(`${tag}: encore: no Encore card before the League is cleared`, await p.evaluate(() => document.getElementById('chap-encore').hidden));
    await leagueDone(p);
    await p.evaluate(() => window.zoomies.openCareer());
    await p.waitForTimeout(300);
    check(`${tag}: encore: the card shows once the League is cleared`, !(await p.evaluate(() => document.getElementById('chap-encore').hidden)));
    await shot(p, 'encore-career', tag);
    await click(p, '#chap-encore');
    check(`${tag}: encore: the card opens the Encore hub`, (await screen(p)) === 'results' && (await text(p, '#res-title')) === 'Encore');
    await shot(p, 'encore-hub', tag);
    await click(p, '#res-buttons [data-go="enc:rcups"]');
    check(`${tag}: encore: five reverse cups are listed`, (await p.evaluate(() => document.querySelectorAll('#res-body .enc-cup').length)) === 5);
    await shot(p, 'encore-cups', tag);
    await click(p, '#res-buttons [data-go="enc:hub"]');
    await click(p, '#res-buttons [data-go="enc:gaunt"]');
    check(`${tag}: encore: the Gauntlet page shows the rules and par`, /penalty/.test(await text(p, '#res-body')) && /Par/.test(await text(p, '#res-body')));
    await shot(p, 'encore-gauntlet', tag);
    if (!touch) { await p.context().close(); continue; }

    // ---- a reverse cup, all four races ----
    const before = { coins: await p.evaluate(() => window.zoomies.career.coins), troph: await trophyCoins(p), xp: await p.evaluate(() => window.zoomies.career.xp) };
    await click(p, '#res-buttons [data-go="enc:hub"]');
    await click(p, '#res-buttons [data-go="enc:rcups"]');
    await click(p, '#res-body [data-go="enc:cup:sprout-cup"]');
    for (let i = 0; i < 4; i++) {
      const info = await p.evaluate(() => { const a = window.zoomies; return { rev: a.race.track.reverse, enc: a.gp && a.gp.encore, id: a.race.trackDef.id }; });
      check(`${tag}: encore: cup race ${i + 1} is ${info.id} reversed`, info.rev === true && info.enc === 'sprout-cup', JSON.stringify(info));
      await drive(p, 1);
      await p.waitForTimeout(200);
      await click(p, i < 3 ? '#res-buttons [data-go="next"]' : '#res-buttons [data-go="final"]');
    }
    await p.evaluate(() => { const r = window.zoomies.race; if (r && r.state === 'podium') r.endPodium(); });
    await p.waitForFunction(() => /Final standings/.test(document.getElementById('res-title').textContent), null, { timeout: 60000 });
    const fin = await text(p, '#res-body');
    check(`${tag}: encore: the reverse cup is cleared on the podium`, /Reverse cup cleared/.test(fin) && (await p.evaluate(() => window.zoomies.career.encore.rc.includes('sprout-cup'))), fin.slice(0, 160));
    await shot(p, 'encore-cup-final', tag);
    const after = { coins: await p.evaluate(() => window.zoomies.career.coins), troph: await trophyCoins(p), xp: await p.evaluate(() => window.zoomies.career.xp) };
    check(`${tag}: encore: XP, no coins but trophy rewards`, after.xp > before.xp && after.coins - before.coins === after.troph - before.troph, JSON.stringify([before, after]));
    check(`${tag}: encore: no saved cup to resume`, await p.evaluate(() => !localStorage.getItem('zoomies-cup-v1')));
    check(`${tag}: encore: Play again restarts the reverse cup`, await (async () => { await click(p, '#res-buttons [data-go="again"]'); return p.evaluate(() => window.zoomies.gp && window.zoomies.gp.encore === 'sprout-cup' && window.zoomies.gp.index === 0); })());

    // ---- the Gauntlet: a penalty run-out, then a full run ----
    await p.evaluate(() => window.zoomies.encoreUI.open('career'));
    await click(p, '#res-buttons [data-go="enc:gaunt"]');
    await click(p, '#res-buttons [data-go="enc:gstart"]');
    let g = await p.evaluate(() => { const r = window.zoomies.race; return { mode: r.mode, g: !!r.gauntlet, laps: r.laps, unsaved: r.unsaved, id: r.trackDef.id }; });
    check(`${tag}: encore: the Gauntlet starts a one-lap unsaved Time Trial on the first track`, g.mode === 'tt' && g.g && g.laps === 1 && g.unsaved, JSON.stringify(g));
    await p.evaluate(() => window.zoomies.pause());
    check(`${tag}: encore: no Restart in the pause menu (one life)`, await p.evaluate(() => document.querySelector('#scr-pause [data-go="restart"]').hidden));
    await p.evaluate(() => window.zoomies.resume());
    await p.evaluate(() => { const a = window.zoomies; a.paused = true; for (let s = 0; s < 60 * 8; s++) a.race.update(1 / 60); const r = a.race; r._gauntletHit('wall'); r._gauntletHit('fall'); });
    check(`${tag}: encore: a wall hit and a rescue are counted`, await p.evaluate(() => { const g = window.zoomies.race.gauntlet; return g.walls === 1 && g.falls === 1; }));
    await p.evaluate(() => { const r = window.zoomies.race; for (let i = 0; i < 60; i++) r._gauntletHit('wall'); });
    await p.waitForTimeout(300);
    check(`${tag}: encore: spending the penalty budget ends the run`, /Out of penalty time/.test(await text(p, '#res-title')), await text(p, '#res-title'));
    await shot(p, 'encore-out', tag);
    check(`${tag}: encore: an out run saves no Gauntlet time`, await p.evaluate(() => window.zoomies.career.encore.gb === 0));

    await click(p, '#res-buttons [data-go="enc:gstart"]');
    let legs = 0;
    for (let i = 0; i < 20; i++) {
      await p.evaluate(() => { const r = window.zoomies.race; r._gauntletHit = () => {}; if (r.gauntlet.leg === 3) r.gauntlet.walls = 3; }); // the driver's own bumps do not count; one leg keeps 3 wall hits
      await drive(p, 1);
      await p.waitForTimeout(150);
      const t = await text(p, '#res-title');
      if (i < 19) {
        if (i === 0) await shot(p, 'encore-leg', tag);
        check(`${tag}: encore: after leg ${i + 1} the next track is offered`, /done/.test(t) && !!(await p.$('#res-buttons [data-go="enc:gnext"]')), t);
        await click(p, '#res-buttons [data-go="enc:gnext"]');
        legs++;
      }
    }
    check(`${tag}: encore: the 20th track ends the run`, /Gauntlet finished/.test(await text(p, '#res-title')), await text(p, '#res-title'));
    await shot(p, 'encore-done', tag);
    const enc = await p.evaluate(() => ({ e: window.zoomies.career.encore, hat: window.zoomies.career.cos.includes('en_gauntlet'), body: document.getElementById('res-body').textContent }));
    check(`${tag}: encore: the best time is saved and a clean run earns the hat`, enc.e.gb > 0 && enc.hat && /Gauntlet Champion|Gauntlet Runner/.test(enc.body), JSON.stringify(enc.e) + enc.body.slice(0, 200));
    check(`${tag}: encore: the 3 wall hits on one leg were added to the total`, /\+3 s/.test(enc.body), enc.body.slice(0, 300));
    const ti = await p.evaluate(async () => { const E = await import('./src/encore.js'); return { t: E.titleInfo(window.zoomies.career), par: E.GAUNTLET_PAR }; });
    check(`${tag}: encore: the profile title shows`, ti.t && /Gauntlet|Rewinder/.test(ti.t.name), JSON.stringify(ti));
    // a reload keeps it
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.zoomies && window.zoomies.race, null, { timeout: 90000 });
    check(`${tag}: encore: it survives a reload`, await p.evaluate(() => { const c = window.zoomies.career; return c.encore.gb > 0 && c.cos.includes('en_gauntlet') && c.encore.rc.includes('sprout-cup'); }));
    await p.context().close();
  }

  // ---- reverse medals in a Time Trial ----
  const p = await open(true);
  await p.evaluate(() => { const a = window.zoomies; a.startRace({ mode: 'tt', trackId: 'sprout', reverse: true, player: 'mochi', speedClass: 'zoom' }); });
  await drive(p, 1);
  await p.waitForTimeout(200);
  const rt = await text(p, '#res-body');
  check('reverse medals: the Time Trial result shows a reverse medal line', /Reverse:/.test(rt), rt.slice(0, 200));
  const rec = await p.evaluate(() => window.zoomies.records);
  check('reverse medals: only the reverse record changes', rec['sprout-r'] && rec['sprout-r'].tt > 0 && !(rec.sprout && rec.sprout.tt));
  check('reverse medals: the forward medal count is untouched', await p.evaluate(async () => { const M = await import('./src/medals.js'); return M.medalCount(window.zoomies.records) === 0 && M.medalCountRev(window.zoomies.records) > 0; }));
  await p.evaluate(() => { const a = window.zoomies; a.ui.mode = 'tt'; a.settings.reverse = true; a.ui.trackSelect(); });
  await p.waitForTimeout(500);
  check('reverse medals: the track card shows the four reverse targets', /🥇/.test(await p.evaluate(() => document.querySelector('#track-row .tcard.sel .medals, #track-row .medals').textContent)));
  await shot(p, 'reverse-medals', 'phone');
  await p.context().close();
}

// ---------------- 4. Seasons by date ----------------
if (run('seasons')) {
  const text = (p, sel) => p.evaluate((s) => document.querySelector(s).textContent, sel);
  for (const touch of [true, false]) {
    const tag = touch ? 'phone' : 'desk';
    // October 2026: Spooky Season
    const p = await open(touch, null, null, '', '2026-10-14T10:00:00Z');
    check(`${tag}: seasons: the title shows the month's theme`, /Spooky Season/.test(await text(p, '#season-chip')) && /day/.test(await text(p, '#season-chip')), await text(p, '#season-chip'));
    check(`${tag}: seasons: its colour accent tints the title screen`, (await p.evaluate(() => document.getElementById('scr-title').style.getPropertyValue('--season'))) === '#ff8a3d');
    await shot(p, 'season-title', tag);
    await click(p, '#season-chip');
    check(`${tag}: seasons: the chip opens the Season card`, (await screen(p)) === 'results' && /Spooky Season/.test(await text(p, '#res-title')));
    const card = await text(p, '#res-body');
    check(`${tag}: seasons: the card lists the twists, the three tracks and the two hats`, /Ghost|Spook/i.test(card) && /Storm Week/.test(card) && /Spooky Hollow/.test(card) && /Witch Hat/.test(card) && /Pumpkin Horns/.test(card), card.slice(0, 300));
    await shot(p, 'season-card', tag);
    if (touch) {
      await click(p, '#res-buttons [data-go="season:tt"]');
      check('seasons: the Time Trial button goes to the racer pick for a featured track', (await screen(p)) === 'char' && (await p.evaluate(() => window.zoomies.settings.track)) === 'hollow' && (await p.evaluate(() => window.zoomies.ui.mode)) === 'tt');
      // a Time Trial lap on a featured track earns the hats its medal time reaches
      await p.evaluate(() => { const a = window.zoomies; a.startRace({ mode: 'tt', trackId: 'hollow', player: 'mochi', speedClass: 'zoom' }); });
      const time = await drive(p, 1);
      await p.waitForTimeout(250);
      const tier = await p.evaluate(async (t) => (await import('./src/medals.js')).medalTier('hollow', t), time);
      const cos = await p.evaluate(() => window.zoomies.career.cos.filter((x) => x.startsWith('ss_')));
      const want = [tier >= 2 ? 'ss_10a' : null, tier >= 3 ? 'ss_10b' : null].filter(Boolean);
      check('seasons: the run earns exactly the hats its medal reaches', JSON.stringify(cos) === JSON.stringify(want), `${time.toFixed(2)} s tier ${tier} -> ${cos}`);
      if (want.length) check('seasons: the results say so', /New seasonal hat/.test(await text(p, '#res-body')));
      await p.evaluate(() => { window.zoomies.career.cos.push('ss_10b'); window.zoomies.career.hat = 'ss_10b'; });
      // the Prize Machine hats list: this month's hats, the owned one worn, other months' hidden
      await p.evaluate(() => { const g = window.zoomies.gumballUI; g.open('title'); g.tab = 'hat'; g.render(); });
      await p.waitForTimeout(600);
      const names = await p.evaluate(() => [...document.querySelectorAll('#gum-body .cos .cn')].map((e) => e.textContent));
      check('seasons: the hat list shows this month\'s and owned seasonal hats only', names.includes('Witch Hat') && !names.includes('Frostbite Beanie') && !names.includes('Starlight Topper'), names.join());
      await shot(p, 'season-hats', tag);
      // a plain win in the wrong month earns nothing: November's featured tracks are gear, glacier and magma
    }
    await p.context().close();
  }
  // the same lap on Spooky Hollow in November is not a featured track
  const n = await open(true, null, null, '', '2026-11-14T10:00:00Z');
  check('seasons: November has its own theme', /Gear Grind/.test(await text(n, '#season-chip')));
  await n.evaluate(() => { window.zoomies.startRace({ mode: 'tt', trackId: 'hollow', player: 'mochi', speedClass: 'zoom' }); });
  await drive(n, 1);
  check('seasons: a lap on another month\'s track earns no hat', (await n.evaluate(() => window.zoomies.career.cos.filter((x) => x.startsWith('ss_')))).length === 0);
  await n.context().close();
  // December, UTC: a clock that already says January 1st in Kiribati is still December for the game until midnight UTC
  const d = await open(true, null, null, '', '2026-12-31T23:30:00Z');
  check('seasons: the theme follows the UTC month', /Winter Wonderland/.test(await text(d, '#season-chip')));
  await d.context().close();
}

await b.close();
console.log('errors', fails);
process.exit(fails ? 1 : 0);
