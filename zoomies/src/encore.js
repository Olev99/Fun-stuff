import { CUPS, TRACKS } from './tracks.js';
import { REF } from './medals.js';
import { LEAGUE, profileTitle } from './league.js';

// Encore: goals after the Legends League. Two of them, with titles and one hat as rewards (never coins):
//   Reverse Cups   all five cups raced backwards (a podium finish clears one); reverse medals have their own
//                  time targets per track (medals.js REF_REV) and are worked out from the reverse records.
//   Zoomie Gauntlet all 20 tracks back to back, one lap each, Time Trial rules (Zoom speed, stock kart, no events).
//                  A wall hit or a drone rescue adds seconds to the clock; one budget of penalty seconds is all
//                  you get (one life): spend it and the run is over. The score is the total time.
// Save field: c.encore = { rc: [cup ids cleared in reverse], gb: best finished Gauntlet in seconds (0 = none) }.
// Both parts merge without conflict (rc: union, gb: the lowest non-zero), so a sync never loses either.

export const ENCORE_CUPS = CUPS.filter((c) => !c.reverse);
export const GAUNTLET_TRACKS = TRACKS.map((t) => t.id);
export const PENALTY = { wall: 1, fall: 6 }; // seconds added to the clock per wall hit / drone rescue
export const BUDGET = 45; // penalty seconds in all: reach it and the Gauntlet is over
// Par: a Silver-medal pace on every track (one lap each, plus a second and a half for the standing start).
export const GAUNTLET_PAR = Math.round(TRACKS.reduce((a, t) => a + (REF[t.id] / (t.laps || 3) + 1.5) * 1.07, 0));
export const GAUNTLET_HAT = 'en_gauntlet';

export const emptyEncore = () => ({ rc: [], gb: 0 });

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const CUP_IDS = new Set(ENCORE_CUPS.map((c) => c.id));

// Hostile-input check for the save field: known cup ids only, a sane best time.
export function cleanEncore(e) {
  if (!isObj(e)) return emptyEncore();
  const rc = Array.isArray(e.rc) ? [...new Set(e.rc.filter((id) => typeof id === 'string' && CUP_IDS.has(id)))].sort() : [];
  const gb = typeof e.gb === 'number' && Number.isFinite(e.gb) && e.gb >= 60 && e.gb <= 86400 ? +e.gb.toFixed(2) : 0;
  return { rc, gb };
}

export function mergeEncore(a, b) {
  const x = cleanEncore(a), y = cleanEncore(b);
  const gbs = [x.gb, y.gb].filter((v) => v > 0);
  return { rc: [...new Set([...x.rc, ...y.rc])].sort(), gb: gbs.length ? Math.min(...gbs) : 0 };
}

// The Legends League is complete when each of its seasons' boss events is cleared.
export const encoreOpen = (c) => !!c && !!c.done && LEAGUE.every((s) => s.events.some((e) => e.boss && c.done[e.id]));

// ---- Gauntlet scoring ----
// legs: [{ time, walls, falls, done }] in order, `done` false for a leg that ended unfinished.
export const legPenalty = (l) => (l.walls || 0) * PENALTY.wall + (l.falls || 0) * PENALTY.fall;
export function gauntletScore(legs, budget = BUDGET, count = GAUNTLET_TRACKS.length) {
  const penalty = legs.reduce((a, l) => a + legPenalty(l), 0);
  const time = legs.reduce((a, l) => a + (l.time || 0), 0);
  const completed = legs.filter((l) => l.done).length;
  const out = penalty >= budget || legs.some((l) => !l.done);
  return { penalty, time, total: time + penalty, completed, out, finished: !out && completed === count, left: Math.max(0, budget - penalty) };
}

// ---- progress and rewards ----
export const encoreOf = (c) => cleanEncore(c && c.encore);

// A reverse cup finished on the podium. Returns true when it was new.
export function markReverseCup(c, cupId) {
  const e = (c.encore = encoreOf(c));
  if (!CUP_IDS.has(cupId) || e.rc.includes(cupId)) return false;
  e.rc = [...e.rc, cupId].sort();
  return true;
}

// A finished Gauntlet (total seconds). Returns { best: bool (a new best), par: bool (within par) }.
export function markGauntlet(c, total) {
  const e = (c.encore = encoreOf(c));
  const t = cleanEncore({ gb: total }).gb;
  if (!t) return { best: false, par: false };
  const best = !e.gb || t < e.gb;
  if (best) e.gb = t;
  return { best, par: t <= GAUNTLET_PAR };
}

export const ENCORE_TITLES = [
  { id: 'champ', icon: '🏅', name: 'Gauntlet Champion', has: (e) => e.gb > 0 && e.gb <= GAUNTLET_PAR },
  { id: 'rewind', icon: '⏪', name: 'Rewinder', has: (e) => ENCORE_CUPS.every((c) => e.rc.includes(c.id)) },
  { id: 'runner', icon: '🏃', name: 'Gauntlet Runner', has: (e) => e.gb > 0 },
];
export const encoreTitles = (c) => ENCORE_TITLES.filter((t) => t.has(encoreOf(c)));

// The title shown on the profile: Legend first, then the best Encore one. { icon, name } or null.
export function titleInfo(c) {
  const lg = profileTitle(c);
  if (lg) return { icon: '🏛️', name: lg };
  const t = encoreTitles(c)[0];
  return t ? { icon: t.icon, name: t.name } : null;
}

// The Encore hat follows from the best Gauntlet time (safe to call any time; cleanCareer does).
export function grantEncoreRewards(c) {
  c.cos = Array.isArray(c.cos) ? c.cos : [];
  const e = encoreOf(c);
  if (e.gb > 0 && e.gb <= GAUNTLET_PAR && !c.cos.includes(GAUNTLET_HAT)) { c.cos.push(GAUNTLET_HAT); return [GAUNTLET_HAT]; }
  return [];
}
