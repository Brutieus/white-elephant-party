import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame, Snowflake, Trophy } from 'lucide-react';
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

type OccupantKind = 'monster' | 'elf' | 'reindeer';

interface NormWindow {
  idx: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

// Pixel-exact normalized window openings across all 4 stories of snowball-sniper-bg.jpg (720x1280)
const NORM_WINDOWS: NormWindow[] = [
  // Floor 4 (Top)
  { idx: 0, x: 0.139, y: 0.1832, w: 0.1012, h: 0.0708 },
  { idx: 1, x: 0.3761, y: 0.1832, w: 0.1027, h: 0.0708 },
  { idx: 2, x: 0.5982, y: 0.1832, w: 0.1012, h: 0.0708 },
  { idx: 3, x: 0.8036, y: 0.1832, w: 0.0997, h: 0.0708 },
  // Floor 3
  { idx: 4, x: 0.1329, y: 0.3016, w: 0.1027, h: 0.073 },
  { idx: 5, x: 0.3746, y: 0.3016, w: 0.1042, h: 0.073 },
  { idx: 6, x: 0.5997, y: 0.3016, w: 0.1027, h: 0.073 },
  { idx: 7, x: 0.8066, y: 0.3016, w: 0.1042, h: 0.073 },
  // Floor 2
  { idx: 8, x: 0.1254, y: 0.4332, w: 0.1057, h: 0.0752 },
  { idx: 9, x: 0.3731, y: 0.4332, w: 0.1073, h: 0.0752 },
  { idx: 10, x: 0.5997, y: 0.4332, w: 0.1057, h: 0.0752 },
  { idx: 11, x: 0.8097, y: 0.4332, w: 0.1073, h: 0.0752 },
  // Floor 1 (Ground floor flanking front door)
  { idx: 12, x: 0.1178, y: 0.5693, w: 0.1057, h: 0.0752 },
  { idx: 13, x: 0.781, y: 0.5693, w: 0.1073, h: 0.0752 },
];

const SNIPER_RULES = [
  {
    icon: '',
    iconSrc: '/art/sniper-icon-monster.png',
    title: 'Tap Green Monsters (+5 pts)',
    desc: 'Tap windows where Green Monsters pop up to hurl a snowball (+5 pts)! Up to 4 appear as speed ramps up!',
  },
  {
    icon: '',
    iconSrc: '/art/sniper-icon-elf.png',
    extraIconSrc: '/art/sniper-icon-reindeer.png',
    title: 'Avoid Elves & Reindeer (-2 pts)',
    desc: 'Watch your aim! Pelting a friendly Elf or Reindeer costs you 2 points!',
  },
  {
    icon: '',
    iconSrc: '/art/sniper-icon-snowball.png',
    title: 'Final 5s Monster Blitz!',
    desc: 'For the final 5 seconds, ALL 14 windows fill with monsters — each window respawns 1s after you hit it!',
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

export function SnowballSniper({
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
  const [monstersHitStat, setMonstersHitStat] = useState(0);
  const [friendliesHitStat, setFriendliesHitStat] = useState(0);
  const [secsLeft, setSecsLeft] = useState(30);
  const [isFinalBlitz, setIsFinalBlitz] = useState(false);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  useEffect(() => {
    setScore(0);
    setMonstersHitStat(0);
    setFriendliesHitStat(0);
    setSecsLeft(30);
    setIsFinalBlitz(false);
  }, [mg?.seed]);

  // Clock-skew-proof 30s active countdown
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
    const totalMs = mg?.gameDurationMs || 30000;
    const startedPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      const s = Math.ceil(rem / 1000);
      setSecsLeft(s);
      if (rem <= 5000) setIsFinalBlitz(true);
    }, 100);
    return () => clearInterval(id);
  }, [isPlayingActive, mg?.gameDurationMs]);

  // Clock-skew-proof 10s results countdown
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

  // MAIN 60FPS 4-STORY NORTH POLE APARTMENTS SNOWBALL ENGINE
  useEffect(() => {
    if (!isPlayingActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const W = Math.max(220, Math.round(rect.width || window.innerWidth));
    const H = Math.max(360, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    // Load 3D apartment building + sprites
    const loadImg = (src: string) => {
      const im = new Image();
      im.src = src;
      return im;
    };
    const bgImg = loadImg('/art/snowball-sniper-bg.jpg');
    const monsterImg = loadImg('/art/sniper-monster.png');
    const elfImg = loadImg('/art/sniper-elf.png');
    const reindeerImg = loadImg('/art/sniper-reindeer.png');
    const handImg = loadImg('/art/sniper-hand.png');

    // Fit 720x1280 building cleanly inside viewport so all 4 columns are 100% visible on every phone!
    const bgAspect = 720 / 1280;
    let drawW: number;
    let drawH: number;
    let drawX: number;
    let drawY: number;
    if (W / H <= bgAspect) {
      drawW = W;
      drawH = W / bgAspect;
      drawX = 0;
      drawY = (H - drawH) * 0.42;
    } else {
      drawH = H;
      drawW = H * bgAspect;
      drawX = (W - drawW) / 2;
      drawY = 0;
    }

    const winRects = NORM_WINDOWS.map((nw) => ({
      idx: nw.idx,
      x: drawX + nw.x * drawW,
      y: drawY + nw.y * drawH,
      w: nw.w * drawW,
      h: nw.h * drawH,
    }));

    interface WindowSlot {
      kind: OccupantKind | null;
      phase: 'empty' | 'rising' | 'up' | 'ducking' | 'splatted';
      anim: number; // 0 = hidden below sill, 1 = fully up in window
      holdLeftSec: number;
      cooldownLeftSec: number;
      splattedInBlitz: boolean;
    }

    interface FlyingSnowball {
      startX: number;
      startY: number;
      targetX: number;
      targetY: number;
      progress: number; // 0..1
      winIdx: number;
      outcome: 'monster' | 'friendly' | 'miss';
    }

    interface SnowBurst {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      alpha: number;
      tint: string;
    }

    interface ScorePopup {
      x: number;
      y: number;
      text: string;
      color: string;
      alpha: number;
      vy: number;
    }

    const slots: WindowSlot[] = Array.from({ length: 14 }, () => ({
      kind: null,
      phase: 'empty',
      anim: 0,
      holdLeftSec: 0,
      cooldownLeftSec: 0,
      splattedInBlitz: false,
    }));

    const snowballs: FlyingSnowball[] = [];
    const bursts: SnowBurst[] = [];
    const popups: ScorePopup[] = [];

    const rng = mulberry32((mg?.seed || 24680) ^ 0x517cc1b7);
    const totalDurationMs = mg?.gameDurationMs || 30000;
    const matchStartPerf = performance.now();
    let currentScore = 0;
    let monstersHit = 0;
    let friendliesHit = 0;
    let blitzStarted = false;
    let localFinished = false;
    let handRecoil = 0; // 0..1 forward throw kick
    let lastReportPerf = matchStartPerf;
    let lastReportedScore: number | null = null;
    let lastSpawnCheckSec = -1;

    const reportScoreNow = (force = false, markFinished = false) => {
      const nowP = performance.now();
      if (!force && !markFinished && (nowP - lastReportPerf < 220 || currentScore === lastReportedScore)) {
        return;
      }
      lastReportPerf = nowP;
      lastReportedScore = currentScore;
      sendRef.current({
        type: 'mg-score',
        score: currentScore,
        finished: markFinished,
        statusText: `${currentScore} pts (${monstersHit} hits${friendliesHit > 0 ? ` · ${friendliesHit} miss` : ''})`,
      });
    };

    const spawnSplatParticles = (cx: number, cy: number, isGood: boolean) => {
      for (let i = 0; i < 12; i++) {
        const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.35;
        const spd = 55 + Math.random() * 115;
        bursts.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          r: 2.5 + Math.random() * 4,
          alpha: 1,
          tint: isGood && i % 3 === 0 ? '#86efac' : '#f8fafc',
        });
      }
    };

    // Tap handler to throw unlimited snowballs!
    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      // Lock throws the instant local 30.0s expires so post-buzzer taps NEVER inflate local score above final score!
      if (localFinished || performance.now() - matchStartPerf >= totalDurationMs) {
        if (!localFinished) {
          localFinished = true;
          reportScoreNow(true, true);
        }
        return;
      }
      const r = canvas.getBoundingClientRect();
      const px = ((e.clientX - r.left) / Math.max(1, r.width)) * W;
      const py = ((e.clientY - r.top) / Math.max(1, r.height)) * H;

      // Find tapped window (with generous +9px touch margin around window frame!)
      let hitWinIdx = -1;
      let bestDist = Infinity;
      for (const wr of winRects) {
        const pad = 9;
        if (px >= wr.x - pad && px <= wr.x + wr.w + pad && py >= wr.y - pad && py <= wr.y + wr.h + pad) {
          const d = Math.hypot(px - (wr.x + wr.w / 2), py - (wr.y + wr.h / 2));
          if (d < bestDist) {
            bestDist = d;
            hitWinIdx = wr.idx;
          }
        }
      }

      const handOriginX = W * 0.42;
      const handOriginY = H * 0.87;
      handRecoil = 1;
      sfx.snowballThrow();

      if (hitWinIdx < 0) {
        // Threw at brick wall — harmless snow puff!
        snowballs.push({
          startX: handOriginX,
          startY: handOriginY,
          targetX: px,
          targetY: py,
          progress: 0,
          winIdx: -1,
          outcome: 'miss',
        });
        return;
      }

      const wr = winRects[hitWinIdx];
      const slot = slots[hitWinIdx];
      const targetCx = wr.x + wr.w * 0.5;
      const targetCy = wr.y + wr.h * 0.52;

      // Register target hit immediately on tap so fast reflexes NEVER miss a ducking monster!
      if (
        slot.kind &&
        (slot.phase === 'rising' || slot.phase === 'up' || (slot.phase === 'ducking' && slot.anim > 0.35))
      ) {
        const wasMonster = slot.kind === 'monster';
        slot.phase = 'splatted';
        slot.holdLeftSec = 0.16;
        slot.cooldownLeftSec = blitzStarted ? 0.84 : 0.45;

        if (wasMonster) {
          currentScore += 5;
          monstersHit += 1;
          setScore(currentScore);
          setMonstersHitStat(monstersHit);
          reportScoreNow(true);
        } else {
          currentScore -= 2;
          friendliesHit += 1;
          setScore(currentScore);
          setFriendliesHitStat(friendliesHit);
          reportScoreNow(true);
        }

        snowballs.push({
          startX: handOriginX,
          startY: handOriginY,
          targetX: targetCx,
          targetY: targetCy,
          progress: 0,
          winIdx: hitWinIdx,
          outcome: wasMonster ? 'monster' : 'friendly',
        });
      } else {
        snowballs.push({
          startX: handOriginX,
          startY: handOriginY,
          targetX: targetCx,
          targetY: targetCy,
          progress: 0,
          winIdx: hitWinIdx,
          outcome: 'miss',
        });
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });

    let lastFramePerf = matchStartPerf;
    let rafId = 0;
    let cancelled = false;

    const pickFreeWindow = (excludeIdx = -1): number => {
      const candidates: number[] = [];
      for (let i = 0; i < 14; i++) {
        if (i !== excludeIdx && slots[i].phase === 'empty' && slots[i].cooldownLeftSec <= 0) {
          candidates.push(i);
        }
      }
      if (candidates.length === 0) return -1;
      return candidates[Math.floor(rng() * candidates.length)];
    };

    const stepFrame = () => {
      if (cancelled) return;
      const nowPerf = performance.now();
      const dtSec = Math.min(0.036, Math.max(0.008, (nowPerf - lastFramePerf) / 1000));
      lastFramePerf = nowPerf;
      const elapsedMs = nowPerf - matchStartPerf;
      const elapsedSec = elapsedMs / 1000;

      // Flush final exact score the instant local 30.0s clock hits 0:00!
      if (!localFinished && elapsedMs >= totalDurationMs) {
        localFinished = true;
        reportScoreNow(true, true);
      }

      // ==================== 1. WINDOW ROTATION & 25s MONSTER BLITZ ====================
      if (elapsedSec >= 25.0 && !blitzStarted) {
        // FINAL 5 SECONDS: ALL 14 WINDOWS FILL WITH GREEN MONSTERS!
        blitzStarted = true;
        setIsFinalBlitz(true);
        sfx.countdownGo();
        for (let i = 0; i < 14; i++) {
          slots[i] = {
            kind: 'monster',
            phase: 'rising',
            anim: 0.1,
            holdLeftSec: 10.0,
            cooldownLeftSec: 0,
            splattedInBlitz: false,
          };
        }
      } else if (blitzStarted) {
        // Final 5s Blitz: Respawn a fresh Green Monster in any cleared window once its 1.0s respawn timer finishes!
        for (let i = 0; i < 14; i++) {
          if (slots[i].phase === 'empty' && slots[i].cooldownLeftSec <= 0) {
            slots[i] = {
              kind: 'monster',
              phase: 'rising',
              anim: 0,
              holdLeftSec: 10.0,
              cooldownLeftSec: 0,
              splattedInBlitz: false,
            };
          }
        }
      } else if (!blitzStarted) {
        // First 25s: Progressive monster cap (1 -> 2 -> 3 -> max 4) + bustling random Elves & Reindeer!
        const maxMonsters =
          elapsedSec < 6.0 ? 1 : elapsedSec < 12.5 ? 2 : elapsedSec < 19.0 ? 3 : 4;
        const targetFriendlies = elapsedSec < 6.0 ? 4 : 5;

        // Dwell duration gets brisker as countdown progresses so players must tap fast!
        const monsterHoldBase =
          elapsedSec < 6.0 ? 1.35 : elapsedSec < 13.0 ? 1.12 : elapsedSec < 19.0 ? 0.95 : 0.82;
        const friendlyHoldBase = 1.05;

        // Check spawns ~10 times per second for crisp organic window rotation
        if (elapsedSec - lastSpawnCheckSec >= 0.095) {
          lastSpawnCheckSec = elapsedSec;
          const activeMonsters = slots.filter(
            (s) => s.kind === 'monster' && (s.phase === 'rising' || s.phase === 'up' || s.phase === 'ducking')
          ).length;
          const activeFriendlies = slots.filter(
            (s) =>
              (s.kind === 'elf' || s.kind === 'reindeer') &&
              (s.phase === 'rising' || s.phase === 'up' || s.phase === 'ducking')
          ).length;

          if (activeMonsters < maxMonsters) {
            const wIdx = pickFreeWindow();
            if (wIdx >= 0) {
              slots[wIdx] = {
                kind: 'monster',
                phase: 'rising',
                anim: 0,
                holdLeftSec: monsterHoldBase + (rng() - 0.5) * 0.22,
                cooldownLeftSec: 0,
                splattedInBlitz: false,
              };
            }
          }

          if (activeFriendlies < targetFriendlies && rng() < 0.68) {
            const wIdx = pickFreeWindow();
            if (wIdx >= 0) {
              slots[wIdx] = {
                kind: rng() < 0.5 ? 'elf' : 'reindeer',
                phase: 'rising',
                anim: 0,
                holdLeftSec: friendlyHoldBase + rng() * 0.55,
                cooldownLeftSec: 0,
                splattedInBlitz: false,
              };
            }
          }
        }
      }

      // Advance window pop-up / hold / duck animations
      for (let i = 0; i < 14; i++) {
        const s = slots[i];
        if (s.phase === 'empty') {
          if (s.cooldownLeftSec > 0) s.cooldownLeftSec = Math.max(0, s.cooldownLeftSec - dtSec);
        } else if (s.phase === 'rising') {
          s.anim = Math.min(1, s.anim + dtSec * 7.2);
          if (s.anim >= 1) s.phase = 'up';
        } else if (s.phase === 'up') {
          s.holdLeftSec -= dtSec;
          if (s.holdLeftSec <= 0 && !blitzStarted) {
            s.phase = 'ducking';
          }
        } else if (s.phase === 'ducking') {
          s.anim = Math.max(0, s.anim - dtSec * 7.5);
          if (s.anim <= 0) {
            s.kind = null;
            s.phase = 'empty';
            s.cooldownLeftSec = 0.24 + rng() * 0.2;
          }
        } else if (s.phase === 'splatted') {
          s.holdLeftSec -= dtSec;
          s.anim = Math.max(0, s.anim - dtSec * 6.8);
          if (s.holdLeftSec <= 0 || s.anim <= 0) {
            s.kind = null;
            s.phase = 'empty';
            s.anim = 0;
            // During final 5s blitz, 0.16s splat + 0.84s cooldown = exact 1.0s respawn!
            s.cooldownLeftSec = blitzStarted ? 0.84 : 0.32 + rng() * 0.22;
          }
        }
      }

      // Advance flying snowballs
      for (let i = snowballs.length - 1; i >= 0; i--) {
        const sb = snowballs[i];
        sb.progress += dtSec * 8.8; // Crisp ~114ms snowball throw!
        if (sb.progress >= 1) {
          snowballs.splice(i, 1);
          if (sb.outcome === 'monster') {
            sfx.snowballSplatMonster();
            spawnSplatParticles(sb.targetX, sb.targetY, true);
            popups.push({
              x: sb.targetX,
              y: sb.targetY - 8,
              text: '+5',
              color: '#86efac',
              alpha: 1,
              vy: -56,
            });
          } else if (sb.outcome === 'friendly') {
            sfx.snowballHitFriendly();
            spawnSplatParticles(sb.targetX, sb.targetY, false);
            popups.push({
              x: sb.targetX,
              y: sb.targetY - 8,
              text: '-2',
              color: '#fca5a5',
              alpha: 1,
              vy: -48,
            });
          } else {
            spawnSplatParticles(sb.targetX, sb.targetY, false);
          }
        }
      }

      // Advance snow splat particles, popups & hand recoil
      handRecoil = Math.max(0, handRecoil - dtSec * 6.5);
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.x += b.vx * dtSec;
        b.y += b.vy * dtSec;
        b.vy += 340 * dtSec;
        b.alpha -= dtSec * 2.8;
        if (b.alpha <= 0) bursts.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.y += p.vy * dtSec;
        p.alpha -= dtSec * 1.45;
        if (p.alpha <= 0) popups.splice(i, 1);
      }

      reportScoreNow(false);

      // ==================== 2. RENDER APARTMENTS, WINDOW CHARACTERS & SNOWBALLS ====================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Fill sky & snowy ground margins cleanly for tall 9:20 mobile screens
      ctx.fillStyle = '#101d42';
      ctx.fillRect(0, 0, W, H * 0.5);
      ctx.fillStyle = '#9aa6d1';
      ctx.fillRect(0, H * 0.5, W, H * 0.5);

      if (bgImg.complete && bgImg.naturalWidth > 0) {
        ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
      }

      // Render characters popping up inside each clipped apartment window!
      for (let i = 0; i < 14; i++) {
        const s = slots[i];
        if (!s.kind || s.anim <= 0.01) continue;
        const wr = winRects[i];
        const sprite =
          s.kind === 'monster' ? monsterImg : s.kind === 'elf' ? elfImg : reindeerImg;

        ctx.save();
        ctx.beginPath();
        ctx.rect(wr.x, wr.y, wr.w, wr.h);
        ctx.clip();

        // Smooth pop-up from behind the snow-covered window sill
        const slideOffsetY = (1 - s.anim) * wr.h * 0.92;
        if (sprite.complete && sprite.naturalWidth > 0) {
          ctx.drawImage(sprite, wr.x, wr.y + slideOffsetY, wr.w, wr.h);
        }

        // White snow splat overlay on hit frame!
        if (s.phase === 'splatted') {
          ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
          ctx.beginPath();
          ctx.arc(wr.x + wr.w * 0.5, wr.y + wr.h * 0.52, wr.w * 0.36, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      // Render flying 3D snowballs!
      for (const sb of snowballs) {
        const t = Math.min(1, Math.max(0, sb.progress));
        const arcLift = Math.sin(t * Math.PI) * 38;
        const sx = sb.startX + (sb.targetX - sb.startX) * t;
        const sy = sb.startY + (sb.targetY - sb.startY) * t - arcLift;
        const rawRad = (28 - t * 14) * (W / 380);
        const safeRad = Math.max(6, Number.isFinite(rawRad) ? rawRad : 12);
        if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;

        ctx.save();
        const g = ctx.createRadialGradient(
          sx - safeRad * 0.3,
          sy - safeRad * 0.3,
          safeRad * 0.1,
          sx,
          sy,
          safeRad
        );
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.65, '#dbeafe');
        g.addColorStop(1, '#93c5fd');
        ctx.shadowColor = 'rgba(15, 23, 42, 0.45)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, safeRad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Render snowy burst particles
      for (const b of bursts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, b.alpha);
        ctx.fillStyle = b.tint;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Render floating +5 / -2 score popups
      for (const p of popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.font = '900 20px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }

      // Render Foreground 3D Santa Gloved Hand Holding Next Snowball at Bottom!
      if (handImg.complete && handImg.naturalWidth > 0) {
        const hw = Math.min(W * 0.46, 195);
        const hh = hw * (171 / 252);
        const bobY = Math.sin(nowPerf * 0.004) * 3;
        const hx = W * 0.18 + handRecoil * 8;
        const hy = H - hh + 8 - handRecoil * 18 + bobY;
        ctx.drawImage(handImg, hx, hy, hw, hh);
      }

      ctx.restore();
      rafId = requestAnimationFrame(stepFrame);
    };

    rafId = requestAnimationFrame(stepFrame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      if (!localFinished) {
        localFinished = true;
        reportScoreNow(true, false);
      }
    };
  }, [isPlayingActive, mg?.seed, mg?.gameDurationMs]);

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none touch-none overscroll-none border-2 border-amber-300/40 shadow-2xl ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none touch-none overscroll-none ${saboteurClass}`;

  return (
    <div className={containerClass}>
      {/* Interactive 60fps 4-Story Building + Snowball Throw Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none z-10 cursor-crosshair" />

      {/* TOP-LEFT HUD: Snowballs (∞) & Timer (Matching Reference Framing!) */}
      <div className="pointer-events-none absolute top-2.5 left-3 z-20 flex items-center gap-2">
        <div className="rounded-2xl bg-[#272b3a]/92 border-2 border-slate-300/55 px-3 py-1.5 shadow-xl flex items-center gap-2">
          <img
            src="/art/sniper-icon-snowball.png"
            alt="Snowballs"
            className="h-6 w-6 rounded-full object-cover shadow-sm"
          />
          <span className="font-display text-xl font-extrabold text-white leading-none">∞</span>
        </div>

        <div
          className={`rounded-2xl border-2 px-3 py-1.5 shadow-xl text-center ${
            isFinalBlitz
              ? 'bg-emerald-900/95 border-amber-300 animate-pulse'
              : 'bg-[#4e2d18]/92 border-[#9e6840]'
          }`}
        >
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/90">
            {isFinalBlitz ? 'BLITZ!' : 'TIME'}
          </div>
          <div
            className={`font-display text-lg font-extrabold leading-none tabular-nums ${
              secsLeft <= 5 ? 'text-amber-300' : 'text-white'
            }`}
          >
            {secsLeft}s
          </div>
        </div>
      </div>

      {/* TOP-RIGHT HUD: Rustic Wooden SCORE Sign (Matching Reference!) */}
      <div className="pointer-events-none absolute top-2.5 right-3 z-20">
        <div className="rounded-2xl bg-gradient-to-b from-[#693f22] to-[#462712] border-2 border-[#a87349] px-4 py-1.5 shadow-xl text-center min-w-[92px]">
          <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-amber-100/90">
            SCORE
          </div>
          <div
            className={`font-display text-2xl font-extrabold leading-none tabular-nums ${
              score < 0 ? 'text-rose-300' : 'text-white'
            }`}
          >
            {score}
          </div>
        </div>
      </div>

      {/* FINAL 5-SECOND ALL-WINDOW MONSTER BLITZ CALLOUT */}
      <AnimatePresence>
        {isPlayingActive && isFinalBlitz && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute top-15 inset-x-3 z-20 flex justify-center"
          >
            <div className="rounded-full bg-gradient-to-r from-emerald-600 via-green-500 to-emerald-600 border-2 border-amber-200 px-4 py-1 text-xs font-black uppercase tracking-wider text-white shadow-[0_0_24px_rgba(74,222,128,0.65)] flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5 text-amber-200" />
              FINAL 5s: SPLAT EVERY MONSTER!
              <Snowflake className="h-3.5 w-3.5 text-sky-100" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BOTTOM-RIGHT MINI TARGET LEGEND SIGN (Matching Reference Signpost Art!) */}
      {isPlayingActive && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-2xl bg-[#3c2415]/94 border-2 border-[#8c5a36] px-3 py-2 shadow-xl text-[10px] font-extrabold text-amber-100 space-y-1">
          <div className="flex items-center gap-1.5 text-emerald-300">
            <img
              src="/art/sniper-icon-monster.png"
              alt="Monster"
              className="h-5 w-5 rounded-md object-cover border border-emerald-400/50"
            />
            <span>Monster: +5</span>
          </div>
          <div className="flex items-center gap-1 text-rose-300">
            <img
              src="/art/sniper-icon-elf.png"
              alt="Elf"
              className="h-5 w-5 rounded-md object-cover border border-rose-400/40"
            />
            <img
              src="/art/sniper-icon-reindeer.png"
              alt="Reindeer"
              className="h-5 w-5 rounded-md object-cover border border-rose-400/40"
            />
            <span className="ml-0.5">Elf / Deer: -2</span>
          </div>
        </div>
      )}

      {/* RESULTS OVERLAY ON PHONE (Matching New Reference Art Icons!) */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="sniper-results"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-x-5 top-[22%] z-30 flex justify-center"
          >
            <div className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#693f22] via-[#4c2b15] to-[#341c0d] border-[3px] border-amber-300/85 px-6 py-5 text-center shadow-[0_24px_55px_rgba(0,0,0,0.82)]">
              <div className="mx-auto mb-2 flex items-center justify-center gap-2">
                <img
                  src="/art/icon-snowball-sniper.jpg"
                  alt="Snowball Sniper"
                  className="h-14 w-14 rounded-2xl object-cover border-2 border-amber-300 shadow-lg"
                />
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 mb-1.5">
                <Trophy className="h-3.5 w-3.5" />
                {mg.winnerId === myPlayerId
                  ? 'SHARPSHOOTER VICTORY!'
                  : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Wins!`}
              </div>

              <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200/85">
                FINAL SCORE
              </div>
              <div className="font-display text-5xl font-extrabold text-amber-300 tabular-nums my-1 flex items-center justify-center gap-2">
                <img
                  src="/art/sniper-icon-snowball.png"
                  alt="Snowball"
                  className="h-8 w-8 rounded-full object-cover shadow"
                />
                <span>{mg.scores[myPlayerId] ?? score}</span>
              </div>

              {/* Hit Breakdown with 3D Monster, Elf & Reindeer Art Icons */}
              <div className="mt-2 flex items-center justify-center gap-2.5 text-xs font-extrabold">
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-black/30 border border-emerald-400/40 px-2.5 py-1 text-emerald-300">
                  <img
                    src="/art/sniper-icon-monster.png"
                    alt="Monsters Hit"
                    className="h-5 w-5 rounded-md object-cover"
                  />
                  <span>×{monstersHitStat}</span>
                </div>
                <div className="inline-flex items-center gap-1 rounded-xl bg-black/30 border border-rose-400/35 px-2.5 py-1 text-rose-300">
                  <img
                    src="/art/sniper-icon-elf.png"
                    alt="Elf"
                    className="h-5 w-5 rounded-md object-cover"
                  />
                  <img
                    src="/art/sniper-icon-reindeer.png"
                    alt="Reindeer"
                    className="h-5 w-5 rounded-md object-cover"
                  />
                  <span>×{friendliesHitStat}</span>
                </div>
              </div>

              {!state.practiceMode && resultsSecsLeft > 0 && (
                <div className="mt-2.5 text-[10px] font-bold text-amber-200/80">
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
        gameId="snowball-sniper"
        send={send}
        customRules={SNIPER_RULES}
      />
    </div>
  );
}
