import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Star, Trash2, Trophy } from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';
import { getDrawingImageSrc } from '../../components/DrawingHostOverlay';
import { PlayerAvatar } from '../../components/PlayerAvatar';

interface Props {
  state: RoomState;
  mg: MiniGameState | null; // null during 7s 'game-announce' Bonus Card window!
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

// Exact 6 colors in exact order from the reference image: White, Black, Blue, Red, Yellow, Green!
const PALETTE = [
  { id: 'white', hex: '#ffffff', label: 'White' },
  { id: 'black', hex: '#1e2126', label: 'Black' },
  { id: 'blue', hex: '#1d6fe8', label: 'Blue' },
  { id: 'red', hex: '#dc2626', label: 'Red' },
  { id: 'yellow', hex: '#facc15', label: 'Yellow' },
  { id: 'green', hex: '#22a843', label: 'Green' },
] as const;

const DRAW_IT_RULES = [
  {
    icon: '🎨',
    title: '60 Seconds & 6 Holiday Colors',
    desc: 'Sketch the secret Christmas action scene on the candy-cane whiteboard using the 6 colors (or Trash to clear)!',
  },
  {
    icon: '🕵️',
    title: 'Anonymous Bias-Free Voting',
    desc: 'All drawings appear as Drawing 1, Drawing 2, etc. with NO names — pick your favorite besides yours!',
  },
  {
    icon: '🏆',
    title: 'Most Votes Wins',
    desc: 'Once everyone votes, the winning masterpiece & artist with the most votes are revealed!',
  },
];

export function DrawingChallenge({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const submittedRef = useRef(false);
  const sendRef = useRef(send);
  sendRef.current = send;

  // Start on Black so the first stroke shows up immediately on the white board!
  const [color, setColor] = useState<string>(PALETTE[1].hex);
  const [submitted, setSubmitted] = useState(false);
  const [secsLeft, setSecsLeft] = useState(60);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';

  const fillWhiteboard = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
  }, []);

  // Reset canvas & state whenever a new match starts
  useEffect(() => {
    submittedRef.current = false;
    setSubmitted(false);
    setColor(PALETTE[1].hex);
    setSecsLeft(60);
    fillWhiteboard();
  }, [mg?.seed, fillWhiteboard]);

  const submitDrawing = useCallback((isAuto = false) => {
    if (submittedRef.current) return;
    const c = canvasRef.current;
    if (!c) return;
    submittedRef.current = true;
    setSubmitted(true);
    if (!isAuto) sfx.jingleChime();
    const dataUrl = c.toDataURL('image/jpeg', 0.72);
    sendRef.current({ type: 'mg-submit', value: dataUrl });
  }, []);

  // Clock-skew-proof 60s countdown + automatic final-second submission so nobody's art is lost!
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
    const totalMs = mg?.gameDurationMs || 60000;
    const startedPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setSecsLeft(Math.ceil(rem / 1000));
      if (rem <= 900 && !submittedRef.current) {
        submitDrawing(true);
      }
    }, 150);
    return () => clearInterval(id);
  }, [isPlayingActive, mg?.gameDurationMs, submitDrawing]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * e.currentTarget.width,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * e.currentTarget.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (submitted || !isPlayingActive) return;
    e.preventDefault();
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    try {
      c.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPtRef.current = pt;

    const brushSize = color === '#ffffff' ? 16 : 6.5;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || submitted || !isPlayingActive) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !lastPtRef.current) return;
    const pt = getCanvasPoint(e);

    ctx.strokeStyle = color;
    ctx.lineWidth = color === '#ffffff' ? 16 : 6.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const onPointerUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleClear = () => {
    if (submitted) return;
    sfx.pop();
    fillWhiteboard();
  };

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between bg-gradient-to-b from-[#1e4629] via-[#173820] to-[#4a2b14] p-3 ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none flex flex-col justify-between bg-gradient-to-b from-[#1e4629] via-[#173820] to-[#4a2b14] px-3.5 py-3 ${saboteurClass}`;

  return (
    <div className={containerClass}>
      {/* TOP FESTIVE TIMER PILL */}
      <div className="shrink-0 flex items-center justify-between px-1 mb-1.5">
        <span className="rounded-full bg-[#2b5b37] border border-amber-200/40 px-3 py-0.5 text-[11px] font-extrabold text-amber-100 shadow">
          🎨 Christmas Draw It
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-3 py-0.5 text-xs font-extrabold tabular-nums shadow ${
            secsLeft <= 10
              ? 'bg-rose-700 border-amber-200 text-white animate-pulse'
              : 'bg-[#2b5b37] border-amber-200/40 text-amber-100'
          }`}
        >
          <Clock className="h-3.5 w-3.5 text-amber-200" />
          {secsLeft}s
        </span>
      </div>

      {/* SNOW-CAPPED CRIMSON WOOD PROMPT BANNER WITH SANTA HAT (Matching Reference!) */}
      <div className="relative shrink-0 rounded-2xl bg-gradient-to-b from-[#b8322a] via-[#9e2620] to-[#7d1b16] border-[2.5px] border-[#f2e8dc]/75 px-4 py-2.5 text-center shadow-[0_8px_20px_rgba(0,0,0,0.5)] mb-2">
        {/* Fluffy Snow Drift on Top Left & Top Right */}
        <div className="pointer-events-none absolute -top-2 left-3 h-3.5 w-24 rounded-full bg-[#f1f5f9] border-b-2 border-[#cbd5e1] shadow-sm" />
        <div className="pointer-events-none absolute -top-2 right-3 h-3.5 w-16 rounded-full bg-[#f1f5f9] border-b-2 border-[#cbd5e1] shadow-sm" />
        {/* Cute Santa Hat Accent */}
        <span className="pointer-events-none absolute -top-3.5 right-14 text-2xl drop-shadow">🎅</span>

        <div className="text-[11px] font-bold tracking-wide text-amber-100/90 leading-tight">
          Draw:
        </div>
        <div className="font-display text-base sm:text-lg font-extrabold text-white leading-snug drop-shadow mt-0.5">
          {mg?.prompt || 'Secret Holiday Scene…'}
        </div>
      </div>

      {/* CANDY-CANE STRIPED FRAME + WHITEBOARD CANVAS (Matching Reference!) */}
      <div className="flex-1 min-h-0 flex flex-col justify-center my-1">
        {submitted ? (
          <div className="h-full rounded-3xl bg-[#112918]/90 border-4 border-emerald-400/70 p-6 flex flex-col items-center justify-center text-center space-y-3 shadow-2xl">
            <CheckCircle2 className="h-14 w-14 text-emerald-300" />
            <div className="font-display text-2xl font-extrabold text-white">
              Masterpiece Sent!
            </div>
            <p className="text-xs text-amber-100/85 max-w-xs">
              {state.practiceMode
                ? 'Waiting for the other artists to finish — then all drawings will pop up right here so everyone can pick their favorite!'
                : 'Waiting for the other artists to finish — get ready for the anonymous 15-second room vote on the TV!'}
            </p>
          </div>
        ) : (
          <div
            className="relative w-full h-full max-h-[460px] rounded-3xl p-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.55)] flex flex-col"
            style={{
              background:
                'repeating-linear-gradient(45deg, #d63029 0px, #d63029 14px, #f8fafc 14px, #f8fafc 28px)',
            }}
          >
            {/* Fluffy Snow Corners */}
            <div className="pointer-events-none absolute -top-1 -left-1 h-6 w-8 rounded-br-2xl rounded-tl-2xl bg-[#f1f5f9] shadow" />
            <div className="pointer-events-none absolute -top-1 -right-1 h-6 w-8 rounded-bl-2xl rounded-tr-2xl bg-[#f1f5f9] shadow" />
            <div className="pointer-events-none absolute -bottom-1 -left-1 h-5 w-8 rounded-tr-2xl rounded-bl-2xl bg-[#f1f5f9] shadow" />
            <div className="pointer-events-none absolute -bottom-1 -right-1 h-5 w-8 rounded-tl-2xl rounded-br-2xl bg-[#f1f5f9] shadow" />

            <canvas
              ref={canvasRef}
              width={640}
              height={500}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="w-full h-full rounded-2xl bg-white shadow-inner touch-none cursor-crosshair"
            />
          </div>
        )}
      </div>

      {/* RUSTIC WOODEN PALETTE DECK: 6 EXACT COLORS + TRASH CAN + GREEN DONE BUTTON */}
      {!submitted && (
        <div className="shrink-0 rounded-3xl bg-gradient-to-b from-[#6e401e] via-[#593216] to-[#42230e] border-2 border-[#945c33] px-3 py-2.5 shadow-[0_10px_25px_rgba(0,0,0,0.6)] space-y-2.5 mt-1.5">
          {/* 6 Colors: White, Black, Blue, Red, Yellow, Green */}
          <div className="flex items-center justify-around gap-1.5">
            {PALETTE.map((swatch) => {
              const active = color === swatch.hex;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  aria-label={swatch.label}
                  onClick={() => {
                    sfx.pop();
                    setColor(swatch.hex);
                  }}
                  className={`h-11 w-11 rounded-full p-1 transition-transform ${
                    active
                      ? 'bg-gradient-to-b from-amber-200 to-amber-500 scale-112 shadow-[0_0_14px_rgba(251,191,36,0.8)]'
                      : 'bg-gradient-to-b from-[#9c6635] to-[#5c3616] shadow-md active:scale-95'
                  }`}
                >
                  <span
                    className="block h-full w-full rounded-full border border-black/25 shadow-inner"
                    style={{ backgroundColor: swatch.hex }}
                  />
                </button>
              );
            })}
          </div>

          {/* Bottom Action Row: Red Trash Button + Wide Green Done Button */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClear}
              title="Clear Whiteboard"
              aria-label="Clear Whiteboard"
              className="h-12 w-14 shrink-0 rounded-2xl bg-gradient-to-b from-[#dc3830] to-[#991b1b] border-2 border-[#f87171]/60 shadow-[0_4px_0_#5c0f0f] active:translate-y-0.5 flex items-center justify-center text-white"
            >
              <Trash2 className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => submitDrawing(false)}
              className="flex-1 h-12 rounded-2xl bg-gradient-to-b from-[#43a854] via-[#2f8c3f] to-[#1e632a] border-2 border-[#86efac]/60 shadow-[0_4px_0_#123d1a] active:translate-y-0.5 font-display text-xl font-extrabold text-white tracking-wide"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* UNIFIED IMMEDIATE START SCREEN (7s Greyed-Out Bonus Card Lock -> Ready -> 3-2-1!) */}
      <MiniGameStartModal
        state={state}
        myPlayerId={myPlayerId}
        gameId="drawing-challenge"
        send={send}
        customRules={DRAW_IT_RULES}
      />
    </div>
  );
}

/**
 * Arcade Version Phone & Controller Gallery for "Christmas Draw It":
 * - During `voting`: Displays ALL drawings anonymously ("Drawing 1", "Drawing 2", etc.) right on every player's
 *   phone or screen so everyone can pick their favorite besides theirs!
 * - During `results`: Once everyone has voted, reveals who got the most votes alongside their avatar, name,
 *   winning drawing, and full vote counts!
 */
export function DrawingArcadeVoteAndResults({
  state,
  mg,
  myPlayerId,
  send,
  embedded = false,
}: {
  state: RoomState;
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  embedded?: boolean;
}) {
  const voteOrder = mg.votingOrder || mg.participantIds;
  const myVote = mg.votes[myPlayerId];
  const totalVotesCast = Object.keys(mg.votes || {}).length;
  const totalExpectedVoters = state.seatOrder.filter(
    (id) => state.players[id] && (state.players[id].isBot || state.players[id].connected)
  ).length;

  const shellClass = embedded
    ? 'relative w-full h-full rounded-3xl overflow-y-auto select-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between bg-gradient-to-b from-[#1e4629] via-[#173820] to-[#4a2b14] p-3 gap-2.5'
    : 'min-h-[82dvh] w-full rounded-3xl overflow-y-auto select-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between bg-gradient-to-b from-[#1e4629] via-[#173820] to-[#4a2b14] p-4 gap-3';

  if (mg.stage === 'voting') {
    return (
      <div className={shellClass}>
        {/* Snow-Capped Crimson Prompt Banner */}
        <div className="relative shrink-0 rounded-2xl bg-gradient-to-b from-[#b8322a] via-[#9e2620] to-[#7d1b16] border-[2.5px] border-[#f2e8dc]/75 px-3.5 py-2.5 text-center shadow-[0_8px_20px_rgba(0,0,0,0.5)] mt-1">
          <div className="pointer-events-none absolute -top-2 left-3 h-3 w-20 rounded-full bg-[#f1f5f9] border-b-2 border-[#cbd5e1]" />
          <div className="pointer-events-none absolute -top-2 right-3 h-3 w-14 rounded-full bg-[#f1f5f9] border-b-2 border-[#cbd5e1]" />
          <span className="pointer-events-none absolute -top-3.5 right-12 text-xl drop-shadow">🎅</span>

          <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-200">
            Pick Your Favorite (Besides Yours!)
          </div>
          <div className="font-display text-base sm:text-lg font-extrabold text-white leading-snug mt-0.5">
            &ldquo;{mg.prompt}&rdquo;
          </div>
        </div>

        {/* All Anonymous Drawings Displayed Directly on Phone / Screen */}
        <div className={`grid ${voteOrder.length >= 3 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'} gap-2.5 my-auto`}>
          {voteOrder.map((pid, idx) => {
            const imgSrc = getDrawingImageSrc(state, mg, pid, idx);
            const isMine = pid === myPlayerId && voteOrder.length > 1;
            const isPicked = myVote === pid;
            const canTap = !myVote && !isMine;

            return (
              <div
                key={pid}
                onClick={() => {
                  if (!canTap) return;
                  sfx.pop();
                  send({ type: 'mg-vote', targetParticipantId: pid });
                }}
                className={`rounded-2xl bg-gradient-to-b from-[#6e401e] to-[#42230e] border-2 p-2 shadow-lg flex flex-col gap-1.5 transition ${
                  isPicked
                    ? 'border-emerald-400 ring-2 ring-emerald-300/70'
                    : canTap
                      ? 'border-amber-300/70 cursor-pointer active:scale-98 hover:border-emerald-300'
                      : 'border-amber-300/40 opacity-90'
                }`}
              >
                <div className="rounded-lg bg-[#9e251e] border border-amber-200/40 px-2.5 py-0.5 flex items-center justify-between gap-1">
                  <span className="font-display text-sm font-extrabold text-white">
                    Drawing {idx + 1}
                  </span>
                  {isMine && (
                    <span className="rounded-full bg-black/35 px-2 py-0.5 text-[9px] font-extrabold uppercase text-amber-200">
                      Your Drawing
                    </span>
                  )}
                  {isPicked && (
                    <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[9px] font-extrabold uppercase text-emerald-950">
                      ✓ Favorite
                    </span>
                  )}
                </div>

                <div
                  className="rounded-xl p-1 flex items-center justify-center"
                  style={{
                    background:
                      'repeating-linear-gradient(45deg, #d63029 0px, #d63029 8px, #f8fafc 8px, #f8fafc 16px)',
                  }}
                >
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={`Drawing ${idx + 1}`}
                      className={`${voteOrder.length >= 3 ? 'h-28 sm:h-32' : 'h-36'} w-full object-contain rounded-lg bg-white`}
                    />
                  ) : (
                    <div className="h-28 w-full rounded-lg bg-white text-slate-400 flex items-center justify-center text-xs font-bold">
                      Blank Canvas
                    </div>
                  )}
                </div>

                {!myVote ? (
                  <button
                    type="button"
                    disabled={isMine}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isMine) return;
                      sfx.pop();
                      send({ type: 'mg-vote', targetParticipantId: pid });
                    }}
                    className="w-full rounded-xl py-1.5 text-[11px] font-extrabold uppercase tracking-wider bg-gradient-to-b from-[#43a854] to-[#1e632a] border border-emerald-200/60 text-white shadow disabled:opacity-40 inline-flex items-center justify-center gap-1"
                  >
                    {isMine ? (
                      'Cannot Pick Yours'
                    ) : (
                      <>
                        <Star className="h-3 w-3 fill-amber-300 text-amber-300" /> Pick Favorite
                      </>
                    )}
                  </button>
                ) : (
                  <div className="text-center text-[10px] font-extrabold text-amber-100/80 py-0.5">
                    {isPicked ? '⭐ Your Vote!' : isMine ? 'Your Entry' : `Drawing ${idx + 1}`}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="shrink-0 rounded-xl bg-black/30 border border-amber-200/30 px-3 py-1.5 text-center text-[11px] font-extrabold text-amber-100">
          {myVote
            ? `Vote locked in! Waiting for everyone to pick… (${totalVotesCast}/${totalExpectedVoters})`
            : `Tap your favorite drawing above! (${totalVotesCast}/${totalExpectedVoters} voted)`}
        </div>
      </div>
    );
  }

  // ==================== RESULTS STAGE: SHOW WHO GOT THE MOST VOTES! ====================
  const getVoteCount = (pid: string) =>
    Object.values(mg.votes || {}).filter((t) => t === pid).length;
  const winnerId = mg.winnerId || voteOrder[0];
  const winner = state.players[winnerId];
  const winIdx = Math.max(0, voteOrder.indexOf(winnerId));
  const winImgSrc = getDrawingImageSrc(state, mg, winnerId, winIdx);
  const winVotes = getVoteCount(winnerId);

  const rankedEntries = voteOrder
    .map((pid, idx) => ({
      pid,
      idx,
      player: state.players[pid],
      votes: getVoteCount(pid),
      imgSrc: getDrawingImageSrc(state, mg, pid, idx),
    }))
    .sort((a, b) => b.votes - a.votes);

  return (
    <div className={shellClass}>
      {/* Most Votes Winner Header */}
      <div className="shrink-0 text-center space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-amber-950 px-3.5 py-0.5 text-[10px] font-black uppercase tracking-widest shadow">
          <Trophy className="h-3.5 w-3.5" /> Most Votes Winner · {winVotes}{' '}
          {winVotes === 1 ? 'Vote' : 'Votes'}
        </div>

        {winner && (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-[#112918]/95 border-2 border-amber-300 px-3.5 py-2 shadow-xl">
            <PlayerAvatar avatar={winner.avatar} size="md" />
            <div className="text-left min-w-0">
              <div className="font-display text-lg font-extrabold text-white truncate leading-tight">
                {winner.name} Wins!
              </div>
              <div className="text-[11px] font-bold text-emerald-300 truncate">
                Drawing {winIdx + 1} · &ldquo;{mg.prompt}&rdquo;
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Winning Masterpiece Spotlight */}
      <div
        className="rounded-2xl p-1.5 shadow-xl my-auto"
        style={{
          background:
            'repeating-linear-gradient(45deg, #d63029 0px, #d63029 10px, #f8fafc 10px, #f8fafc 20px)',
        }}
      >
        {winImgSrc ? (
          <img
            src={winImgSrc}
            alt="Winning Drawing"
            className="w-full h-36 sm:h-40 object-contain rounded-xl bg-white"
          />
        ) : (
          <div className="w-full h-36 rounded-xl bg-white text-slate-400 flex items-center justify-center text-xs font-bold">
            Winning Drawing
          </div>
        )}
      </div>

      {/* Vote Standings for All Drawings */}
      <div className="shrink-0 space-y-1.5">
        <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-200 text-center">
          Final Vote Count
        </div>
        <div className="space-y-1">
          {rankedEntries.map((entry) => {
            const isWin = entry.pid === winnerId;
            return (
              <div
                key={entry.pid}
                className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold ${
                  isWin
                    ? 'bg-amber-400/20 border-amber-300 text-white'
                    : 'bg-black/25 border-white/15 text-amber-100/85'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {entry.imgSrc && (
                    <img
                      src={entry.imgSrc}
                      alt={`Drawing ${entry.idx + 1}`}
                      className="h-7 w-9 rounded object-contain bg-white border border-amber-200/50 shrink-0"
                    />
                  )}
                  {entry.player && <PlayerAvatar avatar={entry.player.avatar} size="xs" />}
                  <span className="truncate">
                    {entry.player?.name || 'Artist'}{' '}
                    <span className="text-[10px] text-amber-200/75">(Drawing {entry.idx + 1})</span>
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-500/25 border border-emerald-300/40 px-2.5 py-0.5 text-[11px] text-emerald-200">
                  {entry.votes} {entry.votes === 1 ? 'Vote' : 'Votes'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
