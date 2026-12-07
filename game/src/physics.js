// physics.js — the ball and the bodies. Pure functions over plain objects so
// the match can step them without any DOM or canvas around.

import { FIELD, TUNING } from './config.js';

export function makeBall() {
  return { x: FIELD.w / 2, y: FIELD.h / 2, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: 0, spin: 0 };
}

export function ballSpeed(b) {
  return Math.hypot(b.vx, b.vy);
}

// A kick: velocity in the given direction plus a little lift (vz) so a hard
// shot visibly rises off the grass. Spin bends the flight slightly.
export function kickBall(ball, dx, dy, speed, lift = 0, spin = 0) {
  const len = Math.hypot(dx, dy) || 1;
  const s = Math.min(speed, TUNING.ballMaxSpeed);
  ball.vx = (dx / len) * s;
  ball.vy = (dy / len) * s;
  ball.vz = lift;
  ball.spin = spin;
}

// One physics step: move, damp, arc the lift back down, keep inside the pitch
// except through the goal mouths.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.pow(TUNING.ballFriction, dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ball.spin !== 0) {
    const sp = ballSpeed(ball);
    if (sp > 60) {
      const perp = ball.spin * 0.35 * dt;
      const nx = -ball.vy / sp, ny = ball.vx / sp;
      ball.vx += nx * perp * sp * 0.12;
      ball.vy += ny * perp * sp * 0.12;
    }
  }
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 620 * dt; // gravity on the lift
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  if (ballSpeed(ball) < 4 && ball.z === 0) { ball.vx = 0; ball.vy = 0; }
}

const POST_R = 6;

// The four posts are solid circles; a shot that clips one pings off.
export function collidePosts(ball) {
  const cy = FIELD.h / 2;
  const half = FIELD.goalW / 2;
  const posts = [
    { x: 0, y: cy - half }, { x: 0, y: cy + half },
    { x: FIELD.w, y: cy - half }, { x: FIELD.w, y: cy + half },
  ];
  for (const p of posts) {
    const dx = ball.x - p.x, dy = ball.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = TUNING.ballRadius + POST_R;
    if (d > 0.01 && d < min) {
      const nx = dx / d, ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.82; ball.vy *= 0.82;
      }
      ball.x = p.x + nx * min;
      ball.y = p.y + ny * min;
      return true;
    }
  }
  return false;
}

// True when the ball has fully crossed a goal line inside the mouth.
export function goalScoredBy(ball) {
  const cy = FIELD.h / 2;
  const half = FIELD.goalW / 2;
  if (ball.x < -TUNING.ballRadius && Math.abs(ball.y - cy) < half) return 1; // away scores (left goal)
  if (ball.x > FIELD.w + TUNING.ballRadius && Math.abs(ball.y - cy) < half) return 0; // home scores
  return -1;
}

// Keep the ball on the pitch: returns 'side' | 'goal-line' | null when it leaves.
export function outOfBounds(ball) {
  if (ball.y < -TUNING.ballRadius || ball.y > FIELD.h + TUNING.ballRadius) return 'side';
  if (ball.x < -TUNING.ballRadius || ball.x > FIELD.w + TUNING.ballRadius) return 'goal-line';
  return null;
}

// A dribbling carrier nudges a slow ball along in front of them.
export function dribbleBall(player, ball, dt) {
  const dx = ball.x - player.x, dy = ball.y - player.y;
  const d = Math.hypot(dx, dy);
  const reach = TUNING.playerRadius + TUNING.ballRadius + 4;
  if (d < reach && ballSpeed(ball) < TUNING.dribbleSpeed && ball.z === 0) {
    const fx = player.fx ?? 1, fy = player.fy ?? 0;
    const tx = player.x + fx * (TUNING.playerRadius + TUNING.ballRadius + 1);
    const ty = player.y + fy * (TUNING.playerRadius + TUNING.ballRadius + 1);
    ball.x += (tx - ball.x) * Math.min(1, 14 * dt);
    ball.y += (ty - ball.y) * Math.min(1, 14 * dt);
    ball.vx = player.vx * 0.9;
    ball.vy = player.vy * 0.9;
  }
}

// Two players never overlap: push them apart, gently.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = TUNING.playerRadius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}
