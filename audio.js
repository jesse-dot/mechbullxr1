export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.humOsc = null;
    this.humSubOsc = null;
    this.humFilter = null;
    this.humGain = null;
    this.humActive = false;
    this.noiseBuffer = null;
    this.muted = false;
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.45;
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 2 seconds of white noise for crowd cheers, steam hiss, and thuds.
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return this.ctx;
  }

  unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  startMechanicalHum() {
    const ctx = this._ensureContext();
    if (!ctx || this.humActive) return;
    this.unlock();

    const now = ctx.currentTime;
    this.humOsc = ctx.createOscillator();
    this.humOsc.type = 'sawtooth';
    this.humOsc.frequency.setValueAtTime(52, now);

    this.humSubOsc = ctx.createOscillator();
    this.humSubOsc.type = 'triangle';
    this.humSubOsc.frequency.setValueAtTime(26, now);

    this.humFilter = ctx.createBiquadFilter();
    this.humFilter.type = 'lowpass';
    this.humFilter.frequency.setValueAtTime(160, now);
    this.humFilter.Q.value = 3.2;

    this.humGain = ctx.createGain();
    this.humGain.gain.setValueAtTime(0.001, now);
    this.humGain.gain.linearRampToValueAtTime(0.11, now + 0.35);

    this.humOsc.connect(this.humFilter);
    this.humSubOsc.connect(this.humFilter);
    this.humFilter.connect(this.humGain);
    this.humGain.connect(this.masterGain);

    this.humOsc.start(now);
    this.humSubOsc.start(now);
    this.humActive = true;
  }

  updateMechanicalHum(intensity, feverActive = false) {
    if (!this.humActive || !this.ctx || !this.humOsc) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.4, intensity));
    const baseFreq = 48 + clamped * 58 + (feverActive ? 14 : 0);
    const cutoff = 140 + clamped * 440 + (feverActive ? 220 : 0);
    const targetGain = 0.08 + clamped * 0.1;

    this.humOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.humSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.08);
    this.humFilter.frequency.setTargetAtTime(cutoff, now, 0.08);
    this.humGain.gain.setTargetAtTime(targetGain, now, 0.08);
  }

  stopMechanicalHum() {
    if (!this.humActive || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      this.humGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.humOsc.stop(now + 0.25);
      this.humSubOsc.stop(now + 0.25);
    } catch {
      // Ignore already stopped oscillators.
    }
    this.humOsc = null;
    this.humSubOsc = null;
    this.humFilter = null;
    this.humGain = null;
    this.humActive = false;
  }

  playCountdownBeep(step) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const freq = step === 1 ? 660 : step === 2 ? 520 : 440;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playStartHorn() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();

    const now = ctx.currentTime;
    const freqs = [220, 277.18, 329.63, 440];
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 1.015, now + 0.5);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.65);
    }
  }

  playTelegraph(attackType) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();

    const now = ctx.currentTime;
    if (attackType === 'whip') {
      // Metallic turbine rev + steam snort
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.36);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.44);
      this._playNoiseBurst(0.24, 1800, 0.16);
    } else if (attackType === 'piston') {
      // Double hydraulic snort cue
      for (let i = 0; i < 2; i += 1) {
        const t = now + i * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(135, t);
        osc.frequency.exponentialRampToValueAtTime(68, t + 0.12);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.15);
      }
      this._playNoiseBurst(0.32, 950, 0.18);
    } else {
      // Corkscrew: swirling dual-tone FM siren
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const gain = ctx.createGain();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(260, now);
      carrier.frequency.exponentialRampToValueAtTime(640, now + 0.4);

      mod.frequency.setValueAtTime(18, now);
      modGain.gain.setValueAtTime(75, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(gain);
      gain.connect(this.masterGain);
      carrier.start(now);
      mod.start(now);
      carrier.stop(now + 0.45);
      mod.stop(now + 0.45);
    }
  }

  playKickThump() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playRopeGrab(grabbed = true) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(grabbed ? 240 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(grabbed ? 420 : 110, now + 0.07);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playTokenChime(tokenType = 'horseshoe') {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();

    const now = ctx.currentTime;
    const notes =
      tokenType === 'chalk'
        ? [523.25, 659.25, 1046.5]
        : tokenType === 'double_time'
          ? [440, 587.33, 880, 1174.66]
          : [587.33, 783.99, 1174.66, 1567.98];

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  playFeverStart() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;

    // Deep bass swell
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(55, now);
    bass.frequency.exponentialRampToValueAtTime(110, now + 0.55);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.55);

    bassGain.gain.setValueAtTime(0.001, now);
    bassGain.gain.linearRampToValueAtTime(0.32, now + 0.25);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    bass.connect(filter);
    filter.connect(bassGain);
    bassGain.connect(this.masterGain);
    bass.start(now);
    bass.stop(now + 0.95);

    // Shimmering stadium chord
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + 0.1 + i * 0.04;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.9);
    });

    this.playCheerBurst(1.0);
  }

  playRoundAdvance(round) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;
    const base = 392 * (1 + Math.min(round - 1, 5) * 0.06);
    const notes = [base, base * 1.25, base * 1.5, base * 2];

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });

    this.playCheerBurst(Math.min(1, 0.45 + round * 0.15));
  }

  playAchievementFanfare() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5];
    melody.forEach((freq, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playCheerBurst(level = 0.6) {
    const ctx = this._ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const duration = 0.75 + level * 0.65;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 + level * 600, now);
    filter.frequency.linearRampToValueAtTime(1400 + level * 700, now + duration * 0.45);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11 + level * 0.13, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.05);
  }

  playBuckOff() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;

    // 1. Comedic heavy inflatable mat thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    thudGain.gain.setValueAtTime(0.45, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.36);

    // Secondary bounce boing
    const bounce = ctx.createOscillator();
    const bounceGain = ctx.createGain();
    bounce.type = 'triangle';
    bounce.frequency.setValueAtTime(92, now + 0.16);
    bounce.frequency.exponentialRampToValueAtTime(52, now + 0.36);
    bounceGain.gain.setValueAtTime(0.001, now + 0.16);
    bounceGain.gain.linearRampToValueAtTime(0.22, now + 0.19);
    bounceGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    bounce.connect(bounceGain);
    bounceGain.connect(this.masterGain);
    bounce.start(now + 0.16);
    bounce.stop(now + 0.4);

    // 2. Crowd "Ooooh!" descending formant sweep
    if (this.noiseBuffer) {
      const oohStart = now + 0.14;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(640, oohStart);
      f1.frequency.exponentialRampToValueAtTime(360, oohStart + 0.95);
      f1.Q.value = 4.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, oohStart);
      gain.gain.linearRampToValueAtTime(0.28, oohStart + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, oohStart + 1.05);

      src.connect(f1);
      f1.connect(gain);
      gain.connect(this.masterGain);
      src.start(oohStart);
      src.stop(oohStart + 1.1);
    }

    // Vocal harmonic undertone for comedic "ooooh"
    const vocal = ctx.createOscillator();
    const vocalFilter = ctx.createBiquadFilter();
    const vocalGain = ctx.createGain();
    vocal.type = 'sawtooth';
    vocal.frequency.setValueAtTime(215, now + 0.16);
    vocal.frequency.exponentialRampToValueAtTime(142, now + 1.0);
    vocalFilter.type = 'bandpass';
    vocalFilter.frequency.setValueAtTime(540, now + 0.16);
    vocalFilter.frequency.exponentialRampToValueAtTime(320, now + 1.0);
    vocalFilter.Q.value = 3.5;

    vocalGain.gain.setValueAtTime(0.001, now + 0.16);
    vocalGain.gain.linearRampToValueAtTime(0.14, now + 0.28);
    vocalGain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    vocal.connect(vocalFilter);
    vocalFilter.connect(vocalGain);
    vocalGain.connect(this.masterGain);
    vocal.start(now + 0.16);
    vocal.stop(now + 1.08);
  }

  playButtonHover() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playButtonClick() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.07);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  _playNoiseBurst(duration, cutoffHz, peakGain) {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.Q.value = 1.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }
}
