// Top Football 7v7 — the match itself: phases, clock, goals, set pieces.
// Phases flow title -> kickoff -> play -> (goal -> kickoff)* -> fulltime,
// with throw-ins, corners and goal kicks handled as short setpiece phases
// inside play. A ring buffer records the last seconds of play so every
// goal is followed by a slow-motion replay.

import {
  PITCH_W, PITCH_H, GOAL_WIDTH, TEAM_HOME, clamp,
} from './config.js';
import { S, playerAt, attackDir, goalX, resetState } from './state.js';
import { updateBall, tryPickups, nearestPlayer, kickBall } from './ball.js';
import { updateAI } from './ai.js';
import {
  humanControl, updatePlayerTimers, separatePlayers, moveToward,
  resolveSlides, resolvePressure, autoSwitchIfNeeded, switchPlayer,
} from './players.js';
import { whistle, swellCrowd } from './audio.js';

// ---- replay ring buffer: 300 snapshots at 60 fps = the last 5 seconds ----
const REC_MAX = 300;
const recBuf = [];
let recHead = 0, recCount = 0;
for (let i = 0; i < REC_MAX; i++) recBuf.push(new Float32Array(31));

function recordFrame() {
  const f = recBuf[recHead];
  for (let i = 0; i < 14; i++) { f[i * 2] = S.players[i].x; f[i * 2 + 1] = S.players[i].y; }
  f[28] = S.ball.x; f[29] = S.ball.y; f[30] = S.ball.z;
  recHead = (recHead + 1) % REC_MAX;
  if (recCount < REC_MAX) recCount++;
}

function recentFrames(n) {
  const out = [];
  const start = (recHead - Math.min(n, recCount) + REC_MAX) % REC_MAX;
  for (let i = 0; i < Math.min(n, recCount); i++) out.push(recBuf[(start + i) % REC_MAX]);
  return out;
}

function applyFrame(f) {
  for (let i = 0; i < 14; i++) { S.players[i].x = f[i * 2]; S.players[i].y = f[i * 2 + 1]; }
  S.ball.x = f[28]; S.ball.y = f[29]; S.ball.z = f[30];
}

// ---- flow ----

export function startMatch() {
  const seed = (Date.now() % 100000) + 7;
  resetState(seed);
  S.phase = 'kickoff';
  S.phaseT = 0;
  S.kickoffTeam = TEAM_HOME;
  setupKickoff(TEAM_HOME);
}

export function setupKickoff(team) {
  const b = S.ball;
  for (const p of S.players) {
    p.x = p.homeX; p.y = p.homeY;
    p.vx = 0; p.vy = 0; p.slideT = 0; p.stumbleT = 0;
    p.slideCd = 1.6;         // no lunging straight from a kickoff
    p.pressureT = 0;
  }
  // The kicking-off team crowds the centre spot; its number 10 takes it.
  const taker = playerAt(team, 3);
  const mate = playerAt(team, 4);
  taker.x = PITCH_W / 2 - attackDir(team) * 16; taker.y = PITCH_H / 2;
  mate.x = PITCH_W / 2 - attackDir(team) * 44; mate.y = PITCH_H / 2 + 34;
  b.x = PITCH_W / 2; b.y = PITCH_H / 2; b.vx = 0; b.vy = 0; b.z = 0; b.vz = 0;
  b.owner = taker;
  b.lastTouch = team;
  if (team === TEAM_HOME) { S.human = taker; S.humanIdx = 3; }
  recCount = 0; recHead = 0;
}

function setBanner(text, seconds) { S.banner = text; S.bannerT = seconds; }
function setMsg(text) { S.msg = text; S.msgT = 2.2; }

function onGoal(team) {
  const b = S.ball;
  S.score[team]++;
  // The net kills the ball: freeze it where it crossed so it cannot
  // wander off while the replay and celebrations play out.
  b.vx = 0; b.vy = 0; b.vz = 0;
  b.x = clamp(b.x, -24, PITCH_W + 24);
  if (b.shotBy === team) S.stats[team].onTarget++;
  S.lastTeamScored = team;
  // The scorer reads as the attacker nearest the ball when it crossed.
  const near = nearestPlayer(team, b.x, b.y);
  S.lastScorer = near && near.role !== 'GK' ? near : playerAt(team, 6);
  setBanner('GOAL!', 3.4);
  setMsg(`${S.lastScorer ? S.lastScorer.name : ''} · ${team === 0 ? 'SAHARA STRIKERS' : 'TEAL WAVES'}`);
  S.camera.shake = 9;
  swellCrowd(true);
  S.phase = 'goal';
  S.phaseT = 0;
  S.replay = { frames: recentFrames(110), idx: 0, live: null };
  // Remember the true positions to restore after the replay.
  S.replay.live = new Float32Array(31);
  const f = S.replay.live;
  for (let i = 0; i < 14; i++) { f[i * 2] = S.players[i].x; f[i * 2 + 1] = S.players[i].y; }
  f[28] = b.x; f[29] = b.y; f[30] = b.z;
  for (const p of S.players) if (p.team === team) p.celebrateT = 3.2;
}

function onFullTime() {
  S.phase = 'fulltime';
  S.phaseT = 0;
  S.winner = S.score[0] === S.score[1] ? -1 : (S.score[0] > S.score[1] ? 0 : 1);
  setBanner('FULL TIME', 4);
  whistle(3);
  swellCrowd(true);
  S.ball.owner = null;
}

// ---- boundaries ----

function boundaries() {
  const b = S.ball;
  const cy = PITCH_H / 2;
  const inMouth = Math.abs(b.y - cy) < GOAL_WIDTH / 2;

  // Posts: a ball striking a post bounces back into play.
  for (const gx of [0, PITCH_W]) {
    for (const py of [cy - GOAL_WIDTH / 2, cy + GOAL_WIDTH / 2]) {
      const dx = b.x - gx, dy = b.y - py;
      if (dx * dx + dy * dy < 10 * 10 && b.z < 40) {
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.hypot(b.vx, b.vy);
        b.vx = (dx / d) * sp * 0.55; b.vy = (dy / d) * sp * 0.55;
        b.x = gx + (dx / d) * 11; b.y = py + (dy / d) * 11;
        return;
      }
    }
  }

  if (b.x < 0 || b.x > PITCH_W) {
    const crossedLeft = b.x < 0;
    if (inMouth && b.z < 46) { onGoal(crossedLeft ? 1 : 0); return; }
    if (b.x < -6 || b.x > PITCH_W + 6) {
      // Behind the goal line, wide of the posts or over the bar: the
      // defending team's touch decides corner vs goal kick.
      const defTeam = crossedLeft ? 0 : 1;
      if (b.lastTouch === defTeam) startSetpiece('corner', 1 - defTeam, crossedLeft);
      else startSetpiece('goalkick', defTeam, crossedLeft);
    }
    return;
  }
  if (b.y < 0 || b.y > PITCH_H) {
    const top = b.y < 0;
    startSetpiece('throw', 1 - b.lastTouch, top ? 'top' : 'bottom');
  }
}

function startSetpiece(kind, team, side) {
  const b = S.ball;
  b.owner = null; b.vx = 0; b.vy = 0; b.z = 0; b.vz = 0;
  let x = b.x, y = b.y;
  if (kind === 'throw') {
    y = side === 'top' ? 6 : PITCH_H - 6;
    x = clamp(b.x, 20, PITCH_W - 20);
    setMsg(`THROW-IN · ${team === 0 ? 'SSA' : 'TWL'}`);
  } else if (kind === 'corner') {
    const left = side === true;
    x = left ? 8 : PITCH_W - 8;
    y = b.y < PITCH_H / 2 ? 8 : PITCH_H - 8;
    S.stats[team].corners++;
    setMsg(`CORNER · ${team === 0 ? 'SSA' : 'TWL'}`);
  } else { // goalkick
    const left = side === true;
    x = left ? 78 : PITCH_W - 78;
    y = PITCH_H / 2;
    setMsg(`GOAL KICK · ${team === 0 ? 'SSA' : 'TWL'}`);
  }
  b.x = x; b.y = y;
  const taker = kind === 'goalkick'
    ? S.players[team * 7]
    : nearestPlayer(team, x, y, S.players[team * 7]);
  S.setpiece = { kind, team, x, y, taker };
  S.phase = 'setpiece';
  S.phaseT = 0;
}

function setpieceTargets() {
  const sp = S.setpiece;
  if (!sp) return;
  for (const p of S.players) {
    if (p === sp.taker) { p.tx = sp.x - attackDir(sp.team) * 8; p.ty = sp.y; continue; }
    if (sp.kind === 'corner') {
      const gx = goalX(sp.team);
      if (p.team === sp.team && (p.role === 'FW' || (p.role === 'MD' && p.idx === 4))) {
        p.tx = gx - attackDir(sp.team) * (60 + (p.idx % 3) * 36);
        p.ty = PITCH_H / 2 + ((p.idx % 3) - 1) * 62;
      } else if (p.team !== sp.team && p.role !== 'GK') {
        p.tx = gx - attackDir(sp.team) * (46 + (p.idx % 3) * 30);
        p.ty = PITCH_H / 2 + ((p.idx % 3) - 1) * 54;
      } else { p.tx = p.homeX; p.ty = p.homeY; }
    } else {
      // Throw-ins and goal kicks: shape up around the spot.
      p.tx = clamp(p.homeX + (sp.x - PITCH_W / 2) * 0.3, 20, PITCH_W - 20);
      p.ty = clamp(p.homeY + (sp.y - PITCH_H / 2) * 0.3, 20, PITCH_H - 20);
    }
  }
}

function executeSetpiece(aimX, aimY) {
  const sp = S.setpiece;
  const b = S.ball;
  b.lastTouch = sp.team;
  if (sp.kind === 'corner') {
    const gx = goalX(sp.team);
    kickBall(aimX ?? (gx - attackDir(sp.team) * 96), aimY ?? (PITCH_H / 2 + (S.rng() - 0.5) * 90), 500, 0.85, sp.team);
  } else if (sp.kind === 'goalkick') {
    kickBall(PITCH_W / 2 + attackDir(sp.team) * 120, PITCH_H / 2 + (S.rng() - 0.5) * 220, 780, 0.55, sp.team);
  } else {
    const mate = nearestPlayer(sp.team, sp.x + attackDir(sp.team) * 90, sp.y, sp.taker);
    if (mate) kickBall(aimX ?? mate.x, aimY ?? mate.y, 430, 0.12, sp.team);
    else kickBall(sp.x + attackDir(sp.team) * 90, sp.y, 430, 0.12, sp.team);
  }
  S.setpiece = null;
  S.phase = 'play';
  S.phaseT = 0;
}

// Let the person take his own team's set piece with a click when he is the
// taker; otherwise it is taken automatically once everyone is set.
export function humanTakeSetpiece(wx, wy) {
  if (S.phase !== 'setpiece' || !S.setpiece) return false;
  if (S.setpiece.taker !== S.human) return false;
  executeSetpiece(wx, wy);
  return true;
}

// ---- the per-frame update ----

export function updateMatch(dt) {
  S.phaseT += dt;
  if (S.bannerT > 0) S.bannerT -= dt;
  if (S.msgT > 0) S.msgT -= dt;
  const b = S.ball;

  for (const p of S.players) updatePlayerTimers(p, dt);

  switch (S.phase) {
    case 'kickoff': {
      updateAI(dt);
      if (S.phaseT > 0.9) {
        S.phase = 'play'; S.phaseT = 0;
        whistle(1);
        // The kickoff carrier plays it back/sideways and the match flows.
        if (b.owner && b.owner !== S.human) {
          const mate = nearestPlayer(b.owner.team, b.x - attackDir(b.owner.team) * 120, b.y + 60, b.owner);
          if (mate) kickBall(mate.x, mate.y, 430, 0, b.owner.team);
        }
      }
      break;
    }
    case 'play': {
      S.time += dt;
      humanControl(dt);
      updateAI(dt);
      updateBall(dt);
      resolveSlides();
      resolvePressure(dt);
      tryPickups();
      autoSwitchIfNeeded();
      if (b.owner) S.stats[b.owner.team].possession += dt;
      else S.stats[b.lastTouch].possession += dt;
      boundaries();
      recordFrame();
      if (S.phase === 'play' && S.time >= S.duration) onFullTime();
      break;
    }
    case 'setpiece': {
      setpieceTargets();
      updateAI(dt);
      updateBall(dt);
      const wait = S.setpiece?.kind === 'corner' ? 1.9 : 1.4;
      if (S.phaseT > wait) executeSetpiece();
      break;
    }
    case 'goal': {
      const rp = S.replay;
      const replayDur = rp && rp.frames.length > 10 ? (rp.frames.length / 60) / 0.55 : 0;
      if (rp && S.phaseT < replayDur) {
        rp.idx = Math.min(rp.frames.length - 1, S.phaseT * 60 * 0.55);
        const i0 = Math.floor(rp.idx), i1 = Math.min(i0 + 1, rp.frames.length - 1);
        const f = rp.idx - i0;
        const a = rp.frames[i0], c = rp.frames[i1];
        for (let i = 0; i < 31; i++) {
          const v = a[i] + (c[i] - a[i]) * f;
          if (i < 28) { S.players[i >> 1][i % 2 === 0 ? 'x' : 'y'] = v; }
          else if (i === 28) b.x = v; else if (i === 29) b.y = v; else b.z = v;
        }
        S.replaying = true;
      } else {
        if (S.replaying && rp?.live) { applyFrame(rp.live); S.replaying = false; }
        // Jog back toward the shape while the scorer celebrates.
        for (const p of S.players) {
          if (p.celebrateT > 0) continue;
          moveToward(p, p.homeX, p.homeY, 120, dt);
        }
      }
      if (S.phaseT > Math.max(3.2, replayDur + 0.7)) {
        S.replay = null;
        setupKickoff(1 - S.lastTeamScored);
        S.phase = 'kickoff';
        S.phaseT = 0;
      }
      break;
    }
    case 'fulltime': {
      updateBall(dt);
      break;
    }
  }
  separatePlayers();
}
