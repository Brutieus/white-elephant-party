import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Flag } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';
import {
  SADDLE_PALETTE,
  UI_FADEOUT_LEAD_SEC,
  createRaceWorldSim,
  formatOrdinal,
  loadReindeerRaceAssets,
  stepAndRenderReindeerRace,
  type RaceWorldSim,
} from '../lib/reindeerRaceRenderer';

interface ReindeerRaceHostOverlayProps {
  state: RoomState;
  managedByShell?: boolean;
}

const TV_CARD_SCALES = [1.0, 0.9, 0.82, 0.75];

export function ReindeerRaceHostOverlay({
  state,
  managedByShell = false,
}: ReindeerRaceHostOverlayProps) {
  const mg = state.miniGame;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<RaceWorldSim | null>(null);
  const [resultsRemMs, setResultsRemMs] = useState(10000);
  const [showWinnerBanner, setShowWinnerBanner] = useState(false);
  const showWinnerBannerRef = useRef(false);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const finishChimeRef = useRef(false);
  const fanfarePlayedRef = useRef(false);

  const progressRef = useRef<Record<string, number>>({});
  if (mg) {
    const map: Record<string, number> = {};
    for (const pid of mg.participantIds) {
      map[pid] = mg.reindeerRace?.progress?.[pid] ?? mg.scores[pid] ?? 0;
    }
    progressRef.current = map;
  }

  useEffect(() => {
    setResultsRemMs(10000);
    setShowWinnerBanner(false);
    showWinnerBannerRef.current = false;
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    finishChimeRef.current = false;
    fanfarePlayedRef.current = false;
    simRef.current = null;
  }, [mg?.seed]);

  useEffect(() => {
    if (!mg) return;
    if (!managedByShell && mg.introStage === 'countdown' && mg.introCountdownStep) {
      if (mg.introCountdownStep !== prevStepRef.current) {
        prevStepRef.current = mg.introCountdownStep;
        sfx.countdownTick(mg.introCountdownStep === 1);
      }
    }
    if (mg.stage === 'playing' && mg.introStage === 'active' && !goPlayedRef.current) {
      goPlayedRef.current = true;
      sfx.startingGateOpen();
    }
  }, [managedByShell, mg?.stage, mg?.introStage, mg?.introCountdownStep]);

  const targetPresses = mg?.reindeerRace?.targetPresses || 50;
  const isPlayingStage = Boolean(mg && mg.stage === 'playing' && mg.introStage === 'active');
  const isResults = Boolean(mg && mg.stage === 'results');
  const someoneHitFinish =
    Boolean(mg && Object.values(mg.finished || {}).some(Boolean)) ||
    Object.values(progressRef.current).some((c) => c >= targetPresses);
  const isFinishRunout = isPlayingStage && someoneHitFinish;

  useEffect(() => {
    if (isFinishRunout && !finishChimeRef.current) {
      finishChimeRef.current = true;
      sfx.jingleChime();
    }
  }, [isFinishRunout]);

  useEffect(() => {
    if (mg?.stage !== 'results') return;
    if (!managedByShell && !fanfarePlayedRef.current) {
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
  }, [managedByShell, mg?.stage, mg?.resultsDurationMs]);

  const participantKey = mg ? `${mg.seed}:${mg.participantIds.join(',')}` : '';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !mg || mg.gameId !== 'pass-defuse') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const assets = loadReindeerRaceAssets();
    const namesMap: Record<string, string> = {};
    mg.participantIds.forEach((pid) => {
      namesMap[pid] = state.players[pid]?.name || 'Racer';
    });

    if (!simRef.current || simRef.current.racers.length !== mg.participantIds.length) {
      simRef.current = createRaceWorldSim(mg.participantIds, namesMap, undefined, true);
    }

    let lastPerf = performance.now();
    let rafId = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const nowPerf = performance.now();
      const dtSec = Math.min(0.035, Math.max(0.008, (nowPerf - lastPerf) / 1000));
      lastPerf = nowPerf;

      const W = Math.max(480, Math.round(canvas.clientWidth || 960));
      const H = Math.max(270, Math.round(canvas.clientHeight || 540));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const { leaderCrossedFinishLine } = stepAndRenderReindeerRace({
        ctx,
        W,
        H,
        dpr,
        dtSec,
        sim: simRef.current!,
        assets,
        countsByPlayer: progressRef.current,
        targetPresses,
        isRaceActive: isPlayingStage,
        isFinishRunout,
        isResults,
        wideTvLayout: true,
        showAllNameTags: true,
      });

      if (leaderCrossedFinishLine && !showWinnerBannerRef.current) {
        showWinnerBannerRef.current = true;
        setShowWinnerBanner(true);
        fanfarePlayedRef.current = true;
        sfx.fanfare();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [participantKey, isPlayingStage, isFinishRunout, isResults, targetPresses]);

  if (!mg || mg.gameId !== 'pass-defuse') return null;

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;

  const standings = mg.participantIds
    .map((pid, laneIdx) => ({
      pid,
      laneIdx,
      saddleNumber: laneIdx + 1,
      pal: SADDLE_PALETTE[laneIdx % SADDLE_PALETTE.length],
      player: state.players[pid],
      count: mg.reindeerRace?.progress?.[pid] ?? mg.scores[pid] ?? 0,
      ready: Boolean(mg.readyPlayerIds?.includes(pid)),
    }))
    .sort((a, b) => {
      if (isResults && mg.winnerId) {
        if (a.pid === mg.winnerId) return -1;
        if (b.pid === mg.winnerId) return 1;
      }
      return b.count - a.count || a.laneIdx - b.laneIdx;
    });

  const leaderCount = standings[0]?.count || 0;
  const leaderPct = Math.min(100, (leaderCount / Math.max(1, targetPresses)) * 100);
  const showHud = !isFinishRunout && !isResults;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-3xl">
      {/* Live 60fps Frost Peaks Racetrack Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Active TV HUD (Fades Out Cleanly Over `UI_FADEOUT_LEAD_SEC` Before Slow-Mo Finish Crossing Begins!) */}
      <AnimatePresence>
        {showHud && (
          <motion.div
            key="tv-race-hud"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: UI_FADEOUT_LEAD_SEC, ease: 'easeOut' }}
            className="absolute inset-0 z-20"
          >
            {/* Top-Left Graduated Placement Cards (1st Biggest -> Last Smallest) */}
            <div className="absolute top-3 left-3.5 flex flex-col items-start gap-1.5">
              {standings.map((item, slotIdx) => {
                const rankNum = 1 + standings.filter((o) => o.count > item.count).length;
                const isFirst = rankNum === 1 && item.count > 0;
                const scale = TV_CARD_SCALES[Math.min(slotIdx, TV_CARD_SCALES.length - 1)];

                return (
                  <motion.div
                    key={item.pid}
                    layout
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    style={{ transformOrigin: 'top left', scale }}
                    className={`flex items-center gap-2.5 rounded-xl px-3.5 py-1.5 backdrop-blur-xs shadow-lg ${
                      isFirst
                        ? 'bg-gradient-to-r from-amber-500/55 via-[#332610]/92 to-slate-950/85 border-2 border-[#fde047] shadow-[0_0_16px_rgba(253,224,71,0.5)]'
                        : 'bg-slate-900/78 border border-white/25'
                    }`}
                  >
                    <span
                      className={`font-display text-base font-black min-w-[34px] ${
                        isFirst ? 'text-[#fde047]' : 'text-white'
                      }`}
                    >
                      {formatOrdinal(rankNum)}
                    </span>
                    {item.player && <PlayerAvatar avatar={item.player.avatar} size="xs" />}
                    <span
                      className="h-4 w-4 rounded-full text-[10px] font-black text-white flex items-center justify-center border border-white/60 shrink-0"
                      style={{ backgroundColor: item.pal.hex }}
                    >
                      {item.saddleNumber}
                    </span>
                    <span className="font-display text-sm font-extrabold text-white truncate max-w-[130px]">
                      {item.player?.name || 'Racer'}
                    </span>
                    {introStage === 'ready' && (
                      <span className="ml-auto pl-1.5 text-xs font-extrabold text-emerald-300">
                        {item.ready ? <Check className="h-3.5 w-3.5 inline" /> : '…'}
                      </span>
                    )}
                  </motion.div>
                );
              })}
            </div>

            {/* Top-Center Frost Peaks Marquee Broadcast Plaque */}
            <div className="absolute top-2.5 inset-x-0 flex justify-center">
              <div className="relative rounded-2xl bg-gradient-to-b from-[#633b1d] via-[#4d2c14] to-[#381f0d] border-[3px] border-[#8b552c] px-6 py-2 text-center shadow-[0_14px_32px_rgba(0,0,0,0.75)]">
                <div className="pointer-events-none absolute -top-2 left-4 right-4 h-3 rounded-full bg-gradient-to-b from-white to-[#cbd5e1]" />
                <div className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
                  Frost Peaks Racing League
                </div>
                <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
                  {introStage === 'ready'
                    ? 'Racers: Line Up & Tap START on Your Phones!'
                    : introStage === 'countdown'
                      ? `Starting Gate Opens in ${countdownStep}…`
                      : 'Race to the End of the Track First to Win!'}
                </div>
              </div>
            </div>

            {/* Bottom Track Progress Bar */}
            {isPlayingStage && (
              <div className="absolute bottom-3 inset-x-6 flex items-center">
                <div className="flex-1 rounded-2xl bg-slate-950/80 border-2 border-white/55 px-3.5 py-1.5 backdrop-blur-xs shadow-xl">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-200 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Flag className="h-3 w-3 text-emerald-300" /> Distance to Finish Line
                    </span>
                    <span>🏁</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] via-[#4ade80] to-[#fde047] transition-all duration-150"
                      style={{ width: `${leaderPct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3D CHRISTMAS "WINNER!" TOP BANNER AS 1ST DEER CROSSES THE FINISH LINE IN SLOW-MO! */}
      <AnimatePresence>
        {isFinishRunout && !isResults && showWinnerBanner && (
          <motion.div
            key="tv-cinematic-winner-banner"
            initial={{ opacity: 0, y: -44, scale: 0.72 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            className="pointer-events-none absolute top-2 inset-x-0 z-25 flex flex-col items-center"
          >
            <img
              src="/art/reindeer-winner-banner.png"
              alt="WINNER!"
              className="w-80 lg:w-[26rem] h-auto object-contain drop-shadow-[0_14px_32px_rgba(0,0,0,0.82)]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Center 3-2-1 Starting Gate Countdown Badge */}
      <AnimatePresence mode="wait">
        {!managedByShell && introStage === 'countdown' && (
          <motion.div
            key={`derby-tv-cd-${countdownStep}`}
            initial={{ scale: 1.45, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 z-20 flex items-center justify-center"
          >
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-red-600 to-red-900 border-4 border-amber-200 shadow-[0_0_50px_rgba(251,191,36,0.75)]">
              <span className="font-display text-6xl font-black text-white">{countdownStep}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* End-of-Race Placement Cards Podium (1st Biggest w/ 3D Wreath Over It; 2nd, 3rd, 4th Small Side-by-Side Underneath!) */}
      <AnimatePresence>
        {!managedByShell && isResults && standings.length > 0 && (
          <motion.div
            key="derby-tv-podium"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/48 backdrop-blur-[2px] p-5 gap-4"
          >
            {(() => {
              const first = standings[0];
              const runnersUp = standings.slice(1);
              const totalResultsMs = mg.resultsDurationMs || 10000;
              const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
              const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

              return (
                <>
                  {/* 1ST PLACE CARD (BIGGEST) WITH 3D WREATH OVER IT */}
                  <motion.div
                    initial={{ y: -16, scale: 0.9 }}
                    animate={{ y: 0, scale: 1 }}
                    className="relative pt-16 lg:pt-20"
                  >
                    <img
                      src="/art/reindeer-winner-wreath.png"
                      alt="1st Place Wreath"
                      className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-24 w-24 lg:h-28 lg:w-28 object-contain z-20 drop-shadow-[0_8px_18px_rgba(0,0,0,0.8)]"
                    />

                    <div className="relative z-10 flex items-center gap-4 rounded-3xl bg-gradient-to-r from-amber-500/60 via-[#31230d]/95 to-slate-950/92 border-[3px] border-[#fde047] px-8 py-4 pt-6 shadow-[0_18px_46px_rgba(0,0,0,0.82),0_0_32px_rgba(253,224,71,0.5)]">
                      <span className="font-display text-4xl lg:text-5xl font-black text-[#fde047] drop-shadow">
                        1st
                      </span>
                      {first.player && <PlayerAvatar avatar={first.player.avatar} size="lg" />}
                      <div className="text-left">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-5 w-5 rounded-full text-xs font-black text-white flex items-center justify-center border border-white/75 shrink-0"
                            style={{ backgroundColor: first.pal.hex }}
                          >
                            {first.saddleNumber}
                          </span>
                          <span className="font-display text-2xl lg:text-3xl font-extrabold text-white">
                            {first.player?.name || 'Winner'}
                          </span>
                        </div>
                        <div className="text-xs font-black uppercase tracking-widest text-amber-200 mt-0.5">
                          Frost Peaks Derby Winner
                        </div>
                      </div>
                    </div>
                  </motion.div>

                  {/* 2ND, 3RD & 4TH SMALL CARDS SIDE-BY-SIDE UNDERNEATH */}
                  {runnersUp.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      {runnersUp.map((item, rIdx) => {
                        const placeNum = rIdx + 2;
                        return (
                          <motion.div
                            key={item.pid}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.08 * (rIdx + 1) }}
                            className="flex items-center gap-2 rounded-2xl bg-slate-900/90 border border-white/25 px-4 py-2 shadow-xl"
                          >
                            <span className="font-display text-base font-black text-amber-200">
                              {formatOrdinal(placeNum)}
                            </span>
                            {item.player && <PlayerAvatar avatar={item.player.avatar} size="sm" />}
                            <span
                              className="h-4 w-4 rounded-full text-[10px] font-black text-white flex items-center justify-center border border-white/60 shrink-0"
                              style={{ backgroundColor: item.pal.hex }}
                            >
                              {item.saddleNumber}
                            </span>
                            <span className="font-display text-sm font-extrabold text-white truncate max-w-[110px]">
                              {item.player?.name || 'Racer'}
                            </span>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}

                  {!state.practiceMode && (
                    <div className="rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-72">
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
                </>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
