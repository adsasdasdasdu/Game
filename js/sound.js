'use strict';
/* ------------------------------------------------------------------
   sound.js - tiny synthesised SFX, no audio files needed
------------------------------------------------------------------ */

const Sound = {
  ctx: null,
  enabled: true,
  lastPlay: {},

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
  },

  /** short shaped blip */
  tone(freq, dur, type, vol, slideTo) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },

  /** filtered noise burst for impacts */
  noise(dur, vol, freq, q) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq || 900;
    f.Q.value = q || 1;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  },

  play(name, vol = 1) {
    if (!this.enabled || !this.ctx) return;
    /* throttle so rapid hits don't stack into noise */
    const now = this.ctx.currentTime;
    if (this.lastPlay[name] && now - this.lastPlay[name] < 0.045) return;
    this.lastPlay[name] = now;

    switch (name) {
      case 'swing':  this.noise(0.10, 0.10 * vol, 1500, 0.8); break;
      case 'chop':   this.noise(0.13, 0.30 * vol, 520, 1.4); this.tone(180, 0.10, 'square', 0.05 * vol, 110); break;
      case 'stone':  this.noise(0.12, 0.28 * vol, 1900, 2.2); break;
      case 'thud':   this.noise(0.09, 0.14 * vol, 300, 1.0); break;
      case 'hit':    this.tone(320, 0.11, 'square', 0.16 * vol, 150); this.noise(0.09, 0.16 * vol, 700, 1.2); break;
      case 'shoot':  this.tone(700, 0.13, 'sawtooth', 0.12 * vol, 220); this.noise(0.07, 0.12 * vol, 2200, 1.4); break;
      case 'build':  this.tone(420, 0.09, 'triangle', 0.14 * vol, 620); this.tone(640, 0.10, 'triangle', 0.10 * vol, 880); break;
      case 'break':  this.noise(0.26, 0.26 * vol, 420, 0.9); this.tone(160, 0.22, 'square', 0.10 * vol, 60); break;
      case 'eat':    this.tone(520, 0.10, 'sine', 0.14 * vol, 760); this.tone(780, 0.12, 'sine', 0.10 * vol, 1020); break;
      case 'kill':   this.tone(600, 0.10, 'triangle', 0.14 * vol, 900); this.tone(900, 0.14, 'triangle', 0.12 * vol, 1300); break;
      case 'age':
        [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.16), i * 85));
        break;
      case 'death':  this.tone(400, 0.5, 'sawtooth', 0.18, 70); this.noise(0.4, 0.14, 300, 0.7); break;
      case 'buy':    this.tone(880, 0.10, 'sine', 0.14); setTimeout(() => this.tone(1320, 0.16, 'sine', 0.12), 80); break;
    }
  },

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }
};
