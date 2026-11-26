import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Bot,
  Gamepad2,
  Play,
  RotateCcw,
  Trash2,
  Users,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import type {
  ClientMessage,
  MiniGameCategory,
  MiniGameId,
  RoomState,
  ServerMessage,
} from '../../shared/types';
import { AVATARS, ENABLED_MINI_GAME_IDS, MINI_GAMES } from '../../shared/catalog';
import { RoomSocket } from '../lib/socket';
import { sfx } from '../lib/sound';
import { santaVoice } from '../lib/santa';
import { MiniGameController } from '../minigames/MiniGameController';
import { MiniGameHostView } from '../minigames/MiniGameHostView';
import { QuickDrawHostOverlay } from '../components/QuickDrawHostOverlay';
import { StackerHostOverlay } from '../components/StackerHostOverlay';
import { ElfAssemblyHostOverlay } from '../components/ElfAssemblyHostOverlay';
import { ShakeOffHostOverlay } from '../components/ShakeOffHostOverlay';
import { SnowballSniperHostOverlay } from '../components/SnowballSniperHostOverlay';
import { DrawingHostOverlay } from '../components/DrawingHostOverlay';
import { CarolMashupHostOverlay } from '../components/CarolMashupHostOverlay';
import { ChristmasTriviaHostOverlay } from '../components/ChristmasTriviaHostOverlay';
import { SleighSlalomHostOverlay } from '../components/SleighSlalomHostOverlay';
import { FunniestElfHostOverlay } from '../components/FunniestElfHostOverlay';
import { ReindeerRaceHostOverlay } from '../components/ReindeerRaceHostOverlay';
import { NaughtyMemoryHostOverlay } from '../components/NaughtyMemoryHostOverlay';
import { PresentTossHostOverlay } from '../components/PresentTossHostOverlay';
import { RpsHostOverlay } from '../components/RpsHostOverlay';
import { SeatingCircle } from '../components/SeatingCircle';
import { AVATAR_3D_LIST, PlayerAvatar } from '../components/PlayerAvatar';
import { FullscreenPrompt, FullscreenToggleButton } from '../components/FullscreenPrompt';

interface ArcadePracticePageProps {
  roomCode: string;
  initialMode: 'solo' | 'friends';
  onExit: () => void;
}

const ALL_GAME_IDS = ENABLED_MINI_GAME_IDS;
const ARCADE_CAT_COUNT = ALL_GAME_IDS.filter((id) => MINI_GAMES[id].category === 'arcade').length;
const SOCIAL_CAT_COUNT = ALL_GAME_IDS.filter((id) => MINI_GAMES[id].category === 'social').length;
const BRAWL_CAT_COUNT = ALL_GAME_IDS.filter((id) => MINI_GAMES[id].category === 'brawl').length;

export function ArcadePracticePage({ roomCode, initialMode, onExit }: ArcadePracticePageProps) {
  const [state, setState] = useState<RoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [filter, setFilter] = useState<'all' | MiniGameCategory>('all');
  const [lastGameId, setLastGameId] = useState<MiniGameId | null>(null);
  const [showInvite, setShowInvite] = useState(initialMode === 'friends');
  const [playerName, setPlayerName] = useState('You');
  const [playerAvatar, setPlayerAvatar] = useState(AVATARS[0]);
  const [entered, setEntered] = useState(initialMode === 'solo');

  const socketRef = useRef<RoomSocket | null>(null);
  const joinUrl = `${window.location.origin}/?mode=join&room=${roomCode}&arcade=1`;

  useEffect(() => {
    QRCode.toDataURL(joinUrl, {
      width: 200,
      margin: 2,
      color: { dark: '#071512', light: '#fdf8ef' },
    })
      .then(setQrUrl)
      .catch(() => {});
  }, [joinUrl]);

  useEffect(() => {
    if (!entered) return;

    const sock = new RoomSocket(
      roomCode,
      (msg: ServerMessage) => {
        if (msg.type === 'joined') {
          setMyPlayerId(msg.playerId);
          setState(msg.state);
          sessionStorage.setItem(`wep_arcade_pid_${roomCode}`, msg.playerId);
        } else if (msg.type === 'state') {
          setState(msg.state);
          if (msg.yourPlayerId) {
            setMyPlayerId(msg.yourPlayerId);
            sessionStorage.setItem(`wep_arcade_pid_${roomCode}`, msg.yourPlayerId);
          }
        }
      },
      setConnected,
      () => {
        const saved = sessionStorage.getItem(`wep_arcade_pid_${roomCode}`);
        // Always send practice-init (even on reconnect!) so st.practiceMode stays locked true
        // even if a Worker Durable Object restarts or hot-reloads!
        sock.send({
          type: 'practice-init',
          playerId: saved || undefined,
          name: playerName.trim() || 'Player 1',
          avatar: playerAvatar,
          botCount: initialMode === 'solo' ? 3 : 2,
        });
      }
    );
    socketRef.current = sock;
    return () => sock.close();
  }, [entered, roomCode]);

  useEffect(() => {
    if (state?.santaSpeech) {
      santaVoice.speak(
        state.santaSpeech.id,
        state.santaSpeech.text,
        state.santaSpeech.mood,
        state.santaSpeech.clips
      );
    }
  }, [state?.santaSpeech]);

  const send = useCallback((msg: ClientMessage) => socketRef.current?.send(msg), []);

  const launchGame = (gameId: MiniGameId) => {
    sfx.jingleChime();
    setLastGameId(gameId);
    setShowInvite(false);
    send({ type: 'practice-launch', gameId });
  };

  // Optional quick name picker when entering "Play with Friends"
  if (!entered) {
    return (
      <div className="h-[100dvh] w-screen overflow-hidden flex flex-col items-center justify-center px-4 py-4">
        <div className="w-full max-w-md">
          <button
            onClick={onExit}
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-amber-200/80 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Main Menu
          </button>
          <div className="glass-card rounded-3xl p-6 space-y-4">
            <div className="text-center">
              <div className="text-4xl mb-1">🎮</div>
              <h1 className="font-display text-3xl font-extrabold text-amber-100">
                Mini-Game Arcade Room
              </h1>
              <p className="text-xs text-amber-100/75 mt-1">
                Play all {ALL_GAME_IDS.length} holiday mini-games with friends or bots — no waiting for party turns!
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-200 mb-1">
                  Your Name
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="w-full rounded-xl border border-amber-300/35 bg-[#071512] px-4 py-2.5 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-200 mb-2">
                  Choose Your 3D Character
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {AVATAR_3D_LIST.map((av) => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setPlayerAvatar(av.id)}
                      className={`flex flex-col items-center gap-1 rounded-2xl p-1.5 transition ${
                        playerAvatar === av.id
                          ? 'bg-amber-400/30 ring-2 ring-amber-300 scale-105'
                          : 'bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <img
                        src={av.src}
                        alt={av.label}
                        className="h-10 w-10 rounded-full object-cover border border-amber-200/60"
                      />
                      <span className="text-[9px] font-bold text-amber-100 truncate max-w-full">
                        {av.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                sfx.jingleChime();
                setEntered(true);
              }}
              className="w-full rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 py-3.5 text-base font-extrabold text-amber-950 shadow-xl"
            >
              🎄 Open Arcade Room {roomCode}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!state || !myPlayerId) {
    return (
      <div className="h-[100dvh] w-screen overflow-hidden flex items-center justify-center px-4">
        <div className="glass-card rounded-3xl px-8 py-6 text-center">
          <div className="text-4xl mb-2 animate-bounce">🎮</div>
          <div className="font-display text-xl font-bold">Loading Mini-Game Arcade {roomCode}...</div>
        </div>
      </div>
    );
  }

  const visibleGames = ALL_GAME_IDS.filter((id) => filter === 'all' || MINI_GAMES[id].category === filter);
  const inGame = state.phase === 'minigame' && Boolean(state.miniGame);
  const isResults = inGame && state.miniGame?.stage === 'results';
  const defuseDone = inGame && state.miniGame?.defuse?.explosionStage === 'done';
  const winnerPlayer = state.miniGame?.winnerId ? state.players[state.miniGame.winnerId] : null;

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col max-w-[1920px] mx-auto px-4 lg:px-5 py-3 gap-2.5">
      <FullscreenPrompt />

      {/* LOCKED COMPACT ARCADE HEADER */}
      <header className="h-11 shrink-0 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onExit}
            className="rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-xs font-bold text-amber-100 hover:bg-white/15 inline-flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </button>
          <h1 className="font-display text-lg lg:text-xl font-extrabold text-amber-100 flex items-center gap-2 truncate">
            <Gamepad2 className="h-5 w-5 text-amber-300 shrink-0" /> Mini-Game Arcade
          </h1>
          <span className="rounded-lg bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-xs font-extrabold tracking-widest text-amber-200 shrink-0">
            ROOM {state.roomCode}
          </span>
          <span className={`h-2 w-2 rounded-full shrink-0 ${connected ? 'bg-emerald-400' : 'bg-rose-500'}`} />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!inGame && (
            <button
              onClick={() => setShowInvite((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30"
            >
              <Users className="h-3.5 w-3.5" /> {showInvite ? 'Hide QR' : 'Invite Friends (QR)'}
            </button>
          )}
          <a
            href={joinUrl}
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-xs font-bold text-amber-100 hover:bg-white/15"
          >
            <ExternalLink className="h-3.5 w-3.5" /> 2nd Player Tab
          </a>
          <FullscreenToggleButton />
          {inGame && (
            <>
              {lastGameId && (isResults || defuseDone) && (
                <button
                  onClick={() => launchGame(lastGameId)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 px-3.5 py-1.5 text-xs font-extrabold text-emerald-950 shadow"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Play Again
                </button>
              )}
              <button
                onClick={() => send({ type: 'practice-return-lobby' })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold text-amber-950 shadow"
              >
                🎮 All {ALL_GAME_IDS.length} Games
              </button>
            </>
          )}
        </div>
      </header>

      {/* Collapsible Invite Friends QR & Roster Strip (Only when browsing gallery) */}
      {!inGame && showInvite && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="shrink-0 glass-card rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            {qrUrl && (
              <img
                src={qrUrl}
                alt="Arcade room QR code"
                className="h-16 w-16 rounded-xl border-2 border-amber-300/60 bg-white p-1 shrink-0"
              />
            )}
            <div>
              <div className="font-display text-lg font-extrabold text-white leading-tight">
                Room Code: <span className="text-amber-300 tracking-widest">{state.roomCode}</span>
              </div>
              <p className="text-xs text-amber-100/75">
                Friends scan this QR code on their phones to play every mini-game you launch live!
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {state.seatOrder.map((pid) => {
              const p = state.players[pid];
              return (
                <div
                  key={pid}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 border border-white/15 px-2.5 py-1 text-xs font-bold"
                >
                  <PlayerAvatar avatar={p.avatar} size="xs" />
                  <span>
                    {p.name}
                    {pid === myPlayerId ? ' (You)' : p.isBot ? ' 🤖' : ''}
                  </span>
                  {p.isBot && (
                    <button
                      onClick={() => send({ type: 'remove-player', playerId: pid })}
                      className="text-rose-300/70 hover:text-rose-200 ml-0.5"
                      title="Remove bot"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              onClick={() => {
                sfx.pop();
                send({ type: 'add-bot' });
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-amber-400/20 border border-amber-300/40 px-2.5 py-1 text-xs font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Bot className="h-3.5 w-3.5" /> + Bot
            </button>
          </div>
        </motion.div>
      )}

      {/* LOCKED 16:9 ACTIVE MINI-GAME SPLIT ARENA (ZERO PAGE SCROLLING!) */}
      {inGame ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          {(isResults || defuseDone) && (
            <div className="shrink-0 glass-card rounded-2xl px-4 py-2 border-2 border-amber-400/60 flex items-center justify-between gap-3">
              <div className="font-display text-base lg:text-lg font-extrabold text-amber-200 flex items-center gap-2 truncate">
                <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
                {winnerPlayer && <PlayerAvatar avatar={winnerPlayer.avatar} size="xs" />}
                <span>{winnerPlayer ? `🏆 ${winnerPlayer.name} Won!` : 'Round Complete!'}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {lastGameId && (
                  <button
                    onClick={() => launchGame(lastGameId)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 px-4 py-1.5 text-xs font-extrabold text-emerald-950 shadow"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Play Again
                  </button>
                )}
                <button
                  onClick={() => send({ type: 'practice-return-lobby' })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-1.5 text-xs font-extrabold text-amber-950 shadow"
                >
                  <Gamepad2 className="h-3.5 w-3.5" /> Pick Another Game
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch overflow-hidden">
            {/* Left Column: Playable Phone Viewport (16:9 Landscape for Snowman Sled Run & Reindeer Derby; 9:16 Portrait for other games!) */}
            <div
              className={`${
                state.miniGame?.gameId === 'sleigh-slalom' || state.miniGame?.gameId === 'pass-defuse'
                  ? 'lg:col-span-6'
                  : 'lg:col-span-5'
              } h-full min-h-0 flex flex-col items-center overflow-hidden`}
            >
              <div className="shrink-0 w-full flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest text-emerald-300 mb-1 px-1">
                <span>
                  {state.miniGame?.gameId === 'sleigh-slalom'
                    ? '📱 Landscape Phone Controller (Arrow Keys / Tilt)'
                    : state.miniGame?.gameId === 'pass-defuse'
                      ? '📱 Landscape Phone Controller (Tap Buttons / Keys)'
                      : '📱 Your Phone Controller'}
                </span>
                <span className="text-amber-200/75">{MINI_GAMES[state.miniGame!.gameId].name}</span>
              </div>
              <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
                <div
                  className={
                    state.miniGame?.gameId === 'sleigh-slalom' ||
                    state.miniGame?.gameId === 'pass-defuse'
                      ? 'w-full max-w-full aspect-[16/9] max-h-full h-auto flex flex-col overflow-hidden'
                      : 'h-full max-h-full aspect-[9/16] max-w-full w-auto flex flex-col overflow-hidden'
                  }
                >
                  <MiniGameController state={state} myPlayerId={myPlayerId} send={send} embedded />
                </div>
              </div>
            </div>

            {/* Right Column: Locked 16:9 Live Host TV Preview */}
            <div
              className={`hidden lg:flex ${
                state.miniGame?.gameId === 'sleigh-slalom' || state.miniGame?.gameId === 'pass-defuse'
                  ? 'lg:col-span-6'
                  : 'lg:col-span-7'
              } h-full min-h-0 flex-col overflow-hidden`}
            >
              <div className="shrink-0 text-[10px] font-extrabold uppercase tracking-widest text-amber-300 mb-1 px-1">
                📺 Live Host TV Preview
              </div>
              <div className="flex-1 min-h-0 relative rounded-3xl glass-card flex items-center justify-center overflow-hidden p-3">
                {state.miniGame?.gameId === 'santa-toss' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <PresentTossHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'quick-draw' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <QuickDrawHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'present-stacker' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <StackerHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'elf-assembly' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <ElfAssemblyHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'shake-off' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <ShakeOffHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'snowball-sniper' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <SnowballSniperHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'drawing-challenge' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <DrawingHostOverlay
                      state={state}
                      myPlayerId={myPlayerId}
                      onVote={(targetId) => {
                        sfx.pop();
                        send({ type: 'mg-vote', targetParticipantId: targetId });
                      }}
                    />
                  </>
                ) : state.miniGame?.gameId === 'carol-mashup' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <CarolMashupHostOverlay
                      state={state}
                      myPlayerId={myPlayerId}
                      onVote={(targetId) => {
                        sfx.pop();
                        send({ type: 'mg-vote', targetParticipantId: targetId });
                      }}
                    />
                  </>
                ) : state.miniGame?.gameId === 'naughty-memory' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <NaughtyMemoryHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'rps' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <RpsHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'holiday-trivia' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <ChristmasTriviaHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'sleigh-slalom' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <SleighSlalomHostOverlay state={state} />
                  </>
                ) : state.miniGame?.gameId === 'majority-rules' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <FunniestElfHostOverlay
                      state={state}
                      myPlayerId={myPlayerId}
                      onVote={(targetId) => {
                        sfx.pop();
                        send({ type: 'mg-elf-vote', targetParticipantId: targetId });
                      }}
                    />
                  </>
                ) : state.miniGame?.gameId === 'pass-defuse' ? (
                  <>
                    <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                    <ReindeerRaceHostOverlay state={state} />
                  </>
                ) : (
                  <div className="w-full h-full overflow-y-auto flex items-center justify-center p-2">
                    <div className="w-full">
                      <MiniGameHostView
                        state={state}
                        onForceEnd={() => send({ type: 'mg-force-end' })}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* 19 MINI-GAME SELECTOR GALLERY (Locked 16:9 Outer Shell, Internal Card Grid Scroll Only if Needed) */
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          {/* Controls bar: Category Filter + Roster Quick Add + Saboteur Test Toggle */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: `All ${ALL_GAME_IDS.length} Games` },
                { id: 'arcade', label: `⚡ Arcade & Reflex (${ARCADE_CAT_COUNT})` },
                { id: 'social', label: `🎭 Social & Crowd (${SOCIAL_CAT_COUNT})` },
                { id: 'brawl', label: `🏆 Group Brawls (${BRAWL_CAT_COUNT})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id as 'all' | MiniGameCategory)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold border transition ${
                    filter === tab.id
                      ? 'bg-amber-400 text-amber-950 border-amber-300'
                      : 'bg-white/5 text-amber-100 border-white/15 hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  sfx.pop();
                  send({ type: 'add-bot' });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15"
              >
                <Bot className="h-3.5 w-3.5 text-emerald-300" /> Players: {state.seatOrder.length} (+Bot)
              </button>
            </div>
          </div>

          {/* Mini-Game Cards Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 pb-2">
              {visibleGames.map((gid) => {
                const m = MINI_GAMES[gid];
                const badgeColor =
                  m.category === 'arcade'
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                    : m.category === 'social'
                      ? 'bg-violet-500/20 text-violet-200 border-violet-400/35'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/35';
                return (
                  <motion.div
                    key={gid}
                    whileHover={{ y: -2 }}
                    className="glass-card rounded-3xl p-4 flex flex-col justify-between gap-3 border-white/15 hover:border-amber-300/60 transition"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        {m.iconSrc ? (
                          <img
                            src={m.iconSrc}
                            alt={m.name}
                            className="h-14 w-14 rounded-2xl object-cover border-2 border-amber-300/80 shadow-[0_6px_16px_rgba(0,0,0,0.45)]"
                          />
                        ) : (
                          <div className="h-14 w-14 rounded-2xl bg-white/5 border border-white/15 flex items-center justify-center text-3xl">
                            {m.emoji}
                          </div>
                        )}
                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${badgeColor}`}>
                          {m.category === 'arcade' ? '1v1 Arcade' : m.category === 'social' ? 'Social Vote' : '3–4 Brawl'}
                        </span>
                      </div>
                      <h3 className="font-display text-base lg:text-lg font-extrabold text-white leading-snug">
                        {m.name}
                      </h3>
                      <p className="text-xs text-amber-100/75 mt-1 leading-relaxed line-clamp-2">{m.tagline}</p>
                    </div>

                    <button
                      onClick={() => launchGame(gid)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 py-2 text-xs lg:text-sm font-extrabold text-amber-950 shadow hover:brightness-105 active:scale-95 transition"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Play Now ({m.durationSec}s)
                    </button>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
