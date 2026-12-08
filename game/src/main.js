// Top Football 7v7 — entry point: boots the game, runs the frame loop and
// routes input to the right system for the current phase (menus, match,
// set pieces, pause).

import { VIEW_W, VIEW_H } from './config.js';
import { S, resetState } from './state.js';
import { Input, initInput, postFrameInput, keyPressed } from './input.js';import { initAudio, toggleMute, uiClick } from './audio.js';
import { initRender, drawFrame, screenToWorldX, screenToWorldY } from './render.js';
import { updateMatch, startMatch, humanTakeSetpiece } from './match.js';
import { humanPass, humanShoot, humanTackle, switchPlayer } from './players.js';
import {
  initScreens, drawTitle, drawPause, drawFulltime, handleClick,
} from './screens.js';
import { applyScene, installTestHooks, sceneFromUrl } from './scenes.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

initRender(canvas);
initInput(canvas);
resetState(1);                       // a living pitch behind the title screen
S.phase = 'title';

initScreens({
  start: () => { initAudio(); uiClick(); startMatch(); },
  resume: () => { S.paused = false; uiClick(); },
  restart: () => { S.paused = false; startMatch(); },
  quitToTitle: () => { S.paused = false; S.phase = 'title'; uiClick(); },
  playAgain: () => { startMatch(); },
});

const scene = sceneFromUrl();
if (scene) applyScene(scene);
installTestHooks({ startMatch, Input, humanPass, humanShoot, humanTackle });

// ---- per-frame input routing ----

function routeInput() {
  // Mouse aim in world units, for passes and shots.
  Input.mouseWX = screenToWorldX(Input.mouseSX);
  Input.mouseWY = screenToWorldY(Input.mouseSY);

  if (keyPressed('KeyM')) toggleMute();

  const inMatch = ['kickoff', 'play', 'setpiece', 'goal'].includes(S.phase);

  if (keyPressed('Escape')) {
    if (inMatch) S.paused = !S.paused;
    else if (S.phase === 'fulltime') S.phase = 'title';
  }
  if (S.paused) {
    for (const c of Input.clicks) if (c.type === 'click') handleClick(c.x, c.y);
    return;
  }

  if (S.phase === 'title' || S.phase === 'fulltime') {
    for (const c of Input.clicks) if (c.type === 'click') { initAudio(); handleClick(c.x, c.y); }
    if (S.phase === 'title' && keyPressed('Enter')) startMatch();
    return;
  }

  if (S.phase === 'play') {
    if (keyPressed('Space')) switchPlayer();
    for (const c of Input.clicks) {
      const wx = screenToWorldX(c.x), wy = screenToWorldY(c.y);
      if (c.type === 'pass') {
        if (S.ball.owner === S.human) humanPass(wx, wy);
        else if (S.ball.owner && S.ball.owner.team !== 0) humanTackle();
      } else if (c.type === 'shoot') {
        humanShoot(wx, wy, c.held ?? 0.3);
      }
    }
  } else if (S.phase === 'setpiece') {
    for (const c of Input.clicks) {
      if (c.type === 'pass' || c.type === 'click') {
        humanTakeSetpiece(screenToWorldX(c.x), screenToWorldY(c.y));
      }
    }
  }
}

// ---- the frame loop ----

let last = performance.now();
let titleDrift = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;

  routeInput();

  if (!S.paused && !S.frozen) {
    if (S.phase === 'title') {
      // The ball drifts slowly so the title backdrop (and camera) lives.
      titleDrift += dt;
      S.ball.x = 500 + Math.sin(titleDrift * 0.24) * 190;
      S.ball.y = 310 + Math.cos(titleDrift * 0.31) * 120;
      S.ball.owner = null;
    } else {
      updateMatch(dt);
    }
  }

  drawFrame(S.paused ? 0 : dt);
  if (S.phase === 'title') drawTitle(canvas.getContext('2d'));
  else if (S.phase === 'fulltime') drawFulltime(canvas.getContext('2d'));
  if (S.paused) drawPause(canvas.getContext('2d'));

  postFrameInput(dt);
}
requestAnimationFrame(frame);
