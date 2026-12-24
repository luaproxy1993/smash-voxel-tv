// Procedural Web Audio API 90s Sega Genesis FM / Cyber-Synthwave Arcade Soundtrack + SFX (zero external files)
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- Track data (16 steps per bar) ----------
// Normal arena combat: Am – F – C – G | Am – F – C – G | Dm – F – C – G | Dm – F – E7 – Am
const ARENA_CHORDS = [
  { root: 45, tones: [57, 60, 64], arp: [69, 72, 76, 81] }, // Am
  { root: 41, tones: [57, 60, 65], arp: [69, 72, 77, 81] }, // F
  { root: 48, tones: [55, 60, 64], arp: [67, 72, 76, 79] }, // C
  { root: 43, tones: [55, 59, 62], arp: [67, 71, 74, 79] }, // G
  { root: 45, tones: [57, 60, 64], arp: [69, 72, 76, 81] }, // Am
  { root: 41, tones: [57, 60, 65], arp: [69, 72, 77, 81] }, // F
  { root: 48, tones: [55, 60, 64], arp: [67, 72, 76, 79] }, // C
  { root: 43, tones: [55, 59, 62], arp: [67, 71, 74, 79] }, // G
  { root: 50, tones: [57, 62, 65], arp: [69, 74, 77, 81] }, // Dm
  { root: 41, tones: [57, 60, 65], arp: [69, 72, 77, 81] }, // F
  { root: 48, tones: [55, 60, 64], arp: [67, 72, 76, 79] }, // C
  { root: 43, tones: [55, 59, 62], arp: [67, 71, 74, 79] }, // G
  { root: 50, tones: [57, 62, 65], arp: [69, 74, 77, 81] }, // Dm
  { root: 41, tones: [57, 60, 65], arp: [69, 72, 77, 81] }, // F
  { root: 52, tones: [56, 59, 62], arp: [68, 71, 74, 76] }, // E7
  { root: 45, tones: [57, 60, 64], arp: [69, 72, 76, 81] }  // Am
];
const _ = 0;
const ARENA_LEAD_A = [
  76, _, 79, 81, _, 79, 76, 74,  72, _, 74, 76, _, 74, 72, _,
  69, _, 72, 77, _, 76, 72, _,  76, _, _, 74, 72, _, 71, 72,
  76, _, 79, _, 76, _, 72, _,  79, 76, _, 74, _, 76, _, _,
  74, _, 71, 74, 79, _, 78, 74,  71, _, 74, _, 67, _, 71, _
];
const ARENA_LEAD_B = [
  74, _, 77, 81, _, 77, 74, _,  77, 76, _, 74, _, 72, 74, _,
  72, _, 77, _, 76, 72, _, 69,  72, _, 74, _, 77, _, 76, _,
  76, _, 72, 76, 79, _, 76, _,  79, _, 84, _, 83, 79, 76, _,
  74, _, 71, _, 68, _, 71, 74,  76, 74, 72, 71, 69, _, _, _
];

// Boss battle: D minor | Bb | Gm | A7 , with tense half-step chromatic drive
const BOSS_CHORDS = [
  { root: 38, tones: [62, 65, 69], arp: [74, 77, 81, 86] }, // Dm
  { root: 34, tones: [58, 62, 65], arp: [70, 74, 77, 82] }, // Bb
  { root: 43, tones: [58, 62, 67], arp: [70, 74, 79, 82] }, // Gm
  { root: 45, tones: [61, 64, 67], arp: [73, 76, 79, 85] }, // A7
  { root: 38, tones: [62, 65, 69], arp: [74, 77, 81, 86] }, // Dm
  { root: 34, tones: [58, 62, 65], arp: [70, 74, 77, 82] }, // Bb
  { root: 43, tones: [58, 62, 67], arp: [70, 74, 79, 82] }, // Gm
  { root: 45, tones: [61, 64, 67], arp: [73, 76, 79, 85] }  // A7
];
const BOSS_LEAD = [
  74, 74, _, 77, 74, _, 81, _,  80, 81, _, 77, 74, _, 73, _,
  70, _, 74, _, 77, 74, _, 70,  69, 70, _, 74, _, _, 77, _,
  79, _, 77, 74, _, 70, _, 74,  77, _, 79, 82, _, 79, 77, _,
  76, 73, 76, _, 79, _, 76, 73,  76, 79, 81, _, 79, 76, 73, _,
  86, _, 81, _, 86, 84, 81, _,  77, _, 81, _, 84, 81, 77, _,
  82, _, 77, 82, _, 81, 77, 74,  77, _, 74, _, 70, _, 74, _,
  79, 79, _, 82, _, 79, 77, 74,  70, _, 74, 77, 79, _, 82, _,
  85, _, 81, 79, 76, _, 73, 76,  79, 81, 79, 76, 73, _, 76, _
];

export class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;       // master mute (SFX + music)
    this.bgmEnabled = true;   // independent music toggle
    this.masterGain = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.lastShotSound = 0;

    // Sequencer state
    this.track = 'arena';
    this.pendingTrack = null;
    this.step = 0;
    this.nextNoteTime = 0;
    this.schedulerTimer = null;
    this.sequencerRunning = false;
    this.overdrive = false;
    this.playing = false; // game in progress
    this.stepsScheduled = 0;

    this.installUnlock();
  }

  // ---------- Mobile / browser autoplay unlock ----------
  installUnlock() {
    const unlock = () => { this.init(); };
    for (const ev of ['touchstart', 'pointerdown', 'mousedown', 'click', 'keydown']) {
      window.addEventListener(ev, unlock, { passive: true, capture: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    });
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    // Master -> gentle glue compressor -> output
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    this.masterGain.connect(comp);
    comp.connect(ctx.destination);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.5;
    this.sfxBus.connect(this.masterGain);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.bgmEnabled ? 0.62 : 0;
    this.musicBus.connect(this.masterGain);

    // Stereo ping-pong style echo for the lead (dotted 8th)
    this.leadBus = ctx.createGain();
    this.leadBus.connect(this.musicBus);
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 60 / 140 * 0.75;
    this.leadDelay = delay;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const fbFilter = ctx.createBiquadFilter();
    fbFilter.type = 'lowpass';
    fbFilter.frequency.value = 3200;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;
    const panL = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    this.leadBus.connect(delay);
    delay.connect(fbFilter);
    fbFilter.connect(fb);
    fb.connect(delay);
    if (panL) {
      panL.pan.value = 0.55;
      fbFilter.connect(panL);
      panL.connect(wet);
    } else {
      fbFilter.connect(wet);
    }
    wet.connect(this.musicBus);

    // Pre-rendered noise buffers
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.0, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.startSequencer();
  }

  // ---------- Toggles ----------
  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  toggleBgm() {
    this.bgmEnabled = !this.bgmEnabled;
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(this.bgmEnabled ? 0.62 : 0, this.ctx.currentTime, 0.04);
    }
    return this.bgmEnabled;
  }

  setPlaying(on) {
    this.playing = on;
  }

  setOverdrive(on) {
    this.overdrive = Boolean(on);
  }

  setTrack(name) {
    if (name !== 'arena' && name !== 'boss') return;
    if (name === this.track) { this.pendingTrack = null; return; }
    this.pendingTrack = name; // switch on next bar boundary for a musical transition
    if (!this.sequencerRunning) { this.track = name; this.pendingTrack = null; }
  }

  getDebugState() {
    return {
      ctxState: this.ctx ? this.ctx.state : 'none',
      sequencerRunning: this.sequencerRunning,
      track: this.track,
      step: this.step,
      stepsScheduled: this.stepsScheduled,
      bgmEnabled: this.bgmEnabled,
      muted: this.muted,
      overdrive: this.overdrive,
      bpm: this.track === 'boss' ? 150 : 140
    };
  }

  // ---------- SFX helpers (routed to sfx bus) ----------
  _osc(type, freqStart, freqEnd, duration, vol = 0.25, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  _noise(duration, vol = 0.22, filterFreq = 1600, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(filterFreq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  playShot(weaponId) {
    if (!this.ctx || this.muted) return;
    const now = performance.now();
    if (weaponId === 'minigun' && now - this.lastShotSound < 45) return;
    this.lastShotSound = now;

    if (weaponId === 'minigun') {
      this._osc('sawtooth', 880 + Math.random() * 140, 190, 0.065, 0.14);
      this._noise(0.03, 0.08, 3200);
    } else if (weaponId === 'scattergun') {
      this._osc('triangle', 220, 48, 0.16, 0.34);
      this._noise(0.18, 0.32, 950);
    } else if (weaponId === 'rail') {
      this._osc('sawtooth', 1600, 140, 0.22, 0.26);
      this._osc('square', 640, 95, 0.24, 0.18);
      this._noise(0.12, 0.16, 4000);
    } else if (weaponId === 'missiles') {
      this._osc('triangle', 320, 740, 0.13, 0.18);
      this._noise(0.14, 0.16, 1800);
    } else if (weaponId === 'sawblade') {
      this._osc('sawtooth', 520, 920, 0.09, 0.16);
      this._osc('square', 1100, 700, 0.08, 0.1);
    }
  }

  playDash() {
    this._osc('sine', 240, 920, 0.14, 0.24);
    this._noise(0.14, 0.18, 2800);
  }

  playHit() {
    this._osc('square', 280 + Math.random() * 80, 110, 0.045, 0.09);
  }

  playKill() {
    this._osc('sawtooth', 320, 75, 0.11, 0.18);
    this._noise(0.09, 0.18, 1300);
  }

  playExplosion(big = false) {
    this._osc('sawtooth', big ? 130 : 170, 28, big ? 0.45 : 0.26, big ? 0.45 : 0.3);
    this._noise(big ? 0.42 : 0.24, big ? 0.4 : 0.28, big ? 480 : 720);
  }

  playRicochet() {
    this._osc('triangle', 1400 + Math.random() * 400, 800, 0.07, 0.14);
  }

  playPickup(kind = 'cash') {
    if (kind === 'overdrive') {
      this._osc('square', 440, 880, 0.12, 0.22, 0);
      this._osc('square', 660, 1320, 0.16, 0.22, 0.08);
    } else if (kind === 'medkit') {
      this._osc('sine', 523, 784, 0.1, 0.22, 0);
      this._osc('sine', 784, 1046, 0.14, 0.22, 0.08);
    } else {
      this._osc('square', 784, 1046, 0.06, 0.14, 0);
      this._osc('square', 1175, 1568, 0.08, 0.14, 0.05);
    }
  }

  playPlayerHurt() {
    this._osc('sawtooth', 190, 55, 0.22, 0.35);
    this._noise(0.16, 0.28, 600);
  }

  playRoomClear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._osc('square', n, n, 0.14, 0.18, i * 0.08));
  }

  playBossAlarm() {
    for (let i = 0; i < 3; i++) {
      this._osc('sawtooth', 440, 220, 0.22, 0.26, i * 0.26);
    }
  }

  // ---------- Music voices ----------
  _env(g, t, peak, attack, hold, release) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.setValueAtTime(Math.max(0.0002, peak), t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  }

  _kick(t, heavy = false) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(heavy ? 190 : 160, t);
    o.frequency.exponentialRampToValueAtTime(heavy ? 38 : 44, t + 0.11);
    g.gain.setValueAtTime(heavy ? 1.0 : 0.85, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.28 : 0.22));
    o.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + 0.32);
    // click transient
    const c = ctx.createOscillator();
    const cg = ctx.createGain();
    c.type = 'triangle';
    c.frequency.setValueAtTime(1800, t);
    c.frequency.exponentialRampToValueAtTime(200, t + 0.02);
    cg.gain.setValueAtTime(0.25, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
    c.connect(cg); cg.connect(this.musicBus);
    c.start(t); c.stop(t + 0.03);
  }

  _snare(t, gated = true, heavy = false) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = heavy ? 1500 : 1900;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    const dur = gated ? 0.2 : 0.14;
    g.gain.setValueAtTime(heavy ? 0.55 : 0.42, t);
    if (gated) {
      // gated-reverb style: hold, then abrupt gate
      g.gain.setValueAtTime(heavy ? 0.5 : 0.36, t + dur * 0.7);
      g.gain.linearRampToValueAtTime(0.0001, t + dur * 0.8);
    } else {
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    }
    src.connect(bp); bp.connect(g); g.connect(this.musicBus);
    src.start(t); src.stop(t + dur + 0.02);

    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(heavy ? 230 : 200, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    og.gain.setValueAtTime(0.35, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og); og.connect(this.musicBus);
    o.start(t); o.stop(t + 0.12);
  }

  _hat(t, open = false) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7500;
    const g = ctx.createGain();
    const dur = open ? 0.16 : 0.04;
    g.gain.setValueAtTime(open ? 0.16 : 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(hp); hp.connect(g); g.connect(this.musicBus);
    src.start(t); src.stop(t + dur + 0.02);
  }

  _crash(t) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    src.connect(hp); hp.connect(g); g.connect(this.musicBus);
    src.start(t); src.stop(t + 0.95);
  }

  // FM bass (Genesis YM2612-ish: 2-op FM with decaying mod index)
  _fmBass(t, midi, dur, vol = 0.34, ratio = 1, index = 3.2) {
    const ctx = this.ctx;
    const f = midiHz(midi);
    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.setValueAtTime(f, t);
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(f * ratio, t);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(f * index, t);
    modGain.gain.exponentialRampToValueAtTime(f * 0.35, t + dur * 0.8);
    mod.connect(modGain);
    modGain.connect(car.frequency);
    const g = ctx.createGain();
    this._env(g, t, vol, 0.004, dur * 0.45, dur * 0.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    car.connect(lp); lp.connect(g); g.connect(this.musicBus);
    car.start(t); mod.start(t);
    car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
  }

  // FM bell-ish lead with vibrato
  _lead(t, midi, dur, vol = 0.16, brassy = false) {
    const ctx = this.ctx;
    const f = midiHz(midi);
    const car = ctx.createOscillator();
    car.type = brassy ? 'sawtooth' : 'square';
    car.frequency.setValueAtTime(f, t);
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(f * (brassy ? 1 : 2), t);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(f * (brassy ? 2.6 : 0.9), t);
    modGain.gain.exponentialRampToValueAtTime(f * (brassy ? 0.6 : 0.15), t + dur);
    mod.connect(modGain);
    modGain.connect(car.frequency);

    // vibrato LFO
    const lfo = ctx.createOscillator();
    lfo.frequency.value = brassy ? 5.2 : 5.8;
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0, t);
    lfoGain.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.18, dur));
    lfo.connect(lfoGain);
    lfoGain.connect(car.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(brassy ? 4200 : 5200, t);
    lp.Q.value = brassy ? 2.5 : 0.8;

    const g = ctx.createGain();
    this._env(g, t, vol, 0.008, dur * 0.55, dur * 0.45);
    car.connect(lp); lp.connect(g); g.connect(this.leadBus);
    car.start(t); mod.start(t); lfo.start(t);
    const end = t + dur + 0.1;
    car.stop(end); mod.stop(end); lfo.stop(end);
  }

  // Synth chord stab
  _stab(t, tones, dur, vol = 0.05, bright = false) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(bright ? 3800 : 2400, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    const g = ctx.createGain();
    this._env(g, t, vol, 0.006, dur * 0.35, dur * 0.6);
    lp.connect(g); g.connect(this.musicBus);
    for (const m of tones) {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(midiHz(m), t);
        o.detune.setValueAtTime(det, t);
        o.connect(lp);
        o.start(t); o.stop(t + dur + 0.05);
      }
    }
  }

  _arp(t, midi, dur, vol = 0.05) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(midiHz(midi), t);
    const g = ctx.createGain();
    this._env(g, t, vol, 0.003, dur * 0.3, dur * 0.6);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 600;
    o.connect(hp); hp.connect(g); g.connect(this.leadBus);
    o.start(t); o.stop(t + dur + 0.03);
  }

  // ---------- Lookahead sequencer ----------
  startSequencer() {
    if (this.schedulerTimer) return;
    this.sequencerRunning = true;
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    this.schedulerTimer = setInterval(() => this._scheduler(), 25);
  }

  _scheduler() {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== 'running') {
      this.nextNoteTime = ctx.currentTime + 0.08;
      return;
    }
    const lookahead = 0.14;
    if (this.nextNoteTime < ctx.currentTime - 0.3) this.nextNoteTime = ctx.currentTime + 0.02;
    while (this.nextNoteTime < ctx.currentTime + lookahead) {
      this._scheduleStep(this.step, this.nextNoteTime);
      const bpm = this.track === 'boss' ? 150 : (this.playing ? 140 : 132);
      this.nextNoteTime += 60 / bpm / 4;
      this.step++;
      this.stepsScheduled++;
      if (this.step % 16 === 0 && this.pendingTrack) {
        this.track = this.pendingTrack;
        this.pendingTrack = null;
        this.step = 0;
        this._crash(this.nextNoteTime);
      }
      const bars = this.track === 'boss' ? BOSS_CHORDS.length : ARENA_CHORDS.length;
      if (this.step >= bars * 16) this.step = 0;
    }
  }

  _scheduleStep(step, t) {
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const boss = this.track === 'boss';
    const chords = boss ? BOSS_CHORDS : ARENA_CHORDS;
    const chord = chords[bar % chords.length];
    const intensity = this.playing ? 1 : 0.8; // title screen slightly softer

    if (boss) {
      // Heavy industrial drums
      if (s === 0 || s === 4 || s === 8 || s === 12 || s === 6 || s === 14) this._kick(t, true);
      if (s === 4 || s === 12) this._snare(t, false, true);
      if (s === 15 && bar % 2 === 1) this._snare(t, false, true);
      if (s % 2 === 0) this._hat(t, s === 14);
      else this._hat(t, false);
      if (s === 0 && bar % 4 === 0) this._crash(t);

      // Double-time 16th bass with chromatic approach on the last step
      const nextChord = chords[(bar + 1) % chords.length];
      let note = chord.root + (s % 4 === 2 ? 12 : 0);
      if (s % 8 === 7) note = chord.root + 7;
      if (s === 15) note = nextChord.root + (nextChord.root > chord.root ? -1 : 1);
      this._fmBass(t, note, 0.085, 0.36 * intensity, 1, 4.0);

      // Brassy FM lead
      const lead = BOSS_LEAD[step % BOSS_LEAD.length];
      if (lead) {
        let len = 1;
        while (len < 4 && !BOSS_LEAD[(step + len) % BOSS_LEAD.length]) len++;
        this._lead(t, lead, (60 / 150 / 4) * len * 0.95, 0.14 * intensity, true);
      }
      // Tension stabs (minor seconds / tritones feel via off-beat stabs)
      if (s === 2 || s === 6 || s === 10 || (s === 14 && bar % 2 === 1)) this._stab(t, chord.tones, 0.12, 0.05, true);
      if (s === 0) this._stab(t, [chord.root + 12, chord.root + 13 + 12], 0.1, 0.025, true);
    } else {
      // Punchy drums
      if (s === 0 || s === 8 || s === 10) this._kick(t, false);
      if (s === 4 || s === 12) this._snare(t, true, false);
      if (s % 2 === 0) this._hat(t, s === 14);
      else if (this.playing) this._hat(t, false);
      if (s === 0 && bar % 8 === 0 && step > 0) this._crash(t);

      // Octave-jumping FM/saw bass (8th-note drive)
      if (s % 2 === 0) {
        const pat = [0, 12, 0, 12, 7, 12, 0, 12];
        let note = chord.root + pat[(s / 2) % 8];
        if (s === 14) {
          const next = chords[(bar + 1) % chords.length];
          note = next.root + (next.root > chord.root ? -2 : 2) + 12; // turnaround pickup
        }
        this._fmBass(t, note, 0.1, 0.32 * intensity, 2, 2.4);
      }

      // Catchy lead melody (A section bars 0-7, B section bars 8-15)
      const leadArr = bar < 8 ? ARENA_LEAD_A : ARENA_LEAD_B;
      const lead = leadArr[step % leadArr.length];
      if (lead && (this.playing || bar % 2 === 0)) {
        let len = 1;
        while (len < 4 && !leadArr[(step + len) % leadArr.length]) len++;
        this._lead(t, lead, (60 / 140 / 4) * len * 0.92, (this.playing ? 0.15 : 0.13) * intensity, false);
      }
      // Off-beat chord stabs
      if (s === 2 || s === 6 || s === 10 || s === 14) this._stab(t, chord.tones, 0.14, 0.042);
      if (s === 0) this._stab(t, chord.tones.map(n => n - 12), 0.3, 0.03);
    }

    // Overdrive shimmer layer
    if (this.overdrive && this.playing) {
      const arp = chord.arp;
      const idx = [0, 1, 2, 3, 2, 1][s % 6];
      this._arp(t, arp[idx] + 12, 0.08, 0.035);
    }
  }
}
