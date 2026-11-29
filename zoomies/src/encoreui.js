import {
  ENCORE_CUPS, GAUNTLET_TRACKS, PENALTY, BUDGET, GAUNTLET_PAR, GAUNTLET_HAT, encoreOf, encoreTitles, markReverseCup, markGauntlet, grantEncoreRewards, gauntletScore, legPenalty,
} from './encore.js';
import { trackById } from './tracks.js';
import { MEDALS, REF_REV, trackTierRev, medalCountRev } from './medals.js';
import { grant, addStat } from './profile.js';
import { fmtTime } from './util.js';

// The Encore screens (encore.js has the rules): the hub, the Reverse Cups and the Zoomie Gauntlet.
// They are pages of the results screen; every button here is data-go="enc:<action>" (main.js onResultsAction).

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clock = (t) => fmtTime(t).replace(/^0:/, '');
const hatName = 'Gauntlet Helm';

export class EncoreUI {
  constructor(app) {
    this.app = app;
    this.run = null; // the Gauntlet being driven: { i (next track), legs: [{ time, walls, falls, done }] }
    this.from = 'career';
  }

  open(from = 'career') {
    this.from = from;
    this.run = null;
    this.hub();
  }

  _titles() {
    const t = encoreTitles(this.app.career);
    return t.length ? t.map((x) => `${x.icon} <b>${x.name}</b>`).join(' · ') : 'No Encore titles yet';
  }

  hub() {
    const c = this.app.career, e = encoreOf(c), recs = this.app.records;
    const rows = [
      `<div class="enc-card"><b>⏪ Reverse Cups</b><span>All five cups raced backwards. Finish a cup on the podium to clear it. ${e.rc.length} of ${ENCORE_CUPS.length} cleared · ⟲ medals ${medalCountRev(recs)} of ${Object.keys(REF_REV).length * MEDALS.length}</span><small>Reward: the title <b>Rewinder</b> for all five.</small></div>`,
      `<div class="enc-card"><b>🔥 Zoomie Gauntlet</b><span>All ${GAUNTLET_TRACKS.length} tracks back to back, one lap each. ${e.gb ? `Best <b>${clock(e.gb)}</b>` : 'Not finished yet'} · par ${clock(GAUNTLET_PAR)}</span><small>Rewards: the titles <b>Gauntlet Runner</b> (finish) and <b>Gauntlet Champion</b> (within par) and the ${hatName} hat.</small></div>`,
    ];
    this.app.ui.results({
      title: 'Encore',
      sub: 'After the Legends League',
      html: `<p class="lobby-summary" style="margin:0 0 6px">Goals for racers who have done it all. They pay XP, titles and a hat, never coins.</p>${rows.join('')}<div class="medal-line">${this._titles()}</div>`,
      buttons: [['enc:back', 'Back', 'ghost small'], ['enc:rcups', 'Reverse Cups', 'alt'], ['enc:gaunt', 'Gauntlet', 'hot']],
    });
  }

  // ---------------- Reverse Cups ----------------
  rcups() {
    const c = this.app.career, e = encoreOf(c), recs = this.app.records;
    const rows = ENCORE_CUPS.map((cup) => {
      const done = e.rc.includes(cup.id), best = recs[`cup:rev-${cup.id}`];
      const tracks = cup.tracks.map((id) => { const t = trackTierRev(recs, id); return `${esc(trackById(id).name)}${t ? ` ${MEDALS[t - 1].icon}` : ''}`; }).join(', ');
      return `<button class="btn enc-cup${done ? ' mint' : ''}" data-go="enc:cup:${cup.id}"><b>${done ? '✓ ' : ''}${esc(cup.name)} ⟲</b><small>${tracks}${best ? ` · best ${best}` : ''}</small></button>`;
    });
    this.app.ui.results({
      title: 'Reverse Cups',
      sub: `${e.rc.length} of ${ENCORE_CUPS.length} cleared`,
      html: `<p class="lobby-summary" style="margin:0 0 6px">Pick a cup to race it backwards (the Settings difficulty and speed class apply). A podium finish clears it. The medals beside each track are its reverse Time Trial medals.</p><div class="enc-list">${rows.join('')}</div>`,
      buttons: [['enc:hub', 'Back', 'ghost small']],
    });
  }

  // A reverse cup's final standings, before the payout: marks it cleared on a podium. Returns the lines to show.
  cupDone(gp, me) {
    const c = this.app.career, before = encoreTitles(c).map((t) => t.id);
    const lines = [];
    if (me.place <= 3 && markReverseCup(c, gp.encore)) {
      lines.push(`⏪ <b>Reverse cup cleared!</b> ${encoreOf(c).rc.length} of ${ENCORE_CUPS.length}`);
      for (const t of encoreTitles(c)) if (!before.includes(t.id)) lines.push(`${t.icon} New title: <b>${t.name}</b>`);
    } else if (me.place > 3) lines.push('⏪ Finish on the podium to clear this reverse cup.');
    return lines;
  }

  // ---------------- Zoomie Gauntlet ----------------
  gaunt() {
    const e = encoreOf(this.app.career);
    this.app.ui.results({
      title: 'Zoomie Gauntlet',
      sub: `${GAUNTLET_TRACKS.length} tracks · one lap each`,
      html: `<p class="lobby-summary" style="margin:0 0 6px">Every track, back to back, as Time Trials: Zoom speed, the stock kart, no events. The clock adds <b>+${PENALTY.wall} s</b> for a wall hit and <b>+${PENALTY.fall} s</b> for a drone rescue. You get <b>${BUDGET} s</b> of penalty in all: use it up and the run is over. The score is your total time.</p>
        <div class="tt-times"><div><small>Par</small>${clock(GAUNTLET_PAR)}</div><div><small>Best</small>${e.gb ? clock(e.gb) : '--'}</div><div><small>Penalty budget</small>${BUDGET} s</div></div>
        <div class="medal-line">Finish for <b>Gauntlet Runner</b>. Beat par for <b>Gauntlet Champion</b> and the ${hatName} hat.</div>`,
      buttons: [['enc:hub', 'Back', 'ghost small'], ['enc:gstart', 'Start the Gauntlet', 'hot big']],
    });
  }

  start() {
    this.run = { i: 0, legs: [] };
    this.leg();
  }

  // Start the next track.
  leg() {
    const r = this.run, app = this.app;
    if (!r) { this.hub(); return; }
    const score = gauntletScore(r.legs);
    app.gp = null;
    app.careerRun = null;
    app.dailyRun = null;
    app.startRace({
      mode: 'tt', trackId: GAUNTLET_TRACKS[r.i], reverse: false, player: app.menuChar(), speedClass: 'zoom', playerLoadout: { body: 'classic', paint: null }, laps: 1, unsaved: true,
      gauntlet: { leg: r.i, of: GAUNTLET_TRACKS.length, carry: score.penalty, budget: BUDGET, penalty: PENALTY },
    });
  }

  // A leg ended (from main.onRaceComplete): on to the next track, or the end of the run.
  legDone(race, rows) {
    const r = this.run, me = rows.find((x) => x.isPlayer);
    if (!r || !me) { this.hub(); return; }
    const g = race.gauntlet;
    r.legs.push({ time: me.finished ? me.time : 0, walls: g.walls, falls: g.falls, done: !!me.finished && !race.gauntletOut });
    const score = gauntletScore(r.legs);
    r.i++;
    if (score.out || r.i >= GAUNTLET_TRACKS.length) { this.end(score); return; }
    const last = r.legs[r.legs.length - 1], next = trackById(GAUNTLET_TRACKS[r.i]);
    const used = Math.round((score.penalty / BUDGET) * 100);
    this.app.ui.results({
      title: `Track ${r.legs.length} of ${GAUNTLET_TRACKS.length} done`,
      sub: trackById(GAUNTLET_TRACKS[r.i - 1]).name,
      html: `<div class="big-msg"><em>${clock(last.time)}</em>${legPenalty(last) ? ` <small>+${legPenalty(last)} s</small>` : ''}</div>
        <div class="tt-times"><div><small>Total so far</small>${clock(score.total)}</div><div><small>Penalty used</small>${score.penalty} of ${BUDGET} s</div><div><small>Left</small>${score.left} s</div></div>
        <div class="gbar"><i style="width:${Math.min(100, used)}%"></i></div>
        <div class="medal-line">Next: <b>${esc(next.name)}</b></div>`,
      buttons: [['enc:gquit', 'Quit the Gauntlet', 'ghost small'], ['enc:gnext', `Next: ${esc(next.name)}`, 'hot big']],
    });
  }

  // The run is over: finished all tracks, or out of penalty budget.
  end(score) {
    const app = this.app, c = app.career;
    const titles0 = encoreTitles(c).map((t) => t.id), hat0 = (c.cos || []).includes(GAUNTLET_HAT);
    const lines = [];
    let mk = null;
    if (score.finished) {
      mk = markGauntlet(c, score.total);
      addStat(c, 'gauntlets');
      grantEncoreRewards(c);
      lines.push(mk.best ? `🔥 <b>New best Gauntlet time!</b> ${clock(score.total)}` : `🔥 Gauntlet finished in ${clock(score.total)}`);
      for (const t of encoreTitles(c)) if (!titles0.includes(t.id)) lines.push(`${t.icon} New title: <b>${t.name}</b>`);
      if (!hat0 && (c.cos || []).includes(GAUNTLET_HAT)) lines.push(`🔥 New hat: <b>${hatName}</b>`);
    }
    // XP only: 15 a finished track, and 300 for the whole run.
    const rw = app.rewardsFinish(grant(c, 0, score.completed * 15 + (score.finished ? 300 : 0)), lines);
    const par = score.total <= GAUNTLET_PAR;
    const e = encoreOf(c);
    this.run = null;
    app.ui.results({
      title: score.finished ? 'Gauntlet finished!' : 'Out of penalty time',
      sub: `${score.completed} of ${GAUNTLET_TRACKS.length} tracks`,
      html: `<div class="big-msg">${score.finished ? `<em>${clock(score.total)}</em>` : `Out on track <em>${score.completed + 1}</em>`}</div>
        <div class="tt-times"><div><small>Driving</small>${clock(score.time)}</div><div><small>Penalty</small>+${score.penalty} s</div><div><small>Par</small>${clock(GAUNTLET_PAR)}</div></div>
        <div class="medal-line">${score.finished ? (par ? 'Within par!' : `${(score.total - GAUNTLET_PAR).toFixed(1)} s over par`) : `The ${BUDGET} s penalty budget is gone.`}${e.gb ? ` · best ${clock(e.gb)}` : ''}</div>${rw}`,
      buttons: [['enc:hub', 'Encore', 'ghost small'], ['enc:gstart', 'Try again', 'hot big']],
    });
  }

  action(a) {
    const app = this.app;
    if (a === 'back') (this.from === 'career' ? app.openCareer() : app.toTitle());
    else if (a === 'hub') { this.run = null; this.hub(); }
    else if (a === 'rcups') this.rcups();
    else if (a.startsWith('cup:')) app.startEncoreCup(a.slice(4));
    else if (a === 'gaunt') this.gaunt();
    else if (a === 'gstart') this.start();
    else if (a === 'gnext') this.leg();
    else if (a === 'gquit') { this.run = null; this.hub(); }
  }
}

