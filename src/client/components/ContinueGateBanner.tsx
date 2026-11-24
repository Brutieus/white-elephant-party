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

export function ContinueGateBanner({
  state,
  role,
  myPlayerId,
  onVoteContinue,
  onTogglePause,
}: ContinueGateBannerProps) {
  const gate = state.continueGate;
  const paused = Boolean(state.pausedBy);
  const [secsLeft, setSecsLeft] = useState(0);

  useEffect(() => {
    if (!gate) return;
    const update = () => {
      if (state.pausedBy) {
        const rem = gate.pausedRemainingMs ?? Math.max(0, gate.autoAdvanceAt - Date.now());
        setSecsLeft(Math.max(0, Math.ceil(rem / 1000)));
      } else {
        setSecsLeft(Math.max(0, Math.ceil((gate.autoAdvanceAt - Date.now()) / 1000)));
      }
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [gate?.autoAdvanceAt, gate?.pausedRemainingMs, state.pausedBy]);

  if (!gate) return null;

  const voted = myPlayerId ? gate.readyPlayerIds.includes(myPlayerId) : false;
  const pct = gate.neededCount > 0 ? Math.min(100, (gate.readyPlayerIds.length / gate.neededCount) * 100) : 100;

  if (role === 'host') {
    return (
      <div className="rounded-2xl bg-[#071612]/90 border border-amber-300/40 px-5 py-3.5 shadow-lg space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold text-amber-100">
            {paused ? `⏸ Paused by ${state.pausedBy?.playerName}` : gate.prompt}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            {gate.totalHumans > 0 && (
              <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-0.5 text-xs font-extrabold text-emerald-200">
                {gate.readyPlayerIds.length} / {gate.neededCount} Needed (⅔ Ready)
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-0.5 text-xs font-extrabold text-amber-200 tabular-nums">
              <Timer className="h-3.5 w-3.5" /> {paused ? `PAUSED (${secsLeft}s)` : `Auto in ${secsLeft}s`}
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

  // Player Phone Continue + Pause Controls
  return (
    <div
      className={`glass-card rounded-2xl p-3.5 border-2 space-y-2.5 ${
        paused ? 'border-amber-400' : 'border-emerald-400/55'
      }`}
    >
      <div className="flex items-center justify-between text-xs font-bold text-amber-100/90">
        <span>
          {paused
            ? `⏸ Paused by ${state.pausedBy?.playerName}`
            : `${gate.readyPlayerIds.length}/${gate.neededCount} players ready (⅔ advances)`}
        </span>
        <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
          <Timer className="h-3.5 w-3.5" /> {secsLeft}s
        </span>
      </div>

      <div className="flex gap-2">
        {paused ? (
          <button
            onClick={() => {
              sfx.pop();
              onTogglePause?.();
            }}
            className="flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 py-3 text-sm font-extrabold text-amber-950 shadow-lg active:scale-95 transition flex items-center justify-center gap-2"
          >
            <Play className="h-4 w-4 fill-current" /> Resume Game
          </button>
        ) : voted ? (
          <div className="flex-1 rounded-xl bg-emerald-500/25 border border-emerald-400 py-3 text-center text-xs font-extrabold text-emerald-100 flex items-center justify-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> Ready! Waiting ({secsLeft}s)
          </div>
        ) : (
          <button
            onClick={() => {
              sfx.pop();
              onVoteContinue?.();
            }}
            className="flex-1 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 py-3 text-sm font-extrabold text-emerald-950 shadow-lg active:scale-95 transition flex items-center justify-center gap-1.5"
          >
            <span>{gate.buttonLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}

        {onTogglePause && !paused && (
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
