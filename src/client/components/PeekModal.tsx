import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, Gift, Sparkles, X } from 'lucide-react';
import type { PeekReveal, RoomState } from '../../shared/types';
import { getNeighbors } from '../../shared/logic';
import { PlayerAvatar } from './PlayerAvatar';

interface PeekModalProps {
  state: RoomState;
  myPlayerId: string;
  mode: 'wave' | 'peeker-card' | null;
  reveal: PeekReveal | null;
  onSelectPeek: (choice: 'self' | 'left' | 'right' | 'any', targetPlayerId?: string) => void;
  onClose: () => void;
}

export function PeekModal({ state, myPlayerId, mode, reveal, onSelectPeek, onClose }: PeekModalProps) {
  const { leftId, rightId } = getNeighbors(state.seatOrder, myPlayerId);
  const open = mode !== null || reveal !== null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            className="glass-card w-full max-w-md rounded-3xl p-6 relative border-2 border-amber-400/50"
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 rounded-full bg-white/10 p-1.5 text-amber-100 hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>

            {reveal ? (
              <div className="text-center">
                <img
                  src="/art/gift-3d.jpg"
                  alt="Secret Mystery Gift"
                  className="mx-auto mb-3 h-20 w-20 rounded-2xl object-cover border-2 border-amber-300 shadow-lg"
                />
                <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                  🤫 Secret Peek — Eyes Only!
                </div>
                <h3 className="font-display text-2xl font-extrabold text-white mt-1">
                  {reveal.directionLabel}
                </h3>
                <div className="mt-4 rounded-2xl bg-[#071512] border border-amber-300/35 p-5 space-y-2">
                  <div className="text-xs text-amber-200/70">Gift #{reveal.labelNumber} · Brought by {reveal.originalOwnerName}</div>
                  <div className="text-sm font-bold text-emerald-300">Clue: "{reveal.clue}"</div>
                  <div className="mt-2 rounded-xl bg-amber-400/15 border border-amber-300/40 p-3 text-lg font-extrabold text-amber-100">
                    {reveal.secretContents}
                  </div>
                </div>
                <p className="mt-3 text-xs text-amber-100/65 flex items-center justify-center gap-1">
                  <EyeOff className="h-3.5 w-3.5" /> Keep a poker face — nobody else saw this!
                </p>
                <button
                  onClick={onClose}
                  className="mt-5 w-full rounded-2xl bg-amber-400 py-3 font-extrabold text-amber-950"
                >
                  Hide Secret & Return
                </button>
              </div>
            ) : mode === 'wave' ? (
              <div className="text-center">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" /> Secret Gift Peek Ping!
                </div>
                <h3 className="font-display text-2xl font-extrabold text-white mt-2">
                  Pick 1 Gift to Secretly Inspect
                </h3>
                <p className="text-xs text-amber-100/75 mt-1">
                  The rest of the room has no idea you received this peek!
                </p>

                <div className="mt-5 space-y-2.5">
                  <button
                    onClick={() => onSelectPeek('self')}
                    className="w-full flex items-center justify-between rounded-2xl border border-amber-300/40 bg-amber-400/15 hover:bg-amber-400/25 px-4 py-3.5 font-bold text-white"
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
              <div className="text-center">
                <div className="text-3xl mb-1">👁️</div>
                <h3 className="font-display text-2xl font-extrabold text-amber-200">The Peeker Bonus Card</h3>
                <p className="text-xs text-amber-100/75 mt-1">
                  Choose ANY player in the circle to secretly peek at their wrapped gift!
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                  {state.seatOrder.map((pid) => {
                    const p = state.players[pid];
                    return (
                      <button
                        key={pid}
                        onClick={() => onSelectPeek('any', pid)}
                        className="flex items-center gap-2 rounded-xl border border-amber-300/35 bg-amber-400/10 hover:bg-amber-400/25 px-3 py-2.5 text-sm font-bold text-white"
                      >
                        <PlayerAvatar avatar={p.avatar} size="xs" />
                        <span className="truncate">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
