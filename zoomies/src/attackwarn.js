// Incoming-attack warnings: which thrown or homing item is about to hit the player, and from which
// side. Pure (no drawing), so node can test it; hud.js draws the screen-edge marker.

const HITTERS = new Set(['bee', 'ball', 'boomerang', 'bomb', 'firework', 'lob']);
export const WARN_RANGE = 55; // metres
export const WARN_ETA = 2; // seconds to impact or less
const BEE_RANGE = 42; // a bee that has locked on is a threat from further away, whatever its angle

// The most urgent threat to kart k among the projectiles, or null:
// { id, type, eta, bearing } where bearing is radians from straight ahead, positive to the right
// (the kart's yaw grows when it turns left, see kart.js).
export function threatOf(k, projs, dt = 1 / 60) {
  let best = null;
  for (const p of projs) {
    if (!HITTERS.has(p.type) || p.owner === k) continue;
    // A replica on a guest phone has no velocity: estimate it from how far it moved since the last call.
    let vel = p.vel;
    if (!vel) {
      const e = p._ev || (p._ev = { x: p.pos.x, z: p.pos.z, vx: 0, vz: 0 });
      e.vx += ((p.pos.x - e.x) / dt - e.vx) * 0.3;
      e.vz += ((p.pos.z - e.z) / dt - e.vz) * 0.3;
      e.x = p.pos.x;
      e.z = p.pos.z;
      vel = { x: e.vx, z: e.vz };
    }
    const rx = p.pos.x - k.pos.x, rz = p.pos.z - k.pos.z;
    const dist = Math.hypot(rx, rz);
    if (dist < 2 || dist > WARN_RANGE) continue;
    const vx = vel.x - k.vel.x, vz = vel.z - k.vel.z;
    const closing = -(rx * vx + rz * vz) / dist; // m/s towards us
    const homing = p.type === 'bee' && p.target === k;
    let eta;
    if (homing) {
      if (dist > BEE_RANGE) continue;
      eta = closing > 1 ? dist / closing : 1.5;
    } else {
      if (closing < 4) continue;
      eta = dist / closing;
      const speed = Math.hypot(vx, vz);
      const miss = Math.abs(rx * vz - rz * vx) / (speed || 1); // how far it passes from us
      if (eta > WARN_ETA || miss > 5) continue;
    }
    if (!best || eta < best.eta) {
      // Angle of the attacker from the kart's nose: yaw 0 faces +z, and +x is to the left, so right = negative.
      const ang = Math.atan2(rx, rz) - k.yaw;
      best = { id: p.id, type: p.type, eta, bearing: -Math.atan2(Math.sin(ang), Math.cos(ang)) };
    }
  }
  return best;
}
