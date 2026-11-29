import * as THREE from 'three';
import { loadSettings, saveSettings, applyTextSize, loadRecords, saveRecords, QUALITY, hasSettings } from './settings.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { UI } from './ui.js';
import { CareerUI } from './careerui.js';
import { GumballUI } from './gumballui.js';
import { WheelHost, WheelPad } from './wheel.js';
import { Sync } from './sync.js';
import { Pwa } from './pwa.js';
import { SafeUI } from './safeui.js';
import { cleanNick } from './nametags.js';
import { lookOf, cleanLook } from './cosmetics.js';
import { BODIES, bodyLocked } from './karts.js';
import { levelOf, awardRace, grant, checkAchievements, addStat, addToSet, dailyFor, completeDaily, evSeedOf } from './profile.js';
import { weeklyFor, weeklyFinish, weekNum } from './weekly.js';
import { medalAward, medalTier, nextMedal, medalTimes, MEDALS } from './medals.js';
import { encodeChallenge, challengeUrl, decodeChallenge, hasChallenge, challengeText } from './ghostlink.js';
import { loadGhost } from './ghost.js';
import { saveCup, loadCup, clearCup } from './cupsave.js';
import { Showroom } from './showroom.js';
import { Coach } from './coach.js';
import { Race } from './race.js';
import { CHARACTERS, charById, charLocked } from './characters.js';
import { TRACKS, CUPS, trackById } from './tracks.js';
import { ARENAS, arenaById } from './arenas.js';
import { BATTLE_FIELD } from './battle.js';
import { EV_MODES, EV_SEED_MAX } from './events.js';
import { setMaxAniso } from './textures.js';
import { clamp, fmtTime, ordinal } from './util.js';
import { NetSession } from './net.js';
import { PostFX } from './post.js';
import { installHeightFog } from './env.js';
import {
  loadCareer, saveCareer, newCareer, resetCareer as clearCareer, eventById, modOf, rivalFor, playerLoadout, paintById, aiLoadouts, applyResult, evPlan, evSeedFor,
} from './career.js';
import { kitOf } from './workshop.js';
import { moveFocus, nudge } from './padnav.js';
import { cleanRules, lapsXp } from './custom.js';
import { Party } from './party.js';
import { Friends } from './friends.js';
import { EncoreUI } from './encoreui.js';
import { SeasonUI } from './seasonui.js';
import { seasonAward } from './seasons.js';

const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

// Can this browser render into half-float targets (needed for HDR bloom)?
const HDR = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ok = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return ok;
  } catch (e) {
    return false;
  }
})();
import { isTouch, isDesktop, isMac, platformName } from './platform.js';

const VERSION = (document.querySelector('meta[name="zoomies-version"]') || {}).content || 'dev';
const $ = (id) => document.getElementById(id);

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class App {
  constructor() {
    // Same game everywhere; computers get keyboard hints, a scaled UI and Max graphics.
    document.documentElement.classList.add(isDesktop ? 'desktop' : 'touch');
    if (isMac) document.documentElement.classList.add('mac');
    this.uiZoom = 1;
    this.settings = loadSettings();
    applyTextSize(this.settings);
    this.records = loadRecords();
    // One save for career progress, the wallet, XP, stats and achievements.
    const saved = loadCareer();
    this.career = saved || newCareer();
    // Brand-new players get the first-run intro and the lessons; everyone else
    // is marked as having seen them, once.
    if (this.settings.introDone === undefined) {
      const fresh = !saved && !hasSettings();
      this.settings.introDone = !fresh;
      this.settings.lessonsDone = !fresh;
      saveSettings(this.settings);
    }
    this.careerRun = null;
    this.pendingStories = []; // story scenes the hub plays next (career.js applyResult)
    this.canvas = $('gl');
    installHeightFog();
    const r = (this.renderer = new THREE.WebGLRenderer({
      // With HDR post-processing the scene is drawn (with MSAA) into an
      // offscreen target, so the screen buffer needs no AA and no depth.
      canvas: this.canvas, antialias: !HDR, depth: !HDR, powerPreference: 'high-performance', stencil: false,
    }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    // Only used if half-float render targets are missing and we draw straight
    // to the screen; the post pipeline does its own tone mapping.
    r.toneMapping = THREE.NeutralToneMapping;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.post = new PostFX(r);
    setMaxAniso(r.capabilities.getMaxAnisotropy());
    this.applyQuality(true);

    this.audio = new Audio();
    this.audio.musicOn = this.settings.music;
    this.audio.musicVol = this.settings.musicVol ?? 0.7;
    this.audio.sfxOn = this.settings.sfx;
    this.audio.sfxVol = this.settings.sfxVol ?? 1;
    this.input = new Input(this.settings);
    this.input.bindTouch($('controls'));
    this.hud = new HUD(this);
    this.ui = new UI(this);
    this.careerUI = new CareerUI(this, this.ui);
    this.party = new Party(this);
    this.friends = new Friends(this);
    this.encoreUI = new EncoreUI(this);
    this.seasonUI = new SeasonUI(this);
    this.gumballUI = new GumballUI(this);
    this.coach = new Coach(this);
    // A phone can be the steering wheel for a computer (see wheel.js).
    this.wheelHost = new WheelHost(this);
    this.wheelPad = new WheelPad(this);
    this.input.wheel = this.wheelHost;
    this.sync = new Sync(this);
    this.safeUI = new SafeUI(this, VERSION);
    this.pwa = new Pwa(this, VERSION);
    this.showroom = new Showroom(this);
    this.portraits = this.showroom.portraits(r, 112);
    // Portraits are drawn when first shown; after startup the rest follow one at a time, so the first racer picker opens fast too.
    const todo = Object.keys(this.portraits), warm = () => { const id = todo.shift(); if (!id) return; if (!this.race || this.race.mode === 'demo') void this.portraits[id]; else todo.push(id); setTimeout(warm, 250); };
    setTimeout(warm, 4000);
    $('fps').hidden = !this.settings.showFps;

    this.race = null;
    this.view = null;
    this.paused = false;
    this.gp = null;
    this.ft = 1 / 60;
    this.drTimer = 0;
    this.goodTime = 0;
    this.blockRaise = 0;
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.hitStopT = 0; // big-hit slowdown left (single player only)
    this.hitStopCool = 0;

    this.resize();
    addEventListener('resize', () => this.resize());
    if (window.visualViewport) visualViewport.addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    document.addEventListener('visibilitychange', () => this.onVisibility());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    // iOS only applies :active styles when a touch listener exists.
    document.addEventListener('touchstart', () => {}, { passive: true });
    // Any tap unlocks (or, after a phone call or app switch, revives) audio.
    const kick = () => { if (!this.paused && !this.audio.ready) this.audio.unlock(); };
    addEventListener('pointerdown', () => document.body.classList.remove('padnav'), true);
    for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(ev, kick, { capture: true, passive: true });
    document.addEventListener('dblclick', (e) => e.preventDefault());
    addEventListener('keydown', (e) => this.onKey(e));
    $('podium-ui').addEventListener('click', () => { if (this.race) this.race.endPodium(); });
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
    // Errors outside the frame loop: remembered for the error screen; uncaught ones count
    // towards it (a refused promise is usually a browser saying no, so it does not).
    addEventListener('error', (e) => this.onCrash(e.error || e.message));
    addEventListener('unhandledrejection', (e) => this.onCrash(e.reason, false));
    this.canvas.addEventListener('webglcontextrestored', () => location.reload());

    this.toTitle();
    this._checkVersion();
    this.checkChallenge();
    this.checkInvite();
    // Opened from the QR code on a computer: become its steering wheel.
    if (this.wheelPad.wanted) this.wheelPad.open();
    else if (this.sync.wanted) this.sync.open('title');
    this.loop = this.loop.bind(this);
    this.last = performance.now();
    requestAnimationFrame(this.loop);
    setTimeout(() => {
      const l = $('loading');
      l.style.opacity = 0;
      setTimeout(() => l.remove(), 450);
    }, 60);
  }

  // After an update, a browser may still hold the previous page. If a newer
  // version is live, reload once (between races) so everything matches.
  _checkVersion() {
    if (VERSION === 'dev' || !/^https?:$/.test(location.protocol)) return;
    fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j || !j.v || j.v === VERSION) return;
        let tried = null;
        try { tried = sessionStorage.getItem('zoomies.reloadFor'); } catch (e) { /* storage blocked */ }
        if (tried === j.v) return;
        try { sessionStorage.setItem('zoomies.reloadFor', j.v); } catch (e) { /* ignore */ }
        this.pendingReload = true;
        if (!this.race || this.race.mode === 'demo') location.reload();
      })
      .catch(() => {});
  }

  get versionInfo() {
    const steer = { keys: 'keyboard or controller', wheel: 'phone wheel', tilt: 'tilt', touch: 'touch' }[this.settings.steering] || this.settings.steering;
    return `Version ${VERSION} · ${platformName} · ${this.wheelHost && this.wheelHost.live ? 'phone wheel' : steer} · ${this.quality.name} graphics`;
  }

  // Keyboard for menus: Enter picks the highlighted (hot) button, Esc goes
  // back or pauses, P pauses.
  onKey(e) {
    if (e.repeat || e.target.tagName === 'INPUT') return;
    if (!$('podium-ui').hidden && ['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) {
      if (this.race) this.race.endPodium();
      return;
    }
    if (this.photo) { if (e.code === 'Escape' || e.code === 'KeyP') this.photoDone(); return; }
    const inRace = this.race && this.race.mode !== 'demo';
    const scr = document.querySelector('#ui > .screen:not([hidden])');
    if (inRace && (e.code === 'KeyP' || e.code === 'Escape') && (!scr || scr.id === 'scr-pause')) {
      if (this.paused || this.menuOpen) this.resume();
      else this.pause();
      return;
    }
    if (!scr) return;
    const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    if (ARROWS[e.code] && e.target.tagName !== 'SELECT' && e.target.tagName !== 'TEXTAREA') {
      if (e.preventDefault) e.preventDefault();
      if (!nudge(document.activeElement, ARROWS[e.code])) moveFocus(scr, ARROWS[e.code]);
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      const f = document.activeElement;
      // After arrow or d-pad navigation, Enter and A press the focused control; otherwise the screen's main button.
      const b = document.body.classList.contains('padnav') && f && scr.contains(f) && f.matches('button, a[href], input[type=checkbox]') ? f : scr.querySelector('.btn.hot:not([hidden]):not(:disabled)');
      if (b) { e.preventDefault(); b.click(); }
    } else if (e.code === 'Escape') {
      const b = scr.querySelector('[data-go="back"]:not([hidden]), [data-go="close"]:not([hidden]), [data-go="menu"]:not([hidden])');
      if (b) { e.preventDefault(); b.click(); }
    }
  }

  // ---------------- setup ----------------
  applyQuality(initial = false) {
    // Auto means Max on a Mac or other computer.
    const q = this.settings.quality === 'auto' && isDesktop ? 'max' : this.settings.quality;
    this.quality = QUALITY[q] || QUALITY.auto;
    const dpr = window.devicePixelRatio || 1;
    this.maxPR = Math.min(dpr, this.quality.maxPR);
    this.minPR = Math.min(dpr, this.quality.minPR);
    this.pr = Math.min(dpr, this.quality.startPR);
    this.renderer.shadowMap.enabled = !!this.quality.shadows;
    this.post.configure({ samples: this.quality.msaa, bloom: this.quality.bloom, shafts: this.quality.shafts || 0 });
    this.drTimer = 0;
    this.goodTime = 0;
    this.blockRaise = 3;
    this.prFail = {};
    if (!initial) this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.w = w;
    this.h = h;
    // The UI was laid out for a phone held sideways. On a big screen, scale
    // it up as one piece so menus and the HUD stay readable.
    const z = isDesktop ? Math.max(1, Math.min(2.2, Math.min(w / 1000, h / 560))) : 1;
    this.uiZoom = z;
    const ui = $('ui');
    document.documentElement.style.setProperty('--vw', `${w / z / 100}px`);
    document.documentElement.style.setProperty('--vh', `${h / z / 100}px`);
    if (z > 1) {
      ui.style.width = `${w / z}px`;
      ui.style.height = `${h / z}px`;
      ui.style.transform = `scale(${z})`;
    } else {
      ui.style.width = ui.style.height = ui.style.transform = '';
    }
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h, false);
    this.post.setSize(Math.floor(w * this.pr), Math.floor(h * this.pr), Math.floor(w * this.maxPR), Math.floor(h * this.maxPR));
    this.showroom.setSize(w, h);
    if (this.race) this.race.setSize(w, h, this.pr);
  }

  firstGesture() {
    this.audio.unlock();
    if (this._gestured) return;
    this._gestured = true;
    if (this.settings.steering === 'tilt' && isTouch) {
      this.input.requestTilt().then((ok) => {
        if (!ok) {
          this.settings.steering = 'touch';
          saveSettings(this.settings);
        }
        this.applyControls();
      });
    }
    if (this.race && this.race.mode === 'demo') this.audio.playSong(this.race.trackDef.music, this.race.trackDef.theme);
  }

  applyControls() {
    const el = $('controls');
    const racing = this.race && this.race.mode !== 'demo' && !this.paused && !this.menuOpen && ['intro', 'countdown', 'race'].includes(this.race.state);
    el.hidden = !(isTouch && racing);
    const tilt = this.settings.steering === 'tilt' && this.input.tilt.listening;
    el.className = (tilt ? 'tilt' : 'touch') + (this.settings.leftHanded ? ' lefty' : '');
  }

  // ---------------- views ----------------
  disposeRace() {
    if (this.photo) { this.photo = null; $('photo').hidden = true; }
    this.hud.podium(null);
    if (this.race) {
      this.race.dispose();
      this.race = null;
    }
  }

  toTitle() {
    if (this.pendingReload) { location.reload(); return; }
    this.paused = false;
    this.gp = null;
    this.careerRun = null;
    this.dailyRun = null;
    this.party.run = null;
    this.encoreUI.run = null;
    this.audio.stopEngine();
    this.audio.setTempo(1);
    this.hud.show(false);
    const def = TRACKS[Math.floor(Math.random() * TRACKS.length)];
    this.startDemo(def.id, false);
    this.ui.title();
    this.applyControls();
    this.releaseWake();
  }

  startDemo(trackId, reverse) {
    this.disposeRace();
    const grid = shuffle(CHARACTERS.map((c) => c.id)).slice(0, 8);
    this.race = new Race(this, { mode: 'demo', trackDef: trackById(trackId), reverse, grid, speedClass: 'zoom', laps: 99 });
    this.race.setSize(this.w, this.h, this.pr);
    this._precompile();
    // let the demo pack spread out a little before we show it (the shaders compile meanwhile)
    for (let i = 0; i < 90; i++) this.race.update(1 / 60);
    this.view = this.race;
    if (this.audio.ready) this.audio.playSong(this.race.trackDef.music, this.race.trackDef.theme);
  }

  // Hand the new race's shaders to the driver now, while the preview or the intro is built, so
  // its first visible frame does not stall compiling them (on a browser with parallel shader
  // compiling they finish in the background). The scene draws into the post target, and
  // three.js picks shader variants by the target, so compile against it.
  _precompile() {
    const r = this.renderer, was = r.getRenderTarget();
    if (this.post.active && this.post.rt) r.setRenderTarget(this.post.rt);
    try { r.compileAsync(this.race.scene, this.race.camera).catch(() => {}); } catch (e) { /* the first frame compiles them instead */ }
    r.setRenderTarget(was);
  }

  previewTrack(trackId, reverse) {
    clearTimeout(this._prevT);
    this._prevT = setTimeout(() => {
      const r = this.race;
      if (r && r.mode === 'demo' && r.trackDef.id === trackId && r.track.reverse === !!reverse) {
        this.view = r;
        return;
      }
      this.startDemo(trackId, !!reverse);
    }, 60);
  }

  showShowroom() {
    clearTimeout(this._prevT);
    this.disposeRace();
    this.view = this.showroom;
  }

  // Eight racers: the player plus seven others (always including `must`,
  // such as a career rival), the player in the middle of the pack.
  makeGrid(player, gpOrder = null, must = []) {
    if (gpOrder) return gpOrder;
    const req = [...new Set(must.filter((id) => id && id !== player))]; // a rival can also be on the returning list: one seat each
    const pool = shuffle(CHARACTERS.map((c) => c.id).filter((id) => id !== player && !req.includes(id)));
    const others = shuffle([...req, ...pool.slice(0, 7 - req.length)]);
    others.splice(5, 0, player);
    return others;
  }

  // A cup keeps the same eight racers for all its races. A resumed cup (cupsave.js) brings its field and standings back.
  _gpField(gp, must = [], resume = null) {
    if (resume) {
      Object.assign(gp, { field: resume.field, points: resume.points, index: resume.next, wins: resume.wins, gems: resume.gems });
      return;
    }
    clearCup(); // a new cup replaces any saved one
    gp.field = this.makeGrid(gp.player, null, must);
    gp.points = {};
    for (const id of gp.field) gp.points[id] = 0;
  }

  // "Resume cup" on the title screen: the saved cup carries on with the race after the last one finished.
  resumeCup() {
    const r = loadCup();
    if (!r || (r.kind === 'career' && r.player !== this.career.racer)) { clearCup(); this.ui.title(); return; }
    if (r.kind === 'career') this.startCareerEvent(r.id, r);
    else if (r.kind === 'weekly') this.startWeekly(r);
    else this.startFromMenu('gp', r);
  }

  startFromMenu(mode, resume = null) {
    const s = this.settings;
    if (mode === 'party') { this.party.begin(); return; }
    if (mode === 'gp') {
      const cup = CUPS.find((c) => c.id === (resume ? resume.id : s.cup)) || CUPS[0];
      this.careerRun = null;
      this.dailyRun = null;
      this.gp = { cup, tracks: cup.tracks, reverse: cup.reverse, index: 0, points: {}, speedClass: resume ? resume.cls : s.speedClass, player: resume ? resume.player : this.menuChar(), extra: { playerLoadout: this.menuLoadout(true) } };
      this._gpField(this.gp, [], resume);
      this.startGPRace();
    } else if (mode === 'battle') {
      // Balloon Battle: a smaller field, spread round the arena.
      this.gp = null;
      const player = this.menuChar();
      const others = this.makeGrid(player).filter((id) => id !== player).slice(0, BATTLE_FIELD - 1);
      const grid = [...others.slice(0, 2), player, ...others.slice(2)];
      const arena = arenaById(s.arena) ? s.arena : ARENAS[0].id;
      this.startRace({ mode, trackId: arena, reverse: false, player, grid, speedClass: s.speedClass, playerLoadout: this.menuLoadout(true) });
    } else {
      this.gp = null;
      // Quick Race can bring custom rules (custom.js); Time Trial never does.
      const ru = mode === 'quick' ? cleanRules(s.rules) : cleanRules(null);
      this.startRace({
        mode, trackId: s.track, reverse: s.reverse, player: this.menuChar(), speedClass: s.speedClass, playerLoadout: this.menuLoadout(mode !== 'tt'),
        laps: ru.laps, itemSet: ru.items, evMode: ru.ev || undefined, xpScale: lapsXp(ru.laps, trackById(s.track).laps),
      });
    }
  }

  // Encore (encore.js): a cup raced in reverse. Not saved for "Resume cup"; a podium finish clears it.
  startEncoreCup(cupId) {
    const base = CUPS.find((c) => c.id === cupId && !c.reverse);
    if (!base) return;
    const s = this.settings;
    this.careerRun = null;
    this.dailyRun = null;
    const cup = { ...base, id: `rev-${base.id}`, name: `${base.name} (reverse)`, reverse: true };
    this.gp = { cup, tracks: cup.tracks, reverse: true, index: 0, points: {}, speedClass: s.speedClass, player: this.menuChar(), extra: { playerLoadout: this.menuLoadout(true) }, encore: base.id };
    this._gpField(this.gp);
    this.startGPRace();
  }

  // The racer picked on the racer screen, if unlocked (else Mochi).
  menuChar() {
    const id = this.settings.char;
    return charLocked(id, levelOf((this.career && this.career.xp) || 0).level, this.career) ? 'mochi' : charById(id).id;
  }

  // The ride picked on the racer screen (quick races, Grand Prix, time trials,
  // online), if it is unlocked; otherwise the Zoom Classic.
  // With `parts`, the ride also carries its Workshop loadout (quick races, cups, battles, online).
  // Time trials, the Daily Challenge, the Weekly Cup and Driving School stay on stock stats.
  menuLoadout(parts = false) {
    const id = this.settings.vehicle;
    const lvl = levelOf((this.career && this.career.xp) || 0).level;
    const body = BODIES[id] && !bodyLocked(id, this.career, lvl) ? id : 'classic';
    const paint = this.career ? paintById(this.career.paint).color : null; // bought, jackpot and League paints show in every mode
    return parts && this.workshopOn() ? { body, upgrades: kitOf(this.career, body), paint } : { body, paint };
  }

  // The Settings toggle 'Use Workshop parts in quick modes' (default on).
  workshopOn() {
    return this.settings.workshopParts !== false && !!this.career;
  }

  startGPRace() {
    const gp = this.gp;
    if (gp.index >= gp.tracks.length) { this.showGPFinal(); return; } // resumed after the last race: straight to the standings
    let order = gp.field;
    if (gp.index > 0) {
      // Leader starts at the back.
      order = gp.field.slice().sort((a, b) => gp.points[a] - gp.points[b] || (a === gp.player ? 1 : -1));
    }
    // A cup's races each get their own event seed: the same for the same attempt (Career) or week (Weekly Cup).
    const evSeed = gp.careerEv && this.careerRun ? evSeedFor(gp.careerEv.id, this.careerRun.attempt, gp.index) : gp.weekly ? evSeedOf(`weekly#${gp.weekly.week}#${gp.index}`) : undefined;
    this.startRace({ mode: 'gp', trackId: gp.tracks[gp.index], reverse: gp.reverse, player: gp.player, speedClass: gp.speedClass, order, ...(gp.extra || {}), evSeed });
  }

  startRace(cfg) {
    // A track preview still pending would replace this race with a demo.
    clearTimeout(this._prevT);
    // Only daily challenge races report back as the daily.
    if (!cfg.dailyEv) this.dailyRun = null;
    this.schoolRun = !!cfg.school;
    this.lastCfg = cfg;
    this.disposeRace();
    this.paused = false;
    const grid = cfg.grid || this.makeGrid(cfg.player, cfg.order);
    // Career races: per-racer karts (bodies and upgrades) for the computer racers.
    const byId = cfg.loadoutsById;
    let loadouts = byId && cfg.mode !== 'tt' ? grid.map((id) => (id === cfg.player ? cfg.playerLoadout : byId[id]) || null) : null;
    // Outside the career, some computer racers ride bikes.
    if (!byId && cfg.mode !== 'tt') loadouts = grid.map((id) => (id === cfg.player ? cfg.playerLoadout || null : Math.random() < 0.35 ? { body: 'bike' } : null));
    // Track events follow the Settings in quick races, cups and battles. Time trials and Driving School never
    // have them; the Daily, the Weekly Cup and the Career stay calm until they bring their own (cfg.evMode).
    const evOk = ['quick', 'gp', 'battle'].includes(cfg.mode) && !cfg.careerEv && !cfg.dailyEv && !(this.gp && this.gp.weekly);
    // A twist can set them too (Storm Week: wild, Calm Skies: off).
    const evMode = cfg.mode === 'tt' || cfg.school ? 'off' : cfg.evMode ?? (cfg.mods && cfg.mods.evMode) ?? (evOk && EV_MODES.includes(this.settings.trackEvents) ? this.settings.trackEvents : 'off');
    const evSeed = evMode === 'off' ? 0 : cfg.evSeed ?? Math.floor(Math.random() * EV_SEED_MAX);
    // The story can limit an event to some of its track's events (cfg.evOnly).
    const def0 = trackById(cfg.trackId);
    const trackDef = cfg.evOnly && def0.events ? { ...def0, events: def0.events.filter((id) => cfg.evOnly.includes(id)) } : def0;
    this.race = new Race(this, {
      mode: cfg.mode, trackDef, reverse: cfg.reverse, player: cfg.player, grid, speedClass: cfg.mode === 'tt' && !cfg.careerEv ? 'zoom' : cfg.speedClass, // free Time Trial is always Zoom: fair records
      difficulty: cfg.difficulty || this.settings.difficulty, laps: cfg.laps || trackById(cfg.trackId).laps || 3, itemSet: cfg.itemSet, xpScale: cfg.xpScale,
      loadouts, playerLoadout: cfg.playerLoadout, careerEv: cfg.careerEv || null, mods: cfg.mods || null, dailyEv: cfg.dailyEv || null,
      look: cfg.look || lookOf(this.career), ghost: cfg.ghost || null, evMode, evSeed, party: cfg.party || null, unsaved: !!cfg.unsaved, gauntlet: cfg.gauntlet || null,
    });
    if (!cfg.party) this.race.ghostOwner = cfg.ghost && this.challenge ? this.challenge.name : null; // whose ghost a challenge link brought
    this.race.setSize(this.w, this.h, this.pr);
    this._precompile();
    this.view = this.race;
    this.ui.hideAll();
    this.hud.reset(this.race);
    this.hud.show(true);
    this.input.resetButtons();
    this.applyControls();
    this.audio.unlock();
    this.audio.startEngine();
    this.audio.setTempo(1);
    this.audio.playSong(this.race.trackDef.music, this.race.trackDef.theme);
    this._tiltChecked = false;
    this.coach.start(this.race, cfg);
    this.requestWake();
  }

  // Driving School: a calm solo lap of Sprout Speedway with every lesson. No
  // stakes and no rewards; from = 'career' or 'title' (where it goes back to).
  startSchool(from) {
    this.gp = null;
    this.careerRun = null;
    this.schoolFrom = from;
    const c = this.career;
    const player = c.racer || this.menuChar();
    this.startRace({ mode: 'quick', trackId: 'sprout', reverse: false, player, grid: [player], speedClass: 'chill', difficulty: 'easy', laps: 1, playerLoadout: this.menuLoadout(), school: true });
  }

  // A big hit freezes the action for a split second, in single-player races
  // only (never online). Capped and never stacked.
  hitStop() {
    const r = this.race;
    if (!r || r.mode === 'mp' || r.mode === 'demo' || r.net || this.hitStopT > 0 || this.hitStopCool > 0) return;
    this.hitStopT = 0.07;
    this.hitStopCool = 0.6;
  }

  restart() {
    if (this.lastCfg) this.startRace(this.lastCfg);
  }

  pause() {
    const r = this.race;
    if (!r || r.mode === 'demo' || this.paused || !['intro', 'countdown', 'race', 'wait'].includes(r.state)) return;
    document.querySelector('#scr-pause [data-go="restart"]').hidden = r.mode === 'mp' || !!r.gauntlet; // the Gauntlet is one life: no do-over of a leg
    document.querySelector('#scr-pause [data-go="rescue"]').hidden = r.state !== 'race' || !r.player || r.player.finished;
    document.querySelector('#scr-pause [data-go="photo"]').hidden = r.mode === 'mp' || !!this.session; // photo mode is single player only
    document.querySelector('#scr-pause [data-go="quit"]').textContent = this.careerRun ? 'Quit to career' : 'Quit to menu';
    if (r.mode === 'mp') {
      // Online races cannot stop for one player: show the menu but keep racing.
      this.menuOpen = true;
      this.input.resetButtons();
      this.ui.show('pause');
      this.applyControls();
      return;
    }
    this.paused = true;
    this.audio.suspend();
    this.input.resetButtons();
    this.ui.show('pause');
    this.applyControls();
  }

  // Pause menu escape hatch: the drone puts you back on the road.
  rescuePlayer() {
    const k = this.race && this.race.player;
    if (k && this.race.state === 'race' && !k.finished && k.respawnT <= 0) k.rescueReq = true;
    this.resume();
  }

  resume() {
    if (this.menuOpen) {
      this.menuOpen = false;
      this.ui.hideAll();
      this.applyControls();
      return;
    }
    if (!this.paused) return;
    this.paused = false;
    this.audio.resume();
    this.ui.hideAll();
    this.input.resetButtons();
    this.applyControls();
    this.last = performance.now();
  }

  onVisibility() {
    if (document.hidden) {
      if (this.race && this.race.mode !== 'demo' && this.race.mode !== 'mp' && ['intro', 'countdown', 'race'].includes(this.race.state)) this.pause();
      this.audio.suspend();
    } else {
      if (!this.paused) this.audio.resume();
      if (this.race && this.race.mode !== 'demo') this.requestWake();
      this.last = performance.now();
    }
  }

  async requestWake() {
    try {
      if ('wakeLock' in navigator && !this.wake && !document.hidden) {
        this.wake = await navigator.wakeLock.request('screen');
        this.wake.addEventListener('release', () => { this.wake = null; });
      }
    } catch (e) {
      this.wake = null;
    }
  }

  releaseWake() {
    if (this.wake) {
      this.wake.release().catch(() => {});
      this.wake = null;
    }
  }

  // ---------------- results ----------------
  onRaceComplete(race, rows, afterPodium = false) {
    if (this.schoolRun) { this.onSchoolComplete(); return; }
    if (race.gauntlet) { this.audio.stopEngine(); this.menuOpen = false; this.applyControls(); this.hud.show(false); this.encoreUI.legDone(race, rows); return; }
    if (race.party) { this.audio.stopEngine(); this.menuOpen = false; this.applyControls(); this.hud.show(false); this.party.finished(race, rows); return; }
    // Races (not time trials or Grand Prix legs) end on the podium first.
    if (!afterPodium && race.mode !== 'tt' && race.mode !== 'demo' && !this.gp && race.state !== 'podium') {
      this.audio.stopEngine();
      this.menuOpen = false;
      this.hud.show(false);
      this.applyControls();
      race.startPodium(rows, rows.find((r) => r.isPlayer), () => this.onRaceComplete(race, rows, true));
      return;
    }
    this.audio.stopEngine();
    this.menuOpen = false;
    this.applyControls();
    this.hud.show(false);
    const ui = this.ui;
    const me = rows.find((r) => r.isPlayer);
    if (this.careerRun && !this.gp) {
      this.onCareerComplete(race, rows);
      return;
    }
    if (this.dailyRun) {
      this.onDailyComplete(race, rows);
      return;
    }
    if (race.mode === 'mp') {
      const host = this.session && this.session.isHost;
      if (race.battle && me && me.place === 1) addStat(this.career, 'battleWins');
      const rw = this.profileAward(race, me, race.battle ? { trackId: null } : {});
      const cell = (r) => (race.battle
        ? this.ui.battleCell(r)
        : `<span></span><span class="pts">${r.finished ? fmtTime(r.time) : '--'}</span>`);
      ui.results({
        title: me ? (race.battle && me.place === 1 ? 'You win!' : `${me.place}${ordinal(me.place).toLowerCase()} place`) : 'Results',
        sub: `Online · ${race.battle ? 'Balloon Battle · ' : ''}${race.trackDef.name}`,
        html: rw + `<div class="results">${rows.map((r) => ui.row(r, cell(r))).join('')}</div>`
          + (host ? '' : '<p class="lobby-summary" style="margin:8px 0 0">Waiting for the host to pick the next race…</p>'),
        buttons: host ? [['leave', 'Leave', 'ghost small'], ['lobby', 'Race again', 'hot big']] : [['leave', 'Leave', 'ghost small']],
      });
      return;
    }
    if (race.mode === 'battle') {
      const won = me && me.place === 1;
      if (won) {
        addStat(this.career, 'battleWins');
        const b = (this.records.battle = this.records.battle || {});
        b[race.trackDef.id] = (b[race.trackDef.id] || 0) + 1;
        saveRecords(this.records);
      }
      const rw = this.profileAward(race, me, { trackId: null });
      ui.results({
        title: won ? 'You win!' : `${me.place}${ordinal(me.place).toLowerCase()} place`,
        sub: `Balloon Battle · ${race.trackDef.name}`,
        html: `${rw}<div class="results">${rows.map((r) => ui.row(r, ui.battleCell(r))).join('')}</div>`,
        buttons: [['menu', 'Menu', 'ghost small'], ['tracks', 'Arenas', 'alt'], ['retry', 'Battle again', 'hot big']],
      });
      return;
    }
    const key = race.trackDef.id + (race.track.reverse ? '-r' : '');
    if (race.mode === 'tt') {
      const rec = this.records[key] || {};
      const total = me.time;
      const bestLap = Math.min(...(me.lapTimes.length ? me.lapTimes : [Infinity]));
      const newBest = !rec.tt || total < rec.tt;
      // Medals come from the best time, so a tier pays its XP once: when the old best was below it.
      const rev = race.track.reverse, hasMedals = !!medalTimes(race.trackDef.id, rev); // reverse laps have their own targets (medals.js REF_REV); the Epic adventures have none reversed
      const medal = newBest && hasMedals ? medalAward(race.trackDef.id, rec.tt, total, rev) : null;
      if (newBest) rec.tt = total;
      if (!rec.lap || bestLap < rec.lap) rec.lap = bestLap;
      this.records[key] = rec;
      saveRecords(this.records);
      if (newBest) addStat(this.career, 'tt');
      if (race.newGhost && race.ghost) addStat(this.career, 'ghosts');
      // This month's seasonal hats (seasons.js): a featured track's medal time in a forward Time Trial run, even if it is no personal best.
      const hats = !rev ? seasonAward(this.career, race.trackDef.id, total) : [];
      const rw = this.profileAward(race, me, { record: newBest, xpBonus: medal ? medal.xp : 0, medal })
        + hats.map((h) => `<div class="rw-ach">${h.icon} New seasonal hat: <b>${h.name}</b> <span>wear it in the Prize Machine</span></div>`).join('');
      const tier = hasMedals ? medalTier(race.trackDef.id, rec.tt, rev) : 0, nx = hasMedals ? nextMedal(race.trackDef.id, rec.tt, rev) : null;
      const gt = race.ghost && race.ghost.g.time, gd = gt ? total - gt : 0;
      const gname = race.ghostOwner ? `${race.ghostOwner}'s ghost` : 'your ghost';
      const ghostLine = gt ? `<div class="medal-line">👻 ${gd < 0 ? `You beat ${gname} by <b>${(-gd).toFixed(2)} s</b>` : `Ghost wins by <b>${gd.toFixed(2)} s</b>${race.ghostOwner ? ` (${race.ghostOwner}'s)` : ''}`}</div>` : '';
      const medalLine = !hasMedals ? '' : `<div class="medal-line">${rev ? '⟲ Reverse: ' : ''}${tier ? `${MEDALS[tier - 1].icon} <b>${MEDALS[tier - 1].name}</b>` : 'No medal yet'}${nx ? ` · next medal ${nx.medal.icon} ${nx.medal.name} in <b>${nx.gap.toFixed(2)}s</b> (${fmtTime(nx.target)})` : ' · every medal won!'}</div>`;
      ui.results({
        title: newBest ? 'New record!' : 'Time trial',
        sub: race.trackDef.name,
        html: `${rw}<div class="big-msg"><em>${fmtTime(total)}</em></div>${ghostLine}${medalLine}
          <div class="tt-times">${me.lapTimes.map((t, i) => `<div><small>Lap ${i + 1}</small>${fmtTime(t)}</div>`).join('')}
          <div><small>Best total</small>${fmtTime(rec.tt)}</div><div><small>Best lap</small>${fmtTime(rec.lap)}</div></div>
          ${race.newGhost ? '<p class="car-goal" style="text-align:center;margin:8px 0 0">👻 Ghost saved. Race against it next time!</p>' : ''}<div class="medal-line" id="chal-msg"></div>`,
        buttons: [['menu', 'Menu', 'ghost small'], ['tracks', 'Tracks', 'alt small'], ...(loadGhost(key) ? [['challenge', '📨 Challenge a friend', 'sky small']] : []), ['retry', 'Race again', 'hot big']],
      });
      return;
    }
    if (race.mode === 'gp') {
      const gp = this.gp;
      for (const r of rows) {
        r.plus = POINTS[r.place - 1] || 0;
        gp.points[r.ch.id] += r.plus;
      }
      const last = gp.index >= gp.tracks.length - 1;
      if (me.place === 1) gp.wins = (gp.wins || 0) + 1;
      gp.gems = (gp.gems || 0) + (race.player.gemsGot || 0);
      if (!gp.encore) saveCup(gp, this.careerRun && this.careerRun.attempt); // before the XP, so a reload never pays a race twice
      const quit = gp.careerEv ? 'career' : 'menu';
      // Career cups pay out at the end; their races only give XP.
      const rw = this.profileAward(race, me, gp.careerEv ? { coins: 0 } : {});
      ui.results({
        title: `${me.place}${ordinal(me.place).toLowerCase()} place`,
        sub: `Race ${gp.index + 1} of ${gp.tracks.length} · ${race.trackDef.name}`,
        html: `${rw}<div class="results">${rows.map((r) => ui.row(r, `<span class="plus">+${r.plus}</span><span class="pts">${gp.points[r.ch.id]}</span>`)).join('')}</div>`,
        buttons: last ? [[quit, 'Quit', 'ghost small'], ['final', 'Final standings', 'hot']] : [[quit, 'Quit', 'ghost small'], ['next', 'Next race', 'hot']],
      });
      return;
    }
    const rw = this.profileAward(race, me);
    ui.results({
      title: `${me.place}${ordinal(me.place).toLowerCase()} place`,
      sub: race.trackDef.name,
      html: `${rw}<div class="results">${rows.map((r) => ui.row(r, `<span></span><span class="pts">${fmtTime(r.time)}</span>`)).join('')}</div>`,
      buttons: [['menu', 'Menu', 'ghost small'], ['tracks', 'Tracks', 'alt'], ['retry', 'Race again', 'hot big']],
    });
  }

  // ---------------- profile ----------------
  // Coins, XP, stats and achievements for a finished race. Returns the
  // rewards block for the results screen.
  // What the track events of a finished race give the profile (profile.js awardRace): the events that ran, and
  // whether a blizzard or sandstorm was driven through to the finish without touching a wall.
  evSummary(race, me) {
    const sched = (race.evs && race.evs.sched) || [];
    const evSeen = sched.filter((s) => s.began).map((s) => s.id);
    const storms = evSeen.filter((id) => id === 'blizzard' || id === 'sandstorm');
    return { evSeen, evEye: !!(me && me.finished && storms.length && storms.every((id) => !(race.evWalls && race.evWalls[id]))) };
  }

  profileAward(race, me, extra = {}) {
    const sum = awardRace(this.career, {
      ...this.evSummary(race, me),
      mode: race.mode, place: me ? me.place : 0, gems: (race.player && race.player.gemsGot) || 0, xpScale: race.xpScale,
      style: race.stylePts || 0, styleCounts: race.styleCounts, trackId: race.trackDef.id, online: race.mode === 'mp',
      racer: race.player && race.player.ch.id, body: race.player && race.player.bodyDef && race.player.bodyDef.id,
      bike: !!(race.player && race.player.bodyDef && race.player.bodyDef.kind === 'bike'), battle: !!race.battle, pops: race.battle ? (me && me.hits) || 0 : 0, ...extra,
    });
    this.lastAward = sum;
    return this.rewardsFinish(sum);
  }

  rewardsFinish(sum, extraLines = []) {
    const achs = checkAchievements(this.career, this.records);
    saveCareer(this.career);
    if ((sum && (sum.ups.length || sum.medal)) || achs.length) setTimeout(() => this.audio.play('levelup'), 400);
    return this.ui.rewardsHtml(this.career, sum, achs, extraLines);
  }

  // ---------------- daily challenge ----------------
  startDaily() {
    const d = dailyFor();
    this.gp = null;
    this.careerRun = null;
    this.dailyRun = d;
    const player = this.career.racer || this.settings.char;
    this.startRace({
      mode: 'quick', trackId: d.track, reverse: d.rev, player, speedClass: d.cls, difficulty: d.diff, mods: d.mod, playerLoadout: this.menuLoadout(),
      dailyEv: d, evSeed: evSeedOf(`daily#${d.day}`),
    });
  }

  onDailyComplete(race, rows) {
    const d = this.dailyRun;
    const me = rows.find((r) => r.isPlayer);
    const gems = (race.player && race.player.gemsGot) || 0;
    const pass = me.place <= d.goal && gems >= (d.gems || 0);
    const sum = awardRace(this.career, {
      mode: race.mode, place: me.place, gems, style: race.stylePts || 0, styleCounts: race.styleCounts, trackId: race.trackDef.id,
      racer: race.player.ch.id, body: race.player.bodyDef.id, ...this.evSummary(race, me),
    });
    const lines = [];
    let title = pass ? 'Challenge complete!' : 'Not quite!';
    if (pass) {
      const dr = completeDaily(this.career, d.day);
      if (dr) {
        lines.push(`🔥 ${dr.streak}-day streak! Daily reward: a free prize capsule 🍬 · +${dr.xp} XP`);
        sum.coins += dr.coins;
        sum.xp += dr.xp;
        sum.levelCoins += dr.levelCoins;
        sum.ups.push(...dr.ups);
        sum.caps = [...(sum.caps || []), ...(dr.caps || [])];
        sum.level = dr.level;
      } else lines.push('Already completed today. Come back tomorrow for a new challenge!');
    }
    this.audio.play(pass ? 'finish' : 'lose');
    const rw = this.rewardsFinish(sum, lines);
    this.ui.results({
      title,
      sub: `Daily challenge · ${d.mod.name}`,
      html: `${rw}<div class="results">${rows.map((r) => this.ui.row(r, `<span></span><span class="pts">${fmtTime(r.time)}</span>`)).join('')}</div>`,
      buttons: [['menu', 'Menu', 'ghost small'], ['daily', pass ? 'Race again' : 'Retry', 'hot']],
    });
  }

  // ---------------- weekly cup ----------------
  // This week's special Grand Prix: 4 tracks, one twist, retry as often as you like.
  startWeekly(resume = null) {
    const w = weeklyFor();
    const player = resume ? resume.player : this.menuChar();
    this.careerRun = null;
    this.dailyRun = null;
    this.gp = {
      cup: { id: `weekly-${w.week}`, name: w.name }, weekly: w, tracks: w.tracks, reverse: false, index: 0, points: {}, speedClass: w.cls, player,
      extra: { playerLoadout: this.menuLoadout(), mods: w.mod, difficulty: w.diff },
    };
    this._gpField(this.gp, [], resume);
    this.startGPRace();
  }

  onWeeklyFinal(table, me) {
    const gp = this.gp, w = gp.weekly;
    const r = weeklyFinish(this.career, me.place, w.week);
    const ord = `${me.place}${ordinal(me.place).toLowerCase()}`;
    const lines = [r.improved ? `Cup XP for ${ord} place${r.was ? ` (better than your ${r.was}${ordinal(r.was).toLowerCase()} this week)` : ''}` : `Your best this week is still ${r.best}${ordinal(r.best).toLowerCase()}: retries only pay when you do better.`];
    if (r.trophy) lines.push(`🏅 Week ${weekNum(w.week)} trophy added to your profile · 🔥 ${r.streak} podium week${r.streak === 1 ? '' : 's'} in a row`);
    if (r.capsule) lines.push('🍬 Free prize capsule for this week\'s podium!');
    this.audio.play(me.place <= 3 ? 'finish' : 'lose');
    const rw = this.rewardsFinish(r, lines);
    this.ui.results({
      title: 'Weekly Cup',
      sub: `${w.name} · ${w.mod.icon} ${w.mod.name}`,
      html: `${rw}<div class="trophy">${me.place === 1 ? '🏆' : me.place === 2 ? '🥈' : me.place === 3 ? '🥉' : '🏁'}</div>
        <div class="results">${table.map((t) => this.ui.row(t, `<span></span><span class="pts">${t.pts}</span>`)).join('')}</div>`,
      buttons: [['menu', 'Menu', 'ghost small'], ['again', 'Try again', 'hot']],
    });
  }

  showGPFinal(afterPodium = false) {
    const gp = this.gp;
    const table = gp.field.map((id) => ({ ch: charById(id), pts: gp.points[id], isPlayer: id === gp.player }))
      .sort((a, b) => b.pts - a.pts || (a.isPlayer ? -1 : 1));
    table.forEach((r, i) => (r.place = i + 1));
    const me = table.find((r) => r.isPlayer);
    // The cup's final standings get a podium ceremony first.
    if (!afterPodium && this.race && this.race.mode !== 'demo' && this.race.state !== 'podium') {
      this.ui.hideAll();
      this.race.startPodium(table, me, () => this.showGPFinal(true));
      return;
    }
    clearCup(); // the cup is over: its payout below happens once
    if (gp.careerEv) {
      this.onCareerCupFinal(table, me);
      return;
    }
    if (gp.weekly) {
      this.onWeeklyFinal(table, me);
      return;
    }
    const trophy = me.place === 1 ? '🏆' : me.place === 2 ? '🥈' : me.place === 3 ? '🥉' : '🏁';
    const key = `cup:${gp.cup.id}`;
    const prevBest = this.records[key];
    const prevN = prevBest ? parseInt(prevBest, 10) : 99;
    if (me.place < prevN) {
      this.records[key] = `${me.place}${ordinal(me.place).toLowerCase()}`;
      saveRecords(this.records);
    }
    const msg = me.place === 1 ? `You won the <em>${gp.cup.name}</em>!` : `You finished <em>${me.place}${ordinal(me.place).toLowerCase()}</em> overall`;
    this.audio.play(me.place <= 3 ? 'finish' : 'lose');
    if (me.place === 1 && !gp.encore) addToSet(this.career, 'cups', gp.cup.id);
    const enc = gp.encore ? this.encoreUI.cupDone(gp, me) : []; // a reverse cup (Encore) may be cleared
    const rw = this.rewardsFinish(grant(this.career, 0, me.place <= 3 ? 150 : 50), [`Cup XP for ${me.place}${ordinal(me.place).toLowerCase()} place`, ...enc]);
    this.ui.results({
      title: 'Final standings',
      sub: gp.cup.name,
      html: `${rw}<div class="trophy">${trophy}</div><div class="big-msg" style="margin:4px 0 10px">${msg}</div>
        <div class="results">${table.map((r) => this.ui.row(r, `<span></span><span class="pts">${r.pts}</span>`)).join('')}</div>`,
      buttons: [gp.encore ? ['enc:hub', 'Encore', 'ghost small'] : ['menu', 'Menu', 'ghost small'], ['again', 'Play again', 'hot']],
    });
  }

  onResultsAction(action) {
    if (action.startsWith('enc:')) { this.encoreUI.action(action.slice(4)); return; }
    if (action.startsWith('season:')) { this.seasonUI.action(action.slice(7)); return; }
    switch (action) {
      case 'career':
        if (this.gp) clearCup();
        this.openCareer();
        break;
      case 'daily':
        this.startDaily();
        break;
      case 'garage':
        this.openCareer(true);
        break;
      case 'workshop':
        this.openCareer('workshop');
        break;
      case 'lobby':
        this.backToLobby();
        break;
      case 'leave':
        this.leaveMP();
        break;
      case 'school':
        this.startSchool(this.schoolFrom);
        break;
      case 'schoolout':
        this.schoolRun = false;
        if (this.schoolFrom === 'career') this.openCareer();
        else this.toTitle();
        break;
      case 'retry':
        if (this.dailyRun) this.startDaily();
        else if (this.careerRun) this.startCareerEvent(this.careerRun.evId);
        else this.restart();
        break;
      case 'challenge':
        this.shareChallenge();
        break;
      case 'pgo': case 'prematch': case 'pnew': case 'pquit':
        this.party.resultsAction(action);
        break;
      case 'tracks':
        this.ui.mode = this.lastCfg.mode;
        this.ui.trackSelect();
        break;
      case 'menu':
        if (this.gp) clearCup(); // Quit ends the cup
        this.toTitle();
        break;
      case 'next':
        this.gp.index++;
        this.startGPRace();
        break;
      case 'final':
        this.showGPFinal();
        break;
      case 'again': {
        if (this.gp.encore) { this.startEncoreCup(this.gp.encore); break; }
        if (this.gp.weekly) { this.startWeekly(); break; }
        const cup = this.gp.cup;
        this.settings.cup = cup.id;
        this.startFromMenu('gp');
        break;
      }
    }
  }

  // ---------------- beat-my-ghost links ----------------
  // Share your saved ghost for the track just raced as a link (see ghostlink.js).
  shareChallenge() {
    const cfg = this.lastCfg;
    if (!cfg || cfg.mode !== 'tt') return;
    const g = loadGhost(cfg.trackId + (cfg.reverse ? '-r' : ''));
    return this.shareGhost({ trackId: cfg.trackId, reverse: !!cfg.reverse, speedClass: cfg.speedClass, text: g ? `Beat my ${fmtTime(g.time).replace(/^0:/, '')} on ${trackById(cfg.trackId).name} in Zoomies!` : '' });
  }

  // The share flow for a ghost link, used by "Challenge a friend" and the Friends board's Reply.
  // `say` shows the outcome (the results screen's line by default).
  async shareGhost({ trackId, reverse, speedClass, text, say = (t) => { const m = $('chal-msg'); if (m) m.textContent = t; } }) {
    const g = loadGhost(trackId + (reverse ? '-r' : ''));
    const frag = g && await encodeChallenge({ trackId, reverse, name: this.settings.name, speedClass }, g);
    if (!frag) { say('Could not make a link for this ghost.'); return; }
    const url = challengeUrl(frag);
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Zoomies! Kart Chaos', text, url });
        say('Challenge sent!');
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return; // closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      say('Link copied! Paste it to a friend.');
    } catch (e) {
      const m = $('friends-msg').offsetParent ? $('friends-msg') : $('chal-msg');
      if (m) {
        m.textContent = 'Copy this link: ';
        const inp = document.createElement('input');
        inp.readOnly = true;
        inp.value = url;
        inp.className = 'chal-link';
        inp.addEventListener('focus', () => inp.select());
        m.appendChild(inp);
      }
    }
  }

  // A page opened from a challenge link shows the card (and then starts the race).
  async checkChallenge() {
    const hash = location.hash;
    if (!hasChallenge(hash)) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* keep the hash */ }
    const c = await decodeChallenge(hash);
    if (!c) { this.hud.toast('That challenge link is not valid'); return; }
    this.challenge = c;
    this.friends.receive(c, hash.replace(/^#/, '')); // onto the Friends board
    this.ui.challengeCard(c, challengeText(c));
  }

  startChallenge() {
    const c = this.challenge;
    if (!c) { this.toTitle(); return; }
    this.gp = null;
    this.careerRun = null;
    this.dailyRun = null;
    this.startRace({ mode: 'tt', trackId: c.trackId, reverse: c.reverse, player: this.menuChar(), speedClass: c.speedClass, playerLoadout: this.menuLoadout(), ghost: c.ghost });
  }

  // A shortcut the player drove through; true the first time ever.
  markShortcut(trackId, name) {
    const f = (this.records.found = this.records.found || {});
    const list = (f[trackId] = f[trackId] || []);
    if (list.includes(name)) return false;
    list.push(name);
    saveRecords(this.records);
    return true;
  }

  // Driving School ends without a podium or rewards.
  onSchoolComplete() {
    this.audio.stopEngine();
    this.menuOpen = false;
    this.hud.show(false);
    this.applyControls();
    this.audio.play('finish');
    this.ui.results({
      title: 'Lap done!', sub: 'Driving School',
      html: '<p class="car-tip">Practice laps pay nothing and cost nothing. Come back any time from the Career or Settings.</p>',
      buttons: [['school', 'Again', 'alt'], ['schoolout', 'Done', 'hot']],
    });
  }

  // ---------------- career ----------------
  // Leave a race from the pause menu: career players go back to the hub.
  quitRace() {
    if (this.gp) clearCup();
    if (this.careerRun || (this.schoolRun && this.schoolFrom === 'career')) this.openCareer();
    else this.toTitle();
  }

  openCareer(garage = false) {
    this.paused = false;
    this.menuOpen = false;
    this.gp = null;
    this.careerRun = null;
    this.dailyRun = null;
    this.audio.stopEngine();
    this.audio.setTempo(1);
    this.hud.show(false);
    this.releaseWake();
    saveCareer(this.career);
    if (!this.race || this.race.mode !== 'demo') this.disposeRace();
    this.applyControls();
    if (garage === 'workshop') this.careerUI.openWorkshop();
    else if (garage) this.careerUI.openGarage();
    else this.careerUI.open();
  }

  // First run: the tilt step (or the keyboard on a computer), then the story.
  startIntro() {
    this.ui.intro(() => this.openCareer());
  }

  resetCareer() {
    clearCareer();
    clearCup();
    this.career = newCareer();
    this.careerUI.ci = null;
    this.careerUI.league = false;
  }

  startCareerEvent(evId, resume = null) {
    const c = this.career;
    const { ev, chapter } = eventById(evId);
    const player = c.racer;
    const rival = rivalFor(c, chapter);
    const lo = playerLoadout(c);
    // A League event may set its own speed class (Gold medal times are Zoom class) and a Daily-style twist.
    const cls = ev.cls || chapter.cls, mods = modOf(ev);
    // Track events: the story decides (evPlan); a retry gets a new seed, a replay of one attempt does not.
    const plan = evPlan(ev, chapter);
    this.evTries = this.evTries || {};
    const attempt = resume ? resume.attempt : (this.evTries[evId] || 0) + 1;
    this.evTries[evId] = Math.max(attempt, this.evTries[evId] || 0);
    const base = {
      trackId: ev.track, reverse: !!ev.rev, player, speedClass: cls, difficulty: chapter.diff, playerLoadout: lo, careerEv: ev, laps: ev.laps || 0, mods,
      evMode: plan.mode, evOnly: plan.only, evSeed: plan.mode === 'off' ? 0 : evSeedFor(evId, attempt),
    };
    this.careerRun = { evId, attempt };
    if (ev.type === 'cup') {
      this.gp = {
        cup: { id: ev.id, name: ev.title }, tracks: ev.tracks, reverse: false, index: 0, points: {}, speedClass: cls, player, careerEv: ev, wins: 0, gems: 0,
      };
      this._gpField(this.gp, [rival, ...(chapter.field || [])], resume);
      const others = this.gp.field.filter((id) => id !== player);
      this.gp.extra = { difficulty: chapter.bossDiff, playerLoadout: lo, loadoutsById: aiLoadouts(chapter, others, rival), careerEv: ev, mods, evMode: plan.mode, evOnly: plan.only };
      this.startGPRace();
    } else if (ev.type === 'time') {
      this.startRace({ ...base, mode: 'tt' });
    } else if (ev.type === 'battle') {
      // Balloon Battle: the rival and the returning racers first, spread round the arena.
      const all = this.makeGrid(player, null, [rival, ...(chapter.field || [])]).filter((id) => id !== player);
      const others = [rival, ...all.filter((id) => id !== rival)].slice(0, BATTLE_FIELD - 1);
      const grid = [...others.slice(0, 2), player, ...others.slice(2)];
      this.startRace({ ...base, mode: 'battle', reverse: false, grid, loadoutsById: aiLoadouts(chapter, others, rival) });
    } else if (ev.type === 'duel') {
      this.startRace({ ...base, mode: 'quick', grid: [rival, player], difficulty: chapter.bossDiff, loadoutsById: aiLoadouts(chapter, [rival], rival) });
    } else {
      const grid = this.makeGrid(player, null, chapter.league ? [rival, ...(chapter.field || [])] : [rival]);
      this.startRace({ ...base, mode: 'quick', grid, loadoutsById: aiLoadouts(chapter, grid.filter((id) => id !== player), rival) });
    }
  }

  onCareerComplete(race, rows) {
    const me = rows.find((r) => r.isPlayer);
    const { ev } = eventById(this.careerRun.evId);
    const res = { place: me.place, finished: me.finished, time: me.time, gems: (race.player && race.player.gemsGot) || 0, balloons: me.balloons || 0 };
    // Lead over the next racer (duels and "win by" stars).
    const next = rows.find((r) => r.place === me.place + 1);
    res.margin = me.place === 1 && next && !race.battle ? next.time - me.time : 0;
    const out = applyResult(this.career, ev.id, res);
    this.pendingStories.push(...out.stories);
    const rw = this.profileAward(race, me, { coins: 0, xpBonus: out.pass ? 50 : 0 });
    let extra = '';
    if (ev.type === 'time') extra = `<div class="big-msg"><em>${fmtTime(me.time)}</em></div><div class="car-goal">Target ${fmtTime(ev.target)}</div>`;
    const cell = (r) => (race.battle ? this.ui.battleCell(r) : `<span></span><span class="pts">${fmtTime(r.time)}</span>`);
    const rowsHtml = ev.type === 'time' ? '' : `<div class="results">${rows.map((r) => this.ui.row(r, cell(r))).join('')}</div>`;
    this.careerUI.results(out, rw + rowsHtml, extra);
  }

  onCareerCupFinal(table, me) {
    const gp = this.gp;
    const res = { place: me.place, wins: gp.wins || 0, gems: gp.gems || 0, finished: true };
    const out = applyResult(this.career, gp.careerEv.id, res);
    this.pendingStories.push(...out.stories);
    if (me.place === 1) addToSet(this.career, 'cups', gp.careerEv.id);
    const rw = this.rewardsFinish(grant(this.career, 0, me.place <= 3 ? 200 : 60));
    this.audio.play(me.place === 1 ? 'finish' : 'lose');
    const trophy = me.place === 1 ? '🏆' : me.place === 2 ? '🥈' : me.place === 3 ? '🥉' : '🏁';
    const rowsHtml = `<div class="trophy">${trophy}</div><div class="results">${table.map((r) => this.ui.row(r, `<span></span><span class="pts">${r.pts}</span>`)).join('')}</div>`;
    this.gp = null;
    this.careerUI.results(out, rw + rowsHtml);
  }

  // ---------------- multiplayer ----------------
  openMultiplayer() {
    if (!NetSession.supported()) {
      this.ui.lobby('start', 'Online races need the full game page (open it in Safari, not inside another app).');
      return;
    }
    this.ui.lobby(this.session ? 'room' : 'start');
  }

  // An invite link (#join=CODE) opens the lobby with the code typed in. It never joins by itself.
  checkInvite() {
    const m = /^#join=([A-Za-z0-9]{1,8})$/.exec(location.hash);
    if (!m) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* keep the hash */ }
    this.openMultiplayer();
    document.getElementById('join-code').value = m[1].toUpperCase();
    document.getElementById('lobby-error').textContent = 'Check your name, then tap Join.';
  }

  async copyInvite() {
    const ses = this.session;
    if (!ses || !ses.code) return;
    const url = `${location.origin}${location.pathname}#join=${ses.code}`;
    const btn = document.querySelector('#lobby-buttons [data-go="invite"]');
    const say = (t) => { if (btn) { btn.textContent = t; setTimeout(() => { btn.textContent = 'Copy invite link'; }, 1800); } };
    try {
      await navigator.clipboard.writeText(url);
      say('Link copied ✓');
    } catch (e) {
      const w = document.getElementById('lobby-ws');
      w.textContent = 'Copy this link: ';
      const inp = document.createElement('input');
      inp.readOnly = true; inp.value = url; inp.className = 'chal-link';
      inp.addEventListener('focus', () => inp.select());
      w.appendChild(inp);
    }
  }

  onLobbyAction(action) {
    if (action === 'host') this.hostMP();
    else if (action === 'join') this.joinMP(document.getElementById('join-code').value.trim());
    else if (action === 'leave') this.leaveMP();
    else if (action === 'invite') this.copyInvite();
    else if (action === 'char') { this.ui.mode = 'mp'; this.ui.charSelect(); }
    else if (action === 'start') this.startMP();
  }

  _wireSession(ses) {
    ses.onLobby = () => {
      if (this.ui.current === 'lobby') this.ui.renderLobby();
      if (ses.isGuest && this.ui.current === 'lobby') this.previewTrack(ses.lobby.track, ses.lobby.reverse);
    };
    ses.onClosed = (reason) => {
      const inRace = this.race && this.race.mode === 'mp';
      this.session = null;
      ses.close();
      if (inRace) this.toTitle();
      this.ui.lobby('start', reason || 'Disconnected.');
    };
    ses.onError = (e) => {
      const msg = ((e && e.message) || 'Connection problem.').slice(0, 140);
      if (this.ui.current === 'lobby' && !ses.players.length) this.ui.lobby('start', msg);
      else if (performance.now() - (this._netErrAt ?? -1e9) > 8000) { // say it, but not every frame
        this._netErrAt = performance.now();
        if (this.ui.current === 'lobby') document.getElementById('lobby-error').textContent = msg;
        else this.hud.toast(`Connection problem: ${msg}`);
      }
    };
    ses.onStart = (cfg) => this.startNetRace(cfg);
    ses.onToLobby = () => this.returnToLobbyView();
  }

  // Tear down any half-open session (a double tap on Host/Join used to leave
  // an orphaned connection behind, which showed up as an extra idle player).
  _resetSession() {
    if (this.session) {
      const old = this.session;
      this.session = null;
      old.close();
    }
  }

  async hostMP() {
    if (this._netBusy) return;
    this._netBusy = true;
    try {
      await this._hostMP();
    } finally {
      this._netBusy = false;
    }
  }

  async joinMP(code) {
    if (this._netBusy) return;
    this._netBusy = true;
    try {
      await this._joinMP(code);
    } finally {
      this._netBusy = false;
    }
  }

  async _hostMP() {
    this._resetSession();
    this.ui.lobby('start', 'Creating a room…');
    const ses = new NetSession(this);
    this._wireSession(ses);
    try {
      await ses.host(this.menuChar(), this.settings.name, { ...lookOf(this.career), body: this.menuLoadout().body });
    } catch (e) {
      ses.close();
      this.ui.lobby('start', `Could not create a room: ${(e && e.message) || e}. Check your internet connection.`);
      return;
    }
    this.session = ses;
    ses.lobby = { track: this.settings.track, reverse: false, speedClass: this.settings.speedClass, difficulty: this.settings.difficulty, ai: true };
    this.ui.lobby('room');
    this.previewTrack(ses.lobby.track, false);
  }

  async _joinMP(code) {
    if (!/^[A-Za-z0-9]{4}$/.test(code)) {
      this.ui.lobby('start', 'Type the 4-letter code shown on the host\'s phone.');
      return;
    }
    this._resetSession();
    this.ui.lobby('start', 'Connecting…');
    const ses = new NetSession(this);
    this._wireSession(ses);
    try {
      await ses.join(code, this.menuChar(), this.settings.name, { ...lookOf(this.career), body: this.menuLoadout().body });
    } catch (e) {
      ses.close();
      this.ui.lobby('start', (e && e.message) || 'Could not connect.');
      return;
    }
    this.session = ses;
    this.ui.lobby('room');
  }

  mpCharDone() {
    if (this.session) this.session.pickChar(this.menuChar());
    this.returnToLobbyView();
  }

  returnToLobbyView() {
    this.menuOpen = false;
    this.hud.show(false);
    this.audio.stopEngine();
    this.audio.setTempo(1);
    if (!this.session) { this.toTitle(); return; }
    this.ui.lobby('room');
    this.previewTrack(this.session.lobby.track, this.session.lobby.reverse);
    this.applyControls();
  }

  backToLobby() {
    const ses = this.session;
    if (!ses) { this.toTitle(); return; }
    ses.inRace = false;
    if (ses.isHost) ses.send({ t: 'toLobby' });
    ses.race = null;
    this.returnToLobbyView();
  }

  leaveMP() {
    const ses = this.session;
    this.session = null;
    if (ses) ses.close();
    this.menuOpen = false;
    this.toTitle();
  }

  startMP() {
    const ses = this.session;
    if (!ses || !ses.isHost || ses.players.length < 2) return;
    const L = ses.lobby;
    // Only players we've heard from recently get a kart.
    const now = performance.now();
    const humans = ses.players.filter((p) => p.id === 'host' || now - (ses.seen.get(p.id) ?? -1e9) < 5000).map((p) => ({ id: p.id, char: p.char, nick: p.nick || p.name, look: p.look || null }));
    if (humans.length < 2) return;
    const taken = new Set(humans.map((h) => h.char));
    // A battle arena takes a smaller field than a race.
    const arena = !!trackById(L.track).arena;
    const field = arena ? BATTLE_FIELD : 8;
    const ai = L.ai ? shuffle(CHARACTERS.map((c) => c.id).filter((id) => !taken.has(id))).slice(0, Math.max(0, field - humans.length)) : [];
    // Computer racers start in front, humans in shuffled slots at the back.
    const grid = [...ai];
    const hs = shuffle(humans.slice());
    const slots = [];
    for (const h of hs) { slots.push({ id: h.id, slot: grid.length, nick: h.nick, look: h.look }); grid.push(h.char); }
    // Track events: the host's setting and one seed; every phone computes the same schedule from them.
    const ru = cleanRules(L);
    const evMode = EV_MODES.includes(ru.ev) ? ru.ev : EV_MODES.includes(this.settings.trackEvents) ? this.settings.trackEvents : 'normal';
    const cfg = { trackId: L.track, reverse: arena ? false : L.reverse, speedClass: L.speedClass, difficulty: L.difficulty, grid, humans: slots, evMode, evSeed: Math.floor(Math.random() * EV_SEED_MAX), laps: arena ? 0 : ru.laps, items: arena ? 'all' : ru.items };
    ses.inRace = true;
    ses.send({ t: 'start', cfg });
    this.startNetRace(cfg);
    const waiting = new Set(humans.filter((h) => h.id !== 'host').map((h) => h.id));
    let went = false;
    const go = () => {
      if (went || !this.race || this.race.mode !== 'mp') return;
      went = true;
      ses.send({ t: 'go' });
      this.race.netGo();
    };
    ses.onReady = (id) => { waiting.delete(id); if (!waiting.size) go(); };
    setTimeout(go, 8000);
  }

  startNetRace(cfg) {
    const ses = this.session;
    if (!ses) return;
    const me = ses.isHost ? 'host' : ses.meId;
    const mine = cfg.humans.find((h) => h.id === me);
    if (!mine) return;
    clearTimeout(this._prevT);
    this.disposeRace();
    this.paused = false;
    this.menuOpen = false;
    this.gp = null;
    const def = trackById(cfg.trackId);
    this.race = new Race(this, {
      mode: 'mp', trackDef: def, reverse: cfg.reverse, grid: cfg.grid, speedClass: cfg.speedClass, difficulty: cfg.difficulty,
      playerLoadout: this.menuLoadout(true), // your own kart only: each phone simulates its own
      laps: cfg.laps || def.laps || 3, itemSet: cfg.items, xpScale: lapsXp(cfg.laps, def.laps), net: ses, playerSlot: mine.slot, humans: ses.isHost ? cfg.humans.filter((h) => h.id !== 'host') : [],
      humanSlots: cfg.humans.map((h) => h.slot),
      nicks: Object.fromEntries(cfg.humans.map((h) => [h.slot, cleanNick(h.nick)])),
      looks: Object.fromEntries(cfg.humans.map((h) => [h.slot, cleanLook(h.look)])),
      evMode: cfg.evMode, evSeed: cfg.evSeed, // checked by validStart (net.js) on a guest
    });
    ses.race = this.race;
    this.race.setSize(this.w, this.h, this.pr);
    this._precompile();
    this.view = this.race;
    this.ui.hideAll();
    this.hud.reset(this.race);
    this.hud.show(true);
    this.hud.hint('Get ready…', 3);
    this.schoolRun = false;
    this.coach.start(this.race);
    this.input.resetButtons();
    this.applyControls();
    this.audio.unlock();
    this.audio.startEngine();
    this.audio.setTempo(1);
    this.audio.playSong(def.music, def.theme);
    this._tiltChecked = false;
    this.requestWake();
    if (ses.isGuest) ses.send({ t: 'ready' });
  }

  // ---------------- loop ----------------
  loop(now) {
    requestAnimationFrame(this.loop);
    try {
      this._frame(now);
    } catch (e) {
      this.onCrash(e);
    }
  }

  // Something threw. One slip is let go; a few within seconds stop the game behind the
  // error screen (Back to menu, and the error text to copy for a report).
  onCrash(err, counts = true) {
    if (!this.ui || this.ui.current === 'oops') return;
    console.error(err);
    this.lastError = `${VERSION} · ${platformName}\n${String((err && err.stack) || err).slice(0, 1500)}`;
    if (!counts) return;
    const now = performance.now();
    if (now - (this._errAt ?? -1e9) > 5000) this._errN = 0;
    this._errAt = now;
    if (++this._errN < 3) return;
    this.paused = true;
    try { this.audio.stopEngine(); this.hud.show(false); } catch (e) { /* the screen matters more */ }
    this.ui.oops(this.lastError);
  }

  // Back to menu from the error screen, letting go of whatever race broke.
  recover() {
    this._errN = 0;
    this.menuOpen = false;
    const r = this.race;
    this.race = null;
    this.view = null;
    try { if (r) r.dispose(); } catch (e) { /* half broken: drop it */ }
    if (this.session) this.leaveMP();
    else this.toTitle();
  }

  _frame(now) {
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);

    this._pollPad();
    if (this.photo) this._photoFrame(dt);
    else if (!this.paused && this.view) {
      this.renderer.info.reset();
      // Hit-stop slows only the local simulation step, for a moment.
      let sim = dt;
      if (this.hitStopT > 0) { this.hitStopT -= dt; sim = dt * 0.15; } else if (this.hitStopCool > 0) this.hitStopCool -= dt;
      this.view.update(sim);
      this.coach.tick(dt);
      this._checkTilt();
      this._frameStats(dt);
      // The menu's demo race draws every other frame: half the GPU cost behind a menu. Races draw every frame.
      this._drawDt = (this._drawDt || 0) + dt;
      if (!this._menuDemo() || (this._demoOdd = !this._demoOdd)) {
        if (this.post.active) this.post.render(this.view.scene, this.view.camera, this.view.grade, this._drawDt);
        else this.renderer.render(this.view.scene, this.view.camera);
        this._drawDt = 0;
      }
    }
    this.ui.tick(dt);
    this.wheelHost.tick(dt);
    this.wheelPad.tick(dt);
  }

  // ---------------- photo mode ----------------
  // From the pause menu (single player only): the HUD goes away, the race stays frozen and the camera orbits the
  // player's kart (drag, or pinch and scroll to zoom). Save PNG downloads what the canvas shows.
  photoMode() {
    const r = this.race, k = r && r.player;
    if (!k || r.mode === 'demo' || r.mode === 'mp' || this.session || !this.paused) return;
    const c = new THREE.Vector3(k.pos.x, k.pos.y + 1.2, k.pos.z);
    const off = r.camera.position.clone().sub(c);
    const d = off.length() || 8;
    this.photo = { c, dist: clamp(d, 3, 40), yaw: Math.atan2(off.x, off.z), pitch: clamp(Math.asin(off.y / d), 0.03, 1.4), save: false };
    this.ui.hideAll();
    this.hud.show(false);
    const el = $('photo');
    el.hidden = false;
    const hint = $('photo-hint');
    hint.style.animation = 'none';
    void hint.offsetWidth;
    hint.style.animation = '';
    if (!this._photoBound) {
      this._photoBound = true;
      const ptr = new Map();
      let pinch = 0;
      el.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.photo-bar')) return;
        ptr.set(e.pointerId, [e.clientX, e.clientY]);
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        el.classList.add('drag');
        pinch = 0;
      });
      el.addEventListener('pointermove', (e) => {
        const P = this.photo, prev = ptr.get(e.pointerId);
        if (!P || !prev) return;
        const cur = [e.clientX, e.clientY];
        ptr.set(e.pointerId, cur);
        if (ptr.size === 1) {
          P.yaw -= (cur[0] - prev[0]) * 0.008;
          P.pitch = clamp(P.pitch + (cur[1] - prev[1]) * 0.006, 0.03, 1.4);
        } else if (ptr.size === 2) {
          const [a, b] = [...ptr.values()];
          const dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (pinch) P.dist = clamp(P.dist * (pinch / dd), 3, 40);
          pinch = dd;
        }
      });
      const up = (e) => { ptr.delete(e.pointerId); pinch = 0; if (!ptr.size) el.classList.remove('drag'); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.photo) this.photo.dist = clamp(this.photo.dist * Math.exp(e.deltaY * 0.0012), 3, 40); }, { passive: false });
      $('photo-save').addEventListener('click', () => { if (this.photo) this.photo.save = true; });
      $('photo-done').addEventListener('click', () => this.photoDone());
    }
  }

  photoDone() {
    if (!this.photo) return;
    this.photo = null;
    $('photo').hidden = true;
    this.hud.show(true);
    this.ui.show('pause');
  }

  _photoFrame(dt) {
    const P = this.photo, cam = this.race.camera, cp = Math.cos(P.pitch);
    cam.position.set(P.c.x + Math.sin(P.yaw) * cp * P.dist, P.c.y + Math.sin(P.pitch) * P.dist, P.c.z + Math.cos(P.yaw) * cp * P.dist);
    cam.lookAt(P.c);
    if (this.post.active) this.post.render(this.view.scene, cam, this.view.grade, dt);
    else this.renderer.render(this.view.scene, cam);
    if (P.save) {
      P.save = false;
      // Straight after the draw, while the canvas still holds the frame.
      this.canvas.toBlob((blob) => {
        if (!blob) { this.hud.toast('Could not save the picture'); return; }
        const a = document.createElement('a'), url = URL.createObjectURL(blob);
        a.href = url;
        a.download = `zoomies-${this.race.trackDef.id}-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }, 'image/png');
    }
  }

  // Controllers work the menus too: A = the hot button, B = back, Start = pause.
  _pollPad() {
    const inp = this.input;
    inp.pollPad();
    const E = inp.padEdges;
    if (!E.a && !E.b && !E.start && !E.nav) return;
    const scr = document.querySelector('#ui > .screen:not([hidden])');
    const key = (code) => this.onKey({ code, target: document.body, preventDefault() {} });
    if (E.start) key('Escape');
    else if (scr && E.nav) {
      if (!nudge(document.activeElement, E.nav)) moveFocus(scr, E.nav);
    } else if (scr && E.a) key('Enter');
    else if (scr && E.b) key('Escape');
  }

  _checkTilt() {
    const r = this.race;
    if (!r || r.mode === 'demo' || this._tiltChecked || r.state !== 'race' || r.raceTime < 2.5) return;
    this._tiltChecked = true;
    if (isTouch && this.settings.steering === 'tilt' && !this.input.tiltLive) {
      this.settings.steering = 'touch';
      saveSettings(this.settings);
      this.applyControls();
      this.hud.toast('No tilt sensor: touch steering on');
      this.hud.hint('Drag on the left side of the screen to steer', 4);
    }
  }

  _menuDemo() {
    return !!this.race && this.view === this.race && this.race.mode === 'demo';
  }

  _frameStats(dt) {
    this.ft += (dt - this.ft) * 0.08;
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      if (this.settings.showFps) {
        const info = this.renderer.info.render;
        this.hud.fps(`${Math.round(this.fpsFrames / this.fpsTime)} fps · ${this.pr.toFixed(2)}x · ${info.calls} calls · ${(info.triangles / 1000).toFixed(0)}k tris`);
      }
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
    // Dynamic resolution. Low Power Mode caps Safari at 30 fps; a steady
    // 30 fps cadence is treated as the target so we don't blur the picture
    // for nothing. It holds still behind a menu (the demo draws every other frame
    // there), and it stops hunting: a level that was too slow twice in one race is
    // not tried again in that race, and no step up comes after 3 changes in a minute
    // (each change reallocates the render targets).
    if (this._menuDemo()) return;
    if (this._drRace !== this.race) { this._drRace = this.race; this.prFail = {}; }
    this.drClock = (this.drClock || 0) + dt;
    this.prChanges = (this.prChanges || []).filter((t) => t > this.drClock - 60);
    this.dtHist = this.dtHist || [];
    this.dtHist.push(dt);
    if (this.dtHist.length > 90) this.dtHist.shift();
    if (this.dtHist.length === 90 && this.fpsFrames === 0) {
      const sorted = this.dtHist.slice().sort((a, b) => a - b);
      const med = sorted[45];
      const spread = sorted[80] - sorted[10];
      if (med > 0.03 && med < 0.037 && spread < 0.004) this.capped = true;
      else if (med < 0.022) this.capped = false;
    }
    const target = this.capped ? 1 / 30 : 1 / 60;
    if (this.blockRaise > 0) this.blockRaise -= dt;
    this.drTimer += dt;
    if (this.ft > target * 1.18) {
      this.goodTime = 0;
      if (this.drTimer > 1.2 && this.pr > this.minPR + 0.01) {
        const k = this.pr.toFixed(2);
        this.prFail[k] = (this.prFail[k] || 0) + 1;
        this.prChanges.push(this.drClock);
        this.pr = Math.max(this.minPR, this.pr - (this.ft > target * 1.5 ? 0.3 : 0.15));
        this.drTimer = 0;
        this.blockRaise = 15;
        this.resize();
      }
    } else if (this.ft < target * 1.05) {
      this.goodTime += dt;
      const up = Math.min(this.maxPR, this.pr + 0.15);
      if (this.goodTime > 4 && this.blockRaise <= 0 && this.pr < this.maxPR - 0.01 && (this.prFail[up.toFixed(2)] || 0) < 2 && this.prChanges.length < 3) {
        this.prChanges.push(this.drClock);
        this.pr = up;
        this.goodTime = 0;
        this.drTimer = 0;
        this.resize();
      }
    }
  }
}

function boot() {
  try {
    window.zoomies = new App();
  } catch (e) {
    console.error(e, e.stack);
    const m = $('loading-msg');
    if (m) m.textContent = `Could not start: ${e.message}. Try reloading.`;
  }
}

const fontsReady = document.fonts && document.fonts.load ? Promise.race([
  Promise.all([document.fonts.load('40px Bungee'), document.fonts.load('700 16px "Baloo 2"')]),
  new Promise((r) => setTimeout(r, 1500)),
]) : Promise.resolve();
fontsReady.then(boot, boot);

