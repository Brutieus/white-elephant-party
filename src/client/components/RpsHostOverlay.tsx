import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Crown, Star, Timer, Trophy } from 'lucide-react';
import type { RPSChoice, RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface RpsHostOverlayProps {
  state: RoomState;
}

const CHOICE_META: Record<
  RPSChoice,
  {
    label: string;
    sprite: string;
    winScene: string;
    winHeadline: string;
    winSub: string;
  }
> = {
  elf: {
    label: 'Elf',
    sprite: '/art/rps-elf.png',
    winScene: '/art/rps-elf-win.png',
    winHeadline: 'ELF RIDES THE REINDEER!',
    winSub: 'Happy Elf hops on for a sleigh-bell rodeo victory!',
  },
  deer: {
    label: 'Reindeer',
    sprite: '/art/rps-deer.png',
    winScene: '/art/rps-deer-win.png',
    winHeadline: 'REINDEER EATS THE CANDY CANE!',
    winSub: 'CRUNCH! Peppermint shards fly everywhere!',
  },
  candy: {
    label: 'Candy Cane',
    sprite: '/art/rps-candy.png',
    winScene: '/art/rps-candy-win.png',
    winHeadline: 'SUGAR CRASH! CANDY CANE WINS!',
    winSub: 'Too much peppermint puts the Elf into a bellyache coma!',
  },
};

export function RpsHostOverlay({ state }: RpsHostOverlayProps) {
  const mg = state.miniGame;
  const rps = mg?.rps;

  const [roundSecsLeft, setRoundSecsLeft] = useState(6);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);
  const lastResolvedRoundRef = useRef<number>(0);

  useEffect(() => {
    setRoundSecsLeft(6);
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    fanfarePlayedRef.current = false;
    lastResolvedRoundRef.current = 0;
  }, [mg?.seed]);

  // 3-2-1 Countdown ticks
  useEffect(() => {
    if (!mg) return;
    if (mg.introStage === 'countdown' && mg.introCountdownStep) {
      if (mg.introCountdownStep !== prevStepRef.current) {
        prevStepRef.current = mg.introCountdownStep;
        sfx.countdownTick(mg.introCountdownStep === 1);
      }
    }
  }, [mg?.introStage, mg?.introCountdownStep]);

  // Play Go chime when active duel begins
  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (!goPlayedRef.current) {
      goPlayedRef.current = true;
      sfx.countdownGo();
    }
  }, [mg?.stage, mg?.introStage]);

  // Per-round 6s pick timer
  useEffect(() => {
    if (
      !mg ||
      mg.stage !== 'playing' ||
      mg.introStage !== 'active' ||
      !rps ||
      rps.currentRound.resolved
    ) {
      return;
    }
    const durMs = rps.currentRound.roundDurationMs || 6000;
    const startPerf = performance.now();
    setRoundSecsLeft(Math.ceil(durMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, durMs - (performance.now() - startPerf));
      setRoundSecsLeft(Math.ceil(rem / 1000));
    }, 100);
    return () => clearInterval(id);
  }, [
    mg?.stage,
    mg?.introStage,
    rps?.currentRound.roundNum,
    rps?.currentRound.resolved,
    rps?.currentRound.roundDurationMs,
  ]);

  // Round reveal sound effect
  useEffect(() => {
    if (!rps?.currentRound.resolved) return;
    if (lastResolvedRoundRef.current !== rps.currentRound.roundNum) {
      lastResolvedRoundRef.current = rps.currentRound.roundNum;
      sfx.rpsRevealOutcome(rps.currentRound.winningChoice ?? null);
    }
  }, [
    rps?.currentRound.resolved,
    rps?.currentRound.roundNum,
    rps?.currentRound.winningChoice,
  ]);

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

  if (!mg || mg.gameId !== 'rps' || !rps) return null;

  const participantIds = mg.participantIds;
  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const round = rps.currentRound;
  const targetWins = rps.targetWins || 2;

  const maxWins =
    participantIds.length > 0
      ? Math.max(0, ...participantIds.map((pid) => rps.wins[pid] ?? 0))
      : 0;
  const leadersCount = participantIds.filter((pid) => (rps.wins[pid] ?? 0) === maxWins).length;

  const totalResultsMs = mg.resultsDurationMs || 10000;
  const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
  const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

  const renderPlayerCard = (pid: string) => {
    const p = state.players[pid];
    if (!p) return null;
    const wins = rps.wins[pid] ?? 0;
    const choice = round.choices[pid];
    const hasLocked = Boolean(choice);
    const wonThisRound = round.resolved && round.roundWinners.includes(pid);

    const isFinalWinner = mg.stage === 'results' && mg.winnerId === pid;
    const isSoleLeader =
      mg.stage === 'playing' && maxWins > 0 && wins === maxWins && leadersCount === 1;
    const emphasized = isFinalWinner || isSoleLeader;

    return (
      <motion.div
        key={pid}
        layout
        transition={{ type: 'spring', stiffness: 320, damping: 25 }}
        animate={{ scale: emphasized ? 1.1 : 0.97 }}
        className={`relative w-[205px] xl:w-[225px] shrink-0 rounded-3xl border-2 px-4 py-3.5 text-center shadow-[0_18px_44px_rgba(0,0,0,0.78)] backdrop-blur-md transition-colors ${
          emphasized
            ? 'bg-gradient-to-b from-[#1c3d32]/96 via-[#102620]/96 to-[#091714]/96 border-amber-300 gold-glow z-20'
            : 'bg-[#101c2c]/92 border-white/20 z-10'
        }`}
      >
        <AnimatePresence>
          {emphasized && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-amber-950 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest mb-1.5 shadow-lg"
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

        <div className="flex flex-col items-center gap-1">
          <PlayerAvatar avatar={p.avatar} size={emphasized ? 'lg' : 'md'} />
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300/90 leading-none mt-0.5">
            Player {p.playerNumber}
          </div>
          <div className="font-display text-lg font-extrabold text-white truncate max-w-[170px] leading-tight">
            {p.name}
          </div>
        </div>

        {/* Best-of-3 Star Win Pips */}
        <div className="mt-2 flex items-center justify-center gap-2">
          {Array.from({ length: targetWins }).map((_, idx) => {
            const filled = idx < wins;
            return (
              <div
                key={idx}
                className={`h-8 w-8 rounded-full border-2 flex items-center justify-center transition-all ${
                  filled
                    ? 'bg-amber-400/30 border-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.75)] scale-105'
                    : 'bg-white/5 border-white/20'
                }`}
              >
                <Star
                  className={`h-4 w-4 ${
                    filled ? 'text-amber-300 fill-amber-300' : 'text-white/25'
                  }`}
                />
              </div>
            );
          })}
        </div>

        {/* Round Status / Revealed Pick */}
        <div className="mt-2.5 min-h-[54px] flex items-center justify-center">
          {round.resolved && choice ? (
            <div
              className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1 ${
                wonThisRound
                  ? 'bg-emerald-500/25 border-emerald-300 text-emerald-100'
                  : 'bg-white/10 border-white/20 text-slate-200'
              }`}
            >
              <img
                src={CHOICE_META[choice].sprite}
                alt={CHOICE_META[choice].label}
                className="h-10 w-10 object-contain drop-shadow"
              />
              <div className="text-left">
                <div className="text-xs font-extrabold leading-tight">
                  {CHOICE_META[choice].label}
                </div>
                <div className="text-[10px] font-bold text-amber-200">
                  {wonThisRound ? '+1 Round Win!' : round.roundWinners.length === 0 ? 'Tie!' : ''}
                </div>
              </div>
            </div>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${
                hasLocked
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                  : 'bg-amber-400/15 border-amber-300/40 text-amber-100 animate-pulse'
              }`}
            >
              {hasLocked ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" /> Locked In!
                </>
              ) : (
                'Secretly Picking…'
              )}
            </span>
          )}
        </div>
      </motion.div>
    );
  };

  const tieChoice =
    round.resolved && round.roundWinners.length === 0
      ? round.choices[participantIds[0]] || 'deer'
      : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 overflow-hidden">
      {/* Top Broadcast Status Banner */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="shrink-0 rounded-2xl bg-[#102038]/95 border-2 border-amber-300/80 px-5 py-2 shadow-[0_14px_32px_rgba(0,0,0,0.75)] backdrop-blur-md flex items-center gap-3.5"
      >
        <img
          src="/art/icon-rps.jpg"
          alt="Elf, Reindeer, Candy Cane"
          className="h-11 w-11 rounded-xl object-cover border border-amber-300 shadow"
        />
        <div className="text-left">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
            Elf · Reindeer · Candy Cane · Best of 3
          </div>
          <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
            {mg.stage === 'results' ? (
              <span className="text-amber-200">
                🏆 Player {state.players[mg.winnerId || '']?.playerNumber} (
                {state.players[mg.winnerId || '']?.name}) Wins the Showdown!
              </span>
            ) : introStage === 'ready' ? (
              'Players: Tap START on Your Phones!'
            ) : introStage === 'countdown' ? (
              `Showdown Starts in ${countdownStep}…`
            ) : round.resolved ? (
              round.winningChoice ? (
                CHOICE_META[round.winningChoice].winHeadline
              ) : (
                `SNOWY CLASH! Both Picked ${CHOICE_META[tieChoice || 'deer'].label} — Throw Again!`
              )
            ) : (
              `Round ${round.roundNum} — Pick Secretly on Your Phones!`
            )}
          </div>
        </div>

        {introStage === 'ready' && (
          <div className="flex flex-wrap items-center gap-1.5 ml-2">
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

        {introStage === 'active' && mg.stage === 'playing' && !round.resolved && (
          <div
            className={`ml-2 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-base font-extrabold tabular-nums ${
              roundSecsLeft <= 2
                ? 'bg-rose-600/35 border-rose-300 text-rose-100 animate-pulse'
                : 'bg-amber-400/20 border-amber-300/55 text-amber-200'
            }`}
          >
            <Timer className="h-4 w-4 text-amber-300" />
            {roundSecsLeft}s
          </div>
        )}
      </motion.div>

      {/* Center 3-2-1 Countdown Badge */}
      <AnimatePresence>
        {introStage === 'countdown' && mg.stage === 'playing' && (
          <motion.div
            key={`tv-rps-cd-${countdownStep}`}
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

      {/* ACTIVE DUEL & ROUND REVEAL ARENA */}
      <AnimatePresence>
        {(introStage === 'active' || mg.stage === 'results') && (
          <motion.div
            key="tv-rps-stage"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="my-auto flex flex-col items-center gap-2.5 w-full max-w-5xl px-2"
          >
            <div className="flex items-center justify-center gap-4 xl:gap-6 w-full">
              {participantIds[0] && renderPlayerCard(participantIds[0])}

              {/* Center Santa's Village Stage: Hierarchy Triangle While Picking -> 3D Victory Scene on Reveal! */}
              <div
                className="relative w-[335px] xl:w-[395px] h-[305px] xl:h-[350px] shrink-0 rounded-3xl border-[3px] border-amber-300/80 overflow-hidden shadow-[0_22px_55px_rgba(0,0,0,0.85)] flex flex-col items-center justify-between p-3"
                style={{
                  backgroundImage: 'url(/art/rps-village-bg.jpg)',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center 65%',
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-b from-[#071328]/55 via-transparent to-[#071328]/80" />

                <div className="relative z-10 rounded-full bg-[#0d1f3a]/90 border border-amber-300/60 px-3.5 py-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-200 shadow">
                  {round.resolved
                    ? round.winningChoice
                      ? `ROUND ${round.roundNum} WINNER!`
                      : `ROUND ${round.roundNum} TIE!`
                    : `ROUND ${round.roundNum} · WHO BEATS WHO`}
                </div>

                <AnimatePresence mode="wait">
                  {round.resolved && round.winningChoice ? (
                    <motion.div
                      key={`win-scene-${round.roundNum}-${round.winningChoice}`}
                      initial={{ scale: 0.55, opacity: 0, y: 16 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      exit={{ scale: 0.8, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 310, damping: 20 }}
                      className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center"
                    >
                      <img
                        src={CHOICE_META[round.winningChoice].winScene}
                        alt={CHOICE_META[round.winningChoice].winHeadline}
                        className="h-52 xl:h-60 w-auto object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.75)]"
                      />
                    </motion.div>
                  ) : round.resolved && tieChoice ? (
                    <motion.div
                      key={`tie-scene-${round.roundNum}`}
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="relative z-10 flex-1 min-h-0 flex items-center justify-center gap-2"
                    >
                      <motion.img
                        animate={{ x: [0, 14, 0], rotate: [0, 10, 0] }}
                        transition={{ duration: 0.45 }}
                        src={CHOICE_META[tieChoice].sprite}
                        alt=""
                        className="h-32 w-32 object-contain drop-shadow-xl"
                      />
                      <span className="font-display text-2xl font-black text-amber-300 drop-shadow">
                        ⚡
                      </span>
                      <motion.img
                        animate={{ x: [0, -14, 0], rotate: [0, -10, 0] }}
                        transition={{ duration: 0.45 }}
                        src={CHOICE_META[tieChoice].sprite}
                        alt=""
                        className="h-32 w-32 object-contain -scale-x-100 drop-shadow-xl"
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`hierarchy-${round.roundNum}`}
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="relative z-10 flex-1 min-h-0 flex items-center justify-center"
                    >
                      <img
                        src="/art/rps-hierarchy.png"
                        alt="Elf beats Reindeer, Reindeer beats Candy Cane, Candy Cane beats Elf"
                        className="h-56 xl:h-64 w-auto object-contain drop-shadow-[0_12px_22px_rgba(0,0,0,0.75)]"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="relative z-10 text-center text-[11px] font-extrabold text-amber-100 drop-shadow px-2 leading-tight">
                  {round.resolved && round.winningChoice
                    ? CHOICE_META[round.winningChoice].winSub
                    : round.resolved
                      ? 'Same pick! Re-throwing next round…'
                      : 'Elf → Reindeer → Candy Cane → Elf'}
                </div>
              </div>

              {participantIds[1] && renderPlayerCard(participantIds[1])}
            </div>

            {mg.stage === 'results' && !state.practiceMode && (
              <div className="shrink-0 rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-72">
                <div className="text-[11px] font-extrabold text-amber-200">
                  Clearing scoreboard in {resultsSecsLeft}s…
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
