import { FruitMeta, FruitType } from './types';

/**
 * Procedural Web Audio synthesizer with master compression, warm low-pass softening,
 * smooth gain envelopes (zero clicks/pops), and distinct harmonic tones per fruit.
 */
export class SynthAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted = false;
  private lastTurnTime = 0;

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.006, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);

        const softener = ctx.createBiquadFilter();
        softener.type = 'lowpass';
        softener.frequency.setValueAtTime(4800, ctx.currentTime);
        softener.Q.setValueAtTime(0.5, ctx.currentTime);

        const master = ctx.createGain();
        master.gain.setValueAtTime(this.muted ? 0 : 0.88, ctx.currentTime);

        compressor.connect(softener);
        softener.connect(master);
        master.connect(ctx.destination);

        this.ctx = ctx;
        this.compressor = compressor;
        this.masterGain = master;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.88, now, 0.025);
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    startTime: number,
    duration: number,
    peakGain: number,
    type: OscillatorType = 'sine',
    attack = 0.012,
  ): void {
    if (!this.ctx || !this.compressor) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration * 0.85);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playSoftBite(startTime: number, centerFreq: number, peakGain = 0.048): void {
    if (!this.ctx || !this.compressor) return;
    const dur = 0.075;
    const bufLen = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.sin((i / bufLen) * Math.PI) * Math.exp(-i / (bufLen * 0.38));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(1.1, startTime);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, startTime);
    nGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
    nGain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.compressor);
    noise.start(startTime);
    noise.stop(startTime + dur + 0.01);
  }

  public playTurn(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastTurnTime < 0.055) return;
    this.lastTurnTime = now;
    // Gentle soft velvet wood tap
    this.playTone(175, 118, now, 0.055, 0.022, 'sine', 0.008);
  }

  public playEat(streak: number, fruitType: FruitType | FruitMeta = 'apple'): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const type: FruitType = typeof fruitType === 'string' ? fruitType : fruitType.type;
    const pitchLift = Math.min(streak, 8) * 14;

    if (type === 'watermelon') {
      // Rare lush harmonic kalimba arpeggio
      this.playSoftBite(now, 1500, 0.055);
      const chord = [392, 493.88, 587.33, 783.99];
      chord.forEach((f, idx) => {
        this.playTone(f, f * 1.01, now + 0.015 + idx * 0.055, 0.42, 0.075 - idx * 0.006, 'sine', 0.016);
      });
      return;
    }

    if (type === 'pineapple') {
      // Bright warm ascending triad
      this.playSoftBite(now, 1650, 0.05);
      const base = 440 + pitchLift;
      this.playTone(base, base, now + 0.012, 0.22, 0.068, 'sine', 0.012);
      this.playTone(base * 1.25, base * 1.25, now + 0.06, 0.26, 0.062, 'sine', 0.014);
      this.playTone(base * 1.5, base * 1.5, now + 0.11, 0.34, 0.055, 'sine', 0.014);
      return;
    }

    if (type === 'apple') {
      // Crisp soft bite + warm pleasant fifth
      this.playSoftBite(now, 2100, 0.058);
      const base = 392 + pitchLift;
      this.playTone(base, base * 1.02, now + 0.012, 0.2, 0.065, 'sine', 0.012);
      this.playTone(base * 1.5, base * 1.5, now + 0.06, 0.28, 0.048, 'triangle', 0.014);
      return;
    }

    if (type === 'orange') {
      // Soft citrus double chime
      this.playSoftBite(now, 1450, 0.042);
      const base = 349.23 + pitchLift;
      this.playTone(base, base * 1.04, now + 0.01, 0.19, 0.06, 'sine', 0.012);
      this.playTone(base * 1.26, base * 1.26, now + 0.055, 0.24, 0.046, 'sine', 0.014);
      return;
    }

    // Banana: gentle light mellow wooden plink
    this.playSoftBite(now, 1200, 0.032);
    const base = 329.63 + pitchLift;
    this.playTone(base, base * 1.12, now + 0.01, 0.17, 0.055, 'sine', 0.012);
  }

  public playBonus(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      this.playTone(freq, freq, now + i * 0.055, 0.36, 0.065, 'sine', 0.016);
    });
  }

  public playCrash(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Warm muffled soft thump instead of harsh buzz
    this.playTone(150, 58, now, 0.34, 0.12, 'sine', 0.01);
    this.playTone(95, 42, now + 0.02, 0.38, 0.08, 'triangle', 0.016);
  }

  public playVictory(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((freq, i) => {
      this.playTone(freq, freq, now + i * 0.085, 0.56, 0.072, 'sine', 0.02);
    });
  }

  public playModeSwitch(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.playTone(340, 440, now, 0.09, 0.032, 'sine', 0.012);
  }
}
