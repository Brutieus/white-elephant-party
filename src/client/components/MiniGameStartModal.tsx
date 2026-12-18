import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Eye, Lock, Sparkles } from 'lucide-react';
import { MINI_GAMES } from '../../shared/catalog';
import type { ClientMessage, MiniGameId, RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { AutoFitText, SnowCapTop } from './MayhemWoodUI';
import { formatMiniGameMatchMode } from './MiniGameTvShell';
import { PlayerAvatar } from './PlayerAvatar';
import { PhoneGestureIcon, getMiniGameBriefing } from './PhoneGestureIcon';

interface MiniGameStartModalProps {
  state: RoomState;
  myPlayerId: string;
  gameId: MiniGameId;
  send: (msg: ClientMessage) => void;
  customRules?: Array<{
    icon: string;
    iconSrc?: string;
    extraIconSrc?: string;
    title: string;
    desc: string;
  }>;
  onBeforeReady?: () => void | Promise<void>;
  /** Renders a wide 16:9 two-column layout so landscape games fit 100% on phone screens with zero scrolling! */
  landscape?: boolean;
}

/**
 * Interactive 1-Tap Phone Warm-Up Pad for the 5 physical/tricky games:
 * - `santa-toss` (pull-back slingshot)
 * - `sleigh-slalom` (tilt-meter + iOS DeviceMotion unlock!)
 * - `shake-off` (live shake / bell tap test)
 * - `pass-defuse` (1-symbol keypad test)
 * - `elf-assembly` (black dud flick-off test)
 */
function PhoneWarmupPad({
  gameId,
  onUnlockSensors,
}: {
  gameId: MiniGameId;
  onUnlockSensors?: () => void | Promise<void>;
}) {
  const [done, setDone] = useState(false);
  const [pullPct, setPullPct] = useState(0);
  const [tiltVal, setTiltVal] = useState(0);
  const [shakeCount, setShakeCount] = useState(0);
  const [flicked, setFlicked] = useState(false);
  const pullStartYRef = useRef<number | null>(null);
  const flickStartXRef = useRef<number | null>(null);

  // Live tilt preview for Snowman Sled Run
  useEffect(() => {
    if (gameId !== 'sleigh-slalom' || typeof window === 'undefined') return;
    const onOrient = (e: DeviceOrientationEvent) => {
      const beta = e.beta ?? 0;
      const clamped = Math.max(-1, Math.min(1, beta / 28));
      setTiltVal(clamped);
      if (Math.abs(clamped) > 0.25) setDone(true);
    };
    window.addEventListener('deviceorientation', onOrient, true);
    return () => window.removeEventListener('deviceorientation', onOrient, true);
  }, [gameId]);

  // Live shake preview for The Shake Off
  useEffect(() => {
    if (gameId !== 'shake-off' || typeof window === 'undefined') return;
    let lastX = 0;
    const onMotion = (e: DeviceMotionEvent) => {
      const ax = e.accelerationIncludingGravity?.x ?? 0;
      if (Math.abs(ax - lastX) > 10) {
        setShakeCount((c) => {
          const next = c + 1;
          if (next >= 2) setDone(true);
          return next;
        });
      }
      lastX = ax;
    };
    window.addEventListener('devicemotion', onMotion, true);
    return () => window.removeEventListener('devicemotion', onMotion, true);
  }, [gameId]);

  if (gameId === 'santa-toss') {
    return (
      <div
        onPointerDown={(e) => {
          pullStartYRef.current = e.clientY;
          setPullPct(15);
        }}
        onPointerMove={(e) => {
          if (pullStartYRef.current === null) return;
          const dy = Math.max(0, e.clientY - pullStartYRef.current);
          setPullPct(Math.min(100, Math.round((dy / 52) * 100)));
        }}
        onPointerUp={() => {
          if (pullStartYRef.current !== null && pullPct >= 35) {
            sfx.jingleChime();
            setDone(true);
          }
          pullStartYRef.current = null;
          setPullPct(0);
        }}
        onPointerCancel={() => {
          pullStartYRef.current = null;
          setPullPct(0);
        }}
        className="rounded-2xl bg-black/40 border-2 border-dashed border-amber-300/70 p-2.5 text-center select-none touch-none cursor-grab active:cursor-grabbing"
      >
        <div className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
          <img src="/art/toss-slingshot.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
          <span>{done ? 'Slingshot Warmed Up!' : 'Warm-Up: Pull Down & Release!'}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-center gap-3">
          <motion.img
            src="/art/toss-gift-red.png"
            alt="Test Gift"
            animate={{ y: pullPct * 0.22 }}
            className="h-9 w-9 object-contain drop-shadow"
          />
          <div className="w-28 h-2.5 rounded-full bg-white/15 overflow-hidden border border-amber-200/40">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all"
              style={{ width: `${done ? 100 : pullPct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  if (gameId === 'sleigh-slalom') {
    return (
      <button
        type="button"
        onClick={() => {
          void onUnlockSensors?.();
          sfx.pop();
          setDone(true);
        }}
        className="w-full rounded-2xl bg-black/40 border-2 border-dashed border-amber-300/70 p-2 text-center select-none cursor-pointer"
      >
        <div className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
          <img src="/art/ui/phone-icons/phone-landscape-tilt.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
          <span>{done ? 'Tilt Sensor Unlocked!' : 'Tap to Unlock Tilt & Test Steer'}</span>
        </div>
        <div className="relative mt-1.5 h-4 w-full rounded-full bg-white/15 border border-amber-200/40 overflow-hidden">
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-6 rounded-full bg-amber-300 shadow transition-all"
            style={{ left: `${50 + tiltVal * 42}%` }}
          />
        </div>
      </button>
    );
  }

  if (gameId === 'shake-off') {
    return (
      <button
        type="button"
        onClick={() => {
          void onUnlockSensors?.();
          sfx.pop();
          setShakeCount((c) => c + 1);
          setDone(true);
        }}
        className="w-full rounded-2xl bg-black/40 border-2 border-dashed border-amber-300/70 p-2.5 text-center select-none active:scale-95 transition cursor-pointer"
      >
        <div className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
          <img src="/art/slalom-bell.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
          <span>{done ? `Bell Ready! (${shakeCount} rings)` : 'Warm-Up: Shake Phone or Tap Bell!'}</span>
        </div>
      </button>
    );
  }

  if (gameId === 'pass-defuse') {
    return (
      <div className="rounded-2xl bg-black/40 border-2 border-dashed border-amber-300/70 p-2 text-center space-y-1.5">
        <div className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
          <img src="/art/reindeer-head.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
          <span>{done ? 'Sprint Keypad Ready!' : 'Warm-Up: Tap the Glowing ▲ Button!'}</span>
        </div>
        <div className="flex items-center justify-center gap-2">
          {(['✕', '▲', '➔'] as const).map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => {
                if (sym === '▲') {
                  sfx.jingleChime();
                  setDone(true);
                } else {
                  sfx.pop();
                }
              }}
              className={`h-8 w-10 rounded-xl border-2 font-black text-sm transition active:scale-90 cursor-pointer ${
                sym === '▲'
                  ? done
                    ? 'bg-emerald-500 border-white text-white'
                    : 'bg-emerald-500/85 border-amber-200 text-white animate-pulse shadow-[0_0_14px_rgba(74,222,128,0.85)]'
                  : 'bg-white/15 border-white/30 text-amber-100'
              }`}
            >
              {sym}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (gameId === 'elf-assembly') {
    return (
      <div
        onPointerDown={(e) => {
          flickStartXRef.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (flickStartXRef.current !== null && Math.abs(e.clientX - flickStartXRef.current) > 28) {
            sfx.jingleChime();
            setFlicked(true);
            setDone(true);
          }
          flickStartXRef.current = null;
        }}
        onClick={() => {
          sfx.jingleChime();
          setFlicked(true);
          setDone(true);
        }}
        className="rounded-2xl bg-black/40 border-2 border-dashed border-amber-300/70 p-2.5 text-center select-none touch-none cursor-pointer overflow-hidden"
      >
        <div className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
          {!done && (
            <img src="/art/ui/game-kit/prop-bomb-3d.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
          )}
          <span>{done ? 'Nice Flick! Ready for the Belt!' : 'Warm-Up: Flick Black Dud Sideways →'}</span>
        </div>
        <motion.div
          animate={{ x: flicked ? 84 : 0, opacity: flicked ? 0.35 : 1 }}
          className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-slate-950 border border-rose-400 px-3 py-1 text-xs font-black text-white"
        >
          <img src="/art/ui/game-kit/prop-bomb-3d.png" alt="" className="h-4 w-4 object-contain shrink-0" />
          <span>Black Dud →</span>
        </motion.div>
      </div>
    );
  }

  return null;
}

/**
 * Unified 3D Snow-Capped Walnut Mini-Game Ready & 3-2-1 Countdown Modal (Post-Bonus-Card):
 * - ZERO Bonus Card lockout UI (Audit Bug #2 resolved!)
 * - Shows 3D Stylized `<PhoneGestureIcon />` + Pod Banner (`Main Event` vs `Side Pod +1 Peek` vs `All-Play Bounty`)
 * - Embeds 1-Tap Phone Warm-Up Pads for the 5 physical games (`santa-toss`, `sleigh-slalom`, `shake-off`, `pass-defuse`, `elf-assembly`)
 * - Enforces `firstPlayLockUntil` (`Watch TV Demo (4s)...` on first play in a party; 0s on repeats & Arcade)
 * - Uses accurate per-game `countdownHint` during 3-2-1 (Audit Bug #1 resolved!)
 */
export function MiniGameStartModal({
  state,
  myPlayerId,
  gameId,
  send,
  customRules,
  onBeforeReady,
  landscape = false,
}: MiniGameStartModalProps) {
  const mg = state.phase === 'minigame' ? state.miniGame : null;
  const prevStepRef = useRef<number>(-1);

  const meta = MINI_GAMES[gameId];
  const briefing = getMiniGameBriefing(gameId);

  const myPod = mg?.pods?.find((p) => p.participantIds.includes(myPlayerId)) || null;
  const participantIds = myPod ? myPod.participantIds : mg?.participantIds || [];
  const amReady = Boolean(mg?.readyPlayerIds?.includes(myPlayerId));
  const introStage = mg?.introStage || 'active';
  const countdownStep = mg?.introCountdownStep || 3;

  // Clock-skew-proof 4s First-Play Watch-TV-Demo Lock (0s in Arcade or repeat plays!)
  const [watchLockSecs, setWatchLockSecs] = useState(0);
  useEffect(() => {
    if (!mg || introStage !== 'ready' || state.practiceMode) {
      setWatchLockSecs(0);
      return;
    }
    const baseMs =
      mg.firstPlayLockMs && mg.firstPlayLockMs > 0
        ? mg.firstPlayLockMs
        : mg.firstPlayLockUntil
          ? Math.max(0, mg.firstPlayLockUntil - Date.now())
          : 0;
    if (baseMs <= 0) {
      setWatchLockSecs(0);
      return;
    }
    const startPerf = performance.now();
    setWatchLockSecs(Math.ceil(baseMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, baseMs - (performance.now() - startPerf));
      setWatchLockSecs(Math.ceil(rem / 1000));
      if (rem <= 0) clearInterval(id);
    }, 150);
    return () => clearInterval(id);
  }, [mg?.seed, introStage, state.practiceMode, mg?.firstPlayLockMs, mg?.firstPlayLockUntil]);

  const isWatchLocked = watchLockSecs > 0;

  // Play crisp ticks on 3, 2, 1 countdown steps
  useEffect(() => {
    if (introStage === 'countdown' && countdownStep !== prevStepRef.current) {
      prevStepRef.current = countdownStep;
      sfx.countdownTick(countdownStep === 1);
    }
  }, [introStage, countdownStep]);

  const handlePressReady = () => {
    if (isWatchLocked || amReady) return;
    // Call iOS DeviceMotion permission synchronously inside user tap gesture!
    void onBeforeReady?.();
    sfx.pop();
    send({ type: 'mg-ready' });
  };

  if (introStage === 'active') return null;

  const modeLabel = mg ? formatMiniGameMatchMode(mg, state.practiceMode) : 'Arcade Practice';
  // Crystal-clear Pod / Stakes Banner
  const podBanner = state.practiceMode
    ? {
        iconSrc: '/art/ui/game-kit/hand-pointer-3d.png',
        label: `${modeLabel} · ${meta.durationSec}s`,
        tone: 'amber' as const,
      }
    : myPod && !myPod.isMainEvent
      ? {
          iconSrc: '/art/ui/game-kit/badge-peek-glass-3d.png',
          label: `${myPod.label} — Win +1 Secret Gift Peek!`,
          tone: 'emerald' as const,
        }
      : mg?.playMode === 'bounty-all-play'
        ? {
            iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png',
            label: `${modeLabel} — Top Pack Wins Steal & Peeks!`,
            tone: 'gold' as const,
          }
        : {
            iconSrc: '/art/ui/game-kit/medal-gold-3d.png',
            label: `${modeLabel} — Steal Gift + 1 Peek!`,
            tone: 'gold' as const,
          };

  const podToneClass =
    podBanner.tone === 'emerald'
      ? 'bg-emerald-600/35 border-emerald-300/80 text-emerald-100'
      : 'bg-amber-500/25 border-amber-300/85 text-amber-100';

  const readyButton = (
    <button
      type="button"
      onClick={handlePressReady}
      disabled={isWatchLocked || amReady}
      className={`relative w-full rounded-2xl border-[2.5px] font-display font-black tracking-wide transition flex items-center justify-center gap-2 cursor-pointer ${
        landscape ? 'py-2.5 px-3 text-sm sm:text-base' : 'py-3.5 px-4 text-base sm:text-lg'
      } ${
        isWatchLocked
          ? 'bg-[#3b2618]/80 border-[#8c6442]/60 text-amber-200/80 cursor-not-allowed'
          : amReady
            ? 'bg-emerald-700/60 border-emerald-300/80 text-emerald-100 cursor-default'
            : 'bg-gradient-to-b from-[#23b549] via-[#158532] to-[#0b521d] border-[#fef08a] text-white shadow-[0_5px_0_#063310,0_12px_24px_rgba(0,0,0,0.6)] active:translate-y-0.5'
      }`}
    >
      {!isWatchLocked && !amReady && <SnowCapTop compact />}
      {isWatchLocked ? (
        <>
          <Eye className="h-4 w-4 text-amber-300 animate-pulse shrink-0" />
          <span className="truncate">Watch TV Demo ({watchLockSecs}s)…</span>
        </>
      ) : amReady ? (
        <>
          <Check className="h-4 w-4 text-emerald-200 shrink-0" />
          <span>Ready! Waiting for Others…</span>
        </>
      ) : (
        <>
          <Sparkles className="h-4 w-4 text-amber-200 shrink-0" />
          <span>I&apos;M READY!</span>
        </>
      )}
    </button>
  );

  // ==================== 16:9 LANDSCAPE LAYOUT (Reindeer Derby & Snowman Sled Run) ====================
  if (landscape) {
    return (
      <AnimatePresence>
        {introStage === 'ready' && (
          <motion.div
            key="mg-start-modal-landscape"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#120804]/82 backdrop-blur-md p-2.5 sm:p-4 overflow-hidden"
          >
            <div className="relative w-full max-w-2xl max-h-full rounded-[1.8rem] bg-gradient-to-b from-[#6e3d1c]/96 via-[#4a260f]/98 to-[#2c1406]/98 border-[3px] border-[#e6b164] px-4 py-3 sm:px-5 sm:py-4 shadow-[0_22px_55px_rgba(0,0,0,0.88)] grid grid-cols-12 gap-3 sm:gap-4 items-center overflow-hidden">
              <SnowCapTop compact />

              {/* LEFT 5 COLS: Pod Badge + Title + 3D Phone Icon + Ready Button */}
              <div className="col-span-5 flex flex-col justify-between gap-2 text-left">
                <div className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-black truncate ${podToneClass}`}>
                  <img src={podBanner.iconSrc} alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
                  <span className="truncate">{podBanner.label}</span>
                </div>

                <div className="flex items-center gap-2">
                  {meta.iconSrc ? (
                    <img
                      src={meta.iconSrc}
                      alt={meta.name}
                      className="h-10 w-10 rounded-xl object-cover border-2 border-amber-300 shadow shrink-0"
                    />
                  ) : (
                    <span className="text-3xl">{meta.emoji}</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <AutoFitText
                      maxPx={20}
                      minPx={10}
                      maxLines={1}
                      className="w-full font-display font-black text-white leading-tight"
                    >
                      {meta.name}
                    </AutoFitText>
                    <div className="text-[10px] font-black text-amber-300 uppercase tracking-wider">
                      {briefing.threeWordGoal}
                    </div>
                  </div>
                </div>

                {/* Pod Ready Chips */}
                <div className="flex flex-wrap items-center gap-1">
                  {participantIds.slice(0, 4).map((pid) => {
                    const p = state.players[pid];
                    if (!p) return null;
                    const rdy = Boolean(mg?.readyPlayerIds?.includes(pid));
                    return (
                      <div
                        key={pid}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                          rdy
                            ? 'bg-emerald-500/25 border-emerald-300 text-emerald-100'
                            : 'bg-black/30 border-white/20 text-amber-100/80'
                        }`}
                      >
                        <PlayerAvatar avatar={p.avatar} size="xs" />
                        <span className="truncate max-w-[78px]">{p.name}</span>
                        {rdy && <Check className="h-3 w-3 text-emerald-300" />}
                      </div>
                    );
                  })}
                </div>

                {readyButton}
              </div>

              {/* RIGHT 7 COLS: 3D Phone Gesture Icon + Compact Warm-Up / Rules */}
              <div className="col-span-7 flex flex-col gap-2">
                <div className="rounded-2xl bg-black/35 border border-amber-300/45 p-2 flex items-center justify-center">
                  <PhoneGestureIcon gameId={gameId} size="sm" showBadge />
                </div>

                {briefing.hasWarmupPad ? (
                  <PhoneWarmupPad gameId={gameId} onUnlockSensors={onBeforeReady} />
                ) : null}

                <div className="rounded-2xl bg-[#fbf3e4]/95 border-2 border-[#d4a56a] px-3 py-2 text-left space-y-1">
                  {(customRules ? customRules.slice(0, 2) : null) ? (
                    customRules!.slice(0, 2).map((r, i) => (
                      <p key={i} className="text-[11px] text-[#361a08] font-bold leading-snug">
                        <strong className="text-[#8a1c1c]">{r.title}:</strong> {r.desc}
                      </p>
                    ))
                  ) : (
                    briefing.shortRules.map((r, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs font-extrabold text-[#361a08]">
                        {r.iconSrc ? (
                          <img src={r.iconSrc} alt="" className="h-5 w-5 object-contain shrink-0" />
                        ) : (
                          <span>{r.emoji}</span>
                        )}
                        <span>{r.text}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {introStage === 'countdown' && (
          <motion.div
            key="mg-countdown-modal-landscape"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#061121]/58 backdrop-blur-[2px] gap-2"
          >
            <div className="rounded-full bg-[#2a1409]/92 border-2 border-amber-300 px-4 py-1 text-xs font-black uppercase tracking-wider text-amber-100 shadow-xl">
              {briefing.countdownHint}
            </div>
            <motion.div
              key={`cd-step-ls-${countdownStep}`}
              initial={{ scale: 1.45, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.75, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-b from-red-600 to-red-900 border-4 border-amber-300 shadow-[0_0_45px_rgba(251,191,36,0.7)]"
            >
              <span className="font-display text-6xl font-black text-white drop-shadow">
                {countdownStep}
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  // ==================== PORTRAIT LAYOUT ====================
  return (
    <AnimatePresence>
      {introStage === 'ready' && (
        <motion.div
          key="mg-start-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#120804]/84 backdrop-blur-md p-3.5 overflow-y-auto"
        >
          <div className="relative w-full max-w-sm rounded-[2rem] bg-gradient-to-b from-[#6e3d1c]/96 via-[#4a260f]/98 to-[#2c1406]/98 border-[3px] border-[#e6b164] p-4 pt-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.88)] space-y-3 my-auto">
            <SnowCapTop />

            {/* Pod Stakes Banner */}
            <div className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-black ${podToneClass}`}>
              <img src={podBanner.iconSrc} alt="" className="h-4 w-4 object-contain shrink-0" />
              <span>{podBanner.label}</span>
            </div>

            {/* Game Icon + Title + 3-Word Goal */}
            <div className="flex flex-col items-center gap-1">
              <h1 className="font-display text-2xl sm:text-3xl font-black text-white drop-shadow leading-tight">
                {meta.name}
              </h1>
              <div className="text-xs font-black uppercase tracking-widest text-[#fde047]">
                {briefing.threeWordGoal}
              </div>
            </div>

            {/* 3D Stylized Phone Orientation & Gesture Icon */}
            <div className="rounded-2xl bg-black/35 border border-amber-300/45 p-2.5 flex items-center justify-center">
              <PhoneGestureIcon gameId={gameId} size="md" showBadge />
            </div>

            {/* Optional 1-Tap Phone Warm-Up Pad for the 5 Physical Games */}
            {briefing.hasWarmupPad && (
              <PhoneWarmupPad gameId={gameId} onUnlockSensors={onBeforeReady} />
            )}

            {/* 2 Crisp Parchment Rule Chips */}
            <div className="rounded-2xl bg-[#fbf3e4]/95 border-2 border-[#d4a56a] p-2.5 text-left space-y-1.5">
              {briefing.shortRules.map((r, i) => (
                <div key={i} className="flex items-center gap-2.5 text-xs font-extrabold text-[#361a08]">
                  {r.iconSrc ? (
                    <img
                      src={r.iconSrc}
                      alt=""
                      className="h-7 w-7 rounded-lg object-contain bg-[#2a1409]/10 p-0.5 shrink-0"
                    />
                  ) : (
                    <span className="text-lg shrink-0">{r.emoji}</span>
                  )}
                  <span className="leading-snug">{r.text}</span>
                </div>
              ))}
            </div>

            {/* Pod Participants & Ready Badges */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {participantIds.slice(0, 6).map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                const rdy = Boolean(mg?.readyPlayerIds?.includes(pid));
                return (
                  <div
                    key={pid}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${
                      rdy
                        ? 'bg-emerald-500/25 border-emerald-300 text-emerald-100'
                        : 'bg-black/30 border-white/20 text-amber-100/80'
                    }`}
                  >
                    <PlayerAvatar avatar={p.avatar} size="xs" />
                    <span className="truncate max-w-[68px]">{p.name}</span>
                    {rdy ? (
                      <Check className="h-3 w-3 text-emerald-300" />
                    ) : (
                      <Lock className="h-2.5 w-2.5 opacity-45" />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Snow-Capped 3D Green Ready Button */}
            {readyButton}
          </div>
        </motion.div>
      )}

      {introStage === 'countdown' && (
        <motion.div
          key="mg-countdown-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#061121]/58 backdrop-blur-[2px] gap-2.5 px-4 text-center"
        >
          <div className="rounded-full bg-[#2a1409]/92 border-2 border-amber-300 px-4 py-1 text-xs font-black uppercase tracking-wider text-amber-100 shadow-xl">
            {briefing.countdownHint}
          </div>
          <motion.div
            key={`cd-step-${countdownStep}`}
            initial={{ scale: 1.45, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-b from-red-600 to-red-900 border-4 border-amber-300 shadow-[0_0_50px_rgba(251,191,36,0.7)]"
          >
            <span className="font-display text-7xl font-black text-white drop-shadow">
              {countdownStep}
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
