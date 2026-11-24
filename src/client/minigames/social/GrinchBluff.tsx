import type { ClientMessage, MiniGameState } from '../../../shared/types';

interface Props {
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export function GrinchBluff({ mg, myPlayerId, send }: Props) {
  const isReal = mg.bluffRealPlayerId === myPlayerId;
  const text = mg.bluffPrompts?.[myPlayerId] || '';
  const done = Boolean(mg.finished[myPlayerId]);

  return (
    <div className="glass-card rounded-3xl p-5 text-center space-y-4">
      <div
        className={`inline-flex rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider ${
          isReal
            ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200'
            : 'bg-rose-500/25 border border-rose-400 text-rose-200'
        }`}
      >
        {isReal ? '✅ YOURS IS 100% REAL!' : '😈 YOURS IS A FAKE BLUFF!'}
      </div>

      <div className="rounded-2xl bg-[#071512] border border-amber-300/40 p-4 text-left text-sm font-bold text-amber-50 leading-relaxed">
        "{text}"
      </div>

      <p className="text-xs text-amber-100/75">
        Read this aloud with a totally straight face! The room will vote on who is telling the truth.
      </p>

      {!done ? (
        <button
          onClick={() => send({ type: 'mg-submit', value: text })}
          className="w-full rounded-2xl bg-amber-400 py-3.5 font-extrabold text-amber-950"
        >
          🎭 Done Reading — Open Room Vote!
        </button>
      ) : (
        <div className="rounded-xl bg-white/10 p-3 text-xs font-bold text-amber-200">
          Waiting for the other player to read...
        </div>
      )}
    </div>
  );
}
