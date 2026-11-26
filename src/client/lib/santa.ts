import { SANTA_CLIP_BASE_URL } from '../../shared/santaClips';

/**
 * Studio Static Santa Claus Voice Announcer for the Host TV Screen.
 * - Plays pre-recorded animated studio Santa MP3 clips from `/audio/santa/<id>.mp3`
 * - Automatically trims leading/trailing MP3 silence via Web Audio peak detection
 *   so stitched clips ("Player 4" + "wins the mini-game!") flow like one snappy sentence!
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

const AUDIO_CACHE_VERSION = 'v23';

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
  private activeSources: AudioBufferSourceNode[] = [];
  private activePlaybackToken = 0;
  private pendingUnlockClips: string[] | null = null;
  private statusListeners = new Set<(status: SantaVoiceStatus) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockHandler = () => {
        if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume().then(() => {
            if (this.pendingUnlockClips && this.enabled) {
              const clips = this.pendingUnlockClips;
              this.pendingUnlockClips = null;
              void this.playClips(clips);
            } else if (this.status.mode === 'autoplay-blocked') {
              this.setStatus({ mode: 'ready' });
            }
          });
        } else if (this.pendingUnlockClips && this.enabled) {
          const clips = this.pendingUnlockClips;
          this.pendingUnlockClips = null;
          void this.playClips(clips);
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
    return this.ctx;
  }

  private async loadClip(clipId: string): Promise<TrimmedClip | null> {
    const cached = this.bufferCache.get(clipId);
    if (cached) return cached;

    const ctx = this.getAudioContext();
    if (!ctx) return null;

    try {
      const res = await fetch(`${SANTA_CLIP_BASE_URL}/${encodeURIComponent(clipId)}.mp3?v=${AUDIO_CACHE_VERSION}`);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      const trimmed = computeTrimBounds(decoded);
      this.bufferCache.set(clipId, trimmed);
      return trimmed;
    } catch {
      return null;
    }
  }

  speak(id: number, text: string, mood: SantaMood = 'jolly', clips?: string[]) {
    if (!this.enabled || id === this.lastSpokenId) return;
    this.lastSpokenId = id;
    if (clips && clips.length > 0) {
      void this.playClips(clips);
    } else if (text.trim()) {
      void this.playClips(['lobby-welcome']);
    }
    void mood;
  }

  async playClips(clips: string[]) {
    if (!this.enabled || typeof window === 'undefined' || clips.length === 0) return;
    this.stop();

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
      this.pendingUnlockClips = [...clips];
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
    let startAt = ctx.currentTime + 0.02;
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
    this.pendingUnlockClips = null;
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
