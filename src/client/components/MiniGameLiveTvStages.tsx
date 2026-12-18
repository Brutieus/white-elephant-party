import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Crown, Dices, Flame, Music, Palette, Sparkles, Star, X } from 'lucide-react';
import type { MiniGameState, RPSChoice, RoomState } from '../../shared/types';
import { AVATAR_3D_MAP, PlayerAvatar } from './PlayerAvatar';
import { DrawingHostOverlay } from './DrawingHostOverlay';
import { CarolMashupHostOverlay } from './CarolMashupHostOverlay';
import { FunniestElfHostOverlay } from './FunniestElfHostOverlay';
import { NaughtyMemoryHostOverlay } from './NaughtyMemoryHostOverlay';
import { sfx } from '../lib/sound';

interface LiveStageProps {
  state: RoomState;
  mg: MiniGameState;
  myPlayerId?: string;
  onVote?: (targetId: string) => void;
  onElfVote?: (targetId: string) => void;
}

const LANE_COLORS = ['#ef4444', '#22c55e', '#38bdf8', '#f59e0b', '#a855f7', '#ec4899'];

function getMainDisplayIds(mg: MiniGameState, maxCount = 4): string[] {
  const mainPod = mg.pods?.find((p) => p.isMainEvent);
  const base = mainPod ? mainPod.participantIds : mg.participantIds;
  if (base.length <= maxCount) return base;
  return [...base]
    .sort((a, b) => (mg.scores[b] ?? 0) - (mg.scores[a] ?? 0))
    .slice(0, maxCount);
}

function loadImg(src: string): HTMLImageElement {
  const im = new Image();
  im.src = src;
  return im;
}

function loadGiftBoxSprites(): HTMLImageElement[] {
  return Array.from({ length: 8 }, (_, idx) => loadImg(`/art/gifts/gift-box-${idx + 1}.png`));
}

function preloadAvatarHeadMap(): Record<string, HTMLImageElement> {
  const map: Record<string, HTMLImageElement> = {};
  for (const [emoji, entry] of Object.entries(AVATAR_3D_MAP)) {
    if (entry.src) {
      map[emoji] = loadImg(entry.src);
    }
  }
  return map;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  W: number,
  H: number,
  focalY = 0.5
) {
  const iw = img.naturalWidth || W;
  const ih = img.naturalHeight || H;
  const scale = Math.max(W / iw, H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (W - dw) * 0.5;
  const dy = (H - dh) * focalY;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawCanvasPlayerBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  name: string,
  accentColor: string,
  avatarImg?: HTMLImageElement,
  scoreLabel?: string,
  stemToY?: number
) {
  const label = (name || 'Player').slice(0, 12);
  ctx.save();
  ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
  const nameW = Math.min(108, Math.max(48, ctx.measureText(label).width));
  ctx.font = '900 12px "Plus Jakarta Sans", system-ui, sans-serif';
  const scoreW = scoreLabel ? Math.max(38, ctx.measureText(scoreLabel).width + 14) : 0;

  const pillH = scoreLabel ? 40 : 36;
  const pillW = 44 + nameW + (scoreLabel ? scoreW + 10 : 12);
  const logicalW = ctx.canvas.width / Math.min(2, window.devicePixelRatio || 1);
  const clampedCx = Math.max(pillW * 0.5 + 8, Math.min(logicalW - pillW * 0.5 - 8, cx));
  const x = clampedCx - pillW / 2;
  const y = cy - pillH / 2;

  if (typeof stemToY === 'number' && stemToY > y + pillH) {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(clampedCx, y + pillH - 2);
    ctx.lineTo(cx, stemToY);
    ctx.stroke();
  }

  // Soft shadow + carved 3D walnut-gold plaque
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  const bgGrad = ctx.createLinearGradient(x, y, x, y + pillH);
  bgGrad.addColorStop(0, '#5a3114');
  bgGrad.addColorStop(1, '#271106');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, 16);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Inner carved highlight bevel
  ctx.strokeStyle = 'rgba(255, 236, 179, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, pillW - 4, pillH - 4, 14);
  ctx.stroke();

  // Large 30px circular 3D avatar thumbnail w/ lane ring
  const avX = x + 21;
  const avY = cy;
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(avX, avY, 15, 0, Math.PI * 2);
  ctx.fill();

  if (avatarImg && avatarImg.complete && avatarImg.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avX, avY, 13, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatarImg, avX - 13, avY - 13, 26, 26);
    ctx.restore();
  }

  ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#fff9ed';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 42, cy + 0.5, nameW);

  if (scoreLabel) {
    const sx = x + pillW - scoreW - 7;
    const sh = 24;
    const sy = cy - sh / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.roundRect(sx, sy, scoreW, sh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = '900 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center';
    ctx.fillText(scoreLabel, sx + scoreW / 2, cy + 0.5, scoreW - 6);
  }
  ctx.restore();
}

/** Shared bottom-center live score ribbon for 60fps arcade canvases (leaves bottom 16% clear for Bleachers!) */
function LiveScoreChips({
  state,
  mg,
  playerIds,
  formatVal,
}: {
  state: RoomState;
  mg: MiniGameState;
  playerIds: string[];
  formatVal?: (pid: string, score: number) => string;
}) {
  const maxScore = Math.max(1, ...playerIds.map((id) => mg.scores[id] ?? 0));
  return (
    <div className="pointer-events-none absolute top-[74px] inset-x-4 z-20 flex flex-wrap items-center justify-center gap-2.5">
      {playerIds.map((pid, idx) => {
        const p = state.players[pid];
        if (!p) return null;
        const sc = mg.scores[pid] ?? 0;
        const isLeading = sc > 0 && sc === maxScore;
        const color = LANE_COLORS[idx % LANE_COLORS.length];
        return (
          <motion.div
            key={pid}
            layout
            animate={{ scale: isLeading ? 1.07 : 1 }}
            className={`inline-flex items-center gap-2 rounded-2xl border-2 px-3 py-1.5 shadow-xl backdrop-blur-xs ${
              isLeading
                ? 'bg-gradient-to-b from-[#6e3d1c]/95 to-[#3d1e0a]/95 border-[#fde047] shadow-[0_0_22px_rgba(253,224,71,0.45)]'
                : 'bg-[#1a1009]/88 border-white/25'
            }`}
          >
            <span
              className="h-3 w-3 rounded-full border border-white/80 shrink-0"
              style={{ backgroundColor: color }}
            />
            <PlayerAvatar avatar={p.avatar} size="xs" />
            <div className="text-left leading-tight">
              <div className="flex items-center gap-1">
                {isLeading && <Crown className="h-3 w-3 text-amber-300 shrink-0" />}
                <span className="text-xs font-extrabold text-white truncate max-w-[82px]">
                  {p.name}
                </span>
              </div>
              <div className="font-display text-base font-black text-amber-300 tabular-nums leading-none">
                {formatVal ? formatVal(pid, sc) : `${sc} pts`}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

// ============================================================================
// 1. SNOWMAN SLED RUN (`sleigh-slalom`) — 60fps Downhill Slalom Arena
// ============================================================================
export function SleighSlalomLiveCanvas({ state, mg }: LiveStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerIds = getMainDisplayIds(mg, 4);
  const playerIdsRef = useRef<string[]>(playerIds);
  playerIdsRef.current = playerIds;
  const scoresRef = useRef<Record<string, number>>({});
  const namesRef = useRef<Record<string, string>>({});
  const avatarsRef = useRef<Record<string, string>>({});
  playerIds.forEach((pid) => {
    scoresRef.current[pid] = mg.scores[pid] ?? 0;
    namesRef.current[pid] = state.players[pid]?.name || 'Sledder';
    avatarsRef.current[pid] = state.players[pid]?.avatar || '🎅';
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = loadImg('/art/slalom-valley-bg.jpg');
    const snowman = loadImg('/art/slalom-snowman.png');
    const bellImg = loadImg('/art/slalom-bell.png');
    const treeImg = loadImg('/art/slalom-tree.png');
    const rockImg = loadImg('/art/slalom-rock.png');
    const avatarImgs = preloadAvatarHeadMap();

    const prevScores: Record<string, number> = {};
    const bursts: Array<{ x: number; y: number; text: string; alpha: number; vy: number }> = [];
    const snowPuffs: Array<{ x: number; y: number; vx: number; vy: number; r: number; alpha: number }> = [];
    const props = Array.from({ length: 14 }, (_, i) => ({
      kind: i % 3 === 0 ? 'bell' : i % 2 === 0 ? 'tree' : 'rock',
      lane: ((i * 37) % 100) / 50 - 1,
      z: (i / 14) % 1,
    }));

    let t = 0;
    let last = performance.now();
    let raf = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const now = performance.now();
      const dt = Math.min(0.04, Math.max(0.008, (now - last) / 1000));
      last = now;
      t += dt;

      const W = Math.max(480, Math.round(canvas.clientWidth || 960));
      const H = Math.max(270, Math.round(canvas.clientHeight || 540));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      if (bg.complete && bg.naturalWidth > 0) {
        drawCoverImage(ctx, bg, W, H, 0.45);
      } else {
        ctx.fillStyle = '#0f2544';
        ctx.fillRect(0, 0, W, H);
      }

      // Perspective horizon reference over crisp full-bleed mountain backdrop
      const horizonY = H * 0.36;

      // Advance downhill obstacles & bells
      props.forEach((p) => {
        p.z += dt * 0.42;
        if (p.z > 1.08) {
          p.z = 0.02;
          p.lane = (Math.random() - 0.5) * 1.75;
        }
        const persp = Math.pow(p.z, 1.65);
        const y = horizonY + (H * 0.9 - horizonY) * persp;
        const halfW = W * (0.14 + 0.34 * persp);
        const x = W * 0.5 + p.lane * halfW;
        const sz = (p.kind === 'bell' ? 38 : 66) * (0.25 + 0.85 * persp);
        const img = p.kind === 'bell' ? bellImg : p.kind === 'tree' ? treeImg : rockImg;
        if (img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, x - sz / 2, y - sz * 0.85, sz, sz);
        }
      });

      // Render live competing Snowman sledders positioned by relative score
      const liveIds = playerIdsRef.current;
      const vals = liveIds.map((pid) => scoresRef.current[pid] ?? 0);
      const maxV = Math.max(1, ...vals);
      const minV = Math.min(...vals);
      const span = Math.max(20, maxV - minV);

      liveIds.forEach((pid, idx) => {
        const sc = scoresRef.current[pid] ?? 0;
        const prev = prevScores[pid] ?? sc;
        const fracX =
          liveIds.length === 1 ? 0.5 : 0.17 + (idx / (liveIds.length - 1)) * 0.66;
        const weave = Math.sin(t * 3.1 + idx * 1.7) * 16;
        const relLead = (sc - minV) / span; // 0..1 (leader pushes further ahead!)
        const sx = W * fracX + weave;
        const sy = H * (0.78 - relLead * 0.14);

        if (sc - prev >= 30) {
          bursts.push({
            x: sx,
            y: sy - 92,
            text: '+35 BELL!',
            alpha: 1,
            vy: -48,
          });
        }
        prevScores[pid] = sc;

        // Twin carved ski tracks trailing downhill behind sledder
        ctx.save();
        ctx.strokeStyle = 'rgba(203, 224, 248, 0.55)';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        for (const offset of [-13, 13]) {
          ctx.beginPath();
          ctx.moveTo(sx + offset, sy + 18);
          ctx.quadraticCurveTo(
            sx + offset - weave * 0.25,
            sy + 54,
            sx + offset - weave * 0.55,
            H * 0.96
          );
          ctx.stroke();
        }
        ctx.restore();

        // Emit crisp snow-spray puff behind weaving sledder
        if (Math.random() < 0.45 && snowPuffs.length < 70) {
          snowPuffs.push({
            x: sx + (Math.random() - 0.5) * 20,
            y: sy + 20,
            vx: -Math.cos(t * 3.1 + idx * 1.7) * 45 + (Math.random() - 0.5) * 25,
            vy: 35 + Math.random() * 35,
            r: 4 + Math.random() * 5,
            alpha: 0.72,
          });
        }

        // Ground shadow
        ctx.fillStyle = 'rgba(15,23,42,0.28)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 24, 34, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        if (snowman.complete && snowman.naturalWidth > 0) {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(Math.cos(t * 3.1 + idx * 1.7) * 0.12);
          ctx.drawImage(snowman, -44, -64, 88, 92);
          ctx.restore();
        }

        const badgeY = sy - 88 - (idx % 2) * 14;
        drawCanvasPlayerBadge(
          ctx,
          sx,
          badgeY,
          namesRef.current[pid] || 'Racer',
          LANE_COLORS[idx % LANE_COLORS.length],
          avatarImgs[avatarsRef.current[pid] || ''],
          `${sc}m`,
          sy - 56
        );
      });

      // Update & render downhill snow spray
      for (let i = snowPuffs.length - 1; i >= 0; i--) {
        const sp = snowPuffs[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.r += dt * 9;
        sp.alpha -= dt * 1.6;
        if (sp.alpha <= 0) {
          snowPuffs.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = sp.alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Score popups
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.y += b.vy * dt;
        b.alpha -= dt * 1.1;
        if (b.alpha <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = b.alpha;
        ctx.font = '900 20px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#3b1d06';
        ctx.lineWidth = 4;
        ctx.strokeText(b.text, b.x, b.y);
        ctx.fillText(b.text, b.x, b.y);
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [mg.seed]);

  return (
    <div className="relative w-full h-full">
      <canvas ref={canvasRef} className="w-full h-full block" />
      <LiveScoreChips state={state} mg={mg} playerIds={playerIds} />
    </div>
  );
}

// ============================================================================
// 2. SNOWBALL SNIPER (`snowball-sniper`) — Aspect-Preserved 14-Window Stage
// ============================================================================
const SNIPER_NORM_WINDOWS = [
  { idx: 0, x: 0.139, y: 0.1832, w: 0.1012, h: 0.0708 },
  { idx: 1, x: 0.3761, y: 0.1832, w: 0.1027, h: 0.0708 },
  { idx: 2, x: 0.5982, y: 0.1832, w: 0.1012, h: 0.0708 },
  { idx: 3, x: 0.8036, y: 0.1832, w: 0.0997, h: 0.0708 },
  { idx: 4, x: 0.1329, y: 0.3016, w: 0.1027, h: 0.073 },
  { idx: 5, x: 0.3746, y: 0.3016, w: 0.1042, h: 0.073 },
  { idx: 6, x: 0.5997, y: 0.3016, w: 0.1027, h: 0.073 },
  { idx: 7, x: 0.8066, y: 0.3016, w: 0.1042, h: 0.073 },
  { idx: 8, x: 0.1254, y: 0.4332, w: 0.1057, h: 0.0752 },
  { idx: 9, x: 0.3731, y: 0.4332, w: 0.1073, h: 0.0752 },
  { idx: 10, x: 0.5997, y: 0.4332, w: 0.1057, h: 0.0752 },
  { idx: 11, x: 0.8097, y: 0.4332, w: 0.1073, h: 0.0752 },
  { idx: 12, x: 0.1178, y: 0.5693, w: 0.1057, h: 0.0752 },
  { idx: 13, x: 0.781, y: 0.5693, w: 0.1073, h: 0.0752 },
];

export function SnowballSniperLiveCanvas({ state, mg }: LiveStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerIds = getMainDisplayIds(mg, 4);
  const playerIdsRef = useRef<string[]>(playerIds);
  playerIdsRef.current = playerIds;
  const scoresRef = useRef<Record<string, number>>({});
  const namesRef = useRef<Record<string, string>>({});
  const avatarsRef = useRef<Record<string, string>>({});
  playerIds.forEach((pid) => {
    scoresRef.current[pid] = mg.scores[pid] ?? 0;
    namesRef.current[pid] = state.players[pid]?.name || 'Sniper';
    avatarsRef.current[pid] = state.players[pid]?.avatar || '🎅';
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = loadImg('/art/snowball-sniper-bg.jpg');
    const monster = loadImg('/art/sniper-monster.png');
    const elf = loadImg('/art/sniper-elf.png');
    const deer = loadImg('/art/sniper-reindeer.png');
    const snowballImg = loadImg('/art/ui/game-kit/prop-snowball-3d.png');
    const avatarImgs = preloadAvatarHeadMap();

    const prevScores: Record<string, number> = {};
    const launcherFlash: Record<string, number> = {};
    const snowballs: Array<{
      sx: number;
      sy: number;
      tx: number;
      ty: number;
      u: number;
      good: boolean;
      color: string;
      winIdx: number;
    }> = [];
    const splats: Array<{ x: number; y: number; vx: number; vy: number; r: number; alpha: number; color: string }> = [];
    const pops: Array<{ x: number; y: number; text: string; color: string; alpha: number }> = [];

    // Per-window occupant & splat state
    const winStates = SNIPER_NORM_WINDOWS.map((_, idx) => ({
      kind: (idx % 5 === 1 ? 'elf' : idx % 7 === 3 ? 'deer' : 'monster') as 'monster' | 'elf' | 'deer',
      timer: (idx * 0.45) % 2.4,
      duration: 1.55 + (idx % 4) * 0.3,
      visible: idx % 2 === 0,
      splatTimer: 0,
    }));

    let last = performance.now();
    let raf = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const now = performance.now();
      const dt = Math.min(0.04, Math.max(0.008, (now - last) / 1000));
      last = now;

      const W = Math.max(480, Math.round(canvas.clientWidth || 960));
      const H = Math.max(270, Math.round(canvas.clientHeight || 540));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Winter starry night backdrop across full 16:9 canvas
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, '#091529');
      skyGrad.addColorStop(0.68, '#132746');
      skyGrad.addColorStop(1, '#1e3a5f');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Centered aspect-preserved 720x1280 brick apartment building!
      const bgH = H * 0.94;
      const bgW = bgH * (720 / 1280);
      const bgX = (W - bgW) * 0.5;
      const bgY = H * 0.04;

      if (bg.complete && bg.naturalWidth > 0) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.68)';
        ctx.shadowBlur = 28;
        ctx.beginPath();
        ctx.roundRect(bgX, bgY, bgW, bgH, 16);
        ctx.clip();
        ctx.drawImage(bg, bgX, bgY, bgW, bgH);
        ctx.restore();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(bgX, bgY, bgW, bgH, 16);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#311a14';
        ctx.fillRect(bgX, bgY, bgW, bgH);
      }

      // Advance window pop-ups cleanly INSIDE the 14 mapped apartment windows
      for (let wIdx = 0; wIdx < winStates.length; wIdx++) {
        const ws = winStates[wIdx];
        ws.timer += dt;
        ws.splatTimer = Math.max(0, ws.splatTimer - dt);
        if (ws.timer >= ws.duration) {
          ws.timer = 0;
          ws.visible = !ws.visible;
          if (ws.visible) {
            const roll = Math.random();
            ws.kind = roll < 0.62 ? 'monster' : roll < 0.84 ? 'elf' : 'deer';
            ws.duration = 1.45 + Math.random() * 1.1;
          } else {
            ws.duration = 0.45 + Math.random() * 0.9;
          }
        }
      }

      const activeIndices: number[] = [];
      SNIPER_NORM_WINDOWS.forEach((win, wIdx) => {
        const ws = winStates[wIdx];
        const wx = bgX + win.x * bgW;
        const wy = bgY + win.y * bgH;
        const ww = win.w * bgW;
        const wh = win.h * bgH;

        if (!ws.visible) return;
        activeIndices.push(wIdx);
        const phase = Math.min(1, ws.timer / 0.2);
        const exitFade = ws.timer > ws.duration - 0.16 ? Math.max(0, (ws.duration - ws.timer) / 0.16) : 1;
        const popFrac = Math.min(phase, exitFade);

        const spr = ws.kind === 'elf' ? elf : ws.kind === 'deer' ? deer : monster;
        if (spr.complete && spr.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(wx, wy, ww, wh);
          ctx.clip();

          // Slide character cleanly upward inside exact top-left window bounds (matches phone SnowballSniper.tsx)
          const slideY = (1 - popFrac) * (wh * 0.92);
          ctx.drawImage(spr, wx, wy + slideY, ww, wh);
          ctx.restore();
        }
      });

      // Compute L/R Flanking Launcher Stations in the winter yard
      const liveIds = playerIdsRef.current;
      const stationCoords = liveIds.map((pid, idx) => {
        const isLeft = idx % 2 === 0;
        const row = Math.floor(idx / 2);
        const wingPad = Math.max(88, Math.min(165, bgX * 0.5));
        const sx = isLeft ? Math.max(wingPad, bgX * 0.5) : Math.min(W - wingPad, bgX + bgW + (W - (bgX + bgW)) * 0.5);
        const sy = liveIds.length <= 2 ? H * 0.46 : H * (0.31 + row * 0.34);
        return { pid, idx, sx, sy, isLeft };
      });

      // Trigger snowball launches from each player's launcher card on score deltas!
      stationCoords.forEach(({ pid, idx, sx, sy, isLeft }) => {
        const sc = scoresRef.current[pid] ?? 0;
        const prev = prevScores[pid] ?? sc;
        launcherFlash[pid] = Math.max(0, (launcherFlash[pid] || 0) - dt * 2.5);
        if (sc !== prev) {
          const good = sc > prev;
          launcherFlash[pid] = 1;
          const pool = activeIndices.length > 0 ? activeIndices : [Math.floor(Math.random() * SNIPER_NORM_WINDOWS.length)];
          const wIdx = pool[Math.floor(Math.random() * pool.length)];
          const win = SNIPER_NORM_WINDOWS[wIdx];
          if (good) winStates[wIdx].kind = 'monster';
          snowballs.push({
            sx: sx + (isLeft ? 54 : -54),
            sy: sy - 6,
            tx: bgX + (win.x + win.w * 0.5) * bgW,
            ty: bgY + (win.y + win.h * 0.52) * bgH,
            u: 0,
            good,
            color: LANE_COLORS[idx % LANE_COLORS.length],
            winIdx: wIdx,
          });
        }
        prevScores[pid] = sc;
      });

      // Render L/R Walnut Player Launcher Cards
      stationCoords.forEach(({ pid, idx, sx, sy }) => {
        const sc = scoresRef.current[pid] ?? 0;
        const accent = LANE_COLORS[idx % LANE_COLORS.length];
        const flash = launcherFlash[pid] || 0;
        const cardW = Math.max(138, Math.min(200, bgX - 24));
        const cardH = 82;
        const cx = sx - cardW / 2;
        const cy = sy - cardH / 2;

        ctx.save();
        ctx.shadowColor = flash > 0 ? accent : 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = flash > 0 ? 22 : 12;
        const grad = ctx.createLinearGradient(cx, cy, cx, cy + cardH);
        grad.addColorStop(0, '#5a3114');
        grad.addColorStop(1, '#261006');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cardW, cardH, 16);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = flash > 0 ? '#fde047' : accent;
        ctx.lineWidth = flash > 0 ? 3 : 2.2;
        ctx.stroke();

        // 3D Avatar Circle
        const avX = cx + 28;
        const avY = sy;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(avX, avY, 19, 0, Math.PI * 2);
        ctx.fill();
        const avImg = avatarImgs[avatarsRef.current[pid] || ''];
        if (avImg && avImg.complete && avImg.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(avX, avY, 17, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(avImg, avX - 17, avY - 17, 34, 34);
          ctx.restore();
        }

        // Player Name + Live Score
        ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = '#fff9ed';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText((namesRef.current[pid] || 'Sniper').slice(0, 11), cx + 54, sy - 13, cardW - 64);

        ctx.font = '900 22px "Fredoka", system-ui, sans-serif';
        ctx.fillStyle = '#fde047';
        ctx.fillText(`${sc} pts`, cx + 54, sy + 14, cardW - 64);
        ctx.restore();
      });

      // Flying 3D snowballs arcing into apartment windows
      for (let i = snowballs.length - 1; i >= 0; i--) {
        const sb = snowballs[i];
        sb.u += dt * 3.1;
        if (sb.u >= 1) {
          winStates[sb.winIdx].splatTimer = 0.45;
          pops.push({
            x: sb.tx,
            y: sb.ty - 14,
            text: sb.good ? '+5 SPLAT!' : '-2 OOPS!',
            color: sb.good ? '#4ade80' : '#fb7185',
            alpha: 1,
          });
          for (let k = 0; k < 7; k++) {
            const ang = (k / 7) * Math.PI * 2 + Math.random() * 0.4;
            splats.push({
              x: sb.tx,
              y: sb.ty,
              vx: Math.cos(ang) * (48 + Math.random() * 72),
              vy: Math.sin(ang) * (48 + Math.random() * 72),
              r: 3.5 + Math.random() * 4,
              alpha: 0.95,
              color: sb.good ? '#ffffff' : '#fda4af',
            });
          }
          snowballs.splice(i, 1);
          continue;
        }
        const x = sb.sx + (sb.tx - sb.sx) * sb.u;
        const y = sb.sy + (sb.ty - sb.sy) * sb.u - Math.sin(sb.u * Math.PI) * 65;
        const r = 20 * (1 - 0.55 * sb.u);
        if (snowballImg.complete && snowballImg.naturalWidth > 0) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(sb.u * 7);
          ctx.strokeStyle = sb.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
          ctx.stroke();
          ctx.drawImage(snowballImg, -r, -r, r * 2, r * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = sb.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Radial snow splat particles
      for (let i = splats.length - 1; i >= 0; i--) {
        const sp = splats[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.alpha -= dt * 1.9;
        if (sp.alpha <= 0) {
          splats.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = sp.alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Impact popups
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        p.y -= 34 * dt;
        p.alpha -= dt * 1.15;
        if (p.alpha <= 0) {
          pops.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.font = '900 20px "Fredoka", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [mg.seed]);

  return (
    <div className="relative w-full h-full">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}

// ============================================================================
// 3. PRESENT TOSS (`santa-toss`) — Chimney Front-Patch Occlusion + Player Plaques
// ============================================================================
const TV_TOSS_CHIMNEYS = [
  { id: 0, nx: 0.155, ny: 0.409, rimW: 0.152, rimH: 0.042, frontPatch: { x: 0.072, y: 0.412, w: 0.172, h: 0.095 }, giftScale: 0.43 },
  { id: 1, nx: 0.148, ny: 0.276, rimW: 0.098, rimH: 0.028, frontPatch: { x: 0.094, y: 0.279, w: 0.112, h: 0.065 }, giftScale: 0.3 },
  { id: 2, nx: 0.448, ny: 0.343, rimW: 0.118, rimH: 0.034, frontPatch: { x: 0.382, y: 0.346, w: 0.132, h: 0.075 }, giftScale: 0.35 },
  { id: 3, nx: 0.88, ny: 0.287, rimW: 0.098, rimH: 0.028, frontPatch: { x: 0.825, y: 0.29, w: 0.112, h: 0.065 }, giftScale: 0.3 },
  { id: 4, nx: 0.855, ny: 0.445, rimW: 0.168, rimH: 0.046, frontPatch: { x: 0.762, y: 0.449, w: 0.186, h: 0.106 }, giftScale: 0.45 },
];

export function PresentTossLiveCanvas({ state, mg }: LiveStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerIds = getMainDisplayIds(mg, 4);
  const playerIdsRef = useRef<string[]>(playerIds);
  playerIdsRef.current = playerIds;
  const scoresRef = useRef<Record<string, number>>({});
  const namesRef = useRef<Record<string, string>>({});
  const avatarsRef = useRef<Record<string, string>>({});
  const statusTextRef = useRef<Record<string, string>>({});
  playerIds.forEach((pid) => {
    scoresRef.current[pid] = mg.scores[pid] ?? 0;
    namesRef.current[pid] = state.players[pid]?.name || 'Player';
    avatarsRef.current[pid] = state.players[pid]?.avatar || '🎅';
    statusTextRef.current[pid] = mg.statusText[pid] || '';
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = loadImg('/art/present-toss-bg.jpg');
    const sling = loadImg('/art/toss-slingshot.png');
    const gifts = loadGiftBoxSprites();
    const avatarImgs = preloadAvatarHeadMap();

    const prevSeq: Record<string, number> = {};
    const prevScores: Record<string, number> = {};
    const flights: Array<{
      pid: string;
      playerIdx: number;
      chimneyIdx: number;
      outcome: 'HIT' | 'RIM' | 'MISS';
      pts: number;
      u: number;
      state: 'flying' | 'sinking' | 'bounced';
      sinkProg: number;
      bvx: number;
      bvy: number;
      bx: number;
      by: number;
      giftIdx: number;
    }> = [];
    const chimneyPlaques: Array<{
      chimneyIdx: number;
      pid: string;
      pts: number;
      age: number;
      maxAge: number;
      accent: string;
    }> = [];
    const sparkles: Array<{ x: number; y: number; vx: number; vy: number; r: number; alpha: number; color: string }> = [];
    const missPops: Array<{ x: number; y: number; text: string; alpha: number }> = [];

    let t = 0;
    let last = performance.now();
    let raf = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const now = performance.now();
      const dt = Math.min(0.04, Math.max(0.008, (now - last) / 1000));
      last = now;
      t += dt;

      const W = Math.max(480, Math.round(canvas.clientWidth || 960));
      const H = Math.max(270, Math.round(canvas.clientHeight || 540));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Moonlit winter rooftop backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, '#071329');
      skyGrad.addColorStop(0.7, '#11254a');
      skyGrad.addColorStop(1, '#1d3766');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Centered aspect-preserved 768x1376 Present Toss village scene
      const bgH = H * 0.94;
      const bgW = bgH * (768 / 1376);
      const bgX = (W - bgW) * 0.5;
      const bgY = H * 0.04;

      if (bg.complete && bg.naturalWidth > 0) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.68)';
        ctx.shadowBlur = 28;
        ctx.beginPath();
        ctx.roundRect(bgX, bgY, bgW, bgH, 16);
        ctx.clip();
        ctx.drawImage(bg, bgX, bgY, bgW, bgH);
        ctx.restore();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(bgX, bgY, bgW, bgH, 16);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#0d1b36';
        ctx.fillRect(bgX, bgY, bgW, bgH);
      }

      // Compute pixel chimney anchors
      const chimneys = TV_TOSS_CHIMNEYS.map((c) => ({
        ...c,
        cx: bgX + c.nx * bgW,
        cy: bgY + c.ny * bgH,
        rimPxW: c.rimW * bgW,
        rimPxH: c.rimH * bgH,
      }));

      // Slingshot foreground anchor inside centered backdrop
      const slingH = bgH * 0.21;
      const slingW = slingH * (240 / 420);
      const launchX = bgX + 0.635 * bgW;
      const launchY = bgY + 0.69 * bgH;
      if (sling.complete && sling.naturalWidth > 0) {
        ctx.drawImage(sling, launchX - slingW * 0.5, bgY + 0.858 * bgH - slingH, slingW, slingH);
      }

      // Parse player [S:seq:HIT|RIM|MISS:chIdx:pts] telemetry or score delta fallback
      const liveIds = playerIdsRef.current;
      liveIds.forEach((pid, idx) => {
        const stStr = statusTextRef.current[pid] || '';
        const sc = scoresRef.current[pid] ?? 0;
        const m = stStr.match(/\[S:(\d+):(HIT|RIM|MISS):(\d+):(\d+)\]/);
        if (m) {
          const seq = Number(m[1]);
          const outcome = m[2] as 'HIT' | 'RIM' | 'MISS';
          const chIdx = Math.max(0, Math.min(4, Number(m[3])));
          const pts = Number(m[4]);
          if (seq !== (prevSeq[pid] ?? 0)) {
            prevSeq[pid] = seq;
            flights.push({
              pid,
              playerIdx: idx,
              chimneyIdx: chIdx,
              outcome,
              pts: Math.max(1, pts),
              u: 0,
              state: 'flying',
              sinkProg: 0,
              bvx: 0,
              bvy: 0,
              bx: 0,
              by: 0,
              giftIdx: (idx + seq) % gifts.length,
            });
          }
        } else {
          const prev = prevScores[pid] ?? sc;
          if (sc > prev) {
            flights.push({
              pid,
              playerIdx: idx,
              chimneyIdx: (idx + sc) % 5,
              outcome: 'HIT',
              pts: sc - prev,
              u: 0,
              state: 'flying',
              sinkProg: 0,
              bvx: 0,
              bvy: 0,
              bx: 0,
              by: 0,
              giftIdx: (idx + sc) % gifts.length,
            });
          }
        }
        prevScores[pid] = sc;
      });

      // Step & render flying / sinking / bounced 3D gifts
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i];
        const ch = chimneys[f.chimneyIdx];
        if (f.state === 'flying') {
          f.u += dt * 1.95;
          if (f.u >= 0.88) {
            if (f.outcome === 'HIT') {
              f.state = 'sinking';
              f.sinkProg = 0;
              // Spawn 1.6s Pop-Up 3D Wooden & Gold Player Shot Plaque above scored chimney!
              chimneyPlaques.push({
                chimneyIdx: f.chimneyIdx,
                pid: f.pid,
                pts: f.pts,
                age: 0,
                maxAge: 1.6,
                accent: LANE_COLORS[f.playerIdx % LANE_COLORS.length],
              });
              for (let k = 0; k < 14; k++) {
                const ang = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
                const spd = 45 + Math.random() * 110;
                sparkles.push({
                  x: ch.cx,
                  y: ch.cy,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  r: 2.5 + Math.random() * 3,
                  alpha: 1,
                  color: k % 2 === 0 ? '#4ade80' : '#fde047',
                });
              }
            } else if (f.outcome === 'RIM') {
              f.state = 'bounced';
              f.bx = ch.cx + (f.playerIdx % 2 === 0 ? -10 : 10);
              f.by = ch.cy - 6;
              f.bvx = (f.playerIdx % 2 === 0 ? -1 : 1) * (95 + Math.random() * 45);
              f.bvy = -bgH * 0.14;
              missPops.push({ x: ch.cx, y: ch.cy - 20, text: 'RIM!', alpha: 1 });
            } else {
              const missOffX = (f.playerIdx % 2 === 0 ? -1 : 1) * ch.rimPxW * 1.1;
              missPops.push({ x: ch.cx + missOffX, y: ch.cy + 14, text: 'MISS!', alpha: 1 });
              flights.splice(i, 1);
              continue;
            }
          } else {
            const x = launchX + (ch.cx - launchX) * f.u;
            const arc = Math.sin(f.u * Math.PI) * (bgH * 0.25);
            const y = launchY + (ch.cy - launchY) * f.u - arc;
            const sz = (bgW * 0.17) * (1 - 0.52 * f.u);
            const gImg = gifts[f.giftIdx];
            if (gImg.complete && gImg.naturalWidth > 0) {
              ctx.save();
              ctx.translate(x, y);
              ctx.rotate(f.u * Math.PI * 2.5);
              ctx.drawImage(gImg, -sz / 2, -sz / 2, sz, sz);
              ctx.restore();
            }
          }
        } else if (f.state === 'sinking') {
          f.sinkProg += dt * 3.8;
          const sz = (bgW * 0.175) * ch.giftScale * (1 - f.sinkProg * 0.16);
          const gy = ch.cy - ch.rimPxH * 0.15 + f.sinkProg * ch.rimPxW * 0.56;
          const gImg = gifts[f.giftIdx];
          if (gImg.complete && gImg.naturalWidth > 0) {
            ctx.save();
            ctx.translate(ch.cx, gy);
            ctx.drawImage(gImg, -sz / 2, -sz / 2, sz, sz);
            ctx.restore();
          }
          // Real chimney front brick lip occlusion from background!
          if (bg.complete && bg.naturalWidth > 0) {
            const fp = ch.frontPatch;
            ctx.drawImage(
              bg,
              fp.x * bg.naturalWidth,
              fp.y * bg.naturalHeight,
              fp.w * bg.naturalWidth,
              fp.h * bg.naturalHeight,
              bgX + fp.x * bgW,
              bgY + fp.y * bgH,
              fp.w * bgW,
              fp.h * bgH
            );
          }
          if (f.sinkProg >= 1) {
            flights.splice(i, 1);
          }
        } else {
          f.bx += f.bvx * dt;
          f.by += f.bvy * dt;
          f.bvy += bgH * 0.9 * dt;
          const sz = bgW * 0.14 * ch.giftScale;
          const gImg = gifts[f.giftIdx];
          if (gImg.complete && gImg.naturalWidth > 0) {
            ctx.save();
            ctx.translate(f.bx, f.by);
            ctx.rotate(t * 7);
            ctx.drawImage(gImg, -sz / 2, -sz / 2, sz, sz);
            ctx.restore();
          }
          if (f.by > bgY + bgH * 0.9) {
            flights.splice(i, 1);
          }
        }
      }

      // Render L/R Flanking Walnut Player Score Cards
      liveIds.forEach((pid, idx) => {
        const isLeft = idx % 2 === 0;
        const row = Math.floor(idx / 2);
        const wingPad = Math.max(88, Math.min(165, bgX * 0.5));
        const sx = isLeft ? Math.max(wingPad, bgX * 0.5) : Math.min(W - wingPad, bgX + bgW + (W - (bgX + bgW)) * 0.5);
        const sy = liveIds.length <= 2 ? H * 0.46 : H * (0.31 + row * 0.34);
        const sc = scoresRef.current[pid] ?? 0;
        const stStr = statusTextRef.current[pid] || '';
        const streakMatch = stStr.match(/(\d+)x/);
        const streakNum = streakMatch ? Number(streakMatch[1]) : 0;
        const accent = LANE_COLORS[idx % LANE_COLORS.length];

        const cardW = Math.max(138, Math.min(200, bgX - 24));
        const cardH = 84;
        const cx = sx - cardW / 2;
        const cy = sy - cardH / 2;

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 12;
        const grad = ctx.createLinearGradient(cx, cy, cx, cy + cardH);
        grad.addColorStop(0, '#5a3114');
        grad.addColorStop(1, '#261006');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cardW, cardH, 16);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = streakNum >= 5 ? '#f87171' : accent;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        const avX = cx + 28;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(avX, sy, 19, 0, Math.PI * 2);
        ctx.fill();
        const avImg = avatarImgs[avatarsRef.current[pid] || ''];
        if (avImg && avImg.complete && avImg.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(avX, sy, 17, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(avImg, avX - 17, sy - 17, 34, 34);
          ctx.restore();
        }

        ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = '#fff9ed';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText((namesRef.current[pid] || 'Player').slice(0, 11), cx + 54, sy - 14, cardW - 64);

        ctx.font = '900 22px "Fredoka", system-ui, sans-serif';
        ctx.fillStyle = '#fde047';
        ctx.fillText(`${sc} pts`, cx + 54, sy + 12, cardW - 64);
        ctx.restore();
      });

      // Confetti sparkles above scored chimneys
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const sp = sparkles[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.alpha -= dt * 1.4;
        if (sp.alpha <= 0) {
          sparkles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = sp.alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Rim/Miss Puffs
      for (let i = missPops.length - 1; i >= 0; i--) {
        const mp = missPops[i];
        mp.y -= 28 * dt;
        mp.alpha -= dt * 1.1;
        if (mp.alpha <= 0) {
          missPops.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = mp.alpha;
        ctx.font = '900 18px "Fredoka", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4;
        ctx.strokeText(mp.text, mp.x, mp.y);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(mp.text, mp.x, mp.y);
        ctx.restore();
      }

      // 1.6s Pop-Up 3D Wooden & Gold Player Shot Plaque above scored chimney!
      for (let i = chimneyPlaques.length - 1; i >= 0; i--) {
        const pq = chimneyPlaques[i];
        pq.age += dt;
        if (pq.age >= pq.maxAge) {
          chimneyPlaques.splice(i, 1);
          continue;
        }
        const ch = chimneys[pq.chimneyIdx];
        const popScale = pq.age < 0.16 ? 0.65 + (pq.age / 0.16) * 0.43 : pq.age < 0.24 ? 1.08 - ((pq.age - 0.16) / 0.08) * 0.08 : 1;
        const fadeOut = pq.age > pq.maxAge - 0.3 ? Math.max(0, (pq.maxAge - pq.age) / 0.3) : 1;
        const px = ch.cx;
        const py = Math.max(48, ch.cy - 44 - pq.age * 14);
        const label = `+${pq.pts} · ${(namesRef.current[pq.pid] || 'Player').slice(0, 10)}`;

        ctx.save();
        ctx.globalAlpha = fadeOut;
        ctx.translate(px, py);
        ctx.scale(popScale, popScale);
        ctx.translate(-px, -py);
        drawCanvasPlayerBadge(
          ctx,
          px,
          py,
          label,
          pq.accent,
          avatarImgs[avatarsRef.current[pq.pid] || ''],
          pq.pts >= 3 ? '3x!' : pq.pts === 2 ? '2x!' : undefined
        );
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [mg.seed]);

  return (
    <div className="relative w-full h-full">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}

// ============================================================================
// 4. GIFT STACKER (`present-stacker`) — 60fps Live Flat-Stacked 3D Gift Towers
// ============================================================================
const TV_STACKER_STYLES = [
  { bg: '#3f6e33', bgDark: '#26451d', ribbon: '#dc2626' },
  { bg: '#d93829', bgDark: '#961e14', ribbon: '#22a843' },
  { bg: '#2563b0', bgDark: '#163f73', ribbon: '#f5b82e' },
  { bg: '#b82525', bgDark: '#781414', ribbon: '#facc15' },
  { bg: '#5a8f35', bgDark: '#395d20', ribbon: '#e03131' },
  { bg: '#f4ece1', bgDark: '#cbbba6', ribbon: '#c92a2a' },
];

function drawTvFlat3DBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  w: number,
  h: number,
  st: { bg: string; bgDark: string; ribbon: string }
) {
  const x = cx - w * 0.5;
  const lidH = Math.max(6, h * 0.28);
  const lidOv = 2;
  const ribW = Math.max(6, w * 0.16);

  ctx.save();
  // 3D side-shaded rectangular body with dead-flat bottom & top!
  const bodyGrad = ctx.createLinearGradient(x, topY, x + w, topY);
  bodyGrad.addColorStop(0, st.bg);
  bodyGrad.addColorStop(0.25, st.bg);
  bodyGrad.addColorStop(0.75, st.bgDark);
  bodyGrad.addColorStop(1, st.bgDark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(x, topY + lidH * 0.55, w, h - lidH * 0.55, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 10, 6, 0.52)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Body ribbon & under-lid shadow
  ctx.fillStyle = st.ribbon;
  ctx.fillRect(cx - ribW * 0.5, topY + lidH * 0.55, ribW, h - lidH * 0.55);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(x, topY + lidH, w, Math.max(2, h * 0.08));

  // Overhanging 3D flat-topped lid
  const lx = x - lidOv;
  const lw = w + lidOv * 2;
  const lidGrad = ctx.createLinearGradient(lx, topY, lx + lw, topY);
  lidGrad.addColorStop(0, st.bg);
  lidGrad.addColorStop(0.7, st.bg);
  lidGrad.addColorStop(1, st.bgDark);
  ctx.fillStyle = lidGrad;
  ctx.beginPath();
  ctx.roundRect(lx, topY, lw, lidH, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(lx, topY, lw, Math.max(2, lidH * 0.28));
  ctx.fillStyle = st.ribbon;
  ctx.fillRect(cx - ribW * 0.54, topY, ribW * 1.08, lidH);
  ctx.strokeStyle = 'rgba(18, 10, 6, 0.52)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(lx, topY, lw, lidH, 3);
  ctx.stroke();
  ctx.restore();
}

export function PresentStackerLiveCanvas({ state, mg }: LiveStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerIds = getMainDisplayIds(mg, 4);
  const playerIdsRef = useRef<string[]>(playerIds);
  playerIdsRef.current = playerIds;
  const telemetryRef = useRef<Record<string, { h: number; boxes: number; name: string; avatar: string }>>({});
  playerIds.forEach((pid) => {
    telemetryRef.current[pid] = {
      h: mg.stackerHeights?.[pid] ?? Math.min(100, Math.round((mg.scores[pid] ?? 0) / 10)),
      boxes: mg.stackerBoxes?.[pid] ?? Math.max(0, Math.round((mg.scores[pid] ?? 0) % 10)),
      name: state.players[pid]?.name || 'Stacker',
      avatar: state.players[pid]?.avatar || '🎅',
    };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = loadImg('/art/stacker-bg.jpg');
    const clawImg = loadImg('/art/ui/game-kit/stacker-claw.png');
    const avatarImgs = preloadAvatarHeadMap();

    let t = 0;
    let last = performance.now();
    let raf = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const now = performance.now();
      const dt = Math.min(0.04, Math.max(0.008, (now - last) / 1000));
      last = now;
      t += dt;

      const W = Math.max(480, Math.round(canvas.clientWidth || 960));
      const H = Math.max(270, Math.round(canvas.clientHeight || 540));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Warm cozy workshop backdrop framing an aspect-preserved window backdrop!
      const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
      wallGrad.addColorStop(0, '#121b2d');
      wallGrad.addColorStop(0.55, '#2b190d');
      wallGrad.addColorStop(1, '#1a0e07');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, W, H);

      if (bg.complete && bg.naturalWidth > 0) {
        const bgH = H * 0.96;
        const bgW = bgH * (720 / 1290);
        const bgX = (W - bgW) * 0.5;
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.drawImage(bg, bgX, 0, bgW, bgH);
        ctx.restore();
        // Blend side edges smoothly into dark workshop timber walls
        const sideVig = ctx.createLinearGradient(bgX - 20, 0, bgX + bgW + 20, 0);
        sideVig.addColorStop(0, 'rgba(18, 12, 8, 0.92)');
        sideVig.addColorStop(0.22, 'rgba(18, 12, 8, 0.15)');
        sideVig.addColorStop(0.78, 'rgba(18, 12, 8, 0.15)');
        sideVig.addColorStop(1, 'rgba(18, 12, 8, 0.92)');
        ctx.fillStyle = sideVig;
        ctx.fillRect(0, 0, W, H);
      }

      // Shimmering Finish Line at y = H * 0.31
      const finishY = H * 0.31;
      const tableY = H * 0.78;

      // Overhead steel crane rail
      const railY = H * 0.15;
      ctx.fillStyle = '#334155';
      ctx.fillRect(W * 0.05, railY - 4, W * 0.9, 8);

      // Continuous solid 3D oak tabletop spanning all stacking bays
      const oakGrad = ctx.createLinearGradient(0, tableY, 0, tableY + 26);
      oakGrad.addColorStop(0, '#c88d4b');
      oakGrad.addColorStop(0.4, '#8f5523');
      oakGrad.addColorStop(1, '#4b280d');
      ctx.fillStyle = oakGrad;
      ctx.beginPath();
      ctx.roundRect(W * 0.07, tableY, W * 0.86, 20, 7);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([12, 8]);
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(W * 0.07, finishY);
      ctx.lineTo(W * 0.93, finishY);
      ctx.stroke();
      ctx.restore();

      // Render each player's flush flat-stacked 3D gift tower
      const liveIds = playerIdsRef.current;
      liveIds.forEach((pid, idx) => {
        const info = telemetryRef.current[pid] || { h: 0, boxes: 0, name: 'Stacker', avatar: '🎅' };
        const cx =
          liveIds.length === 1
            ? W * 0.5
            : W * (0.19 + (idx / (liveIds.length - 1)) * 0.62);

        // Swaying crane cable & 3D claw above tower
        const hookX = cx + Math.sin(t * 2.4 + idx) * 38;
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(hookX, railY);
        ctx.lineTo(hookX, railY + 26);
        ctx.stroke();
        if (clawImg.complete && clawImg.naturalWidth > 0) {
          ctx.drawImage(clawImg, hookX - 22, railY + 22, 44, 32);
        }

        // Draw flat-bottomed front-facing 3D boxes flush on tableY -> upward!
        const towerSpan = tableY - finishY;
        const clampedH = Math.max(0, Math.min(108, info.h));
        const boxCount = Math.min(12, Math.max(info.boxes, Math.round((clampedH / 100) * 8)));
        const targetStackPx = towerSpan * Math.min(1.03, clampedH / 100);
        const boxH = boxCount > 0 ? Math.min(34, Math.max(18, targetStackPx / boxCount)) : 28;
        const baseW = 68;
        const swayAmp = clampedH > 65 ? Math.sin(t * 4.5 + idx) * 2.5 : 0;

        for (let b = 0; b < boxCount; b++) {
          const st = TV_STACKER_STYLES[(idx * 2 + b) % TV_STACKER_STYLES.length];
          const topY = tableY - (b + 1) * boxH;
          const bw = Math.max(44, baseW - (b % 3) * 6);
          const bx = cx + swayAmp * ((b + 1) / Math.max(1, boxCount));
          drawTvFlat3DBox(ctx, bx, topY, bw, boxH, st);
        }

        // Golden glow beam if touching finish line!
        if (clampedH >= 96) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
          ctx.fillRect(cx - 46, finishY, 92, tableY - finishY);
        }

        drawCanvasPlayerBadge(
          ctx,
          cx,
          tableY + 34,
          info.name,
          LANE_COLORS[idx % LANE_COLORS.length],
          avatarImgs[info.avatar],
          `${Math.round(clampedH)}%`
        );
      });

      ctx.restore();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [mg.seed]);

  return (
    <div className="relative w-full h-full">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}

// ============================================================================
// 5. SANTA QUICK DRAW (`quick-draw`) — Full-Bleed Standoff Arena
// ============================================================================
export function QuickDrawLiveCanvas({ state, mg }: LiveStageProps) {
  const playerIds = getMainDisplayIds(mg, 4);
  const qStage = mg.quickDrawStage || 'red';
  const isGreen = qStage === 'green';

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden"
      style={{
        backgroundImage: 'url(/art/quickdraw-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Dramatic Green Flash Aura */}
      <div
        className={`pointer-events-none absolute inset-0 transition-colors duration-150 ${
          isGreen ? 'bg-emerald-500/25' : 'bg-rose-950/35'
        }`}
      />

      {/* Giant Center Referee Santa */}
      <motion.div
        key={qStage}
        initial={{ scale: isGreen ? 1.18 : 0.96 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 20 }}
        className="relative z-10 flex flex-col items-center mt-8"
      >
        <img
          src={isGreen ? '/art/quickdraw-santa-green.png' : '/art/quickdraw-santa-red.png'}
          alt={isGreen ? 'GREEN FLAG — DRAW!' : 'RED FLAG — HOLD!'}
          className="h-56 sm:h-68 lg:h-76 w-auto object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.85)]"
        />
        <div
          className={`mt-2 rounded-full border-[3px] px-7 py-1.5 font-display text-2xl sm:text-3xl font-black tracking-wide shadow-2xl ${
            isGreen
              ? 'bg-emerald-500 border-white text-emerald-950 shadow-[0_0_40px_rgba(74,222,128,0.95)]'
              : 'bg-rose-700 border-rose-200 text-white'
          }`}
        >
          {isGreen ? 'GREEN FLAG — SMASH STOP!' : 'RED FLAG — HOLD STEADY!'}
        </div>
      </motion.div>

      {/* Flanking 3D Challengers w/ Reaction Time Stamps */}
      <div className="relative z-20 mt-4 flex flex-wrap items-end justify-center gap-4 px-6">
        {playerIds.map((pid) => {
          const p = state.players[pid];
          if (!p) return null;
          const info = AVATAR_3D_MAP[p.avatar];
          const elim = Boolean(mg.eliminated[pid]);
          const rx = mg.quickDrawReactionMs?.[pid];
          return (
            <div
              key={pid}
              className="flex flex-col items-center rounded-2xl bg-[#2a1409]/90 border-2 border-[#e6b164] px-4 py-2 shadow-2xl min-w-[126px]"
            >
              {info?.bustSrc ? (
                <img
                  src={info.bustSrc}
                  alt={p.name}
                  className={`h-20 w-auto object-contain drop-shadow-lg ${elim ? 'grayscale opacity-50' : ''}`}
                />
              ) : (
                <PlayerAvatar avatar={p.avatar} size="md" />
              )}
              <div className="text-xs font-extrabold text-white truncate max-w-[110px] mt-1">
                {p.name}
              </div>
              <div
                className={`mt-1 rounded-full px-2.5 py-0.5 text-xs font-black ${
                  elim
                    ? 'bg-rose-600 text-white'
                    : rx
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'bg-white/10 text-amber-200'
                }`}
              >
                {elim ? 'DQ — EARLY!' : rx ? `${rx} ms` : 'Waiting…'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 6. THE SHAKE OFF (`shake-off`) — 60fps Bell-Ringing Arena
// ============================================================================
export function ShakeOffLiveCanvas({ state, mg }: LiveStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerIds = getMainDisplayIds(mg, 6);
  const playerIdsRef = useRef<string[]>(playerIds);
  playerIdsRef.current = playerIds;
  const scoresRef = useRef<Record<string, number>>({});
  const namesRef = useRef<Record<string, string>>({});
  const avatarsRef = useRef<Record<string, string>>({});
  playerIds.forEach((pid) => {
    scoresRef.current[pid] = mg.scores[pid] ?? 0;
    namesRef.current[pid] = state.players[pid]?.name || 'Ringer';
    avatarsRef.current[pid] = state.players[pid]?.avatar || '🎅';
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = loadImg('/art/shake-off-bg.jpg');
    const bellImg = loadImg('/art/slalom-bell.png');
    const avatarImgs = preloadAvatarHeadMap();

    const prevScores: Record<string, number> = {};
    const velocities: Record<string, number> = {};
    const sparks: Array<{ x: number; y: number; vx: number; vy: number; alpha: number }> = [];

    let t = 0;
    let last = performance.now();
    let raf = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const now = performance.now();
      const dt = Math.min(0.04, Math.max(0.008, (now - last) / 1000));
      last = now;
      t += dt;

      const W = Math.max(480, Math.round(canvas.clientWidth || 960));
      const H = Math.max(270, Math.round(canvas.clientHeight || 540));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      if (bg.complete && bg.naturalWidth > 0) {
        drawCoverImage(ctx, bg, W, H, 0.5);
      } else {
        ctx.fillStyle = '#201009';
        ctx.fillRect(0, 0, W, H);
      }
      ctx.fillStyle = 'rgba(12, 8, 5, 0.35)';
      ctx.fillRect(0, 0, W, H);

      const liveIds = playerIdsRef.current;
      const maxScore = Math.max(10, ...liveIds.map((pid) => scoresRef.current[pid] ?? 0));

      liveIds.forEach((pid, idx) => {
        const sc = scoresRef.current[pid] ?? 0;
        const prev = prevScores[pid] ?? sc;
        if (sc > prev) {
          velocities[pid] = Math.min(1, (velocities[pid] || 0) + 0.55);
          const cx = W * ((idx + 0.5) / Math.max(1, liveIds.length));
          for (let k = 0; k < 4; k++) {
            sparks.push({
              x: cx + (Math.random() - 0.5) * 30,
              y: H * 0.52,
              vx: (Math.random() - 0.5) * 140,
              vy: -60 - Math.random() * 110,
              alpha: 1,
            });
          }
        }
        prevScores[pid] = sc;
        velocities[pid] = Math.max(0.12, (velocities[pid] || 0.12) - dt * 1.4);

        const cx = W * ((idx + 0.5) / Math.max(1, liveIds.length));
        const pct = Math.min(1, sc / maxScore);
        const barH = 30 + pct * (H * 0.34);
        const baseY = H * 0.8;

        // Rising golden power column
        const grad = ctx.createLinearGradient(cx, baseY - barH, cx, baseY);
        grad.addColorStop(0, '#fde047');
        grad.addColorStop(1, LANE_COLORS[idx % LANE_COLORS.length]);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(cx - 28, baseY - barH, 56, barH, 14);
        ctx.fill();

        // Swinging 3D brass bell atop column
        const angle = Math.sin(t * (10 + velocities[pid] * 18) + idx) * (0.18 + velocities[pid] * 0.55);
        if (bellImg.complete && bellImg.naturalWidth > 0) {
          ctx.save();
          ctx.translate(cx, baseY - barH - 28);
          ctx.rotate(angle);
          ctx.drawImage(bellImg, -36, -36, 72, 72);
          ctx.restore();
        }

        drawCanvasPlayerBadge(
          ctx,
          cx,
          baseY + 18,
          namesRef.current[pid] || 'Ringer',
          LANE_COLORS[idx % LANE_COLORS.length],
          avatarImgs[avatarsRef.current[pid] || '']
        );
      });

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.alpha -= dt * 1.4;
        if (sp.alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = sp.alpha;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [mg.seed]);

  return (
    <div className="relative w-full h-full">
      <canvas ref={canvasRef} className="w-full h-full block" />
      <LiveScoreChips state={state} mg={mg} playerIds={playerIds} formatVal={(_, sc) => `${sc} rings`} />
    </div>
  );
}

// ============================================================================
// 7. ELF ASSEMBLY LINE (`elf-assembly`) — N Side-by-Side 3D Sorting Stations
// ============================================================================
const TV_CHUTE_BINS = [
  { label: 'GRN', fill: '#22c55e', dark: '#14532d', rim: '#86efac' },
  { label: 'RED', fill: '#ef4444', dark: '#7f1d1d', rim: '#fca5a5' },
  { label: 'BLU', fill: '#3b82f6', dark: '#1e3a8a', rim: '#93c5fd' },
  { label: 'GLD', fill: '#eab308', dark: '#713f12', rim: '#fde047' },
];

export function ElfAssemblyLiveCanvas({ state, mg }: LiveStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerIds = getMainDisplayIds(mg, 4);
  const playerIdsRef = useRef<string[]>(playerIds);
  playerIdsRef.current = playerIds;
  const scoresRef = useRef<Record<string, number>>({});
  const namesRef = useRef<Record<string, string>>({});
  const avatarsRef = useRef<Record<string, string>>({});
  const statusTextRef = useRef<Record<string, string>>({});
  playerIds.forEach((pid) => {
    scoresRef.current[pid] = mg.scores[pid] ?? 0;
    namesRef.current[pid] = state.players[pid]?.name || 'Elf';
    avatarsRef.current[pid] = state.players[pid]?.avatar || '🧝';
    statusTextRef.current[pid] = mg.statusText[pid] || '';
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = loadImg('/art/elf-assembly-bg.jpg');
    const colorGifts = [
      loadImg('/art/toss-gift-green.png'),
      loadImg('/art/toss-gift-red.png'),
      loadImg('/art/toss-gift-blue.png'),
      loadImg('/art/toss-gift-gold.png'),
    ];
    const bombImg = loadImg('/art/ui/game-kit/prop-bomb-3d.png');
    const avatarImgs = preloadAvatarHeadMap();

    const prevTelemetry: Record<string, { score: number; good: number; yeet: number; bad: number }> = {};
    const stationAnims: Array<{
      stationIdx: number;
      kind: 'good' | 'yeet' | 'bad';
      binIdx: number;
      u: number;
    }> = [];
    const stationFlashes: Record<string, { color: string; alpha: number; binIdx: number }> = {};
    const stationPops: Array<{ x: number; y: number; text: string; color: string; alpha: number }> = [];

    let beltScroll = 0;
    let last = performance.now();
    let raf = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const now = performance.now();
      const dt = Math.min(0.04, Math.max(0.008, (now - last) / 1000));
      last = now;
      beltScroll = (beltScroll + dt * 68) % 34;

      const W = Math.max(480, Math.round(canvas.clientWidth || 960));
      const H = Math.max(270, Math.round(canvas.clientHeight || 540));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      if (bg.complete && bg.naturalWidth > 0) {
        drawCoverImage(ctx, bg, W, H, 0.5);
      } else {
        ctx.fillStyle = '#1d120a';
        ctx.fillRect(0, 0, W, H);
      }
      ctx.fillStyle = 'rgba(12, 8, 5, 0.48)';
      ctx.fillRect(0, 0, W, H);

      const liveIds = playerIdsRef.current;
      const n = Math.max(1, liveIds.length);
      const outerPad = Math.max(24, W * 0.04);
      const gap = Math.max(16, W * 0.022);
      const stW = Math.min(265, (W - outerPad * 2 - gap * (n - 1)) / n);
      const totalRowW = n * stW + (n - 1) * gap;
      const startX = (W - totalRowW) * 0.5;
      const stationTopY = H * 0.145;
      const stationBotY = H * 0.84;
      const headerH = 54;
      const chuteH = 42;
      const beltTopY = stationTopY + headerH + 6;
      const beltBotY = stationBotY - chuteH - 8;

      liveIds.forEach((pid, idx) => {
        const sx = startX + idx * (stW + gap);
        const cx = sx + stW * 0.5;
        const sc = scoresRef.current[pid] ?? 0;
        const accent = LANE_COLORS[idx % LANE_COLORS.length];

        // Parse [E:sortedGoodCount:yeetedDuds:blackPenalties]
        const stStr = statusTextRef.current[pid] || '';
        const em = stStr.match(/\[E:(\d+):(\d+):(\d+)\]/);
        const good = em ? Number(em[1]) : 0;
        const yeet = em ? Number(em[2]) : 0;
        const bad = em ? Number(em[3]) : 0;
        const prev = prevTelemetry[pid] ?? { score: sc, good, yeet, bad };

        if (good > prev.good || (!em && sc > prev.score)) {
          const binIdx = (good + idx) % 4;
          stationAnims.push({ stationIdx: idx, kind: 'good', binIdx, u: 0 });
          stationFlashes[pid] = { color: '#4ade80', alpha: 1, binIdx };
          stationPops.push({ x: cx, y: beltBotY - 12, text: '+1 NICE!', color: '#4ade80', alpha: 1 });
        } else if (yeet > prev.yeet) {
          stationAnims.push({ stationIdx: idx, kind: 'yeet', binIdx: idx % 2 === 0 ? 0 : 3, u: 0 });
          stationFlashes[pid] = { color: '#fde047', alpha: 0.9, binIdx: -1 };
          stationPops.push({ x: cx, y: beltTopY + (beltBotY - beltTopY) * 0.55, text: 'CLEARED!', color: '#fde047', alpha: 1 });
        } else if (bad > prev.bad || (!em && sc < prev.score)) {
          const binIdx = (bad + idx) % 4;
          stationAnims.push({ stationIdx: idx, kind: 'bad', binIdx, u: 0 });
          stationFlashes[pid] = { color: '#fb7185', alpha: 1, binIdx };
          stationPops.push({ x: cx, y: beltBotY - 12, text: '-1 BOMB!', color: '#fb7185', alpha: 1 });
        }
        prevTelemetry[pid] = { score: sc, good, yeet, bad };

        if (stationFlashes[pid]) {
          stationFlashes[pid].alpha = Math.max(0, stationFlashes[pid].alpha - dt * 2.2);
        }
        const flash = stationFlashes[pid];

        // 1. Station Outer Walnut Cabinet
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 18;
        ctx.fillStyle = 'rgba(30, 15, 7, 0.9)';
        ctx.beginPath();
        ctx.roundRect(sx, stationTopY, stW, stationBotY - stationTopY, 18);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = flash && flash.alpha > 0.05 ? flash.color : '#d49a4c';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // 2. Integrated Top 3D Player Header Plaque
        const hdrGrad = ctx.createLinearGradient(sx, stationTopY, sx, stationTopY + headerH);
        hdrGrad.addColorStop(0, '#6a3918');
        hdrGrad.addColorStop(1, '#3b1c0a');
        ctx.fillStyle = hdrGrad;
        ctx.beginPath();
        ctx.roundRect(sx + 2, stationTopY + 2, stW - 4, headerH, [16, 16, 8, 8]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        const avX = sx + 26;
        const avY = stationTopY + headerH * 0.5 + 2;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(avX, avY, 18, 0, Math.PI * 2);
        ctx.fill();
        const avImg = avatarImgs[avatarsRef.current[pid] || ''];
        if (avImg && avImg.complete && avImg.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(avX, avY, 16, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(avImg, avX - 16, avY - 16, 32, 32);
          ctx.restore();
        }

        ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = '#fff9ed';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText((namesRef.current[pid] || 'Elf').slice(0, 11), sx + 50, avY - 8, stW - 110);

        ctx.font = '900 11px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = '#fcd34d';
        ctx.fillText(`${good} sorted`, sx + 50, avY + 9, stW - 110);

        // Score Pill on Right of Station Header
        const pillW = 54;
        const pillH = 30;
        const px = sx + stW - pillW - 8;
        const py = avY - pillH * 0.5;
        ctx.fillStyle = 'rgba(0,0,0,0.52)';
        ctx.beginPath();
        ctx.roundRect(px, py, pillW, pillH, 10);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.font = '900 15px "Fredoka", system-ui, sans-serif';
        ctx.fillStyle = sc < 0 ? '#fda4af' : '#fde047';
        ctx.textAlign = 'center';
        ctx.fillText(`${sc}`, px + pillW * 0.5, avY + 0.5, pillW - 6);

        // 3. Vertical Moving Conveyor Belt + Glossy Red Side Rails
        const beltX = sx + 16;
        const beltW = stW - 32;
        const beltH = beltBotY - beltTopY;
        ctx.fillStyle = '#1e2430';
        ctx.fillRect(beltX, beltTopY, beltW, beltH);

        // Scrolling rubber slats
        ctx.save();
        ctx.beginPath();
        ctx.rect(beltX, beltTopY, beltW, beltH);
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        for (let ry = beltTopY - 34 + beltScroll; ry < beltBotY + 10; ry += 34) {
          ctx.fillRect(beltX + 4, ry, beltW - 8, 4);
        }

        // Ambient 3D toys riding downward on this station's belt
        for (let k = 0; k < 3; k++) {
          const itemProg = ((now * 0.00028 + idx * 0.21 + k * 0.34) % 1);
          const iy = beltTopY + itemProg * (beltH - 18);
          const ix = beltX + beltW * (0.28 + ((k + idx) % 3) * 0.22);
          const spr = k === 1 && (idx % 2 === 0) ? bombImg : colorGifts[(k + idx) % 4];
          if (spr.complete && spr.naturalWidth > 0) {
            const sz = 36;
            ctx.drawImage(spr, ix - sz * 0.5, iy - sz * 0.5, sz, sz);
          }
        }
        ctx.restore();

        // Red glossy side rails
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(beltX - 5, beltTopY, 6, beltH);
        ctx.fillRect(beltX + beltW - 1, beltTopY, 6, beltH);

        // 4. 4 Glossy 3D Colored Bottom Chutes
        const cGap = 5;
        const binW = (beltW - cGap * 3) / 4;
        const binY = beltBotY + 4;
        for (let b = 0; b < 4; b++) {
          const bx = beltX + b * (binW + cGap);
          const pal = TV_CHUTE_BINS[b];
          const binGrad = ctx.createLinearGradient(bx, binY, bx, binY + chuteH);
          binGrad.addColorStop(0, pal.fill);
          binGrad.addColorStop(1, pal.dark);
          ctx.fillStyle = binGrad;
          ctx.beginPath();
          ctx.roundRect(bx, binY, binW, chuteH, 7);
          ctx.fill();
          ctx.strokeStyle = flash && flash.alpha > 0.1 && flash.binIdx === b ? '#ffffff' : pal.rim;
          ctx.lineWidth = flash && flash.alpha > 0.1 && flash.binIdx === b ? 2.8 : 1.6;
          ctx.stroke();

          // Dark chute pocket mouth
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          ctx.roundRect(bx + 4, binY + 4, binW - 8, 12, 4);
          ctx.fill();

          ctx.font = '900 9px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pal.label, bx + binW * 0.5, binY + chuteH - 11);
        }
        ctx.restore();
      });

      // Step & draw delta-triggered gift zips & bomb flicks per station
      for (let i = stationAnims.length - 1; i >= 0; i--) {
        const a = stationAnims[i];
        a.u += dt * 2.5;
        if (a.u >= 1) {
          stationAnims.splice(i, 1);
          continue;
        }
        const sx = startX + a.stationIdx * (stW + gap);
        const beltX = sx + 16;
        const beltW = stW - 32;
        const cx = sx + stW * 0.5;
        const startY = beltTopY + (beltBotY - beltTopY) * 0.5;
        if (a.kind === 'yeet') {
          const dir = a.binIdx === 0 ? -1 : 1;
          const x = cx + dir * (a.u * (stW * 0.72));
          const y = startY - Math.sin(a.u * Math.PI) * 34;
          if (bombImg.complete && bombImg.naturalWidth > 0) {
            ctx.save();
            ctx.globalAlpha = 1 - a.u * 0.5;
            ctx.translate(x, y);
            ctx.rotate(dir * a.u * 7);
            ctx.drawImage(bombImg, -20, -20, 40, 40);
            ctx.restore();
          }
        } else {
          const cGap = 5;
          const binW = (beltW - cGap * 3) / 4;
          const targetX = beltX + a.binIdx * (binW + cGap) + binW * 0.5;
          const x = cx + (targetX - cx) * a.u;
          const y = startY + (beltBotY + 12 - startY) * a.u;
          const spr = a.kind === 'bad' ? bombImg : colorGifts[a.binIdx];
          if (spr.complete && spr.naturalWidth > 0) {
            ctx.save();
            ctx.globalAlpha = 1 - a.u * 0.3;
            ctx.drawImage(spr, x - 20, y - 20, 40, 40);
            ctx.restore();
          }
        }
      }

      // Per-station popups
      for (let i = stationPops.length - 1; i >= 0; i--) {
        const p = stationPops[i];
        p.y -= 30 * dt;
        p.alpha -= dt * 1.3;
        if (p.alpha <= 0) {
          stationPops.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.font = '900 18px "Fredoka", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [mg.seed]);

  return (
    <div className="relative w-full h-full">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}

// ============================================================================
// 8. CHRISTMAS TRIVIA (`holiday-trivia`) — Full-Bleed + Avatar Option Pins on Reveal!
// ============================================================================
export function HolidayTriviaLiveStage({ state, mg }: LiveStageProps) {
  const triv = mg.trivia;
  const lastRevealRoundRef = useRef(0);

  useEffect(() => {
    if (!triv || triv.phase !== 'reveal') return;
    if (lastRevealRoundRef.current !== triv.roundNum) {
      lastRevealRoundRef.current = triv.roundNum;
      const anyRight = Object.values(triv.lastRoundResults || {}).some((r) => r === 'right');
      if (anyRight) sfx.binSortMatch();
      else sfx.snowballHitFriendly();
    }
  }, [triv?.phase, triv?.roundNum, triv?.lastRoundResults]);

  if (!triv) return null;

  const roundNum = triv.roundNum || 1;
  const totalRounds = triv.totalRounds || 5;
  const currentQ = triv.questions?.[roundNum - 1];
  const isReveal = triv.phase === 'reveal';
  const isDice = triv.phase === 'dice-tiebreak';
  const letters = ['A', 'B', 'C', 'D'];
  const displayIds = getMainDisplayIds(mg, 6);

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center p-4 pt-20 pb-14 overflow-hidden"
      style={{
        backgroundImage: 'url(/art/christmas-trivia-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[#081529]/55" />

      {isDice ? (
        <div className="relative z-10 w-full max-w-2xl rounded-[2rem] bg-gradient-to-b from-[#6e3d1c]/95 to-[#331908]/95 border-[3px] border-[#fde047] p-6 text-center shadow-2xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 border border-amber-300 px-4 py-1 text-xs font-black uppercase text-amber-200">
            <Dices className="h-4 w-4" /> 2-Dice Tiebreaker Roll-Off!
          </div>
          <div className="flex flex-wrap justify-center gap-4">
            {(triv.tiedPlayerIds || []).map((pid) => {
              const p = state.players[pid];
              const roll = triv.diceRolls?.[pid];
              if (!p) return null;
              return (
                <div
                  key={pid}
                  className="rounded-2xl bg-black/45 border-2 border-amber-300/75 px-5 py-3 flex items-center gap-3"
                >
                  <PlayerAvatar avatar={p.avatar} size="sm" />
                  <div className="text-left">
                    <div className="font-display text-base font-extrabold text-white">{p.name}</div>
                    {roll ? (
                      <div className="mt-1 flex items-center gap-1.5 text-sm font-black text-amber-300">
                        <img
                          src={`/art/memory-die-${Math.max(1, Math.min(6, roll[0]))}.png`}
                          alt={`Die ${roll[0]}`}
                          className="h-7 w-7 object-contain drop-shadow"
                        />
                        <span>+</span>
                        <img
                          src={`/art/memory-die-${Math.max(1, Math.min(6, roll[1]))}.png`}
                          alt={`Die ${roll[1]}`}
                          className="h-7 w-7 object-contain drop-shadow"
                        />
                        <span>= {roll[0] + roll[1]}</span>
                      </div>
                    ) : (
                      <div className="text-sm font-black text-amber-300">Rolling…</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="relative z-10 w-full max-w-4xl rounded-[2rem] bg-gradient-to-b from-[#784722]/96 via-[#5a3114]/96 to-[#3b1e0a]/96 border-[3px] border-[#e6b164] p-5 shadow-[0_22px_55px_rgba(0,0,0,0.85)] space-y-4">
          {/* Parchment Question Card */}
          <div className="rounded-2xl bg-gradient-to-b from-[#fbf3e4] to-[#e7d4b5] border-2 border-[#c7ab82] px-6 py-4 text-center shadow-inner">
            <div className="inline-block rounded-full bg-[#dec6a2] px-3 py-0.5 text-xs font-black uppercase text-[#4a2b13] mb-1.5">
              Question {roundNum} of {totalRounds}
            </div>
            <h2 className="font-display text-xl lg:text-3xl font-extrabold text-[#2b1708] leading-snug">
              {currentQ?.question || 'Loading festive trivia…'}
            </h2>
          </div>

          {/* 2x2 Options Grid WITH Player Avatar Pins on Reveal! */}
          {currentQ && (
            <div className="grid grid-cols-2 gap-3">
              {currentQ.options.map((opt, idx) => {
                const isCorrect = idx === currentQ.correctIndex;
                const pickers = isReveal
                  ? mg.participantIds.filter((pid) => triv.answers?.[pid] === idx)
                  : [];
                return (
                  <div
                    key={idx}
                    className={`relative rounded-2xl border-2 px-4 py-3 flex flex-col justify-between gap-2 transition ${
                      isReveal
                        ? isCorrect
                          ? 'bg-gradient-to-b from-emerald-500 to-emerald-700 border-white text-white shadow-[0_0_24px_rgba(74,222,128,0.75)]'
                          : 'bg-[#2a1409]/75 border-white/15 text-amber-100/60'
                        : 'bg-gradient-to-b from-[#fbf4e6] to-[#e2cfa9] border-[#c4a87e] text-[#2b1708]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-8 w-8 rounded-xl flex items-center justify-center font-display text-sm font-black shrink-0 ${
                          isReveal && isCorrect
                            ? 'bg-white text-emerald-800'
                            : 'bg-[#5a2d12] text-amber-200'
                        }`}
                      >
                        {letters[idx]}
                      </span>
                      <span className="font-display text-base lg:text-lg font-extrabold leading-tight">
                        {opt}
                      </span>
                      {isReveal && isCorrect && <Check className="h-5 w-5 text-white ml-auto shrink-0" />}
                    </div>

                    {/* Pinned Player Avatars on Reveal so the room laughs at who picked decoys! */}
                    {isReveal && pickers.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/20">
                        {pickers.slice(0, 6).map((pid) => {
                          const p = state.players[pid];
                          if (!p) return null;
                          return (
                            <span
                              key={pid}
                              className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-black text-white"
                            >
                              <PlayerAvatar avatar={p.avatar} size="xs" />
                              <span className="truncate max-w-[60px]">{p.name}</span>
                            </span>
                          );
                        })}
                        {pickers.length > 6 && (
                          <span className="text-[10px] font-black text-amber-200">
                            +{pickers.length - 6}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact Live Standings Row */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {displayIds.map((pid) => {
              const p = state.players[pid];
              if (!p) return null;
              const outcome = triv.lastRoundResults?.[pid];
              const answered = triv.answers?.[pid] !== undefined;
              return (
                <div
                  key={pid}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-extrabold ${
                    isReveal
                      ? outcome === 'right'
                        ? 'bg-emerald-600/80 border-emerald-200 text-white'
                        : 'bg-rose-800/75 border-rose-300/70 text-rose-100'
                      : answered
                        ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                        : 'bg-black/40 border-white/20 text-amber-100/80'
                  }`}
                >
                  <PlayerAvatar avatar={p.avatar} size="xs" />
                  <span>{p.name}</span>
                  <span className="text-amber-300 font-black tabular-nums">{mg.scores[pid] ?? 0}</span>
                  {isReveal ? (
                    outcome === 'right' ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />
                  ) : answered ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 9. ELF, REINDEER, CANDY CANE (`rps`) — Full-Bleed Village Stage + Parallel Pod Count
// ============================================================================
const RPS_META: Record<RPSChoice, { label: string; sprite: string; winScene: string; headline: string }> = {
  elf: { label: 'Elf', sprite: '/art/rps-elf.png', winScene: '/art/rps-elf-win.png', headline: 'ELF RIDES THE REINDEER!' },
  deer: { label: 'Reindeer', sprite: '/art/rps-deer.png', winScene: '/art/rps-deer-win.png', headline: 'REINDEER EATS CANDY CANE!' },
  candy: { label: 'Candy Cane', sprite: '/art/rps-candy.png', winScene: '/art/rps-candy-win.png', headline: 'SUGAR CRASH! CANDY WINS!' },
};

export function RpsLiveStage({ state, mg }: LiveStageProps) {
  const rps = mg.rps;
  const lastResolvedRef = useRef(0);

  useEffect(() => {
    if (!rps?.currentRound.resolved) return;
    if (lastResolvedRef.current !== rps.currentRound.roundNum) {
      lastResolvedRef.current = rps.currentRound.roundNum;
      sfx.rpsRevealOutcome(rps.currentRound.winningChoice ?? null);
    }
  }, [rps?.currentRound.roundNum, rps?.currentRound.resolved, rps?.currentRound.winningChoice]);

  if (!rps) return null;

  const mainPod = mg.pods?.find((p) => p.isMainEvent);
  const duelIds = (mainPod ? mainPod.participantIds : mg.participantIds).slice(0, 2);
  const round = rps.currentRound;
  const sidePodCount = Math.max(0, (mg.pods?.length || 1) - 1);

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center p-5 pt-20 pb-14 overflow-hidden"
      style={{
        backgroundImage: 'url(/art/rps-village-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[#0d1424]/45" />

      <div className="relative z-10 flex flex-col items-center gap-4 w-full max-w-4xl">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#4a240e]/95 border-2 border-[#e6b164] px-4 py-1 text-xs font-black uppercase tracking-widest text-amber-200 shadow-lg">
            Round {round.roundNum} · First to {rps.targetWins} Wins!
          </span>
          {sidePodCount > 0 && (
            <span className="rounded-full bg-emerald-700/90 border border-emerald-200 px-3 py-1 text-xs font-black text-white shadow-lg">
              ⚔️ +{sidePodCount} Parallel Duels Live!
            </span>
          )}
        </div>

        {/* Main Event VS Stage */}
        <div className="grid grid-cols-3 gap-4 items-center w-full">
          {/* Fighter 1 */}
          {duelIds[0] && (() => {
            const p = state.players[duelIds[0]];
            const ch = round.choices[duelIds[0]];
            const wins = rps.wins[duelIds[0]] || 0;
            return (
              <div className="rounded-3xl bg-[#2a1409]/92 border-[3px] border-[#e6b164] p-4 flex flex-col items-center gap-2 shadow-2xl">
                <PlayerAvatar avatar={p?.avatar || '🎅'} size="lg" />
                <div className="font-display text-xl font-extrabold text-white truncate max-w-full">
                  {p?.name}
                </div>
                <div className="flex gap-1">
                  {Array.from({ length: rps.targetWins }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-5 w-5 ${i < wins ? 'text-amber-300 fill-amber-300' : 'text-white/20'}`}
                    />
                  ))}
                </div>
                <div className="h-20 flex items-center justify-center">
                  {round.resolved && ch ? (
                    <img src={RPS_META[ch].sprite} alt={ch} className="h-20 w-20 object-contain drop-shadow-xl" />
                  ) : ch ? (
                    <span className="rounded-full bg-emerald-500/25 border border-emerald-300 px-3 py-1 text-xs font-black text-emerald-200">
                      Locked In!
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-amber-200/75 animate-pulse">Choosing…</span>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Center Clash / Win Scene */}
          <div className="flex flex-col items-center justify-center text-center gap-2">
            {round.resolved && round.winningChoice ? (
              <motion.div
                initial={{ scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="flex flex-col items-center gap-2"
              >
                <img
                  src={RPS_META[round.winningChoice].winScene}
                  alt="Clash"
                  className="h-44 w-44 object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.85)]"
                />
                <div className="rounded-full bg-amber-400 border-2 border-white px-4 py-1 font-display text-sm font-black text-amber-950 shadow-xl">
                  {RPS_META[round.winningChoice].headline}
                </div>
              </motion.div>
            ) : round.resolved ? (
              <div className="rounded-3xl bg-amber-500/90 border-2 border-white px-6 py-4 font-display text-2xl font-black text-amber-950 shadow-2xl">
                TIE! GO AGAIN!
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <img
                  src="/art/rps-hierarchy.png"
                  alt="Hierarchy"
                  className="h-36 w-36 object-contain drop-shadow-2xl"
                />
                <span className="font-display text-2xl font-black text-amber-200 drop-shadow">VS</span>
              </div>
            )}
          </div>

          {/* Fighter 2 */}
          {duelIds[1] && (() => {
            const p = state.players[duelIds[1]];
            const ch = round.choices[duelIds[1]];
            const wins = rps.wins[duelIds[1]] || 0;
            return (
              <div className="rounded-3xl bg-[#2a1409]/92 border-[3px] border-[#e6b164] p-4 flex flex-col items-center gap-2 shadow-2xl">
                <PlayerAvatar avatar={p?.avatar || '🧝'} size="lg" />
                <div className="font-display text-xl font-extrabold text-white truncate max-w-full">
                  {p?.name}
                </div>
                <div className="flex gap-1">
                  {Array.from({ length: rps.targetWins }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-5 w-5 ${i < wins ? 'text-amber-300 fill-amber-300' : 'text-white/20'}`}
                    />
                  ))}
                </div>
                <div className="h-20 flex items-center justify-center">
                  {round.resolved && ch ? (
                    <img src={RPS_META[ch].sprite} alt={ch} className="h-20 w-20 object-contain drop-shadow-xl" />
                  ) : ch ? (
                    <span className="rounded-full bg-emerald-500/25 border border-emerald-300 px-3 py-1 text-xs font-black text-emerald-200">
                      Locked In!
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-amber-200/75 animate-pulse">Choosing…</span>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 10-13. POLISHED FULL-BLEED WRAPPERS FOR SOCIAL + MEMORY GAMES
// ============================================================================
export function CarolMashupLiveStage({ state, mg, myPlayerId, onVote }: LiveStageProps) {
  if (mg.stage === 'results' || (mg.introStage && mg.introStage !== 'active')) {
    return (
      <div
        className="w-full h-full"
        style={{ backgroundImage: 'url(/art/carol-mashup-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center' }}
      />
    );
  }
  if (mg.stage === 'voting') {
    return (
      <div
        className="relative w-full h-full"
        style={{ backgroundImage: 'url(/art/carol-mashup-bg.jpg)', backgroundSize: 'cover' }}
      >
        <CarolMashupHostOverlay state={state} myPlayerId={myPlayerId} onVote={onVote} />
      </div>
    );
  }
  const creators = mg.participantIds;
  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center p-6 pt-20 pb-14 gap-5 overflow-hidden"
      style={{
        backgroundImage: 'url(/art/carol-mashup-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[#140a05]/45" />
      <div className="relative z-10 w-full max-w-3xl rounded-3xl bg-gradient-to-b from-[#fbf3e4] to-[#e7d4b5] border-[4px] border-[#9e6234] px-7 py-5 text-center shadow-2xl">
        <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-[#7c3f16] mb-1">
          <Music className="h-4 w-4" /> Carol Lyric Prompt
        </div>
        <div className="font-display text-2xl lg:text-3xl font-extrabold text-[#2b1708]">
          {mg.prompt || 'Finishing the classic Christmas carol…'}
        </div>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-center gap-3">
        {creators.map((pid) => {
          const p = state.players[pid];
          if (!p) return null;
          const done = Boolean(mg.finished[pid] || mg.submissions[pid]);
          return (
            <div
              key={pid}
              className={`rounded-2xl border-2 px-4 py-3 flex items-center gap-3 shadow-xl ${
                done
                  ? 'bg-emerald-900/90 border-emerald-300 text-white'
                  : 'bg-[#2a1409]/92 border-[#e6b164] text-amber-100'
              }`}
            >
              <PlayerAvatar avatar={p.avatar} size="sm" />
              <div className="text-left">
                <div className="font-display text-base font-extrabold">{p.name}</div>
                <div className="text-xs font-bold text-amber-200/90">
                  {done ? '✅ Lyric Locked!' : '✍️ Writing Punchline…'}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DrawingLiveStage({ state, mg, myPlayerId, onVote }: LiveStageProps) {
  if (mg.stage === 'results' || (mg.introStage && mg.introStage !== 'active')) {
    return (
      <div
        className="w-full h-full"
        style={{ backgroundImage: 'url(/art/drawing-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center' }}
      />
    );
  }
  if (mg.stage === 'voting') {
    return (
      <div
        className="relative w-full h-full"
        style={{ backgroundImage: 'url(/art/drawing-bg.jpg)', backgroundSize: 'cover' }}
      >
        <DrawingHostOverlay state={state} myPlayerId={myPlayerId} onVote={onVote} />
      </div>
    );
  }
  const artists = mg.participantIds;
  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center p-6 pt-20 pb-14 gap-5 overflow-hidden"
      style={{
        backgroundImage: 'url(/art/drawing-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[#101c16]/45" />
      <div className="relative z-10 rounded-3xl bg-[#2a1409]/92 border-[3px] border-[#e6b164] px-6 py-3 text-center shadow-2xl">
        <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-amber-300">
          <Palette className="h-4 w-4" /> Secret Holiday Sketch Underway!
        </div>
        <div className="font-display text-xl lg:text-2xl font-extrabold text-white mt-0.5">
          Artists are sketching on their phones — Get ready to vote!
        </div>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-center gap-4">
        {artists.map((pid, idx) => {
          const p = state.players[pid];
          if (!p) return null;
          const done = Boolean(mg.finished[pid] || mg.submissions[pid]);
          return (
            <motion.div
              key={pid}
              animate={!done ? { y: [0, -5, 0] } : {}}
              transition={{ duration: 1.6, repeat: Infinity, delay: idx * 0.2 }}
              className={`rounded-3xl border-[3px] px-5 py-4 flex flex-col items-center gap-2 shadow-2xl min-w-[156px] ${
                done
                  ? 'bg-emerald-900/90 border-emerald-300 text-white'
                  : 'bg-[#2a1409]/94 border-[#e6b164] text-amber-100'
              }`}
            >
              <PlayerAvatar avatar={p.avatar} size="md" />
              <div className="font-display text-base font-extrabold">{p.name}</div>
              <div className="rounded-full bg-black/40 px-3 py-0.5 text-xs font-black">
                {done ? 'Masterpiece Ready!' : 'Sketching…'}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function FunniestElfLiveStage({ state, mg, myPlayerId, onElfVote }: LiveStageProps) {
  if (mg.stage === 'results' || (mg.introStage && mg.introStage !== 'active')) {
    return (
      <div
        className="w-full h-full"
        style={{
          backgroundImage: 'url(/art/funniest-elf-tv-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
    );
  }
  const elf = mg.funniestElf;
  if (elf && elf.phase === 'answering') {
    const totalQ = elf.questions?.length || 5;
    return (
      <div
        className="relative w-full h-full flex flex-col items-center justify-center p-6 pt-20 pb-14 gap-5 overflow-hidden"
        style={{
          backgroundImage: 'url(/art/funniest-elf-tv-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[#0b1322]/52" />
        <div className="relative z-10 rounded-3xl bg-[#5a2d12]/95 border-[3px] border-[#e6b164] px-7 py-4 text-center shadow-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-amber-300">
            <Sparkles className="h-4 w-4" /> Comedy Writing Round · {totalQ} Prompts
          </div>
          <div className="font-display text-2xl font-extrabold text-white mt-0.5">
            Elves are crafting their funniest replies — Everyone votes next!
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-center gap-4 max-w-5xl">
          {mg.participantIds.map((pid) => {
            const p = state.players[pid];
            if (!p) return null;
            const count = elf.answeredCounts?.[pid] || 0;
            return (
              <div
                key={pid}
                className="rounded-3xl bg-[#2a1409]/92 border-2 border-[#e6b164] px-5 py-3.5 flex flex-col items-center gap-2 shadow-xl min-w-[165px]"
              >
                <PlayerAvatar avatar={p.avatar} size="md" />
                <div className="font-display text-base font-extrabold text-white">{p.name}</div>
                {/* 5 Glowing Fairy-Light Progress Bulbs */}
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: totalQ }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-3.5 w-3.5 rounded-full border ${
                        i < count
                          ? 'bg-emerald-400 border-white shadow-[0_0_10px_rgba(74,222,128,0.9)]'
                          : 'bg-white/10 border-white/25'
                      }`}
                    />
                  ))}
                </div>
                <div className="text-[11px] font-black text-amber-200">
                  {count >= totalQ ? '✅ All 5 Done!' : `${count}/${totalQ} Answered`}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  return <FunniestElfHostOverlay state={state} myPlayerId={myPlayerId} onVote={onElfVote} />;
}

export function NaughtyMemoryLiveStage({ state, mg }: LiveStageProps) {
  const isActivePlaying = mg.stage === 'playing' && (mg.introStage || 'active') === 'active';
  const topIds = getMainDisplayIds(mg, 4);
  const scopedState: RoomState =
    topIds.length === mg.participantIds.length
      ? state
      : { ...state, miniGame: { ...mg, participantIds: topIds } };

  return (
    <div
      className="relative w-full h-full"
      style={{
        backgroundImage: 'url(/art/naughty-memory-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {isActivePlaying && <NaughtyMemoryHostOverlay state={scopedState} />}
    </div>
  );
}

/** Tiny export helper for Blitz indicator in Snowball Sniper */
export function useSnowballBlitz(mg: MiniGameState): boolean {
  const [blitz, setBlitz] = useState(false);
  useEffect(() => {
    if (mg.gameId !== 'snowball-sniper' || mg.stage !== 'playing' || mg.introStage !== 'active') {
      setBlitz(false);
      return;
    }
    const dur = mg.gameDurationMs || 30000;
    const start = performance.now();
    const id = setInterval(() => {
      setBlitz(dur - (performance.now() - start) <= 5000);
    }, 200);
    return () => clearInterval(id);
  }, [mg.gameId, mg.stage, mg.introStage, mg.gameDurationMs, mg.seed]);
  return blitz;
}

export function BlitzBanner({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute top-[132px] inset-x-0 z-25 flex justify-center">
      <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 via-green-500 to-emerald-600 border-2 border-amber-200 px-5 py-1 text-sm font-black uppercase text-white shadow-[0_0_28px_rgba(74,222,128,0.85)] animate-pulse">
        <Flame className="h-4 w-4 text-amber-200" />
        FINAL 5s MONSTER BLITZ!
      </div>
    </div>
  );
}
