import { useState } from 'react';
import { Send } from 'lucide-react';
import type { ClientMessage, MiniGameState } from '../../../shared/types';
import { sfx } from '../../lib/sound';

interface Props {
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export function MajorityRules({ mg, myPlayerId, send }: Props) {
  const [answer, setAnswer] = useState('');
  const done = Boolean(mg.finished[myPlayerId]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim()) return;
    sfx.jingleChime();
    send({ type: 'mg-submit', value: answer.trim() });
  };

  return (
    <div className="glass-card rounded-3xl p-5 text-center space-y-4">
      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
        🗳️ Majority Rules — Make the Party Laugh!
      </div>
      <div className="rounded-2xl bg-amber-400/10 border border-amber-300/35 p-4 font-display text-lg font-extrabold text-white">
        {mg.prompt}
      </div>

      {done ? (
        <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400 p-4 font-bold text-emerald-100">
          ✅ Answer submitted! Waiting for the crowd vote...
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <textarea
            rows={3}
            maxLength={110}
            required
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Write your funniest holiday answer..."
            className="w-full rounded-xl border border-amber-300/40 bg-[#071512] p-3.5 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3.5 font-extrabold text-amber-950"
          >
            <Send className="h-4 w-4" /> Submit Answer
          </button>
        </form>
      )}
    </div>
  );
}
