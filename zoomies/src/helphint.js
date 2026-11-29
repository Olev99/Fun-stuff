// A stuck player gets one small hint per race: a "Back on road" button (the pause menu's rescue,
// one tap away) and, when driving the wrong way, an arrow showing which way to turn. Pure logic,
// so node can test it; hud.js draws it.

export const HELP_WRONG = 2.5; // seconds facing the wrong way (kart.wrongWay)
export const HELP_STUCK = 1.4; // seconds barely moving while trying to drive (kart.stuck; the drone comes at 2.8)
export const HELP_OFF = 4; // seconds in a row off the road
const HOLD = 7; // the hint stays at most this long
const LINGER = 1.2; // and goes this long after the trouble clears

// Degrees to rotate an up-pointing arrow so it points along the road, given the kart's yaw and the
// road's direction (tx, tz). Yaw grows when turning left (kart.js: yawRate = -steer * ...).
export function arrowDeg(yaw, tx, tz) {
  let d = Math.atan2(tx, tz) - yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return Math.round((-d * 180) / Math.PI);
}

export class HelpHint {
  constructor() { this.reset(); }

  reset() {
    this.off = 0; // seconds off the road
    this.shown = false; // used up for this race
    this.kind = null; // 'wrong' | 'stuck' | 'off' while visible
    this.t = 0;
    this.calm = 0;
  }

  // Call every frame with the player's kart. Returns the kind to show now ('wrong', 'stuck', 'off') or null.
  tick(k, dt, active) {
    if (!active || !k || k.finished || k.respawnT > 0) { this.kind = null; this.off = 0; return null; }
    this.off = k.offroad && k.grounded ? this.off + dt : 0;
    const now = k.wrongWay > HELP_WRONG ? 'wrong' : k.stuck > HELP_STUCK ? 'stuck' : this.off > HELP_OFF ? 'off' : null;
    if (this.kind) {
      this.t += dt;
      this.calm = now ? 0 : this.calm + dt;
      if (this.t > HOLD || this.calm > LINGER) this.kind = null; // done for this race
      else if (now) this.kind = now;
    } else if (now && !this.shown) {
      this.shown = true;
      this.kind = now;
      this.t = 0;
      this.calm = 0;
    }
    return this.kind;
  }
}

export const HELP_TEXT = {
  wrong: 'Wrong way! Turn round and follow the arrow.',
  stuck: 'Stuck? One tap puts you back on the road.',
  off: 'Off the road? One tap puts you back on it.',
};
