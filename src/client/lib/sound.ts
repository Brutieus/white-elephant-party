class FestiveSoundEngine {
  private ctx: AudioContext | null = null;
  private bellBuffers: AudioBuffer[] = [];
  private bellLoading = false;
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
    if (this.ctx && !this.bellLoading && this.bellBuffers.length === 0) {
      this.preloadBellSamples();
    }
    return this.ctx;
  }

  public preloadBellSamples() {
    if (this.bellLoading || this.bellBuffers.length > 0 || typeof window === 'undefined') return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx && Ctx) {
      this.ctx = new Ctx();
    }
    const ctx = this.ctx;
    if (!ctx) return;
    this.bellLoading = true;
    const urls = ['/audio/sfx/christmas-bell-a.wav?v=2', '/audio/sfx/christmas-bell-b.wav?v=2'];
    Promise.all(
      urls.map((u) =>
        fetch(u)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('bell fetch'))))
          .then((ab) => ctx.decodeAudioData(ab))
      )
    )
      .then((decoded) => {
        this.bellBuffers = decoded;
      })
      .catch(() => {
        this.bellLoading = false;
      });
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.16,
    delay = 0
  ) {
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const safeDur = Math.max(0.025, duration);
      const now = ctx.currentTime + Math.max(0, delay);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + safeDur + 0.02);
    } catch {
      // Ignore mobile AudioContext interruption errors so gameplay never halts
    }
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

  binSortMatch() {
    // Crisp joyful 2-note chime when a present lands in its matching colored bin (+1)
    this.playTone(659.25, 0.08, 'triangle', 0.16, 0);
    this.playTone(987.77, 0.14, 'sine', 0.18, 0.045);
  }

  binSortWrong() {
    // Soft neutral wooden clunk when a colored present enters the wrong bin (0 pts)
    this.playTone(210, 0.09, 'triangle', 0.12, 0);
    this.playTone(175, 0.1, 'sine', 0.1, 0.03);
  }

  blackFlickOff() {
    // Satisfying quick whoosh-snap when flicking a black dud package off the conveyor!
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.13);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  blackBinPenalty() {
    // Harsh coal-thud penalty buzz when a black package falls into a chute (-1 pt)
    this.playTone(145, 0.22, 'sawtooth', 0.2, 0);
    this.playTone(108, 0.26, 'square', 0.15, 0.04);
  }

  christmasBellRing(ringNumber = 1) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    // Play pre-decoded physical-model stereo brass Christmas handbell + sleigh-bell WAV sample!
    if (this.bellBuffers.length > 0) {
      const buf = this.bellBuffers[(ringNumber - 1) % this.bellBuffers.length];
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      // Subtle natural hand-shake pitch sparkle (1.00 - 1.10)
      const rateSteps = [1.0, 1.03, 1.06, 1.02, 1.08, 1.04];
      src.playbackRate.value = rateSteps[(ringNumber - 1) % rateSteps.length];
      gain.gain.setValueAtTime(0.72, ctx.currentTime);
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
      return;
    }

    // Instant fallback only during initial millisecond before WAV decodes:
    // True English handbell 1.0x + 3.0x (12th) harmonics!
    const f0 = ringNumber % 2 === 0 ? 1174.66 : 1046.5;
    const now = ctx.currentTime;
    for (const [mult, vol, dur] of [
      [1.0, 0.16, 0.35],
      [3.0, 0.11, 0.22],
      [4.82, 0.05, 0.1],
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0 * mult, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  snowballThrow() {
    // Crisp winter air whoosh when launching a snowball
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(690, now + 0.085);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // Ignore mobile AudioContext state quirks
    }
  }

  snowballSplatMonster() {
    // Crunchy snow splat + bright +5 hit chime!
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const bufLen = Math.max(1, Math.floor(ctx.sampleRate * 0.11));
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.032));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.24, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);

      this.playTone(587.33, 0.08, 'triangle', 0.16, 0.01);
      this.playTone(880.0, 0.14, 'sine', 0.18, 0.05);
    } catch {
      // Ignore mobile AudioContext state quirks
    }
  }

  snowballHitFriendly() {
    // Soft snow thud + sympathetic descending 2-note "uh-oh!" (-2 pts)
    this.playTone(330, 0.11, 'triangle', 0.16, 0);
    this.playTone(220, 0.18, 'sawtooth', 0.13, 0.07);
  }

  boxLidsOpen() {
    // Magical upward festive shimmer as all 16 gift box lids lift off!
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, i) => this.playTone(n, 0.16, 'triangle', 0.13, i * 0.045));
  }

  boxLidsClose() {
    // Cozy cardboard/wood thud-settle when all 16 gift lids place back down
    this.playTone(240, 0.12, 'triangle', 0.16, 0);
    this.playTone(145, 0.16, 'sine', 0.2, 0.05);
  }

  stickerPlace() {
    // Tactile wooden token click-stick onto a closed gift lid
    this.playTone(540, 0.06, 'triangle', 0.14, 0);
    this.playTone(810, 0.08, 'sine', 0.13, 0.03);
  }

  slingshotTwang(power01 = 0.6) {
    // Tactile elastic rubber-band snap when releasing the North Pole slingshot!
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const f0 = 115 + power01 * 65;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 2.15, now + 0.055);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, now + 0.15);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Ignore mobile AudioContext quirks
    }
  }

  presentWhoosh(power01 = 0.6) {
    // Weighted air whoosh scaled by swipe strength when launching a present
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const fStart = 180 + power01 * 90;
      const fEnd = 420 + power01 * 260;
      osc.frequency.setValueAtTime(fStart, now);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + 0.14);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {
      // Ignore mobile AudioContext quirks
    }
  }

  chimneySink(streak = 1) {
    // Satisfying hollow chimney drop + escalating festive streak bell!
    const base = streak >= 5 ? 659.25 : streak >= 2 ? 587.33 : 523.25;
    this.playTone(210, 0.09, 'sine', 0.18, 0);
    this.playTone(base, 0.13, 'triangle', 0.18, 0.04);
    this.playTone(base * 1.5, 0.2, 'sine', 0.2, 0.09);
    if (streak >= 5) {
      this.playTone(base * 2.0, 0.26, 'triangle', 0.2, 0.14);
    }
  }

  rpsRevealOutcome(winningChoice: 'elf' | 'deer' | 'candy' | null) {
    if (!winningChoice) {
      // Tie / Clash snow bonk!
      this.playTone(260, 0.1, 'triangle', 0.18, 0);
      this.playTone(220, 0.14, 'sine', 0.16, 0.06);
      return;
    }
    if (winningChoice === 'elf') {
      // Joyful sleigh-rodeo upward fanfare (Elf rides Reindeer!)
      this.playTone(523.25, 0.09, 'triangle', 0.18, 0);
      this.playTone(659.25, 0.09, 'triangle', 0.18, 0.06);
      this.playTone(783.99, 0.18, 'sine', 0.2, 0.12);
    } else if (winningChoice === 'deer') {
      // Peppermint crunch + happy Reindeer bell chime!
      this.snowballSplatMonster();
      this.playTone(698.46, 0.16, 'triangle', 0.18, 0.08);
    } else {
      // Candy Cane sugar-crash comedic queasy wobble + victory bell!
      this.playTone(440, 0.09, 'sawtooth', 0.11, 0);
      this.playTone(370, 0.1, 'sawtooth', 0.11, 0.07);
      this.playTone(880, 0.18, 'triangle', 0.18, 0.14);
    }
  }

  slalomBellCollect(bellCount = 1) {
    // Sparkling golden sleigh-bell collect chime!
    this.christmasBellRing(bellCount);
    this.playTone(1046.5, 0.08, 'triangle', 0.14, 0.02);
    this.playTone(1318.5, 0.14, 'sine', 0.16, 0.06);
  }

  slalomObstacleHit() {
    // Crunchy snow-thump + low slowdown whoosh when clipping a tree or boulder!
    this.boxThud(1.25);
    this.playTone(155, 0.18, 'sawtooth', 0.14, 0.02);
  }

  reindeerStepTap(stepCount = 1) {
    // Crisp hoof-in-snow thud + subtle sleigh-bell jingle rising with momentum!
    const pitchLift = Math.min(180, (stepCount % 10) * 16);
    this.playTone(165, 0.055, 'sine', 0.15, 0);
    this.playTone(680 + pitchLift, 0.075, 'triangle', 0.14, 0.012);
    if (stepCount % 5 === 0) {
      this.playTone(1046.5, 0.1, 'sine', 0.13, 0.03);
    }
  }

  reindeerWrongStumble() {
    // Short snowy stumble thud + warning buzz (0.45s lock feedback)
    this.playTone(155, 0.14, 'sawtooth', 0.16, 0);
    this.playTone(112, 0.18, 'square', 0.12, 0.05);
  }

  reindeerOvertake() {
    // Excited upward sleigh-sprint whoosh + bell sparkle when passing another deer!
    this.playTone(523.25, 0.07, 'triangle', 0.15, 0);
    this.playTone(783.99, 0.1, 'triangle', 0.16, 0.045);
    this.playTone(1046.5, 0.14, 'sine', 0.16, 0.09);
  }

  startingGateOpen() {
    // Wooden starting gate latch clang + excited racing bell!
    this.playTone(195, 0.09, 'square', 0.14, 0);
    this.playTone(587.33, 0.11, 'triangle', 0.18, 0.04);
    this.playTone(880, 0.22, 'sine', 0.22, 0.09);
  }

  giftSwapWhoosh() {
    // Magical gift-flight arc whoosh + sparkling holiday landing bell!
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.36);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.15, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
      // Sparkling landing chimes
      this.playTone(783.99, 0.12, 'triangle', 0.13, 0.22);
      this.playTone(1046.5, 0.2, 'sine', 0.15, 0.29);
    } catch {
      // Ignore mobile AudioContext state quirks
    }
  }

  unwrapPop() {
    // Crisp wrapping-paper burst + celebratory golden chord pop for 3-2-1 UNWRAP!
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const bufLen = Math.max(1, Math.floor(ctx.sampleRate * 0.16));
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.045));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.28, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);

      // Cork pop + joyful major chord burst
      this.playTone(260, 0.08, 'sine', 0.22, 0);
      this.playTone(523.25, 0.28, 'triangle', 0.16, 0.04);
      this.playTone(659.25, 0.32, 'triangle', 0.16, 0.07);
      this.playTone(783.99, 0.36, 'triangle', 0.16, 0.1);
      this.playTone(1046.5, 0.48, 'sine', 0.18, 0.14);
    } catch {
      // Ignore mobile AudioContext state quirks
    }
  }

  bleacherCheer() {
    // Light, cheerful sparkle ping for Spectator Bleachers emotes (never overpowering!)
    const notes = [880, 1046.5, 1318.5];
    const pick = notes[Math.floor(Math.random() * notes.length)];
    this.playTone(pick, 0.09, 'sine', 0.09, 0);
    this.playTone(pick * 1.25, 0.13, 'triangle', 0.08, 0.045);
  }
}

export const sfx = new FestiveSoundEngine();
