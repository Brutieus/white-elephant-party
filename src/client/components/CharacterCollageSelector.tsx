import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AVATAR_3D_MAP } from './PlayerAvatar';
import { sfx } from '../lib/sound';

interface CollageSlot {
  id: string;
  leftPct: number; // center X % within locked-aspect group stage (symmetrically centered around 50%!)
  bottomPct: number; // feet Y % within locked-aspect group stage
  widthPct: number; // width % of group stage (`280x420` 2:3 full-body standing figure)
  baseZ: number;
}

/**
 * Symmetrically Centered 2-Row Full-Body 3D Pixar Group Lineup (6 Back Row + 6 Front Row):
 * - Hosted inside a locked-aspect stage (`aspect-[1.24/1]`) so across ALL screen shapes (phones, tablets, TVs),
 *   the curved 3D "Select Character" wooden arch sits DIRECTLY centered and snugly arched right over the avatars!
 * - All 12 living/humanoid characters are 100% solid full-bodied standing figures, cleanly spaced for easy phone tapping,
 *   with Santa (`🎅`) prominently front-and-center by default.
 */
const COLLAGE_SLOTS: CollageSlot[] = [
  // Back Row (6 characters symmetrically centered at 50%: 10, 26, 42, 58, 74, 90)
  { id: '👹', leftPct: 10, bottomPct: 43, widthPct: 18.0, baseZ: 10 }, // Grump
  { id: '🧊', leftPct: 26, bottomPct: 44, widthPct: 19.0, baseZ: 11 }, // Yeti
  { id: '🦌', leftPct: 42, bottomPct: 45, widthPct: 18.0, baseZ: 12 }, // Reindeer
  { id: '⛄', leftPct: 58, bottomPct: 45, widthPct: 18.0, baseZ: 12 }, // Snowman
  { id: '🐻‍❄️', leftPct: 74, bottomPct: 44, widthPct: 19.0, baseZ: 11 }, // Polar Bear
  { id: '💂', leftPct: 90, bottomPct: 43, widthPct: 17.5, baseZ: 10 }, // Nutcracker (Solid glossy boots!)

  // Front Row (6 characters symmetrically centered around 50%, with Santa front-center default!)
  { id: '🧝', leftPct: 11, bottomPct: 12, widthPct: 18.0, baseZ: 24 }, // Elf
  { id: '🍪', leftPct: 26, bottomPct: 12, widthPct: 17.0, baseZ: 25 }, // Gingerbread
  { id: '🎅', leftPct: 43, bottomPct: 11, widthPct: 21.0, baseZ: 30 }, // Santa (Front Hero Default!)
  { id: '🤶', leftPct: 60, bottomPct: 11, widthPct: 18.5, baseZ: 28 }, // Mrs. Claus
  { id: '🐘', leftPct: 75.5, bottomPct: 12, widthPct: 17.5, baseZ: 26 }, // White Elephant
  { id: '🐧', leftPct: 90, bottomPct: 12, widthPct: 16.5, baseZ: 24 }, // Penguin
];

const BANNER_VIEW_W = 434;
const BANNER_VIEW_H = 81;
const BANNER_MAX_TEXT_W = 282; // Safe inner crimson span between left & right holly berries
const BANNER_BASE_FONT = 27;

export function CharacterCollageSelector({
  selectedAvatar,
  onSelect,
}: {
  selectedAvatar: string;
  onSelect: (avatarId: string) => void;
}) {
  const selectedInfo = AVATAR_3D_MAP[selectedAvatar] || AVATAR_3D_MAP['🎅'];
  const bannerText = `Selected: ${selectedInfo?.label || 'Santa'}`;
  const measureRef = useRef<SVGTextElement | null>(null);
  const [fittedFontSize, setFittedFontSize] = useState(BANNER_BASE_FONT);

  const recomputeBannerFont = () => {
    const el = measureRef.current;
    if (!el) return;
    try {
      const rawLen = el.getComputedTextLength();
      if (rawLen > 0) {
        const ratio = rawLen > BANNER_MAX_TEXT_W ? BANNER_MAX_TEXT_W / rawLen : 1;
        setFittedFontSize(Math.max(12, Math.min(BANNER_BASE_FONT, BANNER_BASE_FONT * ratio)));
      }
    } catch {
      // Fallback character-count estimate if SVG not yet laid out
      const est = BANNER_BASE_FONT * Math.min(1, 16 / Math.max(1, bannerText.length));
      setFittedFontSize(Math.max(13, est));
    }
  };

  useLayoutEffect(() => {
    recomputeBannerFont();
  }, [bannerText]);

  useEffect(() => {
    let active = true;
    document.fonts?.ready?.then(() => {
      if (active) recomputeBannerFont();
    });
    return () => {
      active = false;
    };
  }, [bannerText]);

  return (
    <div className="relative h-full w-full flex items-center justify-center select-none">
      {/* Locked-Aspect Self-Contained Group Frame so "Select Character" ALWAYS arches directly over the 12 Avatars! */}
      <div className="relative h-full max-h-full aspect-[1.24/1] max-w-full mx-auto">
        {/* Pristine 3D Curved Snow-Capped Fairy-Light "Select Character" Arch Directly Over the Avatars */}
        <div
          className="pointer-events-none absolute top-[1%] left-1/2 -translate-x-1/2 w-[76%] z-40"
          style={{ filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.68))' }}
        >
          <img
            src="/art/ui/select-char-header.png"
            alt="Select Character"
            draggable={false}
            className="w-full h-auto object-contain block"
          />
        </div>

        {/* Interactive 12-Character Full-Body 3D Group Directly Under the Arch */}
        {COLLAGE_SLOTS.map((slot) => {
          const info = AVATAR_3D_MAP[slot.id];
          if (!info) return null;
          const isSelected = selectedAvatar === slot.id;

          return (
            <motion.button
              key={slot.id}
              type="button"
              onClick={() => {
                sfx.pop();
                onSelect(slot.id);
              }}
              aria-label={`Select ${info.label}`}
              title={info.label}
              animate={{
                scale: isSelected ? 1.12 : 1,
                y: isSelected ? -5 : 0,
              }}
              whileHover={{ scale: isSelected ? 1.14 : 1.07 }}
              whileTap={{ scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              style={{
                left: `${slot.leftPct}%`,
                bottom: `${slot.bottomPct}%`,
                width: `${slot.widthPct}%`,
                zIndex: isSelected ? 45 : slot.baseZ,
                transform: 'translateX(-50%)',
              }}
              className="absolute -translate-x-1/2 aspect-[2/3] flex items-end justify-center cursor-pointer focus:outline-none"
            >
              {/* Radiant Icy-Blue & Golden Starlight Selection Aura Matching Reference Art */}
              {isSelected && (
                <>
                  <motion.div
                    layoutId="selected-char-aura"
                    className="pointer-events-none absolute -inset-2.5 rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,252,220,0.92) 0%, rgba(56,189,248,0.75) 44%, rgba(56,189,248,0) 74%)',
                      filter: 'blur(5px)',
                    }}
                  />
                  <span className="pointer-events-none absolute -top-1.5 left-1 text-xs sm:text-sm text-sky-100 animate-pulse drop-shadow-[0_0_8px_#38bdf8]">
                    ✦
                  </span>
                  <span className="pointer-events-none absolute top-2 right-0 text-xs sm:text-base text-amber-200 animate-pulse drop-shadow-[0_0_8px_#fde047]">
                    ✦
                  </span>
                </>
              )}

              {/* Ground Contact Shadow Under Standing Character */}
              <span
                className="pointer-events-none absolute bottom-[1%] left-[14%] right-[14%] h-[7%] rounded-full bg-black/45 blur-[2px]"
                aria-hidden="true"
              />

              <img
                src={info.bustSrc}
                alt={info.label}
                draggable={false}
                className="relative z-10 w-full h-full object-contain object-bottom pointer-events-none transition-[filter] duration-150"
                style={{
                  filter: isSelected
                    ? 'drop-shadow(0 0 8px rgba(255,250,205,0.98)) drop-shadow(0 0 16px rgba(56,189,248,0.92)) brightness(1.07)'
                    : 'drop-shadow(0 5px 9px rgba(0,0,0,0.68))',
                }}
              />
            </motion.button>
          );
        })}

        {/* 3D Snow-Capped Crimson "Selected: <Character>" Footer Plaque — SVG ViewBox Scales 1:1 With Banner At Any Size! */}
        <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 z-50 w-[78%] aspect-[434/81] drop-shadow-[0_10px_20px_rgba(0,0,0,0.68)]">
          <img
            src="/art/ui/selected-footer-blank.png"
            alt=""
            draggable={false}
            className="w-full h-full object-contain block"
          />
          <svg
            viewBox={`0 0 ${BANNER_VIEW_W} ${BANNER_VIEW_H}`}
            className="absolute inset-0 w-full h-full block overflow-hidden"
            aria-hidden="true"
          >
            {/* Hidden unscaled reference text in exact display font to measure true glyph width */}
            <text
              ref={measureRef}
              x={BANNER_VIEW_W * 0.5}
              y={50}
              fontSize={BANNER_BASE_FONT}
              fontWeight={800}
              className="font-display opacity-0 pointer-events-none"
            >
              {bannerText}
            </text>

            {/* 3D Extruded Dark Crimson-Walnut Shadow Bevel */}
            <text
              x={BANNER_VIEW_W * 0.5}
              y={52.5}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={fittedFontSize}
              fontWeight={800}
              fill="#3e0909"
              stroke="#3e0909"
              strokeWidth={2.5}
              strokeLinejoin="round"
              className="font-display"
            >
              {bannerText}
            </text>

            {/* Crisp Warm Cream-Gold Foreground Text Fitted Cleanly Inside the Banner */}
            <text
              x={BANNER_VIEW_W * 0.5}
              y={50}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={fittedFontSize}
              fontWeight={800}
              fill="#fff6df"
              className="font-display"
            >
              {bannerText}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
