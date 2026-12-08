// Top Football 7v7 — rendering: broadcast camera, stadium, players, ball.
// The camera frames the WHOLE pitch inside its stadium bowl like a TV
// broadcast, drifting a little toward the ball and breathing in when an
// attack reaches the final third. The stadium is pre-rendered in layers
// (see pitch.js); the frame loop only blits them and draws the figures.
// Particles come from a fixed pool — nothing is allocated per frame.

import {
  PITCH_W, PITCH_H, TEAMS, WEATHERS, VIEW_W, VIEW_H,
  WORLD_X, WORLD_Y, WORLD_W, WORLD_H, clamp, lerp,
} from './config.js';
import { S } from './state.js';
import { buildStadium, buildCrowd, STADIUM_SCALE } from './pitch.js';
import { drawHUD } from './hud.js';

let cv = null, g = null;
let stadCv = null, stadWeather = -1;
let crowdCvs = null;
let lastPhase = '';
let animT = 0, frameDt = 0;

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

// ---- camera: one broadcast frame for the whole bowl ----

const FIT_ZOOM = Math.min(VIEW_W / WORLD_W, VIEW_H / WORLD_H);

function updateCamera(dt) {
  const c = S.camera, b = S.ball;
  if (S.frozen) return;             // staged scenes keep their framing
  let tz = FIT_ZOOM;
  let tcx = WORLD_X + WORLD_W / 2, tcy = WORLD_Y + WORLD_H / 2;
  if (S.phase === 'play' || S.phase === 'setpiece') {
    const inFinal = b.x > PITCH_W * 0.7 || b.x < PITCH_W * 0.3;
    tz = FIT_ZOOM * (inFinal ? 1.07 : 1.02);
    tcx = WORLD_X + WORLD_W / 2 + (b.x - PITCH_W / 2) * 0.14;
    tcy = WORLD_Y + WORLD_H / 2 + (b.y - PITCH_H / 2) * 0.14;
  } else if (S.phase === 'goal') {
    tz = FIT_ZOOM * 1.05;
    tcx = WORLD_X + WORLD_W / 2 + (b.x - PITCH_W / 2) * 0.2;
    tcy = WORLD_Y + WORLD_H / 2;
  }
  c.zoom = lerp(c.zoom, tz, 1 - Math.exp(-2.4 * dt));
  const vw = VIEW_W / c.zoom, vh = VIEW_H / c.zoom;
  const lag = 1 - Math.exp(-5.2 * dt);
  c.x = lerp(c.x, clamp(tcx, WORLD_X + vw / 2, WORLD_X + WORLD_W - vw / 2), lag);
  c.y = lerp(c.y, clamp(tcy, WORLD_Y + vh / 2, WORLD_Y + WORLD_H - vh / 2), lag);
  if (c.shake > 0.1) c.shake *= Math.exp(-5 * dt); else c.shake = 0;
}

export const worldToScreenX = (wx) => (wx - S.camera.x) * S.camera.zoom + VIEW_W / 2;
export const worldToScreenY = (wy) => (wy - S.camera.y) * S.camera.zoom + VIEW_H / 2;
export const screenToWorldX = (sx) => (sx - VIEW_W / 2) / S.camera.zoom + S.camera.x;
export const screenToWorldY = (sy) => (sy - VIEW_H / 2) / S.camera.zoom + S.camera.y;

// ---- frame ----

export function drawFrame(dt) {
  frameDt = dt;
  animT += dt;
  if (stadWeather !== S.weather) {
    stadCv = buildStadium(S.weather);
    stadWeather = S.weather;
  }
  if (!crowdCvs) crowdCvs = buildCrowd();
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

  // Stadium blit: static layer, then the animated crowd layer above it.
  const vw = VIEW_W / c.zoom, vh = VIEW_H / c.zoom;
  const sx = (c.x - vw / 2 - WORLD_X) * STADIUM_SCALE;
  const sy = (c.y - vh / 2 - WORLD_Y) * STADIUM_SCALE;
  const sw = vw * STADIUM_SCALE, sh = vh * STADIUM_SCALE;
  g.fillStyle = '#0a0d12';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.drawImage(stadCv, sx, sy, sw, sh, shX, shY, VIEW_W, VIEW_H);
  const crowdFrame = crowdCvs[Math.floor(performance.now() / (S.phase === 'goal' ? 150 : 430)) % 2];
  const crowdBob = S.phase === 'goal'
    ? Math.abs(Math.sin(performance.now() / 170)) * 3.2
    : Math.sin(performance.now() / 1100) * 0.7;
  g.drawImage(crowdFrame, sx, sy, sw, sh, shX, shY + crowdBob, VIEW_W, VIEW_H);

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

// ---- players as little broadcast figures ----

const SKINS = ['#e8b08a', '#c68863', '#8a5a3b', '#f0c8a0'];
const HAIRS = ['#241708', '#0d0d0f', '#4a2f16', '#b98a1e', '#30303a'];

function drawPlayer(p) {
  const x = worldToScreenX(p.x), y = worldToScreenY(p.y);
  const z = S.camera.zoom;
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? team.gkKit : team.kit;
  const speed = Math.hypot(p.vx, p.vy);
  const stride = clamp(speed / 175, 0, 1);
  p.animPh = (p.animPh || 0) + frameDt * (3 + 13 * stride);
  const H = 53 * z;                                   // figure height, px
  const bounce = p.celebrateT > 0
    ? Math.abs(Math.sin(animT * 10 + p.idx * 1.3)) * H * 0.10
    : Math.abs(Math.sin(p.animPh)) * H * 0.03 * stride;

  // Soft shadow at the feet.
  g.fillStyle = 'rgba(0,0,0,0.30)';
  g.beginPath();
  g.ellipse(x, y + 2, H * 0.30, H * 0.105, 0, 0, Math.PI * 2);
  g.fill();

  g.save();
  g.translate(x, y - bounce);
  if (p.slideT > 0) {                                 // a lunge stretches low
    const a = Math.atan2(p.dirY, p.dirX);
    g.rotate(a); g.scale(1.35, 0.55); g.rotate(-a);
  }
  drawFigure(p, team, kit, H, stride);
  g.restore();

  // The person's marker: a red triangle and a soft ring, like TV games use.
  if (p === S.human && (S.phase === 'play' || S.phase === 'setpiece')) {
    const bob = Math.sin(performance.now() / 240) * 2.4;
    const topY = y - bounce - H * 1.05;
    g.fillStyle = '#ff3b30';
    g.beginPath();
    g.moveTo(x, topY - 3 + bob);
    g.lineTo(x - 6.4, topY - 12 + bob);
    g.lineTo(x + 6.4, topY - 12 + bob);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,59,48,0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(x, y + 2, H * 0.34, H * 0.13, 0, 0, Math.PI * 2);
    g.stroke();
  }
  // A white marker floats over the AI carrier so attacks read clearly.
  if (S.ball.owner === p && p !== S.human) {
    const topY = y - bounce - H * 1.05;
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.moveTo(x, topY - 3);
    g.lineTo(x - 4.6, topY - 10);
    g.lineTo(x + 4.6, topY - 10);
    g.closePath();
    g.fill();
  }
}

// One player figure in local space: feet at (0,0), head toward -y.
function drawFigure(p, team, kit, H, stride) {
  const sw = Math.sin(p.animPh || 0) * stride;        // leg swing, -1..1
  const dirx = p.dirX, diry = p.dirY;
  const hipY = -H * 0.42, shY = -H * 0.86;
  const lean = dirx * H * 0.035;
  const skin = SKINS[(p.idx * 2 + p.team) % SKINS.length];
  const hair = HAIRS[(p.idx + p.team * 3) % HAIRS.length];

  // Legs: socks swinging along the facing, with a little lift mid-stride.
  // A dark under-stroke keeps the legs readable against the grass.
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const f = sw * s;
    const hx = lean * 0.3 - diry * s * H * 0.085;
    const fx = dirx * f * H * 0.15 - diry * s * H * 0.09;
    const fy = diry * f * H * 0.06 - Math.max(0, Math.cos(p.animPh || 0) * s) * H * 0.045 * stride;
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = H * 0.125;
    g.beginPath();
    g.moveTo(hx, hipY);
    g.lineTo(fx, fy - H * 0.03);
    g.stroke();
    g.strokeStyle = team.socks;
    g.lineWidth = H * 0.10;
    g.beginPath();
    g.moveTo(hx, hipY);
    g.lineTo(fx, fy - H * 0.03);
    g.stroke();
    g.fillStyle = '#14151a';                          // boot
    g.beginPath();
    g.ellipse(fx + dirx * H * 0.02, fy - H * 0.015, H * 0.075, H * 0.038, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Shorts.
  g.fillStyle = team.shorts;
  g.beginPath();
  g.roundRect(lean * 0.45 - H * 0.17, hipY - H * 0.045, H * 0.34, H * 0.18, H * 0.04);
  g.fill();
  // Torso in the kit, with the club band clipped across it.
  g.save();
  g.beginPath();
  g.roundRect(lean - H * 0.185, shY, H * 0.37, hipY - shY + H * 0.07, H * 0.07);
  g.fillStyle = kit;
  g.fill();
  g.clip();
  g.fillStyle = team.trim;
  if (p.team === 0) {                                 // gold: two black bands
    g.fillRect(lean - H * 0.19, shY + H * 0.10, H * 0.38, H * 0.065);
    g.fillRect(lean - H * 0.19, shY + H * 0.245, H * 0.38, H * 0.065);
  } else {                                            // teal: one white band
    g.fillRect(lean - H * 0.19, hipY - H * 0.045, H * 0.38, H * 0.075);
  }
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.30)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(lean - H * 0.185, shY, H * 0.37, hipY - shY + H * 0.07, H * 0.07);
  g.stroke();
  // Squad number on the shirt.
  g.fillStyle = p.team === 0 ? '#17130a' : '#ffffff';
  g.font = `900 ${H * 0.20}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(p.num), lean, (shY + hipY) / 2 + H * 0.03);
  g.textBaseline = 'alphabetic';
  // Arms, swinging against the legs; gloves for the keeper.
  for (const s of [-1, 1]) {
    const hx = lean + s * H * 0.20;
    const hy = hipY + H * 0.03 - sw * s * H * 0.05 * stride;
    g.strokeStyle = kit;
    g.lineWidth = H * 0.075;
    g.beginPath();
    g.moveTo(lean + s * H * 0.17, shY + H * 0.05);
    g.lineTo(hx, hy);
    g.stroke();
    g.fillStyle = p.role === 'GK' ? '#ffffff' : skin;
    g.beginPath();
    g.arc(hx, hy, p.role === 'GK' ? H * 0.06 : H * 0.045, 0, Math.PI * 2);
    g.fill();
  }
  // Head: hair crescent behind, face in front, both nudged by the facing.
  const headR = H * 0.10, headY = shY - headR * 0.92;
  g.fillStyle = hair;
  g.beginPath();
  g.arc(lean - dirx * H * 0.02, headY - H * 0.012, headR * 1.04, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = skin;
  g.beginPath();
  g.arc(lean + dirx * H * 0.025, headY + diry * H * 0.01, headR, 0, Math.PI * 2);
  g.fill();
}

function drawBall() {
  const b = S.ball;
  const x = worldToScreenX(b.x), y = worldToScreenY(b.y);
  const z = S.camera.zoom;
  const h = b.z * z * 0.5;
  // The shadow shrinks and fades as the ball climbs.
  g.fillStyle = `rgba(0,0,0,${Math.max(0.10, 0.30 - b.z * 0.0025)})`;
  g.beginPath();
  g.ellipse(x, y + 4, Math.max(2.5, (9 - b.z * 0.03) * z * 0.6), Math.max(1.2, 3.6 * z * 0.6), 0, 0, Math.PI * 2);
  g.fill();
  const r = (9.5 + b.z * 0.05) * z * 0.62;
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
  for (const fx of [150, VIEW_W - 150]) {
    const grad = g.createRadialGradient(fx, -40, 40, fx, -40, 560);
    grad.addColorStop(0, 'rgba(255,244,200,0.13)');
    grad.addColorStop(1, 'rgba(255,244,200,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  g.fillStyle = 'rgba(6,10,26,0.12)';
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
