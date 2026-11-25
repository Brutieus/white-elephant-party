import { SANTA_CLIP_BASE_URL } from '../../shared/santaClips';

/**
 * Studio Static Santa Claus Voice Announcer for the Host TV Screen.
 * - Plays pre-recorded studio neural Santa MP3 clips from `/audio/santa/<id>.mp3`
 * - Seamlessly stitches Player 1–30 clips + action clips using Web Audio API (zero API keys, zero robot voice!)
 * - Caches decoded AudioBuffers in memory so every line plays instantaneously.
 */
type SantaMood = 'jolly' | 'dramatic' | 'urgent' | 'celebrate';

export interface SantaVoiceStatus {
  mode: 'ready' | 'speaking' | 'autoplay-blocked';
  detail?: string;
}

class SantaVoiceAnnouncer {
  public enabled = true;
  public status: SantaVoiceStatus = { mode: 'ready' };

  private lastSpokenId = -1;
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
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

  private async loadBuffer(clipId: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(clipId);
    if (cached) return cached;

    const ctx = this.getAudioContext();
    if (!ctx) return null;

    try {
      const res = await fetch(`${SANTA_CLIP_BASE_URL}/${encodeURIComponent(clipId)}.mp3`);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      this.bufferCache.set(clipId, decoded);
      return decoded;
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
      // Fallback clip if an older state message lacked clips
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

    // Try resuming AudioContext (browsers require a user click on fresh tabs)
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

    // Fetch & decode all clips in parallel so stitching has zero delay
    const loaded = await Promise.all(clips.map((id) => this.loadBuffer(id)));
    if (token !== this.activePlaybackToken || !this.enabled) return;

    const buffers = loaded.filter((b): b is AudioBuffer => b !== null);
    if (buffers.length === 0) return;

    // Schedule each clip seamlessly back-to-back with a tiny trim of trailing silence
    this.setStatus({ mode: 'speaking' });
    let startAt = ctx.currentTime + 0.03;
    const sources: AudioBufferSourceNode[] = [];

    buffers.forEach((buf, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(startAt);
      sources.push(src);

      // Trim ~70ms of trailing MP3 padding between stitched clips so "Player 4 + wins..." flows naturally
      const gapTrim = idx < buffers.length - 1 ? 0.08 : 0;
      startAt += Math.max(0.12, buf.duration - gapTrim);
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
