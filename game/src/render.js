// Top Football 7v7 — rendering: broadcast camera, pitch, players, ball.
// The camera trails the ball with a gentle lag, breathes in a little when
// an attack reaches the final third, and shakes on goals. Particles come
// from a fixed pool — nothing is allocated in the frame loop.

import {
  PITCH_W, PITCH_H, PLAYER_R, TEAMS, WEATHERS, VIEW_W, VIEW_H, clamp, lerp,
} from './config.js';
import { S } from './state.js';
import { buildPitch, MARGIN, pitchCanvasScale } from './pitch.js';
import { drawHUD } from './hud.js';

let cv = null, g = null;
let pitchCv = null, pitchWeather = -1;
let lastPhase = '';

export function initRender(canvas) {
  cv = canvas;
  g = cv.getContext('2d');
}

// ---- particles (fixed pool) ----
const P_MAX = 260;
const parts = [];
for (let i = 0; i < P_MAX; i++) parts.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, color: '#fff', grav: 0 });
let pCursor = 0;

export function spawnParticles(x, y, n, colors, spread, up) {
  for (let k = 0; k < n; k++) {
    const p = parts[pCursor]; pCursor = (pCursor + 1) % P_MAX;
    const a = S.rng() * Math.PI * 2, sp = (0.3 + S.rng() * 0.7) * spread;
    p.on = true;
    p.x = x; p.y = y;
    p.vx = Math.cos(a) * sp;
    p.vy = Math.sin(a) * sp - up;
    p.max = 0.7 + S.rng() * 0.9;
    p.life = p.max;
    p.size = 2 + S.rng() * 3.4;
    p.color = colors[(S.rng() * colors.length) | 0];
    p.grav = 260;
  }
}

function updateParticles(dt) {
  for (const p of parts) {
    if (!p.on) continue;
    p.life -= dt;
    if (p.life <= 0) { p.on = false; continue; }
    p.vy += p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

// ---- rain (screen-space streaks, recycled) ----
const RAIN_N = 110;
const drops = [];
for (let i = 0; i < RAIN_N; i++) drops.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, s: 620 + Math.random() * 260 });

// ---- camera ----

function updateCamera(dt) {
  const c = S.camera, b = S.ball;
  if (S.frozen) return;             // staged scenes keep their framing
  let targetZoom = 1.66;
  if (b.x > PITCH_W * 0.72 || b.x < PITCH_W * 0.28) targetZoom = 1.86;   // attacks breathe in
  if (S.phase === 'title') targetZoom = 1.28;
  c.zoom = lerp(c.zoom, targetZoom, 1 - Math.exp(-2.2 * dt));
  const tx = clamp(b.x, VIEW_W / c.zoom / 2 - 30, PITCH_W - VIEW_W / c.zoom / 2 + 30);
  const ty = clamp(b.y, VIEW_H / c.zoom / 2 - 30, PITCH_H - VIEW_H / c.zoom / 2 + 30);
  const lag = 1 - Math.exp(-5.2 * dt);
  c.x = lerp(c.x, tx, lag);
  c.y = lerp(c.y, ty, lag);
  if (c.shake > 0.1) c.shake *= Math.exp(-5 * dt); else c.shake = 0;
}

export const worldToScreenX = (wx) => (wx - S.camera.x) * S.camera.zoom + VIEW_W / 2;
export const worldToScreenY = (wy) => (wy - S.camera.y) * S.camera.zoom + VIEW_H / 2;
export const screenToWorldX = (sx) => (sx - VIEW_W / 2) / S.camera.zoom + S.camera.x;
export const screenToWorldY = (sy) => (sy - VIEW_H / 2) / S.camera.zoom + S.camera.y;

// ---- frame ----

export function drawFrame(dt) {
  if (pitchWeather !== S.weather) {
    pitchCv = buildPitch(S.weather);
    pitchWeather = S.weather;
  }
  updateCamera(dt);
  updateParticles(dt);
  if (S.phase === 'goal' && lastPhase !== 'goal') {
    const t = TEAMS[S.lastTeamScored];
    spawnParticles(S.ball.x, S.ball.y - 10, 90, [t.kit, t.trim, '#ffffff', '#ffd94d'], 190, 190);
  }
  lastPhase = S.phase;

  const c = S.camera;
  const shX = c.shake ? (S.rng() - 0.5) * c.shake : 0;
  const shY = c.shake ? (S.rng() - 0.5) * c.shake : 0;

  // Pitch blit: the visible world rect, mapped into the pitch canvas.
  const vw = VIEW_W / c.zoom, vh = VIEW_H / c.zoom;
  const left = c.x - vw / 2, top = c.y - vh / 2;
  g.fillStyle = WEATHERS[S.weather].dark ? '#0c1f12' : '#3c7a31';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.drawImage(
    pitchCv,
    (left + MARGIN) * pitchCanvasScale, (top + MARGIN) * pitchCanvasScale,
    vw * pitchCanvasScale, vh * pitchCanvasScale,
    shX, shY, VIEW_W, VIEW_H,
  );

  // Entities, sorted loosely by y so lower players overlap upper ones.
  const drawList = S.players.slice().sort((a, b) => a.y - b.y);
  for (const p of drawList) drawPlayer(p);
  drawBall();
  drawParticles();

  if (WEATHERS[S.weather].rain) drawRain(dt);
  if (WEATHERS[S.weather].dark) drawFloodlights();
  if (S.replaying) drawLetterbox();

  drawHUD(g);
}

function drawPlayer(p) {
  const x = worldToScreenX(p.x), y = worldToScreenY(p.y);
  const z = S.camera.zoom;
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? team.gkKit : team.kit;
  const bounce = p.celebrateT > 0 ? Math.abs(Math.sin(S.phaseT * 10 + p.idx)) * 5 : 0;

  // Shadow
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath();
  g.ellipse(x, y + 9 * z * 0.6, PLAYER_R * z * 0.95, PLAYER_R * z * 0.42, 0, 0, Math.PI * 2);
  g.fill();

  g.save();
  g.translate(x, y - bounce);
  if (p.slideT > 0) { g.rotate(Math.atan2(p.dirY, p.dirX)); g.scale(1.45, 0.8); g.rotate(-Math.atan2(p.dirY, p.dirX)); }
  // Body: kit circle with the club band across the chest.
  const bodyR = PLAYER_R * z * 0.74;
  g.beginPath();
  g.arc(0, 0, bodyR, 0, Math.PI * 2);
  g.fillStyle = kit;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.stroke();
  g.save();
  g.beginPath();
  g.arc(0, 0, bodyR, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = team.trim;
  g.fillRect(-bodyR, -bodyR * 0.26, bodyR * 2, bodyR * 0.52);
  g.restore();
  // Hair first, then the head over it, so a dark crescent reads as hair.
  const hx = p.dirX * bodyR * 0.34, hy = p.dirY * bodyR * 0.34;
  g.beginPath();
  g.arc(hx - p.dirX * 2.2, hy - p.dirY * 2.2, bodyR * 0.46, 0, Math.PI * 2);
  g.fillStyle = '#2c1c10';
  g.fill();
  g.beginPath();
  g.arc(hx, hy, bodyR * 0.42, 0, Math.PI * 2);
  g.fillStyle = '#e8b08a';
  g.fill();
  g.restore();

  // The person's marker: a red triangle and a soft ring, like TV games use.
  if (p === S.human && (S.phase === 'play' || S.phase === 'setpiece')) {
    const bob = Math.sin(performance.now() / 240) * 2.4;
    g.fillStyle = '#ff3b30';
    g.beginPath();
    g.moveTo(x, y - 26 * z * 0.62 + bob);
    g.lineTo(x - 6.4, y - 35 * z * 0.62 + bob);
    g.lineTo(x + 6.4, y - 35 * z * 0.62 + bob);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,59,48,0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(x, y + 9 * z * 0.6, PLAYER_R * z * 1.05, PLAYER_R * z * 0.5, 0, 0, Math.PI * 2);
    g.stroke();
  }
  // A white marker floats over the AI carrier so attacks read clearly.
  if (S.ball.owner === p && p !== S.human) {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.moveTo(x, y - 24 * z * 0.62);
    g.lineTo(x - 4.6, y - 31 * z * 0.62);
    g.lineTo(x + 4.6, y - 31 * z * 0.62);
    g.closePath();
    g.fill();
  }
}

function drawBall() {
  const b = S.ball;
  const x = worldToScreenX(b.x), y = worldToScreenY(b.y);
  const z = S.camera.zoom;
  const h = b.z * z * 0.55;
  g.fillStyle = 'rgba(0,0,0,0.30)';
  g.beginPath();
  g.ellipse(x, y + 4, (7 + b.z * 0.05) * z * 0.6, 3.4 * z * 0.6, 0, 0, Math.PI * 2);
  g.fill();
  const r = (7 + b.z * 0.045) * z * 0.62;
  g.beginPath();
  g.arc(x, y - h, r, 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  g.lineWidth = 1.4;
  g.strokeStyle = 'rgba(0,0,0,0.45)';
  g.stroke();
  g.fillStyle = '#1c1c22';
  g.beginPath(); g.arc(x, y - h, r * 0.30, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    g.beginPath();
    g.arc(x + Math.cos(a) * r * 0.68, y - h + Math.sin(a) * r * 0.68, r * 0.20, 0, Math.PI * 2);
    g.fill();
  }
}

function drawParticles() {
  for (const p of parts) {
    if (!p.on) continue;
    g.globalAlpha = Math.max(0, p.life / p.max);
    g.fillStyle = p.color;
    const x = worldToScreenX(p.x), y = worldToScreenY(p.y);
    g.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size * 0.7);
  }
  g.globalAlpha = 1;
}

function drawRain(dt) {
  g.strokeStyle = 'rgba(200,225,245,0.45)';
  g.lineWidth = 1.4;
  g.beginPath();
  for (const d of drops) {
    d.y += d.s * dt;
    d.x += d.s * dt * 0.18;
    if (d.y > VIEW_H) { d.y = -12; d.x = Math.random() * VIEW_W; }
    g.moveTo(d.x, d.y);
    g.lineTo(d.x - 3, d.y + 13);
  }
  g.stroke();
}

function drawFloodlights() {
  const grad = g.createRadialGradient(VIEW_W / 2, -80, 60, VIEW_W / 2, -80, 760);
  grad.addColorStop(0, 'rgba(255,244,200,0.16)');
  grad.addColorStop(1, 'rgba(255,244,200,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.fillStyle = 'rgba(6,10,26,0.14)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawLetterbox() {
  g.fillStyle = '#000';
  g.fillRect(0, 0, VIEW_W, 44);
  g.fillRect(0, VIEW_H - 44, VIEW_W, 44);
  g.fillStyle = '#ff3b30';
  g.beginPath(); g.arc(34, 22, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 17px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText('REPLAY', 50, 28);
}
