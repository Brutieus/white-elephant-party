import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Send,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Volume2,
  Vote,
} from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';
import { PlayerAvatar } from '../../components/PlayerAvatar';

interface MajorityRulesProps {
  state: RoomState;
  mg: MiniGameState | null;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

const FAIRY_BULBS = ['#fde047', '#fb923c', '#fef08a', '#fbbf24', '#fde047', '#facc15'];

function renderStyledPrompt(question: string) {
  const words = question.trim().split(/\s+/);
  if (words.length <= 4) {
    return <span className="text-white">{question}</span>;
  }
  const splitIdx = Math.ceil(words.length * 0.55);
  const firstHalf = words.slice(0, splitIdx).join(' ');
  const secondHalf = words.slice(splitIdx).join(' ');
  return (
    <>
      <span className="text-white">{firstHalf} </span>
      <span className="text-[#fde047]">{secondHalf}</span>
    </>
  );
}

/**
 * Dedicated Animated Between-Question Score Recap Card List (Phone View):
 * Beat 1 (0.0s..1.3s): Shows previous score while "+100" / "+200" pops up next to each player!
 * Beat 2 (1.3s..2.2s): Rolls each player's total up smoothly from previousScore -> newScore!
 */
function PhoneScoreRecapScreen({
  state,
  mg,
  myPlayerId,
  outerClass,
  outerStyle,
}: {
  state: RoomState;
  mg: MiniGameState;
  myPlayerId: string;
  outerClass: string;
  outerStyle: React.CSSProperties;
}) {
  const elf = mg.funniestElf!;
  const qIdx = elf.currentVoteQuestionIdx;
  const totalQuestions = elf.questions.length || 5;
  const displayOrder =
    elf.scoreboardOrder && elf.scoreboardOrder.length > 0
      ? elf.scoreboardOrder
      : mg.participantIds;

  // Progress 0 -> 1 during count-up window (1.30s -> 2.15s)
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
        // Smooth ease-out cubic
        const eased = 1 - Math.pow(1 - p, 3);
        setRollProgress(eased);
        if (p >= 1) return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mg.seed, qIdx]);

  return (
    <div
      className={`${outerClass} flex flex-col items-center justify-between p-3.5 overflow-y-auto`}
      style={outerStyle}
    >
      <div className="pointer-events-none absolute inset-0 bg-[#0b1526]/76 backdrop-blur-[2px]" />

      {/* Top Snow-Capped Wooden Score Recap Banner */}
      <div className="relative z-10 shrink-0 w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-[3px] border-[#9e6234] px-4 pt-6 pb-3.5 text-center shadow-[0_16px_34px_rgba(0,0,0,0.78)] mt-2">
        <div className="pointer-events-none absolute -top-2.5 left-4 right-4 h-3.5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
        <div className="pointer-events-none absolute top-1.5 inset-x-7 flex items-center justify-between">
          {FAIRY_BULBS.map((c, i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: c, boxShadow: `0 0 7px ${c}, 0 0 12px ${c}` }}
            />
          ))}
        </div>
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-xl bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#881313] border-2 border-[#fca5a5]/60 px-4 py-0.5 text-[10px] font-black uppercase tracking-widest text-white shadow-md whitespace-nowrap">
          SCORE RECAP · QUESTION {qIdx + 1} OF {totalQuestions}
        </div>
        <h2 className="font-display text-xl font-extrabold text-white drop-shadow">
          Round {qIdx + 1} <span className="text-[#fde047]">Standings</span>
        </h2>
      </div>

      {/* Player Avatar + Username + Pop-Up (+100 / +200) -> Animated Total Score Cards */}
      <div className="relative z-10 my-auto w-full max-w-sm space-y-2.5 py-3">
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
          const myAns = elf.answersByPlayer?.[pid]?.[qIdx] || '';

          return (
            <motion.div
              key={pid}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.06 }}
              className={`relative rounded-2xl border-2 px-3.5 py-3 shadow-[0_12px_28px_rgba(0,0,0,0.65)] ${
                earned > 0
                  ? 'bg-gradient-to-r from-[#5c3518] via-[#472811] to-[#1e4625] border-emerald-300'
                  : 'bg-gradient-to-b from-[#553016] to-[#361c0b] border-[#8b552c]'
              }`}
            >
              <div className="pointer-events-none absolute -top-1 left-4 right-4 h-2 rounded-full bg-gradient-to-b from-white/95 to-[#cbd5e1]/90" />

              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatar avatar={p.avatar} size="md" />
                  <div className="min-w-0 text-left">
                    <div className="font-display text-base font-extrabold text-white truncate">
                      {p.name}
                      {pid === myPlayerId ? ' (You)' : ''}
                    </div>
                    {myAns && (
                      <div className="text-[11px] font-bold text-amber-200/85 truncate max-w-[155px]">
                        &ldquo;{myAns}&rdquo;
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Side: Pop-Up +100 / +200 Pill + Animated Rolling Total */}
                <div className="flex items-center gap-2 shrink-0">
                  {earned > 0 && (
                    <motion.div
                      initial={{ scale: 0, y: 8, opacity: 0 }}
                      animate={
                        merged
                          ? { scale: [1.18, 0.92, 1], y: 0, opacity: 0.95 }
                          : { scale: [0, 1.25, 1.05], y: 0, opacity: 1 }
                      }
                      transition={{ duration: 0.38 }}
                      className="rounded-full bg-gradient-to-b from-[#6ee755] to-[#1f9d22] border-2 border-lime-200 px-2.5 py-0.5 text-xs font-black text-white shadow-[0_0_14px_rgba(74,222,128,0.65)] tabular-nums"
                    >
                      +{earned}
                    </motion.div>
                  )}

                  <motion.div
                    animate={
                      merged && earned > 0 ? { scale: [1, 1.2, 1] } : { scale: 1 }
                    }
                    transition={{ duration: 0.35 }}
                    className="min-w-[78px] rounded-xl bg-[#241207] border-2 border-amber-300/80 px-2.5 py-1 text-center shadow-inner"
                  >
                    <div className="font-display text-base font-black text-[#fde047] tabular-nums leading-tight">
                      {displayedScore}
                    </div>
                    <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/75 leading-none">
                      PTS
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="relative z-10 shrink-0 text-center text-xs font-extrabold text-amber-100/90">
        {qIdx + 1 < totalQuestions
          ? `Get ready for Question ${qIdx + 2} of ${totalQuestions}…`
          : 'Calculating final Funniest Elf champion…'}
      </div>
    </div>
  );
}

export function MajorityRules({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: MajorityRulesProps) {
  const ann = state.phase === 'game-announce' ? state.announcement : null;
  const participantIds = ann ? ann.participantIds : mg?.participantIds || [];
  const isParticipant = participantIds.includes(myPlayerId);
  const elf = mg?.funniestElf;

  const totalQuestions = elf?.questions.length || 5;
  const myStepIdx = elf?.answeredCounts?.[myPlayerId] ?? 0;
  const myPersonalOrder = elf?.playerQuestionOrders?.[myPlayerId] || [0, 1, 2, 3, 4];
  const myCanonicalQuestionIdx = myPersonalOrder[Math.min(myStepIdx, totalQuestions - 1)] ?? 0;
  const allMyAnswersSubmitted = myStepIdx >= totalQuestions;

  const [answerText, setAnswerText] = useState('');
  const [questionSecsLeft, setQuestionSecsLeft] = useState(30);
  const [voteSecsLeft, setVoteSecsLeft] = useState(20);

  // Lock full screen pixel height on mobile so opening/closing the virtual keypad NEVER resizes or shifts the UI!
  const [lockedHeightPx, setLockedHeightPx] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 844
  );
  const lastWidthRef = useRef<number>(typeof window !== 'undefined' ? window.innerWidth : 390);

  useEffect(() => {
    if (embedded || typeof window === 'undefined') return;
    const onResize = () => {
      const curW = window.innerWidth;
      const curH = window.innerHeight;
      if (Math.abs(curW - lastWidthRef.current) > 40) {
        lastWidthRef.current = curW;
        setLockedHeightPx(curH);
      } else {
        setLockedHeightPx((prev) => Math.max(prev, curH));
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [embedded]);

  const latestAnswerRef = useRef('');
  latestAnswerRef.current = answerText;
  const autoSubmittedStepRef = useRef<number>(-1);

  useEffect(() => {
    setAnswerText('');
    latestAnswerRef.current = '';
  }, [mg?.seed, myStepIdx]);

  // 30-second per-question timer during 'answering' for active participants
  useEffect(() => {
    if (
      !mg ||
      mg.stage !== 'playing' ||
      mg.introStage !== 'active' ||
      !elf ||
      elf.phase !== 'answering' ||
      !isParticipant ||
      allMyAnswersSubmitted
    ) {
      setQuestionSecsLeft(30);
      return;
    }

    const durationMs = elf.phaseDurationMs || 30000;
    const startedPerf = performance.now();
    setQuestionSecsLeft(Math.ceil(durationMs / 1000));

    const id = setInterval(() => {
      const elapsed = performance.now() - startedPerf;
      const remMs = Math.max(0, durationMs - elapsed);
      setQuestionSecsLeft(Math.max(0, Math.ceil(remMs / 1000)));

      if (remMs <= 0 && autoSubmittedStepRef.current !== myStepIdx) {
        autoSubmittedStepRef.current = myStepIdx;
        const fallback =
          latestAnswerRef.current.trim() || 'Caught sneaking into Santa’s cookie jar!';
        sfx.pop();
        send({
          type: 'mg-elf-answer',
          questionIdx: myCanonicalQuestionIdx,
          answer: fallback.slice(0, 80),
        });
      }
    }, 100);

    return () => clearInterval(id);
  }, [
    mg?.seed,
    mg?.stage,
    mg?.introStage,
    elf?.phase,
    elf?.phaseDurationMs,
    isParticipant,
    allMyAnswersSubmitted,
    myStepIdx,
    myCanonicalQuestionIdx,
    send,
  ]);

  // Clock-skew-proof 20s voting timer during 'voting-question'
  useEffect(() => {
    if (!mg || !elf || elf.phase !== 'voting-question') {
      setVoteSecsLeft(20);
      return;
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

  const outerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden border-2 border-amber-300/45 shadow-2xl select-none ${saboteurClass}`
    : `fixed top-0 left-0 right-0 z-40 overflow-hidden select-none ${saboteurClass}`;

  const outerStyle: React.CSSProperties = {
    backgroundImage: 'url(/art/funniest-elf-bg.jpg)',
    backgroundSize: 'cover',
    backgroundPosition: 'center top',
    ...(embedded ? {} : { height: `${lockedHeightPx}px` }),
  };

  // 1. UNIFIED START MODAL / COUNTDOWN
  if (ann || !mg || mg.introStage === 'ready' || mg.introStage === 'countdown') {
    if (isParticipant) {
      return (
        <div className={outerClass} style={outerStyle}>
          <MiniGameStartModal
            state={state}
            myPlayerId={myPlayerId}
            gameId="majority-rules"
            send={send}
          />
        </div>
      );
    }

    return (
      <div className={`${outerClass} flex flex-col items-center px-4 pt-5`} style={outerStyle}>
        <div className="w-full max-w-sm space-y-4 text-center">
          <div className="relative rounded-3xl bg-gradient-to-b from-[#6d3f1e] via-[#512d14] to-[#391e0b] border-[3px] border-[#8b552c] px-4 py-4 pt-6 text-center shadow-[0_16px_36px_rgba(0,0,0,0.68)]">
            <div className="pointer-events-none absolute -top-2.5 left-4 right-4 h-3.5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-xl bg-gradient-to-b from-[#d92626] to-[#991b1b] border-2 border-[#fca5a5]/60 px-4 py-0.5 text-[11px] font-black uppercase tracking-widest text-white shadow-md">
              THE FUNNIEST ELF
            </div>
            <h2 className="font-display text-xl font-extrabold text-white leading-snug">
              Elves Are Stepping Up to the Stage!
            </h2>
          </div>

          <div className="h-[22vh] pointer-events-none" />

          <div className="rounded-3xl bg-white/95 border-[3px] border-[#dce4ef] px-5 py-4 text-center shadow-2xl">
            <div className="text-xs font-black uppercase tracking-wider text-emerald-700">
              Crowd Judge · +100 Pts Per Vote
            </div>
            <p className="text-sm font-bold text-slate-700 mt-1">
              Once the elves finish their 5 answers, listen to each question and vote in 20 seconds!
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 2. FINAL WINNER RESULTS SCREEN
  if (mg.stage === 'results') {
    const winnerId = mg.winnerId || mg.participantIds[0];
    const winner = state.players[winnerId];
    const sorted = [...mg.participantIds].sort(
      (a, b) => (mg.scores[b] || 0) - (mg.scores[a] || 0)
    );

    return (
      <div
        className={`${outerClass} flex flex-col items-center justify-between p-4`}
        style={outerStyle}
      >
        <div className="pointer-events-none absolute inset-0 bg-[#0b1526]/72 backdrop-blur-[2px]" />

        <div className="relative z-10 w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#6d3f1e] via-[#512d14] to-[#391e0b] border-[3px] border-amber-300 px-4 py-4 pt-6 text-center shadow-[0_18px_40px_rgba(0,0,0,0.78)] mt-2">
          <div className="pointer-events-none absolute -top-2.5 left-5 right-5 h-3.5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-xl bg-gradient-to-b from-[#d92626] to-[#991b1b] border-2 border-amber-200/70 px-4 py-0.5 text-[11px] font-black uppercase tracking-widest text-white shadow-md">
            ALL 5 QUESTIONS TALLIED
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-amber-300">
            <Trophy className="h-4 w-4" /> The Funniest Elf Champion
          </div>
          {winner && (
            <div className="mt-2 flex flex-col items-center gap-1.5">
              <PlayerAvatar avatar={winner.avatar} size="lg" />
              <div className="font-display text-2xl font-extrabold text-white">
                {winner.id === myPlayerId ? '🏆 You Win!' : `🏆 ${winner.name} Wins!`}
              </div>
              <div className="rounded-full bg-emerald-500/25 border border-emerald-300 px-4 py-0.5 text-sm font-black text-emerald-200">
                {mg.scores[winner.id] || 0} Total Points
              </div>
            </div>
          )}
        </div>

        <div className="relative z-10 w-full max-w-sm space-y-2 my-auto py-3">
          {sorted.map((pid, idx) => {
            const p = state.players[pid];
            const pts = mg.scores[pid] || 0;
            const isWin = pid === winnerId;
            return (
              <div
                key={pid}
                className={`flex items-center justify-between rounded-2xl border-2 px-3.5 py-2.5 shadow-lg ${
                  isWin
                    ? 'bg-gradient-to-r from-amber-400/30 to-emerald-500/25 border-amber-300'
                    : 'bg-[#1b120b]/88 border-[#8b552c]/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-display text-base font-black text-amber-300 w-5">
                    #{idx + 1}
                  </span>
                  {p && <PlayerAvatar avatar={p.avatar} size="sm" />}
                  <span className="font-extrabold text-sm text-white truncate">
                    {p?.name || 'Elf'}
                    {pid === myPlayerId ? ' (You)' : ''}
                  </span>
                </div>
                <span className="rounded-xl bg-black/45 px-3 py-1 text-xs font-black text-[#fde047] tabular-nums">
                  {pts} pts
                </span>
              </div>
            );
          })}
        </div>

        <div className="relative z-10 text-xs font-bold text-amber-100/85 pb-1">
          {state.practiceMode ? 'Tap Play Again above for 5 new prompts!' : 'Preparing winner gift reward…'}
        </div>
      </div>
    );
  }

  // 3A. DEDICATED BETWEEN-QUESTION SCORE RECAP SCREEN (`tally-question`)
  if (elf && elf.phase === 'tally-question') {
    return (
      <PhoneScoreRecapScreen
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        outerClass={outerClass}
        outerStyle={outerStyle}
      />
    );
  }

  // 3B. QUESTION VOICE READOUT -> 10-SECOND ANONYMOUS VOTE (`reading-question` | `voting-question`)
  if (elf && (elf.phase === 'reading-question' || elf.phase === 'voting-question')) {
    const qIdx = elf.currentVoteQuestionIdx;
    const questionPrompt = elf.questions[qIdx] || '';
    const voteOrder = elf.currentVoteOrder.length > 0 ? elf.currentVoteOrder : mg.participantIds;
    const myVote = elf.currentVotes[myPlayerId];
    const isReading = elf.phase === 'reading-question';

    return (
      <div
        className={`${outerClass} flex flex-col items-center justify-between p-3.5 overflow-y-auto`}
        style={outerStyle}
      >
        <div className="pointer-events-none absolute inset-0 bg-[#0b1526]/74 backdrop-blur-[2px]" />

        {/* Top Centered Snow-Capped Wooden Question Signboard */}
        <div className="relative z-10 shrink-0 w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#6d3f1e] via-[#512d14] to-[#391e0b] border-[3px] border-[#8b552c] px-4 py-3.5 pt-5 text-center shadow-[0_16px_34px_rgba(0,0,0,0.75)] mt-2">
          <div className="pointer-events-none absolute -top-2 left-4 right-4 h-3 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-xl bg-gradient-to-b from-[#d92626] to-[#991b1b] border-2 border-[#fca5a5]/60 px-3.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-white shadow-md whitespace-nowrap">
            QUESTION {qIdx + 1} OF {totalQuestions}
          </div>

          <h2 className="font-display text-base sm:text-lg font-extrabold leading-snug mt-0.5">
            {renderStyledPrompt(questionPrompt)}
          </h2>

          <div className="mt-2 flex items-center justify-center gap-2">
            {isReading ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/70 px-3 py-0.5 text-xs font-extrabold text-amber-200 animate-pulse">
                <Volume2 className="h-3.5 w-3.5 text-amber-300" /> Listen to the Question…
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-3.5 py-0.5 text-xs font-black tabular-nums ${
                  voteSecsLeft <= 3
                    ? 'bg-red-600 border-amber-200 text-white animate-pulse'
                    : 'bg-black/50 border-amber-300/70 text-amber-200'
                }`}
              >
                <Timer className="h-3.5 w-3.5 text-amber-300" /> {voteSecsLeft}s to Pick an Answer!
              </span>
            )}
          </div>
        </div>

        {isReading ? (
          <div className="relative z-10 my-auto w-full max-w-sm rounded-3xl bg-white/95 border-[3px] border-[#dce4ef] px-5 py-6 text-center shadow-2xl space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/25 border border-amber-400/60">
              <Volume2 className="h-6 w-6 text-amber-700 animate-bounce" />
            </div>
            <div className="font-display text-lg font-extrabold text-slate-800">
              Santa Is Reading Question {qIdx + 1}!
            </div>
            <p className="text-xs font-bold text-slate-600">
              Read the answers on the Host TV — your 20-second vote timer starts right after!
            </p>
          </div>
        ) : (
          <div className="relative z-10 my-auto w-full max-w-sm space-y-2.5 py-3">
            {voteOrder.map((pid, idx) => {
              const ans = elf.answersByPlayer[pid]?.[qIdx] || 'Caught eating cookies!';
              const cantSelfVote = pid === myPlayerId && voteOrder.length > 1;
              const isMyVote = myVote === pid;

              return (
                <button
                  key={pid}
                  type="button"
                  disabled={Boolean(myVote) || cantSelfVote}
                  onClick={() => {
                    sfx.pop();
                    send({ type: 'mg-elf-vote', targetParticipantId: pid });
                  }}
                  className={`w-full text-left rounded-2xl border-2 p-3 transition shadow-lg ${
                    isMyVote
                      ? 'bg-gradient-to-r from-emerald-600/90 to-teal-700/90 border-emerald-300 ring-2 ring-emerald-200/60'
                      : cantSelfVote
                        ? 'bg-white/80 border-slate-300 opacity-60'
                        : Boolean(myVote)
                          ? 'bg-white/88 border-slate-300 opacity-80'
                          : 'bg-white/96 hover:bg-amber-50 border-[#d6dee8] active:scale-[0.98]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider ${
                        isMyVote ? 'text-emerald-100' : 'text-[#8c4f20]'
                      }`}
                    >
                      <Vote className="h-3 w-3" /> Answer {idx + 1}
                      {pid === myPlayerId ? ' · Your Answer' : ''}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-black uppercase ${
                        isMyVote
                          ? 'text-white'
                          : cantSelfVote
                            ? 'text-slate-500'
                            : 'text-emerald-700'
                      }`}
                    >
                      {isMyVote ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Voted!
                        </>
                      ) : cantSelfVote ? (
                        'Cannot Self-Vote'
                      ) : myVote ? (
                        ''
                      ) : (
                        <>
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" /> +100 pts
                        </>
                      )}
                    </span>
                  </div>
                  <div
                    className={`font-display text-sm sm:text-base font-extrabold leading-snug ${
                      isMyVote ? 'text-white' : 'text-slate-800'
                    }`}
                  >
                    &ldquo;{ans}&rdquo;
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="relative z-10 shrink-0 text-center text-[11px] font-extrabold text-amber-100/90">
          {isReading
            ? 'Get ready — 20 seconds to vote once Santa finishes reading!'
            : myVote
              ? 'Vote locked in! Score recap coming right up…'
              : 'Answers are shuffled in a brand-new random order every round!'}
        </div>
      </div>
    );
  }

  // 4. ANSWERING PHASE (5 QUESTIONS × 30 SECONDS — 3D WOOD TOP PLAQUES + CENTERED KEYPAD-SAFE LAYOUT!)
  const donePlayersCount = mg.participantIds.filter(
    (id) => (elf?.answeredCounts?.[id] || 0) >= totalQuestions
  ).length;
  const headerPreviewIds = (
    elf?.scoreboardOrder && elf.scoreboardOrder.length > 0
      ? elf.scoreboardOrder
      : mg.participantIds
  ).slice(0, 3);
  const currentPrompt =
    elf?.questions[myCanonicalQuestionIdx] ||
    'What did the mischievous elf leave in Santa’s cookie jar?';

  const handleAnswerSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!elf || elf.phase !== 'answering' || !isParticipant || allMyAnswersSubmitted) return;
    const clean = answerText.trim();
    if (!clean) return;
    autoSubmittedStepRef.current = myStepIdx;
    sfx.jingleChime();
    send({
      type: 'mg-elf-answer',
      questionIdx: myCanonicalQuestionIdx,
      answer: clean.slice(0, 80),
    });
    setAnswerText('');
  };

  return (
    <div
      className={`${outerClass} flex flex-col items-center px-3 pt-2.5 sm:pt-3`}
      style={outerStyle}
    >
      {/* CENTERED UPPER-SCREEN STACK (Sits Cleanly in Top ~54% of Screen so Keypad NEVER Moves Anything!) */}
      <div className="relative z-10 w-full max-w-[356px] mx-auto flex flex-col items-center">
        {/* TOP 3D SNOW-CAPPED WOODEN PLAQUES (Replaces Old Flat Dark-Slate Pills & Flat Emojis!) */}
        <div className="w-full flex items-center justify-between gap-2 px-0.5 mb-3">
          {/* Left 3D Carved Wood Plaque: 3D Funniest Elf Portrait Medallion + 30s Timer / Game Title */}
          <div
            className={`relative inline-flex items-center gap-2 rounded-2xl border-2 px-2.5 py-1 shadow-[0_6px_16px_rgba(0,0,0,0.58)] ${
              isParticipant && !allMyAnswersSubmitted && questionSecsLeft <= 6
                ? 'bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] border-amber-200 animate-pulse'
                : 'bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-[#a86a3a]'
            }`}
          >
            <span className="pointer-events-none absolute -top-1.5 left-2.5 right-2.5 h-2 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow-xs" />
            <img
              src="/art/icon-funniest-elf.jpg"
              alt="The Funniest Elf"
              className="h-6 w-6 rounded-full object-cover border-[1.5px] border-[#fde047] shadow shrink-0"
            />
            {isParticipant && !allMyAnswersSubmitted ? (
              <span className="font-display text-sm font-black text-[#fde047] tabular-nums pr-1 drop-shadow">
                {questionSecsLeft}s
              </span>
            ) : (
              <span className="font-display text-xs font-extrabold text-amber-100 pr-1 drop-shadow">
                The Funniest Elf
              </span>
            )}
          </div>

          {/* Right 3D Carved Wood Plaque: Overlapping 3D Character Avatars + Elves Done Counter */}
          <div className="relative inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-2 border-[#a86a3a] px-2.5 py-1 shadow-[0_6px_16px_rgba(0,0,0,0.58)]">
            <span className="pointer-events-none absolute -top-1.5 left-2.5 right-2.5 h-2 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow-xs" />
            <div className="flex items-center -space-x-1.5">
              {headerPreviewIds.map((pid) => {
                const p = state.players[pid];
                return p ? (
                  <div key={pid} className="ring-1 ring-[#fde047]/80 rounded-full">
                    <PlayerAvatar avatar={p.avatar} size="xs" />
                  </div>
                ) : null;
              })}
            </div>
            <span className="font-display text-xs sm:text-sm font-black text-white tabular-nums pr-0.5 drop-shadow">
              {donePlayersCount}/{mg.participantIds.length}
            </span>
          </div>
        </div>

        {/* 1. Centered 3D Snow-Capped Wooden Question Signboard */}
        <AnimatePresence mode="wait">
          <motion.div
            key={isParticipant && !allMyAnswersSubmitted ? `q-step-${myStepIdx}` : 'waiting-board'}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="relative w-full rounded-[24px] bg-gradient-to-b from-[#6e401f] via-[#532e14] to-[#3b1f0c] border-[3px] border-[#8b552c] px-4 pt-5 pb-3 text-center shadow-[0_14px_30px_rgba(0,0,0,0.62)]"
          >
            <div className="pointer-events-none absolute -top-2 left-3 w-16 h-3.5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
            <div className="pointer-events-none absolute -top-2 right-3 w-16 h-3.5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
            <div className="pointer-events-none absolute -bottom-1.5 right-3 w-12 h-3 rounded-full bg-gradient-to-b from-white to-[#cbd5e1] shadow-sm" />

            <div className="pointer-events-none absolute top-1.5 inset-x-6 flex items-center justify-between">
              {FAIRY_BULBS.map((c, i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: c,
                    boxShadow: `0 0 7px ${c}, 0 0 12px ${c}`,
                  }}
                />
              ))}
            </div>

            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-xl bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#881313] border-2 border-[#fca5a5]/55 px-3.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-white shadow-[0_4px_10px_rgba(0,0,0,0.45)] whitespace-nowrap">
              {!isParticipant
                ? '5 COMEDY ROUNDS'
                : allMyAnswersSubmitted
                  ? 'ALL 5 COMPLETE!'
                  : `QUESTION ${myStepIdx + 1} / ${totalQuestions}`}
            </div>

            <div className="pointer-events-none absolute inset-x-3 top-1/2 h-[1px] bg-black/25" />

            <h2 className="relative font-display text-base sm:text-lg font-extrabold leading-snug drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
              {!isParticipant
                ? renderStyledPrompt('The elves are writing 5 hilarious holiday answers!')
                : allMyAnswersSubmitted
                  ? renderStyledPrompt('All 5 answers submitted! Get ready to vote!')
                  : renderStyledPrompt(currentPrompt)}
            </h2>
          </motion.div>
        </AnimatePresence>

        {/* 2. Fixed-Height Window Framing the 3 Giggling 3D Elves (Never Shrinks When Keypad Pops Up!) */}
        <div
          className="w-full pointer-events-none shrink-0"
          style={{
            height: embedded ? '19%' : `${Math.round(lockedHeightPx * 0.165)}px`,
            minHeight: '92px',
            maxHeight: '148px',
          }}
        />

        {/* 3. Centered Input Box + Snow-Capped 3D Green SUBMIT Button (Positioned High Above Mobile Keypad!) */}
        <div className="w-full">
          {!isParticipant ? (
            <div className="rounded-2xl bg-white/95 border-[3px] border-[#dce4ef] px-4 py-3 text-center shadow-[0_14px_30px_rgba(0,0,0,0.38)]">
              <div className="text-xs font-black uppercase tracking-wider text-emerald-700">
                Waiting for Answers ({donePlayersCount}/{mg.participantIds.length} Elves Done)
              </div>
              <p className="text-xs font-bold text-slate-600 mt-0.5">
                Every vote an elf earns is worth +100 points!
              </p>
            </div>
          ) : allMyAnswersSubmitted ? (
            <div className="rounded-2xl bg-white/95 border-[3px] border-emerald-300 px-4 py-3.5 text-center shadow-[0_14px_30px_rgba(0,0,0,0.38)]">
              <div className="inline-flex items-center gap-1.5 text-sm font-black text-emerald-700">
                <Check className="h-4 w-4 stroke-[3]" /> All 5 Answers Locked In!
              </div>
              <p className="text-xs font-bold text-slate-600 mt-0.5">
                Waiting for the other elves ({donePlayersCount}/{mg.participantIds.length} finished)…
              </p>
            </div>
          ) : (
            <form onSubmit={handleAnswerSubmit} className="w-full flex flex-col items-center gap-2.5">
              <div className="relative w-full rounded-2xl bg-gradient-to-b from-white to-[#f8fafc] border-[3px] border-[#d8e1ee] px-3.5 pt-2.5 pb-5 shadow-[0_12px_26px_rgba(15,23,42,0.32)]">
                <textarea
                  rows={2}
                  maxLength={80}
                  value={answerText}
                  onFocus={() => {
                    if (typeof window !== 'undefined') {
                      window.scrollTo(0, 0);
                      setTimeout(() => window.scrollTo(0, 0), 60);
                    }
                  }}
                  onChange={(e) => setAnswerText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleAnswerSubmit();
                    }
                  }}
                  placeholder="Type your funniest answer..."
                  className="w-full resize-none bg-transparent text-center text-sm sm:text-base font-extrabold text-slate-800 placeholder:text-slate-400 focus:outline-none leading-snug"
                />
                <span className="pointer-events-none absolute bottom-1 right-3 text-[10px] font-extrabold text-slate-400 tabular-nums">
                  {answerText.length}/80
                </span>
              </div>

              <button
                type="submit"
                disabled={!answerText.trim()}
                className="relative w-[76%] max-w-[244px] rounded-2xl bg-gradient-to-b from-[#59e34b] via-[#2cc12a] to-[#198a18] border-[3px] border-[#115e10] py-2.5 px-5 shadow-[0_4px_0_#0d4a0c,0_10px_22px_rgba(0,0,0,0.42)] active:translate-y-0.5 active:shadow-[0_2px_0_#0d4a0c] disabled:opacity-60 transition flex items-center justify-center gap-2"
              >
                <span className="pointer-events-none absolute -top-2 left-2.5 w-12 h-2.5 rounded-full bg-gradient-to-b from-white to-[#dbeafe] shadow-sm" />
                <span className="pointer-events-none absolute -top-2 right-2.5 w-11 h-2.5 rounded-full bg-gradient-to-b from-white to-[#dbeafe] shadow-sm" />

                <span
                  className="font-display text-lg sm:text-xl font-black uppercase tracking-wider text-white"
                  style={{ textShadow: '0 2px 0 #115e10, 0 3px 6px rgba(0,0,0,0.45)' }}
                >
                  SUBMIT
                </span>
                <Send className="h-4 w-4 text-white fill-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.4)]" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
