import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { sfx } from '../../lib/sound';

interface Props {
  seed: number;
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

interface Tile {
  id: number;
  isCandy: boolean;
  opened: boolean;
}

export function NaughtyListMemory({ seed, onScore }: Props) {
  const initialTiles = useMemo<Tile[]>(() => {
    // 5 Candy Canes + 4 Coal deterministically seeded
    const arr: Tile[] = Array.from({ length: 9 }, (_, i) => ({
      id: i,
      isCandy: i < 5,
      opened: false,
    }));
    let s = seed || 42;
    for (let i = arr.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      const j = s % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [seed]);

  const [tiles, setTiles] = useState<Tile[]>(initialTiles);
  const [phase, setPhase] = useState<'peek' | 'shuffling' | 'play' | 'done'>('peek');
  const [found, setFound] = useState(0);
  const [hitCoal, setHitCoal] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => {
      setPhase('shuffling');
      // Perform 2 visual swaps so players track their candy canes!
      setTiles((prev) => {
        const next = [...prev];
        [next[0], next[4]] = [next[4], next[0]];
        [next[2], next[7]] = [next[7], next[2]];
        return next;
      });
    }, 3000);
    const t2 = setTimeout(() => {
      setPhase('play');
    }, 4100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const tapTile = (idx: number) => {
    if (phase !== 'play' || tiles[idx].opened) return;
    const next = tiles.map((t, i) => (i === idx ? { ...t, opened: true } : t));
    setTiles(next);

    if (tiles[idx].isCandy) {
      const nextFound = found + 1;
      setFound(nextFound);
      sfx.jingleChime();
      const score = nextFound * 200;
      if (nextFound >= 5) {
        setPhase('done');
        onScore(score + 500, true, false, 'ALL 5 CANDY CANES FOUND! 🍬');
      } else {
        onScore(score, false, false, `${nextFound}/5 Candy Canes`);
      }
    } else {
      setHitCoal(true);
      setPhase('done');
      sfx.buzzer();
      onScore(found * 150, true, true, `HIT COAL! (${found}/5 found)`);
    }
  };

  return (
    <div className="glass-card rounded-3xl p-4 text-center space-y-3">
      <div className="text-xs font-extrabold text-amber-200">
        {phase === 'peek'
          ? '👀 MEMORIZE THE CANDY CANES! (3 seconds)'
          : phase === 'shuffling'
            ? '🔀 WRAPPING & SHUFFLING...'
            : phase === 'play'
              ? `Tap all 5 Candy Canes! (${found}/5 found — avoid Coal!)`
              : hitCoal
                ? '🪨 OH NO! YOU HIT COAL!'
                : '🎉 PERFECT MEMORY! ALL 5 FOUND!'}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {tiles.map((t, idx) => {
          const revealed = phase === 'peek' || t.opened || phase === 'done';
          return (
            <motion.button
              key={t.id}
              layout
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              onClick={() => tapTile(idx)}
              className={`h-24 rounded-2xl border-2 flex flex-col items-center justify-center text-4xl font-bold transition ${
                revealed
                  ? t.isCandy
                    ? 'bg-emerald-700/70 border-emerald-300'
                    : 'bg-slate-800 border-rose-400'
                  : 'bg-red-700/80 border-amber-300/60 hover:brightness-110 active:scale-95'
              }`}
            >
              {revealed ? (t.isCandy ? '🍬' : '🪨') : '🎁'}
              {revealed && (
                <span className="text-[10px] font-extrabold text-white mt-1">
                  {t.isCandy ? 'CANDY' : 'COAL'}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
