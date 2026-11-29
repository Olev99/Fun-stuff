import { cleanNick } from './nametags.js';
import { CHARACTERS, charLocked } from './characters.js';
import { fmtTime } from './util.js';
import { trackById } from './tracks.js';

// Pass-and-play party: 2 to 4 people share one device. Each takes a turn on a
// Time-Trial-style run of the same track (Zoom speed, stock kart, no events) and
// every earlier run races along as a coloured ghost. Nothing is saved: no records,
// no medals, no ghost files (race.js `party`). The device's profile gets a little XP
// per run and no coins, like all quick play.

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const PARTY_COLORS = ['#ff5a5f', '#36a9ff', '#ffd23f', '#19e3b1'];
export const PARTY_XP_SCALE = 0.5; // a party run pays half a Time Trial's XP, so it is no better a farm than one

// The names typed in, cleaned: one line, short, never empty, never the same twice ("Sam", "Sam 2").
export function partyNames(names, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let s = cleanNick((names || [])[i]) || `Player ${i + 1}`;
    for (let k = 2; out.some((o) => o.toLowerCase() === s.toLowerCase()); k++) s = `${cleanNick((names || [])[i]).slice(0, 9) || `Player ${i + 1}`} ${k}`;
    out.push(s);
  }
  return out;
}

// A racer for each seat: the owner's pick first, then free starters nobody has yet.
export function partyRacers(first, n) {
  const free = CHARACTERS.filter((c) => !charLocked(c.id)).map((c) => c.id);
  const out = [first, ...free.filter((id) => id !== first)];
  return out.slice(0, n);
}

// Results, quickest first. runs: [{ name, time }]. Equal times (to a hundredth) share a rank;
// `gap` is the time behind the winner. Returns rows { i (turn), name, time, rank, gap }.
export function rankParty(runs) {
  const rows = runs.map((r, i) => ({ i, name: r.name, time: r.time })).filter((r) => Number.isFinite(r.time) && r.time > 0);
  rows.sort((a, b) => a.time - b.time || a.i - b.i);
  const cs = (t) => Math.round(t * 100);
  rows.forEach((r, k) => {
    r.rank = k && cs(r.time) === cs(rows[k - 1].time) ? rows[k - 1].rank : k + 1;
    r.gap = r.time - rows[0].time;
  });
  return rows;
}

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dot = (i) => `<i class="pdot" style="--c:${PARTY_COLORS[i]}"></i>`;

export class Party {
  constructor(app) {
    this.app = app;
    this.run = null; // the party being played: { n, names, chars, trackId, reverse, turn, runs }
    this.setup = { n: 2, names: ['', '', '', ''] };
    $('party-count').addEventListener('click', (e) => {
      const b = e.target.closest('[data-n]');
      if (!b) return;
      this.app.audio.play('select');
      this._readNames();
      this.setup.n = +b.dataset.n;
      this.render();
    });
  }

  open() {
    this.run = null;
    this.render();
    this.app.ui.show('party');
  }

  render() {
    const { n, names } = this.setup;
    $('party-count').innerHTML = [2, 3, 4].map((k) => `<button data-n="${k}" class="${k === n ? 'on' : ''}">${k} players</button>`).join('');
    $('party-names').innerHTML = [0, 1, 2, 3].map((i) => `<label class="party-name" ${i < n ? '' : 'hidden'}>${dot(i)}<input maxlength="12" value="${esc(names[i])}" placeholder="Player ${i + 1}" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" aria-label="Player ${i + 1} name"></label>`).join('');
  }

  _readNames() {
    document.querySelectorAll('#party-names input').forEach((el, i) => { this.setup.names[i] = cleanNick(el.value); });
  }

  action(a) {
    const ui = this.app.ui;
    if (a === 'back') this.app.toTitle();
    else if (a === 'next') { this._readNames(); ui.mode = 'party'; ui.trackSelect(); }
  }

  // The track screen's Race! button: the names and track are settled, play starts with player 1.
  begin() {
    const s = this.app.settings, { n } = this.setup;
    this.xp = 0;
    this.run = { n, names: partyNames(this.setup.names, n), chars: partyRacers(this.app.menuChar(), n), trackId: s.track, reverse: !!s.reverse, turn: 0, runs: [] };
    this.ready();
  }

  // Everyone races again on the same track, with fresh runs.
  rematch() {
    const r = this.run;
    if (!r) { this.open(); return; }
    this.xp = 0;
    this.run = { ...r, turn: 0, runs: [] };
    this.ready();
  }

  // The hand-over screen: whose turn it is and what they are chasing.
  ready() {
    const r = this.run, i = r.turn;
    const best = rankParty(r.runs)[0];
    const done = r.runs.map((x, k) => `<div class="res"><span class="p">${dot(k)}</span><span></span><span>${esc(x.name)}</span><span></span><span class="pts">${fmtTime(x.time)}</span></div>`).join('');
    this.app.ui.results({
      title: `${r.names[i]}, you're up!`,
      sub: `Party · player ${i + 1} of ${r.n} · ${this._track().name}${r.reverse ? ' (reverse)' : ''}`,
      html: `<div class="big-msg">${dot(i)} <em>${esc(r.names[i])}</em></div>
        <p class="lobby-summary" style="text-align:center;margin:8px 0">${best ? `Beat <b>${esc(best.name)}</b>'s ${fmtTime(best.time)}. Every earlier run drives along as a coloured ghost.` : 'You set the first time. Everyone after you chases it as a ghost.'}</p>
        ${done ? `<div class="results">${done}</div>` : ''}`,
      buttons: [['pquit', 'Quit party', 'ghost small'], ['pgo', `Go, ${esc(r.names[i])}!`, 'hot big']],
    });
  }

  _track() {
    return trackById(this.run.trackId);
  }

  go() {
    const r = this.run, i = r.turn;
    this.app.startRace({
      mode: 'tt', trackId: r.trackId, reverse: r.reverse, player: r.chars[i], speedClass: 'zoom', playerLoadout: { body: 'classic', paint: null },
      look: { hat: 'nohat', trail: 'classic', horn: 'beep', paint: 'stock' }, // everyone in the same plain kart: only the driving differs
      party: { name: r.names[i], turn: i, color: PARTY_COLORS[i], ghosts: r.runs.map((x, k) => ({ name: x.name, ghost: x.ghost, color: PARTY_COLORS[k] })) },
    });
  }

  // Called by main.onRaceComplete when a party turn ends.
  finished(race, rows) {
    const r = this.run, me = rows.find((x) => x.isPlayer);
    if (!r || !me || !race.partyRun) { this.app.toTitle(); return; }
    r.runs.push({ name: r.names[r.turn], time: me.time, ghost: race.partyRun });
    this.app.profileAward(race, me, { xpScale: PARTY_XP_SCALE }); // XP only: no coins, no medals, no records
    this.xp = (this.xp || 0) + ((this.app.lastAward && this.app.lastAward.xp) || 0);
    r.turn++;
    if (r.turn < r.n) this.ready();
    else this.results();
  }

  results() {
    const r = this.run;
    const rank = rankParty(r.runs);
    const medal = ['🥇', '🥈', '🥉'];
    const rowsHtml = rank.map((x) => `<div class="res${x.rank === 1 ? ' me' : ''}"><span class="p">${medal[x.rank - 1] || `${x.rank}th`}</span><span>${dot(x.i)}</span><span>${esc(x.name)}</span><span class="plus">${x.gap ? `+${x.gap.toFixed(2)}` : ''}</span><span class="pts">${fmtTime(x.time)}</span></div>`).join('');
    const winners = rank.filter((x) => x.rank === 1).map((x) => esc(x.name));
    this.app.ui.results({
      title: winners.length > 1 ? 'A tie!' : `${winners[0]} wins!`,
      sub: `Party · ${this._track().name}${r.reverse ? ' (reverse)' : ''}`,
      html: `<div class="trophy">🎉</div><div class="results">${rowsHtml}</div>
        <p class="lobby-summary" style="text-align:center;margin:8px 0 0">Party runs give a little XP and never touch your records, medals or ghosts.${this.xp ? ` This party: <b>+${this.xp} XP</b>.` : ''}</p>`,
      buttons: [['pquit', 'Menu', 'ghost small'], ['pnew', 'Change track', 'alt small'], ['prematch', 'Rematch', 'hot big']],
    });
    this.xp = 0;
  }

  // The results screen's buttons.
  resultsAction(a) {
    if (a === 'pgo') this.go();
    else if (a === 'prematch') this.rematch();
    else if (a === 'pnew') { this.app.ui.mode = 'party'; this.app.ui.trackSelect(); }
    else { this.run = null; this.app.toTitle(); }
  }
}
