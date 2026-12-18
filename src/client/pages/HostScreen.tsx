import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  RefreshCw,
  Gift,
  Mic,
  MicOff,
  Home,
  Music,
  Settings,
  ArrowRight,
  Repeat,
  Sparkles,
  CheckCircle2,
  PauseCircle,
} from 'lucide-react';
import type {
  ClientMessage,
  MiniGameId,
  NonBlockingPeekToast,
  RoomState,
  ServerMessage,
} from '../../shared/types';
import { MINI_GAMES } from '../../shared/catalog';
import { RoomSocket } from '../lib/socket';
import { sfx } from '../lib/sound';
import { santaVoice, type SantaVoiceStatus } from '../lib/santa';
import { homeMusic } from '../lib/homeMusic';
import { LodgeHearthStage } from '../components/LodgeHearthStage';
import { AVATAR_3D_MAP, PlayerAvatar } from '../components/PlayerAvatar';
import { WrappedGift3D, UnwrappingGift3D } from '../components/WrappedGift3D';
import { FullscreenToggleButton } from '../components/FullscreenPrompt';
import { SantaSpeechBar } from '../components/SantaSpeechBar';
import { HostLobbyOverlay } from '../components/HostLobbyOverlay';
import { MiniGameTvOverlay } from '../components/MiniGameTvOverlay';
import {
  AutoFitText,
  MayhemGroovedPlaque,
  MayhemPlaqueHeader,
  MayhemWoodButton,
  MayhemWoodCardTile,
  MayhemWoodIconButton,
} from '../components/MayhemWoodUI';

function stripLeadingEmoji(raw: string): string {
  return raw.replace(/^[\p{Emoji}\p{Emoji_Presentation}\uFE0F\u200D\s]+/u, '').trim();
}

interface HostScreenProps {
  roomCode: string;
  onExit: () => void;
  onLobbyStateChange?: (inLobby: boolean) => void;
}

const CONFETTI_PIECES = Array.from({ length: 38 }, (_, i) => ({
  id: i,
  leftPct: (i * 2.8 + 2) % 96,
  delay: (i % 9) * 0.14,
  dur: 2.8 + (i % 5) * 0.55,
  color: ['#fde047', '#ef4444', '#22c55e', '#38bdf8', '#f472b6', '#fb923c'][i % 6],
  size: 7 + (i % 3) * 3,
}));

function BigRevealCeremony({
  state,
  onPlayAgain,
  onBackToLobby,
}: {
  state: RoomState;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}) {
  const [countdown, setCountdown] = useState<number>(3); // 3 -> 2 -> 1 -> 0 (UNWRAPPED!)

  useEffect(() => {
    setCountdown(3);
    sfx.countdownTick(false);
    const t1 = window.setTimeout(() => {
      setCountdown(2);
      sfx.countdownTick(false);
    }, 950);
    const t2 = window.setTimeout(() => {
      setCountdown(1);
      sfx.countdownTick(true);
    }, 1900);
    const t3 = window.setTimeout(() => {
      setCountdown(0);
      sfx.unwrapPop();
      window.setTimeout(() => sfx.fanfare(), 260);
    }, 2850);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, []);

  const sup = state.superlatives;
  const count = state.seatOrder.length;
  const gridCols =
    count <= 4
      ? 'grid-cols-2 max-w-3xl'
      : count <= 9
        ? 'grid-cols-3 max-w-5xl'
        : count <= 16
          ? 'grid-cols-4 max-w-6xl'
          : 'grid-cols-5 max-w-[1400px]';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="absolute inset-0 z-30 flex flex-col items-center justify-between px-5 pt-14 pb-24 bg-[#140a05]/78 backdrop-blur-[4px] overflow-hidden"
    >
      {/* Festive Falling Confetti Once Unwrapped! */}
      {countdown === 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
          {CONFETTI_PIECES.map((c) => (
            <motion.span
              key={c.id}
              initial={{ y: -20, opacity: 1, rotate: 0 }}
              animate={{ y: 780, opacity: [1, 1, 0], rotate: c.id % 2 === 0 ? 320 : -320 }}
              transition={{ duration: c.dur, delay: c.delay, repeat: Infinity, ease: 'linear' }}
              style={{
                left: `${c.leftPct}%`,
                width: c.size,
                height: c.size * 1.4,
                backgroundColor: c.color,
              }}
              className="absolute top-0 rounded-xs shadow"
            />
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        {countdown > 0 ? (
          /* SYNCHRONIZED "3-2-1 UNWRAP!" COUNTDOWN STAGE */
          <motion.div
            key="unwrap-countdown"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.15 }}
            className="relative z-10 my-auto flex flex-col items-center gap-6 text-center"
          >
            <MayhemPlaqueHeader tone="red" size="lg">
              Hold Your Wrapped Presents — Unwrapping In…
            </MayhemPlaqueHeader>

            <div className="flex items-center justify-center gap-8">
              <motion.div
                animate={{ rotate: [-8, 8, -8], y: [0, -10, 0] }}
                transition={{ duration: 0.42, repeat: Infinity }}
              >
                <WrappedGift3D size="xl" fallbackIndex={0} showTag={false} showHotBadge={false} />
              </motion.div>

              <motion.div
                key={`cd-num-${countdown}`}
                initial={{ scale: 1.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                className="flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 border-4 border-white shadow-[0_0_65px_rgba(251,191,36,0.92)]"
              >
                <span className="font-display text-8xl font-black text-[#4d120c] drop-shadow">
                  {countdown}
                </span>
              </motion.div>

              <motion.div
                animate={{ rotate: [8, -8, 8], y: [0, -10, 0] }}
                transition={{ duration: 0.42, repeat: Infinity }}
              >
                <WrappedGift3D size="xl" fallbackIndex={1} showTag={false} showHotBadge={false} />
              </motion.div>
            </div>
          </motion.div>
        ) : (
          /* UNWRAPPED 3D LID-POP GALLERY + PARTY SUPERLATIVES + 3D ACTION BUTTONS */
          <motion.div
            key="unwrap-revealed"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
            className="relative z-10 w-full h-full flex flex-col items-center justify-between gap-2.5 min-h-0"
          >
            {/* Grand Finale Painted 3D Crimson Ribbon Header */}
            <MayhemPlaqueHeader tone="red" size="lg" className="shrink-0">
              <Sparkles className="h-5 w-5 text-amber-200 shrink-0" />
              <span>UNWRAP YOUR PRESENTS!</span>
              <Sparkles className="h-5 w-5 text-amber-200 shrink-0" />
            </MayhemPlaqueHeader>

            {/* Party Superlatives Strip (Centered Inside 9-Sliced Wood Tiles) */}
            {sup && (sup.mostStolenGift || sup.miniGameMvp || sup.masterDetective) && (
              <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full max-w-4xl">
                {sup.mostStolenGift && (
                  <MayhemWoodCardTile compact className="px-2 py-1 flex flex-col items-center justify-center text-center gap-1">
                    <div className="flex items-center justify-center gap-2">
                      <WrappedGift3D
                        gift={{
                          id: sup.mostStolenGift.giftId,
                          labelNumber: sup.mostStolenGift.labelNumber,
                          clue: sup.mostStolenGift.clue,
                          secretContents: sup.mostStolenGift.secretContents,
                          stealCount: sup.mostStolenGift.stealCount,
                          originalOwnerId: '',
                          originalOwnerName: '',
                          wrapColor: '#b91c1c',
                          ribbonColor: '#fbbf24',
                        }}
                        size="xs"
                        showTag={false}
                        showHotBadge={false}
                      />
                      <span className="text-[10px] font-black uppercase tracking-widest text-amber-200">
                        Most Stolen ({sup.mostStolenGift.stealCount}×)
                      </span>
                    </div>
                    <AutoFitText maxPx={14} minPx={10} maxLines={1} className="w-full font-display font-black text-white text-center leading-tight">
                      #{sup.mostStolenGift.labelNumber}{' '}
                      {sup.mostStolenGift.secretContents || sup.mostStolenGift.clue}
                    </AutoFitText>
                    <div className="text-[10px] font-extrabold text-emerald-200 truncate w-full text-center">
                      Won by {sup.mostStolenGift.finalOwnerName}
                    </div>
                  </MayhemWoodCardTile>
                )}

                {sup.miniGameMvp && (
                  <MayhemWoodCardTile compact className="px-2 py-1 flex flex-col items-center justify-center text-center gap-1">
                    <div className="flex items-center justify-center gap-1.5">
                      <img
                        src="/art/ui/game-kit/trophy-superlative-3d.png"
                        alt="MVP Trophy"
                        draggable={false}
                        className="h-7 w-7 object-contain drop-shadow shrink-0"
                      />
                      <PlayerAvatar avatar={sup.miniGameMvp.avatar} size="xs" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-amber-200">
                        Mini-Game MVP
                      </span>
                    </div>
                    <AutoFitText maxPx={15} minPx={10} maxLines={1} className="w-full font-display font-black text-white text-center leading-tight">
                      {sup.miniGameMvp.name}
                    </AutoFitText>
                    <div className="text-[10px] font-extrabold text-emerald-200 truncate w-full text-center">
                      {sup.miniGameMvp.wins}{' '}
                      {sup.miniGameMvp.wins === 1 ? 'Victory' : 'Victories'}
                    </div>
                  </MayhemWoodCardTile>
                )}

                {sup.masterDetective && (
                  <MayhemWoodCardTile compact className="px-2 py-1 flex flex-col items-center justify-center text-center gap-1">
                    <div className="flex items-center justify-center gap-1.5">
                      <img
                        src="/art/ui/game-kit/badge-peek-glass-3d.png"
                        alt="Detective"
                        draggable={false}
                        className="h-7 w-7 object-contain drop-shadow shrink-0"
                      />
                      <PlayerAvatar avatar={sup.masterDetective.avatar} size="xs" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-amber-200">
                        Master Detective
                      </span>
                    </div>
                    <AutoFitText maxPx={15} minPx={10} maxLines={1} className="w-full font-display font-black text-white text-center leading-tight">
                      {sup.masterDetective.name}
                    </AutoFitText>
                    <div className="text-[10px] font-extrabold text-emerald-200 truncate w-full text-center">
                      {sup.masterDetective.peeksCount} Secret{' '}
                      {sup.masterDetective.peeksCount === 1 ? 'Peek' : 'Peeks'}
                    </div>
                  </MayhemWoodCardTile>
                )}
              </div>
            )}

            {/* Popped-Open 3D Gifts Reveal Gallery (2-20P Centered Inside Wood Grooves) */}
            <div
              className={`flex-1 min-h-0 w-full grid ${gridCols} gap-2.5 overflow-y-auto px-2 py-1.5 ${
                state.seatOrder.length <= 12 ? 'content-center' : 'content-start'
              }`}
            >
              {state.seatOrder.map((pid, idx) => {
                const p = state.players[pid];
                if (!p) return null;
                const g = state.gifts[p.giftId];
                return (
                  <motion.div
                    key={pid}
                    initial={{ opacity: 0, scale: 0.78, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{
                      delay: Math.min(0.7, idx * 0.045),
                      type: 'spring',
                      stiffness: 320,
                      damping: 22,
                    }}
                  >
                    <MayhemWoodCardTile
                      compact
                      className="px-2 py-1 flex flex-col items-center justify-center text-center gap-1 h-full"
                    >
                      <div className="flex items-center justify-center gap-1.5 w-full">
                        <UnwrappingGift3D
                          gift={g}
                          unwrapped
                          size="sm"
                          className="shrink-0"
                        />
                        <PlayerAvatar avatar={p.avatar} size="xs" />
                        <span className="font-display text-xs lg:text-sm font-black text-white truncate leading-tight">
                          {p.name}
                        </span>
                      </div>
                      {g && (
                        <>
                          <div className="w-full text-[10px] font-bold text-emerald-200 truncate text-center">
                            #{g.labelNumber} &ldquo;{g.clue}&rdquo;
                          </div>
                          <AutoFitText
                            maxPx={15}
                            minPx={10}
                            maxLines={1}
                            className="w-full font-black text-[#fde047] text-center leading-tight"
                            style={{ textShadow: '0 1.5px 0 rgba(0,0,0,0.78)' }}
                          >
                            {g.secretContents || 'Unwrap IRL!'}
                          </AutoFitText>
                        </>
                      )}
                    </MayhemWoodCardTile>
                  </motion.div>
                );
              })}
            </div>

            {/* Real 3D Snow-Capped Action Buttons */}
            <div className="shrink-0 flex items-center justify-center gap-5 pt-1">
              <MayhemWoodButton
                type="button"
                variant="green"
                size="md"
                onClick={() => {
                  sfx.jingleChime();
                  onPlayAgain();
                }}
              >
                Play Again
              </MayhemWoodButton>

              <MayhemWoodButton
                type="button"
                variant="red"
                size="md"
                onClick={() => {
                  sfx.pop();
                  onBackToLobby();
                }}
              >
                Back to Lobby
              </MayhemWoodButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/**
 * Suggestion #2: Snappy 1.5-Second "VS Target Lock-On" Clash On the Lodge Rug
 * when Challenge Select locks in, right before entering the full-bleed Mini-Game briefing!
 */
function VsTargetLockOnOverlay({
  state,
  attackerId,
  targetId,
  gameId,
}: {
  state: RoomState;
  attackerId: string;
  targetId: string;
  gameId: MiniGameId;
}) {
  const attacker = state.players[attackerId];
  const target = state.players[targetId];
  if (!attacker || !target) return null;

  const targetGift = state.gifts[target.giftId];
  const attInfo = AVATAR_3D_MAP[attacker.avatar];
  const defInfo = AVATAR_3D_MAP[target.avatar];
  const meta = MINI_GAMES[gameId];

  return (
    <motion.div
      key={`vs-lockon-${attackerId}-${targetId}-${gameId}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
      transition={{ duration: 0.22 }}
      className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#120804]/55 backdrop-blur-[2px] px-6"
    >
      {/* Top 3D Crimson Clash Banner */}
      <motion.div
        initial={{ y: -24, scale: 0.88 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 22 }}
      >
        <MayhemPlaqueHeader tone="red" size="lg">
          <span>
            {attacker.name} Challenges {target.name}
            {targetGift ? ` for Gift #${targetGift.labelNumber}!` : '!'}
          </span>
        </MayhemPlaqueHeader>
      </motion.div>

      {/* Center Duelists + Crossed Swords + Contested 3D Gift */}
      <div className="my-4 flex items-center justify-center gap-8 lg:gap-14">
        {/* Challenger */}
        <motion.div
          initial={{ x: -90, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 340, damping: 22 }}
          className="flex flex-col items-center"
        >
          {attInfo ? (
            <img
              src={attInfo.bustSrc}
              alt={attacker.name}
              className="h-44 lg:h-52 w-auto object-contain drop-shadow-[0_14px_28px_rgba(251,191,36,0.65)]"
            />
          ) : (
            <PlayerAvatar avatar={attacker.avatar} size="xl" />
          )}
          <span className="mt-1 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-white px-4 py-0.5 font-display text-base font-black text-[#451605] shadow-xl">
            {attacker.name}
          </span>
        </motion.div>

        {/* Crossed 3D Candy-Cane Swords + Contested Gift */}
        <motion.div
          initial={{ scale: 0.4, rotate: -18 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 18 }}
          className="flex flex-col items-center gap-2"
        >
          <img
            src="/art/ui/game-kit/badge-swords-3d.png"
            alt="VS"
            className="h-28 w-28 lg:h-32 lg:w-32 object-contain drop-shadow-[0_0_32px_rgba(253,224,71,0.95)]"
          />
          {targetGift && (
            <WrappedGift3D
              gift={targetGift}
              padlockRounds={target.padlockRoundsLeft}
              size="lg"
            />
          )}
        </motion.div>

        {/* Defender */}
        <motion.div
          initial={{ x: 90, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 340, damping: 22 }}
          className="flex flex-col items-center"
        >
          {defInfo ? (
            <img
              src={defInfo.bustSrc}
              alt={target.name}
              className="h-44 lg:h-52 w-auto object-contain drop-shadow-[0_14px_28px_rgba(244,63,94,0.65)]"
            />
          ) : (
            <PlayerAvatar avatar={target.avatar} size="xl" />
          )}
          <span className="mt-1 rounded-full bg-gradient-to-b from-red-500 to-red-800 border-2 border-amber-200 px-4 py-0.5 font-display text-base font-black text-white shadow-xl">
            {target.name}
          </span>
        </motion.div>
      </div>

      {/* Upcoming Mini-Game Pill */}
      {meta && (
        <div className="inline-flex items-center gap-2 rounded-full bg-[#2a1409]/95 border-2 border-[#e6b164] px-5 py-1.5 text-sm font-black text-amber-100 shadow-2xl">
          {meta.iconSrc && (
            <img src={meta.iconSrc} alt="" className="h-6 w-6 rounded-lg object-cover border border-amber-300" />
          )}
          <span>Next Mini-Game: {meta.name}</span>
        </div>
      )}
    </motion.div>
  );
}

export function HostScreen({ roomCode, onExit, onLobbyStateChange }: HostScreenProps) {
  const [state, setState] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [santaEnabled, setSantaEnabled] = useState(true);
  const [musicMuted, setMusicMuted] = useState(() => homeMusic.isMuted());
  const [santaStatus, setSantaStatus] = useState<SantaVoiceStatus>({ mode: 'ready' });
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gateSecsLeft, setGateSecsLeft] = useState(0);
  const [bombHoldPct, setBombHoldPct] = useState(0);
  const [visiblePeekToast, setVisiblePeekToast] = useState<NonBlockingPeekToast | null>(null);
  const [vsClash, setVsClash] = useState<{
    attackerId: string;
    targetId: string;
    gameId: MiniGameId;
  } | null>(null);

  const socketRef = useRef<RoomSocket | null>(null);
  const prevPhaseRef = useRef<string>('');
  const lastPeekToastIdRef = useRef<number>(0);
  const vsClashTimerRef = useRef<number | null>(null);

  const joinUrl = `${window.location.origin}/?mode=join&room=${roomCode}`;

  useEffect(() => {
    return santaVoice.onStatusChange(setSantaStatus);
  }, []);

  useEffect(() => {
    return homeMusic.subscribe(() => setMusicMuted(homeMusic.isMuted()));
  }, []);

  // Adaptive music ducking: gently duck during Santa speech AND active mini-game play, full warmth in Lodge/Reward/Finale!
  const isMiniGamePlaying =
    state?.phase === 'minigame' &&
    (state.miniGame?.stage === 'playing' || state.miniGame?.stage === 'voting');
  useEffect(() => {
    homeMusic.setDucked(santaStatus.mode === 'speaking' || Boolean(isMiniGamePlaying));
    return () => homeMusic.setDucked(false);
  }, [santaStatus.mode, isMiniGamePlaying]);

  useEffect(() => {
    onLobbyStateChange?.(!state || state.phase === 'lobby');
  }, [state?.phase, onLobbyStateChange]);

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
        if (msg.type === 'state') {
          setState(msg.state);
        } else if (msg.type === 'error') {
          setErrorToast(msg.message);
          setTimeout(() => setErrorToast(null), 4000);
        }
      },
      setConnected,
      () => {
        sock.send({ type: 'host-connect' });
      }
    );
    socketRef.current = sock;
    return () => {
      santaVoice.stop();
      sock.close();
      if (vsClashTimerRef.current !== null) {
        window.clearTimeout(vsClashTimerRef.current);
      }
    };
  }, [roomCode]);

  // Non-blocking floating Elf Peek Toast (auto-clears after 4.2s — ZERO room pause!)
  useEffect(() => {
    const toast = state?.nonBlockingPeekToast;
    if (!toast || toast.id === lastPeekToastIdRef.current) return;
    lastPeekToastIdRef.current = toast.id;
    sfx.pop();
    setVisiblePeekToast(toast);
    const t = window.setTimeout(() => {
      setVisiblePeekToast((cur) => (cur?.id === toast.id ? null : cur));
    }, 4200);
    return () => window.clearTimeout(t);
  }, [state?.nonBlockingPeekToast?.id]);

  // Continue / Handoff Gate Countdown Ticker
  const gateFrozen = Boolean(state?.pausedBy);
  useEffect(() => {
    const gate = state?.continueGate;
    if (!gate) {
      setGateSecsLeft(0);
      return;
    }
    const baseMs = gate.pausedRemainingMs ?? gate.remainingMs ?? gate.durationSec * 1000;
    if (gateFrozen) {
      setGateSecsLeft(Math.max(0, Math.ceil(baseMs / 1000)));
      return;
    }
    const startedPerf = performance.now();
    const tick = () => {
      const rem = Math.max(0, baseMs - (performance.now() - startedPerf));
      setGateSecsLeft(Math.max(0, Math.ceil(rem / 1000)));
    };
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [
    state?.continueGate?.gateId,
    state?.continueGate?.remainingMs,
    state?.continueGate?.pausedRemainingMs,
    state?.continueGate?.durationSec,
    gateFrozen,
  ]);

  // Hot Potato Auto-Jump bar & Bomb Sound on Host TV
  useEffect(() => {
    const chaos = state?.chaos;
    if (!chaos || state?.phase !== 'chaos' || chaos.eventId !== 'hot-potato') return;
    if (chaos.bombExploded) {
      sfx.bombExplode();
      return;
    }
    const barId = setInterval(() => {
      const elapsed = Date.now() - (chaos.bombHoldSince || Date.now());
      setBombHoldPct(Math.min(100, (elapsed / 2500) * 100));
    }, 80);
    const soundId = setInterval(() => sfx.bombTick(), 420);
    return () => {
      clearInterval(barId);
      clearInterval(soundId);
    };
  }, [state?.phase, state?.chaos?.eventId, state?.chaos?.bombExploded, state?.chaos?.bombHoldSince]);

  // Padlock clang SFX on Host TV the instant a seat gets padlocked
  useEffect(() => {
    if (state?.phase === 'chaos' && state.chaos?.eventId === 'padlock' && state.chaos.applied) {
      sfx.padlockClang();
    }
  }, [state?.phase, state?.chaos?.eventId, state?.chaos?.applied, state?.chaos?.padlockTargetId]);

  // Santa Voice Announcer + Phase SFX + Suggestion #2 (1.5s VS Target Lock-On Clash!)
  useEffect(() => {
    if (!state) return;
    if (state.santaSpeech && santaEnabled) {
      santaVoice.speak(
        state.santaSpeech.id,
        state.santaSpeech.text,
        state.santaSpeech.mood,
        state.santaSpeech.clips
      );
    }

    const prev = prevPhaseRef.current;
    if (state.phase !== prev) {
      if (state.phase === 'round-intro') sfx.jingleChime();
      if (state.phase === 'reward') sfx.fanfare();

      // Trigger crisp 1.5s VS Lock-On right when Challenge Select launches a party mini-game!
      if (
        prev === 'challenge-select' &&
        state.phase === 'minigame' &&
        !state.practiceMode &&
        state.miniGame?.introStage === 'ready' &&
        state.miniGame.attackerId &&
        state.miniGame.bountyTargetId
      ) {
        if (vsClashTimerRef.current !== null) {
          window.clearTimeout(vsClashTimerRef.current);
        }
        sfx.giftSwapWhoosh();
        setVsClash({
          attackerId: state.miniGame.attackerId,
          targetId: state.miniGame.bountyTargetId,
          gameId: state.miniGame.gameId,
        });
        vsClashTimerRef.current = window.setTimeout(() => {
          setVsClash(null);
          vsClashTimerRef.current = null;
        }, 1500);
      } else if (state.phase !== 'minigame') {
        if (vsClashTimerRef.current !== null) {
          window.clearTimeout(vsClashTimerRef.current);
          vsClashTimerRef.current = null;
        }
        setVsClash(null);
      }

      prevPhaseRef.current = state.phase;
    }

    // Immediately drop VS Clash if the mini-game has already moved into countdown/active play
    if (state.phase === 'minigame' && state.miniGame?.introStage !== 'ready') {
      if (vsClashTimerRef.current !== null) {
        window.clearTimeout(vsClashTimerRef.current);
        vsClashTimerRef.current = null;
      }
      setVsClash(null);
    }
  }, [state, santaEnabled]);

  const send = (msg: ClientMessage) => socketRef.current?.send(msg);

  const toggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    sfx.muted = !next;
  };

  const toggleSanta = () => {
    const next = !santaEnabled;
    setSantaEnabled(next);
    santaVoice.enabled = next;
    if (!next) santaVoice.stop();
    else void santaVoice.playClips(['mic-back']);
  };

  if (!state) {
    return (
      <div className="h-full w-full overflow-hidden flex items-center justify-center">
        <MayhemWoodCardTile className="px-8 py-6 text-center">
          <div className="flex flex-col items-center gap-2 pt-2">
            <WrappedGift3D size="md" showTag={false} showHotBadge={false} />
            <div className="font-display text-xl font-black text-amber-100">
              Connecting TV Display to Room {roomCode}…
            </div>
          </div>
        </MayhemWoodCardTile>
      </div>
    );
  }

  if (state.phase === 'lobby') {
    return (
      <HostLobbyOverlay
        state={state}
        qrUrl={qrUrl}
        joinUrl={joinUrl}
        connected={connected}
        santaEnabled={santaEnabled}
        onToggleSanta={toggleSanta}
        send={send}
        onExit={onExit}
      />
    );
  }

  const gate = state.continueGate;
  const gatePct =
    gate && gate.neededCount > 0
      ? Math.min(100, (gate.readyPlayerIds.length / gate.neededCount) * 100)
      : 0;
  const handoffRequiredCount = state.handoffRequiredIds?.length || 0;
  const handoffConfirmedCount = state.handoffConfirmedIds?.length || 0;

  const roundSubtitle =
    state.roundType === 'shuffle'
      ? 'Warm-Up Shuffle'
      : state.roundType === 'middle'
        ? 'The Steals & Peeks'
        : 'Sudden Death Finale';

  const isFullBleedMiniGame = state.phase === 'minigame' && !vsClash;

  // Decluttered Upper Fireplace Stage: Render Sculpted Banners ONLY on Round Intro, Chaos, & Reward!
  // (Passive `turn-idle` & `challenge-select` banners retired so the fireplace & rug spotlight shine!)
  const renderPhaseBanner = () => {
    if (vsClash) return null;

    if (state.phase === 'round-intro') {
      const firstActionRound =
        state.currentRound === 2 || (state.totalRounds === 1 && state.currentRound === 1);
      return (
        <motion.div
          key="round-intro"
          initial={{ opacity: 0, y: -18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12 }}
          className="pointer-events-none absolute top-[78px] inset-x-4 z-30 flex justify-center"
        >
          <MayhemWoodCardTile className="px-4 py-1.5 flex flex-col items-center justify-center text-center gap-1.5 max-w-xl">
            <div className="flex items-center justify-center gap-2.5">
              <img
                src={
                  state.roundType === 'shuffle'
                    ? '/art/ui/game-kit/prop-snowball-3d.png'
                    : state.roundType === 'middle'
                      ? '/art/ui/game-kit/badge-swords-3d.png'
                      : '/art/ui/game-kit/badge-hot-flame-3d.png'
                }
                alt=""
                className="h-9 w-9 object-contain drop-shadow shrink-0"
              />
              <span className="rounded-full bg-black/45 border border-amber-300/45 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-amber-200">
                Round {state.currentRound} of {state.totalRounds}
              </span>
            </div>
            <AutoFitText maxPx={20} minPx={12} maxLines={1} className="w-full font-display font-black text-white text-center leading-tight">
              {state.roundType === 'shuffle'
                ? 'The Shuffle — Warm-Up Chaos Swaps!'
                : state.roundType === 'middle'
                  ? 'The Steals — Mini-Games & Peeks Unlocked!'
                  : 'Sudden Death Finale — Last Chance to Steal!'}
            </AutoFitText>
            {firstActionRound && (
              <div className="text-xs font-extrabold text-emerald-200 flex items-center justify-center gap-1.5">
                <img
                  src="/art/ui/game-kit/badge-peek-glass-3d.png"
                  alt=""
                  className="h-4 w-4 object-contain"
                />
                <span>Everyone received +1 Free Secret Gift Peek!</span>
              </div>
            )}
          </MayhemWoodCardTile>
        </motion.div>
      );
    }

    if (state.phase === 'chaos' && state.chaos) {
      const c = state.chaos;
      const isChain = c.eventId === 'conveyor-belt';
      const isCross = c.eventId === 'cross-fire';
      const isBomb = c.eventId === 'hot-potato';
      const isPadlock = c.eventId === 'padlock';

      const chaosTitle = isChain
        ? 'Sleigh-Chain Scramble'
        : isCross
          ? 'Mystery Cross-Fire'
          : stripLeadingEmoji(c.title);
      const chaosIconSrc = isPadlock
        ? '/art/ui/game-kit/badge-padlock-3d.png'
        : isBomb
          ? '/art/ui/game-kit/prop-bomb-3d.png'
          : isCross
            ? '/art/ui/game-kit/badge-swords-3d.png'
            : '/art/gifts/gift-box-1.png';

      return (
        <motion.div
          key={`chaos-${c.eventId}-${c.bombExploded}-${c.applied}`}
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="pointer-events-none absolute top-[76px] inset-x-4 z-30 flex flex-col items-center gap-2"
        >
          <MayhemWoodCardTile className="px-4 py-1.5 w-full max-w-xl flex flex-col items-center justify-center text-center">
            <div className="flex items-center justify-center gap-2">
              <img src={chaosIconSrc} alt="" className="h-7 w-7 object-contain drop-shadow shrink-0" />
              <span className="rounded-full bg-red-700/90 border border-amber-200/75 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-100">
                Chaos Event
              </span>
              <span className="font-display text-lg lg:text-xl font-black text-[#fff7df]">
                {chaosTitle}
              </span>
            </div>
            <AutoFitText
              maxPx={13}
              minPx={10}
              maxLines={2}
              className="w-full text-center font-bold text-amber-100/95 mt-1 leading-snug"
            >
              {c.description}
            </AutoFitText>

            {/* Sleigh-Chain Scramble Loops */}
            {isChain && c.subLoops && c.subLoops.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                {c.subLoops.slice(0, 4).map((loop, lIdx) => (
                  <div
                    key={lIdx}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-950/88 border border-emerald-300/65 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-100"
                  >
                    {loop.map((pid, i) => (
                      <span key={pid} className="inline-flex items-center gap-0.5">
                        <span>{state.players[pid]?.name}</span>
                        <ArrowRight className="h-2.5 w-2.5 text-emerald-300" />
                        {i === loop.length - 1 && (
                          <span className="text-emerald-300">{state.players[loop[0]]?.name}</span>
                        )}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* Mystery Cross-Fire Pair Pills */}
            {isCross && c.pairs && c.pairs.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                {c.pairs.slice(0, 8).map(([a, b], idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-950/90 border border-amber-300/70 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-100"
                  >
                    <span>{state.players[a]?.name}</span>
                    <Repeat className="h-3 w-3 text-amber-300" />
                    <span>{state.players[b]?.name}</span>
                  </span>
                ))}
              </div>
            )}

            {/* Hot Potato Live 2.5s Fuse Tracker (Die-Cut 3D Bomb!) */}
            {isBomb && !c.bombExploded && (
              <div className="mt-2 flex items-center justify-center gap-3">
                <img
                  src="/art/ui/game-kit/prop-bomb-3d.png"
                  alt="Bomb"
                  className="h-10 w-10 object-contain animate-pulse drop-shadow"
                />
                <div className="text-left">
                  <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <PlayerAvatar
                      avatar={state.players[c.bombHolderId || '']?.avatar || '🎅'}
                      size="xs"
                    />
                    <span>{state.players[c.bombHolderId || '']?.name} holds the bomb!</span>
                  </div>
                  <div className="h-2 w-48 rounded-full bg-red-950 border border-red-400/50 overflow-hidden mt-1">
                    <div
                      className="h-full bg-gradient-to-r from-amber-300 to-red-500 transition-all duration-75"
                      style={{ width: `${bombHoldPct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Hot Potato Chain-Reaction Blast Swap Summary */}
            {isBomb && c.bombExploded && (
              <div className="mt-2 space-y-1">
                <div className="text-xs font-black text-rose-200">
                  CHAIN-REACTION BLAST! Caught:{' '}
                  {(c.blownUpIds || []).map((id) => state.players[id]?.name).join(', ')}
                </div>
                {c.bombSwapPairs && c.bombSwapPairs.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {c.bombSwapPairs.map(([a, b], idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-full bg-rose-950/90 border border-rose-400/70 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-100"
                      >
                        {state.players[a]?.name} <Repeat className="h-3 w-3 text-rose-300" />{' '}
                        {state.players[b]?.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Padlock Applied Slam Badge (3D Padlock!) */}
            {isPadlock && c.applied && c.padlockTargetId && (
              <motion.div
                initial={{ scale: 1.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-200 to-amber-500 border border-white px-3.5 py-0.5 text-xs font-black text-amber-950 shadow-lg"
              >
                <img
                  src="/art/ui/game-kit/badge-padlock-3d.png"
                  alt=""
                  className="h-4 w-4 object-contain"
                />
                <span>
                  {state.players[c.padlockTargetId]?.name} Padlocked{' '}
                  {state.roundType === 'shuffle' ? 'This Round!' : 'for 2 Rounds!'}
                </span>
              </motion.div>
            )}
          </MayhemWoodCardTile>
        </motion.div>
      );
    }

    if (state.phase === 'reward' && state.reward) {
      const r = state.reward;
      const winner = state.players[r.winnerId];
      const sidePeekNames = (r.peekWinnersIds || [])
        .filter((id) => id !== r.winnerId && state.players[id])
        .map((id) => state.players[id].name);

      return (
        <motion.div
          key="reward"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="pointer-events-none absolute top-[76px] inset-x-4 z-30 flex justify-center"
        >
          <MayhemWoodCardTile className="px-4 py-1.5 flex flex-col items-center justify-center text-center gap-1 max-w-xl">
            <div className="flex items-center justify-center gap-2.5">
              <img
                src="/art/ui/game-kit/trophy-superlative-3d.png"
                alt="Winner"
                className="h-8 w-8 object-contain drop-shadow shrink-0"
              />
              {winner && <PlayerAvatar avatar={winner.avatar} size="sm" />}
              <span className="font-display text-base lg:text-xl font-black text-white leading-tight">
                {winner?.name} Wins the {r.mode === 'brawl' ? 'Showdown' : 'Duel'}!
              </span>
              {handoffRequiredCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/80 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-black text-white">
                  <CheckCircle2 className="h-3 w-3" /> {handoffConfirmedCount}/{handoffRequiredCount} Swapped
                </span>
              )}
            </div>
            <AutoFitText maxPx={13} minPx={10} maxLines={1} className="w-full font-bold text-amber-100 text-center">
              {r.resolved ? r.summary : 'Choosing Keep or Steal on their phone…'}
            </AutoFitText>
            {sidePeekNames.length > 0 && (
              <div className="text-[11px] font-extrabold text-emerald-200 flex items-center justify-center gap-1">
                <img
                  src="/art/ui/game-kit/badge-peek-glass-3d.png"
                  alt=""
                  className="h-3.5 w-3.5 object-contain"
                />
                <span>+1 Secret Peek Earned: {sidePeekNames.join(' · ')}</span>
              </div>
            )}
          </MayhemWoodCardTile>
        </motion.div>
      );
    }

    return null;
  };

  const highlightIds =
    vsClash
      ? [vsClash.attackerId, vsClash.targetId]
      : state.phase === 'minigame' && state.miniGame
        ? state.miniGame.participantIds
        : state.phase === 'reward' && state.reward
          ? [state.reward.winnerId]
          : state.activePlayerId
            ? [state.activePlayerId]
            : [];

  return (
    <div className="relative h-full w-full overflow-hidden flex flex-col justify-between select-none">

      {/* 1. FULL-BLEED COZY NORTH POLE LODGE HEARTH STAGE (2.5D Horseshoe + Hearth Pedestals) */}
      <div className="absolute inset-0 z-0">
        <LodgeHearthStage
          state={state}
          highlightIds={highlightIds}
          dimmed={isFullBleedMiniGame || state.phase === 'big-reveal'}
        />
      </div>

      {/* Error Toast */}
      <AnimatePresence>
        {errorToast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-red-700 border-2 border-amber-300 px-5 py-2.5 text-xs font-extrabold text-white shadow-xl"
          >
            {errorToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. TOP PAINTED 3D WALNUT BROADCAST BAR (Hidden during 100% Full-Bleed Mini-Games!) */}
      {!isFullBleedMiniGame && (
        <header className="relative z-40 shrink-0 flex items-start justify-between gap-2 px-4 pt-2">
          {/* Top-Left: Carved Wood Square Home + Grooved Room Code Plaque */}
          <div className="flex items-center gap-2 pt-1 shrink-0">
            <MayhemWoodIconButton
              type="button"
              size="md"
              onClick={onExit}
              title="Return Home"
            >
              <Home className="h-4 w-4" />
            </MayhemWoodIconButton>

            <MayhemGroovedPlaque
              size="sm"
              className="inline-flex items-center gap-1.5 text-xs font-black tracking-widest text-amber-100 whitespace-nowrap"
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  connected ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'
                }`}
              />
              <span>ROOM {state.roomCode}</span>
            </MayhemGroovedPlaque>
          </div>

          {/* Top-Center: 9-Sliced Grooved Walnut Plaque (Round & Turn Always Centered Inside Groove!) */}
          <MayhemGroovedPlaque
            size="md"
            className="flex-1 max-w-[460px] flex items-center justify-center text-center"
          >
            <AutoFitText
              maxPx={15}
              minPx={10}
              maxLines={1}
              className="w-full flex items-center justify-center gap-2 text-center whitespace-nowrap"
            >
              <span className="font-display font-black text-[#fff8ea]">
                ROUND {state.currentRound} / {state.totalRounds}
              </span>
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-300 align-middle" />
              <span className="font-display font-black text-amber-300">
                TURN {Math.max(1, state.turnInRound)} / {state.turnsPerRound}
              </span>
              <span className="hidden md:inline-flex items-center rounded-full bg-black/40 border border-amber-300/45 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-100">
                {roundSubtitle}
              </span>
            </AutoFitText>
          </MayhemGroovedPlaque>

          {/* Top-Right: Carved 3D Wood Square Control Pills */}
          <div className="relative flex items-center gap-1.5 pt-1">
            <MayhemWoodIconButton
              type="button"
              size="md"
              data-music-toggle="true"
              onClick={() => homeMusic.toggleMute()}
              title={musicMuted ? 'Play Holiday Music' : 'Stop Holiday Music'}
            >
              {musicMuted ? (
                <VolumeX className="h-4 w-4 text-rose-300" />
              ) : (
                <Music className="h-4 w-4 text-emerald-300" />
              )}
            </MayhemWoodIconButton>

            <MayhemWoodIconButton
              type="button"
              size="md"
              onClick={toggleSanta}
              title="Toggle Santa Voice"
            >
              {santaEnabled ? (
                <Mic className="h-4 w-4 text-amber-300" />
              ) : (
                <MicOff className="h-4 w-4 text-rose-300" />
              )}
            </MayhemWoodIconButton>

            <MayhemWoodIconButton
              type="button"
              size="md"
              onClick={toggleSfx}
              title="Toggle Sound Effects"
            >
              {sfxEnabled ? (
                <Volume2 className="h-4 w-4 text-amber-100" />
              ) : (
                <VolumeX className="h-4 w-4 text-rose-300" />
              )}
            </MayhemWoodIconButton>

            <FullscreenToggleButton />

            {/* Discreet Settings Popover */}
            <div className="relative">
              <MayhemWoodIconButton
                type="button"
                size="md"
                onClick={() => {
                  sfx.pop();
                  setSettingsOpen((v) => !v);
                }}
                title="Game Controls"
              >
                <Settings className="h-4 w-4" />
              </MayhemWoodIconButton>

              <AnimatePresence>
                {settingsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.94 }}
                    className="absolute right-0 mt-2 w-48 rounded-2xl bg-gradient-to-b from-[#542e14]/98 to-[#281307]/98 border-2 border-[#e0a968] p-2 shadow-2xl z-50 flex flex-col gap-1.5"
                  >
                    <div className="px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300/85 flex items-center gap-1">
                      <Gift className="h-3 w-3" /> Host Controls
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        send({ type: 'restart-game' });
                      }}
                      className="flex items-center gap-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/50 px-3 py-2 text-xs font-extrabold text-amber-100 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-amber-300" /> Restart Game
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        send({ type: 'restart-lobby' });
                      }}
                      className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3 py-2 text-xs font-extrabold text-amber-100 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-rose-300" /> Back to Lobby
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>
      )}

      {/* 3. FLOATING STAGE OVERLAYS */}
      <AnimatePresence mode="wait">{renderPhaseBanner()}</AnimatePresence>

      {/* Suggestion #2: 1.5s Dramatic VS Target Lock-On Before Mini-Game Briefing */}
      <AnimatePresence>
        {vsClash && (
          <VsTargetLockOnOverlay
            state={state}
            attackerId={vsClash.attackerId}
            targetId={vsClash.targetId}
            gameId={vsClash.gameId}
          />
        )}
      </AnimatePresence>

      {/* Non-Blocking Floating Elf Peek Toast */}
      <AnimatePresence>
        {visiblePeekToast && !isFullBleedMiniGame && (
          <motion.div
            key={`peek-toast-${visiblePeekToast.id}`}
            initial={{ opacity: 0, x: -32, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -24, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            className="pointer-events-none absolute top-[78px] left-4 z-40"
          >
            <MayhemWoodCardTile className="flex items-center gap-2.5 px-4 pt-3.5 pb-2.5">
              <img
                src="/art/ui/game-kit/badge-peek-glass-3d.png"
                alt="Secret Peek"
                className="h-9 w-9 object-contain drop-shadow shrink-0"
              />
              <div className="text-left">
                <div className="text-[9px] font-black uppercase tracking-widest text-emerald-200">
                  Secret Gift Peek
                </div>
                <div className="font-display text-sm font-black text-white leading-tight flex items-center gap-1.5">
                  <PlayerAvatar avatar={visiblePeekToast.playerAvatar} size="xs" />
                  <span>{visiblePeekToast.playerName} peeked a gift!</span>
                </div>
              </div>
            </MayhemWoodCardTile>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Snow-Capped Walnut PAUSED BY Banner */}
      <AnimatePresence>
        {state.pausedBy && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
          >
            <MayhemWoodCardTile className="px-10 pt-8 pb-6 text-center">
              <div className="flex flex-col items-center space-y-2">
                <PauseCircle className="h-12 w-12 text-amber-300 drop-shadow" />
                <div className="font-display text-3xl font-black text-amber-200">GAME PAUSED</div>
                <div className="flex items-center justify-center gap-2 text-base font-extrabold text-white">
                  {state.players[state.pausedBy.playerId] && (
                    <PlayerAvatar avatar={state.players[state.pausedBy.playerId].avatar} size="sm" />
                  )}
                  <span>Paused by {state.pausedBy.playerName}</span>
                </div>
                <div className="text-xs font-bold text-amber-100/90">
                  Tap <strong>Resume</strong> on any phone to continue!
                </div>
              </div>
            </MayhemWoodCardTile>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pillar 5: 100% Full-Bleed 16:9 Mini-Game TV Stage */}
      {isFullBleedMiniGame && (
        <div className="absolute inset-0 z-45 bg-[#091526]">
          <MiniGameTvOverlay state={state} send={send} />
        </div>
      )}

      {/* Synchronized "3-2-1 UNWRAP!" Grand Finale Ceremony */}
      {state.phase === 'big-reveal' && (
        <BigRevealCeremony
          state={state}
          onPlayAgain={() => send({ type: 'restart-game' })}
          onBackToLobby={() => send({ type: 'restart-lobby' })}
        />
      )}

      {/* 4. BOTTOM COHESIVE 3D SANTA BROADCAST PLAQUE (Hidden during Full-Bleed Mini-Games) */}
      {!isFullBleedMiniGame && (
        <div className="relative z-40 px-3 pb-1.5">
          <SantaSpeechBar
            speech={state.santaSpeech}
            status={santaStatus}
            onReplay={() =>
              state.santaSpeech?.clips?.length
                ? void santaVoice.playClips(state.santaSpeech.clips)
                : void santaVoice.playClips(['mic-back'])
            }
            gate={gate}
            gatePct={gatePct}
            gateSecsLeft={gateSecsLeft}
            pausedBy={state.pausedBy}
            handoffConfirmedCount={handoffConfirmedCount}
            handoffRequiredCount={handoffRequiredCount}
          />
        </div>
      )}
    </div>
  );
}
