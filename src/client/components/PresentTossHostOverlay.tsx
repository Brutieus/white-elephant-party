import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Crown, Flame, Gift, Timer, Trophy } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface PresentTossHostOverlayProps {
  state: RoomState;
}

/**
 * Floating "Present Toss" Live Leader Overlay for the Host TV Screen:
 * - Keeps the Party Circle visible underneath!
 * - Shows each participating player's 3D avatar and live score (plus live streak badge if on a streak!).
 * - Whoever is leading scales LARGER with a glowing "WINNING!" banner above their name,
 *   switching immediately whenever another player passes them!
 */
export function PresentTossHostOverlay({ state }: PresentTossHostOverlayProps) {
  const mg = state.miniGame;
  const [matchSecsLeft, setMatchSecsLeft] = useState(30);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);
  const prevLeaderIdRef = useRef<string | null>(null);

  useEffect(() => {
    setMatchSecsLeft(30);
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

  // Active 30s match clock
  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (!goPlayedRef.current) {
      goPlayedRef.current = true;
      sfx.countdownGo();
    }
    const totalMs = mg.gameDurationMs || 30000;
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

  const participantIds = mg?.participantIds || [];
  const maxScore =
    participantIds.length > 0
      ? Math.max(0, ...participantIds.map((pid) => mg?.scores[pid] ?? 0))
      : 0;
  const soleLeaderId =
    maxScore > 0
      ? participantIds.find((pid) => (mg?.scores[pid] ?? 0) === maxScore) || null
      : null;

  useEffect(() => {
    if (!mg || mg.stage !== 'playing' || mg.introStage !== 'active') return;
    if (soleLeaderId && soleLeaderId !== prevLeaderIdRef.current) {
      if (prevLeaderIdRef.current !== null) {
        sfx.pop();
      }
      prevLeaderIdRef.current = soleLeaderId;
    }
  }, [soleLeaderId, mg?.stage, mg?.introStage]);

  if (!mg || mg.gameId !== 'santa-toss') return null;

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const totalResultsMs = mg.resultsDurationMs || 10000;
  const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
  const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 overflow-hidden">
      {/* Top Status Banner */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="shrink-0 rounded-2xl bg-[#182644]/95 border-2 border-amber-300/80 px-5 py-2 shadow-[0_14px_32px_rgba(0,0,0,0.72)] backdrop-blur-md flex items-center gap-3.5"
      >
        <img
          src="/art/icon-present-toss.jpg"
          alt="Present Toss"
          className="h-11 w-11 rounded-xl object-cover border border-amber-300 shadow"
        />
        <div className="text-left">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
            Present Toss · Rooftop Chimneys
          </div>
          <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
            {mg.stage === 'results' ? (
              <span className="text-amber-200">
                🏆 Player {state.players[mg.winnerId || '']?.playerNumber} (
                {state.players[mg.winnerId || '']?.name}) Wins!
              </span>
            ) : introStage === 'ready' ? (
              'Players: Tap START on Your Phones!'
            ) : introStage === 'countdown' ? (
              `Slingshots Ready in ${countdownStep}…`
            ) : (
              'Launch Gifts from the Slingshot into the Green Chimney!'
            )}
          </div>
        </div>

        {introStage === 'ready' && (
          <div className="flex flex-wrap items-center gap-1.5 ml-2">
            {participantIds.map((pid) => {
              const p = state.players[pid];
              const rdy = Boolean(mg.readyPlayerIds?.includes(pid));
              if (!p) return null;
              return (
                <span
                  key={pid}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${
                    rdy
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                      : 'bg-white/5 border-white/20 text-slate-300'
                  }`}
                >
                  P{p.playerNumber} {rdy ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : '…'}
                </span>
              );
            })}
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
            key={`tv-toss-cd-${countdownStep}`}
            initial={{ scale: 1.45, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="my-auto flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-red-600 to-red-900 border-4 border-amber-200 shadow-[0_0_45px_rgba(251,191,36,0.65)]"
          >
            <span className="font-display text-6xl font-extrabold text-white">
              {countdownStep}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LIVE LEADERBOARD CARDS — LEADER SCALES LARGER WITH "WINNING!" BANNER ABOVE NAME! */}
      <AnimatePresence>
        {(introStage === 'active' || mg.stage === 'results') && (
          <motion.div
            key="toss-live-cards"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="my-auto flex flex-col items-center gap-3 w-full max-w-4xl px-2"
          >
            <div className="flex flex-wrap items-center justify-center gap-4 w-full">
              {participantIds.map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                const pts = mg.scores[pid] ?? 0;
                const statusStr = mg.statusText[pid] || '';
                const streakMatch = statusStr.match(/🔥(\d+)x/);
                const streakNum = streakMatch ? Number(streakMatch[1]) : 0;

                const isFinalWinner = mg.stage === 'results' && mg.winnerId === pid;
                const isLiveLeader =
                  mg.stage === 'playing' && maxScore > 0 && pts === maxScore;
                const emphasized = isFinalWinner || isLiveLeader;

                return (
                  <motion.div
                    key={pid}
                    layout
                    transition={{ type: 'spring', stiffness: 340, damping: 26 }}
                    animate={{
                      scale: emphasized ? 1.14 : 0.96,
                    }}
                    className={`relative min-w-[188px] rounded-3xl border-2 px-5 py-4 text-center shadow-[0_18px_44px_rgba(0,0,0,0.75)] backdrop-blur-md transition-colors ${
                      emphasized
                        ? 'bg-gradient-to-b from-[#233b6e]/96 via-[#16264a]/96 to-[#0d172e]/96 border-amber-300 gold-glow z-20'
                        : 'bg-[#121927]/90 border-white/20 z-10'
                    }`}
                  >
                    {/* "WINNING!" or "WINNER!" Banner Above Leader's Avatar & Name! */}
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

                    <div className="flex flex-col items-center gap-1">
                      <PlayerAvatar avatar={p.avatar} size={emphasized ? 'lg' : 'sm'} />
                      <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300/90 leading-none mt-0.5">
                        Player {p.playerNumber}
                      </div>
                      <div
                        className={`font-display font-extrabold text-white truncate max-w-[145px] leading-tight ${
                          emphasized ? 'text-xl text-amber-100' : 'text-sm text-slate-200'
                        }`}
                      >
                        {p.name}
                      </div>
                    </div>

                    <div
                      className={`mt-1.5 inline-flex items-center justify-center gap-1.5 font-display font-extrabold tabular-nums ${
                        emphasized ? 'text-4xl text-amber-300' : 'text-2xl text-amber-100/90'
                      }`}
                    >
                      <Gift
                        className={`${
                          emphasized ? 'h-6 w-6 text-emerald-300' : 'h-4 w-4 text-emerald-300/75'
                        }`}
                      />
                      <span>{pts}</span>
                    </div>

                    {streakNum >= 2 && mg.stage === 'playing' && (
                      <div className="mt-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                            streakNum >= 5
                              ? 'bg-[#d42426] border border-white text-white shadow'
                              : 'bg-amber-400/20 border border-amber-300/60 text-amber-200'
                          }`}
                        >
                          <Flame className="h-2.5 w-2.5 fill-current" /> {streakNum}x Streak
                        </span>
                      </div>
                    )}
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
