import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../lib/sound';

interface Props {
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

type TagColor = 'red' | 'green' | 'gold';
const TAGS: TagColor[] = ['red', 'green', 'gold'];

function randomTag(): TagColor {
  return TAGS[Math.floor(Math.random() * 3)];
}

export function ElfAssemblyLine({ onScore }: Props) {
  const [queue, setQueue] = useState<TagColor[]>(() => [randomTag(), randomTag(), randomTag(), randomTag()]);
  const [progress, setProgress] = useState(0);
  const [score, setScore] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [out, setOut] = useState(false);

  const scoreRef = useRef(0);
  const strikesRef = useRef(0);
  const speedRef = useRef(2.4);
  const progressRef = useRef(0);

  const registerStrike = () => {
    strikesRef.current += 1;
    setStrikes(strikesRef.current);
    sfx.buzzer();
    if (strikesRef.current >= 2) {
      setOut(true);
      onScore(scoreRef.current, true, true, `ELIMINATED (${scoreRef.current} pts)`);
    } else {
      onScore(scoreRef.current, false, false, `${scoreRef.current} pts · 1 Strike!`);
    }
  };

  useEffect(() => {
    if (out) return;
    const id = setInterval(() => {
      progressRef.current += speedRef.current;
      if (progressRef.current >= 100) {
        progressRef.current = 0;
        setQueue((q) => [...q.slice(1), randomTag()]);
        registerStrike();
      }
      setProgress(progressRef.current);
    }, 50);
    return () => clearInterval(id);
  }, [out]);

  const sortGift = (chute: TagColor) => {
    if (out) return;
    const current = queue[0];
    progressRef.current = 0;
    setProgress(0);
    setQueue((q) => [...q.slice(1), randomTag()]);

    if (current === chute) {
      scoreRef.current += 50;
      speedRef.current = Math.min(7.5, speedRef.current + 0.25);
      setScore(scoreRef.current);
      sfx.pop();
      onScore(scoreRef.current, false, false, `${scoreRef.current} pts`);
    } else {
      registerStrike();
    }
  };

  const currentTag = queue[0];

  return (
    <div className="glass-card rounded-3xl p-4 text-center space-y-4">
      <div className="flex items-center justify-between text-xs font-extrabold">
        <span className="text-rose-300">
          Strikes: {'❌'.repeat(strikes)}
          {'⬜'.repeat(Math.max(0, 2 - strikes))} (2 = Out!)
        </span>
        <span className="text-amber-300 text-base">{score} pts</span>
      </div>

      {out ? (
        <div className="rounded-2xl bg-rose-600/30 border border-rose-400 p-6 font-extrabold text-xl text-rose-100">
          2 STRIKES — YOU’RE OUT!
          <div className="text-sm mt-1">Final Score: {score} pts</div>
        </div>
      ) : (
        <>
          {/* Conveyor Track */}
          <div className="relative rounded-2xl bg-[#071512] border-2 border-white/15 h-36 overflow-hidden flex flex-col justify-center">
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-3 bg-slate-700/60" />
            <div
              className="absolute top-1/2 -translate-y-1/2 transition-all duration-75"
              style={{ left: `calc(${Math.min(82, progress)}% )` }}
            >
              <div
                className={`h-20 w-20 rounded-2xl border-4 border-white shadow-xl flex flex-col items-center justify-center ${
                  currentTag === 'red'
                    ? 'bg-red-600'
                    : currentTag === 'green'
                      ? 'bg-emerald-600'
                      : 'bg-amber-400 text-amber-950'
                }`}
              >
                <span className="text-3xl">🎁</span>
                <span className="text-[10px] font-extrabold uppercase">{currentTag}</span>
              </div>
            </div>
            <div className="absolute right-2 bottom-1 text-[10px] font-bold text-amber-200/60">
              Next: {queue[1].toUpperCase()} → {queue[2].toUpperCase()}
            </div>
          </div>

          {/* 3 Matching Chutes */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              onClick={() => sortGift('red')}
              className="rounded-2xl bg-red-600 hover:bg-red-500 active:scale-95 py-5 font-extrabold text-white shadow-lg"
            >
              🔴 RED
            </button>
            <button
              onClick={() => sortGift('green')}
              className="rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 py-5 font-extrabold text-white shadow-lg"
            >
              🟢 GREEN
            </button>
            <button
              onClick={() => sortGift('gold')}
              className="rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-95 py-5 font-extrabold text-amber-950 shadow-lg"
            >
              🟡 GOLD
            </button>
          </div>
        </>
      )}
    </div>
  );
}
