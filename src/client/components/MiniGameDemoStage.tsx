import { motion } from 'framer-motion';
import type { MiniGameId } from '../../shared/types';
import { MINI_GAMES } from '../../shared/catalog';
import { getMiniGameBriefing } from './PhoneGestureIcon';

interface MiniGameDemoStageProps {
  gameId: MiniGameId;
  className?: string;
}

/**
 * Procedural 3-4s looping animated visual gameplay demonstration for all 14 active mini-games!
 * Reuses real 3D Pixar backgrounds and sprites from `public/art/` so spectators & players
 * immediately grasp the gesture and objective from across the living room within 3 seconds.
 */
export function MiniGameDemoStage({ gameId, className = '' }: MiniGameDemoStageProps) {
  const briefing = getMiniGameBriefing(gameId);
  const meta = MINI_GAMES[gameId];
  const isLandscape = briefing.orientation === 'landscape';

  const renderDemoBody = () => {
    switch (gameId) {
      case 'santa-toss':
        return (
          <div
            className="relative w-full h-full overflow-hidden"
            style={{
              backgroundImage: 'url(/art/present-toss-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/25" />
            {/* Glowing Green Target Chimney Ring */}
            <motion.div
              animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.75, 1, 0.75] }}
              transition={{ duration: 1.4, repeat: Infinity }}
              className="absolute left-[42%] top-[28%] w-20 h-9 rounded-full border-4 border-emerald-300 bg-emerald-400/25 shadow-[0_0_24px_rgba(74,222,128,0.95)]"
            />
            {/* Dotted Aim Arc */}
            <svg viewBox="0 0 320 200" className="absolute inset-0 w-full h-full pointer-events-none">
              <motion.path
                d="M 192 146 Q 160 32 146 68"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.5"
                strokeDasharray="6 7"
                animate={{ opacity: [0.25, 0.95, 0.95, 0.2] }}
                transition={{ duration: 2.8, repeat: Infinity }}
              />
            </svg>
            {/* Flying 3D Gift */}
            <motion.img
              src="/art/toss-gift-red.png"
              alt="Gift"
              animate={{
                left: ['57%', '59%', '49%', '44%', '44%'],
                top: ['66%', '79%', '22%', '30%', '34%'],
                scale: [1, 1.05, 0.82, 0.52, 0],
                rotate: [0, -12, 180, 340, 360],
                opacity: [1, 1, 1, 1, 0],
              }}
              transition={{ duration: 2.8, repeat: Infinity, times: [0, 0.34, 0.62, 0.86, 1] }}
              className="absolute w-12 h-12 object-contain drop-shadow-xl -translate-x-1/2 -translate-y-1/2 z-20"
            />
            {/* 3D Slingshot */}
            <img
              src="/art/toss-slingshot.png"
              alt="Slingshot"
              className="absolute left-[58%] bottom-[4%] h-[42%] w-auto object-contain -translate-x-1/2 drop-shadow-[0_10px_18px_rgba(0,0,0,0.75)] z-10"
            />
            {/* 3D Gloved Hand Pull-Back Indicator */}
            <motion.img
              src="/art/ui/game-kit/hand-pointer-3d.png"
              alt="Pull and aim"
              animate={{
                left: ['60%', '62%', '60%'],
                top: ['68%', '84%', '68%'],
                scale: [1, 0.9, 1],
              }}
              transition={{ duration: 2.8, repeat: Infinity, times: [0, 0.36, 0.5] }}
              className="absolute z-30 h-12 w-12 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)] -translate-x-1/2 -translate-y-1/2"
            />
            {/* Score Pop */}
            <motion.div
              animate={{ opacity: [0, 0, 1, 1, 0], y: [10, 10, -8, -22, -28], scale: [0.7, 0.7, 1.15, 1, 0.9] }}
              transition={{ duration: 2.8, repeat: Infinity, times: [0, 0.76, 0.84, 0.95, 1] }}
              className="absolute left-[46%] top-[18%] z-30 inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-red-500 to-red-700 border-2 border-amber-200 px-3 py-1 font-display text-sm font-black text-white shadow-xl whitespace-nowrap"
            >
              <img src="/art/ui/game-kit/badge-hot-flame-3d.png" alt="" className="h-4 w-4 object-contain" />
              <span>+3 STREAK!</span>
            </motion.div>
          </div>
        );

      case 'present-stacker':
        return (
          <div
            className="relative w-full h-full overflow-hidden"
            style={{
              backgroundImage: 'url(/art/stacker-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            {/* Shimmering White Finish Line */}
            <motion.div
              animate={{ opacity: [0.65, 1, 0.65] }}
              transition={{ duration: 1.2, repeat: Infinity }}
              className="absolute inset-x-4 top-[24%] h-1.5 rounded-full bg-white shadow-[0_0_16px_rgba(255,255,255,0.95)]"
            />
            <div className="absolute right-4 top-[14%] rounded-full bg-black/65 border border-white/60 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
              Hold 1.5s to Win!
            </div>
            {/* Swinging 3D Crane Claw + Gift */}
            <motion.div
              animate={{ left: ['28%', '50%', '72%', '50%', '50%'] }}
              transition={{ duration: 3.0, repeat: Infinity, times: [0, 0.25, 0.45, 0.6, 1] }}
              className="absolute top-0 -translate-x-1/2 flex flex-col items-center z-20"
            >
              <div className="w-1 h-5 bg-amber-200/90" />
              <img
                src="/art/ui/game-kit/stacker-claw.png"
                alt="Crane Claw"
                className="w-12 h-10 -mt-1 object-contain drop-shadow-xl"
              />
              <motion.img
                src="/art/gifts/gift-box-4.png"
                alt="Crane Gift"
                animate={{ y: [-4, -4, -4, -4, 70, 70], opacity: [1, 1, 1, 1, 1, 0] }}
                transition={{ duration: 3.0, repeat: Infinity, times: [0, 0.56, 0.6, 0.62, 0.85, 1] }}
                className="w-12 h-12 object-contain drop-shadow-xl"
              />
            </motion.div>
            {/* Stacked 3D Gift Tower Base */}
            <div className="absolute bottom-[10%] left-1/2 -translate-x-1/2 flex flex-col items-center -space-y-3">
              <img src="/art/gifts/gift-box-3.png" alt="" className="w-12 h-12 object-contain drop-shadow-lg" />
              <img src="/art/gifts/gift-box-1.png" alt="" className="w-13 h-13 object-contain drop-shadow-lg" />
              <img src="/art/gifts/gift-box-2.png" alt="" className="w-14 h-14 object-contain drop-shadow-lg" />
            </div>
            {/* Bottom-Right DROP Button + 3D Gloved Tap Hand */}
            <motion.div
              animate={{ scale: [1, 1, 0.86, 1] }}
              transition={{ duration: 3.0, repeat: Infinity, times: [0, 0.56, 0.64, 0.74] }}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-red-500 to-red-800 border-2 border-amber-300 px-4 py-2 font-display text-sm font-black text-white shadow-xl"
            >
              <span>DROP!</span>
              <img src="/art/ui/game-kit/hand-pointer-3d.png" alt="" className="h-6 w-6 object-contain drop-shadow" />
            </motion.div>
          </div>
        );

      case 'snowball-sniper':
        return (
          <div
            className="relative w-full h-full overflow-hidden"
            style={{
              backgroundImage: 'url(/art/snowball-sniper-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center 35%',
            }}
          >
            <div className="absolute inset-0 bg-black/25" />
            {/* Left Window: Monster (+5 HIT) */}
            <div className="absolute left-[22%] top-[28%] flex flex-col items-center">
              <motion.img
                src="/art/sniper-monster.png"
                alt="Green Monster"
                animate={{ y: [18, 0, 0, 14], scale: [0.9, 1.05, 1.05, 0.85] }}
                transition={{ duration: 2.6, repeat: Infinity }}
                className="w-20 h-20 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.8)]"
              />
              <motion.div
                animate={{ scale: [0.6, 1.15, 1], opacity: [0, 1, 1, 0] }}
                transition={{ duration: 2.6, repeat: Infinity, times: [0, 0.45, 0.75, 1] }}
                className="mt-1 rounded-full bg-emerald-500 border-2 border-white px-3 py-0.5 font-display text-sm font-black text-white shadow-lg"
              >
                TAP! +5 ✅
              </motion.div>
            </div>
            {/* Flying Snowball */}
            <motion.img
              src="/art/sniper-icon-snowball.png"
              alt="Snowball"
              animate={{
                left: ['45%', '29%'],
                top: ['84%', '40%'],
                scale: [1.3, 0.6],
                opacity: [0, 1, 1, 0],
              }}
              transition={{ duration: 2.6, repeat: Infinity, times: [0.22, 0.46, 0.56, 0.62] }}
              className="absolute w-10 h-10 rounded-full object-cover shadow-xl -translate-x-1/2 -translate-y-1/2 z-20"
            />
            {/* Right Window: Elf / Reindeer (-2 AVOID) */}
            <div className="absolute right-[20%] top-[28%] flex flex-col items-center">
              <div className="relative">
                <img
                  src="/art/sniper-elf.png"
                  alt="Elf"
                  className="w-20 h-20 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.8)]"
                />
                <motion.div
                  animate={{ scale: [0.9, 1.12, 0.9] }}
                  transition={{ duration: 1.3, repeat: Infinity }}
                  className="absolute inset-0 flex items-center justify-center text-4xl font-black text-rose-500 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
                >
                  ✕
                </motion.div>
              </div>
              <div className="mt-1 rounded-full bg-rose-700 border-2 border-rose-200 px-3 py-0.5 font-display text-sm font-black text-white shadow-lg">
                AVOID! -2
              </div>
            </div>
            {/* Final 5s Blitz Callout */}
            <div className="absolute bottom-3 inset-x-0 flex justify-center">
              <div className="rounded-full bg-gradient-to-r from-emerald-600 to-green-500 border-2 border-amber-200 px-3.5 py-1 text-xs font-black uppercase text-white shadow-xl">
                Final 5s: ALL Windows Fill with Monsters!
              </div>
            </div>
          </div>
        );

      case 'elf-assembly':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex items-center justify-center"
            style={{
              backgroundImage: 'url(/art/elf-assembly-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-black/35" />
            {/* Left Green Bin */}
            <div className="absolute left-4 top-1/2 -translate-y-1/2 rounded-2xl bg-emerald-600/95 border-2 border-emerald-200 px-3.5 py-4 text-center shadow-xl">
              <div className="text-xs font-black uppercase text-white">GREEN BIN</div>
              <div className="text-lg font-black text-emerald-100">+1 ✅</div>
            </div>
            {/* Center Conveyor Belt */}
            <div className="relative h-full w-28 bg-slate-900/90 border-x-4 border-amber-300/60 flex flex-col items-center justify-around overflow-hidden">
              {/* Green Gift Dragged to Left Bin */}
              <motion.img
                src="/art/toss-gift-green.png"
                alt="Green Gift"
                animate={{ x: [0, 0, -108, -108], y: [-40, 0, 0, 0], opacity: [0, 1, 1, 0] }}
                transition={{ duration: 2.8, repeat: Infinity }}
                className="w-14 h-14 object-contain drop-shadow-xl"
              />
              {/* 3D Bomb Dud Flicked Right Off Belt */}
              <motion.img
                src="/art/ui/game-kit/prop-bomb-3d.png"
                alt="Bomb Dud"
                animate={{ x: [0, 0, 118], y: [20, 20, -16], rotate: [0, 0, 48], opacity: [0, 1, 0] }}
                transition={{ duration: 2.8, repeat: Infinity, delay: 1.3 }}
                className="w-13 h-13 object-contain drop-shadow-xl"
              />
            </div>
            {/* Right Flick-Off Callout */}
            <motion.div
              animate={{ x: [0, 8, 0] }}
              transition={{ duration: 1.1, repeat: Infinity }}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-2xl bg-rose-700/95 border-2 border-rose-200 px-3 py-3 text-center shadow-xl"
            >
              <div className="text-xs font-black uppercase text-white">FLICK BLACK</div>
              <div className="text-sm font-black text-amber-200">OFF BELT! ➔</div>
            </motion.div>
          </div>
        );

      case 'naughty-memory':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center gap-3 p-4"
            style={{
              backgroundImage: 'url(/art/naughty-memory-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-black/45" />
            <div className="relative z-10 rounded-full bg-amber-500/90 border-2 border-amber-100 px-3.5 py-1 text-xs font-black uppercase text-amber-950 shadow">
              👀 Memorize 10s ➔ Lids Shut ➔ Label Targets!
            </div>
            <div className="relative z-10 grid grid-cols-2 gap-3">
              {[
                { open: '/art/memory-open-red-candy.png', lid: '/art/memory-lid-red.png', target: true },
                { open: '/art/memory-open-green-coal.png', lid: '/art/memory-lid-green.png', target: false },
                { open: '/art/memory-open-blue-nutcracker.png', lid: '/art/memory-lid-blue.png', target: false },
                { open: '/art/memory-open-white-candy.png', lid: '/art/memory-lid-white.png', target: true },
              ].map((cell, i) => (
                <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden shadow-xl border-2 border-amber-300/60">
                  <img src={cell.open} alt="" className="w-full h-full object-cover" />
                  <motion.img
                    src={cell.lid}
                    alt=""
                    animate={{ opacity: [0, 0, 1, 1, 0] }}
                    transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.36, 0.44, 0.92, 1] }}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  {cell.target && (
                    <motion.img
                      src="/art/memory-token-candy.png"
                      alt="Candy Token"
                      animate={{ scale: [0, 0, 1.15, 1, 0], opacity: [0, 0, 1, 1, 0] }}
                      transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.54, 0.64, 0.92, 1] }}
                      className="absolute inset-2 w-16 h-16 object-contain drop-shadow-xl"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        );

      case 'quick-draw':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex items-center justify-center"
            style={{
              backgroundImage: 'url(/art/quickdraw-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-black/30" />
            {/* Red Flag Phase */}
            <motion.div
              animate={{ opacity: [1, 1, 0, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, times: [0, 0.52, 0.55, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center gap-2"
            >
              <img src="/art/quickdraw-santa-red.png" alt="Red Flag" className="h-[62%] w-auto object-contain drop-shadow-2xl" />
              <div className="rounded-full bg-rose-700 border-2 border-rose-200 px-4 py-1 font-display text-base font-black text-white shadow-xl">
                RED FLAG — DON&apos;T TAP!
              </div>
            </motion.div>
            {/* Green Flag Phase */}
            <motion.div
              animate={{ opacity: [0, 0, 1, 1], scale: [0.92, 0.92, 1.04, 1] }}
              transition={{ duration: 3.2, repeat: Infinity, times: [0, 0.52, 0.58, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center gap-2"
            >
              <img src="/art/quickdraw-santa-green.png" alt="Green Flag" className="h-[62%] w-auto object-contain drop-shadow-2xl" />
              <div className="rounded-full bg-emerald-500 border-2 border-white px-5 py-1.5 font-display text-lg font-black text-emerald-950 shadow-[0_0_28px_rgba(74,222,128,0.95)]">
                GREEN! SMASH STOP!
              </div>
            </motion.div>
          </div>
        );

      case 'shake-off':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center gap-3"
            style={{
              backgroundImage: 'url(/art/shake-off-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-black/35" />
            <motion.div
              animate={{ rotate: [-18, 18, -18], x: [-14, 14, -14] }}
              transition={{ duration: 0.45, repeat: Infinity, ease: 'easeInOut' }}
              className="relative z-10 flex flex-col items-center"
            >
              <img
                src="/art/ui/phone-icons/phone-portrait-shake.png"
                alt="Shake Phone"
                className="h-32 w-auto object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)]"
              />
            </motion.div>
            <motion.div
              animate={{ scale: [1, 1.12, 1] }}
              transition={{ duration: 0.45, repeat: Infinity }}
              className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-white px-4 py-1 font-display text-base font-black text-amber-950 shadow-xl"
            >
              <img src="/art/slalom-bell.png" alt="" className="h-4 w-4 object-contain shrink-0" />
              <span>+1 · +2 · +3 RINGS!</span>
            </motion.div>
          </div>
        );

      case 'rps':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center gap-3 p-3"
            style={{
              backgroundImage: 'url(/art/rps-village-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-black/45" />
            <div className="relative z-10 flex items-center justify-center gap-3 sm:gap-5">
              {[
                { src: '/art/rps-elf.png', label: 'ELF', beats: 'Rides ➔' },
                { src: '/art/rps-deer.png', label: 'DEER', beats: 'Eats ➔' },
                { src: '/art/rps-candy.png', label: 'CANDY', beats: 'Crashes ↺' },
              ].map((item, idx) => (
                <motion.div
                  key={item.label}
                  animate={{ y: [0, -8, 0], scale: [1, 1.08, 1] }}
                  transition={{ duration: 2.4, repeat: Infinity, delay: idx * 0.75 }}
                  className="flex flex-col items-center rounded-2xl bg-[#3d1f0d]/90 border-2 border-amber-300/80 p-2.5 shadow-xl"
                >
                  <img src={item.src} alt={item.label} className="h-16 w-16 object-contain drop-shadow-lg" />
                  <span className="font-display text-xs font-black text-amber-200 mt-1">{item.label}</span>
                  <span className="text-[10px] font-bold text-emerald-300">{item.beats}</span>
                </motion.div>
              ))}
            </div>
            <div className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-amber-400 border-2 border-white px-4 py-0.5 text-xs font-black uppercase text-amber-950 shadow">
              <img src="/art/ui/game-kit/trophy-superlative-3d.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
              <span>Best of 3 Wins!</span>
            </div>
          </div>
        );

      case 'drawing-challenge':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex items-center justify-center p-4"
            style={{
              backgroundImage: 'url(/art/drawing-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="relative w-[82%] h-[82%] rounded-2xl bg-white border-[6px] border-red-600 shadow-2xl flex flex-col items-center justify-center overflow-hidden p-3">
              <div className="text-[10px] font-black uppercase tracking-wider text-red-700 mb-1">
                Secret Prompt: &ldquo;Snowman Surfing!&rdquo;
              </div>
              <svg viewBox="0 0 220 120" className="w-full h-28">
                <motion.circle
                  cx="110"
                  cy="82"
                  r="24"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="5"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: [0, 1, 1, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity }}
                />
                <motion.circle
                  cx="110"
                  cy="44"
                  r="16"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="5"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: [0, 0, 1, 1, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity, times: [0, 0.25, 0.55, 0.9, 1] }}
                />
                <motion.path
                  d="M 55 104 Q 110 92 165 104"
                  fill="none"
                  stroke="#16a34a"
                  strokeWidth="6"
                  strokeLinecap="round"
                  animate={{ pathLength: [0, 0, 1, 1, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity, times: [0, 0.5, 0.78, 0.95, 1] }}
                />
              </svg>
              <div className="rounded-full bg-emerald-600 px-3 py-0.5 text-[10px] font-black text-white">
                60s Draw ➔ Room Votes on TV!
              </div>
            </div>
          </div>
        );

      case 'carol-mashup':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center p-4"
            style={{
              backgroundImage: 'url(/art/carol-mashup-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-black/40" />
            <div className="relative z-10 w-[86%] rounded-2xl bg-gradient-to-b from-[#fbf3e4] to-[#e7d4b5] border-[3px] border-[#9e6234] p-4 text-center shadow-2xl space-y-2">
              <div className="text-[10px] font-black uppercase tracking-widest text-[#7c3f16]">
                Finish the Classic Carol
              </div>
              <div className="font-display text-sm sm:text-base font-extrabold text-[#2b1708]">
                &ldquo;Jingle bells, jingle all the ___&rdquo;
              </div>
              <motion.div
                animate={{ opacity: [0.2, 1, 1, 0.2], scale: [0.95, 1.03, 1.03, 0.95] }}
                transition={{ duration: 2.8, repeat: Infinity }}
                className="rounded-xl bg-amber-300/60 border border-amber-700/40 px-3 py-1.5 font-display text-sm font-black text-[#5c1414]"
              >
                &ldquo;way to the dessert table!&rdquo;
              </motion.div>
              <div className="text-[11px] font-extrabold text-emerald-800">
                Anonymous Room Vote Crowns the Hit!
              </div>
            </div>
          </div>
        );

      case 'holiday-trivia':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex items-center justify-center p-4"
            style={{
              backgroundImage: 'url(/art/christmas-trivia-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-black/35" />
            <div className="relative z-10 w-[84%] rounded-2xl bg-gradient-to-b from-[#6e401f] to-[#42220d] border-[3px] border-[#d49a6a] p-3 text-center shadow-2xl space-y-2">
              <div className="rounded-xl bg-[#fbf3e4] px-3 py-2 font-display text-xs sm:text-sm font-extrabold text-[#2b1708]">
                How many reindeer pull Santa&apos;s sleigh?
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {['6', '8', '9 ✅', '12'].map((opt, idx) => (
                  <motion.div
                    key={opt}
                    animate={idx === 2 ? { scale: [1, 1.08, 1] } : {}}
                    transition={{ duration: 1.6, repeat: Infinity }}
                    className={`rounded-xl py-1.5 font-display text-xs font-black border-2 ${
                      idx === 2
                        ? 'bg-emerald-500 border-white text-white shadow-lg'
                        : 'bg-[#f4e6ce] border-[#c4a87e] text-[#2b1708]'
                    }`}
                  >
                    {opt}
                  </motion.div>
                ))}
              </div>
              <div className="rounded-xl bg-gradient-to-b from-[#52c763] to-[#237530] py-1 text-xs font-black text-white">
                Tap Answer + Submit! (+1 Pt)
              </div>
            </div>
          </div>
        );

      case 'sleigh-slalom':
        return (
          <div
            className="relative w-full h-full overflow-hidden"
            style={{
              backgroundImage: 'url(/art/slalom-valley-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            {/* Pine Tree Obstacle */}
            <motion.img
              src="/art/slalom-tree.png"
              alt="Pine Tree"
              animate={{ top: ['34%', '82%'], left: ['35%', '24%'], scale: [0.35, 1.15], opacity: [0.4, 1, 0] }}
              transition={{ duration: 2.2, repeat: Infinity }}
              className="absolute w-16 h-16 object-contain -translate-x-1/2"
            />
            {/* Gold Bell Collectible */}
            <motion.img
              src="/art/slalom-bell.png"
              alt="Gold Bell"
              animate={{ top: ['36%', '76%'], left: ['60%', '68%'], scale: [0.4, 1.15], opacity: [0.6, 1, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: 0.4 }}
              className="absolute w-12 h-12 object-contain -translate-x-1/2 drop-shadow-[0_0_16px_rgba(253,224,71,0.95)]"
            />
            {/* Snowman Sledder Weaving */}
            <motion.img
              src="/art/slalom-snowman.png"
              alt="Snowman"
              animate={{ left: ['36%', '68%', '36%'], rotate: [-12, 12, -12] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute bottom-[8%] h-24 w-auto object-contain -translate-x-1/2 drop-shadow-2xl z-20"
            />
            <motion.div
              animate={{ opacity: [0, 1, 0], y: [8, -14, -22] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: 0.9 }}
              className="absolute right-[18%] bottom-[38%] z-30 inline-flex items-center gap-1 rounded-full bg-amber-400 border-2 border-white px-3 py-0.5 font-display text-sm font-black text-amber-950 shadow-xl"
            >
              <span>+35</span>
              <img src="/art/slalom-bell.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
            </motion.div>
            <div className="absolute top-11 sm:top-12 inset-x-0 flex justify-center">
              <div className="rounded-full bg-black/65 border border-amber-300/80 px-3.5 py-1 text-xs font-black text-amber-100">
                ↔ Tilt Sideways · Dodge Trees · Grab Bells!
              </div>
            </div>
          </div>
        );

      case 'majority-rules':
        return (
          <div
            className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center gap-2.5 p-4"
            style={{
              backgroundImage: 'url(/art/funniest-elf-tv-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="absolute inset-0 bg-black/45" />
            <div className="relative z-10 w-[86%] rounded-2xl bg-[#5a2d12]/95 border-2 border-amber-300 px-4 py-2.5 text-center shadow-xl">
              <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                5 Comedy Prompts · 30s Each
              </div>
              <div className="font-display text-sm font-extrabold text-white mt-0.5">
                &ldquo;What did Santa catch the elf doing?&rdquo;
              </div>
            </div>
            <div className="relative z-10 flex items-center gap-3">
              <motion.div
                animate={{ scale: [1, 1.07, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="rounded-2xl bg-[#fbf3e4] border-2 border-amber-300 px-3.5 py-2 text-xs font-extrabold text-[#2b1708] shadow-xl"
              >
                &ldquo;Selling coal on eBay!&rdquo;
                <div className="mt-1 inline-flex items-center gap-1 text-emerald-700 font-black">
                  <img src="/art/ui/game-kit/medal-gold-3d.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
                  <span>+100 pts / vote</span>
                </div>
              </motion.div>
            </div>
          </div>
        );

      case 'pass-defuse':
        return (
          <div
            className="relative w-full h-full overflow-hidden"
            style={{
              backgroundImage: 'url(/art/reindeer-track-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            {/* Hanging Wooden Signboard Flashing Glowing Symbol */}
            <div className="absolute top-1 left-1/2 -translate-x-1/2 w-36 z-20">
              <img src="/art/reindeer-wood-sign.png" alt="Sign" className="w-full h-auto block" />
              <motion.div
                animate={{ scale: [0.9, 1.15, 0.9] }}
                transition={{ duration: 1.0, repeat: Infinity }}
                className="absolute inset-x-0 top-[30%] bottom-[8%] flex items-center justify-center font-display text-2xl font-black text-emerald-300 drop-shadow-[0_0_12px_rgba(74,222,128,0.95)]"
              >
                ▲
              </motion.div>
            </div>
            {/* Sprinting Reindeer */}
            <motion.div
              animate={{ left: ['14%', '66%'] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute bottom-[18%] -translate-x-1/2 z-10 flex items-center gap-2"
            >
              <img
                src="/art/reindeer-head.png"
                alt="Reindeer"
                className="h-16 w-16 object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.8)]"
              />
              <span className="rounded-full bg-emerald-500/90 border border-white px-2.5 py-0.5 text-[11px] font-black text-white shadow">
                BOOST!
              </span>
            </motion.div>
            {/* Bottom-Right Keypad Tap Highlight */}
            <div className="absolute bottom-2.5 right-3 z-20 flex items-center gap-1.5">
              {['✕', '◯', '▲', '➔'].map((sym) => (
                <motion.div
                  key={sym}
                  animate={sym === '▲' ? { scale: [1, 0.86, 1.12, 1] } : {}}
                  transition={{ duration: 1.0, repeat: Infinity }}
                  className={`h-9 w-9 rounded-xl border-2 flex items-center justify-center font-black text-sm shadow-lg ${
                    sym === '▲'
                      ? 'bg-emerald-500 border-white text-white shadow-[0_0_18px_rgba(74,222,128,0.95)]'
                      : 'bg-slate-200/80 border-white/80 text-slate-800'
                  }`}
                >
                  {sym}
                </motion.div>
              ))}
            </div>
          </div>
        );

      default:
        return (
          <div className="relative w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#173047] to-[#0a1929] p-6 text-center">
            {meta.iconSrc ? (
              <img
                src={meta.iconSrc}
                alt={meta.name}
                className="h-24 w-24 rounded-2xl object-cover border-2 border-amber-300 shadow-2xl"
              />
            ) : (
              <span className="text-6xl">{meta.emoji}</span>
            )}
            <p className="font-display text-lg font-extrabold text-amber-100 max-w-md">{meta.instructions}</p>
          </div>
        );
    }
  };

  return (
    <div
      className={`relative w-full h-full rounded-[1.75rem] border-[4px] border-[#e6b164] bg-[#1a0d06] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.78)] overflow-hidden ${className}`}
    >
      {/* Top-Left Live Sample Pill */}
      <div className="pointer-events-none absolute top-3 left-3 z-30 inline-flex items-center gap-1.5 rounded-full bg-[#2a1409]/92 border border-amber-300/80 px-3 py-1 text-[10px] sm:text-xs font-black uppercase tracking-wider text-amber-200 shadow-lg">
        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
        <span>Live Sample · {isLandscape ? 'Landscape' : 'Portrait'}</span>
      </div>

      <div className="relative w-full h-full rounded-[1.3rem] overflow-hidden bg-[#0a1526]">
        {renderDemoBody()}
      </div>
    </div>
  );
}
