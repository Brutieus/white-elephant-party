import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, CheckCircle2, Music, Star, Timer, Trophy, Vote } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface CarolMashupHostOverlayProps {
  state: RoomState;
  myPlayerId?: string;
  onVote?: (targetParticipantId: string) => void;
}

/**
 * Host TV Screen Overlay for "Christmas Carol Mashup" (`carol-mashup`), mirroring Christmas Draw It
 * in our snowy village + wooden lyric signboard & red-bow holly art style:
 * 1. While Writing (`playing`, 45s): Shows ONLY the avatars of who is writing + countdown timer over the Party Circle!
 * 2. During Voting (`voting`): Large snow-capped wooden Christmas Lyric Signboard w/ red bow at top showing the prompt,
 *    and anonymous "Lyric 1", "Lyric 2", etc. parchment cards below (NO usernames/avatars = zero bias!).
 * 3. Winner Reveal (`results`): Transitions to spotlight the Winning Lyric alongside the Winner's Avatar, Name & Vote Tally!
 */
export function CarolMashupHostOverlay({
  state,
  myPlayerId,
  onVote,
}: CarolMashupHostOverlayProps) {
  const mg = state.miniGame;
  const [secsLeft, setSecsLeft] = useState(45);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);

  useEffect(() => {
    setSecsLeft(45);
    setResultsRemMs(10000);
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    fanfarePlayedRef.current = false;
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

  // Clock-skew-proof timer for Active Writing (45s) and Party Mode Anonymous Voting (15s)
  useEffect(() => {
    if (!mg) return;
    if (mg.stage === 'playing' && mg.introStage === 'active') {
      if (!goPlayedRef.current) {
        goPlayedRef.current = true;
        sfx.countdownGo();
      }
      const totalMs = mg.gameDurationMs || 45000;
      const startedPerf = performance.now();
      setSecsLeft(Math.ceil(totalMs / 1000));
      const id = setInterval(() => {
        const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
        setSecsLeft(Math.ceil(rem / 1000));
      }, 150);
      return () => clearInterval(id);
    }

    if (mg.stage === 'voting') {
      const totalMs = mg.votingDurationMs ?? 15000;
      if (totalMs <= 0) {
        setSecsLeft(0);
        return;
      }
      const startedPerf = performance.now();
      setSecsLeft(Math.ceil(totalMs / 1000));
      const id = setInterval(() => {
        const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
        setSecsLeft(Math.ceil(rem / 1000));
      }, 120);
      return () => clearInterval(id);
    }
  }, [mg?.stage, mg?.introStage, mg?.gameDurationMs, mg?.votingDurationMs]);

  // 10s Winner Reveal hold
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

  if (!mg || mg.gameId !== 'carol-mashup') return null;

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const voteOrder = mg.votingOrder || mg.participantIds;
  const totalVotesCast = Object.keys(mg.votes || {}).length;
  const totalExpectedVoters = state.seatOrder.filter(
    (id) => state.players[id] && (state.players[id].isBot || state.players[id].connected)
  ).length;
  const isUntimedArcadeVote = (mg.votingDurationMs ?? 15000) <= 0;
  const myVote = myPlayerId ? mg.votes[myPlayerId] : undefined;
  const canInteractiveVote = Boolean(onVote && myPlayerId && state.practiceMode);

  // ==================== STAGE A: ANONYMOUS LYRIC VOTING GALLERY (LYRIC 1, LYRIC 2...) ====================
  if (mg.stage === 'voting') {
    const gridCols =
      voteOrder.length === 3
        ? 'grid-cols-3 max-w-5xl'
        : voteOrder.length >= 4
          ? 'grid-cols-2 lg:grid-cols-4 max-w-6xl'
          : 'grid-cols-2 max-w-4xl';

    return (
      <motion.div
        key="carol-voting-stage"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        className={`${canInteractiveVote ? 'pointer-events-auto' : 'pointer-events-none'} absolute inset-0 z-30 flex flex-col items-center justify-between p-4 overflow-hidden rounded-3xl`}
        style={{
          backgroundImage: 'url(/art/carol-mashup-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center bottom',
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[#07152c]/80 backdrop-blur-[3px]" />

        {/* LARGE SNOW-CAPPED WOODEN CHRISTMAS LYRIC BANNER WITH RED BOW TOPPER */}
        <div className="relative z-10 shrink-0 w-full max-w-3xl rounded-3xl bg-gradient-to-b from-[#854f27] via-[#6b3c1b] to-[#4d2910] border-[3px] border-[#c68b59] p-3 pt-5 text-center shadow-[0_18px_44px_rgba(0,0,0,0.78)] mt-3">
          <div className="pointer-events-none absolute -top-2.5 left-5 right-5 h-4 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
          <img
            src="/art/carol-bow-topper.png"
            alt=""
            className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 h-12 w-auto object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]"
          />

          <div className="rounded-2xl bg-gradient-to-b from-[#faf2e4] via-[#f3e6d0] to-[#e7d6ba] border-2 border-[#cbb28c] px-5 py-2.5 flex items-center justify-between gap-4 shadow-inner">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#6b3c1b] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-100 shrink-0 shadow">
              <Vote className="h-3.5 w-3.5 text-emerald-300" />{' '}
              {canInteractiveVote ? 'Pick Favorite!' : 'Vote on Phones!'}
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-black uppercase tracking-[0.22em] text-[#8c5225]">
                Complete the Christmas Lyric
              </div>
              <h2 className="font-display text-lg lg:text-2xl font-extrabold text-[#361e0d] leading-snug line-clamp-2">
                {mg.prompt}
              </h2>
            </div>

            {isUntimedArcadeVote ? (
              <div className="inline-flex items-center gap-1.5 rounded-2xl bg-[#4d2910] border-2 border-amber-300 px-3.5 py-1.5 text-sm font-extrabold text-amber-200 tabular-nums shrink-0 shadow">
                {totalVotesCast}/{totalExpectedVoters} Voted
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-2xl bg-[#4d2910] border-2 border-amber-300 px-3.5 py-1.5 text-lg font-extrabold text-amber-200 tabular-nums shrink-0 shadow">
                <Timer className="h-4 w-4 text-amber-300" />
                {secsLeft}s
              </div>
            )}
          </div>
        </div>

        {/* ANONYMOUS LYRIC PARCHMENT CARDS (NO USERNAMES, NO AVATARS — ZERO BIAS!) */}
        <div className={`relative z-10 my-auto grid ${gridCols} gap-4 w-full items-stretch`}>
          {voteOrder.map((pid, idx) => {
            const lyric = mg.submissions[pid] || '(Humming quietly…)';
            const isMine = Boolean(myPlayerId && pid === myPlayerId && voteOrder.length > 1);
            const isMyPick = myVote === pid;
            const clickable = canInteractiveVote && !myVote && !isMine;

            return (
              <motion.div
                key={pid}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.08 }}
                onClick={() => {
                  if (clickable && onVote) onVote(pid);
                }}
                className={`relative rounded-3xl bg-gradient-to-b from-[#7b4822] via-[#633818] to-[#46260e] border-2 p-3 pt-4 shadow-[0_18px_40px_rgba(0,0,0,0.72)] flex flex-col gap-2.5 transition ${
                  isMyPick
                    ? 'border-emerald-400 ring-2 ring-emerald-300/70'
                    : clickable
                      ? 'border-amber-300/80 cursor-pointer hover:scale-[1.02] hover:border-emerald-300'
                      : 'border-[#c68b59]/80'
                }`}
              >
                {/* Mini Snow Cap on Each Wooden Lyric Card */}
                <div className="pointer-events-none absolute -top-1.5 left-4 right-4 h-3 rounded-full bg-gradient-to-b from-white to-[#cbd5e1] shadow-sm" />

                <div className="rounded-xl bg-[#9e251e] border border-amber-200/50 py-1 px-3 flex items-center justify-between gap-2 shadow">
                  <span className="font-display text-base lg:text-lg font-extrabold tracking-wide text-white inline-flex items-center gap-1.5">
                    <Music className="h-4 w-4 text-amber-200" /> Lyric {idx + 1}
                  </span>
                  {canInteractiveVote && isMine && (
                    <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-200">
                      Yours
                    </span>
                  )}
                  {canInteractiveVote && isMyPick && (
                    <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-950">
                      ✓ Picked
                    </span>
                  )}
                </div>

                {/* Warm Cream Parchment Lyric Display */}
                <div className="flex-1 min-h-[120px] lg:min-h-[145px] rounded-2xl bg-gradient-to-b from-[#faf2e4] via-[#f3e6d0] to-[#e7d6ba] border-2 border-[#cbb28c] px-4 py-3 flex items-center justify-center text-center shadow-inner">
                  <p className="font-display text-lg lg:text-xl font-extrabold text-[#361e0d] leading-snug">
                    &ldquo;{lyric}&rdquo;
                  </p>
                </div>

                {canInteractiveVote && !myVote && (
                  <button
                    type="button"
                    disabled={isMine}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isMine && onVote) onVote(pid);
                    }}
                    className="w-full rounded-xl py-1.5 text-xs font-extrabold uppercase tracking-wider bg-gradient-to-b from-[#4ec25e] to-[#22732d] border border-emerald-200/60 text-white shadow disabled:opacity-40 inline-flex items-center justify-center gap-1"
                  >
                    {isMine ? (
                      'Your Lyric'
                    ) : (
                      <>
                        <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" /> Vote Favorite
                      </>
                    )}
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>

        <div className="relative z-10 shrink-0 rounded-full bg-black/50 border border-amber-200/30 px-5 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-200/95">
          {totalVotesCast} {totalVotesCast === 1 ? 'Vote' : 'Votes'} Cast · Songwriter Names Hidden Until Voting Ends!
        </div>
      </motion.div>
    );
  }

  // ==================== STAGE B: WINNING LYRIC & SONGWRITER REVEAL (`results`) ====================
  if (mg.stage === 'results') {
    const winnerId = mg.winnerId || voteOrder[0];
    const winner = state.players[winnerId];
    const winIdx = Math.max(0, voteOrder.indexOf(winnerId));
    const winLyric = mg.submissions[winnerId] || '';
    const getVoteCount = (pid: string) =>
      Object.values(mg.votes || {}).filter((t) => t === pid).length;
    const winVotes = getVoteCount(winnerId);
    const totalResultsMs = mg.resultsDurationMs || 10000;
    const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
    const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

    return (
      <motion.div
        key="carol-winner-reveal"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center p-4 overflow-hidden gap-3 rounded-3xl"
        style={{
          backgroundImage: 'url(/art/carol-mashup-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center bottom',
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[#07152c]/82 backdrop-blur-[3px]" />

        <div className="relative z-10 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-amber-950 px-5 py-1 text-xs font-black uppercase tracking-widest shadow-lg">
          <Trophy className="h-4 w-4" /> Chart-Topping Hit · Lyric {winIdx + 1} ({winVotes}{' '}
          {winVotes === 1 ? 'Vote' : 'Votes'})
        </div>

        {/* Winner Avatar & Name Reveal */}
        {winner && (
          <div className="relative z-10 flex items-center gap-3.5 rounded-3xl bg-[#112642]/95 border-2 border-amber-300 px-6 py-2.5 gold-glow shadow-2xl">
            <PlayerAvatar avatar={winner.avatar} size="lg" />
            <div className="text-left">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
                Songwriter Revealed · Player {winner.playerNumber}
              </div>
              <div className="font-display text-2xl lg:text-3xl font-extrabold text-white leading-tight">
                {winner.name} Wins!
              </div>
            </div>
          </div>
        )}

        {/* Spotlight Snow-Capped Wooden Lyric Signboard */}
        <div className="relative z-10 w-full max-w-xl rounded-3xl bg-gradient-to-b from-[#854f27] via-[#6b3c1b] to-[#4d2910] border-[3px] border-amber-300 p-3.5 pt-5 shadow-[0_22px_55px_rgba(0,0,0,0.82)] mt-2">
          <div className="pointer-events-none absolute -top-2.5 left-6 right-6 h-4 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow" />
          <img
            src="/art/carol-bow-topper.png"
            alt=""
            className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 h-12 w-auto object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]"
          />

          <div className="rounded-2xl bg-gradient-to-b from-[#faf2e4] via-[#f3e6d0] to-[#e7d6ba] border-2 border-[#cbb28c] px-6 py-4 text-center space-y-1.5 shadow-inner">
            <div className="text-xs font-extrabold text-[#8c5225]">{mg.prompt}</div>
            <div className="font-display text-2xl lg:text-3xl font-extrabold text-[#361e0d] leading-snug">
              &ldquo;{winLyric}&rdquo;
            </div>
          </div>
        </div>

        {/* Full Vote Standings Strip */}
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 max-w-3xl">
          {voteOrder.map((pid, idx) => {
            const p = state.players[pid];
            const votes = getVoteCount(pid);
            const isWin = pid === winnerId;
            return (
              <div
                key={pid}
                className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-extrabold ${
                  isWin
                    ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                    : 'bg-black/45 border-white/15 text-amber-100/85'
                }`}
              >
                {p && <PlayerAvatar avatar={p.avatar} size="xs" />}
                <span>
                  Lyric {idx + 1}: {p?.name || 'Player'}
                </span>
                <span className="rounded-full bg-black/45 px-2 py-0.5 text-[11px] text-emerald-300">
                  {votes} {votes === 1 ? 'vote' : 'votes'}
                </span>
              </div>
            );
          })}
        </div>

        {!state.practiceMode && (
          <div className="relative z-10 rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-72">
            <div className="text-[11px] font-extrabold text-amber-200">
              Continuing in {resultsSecsLeft}s…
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
    );
  }

  // ==================== STAGE C: WHILE PLAYERS ARE WRITING (AVATARS + 45s COUNTDOWN OVER PARTY CIRCLE!) ====================
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 overflow-hidden">
      {/* Top Wooden Snow-Capped Banner */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative shrink-0 rounded-2xl bg-gradient-to-b from-[#7b4822]/96 via-[#633818]/96 to-[#46260e]/96 border-2 border-[#c68b59] px-5 py-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.72)] backdrop-blur-md flex items-center gap-3.5 mt-1"
      >
        <div className="pointer-events-none absolute -top-1.5 left-5 right-5 h-2.5 rounded-full bg-gradient-to-b from-white to-[#cbd5e1]" />

        <img
          src="/art/icon-carol-mashup.jpg"
          alt="Christmas Carol Mashup"
          className="h-11 w-11 rounded-xl object-cover border border-amber-300/80 shadow"
        />
        <div className="text-left">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
            Christmas Carol Mashup
          </div>
          <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
            {introStage === 'ready'
              ? 'Songwriters: Tap START on Your Phones!'
              : introStage === 'countdown'
                ? `Jingle Bells Ready in ${countdownStep}…`
                : 'Songwriters Are Writing Secretly on Their Phones…'}
          </div>
        </div>

        {introStage === 'active' && (
          <div className="ml-2 inline-flex items-center gap-1.5 rounded-xl bg-[#2a170a] border border-amber-300/65 px-3.5 py-1.5 text-lg font-extrabold text-amber-200 tabular-nums">
            <Timer className="h-4 w-4 text-amber-300" />
            {secsLeft}s
          </div>
        )}
      </motion.div>

      {/* Center 3-2-1 Countdown */}
      <AnimatePresence>
        {introStage === 'countdown' && (
          <motion.div
            key={`tv-carol-cd-${countdownStep}`}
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

      {/* Songwriters Currently Writing (Avatars + Writing/Done Status) */}
      {(introStage === 'ready' || introStage === 'active') && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="my-auto flex flex-wrap items-center justify-center gap-4 max-w-3xl"
        >
          {mg.participantIds.map((pid) => {
            const p = state.players[pid];
            if (!p) return null;
            const isDone =
              introStage === 'ready'
                ? Boolean(mg.readyPlayerIds?.includes(pid))
                : Boolean(mg.finished[pid]);

            return (
              <div
                key={pid}
                className="min-w-[165px] rounded-3xl bg-gradient-to-b from-[#6b3c1b]/95 to-[#3d200b]/95 border-2 border-[#c68b59]/80 px-5 py-4 text-center shadow-[0_18px_40px_rgba(0,0,0,0.75)] backdrop-blur-md flex flex-col items-center gap-1.5"
              >
                <PlayerAvatar avatar={p.avatar} size="lg" />
                <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300">
                  Player {p.playerNumber}
                </div>
                <div className="font-display text-lg font-extrabold text-white truncate max-w-[135px]">
                  {p.name}
                </div>
                <div
                  className={`mt-1 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[11px] font-extrabold ${
                    isDone
                      ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-100'
                      : 'bg-amber-400/15 border border-amber-300/45 text-amber-200'
                  }`}
                >
                  {introStage === 'ready' ? (
                    isDone ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-300" /> Ready
                      </>
                    ) : (
                      'Tap Start…'
                    )
                  ) : isDone ? (
                    <>
                      <CheckCircle2 className="h-3 w-3 text-emerald-300" /> Done!
                    </>
                  ) : (
                    <>
                      <Music className="h-3 w-3 text-amber-300 animate-pulse" /> Writing…
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </motion.div>
      )}

      <div />
    </div>
  );
}
