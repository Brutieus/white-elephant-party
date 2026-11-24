/**
 * Santa Voice Announcer for the Host TV Screen
 * Uses the browser's Web Speech API tuned to a warm, jolly deep Santa voice.
 */
class SantaVoiceAnnouncer {
  public enabled = true;
  private lastSpokenId = -1;
  private cachedVoice: SpeechSynthesisVoice | null = null;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.loadVoice();
      window.speechSynthesis.onvoiceschanged = () => this.loadVoice();
    }
  }

  private loadVoice() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;
    // Prefer rich, warm English male voices (David, George, Daniel, Arthur, Guy, Mark, Google UK Male)
    const preferredNames = [
      'george',
      'arthur',
      'daniel',
      'david',
      'guy',
      'christopher',
      'mark',
      'google uk english male',
      'english united kingdom',
    ];
    for (const kw of preferredNames) {
      const found = voices.find(
        (v) => v.lang.toLowerCase().startsWith('en') && v.name.toLowerCase().includes(kw)
      );
      if (found) {
        this.cachedVoice = found;
        return;
      }
    }
    this.cachedVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en')) || voices[0];
  }

  speak(id: number, text: string, mood: 'jolly' | 'dramatic' | 'urgent' | 'celebrate' = 'jolly') {
    if (!this.enabled || id === this.lastSpokenId) return;
    this.lastSpokenId = id;
    this.speakNow(text, mood);
  }

  speakNow(text: string, mood: 'jolly' | 'dramatic' | 'urgent' | 'celebrate' = 'jolly') {
    if (!this.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      if (!this.cachedVoice) this.loadVoice();
      if (this.cachedVoice) utter.voice = this.cachedVoice;

      // Tune pitch & rate for jolly Santa warmth
      if (mood === 'urgent') {
        utter.pitch = 0.85;
        utter.rate = 1.12;
      } else if (mood === 'dramatic') {
        utter.pitch = 0.72;
        utter.rate = 0.94;
      } else if (mood === 'celebrate') {
        utter.pitch = 0.84;
        utter.rate = 1.03;
      } else {
        utter.pitch = 0.76;
        utter.rate = 0.98;
      }
      utter.volume = 1;
      window.speechSynthesis.speak(utter);
    } catch {
      // SpeechSynthesis may require prior user gesture in some browsers
    }
  }

  stop() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}

export const santaVoice = new SantaVoiceAnnouncer();
