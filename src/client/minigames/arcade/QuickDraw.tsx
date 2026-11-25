import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Trophy, XCircle, Zap } from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { PlayerAvatar } from '../../components/PlayerAvatar';

interface Props {
  state: RoomState;
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

/**
 * Full-Screen 3D Santa Quick Draw Controller.
 * Driven 100% by server-stepped `quickDrawStage` ('ready' -> 'countdown' (3,2,1) -> 'red' -> 'green')
 * and local `performance.now()` delta so mobile phone clock skew NEVER skips countdown numbers or false-DQs!
 */
export function QuickDraw({ state, mg, myPlayerId, send, saboteurClass = '', embedded = false }: Props) {
  const [localReactionMs, setLocalReactionMs] = useState<number | null>(null);
  const [localEarlyDq, setLocalEarlyDq] = useState(false);
  const [pressedVisual, setPressedVisual] = useState(false);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);

  const greenShownPerfRef = useRef<number | null>(null);
  const prevStepRef = useRef<number>(-1);
  const prevSubStageRef = useRef<string>('');
  const tappedRef = useRef(false);

  const subStage = mg.quickDrawStage || 'ready';
  const isGreen = subStage === 'green';
  const isDuelActive = subStage === 'red' || subStage === 'green';
  const amReady = Boolean(mg.readyPlayerIds?.includes(myPlayerId));
  const eliminated = Boolean(mg.eliminated[myPlayerId]) || localEarlyDq;
  const finished = Boolean(mg.finished[myPlayerId]) || localReactionMs !== null || localEarlyDq;
  const serverReactionMs = mg.quickDrawReactionMs?.[myPlayerId];
  const shownReactionMs = serverReactionMs ?? localReactionMs;

  // Reset per-match state whenever a new match starts
  useEffect(() => {
    setLocalReactionMs(null);
    setLocalEarlyDq(false);
    setResultsSecsLeft(10);
    greenShownPerfRef.current = null;
    prevStepRef.current = -1;
    prevSubStageRef.current = '';
    tappedRef.current = false;
  }, [mg.seed]);

  // Play crisp ticks on each server-stepped countdown number (3, 2, 1)
  useEffect(() => {
    if (subStage === 'countdown' && mg.quickDrawCountdownStep) {
      if (mg.quickDrawCountdownStep !== prevStepRef.current) {
        prevStepRef.current = mg.quickDrawCountdownStep;
        sfx.countdownTick(mg.quickDrawCountdownStep === 1);
      }
    }
  }, [subStage, mg.quickDrawCountdownStep]);

  // Anchor exact performance.now() the instant 'green' renders on THIS phone + play stage SFX!
  useEffect(() => {
    if (subStage === prevSubStageRef.current) return;
    prevSubStageRef.current = subStage;

    if (subStage === 'red') {
      sfx.countdownGo();
      sfx.flagRaiseRed();
    } else if (subStage === 'green') {
      greenShownPerfRef.current = performance.now();
      sfx.flagSnapGreen();
    }
  }, [subStage]);

  // Local clock-skew-proof 10-second results ticker + victory fanfare
  useEffect(() => {
    if (mg.stage !== 'results') return;
    if (mg.winnerId === myPlayerId) sfx.fanfare();

    const totalMs = mg.resultsDurationMs || 10000;
    const startedPerf = performance.now();
    setResultsSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setResultsSecsLeft(Math.ceil(rem / 1000));
    }, 150);
    return () => clearInterval(id);
  }, [mg.stage, mg.winnerId, mg.resultsDurationMs, myPlayerId]);

  const handlePressStart = () => {
    if (amReady) return;
    sfx.pop();
    send({ type: 'mg-ready' });
  };

  const handleStopPress = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!isDuelActive || finished || tappedRef.current || mg.stage === 'results') return;

    tappedRef.current = true;
    setPressedVisual(true);
    setTimeout(() => setPressedVisual(false), 160);

    if (subStage === 'red') {
      // Tapped while Santa's RED flag was up -> DQ!
      setLocalEarlyDq(true);
      sfx.buzzer();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([140, 60, 140]);
        } catch {
          // ignore
        }
      }
      send({ type: 'mg-quick-draw-tap' });
      return;
    }

    // subStage === 'green' -> exact millisecond delta since Green rendered on this phone!
    const anchor = greenShownPerfRef.current ?? performance.now() - 180;
    const elapsedMs = Math.max(55, Math.round(performance.now() - anchor));
    setLocalReactionMs(elapsedMs);
    sfx.stopButtonHit();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(45);
      } catch {
        // ignore
      }
    }
    send({ type: 'mg-quick-draw-tap', reactionMs: elapsedMs });
  };

  const rivalId = mg.participantIds.find((id) => id !== myPlayerId);
  const rival = rivalId ? state.players[rivalId] : null;
  const rivalTime = rivalId ? mg.quickDrawReactionMs?.[rivalId] : undefined;
  const rivalElim = rivalId ? mg.eliminated[rivalId] : false;

  const countdownStep = mg.quickDrawCountdownStep || 3;

  // Full-screen on all mobile phones; bounded card only inside desktop Arcade split-view
  const containerClass = embedded
    ? `relative w-full h-[640px] rounded-3xl overflow-hidden select-none border-2 border-slate-300/40 shadow-2xl ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none ${saboteurClass}`;

  return (
    <div className={containerClass}>
      {/* Full-Bleed 3D Snowy North Pole Ice Lane Background */}
      <img
        src="/art/quickdraw-bg.jpg"
        alt="Santa Quick Draw Ice Arena"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#071326]/50 via-transparent to-[#08172b]/40" />

      {/* TOP HUD BAR — Dark Slate Silver-Rimmed Score & Instruction Pills */}
      <div className="relative z-20 pt-3 px-3 flex items-start justify-between gap-2">
        {/* Left Pill: YOUR TIME */}
        <div className="min-w-[86px] rounded-2xl bg-[#111d30]/90 border-2 border-slate-300/70 px-3 py-1.5 text-center shadow-[0_8px_20px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.35)] backdrop-blur-md">
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-slate-200/90">
            YOUR TIME
          </div>
          <div
            className={`font-display text-lg font-extrabold leading-tight tabular-nums ${
              eliminated
                ? 'text-rose-400'
                : shownReactionMs
                  ? 'text-emerald-300'
                  : 'text-white'
            }`}
          >
            {eliminated ? 'DQ' : shownReactionMs ? `${shownReactionMs}ms` : '—'}
          </div>
        </div>

        {/* Center Instruction Pill */}
        <div className="flex-1 max-w-[240px] rounded-2xl bg-[#111d30]/92 border-2 border-slate-300/75 px-3 py-1.5 text-center shadow-[0_8px_20px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.35)] backdrop-blur-md">
          <div className="text-[11px] sm:text-xs font-extrabold leading-snug text-white">
            {eliminated ? (
              <span className="text-rose-300">Disqualified — Tapped Early!</span>
            ) : isGreen ? (
              <>
                <span className="text-[#4ade80]">GREEN FLAG!</span> Tap STOP now!
              </>
            ) : (
              <>
                Tap STOP when Santa raises the <span className="text-[#4ade80]">GREEN</span> flag!
              </>
            )}
          </div>
        </div>

        {/* Right Pill: RIVAL */}
        <div className="min-w-[86px] rounded-2xl bg-[#111d30]/90 border-2 border-slate-300/70 px-3 py-1.5 text-center shadow-[0_8px_20px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.35)] backdrop-blur-md">
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-slate-200/90 truncate max-w-[78px] mx-auto">
            {rival ? `P${rival.playerNumber}` : 'RIVAL'}
          </div>
          <div
            className={`font-display text-lg font-extrabold leading-tight tabular-nums ${
              rivalElim
                ? 'text-rose-400'
                : rivalTime
                  ? 'text-amber-300'
                  : 'text-white'
            }`}
          >
            {rivalElim ? 'DQ' : rivalTime ? `${rivalTime}ms` : '—'}
          </div>
        </div>
      </div>

      {/* CENTER-ICE 3D REFEREE SANTA (Red Flag Up -> Snaps to Green Flag Up!) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[26%] flex flex-col items-center justify-end z-10">
        <div className="absolute bottom-1.5 h-5 w-36 rounded-full bg-[#091e3a]/55 blur-md" />

        <motion.img
          key={isGreen ? 'santa-green' : 'santa-red'}
          initial={isGreen ? { scale: 0.92, y: 8 } : { scale: 0.96, opacity: 0.9 }}
          animate={
            isGreen
              ? { scale: [1.07, 1], y: [0, -3, 0] }
              : { scale: 1, y: [0, -2, 0] }
          }
          transition={
            isGreen
              ? { duration: 0.2, ease: 'easeOut' }
              : { y: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' } }
          }
          src={isGreen ? '/art/quickdraw-santa-green.png' : '/art/quickdraw-santa-red.png'}
          alt={isGreen ? 'Santa Green Flag Up' : 'Santa Red Flag Up'}
          className="relative h-[42dvh] max-h-[340px] w-auto object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.55)]"
        />
      </div>

      {/* LIVE PERSONAL TIME / DQ POPUP BADGE ON PLAYER'S SCREEN */}
      <AnimatePresence>
        {(shownReactionMs !== null || eliminated || mg.stage === 'results') && isDuelActive && (
          <motion.div
            key="my-result-badge"
            initial={{ opacity: 0, scale: 0.8, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85 }}
            className="pointer-events-none absolute inset-x-4 top-[15%] z-30 flex justify-center"
          >
            <div
              className={`rounded-3xl border-2 px-6 py-3.5 text-center shadow-[0_18px_40px_rgba(0,0,0,0.65)] backdrop-blur-md ${
                mg.stage === 'results' && mg.winnerId === myPlayerId
                  ? 'bg-gradient-to-b from-emerald-900/95 to-[#071f1b]/95 border-amber-300 gold-glow'
                  : eliminated
                    ? 'bg-gradient-to-b from-rose-950/95 to-[#1f0810]/95 border-rose-400 crimson-glow'
                    : 'bg-[#0e1b2e]/95 border-emerald-400/80'
              }`}
            >
              {mg.stage === 'results' && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/50 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 mb-1">
                  <Trophy className="h-3 w-3" />
                  {mg.winnerId === myPlayerId
                    ? 'YOU WON THE DUEL!'
                    : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Wins!`}
                </div>
              )}

              {eliminated ? (
                <div className="flex items-center justify-center gap-2 text-rose-300 font-display text-2xl font-extrabold">
                  <XCircle className="h-6 w-6 shrink-0" /> DISQUALIFIED!
                </div>
              ) : shownReactionMs ? (
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-300">
                    Your Reaction Time
                  </div>
                  <div className="font-display text-4xl font-extrabold text-white tabular-nums flex items-center justify-center gap-1.5">
                    <Zap className="h-6 w-6 text-amber-300 fill-amber-300" />
                    {shownReactionMs} <span className="text-xl text-emerald-200">ms</span>
                  </div>
                </div>
              ) : (
                <div className="font-display text-xl font-extrabold text-amber-100">Time Expired!</div>
              )}

              {mg.stage === 'results' && resultsSecsLeft > 0 && !state.practiceMode && (
                <div className="mt-1.5 text-[10px] font-bold text-amber-200/80">
                  Next screen in {resultsSecsLeft}s...
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FOREGROUND 3D SCULPTED ARCADE "STOP" PLUNGER BUTTON ON THE ICE */}
      <div className="absolute inset-x-0 bottom-5 z-20 flex flex-col items-center justify-center px-4">
        <button
          type="button"
          onPointerDown={handleStopPress}
          disabled={!isDuelActive || finished || mg.stage === 'results'}
          aria-label="STOP"
          className="group relative focus:outline-none select-none touch-manipulation disabled:opacity-75"
        >
          <div className="pointer-events-none absolute -bottom-2 inset-x-2 h-7 rounded-[50%] bg-[#06152d]/70 blur-md" />

          {/* Dark Matte Charcoal Beveled Arcade Housing */}
          <div className="relative h-[108px] w-[196px] sm:h-[118px] sm:w-[214px] rounded-[50%] bg-gradient-to-b from-[#3b4252] via-[#232834] to-[#12151d] p-3 shadow-[0_10px_0_#0b0e14,0_18px_28px_rgba(0,0,0,0.75),inset_0_2px_3px_rgba(255,255,255,0.22)] flex items-center justify-center">
            <div className="h-full w-full rounded-[50%] bg-[#0e1118] p-1.5 flex items-center justify-center shadow-inner">
              <div
                className={`h-full w-full rounded-[50%] flex items-center justify-center transition-all duration-75 ${
                  eliminated
                    ? 'bg-gradient-to-b from-slate-600 to-slate-800 translate-y-1.5 shadow-[0_3px_0_#1e293b]'
                    : pressedVisual || finished
                      ? 'bg-gradient-to-b from-[#ef4444] via-[#dc2626] to-[#991b1b] translate-y-2 shadow-[0_2px_0_#7f1d1d,inset_0_4px_10px_rgba(255,255,255,0.4)]'
                      : isGreen
                        ? 'bg-gradient-to-b from-[#ff6b6b] via-[#ef4444] to-[#b91c1c] -translate-y-1 shadow-[0_9px_0_#7f1d1d,0_0_32px_rgba(74,222,128,0.85),inset_0_6px_12px_rgba(255,255,255,0.5)] group-active:translate-y-2 group-active:shadow-[0_2px_0_#7f1d1d]'
                        : 'bg-gradient-to-b from-[#ff6666] via-[#e11d48] to-[#9f1239] -translate-y-1 shadow-[0_9px_0_#6b0f24,inset_0_6px_12px_rgba(255,255,255,0.48)] group-active:translate-y-2 group-active:shadow-[0_2px_0_#6b0f24]'
                }`}
              >
                <span className="font-sans text-3xl sm:text-4xl font-black tracking-wider text-white drop-shadow-[0_2px_2px_rgba(127,29,29,0.9)]">
                  STOP
                </span>
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* STAGE 1 OVERLAY: START SCREEN & HOW TO PLAY */}
      <AnimatePresence>
        {subStage === 'ready' && mg.stage === 'playing' && (
          <motion.div
            key="ready-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#061121]/80 backdrop-blur-md p-5"
          >
            <div className="w-full max-w-sm rounded-[2rem] bg-gradient-to-b from-[#13233b]/95 to-[#0b1526]/98 border-2 border-amber-300/75 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.8)] space-y-4">
              <div className="inline-block wood-sign rounded-xl px-4 py-1 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-100">
                1v1 Reflex Duel
              </div>

              <h1 className="font-display text-3xl font-extrabold text-white drop-shadow">
                Santa Quick Draw
              </h1>

              <div className="rounded-2xl bg-black/35 border border-white/15 p-3.5 text-left space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <span className="text-lg leading-none">🚩</span>
                  <p className="text-amber-50/95 font-semibold">
                    <strong className="text-rose-300">Hold on RED:</strong> Santa starts by raising his{' '}
                    <strong className="text-rose-300">RED flag</strong>. Keep your finger ready, do NOT tap!
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-lg leading-none">🟢</span>
                  <p className="text-amber-50/95 font-semibold">
                    <strong className="text-emerald-300">Smash STOP on GREEN:</strong> At a random moment, Santa drops Red &amp; raises his{' '}
                    <strong className="text-emerald-300">GREEN flag</strong> — hit <strong>STOP</strong> fastest!
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-lg leading-none">❌</span>
                  <p className="text-amber-50/95 font-semibold">
                    <strong className="text-amber-300">Early Tap = DQ:</strong> Hitting STOP before the green flag disqualifies you immediately!
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                {mg.participantIds.map((pid) => {
                  const p = state.players[pid];
                  const isPlayerReady = Boolean(mg.readyPlayerIds?.includes(pid));
                  if (!p) return null;
                  return (
                    <div
                      key={pid}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${
                        isPlayerReady
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                          : 'bg-white/5 border-white/20 text-slate-300'
                      }`}
                    >
                      <PlayerAvatar avatar={p.avatar} size="xs" />
                      <span>P{p.playerNumber}</span>
                      {isPlayerReady ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <span className="text-[10px] opacity-75">…</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handlePressStart}
                disabled={amReady}
                className={`w-full rounded-2xl py-4 text-lg font-extrabold tracking-wide transition ${
                  amReady
                    ? 'bg-emerald-600/40 border-2 border-emerald-400/60 text-emerald-100 cursor-default'
                    : 'btn-3d-gold text-amber-950'
                }`}
              >
                {amReady ? '✓ Ready! Waiting for Opponent…' : '▶ START DUEL'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* STAGE 2 OVERLAY: SYNCHRONIZED 3 -> 2 -> 1 COUNTDOWN (Clears right at 0!) */}
      <AnimatePresence>
        {subStage === 'countdown' && mg.stage === 'playing' && (
          <motion.div
            key="countdown-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#061121]/55 backdrop-blur-[2px]"
          >
            <div className="text-xs font-extrabold uppercase tracking-[0.28em] text-amber-200 mb-2 drop-shadow">
              Hands Hover Ready…
            </div>
            <motion.div
              key={`step-${countdownStep}`}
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
    </div>
  );
}
