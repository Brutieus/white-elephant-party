import { useState } from 'react';
import { motion } from 'framer-motion';
import { Tv, Smartphone, Sparkles, Gift, Users, Gamepad2, Bot } from 'lucide-react';
import { sfx } from '../lib/sound';
import { santaVoice } from '../lib/santa';

interface LandingPageProps {
  onHost: (roomCode: string) => void;
  onJoin: (roomCode: string) => void;
  onArcade: (roomCode: string, mode: 'solo' | 'friends') => void;
}

export function LandingPage({ onHost, onJoin, onArcade }: LandingPageProps) {
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);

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
    santaVoice.speakNow('Ho ho ho! Setting up your White Elephant Party room!', 'jolly');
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
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-4xl"
      >
        {/* Hero Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 border border-amber-300/35 px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-amber-200 mb-4">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Live Living-Room Holiday Game Show
          </div>
          <h1 className="font-display text-5xl md:text-7xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-200 to-amber-500 drop-shadow">
            White Elephant Party
          </h1>
          <p className="mt-3 text-base md:text-lg text-amber-100/80 max-w-2xl mx-auto">
            Cast the Host Screen on your TV, grab your phones as controllers, lock in your physical circle, secretly peek at wrapped gifts, and battle across <strong className="text-amber-200">19 holiday mini-games</strong>!
          </p>
        </div>

        {/* Two Primary Cards: Host TV vs Join Phone */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Host Card */}
          <div className="glass-card rounded-3xl p-7 flex flex-col justify-between border-amber-400/35">
            <div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-red-600 to-rose-800 text-white shadow-lg mb-4">
                <Tv className="h-7 w-7" />
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white">Host on TV / Laptop</h2>
              <p className="mt-2 text-sm text-amber-100/75 leading-relaxed">
                Launch the live seating circle, QR code join screen, Santa voice announcer, 7-second power-up countdowns, and crowd-voting galleries.
              </p>
            </div>

            <button
              onClick={handleCreateRoom}
              disabled={creating}
              className="mt-7 w-full rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-6 py-4 text-lg font-extrabold text-[#1a1103] shadow-[0_0_25px_rgba(251,191,36,0.4)] hover:brightness-105 active:scale-[0.98] transition"
            >
              {creating ? 'Creating Holiday Room...' : '🎄 Host New Party Room'}
            </button>
          </div>

          {/* Join Phone Card */}
          <div className="glass-card rounded-3xl p-7 flex flex-col justify-between border-emerald-400/30">
            <div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-lg mb-4">
                <Smartphone className="h-7 w-7" />
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white">Join on Your Phone</h2>
              <p className="mt-2 text-sm text-amber-100/75 leading-relaxed">
                Enter the 4-digit room code from the TV screen to tag your mystery gift, receive secret peeks, play bonus cards, and duel!
              </p>
            </div>

            <form onSubmit={handleJoinSubmit} className="mt-7 space-y-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="4-DIGIT CODE (e.g. 4829)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="w-full rounded-2xl border border-amber-300/35 bg-[#061410] px-4 py-3.5 text-center text-2xl font-extrabold tracking-[0.35em] text-amber-200 placeholder:text-amber-100/25 placeholder:text-sm placeholder:tracking-normal focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={joinCode.trim().length < 4}
                className="w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-6 py-4 text-lg font-extrabold text-emerald-950 shadow-lg hover:brightness-110 active:scale-[0.98] transition disabled:opacity-40"
              >
                🎁 Join Room
              </button>
            </form>
          </div>
        </div>

        {/* Mini-Game Arcade & Practice Mode Banner Card */}
        <div className="mt-6 glass-card rounded-3xl p-6 md:p-7 border-violet-400/35 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-start gap-4 text-left">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-700 text-white shadow-lg">
              <Gamepad2 className="h-7 w-7" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-violet-300">
                Practice &amp; Free-Play Mode
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white">
                Mini-Game Arcade (All 19 Games)
              </h2>
              <p className="mt-1 text-sm text-amber-100/75 max-w-xl">
                Jump straight into any of the 10 Arcade, 5 Social, or 4 Group Brawl mini-games to test, practice solo against AI bots, or battle friends with a room code!
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 w-full md:w-64 shrink-0">
            <button
              disabled={creating}
              onClick={() => handleOpenArcade('solo')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg hover:brightness-110 active:scale-95 transition"
            >
              <Bot className="h-4 w-4" /> Solo Practice vs Bots
            </button>
            <button
              disabled={creating}
              onClick={() => handleOpenArcade('friends')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-violet-300/40 bg-violet-500/15 hover:bg-violet-500/30 px-5 py-3 text-sm font-extrabold text-violet-100 active:scale-95 transition"
            >
              <Users className="h-4 w-4" /> Play Mini-Games w/ Friends
            </button>
          </div>
        </div>

        {/* Feature Pills */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-amber-100/75">
          <div className="flex items-center gap-2.5 rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
            <Gift className="h-4 w-4 text-amber-300 shrink-0" />
            <span>Secret gift peeks &amp; live seat-tracked mystery clues</span>
          </div>
          <div className="flex items-center gap-2.5 rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
            <Gamepad2 className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>10 Arcade + 5 Social Crowd + 4 Group Brawl games</span>
          </div>
          <div className="flex items-center gap-2.5 rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
            <Users className="h-4 w-4 text-rose-300 shrink-0" />
            <span>Built-in Demo Bot Mode + Santa Voice TV Announcer</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
