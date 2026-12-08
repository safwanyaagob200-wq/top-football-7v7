// Top Football 7v7 — rendering: broadcast camera, stadium, players, ball.
// A wide shot frames the whole stadium bowl for the menus; in play a
// tracking broadcast camera sits close on the ball like TV coverage, and
// the radar minimap carries the full-pitch picture. The stadium is
// pre-rendered in layers (see pitch.js); the frame loop only blits them
// and draws the figures. Particles come from a fixed pool — nothing is
// allocated per frame.

import {
  PITCH_W, PITCH_H, TEAMS, WEATHERS, VIEW_W, VIEW_H, FIGURE_H,
  CAM_VIEW_WIDE, CAM_VIEW_PLAY, CAM_VIEW_TIGHT,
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

// ---- camera: wide for menus, a tracking broadcast camera in play ----
// In play the camera sits close on the ball — roughly 60% of the pitch
// width fills the screen — panning smoothly with a touch of lead into
// the ball's motion, tightening in the final third, opening out at
// kickoff, and clamping to the bowl so a goal stays framed whenever
// the ball is near it. The radar minimap carries the full-pitch picture.

const FIT_ZOOM = Math.min(VIEW_W / WORLD_W, VIEW_H / WORLD_H);
const ZOOM_GOAL = 1.55;                  // celebration close-up

function updateCamera(dt) {
  const c = S.camera, b = S.ball;
  if (S.frozen) return;             // staged scenes keep their framing
  let tz = FIT_ZOOM;
  let tcx = WORLD_X + WORLD_W / 2, tcy = WORLD_Y + WORLD_H / 2;
  if (S.phase === 'kickoff') {
    tz = VIEW_W / CAM_VIEW_WIDE;
    tcx = b.x; tcy = b.y;
  } else if (S.phase === 'play' || S.phase === 'setpiece') {
    const inFinal = b.x > PITCH_W - 320 || b.x < 320;
    tz = VIEW_W / (inFinal ? CAM_VIEW_TIGHT : CAM_VIEW_PLAY);
    // Lead the ball a little into its motion, and ahead of the carrier.
    let leadX = clamp(b.vx * 0.16, -64, 64);
    if (b.owner) leadX += b.owner.dirX * 26;
    tcx = b.x + leadX;
    tcy = b.y + clamp(b.vy * 0.10, -34, 34);
  } else if (S.phase === 'goal') {
    tz = ZOOM_GOAL;
    tcx = b.x; tcy = b.y;
  }
  c.zoom = lerp(c.zoom, tz, 1 - Math.exp(-2.3 * dt));
  const vw = VIEW_W / c.zoom, vh = VIEW_H / c.zoom;
  const lag = 1 - Math.exp(-4.6 * dt);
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

// ---- players as broadcast figures with real human proportions ----
// Roughly seven and a half heads tall: a small head, an athletic torso
// in the club shirt, shorts, long legs with knee socks and boots. No
// chibi proportions — the figures are drawn like little footballers.

const SKINS = ['#f2c9a4', '#e8b08a', '#d69a68', '#b57a4a', '#8a5a3b', '#5f3d24'];
const HAIRS = ['#241708', '#0d0d0f', '#4a2f16', '#6b4423', '#b98a1e', '#8f8f96', '#30303a'];

function drawPlayer(p) {
  const x = worldToScreenX(p.x), y = worldToScreenY(p.y);
  const z = S.camera.zoom;
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? team.gkKit : team.kit;
  const speed = Math.hypot(p.vx, p.vy);
  const stride = clamp(speed / 175, 0, 1);
  p.animPh = (p.animPh || 0) + frameDt * (3 + 13 * stride);
  const H = FIGURE_H * z;                             // figure height, px
  const bounce = p.celebrateT > 0
    ? Math.abs(Math.sin(animT * 10 + p.idx * 1.3)) * H * 0.10
    : Math.abs(Math.sin(p.animPh)) * H * 0.022 * stride;

  // Soft shadow at the feet.
  g.fillStyle = 'rgba(0,0,0,0.30)';
  g.beginPath();
  g.ellipse(x, y + 2, H * 0.25, H * 0.09, 0, 0, Math.PI * 2);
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
    g.ellipse(x, y + 2, H * 0.29, H * 0.11, 0, 0, Math.PI * 2);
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
// Proportions follow a real athlete (~7.5 heads): head diameter 0.135H,
// shoulders 0.26H wide, legs half the figure. The facing foreshortens
// the y axis (0.6), so strides and leans read shorter vertically.
function drawFigure(p, team, kit, H, stride) {
  const ph = p.animPh || 0;
  const dirx = p.dirX, diry = p.dirY;
  const px = -diry, py = dirx;                        // lateral (shoulder) axis
  // Screen-space limb spread: the figure is an upright broadcast sprite,
  // so its shoulder/hip axis is HORIZONTAL on screen whatever the world
  // facing is — using the world perpendicular (px, py) stacks the limbs
  // along the body whenever the player faces sideways and they vanish.
  // Facing only narrows the spread in profile and adds a hint of tilt.
  const latS = 0.62 + 0.38 * Math.abs(diry);
  const lx = latS, ly = py * 0.18 * latS;
  const skin = SKINS[(p.idx * 3 + p.team * 2) % SKINS.length];
  const hair = HAIRS[(p.idx * 2 + p.team * 3) % HAIRS.length];
  const carrying = S.ball && S.ball.owner === p;
  const leanF = 0.045 + (carrying ? 0.035 : 0);       // forward lean along facing
  const leanX = dirx * H * leanF, leanY = diry * H * leanF * 0.6;

  const shY = -H * 0.845;                             // shoulder line
  const hipY = -H * 0.50;                             // hip line
  const shX = leanX, shYy = shY + leanY;              // shoulder centre

  // ---- legs: thigh, knee, sock, boot, on a two-beat run cycle ----
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const th = ph + (s > 0 ? Math.PI : 0);            // legs in antiphase
    const swing = Math.sin(th) * stride;
    const lift = Math.max(0, Math.cos(th)) * stride;
    const hx = lx * s * H * 0.066, hy = hipY + leanY * 0.5 + ly * s * H * 0.02;
    // The foot must reach the GROUND (local y ≈ 0): the leg spans the
    // full hip-to-ground half of the figure, swinging fore/aft with the
    // stride and lifting off the turf at the top of the cycle.
    const fx = lx * s * H * 0.088 + dirx * swing * H * 0.17;
    const fy = -H * 0.015 + diry * swing * H * 0.10 - lift * H * 0.085 + ly * s * H * 0.026;
    const kx = (hx + fx) / 2 + dirx * H * 0.045;      // knee leads the stride
    const ky = (hy + fy) / 2 + diry * H * 0.025 - lift * H * 0.02;
    // thigh (skin, mostly under the shorts) with a dark reading edge
    g.strokeStyle = 'rgba(0,0,0,0.34)';
    g.lineWidth = H * 0.098;
    g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.stroke();
    g.strokeStyle = skin;
    g.lineWidth = H * 0.082;
    g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.stroke();
    // sock from the knee down: team colour with a contrasting top band,
    // thick enough to read as a leg at broadcast distance
    const ax = fx, ay = fy - H * 0.034;               // ankle point
    g.strokeStyle = 'rgba(0,0,0,0.34)';
    g.lineWidth = H * 0.092;
    g.beginPath(); g.moveTo(kx, ky); g.lineTo(ax, ay); g.stroke();
    g.strokeStyle = team.socks;
    g.lineWidth = H * 0.086;
    g.beginPath(); g.moveTo(kx, ky); g.lineTo(ax, ay); g.stroke();
    // contrasting turnover band at the top of the sock
    g.strokeStyle = team.trim;
    g.lineWidth = H * 0.082;
    g.beginPath();
    g.moveTo(kx, ky);
    g.lineTo(kx + (ax - kx) * 0.30, ky + (ay - ky) * 0.30);
    g.stroke();
    // boot: a big, dark, clearly foot-shaped blob with a pale sole edge,
    // oversized on purpose so feet read at screenshot distance
    const bang = Math.atan2(diry * 0.6, dirx) * 0.55;
    const bcx = fx + dirx * H * 0.036, bcy = fy - H * 0.016 + diry * H * 0.012;
    g.fillStyle = '#101116';
    g.beginPath();
    g.ellipse(bcx, bcy, H * 0.105, H * 0.052, bang, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.38)';
    g.lineWidth = Math.max(1.1, H * 0.014);
    g.beginPath();
    g.ellipse(bcx, bcy, H * 0.105, H * 0.052, bang, 0, Math.PI * 2);
    g.stroke();
  }

  // ---- shorts ----
  g.fillStyle = team.shorts;
  g.beginPath();
  g.roundRect(shX * 0.5 - H * 0.115, hipY - H * 0.055 + leanY * 0.5, H * 0.23, H * 0.155, H * 0.035);
  g.fill();

  // (arms are drawn after the torso, below, so the shirt never hides them)

  // ---- torso: tapered shirt with the club pattern clipped inside ----
  const topW = H * 0.122, botW = H * 0.096;           // shoulder / waist half-widths
  const waistY = hipY + H * 0.04 + leanY * 0.55;
  g.save();
  g.beginPath();
  g.moveTo(shX - topW, shYy);
  g.lineTo(shX + topW, shYy);
  g.lineTo(shX * 0.55 + botW, waistY);
  g.lineTo(shX * 0.55 - botW, waistY);
  g.closePath();
  g.fillStyle = kit;
  g.fill();
  g.clip();
  if (p.team === 0) {                                 // Strikers: black stripes on gold
    g.fillStyle = team.trim;
    for (const off of [-0.088, 0, 0.088]) {
      g.fillRect(shX + off * H - H * 0.026, shYy - H * 0.02, H * 0.052, H * 0.42);
    }
  } else {                                            // Waves: white trim on teal
    g.fillStyle = team.trim;
    g.fillRect(shX - topW - H * 0.01, waistY - H * 0.052, H * 0.30, H * 0.045);   // hem band
    g.fillRect(shX - topW + H * 0.006, shYy, H * 0.02, H * 0.40);                // side trims
    g.fillRect(shX + topW - H * 0.026, shYy, H * 0.02, H * 0.40);
  }
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.30)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(shX - topW, shYy);
  g.lineTo(shX + topW, shYy);
  g.lineTo(shX * 0.55 + botW, waistY);
  g.lineTo(shX * 0.55 - botW, waistY);
  g.closePath();
  g.stroke();
  // Squad number on the shirt back.
  g.fillStyle = p.team === 0 ? '#17130a' : '#ffffff';
  g.font = `900 ${H * 0.165}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(p.num), shX * 0.8, (shYy + waistY) / 2 + H * 0.012);
  g.textBaseline = 'alphabetic';

  // ---- arms: sleeved upper arm, bare forearm, swinging against the legs ----
  // Drawn OVER the torso, thick with a dark reading edge, and long enough
  // that the hands hang beside the shorts (not on the shirt), ending in a
  // distinct hand — so arms and hands read at broadcast distance.
  for (const s of [-1, 1]) {
    const th = ph + (s > 0 ? Math.PI : 0);
    const swing = -Math.sin(th) * stride;             // counter to same-side leg
    const sx0 = shX + lx * s * H * 0.122, sy0 = shYy + ly * s * H * 0.05 + H * 0.012;
    const ex = sx0 + lx * s * H * 0.072 + dirx * swing * H * 0.045;   // elbows angle out
    const ey = sy0 + H * 0.155 + diry * swing * H * 0.027;
    const hx2 = ex + dirx * swing * H * 0.075 + lx * s * H * 0.052;
    const hy2 = ey + H * 0.185 + diry * swing * H * 0.045;
    // upper arm: dark edge, then the kit-coloured sleeve
    g.strokeStyle = 'rgba(0,0,0,0.34)';
    g.lineWidth = H * 0.108;
    g.beginPath(); g.moveTo(sx0, sy0); g.lineTo(ex, ey); g.stroke();
    g.strokeStyle = kit;                              // sleeve
    g.lineWidth = H * 0.092;
    g.beginPath(); g.moveTo(sx0, sy0); g.lineTo(ex, ey); g.stroke();
    // forearm: dark edge, then skin (keepers wear long sleeves)
    g.strokeStyle = 'rgba(0,0,0,0.34)';
    g.lineWidth = H * 0.09;
    g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx2, hy2); g.stroke();
    g.strokeStyle = p.role === 'GK' ? kit : skin;
    g.lineWidth = H * 0.074;
    g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx2, hy2); g.stroke();
    // hand: a clear skin-tone disc with a dark ring (big gloves for the keeper)
    const handR = p.role === 'GK' ? H * 0.098 : H * 0.076;
    g.fillStyle = p.role === 'GK' ? '#ffffff' : skin;
    g.beginPath();
    g.arc(hx2, hy2, handR, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.40)';
    g.lineWidth = Math.max(1.2, H * 0.018);
    g.beginPath();
    g.arc(hx2, hy2, handR, 0, Math.PI * 2);
    g.stroke();
  }

  // ---- head: small, natural, with a per-player hair style ----
  const headR = H * 0.0675, headY = shYy - headR * 1.28 + leanY * 0.4;
  const headX = shX + dirx * H * 0.012;
  const style = (p.idx + p.team) % 3;
  const bx = headX - dirx * H * 0.02, by = headY - diry * H * 0.012 - H * 0.006;  // hair sits back/up
  g.fillStyle = hair;
  if (style === 0) {                                  // short crop
    g.beginPath(); g.arc(bx, by, headR * 1.05, 0, Math.PI * 2); g.fill();
  } else if (style === 1) {                           // long, tied back
    g.beginPath(); g.arc(bx, by, headR * 1.22, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.arc(headX - dirx * H * 0.075, headY - diry * H * 0.045 + H * 0.03, headR * 0.42, 0, Math.PI * 2);
    g.fill();
  } else {                                            // bald: no crown hair at all
    // (the back crescent is added after the face, below)
  }
  g.fillStyle = skin;
  g.beginPath();
  g.arc(headX + dirx * H * 0.022, headY + diry * H * 0.01 + H * 0.014 + (carrying ? H * 0.008 : 0), headR, 0, Math.PI * 2);
  g.fill();
  if (style === 2) {                                  // bald: only a back crescent of hair
    g.fillStyle = hair;
    g.beginPath();
    g.arc(bx - dirx * H * 0.012, by - H * 0.004, headR * 1.02, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = skin;
    g.beginPath();
    g.arc(headX + dirx * H * 0.03, headY + diry * H * 0.012, headR * 0.94, 0, Math.PI * 2);
    g.fill();
  }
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
