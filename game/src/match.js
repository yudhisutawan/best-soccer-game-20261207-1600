// match.js — the match itself: phases, the clock, possession, passing, shooting,
// tackling, stamina, set pieces and the stats. The renderer only draws what this
// object holds, so the whole game can be play-tested through this class alone.

import { FIELD, HALF_SECONDS, MECHANICS, TEAMS, TUNING } from './config.js';
import { choosePassTarget, passIntercepted } from './tactics.js';
import { attackGoal, decideCarrier, decideKeeper, decideOffBall, keeperPassTarget } from './ai.js';
import { ballSpeed, collidePosts, dribbleBall, goalScoredBy, kickBall, makeBall, outOfBounds, separatePlayers, stepBall } from './physics.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Match {
  constructor(homeIdx, awayIdx, sfx, mechanics = MECHANICS) {
    this.sfx = sfx;
    this.mechanics = mechanics;
    this.halfSeconds = mechanics.halfSeconds || HALF_SECONDS;
    this.home = TEAMS[homeIdx];
    this.away = TEAMS[awayIdx];
    this.rng = mulberry32((Date.now() % 2147483647) || 7);
    this.players = [];
    for (let team = 0; team < 2; team++) {
      for (let r = 0; r < 5; r++) {
        this.players.push({
          team, roleIndex: r, num: [1, 2, 3, 8, 9][r],
          x: 0, y: 0, vx: 0, vy: 0, fx: team === 0 ? 1 : -1, fy: 0,
          stamina: TUNING.staminaMax, tackleCd: 0, aiTimer: this.rng() * 0.1,
          decision: { move: { x: 0, y: 0 }, sprint: false, pass: null, shoot: 0 },
          stumble: 0,
        });
      }
    }
    this.ball = makeBall();
    this.score = [0, 0];
    this.half = 1;
    this.clock = 0; // real seconds of play elapsed
    this.phase = 'kickoff';
    this.phaseT = 0;
    this.possession = -1;
    this.carrier = null;
    this.controlled = 4; // home forward to start
    this.kickoffTeam = 0;
    this.chargeT = 0;
    this.charging = false;
    this.setPiece = null; // {kind, team, x, y}
    this.goalInfo = null; // {team, scorer}
    this.stats = {
      shots: [0, 0], passes: [0, 0], passesOk: [0, 0],
      possessionTime: [0, 0], tackles: [0, 0],
    };
    this.particles = [];
    this.shake = 0;
    this.lastPassAt = [-99, -99];
    this.justKickedBy = null; // the player who last kicked it — they cannot
    this.justKickedAt = -99; // deflect their own kick in the next half-second
    this.switchTimer = 0;
    this.message = '';
    this.messageT = 0;
    this.resetPositions(this.kickoffTeam);
  }

  teamOf(p) { return p.team === 0 ? this.home : this.away; }

  resetPositions(kickoffTeam) {
    const anchors = [
      { x: 46, y: 340 }, { x: 250, y: 185 }, { x: 250, y: 495 },
      { x: 500, y: 340 }, { x: 740, y: 340 },
    ];
    for (const p of this.players) {
      const a = anchors[p.roleIndex];
      p.x = p.team === 0 ? a.x : FIELD.w - a.x;
      p.y = a.y;
      p.vx = 0; p.vy = 0;
      p.fx = p.team === 0 ? 1 : -1; p.fy = 0;
      p.stumble = 0;
    }
    this.ball = makeBall();
    this.ball.lastTouch = kickoffTeam;
    // The kickoff taker stands on the ball; their forward drops a step back.
    const taker = this.players[kickoffTeam * 5 + 4];
    taker.x = FIELD.w / 2 - (kickoffTeam === 0 ? 24 : -24);
    taker.y = FIELD.h / 2;
    this.carrier = taker;
    this.possession = kickoffTeam;
    this.controlled = kickoffTeam === 0 ? 4 : 9;
  }

  // ---- public helpers for the renderer / screenshot harness ----

  // Match clock as the scoreboard shows it: two halves of halfSeconds real
  // seconds map onto 90 match minutes.
  clockText() {
    const totalMins = (this.clock * 45) / this.halfSeconds;
    const mins = Math.floor(totalMins);
    const secs = Math.floor((totalMins - mins) * 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  halfText() { return this.half === 1 ? '1st HALF' : '2nd HALF'; }

  toDebug() {
    return {
      phase: this.phase,
      score: [...this.score],
      clock: +this.clock.toFixed(1),
      half: this.half,
      possession: this.possession,
      ball: { x: Math.round(this.ball.x), y: Math.round(this.ball.y) },
      carrier: this.carrier ? `${this.carrier.team}-${this.carrier.roleIndex}` : null,
      shots: [...this.stats.shots],
      passes: [...this.stats.passes],
      passesOk: [...this.stats.passesOk],
    };
  }

  // ---- particles / feedback ----

  burst(x, y, colors, n = 26, speed = 260, up = -160) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = speed * (0.3 + this.rng() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + up * this.rng(),
        life: 0.9 + this.rng() * 0.9, max: 1.8,
        color: colors[Math.floor(this.rng() * colors.length)],
        size: 3 + this.rng() * 4, grav: 320,
      });
    }
  }
  puff(x, y) {
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        x: x + (this.rng() - 0.5) * 10, y: y + (this.rng() - 0.5) * 10,
        vx: (this.rng() - 0.5) * 60, vy: -20 - this.rng() * 40,
        life: 0.35, max: 0.35, color: '#cdeec2', size: 2 + this.rng() * 2, grav: 60,
      });
    }
  }

  showMessage(text, secs = 2) { this.message = text; this.messageT = secs; }

  // ---- actions ----

  tryPass(from, hintX, hintY) {
    if (!from || this.carrier !== from) return false;
    // No pass spam: a team that just passed waits a second before the next.
    if (this.lastPassAt && this.clock - this.lastPassAt[from.team] < 1.0) return false;
    const target = choosePassTarget(from, this.players, this.ball, hintX, hintY);
    if (!target) return false;
    const leadX = target.x + target.vx * TUNING.passLead;
    const leadY = target.y + target.vy * TUNING.passLead;
    const d = Math.hypot(leadX - from.x, leadY - from.y);
    const power = clamp(0.75 + d / 900, 0.75, 1.15);
    kickBall(this.ball, leadX - from.x, leadY - from.y, TUNING.passSpeed * power, 0, (this.rng() - 0.5) * 0.4);
    this.ball.lastTouch = from.team;
    this.justKickedBy = from;
    this.justKickedAt = this.clock;
    this.stats.passes[from.team]++;
    this.lastPassAt[from.team] = this.clock;
    this.sfx.pass();
    this.puff(from.x, from.y);
    // The passer stops carrying; control follows the receiver for the human team.
    this.carrier = null;
    this.possession = from.team; // still ours until someone else touches it
    this.passTarget = target;
    this.passFrom = from;
    if (from.team === 0) this.controlled = this.players.indexOf(target);
    return true;
  }

  tryShoot(from, aimX, aimY, power = 0.8) {
    if (!from || this.carrier !== from) return false;
    const goal = attackGoal(from.team);
    const gx = aimX !== undefined ? aimX : goal.x + (this.rng() - 0.5) * 90;
    const gy = aimY !== undefined ? aimY : goal.y + (this.rng() - 0.5) * 70;
    const staminaFactor = from.stamina < TUNING.staminaLow ? 0.85 : 1;
    const speed = (TUNING.shootSpeed + (TUNING.shootMaxSpeed - TUNING.shootSpeed) * power) * staminaFactor;
    const lift = 60 + power * 260; // a hard shot rises off the grass
    kickBall(this.ball, gx - from.x, gy - from.y, speed, lift, (this.rng() - 0.5) * 0.5);
    this.ball.lastTouch = from.team;
    this.justKickedBy = from;
    this.justKickedAt = this.clock;
    this.stats.shots[from.team]++;
    this.sfx.kick(power);
    this.puff(from.x, from.y);
    this.carrier = null;
    this.possession = from.team;
    return true;
  }

  tryTackle(by) {
    if (by.tackleCd > 0 || !this.carrier || this.carrier.team === by.team) return false;
    if (dist(by, this.carrier) > TUNING.tackleRange + 14) return false;
    by.tackleCd = TUNING.tackleCooldown;
    this.stats.tackles[by.team]++;
    const carrier = this.carrier;
    if (this.rng() < TUNING.stealChance) {
      // Clean win: the ball pops loose toward the tackler's own half.
      const dir = by.team === 0 ? -1 : 1;
      kickBall(this.ball, dir * 60 + (this.rng() - 0.5) * 80, (this.rng() - 0.5) * 120, 240, 30);
      this.ball.lastTouch = by.team;
      this.carrier = null;
      this.possession = by.team;
      this.sfx.kick(0.3);
    } else {
      // A missed lunge: the tackler stumbles past and the carrier keeps going.
      by.stumble = 0.5;
    }
    return true;
  }

  // ---- flow ----

  startKickoff(team) {
    this.kickoffTeam = team;
    this.resetPositions(team);
    this.phase = 'kickoff';
    this.phaseT = 0;
  }

  onGoal(scoringTeam) {
    this.score[scoringTeam]++;
    const scorer = this.carrierBeforeGoal || this.players[scoringTeam * 5 + 4];
    this.goalInfo = { team: scoringTeam, scorer };
    this.phase = 'goal';
    this.phaseT = 0;
    this.shake = 10;
    const goal = attackGoal(scoringTeam);
    this.burst(goal.x, goal.y, ['#ffd23e', '#ffffff', '#ff5d8f', '#7dd3fc'], 90, 340, -260);
    this.sfx.cheer();
    this.sfx.whistle(1);
    this.carrier = null;
    this.possession = -1;
  }

  startSetPiece(kind, team, x, y) {
    this.setPiece = { kind, team, x, y };
    this.phase = 'setpiece';
    this.phaseT = 0;
    // The nearest player of the taking team steps up to the ball.
    let taker = null, bd = Infinity;
    for (const p of this.players) {
      if (p.team !== team || p.roleIndex === 0) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; taker = p; }
    }
    if (taker) {
      taker.x = x + (team === 0 ? -20 : 20);
      taker.y = y;
      taker.vx = 0; taker.vy = 0;
    }
    this.ball.x = x; this.ball.y = y;
    this.ball.z = 0; this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    this.ball.lastTouch = team;
    this.carrier = taker;
    this.possession = team;
    if (team === 0 && taker) this.controlled = this.players.indexOf(taker);
    this.showMessage(
      kind === 'corner' ? 'CORNER' : kind === 'goalkick' ? 'GOAL KICK' : 'THROW-IN',
      1.2,
    );
  }

  endHalf() {
    if (this.half === 1) {
      this.half = 2;
      this.phase = 'halftime';
      this.phaseT = 0;
      this.sfx.whistle(2);
      this.showMessage('HALF-TIME', 3);
    } else {
      this.phase = 'fulltime';
      this.phaseT = 0;
      this.sfx.whistle(3);
      this.sfx.cheer();
    }
  }

  // ---- per-frame ----

  update(dt, input, autopilot) {
    this.phaseT += dt;
    if (this.messageT > 0) this.messageT -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 22);
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += pt.grav * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.phase === 'kickoff' && this.phaseT > 0.9) {
      this.phase = 'play';
      this.phaseT = 0;
      this.sfx.whistle(1);
    }
    if (this.phase === 'goal' && this.phaseT > 2.6) {
      this.startKickoff(1 - this.goalInfo.team);
    }
    if (this.phase === 'halftime' && this.phaseT > 3) {
      this.startKickoff(1); // away kicks off the second half
    }
    if (this.phase === 'setpiece' && this.phaseT > 1.1) {
      this.phase = 'play';
      this.phaseT = 0;
    }
    if (this.phase !== 'play') {
      for (const p of this.players) { p.vx *= 0.9; p.vy *= 0.9; }
      return;
    }

    // Clock and stats.
    this.clock += dt;
    if (this.possession === 0 || this.possession === 1) {
      this.stats.possessionTime[this.possession] += dt;
    }
    if (this.clock >= this.halfSeconds * this.half) { this.endHalf(); return; }

    // Who has the ball? A slow ball touching a player is theirs.
    if (!this.carrier && ballSpeed(this.ball) < 300 && this.ball.z < 26) {
      for (const p of this.players) {
        if (dist(p, this.ball) < TUNING.playerRadius + TUNING.ballRadius + 3) {
          this.carrier = p;
          this.possession = p.team;
          if (this.passTarget === p && this.passFrom) {
            this.stats.passesOk[this.passFrom.team]++;
          }
          this.passTarget = null;
          this.passFrom = null;
          break;
        }
      }
    }

    // Human input on the controlled player (unless autopilot runs both sides).
    const human = this.players[this.controlled];
    const humanHasBall = this.carrier === human;
    if (!autopilot && human && this.phase === 'play') {
      const axis = input.axis();
      human.decision = {
        move: axis, sprint: input.sprinting(),
        pass: null, shoot: 0,
      };
      if (humanHasBall) {
        if (input.pressed('Space') || input.mouse.clicked) {
          const hint = input.mouse.clicked
            ? { x: input.mouse.fieldX, y: input.mouse.fieldY }
            : null;
          this.tryPass(human, hint?.x, hint?.y);
        }
        if (this.mechanics.chargeShot) {
          if (input.down('KeyK')) { this.charging = true; this.chargeT = Math.min(0.8, this.chargeT + dt); }
          else if (this.charging) {
            this.tryShoot(human, undefined, undefined, 0.35 + (this.chargeT / 0.8) * 0.65);
            this.charging = false; this.chargeT = 0;
          }
        } else if (input.pressed('KeyK')) {
          this.tryShoot(human);
        }
        if (input.mouse.rightClicked) {
          this.tryShoot(human, input.mouse.fieldX, input.mouse.fieldY, 0.85);
        }
      } else if (input.pressed('KeyX') || input.pressed('KeyJ')) {
        this.tryTackle(human);
      }
      // Switch to a teammate with Tab, or auto-switch when the ball changes hands.
      if (input.pressed('Tab')) {
        const mine = this.players.filter((p) => p.team === 0 && p.roleIndex !== 0)
          .sort((a, b) => dist(a, this.ball) - dist(b, this.ball));
        const cur = mine.indexOf(human);
        this.controlled = this.players.indexOf(mine[(cur + 1) % mine.length]);
      }
    }

    // AI decisions, staggered so not everyone thinks on the same frame.
    for (const p of this.players) {
      const isHuman = !autopilot && p === human;
      if (isHuman) continue;
      p.aiTimer -= dt;
      if (p.aiTimer <= 0) {
        p.aiTimer = TUNING.aiThinkEvery * (0.8 + this.rng() * 0.4);
        if (this.carrier === p) p.decision = decideCarrier(p, this);
        else if (p.roleIndex === 0) p.decision = decideKeeper(p, this);
        else p.decision = decideOffBall(p, this, this.possession === p.team);
        if (p.decision.pass) this.tryPass(p, p.decision.pass.x, p.decision.pass.y);
        if (p.decision.shoot > 0) this.tryShoot(p, undefined, undefined, p.decision.shoot);
        if (p.decision.tackle) this.tryTackle(p);
      }
    }

    // Autopilot also drives the human side's carrier.
    if (autopilot && human && this.carrier === human) {
      human.aiTimer -= dt;
      if (human.aiTimer <= 0) {
        human.aiTimer = TUNING.aiThinkEvery;
        const d = decideCarrier(human, this);
        human.decision = d;
        if (d.pass) this.tryPass(human, d.pass.x, d.pass.y);
        if (d.shoot > 0) this.tryShoot(human, undefined, undefined, d.shoot);
      }
    }

    // Apply movement for every player.
    for (const p of this.players) {
      const d = p.decision || { move: { x: 0, y: 0 }, sprint: false };
      const wantSprint = d.sprint && p.stamina > 1 && (d.move.x !== 0 || d.move.y !== 0);
      const base = (wantSprint ? TUNING.sprintSpeed : TUNING.walkSpeed)
        * (p.stamina < TUNING.staminaLow ? 0.8 : 1)
        * this.mechanics.tempo;
      if (p.stumble > 0) { p.stumble -= dt; }
      const tx = d.move.x * base * (p.stumble > 0 ? 0.4 : 1);
      const ty = d.move.y * base * (p.stumble > 0 ? 0.4 : 1);
      p.vx += (tx - p.vx) * Math.min(1, TUNING.accel * dt / Math.max(1, base));
      p.vy += (ty - p.vy) * Math.min(1, TUNING.accel * dt / Math.max(1, base));
      p.x = clamp(p.x + p.vx * dt, TUNING.playerRadius, FIELD.w - TUNING.playerRadius);
      p.y = clamp(p.y + p.vy * dt, TUNING.playerRadius, FIELD.h - TUNING.playerRadius);
      if (Math.hypot(p.vx, p.vy) > 30) {
        p.fx = p.vx / Math.hypot(p.vx, p.vy);
        p.fy = p.vy / Math.hypot(p.vx, p.vy);
      }
      // Stamina: sprinting drains, everything else recovers.
      if (wantSprint) p.stamina = Math.max(0, p.stamina - TUNING.staminaSprintDrain * dt);
      else p.stamina = Math.min(TUNING.staminaMax, p.stamina + TUNING.staminaRegen * dt);
      if (p.tackleCd > 0) p.tackleCd -= dt;
    }
    separatePlayers(this.players);

    // The carrier dribbles; a loose ball rolls free.
    if (this.carrier) {
      this.carrierBeforeGoal = this.carrier;
      dribbleBall(this.carrier, this.ball, dt);
      this.ball.lastTouch = this.carrier.team;
    }
    stepBall(this.ball, dt);

    // Trapping and cutting out: a player close to a low ball takes it when it
    // is slow enough (the intended receiver traps even a firm pass); a fast
    // ball is cut out by an opponent, parried by the keeper, or deflected by
    // a teammate standing in its way. Without this, a hard pass to a forward
    // near the box flew straight past them and into the net.
    if (!this.carrier && this.ball.z < 130) {
      for (const o of this.players) {
        // The kicker cannot deflect their own kick while it leaves their feet.
        if (o === this.justKickedBy && this.clock - this.justKickedAt < 0.5) continue;
        // The keeper reaches further than an outfield player: a dive parries.
        // The intended receiver traps from further out, too.
        const reach = o.roleIndex === 0 ? 34 : o === this.passTarget ? 30 : 22;
        const d = Math.hypot(o.x - this.ball.x, o.y - this.ball.y);
        if (d >= reach) continue;
        const sp = ballSpeed(this.ball);
        const trapLimit = o === this.passTarget ? 560 : 380;
        if (sp < trapLimit && this.ball.z < 90) {
          this.carrier = o;
          this.possession = o.team;
          if (this.passTarget === o && this.passFrom) {
            this.stats.passesOk[this.passFrom.team]++;
          }
          // Whoever traps it, the pass is over — completed or not.
          this.passTarget = null;
          this.passFrom = null;
          this.ball.vx *= 0.2; this.ball.vy *= 0.2;
          break;
        }
        if (o.roleIndex === 0) {
          // A diving keeper parries a rising shot away from goal.
          const dir = o.team === 0 ? 1 : -1;
          this.ball.vx = dir * (200 + this.rng() * 200);
          this.ball.vy = (this.rng() - 0.5) * 500;
          this.ball.vz = 160;
          this.ball.lastTouch = o.team;
          this.possession = o.team;
          this.passTarget = null;
          this.passFrom = null;
          this.sfx.bounce();
          this.showMessage('SAVED!', 1);
          break;
        }
        if (o.team !== this.ball.lastTouch) {
          this.ball.vx *= 0.3; this.ball.vy *= 0.3;
          this.ball.lastTouch = o.team;
          this.possession = o.team;
          this.passTarget = null;
          this.passFrom = null;
          this.sfx.bounce();
          break;
        }
        // Teammate in the way of a fast ball: deflect it, don't trap it.
        const nx = (this.ball.x - o.x) / (d || 1), ny = (this.ball.y - o.y) / (d || 1);
        this.ball.vx = nx * sp * 0.45 + (this.rng() - 0.5) * 60;
        this.ball.vy = ny * sp * 0.45 + (this.rng() - 0.5) * 60;
        this.passTarget = null;
        this.passFrom = null;
        this.sfx.bounce();
        break;
      }
    }

    // Posts, then the goal mouths.
    if (collidePosts(this.ball)) this.sfx.bounce();
    const scored = goalScoredBy(this.ball);
    if (scored >= 0) { this.onGoal(scored); return; }

    // Out of play: throw-in, corner or goal kick.
    const oob = outOfBounds(this.ball);
    if (oob && this.ball.z === 0) {
      const last = this.ball.lastTouch;
      const taker = 1 - last;
      if (oob === 'side') {
        const x = clamp(this.ball.x, 60, FIELD.w - 60);
        const y = this.ball.y < 0 ? 0 : FIELD.h;
        this.startSetPiece('throwin', taker, x, y);
      } else {
        const leftSide = this.ball.x < FIELD.w / 2;
        // The defending team owns the goal the ball crossed behind.
        const defending = leftSide ? 0 : 1;
        // Last touch by the defender: corner for the attackers.
        // Last touch by the attacker: goal kick for the defenders.
        const isCorner = last === defending;
        if (isCorner) {
          this.startSetPiece('corner', taker,
            leftSide ? 24 : FIELD.w - 24, this.ball.y < FIELD.h / 2 ? 24 : FIELD.h - 24);
        } else {
          this.startSetPiece('goalkick', taker,
            leftSide ? 90 : FIELD.w - 90, FIELD.h / 2 + (this.ball.y < FIELD.h / 2 ? -120 : 120));
        }
      }
      return;
    }

    // Auto-switch control to the human team's nearest outfield player when the
    // ball changes hands, but never mid-dribble.
    this.switchTimer -= dt;
    if (this.switchTimer <= 0 && !autopilot) {
      this.switchTimer = 0.4;
      if (this.possession === 1 && this.carrier?.team === 1) {
        const mine = this.players.filter((p) => p.team === 0 && p.roleIndex !== 0)
          .sort((a, b) => dist(a, this.ball) - dist(b, this.ball));
        this.controlled = this.players.indexOf(mine[0]);
      }
    }
  }
}
