import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Music, Send, Star, Trophy } from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { PlayerAvatar } from '../../components/PlayerAvatar';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';

interface Props {
  state: RoomState;
  mg: MiniGameState | null; // null during 7s 'game-announce' Bonus Card window!
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

const CAROL_RULES = [
  {
    icon: '',
    iconSrc: '/art/carol-bow-topper.png',
    title: 'Finish the Christmas Lyric',
    desc: 'Read the classic holiday carol on the wooden signboard and type your funniest creative ending — short or long!',
  },
  {
    icon: '',
    iconSrc: '/art/icon-carol-mashup.jpg',
    title: 'Anonymous Room Vote',
    desc: 'All lyrics appear anonymously as Lyric 1, Lyric 2, etc. so everyone votes purely on the funniest line!',
  },
  {
    icon: '',
    iconSrc: '/art/toss-gift-gold.png',
    title: 'Most Votes Wins',
    desc: 'Once voting wraps up, the winning songwriter is revealed to claim the gift reward!',
  },
];

export function CarolMashup({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const [text, setText] = useState('');
  const [secsLeft, setSecsLeft] = useState(45);
  const [submittedLocal, setSubmittedLocal] = useState(false);

  const textRef = useRef(text);
  textRef.current = text;
  const submittedRef = useRef(false);
  const sendRef = useRef(send);
  sendRef.current = send;

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const submitted = submittedLocal || Boolean(mg?.finished[myPlayerId]);

  useEffect(() => {
    setText('');
    setSubmittedLocal(false);
    submittedRef.current = false;
    setSecsLeft(45);
  }, [mg?.seed]);

  const submitLyric = (isAutoTimeout = false) => {
    if (submittedRef.current) return;
    const trimmed = textRef.current.trim();
    if (!trimmed && !isAutoTimeout) return;
    submittedRef.current = true;
    setSubmittedLocal(true);
    if (!isAutoTimeout) sfx.jingleChime();
    sendRef.current({
      type: 'mg-submit',
      value: trimmed || 'la la la… I forgot the words!',
    });
  };

  // Clock-skew-proof 45s countdown + auto-submit any typed draft right before 0s!
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
    const totalMs = mg?.gameDurationMs || 45000;
    const startedPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));

    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setSecsLeft(Math.ceil(rem / 1000));
      if (rem <= 350 && !submittedRef.current) {
        submitLyric(true);
      }
    }, 120);
    return () => clearInterval(id);
  }, [isPlayingActive, mg?.gameDurationMs]);

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between p-3 ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none flex flex-col justify-between p-3.5 ${saboteurClass}`;

  return (
    <div
      className={containerClass}
      style={{
        backgroundImage: 'url(/art/carol-mashup-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center bottom',
      }}
    >
      {/* Subtle Top Sky Tint so the Wooden Lyric Signboard & Timer Pop Cleanly */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07152e]/65 via-[#07152e]/20 to-transparent" />

      {/* TOP WOODEN / SLATE HUD PILLS (Matching Reference!) */}
      <div className="relative z-20 shrink-0 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#7b4822] to-[#4e2a10] border-2 border-[#c68b59]/75 px-3 py-1 text-xs font-extrabold text-[#fdf3e3] shadow-lg">
          <Music className="h-3.5 w-3.5 text-amber-300" />
          Christmas Carol Mashup
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-2xl border-2 px-3 py-1 text-xs font-extrabold tabular-nums shadow-lg ${
            secsLeft <= 8
              ? 'bg-rose-800 border-amber-200 text-white animate-pulse'
              : 'bg-[#2a2320]/90 border-[#9c7b5c]/65 text-amber-100'
          }`}
        >
          <Clock className="h-3.5 w-3.5 text-amber-300" />
          {secsLeft}s
        </span>
      </div>

      {/* UPPER-MIDDLE SNOW-CAPPED WOODEN LYRIC BOARD + OPEN-ENDED INPUT (Leaves Lower Snowman Visible!) */}
      <div className="relative z-20 my-auto flex flex-col gap-3 w-full max-w-md mx-auto pb-[16%]">
        {/* 3D Snow-Capped Wooden Lyric Signboard w/ Red Bow & Holly Topper */}
        <div className="relative rounded-3xl bg-gradient-to-b from-[#854f27] via-[#6b3c1b] to-[#4d2910] border-[3px] border-[#b07648] p-3 pt-5 shadow-[0_16px_36px_rgba(0,0,0,0.72)] mt-4">
          {/* Fluffy White Snow Caps Along Top Rim */}
          <div className="pointer-events-none absolute -top-2.5 left-3 right-3 h-5 rounded-full bg-gradient-to-b from-white via-[#f1f5f9] to-[#cbd5e1] shadow-md" />
          <div className="pointer-events-none absolute -top-1.5 left-6 h-5 w-16 rounded-full bg-white" />
          <div className="pointer-events-none absolute -top-1.5 right-6 h-5 w-16 rounded-full bg-white" />

          {/* 3D Red Ribbon Bow + Holly + Gold Notes Ornament */}
          <img
            src="/art/carol-bow-topper.png"
            alt=""
            className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 h-13 w-auto object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)]"
          />

          {/* Warm Cream Parchment Lyric Card */}
          <div className="rounded-2xl bg-gradient-to-b from-[#faf2e4] via-[#f3e6d0] to-[#e7d6ba] border-2 border-[#cbb28c] px-4 py-4 text-center shadow-inner">
            <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#8c5225] mb-1">
              Complete the Lyric
            </div>
            <div className="font-display text-lg sm:text-xl font-extrabold text-[#361e0d] leading-snug">
              {mg?.prompt || '“Jingle bells, jingle bells, jingle all the ___”'}
            </div>
          </div>
        </div>

        {/* Open-Ended Lyric Input Card or Submitted Confirmation */}
        {submitted ? (
          <div className="rounded-3xl bg-gradient-to-b from-[#17422a]/95 to-[#0d2919]/95 border-[3px] border-emerald-300/80 p-5 text-center space-y-2 shadow-[0_16px_36px_rgba(0,0,0,0.75)] backdrop-blur-xs">
            <CheckCircle2 className="h-11 w-11 text-emerald-300 mx-auto" />
            <div className="font-display text-xl font-extrabold text-white">
              Lyric Locked In!
            </div>
            <p className="text-xs font-semibold text-amber-100/90">
              {state.practiceMode
                ? 'Waiting for the other songwriters — then all lyrics will pop up right here so everyone can vote for their favorite!'
                : 'Waiting for the other songwriters — get ready for the anonymous 15-second vote on the TV!'}
            </p>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitLyric(false);
            }}
            className="space-y-2.5"
          >
            <div className="rounded-2xl bg-gradient-to-b from-[#faf2e4] to-[#eadac0] border-[3px] border-[#7b4822] p-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.65)]">
              <textarea
                rows={3}
                maxLength={140}
                required
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (text.trim()) submitLyric(false);
                  }
                }}
                placeholder="Type your funniest lyric ending here…"
                className="w-full resize-none rounded-xl bg-white/80 px-3.5 py-2.5 text-base font-extrabold text-[#2e190b] placeholder:text-[#8c6d50]/75 focus:bg-white focus:outline-none shadow-inner select-text"
              />
            </div>

            {/* Chunky 3D Glossy Green Button (Matching Reference 'PLAY' / 'Easy' Button!) */}
            <button
              type="submit"
              disabled={!text.trim()}
              className="w-full h-13 rounded-2xl bg-gradient-to-b from-[#4ec25e] via-[#359e44] to-[#22732d] border-2 border-[#a7f3d0]/80 shadow-[0_5px_0_#14461b,0_12px_24px_rgba(0,0,0,0.55)] active:translate-y-0.5 disabled:opacity-55 font-display text-lg font-extrabold text-white tracking-wide inline-flex items-center justify-center gap-2"
            >
              <Send className="h-4 w-4" /> Submit Lyric
            </button>
          </form>
        )}
      </div>

      <div />

      {/* UNIFIED IMMEDIATE START SCREEN (7s Greyed-Out Bonus Card Lock -> Ready -> 3-2-1!) */}
      <MiniGameStartModal
        state={state}
        myPlayerId={myPlayerId}
        gameId="carol-mashup"
        send={send}
        customRules={CAROL_RULES}
      />
    </div>
  );
}

/**
 * Arcade Version Phone & Controller Gallery for "Christmas Carol Mashup":
 * - During `voting`: Displays ALL submitted lyrics anonymously ("Lyric 1", "Lyric 2", etc.) right on every player's
 *   phone or screen so everyone can pick their favorite besides theirs!
 * - During `results`: Reveals who got the most votes alongside their avatar, name, winning lyric, and vote counts!
 */
export function CarolArcadeVoteAndResults({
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
    ? 'relative w-full h-full rounded-3xl overflow-y-auto select-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between p-3 gap-2.5'
    : 'min-h-[84dvh] w-full rounded-3xl overflow-y-auto select-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between p-4 gap-3';

  if (mg.stage === 'voting') {
    return (
      <div
        className={shellClass}
        style={{
          backgroundImage: 'url(/art/carol-mashup-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center bottom',
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[#07142b]/72 rounded-3xl" />

        {/* Snow-Capped Wooden Carol Prompt Banner */}
        <div className="relative z-10 shrink-0 rounded-2xl bg-gradient-to-b from-[#854f27] to-[#4d2910] border-2 border-[#c68b59] p-2.5 pt-4 text-center shadow-xl mt-2">
          <div className="pointer-events-none absolute -top-2 left-3 right-3 h-3.5 rounded-full bg-gradient-to-b from-white to-[#cbd5e1]" />
          <img
            src="/art/carol-bow-topper.png"
            alt=""
            className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 h-9 w-auto object-contain drop-shadow"
          />
          <div className="rounded-xl bg-[#f6ebd8] border border-[#cbb28c] px-3 py-2">
            <div className="text-[9px] font-black uppercase tracking-widest text-[#8c5225]">
              Pick Your Favorite Lyric (Besides Yours!)
            </div>
            <div className="font-display text-sm sm:text-base font-extrabold text-[#361e0d] leading-snug mt-0.5">
              {mg.prompt}
            </div>
          </div>
        </div>

        {/* All Anonymous Lyrics Displayed Directly on Phone / Screen */}
        <div className="relative z-10 flex flex-col gap-2.5 my-auto">
          {voteOrder.map((pid, idx) => {
            const lyric = mg.submissions[pid] || '(Humming quietly…)';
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
                className={`rounded-2xl bg-gradient-to-b from-[#7b4822] to-[#4a280f] border-2 p-2.5 shadow-xl flex flex-col gap-1.5 transition ${
                  isPicked
                    ? 'border-emerald-400 ring-2 ring-emerald-300/70'
                    : canTap
                      ? 'border-amber-300/75 cursor-pointer active:scale-98 hover:border-emerald-300'
                      : 'border-amber-300/40 opacity-90'
                }`}
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-amber-200">
                    🎶 Lyric {idx + 1}
                  </span>
                  {isMine && (
                    <span className="rounded-full bg-black/40 px-2 py-0.5 text-[9px] font-extrabold uppercase text-amber-200">
                      Your Lyric
                    </span>
                  )}
                  {isPicked && (
                    <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[9px] font-extrabold uppercase text-emerald-950">
                      ✓ Favorite
                    </span>
                  )}
                </div>

                <div className="rounded-xl bg-gradient-to-b from-[#faf2e4] to-[#eadac0] border border-[#cbb28c] px-3 py-2.5 text-center font-display text-sm sm:text-base font-extrabold text-[#361e0d] shadow-inner">
                  &ldquo;{lyric}&rdquo;
                </div>

                {!myVote && (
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
                        <Star className="h-3 w-3 fill-amber-300 text-amber-300" /> Vote Lyric {idx + 1}
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="relative z-10 shrink-0 rounded-xl bg-black/55 border border-amber-200/30 px-3 py-1.5 text-center text-[11px] font-extrabold text-amber-100">
          {myVote
            ? `Vote locked in! Waiting for everyone… (${totalVotesCast}/${totalExpectedVoters})`
            : `Tap your favorite lyric above! (${totalVotesCast}/${totalExpectedVoters} voted)`}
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
  const winLyric = mg.submissions[winnerId] || '';
  const winVotes = getVoteCount(winnerId);

  const rankedEntries = voteOrder
    .map((pid, idx) => ({
      pid,
      idx,
      player: state.players[pid],
      votes: getVoteCount(pid),
      lyric: mg.submissions[pid] || '',
    }))
    .sort((a, b) => b.votes - a.votes);

  return (
    <div
      className={shellClass}
      style={{
        backgroundImage: 'url(/art/carol-mashup-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center bottom',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[#07142b]/75 rounded-3xl" />

      <div className="relative z-10 shrink-0 text-center space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-amber-950 px-3.5 py-0.5 text-[10px] font-black uppercase tracking-widest shadow">
          <Trophy className="h-3.5 w-3.5" /> Most Votes Hit · {winVotes}{' '}
          {winVotes === 1 ? 'Vote' : 'Votes'}
        </div>

        {winner && (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-[#10263f]/95 border-2 border-amber-300 px-3.5 py-2 shadow-xl">
            <PlayerAvatar avatar={winner.avatar} size="md" />
            <div className="text-left min-w-0">
              <div className="font-display text-lg font-extrabold text-white truncate leading-tight">
                {winner.name} Wins!
              </div>
              <div className="text-[11px] font-bold text-amber-200 truncate">
                Lyric {winIdx + 1} Songwriter
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Winning Lyric Wooden Signboard Spotlight */}
      <div className="relative z-10 rounded-3xl bg-gradient-to-b from-[#854f27] to-[#4d2910] border-2 border-amber-300 p-3 pt-4 shadow-2xl my-auto">
        <div className="pointer-events-none absolute -top-2 left-4 right-4 h-3.5 rounded-full bg-gradient-to-b from-white to-[#cbd5e1]" />
        <img
          src="/art/carol-bow-topper.png"
          alt=""
          className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 h-9 w-auto object-contain drop-shadow"
        />
        <div className="rounded-2xl bg-gradient-to-b from-[#faf2e4] to-[#eadac0] border border-[#cbb28c] px-4 py-3 text-center space-y-1">
          <div className="text-[10px] font-bold text-[#8c5225]">{mg.prompt}</div>
          <div className="font-display text-lg font-extrabold text-[#361e0d]">
            &ldquo;{winLyric}&rdquo;
          </div>
        </div>
      </div>

      {/* Full Vote Standings */}
      <div className="relative z-10 shrink-0 space-y-1">
        {rankedEntries.map((entry) => {
          const isWin = entry.pid === winnerId;
          return (
            <div
              key={entry.pid}
              className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold ${
                isWin
                  ? 'bg-amber-400/25 border-amber-300 text-white'
                  : 'bg-black/45 border-white/15 text-amber-100/85'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {entry.player && <PlayerAvatar avatar={entry.player.avatar} size="xs" />}
                <span className="truncate">
                  {entry.player?.name || 'Player'}{' '}
                  <span className="text-[10px] text-amber-200/75">(Lyric {entry.idx + 1})</span>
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
  );
}
