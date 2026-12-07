// audio.js — every sound is synthesized with the Web Audio API. No audio files,
// no network, and every call is guarded so a headless browser never breaks the game.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  // Call from the first user gesture (or the first frame in autopilot, guarded).
  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.25, slideTo = null) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch { /* sound is decoration, never fatal */ }
  }

  // A short burst of filtered noise — the crowd, a kick thump, a whistle's air.
  noise(dur, vol, filterFreq = 1200, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter).connect(gain).connect(this.master);
      src.start(t0);
    } catch { /* see above */ }
  }

  click() { this.tone(660, 0.06, 'triangle', 0.15); }
  kick(power = 0.6) {
    this.noise(0.09, 0.25 + 0.3 * power, 300, 'lowpass');
    this.tone(140, 0.09, 'sine', 0.25, 60);
  }
  pass() { this.tone(520, 0.05, 'triangle', 0.12, 700); }
  bounce() { this.tone(180, 0.05, 'sine', 0.12, 90); }
  whistle(times = 1) {
    if (!this.ctx || this.muted) return;
    const gap = 0.34;
    for (let i = 0; i < times; i++) {
      setTimeout(() => this.tone(2350, 0.22, 'square', 0.1), i * gap * 1000);
    }
  }
  cheer() {
    this.noise(1.6, 0.5, 900, 'bandpass');
    this.noise(1.2, 0.3, 2400, 'highpass');
    this.tone(523, 0.5, 'triangle', 0.06, 784);
  }
  groan() { this.noise(0.8, 0.2, 500, 'bandpass'); }
}
