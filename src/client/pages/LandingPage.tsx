import { useState } from 'react';
import { motion } from 'framer-motion';
import { Tv, Smartphone, Gamepad2, Bot, Users } from 'lucide-react';
import { sfx } from '../lib/sound';
import { santaVoice } from '../lib/santa';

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
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-6">
      {/* Festive String Lights Top Garlands */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-20 flex justify-around px-2 py-1.5 border-b border-emerald-900/60 bg-gradient-to-b from-emerald-950/80 to-transparent">
        {Array.from({ length: 18 }).map((_, i) => {
          const color = BULB_COLORS[i % BULB_COLORS.length];
          return (
            <span
              key={i}
              className="bulb-twinkle h-3 w-2.5 rounded-full"
              style={{
                backgroundColor: color,
                boxShadow: `0 0 12px ${color}`,
                animationDelay: `${(i % 5) * 0.35}s`,
              }}
            />
          );
        })}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-4xl pt-6"
      >
        {/* North Pole Holiday Title Sign */}
        <div className="text-center mb-8 relative">
          <div className="inline-flex items-center gap-2 wood-sign rounded-2xl px-5 py-1.5 text-xs font-extrabold uppercase tracking-[0.22em] text-amber-100 mb-3">
            🎄 North Pole Party Edition 🎄
          </div>

          <div className="relative inline-block">
            <h1 className="font-display text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_0_rgba(127,29,29,0.95)]">
              <span className="text-red-400">Christmas</span>{' '}
              <span className="text-amber-200">White Elephant</span>
            </h1>
            <div className="mt-2 inline-block wood-sign rounded-xl px-5 py-1 text-xs md:text-sm font-extrabold tracking-widest uppercase text-amber-200">
              Gift Exchange · 19 Holiday Mini-Games
            </div>
          </div>

          <p className="mt-3 text-sm md:text-base text-amber-100/80 max-w-xl mx-auto">
            Put the Host Screen on your TV as a hands-free info board — everyone plays, peeks, votes, and advances rounds right from their phones!
          </p>
        </div>

        {/* Two Snow-Capped Primary Cards (Inspired by Living-Room TV Mockup!) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* HOST GAME — Snow-Capped Crimson Red Card */}
          <div className="relative rounded-3xl overflow-hidden border-2 border-red-300/50 bg-gradient-to-b from-red-600 via-red-700 to-red-900 shadow-[0_22px_50px_rgba(0,0,0,0.55)] flex flex-col justify-between">
            {/* Snowcap top bar */}
            <div className="h-4 w-full bg-gradient-to-b from-white via-sky-50 to-sky-100/80 rounded-b-[50%] opacity-95" />
            <div className="p-6 md:p-7 flex-1 flex flex-col justify-between text-center">
              <div>
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 border border-white/30 text-white shadow-inner">
                  <Tv className="h-8 w-8" />
                </div>
                <h2 className="font-display text-3xl font-extrabold text-white tracking-wide drop-shadow">
                  HOST GAME
                </h2>
                <p className="mt-2 text-sm text-red-100/90 leading-relaxed">
                  Launch the display-only TV info screen with QR code, seating circle, gift tracker, and Santa voice announcer!
                </p>
              </div>

              <button
                onClick={handleCreateRoom}
                disabled={creating}
                className="mt-6 w-full rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 px-6 py-4 text-lg font-extrabold text-red-950 shadow-[0_6px_0_#92400e] hover:brightness-105 active:translate-y-0.5 transition"
              >
                {creating ? 'Opening TV Screen...' : '📺 Launch Host TV Screen'}
              </button>
            </div>
          </div>

          {/* JOIN GAME — Snow-Capped Evergreen Card */}
          <div className="relative rounded-3xl overflow-hidden border-2 border-emerald-300/50 bg-gradient-to-b from-emerald-600 via-emerald-700 to-emerald-950 shadow-[0_22px_50px_rgba(0,0,0,0.55)] flex flex-col justify-between">
            {/* Snowcap top bar */}
            <div className="h-4 w-full bg-gradient-to-b from-white via-sky-50 to-sky-100/80 rounded-b-[50%] opacity-95" />
            <div className="p-6 md:p-7 flex-1 flex flex-col justify-between text-center">
              <div>
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 border border-white/30 text-white shadow-inner">
                  <Smartphone className="h-8 w-8" />
                </div>
                <h2 className="font-display text-3xl font-extrabold text-white tracking-wide drop-shadow">
                  JOIN GAME
                </h2>
                <p className="mt-2 text-sm text-emerald-100/90 leading-relaxed">
                  Enter the 4-digit room code from the TV to control the party, secretly peek at gifts, and play mini-games!
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="mt-5 space-y-2.5">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="4-DIGIT CODE (e.g. 4829)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="w-full rounded-2xl border-2 border-emerald-200/50 bg-[#06241b] px-4 py-3 text-center text-2xl font-extrabold tracking-[0.35em] text-amber-200 placeholder:text-emerald-200/40 placeholder:text-sm placeholder:tracking-normal focus:border-amber-300 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joinCode.trim().length < 4}
                  className="w-full rounded-2xl bg-gradient-to-b from-white to-emerald-100 px-6 py-3.5 text-lg font-extrabold text-emerald-950 shadow-[0_5px_0_#064e3b] hover:brightness-105 active:translate-y-0.5 transition disabled:opacity-45"
                >
                  🎁 Join Room
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Centered Candy-Cane Rimmed Big Red "PLAY MINI GAMES" Button */}
        <div className="mt-8 flex flex-col items-center">
          <div className="candy-cane-ring rounded-full p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
            <button
              onClick={() => {
                sfx.pop();
                setShowMiniGamePicker((v) => !v);
              }}
              className="rounded-full bg-gradient-to-b from-red-500 via-red-600 to-red-800 border-4 border-red-300/70 px-10 sm:px-14 py-5 text-center shadow-[inset_0_4px_12px_rgba(255,255,255,0.45),0_8px_0_#7f1d1d] hover:brightness-110 active:translate-y-1 transition"
            >
              <div className="flex items-center justify-center gap-2.5 font-display text-2xl sm:text-3xl font-extrabold text-white tracking-wide drop-shadow">
                <Gamepad2 className="h-7 w-7 text-amber-200" />
                PLAY MINI GAMES
              </div>
              <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200 mt-0.5">
                Practice All 19 Games · Solo vs Bots or Friends
              </div>
            </button>
          </div>

          {showMiniGamePicker && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 flex flex-wrap items-center justify-center gap-3"
            >
              <button
                disabled={creating}
                onClick={() => handleOpenArcade('solo')}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 px-6 py-3.5 text-sm font-extrabold text-amber-950 shadow-xl hover:brightness-105 active:scale-95 transition"
              >
                <Bot className="h-4 w-4" /> Solo Practice vs Bots (Instant)
              </button>
              <button
                disabled={creating}
                onClick={() => handleOpenArcade('friends')}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-6 py-3.5 text-sm font-extrabold text-emerald-950 shadow-xl hover:brightness-105 active:scale-95 transition"
              >
                <Users className="h-4 w-4" /> Play Mini-Games with Friends (Room Code)
              </button>
            </motion.div>
          )}
        </div>

        {/* Cozy Wooden North Pole Signposts */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xs font-extrabold uppercase tracking-wider text-amber-100">
          <div className="wood-sign rounded-xl px-4 py-2">🎁 Good Gifts · Weird Gifts · Great Company</div>
          <div className="wood-sign rounded-xl px-4 py-2">🎄 Gifts · Games · Laughs · Repeat</div>
        </div>
      </motion.div>
    </div>
  );
}
