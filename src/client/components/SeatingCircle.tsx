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
  disabledIds?: string[];
  myPlayerId?: string;
  onSeatClick?: (playerId: string) => void;
  compact?: boolean;
  phone?: boolean;
  centerLabel?: string;
}

export function SeatingCircle({
  state,
  interactiveReorder = false,
  onReorder,
  highlightIds = [],
  disabledIds = [],
  myPlayerId,
  onSeatClick,
  compact = false,
  phone = false,
  centerLabel,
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
    if (disabledIds.includes(pid)) return;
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

  const radius = phone ? 39 : compact ? 38 : 41;

  const coords: Record<string, { x: number; y: number }> = {};
  seats.forEach((pid, i) => {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
    coords[pid] = {
      x: 50 + radius * Math.cos(angle),
      y: 50 + radius * Math.sin(angle),
    };
  });

  let lines: Array<{ from: string; to: string; color: string; emphasis?: boolean }> = [];
  if (state.phase === 'chaos' && state.chaos) {
    if (state.chaos.eventId === 'cross-fire' && state.chaos.pairs) {
      lines = state.chaos.pairs.map(([a, b]) => ({
        from: a,
        to: b,
        color: '#fbbf24',
        emphasis: Boolean(myPlayerId && (a === myPlayerId || b === myPlayerId)),
      }));
    } else if (state.chaos.eventId === 'conveyor-belt' && state.chaos.passMap) {
      lines = Object.entries(state.chaos.passMap).map(([from, to]) => ({
        from,
        to,
        color: '#34d399',
        emphasis: Boolean(myPlayerId && (from === myPlayerId || to === myPlayerId)),
      }));
    } else if (state.chaos.eventId === 'hot-potato' && state.chaos.bombSwapPairs) {
      lines = state.chaos.bombSwapPairs.map(([a, b]) => ({
        from: a,
        to: b,
        color: '#f87171',
        emphasis: Boolean(myPlayerId && (a === myPlayerId || b === myPlayerId)),
      }));
    }
  }

  return (
    <div
      className={`relative mx-auto select-none aspect-square ${
        phone
          ? 'h-[min(82vw,300px)] w-[min(82vw,300px)]'
          : compact
            ? 'h-[min(46dvh,320px)] w-[min(46dvh,320px)]'
            : 'h-[min(71dvh,56vw,640px)] w-[min(71dvh,56vw,640px)]'
      }`}
    >
      {/* 3D Stylized Braided Holiday Rug + Wrapped Presents + White Elephant Plush Centerpiece */}
      <div className="pointer-events-none absolute inset-[14%] rounded-full overflow-hidden border-4 border-amber-200/50 shadow-[0_16px_40px_rgba(0,0,0,0.6),inset_0_0_20px_rgba(255,235,175,0.28)]">
        <img
          src="/art/bg-rug-center.jpg"
          alt="White Elephant Gift Pile"
          className="h-full w-full object-cover scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#051412]/70 via-transparent to-[#051412]/25" />
      </div>

      {/* Center Status Pill */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[18%] flex justify-center z-10 px-4">
        <div className="wood-sign rounded-full px-3 py-0.5 text-center max-w-full">
          <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-[0.14em] text-amber-200 truncate">
            {centerLabel
              ? centerLabel
              : count === 0
                ? 'Waiting for Players'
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
              strokeWidth={l.emphasis ? '1.75' : '1.0'}
              strokeDasharray={l.emphasis ? undefined : '2.2 1.4'}
              opacity={myPlayerId && !l.emphasis ? '0.35' : '0.95'}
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
        const isMe = myPlayerId === pid;
        const isDisabled = disabledIds.includes(pid);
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
        const clickable = Boolean((interactiveReorder || onSeatClick) && !isDisabled);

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
            className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center transition-opacity ${
              isDisabled ? 'opacity-40 cursor-not-allowed' : clickable ? 'cursor-pointer active:scale-95' : ''
            }`}
          >
            <div
              className={`relative rounded-full p-0.5 transition-all ${
                hasBomb || isBlownUp
                  ? 'bg-red-500 scale-110 crimson-glow animate-pulse'
                  : isSelected
                    ? 'bg-emerald-400 scale-110 ring-4 ring-emerald-300/60'
                    : isActive
                      ? 'bg-gradient-to-b from-amber-200 to-amber-500 scale-110 gold-glow'
                      : isMe
                        ? 'bg-gradient-to-b from-emerald-300 to-teal-500 ring-2 ring-emerald-300/70'
                        : 'bg-gradient-to-b from-amber-200/75 to-amber-700/80 shadow-[0_6px_14px_rgba(0,0,0,0.5)]'
              }`}
            >
              <PlayerAvatar
                avatar={player.avatar}
                size={phone ? 'sm' : compact ? 'md' : 'lg'}
                className="border-0 shadow-none"
              />

              {/* Permanent Player Number pill (P1..P30) */}
              <span
                title={`Player ${player.playerNumber || idx + 1}`}
                className={`absolute -top-1 -left-1 flex items-center justify-center rounded-full bg-gradient-to-b from-red-500 to-red-800 border border-amber-200 font-extrabold text-white shadow ${
                  phone ? 'h-4 min-w-4 px-0.5 text-[8px]' : 'h-5 min-w-5 px-1 text-[10px]'
                }`}
              >
                P{player.playerNumber || idx + 1}
              </span>

              {/* Lock / Shield / Bomb indicators */}
              {hasBomb && (
                <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 border border-amber-200 text-white shadow-lg animate-bounce">
                  <Bomb className="h-3 w-3" />
                </span>
              )}
              {!hasBomb && locked && (
                <span
                  title={padlocked ? `Padlocked (${player.padlockRoundsLeft} rounds)` : 'Locked this round'}
                  className={`absolute -top-1 -right-1 flex items-center justify-center rounded-full border border-white/60 text-white shadow-md ${
                    phone ? 'h-4 w-4' : 'h-6 w-6'
                  } ${padlocked ? 'bg-amber-500' : 'bg-sky-500'}`}
                >
                  <Lock className={phone ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'} />
                </span>
              )}
              {!phone && player.groupAvoidPingsLeft > 0 && (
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
            <div className="mt-0.5 flex flex-col items-center">
              <span
                className={`truncate rounded-full border px-1.5 py-0.5 font-extrabold shadow-md ${
                  phone ? 'max-w-[66px] text-[9px]' : 'max-w-[104px] text-[11px] px-2.5'
                } ${
                  isMe
                    ? 'bg-emerald-900/95 border-emerald-300 text-emerald-100'
                    : 'bg-[#06181a]/95 border-amber-200/40 text-amber-50'
                }`}
              >
                {isMe ? 'YOU' : player.name}
              </span>

              {gift && (
                <div
                  className={`mt-0.5 flex items-center gap-0.5 rounded-md font-bold text-white shadow border border-white/25 ${
                    phone ? 'px-1 py-0 text-[8px]' : 'px-2 py-0.5 text-[10px]'
                  }`}
                  style={{ backgroundColor: gift.wrapColor }}
                >
                  <GiftIcon className={phone ? 'h-2 w-2 shrink-0' : 'h-2.5 w-2.5 shrink-0'} style={{ color: gift.ribbonColor }} />
                  <span className={phone ? 'max-w-[52px] truncate' : 'max-w-[84px] truncate'}>
                    #{gift.labelNumber}{phone ? '' : ` ${gift.clue}`}
                  </span>
                </div>
              )}

              {!phone && padlocked && (
                <span className="mt-0.5 rounded bg-amber-500/90 px-1.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-950">
                  Padlocked ({player.padlockRoundsLeft}r)
                </span>
              )}
              {!phone && !player.connected && !player.isBot && (
                <span className="text-[9px] text-rose-300 font-bold">Reconnecting…</span>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
