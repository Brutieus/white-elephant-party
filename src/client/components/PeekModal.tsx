import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, Timer, X } from 'lucide-react';
import type { PeekReveal, RoomState } from '../../shared/types';
import { getNeighbors } from '../../shared/logic';
import { PlayerAvatar } from './PlayerAvatar';
import { SeatingCircle } from './SeatingCircle';

interface PeekModalProps {
  state: RoomState;
  myPlayerId: string;
  mode: 'wave' | 'peeker-card' | null;
  reveal: PeekReveal | null;
  onSelectPeek: (choice: 'self' | 'left' | 'right' | 'any', targetPlayerId?: string) => void;
  onClose: () => void;
}

/**
 * Unified 3D Sneak Peek Modal:
 * 1. For the Peeker: Choose a gift -> View secret contents for up to 10s (with a Close button to exit early!).
 * 2. For Everyone Else's Phone: Shows a global Pause pop-up announcing WHO is Sneak Peeking with a 10s timer!
 */
export function PeekModal({ state, myPlayerId, mode, reveal, onSelectPeek, onClose }: PeekModalProps) {
  const { leftId, rightId } = getNeighbors(state.seatOrder, myPlayerId);
  const activePeek = state.activePeek;
  const someoneElsePeeking = Boolean(activePeek && activePeek.playerId !== myPlayerId);
  const myModalOpen = mode !== null || reveal !== null;
  const open = myModalOpen || someoneElsePeeking;

  const [remMs, setRemMs] = useState(10000);

  // Clock-skew-proof 10-second countdown whenever activePeek enters 'viewing' stage
  useEffect(() => {
    if (!activePeek || activePeek.stage !== 'viewing') {
      setRemMs(10000);
      return;
    }
    const totalMs = activePeek.durationMs || 10000;
    const startedPerf = performance.now();
    setRemMs(totalMs);
    const id = setInterval(() => {
      setRemMs(Math.max(0, totalMs - (performance.now() - startedPerf)));
    }, 100);
    return () => clearInterval(id);
  }, [activePeek?.peekId, activePeek?.stage, activePeek?.durationMs]);

  const secsLeft = Math.max(0, Math.ceil(remMs / 1000));
  const barPct = Math.max(0, Math.min(100, (remMs / (activePeek?.durationMs || 10000)) * 100));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            className="glass-card w-full max-w-md rounded-3xl p-6 relative border-2 border-amber-300/75 gold-glow"
          >
            {/* 1. OTHER PLAYERS' PHONES: Global Pause Pop-Up Showing Who Is Sneak Peeking! */}
            {someoneElsePeeking && activePeek ? (
              <div className="text-center space-y-3.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/25 border border-amber-300/60 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
                  ⏸ Game Paused · Sneak Peek!
                </div>

                <motion.img
                  animate={{ y: [0, -5, 0], rotate: [0, -2, 2, 0] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  src="/art/sneak-peek-elf.png"
                  alt="Elf Sneak Peeking"
                  className="mx-auto h-32 w-32 object-contain drop-shadow-[0_12px_24px_rgba(251,191,36,0.35)]"
                />

                <div className="flex items-center justify-center gap-2.5">
                  <PlayerAvatar avatar={activePeek.playerAvatar} size="md" />
                  <div className="text-left">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      Player {activePeek.playerNumber}
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-white leading-tight">
                      {activePeek.playerName} is Sneak Peeking!
                    </h3>
                  </div>
                </div>

                <p className="text-xs text-amber-100/85 max-w-xs mx-auto">
                  {activePeek.stage === 'selecting'
                    ? 'Choosing which wrapped mystery gift to secretly inspect…'
                    : 'Secretly peeking inside a wrapped gift right now — watch their poker face!'}
                </p>

                {activePeek.stage === 'viewing' && (
                  <div className="rounded-2xl bg-black/40 border border-amber-300/40 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-extrabold text-amber-200">
                      <span>Resuming party automatically…</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Timer className="h-3.5 w-3.5" /> {secsLeft}s
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-300 to-emerald-400 transition-all duration-100"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* 2. THE PEEKER'S OWN PHONE: Close Button + Choice or 10s Secret Reveal */
              <>
                <button
                  onClick={onClose}
                  title="Close Sneak Peek"
                  className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-amber-100 hover:bg-white/25"
                >
                  <X className="h-4 w-4" />
                </button>

                {reveal ? (
                  <div className="text-center">
                    <img
                      src="/art/sneak-peek-elf.png"
                      alt="Sneak Peek Reveal"
                      className="mx-auto mb-2 h-28 w-28 object-contain drop-shadow-[0_10px_22px_rgba(251,191,36,0.4)]"
                    />
                    <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                      🤫 Sneak Peek — Eyes Only!
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-white mt-1">
                      {reveal.directionLabel}
                    </h3>

                    <div className="mt-3.5 rounded-2xl bg-[#071512] border border-amber-300/40 p-4 space-y-2">
                      <div className="text-xs text-amber-200/75">
                        Gift #{reveal.labelNumber} · Brought by {reveal.originalOwnerName}
                      </div>
                      <div className="text-sm font-bold text-emerald-300">Clue: "{reveal.clue}"</div>
                      <div className="mt-1.5 rounded-xl bg-amber-400/15 border border-amber-300/45 p-3 text-lg font-extrabold text-amber-100">
                        {reveal.secretContents}
                      </div>
                    </div>

                    {/* 10-Second Auto-Close Progress Bar */}
                    <div className="mt-3.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-extrabold text-amber-200">
                        <span className="inline-flex items-center gap-1 text-amber-100/80">
                          <EyeOff className="h-3.5 w-3.5" /> Keep a poker face!
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums text-amber-300">
                          <Timer className="h-3.5 w-3.5" /> Closes in {secsLeft}s
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-400 to-yellow-200 transition-all duration-100"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      onClick={onClose}
                      className="btn-3d-gold mt-4 w-full rounded-2xl py-3.5 text-base font-extrabold text-amber-950"
                    >
                      Close &amp; Resume Party ({secsLeft}s)
                    </button>
                  </div>
                ) : mode === 'wave' ? (
                  <div className="text-center">
                    <img
                      src="/art/sneak-peek-elf.png"
                      alt="Sneak Peek"
                      className="mx-auto mb-2 h-24 w-24 object-contain drop-shadow-[0_10px_20px_rgba(251,191,36,0.35)]"
                    />
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
                      ⏸ Party Paused · Sneak Peek!
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-white mt-2">
                      Pick 1 Gift to Peek Inside
                    </h3>
                    <p className="text-xs text-amber-100/75 mt-1">
                      Everyone sees you’re peeking, but ONLY YOU will see which gift you inspect!
                    </p>

                    <div className="mt-4 space-y-2.5">
                      <button
                        onClick={() => onSelectPeek('self')}
                        className="w-full flex items-center justify-between rounded-2xl border border-amber-300/45 bg-amber-400/15 hover:bg-amber-400/25 px-4 py-3.5 font-bold text-white"
                      >
                        <span>🎁 The Gift You Are Holding</span>
                        <Eye className="h-4 w-4 text-amber-300" />
                      </button>
                      {leftId && (
                        <button
                          onClick={() => onSelectPeek('left')}
                          className="w-full flex items-center justify-between rounded-2xl border border-white/15 bg-white/5 hover:border-emerald-400 px-4 py-3.5 font-bold text-white"
                        >
                          <span>⬅️ Left Neighbor: {state.players[leftId]?.name}</span>
                          <Eye className="h-4 w-4 text-emerald-300" />
                        </button>
                      )}
                      {rightId && rightId !== leftId && (
                        <button
                          onClick={() => onSelectPeek('right')}
                          className="w-full flex items-center justify-between rounded-2xl border border-white/15 bg-white/5 hover:border-emerald-400 px-4 py-3.5 font-bold text-white"
                        >
                          <span>➡️ Right Neighbor: {state.players[rightId]?.name}</span>
                          <Eye className="h-4 w-4 text-emerald-300" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : mode === 'peeker-card' ? (
                  <div className="text-center space-y-3">
                    <img
                      src="/art/sneak-peek-elf.png"
                      alt="Sneak Peek Card"
                      className="mx-auto h-20 w-20 object-contain drop-shadow"
                    />
                    <h3 className="font-display text-2xl font-extrabold text-amber-200">
                      Sneak Peek Card
                    </h3>
                    <p className="text-xs text-amber-100/75">
                      Tap ANY player on the circle to secretly peek inside their wrapped gift for 10 seconds!
                    </p>
                    <SeatingCircle
                      state={state}
                      phone
                      myPlayerId={myPlayerId}
                      onSeatClick={(pid) => onSelectPeek('any', pid)}
                      centerLabel="Tap Gift to Peek"
                    />
                  </div>
                ) : null}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
