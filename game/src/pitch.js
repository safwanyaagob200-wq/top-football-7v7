// Top Football 7v7 — the pitch, pre-rendered once per weather setting.
// Drawing 40+ markings every frame would waste the frame budget, so the
// whole ground — stripes, lines, boxes, goals and nets — is painted onto
// an offscreen canvas that the renderer blits through the camera.

import {
  PITCH_W, PITCH_H, GOAL_WIDTH, GOAL_DEPTH, BOX_W, BOX_H, SIX_W, SIX_H,
  CENTER_R, CORNER_R, PEN_R, WEATHERS,
} from './config.js';

export const MARGIN = 70;               // run-off apron around the lines
const SCALE = 1.5;                      // offscreen resolution multiplier

export function buildPitch(weatherIdx) {
  const w = WEATHERS[weatherIdx];
  const cv = document.createElement('canvas');
  cv.width = (PITCH_W + MARGIN * 2) * SCALE;
  cv.height = (PITCH_H + MARGIN * 2) * SCALE;
  const g = cv.getContext('2d');
  g.scale(SCALE, SCALE);
  g.translate(MARGIN, MARGIN);

  // Surround (apron) then the playing surface.
  g.fillStyle = w.dark ? '#17301d' : '#4e9a3e';
  g.fillRect(-MARGIN, -MARGIN, PITCH_W + MARGIN * 2, PITCH_H + MARGIN * 2);
  const bands = 12;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 === 0
      ? (w.dark ? '#1f4429' : '#63b34c')
      : (w.dark ? '#1a3a22' : '#57a843');
    g.fillRect((PITCH_W / bands) * i, 0, PITCH_W / bands + 1, PITCH_H);
  }
  if (w.rain) {                            // a wet sheen over everything
    g.fillStyle = 'rgba(140,170,190,0.13)';
    g.fillRect(-MARGIN, -MARGIN, PITCH_W + MARGIN * 2, PITCH_H + MARGIN * 2);
  }

  // ---- line markings ----
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 3;
  g.strokeRect(0, 0, PITCH_W, PITCH_H);
  line(g, PITCH_W / 2, 0, PITCH_W / 2, PITCH_H);
  circle(g, PITCH_W / 2, PITCH_H / 2, CENTER_R, true);
  spot(g, PITCH_W / 2, PITCH_H / 2);
  for (const s of [0, 1]) {                // both ends
    const x0 = s === 0 ? 0 : PITCH_W;
    const d = s === 0 ? 1 : -1;
    g.strokeRect(Math.min(x0, x0 + d * BOX_W), (PITCH_H - BOX_H) / 2, BOX_W, BOX_H);
    g.strokeRect(Math.min(x0, x0 + d * SIX_W), (PITCH_H - SIX_H) / 2, SIX_W, SIX_H);
    spot(g, x0 + d * PEN_R, PITCH_H / 2);
    arc(g, x0 + d * PEN_R, PITCH_H / 2, 52, s === 0 ? -0.9 : Math.PI - 0.9, s === 0 ? 0.9 : Math.PI + 0.9);
  }
  for (const [cx, cy] of [[0, 0], [PITCH_W, 0], [0, PITCH_H], [PITCH_W, PITCH_H]]) {
    g.beginPath();
    g.arc(cx, cy, CORNER_R, 0, Math.PI * 2);
    g.stroke();
  }

  drawGoal(g, 0, -1, w);
  drawGoal(g, PITCH_W, 1, w);
  return cv;
}

// A goal: net box behind the line, white frame, crosshatch mesh.
function drawGoal(g, x, dir, w) {
  const cy = PITCH_H / 2;
  const top = cy - GOAL_WIDTH / 2;
  g.fillStyle = w.dark ? 'rgba(210,220,230,0.20)' : 'rgba(240,248,255,0.28)';
  g.fillRect(Math.min(x, x + dir * GOAL_DEPTH), top, GOAL_DEPTH, GOAL_WIDTH);
  g.strokeStyle = 'rgba(230,238,245,0.5)';
  g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    line(g, x + dir * (GOAL_DEPTH / 4) * i, top, x + dir * (GOAL_DEPTH / 4) * i, top + GOAL_WIDTH);
    line(g, Math.min(x, x + dir * GOAL_DEPTH), top + (GOAL_WIDTH / 4) * i, Math.max(x, x + dir * GOAL_DEPTH), top + (GOAL_WIDTH / 4) * i);
  }
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(x, top);
  g.lineTo(x + dir * GOAL_DEPTH, top);
  g.lineTo(x + dir * GOAL_DEPTH, top + GOAL_WIDTH);
  g.lineTo(x, top + GOAL_WIDTH);
  g.stroke();
}

function line(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
function circle(g, x, y, r, strokeOnly) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
  if (strokeOnly) g.stroke(); else g.fill();
}
function spot(g, x, y) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
function arc(g, x, y, r, a0, a1) { g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); }

// World-to-pitch-canvas offset: the pitch canvas pixel for world (0,0).
export const pitchCanvasScale = SCALE;
export const pitchOffset = MARGIN;
