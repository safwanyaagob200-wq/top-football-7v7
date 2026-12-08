// Top Football 7v7 — player movement and the person's controls.
// Players accelerate toward a desired velocity and settle apart when they
// crowd each other. The human's player is driven by WASD; his clicks pass,
// shoot and slide-tackle, and Space hands control to the best-placed
// team-mate.

import {
  PITCH_W, PITCH_H, PLAYER_R, HUMAN_SPEED, SPRINT_MULT, PLAYER_ACCEL,
  PASS_SPEED, SHOT_MIN, SHOT_MAX, MAX_CHARGE, clamp,
} from './config.js';
import { S, attackDir } from './state.js';
import { Input, keyDown } from './input.js';
import { kickBall } from './ball.js';

// Move one player toward (tx, ty) at the given top speed, easing in and out.
export function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let dvx = 0, dvy = 0;
  if (d > 4) {
    const sp = Math.min(speed, (d / 0.28));    // slow down as we arrive
    dvx = (dx / d) * sp;
    dvy = (dy / d) * sp;
    p.dirX = dx / d; p.dirY = dy / d;
  }
  steer(p, dvx, dvy, dt);
}

// Accelerate the player toward a desired velocity (shared by AI & human).
export function steer(p, dvx, dvy, dt) {
  const slow = p.stumbleT > 0 ? 0.35 : 1;
  const ax = clamp(dvx * slow - p.vx, -PLAYER_ACCEL * dt, PLAYER_ACCEL * dt);
  const ay = clamp(dvy * slow - p.vy, -PLAYER_ACCEL * dt, PLAYER_ACCEL * dt);
  p.vx += ax; p.vy += ay;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PLAYER_R - 22, PITCH_W - PLAYER_R + 22);
  p.y = clamp(p.y, PLAYER_R, PITCH_H - PLAYER_R);
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 12 && p.slideT <= 0) { p.dirX = p.vx / sp; p.dirY = p.vy / sp; }
}

export function updatePlayerTimers(p, dt) {
  if (p.slideT > 0) p.slideT -= dt;
  if (p.slideCd > 0) p.slideCd -= dt;
  if (p.stumbleT > 0) p.stumbleT -= dt;
  if (p.stealCd > 0) p.stealCd -= dt;
  if (p.kickCd > 0) p.kickCd -= dt;
  if (p.celebrateT > 0) p.celebrateT -= dt;
}

// Soft body separation so players never stack into one blob.
export function separatePlayers() {
  const ps = S.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = PLAYER_R * 2 - 2;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2), push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

// ---- the person's player ----

export function humanControl(dt) {
  const p = S.human;
  if (!p || S.phase !== 'play') return;
  let mx = 0, my = 0;
  if (keyDown('KeyW') || keyDown('ArrowUp')) my -= 1;
  if (keyDown('KeyS') || keyDown('ArrowDown')) my += 1;
  if (keyDown('KeyA') || keyDown('ArrowLeft')) mx -= 1;
  if (keyDown('KeyD') || keyDown('ArrowRight')) mx += 1;
  const sprint = keyDown('ShiftLeft') || keyDown('ShiftRight');
  const sp = HUMAN_SPEED * p.speedMul * (sprint && S.ball.owner !== p ? SPRINT_MULT : sprint ? SPRINT_MULT * 0.96 : 1);
  if (mx !== 0 || my !== 0) {
    const d = Math.hypot(mx, my);
    steer(p, (mx / d) * sp, (my / d) * sp, dt);
    p.dirX = mx / d; p.dirY = my / d;
  } else {
    steer(p, 0, 0, dt);
  }
  if (p === S.ball.owner) dribbleTouch(dt);
}

// While dribbling, sprinting knocks the ball a little further ahead, which
// is what makes a sprinting carrier catchable — pace has a price.
function dribbleTouch(dt) {
  const p = S.human, b = S.ball;
  const sprint = keyDown('ShiftLeft') || keyDown('ShiftRight');
  if (sprint && Math.hypot(p.vx, p.vy) > 150) {
    b.x = p.x + p.dirX * 22;
    b.y = p.y + p.dirY * 22;
  }
}

// Choose the pass target for a click at world (wx, wy): the team-mate whose
// position best matches the aim direction; if the aim runs past him into
// space, the ball is played ahead of him as a through ball.
export function humanPass(wx, wy) {
  const p = S.human, b = S.ball;
  if (!p || b.owner !== p) return;
  const ax = wx - p.x, ay = wy - p.y;
  const ad = Math.hypot(ax, ay) || 1;
  let best = null, bestScore = -Infinity;
  for (const t of S.players) {
    if (t.team !== p.team || t === p || t.role === 'GK') continue;
    const dx = t.x - p.x, dy = t.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const cos = (dx * ax + dy * ay) / (d * ad);
    const score = cos * 2 - d / 900;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  if (best && bestScore > 0.55) {
    const d = Math.hypot(best.x - p.x, best.y - p.y);
    const lead = clamp(d / PASS_SPEED, 0, 0.9);
    let tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
    // Through ball: the click landed well beyond the receiver, so play it
    // into the space he is running toward instead of to his feet.
    const aimBeyond = ad > d + 60;
    if (aimBeyond) {
      tx += attackDir(p.team) * 64;
      ty += best.vy * 0.25;
    }
    kickBall(tx, ty, PASS_SPEED, 0, p.team);
  } else {
    // No team-mate in that direction: a firm ground pass toward the click.
    const reach = Math.min(ad, 300);
    kickBall(p.x + (ax / ad) * reach, p.y + (ay / ad) * reach, PASS_SPEED, 0, p.team);
  }
}

export function humanShoot(wx, wy, held) {
  const p = S.human, b = S.ball;
  if (!p || b.owner !== p) return;
  const power01 = clamp(held / MAX_CHARGE, 0.15, 1);
  const power = SHOT_MIN + (SHOT_MAX - SHOT_MIN) * power01;
  const loft = power01 > 0.62 ? (power01 - 0.62) * 1.4 : 0;
  b.shotBy = p.team;
  b.shotOnGoal = true;
  S.stats[p.team].shots++;
  kickBall(wx, wy, power, loft, p.team);
}

// Sliding tackle: a committed lunge at the ball while defending.
export function humanTackle() {
  const p = S.human, b = S.ball;
  if (!p || b.owner === p || p.slideCd > 0) return;
  const dx = b.x - p.x, dy = b.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 110 || d < 1) return;
  p.slideT = 0.42;
  p.slideCd = 1.1;
  p.vx = (dx / d) * 400;
  p.vy = (dy / d) * 400;
  p.dirX = dx / d; p.dirY = dy / d;
}

// Resolve a slide (either team's) that reaches the ball: the ball squirts
// loose and the carrier stumbles. Called from the match update.
export function resolveSlides() {
  const b = S.ball;
  if (!b.owner) return;
  const carrier = b.owner;
  for (const p of S.players) {
    if (p.team === carrier.team || p.slideT <= 0) continue;
    const dx = b.x - p.x, dy = b.y - p.y;
    if (dx * dx + dy * dy < 24 * 24) {
      const d = Math.hypot(p.vx, p.vy) || 1;
      b.owner = null;
      b.vx = (p.vx / d) * 190 + carrier.dirX * 40;
      b.vy = (p.vy / d) * 190 + carrier.dirY * 40;
      b.lastTouch = p.team;
      carrier.stumbleT = 0.55;
      p.slideT = 0;
      return;
    }
  }
}

// Standing pressure: a defender must stay right on top of the carrier for
// a beat before he can poke the ball away — first contact alone never
// steals it, so a carrier who keeps moving can ride the challenge.
export function resolvePressure(dt) {
  const b = S.ball;
  if (!b.owner) return;
  const carrier = b.owner;
  for (const p of S.players) {
    if (p.team === carrier.team) continue;
    const dx = carrier.x - p.x, dy = carrier.y - p.y;
    if (dx * dx + dy * dy < 19 * 19 && p.slideT <= 0) {
      p.pressureT += dt;
      if (p.pressureT > 0.35 && p.stealCd <= 0) {
        p.stealCd = 1.4;
        p.pressureT = 0;
        b.owner = null;
        b.vx = dx * 6; b.vy = dy * 6;
        b.lastTouch = p.team;
        carrier.stumbleT = 0.3;
        return;
      }
    } else {
      p.pressureT = 0;
    }
  }
}

// Hand control to the team-mate nearest the ball (Space, or automatically
// when possession changes and our man is nowhere near the action).
export function switchPlayer() {  const b = S.ball;
  let best = null, bestD = Infinity;
  for (const p of S.players) {
    if (p.team !== 0 || p.role === 'GK') continue;
    const dx = p.x - b.x, dy = p.y - b.y, d = dx * dx + dy * dy;
    if (p !== S.human && d < bestD) { bestD = d; best = p; }
  }
  if (best) { S.human = best; S.humanIdx = best.idx; }
}

export function autoSwitchIfNeeded() {
  const b = S.ball;
  if (!S.human || b.owner === S.human) return;
  if (b.owner && b.owner.team === 0) return;         // a team-mate has it: let the AI play
  const dh = Math.hypot(S.human.x - b.x, S.human.y - b.y);
  if (dh > 240) switchPlayer();
}
