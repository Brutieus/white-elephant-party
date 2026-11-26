import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Crown, Dices, Star, Timer, Trophy, X } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface ChristmasTriviaHostOverlayProps {
  state: RoomState;
}

function getDieSprite(face: number): string {
  const clamped = Math.max(1, Math.min(6, Math.round(face)));
  return `/art/memory-die-${clamped}.png`;
}

/**
 * Host TV Screen Overlay for "Christmas Trivia" (`holiday-trivia`):
 * - Displays the snow-capped wooden Christmas Trivia signboard with Question X/5 & multiple-choice options.
 * - Displays every participating player's 3D Avatar, Name, and Current Score (scaling the leader larger w/ WINNING!).
 * - At the end of EVERY question (`reveal`), clearly displays RIGHT! (+1) or WRONG! on each player's card
 *   and raises right players' scores by +1!
 * - If tied after 5 rounds, transitions to the 3D Two-Dice Roll-Off (`dice-tiebreak`)!
 */
export function ChristmasTriviaHostOverlay({ state }: ChristmasTriviaHostOverlayProps) {
  const mg = state.miniGame;
  const triv = mg?.trivia;

  const [secsLeft, setSecsLeft] = useState(15);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);
  const lastRevealRoundRef = useRef<number>(0);

  useEffect(() => {
    setSecsLeft(15);
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    fanfarePlayedRef.current = false;
    lastRevealRoundRef.current = 0;
  }, [mg?.seed]);

  // Countdown ticks (3, 2, 1)
  useEffect(() => {
    if (!mg) return;
    if (mg.introStage === 'countdown' && mg.introCountdownStep) {
      if (mg.introCountdownStep !== prevStepRef.current) {
        prevStepRef.current = mg.introCountdownStep;
        sfx.countdownTick(mg.introCountdownStep === 1);
      }
    }
  }, [mg?.introStage, mg?.introCountdownStep]);

  // Play Go chime when active game starts
  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (!goPlayedRef.current) {
      goPlayedRef.current = true;
      sfx.countdownGo();
    }
  }, [mg?.stage, mg?.introStage]);

  // Per-question 12s countdown
  useEffect(() => {
    if (
      !mg ||
      mg.stage !== 'playing' ||
      mg.introStage !== 'active' ||
      !triv ||
      triv.phase !== 'question'
    ) {
      return;
    }
    const durMs = triv.phaseDurationMs || 15000;
    const startPerf = performance.now();
    setSecsLeft(Math.ceil(durMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, durMs - (performance.now() - startPerf));
      setSecsLeft(Math.ceil(rem / 1000));
    }, 100);
    return () => clearInterval(id);
  }, [mg?.stage, mg?.introStage, triv?.roundNum, triv?.phase, triv?.phaseDurationMs]);

  // Play chime/buzz on each round's Right/Wrong reveal
  useEffect(() => {
    if (!triv || triv.phase !== 'reveal') return;
    if (lastRevealRoundRef.current !== triv.roundNum) {
      lastRevealRoundRef.current = triv.roundNum;
      const anyRight = Object.values(triv.lastRoundResults || {}).some((r) => r === 'right');
      if (anyRight) sfx.binSortMatch();
      else sfx.snowballHitFriendly();
    }
  }, [triv?.phase, triv?.roundNum, triv?.lastRoundResults]);

  // 10s final results countdown + victory fanfare
  useEffect(() => {
    if (mg?.stage !== 'results') return;
    if (!fanfarePlayedRef.current) {
      fanfarePlayedRef.current = true;
      sfx.fanfare();
    }
    const totalMs = mg.resultsDurationMs || 10000;
    const startedPerf = performance.now();
    setResultsRemMs(totalMs);
    const id = setInterval(() => {
      setResultsRemMs(Math.max(0, totalMs - (performance.now() - startedPerf)));
    }, 120);
    return () => clearInterval(id);
  }, [mg?.stage, mg?.resultsDurationMs]);

  if (!mg || mg.gameId !== 'holiday-trivia' || !triv) return null;

  const participantIds = mg.participantIds;
  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const roundNum = triv.roundNum || 1;
  const totalRounds = triv.totalRounds || 5;
  const currentQ = triv.questions[roundNum - 1];

  const maxScore =
    participantIds.length > 0
      ? Math.max(0, ...participantIds.map((pid) => mg.scores[pid] ?? 0))
      : 0;
  const leadersCount = participantIds.filter((pid) => (mg.scores[pid] ?? 0) === maxScore).length;

  const totalResultsMs = mg.resultsDurationMs || 10000;
  const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
  const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

  // ==================== 2-DICE TIEBREAKER ARENA ON HOST TV ====================
  if (mg.stage === 'playing' && triv.phase === 'dice-tiebreak') {
    return (
      <motion.div
        key="trivia-tv-dice"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center p-4 bg-[#071529]/90 backdrop-blur-md gap-4 overflow-hidden rounded-3xl"
      >
        <div className="rounded-3xl bg-gradient-to-b from-[#784722] to-[#3a1f0d] border-2 border-amber-300 px-7 py-3 text-center shadow-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
            <Dices className="h-4 w-4" /> Tiebreaker Dice Roll-Off{' '}
            {triv.diceRound > 1 ? `· Round ${triv.diceRound}` : ''}
          </div>
          <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-white mt-0.5">
            Tied at {maxScore}/{totalRounds} Points! Tap Phones to Roll Two Dice!
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6">
          {triv.tiedPlayerIds.map((pid) => {
            const p = state.players[pid];
            if (!p) return null;
            const roll = triv.diceRolls[pid];
            const sum = roll ? roll[0] + roll[1] : null;
            return (
              <motion.div
                key={pid}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                className="min-w-[235px] rounded-3xl bg-gradient-to-b from-[#593216]/96 to-[#2b170a]/98 border-2 border-amber-300/80 p-5 text-center shadow-[0_20px_50px_rgba(0,0,0,0.8)] flex flex-col items-center gap-2.5"
              >
                <div className="flex items-center justify-center gap-3 py-1">
                  {[0, 1].map((dIdx) => (
                    <motion.img
                      key={dIdx}
                      src={getDieSprite(roll ? roll[dIdx] : dIdx === 0 ? 5 : 6)}
                      alt="Die"
                      animate={
                        roll
                          ? { scale: [0.8, 1.15, 1], rotate: [12, -6, 0] }
                          : { y: [0, -6, 0], rotate: [-4, 4, -4] }
                      }
                      transition={{
                        duration: roll ? 0.35 : 1.1,
                        repeat: roll ? 0 : Infinity,
                      }}
                      className={`h-20 w-20 object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)] ${
                        roll ? '' : 'opacity-65'
                      }`}
                    />
                  ))}
                </div>

                {sum !== null ? (
                  <div className="rounded-full bg-amber-400 text-amber-950 px-4 py-0.5 font-display text-xl font-black shadow">
                    Rolled {sum}!
                  </div>
                ) : (
                  <div className="rounded-full bg-white/10 border border-amber-200/35 px-3.5 py-0.5 text-xs font-extrabold text-amber-200 animate-pulse">
                    Tap Phone to Roll…
                  </div>
                )}

                <div className="flex items-center gap-2.5 pt-1">
                  <PlayerAvatar avatar={p.avatar} size="md" />
                  <div className="text-left">
                    <div className="text-[10px] font-extrabold uppercase text-amber-300">
                      Player {p.playerNumber}
                    </div>
                    <div className="font-display text-lg font-extrabold text-white leading-tight">
                      {p.name}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 overflow-hidden">
      {/* ==================== TOP WOODEN CHRISTMAS TRIVIA SIGNBOARD ==================== */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative shrink-0 w-full max-w-4xl rounded-3xl bg-gradient-to-b from-[#784722]/96 via-[#5e3518]/96 to-[#42220d]/96 border-[3px] border-[#c68b59] p-3 pt-4 shadow-[0_16px_38px_rgba(0,0,0,0.78)] backdrop-blur-md mt-2"
      >
        <div className="pointer-events-none absolute -top-2 left-5 right-5 h-3.5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
        <img
          src="/art/carol-bow-topper.png"
          alt=""
          className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 h-10 w-auto object-contain drop-shadow"
        />

        {introStage === 'active' && mg.stage === 'playing' && currentQ ? (
          <div className="rounded-2xl bg-gradient-to-b from-[#fbf3e4] via-[#f4e6ce] to-[#e7d4b5] border-2 border-[#c7ab82] px-4 py-2.5 shadow-inner space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full bg-[#784722] px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-amber-100 shrink-0">
                Question {roundNum} / {totalRounds}
              </span>

              <h2 className="font-display text-base lg:text-xl font-extrabold text-[#2b1708] text-center leading-snug flex-1">
                {currentQ.question}
              </h2>

              <span
                className={`inline-flex items-center gap-1 rounded-xl border-2 px-3 py-1 text-sm font-extrabold tabular-nums shrink-0 ${
                  triv.phase === 'reveal'
                    ? 'bg-emerald-800 border-emerald-300 text-emerald-100'
                    : secsLeft <= 3
                      ? 'bg-rose-800 border-amber-200 text-white animate-pulse'
                      : 'bg-[#42220d] border-amber-300 text-amber-200'
                }`}
              >
                <Timer className="h-4 w-4 text-amber-300" />
                {triv.phase === 'reveal' ? 'Answer!' : `${secsLeft}s`}
              </span>
            </div>

            {/* 4 Options Strip on TV (Highlights Correct Answer on Reveal!) */}
            <div className="grid grid-cols-4 gap-2">
              {currentQ.options.map((opt, idx) => {
                const isRightOpt = triv.phase === 'reveal' && idx === currentQ.correctIndex;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border px-2.5 py-1.5 text-center font-display text-xs lg:text-sm font-extrabold leading-tight transition-all ${
                      isRightOpt
                        ? 'bg-emerald-600 border-emerald-200 text-white shadow-[0_0_16px_rgba(16,185,129,0.75)] scale-[1.03]'
                        : triv.phase === 'reveal'
                          ? 'bg-[#efe1c8]/65 border-[#cbb089]/50 text-[#4a2b13]/55'
                          : 'bg-white/85 border-[#c7ab82] text-[#2b1708]'
                    }`}
                  >
                    {isRightOpt ? `✓ ${opt}` : opt}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 px-2 py-1">
            <div className="flex items-center gap-3">
              <img
                src="/art/icon-christmas-trivia.jpg"
                alt="Christmas Trivia"
                className="h-11 w-11 rounded-xl object-cover border border-amber-300 shadow"
              />
              <div className="text-left">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
                  Christmas Trivia · 5 Rounds
                </div>
                <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
                  {mg.stage === 'results' ? (
                    <span className="text-amber-200">
                      🏆 Player {state.players[mg.winnerId || '']?.playerNumber} (
                      {state.players[mg.winnerId || '']?.name}) Wins Christmas Trivia!
                    </span>
                  ) : introStage === 'ready' ? (
                    'Players: Tap START on Your Phones!'
                  ) : (
                    `Trivia Starts in ${countdownStep}…`
                  )}
                </div>
              </div>
            </div>

            {introStage === 'ready' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {participantIds.map((pid) => {
                  const p = state.players[pid];
                  const rdy = Boolean(mg.readyPlayerIds?.includes(pid));
                  if (!p) return null;
                  return (
                    <span
                      key={pid}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${
                        rdy
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                          : 'bg-white/5 border-white/20 text-slate-300'
                      }`}
                    >
                      P{p.playerNumber} {rdy ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : '…'}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </motion.div>

      {/* Center 3-2-1 Countdown Badge */}
      <AnimatePresence>
        {introStage === 'countdown' && mg.stage === 'playing' && (
          <motion.div
            key={`tv-trivia-cd-${countdownStep}`}
            initial={{ scale: 1.45, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="my-auto flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-red-600 to-red-900 border-4 border-amber-200 shadow-[0_0_45px_rgba(251,191,36,0.65)]"
          >
            <span className="font-display text-6xl font-extrabold text-white">
              {countdownStep}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== PLAYER AVATARS, NAMES, LIVE SCORES & RIGHT/WRONG REVEALS ==================== */}
      <AnimatePresence>
        {(introStage === 'active' || mg.stage === 'results') && (
          <motion.div
            key="trivia-player-cards"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="my-auto flex flex-col items-center gap-2.5 w-full max-w-5xl px-2"
          >
            <div className="flex flex-wrap items-center justify-center gap-4 w-full">
              {participantIds.map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                const pts = mg.scores[pid] ?? 0;
                const locked = triv.answers[pid] !== undefined;
                const roundResult = triv.phase === 'reveal' ? triv.lastRoundResults[pid] : undefined;

                const isFinalWinner = mg.stage === 'results' && mg.winnerId === pid;
                const isSoleLeader =
                  mg.stage === 'playing' && maxScore > 0 && pts === maxScore && leadersCount === 1;
                const emphasized = isFinalWinner || isSoleLeader;

                return (
                  <motion.div
                    key={pid}
                    layout
                    transition={{ type: 'spring', stiffness: 330, damping: 25 }}
                    animate={{ scale: emphasized ? 1.11 : 0.96 }}
                    className={`relative min-w-[180px] rounded-3xl border-2 px-4 py-3.5 text-center shadow-[0_18px_44px_rgba(0,0,0,0.78)] backdrop-blur-md transition-colors ${
                      roundResult === 'right'
                        ? 'bg-gradient-to-b from-emerald-800/96 via-emerald-900/96 to-[#07261a]/96 border-emerald-300 shadow-[0_0_30px_rgba(16,185,129,0.65)] z-20'
                        : roundResult === 'wrong'
                          ? 'bg-gradient-to-b from-rose-900/95 via-[#3f0d16]/95 to-[#22070c]/95 border-rose-400/85 z-10'
                          : emphasized
                            ? 'bg-gradient-to-b from-[#6e411f]/96 via-[#4a2912]/96 to-[#2c1709]/96 border-amber-300 gold-glow z-20'
                            : 'bg-[#121e33]/92 border-white/20 z-10'
                    }`}
                  >
                    {/* WINNING! / WINNER! Crown Tag */}
                    <AnimatePresence>
                      {emphasized && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.8 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-amber-950 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest mb-1 shadow-lg"
                        >
                          {isFinalWinner ? (
                            <>
                              <Trophy className="h-3 w-3" /> WINNER!
                            </>
                          ) : (
                            <>
                              <Crown className="h-3 w-3" /> WINNING!
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="flex flex-col items-center gap-0.5">
                      <PlayerAvatar avatar={p.avatar} size={emphasized ? 'lg' : 'md'} />
                      <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300/90 mt-0.5">
                        Player {p.playerNumber}
                      </div>
                      <div className="font-display text-base lg:text-lg font-extrabold text-white truncate max-w-[148px] leading-tight">
                        {p.name}
                      </div>
                    </div>

                    {/* Live Point Total (Animates Pop Whenever Raised by +1!) */}
                    <motion.div
                      key={`pts-${pid}-${pts}`}
                      initial={{ scale: 1.32 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 380, damping: 18 }}
                      className={`mt-1 inline-flex items-center justify-center gap-1 font-display font-extrabold tabular-nums ${
                        emphasized ? 'text-3xl text-amber-300' : 'text-2xl text-amber-100'
                      }`}
                    >
                      <Star className="h-5 w-5 text-amber-300 fill-amber-300" />
                      <span>{pts}</span>
                      <span className="text-xs font-bold text-amber-200/80 ml-0.5">
                        / {totalRounds}
                      </span>
                    </motion.div>

                    {/* End-of-Question RIGHT (+1) / WRONG Badge or Live Thinking/Locked Status */}
                    {mg.stage === 'playing' && (
                      <div className="mt-1.5 min-h-[28px] flex items-center justify-center">
                        {roundResult === 'right' ? (
                          <motion.span
                            initial={{ scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-400 text-emerald-950 px-3 py-0.5 text-xs font-black uppercase tracking-wider shadow-lg"
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" /> RIGHT! +1
                          </motion.span>
                        ) : roundResult === 'wrong' ? (
                          <motion.span
                            initial={{ scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="inline-flex items-center gap-1 rounded-full bg-rose-500 text-white px-3 py-0.5 text-xs font-black uppercase tracking-wider shadow-lg"
                          >
                            <X className="h-3.5 w-3.5 stroke-[3]" /> WRONG!
                          </motion.span>
                        ) : locked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-400 text-emerald-100 px-3 py-0.5 text-[11px] font-extrabold">
                            <Check className="h-3 w-3 text-emerald-300" /> Locked In!
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-100 px-3 py-0.5 text-[11px] font-extrabold animate-pulse">
                            Thinking…
                          </span>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>

            {mg.stage === 'results' && !state.practiceMode && (
              <div className="shrink-0 rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-80">
                <div className="text-[11px] font-extrabold text-amber-200">
                  Winner chooses to Steal or Save gift in {resultsSecsLeft}s…
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden mt-1">
                  <div
                    className="h-full bg-gradient-to-r from-amber-300 to-emerald-400 transition-all duration-150"
                    style={{ width: `${resultsPct}%` }}
                  />
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div />
    </div>
  );
}
