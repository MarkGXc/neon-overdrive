/**
 * SynthAudio v2.0 — 4 distinct rotating Cyberpunk Synthwave BGM tracks,
 * Boss Phase 1/2 overdrive dynamics, and punchy hit-confirm / crit / hazard SFX.
 */

export const BGM_TRACKS = [
  {
    id: 'neon_pulse',
    name: 'NEON PULSE // 霓虹脉动',
    bpm: 120,
    bassType: 'sawtooth',
    leadType: 'triangle',
    bass: [
      38, 38, 50, 38, 38, 38, 50, 38,
      34, 34, 46, 34, 36, 36, 48, 36,
      38, 38, 50, 38, 41, 41, 53, 41,
      36, 36, 48, 36, 33, 33, 45, 33
    ],
    arp: [62, 65, 69, 74, 72, 69, 65, 69, 62, 65, 69, 77, 74, 72, 69, 64]
  },
  {
    id: 'cyber_drift',
    name: 'CYBER DRIFT // 赛博漂移',
    bpm: 128,
    bassType: 'sawtooth',
    leadType: 'square',
    bass: [
      41, 41, 53, 41, 44, 41, 53, 41,
      39, 39, 51, 39, 41, 39, 51, 39,
      36, 36, 48, 36, 39, 36, 48, 36,
      37, 37, 49, 37, 39, 39, 51, 43
    ],
    arp: [65, 68, 72, 75, 72, 68, 63, 67, 70, 75, 72, 68, 65, 68, 72, 77]
  },
  {
    id: 'phantom_protocol',
    name: 'PHANTOM PROTOCOL // 幽灵协议',
    bpm: 114,
    bassType: 'square',
    leadType: 'sawtooth',
    bass: [
      33, 33, 45, 33, 33, 45, 36, 33,
      33, 33, 45, 33, 38, 36, 35, 33,
      36, 36, 48, 36, 36, 48, 39, 36,
      31, 31, 43, 31, 35, 35, 47, 35
    ],
    arp: [57, 60, 64, 69, 67, 64, 60, 64, 57, 64, 67, 72, 71, 67, 64, 59]
  },
  {
    id: 'hyperdrive',
    name: 'HYPERDRIVE // 超频疾驰',
    bpm: 134,
    bassType: 'sawtooth',
    leadType: 'triangle',
    bass: [
      40, 52, 40, 52, 43, 55, 40, 52,
      45, 57, 45, 57, 43, 55, 42, 54,
      36, 48, 36, 48, 38, 50, 38, 50,
      35, 47, 35, 47, 38, 47, 40, 47
    ],
    arp: [64, 67, 71, 76, 74, 71, 67, 71, 69, 72, 76, 79, 76, 74, 71, 66]
  }
];

export class SynthAudio {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;

    this.bgmEnabled = true;
    this.sfxEnabled = true;
    this.bgmVolume = 0.52;
    this.sfxVolume = 0.78;

    this.unlocked = false;
    this.bgmRunning = false;
    this.bgmMode = 'menu'; // 'menu' | 'combat'
    this.bossMode = 0; // 0 = normal, 1 = boss phase 1, 2 = boss phase 2 overdrive
    this.trackIndex = Math.floor(Math.random() * BGM_TRACKS.length);
    this.step = 0;
    this._bgmTimer = null;
    this._lastSfxTime = {};
    this._xpCombo = 0;
    this._xpResetTime = 0;

    const wake = () => this.unlock();
    window.addEventListener('pointerdown', wake, { capture: true, passive: true });
    window.addEventListener('touchstart', wake, { capture: true, passive: true });
    window.addEventListener('keydown', wake, { capture: true, passive: true });
    window.addEventListener('click', wake, { capture: true, passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.ctx.suspend().catch(() => {});
      } else if (this.unlocked) {
        this.ctx.resume().catch(() => {});
      }
    });
  }

  getCurrentTrack() {
    return BGM_TRACKS[this.trackIndex % BGM_TRACKS.length];
  }

  nextTrack() {
    this.trackIndex = (this.trackIndex + 1) % BGM_TRACKS.length;
    this.step = 0;
    return this.getCurrentTrack();
  }

  applySettings(settings) {
    if (!settings) return;
    this.bgmEnabled = settings.bgmEnabled !== false;
    this.sfxEnabled = settings.sfxEnabled !== false;
    this.bgmVolume = settings.bgmVolume ?? 0.52;
    this.sfxVolume = settings.sfxVolume ?? 0.78;
    this._syncGains();
  }

  _syncGains() {
    if (!this.ctx || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const bgmTarget = this.bgmEnabled ? Math.max(0.0001, this.bgmVolume) : 0;
    const sfxTarget = this.sfxEnabled ? Math.max(0.0001, this.sfxVolume) : 0;
    try {
      this.bgmGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(bgmTarget, now);
      this.sfxGain.gain.setValueAtTime(sfxTarget, now);
    } catch (_) {
      this.bgmGain.gain.value = bgmTarget;
      this.sfxGain.gain.value = sfxTarget;
    }
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.compressor.attack.value = 0.003;
        this.compressor.release.value = 0.12;
        this.compressor.connect(this.ctx.destination);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 1.0;
        this.masterGain.connect(this.compressor);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.bgmEnabled ? this.bgmVolume : 0;
        this.bgmGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
        this.sfxGain.connect(this.masterGain);

        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  setBossMode(level) {
    // Accepts false/true or 0/1/2
    if (level === true) this.bossMode = 1;
    else if (!level) this.bossMode = 0;
    else this.bossMode = level;
  }

  startMenuBgm() {
    if (this.bgmRunning && this.bgmMode === 'menu') return;
    this.stopBgm();
    this.bgmMode = 'menu';
    this.bossMode = 0;
    this.bgmRunning = true;
    this.step = 0;

    const tick = () => {
      if (!this.bgmRunning || this.bgmMode !== 'menu') return;
      if (this.bgmEnabled && this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        if (this.ctx.state === 'running') {
          this._playMenuBgmStep(this.step);
          this.step = (this.step + 1) % 32;
        }
      }
      // Dreamy 86 BPM 8th-note groove (~349ms per step)
      const eighthMs = (60 / 86 / 2) * 1000;
      this._bgmTimer = setTimeout(tick, eighthMs);
    };
    tick();
  }

  startBgm(rotateTrack = true) {
    if (rotateTrack) {
      this.trackIndex = (this.trackIndex + 1) % BGM_TRACKS.length;
    }
    if (this.bgmRunning && this.bgmMode === 'combat') return;
    this.stopBgm();
    this.bgmMode = 'combat';
    this.bgmRunning = true;
    this.step = 0;
    const tick = () => {
      if (!this.bgmRunning || this.bgmMode !== 'combat') return;
      const track = this.getCurrentTrack();
      if (this.bgmEnabled && this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        if (this.ctx.state === 'running') {
          this._playBgmStep(this.step, track);
          this.step = (this.step + 1) % 32;
        }
      }
      const bpm = this.bossMode === 2 ? 148 : (this.bossMode === 1 ? 138 : track.bpm);
      const sixteenthMs = (60 / bpm / 4) * 1000;
      this._bgmTimer = setTimeout(tick, sixteenthMs);
    };
    tick();
  }

  _playMenuBgmStep(step) {
    const now = this.ctx.currentTime + 0.008;
    const bar = Math.floor(step / 8); // 0..3

    // 1. Lush warm Synthwave Lounge Pad Chords (Cm9 -> AbMaj7 -> Fm9 -> G7sus4)
    if (step % 8 === 0) {
      const chords = [
        [48, 55, 58, 62, 63], // Cm9
        [44, 51, 55, 60, 63], // AbMaj7
        [41, 48, 51, 55, 60], // Fm9
        [43, 50, 53, 58, 62]  // G7sus4
      ];
      const notes = chords[bar % chords.length];
      const padFilter = this.ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(420, now);
      padFilter.frequency.linearRampToValueAtTime(1050, now + 1.2);
      padFilter.frequency.exponentialRampToValueAtTime(340, now + 2.75);
      padFilter.connect(this.bgmGain);

      for (const midi of notes) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(this._midiToFreq(midi), now);
        osc.detune.setValueAtTime((Math.random() - 0.5) * 10, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.085, now + 0.32);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
        osc.connect(gain);
        gain.connect(padFilter);
        osc.start(now);
        osc.stop(now + 2.85);
      }
    }

    // 2. Deep breathing sub-bass hum on beats 1 & 3
    if (step % 4 === 0) {
      const roots = [36, 32, 29, 31]; // C2, Ab1, F1, G1
      const sub = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(this._midiToFreq(roots[bar % roots.length]), now);
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.28, now + 0.08);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      sub.connect(sGain);
      sGain.connect(this.bgmGain);
      sub.start(now);
      sub.stop(now + 1.3);
    }

    // 3. Soft muffled cyber heartbeat pulse on bar downbeats
    if (step % 8 === 0 || step % 8 === 6) {
      const hb = this.ctx.createOscillator();
      const hbGain = this.ctx.createGain();
      hb.type = 'sine';
      hb.frequency.setValueAtTime(88, now);
      hb.frequency.exponentialRampToValueAtTime(34, now + 0.14);
      hbGain.gain.setValueAtTime(step % 8 === 0 ? 0.24 : 0.12, now);
      hbGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      hb.connect(hbGain);
      hbGain.connect(this.bgmGain);
      hb.start(now);
      hb.stop(now + 0.18);
    }

    // 4. Ethereal glassy neon chime motif with soft delayed echo
    const motif = [
      72, 0, 75, 0, 79, 0, 74, 0,
      75, 0, 79, 0, 84, 0, 79, 0,
      77, 0, 75, 0, 72, 0, 67, 0,
      74, 0, 72, 0, 71, 0, 67, 0
    ];
    const chimeMidi = motif[step % motif.length];
    if (chimeMidi > 0) {
      const playChime = (delay, vol) => {
        const t = now + delay;
        const cOsc = this.ctx.createOscillator();
        const cGain = this.ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(this._midiToFreq(chimeMidi), t);
        cGain.gain.setValueAtTime(0.001, t);
        cGain.gain.linearRampToValueAtTime(vol, t + 0.025);
        cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
        cOsc.connect(cGain);
        cGain.connect(this.bgmGain);
        cOsc.start(t);
        cOsc.stop(t + 0.88);
      };
      playChime(0, 0.14);
      playChime(0.26, 0.055); // Dreamy synth echo tail
    }
  }

  stopBgm() {
    this.bgmRunning = false;
    if (this._bgmTimer) {
      clearTimeout(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  _playBgmStep(step, track) {
    const now = this.ctx.currentTime + 0.005;

    const bossBass = [
      38, 38, 50, 39, 38, 38, 50, 41,
      39, 39, 51, 38, 36, 36, 48, 39,
      38, 38, 50, 45, 38, 38, 50, 44,
      39, 39, 51, 44, 38, 41, 39, 36
    ];
    const bassSeq = this.bossMode > 0 ? bossBass : track.bass;
    const note = bassSeq[step % bassSeq.length] + (this.bossMode === 2 ? 2 : 0);

    // 1. Driving synth bassline
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = this.bossMode > 0 ? 'sawtooth' : track.bassType;
    osc.frequency.setValueAtTime(this._midiToFreq(note), now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.bossMode === 2 ? 1500 : (this.bossMode === 1 ? 1200 : 880), now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.12);
    gain.gain.setValueAtTime(0.34, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(now);
    osc.stop(now + 0.15);

    // 2. Kick drum
    if (step % 4 === 0 || (this.bossMode === 2 && step % 8 === 6)) {
      const kOsc = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(155, now);
      kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.10);
      kGain.gain.setValueAtTime(0.52, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      kOsc.connect(kGain);
      kGain.connect(this.bgmGain);
      kOsc.start(now);
      kOsc.stop(now + 0.13);
    }

    // 3. Snare + Hi-Hat
    if (step % 8 === 4) {
      this._noiseBurst(now, 0.10, 1200, 0.23, this.bgmGain);
    } else if (step % 2 === 1) {
      this._noiseBurst(now, 0.032, 5400, 0.075, this.bgmGain);
    }

    // 4. Melodic Synth Lead / Arpeggio
    const bossArp = [62, 65, 69, 70, 74, 70, 69, 65, 63, 67, 70, 75, 74, 70, 67, 65];
    const arpSeq = this.bossMode > 0 ? bossArp : track.arp;
    if (step % 2 === 0 || (this.bossMode === 2 && step % 2 === 1)) {
      const idx = Math.floor(step / 2) % arpSeq.length;
      const arpNote = arpSeq[idx] + (this.bossMode === 2 && step % 2 === 1 ? 12 : 0);
      const aOsc = this.ctx.createOscillator();
      const aGain = this.ctx.createGain();
      aOsc.type = this.bossMode > 0 ? 'square' : track.leadType;
      aOsc.frequency.setValueAtTime(this._midiToFreq(arpNote), now);
      aGain.gain.setValueAtTime(this.bossMode > 0 ? 0.11 : 0.14, now);
      aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      aOsc.connect(aGain);
      aGain.connect(this.bgmGain);
      aOsc.start(now);
      aOsc.stop(now + 0.17);
    }

    // 5. Pad stab on bar starts (every 16 steps) for musical richness
    if (step % 16 === 0) {
      const root = bassSeq[step] + 24;
      for (const semi of [0, 3, 7]) {
        const pOsc = this.ctx.createOscillator();
        const pGain = this.ctx.createGain();
        pOsc.type = 'triangle';
        pOsc.frequency.setValueAtTime(this._midiToFreq(root + semi), now);
        pGain.gain.setValueAtTime(0.06, now);
        pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        pOsc.connect(pGain);
        pGain.connect(this.bgmGain);
        pOsc.start(now);
        pOsc.stop(now + 0.68);
      }
    }
  }

  _canPlay(key, minIntervalMs) {
    if (!this.sfxEnabled) return false;
    if (!this.ctx) this.unlock();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const now = performance.now();
    if (now - (this._lastSfxTime[key] || 0) < minIntervalMs) return false;
    this._lastSfxTime[key] = now;
    return true;
  }

  _tone(freqStart, freqEnd, duration, type = 'sine', vol = 0.35, delay = 0) {
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  _noiseBurst(startTime, duration, highpassFreq, vol, dest) {
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpassFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime);
    src.stop(startTime + duration + 0.015);
  }

  // Crunchy tactile hit-confirm SFX on enemy damage!
  playImpact(isCrit = false) {
    if (!this._canPlay(isCrit ? 'crit_hit' : 'hit_confirm', isCrit ? 55 : 48)) return;
    if (isCrit) {
      this._tone(1320, 480, 0.085, 'triangle', 0.32);
      this._tone(210, 78, 0.075, 'sawtooth', 0.34);
    } else {
      this._tone(260 + Math.random() * 60, 88, 0.055, 'triangle', 0.24);
      this._noiseBurst(this.ctx.currentTime, 0.032, 2600, 0.14, this.sfxGain);
    }
  }

  playPulse(isEvo = false) {
    if (!this._canPlay('pulse', isEvo ? 60 : 75)) return;
    this._tone(isEvo ? 1040 : 820, 210, 0.085, 'triangle', 0.25);
  }

  playLightning(isEvo = false) {
    if (!this._canPlay('lightning', 95)) return;
    this._tone(isEvo ? 1560 : 1240, 190, 0.16, 'sawtooth', 0.28);
    this._noiseBurst(this.ctx.currentTime, 0.11, 2200, 0.22, this.sfxGain);
  }

  playNova(isEvo = false) {
    if (!this._canPlay('nova', 160)) return;
    this._tone(isEvo ? 390 : 300, 56, 0.30, 'sine', 0.44);
    this._tone(580, 150, 0.20, 'triangle', 0.24);
  }

  playRailgun() {
    if (!this._canPlay('railgun', 140)) return;
    this._tone(980, 90, 0.28, 'sawtooth', 0.38);
    this._noiseBurst(this.ctx.currentTime, 0.16, 1200, 0.28, this.sfxGain);
  }

  playMissile() {
    if (!this._canPlay('missile', 110)) return;
    this._tone(340, 740, 0.14, 'triangle', 0.26);
  }

  playDash() {
    if (!this._canPlay('dash', 100)) return;
    this._tone(260, 940, 0.17, 'sine', 0.38);
    this._noiseBurst(this.ctx.currentTime, 0.13, 1600, 0.20, this.sfxGain);
  }

  playPortal() {
    if (!this._canPlay('portal', 150)) return;
    this._tone(320, 1280, 0.24, 'sine', 0.36);
    this._tone(640, 240, 0.26, 'triangle', 0.24, 0.04);
  }

  playHit() {
    if (!this._canPlay('hit', 120)) return;
    this._tone(180, 46, 0.22, 'sawtooth', 0.50);
  }

  playShieldBreak() {
    if (!this._canPlay('shield', 120)) return;
    this._tone(920, 320, 0.22, 'triangle', 0.42);
    this._tone(1360, 680, 0.18, 'sine', 0.32, 0.04);
  }

  playEnemyPop() {
    if (!this._canPlay('pop', 45)) return;
    this._tone(360 + Math.random() * 140, 95, 0.085, 'sawtooth', 0.24);
    this._noiseBurst(this.ctx.currentTime, 0.055, 1600, 0.16, this.sfxGain);
  }

  playCrateBreak() {
    if (!this._canPlay('crate', 90)) return;
    this._tone(520, 140, 0.14, 'square', 0.30);
    this._noiseBurst(this.ctx.currentTime, 0.12, 1100, 0.26, this.sfxGain);
  }

  playExplosion(big = false) {
    if (!this._canPlay('explosion', big ? 80 : 100)) return;
    this._tone(big ? 150 : 200, 32, big ? 0.58 : 0.30, 'sawtooth', big ? 0.56 : 0.40);
    this._noiseBurst(this.ctx.currentTime, big ? 0.45 : 0.22, 360, big ? 0.44 : 0.30, this.sfxGain);
  }

  playXpGem() {
    if (!this._canPlay('xp', 42)) return;
    const now = performance.now();
    if (now > this._xpResetTime) this._xpCombo = 0;
    else this._xpCombo = Math.min(12, this._xpCombo + 1);
    this._xpResetTime = now + 450;

    const pitch = 580 * Math.pow(1.06, this._xpCombo);
    this._tone(pitch, pitch * 1.2, 0.085, 'sine', 0.22);
  }

  playCoin() {
    if (!this._canPlay('coin', 55)) return;
    this._tone(988, 1318, 0.10, 'sine', 0.30);
    this._tone(1318, 1568, 0.14, 'triangle', 0.28, 0.055);
  }

  playLevelUp() {
    if (!this._canPlay('lvl', 120)) return;
    [523, 659, 784, 1046].forEach((f, idx) => {
      this._tone(f, f * 1.02, 0.24, 'triangle', 0.36, idx * 0.055);
    });
  }

  playEvolution() {
    if (!this._canPlay('evo', 180)) return;
    [440, 554, 659, 880, 1108, 1318].forEach((f, idx) => {
      this._tone(f, f * 1.04, 0.34, 'sawtooth', 0.30, idx * 0.06);
    });
  }

  playBossAlarm() {
    if (!this._canPlay('alarm', 200)) return;
    for (let i = 0; i < 3; i++) {
      this._tone(580, 380, 0.28, 'sawtooth', 0.40, i * 0.30);
    }
  }

  playUiClick() {
    if (!this._canPlay('ui', 35)) return;
    this._tone(680, 920, 0.06, 'triangle', 0.28);
  }
}
