// Top Football 7v7 — the stadium: pitch, apron, LED boards and stands,
// pre-rendered onto offscreen canvases so the frame loop only blits.
// The bowl is drawn in two layers: a static layer (concrete tiers, roof
// banner, boards, pitch markings) and a crowd layer that exists in two
// frames — alternating them makes ten thousand tiny supporters bob and
// shimmer for almost no cost.

import {
  PITCH_W, PITCH_H, GOAL_WIDTH, GOAL_DEPTH, BOX_W, BOX_H, SIX_W, SIX_H,
  CENTER_R, CORNER_R, PEN_R, WEATHERS,
  WORLD_X, WORLD_Y, WORLD_W, WORLD_H, makeRng,
} from './config.js';

export const STADIUM_SCALE = 1.5;       // offscreen resolution multiplier
const SCALE = STADIUM_SCALE;

// Bowl geometry (world units; the pitch occupies 0..PITCH_W x 0..PITCH_H).
const APRON = 40;                       // grass run-off outside the lines
const BOARD = 18;                       // LED advertising band
const WALK = 8;                         // walkway between boards and seats
const INNER = APRON + BOARD + WALK;     // 66 — stands begin this far out
const BOT_INNER = APRON + BOARD;        // 58 — the near strip (no walkway)
const WORLD_R = WORLD_X + WORLD_W;      // right edge of the bowl
const WORLD_B = WORLD_Y + WORLD_H;      // bottom edge of the bowl

const BANNER_Y0 = -134, BANNER_Y1 = -106;   // roof banner band, top stand

function newLayer() {
  const cv = document.createElement('canvas');
  cv.width = WORLD_W * SCALE;
  cv.height = WORLD_H * SCALE;
  const g = cv.getContext('2d');
  g.scale(SCALE, SCALE);
  g.translate(-WORLD_X, -WORLD_Y);
  return [cv, g];
}

// ---------------------------------------------------------------- static --

export function buildStadium(weatherIdx) {
  const w = WEATHERS[weatherIdx];
  const [cv, g] = newLayer();

  // Stand concrete: tier bands shading away from the pitch.
  const tierA = w.dark ? '#22242c' : '#3b4048';
  const tierB = w.dark ? '#1b1d24' : '#31363e';
  g.fillStyle = tierB;
  g.fillRect(WORLD_X, WORLD_Y, WORLD_W, WORLD_H);
  // Top stand: horizontal tiers.
  for (let i = 0, y = WORLD_Y; y < -INNER; i++, y += 10.6) {
    g.fillStyle = i % 2 ? tierA : tierB;
    g.fillRect(WORLD_X, y, WORLD_W, 10.6);
  }
  // Side stands: vertical tiers, wrapping down to the bottom corners.
  for (const [xFrom, xTo] of [[WORLD_X, -INNER], [PITCH_W + INNER, WORLD_R]]) {
    for (let i = 0, x = xFrom; x < xTo; i++, x += 10.1) {
      g.fillStyle = i % 2 ? tierA : tierB;
      g.fillRect(x, -INNER, 10.1, WORLD_B + INNER);
    }
  }
  // Near strip below the pitch: a low wall in front of the camera.
  g.fillStyle = w.dark ? '#17181e' : '#282c33';
  g.fillRect(-INNER, PITCH_H + BOT_INNER, PITCH_W + INNER * 2, WORLD_B - PITCH_H - BOT_INNER);
  g.fillStyle = 'rgba(255,255,255,0.20)';
  g.fillRect(-INNER, PITCH_H + BOT_INNER, PITCH_W + INNER * 2, 2);

  // Roof band along the top, with a lit front edge.
  const roof = g.createLinearGradient(0, WORLD_Y, 0, WORLD_Y + 22);
  roof.addColorStop(0, w.dark ? '#101116' : '#22262d');
  roof.addColorStop(1, w.dark ? '#1c1e26' : '#2e333c');
  g.fillStyle = roof;
  g.fillRect(WORLD_X, WORLD_Y, WORLD_W, 22);
  g.fillStyle = w.dark ? 'rgba(255,244,190,0.55)' : 'rgba(255,255,255,0.35)';
  g.fillRect(WORLD_X, WORLD_Y + 22, WORLD_W, 2);

  drawBanner(g);

  // Walkway ring, then the grass apron inside it.
  g.fillStyle = w.dark ? '#24262b' : '#4a4d4a';
  g.fillRect(-INNER, -INNER, PITCH_W + INNER * 2, PITCH_H + INNER + BOT_INNER);
  g.fillStyle = w.dark ? '#18301e' : '#4e9a3e';
  g.fillRect(-APRON, -APRON, PITCH_W + APRON * 2, PITCH_H + APRON * 2);

  drawBoards(g, w);
  drawPitchSurface(g, w);
  if (w.dark) drawFloodlightSet(g);
  if (w.rain) {
    g.fillStyle = 'rgba(130,160,185,0.10)';
    g.fillRect(WORLD_X, WORLD_Y, WORLD_W, WORLD_H);
  }
  return cv;
}

// The gold roof banner naming the game and both clubs.
function drawBanner(g) {
  g.fillStyle = '#f2b21b';
  g.fillRect(WORLD_X, BANNER_Y0, WORLD_W, BANNER_Y1 - BANNER_Y0);
  g.fillStyle = '#17130a';
  g.font = '900 17px system-ui, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const phrase = 'TOP FOOTBALL 7v7  ✦  SAHARA STRIKERS  ✦  TEAL WAVES  ✦  ';
  const pw = g.measureText(phrase).width;
  for (let x = WORLD_X + 10; x < WORLD_R; x += pw) {
    g.fillText(phrase, x, (BANNER_Y0 + BANNER_Y1) / 2 + 1);
  }
  g.textBaseline = 'alphabetic';
}

// LED boards around the pitch, carrying only invented texts.
function drawBoards(g, w) {
  const panels = [
    ['#0d1b3d', '#ffffff', 'TOP FOOTBALL 7v7'],
    ['#f2b21b', '#17130a', 'SAHARA STRIKERS'],
    ['#0d1b3d', '#ffd94d', 'GOAL!'],
    ['#0fa3a8', '#ffffff', 'TEAL WAVES'],
    ['#17130a', '#ffd94d', 'TOP FOOTBALL 7v7'],
    ['#0d1b3d', '#ffffff', 'SAHARA STRIKERS'],
  ];
  const edges = [
    { x: -APRON, y: -APRON - BOARD, len: PITCH_W + APRON * 2, horiz: true, flip: false },
    { x: -APRON, y: PITCH_H + APRON, len: PITCH_W + APRON * 2, horiz: true, flip: false },
    { x: -APRON - BOARD, y: -APRON, len: PITCH_H + APRON * 2, horiz: false, flip: false },
    { x: PITCH_W + APRON, y: -APRON, len: PITCH_H + APRON * 2, horiz: false, flip: true },
  ];
  for (const e of edges) {
    g.save();
    if (e.horiz) {
      g.beginPath(); g.rect(e.x, e.y, e.len, BOARD); g.clip();
      g.translate(e.x, e.y);
    } else {
      g.beginPath(); g.rect(e.x, e.y, BOARD, e.len); g.clip();
      g.translate(e.x + BOARD / 2, e.y + e.len / 2);
      g.rotate(e.flip ? Math.PI / 2 : -Math.PI / 2);
      g.translate(-e.len / 2, -BOARD / 2);
    }
    const pw = 180;
    for (let i = 0, px = 0; px < e.len; i++, px += pw) {
      const [bg, fg, text] = panels[i % panels.length];
      g.fillStyle = bg;
      g.fillRect(px + 1, 1, pw - 2, BOARD - 2);
      g.fillStyle = fg;
      g.font = '900 12px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, px + pw / 2, BOARD / 2 + 1);
    }
    g.restore();
  }
  g.textBaseline = 'alphabetic';
  if (w.dark) {   // the boards glow a little at night
    g.fillStyle = 'rgba(130,180,255,0.08)';
    g.fillRect(-APRON - BOARD, -APRON - BOARD, PITCH_W + (APRON + BOARD) * 2, BOARD);
    g.fillRect(-APRON - BOARD, PITCH_H + APRON, PITCH_W + (APRON + BOARD) * 2, BOARD);
  }
}

// The playing surface: checkerboard mowing, grass noise, markings, goals.
function drawPitchSurface(g, w) {
  const cols = 10, rows = 5;
  const cA = w.dark ? '#1f4429' : '#63b34c';
  const cB = w.dark ? '#1a3a22' : '#57a843';
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      g.fillStyle = (i + j) % 2 === 0 ? cA : cB;
      g.fillRect((PITCH_W / cols) * i, (PITCH_H / rows) * j, PITCH_W / cols + 1, PITCH_H / rows + 1);
    }
  }
  // Grass noise, seeded so every build of the layer agrees.
  const rng = makeRng(99);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.045)';
    g.fillRect(rng() * PITCH_W, rng() * PITCH_H, 1.7, 1.7);
  }
  if (w.rain) {
    g.fillStyle = 'rgba(140,170,190,0.13)';
    g.fillRect(0, 0, PITCH_W, PITCH_H);
  }
  // A faint watermark under the centre, like a sponsored midfield.
  g.save();
  g.globalAlpha = 0.055;
  g.fillStyle = '#ffffff';
  g.font = '900 42px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('TOP FOOTBALL 7v7', PITCH_W / 2, PITCH_H / 2 + CENTER_R + 44);
  g.restore();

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
}

// Corner floodlight pylons and their glow (night matches).
function drawFloodlightSet(g) {
  for (const fx of [WORLD_X + 34, WORLD_R - 34]) {
    const glow = g.createRadialGradient(fx, WORLD_Y + 28, 10, fx, WORLD_Y + 28, 230);
    glow.addColorStop(0, 'rgba(255,246,200,0.20)');
    glow.addColorStop(1, 'rgba(255,246,200,0)');
    g.fillStyle = glow;
    g.fillRect(fx - 230, WORLD_Y, 460, 300);
    g.fillStyle = '#101116';
    g.fillRect(fx - 3, WORLD_Y + 34, 6, 30);
    g.fillStyle = '#1a1d24';
    g.fillRect(fx - 15, WORLD_Y + 21, 30, 13);
    g.fillStyle = '#fff6cf';
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        g.beginPath();
        g.arc(fx - 9 + c * 9, WORLD_Y + 25 + r * 6, 1.9, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // Light pools spilling onto the pitch corners.
  for (const [cx, cy] of [[0, 0], [PITCH_W, 0], [0, PITCH_H], [PITCH_W, PITCH_H]]) {
    const pool = g.createRadialGradient(cx, cy, 10, cx, cy, 280);
    pool.addColorStop(0, 'rgba(255,248,210,0.06)');
    pool.addColorStop(1, 'rgba(255,248,210,0)');
    g.fillStyle = pool;
    g.fillRect(cx - 280, cy - 280, 560, 560);
  }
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

// ----------------------------------------------------------------- crowd --

const PALETTE = [
  '#b0604f', '#5f74a8', '#cfc8b8', '#c49a3f', '#5f9a6e', '#7d639e',
  '#b4839c', '#5f9aa0', '#a8adb5', '#c79b78', '#6e5138', '#3c424e',
];

function mixHex(hex, hex2, f) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(hex2.slice(1), 16);
  const mix = (x, y) => Math.round(x + (y - x) * f);
  return `rgb(${mix((a >> 16) & 255, (b >> 16) & 255)},${mix((a >> 8) & 255, (b >> 8) & 255)},${mix(a & 255, b & 255)})`;
}

// Two frames of the crowd layer. Frame B raises half the supporters a
// touch and brightens them; alternating frames reads as a living crowd.
// Colours are muted toward a warm grey and tier shading is baked over
// the dots, so the mass reads as people in stands, not as static.
export function buildCrowd() {
  const rng = makeRng(777);
  const dots = [];
  const push = (x, y) => {
    const raw = PALETTE[(rng() * PALETTE.length) | 0];
    const c = mixHex(raw, '#4a4238', 0.18);
    dots.push({ x, y, c, cb: mixHex(raw, '#ffffff', 0.30), up: rng() < 0.55 });
  };
  // Top stand: rows of seats, skipping the banner band and the aisles.
  for (let y = WORLD_Y + 27; y < -INNER - 4; y += 9) {
    if (y > BANNER_Y0 - 3 && y < BANNER_Y1 + 3) continue;
    for (let x = WORLD_X + 8; x < WORLD_R - 8; x += 4.8) {
      const m = ((x % 160) + 160) % 160;
      if (m < 7 || rng() < 0.16) continue;
      push(x + (rng() * 2 - 1) * 1.3, y + (rng() * 2 - 1) * 1.1);
    }
  }
  // Side stands: columns of seats running down to the bottom corners.
  for (const side of [0, 1]) {
    const xFrom = side === 0 ? WORLD_X + 8 : PITCH_W + INNER + 8;
    const xTo = side === 0 ? -INNER - 6 : WORLD_R - 8;
    for (let x = xFrom; x < xTo; x += 9.2) {
      for (let y = -INNER + 10; y < WORLD_B - 10; y += 4.8) {
        const m = ((y % 150) + 150) % 150;
        if (m < 7 || rng() < 0.16) continue;
        push(x + (rng() * 2 - 1) * 1.1, y + (rng() * 2 - 1) * 1.3);
      }
    }
  }
  // One row of the near strip, right under the camera.
  for (let x = -INNER + 6; x < PITCH_W + INNER - 6; x += 4.8) {
    if (rng() < 0.45) continue;
    push(x, PITCH_H + BOT_INNER + 7.5);
  }

  const frames = [];
  for (const frame of [0, 1]) {
    const [cv, g] = newLayer();
    for (const d of dots) {
      const raised = frame === 1 && d.up;
      g.fillStyle = raised ? d.cb : d.c;
      g.beginPath();
      g.arc(d.x, d.y - (raised ? 1.3 : 0), 2.0, 0, Math.PI * 2);
      g.fill();
    }
    // A unifying wash knits the dots into a single mass of people.
    // Stand regions only — the pitch must stay clean below this layer.
    g.fillStyle = 'rgba(36,32,26,0.22)';
    g.fillRect(WORLD_X, WORLD_Y, WORLD_W, -INNER - WORLD_Y);                 // top
    g.fillRect(WORLD_X, -INNER, -INNER - WORLD_X, WORLD_B + INNER);          // left
    g.fillRect(PITCH_W + INNER, -INNER, WORLD_R - PITCH_W - INNER, WORLD_B + INNER); // right
    g.fillRect(-INNER, PITCH_H + BOT_INNER, PITCH_W + INNER * 2, WORLD_B - PITCH_H - BOT_INNER); // near strip
    // Tier shading baked over the dots: alternating rows/columns get a
    // translucent shade, restoring the stepped structure of the stands.
    // Bands are centred on the dot rows/columns they shade.
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 1, y = WORLD_Y + 27; y < -INNER - 4; i++, y += 9) {
      if (i % 2) g.fillRect(WORLD_X, y - 4.5, WORLD_W, 9);
    }
    for (const xDot0 of [WORLD_X + 8, PITCH_W + INNER + 8]) {
      for (let i = 1, x = xDot0; x < xDot0 + 210; i++, x += 9.2) {
        if (i % 2) g.fillRect(x - 4.6, -INNER, 9.2, WORLD_B + INNER);
      }
    }
    // A soft shadow where each stand meets the walkway.
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.fillRect(WORLD_X, -INNER - 9, WORLD_W, 9);
    g.fillRect(WORLD_X, -INNER, 9, WORLD_B + INNER);
    g.fillRect(WORLD_R - 9, -INNER, 9, WORLD_B + INNER);
    frames.push(cv);
  }
  return frames;
}
