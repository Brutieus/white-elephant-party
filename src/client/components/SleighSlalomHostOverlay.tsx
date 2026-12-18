import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Crown, Mountain, Timer, Trophy } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface SleighSlalomHostOverlayProps {
  state: RoomState;
}

/**
 * Host TV Screen Overlay for "Snowman Sled Run" (`sleigh-slalom`):
 * - Keeps the Party Seating Circle visible underneath!
 * - Displays pop-up cards of each participating player's 3D Avatar & Name,
 *   with a snow-capped carved wooden & red-runner Sled Score Plate underneath showing
 *   their live collected score (plus meters & gold bells!) in the alpine sunset art style!
 */
export function SleighSlalomHostOverlay({ state }: SleighSlalomHostOverlayProps) {
  const mg = state.miniGame;
  const [matchSecsLeft, setMatchSecsLeft] = useState(30);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);
  const prevLeaderIdRef = useRef<string | null>(null);

  useEffect(() => {
    setMatchSecsLeft(30);
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    fanfarePlayedRef.current = false;
    prevLeaderIdRef.current = null;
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

  // Active 30s downhill clock
  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (!goPlayedRef.current) {
      goPlayedRef.current = true;
      sfx.countdownGo();
    }
    const totalMs = mg.gameDurationMs || 30000;
    const startedPerf = performance.now();
    setMatchSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setMatchSecsLeft(Math.ceil(rem / 1000));
    }, 120);
    return () => clearInterval(id);
  }, [mg?.stage, mg?.introStage, mg?.gameDurationMs]);

  // 10s results countdown + victory fanfare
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

  const participantIds = mg?.participantIds || [];
  const maxScore =
    participantIds.length > 0
      ? Math.max(0, ...participantIds.map((pid) => mg?.scores[pid] ?? 0))
      : 0;
  const leadersCount = participantIds.filter((pid) => (mg?.scores[pid] ?? 0) === maxScore).length;
  const soleLeaderId =
    maxScore > 0 && leadersCount === 1
      ? participantIds.find((pid) => (mg?.scores[pid] ?? 0) === maxScore) || null
      : null;

  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (soleLeaderId && soleLeaderId !== prevLeaderIdRef.current) {
      if (prevLeaderIdRef.current !== null) {
        sfx.pop();
      }
      prevLeaderIdRef.current = soleLeaderId;
    }
  }, [soleLeaderId, mg?.stage, mg?.introStage]);

  if (!mg || mg.gameId !== 'sleigh-slalom') return null;

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const totalResultsMs = mg.resultsDurationMs || 10000;
  const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
  const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 overflow-hidden">
      {/* Top Alpine Sunset & Snow-Capped Wooden Header Banner */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="relative shrink-0 rounded-2xl bg-gradient-to-b from-[#7b4822]/96 via-[#5c3316]/96 to-[#3d1f0b]/96 border-2 border-[#d49a6a] px-5 py-2 shadow-[0_16px_36px_rgba(0,0,0,0.75)] backdrop-blur-md flex items-center gap-3.5 mt-1"
      >
        <div className="pointer-events-none absolute -top-1.5 left-5 right-5 h-2.5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow-sm" />

        <img
          src="/art/icon-sleigh-slalom.jpg"
          alt="Snowman Sled Run"
          className="h-11 w-11 rounded-xl object-cover border border-amber-300 shadow"
        />
        <div className="text-left">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-200">
            Snowman Sled Run · Landscape Tilt
          </div>
          <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
            {mg.stage === 'results' ? (
              <span className="text-amber-200">
                🏆 Player {state.players[mg.winnerId || '']?.playerNumber} (
                {state.players[mg.winnerId || '']?.name}) Wins Snowman Sled Run!
              </span>
            ) : introStage === 'ready' ? (
              'Turn Phones Sideways & Tap START!'
            ) : introStage === 'countdown' ? (
              `Sleds Launching in ${countdownStep}…`
            ) : (
              'Tilt Phones Left & Right — Grab Gold Bells & Dodge Trees!'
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

        {introStage === 'active' && mg.stage === 'playing' && (
          <div
            className={`ml-2 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-base font-extrabold tabular-nums ${
              matchSecsLeft <= 5
                ? 'bg-rose-800 border-amber-200 text-white animate-pulse'
                : 'bg-[#281407] border-amber-300/65 text-amber-200'
            }`}
          >
            <Timer className="h-4 w-4 text-amber-300" />
            {matchSecsLeft}s
          </div>
        )}
      </motion.div>

      {/* Center 3-2-1 Countdown Badge */}
      <AnimatePresence>
        {introStage === 'countdown' && mg.stage === 'playing' && (
          <motion.div
            key={`tv-slalom-cd-${countdownStep}`}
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

      {/* PLAYER AVATAR POP-UPS + ALPINE WOODEN SLED SCORE PLATES UNDERNEATH */}
      <AnimatePresence>
        {(introStage === 'active' || mg.stage === 'results') && (
          <motion.div
            key="slalom-live-cards"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="my-auto flex flex-col items-center gap-3 w-full max-w-5xl px-2"
          >
            <div className="flex flex-wrap items-end justify-center gap-5 w-full">
              {participantIds.map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                const pts = mg.scores[pid] ?? 0;
                const statusStr = mg.statusText[pid] || '';
                const isFinalWinner = mg.stage === 'results' && mg.winnerId === pid;
                const isLiveLeader = mg.stage === 'playing' && soleLeaderId === pid;
                const emphasized = isFinalWinner || isLiveLeader;

                return (
                  <motion.div
                    key={pid}
                    layout
                    transition={{ type: 'spring', stiffness: 330, damping: 25 }}
                    animate={{ scale: emphasized ? 1.12 : 0.96 }}
                    className={`flex flex-col items-center ${emphasized ? 'z-20' : 'z-10'}`}
                  >
                    {/* Upper Avatar & Name Frosted Alpine Pop-Up */}
                    <div
                      className={`relative rounded-t-3xl border-2 border-b-0 px-5 pt-3 pb-2.5 text-center backdrop-blur-md shadow-xl min-w-[185px] ${
                        emphasized
                          ? 'bg-gradient-to-b from-[#2b3c63]/95 to-[#182440]/95 border-amber-300'
                          : 'bg-[#131e33]/90 border-white/25'
                      }`}
                    >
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
                        <div
                          className={`font-display font-extrabold text-white truncate max-w-[155px] leading-tight ${
                            emphasized ? 'text-xl text-amber-100' : 'text-base text-slate-100'
                          }`}
                        >
                          {p.name}
                        </div>
                      </div>
                    </div>

                    {/* Underneath: Snow-Capped Wooden Sled Score Plate w/ Red Sled-Runner Trim! */}
                    <div
                      className={`relative min-w-[205px] rounded-2xl bg-gradient-to-b from-[#875028] via-[#693b1a] to-[#47250e] border-[3px] px-4 pt-2.5 pb-2 text-center shadow-[0_16px_38px_rgba(0,0,0,0.82)] ${
                        emphasized ? 'border-amber-300 gold-glow' : 'border-[#c68b59]'
                      }`}
                    >
                      {/* Fluffy Snow Drift Across Top of Score Plate */}
                      <div className="pointer-events-none absolute -top-2 left-3 right-3 h-3 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow-sm" />
                      {/* Red Sled-Runner Accents Along Left & Right Bottom Edges */}
                      <div className="pointer-events-none absolute -bottom-1.5 left-4 right-4 h-1.5 rounded-full bg-gradient-to-r from-[#dc2626] via-[#ef4444] to-[#dc2626] shadow" />

                      <div className="flex items-center justify-center gap-1.5">
                        <img
                          src="/art/slalom-bell.png"
                          alt=""
                          className="h-6 w-6 object-contain drop-shadow"
                        />
                        <span
                          className={`font-display font-extrabold tabular-nums leading-none ${
                            emphasized ? 'text-4xl text-amber-300' : 'text-3xl text-[#fdf3e3]'
                          }`}
                        >
                          {pts}
                        </span>
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-200/90 self-end mb-0.5">
                          pts
                        </span>
                      </div>

                      <div className="mt-1 rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-100/90 inline-flex items-center gap-1">
                        <Mountain className="h-3 w-3 text-sky-200" />
                        <span>{statusStr && statusStr.includes('m') ? statusStr : '0m · 0 bells'}</span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {mg.stage === 'results' && !state.practiceMode && (
              <div className="shrink-0 rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-80 mt-1">
                <div className="text-[11px] font-extrabold text-amber-200">
                  Winner picks to Steal or Force a Swap in {resultsSecsLeft}s…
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
