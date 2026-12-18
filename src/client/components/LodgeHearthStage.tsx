import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Crown, Sparkles } from 'lucide-react';
import type { Gift, Player, RoomState } from '../../shared/types';
import { isPlayerOnHotSeatCooldown } from '../../shared/logic';
import { AVATAR_3D_MAP, PlayerAvatar } from './PlayerAvatar';
import { WrappedGift3D, get3DGiftSprite } from './WrappedGift3D';
import { sfx } from '../lib/sound';

interface LodgeHearthStageProps {
  state: RoomState;
  highlightIds?: string[];
  dimmed?: boolean;
}

interface SeatRect {
  cx: number;
  cy: number;
}

interface ActiveSwapVisual {
  id: number;
  pairs: [string, string][];
  label: string;
  color: string;
}

interface SeatPlacement {
  pid: string;
  leftPct: number;
  bottomPx: number;
  scale: number;
  zIndex: number;
  ring: 'front' | 'back';
  facingDeg: number;
}

const HEARTH_EMBERS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  leftPct: 39 + ((i * 6.4) % 22),
  delay: (i * 0.37) % 3.4,
  dur: 2.5 + (i % 4) * 0.55,
  size: 3 + (i % 3) * 1.6,
}));

const WINDOW_FLAKES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  leftPct: i % 2 === 0 ? 4 + ((i * 5.2) % 18) : 78 + ((i * 5.1) % 18),
  delay: (i * 0.5) % 4.5,
  dur: 4.4 + (i % 4) * 1.1,
  size: 2.5 + (i % 3) * 1.2,
}));

const TREE_TWINKLES = [
  { left: '16.5%', top: '24%', color: '#fde047', delay: 0.1 },
  { left: '14.5%', top: '36%', color: '#fb7185', delay: 0.7 },
  { left: '19.5%', top: '39%', color: '#fde047', delay: 1.2 },
  { left: '13.2%', top: '50%', color: '#4ade80', delay: 0.4 },
  { left: '18.2%', top: '52%', color: '#fde047', delay: 1.5 },
  { left: '21.8%', top: '57%', color: '#fb7185', delay: 0.9 },
  { left: '11.8%', top: '63%', color: '#fde047', delay: 0.2 },
  { left: '43.5%', top: '34%', color: '#fde047', delay: 0.6 },
  { left: '56.2%', top: '34%', color: '#fbbf24', delay: 1.1 },
];

/**
 * Compute 2.5D Horseshoe / Amphitheater coordinates framing the Cozy Lodge rug & fireplace (2-20P).
 * - `2-9P`: Single open-front horseshoe hugging the braided rug (center-back smaller near hearth, wings closer & larger).
 * - `10-20P`: Two staggered concentric U-arcs (2-Ring Grand Lodge Amphitheater) keeping center rug & fireplace unobstructed!
 */
function computeHorseshoePlacements(seats: string[], count: number): SeatPlacement[] {
  if (count === 0) return [];

  if (count === 1) {
    return [
      {
        pid: seats[0],
        leftPct: 50,
        bottomPx: 120,
        scale: 1,
        zIndex: 20,
        ring: 'front',
        facingDeg: 0,
      },
    ];
  }

  // Tier 1 (2-9P): Single spacious 2.5D perimeter horseshoe around the braided rug
  if (count <= 9) {
    return seats.map((pid, idx) => {
      const t = (idx / (count - 1)) * 2 - 1; // -1 (left wing) .. 0 (hearth center) .. +1 (right wing)
      const spread = count === 2 ? 32 : count <= 4 ? 58 : count <= 6 ? 72 : 82;
      const leftPct = 50 + t * (spread * 0.5);
      // Center-back stands near hearth rug back edge; outer wings curve toward camera foreground
      const curve = 1 - Math.pow(t, 2); // 1 at hearth center, 0 at wings
      const bottomPx = Math.round(120 + curve * (count >= 7 ? 74 : 52));
      const scale = 1.02 - curve * (count >= 7 ? 0.16 : 0.12);
      const zIndex = Math.round(30 - curve * 16);
      const facingDeg = -t * 3.5;
      return { pid, leftPct, bottomPx, scale, zIndex, ring: 'front', facingDeg };
    });
  }

  // Tier 2 & 3 (10-20P): 2-Ring Concentric Lodge Amphitheater Horseshoe (Zero spreadsheet grids!)
  const backCount = Math.ceil(count * 0.52);
  const backIds = seats.slice(0, backCount);
  const frontIds = seats.slice(backCount);
  const isMega = count >= 15;

  const out: SeatPlacement[] = [];

  backIds.forEach((pid, idx) => {
    const t = backIds.length <= 1 ? 0 : (idx / (backIds.length - 1)) * 2 - 1;
    const leftPct = 50 + t * (isMega ? 43 : 40);
    const curve = 1 - Math.pow(t, 2);
    const bottomPx = Math.round((isMega ? 200 : 186) + curve * (isMega ? 46 : 38));
    const scale = (isMega ? 0.77 : 0.84) - curve * 0.06;
    const zIndex = Math.round(18 - curve * 8);
    out.push({ pid, leftPct, bottomPx, scale, zIndex, ring: 'back', facingDeg: -t * 4 });
  });

  frontIds.forEach((pid, idx) => {
    const t = frontIds.length <= 1 ? 0 : (idx / (frontIds.length - 1)) * 2 - 1;
    const leftPct = 50 + t * (isMega ? 41 : 38);
    const curve = 1 - Math.pow(t, 2);
    const bottomPx = Math.round((isMega ? 92 : 98) + curve * (isMega ? 36 : 32));
    const scale = (isMega ? 0.88 : 0.96) - curve * 0.05;
    const zIndex = Math.round(32 - curve * 8);
    out.push({ pid, leftPct, bottomPx, scale, zIndex, ring: 'front', facingDeg: -t * 3 });
  });

  return out;
}

/**
 * Brushed-Gold & Warm Parchment 3D Nameplate beneath each hearth pedestal,
 * featuring P# badge, VIP crown, 3D Magnifying Glass peek pip, and Mystery Clue ribbon.
 */
function LodgeSeatNameplate({
  player,
  gift,
  isVip,
  isHighlighted,
  isCooldown,
  compact = false,
}: {
  player: Player;
  gift: Gift | undefined;
  isVip: boolean;
  isHighlighted: boolean;
  isCooldown: boolean;
  compact?: boolean;
}) {
  const hasPeeks = (player.peeksAvailable ?? 0) > 0;

  return (
    <div
      className={`flex flex-col items-center gap-0.5 -mt-1.5 relative z-30 ${
        compact ? 'w-[116px]' : 'w-[144px]'
      }`}
    >
      <div
        className={`relative w-full rounded-xl border-2 px-2 py-0.5 text-center shadow-[0_8px_18px_rgba(0,0,0,0.68)] transition-all ${
          isHighlighted
            ? 'bg-gradient-to-b from-[#fff9e6] to-[#f8db8c] border-white shadow-[0_0_22px_rgba(251,191,36,0.85)]'
            : 'bg-gradient-to-b from-[#fdf5e6]/98 to-[#ebd5b0]/98 border-[#d99f4c]'
        }`}
      >
        <div className="flex items-center justify-center gap-1 min-w-0">
          <span className="rounded-md bg-gradient-to-b from-[#c81e1e] to-[#7f1d1d] border border-amber-200/80 px-1 py-0 text-[8.5px] font-black text-amber-50 shrink-0 leading-tight">
            P{player.playerNumber}
          </span>
          <span
            className={`font-display font-black text-[#5c1212] truncate leading-tight ${
              compact ? 'text-[10.5px]' : 'text-xs xl:text-[13px]'
            }`}
          >
            {player.name}
          </span>
          {isVip && <Crown className="h-3 w-3 text-amber-600 fill-amber-400 shrink-0" />}
          {hasPeeks && (
            <img
              src="/art/ui/game-kit/badge-peek-glass-3d.png"
              alt="Peek Ready"
              title={`${player.peeksAvailable} Secret Peek(s) Ready`}
              draggable={false}
              className="h-4 w-4 object-contain drop-shadow shrink-0"
            />
          )}
        </div>
      </div>

      {/* Mystery Gift Clue Pill */}
      {gift && (
        <div
          className={`max-w-full truncate rounded-full bg-[#2b1409]/94 border border-amber-300/50 px-2 py-0 text-amber-100 font-extrabold shadow ${
            compact ? 'text-[8.5px]' : 'text-[9.5px]'
          }`}
        >
          #{gift.labelNumber} &ldquo;{gift.clue}&rdquo;
        </div>
      )}

      {isCooldown && !compact && (
        <span className="rounded-full bg-sky-950/92 border border-sky-300/60 px-2 py-0 text-[8px] font-black uppercase tracking-wider text-sky-200">
          Cooling Down
        </span>
      )}
    </div>
  );
}

/**
 * Full-Body 3D Standing Pixar Character standing on a carved honey-walnut Lodge Hearth Pedestal,
 * flanked by their true 3D patterned Wrapped Gift Box, idle breathing animation, & Step-Onto-Rug highlight!
 */
function HearthPedestalSeat({
  player,
  gift,
  isVip,
  isHighlighted,
  isBombHolder,
  isBlownUp,
  isCooldown,
  compact = false,
  hero = false,
  facingDeg = 0,
  omitSeatAttr = false,
}: {
  player: Player;
  gift: Gift | undefined;
  isVip: boolean;
  isHighlighted: boolean;
  isBombHolder: boolean;
  isBlownUp: boolean;
  isCooldown: boolean;
  compact?: boolean;
  hero?: boolean;
  facingDeg?: number;
  omitSeatAttr?: boolean;
}) {
  const avatarInfo = AVATAR_3D_MAP[player.avatar];
  const shielded = player.roundLocked || (player.safeShieldRounds ?? 0) > 0;

  const figSize = hero
    ? 'h-[164px] w-[114px] xl:h-[188px] xl:w-[132px]'
    : compact
      ? 'h-[106px] w-[76px] xl:h-[118px] xl:w-[86px]'
      : 'h-[144px] w-[104px] xl:h-[164px] xl:w-[118px]';

  const pedSize = hero
    ? 'w-[172px] h-[54px]'
    : compact
      ? 'w-[118px] h-[36px]'
      : 'w-[152px] h-[46px]';

  const idleDelay = (player.playerNumber % 7) * 0.34;
  const idleDur = 2.6 + (player.playerNumber % 4) * 0.32;

  return (
    <motion.div
      layout
      data-seat-player-id={omitSeatAttr ? undefined : player.id}
      animate={{
        scale: isBombHolder || isBlownUp ? 1.12 : isHighlighted && !hero ? 1.08 : 1,
        y: isHighlighted && !hero ? 12 : 0, // Step-Forward onto the center rug!
      }}
      transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      className="relative flex flex-col items-center select-none"
    >
      {/* Active Turn / Target Golden Floor Spotlight Cone */}
      {(isHighlighted || isBombHolder) && (
        <>
          <div
            className={`pointer-events-none absolute -inset-x-5 -top-8 bottom-3 rounded-full blur-xl ${
              isBombHolder || isBlownUp ? 'bg-red-500/48 animate-pulse' : 'bg-amber-300/40'
            }`}
          />
          {!hero && (
            <div className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 w-[115%] h-8 rounded-full bg-amber-300/35 blur-md" />
          )}
        </>
      )}

      {/* Bouncing Die-Cut 3D Sparking Hot Potato Bomb */}
      {isBombHolder && (
        <motion.div
          animate={{ y: [0, -11, 0], rotate: [-7, 7, -7] }}
          transition={{ duration: 0.44, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-13 z-40 flex flex-col items-center pointer-events-none"
        >
          <img
            src="/art/ui/game-kit/prop-bomb-3d.png"
            alt="Hot Potato Bomb"
            draggable={false}
            className="h-14 w-14 object-contain drop-shadow-[0_0_20px_rgba(239,68,68,0.95)]"
          />
          <span className="-mt-1 rounded-full bg-gradient-to-b from-red-500 to-red-800 border-2 border-amber-200 px-2 py-0 text-[9px] font-black uppercase text-white shadow-lg">
            PASS IT!
          </span>
        </motion.div>
      )}

      {/* Character + Gift Ensemble Standing Atop the Carved Walnut Hearth Pedestal */}
      <div className="relative flex flex-col items-center">
        <div className="relative z-10 flex items-end justify-center -mb-5">
          {/* Staggered Idle Breathing + Subtle Inward Turn + Active Bounce */}
          <motion.div
            className={`relative ${figSize} flex items-end justify-center`}
            style={{ transformOrigin: 'bottom center' }}
            animate={
              isHighlighted
                ? { y: [0, -8, 0], scaleY: [1, 1.03, 1], rotate: facingDeg * 0.35 }
                : { y: [0, -2.5, 0], scaleY: [1, 1.016, 1], rotate: facingDeg }
            }
            transition={{
              duration: isHighlighted ? 1.55 : idleDur,
              delay: isHighlighted ? 0 : idleDelay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            {/* Ground Contact Shadow */}
            <span
              className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-[78%] h-3.5 rounded-full bg-black/60 blur-[4px]"
              aria-hidden="true"
            />
            {avatarInfo ? (
              <img
                src={avatarInfo.bustSrc}
                alt={avatarInfo.label}
                draggable={false}
                className="relative z-10 h-full w-full object-contain object-bottom pointer-events-none"
                style={{
                  filter: isBombHolder
                    ? 'drop-shadow(0 0 14px rgba(239,68,68,0.95))'
                    : isHighlighted
                      ? 'drop-shadow(0 0 12px rgba(253,224,71,0.92)) drop-shadow(0 8px 14px rgba(0,0,0,0.68))'
                      : 'drop-shadow(0 8px 14px rgba(0,0,0,0.68))',
                }}
              />
            ) : (
              <div className="relative z-10 text-5xl pb-2">{player.avatar}</div>
            )}
          </motion.div>

          {/* True 3D Patterned Wrapped Gift Sitting Beside Character on Pedestal */}
          <div className="relative z-20 -ml-4 mb-1 shrink-0">
            <WrappedGift3D
              gift={gift}
              fallbackIndex={player.playerNumber}
              padlockRounds={player.padlockRoundsLeft}
              shielded={shielded}
              size={hero ? 'lg' : compact ? 'xs' : 'sm'}
            />
          </div>
        </div>

        {/* 3D Carved Honey-Walnut Lodge Hearth Pedestal Base (Suggestion #1) */}
        <div className={`relative z-0 ${pedSize} flex items-center justify-center pointer-events-none`}>
          {/* Warm Firelight Floor Bounce Under Pedestal */}
          <span
            className="pointer-events-none absolute inset-x-2 -bottom-1 h-4 rounded-full bg-black/65 blur-[5px]"
            aria-hidden="true"
          />
          <img
            src="/art/ui/game-kit/hearth-pedestal.png"
            alt=""
            draggable={false}
            className={`h-full w-full object-fill ${
              isHighlighted
                ? 'drop-shadow-[0_0_16px_rgba(253,224,71,0.8)]'
                : 'drop-shadow-[0_6px_10px_rgba(0,0,0,0.72)]'
            }`}
          />
        </div>
      </div>

      {/* Nameplate + Clue */}
      <LodgeSeatNameplate
        player={player}
        gift={gift}
        isVip={isVip}
        isHighlighted={isHighlighted}
        isCooldown={isCooldown}
        compact={compact}
      />
    </motion.div>
  );
}

/**
 * Universal 3D Gift-Swap Bezier Arc + Flying Exact 3D Gift Box Overlay:
 * 1. Animates `state.lastSwapAnimation` across ALL tiers (2-20P) using live affine-inverted DOM coordinates.
 * 2. Uses each player's exact 3D patterned gift sprite (`get3DGiftSprite`) so the real box lifts & flies!
 */
function GiftSwapArcOverlay({
  state,
  stageRef,
  activeSwap,
}: {
  state: RoomState;
  stageRef: React.RefObject<HTMLDivElement | null>;
  activeSwap: ActiveSwapVisual | null;
}) {
  const [rects, setRects] = useState<Record<string, SeatRect>>({});
  const [stageSize, setStageSize] = useState({ w: 1280, h: 720 });
  const originProbeRef = useRef<HTMLSpanElement | null>(null);
  const xProbeRef = useRef<HTMLSpanElement | null>(null);
  const yProbeRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const root = stageRef.current;
      const oEl = originProbeRef.current;
      const xEl = xProbeRef.current;
      const yEl = yProbeRef.current;
      if (!root || !oEl || !xEl || !yEl) return;

      const localW = root.clientWidth;
      const localH = root.clientHeight;
      if (localW <= 0 || localH <= 0) return;

      // Exact 2D affine basis inversion from viewport pixels back into root's unscaled,
      // unrotated local CSS pixel space (immune to LandscapeViewportShell scale() & rotate(±90deg)!).
      const o = oEl.getBoundingClientRect();
      const px = xEl.getBoundingClientRect();
      const py = yEl.getBoundingClientRect();
      const ux = (px.left - o.left) / 100;
      const uy = (px.top - o.top) / 100;
      const vx = (py.left - o.left) / 100;
      const vy = (py.top - o.top) / 100;
      const det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-6) return;

      setStageSize({ w: localW, h: localH });
      const next: Record<string, SeatRect> = {};
      const nodes = root.querySelectorAll<HTMLElement>('[data-seat-player-id]');
      nodes.forEach((node) => {
        const pid = node.dataset.seatPlayerId;
        if (!pid) return;
        const b = node.getBoundingClientRect();
        const dx = b.left + b.width * 0.5 - o.left;
        const dy = b.top + b.height * 0.52 - o.top;
        const localX = (dx * vy - dy * vx) / det;
        const localY = (ux * dy - uy * dx) / det;
        next[pid] = {
          cx: localX,
          cy: localY,
        };
      });
      setRects(next);
    };

    measure();
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 380);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [
    stageRef,
    state.seatOrder.length,
    state.phase,
    state.lastSwapAnimation?.id,
    state.chaos?.eventId,
    state.chaos?.bombExploded,
  ]);

  const previewArcs = useMemo(() => {
    const out: Array<{ from: string; to: string; color: string; bidirectional?: boolean }> = [];
    if (state.phase === 'chaos' && state.chaos) {
      if (state.chaos.eventId === 'conveyor-belt' && state.chaos.passMap) {
        Object.entries(state.chaos.passMap).forEach(([from, to]) => {
          out.push({ from, to, color: '#34d399', bidirectional: false });
        });
      } else if (state.chaos.eventId === 'cross-fire' && state.chaos.pairs) {
        state.chaos.pairs.forEach(([a, b]) => {
          out.push({ from: a, to: b, color: '#fde047', bidirectional: true });
        });
      } else if (state.chaos.eventId === 'hot-potato' && state.chaos.bombExploded && state.chaos.bombSwapPairs) {
        state.chaos.bombSwapPairs.forEach(([a, b]) => {
          out.push({ from: a, to: b, color: '#fb7185', bidirectional: true });
        });
      }
    }
    return out;
  }, [state.phase, state.chaos]);

  const buildCurve = (p1: SeatRect, p2: SeatRect, lift = 78) => {
    const mx = (p1.cx + p2.cx) * 0.5;
    const dist = Math.hypot(p2.cx - p1.cx, p2.cy - p1.cy);
    const arcLift = Math.max(52, Math.min(160, dist * 0.3 + lift * 0.38));
    const my = Math.min(p1.cy, p2.cy) - arcLift;
    return {
      d: `M ${p1.cx} ${p1.cy} Q ${mx} ${my} ${p2.cx} ${p2.cy}`,
      mx,
      my,
    };
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden">
      {/* Invisible 100px local-space basis probes for exact transform/rotation inversion */}
      <span ref={originProbeRef} className="pointer-events-none absolute left-0 top-0 h-0 w-0" aria-hidden="true" />
      <span ref={xProbeRef} className="pointer-events-none absolute left-[100px] top-0 h-0 w-0" aria-hidden="true" />
      <span ref={yProbeRef} className="pointer-events-none absolute left-0 top-[100px] h-0 w-0" aria-hidden="true" />

      <svg
        width={stageSize.w}
        height={stageSize.h}
        viewBox={`0 0 ${stageSize.w} ${stageSize.h}`}
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <marker id="lodgeArrowGold" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#fde047" />
          </marker>
          <marker id="lodgeArrowEmerald" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
          </marker>
          <marker id="lodgeArrowCrimson" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#fb7185" />
          </marker>
          <filter id="lodgeArcGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Live Pulsing Handoff Preview Beams */}
        {!activeSwap &&
          previewArcs.map((arc, idx) => {
            const p1 = rects[arc.from];
            const p2 = rects[arc.to];
            if (!p1 || !p2) return null;
            const { d } = buildCurve(p1, p2, 58);
            const markerId =
              arc.color === '#34d399'
                ? 'url(#lodgeArrowEmerald)'
                : arc.color === '#fb7185'
                  ? 'url(#lodgeArrowCrimson)'
                  : 'url(#lodgeArrowGold)';
            return (
              <motion.path
                key={`preview-${idx}`}
                d={d}
                fill="none"
                stroke={arc.color}
                strokeWidth="3.5"
                strokeDasharray="10 7"
                strokeLinecap="round"
                filter="url(#lodgeArcGlow)"
                markerEnd={markerId}
                markerStart={arc.bidirectional ? markerId : undefined}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0.55, 0.95, 0.55] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              />
            );
          })}

        {/* Active Animated Swap Arcs (`state.lastSwapAnimation`) */}
        {activeSwap &&
          activeSwap.pairs.map(([fromId, toId], idx) => {
            const p1 = rects[fromId];
            const p2 = rects[toId];
            if (!p1 || !p2) return null;
            const { d } = buildCurve(p1, p2, 88);
            return (
              <motion.path
                key={`swap-arc-${activeSwap.id}-${idx}`}
                d={d}
                fill="none"
                stroke={activeSwap.color}
                strokeWidth="5.5"
                strokeLinecap="round"
                filter="url(#lodgeArcGlow)"
                initial={{ pathLength: 0, opacity: 0.96 }}
                animate={{ pathLength: 1, opacity: [0.96, 0.96, 0] }}
                transition={{ duration: 2.1, ease: 'easeInOut' }}
              />
            );
          })}
      </svg>

      {/* Flying Exact 3D Wrapped Gift Boxes Along Swap Arcs! */}
      <AnimatePresence>
        {activeSwap &&
          activeSwap.pairs.slice(0, 10).flatMap(([fromId, toId], idx) => {
            const p1 = rects[fromId];
            const p2 = rects[toId];
            if (!p1 || !p2) return [];
            const isChain = activeSwap.color === '#34d399';
            const { mx, my } = buildCurve(p1, p2, 88);

            const pA = state.players[fromId];
            const pB = state.players[toId];
            const spriteA = get3DGiftSprite(pA ? state.gifts[pA.giftId] : null, idx);
            const spriteB = get3DGiftSprite(pB ? state.gifts[pB.giftId] : null, idx + 2);

            const items = [
              <motion.img
                key={`flying-gift-a-${activeSwap.id}-${idx}`}
                src={spriteA}
                alt=""
                draggable={false}
                initial={{ x: p1.cx - 30, y: p1.cy - 30, scale: 0.72, rotate: -14, opacity: 0 }}
                animate={{
                  x: [p1.cx - 30, mx - 30, p2.cx - 30],
                  y: [p1.cy - 30, my - 30, p2.cy - 30],
                  scale: [0.8, 1.38, 0.95, 0],
                  rotate: [-14, 12, -6, 0],
                  opacity: [0, 1, 1, 0],
                }}
                transition={{
                  duration: 1.48,
                  delay: Math.min(0.45, idx * 0.06),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="absolute top-0 left-0 h-[60px] w-[60px] object-contain drop-shadow-[0_10px_20px_rgba(253,224,71,0.9)]"
              />,
            ];
            if (!isChain) {
              items.push(
                <motion.img
                  key={`flying-gift-b-${activeSwap.id}-${idx}`}
                  src={spriteB}
                  alt=""
                  draggable={false}
                  initial={{ x: p2.cx - 28, y: p2.cy - 28, scale: 0.72, rotate: 14, opacity: 0 }}
                  animate={{
                    x: [p2.cx - 28, mx - 28, p1.cx - 28],
                    y: [p2.cy - 28, my + 24 - 28, p1.cy - 28],
                    scale: [0.8, 1.32, 0.92, 0],
                    rotate: [14, -12, 6, 0],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{
                    duration: 1.48,
                    delay: Math.min(0.45, idx * 0.06) + 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="absolute top-0 left-0 h-[56px] w-[56px] object-contain drop-shadow-[0_10px_20px_rgba(253,224,71,0.9)]"
                />
              );
            }
            return items;
          })}
      </AnimatePresence>

      {/* Painted 3D Crimson Ribbon Swap Callout Banner */}
      <AnimatePresence>
        {activeSwap && activeSwap.label && (
          <motion.div
            key={`swap-label-${activeSwap.id}`}
            initial={{ opacity: 0, y: 20, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            className="absolute top-[20%] left-1/2 -translate-x-1/2 z-50"
          >
            <div className="relative px-12 pt-5 pb-3.5 text-center">
              <img
                src="/art/ui/game-kit/crimson-ribbon-banner.png"
                alt=""
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_16px_32px_rgba(0,0,0,0.85)]"
              />
              <div
                className="relative z-10 flex items-center justify-center gap-2 font-display text-lg lg:text-2xl font-black text-[#fff9ec] whitespace-nowrap"
                style={{ textShadow: '0 2.5px 0 #4a0a0a, 0 4px 10px rgba(0,0,0,0.75)' }}
              >
                <Sparkles className="h-5 w-5 text-amber-300 shrink-0" />
                <span>{activeSwap.label}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function LodgeHearthStage({
  state,
  highlightIds = [],
  dimmed = false,
}: LodgeHearthStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const lastAnimIdRef = useRef<number>(state.lastSwapAnimation?.id ?? 0);
  const [activeSwap, setActiveSwap] = useState<ActiveSwapVisual | null>(null);

  // Trigger animated 3D flying gift swap whenever `state.lastSwapAnimation` advances!
  useEffect(() => {
    const anim = state.lastSwapAnimation;
    if (!anim || anim.id === lastAnimIdRef.current) return;
    lastAnimIdRef.current = anim.id;

    const lower = (anim.label || '').toLowerCase();
    const color =
      lower.includes('chain') || lower.includes('conveyor') || lower.includes('scramble')
        ? '#34d399'
        : lower.includes('bomb') || lower.includes('blast') || lower.includes('potato')
          ? '#fb7185'
          : '#fde047';

    sfx.giftSwapWhoosh();
    setActiveSwap({ id: anim.id, pairs: anim.pairs, label: anim.label, color });
    const t = window.setTimeout(() => {
      setActiveSwap((cur) => (cur?.id === anim.id ? null : cur));
    }, 3400);
    return () => window.clearTimeout(t);
  }, [state.lastSwapAnimation?.id]);

  const seats = state.seatOrder.filter((id) => Boolean(state.players[id]));
  const count = seats.length;

  const isHighlighted = (pid: string) =>
    highlightIds.includes(pid) || state.activePlayerId === pid;

  const bombHolderId =
    state.phase === 'chaos' && state.chaos?.eventId === 'hot-potato' && !state.chaos.bombExploded
      ? state.chaos.bombHolderId
      : null;

  const blownUpIds =
    state.phase === 'chaos' && state.chaos?.eventId === 'hot-potato' && state.chaos.bombExploded
      ? state.chaos.blownUpIds || []
      : [];

  const placements = useMemo(() => computeHorseshoePlacements(seats, count), [seats.join(','), count]);
  const isCompactTier = count >= 8;

  // In 15-20P rooms, render focal active challenger / winner on a center-rug Hero Spotlight when no swap flight is running
  const spotlightIds = useMemo(() => {
    if (count < 15 || dimmed || activeSwap) return [];
    const focal: string[] = [];
    if (bombHolderId) focal.push(bombHolderId);
    else if (state.phase === 'reward' && state.reward?.winnerId) focal.push(state.reward.winnerId);
    else if (state.phase === 'challenge-select' && state.activePlayerId) focal.push(state.activePlayerId);
    else if (state.phase === 'chaos' && state.chaos?.padlockTargetId) focal.push(state.chaos.padlockTargetId);
    return focal.filter((id) => Boolean(state.players[id])).slice(0, 2);
  }, [
    count,
    dimmed,
    activeSwap,
    bombHolderId,
    state.phase,
    state.reward?.winnerId,
    state.activePlayerId,
    state.chaos?.padlockTargetId,
    state.players,
  ]);

  return (
    <div ref={stageRef} className="relative h-full w-full overflow-hidden select-none">
      {/* 1. Full-Bleed Cozy Indoor North Pole Lodge Hearth Backdrop */}
      <img
        src="/art/lodge-hearth-bg.jpg"
        alt="Cozy North Pole Lodge Hearth"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Living Fireplace Flicker Glow + Warm Orange Floor Bounce on the Braided Rug */}
      <motion.div
        animate={{ opacity: [0.55, 0.85, 0.62, 0.9, 0.55], scale: [0.98, 1.04, 0.99, 1.05, 0.98] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 30% 24% at 50% 56%, rgba(255,155,55,0.28) 0%, rgba(255,120,30,0.08) 55%, transparent 100%), radial-gradient(ellipse 46% 22% at 50% 82%, rgba(255,180,85,0.18) 0%, transparent 100%)',
        }}
      />

      {/* Warm Lodge Contrast Vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 74% 62% at 50% 48%, rgba(255,190,95,0.08) 0%, rgba(16,8,4,0.24) 68%, rgba(10,5,2,0.58) 100%)',
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-[#120804]/78 via-[#120804]/25 to-transparent" />

      {/* Living Embers, Tree Twinkles & Snowy Window Drift */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {TREE_TWINKLES.map((tw, idx) => (
          <motion.span
            key={`tw-${idx}`}
            animate={{ opacity: [0.2, 1, 0.25], scale: [0.7, 1.35, 0.8] }}
            transition={{ duration: 1.9 + (idx % 3) * 0.5, delay: tw.delay, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              left: tw.left,
              top: tw.top,
              backgroundColor: tw.color,
              boxShadow: `0 0 10px ${tw.color}, 0 0 18px ${tw.color}`,
            }}
            className="absolute h-2 w-2 rounded-full"
          />
        ))}
        {HEARTH_EMBERS.map((e) => (
          <motion.span
            key={e.id}
            initial={{ y: 0, opacity: 0 }}
            animate={{ y: [-4, -105], opacity: [0, 0.88, 0], x: [0, (e.id % 2 === 0 ? 1 : -1) * 16] }}
            transition={{ duration: e.dur, delay: e.delay, repeat: Infinity, ease: 'easeOut' }}
            style={{ left: `${e.leftPct}%`, top: '57%', width: e.size, height: e.size }}
            className="absolute rounded-full bg-amber-300 shadow-[0_0_8px_#fb923c]"
          />
        ))}
        {WINDOW_FLAKES.map((f) => (
          <motion.span
            key={f.id}
            initial={{ y: 0, opacity: 0 }}
            animate={{ y: [0, 145], opacity: [0, 0.58, 0], x: [0, (f.id % 2 === 0 ? 1 : -1) * 12] }}
            transition={{ duration: f.dur, delay: f.delay, repeat: Infinity, ease: 'linear' }}
            style={{ left: `${f.leftPct}%`, top: '12%', width: f.size, height: f.size }}
            className="absolute rounded-full bg-white/90"
          />
        ))}
      </div>

      {/* 2. ADAPTIVE 2.5D HORSESHOE CHARACTER + HEARTH PEDESTAL + 3D GIFT STAGE (2-20 PLAYERS!) */}
      <div
        className={`relative z-10 h-full w-full transition-opacity duration-300 ${
          dimmed ? 'opacity-15 pointer-events-none' : 'opacity-100'
        }`}
      >
        {placements.map((slot) => {
          const player = state.players[slot.pid];
          if (!player) return null;
          const gift = state.gifts[player.giftId];
          const hi = isHighlighted(slot.pid);
          const hasBomb = bombHolderId === slot.pid;
          const blown = blownUpIds.includes(slot.pid);

          // Step-Onto-The-Rug Spotlight gently shifts active player inward on smaller/medium tiers
          const rugShiftLeft =
            hi && count <= 14 ? slot.leftPct + (50 - slot.leftPct) * 0.08 : slot.leftPct;
          const activeZ = hasBomb || hi ? 36 : slot.zIndex;

          return (
            <div
              key={slot.pid}
              style={{
                position: 'absolute',
                left: `${rugShiftLeft}%`,
                bottom: `${slot.bottomPx}px`,
                transform: `translateX(-50%) scale(${slot.scale})`,
                transformOrigin: 'bottom center',
                zIndex: activeZ,
                transition: 'left 320ms ease, bottom 320ms ease',
              }}
            >
              <HearthPedestalSeat
                player={player}
                gift={gift}
                isVip={state.vipPlayerId === slot.pid}
                isHighlighted={hi}
                isBombHolder={hasBomb}
                isBlownUp={blown}
                isCooldown={isPlayerOnHotSeatCooldown(player, state.globalTurnCounter || 0)}
                compact={isCompactTier || slot.ring === 'back'}
                facingDeg={slot.facingDeg}
              />
            </div>
          );
        })}

        {/* Hero Center-Rug Foreground Spotlight for 15-20P Mega Parties */}
        <AnimatePresence>
          {spotlightIds.length > 0 && (
            <motion.div
              key={`mega-spot-${spotlightIds.join('-')}`}
              initial={{ opacity: 0, scale: 0.85, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 14 }}
              transition={{ type: 'spring', stiffness: 330, damping: 24 }}
              className="pointer-events-none absolute inset-x-0 bottom-[102px] z-38 flex justify-center"
            >
              <div className="relative rounded-[2rem] px-10 py-5 flex items-end gap-8">
                <img
                  src="/art/ui/game-kit/wood-card-tile.png"
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_22px_50px_rgba(0,0,0,0.92)]"
                />
                <div className="relative z-10 flex items-end gap-8 pt-2">
                  {spotlightIds.map((pid) => {
                    const player = state.players[pid];
                    if (!player) return null;
                    return (
                      <HearthPedestalSeat
                        key={`spot-${pid}`}
                        player={player}
                        gift={state.gifts[player.giftId]}
                        isVip={state.vipPlayerId === pid}
                        isHighlighted
                        isBombHolder={bombHolderId === pid}
                        isBlownUp={blownUpIds.includes(pid)}
                        isCooldown={false}
                        hero
                        omitSeatAttr
                      />
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. Universal Flying 3D Gift Swap Arcs & Live Handoff Preview Beams */}
      {!dimmed && (
        <GiftSwapArcOverlay state={state} stageRef={stageRef} activeSwap={activeSwap} />
      )}
    </div>
  );
}
