import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Shield, Bomb, GripVertical, Gift as GiftIcon } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { isPlayerLocked } from '../../shared/logic';
import { PlayerAvatar } from './PlayerAvatar';

interface SeatingCircleProps {
  state: RoomState;
  interactiveReorder?: boolean;
  onReorder?: (newOrder: string[]) => void;
  highlightIds?: string[];
  onSeatClick?: (playerId: string) => void;
  compact?: boolean;
}

export function SeatingCircle({
  state,
  interactiveReorder = false,
  onReorder,
  highlightIds = [],
  onSeatClick,
  compact = false,
}: SeatingCircleProps) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const seats = state.seatOrder;
  const count = seats.length;

  const swapOrder = (from: number, to: number) => {
    if (from === to || !onReorder) return;
    const next = [...seats];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onReorder(next);
  };

  const handleSeatInteraction = (idx: number, pid: string) => {
    if (onSeatClick) {
      onSeatClick(pid);
      return;
    }
    if (!interactiveReorder) return;
    if (selectedIdx === null) {
      setSelectedIdx(idx);
    } else {
      swapOrder(selectedIdx, idx);
      setSelectedIdx(null);
    }
  };

  const radius = compact ? 38 : 41;

  const coords: Record<string, { x: number; y: number }> = {};
  seats.forEach((pid, i) => {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
    coords[pid] = {
      x: 50 + radius * Math.cos(angle),
      y: 50 + radius * Math.sin(angle),
    };
  });

  let lines: Array<{ from: string; to: string; color: string }> = [];
  if (state.phase === 'chaos' && state.chaos) {
    if (state.chaos.eventId === 'cross-fire' && state.chaos.pairs) {
      lines = state.chaos.pairs.map(([a, b]) => ({ from: a, to: b, color: '#fbbf24' }));
    } else if (state.chaos.eventId === 'conveyor-belt' && state.chaos.passMap) {
      lines = Object.entries(state.chaos.passMap).map(([from, to]) => ({
        from,
        to,
        color: '#34d399',
      }));
    } else if (state.chaos.eventId === 'hot-potato' && state.chaos.bombSwapPairs) {
      lines = state.chaos.bombSwapPairs.map(([a, b]) => ({ from: a, to: b, color: '#f87171' }));
    }
  }

  return (
    <div
      className={`relative mx-auto select-none aspect-square ${
        compact
          ? 'h-[min(46dvh,320px)] w-[min(46dvh,320px)]'
          : 'h-[min(71dvh,56vw,640px)] w-[min(71dvh,56vw,640px)]'
      }`}
    >
      {/* 3D Stylized Braided Holiday Rug + Wrapped Presents + White Elephant Plush Centerpiece */}
      <div className="pointer-events-none absolute inset-[13%] rounded-full overflow-hidden border-4 border-amber-200/50 shadow-[0_20px_50px_rgba(0,0,0,0.65),inset_0_0_24px_rgba(255,235,175,0.28)]">
        <img
          src="/art/bg-rug-center.jpg"
          alt="White Elephant Gift Pile"
          className="h-full w-full object-cover scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#051412]/70 via-transparent to-[#051412]/25" />
      </div>

      {/* Bottom Pill Status Badge on the Rug */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[17%] flex justify-center z-10">
        <div className="wood-sign rounded-full px-4 py-1 text-center">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-200">
            {count === 0
              ? 'Scan QR to Join the Circle'
              : state.phase === 'lobby'
                ? `${count} Players Seated`
                : `Round ${state.currentRound}/${state.totalRounds} · ${count} Gifts`}
          </div>
        </div>
      </div>

      {/* Connecting SVG arrows for swaps/passes */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full z-10" viewBox="0 0 100 100">
        <defs>
          <marker id="arrowGold" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
          </marker>
          <marker id="arrowGreen" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
          </marker>
        </defs>
        {lines.map((l, idx) => {
          const p1 = coords[l.from];
          const p2 = coords[l.to];
          if (!p1 || !p2) return null;
          return (
            <line
              key={idx}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={l.color}
              strokeWidth="1.05"
              strokeDasharray="2.2 1.4"
              opacity="0.92"
              markerEnd={l.color === '#34d399' ? 'url(#arrowGreen)' : 'url(#arrowGold)'}
            />
          );
        })}
      </svg>

      {/* 3D Stylized Character Seats around the circle */}
      {seats.map((pid, idx) => {
        const player = state.players[pid];
        if (!player) return null;
        const gift = state.gifts[player.giftId];
        const pos = coords[pid];
        const isActive =
          state.activePlayerId === pid ||
          highlightIds.includes(pid) ||
          state.announcement?.participantIds.includes(pid) ||
          state.miniGame?.participantIds.includes(pid);
        const hasBomb =
          state.phase === 'chaos' &&
          state.chaos?.eventId === 'hot-potato' &&
          state.chaos.bombHolderId === pid;
        const isBlownUp =
          state.phase === 'chaos' &&
          state.chaos?.eventId === 'hot-potato' &&
          state.chaos.blownUpIds?.includes(pid);
        const padlocked = player.padlockRoundsLeft > 0;
        const locked = isPlayerLocked(player);
        const isSelected = selectedIdx === idx;

        return (
          <motion.div
            key={pid}
            layout
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            style={{
              left: `${pos.x}%`,
              top: `${pos.y}%`,
            }}
            draggable={interactiveReorder}
            onDragStart={() => setDragIdx(idx)}
            onDragOver={(e: React.DragEvent) => {
              if (interactiveReorder) e.preventDefault();
            }}
            onDrop={() => {
              if (interactiveReorder && dragIdx !== null) {
                swapOrder(dragIdx, idx);
                setDragIdx(null);
              }
            }}
            onClick={() => handleSeatInteraction(idx, pid)}
            className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center ${
              interactiveReorder || onSeatClick ? 'cursor-pointer' : ''
            }`}
          >
            <div
              className={`relative rounded-full p-1 transition-all ${
                hasBomb || isBlownUp
                  ? 'bg-red-500 scale-110 crimson-glow animate-pulse'
                  : isSelected
                    ? 'bg-emerald-400 scale-110 ring-4 ring-emerald-300/60'
                    : isActive
                      ? 'bg-gradient-to-b from-amber-200 to-amber-500 scale-110 gold-glow'
                      : 'bg-gradient-to-b from-amber-200/75 to-amber-700/80 shadow-[0_8px_18px_rgba(0,0,0,0.55)]'
              }`}
            >
              <PlayerAvatar
                avatar={player.avatar}
                size={compact ? 'md' : 'lg'}
                className="border-0 shadow-none"
              />

              {/* Seat index pill */}
              <span className="absolute -top-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-b from-red-500 to-red-800 border border-amber-200 text-[10px] font-extrabold text-white shadow">
                {idx + 1}
              </span>

              {/* Lock / Shield / Bomb indicators */}
              {hasBomb && (
                <span className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-red-600 border-2 border-amber-200 text-white shadow-lg animate-bounce">
                  <Bomb className="h-4 w-4" />
                </span>
              )}
              {!hasBomb && locked && (
                <span
                  title={padlocked ? `Padlocked (${player.padlockRoundsLeft} rounds)` : 'Locked this round'}
                  className={`absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/60 text-white shadow-md ${
                    padlocked ? 'bg-amber-500' : 'bg-sky-500'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                </span>
              )}
              {player.groupAvoidPingsLeft > 0 && (
                <span
                  title="Group Avoid Shield Active"
                  className="absolute -bottom-1 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 border border-white/60 text-white"
                >
                  <Shield className="h-3 w-3" />
                </span>
              )}
              {interactiveReorder && (
                <span className="absolute -bottom-1 -left-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-700 text-emerald-100">
                  <GripVertical className="h-2.5 w-2.5" />
                </span>
              )}
            </div>

            {/* Name & Glossy 3D Gift Tag */}
            <div className="mt-1 flex flex-col items-center">
              <span className="max-w-[104px] truncate rounded-full bg-[#06181a]/95 border border-amber-200/40 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-50 shadow-md">
                {player.name}
                {player.isBot ? ' 🤖' : ''}
              </span>

              {gift && (
                <div
                  className="mt-0.5 flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold text-white shadow-[0_3px_8px_rgba(0,0,0,0.45)] border border-white/30"
                  style={{ backgroundColor: gift.wrapColor }}
                >
                  <GiftIcon className="h-2.5 w-2.5 shrink-0" style={{ color: gift.ribbonColor }} />
                  <span className="max-w-[84px] truncate">
                    #{gift.labelNumber} {gift.clue}
                  </span>
                </div>
              )}

              {padlocked && (
                <span className="mt-0.5 rounded bg-amber-500/90 px-1.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-950">
                  Padlocked ({player.padlockRoundsLeft}r)
                </span>
              )}
              {!player.connected && !player.isBot && (
                <span className="text-[9px] text-rose-300 font-bold">Reconnecting…</span>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
