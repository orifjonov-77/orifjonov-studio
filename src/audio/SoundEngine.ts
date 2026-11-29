/**
 * Pure Web Audio API automotive sound synthesizer.
 * Zero external MP3 dependencies — instant response, works offline.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  // Engine nodes
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Tire screech nodes
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;

  // Rain/wind ambient
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;

  private initialized = false;
  private volume = 0.7;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private isPlayingDrive = false;
  private musicStep = 0;

  init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volume;
    this.masterGain.connect(ctx.destination);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 0.85;
    this.sfxGain.connect(this.masterGain);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? 0.22 : 0;
    this.musicGain.connect(this.masterGain);

    this.setupEngineNodes(ctx);
    this.setupNoiseNodes(ctx);
    this.initialized = true;
    this.startMenuMusicLoop();
  }

  private setupEngineNodes(ctx: AudioContext): void {
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 280;
    this.engineFilter.Q.value = 2.5;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 55;

    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 110;

    this.engineSub = ctx.createOscillator();
    this.engineSub.type = 'sine';
    this.engineSub.frequency.value = 27.5;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.45;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.65;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(this.engineFilter);
    this.engineSub.connect(subGain);
    subGain.connect(this.engineFilter);

    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain!);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSub.start();
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private setupNoiseNodes(ctx: AudioContext): void {
    const noiseBuffer = this.createNoiseBuffer(ctx, 2);

    // Tire screech
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noiseBuffer;
    screechSrc.loop = true;

    this.screechFilter = ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1150;
    this.screechFilter.Q.value = 5.5;

    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;

    screechSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.sfxGain!);
    screechSrc.start();

    // Wind & rain ambient
    const ambientSrc = ctx.createBufferSource();
    ambientSrc.buffer = noiseBuffer;
    ambientSrc.loop = true;

    this.ambientFilter = ctx.createBiquadFilter();
    this.ambientFilter.type = 'lowpass';
    this.ambientFilter.frequency.value = 420;

    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = 0;

    ambientSrc.connect(this.ambientFilter);
    this.ambientFilter.connect(this.ambientGain);
    this.ambientGain.connect(this.sfxGain!);
    ambientSrc.start();
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      const target = enabled ? (this.isPlayingDrive ? 0.08 : 0.22) : 0;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.2);
    }
  }

  setDrivingActive(active: boolean): void {
    this.isPlayingDrive = active;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
      this.ambientGain?.gain.setTargetAtTime(0, now, 0.15);
    }
    this.setMusicEnabled(this.musicEnabled);
  }

  updateDriveAudio(
    rpm: number,
    maxRpm: number,
    throttle: number,
    speedKmh: number,
    slipAmount: number,
    enginePitch: number,
    isRaining: boolean
  ): void {
    if (!this.ctx || !this.isPlayingDrive) return;
    const now = this.ctx.currentTime;
    const rpmNorm = Math.max(0.1, Math.min(1.1, rpm / maxRpm));

    // Engine frequency & timbre
    const baseHz = (32 + rpmNorm * 128) * enginePitch;
    this.engineOsc1?.frequency.setTargetAtTime(baseHz, now, 0.03);
    this.engineOsc2?.frequency.setTargetAtTime(baseHz * 2.01, now, 0.03);
    this.engineSub?.frequency.setTargetAtTime(baseHz * 0.5, now, 0.03);

    const filterHz = 180 + rpmNorm * 850 + throttle * 450;
    this.engineFilter?.frequency.setTargetAtTime(filterHz, now, 0.04);

    const engVol = 0.09 + throttle * 0.11 + rpmNorm * 0.06;
    this.engineGain?.gain.setTargetAtTime(engVol, now, 0.04);

    // Tire screech
    const screechAmt = Math.max(0, Math.min(1, slipAmount));
    this.screechGain?.gain.setTargetAtTime(screechAmt * 0.16, now, 0.03);
    this.screechFilter?.frequency.setTargetAtTime(950 + screechAmt * 550, now, 0.05);

    // Wind + rain
    const windAmt = Math.min(1, speedKmh / 220) * 0.08 + (isRaining ? 0.06 : 0.012);
    this.ambientGain?.gain.setTargetAtTime(windAmt, now, 0.1);
    this.ambientFilter?.frequency.setTargetAtTime(isRaining ? 900 : 350 + speedKmh * 2.5, now, 0.1);
  }

  playHorn(): void {
    this.init();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.value = 392; // G4
    oscB.frequency.value = 493.88; // B4
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain.gain.setValueAtTime(0.16, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.35);
    oscB.stop(now + 0.35);
  }

  playCollision(intensity = 0.6): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));

    // Low thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 * clamped + 45, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);

    gain.gain.setValueAtTime(0.32 * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playClick(): void {
    this.init();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playSuccess(): void {
    this.init();
    if (!this.ctx || !this.sfxGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = this.ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = now + idx * 0.08;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  private startMenuMusicLoop(): void {
    if (this.musicTimer !== null) return;
    // Smooth dark automotive synth arpeggio (D minor / Phrygian Uzbekistan flavor)
    const bassNotes = [73.42, 73.42, 87.31, 82.41, 65.41, 65.41, 82.41, 77.78];
    const arpNotes = [293.66, 349.23, 440.0, 466.16, 440.0, 349.23, 329.63, 293.66];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.musicEnabled || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const idx = this.musicStep % bassNotes.length;
      this.musicStep++;

      // Bass pulse
      const bOsc = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      const bFilter = this.ctx.createBiquadFilter();
      bOsc.type = 'sawtooth';
      bOsc.frequency.value = bassNotes[idx];
      bFilter.type = 'lowpass';
      bFilter.frequency.value = 260;
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.exponentialRampToValueAtTime(0.26, now + 0.03);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      bOsc.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(this.musicGain);
      bOsc.start(now);
      bOsc.stop(now + 0.45);

      // Subtle lead arp
      if (this.musicStep % 2 === 0) {
        const aOsc = this.ctx.createOscillator();
        const aGain = this.ctx.createGain();
        aOsc.type = 'sine';
        aOsc.frequency.value = arpNotes[idx];
        aGain.gain.setValueAtTime(0.001, now);
        aGain.gain.exponentialRampToValueAtTime(0.09, now + 0.04);
        aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        aOsc.connect(aGain);
        aGain.connect(this.musicGain);
        aOsc.start(now);
        aOsc.stop(now + 0.4);
      }
    }, 460);
  }
}
