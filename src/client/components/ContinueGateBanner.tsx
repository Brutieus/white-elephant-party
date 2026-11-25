import { useEffect, useState } from 'react';
import { CheckCircle2, ArrowRight, Timer, Pause, Play } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';

interface ContinueGateBannerProps {
  state: RoomState;
  role: 'host' | 'player';
  myPlayerId?: string;
  onVoteContinue?: () => void;
  onTogglePause?: () => void;
}

/**
 * Clock-skew-proof Continue / Next Round banner.
 * Uses `gate.gateId` + `gate.remainingMs` + local `performance.now()` instead of `Date.now()`
 * so mobile phone clock drift NEVER makes the timer jump or read wrong!
 */
export function ContinueGateBanner({
  state,
  role,
  myPlayerId,
  onVoteContinue,
  onTogglePause,
}: ContinueGateBannerProps) {
  const gate = state.continueGate;
  const manualPaused = Boolean(state.pausedBy);
  const peekPaused = Boolean(state.activePeek);
  const frozen = manualPaused || peekPaused;
  const [secsLeft, setSecsLeft] = useState(0);

  useEffect(() => {
    if (!gate) {
      setSecsLeft(0);
      return;
    }
    const baseMs = gate.pausedRemainingMs ?? gate.remainingMs ?? gate.durationSec * 1000;
    if (frozen) {
      setSecsLeft(Math.max(0, Math.ceil(baseMs / 1000)));
      return;
    }
    const startedPerf = performance.now();
    const tick = () => {
      const rem = Math.max(0, baseMs - (performance.now() - startedPerf));
      setSecsLeft(Math.max(0, Math.ceil(rem / 1000)));
    };
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [gate?.gateId, gate?.remainingMs, gate?.pausedRemainingMs, gate?.durationSec, frozen]);

  if (!gate) return null;

  const voted = myPlayerId ? gate.readyPlayerIds.includes(myPlayerId) : false;
  const pct = gate.neededCount > 0 ? Math.min(100, (gate.readyPlayerIds.length / gate.neededCount) * 100) : 100;
  const isShortAutoTimer = gate.durationSec <= 12;

  const pauseLabel = manualPaused
    ? `⏸ Paused by ${state.pausedBy?.playerName}`
    : peekPaused
      ? `🧝 Sneak Peek by ${state.activePeek?.playerName}`
      : '';

  if (role === 'host') {
    return (
      <div className="rounded-2xl bg-[#071612]/90 border border-amber-300/40 px-5 py-3.5 shadow-lg space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold text-amber-100">{frozen ? pauseLabel : gate.prompt}</span>
          <div className="flex items-center gap-3 shrink-0">
            {gate.totalHumans > 0 && !isShortAutoTimer && (
              <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-0.5 text-xs font-extrabold text-emerald-200">
                {gate.readyPlayerIds.length} / {gate.neededCount} Needed (⅔ Ready)
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-0.5 text-xs font-extrabold text-amber-200 tabular-nums">
              <Timer className="h-3.5 w-3.5" /> {frozen ? `PAUSED (${secsLeft}s)` : `Auto in ${secsLeft}s`}
            </span>
          </div>
        </div>
        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 to-amber-400 transition-all duration-300"
            style={{ width: `${Math.max(6, pct)}%` }}
          />
        </div>
      </div>
    );
  }

  // Player Phone Continue / Next Round Countdown + Pause Controls
  return (
    <div
      className={`glass-card rounded-2xl p-3.5 border-2 space-y-2.5 ${
        frozen ? 'border-amber-400' : 'border-emerald-400/55'
      }`}
    >
      <div className="flex items-center justify-between text-xs font-bold text-amber-100/90">
        <span>
          {frozen
            ? pauseLabel
            : isShortAutoTimer
              ? gate.prompt
              : `${gate.readyPlayerIds.length}/${gate.neededCount} players ready (⅔ advances)`}
        </span>
        <span className="inline-flex items-center gap-1 text-amber-300 font-extrabold tabular-nums">
          <Timer className="h-3.5 w-3.5" /> {secsLeft}s
        </span>
      </div>

      <div className="flex gap-2">
        {manualPaused ? (
          <button
            onClick={() => {
              sfx.pop();
              onTogglePause?.();
            }}
            className="flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 py-3 text-sm font-extrabold text-amber-950 shadow-lg active:scale-95 transition flex items-center justify-center gap-2"
          >
            <Play className="h-4 w-4 fill-current" /> Resume Game
          </button>
        ) : peekPaused ? (
          <div className="flex-1 rounded-xl bg-amber-400/20 border border-amber-300/50 py-3 text-center text-xs font-extrabold text-amber-100">
            ⏸ Paused while {state.activePeek?.playerName} peeks…
          </div>
        ) : voted ? (
          <div className="flex-1 rounded-xl bg-emerald-500/25 border border-emerald-400 py-3 text-center text-xs font-extrabold text-emerald-100 flex items-center justify-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> Ready! ({secsLeft}s)
          </div>
        ) : (
          <button
            onClick={() => {
              sfx.pop();
              onVoteContinue?.();
            }}
            className="flex-1 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 py-3 text-sm font-extrabold text-emerald-950 shadow-lg active:scale-95 transition flex items-center justify-center gap-1.5"
          >
            <span>{isShortAutoTimer ? `Skip Wait (${secsLeft}s)` : gate.buttonLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}

        {onTogglePause && !frozen && (
          <button
            onClick={() => {
              sfx.pop();
              onTogglePause();
            }}
            title="Pause Game"
            className="rounded-xl bg-white/10 border border-amber-300/40 px-3.5 py-3 text-xs font-extrabold text-amber-200 hover:bg-white/15 active:scale-95 inline-flex items-center gap-1 shrink-0"
          >
            <Pause className="h-4 w-4" /> Pause
          </button>
        )}
      </div>
    </div>
  );
}
