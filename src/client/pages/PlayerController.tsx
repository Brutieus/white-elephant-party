import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  Hand,
  Music,
  Pause,
  Play,
  Repeat,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Swords,
  Timer,
  Trophy,
  Unlock,
  VolumeX,
} from 'lucide-react';
import type { ClientMessage, RoomState, ServerMessage } from '../../shared/types';
import { AVATARS, MINI_GAMES } from '../../shared/catalog';
import {
  getEligibleChallengeTargets,
  isPlayerLocked,
  isPlayerOnHotSeatCooldown,
  isPlayerPadlocked,
} from '../../shared/logic';
import { RoomSocket } from '../lib/socket';
import { useWakeLock } from '../lib/wakeLock';
import { sfx } from '../lib/sound';
import { AVATAR_3D_MAP, PlayerAvatar } from '../components/PlayerAvatar';
import { MiniGameController } from '../minigames/MiniGameController';
import { CharacterCollageSelector } from '../components/CharacterCollageSelector';
import {
  AutoFitText,
  MayhemGroovedPlaque,
  MayhemPlaqueHeader,
  MayhemWoodButton,
  MayhemWoodCardTile,
  MayhemWoodIconButton,
} from '../components/MayhemWoodUI';
import { MayhemPlayerNameplate } from '../components/HostLobbyOverlay';
import { UnwrappingGift3D, WrappedGift3D } from '../components/WrappedGift3D';
import { FullscreenToggleButton } from '../components/FullscreenPrompt';
import { LandscapeViewportShell } from '../components/LandscapeViewportShell';
import { PeekListDrawer } from '../components/PeekListDrawer';
import { DirectHandoffCard } from '../components/DirectHandoffCard';
import { BleachersBar } from '../components/BleachersBar';
import { homeMusic } from '../lib/homeMusic';

interface PlayerControllerProps {
  initialRoomCode: string;
  onExit: () => void;
  onLobbyStateChange?: (inLobby: boolean) => void;
}

export function PlayerController({
  initialRoomCode,
  onExit,
  onLobbyStateChange,
}: PlayerControllerProps) {
  const urlIsArcade =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('arcade') === '1';
  const [roomCode, setRoomCode] = useState(initialRoomCode.slice(0, 4));
  const [joinStep, setJoinStep] = useState<'code' | 'character'>(() =>
    initialRoomCode.length >= 4 ? 'character' : 'code'
  );
  const [joinedRoom, setJoinedRoom] = useState(initialRoomCode.length >= 4 ? initialRoomCode : '');
  const [state, setState] = useState<RoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showCaptainControls, setShowCaptainControls] = useState(false);
  const [musicMuted, setMusicMuted] = useState(() => homeMusic.isMuted());

  useEffect(() => {
    return homeMusic.subscribe(() => setMusicMuted(homeMusic.isMuted()));
  }, []);

  const isArcadeSession =
    urlIsArcade ||
    Boolean(state?.practiceMode) ||
    Boolean(joinedRoom && sessionStorage.getItem(`wep_arcade_flag_${joinedRoom}`) === '1');

  // Join form
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [secretContents, setSecretContents] = useState('');

  // Main Game 3D Phone Controller interactive UI state
  const [peekDrawerOpen, setPeekDrawerOpen] = useState(false);
  const [gearMenuOpen, setGearMenuOpen] = useState(false);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const [inlinePeekGiftId, setInlinePeekGiftId] = useState<string | null>(null);
  const [brawlMode, setBrawlMode] = useState<'steal' | 'swap'>('steal');
  const [swapSelection, setSwapSelection] = useState<string[]>([]);
  const [bombHoldPct, setBombHoldPct] = useState(0);
  const [continueSecsLeft, setContinueSecsLeft] = useState(0);
  const [activePeekToastId, setActivePeekToastId] = useState<number | null>(null);

  // Auto-dismiss non-blocking Elf Peek Toast cleanly after 4.5s
  useEffect(() => {
    const toast = state?.nonBlockingPeekToast;
    if (!toast || toast.playerId === myPlayerId) return;
    setActivePeekToastId(toast.id);
    const id = setTimeout(() => {
      setActivePeekToastId((cur) => (cur === toast.id ? null : cur));
    }, 4500);
    return () => clearTimeout(id);
  }, [state?.nonBlockingPeekToast?.id, myPlayerId]);

  const socketRef = useRef<RoomSocket | null>(null);
  const pendingJoinRef = useRef<ClientMessage | null>(null);
  const wakeLocked = useWakeLock(Boolean(myPlayerId));

  // Reset phase-local selections when phase or turn changes
  useEffect(() => {
    setSelectedChallengeId(null);
    setInlinePeekGiftId(null);
    setSwapSelection([]);
    setBrawlMode('steal');
    setGearMenuOpen(false);
  }, [state?.phase, state?.globalTurnCounter, state?.reward?.winnerId]);

  // Tactile buzz when Hot Potato Bomb lands on this phone!
  useEffect(() => {
    if (
      myPlayerId &&
      state?.phase === 'chaos' &&
      state.chaos?.eventId === 'hot-potato' &&
      !state.chaos.bombExploded &&
      state.chaos.bombHolderId === myPlayerId
    ) {
      sfx.bombTick();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([90, 40, 90]);
        } catch {
          // ignore unsupported vibration
        }
      }
    }
  }, [myPlayerId, state?.phase, state?.chaos?.eventId, state?.chaos?.bombExploded, state?.chaos?.bombHolderId]);

  // Hot Potato 2.5s auto-jump progress bar
  useEffect(() => {
    const chaos = state?.chaos;
    if (state?.phase !== 'chaos' || chaos?.eventId !== 'hot-potato' || chaos.bombExploded) {
      setBombHoldPct(0);
      return;
    }
    const id = setInterval(() => {
      const elapsed = Date.now() - (chaos.bombHoldSince || Date.now());
      setBombHoldPct(Math.min(100, (elapsed / 2500) * 100));
    }, 80);
    return () => clearInterval(id);
  }, [state?.phase, state?.chaos?.eventId, state?.chaos?.bombExploded, state?.chaos?.bombHoldSince]);

  // Clock-skew-proof Continue Gate countdown for thumb-level bottom bar
  useEffect(() => {
    const gate = state?.continueGate;
    const frozen = Boolean(state?.pausedBy);
    if (!gate) {
      setContinueSecsLeft(0);
      return;
    }
    const baseMs = gate.pausedRemainingMs ?? gate.remainingMs ?? gate.durationSec * 1000;
    if (frozen) {
      setContinueSecsLeft(Math.max(0, Math.ceil(baseMs / 1000)));
      return;
    }
    const started = performance.now();
    const tick = () => {
      const rem = Math.max(0, baseMs - (performance.now() - started));
      setContinueSecsLeft(Math.max(0, Math.ceil(rem / 1000)));
    };
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [
    state?.continueGate?.gateId,
    state?.continueGate?.remainingMs,
    state?.continueGate?.pausedRemainingMs,
    state?.continueGate?.durationSec,
    state?.pausedBy,
  ]);

  useEffect(() => {
    if (!joinedRoom) return;

    const sock = new RoomSocket(
      joinedRoom,
      (msg: ServerMessage) => {
        if (msg.type === 'joined') {
          setMyPlayerId(msg.playerId);
          setState(msg.state);
          sessionStorage.setItem(`wep_pid_${joinedRoom}`, msg.playerId);
          if (msg.state.practiceMode || urlIsArcade) {
            sessionStorage.setItem(`wep_arcade_flag_${joinedRoom}`, '1');
          }
          const meJoined = msg.state.players[msg.playerId];
          if (meJoined) {
            sessionStorage.setItem(`wep_name_${joinedRoom}`, meJoined.name);
            sessionStorage.setItem(`wep_avatar_${joinedRoom}`, meJoined.avatar);
          }
        } else if (msg.type === 'state') {
          setState(msg.state);
          if (msg.state.practiceMode || urlIsArcade) {
            sessionStorage.setItem(`wep_arcade_flag_${joinedRoom}`, '1');
          }
          if (msg.yourPlayerId) {
            setMyPlayerId(msg.yourPlayerId);
            sessionStorage.setItem(`wep_pid_${joinedRoom}`, msg.yourPlayerId);
          }
        } else if (msg.type === 'peek-result') {
          sfx.jingleChime();
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message);
          setTimeout(() => setErrorMsg(null), 4000);
        }
      },
      setConnected,
      () => {
        if (pendingJoinRef.current) {
          sock.send(pendingJoinRef.current);
          pendingJoinRef.current = null;
          return;
        }
        // Always read latest saved playerId + name + Arcade flag on reconnect so Worker restarts never drop to Gift Circle!
        const latestSavedId = sessionStorage.getItem(`wep_pid_${joinedRoom}`);
        const savedName = sessionStorage.getItem(`wep_name_${joinedRoom}`) || '';
        const savedAvatar = sessionStorage.getItem(`wep_avatar_${joinedRoom}`) || AVATARS[0];
        const savedArcade =
          urlIsArcade || sessionStorage.getItem(`wep_arcade_flag_${joinedRoom}`) === '1';
        if (latestSavedId) {
          sock.send({
            type: 'player-join',
            playerId: latestSavedId,
            name: savedName,
            avatar: savedAvatar,
            clue: savedArcade ? 'Arcade' : '',
            practiceMode: savedArcade || undefined,
          });
        }
      }
    );
    socketRef.current = sock;
    return () => sock.close();
  }, [joinedRoom]);

  const send = useCallback((msg: ClientMessage) => socketRef.current?.send(msg), []);

  const isLobbyScreen =
    !myPlayerId || !state || !state.players[myPlayerId] || state.phase === 'lobby';

  useEffect(() => {
    onLobbyStateChange?.(isLobbyScreen);
  }, [isLobbyScreen, onLobbyStateChange]);

  const handleCodeNextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 4);
    if (cleaned.length < 4) return;
    sfx.pop();
    setRoomCode(cleaned);
    setErrorMsg(null);
    setJoinStep('character');
  };

  const handleJoinRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 4);
    if (cleaned.length < 4 || !name.trim()) return;
    sfx.jingleChime();
    const giftText = secretContents.trim();
    const shortClue = giftText ? giftText.slice(0, 28) : 'Mystery Gift';
    sessionStorage.setItem(`wep_name_${cleaned}`, name.trim());
    sessionStorage.setItem(`wep_avatar_${cleaned}`, avatar);
    if (isArcadeSession) {
      sessionStorage.setItem(`wep_arcade_flag_${cleaned}`, '1');
    }
    const joinPayload: ClientMessage = {
      type: 'player-join',
      name: name.trim(),
      avatar,
      clue: isArcadeSession ? 'Arcade' : shortClue,
      secretContents: isArcadeSession ? undefined : giftText || undefined,
      practiceMode: isArcadeSession || undefined,
    };
    if (!joinedRoom || joinedRoom !== cleaned) {
      pendingJoinRef.current = joinPayload;
      setJoinedRoom(cleaned);
    } else {
      send(joinPayload);
    }
  };

  // NOT YET JOINED: STEP 1 (ENTER 4-DIGIT CODE) OR STEP 2 (12 FULL-BODY CHARACTERS + NAME + GIFT)
  if (!myPlayerId || !state || !state.players[myPlayerId]) {
    if (joinStep === 'code') {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between px-4 sm:px-8 pt-3 pb-4 select-none">
          {/* Top-Left Back Pill + Top-Right Music & Fullscreen Controls */}
          <div className="flex items-start justify-between h-[31%] shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.pop();
                onExit();
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#2a1409]/88 border-2 border-amber-300/60 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-amber-100 shadow-lg hover:bg-[#3f1e0e] backdrop-blur-xs cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-music-toggle="true"
                onClick={() => homeMusic.toggleMute()}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#4e240e]/95 to-[#281105]/95 border-2 border-amber-300/80 px-3 py-1.5 text-xs sm:text-sm font-extrabold text-amber-50 shadow-lg cursor-pointer"
              >
                {musicMuted ? (
                  <VolumeX className="h-4 w-4 text-rose-300" />
                ) : (
                  <Music className="h-4 w-4 text-emerald-300" />
                )}
                <span>{musicMuted ? 'Play Music' : 'Stop Music'}</span>
              </button>
              <FullscreenToggleButton compact />
            </div>
          </div>

          {/* Exact Reference "Enter Code" + Wide Frosted Glass Input + 3D Gold-Rimmed Green "Next >" Button */}
          <form
            onSubmit={handleCodeNextSubmit}
            className="flex-1 flex flex-col items-center justify-center gap-2.5 sm:gap-3.5 pb-3"
          >
            <h2
              className="font-display text-3xl sm:text-5xl lg:text-[54px] font-black text-white tracking-wide leading-none"
              style={{
                textShadow: '0 4px 0 rgba(35,14,5,0.88), 0 8px 20px rgba(0,0,0,0.72)',
              }}
            >
              Enter Code
            </h2>

            {errorMsg && (
              <div className="rounded-xl bg-rose-600/92 border border-rose-200 px-4 py-1 text-xs font-extrabold text-white shadow-lg">
                {errorMsg}
              </div>
            )}

            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              required
              value={roomCode}
              onChange={(e) =>
                setRoomCode(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 4))
              }
              placeholder="XXXX"
              className="w-[270px] sm:w-[410px] lg:w-[460px] rounded-[2rem] border-[3px] border-white/90 bg-[#b8bcc8]/45 backdrop-blur-md px-6 py-2.5 sm:py-4 text-center font-display text-3xl sm:text-5xl lg:text-[56px] font-black tracking-[0.32em] pl-[calc(1.5rem+0.32em)] text-white placeholder:text-white/75 shadow-[0_16px_36px_rgba(0,0,0,0.48),inset_0_2px_14px_rgba(255,255,255,0.48)] focus:border-amber-200 focus:outline-none select-text"
              style={{ textShadow: '0 2px 6px rgba(15,23,42,0.5)' }}
            />

            <motion.button
              type="submit"
              disabled={roomCode.trim().length < 4}
              whileHover={roomCode.trim().length >= 4 ? { scale: 1.04, y: -2 } : {}}
              whileTap={roomCode.trim().length >= 4 ? { scale: 0.96, y: 2 } : {}}
              className="relative w-[175px] sm:w-[235px] lg:w-[265px] aspect-[322/104] cursor-pointer focus:outline-none disabled:opacity-45 disabled:saturate-50 drop-shadow-[0_12px_22px_rgba(0,0,0,0.62)]"
              aria-label="Next"
            >
              <img
                src="/art/ui/btn-next.png"
                alt="Next"
                draggable={false}
                className="w-full h-full object-contain pointer-events-none block"
              />
            </motion.button>
          </form>
        </div>
      );
    }

    // STEP 2: SELECT CHARACTER (ALL 12 FULL-BODY 3D CHARACTERS ON LEFT, SANTA DEFAULT!) + NAME & GIFT ON RIGHT ABOVE "JOIN GAME"!
    return (
      <div className="relative z-10 h-full w-full overflow-hidden px-2.5 sm:px-5 lg:px-8 pb-2 select-none">
        {/* Top-Left & Top-Right Floating Pills (Leaves Top-Center Title Plaque Unobstructed AND Frees Vertical Height for Characters!) */}
        <button
          type="button"
          onClick={() => {
            sfx.pop();
            if (initialRoomCode.length >= 4) onExit();
            else setJoinStep('code');
          }}
          className="absolute top-2.5 left-2.5 sm:left-4 z-50 inline-flex items-center gap-1.5 rounded-xl bg-[#2a1409]/82 border border-amber-300/45 px-2.5 py-1 text-xs font-extrabold text-amber-100 shadow-lg hover:bg-[#3f1e0e] backdrop-blur-xs cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>

        <div className="absolute top-2.5 right-2.5 sm:right-4 z-50 flex items-center gap-2">
          <div className="rounded-2xl bg-[#2a1409]/88 border-2 border-amber-300/55 px-3 py-1.5 text-xs sm:text-sm font-extrabold text-amber-200 shadow-lg backdrop-blur-xs">
            Room <span className="tracking-widest text-white">{roomCode}</span>
          </div>
          <FullscreenToggleButton compact />
        </div>

        {errorMsg && (
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-rose-600/95 border border-rose-200 px-3 py-1 text-xs font-extrabold text-white shadow-lg">
            {errorMsg}
          </div>
        )}

        {/* Main 2-Column Split Matching Reference Composition */}
        <form
          onSubmit={handleJoinRoomSubmit}
          className="h-full w-full flex items-end justify-between gap-2 sm:gap-4"
        >
          {/* LEFT 56%: SPACIOUS 12-CHARACTER FULL-BODY 3D GROUP PORTRAIT (`pt-[19%]` sits right below left signpost!) */}
          <div className="w-[56%] h-[82%] min-h-0 flex items-end justify-center">
            <CharacterCollageSelector selectedAvatar={avatar} onSelect={setAvatar} />
          </div>

          {/* RIGHT 42%: 3D "Name" + 3D "Gift" SIDE-BY-SIDE CENTERED ABOVE WIDE 3D "Join Game" BUTTON */}
          <div className="w-[42%] h-[68%] flex flex-col items-center justify-center gap-2 sm:gap-3.5 pr-0.5 sm:pr-2">
            <div
              className={`w-full grid gap-2 sm:gap-3 items-end ${
                isArcadeSession ? 'grid-cols-1 max-w-[270px]' : 'grid-cols-2'
              }`}
            >
              {/* Name Column (`name-header.png` + Frosted Pill Input) */}
              <div className="flex flex-col items-center gap-1">
                <img
                  src="/art/ui/name-header.png"
                  alt="Name"
                  draggable={false}
                  className="w-[88%] max-w-[185px] aspect-[370/100] object-contain pointer-events-none drop-shadow-[0_8px_14px_rgba(0,0,0,0.6)]"
                />
                <input
                  type="text"
                  maxLength={16}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-[1.25rem] border-[2.5px] border-white/90 bg-[#dfd8d5]/72 backdrop-blur-md px-2.5 py-1.5 sm:py-2.5 text-center font-display text-sm sm:text-xl lg:text-2xl font-black text-[#5c1414] placeholder:text-[#5c1414]/50 shadow-[0_10px_24px_rgba(0,0,0,0.45),inset_0_2px_8px_rgba(255,255,255,0.7)] focus:border-amber-200 focus:outline-none select-text"
                />
              </div>

              {/* Gift Column (`wood-header-blank.png` + "Gift" + Frosted Pill Input "Enter gift here") */}
              {!isArcadeSession && (
                <div className="flex flex-col items-center gap-1">
                  <div className="relative w-[88%] max-w-[185px] aspect-[370/100] drop-shadow-[0_8px_14px_rgba(0,0,0,0.6)]">
                    <img
                      src="/art/ui/wood-header-blank.png"
                      alt="Gift"
                      draggable={false}
                      className="w-full h-full object-contain pointer-events-none block"
                    />
                    <span
                      className="pointer-events-none absolute inset-0 pt-[9%] flex items-center justify-center font-display text-sm sm:text-xl lg:text-[26px] font-black text-[#fff4de] tracking-wide"
                      style={{
                        textShadow: '0 2px 0 #4a1c07, 0 4px 7px rgba(0,0,0,0.75)',
                      }}
                    >
                      Gift
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={50}
                    value={secretContents}
                    onChange={(e) => setSecretContents(e.target.value)}
                    placeholder="Enter gift here"
                    className="w-full rounded-[1.25rem] border-[2.5px] border-white/90 bg-[#dfd8d5]/72 backdrop-blur-md px-2.5 py-1.5 sm:py-2.5 text-center font-display text-xs sm:text-lg lg:text-xl font-black text-[#5c1414] placeholder:text-[#5c1414]/50 shadow-[0_10px_24px_rgba(0,0,0,0.45),inset_0_2px_8px_rgba(255,255,255,0.7)] focus:border-amber-200 focus:outline-none select-text"
                  />
                </div>
              )}
            </div>

            {/* Exact 3D Snow-Capped Wide Green "Join Game" Button (`/art/ui/btn-join-wide.png`) */}
            <motion.button
              type="submit"
              disabled={!name.trim()}
              whileHover={name.trim() ? { scale: 1.04, y: -2 } : {}}
              whileTap={name.trim() ? { scale: 0.96, y: 2 } : {}}
              className="relative w-[88%] max-w-[335px] aspect-[500/148] cursor-pointer focus:outline-none disabled:opacity-45 disabled:saturate-50 drop-shadow-[0_14px_26px_rgba(0,0,0,0.68)]"
              aria-label="Join Game"
            >
              <img
                src="/art/ui/btn-join-wide.png"
                alt="Join Game"
                draggable={false}
                className="w-full h-full object-contain pointer-events-none block"
              />
            </motion.button>
          </div>
        </form>
      </div>
    );
  }

  // JOINED PLAYER CONTROLLER
  const me = state.players[myPlayerId];
  const myGift = state.gifts[me.giftId];

  // POST-JOIN PHONE WAITING LOBBY: Live 3D Animated North Pole Village (NO Host/Join/Arcade buttons!) + 3D Golden Nameplate + "Waiting for game to start..."!
  if (state.phase === 'lobby') {
    const isCaptain = !isArcadeSession && state.vipPlayerId === myPlayerId;
    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between px-4 sm:px-8 pt-2.5 pb-4 overflow-hidden select-none">
        {/* Top Status Strip (Leaves Top-Center Title Plaque Clean) */}
        <div className="flex items-start justify-between h-[32%] shrink-0">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2a1409]/80 border border-amber-300/45 px-3 py-1.5 text-xs font-extrabold text-amber-100 shadow-lg backdrop-blur-xs cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Leave
          </button>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-2xl bg-[#2a1409]/88 border-2 border-amber-300/55 px-3 py-1.5 text-xs sm:text-sm font-extrabold text-amber-200 shadow-lg backdrop-blur-xs">
              <span className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-500'}`} />
              <span>Room {state.roomCode}</span>
            </div>
            <FullscreenToggleButton compact />
          </div>
        </div>

        {/* Centered Exact 3D Golden Player Nameplate + Festive "Waiting for game to start…" Text */}
        <div className="flex-1 flex flex-col items-center justify-center gap-2.5 sm:gap-3.5 pb-2">
          <div className="w-full max-w-[330px] sm:max-w-[430px]">
            <MayhemPlayerNameplate
              avatar={me.avatar}
              name={me.name}
              isCaptain={isCaptain}
            />
          </div>

          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="text-center"
          >
            <div
              className="font-display text-2xl sm:text-4xl font-black text-[#fff8e7] tracking-wide"
              style={{
                textShadow:
                  '0 3px 0 #5c1616, 0 6px 18px rgba(0,0,0,0.88), 0 0 18px rgba(253,224,71,0.55)',
              }}
            >
              {isArcadeSession
                ? 'Waiting for Arcade Host…'
                : 'Waiting for game to start…'}
            </div>
          </motion.div>
        </div>

        {/* Discreet Optional Captain Quick-Start Controls at Bottom-Right (Only for Room Captain) */}
        {isCaptain && (
          <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-5 z-20 flex flex-col items-end gap-2">
            {showCaptainControls && (
              <div className="rounded-2xl bg-[#2a1409]/92 border-2 border-[#e6b164] p-3 shadow-2xl backdrop-blur-md flex flex-col gap-2 min-w-[215px]">
                <div className="flex items-center justify-between text-xs font-extrabold text-amber-200">
                  <span className="inline-flex items-center gap-1">
                    <Crown className="h-3.5 w-3.5 text-amber-300" /> Rounds: {state.totalRounds}
                  </span>
                  <div className="flex gap-1">
                    {[3, 5, 7].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => send({ type: 'set-total-rounds', totalRounds: r })}
                        className={`rounded-lg px-2 py-0.5 text-xs font-extrabold ${
                          state.totalRounds === r
                            ? 'bg-amber-400 text-amber-950'
                            : 'bg-white/10 text-amber-100'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sfx.pop();
                    send({ type: 'add-bot' });
                  }}
                  className="rounded-xl bg-white/10 border border-white/15 py-1.5 text-xs font-bold text-white"
                >
                  + Add Demo Bot ({state.seatOrder.length} in room)
                </button>
                <MayhemWoodButton
                  type="button"
                  variant="green"
                  size="sm"
                  showSnow={false}
                  disabled={state.seatOrder.length < 2}
                  onClick={() => {
                    sfx.jingleChime();
                    send({ type: 'start-game' });
                  }}
                  className="w-full py-2 text-sm"
                >
                  <Play className="h-4 w-4 fill-current" /> Start Party!
                </MayhemWoodButton>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowCaptainControls((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2a1409]/85 border border-amber-300/60 px-3 py-1.5 text-xs font-extrabold text-amber-200 shadow-lg backdrop-blur-xs"
            >
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              {showCaptainControls ? 'Hide Captain' : 'Captain Controls'}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // MAIN GAME PHONE CONTROLLER (LOCKED LANDSCAPE 3D PLAYER HAND DASHBOARD!)
  // Automatically releases LandscapeViewportShell when an active mini-game runs
  // so portrait games use native portrait & landscape games manage their own stage!
  // ============================================================================
  const mg = state.phase === 'minigame' ? state.miniGame : null;
  const isMiniGameParticipant = Boolean(mg && mg.participantIds.includes(myPlayerId));
  const isElfCrowdVoting = Boolean(
    mg?.gameId === 'majority-rules' &&
      mg.funniestElf &&
      mg.funniestElf.phase !== 'answering'
  );
  const isCrowdVoting = Boolean(mg && (mg.stage === 'voting' || isElfCrowdVoting));
  const isMiniGameResults = Boolean(mg && mg.stage === 'results');
  const isMiniGameOverlayMode =
    state.phase === 'minigame' &&
    (isMiniGameParticipant || isCrowdVoting || isMiniGameResults || isArcadeSession);

  // Release to native orientation for active mini-games (portrait games + self-managed landscape games)
  if (isMiniGameOverlayMode) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#091526]">
        <MiniGameController state={state} myPlayerId={myPlayerId} send={send} />
      </div>
    );
  }

  // Compute state theme & player hand metadata
  const myAvatar3D = AVATAR_3D_MAP[me.avatar];
  const totalGifts = Object.keys(state.gifts).length;
  const peekedCount = me.peekedGiftIds?.length || 0;
  const allGiftsSeen = totalGifts > 0 && peekedCount >= totalGifts;
  const peeksAvail = me.peeksAvailable ?? 0;
  const mySecrets = state.myPeekedSecrets || {};
  const myHandoff = state.pendingHandoffs?.[myPlayerId] || null;
  const showDirectHandoff = Boolean(myHandoff);

  const isHoldingBomb =
    state.phase === 'chaos' &&
    state.chaos?.eventId === 'hot-potato' &&
    !state.chaos.bombExploded &&
    state.chaos.bombHolderId === myPlayerId;
  const isMyChallengePick = state.phase === 'challenge-select' && state.activePlayerId === myPlayerId;
  const isMyPadlockPick =
    state.phase === 'chaos' &&
    state.chaos?.eventId === 'padlock' &&
    !state.chaos.applied &&
    state.chaos.triggeredById === myPlayerId;
  const isMyRewardPick =
    state.phase === 'reward' && state.reward && !state.reward.resolved && state.reward.winnerId === myPlayerId;

  const isUrgentState = isHoldingBomb || Boolean(myHandoff && myHandoff.kind !== 'hold');
  const isGoldTurnState = isMyChallengePick || isMyPadlockPick || isMyRewardPick;

  const themeRingClass = isUrgentState
    ? 'ring-4 ring-inset ring-rose-500/80 shadow-[inset_0_0_55px_rgba(244,63,94,0.35)]'
    : isGoldTurnState
      ? 'ring-4 ring-inset ring-amber-300/85 shadow-[inset_0_0_60px_rgba(251,191,36,0.32)]'
      : 'ring-2 ring-inset ring-sky-300/25 shadow-[inset_0_0_45px_rgba(56,189,248,0.16)]';

  const statusPillLabel = isHoldingBomb
    ? 'PASS THE BOMB!'
    : myHandoff && myHandoff.kind !== 'hold'
      ? 'HAND OFF GIFT!'
      : isMyChallengePick
        ? 'YOUR TURN — PICK A RIVAL!'
        : isMyPadlockPick
          ? 'YOUR TURN — LOCK A GIFT!'
          : isMyRewardPick
            ? 'WINNER — PICK YOUR REWARD!'
            : state.phase === 'minigame'
              ? 'SPECTATING'
              : state.phase === 'big-reveal'
                ? 'BIG REVEAL!'
                : 'WATCHING PARTY';

  const statusPillIconSrc = isHoldingBomb
    ? '/art/ui/game-kit/prop-bomb-3d.png'
    : myHandoff && myHandoff.kind !== 'hold'
      ? '/art/gifts/gift-box-1.png'
      : isMyChallengePick
        ? '/art/ui/game-kit/badge-swords-3d.png'
        : isMyPadlockPick
          ? '/art/ui/game-kit/badge-padlock-3d.png'
          : isMyRewardPick
            ? '/art/ui/game-kit/trophy-superlative-3d.png'
            : state.phase === 'big-reveal'
              ? '/art/gifts/gift-open-base.png'
              : '/art/ui/game-kit/prop-snowball-3d.png';

  const statusPillTone = isUrgentState
    ? 'bg-gradient-to-r from-rose-600 to-red-700 border-rose-200 text-white animate-pulse'
    : isGoldTurnState
      ? 'bg-gradient-to-r from-amber-400 to-yellow-300 border-white text-amber-950'
      : 'bg-[#1c324a]/90 border-sky-300/45 text-sky-100';

  const showBottomContinueBar = Boolean(state.continueGate && !showDirectHandoff);
  const gateVoted = Boolean(state.continueGate?.readyPlayerIds.includes(myPlayerId));
  const frozen = Boolean(state.pausedBy);

  const toggleSwapPick = (pid: string) => {
    sfx.pop();
    setSwapSelection((prev) => {
      if (prev.includes(pid)) return prev.filter((id) => id !== pid);
      if (prev.length >= 2) return [prev[1], pid];
      return [...prev, pid];
    });
  };

  // Reusable 3D Carved-Wood Rival Card with Inline Private Hold-to-Peek `SEEN` Badge + 3D Gift Mini
  const renderRivalCard = (
    pid: string,
    opts: {
      selected?: boolean;
      disabled?: boolean;
      badgeText?: string;
      onClick?: () => void;
    }
  ) => {
    const p = state.players[pid];
    if (!p) return null;
    const g = state.gifts[p.giftId];
    const seenSecret = g ? mySecrets[g.id] : undefined;
    const isPeekingInline = Boolean(g && inlinePeekGiftId === g.id);
    const padlocked = isPlayerPadlocked(p);
    const shielded = (p.safeShieldRounds ?? 0) > 0;
    const locked = isPlayerLocked(p);
    const isHot = (g?.stealCount ?? 0) >= 2;

    return (
      <MayhemWoodCardTile
        key={pid}
        compact
        role="button"
        tabIndex={opts.disabled ? -1 : 0}
        selected={opts.selected}
        disabled={opts.disabled}
        onClick={() => {
          if (opts.disabled) return;
          opts.onClick?.();
        }}
        onKeyDown={(e) => {
          if (opts.disabled) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            opts.onClick?.();
          }
        }}
        className={`p-1.5 flex flex-col justify-between gap-1 text-left select-none ${
          opts.disabled ? '' : 'cursor-pointer active:scale-[0.98]'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="relative shrink-0">
              <PlayerAvatar
                avatar={p.avatar}
                size="sm"
                className="border-amber-200"
              />
              <span
                className="absolute -top-1 -left-1 rounded-full px-1 text-[8px] font-black text-white border border-white/60 shadow"
                style={{ backgroundColor: p.color }}
              >
                P{p.playerNumber}
              </span>
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-black text-white truncate leading-tight">
                {pid === myPlayerId ? `${p.name} (You)` : p.name}
              </div>
              {g && (
                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                  <WrappedGift3D
                    gift={g}
                    padlockRounds={p.padlockRoundsLeft}
                    shielded={shielded}
                    size="xs"
                    showTag={false}
                    showHotBadge={false}
                    className="h-5 w-5 shrink-0"
                  />
                  <span className="text-[10px] font-black text-amber-300 shrink-0">
                    #{g.labelNumber}
                  </span>
                  <span className="text-[10px] font-bold text-amber-100/85 truncate max-w-[82px]">
                    {g.clue}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Lock / Shield / Hot / Seen Indicators */}
          <div className="flex flex-col items-end gap-1 shrink-0">
            {opts.badgeText ? (
              <span className="rounded-full bg-slate-800/90 border border-slate-400/50 px-1.5 py-0.5 text-[9px] font-black text-slate-200">
                {opts.badgeText}
              </span>
            ) : padlocked ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/30 border border-amber-300 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                <img src="/art/ui/game-kit/badge-padlock-3d.png" alt="" className="h-3 w-3 object-contain" />
                {p.padlockRoundsLeft}R
              </span>
            ) : shielded ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/30 border border-sky-300 px-1.5 py-0.5 text-[9px] font-black text-sky-200">
                <img src="/art/ui/game-kit/badge-shield-3d.png" alt="" className="h-3 w-3 object-contain" />
                Safe
              </span>
            ) : locked ? (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/25 border border-sky-300/70 px-1.5 py-0.5 text-[9px] font-black text-sky-100">
                <img src="/art/ui/game-kit/badge-padlock-3d.png" alt="Locked" className="h-3 w-3 object-contain" />
              </span>
            ) : isHot ? (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500/30 border border-amber-300/80 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                <img src="/art/ui/game-kit/badge-hot-flame-3d.png" alt="Hot Gift" className="h-3 w-3 object-contain" />
                Hot
              </span>
            ) : null}

            {/* Inline Private Hold-to-Peek `SEEN` Pill! */}
            {seenSecret && g && (
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  sfx.pop();
                  setInlinePeekGiftId(g.id);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setInlinePeekGiftId(null);
                }}
                onPointerLeave={() => setInlinePeekGiftId(null)}
                onPointerCancel={() => setInlinePeekGiftId(null)}
                onContextMenu={(e) => e.preventDefault()}
                className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-yellow-200 border border-white px-2 py-0.5 text-[9px] font-black text-amber-950 shadow touch-none cursor-pointer"
                title="Press and hold to privately peek your saved note"
              >
                <img src="/art/ui/game-kit/badge-peek-glass-3d.png" alt="" className="h-2.5 w-2.5 object-contain" />
                <span>SEEN</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Hold-to-Reveal Secret Popover Strip */}
        {isPeekingInline && seenSecret && (
          <div className="rounded-xl bg-amber-300 text-amber-950 px-2.5 py-1 text-[11px] font-black shadow-lg border border-white inline-flex items-center gap-1.5 truncate">
            <img src="/art/ui/game-kit/badge-peek-glass-3d.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
            <span className="truncate">{seenSecret.secretContents}</span>
          </div>
        )}
      </MayhemWoodCardTile>
    );
  };

  // Challenge Target Select computations
  const challengeEligibility = getEligibleChallengeTargets(state, myPlayerId);
  const eligibleTargetSet = new Set(challengeEligibility.targets);

  // Reward computations
  const reward = state.reward;
  const rewardWinner = reward ? state.players[reward.winnerId] : undefined;
  const rewardLosers = reward ? reward.participantIds.filter((id) => id !== reward.winnerId) : [];
  const unlockedBrawlTargets = state.seatOrder.filter(
    (id) => id !== myPlayerId && state.players[id] && !isPlayerLocked(state.players[id])
  );

  // Spectator Mini-Game live standings
  const spectatorContenders = mg
    ? (mg.pods?.[0]?.participantIds || mg.participantIds)
        .filter((id) => Boolean(state.players[id]))
        .sort((a, b) => (mg.scores[b] ?? 0) - (mg.scores[a] ?? 0))
        .slice(0, 4)
    : [];

  return (
    <LandscapeViewportShell active={true}>
      <div className={`relative h-full w-full overflow-hidden select-none ${themeRingClass}`}>
        {/* Tactile Carved Honey-Walnut Lodge Console Backdrop + Top Pine & Fairy Garland */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: [
              'repeating-linear-gradient(180deg, rgba(255,212,150,0.045) 0px, rgba(255,212,150,0.045) 2px, transparent 2px, transparent 42px)',
              'radial-gradient(ellipse at 50% 35%, rgba(114,55,22,0.92) 0%, rgba(44,20,8,0.98) 65%, rgba(20,9,4,1) 100%)',
            ].join(', '),
          }}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isUrgentState
              ? 'radial-gradient(circle at 50% 45%, rgba(185,28,28,0.28) 0%, transparent 72%)'
              : isGoldTurnState
                ? 'radial-gradient(circle at 50% 45%, rgba(217,119,6,0.24) 0%, transparent 72%)'
                : 'radial-gradient(circle at 50% 45%, rgba(14,116,144,0.16) 0%, transparent 72%)',
          }}
        />
        {/* Crisp Top Evergreen Pine & Fairy Lights Trim */}
        <svg
          viewBox="0 0 1200 28"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-5 w-full opacity-90"
        >
          <path
            d="M0,0 L1200,0 L1200,12 Q1050,24 900,13 T600,14 T300,13 T0,14 Z"
            fill="#14532d"
          />
          <path
            d="M0,11 Q150,24 300,12 T600,14 T900,12 T1200,12"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="1.5"
            strokeOpacity="0.65"
          />
          {[90, 210, 340, 480, 610, 740, 880, 1020, 1130].map((cx, idx) => (
            <circle
              key={cx}
              cx={cx}
              cy={idx % 2 === 0 ? 15 : 13}
              r="3.2"
              fill={idx % 3 === 0 ? '#fde047' : idx % 3 === 1 ? '#f87171' : '#34d399'}
            />
          ))}
        </svg>

        {/* MAIN 16:9 LANDSCAPE LAYOUT */}
        <div className="relative z-10 h-full w-full flex flex-col px-4 py-3 gap-2.5 overflow-hidden">
          {/* DISCREET TOP STATUS STRIP */}
          <header className="shrink-0 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MayhemGroovedPlaque
                size="sm"
                className="inline-flex items-center gap-1.5 text-xs font-black text-amber-100 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span>
                  {isArcadeSession
                    ? `Arcade · ${state.roomCode}`
                    : `Round ${state.currentRound}/${state.totalRounds} · Turn ${Math.max(1, state.turnInRound)}/${state.turnsPerRound}`}
                </span>
              </MayhemGroovedPlaque>

              <div
                className={`inline-flex items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-black tracking-wide shadow-lg whitespace-nowrap ${statusPillTone}`}
              >
                <img src={statusPillIconSrc} alt="" className="h-4 w-4 object-contain shrink-0" />
                <span>{statusPillLabel}</span>
              </div>

              {/* Non-Blocking Elf Peek Toast (Auto-Dismisses After 4.5s) */}
              {state.nonBlockingPeekToast &&
                activePeekToastId === state.nonBlockingPeekToast.id &&
                state.nonBlockingPeekToast.playerId !== myPlayerId && (
                  <motion.div
                    key={state.nonBlockingPeekToast.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/60 px-2.5 py-1 text-[11px] font-extrabold text-amber-100 shadow"
                  >
                    <img
                      src="/art/ui/game-kit/badge-peek-glass-3d.png"
                      alt=""
                      className="h-3.5 w-3.5 object-contain shrink-0"
                    />
                    <span className="truncate max-w-[160px]">
                      {state.nonBlockingPeekToast.playerName} peeked a gift!
                    </span>
                  </motion.div>
                )}
            </div>

            <div className="relative flex items-center gap-1.5 shrink-0">
              {wakeLocked && (
                <span
                  title="Screen Wake Lock Active"
                  className="rounded-xl bg-[#2a1409]/85 border border-amber-300/40 p-1.5 text-amber-300"
                >
                  <Sun className="h-3.5 w-3.5" />
                </span>
              )}
              <span
                className={`h-2.5 w-2.5 rounded-full border border-white/60 shadow ${
                  connected ? 'bg-emerald-400' : 'bg-rose-500'
                }`}
                title={connected ? 'Connected' : 'Reconnecting'}
              />
              <FullscreenToggleButton compact />

              {/* Discreet Carved Walnut Gear Menu (Houses Pause & Leave) */}
              <MayhemWoodIconButton
                type="button"
                size="sm"
                active={Boolean(state.pausedBy)}
                onClick={() => {
                  sfx.pop();
                  setGearMenuOpen((v) => !v);
                }}
                aria-label="Party Menu"
              >
                <Settings className="h-4 w-4" />
              </MayhemWoodIconButton>

              <AnimatePresence>
                {gearMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.95 }}
                    className="absolute right-0 top-10 z-50 w-48 rounded-2xl bg-[#2c1409]/98 border-2 border-[#f6c453] p-2 shadow-2xl space-y-1.5"
                  >
                    {state.phase !== 'big-reveal' && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.pop();
                          setGearMenuOpen(false);
                          send({ type: 'toggle-pause' });
                        }}
                        className={`w-full rounded-xl px-3 py-2 text-xs font-black flex items-center gap-2 cursor-pointer ${
                          state.pausedBy
                            ? 'bg-amber-400 text-amber-950'
                            : 'bg-white/10 text-amber-100 hover:bg-white/20'
                        }`}
                      >
                        {state.pausedBy ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
                        {state.pausedBy ? 'Resume Party' : 'Pause Party'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        sfx.pop();
                        homeMusic.toggleMute();
                      }}
                      className="w-full rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-extrabold text-amber-100 flex items-center gap-2 cursor-pointer"
                    >
                      {musicMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Music className="h-3.5 w-3.5 text-emerald-300" />}
                      {musicMuted ? 'Unmute Music' : 'Mute Music'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.pop();
                        setGearMenuOpen(false);
                        onExit();
                      }}
                      className="w-full rounded-xl bg-rose-900/70 hover:bg-rose-800 border border-rose-400/40 px-3 py-2 text-xs font-extrabold text-rose-100 flex items-center gap-2 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Leave Party
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </header>

          {/* GLOBAL PAUSED OR ERROR STRIP */}
          {(state.pausedBy || errorMsg) && (
            <div className="shrink-0 flex items-center gap-2">
              {state.pausedBy && (
                <div className="flex-1 rounded-xl bg-amber-400/25 border-2 border-amber-300 px-3.5 py-1.5 flex items-center justify-between gap-2 shadow-lg">
                  <span className="text-xs font-black text-amber-100">
                    ⏸ Party Paused by <strong className="text-white">{state.pausedBy.playerName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.pop();
                      send({ type: 'toggle-pause' });
                    }}
                    className="rounded-lg bg-amber-400 px-3 py-1 text-xs font-black text-amber-950 cursor-pointer"
                  >
                    ▶️ Resume
                  </button>
                </div>
              )}
              {errorMsg && (
                <div className="flex-1 rounded-xl bg-rose-600/95 border border-rose-200 px-3.5 py-1.5 text-center text-xs font-black text-white shadow-lg">
                  {errorMsg}
                </div>
              )}
            </div>
          )}

          {/* 2-COLUMN ZERO-SCROLL 3D PLAYER HAND DASHBOARD */}
          <div className="flex-1 min-h-0 grid grid-cols-12 gap-3">
            {/* LEFT COLUMN (col-span-4): 3D PLAYER HAND + HELD 3D GIFT + MY PEEK LIST */}
            <MayhemWoodCardTile className="col-span-4 min-h-0 flex flex-col justify-between gap-2.5 p-3 overflow-hidden">
              {/* Compact 3D Golden Player Nameplate */}
              <div className="shrink-0 w-full max-w-[310px] mx-auto">
                <MayhemPlayerNameplate
                  avatar={me.avatar}
                  name={me.name}
                  compact
                  isCaptain={state.vipPlayerId === myPlayerId}
                />
              </div>

              {/* 3D Full-Body Character + Tactile 3D Wrapped Mystery Gift */}
              <div className="flex-1 min-h-0 flex items-center justify-between gap-2 rounded-2xl bg-black/30 border border-amber-200/20 px-3 py-2 overflow-hidden">
                {/* 3D Standing Character Bust */}
                <div className="relative h-full max-h-[210px] w-[42%] flex items-end justify-center shrink-0">
                  <span
                    className="pointer-events-none absolute bottom-1 inset-x-3 h-3 rounded-full bg-black/55 blur-[3px]"
                    aria-hidden="true"
                  />
                  {myAvatar3D ? (
                    <img
                      src={myAvatar3D.bustSrc}
                      alt={myAvatar3D.label}
                      draggable={false}
                      className="relative z-10 max-h-full w-auto object-contain object-bottom drop-shadow-[0_8px_16px_rgba(0,0,0,0.75)]"
                    />
                  ) : (
                    <span className="text-6xl">{me.avatar}</span>
                  )}
                </div>

                {/* Held 3D Wrapped Mystery Gift Showcase */}
                <div className="flex-1 min-w-0 flex flex-col items-center justify-center gap-1.5 text-center">
                  <div className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-300/85">
                    Your Held Gift
                  </div>

                  {myGift ? (
                    <>
                      <WrappedGift3D
                        gift={myGift}
                        padlockRounds={me.padlockRoundsLeft}
                        shielded={(me.safeShieldRounds ?? 0) > 0}
                        size="lg"
                      />
                      <div className="min-w-0 w-full">
                        <div className="text-[11px] font-bold text-amber-100/95 truncate">
                          &ldquo;{myGift.clue}&rdquo;
                        </div>
                      </div>

                      {/* Lock / Shield Status Pill */}
                      {me.padlockRoundsLeft > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/28 border border-amber-300 px-2.5 py-0.5 text-[10px] font-black text-amber-200">
                          <img src="/art/ui/game-kit/badge-padlock-3d.png" alt="" className="h-3.5 w-3.5 object-contain" />
                          PADLOCKED ({me.padlockRoundsLeft}R)
                        </span>
                      ) : (me.safeShieldRounds ?? 0) > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/28 border border-sky-300 px-2.5 py-0.5 text-[10px] font-black text-sky-100">
                          <img src="/art/ui/game-kit/badge-shield-3d.png" alt="" className="h-3.5 w-3.5 object-contain" />
                          SAFE SHIELD
                        </span>
                      ) : me.roundLocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/25 border border-sky-300/80 px-2.5 py-0.5 text-[10px] font-black text-sky-100">
                          <img src="/art/ui/game-kit/badge-padlock-3d.png" alt="" className="h-3.5 w-3.5 object-contain" />
                          ROUND LOCKED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/60 px-2.5 py-0.5 text-[10px] font-black text-emerald-200">
                          <Unlock className="h-3 w-3" /> UNLOCKED
                        </span>
                      )}
                    </>
                  ) : (
                    <div className="text-xs font-bold text-amber-100/75">Ready to play!</div>
                  )}
                </div>
              </div>

              {/* Chunky Snow-Capped MY PEEK LIST Button (Pulses Gold When +K New Peeks Ready!) */}
              <div className="shrink-0 pt-1">
                <MayhemWoodButton
                  type="button"
                  variant={peeksAvail > 0 ? 'gold' : 'green'}
                  size="md"
                  showSnow
                  showHolly={false}
                  onClick={() => {
                    sfx.pop();
                    setPeekDrawerOpen(true);
                  }}
                  className={`w-full py-2.5 text-sm sm:text-base ${
                    peeksAvail > 0 ? 'animate-pulse' : ''
                  }`}
                >
                  <img
                    src="/art/ui/game-kit/badge-peek-glass-3d.png"
                    alt=""
                    className="h-5 w-5 object-contain shrink-0"
                  />
                  <span>MY PEEK LIST ({peekedCount}/{totalGifts})</span>
                  {peeksAvail > 0 ? (
                    <span className="rounded-full bg-red-600 border border-white px-2 py-0.5 text-[10px] font-black text-white shadow">
                      +{peeksAvail} NEW!
                    </span>
                  ) : allGiftsSeen ? (
                    <span className="rounded-full bg-amber-300 text-amber-950 px-2 py-0.5 text-[10px] font-black">
                      ALL SEEN
                    </span>
                  ) : null}
                </MayhemWoodButton>
              </div>
            </MayhemWoodCardTile>

            {/* RIGHT COLUMN (64% -> col-span-8): CONTEXT-DRIVEN ZERO-SCROLL ACTION DECK */}
            <main className="col-span-8 min-h-0 flex flex-col gap-2.5 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-hidden">
                {/* 1. DIRECT PHYSICAL GIFT HANDOFF CARD (Takes priority during swaps & Sleigh-Chain!) */}
                {showDirectHandoff ? (
                  <DirectHandoffCard state={state} myPlayerId={myPlayerId} send={send} />
                ) : state.phase === 'challenge-select' ? (
                  /* 2. 1v1 / TARGETED CHALLENGE RIVAL PICKER */
                  <div className="h-full w-full rounded-[1.75rem] bg-gradient-to-b from-[#4f2410]/94 via-[#34170a]/96 to-[#210e05]/98 border-[2.5px] border-[#f6c453]/80 p-3.5 flex flex-col justify-between gap-2.5 shadow-[0_16px_38px_rgba(0,0,0,0.65)] overflow-hidden">
                    {isMyChallengePick ? (
                      <>
                        <div className="shrink-0 flex items-center justify-between gap-2">
                          <MayhemPlaqueHeader tone="red" size="sm">
                            <img src="/art/ui/game-kit/badge-swords-3d.png" alt="" className="h-4 w-4 object-contain" />
                            <span>Pick Your Target Rival!</span>
                          </MayhemPlaqueHeader>
                          <span className="text-[11px] font-bold text-amber-200/90">
                            Hold <strong className="text-amber-300">SEEN</strong> to peek saved notes!
                          </span>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 gap-2 content-start">
                          {state.seatOrder
                            .filter((id) => id !== myPlayerId)
                            .map((pid) => {
                              const p = state.players[pid];
                              const locked = isPlayerLocked(p);
                              const onCooldown =
                                !challengeEligibility.relaxedCooldown &&
                                !eligibleTargetSet.has(pid) &&
                                isPlayerOnHotSeatCooldown(p, state.globalTurnCounter);
                              const disabled = locked || onCooldown;
                              return renderRivalCard(pid, {
                                selected: selectedChallengeId === pid,
                                disabled,
                                badgeText: onCooldown ? 'Cooldown' : undefined,
                                onClick: () => {
                                  sfx.pop();
                                  setSelectedChallengeId(pid);
                                },
                              });
                            })}
                        </div>

                        <div className="shrink-0 flex items-center justify-between gap-3 pt-1">
                          <span className="text-xs font-extrabold text-amber-100/85 truncate">
                            {selectedChallengeId && state.players[selectedChallengeId]
                              ? `Target locked: ${state.players[selectedChallengeId].name} (Gift #${state.gifts[state.players[selectedChallengeId].giftId]?.labelNumber ?? '?'})`
                              : 'Tap any unlocked rival card above to challenge!'}
                          </span>
                          <MayhemWoodButton
                            type="button"
                            variant="green"
                            size="md"
                            showSnow={false}
                            disabled={!selectedChallengeId}
                            onClick={() => {
                              if (!selectedChallengeId) return;
                              sfx.jingleChime();
                              send({ type: 'select-challenge-target', targetId: selectedChallengeId });
                            }}
                            className="shrink-0 px-6 py-2 text-base"
                          >
                            <Swords className="h-4 w-4" />
                            {selectedChallengeId && state.players[selectedChallengeId]
                              ? `Duel ${state.players[selectedChallengeId].name}!`
                              : 'Challenge!'}
                          </MayhemWoodButton>
                        </div>
                      </>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-4">
                        <MayhemPlaqueHeader tone="wood" size="sm">
                          <img src="/art/ui/game-kit/badge-swords-3d.png" alt="" className="h-4 w-4 object-contain" />
                          <span>Target Selection</span>
                        </MayhemPlaqueHeader>
                        {state.activePlayerId && state.players[state.activePlayerId] && (
                          <PlayerAvatar
                            avatar={state.players[state.activePlayerId].avatar}
                            size="xl"
                            className="border-amber-300 ring-4 ring-amber-300/40"
                          />
                        )}
                        <h2 className="font-display text-2xl sm:text-3xl font-black text-white leading-tight">
                          {state.players[state.activePlayerId || '']?.name} is eyeing a rival…
                        </h2>
                        <p className="text-xs sm:text-sm font-bold text-amber-100/80 max-w-md">
                          Hold onto your gift! You might be called into the showdown — or check your{' '}
                          <button
                            type="button"
                            onClick={() => setPeekDrawerOpen(true)}
                            className="underline text-amber-300 font-black cursor-pointer"
                          >
                            Peek List
                          </button>{' '}
                          while you wait!
                        </p>
                      </div>
                    )}
                  </div>
                ) : state.phase === 'reward' && reward ? (
                  /* 3. WINNER REWARD PICKER (1v1 SIDE-BY-SIDE OR BRAWL 3D RIVAL GRID!) */
                  <div className="h-full w-full rounded-[1.75rem] bg-gradient-to-b from-[#552611]/95 via-[#351709]/96 to-[#210e05]/98 border-[2.5px] border-[#f6c453] p-3.5 flex flex-col justify-between gap-2.5 shadow-[0_16px_38px_rgba(0,0,0,0.7)] overflow-hidden">
                    <div className="shrink-0 flex items-center justify-between gap-2">
                      <MayhemPlaqueHeader tone="red" size="sm">
                        <img src="/art/ui/game-kit/trophy-superlative-3d.png" alt="" className="h-4 w-4 object-contain" />
                        <span>{reward.mode === 'brawl' ? 'Champion Reward' : 'Steal Duel Winner'}</span>
                      </MayhemPlaqueHeader>
                      {rewardWinner && (
                        <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 border border-amber-300/60 px-3 py-1 text-xs font-black text-amber-100">
                          <PlayerAvatar avatar={rewardWinner.avatar} size="xs" />
                          <span>{rewardWinner.name} Wins!</span>
                        </div>
                      )}
                    </div>

                    {reward.resolved ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 px-4">
                        <div className="h-14 w-14 rounded-2xl bg-emerald-500/25 border-2 border-emerald-400 flex items-center justify-center text-emerald-200 shadow-lg">
                          <Trophy className="h-7 w-7" />
                        </div>
                        <div className="font-display text-xl sm:text-2xl font-black text-emerald-100 max-w-lg">
                          {reward.summary}
                        </div>
                      </div>
                    ) : isMyRewardPick ? (
                      reward.mode === '1v1' ? (
                        <div className="flex-1 min-h-0 flex flex-col justify-between gap-2.5">
                          <p className="text-xs font-bold text-amber-100/85 text-center">
                            Keep your current gift OR steal your defeated rival&apos;s gift — either way, your gift locks for Round {state.currentRound}!
                          </p>
                          <div className="flex-1 grid grid-cols-2 gap-3 min-h-0">
                            {/* Keep Mine Card */}
                            <div className="rounded-2xl bg-gradient-to-b from-emerald-950/75 to-[#062415]/90 border-2 border-emerald-400/65 p-3 flex flex-col items-center justify-between text-center gap-2">
                              <div className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                                Keep &amp; Lock Mine
                              </div>
                              <div className="my-auto flex flex-col items-center gap-1">
                                <WrappedGift3D gift={myGift} size="md" showHotBadge={false} />
                                <div className="text-xs font-bold text-emerald-100/90 max-w-[180px] truncate">
                                  &ldquo;{myGift?.clue || 'Mystery Gift'}&rdquo;
                                </div>
                              </div>
                              <MayhemWoodButton
                                type="button"
                                variant="green"
                                size="md"
                                showSnow={false}
                                onClick={() => {
                                  sfx.jingleChime();
                                  send({ type: 'reward-1v1', action: 'keep' });
                                }}
                                className="w-full py-2 text-sm"
                              >
                                <ShieldCheck className="h-4 w-4" /> Keep &amp; Lock
                              </MayhemWoodButton>
                            </div>

                            {/* Steal Rival Card */}
                            <div className="rounded-2xl bg-gradient-to-b from-rose-950/75 to-[#2b090e]/90 border-2 border-rose-400/65 p-3 flex flex-col justify-between gap-2 overflow-y-auto">
                              <div className="text-[10px] font-black uppercase tracking-widest text-rose-300 text-center">
                                Steal &amp; Lock Rival&apos;s Gift
                              </div>
                              <div className="space-y-2 my-auto">
                                {rewardLosers.map((lid) => {
                                  const lp = state.players[lid];
                                  if (!lp) return null;
                                  return (
                                    <div key={lid} className="space-y-2">
                                      {renderRivalCard(lid, { selected: true })}
                                      <MayhemWoodButton
                                        type="button"
                                        variant="red"
                                        size="md"
                                        showSnow={false}
                                        onClick={() => {
                                          sfx.jingleChime();
                                          send({ type: 'reward-1v1', action: 'steal', targetId: lid });
                                        }}
                                        className="w-full py-2 text-sm"
                                      >
                                        <Hand className="h-4 w-4" /> Steal {lp.name}&apos;s Gift!
                                      </MayhemWoodButton>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* Brawl / Wildcard / Bounty Winner Picker */
                        <div className="flex-1 min-h-0 flex flex-col gap-2">
                          <div className="shrink-0 flex items-center justify-between gap-2">
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.pop();
                                  setBrawlMode('steal');
                                  setSwapSelection([]);
                                }}
                                className={`inline-flex items-center gap-1 rounded-xl border-2 px-3 py-1 text-xs font-black cursor-pointer ${
                                  brawlMode === 'steal'
                                    ? 'bg-amber-400 border-white text-amber-950'
                                    : 'bg-black/30 border-amber-200/30 text-amber-100'
                                }`}
                              >
                                <Hand className="h-3.5 w-3.5" /> Steal Any Unlocked
                              </button>
                              <button
                                type="button"
                                disabled={unlockedBrawlTargets.length < 2}
                                onClick={() => {
                                  sfx.pop();
                                  setBrawlMode('swap');
                                  setSwapSelection([]);
                                }}
                                className={`inline-flex items-center gap-1 rounded-xl border-2 px-3 py-1 text-xs font-black cursor-pointer disabled:opacity-40 ${
                                  brawlMode === 'swap'
                                    ? 'bg-amber-400 border-white text-amber-950'
                                    : 'bg-black/30 border-amber-200/30 text-amber-100'
                                }`}
                              >
                                <Repeat className="h-3.5 w-3.5" /> Force 2 to Swap
                              </button>
                            </div>

                            <MayhemWoodButton
                              type="button"
                              variant="green"
                              size="sm"
                              showSnow={false}
                              onClick={() => {
                                sfx.jingleChime();
                                send({ type: 'reward-brawl', action: 'keep' });
                              }}
                              className="px-3.5 py-1.5 text-xs"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" /> Keep Mine
                            </MayhemWoodButton>
                          </div>

                          <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 gap-2 content-start">
                            {unlockedBrawlTargets.length === 0 ? (
                              <div className="col-span-full rounded-xl bg-black/30 border border-amber-200/25 p-4 text-center text-xs font-bold text-amber-100/80">
                                Every other gift is locked right now — tap Keep Mine above!
                              </div>
                            ) : (
                              unlockedBrawlTargets.map((tid) =>
                                renderRivalCard(tid, {
                                  selected:
                                    brawlMode === 'swap'
                                      ? swapSelection.includes(tid)
                                      : selectedChallengeId === tid,
                                  onClick: () => {
                                    if (brawlMode === 'swap') {
                                      toggleSwapPick(tid);
                                    } else {
                                      sfx.pop();
                                      setSelectedChallengeId(tid);
                                    }
                                  },
                                })
                              )
                            )}
                          </div>

                          <div className="shrink-0 flex items-center justify-end gap-2">
                            {brawlMode === 'steal' ? (
                              <MayhemWoodButton
                                type="button"
                                variant="red"
                                size="md"
                                showSnow={false}
                                disabled={!selectedChallengeId}
                                onClick={() => {
                                  if (!selectedChallengeId) return;
                                  sfx.jingleChime();
                                  send({ type: 'reward-brawl', action: 'steal', targetA: selectedChallengeId });
                                }}
                                className="px-6 py-2 text-sm"
                              >
                                <Hand className="h-4 w-4" />
                                {selectedChallengeId && state.players[selectedChallengeId]
                                  ? `Steal ${state.players[selectedChallengeId].name}'s Gift!`
                                  : 'Select a Gift to Steal'}
                              </MayhemWoodButton>
                            ) : (
                              <MayhemWoodButton
                                type="button"
                                variant="gold"
                                size="md"
                                showSnow={false}
                                disabled={swapSelection.length !== 2}
                                onClick={() => {
                                  if (swapSelection.length !== 2) return;
                                  sfx.jingleChime();
                                  send({
                                    type: 'reward-brawl',
                                    action: 'swap',
                                    targetA: swapSelection[0],
                                    targetB: swapSelection[1],
                                  });
                                }}
                                className="px-6 py-2 text-sm"
                              >
                                <Repeat className="h-4 w-4" />
                                {swapSelection.length === 2
                                  ? `Swap ${state.players[swapSelection[0]]?.name} ⇄ ${state.players[swapSelection[1]]?.name}!`
                                  : `Pick 2 Players (${swapSelection.length}/2)`}
                              </MayhemWoodButton>
                            )}
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center gap-2.5 px-4">
                        {rewardWinner && (
                          <PlayerAvatar
                            avatar={rewardWinner.avatar}
                            size="xl"
                            className="border-amber-300 ring-4 ring-amber-300/40"
                          />
                        )}
                        <div className="font-display text-2xl font-black text-white">
                          Waiting for {rewardWinner?.name} to pick their reward…
                        </div>
                        {reward.peekWinnersIds?.includes(myPlayerId) && (
                          <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300 px-3.5 py-1.5 text-xs font-black text-amber-100">
                            <img src="/art/ui/game-kit/badge-peek-glass-3d.png" alt="" className="h-4 w-4 object-contain" />
                            <span>You earned +1 Secret Gift Peek! Open My Peek List on the left!</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : state.phase === 'chaos' && state.chaos ? (
                  /* 4. CIRCLE-FREE CHAOS INTERACTIONS (Hot Potato Bomb Pass & Padlock Picker) */
                  <div className="h-full w-full rounded-[1.75rem] bg-gradient-to-b from-[#552212]/95 via-[#351409]/96 to-[#210c05]/98 border-[2.5px] border-[#f6c453]/80 p-3.5 flex flex-col justify-between gap-2.5 shadow-[0_16px_38px_rgba(0,0,0,0.7)] overflow-hidden">
                    <div className="shrink-0 flex items-center justify-between gap-2">
                      <MayhemPlaqueHeader tone="red" size="sm">
                        {state.chaos.title}
                      </MayhemPlaqueHeader>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-200">
                        Group Chaos Event
                      </span>
                    </div>

                    {state.chaos.eventId === 'hot-potato' && !state.chaos.bombExploded ? (
                      <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                        {/* Bomb Holder + 2.5s Auto-Jump Fuse Bar */}
                        <div className="shrink-0 flex items-center justify-between gap-3 rounded-2xl bg-red-950/70 border-2 border-red-400/75 px-3.5 py-2">
                          <div className="flex items-center gap-2.5">
                            <img
                              src="/art/ui/game-kit/prop-bomb-3d.png"
                              alt="Bomb"
                              className="h-12 w-12 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)] animate-bounce"
                            />
                            <div>
                              <div className="text-[10px] font-black uppercase tracking-widest text-rose-200">
                                {isHoldingBomb ? 'YOU HAVE THE BOMB!' : 'Bomb Holder'}
                              </div>
                              <div className="font-display text-lg font-black text-white leading-tight">
                                {isHoldingBomb
                                  ? 'Tap ANY player below to pass it fast!'
                                  : state.players[state.chaos.bombHolderId || '']?.name || 'Someone'}
                              </div>
                            </div>
                          </div>
                          <div className="w-36 shrink-0">
                            <div className="text-[9px] font-extrabold uppercase text-amber-200 text-right mb-0.5">
                              Auto-Jump (2.5s)
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-black/60 border border-red-400/50 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-amber-400 to-red-500 transition-all duration-75"
                                style={{ width: `${bombHoldPct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* 1-Tap Pass Grid (Interactive when YOU hold the bomb!) */}
                        <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 gap-2 content-start">
                          {state.seatOrder
                            .filter((id) => id !== myPlayerId)
                            .map((pid) =>
                              renderRivalCard(pid, {
                                selected: state.chaos?.bombHolderId === pid,
                                disabled: !isHoldingBomb,
                                onClick: () => {
                                  if (!isHoldingBomb) return;
                                  sfx.pop();
                                  send({ type: 'chaos-hot-potato-pass', targetId: pid });
                                },
                              })
                            )}
                        </div>
                      </div>
                    ) : state.chaos.eventId === 'padlock' ? (
                      state.chaos.applied && state.chaos.padlockTargetId ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 px-4">
                          <img
                            src="/art/ui/game-kit/badge-padlock-3d.png"
                            alt="Padlocked"
                            className="h-16 w-16 object-contain drop-shadow-[0_6px_16px_rgba(251,191,36,0.5)]"
                          />
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar
                              avatar={state.players[state.chaos.padlockTargetId]?.avatar || '🎅'}
                              size="md"
                            />
                            <span className="font-display text-2xl sm:text-3xl font-black text-white">
                              {state.players[state.chaos.padlockTargetId]?.name} is PADLOCKED!
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-amber-100/85 max-w-md">
                            Immune to steals, swaps, and scrambles for{' '}
                            {state.roundType === 'shuffle' || state.roundType === 'finale' || state.currentRound >= state.totalRounds
                              ? 'the rest of this round'
                              : 'the next 2 rounds'}!
                          </p>
                        </div>
                      ) : isMyPadlockPick ? (
                        <div className="flex-1 min-h-0 flex flex-col gap-2">
                          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                            <img src="/art/ui/game-kit/badge-padlock-3d.png" alt="" className="h-4 w-4 object-contain shrink-0" />
                            <span>
                              Tap ANY gift (including yours!) to Padlock for{' '}
                              {state.roundType === 'shuffle' || state.roundType === 'finale' || state.currentRound >= state.totalRounds
                                ? 'this round'
                                : '2 full rounds'}:
                            </span>
                          </div>
                          <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 gap-2 content-start">
                            {state.seatOrder.map((pid) =>
                              renderRivalCard(pid, {
                                onClick: () => {
                                  sfx.padlockClang();
                                  send({ type: 'chaos-padlock-select', targetId: pid });
                                },
                              })
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 px-4">
                          <img
                            src="/art/ui/game-kit/badge-padlock-3d.png"
                            alt=""
                            className="h-12 w-12 object-contain animate-pulse drop-shadow"
                          />
                          <div className="font-display text-2xl font-black text-white">
                            {state.players[state.chaos.triggeredById]?.name} is choosing a gift to Padlock…
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 px-4">
                        <p className="font-display text-xl font-black text-amber-100">
                          {state.chaos.description}
                        </p>
                      </div>
                    )}
                  </div>
                ) : state.phase === 'minigame' && mg ? (
                  /* 5. SPECTATOR LANDSCAPE VIEW WITH NORTH POLE BLEACHERS BAR! */
                  <div className="h-full w-full rounded-[1.75rem] bg-gradient-to-b from-[#213652]/92 via-[#15253c]/95 to-[#0d1728]/98 border-[2.5px] border-sky-300/60 p-3.5 flex flex-col justify-between gap-2.5 shadow-[0_16px_38px_rgba(0,0,0,0.68)] overflow-hidden">
                    <div className="shrink-0 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {MINI_GAMES[mg.gameId]?.iconSrc ? (
                          <img
                            src={MINI_GAMES[mg.gameId].iconSrc}
                            alt={MINI_GAMES[mg.gameId].name}
                            className="h-11 w-11 rounded-xl object-cover border-2 border-amber-300 shadow shrink-0"
                          />
                        ) : (
                          <span className="text-3xl">{MINI_GAMES[mg.gameId]?.emoji}</span>
                        )}
                        <div className="min-w-0">
                          <div className="text-[10px] font-black uppercase tracking-widest text-sky-300">
                            Watch the Host TV · Live Match
                          </div>
                          <h2 className="font-display text-xl sm:text-2xl font-black text-white truncate leading-tight">
                            {MINI_GAMES[mg.gameId]?.name}
                          </h2>
                        </div>
                      </div>

                      {mg.byePlayerId === myPlayerId && (
                        <span className="rounded-full bg-amber-400/25 border border-amber-300 px-3 py-1 text-[11px] font-black text-amber-200 shrink-0">
                          Bye — Priority Next Turn!
                        </span>
                      )}
                    </div>

                    {/* Live Top Standings Strip */}
                    {spectatorContenders.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {spectatorContenders.map((cid, idx) => {
                          const p = state.players[cid];
                          if (!p) return null;
                          return (
                            <div
                              key={cid}
                              className="rounded-xl bg-black/35 border border-amber-200/25 px-2.5 py-1.5 flex items-center gap-2"
                            >
                              <PlayerAvatar avatar={p.avatar} size="xs" />
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-black text-white truncate">
                                  #{idx + 1} {p.name}
                                </div>
                                <div className="text-[10px] font-bold text-amber-200 truncate">
                                  {(mg.statusText[cid] || `${mg.scores[cid] ?? 0} pts`).replace(
                                    /\s*\[[SE]:[^\]]+\]/g,
                                    ''
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Spectator Bleachers Interactive Bar */}
                    <BleachersBar
                      state={state}
                      playerId={myPlayerId}
                      send={send}
                      onOpenPeekList={() => setPeekDrawerOpen(true)}
                      compact
                    />
                  </div>
                ) : state.phase === 'big-reveal' ? (
                  /* 6. BIG REVEAL: 3D LID-POP UNWRAP + PARTY SUPERLATIVES! */
                  <MayhemWoodCardTile
                    selected
                    className="h-full w-full p-4 flex flex-col items-center justify-between text-center overflow-y-auto"
                  >
                    <MayhemPlaqueHeader tone="red" size="md">
                      <img src="/art/ui/game-kit/trophy-superlative-3d.png" alt="" className="h-5 w-5 object-contain" />
                      <span>3-2-1 UNWRAP YOUR GIFT!</span>
                    </MayhemPlaqueHeader>

                    {myGift && (
                      <div className="w-full max-w-lg rounded-2xl bg-black/45 border-2 border-amber-300/75 p-4 flex flex-col items-center justify-center text-center gap-2 shadow-xl my-auto">
                        <UnwrappingGift3D gift={myGift} unwrapped size="lg" className="shrink-0" />
                        <div className="min-w-0 w-full text-center space-y-1">
                          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                            Gift #{myGift.labelNumber} · Brought by {myGift.originalOwnerName}
                          </div>
                          <div className="text-xs font-bold text-emerald-300 truncate">
                            Clue: &ldquo;{myGift.clue}&rdquo;
                          </div>
                          <AutoFitText
                            maxPx={24}
                            minPx={13}
                            maxLines={1}
                            className="w-full font-display font-black text-white pt-0.5 drop-shadow text-center leading-tight"
                          >
                            {myGift.secretContents || myGift.clue}
                          </AutoFitText>
                        </div>
                      </div>
                    )}

                    {state.superlatives && (
                      <div className="w-full grid grid-cols-3 gap-2 pt-1">
                        {state.superlatives.mostStolenGift && (
                          <div className="rounded-xl bg-white/8 border border-amber-300/35 px-2.5 py-1.5 text-center">
                            <div className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-amber-300">
                              <img src="/art/ui/game-kit/badge-hot-flame-3d.png" alt="" className="h-3 w-3 object-contain" />
                              Most Stolen
                            </div>
                            <div className="text-[11px] font-black text-white truncate">
                              Gift #{state.superlatives.mostStolenGift.labelNumber} ({state.superlatives.mostStolenGift.stealCount}×)
                            </div>
                          </div>
                        )}
                        {state.superlatives.miniGameMvp && (
                          <div className="rounded-xl bg-white/8 border border-amber-300/35 px-2.5 py-1.5 text-center">
                            <div className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-emerald-300">
                              <img src="/art/ui/game-kit/trophy-superlative-3d.png" alt="" className="h-3 w-3 object-contain" />
                              Mini-Game MVP
                            </div>
                            <div className="text-[11px] font-black text-white truncate">
                              {state.superlatives.miniGameMvp.name} ({state.superlatives.miniGameMvp.wins}W)
                            </div>
                          </div>
                        )}
                        {state.superlatives.masterDetective && (
                          <div className="rounded-xl bg-white/8 border border-amber-300/35 px-2.5 py-1.5 text-center">
                            <div className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-sky-300">
                              <img src="/art/ui/game-kit/badge-peek-glass-3d.png" alt="" className="h-3 w-3 object-contain" />
                              Master Detective
                            </div>
                            <div className="text-[11px] font-black text-white truncate">
                              {state.superlatives.masterDetective.name} ({state.superlatives.masterDetective.peeksCount} peeks)
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </MayhemWoodCardTile>
                ) : (
                  /* 7. ROUND INTRO / TURN IDLE */
                  <MayhemWoodCardTile className="h-full w-full p-4 flex flex-col items-center justify-center text-center gap-3">
                    <MayhemPlaqueHeader tone="wood" size="md">
                      <Sparkles className="h-4 w-4 text-amber-200" />
                      <span>Round {state.currentRound} of {state.totalRounds}</span>
                    </MayhemPlaqueHeader>
                    <h2 className="font-display text-2xl sm:text-3xl font-black text-amber-100 leading-tight max-w-lg">
                      {state.roundType === 'shuffle'
                        ? 'The Shuffle Warm-Up — Quick Chaos Swaps!'
                        : state.roundType === 'middle'
                          ? 'Steals, Mini-Games & Secret Peeks!'
                          : 'Sudden Death Finale — Last Chance to Steal!'}
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-amber-100/80 max-w-md">
                      {peeksAvail > 0
                        ? `You have ${peeksAvail} Secret Gift Peek${peeksAvail > 1 ? 's' : ''} ready — tap My Peek List on the left anytime!`
                        : 'Win mini-games to steal gifts and unlock extra Secret Gift Peeks!'}
                    </p>
                    <div className="inline-flex items-center gap-2 rounded-full bg-black/35 border border-amber-300/35 px-4 py-1.5 text-xs font-extrabold text-amber-200">
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                      <span>{state.seatOrder.length} Guests in the Lodge Hearth</span>
                    </div>
                  </MayhemWoodCardTile>
                )}
              </div>

              {/* THUMB-LEVEL SNOW-CAPPED BOTTOM CONTINUE BAR (Anchored at Bottom of Right Column!) */}
              {showBottomContinueBar && state.continueGate && (
                <div className="shrink-0 rounded-2xl bg-gradient-to-b from-[#4a220f]/95 to-[#291106]/98 border-2 border-[#f6c453]/80 px-3.5 py-2 flex items-center justify-between gap-3 shadow-[0_10px_24px_rgba(0,0,0,0.6)]">
                  <div className="min-w-0 flex flex-col">
                    <span className="text-xs font-black text-amber-100 truncate">
                      {frozen
                        ? `⏸ Paused by ${state.pausedBy?.playerName}`
                        : state.continueGate.prompt}
                    </span>
                    <span className="text-[10px] font-extrabold text-amber-300/85 inline-flex items-center gap-1.5 tabular-nums">
                      <Timer className="h-3 w-3" /> {continueSecsLeft}s
                      <span>·</span>
                      <span>
                        {state.continueGate.readyPlayerIds.length}/{state.continueGate.neededCount} ready
                      </span>
                    </span>
                  </div>

                  {frozen ? (
                    <MayhemWoodButton
                      type="button"
                      variant="gold"
                      size="sm"
                      showSnow={false}
                      onClick={() => {
                        sfx.pop();
                        send({ type: 'toggle-pause' });
                      }}
                      className="shrink-0 px-4 py-2 text-xs"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Resume
                    </MayhemWoodButton>
                  ) : gateVoted ? (
                    <div className="shrink-0 rounded-xl bg-emerald-500/25 border-2 border-emerald-400 px-4 py-2 text-xs font-black text-emerald-100 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" /> Ready! ({continueSecsLeft}s)
                    </div>
                  ) : (
                    <MayhemWoodButton
                      type="button"
                      variant="green"
                      size="sm"
                      showSnow={false}
                      onClick={() => {
                        sfx.pop();
                        send({ type: 'vote-continue' });
                      }}
                      className="shrink-0 px-5 py-2 text-sm"
                    >
                      <span>{state.continueGate.buttonLabel}</span>
                      <ArrowRight className="h-4 w-4" />
                    </MayhemWoodButton>
                  )}
                </div>
              )}
            </main>
          </div>
        </div>

        {/* SLIDE-OVER MY PEEK LIST & NON-BLOCKING USE PEEK DRAWER */}
        <PeekListDrawer
          open={peekDrawerOpen}
          onClose={() => setPeekDrawerOpen(false)}
          state={state}
          myPlayerId={myPlayerId}
          send={send}
        />
      </div>
    </LandscapeViewportShell>
  );
}
