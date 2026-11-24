import type { ClientMessage, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';

interface Props {
  state: RoomState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

const CHOICES: Array<{ id: 'rock' | 'paper' | 'scissors'; emoji: string; label: string }> = [
  { id: 'rock', emoji: '✊', label: 'ROCK' },
  { id: 'paper', emoji: '✋', label: 'PAPER' },
  { id: 'scissors', emoji: '✌️', label: 'SCISSORS' },
];

export function RockPaperScissors({ state, myPlayerId, send }: Props) {
  const mg = state.miniGame;
  const rps = mg?.rps;
  if (!mg || !rps) return null;

  const myChoice = rps.currentRound.choices[myPlayerId];

  return (
    <div className="glass-card rounded-3xl p-5 text-center space-y-4">
      <div className="flex items-center justify-between text-xs font-extrabold text-amber-200">
        <span>Round {rps.currentRound.roundNum}</span>
        <span>First to {rps.targetWins} Wins!</span>
      </div>

      {/* Mini Scoreboard */}
      <div className="flex flex-wrap justify-center gap-2">
        {mg.participantIds.map((pid) => {
          const p = state.players[pid];
          return (
            <div key={pid} className="rounded-xl bg-white/5 border border-white/15 px-3 py-1.5 text-xs font-bold">
              {p.avatar} {p.name}: <span className="text-amber-300">{rps.wins[pid] || 0}</span>
            </div>
          );
        })}
      </div>

      {rps.currentRound.resolved ? (
        <div className="rounded-2xl bg-amber-400/15 border border-amber-300/40 p-4 space-y-2">
          <div className="text-sm font-extrabold text-amber-200">
            {rps.currentRound.roundWinners.length === 0
              ? '🤝 DRAW! Next round...'
              : `🎉 Round Winner: ${rps.currentRound.roundWinners.map((id) => state.players[id]?.name).join(', ')}`}
          </div>
          <div className="flex justify-center gap-4 text-2xl">
            {mg.participantIds.map((pid) => (
              <div key={pid} className="text-center">
                <div>{CHOICES.find((c) => c.id === rps.currentRound.choices[pid])?.emoji}</div>
                <div className="text-[10px] font-bold">{state.players[pid]?.name}</div>
              </div>
            ))}
          </div>
        </div>
      ) : myChoice ? (
        <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/50 p-6">
          <div className="text-5xl mb-2">{CHOICES.find((c) => c.id === myChoice)?.emoji}</div>
          <div className="font-extrabold text-emerald-200">Locked in {myChoice.toUpperCase()}! Waiting for rivals...</div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5">
          {CHOICES.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                sfx.pop();
                send({ type: 'mg-rps-pick', choice: c.id });
              }}
              className="rounded-2xl border-2 border-amber-300/40 bg-white/10 hover:bg-amber-400/25 active:scale-95 py-6 flex flex-col items-center gap-1.5 font-extrabold text-white"
            >
              <span className="text-4xl">{c.emoji}</span>
              <span className="text-xs">{c.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
