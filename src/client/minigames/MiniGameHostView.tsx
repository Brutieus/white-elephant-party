import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Timer, Trophy, Bomb, Vote, FastForward } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { MINI_GAMES } from '../../shared/catalog';

interface MiniGameHostViewProps {
  state: RoomState;
  onForceEnd?: () => void;
}

export function MiniGameHostView({ state, onForceEnd }: MiniGameHostViewProps) {
  const mg = state.miniGame;
  const [secsLeft, setSecsLeft] = useState(0);

  useEffect(() => {
    if (!mg) return;
    const tick = () => setSecsLeft(Math.max(0, Math.ceil((mg.endsAt - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [mg?.endsAt, mg?.stage]);

  if (!mg) return null;
  const meta = MINI_GAMES[mg.gameId];

  const sortedParticipants = [...mg.participantIds].sort(
    (a, b) => (mg.scores[b] ?? 0) - (mg.scores[a] ?? 0)
  );

  // Vote counts
  const voteCounts: Record<string, number> = {};
  mg.participantIds.forEach((id) => (voteCounts[id] = 0));
  Object.values(mg.votes).forEach((target) => {
    if (voteCounts[target] !== undefined) voteCounts[target] += 1;
  });

  // Tug-of-war ratio for Shake-Off
  const totalShake = mg.participantIds.reduce((sum, id) => sum + Math.max(1, mg.scores[id] || 0), 0);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-card rounded-3xl p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <span className="text-4xl">{meta.emoji}</span>
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
              {mg.mode === 'brawl' ? 'Group Brawl Live' : 'Head-to-Head Live'} ·{' '}
              {mg.stage === 'voting' ? 'CROWD VOTING' : mg.stage === 'results' ? 'RESULTS' : 'IN PROGRESS'}
            </div>
            <h2 className="font-display text-3xl font-extrabold text-white">{meta.name}</h2>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {mg.stage !== 'results' && (
            <div className="flex items-center gap-2 rounded-2xl bg-red-950/70 border border-amber-400/40 px-4 py-2">
              <Timer className="h-5 w-5 text-amber-300" />
              <span className="font-display text-2xl font-extrabold text-amber-200 tabular-nums">
                {secsLeft}s
              </span>
            </div>
          )}
          {mg.stage !== 'results' && onForceEnd && (
            <button
              onClick={onForceEnd}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3 py-2 text-xs font-bold text-amber-100"
            >
              <FastForward className="h-3.5 w-3.5" />
              {mg.stage === 'playing' &&
              ['drawing-challenge', 'naughty-pitch', 'carol-mashup', 'grinch-bluff', 'majority-rules'].includes(
                mg.gameId
              )
                ? 'Start Voting'
                : 'Finish Round'}
            </button>
          )}
        </div>
      </div>

      {/* Saboteur Active Warning */}
      {mg.saboteurEffect && Date.now() < mg.saboteurEndsAt && (
        <div className="rounded-2xl bg-rose-600/30 border border-rose-400 px-4 py-2 text-center text-sm font-extrabold text-rose-100 animate-pulse">
          🧨 THE SABOTEUR IS ACTIVE! ({mg.saboteurEffect.toUpperCase()} handicap hitting opponents!)
        </div>
      )}

      {/* GAME-SPECIFIC HOST VISUALS */}

      {/* 1. SHAKE-OFF LIVE TUG-OF-WAR BAR */}
      {mg.gameId === 'shake-off' && (
        <div className="space-y-2">
          <div className="text-center text-xs font-extrabold uppercase tracking-widest text-amber-200">
            🔔 Live Tug-of-War Power Meter
          </div>
          <div className="flex h-12 w-full overflow-hidden rounded-2xl border-2 border-amber-300/50 bg-[#071512]">
            {mg.participantIds.map((pid) => {
              const p = state.players[pid];
              const pct = (Math.max(1, mg.scores[pid] || 0) / totalShake) * 100;
              return (
                <motion.div
                  key={pid}
                  layout
                  style={{ width: `${pct}%`, backgroundColor: p.color }}
                  className="flex items-center justify-center gap-1 text-xs font-extrabold text-white overflow-hidden px-1 transition-all duration-150"
                >
                  <span>{p.avatar}</span>
                  <span className="truncate">{mg.scores[pid] || 0}</span>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. PHONE SIMON SAYS GIANT HOST PROMPT */}
      {mg.gameId === 'phone-simon' && mg.simon && (
        <motion.div
          key={mg.simon.currentCommand?.index || 0}
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className={`rounded-3xl p-8 text-center border-4 ${
            mg.simon.currentCommand?.simonSays
              ? 'bg-emerald-900/60 border-emerald-400'
              : 'bg-rose-900/60 border-rose-400'
          }`}
        >
          <div className="text-xs font-extrabold uppercase tracking-[0.25em] text-amber-200 mb-2">
            Command #{mg.simon.commandHistory} · Watch Carefully!
          </div>
          <div className="font-display text-4xl md:text-6xl font-extrabold text-white">
            {mg.simon.currentCommand?.text || 'GET READY...'}
          </div>
        </motion.div>
      )}

      {/* 3. PASS THE PHONE / DEFUSE STATUS */}
      {mg.gameId === 'pass-defuse' && mg.defuse && (
        <div className="rounded-3xl bg-red-950/50 border-2 border-red-400/60 p-6 text-center space-y-4">
          {mg.defuse.defused === null ? (
            <>
              <Bomb className="h-14 w-14 mx-auto text-red-400 animate-bounce" />
              <h3 className="font-display text-2xl font-extrabold text-white">
                {state.players[mg.defuse.holderId]?.avatar} {state.players[mg.defuse.holderId]?.name} holds the 3-Wire Bomb!
              </h3>
              <p className="text-sm text-amber-100/85">
                Manual Readers ({mg.defuse.readerIds.map((id) => state.players[id]?.name).join(' & ')}) — YELL YOUR DEFUSAL RULES NOW!
              </p>
            </>
          ) : mg.defuse.defused === true ? (
            <div className="text-2xl font-extrabold text-emerald-300">✅ BOMB DEFUSED!</div>
          ) : (
            <div className="space-y-3">
              <div className="text-3xl font-extrabold text-red-300">💥 BOMB EXPLODED!</div>
              {mg.defuse.explosionStage === 'pick-target' && (
                <p className="text-sm font-bold text-amber-100">
                  All 3 players are secretly choosing whose gift to swap with on their phones...
                </p>
              )}
              {mg.defuse.explosionStage === 'dice-tiebreak' && (
                <div className="space-y-2">
                  <div className="text-lg font-extrabold text-amber-300">
                    🎲 TIEBREAKER! Shake phones to roll 2 virtual dice!
                  </div>
                  <div className="flex flex-wrap justify-center gap-3">
                    {mg.defuse.tiedPlayerIds.map((pid) => {
                      const roll = mg.defuse!.diceRolls[pid];
                      return (
                        <div key={pid} className="rounded-xl bg-black/40 border border-amber-300/40 px-4 py-2 font-bold">
                          {state.players[pid]?.avatar} {state.players[pid]?.name}:{' '}
                          {roll ? `🎲 ${roll[0]} + ${roll[1]} = ${roll[0] + roll[1]}` : 'Rolling...'}
                        </div>
                      );
                    })}
                  </div>
                  {mg.defuse.activeClaimerId && (
                    <div className="text-emerald-300 font-extrabold">
                      👑 {state.players[mg.defuse.activeClaimerId]?.name} is picking a gift first!
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. SOCIAL / CROWD PROMPTS & VOTING GALLERY */}
      {['drawing-challenge', 'naughty-pitch', 'carol-mashup', 'grinch-bluff', 'majority-rules'].includes(mg.gameId) && (
        <div className="space-y-4">
          {mg.prompt && (
            <div className="rounded-2xl bg-amber-400/15 border border-amber-300/40 p-4 text-center">
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">Prompt</div>
              <div className="font-display text-2xl font-extrabold text-white mt-1">{mg.prompt}</div>
            </div>
          )}

          {mg.stage === 'voting' || mg.stage === 'results' ? (
            <div>
              <div className="flex items-center justify-center gap-2 text-sm font-extrabold text-emerald-300 mb-3">
                <Vote className="h-4 w-4" />
                {mg.gameId === 'grinch-bluff'
                  ? 'Room Votes on Phones: WHO IS TELLING THE TRUTH?'
                  : 'Room Votes on Phones: PICK THE WINNER!'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {mg.participantIds.map((pid) => {
                  const p = state.players[pid];
                  const sub = mg.submissions[pid];
                  const votes = voteCounts[pid] || 0;
                  const isTruth = mg.stage === 'results' && mg.bluffRealPlayerId === pid;
                  return (
                    <div
                      key={pid}
                      className={`rounded-2xl border p-4 bg-[#071512]/90 ${
                        mg.winnerId === pid ? 'border-amber-400 gold-glow' : 'border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-extrabold text-white">
                          {p.avatar} {p.name}
                          {isTruth && ' ✅ (REAL TRADITION!)'}
                        </span>
                        <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-extrabold text-amber-200">
                          {votes} {votes === 1 ? 'vote' : 'votes'}
                        </span>
                      </div>
                      {mg.gameId === 'drawing-challenge' ? (
                        sub && sub.startsWith('data:image') ? (
                          <img
                            src={sub}
                            alt={`${p.name}'s drawing`}
                            className="w-full h-44 object-contain rounded-xl bg-white"
                          />
                        ) : (
                          <div className="w-full h-44 rounded-xl bg-white/95 text-slate-800 flex flex-col items-center justify-center p-4">
                            <span className="text-4xl">🎨🎄</span>
                            <span className="text-xs font-bold mt-2">
                              {sub === 'BOT_DOODLE' ? `${p.name}'s Festive Masterpiece` : 'No drawing submitted'}
                            </span>
                          </div>
                        )
                      ) : (
                        <div className="rounded-xl bg-white/5 p-3 text-sm font-semibold text-amber-50 min-h-[64px] flex items-center">
                          "{sub || '(Speaking aloud / No answer)'}"
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-center text-sm text-amber-100/80 py-2">
              {mg.gameId === 'naughty-pitch'
                ? '🎤 Competitors: Read your terrible gift on your phone and pitch it ALOUD for 20 seconds!'
                : mg.gameId === 'grinch-bluff'
                  ? '😈 Competitors: Read your assigned holiday tradition ALOUD with a straight face!'
                  : 'Players are crafting their masterpieces on their phones...'}
            </div>
          )}
        </div>
      )}

      {/* 5. HOLIDAY TRIVIA DISPLAY */}
      {mg.gameId === 'holiday-trivia' && mg.triviaQuestion && (
        <div className="rounded-2xl bg-amber-400/10 border border-amber-300/40 p-5 text-center space-y-3">
          <div className="font-display text-2xl font-extrabold text-white">{mg.triviaQuestion.question}</div>
          {mg.triviaQuestion.type === 'mc' && mg.triviaQuestion.options && (
            <div className="grid grid-cols-2 gap-2 max-w-xl mx-auto">
              {mg.triviaQuestion.options.map((opt, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border px-3 py-2 text-sm font-bold ${
                    mg.stage === 'results' && idx === mg.triviaQuestion!.correctIndex
                      ? 'bg-emerald-500/30 border-emerald-400 text-white'
                      : 'bg-white/5 border-white/15 text-amber-100'
                  }`}
                >
                  {String.fromCharCode(65 + idx)}. {opt}
                </div>
              ))}
            </div>
          )}
          {mg.stage === 'results' && mg.triviaQuestion.type === 'numeric' && (
            <div className="text-lg font-extrabold text-emerald-300">
              Exact Answer: {mg.triviaQuestion.correctNumber} {mg.triviaQuestion.unit}
            </div>
          )}
        </div>
      )}

      {/* LIVE LEADERBOARD */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {sortedParticipants.map((pid, rank) => {
          const p = state.players[pid];
          const score = mg.scores[pid] ?? 0;
          const elim = mg.eliminated[pid];
          const isWinner = mg.winnerId === pid;
          return (
            <div
              key={pid}
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                isWinner
                  ? 'border-amber-400 bg-amber-400/20 gold-glow'
                  : elim
                    ? 'border-rose-500/40 bg-rose-950/30 opacity-65'
                    : 'border-white/15 bg-white/5'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-sm font-extrabold text-amber-300 w-5">
                  {isWinner ? <Trophy className="h-4 w-4 text-amber-300" /> : `#${rank + 1}`}
                </span>
                <span className="text-2xl">{p.avatar}</span>
                <div className="min-w-0">
                  <div className="font-extrabold text-white truncate">{p.name}</div>
                  <div className="text-[11px] text-amber-200/75 truncate">
                    {mg.statusText[pid] || (mg.finished[pid] ? 'Finished ✓' : 'Playing...')}
                  </div>
                </div>
              </div>
              <div className="font-display text-2xl font-extrabold text-amber-200 tabular-nums">
                {mg.gameId === 'stop-clock' && score > 0 ? `${score.toFixed(2)}s` : score}
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
