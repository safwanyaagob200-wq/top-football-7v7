// Top Football 7v7 — staged scenes for screenshots and automated tests.
// Opening the game with ?scene=play|attack|goal|fulltime freezes a
// hand-arranged, fully real game state (same entities, same renderer), so
// the maker's screenshots are honest renders of the game's own code and
// the play-test driver can assert against a known position.

import { PITCH_W, PITCH_H, VIEW_W, VIEW_H, WORLD_X, WORLD_Y, WORLD_W, WORLD_H } from './config.js';
import { S, resetState, playerAt } from './state.js';

// The broadcast fit: the whole stadium bowl in one 16:9 frame.
const FIT = Math.min(VIEW_W / WORLD_W, VIEW_H / WORLD_H);

function broadcastCam() {
  // Centre on the BOWL (asymmetric: deep stand above, thin strip below),
  // not on the pitch, so roof and banner stay in frame.
  S.camera.x = WORLD_X + WORLD_W / 2;
  S.camera.y = WORLD_Y + WORLD_H / 2;
  S.camera.zoom = FIT;
}

function place(p, x, y, dirX = 0, dirY = 0) {
  p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  if (dirX || dirY) { const d = Math.hypot(dirX, dirY); p.dirX = dirX / d; p.dirY = dirY / d; }
}

function baseScene(score, clockSeconds) {
  resetState(4242);
  S.duration = 90 * 60;         // scenes are staged moments, not timed matches
  S.time = clockSeconds;
  S.score = score.slice();
  S.stats[0].possession = 310; S.stats[1].possession = 250;
  S.stats[0].shots = 6; S.stats[0].onTarget = 3; S.stats[0].corners = 3;
  S.stats[1].shots = 4; S.stats[1].onTarget = 2; S.stats[1].corners = 1;
  S.phase = 'play';
}

export function applyScene(name) {
  if (new URLSearchParams(location.search).get('freeze')) S.frozen = true;
  if (name === 'play') {
    baseScene([1, 0], 32 * 60 + 17);
    // Open play around the centre circle: Strikers in possession.
    const carrier = playerAt(0, 4);
    place(carrier, 470, 300, 1, 0.1);
    S.ball.owner = carrier; S.ball.lastTouch = 0;
    S.ball.x = carrier.x + 15; S.ball.y = carrier.y;   // at his feet
    S.human = carrier; S.humanIdx = 4;
    place(playerAt(0, 3), 420, 380, 1, -0.2);
    place(playerAt(0, 5), 560, 210, 1, 0.2);
    place(playerAt(0, 6), 585, 420, 1, -0.1);
    place(playerAt(1, 4), 605, 330, -1, 0);
    place(playerAt(1, 3), 615, 250, -1, 0.2);
    place(playerAt(1, 5), 640, 200, -1, 0.3);
    // Close tracking camera: ~60% of the pitch width, on the carrier.
    S.camera.x = 498; S.camera.y = 306; S.camera.zoom = VIEW_W / 615;
  } else if (name === 'attack') {
    baseScene([1, 0], 67 * 60 + 12);
    // A Striker breaks into the Waves box, support either side.
    const carrier = playerAt(0, 6);
    place(carrier, 818, 296, 1, 0.05);
    S.ball.owner = carrier; S.ball.lastTouch = 0;
    S.ball.x = carrier.x + 15; S.ball.y = carrier.y;   // at his feet
    S.human = carrier; S.humanIdx = 6;
    place(playerAt(0, 5), 770, 415, 1, -0.2);
    place(playerAt(0, 4), 730, 250, 1, 0.1);
    place(playerAt(1, 1), 908, 360, -1, -0.2);
    place(playerAt(1, 2), 920, 232, -1, 0.2);
    place(playerAt(1, 3), 822, 478, -1, -0.3);
    place(playerAt(1, 0), 972, 318, -1, 0);
    // Tight final-third camera: carrier big in frame, goal in shot.
    S.camera.x = 800; S.camera.y = 302; S.camera.zoom = VIEW_W / 600;
  } else if (name === 'goal') {
    baseScene([2, 0], 67 * 60 + 14);
    S.phase = 'goal';
    S.phaseT = 0.4;
    S.replay = null;
    S.replaying = false;
    S.lastTeamScored = 0;
    const scorer = playerAt(0, 6);
    place(scorer, 880, 330, 1, 0);
    scorer.celebrateT = 99;
    S.lastScorer = scorer;
    place(playerAt(0, 5), 840, 420, 0.6, -0.6);
    playerAt(0, 5).celebrateT = 99;
    place(playerAt(0, 4), 790, 260, 0.8, 0.3);
    playerAt(0, 4).celebrateT = 99;
    place(playerAt(1, 0), 966, 300, -1, 0);
    place(playerAt(1, 1), 900, 240, -0.5, 0.4);
    S.ball.owner = null;
    S.ball.x = 1012; S.ball.y = 316; S.ball.vx = 0; S.ball.vy = 0;
    S.banner = 'GOAL!';
    S.bannerT = 3.2;
    S.msg = 'ADAM SERHAN · SAHARA STRIKERS';
    S.msgT = 3.2;
    S.camera.x = 740; S.camera.y = 312; S.camera.zoom = 1.5;   // closer on the celebration
  } else if (name === 'fulltime') {
    baseScene([2, 1], 90 * 60);
    S.phase = 'fulltime';
    broadcastCam();
    S.winner = 0;
    S.bannerT = 0;
    S.stats[0].possession = 2820; S.stats[1].possession = 2580;
  }
}

// Expose the live state and flow controls to the maker's own test driver.
export function installTestHooks(api) {
  window.__tf = { S, ...api };
}

export const sceneFromUrl = () => new URLSearchParams(location.search).get('scene');
