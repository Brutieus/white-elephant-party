import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Tv, QrCode, Gamepad2, Bot, Users } from 'lucide-react';
import { sfx } from '../lib/sound';
import { santaVoice } from '../lib/santa';
import { FullscreenPrompt } from '../components/FullscreenPrompt';

interface LandingPageProps {
  onHost: (roomCode: string) => void;
  onJoin: (roomCode: string) => void;
  onArcade: (roomCode: string, mode: 'solo' | 'friends') => void;
}

const BULB_COLORS = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#f472b6'];

export function LandingPage({ onHost, onJoin, onArcade }: LandingPageProps) {
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [showMiniGamePicker, setShowMiniGamePicker] = useState(false);

  const allocateCode = async () => {
    try {
      const res = await fetch('/api/new-room', { method: 'POST' });
      const data = (await res.json()) as { roomCode?: string };
      return data.roomCode || String(Math.floor(1000 + Math.random() * 9000));
    } catch {
      return String(Math.floor(1000 + Math.random() * 9000));
    }
  };

  const handleCreateRoom = async () => {
    sfx.jingleChime();
    santaVoice.speakNow('Ho ho ho! Setting up your White Elephant Party TV screen!', 'jolly');
    setCreating(true);
    const code = await allocateCode();
    setCreating(false);
    onHost(code);
  };

  const handleOpenArcade = async (mode: 'solo' | 'friends') => {
    sfx.jingleChime();
    setCreating(true);
    const code = await allocateCode();
    setCreating(false);
    onArcade(code, mode);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) return;
    sfx.pop();
    onJoin(cleaned);
  };

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden flex flex-col items-center justify-center px-4 py-5">
      <FullscreenPrompt />
      {/* Twinkling Christmas Fairy String Lights */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-20 flex justify-around px-2 py-1.5 border-b border-emerald-900/50 bg-gradient-to-b from-[#04101c]/90 to-transparent">
        {Array.from({ length: 20 }).map((_, i) => {
          const color = BULB_COLORS[i % BULB_COLORS.length];
          return (
            <span
              key={i}
              className="bulb-twinkle h-3 w-2.5 rounded-full"
              style={{
                backgroundColor: color,
                boxShadow: `0 0 14px ${color}`,
                animationDelay: `${(i % 5) * 0.35}s`,
              }}
            />
          );
        })}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-5xl pt-3"
      >
        {/* 3D Stylized Hero Header with White Elephant Mascot */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <motion.img
              initial={{ scale: 0.85, rotate: -4 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 18 }}
              src="/art/mascot-elephant.jpg"
              alt="White Elephant Mascot"
              className="h-20 w-20 sm:h-24 sm:w-24 rounded-3xl object-cover border-4 border-amber-200/80 shadow-[0_14px_32px_rgba(0,0,0,0.6),0_0_25px_rgba(251,191,36,0.35)]"
            />
            <div className="text-center sm:text-left">
              <div className="inline-flex items-center gap-2 wood-sign rounded-xl px-4 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-100 mb-1.5">
                North Pole Live Party Game
              </div>
              <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-extrabold leading-[0.95] tracking-tight">
                <span className="title-3d-red block sm:inline">CHRISTMAS</span>{' '}
                <span className="title-3d-gold block sm:inline">WHITE ELEPHANT</span>
              </h1>
            </div>
          </div>

          <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2">
            <span className="wood-sign rounded-xl px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-100">
              Good Friends · Silly Gifts · Great Memories
            </span>
            <span className="wood-sign rounded-xl px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
              Gifts · Games · Laughs · Repeat
            </span>
          </div>
        </div>

        {/* Two Sculpted 3D Snow-Capped Action Cards (Host Game / Join Game) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* HOST GAME — 3D Snow-Capped Crimson Card */}
          <div className="card-3d-red relative rounded-[2rem] overflow-hidden flex flex-col justify-between">
            <div className="snow-cap h-5 w-full rounded-b-[45%] relative">
              <div className="absolute -bottom-2 left-8 h-3.5 w-14 rounded-full bg-[#eef7ff]" />
              <div className="absolute -bottom-1.5 right-12 h-3 w-20 rounded-full bg-[#eef7ff]" />
            </div>

            <div className="p-5 md:p-6 flex-1 flex flex-col justify-between text-center">
              <div>
                <div className="mx-auto mb-2.5 flex h-13 w-13 items-center justify-center rounded-2xl bg-white/20 border-2 border-white/40 text-white shadow-[inset_0_2px_6px_rgba(255,255,255,0.4)]">
                  <Tv className="h-7 w-7" />
                </div>
                <h2 className="font-display text-2xl md:text-3xl font-extrabold text-white tracking-wide drop-shadow-[0_3px_0_rgba(127,29,29,0.9)]">
                  HOST GAME
                </h2>
                <p className="mt-1.5 text-xs md:text-sm text-red-50/95 font-medium leading-relaxed max-w-xs mx-auto">
                  Launch the hands-free TV info screen with QR code, 3D seating circle, gift tracker, and Santa voice announcer!
                </p>
              </div>

              <button
                onClick={handleCreateRoom}
                disabled={creating}
                className="btn-3d-gold mt-5 w-full rounded-2xl px-5 py-3.5 text-base font-extrabold text-red-950"
              >
                {creating ? 'Setting Up North Pole TV...' : 'Launch Host TV Screen'}
              </button>
            </div>
          </div>

          {/* JOIN GAME — 3D Snow-Capped Evergreen Card */}
          <div className="card-3d-green relative rounded-[2rem] overflow-hidden flex flex-col justify-between">
            <div className="snow-cap h-5 w-full rounded-b-[45%] relative">
              <div className="absolute -bottom-2 left-12 h-3.5 w-16 rounded-full bg-[#eef7ff]" />
              <div className="absolute -bottom-1.5 right-8 h-3 w-12 rounded-full bg-[#eef7ff]" />
            </div>

            <div className="p-5 md:p-6 flex-1 flex flex-col justify-between text-center">
              <div>
                <div className="mx-auto mb-2.5 flex h-13 w-13 items-center justify-center rounded-2xl bg-white/20 border-2 border-white/40 text-white shadow-[inset_0_2px_6px_rgba(255,255,255,0.4)]">
                  <QrCode className="h-7 w-7" />
                </div>
                <h2 className="font-display text-2xl md:text-3xl font-extrabold text-white tracking-wide drop-shadow-[0_3px_0_rgba(6,78,59,0.9)]">
                  JOIN GAME
                </h2>
                <p className="mt-1.5 text-xs md:text-sm text-emerald-50/95 font-medium leading-relaxed max-w-xs mx-auto">
                  Enter the 4-digit room code from the TV to pick your 3D character, secretly peek at gifts, and play!
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="mt-4 space-y-2.5">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="ENTER 4-DIGIT CODE"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="w-full rounded-2xl border-2 border-emerald-200/70 bg-[#05291e]/90 px-4 py-2.5 text-center text-xl font-extrabold tracking-[0.35em] text-amber-200 placeholder:text-emerald-200/50 placeholder:text-xs placeholder:tracking-wider shadow-inner focus:border-amber-300 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joinCode.trim().length < 4}
                  className="btn-3d-white w-full rounded-2xl px-5 py-3 text-base font-extrabold text-emerald-950 disabled:opacity-50"
                >
                  Join Party Room
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Centered 3D Candy-Cane Rimmed Glossy Red Dome "PLAY MINI GAMES" Button */}
        <div className="mt-5 flex flex-col items-center">
          <div className="candy-cane-ring rounded-full p-2.5">
            <button
              onClick={() => {
                sfx.pop();
                setShowMiniGamePicker((v) => !v);
              }}
              className="dome-btn-3d rounded-full px-10 sm:px-14 py-3.5 text-center"
            >
              <div className="flex items-center justify-center gap-2.5 font-display text-xl sm:text-2xl font-extrabold text-white tracking-wide drop-shadow-[0_3px_0_rgba(127,29,29,0.95)]">
                <Gamepad2 className="h-6 w-6 text-amber-200" />
                PLAY MINI GAMES
              </div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-100 mt-0.5">
                Practice All 19 Games · Solo vs Bots or Friends
              </div>
            </button>
          </div>

          <AnimatePresence>
            {showMiniGamePicker && (
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-5 flex flex-wrap items-center justify-center gap-3.5"
              >
                <button
                  disabled={creating}
                  onClick={() => handleOpenArcade('solo')}
                  className="btn-3d-gold inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold text-amber-950"
                >
                  <Bot className="h-4 w-4" /> Solo Practice vs Bots
                </button>
                <button
                  disabled={creating}
                  onClick={() => handleOpenArcade('friends')}
                  className="btn-3d-white inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold text-emerald-950"
                >
                  <Users className="h-4 w-4" /> Play Mini-Games w/ Friends
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
