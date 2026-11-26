import { useState } from 'react';
import { motion } from 'framer-motion';
import { Trophy, ShieldCheck, Repeat, Hand, Lock } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { isPlayerLocked } from '../../shared/logic';
import { PlayerAvatar } from './PlayerAvatar';

interface WinnerRewardModalProps {
  state: RoomState;
  role: 'host' | 'player';
  myPlayerId?: string;
  on1v1Reward?: (action: 'keep' | 'steal', targetId?: string) => void;
  onBrawlReward?: (action: 'steal' | 'swap' | 'keep', targetA?: string, targetB?: string) => void;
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
  // In Group Brawl events, the winner can steal from ANY player in the circle who isn't padlocked/locked!
  const unlockedBrawlTargets = state.seatOrder.filter(
    (id) => id !== reward.winnerId && state.players[id] && !isPlayerLocked(state.players[id])
  );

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
                Group Brawl Winner! Steal a gift from <strong>anyone who isn&apos;t padlocked</strong>, keep your own, or force a swap! (Brawl gifts stay unlocked!)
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
                  🤚 Steal Any Unlocked
                </button>
                <button
                  onClick={() => {
                    setBrawlMode('swap');
                    setSwapSelection([]);
                  }}
                  disabled={unlockedBrawlTargets.length < 2}
                  className={`rounded-xl py-2.5 text-sm font-extrabold border disabled:opacity-40 ${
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
                  <button
                    onClick={() => onBrawlReward?.('keep')}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 font-extrabold text-emerald-950 shadow-lg"
                  >
                    <ShieldCheck className="h-4 w-4" /> Keep My Current Gift
                  </button>

                  {unlockedBrawlTargets.length > 0 ? (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1 pt-1">
                      {unlockedBrawlTargets.map((tid) => {
                        const tp = state.players[tid];
                        const tg = tp ? state.gifts[tp.giftId] : null;
                        return (
                          <button
                            key={tid}
                            onClick={() => onBrawlReward?.('steal', tid)}
                            className="w-full flex items-center justify-between rounded-2xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/30 px-4 py-3 font-bold text-white"
                          >
                            <span className="inline-flex items-center gap-2">
                              <PlayerAvatar avatar={tp.avatar} size="xs" />
                              <span>Steal {tp.name}&apos;s Gift</span>
                            </span>
                            {tg && (
                              <span className="text-xs text-amber-200 truncate max-w-[130px]">
                                #{tg.labelNumber} &ldquo;{tg.clue}&rdquo;
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-amber-200/80 flex items-center justify-center gap-1.5">
                      <Lock className="h-3.5 w-3.5" /> Every other gift in the circle is currently locked!
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs text-amber-200">Tap 2 unlocked players to force a swap:</div>
                  <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                    {unlockedBrawlTargets.map((tid) => {
                      const tp = state.players[tid];
                      const active = swapSelection.includes(tid);
                      return (
                        <button
                          key={tid}
                          onClick={() => toggleSwapPick(tid)}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/25 text-white'
                              : 'border-white/15 bg-white/5 text-amber-100'
                          }`}
                        >
                          <PlayerAvatar avatar={tp.avatar} size="xs" />
                          <span className="truncate">{tp?.name}</span>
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
