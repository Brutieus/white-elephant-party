/**
 * Santa Voice Announcer for the Host TV Screen.
 * Primary: Live AI Santa Claus via Gemini 3.8 Flash TTS (`/api/santa-tts`) with Voice Design + client blob cache.
 * Fallback: Browser Web Speech API ONLY when GEMINI_API_KEY is not configured on the Worker.
 */
type SantaMood = 'jolly' | 'dramatic' | 'urgent' | 'celebrate';

export interface SantaVoiceStatus {
  mode: 'checking' | 'ai-live' | 'synthesizing' | 'autoplay-blocked' | 'ai-error' | 'no-key';
  detail?: string;
  model?: string;
}

class SantaVoiceAnnouncer {
  public enabled = true;
  public aiConfigured: boolean | null = null;
  public status: SantaVoiceStatus = { mode: 'checking' };

  private lastSpokenId = -1;
  private currentAudio: HTMLAudioElement | null = null;
  private activeAbort: AbortController | null = null;
  private pendingUnlockUrl: string | null = null;
  private audioCache = new Map<string, string>(); // key -> ObjectURL
  private cachedBrowserVoice: SpeechSynthesisVoice | null = null;
  private statusListeners = new Set<(status: SantaVoiceStatus) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      if ('speechSynthesis' in window) {
        this.loadBrowserVoice();
        window.speechSynthesis.onvoiceschanged = () => this.loadBrowserVoice();
      }
      const unlockHandler = () => {
        if (this.pendingUnlockUrl && this.enabled) {
          const url = this.pendingUnlockUrl;
          this.pendingUnlockUrl = null;
          this.playAudioUrl(url);
        }
      };
      window.addEventListener('pointerdown', unlockHandler);
      window.addEventListener('keydown', unlockHandler);
      void this.checkStatus();
    }
  }

  private setStatus(next: SantaVoiceStatus) {
    this.status = next;
    this.statusListeners.forEach((fn) => fn(next));
  }

  async checkStatus(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    try {
      const res = await fetch('/api/santa-status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { aiConfigured?: boolean; model?: string };
        this.aiConfigured = Boolean(data.aiConfigured);
        if (this.aiConfigured) {
          if (this.status.mode === 'checking' || this.status.mode === 'no-key') {
            this.setStatus({ mode: 'ai-live', model: data.model });
          }
        } else {
          this.setStatus({
            mode: 'no-key',
            detail: 'Add GEMINI_API_KEY under Cloudflare Worker → Settings → Variables & Secrets',
          });
        }
        return this.aiConfigured;
      }
    } catch {
      // ignore network error during startup
    }
    this.aiConfigured = false;
    this.setStatus({ mode: 'no-key', detail: 'Could not reach /api/santa-status' });
    return false;
  }

  onStatusChange(fn: (status: SantaVoiceStatus) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => this.statusListeners.delete(fn);
  }

  private loadBrowserVoice() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;
    const preferredNames = [
      'george',
      'arthur',
      'daniel',
      'david',
      'guy',
      'christopher',
      'mark',
      'google uk english male',
    ];
    for (const kw of preferredNames) {
      const found = voices.find(
        (v) => v.lang.toLowerCase().startsWith('en') && v.name.toLowerCase().includes(kw)
      );
      if (found) {
        this.cachedBrowserVoice = found;
        return;
      }
    }
    this.cachedBrowserVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en')) || voices[0];
  }

  speak(id: number, text: string, mood: SantaMood = 'jolly') {
    if (!this.enabled || id === this.lastSpokenId) return;
    this.lastSpokenId = id;
    void this.speakNow(text, mood);
  }

  async speakNow(text: string, mood: SantaMood = 'jolly') {
    if (!this.enabled || typeof window === 'undefined' || !text.trim()) return;
    this.stop();

    const cacheKey = `${mood}::${text.trim()}`;
    const cachedUrl = this.audioCache.get(cacheKey);
    if (cachedUrl) {
      this.playAudioUrl(cachedUrl);
      return;
    }

    // Ensure we know whether the Worker has GEMINI_API_KEY configured before deciding
    if (this.aiConfigured === null) {
      await this.checkStatus();
    }

    if (this.aiConfigured) {
      const controller = new AbortController();
      this.activeAbort = controller;
      this.setStatus({ mode: 'synthesizing', model: this.status.model });

      try {
        const res = await fetch('/api/santa-tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, mood }),
          signal: controller.signal,
        });

        if (res.ok) {
          const usedModel = res.headers.get('X-Santa-Model') || 'gemini-3.8-flash-tts';
          const blob = await res.blob();
          if (controller.signal.aborted) return;

          const url = URL.createObjectURL(blob);
          if (this.audioCache.size >= 35) {
            const oldestKey = this.audioCache.keys().next().value;
            if (oldestKey) {
              const oldUrl = this.audioCache.get(oldestKey);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
              this.audioCache.delete(oldestKey);
            }
          }
          this.audioCache.set(cacheKey, url);
          this.setStatus({ mode: 'ai-live', model: usedModel });
          this.playAudioUrl(url);
          return;
        }

        if (res.status === 503) {
          this.aiConfigured = false;
          this.setStatus({
            mode: 'no-key',
            detail: 'Add GEMINI_API_KEY as a Runtime Secret on Cloudflare Worker',
          });
          this.speakBrowserFallback(text, mood);
          return;
        }

        // Surface exact Gemini error instead of silently pretending AI voice is working!
        let errDetail = `HTTP ${res.status}`;
        try {
          const errJson = (await res.json()) as { status?: number; detail?: string; error?: string };
          errDetail = `${errJson.status || res.status}: ${errJson.detail || errJson.error || 'Gemini TTS error'}`;
        } catch {
          // ignore
        }
        console.error('[Santa AI TTS Error]', errDetail);
        this.setStatus({ mode: 'ai-error', detail: errDetail.slice(0, 140) });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg = (err as Error)?.message || 'Network error calling /api/santa-tts';
        console.error('[Santa AI TTS Network Error]', msg);
        this.setStatus({ mode: 'ai-error', detail: msg.slice(0, 140) });
        return;
      }
    }

    // Only use browser robot fallback when GEMINI_API_KEY is genuinely not configured yet
    this.speakBrowserFallback(text, mood);
  }

  private playAudioUrl(url: string) {
    try {
      const audio = new Audio(url);
      audio.volume = 1;
      this.currentAudio = audio;
      audio
        .play()
        .then(() => {
          if (this.status.mode === 'autoplay-blocked') {
            this.setStatus({ mode: 'ai-live', model: this.status.model });
          }
        })
        .catch((err: unknown) => {
          const name = (err as Error)?.name || '';
          if (name === 'NotAllowedError') {
            this.pendingUnlockUrl = url;
            this.setStatus({
              mode: 'autoplay-blocked',
              detail: 'Click anywhere or click Santa to unlock audio',
              model: this.status.model,
            });
          } else {
            console.error('[Santa Audio Playback Error]', err);
            this.setStatus({ mode: 'ai-error', detail: `Audio playback failed: ${name || 'unknown'}` });
          }
        });
    } catch (err) {
      console.error('[Santa Audio Error]', err);
    }
  }

  private speakBrowserFallback(text: string, mood: SantaMood) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      if (!this.cachedBrowserVoice) this.loadBrowserVoice();
      if (this.cachedBrowserVoice) utter.voice = this.cachedBrowserVoice;
      utter.pitch = mood === 'dramatic' ? 0.72 : 0.78;
      utter.rate = mood === 'urgent' ? 1.1 : 0.96;
      utter.volume = 1;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }

  stop() {
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    this.pendingUnlockUrl = null;
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}

export const santaVoice = new SantaVoiceAnnouncer();
