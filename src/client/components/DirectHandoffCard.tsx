import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Repeat, Timer } from 'lucide-react';
import type { ClientMessage, RoomState } from '../../shared/types';
import { PlayerAvatar } from './PlayerAvatar';
import { MayhemPlaqueHeader, MayhemWoodButton, MayhemWoodCardTile } from './MayhemWoodUI';
import { WrappedGift3D } from './WrappedGift3D';
import { sfx } from '../lib/sound';

export interface DirectHandoffCardProps {
  state: RoomState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export const DirectHandoffCard: React.FC<DirectHandoffCardProps> = ({
  state,
  myPlayerId,
  send,
}) => {
  const handoff = state.pendingHandoffs?.[myPlayerId];
  const gate = state.continueGate;
  const frozen = Boolean(state.pausedBy);
  const [secsLeft, setSecsLeft] = useState(0);

  useEffect(() => {
    if (!gate) {
      setSecsLeft(0);
      return;
    }
    const baseMs = gate.pausedRemainingMs ?? gate.remainingMs ?? gate.durationSec * 1000;
    if (frozen) {
      setSecsLeft(Math.max(0, Math.ceil(baseMs / 1000)));
      return;
    }
    const started = performance.now();
    const tick = () => {
      const rem = Math.max(0, baseMs - (performance.now() - started));
      setSecsLeft(Math.max(0, Math.ceil(rem / 1000)));
    };
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [gate?.gateId, gate?.remainingMs, gate?.pausedRemainingMs, gate?.durationSec, frozen]);

  if (!handoff) return null;

  const confirmedIds = state.handoffConfirmedIds || [];
  const requiredIds = state.handoffRequiredIds || [];
  const haveConfirmed = confirmedIds.includes(myPlayerId);
  const confirmedRequiredCount = requiredIds.filter((id) => confirmedIds.includes(id)).length;
  const giveGift = handoff.giveGiftId ? state.gifts[handoff.giveGiftId] : undefined;
  const receiveGift = handoff.receiveGiftId ? state.gifts[handoff.receiveGiftId] : undefined;
  const giveToPlayer = handoff.giveToId ? state.players[handoff.giveToId] : undefined;
  const receiveFromPlayer = handoff.receiveFromId ? state.players[handoff.receiveFromId] : undefined;

  const handleConfirm = () => {
    if (haveConfirmed || frozen) return;
    sfx.jingleChime();
    send({ type: 'confirm-handoff' });
  };

  if (handoff.kind === 'hold') {
    const holdPadlocked = Boolean(state.players[myPlayerId]?.padlockRoundsLeft);
    return (
      <MayhemWoodCardTile className="h-full w-full p-4 sm:p-5 flex flex-col items-center justify-between text-center">
        <MayhemPlaqueHeader tone="wood" size="sm">
          <img src="/art/ui/game-kit/badge-padlock-3d.png" alt="" className="h-4 w-4 object-contain" />
          <span>Hold Tight!</span>
        </MayhemPlaqueHeader>

        <div className="my-auto flex flex-col items-center gap-2.5 py-2">
          <WrappedGift3D
            gift={giveGift}
            fallbackIndex={(handoff.giveGiftNumber ?? 1) - 1}
            padlockRounds={holdPadlocked ? 1 : 0}
            size="lg"
          />
          <h3 className="font-display text-2xl sm:text-3xl font-black text-amber-100 leading-tight">
            Keep Gift #{handoff.giveGiftNumber ?? giveGift?.labelNumber ?? '?'}
          </h3>
          <p className="text-xs sm:text-sm font-bold text-amber-100/80 max-w-md">
            Your gift isn&apos;t moving this turn — sit back while the other players hand off their presents!
          </p>
        </div>

        <div className="w-full rounded-xl bg-black/40 border border-amber-300/35 px-3.5 py-2 flex items-center justify-between text-xs font-extrabold text-amber-200">
          <span>
            {requiredIds.length > 0
              ? `Swaps confirmed: ${confirmedRequiredCount} / ${requiredIds.length}`
              : 'Syncing swaps…'}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums text-amber-300">
            <Timer className="h-3.5 w-3.5" /> {frozen ? 'PAUSED' : `${secsLeft}s`}
          </span>
        </div>
      </MayhemWoodCardTile>
    );
  }

  if (handoff.kind === 'swap') {
    const partnerName = handoff.giveToName || giveToPlayer?.name || 'Partner';
    const partnerAvatar = handoff.giveToAvatar || giveToPlayer?.avatar || '🎅';
    const partnerNum = giveToPlayer?.playerNumber;

    return (
      <MayhemWoodCardTile
        selected
        className="h-full w-full p-4 flex flex-col justify-between gap-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <MayhemPlaqueHeader tone="red" size="sm">
            <Repeat className="h-4 w-4 text-amber-200" />
            <span>Gift Swap!</span>
          </MayhemPlaqueHeader>
          <span className="inline-flex items-center gap-1 rounded-full bg-black/45 border border-amber-300/45 px-2.5 py-1 text-xs font-extrabold text-amber-200 tabular-nums">
            <Timer className="h-3.5 w-3.5" /> {frozen ? 'PAUSED' : `${secsLeft}s`}
          </span>
        </div>

        {/* Hero Partner & Gift Boxes Swap Row */}
        <div className="flex-1 flex flex-col items-center justify-center gap-2.5 rounded-2xl bg-black/30 border border-amber-200/25 px-4 py-2.5">
          <div className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-300">
            Swap Physical Gifts Directly With
          </div>

          <div className="flex items-center justify-center gap-4">
            <div className="relative flex flex-col items-center">
              <div className="relative">
                <PlayerAvatar avatar={partnerAvatar} size="lg" className="border-amber-300 ring-2 ring-amber-300/60" />
                {partnerNum && (
                  <span className="absolute -top-1.5 -left-1.5 rounded-full bg-red-700 border border-amber-200 px-1.5 py-0.5 text-[10px] font-black text-white shadow">
                    P{partnerNum}
                  </span>
                )}
              </div>
              <div className="mt-1 font-display text-xl sm:text-2xl font-black text-white leading-none">
                {partnerName}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex flex-col items-center gap-1">
                <WrappedGift3D
                  gift={giveGift}
                  fallbackIndex={(handoff.giveGiftNumber ?? 1) - 1}
                  size="md"
                  showHotBadge={false}
                />
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-200">
                  Give #{handoff.giveGiftNumber ?? '?'}
                </span>
              </div>
              <Repeat className="h-5 w-5 text-amber-300 shrink-0" />
              <div className="flex flex-col items-center gap-1">
                <WrappedGift3D
                  gift={receiveGift}
                  fallbackIndex={(handoff.receiveGiftNumber ?? 2) - 1}
                  size="md"
                  showHotBadge={false}
                />
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200">
                  Get #{handoff.receiveGiftNumber ?? '?'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 1-Tap Confirmation CTA */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-extrabold text-amber-200/85">
            {requiredIds.length > 0
              ? `${confirmedRequiredCount}/${requiredIds.length} swapped`
              : 'Tap once swapped'}
          </span>
          {haveConfirmed ? (
            <div className="flex-1 rounded-2xl bg-emerald-500/25 border-2 border-emerald-400 py-2.5 px-4 text-center text-sm font-black text-emerald-100 flex items-center justify-center gap-2">
              <CheckCircle2 className="h-4 w-4" /> Confirmed! Waiting for others…
            </div>
          ) : (
            <MayhemWoodButton
              type="button"
              variant="green"
              size="md"
              showSnow={false}
              disabled={frozen}
              onClick={handleConfirm}
              className="flex-1 py-2.5 text-base"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Got Gift #{handoff.receiveGiftNumber ?? ''}!</span>
            </MayhemWoodButton>
          )}
        </div>
      </MayhemWoodCardTile>
    );
  }

  // kind === 'chain' (Sleigh-Chain Scramble: 2-Column GIVE -> & <- RECEIVE)
  return (
    <MayhemWoodCardTile
      selected
      className="h-full w-full p-3.5 sm:p-4 flex flex-col justify-between gap-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <MayhemPlaqueHeader tone="wood" size="sm">
          <Repeat className="h-4 w-4 text-amber-200" />
          <span>Sleigh-Chain Handoff</span>
        </MayhemPlaqueHeader>
        <span className="inline-flex items-center gap-1 rounded-full bg-black/45 border border-amber-300/45 px-2.5 py-1 text-xs font-extrabold text-amber-200 tabular-nums">
          <Timer className="h-3.5 w-3.5" /> {frozen ? 'PAUSED' : `${secsLeft}s`}
        </span>
      </div>

      {/* 2-Column GIVE & RECEIVE Panels */}
      <div className="flex-1 grid grid-cols-2 gap-2.5 min-h-0">
        {/* GIVE Panel */}
        <div className="rounded-2xl bg-gradient-to-b from-rose-950/75 to-[#2a0b0e]/85 border-2 border-rose-400/55 p-2.5 flex flex-col items-center justify-center gap-1.5 text-center shadow-inner">
          <div className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 border border-rose-300/50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-200">
            Give #{handoff.giveGiftNumber ?? '?'} <ArrowRight className="h-3 w-3" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <WrappedGift3D
              gift={giveGift}
              fallbackIndex={(handoff.giveGiftNumber ?? 1) - 1}
              size="sm"
              showHotBadge={false}
            />
            <div className="relative">
              <PlayerAvatar
                avatar={handoff.giveToAvatar || giveToPlayer?.avatar || '🎅'}
                size="md"
                className="border-rose-300"
              />
              {giveToPlayer?.playerNumber && (
                <span className="absolute -top-1 -left-1.5 rounded-full bg-red-700 border border-amber-200 px-1 text-[9px] font-black text-white">
                  P{giveToPlayer.playerNumber}
                </span>
              )}
            </div>
          </div>
          <div className="font-display text-base sm:text-lg font-black text-white leading-tight truncate max-w-full">
            {handoff.giveToName || giveToPlayer?.name || 'Partner'}
          </div>
        </div>

        {/* RECEIVE Panel */}
        <div className="rounded-2xl bg-gradient-to-b from-emerald-950/75 to-[#072617]/85 border-2 border-emerald-400/55 p-2.5 flex flex-col items-center justify-center gap-1.5 text-center shadow-inner">
          <div className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-300/50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-200">
            <ArrowLeft className="h-3 w-3" /> Get #{handoff.receiveGiftNumber ?? '?'}
          </div>
          <div className="flex items-center justify-center gap-2">
            <WrappedGift3D
              gift={receiveGift}
              fallbackIndex={(handoff.receiveGiftNumber ?? 2) - 1}
              size="sm"
              showHotBadge={false}
            />
            <div className="relative">
              <PlayerAvatar
                avatar={handoff.receiveFromAvatar || receiveFromPlayer?.avatar || '🎅'}
                size="md"
                className="border-emerald-300"
              />
              {receiveFromPlayer?.playerNumber && (
                <span className="absolute -top-1 -left-1.5 rounded-full bg-emerald-700 border border-amber-200 px-1 text-[9px] font-black text-white">
                  P{receiveFromPlayer.playerNumber}
                </span>
              )}
            </div>
          </div>
          <div className="font-display text-base sm:text-lg font-black text-white leading-tight truncate max-w-full">
            {handoff.receiveFromName || receiveFromPlayer?.name || 'Partner'}
          </div>
        </div>
      </div>

      {/* Bottom 1-Tap Confirmation CTA */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-extrabold text-amber-200/85">
          {requiredIds.length > 0
            ? `${confirmedRequiredCount}/${requiredIds.length} confirmed`
            : 'Tap once received'}
        </span>
        {haveConfirmed ? (
          <div className="flex-1 rounded-2xl bg-emerald-500/25 border-2 border-emerald-400 py-2 px-4 text-center text-sm font-black text-emerald-100 flex items-center justify-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> Got Gift #{handoff.receiveGiftNumber ?? ''}! Waiting…
          </div>
        ) : (
          <MayhemWoodButton
            type="button"
            variant="green"
            size="md"
            showSnow={false}
            disabled={frozen}
            onClick={handleConfirm}
            className="flex-1 py-2 text-base"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Got Gift #{handoff.receiveGiftNumber ?? ''}!</span>
          </MayhemWoodButton>
        )}
      </div>
    </MayhemWoodCardTile>
  );
};
