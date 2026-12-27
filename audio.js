const AUDIO_PREFS_KEY = 'mechbull_xr_audio_v1';
const DEFAULT_VOLUME = 0.35;
const MASTER_LOWPASS_HZ = 2400;

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.busInput = null;
    this.masterLowpass = null;
    this.compressor = null;
    this.masterGain = null;

    this.humOsc = null;
    this.humSubOsc = null;
    this.humFilter = null;
    this.humNoiseSrc = null;
    this.humNoiseFilter = null;
    this.humNoiseGain = null;
    this.humGain = null;
    this.humActive = false;

    this.pinkNoiseBuffer = null;
    this.brownNoiseBuffer = null;
    this.listeners = new Set();

    const prefs = this._loadPrefs();
    this.muted = prefs.muted;
    this.volume = prefs.volume;
  }

  _loadPrefs() {
    const fallback = { muted: false, volume: DEFAULT_VOLUME };
    try {
      const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      const volume =
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.min(1, Math.max(0, parsed.volume))
          : DEFAULT_VOLUME;
      return {
        muted: Boolean(parsed.muted),
        volume,
      };
    } catch {
      return fallback;
    }
  }

  _savePrefs() {
    try {
      window.localStorage.setItem(
        AUDIO_PREFS_KEY,
        JSON.stringify({ muted: this.muted, volume: this.volume }),
      );
    } catch {
      // Ignore storage quota or private browsing errors gracefully.
    }
  }

  _notifyListeners() {
    const state = { muted: this.muted, volume: this.volume };
    for (const listener of this.listeners) {
      listener(state);
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener({ muted: this.muted, volume: this.volume });
    return () => this.listeners.delete(listener);
  }

  isMuted() {
    return this.muted;
  }

  getVolume() {
    return this.volume;
  }

  _applyMasterGain() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._savePrefs();
    this._applyMasterGain();
    this._notifyListeners();
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setVolume(volume) {
    const clamped = Math.min(1, Math.max(0, Number(volume) || 0));
    this.volume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
    }
    this._savePrefs();
    this._applyMasterGain();
    this._notifyListeners();
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();

    // Master Bus: busInput -> gentle 2400 Hz lowpass -> DynamicsCompressor -> masterGain -> destination
    this.busInput = this.ctx.createGain();
    this.busInput.gain.value = 1.0;

    this.masterLowpass = this.ctx.createBiquadFilter();
    this.masterLowpass.type = 'lowpass';
    this.masterLowpass.frequency.value = MASTER_LOWPASS_HZ;
    this.masterLowpass.Q.value = 0.7;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.14;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    this.busInput.connect(this.masterLowpass);
    this.masterLowpass.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this._createNoiseBuffers();
    return this.ctx;
  }

  _createNoiseBuffers() {
    const sr = this.ctx.sampleRate;
    const length = sr * 2.5;

    // Pink noise (Paul Kellet approximation) for warm crowd swells and soft pneumatic air
    const pinkBuf = this.ctx.createBuffer(1, length, sr);
    const pink = pinkBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      pink[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    this.pinkNoiseBuffer = pinkBuf;

    // Brown noise (leaky integrator) for deep hydraulic rumble and muffled mat thuds
    const brownBuf = this.ctx.createBuffer(1, length, sr);
    const brown = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      brown[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
    }
    this.brownNoiseBuffer = brownBuf;
  }

  unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  // Smooth hydraulic mechanical hum: softly filtered triangle + sine sub + low-passed brown noise
  startMechanicalHum() {
    const ctx = this._ensureContext();
    if (!ctx || this.humActive) return;
    this.unlock();

    const now = ctx.currentTime;

    this.humOsc = ctx.createOscillator();
    this.humOsc.type = 'triangle';
    this.humOsc.frequency.setValueAtTime(48, now);

    this.humSubOsc = ctx.createOscillator();
    this.humSubOsc.type = 'sine';
    this.humSubOsc.frequency.setValueAtTime(24, now);

    this.humFilter = ctx.createBiquadFilter();
    this.humFilter.type = 'lowpass';
    this.humFilter.frequency.setValueAtTime(150, now);
    this.humFilter.Q.value = 1.1;

    this.humGain = ctx.createGain();
    this.humGain.gain.setValueAtTime(0.0001, now);
    this.humGain.gain.linearRampToValueAtTime(0.11, now + 0.4);

    this.humOsc.connect(this.humFilter);
    this.humSubOsc.connect(this.humFilter);
    this.humFilter.connect(this.humGain);
    this.humGain.connect(this.busInput);

    // Subtle low-passed brown noise hydraulic rumble layer
    this.humNoiseSrc = ctx.createBufferSource();
    this.humNoiseSrc.buffer = this.brownNoiseBuffer;
    this.humNoiseSrc.loop = true;

    this.humNoiseFilter = ctx.createBiquadFilter();
    this.humNoiseFilter.type = 'lowpass';
    this.humNoiseFilter.frequency.setValueAtTime(130, now);
    this.humNoiseFilter.Q.value = 0.8;

    this.humNoiseGain = ctx.createGain();
    this.humNoiseGain.gain.setValueAtTime(0.0001, now);
    this.humNoiseGain.gain.linearRampToValueAtTime(0.08, now + 0.45);

    this.humNoiseSrc.connect(this.humNoiseFilter);
    this.humNoiseFilter.connect(this.humNoiseGain);
    this.humNoiseGain.connect(this.busInput);

    this.humOsc.start(now);
    this.humSubOsc.start(now);
    this.humNoiseSrc.start(now);
    this.humActive = true;
  }

  updateMechanicalHum(intensity, feverActive = false) {
    if (!this.humActive || !this.ctx || !this.humOsc) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.4, intensity));

    const baseFreq = 44 + clamped * 34 + (feverActive ? 8 : 0);
    const toneCutoff = 135 + clamped * 195 + (feverActive ? 60 : 0);
    const noiseCutoff = 110 + clamped * 150;
    const toneGain = 0.08 + clamped * 0.075;
    const rumbleGain = 0.06 + clamped * 0.065;

    this.humOsc.frequency.setTargetAtTime(baseFreq, now, 0.09);
    this.humSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.09);
    this.humFilter.frequency.setTargetAtTime(toneCutoff, now, 0.09);
    this.humGain.gain.setTargetAtTime(toneGain, now, 0.09);

    this.humNoiseFilter.frequency.setTargetAtTime(noiseCutoff, now, 0.09);
    this.humNoiseGain.gain.setTargetAtTime(rumbleGain, now, 0.09);
  }

  stopMechanicalHum() {
    if (!this.humActive || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      this.humGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.humNoiseGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.humOsc.stop(now + 0.3);
      this.humSubOsc.stop(now + 0.3);
      this.humNoiseSrc.stop(now + 0.3);
    } catch {
      // Ignore already stopped sources.
    }
    this.humOsc = null;
    this.humSubOsc = null;
    this.humFilter = null;
    this.humNoiseSrc = null;
    this.humNoiseFilter = null;
    this.humNoiseGain = null;
    this.humGain = null;
    this.humActive = false;
  }

  // Warm brassy countdown pulse (detuned sine + triangle, smooth attack/release)
  playCountdownBeep(step) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();

    const now = ctx.currentTime;
    const baseFreq = step === 1 ? 329.63 : step === 2 ? 293.66 : 261.63;
    this._playWarmBrassNote(baseFreq, now, 0.28, 0.16);
    this._playWarmBrassNote(baseFreq * 1.5, now, 0.26, 0.07);
  }

  // Warm brassy chord swell on ride start
  playStartHorn() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();

    const now = ctx.currentTime;
    const chord = [174.61, 220.0, 261.63, 349.23]; // F3 major warm horn swell
    chord.forEach((freq, idx) => {
      this._playWarmBrassNote(freq, now + idx * 0.015, 0.68, 0.13, 0.08);
    });
  }

  _playWarmBrassNote(freq, startTime, duration, peakGain, attack = 0.03) {
    const ctx = this.ctx;
    if (!ctx) return;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'triangle';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(freq, startTime);
    oscB.frequency.setValueAtTime(freq * 1.004, startTime); // Gentle warm detune

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 2.2, startTime);
    filter.frequency.linearRampToValueAtTime(Math.min(1550, freq * 3.8), startTime + attack + 0.08);
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.busInput);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + duration + 0.03);
    oscB.stop(startTime + duration + 0.03);
  }

  // Telegraphs: hydraulic air hiss + padded pitch-dropping thumps (zero shrill beeps)
  playTelegraph(attackType) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();

    const now = ctx.currentTime;
    if (attackType === 'whip') {
      // Hydraulic air hiss + rising low triangle pressure swell
      this._playFilteredNoise(this.pinkNoiseBuffer, now, 0.34, 620, 1180, 1.5, 0.18);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(245, now + 0.32);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      osc.connect(gain);
      gain.connect(this.busInput);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (attackType === 'piston') {
      // Double hydraulic snort: two short padded thumps + pneumatic air bursts
      for (let i = 0; i < 2; i += 1) {
        const t = now + i * 0.16;
        this._playPunchyThump(t, 118, 46, 0.14, 0.24);
        this._playFilteredNoise(this.pinkNoiseBuffer, t + 0.01, 0.13, 520, 360, 1.4, 0.14);
      }
    } else {
      // Corkscrew: smooth warm undulating low-mid whoosh
      const carrier = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(175, now);
      carrier.frequency.exponentialRampToValueAtTime(295, now + 0.38);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(9, now);
      lfoGain.gain.setValueAtTime(24, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      lfo.connect(lfoGain);
      lfoGain.connect(carrier.frequency);
      carrier.connect(gain);
      gain.connect(this.busInput);

      carrier.start(now);
      lfo.start(now);
      carrier.stop(now + 0.44);
      lfo.stop(now + 0.44);

      this._playFilteredNoise(this.pinkNoiseBuffer, now, 0.38, 460, 880, 1.8, 0.15);
    }
  }

  // Punchy buck kick: short pitch-dropping sine/triangle thump + padded noise burst
  playKickThump() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playPunchyThump(now, 128, 38, 0.17, 0.34);
    this._playFilteredNoise(this.brownNoiseBuffer, now, 0.13, 340, 150, 0.9, 0.16);
  }

  _playPunchyThump(startTime, startHz, endHz, duration, peakGain) {
    const ctx = this.ctx;
    if (!ctx) return;

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(startHz, startTime);
    sine.frequency.exponentialRampToValueAtTime(endHz, startTime + duration);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(startHz * 0.72, startTime);
    body.frequency.exponentialRampToValueAtTime(endHz * 0.85, startTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.02);

    sine.connect(gain);
    body.connect(gain);
    gain.connect(this.busInput);

    sine.start(startTime);
    body.start(startTime);
    sine.stop(startTime + duration + 0.04);
    body.stop(startTime + duration + 0.04);
  }

  // Soft leather/rope tactile grab cue
  playRopeGrab(grabbed = true) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;
    this._playPunchyThump(now, grabbed ? 210 : 155, grabbed ? 130 : 88, 0.075, 0.15);
  }

  // Soft marimba-style bell (sine + gentle 2x overtone, fast exponential decay) pitching up with combo
  playTokenChime(tokenType = 'horseshoe', comboCount = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();

    const now = ctx.currentTime;
    const comboScale = 1 + Math.min(Math.max(0, comboCount), 10) * 0.042;
    const baseNotes =
      tokenType === 'chalk'
        ? [392.0, 493.88, 587.33] // G4 major
        : tokenType === 'double_time'
          ? [329.63, 415.3, 493.88] // E4 major
          : [440.0, 554.37, 659.25]; // A4 major

    baseNotes.forEach((rawFreq, idx) => {
      const freq = Math.min(1150, rawFreq * comboScale);
      this._playMarimbaNote(freq, now + idx * 0.055, 0.26, 0.18);
    });
  }

  _playMarimbaNote(freq, startTime, duration, peakGain) {
    const ctx = this.ctx;
    if (!ctx) return;

    const fund = ctx.createOscillator();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, startTime);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, startTime);

    const fundGain = ctx.createGain();
    fundGain.gain.setValueAtTime(0.0001, startTime);
    fundGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.007);
    fundGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.0001, startTime);
    overGain.gain.linearRampToValueAtTime(peakGain * 0.2, startTime + 0.005);
    overGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45);

    fund.connect(fundGain);
    overtone.connect(overGain);
    fundGain.connect(this.busInput);
    overGain.connect(this.busInput);

    fund.start(startTime);
    overtone.start(startTime);
    fund.stop(startTime + duration + 0.02);
    overtone.stop(startTime + duration + 0.02);
  }

  // Fever Mode: warm bass swell + pleasant major triad arpeggio + crowd cheer
  playFeverStart() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;

    // Warm sub-bass swell
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(65.41, now); // C2
    bass.frequency.exponentialRampToValueAtTime(130.81, now + 0.48); // C3

    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(220, now);
    bassFilter.frequency.linearRampToValueAtTime(520, now + 0.48);

    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.linearRampToValueAtTime(0.24, now + 0.16);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    bass.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(this.busInput);
    bass.start(now);
    bass.stop(now + 0.82);

    // Pleasant warm major triad arpeggio
    const arp = [261.63, 329.63, 392.0, 523.25, 659.25];
    arp.forEach((freq, i) => {
      this._playMarimbaNote(freq, now + 0.06 + i * 0.065, 0.42, 0.16);
    });

    this.playCheerBurst(0.95);
  }

  // 8-Second Buzzer / Stage Round Advance: pleasant major triad arpeggio
  playRoundAdvance(round) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;

    const transpose = 1 + Math.min(Math.max(0, round - 1), 4) * 0.055;
    const triad = [293.66, 369.99, 440.0, 587.33]; // D major warm triad
    triad.forEach((rawFreq, idx) => {
      const freq = Math.min(980, rawFreq * transpose);
      this._playWarmBrassNote(freq, now + idx * 0.075, 0.34, 0.14, 0.02);
    });

    this.playCheerBurst(Math.min(0.95, 0.45 + round * 0.14));
  }

  // Achievement unlock: short, pleasant warm major triad arpeggio
  playAchievementFanfare() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;

    const notes = [349.23, 440.0, 523.25, 698.46]; // F4 major triad
    notes.forEach((freq, idx) => {
      this._playMarimbaNote(freq, now + idx * 0.08, 0.42, 0.18);
    });
  }

  // Band-pass filtered pink noise crowd swell with soft amplitude modulation (no static hiss)
  playCheerBurst(level = 0.6) {
    const ctx = this._ensureContext();
    if (!ctx || !this.pinkNoiseBuffer) return;
    const now = ctx.currentTime;
    const duration = 0.8 + level * 0.55;

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(580 + level * 220, now);
    bp.frequency.linearRampToValueAtTime(860 + level * 260, now + duration * 0.45);
    bp.frequency.linearRampToValueAtTime(620, now + duration);
    bp.Q.value = 1.6;

    // Soft amplitude modulation (gentle 6 Hz organic crowd swell)
    const amGain = ctx.createGain();
    amGain.gain.setValueAtTime(0.82, now);
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(6.2, now);
    lfoDepth.gain.setValueAtTime(0.16, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(amGain.gain);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14 + level * 0.12, now + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(bp);
    bp.connect(amGain);
    amGain.connect(env);
    env.connect(this.busInput);

    src.start(now);
    lfo.start(now);
    src.stop(now + duration + 0.04);
    lfo.stop(now + duration + 0.04);
  }

  // Buck-off: deep muffled inflatable-mat thud + soft bounce + warm crowd "ooooh" swell
  playBuckOff() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;

    // 1. Deep muffled mat thud
    this._playPunchyThump(now, 108, 32, 0.28, 0.42);
    this._playFilteredNoise(this.brownNoiseBuffer, now, 0.24, 240, 95, 0.85, 0.24);

    // 2. Soft secondary inflatable mat bounce
    this._playPunchyThump(now + 0.17, 76, 40, 0.2, 0.2);

    // 3. Warm crowd "ooooh" descending band-pass pink noise swell with gentle formant undertone
    if (this.pinkNoiseBuffer) {
      const oohStart = now + 0.14;
      const dur = 0.95;
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(480, oohStart);
      bp.frequency.exponentialRampToValueAtTime(260, oohStart + dur);
      bp.Q.value = 3.2;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, oohStart);
      env.gain.linearRampToValueAtTime(0.24, oohStart + 0.16);
      env.gain.exponentialRampToValueAtTime(0.0001, oohStart + dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.busInput);
      src.start(oohStart);
      src.stop(oohStart + dur + 0.04);
    }

    // Subtle warm sine vocal undertone
    const vocal = ctx.createOscillator();
    const vocalGain = ctx.createGain();
    vocal.type = 'sine';
    vocal.frequency.setValueAtTime(205, now + 0.16);
    vocal.frequency.exponentialRampToValueAtTime(132, now + 0.95);

    vocalGain.gain.setValueAtTime(0.0001, now + 0.16);
    vocalGain.gain.linearRampToValueAtTime(0.11, now + 0.3);
    vocalGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.98);

    vocal.connect(vocalGain);
    vocalGain.connect(this.busInput);
    vocal.start(now + 0.16);
    vocal.stop(now + 1.0);
  }

  playSlipWarning() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;
    // Urgent low double warning rumble + pneumatic tension swell
    this._playPunchyThump(now, 112, 42, 0.16, 0.32);
    this._playPunchyThump(now + 0.16, 98, 36, 0.18, 0.34);
    this._playFilteredNoise(this.brownNoiseBuffer, now, 0.42, 260, 140, 1.1, 0.22);
  }

  playClutchSave() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;
    // Crisp uplifting clutch recovery chord
    [392.0, 493.88, 587.33, 783.99].forEach((freq, idx) => {
      this._playMarimbaNote(freq, now + idx * 0.045, 0.3, 0.2);
    });
  }

  playThunderSwell() {
    const ctx = this._ensureContext();
    if (!ctx || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    const dur = 1.9;
    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(190, now);
    lp.frequency.exponentialRampToValueAtTime(68, now + dur);
    lp.Q.value = 1.1;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.24);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(lp);
    lp.connect(env);
    env.connect(this.busInput);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  playButtonHover() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._playMarimbaNote(440, ctx.currentTime, 0.06, 0.06);
  }

  playButtonClick() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.unlock();
    const now = ctx.currentTime;
    this._playMarimbaNote(523.25, now, 0.09, 0.14);
  }

  _playFilteredNoise(buffer, startTime, duration, startHz, endHz, q, peakGain) {
    if (!this.ctx || !buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startHz, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), startTime + duration);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.035, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.busInput);

    src.start(startTime);
    src.stop(startTime + duration + 0.03);
  }
}
