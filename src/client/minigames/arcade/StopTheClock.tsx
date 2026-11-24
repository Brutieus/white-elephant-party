import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../lib/sound';

interface Props {
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

export function StopTheClock({ onScore }: Props) {
  const startRef = useRef(Date.now());
  const [elapsed, setElapsed] = useState(0);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);

  useEffect(() => {
    if (stoppedAt !== null) return;
    const id = setInterval(() => {
      setElapsed((Date.now() - startRef.current) / 1000);
    }, 30);
    return () => clearInterval(id);
  }, [stoppedAt]);

  const handleStop = () => {
    if (stoppedAt !== null) return;
    const val = Number(((Date.now() - startRef.current) / 1000).toFixed(2));
    setStoppedAt(val);
    const busted = val > 10.0;
    if (busted) sfx.buzzer();
    else sfx.jingleChime();
    onScore(val, true, false, busted ? `${val.toFixed(2)}s (OVER!)` : `${val.toFixed(2)}s ✓`);
  };

  const isInvisible = stoppedAt === null && elapsed >= 3.0;

  return (
    <div className="glass-card rounded-3xl p-6 text-center space-y-5">
      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
        Stop Closest to 10.00s Without Going Over!
      </div>

      <div className="rounded-2xl bg-[#071512] border-2 border-amber-400/40 py-8">
        <div className="font-display text-6xl font-extrabold tabular-nums text-white">
          {stoppedAt !== null
            ? `${stoppedAt.toFixed(2)}s`
            : isInvisible
              ? '?.??s'
              : `${elapsed.toFixed(2)}s`}
        </div>
        <div className="text-xs text-amber-200/75 mt-2">
          {stoppedAt !== null
            ? stoppedAt > 10
              ? '💥 WENT OVER 10.00s!'
              : `Off by only ${(10 - stoppedAt).toFixed(2)}s!`
            : isInvisible
              ? '🙈 Clock turned invisible at 3.00s — count in your head!'
              : 'Turns invisible at 3.00s...'}
        </div>
      </div>

      <button
        disabled={stoppedAt !== null}
        onPointerDown={handleStop}
        className="w-full rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 py-5 text-2xl font-extrabold text-white shadow-xl active:scale-95 disabled:opacity-40"
      >
        {stoppedAt !== null ? 'LOCKED IN!' : '⏱️ STOP CLOCK!'}
      </button>
    </div>
  );
}
