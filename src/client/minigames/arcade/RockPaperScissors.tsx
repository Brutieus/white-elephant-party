import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Clock, Star, Trophy } from 'lucide-react';
import type {
  ClientMessage,
  MiniGameState,
  RPSChoice,
  RoomState,
} from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { PlayerAvatar } from '../../components/PlayerAvatar';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';

interface Props {
  state: RoomState;
  mg: MiniGameState | null; // null during 7s 'game-announce' Bonus Card window!
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

const CHOICE_CARDS: Array<{
  id: RPSChoice;
  label: string;
  beatsLabel: string;
  sprite: string;
  winScene: string;
  winHeadline: string;
  winSub: string;
  btnClass: string;
}> = [
  {
    id: 'elf',
    label: 'ELF',
    beatsLabel: 'Rides Deer',
    sprite: '/art/rps-elf.png',
    winScene: '/art/rps-elf-win.png',
    winHeadline: 'ELF RIDES THE REINDEER!',
    winSub: 'Yee-haw! Happy Elf takes a sleigh-bell joyride!',
    btnClass:
      'from-[#174e36]/95 via-[#0f3826]/95 to-[#092418]/95 border-emerald-300/80 hover:border-amber-300',
  },
  {
    id: 'deer',
    label: 'REINDEER',
    beatsLabel: 'Eats Candy',
    sprite: '/art/rps-deer.png',
    winScene: '/art/rps-deer-win.png',
    winHeadline: 'REINDEER EATS CANDY CANE!',
    winSub: 'CRUNCH! Happy Reindeer chomps the peppermint in half!',
    btnClass:
      'from-[#5c3417]/95 via-[#42230e]/95 to-[#2b1507]/95 border-amber-300/80 hover:border-yellow-200',
  },
  {
    id: 'candy',
    label: 'CANDY CANE',
    beatsLabel: 'Sugar Crash',
    sprite: '/art/rps-candy.png',
    winScene: '/art/rps-candy-win.png',
    winHeadline: 'SUGAR CRASH! CANDY WINS!',
    winSub: 'Ooh, my belly! Too much candy puts the Elf into a coma!',
    btnClass:
      'from-[#7f1d1d]/95 via-[#5c1212]/95 to-[#3b0a0a]/95 border-rose-300/80 hover:border-amber-200',
  },
];

const CHOICE_MAP: Record<RPSChoice, (typeof CHOICE_CARDS)[number]> = {
  elf: CHOICE_CARDS[0],
  deer: CHOICE_CARDS[1],
  candy: CHOICE_CARDS[2],
};

const RPS_RULES = [
  {
    icon: '',
    iconSrc: '/art/rps-elf-win.png',
    title: 'Elf Rides Reindeer',
    desc: 'Elf hops right onto the Reindeer’s saddle for the round win!',
  },
  {
    icon: '',
    iconSrc: '/art/rps-deer-win.png',
    title: 'Reindeer Eats Candy Cane',
    desc: 'Hungry Reindeer crunches the Candy Cane into peppermint bits!',
  },
  {
    icon: '',
    iconSrc: '/art/rps-candy-win.png',
    title: 'Candy Sugar-Crashes Elf',
    desc: 'Too much candy gives the Elf a bellyache sugar crash! First to 2 wins!',
  },
];

export function RockPaperScissors({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const [roundSecsLeft, setRoundSecsLeft] = useState(6);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);
  const lastResolvedRoundRef = useRef<number>(0);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  const rps = mg?.rps;
  const round = rps?.currentRound;

  useEffect(() => {
    setRoundSecsLeft(6);
    lastResolvedRoundRef.current = 0;
  }, [mg?.seed]);

  // Play Go chime when active match starts
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
  }, [isPlayingActive]);

  // Clock-skew-proof 6s pick countdown per round
  useEffect(() => {
    if (!isPlayingActive || !round || round.resolved) return;
    const durMs = round.roundDurationMs || 6000;
    const startPerf = performance.now();
    setRoundSecsLeft(Math.ceil(durMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, durMs - (performance.now() - startPerf));
      setRoundSecsLeft(Math.ceil(rem / 1000));
    }, 100);
    return () => clearInterval(id);
  }, [isPlayingActive, round?.roundNum, round?.resolved, round?.roundDurationMs]);

  // Play custom victory / tie sound when each round resolves
  useEffect(() => {
    if (!round?.resolved) return;
    if (lastResolvedRoundRef.current !== round.roundNum) {
      lastResolvedRoundRef.current = round.roundNum;
      sfx.rpsRevealOutcome(round.winningChoice ?? null);
    }
  }, [round?.resolved, round?.roundNum, round?.winningChoice]);

  // 10s final match celebration countdown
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

  const participantIds = mg?.participantIds || [];
  const rivalId = participantIds.find((id) => id !== myPlayerId) || participantIds[0] || '';
  const me = state.players[myPlayerId];
  const rival = state.players[rivalId];

  const myWins = rps?.wins[myPlayerId] ?? 0;
  const rivalWins = rps?.wins[rivalId] ?? 0;
  const targetWins = rps?.targetWins ?? 2;

  const myChoice = round?.choices[myPlayerId];
  const rivalChoice = round?.choices[rivalId];
  const rivalLocked = Boolean(rivalChoice);

  const iWonRound = Boolean(round?.resolved && round.roundWinners.includes(myPlayerId));
  const isTieRound = Boolean(round?.resolved && round.roundWinners.length === 0);

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none touch-none overscroll-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none touch-none overscroll-none flex flex-col justify-between ${saboteurClass}`;

  return (
    <div
      className={containerClass}
      style={{
        backgroundImage: 'url(/art/rps-village-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Subtle Vignette Overlays so HUD & Snowy Foreground Stage Pop Cleanly */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#061229]/70 via-transparent to-[#07142b]/82" />

      {/* ==================== TOP DUEL SCOREBOARD & ROUND CLOCK ==================== */}
      <div className="relative z-20 shrink-0 px-3 pt-3 flex items-center justify-between gap-2">
        {/* My Score Pill */}
        <div className="flex-1 min-w-0 rounded-2xl bg-[#0d1f3a]/90 border-2 border-emerald-300/65 px-2.5 py-1.5 shadow-xl flex items-center gap-2">
          {me && <PlayerAvatar avatar={me.avatar} size="xs" />}
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-extrabold text-emerald-200 truncate leading-tight">
              {me?.name || 'You'}
            </div>
            <div className="flex items-center gap-1 mt-0.5">
              {Array.from({ length: targetWins }).map((_, idx) => (
                <Star
                  key={idx}
                  className={`h-3.5 w-3.5 ${
                    idx < myWins ? 'text-amber-300 fill-amber-300' : 'text-white/25'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Center Round & Timer Badge */}
        <div className="shrink-0 rounded-2xl bg-gradient-to-b from-[#7f1d1d]/95 to-[#450a0a]/95 border-2 border-amber-300 px-3 py-1 text-center shadow-xl">
          <div className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-200 leading-none">
            ROUND {round?.roundNum || 1}
          </div>
          <div className="font-display text-base font-extrabold text-white tabular-nums flex items-center justify-center gap-1 mt-0.5 leading-none">
            {round?.resolved ? (
              <span className="text-xs text-amber-200">REVEAL!</span>
            ) : (
              <>
                <Clock className="h-3.5 w-3.5 text-amber-300" />
                <span className={roundSecsLeft <= 2 ? 'text-rose-200 animate-pulse' : ''}>
                  {roundSecsLeft}s
                </span>
              </>
            )}
          </div>
        </div>

        {/* Rival Score Pill */}
        <div className="flex-1 min-w-0 rounded-2xl bg-[#0d1f3a]/90 border-2 border-amber-300/50 px-2.5 py-1.5 shadow-xl flex items-center justify-end gap-2">
          <div className="min-w-0 flex-1 text-right">
            <div className="text-[10px] font-extrabold text-amber-100 truncate leading-tight">
              {rival?.name || 'Rival'}
            </div>
            <div className="flex items-center justify-end gap-1 mt-0.5">
              {Array.from({ length: targetWins }).map((_, idx) => (
                <Star
                  key={idx}
                  className={`h-3.5 w-3.5 ${
                    idx < rivalWins ? 'text-amber-300 fill-amber-300' : 'text-white/25'
                  }`}
                />
              ))}
              {!round?.resolved && rivalLocked && (
                <Check className="h-3.5 w-3.5 text-emerald-300 ml-0.5" />
              )}
            </div>
          </div>
          {rival && <PlayerAvatar avatar={rival.avatar} size="xs" />}
        </div>
      </div>

      {/* ==================== CENTER SNOWY SANTA'S VILLAGE ARENA ==================== */}
      <div className="relative z-20 flex-1 min-h-0 flex flex-col items-center justify-center px-3 py-1">
        <AnimatePresence mode="wait">
          {isPlayingActive && round?.resolved ? (
            /* 1. ROUND REVEAL: 3D PIXAR VICTORY SCENE OR TIE CLASH! */
            <motion.div
              key={`reveal-${round.roundNum}`}
              initial={{ scale: 0.72, opacity: 0, y: 18 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 22 }}
              className="w-full max-w-sm flex flex-col items-center text-center"
            >
              {/* Outcome Banner */}
              <div
                className={`rounded-full border-2 px-4 py-1 text-xs font-black uppercase tracking-wider shadow-lg mb-1.5 ${
                  isTieRound
                    ? 'bg-sky-900/90 border-sky-300 text-sky-100'
                    : iWonRound
                      ? 'bg-emerald-700/95 border-amber-300 text-amber-100 shadow-[0_0_22px_rgba(16,185,129,0.7)]'
                      : 'bg-rose-900/95 border-rose-300 text-rose-100'
                }`}
              >
                {isTieRound
                  ? '❄️ SNOWY TIE — THROW AGAIN!'
                  : iWonRound
                    ? '🎉 YOU WIN THIS ROUND! (+1 ★)'
                    : `${rival?.name || 'Rival'} Wins This Round!`}
              </div>

              {/* 3D Scene Art */}
              {round.winningChoice ? (
                <div className="relative flex flex-col items-center">
                  <img
                    src={CHOICE_MAP[round.winningChoice].winScene}
                    alt={CHOICE_MAP[round.winningChoice].winHeadline}
                    className="h-48 sm:h-56 w-auto object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.82)]"
                  />
                  <div className="mt-1 rounded-2xl bg-[#0b1b34]/92 border-2 border-amber-300/75 px-4 py-2 shadow-xl">
                    <div className="font-display text-base sm:text-lg font-extrabold text-amber-200 leading-tight">
                      {CHOICE_MAP[round.winningChoice].winHeadline}
                    </div>
                    <div className="text-[11px] font-bold text-amber-50/90 mt-0.5">
                      {CHOICE_MAP[round.winningChoice].winSub}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <div className="flex items-center justify-center gap-3 my-3">
                    <motion.img
                      animate={{ x: [0, 16, 0], rotate: [0, 10, 0] }}
                      transition={{ duration: 0.45 }}
                      src={CHOICE_MAP[myChoice || 'deer'].sprite}
                      alt=""
                      className="h-32 w-32 object-contain drop-shadow-2xl"
                    />
                    <span className="font-display text-3xl font-black text-amber-300">⚡</span>
                    <motion.img
                      animate={{ x: [0, -16, 0], rotate: [0, -10, 0] }}
                      transition={{ duration: 0.45 }}
                      src={CHOICE_MAP[rivalChoice || myChoice || 'deer'].sprite}
                      alt=""
                      className="h-32 w-32 object-contain -scale-x-100 drop-shadow-2xl"
                    />
                  </div>
                  <div className="rounded-2xl bg-[#0b1b34]/90 border border-sky-300/60 px-4 py-2 text-xs font-extrabold text-sky-100 shadow-xl">
                    Both threw {CHOICE_MAP[myChoice || 'deer'].label}! Get ready for next throw…
                  </div>
                </div>
              )}

              {/* Compact Head-to-Head Throw Strip */}
              {myChoice && rivalChoice && (
                <div className="mt-2 inline-flex items-center gap-3 rounded-full bg-black/65 border border-white/20 px-4 py-1 text-[11px] font-extrabold text-white backdrop-blur-xs">
                  <span className="inline-flex items-center gap-1">
                    <img src={CHOICE_MAP[myChoice].sprite} alt="" className="h-5 w-5 object-contain" />
                    You: {CHOICE_MAP[myChoice].label}
                  </span>
                  <span className="text-amber-300">vs</span>
                  <span className="inline-flex items-center gap-1">
                    {rival?.name || 'Rival'}: {CHOICE_MAP[rivalChoice].label}
                    <img
                      src={CHOICE_MAP[rivalChoice].sprite}
                      alt=""
                      className="h-5 w-5 object-contain"
                    />
                  </span>
                </div>
              )}
            </motion.div>
          ) : isPlayingActive && myChoice ? (
            /* 2. LOCKED-IN STATE: YOUR 3D CHAMPION STANDING PROUDLY IN THE SNOW! */
            <motion.div
              key={`locked-${round?.roundNum}-${myChoice}`}
              initial={{ scale: 0.78, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              className="flex flex-col items-center text-center"
            >
              <motion.img
                animate={{ y: [0, -8, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                src={CHOICE_MAP[myChoice].sprite}
                alt={CHOICE_MAP[myChoice].label}
                className="h-44 sm:h-52 w-auto object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.82)]"
              />
              <div className="mt-2 rounded-2xl bg-emerald-900/92 border-2 border-emerald-300 px-5 py-2 shadow-xl">
                <div className="font-display text-lg font-extrabold text-emerald-100">
                  ✓ LOCKED IN {CHOICE_MAP[myChoice].label}!
                </div>
                <div className="text-[11px] font-bold text-amber-200">
                  Waiting for {rival?.name || 'rival'}…
                </div>
              </div>
            </motion.div>
          ) : isPlayingActive ? (
            /* 3. PICKING STATE: 3D CANDY-CANE HIERARCHY TRIANGLE GUIDE! */
            <motion.div
              key={`pick-guide-${round?.roundNum || 1}`}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="w-full h-full min-h-0 flex flex-col items-center justify-center text-center"
            >
              <div className="shrink-0 rounded-full bg-[#0d1f3a]/90 border border-amber-300/70 px-4 py-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-200 shadow-lg mb-1.5">
                FIRST TO {targetWins} WINS · TAP YOUR PICK!
              </div>
              <div className="flex-1 min-h-0 w-full flex items-center justify-center px-1">
                <img
                  src="/art/rps-hierarchy.png"
                  alt="Elf rides Reindeer, Reindeer eats Candy Cane, Candy Cane sugar-crashes Elf"
                  className="h-full max-h-full w-[94%] max-w-[360px] object-contain drop-shadow-[0_16px_28px_rgba(0,0,0,0.85)]"
                />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* ==================== BOTTOM 3D CHOICE BUTTONS DOCK ==================== */}
      <div className="relative z-20 shrink-0 px-2 pb-3 pt-1">
        {isPlayingActive && !round?.resolved && (
          <div className="grid grid-cols-3 gap-2 max-w-lg mx-auto">
            {CHOICE_CARDS.map((c) => {
              const selected = myChoice === c.id;
              const disabled = Boolean(myChoice);
              return (
                <button
                  key={c.id}
                  disabled={disabled}
                  onClick={() => {
                    if (disabled) return;
                    sfx.stickerPlace();
                    send({ type: 'mg-rps-pick', choice: c.id });
                  }}
                  className={`relative rounded-2xl border-2 bg-gradient-to-b ${c.btnClass} px-1.5 py-2.5 flex flex-col items-center justify-between shadow-[0_12px_26px_rgba(0,0,0,0.78)] transition-transform active:scale-94 ${
                    selected
                      ? 'ring-4 ring-emerald-300 scale-105'
                      : disabled
                        ? 'opacity-45 scale-95'
                        : ''
                  }`}
                >
                  <div className="h-28 sm:h-32 w-full flex items-center justify-center">
                    <img
                      src={c.sprite}
                      alt={c.label}
                      className="max-h-full max-w-full w-auto h-full object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.7)]"
                    />
                  </div>
                  <span className="mt-1.5 font-display text-[13px] sm:text-sm font-extrabold text-white tracking-wide leading-tight">
                    {c.label}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-200/95 leading-none mt-0.5">
                    {c.beatsLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ==================== FINAL MATCH RESULTS OVERLAY ==================== */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="rps-final-results"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-x-5 top-[20%] z-30 flex justify-center"
          >
            <div className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#16382c] via-[#0f2620] to-[#081512] border-[3px] border-amber-300 px-6 py-5 text-center shadow-[0_24px_55px_rgba(0,0,0,0.88)]">
              <img
                src={
                  round?.winningChoice
                    ? CHOICE_MAP[round.winningChoice].winScene
                    : '/art/icon-rps.jpg'
                }
                alt="Showdown Winner"
                className="mx-auto mb-2 h-28 w-auto object-contain drop-shadow-xl"
              />
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 mb-1.5">
                <Trophy className="h-3.5 w-3.5" />
                {mg.winnerId === myPlayerId
                  ? 'NORTH POLE SHOWDOWN CHAMP!'
                  : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Wins!`}
              </div>

              <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200/85">
                FINAL MATCH SCORE
              </div>
              <div className="font-display text-4xl font-extrabold text-amber-300 tabular-nums my-1">
                {myWins} – {rivalWins}
              </div>

              {!state.practiceMode && resultsSecsLeft > 0 && (
                <div className="mt-2 text-[10px] font-bold text-amber-200/80">
                  Next screen in {resultsSecsLeft}s…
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
        gameId="rps"
        send={send}
        customRules={RPS_RULES}
      />
    </div>
  );
}
