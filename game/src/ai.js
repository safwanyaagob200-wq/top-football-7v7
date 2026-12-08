// Top Football 7v7 — team AI.
// Deliberately cheap and readable: every player picks a target spot from
// the team shape shifted by the ball, the two nearest defenders press or
// contain, the carrier dribbles, passes under pressure and shoots in range,
// and the goalkeeper tracks, rushes and dives with a simple shot read.
// Decisions are staggered per player so the whole team never thinks (or
// passes) on the same frame.

import {
  PITCH_W, PITCH_H, GOAL_WIDTH, WALK_SPEED, PASS_SPEED, TEAM_HOME,
  clamp, dist2,
} from './config.js';
import { S, attackDir, goalX, ownGoalX } from './state.js';
import { moveToward } from './players.js';
import { kickBall, nearestPlayer } from './ball.js';
import { swellCrowd } from './audio.js';

const PRO = () => S.difficulty === 1;
const aiSpeed = (p) => WALK_SPEED * p.speedMul * (PRO() ? 1.07 : 0.94);

export function updateAI(dt) {
  const b = S.ball;
  for (const p of S.players) {
    if (p === S.human && S.phase === 'play') continue;
    if (p.role === 'GK') { updateGK(p, dt); continue; }
    if (p.slideT > 0) { slideGlide(p, dt); continue; }
    if (S.phase === 'setpiece') { moveToward(p, p.tx, p.ty, aiSpeed(p), dt); continue; }
    if (S.phase === 'kickoff') {
      // Hold the shape during the kickoff countdown: no pressing yet.
      if (p !== S.human) moveToward(p, p.homeX, p.homeY, aiSpeed(p), dt);
      continue;
    }
    if (S.phase === 'goal') { moveToward(p, p.homeX, p.homeY, aiSpeed(p) * 0.7, dt); continue; }
    p.thinkT -= dt;
    if (p.thinkT <= 0) {
      p.thinkT = 0.22 + S.rng() * 0.15;
      decide(p);
    }
    const chasing = (p.tx === b.x && p.ty === b.y);
    moveToward(p, p.tx, p.ty, aiSpeed(p) * (chasing ? 1.18 : 1), dt);
  }
  // Carriers act every frame, not on the think tick, so dribbling is fluid.
  if (S.phase === 'play' && b.owner && b.owner !== S.human) carrierAct(b.owner, dt);
}

// A sliding player is committed: his momentum carries him, bleeding off.
function slideGlide(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const damp = Math.exp(-3.2 * dt);
  p.vx *= damp; p.vy *= damp;
}

// Pick a movement target for one outfield player.
function decide(p) {
  const b = S.ball;
  const myBall = b.owner && b.owner.team === p.team;
  const theirBall = b.owner && b.owner.team !== p.team;

  if (!b.owner) {
    // Loose ball: the nearest two of each team chase, the rest hold shape.
    const n1 = nearestPlayer(p.team, b.x, b.y);
    const n2 = nearestPlayer(p.team, b.x, b.y, n1);
    if (p === n1 || p === n2) { p.tx = b.x; p.ty = b.y; return; }
    shapeTarget(p, 0.2);
    return;
  }
  if (myBall) {
    if (b.owner === p) { p.tx = p.x; p.ty = p.y; return; }  // carrier handled per-frame
    // Support: push the shape up and offer an angle ahead of the carrier.
    shapeTarget(p, 0.55);
    if (p.role === 'FW') {
      p.tx += attackDir(p.team) * 40;
      p.ty += (p.idx === 5 ? -36 : 36);
    }
    return;
  }
  if (theirBall) {
    const carrier = b.owner;
    const n1 = nearestPlayer(p.team, carrier.x, carrier.y);
    const n2 = nearestPlayer(p.team, carrier.x, carrier.y, n1);
    if (p === n1) { p.tx = carrier.x; p.ty = carrier.y; maybeSlide(p, carrier); return; }
    if (p === n2) {           // contain: stand between carrier and our goal
      p.tx = (carrier.x + ownGoalX(p.team)) / 2 + (carrier.x - ownGoalX(p.team)) * 0.22;
      p.ty = (carrier.y + PITCH_H / 2) / 2;
      return;
    }
    shapeTarget(p, -0.3);
    return;
  }
  shapeTarget(p, 0);
}

// The team shape: home position dragged toward the ball, so the side
// compresses when defending and stretches when attacking.
function shapeTarget(p, bias) {
  const b = S.ball;
  const pull = p.role === 'DF' ? 0.30 : p.role === 'MD' ? 0.44 : 0.52;
  p.tx = p.homeX + (b.x - PITCH_W / 2) * pull + attackDir(p.team) * bias * 30;
  p.ty = p.homeY + (b.y - PITCH_H / 2) * (pull * 0.7);
  p.tx = clamp(p.tx, 24, PITCH_W - 24);
  p.ty = clamp(p.ty, 24, PITCH_H - 24);
}

function maybeSlide(p, carrier) {
  const d2 = dist2(p.x, p.y, carrier.x, carrier.y);
  if (d2 < 55 * 55 && p.slideCd <= 0 && S.rng() < (PRO() ? 0.30 : 0.18)) {
    const d = Math.sqrt(d2) || 1;
    p.slideT = 0.42;
    p.slideCd = 1.3 + S.rng();
    p.vx = ((carrier.x - p.x) / d) * 380;
    p.vy = ((carrier.y - p.y) / d) * 380;
  }
}

// What the AI carrier does with the ball at his feet.
function carrierAct(p, dt) {
  const b = S.ball;
  if (p.kickCd > 0) return;
  const gx = goalX(p.team), gy = PITCH_H / 2;
  const dir = attackDir(p.team);
  const dGoal = Math.hypot(gx - p.x, gy - p.y);
  const presser = nearestPlayer(1 - p.team, p.x, p.y);
  const dPress = presser ? Math.hypot(presser.x - p.x, presser.y - p.y) : 999;

  // Shoot when close and the angle is not hopeless.
  if (dGoal < 285 && Math.abs(p.y - gy) < 190 && S.rng() < 0.05 + (285 - dGoal) / 3000) {
    const post = S.rng() < 0.5 ? -1 : 1;
    b.shotBy = p.team;
    b.shotOnGoal = true;
    S.stats[p.team].shots++;
    p.kickCd = 0.7;
    kickBall(gx, gy + post * (GOAL_WIDTH / 2 - 16) * S.rng(), 880 + S.rng() * 160, S.rng() < 0.3 ? 0.25 : 0, p.team);
    return;
  }
  // Pass under pressure, or to keep a move flowing (one-touch combinations).
  if ((dPress < 78 && S.rng() < 0.30) || S.rng() < 0.006) {
    const mate = bestPassTarget(p);
    if (mate) {
      const d = Math.hypot(mate.x - p.x, mate.y - p.y);
      const lead = clamp(d / PASS_SPEED, 0, 0.8);
      p.kickCd = 0.45;
      kickBall(mate.x + mate.vx * lead + dir * 14, mate.y + mate.vy * lead, PASS_SPEED + 40, 0, p.team);
      return;
    }
  }
  // Dribble: at the goal, steering away from the nearest presser.
  let tx = gx, ty = gy + (p.idx % 2 === 0 ? -60 : 60);
  if (presser && dPress < 120) {
    ty = p.y + (p.y < presser.y ? -120 : 120);
    tx = p.x + dir * 160;
  }
  moveToward(p, tx, ty, aiSpeed(p) * 1.22, dt);
}

function bestPassTarget(p) {
  let best = null, bestScore = -Infinity;
  for (const t of S.players) {
    if (t.team !== p.team || t === p || t.role === 'GK') continue;
    const forward = (t.x - p.x) * attackDir(p.team);
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (d < 40 || d > 430) continue;
    const marker = nearestPlayer(1 - p.team, t.x, t.y);
    const space = marker ? Math.hypot(marker.x - t.x, marker.y - t.y) : 200;
    const score = forward * 0.7 + space - d * 0.25 + S.rng() * 30;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return best;
}

// ---- goalkeeper ----

function updateGK(p, dt) {
  const b = S.ball;
  const gx = ownGoalX(p.team);
  const lineX = gx + (gx === 0 ? 20 : -20);
  const cy = PITCH_H / 2;

  if (b.owner === p) {
    // Hold briefly, then punt toward the far winger.
    p.holdT += dt;
    moveToward(p, lineX, cy, aiSpeed(p), dt);
    if (p.holdT > 0.9) {
      p.holdT = 0;
      const winger = S.players[p.team * 7 + (S.rng() < 0.5 ? 5 : 6)];
      kickBall(winger.x + attackDir(p.team) * 60, winger.y, 760, 0.55, p.team);
    }
    return;
  }
  p.holdT = 0;

  const ballSpeed = Math.hypot(b.vx, b.vy);
  const comingAtMe = !b.owner && ((gx === 0 && b.vx < -60) || (gx === PITCH_W && b.vx > 60));
  const dBall = Math.hypot(b.x - p.x, b.y - p.y);

  // Dive: a fast ball arriving inside the goal frame gets a full-stretch
  // attempt — the keeper launches toward its line and deflects it away.
  if (comingAtMe && dBall < 120 && Math.abs(b.y - cy) < GOAL_WIDTH / 2 + 60 && ballSpeed > 330) {
    if (p.slideCd <= 0) {
      p.slideT = 0.34;
      p.slideCd = 0.9;
      p.vx = (b.x - p.x) * 6;
      p.vy = clamp((b.y - p.y) * 9, -560, 560);
    }
  }
  if (p.slideT > 0) {
    slideGlide(p, dt);
    const dNow = Math.hypot(b.x - p.x, b.y - p.y);
    if (dNow < 26 && b.z < 40) {
      // Contact: parry it wide, or gather a slower ball cleanly.
      if (ballSpeed < 430) {
        b.owner = p; b.vx = 0; b.vy = 0; b.z = 0; b.vz = 0; b.lastTouch = p.team;
      } else {
        b.vx = (gx === 0 ? 1 : -1) * ballSpeed * 0.42;
        b.vy = (b.y < cy ? -1 : 1) * (140 + S.rng() * 120);
        b.lastTouch = p.team;
        swellCrowd(false);
      }
      p.slideT = 0;
      return;
    }
    return; // mid-dive: no steering
  }

  // Positioning: on the line, tracking the ball's height, stepping out a
  // little to narrow the angle when the carrier closes in.
  let ty = clamp(b.y, cy - GOAL_WIDTH / 2 - 14, cy + GOAL_WIDTH / 2 + 14);
  let tx = lineX;
  const carrierClose = b.owner && b.owner.team !== p.team && Math.abs(b.x - gx) < 210;
  if (carrierClose) {
    tx = gx + (gx === 0 ? 44 : -44);
    ty = clamp(b.y, cy - GOAL_WIDTH / 2, cy + GOAL_WIDTH / 2);
  }
  if (!b.owner && Math.abs(b.x - gx) < 130 && dBall < 130) { tx = b.x; ty = b.y; } // claim a loose ball
  moveToward(p, tx, ty, aiSpeed(p) * 1.25, dt);
}
