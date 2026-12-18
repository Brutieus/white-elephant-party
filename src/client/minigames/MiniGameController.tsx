import { useEffect, useRef, useState } from 'react';
import { Timer, Vote, CheckCircle2 } from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../shared/types';
import { MINI_GAMES } from '../../shared/catalog';
import { sfx } from '../lib/sound';
import { MiniGameStartModal } from '../components/MiniGameStartModal';
import { MiniGamePodiumOverlay } from '../components/MiniGamePodiumOverlay';
import { BleachersBar } from '../components/BleachersBar';
import { SnowCapTop } from '../components/MayhemWoodUI';
import { getMiniGameBriefing } from '../components/PhoneGestureIcon';
import {
  isNativeFullscreenActive,
  setScreenOrientationPreference,
} from '../components/FullscreenPrompt';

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
  onOpenPeekList?: () => void;
  onPlayAgain?: () => void;
  onRandomNext?: () => void;
  onReturnArcade?: () => void;
}

export function MiniGameController({
  state,
  myPlayerId,
  send,
  embedded = false,
  onOpenPeekList,
  onPlayAgain,
  onRandomNext,
  onReturnArcade,
}: MiniGameControllerProps) {
  const mg = state.phase === 'minigame' ? state.miniGame : null;
  const activeGameId = mg?.gameId;
  const participantIds = mg?.participantIds || [];

  const [now, setNow] = useState(Date.now());
  const [secsLeft, setSecsLeft] = useState<number>(25);
  const activeStartPerfRef = useRef<number | null>(null);
  const trackedStageKeyRef = useRef<string>('');

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  // Automatically switch Android fullscreen screen orientation to match each mini-game
  // (Portrait for the 12 upright games, Landscape for Reindeer Derby & Sled Run) and reset iOS scroll offset.
  useEffect(() => {
    if (embedded || !activeGameId || typeof window === 'undefined') return;
    const desired = getMiniGameBriefing(activeGameId).orientation;

    const applyOrientation = () => {
      void setScreenOrientationPreference(desired);
    };
    applyOrientation();

    try {
      window.scrollTo(0, 0);
    } catch {
      // Ignore
    }

    // Re-apply if the user toggles fullscreen mid-game or right after entering fullscreen
    const onFsChange = () => {
      if (isNativeFullscreenActive()) {
        applyOrientation();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      void setScreenOrientationPreference('unlock');
    };
  }, [embedded, activeGameId]);

  // Clock-skew-proof timer using server stage transitions + local performance.now()
  useEffect(() => {
    if (!activeGameId || !mg) return;
    const meta = MINI_GAMES[activeGameId];
    const stageKey = `${mg.gameId}:${mg.seed}:${mg.stage}:${mg.introStage || 'active'}`;

    if (mg.stage === 'playing' && mg.introStage && mg.introStage !== 'active') {
      activeStartPerfRef.current = null;
      trackedStageKeyRef.current = stageKey;
      setSecsLeft(meta.durationSec);
      return;
    }

    const totalMs =
      mg.stage === 'voting'
        ? mg.votingDurationMs || 15000
        : mg.stage === 'results'
          ? mg.resultsDurationMs || 4500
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
    mg?.gameId,
    mg?.seed,
    mg?.stage,
    mg?.introStage,
    mg?.gameDurationMs,
    mg?.resultsDurationMs,
    mg?.votingDurationMs,
  ]);

  if (!activeGameId || !mg) return null;
  const meta = MINI_GAMES[activeGameId];

  // Parallel Multi-Pod context: locate the player's own pod (`myPod`) and scope `mg` cleanly!
  const myPod = mg.pods?.find((p) => p.participantIds.includes(myPlayerId)) || null;
  const isParticipant = participantIds.includes(myPlayerId) || Boolean(myPod);

  const podScopedMg: MiniGameState = (() => {
    if (!myPod) return mg;
    const podFinished: Record<string, boolean> = {};
    const podEliminated: Record<string, boolean> = {};
    for (const pid of myPod.participantIds) {
      podFinished[pid] = Boolean(mg.finished[pid]);
      podEliminated[pid] = Boolean(mg.eliminated[pid]);
    }
    const next: MiniGameState = {
      ...mg,
      participantIds: myPod.participantIds,
      finished: podFinished,
      eliminated: podEliminated,
    };
    // For Parallel 2P RPS pods, inject this player's exact pod duel state so Side-Pod RPS players play live!
    if (mg.gameId === 'rps' && mg.rpsPods?.[myPod.podId]) {
      const podRps = mg.rpsPods[myPod.podId];
      next.rps = {
        wins: podRps.wins,
        currentRound: podRps.currentRound,
        targetWins: podRps.targetWins,
      };
    }
    return next;
  })();

  const podScopedState: RoomState =
    podScopedMg === mg ? state : { ...state, miniGame: podScopedMg };

  // Saboteur 5-second handicap (kept for backwards compatibility)
  const isSabotaged =
    isParticipant &&
    Boolean(mg.saboteurEffect) &&
    mg.saboteurUserId !== myPlayerId &&
    mg.introStage === 'active' &&
    now < (mg.saboteurEndsAt || 0);

  const saboteurClass = isSabotaged
    ? mg.saboteurEffect === 'shrink'
      ? 'saboteur-shrink'
      : mg.saboteurEffect === 'invert'
        ? 'saboteur-invert'
        : 'saboteur-wobble'
    : '';

  // UNIFIED 3D WREATH RESULTS PODIUM (Fixes Audit Bug #4 for joined Arcade Friends + gives all 14 games the Reindeer Derby Podium!)
  // Preserve specialized Arcade drawing/carol gallery reveals in practiceMode.
  const isPracticeGalleryReveal =
    state.practiceMode &&
    (mg.gameId === 'drawing-challenge' || mg.gameId === 'carol-mashup') &&
    mg.stage === 'results';

  if (mg.stage === 'results' && !isPracticeGalleryReveal) {
    const podiumWrapperClass = embedded
      ? 'relative w-full h-full rounded-3xl overflow-hidden border-2 border-[#e6b164] bg-[#160b05] shadow-2xl'
      : 'fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-[#160b05]';
    return (
      <div className={podiumWrapperClass}>
        <MiniGamePodiumOverlay
          state={state}
          mg={mg}
          myPlayerId={myPlayerId}
          compact
          onPlayAgain={onPlayAgain}
          onRandomNext={onRandomNext}
          onReturnArcade={onReturnArcade}
        />
      </div>
    );
  }

  // Full-screen 3D immersive mini-games handle their own Ready -> Countdown -> Active UI!
  if (activeGameId === 'santa-toss' && isParticipant) {
    return (
      <SantaToss
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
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
        state={podScopedState}
        mg={podScopedMg}
        myPlayerId={myPlayerId}
        send={send}
        saboteurClass={saboteurClass}
        embedded={embedded}
      />
    );
  }

  // The Funniest Elf: 5-question comedy answering for participants + 5-round anonymous voting (+100 pts/vote) for EVERYONE!
  if (activeGameId === 'majority-rules') {
    if (!isParticipant && mg.funniestElf?.phase === 'answering') {
      // Spectators cheer in Bleachers while elves write answers, then seamlessly join voting!
      return (
        <div
          className={`relative rounded-3xl bg-gradient-to-b from-[#5a2d12]/95 via-[#3b1c0a]/95 to-[#241005]/98 border-[3px] border-[#e6b164] p-4 space-y-3 text-center shadow-2xl ${
            embedded ? 'h-full overflow-y-auto' : ''
          }`}
        >
          <SnowCapTop compact />
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/70 px-3 py-0.5 text-[11px] font-black uppercase text-amber-200">
            🎭 The Funniest Elf · Writing Round
          </div>
          <h2 className="font-display text-xl font-black text-white">
            Cheer on the Elves — You Vote Next!
          </h2>
          <BleachersBar
            state={state}
            playerId={myPlayerId}
            send={send}
            onOpenPeekList={onOpenPeekList}
            compact
          />
        </div>
      );
    }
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
  if (activeGameId === 'drawing-challenge' && isParticipant && mg.stage !== 'voting') {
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

  if (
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
  if (activeGameId === 'carol-mashup' && isParticipant && mg.stage !== 'voting') {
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

  // 3D NORTH POLE CROWD VOTING UI (for everyone in the room during social voting stage!)
  if (mg.stage === 'voting') {
    const myVote = mg.votes[myPlayerId];
    const isAnonymousDrawing = mg.gameId === 'drawing-challenge';
    const isAnonymousCarol = mg.gameId === 'carol-mashup';
    const isAnonymousVote = isAnonymousDrawing || isAnonymousCarol;
    const voteOrder = isAnonymousVote ? mg.votingOrder || mg.participantIds : mg.participantIds;
    const votedIndex = myVote ? voteOrder.indexOf(myVote) : -1;

    return (
      <div
        className={`relative rounded-[1.8rem] bg-gradient-to-b from-[#6e3d1c]/96 via-[#4a260f]/98 to-[#2c1406]/98 border-[3px] border-[#e6b164] p-5 space-y-4 text-center shadow-2xl ${
          embedded ? 'h-full overflow-y-auto' : ''
        }`}
      >
        <SnowCapTop compact />
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/25 border border-emerald-300/75 px-3.5 py-1 text-xs font-black uppercase text-emerald-100">
          <Vote className="h-3.5 w-3.5" />{' '}
          {isAnonymousDrawing
            ? `Anonymous Art Vote (${secsLeft}s)`
            : isAnonymousCarol
              ? `Anonymous Lyric Vote (${secsLeft}s)`
              : `Crowd Vote (${secsLeft}s)`}
        </div>
        <h2 className="font-display text-2xl font-black text-white drop-shadow">
          {isAnonymousDrawing
            ? 'Which Masterpiece Wins?'
            : isAnonymousCarol
              ? 'Which Holiday Lyric Wins?'
              : 'Vote for the Winner!'}
        </h2>
        <p className="text-xs font-bold text-amber-100/90">
          {isAnonymousDrawing
            ? `Look at the Host TV for "${mg.prompt}" and pick your favorite drawing!`
            : isAnonymousCarol
              ? `Look at the Host TV for ${mg.prompt} and pick your favorite lyric!`
              : 'Check the entries on the Host TV and cast your vote!'}
        </p>

        {myVote ? (
          <div className="rounded-2xl bg-emerald-600/35 border-2 border-emerald-300 p-4 font-extrabold text-emerald-100 flex items-center justify-center gap-2 shadow-lg">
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
                  type="button"
                  disabled={cantSelfVote}
                  onClick={() => {
                    sfx.pop();
                    send({ type: 'mg-vote', targetParticipantId: pid });
                  }}
                  className="w-full flex items-center justify-between rounded-2xl border-2 border-[#d4a56a] bg-gradient-to-b from-[#fbf3e4] to-[#e7d4b5] hover:brightness-105 px-4 py-3.5 font-display font-black text-[#361a08] shadow-md active:scale-98 disabled:opacity-45 cursor-pointer"
                >
                  <span>
                    {isAnonymousDrawing
                      ? `🎨 Drawing ${idx + 1}${pid === myPlayerId ? ' (Your Drawing)' : ''}`
                      : isAnonymousCarol
                        ? `🎶 Lyric ${idx + 1}${pid === myPlayerId ? ' (Your Lyric)' : ''}`
                        : `${p?.name || 'Player'}${pid === myPlayerId ? ' (You)' : ''}`}
                  </span>
                  <span className="rounded-full bg-[#5a2d12] px-3 py-0.5 text-xs font-black text-amber-200">
                    {cantSelfVote ? 'Yours' : 'Vote →'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // SPECTATOR BLEACHERS VIEW FOR NON-PARTICIPANTS (Interactive Cheer + Root For + Peek List!)
  if (!isParticipant) {
    const isSocialVote = ['drawing-challenge', 'carol-mashup', 'majority-rules'].includes(activeGameId);
    return (
      <div
        className={`relative rounded-[1.8rem] bg-gradient-to-b from-[#6e3d1c]/95 via-[#4a260f]/96 to-[#2c1406]/98 border-[3px] border-[#e6b164] p-4 space-y-3 text-center shadow-2xl ${
          embedded ? 'h-full flex flex-col justify-between overflow-y-auto' : ''
        }`}
      >
        <SnowCapTop compact />

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-black/35 border border-amber-300/40 px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {meta.iconSrc ? (
              <img
                src={meta.iconSrc}
                alt={meta.name}
                className="h-12 w-12 rounded-xl object-cover border-2 border-amber-300 shadow shrink-0"
              />
            ) : (
              <span className="text-3xl shrink-0">{meta.emoji}</span>
            )}
            <div className="text-left min-w-0">
              <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                {mg.byePlayerId === myPlayerId ? '🌟 Round Bye · Bleachers' : '📣 North Pole Bleachers'}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-black text-white leading-tight truncate">
                {meta.name}
              </h2>
              <p className="text-[11px] font-bold text-amber-100/80 truncate">
                {isSocialVote
                  ? 'Cheer now — you vote on your phone next!'
                  : 'Throw snowballs, ring bells & root for a winner!'}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-[#2a1409] border border-amber-300/60 px-2.5 py-1.5 text-xs font-black text-amber-200 tabular-nums shrink-0">
            <Timer className="h-3.5 w-3.5 text-amber-300" />
            <span>{mg.introStage === 'active' ? `${secsLeft}s` : 'Soon'}</span>
          </div>
        </div>

        <BleachersBar
          state={state}
          playerId={myPlayerId}
          send={send}
          onOpenPeekList={onOpenPeekList}
        />
      </div>
    );
  }

  // UNIFIED START SCREEN + 3-2-1 COUNTDOWN FOR ANY LEGACY GAMES
  if (mg.introStage === 'ready' || mg.introStage === 'countdown') {
    const startContainerClass = embedded
      ? 'relative w-full h-full rounded-3xl overflow-hidden border-2 border-[#e6b164] bg-[#160b05] shadow-2xl'
      : 'fixed inset-0 z-40 overflow-hidden bg-[#160b05]';
    return (
      <div className={startContainerClass}>
        <MiniGameStartModal
          state={podScopedState}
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
      <div className="flex items-center justify-between rounded-2xl bg-[#3b1c0a]/92 border-2 border-[#e6b164] px-3.5 py-2 shadow-lg">
        <div className="flex items-center gap-2 min-w-0">
          {meta.iconSrc ? (
            <img src={meta.iconSrc} alt={meta.name} className="h-6 w-6 rounded-md object-cover border border-amber-300/70" />
          ) : (
            <span className="text-xl">{meta.emoji}</span>
          )}
          <span className="font-extrabold text-sm text-white truncate">{meta.name}</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg bg-red-950/85 border border-amber-400/50 px-2.5 py-1 text-xs font-extrabold text-amber-200 tabular-nums">
          <Timer className="h-3.5 w-3.5" /> {secsLeft}s
        </span>
      </div>

      {isSabotaged && (
        <div className="rounded-xl bg-rose-600 px-3 py-1.5 text-center text-xs font-extrabold text-white animate-pulse">
          🧨 SABOTAGED ({mg.saboteurEffect?.toUpperCase()})! {Math.ceil((mg.saboteurEndsAt - now) / 1000)}s
        </div>
      )}

      {/* Route to legacy mini-games if ever invoked */}
      {mg.gameId === 'unwrap-layers' && <UnwrapTheLayers onScore={reportScore} />}
      {mg.gameId === 'stop-clock' && <StopTheClock onScore={reportScore} />}
      {mg.gameId === 'naughty-pitch' && <NaughtyOrNicePitch mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'grinch-bluff' && <GrinchBluff mg={mg} myPlayerId={myPlayerId} send={send} />}
      {mg.gameId === 'phone-simon' && <PhoneSimonSays mg={mg} myPlayerId={myPlayerId} send={send} />}
    </div>
  );
}
