import { useState } from 'react';
import type { ClientMessage, MiniGameState } from '../../../shared/types';
import { sfx } from '../../lib/sound';

interface Props {
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export function HolidayTrivia({ mg, myPlayerId, send }: Props) {
  const q = mg.triviaQuestion;
  const [numVal, setNumVal] = useState('');
  const answered = mg.triviaAnswers?.[myPlayerId] !== undefined;

  if (!q) return null;

  return (
    <div className="glass-card rounded-3xl p-5 text-center space-y-4">
      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
        {q.type === 'mc' ? '🧠 Holiday Trivia' : '🎯 Closest Without Going Over!'}
      </div>
      <div className="font-display text-lg font-extrabold text-white">{q.question}</div>

      {answered ? (
        <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400 p-4 font-bold text-emerald-100">
          ✅ Answer Locked In! Waiting for rivals...
        </div>
      ) : q.type === 'mc' && q.options ? (
        <div className="grid grid-cols-1 gap-2.5">
          {q.options.map((opt, idx) => (
            <button
              key={idx}
              onClick={() => {
                sfx.pop();
                send({ type: 'mg-trivia-answer', value: idx });
              }}
              className="rounded-2xl border border-amber-300/35 bg-white/10 hover:bg-amber-400/25 px-4 py-3.5 text-left font-bold text-white"
            >
              {String.fromCharCode(65 + idx)}. {opt}
            </button>
          ))}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = Number(numVal);
            if (Number.isNaN(parsed)) return;
            sfx.pop();
            send({ type: 'mg-trivia-answer', value: parsed });
          }}
          className="space-y-3"
        >
          <input
            type="number"
            inputMode="numeric"
            required
            value={numVal}
            onChange={(e) => setNumVal(e.target.value)}
            placeholder={`Enter guess (${q.unit || 'number'})`}
            className="w-full rounded-xl border border-amber-300/40 bg-[#071512] px-4 py-3 text-center text-2xl font-extrabold text-amber-200"
          />
          <button
            type="submit"
            className="w-full rounded-2xl bg-amber-400 py-3.5 font-extrabold text-amber-950"
          >
            Lock In Guess
          </button>
        </form>
      )}
    </div>
  );
}
