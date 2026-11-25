class FestiveSoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.16,
    delay = 0
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  jingleChime() {
    // Festive major triad arpeggio (C5 - E5 - G5 - C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 0.28, 'triangle', 0.14, i * 0.075));
  }

  countdownTick(urgent = false) {
    this.playTone(urgent ? 880 : 620, 0.09, 'sine', urgent ? 0.18 : 0.12);
  }

  bombTick() {
    this.playTone(980, 0.05, 'square', 0.11);
    this.playTone(440, 0.06, 'sawtooth', 0.08, 0.05);
  }

  bombExplode() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    // White-noise blast + low sub drop
    const bufferSize = ctx.sampleRate * 0.65;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.18));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.6);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.35, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.62);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    this.playTone(110, 0.5, 'sawtooth', 0.22);
  }

  fanfare() {
    // Celebratory victory fanfare
    const seq: [number, number, number][] = [
      [523.25, 0.14, 0],
      [659.25, 0.14, 0.11],
      [783.99, 0.14, 0.22],
      [1046.5, 0.45, 0.34],
      [783.99, 0.15, 0.55],
      [1046.5, 0.55, 0.7],
    ];
    seq.forEach(([f, d, delay]) => this.playTone(f, d, 'triangle', 0.17, delay));
  }

  buzzer() {
    this.playTone(155, 0.38, 'sawtooth', 0.2);
    this.playTone(135, 0.4, 'square', 0.12, 0.04);
  }

  pop() {
    this.playTone(720, 0.07, 'sine', 0.12);
  }

  diceRoll() {
    for (let i = 0; i < 6; i++) {
      this.playTone(300 + Math.random() * 550, 0.05, 'triangle', 0.12, i * 0.065);
    }
  }

  padlockClang() {
    this.playTone(220, 0.25, 'square', 0.14);
    this.playTone(540, 0.2, 'triangle', 0.13, 0.04);
  }

  countdownGo() {
    this.playTone(783.99, 0.12, 'triangle', 0.18, 0);
    this.playTone(1046.5, 0.28, 'triangle', 0.22, 0.07);
  }

  flagRaiseRed() {
    // Low tense drum-like pulse when Santa raises the Red flag
    this.playTone(196, 0.16, 'triangle', 0.18, 0);
    this.playTone(246.94, 0.22, 'sine', 0.14, 0.09);
  }

  flagSnapGreen() {
    // Crisp referee whistle/bell snap when Santa raises the Green flag!
    this.playTone(987.77, 0.1, 'sine', 0.22, 0);
    this.playTone(1318.51, 0.22, 'triangle', 0.24, 0.05);
    this.playTone(1567.98, 0.26, 'sine', 0.18, 0.09);
  }

  stopButtonHit() {
    // Tactile plunger thud + crisp high reaction chime
    this.playTone(180, 0.08, 'sine', 0.22, 0);
    this.playTone(880, 0.12, 'triangle', 0.18, 0.03);
    this.playTone(1318.5, 0.22, 'triangle', 0.2, 0.09);
  }

  clawRelease() {
    // Mechanical crane latch release click
    this.playTone(460, 0.045, 'square', 0.11, 0);
    this.playTone(310, 0.065, 'triangle', 0.14, 0.03);
  }

  boxThud(sizeFactor = 1) {
    // Heavy, solid wrapped gift landing on oak wood / cardboard (zero bounce feel)
    const base = Math.max(65, Math.min(140, 105 / sizeFactor));
    this.playTone(base, 0.14, 'sine', 0.24, 0);
    this.playTone(base * 1.65, 0.06, 'triangle', 0.11, 0.01);
  }

  boxFallOff() {
    // Descending whoosh when a box rolls off the edge of the table
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.28);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  finishLineHoldTick(progressPct: number) {
    // Shimmering crystalline chime rising in pitch over the 1.5s hold!
    const freq = 660 + Math.min(1, progressPct / 100) * 520;
    this.playTone(freq, 0.11, 'sine', 0.14, 0);
  }
}

export const sfx = new FestiveSoundEngine();
