import { useRef, useState } from 'react';
import { sfx } from '../../lib/sound';

interface Props {
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

type LayerKind = 'ribbon' | 'ice' | 'bow' | 'chains';

const LAYER_SEQUENCE: LayerKind[] = [
  'ribbon', 'ice', 'bow', 'chains', 'ribbon',
  'ice', 'bow', 'ribbon', 'chains', 'ice',
  'bow', 'ribbon', 'ice', 'chains', 'bow',
];

export function UnwrapTheLayers({ onScore }: Props) {
  const [layerIdx, setLayerIdx] = useState(0);
  const [subHits, setSubHits] = useState(0);
  const [done, setDone] = useState(false);
  const swipeStart = useRef<number | null>(null);
  const startTime = useRef(Date.now());

  const total = LAYER_SEQUENCE.length; // 15 layers
  const current = LAYER_SEQUENCE[layerIdx];

  const advanceLayer = () => {
    sfx.jingleChime();
    const next = layerIdx + 1;
    setSubHits(0);
    if (next >= total) {
      setDone(true);
      const elapsedSec = (Date.now() - startTime.current) / 1000;
      const finalScore = Math.max(1500, Math.round(5000 - elapsedSec * 80));
      onScore(finalScore, true, false, `UNWRAPPED IN ${elapsedSec.toFixed(1)}s! 🎁`);
    } else {
      setLayerIdx(next);
      onScore(next * 100, false, false, `${total - next} layers left`);
    }
  };

  const handleIceTap = () => {
    if (done || (current !== 'ice' && current !== 'chains')) return;
    sfx.pop();
    const needed = current === 'ice' ? 4 : 5;
    if (subHits + 1 >= needed) advanceLayer();
    else setSubHits(subHits + 1);
  };

  const handleBowUntie = () => {
    if (done || current !== 'bow') return;
    sfx.pop();
    if (subHits + 1 >= 2) advanceLayer();
    else setSubHits(subHits + 1);
  };

  return (
    <div className="glass-card rounded-3xl p-5 text-center space-y-4">
      <div className="flex justify-between text-xs font-extrabold text-amber-200">
        <span>Unwrap All 15 Layers!</span>
        <span className="text-emerald-300">{total - layerIdx} Left</span>
      </div>

      {/* Progress Bar */}
      <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
          style={{ width: `${(layerIdx / total) * 100}%` }}
        />
      </div>

      {done ? (
        <div className="py-8">
          <div className="text-6xl animate-bounce">🎁✨</div>
          <div className="font-display text-2xl font-extrabold text-amber-200 mt-2">
            CENTER REACHED!
          </div>
        </div>
      ) : (
        <div
          onPointerDown={(e) => {
            swipeStart.current = e.clientX;
          }}
          onPointerUp={(e) => {
            if (current === 'ribbon' && swipeStart.current !== null) {
              if (Math.abs(e.clientX - swipeStart.current) > 45) {
                advanceLayer();
              }
            }
            swipeStart.current = null;
          }}
          className={`rounded-3xl border-4 p-6 min-h-[230px] flex flex-col items-center justify-center select-none touch-none ${
            current === 'ribbon'
              ? 'bg-red-700/60 border-amber-300'
              : current === 'ice'
                ? 'bg-sky-700/60 border-cyan-300'
                : current === 'bow'
                  ? 'bg-purple-700/60 border-pink-300'
                  : 'bg-slate-800/80 border-slate-400'
          }`}
        >
          <div className="text-5xl mb-2">
            {current === 'ribbon' ? '✂️🎀' : current === 'ice' ? '🧊❄️' : current === 'bow' ? '🎗️' : '⛓️'}
          </div>
          <div className="font-display text-xl font-extrabold text-white">
            {current === 'ribbon'
              ? 'SWIPE ACROSS TO CUT RIBBON!'
              : current === 'ice'
                ? `RAPID-TAP TO SMASH ICE! (${4 - subHits} left)`
                : current === 'bow'
                  ? 'PINCH / TAP BOTH BOW LOOPS TO UNTIE!'
                  : `SMASH THE CHAINS! (${5 - subHits} taps left)`}
          </div>

          {current === 'ribbon' && (
            <button
              onClick={advanceLayer}
              className="mt-4 rounded-xl bg-amber-400/25 border border-amber-300/60 px-4 py-2 text-xs font-extrabold text-amber-100"
            >
              ← Swipe Box (or Tap Snip) →
            </button>
          )}

          {(current === 'ice' || current === 'chains') && (
            <button
              onClick={handleIceTap}
              className="mt-4 w-full rounded-2xl bg-white/20 active:scale-95 py-4 text-lg font-extrabold text-white"
            >
              {current === 'ice' ? '🔨 CRACK ICE!' : '⚡ BREAK CHAIN!'}
            </button>
          )}

          {current === 'bow' && (
            <div className="mt-4 grid grid-cols-2 gap-3 w-full">
              <button
                onClick={handleBowUntie}
                className="rounded-2xl bg-pink-400 active:scale-95 py-4 font-extrabold text-pink-950"
              >
                👈 PULL LEFT
              </button>
              <button
                onClick={handleBowUntie}
                className="rounded-2xl bg-pink-400 active:scale-95 py-4 font-extrabold text-pink-950"
              >
                PULL RIGHT 👉
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
