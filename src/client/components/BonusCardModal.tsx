import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Zap, AlertTriangle, Check, X } from 'lucide-react';
import { BONUS_CARDS, BRAWL_GAME_IDS, HEAD_TO_HEAD_IDS, MINI_GAMES } from '../../shared/catalog';
import { getMaxParticipantsForGame } from '../../shared/logic';
import type { BonusCardId, MiniGameId, RoomState } from '../../shared/types';
import { PlayerAvatar } from './PlayerAvatar';

interface AnnouncementBannerProps {
  state: RoomState;
  role: 'host' | 'player';
  myPlayerId?: string;
  onPauseCard?: (cardId: BonusCardId) => void;
  onCancelCard?: () => void;
  onConfirmCard?: (cardId: BonusCardId, targetPlayerId?: string, chosenGameId?: MiniGameId) => void;
}

export function GameAnnouncementOverlay({
  state,
  role,
  myPlayerId,
  onPauseCard,
  onCancelCard,
  onConfirmCard,
}: AnnouncementBannerProps) {
  const ann = state.announcement;
  const [confirming, setConfirming] = useState(false);
  const [pickedTarget, setPickedTarget] = useState<string>('');
  const [pickedGame, setPickedGame] = useState<MiniGameId | ''>('');

  if (!ann) return null;

  const meta = MINI_GAMES[ann.gameId];
  const me = myPlayerId ? state.players[myPlayerId] : undefined;
  const myCard = me?.bonusCard && !me.bonusCardUsed ? BONUS_CARDS[me.bonusCard] : null;
  const isParticipant = myPlayerId ? ann.participantIds.includes(myPlayerId) : false;

  const canPlayMyCard =
    role === 'player' &&
    !!myCard &&
    myCard.timing === 'announcement' &&
    (!myCard.participantOnly || isParticipant) &&
    (!myCard.nonParticipantOnly || !isParticipant) &&
    (!ann.pausedByPlayerId || ann.pausedByPlayerId === myPlayerId);

  const nonParticipants = state.seatOrder.filter((id) => !ann.participantIds.includes(id));
  const maxPlayersForGame = getMaxParticipantsForGame(ann.gameId, state.seatOrder.length);
  const isMaxPlayersReached = ann.participantIds.length >= maxPlayersForGame;
  const selectableGames = (ann.mode === 'brawl' ? BRAWL_GAME_IDS : HEAD_TO_HEAD_IDS).filter(
    (gid) => {
      if (gid === 'drawing-challenge' && ann.mode === 'brawl' && state.seatOrder.length < 6) {
        return false;
      }
      if (gid === 'pass-defuse' && (ann.participantIds.length < 3 || ann.participantIds.length > 4)) {
        return false;
      }
      if (ann.participantIds.length > getMaxParticipantsForGame(gid, state.seatOrder.length)) {
        return false;
      }
      return true;
    }
  );

  const handleTapPlay = () => {
    if (!myCard || !onPauseCard) return;
    setConfirming(true);
    setPickedTarget(nonParticipants[0] || '');
    setPickedGame(selectableGames.find((g) => g !== ann.gameId) || selectableGames[0]);
    onPauseCard(myCard.id);
  };

  const handleCancel = () => {
    setConfirming(false);
    onCancelCard?.();
  };

  const handleConfirm = () => {
    if (!myCard || !onConfirmCard) return;
    if (myCard.id === 'add-player' && !pickedTarget) return;
    if (myCard.id === 'pick-game' && !pickedGame) return;
    onConfirmCard(
      myCard.id,
      myCard.id === 'add-player' ? pickedTarget : undefined,
      myCard.id === 'pick-game' ? (pickedGame as MiniGameId) : undefined
    );
    setConfirming(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-card rounded-3xl p-6 md:p-8 text-center relative overflow-hidden"
    >
      {/* Top ribbon badge */}
      <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 border border-amber-300/40 px-4 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-200 mb-4">
        <Zap className="h-3.5 w-3.5 text-amber-300" />
        {ann.mode === 'brawl' ? 'Group Brawl (No Gift Locks)' : 'Head-to-Head Steal Mini-Game'}
      </div>

      {/* Countdown ring */}
      <div className="flex flex-col md:flex-row items-center justify-center gap-6 my-2">
        <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-amber-400 bg-red-950/70 shadow-[0_0_30px_rgba(251,191,36,0.4)]">
          <span className="font-display text-5xl font-extrabold text-amber-200">
            {ann.pausedByPlayerId ? '⏸' : ann.countdownSeconds}
          </span>
        </div>

        <div className="text-center md:text-left">
          {meta.iconSrc ? (
            <img
              src={meta.iconSrc}
              alt={meta.name}
              className="mx-auto md:mx-0 h-20 w-20 rounded-2xl object-cover border-2 border-amber-300 shadow-lg mb-2"
            />
          ) : (
            <div className="text-5xl mb-1">{meta.emoji}</div>
          )}
          <h2 className="font-display text-3xl md:text-4xl font-extrabold text-white">{meta.name}</h2>
          <p className="text-amber-100/80 text-sm md:text-base mt-1 max-w-xl">{meta.tagline}</p>
        </div>
      </div>

      {/* Participants */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {ann.participantIds.map((pid) => {
          const p = state.players[pid];
          if (!p) return null;
          return (
            <div
              key={pid}
              className="flex items-center gap-2.5 rounded-2xl bg-emerald-950/85 border border-amber-300/40 px-4 py-2 shadow-md"
            >
              <PlayerAvatar avatar={p.avatar} size="sm" />
              <span className="font-bold text-amber-50">{p.name}</span>
            </div>
          );
        })}
      </div>

      {/* Saboteur / Bonus card log */}
      {ann.historyLog.length > 0 && (
        <div className="mt-4 space-y-1.5">
          {ann.historyLog.map((line, i) => (
            <div
              key={i}
              className="rounded-xl bg-rose-500/20 border border-rose-400/40 px-4 py-2 text-sm font-bold text-rose-100"
            >
              {line}
            </div>
          ))}
        </div>
      )}

      {/* Paused indicator */}
      {ann.pausedByPlayerId && ann.pausedByPlayerId !== myPlayerId && (
        <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-500/25 border border-amber-300/50 px-4 py-2 text-sm font-bold text-amber-100 animate-pulse">
          <Sparkles className="h-4 w-4" />
          Countdown paused — {state.players[ann.pausedByPlayerId]?.name} is playing a Bonus Card!
        </div>
      )}

      {/* Player active "Play Bonus Card" trigger */}
      {canPlayMyCard && myCard && !confirming && (
        <div className="mt-6">
          <button
            onClick={handleTapPlay}
            disabled={
              (myCard.id === 'add-player' && (nonParticipants.length === 0 || isMaxPlayersReached)) ||
              (myCard.id === 'join-game' && isMaxPlayersReached)
            }
            className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-6 py-4 text-base font-extrabold text-[#161005] shadow-[0_0_25px_rgba(251,191,36,0.55)] active:scale-95 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="text-xl">{myCard.emoji}</span>
            Play Bonus Card: {myCard.name}
          </button>
          {myCard.id === 'add-player' && (isMaxPlayersReached || nonParticipants.length === 0) ? (
            <p className="mt-1.5 text-xs font-bold text-rose-300">
              Max players reached ({ann.participantIds.length}/{maxPlayersForGame}) — cannot add another player.
            </p>
          ) : myCard.id === 'join-game' && isMaxPlayersReached ? (
            <p className="mt-1.5 text-xs font-bold text-rose-300">
              Player limit reached ({ann.participantIds.length}/{maxPlayersForGame}) — cannot join this game.
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-amber-200/75">{myCard.shortDesc}</p>
          )}
        </div>
      )}

      {/* Confirmation Modal */}
      <AnimatePresence>
        {confirming && myCard && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-6 rounded-2xl border-2 border-amber-400 bg-[#081a15] p-5 text-left shadow-2xl"
          >
            <div className="flex items-center gap-2 text-amber-300 font-extrabold text-lg">
              <AlertTriangle className="h-5 w-5" />
              Are you sure you want to play {myCard.name}?
            </div>
            <p className="text-xs text-amber-100/75 mt-1">
              Single-use card! Countdown is paused while you confirm.
            </p>

            {myCard.id === 'add-player' && (
              <div className="mt-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-2">
                  Choose player to force into this match:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {nonParticipants.map((pid) => {
                    const p = state.players[pid];
                    return (
                      <button
                        key={pid}
                        onClick={() => setPickedTarget(pid)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold transition ${
                          pickedTarget === pid
                            ? 'border-amber-400 bg-amber-400/20 text-white'
                            : 'border-white/15 bg-white/5 text-amber-100/80'
                        }`}
                      >
                        <span>{p.avatar}</span>
                        <span className="truncate">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {myCard.id === 'join-game' && (
              <div className="mt-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3.5 py-2.5 text-xs font-bold text-emerald-100">
                🎟️ Jump straight into <span className="text-amber-200">{meta.name}</span> ({ann.participantIds.length + 1}/{maxPlayersForGame} players)!
              </div>
            )}

            {myCard.id === 'pick-game' && (
              <div className="mt-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-2">
                  Pick the next mini-game:
                </label>
                <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                  {selectableGames.map((gid) => {
                    const m = MINI_GAMES[gid];
                    return (
                      <button
                        key={gid}
                        onClick={() => setPickedGame(gid)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                          pickedGame === gid
                            ? 'border-amber-400 bg-amber-400/25 text-white'
                            : 'border-white/15 bg-white/5 text-amber-100/80'
                        }`}
                      >
                        {m.iconSrc ? (
                          <img src={m.iconSrc} alt={m.name} className="h-6 w-6 rounded-md object-cover shrink-0" />
                        ) : (
                          <span className="text-base">{m.emoji}</span>
                        )}
                        <span className="truncate">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-5 flex gap-3">
              <button
                onClick={handleConfirm}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-3 font-extrabold text-emerald-950 hover:bg-emerald-400"
              >
                <Check className="h-4 w-4" /> Yes, Play Card!
              </button>
              <button
                onClick={handleCancel}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-3 font-bold text-white hover:bg-white/10"
              >
                <X className="h-4 w-4" /> Cancel
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
