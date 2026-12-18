import { motion } from 'framer-motion';
import type { Gift } from '../../shared/types';

export function get3DGiftSprite(
  gift?: Pick<Gift, 'labelNumber' | 'id'> | null,
  fallbackIdx = 0
): string {
  const num = gift?.labelNumber ?? fallbackIdx + 1;
  const idx = ((((num - 1) % 8) + 8) % 8) + 1;
  return `/art/gifts/gift-box-${idx}.png`;
}

export type Gift3DSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<Gift3DSize, string> = {
  xs: 'h-9 w-9',
  sm: 'h-12 w-12',
  md: 'h-16 w-16',
  lg: 'h-20 w-20 xl:h-24 xl:w-24',
  xl: 'h-28 w-28 xl:h-32 xl:w-32',
};

const TAG_CLASSES: Record<Gift3DSize, string> = {
  xs: 'px-1 py-0 text-[8px]',
  sm: 'px-1.5 py-0.5 text-[9px]',
  md: 'px-1.5 py-0.5 text-[10px]',
  lg: 'px-2 py-0.5 text-xs',
  xl: 'px-2.5 py-0.5 text-sm',
};

export interface WrappedGift3DProps {
  gift?: Gift | null;
  fallbackIndex?: number;
  padlockRounds?: number;
  shielded?: boolean;
  size?: Gift3DSize;
  showTag?: boolean;
  showHotBadge?: boolean;
  className?: string;
}

/**
 * Tactile 3D Pixar-grade Patterned Wrapped Gift Box with hanging `#N` kraft/gold tag,
 * 3D chained padlock clasp, frosted crystal shield dome, and "Most Wanted" Hot Gift aura.
 */
export function WrappedGift3D({
  gift,
  fallbackIndex = 0,
  padlockRounds = 0,
  shielded = false,
  size = 'md',
  showTag = true,
  showHotBadge = true,
  className = '',
}: WrappedGift3DProps) {
  const spriteSrc = get3DGiftSprite(gift, fallbackIndex);
  const dims = SIZE_CLASSES[size];
  const tagDims = TAG_CLASSES[size];
  const isPadlocked = padlockRounds > 0;
  const stealCount = gift?.stealCount ?? 0;
  const isHotGift = showHotBadge && stealCount >= 2;
  const numLabel = gift?.labelNumber ?? fallbackIndex + 1;

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${dims} ${className}`}>
      {/* "Most Wanted" Hot Gift Golden Sparkle Aura (2+ Steals) */}
      {isHotGift && (
        <motion.div
          animate={{ opacity: [0.45, 0.9, 0.45], scale: [0.94, 1.08, 0.94] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -inset-1.5 rounded-full bg-radial from-amber-300/60 via-orange-400/25 to-transparent blur-md"
        />
      )}

      {/* Frosted Sky-Blue Shield Glow */}
      {shielded && !isPadlocked && (
        <motion.div
          animate={{ opacity: [0.45, 0.82, 0.45] }}
          transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -inset-1 rounded-2xl bg-sky-400/25 ring-2 ring-sky-200/80 shadow-[0_0_16px_rgba(56,189,248,0.65)]"
        />
      )}

      {/* Brushed Gold Padlock Aura */}
      {isPadlocked && (
        <div className="pointer-events-none absolute -inset-1 rounded-2xl bg-amber-400/22 ring-2 ring-amber-300/85 shadow-[0_0_18px_rgba(251,191,36,0.68)]" />
      )}

      {/* Main 3D Patterned Wrapped Gift Sprite */}
      <img
        src={spriteSrc}
        alt={gift ? `Gift #${gift.labelNumber}` : 'Christmas Gift'}
        draggable={false}
        className="relative z-10 h-full w-full object-contain pointer-events-none drop-shadow-[0_10px_16px_rgba(0,0,0,0.68)]"
      />

      {/* Tilted Physical Kraft/Gold Gift Hang-Tag (#N) */}
      {showTag && (
        <span
          className={`pointer-events-none absolute -bottom-1 -left-1 z-20 -rotate-6 rounded-md bg-gradient-to-b from-[#fff7dc] to-[#efc76a] border border-[#8c430c] font-display font-black text-[#4f1710] shadow-[0_3px_8px_rgba(0,0,0,0.65)] leading-none tabular-nums ${tagDims}`}
        >
          #{numLabel}
        </span>
      )}

      {/* 3D Brushed-Gold Padlock Clasp Overlay */}
      {isPadlocked && (
        <div className="pointer-events-none absolute -top-1.5 -right-2 z-30 flex flex-col items-center">
          <img
            src="/art/ui/game-kit/badge-padlock-3d.png"
            alt={`Padlocked ${padlockRounds}R`}
            draggable={false}
            className={`${
              size === 'xs' ? 'h-5 w-5' : size === 'sm' ? 'h-6 w-6' : 'h-8 w-8'
            } object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]`}
          />
          <span className="-mt-1.5 rounded-full bg-amber-300 border border-[#5c2606] px-1 py-0 text-[8px] font-black text-[#3b1702] shadow leading-tight">
            {padlockRounds}R
          </span>
        </div>
      )}

      {/* 3D Icy Crystal Shield Badge */}
      {!isPadlocked && shielded && (
        <img
          src="/art/ui/game-kit/badge-shield-3d.png"
          alt="Shielded Gift"
          draggable={false}
          className={`pointer-events-none absolute -top-1.5 -right-1.5 z-30 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.78)] ${
            size === 'xs' ? 'h-5 w-5' : size === 'sm' ? 'h-6 w-6' : 'h-8 w-8'
          }`}
        />
      )}

      {/* Suggestion #3: Most Wanted Hot Gift Wax-Seal Charm (2+ Steals) */}
      {isHotGift && !isPadlocked && !shielded && (
        <div className="pointer-events-none absolute -top-2 -right-2 z-30 flex items-center">
          <img
            src="/art/ui/game-kit/badge-hot-flame-3d.png"
            alt={`Hot Gift (${stealCount} steals)`}
            draggable={false}
            className={`${
              size === 'xs' ? 'h-5 w-5' : size === 'sm' ? 'h-6 w-6' : 'h-8 w-8'
            } object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]`}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Interactive 3D Box + Lid Pop-Open component used by `BigRevealCeremony` (Finale)
 * and `PeekListDrawer` (Hold-to-Lift Gift Lid privacy reveal!).
 */
export function UnwrappingGift3D({
  gift,
  unwrapped,
  size = 'md',
  className = '',
}: {
  gift?: Gift | null;
  unwrapped: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dims = SIZE_CLASSES[size];

  if (!unwrapped) {
    return (
      <motion.div
        animate={{ rotate: [-1.5, 1.5, -1.5], y: [0, -2, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        className={`inline-flex items-center justify-center ${className}`}
      >
        <WrappedGift3D gift={gift} size={size} showTag showHotBadge={false} />
      </motion.div>
    );
  }

  const lidLift = size === 'lg' ? -30 : size === 'md' ? -22 : -15;

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${dims} ${className}`}>
      {/* Golden Radiance Burst */}
      <motion.div
        initial={{ opacity: 0, scale: 0.4 }}
        animate={{ opacity: [0.55, 0.9, 0.65], scale: [0.95, 1.15, 1.05] }}
        transition={{ duration: 2.0, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -inset-2 rounded-full bg-radial from-amber-200/85 via-amber-400/35 to-transparent blur-md"
      />

      {/* Open Gift Base */}
      <img
        src="/art/gifts/gift-open-base.png"
        alt="Opened Christmas Gift"
        draggable={false}
        className="relative z-10 h-full w-full object-contain pointer-events-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.75)]"
      />

      {/* Popped-Off Tilted Lid Hovering Above */}
      <motion.img
        src="/art/gifts/gift-open-lid.png"
        alt=""
        draggable={false}
        initial={{ y: 2, rotate: 0, scale: 0.95, opacity: 0.9 }}
        animate={{ y: lidLift, x: 4, rotate: -14, scale: 0.88, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 340, damping: 18 }}
        className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto h-[74%] w-[74%] object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.72)]"
      />

      {gift && (
        <span className="pointer-events-none absolute -bottom-1 -left-1 z-30 -rotate-6 rounded-md bg-gradient-to-b from-[#fff7dc] to-[#efc76a] border border-[#8c430c] px-1.5 py-0 text-[9px] font-display font-black text-[#4f1710] shadow">
          #{gift.labelNumber}
        </span>
      )}
    </div>
  );
}
