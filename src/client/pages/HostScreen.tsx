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
  Crown,
  Bot,
  Sparkles,
  ExternalLink,
  Trophy,
  Lock,
  Swords,
  Zap,
} from 'lucide-react';
import type { ClientMessage, RoomState, ServerMessage } from '../../shared/types';
import { MINI_GAMES } from '../../shared/catalog';
import { RoomSocket } from '../lib/socket';
import { sfx } from '../lib/sound';
import { santaVoice, type SantaVoiceStatus } from '../lib/santa';
import { SeatingCircle } from '../components/SeatingCircle';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { FullscreenPrompt, FullscreenToggleButton } from '../components/FullscreenPrompt';
import { SantaSpeechBar } from '../components/SantaSpeechBar';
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
import { MiniGameHostView } from '../minigames/MiniGameHostView';

interface HostScreenProps {
  roomCode: string;
  onExit: () => void;
}

const BULB_COLORS = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#f472b6'];

export function HostScreen({ roomCode, onExit }: HostScreenProps) {
  const [state, setState] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [santaEnabled, setSantaEnabled] = useState(true);
  const [santaStatus, setSantaStatus] = useState<SantaVoiceStatus>({ mode: 'ready' });
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [gateSecsLeft, setGateSecsLeft] = useState(0);
  const [peekSecsLeft, setPeekSecsLeft] = useState(10);
  const [bombHoldPct, setBombHoldPct] = useState(0);

  const socketRef = useRef<RoomSocket | null>(null);
  const prevPhaseRef = useRef<string>('');
  const prevCountdownRef = useRef<number>(-1);

  const joinUrl = `${window.location.origin}/?mode=join&room=${roomCode}`;

  useEffect(() => {
    return santaVoice.onStatusChange(setSantaStatus);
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
    };
  }, [roomCode]);

  // Continue Gate Countdown Ticker (Clock-Skew-Proof & Pause/Sneak-Peek Aware!)
  const gateFrozen = Boolean(state?.pausedBy || state?.activePeek);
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

  // 10-Second Active Sneak Peek Ticker on Host TV
  useEffect(() => {
    const ap = state?.activePeek;
    if (!ap || ap.stage !== 'viewing') {
      setPeekSecsLeft(10);
      return;
    }
    const totalMs = ap.durationMs || 10000;
    const startedPerf = performance.now();
    setPeekSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setPeekSecsLeft(Math.max(0, Math.ceil(rem / 1000)));
    }, 150);
    return () => clearInterval(id);
  }, [state?.activePeek?.peekId, state?.activePeek?.stage, state?.activePeek?.durationMs]);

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

  // Santa Voice Announcer + Web Audio SFX sync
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
    if (state.phase !== prevPhaseRef.current) {
      if (state.phase === 'round-intro' || state.phase === 'bonus-deal') sfx.jingleChime();
      if (state.phase === 'reward' || state.phase === 'big-reveal') sfx.fanfare();
      prevPhaseRef.current = state.phase;
    }
    if (state.phase === 'game-announce' && state.announcement) {
      if (state.announcement.countdownSeconds !== prevCountdownRef.current) {
        prevCountdownRef.current = state.announcement.countdownSeconds;
        sfx.countdownTick(state.announcement.countdownSeconds <= 3);
      }
    } else {
      prevCountdownRef.current = -1;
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
      <div className="h-[100dvh] w-screen overflow-hidden flex items-center justify-center">
        <div className="glass-card rounded-3xl px-8 py-6 text-center">
          <div className="text-4xl mb-2 animate-bounce">🎄</div>
          <div className="font-display text-xl font-bold">Connecting TV Display to Room {roomCode}...</div>
        </div>
      </div>
    );
  }

  const vipPlayer = state.vipPlayerId ? state.players[state.vipPlayerId] : null;
  const gate = state.continueGate;
  const gatePct =
    gate && gate.neededCount > 0 ? Math.min(100, (gate.readyPlayerIds.length / gate.neededCount) * 100) : 0;

  // Dynamic Floating Stage Ribbon (NEVER pushes or resizes the Player Circle!)
  const renderDynamicStageOverlay = () => {
    if (state.phase === 'round-intro') {
      return (
        <motion.div
          key="round-intro"
          initial={{ opacity: 0, y: -16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12 }}
          className="pointer-events-none absolute top-2 inset-x-4 z-30 flex justify-center"
        >
          <div className="glass-card rounded-2xl px-6 py-2.5 border-2 border-amber-300/70 gold-glow flex items-center gap-3 max-w-2xl">
            <span className="text-3xl">
              {state.roundType === 'shuffle' ? '🔄' : state.roundType === 'middle' ? '⚔️' : '🔥'}
            </span>
            <div className="text-left">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
                Round {state.currentRound} of {state.totalRounds}
              </div>
              <div className="font-display text-xl font-extrabold text-white leading-tight">
                {state.roundType === 'shuffle'
                  ? 'The Shuffle — Chaos Swaps & Passes'
                  : state.roundType === 'middle'
                    ? 'The Steals & Secret Peeks Unlocked!'
                    : 'Sudden Death Finale!'}
              </div>
            </div>
          </div>
        </motion.div>
      );
    }

    if (state.phase === 'bonus-deal') {
      return (
        <motion.div
          key="bonus-deal"
          initial={{ opacity: 0, y: -16, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12 }}
          className="pointer-events-none absolute top-2 inset-x-4 z-30 flex justify-center"
        >
          <div className="glass-card rounded-2xl px-6 py-2.5 border-2 border-amber-300 gold-glow flex items-center gap-3">
            <span className="text-3xl animate-bounce">🃏</span>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
                Power-Ups Unlocked
              </div>
              <div className="font-display text-xl font-extrabold text-white leading-tight">
                Secret Bonus Cards Dealt to Every Phone!
              </div>
            </div>
          </div>
        </motion.div>
      );
    }

    if (state.phase === 'chaos' && state.chaos) {
      const c = state.chaos;
      return (
        <motion.div
          key={`chaos-${c.eventId}-${c.bombExploded}`}
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="pointer-events-none absolute top-2 inset-x-4 z-30 flex flex-col items-center gap-2"
        >
          <div className="glass-card rounded-2xl px-5 py-2.5 border-2 border-rose-400/70 max-w-2xl text-center shadow-2xl">
            <div className="flex items-center justify-center gap-2">
              <span className="rounded-full bg-rose-500/30 border border-rose-300/50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-200">
                Chaos Event
              </span>
              <span className="font-display text-xl font-extrabold text-amber-100">{c.title}</span>
            </div>
            <p className="text-xs text-amber-50/90 mt-0.5 line-clamp-2">{c.description}</p>

            {/* Compact Hot Potato HUD inside the ribbon */}
            {c.eventId === 'hot-potato' && !c.bombExploded && (
              <div className="mt-2 flex items-center justify-center gap-3">
                <img
                  src="/art/bomb-3d.jpg"
                  alt="Bomb"
                  className="h-9 w-9 rounded-xl object-cover border border-amber-300 animate-pulse"
                />
                <div className="text-left">
                  <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <PlayerAvatar avatar={state.players[c.bombHolderId || '']?.avatar || '🎅'} size="xs" />
                    <span>{state.players[c.bombHolderId || '']?.name} holds the bomb!</span>
                  </div>
                  <div className="h-1.5 w-44 rounded-full bg-red-950 overflow-hidden mt-1">
                    <div
                      className="h-full bg-gradient-to-r from-amber-300 to-red-500 transition-all duration-75"
                      style={{ width: `${bombHoldPct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {c.eventId === 'hot-potato' && c.bombExploded && (
              <div className="mt-1.5 text-xs font-extrabold text-rose-200">
                💥 BOOM! Caught in blast: {(c.blownUpIds || []).map((id) => state.players[id]?.name).join(', ')} — follow red arrows!
              </div>
            )}

            {c.eventId === 'padlock' && c.applied && c.padlockTargetId && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-amber-400/25 px-3 py-0.5 text-xs font-extrabold text-amber-200">
                <Lock className="h-3 w-3" /> {state.players[c.padlockTargetId]?.name} Padlocked{' '}
                {state.roundType === 'shuffle' ? 'for This Round!' : 'for 2 Rounds!'}
              </div>
            )}
          </div>
        </motion.div>
      );
    }

    if (state.phase === 'challenge-select') {
      const attacker = state.activePlayerId ? state.players[state.activePlayerId] : null;
      return (
        <motion.div
          key="challenge-select"
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="pointer-events-none absolute top-2 inset-x-4 z-30 flex justify-center"
        >
          <div className="glass-card rounded-2xl px-5 py-2.5 border-2 border-amber-300/70 flex items-center gap-3 shadow-2xl">
            <Swords className="h-6 w-6 text-amber-300 shrink-0" />
            {attacker && <PlayerAvatar avatar={attacker.avatar} size="sm" />}
            <div className="text-left">
              <div className="font-display text-lg font-extrabold text-white leading-tight">
                {attacker?.name} Is Picking a 1v1 Rival!
              </div>
              <div className="text-xs text-amber-200/80">Choosing any unlocked opponent on their phone...</div>
            </div>
          </div>
        </motion.div>
      );
    }

    if (state.phase === 'game-announce' && state.announcement) {
      const ann = state.announcement;
      const meta = MINI_GAMES[ann.gameId];
      return (
        <motion.div
          key="game-announce"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.92 }}
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-4"
        >
          <div className="glass-card rounded-3xl px-7 py-5 border-2 border-amber-300 gold-glow max-w-xl w-full text-center space-y-3 bg-[#06181a]/92">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/50 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200">
              <Zap className="h-3 w-3" />
              {ann.mode === 'brawl' ? 'Group Brawl (Unlocked)' : '1v1 Steal Duel'} · Play Bonus Cards Now!
            </div>

            <div className="flex items-center justify-center gap-5">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-amber-300 bg-red-900/80 shadow-[0_0_24px_rgba(251,191,36,0.5)]">
                <span className="font-display text-4xl font-extrabold text-amber-100">
                  {ann.pausedByPlayerId ? '⏸' : ann.countdownSeconds}
                </span>
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2.5">
                  {meta.iconSrc ? (
                    <img
                      src={meta.iconSrc}
                      alt={meta.name}
                      className="h-14 w-14 rounded-2xl object-cover border-2 border-amber-300 shadow-lg shrink-0"
                    />
                  ) : (
                    <span className="text-3xl">{meta.emoji}</span>
                  )}
                  <h2 className="font-display text-2xl md:text-3xl font-extrabold text-white">{meta.name}</h2>
                </div>
                <p className="text-xs text-amber-100/85 mt-0.5">{meta.tagline}</p>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              {ann.participantIds.map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                return (
                  <div
                    key={pid}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-950/90 border border-amber-300/40 px-3 py-1 text-xs font-extrabold text-white"
                  >
                    <PlayerAvatar avatar={p.avatar} size="xs" />
                    <span>{p.name}</span>
                  </div>
                );
              })}
            </div>

            {ann.historyLog.length > 0 && (
              <div className="rounded-xl bg-rose-500/25 border border-rose-300/50 px-3 py-1.5 text-xs font-extrabold text-rose-100">
                {ann.historyLog[ann.historyLog.length - 1]}
              </div>
            )}
          </div>
        </motion.div>
      );
    }

    if (state.phase === 'reward' && state.reward) {
      const r = state.reward;
      const winner = state.players[r.winnerId];
      return (
        <motion.div
          key="reward"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="pointer-events-none absolute top-2 inset-x-4 z-30 flex justify-center"
        >
          <div className="glass-card rounded-2xl px-6 py-3 border-2 border-amber-300 gold-glow flex items-center gap-3.5 max-w-2xl">
            <Trophy className="h-7 w-7 text-amber-300 shrink-0" />
            {winner && <PlayerAvatar avatar={winner.avatar} size="sm" />}
            <div className="text-left">
              <div className="font-display text-lg font-extrabold text-white leading-tight">
                {winner?.name} Wins the {r.mode === 'brawl' ? 'Group Brawl' : 'Duel'}!
              </div>
              <div className="text-xs text-emerald-200 font-semibold">
                {r.resolved ? r.summary : `Choosing their gift reward on their phone...`}
              </div>
            </div>
          </div>
        </motion.div>
      );
    }

    return null;
  };

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col pt-3.5 pb-2 px-4 lg:px-5 max-w-[1920px] mx-auto">
      <FullscreenPrompt />

      {/* Top Twinkling Fairy Lights */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-20 flex justify-around px-2 py-1 border-b border-emerald-900/50 bg-gradient-to-b from-[#04101c]/90 to-transparent">
        {Array.from({ length: 24 }).map((_, i) => {
          const color = BULB_COLORS[i % BULB_COLORS.length];
          return (
            <span
              key={i}
              className="bulb-twinkle h-2.5 w-2 rounded-full"
              style={{
                backgroundColor: color,
                boxShadow: `0 0 10px ${color}`,
                animationDelay: `${(i % 5) * 0.3}s`,
              }}
            />
          );
        })}
      </div>

      {/* Error Toast */}
      <AnimatePresence>
        {errorToast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-red-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-xl"
          >
            {errorToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. COMPACT TOP BROADCAST BAR (Fixed Height) */}
      <header className="h-11 shrink-0 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onExit}
            className="rounded-xl bg-white/10 border border-white/15 p-1.5 text-amber-100 hover:bg-white/15"
            title="Main Screen"
          >
            <Home className="h-4 w-4" />
          </button>
          <h1 className="font-display text-lg lg:text-xl font-extrabold text-amber-100 truncate">
            White Elephant
          </h1>
          <span className="rounded-lg bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-xs font-extrabold tracking-widest text-amber-200 shrink-0">
            ROOM {state.roomCode}
          </span>
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${connected ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'}`}
          />
          {state.phase !== 'lobby' && (
            <span className="hidden sm:inline-flex items-center rounded-lg bg-white/10 border border-white/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-100/90 shrink-0">
              Round {state.currentRound}/{state.totalRounds} · Turn {state.turnInRound}/{state.turnsPerRound}
            </span>
          )}
        </div>

        {/* Display-Only Controls: Audio + Fullscreen + Restart Lobby + Restart Game */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={toggleSanta}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              santaEnabled
                ? 'bg-red-600/35 border-red-400/60 text-red-100'
                : 'bg-white/5 border-white/15 text-white/50'
            }`}
          >
            {santaEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            <span className="hidden xl:inline">Santa</span>
          </button>
          <button
            onClick={toggleSfx}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              sfxEnabled
                ? 'bg-amber-400/20 border-amber-300/50 text-amber-100'
                : 'bg-white/5 border-white/15 text-white/50'
            }`}
          >
            {sfxEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <FullscreenToggleButton />
          <button
            onClick={() => send({ type: 'restart-lobby' })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 text-xs font-extrabold text-amber-100 hover:bg-white/15"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restart Lobby
          </button>
          {state.phase !== 'lobby' && (
            <button
              onClick={() => send({ type: 'restart-game' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/50 px-3 py-1.5 text-xs font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Restart Game
            </button>
          )}
        </div>
      </header>

      {/* 2. LOCKED 16:9 MAIN STAGE (Zero Vertical Overflow!) */}
      <div className="flex-1 min-h-0 flex gap-4 py-2 overflow-hidden">
        {/* HERO CENTER STAGE — PLAYER CIRCLE PERMANENTLY ANCHORED IN PLACE */}
        <div className="flex-1 min-w-0 h-full relative rounded-3xl glass-card flex items-center justify-center overflow-hidden p-3">
          {/* Permanently mounted Seating Circle (NEVER bounces or shifts — stays 100% visible during Santa Quick Draw, Gift Stacker, Elf Assembly Line & The Shake Off!) */}
          <div
            className={`transition-opacity duration-300 ${
              (state.phase === 'minigame' &&
                state.miniGame?.gameId !== 'santa-toss' &&
                state.miniGame?.gameId !== 'quick-draw' &&
                state.miniGame?.gameId !== 'present-stacker' &&
                state.miniGame?.gameId !== 'elf-assembly' &&
                state.miniGame?.gameId !== 'shake-off' &&
                state.miniGame?.gameId !== 'snowball-sniper' &&
                state.miniGame?.gameId !== 'naughty-memory' &&
                !(state.miniGame?.gameId === 'drawing-challenge' && state.miniGame?.stage === 'playing')) ||
              state.phase === 'big-reveal'
                ? 'opacity-15 pointer-events-none scale-95'
                : 'opacity-100'
            }`}
          >
            <SeatingCircle
              state={state}
              highlightIds={
                state.activePeek
                  ? [state.activePeek.playerId]
                  : state.phase === 'minigame' && state.miniGame
                    ? state.miniGame.participantIds
                    : state.activePlayerId
                      ? [state.activePlayerId]
                      : []
              }
            />
          </div>

          {/* Dynamic Floating Broadcast Overlays (0px layout shift!) */}
          <AnimatePresence mode="wait">{renderDynamicStageOverlay()}</AnimatePresence>

          {/* Floating 3D SNEAK PEEK PAUSE Banner on Host TV */}
          <AnimatePresence>
            {state.activePeek && !state.pausedBy && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-[2px]"
              >
                <div className="glass-card rounded-3xl px-8 py-6 border-2 border-amber-300 gold-glow text-center space-y-2.5 max-w-md">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/50 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200">
                    ⏸ Party Paused · Secret Sneak Peek
                  </div>
                  <img
                    src="/art/sneak-peek-elf.png"
                    alt="Elf Sneak Peeking"
                    className="mx-auto h-28 w-28 object-contain drop-shadow-[0_12px_24px_rgba(251,191,36,0.4)]"
                  />
                  <div className="flex items-center justify-center gap-2.5">
                    <PlayerAvatar avatar={state.activePeek.playerAvatar} size="md" />
                    <div className="text-left">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                        Player {state.activePeek.playerNumber}
                      </div>
                      <div className="font-display text-2xl font-extrabold text-white leading-tight">
                        {state.activePeek.playerName} is Sneak Peeking!
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-amber-100/85">
                    {state.activePeek.stage === 'viewing'
                      ? `Resuming automatically in ${peekSecsLeft}s…`
                      : 'Choosing a wrapped mystery gift to inspect…'}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bold Floating PAUSED BY Banner on Host TV */}
          <AnimatePresence>
            {state.pausedBy && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
              >
                <div className="glass-card rounded-3xl px-8 py-6 border-2 border-amber-300 gold-glow text-center space-y-2">
                  <div className="text-4xl">⏸️</div>
                  <div className="font-display text-3xl font-extrabold text-amber-200">
                    GAME PAUSED
                  </div>
                  <div className="flex items-center justify-center gap-2 text-base font-extrabold text-white">
                    {state.players[state.pausedBy.playerId] && (
                      <PlayerAvatar avatar={state.players[state.pausedBy.playerId].avatar} size="sm" />
                    )}
                    <span>Paused by {state.pausedBy.playerName}</span>
                  </div>
                  <div className="text-xs text-amber-100/80">
                    Tap <strong>Resume</strong> on any phone to continue!
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Live Mini-Game Arena Overlay (Santa Quick Draw, Gift Stacker & Elf Assembly Line overlay cleanly on top of the Party Circle!) */}
          {state.phase === 'minigame' &&
            (state.miniGame?.gameId === 'santa-toss' ? (
              <PresentTossHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'quick-draw' ? (
              <QuickDrawHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'present-stacker' ? (
              <StackerHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'elf-assembly' ? (
              <ElfAssemblyHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'shake-off' ? (
              <ShakeOffHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'snowball-sniper' ? (
              <SnowballSniperHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'drawing-challenge' ? (
              <DrawingHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'carol-mashup' ? (
              <CarolMashupHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'holiday-trivia' ? (
              <ChristmasTriviaHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'sleigh-slalom' ? (
              <SleighSlalomHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'majority-rules' ? (
              <FunniestElfHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'pass-defuse' ? (
              <ReindeerRaceHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'naughty-memory' ? (
              <NaughtyMemoryHostOverlay state={state} />
            ) : state.miniGame?.gameId === 'rps' ? (
              <RpsHostOverlay state={state} />
            ) : (
              <div className="absolute inset-0 z-30 p-3 flex items-center justify-center overflow-y-auto">
                <div className="w-full max-w-4xl">
                  <MiniGameHostView state={state} />
                </div>
              </div>
            ))}

          {/* Final Big Gift Reveal Overlay */}
          {state.phase === 'big-reveal' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute inset-0 z-30 p-5 flex flex-col items-center justify-center bg-[#06181a]/88 backdrop-blur-md overflow-y-auto"
            >
              <div className="flex items-center gap-3 mb-4">
                <img
                  src="/art/gift-3d.jpg"
                  alt="Big Reveal"
                  className="h-14 w-14 rounded-2xl object-cover border-2 border-amber-300 shadow-lg"
                />
                <div>
                  <h2 className="font-display text-3xl font-extrabold text-amber-200 leading-tight">
                    The Big Gift Reveal!
                  </h2>
                  <p className="text-xs text-amber-100/80">Unwrap the present in your lap right now!</p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 w-full max-w-4xl">
                {state.seatOrder.map((pid) => {
                  const p = state.players[pid];
                  const g = state.gifts[p.giftId];
                  return (
                    <div
                      key={pid}
                      className="rounded-2xl bg-[#071512]/90 border border-amber-300/40 p-3 flex items-center gap-2.5"
                    >
                      <PlayerAvatar avatar={p.avatar} size="md" />
                      <div className="min-w-0 flex-1 text-left">
                        <div className="text-xs font-extrabold text-white truncate">{p.name}</div>
                        {g && (
                          <>
                            <div className="text-[10px] text-emerald-300 font-bold truncate">
                              #{g.labelNumber} "{g.clue}"
                            </div>
                            <div className="text-xs font-extrabold text-amber-200 truncate">
                              {g.secretContents || 'Unwrap IRL!'}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>

        {/* SLIM RIGHT INFO RAIL (Fixed Width, Fits 16:9 Without Page Scroll) */}
        <aside className="w-[270px] xl:w-[305px] shrink-0 h-full flex flex-col gap-3 min-h-0">
          {state.phase === 'lobby' ? (
            /* LOBBY QR SCAN & TESTING PANEL */
            <div className="glass-card rounded-3xl p-4 h-full flex flex-col justify-between text-center overflow-y-auto">
              <div className="space-y-2.5">
                <div className="inline-block wood-sign rounded-xl px-3.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200">
                  Scan With Phone
                </div>

                {qrUrl && (
                  <img
                    src={qrUrl}
                    alt="Scan to join White Elephant Party"
                    className="mx-auto h-32 w-32 xl:h-36 xl:w-36 rounded-2xl border-4 border-amber-300/70 bg-white p-1 shadow-xl"
                  />
                )}

                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
                    Room Code
                  </div>
                  <div className="font-display text-4xl font-extrabold tracking-[0.2em] text-white leading-none mt-0.5">
                    {state.roomCode}
                  </div>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5 text-left space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-amber-200/75 font-bold">Rounds</span>
                    <span className="font-extrabold text-amber-300">
                      {state.totalRounds} ({state.totalRounds <= 3 ? 'Quick' : state.totalRounds <= 5 ? 'Standard' : 'Marathon'})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-amber-200/75 font-bold">Captain</span>
                    <span className="font-extrabold text-emerald-300 inline-flex items-center gap-1 truncate max-w-[140px]">
                      <Crown className="h-3 w-3 text-amber-300 shrink-0" />
                      {vipPlayer ? vipPlayer.name : '1st Player'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Lobby Quick Bot Testing Controls */}
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <div className="flex gap-1.5">
                  <button
                    onClick={() => {
                      sfx.pop();
                      send({ type: 'add-bot' });
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-white/10 border border-white/15 py-2 text-[11px] font-bold text-white hover:bg-white/15"
                  >
                    <Bot className="h-3.5 w-3.5 text-emerald-300" /> + Bot
                  </button>
                  <button
                    onClick={() => {
                      const needed = Math.max(1, 6 - state.seatOrder.length);
                      for (let i = 0; i < needed; i++) send({ type: 'add-bot' });
                      sfx.pop();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 py-2 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/30"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Fill to 6
                  </button>
                </div>
                <a
                  href={joinUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-amber-400/15 border border-amber-300/35 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/25"
                >
                  <ExternalLink className="h-3 w-3" /> Open Phone Tab
                </a>
              </div>
            </div>
          ) : (
            /* ACTIVE GAME: COMPACT GIFT TRACKER + 3-LINE RECENT FEED */
            <>
              <div className="glass-card rounded-3xl p-3.5 flex-1 min-h-0 flex flex-col">
                <div className="flex items-center justify-between mb-2 shrink-0">
                  <h3 className="font-display text-sm font-extrabold text-amber-200 flex items-center gap-1.5">
                    <Gift className="h-4 w-4 text-amber-300" /> Gift Tracker
                  </h3>
                  <span className="text-[10px] font-bold text-amber-100/60">
                    {state.seatOrder.length} Seats
                  </span>
                </div>

                <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-1">
                  {state.seatOrder.map((pid, idx) => {
                    const p = state.players[pid];
                    const g = state.gifts[p.giftId];
                    const isVip = state.vipPlayerId === pid;
                    return (
                      <div
                        key={pid}
                        className="flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 px-2.5 py-1.5"
                      >
                        <span className="text-[10px] font-extrabold text-amber-300/90 w-6 shrink-0">
                          P{p.playerNumber || idx + 1}
                        </span>
                        <PlayerAvatar avatar={p.avatar} size="xs" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-extrabold text-white truncate flex items-center gap-1">
                            <span>{p.name}</span>
                            {isVip && <Crown className="h-2.5 w-2.5 text-amber-300 shrink-0" />}
                            {p.padlockRoundsLeft > 0 && ' 🔒'}
                            {p.roundLocked && ' 🛡️'}
                          </div>
                          {g && (
                            <div className="text-[10px] text-amber-200/80 truncate">
                              #{g.labelNumber} "{g.clue}"
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-3 shrink-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300/85 mb-1.5">
                  Latest Activity
                </div>
                <div className="space-y-1 text-[11px] text-amber-100/85">
                  {state.eventLog.slice(0, 3).map((line, i) => (
                    <div key={i} className="truncate rounded-md bg-white/5 px-2 py-1">
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* 3. FIXED-HEIGHT LOWER-THIRD SANTA SPEECH BUBBLE + 2/3 CONTINUE PILL (0px Circle Shift!) */}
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
        activePeek={state.activePeek}
      />
    </div>
  );
}
