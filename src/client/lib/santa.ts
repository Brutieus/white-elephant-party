import { SANTA_CLIP_BASE_URL, SANTA_CLIP_FALLBACKS } from '../../shared/santaClips';

/**
 * Studio Static Santa Claus Voice Announcer for the Host TV Screen.
 * - Plays pre-recorded studio Santa MP3 clips from `/audio/santa/<id>.mp3`
 * - Automatically trims leading/trailing MP3 silence via Web Audio peak detection
 *   so stitched clips ("Player 4" + "wins the showdown!") flow like one natural sentence.
 * - Triggers a soft 250ms sleigh-bell mic entrance shimmer on major dramatic/celebratory beats.
 * - Gracefully falls back when a newly added clip MP3 has not been rendered yet.
 */
type SantaMood = 'jolly' | 'dramatic' | 'urgent' | 'celebrate';

export interface SantaVoiceStatus {
  mode: 'ready' | 'speaking' | 'autoplay-blocked';
  detail?: string;
}

interface TrimmedClip {
  buffer: AudioBuffer;
  offsetSec: number;
  durationSec: number;
}

interface PlayClipsOptions {
  shimmer?: boolean;
}

const AUDIO_CACHE_VERSION = 'v24';
const SLEIGH_BELL_URL = '/audio/sfx/christmas-bell-a.wav?v=2';

/** Signature clips that earn a soft sleigh-bell mic entrance shimmer. */
const SHIMMER_TRIGGER_CLIPS = new Set<string>([
  'game-start-hohoho',
  'lobby-welcome',
  'round-shuffle',
  'round-middle',
  'round-finale',
  'big-reveal',
  'peek-bonus-intro',
  'peek-all-seen',
  'announce-multipod',
  'announce-bounty',
  'pods-results',
  'wins-game',
  'mic-back',
  'teams-locked',
]);

function computeTrimBounds(buffer: AudioBuffer): TrimmedClip {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const threshold = 0.012;

  let startSample = 0;
  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]) > threshold) {
      startSample = Math.max(0, i - Math.floor(sr * 0.015));
      break;
    }
  }

  let endSample = data.length;
  for (let i = data.length - 1; i > startSample; i--) {
    if (Math.abs(data[i]) > threshold) {
      endSample = Math.min(data.length, i + Math.floor(sr * 0.04));
      break;
    }
  }

  const offsetSec = startSample / sr;
  const durationSec = Math.max(0.08, (endSample - startSample) / sr);
  return { buffer, offsetSec, durationSec };
}

class SantaVoiceAnnouncer {
  public enabled = true;
  public status: SantaVoiceStatus = { mode: 'ready' };

  private lastSpokenId = -1;
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, TrimmedClip>();
  private missingClips = new Set<string>();
  private bellBuffer: AudioBuffer | null = null;
  private bellLoading = false;
  private activeSources: AudioBufferSourceNode[] = [];
  private activePlaybackToken = 0;
  private pendingUnlock: { clips: string[]; shimmer: boolean } | null = null;
  private statusListeners = new Set<(status: SantaVoiceStatus) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockHandler = () => {
        if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume().then(() => {
            if (this.pendingUnlock && this.enabled) {
              const { clips, shimmer } = this.pendingUnlock;
              this.pendingUnlock = null;
              void this.playClips(clips, { shimmer });
            } else if (this.status.mode === 'autoplay-blocked') {
              this.setStatus({ mode: 'ready' });
            }
          });
        } else if (this.pendingUnlock && this.enabled) {
          const { clips, shimmer } = this.pendingUnlock;
          this.pendingUnlock = null;
          void this.playClips(clips, { shimmer });
        }
      };
      window.addEventListener('pointerdown', unlockHandler);
      window.addEventListener('keydown', unlockHandler);
    }
  }

  private setStatus(next: SantaVoiceStatus) {
    this.status = next;
    this.statusListeners.forEach((fn) => fn(next));
  }

  onStatusChange(fn: (status: SantaVoiceStatus) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => this.statusListeners.delete(fn);
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && !this.bellBuffer && !this.bellLoading) {
      this.preloadSleighBell(this.ctx);
    }
    return this.ctx;
  }

  private preloadSleighBell(ctx: AudioContext) {
    this.bellLoading = true;
    void fetch(SLEIGH_BELL_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? ctx.decodeAudioData(arr.slice(0)) : null))
      .then((decoded) => {
        if (decoded) this.bellBuffer = decoded;
      })
      .catch(() => {
        // Fallback synthesized shimmer will be used cleanly
      })
      .finally(() => {
        this.bellLoading = false;
      });
  }

  /**
   * Subtle 250ms sleigh-bell entrance shimmer (~18% gain, high-passed above 1.4kHz)
   * so Santa's warm baritone blooms cleanly right behind the festive sparkle.
   */
  private playSleighBellShimmer(ctx: AudioContext, startAt: number) {
    try {
      if (this.bellBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.bellBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1400, startAt);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(0.18, startAt + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.26);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        const dur = Math.min(0.28, this.bellBuffer.duration);
        src.start(startAt, 0, dur);
        return;
      }

      // Soft synthesized sparkle triad fallback (E6 - G#6 - B6) if WAV not yet decoded
      const notes = [1318.51, 1661.22, 1975.53];
      notes.forEach((freq, idx) => {
        const t0 = startAt + idx * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.055, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.19);
      });
    } catch {
      // Never allow decorative shimmer errors to block Santa speech
    }
  }

  private async fetchAndDecode(clipId: string, ctx: AudioContext): Promise<TrimmedClip | null> {
    const cached = this.bufferCache.get(clipId);
    if (cached) return cached;
    if (this.missingClips.has(clipId)) return null;

    try {
      const res = await fetch(`${SANTA_CLIP_BASE_URL}/${encodeURIComponent(clipId)}.mp3?v=${AUDIO_CACHE_VERSION}`);
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || contentType.includes('text/html')) {
        this.missingClips.add(clipId);
        return null;
      }
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      const trimmed = computeTrimBounds(decoded);
      this.bufferCache.set(clipId, trimmed);
      return trimmed;
    } catch {
      this.missingClips.add(clipId);
      return null;
    }
  }

  private async loadClip(clipId: string): Promise<TrimmedClip | null> {
    const ctx = this.getAudioContext();
    if (!ctx) return null;

    const primary = await this.fetchAndDecode(clipId, ctx);
    if (primary) return primary;

    // Graceful fallback if a newly added v24 clip has not been batch-rendered yet
    const fallbackId = SANTA_CLIP_FALLBACKS[clipId];
    if (fallbackId && fallbackId !== clipId) {
      return this.fetchAndDecode(fallbackId, ctx);
    }
    return null;
  }

  private shouldTriggerShimmer(mood: SantaMood, clips: string[]): boolean {
    if (mood === 'celebrate' || mood === 'dramatic') return true;
    return clips.some((id) => SHIMMER_TRIGGER_CLIPS.has(id));
  }

  speak(id: number, text: string, mood: SantaMood = 'jolly', clips?: string[]) {
    if (!this.enabled || id === this.lastSpokenId) return;
    this.lastSpokenId = id;
    if (clips && clips.length > 0) {
      const shimmer = this.shouldTriggerShimmer(mood, clips);
      void this.playClips(clips, { shimmer });
    } else if (text.trim()) {
      void this.playClips(['lobby-welcome'], { shimmer: mood === 'celebrate' || mood === 'dramatic' });
    }
  }

  async playClips(clips: string[], options?: PlayClipsOptions) {
    if (!this.enabled || typeof window === 'undefined' || clips.length === 0) return;
    this.stop();

    const shimmer = options?.shimmer ?? clips.some((id) => SHIMMER_TRIGGER_CLIPS.has(id));
    const token = ++this.activePlaybackToken;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // handled below
      }
    }

    if (ctx.state === 'suspended') {
      this.pendingUnlock = { clips: [...clips], shimmer };
      this.setStatus({
        mode: 'autoplay-blocked',
        detail: 'Click anywhere or click Santa to unlock audio',
      });
      return;
    }

    const loaded = await Promise.all(clips.map((id) => this.loadClip(id)));
    if (token !== this.activePlaybackToken || !this.enabled) return;

    const readyClips = loaded.filter((b): b is TrimmedClip => b !== null);
    if (readyClips.length === 0) return;

    this.setStatus({ mode: 'speaking' });
    const now = ctx.currentTime + 0.02;
    let startAt = now;
    if (shimmer) {
      this.playSleighBellShimmer(ctx, now);
      // 110ms pre-roll lets the delicate sleigh-bell sparkle open the mic before Santa speaks
      startAt = now + 0.11;
    }

    const sources: AudioBufferSourceNode[] = [];

    readyClips.forEach((clip, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = clip.buffer;
      src.connect(ctx.destination);
      src.start(startAt, clip.offsetSec, clip.durationSec);
      sources.push(src);

      // Crisp 35ms natural word gap between stitched segments
      const gap = idx < readyClips.length - 1 ? 0.035 : 0;
      startAt += clip.durationSec + gap;
    });

    this.activeSources = sources;
    const lastSrc = sources[sources.length - 1];
    lastSrc.onended = () => {
      if (token === this.activePlaybackToken) {
        this.activeSources = [];
        this.setStatus({ mode: 'ready' });
      }
    };
  }

  stop() {
    this.activePlaybackToken++;
    this.pendingUnlock = null;
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // already stopped
      }
    }
    this.activeSources = [];
    if (this.status.mode === 'speaking') {
      this.setStatus({ mode: 'ready' });
    }
  }
}

export const santaVoice = new SantaVoiceAnnouncer();
