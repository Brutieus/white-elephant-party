import type { ClientMessage, RoomState } from '../../shared/types';
import { MiniGameHostView } from '../minigames/MiniGameHostView';
import { ReindeerRaceHostOverlay } from './ReindeerRaceHostOverlay';
import { MiniGameTvShell } from './MiniGameTvShell';
import {
  BlitzBanner,
  CarolMashupLiveStage,
  DrawingLiveStage,
  ElfAssemblyLiveCanvas,
  FunniestElfLiveStage,
  HolidayTriviaLiveStage,
  NaughtyMemoryLiveStage,
  PresentStackerLiveCanvas,
  PresentTossLiveCanvas,
  QuickDrawLiveCanvas,
  RpsLiveStage,
  ShakeOffLiveCanvas,
  SleighSlalomLiveCanvas,
  SnowballSniperLiveCanvas,
  useSnowballBlitz,
} from './MiniGameLiveTvStages';

export interface MiniGameTvOverlayProps {
  state: RoomState;
  send?: (msg: ClientMessage) => void;
  myPlayerId?: string;
  onVote?: (targetId: string) => void;
  onElfVote?: (targetId: string) => void;
  onForceEnd?: () => void;
}

/**
 * Unified Host TV Mini-Game Overlay Router for ALL 14 Active Mini-Games:
 * - Wraps every game in `<MiniGameTvShell>` for our single-stage 3D Pre-Game Briefing,
 *   accurate 3-2-1 countdown, Top-Right Side-Pod Live Leader Ticker, Bottom 16% Spectator Bleachers,
 *   and Unified Reindeer-Derby-Grade 3D Wreath Winner Podium!
 * - Renders 7 full-bleed 60fps Live-Action Spectator Canvases + Reindeer Derby 60fps Racetrack
 *   + 6 full-bleed polished stages!
 */
export function MiniGameTvOverlay({
  state,
  send,
  myPlayerId,
  onVote,
  onElfVote,
  onForceEnd,
}: MiniGameTvOverlayProps) {
  const mg = state.miniGame;
  const isSnowballBlitz = useSnowballBlitz(
    mg || {
      mode: '1v1',
      gameId: 'santa-toss',
      participantIds: [],
      startedAt: 0,
      endsAt: 0,
      stage: 'playing',
      saboteurUserId: null,
      saboteurEffect: null,
      saboteurEndsAt: 0,
      scores: {},
      eliminated: {},
      finished: {},
      statusText: {},
      seed: 0,
      submissions: {},
      votes: {},
      winnerId: null,
      loserIds: [],
    }
  );

  if (!mg) return null;

  const handleVote =
    onVote ||
    (send
      ? (targetParticipantId: string) => send({ type: 'mg-vote', targetParticipantId })
      : undefined);

  const handleElfVote =
    onElfVote ||
    (send
      ? (targetParticipantId: string) => send({ type: 'mg-elf-vote', targetParticipantId })
      : undefined);

  const handleForceEnd =
    onForceEnd || (send ? () => send({ type: 'mg-force-end' }) : undefined);

  // Games whose own live stage owns the top marquee or special stage chrome
  const hideLiveMarquee =
    mg.gameId === 'pass-defuse' ||
    mg.gameId === 'naughty-memory' ||
    (mg.gameId === 'majority-rules' && mg.funniestElf?.phase !== 'answering') ||
    ((mg.gameId === 'drawing-challenge' || mg.gameId === 'carol-mashup') && mg.stage === 'voting');

  // Main-Event-Pod-scoped state for Reindeer Derby (4 lanes max + isolated finish runout so Side Pods never cut off Main Pod!)
  const mainPod = mg.pods?.find((p) => p.isMainEvent) || null;
  const derbyMainIds = (mainPod ? mainPod.participantIds : mg.participantIds).slice(0, 4);
  const derbyScopedState: RoomState = (() => {
    if (mg.gameId !== 'pass-defuse') return state;
    const mainFinished: Record<string, boolean> = {};
    const mainEliminated: Record<string, boolean> = {};
    for (const pid of derbyMainIds) {
      mainFinished[pid] = Boolean(mg.finished[pid]);
      mainEliminated[pid] = Boolean(mg.eliminated[pid]);
    }
    return {
      ...state,
      miniGame: {
        ...mg,
        participantIds: derbyMainIds,
        finished: mainFinished,
        eliminated: mainEliminated,
      },
    };
  })();

  const renderLiveStage = () => {
    switch (mg.gameId) {
      case 'pass-defuse':
        return <ReindeerRaceHostOverlay state={derbyScopedState} managedByShell />;
      case 'sleigh-slalom':
        return <SleighSlalomLiveCanvas state={state} mg={mg} />;
      case 'snowball-sniper':
        return (
          <div className="relative w-full h-full">
            <SnowballSniperLiveCanvas state={state} mg={mg} />
            <BlitzBanner active={isSnowballBlitz} />
          </div>
        );
      case 'santa-toss':
        return <PresentTossLiveCanvas state={state} mg={mg} />;
      case 'present-stacker':
        return <PresentStackerLiveCanvas state={state} mg={mg} />;
      case 'quick-draw':
        return <QuickDrawLiveCanvas state={state} mg={mg} />;
      case 'shake-off':
        return <ShakeOffLiveCanvas state={state} mg={mg} />;
      case 'elf-assembly':
        return <ElfAssemblyLiveCanvas state={state} mg={mg} />;
      case 'holiday-trivia':
        return <HolidayTriviaLiveStage state={state} mg={mg} />;
      case 'rps':
        return <RpsLiveStage state={state} mg={mg} />;
      case 'naughty-memory':
        return <NaughtyMemoryLiveStage state={state} mg={mg} />;
      case 'carol-mashup':
        return (
          <CarolMashupLiveStage
            state={state}
            mg={mg}
            myPlayerId={myPlayerId}
            onVote={handleVote}
          />
        );
      case 'drawing-challenge':
        return (
          <DrawingLiveStage
            state={state}
            mg={mg}
            myPlayerId={myPlayerId}
            onVote={handleVote}
          />
        );
      case 'majority-rules':
        return (
          <FunniestElfLiveStage
            state={state}
            mg={mg}
            myPlayerId={myPlayerId}
            onElfVote={handleElfVote}
          />
        );
      default:
        return (
          <div className="w-full h-full flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-4xl">
              <MiniGameHostView state={state} onForceEnd={handleForceEnd} />
            </div>
          </div>
        );
    }
  };

  return (
    <MiniGameTvShell
      state={state}
      mg={mg}
      hideLiveMarquee={hideLiveMarquee}
      liveSubtitle={
        mg.playMode === 'bounty-all-play' && mg.bountyTargetId && state.players[mg.bountyTargetId]
          ? `🎯 Bounty Target: ${state.players[mg.bountyTargetId].name}`
          : undefined
      }
    >
      {renderLiveStage()}
    </MiniGameTvShell>
  );
}

export default MiniGameTvOverlay;
