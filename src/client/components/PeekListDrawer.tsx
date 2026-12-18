import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { EyeOff, Unlock, X } from 'lucide-react';
import type { ClientMessage, RoomState } from '../../shared/types';
import { isPlayerLocked, isPlayerPadlocked } from '../../shared/logic';
import { PlayerAvatar } from './PlayerAvatar';
import { MayhemPlaqueHeader, MayhemWoodCardTile, MayhemWoodIconButton } from './MayhemWoodUI';
import { UnwrappingGift3D, WrappedGift3D } from './WrappedGift3D';
import { sfx } from '../lib/sound';

export interface PeekListDrawerProps {
  open: boolean;
  onClose: () => void;
  state: RoomState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export const PeekListDrawer: React.FC<PeekListDrawerProps> = ({
  open,
  onClose,
  state,
  myPlayerId,
  send,
}) => {
  const me = state.players[myPlayerId];
  const peeksAvailable = me?.peeksAvailable ?? 0;
  const peekedIds = me?.peekedGiftIds || [];
  const totalGifts = Object.keys(state.gifts).length;
  const unseenGifts = Object.values(state.gifts)
    .filter((g) => !peekedIds.includes(g.id))
    .sort((a, b) => a.labelNumber - b.labelNumber);

  const [tab, setTab] = useState<'list' | 'use'>(() =>
    peeksAvailable > 0 && unseenGifts.length > 0 ? 'use' : 'list'
  );
  const [holdingGiftId, setHoldingGiftId] = useState<string | null>(null);
  const [justPeekedGiftId, setJustPeekedGiftId] = useState<string | null>(null);

  // Auto-select "Use Peek" when drawer opens with available peeks
  useEffect(() => {
    if (open) {
      setTab(peeksAvailable > 0 && unseenGifts.length > 0 ? 'use' : 'list');
      setHoldingGiftId(null);
      setJustPeekedGiftId(null);
    }
  }, [open]);

  // If player spends their last peek, gently stay on list showing the freshly peeked gift at top
  useEffect(() => {
    if (justPeekedGiftId && peekedIds.includes(justPeekedGiftId)) {
      setTab('list');
    }
  }, [justPeekedGiftId, peekedIds.length]);

  const isActivelyPlayingMiniGame =
    state.phase === 'minigame' &&
    state.miniGame?.stage === 'playing' &&
    state.miniGame.introStage === 'active' &&
    state.miniGame.participantIds.includes(myPlayerId);

  const canSpendPeekNow =
    peeksAvailable > 0 &&
    unseenGifts.length > 0 &&
    state.phase !== 'lobby' &&
    state.phase !== 'big-reveal' &&
    !isActivelyPlayingMiniGame;

  const findHolder = (giftId: string) =>
    Object.values(state.players).find((p) => p.giftId === giftId);

  const secretsMap = state.myPeekedSecrets || {};
  const peekedEntries = peekedIds
    .map((gid) => {
      const gift = state.gifts[gid];
      const secret = secretsMap[gid];
      if (!gift && !secret) return null;
      const holder = findHolder(gid);
      return {
        giftId: gid,
        gift: gift ?? null,
        labelNumber: secret?.labelNumber ?? gift?.labelNumber ?? 0,
        clue: secret?.clue ?? gift?.clue ?? 'Mystery Gift',
        secretContents: secret?.secretContents ?? gift?.secretContents ?? 'Secret Revealed',
        originalOwnerName: secret?.originalOwnerName ?? gift?.originalOwnerName ?? 'Guest',
        wrapColor: gift?.wrapColor ?? '#b91c1c',
        ribbonColor: gift?.ribbonColor ?? '#fbbf24',
        holder,
        isBroughtByMe: gift?.originalOwnerId === myPlayerId,
        isJustPeeked: gid === justPeekedGiftId,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((a, b) => {
      if (a.isJustPeeked && !b.isJustPeeked) return -1;
      if (!a.isJustPeeked && b.isJustPeeked) return 1;
      return a.labelNumber - b.labelNumber;
    });

  const allSeen = totalGifts > 0 && peekedIds.length >= totalGifts;

  const handleUsePeek = (giftId: string) => {
    if (!canSpendPeekNow) return;
    sfx.jingleChime();
    setJustPeekedGiftId(giftId);
    send({ type: 'use-peek', giftId });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="peek-list-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-sm p-3 sm:p-4 select-none"
          onClick={onClose}
        >
          <motion.div
            key="peek-list-panel"
            initial={{ scale: 0.94, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, y: 14, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[940px] h-full max-h-[590px] rounded-[2rem] bg-gradient-to-b from-[#4a2310]/98 via-[#321609]/98 to-[#1f0d05]/98 border-[3px] border-[#f6c453] shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_2px_0_rgba(255,235,190,0.35)] flex flex-col overflow-hidden"
          >
            {/* Top Snow-Capped Wood Header */}
            <div className="shrink-0 px-4 pt-3.5 pb-2.5 border-b border-amber-300/25 flex items-center justify-between gap-3 bg-black/20">
              <div className="flex items-center gap-3 min-w-0">
                <MayhemPlaqueHeader tone="wood" size="sm">
                  <img
                    src="/art/ui/game-kit/badge-peek-glass-3d.png"
                    alt=""
                    className="h-4 w-4 object-contain shrink-0"
                  />
                  <span>My Peek List</span>
                </MayhemPlaqueHeader>
                <span className="rounded-full bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-xs font-extrabold text-amber-100 whitespace-nowrap">
                  {peekedIds.length} / {totalGifts} Seen
                </span>
                {allSeen && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-yellow-200 px-2.5 py-0.5 text-[11px] font-black text-amber-950 shadow whitespace-nowrap">
                    <img src="/art/ui/game-kit/badge-peek-glass-3d.png" alt="" className="h-3.5 w-3.5 object-contain" />
                    <span>All-Knowing Elf!</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Mode Tabs */}
                <div className="flex rounded-xl bg-black/40 border border-amber-300/30 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      sfx.pop();
                      setTab('list');
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-extrabold transition cursor-pointer ${
                      tab === 'list'
                        ? 'bg-gradient-to-b from-[#1e9e3f] to-[#0e5f23] text-white shadow'
                        : 'text-amber-100/75 hover:text-white'
                    }`}
                  >
                    Notebook ({peekedEntries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.pop();
                      setJustPeekedGiftId(null);
                      setTab('use');
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-extrabold transition cursor-pointer inline-flex items-center gap-1 ${
                      tab === 'use'
                        ? 'bg-gradient-to-b from-amber-400 to-amber-600 text-amber-950 shadow'
                        : peeksAvailable > 0 && unseenGifts.length > 0
                          ? 'text-amber-200 animate-pulse'
                          : 'text-amber-100/60 hover:text-white'
                    }`}
                  >
                    <img
                      src="/art/ui/game-kit/badge-peek-glass-3d.png"
                      alt=""
                      className="h-3.5 w-3.5 object-contain shrink-0"
                    />
                    <span>Use Peek {peeksAvailable > 0 ? `(+${peeksAvailable})` : '(0)'}</span>
                  </button>
                </div>

                <MayhemWoodIconButton
                  type="button"
                  size="sm"
                  onClick={() => {
                    sfx.pop();
                    onClose();
                  }}
                  aria-label="Close Peek List"
                >
                  <X className="h-4 w-4 stroke-[3]" />
                </MayhemWoodIconButton>
              </div>
            </div>

            {/* Body Content */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
              {tab === 'use' ? (
                <div className="space-y-3">
                  {allSeen ? (
                    <div className="rounded-2xl bg-amber-400/15 border-2 border-amber-300/60 p-5 text-center space-y-2">
                      <div className="flex items-center justify-center gap-3">
                        <img src="/art/ui/game-kit/badge-peek-glass-3d.png" alt="" className="h-10 w-10 object-contain drop-shadow" />
                        <img src="/art/ui/game-kit/badge-shield-3d.png" alt="" className="h-10 w-10 object-contain drop-shadow" />
                      </div>
                      <h3 className="font-display text-xl font-black text-amber-200">
                        You&apos;ve Seen Every Single Gift!
                      </h3>
                      <p className="text-xs font-semibold text-amber-50/85 max-w-md mx-auto">
                        Any extra Peeks you win from mini-games now automatically grant you a{' '}
                        <strong className="text-sky-200">1-Round Safe Shield</strong> so nobody can steal your present!
                      </p>
                    </div>
                  ) : peeksAvailable <= 0 ? (
                    <div className="rounded-2xl bg-black/30 border border-amber-200/25 p-6 text-center space-y-2">
                      <img
                        src="/art/sneak-peek-elf.png"
                        alt="Sneak Peek Elf"
                        className="mx-auto h-20 w-20 object-contain drop-shadow"
                      />
                      <h3 className="font-display text-lg font-black text-amber-100">
                        No Peeks Available Right Now
                      </h3>
                      <p className="text-xs font-semibold text-amber-100/75 max-w-md mx-auto">
                        Win a Main Event, Side Pod, or Top-25% Bounty Mini-Game to earn{' '}
                        <strong className="text-amber-300">+1 Secret Gift Peek</strong> anytime without pausing the party!
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-400/15 border border-amber-300/50 px-3.5 py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src="/art/sneak-peek-elf.png"
                            alt=""
                            className="h-9 w-9 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-black text-amber-200">
                              Tap Any Unseen Gift to Secretly Peek ({peeksAvailable} Left)
                            </div>
                            <div className="text-[11px] font-semibold text-amber-50/80 truncate">
                              {isActivelyPlayingMiniGame
                                ? 'Finish this mini-game first to spend your Peek!'
                                : 'Private & instant — never pauses the room! Saved automatically to your Notebook.'}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {unseenGifts.map((gift) => {
                          const holder = findHolder(gift.id);
                          const padlocked = isPlayerPadlocked(holder);
                          const shielded = (holder?.safeShieldRounds ?? 0) > 0;
                          const locked = isPlayerLocked(holder);
                          return (
                            <motion.button
                              key={gift.id}
                              type="button"
                              disabled={!canSpendPeekNow}
                              whileHover={canSpendPeekNow ? { scale: 1.02, y: -1 } : {}}
                              whileTap={canSpendPeekNow ? { scale: 0.96 } : {}}
                              onClick={() => handleUsePeek(gift.id)}
                              className="relative rounded-2xl bg-gradient-to-b from-[#5d2e14]/92 to-[#361809]/96 border-2 border-amber-300/55 hover:border-amber-200 p-2.5 text-left flex flex-col gap-2 shadow-lg transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <WrappedGift3D
                                  gift={gift}
                                  padlockRounds={holder?.padlockRoundsLeft ?? 0}
                                  shielded={shielded}
                                  size="sm"
                                />
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/55 px-2 py-0.5 text-[10px] font-black text-amber-100">
                                  <img
                                    src="/art/ui/game-kit/badge-peek-glass-3d.png"
                                    alt=""
                                    className="h-3.5 w-3.5 object-contain"
                                  />
                                  <span>Peek</span>
                                </span>
                              </div>

                              <div className="text-xs font-extrabold text-amber-50 truncate">
                                &ldquo;{gift.clue}&rdquo;
                              </div>

                              {holder && (
                                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/10">
                                  <span className="inline-flex items-center gap-1.5 min-w-0">
                                    <PlayerAvatar avatar={holder.avatar} size="xs" />
                                    <span className="text-[11px] font-bold text-amber-100/90 truncate">
                                      {holder.id === myPlayerId ? 'You' : holder.name}
                                    </span>
                                  </span>
                                  {locked && (
                                    <img
                                      src={
                                        padlocked
                                          ? '/art/ui/game-kit/badge-padlock-3d.png'
                                          : '/art/ui/game-kit/badge-shield-3d.png'
                                      }
                                      alt="Protected"
                                      className="h-4 w-4 object-contain shrink-0"
                                    />
                                  )}
                                </div>
                              )}
                            </motion.button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-amber-200/85 px-1">
                    <span className="inline-flex items-center gap-1.5">
                      <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                      Hold any <strong className="text-amber-100">Hold to Lift Lid</strong> button to reveal privately (auto-closes on release!)
                    </span>
                    <span className="text-emerald-300 font-extrabold">Live Holders Synced</span>
                  </div>

                  {peekedEntries.length === 0 ? (
                    <div className="rounded-2xl bg-black/30 border border-amber-200/20 p-6 text-center text-xs font-bold text-amber-100/75">
                      No gifts peeked yet! Win mini-games to uncover mystery gifts.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {peekedEntries.map((entry) => {
                        const isRevealed = holdingGiftId === entry.giftId;
                        const holder = entry.holder;
                        const holderPadlocked = isPlayerPadlocked(holder);
                        const holderShielded = (holder?.safeShieldRounds ?? 0) > 0;
                        const holderLocked = isPlayerLocked(holder);
                        const heldByMe = holder?.id === myPlayerId;

                        return (
                          <MayhemWoodCardTile
                            key={entry.giftId}
                            selected={entry.isJustPeeked}
                            className="p-3 flex flex-col gap-2"
                          >
                            {/* Top Row: 3D Lift-Lid Gift + Badges + Live Lock Status */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UnwrappingGift3D
                                  gift={entry.gift}
                                  unwrapped={isRevealed}
                                  size="sm"
                                />
                                <div className="flex flex-wrap items-center gap-1 min-w-0">
                                  <span className="font-display text-sm font-black text-amber-100">
                                    Gift #{entry.labelNumber}
                                  </span>
                                  {entry.isJustPeeked && (
                                    <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[9px] font-black uppercase text-amber-950 shrink-0">
                                      New!
                                    </span>
                                  )}
                                  {entry.isBroughtByMe && (
                                    <span className="rounded-full bg-white/12 border border-white/25 px-2 py-0.5 text-[9px] font-extrabold text-amber-100 shrink-0">
                                      You Brought
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Live Lock Pill */}
                              {holderPadlocked ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 shrink-0">
                                  <img src="/art/ui/game-kit/badge-padlock-3d.png" alt="" className="h-3.5 w-3.5 object-contain" />
                                  <span>Padlocked</span>
                                </span>
                              ) : holderShielded ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/25 border border-sky-300 px-2 py-0.5 text-[10px] font-extrabold text-sky-200 shrink-0">
                                  <img src="/art/ui/game-kit/badge-shield-3d.png" alt="" className="h-3.5 w-3.5 object-contain" />
                                  <span>Shielded</span>
                                </span>
                              ) : holderLocked ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/25 border border-sky-300 px-2 py-0.5 text-[10px] font-extrabold text-sky-100 shrink-0">
                                  <img src="/art/ui/game-kit/badge-padlock-3d.png" alt="" className="h-3.5 w-3.5 object-contain" />
                                  <span>Locked</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-200 shrink-0">
                                  <Unlock className="h-2.5 w-2.5" /> Unlocked
                                </span>
                              )}
                            </div>

                            {/* Live Current Holder Line */}
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {holder && <PlayerAvatar avatar={holder.avatar} size="xs" />}
                                <span className="font-bold text-amber-100 truncate">
                                  Now held by:{' '}
                                  <strong className={heldByMe ? 'text-emerald-300' : 'text-white'}>
                                    {heldByMe ? 'YOU' : holder?.name || 'Unknown'}
                                  </strong>
                                </span>
                              </div>
                              <span className="text-[10px] font-semibold text-amber-200/70 truncate max-w-[125px]">
                                &ldquo;{entry.clue}&rdquo;
                              </span>
                            </div>

                            {/* Hold-to-Reveal Secret Strip */}
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-black/45 border border-amber-200/25 px-2.5 py-2">
                              <div className="min-w-0 flex-1">
                                <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300/75">
                                  Secret Inside
                                </div>
                                <div
                                  className={`text-sm font-black transition-[filter] duration-150 truncate ${
                                    isRevealed
                                      ? 'text-amber-100 blur-0'
                                      : 'text-amber-100/70 blur-[7px] select-none pointer-events-none'
                                  }`}
                                >
                                  {entry.secretContents}
                                </div>
                              </div>

                              <button
                                type="button"
                                onPointerDown={(e) => {
                                  e.preventDefault();
                                  sfx.pop();
                                  setHoldingGiftId(entry.giftId);
                                }}
                                onPointerUp={() => setHoldingGiftId(null)}
                                onPointerLeave={() => setHoldingGiftId(null)}
                                onPointerCancel={() => setHoldingGiftId(null)}
                                onContextMenu={(e) => e.preventDefault()}
                                className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black transition touch-none select-none cursor-pointer ${
                                  isRevealed
                                    ? 'bg-amber-300 border-white text-amber-950 scale-95'
                                    : 'bg-gradient-to-b from-[#6e3819] to-[#43200c] border-amber-300/65 text-amber-100 hover:brightness-110'
                                }`}
                              >
                                <img
                                  src="/art/ui/game-kit/badge-peek-glass-3d.png"
                                  alt=""
                                  className="h-3.5 w-3.5 object-contain shrink-0"
                                />
                                <span>{isRevealed ? 'Viewing' : 'Hold to Lift'}</span>
                              </button>
                            </div>
                          </MayhemWoodCardTile>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
