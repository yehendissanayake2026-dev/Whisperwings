class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = this.ctx.sampleRate * 0.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.14,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, cutoffHz: number, gainVal = 0.12): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playSwordSwing(comboStep = 0): void {
    const base = 420 + comboStep * 90;
    this.playNoise(0.14, 1100 + comboStep * 240, 0.12);
    this.playTone(base, 140, 0.13, 'triangle', 0.09);
  }

  public playSpinAttack(): void {
    this.playNoise(0.32, 1600, 0.16);
    this.playTone(320, 740, 0.25, 'sawtooth', 0.08);
    this.playTone(640, 960, 0.28, 'sine', 0.09, 0.05);
  }

  public playEnemyHit(heavy = false): void {
    this.playTone(heavy ? 180 : 260, 65, heavy ? 0.18 : 0.12, 'square', heavy ? 0.16 : 0.11);
    this.playNoise(0.09, 700, 0.13);
  }

  public playPlayerHurt(): void {
    this.playTone(290, 95, 0.24, 'sawtooth', 0.16);
    this.playTone(210, 70, 0.26, 'triangle', 0.12, 0.04);
  }

  public playShieldBlock(parry = false): void {
    this.playTone(parry ? 1180 : 780, parry ? 1620 : 460, 0.18, 'triangle', 0.14);
    this.playTone(parry ? 1560 : 940, parry ? 2100 : 520, 0.14, 'sine', 0.1, 0.02);
  }

  public playDodge(): void {
    this.playNoise(0.11, 550, 0.09);
    this.playTone(240, 110, 0.1, 'sine', 0.07);
  }

  public playPotBreak(): void {
    this.playNoise(0.16, 1850, 0.15);
    this.playTone(540, 190, 0.11, 'triangle', 0.1);
  }

  public playGrassCut(): void {
    this.playNoise(0.08, 2300, 0.08);
  }

  public playRupee(): void {
    this.playTone(987.77, 987.77, 0.09, 'sine', 0.12, 0);
    this.playTone(1318.51, 1318.51, 0.18, 'sine', 0.13, 0.07);
  }

  public playHeart(): void {
    this.playTone(587.33, 587.33, 0.09, 'triangle', 0.11, 0);
    this.playTone(739.99, 739.99, 0.09, 'triangle', 0.11, 0.08);
    this.playTone(880, 880, 0.18, 'sine', 0.12, 0.16);
  }

  public playFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, idx === 3 ? 0.45 : 0.14, 'triangle', 0.14, idx * 0.11);
    });
  }

  public playCrystalSwitch(): void {
    this.playTone(659.25, 987.77, 0.22, 'sine', 0.14);
    this.playTone(1318.51, 1318.51, 0.3, 'triangle', 0.1, 0.08);
  }

  public playBossSlam(): void {
    this.playTone(135, 38, 0.42, 'sawtooth', 0.2);
    this.playNoise(0.35, 380, 0.18);
  }
}

export const soundEngine = new SoundEngine();
