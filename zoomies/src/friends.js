import { TRACKS, trackById } from './tracks.js';
import { cleanNick } from './nametags.js';
import { store } from './ledger.js';
import { fmtTime } from './util.js';
import { MAX_FRAG, decodeChallenge } from './ghostlink.js';
import { loadGhost } from './ghost.js';

// The Friends board: every valid "beat my ghost" link this device has opened is kept in a short
// list (the challenger's name, the track and their time, plus the link itself so you can race
// them again). It lives only on this device (not in saves, syncs or backups) under one storage
// key. Links and stored entries are hostile input: every field is checked on the way in and
// again on the way out of storage, and a bad one is dropped, never an exception.
//   entry = { n: name, k: track id, r: 0|1 reverse, t: seconds, x: speed class, f: 'ch=...' link text, at: ms }

const KEY = 'zoomies.friends.v1';
export const MAX_FRIENDS = 30;
const IDS = new Set(TRACKS.map((t) => t.id));
const CLASSES = ['chill', 'zoom', 'turbo'];
const FRAG = /^ch=[A-Za-z0-9_-]+$/; // base64url after the prefix, nothing else
const trackName = (id) => trackById(id).name;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// One entry from anywhere (storage, a decoded link): a clean copy, or null.
export function cleanFriend(e) {
  if (!isObj(e)) return null;
  if (typeof e.k !== 'string' || !IDS.has(e.k)) return null;
  if (typeof e.t !== 'number' || !Number.isFinite(e.t) || e.t < 5 || e.t > 3600) return null;
  if (typeof e.f !== 'string' || e.f.length < 6 || e.f.length > MAX_FRAG || !FRAG.test(e.f)) return null;
  const at = typeof e.at === 'number' && Number.isFinite(e.at) ? Math.min(1e14, Math.max(0, Math.round(e.at))) : 0;
  return {
    n: cleanNick(typeof e.n === 'string' ? e.n : '') || 'A friend', k: e.k, r: e.r === 1 ? 1 : 0, t: +e.t.toFixed(2),
    x: CLASSES.includes(e.x) ? e.x : 'zoom', f: e.f, at,
  };
}

const same = (a, b) => a.k === b.k && a.r === b.r && a.n.toLowerCase() === b.n.toLowerCase();

// A whole list: only valid entries, the quickest per (name, track, direction), newest first, at most MAX_FRIENDS.
export function cleanFriends(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list.slice(0, 500) : []) {
    const e = cleanFriend(raw);
    if (!e) continue;
    const i = out.findIndex((o) => same(o, e));
    if (i < 0) out.push(e);
    else if (e.t < out[i].t) out[i] = e;
  }
  out.sort((a, b) => b.at - a.at);
  return out.slice(0, MAX_FRIENDS);
}

// Add a challenge (decoded: { name, trackId, reverse, time, speedClass }, with its link text `frag`) to a list.
// A friend's slower time on a track already listed changes nothing; a faster one replaces it.
export function addFriend(list, c, frag, now = Date.now()) {
  const e = cleanFriend({ n: c.name, k: c.trackId, r: c.reverse ? 1 : 0, t: c.time, x: c.speedClass, f: frag, at: now });
  if (!e) return { list: cleanFriends(list), added: null };
  const had = list.find((o) => same(o, e));
  if (had && had.t <= e.t) return { list: cleanFriends(list), added: null };
  return { list: cleanFriends([e, ...list.filter((o) => !same(o, e))]), added: e };
}

export function loadFriends() {
  try { return cleanFriends(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { return []; }
}

export function saveFriends(list) {
  return store(KEY, JSON.stringify(cleanFriends(list)), 'friends');
}

export const friendKey = (e) => e.k + (e.r ? '-r' : '');

// The text that goes with a reply link: your time against theirs.
export function replyText(f, mine, trackName) {
  const m = fmtTime(mine).replace(/^0:/, ''), t = fmtTime(f.t).replace(/^0:/, '');
  const where = `${trackName}${f.r ? ' (reverse)' : ''}`;
  if (mine < f.t) return `I beat your ${t} on ${where} with ${m}. Beat my ghost in Zoomies!`;
  if (mine === f.t) return `Dead heat with your ${t} on ${where}! Beat my ghost in Zoomies!`;
  return `Your ${t} on ${where} is still ahead of my ${m}. Beat my ghost in Zoomies!`;
}

// Read a stored entry's link again (it is checked like any link); null if it no longer holds up.
export const decodeFriend = (e) => decodeChallenge(`#${e.f}`);

// ---------------- the screen ----------------
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class Friends {
  constructor(app) {
    this.app = app;
    this.list = loadFriends();
    $('friends-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-fr]');
      if (!b) return;
      this.app.audio.play('ui');
      const f = this.list[+b.dataset.i];
      if (f) this[b.dataset.fr](f);
    });
  }

  // A challenge link was opened: remember who sent it. Returns true when the board changed.
  receive(c, frag) {
    this.list = loadFriends();
    const r = addFriend(this.list, c, frag);
    if (!r.added) return false;
    this.list = r.list;
    saveFriends(this.list);
    return true;
  }

  open() {
    this.list = loadFriends();
    this.render();
    this.app.ui.show('friends');
  }

  render() {
    const recs = this.app.records;
    $('friends-count').textContent = `${this.list.length} of ${MAX_FRIENDS}`;
    $('friends-msg').textContent = '';
    $('friends-list').innerHTML = this.list.length ? this.list.map((f, i) => {
      const mine = recs[friendKey(f)] && recs[friendKey(f)].tt;
      const diff = mine ? mine - f.t : 0;
      const you = mine ? `You ${fmtTime(mine).replace(/^0:/, '')} <b class="${diff <= 0 ? 'up' : 'dn'}">${diff <= 0 ? '' : '+'}${diff.toFixed(2)}</b>` : 'Not raced yet';
      return `<div class="frow"><span class="fn"><b>${esc(f.n)}</b><small>${esc(trackName(f.k))}${f.r ? ' ⟲' : ''}</small></span><span class="ft">${fmtTime(f.t).replace(/^0:/, '')}<small>${you}</small></span>`
        + `<button class="btn small hot" data-fr="race" data-i="${i}">Race</button><button class="btn small sky" data-fr="reply" data-i="${i}" aria-label="Reply to ${esc(f.n)} with your time">Reply</button></div>`;
    }).join('') : '<p class="lobby-note">No challenges yet. When a friend sends you a beat-my-ghost link and you open it, they land here, so you can race them again and send your time back.</p>';
  }

  // Race their ghost again (the stored link is checked once more, like any link).
  async race(f) {
    const c = await decodeFriend(f);
    if (!c) {
      this.list = this.list.filter((o) => o !== f);
      saveFriends(this.list);
      this.render();
      $('friends-msg').textContent = 'That challenge was damaged, so it was removed.';
      return;
    }
    this.app.challenge = c;
    this.app.startChallenge();
  }

  // Share your own best ghost on that track against theirs (the same link as "Challenge a friend").
  async reply(f) {
    const key = friendKey(f);
    const g = loadGhost(key);
    const say = (t) => { $('friends-msg').textContent = t; };
    if (!g) { say(`Race ${trackName(f.k)} first: you need a time to reply with.`); return; }
    await this.app.shareGhost({ trackId: f.k, reverse: !!f.r, speedClass: 'zoom', text: replyText(f, g.time, trackName(f.k)), say });
  }
}
