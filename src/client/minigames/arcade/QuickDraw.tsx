import { useEffect, useState } from 'react';
import type { ClientMessage, MiniGameState } from '../../../shared/types';
import { sfx } from '../../lib/sound';

interface Props {
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export function QuickDraw({ mg, myPlayerId, send }: Props) {
  const [isGreen, setIsGreen] = useState(false);

  useEffect(() => {
    const greenAt = mg.quickDrawGreenAt || Date.now() + 3000;
    const delay = Math.max(0, greenAt - Date.now());
    const t = setTimeout(() => {
      setIsGreen(true);
      sfx.jingleChime();
    }, delay);
    return () => clearTimeout(t);
  }, [mg.quickDrawGreenAt]);

  const eliminated = mg.eliminated[myPlayerId];
  const finished = mg.finished[myPlayerId];

  const handleTap = () => {
    if (finished) return;
    if (!isGreen) sfx.buzzer();
    else sfx.pop();
    send({ type: 'mg-quick-draw-tap' });
  };

  return (
    <button
      onPointerDown={handleTap}
      disabled={finished}
      className={`w-full min-h-[300px] rounded-3xl border-4 flex flex-col items-center justify-center p-6 transition-colors select-none ${
        eliminated
          ? 'bg-slate-900 border-rose-500 text-rose-300'
          : isGreen
            ? 'bg-emerald-500 border-white text-emerald-950 shadow-[0_0_50px_rgba(16,185,129,0.8)]'
            : 'bg-red-700 border-red-400 text-white'
      }`}
    >
      <div className="text-6xl mb-3">{eliminated ? '❌' : isGreen ? '⚡' : '🛑'}</div>
      <div className="font-display text-4xl font-extrabold">
        {eliminated
          ? 'FALSE START!'
          : finished
            ? mg.statusText[myPlayerId] || 'TAPPED!'
            : isGreen
              ? 'TAP NOW!!'
              : 'WAIT FOR GREEN...'}
      </div>
      <p className="mt-2 text-xs font-bold opacity-85">
        {eliminated
          ? 'You tapped too early — instant loss!'
          : isGreen
            ? 'FIRST TO TAP WINS!'
            : 'Do NOT tap while red or you lose instantly!'}
      </p>
    </button>
  );
}
