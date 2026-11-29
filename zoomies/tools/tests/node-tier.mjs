// Pure-logic checks in node, no browser (a few seconds):
//
//   node node-tier.mjs
//
// Every track (both ways) and arena builds from its data; event schedules are
// the same for the same seed and keep the spacing rules of events.js
// `schedule`; a Career save survives cleanCareer -> JSON -> cleanCareer
// unchanged; the online race setup checks (validStart, cleanEvCfg) refuse
// bad input. Prints FAIL lines and "errors N" (run.mjs fails on N > 0).
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// Same preamble as ledger.mjs: resolve 'three' to the vendored copy, fake the browser bits the modules touch.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const three = pathToFileURL(`${root}/vendor/three.module.min.js`).href;
register(`data:text/javascript,export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(three)},shortCircuit:true};return n(s,c)}`);
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: (i) => Object.keys(mem)[i] ?? null, get length() { return Object.keys(mem).length; } };
globalThis.sessionStorage = globalThis.localStorage;
globalThis.document = { getElementById: () => null };
globalThis.location = { search: '', href: 'http://x/', pathname: '/' };
const src = (f) => import(pathToFileURL(`${root}/src/${f}`).href);

const t0 = Date.now();
let fails = 0, checks = 0;
const check = (name, ok, info = '') => { checks++; if (!ok) { fails++; if (fails <= 40) console.log(`FAIL ${name} ${info}`); } };

const { Track } = await src('track.js');
const { TRACKS } = await src('tracks.js');
const { ARENAS } = await src('arenas.js');
const E = await src('events.js');
const C = await src('career.js');
const N = await src('net.js');

// ---- tracks and arenas build from data ----
let built = 0;
for (const d of [...TRACKS, ...ARENAS]) for (const rev of d.arena ? [false] : [false, true]) {
  let t = null, err = '';
  try { t = new Track(d, rev); } catch (e) { err = e.message; }
  check(`track ${d.id}${rev ? '-r' : ''} builds`, t && t.length > 100 && Number.isFinite(t.length), err || `length ${t && t.length}`);
  if (t) built++;
}
console.log(`tracks: ${built} layouts built`);

// ---- event schedules ----
let races = 0, evs = 0;
for (const d of [...TRACKS, ...ARENAS]) {
  const ids = d.events || [];
  check(`${d.id} events known`, ids.every((id) => E.EVENTS[id]), ids.join(','));
  for (const mode of ['normal', 'wild']) for (const raceT of [90, 180, 300]) for (let seed = 1; seed <= 25; seed++) {
    const a = E.schedule(seed * 7919, mode, ids, raceT), b = E.schedule(seed * 7919, mode, ids, raceT);
    const tag = `${d.id} ${mode} T${raceT} seed ${seed * 7919}`;
    races++; evs += a.length;
    check(`schedule deterministic ${tag}`, JSON.stringify(a) === JSON.stringify(b));
    check(`schedule at most 12 ${tag}`, a.length <= 12, a.length);
    a.forEach((e, i) => {
      const def = E.EVENTS[e.id], p = a[i - 1];
      check(`first warning after ${E.EV_FIRST}s ${tag}`, e.warnAt >= E.EV_FIRST, e.warnAt);
      check(`warn and dur match ${tag} ${e.id}`, Math.abs(e.at - e.warnAt - def.warn) < 0.01 && Math.abs(e.end - e.at - def.dur) < 0.01, JSON.stringify(e));
      check(`ends before the last 8% ${tag}`, e.end <= raceT * E.EV_LAST + 1e-6, `${e.end} > ${raceT * E.EV_LAST}`);
      check(`seed in range ${tag}`, Number.isInteger(e.seed) && e.seed >= 0 && e.seed <= E.EV_SEED_MAX, e.seed);
      if (p) {
        check(`gap of ${E.EV_GAP}s ${tag}`, e.warnAt - p.end >= E.EV_GAP - 0.01, `${p.end} -> ${e.warnAt}`);
        if (ids.length > 1) check(`no repeat in a row ${tag}`, e.id !== p.id, e.id);
      }
    });
  }
  check(`${d.id} off mode has no events`, E.schedule(5, 'off', ids, 300).length === 0);
}
console.log(`events: ${races} schedules, ${evs} events checked`);

// ---- cleanCareer round trip ----
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
const c1 = C.cleanCareer(C.newCareer());
check('cleanCareer of a new save', !!c1);
const c2 = C.cleanCareer(JSON.parse(JSON.stringify(c1)));
check('cleanCareer round trip is stable', canon(c1) === canon(c2));
check('cleanCareer twice is stable', canon(c2) === canon(C.cleanCareer(JSON.parse(JSON.stringify(c2)))));
for (const bad of [null, 5, 'x', [], undefined]) check(`cleanCareer refuses ${JSON.stringify(bad)}`, C.cleanCareer(bad) === null);
const hostile = C.cleanCareer({ coins: -50, xp: 'lots', racers: 'mochi', __proto__x: 1, pity: 1e9 });
check('cleanCareer clamps a hostile save', hostile && hostile.coins === 0 && hostile.xp === 0 && Array.isArray(hostile.racers) && hostile.pity <= 100, canon(hostile));

// ---- online setup checks ----
check('cleanEvCfg keeps a good setup', canon(E.cleanEvCfg(42, 'wild')) === canon({ evSeed: 42, evMode: 'wild' }));
for (const [s, m] of [[-1, 'normal'], [1.5, 'normal'], [E.EV_SEED_MAX + 1, 'normal'], ['7', 'normal'], [7, 'chaos'], [7, undefined], [NaN, 'wild']]) {
  check(`cleanEvCfg refuses ${s} ${m}`, canon(E.cleanEvCfg(s, m)) === canon({ evSeed: 0, evMode: 'off' }));
}
const good = () => ({ grid: [{}, {}, {}], humans: [{ id: 'a', slot: 0 }, { id: 'b', slot: 2 }], evSeed: 9, evMode: 'normal' });
check('validStart takes a good setup', N.validStart(good()));
const g2 = Object.assign(good(), { evSeed: -3 });
check('validStart turns bad events off', N.validStart(g2) && g2.evMode === 'off' && g2.evSeed === 0);
for (const [name, mut] of [
  ['not an object', () => null], ['an array', () => []], ['no grid', (c) => { delete c.grid; return c; }],
  ['grid too long', (c) => { c.grid = Array(17).fill({}); return c; }], ['too many humans', (c) => { c.humans = Array(5).fill({ id: 'x', slot: 0 }); return c; }],
  ['slot out of grid', (c) => { c.humans[0].slot = 3; return c; }], ['negative slot', (c) => { c.humans[0].slot = -1; return c; }],
  ['fractional slot', (c) => { c.humans[0].slot = 0.5; return c; }], ['id not a string', (c) => { c.humans[0].id = 7; return c; }],
]) check(`validStart refuses ${name}`, N.validStart(mut(good())) === false);

// ---- menu navigation: nearest control in the pressed direction ----
const { pickNext } = await src('padnav.js');
{
  const r = (x, y) => ({ x, y, w: 100, h: 40 });
  const grid = [r(0, 0), r(120, 0), r(0, 60), r(120, 60), r(0, 120)]; // 2 columns, 3 rows
  check('pickNext right', pickNext(grid, 0, 'right') === 1);
  check('pickNext down', pickNext(grid, 0, 'down') === 2 && pickNext(grid, 3, 'down') === 4 && pickNext(grid, 1, 'down') === 3);
  check('pickNext up and left', pickNext(grid, 4, 'up') === 2 && pickNext(grid, 1, 'left') === 0);
  check('pickNext stops at an edge', pickNext(grid, 0, 'left') === -1 && pickNext(grid, 0, 'up') === -1 && pickNext(grid, 4, 'down') === -1);
  check('pickNext prefers the same row over a far column', pickNext([r(0, 0), r(130, 4), r(0, 300)], 0, 'right') === 1);
}

// ---- stuck-player hint: once per race, only after several seconds of trouble ----
{
  const H = await src('helphint.js');
  const k = (o = {}) => ({ finished: false, respawnT: 0, offroad: false, grounded: true, wrongWay: 0, stuck: 0, ...o });
  const run = (h, kart, secs, dt = 0.1) => { let r = null; for (let t = 0; t < secs; t += dt) r = h.tick(kart, dt, true); return r; };
  let h = new H.HelpHint();
  check('hint: quiet on a normal drive', run(h, k(), 20) === null);
  check('hint: wrong way shows after the threshold', run(h, k({ wrongWay: 3 }), 0.2) === 'wrong');
  check('hint: it goes away once the trouble clears', run(h, k(), 3) === null);
  check('hint: and never comes back in the same race', run(h, k({ stuck: 2 }), 1) === null && run(h, k({ wrongWay: 4 }), 1) === null);
  h.reset();
  check('hint: a new race can show it again', run(h, k({ stuck: 2 }), 0.2) === 'stuck');
  h = new H.HelpHint();
  check('hint: off road needs 4 s in a row', run(h, k({ offroad: true }), 3.5) === null && run(h, k({ offroad: true }), 1) === 'off');
  h = new H.HelpHint();
  check('hint: not while inactive, finished or respawning', h.tick(k({ wrongWay: 9 }), 1, false) === null && h.tick(k({ wrongWay: 9, finished: true }), 1, true) === null && h.tick(k({ wrongWay: 9, respawnT: 1 }), 1, true) === null);
  h = new H.HelpHint();
  run(h, k({ wrongWay: 3 }), 0.2);
  check('hint: hides itself after 7 s even if the trouble stays', run(h, k({ wrongWay: 3 }), 8) === null);
  check('hint arrow points along the road', H.arrowDeg(0, 0, 1) === 0 && Math.abs(H.arrowDeg(0, 0, -1)) === 180 && H.arrowDeg(Math.PI / 2, 0, 1) === 90 && H.arrowDeg(-Math.PI / 2, 0, 1) === -90);
}

// ---- incoming-attack warnings ----
{
  const { threatOf } = await src('attackwarn.js');
  const kart = { pos: { x: 0, z: 0 }, vel: { x: 0, z: 20 }, yaw: 0 }; // facing +z at 20 m/s
  const proj = (type, x, z, vx, vz, o = {}) => ({ id: 1, type, owner: null, pos: { x, z }, vel: { x: vx, z: vz }, ...o });
  const behind = threatOf(kart, [proj('ball', 0, -30, 0, 40)]); // 30 m back, 20 m/s closing: 1.5 s
  check('attack warning: ball coming from behind', behind && Math.abs(Math.abs(behind.bearing) - Math.PI) < 0.01 && behind.eta < 2, JSON.stringify(behind));
  const left = threatOf(kart, [proj('ball', 25, 0, -30, 20)]); // from the left (+x is left)
  check('attack warning: from the left is a negative bearing', left && left.bearing < -1.2 && left.bearing > -1.9, JSON.stringify(left));
  const right = threatOf(kart, [proj('firework', -25, 0, 30, 20)]);
  check('attack warning: from the right is a positive bearing', right && right.bearing > 1.2 && right.bearing < 1.9, JSON.stringify(right));
  check('attack warning: one that passes wide is ignored', threatOf(kart, [proj('ball', 20, -30, 0, 40)]) === null);
  check('attack warning: your own and far or slow items are ignored', threatOf(kart, [proj('ball', 0, -30, 0, 40, { owner: kart }), proj('ball', 0, -80, 0, 60), proj('ball', 0, -30, 0, 21)]) === null);
  check('attack warning: honey and other non-throwables are ignored', threatOf(kart, [proj('twister', 0, -30, 0, 40)]) === null);
  const bee = threatOf(kart, [proj('bee', 5, -20, 0, 25, { target: kart })]);
  check('attack warning: a bee locked on warns even off line', bee && bee.type === 'bee');
  check('attack warning: a bee locked on someone else does not', threatOf(kart, [proj('bee', 5, -20, 0, 25, { target: {} })]) === null);
  const near = threatOf(kart, [proj('ball', 0, -40, 0, 40, { id: 1 }), proj('ball', 0, -20, 0, 40, { id: 2 })]);
  check('attack warning: the most urgent one wins', near && near.id === 2);
  // a replica without a velocity: estimated over a few frames
  const rep = { id: 9, type: 'ball', owner: null, pos: { x: 0, z: -30 }, target: {} };
  let r = null;
  for (let i = 0; i < 12; i++) { rep.pos.z += 40 / 60; r = threatOf(kart, [rep], 1 / 60); }
  check('attack warning: a replica with no velocity is tracked by its movement', r && r.id === 9, JSON.stringify(r));
}

// ---- custom rules (Quick Race and the online lobby) ----
{
  const R = await src('custom.js');
  check('cleanRules keeps good values', canon(R.cleanRules({ laps: 4, items: 'boosts', ev: 'wild' })) === canon({ laps: 4, items: 'boosts', ev: 'wild' }));
  for (const bad of [null, 5, 'x', [], { laps: 6 }, { laps: -1 }, { laps: 2.5 }, { laps: '3' }, { items: 'constructor' }, { items: '__proto__' }, { ev: 'chaos' }, { laps: 9, items: 7, ev: {} }]) {
    const c = R.cleanRules(bad);
    check(`cleanRules turns ${JSON.stringify(bad)} into allowed values`, [0, 1, 2, 3, 4, 5].includes(c.laps) && ['all', 'noattack', 'boosts'].includes(c.items) && ['', 'off', 'normal', 'wild'].includes(c.ev));
  }
  check('cleanRules: out-of-range laps fall back to the standard rule', R.cleanRules({ laps: 6 }).laps === 0 && R.cleanRules({ laps: 2.5 }).laps === 0 && R.cleanRules({ items: 'constructor' }).items === 'all');
  check('isCustom', !R.isCustom(null) && !R.isCustom(R.DEFAULT_RULES) && R.isCustom({ laps: 1 }) && R.isCustom({ items: 'noattack' }) && R.isCustom({ ev: 'off' }));
  const IT = await src('items.js');
  const table = IT.rollTable(4, 8);
  const boosts = Object.keys(R.filterTable(table, 'boosts')), noatk = Object.keys(R.filterTable(table, 'noattack'));
  check('boosts-only table has boosts and nothing that hurts', boosts.length >= 4 && boosts.every((k) => ['chili', 'chili3', 'rainbow', 'rocket', 'warp', 'magnet', 'pogo', 'gems'].includes(k)), boosts.join());
  check('no-attacks table keeps defence and boosts, drops every attack', noatk.includes('bubble') && noatk.includes('chili') && !['honey', 'oil', 'ball', 'bee', 'storm', 'boomerang', 'bomb', 'horn', 'firework', 'twister', 'freeze', 'drum', 'mirror'].some((k) => noatk.includes(k)), noatk.join());
  for (const place of [1, 4, 8]) {
    const t = IT.rollTable(place, 8);
    check(`filtered tables never end up empty (place ${place})`, Object.keys(R.filterTable(t, 'boosts')).length > 0 && Object.keys(R.filterTable(t, 'noattack')).length > 0);
  }
  check('all items leaves the table alone', R.filterTable(table, 'all') === table && R.filterTable(table, undefined) === table);
  check('lapsXp: fewer laps pay in proportion, more never pay extra', R.lapsXp(1, 3) === 1 / 3 && R.lapsXp(3, 3) === 1 && R.lapsXp(5, 3) === 1 && R.lapsXp(0, 3) === 1);
  const cl = N.cleanLobby({ track: 'sprout', laps: 99, items: 'evil', ev: 'wild', reverse: true });
  check('cleanLobby validates the rules a guest receives', cl && cl.laps === 0 && cl.items === 'all' && cl.ev === 'wild' && cl.reverse === true, canon(cl));
  const sv = Object.assign(good(), { laps: 3, items: 'noattack' });
  check('validStart keeps allowed rules', N.validStart(sv) && sv.laps === 3 && sv.items === 'noattack');
  const sv2 = Object.assign(good(), { laps: 12, items: { x: 1 } });
  check('validStart replaces bad rules with the standard ones', N.validStart(sv2) && sv2.laps === 0 && sv2.items === 'all');
  const sv3 = good();
  check('validStart adds the standard rules when the host sent none', N.validStart(sv3) && sv3.laps === 0 && sv3.items === 'all');
}

// ---- party (pass and play) ----
{
  const P = await src('party.js');
  const CH = await src('characters.js');
  const n = P.partyNames(['Sam', 'sam', '', 'x'], 3);
  check('party names: no blanks, no repeats', canon(n) === canon(['Sam', 'sam 2', 'Player 3']), canon(n));
  check('party names: markup is stripped', !/[<>&"]/.test(P.partyNames(['<b>"Hi"</b> & co'], 1)[0]), P.partyNames(['<b>"Hi"</b> & co'], 1)[0]);
  check('party names: at most 12 characters', P.partyNames(['x'.repeat(40)], 1)[0].length <= 12);
  for (const first of ['mochi', 'pip']) {
    const r = P.partyRacers(first, 4);
    check(`party racers start with ${first}, four different free starters`, r[0] === first && new Set(r).size === 4 && r.every((id) => !CH.charById(id).lvl), r.join());
  }
  const runs = [{ name: 'A', time: 90 }, { name: 'B', time: 85.004 }, { name: 'C', time: 85.001 }, { name: 'D', time: NaN }, { name: 'E', time: 100 }];
  const rk = P.rankParty(runs);
  check('party ranking: quickest first, unfinished left out', rk.map((r) => r.name).join() === 'C,B,A,E', rk.map((r) => r.name).join());
  check('party ranking: equal times (to a hundredth) share a rank, the rest skip', rk.map((r) => r.rank).join() === '1,1,3,4', rk.map((r) => r.rank).join());
  check('party ranking: gaps are behind the winner', rk[0].gap === 0 && Math.abs(rk[2].gap - 4.999) < 1e-9, rk.map((r) => r.gap).join());
  check('party ranking: nothing to rank is empty', P.rankParty([]).length === 0 && P.rankParty([{ name: 'A', time: 0 }]).length === 0);
}

// ---- ghost links and the Friends board (hostile input) ----
{
  const L = await src('ghostlink.js');
  const F = await src('friends.js');
  const ghost = (over = {}) => {
    const n = 300, samples = new Int16Array(n * 4);
    for (let i = 0; i < n; i++) { samples[i * 4] = i * 40; samples[i * 4 + 1] = 0; samples[i * 4 + 2] = Math.round(Math.sin(i / 20) * 2000); samples[i * 4 + 3] = 0; }
    return { time: 29.9, samples, char: 'mochi', body: 'classic', paint: null, hat: null, splits: [29.9], ...over };
  };
  const enc = (g, o = {}) => L.encodeChallenge({ trackId: 'sprout', reverse: false, name: 'Mia', speedClass: 'zoom', ...o }, g);
  const good = await enc(ghost());
  const c = await L.decodeChallenge(`#${good}`);
  check('link: a real one reads back', c && c.trackId === 'sprout' && c.name === 'Mia' && c.time === 29.9 && c.speedClass === 'zoom' && c.ghost.samples.length >= 8, canon(c && { ...c, ghost: 0 }));
  check('link: needs the ch= prefix', (await L.decodeChallenge(good.slice(3))) === null && (await L.decodeChallenge('')) === null && (await L.decodeChallenge(null)) === null);
  check('link: a bad character anywhere is refused', (await L.decodeChallenge(`${good}%`)) === null && (await L.decodeChallenge(`${good}=`)) === null && (await L.decodeChallenge(`${good} x`)) === null && (await L.decodeChallenge(`${good}<`)) === null);
  check('link: oversize is refused', (await L.decodeChallenge(`ch=${'A'.repeat(L.MAX_FRAG)}`)) === null);
  check('link: cut short or flipped bytes are refused', (await L.decodeChallenge(good.slice(0, good.length >> 1))) === null && (await L.decodeChallenge(good.slice(0, 30) + (good[30] === 'A' ? 'B' : 'A') + good.slice(31))) === null);
  const zeros = `ch=${L.b64uEncode(await L.gzip(new Uint8Array(200000)))}`;
  check('link: a decompression bomb is refused', (await L.decodeChallenge(zeros)) === null);
  check('link: an unknown track is never made', (await enc(ghost(), { trackId: 'nowhere' })) === null);
  for (const t of [4.99, 3600.5, 0, -3, NaN]) check(`link: time ${t} is refused`, (await L.decodeChallenge(`#${await enc(ghost({ time: t }))}`)) === null);
  check('link: a time that does not fit the driving is refused', (await L.decodeChallenge(`#${await enc(ghost({ time: 9 }))}`)) === null && (await L.decodeChallenge(`#${await enc(ghost({ time: 120 }))}`)) === null);
  const dirty = await L.decodeChallenge(`#${await enc(ghost({ char: '<img src=x>', body: '__proto__', paint: 'red', hat: 'constructor', splits: [1, 2] }), { name: '<b>"Bob"</b> & co', speedClass: 'warp' })}`);
  check('link: racer, ride, paint and hat fall back to known ones', dirty && dirty.ghost.char === 'mochi' && dirty.ghost.body === 'classic' && !dirty.ghost.paint && !dirty.ghost.hat, canon(dirty && dirty.ghost && { ...dirty.ghost, samples: 0, data: 0 }));
  check('link: the name has no markup and is at most 12 characters; the class is a real one', dirty && !/[<>&"]/.test(dirty.name) && dirty.name.length <= 12 && dirty.speedClass === 'zoom', dirty && dirty.name);
  check('link: a name of nothing is "A friend"', (await L.decodeChallenge(`#${await enc(ghost(), { name: '   ' })}`)).name === 'A friend');
  const sp = async (splits) => (await L.decodeChallenge(`#${await enc(ghost({ splits }))}`)).ghost.splits;
  check('link: too many or wild splits are dropped, sane ones kept', !(await sp(Array(101).fill(1))) && !(await sp([99999])) && (await sp([10, 20])).length === 2);

  // the board
  const E = (o = {}) => ({ n: 'Mia', k: 'sprout', r: 0, t: 29.9, x: 'zoom', f: good, at: 1000, ...o });
  check('friend: a good entry stays as it is', canon(F.cleanFriend(E())) === canon(E()));
  const bad = [null, 5, 'x', [], {}, E({ k: 'nowhere' }), E({ k: 7 }), E({ t: NaN }), E({ t: Infinity }), E({ t: 4 }), E({ t: 3601 }), E({ t: '30' }), E({ f: 'ch=' }), E({ f: 'ch=a b' }), E({ f: 'ch=a=' }), E({ f: 'ch=<x>' }), E({ f: 'xx=abcdef' }), E({ f: `ch=${'a'.repeat(12001)}` }), E({ f: 12 }), E({ k: '__proto__' })];
  bad.forEach((b, i) => check(`friend: bad entry ${i} is dropped`, F.cleanFriend(b) === null, JSON.stringify(b).slice(0, 60)));
  const odd = F.cleanFriend(E({ n: '<b>"x"</b>&' + 'y'.repeat(40), r: 7, x: 'warp', at: -5 }));
  check('friend: odd name, direction, class and date are made safe', odd && !/[<>&"]/.test(odd.n) && odd.n.length <= 12 && odd.r === 0 && odd.x === 'zoom' && odd.at === 0, canon(odd));
  check('friend: a nameless sender is "A friend"', F.cleanFriend(E({ n: 5 })).n === 'A friend' && F.cleanFriend(E({ n: '' })).n === 'A friend');
  check('friend: an injected field never survives', !('evil' in F.cleanFriend({ ...E(), evil: 1, __proto__: { bad: 1 } })));
  const fx = (o) => ({ name: 'Mia', trackId: 'sprout', reverse: false, time: 30, speedClass: 'zoom', ...o });
  let r = F.addFriend([], fx(), good, 5);
  check('board: a challenge is added', r.added && r.list.length === 1 && r.list[0].n === 'Mia' && r.list[0].t === 30);
  r = F.addFriend(r.list, fx({ time: 31 }), good, 6);
  check('board: a slower time from the same friend on the same track changes nothing', !r.added && r.list.length === 1 && r.list[0].t === 30);
  r = F.addFriend(r.list, fx({ time: 29 }), good, 7);
  check('board: a faster one replaces it', r.added && r.list.length === 1 && r.list[0].t === 29);
  r = F.addFriend(r.list, fx({ reverse: true }), good, 8);
  r = F.addFriend(r.list, fx({ name: 'mia' }), good, 9); // same name, any case, same track: one entry
  r = F.addFriend(r.list, fx({ name: 'Zed' }), good, 10);
  check('board: per track and direction a best per name; newest first', r.list.length === 3 && r.list[0].n === 'Zed' && r.list.filter((e) => e.n.toLowerCase() === 'mia').length === 2, canon(r.list.map((e) => [e.n, e.r, e.t])));
  let big = [];
  for (let i = 0; i < 50; i++) big = F.addFriend(big, fx({ name: `Racer ${i}`, time: 30 + i / 10 }), good, 100 + i).list;
  check('board: at most 30, the oldest drop first', big.length === F.MAX_FRIENDS && big[0].n === 'Racer 49' && !big.some((e) => e.n === 'Racer 0'), `${big.length}`);
  check('board: a bad challenge is not added', !F.addFriend([], fx({ time: 2 }), good).added && !F.addFriend([], fx(), 'nope').added);
  check('board: a stored list full of junk cleans down to the good ones', F.cleanFriends([E(), null, E({ k: 'x' }), E({ n: 'Zed', at: 5 }), 7, E({ t: 28 })]).length === 2);
  localStorage.setItem('zoomies.friends.v1', '{not json');
  check('board: unreadable storage is an empty board', F.loadFriends().length === 0);
  localStorage.setItem('zoomies.friends.v1', JSON.stringify([E(), E({ k: 'bad' })]));
  check('board: storage is cleaned on the way in', F.loadFriends().length === 1);
  check('board: a stored link still decodes', (await F.decodeFriend(F.loadFriends()[0])) !== null);
  F.saveFriends(big);
  check('board: save and load round-trip', canon(F.loadFriends()) === canon(F.cleanFriends(big)));
  const rt = F.replyText({ n: 'Mia', k: 'sprout', r: 0, t: 83.5 }, 80.1, 'Sprout Speedway');
  check('reply text: you ahead / behind / level', /beat your 1:23.50/.test(rt) && /1:20.10/.test(rt) && /still ahead of my/.test(F.replyText({ t: 70, r: 1 }, 80, 'X')) && /Dead heat/.test(F.replyText({ t: 70, r: 0 }, 70, 'X')) && /\(reverse\)/.test(F.replyText({ t: 70, r: 1 }, 80, 'X')), rt);
  localStorage.removeItem('zoomies.friends.v1');
}

// ---- Encore: reverse medals, Gauntlet scoring, titles, save merge ----
{
  const EN = await src('encore.js');
  const M = await src('medals.js');
  const S = await src('sync.js');
  const LG = await src('league.js');
  const CO = await src('cosmetics.js');
  // reverse medal targets
  const forward = new Set(TRACKS.filter((t) => t.size !== 'Epic').map((t) => t.id));
  check('reverse medals: a target table for every reversible track and nothing else', Object.keys(M.REF_REV).length === forward.size && Object.keys(M.REF_REV).every((id) => forward.has(id)));
  check('reverse medals: the Epic adventures have none', M.medalTimes('odyssey', true) === null && M.medalTier('hopper', 60, true) === 0 && M.nextMedal('odyssey', 60, true) === null);
  const rt = M.medalTimes('sprout', true), ft = M.medalTimes('sprout');
  check('reverse medals: four falling targets of their own', rt.length === 4 && rt.every((t, i) => i === 0 || t < rt[i - 1]) && rt[2] === M.REF_REV.sprout && rt[0] !== ft[0], rt.join());
  check('reverse medals: tiers and awards use the reverse table', M.medalTier('sprout', 82, true) === 2 && M.medalTier('sprout', 82) === 3 && M.medalAward('sprout', rt[0], rt[2], true).tier === 3 && M.medalAward('sprout', rt[2], rt[2], true) === null);
  const recs = { 'sprout-r': { tt: rt[3] }, sprout: { tt: ft[0] }, 'coral-r': { tt: 999 } };
  check('reverse medals: counted apart from the forward ones', M.trackTierRev(recs, 'sprout') === 4 && M.trackTier(recs, 'sprout') === 1 && M.medalCountRev(recs) === 4 && M.medalCount(recs) === 1);
  // Gauntlet scoring
  const done = (time, walls = 0, falls = 0) => ({ time, walls, falls, done: true });
  const twenty = (w, f) => Array.from({ length: 20 }, (_, i) => done(40, i === 0 ? w : 0, i === 1 ? f : 0));
  check('gauntlet: 20 tracks', EN.GAUNTLET_TRACKS.length === 20 && new Set(EN.GAUNTLET_TRACKS).size === 20 && EN.GAUNTLET_PAR > 700 && EN.GAUNTLET_PAR < 1600, `${EN.GAUNTLET_TRACKS.length} par ${EN.GAUNTLET_PAR}`);
  let g = EN.gauntletScore(twenty(0, 0));
  check('gauntlet: a clean run finishes with just the driving time', g.finished && !g.out && g.total === 800 && g.penalty === 0 && g.completed === 20, canon(g));
  g = EN.gauntletScore(twenty(10, 5)); // 10 + 30 = 40 s of penalty, inside the budget
  check('gauntlet: penalties are added to the total, inside the budget the run finishes', g.finished && g.penalty === 40 && g.total === 840 && g.left === 5, canon(g));
  g = EN.gauntletScore(twenty(10, 6)); // 46 s: over
  check('gauntlet: reaching the budget ends the run', !g.finished && g.out && g.left === 0, canon(g));
  g = EN.gauntletScore(twenty(45, 0));
  check('gauntlet: the budget itself is the limit', g.out && !g.finished);
  g = EN.gauntletScore(twenty(0, 0).slice(0, 7));
  check('gauntlet: a run still in progress is neither out nor finished', !g.out && !g.finished && g.completed === 7 && g.total === 280);
  g = EN.gauntletScore([done(40), { time: 0, walls: 0, falls: 0, done: false }]);
  check('gauntlet: an unfinished leg is out', g.out && !g.finished && g.completed === 1);
  check('gauntlet: penalty per leg', EN.legPenalty({ walls: 3, falls: 2 }) === 3 * EN.PENALTY.wall + 2 * EN.PENALTY.fall && EN.legPenalty({}) === 0);
  // the save field
  check('encore field: junk becomes empty', canon(EN.cleanEncore(null)) === canon({ rc: [], gb: 0 }) && canon(EN.cleanEncore({ rc: ['__proto__', 7, 'nope', 'star-cup', 'star-cup'], gb: -5 })) === canon({ rc: ['star-cup'], gb: 0 }));
  check('encore field: a Gauntlet time must be a sane number', [NaN, Infinity, 59, 86401, '700', null].every((v) => EN.cleanEncore({ gb: v }).gb === 0) && EN.cleanEncore({ gb: 600.126 }).gb === 600.13);
  const ids = EN.ENCORE_CUPS.map((c) => c.id);
  check('encore: the five forward cups', ids.length === 5 && !EN.ENCORE_CUPS.some((c) => c.reverse), ids.join());
  const EA = { rc: ['star-cup'], gb: 900 }, EB = { rc: ['moon-cup', 'star-cup'], gb: 0 }, EC = { rc: [], gb: 700 };
  const mg = (x, y) => EN.mergeEncore(x, y);
  check('encore merge: cups union, the lowest Gauntlet time (zero is none)', canon(mg(EA, EB)) === canon({ rc: ['moon-cup', 'star-cup'], gb: 900 }) && mg(EA, EC).gb === 700 && mg(EB, EB).gb === 0);
  check('encore merge: any order, any grouping, repeated', canon(mg(EA, EB)) === canon(mg(EB, EA)) && canon(mg(mg(EA, EB), EC)) === canon(mg(EA, mg(EB, EC))) && canon(mg(EA, EA)) === canon(EN.cleanEncore(EA)));
  // progress, titles, hat
  const c0 = C.newCareer();
  check('encore: closed until every League season is cleared', !EN.encoreOpen(c0) && !EN.encoreOpen(null));
  const open = C.newCareer();
  for (const s of LG.LEAGUE) for (const e of s.events) if (e.boss) open.done[e.id] = true;
  check('encore: open once the three season bosses are done', EN.encoreOpen(open));
  open.done[LG.LEAGUE[2].events.find((e) => e.boss).id] = false;
  check('encore: two seasons are not enough', !EN.encoreOpen(open));
  const t = C.newCareer();
  check('encore: no title and no hat at the start', EN.titleInfo(t) === null && EN.grantEncoreRewards(t).length === 0 && !t.cos.includes('en_gauntlet'));
  check('encore: a cup is marked once', EN.markReverseCup(t, 'star-cup') && !EN.markReverseCup(t, 'star-cup') && !EN.markReverseCup(t, 'nope') && t.encore.rc.length === 1);
  for (const id of ids) EN.markReverseCup(t, id);
  check('encore: all five reverse cups give Rewinder', EN.titleInfo(t).name === 'Rewinder' && EN.encoreTitles(t).length === 1);
  let r = EN.markGauntlet(t, EN.GAUNTLET_PAR + 30);
  check('encore: a finish over par gives Runner and a best, no hat', r.best && !r.par && EN.encoreTitles(t).map((x) => x.id).join() === 'rewind,runner' && EN.grantEncoreRewards(t).length === 0);
  r = EN.markGauntlet(t, EN.GAUNTLET_PAR + 60);
  check('encore: a slower finish is not a best', !r.best && t.encore.gb === EN.GAUNTLET_PAR + 30);
  r = EN.markGauntlet(t, EN.GAUNTLET_PAR - 1);
  check('encore: within par: Champion first, the hat once', r.best && r.par && EN.titleInfo(t).name === 'Gauntlet Champion' && canon(EN.grantEncoreRewards(t)) === canon(['en_gauntlet']) && EN.grantEncoreRewards(t).length === 0 && t.cos.filter((x) => x === 'en_gauntlet').length === 1);
  check('encore: bad times are ignored', !EN.markGauntlet(C.newCareer(), NaN).best && !EN.markGauntlet(C.newCareer(), 5).best);
  const lg = C.newCareer(); lg.champion = true; for (const s of LG.LEAGUE) for (const e of s.events) { lg.done[e.id] = true; lg.stars[e.id] = 3; }
  check('encore: the Legend title outranks Encore titles', LG.profileTitle(lg) === 'Legend' && EN.titleInfo(Object.assign(lg, { encore: { rc: ids, gb: 600 } })).name === 'Legend');
  // the hat is an Encore prize: never in the machine or its collection count
  const hat = CO.hatById('en_gauntlet');
  const own = C.newCareer(); own.cos = ['en_gauntlet'];
  check('encore hat: exists, is an Encore prize and is not counted in the Prize Machine', hat.id === 'en_gauntlet' && hat.rarity === 'event' && CO.ownedCount(own) === 0 && CO.owns(own, 'en_gauntlet') && typeof hat.how === 'string');
  // it survives the save paths
  const sv = C.newCareer(); sv.encore = { rc: ['star-cup', 'moon-cup'], gb: 750.5 };
  const back = C.cleanCareer(JSON.parse(JSON.stringify(sv)));
  check('encore save: round trip keeps the field', canon(back.encore) === canon({ rc: ['moon-cup', 'star-cup'], gb: 750.5 }), canon(back.encore));
  const hostile = C.cleanCareer({ ...JSON.parse(JSON.stringify(sv)), encore: { rc: ['__proto__', { x: 1 }], gb: 'fast', evil: 1 } });
  check('encore save: a hostile field is cleaned', canon(hostile.encore) === canon({ rc: [], gb: 0 }) && !('evil' in hostile.encore));
  check('encore save: an old save without the field has an empty one', canon(C.cleanCareer(Object.assign(JSON.parse(JSON.stringify(sv)), { encore: undefined })).encore) === canon({ rc: [], gb: 0 }));
  const withBest = Object.assign(JSON.parse(JSON.stringify(sv)), { encore: { rc: [], gb: EN.GAUNTLET_PAR - 5 } });
  check('encore save: the hat follows from a within-par Gauntlet time', C.cleanCareer(withBest).cos.includes('en_gauntlet') && !C.cleanCareer(Object.assign(withBest, { encore: { rc: [], gb: EN.GAUNTLET_PAR + 5 } })).cos.includes('en_gauntlet'));
  const ma = C.cleanCareer(Object.assign(JSON.parse(JSON.stringify(sv)), { encore: { rc: ['star-cup'], gb: 900 } }), null), mb = C.cleanCareer(Object.assign(JSON.parse(JSON.stringify(sv)), { encore: { rc: ['moon-cup'], gb: 800 } }), null);
  const m1 = S.mergeCareer(ma, mb, null), m2 = S.mergeCareer(mb, ma, null);
  check('encore sync: both devices end with the cups of both and the lower time, in either order', canon(m1.encore) === canon({ rc: ['moon-cup', 'star-cup'], gb: 800 }) && canon(m1.encore) === canon(m2.encore), canon(m1.encore));
}

// ---- Seasons by date ----
{
  const SE = await src('seasons.js');
  const CO = await src('cosmetics.js');
  const W = await src('weekly.js');
  const P = await src('profile.js');
  const M = await src('medals.js');
  const trackIds = new Set(TRACKS.map((t) => t.id));
  const modIds = new Set(P.DAILY_MODS.map((m) => m.id));
  const hex = /^#[0-9a-f]{6}$/i;
  check('seasons: twelve themes', SE.SEASONS.length === 12 && new Set(SE.SEASONS.map((s) => s.id)).size === 12);
  SE.SEASONS.forEach((s, i) => {
    const tag = `season ${i + 1} ${s.id}`;
    check(`${tag}: a name, icon, blurb and a colour accent`, s.name && s.icon && s.blurb && hex.test(s.accent), s.accent);
    check(`${tag}: three different featured tracks with medal times`, s.tracks.length === 3 && new Set(s.tracks).size === 3 && s.tracks.every((id) => trackIds.has(id) && M.medalTimes(id)), s.tracks.join());
    check(`${tag}: three different twists the Weekly Cup knows (not the Gem Rush goal)`, s.twists.length === 3 && new Set(s.twists).size === 3 && s.twists.every((id) => modIds.has(id) && id !== 'gems'), s.twists.join());
    check(`${tag}: two hats, a Silver one then a Gold one, with a known shape and colours`, s.hats.length === 2 && s.hats[0].tier === 2 && s.hats[1].tier === 3 && s.hats.every((h) => h.id.startsWith(`ss_${String(i + 1).padStart(2, '0')}`) && h.name && h.icon && hex.test(h.c1) && hex.test(h.c2) && CO.SEASON_SHAPES[h.shape]));
  });
  check('seasons: hat ids are unique and none clashes with another cosmetic', new Set(SE.SEASON_HATS.map((h) => h.id)).size === 24 && SE.SEASON_HATS.every((h) => CO.cosmeticById(h.id) && CO.cosmeticById(h.id).rarity === 'season'));
  // the month, in UTC, picks the theme
  const at = (iso) => SE.seasonOf(new Date(iso));
  let ok = true;
  for (let m = 0; m < 12; m++) {
    const first = Date.UTC(2026, m, 1), last = Date.UTC(2026, m + 1, 1) - 1;
    if (SE.seasonOf(new Date(first)) !== SE.SEASONS[m] || SE.seasonOf(new Date(last)) !== SE.SEASONS[m]) ok = false;
  }
  check('seasons: every month starts and ends on its own theme', ok);
  check('seasons: the year turns at midnight UTC', at('2026-12-31T23:59:59Z') === SE.SEASONS[11] && at('2027-01-01T00:00:00Z') === SE.SEASONS[0]);
  check('seasons: it is the UTC month, whatever the clock zone says', at('2026-03-01T00:00:00+14:00') === SE.SEASONS[1] && at('2026-02-28T23:30:00-05:00') === SE.SEASONS[2] && at('2026-12-31T20:00:00-10:00') === SE.SEASONS[0]);
  check('seasons: the key is year and month', SE.seasonKey(new Date('2026-07-09T12:00:00Z')) === '2026-07' && SE.seasonKey(new Date('2028-02-29T23:59:59Z')) === '2028-02');
  check('seasons: whole days left, counting today', SE.daysLeft(new Date('2026-01-01T00:00:00Z')) === 31 && SE.daysLeft(new Date('2026-01-31T12:00:00Z')) === 1 && SE.daysLeft(new Date('2028-02-01T00:00:00Z')) === 29 && SE.daysLeft(new Date('2026-04-30T23:59:59Z')) === 1);
  // the Weekly Cup twist set
  const seen = SE.SEASONS.map(() => new Set());
  let weeks = 0, wok = true, same = true;
  for (let t = Date.UTC(2026, 0, 5); t < Date.UTC(2032, 0, 1); t += 7 * 864e5) {
    const wk = W.weekOf(new Date(t)), a = W.weeklyFor(wk), b = W.weeklyFor(wk);
    const season = SE.SEASONS[new Date(W.weekStart(wk) + 3 * 864e5).getUTCMonth()];
    weeks++;
    if (!season.twists.includes(a.mod.id)) wok = false;
    if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
    if (!['chill', 'zoom', 'turbo'].includes(a.cls) || !['easy', 'normal', 'hard'].includes(a.diff) || a.tracks.length !== 4 || new Set(a.tracks).size !== 4) wok = false;
    if (a.mod.cls && a.cls !== a.mod.cls) wok = false;
    seen[season === undefined ? 0 : SE.SEASONS.indexOf(season)].add(a.mod.id);
  }
  check(`weekly: ${weeks} weeks over six years all take a twist from their month's set, with a valid cup`, wok);
  check('weekly: the same week is always the same cup', same);
  check('weekly: over the years every twist of every set comes up', SE.SEASONS.every((s, i) => s.twists.every((id) => seen[i].has(id))), seen.map((x, i) => SE.SEASONS[i].twists.filter((id) => !x.has(id)).join()).join('|'));
  // hats from medals in the month
  const jan = new Date('2026-01-15T10:00:00Z'), feb = new Date('2026-02-15T10:00:00Z');
  const ft = M.medalTimes('frost');
  const c = C.newCareer();
  check('season hats: a track that is not featured earns nothing', SE.seasonAward(c, 'sprout', 1, jan).length === 0 && c.cos.length === 0);
  check('season hats: Bronze is not enough', SE.seasonAward(c, 'frost', ft[0], jan).length === 0);
  check('season hats: Silver on a featured track earns the first hat', canon(SE.seasonAward(c, 'frost', ft[1], jan).map((h) => h.id)) === canon(['ss_01a']) && c.cos.includes('ss_01a'));
  check('season hats: it is paid once', SE.seasonAward(c, 'glacier', M.medalTimes('glacier')[1], jan).length === 0 && c.cos.filter((x) => x === 'ss_01a').length === 1);
  check('season hats: Gold on another featured track earns the second', canon(SE.seasonAward(c, 'cloud', M.medalTimes('cloud')[2], jan).map((h) => h.id)) === canon(['ss_01b']));
  const c2 = C.newCareer();
  check('season hats: a Gold run earns both at once', SE.seasonAward(c2, 'frost', ft[3], jan).length === 2);
  check('season hats: another month has other hats and other tracks', SE.seasonAward(C.newCareer(), 'frost', ft[3], feb).length === 0 && SE.seasonAward(C.newCareer(), 'candy', M.medalTimes('candy')[2], feb).length === 2);
  check('season hats: a slower time than Bronze, NaN or zero earn nothing', SE.seasonAward(C.newCareer(), 'frost', 9999, jan).length === 0 && SE.seasonAward(C.newCareer(), 'frost', NaN, jan).length === 0 && SE.seasonAward(C.newCareer(), 'frost', 0, jan).length === 0);
  const st = SE.seasonStatus(c, jan);
  check('season hats: the card knows which are owned', st.length === 2 && st.every((h) => h.own));
  // listing
  const mine = C.newCareer(); mine.cos = ['ss_05a'];
  const hatJan = CO.cosmeticById('ss_01a'), hatMay = CO.cosmeticById('ss_05a'), hatDec = CO.cosmeticById('ss_12b');
  check('season hats: listed in their month, or once won; always for ordinary hats', CO.seasonHatShown(mine, hatJan, jan) && !CO.seasonHatShown(mine, hatDec, jan) && CO.seasonHatShown(mine, hatMay, jan) && CO.seasonHatShown(mine, CO.cosmeticById('crown'), jan));
  const all = C.newCareer(); all.cos = SE.SEASON_HATS.map((h) => h.id);
  check('season hats: not part of the Prize Machine or its collection count', CO.ownedCount(all) === 0 && !CO.COSMETIC_TOTAL === false);
  // every hat builds something
  let built = true;
  for (const h of SE.SEASON_HATS) {
    const parts = [];
    try { CO.hatById(h.id).build({ add: (geo, color, ...rest) => parts.push([geo, color, ...rest]) }); } catch (e) { built = false; }
    if (parts.length < 2 || !parts.every((p) => p[0] && hex.test(p[1]))) built = false;
  }
  check('season hats: all 24 build with at least two coloured parts', built);
}

console.log(`node tier: ${checks} checks in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log('errors', fails);
process.exit(fails ? 1 : 0);
