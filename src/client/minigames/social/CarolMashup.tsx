import { useState } from 'react';
import { Send } from 'lucide-react';
import type { ClientMessage, MiniGameState } from '../../../shared/types';
import { sfx } from '../../lib/sound';

interface Props {
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export function CarolMashup({ mg, myPlayerId, send }: Props) {
  const [text, setText] = useState('');
  const done = Boolean(mg.finished[myPlayerId]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    sfx.jingleChime();
    send({ type: 'mg-submit', value: text.trim() });
  };

  return (
    <div className="glass-card rounded-3xl p-5 text-center space-y-4">
      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
        🎶 Finish the Holiday Lyric!
      </div>
      <div className="rounded-2xl bg-amber-400/10 border border-amber-300/35 p-4 font-display text-lg font-extrabold text-white">
        {mg.prompt}
      </div>

      {done ? (
        <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400 p-4 font-bold text-emerald-100">
          ✅ Lyric locked in! Watch the TV for the room vote!
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <input
            type="text"
            maxLength={80}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type your hilarious 4-word ending..."
            className="w-full rounded-xl border border-amber-300/40 bg-[#071512] px-4 py-3 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3.5 font-extrabold text-amber-950"
          >
            <Send className="h-4 w-4" /> Submit Lyric
          </button>
        </form>
      )}
    </div>
  );
}
