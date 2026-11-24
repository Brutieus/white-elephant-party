import { useState } from 'react';
import { motion } from 'framer-motion';
import { Trophy, ShieldCheck, Repeat, Hand } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { PlayerAvatar } from './PlayerAvatar';

interface WinnerRewardModalProps {
  state: RoomState;
  role: 'host' | 'player';
  myPlayerId?: string;
  on1v1Reward?: (action: 'keep' | 'steal', targetId?: string) => void;
  onBrawlReward?: (action: 'steal' | 'swap', targetA: string, targetB?: string) => void;
  onContinue?: () => void;
}

export function WinnerRewardModal({
  state,
  role,
  myPlayerId,
  on1v1Reward,
  onBrawlReward,
  onContinue,
}: WinnerRewardModalProps) {
  const reward = state.reward;
  const [brawlMode, setBrawlMode] = useState<'steal' | 'swap'>('steal');
  const [swapSelection, setSwapSelection] = useState<string[]>([]);

  if (!reward) return null;

  const winner = state.players[reward.winnerId];
  const isWinner = role === 'player' && myPlayerId === reward.winnerId;
  const losers = reward.participantIds.filter((id) => id !== reward.winnerId);

  const toggleSwapPick = (pid: string) => {
    setSwapSelection((prev) => {
      if (prev.includes(pid)) return prev.filter((id) => id !== pid);
      if (prev.length >= 2) return [prev[1], pid];
      return [...prev, pid];
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-card rounded-3xl p-6 md:p-8 text-center"
    >
      <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-amber-400/20 border-2 border-amber-300 text-amber-300 gold-glow">
        <Trophy className="h-9 w-9" />
      </div>
      <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
        {reward.mode === 'brawl' ? 'Group Brawl Champion' : 'Head-to-Head Winner'}
      </div>
      <h2 className="font-display text-3xl md:text-4xl font-extrabold text-white mt-2 flex items-center justify-center gap-3">
        {winner && <PlayerAvatar avatar={winner.avatar} size="md" />}
        <span>{winner?.name} Wins!</span>
      </h2>

      {reward.resolved ? (
        <div className="mt-5 space-y-5">
          <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/50 p-4 text-base font-bold text-emerald-100">
            {reward.summary}
          </div>
          {role === 'host' && onContinue && (
            <button
              onClick={onContinue}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 px-8 py-4 text-lg font-extrabold text-amber-950 shadow-xl"
            >
              Continue Party →
            </button>
          )}
        </div>
      ) : isWinner ? (
        <div className="mt-6">
          {reward.mode === '1v1' ? (
            <div className="space-y-3">
              <p className="text-sm text-amber-100/80">
                Choose to keep your gift OR steal from a defeated opponent. Your gift will lock for the rest of Round {state.currentRound}!
              </p>
              <button
                onClick={() => on1v1Reward?.('keep')}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-4 font-extrabold text-emerald-950 shadow-lg"
              >
                <ShieldCheck className="h-5 w-5" /> Keep My Current Gift & Lock It
              </button>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300 pt-2">
                — Or Steal & Swap With —
              </div>
              <div className="grid grid-cols-1 gap-2">
                {losers.map((lid) => {
                  const lp = state.players[lid];
                  const lg = lp ? state.gifts[lp.giftId] : null;
                  return (
                    <button
                      key={lid}
                      onClick={() => on1v1Reward?.('steal', lid)}
                      className="flex items-center justify-between rounded-2xl border border-rose-400/50 bg-rose-500/20 hover:bg-rose-500/35 px-4 py-3.5 font-bold text-white"
                    >
                      <span>
                        <Hand className="inline h-4 w-4 mr-1.5 text-rose-300" />
                        Steal {lp?.avatar} {lp?.name}'s Gift
                      </span>
                      {lg && <span className="text-xs text-amber-200">#{lg.labelNumber} "{lg.clue}"</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-amber-100/80">
                Brawl gifts do NOT lock! Pick Steal OR force two other participants to swap!
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setBrawlMode('steal')}
                  className={`rounded-xl py-2.5 text-sm font-extrabold border ${
                    brawlMode === 'steal'
                      ? 'bg-amber-400 text-amber-950 border-amber-300'
                      : 'bg-white/5 text-white border-white/15'
                  }`}
                >
                  🤚 Steal a Gift
                </button>
                <button
                  onClick={() => {
                    setBrawlMode('swap');
                    setSwapSelection([]);
                  }}
                  className={`rounded-xl py-2.5 text-sm font-extrabold border ${
                    brawlMode === 'swap'
                      ? 'bg-amber-400 text-amber-950 border-amber-300'
                      : 'bg-white/5 text-white border-white/15'
                  }`}
                >
                  🔀 Force 2 to Swap
                </button>
              </div>

              {brawlMode === 'steal' ? (
                <div className="space-y-2">
                  {losers.map((lid) => {
                    const lp = state.players[lid];
                    const lg = lp ? state.gifts[lp.giftId] : null;
                    return (
                      <button
                        key={lid}
                        onClick={() => onBrawlReward?.('steal', lid)}
                        className="w-full flex items-center justify-between rounded-2xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/30 px-4 py-3.5 font-bold text-white"
                      >
                        <span>Steal {lp?.avatar} {lp?.name}'s Gift</span>
                        {lg && <span className="text-xs text-amber-200">#{lg.labelNumber}</span>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs text-amber-200">Tap 2 other brawl participants to force a swap:</div>
                  <div className="grid grid-cols-2 gap-2">
                    {losers.map((lid) => {
                      const lp = state.players[lid];
                      const active = swapSelection.includes(lid);
                      return (
                        <button
                          key={lid}
                          onClick={() => toggleSwapPick(lid)}
                          className={`rounded-xl border px-3 py-3 text-sm font-bold ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/25 text-white'
                              : 'border-white/15 bg-white/5 text-amber-100'
                          }`}
                        >
                          {lp?.avatar} {lp?.name}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    disabled={swapSelection.length !== 2}
                    onClick={() => onBrawlReward?.('swap', swapSelection[0], swapSelection[1])}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 font-extrabold text-emerald-950 disabled:opacity-40"
                  >
                    <Repeat className="h-4 w-4" /> Execute Forced Swap!
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-5 text-sm font-semibold text-amber-200/80 animate-pulse">
          Waiting for {winner?.name} to choose their reward on their phone...
        </div>
      )}
    </motion.div>
  );
}
