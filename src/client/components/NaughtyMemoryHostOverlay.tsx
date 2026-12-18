import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, CheckCircle2, Dices, Timer, Trophy, X } from 'lucide-react';
import type { NaughtyMemoryBoxColor, RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';
import {
  getDieSprite,
  getLidSprite,
  getOpenBoxSprite,
  MEMORY_ITEM_META,
} from '../minigames/arcade/NaughtyListMemory';

interface NaughtyMemoryHostOverlayProps {
  state: RoomState;
}

const DEFAULT_COLORS: NaughtyMemoryBoxColor[] = [
  'red', 'green', 'white', 'blue',
  'green', 'white', 'red', 'green',
  'white', 'red', 'white', 'blue',
  'red', 'white', 'green', 'red',
];

/**
 * Host TV Screen Overlay for "Naughty List Memory" (`naughty-memory`):
 * 1. Opening & Closing Popup (`closed-intro` -> `memorize` [10s] -> `lids-closing` [3s, no timer]):
 *    Popup at the top/upper-center of the screen showing the 16 boxes opening for 10s and closing back up!
 * 2. Player Boards (`guessing` [20s] -> `reveal-placed` [2.3s] -> `reveal-graded` [3.8s] -> `results` [10s]):
 *    Replaces the single popup with side-by-side 4x4 box sets (with each player's name & avatar underneath!).
 *    - During `guessing`: shows closed boxes + 2 target symbols at top while players place symbols on phones.
 *    - `reveal-placed`: placed symbols appear on the boxes where each player put them!
 *    - `reveal-graded` & `results`: symbols glow GREEN (right) or RED (wrong) and display % right!
 * 3. Tiebreaker (`dice-tiebreak`): 3D Pixar-style two-dice tap roll-off!
 */
export function NaughtyMemoryHostOverlay({ state }: NaughtyMemoryHostOverlayProps) {
  const mg = state.miniGame;
  const mem = mg?.memory;

  const [phaseSecsLeft, setPhaseSecsLeft] = useState(10);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const prevMemPhaseRef = useRef<string>('');
  const fanfarePlayedRef = useRef(false);

  useEffect(() => {
    setPhaseSecsLeft(10);
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    prevMemPhaseRef.current = '';
    fanfarePlayedRef.current = false;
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

  // Phase SFX & clock-skew-proof timers (`memorize` 10s & `guessing` 20s; NO timer on `lids-closing`!)
  useEffect(() => {
    if (!mg || mg.introStage !== 'active' || !mem) return;

    if (prevMemPhaseRef.current !== mem.phase) {
      prevMemPhaseRef.current = mem.phase;
      if (mem.phase === 'memorize') sfx.boxLidsOpen();
      else if (mem.phase === 'lids-closing') sfx.boxLidsClose();
      else if (mem.phase === 'guessing') sfx.countdownGo();
      else if (mem.phase === 'reveal-placed') sfx.pop();
      else if (mem.phase === 'reveal-graded') sfx.jingleChime();
      else if (mem.phase === 'dice-tiebreak') sfx.diceRoll();
    }

    if (mem.phase === 'memorize' || mem.phase === 'guessing') {
      const totalMs = mem.phaseDurationMs || (mem.phase === 'memorize' ? 10000 : 20000);
      const startedPerf = performance.now();
      setPhaseSecsLeft(Math.ceil(totalMs / 1000));
      const id = setInterval(() => {
        const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
        setPhaseSecsLeft(Math.ceil(rem / 1000));
      }, 120);
      return () => clearInterval(id);
    }
  }, [mg, mg?.introStage, mem?.phase, mem?.phaseDurationMs]);

  // 10s Results celebration hold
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

  if (!mg || mg.gameId !== 'naughty-memory') return null;

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const participantIds = mg.participantIds || [];
  const memPhase = mem?.phase || 'closed-intro';
  const boxColors = mem?.boxColors?.length === 16 ? mem.boxColors : DEFAULT_COLORS;
  const boxItems = mem?.items || [];

  const totalResultsMs = mg.resultsDurationMs || 10000;
  const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
  const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

  // ==================== STAGE 0: READY & 3-2-1 COUNTDOWN ====================
  if (introStage !== 'active') {
    return (
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 overflow-hidden">
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          className="shrink-0 rounded-2xl bg-[#3a2010]/95 border-2 border-amber-300/80 px-5 py-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.72)] backdrop-blur-md flex items-center gap-3.5"
        >
          <img
            src="/art/icon-naughty-memory.jpg"
            alt="Naughty List Memory"
            className="h-11 w-11 rounded-xl object-cover border border-amber-300 shadow"
          />
          <div className="text-left">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
              Naughty List Memory
            </div>
            <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
              {introStage === 'ready'
                ? 'Players: Tap START on Your Phones!'
                : `Boxes Opening in ${countdownStep}…`}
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
        </motion.div>

        <AnimatePresence>
          {introStage === 'countdown' && (
            <motion.div
              key={`tv-mem-cd-${countdownStep}`}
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

        <div />
      </div>
    );
  }

  // ==================== STAGE 1: TOP POPUP WITH THE 16 BOXES OPENING (10s) & CLOSING (3s, NO TIMER!) ====================
  if (
    mg.stage === 'playing' &&
    (memPhase === 'closed-intro' || memPhase === 'memorize' || memPhase === 'lids-closing')
  ) {
    const lidsOpen = memPhase === 'memorize';
    return (
      <motion.div
        key="memory-shared-popup"
        initial={{ opacity: 0, y: -18, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, scale: 0.94 }}
        className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-start pt-3 px-4 bg-[#071410]/72 backdrop-blur-[3px] overflow-hidden"
      >
        <div className="rounded-3xl bg-gradient-to-b from-[#543018]/96 to-[#2f1a0c]/98 border-2 border-amber-300/85 p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] flex flex-col items-center gap-2.5 max-w-md w-full">
          {/* Header inside Popup (NO timer shown during 3s lids-closing!) */}
          <div className="w-full flex items-center justify-between gap-3 px-1">
            <div className="text-left">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
                Naughty List Memory
              </div>
              <div className="font-display text-base lg:text-lg font-extrabold text-white leading-tight">
                {memPhase === 'closed-intro'
                  ? 'Get Ready — Lids Lifting!'
                  : memPhase === 'memorize'
                    ? 'Memorize What Is Inside Each Box!'
                    : 'Lids Placed Back On…'}
              </div>
            </div>

            {memPhase === 'memorize' && (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-red-900/80 border border-amber-300/70 px-3 py-1 text-base font-extrabold text-amber-200 tabular-nums shrink-0">
                <Timer className="h-4 w-4 text-amber-300" />
                {phaseSecsLeft}s
              </div>
            )}
          </div>

          {/* 4x4 Shared Box Grid on Green Christmas Rug */}
          <div className="w-full max-w-[330px] aspect-square rounded-2xl bg-[#345922] border-2 border-[#a32620] p-2.5 shadow-inner grid grid-cols-4 grid-rows-4 gap-2">
            {Array.from({ length: 16 }, (_, idx) => {
              const bColor = boxColors[idx] || 'red';
              const actualItem = boxItems[idx] || 'nutcracker';
              return (
                <div key={idx} className="relative w-full h-full">
                  {boxItems.length === 16 && (
                    <img
                      src={getOpenBoxSprite(bColor, actualItem)}
                      alt=""
                      className="absolute inset-0 h-full w-full object-contain drop-shadow"
                    />
                  )}
                  <motion.img
                    src={getLidSprite(bColor)}
                    alt=""
                    initial={false}
                    animate={
                      lidsOpen
                        ? { y: '-80%', scale: 0.78, opacity: 0, rotate: -6 }
                        : { y: '0%', scale: 1, opacity: 1, rotate: 0 }
                    }
                    transition={{
                      duration: 0.55,
                      ease: [0.22, 1, 0.36, 1],
                      delay: (idx % 4) * 0.03 + Math.floor(idx / 4) * 0.03,
                    }}
                    className="absolute inset-0 h-full w-full object-contain drop-shadow"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>
    );
  }

  // ==================== STAGE 2: 2-DICE TIEBREAKER ARENA (`dice-tiebreak`) ====================
  if (mg.stage === 'playing' && mem && memPhase === 'dice-tiebreak') {
    return (
      <motion.div
        key="memory-tv-dice"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center p-4 bg-[#081611]/90 backdrop-blur-md gap-4 overflow-hidden"
      >
        <div className="rounded-3xl bg-gradient-to-b from-[#693f22] to-[#3a1f0d] border-2 border-amber-300 px-7 py-3 text-center shadow-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
            <Dices className="h-4 w-4" /> Tiebreaker Dice Roll-Off{' '}
            {mem.diceRound > 1 ? `· Round ${mem.diceRound}` : ''}
          </div>
          <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-white mt-0.5">
            Tied on Accuracy! Tap Phones to Roll Two Dice!
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6">
          {mem.tiedPlayerIds.map((pid) => {
            const p = state.players[pid];
            if (!p) return null;
            const roll = mem.diceRolls[pid];
            const sum = roll ? roll[0] + roll[1] : null;
            return (
              <motion.div
                key={pid}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                className="min-w-[235px] rounded-3xl bg-gradient-to-b from-[#4e2d16]/96 to-[#2b170a]/98 border-2 border-amber-300/75 p-5 text-center shadow-[0_20px_50px_rgba(0,0,0,0.75)] flex flex-col items-center gap-2.5"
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

                <div className="flex items-center gap-2 pt-1">
                  <PlayerAvatar avatar={p.avatar} size="sm" />
                  <div className="text-left">
                    <div className="text-[10px] font-extrabold uppercase text-amber-300">
                      {mem.percentages[pid] ?? 0}% Accuracy
                    </div>
                    <div className="font-display text-lg font-extrabold text-white">{p.name}</div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    );
  }

  // ==================== STAGE 3: SIDE-BY-SIDE PLAYER BOX BOARDS (`guessing` -> `reveal-placed` -> `reveal-graded` -> `results`) ====================
  const showPlacedOnTv =
    memPhase === 'reveal-placed' || memPhase === 'reveal-graded' || mg.stage === 'results';
  const showRedGreenGlow = memPhase === 'reveal-graded' || mg.stage === 'results';

  const count = participantIds.length;
  const boardMaxW =
    count <= 2 ? 'max-w-[270px]' : count === 3 ? 'max-w-[210px]' : 'max-w-[175px]';
  const gridColsClass =
    count <= 2
      ? 'grid-cols-2 max-w-4xl'
      : count === 3
        ? 'grid-cols-3 max-w-5xl'
        : 'grid-cols-4 max-w-6xl';

  return (
    <motion.div
      key="memory-player-boards"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 bg-[#071510]/88 backdrop-blur-md overflow-hidden"
    >
      {/* TOP BANNER: 2 RANDOM TARGET SYMBOLS + TIMER / REVEAL STATUS */}
      <div className="shrink-0 w-full max-w-4xl rounded-2xl bg-gradient-to-b from-[#5c3419] to-[#381e0c] border-2 border-amber-300/80 px-5 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.72)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/art/icon-naughty-memory.jpg"
            alt="Naughty List Memory"
            className="h-10 w-10 rounded-xl object-cover border border-amber-300 shrink-0"
          />
          <div className="text-left min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
              {mg.stage === 'results'
                ? 'Final Results'
                : memPhase === 'reveal-graded'
                  ? 'Grading Complete — Right vs Wrong!'
                  : memPhase === 'reveal-placed'
                    ? 'Time’s Up — Revealing Player Boards!'
                    : 'Identify & Label These 2 Items:'}
            </div>
            <div className="font-display text-base lg:text-xl font-extrabold text-white truncate flex items-center gap-2">
              {mg.stage === 'results' && mg.winnerId ? (
                <>
                  <img src="/art/ui/game-kit/trophy-superlative-3d.png" alt="" className="h-6 w-6 object-contain shrink-0" />
                  <span>{state.players[mg.winnerId]?.name} Wins Naughty List Memory!</span>
                </>
              ) : mem ? (
                `${MEMORY_ITEM_META[mem.targetItems[0]].label} & ${MEMORY_ITEM_META[mem.targetItems[1]].label}`
              ) : (
                'Place Symbols on Matching Boxes!'
              )}
            </div>
          </div>
        </div>

        {/* Display the 2 Target Symbol Images Prominently at Top */}
        {mem && (
          <div className="flex items-center gap-2.5 shrink-0">
            {mem.targetItems.map((sym) => (
              <div
                key={sym}
                className="flex items-center gap-1.5 rounded-xl bg-black/35 border border-amber-300/60 px-2.5 py-1 shadow"
              >
                <img
                  src={MEMORY_ITEM_META[sym].tokenSrc}
                  alt={MEMORY_ITEM_META[sym].label}
                  className="h-9 w-9 object-contain"
                />
                <span className="text-xs font-extrabold text-amber-100 hidden sm:inline">
                  {MEMORY_ITEM_META[sym].label}
                </span>
              </div>
            ))}

            {mg.stage === 'playing' && memPhase === 'guessing' && (
              <div className="ml-1 inline-flex items-center gap-1.5 rounded-xl bg-red-900/85 border border-amber-300 px-3 py-1.5 text-base font-extrabold text-amber-200 tabular-nums">
                <Timer className="h-4 w-4 text-amber-300" />
                {phaseSecsLeft}s
              </div>
            )}
          </div>
        )}
      </div>

      {/* PLAYER SETS OF 4x4 BOXES WITH PLAYER NAME & AVATAR UNDERNEATH EACH SET! */}
      <div className={`my-auto grid ${gridColsClass} gap-4 w-full items-center justify-items-center`}>
        {participantIds.map((pid) => {
          const p = state.players[pid];
          if (!p) return null;
          const playerPlacements = mem?.placements?.[pid] || {};
          const isDoneGuessing = Boolean(mem?.guessedDone?.[pid]);
          const pct = mem?.percentages?.[pid] ?? mg.scores[pid] ?? 0;
          const isWinner = mg.stage === 'results' && mg.winnerId === pid;
          const diceRoll = mem?.diceRolls?.[pid];

          return (
            <motion.div
              key={pid}
              layout
              className={`w-full rounded-3xl border-2 p-3 shadow-[0_18px_44px_rgba(0,0,0,0.75)] flex flex-col items-center gap-2 transition-colors ${
                isWinner
                  ? 'bg-gradient-to-b from-[#5d3316]/96 to-[#2c1709]/98 border-amber-300 gold-glow'
                  : 'bg-[#17281d]/94 border-amber-200/35'
              }`}
            >
              {/* Percentage Right Banner (Appears once symbols glow green/red!) */}
              <div className="h-7 flex items-center justify-center">
                {showRedGreenGlow ? (
                  <motion.div
                    initial={{ scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-0.5 text-sm font-black tracking-wide shadow ${
                      isWinner
                        ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-amber-950'
                        : 'bg-black/45 border border-amber-300/60 text-amber-200'
                    }`}
                  >
                    {isWinner && <Trophy className="h-3.5 w-3.5" />}
                    <span>
                      {pct}% Right
                      {mem && (
                        <span className="opacity-85 text-xs font-bold ml-1">
                          ({mem.correctCounts[pid] ?? 0}/16)
                        </span>
                      )}
                    </span>
                    {diceRoll && (
                      <span className="ml-1 inline-flex items-center gap-1 text-xs">
                        <span>·</span>
                        <img
                          src={`/art/memory-die-${Math.max(1, Math.min(6, diceRoll[0]))}.png`}
                          alt=""
                          className="h-4 w-4 object-contain"
                        />
                        <img
                          src={`/art/memory-die-${Math.max(1, Math.min(6, diceRoll[1]))}.png`}
                          alt=""
                          className="h-4 w-4 object-contain"
                        />
                        <span>{diceRoll[0] + diceRoll[1]}</span>
                      </span>
                    )}
                  </motion.div>
                ) : memPhase === 'reveal-placed' ? (
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                    Placed Symbols Revealed!
                  </span>
                ) : isDoneGuessing ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-400 px-3 py-0.5 text-xs font-extrabold text-emerald-100">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Locked In!
                  </span>
                ) : (
                  <span className="text-xs font-bold text-amber-100/75">
                    Placing Symbols…
                  </span>
                )}
              </div>

              {/* Player's 4x4 Gift Box Board (Matches their phone screen!) */}
              <div
                className={`w-full ${boardMaxW} aspect-square rounded-2xl bg-[#345922] border-2 border-[#a32620] p-2 shadow-inner grid grid-cols-4 grid-rows-4 gap-1.5`}
              >
                {Array.from({ length: 16 }, (_, idx) => {
                  const bColor = boxColors[idx] || 'red';
                  const actualItem = boxItems[idx] || 'nutcracker';
                  const placedSym = showPlacedOnTv ? playerPlacements[idx] : undefined;
                  const shouldBeBlank = mem ? !mem.targetItems.includes(actualItem) : false;
                  const isBoxRight = placedSym
                    ? !shouldBeBlank && actualItem === placedSym
                    : shouldBeBlank;

                  return (
                    <div key={idx} className="relative w-full h-full">
                      <img
                        src={getLidSprite(bColor)}
                        alt=""
                        className="absolute inset-0 h-full w-full object-contain drop-shadow"
                      />

                      {showRedGreenGlow && !placedSym && (
                        <span
                          className={`absolute top-0.5 right-0.5 z-10 h-4 w-4 rounded-full flex items-center justify-center text-white shadow ${
                            isBoxRight
                              ? 'bg-emerald-500/90 ring-1 ring-emerald-200'
                              : 'bg-rose-600/90 ring-1 ring-rose-200'
                          }`}
                        >
                          {isBoxRight ? (
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          ) : (
                            <X className="h-2.5 w-2.5 stroke-[3]" />
                          )}
                        </span>
                      )}

                      <AnimatePresence>
                        {placedSym && (
                          <motion.div
                            key={`tv-stk-${pid}-${idx}`}
                            initial={{ scale: 0.3, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{
                              type: 'spring',
                              stiffness: 400,
                              damping: 22,
                              delay: (idx % 4) * 0.025,
                            }}
                            className="absolute inset-0 flex items-center justify-center p-1 z-10"
                          >
                            <div
                              className={`relative h-[78%] w-[78%] rounded-xl flex items-center justify-center transition-all duration-300 ${
                                showRedGreenGlow
                                  ? isBoxRight
                                    ? 'ring-[3px] ring-emerald-400 bg-emerald-500/45 shadow-[0_0_18px_rgba(52,211,153,0.95)]'
                                    : 'ring-[3px] ring-rose-500 bg-rose-600/45 shadow-[0_0_18px_rgba(244,63,94,0.95)]'
                                  : 'shadow-md'
                              }`}
                            >
                              <img
                                src={MEMORY_ITEM_META[placedSym].tokenSrc}
                                alt=""
                                className="h-full w-full object-contain"
                              />
                              {showRedGreenGlow && (
                                <span
                                  className={`absolute -top-1 -right-1 h-4 w-4 rounded-full flex items-center justify-center text-white shadow ${
                                    isBoxRight ? 'bg-emerald-500' : 'bg-rose-600'
                                  }`}
                                >
                                  {isBoxRight ? (
                                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                                  ) : (
                                    <X className="h-2.5 w-2.5 stroke-[3]" />
                                  )}
                                </span>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>

              {/* Player Avatar & Name Underneath Their Box Set! */}
              <div className="flex items-center justify-center gap-2 pt-0.5">
                <PlayerAvatar avatar={p.avatar} size="sm" />
                <div className="text-left min-w-0">
                  <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300 leading-none">
                    Player {p.playerNumber}
                  </div>
                  <div className="font-display text-base lg:text-lg font-extrabold text-white truncate max-w-[140px] leading-tight">
                    {p.name}
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Bottom 10s Results Countdown Bar (Party Mode only) */}
      {mg.stage === 'results' && !state.practiceMode ? (
        <div className="shrink-0 rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-72">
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
      ) : (
        <div className="h-1" />
      )}
    </motion.div>
  );
}
