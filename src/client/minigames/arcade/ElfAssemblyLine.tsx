import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame, Trophy } from 'lucide-react';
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

type BinColor = 'green' | 'red' | 'blue' | 'yellow';
type PackageColor = BinColor | 'black';

interface BinPalette {
  id: BinColor;
  label: string;
  body: string;
  bodyDark: string;
  rim: string;
  cavity: string;
  glow: string;
}

const BINS: BinPalette[] = [
  {
    id: 'green',
    label: 'GREEN',
    body: '#24a642',
    bodyDark: '#156928',
    rim: '#42cf62',
    cavity: '#0b3815',
    glow: 'rgba(74, 222, 128, 0.75)',
  },
  {
    id: 'red',
    label: 'RED',
    body: '#d9342c',
    bodyDark: '#8f1d18',
    rim: '#f55850',
    cavity: '#4a0c09',
    glow: 'rgba(248, 113, 113, 0.75)',
  },
  {
    id: 'blue',
    label: 'BLUE',
    body: '#2468e2',
    bodyDark: '#154094',
    rim: '#4b8cff',
    cavity: '#0a2152',
    glow: 'rgba(96, 165, 250, 0.75)',
  },
  {
    id: 'yellow',
    label: 'YELLOW',
    body: '#efc026',
    bodyDark: '#a37d0d',
    rim: '#ffe059',
    cavity: '#4d3904',
    glow: 'rgba(253, 224, 71, 0.78)',
  },
];

const PACKAGE_STYLES: Record<
  PackageColor,
  {
    boxTop: string;
    boxFront: string;
    boxSide: string;
    ribbon: string;
    ribbonShade: string;
    bow: string;
  }
> = {
  green: {
    boxTop: '#38c758',
    boxFront: '#249e3f',
    boxSide: '#176e2a',
    ribbon: '#f5f5f7',
    ribbonShade: '#d5d8de',
    bow: '#40cf60',
  },
  red: {
    boxTop: '#ef483f',
    boxFront: '#cc2f27',
    boxSide: '#8f1b16',
    ribbon: '#f5f5f7',
    ribbonShade: '#d5d8de',
    bow: '#f5544c',
  },
  blue: {
    boxTop: '#3e82f7',
    boxFront: '#2262d6',
    boxSide: '#153f91',
    ribbon: '#f5f5f7',
    ribbonShade: '#d5d8de',
    bow: '#4e8fff',
  },
  yellow: {
    boxTop: '#ffd642',
    boxFront: '#e3b31c',
    boxSide: '#a67f0b',
    ribbon: '#faf7ed',
    ribbonShade: '#ded8c5',
    bow: '#ffdc52',
  },
  black: {
    boxTop: '#2c303a',
    boxFront: '#191b22',
    boxSide: '#0d0e12',
    ribbon: '#ef4444',
    ribbonShade: '#991b1b',
    bow: '#dc2626',
  },
};

interface SpawnSpec {
  id: number;
  spawnSec: number;
  u: number; // 0..1 across full conveyor width (0..0.25=green, 0.25..0.5=red, 0.5..0.75=blue, 0.75..1=yellow)
  color: PackageColor;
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

/**
 * Deterministic per-match package schedule shared identically across all rivals for that match (`mg.seed`),
 * and completely randomized on the next match!
 * - 0–5s: Nicely spaced (~1.3s apart) so players easily grab & drag.
 * - 5–22s: Smoothly accelerates & packs closer together.
 * - 22–30s: Pure conveyor mayhem (~3–3.6 packages/sec across the full belt width)!
 */
function generateMatchSchedule(seed: number): SpawnSpec[] {
  const rng = mulberry32((seed || 54321) ^ 0x9e3779b9);
  const colors: BinColor[] = ['green', 'red', 'blue', 'yellow'];
  const out: SpawnSpec[] = [];

  let t = 0.25;
  let id = 1;
  let prevU = 0.5;

  while (t < 29.6 && out.length < 120) {
    let blackChance = 0.2;
    if (id <= 2) {
      blackChance = 0; // First 2 warmup boxes are colorful presents
    } else if (id === 3) {
      blackChance = 0.85; // Introduce a black dud box clearly during the calm 5s intro!
    } else if (t < 5) {
      blackChance = 0.16;
    } else if (t < 15) {
      blackChance = 0.2;
    } else if (t < 22) {
      blackChance = 0.23;
    } else {
      blackChance = 0.26;
    }

    const isBlack = rng() < blackChance;
    const color: PackageColor = isBlack ? 'black' : colors[Math.floor(rng() * colors.length)];

    // Continuous random position across full width of all 4 chutes, avoiding direct overlap on back-to-back spawns
    let u = 0.08 + rng() * 0.84;
    if (Math.abs(u - prevU) < 0.18) {
      u = ((u + 0.34 + rng() * 0.25 - 0.08) % 0.84) + 0.08;
    }
    prevU = u;

    out.push({ id, spawnSec: t, u, color });
    id += 1;

    // Interval between spawns shrinks from ~1.30s (0–5s) down to ~0.27s (23–30s mayhem!)
    let baseGap: number;
    if (t < 5.0) {
      baseGap = 1.25 + rng() * 0.18;
    } else if (t < 12.0) {
      const p = (t - 5.0) / 7.0; // 0..1
      baseGap = 1.1 - p * 0.42 + (rng() - 0.5) * 0.14;
    } else if (t < 21.0) {
      const p = (t - 12.0) / 9.0; // 0..1
      baseGap = 0.68 - p * 0.31 + (rng() - 0.5) * 0.1;
    } else {
      // 21s -> 30s PURE MAYHEM!
      const p = Math.min(1, (t - 21.0) / 5.0);
      baseGap = 0.36 - p * 0.09 + (rng() - 0.5) * 0.07;
    }
    t += Math.max(0.22, baseGap);
  }

  return out;
}

/** Belt speed (in normalized belt length `v` per second) as match progresses */
function getBeltSpeedVPerSec(elapsedSec: number): number {
  if (elapsedSec < 5) {
    return 0.255; // ~3.9s top-to-bottom calm intro
  }
  if (elapsedSec < 14) {
    const p = (elapsedSec - 5) / 9;
    return 0.255 + p * 0.145; // -> 0.40/s
  }
  if (elapsedSec < 22) {
    const p = (elapsedSec - 14) / 8;
    return 0.4 + p * 0.16; // -> 0.56/s
  }
  const p = Math.min(1, (elapsedSec - 22) / 4);
  return 0.56 + p * 0.1; // -> 0.66/s (~1.5s top-to-bottom mayhem!)
}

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

const BELT_SPRITE_IMGS: Partial<Record<PackageColor, HTMLImageElement>> = (() => {
  if (typeof Image === 'undefined') return {};
  const mk = (src: string) => {
    const im = new Image();
    im.src = src;
    return im;
  };
  return {
    green: mk('/art/toss-gift-green.png'),
    red: mk('/art/toss-gift-red.png'),
    blue: mk('/art/toss-gift-blue.png'),
    yellow: mk('/art/toss-gift-gold.png'),
    black: mk('/art/ui/game-kit/prop-bomb-3d.png'),
  };
})();

/** Draws a Pixar-style 3D Toy Gift Box or Dud Bomb matching reference! */
function draw3DConveyorGift(
  ctx: CanvasRenderingContext2D,
  size: number,
  color: PackageColor,
  grabbed = false
) {
  const sprite = BELT_SPRITE_IMGS[color];
  if (sprite && sprite.complete && sprite.naturalWidth > 0) {
    const drawSz = color === 'black' ? size * 1.12 : size * 1.08;
    ctx.save();
    // Contact / hover shadow
    ctx.fillStyle = grabbed ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, drawSz * 0.36 + (grabbed ? 8 : 3), drawSz * 0.4, drawSz * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    if (color === 'black') {
      ctx.shadowColor = 'rgba(239, 68, 68, 0.85)';
      ctx.shadowBlur = grabbed ? 18 : 11;
    } else if (grabbed) {
      ctx.shadowColor = 'rgba(253, 224, 71, 0.55)';
      ctx.shadowBlur = 12;
    }
    ctx.drawImage(sprite, -drawSz / 2, -drawSz / 2, drawSz, drawSz);
    ctx.restore();
    return;
  }

  const st = PACKAGE_STYLES[color];
  const w = size;
  const h = size * 0.88;
  const hw = w / 2;
  const hh = h / 2;
  const lidH = h * 0.24;
  const lidOverhang = Math.max(2, w * 0.045);

  ctx.save();

  // Contact / hover drop shadow
  ctx.fillStyle = grabbed ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.34)';
  roundedRect(
    ctx,
    -hw + (grabbed ? 4 : 2),
    -hh + (grabbed ? 12 : 6),
    w,
    h,
    Math.max(4, w * 0.09)
  );
  ctx.fill();

  // Warning aura on Black dud boxes so players spot them immediately during mayhem!
  if (color === 'black') {
    ctx.save();
    ctx.shadowColor = 'rgba(239, 68, 68, 0.75)';
    ctx.shadowBlur = grabbed ? 16 : 10;
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
    ctx.lineWidth = 2;
    roundedRect(ctx, -hw - 2, -hh - 2, w + 4, h + 4, Math.max(5, w * 0.1));
    ctx.stroke();
    ctx.restore();
  }

  // Lower box body
  const bodyGrad = ctx.createLinearGradient(-hw, -hh + lidH, hw, hh);
  bodyGrad.addColorStop(0, st.boxFront);
  bodyGrad.addColorStop(1, st.boxSide);
  ctx.fillStyle = bodyGrad;
  roundedRect(ctx, -hw, -hh + lidH * 0.7, w, h - lidH * 0.7, Math.max(4, w * 0.08));
  ctx.fill();

  // Vertical center ribbon on lower body
  const ribW = Math.max(5, w * 0.17);
  ctx.fillStyle = st.ribbonShade;
  ctx.fillRect(-ribW / 2, -hh + lidH * 0.7, ribW, h - lidH * 0.7);

  // Under-lid shadow strip
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(-hw, -hh + lidH, w, Math.max(2, h * 0.05));

  // Overhanging 3D Box Lid
  const lidW = w + lidOverhang * 2;
  const lidGrad = ctx.createLinearGradient(-lidW / 2, -hh, lidW / 2, -hh + lidH);
  lidGrad.addColorStop(0, st.boxTop);
  lidGrad.addColorStop(1, st.boxFront);
  ctx.fillStyle = lidGrad;
  roundedRect(ctx, -lidW / 2, -hh, lidW, lidH, Math.max(3, w * 0.07));
  ctx.fill();

  // Lid top highlight
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  roundedRect(ctx, -lidW / 2 + 2, -hh + 1.5, lidW - 4, Math.max(2, lidH * 0.25), 2);
  ctx.fill();

  // Vertical ribbon over lid
  ctx.fillStyle = st.ribbon;
  ctx.fillRect(-ribW * 0.54, -hh, ribW * 1.08, lidH);

  // Sculpted 3D Double-Loop Bow on top!
  const bowY = -hh - Math.max(2, size * 0.03);
  const loopRx = Math.max(6, w * 0.19);
  const loopRy = Math.max(3.5, h * 0.1);
  ctx.fillStyle = st.bow;
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 1.2;

  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.translate(dir * loopRx * 0.72, bowY);
    ctx.rotate(dir * 0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, loopRx, loopRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Inner bow crease
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, loopRx * 0.45, loopRy * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Center bow knot
  ctx.fillStyle = st.ribbon;
  roundedRect(ctx, -ribW * 0.42, bowY - loopRy * 0.65, ribW * 0.84, loopRy * 1.35, 3);
  ctx.fill();

  // Bold "✕" hazard badge on Black packages so nobody confuses them with Blue!
  if (color === 'black') {
    const cx = 0;
    const cy = hh * 0.24;
    const r = Math.max(7, w * 0.17);
    ctx.fillStyle = '#111318';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = Math.max(2, w * 0.045);
    ctx.lineCap = 'round';
    const d = r * 0.48;
    ctx.beginPath();
    ctx.moveTo(cx - d, cy - d);
    ctx.lineTo(cx + d, cy + d);
    ctx.moveTo(cx + d, cy - d);
    ctx.lineTo(cx - d, cy + d);
    ctx.stroke();
  }

  ctx.restore();
}

/** Draws one of the 4 3D Molded Colored Chutes/Bins at the bottom of the conveyor! */
function draw3DChuteBin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bin: BinPalette,
  isHighlighted: boolean,
  flashState: { type: 'good' | 'zero' | 'bad'; alpha: number } | null
) {
  ctx.save();
  const bounceY = flashState ? -flashState.alpha * (flashState.type === 'good' ? 6 : 3) : 0;
  ctx.translate(x, y + bounceY);

  const rimH = Math.max(18, h * 0.24);
  const inset = Math.max(6, w * 0.095);

  if (isHighlighted) {
    ctx.shadowColor = bin.glow;
    ctx.shadowBlur = 18;
  }

  // 1. Front 3D tapered bin body
  const frontGrad = ctx.createLinearGradient(0, rimH, 0, h);
  frontGrad.addColorStop(0, bin.body);
  frontGrad.addColorStop(1, bin.bodyDark);
  ctx.fillStyle = frontGrad;
  ctx.beginPath();
  ctx.moveTo(2, rimH - 3);
  ctx.lineTo(w - 2, rimH - 3);
  ctx.lineTo(w - 6, h);
  ctx.lineTo(6, h);
  ctx.closePath();
  ctx.fill();

  // 2. Top 3D beveled rectangular bin rim
  ctx.fillStyle = bin.rim;
  roundedRect(ctx, 0, 0, w, rimH, 7);
  ctx.fill();

  // 3. Dark recessed interior chute opening (gifts drop inside here!)
  ctx.fillStyle = bin.cavity;
  roundedRect(ctx, inset, 4, w - inset * 2, rimH - 8, 4);
  ctx.fill();

  // Rim inner bevel highlight
  ctx.strokeStyle = isHighlighted ? '#ffffff' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = isHighlighted ? 2.4 : 1.2;
  roundedRect(ctx, 1, 1, w - 2, rimH - 2, 6);
  ctx.stroke();

  // 4. Crisp White Gift-Box Icon on front of bin (matching reference image!)
  const iconCx = w / 2;
  const iconCy = rimH + (h - rimH) * 0.54;
  const iw = Math.min(w * 0.38, (h - rimH) * 0.52);
  const ih = iw * 0.84;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = Math.max(2, iw * 0.09);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  roundedRect(ctx, iconCx - iw / 2, iconCy - ih * 0.35, iw, ih * 0.85, 3);
  ctx.stroke();
  // Vertical & horizontal cross lines
  ctx.beginPath();
  ctx.moveTo(iconCx, iconCy - ih * 0.35);
  ctx.lineTo(iconCx, iconCy + ih * 0.5);
  ctx.moveTo(iconCx - iw / 2, iconCy + ih * 0.05);
  ctx.lineTo(iconCx + iw / 2, iconCy + ih * 0.05);
  ctx.stroke();
  // Two cute bow loops on top of icon
  ctx.beginPath();
  ctx.ellipse(iconCx - iw * 0.18, iconCy - ih * 0.5, iw * 0.17, ih * 0.13, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(iconCx + iw * 0.18, iconCy - ih * 0.5, iw * 0.17, ih * 0.13, 0.3, 0, Math.PI * 2);
  ctx.stroke();

  // 5. Flash feedback overlay (+1 emerald glow, -1 crimson flash)
  if (flashState && flashState.alpha > 0.02) {
    ctx.fillStyle =
      flashState.type === 'good'
        ? `rgba(134, 239, 172, ${flashState.alpha * 0.45})`
        : flashState.type === 'bad'
          ? `rgba(248, 113, 113, ${flashState.alpha * 0.6})`
          : `rgba(226, 232, 240, ${flashState.alpha * 0.28})`;
    roundedRect(ctx, 0, 0, w, h, 7);
    ctx.fill();
  }

  ctx.restore();
}

const ELF_ASSEMBLY_RULES = [
  {
    icon: '',
    iconSrc: '/art/gifts/gift-box-1.png',
    title: 'Drag Presents to Matching Chutes',
    desc: 'Press & drag Green, Red, Blue, and Yellow presents to their matching bin (+1 pt). Wrong bin = 0 pts!',
  },
  {
    icon: '',
    iconSrc: '/art/ui/game-kit/prop-bomb-3d.png',
    title: 'Flick BLACK Bombs Off the Side!',
    desc: 'Swipe or flick Black bombs off the left or right side of the belt! If one enters ANY bin, -1 pt!',
  },
  {
    icon: '',
    iconSrc: '/art/ui/game-kit/badge-hot-flame-3d.png',
    title: 'Calm Start → 25s Conveyor Mayhem!',
    desc: 'First 5 seconds are nicely spaced, then the wide belt speeds up into pure mayhem! Highest score in 30s wins!',
  },
];

export function ElfAssemblyLine({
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
  const [level, setLevel] = useState(1);
  const [secsLeft, setSecsLeft] = useState(30);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  useEffect(() => {
    setScore(0);
    setLevel(1);
    setSecsLeft(30);
  }, [mg?.seed]);

  // Clock-skew-proof 30-second active match countdown
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
    const totalMs = mg?.gameDurationMs || 30000;
    const startedPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setSecsLeft(Math.ceil(rem / 1000));
    }, 150);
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

  // MAIN 60FPS WIDE CONVEYOR BELT + DRAG/FLICK GAME ENGINE
  useEffect(() => {
    if (!isPlayingActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Live responsive geometry (dynamically re-synced on mobile Landscape→Portrait rotation & iOS Safari URL-bar resize!)
    let W = 390;
    let H = 740;
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let lastCssW = 0;
    let lastCssH = 0;

    let beltTopY = H * 0.135;
    let chuteTopY = H * 0.765;
    let chuteBotY = H * 0.945;
    let chuteH = chuteBotY - chuteTopY;

    let chutesLeftX = W * 0.048;
    let chutesRightX = W * 0.952;
    let totalChutesW = chutesRightX - chutesLeftX;
    let binGap = Math.max(4, W * 0.012);
    let binW = (totalChutesW - binGap * 3) / 4;

    let beltTopLeftX = W * 0.175;
    let beltTopRightX = W * 0.825;
    let beltBotLeftX = chutesLeftX;
    let beltBotRightX = chutesRightX;
    let baseBoxSize = Math.min(76, totalChutesW * 0.2);

    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    // Slight perspective curve so items near top scale smoothly into foreground
    const vToY = (v: number) => {
      const persp = 0.72 * v + 0.28 * v * v;
      return lerp(beltTopY, chuteTopY, persp);
    };
    const yToV = (y: number) => {
      const lin = Math.max(0, Math.min(1, (y - beltTopY) / Math.max(1, chuteTopY - beltTopY)));
      // Approximate inverse of 0.72v + 0.28v^2
      return Math.max(0, Math.min(1, (-0.72 + Math.sqrt(0.72 * 0.72 + 4 * 0.28 * lin)) / (2 * 0.28)));
    };
    const beltBoundsAtY = (y: number) => {
      const t = Math.max(0, Math.min(1, (y - beltTopY) / Math.max(1, chuteTopY - beltTopY)));
      return {
        left: lerp(beltTopLeftX, beltBotLeftX, t),
        right: lerp(beltTopRightX, beltBotRightX, t),
        scale: lerp(0.56, 1.0, t),
      };
    };

    interface ActivePkg {
      id: number;
      color: PackageColor;
      u: number; // 0..1 across belt width
      v: number; // 0..1 down belt
      x: number;
      y: number;
      scale: number;
      state: 'belt' | 'grabbed' | 'tossed' | 'dropping-bin';
      vx: number;
      vy: number;
      rot: number;
      vrot: number;
      targetBinIdx?: number;
    }

    interface FloatingPopup {
      x: number;
      y: number;
      text: string;
      color: string;
      alpha: number;
      vy: number;
    }

    const schedule = generateMatchSchedule(mg?.seed || 12345);
    let nextSpawnIdx = 0;
    const packages: ActivePkg[] = [];
    const popups: FloatingPopup[] = [];
    const binFlashes: Array<{ type: 'good' | 'zero' | 'bad'; alpha: number } | null> = [
      null,
      null,
      null,
      null,
    ];

    let currentScore = 0;
    let sortedGoodCount = 0;
    let yeetedDuds = 0;
    let blackPenalties = 0;
    let lastReportPerf = performance.now();
    let lastReportedScore: number | null = null;
    let lastReportedGood = 0;
    let lastReportedYeet = 0;
    let lastReportedBlack = 0;
    let rollerScroll = 0;

    // Active touch/mouse drag tracking (uses native TouchEvent on iOS/Android touch + PointerEvent for mouse/pen)
    let activeDragId: string | null = null;
    let activeMousePointerId: number | null = null;
    let grabbedPkg: ActivePkg | null = null;
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    let hoverBinIdx: number | null = null;
    let hoverSideOff: 'left' | 'right' | null = null;
    const pointerHistory: Array<{ x: number; y: number; t: number }> = [];

    const syncCanvasSize = (force = false) => {
      const rect = canvas.getBoundingClientRect();
      const rawW = Math.round(rect.width || window.visualViewport?.width || window.innerWidth || 390);
      const rawH = Math.round(rect.height || window.visualViewport?.height || window.innerHeight || 740);
      if (!force && rawW === lastCssW && rawH === lastCssH) return;
      lastCssW = rawW;
      lastCssH = rawH;

      W = Math.max(280, rawW);
      H = Math.max(360, rawH);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);

      // Recompute conveyor & chute geometry cleanly for the live viewport dimensions
      beltTopY = H * 0.135;
      chuteTopY = H * 0.765;
      chuteBotY = H * 0.945;
      chuteH = chuteBotY - chuteTopY;

      chutesLeftX = W * 0.048;
      chutesRightX = W * 0.952;
      totalChutesW = chutesRightX - chutesLeftX;
      binGap = Math.max(4, W * 0.012);
      binW = (totalChutesW - binGap * 3) / 4;

      beltTopLeftX = W * 0.175;
      beltTopRightX = W * 0.825;
      beltBotLeftX = chutesLeftX;
      beltBotRightX = chutesRightX;
      baseBoxSize = Math.min(76, totalChutesW * 0.2);

      // Re-project active belt packages so rotation/toolbar resize never misaligns hitboxes!
      for (const p of packages) {
        if (p.state === 'belt') {
          p.y = vToY(p.v);
          const b = beltBoundsAtY(p.y);
          p.x = lerp(b.left, b.right, p.u);
          p.scale = b.scale;
        }
      }
    };

    try {
      window.scrollTo(0, 0);
    } catch {
      // Ignore
    }
    syncCanvasSize(true);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => syncCanvasSize(false));
      resizeObserver.observe(canvas);
    }
    const onViewportResize = () => syncCanvasSize(false);
    window.addEventListener('resize', onViewportResize);
    window.addEventListener('orientationchange', onViewportResize);
    window.visualViewport?.addEventListener('resize', onViewportResize);

    const reportScoreNow = (force = false) => {
      const nowP = performance.now();
      const statsChanged =
        currentScore !== lastReportedScore ||
        sortedGoodCount !== lastReportedGood ||
        yeetedDuds !== lastReportedYeet ||
        blackPenalties !== lastReportedBlack;
      if (!force && (nowP - lastReportPerf < 280 || !statsChanged)) return;
      lastReportPerf = nowP;
      lastReportedScore = currentScore;
      lastReportedGood = sortedGoodCount;
      lastReportedYeet = yeetedDuds;
      lastReportedBlack = blackPenalties;
      sendRef.current({
        type: 'mg-score',
        score: currentScore,
        finished: false,
        statusText: `${currentScore} pts (${sortedGoodCount} sorted${blackPenalties > 0 ? ` · ${blackPenalties} oops` : ''}) [E:${sortedGoodCount}:${yeetedDuds}:${blackPenalties}]`,
      });
    };

    const scorePackageInBin = (pkg: ActivePkg, binIdx: number) => {
      const clampedIdx = Math.max(0, Math.min(3, binIdx));
      const targetBin = BINS[clampedIdx];
      const binCenterX = chutesLeftX + clampedIdx * (binW + binGap) + binW / 2;

      if (pkg.color === 'black') {
        currentScore -= 1;
        blackPenalties += 1;
        setScore(currentScore);
        sfx.blackBinPenalty();
        binFlashes[clampedIdx] = { type: 'bad', alpha: 1 };
        popups.push({
          x: binCenterX,
          y: chuteTopY - 12,
          text: '-1',
          color: '#fca5a5',
          alpha: 1,
          vy: -55,
        });
        reportScoreNow(true);
      } else if (pkg.color === targetBin.id) {
        currentScore += 1;
        sortedGoodCount += 1;
        setScore(currentScore);
        sfx.binSortMatch();
        binFlashes[clampedIdx] = { type: 'good', alpha: 1 };
        popups.push({
          x: binCenterX,
          y: chuteTopY - 12,
          text: '+1',
          color: '#86efac',
          alpha: 1,
          vy: -60,
        });
        reportScoreNow(true);
      } else {
        // Wrong colored present in wrong bin = 0 points!
        sfx.binSortWrong();
        binFlashes[clampedIdx] = { type: 'zero', alpha: 1 };
        popups.push({
          x: binCenterX,
          y: chuteTopY - 10,
          text: '0',
          color: '#cbd5e1',
          alpha: 0.95,
          vy: -42,
        });
      }
    };

    const tossPackageOffSide = (pkg: ActivePkg, side: 'left' | 'right', extraVx = 0, extraVy = 0) => {
      pkg.state = 'tossed';
      const dir = side === 'left' ? -1 : 1;
      pkg.vx = dir * Math.max(360, Math.abs(extraVx)) + dir * 90;
      pkg.vy = Math.min(-80, extraVy * 0.45);
      pkg.vrot = dir * 6.5;

      if (pkg.color === 'black') {
        yeetedDuds += 1;
        sfx.blackFlickOff();
        popups.push({
          x: Math.max(44, Math.min(W - 44, pkg.x)),
          y: pkg.y - 16,
          text: 'CLEARED!',
          color: '#fde047',
          alpha: 1,
          vy: -52,
        });
        reportScoreNow(true);
      } else {
        sfx.binSortWrong();
        popups.push({
          x: Math.max(44, Math.min(W - 44, pkg.x)),
          y: pkg.y - 16,
          text: '0',
          color: '#94a3b8',
          alpha: 0.9,
          vy: -40,
        });
      }
    };

    const toCanvasCoords = (clientX: number, clientY: number) => {
      syncCanvasSize(false);
      const r = canvas.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / Math.max(1, r.width)) * W,
        y: ((clientY - r.top) / Math.max(1, r.height)) * H,
      };
    };

    const computePointerVelocity = () => {
      const nowP = performance.now();
      while (pointerHistory.length > 0 && nowP - pointerHistory[0].t > 105) {
        pointerHistory.shift();
      }
      if (pointerHistory.length < 2) return { vx: 0, vy: 0 };
      const first = pointerHistory[0];
      const last = pointerHistory[pointerHistory.length - 1];
      const dt = Math.max(0.008, (last.t - first.t) / 1000);
      return {
        vx: (last.x - first.x) / dt,
        vy: (last.y - first.y) / dt,
      };
    };

    const releaseActiveDrag = () => {
      if (activeMousePointerId !== null) {
        try {
          if (canvas.hasPointerCapture?.(activeMousePointerId)) {
            canvas.releasePointerCapture(activeMousePointerId);
          }
        } catch {
          // Ignore capture release errors
        }
        activeMousePointerId = null;
      }
      activeDragId = null;
      grabbedPkg = null;
      hoverSideOff = null;
      hoverBinIdx = null;
    };

    const updateHoverTargets = (px: number, py: number) => {
      const b = beltBoundsAtY(Math.min(chuteTopY, Math.max(beltTopY, py)));
      if (px < b.left - 8) {
        hoverSideOff = 'left';
        hoverBinIdx = null;
      } else if (px > b.right + 8) {
        hoverSideOff = 'right';
        hoverBinIdx = null;
      } else {
        hoverSideOff = null;
        const uNorm = Math.max(0, Math.min(0.999, (px - b.left) / Math.max(1, b.right - b.left)));
        hoverBinIdx = Math.floor(uNorm * 4);
      }
    };

    const handleDragStart = (dragId: string, clientX: number, clientY: number, mousePtrId?: number) => {
      if (activeDragId !== null) return false;
      const pt = toCanvasCoords(clientX, clientY);

      // Pick topmost/closest package anywhere on the belt (including last-second saves right above chutes!)
      let best: ActivePkg | null = null;
      let bestScore = Infinity;
      for (const p of packages) {
        if (p.state !== 'belt' && p.state !== 'dropping-bin') continue;
        const hitR = Math.max(54, baseBoxSize * p.scale * 1.05);
        const dist = Math.hypot(pt.x - p.x, pt.y - p.y);
        if (dist <= hitR) {
          // Prefer closer package; slight tie-break toward foreground (lower y) packages drawn on top
          const score = dist - p.y * 0.015;
          if (score < bestScore) {
            bestScore = score;
            best = p;
          }
        }
      }

      if (!best) return false;
      activeDragId = dragId;
      if (typeof mousePtrId === 'number') {
        activeMousePointerId = mousePtrId;
        try {
          canvas.setPointerCapture(mousePtrId);
        } catch {
          // Ignore capture errors on synthetic events
        }
      }
      grabbedPkg = best;
      best.state = 'grabbed';
      best.targetBinIdx = undefined;
      grabOffsetX = best.x - pt.x;
      grabOffsetY = best.y - pt.y;
      pointerHistory.length = 0;
      pointerHistory.push({ x: pt.x, y: pt.y, t: performance.now() });
      sfx.pop();
      return true;
    };

    const handleDragMove = (dragId: string, clientX: number, clientY: number) => {
      if (dragId !== activeDragId || !grabbedPkg) return;
      const pt = toCanvasCoords(clientX, clientY);
      const nowP = performance.now();
      pointerHistory.push({ x: pt.x, y: pt.y, t: nowP });
      while (pointerHistory.length > 8) pointerHistory.shift();

      const nx = pt.x + grabOffsetX * 0.35;
      const ny = Math.max(beltTopY + 10, Math.min(chuteBotY - 10, pt.y + grabOffsetY * 0.35));
      grabbedPkg.x = nx;
      grabbedPkg.y = ny;
      grabbedPkg.scale = beltBoundsAtY(ny).scale * 1.12;

      updateHoverTargets(nx, ny);

      // Instant side-toss if dragged cleanly past outer side gutter!
      const b = beltBoundsAtY(ny);
      if (nx < b.left - 34) {
        const vel = computePointerVelocity();
        const pkg = grabbedPkg;
        releaseActiveDrag();
        tossPackageOffSide(pkg, 'left', vel.vx, vel.vy);
        return;
      }
      if (nx > b.right + 34) {
        const vel = computePointerVelocity();
        const pkg = grabbedPkg;
        releaseActiveDrag();
        tossPackageOffSide(pkg, 'right', vel.vx, vel.vy);
        return;
      }

      // Instant bin-drop if dragged right into a colored bin mouth!
      if (ny >= chuteTopY + 14) {
        const binIdx = Math.max(0, Math.min(3, Math.floor(((nx - chutesLeftX) / Math.max(1, totalChutesW)) * 4)));
        const pkg = grabbedPkg;
        releaseActiveDrag();
        const idxInArr = packages.indexOf(pkg);
        if (idxInArr >= 0) packages.splice(idxInArr, 1);
        scorePackageInBin(pkg, binIdx);
      }
    };

    const handleDragEnd = (dragId: string) => {
      if (dragId !== activeDragId) return;
      const pkg = grabbedPkg;
      releaseActiveDrag();
      if (!pkg) return;

      const vel = computePointerVelocity();
      const b = beltBoundsAtY(pkg.y);

      // 1. Released outside belt rails OR brisk horizontal flick off the side!
      if (pkg.x < b.left - 10 || (vel.vx < -390 && (pkg.x < W * 0.56 || pkg.color === 'black'))) {
        tossPackageOffSide(pkg, 'left', vel.vx, vel.vy);
        return;
      }
      if (pkg.x > b.right + 10 || (vel.vx > 390 && (pkg.x > W * 0.44 || pkg.color === 'black'))) {
        tossPackageOffSide(pkg, 'right', vel.vx, vel.vy);
        return;
      }

      // 2. Released onto/near a bin mouth OR brisk downward flick into bin!
      if (pkg.y >= chuteTopY - 24 || vel.vy > 520) {
        const uAtRelease = Math.max(0, Math.min(0.999, (pkg.x - b.left) / Math.max(1, b.right - b.left)));
        const binIdx = Math.floor(uAtRelease * 4);
        pkg.state = 'dropping-bin';
        pkg.targetBinIdx = binIdx;
        return;
      }

      // 3. Released on the belt -> snaps smoothly into that horizontal lane and rides down into that chute!
      pkg.u = Math.max(0.06, Math.min(0.94, (pkg.x - b.left) / Math.max(1, b.right - b.left)));
      pkg.v = yToV(pkg.y);
      pkg.state = 'belt';
    };

    // Native TouchEvent listeners (rock-solid across upper & lower halves on iOS Safari without WebKit setPointerCapture bugs!)
    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      // Self-heal if iOS Safari dropped an earlier touchend/touchcancel
      if (activeDragId && activeDragId.startsWith('touch:')) {
        const trackedId = Number(activeDragId.slice(6));
        let stillActive = false;
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier === trackedId) {
            stillActive = true;
            break;
          }
        }
        if (!stillActive) {
          handleDragEnd(activeDragId);
        }
      }
      if (activeDragId !== null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (handleDragStart(`touch:${t.identifier}`, t.clientX, t.clientY)) {
          break;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      if (!activeDragId || !activeDragId.startsWith('touch:')) return;
      const trackedId = Number(activeDragId.slice(6));
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === trackedId) {
          handleDragMove(activeDragId, t.clientX, t.clientY);
          return;
        }
      }
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.identifier === trackedId) {
          handleDragMove(activeDragId, t.clientX, t.clientY);
          return;
        }
      }
    };

    const onTouchEndOrCancel = (e: TouchEvent) => {
      if (!activeDragId || !activeDragId.startsWith('touch:')) return;
      const trackedId = Number(activeDragId.slice(6));
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === trackedId) {
          if (e.cancelable) e.preventDefault();
          handleDragEnd(activeDragId);
          return;
        }
      }
      // If zero active touches remain on screen, guarantee clean release
      if (e.touches.length === 0) {
        handleDragEnd(activeDragId);
      }
    };

    // Mouse / Pen PointerEvent listeners (touch pointers handled cleanly by native TouchEvent above!)
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      e.preventDefault();
      handleDragStart(`ptr:${e.pointerId}`, e.clientX, e.clientY, e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (activeDragId !== `ptr:${e.pointerId}`) return;
      e.preventDefault();
      handleDragMove(activeDragId, e.clientX, e.clientY);
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (activeDragId !== `ptr:${e.pointerId}`) return;
      if (e.cancelable) e.preventDefault();
      handleDragEnd(activeDragId);
    };

    const onWindowBlur = () => {
      if (activeDragId) handleDragEnd(activeDragId);
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEndOrCancel, { passive: false });
    canvas.addEventListener('touchcancel', onTouchEndOrCancel, { passive: false });
    window.addEventListener('touchend', onTouchEndOrCancel, { passive: false });
    window.addEventListener('touchcancel', onTouchEndOrCancel, { passive: false });

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUpOrCancel, { passive: false });
    canvas.addEventListener('pointercancel', onPointerUpOrCancel, { passive: false });
    canvas.addEventListener('lostpointercapture', onPointerUpOrCancel);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUpOrCancel, { passive: false });
    window.addEventListener('pointercancel', onPointerUpOrCancel, { passive: false });
    window.addEventListener('blur', onWindowBlur);

    const matchStartPerf = performance.now();
    let lastFramePerf = matchStartPerf;
    let rafId = 0;
    let cancelled = false;
    let currentShownLevel = 1;

    const stepFrame = () => {
      if (cancelled) return;
      syncCanvasSize(false);
      const nowPerf = performance.now();
      const dtMs = Math.min(36, Math.max(8, nowPerf - lastFramePerf));
      lastFramePerf = nowPerf;
      const dtSec = dtMs / 1000;
      const elapsedSec = (nowPerf - matchStartPerf) / 1000;

      // Update level HUD (1 = Calm Intro, 2 = Faster, 3 = Frantic, 4 = MAYHEM!)
      const nextLvl = elapsedSec < 5 ? 1 : elapsedSec < 14 ? 2 : elapsedSec < 22 ? 3 : 4;
      if (nextLvl !== currentShownLevel) {
        currentShownLevel = nextLvl;
        setLevel(nextLvl);
      }

      // 1. Spawn scheduled packages identically across all players in this match
      while (nextSpawnIdx < schedule.length && elapsedSec >= schedule[nextSpawnIdx].spawnSec) {
        const sp = schedule[nextSpawnIdx];
        nextSpawnIdx += 1;
        const y0 = vToY(0);
        const b0 = beltBoundsAtY(y0);
        packages.push({
          id: sp.id,
          color: sp.color,
          u: sp.u,
          v: 0,
          x: lerp(b0.left, b0.right, sp.u),
          y: y0,
          scale: b0.scale,
          state: 'belt',
          vx: 0,
          vy: 0,
          rot: 0,
          vrot: 0,
        });
      }

      // 2. Advance conveyor belt rollers & active packages
      const beltSpeedV = getBeltSpeedVPerSec(elapsedSec);
      rollerScroll = (rollerScroll + beltSpeedV * dtSec * 14) % 1;

      for (let i = packages.length - 1; i >= 0; i--) {
        const p = packages[i];
        if (p.state === 'belt') {
          p.v += beltSpeedV * dtSec;
          if (p.v >= 1.0) {
            // Package rode off the end of the conveyor straight into whichever chute matches its position u!
            const binIdx = Math.max(0, Math.min(3, Math.floor(p.u * 4)));
            packages.splice(i, 1);
            scorePackageInBin(p, binIdx);
            continue;
          }
          p.y = vToY(p.v);
          const b = beltBoundsAtY(p.y);
          p.x = lerp(b.left, b.right, p.u);
          p.scale = b.scale;
        } else if (p.state === 'dropping-bin') {
          const bIdx = p.targetBinIdx ?? 0;
          const targetX = chutesLeftX + bIdx * (binW + binGap) + binW / 2;
          const targetY = chuteTopY + 12;
          p.x += (targetX - p.x) * Math.min(1, dtSec * 18);
          p.y += Math.max(260 * dtSec, (targetY - p.y) * Math.min(1, dtSec * 18));
          p.scale = Math.max(0.7, p.scale - dtSec * 0.9);
          if (p.y >= targetY - 4) {
            packages.splice(i, 1);
            scorePackageInBin(p, bIdx);
            continue;
          }
        } else if (p.state === 'tossed') {
          p.x += p.vx * dtSec;
          p.y += p.vy * dtSec;
          p.vy += 980 * dtSec; // Gravity arc off side of belt
          p.rot += p.vrot * dtSec;
          if (p.x < -120 || p.x > W + 120 || p.y > H + 120) {
            packages.splice(i, 1);
            continue;
          }
        }
      }

      // Decay bin flashes & floating score popups
      for (let b = 0; b < 4; b++) {
        const fl = binFlashes[b];
        if (fl) {
          fl.alpha -= dtSec * 3.2;
          if (fl.alpha <= 0) binFlashes[b] = null;
        }
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const pop = popups[i];
        pop.y += pop.vy * dtSec;
        pop.alpha -= dtSec * 1.45;
        if (pop.alpha <= 0) popups.splice(i, 1);
      }

      reportScoreNow(false);

      // ==================== 3. RENDER 3D CONVEYOR, BINS & PACKAGES ====================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // A. Arched Dark Dispatch Tunnel Mouth at Top of Conveyor
      const archCx = W * 0.5;
      const archW = beltTopRightX - beltTopLeftX + 26;
      const archH = H * 0.082;
      ctx.save();
      // Warm brass/wood tunnel frame
      ctx.fillStyle = '#c88d3e';
      ctx.beginPath();
      ctx.ellipse(archCx, beltTopY + 4, archW * 0.54, archH, 0, Math.PI, 0);
      ctx.fill();
      // Dark interior tunnel cavity
      const cavGrad = ctx.createLinearGradient(0, beltTopY - archH, 0, beltTopY + 14);
      cavGrad.addColorStop(0, '#0a0b0f');
      cavGrad.addColorStop(1, '#1e212b');
      ctx.fillStyle = cavGrad;
      ctx.beginPath();
      ctx.ellipse(archCx, beltTopY + 6, archW * 0.47, archH * 0.84, 0, Math.PI, 0);
      ctx.fill();
      ctx.restore();

      // B. Side "FLICK BLACK OFF!" Glow Zones when holding a Black dud package
      if (grabbedPkg?.color === 'black' || hoverSideOff) {
        for (const side of ['left', 'right'] as const) {
          const active = hoverSideOff === side;
          ctx.save();
          ctx.fillStyle = active ? 'rgba(250, 204, 21, 0.26)' : 'rgba(248, 113, 113, 0.11)';
          ctx.beginPath();
          if (side === 'left') {
            ctx.moveTo(0, beltTopY);
            ctx.lineTo(beltTopLeftX - 10, beltTopY);
            ctx.lineTo(beltBotLeftX - 10, chuteTopY);
            ctx.lineTo(0, chuteTopY);
          } else {
            ctx.moveTo(beltTopRightX + 10, beltTopY);
            ctx.lineTo(W, beltTopY);
            ctx.lineTo(W, chuteTopY);
            ctx.lineTo(beltBotRightX + 10, chuteTopY);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // C. Wide 3D Perspective Conveyor Belt Deck (Exact Full Width of All 4 Chutes!)
      const beltGrad = ctx.createLinearGradient(0, beltTopY, 0, chuteTopY);
      beltGrad.addColorStop(0, '#23262e');
      beltGrad.addColorStop(0.5, '#323640');
      beltGrad.addColorStop(1, '#262932');
      ctx.fillStyle = beltGrad;
      ctx.beginPath();
      ctx.moveTo(beltTopLeftX, beltTopY);
      ctx.lineTo(beltTopRightX, beltTopY);
      ctx.lineTo(beltBotRightX, chuteTopY + 8);
      ctx.lineTo(beltBotLeftX, chuteTopY + 8);
      ctx.closePath();
      ctx.fill();

      // Subtle lane guide dividers (25% / 50% / 75% aligning directly with the 4 bins!)
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 10]);
      for (const laneFrac of [0.25, 0.5, 0.75]) {
        ctx.beginPath();
        ctx.moveTo(lerp(beltTopLeftX, beltTopRightX, laneFrac), beltTopY + 6);
        ctx.lineTo(lerp(beltBotLeftX, beltBotRightX, laneFrac), chuteTopY);
        ctx.stroke();
      }
      ctx.restore();

      // Highlighted target lane beam while dragging a colored package
      if (grabbedPkg && grabbedPkg.color !== 'black' && hoverBinIdx !== null) {
        const u0 = hoverBinIdx * 0.25;
        const u1 = (hoverBinIdx + 1) * 0.25;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.beginPath();
        ctx.moveTo(lerp(beltTopLeftX, beltTopRightX, u0), beltTopY);
        ctx.lineTo(lerp(beltTopLeftX, beltTopRightX, u1), beltTopY);
        ctx.lineTo(lerp(beltBotLeftX, beltBotRightX, u1), chuteTopY);
        ctx.lineTo(lerp(beltBotLeftX, beltBotRightX, u0), chuteTopY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Animated Scrolling Rubber Conveyor Slats / Rollers
      const numSlats = 13;
      for (let s = 0; s < numSlats; s++) {
        const sv = (s + rollerScroll) / numSlats;
        const sy = vToY(sv);
        const sb = beltBoundsAtY(sy);
        const slatH = Math.max(2, 5.5 * sb.scale);

        ctx.fillStyle = 'rgba(14, 15, 19, 0.78)';
        ctx.fillRect(sb.left, sy - slatH * 0.5, sb.right - sb.left, slatH);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
        ctx.fillRect(sb.left, sy + slatH * 0.5, sb.right - sb.left, 1.4);
      }

      // D. 3D Glossy Red Side Rails Along Left & Right Edges of the Conveyor
      const drawRedRail = (topX: number, botX: number, dir: -1 | 1) => {
        const topW = 11;
        const botW = 18;
        ctx.save();
        // Dark outer bevel
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.moveTo(topX, beltTopY - 2);
        ctx.lineTo(topX + dir * topW, beltTopY - 2);
        ctx.lineTo(botX + dir * botW, chuteTopY + 8);
        ctx.lineTo(botX, chuteTopY + 8);
        ctx.closePath();
        ctx.fill();

        // Bright red glossy top rail surface
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(topX, beltTopY - 5);
        ctx.lineTo(topX + dir * (topW * 0.78), beltTopY - 5);
        ctx.lineTo(botX + dir * (botW * 0.78), chuteTopY + 4);
        ctx.lineTo(botX, chuteTopY + 4);
        ctx.closePath();
        ctx.fill();

        // Specular highlight line
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(topX + dir * 3, beltTopY - 4);
        ctx.lineTo(botX + dir * 4, chuteTopY + 2);
        ctx.stroke();
        ctx.restore();
      };
      drawRedRail(beltTopLeftX, beltBotLeftX, -1);
      drawRedRail(beltTopRightX, beltBotRightX, 1);

      // E. Draw Non-Grabbed Belt & Dropping Packages Sorted Top-to-Bottom (Proper 3D Depth Overlap!)
      const beltList = packages
        .filter((p) => p.state === 'belt' || p.state === 'dropping-bin')
        .sort((a, b) => a.y - b.y);

      for (const p of beltList) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        draw3DConveyorGift(ctx, baseBoxSize * p.scale, p.color, false);
        ctx.restore();
      }

      // F. Draw the 4 3D Colored Chutes/Bins Across the Bottom (Green, Red, Blue, Yellow)!
      for (let bIdx = 0; bIdx < 4; bIdx++) {
        const bx = chutesLeftX + bIdx * (binW + binGap);
        const isHi =
          grabbedPkg !== null &&
          grabbedPkg.color !== 'black' &&
          hoverBinIdx === bIdx &&
          hoverSideOff === null;
        draw3DChuteBin(ctx, bx, chuteTopY, binW, chuteH, BINS[bIdx], isHi, binFlashes[bIdx]);
      }

      // G. Draw Airborne Side-Tossed Packages & Currently Grabbed Package On Top of Everything!
      for (const p of packages) {
        if (p.state !== 'tossed') continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        draw3DConveyorGift(ctx, baseBoxSize * p.scale, p.color, false);
        ctx.restore();
      }

      if (grabbedPkg) {
        ctx.save();
        ctx.translate(grabbedPkg.x, grabbedPkg.y);
        draw3DConveyorGift(ctx, baseBoxSize * grabbedPkg.scale, grabbedPkg.color, true);
        ctx.restore();
      }

      // H. Floating +1 / 0 / -1 Score Feedback Popups
      for (const pop of popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, pop.alpha));
        ctx.font = '900 18px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.lineWidth = 4;
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(stepFrame);
    };

    rafId = requestAnimationFrame(stepFrame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onViewportResize);
      window.removeEventListener('orientationchange', onViewportResize);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEndOrCancel);
      canvas.removeEventListener('touchcancel', onTouchEndOrCancel);
      window.removeEventListener('touchend', onTouchEndOrCancel);
      window.removeEventListener('touchcancel', onTouchEndOrCancel);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUpOrCancel);
      canvas.removeEventListener('pointercancel', onPointerUpOrCancel);
      canvas.removeEventListener('lostpointercapture', onPointerUpOrCancel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [isPlayingActive, mg?.seed]);

  const rivalId = mg?.participantIds.find((id) => id !== myPlayerId);
  const rival = rivalId ? state.players[rivalId] : null;
  const rivalScore = rivalId ? mg?.scores?.[rivalId] ?? 0 : 0;

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none touch-none overscroll-none border-2 border-amber-300/40 shadow-2xl ${saboteurClass}`
    : `fixed inset-0 z-50 overflow-hidden select-none touch-none overscroll-none ${saboteurClass}`;

  return (
    <div
      className={containerClass}
      style={{
        touchAction: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      {/* Cozy 3D North Pole Factory Background */}
      <img
        src="/art/elf-assembly-bg.jpg"
        alt="Elf Assembly Line Workshop"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Interactive 60fps Conveyor + Drag/Flick Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none z-10 cursor-grab active:cursor-grabbing"
        style={{
          touchAction: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
        }}
      />

      {/* TOP-LEFT HUD: Timer & Rival Score */}
      <div className="pointer-events-none absolute top-2.5 left-3 z-20 flex items-center gap-2">
        <div className="rounded-2xl bg-[#1a2232]/92 border-2 border-slate-300/45 px-3 py-1.5 shadow-xl backdrop-blur-sm text-center min-w-[68px]">
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/90">
            TIME
          </div>
          <div
            className={`font-display text-xl font-extrabold leading-tight tabular-nums ${
              secsLeft <= 8 ? 'text-rose-400 animate-pulse' : 'text-white'
            }`}
          >
            {secsLeft}s
          </div>
        </div>

        {rival && (
          <div className="rounded-2xl bg-[#1a2232]/88 border border-white/25 px-2.5 py-1.5 shadow-xl text-center">
            <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/80">
              P{rival.playerNumber}
            </div>
            <div className="font-display text-base font-extrabold leading-tight text-amber-300 tabular-nums">
              {rivalScore}
            </div>
          </div>
        )}
      </div>

      {/* TOP-RIGHT HUD: SCORE & SPEED LEVEL (Matching Reference Style!) */}
      <div className="pointer-events-none absolute top-2.5 right-3 z-20 flex items-center gap-2">
        <div
          className={`rounded-2xl border-2 px-3 py-1.5 shadow-xl backdrop-blur-sm text-center ${
            level >= 4
              ? 'bg-rose-950/92 border-amber-300 animate-pulse'
              : 'bg-[#1a2232]/92 border-slate-300/45'
          }`}
        >
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200/90 flex items-center justify-center gap-0.5">
            {level >= 4 && <Flame className="h-3 w-3 text-amber-300" />}
            {level >= 4 ? 'MAYHEM' : 'LEVEL'}
          </div>
          <div className="font-display text-xl font-extrabold leading-tight text-amber-300 tabular-nums">
            {level}
          </div>
        </div>

        <div className="rounded-2xl bg-[#1a2232]/92 border-2 border-slate-300/45 px-3.5 py-1.5 shadow-xl backdrop-blur-sm text-center min-w-[74px]">
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-slate-200">
            SCORE
          </div>
          <div
            className={`font-display text-xl font-extrabold leading-tight tabular-nums ${
              score < 0 ? 'text-rose-400' : 'text-white'
            }`}
          >
            {score}
          </div>
        </div>
      </div>

      {/* Subtle Quick-Hint Pill During Calm First 5 Seconds */}
      <AnimatePresence>
        {isPlayingActive && level === 1 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute top-16 inset-x-4 z-20 flex justify-center"
          >
            <div className="rounded-full bg-black/65 border border-amber-300/45 px-3.5 py-1 text-[11px] font-extrabold text-amber-100 shadow-lg">
              Drag colors to matching bins · Flick <span className="text-rose-300">BLACK ✕</span> off the side!
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RESULTS OVERLAY ON PHONE */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="elf-assembly-results"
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
                  ? 'YOU WON ELF ASSEMBLY LINE!'
                  : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Wins!`}
              </div>
              <div className="font-display text-3xl font-extrabold text-white">
                Final Score: {mg.scores[myPlayerId] ?? score}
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
        gameId="elf-assembly"
        send={send}
        customRules={ELF_ASSEMBLY_RULES}
      />
    </div>
  );
}
