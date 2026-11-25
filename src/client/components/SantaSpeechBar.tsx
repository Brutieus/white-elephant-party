import { motion, AnimatePresence } from 'framer-motion';
import { Timer, Volume2 } from 'lucide-react';
import type { ActivePeekState, ContinueGate, PauseState, SantaSpeech } from '../../shared/types';
import type { SantaVoiceStatus } from '../lib/santa';

interface SantaSpeechBarProps {
  speech: SantaSpeech | null;
  status: SantaVoiceStatus;
  onReplay: () => void;
  gate: ContinueGate | null;
  gatePct: number;
  gateSecsLeft: number;
  pausedBy: PauseState | null;
  activePeek?: ActivePeekState | null;
}

/**
 * Splits Santa's line into an expressive crimson lead-in ("Ho, ho, ho!" / "Cross-Fire!" / "Player 2!")
 * and a crisp warm-espresso body line, matching the holiday storybook speech bubble aesthetic.
 */
function splitSantaLine(raw: string): { headline: string; body: string } {
  const clean = raw.trim();
  if (!clean) {
    return {
      headline: 'Welcome!',
      body: 'Grab your phones, scan the screen, and take your seats in the circle!',
    };
  }
  // Match a short punchy opening exclamation or colon phrase (<= 34 chars)
  const match = clean.match(/^([^!?:—]{2,34}[!?])\s+(.+)$/);
  if (match) {
    return { headline: match[1], body: match[2] };
  }
  const colonMatch = clean.match(/^([^:]{2,28}:)\s+(.+)$/);
  if (colonMatch) {
    return { headline: colonMatch[1].replace(/:$/, '!'), body: colonMatch[2] };
  }
  return { headline: 'Santa Says!', body: clean };
}

function SparkleStar({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 1.5L14.3 9.7L22.5 12L14.3 14.3L12 22.5L9.7 14.3L1.5 12L9.7 9.7L12 1.5Z" />
    </svg>
  );
}

export function SantaSpeechBar({
  speech,
  status,
  onReplay,
  gate,
  gatePct,
  gateSecsLeft,
  pausedBy,
  activePeek,
}: SantaSpeechBarProps) {
  const fullText =
    speech?.text ||
    'Welcome to the White Elephant Party! Grab your phones, scan the screen, and take your seats in the circle!';
  const { headline, body } = splitSantaLine(fullText);
  const isSpeaking = status.mode === 'speaking';

  return (
    <footer className="relative h-[76px] shrink-0 overflow-visible flex items-end justify-between gap-3 pt-1">
      {/* Left: Pop-out 3D Welcoming Santa Cutout + Cream-Parchment Gold Speech Bubble */}
      <div className="relative flex items-end gap-0 min-w-0 flex-1 h-full">
        {/* Floating 3D Santa Cutout rising warmly above the bottom-left edge (0px shift to circle!) */}
        <motion.button
          type="button"
          onClick={onReplay}
          title="Click Santa to replay announcement"
          animate={
            isSpeaking
              ? { y: [0, -3, 0, -2, 0], rotate: [0, -1.5, 1.5, -1, 0] }
              : { y: [0, -2, 0], rotate: 0 }
          }
          transition={
            isSpeaking
              ? { duration: 0.75, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
          }
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.96 }}
          className="relative z-30 shrink-0 -ml-1 -mb-1 h-[118px] w-[118px] lg:h-[132px] lg:w-[132px] select-none focus:outline-none group"
        >
          {/* Warm holiday halo behind Santa */}
          <div className="pointer-events-none absolute inset-3 rounded-full bg-amber-300/20 blur-xl group-hover:bg-amber-300/30 transition" />
          <img
            src="/art/santa-host-cutout.png"
            alt="Santa Claus Host"
            className="relative h-full w-full object-contain object-bottom drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]"
          />
          {/* Twinkling 4-point golden stars around Santa */}
          <SparkleStar className="santa-sparkle pointer-events-none absolute top-2 right-1 h-4 w-4 text-amber-200 drop-shadow-[0_0_8px_rgba(253,224,71,0.9)]" />
          <SparkleStar
            className="santa-sparkle pointer-events-none absolute top-9 -right-1 h-3 w-3 text-amber-100 drop-shadow-[0_0_6px_rgba(253,224,71,0.85)]"
          />
        </motion.button>

        {/* Warm Cream-Parchment Gold-Rimmed Speech Bubble with Curved Tail */}
        <div className="relative z-20 flex-1 min-w-0 self-center ml-1.5 lg:ml-2">
          {/* Curved Comic Speech Tail pointing right at Santa */}
          <svg
            viewBox="0 0 28 24"
            className="pointer-events-none absolute -left-[20px] top-1/2 -translate-y-1/2 h-6 w-7 z-10 drop-shadow-[-2px_3px_3px_rgba(0,0,0,0.28)]"
            aria-hidden="true"
          >
            {/* Outer gold rim stroke + cream fill matching the bubble */}
            <path
              d="M 27 3 C 17 5, 9 8, 2 14 C 10 13, 18 15, 27 20 Z"
              fill="#fff7e6"
              stroke="#e5b858"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Seamless cover over the right edge where tail joins the bubble */}
            <rect x="24" y="4.5" width="4" height="14.5" fill="#fff7e6" />
          </svg>

          {/* Bubble Body */}
          <div className="santa-speech-bubble relative rounded-[1.6rem] px-4 lg:px-5 py-2 lg:py-2.5 flex items-center justify-between gap-3">
            {/* Sparkle accent on far right of bubble */}
            <SparkleStar className="santa-sparkle pointer-events-none absolute -top-2 -right-2 h-4 w-4 text-amber-200 drop-shadow-[0_0_8px_rgba(253,224,71,0.95)]" />

            <AnimatePresence mode="wait">
              <motion.div
                key={speech?.id ?? 'default'}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="min-w-0 flex-1"
              >
                <div className="flex items-baseline gap-2 flex-wrap leading-snug">
                  <span className="font-display text-base lg:text-lg font-extrabold text-[#8e1b1b] tracking-tight shrink-0">
                    {headline}
                  </span>
                  <span className="text-xs lg:text-sm font-bold text-[#2b1a12] line-clamp-2">
                    {body}
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Compact Live Audio Pill inside Bubble */}
            <button
              type="button"
              onClick={onReplay}
              title="Replay Santa Voice"
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider transition ${
                status.mode === 'autoplay-blocked'
                  ? 'bg-[#8e1b1b] text-amber-100 animate-pulse shadow-md'
                  : isSpeaking
                    ? 'bg-amber-500/25 border border-amber-600/40 text-[#7c2d12]'
                    : 'bg-[#8e1b1b]/10 hover:bg-[#8e1b1b]/20 text-[#7c1d1d]'
              }`}
            >
              <Volume2 className={`h-3.5 w-3.5 ${isSpeaking ? 'animate-bounce' : ''}`} />
              <span className="hidden sm:inline">
                {status.mode === 'autoplay-blocked'
                  ? 'Tap to Unlock'
                  : isSpeaking
                    ? 'Speaking'
                    : 'Replay'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Right: Seamless 2/3 Phone Continue / Next Round Countdown Pill (Fixed Slot!) */}
      {gate && (
        <div className="shrink-0 self-center flex items-center gap-3 rounded-2xl glass-card border-2 border-emerald-400/50 px-3.5 py-2 shadow-xl">
          <div className="text-right">
            <div className="text-[11px] font-extrabold text-emerald-200 leading-tight">
              {pausedBy
                ? `⏸ Paused by ${pausedBy.playerName}`
                : activePeek
                  ? `🧝 Sneak Peek: ${activePeek.playerName}`
                  : gate.durationSec <= 12
                    ? gate.prompt
                    : gate.totalHumans > 0
                      ? `${gate.readyPlayerIds.length}/${gate.neededCount} Phones Ready (⅔)`
                      : 'Auto-Advancing'}
            </div>
            <div className="h-1.5 w-28 rounded-full bg-white/15 overflow-hidden mt-1">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-300"
                style={{ width: `${gate.durationSec <= 12 ? 100 : Math.max(8, gatePct)}%` }}
              />
            </div>
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 border border-amber-300/50 px-2.5 py-1 text-xs font-extrabold text-amber-200 tabular-nums">
            <Timer className="h-3.5 w-3.5" /> {pausedBy || activePeek ? 'PAUSED' : `${gateSecsLeft}s`}
          </div>
        </div>
      )}
    </footer>
  );
}
