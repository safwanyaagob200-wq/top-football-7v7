// Top Football 7v7 — broadcast HUD: TV score bug, match clock, possession
// bar, radar minimap, player lower-third and centre banners. Everything is
// drawn on the same canvas as the game so screenshots always show the full
// broadcast picture.

import { PITCH_W, PITCH_H, BOX_W, BOX_H, TEAMS, VIEW_W, VIEW_H } from './config.js';
import { S } from './state.js';
import { Input } from './input.js';

// An original shield crest for a team: kit fill, the club band across it,
// white keyline and the short name set inside.
export function drawShield(g, cx, cy, w, h, t) {
  const team = TEAMS[t];
  g.save();
  g.beginPath();
  g.moveTo(cx - w / 2, cy - h / 2);
  g.lineTo(cx + w / 2, cy - h / 2);
  g.lineTo(cx + w / 2, cy + h * 0.10);
  g.quadraticCurveTo(cx + w / 2, cy + h * 0.34, cx, cy + h / 2);
  g.quadraticCurveTo(cx - w / 2, cy + h * 0.34, cx - w / 2, cy + h * 0.10);
  g.closePath();
  g.fillStyle = team.kit;
  g.fill();
  g.clip();
  g.fillStyle = team.trim;
  if (t === 0) g.fillRect(cx - w / 2, cy - h * 0.08, w, h * 0.16);
  else g.fillRect(cx - w / 2, cy + h * 0.16, w, h * 0.16);
  g.restore();
  g.beginPath();
  g.moveTo(cx - w / 2, cy - h / 2);
  g.lineTo(cx + w / 2, cy - h / 2);
  g.lineTo(cx + w / 2, cy + h * 0.10);
  g.quadraticCurveTo(cx + w / 2, cy + h * 0.34, cx, cy + h / 2);
  g.quadraticCurveTo(cx - w / 2, cy + h * 0.34, cx - w / 2, cy + h * 0.10);
  g.closePath();
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 1.6;
  g.stroke();
  g.fillStyle = t === 0 ? '#17130a' : '#ffffff';
  g.font = `900 ${h * 0.30}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(team.short, cx, cy - h * 0.24);
  g.textBaseline = 'alphabetic';
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function clockText() {
  const t = Math.min(S.time, S.duration);
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function drawHUD(g) {
  if (S.phase === 'title') return;
  drawScoreBug(g);
  drawMinimap(g);
  drawLowerThird(g);
  if (S.bannerT > 0 && S.banner) drawBanner(g);
  if (S.msgT > 0 && S.msg) drawMsg(g);
  if (Input.rightDown && S.ball.owner === S.human && S.phase === 'play') drawCharge(g);
  if (S.phase === 'kickoff') drawKickoffHint(g);
}

function drawScoreBug(g) {
  const x = 22, y = 18, w = 356, h = 54;
  g.fillStyle = 'rgba(10,14,20,0.94)';
  rr(g, x, y, w, h, 10); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = 1;
  rr(g, x, y, w, h, 10); g.stroke();
  // Clock block on the left, gold on dark like a TV bug.
  g.fillStyle = S.time >= S.duration - 30 && S.phase === 'play' ? '#ff5a4d' : '#ffd94d';
  g.font = 'bold 21px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText(clockText(), x + 13, y + 36);
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillRect(x + 76, y + 10, 1.5, h - 20);
  // Crests and shorts either side of the score.
  drawShield(g, x + 102, y + h / 2, 30, 38, 0);
  drawShield(g, x + w - 26, y + h / 2, 30, 38, 1);
  g.fillStyle = '#ffffff';
  g.font = 'bold 15px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText(TEAMS[0].short, x + 124, y + 34);
  g.textAlign = 'right';
  g.fillText(TEAMS[1].short, x + w - 48, y + 34);
  g.font = 'bold 26px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(`${S.score[0]} - ${S.score[1]}`, x + 214, y + 37);

  // Possession bar under the bug
  const total = Math.max(1, S.stats[0].possession + S.stats[1].possession);
  const share = S.stats[0].possession / total;
  const bw = w, bx = x, by = y + h + 7;
  g.fillStyle = 'rgba(10,14,20,0.7)';
  rr(g, bx, by, bw, 15, 7); g.fill();
  g.fillStyle = TEAMS[0].kit;
  rr(g, bx + 2, by + 2, (bw - 4) * share, 11, 5); g.fill();
  g.fillStyle = TEAMS[1].kit;
  rr(g, bx + 2 + (bw - 4) * share, by + 2, (bw - 4) * (1 - share), 11, 5); g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 10.5px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText(`${Math.round(share * 100)}%`, bx + 7, by + 12);
  g.textAlign = 'right';
  g.fillText(`${Math.round((1 - share) * 100)}%`, bx + bw - 7, by + 12);
}

function drawMinimap(g) {
  const w = 232, h = 146, x = (VIEW_W - w) / 2, y = VIEW_H - h - 14;
  g.fillStyle = 'rgba(8,16,12,0.88)';
  rr(g, x, y, w, h, 8); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 1.2;
  const px = x + 10, py = y + 10, pw = w - 20, ph = h - 20;
  g.strokeRect(px, py, pw, ph);
  g.beginPath(); g.moveTo(px + pw / 2, py); g.lineTo(px + pw / 2, py + ph); g.stroke();
  g.beginPath(); g.arc(px + pw / 2, py + ph / 2, 13, 0, Math.PI * 2); g.stroke();
  // Penalty boxes on the radar, like the reference's minimap.
  const bw2 = pw * (BOX_W / PITCH_W), bh2 = ph * (BOX_H / PITCH_H);
  g.strokeRect(px, py + (ph - bh2) / 2, bw2, bh2);
  g.strokeRect(px + pw - bw2, py + (ph - bh2) / 2, bw2, bh2);
  for (const p of S.players) {
    g.fillStyle = p === S.human ? '#ff3b30' : TEAMS[p.team].kit;
    g.beginPath();
    g.arc(px + (p.x / PITCH_W) * pw, py + (p.y / PITCH_H) * ph, p === S.human ? 3.6 : 2.8, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(px + (S.ball.x / PITCH_W) * pw, py + (S.ball.y / PITCH_H) * ph, 2.4, 0, Math.PI * 2);
  g.fill();
}

// Bottom name bar: whoever is carrying the ball right now, in the style
// of the reference's lower-third (crest, number, name, team).
let lastCarrier = null;

function drawLowerThird(g) {
  if (S.phase === 'fulltime') return;
  if (S.ball.owner) lastCarrier = S.ball.owner;
  const p = S.ball.owner || lastCarrier;
  if (!p) return;
  const x = 22, y = VIEW_H - 58, w = 318, h = 42;
  g.fillStyle = 'rgba(10,14,20,0.82)';
  rr(g, x, y, w, h, 8); g.fill();
  g.fillStyle = TEAMS[p.team].kit;                    // carrier's colours lead
  rr(g, x, y, 5, h, 2); g.fill();
  drawShield(g, x + 30, y + h / 2, 26, 32, p.team);
  g.fillStyle = TEAMS[p.team].kit;
  g.font = '900 19px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(String(p.num), x + 66, y + 28);
  g.fillStyle = '#fff';
  g.font = 'bold 16px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText(p.name, x + 86, y + 27);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.font = 'bold 11px system-ui, sans-serif';
  g.textAlign = 'right';
  g.fillText(TEAMS[p.team].short, x + w - 10, y + 26);
}

function drawBanner(g) {
  const a = Math.min(1, S.bannerT / 0.5, (3.4 - S.bannerT) / 0.4 + 0.4);
  g.save();
  g.globalAlpha = Math.max(0, Math.min(1, a));
  g.fillStyle = 'rgba(8,10,16,0.55)';
  g.fillRect(0, VIEW_H / 2 - 64, VIEW_W, 128);
  g.fillStyle = '#ffd94d';
  g.font = '900 74px system-ui, sans-serif';
  g.textAlign = 'center';
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = 18;
  g.fillText(S.banner, VIEW_W / 2, VIEW_H / 2 + 27);
  g.restore();
}

function drawMsg(g) {
  g.save();
  g.globalAlpha = Math.min(1, S.msgT / 0.6);
  g.fillStyle = 'rgba(10,14,20,0.8)';
  const w = 380;
  rr(g, (VIEW_W - w) / 2, 26, w, 34, 9); g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 16px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(S.msg, VIEW_W / 2, 49);
  g.restore();
}

function drawCharge(g) {
  const p = S.human;
  const pct = Math.min(1, Input.rightHeldT / 0.9);
  const w = 130, x = VIEW_W / 2 - w / 2, y = VIEW_H - 190;
  g.fillStyle = 'rgba(10,14,20,0.75)';
  rr(g, x - 6, y - 6, w + 12, 24, 8); g.fill();
  g.fillStyle = pct > 0.85 ? '#ff5a4d' : pct > 0.5 ? '#ffb84d' : '#7dd069';
  rr(g, x, y, w * pct, 12, 6); g.fill();
}

function drawKickoffHint(g) {
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.font = 'bold 21px system-ui, sans-serif';
  g.textAlign = 'center';
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = 8;
  g.fillText(S.kickoffTeam === 0 ? 'SAHARA STRIKERS KICK OFF' : 'TEAL WAVES KICK OFF', VIEW_W / 2, 110);
  g.shadowBlur = 0;
}
