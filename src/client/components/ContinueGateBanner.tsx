import { useEffect, useState } from 'react';
import { CheckCircle2, ArrowRight, Timer } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';

interface ContinueGateBannerProps {
  state: RoomState;
  role: 'host' | 'player';
  myPlayerId?: string;
  onVoteContinue?: () => void;
}

export function ContinueGateBanner({
  state,
  role,
  myPlayerId,
  onVoteContinue,
}: ContinueGateBannerProps) {
  const gate = state.continueGate;
  const [secsLeft, setSecsLeft] = useState(0);

  useEffect(() => {
    if (!gate) return;
    const update = () => {
      setSecsLeft(Math.max(0, Math.ceil((gate.autoAdvanceAt - Date.now()) / 1000)));
    };
    update();
    const id = setInterval(update, 200);
    return () => clearInterval(id);
  }, [gate?.autoAdvanceAt]);

  if (!gate) return null;

  const voted = myPlayerId ? gate.readyPlayerIds.includes(myPlayerId) : false;
  const pct = gate.neededCount > 0 ? Math.min(100, (gate.readyPlayerIds.length / gate.neededCount) * 100) : 100;

  if (role === 'host') {
    return (
      <div className="rounded-2xl bg-[#071612]/90 border border-amber-300/40 px-5 py-3.5 shadow-lg space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold text-amber-100">{gate.prompt}</span>
          <div className="flex items-center gap-3 shrink-0">
            {gate.totalHumans > 0 && (
              <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-0.5 text-xs font-extrabold text-emerald-200">
                {gate.readyPlayerIds.length} / {gate.neededCount} Needed (⅔ Ready)
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-0.5 text-xs font-extrabold text-amber-200 tabular-nums">
              <Timer className="h-3.5 w-3.5" /> Auto in {secsLeft}s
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

  // Player Phone Continue Button
  return (
    <div className="glass-card rounded-2xl p-3.5 border-2 border-emerald-400/50 space-y-2.5">
      <div className="flex items-center justify-between text-xs font-bold text-amber-100/85">
        <span>{gate.readyPlayerIds.length}/{gate.neededCount} players ready (⅔ moves on)</span>
        <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
          <Timer className="h-3.5 w-3.5" /> {secsLeft}s
        </span>
      </div>

      {voted ? (
        <div className="w-full rounded-xl bg-emerald-500/25 border border-emerald-400 py-3 text-center text-sm font-extrabold text-emerald-100 flex items-center justify-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> Ready! Waiting for others ({secsLeft}s)
        </div>
      ) : (
        <button
          onClick={() => {
            sfx.pop();
            onVoteContinue?.();
          }}
          className="w-full rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 py-3.5 text-base font-extrabold text-emerald-950 shadow-lg active:scale-95 transition flex items-center justify-center gap-2"
        >
          <span>{gate.buttonLabel}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
