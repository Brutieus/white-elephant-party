import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Check, Lock, Sparkles, X } from 'lucide-react';
import { BONUS_CARDS, BRAWL_GAME_IDS, HEAD_TO_HEAD_IDS, MINI_GAMES } from '../../shared/catalog';
import { getMaxParticipantsForGame } from '../../shared/logic';
import type { BonusCardId, ClientMessage, MiniGameId, RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface MiniGameStartModalProps {
  state: RoomState;
  myPlayerId: string;
  gameId: MiniGameId;
  send: (msg: ClientMessage) => void;
  customRules?: Array<{
    icon: string;
    iconSrc?: string;
    extraIconSrc?: string;
    title: string;
    desc: string;
  }>;
  onBeforeReady?: () => void | Promise<void>;
  /** Renders a wide 16:9 two-column layout so landscape games fit 100% on phone screens with zero scrolling! */
  landscape?: boolean;
}

/**
 * Unified Mini-Game Start & 3-2-1 Countdown Overlay used across ALL 19 Mini-Games:
 * - Pops up IMMEDIATELY as soon as a game is picked (`phase === 'game-announce'`).
 * - During the 7-second Bonus Card window, the START button is greyed out (`Bonus Card Window: 7s...`)
 *   and players with an announcement Bonus Card can play it right here!
 * - Once the 7s lock ends (`phase === 'minigame'` & `introStage === 'ready'`), START lights up gold.
 * - When all participants press START, shows the server-stepped `3 -> 2 -> 1` countdown!
 */
export function MiniGameStartModal({
  state,
  myPlayerId,
  gameId,
  send,
  customRules,
  onBeforeReady,
  landscape = false,
}: MiniGameStartModalProps) {
  const ann = state.phase === 'game-announce' ? state.announcement : null;
  const mg = state.phase === 'minigame' ? state.miniGame : null;

  const [confirmingCard, setConfirmingCard] = useState(false);
  const [pickedTarget, setPickedTarget] = useState('');
  const [pickedGame, setPickedGame] = useState<MiniGameId | ''>('');
  const prevStepRef = useRef<number>(-1);

  const meta = MINI_GAMES[gameId];
  const isLocked7s = Boolean(ann);
  const lockSeconds = ann?.countdownSeconds ?? 0;

  const participantIds = ann ? ann.participantIds : mg?.participantIds || [];
  const mode = ann ? ann.mode : mg?.mode || '1v1';
  const amReady = Boolean(mg?.readyPlayerIds?.includes(myPlayerId));
  const introStage = ann ? 'ready' : mg?.introStage || 'active';
  const countdownStep = mg?.introCountdownStep || 3;

  // Play crisp ticks on 3, 2, 1 countdown steps (except QuickDraw which plays its own ticks if desired, so guard cleanly)
  useEffect(() => {
    if (introStage === 'countdown' && countdownStep !== prevStepRef.current) {
      prevStepRef.current = countdownStep;
      sfx.countdownTick(countdownStep === 1);
    }
  }, [introStage, countdownStep]);

  // Reset card confirmation if phase switches to minigame
  useEffect(() => {
    if (!ann) setConfirmingCard(false);
  }, [Boolean(ann)]);

  // Bonus card eligibility during the 7-second window
  const me = state.players[myPlayerId];
  const myCard = me?.bonusCard && !me.bonusCardUsed ? BONUS_CARDS[me.bonusCard] : null;
  const isParticipant = participantIds.includes(myPlayerId);
  const canPlayCard =
    Boolean(ann && myCard && myCard.timing === 'announcement') &&
    (!myCard?.participantOnly || isParticipant) &&
    (!ann?.pausedByPlayerId || ann.pausedByPlayerId === myPlayerId);

  const nonParticipants = state.seatOrder.filter((id) => !participantIds.includes(id));
  const maxPlayersForGame = getMaxParticipantsForGame(gameId, state.seatOrder.length);
  const isMaxPlayersReached = participantIds.length >= maxPlayersForGame;
  const selectableGames = (mode === 'brawl' ? BRAWL_GAME_IDS : HEAD_TO_HEAD_IDS).filter((gid) =>
    gid === 'drawing-challenge' && mode === 'brawl' ? state.seatOrder.length >= 6 : true
  );

  const openCardConfirm = () => {
    if (!myCard || !ann) return;
    sfx.pop();
    setConfirmingCard(true);
    setPickedTarget(nonParticipants[0] || '');
    setPickedGame(selectableGames.find((g) => g !== gameId) || selectableGames[0]);
    send({ type: 'bonus-card-pause', cardId: myCard.id });
  };

  const cancelCardConfirm = () => {
    setConfirmingCard(false);
    send({ type: 'bonus-card-cancel' });
  };

  const submitCardConfirm = () => {
    if (!myCard) return;
    if (myCard.id === 'add-player' && !pickedTarget) return;
    if (myCard.id === 'pick-game' && !pickedGame) return;
    sfx.jingleChime();
    send({
      type: 'bonus-card-confirm',
      cardId: myCard.id as BonusCardId,
      targetPlayerId: myCard.id === 'add-player' ? pickedTarget : undefined,
      chosenGameId: myCard.id === 'pick-game' ? (pickedGame as MiniGameId) : undefined,
    });
    setConfirmingCard(false);
  };

  const handlePressStart = () => {
    if (isLocked7s || amReady) return;
    // Call iOS DeviceMotion permission FIRST synchronously inside user tap gesture!
    void onBeforeReady?.();
    sfx.pop();
    send({ type: 'mg-ready' });
  };

  if (introStage === 'active') return null;

  if (landscape) {
    return (
      <AnimatePresence>
        {introStage === 'ready' && (
          <motion.div
            key="mg-start-modal-landscape"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#061121]/80 backdrop-blur-md p-2.5 sm:p-4 overflow-hidden"
          >
            <div className="w-full max-w-2xl max-h-full rounded-3xl bg-gradient-to-b from-[#15253d]/96 to-[#0b1526]/98 border-2 border-amber-300/80 px-4 py-3 sm:px-5 sm:py-4 shadow-[0_20px_55px_rgba(0,0,0,0.85)] grid grid-cols-12 gap-3 sm:gap-4 items-center overflow-hidden">
              {/* LEFT COLUMN (5 cols): Title + Players + Bonus Card + START Button */}
              <div className="col-span-5 flex flex-col justify-between gap-2 text-left">
                <div className="space-y-1.5">
                  <div className="inline-block wood-sign rounded-lg px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.18em] text-amber-100">
                    {mode === 'brawl' ? 'Group Brawl' : '1v1 Steal Duel'} · {meta.durationSec}s
                  </div>

                  <div className="flex items-center gap-2.5">
                    {meta.iconSrc ? (
                      <img
                        src={meta.iconSrc}
                        alt={meta.name}
                        className="h-11 w-11 sm:h-13 sm:w-13 rounded-xl object-cover border-2 border-amber-300/80 shadow-lg shrink-0"
                      />
                    ) : (
                      <div className="text-3xl shrink-0">{meta.emoji}</div>
                    )}
                    <h1 className="font-display text-lg sm:text-2xl font-extrabold text-white drop-shadow leading-tight">
                      {meta.name}
                    </h1>
                  </div>
                </div>

                {/* Participants & Ready Chips */}
                <div className="flex flex-wrap items-center gap-1">
                  {participantIds.map((pid) => {
                    const p = state.players[pid];
                    if (!p) return null;
                    const rdy = !isLocked7s && Boolean(mg?.readyPlayerIds?.includes(pid));
                    return (
                      <div
                        key={pid}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                          rdy
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                            : 'bg-white/5 border-white/20 text-slate-200'
                        }`}
                      >
                        <PlayerAvatar avatar={p.avatar} size="xs" />
                        <span>P{p.playerNumber}</span>
                        {rdy ? (
                          <Check className="h-3 w-3 text-emerald-300" />
                        ) : (
                          <span className="text-[9px] opacity-70">…</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {ann && ann.historyLog.length > 0 && (
                  <div className="rounded-lg bg-rose-500/25 border border-rose-400/50 px-2.5 py-1 text-[10px] font-extrabold text-rose-100 truncate">
                    {ann.historyLog[ann.historyLog.length - 1]}
                  </div>
                )}

                {ann?.pausedByPlayerId && ann.pausedByPlayerId !== myPlayerId && (
                  <div className="rounded-lg bg-amber-500/25 border border-amber-300/60 px-2.5 py-1 text-[10px] font-extrabold text-amber-100 animate-pulse flex items-center gap-1">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {state.players[ann.pausedByPlayerId]?.name} playing card…
                    </span>
                  </div>
                )}

                {canPlayCard && myCard && !confirmingCard && (
                  <button
                    type="button"
                    onClick={openCardConfirm}
                    disabled={
                      myCard.id === 'add-player' && (nonParticipants.length === 0 || isMaxPlayersReached)
                    }
                    className="w-full rounded-xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 p-0.5 shadow active:scale-95 transition disabled:opacity-45"
                  >
                    <div className="rounded-[10px] bg-[#140d24]/92 px-2.5 py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-amber-200">
                      <span>{myCard.emoji}</span>
                      <span className="truncate">Bonus: {myCard.name}</span>
                    </div>
                  </button>
                )}

                {/* START BUTTON */}
                <button
                  type="button"
                  onClick={handlePressStart}
                  disabled={isLocked7s || amReady}
                  className={`w-full rounded-xl py-2.5 px-3 text-xs sm:text-sm font-extrabold tracking-wide transition flex items-center justify-center gap-1.5 ${
                    isLocked7s
                      ? 'bg-slate-700/60 border-2 border-slate-500/50 text-slate-300 cursor-not-allowed opacity-75'
                      : amReady
                        ? 'bg-emerald-600/40 border-2 border-emerald-400/60 text-emerald-100 cursor-default'
                        : 'btn-3d-gold text-amber-950'
                  }`}
                >
                  {isLocked7s ? (
                    <>
                      <Lock className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">
                        {ann?.pausedByPlayerId
                          ? 'Bonus Paused…'
                          : `Unlocks in ${lockSeconds}s`}
                      </span>
                    </>
                  ) : amReady ? (
                    '✓ Ready! Waiting…'
                  ) : (
                    '▶ START GAME'
                  )}
                </button>
              </div>

              {/* RIGHT COLUMN (7 cols): Compact 16:9 Rules Box (or Bonus Card Picker if confirming) */}
              <div className="col-span-7">
                {confirmingCard && myCard ? (
                  <div className="rounded-2xl border-2 border-amber-400 bg-[#081a15] p-3 text-left space-y-2">
                    <div className="flex items-center gap-1.5 text-amber-300 font-extrabold text-xs">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Play {myCard.name}? (Paused)
                    </div>

                    {myCard.id === 'add-player' && (
                      <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto">
                        {nonParticipants.map((pid) => {
                          const p = state.players[pid];
                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => setPickedTarget(pid)}
                              className={`flex items-center gap-1.5 rounded-xl border px-2 py-1 text-[11px] font-bold ${
                                pickedTarget === pid
                                  ? 'border-amber-400 bg-amber-400/25 text-white'
                                  : 'border-white/15 bg-white/5 text-amber-100/80'
                              }`}
                            >
                              <PlayerAvatar avatar={p.avatar} size="xs" />
                              <span className="truncate">{p.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {myCard.id === 'pick-game' && (
                      <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto pr-1">
                        {selectableGames.map((gid) => {
                          const m = MINI_GAMES[gid];
                          return (
                            <button
                              key={gid}
                              type="button"
                              onClick={() => setPickedGame(gid)}
                              className={`flex items-center gap-1.5 rounded-xl border px-2 py-1 text-left text-[10px] font-bold ${
                                pickedGame === gid
                                  ? 'border-amber-400 bg-amber-400/25 text-white'
                                  : 'border-white/15 bg-white/5 text-amber-100/80'
                              }`}
                            >
                              <span className="truncate">{m.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={submitCardConfirm}
                        className="flex-1 rounded-xl bg-emerald-500 py-1.5 text-xs font-extrabold text-emerald-950"
                      >
                        ✓ Confirm Card
                      </button>
                      <button
                        type="button"
                        onClick={cancelCardConfirm}
                        className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : customRules ? (
                  <div className="rounded-2xl bg-black/40 border border-white/15 p-2.5 sm:p-3 text-left space-y-2">
                    {customRules.map((r, i) => (
                      <div key={i} className="flex items-center gap-2.5">
                        {r.iconSrc ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <img
                              src={r.iconSrc}
                              alt={r.title}
                              className="h-7 w-7 rounded-lg object-contain bg-white/10 border border-amber-200/50 p-0.5 shadow"
                            />
                            {r.extraIconSrc && (
                              <img
                                src={r.extraIconSrc}
                                alt={r.title}
                                className="h-7 w-7 rounded-lg object-contain bg-white/10 border border-amber-200/50 p-0.5 shadow"
                              />
                            )}
                          </div>
                        ) : (
                          <span className="text-base leading-none shrink-0">{r.icon}</span>
                        )}
                        <p className="text-[11px] sm:text-xs text-amber-50/95 font-semibold leading-snug">
                          <strong className="text-amber-300">{r.title}:</strong> {r.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-black/40 border border-white/15 p-3 text-left space-y-1 text-xs">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      How to Play
                    </div>
                    <p className="text-amber-50/95 font-semibold leading-snug">{meta.instructions}</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {introStage === 'countdown' && (
          <motion.div
            key="mg-countdown-modal-landscape"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#061121]/55 backdrop-blur-[2px]"
          >
            <div className="text-[11px] font-extrabold uppercase tracking-[0.28em] text-amber-200 mb-1.5 drop-shadow">
              Hold Phone Sideways · Tilt to Steer!
            </div>
            <motion.div
              key={`cd-step-ls-${countdownStep}`}
              initial={{ scale: 1.45, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.75, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-b from-red-600 to-red-900 border-4 border-amber-300 shadow-[0_0_45px_rgba(251,191,36,0.65)]"
            >
              <span className="font-display text-6xl font-extrabold text-white drop-shadow">
                {countdownStep}
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {introStage === 'ready' && (
        <motion.div
          key="mg-start-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#061121]/82 backdrop-blur-md p-4 overflow-y-auto"
        >
          <div className="w-full max-w-sm rounded-[2rem] bg-gradient-to-b from-[#15253d]/96 to-[#0b1526]/98 border-2 border-amber-300/75 p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-3.5 my-auto">
            {/* Top Mode Badge + Game Icon */}
            <div className="flex flex-col items-center gap-2">
              <div className="inline-block wood-sign rounded-xl px-3.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-100">
                {mode === 'brawl' ? 'Group Brawl' : '1v1 Steal Duel'} · {meta.durationSec}s
              </div>

              {meta.iconSrc ? (
                <img
                  src={meta.iconSrc}
                  alt={meta.name}
                  className="h-20 w-20 rounded-2xl object-cover border-2 border-amber-300/80 shadow-xl"
                />
              ) : (
                <div className="text-5xl">{meta.emoji}</div>
              )}

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white drop-shadow leading-tight">
                {meta.name}
              </h1>
            </div>

            {/* Rules Box */}
            {customRules ? (
              <div className="rounded-2xl bg-black/35 border border-white/15 p-3 text-left space-y-2.5 text-xs">
                {customRules.map((r, i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    {r.iconSrc ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <img
                          src={r.iconSrc}
                          alt={r.title}
                          className="h-7 w-7 rounded-lg object-cover border border-amber-200/50 shadow"
                        />
                        {r.extraIconSrc && (
                          <img
                            src={r.extraIconSrc}
                            alt={r.title}
                            className="h-7 w-7 rounded-lg object-cover border border-amber-200/50 shadow"
                          />
                        )}
                      </div>
                    ) : (
                      <span className="text-base leading-none shrink-0">{r.icon}</span>
                    )}
                    <p className="text-amber-50/95 font-semibold leading-snug">
                      <strong className="text-amber-300">{r.title}:</strong> {r.desc}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-black/35 border border-white/15 p-3.5 text-left space-y-1.5 text-xs">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  How to Play
                </div>
                <p className="text-amber-50/95 font-semibold leading-relaxed">{meta.instructions}</p>
              </div>
            )}

            {/* Participants & Ready Badges */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {participantIds.map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                const rdy = !isLocked7s && Boolean(mg?.readyPlayerIds?.includes(pid));
                return (
                  <div
                    key={pid}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold ${
                      rdy
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                        : 'bg-white/5 border-white/20 text-slate-200'
                    }`}
                  >
                    <PlayerAvatar avatar={p.avatar} size="xs" />
                    <span>P{p.playerNumber}</span>
                    {rdy ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <span className="text-[10px] opacity-70">…</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Recent Bonus Card Action Notice */}
            {ann && ann.historyLog.length > 0 && (
              <div className="rounded-xl bg-rose-500/25 border border-rose-400/50 px-3 py-1.5 text-[11px] font-extrabold text-rose-100">
                {ann.historyLog[ann.historyLog.length - 1]}
              </div>
            )}

            {/* Someone else pausing to play a Bonus Card */}
            {ann?.pausedByPlayerId && ann.pausedByPlayerId !== myPlayerId && (
              <div className="rounded-xl bg-amber-500/25 border border-amber-300/60 px-3 py-1.5 text-[11px] font-extrabold text-amber-100 animate-pulse flex items-center justify-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                {state.players[ann.pausedByPlayerId]?.name} is playing a Bonus Card!
              </div>
            )}

            {/* Inline Bonus Card Trigger During the 7-Second Lockout */}
            {canPlayCard && myCard && !confirmingCard && (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={openCardConfirm}
                  disabled={
                    myCard.id === 'add-player' && (nonParticipants.length === 0 || isMaxPlayersReached)
                  }
                  className="w-full rounded-2xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 p-0.5 shadow-lg active:scale-95 transition disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <div className="rounded-[14px] bg-[#140d24]/92 px-3.5 py-2.5 flex items-center justify-center gap-2 text-xs font-extrabold text-amber-200">
                    <span className="text-base">{myCard.emoji}</span>
                    <span>Play Bonus Card: {myCard.name}</span>
                  </div>
                </button>
                {myCard.id === 'add-player' && (isMaxPlayersReached || nonParticipants.length === 0) && (
                  <p className="text-[11px] font-bold text-rose-300">
                    Max players reached ({participantIds.length}/{maxPlayersForGame}) — cannot add another player.
                  </p>
                )}
              </div>
            )}

            {/* Inline Bonus Card Confirmation Picker */}
            {confirmingCard && myCard && (
              <div className="rounded-2xl border-2 border-amber-400 bg-[#081a15] p-3.5 text-left space-y-2.5">
                <div className="flex items-center gap-1.5 text-amber-300 font-extrabold text-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> Play {myCard.name}? (Timer Paused)
                </div>

                {myCard.id === 'add-player' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {nonParticipants.map((pid) => {
                      const p = state.players[pid];
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => setPickedTarget(pid)}
                          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                            pickedTarget === pid
                              ? 'border-amber-400 bg-amber-400/25 text-white'
                              : 'border-white/15 bg-white/5 text-amber-100/80'
                          }`}
                        >
                          <PlayerAvatar avatar={p.avatar} size="xs" />
                          <span className="truncate">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {myCard.id === 'pick-game' && (
                  <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {selectableGames.map((gid) => {
                      const m = MINI_GAMES[gid];
                      return (
                        <button
                          key={gid}
                          type="button"
                          onClick={() => setPickedGame(gid)}
                          className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-left text-[11px] font-bold ${
                            pickedGame === gid
                              ? 'border-amber-400 bg-amber-400/25 text-white'
                              : 'border-white/15 bg-white/5 text-amber-100/80'
                          }`}
                        >
                          {m.iconSrc ? (
                            <img
                              src={m.iconSrc}
                              alt={m.name}
                              className="h-5 w-5 rounded object-cover border border-amber-200/40 shrink-0"
                            />
                          ) : (
                            <span>{m.emoji}</span>
                          )}
                          <span className="truncate">{m.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={submitCardConfirm}
                    className="flex-1 rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-emerald-950"
                  >
                    ✓ Confirm Card
                  </button>
                  <button
                    type="button"
                    onClick={cancelCardConfirm}
                    className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* START BUTTON (Greyed out during the 7-second Bonus Card window, then Gold!) */}
            <button
              type="button"
              onClick={handlePressStart}
              disabled={isLocked7s || amReady}
              className={`w-full rounded-2xl py-3.5 text-base font-extrabold tracking-wide transition flex items-center justify-center gap-2 ${
                isLocked7s
                  ? 'bg-slate-700/60 border-2 border-slate-500/50 text-slate-300 cursor-not-allowed opacity-75'
                  : amReady
                    ? 'bg-emerald-600/40 border-2 border-emerald-400/60 text-emerald-100 cursor-default'
                    : 'btn-3d-gold text-amber-950'
              }`}
            >
              {isLocked7s ? (
                <>
                  <Lock className="h-4 w-4 text-amber-300" />
                  <span>
                    {ann?.pausedByPlayerId
                      ? 'Bonus Card Paused…'
                      : `Start Unlocks in ${lockSeconds}s (Bonus Cards)`}
                  </span>
                </>
              ) : amReady ? (
                '✓ Ready! Waiting for Others…'
              ) : (
                '▶ START GAME'
              )}
            </button>
          </div>
        </motion.div>
      )}

      {introStage === 'countdown' && (
        <motion.div
          key="mg-countdown-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#061121]/55 backdrop-blur-[2px]"
        >
          <div className="text-xs font-extrabold uppercase tracking-[0.28em] text-amber-200 mb-2 drop-shadow">
            Get Ready…
          </div>
          <motion.div
            key={`cd-step-${countdownStep}`}
            initial={{ scale: 1.45, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-b from-red-600 to-red-900 border-4 border-amber-300 shadow-[0_0_50px_rgba(251,191,36,0.65)]"
          >
            <span className="font-display text-7xl font-extrabold text-white drop-shadow">
              {countdownStep}
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
