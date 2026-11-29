import { medalTier } from './medals.js';

// Seasons by date: each calendar month (UTC) has a theme: a name, a colour accent for the title
// screen, a set of Weekly Cup twists, three featured tracks and two hats earned by medals on
// those tracks during the month. Nothing is fetched: the month comes from the clock, the same
// for everyone. To add or change a theme, edit its entry in SEASONS (12, indexed by month).
//
// Entry fields:
//   id, name, icon, accent (a CSS colour), blurb (one line for the Season card)
//   twists: ids from DAILY_MODS (profile.js) the Weekly Cup picks from this month (weekly.js)
//   tracks: three featured track ids (all with medal times, so not the Epic adventures)
//   hats: two { id, name, icon, shape, c1, c2, tier }; `shape` names a builder in cosmetics.js
//         (SEASON_SHAPES), c1 and c2 its two colours; `tier` is the medal (2 Silver, 3 Gold) a
//         Time Trial run on a featured track must reach, in that month, to win the hat.
// Hats are never in the Prize Machine and stay yours once won. They are plain ids in the save's
// `cos` list, which merges by union, so nothing here needs a save field of its own.

export const SEASONS = [
  { id: 'frost-fest', name: 'Frost Fest', icon: '❄️', accent: '#7fd8ff', blurb: 'Slippery snow tracks and an icy Weekly Cup.', twists: ['ice', 'pure', 'calm'], tracks: ['frost', 'glacier', 'cloud'],
    hats: [{ id: 'ss_01a', name: 'Frostbite Beanie', icon: '🧊', shape: 'beanie', c1: '#bfeaff', c2: '#ffffff', tier: 2 }, { id: 'ss_01b', name: 'Icicle Crown', icon: '❄️', shape: 'crown', c1: '#aee8ff', c2: '#ffffff', tier: 3 }] },
  { id: 'sweet-sprint', name: 'Sweetheart Sprint', icon: '💖', accent: '#ff6fa8', blurb: 'Candy and blossoms: speed and bees in the Weekly Cup.', twists: ['bees', 'speed', 'pure'], tracks: ['candy', 'blossom', 'coral'],
    hats: [{ id: 'ss_02a', name: 'Sweetheart Bow', icon: '💝', shape: 'bow', c1: '#ff6fa8', c2: '#ff3d8a', tier: 2 }, { id: 'ss_02b', name: 'Candy Topper', icon: '🍭', shape: 'topper', c1: '#ff5a8a', c2: '#ffffff', tier: 3 }] },
  { id: 'spring-bloom', name: 'Spring Bloom', icon: '🌸', accent: '#8fe06a', blurb: 'Fresh grass and floaty jumps.', twists: ['calm', 'bees', 'moon'], tracks: ['blossom', 'downs', 'maple'],
    hats: [{ id: 'ss_03a', name: 'Sprout Cap', icon: '🌱', shape: 'beanie', c1: '#6fdc7a', c2: '#fff3a0', tier: 2 }, { id: 'ss_03b', name: 'Bloom Wreath', icon: '🌷', shape: 'wreath', c1: '#ff9ec8', c2: '#8fe06a', tier: 3 }] },
  { id: 'rain-rainbows', name: 'Rain & Rainbows', icon: '🌈', accent: '#36a9ff', blurb: 'Storms and speed on the wet tracks.', twists: ['storm', 'speed', 'ice'], tracks: ['tidal', 'jungle', 'coral'],
    hats: [{ id: 'ss_04a', name: 'Raincloud Cap', icon: '🌧️', shape: 'brim', c1: '#6cb8ff', c2: '#ffffff', tier: 2 }, { id: 'ss_04b', name: 'Rainbow Bow', icon: '🌈', shape: 'bow', c1: '#c77dff', c2: '#ffd23f', tier: 3 }] },
  { id: 'meadow-month', name: 'Meadow Month', icon: '🌼', accent: '#ffd23f', blurb: 'Sunny straights and clean racing.', twists: ['calm', 'speed', 'pure'], tracks: ['sprout', 'downs', 'dunes'],
    hats: [{ id: 'ss_05a', name: 'Meadow Sunhat', icon: '👒', shape: 'brim', c1: '#f0d080', c2: '#ff6fa8', tier: 2 }, { id: 'ss_05b', name: 'Daisy Crown', icon: '🌼', shape: 'wreath', c1: '#ffffff', c2: '#ffd23f', tier: 3 }] },
  { id: 'beach-bash', name: 'Beach Bash', icon: '🏖️', accent: '#19e3b1', blurb: 'Sand, surf and floaty jumps.', twists: ['moon', 'bees', 'speed'], tracks: ['coral', 'tidal', 'dunes'],
    hats: [{ id: 'ss_06a', name: 'Bucket Hat', icon: '🏖️', shape: 'beanie', c1: '#36a9ff', c2: '#ffd23f', tier: 2 }, { id: 'ss_06b', name: 'Seashell Crown', icon: '🐚', shape: 'crown', c1: '#ffb3d1', c2: '#fff3a0', tier: 3 }] },
  { id: 'blazing-summer', name: 'Blazing Summer', icon: '☀️', accent: '#ff7a1a', blurb: 'Hot tracks, bombs and turbo.', twists: ['turbo', 'bombs', 'storm'], tracks: ['magma', 'dunes', 'neon'],
    hats: [{ id: 'ss_07a', name: 'Firecracker Topper', icon: '🎆', shape: 'topper', c1: '#ff3d3d', c2: '#ffd23f', tier: 2 }, { id: 'ss_07b', name: 'Sunburst Crown', icon: '☀️', shape: 'crown', c1: '#ffb020', c2: '#ff5a1a', tier: 3 }] },
  { id: 'starlit-nights', name: 'Starlit Nights', icon: '🌙', accent: '#c77dff', blurb: 'Low gravity and spooky swaps under the moon.', twists: ['moon', 'ghosts', 'pure'], tracks: ['moon', 'neon', 'obsidian'],
    hats: [{ id: 'ss_08a', name: 'Moonbeam Cap', icon: '🌙', shape: 'beanie', c1: '#c77dff', c2: '#fff3a0', tier: 2 }, { id: 'ss_08b', name: 'Stargazer Horns', icon: '⭐', shape: 'horns', c1: '#ffd23f', c2: '#7a3cff', tier: 3 }] },
  { id: 'harvest-moon', name: 'Harvest Moon', icon: '🌾', accent: '#ffb020', blurb: 'Golden fields, bombs and speed.', twists: ['calm', 'bombs', 'speed'], tracks: ['maple', 'downs', 'gear'],
    hats: [{ id: 'ss_09a', name: 'Acorn Cap', icon: '🌰', shape: 'beanie', c1: '#9a5b2a', c2: '#d9a520', tier: 2 }, { id: 'ss_09b', name: 'Harvest Hat', icon: '🌾', shape: 'brim', c1: '#c98a4b', c2: '#ffb020', tier: 3 }] },
  { id: 'spooky-season', name: 'Spooky Season', icon: '🎃', accent: '#ff8a3d', blurb: 'Ghosts, storms and haunted roads.', twists: ['ghosts', 'storm', 'pure'], tracks: ['hollow', 'obsidian', 'jungle'],
    hats: [{ id: 'ss_10a', name: 'Pumpkin Horns', icon: '🦇', shape: 'horns', c1: '#ff8a3d', c2: '#3fbf5a', tier: 2 }, { id: 'ss_10b', name: 'Witch Hat', icon: '🎃', shape: 'witch', c1: '#3a2060', c2: '#ff8a3d', tier: 3 }] },
  { id: 'gear-grind', name: 'Gear Grind', icon: '⚙️', accent: '#b9b0dc', blurb: 'Factory floors, bombs and ice.', twists: ['bombs', 'turbo', 'ice'], tracks: ['gear', 'glacier', 'magma'],
    hats: [{ id: 'ss_11a', name: 'Hard Hat Deluxe', icon: '🛠️', shape: 'beanie', c1: '#ffd23f', c2: '#1d1537', tier: 2 }, { id: 'ss_11b', name: 'Cog Crown', icon: '⚙️', shape: 'crown', c1: '#b9b0dc', c2: '#ffd23f', tier: 3 }] },
  { id: 'winter-wonder', name: 'Winter Wonderland', icon: '🎄', accent: '#ff5a5f', blurb: 'Snow, candy and presents full of bombs.', twists: ['ice', 'speed', 'bombs'], tracks: ['frost', 'candy', 'glacier'],
    hats: [{ id: 'ss_12a', name: 'Bobble Beanie', icon: '🎄', shape: 'beanie', c1: '#e8203a', c2: '#ffffff', tier: 2 }, { id: 'ss_12b', name: 'Starlight Topper', icon: '✨', shape: 'topper', c1: '#19e3b1', c2: '#ffd23f', tier: 3 }] },
];

export const SEASON_HATS = SEASONS.flatMap((s, i) => s.hats.map((h) => ({ ...h, season: i })));

// The theme of a moment: the month (UTC) picks the entry. Same everywhere, nothing fetched.
export const seasonIndex = (d = new Date()) => d.getUTCMonth();
export const seasonOf = (d = new Date()) => SEASONS[seasonIndex(d)];
export const seasonKey = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

// Whole days left in the month (UTC), counting today.
export function daysLeft(d = new Date()) {
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return Math.max(1, Math.ceil((end - d.getTime()) / 864e5));
}

// Weekly Cup twist for a week: one of the season's set, chosen by `h` (a stable hash of the week).
// The season is the month of the week's Thursday (the day that decides an ISO week's year).
export const twistFor = (season, h) => season.twists[h % season.twists.length];

// A finished Time Trial run (forward, Zoom) on `trackId` at `time`, on date `d`: the season's hats it earns.
// Returns the hat entries newly added to c.cos (the caller saves and announces them).
export function seasonAward(c, trackId, time, d = new Date()) {
  const s = seasonOf(d);
  if (!s.tracks.includes(trackId)) return [];
  const tier = medalTier(trackId, time);
  c.cos = Array.isArray(c.cos) ? c.cos : [];
  const got = [];
  for (const h of s.hats) if (tier >= h.tier && !c.cos.includes(h.id)) { c.cos.push(h.id); got.push(h); }
  return got;
}

// For the Season card: each hat of the month with whether it is owned and the time it needs on each featured track.
export function seasonStatus(c, d = new Date()) {
  const s = seasonOf(d);
  return s.hats.map((h) => ({ ...h, own: Array.isArray(c.cos) && c.cos.includes(h.id) }));
}
