import {
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react';

/**
 * Dynamically shrinks font size between `maxPx` and `minPx` so labels, banners,
 * booth titles, and Santa's dialogue ALWAYS stay inside their grooved wood / ribbon bounds
 * at any viewport size or word count.
 */
export function AutoFitText({
  children,
  maxPx = 20,
  minPx = 10,
  maxLines,
  className = '',
  style,
}: {
  children: ReactNode;
  maxPx?: number;
  minPx?: number;
  maxLines?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [fontSize, setFontSize] = useState(maxPx);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    let rafId = 0;
    const fit = () => {
      const node = ref.current;
      if (!node) return;
      let lo = minPx;
      let hi = maxPx;
      let best = minPx;

      // Binary search largest integer px that fits both width and height cleanly
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        node.style.fontSize = `${mid}px`;
        const fitsW = node.scrollWidth <= node.clientWidth + 1;
        const fitsH =
          node.clientHeight <= 0 || node.scrollHeight <= node.clientHeight + 1;
        if (fitsW && fitsH) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      node.style.fontSize = `${best}px`;
      setFontSize((prev) => (prev === best ? prev : best));
    };

    fit();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(fit);
          })
        : null;
    ro?.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [children, maxPx, minPx, maxLines]);

  const useFlexLayout = /\b(?:inline-)?flex\b/.test(className);

  return (
    <div
      ref={ref}
      className={`min-w-0 max-w-full overflow-hidden ${className}`}
      style={{
        fontSize: `${fontSize}px`,
        ...(maxLines && !useFlexLayout
          ? {
              display: '-webkit-box',
              WebkitLineClamp: maxLines,
              WebkitBoxOrient: 'vertical',
            }
          : {}),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Fluffy 3D snow-cap ridge retained for legacy modal accents */
export function SnowCapTop({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 top-0 overflow-visible z-20 ${
        compact ? '-mt-2 h-4' : '-mt-2.5 h-6'
      }`}
    >
      <svg
        viewBox="0 0 320 34"
        preserveAspectRatio="none"
        className="w-full h-full drop-shadow-[0_3px_4px_rgba(30,58,138,0.38)]"
      >
        <defs>
          <linearGradient id="mayhem-snow-cap" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#eef6ff" />
            <stop offset="100%" stopColor="#c7dcf8" />
          </linearGradient>
        </defs>
        <path
          d="M4,24 C8,8 30,2 62,6 C88,9 114,2 152,5 C190,8 220,1 258,6 C290,10 312,8 316,24 C312,30 296,29 282,23 C268,18 250,28 228,25 C206,22 188,16 164,23 C140,30 118,19 94,24 C70,29 52,17 34,25 C20,30 8,28 4,24 Z"
          fill="url(#mayhem-snow-cap)"
        />
      </svg>
    </div>
  );
}

/** Cute holly leaves + 3 red berries corner accent */
export function HollyAccent({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 42 32" className={`pointer-events-none ${className}`} aria-hidden="true">
      <path
        d="M21 16 C14 7 4 9 3 16 C8 18 11 22 9 27 C15 25 19 22 21 16 Z"
        fill="#15803d"
        stroke="#052e16"
        strokeWidth="1.4"
      />
      <path
        d="M21 16 C28 7 38 9 39 16 C34 18 31 22 33 27 C27 25 23 22 21 16 Z"
        fill="#16a34a"
        stroke="#052e16"
        strokeWidth="1.4"
      />
      <circle cx="17.5" cy="18.5" r="3.7" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1" />
      <circle cx="24.5" cy="18.5" r="3.7" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1" />
      <circle cx="21" cy="14" r="3.9" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1" />
      <circle cx="19.8" cy="12.8" r="1.2" fill="#fecaca" />
    </svg>
  );
}

const BUTTON_ART_MAP: Record<'red' | 'green' | 'gold' | 'wood', string> = {
  red: '/art/ui/btn-red-blank.png',
  green: '/art/ui/btn-green-blank.png',
  gold: '/art/ui/game-kit/btn-gold-blank.png',
  wood: '/art/ui/wood-header-blank.png',
};

const BUTTON_TEXT_SHADOW: Record<'red' | 'green' | 'gold' | 'wood', string> = {
  red: '0 2.5px 0 #4a0b0b, 0 5px 12px rgba(0,0,0,0.68)',
  green: '0 2.5px 0 #0b3a17, 0 5px 12px rgba(0,0,0,0.68)',
  gold: '0 2px 0 #5a2705, 0 4px 10px rgba(45,16,2,0.72)',
  wood: '0 2px 0 #2e1305, 0 4px 10px rgba(0,0,0,0.72)',
};

/**
 * Authentic Painted 3D Snow-Capped Holiday Button backed directly by our 3D PNG assets
 * (`/art/ui/btn-red-blank.png`, `btn-green-blank.png`, `btn-gold-blank.png`, `wood-header-blank.png`).
 */
export function MayhemWoodButton({
  variant = 'red',
  size = 'lg',
  showSnow: _showSnow = true,
  showHolly: _showHolly = true,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'red' | 'green' | 'gold' | 'wood';
  size?: 'sm' | 'md' | 'lg';
  showSnow?: boolean;
  showHolly?: boolean;
  children: ReactNode;
}) {
  const artSrc = BUTTON_ART_MAP[variant] || BUTTON_ART_MAP.red;
  const sizing =
    size === 'lg'
      ? 'min-h-[60px] px-9 pt-3.5 pb-2.5 text-xl sm:text-2xl'
      : size === 'md'
        ? 'min-h-[48px] px-7 pt-3 pb-2 text-base sm:text-lg'
        : 'min-h-[38px] px-5 pt-2 pb-1.5 text-xs sm:text-sm';

  return (
    <button
      {...rest}
      className={`relative inline-flex items-center justify-center gap-2 font-display font-black tracking-wide text-[#fff9ed] transition-transform duration-100 hover:brightness-110 active:translate-y-0.5 active:scale-[0.98] disabled:opacity-45 disabled:saturate-50 disabled:cursor-not-allowed select-none cursor-pointer ${sizing} ${className}`}
      style={{
        textShadow: BUTTON_TEXT_SHADOW[variant],
      }}
    >
      <img
        src={artSrc}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.62)]"
      />
      <span className="relative z-10 flex items-center justify-center gap-2 leading-tight">
        {children}
      </span>
    </button>
  );
}

/**
 * True CSS 9-Slice Gold-Trimmed Recessed Walnut Plaque (`/art/ui/game-kit/santa-broadcast-plaque.png`, 775x197).
 * Measured recessed groove sits strictly at `top:53 right:85 bottom:45 left:85` so corners never stretch
 * and text/badges stay cleanly inside the dark carved walnut trough at any width or screen size.
 */
export function MayhemGroovedPlaque({
  size = 'md',
  className = '',
  style,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}) {
  const borderWidth =
    size === 'sm'
      ? '14px 24px 12px 24px'
      : size === 'lg'
        ? '22px 40px 18px 40px'
        : '18px 32px 15px 32px';

  return (
    <div
      {...rest}
      className={`relative box-border select-none ${className}`}
      style={{
        borderStyle: 'solid',
        borderWidth,
        borderImageSource: "url('/art/ui/game-kit/santa-broadcast-plaque.png')",
        borderImageSlice: '53 85 45 85 fill',
        borderImageRepeat: 'stretch',
        filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.72))',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/**
 * Painted 3D Sculpted Banner Header:
 * - `tone="red"`: uses `/art/ui/game-kit/crimson-ribbon-banner.png` (`776x197`) with an aspect-locked
 *   safe-box strictly inside the red ribbon face (`left:18% right:18% top:20% bottom:43%`, mid y=39%) + AutoFitText.
 * - `tone="wood"`: `size="sm"` uses crisp 9-sliced `MayhemGroovedPlaque` (retiring blurry wood-header-blank.png);
 *   `md`/`lg` uses `/art/ui/game-kit/lodge-top-arch.png` (`772x238`) locked to `left:23% right:23% top:34% bottom:30%`.
 * - `tone="plaque"`: uses 9-sliced `MayhemGroovedPlaque` for wide multi-item horizontal HUD headers.
 */
export function MayhemPlaqueHeader({
  children,
  tone = 'wood',
  size = 'md',
  className = '',
}: {
  children: ReactNode;
  tone?: 'wood' | 'red' | 'plaque';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  if (tone === 'plaque' || (tone === 'wood' && size === 'sm')) {
    return (
      <MayhemGroovedPlaque
        size={size === 'lg' ? 'md' : 'sm'}
        className={`inline-flex items-center justify-center font-display font-black text-[#fff8ea] text-center ${className}`}
        style={{
          textShadow: '0 2px 0 #2d1204, 0 4px 10px rgba(0,0,0,0.72)',
        }}
      >
        <AutoFitText
          maxPx={size === 'lg' ? 22 : size === 'sm' ? 16 : 19}
          minPx={10}
          maxLines={2}
          className="flex items-center justify-center gap-1.5 text-center leading-tight"
        >
          {children}
        </AutoFitText>
      </MayhemGroovedPlaque>
    );
  }

  if (tone === 'red') {
    const widthCls =
      size === 'lg'
        ? 'w-[min(92vw,560px)]'
        : size === 'sm'
          ? 'w-[min(78vw,280px)]'
          : 'w-[min(86vw,380px)]';
    const maxFont = size === 'lg' ? 24 : size === 'sm' ? 14 : 18;

    return (
      <div
        className={`relative aspect-[776/197] select-none shrink-0 ${widthCls} ${className}`}
        style={{
          textShadow: '0 2px 0 #4a0a0a, 0 4px 10px rgba(0,0,0,0.75)',
        }}
      >
        <img
          src="/art/ui/game-kit/crimson-ribbon-banner.png"
          alt=""
          draggable={false}
          className="pointer-events-none h-full w-full object-fill select-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.68)]"
        />
        <div
          className="absolute z-10 flex items-center justify-center text-center overflow-hidden px-1"
          style={{ left: '15%', right: '15%', top: '18%', bottom: '45%' }}
        >
          <AutoFitText
            maxPx={maxFont}
            minPx={8}
            maxLines={1}
            className="flex items-center justify-center gap-1.5 font-display font-black text-[#fff8ea] text-center leading-none whitespace-nowrap"
          >
            {children}
          </AutoFitText>
        </div>
      </div>
    );
  }

  // tone === 'wood' with size === 'md' | 'lg' -> aspect-locked `lodge-top-arch.png`
  const archWidth = size === 'lg' ? 'w-[min(90vw,520px)]' : 'w-[min(84vw,380px)]';
  return (
    <div
      className={`relative aspect-[772/238] select-none shrink-0 ${archWidth} ${className}`}
      style={{
        textShadow: '0 2px 0 #2d1204, 0 4px 10px rgba(0,0,0,0.72)',
      }}
    >
      <img
        src="/art/ui/game-kit/lodge-top-arch.png"
        alt=""
        draggable={false}
        className="pointer-events-none h-full w-full object-fill select-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.68)]"
      />
      <div
        className="absolute z-10 flex items-center justify-center text-center overflow-hidden px-1"
        style={{ left: '23%', right: '23%', top: '34%', bottom: '30%' }}
      >
        <AutoFitText
          maxPx={size === 'lg' ? 22 : 17}
          minPx={10}
          maxLines={2}
          className="flex items-center justify-center gap-1.5 font-display font-black text-[#fff8ea] text-center leading-tight"
        >
          {children}
        </AutoFitText>
      </div>
    </div>
  );
}

/**
 * Compact Carved-Walnut & Brass Square Icon Button (`/art/ui/game-kit/wood-square-btn.png`)
 * for HUD corner controls (Settings, Music, Santa Voice, SFX, Home, Help).
 */
export function MayhemWoodIconButton({
  size = 'md',
  active = false,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  children: ReactNode;
}) {
  const dims =
    size === 'lg'
      ? 'h-12 w-12 pt-1.5 text-base'
      : size === 'sm'
        ? 'h-9 w-9 pt-1 text-xs'
        : 'h-10 w-10 pt-1 text-sm';

  return (
    <button
      {...rest}
      className={`relative inline-flex items-center justify-center text-[#fff5dc] transition-transform duration-100 hover:brightness-110 active:scale-95 disabled:opacity-45 cursor-pointer select-none ${dims} ${
        active ? 'drop-shadow-[0_0_12px_rgba(253,224,71,0.75)]' : ''
      } ${className}`}
    >
      <img
        src="/art/ui/game-kit/wood-square-btn.png"
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.68)]"
      />
      <span className="relative z-10 flex items-center justify-center">{children}</span>
    </button>
  );
}

/**
 * True CSS 9-Slice Honey-Walnut Snow-Draped Card Tile (`/art/ui/game-kit/wood-card-tile.png`, 385x304).
 * Measured top snow + beveled border (`79 56 49 56` source pixels -> `22px 16px 14px 16px` CSS frame)
 * ensures 100% of card text, icons, and 3D gifts stay squarely inside the recessed wooden center!
 */
export function MayhemWoodCardTile({
  selected = false,
  urgent = false,
  disabled = false,
  compact = false,
  className = '',
  style,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  selected?: boolean;
  urgent?: boolean;
  disabled?: boolean;
  compact?: boolean;
  children: ReactNode;
}) {
  const borderWidth = compact ? '18px 13px 11px 13px' : '22px 16px 14px 16px';

  return (
    <div
      {...rest}
      className={`relative box-border select-none transition-transform duration-150 ${
        disabled ? 'opacity-50 saturate-50' : ''
      } ${
        selected
          ? 'ring-2 ring-[#fde047] rounded-2xl shadow-[0_0_24px_rgba(253,224,71,0.65)] scale-[1.015]'
          : urgent
            ? 'ring-2 ring-rose-400 rounded-2xl shadow-[0_0_22px_rgba(244,63,94,0.55)]'
            : ''
      } ${className}`}
      style={{
        borderStyle: 'solid',
        borderWidth,
        borderImageSource: "url('/art/ui/game-kit/wood-card-tile.png')",
        borderImageSlice: '79 56 49 56 fill',
        borderImageRepeat: 'stretch',
        filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.68))',
        ...style,
      }}
    >
      {children}
    </div>
  );
}
