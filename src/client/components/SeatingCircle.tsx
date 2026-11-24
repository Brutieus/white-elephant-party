import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Shield, Sparkles, Bomb, GripVertical, Gift as GiftIcon } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { isPlayerLocked } from '../../shared/logic';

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

  const radius = compact ? 37 : 40; // percentage from center

  // Compute seat coordinates for SVG swap lines
  const coords: Record<string, { x: number; y: number }> = {};
  seats.forEach((pid, i) => {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
    coords[pid] = {
      x: 50 + radius * Math.cos(angle),
      y: 50 + radius * Math.sin(angle),
    };
  });

  // Active pairs to draw connecting lines (Cross-Fire, Conveyor, Hot Potato swaps, or recent swap animation)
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
  } else if (state.lastSwapAnimation && Date.now() - state.lastSwapAnimation.id < 9999999) {
    // Only display active pairs if swap happened recently in current turn
  }

  return (
    <div
      className={`relative mx-auto select-none ${
        compact ? 'h-[320px] w-[320px]' : 'h-[470px] w-[470px] xl:h-[540px] xl:w-[540px]'
      }`}
    >
      {/* Cozy Braided Holiday Rug & Gift Pile Center */}
      <div className="pointer-events-none absolute inset-[13%] rounded-full braided-rug border-4 border-amber-300/35 shadow-[inset_0_0_55px_rgba(0,0,0,0.6),0_15px_35px_rgba(0,0,0,0.45)]" />

      {/* Center Emblem */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-16">
        {count === 0 ? (
          <div className="rounded-3xl bg-[#071612]/85 border border-amber-300/35 px-5 py-4 text-amber-100/85 shadow-xl">
            <div className="text-4xl mb-1">🎁🎄🎁</div>
            <p className="text-xs font-bold">Scan the QR code to pull up a chair!</p>
          </div>
        ) : (
          <div className="rounded-full bg-[#091c17]/90 border-2 border-amber-300/45 px-5 py-3.5 shadow-2xl backdrop-blur-md">
            <div className="text-2xl leading-none mb-1">🎁🐘🎁</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-extrabold">
              {state.phase === 'lobby'
                ? 'Seating Circle'
                : `Round ${state.currentRound}/${state.totalRounds}`}
            </div>
            <div className="font-display text-base font-extrabold text-amber-50 leading-tight mt-0.5">
              {count} Gifts in Play
            </div>
            {interactiveReorder && (
              <div className="text-[10px] text-emerald-300 mt-1">
                Drag or tap two seats to reorder
              </div>
            )}
          </div>
        )}
      </div>

      {/* Connecting SVG arrows for swaps/passes */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100">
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
              strokeWidth="0.85"
              strokeDasharray="2 1.4"
              opacity="0.85"
              markerEnd={l.color === '#34d399' ? 'url(#arrowGreen)' : 'url(#arrowGold)'}
            />
          );
        })}
      </svg>

      {/* Player Seats around the circle */}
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
            className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center ${
              interactiveReorder || onSeatClick ? 'cursor-pointer' : ''
            }`}
          >
            <div
              className={`relative flex items-center justify-center rounded-full border-2 transition-all ${
                compact ? 'h-12 w-12 text-2xl' : 'h-16 w-16 text-3xl'
              } ${
                hasBomb || isBlownUp
                  ? 'border-red-400 bg-red-600/40 scale-110 crimson-glow animate-pulse'
                  : isSelected
                    ? 'border-emerald-300 bg-emerald-600/40 scale-110 ring-4 ring-emerald-400/40'
                    : isActive
                      ? 'border-amber-300 bg-amber-500/30 scale-110 gold-glow'
                      : 'border-amber-200/35 bg-[#102b23]/95'
              }`}
              style={{ boxShadow: isActive ? undefined : `0 6px 18px rgba(0,0,0,0.45)` }}
            >
              <span>{player.avatar}</span>

              {/* Seat index pill */}
              <span className="absolute -top-1.5 -left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#091a15] border border-amber-300/40 text-[10px] font-bold text-amber-200">
                {idx + 1}
              </span>

              {/* Lock / Shield / Bomb indicators */}
              {hasBomb && (
                <span className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-white shadow-lg animate-bounce">
                  <Bomb className="h-4 w-4" />
                </span>
              )}
              {!hasBomb && locked && (
                <span
                  title={padlocked ? `Padlocked (${player.padlockRoundsLeft} rounds)` : 'Locked this round'}
                  className={`absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full text-white shadow-md ${
                    padlocked ? 'bg-amber-500' : 'bg-sky-500'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                </span>
              )}
              {player.groupAvoidPingsLeft > 0 && (
                <span
                  title="Group Avoid Shield Active"
                  className="absolute -bottom-1 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white"
                >
                  <Shield className="h-3 w-3" />
                </span>
              )}
              {interactiveReorder && (
                <span className="absolute -bottom-1 -left-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-700/90 text-emerald-100">
                  <GripVertical className="h-2.5 w-2.5" />
                </span>
              )}
            </div>

            {/* Name & Gift Tag */}
            <div className="mt-1 flex flex-col items-center">
              <span className="max-w-[96px] truncate rounded-full bg-[#071512]/90 border border-white/10 px-2 py-0.5 text-[11px] font-bold text-amber-50 shadow">
                {player.name}
                {player.isBot ? ' 🤖' : ''}
              </span>

              {gift && (
                <div
                  className="mt-0.5 flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm border border-white/15"
                  style={{ backgroundColor: gift.wrapColor }}
                >
                  <GiftIcon className="h-2.5 w-2.5 shrink-0" style={{ color: gift.ribbonColor }} />
                  <span className="max-w-[82px] truncate">
                    #{gift.labelNumber} {gift.clue}
                  </span>
                </div>
              )}

              {padlocked && (
                <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                  Padlocked ({player.padlockRoundsLeft}r)
                </span>
              )}
              {!player.connected && !player.isBot && (
                <span className="text-[9px] text-rose-400 font-semibold">Reconnecting…</span>
              )}
              {player.hasPendingPeek && state.phase !== 'lobby' && (
                <span className="hidden" aria-hidden="true">
                  <Sparkles className="h-2 w-2" />
                </span>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
