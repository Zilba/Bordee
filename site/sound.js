'use strict';
// Sons synthétisés : aucun fichier audio à charger.

const Sound = {
  ctx: null,
  noise: null,
  muted: false,
  volume: { musique: 0.6, voix: 0.8, effets: 0.9, ambiance: 0.7 },
  master: null, // tout passe par un limiteur
  out: null,    // effets : canons, pièces, éclaboussures

  // À appeler depuis un clic : les navigateurs bloquent le son avant
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.master = this.ctx.createDynamicsCompressor();
    this.master.threshold.value = -14;
    this.master.ratio.value = 8;
    this.master.connect(this.ctx.destination);
    this.out = this.ctx.createGain();
    this.out.connect(this.master);
    Ambience.setup();
    Music.setup();
  },

  burst(type, from, to, duration, volume) {
    if (!this.ctx || this.muted || volume < 0.01) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    src.buffer = this.noise;
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter).connect(gain).connect(this.out);
    src.start(t, Math.random() * 0.5, duration);
  },

  tone(type, from, to, duration, volume, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(this.out);
    osc.start(t);
    osc.stop(t + duration);
  },

  cannon(near) { this.burst('lowpass', 900, 60, 0.45, 0.28 * near); },
  hit(near) { this.burst('bandpass', 700, 200, 0.18, 0.35 * near); },
  splash(near) { this.burst('highpass', 900, 2500, 0.2, 0.04 * near); },
  musket(volume = 1) { this.burst('bandpass', 1800, 300, 0.16, 0.14 * volume); },
  thunder() { this.burst('lowpass', 220, 35, 2.4, 0.4); },
  dig() { this.burst('bandpass', 500, 250, 0.2, 0.3); },
  order() { this.tone('square', 520, 780, 0.12, 0.05); },
  clash() { this.tone('square', rand(1500, 2600), 900, 0.07, 0.03); },
  coin() { this.tone('triangle', 990, 990, 0.08, 0.12); this.tone('triangle', 1320, 1320, 0.22, 0.12, 0.08); },
  sink() { this.burst('lowpass', 400, 40, 1.4, 0.5); },
  crack(near) { this.burst('bandpass', 3200, 260, 0.5, 0.6 * near); this.burst('lowpass', 500, 50, 0.9, 0.4 * near); },
  roar() { this.tone('sawtooth', 82, 31, 2.2, 0.22); this.tone('sawtooth', 61, 26, 2.4, 0.2, 0.1); this.burst('lowpass', 420, 45, 2, 0.5); },
  win() { [392, 523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.13, i * 0.12)); },
  lose() { [330, 262, 196].forEach((f, i) => this.tone('triangle', f, f * 0.97, 0.5, 0.13, i * 0.25)); },
};

// Ce qu'on entend quand il ne se passe rien : houle, vent, pluie, bois qui travaille, mouettes, cloche du port
const Ambience = {
  bus: null, layers: null, tick: 0, creak: 5, gull: 4, bell: 2,

  setup() {
    const { ctx } = Sound;
    this.bus = ctx.createGain();
    this.bus.connect(Sound.master);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate); // assez long pour ne pas entendre la boucle
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const layer = (type, frequency, q) => {
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      Object.assign(src, { buffer: noise, loop: true });
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.bus);
      src.start(0, Math.random() * 4);
      return { filter, gain };
    };
    this.layers = { swell: layer('lowpass', 380, 0.3), wash: layer('bandpass', 1100, 0.5), wind: layer('bandpass', 520, 1.1), rain: layer('highpass', 2600, 0.3) };
  },

  update(dt) {
    const { ctx } = Sound;
    if (!ctx || ctx.state !== 'running') return;
    this.tick -= dt;
    if (this.tick > 0) return;
    const step = 0.15;
    this.tick = step;
    const p = G.player;
    const quiet = G.paused ? 0 : 1;
    const still = G.mode === 'port' ? 0.45 : 1;
    const { storm } = G.weather;
    const t = G.time;
    const set = (name, level, frequency) => {
      const { gain, filter } = this.layers[name];
      gain.gain.setTargetAtTime(level * quiet, ctx.currentTime, 0.3);
      if (frequency) filter.frequency.setTargetAtTime(frequency, ctx.currentTime, 0.5);
    };
    set('swell', (0.11 + 0.09 * storm) * still * (1 + 0.45 * Math.sin(t * 0.75) + 0.2 * Math.sin(t * 0.31)));
    set('wash', 0.035 * (p.v / 170) * (G.mode === 'sea' ? 1 : 0) * (1 + 0.5 * Math.sin(t * 1.4)));
    set('wind', (0.02 * G.wind.s ** 2 + 0.07 * storm) * still * (1 + 0.5 * Math.sin(t * 0.43) * Math.sin(t * 0.17)), 380 + 190 * G.wind.s + 120 * Math.sin(t * 0.37));
    set('rain', 0.05 * storm);
    if (G.paused) return;

    if (G.mode === 'sea' && (this.creak -= step) <= 0) { this.creak = rand(4, 13) / (1 + storm); this.groan(0.4 + p.v / 300); }
    const coast = nearIsland(p, ISLANDS, 700);
    if (coast && nightLevel() < 0.5 && storm < 0.6 && (this.gull -= step) <= 0) { this.gull = rand(4, 14); this.cry(); }
    const harbour = nearPort(p);
    if (!harbour) this.bell = Math.min(this.bell, 2);
    else if ((this.bell -= step) <= 0) { this.bell = rand(22, 40); this.ring(); }
  },

  voice(type, frequency, t, length, volume, out = this.bus) {
    const osc = Sound.ctx.createOscillator();
    const gain = Sound.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.03, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0005, t + length);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length);
    return osc;
  },

  groan(strength) { // à-coups graves filtrés : le bois qui frotte
    const { ctx } = Sound;
    const t = ctx.currentTime;
    const body = ctx.createBiquadFilter();
    body.type = 'bandpass';
    body.frequency.value = rand(420, 950);
    body.Q.value = 5;
    body.connect(this.bus);
    const length = rand(0.35, 0.9);
    const from = rand(24, 40);
    this.voice('sawtooth', from, t, length, 0.16 * strength, body).frequency.linearRampToValueAtTime(from * rand(0.6, 1.7), t + length);
  },

  cry() { // mouette : quelques cris qui montent puis retombent
    const t = Sound.ctx.currentTime;
    const base = rand(1250, 1650);
    const n = Math.floor(rand(2, 6));
    const far = rand(0.35, 1);
    for (let k = 0; k < n; k++) {
      const at = t + k * rand(0.24, 0.3);
      const osc = this.voice('triangle', base, at, 0.22, 0.045 * far);
      osc.frequency.linearRampToValueAtTime(base * 1.4, at + 0.06);
      osc.frequency.linearRampToValueAtTime(base * 0.75, at + 0.22);
    }
  },

  ring() { // cloche du port, deux coups
    const t = Sound.ctx.currentTime;
    for (const at of [t, t + 0.55]) [[1, 0.07], [2.01, 0.04], [2.74, 0.03], [5.4, 0.012]].forEach(([ratio, v]) => this.voice('sine', 587 * ratio, at, 2.6 / ratio ** 0.5, v));
  },

  spout(near) { Sound.burst('bandpass', 1400, 500, 1.1, 0.16 * near); },
  crackle() { Sound.burst('highpass', rand(1500, 4000), 900, 0.05, 0.1); },
};
