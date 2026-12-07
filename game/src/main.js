// main.js — boot, the frame loop, and the screens around the match: title and
// team select, pause, restart, autopilot (for screenshots and play-testing),
// and the aim-line overlays the Tactics and Billiards variants use.

import { MECHANICS, TEAMS, VIEW } from './config.js';
import { Sfx } from './audio.js';
import { createInput } from './input.js';
import { Match } from './match.js';
import { draw, teamCardAt, toField } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const AUTOPILOT = params.get('auto') === '1';
const CLOCK_JUMP = parseFloat(params.get('clock') || '0');
const TEAM_PARAM = parseInt(params.get('team') || '0', 10);

const sfx = new Sfx();
const input = createInput(canvas);

const ui = {
  screen: 'title', // 'title' | 'match'
  selectedTeam: Number.isFinite(TEAM_PARAM) && TEAM_PARAM >= 0 && TEAM_PARAM < 4 ? TEAM_PARAM : 0,
  paused: false,
  aimLine: null, // {x, y} in field coords, drawn from the carrier
  input,
};

let match = new Match(ui.selectedTeam, (ui.selectedTeam + 1) % 4, sfx, MECHANICS);
let time = 0;
let last = performance.now();
let errors = 0;

window.addEventListener('error', () => { errors++; });

// The screenshot / play-test harness reads this, nothing else does.
window.__SOCCER__ = {
  get state() {
    return {
      screen: ui.screen,
      paused: ui.paused,
      errors,
      ...match.toDebug(),
    };
  },
  startMatch(homeIdx) {
    ui.selectedTeam = homeIdx;
    match = new Match(homeIdx, (homeIdx + 1) % 4, sfx, MECHANICS);
    ui.screen = 'match';
  },
};

function startMatch() {
  sfx.ensure();
  sfx.click();
  const away = (ui.selectedTeam + 1) % TEAMS.length;
  match = new Match(ui.selectedTeam, away, sfx, MECHANICS);
  if (CLOCK_JUMP > 0) match.clock = Math.min(CLOCK_JUMP, 179);
  ui.screen = 'match';
}

function frame(now) {
  const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
  last = now;
  time += dt;

  // Mouse position in field coordinates, for click-to-pass and aiming.
  const f = toField(input.mouse.x, input.mouse.y);
  input.mouse.fieldX = f.x;
  input.mouse.fieldY = f.y;

  if (ui.screen === 'title') {
    sfx.ensure();
    // Team select: keys 1-4, click a card, Enter to kick off.
    for (let i = 0; i < 4; i++) {
      if (input.pressed(`Digit${i + 1}`) || input.pressed(`Numpad${i + 1}`)) {
        ui.selectedTeam = i;
        sfx.click();
      }
    }
    if (input.mouse.clicked) {
      const hit = teamCardAt(input.mouse.x, input.mouse.y);
      if (hit >= 0) {
        if (hit === ui.selectedTeam) startMatch();
        else { ui.selectedTeam = hit; sfx.click(); }
      }
    }
    if (input.pressed('Enter') || input.pressed('Space')) startMatch();
    if (AUTOPILOT) startMatch();
  } else {
    if (input.pressed('KeyP') || input.pressed('Escape')) {
      ui.paused = !ui.paused;
      sfx.click();
    }
    if (input.pressed('KeyM')) sfx.toggleMute();
    if (input.pressed('KeyR') && match.phase === 'fulltime') {
      match = new Match(ui.selectedTeam, (ui.selectedTeam + 1) % 4, sfx, MECHANICS);
    }
    if (!ui.paused) {
      // Tactical pause (Tactics variant): hold Q and time freezes while the
      // aim line follows the mouse; release Q to play on.
      const tacticalHold = MECHANICS.tacticalPause && input.down('KeyQ') && match.carrier && match.carrier.team === 0;
      if (tacticalHold) {
        ui.aimLine = { x: input.mouse.fieldX, y: input.mouse.fieldY };
        if (input.mouse.clicked) match.tryPass(match.carrier, input.mouse.fieldX, input.mouse.fieldY);
        if (input.pressed('KeyK')) match.tryShoot(match.carrier, input.mouse.fieldX, input.mouse.fieldY, 0.85);
      } else {
        ui.aimLine = null;
        try {
          match.update(dt, input, AUTOPILOT);
        } catch (err) {
          errors++;
          console.error('match.update failed (game keeps running):', err);
        }
      }
      // Billiards variant: the aim line is always on while our player has it.
      if (MECHANICS.aimVector && match.carrier && match.carrier.team === 0 && match.phase === 'play') {
        ui.aimLine = { x: input.mouse.fieldX, y: input.mouse.fieldY };
      }
    }
  }

  draw(ctx, match, ui, time);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
