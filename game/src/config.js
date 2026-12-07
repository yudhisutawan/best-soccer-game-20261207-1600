// config.js — every tunable number for Kickoff Kings lives here, so a variant
// can re-tune the whole game by editing this one file.

export const GAME_NAME = 'Neon Strikers';

export const VIEW = { w: 1280, h: 800 };

export const FIELD = {
  w: 1050, // playable length, left goal line x=0 to right goal line x=1050
  h: 680, // playable width, top y=0 to bottom y=680
  goalW: 190, // mouth width between the posts
  goalDepth: 44, // how far the net sticks out behind the line
  lineW: 3,
};

// A full match is two halves of 90 real seconds; the on-screen clock maps
// 180 real seconds onto 90 match minutes (1 real second = 30 match seconds).
export const HALF_SECONDS = 90;

// Original clubs, invented for this game — no real club names anywhere.
export const TEAMS = [
  { id: 'rov', name: 'Harbor City Rovers', short: 'ROV', shirt: '#2f6df6', trim: '#ffffff', shorts: '#173a7d', num: '7' },
  { id: 'emb', name: 'Ember Town Athletic', short: 'EMB', shirt: '#e8452c', trim: '#ffd23e', shorts: '#7d1a10', num: '9' },
  { id: 'fal', name: 'Jade Falcons', short: 'JFL', shirt: '#0fa47a', trim: '#eafff4', shorts: '#074d39', num: '10' },
  { id: 'cor', name: 'Coral Coast United', short: 'CCU', shirt: '#ff8c1a', trim: '#1c2733', shorts: '#8a4a00', num: '11' },
];

// Look of the night: floodlit neon derby, dark pitch, glowing lines.
export const THEME = {
  name: 'Neon Night',
  pitchA: '#12351f',
  pitchB: '#0e2c1a',
  line: '#7dfcd6',
  stand: '#0a0f1e',
  standRoof: '#131c33',
  crowdDots: ['#ff2e88', '#22d3ee', '#facc15', '#a78bfa', '#f8fafc', '#34d399'],
  hudBg: 'rgba(8, 10, 24, 0.9)',
  hudText: '#f8fafc',
  accent: '#22d3ee',
  homeKit: '#2f6df6',
  awayKit: '#e8452c',
  ball: '#ffffff',
  banner: '#22d3ee',
};

// Mechanic switches. Variants of this game flip these, nothing else.
export const MECHANICS = {
  chargeShot: true, // hold K to charge a rising shot (Neon variant)
  tacticalPause: false, // hold SPACE to freeze and aim (Tactics variant)
  aimVector: false, // always draw the pass/shoot aim arrow (Billiards variant)
  tempo: 1.1, // global speed multiplier (Blitz variant raises this)
  halfSeconds: HALF_SECONDS,
};

export const TUNING = {
  playerRadius: 13,
  ballRadius: 7,
  walkSpeed: 205,
  sprintSpeed: 305,
  accel: 1500, // px/s^2 toward desired velocity
  ballFriction: 0.62, // ball speed kept per second (exponential damping)
  ballMaxSpeed: 1050,
  dribbleSpeed: 235, // ball speed while glued to a dribbling carrier
  passSpeed: 560,
  passLead: 0.38, // seconds of the receiver's motion the pass leads by
  shootSpeed: 720,
  shootMaxSpeed: 950,
  gkDiveSpeed: 520,
  staminaMax: 100,
  staminaSprintDrain: 24, // per second while sprinting
  staminaRegen: 13, // per second while not sprinting
  staminaLow: 25, // below this, speed and kick power fall off
  tackleRange: 30,
  tackleCooldown: 1.4,
  stealChance: 0.35, // chance a clean tackle wins the ball outright
  interceptRadius: 20, // opponent within this of the pass line cuts it
  keeperSaveBase: 0.42, // base chance a well-placed shot is saved
  aiThinkEvery: 0.12, // seconds between AI decisions
};
