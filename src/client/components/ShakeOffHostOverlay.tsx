import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Check, Crown, Timer, Trophy } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface ShakeOffHostOverlayProps {
  state: RoomState;
}

/**
 * Floating "The Shake Off" Live Leader Overlay for the Host TV Screen:
 * - Keeps the Party Circle visible underneath!
 * - Shows every player in the game (1v1 OR Full-Room Group Brawl) and their live total shakes.
 * - Whoever is currently leading during the match has a LARGER avatar & name with a glowing
 *   "WINNING!" banner above them — and if someone passes them, it immediately switches!
 */
export function ShakeOffHostOverlay({ state }: ShakeOffHostOverlayProps) {
  const mg = state.miniGame;
  const [matchSecsLeft, setMatchSecsLeft] = useState(15);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);
  const prevLeaderIdRef = useRef<string | null>(null);

  useEffect(() => {
    setMatchSecsLeft(15);
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    fanfarePlayedRef.current = false;
    prevLeaderIdRef.current = null;
  }, [mg?.seed]);

  // Countdown ticks (3, 2, 1)
  useEffect(() => {
    if (!mg) return;
    if (mg.introStage === 'countdown' && mg.introCountdownStep) {
      if (mg.introCountdownStep !== prevStepRef.current) {
        prevStepRef.current = mg.introCountdownStep;
        sfx.countdownTick(mg.introCountdownStep === 1);
      }
    }
  }, [mg?.introStage, mg?.introCountdownStep]);

  // Active 15s match clock
  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (!goPlayedRef.current) {
      goPlayedRef.current = true;
      sfx.countdownGo();
    }
    const totalMs = mg.gameDurationMs || 15000;
    const startedPerf = performance.now();
    setMatchSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setMatchSecsLeft(Math.ceil(rem / 1000));
    }, 120);
    return () => clearInterval(id);
  }, [mg?.stage, mg?.introStage, mg?.gameDurationMs]);

  // 10s results hold countdown + victory fanfare
  useEffect(() => {
    if (mg?.stage !== 'results') return;
    if (!fanfarePlayedRef.current) {
      fanfarePlayedRef.current = true;
      sfx.fanfare();
    }
    const totalMs = mg.resultsDurationMs || 10000;
    const startedPerf = performance.now();
    setResultsRemMs(totalMs);
    const id = setInterval(() => {
      setResultsRemMs(Math.max(0, totalMs - (performance.now() - startedPerf)));
    }, 120);
    return () => clearInterval(id);
  }, [mg?.stage, mg?.resultsDurationMs]);

  // Determine current live leader(s)
  const participantIds = mg?.participantIds || [];
  const maxShakes =
    participantIds.length > 0
      ? Math.max(0, ...participantIds.map((pid) => mg?.scores[pid] ?? 0))
      : 0;
  const soleLeaderId =
    maxShakes > 0
      ? (() => {
          const top = participantIds.filter((pid) => (mg?.scores[pid] ?? 0) === maxShakes);
          return top.length === 1 ? top[0] : top[0];
        })()
      : null;

  // Play a bright Christmas bell chime on the Host TV whenever the lead switches!
  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (soleLeaderId && soleLeaderId !== prevLeaderIdRef.current) {
      if (prevLeaderIdRef.current !== null) {
        sfx.christmasBellRing(maxShakes);
      }
      prevLeaderIdRef.current = soleLeaderId;
    }
  }, [soleLeaderId, maxShakes, mg?.stage, mg?.introStage]);

  if (!mg || mg.gameId !== 'shake-off') return null;

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const totalResultsMs = mg.resultsDurationMs || 10000;
  const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
  const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));
  const isCrowded = participantIds.length >= 6;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 overflow-hidden">
      {/* Top Rustic Snow-Dusted Status Banner */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="shrink-0 rounded-2xl bg-[#3d2210]/94 border-2 border-amber-300/75 px-5 py-2 shadow-[0_14px_32px_rgba(0,0,0,0.68)] backdrop-blur-md flex items-center gap-3.5"
      >
        <img
          src="/art/icon-shake-off.jpg"
          alt="The Shake Off"
          className="h-11 w-11 rounded-xl object-cover border border-amber-300/80 shadow"
        />
        <div className="text-left">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
            The Shake Off · {mg.mode === 'brawl' ? 'Full-Room Bell Brawl!' : '1v1 Bell Duel'}
          </div>
          <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
            {mg.stage === 'results' ? (
              <span className="text-amber-200">
                🏆 Player {state.players[mg.winnerId || '']?.playerNumber} (
                {state.players[mg.winnerId || '']?.name}) Wins!
              </span>
            ) : introStage === 'ready' ? (
              'Everyone: Tap START on Your Phones!'
            ) : introStage === 'countdown' ? (
              `Get Ready to Shake in ${countdownStep}…`
            ) : (
              'Shake Your Phones Side-to-Side! Most Rings Wins!'
            )}
          </div>
        </div>

        {introStage === 'ready' && (
          <div className="flex flex-wrap items-center gap-1 ml-2 max-w-xs">
            {participantIds.slice(0, 8).map((pid) => {
              const p = state.players[pid];
              const rdy = Boolean(mg.readyPlayerIds?.includes(pid));
              if (!p) return null;
              return (
                <span
                  key={pid}
                  className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${
                    rdy
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                      : 'bg-white/5 border-white/20 text-slate-300'
                  }`}
                >
                  P{p.playerNumber} {rdy ? <Check className="h-3 w-3 text-emerald-300" /> : '…'}
                </span>
              );
            })}
            {participantIds.length > 8 && (
              <span className="text-[11px] font-bold text-amber-200">
                +{participantIds.length - 8}
              </span>
            )}
          </div>
        )}

        {introStage === 'active' && mg.stage === 'playing' && (
          <div className="ml-2 inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/55 px-3 py-1.5 text-base font-extrabold text-amber-200 tabular-nums">
            <Timer className="h-4 w-4 text-amber-300" />
            {matchSecsLeft}s
          </div>
        )}
      </motion.div>

      {/* Center 3-2-1 Countdown Badge */}
      <AnimatePresence>
        {introStage === 'countdown' && mg.stage === 'playing' && (
          <motion.div
            key={`tv-shake-cd-${countdownStep}`}
            initial={{ scale: 1.45, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="my-auto flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-amber-500 to-amber-800 border-4 border-amber-200 shadow-[0_0_45px_rgba(251,191,36,0.65)]"
          >
            <span className="font-display text-6xl font-extrabold text-white">
              {countdownStep}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LIVE SHAKES LEADERBOARD CARDS — LEADER SCALES LARGER WITH "WINNING!" ABOVE THEM! */}
      <AnimatePresence>
        {(introStage === 'active' || mg.stage === 'results') && (
          <motion.div
            key="shake-off-live-cards"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="my-auto flex flex-col items-center gap-3 w-full max-w-5xl px-2 max-h-[76%] overflow-hidden justify-center"
          >
            <div className="flex flex-wrap items-center justify-center gap-3.5 w-full">
              {participantIds.map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                const shakes = mg.scores[pid] ?? 0;
                const isFinalWinner = mg.stage === 'results' && mg.winnerId === pid;
                const isLiveLeader =
                  mg.stage === 'playing' && maxShakes > 0 && shakes === maxShakes;
                const emphasized = isFinalWinner || isLiveLeader;

                return (
                  <motion.div
                    key={pid}
                    layout
                    transition={{ type: 'spring', stiffness: 340, damping: 26 }}
                    animate={{
                      scale: emphasized ? (isCrowded ? 1.1 : 1.14) : isCrowded ? 0.94 : 0.96,
                    }}
                    className={`relative rounded-3xl border-2 text-center shadow-[0_18px_44px_rgba(0,0,0,0.75)] backdrop-blur-md transition-colors ${
                      isCrowded ? 'px-3.5 py-2.5 min-w-[136px]' : 'px-5 py-4 min-w-[185px]'
                    } ${
                      emphasized
                        ? 'bg-gradient-to-b from-[#6e4019]/96 via-[#4d2b10]/96 to-[#2d1808]/96 border-amber-300 gold-glow z-20'
                        : 'bg-[#121927]/90 border-white/20 z-10'
                    }`}
                  >
                    {/* "WINNING!" or "WINNER!" Crown Pill Floating Above the Leader! */}
                    <AnimatePresence>
                      {emphasized && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.8 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-amber-950 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest mb-1.5 shadow-lg"
                        >
                          {isFinalWinner ? (
                            <>
                              <Trophy className="h-3 w-3" /> WINNER!
                            </>
                          ) : (
                            <>
                              <Crown className="h-3 w-3" /> WINNING!
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Avatar & Name — Larger When Leading! */}
                    <div className="flex flex-col items-center gap-1">
                      <PlayerAvatar
                        avatar={p.avatar}
                        size={emphasized ? (isCrowded ? 'md' : 'lg') : isCrowded ? 'xs' : 'sm'}
                      />
                      <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300/90 leading-none mt-0.5">
                        Player {p.playerNumber}
                      </div>
                      <div
                        className={`font-display font-extrabold text-white truncate max-w-[140px] leading-tight ${
                          emphasized
                            ? isCrowded
                              ? 'text-base text-amber-100'
                              : 'text-xl text-amber-100'
                            : isCrowded
                              ? 'text-xs text-slate-200'
                              : 'text-sm text-slate-200'
                        }`}
                      >
                        {p.name}
                      </div>
                    </div>

                    {/* Live Total Shakes Counter */}
                    <div
                      className={`mt-1.5 inline-flex items-center justify-center gap-1 font-display font-extrabold tabular-nums ${
                        emphasized
                          ? isCrowded
                            ? 'text-2xl text-amber-300'
                            : 'text-4xl text-amber-300'
                          : isCrowded
                            ? 'text-lg text-amber-100/90'
                            : 'text-2xl text-amber-100/90'
                      }`}
                    >
                      <Bell
                        className={`${
                          emphasized ? 'h-5 w-5 text-amber-300 animate-bounce' : 'h-3.5 w-3.5 text-amber-200/70'
                        }`}
                      />
                      <span>{shakes}</span>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {mg.stage === 'results' && !state.practiceMode && (
              <div className="shrink-0 rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-72">
                <div className="text-[11px] font-extrabold text-amber-200">
                  Clearing scoreboard in {resultsSecsLeft}s…
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden mt-1">
                  <div
                    className="h-full bg-gradient-to-r from-amber-300 to-emerald-400 transition-all duration-150"
                    style={{ width: `${resultsPct}%` }}
                  />
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div />
    </div>
  );
}
