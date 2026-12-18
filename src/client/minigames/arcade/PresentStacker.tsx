import { useEffect, useRef, useState } from 'react';
import Matter from 'matter-js';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowDown, Trophy, Sparkles } from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';

interface Props {
  state: RoomState;
  mg: MiniGameState | null; // null while in 7s 'game-announce' Bonus Card window!
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

interface GiftStyle {
  id: string;
  bg: string;
  bgDark: string;
  ribbon: string;
  pattern: 'trees' | 'stripes' | 'stars' | 'dots' | 'plaid' | 'ivory';
}

interface GiftSpec {
  sizeLabel: 'XS' | 'S' | 'M' | 'L' | 'W';
  wRatio: number; // fraction of canvas width
  hRatio: number; // fraction of canvas height
  style: GiftStyle;
}

const GIFT_STYLES: GiftStyle[] = [
  { id: 'trees', bg: '#3f6e33', bgDark: '#2b4d22', ribbon: '#d92626', pattern: 'trees' },
  { id: 'stripes', bg: '#d93829', bgDark: '#9e2116', ribbon: '#4ea843', pattern: 'stripes' },
  { id: 'stars', bg: '#2563b0', bgDark: '#19447a', ribbon: '#f5b82e', pattern: 'stars' },
  { id: 'dots', bg: '#5a8f35', bgDark: '#3d6323', ribbon: '#e03131', pattern: 'dots' },
  { id: 'plaid', bg: '#b82525', bgDark: '#7d1515', ribbon: '#f2c94c', pattern: 'plaid' },
  { id: 'ivory', bg: '#f4ece1', bgDark: '#d6c8b4', ribbon: '#c92a2a', pattern: 'ivory' },
];

const SIZE_PRESETS: Array<{
  sizeLabel: GiftSpec['sizeLabel'];
  wRatio: number;
  hRatio: number;
  weight: number;
}> = [
  { sizeLabel: 'XS', wRatio: 0.092, hRatio: 0.046, weight: 28 }, // 28% tiny gift
  { sizeLabel: 'S', wRatio: 0.112, hRatio: 0.05, weight: 37 }, // 37% small gift (65% small/tiny total!)
  { sizeLabel: 'M', wRatio: 0.142, hRatio: 0.054, weight: 23 }, // 23% medium gift
  { sizeLabel: 'L', wRatio: 0.175, hRatio: 0.058, weight: 8 }, // 8% large gift
  { sizeLabel: 'W', wRatio: 0.19, hRatio: 0.046, weight: 4 }, // 4% wide flat gift
];

const TOTAL_SIZE_WEIGHT = SIZE_PRESETS.reduce((acc, s) => acc + s.weight, 0);

function pickWeightedSize(rng: () => number) {
  let roll = rng() * TOTAL_SIZE_WEIGHT;
  for (const preset of SIZE_PRESETS) {
    roll -= preset.weight;
    if (roll <= 0) return preset;
  }
  return SIZE_PRESETS[1];
}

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

function generateGiftQueue(seed: number, count = 80): GiftSpec[] {
  const rng = mulberry32(seed || 12345);
  const out: GiftSpec[] = [];
  for (let i = 0; i < count; i++) {
    // First box starts as Medium, then the NEXT queue heavily favors Small & Extra-Small presents!
    const sz = i === 0 ? SIZE_PRESETS[2] : pickWeightedSize(rng);
    const styleIdx = (i + Math.floor(rng() * GIFT_STYLES.length)) % GIFT_STYLES.length;
    out.push({
      sizeLabel: sz.sizeLabel,
      wRatio: sz.wRatio,
      hRatio: sz.hRatio,
      style: GIFT_STYLES[styleIdx],
    });
  }
  return out;
}

function roundedRectPath(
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

function draw3DPresent(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: GiftStyle,
  withBow = false
) {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(4.5, w * 0.065);
  const lidH = Math.max(6, h * 0.28);
  const lidOverhang = Math.max(1.5, Math.min(3.5, w * 0.028));

  ctx.save();

  // 1. Lower 3D Box Body (side-lit shading for strong 3D depth with dead-flat bottom)
  const bodyTop = -hh + lidH * 0.55;
  const bodyH = h - lidH * 0.55;
  const sideGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
  sideGrad.addColorStop(0, style.bg);
  sideGrad.addColorStop(0.22, style.bg);
  sideGrad.addColorStop(0.75, style.bgDark);
  sideGrad.addColorStop(1, style.bgDark);

  ctx.save();
  roundedRectPath(ctx, -hw, bodyTop, w, bodyH, r);
  ctx.fillStyle = sideGrad;
  ctx.fill();
  ctx.clip();

  if (style.pattern === 'stripes') {
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = Math.max(3, w * 0.085);
    for (let x = -w; x < w * 1.5; x += w * 0.24) {
      ctx.beginPath();
      ctx.moveTo(x, -hh - 4);
      ctx.lineTo(x - h, hh + 4);
      ctx.stroke();
    }
  } else if (style.pattern === 'dots') {
    ctx.fillStyle = 'rgba(255,250,225,0.68)';
    const step = Math.max(10, w * 0.24);
    for (let x = -hw + step * 0.45; x < hw; x += step) {
      for (let y = -hh + step * 0.45; y < hh; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style.pattern === 'stars') {
    ctx.fillStyle = '#fde047';
    const pts: Array<[number, number]> = [
      [-hw * 0.58, -hh * 0.15],
      [hw * 0.56, -hh * 0.12],
      [-hw * 0.48, hh * 0.48],
      [hw * 0.52, hh * 0.45],
    ];
    for (const [sx, sy] of pts) {
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style.pattern === 'trees') {
    ctx.fillStyle = 'rgba(225,248,220,0.68)';
    const pts: Array<[number, number]> = [
      [-hw * 0.55, hh * 0.02],
      [hw * 0.55, hh * 0.02],
      [-hw * 0.55, hh * 0.55],
      [hw * 0.55, hh * 0.55],
    ];
    for (const [tx, ty] of pts) {
      ctx.beginPath();
      ctx.moveTo(tx, ty - 5);
      ctx.lineTo(tx - 4.5, ty + 4);
      ctx.lineTo(tx + 4.5, ty + 4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style.pattern === 'plaid') {
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.34)';
    ctx.lineWidth = 2;
    for (let x = -hw + 8; x < hw; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x, hh);
      ctx.stroke();
    }
    for (let y = -hh + 8; y < hh; y += 12) {
      ctx.beginPath();
      ctx.moveTo(-hw, y);
      ctx.lineTo(hw, y);
      ctx.stroke();
    }
  }

  // Vertical & Horizontal Satin Ribbons across lower box body
  const ribW = Math.max(6, w * 0.16);
  ctx.fillStyle = style.ribbon;
  ctx.fillRect(-ribW / 2, bodyTop, ribW, bodyH);
  ctx.fillRect(-hw, -ribW * 0.25 + hh * 0.15, w, ribW * 0.72);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(-ribW / 2 + 1, bodyTop, Math.max(1.5, ribW * 0.24), bodyH);

  // Under-lid cast shadow & flat bottom ambient occlusion
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(-hw, -hh + lidH, w, Math.max(2.5, h * 0.08));
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(-hw, hh - 3.5, w, 3.5);
  ctx.restore();

  roundedRectPath(ctx, -hw, bodyTop, w, bodyH, r);
  ctx.strokeStyle = 'rgba(18, 10, 6, 0.48)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 2. Overhanging Sculpted 3D Box Lid (flat top face at y = -hh)
  const lidW = w + lidOverhang * 2;
  const lidGrad = ctx.createLinearGradient(-lidW / 2, -hh, lidW / 2, -hh + lidH);
  lidGrad.addColorStop(0, style.bg);
  lidGrad.addColorStop(0.65, style.bg);
  lidGrad.addColorStop(1, style.bgDark);
  ctx.save();
  roundedRectPath(ctx, -lidW / 2, -hh, lidW, lidH, Math.min(3.5, r));
  ctx.fillStyle = lidGrad;
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.fillRect(-lidW / 2, -hh, lidW, Math.max(2, lidH * 0.28));
  ctx.fillStyle = style.ribbon;
  ctx.fillRect(-ribW * 0.54, -hh, ribW * 1.08, lidH);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(-ribW * 0.54 + 1, -hh, Math.max(1.5, ribW * 0.25), lidH);
  ctx.restore();

  roundedRectPath(ctx, -lidW / 2, -hh, lidW, lidH, Math.min(3.5, r));
  ctx.strokeStyle = 'rgba(18, 10, 6, 0.5)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 3. Double-Loop 3D Bow (held & NEXT only so stacked boxes land 100% flat-on-flat!)
  if (withBow) {
    ctx.save();
    ctx.fillStyle = style.ribbon;
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(-7, -hh - 4, 7.5, 4.2, -0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(7, -hh - 4, 7.5, 4.2, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -hh - 3, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

const STACKER_RULES = [
  {
    icon: '',
    iconSrc: '/art/ui/game-kit/stacker-claw.png',
    title: 'Moving Crane & Drop Button',
    desc: 'Watch the claw glide across the top and tap DROP in the lower-right to release each gift!',
  },
  {
    icon: '',
    iconSrc: '/art/gifts/gift-box-2.png',
    title: 'Heavy Physics — Watch the Balance',
    desc: 'Presents land heavy with zero bounce, but overhang too far and they tip & roll right off the table!',
  },
  {
    icon: '',
    iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png',
    title: '25s or Shimmery Finish Line',
    desc: 'Hold the white shimmery finish line for 1.5s for an instant win, or stack highest in 25 seconds!',
  },
];

export function PresentStacker({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nextCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [heightPct, setHeightPct] = useState(0);
  const [boxCount, setBoxCount] = useState(0);
  const [finishHoldPct, setFinishHoldPct] = useState(0);
  const [secsLeft, setSecsLeft] = useState(25);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);
  const [dropCooldown, setDropCooldown] = useState(false);
  const [nextGiftIndex, setNextGiftIndex] = useState(1);

  const dropTriggerRef = useRef<(() => void) | null>(null);
  const queueRef = useRef<GiftSpec[]>(generateGiftQueue(mg?.seed || 777));
  const sendRef = useRef(send);
  sendRef.current = send;

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  // Rebuild deterministic queue whenever seed changes
  useEffect(() => {
    queueRef.current = generateGiftQueue(mg?.seed || 777);
    setHeightPct(0);
    setBoxCount(0);
    setFinishHoldPct(0);
    setSecsLeft(25);
    setDropCooldown(false);
    setNextGiftIndex(1);
  }, [mg?.seed]);

  // Draw the "NEXT" present preview icon whenever nextGiftIndex updates
  useEffect(() => {
    const c = nextCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const spec = queueRef.current[nextGiftIndex % queueRef.current.length];
    if (!spec) return;
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2 + 3);
    const pw = spec.wRatio * 205;
    const ph = spec.hRatio * 340;
    draw3DPresent(ctx, pw, ph, spec.style, true);
    ctx.restore();
  }, [nextGiftIndex, mg?.seed]);

  // Clock-skew-proof 25-second active match countdown
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
    const totalMs = mg?.gameDurationMs || 25000;
    const startedPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setSecsLeft(Math.ceil(rem / 1000));
    }, 150);
    return () => clearInterval(id);
  }, [isPlayingActive, mg?.gameDurationMs]);

  // Clock-skew-proof 10-second results countdown + victory fanfare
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

  // Keyboard support (Space / Down Arrow) for desktop testing
  useEffect(() => {
    if (!isPlayingActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowDown') {
        e.preventDefault();
        dropTriggerRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPlayingActive]);

  // MAIN MATTER.JS RIGID-BODY PHYSICS + CANVAS RENDER LOOP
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

    // Key workshop scene geometry calibrated to stacker-bg.jpg
    const railY = H * 0.095;
    const clawPivotY = H * 0.145;
    const finishLineY = H * 0.278; // White shimmery finish line right below crane & package!
    const tableSurfaceY = H * 0.695; // Exact flat top of oak plaid table!
    const tableLeftX = W * 0.135; // Drop-off left edge of table
    const tableRightX = W * 0.865; // Drop-off right edge of table
    const tableWidth = tableRightX - tableLeftX;
    const stackSpanPx = Math.max(120, tableSurfaceY - finishLineY);

    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 1.5, scale: 0.001 },
      positionIterations: 12,
      velocityIterations: 10,
    });

    // Sturdy flat tabletop collider (open air beyond left/right edges so rolling boxes plummet off!)
    const tableBody = Matter.Bodies.rectangle(
      (tableLeftX + tableRightX) / 2,
      tableSurfaceY + 18,
      tableWidth,
      36,
      {
        isStatic: true,
        friction: 0.92,
        frictionStatic: 1.0,
        restitution: 0.0,
        slop: 0.01,
      }
    );
    Matter.World.add(engine.world, tableBody);

    interface BoxMeta {
      body: Matter.Body;
      w: number;
      h: number;
      style: GiftStyle;
      droppedAt: number;
      landedPlayed: boolean;
      fellOffPlayed: boolean;
    }

    const boxes: BoxMeta[] = [];

    // Impact sound listener for heavy non-bouncy thud when landing on table or another gift!
    Matter.Events.on(engine, 'collisionStart', (ev) => {
      for (const pair of ev.pairs) {
        const hit = boxes.find((b) => b.body === pair.bodyA || b.body === pair.bodyB);
        if (hit && !hit.landedPlayed) {
          hit.landedPlayed = true;
          sfx.boxThud(hit.w / (W * 0.15));
        }
      }
    });

    // Overhead crane sweep (~1.18s across the top of the screen)
    const centerX = W * 0.5;
    const sweepAmpX = W * 0.31; // Sweeps smoothly from 0.19W to 0.81W across the tabletop!
    const omegaRadPerSec = 2.655;
    let craneElapsedSec = 0;
    let clawX = centerX;
    let clawVelPxPerSec = sweepAmpX * omegaRadPerSec;

    let currentIdx = 0;
    let holdingGift = true;
    let clawOpenAmt = 0; // 0 = closed holding box, 1 = open dropped
    let reloadAtPerf = 0;
    setDropCooldown(false);
    setNextGiftIndex(1);

    // Finish line 1.5s hold state & server telemetry
    let finishHoldMs = 0;
    let lastHoldChimeStep = 0;
    let wonSent = false;
    let lastReportPerf = performance.now();
    let lastReportedScore = 0;

    dropTriggerRef.current = () => {
      const nowPerf = performance.now();
      if (!holdingGift || wonSent || nowPerf < reloadAtPerf) return;

      const spec = queueRef.current[currentIdx % queueRef.current.length];
      const bw = Math.round(spec.wRatio * W);
      const bh = Math.round(spec.hRatio * H);
      const spawnY = clawPivotY + 34 + bh / 2;

      const body = Matter.Bodies.rectangle(clawX, spawnY, bw, bh, {
        restitution: 0.0, // Heavy package — zero bounce!
        friction: 0.88,
        frictionStatic: 1.0,
        frictionAir: 0.012,
        density: 0.006,
        slop: 0.01,
      });
      // Gentle carry drift from crane + immediate downward release so box drops cleanly out of open claws
      const carryVx = Math.max(-0.45, Math.min(0.45, clawVelPxPerSec * 0.0022));
      Matter.Body.setVelocity(body, { x: carryVx, y: 1.6 });
      Matter.World.add(engine.world, body);

      boxes.push({
        body,
        w: bw,
        h: bh,
        style: spec.style,
        droppedAt: nowPerf,
        landedPlayed: false,
        fellOffPlayed: false,
      });

      sfx.clawRelease();
      holdingGift = false;
      clawOpenAmt = 1;
      reloadAtPerf = nowPerf + 460;
      setDropCooldown(true);

      currentIdx += 1;
      setNextGiftIndex(currentIdx + 1);
    };

    let lastFramePerf = performance.now();
    let rafId = 0;
    const clawImg = new Image();
    clawImg.src = '/art/ui/game-kit/stacker-claw.png';
    let cancelled = false;

    const stepFrame = () => {
      if (cancelled) return;
      const nowPerf = performance.now();
      const dtMs = Math.min(32, Math.max(8, nowPerf - lastFramePerf));
      lastFramePerf = nowPerf;
      const dtSec = dtMs / 1000;

      // 1. Gently Glide Crane Side-to-Side Across Top of Screen
      craneElapsedSec += dtSec;
      const phase = craneElapsedSec * omegaRadPerSec;
      clawX = centerX + Math.sin(phase) * sweepAmpX;
      clawVelPxPerSec = Math.cos(phase) * sweepAmpX * omegaRadPerSec;

      // Reload next gift into claw arms after 460ms
      if (!holdingGift && nowPerf >= reloadAtPerf && !wonSent) {
        holdingGift = true;
        clawOpenAmt = 0;
        setDropCooldown(false);
      } else if (!holdingGift) {
        const reloadProgress = Math.max(0, Math.min(1, 1 - (reloadAtPerf - nowPerf) / 460));
        clawOpenAmt = reloadProgress < 0.7 ? 1 : 1 - ((reloadProgress - 0.7) / 0.3) * 0.85;
      }

      // 2. Step Physics (sub-stepped 2x at fixed-safe delta for ultra-stable heavy stacking!)
      Matter.Engine.update(engine, dtMs / 2);
      Matter.Engine.update(engine, dtMs / 2);

      // 3. Evaluate Fallen Boxes, Tower Height, and 1.5s Finish-Line Hold!
      let minTopY = tableSurfaceY;
      let onTableCount = 0;

      for (let i = boxes.length - 1; i >= 0; i--) {
        const b = boxes[i];
        const pos = b.body.position;
        const vel = b.body.velocity;

        // Play fall-off sound when a box rolls past the table edge and drops below tabletop
        if (
          !b.fellOffPlayed &&
          pos.y > tableSurfaceY + 28 &&
          (pos.x < tableLeftX || pos.x > tableRightX)
        ) {
          b.fellOffPlayed = true;
          sfx.boxFallOff();
        }

        // Remove boxes that fell completely off the screen
        if (pos.y > H + 120) {
          Matter.World.remove(engine.world, b.body);
          boxes.splice(i, 1);
          continue;
        }

        // Count settled/supported boxes on the table (dropped >= 320ms ago, not in fast free-fall, above table)
        const ageMs = nowPerf - b.droppedAt;
        const speed = Math.hypot(vel.x, vel.y);
        if (
          ageMs > 320 &&
          pos.y < tableSurfaceY + 8 &&
          pos.x > tableLeftX - b.w * 0.45 &&
          pos.x < tableRightX + b.w * 0.45 &&
          Math.abs(vel.y) < 2.2 &&
          speed < 3.2
        ) {
          onTableCount += 1;
          const topEdgeY = b.body.bounds.min.y;
          if (topEdgeY < minTopY) {
            minTopY = topEdgeY;
          }
        }
      }

      const rawPct = Math.max(0, Math.min(100, Math.round(((tableSurfaceY - minTopY) / stackSpanPx) * 100)));
      setHeightPct(rawPct);
      setBoxCount(onTableCount);

      // Check 1.5-second continuous Finish-Line hold!
      const touchingFinishLine = minTopY <= finishLineY + 2 && onTableCount > 0;
      if (touchingFinishLine && !wonSent) {
        finishHoldMs += dtMs;
        const holdPct = Math.min(100, Math.round((finishHoldMs / 1500) * 100));
        setFinishHoldPct(holdPct);

        const chimeStep = Math.floor(holdPct / 25);
        if (chimeStep > lastHoldChimeStep) {
          lastHoldChimeStep = chimeStep;
          sfx.finishLineHoldTick(holdPct);
        }

        if (finishHoldMs >= 1500) {
          wonSent = true;
          sfx.fanfare();
          sendRef.current({
            type: 'mg-score',
            score: 1000 + onTableCount,
            finished: true,
            heightPct: 100,
            boxCount: onTableCount,
            statusText: `FINISH LINE! (${onTableCount} gifts)`,
          });
        }
      } else if (!wonSent) {
        if (finishHoldMs > 0) {
          finishHoldMs = 0;
          lastHoldChimeStep = 0;
          setFinishHoldPct(0);
        }
      }

      // Stream live height score to server every ~350ms when height/count changes
      const computedScore = rawPct * 10 + onTableCount;
      if (!wonSent && nowPerf - lastReportPerf > 350 && computedScore !== lastReportedScore) {
        lastReportPerf = nowPerf;
        lastReportedScore = computedScore;
        sendRef.current({
          type: 'mg-score',
          score: computedScore,
          finished: false,
          heightPct: rawPct,
          boxCount: onTableCount,
          statusText: `${rawPct}% High (${onTableCount} gifts)`,
        });
      }

      // ==================== 4. RENDER WORKSHOP CRANE, SHIMMERY LINE & PRESENTS ====================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // A. White Shimmery Finish Line right underneath the crane & carried package!
      const shimmerPulse = 0.65 + 0.35 * Math.sin(nowPerf * 0.008);
      ctx.save();
      ctx.shadowColor = touchingFinishLine ? '#4ade80' : '#ffffff';
      ctx.shadowBlur = touchingFinishLine ? 18 : 12 * shimmerPulse;
      ctx.strokeStyle = touchingFinishLine
        ? 'rgba(134, 239, 172, 0.96)'
        : `rgba(255, 255, 255, ${0.72 + 0.25 * shimmerPulse})`;
      ctx.lineWidth = touchingFinishLine ? 3.5 : 2.5;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -(nowPerf * 0.03);
      ctx.beginPath();
      ctx.moveTo(W * 0.08, finishLineY);
      ctx.lineTo(W * 0.92, finishLineY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Twinkling shimmer sparkles along the finish line
      for (let s = 0; s < 7; s++) {
        const sx = W * (0.14 + s * 0.12) + Math.sin(nowPerf * 0.003 + s) * 8;
        const sy = finishLineY + Math.cos(nowPerf * 0.005 + s * 1.7) * 3;
        const spAlpha = 0.4 + 0.6 * Math.abs(Math.sin(nowPerf * 0.006 + s * 1.3));
        ctx.fillStyle = `rgba(255, 253, 230, ${spAlpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Finish line pill label + 1.5s hold progress bar when touching!
      ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = touchingFinishLine ? '#86efac' : 'rgba(255,255,255,0.88)';
      ctx.textAlign = 'left';
      ctx.fillText(
        touchingFinishLine
          ? `HOLD IT! ${((1500 - finishHoldMs) / 1000).toFixed(1)}s TO WIN!`
          : 'FINISH LINE (HOLD 1.5s)',
        W * 0.09,
        finishLineY - 7
      );

      if (touchingFinishLine && finishHoldMs > 0) {
        const barW = W * 0.84;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(W * 0.08, finishLineY + 5, barW, 5);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(W * 0.08, finishLineY + 5, barW * Math.min(1, finishHoldMs / 1500), 5);
      }
      ctx.restore();

      // B. Overhead Brushed Steel Crane Beam
      const beamGrad = ctx.createLinearGradient(0, railY - 7, 0, railY + 7);
      beamGrad.addColorStop(0, '#94a3b8');
      beamGrad.addColorStop(0.5, '#475569');
      beamGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, railY - 6, W, 12);

      // Subtle vertical alignment guide from claw
      if (holdingGift) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(clawX, clawPivotY + 45);
        ctx.lineTo(clawX, tableSurfaceY);
        ctx.stroke();
        ctx.restore();
      }

      // C. Held Present Inside the Claw (drawn right before pincers so claws grip its sides!)
      const activeSpec = queueRef.current[currentIdx % queueRef.current.length];
      const activeW = Math.round(activeSpec.wRatio * W);
      const activeH = Math.round(activeSpec.hRatio * H);
      const heldCenterY = clawPivotY + 34 + activeH / 2;

      if (holdingGift) {
        ctx.save();
        ctx.translate(clawX, heldCenterY);
        draw3DPresent(ctx, activeW, activeH, activeSpec.style, true);
        ctx.restore();
      }

      // D. Painted 3D Workshop Crane Claw (or Articulated Vector Fallback)
      ctx.save();
      ctx.translate(clawX, railY);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-16, -9, 32, 18);
      const mastH = clawPivotY - railY;
      const yellowGrad = ctx.createLinearGradient(-12, 0, 12, 0);
      yellowGrad.addColorStop(0, '#fde047');
      yellowGrad.addColorStop(0.5, '#f59e0b');
      yellowGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = yellowGrad;
      ctx.fillRect(-8, 4, 16, mastH);

      if (clawImg.complete && clawImg.naturalWidth > 0) {
        const clawW = Math.max(72, activeW + 34);
        const clawH = 48;
        ctx.save();
        ctx.translate(0, mastH + 14);
        ctx.scale(1 + clawOpenAmt * 0.16, 1 - clawOpenAmt * 0.08);
        ctx.drawImage(clawImg, -clawW / 2, -clawH * 0.45, clawW, clawH);
        ctx.restore();
      } else {
        // Dark collar block + fallback articulated pincers while sprite loads
        ctx.fillStyle = '#1f2937';
        roundedRectPath(ctx, -17, mastH - 2, 34, 14, 4);
        ctx.fill();

        const spreadAngle = 0.14 + clawOpenAmt * 0.42;
        const gripHalfW = activeW * (0.52 + clawOpenAmt * 0.16);
        for (const side of [-1, 1] as const) {
          ctx.save();
          ctx.translate(side * 12, mastH + 6);
          ctx.rotate(side * -spreadAngle);
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(side * (gripHalfW - 6), 18);
          ctx.lineTo(side * (gripHalfW - 12), 44);
          ctx.stroke();

          ctx.fillStyle = '#111827';
          ctx.beginPath();
          ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();

      // E. Subtle edge highlight on tabletop drop-off limits
      ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.fillRect(tableLeftX, tableSurfaceY - 2, tableWidth, 2.5);

      // F. Render All Dropped Physics Presents!
      for (const b of boxes) {
        ctx.save();
        ctx.translate(b.body.position.x, b.body.position.y);
        ctx.rotate(b.body.angle);
        draw3DPresent(ctx, b.w, b.h, b.style, false);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(stepFrame);
    };

    rafId = requestAnimationFrame(stepFrame);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      Matter.World.clear(engine.world, false);
      Matter.Engine.clear(engine);
      dropTriggerRef.current = null;
    };
  }, [isPlayingActive, mg?.seed]);

  const rivalId = mg?.participantIds.find((id) => id !== myPlayerId);
  const rival = rivalId ? state.players[rivalId] : null;
  const rivalHeight = rivalId ? mg?.stackerHeights?.[rivalId] ?? 0 : 0;

  // Full-bleed edge-to-edge on portrait phones; centered crisp 9:16 Workshop Cabinet on PC/landscape!
  const stageBody = (
    <div
      className={
        embedded
          ? `relative w-full h-full rounded-3xl overflow-hidden select-none border-2 border-amber-300/40 shadow-2xl ${saboteurClass}`
          : `relative h-full w-full max-w-[calc(100dvh*0.5625)] sm:rounded-3xl overflow-hidden sm:border-x-2 sm:border-[#e6b164]/45 shadow-[0_24px_80px_rgba(0,0,0,0.9)] select-none ${saboteurClass}`
      }
    >
      {/* Cozy 3D Santa's Workshop Background */}
      <img
        src="/art/stacker-bg.jpg"
        alt="Santa's Gift Stacker Workshop"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Interactive Physics + Crane Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full pointer-events-none z-10" />

      {/* TOP-LEFT HUD: Chalkboard-Style Timer, Height & Rival Status */}
      <div className="pointer-events-none absolute top-2.5 left-3 z-20 flex items-center gap-2">
        <div className="rounded-2xl bg-[#1a1410]/90 border-2 border-[#a47545] px-3 py-1.5 shadow-xl backdrop-blur-sm">
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/85">
            TIME LEFT
          </div>
          <div
            className={`font-display text-xl font-extrabold leading-tight tabular-nums ${
              secsLeft <= 5 ? 'text-rose-400 animate-pulse' : 'text-amber-100'
            }`}
          >
            {secsLeft}s
          </div>
        </div>

        <div className="rounded-2xl bg-[#1a1410]/90 border-2 border-[#a47545] px-3 py-1.5 shadow-xl backdrop-blur-sm">
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-300">
            STACK HEIGHT
          </div>
          <div className="font-display text-xl font-extrabold leading-tight text-white tabular-nums">
            {heightPct}%{' '}
            <span className="text-[11px] font-bold text-amber-200/80">({boxCount} boxes)</span>
          </div>
        </div>

        {rival && (
          <div className="hidden xs:block rounded-2xl bg-[#1a1410]/85 border border-white/20 px-2.5 py-1.5 shadow-xl">
            <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/75">
              P{rival.playerNumber}
            </div>
            <div className="font-display text-base font-extrabold leading-tight text-amber-300 tabular-nums">
              {rivalHeight}%
            </div>
          </div>
        )}
      </div>

      {/* TOP-RIGHT HUD: Framed "NEXT" Present Preview Box (Matching Reference!) */}
      <div className="pointer-events-none absolute top-2.5 right-3 z-20 rounded-2xl bg-[#1c1f26]/92 border-[2.5px] border-[#c89656] px-2.5 py-1.5 shadow-[0_10px_24px_rgba(0,0,0,0.65)] text-center">
        <div className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-amber-100 leading-none mb-1">
          NEXT
        </div>
        <div className="rounded-xl bg-[#2a2f3a] border border-white/10 p-1 flex items-center justify-center">
          <canvas ref={nextCanvasRef} width={58} height={44} className="block" />
        </div>
      </div>

      {/* FINISH-LINE HOLD BANNER */}
      <AnimatePresence>
        {finishHoldPct > 0 && !isResults && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-x-4 top-[19%] z-20 flex justify-center"
          >
            <div className="rounded-full bg-emerald-600/90 border-2 border-amber-200 px-4 py-1 text-xs font-extrabold text-white shadow-lg flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" />
              Holding Finish Line! {finishHoldPct}%
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LOWER-RIGHT "DROP" ARCADE BUTTON (Clear of the Center Tabletop!) */}
      {isPlayingActive && (
        <div className="absolute bottom-4 right-4 z-30">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              dropTriggerRef.current?.();
            }}
            onClick={() => {
              dropTriggerRef.current?.();
            }}
            disabled={dropCooldown}
            aria-label="DROP PRESENT"
            className={`h-24 w-24 sm:h-26 sm:w-26 rounded-full border-4 flex flex-col items-center justify-center select-none touch-manipulation transition-all cursor-pointer ${
              dropCooldown
                ? 'bg-slate-700/80 border-slate-400/50 translate-y-1.5 opacity-70'
                : 'bg-gradient-to-b from-[#ff6b6b] via-[#ef4444] to-[#991b1b] border-amber-200 shadow-[0_8px_0_#691111,0_16px_30px_rgba(0,0,0,0.75),inset_0_4px_10px_rgba(255,255,255,0.45)] active:translate-y-1.5 active:shadow-[0_2px_0_#691111]'
            }`}
          >
            <ArrowDown className="h-7 w-7 text-amber-200 -mb-0.5 stroke-[3]" />
            <span className="font-sans text-lg font-black tracking-wider text-white drop-shadow">
              DROP
            </span>
          </button>
        </div>
      )}

      {/* RESULTS OVERLAY ON PHONE */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="stacker-results"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-x-4 top-[30%] z-30 flex justify-center"
          >
            <div
              className={`rounded-3xl border-2 px-6 py-4 text-center shadow-[0_20px_50px_rgba(0,0,0,0.78)] backdrop-blur-md ${
                mg.winnerId === myPlayerId
                  ? 'bg-gradient-to-b from-emerald-900/95 to-[#071f1b]/95 border-amber-300 gold-glow'
                  : 'bg-[#121c2d]/95 border-slate-300/65'
              }`}
            >
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/50 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 mb-1.5">
                <Trophy className="h-3.5 w-3.5" />
                {mg.winnerId === myPlayerId
                  ? 'YOU WON GIFT STACKER!'
                  : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Wins!`}
              </div>
              <div className="font-display text-3xl font-extrabold text-white">
                {heightPct >= 100 ? 'Finish Line Reached!' : `Peak Stack: ${heightPct}%`}
              </div>
              <div className="text-xs font-bold text-emerald-200 mt-0.5">
                {boxCount} {boxCount === 1 ? 'present' : 'presents'} balanced on the table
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
        gameId="present-stacker"
        send={send}
        customRules={STACKER_RULES}
      />
    </div>
  );

  if (embedded) return stageBody;

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-[#120905] flex items-center justify-center select-none">
      <img
        src="/art/stacker-bg.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30 blur-xl scale-110"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#081224]/45 via-transparent to-[#120905]/80" />
      {stageBody}
    </div>
  );
}
