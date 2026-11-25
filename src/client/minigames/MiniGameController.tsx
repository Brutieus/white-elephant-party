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
import { DrawingChallenge } from './social/DrawingChallenge';
import { NaughtyOrNicePitch } from './social/NaughtyOrNicePitch';
import { CarolMashup } from './social/CarolMashup';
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
        ? 18000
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

  // CROWD VOTING UI (for everyone in the room during social voting stage!)
  if (mg && mg.stage === 'voting') {
    const myVote = mg.votes[myPlayerId];
    return (
      <div className={`glass-card rounded-3xl p-5 space-y-4 text-center ${embedded ? 'h-full overflow-y-auto' : ''}`}>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-extrabold uppercase text-emerald-300">
          <Vote className="h-3.5 w-3.5" /> Crowd Vote ({secsLeft}s)
        </div>
        <h2 className="font-display text-2xl font-extrabold text-white">
          {mg.gameId === 'grinch-bluff' ? 'Who Is Telling the Truth?' : 'Vote for the Winner!'}
        </h2>
        <p className="text-xs text-amber-100/75">Check the entries on the Host TV and cast your vote!</p>

        {myVote ? (
          <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400 p-4 font-bold text-emerald-100 flex items-center justify-center gap-2">
            <CheckCircle2 className="h-5 w-5" /> Voted for {state.players[myVote]?.name}!
          </div>
        ) : (
          <div className="space-y-2.5">
            {mg.participantIds.map((pid) => {
              const p = state.players[pid];
              const cantSelfVote = pid === myPlayerId && mg.participantIds.length > 1;
              return (
                <button
                  key={pid}
                  disabled={cantSelfVote}
                  onClick={() => {
                    sfx.pop();
                    send({ type: 'mg-vote', targetParticipantId: pid });
                  }}
                  className="w-full flex items-center justify-between rounded-2xl border border-amber-300/40 bg-amber-400/15 hover:bg-amber-400/30 px-4 py-3.5 font-extrabold text-white disabled:opacity-40"
                >
                  <span>
                    {p.avatar} {p.name} {pid === myPlayerId ? '(You)' : ''}
                  </span>
                  <span className="text-xs text-amber-200">Vote →</span>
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
      {mg.gameId === 'santa-toss' && <SantaToss onScore={reportScore} />}
      {mg.gameId === 'snowball-sniper' && <SnowballSniper onScore={reportScore} />}
      {mg.gameId === 'elf-assembly' && <ElfAssemblyLine onScore={reportScore} />}
      {mg.gameId === 'unwrap-layers' && <UnwrapTheLayers onScore={reportScore} />}
      {mg.gameId === 'naughty-memory' && <NaughtyListMemory seed={mg.seed} onScore={reportScore} />}
      {mg.gameId === 'shake-off' && <ShakeOff onScore={reportScore} />}
      {mg.gameId === 'stop-clock' && <StopTheClock onScore={reportScore} />}
      {mg.gameId === 'rps' && <RockPaperScissors state={state} myPlayerId={myPlayerId} send={send} />}

      {mg.gameId === 'drawing-challenge' && <DrawingChallenge mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'naughty-pitch' && <NaughtyOrNicePitch mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'carol-mashup' && <CarolMashup mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'grinch-bluff' && <GrinchBluff mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'holiday-trivia' && <HolidayTrivia mg={mg} myPlayerId={myPlayerId} send={send} />}

      {mg.gameId === 'sleigh-slalom' && <SleighRideSlalom onScore={reportScore} />}
      {mg.gameId === 'phone-simon' && <PhoneSimonSays mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'majority-rules' && <MajorityRules mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'pass-defuse' && <PassThePhoneDefuse state={state} myPlayerId={myPlayerId} send={send} />}
    </div>
  );
}
