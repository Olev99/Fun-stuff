import * as THREE from 'three';
import { kartGeometry, wheelGeometry, bodyById } from './karts.js';
import { charById } from './characters.js';
import { pbrMat } from './util.js';
import { hatById } from './cosmetics.js';
import { store } from './ledger.js';

// Time trial ghosts: your best run on each track (and direction) is recorded
// at 10 samples a second, saved on the phone and replayed as a see-through
// kart next time. Positions are stored as 16-bit integers (5 cm steps).

const KEY = 'zoomies.ghost.v1.';
const HZ = 10;
const POS = 20, YAW = 5000;

function wrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function toB64(i16) {
  const u8 = new Uint8Array(i16.buffer, i16.byteOffset, i16.byteLength);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(b64) {
  const s = atob(b64);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return new Int16Array(u8.buffer);
}

// The recorder stops after 12 minutes; that bounds a real ghost's size.
const MAX_SAMPLES = 4 * HZ * 60 * 12 + 4;
const MAX_B64 = Math.ceil((MAX_SAMPLES * 2) / 3) * 4;

// Check a saved (or synced) ghost's JSON. Returns the ghost with its decoded
// samples, or null for anything that isn't a well-formed ghost.
export function parseGhost(raw) {
  try {
    const g = typeof raw === 'string' ? JSON.parse(raw) : null;
    if (!g || typeof g !== 'object' || !Number.isFinite(g.time) || g.time <= 0 || g.time > 86400) return null;
    if (typeof g.data !== 'string' || g.data.length > MAX_B64) return null;
    if (g.splits != null && !(Array.isArray(g.splits) && g.splits.length <= 100 && g.splits.every((v) => v === null || Number.isFinite(v)))) return null;
    for (const k of ['char', 'body', 'paint', 'hat']) if (g[k] != null && typeof g[k] !== 'string') return null;
    g.samples = fromB64(g.data); // throws on bad base64 or an odd byte count
    return g.samples.length >= 8 && g.samples.length % 4 === 0 ? g : null;
  } catch (e) {
    return null;
  }
}

// The fields a ghost is stored with (drops anything else a synced copy carried).
// `at`: when it was saved here, so the oldest ghosts make room first when storage is full (ledger.js store).
export const ghostJSON = (g) => JSON.stringify({ time: g.time, splits: g.splits, char: g.char, body: g.body, paint: g.paint ?? null, hat: g.hat ?? null, data: g.data, at: Number.isFinite(g.at) ? g.at : 0 });

export function loadGhost(key) {
  try {
    return parseGhost(localStorage.getItem(KEY + key));
  } catch (e) {
    return null;
  }
}

export class GhostRecorder {
  constructor() {
    this.buf = [];
    this.next = 0;
  }

  sample(time, k) {
    if (time < this.next || this.buf.length > 4 * HZ * 60 * 12) return;
    this.next += 1 / HZ;
    const clamp16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));
    this.buf.push(clamp16(k.pos.x * POS), clamp16(k.pos.y * POS), clamp16(k.pos.z * POS), clamp16(wrap(k.yaw + k.visualYaw) * YAW));
  }

  // This run as a ghost object, without saving it anywhere (the pass-and-play party keeps its runs in memory).
  make(time, splits, kart) {
    return parseGhost(JSON.stringify({ time, splits, char: kart.ch.id, body: kart.bodyDef.id, paint: kart.paint || null, hat: (kart.look && kart.look.hat) || null, data: toB64(new Int16Array(this.buf)) }));
  }

  // Keep this run if it beats the saved ghost. Returns true when saved.
  save(key, time, splits, kart) {
    const old = loadGhost(key);
    if (old && old.time <= time) return false;
    const g = { time, splits, char: kart.ch.id, body: kart.bodyDef.id, paint: kart.paint || null, hat: (kart.look && kart.look.hat) || null, data: toB64(new Int16Array(this.buf)), at: Date.now() };
    return store(KEY + key, JSON.stringify(g), 'ghost');
  }
}

// The replayed kart: a translucent copy of the recorded kart.
export class GhostPlayer {
  constructor(scene, g, tint = '#bfeaff') {
    this.g = g;
    this.n = g.samples.length / 4;
    const ch = charById(g.char);
    const body = bodyById(g.body);
    const geo = kartGeometry(ch, { body: body.id, paint: g.paint, hat: typeof g.hat === 'string' ? hatById(g.hat).id : null });
    this.mat = pbrMat({ color: tint, transparent: true, opacity: 0.42, depthWrite: false });
    this.root = new THREE.Group();
    this.root.add(new THREE.Mesh(geo.chassis, this.mat));
    const drv = new THREE.Mesh(geo.driver, this.mat);
    drv.position.set(0, body.seat, 0);
    this.root.add(drv);
    this.wheelGeo = wheelGeometry(true);
    this.wheels = body.wheels.map((w) => {
      const m = new THREE.Mesh(this.wheelGeo, this.mat);
      m.position.set(w.x, w.y, w.z);
      m.scale.set(w.w, w.r, w.r);
      this.root.add(m);
      return m;
    });
    this.root.renderOrder = 2;
    this.root.traverse((o) => { o.renderOrder = 2; });
    scene.add(this.root);
    this.spin = 0;
    this._last = null;
    this.update(0);
  }

  update(time) {
    const s = this.g.samples;
    const f = time * HZ;
    if (f >= this.n - 1) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    const i = Math.max(0, Math.floor(f)), t = Math.max(0, f - i), j = i * 4, k = j + 4;
    const x = (s[j] + (s[k] - s[j]) * t) / POS;
    const y = (s[j + 1] + (s[k + 1] - s[j + 1]) * t) / POS;
    const z = (s[j + 2] + (s[k + 2] - s[j + 2]) * t) / POS;
    const a0 = s[j + 3] / YAW, a1 = s[k + 3] / YAW;
    const yaw = a0 + wrap(a1 - a0) * t;
    if (this._last) {
      const d = Math.hypot(x - this._last.x, z - this._last.z);
      if (d < 20) this.spin += d / 0.38;
    }
    this._last = { x, z };
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
    for (const w of this.wheels) w.rotation.x = this.spin;
  }

  dispose(scene) {
    scene.remove(this.root);
    this.mat.dispose();
  }
}
