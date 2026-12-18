import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Clock, Trophy } from 'lucide-react';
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

const SHAKE_OFF_RULES = [
  {
    icon: '',
    iconSrc: '/art/ui/phone-icons/phone-portrait-shake.png',
    title: 'Shake Side-to-Side',
    desc: 'Shake your phone left & right to swing and ring the golden Christmas bell (+1 ring per shake)!',
  },
  {
    icon: '',
    iconSrc: '/art/slalom-bell.png',
    title: 'Backup Bell Button',
    desc: 'Can’t shake right now? Use the small backup bell button at the bottom of your screen!',
  },
  {
    icon: '',
    iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png',
    title: 'Most Rings in 15s Wins',
    desc: 'Watch the Host TV to see who takes the lead live! Highest total rings wins the gift steal!',
  },
];

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function ShakeOff({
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

  const [rings, setRings] = useState(0);
  const [secsLeft, setSecsLeft] = useState(15);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);
  const [needsIosPermission, setNeedsIosPermission] = useState(false);
  const [insecureHttpOnPhone, setInsecureHttpOnPhone] = useState(false);

  const ringTriggerRef = useRef<((source: 'sensor' | 'button', dirHint?: number) => void) | null>(
    null
  );

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  useEffect(() => {
    sfx.preloadBellSamples();
    setRings(0);
    setSecsLeft(15);
  }, [mg?.seed]);

  // Detect iOS DeviceMotion permission requirement & plain-HTTP LAN restriction on mobile browsers
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isTouchMobile = 'ontouchstart' in window && window.innerWidth < 1024;
    if (isTouchMobile && !window.isSecureContext) {
      setInsecureHttpOnPhone(true);
    }
    const dm = window.DeviceMotionEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    if (typeof dm?.requestPermission === 'function') {
      setNeedsIosPermission(true);
    }
  }, []);

  const requestMotionPermission = async () => {
    if (typeof window === 'undefined') return;
    const dm = window.DeviceMotionEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    const dor = window.DeviceOrientationEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    try {
      if (typeof dm?.requestPermission === 'function') {
        const res = await dm.requestPermission();
        if (res === 'granted') setNeedsIosPermission(false);
      }
      if (typeof dor?.requestPermission === 'function') {
        await dor.requestPermission().catch(() => {});
      }
    } catch {
      // Fallback button remains available
    }
  };

  // Attach motion & tilt sensors IMMEDIATELY on mount (even during Ready/3-2-1!)
  // so iOS Safari binds the granted listener right away and gravity baseline is calibrated before GO!
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let lpX = 0;
    let lpY = 0;
    let lpZ = 0;
    let prevAx = 0;
    let prevAy = 0;
    let prevAz = 0;
    let initialized = false;
    let lastSwingSign = 0;
    let lastTriggerPerf = 0;

    const onDeviceMotion = (e: DeviceMotionEvent) => {
      setNeedsIosPermission(false);
      const lin = e.acceleration;
      const grav = e.accelerationIncludingGravity;
      const raw = grav || lin;
      if (!raw) return;

      const ax = raw.x ?? 0;
      const ay = raw.y ?? 0;
      const az = raw.z ?? 0;

      if (!initialized) {
        lpX = ax;
        lpY = ay;
        lpZ = az;
        prevAx = ax;
        prevAy = ay;
        prevAz = az;
        initialized = true;
        return;
      }

      // Slow gravity low-pass (0.91) so normal 3-6Hz hand shakes pass through at full strength!
      lpX = 0.91 * lpX + 0.09 * ax;
      lpY = 0.91 * lpY + 0.09 * ay;
      lpZ = 0.91 * lpZ + 0.09 * az;

      // Prefer pure gravity-free acceleration if phone provides it with non-zero values
      const hasPureLin =
        lin && (Math.abs(lin.x ?? 0) > 0.05 || Math.abs(lin.y ?? 0) > 0.05 || Math.abs(lin.z ?? 0) > 0.05);
      const dx = hasPureLin ? (lin!.x ?? 0) : ax - lpX;
      const dy = hasPureLin ? (lin!.y ?? 0) : ay - lpY;
      const dz = hasPureLin ? (lin!.z ?? 0) : az - lpZ;

      const dynMag = Math.hypot(dx, dy, dz);
      const jerkMag = Math.hypot(ax - prevAx, ay - prevAy, az - prevAz);
      prevAx = ax;
      prevAy = ay;
      prevAz = az;

      const nowP = performance.now();
      // Responsive side-to-side reversal (3.0 m/s^2) OR general shake impulse (4.4 m/s^2) OR crisp wrist flick jerk (6.5 m/s^2)
      const dominantAxis = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
      const curSign = Math.sign(dominantAxis) || 1;

      if (Math.abs(dominantAxis) > 3.0 && curSign !== lastSwingSign && nowP - lastTriggerPerf > 85) {
        lastSwingSign = curSign;
        lastTriggerPerf = nowP;
        ringTriggerRef.current?.('sensor', curSign);
      } else if ((dynMag > 4.4 || jerkMag > 6.5) && nowP - lastTriggerPerf > 105) {
        lastSwingSign = -lastSwingSign || 1;
        lastTriggerPerf = nowP;
        ringTriggerRef.current?.('sensor', lastSwingSign);
      }
    };

    // Secondary gyroscope tilt-rocking fallback (in case accelerometer is throttled)
    let prevGamma: number | null = null;
    let prevOriPerf = 0;
    let lastTiltSign = 0;
    const onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.gamma === undefined) return;
      const nowP = performance.now();
      if (prevGamma !== null) {
        const dt = Math.max(0.01, (nowP - prevOriPerf) / 1000);
        const rateDegPerSec = (e.gamma - prevGamma) / dt;
        const sign = Math.sign(rateDegPerSec) || 1;
        if (Math.abs(rateDegPerSec) > 95 && sign !== lastTiltSign && nowP - lastTriggerPerf > 100) {
          lastTiltSign = sign;
          lastTriggerPerf = nowP;
          ringTriggerRef.current?.('sensor', sign);
        }
      }
      prevGamma = e.gamma;
      prevOriPerf = nowP;
    };

    window.addEventListener('devicemotion', onDeviceMotion);
    window.addEventListener('deviceorientation', onDeviceOrientation);
    return () => {
      window.removeEventListener('devicemotion', onDeviceMotion);
      window.removeEventListener('deviceorientation', onDeviceOrientation);
    };
  }, []);

  // Clock-skew-proof 15-second active match countdown
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
    const totalMs = mg?.gameDurationMs || 15000;
    const startedPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setSecsLeft(Math.ceil(rem / 1000));
    }, 120);
    return () => clearInterval(id);
  }, [isPlayingActive, mg?.gameDurationMs]);

  // Clock-skew-proof 10-second results countdown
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

  // MAIN 60FPS 3D GOLDEN BELL ANIMATION + ACCELEROMETER SHAKE ENGINE
  useEffect(() => {
    if (!isPlayingActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const W = Math.max(320, Math.round(rect.width));
    const H = Math.max(500, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    const totalDurationMs = mg?.gameDurationMs || 15000;
    const matchStartPerf = performance.now();
    let count = 0;
    let localFinished = false;
    let lastReportPerf = matchStartPerf;
    let lastReportedCount = 0;
    let lastButtonRingPerf = 0;
    let lastSensorRingPerf = 0;
    let nextSwingSign = 1;

    // Spring-driven 3D bell & clapper physics
    let bellAngle = 0;
    let bellVel = 0;
    let clapperAngle = 0;
    let clapperVel = 0;

    interface RingWave {
      side: -1 | 1;
      age: number;
    }
    interface SparkleNote {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
    }

    const waves: RingWave[] = [];
    const sparkles: SparkleNote[] = [];

    const pivotX = W * 0.5;
    const pivotY = H * 0.245;

    const registerRing = (source: 'sensor' | 'button', dirHint?: number) => {
      const nowP = performance.now();
      const elapsedMs = nowP - matchStartPerf;
      // Strictly stop accepting shakes/taps the instant the local 15.0s timer reaches 0:00!
      if (localFinished || elapsedMs >= totalDurationMs) {
        if (!localFinished) {
          localFinished = true;
          lastReportPerf = nowP;
          lastReportedCount = count;
          sendRef.current({
            type: 'mg-score',
            score: count,
            finished: true,
            statusText: `${count} ${count === 1 ? 'ring' : 'rings'}`,
          });
        }
        return;
      }

      // Rhythm cap (~5.5 rings/sec = 180ms) on backup button so real phone shaking stays king!
      if (source === 'button' && nowP - lastButtonRingPerf < 180) return;
      if (source === 'sensor' && nowP - lastSensorRingPerf < 88) return;

      if (source === 'button') lastButtonRingPerf = nowP;
      else lastSensorRingPerf = nowP;

      count += 1;
      setRings(count);
      sfx.christmasBellRing(count);

      const dir = (dirHint && Math.sign(dirHint) !== 0 ? Math.sign(dirHint) : nextSwingSign) as -1 | 1;
      nextSwingSign = (dir * -1) as -1 | 1;

      // Kick the heavy 3D golden bell & lagging brass clapper!
      bellVel = dir * 7.8;
      clapperVel = -dir * 11.5;

      waves.push({ side: dir, age: 0 });
      waves.push({ side: (dir * -1) as -1 | 1, age: 0.06 });

      for (let i = 0; i < 3; i++) {
        sparkles.push({
          x: pivotX + dir * (45 + Math.random() * 40),
          y: pivotY + 125 + (Math.random() - 0.5) * 45,
          vx: dir * (45 + Math.random() * 85),
          vy: -35 - Math.random() * 65,
          size: 3 + Math.random() * 3.5,
          alpha: 1,
        });
      }

      // In the final 2.5 seconds, send every single ring immediately with 0ms throttle!
      const inClosingStretch = totalDurationMs - elapsedMs <= 2500;
      if (inClosingStretch || nowP - lastReportPerf >= 130) {
        lastReportPerf = nowP;
        lastReportedCount = count;
        sendRef.current({
          type: 'mg-score',
          score: count,
          finished: false,
          statusText: `${count} ${count === 1 ? 'ring' : 'rings'}`,
        });
      }
    };

    ringTriggerRef.current = registerRing;

    let lastFramePerf = performance.now();
    let rafId = 0;
    let cancelled = false;

    const stepFrame = () => {
      if (cancelled) return;
      const nowPerf = performance.now();
      const dtSec = Math.min(0.035, Math.max(0.008, (nowPerf - lastFramePerf) / 1000));
      lastFramePerf = nowPerf;

      // Flush final exact ring count the instant local 15.0s hits 0:00!
      if (!localFinished && nowPerf - matchStartPerf >= totalDurationMs) {
        localFinished = true;
        lastReportPerf = nowPerf;
        lastReportedCount = count;
        sendRef.current({
          type: 'mg-score',
          score: count,
          finished: true,
          statusText: `${count} ${count === 1 ? 'ring' : 'rings'}`,
        });
      } else if (!localFinished && count !== lastReportedCount && nowPerf - lastReportPerf >= 150) {
        lastReportPerf = nowPerf;
        lastReportedCount = count;
        sendRef.current({
          type: 'mg-score',
          score: count,
          finished: false,
          statusText: `${count} ${count === 1 ? 'ring' : 'rings'}`,
        });
      }

      // Spring-damper bell swing physics
      bellVel += (-42 * bellAngle - 6.8 * bellVel) * dtSec;
      bellAngle = Math.max(-0.52, Math.min(0.52, bellAngle + bellVel * dtSec));

      clapperVel += (-65 * (clapperAngle - bellAngle * 0.4) - 7.5 * clapperVel) * dtSec;
      clapperAngle = Math.max(-0.68, Math.min(0.68, clapperAngle + clapperVel * dtSec));

      for (let i = waves.length - 1; i >= 0; i--) {
        waves[i].age += dtSec;
        if (waves[i].age > 0.36) waves.splice(i, 1);
      }
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const sp = sparkles[i];
        sp.x += sp.vx * dtSec;
        sp.y += sp.vy * dtSec;
        sp.alpha -= dtSec * 2.1;
        if (sp.alpha <= 0) sparkles.splice(i, 1);
      }

      // ==================== RENDER SNOW-DUSTED BEAM & 3D GOLDEN CHRISTMAS BELL ====================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const bellScale = Math.min(W / 370, H / 670);

      // 1. Rustic Angled Wooden Hanging Beam + Snow Cap at Top!
      ctx.save();
      ctx.translate(pivotX, pivotY - 12 * bellScale);
      ctx.rotate(-0.11);
      const beamW = W * 0.92;
      const beamH = 32 * bellScale;
      const woodGrad = ctx.createLinearGradient(0, -beamH / 2, 0, beamH / 2);
      woodGrad.addColorStop(0, '#7c4722');
      woodGrad.addColorStop(0.5, '#5b3114');
      woodGrad.addColorStop(1, '#3b1e0a');
      ctx.fillStyle = woodGrad;
      roundedRect(ctx, -beamW * 0.42, -beamH / 2, beamW, beamH, 8);
      ctx.fill();

      // Fluffy white snow drift resting along top of wooden beam
      ctx.fillStyle = '#eef4ff';
      roundedRect(ctx, -beamW * 0.4, -beamH / 2 - 7 * bellScale, beamW * 0.85, 12 * bellScale, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(186, 206, 242, 0.7)';
      roundedRect(ctx, -beamW * 0.4, -beamH / 2 + 1 * bellScale, beamW * 0.85, 4 * bellScale, 3);
      ctx.fill();

      // Wooden bracket peg holding bell ring
      ctx.fillStyle = '#4a260f';
      roundedRect(ctx, -11 * bellScale, beamH / 2 - 3, 22 * bellScale, 20 * bellScale, 5);
      ctx.fill();
      ctx.restore();

      // 2. White Acoustic Ring-Wave Arcs (( 🔔 )) Matching Reference!
      for (const wv of waves) {
        if (wv.age < 0) continue;
        const p = wv.age / 0.36;
        const alpha = Math.max(0, (1 - p) * 0.92);
        const radius = (98 + p * 44) * bellScale;
        const cx = pivotX;
        const cy = pivotY + 108 * bellScale;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = (4.5 - p * 2) * bellScale;
        ctx.lineCap = 'round';
        for (const offset of [0, 13 * bellScale]) {
          ctx.beginPath();
          if (wv.side === -1) {
            ctx.arc(cx, cy, radius + offset, Math.PI * 0.84, Math.PI * 1.16);
          } else {
            ctx.arc(cx, cy, radius + offset, -Math.PI * 0.16, Math.PI * 0.16);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Swinging 3D Golden Christmas Bell + Clapper + Pine Garland + Red Ribbon Bow!
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(bellAngle);

      // A. Dark interior bell mouth & swinging 3D golden clapper inside!
      const bellH = 178 * bellScale;
      const bellBotW = 178 * bellScale;
      const bellTopW = 78 * bellScale;

      // Shadowed interior ellipse at bottom of bell
      ctx.fillStyle = '#361c06';
      ctx.beginPath();
      ctx.ellipse(0, bellH - 6 * bellScale, bellBotW * 0.47, 24 * bellScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Swinging Clapper Rod & Gleaming Brass Sphere
      ctx.save();
      ctx.translate(0, bellH * 0.55);
      ctx.rotate(clapperAngle - bellAngle);
      ctx.strokeStyle = '#5c3409';
      ctx.lineWidth = 6 * bellScale;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 74 * bellScale);
      ctx.stroke();

      const clapR = 18 * bellScale;
      const clapY = 78 * bellScale;
      const clapGrad = ctx.createRadialGradient(
        -5 * bellScale,
        clapY - 5 * bellScale,
        2 * bellScale,
        0,
        clapY,
        clapR
      );
      clapGrad.addColorStop(0, '#fff7c2');
      clapGrad.addColorStop(0.45, '#f5b82e');
      clapGrad.addColorStop(1, '#8a5009');
      ctx.fillStyle = clapGrad;
      ctx.beginPath();
      ctx.arc(0, clapY, clapR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // B. Main 3D Spun-Gold Bell Dome & Flared Lip!
      const bellGrad = ctx.createLinearGradient(-bellBotW * 0.5, 0, bellBotW * 0.5, 0);
      bellGrad.addColorStop(0.0, '#9c6210');
      bellGrad.addColorStop(0.22, '#f3ba32');
      bellGrad.addColorStop(0.4, '#fff3a8'); // Rich specular vertical gleam!
      bellGrad.addColorStop(0.58, '#f6c036');
      bellGrad.addColorStop(0.84, '#b87614');
      bellGrad.addColorStop(1.0, '#784608');

      ctx.fillStyle = bellGrad;
      ctx.beginPath();
      // Top crown curve -> flared sides -> curved bottom rim
      ctx.moveTo(-bellTopW * 0.5, 22 * bellScale);
      ctx.quadraticCurveTo(0, -4 * bellScale, bellTopW * 0.5, 22 * bellScale);
      ctx.bezierCurveTo(
        bellTopW * 0.58,
        bellH * 0.54,
        bellBotW * 0.44,
        bellH * 0.78,
        bellBotW * 0.52,
        bellH - 12 * bellScale
      );
      ctx.quadraticCurveTo(0, bellH - 30 * bellScale, -bellBotW * 0.52, bellH - 12 * bellScale);
      ctx.bezierCurveTo(
        -bellBotW * 0.44,
        bellH * 0.78,
        -bellTopW * 0.58,
        bellH * 0.54,
        -bellTopW * 0.5,
        22 * bellScale
      );
      ctx.closePath();
      ctx.fill();

      // Decorative raised gold molding band near flared bell lip
      ctx.strokeStyle = 'rgba(255, 248, 196, 0.72)';
      ctx.lineWidth = 4 * bellScale;
      ctx.beginPath();
      ctx.quadraticCurveTo(0, bellH - 42 * bellScale, bellBotW * 0.47, bellH - 25 * bellScale);
      ctx.stroke();

      // Thick 3D Flared Rim Ring along front lip
      ctx.strokeStyle = '#ffd966';
      ctx.lineWidth = 7 * bellScale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-bellBotW * 0.51, bellH - 11 * bellScale);
      ctx.quadraticCurveTo(0, bellH - 28 * bellScale, bellBotW * 0.51, bellH - 11 * bellScale);
      ctx.stroke();

      // C. Lush Festive Pine Needle Sprigs at Crown of Bell!
      for (const side of [-1, 1] as const) {
        for (const ang of [0.25, 0.55, 0.85]) {
          ctx.save();
          ctx.translate(side * 8 * bellScale, 14 * bellScale);
          ctx.rotate(side * ang);
          ctx.fillStyle = ang > 0.5 ? '#1e6b34' : '#2d8a47';
          ctx.beginPath();
          ctx.ellipse(side * 28 * bellScale, 4 * bellScale, 28 * bellScale, 9 * bellScale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // D. Plush 3D Crimson-Red Holiday Bow on Top of the Bell!
      ctx.save();
      ctx.translate(0, 10 * bellScale);
      // Hanging ribbon tails
      for (const side of [-1, 1] as const) {
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.moveTo(side * 4 * bellScale, 4 * bellScale);
        ctx.lineTo(side * 24 * bellScale, 34 * bellScale);
        ctx.lineTo(side * 10 * bellScale, 36 * bellScale);
        ctx.closePath();
        ctx.fill();
      }
      // Left & right plump bow loops
      for (const side of [-1, 1] as const) {
        ctx.save();
        ctx.translate(side * 22 * bellScale, -2 * bellScale);
        ctx.rotate(side * -0.22);
        const bowGrad = ctx.createLinearGradient(0, -16 * bellScale, 0, 16 * bellScale);
        bowGrad.addColorStop(0, '#f87171');
        bowGrad.addColorStop(0.45, '#dc2626');
        bowGrad.addColorStop(1, '#991b1b');
        ctx.fillStyle = bowGrad;
        roundedRect(ctx, -20 * bellScale, -14 * bellScale, 40 * bellScale, 26 * bellScale, 9 * bellScale);
        ctx.fill();
        ctx.restore();
      }
      // Center knot
      ctx.fillStyle = '#ef4444';
      roundedRect(ctx, -9 * bellScale, -11 * bellScale, 18 * bellScale, 20 * bellScale, 6 * bellScale);
      ctx.fill();
      ctx.restore();

      ctx.restore(); // end bell transform

      // 4. Golden Shimmer Sparkles
      for (const sp of sparkles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.alpha);
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(stepFrame);
    };

    rafId = requestAnimationFrame(stepFrame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      ringTriggerRef.current = null;
      if (!localFinished && count !== lastReportedCount) {
        sendRef.current({
          type: 'mg-score',
          score: count,
          finished: false,
          statusText: `${count} ${count === 1 ? 'ring' : 'rings'}`,
        });
      }
    };
  }, [isPlayingActive, mg?.seed, mg?.gameDurationMs]);

  const formattedTime = `0:${String(secsLeft).padStart(2, '0')}`;

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none border-2 border-amber-300/40 shadow-2xl ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none ${saboteurClass}`;

  return (
    <div className={containerClass}>
      {/* Cozy 3D Snowy Village Night Backdrop */}
      <img
        src="/art/shake-off-bg.jpg"
        alt="The Shake Off Snowy Village"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Live 60fps Swinging 3D Golden Bell Canvas */}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full z-10" />

      {/* TOP SNOW-DUSTED WOODEN PLAQUES: SCORE & TIMER (Matching Reference!) */}
      <div className="pointer-events-none absolute top-3 inset-x-3.5 z-20 flex items-start justify-between gap-2">
        {/* Rustic Wood Score Sign */}
        <div className="relative rounded-2xl bg-gradient-to-b from-[#6f4121] to-[#4a2810] border-2 border-[#9c6438] px-5 py-2 shadow-[0_8px_20px_rgba(0,0,0,0.65)] text-center min-w-[116px]">
          <div className="absolute -top-1.5 inset-x-2 h-2.5 rounded-full bg-[#eef5ff] shadow-sm" />
          <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-200/90 mt-0.5">
            SCORE
          </div>
          <div className="font-display text-3xl font-extrabold leading-none text-white drop-shadow tabular-nums">
            {rings}
          </div>
        </div>

        {/* Rustic Wood Timer Sign */}
        <div className="relative rounded-2xl bg-gradient-to-b from-[#6f4121] to-[#4a2810] border-2 border-[#9c6438] px-3.5 py-2 shadow-[0_8px_20px_rgba(0,0,0,0.65)] flex items-center gap-1.5 mt-1">
          <div className="absolute -top-1.5 inset-x-2 h-2 rounded-full bg-[#eef5ff]" />
          <Clock className="h-4 w-4 text-amber-200" />
          <span
            className={`font-display text-xl font-extrabold tabular-nums ${
              secsLeft <= 4 ? 'text-rose-300 animate-pulse' : 'text-white'
            }`}
          >
            {formattedTime}
          </span>
        </div>
      </div>

      {/* LOWER WOODEN INSTRUCTION PLAQUE + COMPACT BACKUP SHAKE BUTTON */}
      {isPlayingActive && (
        <div className="absolute bottom-4 inset-x-4 z-30 flex flex-col items-center gap-2.5">
          {insecureHttpOnPhone && (
            <div className="rounded-xl bg-amber-950/90 border border-amber-300/70 px-3 py-1 text-[10px] font-bold text-amber-200 text-center">
              ⚠️ Mobile browsers block shake sensors on http:// — open the https:// tunnel link on your phone!
            </div>
          )}
          {needsIosPermission && !insecureHttpOnPhone && (
            <button
              type="button"
              onClick={requestMotionPermission}
              className="rounded-full bg-amber-400 px-4 py-1.5 text-xs font-extrabold text-amber-950 shadow-lg"
            >
              Tap Once to Enable iPhone Motion Sensor
            </button>
          )}

          {/* Tilted Rustic Wooden Sign Matching Reference */}
          <div className="pointer-events-none -rotate-1 rounded-2xl bg-gradient-to-b from-[#6f4121] to-[#48260f] border-2 border-[#9c6438] px-5 py-2.5 shadow-[0_10px_24px_rgba(0,0,0,0.65)] text-center">
            <div className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wider text-amber-100 drop-shadow">
              SHAKE YOUR PHONE TO RING THE BELL!
            </div>
          </div>

          {/* Compact Backup Bell Button at the Bottom (in case shaking isn't an option!) */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              ringTriggerRef.current?.('button');
            }}
            onClick={() => {
              ringTriggerRef.current?.('button');
            }}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-[#5d3519] to-[#3b1f0c] hover:brightness-110 active:scale-95 border-2 border-amber-300/65 px-5 py-2.5 text-xs font-extrabold text-amber-100 shadow-[0_6px_16px_rgba(0,0,0,0.6)] touch-manipulation transition"
          >
            <Bell className="h-4 w-4 text-amber-300" />
            <span>Tap to Ring Bell (Backup)</span>
          </button>
        </div>
      )}

      {/* TIME'S UP! SNOW-CAPPED WOODEN RESULTS BOARD (Matching Panel 3 of Reference!) */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="shake-off-results"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-x-5 top-[22%] z-30 flex justify-center"
          >
            <div className="relative w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#6b3e1f] via-[#532e15] to-[#3c200d] border-[3px] border-[#a46b3d] px-6 py-5 text-center shadow-[0_24px_55px_rgba(0,0,0,0.82)]">
              {/* Fluffy Snow Cap */}
              <div className="absolute -top-3 inset-x-3 h-5 rounded-full bg-[#eef5ff] border-b-2 border-[#c5d6f2] shadow" />

              <div className="font-display text-2xl font-extrabold uppercase tracking-wider text-white drop-shadow mt-1">
                TIME&apos;S UP!
              </div>

              <div className="mt-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200/85">
                YOUR TOTAL RINGS
              </div>
              <div className="font-display text-5xl font-extrabold text-amber-300 drop-shadow-[0_0_18px_rgba(251,191,36,0.5)] tabular-nums my-1">
                {mg.scores[myPlayerId] ?? rings}
              </div>

              <div
                className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold ${
                  mg.winnerId === myPlayerId
                    ? 'bg-emerald-500/30 border border-emerald-300 text-emerald-100'
                    : 'bg-black/35 border border-white/15 text-amber-100'
                }`}
              >
                <Trophy className="h-3.5 w-3.5 text-amber-300" />
                {mg.winnerId === myPlayerId
                  ? 'YOU WON THE SHAKE OFF!'
                  : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Won!`}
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
        gameId="shake-off"
        send={send}
        customRules={SHAKE_OFF_RULES}
        onBeforeReady={requestMotionPermission}
      />
    </div>
  );
}
