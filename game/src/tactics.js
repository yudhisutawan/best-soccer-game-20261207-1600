// tactics.js — formations and off-ball movement. A 5-a-side side is a goalkeeper,
// two defenders, one midfielder and one forward; anchors shift with the ball so
// the team keeps its shape instead of chasing in a pack.

import { FIELD } from './config.js';

// Home attacks left-to-right (+x). Roles in kickoff order.
export const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];
export const NUMBERS = [1, 2, 3, 8, 9];

const HOME_ANCHORS = [
  { x: 46, y: 340 }, // GK
  { x: 250, y: 185 }, // left defender
  { x: 250, y: 495 }, // right defender
  { x: 500, y: 340 }, // midfielder
  { x: 740, y: 340 }, // forward
];

// Where a player should stand when their team does NOT have the ball, or when
// they are not the carrier: their anchor, pulled toward the ball so the shape
// compresses around play, and pushed up when their team attacks.
export function anchorFor(player, ball, hasBall) {
  const base = HOME_ANCHORS[player.roleIndex];
  const hx = player.team === 0 ? base.x : FIELD.w - base.x;
  const hy = base.y;
  // Shape follows the ball: defenders track it most, forwards least.
  const follow = player.roleIndex === 0 ? 0.08 : player.roleIndex <= 2 ? 0.34 : 0.22;
  let x = hx + (ball.x - FIELD.w / 2) * follow;
  let y = hy + (ball.y - FIELD.h / 2) * (follow + 0.12);
  // Attacking runs: when our team has the ball in the final third, the
  // midfielder and forward push toward the box instead of holding shape.
  if (hasBall && player.roleIndex >= 3) {
    const attacking = player.team === 0 ? ball.x > FIELD.w * 0.55 : ball.x < FIELD.w * 0.45;
    if (attacking) {
      const dir = player.team === 0 ? 1 : -1;
      x += dir * (player.roleIndex === 4 ? 150 : 90);
      // The forward drifts to the far side of the box for the cut-back.
      if (player.roleIndex === 4) y = FIELD.h / 2 + (ball.y > FIELD.h / 2 ? -150 : 150);
    }
  }
  // Goalkeeper hugs the line and tracks the ball laterally.
  if (player.roleIndex === 0) {
    x = player.team === 0 ? 46 + Math.max(0, (ball.x - FIELD.w / 2) * 0.05) : FIELD.w - 46 - Math.max(0, (FIELD.w / 2 - ball.x) * 0.05);
    y = FIELD.h / 2 + (ball.y - FIELD.h / 2) * 0.42;
  }
  return {
    x: Math.max(30, Math.min(FIELD.w - 30, x)),
    y: Math.max(30, Math.min(FIELD.h - 30, y)),
  };
}

// Pick the best pass target: prefer a teammate roughly in the hinted direction,
// open (no opponent within a step of them), and ahead of the ball.
export function choosePassTarget(from, players, ball, hintX, hintY) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of players) {
    if (p.team !== from.team || p === from || p.roleIndex === 0) continue;
    const dx = p.x - from.x, dy = p.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30) continue;
    // Alignment with the hinted direction (pass key / click point).
    let align = 1;
    if (hintX !== undefined) {
      const hx = hintX - from.x, hy = hintY - from.y;
      const hl = Math.hypot(hx, hy) || 1;
      align = Math.max(-0.4, (dx * hx + dy * hy) / (dist * hl));
    }
    // How open: nearest opponent distance, capped.
    let nearestOpp = Infinity;
    for (const o of players) {
      if (o.team === from.team) continue;
      nearestOpp = Math.min(nearestOpp, Math.hypot(o.x - p.x, o.y - p.y));
    }
    const openness = Math.min(1, nearestOpp / 160);
    // Ahead of the ball is worth more than behind it.
    const forward = from.team === 0 ? dx : -dx;
    const aheadBonus = Math.max(0, forward) / 500;
    const score = align * 1.6 + openness * 1.1 - dist / 900 + aheadBonus;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

// Is the pass lane from `from` to `to` cut by an opponent standing on it?
export function passIntercepted(from, to, players) {
  for (const o of players) {
    if (o.team === from.team || o.roleIndex === 0) continue;
    const dx = to.x - from.x, dy = to.y - from.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1) continue;
    let t = ((o.x - from.x) * dx + (o.y - from.y) * dy) / len2;
    t = Math.max(0.08, Math.min(0.92, t));
    const px = from.x + dx * t, py = from.y + dy * t;
    if (Math.hypot(o.x - px, o.y - py) < 24) return o;
  }
  return null;
}
