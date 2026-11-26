import { useEffect, useRef, useState } from 'react';
import { Timer, Vote, CheckCircle2 } from 'lucide-react';
import type { ClientMessage, RoomState } from '../../shared/types';
import { MINI_GAMES } from '../../shared/catalog';
import { sfx } from '../lib/sound';
import { MiniGameStartModal } from '../components/MiniGameStartModal';

// 10 Arcade
import { SantaToss } from './arcade/SantaToss';
import { PresentStacker } from './arcade/PresentStacker';
import { SnowballSniper } from './arcade/SnowballSniper';
import { ElfAssemblyLine } from './arcade/ElfAssemblyLine';
import { UnwrapTheLayers } from './arcade/UnwrapTheLayers';
import { NaughtyListMemory } from './arcade/NaughtyListMemory';
import { QuickDraw } from './arcade/QuickDraw';
import { ShakeOff } from './arcade/ShakeOff';
import { StopTheClock } from './arcade/StopTheClock';
import { RockPaperScissors } from './arcade/RockPaperScissors';
// 5 Social
import { DrawingArcadeVoteAndResults, DrawingChallenge } from './social/DrawingChallenge';
import { NaughtyOrNicePitch } from './social/NaughtyOrNicePitch';
import { CarolArcadeVoteAndResults, CarolMashup } from './social/CarolMashup';
import { GrinchBluff } from './social/GrinchBluff';
import { HolidayTrivia } from './social/HolidayTrivia';
// 4 Group Brawls
import { SleighRideSlalom } from './brawls/SleighRideSlalom';
import { PhoneSimonSays } from './brawls/PhoneSimonSays';
import { MajorityRules } from './brawls/MajorityRules';
import { PassThePhoneDefuse } from './brawls/PassThePhoneDefuse';

interface MiniGameControllerProps {
  state: RoomState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  embedded?: boolean;
}

export function MiniGameController({ state, myPlayerId, send, embedded = false }: MiniGameControllerProps) {
  const ann = state.phase === 'game-announce' ? state.announcement : null;
  const mg = state.phase === 'minigame' ? state.miniGame : null;
  const activeGameId = ann ? ann.gameId : mg?.gameId;
  const participantIds = ann ? ann.participantIds : mg?.participantIds || [];

  const [now, setNow] = useState(Date.now());
  const [secsLeft, setSecsLeft] = useState<number>(25);
  const activeStartPerfRef = useRef<number | null>(null);
  const trackedStageKeyRef = useRef<string>('');

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  // Clock-skew-proof timer using server stage transitions + local performance.now()
  useEffect(() => {
    if (!activeGameId) return;
    const meta = MINI_GAMES[activeGameId];
    const stageKey = mg ? `${mg.gameId}:${mg.seed}:${mg.stage}:${mg.introStage || 'active'}` : `ann:${activeGameId}`;

    if (ann || !mg || (mg.stage === 'playing' && mg.introStage && mg.introStage !== 'active')) {
      activeStartPerfRef.current = null;
      trackedStageKeyRef.current = stageKey;
      setSecsLeft(meta.durationSec);
      return;
    }

    const totalMs =
      mg.stage === 'voting'
        ? mg.votingDurationMs || 15000
        : mg.stage === 'results'
          ? mg.resultsDurationMs || 10000
          : mg.gameDurationMs || meta.durationSec * 1000;

    if (trackedStageKeyRef.current !== stageKey) {
      trackedStageKeyRef.current = stageKey;
      activeStartPerfRef.current = performance.now();
    }
    const startPerf = activeStartPerfRef.current ?? performance.now();
    activeStartPerfRef.current = startPerf;

    const tick = () => {
      const elapsed = performance.now() - startPerf;
      setSecsLeft(Math.max(0, Math.ceil((totalMs - elapsed) / 1000)));
    };
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [
    activeGameId,
    Boolean(ann),
    mg?.gameId,
    mg?.seed,
    mg?.stage,
    mg?.introStage,
    mg?.gameDurationMs,
    mg?.resultsDurationMs,
  ]);

  if (!activeGameId) return null;
  const meta = MINI_GAMES[activeGameId];
  const isParticipant = participantIds.includes(myPlayerId);

  // Saboteur 5-second handicap applies to every participant EXCEPT the player who used the card
  const isSabotaged =
    Boolean(mg) &&
    isParticipant &&
    Boolean(mg?.saboteurEffect) &&
    mg?.saboteurUserId !== myPlayerId &&
    mg?.introStage === 'active' &&
    now < (mg?.saboteurEndsAt || 0);

  const saboteurClass = isSabotaged
    ? mg?.saboteurEffect === 'shrink'
      ? 'saboteur-shrink'
      : mg?.saboteurEffect === 'invert'
        ? 'saboteur-invert'
        : 'saboteur-wobble'
    : '';

  // Full-screen 3D immersive mini-games handle their own 7s-Lock -> Ready -> Countdown -> Active -> Results UI!
  if (activeGameId === 'santa-toss' && isParticipant) {
    return (
      <SantaToss
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'quick-draw' && isParticipant) {
    return (
      <QuickDraw
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'present-stacker' && isParticipant) {
    return (
      <PresentStacker
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'elf-assembly' && isParticipant) {
    return (
      <ElfAssemblyLine
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'shake-off' && isParticipant) {
    return (
      <ShakeOff
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'snowball-sniper' && isParticipant) {
    return (
      <SnowballSniper
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'naughty-memory' && isParticipant) {
    return (
      <NaughtyListMemory
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'rps' && isParticipant) {
    return (
      <RockPaperScissors
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'holiday-trivia' && isParticipant) {
    return (
      <HolidayTrivia
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'sleigh-slalom' && isParticipant) {
    return (
      <SleighRideSlalom
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (activeGameId === 'pass-defuse' && isParticipant) {
    return (
      <PassThePhoneDefuse
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  // The Funniest Elf: 5-question comedy answering for participants + 5-round anonymous voting (+100 pts/vote) for EVERYONE!
  if (activeGameId === 'majority-rules') {
    return (
      <MajorityRules
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  // Christmas Draw It: Full-screen candy-cane whiteboard while drawing; drops into anonymous voting on 'voting'!
  if (
    activeGameId === 'drawing-challenge' &&
    isParticipant &&
    (!mg || (mg.stage !== 'voting' && mg.stage !== 'results'))
  ) {
    return (
      <DrawingChallenge
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  // Christmas Draw It (Arcade Version): Show ALL drawings directly on every player's phone/screen to pick a favorite
  // (besides theirs), then reveal who got the most votes once everyone has voted!
  if (
    mg &&
    mg.gameId === 'drawing-challenge' &&
    state.practiceMode &&
    (mg.stage === 'voting' || mg.stage === 'results')
  ) {
    return (
      <DrawingArcadeVoteAndResults
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        embedded={embedded}
      />
    );
  }

  // Christmas Carol Mashup: Full-screen 3D snowman & wooden lyric board while writing; drops into anonymous voting on 'voting'!
  if (
    activeGameId === 'carol-mashup' &&
    isParticipant &&
    (!mg || (mg.stage !== 'voting' && mg.stage !== 'results'))
  ) {
    return (
      <CarolMashup
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  if (
    mg &&
    mg.gameId === 'carol-mashup' &&
    state.practiceMode &&
    (mg.stage === 'voting' || mg.stage === 'results')
  ) {
    return (
      <CarolArcadeVoteAndResults
        state={state}
        mg={mg}
        myPlayerId={myPlayerId}
        send={send}
        embedded={embedded}
      />
    );
  }

  // CROWD VOTING UI (for everyone in the room during social voting stage!)
  if (mg && mg.stage === 'voting') {
    const myVote = mg.votes[myPlayerId];
    const isAnonymousDrawing = mg.gameId === 'drawing-challenge';
    const isAnonymousCarol = mg.gameId === 'carol-mashup';
    const isAnonymousVote = isAnonymousDrawing || isAnonymousCarol;
    const voteOrder = isAnonymousVote ? mg.votingOrder || mg.participantIds : mg.participantIds;
    const votedIndex = myVote ? voteOrder.indexOf(myVote) : -1;

    return (
      <div className={`glass-card rounded-3xl p-5 space-y-4 text-center ${embedded ? 'h-full overflow-y-auto' : ''}`}>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-extrabold uppercase text-emerald-300">
          <Vote className="h-3.5 w-3.5" />{' '}
          {isAnonymousDrawing
            ? `Anonymous Art Vote (${secsLeft}s)`
            : isAnonymousCarol
              ? `Anonymous Lyric Vote (${secsLeft}s)`
              : `Crowd Vote (${secsLeft}s)`}
        </div>
        <h2 className="font-display text-2xl font-extrabold text-white">
          {isAnonymousDrawing
            ? 'Which Masterpiece Wins?'
            : isAnonymousCarol
              ? 'Which Holiday Lyric Wins?'
              : mg.gameId === 'grinch-bluff'
                ? 'Who Is Telling the Truth?'
                : 'Vote for the Winner!'}
        </h2>
        <p className="text-xs text-amber-100/80">
          {isAnonymousDrawing
            ? `Look at the Host TV for "${mg.prompt}" and pick your favorite drawing!`
            : isAnonymousCarol
              ? `Look at the Host TV for ${mg.prompt} and pick your favorite lyric!`
              : 'Check the entries on the Host TV and cast your vote!'}
        </p>

        {myVote ? (
          <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400 p-4 font-bold text-emerald-100 flex items-center justify-center gap-2">
            <CheckCircle2 className="h-5 w-5" />
            {isAnonymousDrawing
              ? `Voted for Drawing ${votedIndex >= 0 ? votedIndex + 1 : ''}!`
              : isAnonymousCarol
                ? `Voted for Lyric ${votedIndex >= 0 ? votedIndex + 1 : ''}!`
                : `Voted for ${state.players[myVote]?.name}!`}
          </div>
        ) : (
          <div className="space-y-2.5">
            {voteOrder.map((pid, idx) => {
              const p = state.players[pid];
              const cantSelfVote = pid === myPlayerId && voteOrder.length > 1;
              return (
                <button
                  key={pid}
                  disabled={cantSelfVote}
                  onClick={() => {
                    sfx.pop();
                    send({ type: 'mg-vote', targetParticipantId: pid });
                  }}
                  className="w-full flex items-center justify-between rounded-2xl border border-amber-300/45 bg-amber-400/15 hover:bg-amber-400/30 px-4 py-3.5 font-extrabold text-white disabled:opacity-40"
                >
                  <span>
                    {isAnonymousDrawing
                      ? `🎨 Drawing ${idx + 1}${pid === myPlayerId ? ' (Your Drawing)' : ''}`
                      : isAnonymousCarol
                        ? `🎶 Lyric ${idx + 1}${pid === myPlayerId ? ' (Your Lyric)' : ''}`
                        : `${p?.name || 'Player'}${pid === myPlayerId ? ' (You)' : ''}`}
                  </span>
                  <span className="text-xs text-amber-200">{cantSelfVote ? 'Cannot Self-Vote' : 'Vote →'}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // RESULTS SCREEN
  if (mg && mg.stage === 'results') {
    const winner = mg.winnerId ? state.players[mg.winnerId] : null;
    return (
      <div className={`glass-card rounded-3xl p-6 text-center space-y-3 flex flex-col items-center justify-center ${embedded ? 'h-full' : ''}`}>
        <div className="text-5xl">🏆</div>
        <h2 className="font-display text-2xl font-extrabold text-amber-200">
          {winner ? `${winner.name} Wins!` : 'Match Complete!'}
        </h2>
        <p className="text-xs text-amber-100/75">Preparing winner reward screen...</p>
      </div>
    );
  }

  // SPECTATOR VIEW FOR NON-PARTICIPANTS
  if (!isParticipant) {
    return (
      <div className={`glass-card rounded-3xl p-6 text-center space-y-3 ${embedded ? 'h-full flex flex-col items-center justify-center' : ''}`}>
        {meta.iconSrc ? (
          <img
            src={meta.iconSrc}
            alt={meta.name}
            className="mx-auto h-20 w-20 rounded-2xl object-cover border-2 border-amber-300 shadow-lg"
          />
        ) : (
          <div className="text-5xl">{meta.emoji}</div>
        )}
        <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300">Spectating</div>
        <h2 className="font-display text-2xl font-extrabold text-white">{meta.name}</h2>
        <p className="text-xs text-amber-100/80">
          Watch the Host TV!{' '}
          {['drawing-challenge', 'naughty-pitch', 'carol-mashup', 'grinch-bluff', 'majority-rules'].includes(activeGameId)
            ? 'Get ready to VOTE on your phone once they finish!'
            : 'Cheer on your favorite player!'}
        </p>
        <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-sm font-bold text-amber-200">
          <Timer className="h-4 w-4" /> {mg?.introStage === 'active' ? `${secsLeft}s left` : 'Starting soon…'}
        </div>
      </div>
    );
  }

  // UNIFIED START SCREEN + 7S GREYED-OUT BONUS CARD WINDOW + 3-2-1 COUNTDOWN FOR REMAINING 17 GAMES
  if (ann || !mg || mg.introStage === 'ready' || mg.introStage === 'countdown') {
    const startContainerClass = embedded
      ? 'relative w-full h-full rounded-3xl overflow-hidden border-2 border-amber-300/40 bg-[#071614] shadow-2xl'
      : 'fixed inset-0 z-40 overflow-hidden bg-[#071614]';
    return (
      <div className={startContainerClass}>
        <MiniGameStartModal
          state={state}
          myPlayerId={myPlayerId}
          gameId={activeGameId}
          send={send}
        />
      </div>
    );
  }

  const reportScore = (score: number, finished = false, eliminated = false, statusText?: string) => {
    send({ type: 'mg-score', score, finished, eliminated, statusText });
  };

  return (
    <div className={`space-y-3 ${saboteurClass} ${embedded ? 'h-full overflow-y-auto pr-1' : ''}`}>
      {/* Top Mini-Game Pill */}
      <div className="flex items-center justify-between rounded-2xl bg-[#0a211b]/90 border border-amber-300/30 px-3.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          {meta.iconSrc ? (
            <img src={meta.iconSrc} alt={meta.name} className="h-6 w-6 rounded-md object-cover border border-amber-300/60" />
          ) : (
            <span className="text-xl">{meta.emoji}</span>
          )}
          <span className="font-extrabold text-sm text-white truncate">{meta.name}</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg bg-red-950/80 border border-amber-400/40 px-2.5 py-1 text-xs font-extrabold text-amber-200 tabular-nums">
          <Timer className="h-3.5 w-3.5" /> {secsLeft}s
        </span>
      </div>

      {isSabotaged && (
        <div className="rounded-xl bg-rose-600 px-3 py-1.5 text-center text-xs font-extrabold text-white animate-pulse">
          🧨 SABOTAGED ({mg.saboteurEffect?.toUpperCase()})! {Math.ceil((mg.saboteurEndsAt - now) / 1000)}s
        </div>
      )}

      {/* Route to the exact mini-game */}
      {mg.gameId === 'unwrap-layers' && <UnwrapTheLayers onScore={reportScore} />}
      {mg.gameId === 'stop-clock' && <StopTheClock onScore={reportScore} />}

      {mg.gameId === 'naughty-pitch' && <NaughtyOrNicePitch mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'grinch-bluff' && <GrinchBluff mg={mg} myPlayerId={myPlayerId} send={send} />}

      {mg.gameId === 'phone-simon' && <PhoneSimonSays mg={mg} myPlayerId={myPlayerId} send={send} />}
    </div>
  );
}
