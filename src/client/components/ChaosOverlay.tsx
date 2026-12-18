import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, ArrowRight, Repeat, Sparkles, CheckCircle2 } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { isPlayerPadlocked } from '../../shared/logic';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';
import { SeatingCircle } from './SeatingCircle';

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

  // Reset local sync tag when chaos event changes
  useEffect(() => {
    setPivotSyncedWith(null);
  }, [chaos?.eventId, chaos?.pivotPrompt]);

  // Tactile buzz + warning ping on phone the instant the Hot Potato bomb lands on you!
  useEffect(() => {
    if (
      role === 'player' &&
      myPlayerId &&
      chaos?.eventId === 'hot-potato' &&
      !chaos.bombExploded &&
      chaos.bombHolderId === myPlayerId
    ) {
      sfx.bombTick();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([90, 40, 90]);
        } catch {
          // ignore unsupported vibration
        }
      }
    }
  }, [role, myPlayerId, chaos?.eventId, chaos?.bombExploded, chaos?.bombHolderId]);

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
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-3xl p-4 sm:p-5 text-center space-y-3"
    >
      <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 border border-rose-400/40 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-widest text-rose-200">
        <Sparkles className="h-3 w-3" /> Group Chaos Event
      </div>

      <div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-amber-100">{chaos.title}</h2>
        <p className="mt-1 text-xs sm:text-sm text-amber-50/85 max-w-xl mx-auto">{chaos.description}</p>
      </div>

      {/* 1. CONVEYOR BELT */}
      {chaos.eventId === 'conveyor-belt' && (
        <div className="space-y-3">
          {role === 'player' && myPlayerId ? (
            <>
              {isPlayerPadlocked(me) ? (
                <div className="rounded-2xl bg-amber-500/20 border border-amber-400 p-3.5">
                  <Lock className="h-6 w-6 mx-auto text-amber-300 mb-1" />
                  <div className="text-base font-extrabold text-amber-100">You are PADLOCKED!</div>
                  <p className="text-xs text-amber-100/80">Hold onto your gift — the pass skips over you.</p>
                </div>
              ) : chaos.passMap?.[myPlayerId] ? (
                <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/50 p-3.5">
                  <div className="text-[10px] uppercase tracking-widest text-emerald-300 font-extrabold">
                    Hand Your Gift To
                  </div>
                  <div className="mt-1.5 flex items-center justify-center gap-2.5 text-xl font-extrabold text-white">
                    <PlayerAvatar avatar={state.players[chaos.passMap[myPlayerId]]?.avatar || '🎅'} size="sm" />
                    <span>{state.players[chaos.passMap[myPlayerId]]?.name}</span>
                  </div>
                </div>
              ) : null}

              <SeatingCircle
                state={state}
                phone
                myPlayerId={myPlayerId}
                highlightIds={
                  chaos.passMap?.[myPlayerId] ? [myPlayerId, chaos.passMap[myPlayerId]] : [myPlayerId]
                }
                centerLabel={`Pass ${chaos.steps} ${chaos.direction?.toUpperCase()}`}
              />
            </>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-w-2xl mx-auto text-left">
              {Object.entries(chaos.passMap || {}).map(([fromId, toId]) => (
                <div
                  key={fromId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs font-bold"
                >
                  <span className="truncate">{state.players[fromId]?.name}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate text-emerald-200">{state.players[toId]?.name}</span>
                </div>
              ))}
            </div>
          )}

          {role === 'host' && onAckApply && (
            <button
              onClick={onAckApply}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-6 py-3 font-extrabold text-emerald-950 shadow-lg"
            >
              <CheckCircle2 className="h-5 w-5" /> Sync Tracker &amp; Continue
            </button>
          )}
        </div>
      )}

      {/* 2. CROSS-FIRE */}
      {chaos.eventId === 'cross-fire' && (
        <div className="space-y-3">
          {role === 'player' && myPlayerId ? (
            (() => {
              const myPair = chaos.pairs?.find(([a, b]) => a === myPlayerId || b === myPlayerId);
              const partnerId = myPair ? (myPair[0] === myPlayerId ? myPair[1] : myPair[0]) : null;
              return (
                <>
                  {isPlayerPadlocked(me) ? (
                    <div className="rounded-2xl bg-amber-500/20 border border-amber-400 p-3.5 text-sm font-bold">
                      🔒 You are Padlocked! Keep your gift safe!
                    </div>
                  ) : chaos.sitOutPlayerId === myPlayerId ? (
                    <div className="rounded-2xl bg-sky-500/20 border border-sky-400/50 p-3.5 text-sm font-bold">
                      😌 Odd number of players — you sit out this Cross-Fire and keep your gift!
                    </div>
                  ) : partnerId ? (
                    <div className="rounded-2xl bg-amber-500/20 border border-amber-400/60 p-3.5">
                      <div className="text-[10px] uppercase tracking-widest text-amber-300 font-extrabold">
                        Swap Gifts Straight Across With
                      </div>
                      <div className="mt-1.5 flex items-center justify-center gap-2.5 text-xl font-extrabold text-white">
                        <PlayerAvatar avatar={state.players[partnerId]?.avatar || '🎅'} size="sm" />
                        <span>{state.players[partnerId]?.name}</span>
                      </div>
                    </div>
                  ) : null}

                  <SeatingCircle
                    state={state}
                    phone
                    myPlayerId={myPlayerId}
                    highlightIds={partnerId ? [myPlayerId, partnerId] : [myPlayerId]}
                    centerLabel="Cross-Fire Swaps"
                  />
                </>
              );
            })()
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-xl mx-auto">
              {(chaos.pairs || []).map(([a, b], i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-xl bg-amber-400/10 border border-amber-300/30 px-4 py-2.5 font-bold text-sm"
                >
                  <span>{state.players[a]?.name}</span>
                  <Repeat className="h-4 w-4 text-amber-300" />
                  <span>{state.players[b]?.name}</span>
                </div>
              ))}
            </div>
          )}

          {role === 'host' && onAckApply && (
            <button
              onClick={onAckApply}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-3 font-extrabold text-amber-950 shadow-lg"
            >
              <CheckCircle2 className="h-5 w-5" /> Sync Tracker &amp; Continue
            </button>
          )}
        </div>
      )}

      {/* 3. UNIQUE GIFT SWAP (formerly Demographic Pivot) */}
      {chaos.eventId === 'demographic-pivot' && (
        <div className="space-y-3">
          {role === 'player' && myPlayerId ? (
            <div className="space-y-3">
              <div className="text-xs font-bold text-amber-200">
                {pivotSyncedWith
                  ? `✅ Synced Unique Gift Swap with ${state.players[pivotSyncedWith]?.name}!`
                  : 'If you stood up and swapped, tap the person you traded with on the circle below:'}
              </div>

              <SeatingCircle
                state={state}
                phone
                myPlayerId={myPlayerId}
                highlightIds={pivotSyncedWith ? [myPlayerId, pivotSyncedWith] : [myPlayerId]}
                disabledIds={
                  pivotSyncedWith
                    ? state.seatOrder
                    : [myPlayerId, ...state.seatOrder.filter((id) => isPlayerPadlocked(state.players[id]))]
                }
                onSeatClick={(pid) => {
                  if (pivotSyncedWith) return;
                  sfx.pop();
                  setPivotSyncedWith(pid);
                  onPivotSwap?.(pid);
                }}
                centerLabel={pivotSyncedWith ? 'Trade Synced ✓' : 'Tap Trade Partner'}
              />

              {!pivotSyncedWith && (
                <div className="grid grid-cols-2 gap-1.5">
                  {state.seatOrder
                    .filter((id) => id !== myPlayerId && !isPlayerPadlocked(state.players[id]))
                    .map((pid) => (
                      <button
                        key={pid}
                        onClick={() => {
                          sfx.pop();
                          setPivotSyncedWith(pid);
                          onPivotSwap?.(pid);
                        }}
                        className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-xs font-bold hover:border-amber-400"
                      >
                        <PlayerAvatar avatar={state.players[pid]?.avatar || '🎅'} size="xs" />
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
                  Standing players tap their swap partner on their phones to sync the gift tracker.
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
                  className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-6 py-3 font-extrabold text-emerald-950 shadow-lg"
                >
                  <CheckCircle2 className="h-5 w-5" /> Finish Unique Gift Swap
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. HOT POTATO TIMER */}
      {chaos.eventId === 'hot-potato' && (
        <div className="space-y-3">
          {!chaos.bombExploded ? (
            <div className="space-y-3">
              <motion.div
                animate={{ scale: [1, 1.06, 1] }}
                transition={{ repeat: Infinity, duration: 0.45 }}
                className="mx-auto inline-flex items-center gap-3 rounded-2xl bg-red-600/35 border-2 border-red-300/80 px-4 py-2.5 crimson-glow"
              >
                <img
                  src="/art/bomb-3d.jpg"
                  alt="Hot Potato Bomb"
                  className="h-12 w-12 rounded-xl object-cover border border-amber-300 shadow"
                />
                <div className="text-left">
                  <div className="text-[10px] uppercase tracking-widest text-red-200 font-extrabold">
                    Bomb Holder
                  </div>
                  <div className="flex items-center gap-1.5 text-lg font-extrabold text-white">
                    <PlayerAvatar avatar={state.players[chaos.bombHolderId || '']?.avatar || '🎅'} size="xs" />
                    <span>{state.players[chaos.bombHolderId || '']?.name}</span>
                  </div>
                </div>
              </motion.div>

              {/* 2.5s auto-jump progress */}
              <div className="max-w-xs mx-auto">
                <div className="flex justify-between text-[10px] font-bold text-red-200 mb-1">
                  <span>Auto-Jump (2.5s)</span>
                  <span>No physical gifts move yet!</span>
                </div>
                <div className="h-2 w-full rounded-full bg-red-950 overflow-hidden border border-red-500/40">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-red-500 transition-all duration-75"
                    style={{ width: `${holdPct}%` }}
                  />
                </div>
              </div>

              {role === 'player' && myPlayerId && (
                <>
                  <SeatingCircle
                    state={state}
                    phone
                    myPlayerId={myPlayerId}
                    disabledIds={myPlayerId === chaos.bombHolderId ? [myPlayerId] : state.seatOrder}
                    onSeatClick={(pid) => {
                      if (myPlayerId !== chaos.bombHolderId || pid === myPlayerId) return;
                      sfx.pop();
                      onHotPotatoPass?.(pid);
                    }}
                    centerLabel={myPlayerId === chaos.bombHolderId ? 'TAP TO PASS BOMB!' : 'Watch the Bomb!'}
                  />

                  {/* High-visibility pop-up cue underneath the circle whenever YOU hold the bomb */}
                  <AnimatePresence>
                    {myPlayerId === chaos.bombHolderId && (
                      <motion.div
                        key="have-bomb-popup"
                        initial={{ opacity: 0, scale: 0.82, y: 10 }}
                        animate={{ opacity: 1, scale: [1, 1.04, 1], y: 0 }}
                        exit={{ opacity: 0, scale: 0.85, y: 8 }}
                        transition={{
                          opacity: { duration: 0.16 },
                          y: { type: 'spring', stiffness: 420, damping: 24 },
                          scale: { repeat: Infinity, duration: 0.55 },
                        }}
                        className="rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-600 border-2 border-amber-300 px-4 py-3 shadow-[0_0_28px_rgba(239,68,68,0.8)] flex items-center justify-center gap-3"
                      >
                        <img
                          src="/art/bomb-3d.jpg"
                          alt="Bomb"
                          className="h-11 w-11 rounded-xl object-cover border-2 border-amber-200 shadow-md shrink-0 animate-bounce"
                        />
                        <div className="text-left">
                          <div className="font-display text-xl font-extrabold text-white leading-tight drop-shadow">
                            You have the bomb!
                          </div>
                          <div className="text-xs font-extrabold text-amber-200">
                            Tap anyone in the circle above to pass it fast!
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl bg-red-600/30 border-2 border-red-400 p-3">
                <div className="text-2xl font-extrabold text-white">💥 KABOOM!</div>
                <div className="text-xs font-bold text-red-100 mt-0.5">
                  Blown Up: {(chaos.blownUpIds || []).map((id) => state.players[id]?.name).join(', ')}
                </div>
              </div>

              {role === 'player' && myPlayerId && (
                <SeatingCircle
                  state={state}
                  phone
                  myPlayerId={myPlayerId}
                  highlightIds={chaos.blownUpIds || []}
                  centerLabel="Blast Swaps!"
                />
              )}

              <div className="grid grid-cols-1 gap-2 max-w-xl mx-auto">
                {(chaos.bombSwapPairs || []).map(([a, b], i) => (
                  <div
                    key={i}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 font-bold text-xs ${
                      myPlayerId === a || myPlayerId === b
                        ? 'bg-amber-400/25 border-amber-300 text-white'
                        : 'bg-white/5 border-white/15 text-amber-100'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PlayerAvatar avatar={state.players[a]?.avatar || '🎅'} size="xs" />
                      {state.players[a]?.name}
                    </span>
                    <Repeat className="h-4 w-4 text-red-300" />
                    <span className="inline-flex items-center gap-1.5">
                      {state.players[b]?.name}
                      <PlayerAvatar avatar={state.players[b]?.avatar || '🎅'} size="xs" />
                    </span>
                  </div>
                ))}
              </div>

              {role === 'host' && onAckApply && (
                <button
                  onClick={onAckApply}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-amber-500 px-6 py-3 font-extrabold text-white shadow-lg"
                >
                  <CheckCircle2 className="h-5 w-5" /> Apply Blast Swaps &amp; Continue
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. THE PADLOCK */}
      {chaos.eventId === 'padlock' && (
        <div className="space-y-3">
          {chaos.applied && chaos.padlockTargetId ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-amber-500/25 border-2 border-amber-400 p-4 max-w-md mx-auto">
                <Lock className="h-8 w-8 mx-auto text-amber-300 mb-1" />
                <div className="text-lg font-extrabold text-white flex items-center justify-center gap-2">
                  <PlayerAvatar avatar={state.players[chaos.padlockTargetId]?.avatar || '🎅'} size="sm" />
                  <span>{state.players[chaos.padlockTargetId]?.name} is PADLOCKED!</span>
                </div>
                <p className="text-xs text-amber-100/80 mt-1">
                  Immune to steals, swaps, and passes for{' '}
                  {state.roundType === 'shuffle' || state.roundType === 'finale' || state.currentRound >= state.totalRounds
                    ? 'the rest of this round.'
                    : 'the next 2 rounds.'}
                </p>
              </div>
              {role === 'player' && myPlayerId && (
                <SeatingCircle
                  state={state}
                  phone
                  myPlayerId={myPlayerId}
                  highlightIds={[chaos.padlockTargetId]}
                  centerLabel={
                    state.roundType === 'shuffle' || state.roundType === 'finale' || state.currentRound >= state.totalRounds
                      ? 'Locked This Round 🔒'
                      : 'Locked 2 Rounds 🔒'
                  }
                />
              )}
            </div>
          ) : role === 'player' && myPlayerId === chaos.triggeredById ? (
            <div className="space-y-3">
              <div className="text-xs font-extrabold text-amber-200">
                🔒 Tap ANY seat on the circle (yourself or someone else) to Padlock for{' '}
                {state.roundType === 'shuffle' || state.roundType === 'finale' || state.currentRound >= state.totalRounds
                  ? 'this round'
                  : '2 rounds'}:
              </div>
              <SeatingCircle
                state={state}
                phone
                myPlayerId={myPlayerId}
                onSeatClick={(pid) => {
                  sfx.padlockClang();
                  onPadlockSelect?.(pid);
                }}
                centerLabel="Tap Seat to Lock 🔒"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-amber-200/80 animate-pulse">
                Waiting for {state.players[chaos.triggeredById]?.name} to choose a seat to Padlock...
              </div>
              {role === 'player' && myPlayerId && (
                <SeatingCircle state={state} phone myPlayerId={myPlayerId} centerLabel="Padlock Pick..." />
              )}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
