import type { ClientMessage, MiniGameState } from '../../../shared/types';

interface Props {
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export function NaughtyOrNicePitch({ mg, myPlayerId, send }: Props) {
  const prompt = mg.bluffPrompts?.[myPlayerId] || 'A half-eaten fruitcake from 2019';
  const done = Boolean(mg.finished[myPlayerId]);

  return (
    <div className="glass-card rounded-3xl p-5 text-center space-y-4">
      <div className="text-4xl">🎤</div>
      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
        Your Terrible Fake Gift (20s IRL Pitch)
      </div>
      <div className="rounded-2xl bg-[#071512] border-2 border-amber-400/50 p-5 font-display text-xl font-extrabold text-white">
        "{prompt}"
      </div>
      <p className="text-xs text-amber-100/80">
        Convince the room OUT LOUD why this is the single greatest gift at the party!
      </p>
      {!done ? (
        <button
          onClick={() => send({ type: 'mg-submit', value: prompt })}
          className="w-full rounded-2xl bg-emerald-500 py-3.5 font-extrabold text-emerald-950"
        >
          ✅ Done Pitching — Ready for Room Vote!
        </button>
      ) : (
        <div className="rounded-xl bg-emerald-500/20 p-3 text-xs font-bold text-emerald-200">
          Waiting for other players to finish their pitch...
        </div>
      )}
    </div>
  );
}
