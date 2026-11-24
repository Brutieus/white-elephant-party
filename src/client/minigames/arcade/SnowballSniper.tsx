import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../lib/sound';

interface Props {
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

type TargetKind = 'empty' | 'grinch' | 'elf' | 'reindeer';

export function SnowballSniper({ onScore }: Props) {
  const [windows, setWindows] = useState<TargetKind[]>(Array(9).fill('empty'));
  const [score, setScore] = useState(0);
  const [flash, setFlash] = useState<string>('');
  const scoreRef = useRef(0);

  useEffect(() => {
    const id = setInterval(() => {
      const next: TargetKind[] = Array(9).fill('empty');
      const count = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < count; i++) {
        const idx = Math.floor(Math.random() * 9);
        const r = Math.random();
        next[idx] = r < 0.52 ? 'grinch' : r < 0.78 ? 'elf' : 'reindeer';
      }
      setWindows(next);
    }, 820);
    return () => clearInterval(id);
  }, []);

  const shoot = (idx: number) => {
    const kind = windows[idx];
    if (kind === 'empty') return;
    setWindows((prev) => prev.map((w, i) => (i === idx ? 'empty' : w)));

    if (kind === 'grinch') {
      scoreRef.current += 100;
      setFlash('+100 DIRECT HIT! ❄️');
      sfx.jingleChime();
    } else {
      scoreRef.current = Math.max(0, scoreRef.current - 50);
      setFlash('-50 NO! FRIENDLY TARGET!');
      sfx.buzzer();
    }
    setScore(scoreRef.current);
    onScore(scoreRef.current, false, false, `${scoreRef.current} pts`);
  };

  return (
    <div className="glass-card rounded-3xl p-4 text-center space-y-3">
      <div className="flex items-center justify-between text-xs font-extrabold px-1">
        <span className="text-emerald-300">Hit 👹 Grinch (+100) · Spare 🧝🦌 (-50)</span>
        <span className="text-base text-amber-300">{score} pts</span>
      </div>
      <div className="h-5 text-xs font-extrabold text-amber-200">{flash}</div>

      <div className="grid grid-cols-3 gap-2.5 bg-[#3b2013] p-3 rounded-2xl border-2 border-amber-700/60">
        {windows.map((kind, i) => (
          <button
            key={i}
            onClick={() => shoot(i)}
            className="h-24 rounded-xl bg-[#0e1e2b] border-4 border-amber-900/80 flex flex-col items-center justify-center active:scale-90 transition relative overflow-hidden"
          >
            {kind === 'grinch' && (
              <>
                <span className="text-4xl">👹</span>
                <span className="text-[10px] font-extrabold text-lime-300">GRINCH</span>
              </>
            )}
            {kind === 'elf' && (
              <>
                <span className="text-4xl">🧝</span>
                <span className="text-[10px] font-bold text-rose-200">ELF</span>
              </>
            )}
            {kind === 'reindeer' && (
              <>
                <span className="text-4xl">🦌</span>
                <span className="text-[10px] font-bold text-amber-200">REINDEER</span>
              </>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
