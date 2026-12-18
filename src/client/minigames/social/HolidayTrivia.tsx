import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Clock, Dices, Sparkles, Star, Target, Trophy, X } from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';
import { MayhemPlaqueHeader, MayhemWoodButton } from '../../components/MayhemWoodUI';

interface Props {
  state: RoomState;
  mg: MiniGameState | null; // null during 7s 'game-announce' Bonus Card window!
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

function getDieSprite(face: number): string {
  const clamped = Math.max(1, Math.min(6, Math.round(face)));
  return `/art/memory-die-${clamped}.png`;
}

const TRIVIA_RULES = [
  {
    icon: '',
    iconSrc: '/art/icon-christmas-trivia.jpg',
    title: '5 Multiple-Choice Rounds',
    desc: 'Pick the right Christmas answer and tap Submit across 5 festive questions!',
  },
  {
    icon: '',
    iconSrc: '/art/toss-gift-gold.png',
    title: '+1 Point Per Right Answer',
    desc: 'Watch your score climb after every question — most points after 5 rounds wins!',
  },
  {
    icon: '',
    iconSrc: '/art/memory-die-6.png',
    extraIconSrc: '/art/memory-die-5.png',
    title: '2-Dice Roll Tiebreaker',
    desc: 'If players finish tied on points, tap your screen to roll two holiday dice for the win!',
  },
];

const BULB_DOTS = ['#fde047', '#f87171', '#4ade80', '#fde047', '#60a5fa', '#f87171', '#fde047'];

export function HolidayTrivia({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [secsLeft, setSecsLeft] = useState(15);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);
  const [rollingAnimFaces, setRollingAnimFaces] = useState<[number, number] | null>(null);

  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selectedIdx;
  const sendRef = useRef(send);
  sendRef.current = send;
  const lastSoundRoundRef = useRef<number>(0);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  const triv = mg?.trivia;
  const roundNum = triv?.roundNum ?? 1;
  const totalRounds = triv?.totalRounds ?? 5;
  const trivPhase = triv?.phase ?? 'question';
  const currentQ = triv?.questions?.[roundNum - 1];

  const lockedAnswer = triv?.answers?.[myPlayerId];
  const hasSubmitted = lockedAnswer !== undefined;
  const myRoundOutcome = triv?.lastRoundResults?.[myPlayerId];
  const myScore = mg?.scores?.[myPlayerId] ?? 0;

  const amTied = Boolean(triv?.tiedPlayerIds?.includes(myPlayerId));
  const myDiceRoll = triv?.diceRolls?.[myPlayerId];

  // Clear local selection when a new round starts
  useEffect(() => {
    setSelectedIdx(null);
  }, [mg?.seed, roundNum]);

  useEffect(() => {
    lastSoundRoundRef.current = 0;
    setRollingAnimFaces(null);
  }, [mg?.seed]);

  // Play Go chime when active game starts
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
  }, [isPlayingActive]);

  // Clock-skew-proof 15s per-question countdown (+ auto-submit selected option right before 0s!)
  useEffect(() => {
    if (!isPlayingActive || !triv || trivPhase !== 'question') return;
    const durMs = triv.phaseDurationMs || 15000;
    const startPerf = performance.now();
    setSecsLeft(Math.ceil(durMs / 1000));
    let autoSent = false;

    const id = setInterval(() => {
      const rem = Math.max(0, durMs - (performance.now() - startPerf));
      setSecsLeft(Math.ceil(rem / 1000));
      if (
        rem <= 300 &&
        !autoSent &&
        selectedRef.current !== null &&
        triv.answers[myPlayerId] === undefined
      ) {
        autoSent = true;
        sendRef.current({ type: 'mg-trivia-answer', value: selectedRef.current });
      }
    }, 100);
    return () => clearInterval(id);
  }, [isPlayingActive, roundNum, trivPhase, triv?.phaseDurationMs, myPlayerId]);

  // Play Right / Wrong sound on question reveal
  useEffect(() => {
    if (!isPlayingActive || trivPhase !== 'reveal') return;
    if (lastSoundRoundRef.current !== roundNum) {
      lastSoundRoundRef.current = roundNum;
      if (myRoundOutcome === 'right') {
        sfx.binSortMatch();
      } else {
        sfx.snowballHitFriendly();
      }
    }
  }, [isPlayingActive, trivPhase, roundNum, myRoundOutcome]);

  // Clear rolling dice shuffle animation once server roll arrives or round resets
  useEffect(() => {
    if (myDiceRoll || trivPhase !== 'dice-tiebreak') {
      setRollingAnimFaces(null);
    }
  }, [myDiceRoll, trivPhase, triv?.diceRound]);

  // 10s final results countdown
  useEffect(() => {
    if (!isResults) return;
    if (mg?.winnerId === myPlayerId) sfx.fanfare();
    const totalMs = mg?.resultsDurationMs || 10000;
    const startedPerf = performance.now();
    setResultsSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setResultsSecsLeft(Math.ceil(rem / 1000));
    }, 150);
    return () => clearInterval(id);
  }, [isResults, mg?.winnerId, mg?.resultsDurationMs, myPlayerId]);

  const handleSubmit = () => {
    if (hasSubmitted || selectedIdx === null || trivPhase !== 'question') return;
    sfx.jingleChime();
    send({ type: 'mg-trivia-answer', value: selectedIdx });
  };

  const handleTapRollDice = () => {
    if (trivPhase !== 'dice-tiebreak' || !amTied || myDiceRoll || rollingAnimFaces) return;
    sfx.diceRoll();
    setRollingAnimFaces([
      1 + Math.floor(Math.random() * 6),
      1 + Math.floor(Math.random() * 6),
    ]);
    const shuffleId = setInterval(() => {
      setRollingAnimFaces([
        1 + Math.floor(Math.random() * 6),
        1 + Math.floor(Math.random() * 6),
      ]);
    }, 85);
    setTimeout(() => {
      clearInterval(shuffleId);
      send({ type: 'mg-trivia-roll-dice' });
    }, 420);
  };

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between p-3 ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none flex flex-col justify-between p-3.5 ${saboteurClass}`;

  return (
    <div
      className={containerClass}
      style={{
        backgroundImage: 'url(/art/christmas-trivia-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center bottom',
      }}
    >
      {/* Subtle Top Vignette so Wooden Kiosk & HUD Pop Over Starry Aurora Sky */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#06132b]/65 via-[#06132b]/18 to-transparent" />

      {/* ==================== TOP SCORE & QUESTION TIMER PILLS ==================== */}
      <div className="relative z-20 shrink-0 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#1a2c47]/92 border-2 border-amber-300/75 px-3.5 py-1 shadow-xl">
          <Star className="h-4 w-4 text-amber-300 fill-amber-300" />
          <span className="font-display text-sm font-extrabold text-white tabular-nums">
            {myScore} / {totalRounds} pts
          </span>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1 text-sm font-extrabold tabular-nums shadow-xl ${
            trivPhase === 'reveal'
              ? myRoundOutcome === 'right'
                ? 'bg-emerald-700/95 border-emerald-200 text-white'
                : 'bg-rose-800/95 border-rose-200 text-white'
              : secsLeft <= 3
                ? 'bg-rose-800/95 border-amber-200 text-white animate-pulse'
                : 'bg-[#1a2c47]/92 border-slate-300/50 text-amber-100'
          }`}
        >
          <Clock className="h-3.5 w-3.5 text-amber-300" />
          <span>{trivPhase === 'reveal' ? 'Reveal!' : `${secsLeft}s`}</span>
        </div>
      </div>

      {/* ==================== GRAND SNOW-CAPPED WOODEN CHRISTMAS TRIVIA KIOSK ==================== */}
      <div className="relative z-20 my-auto w-full max-w-md mx-auto pb-[13%]">
        {/* Wooden Kiosk Outer Frame */}
        <div className="relative rounded-3xl bg-gradient-to-b from-[#784722] via-[#5e3518] to-[#45240e] border-[3px] border-[#a87042] p-3 pt-8 shadow-[0_20px_48px_rgba(0,0,0,0.82)] mt-5">
          {/* Fluffy White Snow Caps Across Kiosk Roof */}
          <div className="pointer-events-none absolute -top-3 left-2 right-2 h-6 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow-md" />

          {/* Pine Garland & Twinkling Fairy Lights Strip */}
          <div className="pointer-events-none absolute -top-2 inset-x-8 z-10 flex items-center justify-around">
            {BULB_DOTS.map((c, idx) => (
              <span
                key={idx}
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: c, boxShadow: `0 0 8px ${c}` }}
              />
            ))}
          </div>

          {/* 3D Red Bow & Curved Wooden "Christmas Trivia" Plaque */}
          <div className="pointer-events-none absolute -top-8 inset-x-6 z-20 flex flex-col items-center">
            <img
              src="/art/carol-bow-topper.png"
              alt=""
              className="h-9 w-auto object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.55)] -mb-3 z-20"
            />
            <MayhemPlaqueHeader tone="wood" size="sm">
              Christmas Trivia
            </MayhemPlaqueHeader>
          </div>

          {/* Upper Warm Parchment Question Screen (Matching Reference!) */}
          <div className="relative rounded-2xl bg-gradient-to-b from-[#fbf3e4] via-[#f4e6ce] to-[#e7d4b5] border-2 border-[#c7ab82] px-3.5 pt-2.5 pb-3 text-center shadow-inner overflow-hidden">
            {/* Question X/5 Pill */}
            <div className="inline-block rounded-full bg-[#dec6a2] border border-[#bfa178] px-3 py-0.5 text-[11px] font-extrabold text-[#4a2b13] mb-1.5">
              Question {roundNum}/{totalRounds}
            </div>

            {/* Question Text */}
            <div className="min-h-[68px] flex items-center justify-center px-1">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#2b1708] leading-snug">
                {currentQ?.question || 'Loading festive question…'}
              </h2>
            </div>

            {/* Subtle Decorative Sleigh & Pines SVG Silhouette Along Bottom of Parchment */}
            <svg
              viewBox="0 0 220 26"
              aria-hidden="true"
              className="mx-auto mt-1.5 h-5 w-44 text-[#8c6743]/55 select-none"
            >
              <path d="M18 22 L24 8 L30 22 Z M32 22 L37 11 L42 22 Z" fill="currentColor" />
              <path d="M178 22 L183 11 L188 22 Z M190 22 L196 8 L202 22 Z" fill="currentColor" />
              <path
                d="M72 20 Q86 24 102 19 L106 13 L84 13 L80 18 Z M68 22 L106 22"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M112 18 L148 18 M120 18 L122 11 L126 11 M136 18 L138 11 L142 11 M149 18 L151 11 L155 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Slate-Blue Status Ribbon (Matches 'Pick the closest/right answer!' Bar in Reference!) */}
          <div
            className={`my-2.5 mx-auto rounded-xl border px-3.5 py-1.5 text-center text-xs font-extrabold shadow-md flex items-center justify-center gap-1.5 ${
              trivPhase === 'reveal'
                ? myRoundOutcome === 'right'
                  ? 'bg-gradient-to-b from-emerald-600 to-emerald-800 border-emerald-300 text-white'
                  : 'bg-gradient-to-b from-rose-700 to-rose-900 border-rose-300 text-white'
                : hasSubmitted
                  ? 'bg-gradient-to-b from-emerald-800 to-emerald-950 border-emerald-400/70 text-emerald-100'
                  : 'bg-gradient-to-b from-[#3d5478] to-[#273852] border-[#6b87b0]/60 text-[#f1f5f9]'
            }`}
          >
            {trivPhase === 'reveal' ? (
              myRoundOutcome === 'right' ? (
                <>
                  <Check className="h-4 w-4 text-emerald-200" /> RIGHT! +1 Point!
                </>
              ) : (
                <>
                  <X className="h-4 w-4 text-rose-200" /> WRONG! Answer:{' '}
                  {currentQ ? currentQ.options[currentQ.correctIndex] : ''}
                </>
              )
            ) : hasSubmitted ? (
              <>
                <Check className="h-4 w-4 text-emerald-300" /> Answer Locked In! Waiting for others…
              </>
            ) : (
              <>
                <Target className="h-3.5 w-3.5 text-amber-300" /> Pick your answer &amp; tap Submit!
              </>
            )}
          </div>

          {/* 2x2 Cream/Ivory 3D Multiple-Choice Buttons Grid */}
          {currentQ && (
            <div className="grid grid-cols-2 gap-2">
              {currentQ.options.map((opt, idx) => {
                const chosenIdx = hasSubmitted ? lockedAnswer : selectedIdx;
                const isChosen = chosenIdx === idx;
                const isCorrectOpt = idx === currentQ.correctIndex;

                let btnStyle =
                  'bg-gradient-to-b from-[#fbf4e6] via-[#f2e4cb] to-[#e2cfa9] border-[#c4a87e] text-[#2b1708] shadow-[0_4px_0_#96764c]';
                if (trivPhase === 'reveal') {
                  if (isCorrectOpt) {
                    btnStyle =
                      'bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 border-emerald-100 text-white shadow-[0_4px_0_#064e3b] ring-2 ring-emerald-200';
                  } else if (isChosen) {
                    btnStyle =
                      'bg-gradient-to-b from-rose-500 via-rose-600 to-rose-800 border-rose-200 text-white shadow-[0_4px_0_#4c0519]';
                  } else {
                    btnStyle =
                      'bg-gradient-to-b from-[#fbf4e6]/60 to-[#e2cfa9]/60 border-[#c4a87e]/50 text-[#2b1708]/55';
                  }
                } else if (isChosen) {
                  btnStyle =
                    'bg-gradient-to-b from-[#fef08a] via-[#fde047] to-[#eab308] border-white text-[#3b1d06] shadow-[0_4px_0_#854d0e] ring-2 ring-amber-200 scale-[1.02]';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={hasSubmitted || trivPhase !== 'question'}
                    onClick={() => {
                      if (hasSubmitted || trivPhase !== 'question') return;
                      sfx.pop();
                      setSelectedIdx(idx);
                    }}
                    className={`min-h-[54px] rounded-2xl border-2 px-2.5 py-2 font-display text-xs sm:text-sm font-extrabold leading-tight flex items-center justify-center text-center transition-all active:translate-y-0.5 ${btnStyle}`}
                  >
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Painted 3D Green Submit Button */}
          {trivPhase === 'question' && !hasSubmitted && (
            <MayhemWoodButton
              type="button"
              variant="green"
              size="md"
              disabled={selectedIdx === null}
              onClick={handleSubmit}
              className="mt-3 w-full"
            >
              Submit
            </MayhemWoodButton>
          )}
        </div>
      </div>

      <div />

      {/* ==================== 3D TWO-DICE ROLL TIEBREAKER OVERLAY ==================== */}
      <AnimatePresence>
        {trivPhase === 'dice-tiebreak' && triv && !isResults && (
          <motion.div
            key="trivia-dice-tiebreak"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleTapRollDice}
            className={`absolute inset-0 z-30 flex flex-col items-center justify-center p-5 bg-[#081529]/88 backdrop-blur-md text-center ${
              amTied && !myDiceRoll ? 'cursor-pointer' : ''
            }`}
          >
            <div className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#784722] via-[#593216] to-[#3a1e0b] border-[3px] border-amber-300 px-6 py-6 shadow-[0_24px_55px_rgba(0,0,0,0.88)] space-y-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
                <Dices className="h-4 w-4 text-amber-300" />
                Tiebreaker Roll {triv.diceRound > 1 ? `(Round ${triv.diceRound})` : ''}
              </div>

              <h2 className="font-display text-2xl font-extrabold text-white leading-tight">
                {amTied
                  ? myDiceRoll
                    ? `You Rolled ${myDiceRoll[0] + myDiceRoll[1]}!`
                    : 'Tap Screen to Roll!'
                  : 'Tiebreaker Roll-Off!'}
              </h2>

              <p className="text-xs font-bold text-amber-100/85">
                {amTied
                  ? myDiceRoll
                    ? 'Waiting for other tied players…'
                    : 'Tied on points after 5 rounds! Tap anywhere to roll two holiday dice — highest total wins!'
                  : 'Watch the tied players roll two dice on the TV!'}
              </p>

              {amTied && (
                <div className="flex items-center justify-center gap-4 py-2">
                  {[0, 1].map((dIdx) => {
                    const face = rollingAnimFaces
                      ? rollingAnimFaces[dIdx]
                      : myDiceRoll
                        ? myDiceRoll[dIdx]
                        : dIdx === 0
                          ? 5
                          : 6;
                    return (
                      <motion.img
                        key={dIdx}
                        src={getDieSprite(face)}
                        alt={`Die ${face}`}
                        animate={
                          rollingAnimFaces
                            ? { rotate: [0, -16, 18, -12, 0], scale: [1, 1.12, 0.96, 1.08, 1] }
                            : myDiceRoll
                              ? { scale: [0.85, 1.12, 1], rotate: 0 }
                              : { y: [0, -5, 0] }
                        }
                        transition={{
                          duration: rollingAnimFaces ? 0.25 : 1.4,
                          repeat: !myDiceRoll && !rollingAnimFaces ? Infinity : 0,
                        }}
                        className="h-24 w-24 object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)]"
                      />
                    );
                  })}
                </div>
              )}

              {amTied && !myDiceRoll && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTapRollDice();
                  }}
                  className="w-full rounded-2xl btn-3d-gold py-3.5 font-display text-lg font-extrabold text-amber-950 shadow-xl flex items-center justify-center gap-2"
                >
                  <Sparkles className="h-5 w-5" /> TAP TO ROLL DICE!
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== FINAL MATCH RESULTS OVERLAY ==================== */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="trivia-final-results"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-x-5 top-[20%] z-30 flex justify-center"
          >
            <div className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#784722] via-[#593216] to-[#3a1e0b] border-[3px] border-amber-300 px-6 py-5 text-center shadow-[0_24px_55px_rgba(0,0,0,0.88)]">
              <img
                src="/art/icon-christmas-trivia.jpg"
                alt="Christmas Trivia"
                className="mx-auto mb-2 h-16 w-16 rounded-2xl object-cover border-2 border-amber-300 shadow-lg"
              />
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 mb-1.5">
                <Trophy className="h-3.5 w-3.5" />
                {mg.winnerId === myPlayerId
                  ? 'CHRISTMAS TRIVIA CHAMPION!'
                  : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Wins!`}
              </div>

              <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200/85">
                YOUR FINAL SCORE
              </div>
              <div className="font-display text-5xl font-extrabold text-amber-300 tabular-nums my-1">
                {myScore} / {totalRounds}
              </div>

              {!state.practiceMode && resultsSecsLeft > 0 && (
                <div className="mt-2 text-[11px] font-bold text-emerald-200">
                  {mg.winnerId === myPlayerId
                    ? `Get ready to Steal or Save your gift in ${resultsSecsLeft}s…`
                    : `Reward screen in ${resultsSecsLeft}s…`}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* UNIFIED START SCREEN (7s Greyed-Out Bonus Card Lock -> Ready -> 3-2-1!) */}
      <MiniGameStartModal
        state={state}
        myPlayerId={myPlayerId}
        gameId="holiday-trivia"
        send={send}
        customRules={TRIVIA_RULES}
      />
    </div>
  );
}
