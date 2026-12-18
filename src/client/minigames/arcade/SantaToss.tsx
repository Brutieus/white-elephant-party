import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Flame, Trophy } from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';

interface Props {
  state: RoomState;
  mg: MiniGameState | null; // null during 7s 'game-announce' Bonus Card window!
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

interface NativeChimneySpec {
  id: number;
  /** Normalized X (0..1) of the dark rectangular flue opening center on present-toss-bg.jpg (768x1376) */
  nx: number;
  /** Normalized Y (0..1) of the dark rectangular flue opening center on present-toss-bg.jpg (768x1376) */
  ny: number;
  /** Normalized width of the chimney snow rim */
  rimW: number;
  /** Normalized height of the chimney opening ellipse */
  rimH: number;
  /** Normalized front lip + brick shaft crop on present-toss-bg.jpg so sinking gifts drop INSIDE behind the front rim! */
  frontPatch: { x: number; y: number; w: number; h: number };
  /** Target gift perspective scale when reaching this chimney's depth */
  giftScale: number;
}

// Pixel-exact coordinates of all 5 native attached brick chimneys on present-toss-bg.jpg (768x1376)
const NATIVE_CHIMNEYS: NativeChimneySpec[] = [
  // 0: Near-Left Cottage
  {
    id: 0,
    nx: 0.155,
    ny: 0.409,
    rimW: 0.152,
    rimH: 0.042,
    frontPatch: { x: 0.072, y: 0.412, w: 0.172, h: 0.095 },
    giftScale: 0.43,
  },
  // 1: Far-Left Cottage
  {
    id: 1,
    nx: 0.148,
    ny: 0.276,
    rimW: 0.098,
    rimH: 0.028,
    frontPatch: { x: 0.094, y: 0.279, w: 0.112, h: 0.065 },
    giftScale: 0.3,
  },
  // 2: Center Cottage
  {
    id: 2,
    nx: 0.448,
    ny: 0.343,
    rimW: 0.118,
    rimH: 0.034,
    frontPatch: { x: 0.382, y: 0.346, w: 0.132, h: 0.075 },
    giftScale: 0.35,
  },
  // 3: Far-Right Cottage
  {
    id: 3,
    nx: 0.88,
    ny: 0.287,
    rimW: 0.098,
    rimH: 0.028,
    frontPatch: { x: 0.825, y: 0.29, w: 0.112, h: 0.065 },
    giftScale: 0.3,
  },
  // 4: Near-Right Cottage
  {
    id: 4,
    nx: 0.855,
    ny: 0.445,
    rimW: 0.168,
    rimH: 0.046,
    frontPatch: { x: 0.762, y: 0.449, w: 0.186, h: 0.106 },
    giftScale: 0.45,
  },
];

const GIFT_SPRITE_SRCS = [
  '/art/gifts/gift-box-1.png',
  '/art/gifts/gift-box-2.png',
  '/art/gifts/gift-box-3.png',
  '/art/gifts/gift-box-4.png',
  '/art/gifts/gift-box-5.png',
  '/art/gifts/gift-box-6.png',
  '/art/gifts/gift-box-7.png',
  '/art/gifts/gift-box-8.png',
];

const TOSS_RULES = [
  {
    icon: '',
    iconSrc: '/art/toss-slingshot.png',
    title: 'Pull Back the Slingshot',
    desc: 'Pull back the slingshot beside Santa’s sleigh! Line up the white dotted arc, then judge how far back to pull for each chimney!',
  },
  {
    icon: '',
    iconSrc: '/art/toss-gift-red.png',
    extraIconSrc: '/art/toss-gift-gold.png',
    title: 'Streak Bonus (+1 → +2 → +3)',
    desc: '1st make = +1 pt · 2–4 streak = +2 pts · 5+ Santa-Red Streak = +3 pts per present!',
  },
  {
    icon: '',
    iconSrc: '/art/icon-present-toss.jpg',
    title: 'Moving Green Halo',
    desc: 'Every time you sink a present down a chimney, the green halo jumps to another house!',
  },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function SantaToss({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sendRef = useRef(send);
  sendRef.current = send;

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [secsLeft, setSecsLeft] = useState(30);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  useEffect(() => {
    setScore(0);
    setStreak(0);
    setSecsLeft(30);
  }, [mg?.seed]);

  // Clock-skew-proof 30s countdown
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
    const totalMs = mg?.gameDurationMs || 30000;
    const startedPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setSecsLeft(Math.ceil(rem / 1000));
    }, 100);
    return () => clearInterval(id);
  }, [isPlayingActive, mg?.gameDurationMs]);

  // 10s results countdown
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

  // ==================== SLINGSHOT + 3D PAPER-TOSS PERSPECTIVE FLIGHT ENGINE ====================
  useEffect(() => {
    if (!isPlayingActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const W = Math.max(240, Math.round(rect.width || window.innerWidth));
    const H = Math.max(380, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    const bgImg = new Image();
    bgImg.src = '/art/present-toss-bg.jpg';

    const slingshotImg = new Image();
    slingshotImg.src = '/art/toss-slingshot.png';

    const giftImgs = GIFT_SPRITE_SRCS.map((src) => {
      const im = new Image();
      im.src = src;
      return im;
    });

    // Fit 768x1376 (9:16) scene cleanly so Santa's sleigh, the slingshot & all 5 houses stay 100% visible!
    const bgAspect = 768 / 1376;
    let drawW: number;
    let drawH: number;
    let drawX: number;
    let drawY: number;
    if (W / H <= bgAspect) {
      drawW = W;
      drawH = W / bgAspect;
      drawX = 0;
      drawY = (H - drawH) * 0.5;
    } else {
      drawH = H;
      drawW = H * bgAspect;
      drawX = (W - drawW) / 2;
      drawY = 0;
    }

    // Screen-space positions of all 5 native attached brick chimneys!
    const chimneys = NATIVE_CHIMNEYS.map((c) => ({
      ...c,
      cx: drawX + c.nx * drawW,
      cy: drawY + c.ny * drawH,
      rimPxW: c.rimW * drawW,
      rimPxH: c.rimH * drawH,
    }));

    // 3D North Pole Y-Slingshot planted on the snowy hill right beside Santa's sleigh!
    const slingH = drawH * 0.215;
    const slingW = slingH * (240 / 420);
    const slingCenterX = drawX + 0.635 * drawW;
    const slingBaseY = drawY + 0.858 * drawH;
    const slingLeft = slingCenterX - slingW / 2;
    const slingTop = slingBaseY - slingH;

    // Exact brass fork-cap anchor coordinates on toss-slingshot.png (240x420)
    const leftCapX = slingLeft + slingW * 0.165;
    const leftCapY = slingTop + slingH * 0.125;
    const rightCapX = slingLeft + slingW * 0.835;
    const rightCapY = slingTop + slingH * 0.125;

    // Resting pouch & launch origin right between the two Y-fork prongs (nx=0.635, ny=0.678 -> >32% pull room below!)
    const launchX = (leftCapX + rightCapX) * 0.5;
    const launchY = (leftCapY + rightCapY) * 0.5 + slingH * 0.045;
    const baseGiftSize = drawW * 0.182;
    const maxPullPx = drawH * 0.172; // Comfortable thumb pull distance that stays well inside all phone edges!
    const minFirePullPx = Math.max(14, drawH * 0.022);

    // Deterministic target chimney sequence per match seed so rivals get the exact same targets!
    const rng = mulberry32((mg?.seed || 77777) ^ 0x27d4eb2d);
    const pickNextChimney = (prevIdx: number): number => {
      const candidates = [0, 1, 2, 3, 4].filter((i) => i !== prevIdx);
      return candidates[Math.floor(rng() * candidates.length)];
    };

    let targetChimneyIdx = Math.floor(rng() * 5);
    let nextGiftIdx = 0;
    let currentScore = 0;
    let currentStreak = 0;
    let localFinished = false;
    let shotSeq = 0;

    const totalDurationMs = mg?.gameDurationMs || 30000;
    const matchStartPerf = performance.now();

    const reportScoreNow = (markFinished = false, shotTag = '') => {
      const base =
        currentStreak >= 2
          ? `${currentScore} pts (${currentStreak}x)`
          : `${currentScore} pts`;
      sendRef.current({
        type: 'mg-score',
        score: currentScore,
        finished: markFinished,
        statusText: shotTag ? `${base} ${shotTag}` : base,
      });
    };

    /**
     * Exact same 3D Perspective + Parabolic Gravity Flight Model:
     * Given a pull-back vector `(pullDx, pullDy)` from `(launchX, launchY)`:
     * - Launch direction is strictly opposite the pull `(-pullDx, -pullDy)`.
     * - Pull fraction `pull01` (`0..1`) controls how far into the 3D village `(landX, landY)` travels:
     *   ~31% pull reaches Near-Right, ~52–59% reaches Center & Near-Left, ~67–84% reaches Far-Right & Far-Left!
     */
    const computeShotParams = (pullDx: number, pullDy: number) => {
      const rawDist = Math.hypot(pullDx, pullDy);
      if (rawDist < minFirePullPx) return null;

      const clampedDist = Math.min(maxPullPx, rawDist);
      // Launch ray is opposite the pull-back vector
      let ux = -pullDx / rawDist;
      let uy = -pullDy / rawDist;

      // Require pulling downward (shooting upward toward the village rooftops!)
      if (uy > -0.18) {
        return null;
      }
      // Normalize just in case
      const uLen = Math.hypot(ux, uy) || 1;
      ux /= uLen;
      uy /= uLen;

      const pull01 = Math.max(0.06, Math.min(1, (clampedDist - minFirePullPx * 0.5) / (maxPullPx - minFirePullPx * 0.5)));

      // Calibrated directly against all 5 chimney distances from (0.635*drawW, 0.678*drawH):
      // Near-Right=0.262, Center=0.349, Near-Left=0.378, Far-Right=0.412, Far-Left=0.484 * drawH
      const landingDist = drawH * (0.13 + pull01 * 0.425);
      const landX = launchX + ux * landingDist;
      const landY = launchY + uy * landingDist;

      const landNy = (landY - drawY) / Math.max(1, drawH);
      const endScale = Math.max(0.28, Math.min(0.58, 0.31 + (landNy - 0.26) * 0.78));
      const arcPeak = drawH * (0.11 + pull01 * 0.068);
      const durationSec = 0.64 + pull01 * 0.24;

      return {
        clampedPullX: launchX + (pullDx / rawDist) * clampedDist,
        clampedPullY: launchY + (pullDy / rawDist) * clampedDist,
        pull01,
        ux,
        landX,
        landY,
        endScale,
        arcPeak,
        durationSec,
      };
    };

    const sampleFlightPoint = (
      startX: number,
      startY: number,
      landX: number,
      landY: number,
      arcPeak: number,
      endScale: number,
      u: number
    ) => {
      const uPersp = (1.36 * u) / (1 + 0.36 * u);
      const groundX = startX + (landX - startX) * uPersp;
      const groundY = startY + (landY - startY) * uPersp;
      const liftY = -4 * arcPeak * u * (1 - u);
      return {
        x: groundX,
        y: groundY + liftY,
        scale: 1 + (endScale - 1) * Math.min(1.08, uPersp),
      };
    };

    interface PaperTossFlight {
      startX: number;
      startY: number;
      landX: number;
      landY: number;
      endScale: number;
      arcPeak: number;
      durationSec: number;
      ageSec: number;
      giftIdx: number;
      spinDir: number;
      state: 'flying' | 'sinking' | 'bounced';
      x: number;
      y: number;
      scale: number;
      rot: number;
      bvx: number;
      bvy: number;
      sinkChimneyIdx: number;
      sinkProgress: number;
    }

    interface ChimneySparkle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      color: string;
    }

    interface ScorePopup {
      x: number;
      y: number;
      text: string;
      sub?: string;
      color: string;
      alpha: number;
      vy: number;
    }

    let activeThrow: PaperTossFlight | null = null;
    let readyPop = 1;
    let bandSnapTimer = 0; // Springy elastic band snap animation right after release!
    const sparkles: ChimneySparkle[] = [];
    const popups: ScorePopup[] = [];

    // ==================== SLINGSHOT PULL-BACK DETECTOR ====================
    let activePointerId: number | null = null;
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    let curPullDx = 0;
    let curPullDy = 0;

    const toCanvasPt = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / Math.max(1, r.width)) * W,
        y: ((e.clientY - r.top) / Math.max(1, r.height)) * H,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      if (localFinished || performance.now() - matchStartPerf >= totalDurationMs) {
        if (!localFinished) {
          localFinished = true;
          reportScoreNow(true);
        }
        return;
      }
      if (activeThrow && activeThrow.state === 'flying') return;

      const pt = toCanvasPt(e);
      // Generous family-friendly grab zone around the slingshot & lower half of the screen
      const distFromPouch = Math.hypot(pt.x - launchX, pt.y - launchY);
      if (distFromPouch > drawW * 0.48 && pt.y < drawY + 0.56 * drawH) {
        return;
      }

      activePointerId = e.pointerId;
      // If grabbing right on the gift/slingshot, track directly under finger; if grabbing slightly offset, preserve smooth offset
      if (distFromPouch <= baseGiftSize * 0.85) {
        grabOffsetX = 0;
        grabOffsetY = 0;
        curPullDx = pt.x - launchX;
        curPullDy = pt.y - launchY;
      } else {
        grabOffsetX = pt.x - launchX;
        grabOffsetY = pt.y - launchY;
        curPullDx = 0;
        curPullDy = 0;
      }

      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      e.preventDefault();
      const pt = toCanvasPt(e);
      curPullDx = pt.x - grabOffsetX - launchX;
      curPullDy = pt.y - grabOffsetY - launchY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      e.preventDefault();
      const pt = toCanvasPt(e);
      curPullDx = pt.x - grabOffsetX - launchX;
      curPullDy = pt.y - grabOffsetY - launchY;
      activePointerId = null;

      if (localFinished || performance.now() - matchStartPerf >= totalDurationMs) {
        curPullDx = 0;
        curPullDy = 0;
        return;
      }
      if (activeThrow && activeThrow.state === 'flying') {
        curPullDx = 0;
        curPullDy = 0;
        return;
      }

      const shot = computeShotParams(curPullDx, curPullDy);
      curPullDx = 0;
      curPullDy = 0;
      if (!shot) {
        // Gentle release near the fork cancels the shot cleanly!
        return;
      }

      const gIdx = nextGiftIdx % giftImgs.length;
      nextGiftIdx += 1;

      activeThrow = {
        startX: launchX,
        startY: launchY,
        landX: shot.landX,
        landY: shot.landY,
        endScale: shot.endScale,
        arcPeak: shot.arcPeak,
        durationSec: shot.durationSec,
        ageSec: 0,
        giftIdx: gIdx,
        spinDir: shot.ux >= 0 ? 1 : -1,
        state: 'flying',
        x: shot.clampedPullX,
        y: shot.clampedPullY,
        scale: 1,
        rot: 0,
        bvx: 0,
        bvy: 0,
        sinkChimneyIdx: -1,
        sinkProgress: 0,
      };
      readyPop = 0;
      bandSnapTimer = 0.24;
      sfx.slingshotTwang(shot.pull01);
      sfx.presentWhoosh(shot.pull01);
    };

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', onPointerUp, { passive: false });

    const spawnChimneyCelebration = (cx: number, cy: number, isSantaRedStreak: boolean) => {
      for (let i = 0; i < 20; i++) {
        const ang = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
        const spd = 65 + Math.random() * 150;
        sparkles.push({
          x: cx + (Math.random() - 0.5) * 22,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 30,
          size: 2.5 + Math.random() * 3.8,
          alpha: 1,
          color:
            i % 3 === 0
              ? '#4ade80'
              : isSantaRedStreak && i % 2 === 0
                ? '#f87171'
                : '#fde047',
        });
      }
    };

    const registerMiss = (
      mx: number,
      my: number,
      label = 'MISS!',
      missChimneyIdx = targetChimneyIdx
    ) => {
      if (currentStreak > 0) {
        currentStreak = 0;
        setStreak(0);
      }
      shotSeq += 1;
      const tag = `[S:${shotSeq}:${label === 'RIM!' ? 'RIM' : 'MISS'}:${missChimneyIdx}:0]`;
      reportScoreNow(false, tag);
      popups.push({
        x: Math.max(48, Math.min(W - 48, mx)),
        y: Math.max(60, Math.min(H - 120, my)),
        text: label,
        color: '#cbd5e1',
        alpha: 0.92,
        vy: -32,
      });
    };

    let lastFramePerf = matchStartPerf;
    let rafId = 0;
    let cancelled = false;

    const stepFrame = () => {
      if (cancelled) return;
      const nowPerf = performance.now();
      const dtSec = Math.min(0.035, Math.max(0.008, (nowPerf - lastFramePerf) / 1000));
      lastFramePerf = nowPerf;
      const elapsedMs = nowPerf - matchStartPerf;

      if (!localFinished && elapsedMs >= totalDurationMs) {
        localFinished = true;
        reportScoreNow(true);
      }

      readyPop = Math.min(1, readyPop + dtSec * 5.2);
      bandSnapTimer = Math.max(0, bandSnapTimer - dtSec);

      // ==================== 1. STEP 3D PERSPECTIVE FLIGHT & FORGIVING CHIMNEY DROP ====================
      if (activeThrow) {
        const t = activeThrow;
        t.ageSec += dtSec;

        if (t.state === 'sinking') {
          const ch = chimneys[t.sinkChimneyIdx];
          t.sinkProgress += dtSec * 4.2;
          t.x += (ch.cx - t.x) * Math.min(1, dtSec * 22);
          t.y = ch.cy - ch.rimPxH * 0.15 + t.sinkProgress * ch.rimPxW * 0.55;
          t.scale = ch.giftScale * (1 - t.sinkProgress * 0.18);
          t.rot *= 0.84;
          if (t.sinkProgress >= 1) {
            activeThrow = null;
            readyPop = 0;
          }
        } else if (t.state === 'bounced') {
          t.x += t.bvx * dtSec;
          t.y += t.bvy * dtSec;
          t.bvy += drawH * 1.15 * dtSec;
          t.rot += t.spinDir * 6.5 * dtSec;
          if (t.ageSec > t.durationSec + 0.38 || t.y > H + 50) {
            activeThrow = null;
            readyPop = 0;
          }
        } else {
          const u = t.ageSec / t.durationSec;
          const pt = sampleFlightPoint(t.startX, t.startY, t.landX, t.landY, t.arcPeak, t.endScale, u);

          t.x = pt.x;
          t.y = pt.y;
          t.scale = pt.scale;
          t.rot = t.spinDir * u * Math.PI * 1.15;

          // Family-friendly forgiving chimney capture window (`u` in `0.83 .. 1.16`)
          // with snowy-lip funnel-in so close shots roll warmly down the chimney!
          if (u >= 0.83 && u <= 1.16) {
            const targetCh = chimneys[targetChimneyIdx];
            const dx = t.x - targetCh.cx;
            const dy = t.y - targetCh.cy;

            const mouthRx = Math.max(drawW * 0.088, targetCh.rimPxW * 0.78);
            const mouthRy = Math.max(drawH * 0.056, targetCh.rimPxW * 0.68);
            const normDist = Math.hypot(dx / mouthRx, dy / mouthRy);

            if (normDist <= 1.24) {
              // SWISH / SNOWY-RIM FUNNEL-IN! Present drops smoothly down inside the attached brick chimney!
              const hitChimneyIdx = targetChimneyIdx;
              t.state = 'sinking';
              t.sinkChimneyIdx = hitChimneyIdx;
              t.sinkProgress = 0;

              currentStreak += 1;
              const ptsEarned = currentStreak >= 5 ? 3 : currentStreak >= 2 ? 2 : 1;
              currentScore += ptsEarned;
              shotSeq += 1;

              setStreak(currentStreak);
              setScore(currentScore);
              sfx.chimneySink(currentStreak);
              spawnChimneyCelebration(targetCh.cx, targetCh.cy, currentStreak >= 5);

              popups.push({
                x: targetCh.cx,
                y: targetCh.cy - 26,
                text: `+${ptsEarned}`,
                sub:
                  currentStreak >= 5
                    ? `SANTA ${currentStreak}x STREAK!`
                    : currentStreak >= 2
                      ? `${currentStreak}x STREAK!`
                      : undefined,
                color: currentStreak >= 5 ? '#f87171' : '#fde047',
                alpha: 1,
                vy: -48,
              });

              // Bounce the glowing green halo immediately to another house's chimney!
              targetChimneyIdx = pickNextChimney(hitChimneyIdx);
              reportScoreNow(false, `[S:${shotSeq}:HIT:${hitChimneyIdx}:${ptsEarned}]`);
            } else if (normDist <= 1.5 && u >= 0.97) {
              // Clipped the outer brick edge of the chimney -> physical rim bounce!
              t.state = 'bounced';
              t.bvx = (dx >= 0 ? 1 : -1) * (85 + Math.random() * 50);
              t.bvy = -drawH * 0.16;
              sfx.boxThud(1.1);
              registerMiss(targetCh.cx, targetCh.cy - 14, 'RIM!', targetChimneyIdx);
            }
          }

          // Missed the target chimney -> lands in the snow at `u >= 1.16`
          if (t.state === 'flying' && (u >= 1.16 || t.x < -50 || t.x > W + 50 || t.y > H + 50)) {
            sfx.pop();
            registerMiss(t.x, t.y - 10, 'MISS!', targetChimneyIdx);
            activeThrow = null;
            readyPop = 0;
          }
        }
      }

      // Advance sparkles & score popups
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const sp = sparkles[i];
        sp.x += sp.vx * dtSec;
        sp.y += sp.vy * dtSec;
        sp.vy += 260 * dtSec;
        sp.alpha -= dtSec * 1.9;
        if (sp.alpha <= 0) sparkles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const pop = popups[i];
        pop.y += pop.vy * dtSec;
        pop.alpha -= dtSec * 1.25;
        if (pop.alpha <= 0) popups.splice(i, 1);
      }

      // ==================== 2. RENDER 3D VILLAGE, GREEN HALO, SLINGSHOT & DOTTED ARC ====================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = '#08142c';
      ctx.fillRect(0, 0, W, H);

      if (bgImg.complete && bgImg.naturalWidth > 0) {
        ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
      }

      // A. Glowing Magical Green Halo over the Active House's Attached Chimney!
      const activeCh = chimneys[targetChimneyIdx];
      if (activeCh) {
        const pulse = 0.86 + 0.14 * Math.sin(nowPerf * 0.0065);
        const haloRx = activeCh.rimPxW * 0.66;
        const haloRy = activeCh.rimPxH * 0.84;
        const haloY = activeCh.cy - activeCh.rimPxH * 0.35;

        ctx.save();
        const beaconGrad = ctx.createLinearGradient(0, haloY - haloRx * 0.95, 0, activeCh.cy + 4);
        beaconGrad.addColorStop(0, 'rgba(74, 222, 128, 0)');
        beaconGrad.addColorStop(1, `rgba(74, 222, 128, ${0.28 * pulse})`);
        ctx.fillStyle = beaconGrad;
        ctx.beginPath();
        ctx.ellipse(activeCh.cx, haloY - haloRx * 0.25, haloRx * 0.88, haloRx * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowColor = '#4ade80';
        ctx.shadowBlur = 22 * pulse;
        ctx.strokeStyle = `rgba(74, 222, 128, ${0.96 * pulse})`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.ellipse(activeCh.cx, haloY, haloRx, haloRy, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(220, 252, 231, 0.96)';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.ellipse(activeCh.cx, haloY, haloRx * 0.82, haloRy * 0.76, 0, 0, Math.PI * 2);
        ctx.stroke();

        for (let s = 0; s < 3; s++) {
          const bob = (nowPerf * 0.0013 + s * 0.33) % 1;
          const sx = activeCh.cx + (s - 1) * (haloRx * 0.45) + Math.sin(nowPerf * 0.004 + s) * 3;
          const sy = haloY - 4 - bob * 22;
          ctx.globalAlpha = Math.sin(bob * Math.PI) * 0.95;
          ctx.fillStyle = '#dcfce7';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // B. Sinking 3D Present inside Chimney + Native Front-Lip Occlusion!
      if (activeThrow && activeThrow.state === 'sinking') {
        const ch = chimneys[activeThrow.sinkChimneyIdx];
        const gIm = giftImgs[activeThrow.giftIdx];
        if (gIm?.complete && gIm.naturalWidth > 0) {
          const sz = baseGiftSize * activeThrow.scale;
          ctx.save();
          ctx.translate(activeThrow.x, activeThrow.y);
          ctx.rotate(activeThrow.rot);
          ctx.drawImage(gIm, -sz / 2, -sz / 2, sz, sz);
          ctx.restore();
        }

        if (bgImg.complete && bgImg.naturalWidth > 0) {
          const fp = ch.frontPatch;
          ctx.drawImage(
            bgImg,
            fp.x * bgImg.naturalWidth,
            fp.y * bgImg.naturalHeight,
            fp.w * bgImg.naturalWidth,
            fp.h * bgImg.naturalHeight,
            drawX + fp.x * drawW,
            drawY + fp.y * drawH,
            fp.w * drawW,
            fp.h * drawH
          );
        }
      }

      // C. Compute Live Slingshot Aim Preview (if player is pulling back right now)
      const isPulling = activePointerId !== null && (!activeThrow || activeThrow.state === 'sinking');
      const liveShot = isPulling ? computeShotParams(curPullDx, curPullDy) : null;

      // D. Draw Curved White Dotted Trajectory Line AHEAD of the Slingshot!
      // Shows exact direction & launch curve while fading mid-air so players still judge how far back to pull!
      if (liveShot) {
        const dotCount = 9;
        ctx.save();
        for (let i = 1; i <= dotCount; i++) {
          // Spans u = 0.05 .. 0.47 (first ~47% of the flight arc!)
          const u = 0.05 + ((i - 1) / (dotCount - 1)) * 0.42;
          const pt = sampleFlightPoint(
            launchX,
            launchY,
            liveShot.landX,
            liveShot.landY,
            liveShot.arcPeak,
            liveShot.endScale,
            u
          );
          const fade = Math.pow(1 - (i - 1) / dotCount, 1.15);
          const dotRadius = Math.max(2.4, 5.2 - i * 0.32);

          ctx.globalAlpha = 0.16 + 0.82 * fade;
          ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, dotRadius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // E. Draw 3D North Pole Wooden Y-Slingshot Next to Santa's Sleigh!
      ctx.save();
      // Soft moonlit snow contact shadow beneath the slingshot snow mound
      ctx.fillStyle = 'rgba(8, 20, 52, 0.42)';
      ctx.beginPath();
      ctx.ellipse(slingCenterX, slingBaseY - slingH * 0.04, slingW * 0.48, slingH * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
      if (slingshotImg.complete && slingshotImg.naturalWidth > 0) {
        ctx.drawImage(slingshotImg, slingLeft, slingTop, slingW, slingH);
      }
      ctx.restore();

      // F. Draw Stretchy Elastic Slingshot Bands + Ready/Pulled 3D Present!
      const showLoadedPresent = !activeThrow || activeThrow.state === 'sinking';
      if (showLoadedPresent) {
        const readyImg = giftImgs[nextGiftIdx % giftImgs.length];
        const popScale = 0.6 + 0.4 * Math.sin((readyPop * Math.PI) / 2);

        let pouchX = launchX;
        let pouchY = launchY + Math.sin(nowPerf * 0.004) * 2.5;
        let pullScaleBoost = 1;

        if (isPulling) {
          const rawDist = Math.hypot(curPullDx, curPullDy);
          const clamped = Math.min(maxPullPx, rawDist);
          if (rawDist > 1) {
            pouchX = launchX + (curPullDx / rawDist) * clamped;
            pouchY = launchY + (curPullDy / rawDist) * clamped;
            // Pulling closer toward camera scales the 3D present slightly bigger!
            pullScaleBoost = 1 + (clamped / maxPullPx) * 0.14;
          }
        }

        const sz = baseGiftSize * popScale * pullScaleBoost;
        const bandThickness = isPulling && liveShot ? Math.max(4.2, 6.8 - liveShot.pull01 * 2.1) : 6.2;

        // 1. Left & Right Elastic Bands from Brass Fork Caps to the Present Sides
        const drawElasticBand = (capX: number, capY: number, attachX: number, attachY: number) => {
          ctx.save();
          ctx.lineCap = 'round';
          // Warm dark rubber shadow stroke
          ctx.strokeStyle = '#451a03';
          ctx.lineWidth = bandThickness + 2.4;
          ctx.beginPath();
          ctx.moveTo(capX, capY);
          ctx.lineTo(attachX, attachY);
          ctx.stroke();

          // Festive crimson-amber elastic core
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = bandThickness;
          ctx.beginPath();
          ctx.moveTo(capX, capY);
          ctx.lineTo(attachX, attachY);
          ctx.stroke();

          // Top sheen highlight on elastic band
          ctx.strokeStyle = 'rgba(254, 202, 202, 0.55)';
          ctx.lineWidth = Math.max(1.3, bandThickness * 0.28);
          ctx.beginPath();
          ctx.moveTo(capX, capY - 1);
          ctx.lineTo(attachX, attachY - 1);
          ctx.stroke();
          ctx.restore();
        };

        const leftAttachX = pouchX - sz * 0.3;
        const leftAttachY = pouchY + sz * 0.12;
        const rightAttachX = pouchX + sz * 0.3;
        const rightAttachY = pouchY + sz * 0.12;

        drawElasticBand(leftCapX, leftCapY, leftAttachX, leftAttachY);
        drawElasticBand(rightCapX, rightCapY, rightAttachX, rightAttachY);

        // 2. 3D Stylized Present Seated in the Slingshot Pouch
        if (readyImg?.complete && readyImg.naturalWidth > 0) {
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 6;
          ctx.translate(pouchX, pouchY);
          const tilt = isPulling ? Math.max(-0.28, Math.min(0.28, -curPullDx * 0.0022)) : -0.04;
          ctx.rotate(tilt);
          ctx.drawImage(readyImg, -sz / 2, -sz / 2, sz, sz);
          ctx.restore();
        }

        // 3. Stitched Leather Slingshot Pouch Cupping the Bottom-Back of the Gift
        ctx.save();
        ctx.strokeStyle = '#5c2d16';
        ctx.lineWidth = 7.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(leftAttachX, leftAttachY);
        ctx.quadraticCurveTo(pouchX, pouchY + sz * 0.3, rightAttachX, rightAttachY);
        ctx.stroke();

        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(leftAttachX, leftAttachY);
        ctx.quadraticCurveTo(pouchX, pouchY + sz * 0.3, rightAttachX, rightAttachY);
        ctx.stroke();
        ctx.restore();
      } else {
        // Springy elastic band snap-oscillation right after releasing a present!
        const snapWave =
          bandSnapTimer > 0
            ? Math.sin(bandSnapTimer * 62) * (bandSnapTimer / 0.24) * (slingH * 0.12)
            : slingH * 0.035;
        const midBandX = (leftCapX + rightCapX) * 0.5;
        const midBandY = (leftCapY + rightCapY) * 0.5 + snapWave;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(leftCapX, leftCapY);
        ctx.quadraticCurveTo(midBandX, midBandY, rightCapX, rightCapY);
        ctx.stroke();

        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(leftCapX, leftCapY);
        ctx.quadraticCurveTo(midBandX, midBandY, rightCapX, rightCapY);
        ctx.stroke();
        ctx.restore();
      }

      // G. Draw Flying / Bounced 3D Stylized Present!
      if (activeThrow && activeThrow.state !== 'sinking') {
        const gIm = giftImgs[activeThrow.giftIdx];
        if (gIm?.complete && gIm.naturalWidth > 0) {
          const sz = baseGiftSize * activeThrow.scale;
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 8;
          ctx.translate(activeThrow.x, activeThrow.y);
          ctx.rotate(activeThrow.rot);
          ctx.drawImage(gIm, -sz / 2, -sz / 2, sz, sz);
          ctx.restore();
        }
      }

      // H. Sparkles & Score Popups
      for (const sp of sparkles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.alpha);
        ctx.fillStyle = sp.color;
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const pop of popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pop.alpha);
        ctx.textAlign = 'center';
        ctx.font = '900 22px "Plus Jakarta Sans", sans-serif';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        if (pop.sub) {
          ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
          ctx.strokeText(pop.sub, pop.x, pop.y + 16);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(pop.sub, pop.x, pop.y + 16);
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(stepFrame);
    };

    rafId = requestAnimationFrame(stepFrame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      if (!localFinished) {
        localFinished = true;
        reportScoreNow(false);
      }
    };
  }, [isPlayingActive, mg?.seed, mg?.gameDurationMs]);

  const isSantaRedStreak = streak >= 5;

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none touch-none overscroll-none border-2 border-amber-300/40 shadow-2xl ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none touch-none overscroll-none ${saboteurClass}`;

  return (
    <div className={containerClass}>
      {/* Interactive 60fps 3D Slingshot & Rooftop Chimneys Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none z-10 cursor-grab active:cursor-grabbing"
      />

      {/* TOP-LEFT HUD: Timer & Score */}
      <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-2">
        <div
          className={`rounded-2xl border-2 px-3 py-1.5 shadow-xl flex items-center gap-1.5 ${
            secsLeft <= 5
              ? 'bg-rose-900/95 border-amber-200 animate-pulse'
              : 'bg-[#132242]/92 border-slate-300/45'
          }`}
        >
          <Clock className="h-4 w-4 text-amber-300" />
          <span className="font-display text-lg font-extrabold text-white tabular-nums">
            {secsLeft}s
          </span>
        </div>

        <div className="rounded-2xl bg-[#132242]/92 border-2 border-amber-300/65 px-3.5 py-1 shadow-xl text-center min-w-[78px]">
          <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-amber-200/90">
            SCORE
          </div>
          <div className="font-display text-xl font-extrabold leading-tight text-white tabular-nums">
            {score}
          </div>
        </div>
      </div>

      {/* TOP-RIGHT HUD: STREAK COUNTER (Turns Santa's Suit Red w/ White Fur Trim at 5+!) */}
      <div className="pointer-events-none absolute top-3 right-3 z-20">
        <motion.div
          key={`streak-tier-${isSantaRedStreak ? 'santa' : streak >= 2 ? 'warm' : 'idle'}`}
          animate={isSantaRedStreak ? { scale: [1, 1.08, 1] } : { scale: 1 }}
          transition={{ duration: 0.6, repeat: isSantaRedStreak ? Infinity : 0 }}
          className={`rounded-2xl px-3.5 py-1.5 shadow-xl text-center min-w-[98px] transition-colors ${
            isSantaRedStreak
              ? 'bg-gradient-to-b from-[#e02424] via-[#c81e1e] to-[#991b1b] border-[3px] border-[#f8fafc] shadow-[0_0_24px_rgba(224,36,36,0.85)]'
              : streak >= 2
                ? 'bg-gradient-to-b from-[#7c3f16]/95 to-[#4a240b]/95 border-2 border-amber-300'
                : 'bg-[#132242]/88 border-2 border-slate-300/35'
          }`}
        >
          <div
            className={`text-[9px] font-black uppercase tracking-[0.16em] flex items-center justify-center gap-1 ${
              isSantaRedStreak ? 'text-white' : 'text-amber-200/90'
            }`}
          >
            {streak >= 2 && <Flame className="h-3 w-3 text-amber-300 fill-amber-300" />}
            <span>{isSantaRedStreak ? '3 PTS / GIFT' : streak >= 2 ? '2 PTS / GIFT' : 'STREAK'}</span>
          </div>
          <div className="font-display text-xl font-extrabold leading-tight text-white tabular-nums">
            {streak}{streak >= 2 ? 'x' : ''}
          </div>
        </motion.div>
      </div>

      {/* SUBTLE SLINGSHOT PROMPT AT BOTTOM-RIGHT */}
      {isPlayingActive && score === 0 && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-20">
          <div className="rounded-full bg-black/55 border border-amber-200/35 px-3.5 py-1 text-[11px] font-extrabold text-amber-100/95 backdrop-blur-xs">
            Pull back slingshot & aim dotted line! ↙
          </div>
        </div>
      )}

      {/* RESULTS OVERLAY ON PHONE */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="toss-results"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-x-5 top-[22%] z-30 flex justify-center"
          >
            <div className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#23355c] via-[#172440] to-[#0f182c] border-[3px] border-amber-300/90 px-6 py-5 text-center shadow-[0_24px_55px_rgba(0,0,0,0.85)]">
              <img
                src="/art/icon-present-toss.jpg"
                alt="Present Toss"
                className="mx-auto mb-2 h-14 w-14 rounded-2xl object-cover border-2 border-amber-300 shadow-lg"
              />
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 mb-1.5">
                <Trophy className="h-3.5 w-3.5" />
                {mg.winnerId === myPlayerId
                  ? 'SLINGSHOT TOSS CHAMPION!'
                  : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Wins!`}
              </div>

              <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200/85">
                FINAL SCORE
              </div>
              <div className="font-display text-5xl font-extrabold text-amber-300 tabular-nums my-1 flex items-center justify-center gap-2">
                <img
                  src="/art/toss-gift-red.png"
                  alt=""
                  className="h-9 w-9 object-contain drop-shadow"
                />
                <span>{mg.scores[myPlayerId] ?? score}</span>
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

      {/* UNIFIED IMMEDIATE START SCREEN (7s Greyed-Out Bonus Card Lock -> Ready -> 3-2-1!) */}
      <MiniGameStartModal
        state={state}
        myPlayerId={myPlayerId}
        gameId="santa-toss"
        send={send}
        customRules={TOSS_RULES}
      />
    </div>
  );
}
