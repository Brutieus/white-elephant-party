import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Gamepad2, RotateCcw, Search, Shuffle, Sparkles } from 'lucide-react';
import type { MiniGameState, RoomState } from '../../shared/types';
import { MINI_GAMES } from '../../shared/catalog';
import { MayhemPlayerNameplate } from './HostLobbyOverlay';
import { PlayerAvatar } from './PlayerAvatar';
import { sfx } from '../lib/sound';

export interface MiniGamePodiumOverlayProps {
  state: RoomState;
  mg: MiniGameState;
  myPlayerId?: string;
  compact?: boolean;
  onPlayAgain?: () => void;
  onRandomNext?: () => void;
  onReturnArcade?: () => void;
}

function formatPlace(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function formatScoreLabel(mg: MiniGameState, pid: string): string {
  const score = mg.scores[pid] ?? 0;
  if (mg.gameId === 'quick-draw') {
    const rx = mg.quickDrawReactionMs?.[pid];
    if (mg.eliminated[pid]) return 'DQ';
    if (rx !== undefined && rx > 0) return `${rx} ms`;
    return `${score}`;
  }
  if (mg.gameId === 'naughty-memory') {
    const pct = mg.memory?.percentages?.[pid];
    if (pct !== undefined) return `${pct}%`;
    return `${score}%`;
  }
  if (mg.gameId === 'rps') {
    const wins = mg.rps?.wins?.[pid] ?? score;
    return `${wins}W`;
  }
  if (mg.gameId === 'holiday-trivia') {
    return `${score}/${mg.trivia?.totalRounds || 5}`;
  }
  if (mg.gameId === 'pass-defuse') {
    const prog = mg.reindeerRace?.progress?.[pid] ?? score;
    const target = mg.reindeerRace?.targetPresses || 50;
    return `${Math.min(100, Math.round((prog / Math.max(1, target)) * 100))}%`;
  }
  return `${score} pts`;
}

/**
 * Unified Reindeer-Derby-Grade 3D Wreath Winner Podium used across ALL 14 active mini-games
 * on both the Host TV and Player/Arcade phones:
 * - Reuses `/art/reindeer-winner-banner.png` + `/art/reindeer-winner-wreath.png` + `MayhemPlayerNameplate`
 * - Shows Main Event ranked standings (1st place hero + 2nd-4th chips)
 * - Shows Side-Pod Secret Peek Winners Ribbon in 9-20P Parallel Multi-Pod matches
 * - Shows `Crowd Call` shoutout when Bleachers spectators rooted for the winner
 * - In Arcade (`practiceMode`), renders Play Again / Random Next / All Games controls (or clean waiting copy for joined friends)
 */
export function MiniGamePodiumOverlay({
  state,
  mg,
  myPlayerId,
  compact = false,
  onPlayAgain,
  onRandomNext,
  onReturnArcade,
}: MiniGamePodiumOverlayProps) {
  const [secsLeft, setSecsLeft] = useState(() =>
    Math.max(1, Math.ceil((mg.resultsDurationMs || 4500) / 1000))
  );

  useEffect(() => {
    const totalMs = mg.resultsDurationMs || 4500;
    const startedPerf = performance.now();
    setSecsLeft(Math.max(1, Math.ceil(totalMs / 1000)));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setSecsLeft(Math.ceil(rem / 1000));
    }, 150);
    return () => clearInterval(id);
  }, [mg.seed, mg.resultsDurationMs]);

  const meta = MINI_GAMES[mg.gameId];

  // Determine Main Event standings (if pods exist, focus hero standings on Main Pod; otherwise all participants)
  const mainPod = mg.pods?.find((p) => p.isMainEvent) || null;
  const heroIds = mainPod ? mainPod.participantIds : mg.participantIds;

  const sortedHeroIds = [...heroIds].sort((a, b) => {
    if (mg.winnerId) {
      if (a === mg.winnerId) return -1;
      if (b === mg.winnerId) return 1;
    }
    const aElim = mg.eliminated[a] ? 1 : 0;
    const bElim = mg.eliminated[b] ? 1 : 0;
    if (aElim !== bElim) return aElim - bElim;
    return (mg.scores[b] ?? 0) - (mg.scores[a] ?? 0);
  });

  const winnerId = mg.winnerId || sortedHeroIds[0] || null;
  const winnerPlayer = winnerId ? state.players[winnerId] : null;
  const runnersUp = sortedHeroIds.filter((id) => id !== winnerId).slice(0, compact ? 3 : 4);

  // Side-pod Peek Winners (or bonus All-Play top-25% peek winners excluding main winner)
  const sidePodWinners = (mg.podWinnersSummary || []).filter((w) => !w.isMainEvent);
  const extraPeekWinnerIds =
    sidePodWinners.length === 0
      ? (mg.peekWinnersIds || []).filter((id) => id !== winnerId && Boolean(state.players[id]))
      : [];

  // Crowd Call: spectators who rooted for the winner!
  const crowdWinners = winnerId
    ? Object.entries(mg.rootingFor || {})
        .filter(([, target]) => target === winnerId)
        .map(([specId]) => state.players[specId])
        .filter(Boolean)
    : [];

  // Did the viewing phone win a Side Pod Peek?
  const mySidePodWin = Boolean(
    myPlayerId &&
      myPlayerId !== winnerId &&
      (mg.peekWinnersIds?.includes(myPlayerId) ||
        sidePodWinners.some((w) => w.winnerId === myPlayerId))
  );

  return (
    <motion.div
      key={`podium-${mg.gameId}-${mg.seed}`}
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      className={`absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#061121]/72 backdrop-blur-[4px] overflow-y-auto ${
        compact ? 'p-3 gap-2' : 'p-4 sm:p-6 gap-3'
      }`}
    >
      {/* Top 3D Christmas "WINNER!" Banner */}
      <motion.img
        src="/art/reindeer-winner-banner.png"
        alt="WINNER!"
        initial={{ y: -24, scale: 0.8 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 20 }}
        className={`${
          compact ? 'w-44 sm:w-52' : 'w-56 sm:w-72'
        } h-auto object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.82)] shrink-0`}
      />

      {/* 1st Place Hero Card w/ 3D Holiday Winner Wreath */}
      {winnerPlayer && (
        <motion.div
          initial={{ y: 10, scale: 0.9 }}
          animate={{ y: 0, scale: 1 }}
          className={`relative flex flex-col items-center ${compact ? 'pt-9 w-full max-w-xs' : 'pt-12 w-full max-w-md'}`}
        >
          <img
            src="/art/reindeer-winner-wreath.png"
            alt="1st Place Wreath"
            className={`pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 object-contain z-20 drop-shadow-[0_6px_14px_rgba(0,0,0,0.8)] ${
              compact ? 'h-14 w-14' : 'h-20 w-20'
            }`}
          />

          <div className="relative z-10 w-full rounded-[1.6rem] bg-gradient-to-b from-[#6e3d1c] via-[#4a260f] to-[#2c1406] border-[3px] border-[#fde047] px-4 pt-5 pb-3.5 shadow-[0_18px_45px_rgba(0,0,0,0.85),0_0_28px_rgba(253,224,71,0.45)] flex flex-col items-center gap-2">
            <div className="w-full max-w-[300px]">
              <MayhemPlayerNameplate
                avatar={winnerPlayer.avatar}
                name={winnerId === myPlayerId ? `${winnerPlayer.name} (You!)` : winnerPlayer.name}
                compact={compact}
                isBot={winnerPlayer.isBot}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/25 border border-amber-300/70 px-3 py-0.5 font-display text-sm sm:text-base font-black text-amber-200 tabular-nums">
                <img src="/art/ui/game-kit/trophy-superlative-3d.png" alt="" className="h-4 w-4 object-contain shrink-0" />
                <span>{formatScoreLabel(mg, winnerPlayer.id)}</span>
              </span>
              {!state.practiceMode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-300/70 px-3 py-0.5 text-[11px] font-black text-emerald-100">
                  <Search className="h-3 w-3 text-amber-300" />
                  Steal Reward + 1 Peek!
                </span>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Personal Side-Pod Victory Callout on Phone */}
      {mySidePodWin && !state.practiceMode && (
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="rounded-2xl bg-gradient-to-r from-emerald-600/95 via-teal-600/95 to-emerald-600/95 border-2 border-amber-300 px-4 py-1.5 text-xs sm:text-sm font-black text-white shadow-xl flex items-center gap-2"
        >
          <img src="/art/ui/game-kit/badge-peek-glass-3d.png" alt="" className="h-4 w-4 object-contain shrink-0" />
          <span>You Won Your Side Pod! +1 Secret Gift Peek Earned!</span>
        </motion.div>
      )}

      {/* 2nd / 3rd / 4th Place Runner-Up Strip */}
      {runnersUp.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-3xl">
          {runnersUp.map((pid, idx) => {
            const p = state.players[pid];
            if (!p) return null;
            return (
              <motion.div
                key={pid}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06 * (idx + 1) }}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#2a1409]/92 border-2 border-[#c99559]/75 px-3 py-1.5 shadow-lg"
              >
                <span className="font-display text-xs sm:text-sm font-black text-amber-300">
                  {formatPlace(idx + 2)}
                </span>
                <PlayerAvatar avatar={p.avatar} size="xs" />
                <span className="text-xs sm:text-sm font-extrabold text-amber-50 truncate max-w-[96px]">
                  {pid === myPlayerId ? 'You' : p.name}
                </span>
                <span className="rounded-full bg-black/40 border border-amber-200/35 px-2 py-0.5 text-[11px] font-black text-amber-200 tabular-nums">
                  {formatScoreLabel(mg, pid)}
                </span>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Side-Pod / Bounty Secret Peek Winners Ribbon */}
      {(sidePodWinners.length > 0 || extraPeekWinnerIds.length > 0) && !state.practiceMode && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="rounded-2xl bg-[#1f3b28]/92 border-2 border-emerald-300/75 px-4 py-2 shadow-xl flex flex-wrap items-center justify-center gap-2 max-w-3xl"
        >
          <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-black uppercase tracking-wider text-amber-200">
            <Search className="h-3.5 w-3.5 text-amber-300" /> Secret Peek Earned:
          </span>
          {sidePodWinners.map((w) => {
            const wp = state.players[w.winnerId];
            return (
              <span
                key={w.podId}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/35 border border-emerald-300/50 px-2.5 py-0.5 text-xs font-extrabold text-white"
              >
                {wp && <PlayerAvatar avatar={wp.avatar} size="xs" />}
                <span>
                  {w.winnerName} <span className="text-emerald-200/85">({w.label})</span>
                </span>
              </span>
            );
          })}
          {extraPeekWinnerIds.map((pid) => {
            const wp = state.players[pid];
            if (!wp) return null;
            return (
              <span
                key={pid}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/35 border border-emerald-300/50 px-2.5 py-0.5 text-xs font-extrabold text-white"
              >
                <PlayerAvatar avatar={wp.avatar} size="xs" />
                <span>{wp.name} (+1 Peek)</span>
              </span>
            );
          })}
        </motion.div>
      )}

      {/* Bleachers Crowd Call Shoutout */}
      {crowdWinners.length > 0 && (
        <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-950/85 border border-violet-300/65 px-4 py-1 text-xs font-extrabold text-violet-100 shadow-lg">
          <img src="/art/ui/game-kit/medal-gold-3d.png" alt="" className="h-4 w-4 object-contain shrink-0" />
          <span>
            Crowd Call: {crowdWinners.slice(0, 4).map((p) => p.name).join(', ')}
            {crowdWinners.length > 4 ? ` +${crowdWinners.length - 4}` : ''} backed the winner!
          </span>
        </div>
      )}

      {/* Bottom Action Bar: Arcade Controls OR Main Game Reward Countdown */}
      {state.practiceMode ? (
        onPlayAgain || onReturnArcade ? (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 pt-1">
            {onPlayAgain && (
              <button
                type="button"
                onClick={() => {
                  sfx.jingleChime();
                  onPlayAgain();
                }}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 border-2 border-emerald-100 px-4 py-2 text-xs sm:text-sm font-black text-emerald-950 shadow-xl active:scale-95 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" /> Play Again
              </button>
            )}
            {onRandomNext && (
              <button
                type="button"
                onClick={() => {
                  sfx.pop();
                  onRandomNext();
                }}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-yellow-100 px-4 py-2 text-xs sm:text-sm font-black text-amber-950 shadow-xl active:scale-95 cursor-pointer"
              >
                <Shuffle className="h-4 w-4" /> Random Next
              </button>
            )}
            {onReturnArcade && (
              <button
                type="button"
                onClick={() => {
                  sfx.pop();
                  onReturnArcade();
                }}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#7a411e] to-[#45210c] border-2 border-[#e6b164] px-4 py-2 text-xs sm:text-sm font-black text-amber-100 shadow-xl active:scale-95 cursor-pointer"
              >
                <Gamepad2 className="h-4 w-4 text-amber-300" /> All Games
              </button>
            )}
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2a1409]/92 border border-amber-300/65 px-4 py-1.5 text-xs font-extrabold text-amber-100 shadow-lg">
            <Gamepad2 className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            <span>{meta.name} Complete! Waiting for Host to launch the next Arcade game…</span>
          </div>
        )
      ) : (
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2a1409]/90 border border-amber-300/55 px-4 py-1 text-xs font-extrabold text-amber-100 shadow">
          <img src="/art/ui/game-kit/badge-peek-glass-3d.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
          <span>
            {winnerId && winnerId === myPlayerId
              ? `Pick your Gift Reward (+1 Peek!) in ${secsLeft}s…`
              : `Gift Reward screen in ${secsLeft}s…`}
          </span>
        </div>
      )}
    </motion.div>
  );
}
