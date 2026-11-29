// Custom rules for Quick Race and the online lobby: laps, which items drop and the track events.
// (Reverse is the existing Reverse switch.) Pure data and checks: the host's lobby values and the
// start message a guest receives both go through cleanRules, so a phone only ever runs allowed values.
// Time Trial, medals, Driving School, the Daily and the Weekly Cup never read any of this.

export const LAPS = [0, 1, 2, 3, 4, 5]; // 0 = the track's own lap count
export const ITEM_SETS = { all: 'All items', noattack: 'No attacks', boosts: 'Only boosts' };
export const EV_RULES = ['', 'off', 'normal', 'wild']; // '' = whatever Settings says
export const DEFAULT_RULES = { laps: 0, items: 'all', ev: '' };

// Item keys of the roll tables (items.js). Anything in neither list (Bubble Shield, Spook Mask) is defence:
// allowed with "No attacks", left out of "Only boosts".
const ATTACKS = ['honey', 'oil', 'ball', 'bee', 'storm', 'boomerang', 'bomb', 'horn', 'firework', 'twister', 'mirror', 'freeze', 'drum'];
const BOOSTS = ['chili', 'chili3', 'rainbow', 'rocket', 'warp', 'magnet', 'pogo', 'gems'];

export function cleanRules(r) {
  const o = r && typeof r === 'object' ? r : {};
  return {
    laps: Number.isInteger(o.laps) && o.laps >= 0 && o.laps <= 5 ? o.laps : 0,
    items: Object.keys(ITEM_SETS).includes(o.items) ? o.items : 'all',
    ev: EV_RULES.includes(o.ev) ? o.ev : '',
  };
}

export const isCustom = (r) => {
  const c = cleanRules(r);
  return c.laps !== 0 || c.items !== 'all' || c.ev !== '';
};

// A roll table limited to the set. Never empty: a table with nothing left gives a Chili Boost.
export function filterTable(table, set) {
  if (!set || set === 'all') return table;
  const out = {};
  for (const k in table) if (set === 'boosts' ? BOOSTS.includes(k) : !ATTACKS.includes(k)) out[k] = table[k];
  return Object.keys(out).length ? out : { chili: 1 };
}

// Short races pay XP in proportion (so a 1-lap loop is not an XP farm); never more than usual.
export function lapsXp(laps, trackLaps) {
  const base = trackLaps || 3;
  return laps > 0 && laps < base ? laps / base : 1;
}

export const rulesText = (r) => {
  const c = cleanRules(r);
  return [c.laps ? `${c.laps} lap${c.laps > 1 ? 's' : ''}` : '', c.items !== 'all' ? ITEM_SETS[c.items] : '', c.ev ? `events ${c.ev}` : ''].filter(Boolean).join(' · ') || 'Standard rules';
};
