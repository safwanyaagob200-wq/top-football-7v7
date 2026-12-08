// Top Football 7v7 — full-screen UI: title, pause and full-time screens.
// Buttons are immediate-mode: drawing a screen registers its button rects,
// and handleClick() (called by main on mouse clicks) dispatches them.

import { TEAMS, WEATHERS, MATCH_LENGTHS, VIEW_W, VIEW_H } from './config.js';
import { S } from './state.js';
import { drawShield } from './hud.js';

let buttons = [];
let actions = null;   // {start, resume, restart, quitToTitle, playAgain}

export function initScreens(a) { actions = a; }

function button(g, id, x, y, w, h, label, selected, big) {
  buttons.push({ id, x, y, w, h });
  g.fillStyle = selected ? '#ffd94d' : 'rgba(16,22,30,0.88)';
  g.beginPath();
  g.roundRect(x, y, w, h, 9);
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = selected ? '#ffd94d' : 'rgba(255,255,255,0.25)';
  g.stroke();
  g.fillStyle = selected ? '#17130a' : '#ffffff';
  g.font = `bold ${big ? 24 : 16}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.fillText(label, x + w / 2, y + h / 2 + (big ? 8 : 6));
}

export function handleClick(sx, sy) {
  for (const b of buttons) {
    if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
      dispatch(b.id);
      return true;
    }
  }
  return false;
}

function dispatch(id) {
  if (!actions) return;
  if (id === 'start') actions.start();
  else if (id === 'resume') actions.resume();
  else if (id === 'restart') actions.restart();
  else if (id === 'title') actions.quitToTitle();
  else if (id === 'again') actions.playAgain();
  else if (id.startsWith('len')) S.duration = MATCH_LENGTHS[Number(id.slice(3))] * 60;
  else if (id.startsWith('wea')) S.weather = Number(id.slice(3));
  else if (id.startsWith('dif')) S.difficulty = Number(id.slice(3));
}

function panel(g, w, h) {
  g.fillStyle = 'rgba(6,10,14,0.66)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.fillStyle = 'rgba(12,17,24,0.94)';
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  g.beginPath(); g.roundRect(x, y, w, h, 16); g.fill();
  g.strokeStyle = 'rgba(255,217,77,0.5)';
  g.lineWidth = 2;
  g.stroke();
  // A gold broadcast rule across the top of the panel.
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, 16); g.clip();
  const grad = g.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#f2b21b');
  grad.addColorStop(0.5, '#ffd94d');
  grad.addColorStop(1, '#0fa3a8');
  g.fillStyle = grad;
  g.fillRect(x, y, w, 5);
  g.restore();
  return { x, y };
}

export function drawTitle(g) {
  buttons = [];
  const { x, y } = panel(g, 760, 600);
  g.textAlign = 'center';
  g.fillStyle = '#ffd94d';
  g.font = '900 62px system-ui, sans-serif';
  g.fillText('TOP FOOTBALL', VIEW_W / 2, y + 84);
  g.fillStyle = '#ffffff';
  g.font = '900 30px system-ui, sans-serif';
  g.fillText('7  v  7', VIEW_W / 2, y + 124);

  // Team cards, each with its shield crest.
  for (const t of [0, 1]) {
    const cx = x + 70 + t * 320, cy = y + 148;
    g.fillStyle = TEAMS[t].kit;
    g.beginPath(); g.roundRect(cx, cy, 300, 56, 10); g.fill();
    g.fillStyle = TEAMS[t].trim;
    g.fillRect(cx, cy + 40, 300, 8);
    drawShield(g, cx + 38, cy + 26, 38, 46, t);
    g.fillStyle = t === 0 ? '#17130a' : '#ffffff';
    g.font = 'bold 21px system-ui, sans-serif';
    g.fillText(TEAMS[t].name.toUpperCase(), cx + 172, cy + 27);
  }
  g.beginPath();
  g.arc(VIEW_W / 2, y + 176, 21, 0, Math.PI * 2);
  g.fillStyle = '#10161e';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#fff';
  g.font = '900 17px system-ui, sans-serif';
  g.fillText('VS', VIEW_W / 2, y + 182);

  const rows = [
    { label: 'MATCH LENGTH', ids: MATCH_LENGTHS.map((m, i) => ['len' + i, `${m} MIN`]), sel: MATCH_LENGTHS.indexOf(S.duration / 60) },
    { label: 'WEATHER', ids: WEATHERS.map((w, i) => ['wea' + i, w.label]), sel: S.weather },
    { label: 'DIFFICULTY', ids: [['dif0', 'AMATEUR'], ['dif1', 'PRO']], sel: S.difficulty },
  ];
  rows.forEach((row, ri) => {
    const ry = y + 238 + ri * 62;
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.font = 'bold 14px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillText(row.label, x + 70, ry + 24);
    g.textAlign = 'center';
    row.ids.forEach(([id, label], i) => {
      button(g, id, x + 230 + i * 128, ry, 116, 40, label, row.sel === i, false);
    });
  });

  button(g, 'start', VIEW_W / 2 - 150, y + 448, 300, 58, 'START MATCH', false, true);

  g.fillStyle = 'rgba(255,255,255,0.66)';
  g.font = '14.5px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('WASD move · Mouse aim · Left click pass / tackle · Right click (hold) shoot · Shift sprint · Space switch · Esc pause', VIEW_W / 2, y + 556);
}

export function drawPause(g) {
  buttons = [];
  const { y } = panel(g, 420, 400);
  g.fillStyle = '#fff';
  g.font = '900 40px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('PAUSED', VIEW_W / 2, y + 76);
  button(g, 'resume', VIEW_W / 2 - 130, y + 116, 260, 52, 'RESUME', true, true);
  button(g, 'restart', VIEW_W / 2 - 130, y + 186, 260, 52, 'RESTART MATCH', false, true);
  button(g, 'title', VIEW_W / 2 - 130, y + 256, 260, 52, 'QUIT TO TITLE', false, true);
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.font = '14px system-ui, sans-serif';
  g.fillText('WASD move · Mouse aim · Click pass · Right-click shoot', VIEW_W / 2, y + 352);
}

export function drawFulltime(g) {
  buttons = [];
  const { x, y } = panel(g, 640, 520);
  g.textAlign = 'center';
  g.fillStyle = '#ffd94d';
  g.font = '900 44px system-ui, sans-serif';
  g.fillText('FULL TIME', VIEW_W / 2, y + 72);
  g.fillStyle = '#fff';
  g.font = '900 64px system-ui, sans-serif';
  g.fillText(`${S.score[0]} - ${S.score[1]}`, VIEW_W / 2, y + 148);
  drawShield(g, VIEW_W / 2 - 178, y + 122, 46, 56, 0);
  drawShield(g, VIEW_W / 2 + 178, y + 122, 46, 56, 1);
  g.font = 'bold 22px system-ui, sans-serif';
  g.fillStyle = S.winner === -1 ? '#ffffff' : TEAMS[S.winner].kit;
  g.fillText(
    S.winner === -1 ? 'A DRAWN MATCH' : `${TEAMS[S.winner].name.toUpperCase()} WIN`,
    VIEW_W / 2, y + 192,
  );

  const rows = [
    ['Possession', ...S.stats.map((s, t) => {
      const tot = Math.max(1, S.stats[0].possession + S.stats[1].possession);
      return `${Math.round((S.stats[t].possession / tot) * 100)}%`;
    })],
    ['Shots', S.stats[0].shots, S.stats[1].shots],
    ['On target', S.stats[0].onTarget, S.stats[1].onTarget],
    ['Corners', S.stats[0].corners, S.stats[1].corners],
  ];
  g.font = '16px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const ry = y + 240 + i * 40;
    g.fillStyle = '#fff';
    g.textAlign = 'right'; g.fillText(String(row[1]), VIEW_W / 2 - 90, ry);
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.textAlign = 'center'; g.fillText(row[0], VIEW_W / 2, ry);
    g.fillStyle = '#fff';
    g.textAlign = 'left'; g.fillText(String(row[2]), VIEW_W / 2 + 90, ry);
  });

  button(g, 'again', VIEW_W / 2 - 280, y + 428, 260, 54, 'PLAY AGAIN', true, true);
  button(g, 'title', VIEW_W / 2 + 20, y + 428, 260, 54, 'TITLE SCREEN', false, true);
  void x;
}
