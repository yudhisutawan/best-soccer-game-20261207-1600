// render.js — everything the player sees: the stands and crowd, the marked pitch,
// the goals, the players and the ball, the scoreboard and clock, and the title,
// goal, half-time and full-time screens. Nothing here changes match state.

import { FIELD, GAME_NAME, TEAMS, THEME, TUNING, VIEW } from './config.js';

// The pitch is drawn at this scale, centred, with the stands around it.
const SCALE = 0.92;
const OX = (VIEW.w - FIELD.w * SCALE) / 2;
const OY = 62 + (VIEW.h - 62 - FIELD.h * SCALE) / 2;

export function toScreen(x, y) {
  return { x: OX + x * SCALE, y: OY + y * SCALE };
}
export function toField(sx, sy) {
  return { x: (sx - OX) / SCALE, y: (sy - OY) / SCALE };
}

// Crowd dots, seeded once so the stands do not shimmer between frames.
const crowd = [];
{
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 900; i++) {
    // Anywhere in the margin bands around the pitch, not on the pitch.
    const x = rnd() * VIEW.w;
    const y = rnd() * VIEW.h;
    const onPitch = x > OX - 8 && x < OX + FIELD.w * SCALE + 8 && y > OY - 8 && y < OY + FIELD.h * SCALE + 8;
    if (onPitch) continue;
    crowd.push({
      x, y,
      color: THEME.crowdDots[Math.floor(rnd() * THEME.crowdDots.length)],
      r: 2 + rnd() * 2.2,
      phase: rnd() * Math.PI * 2,
    });
  }
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, time, celebrating) {
  ctx.fillStyle = THEME.stand;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Stand tiers: two darker bands top and bottom, lighter side bands.
  ctx.fillStyle = THEME.standRoof;
  ctx.fillRect(0, 0, VIEW.w, 46);
  ctx.fillRect(0, VIEW.h - 34, VIEW.w, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 46, VIEW.w, 4);
  ctx.fillRect(0, VIEW.h - 38, VIEW.w, 4);
  // The crowd, bouncing when a goal goes in.
  for (const c of crowd) {
    const bounce = celebrating ? Math.abs(Math.sin(time * 9 + c.phase)) * 5 : Math.sin(time * 2 + c.phase) * 0.7;
    ctx.fillStyle = c.color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(c.x, c.y - bounce, c.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Advertising boards between the stands and the pitch.
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(OX - 14, OY - 14, FIELD.w * SCALE + 28, 8);
  ctx.fillRect(OX - 14, OY + FIELD.h * SCALE + 6, FIELD.w * SCALE + 28, 8);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 7px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${GAME_NAME.toUpperCase()}  •  POCKET LEAGUE  •  NO REPLAYS, ONLY GOALS`, VIEW.w / 2, OY - 10);
  ctx.fillText('HARBOR COLA  •  EMBER ENERGY  •  JADE AIR  •  CORAL BANK', VIEW.w / 2, OY + FIELD.h * SCALE + 10);
}

function drawPitch(ctx) {
  const x0 = OX, y0 = OY, w = FIELD.w * SCALE, h = FIELD.h * SCALE;
  // Mowing stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? THEME.pitchA : THEME.pitchB;
    ctx.fillRect(x0 + (w / stripes) * i, y0, w / stripes + 1, h);
  }
  ctx.strokeStyle = THEME.line;
  ctx.lineWidth = FIELD.lineW;
  // Boundary.
  ctx.strokeRect(x0, y0, w, h);
  // Halfway line and centre circle + spot.
  const cx = OX + (FIELD.w / 2) * SCALE, cy = OY + (FIELD.h / 2) * SCALE;
  ctx.beginPath();
  ctx.moveTo(cx, y0);
  ctx.lineTo(cx, y0 + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 78 * SCALE, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = THEME.line;
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Boxes, six-yard boxes, penalty spots and arcs, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x0 : x0 + w;
    const dir = side === 0 ? 1 : -1;
    const boxW = 150 * SCALE, boxH = 330 * SCALE;
    const sixW = 62 * SCALE, sixH = 200 * SCALE;
    ctx.strokeRect(side === 0 ? gx : gx - boxW, cy - boxH / 2, boxW, boxH);
    ctx.strokeRect(side === 0 ? gx : gx - sixW, cy - sixH / 2, sixW, sixH);
    // Penalty spot and arc.
    const px = gx + dir * 105 * SCALE;
    ctx.beginPath();
    ctx.arc(px, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    const arcR = 82 * SCALE;
    const start = side === 0 ? -Math.PI / 3.1 : Math.PI - Math.PI / 3.1;
    const end = side === 0 ? Math.PI / 3.1 : Math.PI + Math.PI / 3.1;
    ctx.arc(px, cy, arcR, start, end, side === 1);
    ctx.stroke();
    // Corner arcs.
    for (const cornerY of [y0, y0 + h]) {
      ctx.beginPath();
      ctx.arc(gx, cornerY, 12 * SCALE, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Goals: white frame + net, sticking out behind each line.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x0 : x0 + w;
    const gw = FIELD.goalDepth * SCALE;
    const gh = FIELD.goalW * SCALE;
    const gy = cy - gh / 2;
    const nx = side === 0 ? gx - gw : gx;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(nx, gy, gw, gh);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(nx, gy, gw, gh);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(nx + (gw / 5) * i, gy);
      ctx.lineTo(nx + (gw / 5) * i, gy + gh);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(nx, gy + (gh / 8) * i);
      ctx.lineTo(nx + gw, gy + (gh / 8) * i);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    for (const py of [gy, gy + gh]) {
      ctx.beginPath();
      ctx.arc(gx, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayer(ctx, p, match, time, isControlled, isPassTarget) {
  const s = toScreen(p.x, p.y);
  const r = TUNING.playerRadius * SCALE;
  const team = p.team === 0 ? match.home : match.away;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(s.x + 2, s.y + r * 0.75, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pass-target ring (pulsing) or controlled-player ring.
  if (isPassTarget) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 7 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (isControlled) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    // Little marker above the controlled player.
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    const bob = Math.sin(time * 5) * 2;
    ctx.moveTo(s.x, s.y - r - 14 + bob);
    ctx.lineTo(s.x - 6, s.y - r - 23 + bob);
    ctx.lineTo(s.x + 6, s.y - r - 23 + bob);
    ctx.closePath();
    ctx.fill();
  }
  // Body: shirt circle with trim ring and number.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick: where the player is looking.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(s.x + p.fx * (r + 5), s.y + p.fy * (r + 5));
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(11 * SCALE + 2)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), s.x, s.y + 0.5);
  // Stamina arc under the player: green to red.
  const frac = p.stamina / TUNING.staminaMax;
  ctx.strokeStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#f87171';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r + 3, Math.PI * 0.65, Math.PI * 0.65 + Math.PI * 0.7 * frac);
  ctx.stroke();
}

function drawBall(ctx, ball) {
  const s = toScreen(ball.x, ball.y);
  const lift = ball.z * SCALE * 0.55;
  const r = TUNING.ballRadius * SCALE * (1 + ball.z / 420);
  // Ground shadow stays where the ball will land.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + 4, r * 1.05, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted off the grass when it rises.
  const by = s.y - lift;
  ctx.fillStyle = THEME.ball;
  ctx.beginPath();
  ctx.arc(s.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1c2733';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Classic pentagon patches, so it reads as a ball at speed.
  ctx.fillStyle = '#1c2733';
  ctx.beginPath();
  ctx.arc(s.x, by, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(a) * r * 0.72, by + Math.sin(a) * r * 0.72, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  // Motion trail when it flies.
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > 420) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(s.x, by);
    ctx.lineTo(s.x - (ball.vx / sp) * 26, by - (ball.vy / sp) * 26);
    ctx.stroke();
  }
}

// ---- HUD, banners and screens ----

function drawScoreboard(ctx, match) {
  const w = 560, h = 48;
  const x = (VIEW.w - w) / 2, y = 6;
  ctx.fillStyle = THEME.hudBg;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = match.home.shirt;
  rr(ctx, x + 8, y + 8, 74, h - 16, 6);
  ctx.fill();
  ctx.fillStyle = match.away.shirt;
  rr(ctx, x + w - 82, y + 8, 74, h - 16, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(match.home.short, x + 45, y + h / 2 + 1);
  ctx.fillText(match.away.short, x + w - 45, y + h / 2 + 1);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${match.score[0]}  –  ${match.score[1]}`, x + w / 2, y + h / 2 - 2);
  ctx.fillStyle = THEME.accent;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`${match.clockText()}   ${match.halfText()}`, x + w / 2, y + h - 11);
}

function drawBottomHud(ctx, match, input, time) {
  const human = match.players[match.controlled];
  if (!human) return;
  // Controlled player's stamina bar.
  const bx = 24, by = VIEW.h - 44, bw = 190, bh = 12;
  ctx.fillStyle = 'rgba(10,18,32,0.8)';
  rr(ctx, bx - 8, by - 20, bw + 16, 46, 8);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`YOU  •  #${human.num}  ${match.home.name.toUpperCase()}`, bx, by - 11);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  rr(ctx, bx, by, bw, bh, 6);
  ctx.fill();
  const frac = human.stamina / TUNING.staminaMax;
  ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#f87171';
  rr(ctx, bx, by, Math.max(8, bw * frac), bh, 6);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '11px sans-serif';
  ctx.fillText('STAMINA — hold SHIFT to sprint', bx, by + 22);
  // Shot power meter while charging (Neon variant).
  if (match.charging) {
    const pw = 220, ph = 12;
    const px = (VIEW.w - pw) / 2, py = VIEW.h - 96;
    ctx.fillStyle = 'rgba(10,18,32,0.85)';
    rr(ctx, px - 10, py - 22, pw + 20, 48, 8);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER — release K to shoot', VIEW.w / 2, py - 11);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    rr(ctx, px, py, pw, ph, 6);
    ctx.fill();
    ctx.fillStyle = match.chargeT > 0.55 ? '#f87171' : '#ffd23e';
    rr(ctx, px, py, pw * (match.chargeT / 0.8), ph, 6);
    ctx.fill();
  }
  // Controls hint, fading out after the first 12 seconds of play.
  if (match.clock < 12 && match.phase === 'play') {
    ctx.fillStyle = 'rgba(10,18,32,0.75)';
    const hx = VIEW.w - 348, hy = VIEW.h - 44;
    rr(ctx, hx - 8, hy - 20, 340, 46, 8);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD move  •  SPACE / CLICK pass  •  K shoot', hx, hy - 11);
    ctx.fillText('X tackle  •  SHIFT sprint  •  TAB switch  •  P pause', hx, hy + 6);
  }
  // Transient centre message (CORNER, THROW-IN, HALF-TIME...).
  if (match.messageT > 0 && match.message) {
    ctx.globalAlpha = Math.min(1, match.messageT);
    ctx.fillStyle = 'rgba(10,18,32,0.85)';
    const tw = ctx.measureText(match.message).width + 44;
    rr(ctx, (VIEW.w - tw) / 2, 66, tw, 34, 8);
    ctx.fill();
    ctx.fillStyle = THEME.accent;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(match.message, VIEW.w / 2, 84);
    ctx.globalAlpha = 1;
  }
}

function drawGoalBanner(ctx, match) {
  const t = match.phaseT;
  const pop = t < 0.25 ? t / 0.25 : 1;
  const team = match.goalInfo ? (match.goalInfo.team === 0 ? match.home : match.away) : match.home;
  ctx.save();
  ctx.translate(VIEW.w / 2, 300);
  ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
  ctx.globalAlpha = Math.min(1, 3 - t);
  ctx.fillStyle = 'rgba(10,18,32,0.82)';
  rr(ctx, -260, -58, 520, 116, 16);
  ctx.fill();
  ctx.strokeStyle = THEME.banner;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = THEME.banner;
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -12);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`${team.name}  •  ${match.score[0]} – ${match.score[1]}`, 0, 34);
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const s = toScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(s.x - p.size / 2, s.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// Team cards on the title screen; main.js uses these rects for clicks.
export function teamCardRect(i) {
  const w = 250, h = 92, gap = 20;
  const total = 4 * w + 3 * gap;
  const x = (VIEW.w - total) / 2 + i * (w + gap);
  return { x, y: 468, w, h };
}
export function teamCardAt(sx, sy) {
  for (let i = 0; i < 4; i++) {
    const r = teamCardRect(i);
    if (sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) return i;
  }
  return -1;
}

function drawTitle(ctx, match, time, selectedTeam) {
  ctx.fillStyle = 'rgba(8, 14, 26, 0.82)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // A ghost of the pitch behind the title.
  ctx.globalAlpha = 0.25;
  drawPitch(ctx);
  ctx.globalAlpha = 1;
  ctx.fillStyle = THEME.accent;
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POCKET LEAGUE  •  5-A-SIDE  •  2 × 45 MINUTES', VIEW.w / 2, 118);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px sans-serif';
  const [titleA, ...titleRest] = GAME_NAME.toUpperCase().split(' ');
  ctx.fillText(titleA, VIEW.w / 2, 208);
  ctx.fillStyle = THEME.accent;
  ctx.fillText(titleRest.join(' '), VIEW.w / 2, 296);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '20px sans-serif';
  ctx.fillText('The fastest five-a-side in the Pocket League. Pick your club,', VIEW.w / 2, 356);
  ctx.fillText('shape the move, and beat the keeper — stamina is real, so is the crowd.', VIEW.w / 2, 384);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('CHOOSE YOUR CLUB  (click, or press 1–4, then ENTER)', VIEW.w / 2, 436);
  for (let i = 0; i < 4; i++) {
    const t = TEAMS[i];
    const r = teamCardRect(i);
    const sel = selectedTeam === i;
    ctx.fillStyle = sel ? 'rgba(255,210,62,0.22)' : 'rgba(255,255,255,0.07)';
    rr(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fill();
    ctx.strokeStyle = sel ? THEME.accent : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = sel ? 3 : 1.5;
    ctx.stroke();
    ctx.fillStyle = t.shirt;
    ctx.beginPath();
    ctx.arc(r.x + 34, r.y + 32, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = t.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.num, r.x + 34, r.y + 33);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(t.short, r.x + 64, r.y + 28);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px sans-serif';
    ctx.fillText(t.name, r.x + 64, r.y + 48);
    ctx.fillStyle = sel ? THEME.accent : '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(sel ? '★ YOUR CLUB — press ENTER' : `press ${i + 1}`, r.x + 64, r.y + 70);
  }
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  const blink = 0.65 + Math.sin(time * 4) * 0.35;
  ctx.globalAlpha = blink;
  ctx.fillText('WASD move   •   SPACE / CLICK pass   •   K shoot   •   X tackle   •   SHIFT sprint', VIEW.w / 2, 612);
  ctx.fillText('TAB switch player   •   P pause   •   M mute', VIEW.w / 2, 638);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px sans-serif';
  ctx.fillText('Two halves, one winner — or a hard-earned draw.', VIEW.w / 2, 690);
}

function drawEndScreen(ctx, match, isFullTime) {
  ctx.fillStyle = 'rgba(8, 14, 26, 0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const title = isFullTime ? 'FULL TIME' : 'HALF-TIME';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, VIEW.w / 2, 190);
  ctx.font = 'bold 44px sans-serif';
  ctx.fillStyle = THEME.accent;
  ctx.fillText(`${match.home.short}  ${match.score[0]} – ${match.score[1]}  ${match.away.short}`, VIEW.w / 2, 268);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '20px sans-serif';
  const verdict = isFullTime
    ? match.score[0] === match.score[1]
      ? 'Dead level — a draw in the Pocket League.'
      : `${(match.score[0] > match.score[1] ? match.home : match.away).name} take the points.`
    : 'Catch your breath — the second half kicks off shortly.';
  ctx.fillText(verdict, VIEW.w / 2, 316);
  if (isFullTime) {
    // Stats table.
    const rows = [
      ['Shots', match.stats.shots[0], match.stats.shots[1]],
      ['Passes', `${match.stats.passesOk[0]}/${match.stats.passes[0]}`, `${match.stats.passesOk[1]}/${match.stats.passes[1]}`],
      ['Tackles', match.stats.tackles[0], match.stats.tackles[1]],
      ['Possession', `${Math.round((match.stats.possessionTime[0] / Math.max(1, match.clock)) * 100)}%`, `${Math.round((match.stats.possessionTime[1] / Math.max(1, match.clock)) * 100)}%`],
    ];
    const x0 = VIEW.w / 2 - 260, y0 = 370;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    rr(ctx, x0, y0, 520, 44 + rows.length * 36, 12);
    ctx.fill();
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('MATCH STATS', VIEW.w / 2, y0 + 26);
    rows.forEach(([label, a, b], i) => {
      const y = y0 + 58 + i * 36;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '15px sans-serif';
      ctx.fillText(label, VIEW.w / 2, y);
      ctx.font = 'bold 16px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(a), x0 + 90, y);
      ctx.fillText(String(b), x0 + 520 - 90, y);
    });
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px sans-serif';
    const blink = 0.65 + Math.sin(Date.now() / 300) * 0.35;
    ctx.globalAlpha = blink;
    ctx.fillText('Press R to play again', VIEW.w / 2, y0 + 44 + rows.length * 36 + 34);
    ctx.globalAlpha = 1;
  }
}

// The one entry point: draw the whole frame.
export function draw(ctx, match, ui, time) {
  ctx.save();
  if (match.shake > 0) {
    ctx.translate((Math.random() - 0.5) * match.shake, (Math.random() - 0.5) * match.shake);
  }
  const celebrating = match.phase === 'goal';
  drawStands(ctx, time, celebrating);
  drawPitch(ctx);
  drawParticles(ctx, match.particles);
  const passTarget = match.passTarget && match.phase === 'play' ? match.passTarget : null;
  for (const p of match.players) {
    drawPlayer(ctx, p, match, time,
      match.players.indexOf(p) === match.controlled && match.phase === 'play',
      passTarget === p);
  }
  drawBall(ctx, match.ball);
  // Aim line (Tactics / Billiards variants): from the carrier toward the mouse.
  if (ui.aimLine && match.carrier && match.carrier.team === 0 && match.phase === 'play') {
    const from = toScreen(match.carrier.x, match.carrier.y);
    const to = toScreen(ui.aimLine.x, ui.aimLine.y);
    ctx.strokeStyle = 'rgba(255,210,62,0.9)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,210,62,0.9)';
    ctx.beginPath();
    ctx.arc(to.x, to.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  drawScoreboard(ctx, match);
  if (ui.screen !== 'title') drawBottomHud(ctx, match, ui.input, time);
  if (match.phase === 'goal') drawGoalBanner(ctx, match);
  if (match.phase === 'halftime') drawEndScreen(ctx, match, false);
  if (match.phase === 'fulltime') drawEndScreen(ctx, match, true);
  if (ui.paused) {
    ctx.fillStyle = 'rgba(8,14,26,0.6)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.w / 2, VIEW.h / 2 - 8);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Press P to resume', VIEW.w / 2, VIEW.h / 2 + 30);
  }
  if (ui.screen === 'title') drawTitle(ctx, match, time, ui.selectedTeam);
  ctx.restore();
}
