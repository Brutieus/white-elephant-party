import { useRef } from 'react';
import type { ClientMessage, MiniGameState } from '../../../shared/types';
import { sfx } from '../../lib/sound';

interface Props {
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export function PhoneSimonSays({ mg, myPlayerId, send }: Props) {
  const swipeY = useRef<number | null>(null);
  const eliminated = mg.eliminated[myPlayerId];
  const cmd = mg.simon?.currentCommand;
  const responded = mg.simon?.responded[myPlayerId];

  const act = (action: 'tap-blue' | 'tap-red' | 'tap-green' | 'swipe-up') => {
    if (eliminated || responded) return;
    sfx.pop();
    send({ type: 'mg-simon-action', action });
  };

  return (
    <div className="glass-card rounded-3xl p-4 text-center space-y-4">
      <div className="rounded-2xl bg-[#071512] border border-amber-300/40 p-3">
        <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
          Watch Host TV (Command #{mg.simon?.commandHistory || 0})
        </div>
        <div className="font-display text-xl font-extrabold text-white mt-0.5">
          {cmd?.text || 'GET READY...'}
        </div>
      </div>

      {eliminated ? (
        <div className="rounded-2xl bg-rose-600/30 border border-rose-400 p-6 font-extrabold text-rose-100">
          ❌ YOU’RE OUT! Watch who survives!
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            <button
              disabled={responded}
              onClick={() => act('tap-blue')}
              className="rounded-2xl bg-blue-600 active:scale-95 py-7 font-extrabold text-white shadow-lg disabled:opacity-45"
            >
              🔵 BLUE
            </button>
            <button
              disabled={responded}
              onClick={() => act('tap-red')}
              className="rounded-2xl bg-red-600 active:scale-95 py-7 font-extrabold text-white shadow-lg disabled:opacity-45"
            >
              🔴 RED
            </button>
            <button
              disabled={responded}
              onClick={() => act('tap-green')}
              className="rounded-2xl bg-emerald-600 active:scale-95 py-7 font-extrabold text-white shadow-lg disabled:opacity-45"
            >
              🟢 GREEN
            </button>
          </div>

          <div
            onPointerDown={(e) => (swipeY.current = e.clientY)}
            onPointerUp={(e) => {
              if (swipeY.current !== null && swipeY.current - e.clientY > 35) {
                act('swipe-up');
              }
              swipeY.current = null;
            }}
            onClick={() => act('swipe-up')}
            className={`rounded-2xl border-2 border-dashed border-amber-300/60 bg-amber-400/15 py-6 font-extrabold text-amber-100 touch-none select-none cursor-pointer ${
              responded ? 'opacity-45' : ''
            }`}
          >
            ⬆️ SWIPE UP PAD (or Tap Up)
          </div>
        </>
      )}
    </div>
  );
}
