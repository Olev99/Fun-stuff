const KEY = 'zoomies.settings.v1';
const REC = 'zoomies.records.v1';

import { isTouch, isDesktop } from './platform.js';
import { store } from './ledger.js';
import { cleanRules, DEFAULT_RULES } from './custom.js';

export const DEFAULTS = {
  // Phones: tilt | touch. Computers: keys (keyboard or gamepad) | wheel (a phone as a wheel).
  steering: isTouch ? 'tilt' : 'keys',
  tiltSens: 0.5,
  invertTilt: false,
  quality: 'auto',
  vehicle: 'classic', // quick races, Grand Prix, time trials and online: classic kart or bike
  music: true,
  musicVol: 0.7,
  sfx: true,
  sfxVol: 1,
  showFps: false,
  speedClass: 'zoom',
  difficulty: 'normal',
  char: 'mochi',
  track: 'sprout',
  reverse: false,
  name: '', // multiplayer nickname
  tags: 'all', // name tags over karts: all | friends | off
  assist: 'light', // steering assist: off | light | strong (new saves start on Light)
  shake: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'normal', // screen shake: off | low | normal
  rules: { ...DEFAULT_RULES }, // Quick Race custom rules (custom.js)
  trackEvents: 'normal', // track events in quick races, cups and battles: off | normal | wild
  attackWarn: 'full', // incoming-attack marker and beep: full | visual | off
  evWarn: 'full', // track event warnings: full (announcer line, 4-5 s) | short (3 s)
  workshopParts: true, // Workshop parts count in quick races, cups, battles and online (not in time trials or the daily and weekly)
  textSize: 'normal', // normal | large (scales HUD and menu text)
  leftHanded: false, // swap the touch controls' sides
  tiltZero: 0, // tilt angle that counts as level (set in the intro's tilt step)
};

// How much camera shake, FOV kick and hit-stop each Screen shake setting allows.
export const SHAKE = { off: 0, low: 0.45, normal: 1 };

// A brand-new player has never saved settings (main.js also checks the career save).
export function hasSettings() {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch (e) {
    return false;
  }
}

export function loadSettings() {
  let s = {};
  try {
    s = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch (e) {
    s = {};
  }
  const out = { ...DEFAULTS, ...s };
  // Touch steering makes no sense without a touch screen, and vice versa.
  if (isDesktop && (out.steering === 'tilt' || out.steering === 'touch')) out.steering = 'keys';
  if (!isDesktop && (out.steering === 'keys' || out.steering === 'wheel')) out.steering = 'tilt';
  if (!['normal', 'large'].includes(out.textSize)) out.textSize = 'normal';
  out.leftHanded = out.leftHanded === true;
  out.rules = cleanRules(out.rules);
  return out;
}

// Text size lives on <html> so the CSS variable reaches every screen.
export function applyTextSize(s) {
  document.documentElement.dataset.ts = s.textSize === 'large' ? 'large' : 'normal';
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch (e) {
    /* storage unavailable: settings last for this session only */
  }
}

export function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(REC) || '{}') || {};
  } catch (e) {
    return {};
  }
}

// Returns true when saved (a failed write shows a toast, see ledger.js store).
export function saveRecords(r) {
  return store(REC, JSON.stringify(r), 'records');
}

// Render quality presets, tuned for iPhone 15 Pro and newer (A17 Pro GPU and
// up). Every preset scales its render resolution with frame time between
// minPR and maxPR to hold 60 fps.
export const QUALITY = {
  // Macs and other computers (Apple M-series and up): Auto picks this one.
  // 4096 shadows over a wider area, denser scenery, grass and weather, sun
  // shafts, crisper far karts and up to full Retina resolution.
  max: {
    name: 'max', shadows: 4096, shadowRadius: 2.6, shadowRange: 84, treeShadows: true, density: 1.45, msaa: 4, bloom: true, weather: 1.6, grass: 2.2,
    minPR: 1, maxPR: 2, startPR: 1.5, shafts: 1, lodDist: 2.2,
  },
  high: { name: 'high', shadows: 2048, shadowRadius: 2.2, treeShadows: true, density: 1.15, msaa: 4, bloom: true, weather: 1, grass: 1, minPR: 1.8, maxPR: 3, startPR: 2.5 },
  // Phone Auto: MSAA 2 and at most 2.0x keep the render targets under 50 MB on an 852x393 screen (MSAA 4 at 2.4x was about 155 MB).
  auto: { name: 'auto', shadows: 2048, shadowRadius: 2.2, treeShadows: true, density: 1, msaa: 2, bloom: true, weather: 1, grass: 1, minPR: 1.35, maxPR: 2, startPR: 2 },
  low: { name: 'low', shadows: 1024, shadowRadius: 1.6, treeShadows: false, density: 0.7, msaa: 2, bloom: false, weather: 0.5, grass: 0.4, minPR: 1.2, maxPR: 1.6, startPR: 1.4 },
};
