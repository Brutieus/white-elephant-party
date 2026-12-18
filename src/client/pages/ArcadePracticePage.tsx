import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Bot,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gamepad2,
  Monitor,
  Music,
  Pencil,
  Play,
  RotateCcw,
  Shuffle,
  Trash2,
  Trophy,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ClientMessage,
  MiniGameCategory,
  MiniGameId,
  RoomState,
  ServerMessage,
} from '../../shared/types';
import { ENABLED_MINI_GAME_IDS, MINI_GAMES } from '../../shared/catalog';
import { RoomSocket } from '../lib/socket';
import { sfx } from '../lib/sound';
import { santaVoice } from '../lib/santa';
import { homeMusic } from '../lib/homeMusic';
import {
  formatArcadeBestScore,
  getPassportCount,
  loadArcadeProgress,
  medalIconSrc,
  recordArcadeResult,
  saveArcadeProfile,
  type ArcadeProgressState,
} from '../lib/arcadeProgress';
import { LandscapeViewportShell } from '../components/LandscapeViewportShell';
import { NorthPoleVillageStage } from '../components/NorthPoleVillageStage';
import { MiniGameController } from '../minigames/MiniGameController';
import { MiniGameTvOverlay } from '../components/MiniGameTvOverlay';
import { MayhemPlayerNameplate } from '../components/HostLobbyOverlay';
import { CharacterCollageSelector } from '../components/CharacterCollageSelector';
import {
  AutoFitText,
  MayhemGroovedPlaque,
  MayhemPlaqueHeader,
  MayhemWoodButton,
  MayhemWoodCardTile,
  MayhemWoodIconButton,
  SnowCapTop,
} from '../components/MayhemWoodUI';
import { PhoneGestureIcon, getMiniGameBriefing } from '../components/PhoneGestureIcon';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { FullscreenToggleButton } from '../components/FullscreenPrompt';

interface ArcadePracticePageProps {
  roomCode: string;
  initialMode: 'solo' | 'friends';
  onExit: () => void;
}

const ALL_GAME_IDS = ENABLED_MINI_GAME_IDS;
const ARCADE_CAT_COUNT = ALL_GAME_IDS.filter((id) => MINI_GAMES[id].category === 'arcade').length;
const SOCIAL_CAT_COUNT = ALL_GAME_IDS.filter((id) => MINI_GAMES[id].category === 'social').length;
const BRAWL_CAT_COUNT = ALL_GAME_IDS.filter((id) => MINI_GAMES[id].category === 'brawl').length;

function safeSessionGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore strict iOS Private / WebView storage errors
  }
}

export function ArcadePracticePage({ roomCode, initialMode, onExit }: ArcadePracticePageProps) {
  const [progress, setProgress] = useState<ArcadeProgressState>(() => loadArcadeProgress());
  const [state, setState] = useState<RoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [musicMuted, setMusicMuted] = useState(() => homeMusic.isMuted());

  const [arcadeMode, setArcadeMode] = useState<'solo' | 'friends'>(initialMode);
  const [showFriendsDrawer, setShowFriendsDrawer] = useState(initialMode === 'friends');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [draftName, setDraftName] = useState(progress.playerName);
  const [draftAvatar, setDraftAvatar] = useState(progress.playerAvatar);

  const [filter, setFilter] = useState<'all' | MiniGameCategory>('all');
  const [selectedGameId, setSelectedGameId] = useState<MiniGameId>(ALL_GAME_IDS[0]);
  const [lastGameId, setLastGameId] = useState<MiniGameId | null>(null);
  const [showTvPreview, setShowTvPreview] = useState(true);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  const socketRef = useRef<RoomSocket | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const recordedSeedRef = useRef<string>('');
  const profileRef = useRef({ name: progress.playerName, avatar: progress.playerAvatar });
  profileRef.current = { name: progress.playerName, avatar: progress.playerAvatar };

  const joinUrl = `${window.location.origin}/?mode=join&room=${roomCode}&arcade=1`;

  useEffect(() => {
    return homeMusic.subscribe(() => setMusicMuted(homeMusic.isMuted()));
  }, []);

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#071512', light: '#fdf8ef' },
    })
      .then(setQrUrl)
      .catch(() => {});
  }, [joinUrl]);

  useEffect(() => {
    const sock = new RoomSocket(
      roomCode,
      (msg: ServerMessage) => {
        if (msg.type === 'joined') {
          setMyPlayerId(msg.playerId);
          setState(msg.state);
          safeSessionSet(`wep_arcade_pid_${roomCode}`, msg.playerId);
        } else if (msg.type === 'state') {
          setState(msg.state);
          if (msg.yourPlayerId) {
            setMyPlayerId(msg.yourPlayerId);
            safeSessionSet(`wep_arcade_pid_${roomCode}`, msg.yourPlayerId);
          }
        }
      },
      setConnected,
      () => {
        const saved = safeSessionGet(`wep_arcade_pid_${roomCode}`);
        sock.send({
          type: 'practice-init',
          playerId: saved || undefined,
          name: profileRef.current.name || 'Player 1',
          avatar: profileRef.current.avatar || '🎅',
          botCount: initialMode === 'solo' ? 3 : 2,
        });
      }
    );
    socketRef.current = sock;
    return () => sock.close();
  }, [roomCode, initialMode]);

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

  const inGame = Boolean(state && state.phase === 'minigame' && state.miniGame);

  // Duck background music softly during active mini-game play, restore in Arcade Hub!
  useEffect(() => {
    homeMusic.setDucked(inGame);
    return () => homeMusic.setDucked(false);
  }, [inGame]);

  // Persist completed Arcade game scores & medals to localStorage!
  useEffect(() => {
    const mg = state?.miniGame;
    if (!mg || mg.stage !== 'results' || !myPlayerId) return;
    const key = `${mg.gameId}:${mg.seed}`;
    if (recordedSeedRef.current === key) return;
    recordedSeedRef.current = key;
    const rawScore = mg.scores[myPlayerId] ?? 0;
    const myScore =
      mg.gameId === 'present-stacker'
        ? (mg.stackerHeights?.[myPlayerId] ?? Math.min(100, Math.round(rawScore / 10)))
        : rawScore;
    const won = mg.winnerId === myPlayerId;
    const res = recordArcadeResult(mg.gameId, myScore, won);
    setProgress(res.progress);
  }, [state?.miniGame?.stage, state?.miniGame?.gameId, state?.miniGame?.seed, myPlayerId]);

  const send = useCallback((msg: ClientMessage) => socketRef.current?.send(msg), []);

  const visibleGames = ALL_GAME_IDS.filter(
    (id) => filter === 'all' || MINI_GAMES[id].category === filter
  );

  // Ensure selectedGameId stays within active filter
  useEffect(() => {
    if (visibleGames.length > 0 && !visibleGames.includes(selectedGameId)) {
      setSelectedGameId(visibleGames[0]);
    }
  }, [filter, selectedGameId, visibleGames]);

  const launchGame = useCallback(
    (gameId: MiniGameId) => {
      sfx.jingleChime();
      setLastGameId(gameId);
      setSelectedGameId(gameId);
      setShowFriendsDrawer(false);
      setShowProfileModal(false);
      send({ type: 'practice-launch', gameId });
    },
    [send]
  );

  const launchRandomGame = useCallback(() => {
    const pool = visibleGames.length > 1
      ? visibleGames.filter((id) => id !== lastGameId)
      : ALL_GAME_IDS;
    const pick = pool[Math.floor(Math.random() * pool.length)] || ALL_GAME_IDS[0];
    launchGame(pick);
  }, [visibleGames, lastGameId, launchGame]);

  const returnToShelf = useCallback(() => {
    sfx.pop();
    send({ type: 'practice-return-lobby' });
  }, [send]);

  const handleSaveProfile = () => {
    sfx.jingleChime();
    const updated = saveArcadeProfile(draftName, draftAvatar);
    setProgress(updated);
    setShowProfileModal(false);
    // Sync updated name & 3D avatar to live room immediately (preserve exact bot count without counting human friends!)
    const currentBotCount = Object.values(state?.players || {}).filter((p) => p.isBot).length;
    send({
      type: 'practice-init',
      playerId: myPlayerId || undefined,
      name: updated.playerName,
      avatar: updated.playerAvatar,
      botCount: currentBotCount,
    });
  };

  const scrollCarousel = (dir: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    sfx.pop();
    el.scrollBy({ left: dir * 280, behavior: 'smooth' });
  };

  // ==================== LOADING STATE (OVER 3D VILLAGE) ====================
  if (!state || !myPlayerId) {
    return (
      <LandscapeViewportShell active>
        <NorthPoleVillageStage />
        <div className="relative z-10 h-full w-full flex items-center justify-center p-4">
          <MayhemWoodCardTile className="px-6 py-4 text-center max-w-md">
            <Gamepad2 className="h-10 w-10 text-amber-300 mx-auto mb-2 animate-bounce" />
            <div className="font-display text-2xl font-black text-amber-100">
              Opening North Pole Toyshop Arcade…
            </div>
            <div className="text-xs font-bold text-amber-200/80 mt-1">Room {roomCode}</div>
          </MayhemWoodCardTile>
        </div>
      </LandscapeViewportShell>
    );
  }

  // ==================== ACTIVE MINI-GAME PLAY ====================
  if (inGame && state.miniGame) {
    const activeMeta = MINI_GAMES[state.miniGame.gameId];
    const isLandscapeGame =
      state.miniGame.gameId === 'sleigh-slalom' || state.miniGame.gameId === 'pass-defuse';

    // MOBILE FULL-BLEED LAUNCH (Fixes Audit Bug #3 — zero 110px double-header crushing Reindeer Derby & Sled Run!)
    if (!isDesktop) {
      return (
        <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#091526]">
          <button
            type="button"
            onClick={returnToShelf}
            className="fixed top-2 left-2 z-[60] inline-flex items-center gap-1 rounded-xl bg-[#2a1409]/85 border border-[#e6b164]/80 px-2.5 py-1 text-[11px] font-black text-amber-100 shadow-xl backdrop-blur-xs active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-amber-300" /> Arcade
          </button>

          <MiniGameController
            state={state}
            myPlayerId={myPlayerId}
            send={send}
            embedded={false}
            onPlayAgain={lastGameId ? () => launchGame(lastGameId) : undefined}
            onRandomNext={launchRandomGame}
            onReturnArcade={returnToShelf}
          />
        </div>
      );
    }

    // DESKTOP / LARGE TABLET PLAY WITH OPTIONAL LIVE TV PREVIEW SPLIT
    return (
      <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#120905] px-4 py-2.5 gap-2.5 select-none">

        {/* Compact 3D Walnut Top Bar */}
        <header className="h-12 shrink-0 flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-b from-[#5a2d12]/95 to-[#331808]/95 border-2 border-[#e6b164] px-3.5 shadow-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={returnToShelf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-black/35 border border-amber-300/60 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-black/50 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Arcade Shelf
            </button>
            <span className="font-display text-lg font-black text-white truncate">
              {activeMeta.name}
            </span>
            <span className="rounded-full bg-amber-400/20 border border-amber-300/60 px-2.5 py-0.5 text-[11px] font-black text-amber-200">
              ROOM {state.roomCode}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.pop();
                setShowTvPreview((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                showTvPreview
                  ? 'bg-emerald-600/35 border-emerald-300 text-emerald-100'
                  : 'bg-white/10 border-white/20 text-amber-100'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" /> {showTvPreview ? 'Hide TV Preview' : 'Show TV Preview'}
            </button>
            {lastGameId && (
              <button
                type="button"
                onClick={() => launchGame(lastGameId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 border border-emerald-100 px-3 py-1.5 text-xs font-black text-emerald-950 shadow cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Replay
              </button>
            )}
            <button
              type="button"
              onClick={launchRandomGame}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 border border-yellow-100 px-3 py-1.5 text-xs font-black text-amber-950 shadow cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5" /> Random
            </button>
            <FullscreenToggleButton compact />
          </div>
        </header>

        {/* Split Arena: Phone Controller + Optional 16:9 Live Host TV Preview (`MiniGameTvOverlay`) */}
        <div className="flex-1 min-h-0 grid grid-cols-12 gap-4 items-stretch overflow-hidden">
          <div
            className={`${
              showTvPreview
                ? isLandscapeGame
                  ? 'col-span-6'
                  : 'col-span-5'
                : 'col-span-12'
            } h-full min-h-0 flex items-center justify-center overflow-hidden`}
          >
            <div
              className={
                isLandscapeGame
                  ? 'w-full max-w-full aspect-[16/9] max-h-full h-auto flex flex-col overflow-hidden'
                  : 'h-full max-h-full aspect-[9/16] max-w-full w-auto flex flex-col overflow-hidden'
              }
            >
              <MiniGameController
                state={state}
                myPlayerId={myPlayerId}
                send={send}
                embedded
                onPlayAgain={lastGameId ? () => launchGame(lastGameId) : undefined}
                onRandomNext={launchRandomGame}
                onReturnArcade={returnToShelf}
              />
            </div>
          </div>

          {showTvPreview && (
            <div
              className={`${
                isLandscapeGame ? 'col-span-6' : 'col-span-7'
              } h-full min-h-0 flex flex-col overflow-hidden`}
            >
              <div className="flex-1 min-h-0 relative rounded-3xl border-[3px] border-[#e6b164] bg-[#0a1526] overflow-hidden shadow-2xl">
                <MiniGameTvOverlay state={state} send={send} myPlayerId={myPlayerId} />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== 3D NORTH POLE TOYSHOP ARCADE HUB (OVER LIVE 3D VILLAGE!) ====================
  const passportCount = getPassportCount(progress, ALL_GAME_IDS);
  const focusedMeta = MINI_GAMES[selectedGameId] || MINI_GAMES[ALL_GAME_IDS[0]];
  const focusedBriefing = getMiniGameBriefing(focusedMeta.id);
  const focusedRecord = progress.games[focusedMeta.id];

  return (
    <LandscapeViewportShell active>
      <NorthPoleVillageStage />

      <div className="relative z-10 h-full w-full flex flex-col justify-between px-3 sm:px-6 pt-1.5 sm:pt-3 pb-1.5 sm:pb-3.5 gap-1.5 sm:gap-2.5 overflow-hidden select-none">
        {/* Soft vignette so 3D walnut arcade booths pop over animated village */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#081224]/55 via-[#081224]/30 to-[#081224]/72 -z-10" />

        {/* 1. TOP SNOW-CAPPED WALNUT ARCADE HEADER */}
        <header className="shrink-0 flex items-center justify-between gap-2.5">
          {/* Left: Home + Editable Player Profile Medallion */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                sfx.pop();
                onExit();
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#2a1409]/92 border-2 border-[#e6b164] px-3 py-1.5 text-xs font-black text-amber-100 shadow-lg hover:brightness-110 active:scale-95 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-amber-300" /> Home
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.pop();
                setDraftName(progress.playerName);
                setDraftAvatar(progress.playerAvatar);
                setShowProfileModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-[#5a2d12]/95 to-[#331808]/95 border-2 border-[#e6b164] px-2.5 py-1 shadow-lg hover:brightness-110 active:scale-95 cursor-pointer min-w-0"
              title="Customize Character & Name"
            >
              <PlayerAvatar avatar={progress.playerAvatar} size="xs" />
              <span className="font-display text-xs sm:text-sm font-black text-amber-50 truncate max-w-[92px]">
                {progress.playerName}
              </span>
              <Pencil className="h-3 w-3 text-amber-300 shrink-0" />
            </button>
          </div>

          {/* Center: Calibrated Crimson Ribbon "North Pole Arcade" + Passport Pill */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <MayhemPlaqueHeader tone="red" size="md" className="w-[min(36vw,295px)]! max-h-[54px]">
              <Gamepad2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-200 shrink-0" />
              <span>North Pole Arcade</span>
            </MayhemPlaqueHeader>
            <div className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-[#2a1409]/92 border-2 border-amber-300/80 px-3 py-1 text-xs font-black text-amber-200 shadow-lg">
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              <span>
                {passportCount} / {ALL_GAME_IDS.length} Played
              </span>
            </div>
          </div>

          {/* Right: Instant Solo vs. Friends Toggle + Music + Fullscreen */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex rounded-2xl bg-[#241106]/95 border-2 border-[#e6b164] p-0.5 shadow-lg">
              <button
                type="button"
                onClick={() => {
                  sfx.pop();
                  setArcadeMode('solo');
                  setShowFriendsDrawer(false);
                }}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-black transition cursor-pointer ${
                  arcadeMode === 'solo'
                    ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 shadow'
                    : 'text-amber-100/80 hover:text-white'
                }`}
              >
                <Bot className="h-3.5 w-3.5" /> Solo
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.pop();
                  setArcadeMode('friends');
                  setShowFriendsDrawer((v) => !v);
                }}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-black transition cursor-pointer ${
                  arcadeMode === 'friends'
                    ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-emerald-950 shadow'
                    : 'text-amber-100/80 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" /> Friends ({state.seatOrder.length})
              </button>
            </div>

            <MayhemWoodIconButton
              type="button"
              size="sm"
              onClick={() => homeMusic.toggleMute()}
              title={musicMuted ? 'Play Music' : 'Mute Music'}
              aria-label={musicMuted ? 'Play Music' : 'Mute Music'}
            >
              {musicMuted ? (
                <VolumeX className="h-4 w-4 text-rose-300" />
              ) : (
                <Music className="h-4 w-4 text-emerald-300" />
              )}
            </MayhemWoodIconButton>
            <FullscreenToggleButton compact />
          </div>
        </header>

        {/* 2. SNOW-CAPPED WOODEN CATEGORY FILTER STRIP */}
        <div className="shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { id: 'all', label: `All (${ALL_GAME_IDS.length})` },
              { id: 'arcade', label: `Arcade (${ARCADE_CAT_COUNT})` },
              { id: 'social', label: `Social (${SOCIAL_CAT_COUNT})` },
              { id: 'brawl', label: `Brawls (${BRAWL_CAT_COUNT})` },
            ].map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    sfx.pop();
                    setFilter(tab.id as 'all' | MiniGameCategory);
                  }}
                  className={`rounded-full border-2 px-3.5 py-1 text-xs font-black transition whitespace-nowrap cursor-pointer shadow ${
                    active
                      ? 'bg-gradient-to-b from-[#fde047] to-[#eab308] border-white text-[#421f07] scale-[1.03]'
                      : 'bg-[#2a1409]/88 border-[#c99559]/75 text-amber-100 hover:bg-[#3f1f0e]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={launchRandomGame}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-rose-500 to-red-700 border-2 border-amber-200 px-3.5 py-1 text-xs font-black text-white shadow hover:brightness-110 active:scale-95 whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5" /> Random
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`h-2.5 w-2.5 rounded-full border border-white/60 ${
                connected ? 'bg-emerald-400' : 'bg-rose-500'
              }`}
            />
            <span className="rounded-full bg-[#2a1409]/90 border border-amber-300/60 px-2.5 py-0.5 text-[11px] font-black text-amber-200">
              ROOM {state.roomCode}
            </span>
          </div>
        </div>

        {/* 3. SWIPEABLE 3D GAME BOOTH / CARTRIDGE CAROUSEL (3 Large Cards on Landscape Phone, 5 on Desktop) */}
        <div className="relative flex-1 min-h-0 flex items-center">
          <button
            type="button"
            onClick={() => scrollCarousel(-1)}
            aria-label="Scroll games left"
            className="absolute left-0 z-20 h-11 w-11 rounded-full bg-gradient-to-b from-[#7a411e] to-[#3c1c09] border-2 border-[#fde047] flex items-center justify-center text-amber-100 shadow-2xl hover:scale-105 active:scale-95 cursor-pointer"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <div
            ref={carouselRef}
            className="flex-1 h-full min-h-0 flex items-center gap-3 overflow-x-auto snap-x snap-mandatory px-11 sm:px-12 py-0.5 sm:py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {visibleGames.map((gid) => {
              const m = MINI_GAMES[gid];
              const b = getMiniGameBriefing(gid);
              const rec = progress.games[gid];
              const isSelected = selectedGameId === gid;
              const isLandscape = b.orientation === 'landscape';
              const medalImg = medalIconSrc(rec?.medal);

              return (
                <motion.button
                  key={gid}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      launchGame(gid);
                    } else {
                      sfx.pop();
                      setSelectedGameId(gid);
                    }
                  }}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.97 }}
                  className={`relative snap-center shrink-0 h-full max-h-[346px] aspect-[345/394] cursor-pointer select-none transition ${
                    isSelected
                      ? 'scale-[1.03] drop-shadow-[0_0_26px_rgba(253,224,71,0.65)]'
                      : 'opacity-92 hover:opacity-100 drop-shadow-[0_12px_22px_rgba(0,0,0,0.75)]'
                  }`}
                >
                  {/* Aspect-Locked 3D Toyshop Carnival Booth Frame */}
                  <img
                    src="/art/ui/game-kit/arcade-booth-frame.png"
                    alt=""
                    draggable={false}
                    className={`pointer-events-none h-full w-full object-fill select-none ${
                      isSelected ? 'brightness-110' : 'brightness-95'
                    }`}
                  />

                  {/* Strict Indented Booth Alcove Safe-Box (Inside Pillars, Below Awning, Above Counter) */}
                  <div
                    className="absolute z-10 flex flex-col items-center justify-between text-center overflow-hidden px-1 py-1"
                    style={{ left: '22%', right: '22%', top: '34%', bottom: '13.5%' }}
                  >
                    {/* Hero Cartridge Artwork + Corner Badges */}
                    <div className="relative w-full aspect-[16/10] rounded-lg overflow-hidden border-[1.5px] border-amber-300/85 bg-[#0c1a2e] shadow-inner shrink-0">
                      {m.iconSrc ? (
                        <img
                          src={m.iconSrc}
                          alt={m.name}
                          draggable={false}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-3xl">
                          {m.emoji}
                        </div>
                      )}

                      {/* Top-Left Duration */}
                      <span className="absolute top-1 left-1 rounded-full bg-black/75 border border-amber-300/65 px-1.5 py-0 text-[9px] font-black text-amber-100">
                        {m.durationSec}s
                      </span>

                      {/* Top-Right 3D Ribboned Medal */}
                      {medalImg && (
                        <img
                          src={medalImg}
                          alt={`${rec?.medal ?? ''} Medal`}
                          draggable={false}
                          className="absolute top-0.5 right-0.5 h-7 w-7 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
                        />
                      )}
                    </div>

                    {/* Centered Auto-Fitting Game Title + 3-Word Goal Inside Walnut Alcove */}
                    <div className="w-full min-w-0 flex flex-col items-center justify-center gap-0.5 my-auto">
                      <AutoFitText
                        maxPx={15}
                        minPx={9}
                        maxLines={1}
                        className="w-full font-display font-black text-[#fff8ea] text-center leading-tight drop-shadow"
                      >
                        {m.name}
                      </AutoFitText>
                      <AutoFitText
                        maxPx={10}
                        minPx={7}
                        maxLines={1}
                        className="w-full font-black uppercase tracking-wider text-[#fde047] text-center leading-tight"
                      >
                        {b.threeWordGoal}
                      </AutoFitText>
                    </div>

                    {/* Bottom Orientation + Best Score Centered Above Counter Ledge */}
                    <div className="w-full flex items-center justify-between gap-1 pt-1 border-t border-white/15 shrink-0">
                      <span
                        className={`rounded-full px-1.5 py-0 text-[8.5px] font-black uppercase ${
                          isLandscape
                            ? 'bg-amber-400/25 text-amber-200 border border-amber-300/50'
                            : 'bg-emerald-500/20 text-emerald-200 border border-emerald-300/50'
                        }`}
                      >
                        {isLandscape ? 'Landscape' : 'Portrait'}
                      </span>

                      <span className="text-[9.5px] font-black text-amber-100 tabular-nums truncate">
                        {rec ? formatArcadeBestScore(gid, rec.bestScore) : 'New!'}
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollCarousel(1)}
            aria-label="Scroll games right"
            className="absolute right-0 z-20 h-11 w-11 rounded-full bg-gradient-to-b from-[#7a411e] to-[#3c1c09] border-2 border-[#fde047] flex items-center justify-center text-amber-100 shadow-2xl hover:scale-105 active:scale-95 cursor-pointer"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>

        {/* 4. BOTTOM GROOVED CARTRIDGE ACTION DOCK */}
        <footer className="shrink-0">
          <MayhemGroovedPlaque
            size="sm"
            className="w-full flex items-center justify-between gap-2 sm:gap-3"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <PhoneGestureIcon gameId={focusedMeta.id} size="sm" showBadge={false} className="hidden sm:inline-flex" />
              <div className="text-left min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <AutoFitText
                    maxPx={18}
                    minPx={12}
                    maxLines={1}
                    className="font-display font-black text-white leading-tight"
                  >
                    {focusedMeta.name}
                  </AutoFitText>
                  {focusedRecord && (() => {
                    const focusedMedalSrc = medalIconSrc(focusedRecord.medal);
                    return (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/60 px-2 py-0.5 text-[10px] font-black text-amber-200 shrink-0">
                        {focusedMedalSrc && (
                          <img src={focusedMedalSrc} alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
                        )}
                        <span>
                          Best {formatArcadeBestScore(focusedMeta.id, focusedRecord.bestScore)} · {focusedRecord.wins}W/{focusedRecord.plays}P
                        </span>
                      </span>
                    );
                  })()}
                </div>
                <AutoFitText
                  maxPx={12}
                  minPx={9}
                  maxLines={1}
                  className="font-bold text-amber-100/90 leading-snug"
                >
                  {focusedBriefing.controlLabel} — {focusedMeta.tagline}
                </AutoFitText>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <MayhemWoodButton
                variant="red"
                size="sm"
                showHolly={false}
                onClick={launchRandomGame}
              >
                <Shuffle className="h-4 w-4" /> Random Game
              </MayhemWoodButton>
              <MayhemWoodButton
                variant="green"
                size="md"
                showHolly={false}
                onClick={() => launchGame(focusedMeta.id)}
              >
                <Play className="h-5 w-5 fill-current" /> Play Now!
              </MayhemWoodButton>
            </div>
          </MayhemGroovedPlaque>
        </footer>

        {/* SLIDE-OUT FRIENDS INVITE & ROSTER DRAWER (Reusing Exact Pristine 3D `/art/ui/host-qr-frame.png`!) */}
        <AnimatePresence>
          {showFriendsDrawer && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
            >
              <motion.div
                initial={{ scale: 0.94, y: 12 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 8 }}
                className="relative w-full max-w-4xl max-h-[92%] rounded-[2rem] bg-gradient-to-b from-[#6e3d1c]/98 via-[#4a260f]/98 to-[#2c1406]/98 border-[3px] border-[#e6b164] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.9)] grid grid-cols-12 gap-5 items-center overflow-hidden"
              >
                <SnowCapTop />
                <button
                  type="button"
                  onClick={() => setShowFriendsDrawer(false)}
                  className="absolute top-3 right-3 z-30 rounded-full bg-black/45 border border-amber-300/60 p-1.5 text-amber-100 hover:bg-black/70 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>

                {/* Left 5 Cols: Exact Unified SVG 3D Bow-Topped Walnut QR Frame (`380 x 438`) */}
                <div className="col-span-5 flex items-center justify-center h-full">
                  <svg
                    viewBox="0 0 380 438"
                    className="max-h-[380px] max-w-full h-auto w-auto block drop-shadow-[0_14px_28px_rgba(0,0,0,0.7)]"
                    role="img"
                    aria-label={`Scan QR or join Arcade Room ${state.roomCode}`}
                  >
                    <image
                      href="/art/ui/host-qr-frame.png"
                      x="0"
                      y="0"
                      width="380"
                      height="438"
                      preserveAspectRatio="xMidYMid meet"
                    />
                    {qrUrl && (
                      <image
                        href={qrUrl}
                        x="104"
                        y="82"
                        width="172"
                        height="170"
                        preserveAspectRatio="xMidYMid meet"
                        style={{ mixBlendMode: 'multiply' }}
                      />
                    )}
                    <text
                      x="194"
                      y="386"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="33"
                      fontWeight="900"
                      letterSpacing="5"
                      fill="#5c1414"
                      fontFamily="var(--font-display, system-ui, sans-serif)"
                    >
                      {state.roomCode}
                    </text>
                  </svg>
                </div>

                {/* Right 7 Cols: Joined Friends & Bots (`MayhemPlayerNameplate`) */}
                <div className="col-span-7 flex flex-col justify-between h-full gap-3 min-h-0">
                  <div>
                    <h2 className="font-display text-2xl font-black text-white">
                      Play Arcade With Friends!
                    </h2>
                    <p className="text-xs font-bold text-amber-100/85 mt-0.5">
                      Friends scan the QR code on their phones to play every mini-game you launch live!
                    </p>
                  </div>

                  <div className="flex-1 min-h-0 max-h-[220px] overflow-y-auto grid grid-cols-2 gap-2 pr-1">
                    {state.seatOrder.map((pid) => {
                      const p = state.players[pid];
                      if (!p) return null;
                      return (
                        <div key={pid} className="relative flex items-center">
                          <div className="w-full">
                            <MayhemPlayerNameplate
                              avatar={p.avatar}
                              name={pid === myPlayerId ? `${p.name} (You)` : p.name}
                              compact
                              isBot={p.isBot}
                            />
                          </div>
                          {p.isBot && (
                            <button
                              type="button"
                              onClick={() => {
                                sfx.pop();
                                send({ type: 'remove-player', playerId: pid });
                              }}
                              className="absolute right-1.5 top-1.5 z-30 rounded-full bg-rose-700/90 border border-rose-200 p-1 text-white hover:bg-rose-600 cursor-pointer"
                              title="Remove Bot"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.pop();
                          send({ type: 'add-bot' });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/25 border border-amber-300/75 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-amber-400/35 cursor-pointer"
                      >
                        <Bot className="h-4 w-4" /> + Add Bot
                      </button>
                      <a
                        href={joinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/25 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-white/20"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> 2nd Player Tab
                      </a>
                    </div>

                    <MayhemWoodButton
                      variant="green"
                      size="sm"
                      showHolly={false}
                      onClick={() => setShowFriendsDrawer(false)}
                    >
                      Done — Pick a Game!
                    </MayhemWoodButton>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3D CHARACTER & NAME CUSTOMIZER MODAL (Reusing `CharacterCollageSelector`!) */}
        <AnimatePresence>
          {showProfileModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-xs p-4"
            >
              <motion.div
                initial={{ scale: 0.94 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0.94 }}
                className="relative w-full max-w-4xl h-[90%] rounded-[2rem] bg-gradient-to-b from-[#6e3d1c]/98 via-[#4a260f]/98 to-[#2c1406]/98 border-[3px] border-[#e6b164] p-4 shadow-2xl flex items-center justify-between gap-4 overflow-hidden"
              >
                <SnowCapTop />
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="absolute top-3 right-3 z-40 rounded-full bg-black/45 border border-amber-300/60 p-1.5 text-amber-100 hover:bg-black/70 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>

                {/* Left 58%: Full-Body 3D Character Lineup */}
                <div className="w-[58%] h-full min-h-0 flex items-center justify-center">
                  <CharacterCollageSelector
                    selectedAvatar={draftAvatar}
                    onSelect={setDraftAvatar}
                  />
                </div>

                {/* Right 40%: Name Input + Preview Nameplate + Save */}
                <div className="w-[40%] flex flex-col items-center justify-center gap-3.5 pr-2">
                  <img
                    src="/art/ui/name-header.png"
                    alt="Name"
                    draggable={false}
                    className="w-44 h-auto object-contain drop-shadow"
                  />
                  <input
                    type="text"
                    maxLength={16}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Your Name"
                    className="w-full rounded-2xl border-[2.5px] border-white/90 bg-[#dfd8d5]/90 px-3 py-2 text-center font-display text-xl font-black text-[#5c1414] focus:border-amber-300 focus:outline-none select-text"
                  />
                  <div className="w-full max-w-[260px]">
                    <MayhemPlayerNameplate
                      avatar={draftAvatar}
                      name={draftName.trim() || 'Player 1'}
                      compact
                    />
                  </div>
                  <MayhemWoodButton
                    variant="green"
                    size="md"
                    showHolly={false}
                    onClick={handleSaveProfile}
                  >
                    <span>Save Profile</span>
                  </MayhemWoodButton>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </LandscapeViewportShell>
  );
}
