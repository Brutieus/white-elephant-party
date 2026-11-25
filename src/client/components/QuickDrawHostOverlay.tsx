import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Trophy, XCircle, Zap } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface QuickDrawHostOverlayProps {
  state: RoomState;
}

/**
 * Floating Santa Quick Draw overlay for the Host TV Screen.
 * - Driven by server-stepped `quickDrawStage` ('ready' -> 'countdown' -> 'red' -> 'green')
 * - Keeps the central Party Circle 100% visible underneath!
 * - Displays each player's reaction time (or DQ) popup card the instant they hit STOP,
 *   crowns the winner, and clears automatically after 10 seconds.
 */
export function QuickDrawHostOverlay({ state }: QuickDrawHostOverlayProps) {
  const mg = state.miniGame;
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const prevSubStageRef = useRef<string>('');
  const seenFinishedRef = useRef<Set<string>>(new Set());
  const fanfarePlayedRef = useRef(false);

  useEffect(() => {
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    prevSubStageRef.current = '';
    seenFinishedRef.current = new Set();
    fanfarePlayedRef.current = false;
  }, [mg?.seed]);

  // Sync TV countdown ticks (3, 2, 1)
  useEffect(() => {
    if (!mg) return;
    if (mg.quickDrawStage === 'countdown' && mg.quickDrawCountdownStep) {
      if (mg.quickDrawCountdownStep !== prevStepRef.current) {
        prevStepRef.current = mg.quickDrawCountdownStep;
        sfx.countdownTick(mg.quickDrawCountdownStep === 1);
      }
    }
  }, [mg?.quickDrawStage, mg?.quickDrawCountdownStep]);

  // Sync TV Red Flag & Green Flag SFX
  useEffect(() => {
    if (!mg) return;
    const sub = mg.quickDrawStage || 'ready';
    if (sub === prevSubStageRef.current) return;
    prevSubStageRef.current = sub;

    if (sub === 'red') {
      sfx.countdownGo();
      sfx.flagRaiseRed();
    } else if (sub === 'green') {
      sfx.flagSnapGreen();
    }
  }, [mg?.quickDrawStage]);

  // Play crisp sound on Host TV the instant either player hits STOP (or DQs)
  useEffect(() => {
    if (!mg) return;
    for (const pid of mg.participantIds) {
      if (mg.finished[pid] && !seenFinishedRef.current.has(pid)) {
        seenFinishedRef.current.add(pid);
        if (mg.eliminated[pid]) {
          sfx.buzzer();
        } else {
          sfx.stopButtonHit();
        }
      }
    }
  }, [mg?.finished, mg?.eliminated, mg?.participantIds]);

  // Local clock-skew-proof 10-second auto-clear countdown + victory fanfare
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

  if (!mg || mg.gameId !== 'quick-draw') return null;

  const subStage = mg.quickDrawStage || 'ready';
  const isGreen = subStage === 'green';
  const countdownStep = mg.quickDrawCountdownStep || 3;
  const totalResultsMs = mg.resultsDurationMs || 10000;
  const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
  const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

  const anyFinished = mg.participantIds.some((id) => mg.finished[id]) || mg.stage === 'results';

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3">
      {/* Top Compact Floating Status Pill (Party Circle stays visible below!) */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="rounded-2xl bg-[#0e1b2e]/92 border-2 border-slate-300/65 px-5 py-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.65)] backdrop-blur-md flex items-center gap-3.5"
      >
        <img
          src={isGreen ? '/art/quickdraw-santa-green.png' : '/art/quickdraw-santa-red.png'}
          alt="Referee Santa"
          className="h-12 w-12 object-contain drop-shadow"
        />
        <div className="text-left">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
            Santa Quick Draw · Live Duel
          </div>
          <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
            {mg.stage === 'results' ? (
              <span className="text-amber-200">
                🏆 Player {state.players[mg.winnerId || '']?.playerNumber} (
                {state.players[mg.winnerId || '']?.name}) Wins!
              </span>
            ) : subStage === 'ready' ? (
              'Players: Tap START on Your Phones!'
            ) : subStage === 'countdown' ? (
              `Starting in ${countdownStep}…`
            ) : isGreen ? (
              <span className="text-[#4ade80]">🟢 GREEN FLAG UP! SMASH STOP!</span>
            ) : (
              <span className="text-rose-300">🚩 RED FLAG UP — Hold Steady…</span>
            )}
          </div>
        </div>

        {/* Ready badges while waiting on Start */}
        {subStage === 'ready' && (
          <div className="flex items-center gap-1.5 ml-2">
            {mg.participantIds.map((pid) => {
              const p = state.players[pid];
              const rdy = Boolean(mg.readyPlayerIds?.includes(pid));
              if (!p) return null;
              return (
                <span
                  key={pid}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-extrabold ${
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

      {/* Center Countdown Badge during 3 -> 2 -> 1 */}
      <AnimatePresence>
        {subStage === 'countdown' && mg.stage === 'playing' && (
          <motion.div
            key={`tv-cd-${countdownStep}`}
            initial={{ scale: 1.45, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="my-auto flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-red-600 to-red-900 border-4 border-amber-300 shadow-[0_0_45px_rgba(251,191,36,0.6)]"
          >
            <span className="font-display text-6xl font-extrabold text-white">
              {countdownStep}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LIVE PLAYER STOP RESULT POPUPS OVERLAID ON THE PARTY CIRCLE */}
      <AnimatePresence>
        {anyFinished && (
          <motion.div
            key="quickdraw-score-popups"
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.94 }}
            className="my-auto flex flex-col items-center gap-3 w-full max-w-2xl"
          >
            <div className="flex flex-wrap items-center justify-center gap-4 w-full">
              {mg.participantIds.map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                const hasTapped = Boolean(mg.finished[pid]);
                const isElim = Boolean(mg.eliminated[pid]);
                const timeMs = mg.quickDrawReactionMs?.[pid];
                const isWinner = mg.stage === 'results' && mg.winnerId === pid;

                if (!hasTapped && mg.stage !== 'results') return null;

                return (
                  <motion.div
                    key={pid}
                    initial={{ opacity: 0, scale: 0.8, y: 14 }}
                    animate={{ opacity: 1, scale: isWinner ? 1.05 : 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                    className={`min-w-[230px] rounded-3xl border-2 px-5 py-4 text-center shadow-[0_20px_48px_rgba(0,0,0,0.72)] backdrop-blur-md ${
                      isWinner
                        ? 'bg-gradient-to-b from-emerald-900/95 to-[#071f1b]/95 border-amber-300 gold-glow'
                        : isElim
                          ? 'bg-gradient-to-b from-rose-950/95 to-[#1d070e]/95 border-rose-400 crimson-glow'
                          : 'bg-[#0e1b2e]/95 border-slate-300/65'
                    }`}
                  >
                    {isWinner && (
                      <div className="inline-flex items-center gap-1 rounded-full bg-amber-400 text-amber-950 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest mb-2 shadow">
                        <Trophy className="h-3 w-3" /> Winner!
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-2.5 mb-2">
                      <PlayerAvatar avatar={p.avatar} size="md" />
                      <div className="text-left">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                          Player {p.playerNumber}
                        </div>
                        <div className="font-display text-lg font-extrabold text-white leading-tight">
                          {p.name}
                        </div>
                      </div>
                    </div>

                    {isElim ? (
                      <div className="rounded-2xl bg-rose-500/20 border border-rose-400/50 py-2 px-3 flex items-center justify-center gap-1.5 text-rose-200 font-extrabold text-base">
                        <XCircle className="h-5 w-5 text-rose-400 shrink-0" />
                        <span>DQ · Tapped Early!</span>
                      </div>
                    ) : timeMs !== undefined ? (
                      <div className="rounded-2xl bg-black/35 border border-emerald-400/40 py-2 px-3">
                        <div className="font-display text-3xl font-extrabold text-emerald-300 tabular-nums flex items-center justify-center gap-1">
                          <Zap className="h-5 w-5 text-amber-300 fill-amber-300" />
                          {timeMs} <span className="text-base text-emerald-100">ms</span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-white/5 py-2 px-3 text-sm font-bold text-slate-300">
                        No Tap (Timed Out)
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>

            {/* 10-Second Auto-Clear Bar when Game Ends */}
            {mg.stage === 'results' && !state.practiceMode && (
              <div className="rounded-2xl bg-[#0e1b2e]/92 border border-amber-300/45 px-4 py-2 text-center shadow-xl w-72">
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
