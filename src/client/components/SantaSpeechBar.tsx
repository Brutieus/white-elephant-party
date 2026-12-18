import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Timer, Volume2 } from 'lucide-react';
import type { ContinueGate, PauseState, SantaSpeech } from '../../shared/types';
import type { SantaVoiceStatus } from '../lib/santa';
import { AutoFitText, MayhemGroovedPlaque } from './MayhemWoodUI';

interface SantaSpeechBarProps {
  speech: SantaSpeech | null;
  status: SantaVoiceStatus;
  onReplay: () => void;
  gate: ContinueGate | null;
  gatePct: number;
  gateSecsLeft: number;
  pausedBy: PauseState | null;
  handoffConfirmedCount?: number;
  handoffRequiredCount?: number;
}

function splitSantaLine(raw: string): { headline: string; body: string } {
  const clean = raw.trim();
  if (!clean) {
    return {
      headline: 'Ho, Ho, Ho!',
      body: 'Gather around the lodge hearth — your White Elephant party is underway!',
    };
  }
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

const MOOD_STYLES: Record<
  SantaSpeech['mood'],
  { halo: string; headline: string; star: string }
> = {
  jolly: {
    halo: 'bg-amber-300/35',
    headline: 'text-[#fde047]',
    star: 'text-amber-200',
  },
  dramatic: {
    halo: 'bg-orange-400/42',
    headline: 'text-[#fdba74]',
    star: 'text-orange-200',
  },
  urgent: {
    halo: 'bg-rose-500/48',
    headline: 'text-[#fda4af]',
    star: 'text-rose-200',
  },
  celebrate: {
    halo: 'bg-emerald-300/38',
    headline: 'text-[#86efac]',
    star: 'text-emerald-200',
  },
};

/**
 * Cohesive Sculpted 3D Snow-Capped Walnut Santa Broadcast Plaque (`/art/ui/game-kit/santa-broadcast-plaque.png`)
 * with pop-out animated 3D Santa medallion on the left and integrated brass swap/timer plaque on the right.
 */
export function SantaSpeechBar({
  speech,
  status,
  onReplay,
  gate,
  gatePct,
  gateSecsLeft,
  pausedBy,
  handoffConfirmedCount = 0,
  handoffRequiredCount = 0,
}: SantaSpeechBarProps) {
  const fullText =
    speech?.text ||
    'Gather around the lodge hearth — get ready for gifts, laughs, and holiday mayhem!';
  const { headline, body } = splitSantaLine(fullText);
  const isSpeaking = status.mode === 'speaking';
  const mood = speech?.mood || 'jolly';
  const moodStyle = MOOD_STYLES[mood] || MOOD_STYLES.jolly;

  const hasHandoffGate = handoffRequiredCount > 0;
  const handoffPct = hasHandoffGate
    ? Math.min(100, (handoffConfirmedCount / handoffRequiredCount) * 100)
    : gatePct;

  return (
    <footer className="relative z-30 shrink-0 overflow-visible flex items-end justify-center px-2 pb-1">
      <div className="relative w-full max-w-[1220px] flex items-end">
        {/* Left: Pop-Out 3D Santa Cutout Inside Golden Medallion Glow */}
        <motion.button
          type="button"
          onClick={onReplay}
          title="Click Santa to replay announcement"
          animate={
            isSpeaking
              ? { y: [0, -3.5, 0, -2, 0], rotate: [0, -1.8, 1.8, -1, 0] }
              : { y: [0, -2, 0], rotate: 0 }
          }
          transition={
            isSpeaking
              ? { duration: 0.72, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
          }
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.96 }}
          className="relative z-30 shrink-0 -mr-5 mb-0.5 h-[108px] w-[108px] lg:h-[122px] lg:w-[122px] select-none focus:outline-none cursor-pointer"
        >
          <div
            className={`pointer-events-none absolute inset-2 rounded-full blur-xl transition-colors duration-300 ${
              moodStyle.halo
            } ${mood === 'urgent' ? 'animate-pulse' : ''}`}
          />
          <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 h-16 w-16 rounded-full border-2 border-amber-300/75 bg-gradient-to-b from-red-800/70 to-[#2b1006]/85 shadow-inner" />
          <img
            src="/art/santa-host-cutout.png"
            alt="Santa Claus Host"
            draggable={false}
            className="relative z-10 h-full w-full object-contain object-bottom drop-shadow-[0_10px_18px_rgba(0,0,0,0.75)]"
          />
          <SparkleStar
            className={`santa-sparkle pointer-events-none absolute top-3 right-2 h-4 w-4 drop-shadow-[0_0_8px_rgba(253,224,71,0.95)] ${moodStyle.star}`}
          />
        </motion.button>

        {/* True 9-Slice Grooved Walnut Broadcast Plaque Keeping Dialogue Squarely Inside the Trough */}
        <MayhemGroovedPlaque
          size="md"
          className="flex-1 min-w-0 min-h-[84px] flex items-center justify-between gap-2.5 pl-6"
        >
          {/* Center: Adaptive Speaker Name + AutoFit Dialogue Inside Recessed Walnut Groove */}
          <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
            <AnimatePresence mode="wait">
              <motion.div
                key={speech?.id ?? 'default'}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="min-w-0 w-full flex flex-col justify-center gap-0.5 text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded-md bg-gradient-to-b from-[#fef08a] to-[#eab308] border border-[#5c2606] px-1.5 py-0 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-[#3b1504] shadow shrink-0 leading-snug">
                    Santa Claus
                  </span>
                  <span
                    className={`font-display text-xs sm:text-sm font-black tracking-wide truncate leading-tight ${moodStyle.headline}`}
                    style={{ textShadow: '0 2px 0 rgba(0,0,0,0.85)' }}
                  >
                    {headline}
                  </span>
                </div>

                <AutoFitText
                  maxPx={15}
                  minPx={10}
                  maxLines={2}
                  className="w-full h-[30px] sm:h-[34px] flex items-center font-extrabold text-[#fff8ea] leading-tight"
                  style={{ textShadow: '0 1.5px 0 rgba(0,0,0,0.82)' }}
                >
                  {body}
                </AutoFitText>
              </motion.div>
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={onReplay}
            title="Replay Santa Voice"
            className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition cursor-pointer shadow ${
              status.mode === 'autoplay-blocked'
                ? 'bg-red-700 border-amber-200 text-amber-100 animate-pulse'
                : isSpeaking
                  ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                  : 'bg-black/35 border-amber-300/45 text-amber-200/90 hover:bg-black/55'
            }`}
          >
            <Volume2 className={`h-3.5 w-3.5 ${isSpeaking ? 'animate-bounce' : ''}`} />
            <span className="hidden sm:inline">
              {status.mode === 'autoplay-blocked'
                ? 'Tap Audio'
                : isSpeaking
                  ? 'Speaking'
                  : 'Replay'}
            </span>
          </button>

          {/* Right: Integrated Brass Continue / Physical Handoff Progress Gauge */}
          {gate && (
            <div className="shrink-0 flex items-center gap-2 rounded-xl bg-black/45 border border-amber-300/55 px-2.5 py-1 shadow-inner">
              <div className="text-right min-w-[96px] sm:min-w-[112px]">
                <div className="text-[10px] font-black text-amber-100 leading-tight flex items-center justify-end gap-1">
                  {pausedBy ? (
                    <span className="truncate max-w-[120px]">Paused · {pausedBy.playerName}</span>
                  ) : hasHandoffGate ? (
                    <>
                      <CheckCircle2 className="h-3 w-3 text-emerald-300 shrink-0" />
                      <span>
                        {handoffConfirmedCount}/{handoffRequiredCount} Swapped
                      </span>
                    </>
                  ) : gate.durationSec <= 12 ? (
                    <span className="truncate max-w-[32vw]">{gate.prompt}</span>
                  ) : gate.totalHumans > 0 ? (
                    <span>
                      {gate.readyPlayerIds.length}/{gate.neededCount} Ready
                    </span>
                  ) : (
                    <span>Auto-Advancing…</span>
                  )}
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/55 border border-amber-300/30 overflow-hidden mt-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-yellow-200 transition-all duration-300"
                    style={{
                      width: `${
                        !hasHandoffGate && gate.durationSec <= 12
                          ? 100
                          : Math.max(8, handoffPct)
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-black tabular-nums ${
                  pausedBy
                    ? 'bg-amber-950/90 border-amber-300 text-amber-200'
                    : gateSecsLeft <= 5
                      ? 'bg-red-700 border-amber-200 text-white animate-pulse'
                      : 'bg-[#2a1407] border-amber-300/80 text-amber-200'
                }`}
              >
                <Timer className="h-3 w-3 text-amber-300" />
                <span>{pausedBy ? 'PAUSE' : `${gateSecsLeft}s`}</span>
              </div>
            </div>
          )}
        </MayhemGroovedPlaque>
      </div>
    </footer>
  );
}
