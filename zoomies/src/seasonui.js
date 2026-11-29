import { seasonOf, seasonStatus, daysLeft } from './seasons.js';
import { DAILY_MODS } from './profile.js';
import { weeklyFor } from './weekly.js';
import { medalTimes, MEDALS } from './medals.js';
import { trackById } from './tracks.js';
import { fmtTime } from './util.js';

// The Season card (seasons.js has the themes): a page of the results screen, opened from the chip on the
// title screen. Buttons are data-go="season:<action>" (main.js onResultsAction).

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clock = (t) => fmtTime(t).replace(/^0:/, '');

export class SeasonUI {
  constructor(app) {
    this.app = app;
  }

  open() {
    const app = this.app, s = seasonOf(), left = daysLeft();
    const twists = s.twists.map((id) => DAILY_MODS.find((m) => m.id === id)).filter(Boolean);
    const now = weeklyFor().mod;
    const tracks = s.tracks.map((id) => {
      const t = medalTimes(id), best = app.records[id] && app.records[id].tt;
      return `<span>${esc(trackById(id).name)} · ${MEDALS[1].icon} ${clock(t[1])} · ${MEDALS[2].icon} ${clock(t[2])}${best ? ` · best ${clock(best)}` : ''}</span>`;
    }).join('');
    const hats = seasonStatus(app.career).map((h) => `<span>${h.icon} <b>${esc(h.name)}</b> · ${h.own ? 'yours ✓' : `a ${MEDALS[h.tier - 1].name} medal or better`}</span>`).join('');
    app.ui.results({
      title: `${s.icon} ${s.name}`,
      sub: `${left} day${left === 1 ? '' : 's'} left this month`,
      html: `<p class="lobby-summary" style="margin:0 0 6px">${esc(s.blurb)}</p>
        <div class="enc-card"><b>Weekly Cup twists this month</b><span>${twists.map((m) => `${m.icon} ${esc(m.name)}`).join(' · ')}</span><small>This week: ${now.icon} ${esc(now.name)}</small></div>
        <div class="enc-card"><b>Featured Time Trial tracks</b>${tracks}<small>A Time Trial on one of these, in ${esc(s.name)}, earns the hats below. Medal times are the same all year.</small></div>
        <div class="enc-card"><b>Seasonal hats</b>${hats}<small>Won in this month only, yours for good. They are not in the Prize Machine.</small></div>`,
      buttons: [['season:back', 'Back', 'ghost small'], ['season:tt', 'Time Trial', 'hot big']],
    });
  }

  action(a) {
    const app = this.app;
    if (a === 'tt') {
      app.ui.mode = 'tt';
      app.settings.track = seasonOf().tracks[0];
      app.settings.reverse = false;
      app.ui.charSelect();
    } else app.toTitle();
  }
}
