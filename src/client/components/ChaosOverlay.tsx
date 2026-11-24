import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bomb, Lock, ArrowRight, Repeat, Sparkles, CheckCircle2 } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { isPlayerPadlocked } from '../../shared/logic';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface ChaosOverlayProps {
  state: RoomState;
  role: 'host' | 'player';
  myPlayerId?: string;
  onAckApply?: () => void;
  onPivotSwap?: (partnerId: string) => void;
  onHotPotatoPass?: (targetId: string) => void;
  onPadlockSelect?: (targetId: string) => void;
}

export function ChaosOverlay({
  state,
  role,
  myPlayerId,
  onAckApply,
  onPivotSwap,
  onHotPotatoPass,
  onPadlockSelect,
}: ChaosOverlayProps) {
  const chaos = state.chaos;
  const [holdPct, setHoldPct] = useState(0);
  const [pivotSyncedWith, setPivotSyncedWith] = useState<string | null>(null);

  // Hot Potato 2.5s auto-jump visual bar + bomb tick audio on host
  useEffect(() => {
    if (!chaos || chaos.eventId !== 'hot-potato' || chaos.bombExploded) {
      if (chaos?.eventId === 'hot-potato' && chaos.bombExploded && role === 'host') {
        sfx.bombExplode();
      }
      return;
    }
    const id = setInterval(() => {
      const elapsed = Date.now() - (chaos.bombHoldSince || Date.now());
      setHoldPct(Math.min(100, (elapsed / 2500) * 100));
    }, 80);
    const soundId =
      role === 'host'
        ? setInterval(() => {
            sfx.bombTick();
          }, 420)
        : null;
    return () => {
      clearInterval(id);
      if (soundId) clearInterval(soundId);
    };
  }, [chaos?.eventId, chaos?.bombExploded, chaos?.bombHoldSince, role]);

  if (!chaos) return null;

  const me = myPlayerId ? state.players[myPlayerId] : undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-3xl p-6 text-center"
    >
      <div className="inline-flex items-center gap-2 rounded-full bg-rose-500/20 border border-rose-400/35 px-3.5 py-1 text-xs font-extrabold uppercase tracking-widest text-rose-200 mb-3">
        <Sparkles className="h-3.5 w-3.5" /> Group Chaos Event
      </div>

      <h2 className="font-display text-3xl md:text-4xl font-extrabold text-amber-100">{chaos.title}</h2>
      <p className="mt-2 text-sm md:text-base text-amber-50/85 max-w-2xl mx-auto">{chaos.description}</p>

      {/* 1. CONVEYOR BELT */}
      {chaos.eventId === 'conveyor-belt' && (
        <div className="mt-5">
          {role === 'player' && myPlayerId ? (
            isPlayerPadlocked(me) ? (
              <div className="rounded-2xl bg-amber-500/20 border border-amber-400 p-5">
                <Lock className="h-8 w-8 mx-auto text-amber-300 mb-2" />
                <div className="text-lg font-extrabold text-amber-100">You are PADLOCKED!</div>
                <p className="text-sm text-amber-100/80">Hold tight to your gift — the pass skips right over you.</p>
              </div>
            ) : chaos.passMap?.[myPlayerId] ? (
              <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/50 p-5">
                <div className="text-xs uppercase tracking-widest text-emerald-300 font-bold">Hand Your Gift To</div>
                <div className="mt-2 flex items-center justify-center gap-3 text-2xl font-extrabold text-white">
                  <span>{state.players[chaos.passMap[myPlayerId]]?.avatar}</span>
                  <span>{state.players[chaos.passMap[myPlayerId]]?.name}</span>
                </div>
              </div>
            ) : null
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 max-w-2xl mx-auto text-left">
              {Object.entries(chaos.passMap || {}).map(([fromId, toId]) => (
                <div
                  key={fromId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs font-bold"
                >
                  <span className="truncate">{state.players[fromId]?.avatar} {state.players[fromId]?.name}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate text-emerald-200">{state.players[toId]?.name}</span>
                </div>
              ))}
            </div>
          )}

          {role === 'host' && onAckApply && (
            <button
              onClick={onAckApply}
              className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-6 py-3.5 font-extrabold text-emerald-950 shadow-lg hover:brightness-110"
            >
              <CheckCircle2 className="h-5 w-5" /> Everyone Passed — Sync Tracker & Continue
            </button>
          )}
        </div>
      )}

      {/* 2. CROSS-FIRE */}
      {chaos.eventId === 'cross-fire' && (
        <div className="mt-5">
          {role === 'player' && myPlayerId ? (
            (() => {
              if (isPlayerPadlocked(me)) {
                return (
                  <div className="rounded-2xl bg-amber-500/20 border border-amber-400 p-5 font-bold">
                    🔒 You are Padlocked! Keep your gift safe!
                  </div>
                );
              }
              if (chaos.sitOutPlayerId === myPlayerId) {
                return (
                  <div className="rounded-2xl bg-sky-500/20 border border-sky-400/50 p-5 font-bold">
                    😌 Odd number of players — you sit out this Cross-Fire and keep your gift!
                  </div>
                );
              }
              const myPair = chaos.pairs?.find(([a, b]) => a === myPlayerId || b === myPlayerId);
              const partnerId = myPair ? (myPair[0] === myPlayerId ? myPair[1] : myPair[0]) : null;
              return partnerId ? (
                <div className="rounded-2xl bg-amber-500/20 border border-amber-400/60 p-5">
                  <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">Swap Gifts With</div>
                  <div className="mt-2 flex items-center justify-center gap-3 text-2xl font-extrabold text-white">
                    <span>{state.players[partnerId]?.avatar}</span>
                    <span>{state.players[partnerId]?.name}</span>
                  </div>
                </div>
              ) : null;
            })()
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-xl mx-auto">
              {(chaos.pairs || []).map(([a, b], i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-xl bg-amber-400/10 border border-amber-300/30 px-4 py-2.5 font-bold text-sm"
                >
                  <span>{state.players[a]?.avatar} {state.players[a]?.name}</span>
                  <Repeat className="h-4 w-4 text-amber-300" />
                  <span>{state.players[b]?.avatar} {state.players[b]?.name}</span>
                </div>
              ))}
            </div>
          )}

          {role === 'host' && onAckApply && (
            <button
              onClick={onAckApply}
              className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-3.5 font-extrabold text-amber-950 shadow-lg hover:brightness-110"
            >
              <CheckCircle2 className="h-5 w-5" /> Swaps Done — Sync Tracker & Continue
            </button>
          )}
        </div>
      )}

      {/* 3. DEMOGRAPHIC PIVOT */}
      {chaos.eventId === 'demographic-pivot' && (
        <div className="mt-5">
          {role === 'player' && myPlayerId ? (
            <div className="text-left">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-200 mb-2 text-center">
                If you stood up and traded, tap who you swapped with to sync the tracker:
              </div>
              {pivotSyncedWith ? (
                <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400 p-4 text-center font-bold text-emerald-100">
                  ✅ Synced trade with {state.players[pivotSyncedWith]?.name}!
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {state.seatOrder
                    .filter((id) => id !== myPlayerId && !isPlayerPadlocked(state.players[id]))
                    .map((pid) => (
                      <button
                        key={pid}
                        onClick={() => {
                          setPivotSyncedWith(pid);
                          onPivotSwap?.(pid);
                        }}
                        className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-bold hover:border-amber-400"
                      >
                        <span>{state.players[pid]?.avatar}</span>
                        <span className="truncate">{state.players[pid]?.name}</span>
                      </button>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2 max-w-lg mx-auto">
              {(chaos.reportedSwaps || []).length === 0 ? (
                <div className="text-xs text-amber-200/70">
                  Standing players can tap their swap partner on their phones to update the gift tracker.
                </div>
              ) : (
                (chaos.reportedSwaps || []).map(([a, b], i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-2 text-sm font-bold text-emerald-100"
                  >
                    ✅ {state.players[a]?.name} ⇄ {state.players[b]?.name} synced!
                  </div>
                ))
              )}
              {onAckApply && (
                <button
                  onClick={onAckApply}
                  className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-6 py-3.5 font-extrabold text-emerald-950 shadow-lg"
                >
                  <CheckCircle2 className="h-5 w-5" /> Finish Demographic Pivot
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. HOT POTATO TIMER */}
      {chaos.eventId === 'hot-potato' && (
        <div className="mt-5">
          {!chaos.bombExploded ? (
            <div>
              <motion.div
                animate={{ scale: [1, 1.07, 1] }}
                transition={{ repeat: Infinity, duration: 0.45 }}
                className="mx-auto inline-flex items-center gap-4 rounded-3xl bg-red-600/35 border-2 border-red-300/80 px-6 py-4 crimson-glow"
              >
                <img
                  src="/art/bomb-3d.jpg"
                  alt="Hot Potato Holiday Bomb"
                  className="h-16 w-16 rounded-2xl object-cover border-2 border-amber-300 shadow-lg"
                />
                <div className="text-left">
                  <div className="text-xs uppercase tracking-widest text-red-200 font-bold">Bomb Holder</div>
                  <div className="flex items-center gap-2 text-2xl font-extrabold text-white mt-0.5">
                    <PlayerAvatar avatar={state.players[chaos.bombHolderId || '']?.avatar || '🎅'} size="sm" />
                    <span>{state.players[chaos.bombHolderId || '']?.name}</span>
                  </div>
                </div>
              </motion.div>

              {/* 2.5s auto-jump progress */}
              <div className="mt-4 max-w-sm mx-auto">
                <div className="flex justify-between text-[11px] font-bold text-red-200 mb-1">
                  <span>Auto-Jump Timer (2.5s)</span>
                  <span>No physical gifts move yet!</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-red-950 overflow-hidden border border-red-500/40">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-red-500 transition-all duration-75"
                    style={{ width: `${holdPct}%` }}
                  />
                </div>
              </div>

              {/* Bomb holder's pass controls */}
              {role === 'player' && myPlayerId === chaos.bombHolderId && (
                <div className="mt-5">
                  <div className="text-sm font-extrabold text-red-200 mb-2 animate-pulse">
                    🔥 YOU HAVE THE BOMB! TAP SOMEONE TO PASS IT FAST!
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {state.seatOrder
                      .filter((id) => id !== myPlayerId)
                      .map((pid) => (
                        <button
                          key={pid}
                          onClick={() => {
                            sfx.pop();
                            onHotPotatoPass?.(pid);
                          }}
                          className="flex items-center justify-center gap-2 rounded-2xl bg-red-600 hover:bg-red-500 active:scale-95 px-4 py-3.5 text-base font-extrabold text-white shadow-lg"
                        >
                          <span>{state.players[pid]?.avatar}</span>
                          <span className="truncate">{state.players[pid]?.name}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-red-600/30 border-2 border-red-400 p-4">
                <div className="text-4xl mb-1">💥 KABOOM! 💥</div>
                <div className="font-extrabold text-lg text-white">
                  Blown Up:{' '}
                  {(chaos.blownUpIds || []).map((id) => state.players[id]?.name).join(', ')}
                </div>
                <div className="text-xs text-red-200 mt-1">
                  {state.seatOrder.length >= 6
                    ? '6+ Players Rule: Bomb holder + Left & Right neighbors (3 total) swap gifts!'
                    : 'Under 6 Players Rule: Final bomb holder swaps gifts!'}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-w-xl mx-auto">
                {(chaos.bombSwapPairs || []).map(([a, b], i) => (
                  <div
                    key={i}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 font-bold text-sm ${
                      myPlayerId === a || myPlayerId === b
                        ? 'bg-amber-400/25 border-amber-300 text-white'
                        : 'bg-white/5 border-white/15 text-amber-100'
                    }`}
                  >
                    <span>{state.players[a]?.avatar} {state.players[a]?.name}</span>
                    <Repeat className="h-4 w-4 text-red-300" />
                    <span>{state.players[b]?.avatar} {state.players[b]?.name}</span>
                  </div>
                ))}
              </div>

              {role === 'host' && onAckApply && (
                <button
                  onClick={onAckApply}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-amber-500 px-6 py-3.5 font-extrabold text-white shadow-lg"
                >
                  <CheckCircle2 className="h-5 w-5" /> Apply Blast Swaps & Continue
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. THE PADLOCK */}
      {chaos.eventId === 'padlock' && (
        <div className="mt-5">
          {chaos.applied && chaos.padlockTargetId ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-amber-500/25 border-2 border-amber-400 p-5 max-w-md mx-auto">
                <Lock className="h-10 w-10 mx-auto text-amber-300 mb-2" />
                <div className="text-xl font-extrabold text-white">
                  {state.players[chaos.padlockTargetId]?.avatar}{' '}
                  {state.players[chaos.padlockTargetId]?.name} is PADLOCKED!
                </div>
                <p className="text-xs text-amber-100/80 mt-1">
                  Immune to steals, swaps, and Conveyor Belt passes for the next 2 rounds.
                </p>
              </div>
              {role === 'host' && onAckApply && (
                <button
                  onClick={onAckApply}
                  className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-6 py-3 font-extrabold text-amber-950"
                >
                  Continue Party →
                </button>
              )}
            </div>
          ) : role === 'player' && myPlayerId === chaos.triggeredById ? (
            <div>
              <div className="text-sm font-bold text-amber-200 mb-3">
                Tap ANY seat (yourself or someone else) to Padlock for 2 rounds:
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {state.seatOrder.map((pid) => (
                  <button
                    key={pid}
                    onClick={() => {
                      sfx.padlockClang();
                      onPadlockSelect?.(pid);
                    }}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-amber-300/40 bg-amber-500/15 hover:bg-amber-500/30 px-4 py-3 font-bold text-white"
                  >
                    <span>{state.players[pid]?.avatar}</span>
                    <span className="truncate">
                      {state.players[pid]?.name} {pid === myPlayerId ? '(You)' : ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-sm font-semibold text-amber-200/80 animate-pulse">
              Waiting for {state.players[chaos.triggeredById]?.name} to choose a seat to Padlock...
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
