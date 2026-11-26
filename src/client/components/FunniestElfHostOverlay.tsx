import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Star, Timer, Trophy, Volume2, Vote } from 'lucide-react';
import type { MiniGameState, RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface FunniestElfHostOverlayProps {
  state: RoomState;
  myPlayerId?: string;
  onVote?: (targetParticipantId: string) => void;
}

const FAIRY_BULBS = ['#fde047', '#fb923c', '#fef08a', '#fbbf24', '#fde047', '#facc15', '#fde047'];

/**
 * Dedicated Between-Question Score Recap Screen on Host TV:
 * Shows each player's 3D Avatar + Username, pops up "+100" / "+200" for 1.3s,
 * and then smoothly rolls their total score up to the new updated score!
 */
function HostScoreRecapStage({ state, mg }: { state: RoomState; mg: MiniGameState }) {
  const elf = mg.funniestElf!;
  const qIdx = elf.currentVoteQuestionIdx;
  const totalQuestions = elf.questions.length || 5;
  const displayOrder =
    elf.scoreboardOrder && elf.scoreboardOrder.length > 0
      ? elf.scoreboardOrder
      : mg.participantIds;

  const [rollProgress, setRollProgress] = useState(0);
  const [merged, setMerged] = useState(false);

  useEffect(() => {
    setRollProgress(0);
    setMerged(false);
    const startPerf = performance.now();
    let chimePlayed = false;
    let raf = 0;

    const tick = () => {
      const elapsed = performance.now() - startPerf;
      if (elapsed >= 1300) {
        if (!chimePlayed) {
          chimePlayed = true;
          setMerged(true);
          sfx.jingleChime();
        }
        const p = Math.min(1, (elapsed - 1300) / 850);
        const eased = 1 - Math.pow(1 - p, 3);
        setRollProgress(eased);
        if (p >= 1) return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mg.seed, qIdx]);

  const gridCols =
    displayOrder.length === 3
      ? 'grid-cols-3 max-w-5xl'
      : displayOrder.length >= 4
        ? 'grid-cols-2 lg:grid-cols-4 max-w-6xl'
        : 'grid-cols-2 max-w-4xl';

  return (
    <motion.div
      key={`host-score-recap-${qIdx}`}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-5 overflow-hidden rounded-3xl"
      style={{
        backgroundImage: 'url(/art/funniest-elf-tv-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[#081222]/78 backdrop-blur-[2px]" />

      {/* Top Snow-Capped Wooden Score Recap Signboard */}
      <div className="relative z-10 shrink-0 w-full max-w-3xl rounded-[28px] bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-[3px] border-[#9e6234] px-6 pt-6 pb-4 text-center shadow-[0_18px_44px_rgba(0,0,0,0.8)] mt-2">
        <div className="pointer-events-none absolute -top-2.5 left-6 right-6 h-4 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
        <div className="pointer-events-none absolute top-1.5 inset-x-12 flex items-center justify-between">
          {FAIRY_BULBS.map((c, i) => (
            <span
              key={i}
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: c, boxShadow: `0 0 8px ${c}, 0 0 14px ${c}` }}
            />
          ))}
        </div>
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-xl bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#881313] border-2 border-[#fca5a5]/65 px-5 py-0.5 text-xs font-black uppercase tracking-widest text-white shadow-md whitespace-nowrap">
          SCORE RECAP · QUESTION {qIdx + 1} OF {totalQuestions}
        </div>
        <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-white drop-shadow">
          Funniest Elf <span className="text-[#fde047]">Scoreboard</span>
        </h2>
      </div>

      {/* Player Score Cards: Avatar + Username + Pop-Up (+100 / +200) -> Animated Total Roll-Up! */}
      <div className={`relative z-10 my-auto grid ${gridCols} gap-4 w-full items-stretch`}>
        {displayOrder.map((pid, idx) => {
          const p = state.players[pid];
          if (!p) return null;
          const votes = elf.lastQuestionVoteCounts?.[pid] || 0;
          const earned = votes * 100;
          const targetScore = mg.scores[pid] || 0;
          const prevScore =
            elf.previousScores?.[pid] !== undefined
              ? elf.previousScores[pid]
              : Math.max(0, targetScore - earned);
          const displayedScore = Math.round(prevScore + earned * rollProgress);
          const answerText = elf.answersByPlayer?.[pid]?.[qIdx] || '';

          return (
            <motion.div
              key={pid}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.08 }}
              className={`relative rounded-3xl border-[3px] p-4 pt-5 shadow-[0_20px_44px_rgba(0,0,0,0.78)] flex flex-col items-center justify-between gap-2.5 text-center ${
                earned > 0
                  ? 'bg-gradient-to-b from-[#6e401f] via-[#4a2b14] to-[#1e4625] border-emerald-300 ring-2 ring-emerald-300/55'
                  : 'bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-[#9e6234]'
              }`}
            >
              <div className="pointer-events-none absolute -top-2 left-5 right-5 h-3.5 rounded-full bg-gradient-to-b from-white to-[#cbd5e1] shadow-sm" />

              {/* Floating Pop-Up +100 / +200 Badge */}
              <div className="h-8 flex items-center justify-center">
                {earned > 0 ? (
                  <motion.div
                    initial={{ scale: 0, y: 12, opacity: 0 }}
                    animate={
                      merged
                        ? { scale: [1.28, 0.92, 1.02], y: 0, opacity: 1 }
                        : { scale: [0, 1.32, 1.08], y: 0, opacity: 1 }
                    }
                    transition={{ duration: 0.42 }}
                    className="inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-[#6ee755] to-[#1e9c21] border-2 border-lime-200 px-4 py-0.5 text-sm lg:text-base font-black text-white shadow-[0_0_20px_rgba(74,222,128,0.75)] tabular-nums"
                  >
                    +{earned} PTS!
                  </motion.div>
                ) : (
                  <span className="rounded-full bg-black/35 border border-white/15 px-3 py-0.5 text-xs font-extrabold text-amber-100/65">
                    +0 pts
                  </span>
                )}
              </div>

              {/* Avatar & Username */}
              <div className="flex flex-col items-center gap-1">
                <PlayerAvatar avatar={p.avatar} size="lg" />
                <div className="font-display text-lg lg:text-xl font-extrabold text-white truncate max-w-[180px] mt-0.5">
                  {p.name}
                </div>
                {answerText && (
                  <div className="text-xs font-bold text-amber-200/85 line-clamp-2 px-1 leading-snug">
                    &ldquo;{answerText}&rdquo;
                  </div>
                )}
              </div>

              {/* Animated Rolling Total Score Plate */}
              <motion.div
                animate={merged && earned > 0 ? { scale: [1, 1.22, 1] } : { scale: 1 }}
                transition={{ duration: 0.38 }}
                className="w-full rounded-2xl bg-[#221106] border-2 border-amber-300 px-4 py-2 shadow-inner"
              >
                <div className="text-[10px] font-black uppercase tracking-widest text-amber-300/85">
                  Total Score
                </div>
                <div className="font-display text-2xl lg:text-3xl font-black text-[#fde047] tabular-nums leading-tight">
                  {displayedScore}
                </div>
              </motion.div>
            </motion.div>
          );
        })}
      </div>

      <div className="relative z-10 shrink-0 rounded-full bg-black/50 border border-amber-200/35 px-5 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-200">
        {qIdx + 1 < totalQuestions
          ? `Up Next: Question ${qIdx + 2} of ${totalQuestions}…`
          : 'Final Question Complete — Crowning the Funniest Elf!'}
      </div>
    </motion.div>
  );
}

export function FunniestElfHostOverlay({
  state,
  myPlayerId,
  onVote,
}: FunniestElfHostOverlayProps) {
  const mg = state.miniGame;
  const elf = mg?.funniestElf;

  const [voteSecsLeft, setVoteSecsLeft] = useState(20);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const lastVoteKeyRef = useRef<string>('');
  const fanfarePlayedRef = useRef(false);

  useEffect(() => {
    setVoteSecsLeft(20);
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    lastVoteKeyRef.current = '';
    fanfarePlayedRef.current = false;
  }, [mg?.seed]);

  // 3-2-1 Countdown audio ticks
  useEffect(() => {
    if (!mg) return;
    if (mg.introStage === 'countdown' && mg.introCountdownStep) {
      if (mg.introCountdownStep !== prevStepRef.current) {
        prevStepRef.current = mg.introCountdownStep;
        sfx.countdownTick(mg.introCountdownStep === 1);
      }
    }
    if (mg.introStage === 'active' && !goPlayedRef.current) {
      goPlayedRef.current = true;
      sfx.countdownGo();
    }
  }, [mg?.introStage, mg?.introCountdownStep]);

  // 10s Voting countdown
  useEffect(() => {
    if (!mg || !elf || elf.phase !== 'voting-question') return;
    const vKey = `${mg.seed}:vote:${elf.currentVoteQuestionIdx}`;
    if (lastVoteKeyRef.current !== vKey) {
      lastVoteKeyRef.current = vKey;
      sfx.pop();
    }
    const totalMs = elf.phaseDurationMs || 20000;
    const startedPerf = performance.now();
    setVoteSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setVoteSecsLeft(Math.ceil(rem / 1000));
    }, 100);
    return () => clearInterval(id);
  }, [mg?.seed, elf?.phase, elf?.currentVoteQuestionIdx, elf?.phaseDurationMs]);

  // 10s Winner Celebration bar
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

  if (!mg || mg.gameId !== 'majority-rules') return null;

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const totalQuestions = elf?.questions.length || 5;

  // ==================== STAGE A: FINAL WINNER REVEAL (`results`) ====================
  if (mg.stage === 'results') {
    const winnerId = mg.winnerId || mg.participantIds[0];
    const winner = state.players[winnerId];
    const sorted = [...mg.participantIds].sort(
      (a, b) => (mg.scores[b] || 0) - (mg.scores[a] || 0)
    );
    const totalResultsMs = mg.resultsDurationMs || 10000;
    const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
    const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

    return (
      <motion.div
        key="funniest-elf-results"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center p-5 overflow-hidden gap-4 rounded-3xl"
        style={{
          backgroundImage: 'url(/art/funniest-elf-tv-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[#081222]/75 backdrop-blur-[2px]" />

        <div className="relative z-10 w-full max-w-xl rounded-[30px] bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-[3px] border-amber-300 px-6 pt-7 pb-5 text-center shadow-[0_22px_55px_rgba(0,0,0,0.82)]">
          <div className="pointer-events-none absolute -top-2.5 left-6 right-6 h-4 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
          <div className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-xl bg-gradient-to-b from-[#dc2626] to-[#991b1b] border-2 border-amber-200/75 px-5 py-0.5 text-xs font-black uppercase tracking-widest text-white shadow-lg whitespace-nowrap">
            <Trophy className="inline h-3.5 w-3.5 mr-1 -mt-0.5 text-amber-200" />
            THE FUNNIEST ELF CHAMPION
          </div>

          {winner && (
            <div className="flex items-center justify-center gap-4 mt-1">
              <PlayerAvatar avatar={winner.avatar} size="lg" />
              <div className="text-left">
                <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
                  All 5 Questions Voted · Player {winner.playerNumber}
                </div>
                <div className="font-display text-3xl lg:text-4xl font-extrabold text-white leading-tight">
                  {winner.name} Wins!
                </div>
                <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/30 border border-emerald-300 px-3.5 py-0.5 text-sm font-black text-emerald-200">
                  <Sparkles className="h-3.5 w-3.5" /> {mg.scores[winner.id] || 0} Points
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-center gap-3 max-w-4xl">
          {sorted.map((pid, idx) => {
            const p = state.players[pid];
            const pts = mg.scores[pid] || 0;
            const isWin = pid === winnerId;
            return (
              <div
                key={pid}
                className={`flex items-center gap-2.5 rounded-2xl border-2 px-4 py-2.5 shadow-xl ${
                  isWin
                    ? 'bg-gradient-to-b from-[#6e401f] to-[#3b1f0c] border-amber-300 ring-2 ring-amber-300/50'
                    : 'bg-[#2a170b]/92 border-[#8b552c]/80'
                }`}
              >
                <span className="font-display text-lg font-black text-amber-300">#{idx + 1}</span>
                {p && <PlayerAvatar avatar={p.avatar} size="sm" />}
                <div className="text-left">
                  <div className="text-xs font-extrabold text-white">{p?.name || 'Elf'}</div>
                  <div className="text-sm font-black text-[#fde047] tabular-nums">{pts} pts</div>
                </div>
              </div>
            );
          })}
        </div>

        {!state.practiceMode && (
          <div className="relative z-10 rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-72">
            <div className="text-[11px] font-extrabold text-amber-200">
              Continuing in {resultsSecsLeft}s…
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
    );
  }

  // ==================== STAGE B1: DEDICATED BETWEEN-QUESTION SCORE RECAP (`tally-question`) ====================
  if (elf && elf.phase === 'tally-question') {
    return <HostScoreRecapStage state={state} mg={mg} />;
  }

  // ==================== STAGE B2: QUESTION VOICE READOUT -> 10S ANONYMOUS VOTING (`reading-question` | `voting-question`) ====================
  if (elf && (elf.phase === 'reading-question' || elf.phase === 'voting-question')) {
    const qIdx = elf.currentVoteQuestionIdx;
    const questionText = elf.questions[qIdx] || '';
    const voteOrder = elf.currentVoteOrder.length > 0 ? elf.currentVoteOrder : mg.participantIds;
    const isReading = elf.phase === 'reading-question';
    const myVote = myPlayerId ? elf.currentVotes[myPlayerId] : undefined;
    const canInteractiveVote = Boolean(
      onVote && myPlayerId && state.practiceMode && elf.phase === 'voting-question'
    );

    const gridCols =
      voteOrder.length === 3
        ? 'grid-cols-3 max-w-5xl'
        : voteOrder.length >= 4
          ? 'grid-cols-2 lg:grid-cols-4 max-w-6xl'
          : 'grid-cols-2 max-w-4xl';

    return (
      <motion.div
        key={`elf-vote-${qIdx}`}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        className={`${canInteractiveVote ? 'pointer-events-auto' : 'pointer-events-none'} absolute inset-0 z-30 flex flex-col items-center justify-between p-4 overflow-hidden rounded-3xl`}
        style={{
          backgroundImage: 'url(/art/funniest-elf-tv-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[#081222]/76 backdrop-blur-[2px]" />

        {/* TOP SNOW-CAPPED WOODEN QUESTION BOARD WITH FAIRY LIGHTS & CRIMSON PLAQUE */}
        <div className="relative z-10 shrink-0 w-full max-w-4xl rounded-[28px] bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-[3px] border-[#8b552c] px-5 pt-6 pb-3.5 shadow-[0_18px_44px_rgba(0,0,0,0.78)] mt-2">
          <div className="pointer-events-none absolute -top-2.5 left-6 right-6 h-3.5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />

          <div className="pointer-events-none absolute top-1.5 inset-x-10 flex items-center justify-between">
            {FAIRY_BULBS.map((c, i) => (
              <span
                key={i}
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: c, boxShadow: `0 0 8px ${c}, 0 0 14px ${c}` }}
              />
            ))}
          </div>

          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-xl bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#881313] border-2 border-[#fca5a5]/60 px-4 py-0.5 text-xs font-black uppercase tracking-widest text-white shadow-md whitespace-nowrap">
            QUESTION {qIdx + 1} OF {totalQuestions}
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/35 border border-amber-200/35 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-200 shrink-0">
              {isReading ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-amber-300 animate-pulse" /> Reading Question…
                </>
              ) : (
                <>
                  <Vote className="h-3.5 w-3.5 text-emerald-300" /> Vote Best Answer!
                </>
              )}
            </div>

            <h2 className="font-display text-lg lg:text-2xl font-extrabold text-white text-center leading-snug flex-1">
              {questionText}
            </h2>

            {isReading ? (
              <div className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-400/20 border-2 border-amber-300 px-3.5 py-1 text-xs font-black uppercase text-amber-200 shrink-0 animate-pulse">
                20s Vote Next!
              </div>
            ) : (
              <div
                className={`inline-flex items-center gap-1.5 rounded-2xl border-2 px-3.5 py-1 text-lg font-black tabular-nums shrink-0 ${
                  voteSecsLeft <= 3
                    ? 'bg-red-700 border-amber-200 text-white animate-pulse'
                    : 'bg-[#2a1508] border-amber-300 text-amber-200'
                }`}
              >
                <Timer className="h-4 w-4 text-amber-300" />
                {voteSecsLeft}s
              </div>
            )}
          </div>
        </div>

        {/* FRESHLY RANDOMIZED ANONYMOUS ANSWER CARDS (NO NAMES ATTACHED!) */}
        <div className={`relative z-10 my-auto grid ${gridCols} gap-3.5 w-full items-stretch`}>
          {voteOrder.map((pid, idx) => {
            const answer = elf.answersByPlayer[pid]?.[qIdx] || 'Caught eating cookies!';
            const isMine = Boolean(myPlayerId && pid === myPlayerId && voteOrder.length > 1);
            const isMyPick = myVote === pid;
            const clickable = canInteractiveVote && !myVote && !isMine;

            return (
              <motion.div
                key={`${qIdx}-${pid}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.06 }}
                onClick={() => {
                  if (clickable && onVote) onVote(pid);
                }}
                className={`relative rounded-3xl bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-2 p-3 pt-4 shadow-[0_18px_40px_rgba(0,0,0,0.75)] flex flex-col gap-2.5 transition ${
                  isMyPick
                    ? 'border-emerald-400 ring-2 ring-emerald-300/70'
                    : clickable
                      ? 'border-amber-300/80 cursor-pointer hover:scale-[1.02] hover:border-emerald-300'
                      : 'border-[#9e6234]/85'
                }`}
              >
                <div className="pointer-events-none absolute -top-1.5 left-4 right-4 h-3 rounded-full bg-gradient-to-b from-white to-[#cbd5e1] shadow-sm" />

                <div className="rounded-xl bg-gradient-to-b from-[#c82424] to-[#911818] border border-amber-200/45 py-1 px-3 flex items-center justify-between gap-2 shadow">
                  <span className="font-display text-base font-extrabold tracking-wide text-white">
                    Answer {idx + 1}
                  </span>
                  {canInteractiveVote && isMine && (
                    <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-200">
                      Yours
                    </span>
                  )}
                  {canInteractiveVote && isMyPick && (
                    <span className="rounded-full bg-emerald-300 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-950">
                      ✓ Voted
                    </span>
                  )}
                </div>

                <div className="flex-1 min-h-[105px] lg:min-h-[125px] rounded-2xl bg-gradient-to-b from-white to-[#f1f5f9] border-2 border-[#d8e1ee] px-4 py-3 flex items-center justify-center text-center shadow-inner">
                  <p className="font-display text-base lg:text-xl font-extrabold text-slate-800 leading-snug">
                    &ldquo;{answer}&rdquo;
                  </p>
                </div>

                {canInteractiveVote && !myVote && (
                  <button
                    type="button"
                    disabled={isMine}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isMine && onVote) onVote(pid);
                    }}
                    className="w-full rounded-xl py-1.5 text-xs font-black uppercase tracking-wider bg-gradient-to-b from-[#55dc49] to-[#1e8c1c] border border-emerald-200/60 text-white shadow disabled:opacity-40 inline-flex items-center justify-center gap-1"
                  >
                    {isMine ? (
                      'Your Answer'
                    ) : (
                      <>
                        <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" /> Vote (+100 pts)
                      </>
                    )}
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>

        <div className="relative z-10 shrink-0 rounded-full bg-black/50 border border-amber-200/35 px-5 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-200">
          {isReading
            ? 'Listen to the question — 20-second vote timer starts right after!'
            : 'Vote on your phones for the funniest answer (+100 points per vote)!'}
        </div>
      </motion.div>
    );
  }

  // ==================== STAGE C: WHILE PLAYERS ARE ANSWERING QUESTIONS (`answering` / `ready` / `countdown`) ====================
  const finishedElves = mg.participantIds.filter(
    (id) => (elf?.answeredCounts?.[id] || 0) >= totalQuestions
  ).length;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center p-6 overflow-hidden rounded-3xl"
      style={{
        backgroundImage: 'url(/art/funniest-elf-tv-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b1526]/35 via-transparent to-[#0b1526]/45" />

      <AnimatePresence mode="wait">
        {introStage === 'countdown' ? (
          <motion.div
            key={`elf-tv-cd-${countdownStep}`}
            initial={{ scale: 1.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="relative z-10 flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-b from-[#dc2626] to-[#7f1d1d] border-4 border-amber-200 shadow-[0_0_50px_rgba(251,191,36,0.75)]"
          >
            <span className="font-display text-7xl font-black text-white">{countdownStep}</span>
          </motion.div>
        ) : (
          <motion.div
            key="elf-tv-waiting-sign"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="relative z-10 w-full max-w-xl rounded-[32px] bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-[4px] border-[#8b552c] px-8 pt-9 pb-7 text-center shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
          >
            <div className="pointer-events-none absolute -top-3 left-5 w-36 h-5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow-md" />
            <div className="pointer-events-none absolute -top-3 right-5 w-36 h-5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow-md" />
            <div className="pointer-events-none absolute -bottom-2.5 right-6 w-24 h-4 rounded-full bg-gradient-to-b from-white to-[#cbd5e1] shadow-sm" />

            <div className="pointer-events-none absolute top-2 inset-x-10 flex items-center justify-between">
              {FAIRY_BULBS.map((c, i) => (
                <span
                  key={i}
                  className="h-2.5 w-2.5 rounded-full animate-pulse"
                  style={{
                    backgroundColor: c,
                    boxShadow: `0 0 10px ${c}, 0 0 18px ${c}`,
                  }}
                />
              ))}
            </div>

            <div className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-2xl bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#881313] border-2 border-[#fca5a5]/65 px-5 py-1 text-xs font-black uppercase tracking-[0.2em] text-white shadow-lg whitespace-nowrap">
              5 QUESTIONS · +100 PTS / VOTE
            </div>

            <h1 className="font-display text-4xl lg:text-5xl font-black tracking-tight text-white drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]">
              The Funniest <span className="text-[#fde047]">Elf</span>
            </h1>

            <div className="mt-4 inline-flex items-center gap-2.5 rounded-2xl bg-white/95 border-2 border-[#d8e1ee] px-5 py-2.5 shadow-inner">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
              <span className="font-display text-base lg:text-lg font-extrabold text-slate-800">
                {introStage === 'ready'
                  ? 'Tap START on your phones to begin!'
                  : 'Waiting for answers to be submitted…'}
              </span>
            </div>

            {introStage === 'active' && (
              <div className="mt-3 text-xs font-extrabold uppercase tracking-widest text-amber-200/90">
                {finishedElves} of {mg.participantIds.length} Elves Finished All 5 Answers
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
