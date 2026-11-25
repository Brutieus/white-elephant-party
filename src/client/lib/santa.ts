/**
 * Santa Voice Announcer for the Host TV Screen.
 * Primary: Live AI Santa Claus via Gemini 3.8 Flash TTS (`/api/santa-tts`) with Voice Design + client blob cache.
 * Fallback: Browser Web Speech API ONLY when GEMINI_API_KEY is not configured yet.
 */
type SantaMood = 'jolly' | 'dramatic' | 'urgent' | 'celebrate';

class SantaVoiceAnnouncer {
  public enabled = true;
  public aiConfigured: boolean | null = null;
  private lastSpokenId = -1;
  private currentAudio: HTMLAudioElement | null = null;
  private activeAbort: AbortController | null = null;
  private audioCache = new Map<string, string>(); // key -> ObjectURL
  private cachedBrowserVoice: SpeechSynthesisVoice | null = null;
  private statusListeners = new Set<(configured: boolean) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      if ('speechSynthesis' in window) {
        this.loadBrowserVoice();
        window.speechSynthesis.onvoiceschanged = () => this.loadBrowserVoice();
      }
      this.checkStatus();
    }
  }

  async checkStatus(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    try {
      const res = await fetch('/api/santa-status');
      if (res.ok) {
        const data = (await res.json()) as { aiConfigured?: boolean };
        this.aiConfigured = Boolean(data.aiConfigured);
        this.statusListeners.forEach((fn) => fn(this.aiConfigured!));
        return this.aiConfigured;
      }
    } catch {
      // ignore
    }
    this.aiConfigured = false;
    return false;
  }

  onStatusChange(fn: (configured: boolean) => void): () => void {
    this.statusListeners.add(fn);
    if (this.aiConfigured !== null) fn(this.aiConfigured);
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

    // Try Live Gemini 3.8 Flash TTS AI Santa first!
    if (this.aiConfigured !== false) {
      const controller = new AbortController();
      this.activeAbort = controller;
      try {
        const res = await fetch('/api/santa-tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, mood }),
          signal: controller.signal,
        });

        if (res.ok) {
          this.aiConfigured = true;
          this.statusListeners.forEach((fn) => fn(true));
          const blob = await res.blob();
          if (controller.signal.aborted) return;
          const url = URL.createObjectURL(blob);
          // Keep cache bounded to 35 clips
          if (this.audioCache.size >= 35) {
            const oldestKey = this.audioCache.keys().next().value;
            if (oldestKey) {
              const oldUrl = this.audioCache.get(oldestKey);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
              this.audioCache.delete(oldestKey);
            }
          }
          this.audioCache.set(cacheKey, url);
          this.playAudioUrl(url);
          return;
        }

        if (res.status === 503) {
          this.aiConfigured = false;
          this.statusListeners.forEach((fn) => fn(false));
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    // Graceful fallback if GEMINI_API_KEY isn't configured yet
    this.speakBrowserFallback(text, mood);
  }

  private playAudioUrl(url: string) {
    try {
      const audio = new Audio(url);
      audio.volume = 1;
      this.currentAudio = audio;
      audio.play().catch(() => {
        // Autoplay policy may wait for first user gesture on page
      });
    } catch {
      // ignore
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
