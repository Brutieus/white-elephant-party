import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { ClientMessage, MiniGameState, ReindeerSymbol, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';
import { PlayerAvatar } from '../../components/PlayerAvatar';
import {
  SADDLE_PALETTE,
  UI_FADEOUT_LEAD_SEC,
  createRaceWorldSim,
  formatOrdinal,
  loadReindeerRaceAssets,
  stepAndRenderReindeerRace,
  type RaceWorldSim,
} from '../../lib/reindeerRaceRenderer';

interface Props {
  state: RoomState;
  mg: MiniGameState | null;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

const DERBY_RULES = [
  {
    icon: '',
    iconSrc: '/art/icon-reindeer-race.jpg',
    title: 'Race to the Finish Line',
    desc: 'Line up at the starting gate! First reindeer to reach the end of the track and cross the finish line wins!',
  },
  {
    icon: '',
    iconSrc: '/art/reindeer-wood-sign.png',
    title: 'Watch the Top Wooden Signboard',
    desc: 'Read the glowing symbol at the top and tap the matching button on the bottom-right (X, O, △ + 4 Arrows)!',
  },
  {
    icon: '',
    iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png',
    title: 'Clean Taps & Smooth Overtakes',
    desc: 'Pull ahead in the sequence to pass rival deer! Hitting the wrong button causes a brief stumble!',
  },
];

const TOP_ROW_BUTTONS: ReindeerSymbol[] = ['x', 'circle', 'triangle'];
const BOTTOM_ROW_BUTTONS: ReindeerSymbol[] = ['left', 'down', 'up', 'right'];

/** Graduated card scale from 1st place (biggest) down to 4th place (smallest) */
const CARD_SCALES = [1.0, 0.9, 0.82, 0.75];

/**
 * Renders 3D HD beveled symbols:
 * - `variant="sign3d"`: Chunky 3D extruded glowing mint-emerald plaque symbol matching the Frost Peaks wooden signboard art!
 * - `variant="button"`: Crisp high-contrast 3D slate/emerald/crimson button glyph for the translucent light-grey keypad!
 */
export function ReindeerSymbolGlyph({
  symbol,
  className = 'h-7 w-7',
  variant = 'button',
  buttonFlash = 'idle',
}: {
  symbol: ReindeerSymbol;
  className?: string;
  variant?: 'sign3d' | 'button';
  buttonFlash?: 'idle' | 'good' | 'bad';
}) {
  const uid = useId();
  const faceGradId = `sym-face-${uid}`;
  const depthColor =
    variant === 'sign3d'
      ? '#065f46'
      : buttonFlash === 'good'
        ? '#064e3b'
        : buttonFlash === 'bad'
          ? '#7f1d1d'
          : 'rgba(255, 255, 255, 0.75)';

  const renderShape = (offsetY = 0, isDepth = false) => {
    const fill = isDepth ? depthColor : `url(#${faceGradId})`;
    const stroke = isDepth ? depthColor : `url(#${faceGradId})`;
    const rimStroke =
      !isDepth && variant === 'sign3d'
        ? '#d1fae5'
        : !isDepth && buttonFlash !== 'idle'
          ? '#ffffff'
          : !isDepth
            ? '#1e293b'
            : undefined;

    switch (symbol) {
      case 'up':
        return (
          <path
            transform={`translate(0 ${offsetY})`}
            d="M18 4.5 L31.5 19 H23.2 V31.5 H12.8 V19 H4.5 Z"
            fill={fill}
            stroke={rimStroke}
            strokeWidth={rimStroke ? 1.1 : 0}
            strokeLinejoin="round"
          />
        );
      case 'down':
        return (
          <path
            transform={`translate(0 ${offsetY})`}
            d="M18 31.5 L4.5 17 H12.8 V4.5 H23.2 V17 H31.5 Z"
            fill={fill}
            stroke={rimStroke}
            strokeWidth={rimStroke ? 1.1 : 0}
            strokeLinejoin="round"
          />
        );
      case 'left':
        return (
          <path
            transform={`translate(0 ${offsetY})`}
            d="M4.5 18 L19 4.5 V12.8 H31.5 V23.2 H19 V31.5 Z"
            fill={fill}
            stroke={rimStroke}
            strokeWidth={rimStroke ? 1.1 : 0}
            strokeLinejoin="round"
          />
        );
      case 'right':
        return (
          <path
            transform={`translate(0 ${offsetY})`}
            d="M31.5 18 L17 4.5 V12.8 H4.5 V23.2 H17 V31.5 Z"
            fill={fill}
            stroke={rimStroke}
            strokeWidth={rimStroke ? 1.1 : 0}
            strokeLinejoin="round"
          />
        );
      case 'x':
        return (
          <path
            transform={`translate(0 ${offsetY})`}
            d="M9 9 L27 27 M27 9 L9 27"
            fill="none"
            stroke={stroke}
            strokeWidth={isDepth ? 6.8 : 6.0}
            strokeLinecap="round"
          />
        );
      case 'circle':
        return (
          <circle
            cx="18"
            cy={18 + offsetY}
            r="10.6"
            fill="none"
            stroke={stroke}
            strokeWidth={isDepth ? 6.4 : 5.6}
          />
        );
      case 'triangle':
        return (
          <polygon
            transform={`translate(0 ${offsetY})`}
            points="18,6.2 30.2,28.2 5.8,28.2"
            fill="none"
            stroke={stroke}
            strokeWidth={isDepth ? 6.2 : 5.4}
            strokeLinejoin="round"
          />
        );
    }
  };

  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <defs>
        {variant === 'sign3d' ? (
          <linearGradient id={faceGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#d1fae5" />
            <stop offset="38%" stopColor="#6ee7b7" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        ) : buttonFlash === 'good' || buttonFlash === 'bad' ? (
          <linearGradient id={faceGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>
        ) : (
          <linearGradient id={faceGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="55%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
        )}
      </defs>
      {renderShape(variant === 'sign3d' ? 2.2 : 1.1, true)}
      {renderShape(0, false)}
    </svg>
  );
}

export function PassThePhoneDefuse({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<RaceWorldSim | null>(null);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingStage = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  const race = mg?.reindeerRace;
  const targetPresses = race?.targetPresses || 50;
  const sequence = race?.sequence || [];

  const [localCount, setLocalCount] = useState(0);
  const localCountRef = useRef(0);
  localCountRef.current = localCount;

  const [flashedGoodBtn, setFlashedGoodBtn] = useState<ReindeerSymbol | null>(null);
  const [stumbledBtn, setStumbledBtn] = useState<ReindeerSymbol | null>(null);
  const [isStumbled, setIsStumbled] = useState(false);
  const stumbleUntilPerfRef = useRef<number>(0);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);
  const [showWinnerBanner, setShowWinnerBanner] = useState(false);
  const showWinnerBannerRef = useRef(false);
  const finishChimePlayedRef = useRef(false);

  const [vp, setVp] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 844,
    h: typeof window !== 'undefined' ? window.innerHeight : 390,
  }));
  const [portraitLockDir, setPortraitLockDir] = useState<1 | -1>(1);
  const forceCssLandscape = !embedded && vp.w < vp.h;

  const liveProgressRef = useRef<Record<string, number>>({});
  const participantIds = isAnnounceLock
    ? state.announcement?.participantIds || []
    : mg?.participantIds || [];

  const mergedProgress: Record<string, number> = {};
  for (const pid of participantIds) {
    const serverVal = race?.progress?.[pid] ?? mg?.scores?.[pid] ?? 0;
    mergedProgress[pid] = pid === myPlayerId ? Math.max(serverVal, localCount) : serverVal;
  }
  liveProgressRef.current = mergedProgress;

  // Detect the exact moment 1st place hits their final button -> fade out UI first, then run slow-mo finish scene!
  const someoneHitFinish =
    Boolean(mg && Object.values(mg.finished || {}).some(Boolean)) ||
    Object.values(mergedProgress).some((c) => c >= targetPresses);
  const isFinishRunout = isPlayingStage && someoneHitFinish;
  const isRaceInteractive = isPlayingStage && !someoneHitFinish;

  useEffect(() => {
    setLocalCount(0);
    localCountRef.current = 0;
    setFlashedGoodBtn(null);
    setStumbledBtn(null);
    setIsStumbled(false);
    setShowWinnerBanner(false);
    showWinnerBannerRef.current = false;
    stumbleUntilPerfRef.current = 0;
    finishChimePlayedRef.current = false;
    simRef.current = null;
  }, [mg?.seed]);

  useEffect(() => {
    const srv = race?.progress?.[myPlayerId] || 0;
    if (srv > localCountRef.current) {
      setLocalCount(srv);
    }
  }, [race?.progress, myPlayerId]);

  useEffect(() => {
    if (isFinishRunout && !finishChimePlayedRef.current) {
      finishChimePlayedRef.current = true;
      sfx.jingleChime();
    }
  }, [isFinishRunout]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateVp = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    const onOrient = (e: DeviceOrientationEvent) => {
      const gamma = e.gamma ?? 0;
      if (window.innerWidth < window.innerHeight) {
        if (gamma > 22) setPortraitLockDir(-1);
        else if (gamma < -22) setPortraitLockDir(1);
      }
    };
    window.addEventListener('resize', updateVp);
    window.addEventListener('orientationchange', updateVp);
    window.addEventListener('deviceorientation', onOrient, true);
    return () => {
      window.removeEventListener('resize', updateVp);
      window.removeEventListener('orientationchange', updateVp);
      window.removeEventListener('deviceorientation', onOrient, true);
    };
  }, []);

  const requestLandscapeLock = useCallback(() => {
    try {
      const scrOrient = (screen as unknown as { orientation?: { lock?: (m: string) => Promise<void> } })
        .orientation;
      scrOrient?.lock?.('landscape').catch(() => {});
    } catch {
      // Handled seamlessly by CSS auto-landscape
    }
  }, []);

  useEffect(() => {
    if (isPlayingStage) {
      sfx.startingGateOpen();
    }
  }, [isPlayingStage]);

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

  const handlePressSymbol = useCallback(
    (pressed: ReindeerSymbol) => {
      if (!isRaceInteractive) return;
      const nowPerf = performance.now();
      if (nowPerf < stumbleUntilPerfRef.current) return;

      const curIdx = localCountRef.current;
      if (curIdx >= targetPresses) return;
      const expected = sequence[curIdx];
      if (!expected) return;

      if (pressed === expected) {
        const nextCount = curIdx + 1;
        localCountRef.current = nextCount;
        setLocalCount(nextCount);
        setFlashedGoodBtn(pressed);
        setTimeout(() => {
          setFlashedGoodBtn((cur) => (cur === pressed ? null : cur));
        }, 150);
        sfx.reindeerStepTap(nextCount);
        send({ type: 'mg-reindeer-press', count: nextCount });
      } else {
        stumbleUntilPerfRef.current = nowPerf + 450;
        setIsStumbled(true);
        setStumbledBtn(pressed);
        if (simRef.current) {
          const meRacer = simRef.current.racers.find((r) => r.playerId === myPlayerId);
          if (meRacer) meRacer.stumbleSec = 0.45;
        }
        sfx.reindeerWrongStumble();
        setTimeout(() => {
          setIsStumbled(false);
          setStumbledBtn(null);
        }, 450);
      }
    },
    [isRaceInteractive, myPlayerId, send, sequence, targetPresses]
  );

  useEffect(() => {
    if (!isRaceInteractive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') handlePressSymbol('left');
      else if (k === 'ArrowDown' || k === 's' || k === 'S') handlePressSymbol('down');
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') handlePressSymbol('up');
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') handlePressSymbol('right');
      else if (k === 'x' || k === 'X' || k === '1') handlePressSymbol('x');
      else if (k === 'o' || k === 'O' || k === 'c' || k === 'C' || k === '2')
        handlePressSymbol('circle');
      else if (k === 't' || k === 'T' || k === 'v' || k === 'V' || k === '3')
        handlePressSymbol('triangle');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRaceInteractive, handlePressSymbol]);

  // 60fps Canvas Loop
  const raceKey = `${mg?.seed || 0}:${participantIds.join(',')}`;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || participantIds.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const assets = loadReindeerRaceAssets();
    const namesMap: Record<string, string> = {};
    participantIds.forEach((pid) => {
      namesMap[pid] = state.players[pid]?.name || 'Racer';
    });

    if (!simRef.current || simRef.current.racers.length !== participantIds.length) {
      simRef.current = createRaceWorldSim(participantIds, namesMap, myPlayerId, false);
    }

    let lastPerf = performance.now();
    let rafId = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const nowPerf = performance.now();
      const dtSec = Math.min(0.035, Math.max(0.008, (nowPerf - lastPerf) / 1000));
      lastPerf = nowPerf;

      const W = Math.max(360, Math.round(canvas.clientWidth || 800));
      const H = Math.max(210, Math.round(canvas.clientHeight || 450));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const { myPlayerOvertook, leaderCrossedFinishLine } = stepAndRenderReindeerRace({
        ctx,
        W,
        H,
        dpr,
        dtSec,
        sim: simRef.current!,
        assets,
        countsByPlayer: liveProgressRef.current,
        targetPresses,
        isRaceActive: isPlayingStage,
        isFinishRunout,
        isResults,
        wideTvLayout: false,
        showAllNameTags: false,
      });

      if (myPlayerOvertook) {
        sfx.reindeerOvertake();
      }
      if (leaderCrossedFinishLine && !showWinnerBannerRef.current) {
        showWinnerBannerRef.current = true;
        setShowWinnerBanner(true);
        sfx.fanfare();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [raceKey, isPlayingStage, isFinishRunout, isResults, myPlayerId, targetPresses, forceCssLandscape]);

  const sortedStandings = [...participantIds]
    .map((pid, laneIdx) => ({
      pid,
      laneIdx,
      saddleNumber: laneIdx + 1,
      pal: SADDLE_PALETTE[laneIdx % SADDLE_PALETTE.length],
      player: state.players[pid],
      count: mergedProgress[pid] || 0,
    }))
    .sort((a, b) => {
      if (isResults && mg?.winnerId) {
        if (a.pid === mg.winnerId) return -1;
        if (b.pid === mg.winnerId) return 1;
      }
      return b.count - a.count || a.laneIdx - b.laneIdx;
    });

  const currentTargetSymbol: ReindeerSymbol =
    sequence[Math.min(localCount, Math.max(0, sequence.length - 1))] ?? 'up';
  const progressPct = Math.min(100, (localCount / Math.max(1, targetPresses)) * 100);

  // Larger, light-grey, slightly see-through player keypad buttons!
  const renderKeypadButton = (sym: ReindeerSymbol) => {
    const isGoodFlash = flashedGoodBtn === sym;
    const isBadFlash = stumbledBtn === sym;
    const flashState: 'idle' | 'good' | 'bad' = isGoodFlash
      ? 'good'
      : isBadFlash
        ? 'bad'
        : 'idle';

    return (
      <button
        key={sym}
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          handlePressSymbol(sym);
        }}
        className={`relative h-[3.25rem] w-[3.85rem] sm:h-[3.75rem] sm:w-[4.5rem] rounded-2xl border-2 flex items-center justify-center transition-transform duration-75 active:scale-92 select-none touch-none ${
          isGoodFlash
            ? 'bg-gradient-to-b from-[#34d399]/92 to-[#059669]/92 border-[#a7f3d0] shadow-[0_0_22px_rgba(74,222,128,0.9),inset_0_2px_0_rgba(255,255,255,0.5)] scale-105'
            : isBadFlash
              ? 'bg-gradient-to-b from-[#ef4444]/92 to-[#991b1b]/92 border-[#fecaca] shadow-[0_0_20px_rgba(239,68,68,0.85)]'
              : 'bg-gradient-to-b from-[#f1f5f9]/82 via-[#e2e8f0]/78 to-[#cbd5e1]/74 backdrop-blur-[2px] border-white/85 shadow-[0_4px_0_rgba(100,116,139,0.72),0_8px_18px_rgba(15,23,42,0.34),inset_0_1.5px_0_rgba(255,255,255,0.9)]'
        }`}
      >
        <ReindeerSymbolGlyph
          symbol={sym}
          className="h-7 w-7 sm:h-8 sm:w-8"
          variant="button"
          buttonFlash={flashState}
        />
      </button>
    );
  };

  // Smoothly fade out ALL racing HUD & keypad over `UI_FADEOUT_LEAD_SEC` before the slow-mo Finish Arch crossing begins!
  const showActiveRaceUi = !isFinishRunout && !isResults;

  const innerLandscapeContent = (
    <div
      className={`relative w-full h-full overflow-hidden select-none touch-none ${saboteurClass}`}
      style={{
        backgroundImage: 'url(/art/reindeer-track-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* 1. 60FPS 3D FROST PEAKS RACETRACK, 3D ARCHWAYS, 3D DECORATED FENCE & REINDEER CANVAS */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full z-10 pointer-events-none" />

      {/* 2. ACTIVE RACE UI (Fades Out First When 1st Place Finishes, Before Slow-Mo Finish Scene!) */}
      <AnimatePresence>
        {showActiveRaceUi && (
          <motion.div
            key="active-race-hud"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: UI_FADEOUT_LEAD_SEC, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-0 z-20"
          >
            {/* TOP-LEFT GRADUATED PLACEMENT CARDS (1st Biggest -> 2nd -> 3rd -> 4th Smallest) */}
            <div className="absolute top-2 left-2.5 flex flex-col items-start gap-1">
              {sortedStandings.map((item, slotIdx) => {
                const rankNum = 1 + sortedStandings.filter((o) => o.count > item.count).length;
                const isFirst = rankNum === 1 && item.count > 0;
                const isMe = item.pid === myPlayerId;
                const scale = CARD_SCALES[Math.min(slotIdx, CARD_SCALES.length - 1)];

                return (
                  <motion.div
                    key={item.pid}
                    layout
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    style={{ transformOrigin: 'top left', scale }}
                    className={`flex items-center gap-2 rounded-xl px-2.5 py-1 backdrop-blur-xs shadow-lg ${
                      isFirst
                        ? 'bg-gradient-to-r from-amber-500/55 via-[#332610]/92 to-slate-950/85 border-2 border-[#fde047] shadow-[0_0_14px_rgba(253,224,71,0.5)]'
                        : 'bg-slate-900/78 border border-white/25'
                    }`}
                  >
                    <span
                      className={`font-display text-xs sm:text-sm font-black min-w-[28px] ${
                        isFirst ? 'text-[#fde047]' : 'text-white/95'
                      }`}
                    >
                      {formatOrdinal(rankNum)}
                    </span>
                    {item.player && <PlayerAvatar avatar={item.player.avatar} size="xs" />}
                    <span
                      className="h-4 w-4 rounded-full text-[9px] font-black text-white flex items-center justify-center shrink-0 border border-white/60"
                      style={{ backgroundColor: item.pal.hex }}
                    >
                      {item.saddleNumber}
                    </span>
                    <span className="text-[11px] sm:text-xs font-extrabold text-white truncate max-w-[78px] sm:max-w-[96px] pr-0.5">
                      {isMe ? 'You' : item.player?.name || 'Racer'}
                    </span>
                  </motion.div>
                );
              })}
            </div>

            {/* TOP-CENTER 3D HD HANGING WOODEN MARQUEE SIGNBOARD + 3D EXTRUDED GLOWING SYMBOL */}
            {isRaceInteractive && (
              <div className="absolute top-0 inset-x-0 flex justify-center">
                <motion.div
                  animate={
                    isStumbled
                      ? { x: [-7, 7, -5, 5, 0] }
                      : flashedGoodBtn
                        ? { scale: [1, 1.06, 1] }
                        : { scale: 1, x: 0 }
                  }
                  transition={{ duration: 0.18 }}
                  className="relative w-44 sm:w-56 select-none"
                  style={{
                    filter: isStumbled
                      ? 'drop-shadow(0 10px 22px rgba(239,68,68,0.65)) hue-rotate(-24deg) saturate(1.35)'
                      : 'drop-shadow(0 12px 24px rgba(0,0,0,0.68))',
                  }}
                >
                  <img
                    src="/art/reindeer-wood-sign.png"
                    alt="Target Symbol Signboard"
                    className="w-full h-auto block pointer-events-none"
                  />

                  {/* Centered over the lower beveled walnut face (below the top hanging straps) */}
                  <div
                    className="absolute inset-x-0 top-[29%] bottom-[8%] flex items-center justify-center"
                    style={{
                      filter:
                        'drop-shadow(0 0 10px rgba(74, 222, 128, 0.9)) drop-shadow(0 0 22px rgba(16, 185, 129, 0.55))',
                    }}
                  >
                    <ReindeerSymbolGlyph
                      symbol={currentTargetSymbol}
                      className="h-10 w-10 sm:h-12 sm:w-12"
                      variant="sign3d"
                    />
                  </div>
                </motion.div>
              </div>
            )}

            {/* BOTTOM-LEFT ICE-BLUE TRACK PROGRESS BAR */}
            {isRaceInteractive && (
              <div className="absolute bottom-2.5 left-3 w-[34%] max-w-[225px]">
                <div className="relative pt-4">
                  <div
                    className="absolute -top-1 -translate-x-1/2 transition-all duration-100 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
                    style={{ left: `${Math.max(5, Math.min(95, progressPct))}%` }}
                  >
                    <img
                      src="/art/reindeer-head.png"
                      alt="Reindeer"
                      className="h-5 w-5 object-contain -scale-x-100"
                    />
                  </div>

                  <div className="relative h-3 w-full rounded-full bg-slate-950/80 border border-white/65 overflow-hidden shadow-lg">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] via-[#7dd3fc] to-[#e0f2fe] transition-all duration-100 shadow-[0_0_12px_rgba(56,189,248,0.85)]"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <img
                    src="/art/ui/game-kit/trophy-superlative-3d.png"
                    alt="Finish"
                    className="absolute -right-2.5 top-1.5 h-4 w-4 object-contain drop-shadow"
                  />
                </div>

                <div className="mt-0.5 flex items-center justify-between text-[10px] font-black italic tracking-wider text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                  <span>FINISH LINE</span>
                  {isStumbled && (
                    <span className="text-rose-300 not-italic animate-pulse">STUMBLED!</span>
                  )}
                </div>
              </div>
            )}

            {/* BOTTOM-RIGHT LARGER, LIGHT-GREY SLIGHTLY SEE-THROUGH 7-BUTTON KEYPAD */}
            {isRaceInteractive && (
              <div className="pointer-events-auto absolute bottom-2 right-2.5 flex flex-col items-center gap-1.5">
                <div className="flex items-center justify-center gap-2">
                  {TOP_ROW_BUTTONS.map(renderKeypadButton)}
                </div>
                <div className="flex items-center justify-center gap-2">
                  {BOTTOM_ROW_BUTTONS.map(renderKeypadButton)}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2B. 3D CHRISTMAS "WINNER!" TOP BANNER AS 1ST DEER CROSSES THE FINISH LINE IN SLOW-MO! */}
      <AnimatePresence>
        {isFinishRunout && !isResults && showWinnerBanner && (
          <motion.div
            key="cinematic-winner-banner"
            initial={{ opacity: 0, y: -36, scale: 0.72 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            className="pointer-events-none absolute top-1.5 inset-x-0 z-25 flex flex-col items-center"
          >
            <img
              src="/art/reindeer-winner-banner.png"
              alt="WINNER!"
              className="w-60 sm:w-76 h-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.78)]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. END-OF-RACE PLACEMENT CARDS PODIUM (1st Place Biggest w/ 3D Wreath Over It; 2nd, 3rd, 4th Small Side-by-Side Underneath!) */}
      <AnimatePresence>
        {isResults && mg && sortedStandings.length > 0 && (
          <motion.div
            key="reindeer-podium-cards"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center p-3 bg-slate-950/45 backdrop-blur-[2px] gap-3"
          >
            {(() => {
              const first = sortedStandings[0];
              const runnersUp = sortedStandings.slice(1);
              return (
                <>
                  <motion.div
                    initial={{ y: -14, scale: 0.9 }}
                    animate={{ y: 0, scale: 1 }}
                    className="relative pt-11 sm:pt-14"
                  >
                    {/* 3D Holiday Winner Wreath Perched Over 1st Place Card */}
                    <img
                      src="/art/reindeer-winner-wreath.png"
                      alt="1st Place Wreath"
                      className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-16 w-16 sm:h-20 sm:w-20 object-contain z-20 drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]"
                    />

                    <div className="relative z-10 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-500/60 via-[#31230d]/95 to-slate-950/92 border-[2.5px] border-[#fde047] px-5 py-3 pt-4 shadow-[0_14px_38px_rgba(0,0,0,0.78),0_0_26px_rgba(253,224,71,0.45)]">
                      <span className="font-display text-2xl sm:text-3xl font-black text-[#fde047] drop-shadow">
                        1st
                      </span>
                      {first.player && <PlayerAvatar avatar={first.player.avatar} size="md" />}
                      <div className="text-left">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-4 w-4 rounded-full text-[10px] font-black text-white flex items-center justify-center border border-white/70 shrink-0"
                            style={{ backgroundColor: first.pal.hex }}
                          >
                            {first.saddleNumber}
                          </span>
                          <span className="font-display text-lg sm:text-xl font-extrabold text-white">
                            {first.pid === myPlayerId ? 'You!' : first.player?.name || 'Winner'}
                          </span>
                        </div>
                        <div className="text-[10px] font-black uppercase tracking-widest text-amber-200">
                          Derby Champion
                        </div>
                      </div>
                    </div>
                  </motion.div>

                  {/* 2ND, 3RD & 4TH SMALL PLACEMENT CARDS SIDE-BY-SIDE UNDERNEATH */}
                  {runnersUp.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {runnersUp.map((item, rIdx) => {
                        const placeNum = rIdx + 2;
                        return (
                          <motion.div
                            key={item.pid}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.08 * (rIdx + 1) }}
                            className="flex items-center gap-1.5 rounded-xl bg-slate-900/88 border border-white/25 px-3 py-1.5 shadow-lg"
                          >
                            <span className="font-display text-xs sm:text-sm font-black text-amber-200">
                              {formatOrdinal(placeNum)}
                            </span>
                            {item.player && <PlayerAvatar avatar={item.player.avatar} size="xs" />}
                            <span
                              className="h-3.5 w-3.5 rounded-full text-[9px] font-black text-white flex items-center justify-center border border-white/55 shrink-0"
                              style={{ backgroundColor: item.pal.hex }}
                            >
                              {item.saddleNumber}
                            </span>
                            <span className="text-xs font-extrabold text-white truncate max-w-[82px]">
                              {item.pid === myPlayerId ? 'You' : item.player?.name || 'Racer'}
                            </span>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}

                  {!state.practiceMode && resultsSecsLeft > 0 && (
                    <div className="text-[10px] font-extrabold text-amber-100/90 drop-shadow">
                      {mg.winnerId === myPlayerId
                        ? `Choose to Steal or Force a Trade in ${resultsSecsLeft}s…`
                        : `Reward screen in ${resultsSecsLeft}s…`}
                    </div>
                  )}
                </>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. 16:9 LANDSCAPE START MODAL */}
      <MiniGameStartModal
        state={state}
        myPlayerId={myPlayerId}
        gameId="pass-defuse"
        send={send}
        customRules={DERBY_RULES}
        onBeforeReady={requestLandscapeLock}
        landscape
      />
    </div>
  );

  if (embedded) {
    return (
      <div className="relative w-full h-full rounded-3xl overflow-hidden border-2 border-amber-300/40 shadow-2xl">
        {innerLandscapeContent}
      </div>
    );
  }

  if (forceCssLandscape) {
    return (
      <div className="fixed inset-0 z-50 overflow-hidden bg-[#091526] flex items-center justify-center touch-none select-none">
        <div
          style={{
            width: `${vp.h}px`,
            height: `${vp.w}px`,
            transform: portraitLockDir === 1 ? 'rotate(90deg)' : 'rotate(-90deg)',
            transformOrigin: 'center center',
          }}
          className="relative shrink-0 overflow-hidden"
        >
          {innerLandscapeContent}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-[#091526] touch-none select-none">
      {innerLandscapeContent}
    </div>
  );
}
