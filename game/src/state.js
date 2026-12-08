// Top Football 7v7 — the shared match state: ball, players, clock, camera,
// score and statistics live in one object that every module reads and writes.
// Entity factories live here too, so no other file needs to know how a
// player or the ball is assembled.

import {
  PITCH_W, PITCH_H, TEAMS, FORMATION, TEAM_HOME, makeRng,
} from './config.js';

export const S = {
  phase: 'title',          // title | kickoff | play | goal | setpiece | fulltime
  paused: false,
  frozen: false,           // staged scenes: render but do not simulate
  time: 0,                 // match clock, seconds
  duration: 3 * 60,        // chosen match length, seconds
  weather: 0,              // index into WEATHERS
  difficulty: 1,           // 0 amateur, 1 pro
  score: [0, 0],
  stats: [
    { shots: 0, onTarget: 0, corners: 0, possession: 0 },
    { shots: 0, onTarget: 0, corners: 0, possession: 0 },
  ],
  ball: null,
  players: [],
  human: null,             // the player the person controls
  humanIdx: 0,
  lastScorer: null,
  lastTeamScored: -1,
  banner: '',              // big centre text (GOAL!, FULL TIME, ...)
  bannerT: 0,
  phaseT: 0,               // seconds spent in the current phase
  kickoffTeam: TEAM_HOME,
  camera: { x: PITCH_W / 2, y: PITCH_H / 2, zoom: 0.84, shake: 0 },
  rng: makeRng(20261208),
  msg: '',                 // small event line (Corner, Throw-in, ...)
  msgT: 0,
  winner: -1,
  setpiece: null,          // {kind, team, x, y, taker} while a set piece is set up
  replay: null,            // {frames, idx, live} while a goal replay runs
  replaying: false,
};

export function createBall() {
  return {
    x: PITCH_W / 2, y: PITCH_H / 2,
    vx: 0, vy: 0,
    z: 0, vz: 0,             // height for lofted balls and crosses
    owner: null,             // player dribbling it, or null when loose
    kickImmune: null,        // the player who just kicked it
    kickImmuneT: 0,          // ...who may not re-collect it for this long
    lastTouch: TEAM_HOME,
    shotBy: -1,              // team that last shot (for on-target stats)
    shotOnGoal: false,
  };
}

export function createPlayers() {
  const list = [];
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < 7; i++) {
      const f = FORMATION[i];
      // Home attacks right from the left half; away is mirrored.
      const hx = team === TEAM_HOME ? f.x * PITCH_W : (1 - f.x) * PITCH_W;
      const hy = f.y * PITCH_H;
      list.push({
        team, idx: i, role: f.role,
        num: TEAMS[team].players[i].num,
        name: TEAMS[team].players[i].name,
        homeX: hx, homeY: hy,
        x: hx, y: hy, vx: 0, vy: 0,
        dirX: team === TEAM_HOME ? 1 : -1, dirY: 0,
        tx: hx, ty: hy,            // AI movement target
        speedMul: 0.92 + ((i * 37 + team * 11) % 10) / 62, // gentle variety
        thinkT: (i * 0.13 + team * 0.07) % 0.4,           // staggered AI ticks
        slideT: 0, slideCd: 0, stumbleT: 0, stealCd: 0, pressureT: 0,
        kickCd: 0, holdT: 0,       // GK holding the ball
        celebrateT: 0,
      });
    }
  }
  return list;
}

export function resetState(seed) {
  S.ball = createBall();
  S.players = createPlayers();
  S.score = [0, 0];
  S.stats = [
    { shots: 0, onTarget: 0, corners: 0, possession: 0 },
    { shots: 0, onTarget: 0, corners: 0, possession: 0 },
  ];
  S.time = 0;
  S.phaseT = 0;
  S.banner = '';
  S.bannerT = 0;
  S.msg = '';
  S.msgT = 0;
  S.winner = -1;
  S.lastScorer = null;
  S.rng = makeRng(seed ?? 20261208);
  S.human = S.players[4];        // start on the home number 10
  S.humanIdx = 4;
}

export const playerAt = (team, idx) => S.players[team * 7 + idx];
export const attackDir = (team) => (team === TEAM_HOME ? 1 : -1);
export const goalX = (team) => (team === TEAM_HOME ? PITCH_W : 0); // the goal a team attacks
export const ownGoalX = (team) => (team === TEAM_HOME ? 0 : PITCH_W);
