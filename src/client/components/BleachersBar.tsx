import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Megaphone, Sparkles, Star } from 'lucide-react';
import type { BleacherReactionKind, ClientMessage, RoomState } from '../../shared/types';
import { PlayerAvatar } from './PlayerAvatar';
import { MayhemWoodCardTile } from './MayhemWoodUI';
import { sfx } from '../lib/sound';

export interface BleachersBarProps {
  state: RoomState;
  playerId: string;
  send: (msg: ClientMessage) => void;
  onOpenPeekList?: () => void;
  compact?: boolean;
}

const CHEER_BUTTONS: Array<{
  kind: BleacherReactionKind;
  iconSrc: string;
  label: string;
  gradient: string;
}> = [
  {
    kind: 'snowball',
    iconSrc: '/art/ui/game-kit/prop-snowball-3d.png',
    label: 'Snowball',
    gradient: 'from-[#38bdf8] via-[#0284c7] to-[#0369a1] border-[#bae6fd]',
  },
  {
    kind: 'bell',
    iconSrc: '/art/slalom-bell.png',
    label: 'Bell',
    gradient: 'from-[#fbbf24] via-[#d97706] to-[#92400e] border-[#fef08a]',
  },
  {
    kind: 'hype',
    iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png',
    label: 'Hype',
    gradient: 'from-[#f43f5e] via-[#be123c] to-[#881337] border-[#fecdd3]',
  },
];

export const BleachersBar: React.FC<BleachersBarProps> = ({
  state,
  playerId,
  send,
  onOpenPeekList,
  compact = false,
}) => {
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [lastKind, setLastKind] = useState<BleacherReactionKind | null>(null);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 120);
    return () => clearInterval(id);
  }, [cooldownUntil]);

  const mg = state.miniGame;
  const me = state.players[playerId];
  const onCooldown = now < cooldownUntil;

  // Main Event contenders to root for (Pod 0 or top 4 participants)
  const contenders = mg
    ? (mg.pods?.[0]?.participantIds || mg.participantIds).slice(0, 6).filter((id) => Boolean(state.players[id]))
    : [];
  const myRootId = mg?.rootingFor?.[playerId] || null;

  // Count supporters per contender
  const fanCounts: Record<string, number> = {};
  if (mg?.rootingFor) {
    for (const targetId of Object.values(mg.rootingFor)) {
      fanCounts[targetId] = (fanCounts[targetId] || 0) + 1;
    }
  }

  const handleCheer = (kind: BleacherReactionKind) => {
    if (onCooldown || !mg) return;
    sfx.pop();
    setLastKind(kind);
    const until = Date.now() + 1250;
    setCooldownUntil(until);
    setNow(Date.now());
    send({ type: 'bleacher-react', kind });
  };

  const handleRootFor = (targetId: string) => {
    if (!mg) return;
    sfx.jingleChime();
    send({ type: 'root-for', targetPlayerId: targetId });
  };

  const peeksAvail = me?.peeksAvailable ?? 0;

  return (
    <MayhemWoodCardTile
      className={`w-full select-none ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
    >
      {/* Header Row: Bleachers Title + Optional Peek List Shortcut */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
          <span className="font-display text-xs sm:text-sm font-black uppercase tracking-wider text-amber-100 truncate">
            North Pole Bleachers
          </span>
        </div>

        {onOpenPeekList && (
          <button
            type="button"
            onClick={() => {
              sfx.pop();
              onOpenPeekList();
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 text-[11px] font-black shadow cursor-pointer active:scale-95 transition ${
              peeksAvail > 0
                ? 'bg-gradient-to-r from-amber-400 to-yellow-300 border-white text-amber-950 animate-pulse'
                : 'bg-[#1f5c35]/90 border-emerald-300/60 text-emerald-50 hover:bg-[#277543]'
            }`}
          >
            <img
              src="/art/ui/game-kit/badge-peek-glass-3d.png"
              alt=""
              className="h-4 w-4 object-contain shrink-0 drop-shadow"
            />
            <span>{peeksAvail > 0 ? `Use Peek (+${peeksAvail})` : 'Peek List'}</span>
          </button>
        )}
      </div>

      {/* Cheer Reaction Buttons (Snowball / Bell / Hype) */}
      <div className="grid grid-cols-3 gap-2">
        {CHEER_BUTTONS.map((btn) => {
          const isRecent = onCooldown && lastKind === btn.kind;
          return (
            <motion.button
              key={btn.kind}
              type="button"
              disabled={!mg || onCooldown}
              whileTap={!onCooldown && mg ? { scale: 0.92, y: 2 } : {}}
              onClick={() => handleCheer(btn.kind)}
              className={`relative rounded-xl border-2 bg-gradient-to-b ${btn.gradient} ${
                compact ? 'py-1.5 px-2' : 'py-2.5 px-3'
              } flex items-center justify-center gap-1.5 font-display font-black text-white shadow-[0_4px_0_rgba(0,0,0,0.45),0_8px_16px_rgba(0,0,0,0.35)] transition cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed`}
              style={{ textShadow: '0 2px 3px rgba(0,0,0,0.65)' }}
            >
              <img
                src={btn.iconSrc}
                alt={btn.label}
                className={`${compact ? 'h-5 w-5' : 'h-6 w-6'} object-contain shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]`}
              />
              <span className={compact ? 'text-xs' : 'text-xs sm:text-sm'}>
                {isRecent ? 'Sent!' : btn.label}
              </span>
            </motion.button>
          );
        })}
      </div>

      {/* Root For Contender Chips */}
      {contenders.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-200/80 flex items-center justify-between">
            <span className="inline-flex items-center gap-1">
              <Megaphone className="h-3 w-3 text-amber-300 shrink-0" />
              <span>Root For a Contender on TV</span>
            </span>
            {myRootId && state.players[myRootId] && (
              <span className="text-emerald-300">Backing {state.players[myRootId].name}!</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {contenders.map((cid) => {
              const p = state.players[cid];
              if (!p) return null;
              const isRooted = myRootId === cid;
              const fans = fanCounts[cid] || 0;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => handleRootFor(cid)}
                  className={`inline-flex items-center gap-1.5 rounded-full border-2 px-2 py-1 text-[11px] font-extrabold transition active:scale-95 cursor-pointer ${
                    isRooted
                      ? 'bg-amber-400/25 border-amber-300 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.45)]'
                      : 'bg-black/30 border-amber-200/25 text-amber-50/90 hover:border-amber-300/60'
                  }`}
                >
                  <PlayerAvatar avatar={p.avatar} size="xs" />
                  <span className="max-w-[74px] truncate">{p.name}</span>
                  {fans > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-300/25 px-1.5 py-0.2 text-[9px] font-black text-amber-200">
                      <Star className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
                      {fans}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </MayhemWoodCardTile>
  );
};
