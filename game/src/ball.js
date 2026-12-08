// Top Football 7v7 — the ball: rolling and lofted flight, friction, kicks.
// The ball is either owned (dribbled at a player's feet) or free; when free
// it rolls with exponential friction and, if lofted, arcs under gravity
// while its shadow stays on the ground line.

import { BALL_FRICTION } from './config.js';
import { S } from './state.js';
import { kickSound } from './audio.js';

const GRAVITY = 950;    // units/s^2 pulling a lofted ball back down

// Launch the ball from its current spot toward (tx, ty).
// power is the launch speed; loft 0..1 raises it into the air.
export function kickBall(tx, ty, power, loft, byTeam) {
  const b = S.ball;
  const dx = tx - b.x, dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * power;
  b.vy = (dy / d) * power;
  b.z = 0;
  b.vz = loft > 0 ? loft * 330 : 0;
  // The kicker cannot re-collect his own kick for a beat: without this,
  // the pickup radius swallows every pass in the same frame it is played.
  b.kickImmune = b.owner;
  b.kickImmuneT = 0.25;
  b.owner = null;
  if (byTeam !== undefined) b.lastTouch = byTeam;
  kickSound(Math.min(1, power / 900));
}

export function updateBall(dt) {
  const b = S.ball;
  if (b.kickImmuneT > 0) b.kickImmuneT -= dt;
  if (b.owner) {
    // Dribbled: the ball sits just ahead of the owner's facing direction.
    const o = b.owner;
    b.x = o.x + o.dirX * 15;
    b.y = o.y + o.dirY * 15;
    b.vx = o.vx; b.vy = o.vy;
    b.z = 0; b.vz = 0;
    return;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.z > 0 || b.vz > 0) {
    b.vz -= GRAVITY * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) { b.z = 0; b.vz = -b.vz * 0.35; if (Math.abs(b.vz) < 60) b.vz = 0; }
  }
  const damp = Math.exp(-BALL_FRICTION * dt * (b.z > 0 ? 0.25 : 1));
  b.vx *= damp;
  b.vy *= damp;
  if (Math.abs(b.vx) < 2) b.vx = 0;
  if (Math.abs(b.vy) < 2) b.vy = 0;
}

// Nearest player of a team to a point, optionally excluding one player.
// Returns null when the team has no candidate. Used all over the AI.
export function nearestPlayer(team, x, y, exclude) {
  let best = null, bestD = Infinity;
  for (const p of S.players) {
    if (p.team !== team || p === exclude) continue;
    const dx = p.x - x, dy = p.y - y, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// A free ball is picked up by the first player who reaches it; a slow ball
// rolling to a player is collected the same way. Goalkeepers use their own
// handling in ai.js, so they are skipped here when the ball is hot.
export function tryPickups() {
  const b = S.ball;
  if (b.owner || b.z > 26) return;
  const speed = Math.hypot(b.vx, b.vy);
  for (const p of S.players) {
    const dx = b.x - p.x, dy = b.y - p.y;
    if (dx * dx + dy * dy > 21 * 21) continue;
    if (p.role === 'GK' && speed > 300) continue;   // let the GK logic dive instead
    if (p.slideT > 0 || p.stumbleT > 0) continue;
    if (p === b.kickImmune && b.kickImmuneT > 0) continue;   // just kicked it
    b.owner = p;
    b.lastTouch = p.team;
    b.vx = 0; b.vy = 0;
    return;
  }
}
