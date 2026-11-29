import { CHARACTERS, charById } from './characters.js';
import { BODIES, kartStats } from './karts.js';
import { trackById, TRACKS } from './tracks.js';
import { ARENAS } from './arenas.js';
import { fmtTime } from './util.js';
import { levelOf, oldLevel, DAILY_MODS, evSeedOf, MAX_EV_SEEN, ACHIEVEMENTS } from './profile.js';
import { LEAGUE, legendRank, grantLeagueRewards, enforceLeagueRewards } from './league.js';
import { emptyWeekly } from './weekly.js';
import { emptyEncore, cleanEncore, grantEncoreRewards } from './encore.js';
import { RACER_IDS, BODY_IDS, MAX_XP, emptyMastery, CAP_EVERY, totalLevels } from './mastery.js';
import { partById, isPart, MAX_PARTS, MAX_SOLD, MAX_SOCKETS, EARNED_SELL } from './parts.js';
import { newLedger, cleanLedger, totals, credit, deviceId, setBit, dayBit, weekBit, popcount, CLAIMS, store } from './ledger.js';
import { normalize as normalizeShop, migrateUpgrades, grant as grantPart, kitOf } from './workshop.js';

// Career: start in the scrapyard with the Rust Bucket and one racer, win
// coins in story events and spend them in the garage and Gramps's Workshop on
// karts, parts, paint and new racers. A prologue and seven chapters, each with
// a rival to beat, lead to the Golden Wheel and the Baron of Boost Corp.

const KEY = 'zoomies-career-v1';

// Racers join your team once you have beaten them in their chapter.
export const RACER_PRICE = {
  mochi: 0, hopper: 600, zorp: 900, pip: 1200, ember: 1500, volt: 1900, rexi: 2300, bruno: 3000,
  ...Object.fromEntries(CHARACTERS.filter((c) => c.price).map((c) => [c.id, c.price])),
};

export const PAINTS = [
  { id: 'stock', name: 'Racer colours', color: null, price: 0 },
  { id: 'cherry', name: 'Cherry', color: '#e8203a', price: 150 },
  { id: 'sunny', name: 'Sunshine', color: '#ffc21a', price: 150 },
  { id: 'lagoon', name: 'Lagoon', color: '#12b5c8', price: 200 },
  { id: 'grape', name: 'Grape Soda', color: '#7a3cff', price: 200 },
  { id: 'mint', name: 'Mint', color: '#34e0a1', price: 250 },
  { id: 'midnight', name: 'Midnight', color: '#23284a', price: 300 },
  { id: 'pearl', name: 'Pearl', color: '#f4f1ea', price: 350 },
  { id: 'gold', name: 'Gold Rush', color: '#d9a520', price: 900 },
  // Legends League rank rewards (league.js): never for sale, owned once the rank is reached.
  { id: 'lg_teal', name: 'Comeback Teal', color: '#1fcfae', price: 0, league: 4 },
  { id: 'lg_plum', name: 'Legend Plum', color: '#6d2bd1', price: 0, league: 8 },
];
export const paintById = (id) => PAINTS.find((p) => p.id === id) || PAINTS[0];

// Coins by finishing place (8-kart races); duels pay the first two.
const PLACE_COINS = [120, 90, 70, 55, 45, 35, 30, 25];
const GEM_COINS = 2;
const STAR_COINS = 40;

export const SPEAKERS = {
  gramps: { name: 'Gramps Gearbox', icon: '🔧', color: '#ffb347' },
  mic: { name: 'Mic the Announcer', icon: '🎙️', color: '#36a9ff' },
};

// Event types: race (finish in the top `goal`), gems (collect `n` gems and
// finish), time (solo time trial under `target` seconds), duel (beat the
// rival one on one) and cup (win a 4-race Grand Prix overall).
// Every event can drop a part: `drop` is earned with 3 stars; with `bp` (boss
// Blueprints) or `dropAny` it comes with the first clear. `after` is a scene
// that plays on the hub after the first clear. A chapter's `clue` is the
// thread of the story it adds, shown on the hub once the chapter is done.
// `ai.up` / `boss.up` are flat stat levels for the computer racers (parts.js).
export const CHAPTERS = [
  {
    id: 'c1', name: 'Rookie Road', ev: 'off', rival: 'hopper', alt: 'pip', cls: 'chill', diff: 'easy', bossDiff: 'normal',
    blurb: 'Farm lanes and beach laps. Everyone starts somewhere.',
    ai: { bodies: ['buggy'], up: 0 }, boss: { body: 'buggy', up: 1 },
    clue: 'Boost Corp sells every team the same "approved" kart, and hides fine print in the deal.',
    prologue: [
      ['gramps', 'Found this under a mattress. One headlight, three good wheels. Four, if you squint. She is the Rust Bucket. Do not hurt her feelings. She is sensitive. And leaky.'],
      ['gramps', 'See the banner on the fence? BOOST CORP, official sponsor of the Zoomies Circuit. Every racer out there drives the same shiny kart they sell.'],
      ['gramps', 'We have a bucket and a gut feeling. That is a better plan than it sounds. First, one quick lap to shake the rust loose.'],
    ],
    intro: [
      ['mic', 'Welcome to Rookie Road, racing fans! Seven leagues, one Golden Wheel and a kart that sounds like a blender full of bolts!'],
      ['baron', 'Greetings, Circuit. Baron Von Boost, owner of Boost Corp. Every kart today is Boost Corp Approved. Equal is fair, and fair is very profitable.'],
      ['gramps', 'Approved. Hm. Funny word. Never mind, kid. Eyes on the road.'],
      ['hopper', 'Ribbit! Nice... bucket? See you at the finish. Well, I will see you behind me.'],
    ],
    bossIntro: [['hopper', 'My home turf, one on one. Try to keep up with the hop!']],
    outro: [
      ['hopper', 'Okay, okay, you are quick! Boost Corp offered me a free kart, but the fine print says I must shout "BOOST IT!" every time I land.'],
      ['gramps', 'Fine print. Of course there is fine print.'],
      ['hopper', 'So I could race for your team, if you will have me. For a small fee. And no shouting.'],
    ],
    events: [
      {
        id: 'c1-0', type: 'race', track: 'sprout', goal: 8, laps: 1, tutorial: true, tip: 'Hold DRIFT in a bend and let go on the sparks for a boost. Parts come from the Workshop after this one.', title: 'Scrapyard Dash', reward: 100, drop: 'engine1', dropAny: true,
        after: [
          ['gramps', 'You drift like a shopping trolley. I have never been prouder.'],
          ['gramps', 'You earned your first part! Open my Workshop from the Career menu. Parts go into sockets, and the Bucket only has two. Choose wisely.'],
        ],
      },
      { id: 'c1-1', type: 'race', track: 'sprout', goal: 3, title: 'First Laps', reward: 150, drop: 'tyres1' },
      { id: 'c1-2', type: 'gems', track: 'downs', n: 12, title: 'Shiny Things', reward: 150, drop: 'turbo1' },
      { id: 'c1-3', type: 'race', track: 'coral', goal: 3, title: 'Beach Day', reward: 170, drop: 'armor1' },
      { id: 'c1-4', type: 'time', track: 'sprout', target: 118, title: 'Beat the Clock', reward: 170 },
      { id: 'c1-b', type: 'duel', track: 'downs', title: 'Hopper Hops In', reward: 400, boss: true, drop: 'driftSpring', bp: true },
    ],
  },
  {
    id: 'c2', name: 'Sun & Surf', ev: 'off', rival: 'zorp', alt: 'ember', cls: 'chill', diff: 'normal', bossDiff: 'normal',
    blurb: 'Boardwalks, blossoms and sand in everything.',
    ai: { bodies: ['buggy', 'classic'], up: 0 }, boss: { body: 'tub', up: 0 },
    clue: 'The Starbolt statue in the Boost Corp lobby says the Baron designed it alone.',
    intro: [
      ['mic', 'The Sun and Surf league! Sand, sea and a very strange visitor.'],
      ['zorp', 'Greetings, Earth racer. Zorp has come for your gems. All of them.'],
      ['gramps', 'Gems give you a little extra top speed, and I pay a few coins for every one you grab. Mud Boots are handy on all this sand.'],
    ],
    bossIntro: [['zorp', 'Zorp scanners predict a 97 percent chance of Zorp victory.']],
    outro: [
      ['zorp', 'Recalculating... Zorp would like to join your crew. Zorp accepts coins.'],
      ['zorp', 'Also. Zorp visited the Boost Corp lobby. There is a statue of the Starbolt. The plaque says "designed by Baron Von Boost". A photo behind it is cropped, but Zorp can see an elbow.'],
      ['gramps', 'That elbow is my best feature. ...Gearbox Gus, they called me. Champion, once. A long time ago.'],
    ],
    events: [
      { id: 'c2-1', type: 'race', track: 'tidal', ev: 'signature', goal: 3, title: 'Twist and Shout', reward: 220, drop: 'turbo1' },
      { id: 'c2-2', type: 'gems', track: 'blossom', n: 14, title: 'Petal Pickup', reward: 220, drop: 'armor1' },
      { id: 'c2-3', type: 'time', track: 'coral', target: 106, title: 'Sandbar Sprint', reward: 220 },
      {
        id: 'c2-4', type: 'race', track: 'dunes', ev: 'signature', goal: 3, title: 'Desert Heat', reward: 250,
        after: [
          ['mic', 'A sandstorm rolled through the canyon halfway round and our scrapyard star came out the other side with a free paint job. Sand-coloured!'],
          ['gramps', 'Wind pushes you toward the wall, kid. Lean away from it, and watch the edge: it glows when the dust gets thick.'],
        ],
      },
      { id: 'c2-b', type: 'duel', track: 'tidal', title: 'Close Encounter', reward: 550, boss: true, drop: 'gemVac', bp: true },
    ],
  },
  {
    id: 'c3', name: 'Frostbite Trials', ev: 'signature', rival: 'pip', alt: 'volt', cls: 'zoom', diff: 'normal', bossDiff: 'normal',
    blurb: 'Snow, black ice and a penguin who never brakes.',
    ai: { bodies: ['classic'], up: 0 }, boss: { body: 'classic', up: 1 },
    clue: 'Gramps and the Baron built the Starbolt together. The Baron kept the plans and pushed Gramps out.',
    intro: [
      ['mic', 'Frostbite Trials! It is minus twenty and the tyres are not happy about it.'],
      ['pip', 'Ice is my best friend. It is about to be your worst enemy!'],
      ['gramps', 'Less grip up here. Lift before the bend, drift long and do not fight the slide. Fresh Tyres or Ice Studs in the sockets help a lot.'],
      ['mic', 'And the weather is part of the show now, folks! Blizzards, avalanches, the lot. Every one comes with a warning, so keep an eye on the banner.'],
    ],
    bossIntro: [['pip', 'Glacier Gorge. Just you, me and a whole lot of nothing to hold on to.']],
    outro: [
      ['pip', 'Wheee... wait, you won? Teach me that line! Also, Boost Corp makes us all wear the same scarf. I like my own scarf.'],
      ['gramps', 'I had a partner once. We built a kart called the Starbolt. He kept the plans, and I kept my spanner. I got the better deal.'],
      ['gramps', 'Speed class goes up from here. Time to think about a proper kart.'],
    ],
    events: [
      {
        id: 'c3-1', type: 'race', track: 'frost', goal: 3, title: 'Cold Start', reward: 280, drop: 'tyres2',
        after: [
          ['mic', 'WHITEOUT on the first lap, folks! One minute it is a road, the next it is a very large snowball with a kart in it!'],
          ['gramps', 'That was the blizzard. Ice patches turn up when the wind does. Lift, steer small, and let the kart find the grip.'],
        ],
      },
      { id: 'c3-2', type: 'race', track: 'candy', goal: 3, title: 'Sugar Rush', reward: 280 },
      { id: 'c3-3', type: 'gems', track: 'frost', rev: true, n: 15, title: 'Ice Crystals', reward: 280, drop: 'turbo2' },
      { id: 'c3-4', type: 'time', track: 'glacier', target: 180, title: 'Black Ice', reward: 300 },
      { id: 'c3-b', type: 'duel', track: 'glacier', title: 'Penguin Showdown', reward: 700, boss: true, drop: 'iceStuds', bp: true },
    ],
  },
  {
    id: 'c4', name: 'Spooky Season', ev: 'signature', rival: 'ember', alt: 'zorp', cls: 'zoom', diff: 'normal', bossDiff: 'hard',
    blurb: 'Haunted lanes, falling leaves and a fox with a grudge.',
    ai: { bodies: ['classic', 'tub'], up: 1 }, boss: { body: 'comet', up: 2 },
    clue: 'Ember drove for Boost Corp until she read her contract. Rivals can change sides.',
    intro: [
      ['mic', 'Spooky Season! Ghosts in the hollow, boulders in the jungle and leaves on the racing line.'],
      ['ember', 'Oh, the rookie from the scrapyard. Cute. Boost Corp pays for my pads, my paint and my smile. Try not to get lost in the dark.'],
      ['gramps', 'Shortcuts are narrow and half hidden up here. A Scout Lamp helps you find them.'],
    ],
    bossIntro: [['ember', 'Temple Tunnel is my shortcut. Let us see if you can find it.']],
    outro: [
      ['ember', 'Fine. You are good. Like, annoyingly good. And I finally read my contract by torchlight.'],
      ['ember', '"Driver must lose to nobody, ever, or be replaced." Replaced! I am done with that. I am in, if the pay is right.'],
      ['gramps', 'Welcome to the scrapyard, fox. Next up is the factory district. Watch for oil.'],
    ],
    events: [
      { id: 'c4-1', type: 'race', track: 'hollow', goal: 3, title: 'Things That Go Bump', reward: 330 },
      { id: 'c4-2', type: 'race', track: 'maple', goal: 2, title: 'Red Leaves', reward: 350, drop: 'engine2' },
      { id: 'c4-3', type: 'gems', track: 'jungle', n: 18, title: 'Temple Treasure', reward: 330 },
      { id: 'c4-4', type: 'time', track: 'maple', target: 142, title: 'Down the Ridge', reward: 350 },
      { id: 'c4-b', type: 'duel', track: 'jungle', title: 'Fox Hunt', reward: 850, boss: true, drop: 'scoutLamp', bp: true },
    ],
  },
  {
    id: 'c5', name: 'Heavy Metal', ev: 'signature', rival: 'volt', alt: 'rexi', cls: 'zoom', diff: 'normal', bossDiff: 'hard',
    blurb: 'Oil slicks, barrels and a robot that never makes mistakes.',
    ai: { bodies: ['classic', 'comet', 'tub'], up: 1 }, boss: { body: 'comet', up: 3 },
    clue: 'The Baron offered you a golden seat. You folded the contract into a paper plane.',
    intro: [
      ['volt', 'ANALYSIS: YOUR KART IS 34 PERCENT TAPE.'],
      ['baron', 'Rookie! A word. Drive for Boost Corp: a golden kart, free parts for life, a seat on the Circuit board. All you must do is forget your mentor.'],
      ['mic', 'And the rookie folds the contract into a paper plane! It lands in the Baron\'s coffee! The crowd goes wild!'],
      ['gramps', 'You did not have to do that. ...Thank you, kid. Gearworks is oil and barrels, and the racers here are sharp.'],
    ],
    bossIntro: [['volt', 'INITIATING DUEL PROTOCOL. PROBABILITY OF YOUR VICTORY: LOW.']],
    outro: [
      ['volt', 'ERROR: DEFEAT NOT FOUND IN DATABASE. ...ADDING IT NOW.'],
      ['volt', 'SECRET FILE UNLOCKED: MAGMA MOUNTAIN BOOST PADS ARE WIRED TO HELP APPROVED KARTS ONLY. WARNING YOU. COMPASSION.EXE LOADED.'],
      ['mic', 'The rookie is still climbing! Next: the volcano.'],
    ],
    events: [
      { id: 'c5-1', type: 'race', track: 'gear', goal: 3, title: 'Grease Monkey', reward: 400 },
      { id: 'c5-2', type: 'time', track: 'neon', target: 156, title: 'Night Shift', reward: 400 },
      { id: 'c5-3', type: 'gems', track: 'gear', rev: true, n: 18, title: 'Nuts and Bolts', reward: 400 },
      { id: 'c5-4', type: 'race', track: 'neon', rev: true, goal: 2, title: 'Flipside Flyover', reward: 430, drop: 'armor2' },
      { id: 'c5-b', type: 'duel', track: 'gear', title: 'Man vs Machine', reward: 1000, boss: true, drop: 'slipSail', bp: true },
    ],
  },
  {
    id: 'c6', name: 'Trial by Fire', ev: 'signature', rival: 'rexi', alt: 'bruno', cls: 'turbo', diff: 'normal', bossDiff: 'hard',
    blurb: 'Lava, obsidian and a floating fairground. Turbo class.',
    ai: { bodies: ['classic', 'comet', 'stomper'], up: 2 }, boss: { body: 'stomper', up: 3 },
    clue: 'The Baron keeps a locked garage on the moon base. Gramps\'s first Starbolt blueprint is inside.',
    intro: [
      ['mic', 'Trial by Fire, in Turbo class! Hold on to your helmets.'],
      ['rexi', 'STOMP! Magma Mountain eats rookies for breakfast! Also the boost pads keep flickering. I just stomp. I do not ask.'],
      ['gramps', 'Rigged pads, wired to the approved karts. The Bucket has no sticker, so mind the flickering ones. A Wing Kit gets you over the worst of it.'],
    ],
    bossIntro: [['rexi', 'Top of the volcano, one on one. Last one down is a fossil!']],
    outro: [
      ['rexi', 'You did not melt? RESPECT. Stomp stomp. I did not know about the pads. I am telling the Baron what I think of that.'],
      ['gramps', 'Only one league left, kid. And it is not on this planet. The Baron\'s private garage is up there, locked tight.'],
      ['gramps', 'Behind that door sits the first Starbolt blueprint, with my name on the corner. I would bet my spanner on it.'],
    ],
    events: [
      {
        id: 'c6-1', type: 'race', track: 'magma', ev: 'wild', goal: 3, title: 'Hot Wheels', reward: 480,
        after: [
          ['mic', 'Lava is falling from the SKY, ladies and gentlemen! Glowing circles first, meteors second. Please do not stand in the circles.'],
          ['rexi', 'STOMP! I stood in a circle! It was warm! I regret nothing!'],
        ],
      },
      { id: 'c6-2', type: 'race', track: 'obsidian', goal: 2, title: 'Black Glass', reward: 500 },
      { id: 'c6-3', type: 'time', track: 'cloud', target: 157, title: 'Head in the Clouds', reward: 480, drop: 'turbo2' },
      { id: 'c6-4', type: 'gems', track: 'obsidian', rev: true, n: 20, title: 'Lava Gems', reward: 480 },
      { id: 'c6-b', type: 'duel', track: 'magma', ev: 'wild', title: 'Dino Might', reward: 1200, boss: true, drop: 'bumperPlate', bp: true },
    ],
  },
  {
    id: 'c7', name: 'To the Moon', ev: 'wild', rival: 'baron', alt: 'bruno', field: ['bruno'], joins: ['bruno'], cls: 'turbo', diff: 'hard', bossDiff: 'hard',
    blurb: 'Low gravity, the Big Bear and the Golden Wheel.',
    ai: { bodies: ['comet', 'stomper', 'classic'], up: 2 }, boss: { body: 'bolt', up: 3 },
    clue: 'The Baron raced the Golden Wheel himself, in a kart that was the same as everyone else\'s.',
    intro: [
      ['mic', 'The final league! Racing on the moon: low gravity, big air and the Big Bear himself.'],
      ['bruno', 'Five years I have held the Golden Wheel, kid. You and that junk heap will not change that.'],
      ['baron', 'Bruno, please. A gentleman steps in when it matters. I have entered the Golden Wheel Cup myself. Do try to keep up, scrapyard.'],
      ['gramps', 'Win the Golden Wheel Cup and the title is yours. No pressure. Well. A little pressure.'],
      ['mic', 'The forecast for the moon says "wild, with a chance of meteors". I asked how a forecast works up here. They said, "very carefully".'],
    ],
    bossIntro: [['baron', 'Four races. One Wheel. And a company that owns the road. Shall we?']],
    outro: [
      ['mic', 'UNBELIEVABLE! A rookie from the scrapyard has won the Golden Wheel!'],
      ['baron', 'Impossible. My kart is perfect. It is exactly the same as everyone else\'s... Oh. I see the problem.'],
      ['gramps', 'That is what approved means, Baron. Nobody is allowed to be better than the plan.'],
      ['baron', 'Take the keys to my garage, Gus. The blueprints, the first Starbolt, all of it. I should have said sorry thirty years ago.'],
      ['bruno', 'Heh. Good racing, champ. Rematch any time. And I would race for you, for the right price.'],
    ],
    epilogue: [
      ['gramps', 'The Starbolt plans are back where they belong. Race-spec parts are on my shelves now, Tier III, no questions asked.'],
      ['mic', 'But wait! A letter from the Baron: the Legends League is open. A new circuit run by racers, with harder tracks and wilder rivals!'],
      ['gramps', 'Find it on the Career hub, under the chapter map. The Bucket is parked, not retired. Polish that trophy, champ.'],
    ],
    events: [
      { id: 'c7-1', type: 'race', track: 'moon', goal: 3, title: 'One Small Step', reward: 560 },
      { id: 'c7-2', type: 'time', track: 'moon', target: 138, title: 'Moonwalk', reward: 560 },
      { id: 'c7-3', type: 'race', track: 'glacier', rev: true, goal: 3, title: 'Frozen Flip', reward: 580 },
      { id: 'c7-4', type: 'gems', track: 'cloud', ev: 'signature', n: 22, title: 'Sky High', reward: 560 },
      { id: 'c7-b', type: 'cup', tracks: ['moon', 'obsidian', 'glacier', 'neon'], title: 'Golden Wheel Cup', reward: 2500, boss: true, drop: 'rocketPill', bp: true },
    ],
  },
];

// Track events in the story (events.js). `ev` on a chapter is the default for its events, `ev` on an event
// overrides it: 'off' (calm; the prologue and chapter 1), 'signature' (the track's own events, Normal) or
// 'wild' (Wild). `evOnly: [ids]` limits an event to some of its track's events. Time events never have them.
export const EV_ASSIGN = ['off', 'signature', 'wild'];
export function evPlan(ev, ch) {
  const a = ev.ev ?? ch.ev ?? 'off';
  return { mode: ev.type === 'time' ? 'off' : a === 'wild' ? 'wild' : a === 'signature' ? 'normal' : 'off', only: Array.isArray(ev.evOnly) ? ev.evOnly : null };
}
// One seed per attempt: a retry may differ, a replay of the same attempt (and race of a cup) is the same.
export const evSeedFor = (evId, attempt, i = 0) => evSeedOf(`${evId}#${attempt}#${i}`);

// What Gramps says about each track event (a fallback covers the rest).
export const EV_HINTS = {
  blizzard: 'Ice patches come with the wind. Lift, steer small and let the kart find grip.',
  avalanche: 'Lift before the avalanche, then drift through the gap.',
  sandstorm: 'The wind shoves you at the wall. Lean into it and follow the glowing edge.',
  tide: 'Read the wave line. Ride the crest for a boost and keep off the wet sand.',
  lavaRain: 'Glowing circles mean a meteor in two seconds. Steer round them and skip the puddles.',
  eruption: 'Brace for the shake and stay off the lava river as it shifts.',
};
export const EV_HINT_DEFAULT = 'Watch the banner: every event warns you a few seconds ahead. The clever line even pays a boost.';

// The ids of the track events a career event can have (its tracks' lists, cut down by evOnly); none when they are off.
export function eventIds(ev) {
  const ch = (eventById(ev.id) || {}).chapter;
  if (!ch || evPlan(ev, ch).mode === 'off') return [];
  const only = evPlan(ev, ch).only;
  const ids = (ev.type === 'cup' ? ev.tracks : [ev.track]).flatMap((t) => trackById(t).events || []);
  return [...new Set(ids)].filter((id) => !only || only.includes(id));
}

export const TYPE_ICON = { race: '🏁', gems: '💎', time: '⏱️', duel: '⚔️', cup: '🏆', battle: '🎈' };

export { LEAGUE };

// The twist of an event (a DAILY_MODS entry) or null.
export const modOf = (ev) => (ev && ev.mod && DAILY_MODS.find((m) => m.id === ev.mod)) || null;

// Story chapters first, then the Legends League seasons (ci is the index in its own list).
export function eventById(id) {
  for (const list of [CHAPTERS, LEAGUE]) {
    for (let ci = 0; ci < list.length; ci++) {
      const ch = list[ci];
      const ei = ch.events.findIndex((e) => e.id === id);
      if (ei >= 0) return { chapter: ch, ev: ch.events[ei], ci, ei };
    }
  }
  return null;
}

// ---------------- save data ----------------
export function newCareer() {
  return {
    v: 1, coins: 0, racer: 'mochi', racers: ['mochi'], body: 'buggy', bodies: ['buggy'],
    paint: 'stock', paints: ['stock'],
    // Gramps's Workshop (workshop.js): owned parts, what is fitted, extra sockets, parts already earned
    pv: 2, upgrades: {}, parts: {}, bought: {}, sold: {}, soldFor: {}, loadouts: {}, sockets: {}, drops: {}, pnew: false,
    stars: {}, done: {}, best: {}, seen: {}, beaten: [], champion: false, earned: 0,
    // profile: XP, lifetime stats, trophies, daily streak and cosmetics
    xp: 0, stats: {}, evSeen: [], ach: {}, daily: { done: '', streak: 0, best: 0 }, freeCaps: 0, pity: 0, dayMax: '', // pity: paid prize spins since a legendary; dayMax: latest day seen (clock-back guard)
    missions: { day: '', prog: {}, done: [], streak: 0, last: '' }, // daily missions (missions.js)
    weekly: emptyWeekly(), // Weekly Cup (weekly.js)
    mastery: emptyMastery(), // racer and ride mastery (mastery.js)
    encore: emptyEncore(), // post-League goals (encore.js): reverse cups cleared and the best Gauntlet time
    lvlPaid: 1, // highest level whose rewards were paid
    // gumball machine prizes: owned ids and what you're wearing
    cos: [], hat: 'nohat', trail: 'classic', horn: 'beep',
    led: newLedger(), // per-device ledger: coins, capsules, XP, stats and parts are derived from it (sync.js)
  };
}

// Saves come from this phone's storage or from another device (sync), so
// every field is type-checked: counters become whole numbers from 0 to 1e9,
// lists keep only short strings, unknown objects are dropped. Returns null
// for something that isn't a save at all.
export const MAX_COUNT = 1e9;
const count = (v, max = MAX_COUNT) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.length <= 64;
const strList = (v) => [...new Set(v.filter(isStr))].slice(0, 1000);
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);
// Copy an object's entries through f (undefined = drop that entry).
function mapObj(o, f) {
  const out = {};
  if (isObj(o)) for (const [k, v] of Object.entries(o).slice(0, 2000)) {
    if (UNSAFE.has(k) || k.length > 64) continue;
    const w = f(v);
    if (w !== undefined) out[k] = w;
  }
  return out;
}

const DAY = /^\d{4}-\d\d-\d\d$/;
const day = (v) => (typeof v === 'string' && DAY.test(v) ? v : '');
// Daily missions: a date, up to 12 progress counters, the finished ids and the streak.
export function cleanMissions(m) {
  if (!isObj(m)) return { day: '', prog: {}, done: [], streak: 0, last: '' };
  const prog = {};
  for (const [k, v] of Object.entries(m.prog && isObj(m.prog) ? m.prog : {}).slice(0, 12)) if (!UNSAFE.has(k) && k.length <= 16 && Number.isFinite(v)) prog[k] = count(v, 1000);
  const done = Array.isArray(m.done) ? [...new Set(m.done.filter((x) => typeof x === 'string' && x.length <= 16))].slice(0, 12) : [];
  return { day: day(m.day), prog, done, streak: count(m.streak, 10000), last: day(m.last) };
}

// Weekly Cup: week keys only, so a hostile save cannot smuggle in anything else.
const WEEK = /^\d{4}-W\d\d$/;
const week = (v) => (typeof v === 'string' && WEEK.test(v) ? v : '');
const weekList = (v, n) => (Array.isArray(v) ? [...new Set(v.map(week).filter(Boolean))].sort().slice(-n) : []);
export function cleanWeekly(w) {
  if (!isObj(w)) return emptyWeekly();
  const best = count(w.best, 8);
  return { week: week(w.week), best, trophies: weekList(w.trophies, 200), streak: count(w.streak, 10000), last: week(w.last), capGiven: weekList(w.capGiven, 12) };
}

// Mastery: XP per known racer or ride id only, capped at level 10.
export function cleanMastery(m) {
  if (!isObj(m)) return emptyMastery();
  const xps = (o, ids) => Object.fromEntries(ids.filter((id) => isObj(o) && Number.isFinite(o[id]) && o[id] > 0).map((id) => [id, count(o[id], MAX_XP)]));
  return { r: xps(m.r, RACER_IDS), b: xps(m.b, BODY_IDS), capLevels: Math.floor(count(m.capLevels, 1000) / 5) * 5 };
}

// `dev`: whose device this save is on. A save from this device's storage (the default) credits any
// change not yet in its ledger to this device; a save from elsewhere (sync, backup: dev = null)
// shows only what its ledger holds, so a stale or edited copy cannot add coins.
export function cleanCareer(saved, dev = deviceId()) {
  if (!isObj(saved)) return null;
  const c = newCareer();
  // Unknown fields from newer versions: plain values, and small objects (bounded JSON).
  let extra = 0;
  for (const [k, v] of Object.entries(saved)) {
    if (k in c || k === 'sync' || UNSAFE.has(k) || k.length > 32) continue;
    if (typeof v === 'boolean' || Number.isFinite(v) || (typeof v === 'string' && v.length <= 200)) c[k] = v;
    else if (v && typeof v === 'object' && extra < 16) {
      try { const j = JSON.stringify(v); if (j.length <= 2000 && !/"(__proto__|constructor|prototype)"/.test(j)) { c[k] = JSON.parse(j); extra++; } } catch (e) { /* skip */ }
    }
  }
  for (const k of ['coins', 'xp', 'earned', 'freeCaps']) c[k] = count(saved[k]);
  // Saves from before the steeper level curve: their old level's rewards were paid.
  c.lvlPaid = saved.lvlPaid === undefined ? oldLevel(c.xp) : count(saved.lvlPaid, 10000);
  for (const k of ['racer', 'body', 'paint', 'hat', 'trail', 'horn']) if (isStr(saved[k])) c[k] = saved[k];
  for (const k of ['racers', 'bodies', 'paints', 'beaten', 'cos']) if (Array.isArray(saved[k])) c[k] = strList(saved[k]);
  c.champion = !!saved.champion;
  c.pity = count(saved.pity, 100);
  c.dayMax = typeof saved.dayMax === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.dayMax) ? saved.dayMax : '';
  // Parts (see workshop.js). Old saves (no pv) had 4 upgrade levels per kart: they become parts.
  c.parts = mapObj(saved.parts, (v) => (Number.isFinite(v) && v > 0 ? count(v, MAX_PARTS) : undefined));
  c.bought = mapObj(saved.bought, (v) => (Number.isFinite(v) && v > 0 ? count(v, MAX_PARTS) : undefined));
  c.sold = mapObj(saved.sold, (v) => (Number.isFinite(v) && v > 0 ? count(v, MAX_SOLD) : undefined)); // old saves: none
  c.soldFor = mapObj(saved.soldFor, (v) => (Number.isFinite(v) && v > 0 ? count(v) : undefined));
  c.sockets = mapObj(saved.sockets, (v) => (Number.isFinite(v) ? count(v, 1) : undefined));
  c.drops = mapObj(saved.drops, (v) => (isStr(v) && isPart(v) ? v : undefined));
  c.loadouts = mapObj(saved.loadouts, (l) => (isObj(l) ? {
    cur: Array.isArray(l.cur) ? l.cur.filter(isStr).slice(0, MAX_SOCKETS) : [],
    pre: Array.isArray(l.pre) ? l.pre.slice(0, 3).map((p) => (Array.isArray(p) ? p.filter(isStr).slice(0, MAX_SOCKETS) : [])) : [],
  } : undefined));
  c.pnew = !!saved.pnew;
  if (saved.pv !== 2 && isObj(saved.upgrades)) {
    const lv = mapObj(saved.upgrades, (u) => (isObj(u) ? mapObj(u, (v) => (Number.isFinite(v) ? count(v, 5) : undefined)) : undefined));
    migrateUpgrades(c, lv);
  }
  c.upgrades = {};
  c.pv = 2;
  // (normalizeShop runs once the ledger has rebuilt the parts; a copy's own parts field is not trusted.)
  c.stars = mapObj(saved.stars, (v) => (Number.isFinite(v) ? count(v, 3) : undefined));
  const flag = (v) => (typeof v === 'boolean' || Number.isFinite(v) || isStr(v) ? v : undefined);
  c.done = mapObj(saved.done, flag);
  // Saves from before the prologue race: it counts as done, so it never nags.
  if (saved.pv !== 2 && Object.keys(c.done).length) c.done['c1-0'] = true;
  c.seen = mapObj(saved.seen, flag);
  c.best = mapObj(saved.best, (v) => (Number.isFinite(v) && v > 0 ? v : undefined));
  // Track events seen (profile.js addEvSeen): only ids some track or arena really lists, at most MAX_EV_SEEN of them.
  const known = new Set([...TRACKS, ...ARENAS].flatMap((t) => t.events || []));
  c.evSeen = Array.isArray(saved.evSeen) ? [...new Set(saved.evSeen.filter((x) => isStr(x) && known.has(x)))].slice(0, MAX_EV_SEEN) : [];
  c.ach = mapObj(saved.ach, (v) => (v === true || (Number.isFinite(v) && v > 0) ? v : undefined));
  // Lifetime stats: counters, or lists of ids.
  c.stats = mapObj(saved.stats, (v) => (Array.isArray(v) ? v.filter((x) => isStr(x) || Number.isFinite(x)).slice(0, 1000) : Number.isFinite(v) ? count(v) : undefined));
  const d = isObj(saved.daily) ? saved.daily : {};
  c.daily = { done: isStr(d.done) ? d.done : '', streak: count(d.streak), best: count(d.best) };
  c.missions = cleanMissions(saved.missions);
  c.weekly = cleanWeekly(saved.weekly);
  c.mastery = cleanMastery(saved.mastery);
  c.encore = cleanEncore(saved.encore);
  // The ledger: a save from before it becomes one legacy entry; otherwise it is checked and the
  // visible numbers are rebuilt from it.
  if (!isObj(saved.led)) legacyLedger(c, saved.sync);
  else {
    c.led = cleanLedger(saved.led);
    harvest(c);
    if (dev) reconcile(c, dev);
  }
  applyLedger(c);
  normalizeShop(c);
  // Legend Rank rewards follow from the League stars, so a merged or imported save has exactly the ones it has earned.
  enforceLeagueRewards(c);
  grantEncoreRewards(c); // the Gauntlet hat follows from the best Gauntlet time
  // A fix-up above (a fitted part no longer owned, say) is a new version: one tick later, so two
  // devices that fixed it up differently still agree on which one wins.
  for (const [t, hk, h] of [['pt', 'ph', prefsHash(c)], ['lt', 'lh', fitHash(c)]]) if (c.led[hk] && c.led[hk] !== h) { c.led[hk] = h; c.led[t]++; }
  return c;
}

// ---------------- the ledger (format: sync.js) ----------------
// Counters that are bests, not running totals: merged by max, not in the ledger.
export const BEST_STATS = ['dodgeBest'];
const STAT_KEY = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;
const isCounter = (k, v) => typeof v === 'number' && !BEST_STATS.includes(k);
let REWARD = null; // event id -> first clear coins
const rewardOf = (id) => {
  if (!REWARD) { REWARD = new Map(); for (const list of [CHAPTERS, LEAGUE]) for (const ch of list) for (const e of ch.events) REWARD.set(e.id, e.reward || 0); }
  return REWARD.get(id);
};

// One-off rewards, paid once across all devices: they follow from the merged claim markers
// (first clears and stars, trophies, levels and mastery paid, drops, and the day/week bit sets),
// never from a device's own counters.
// `xp`: the save's XP as its ledger says (a copy's own xp field is not trusted).
export function claims(c, xp = c.xp) {
  let coins = 0, caps = 0;
  const parts = {};
  for (const [id, v] of Object.entries(c.done)) if (v && rewardOf(id) !== undefined) coins += rewardOf(id);
  for (const [id, s] of Object.entries(c.stars)) if (rewardOf(id) !== undefined) coins += Math.min(3, s) * STAR_COINS;
  for (const a of ACHIEVEMENTS) if (c.ach[a.id]) coins += a.reward || 0;
  // Level capsules (profile.js grant): every 5th level reached, also one a merge jumped past. lvlPaid
  // counts only as far as the XP backs it (old saves: the old, flatter curve).
  const lv = levelOf(xp || 0).level;
  caps += Math.floor(Math.max(Math.min(c.lvlPaid || 0, Math.max(lv, oldLevel(xp || 0))), lv) / 5);
  // Mastery capsules, as far as the mastery levels back them.
  caps += Math.floor(Math.min((c.mastery && c.mastery.capLevels) || 0, totalLevels(c.mastery || {})) / CAP_EVERY);
  for (const k of CLAIMS) caps += popcount(c.led.cl[k]);
  for (const p of Object.values(c.drops)) if (isPart(p)) parts[p] = (parts[p] || 0) + 1;
  return { coins, caps, parts };
}

// Daily, mission and Weekly capsules: the day or week they were paid becomes a bit in a claim set.
function harvest(c) {
  setBit(c.led, 'dd', dayBit(c.daily.done));
  setBit(c.led, 'md', dayBit(c.missions.last));
  for (const w of c.weekly.capGiven) setBit(c.led, 'wk', weekBit(w));
}

// What the ledger and the claims say the save holds.
// `raw` is the same before clamping (in debt, or more parts than MAX_PARTS).
function view(c) {
  const T = totals(c.led), R = claims(c, count(T.x));
  const parts = {}, sold = {}, soldFor = {}, rawParts = {};
  let debt = 0;
  for (const id of new Set([...Object.keys(T.pa), ...Object.keys(T.ps), ...Object.keys(R.parts)])) {
    if (!isPart(id)) continue; // a part from a newer version: kept in the ledger, not shown
    const raw = (T.pa[id] || 0) + (R.parts[id] || 0) - (T.ps[id] || 0);
    if (raw) rawParts[id] = raw;
    if (raw > 0) parts[id] = Math.min(MAX_PARTS, raw);
    // The same copy sold on two devices: the second sale's coins are taken back.
    else if (raw < 0) debt += -raw * Math.max(EARNED_SELL, Math.ceil((T.pv[id] || 0) / (T.ps[id] || 1)));
    if (T.ps[id]) sold[id] = Math.min(MAX_SOLD, T.ps[id]);
    if (T.pv[id]) soldFor[id] = T.pv[id];
  }
  const raw = { coins: T.e - T.s + R.coins - debt, freeCaps: T.ke - T.ku + R.caps, parts: rawParts };
  return {
    coins: count(raw.coins), freeCaps: count(raw.freeCaps), xp: count(T.x), earned: count(T.n + R.coins),
    parts, sold, soldFor, st: T.st, raw, debt,
  };
}

// Sets the visible numbers from the ledger. Where they had to be clamped, the offset is kept
// (led.off) so the next reconcile measures this device's change from what it really showed.
function applyLedger(c) {
  const v = view(c);
  for (const k of ['coins', 'freeCaps', 'xp', 'earned', 'parts', 'sold', 'soldFor']) c[k] = v[k];
  const off = {}, p = {};
  // The coin offset leaves the debt out: a drop claim that settles a copy sold twice pays the
  // coins back in the view, not as a change this device made (reconcile adds the debt back).
  if (v.coins !== v.raw.coins + v.debt) off.c = v.coins - v.raw.coins - v.debt;
  if (v.freeCaps !== v.raw.freeCaps) off.k = v.freeCaps - v.raw.freeCaps;
  for (const [id, r] of Object.entries(v.raw.parts)) if ((v.parts[id] || 0) !== r) p[id] = (v.parts[id] || 0) - r;
  if (Object.keys(p).length) off.p = p;
  c.led.off = off;
  for (const [k, x] of Object.entries(c.stats)) if (isCounter(k, x)) delete c.stats[k];
  for (const [k, x] of Object.entries(v.st)) if (!Array.isArray(c.stats[k]) && !BEST_STATS.includes(k)) c.stats[k] = x;
  return c;
}

// Short hashes of what you drive and wear, and of the fitted parts, to stamp when each last changed.
const PREFS = ['racer', 'body', 'paint', 'hat', 'trail', 'horn'];
const prefsHash = (c) => hash36(JSON.stringify(PREFS.map((k) => c[k])));
const fitHash = (c) => hash36(JSON.stringify(c.loadouts));
function hash36(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

// Credit what changed on this save since its ledger last saw it to device `dev`:
// rises go to the earned side, drops to the spent side. Then the visible numbers are rebuilt.
export function reconcile(c, dev = deviceId()) {
  if (!isObj(c.led) || !Array.isArray(c.led.gone)) c.led = cleanLedger(c.led);
  c.stats = isObj(c.stats) ? c.stats : {};
  harvest(c);
  // XP first: level capsules follow from it.
  const x0 = count(c.xp) - count(totals(c.led).x);
  if (x0 > 0) credit(c.led, dev, { x: x0 });
  // The base is what the ledger says now (with any new claims) plus the clamp offset it was shown with.
  const v = view(c), d = { st: {}, pa: {}, ps: {}, pv: {} }, off = c.led.off || {}, offP = off.p || {};
  const up = (now, base, plus, minus) => { const x = count(now) - base; if (x > 0 && plus) d[plus] = x; if (x < 0 && minus) d[minus] = -x; };
  up(c.coins, v.raw.coins + v.debt + (off.c || 0), 'e', 's');
  up(c.freeCaps, v.raw.freeCaps + (off.k || 0), 'ke', 'ku');
  up(c.earned, v.earned, 'n');
  for (const id of new Set([...Object.keys(c.parts || {}), ...Object.keys(v.raw.parts), ...Object.keys(offP)])) {
    if (!isPart(id)) continue;
    const x = count((c.parts || {})[id], MAX_PARTS) - ((v.raw.parts[id] || 0) + (offP[id] || 0));
    if (x > 0) d.pa[id] = x; else if (x < 0) d.ps[id] = -x;
  }
  for (const [id, n] of Object.entries(c.soldFor || {})) if (isPart(id) && count(n) > (v.soldFor[id] || 0)) d.pv[id] = count(n) - (v.soldFor[id] || 0);
  for (const [k, n] of Object.entries(c.stats)) if (isCounter(k, n) && STAT_KEY.test(k) && count(n) > (v.st[k] || 0)) d.st[k] = count(n) - (v.st[k] || 0);
  credit(c.led, dev, d);
  // First stamp (new or old save): no claim to be recent, so a fresh device never overrides your choices.
  for (const [t, hk, h] of [['pt', 'ph', prefsHash(c)], ['lt', 'lh', fitHash(c)]]) {
    if (!c.led[hk]) { c.led[hk] = h; c.led[t] = count(c.xp); } else if (h !== c.led[hk]) { c.led[hk] = h; c.led[t] = Math.max(Date.now(), c.led[t] + 1); }
  }
  return applyLedger(c);
}

// A save from before the ledger: its totals become one entry of a synthetic device named after its
// lineage (its old sync id), the claims it already holds are left out, and nothing is lost or added.
// Copies of the same old save (an old backup, the other synced device) share the id and are taken
// whole by ledger.js pickLegacy, so merging them again can never refund spending.
function legacyLedger(c, sync) {
  c.led = newLedger();
  harvest(c);
  const R = claims(c), st = {}, pa = {}, ps = {};
  const n = Math.max(0, c.earned - R.coins), X = c.coins - R.coins, e = Math.max(0, n, X), Y = c.freeCaps - R.caps;
  for (const [k, x] of Object.entries(c.stats)) if (isCounter(k, x) && STAT_KEY.test(k)) st[k] = x;
  for (const id of new Set([...Object.keys(c.parts), ...Object.keys(c.sold), ...Object.keys(R.parts)])) {
    if (!isPart(id)) continue;
    const net = (c.parts[id] || 0) - (R.parts[id] || 0), sd = c.sold[id] || 0;
    pa[id] = Math.max(0, net + sd);
    ps[id] = pa[id] - net;
  }
  const id = 'L' + (isObj(sync) && typeof sync.id === 'string' && /^[A-Za-z0-9]{1,12}$/.test(sync.id) ? sync.id : '');
  c.led.d[id] = { e, s: e - X, n, ke: Math.max(0, Y), ku: Math.max(0, -Y), x: c.xp, st, pa, ps };
  c.led = cleanLedger(c.led);
  harvest(c);
  c.led.ph = prefsHash(c); c.led.lh = fitHash(c);
  c.led.pt = c.led.lt = count(c.xp);
}

export function loadCareer() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const c = cleanCareer(JSON.parse(raw));
      if (!c) return null;
      if (!BODIES[c.body]) c.body = 'buggy';
      if (!c.bodies.includes(c.body)) c.bodies.push(c.body);
      if (!c.racers.includes(c.racer)) c.racer = c.racers[0] || 'mochi';
      return c;
    }
  } catch (e) { /* private mode or corrupt save: start fresh */ }
  return null;
}

// Brings the ledger up to date with this device's changes, then writes (ledger.js store: old
// ghosts make room, a failed write shows a toast). Returns true when saved.
export function saveCareer(c) {
  try { reconcile(c); } catch (e) { /* never lose a save over the ledger */ }
  return store(KEY, JSON.stringify(c), 'career');
}

export function resetCareer() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}

// ---------------- progress ----------------
export const eventStars = (c, id) => c.stars[id] || 0;
export const chapterStars = (c, ch) => ch.events.reduce((a, e) => a + eventStars(c, e.id), 0);
export const totalStars = (c) => CHAPTERS.reduce((a, ch) => a + chapterStars(c, ch), 0);
export const MAX_STARS = CHAPTERS.reduce((a, ch) => a + ch.events.length * 3, 0);

// `list` is CHAPTERS (the story) or LEAGUE (opens with the Golden Wheel).
export function chapterUnlocked(c, ci, list = CHAPTERS) {
  if (list === LEAGUE && !c.champion) return false;
  return ci === 0 || !!c.done[list[ci - 1].events.find((e) => e.boss).id];
}

// The boss event opens once three of the chapter's other events are cleared.
export const BOSS_NEEDS = 3;
export function eventUnlocked(c, ci, ei, list = CHAPTERS) {
  if (!chapterUnlocked(c, ci, list)) return false;
  const ch = list[ci];
  const ev = ch.events[ei];
  if (!ev.boss) return true;
  return ch.events.filter((e) => !e.boss && c.done[e.id]).length >= BOSS_NEEDS;
}

// The chapter to show first: the newest unlocked one that is not finished.
export function currentChapter(c, list = CHAPTERS) {
  let ci = 0;
  while (ci + 1 < list.length && chapterUnlocked(c, ci + 1, list)) ci++;
  return ci;
}

// Story so far: how many chapters are finished and the clues they gave.
export const chaptersDone = (c, list = CHAPTERS) => list.filter((ch) => c.done[ch.events.find((e) => e.boss).id]).length;
export const storyClues = (c, list = CHAPTERS) => list.filter((ch) => c.done[ch.events.find((e) => e.boss).id]).map((ch) => ch.clue);

export function rivalFor(c, chapter) {
  return chapter.rival === c.racer ? chapter.alt : chapter.rival;
}

// ---------------- karts ----------------
// What a vehicle runs with: the parts fitted in its sockets.
export function playerLoadout(c) {
  return { body: c.body, upgrades: kitOf(c, c.body), paint: paintById(c.paint).color };
}

export function playerStats(c, racer = c.racer, body = c.body) {
  return kartStats(charById(racer), body, kitOf(c, body));
}

// Loadouts for the computer racers of a chapter, keyed by racer id. They run
// old-school flat boosts (the `up` level) instead of sockets and parts.
export function aiLoadouts(chapter, ids, rival) {
  const out = {};
  ids.forEach((id, i) => {
    if (id === rival) out[id] = { body: chapter.boss.body, upgrades: { flat: chapter.boss.up } };
    else out[id] = { body: chapter.ai.bodies[i % chapter.ai.bodies.length], upgrades: { flat: chapter.ai.up } };
  });
  return out;
}

// ---------------- event hints ----------------
// What a track is like, from its definition: shown on the event card with a
// tip from Gramps about which parts suit it.
export function trackTraits(id) {
  const t = trackById(id);
  const out = [];
  const patches = new Set((t.patches || []).map((p) => p.type));
  const scs = t.shortcuts || [];
  const surf = new Set(scs.map((s) => s.surface));
  const rampsOf = (list) => list.flatMap((s) => s.ramps || []);
  const add = (key, icon, label) => out.push({ key, icon, label });
  if ((t.grip ?? 1) < 0.8 || patches.has('ice') || surf.has('ice')) add('ice', '❄️', 'Ice and snow');
  if (patches.has('mud')) add('mud', '🟤', 'Mud');
  if (patches.has('sand') || surf.has('offroad')) add('sand', '🏖️', 'Sand');
  if (patches.has('oil')) add('oil', '🛢️', 'Oil');
  if ((t.ramps || []).some((r) => r.glide) || rampsOf(scs).some((r) => r.glide)) add('glide', '🪂', 'Glide ramps');
  else if ((t.ramps || []).length || scs.some((s) => (s.voids || []).length)) add('jumps', '🦘', 'Jumps');
  if ((t.gravity ?? 1) < 1) add('lowg', '🌙', 'Low gravity');
  if (scs.length) add('shortcuts', '🧭', `${scs.length} shortcut${scs.length > 1 ? 's' : ''}`);
  if (scs.some((s) => (s.width || 10) <= 9)) add('narrow', '↔️', 'Narrow shortcuts');
  return out;
}

const TIPS = {
  ice: 'Ice Studs keep you on the road, and Tyres bite harder than any engine.',
  mud: 'Mud Boots shrug off the sticky patches.',
  sand: 'Mud Boots and a Scout Lamp make the sandy shortcuts worth it.',
  oil: 'Mud Boots also shrug off oil slicks.',
  glide: 'A Wing Kit stretches every glide and lands with a boost.',
  lowg: 'A Wing Kit makes the long floaty jumps even better.',
  shortcuts: 'A Scout Lamp lights up the shortcut entrances.',
  narrow: 'Light, grippy builds fit the narrow shortcuts best.',
};
export function grampsTip(ev) {
  if (ev.tip) return ev.tip;
  const traits = new Set(trackTraits(ev.type === 'cup' ? ev.tracks[0] : ev.track).map((t) => t.key));
  const tips = [];
  if (ev.type === 'gems') tips.push('Gem Vac sucks gems in from further away, and Scout Lamp doubles the ones in shortcuts.');
  else if (ev.type === 'time') tips.push('Drift Spring and Rocket Pill shave seconds off a solo lap.');
  else if (ev.type === 'duel') tips.push('Bumper Plate wins shoving matches, and a Turbo Coil wins the sprint.');
  else if (ev.type === 'cup') tips.push('Four tracks, four builds. Swap parts between races in the Workshop.');
  else if (ev.type === 'battle') tips.push('Bumper Plate wins the shoving, Armour keeps your balloons, and a Comeback Spring never hurts.');
  for (const k of ['ice', 'mud', 'sand', 'oil', 'glide', 'lowg', 'shortcuts', 'narrow']) if (traits.has(k) && tips.length < 2) tips.push(TIPS[k]);
  if (!tips.length) tips.push('Engine for the straights, Tyres for the bends. Try both.');
  const evs = eventIds(ev);
  if (evs.length) tips.push(evs.slice(0, 2).map((id) => EV_HINTS[id] || EV_HINT_DEFAULT).filter((h, i, a) => a.indexOf(h) === i).join(' '));
  return tips.join(' ');
}

// ---------------- parts earned from events ----------------
// A 3-star clear drops the event's part once; boss Blueprints and the
// prologue part come with the first clear.
function earnDrop(c, ev, pass, stars) {
  if (!pass || !ev.drop || !isPart(ev.drop) || c.drops[ev.id]) return null;
  if (!(ev.bp || ev.dropAny) && stars < 3) return null;
  if (!grantPart(c, ev.drop)) return null;
  c.drops[ev.id] = ev.drop;
  return { id: ev.drop, part: partById(ev.drop), blueprint: !!ev.bp };
}

// ---------------- text ----------------
export function trackLabel(id, rev) {
  const t = trackById(id);
  return t.name + (rev ? ' (reverse)' : '');
}

export function goalLabel(ev, c) {
  switch (ev.type) {
    case 'race': return ev.goal === 1 ? 'Win the race' : ev.goal >= 8 ? 'Finish the race' : `Finish in the top ${ev.goal}`;
    case 'gems': return `Grab ${ev.n} gems and finish`;
    case 'time': return ev.gold ? `Gold medal time: under ${fmtTime(ev.target)}` : `Finish under ${fmtTime(ev.target)}`;
    case 'duel': {
      const ch = eventById(ev.id).chapter;
      return `Beat ${charById(c ? rivalFor(c, ch) : ch.rival).name} one on one`;
    }
    case 'cup': return 'Win the cup overall';
    case 'battle': return ev.goal === 1 ? 'Win the Balloon Battle' : `Balloon Battle: finish in the top ${ev.goal}`;
  }
  return '';
}

const TM = [0.96, 0.92]; // star multipliers of a time event's target
export function starHints(ev) {
  switch (ev.type) {
    case 'race': return ev.goal > 2 ? [goalLabel(ev), 'Top 2', 'Win'] : [goalLabel(ev), 'Win', 'Win by 3 s'];
    case 'gems': return [`${ev.n} gems and finish`, `${ev.n} gems, top 3`, `${ev.n + 6} gems, win`];
    case 'time': return [`Under ${fmtTime(ev.target)}`, `Under ${fmtTime(ev.target * (ev.tm || TM)[0])}`, `Under ${fmtTime(ev.target * (ev.tm || TM)[1])}`];
    case 'duel': return ['Win', 'Win by 2 s', 'Win by 5 s'];
    case 'cup': return ['Win the cup', 'Win 2 races', 'Win 3 races'];
    case 'battle': return [ev.goal === 1 ? 'Win' : `Top ${ev.goal}`, 'Win', 'Win with 3 balloons left'];
  }
  return [];
}

// Live HUD line for the event goal.
export function hudGoal(ev, race) {
  const p = race.player;
  if (!p) return '';
  const mod = modOf(ev);
  const twist = mod ? ` · ${mod.icon} ${mod.name}` : '';
  if (ev.type === 'gems') return `💎 ${Math.min(p.gemsGot || 0, 99)} / ${ev.n}${twist}`;
  if (ev.type === 'time') return `Target ${fmtTime(ev.target)}`;
  if (ev.type === 'race') return (ev.goal === 1 ? 'Goal: win' : ev.goal >= 8 ? 'Goal: finish' : `Goal: top ${ev.goal}`) + twist;
  if (ev.type === 'cup') return twist.slice(3);
  if (ev.type === 'battle') return `Battle: top ${ev.goal} 🎈${Math.max(0, p.balloons || 0)}${twist}`;
  if (ev.type === 'duel') return `Duel: beat ${race.karts.find((k) => !k.isPlayer)?.ch.name || 'your rival'}`;
  return '';
}

// ---------------- scoring ----------------
// res: { place, gems, time, margin, finished, wins, count }
export function scoreEvent(ev, res, mult) {
  let pass = false, stars = 0;
  switch (ev.type) {
    case 'race':
      pass = res.place <= ev.goal;
      // Top 3 events: top 2, then a win. Top 2 events: a win, then a win by 3 s.
      stars = pass ? 1 + (res.place <= (ev.goal > 2 ? 2 : 1) ? 1 : 0) + (res.place === 1 && (ev.goal > 2 || res.margin >= 3) ? 1 : 0) : 0;
      break;
    case 'gems':
      pass = res.finished && res.gems >= ev.n;
      stars = pass ? 1 + (res.place <= 3 ? 1 : 0) + (res.place === 1 && res.gems >= ev.n + 6 ? 1 : 0) : 0;
      break;
    case 'time':
      pass = res.time <= ev.target;
      stars = pass ? 1 + (res.time <= ev.target * (ev.tm || TM)[0] ? 1 : 0) + (res.time <= ev.target * (ev.tm || TM)[1] ? 1 : 0) : 0;
      break;
    case 'battle':
      pass = res.place <= ev.goal;
      stars = pass ? 1 + (res.place === 1 ? 1 : 0) + (res.place === 1 && res.balloons >= 3 ? 1 : 0) : 0;
      break;
    case 'duel':
      pass = res.place === 1;
      stars = pass ? 1 + (res.margin >= 2 ? 1 : 0) + (res.margin >= 5 ? 1 : 0) : 0;
      break;
    case 'cup':
      pass = res.place === 1;
      stars = pass ? 1 + (res.wins >= 2 ? 1 : 0) + (res.wins >= 3 ? 1 : 0) : 0;
      break;
  }
  stars = Math.min(3, stars);
  let placeCoins = 0;
  if (ev.type === 'time') placeCoins = pass ? 100 : 30;
  else if (ev.type === 'duel') placeCoins = res.place === 1 ? 150 : 60;
  else if (ev.type === 'cup') placeCoins = PLACE_COINS[res.place - 1] * 3 || 60;
  else placeCoins = PLACE_COINS[res.place - 1] || 20;
  return {
    pass, stars,
    placeCoins: Math.round(placeCoins * mult),
    gemCoins: ev.type === 'time' ? 0 : (res.gems || 0) * GEM_COINS,
  };
}

export const chapterMult = (ci) => 1 + ci * 0.3;

// Apply a result to the save. Returns what changed, for the results screen.
export function applyResult(c, evId, res) {
  const { ev, ci, chapter } = eventById(evId);
  const sc = scoreEvent(ev, res, chapter.mult || chapterMult(ci));
  const rank0 = chapter.league ? legendRank(c) : 0;
  const prevStars = eventStars(c, evId);
  const firstClear = sc.pass && !c.done[evId];
  const newStars = Math.max(0, sc.stars - prevStars);
  const lines = [[`${ev.type === 'time' ? (sc.pass ? 'Beat the target' : 'Time trial') : ev.type === 'cup' ? `Cup: ${res.place}${ordinalSuffix(res.place)}` : `${res.place}${ordinalSuffix(res.place)} place`}`, sc.placeCoins]];
  if (sc.gemCoins) lines.push([`${res.gems} gems`, sc.gemCoins]);
  if (firstClear) lines.push(['First clear bonus', ev.reward]);
  if (newStars) lines.push([`${newStars} new star${newStars > 1 ? 's' : ''}`, newStars * STAR_COINS]);
  const coins = lines.reduce((a, l) => a + l[1], 0);
  c.coins += coins;
  c.earned = (c.earned || 0) + coins;
  if (sc.pass) c.done[evId] = true;
  c.stars[evId] = Math.max(prevStars, sc.stars);
  if (ev.type === 'time' && (!c.best[evId] || res.time < c.best[evId])) c.best[evId] = res.time;
  let unlocked = null, chapterDone = false, blueprint = false;
  if (firstClear && ev.boss) {
    chapterDone = true;
    // The rivals who join the team: the beaten rival (and the alternate, if you drive the rival).
    const joiners = chapter.joins || [chapter.rival, rivalFor(c, chapter)];
    for (const j of joiners) if (!c.beaten.includes(j)) c.beaten.push(j);
    unlocked = joiners[0];
    if (!chapter.league && ci === CHAPTERS.length - 1) { c.champion = true; blueprint = true; }
  }
  const drop = earnDrop(c, ev, sc.pass, c.stars[evId]);
  // Scenes to play on the hub: this event's, the chapter's outro and the epilogue.
  const stories = [];
  if (firstClear && ev.after) stories.push({ key: `${evId}-after`, lines: ev.after, title: ev.title });
  if (chapterDone) {
    stories.push({ key: `${chapter.id}-outro`, lines: chapter.outro, title: chapter.name });
    if (chapter.epilogue) stories.push({ key: `${chapter.id}-epilogue`, lines: chapter.epilogue, title: 'Epilogue' });
  }
  // Legend Rank: rewards of any rank reached by these stars, given once.
  let rank = null;
  if (chapter.league) {
    const to = legendRank(c), got = grantLeagueRewards(c, to);
    rank = { from: rank0, to, cos: got.cos, paints: got.paints, up: to > rank0 };
  }
  saveCareer(c);
  return { ...sc, coins, lines, firstClear, newStars, prevStars, unlocked, chapterDone, drop, blueprint, stories, ev, chapter, ci, rank };
}

function ordinalSuffix(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

// Racers you can hire: beaten rivals (Mochi is always on the team), and the
// newer racers once you reach their player level.
export const racerAvailable = (c, id) => id === 'mochi' || c.beaten.includes(id) || (!!charById(id).lvl && levelOf(c.xp || 0).level >= charById(id).lvl);

export const ALL_RACERS = CHARACTERS.map((ch) => ch.id);
