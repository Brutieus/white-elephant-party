import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, CheckCircle2, Palette, Star, Timer, Trophy, Vote } from 'lucide-react';
import type { MiniGameState, RoomState } from '../../shared/types';
import { sfx } from '../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface DrawingHostOverlayProps {
  state: RoomState;
  myPlayerId?: string;
  onVote?: (targetParticipantId: string) => void;
}

/**
 * Generates a deterministic, playful multi-color holiday sketch SVG data URL for Bots
 * so anonymous "Drawing 1 / Drawing 2 / Drawing 3 / Drawing 4" cards look like real holiday art!
 */
export function makeBotHolidayDoodleSvg(seedNum: number): string {
  const variant = Math.abs(seedNum) % 4;
  const svg =
    variant === 0
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
          <rect width="320" height="240" fill="#ffffff"/>
          <path d="M20 205 Q160 188 300 208" stroke="#1d6fe8" stroke-width="5" fill="none" stroke-linecap="round"/>
          <polygon points="85,48 45,120 125,120" fill="none" stroke="#22a843" stroke-width="6" stroke-linejoin="round"/>
          <polygon points="85,95 35,178 135,178" fill="none" stroke="#22a843" stroke-width="6" stroke-linejoin="round"/>
          <rect x="74" y="178" width="22" height="24" fill="#1e2126"/>
          <circle cx="85" cy="40" r="9" fill="#facc15"/>
          <circle cx="72" cy="110" r="6" fill="#dc2626"/>
          <circle cx="98" cy="145" r="6" fill="#1d6fe8"/>
          <circle cx="70" cy="158" r="6" fill="#facc15"/>
          <circle cx="215" cy="166" r="32" fill="none" stroke="#1e2126" stroke-width="5"/>
          <circle cx="215" cy="112" r="23" fill="none" stroke="#1e2126" stroke-width="5"/>
          <line x1="194" y1="133" x2="236" y2="133" stroke="#dc2626" stroke-width="8" stroke-linecap="round"/>
          <circle cx="208" cy="107" r="3.5" fill="#1e2126"/>
          <circle cx="222" cy="107" r="3.5" fill="#1e2126"/>
          <polygon points="215,113 236,118 215,121" fill="#dc2626"/>
        </svg>`
      : variant === 1
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
            <rect width="320" height="240" fill="#ffffff"/>
            <path d="M30 195 L290 195" stroke="#1e2126" stroke-width="5" stroke-linecap="round"/>
            <rect x="115" y="105" width="90" height="90" fill="none" stroke="#dc2626" stroke-width="6"/>
            <line x1="115" y1="135" x2="205" y2="135" stroke="#dc2626" stroke-width="4"/>
            <line x1="115" y1="165" x2="205" y2="165" stroke="#dc2626" stroke-width="4"/>
            <circle cx="160" cy="78" r="24" fill="#dc2626"/>
            <rect x="135" y="96" width="50" height="12" rx="5" fill="#1e2126"/>
            <line x1="142" y1="62" x2="122" y2="36" stroke="#1e2126" stroke-width="5" stroke-linecap="round"/>
            <line x1="178" y1="62" x2="198" y2="36" stroke="#1e2126" stroke-width="5" stroke-linecap="round"/>
            <circle cx="58" cy="60" r="10" fill="#facc15"/>
            <circle cx="260" cy="68" r="7" fill="#1d6fe8"/>
          </svg>`
        : variant === 2
          ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
              <rect width="320" height="240" fill="#ffffff"/>
              <polygon points="160,42 88,112 232,112" fill="none" stroke="#dc2626" stroke-width="6" stroke-linejoin="round"/>
              <rect x="102" y="112" width="116" height="86" fill="none" stroke="#facc15" stroke-width="6"/>
              <rect x="145" y="148" width="30" height="50" fill="none" stroke="#22a843" stroke-width="5"/>
              <circle cx="62" cy="142" r="14" fill="none" stroke="#1e2126" stroke-width="5"/>
              <line x1="62" y1="156" x2="62" y2="188" stroke="#1e2126" stroke-width="5"/>
              <line x1="44" y1="168" x2="80" y2="164" stroke="#1e2126" stroke-width="5"/>
              <circle cx="262" cy="142" r="14" fill="none" stroke="#22a843" stroke-width="5"/>
              <line x1="262" y1="156" x2="262" y2="188" stroke="#22a843" stroke-width="5"/>
              <line x1="244" y1="165" x2="280" y2="168" stroke="#22a843" stroke-width="5"/>
            </svg>`
          : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
              <rect width="320" height="240" fill="#ffffff"/>
              <path d="M25 182 Q160 212 295 178" stroke="#1d6fe8" stroke-width="5" fill="none" stroke-linecap="round"/>
              <path d="M75 152 L195 152 L215 128" stroke="#dc2626" stroke-width="7" fill="none" stroke-linecap="round"/>
              <rect x="92" y="108" width="76" height="44" rx="8" fill="none" stroke="#dc2626" stroke-width="6"/>
              <rect x="104" y="84" width="26" height="24" fill="none" stroke="#22a843" stroke-width="5"/>
              <rect x="136" y="88" width="22" height="20" fill="none" stroke="#facc15" stroke-width="5"/>
              <circle cx="248" cy="128" r="14" fill="none" stroke="#1e2126" stroke-width="5"/>
              <circle cx="262" cy="124" r="4" fill="#dc2626"/>
              <line x1="205" y1="138" x2="235" y2="132" stroke="#facc15" stroke-width="4"/>
            </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getDrawingImageSrc(
  state: RoomState,
  mg: MiniGameState,
  pid: string,
  idx: number
): string | null {
  const sub = mg.submissions[pid];
  if (sub && sub.startsWith('data:image')) return sub;
  if (sub === 'BOT_DOODLE' || state.players[pid]?.isBot) {
    return makeBotHolidayDoodleSvg((mg.seed || 100) + idx * 17);
  }
  return null;
}

/**
 * Host TV Screen Overlay for "Christmas Draw It" (`drawing-challenge`):
 * 1. While Drawing (`playing`, 60s): Shows ONLY the avatars of who is drawing + countdown timer over the Party Circle!
 * 2. During Voting (`voting`): Large snow-capped Christmas Banner at top with the prompt word,
 *    and anonymous "Drawing 1", "Drawing 2", etc. cards below (NO usernames/avatars = zero bias!).
 *    In Arcade Mode (`onVote` provided), cards are also directly clickable on the screen!
 * 3. Winner Reveal (`results`): Transitions to spotlight the Winning Drawing alongside the Winner's Avatar, Name & Vote Tally!
 */
export function DrawingHostOverlay({ state, myPlayerId, onVote }: DrawingHostOverlayProps) {
  const mg = state.miniGame;
  const [secsLeft, setSecsLeft] = useState(60);
  const [resultsRemMs, setResultsRemMs] = useState(10000);

  const prevStepRef = useRef<number>(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);

  useEffect(() => {
    setSecsLeft(60);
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

  // Clock-skew-proof timer for Active Drawing (60s) and Party Mode Anonymous Voting (15s)!
  useEffect(() => {
    if (!mg) return;
    if (mg.stage === 'playing' && mg.introStage === 'active') {
      if (!goPlayedRef.current) {
        goPlayedRef.current = true;
        sfx.countdownGo();
      }
      const totalMs = mg.gameDurationMs || 60000;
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

  if (!mg || mg.gameId !== 'drawing-challenge') return null;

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

  // ==================== STAGE A: VOTING GALLERY (ANONYMOUS DRAWING 1, DRAWING 2...) ====================
  if (mg.stage === 'voting') {
    const gridCols =
      voteOrder.length === 3
        ? 'grid-cols-3 max-w-5xl'
        : voteOrder.length >= 4
          ? 'grid-cols-2 lg:grid-cols-4 max-w-6xl'
          : 'grid-cols-2 max-w-4xl';

    return (
      <motion.div
        key="drawing-voting-stage"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        className={`${canInteractiveVote ? 'pointer-events-auto' : 'pointer-events-none'} absolute inset-0 z-30 flex flex-col items-center justify-between p-4 bg-[#081713]/88 backdrop-blur-md overflow-hidden`}
      >
        {/* LARGE CHRISTMAS BANNER WITH PROMPT WORD & STATUS */}
        <div className="relative shrink-0 w-full max-w-3xl rounded-3xl bg-gradient-to-b from-[#bf342b] via-[#9e251e] to-[#781914] border-[3px] border-amber-200/85 px-7 py-3.5 text-center shadow-[0_16px_40px_rgba(0,0,0,0.7)] mt-1">
          {/* Fluffy Snow Caps & Santa Hat */}
          <div className="absolute -top-2.5 left-6 h-4 w-36 rounded-full bg-[#f1f5f9] border-b-2 border-[#cbd5e1] shadow" />
          <div className="absolute -top-2.5 right-6 h-4 w-28 rounded-full bg-[#f1f5f9] border-b-2 border-[#cbd5e1] shadow" />
          <img
            src="/art/avatars/santa.jpg"
            alt=""
            className="pointer-events-none absolute -top-5 right-32 h-10 w-10 rounded-full border-2 border-amber-300 object-cover drop-shadow"
          />

          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/30 border border-amber-200/40 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-200 shrink-0">
              <Vote className="h-3.5 w-3.5 text-emerald-300" />{' '}
              {canInteractiveVote ? 'Pick Favorite!' : 'Vote on Phones!'}
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-amber-200/90">
                The Prompt Was
              </div>
              <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-white drop-shadow truncate">
                &ldquo;{mg.prompt}&rdquo;
              </h2>
            </div>

            {isUntimedArcadeVote ? (
              <div className="inline-flex items-center gap-1.5 rounded-2xl bg-[#4a120e] border-2 border-amber-300 px-3.5 py-1.5 text-sm font-extrabold text-amber-200 tabular-nums shrink-0 shadow">
                {totalVotesCast}/{totalExpectedVoters} Voted
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-2xl bg-[#4a120e] border-2 border-amber-300 px-3.5 py-1.5 text-lg font-extrabold text-amber-200 tabular-nums shrink-0 shadow">
                <Timer className="h-4 w-4 text-amber-300" />
                {secsLeft}s
              </div>
            )}
          </div>
        </div>

        {/* ANONYMOUS DRAWINGS GRID (NO USERNAMES, NO AVATARS — ZERO BIAS!) */}
        <div className={`my-auto grid ${gridCols} gap-4 w-full items-stretch`}>
          {voteOrder.map((pid, idx) => {
            const imgSrc = getDrawingImageSrc(state, mg, pid, idx);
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
                className={`rounded-3xl bg-gradient-to-b from-[#6e401e] to-[#42230e] border-2 p-3 shadow-[0_18px_40px_rgba(0,0,0,0.65)] flex flex-col gap-2 transition ${
                  isMyPick
                    ? 'border-emerald-400 ring-2 ring-emerald-300/70'
                    : clickable
                      ? 'border-amber-300/70 cursor-pointer hover:scale-[1.02] hover:border-emerald-300'
                      : 'border-amber-300/65'
                }`}
              >
                <div className="rounded-xl bg-[#9e251e] border border-amber-200/50 py-1 px-3 flex items-center justify-between gap-2">
                  <span className="font-display text-lg font-extrabold tracking-wide text-white">
                    Drawing {idx + 1}
                  </span>
                  {canInteractiveVote && isMine && (
                    <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-200">
                      Yours
                    </span>
                  )}
                  {canInteractiveVote && isMyPick && (
                    <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-950">
                      Picked
                    </span>
                  )}
                </div>

                <div
                  className="rounded-2xl p-1.5 flex-1 flex items-center justify-center"
                  style={{
                    background:
                      'repeating-linear-gradient(45deg, #d63029 0px, #d63029 10px, #f8fafc 10px, #f8fafc 20px)',
                  }}
                >
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={`Drawing ${idx + 1}`}
                      className="w-full h-40 lg:h-48 object-contain rounded-xl bg-white shadow-inner"
                    />
                  ) : (
                    <div className="w-full h-40 lg:h-48 rounded-xl bg-white text-slate-400 flex flex-col items-center justify-center font-bold text-sm">
                      Blank Canvas
                    </div>
                  )}
                </div>

                {canInteractiveVote && !myVote && (
                  <button
                    type="button"
                    disabled={isMine}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isMine && onVote) onVote(pid);
                    }}
                    className="w-full rounded-xl py-1.5 text-xs font-extrabold uppercase tracking-wider bg-gradient-to-b from-[#43a854] to-[#1e632a] border border-emerald-200/60 text-white shadow disabled:opacity-40 inline-flex items-center justify-center gap-1"
                  >
                    {isMine ? (
                      'Your Drawing'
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

        <div className="shrink-0 text-xs font-extrabold uppercase tracking-widest text-amber-200/85">
          {totalVotesCast} {totalVotesCast === 1 ? 'Vote' : 'Votes'} Cast · Author Names Hidden Until Everyone Votes!
        </div>
      </motion.div>
    );
  }

  // ==================== STAGE B: WINNER DRAWING & MOST VOTES REVEAL (`results`) ====================
  if (mg.stage === 'results') {
    const winnerId = mg.winnerId || voteOrder[0];
    const winner = state.players[winnerId];
    const winIdx = Math.max(0, voteOrder.indexOf(winnerId));
    const winImgSrc = getDrawingImageSrc(state, mg, winnerId, winIdx);
    const getVoteCount = (pid: string) =>
      Object.values(mg.votes || {}).filter((t) => t === pid).length;
    const winVotes = getVoteCount(winnerId);
    const totalResultsMs = mg.resultsDurationMs || 10000;
    const resultsSecsLeft = Math.ceil(resultsRemMs / 1000);
    const resultsPct = Math.max(0, Math.min(100, (resultsRemMs / totalResultsMs) * 100));

    return (
      <motion.div
        key="drawing-winner-reveal"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center p-4 bg-[#071612]/90 backdrop-blur-md overflow-hidden gap-2.5"
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-amber-950 px-5 py-1 text-xs font-black uppercase tracking-widest shadow-lg">
          <Trophy className="h-4 w-4" /> Most Votes · Drawing {winIdx + 1} ({winVotes}{' '}
          {winVotes === 1 ? 'Vote' : 'Votes'})
        </div>

        {/* Winner Avatar & Name Reveal */}
        {winner && (
          <div className="flex items-center gap-3.5 rounded-3xl bg-[#132c22]/95 border-2 border-amber-300 px-6 py-2 gold-glow shadow-2xl">
            <PlayerAvatar avatar={winner.avatar} size="lg" />
            <div className="text-left">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
                Artist Revealed · Player {winner.playerNumber}
              </div>
              <div className="font-display text-2xl lg:text-3xl font-extrabold text-white leading-tight">
                {winner.name} Wins!
              </div>
              <div className="text-xs font-bold text-emerald-300">
                Prompt: &ldquo;{mg.prompt}&rdquo;
              </div>
            </div>
          </div>
        )}

        {/* Spotlight Framed Winning Drawing */}
        <div
          className="rounded-3xl p-2 shadow-[0_22px_55px_rgba(0,0,0,0.75)] max-w-md w-full"
          style={{
            background:
              'repeating-linear-gradient(45deg, #d63029 0px, #d63029 14px, #f8fafc 14px, #f8fafc 28px)',
          }}
        >
          {winImgSrc ? (
            <img
              src={winImgSrc}
              alt="Winning Holiday Drawing"
              className="w-full h-44 lg:h-52 object-contain rounded-2xl bg-white shadow-inner"
            />
          ) : (
            <div className="w-full h-44 rounded-2xl bg-white text-slate-500 flex items-center justify-center font-bold">
              Winning Entry
            </div>
          )}
        </div>

        {/* Full Vote Standings Strip */}
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-3xl">
          {voteOrder.map((pid, idx) => {
            const p = state.players[pid];
            const votes = getVoteCount(pid);
            const isWin = pid === winnerId;
            return (
              <div
                key={pid}
                className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-extrabold ${
                  isWin
                    ? 'bg-amber-400/20 border-amber-300 text-amber-100'
                    : 'bg-white/5 border-white/15 text-amber-100/80'
                }`}
              >
                {p && <PlayerAvatar avatar={p.avatar} size="xs" />}
                <span>
                  Drawing {idx + 1}: {p?.name || 'Artist'}
                </span>
                <span className="rounded-full bg-black/35 px-2 py-0.5 text-[11px] text-emerald-300">
                  {votes} {votes === 1 ? 'vote' : 'votes'}
                </span>
              </div>
            );
          })}
        </div>

        {!state.practiceMode && (
          <div className="rounded-2xl bg-[#121927]/92 border border-amber-300/45 px-4 py-1.5 text-center shadow-xl w-72">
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

  // ==================== STAGE C: WHILE PLAYERS ARE DRAWING (AVATARS + 60s COUNTDOWN OVER PARTY CIRCLE!) ====================
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between p-3 overflow-hidden">
      {/* Top Banner: Countdown & Title Only */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        className="shrink-0 rounded-2xl bg-[#1b3d26]/95 border-2 border-amber-300/75 px-5 py-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.68)] backdrop-blur-md flex items-center gap-3.5"
      >
        <img
          src="/art/icon-drawing-challenge.jpg"
          alt="Christmas Draw It"
          className="h-11 w-11 rounded-xl object-cover border border-amber-300/80 shadow"
        />
        <div className="text-left">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
            Christmas Draw It
          </div>
          <div className="font-display text-lg lg:text-xl font-extrabold text-white leading-tight">
            {introStage === 'ready'
              ? 'Artists: Tap START on Your Phones!'
              : introStage === 'countdown'
                ? `Brushes Ready in ${countdownStep}…`
                : 'Artists Are Sketching Secretly on Their Phones…'}
          </div>
        </div>

        {introStage === 'active' && (
          <div className="ml-2 inline-flex items-center gap-1.5 rounded-xl bg-red-900/75 border border-amber-300/65 px-3.5 py-1.5 text-lg font-extrabold text-amber-200 tabular-nums">
            <Timer className="h-4 w-4 text-amber-300" />
            {secsLeft}s
          </div>
        )}
      </motion.div>

      {/* Center 3-2-1 Countdown */}
      <AnimatePresence>
        {introStage === 'countdown' && (
          <motion.div
            key={`tv-draw-cd-${countdownStep}`}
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

      {/* Artists Currently Drawing (Avatars + Sketching/Done Status) */}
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
                className="min-w-[165px] rounded-3xl bg-[#142e1f]/94 border-2 border-amber-300/55 px-5 py-4 text-center shadow-[0_18px_40px_rgba(0,0,0,0.72)] backdrop-blur-md flex flex-col items-center gap-1.5"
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
                      : 'bg-amber-400/15 border border-amber-300/40 text-amber-200'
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
                      <Palette className="h-3 w-3 text-amber-300 animate-pulse" /> Drawing…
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
