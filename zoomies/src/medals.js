// Medals: four time targets on every track, derived from your best Time Trial
// time (records[trackId].tt), so there is no save field of its own. The
// reference is a Hard computer racer's best Time Trial with the stock Zoom
// Classic (measure it again with tools/medal-times.mjs after a track change).
// Zoomie is faster than the reference: it needs the shortcuts and a clean lap.

export const REF = {
  sprout: 85.28,
  coral: 84.78,
  dunes: 136.23,
  frost: 124.08,
  candy: 117.68,
  neon: 153.68,
  magma: 204.8,
  cloud: 164.18,
  downs: 107.37,
  tidal: 98.97,
  glacier: 167.13,
  obsidian: 158.8,
  hollow: 109.4,
  jungle: 125.98,
  gear: 112.5,
  moon: 177.23,
  maple: 134.78,
  blossom: 78.13,
  odyssey: 130.97,
  hopper: 132.82,
};

// The same table for the reversed tracks (measured with `tools/medal-times.mjs 3 <track>:zoom:classic:r`, the
// best of three Hard-computer runs in the stock Zoom Classic). Reverse medals are separate from the forward
// ones: they come from the reverse record (records['<track>-r']) and count in no total or trophy. The two
// Epic adventures have none. The runs vary a lot (Blossom's three were 97, 80 and 105 seconds), so the best
// of only three is a rough reference; retune from human play.
export const REF_REV = {
  sprout: 81.4,
  coral: 80.95,
  dunes: 144.42,
  frost: 116.3,
  candy: 129.07,
  neon: 154.48,
  magma: 204.07,
  cloud: 167.82,
  downs: 103.57,
  tidal: 98.33,
  glacier: 164,
  obsidian: 156.68,
  hollow: 113.67,
  jungle: 124.62,
  gear: 114.07,
  moon: 125.93,
  maple: 127.77,
  blossom: 80.08,
};

export const MEDALS = [
  { id: 'bronze', name: 'Bronze', icon: '🥉', mult: 1.15, xp: 50 },
  { id: 'silver', name: 'Silver', icon: '🥈', mult: 1.07, xp: 100 },
  { id: 'gold', name: 'Gold', icon: '🥇', mult: 1.0, xp: 200 },
  { id: 'zoomie', name: 'Zoomie', icon: '⚡', mult: 0.94, xp: 400 },
];

// The four target times for a track (`rev`: for the reversed track), or null for a track with no reference.
export function medalTimes(trackId, rev = false) {
  const ref = (rev ? REF_REV : REF)[trackId];
  return ref > 0 ? MEDALS.map((m) => +(ref * m.mult).toFixed(2)) : null;
}

// 0 none, 1 bronze, 2 silver, 3 gold, 4 zoomie.
export function medalTier(trackId, time, rev = false) {
  const t = medalTimes(trackId, rev);
  if (!t || !(time > 0)) return 0;
  let tier = 0;
  for (let i = 0; i < t.length; i++) if (time <= t[i]) tier = i + 1;
  return tier;
}

// The next medal to chase: { tier, medal, target, gap } (gap in seconds), or null.
export function nextMedal(trackId, time, rev = false) {
  const t = medalTimes(trackId, rev);
  if (!t) return null;
  const tier = medalTier(trackId, time, rev);
  if (tier >= MEDALS.length) return null;
  const target = t[tier];
  return { tier: tier + 1, medal: MEDALS[tier], target, gap: time > 0 ? time - target : null };
}

// Medal XP for a Time Trial that improved from prev (or no time) to time:
// the bonus for the new tier only, paid once because the tier comes from the old best.
export function medalAward(trackId, prev, time, rev = false) {
  const was = medalTier(trackId, prev, rev), now = medalTier(trackId, time, rev);
  return now > was ? { tier: now, was, medal: MEDALS[now - 1], xp: MEDALS[now - 1].xp } : null;
}

// Tier per track from the records (forward direction only; the reverse one is `trackTierRev`).
export const trackTier = (records, trackId) => medalTier(trackId, records && records[trackId] && records[trackId].tt);

export const trackTierRev = (records, trackId) => medalTier(trackId, records && records[`${trackId}-r`] && records[`${trackId}-r`].tt, true);

// Reverse medals held: each tier counts, like medalCount, over the 18 reversible tracks.
export const medalCountRev = (records) => Object.keys(REF_REV).reduce((a, id) => a + trackTierRev(records, id), 0);

// Medal total: each tier you hold counts, so a Gold track is worth 3.
export function medalCount(records, trackIds = Object.keys(REF)) {
  return trackIds.reduce((a, id) => a + trackTier(records, id), 0);
}

export const bestTier = (records) => Object.keys(REF).reduce((a, id) => Math.max(a, trackTier(records, id)), 0);

export const medalMax = () => Object.keys(REF).length * MEDALS.length;
