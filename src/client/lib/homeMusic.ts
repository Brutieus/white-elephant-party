/**
 * Persistent background holiday music engine for White Elephant Gift Mayhem
 * Home Screen (TV & Phone) and Host Lobby Screen.
 * - Full Apple iOS / iPhone Safari compatibility: routes HTMLAudioElement decks through Web Audio
 *   `GainNode`s (since iOS Safari makes `HTMLAudioElement.volume` read-only!) AND immediately
 *   pauses + mutes both elements when `setMuted(true)` is tapped so "Stop Music" silences iPhones in 0ms.
 * - Cycles seamlessly through 3 holiday tracks with smooth 2.6s crossfades and Santa speech ducking.
 */

const TRACKS = [
  '/audio/music/home-music-1.mp3',
  '/audio/music/home-music-2.mp3',
  '/audio/music/home-music-3.mp3',
];

const BASE_VOLUME = 0.34;
const DUCK_MULTIPLIER = 0.28;
const FADE_SEC = 2.6;

type Listener = () => void;

class HomeMusicEngine {
  private decks: [HTMLAudioElement | null, HTMLAudioElement | null] = [null, null];
  private audioCtx: AudioContext | null = null;
  private deckGains: [GainNode | null, GainNode | null] = [null, null];
  private webAudioConnected = false;
  private activeDeckIdx: 0 | 1 = 0;
  private trackIdx = 0;
  private desiredActive = false;
  private muted = false;
  private ducked = false;
  private currentMasterGain = 0;
  private crossfadeInProgress = false;
  private crossfadeProgress = 1;
  private rafId: number | null = null;
  private lastTickPerf = 0;
  private unlockBound = false;
  private listeners = new Set<Listener>();

  private ensureWebAudioGraph() {
    if (typeof window === 'undefined' || this.webAudioConnected) return;
    if (!this.decks[0] || !this.decks[1]) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = this.audioCtx || new Ctx();
      this.audioCtx = ctx;
      const g0 = ctx.createGain();
      const g1 = ctx.createGain();
      g0.gain.value = 0;
      g1.gain.value = 0;
      const s0 = ctx.createMediaElementSource(this.decks[0]);
      const s1 = ctx.createMediaElementSource(this.decks[1]);
      s0.connect(g0).connect(ctx.destination);
      s1.connect(g1).connect(ctx.destination);
      // Leave element.volume at 1 so Web Audio GainNode controls true amplitude on iOS & Desktop
      this.decks[0].volume = 1;
      this.decks[1].volume = 1;
      this.deckGains = [g0, g1];
      this.webAudioConnected = true;
    } catch {
      // Fallback to standard element.volume + element.muted/pause
    }
  }

  private applyDeckLevel(idx: 0 | 1, level: number) {
    const clamped = this.muted ? 0 : Math.max(0, Math.min(1, level));
    const gainNode = this.deckGains[idx];
    const deck = this.decks[idx];
    if (gainNode && this.audioCtx) {
      gainNode.gain.value = clamped;
    } else if (deck) {
      try {
        deck.volume = clamped;
      } catch {
        // iOS read-only volume safeguard
      }
    }
    if (deck) {
      deck.muted = this.muted;
    }
  }

  private ensureDecks() {
    if (typeof window === 'undefined') return;
    if (!this.decks[0]) {
      const a0 = new Audio();
      const a1 = new Audio();
      a0.preload = 'auto';
      a1.preload = 'auto';
      a0.setAttribute('playsinline', 'true');
      a1.setAttribute('playsinline', 'true');
      a0.src = TRACKS[0];
      a0.addEventListener('ended', () => {
        if (this.activeDeckIdx === 0 && this.desiredActive && !this.muted && !this.crossfadeInProgress) {
          this.beginNextTrackCrossfade();
        }
      });
      a1.addEventListener('ended', () => {
        if (this.activeDeckIdx === 1 && this.desiredActive && !this.muted && !this.crossfadeInProgress) {
          this.beginNextTrackCrossfade();
        }
      });
      this.decks = [a0, a1];
    }

    if (!this.unlockBound) {
      this.unlockBound = true;
      const onGesture = (ev: Event) => {
        // Never auto-start music when the tap itself is on the Stop/Play Music button!
        const target = ev.target as HTMLElement | null;
        if (target?.closest?.('[data-music-toggle="true"]')) return;
        if (this.desiredActive && !this.muted) {
          this.tryResumeCurrentDeck();
        }
      };
      window.addEventListener('pointerdown', onGesture, { passive: true });
      window.addEventListener('touchstart', onGesture, { passive: true });
      window.addEventListener('keydown', onGesture, { passive: true });
    }
  }

  private tryResumeCurrentDeck() {
    if (this.muted || !this.desiredActive) return;
    this.ensureDecks();
    this.ensureWebAudioGraph();
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    const deck = this.decks[this.activeDeckIdx];
    if (!deck) return;
    if (!deck.src) {
      deck.src = TRACKS[this.trackIdx % TRACKS.length];
    }
    deck.muted = false;
    if (deck.paused) {
      deck.play().catch(() => {});
    }
  }

  private beginNextTrackCrossfade() {
    if (this.muted) return;
    this.ensureDecks();
    this.ensureWebAudioGraph();
    const nextDeckIdx: 0 | 1 = this.activeDeckIdx === 0 ? 1 : 0;
    const nextTrackIdx = (this.trackIdx + 1) % TRACKS.length;
    const nextDeck = this.decks[nextDeckIdx];
    if (!nextDeck) return;

    this.trackIdx = nextTrackIdx;
    this.activeDeckIdx = nextDeckIdx;
    this.crossfadeInProgress = true;
    this.crossfadeProgress = 0;

    nextDeck.src = TRACKS[nextTrackIdx];
    nextDeck.currentTime = 0;
    nextDeck.muted = this.muted;
    this.applyDeckLevel(nextDeckIdx, 0);
    nextDeck.play().catch(() => {});
  }

  private ensureLoop() {
    if (typeof window === 'undefined') return;
    if (this.rafId !== null) return;
    this.lastTickPerf = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0.008, (now - this.lastTickPerf) / 1000));
      this.lastTickPerf = now;

      const activeIdx = this.activeDeckIdx;
      const outIdx: 0 | 1 = activeIdx === 0 ? 1 : 0;
      const activeDeck = this.decks[activeIdx];
      const outgoingDeck = this.decks[outIdx];

      if (
        this.desiredActive &&
        !this.muted &&
        !this.crossfadeInProgress &&
        activeDeck &&
        !activeDeck.paused &&
        Number.isFinite(activeDeck.duration) &&
        activeDeck.duration > FADE_SEC + 2 &&
        activeDeck.duration - activeDeck.currentTime <= FADE_SEC + 0.15
      ) {
        this.beginNextTrackCrossfade();
      }

      if (this.crossfadeInProgress) {
        this.crossfadeProgress = Math.min(1, this.crossfadeProgress + dt / FADE_SEC);
        if (this.crossfadeProgress >= 1) {
          this.crossfadeInProgress = false;
          if (outgoingDeck && !outgoingDeck.paused) {
            outgoingDeck.pause();
            this.applyDeckLevel(outIdx, 0);
          }
        }
      }

      const targetMaster =
        !this.desiredActive || this.muted
          ? 0
          : BASE_VOLUME * (this.ducked ? DUCK_MULTIPLIER : 1);
      const rate = this.desiredActive ? 1.35 : 2.1;
      if (this.currentMasterGain < targetMaster) {
        this.currentMasterGain = Math.min(
          targetMaster,
          this.currentMasterGain + dt * BASE_VOLUME * rate
        );
      } else if (this.currentMasterGain > targetMaster) {
        this.currentMasterGain = Math.max(
          targetMaster,
          this.currentMasterGain - dt * BASE_VOLUME * rate
        );
      }

      const fadeInCurve = this.crossfadeInProgress ? this.crossfadeProgress : 1;
      const fadeOutCurve = this.crossfadeInProgress ? 1 - this.crossfadeProgress : 0;

      this.applyDeckLevel(activeIdx, this.currentMasterGain * fadeInCurve);
      this.applyDeckLevel(outIdx, this.currentMasterGain * fadeOutCurve);

      if ((!this.desiredActive || this.muted) && this.currentMasterGain <= 0.001) {
        this.decks.forEach((d, idx) => {
          if (d && !d.paused) {
            d.pause();
          }
          this.applyDeckLevel(idx as 0 | 1, 0);
        });
        this.crossfadeInProgress = false;
        this.crossfadeProgress = 1;
        this.rafId = null;
        return;
      }

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  setActive(active: boolean) {
    this.ensureDecks();
    this.desiredActive = active;
    if (active) {
      if (!this.muted) {
        this.tryResumeCurrentDeck();
      }
      this.ensureLoop();
    } else if (this.rafId === null && this.currentMasterGain > 0) {
      this.ensureLoop();
    }
  }

  setDucked(ducked: boolean) {
    this.ducked = ducked;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.ensureDecks();
    if (muted) {
      // Immediate 0ms hard-mute & pause so Apple iPhones silence music right on tap!
      this.currentMasterGain = 0;
      this.crossfadeInProgress = false;
      this.crossfadeProgress = 1;
      this.decks.forEach((d, idx) => {
        if (d) {
          d.muted = true;
          if (!d.paused) d.pause();
        }
        this.applyDeckLevel(idx as 0 | 1, 0);
      });
    } else if (this.desiredActive) {
      this.currentMasterGain = BASE_VOLUME * 0.45;
      this.tryResumeCurrentDeck();
      this.ensureLoop();
    }
    this.emit();
  }

  toggleMute() {
    this.setMuted(!this.muted);
  }

  isMuted(): boolean {
    return this.muted;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }
}

export const homeMusic = new HomeMusicEngine();
