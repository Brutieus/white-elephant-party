import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Timer, Trophy, Sparkles } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface StackerHostOverlayProps {
  state: RoomState;
}

/**
 * Floating Gift Stacker overlay for the Host TV Screen.
 * - Keeps the central Party Circle 100% visible underneath!
 * - Shows live rising Tower Height meters (0% -> 100% Shimmery Finish Line) for each competitor.
 * - Holds final Winner & Height cards for 10 seconds before clearing into Steal/Keep -> Continue!
 */
export function StackerHostOverlay({ state }: StackerHostOverlayProps) {
  const mg = state.miniGame;
  const [matchSecsLeft, setMatchSecsLeft] = useState(25);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);

  useEffect(() => {
    setMatchSecsLeft(25);
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    fanfarePlayedRef.current = false;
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

  // Active 25s match clock (clock-skew-proof!)
  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (!goPlayedRef.current) {
      goPlayedRef.current = true;
      sfx.countdownGo();
    }
    const totalMs = mg.gameDurationMs || 25000;
    const startedPerf = performance.now();
    setMatchSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setMatchSecsLeft(Math.ceil(rem / 1000));
    }, 150);
    return () => clearInterval(id);
  }, [mg?.stage, mg?.introStage, mg?.gameDurationMs]);

  // 10s results hold countdown + victory fanfare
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

  if (!mg || mg.gameId !== 'present-stacker') return null;

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const totalResultsMs = mg.resultsDurationMs || 10000;
  const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
  const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3">
      {/* Top Compact Floating Status Pill */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="rounded-2xl bg-[#17120e]/92 border-2 border-amber-300/65 px-5 py-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.65)] backdrop-blur-md flex items-center gap-3.5"
      >
        <img
          src="/art/icon-gift-stacker.jpg"
          alt="Gift Stacker"
          className="h-11 w-11 rounded-xl object-cover border border-amber-300/70 shadow"
        />
        <div className="text-left">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
            Gift Stacker · Live Tower Race
          </div>
          <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
            {mg.stage === 'results' ? (
              <span className="text-amber-200">
                🏆 Player {state.players[mg.winnerId || '']?.playerNumber} (
                {state.players[mg.winnerId || '']?.name}) Wins!
              </span>
            ) : introStage === 'ready' ? (
              'Players: Tap START on Your Phones!'
            ) : introStage === 'countdown' ? (
              `Starting in ${countdownStep}…`
            ) : (
              'First to Hold Finish Line 1.5s or Highest Stack Wins!'
            )}
          </div>
        </div>

        {introStage === 'ready' && (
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

        {introStage === 'active' && mg.stage === 'playing' && (
          <div className="ml-2 inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/50 px-3 py-1.5 text-base font-extrabold text-amber-200 tabular-nums">
            <Timer className="h-4 w-4 text-amber-300" />
            {matchSecsLeft}s
          </div>
        )}
      </motion.div>

      {/* Center 3-2-1 Countdown Badge */}
      <AnimatePresence>
        {introStage === 'countdown' && mg.stage === 'playing' && (
          <motion.div
            key={`tv-st-cd-${countdownStep}`}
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

      {/* LIVE TOWER HEIGHT METERS & 10-SECOND WINNER SCOREBOARD OVERLAID ON PARTY CIRCLE */}
      <AnimatePresence>
        {(introStage === 'active' || mg.stage === 'results') && (
          <motion.div
            key="stacker-live-towers"
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            className="my-auto flex flex-col items-center gap-3 w-full max-w-3xl"
          >
            <div className="flex flex-wrap items-end justify-center gap-4 w-full">
              {mg.participantIds.map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                const hPct = Math.max(0, Math.min(100, mg.stackerHeights?.[pid] ?? 0));
                const boxes = mg.stackerBoxes?.[pid] ?? 0;
                const hitFinish = (mg.scores[pid] ?? 0) >= 1000 || hPct >= 100;
                const isWinner = mg.stage === 'results' && mg.winnerId === pid;

                return (
                  <motion.div
                    key={pid}
                    layout
                    animate={{ scale: isWinner ? 1.05 : 1 }}
                    className={`min-w-[195px] rounded-3xl border-2 px-4 py-3.5 text-center shadow-[0_20px_48px_rgba(0,0,0,0.72)] backdrop-blur-md ${
                      isWinner
                        ? 'bg-gradient-to-b from-emerald-900/95 to-[#071f1b]/95 border-amber-300 gold-glow'
                        : 'bg-[#121927]/92 border-amber-200/45'
                    }`}
                  >
                    {isWinner && (
                      <div className="inline-flex items-center gap-1 rounded-full bg-amber-400 text-amber-950 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest mb-1.5 shadow">
                        <Trophy className="h-3 w-3" /> Winner!
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-2 mb-2">
                      <PlayerAvatar avatar={p.avatar} size="sm" />
                      <div className="text-left min-w-0">
                        <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300">
                          Player {p.playerNumber}
                        </div>
                        <div className="font-display text-base font-extrabold text-white truncate max-w-[110px]">
                          {p.name}
                        </div>
                      </div>
                    </div>

                    {/* Vertical Shimmery Finish-Line Tower Bar */}
                    <div className="mx-auto w-20 h-28 rounded-xl bg-black/50 border border-white/20 relative overflow-hidden flex flex-col justify-end p-1">
                      {/* Top white shimmery finish line marker */}
                      <div className="absolute top-1.5 inset-x-1 border-t-2 border-dashed border-white/85 flex justify-center">
                        <Sparkles className="h-2.5 w-2.5 text-amber-200 -mt-1.5" />
                      </div>
                      <div
                        className={`w-full rounded-lg transition-all duration-200 ${
                          hitFinish
                            ? 'bg-gradient-to-t from-emerald-500 via-amber-300 to-white'
                            : 'bg-gradient-to-t from-red-600 via-amber-400 to-emerald-400'
                        }`}
                        style={{ height: `${Math.max(6, hPct)}%` }}
                      />
                    </div>

                    <div className="mt-2 font-display text-2xl font-extrabold text-amber-200 tabular-nums">
                      {hitFinish ? '🏁 100%!' : `${hPct}%`}
                    </div>
                    <div className="text-[10px] font-bold text-amber-100/75">
                      {boxes} {boxes === 1 ? 'present' : 'presents'} stacked
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {mg.stage === 'results' && !state.practiceMode && (
              <div className="rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-2 text-center shadow-xl w-72">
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
