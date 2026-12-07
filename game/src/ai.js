// ai.js — decisions for players nobody is controlling: the ball carrier picks a
// move (dribble, pass, shoot), defenders press or hold shape, and the keeper
// reads the shot. One pure decision per call; the match applies the result.

import { FIELD, TUNING } from './config.js';
import { anchorFor, choosePassTarget } from './tactics.js';
import { ballSpeed } from './physics.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

// Nearest opponent to a point.
function nearestOpponent(p, players) {
  let best = null, bd = Infinity;
  for (const o of players) {
    if (o.team === p.team) continue;
    const d = dist(o, p);
    if (d < bd) { bd = d; best = o; }
  }
  return { player: best, d: bd };
}

// The goal a team attacks: team 0 attacks +x (right), team 1 attacks -x.
export function attackGoal(team) {
  return team === 0 ? { x: FIELD.w, y: FIELD.h / 2 } : { x: 0, y: FIELD.h / 2 };
}

export function decideCarrier(p, match) {
  const goal = attackGoal(p.team);
  const goalDist = dist(p, goal);
  const press = nearestOpponent(p, match.players);
  const out = { move: { x: 0, y: 0 }, sprint: false, pass: null, shoot: 0 };

  // Shoot when close with a lane: nearer and more central is a better shot.
  // Not every sight of goal is a shot — a crowded box is a pass instead.
  const angleOk = Math.abs(p.y - FIELD.h / 2) < 260 || goalDist < 190;
  if (goalDist < 240 && angleOk && match.rng() < 0.5) {
    const jitter = (match.rng() - 0.5) * 60;
    out.shoot = clamp(1 - goalDist / 420, 0.45, 0.95);
    out.move = { x: clamp((goal.x - p.x) / 200, -1, 1), y: clamp((goal.y + jitter - p.y) / 200, -1, 1) };
    return out;
  }
  // Pass when pressed hard, or when a teammate is clearly open ahead.
  if (press.d < 70) {
    const target = choosePassTarget(p, match.players, match.ball);
    if (target) { out.pass = target; return out; }
  }
  // Dribble: toward goal, steering away from the nearest presser and off the
  // touchline, sprinting into space.
  let mx = (goal.x - p.x) / Math.max(1, goalDist);
  let my = (goal.y - p.y) / Math.max(1, goalDist);
  if (press.player && press.d < 130) {
    const away = Math.atan2(p.y - press.player.y, p.x - press.player.x);
    mx += Math.cos(away) * 0.7;
    my += Math.sin(away) * 0.7;
  }
  if (p.y < 70) my += 0.6;
  if (p.y > FIELD.h - 70) my -= 0.6;
  const len = Math.hypot(mx, my) || 1;
  out.move = { x: mx / len, y: my / len };
  out.sprint = press.d > 120 && goalDist > 240;
  // A late, open pass up the wing beats dribbling into a wall.
  if (match.rng() < 0.1) {
    const target = choosePassTarget(p, match.players, match.ball);
    if (target && dist(target, p) > 180) out.pass = target;
  }
  return out;
}

export function decideOffBall(p, match, hasBall) {
  const out = { move: { x: 0, y: 0 }, sprint: false, pass: null, shoot: 0, tackle: false };
  const ball = match.ball;
  if (p.roleIndex === 0) return decideKeeper(p, match);
  // Loose ball: the nearest outfield player on each team chases it, or play
  // stalls with nobody going to get it.
  if (!match.carrier) {
    const chasers = match.players
      .filter((q) => q.team === p.team && q.roleIndex !== 0)
      .sort((a, b) => dist(a, ball) - dist(b, ball));
    if (chasers[0] === p) {
      const dx = ball.x - p.x, dy = ball.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      out.move = { x: dx / d, y: dy / d };
      out.sprint = d > 120;
      return out;
    }
  }
  // Receiving a pass: run onto the ball instead of holding shape.
  if (match.passTarget === p && !match.carrier) {
    const dx = ball.x - p.x, dy = ball.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    out.move = { x: dx / d, y: dy / d };
    out.sprint = d > 100;
    return out;
  }
  const myTeamHasBall = match.possession === p.team;
  if (!myTeamHasBall && match.carrier) {
    // Defending: the closest outfield player presses, the next one cuts the
    // lane to goal, everyone else holds their anchor.
    const carrier = match.carrier;
    const pressers = match.players
      .filter((q) => q.team === p.team && q.roleIndex !== 0)
      .sort((a, b) => dist(a, carrier) - dist(b, carrier));
    if (pressers[0] === p && carrier) {
      const dx = carrier.x - p.x, dy = carrier.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      // Close enough to nick it: tackle instead of just shadowing.
      if (d < 42) out.tackle = true;
      // Press from the goal side so the carrier is forced wide.
      const goal = attackGoal(1 - p.team);
      const gx = (goal.x - carrier.x) / Math.max(1, dist(carrier, goal));
      out.move = { x: dx / d * 0.8 + gx * 0.35, y: dy / d * 0.8 };
      out.sprint = d > 90;
      return out;
    }
    if (pressers[1] === p && carrier) {
      // Second defender: stand on the line between carrier and our goal.
      const goal = attackGoal(1 - p.team);
      const tx = carrier.x + (goal.x - carrier.x) * 0.45;
      const ty = carrier.y + (goal.y - carrier.y) * 0.45;
      const dx = tx - p.x, dy = ty - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 12) out.move = { x: dx / d, y: dy / d };
      return out;
    }
  }
  const anchor = anchorFor(p, ball, hasBall);
  const dx = anchor.x - p.x, dy = anchor.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 14) {
    out.move = { x: dx / d, y: dy / d };
    out.sprint = d > 220;
  }
  return out;
}

export function decideKeeper(p, match) {
  const out = { move: { x: 0, y: 0 }, sprint: false, pass: null, shoot: 0 };
  const ball = match.ball;
  const ownGoalX = p.team === 0 ? 0 : FIELD.w;
  // A dribbler walking it in gets rushed: the keeper comes off the line.
  const carrier = match.carrier;
  if (carrier && carrier.team !== p.team && ballSpeed(ball) < 320) {
    const goal = { x: ownGoalX, y: FIELD.h / 2 };
    if (dist(carrier, goal) < 230) {
      const dx = ball.x - p.x, dy = ball.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      out.move = { x: dx / d, y: dy / d };
      out.sprint = d > 40;
      if (d < 42) out.tackle = true; // smother the ball at the carrier's feet
      return out;
    }
  }
  // Position on the line, tracking the ball laterally.
  const ty = FIELD.h / 2 + (ball.y - FIELD.h / 2) * 0.55;
  const tx = ownGoalX + (p.team === 0 ? 34 : -34);
  // Dive at a fast ball heading for our goal.
  const incoming = ballSpeed(ball) > 420;
  const headingHere = (p.team === 0 && ball.vx < -80) || (p.team === 1 && ball.vx > 80);
  const nearLine = p.team === 0 ? ball.x < 300 : ball.x > FIELD.w - 300;
  if (incoming && headingHere && nearLine && ball.z < 110) {
    const t = Math.abs((ownGoalX - ball.x) / (ball.vx || 1));
    const landY = ball.y + ball.vy * t;
    const dy = landY - p.y;
    out.move = { x: 0, y: Math.sign(dy) || 1 };
    out.sprint = true; // a dive is a sprint
    return out;
  }
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 8) out.move = { x: dx / d, y: dy / d };
  return out;
}

// Keeper distribution after a goal kick: roll it out to the nearest defender.
export function keeperPassTarget(keeper, players) {
  let best = null, bd = Infinity;
  for (const p of players) {
    if (p.team !== keeper.team || p.roleIndex === 0) continue;
    const d = dist(p, keeper);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
