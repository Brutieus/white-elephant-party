import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Gamepad2, Music, VolumeX } from 'lucide-react';
import { sfx } from '../lib/sound';
import { homeMusic } from '../lib/homeMusic';
import { FullscreenToggleButton } from '../components/FullscreenPrompt';

interface LandingPageProps {
  onHost: (roomCode: string) => void;
  onJoin: (roomCode: string) => void;
  onArcade: (roomCode: string, mode: 'solo' | 'friends') => void;
}

/**
 * High-Polish 3D North Pole Home Screen matching `home screen.jpg`:
 * - Uses the exact 3D rendered snow-capped `Host Game` (`/art/ui/btn-host-game.png`) and
 *   `Join Game` (`/art/ui/btn-join-game.png`) buttons positioned on the left over the live 3D North Pole village!
 * - 1-Tap Direct Entry 3D snow-capped `Mini-Game Arcade` button (`/art/ui/btn-red-blank.png`) in the bottom-right corner
 *   launching straight into the 3D North Pole Toyshop Arcade (with instant in-hub Solo vs. Friends toggle!).
 */
export function LandingPage({ onHost, onJoin, onArcade }: LandingPageProps) {
  const [creating, setCreating] = useState(false);
  const [musicMuted, setMusicMuted] = useState(() => homeMusic.isMuted());

  useEffect(() => {
    return homeMusic.subscribe(() => setMusicMuted(homeMusic.isMuted()));
  }, []);

  const allocateCode = async () => {
    try {
      const res = await fetch('/api/new-room', { method: 'POST' });
      const data = (await res.json()) as { roomCode?: string };
      return data.roomCode || String(Math.floor(1000 + Math.random() * 9000));
    } catch {
      return String(Math.floor(1000 + Math.random() * 9000));
    }
  };

  const handleHostGame = async () => {
    sfx.jingleChime();
    setCreating(true);
    const code = await allocateCode();
    setCreating(false);
    onHost(code);
  };

  const handleOpenArcadeDirect = async () => {
    sfx.jingleChime();
    setCreating(true);
    const code = await allocateCode();
    setCreating(false);
    onArcade(code, 'solo');
  };

  return (
    <div className="relative z-10 h-full w-full flex flex-col justify-between p-3 sm:p-5 lg:p-7 select-none">
      {/* Top-Right Prominent Audio + Fullscreen Controls (Visible on Phones, Tablets, & TVs!) */}
      <div className="flex items-center justify-end gap-2.5">
        <button
          type="button"
          data-music-toggle="true"
          onClick={() => homeMusic.toggleMute()}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-[#4e240e]/95 to-[#281105]/95 border-2 border-amber-300/80 px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm lg:text-base font-extrabold text-amber-50 shadow-[0_8px_20px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,235,190,0.4)] hover:from-[#632e12] hover:to-[#361707] active:scale-95 transition cursor-pointer backdrop-blur-xs"
          title={musicMuted ? 'Play Holiday Music' : 'Stop Holiday Music'}
        >
          {musicMuted ? (
            <VolumeX className="h-4 w-4 sm:h-5 sm:w-5 text-rose-300 shrink-0" />
          ) : (
            <Music className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-300 shrink-0" />
          )}
          <span>{musicMuted ? 'Play Music' : 'Stop Music'}</span>
        </button>
        <FullscreenToggleButton />
      </div>

      {/* Bottom Action Layer: Exact Left 3D Host/Join Stack + Bottom-Right 1-Tap 3D Arcade Button */}
      <div className="flex items-end justify-between gap-4 pb-3 sm:pb-7 pl-1 sm:pl-4 lg:pl-7 pr-1 sm:pr-3">
        {/* Stacked 3D Snow-Capped "Host Game" (Red) & "Join Game" (Green) Matching Reference Art */}
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          className="flex flex-col gap-1 sm:gap-1.5 w-[225px] sm:w-[330px] lg:w-[410px]"
        >
          <motion.button
            type="button"
            disabled={creating}
            onClick={handleHostGame}
            whileHover={{ scale: 1.03, y: -2 }}
            whileTap={{ scale: 0.96, y: 2 }}
            className="relative w-full aspect-[424/146] cursor-pointer focus:outline-none disabled:opacity-60 drop-shadow-[0_14px_24px_rgba(0,0,0,0.62)]"
            aria-label="Host Game"
          >
            <img
              src="/art/ui/btn-host-game.png"
              alt="Host Game"
              draggable={false}
              className="w-full h-full object-contain pointer-events-none"
            />
          </motion.button>

          <motion.button
            type="button"
            disabled={creating}
            onClick={() => {
              sfx.pop();
              onJoin('');
            }}
            whileHover={{ scale: 1.03, y: -2 }}
            whileTap={{ scale: 0.96, y: 2 }}
            className="relative w-full aspect-[424/146] cursor-pointer focus:outline-none disabled:opacity-60 drop-shadow-[0_14px_24px_rgba(0,0,0,0.62)]"
            aria-label="Join Game"
          >
            <img
              src="/art/ui/btn-join-game.png"
              alt="Join Game"
              draggable={false}
              className="w-full h-full object-contain pointer-events-none"
            />
          </motion.button>
        </motion.div>

        {/* Bottom-Right 1-Tap Direct Entry 3D Snow-Capped "Mini-Game Arcade" Button */}
        <div className="relative flex flex-col items-end">
          <motion.button
            type="button"
            disabled={creating}
            onClick={handleOpenArcadeDirect}
            whileHover={{ scale: 1.04, y: -1 }}
            whileTap={{ scale: 0.96 }}
            className="relative w-[178px] sm:w-[225px] lg:w-[255px] aspect-[424/146] cursor-pointer focus:outline-none disabled:opacity-60 drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)]"
            aria-label="Mini-Game Arcade"
          >
            <img
              src="/art/ui/btn-red-blank.png"
              alt=""
              draggable={false}
              className="w-full h-full object-contain pointer-events-none"
            />
            <span
              className="pointer-events-none absolute inset-0 pt-[10%] flex items-center justify-center gap-1.5 font-display text-xs sm:text-base lg:text-[17px] font-black text-[#fff8eb] tracking-wide"
              style={{
                textShadow: '0 2px 0 #4a0d0d, 0 4px 8px rgba(0,0,0,0.65)',
              }}
            >
              <Gamepad2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-200 shrink-0" />
              <span>Mini-Game Arcade</span>
            </span>
          </motion.button>
        </div>
      </div>
    </div>
  );
}
