import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import {
  Volume2,
  VolumeX,
  Bot,
  Play,
  Lock,
  Unlock,
  ExternalLink,
  RotateCcw,
  Sparkles,
  Gift,
  ChevronDown,
  ChevronUp,
  Trash2,
  Mic,
  MicOff,
  Home,
} from 'lucide-react';
import type { ClientMessage, RoomState, ServerMessage } from '../../shared/types';
import { BRAWL_GAME_IDS, CHAOS_META, HEAD_TO_HEAD_IDS, MINI_GAMES } from '../../shared/catalog';
import { isPlayerLocked } from '../../shared/logic';
import { RoomSocket } from '../lib/socket';
import { sfx } from '../lib/sound';
import { santaVoice } from '../lib/santa';
import { SeatingCircle } from '../components/SeatingCircle';
import { ChaosOverlay } from '../components/ChaosOverlay';
import { GameAnnouncementOverlay } from '../components/BonusCardModal';
import { WinnerRewardModal } from '../components/WinnerRewardModal';
import { MiniGameHostView } from '../minigames/MiniGameHostView';

interface HostScreenProps {
  roomCode: string;
  onExit: () => void;
}

export function HostScreen({ roomCode, onExit }: HostScreenProps) {
  const [state, setState] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [santaEnabled, setSantaEnabled] = useState(true);
  const [showDirectorDrawer, setShowDirectorDrawer] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const socketRef = useRef<RoomSocket | null>(null);
  const prevPhaseRef = useRef<string>('');
  const prevCountdownRef = useRef<number>(-1);

  const joinUrl = `${window.location.origin}/?mode=join&room=${roomCode}`;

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

  // Santa Voice Announcer + Web Audio SFX sync
  useEffect(() => {
    if (!state) return;
    if (state.santaSpeech && santaEnabled) {
      santaVoice.speak(state.santaSpeech.id, state.santaSpeech.text, state.santaSpeech.mood);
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
    else santaVoice.speakNow('Ho ho ho! Santa is back on the microphone!', 'jolly');
  };

  const fillBotsToSix = () => {
    if (!state) return;
    const needed = Math.max(1, 6 - state.seatOrder.length);
    for (let i = 0; i < needed; i++) {
      send({ type: 'add-bot' });
    }
    sfx.pop();
  };

  if (!state) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center">
        <div className="glass-card rounded-3xl px-8 py-6 text-center">
          <div className="text-4xl mb-2 animate-bounce">🎄</div>
          <div className="font-display text-xl font-bold">Connecting Host TV to Room {roomCode}...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-4 lg:px-6 py-4 max-w-[1600px] mx-auto">
      {/* Error Toast */}
      <AnimatePresence>
        {errorToast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-red-600 px-5 py-3 text-sm font-extrabold text-white shadow-xl"
          >
            {errorToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Host Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            className="rounded-xl bg-white/5 border border-white/10 p-2 text-amber-100/80 hover:bg-white/10"
            title="Home"
          >
            <Home className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl md:text-2xl font-extrabold text-amber-100">
                White Elephant Party
              </h1>
              <span className="rounded-lg bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-sm font-extrabold tracking-widest text-amber-200">
                ROOM {state.roomCode}
              </span>
              <span
                className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'}`}
                title={connected ? 'Live' : 'Reconnecting'}
              />
            </div>
            {state.phase !== 'lobby' && (
              <div className="text-xs text-amber-200/75 font-semibold">
                Round {state.currentRound} of {state.totalRounds} ·{' '}
                {state.roundType === 'shuffle'
                  ? 'The Shuffle'
                  : state.roundType === 'middle'
                    ? 'Steals & Secret Peeks'
                    : 'Sudden Death Finale'}{' '}
                · Turn {state.turnInRound}/{state.turnsPerRound}
              </div>
            )}
          </div>
        </div>

        {/* Audio, Santa Voice, Open Controller Tab & Restart */}
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={joinUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Open Phone Tab
          </a>
          <button
            onClick={toggleSanta}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              santaEnabled
                ? 'bg-red-600/30 border-red-400/50 text-red-100'
                : 'bg-white/5 border-white/15 text-white/50'
            }`}
          >
            {santaEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            Santa Voice {santaEnabled ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={toggleSfx}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              sfxEnabled
                ? 'bg-amber-400/20 border-amber-300/40 text-amber-100'
                : 'bg-white/5 border-white/15 text-white/50'
            }`}
          >
            {sfxEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            SFX
          </button>
          {state.phase !== 'lobby' && (
            <button
              onClick={() => send({ type: 'restart-game' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" /> New Party
            </button>
          )}
        </div>
      </header>

      {/* Live Santa Voice Announcer Banner */}
      {state.santaSpeech && (
        <motion.div
          key={state.santaSpeech.id}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 flex items-center gap-3.5 rounded-2xl bg-gradient-to-r from-red-950/90 via-[#1f1010]/90 to-emerald-950/80 border border-amber-400/35 px-4 py-3 shadow-lg"
        >
          <button
            onClick={() => santaVoice.speakNow(state.santaSpeech!.text, state.santaSpeech!.mood)}
            title="Replay Santa Announcement"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600/40 border border-amber-300/60 text-2xl shadow hover:scale-105 transition"
          >
            🎅
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
              Santa Claus · Live Host Announcer
            </div>
            <p className="text-sm md:text-base font-semibold text-amber-50 leading-snug">
              "{state.santaSpeech.text}"
            </p>
          </div>
        </motion.div>
      )}

      {/* Main Split Stage */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT / CENTER STAGE (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          {/* LOBBY PHASE */}
          {state.phase === 'lobby' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
              {/* Join QR & Setup Panel */}
              <div className="xl:col-span-5 glass-card rounded-3xl p-5 space-y-5">
                <div className="flex items-center gap-4">
                  {qrUrl && (
                    <img
                      src={qrUrl}
                      alt="Scan to join White Elephant Party"
                      className="h-28 w-28 rounded-2xl border-2 border-amber-300/60 bg-white p-1 shrink-0"
                    />
                  )}
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
                      Scan or Enter Code
                    </div>
                    <div className="font-display text-4xl font-extrabold tracking-widest text-white">
                      {state.roomCode}
                    </div>
                    <div className="text-[11px] text-amber-100/70 break-all mt-1">{joinUrl}</div>
                  </div>
                </div>

                {/* Round Pacing Selector */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                      Round Pacing
                    </span>
                    <span className="text-sm font-extrabold text-amber-300">
                      {state.totalRounds} {state.totalRounds === 1 ? 'Round' : 'Rounds'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mb-2.5">
                    {[
                      { label: 'Quick (3)', rounds: 3 },
                      { label: 'Standard (5)', rounds: 5 },
                      { label: 'Marathon (7)', rounds: 7 },
                    ].map((preset) => (
                      <button
                        key={preset.rounds}
                        onClick={() => send({ type: 'set-total-rounds', totalRounds: preset.rounds })}
                        className={`rounded-xl py-2 text-xs font-extrabold border transition ${
                          state.totalRounds === preset.rounds
                            ? 'bg-amber-400 text-amber-950 border-amber-300'
                            : 'bg-white/5 text-amber-100 border-white/15 hover:bg-white/10'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={state.totalRounds}
                    onChange={(e) => send({ type: 'set-total-rounds', totalRounds: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                  <div className="text-[11px] text-amber-100/70 mt-1">
                    {state.totalRounds <= 3
                      ? 'Quick: R1 Group Swaps → R2 Single Middle Round (all peek + mini-games) → R3 Finale'
                      : state.totalRounds <= 5
                        ? 'Standard: R1–2 Shuffle → R3–4 Split Peeks & Mini-Games → R5 Sudden Death'
                        : 'Marathon: Expanded middle waves, cycled secret peeks, heavy duels & mass swaps!'}
                  </div>
                </div>

                {/* Seating Lock & Demo Bot Controls */}
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => send({ type: 'add-bot' })}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/15"
                  >
                    <Bot className="h-4 w-4 text-emerald-300" /> + Add Bot
                  </button>
                  <button
                    onClick={fillBotsToSix}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30"
                  >
                    <Sparkles className="h-4 w-4" /> Fill to 6 Bots
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => send({ type: 'lock-seating', locked: !state.seatingLocked })}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-3 text-xs font-extrabold ${
                      state.seatingLocked
                        ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                        : 'bg-white/5 border-white/15 text-amber-100'
                    }`}
                  >
                    {state.seatingLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                    {state.seatingLocked ? 'Seats Locked' : 'Lock Seats'}
                  </button>
                  <button
                    disabled={state.seatOrder.length < 2}
                    onClick={() => {
                      sfx.jingleChime();
                      send({ type: 'start-game' });
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-5 py-3.5 text-base font-extrabold text-[#1a1103] shadow-xl hover:brightness-105 disabled:opacity-40"
                  >
                    <Play className="h-5 w-5 fill-current" /> Start Party ({state.seatOrder.length})
                  </button>
                </div>
              </div>

              {/* Live Physical Seating Circle */}
              <div className="xl:col-span-7 glass-card rounded-3xl p-4 flex flex-col items-center justify-center">
                <SeatingCircle
                  state={state}
                  interactiveReorder={!state.seatingLocked}
                  onReorder={(order) => send({ type: 'reorder-seats', seatOrder: order })}
                />
              </div>
            </div>
          )}

          {/* ROUND INTRO */}
          {state.phase === 'round-intro' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-3xl p-10 text-center space-y-5"
            >
              <div className="text-6xl">
                {state.roundType === 'shuffle' ? '🔄' : state.roundType === 'middle' ? '⚔️' : '🔥'}
              </div>
              <div className="text-xs font-extrabold uppercase tracking-[0.25em] text-amber-300">
                Round {state.currentRound} of {state.totalRounds}
              </div>
              <h2 className="font-display text-4xl md:text-5xl font-extrabold text-white">
                {state.roundType === 'shuffle'
                  ? 'The Shuffle'
                  : state.roundType === 'middle'
                    ? 'The Steals & Secret Peeks'
                    : 'Sudden Death Finale'}
              </h2>
              <p className="text-amber-100/80 max-w-xl mx-auto">
                {state.roundType === 'shuffle'
                  ? 'Group passes, Cross-Fire swaps, Demographic Pivots, Padlocks, and Hot Potato Bombs! Gifts stay wrapped!'
                  : state.roundType === 'middle'
                    ? '1v1 Steal Duels & 3–4 Player Group Brawls are LIVE! Watch your phones privately for Secret Gift Peek pings!'
                    : 'Final round before the Big Gift Reveal! Every steal, padlock, and power-up counts!'}
              </p>
              <button
                onClick={() => send({ type: 'continue-phase' })}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 px-8 py-4 text-lg font-extrabold text-amber-950 shadow-xl hover:brightness-105"
              >
                Let’s Roll! →
              </button>
            </motion.div>
          )}

          {/* BONUS CARD CELEBRATORY DEAL */}
          {state.phase === 'bonus-deal' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-3xl p-10 text-center space-y-5 border-2 border-amber-400/60 gold-glow"
            >
              <div className="text-6xl animate-bounce">🃏✨</div>
              <div className="text-xs font-extrabold uppercase tracking-[0.25em] text-amber-300">
                Strategic Power-Ups Unlocked!
              </div>
              <h2 className="font-display text-4xl md:text-5xl font-extrabold text-white">
                Bonus Cards Dealt!
              </h2>
              <p className="text-amber-100/85 max-w-xl mx-auto text-base">
                Check your phones! Every player has been secretly dealt <strong>one single-use Bonus Card</strong> for the entire game — Add Player, Re-Roll, Pick the Game, The Saboteur, Group Avoid, or The Peeker!
              </p>
              <button
                onClick={() => send({ type: 'continue-phase' })}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-8 py-4 text-lg font-extrabold text-emerald-950 shadow-xl"
              >
                Begin Game Round →
              </button>
            </motion.div>
          )}

          {/* TURN IDLE — SHOW LIVE CIRCLE + NEXT PING BUTTON */}
          {state.phase === 'turn-idle' && (
            <div className="glass-card rounded-3xl p-5 flex flex-col items-center">
              <SeatingCircle state={state} />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => {
                    sfx.jingleChime();
                    send({ type: 'next-turn' });
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-8 py-4 text-lg font-extrabold text-amber-950 shadow-[0_0_25px_rgba(251,191,36,0.45)] hover:brightness-105 active:scale-95 transition"
                >
                  <Sparkles className="h-5 w-5" /> Trigger Next Turn Ping!
                </button>
              </div>
            </div>
          )}

          {/* CHAOS EVENT */}
          {state.phase === 'chaos' && (
            <div className="space-y-4">
              <ChaosOverlay
                state={state}
                role="host"
                onAckApply={() => send({ type: 'chaos-ack-apply' })}
              />
              <div className="glass-card rounded-3xl p-3 flex justify-center">
                <SeatingCircle state={state} compact />
              </div>
            </div>
          )}

          {/* 1v1 CHALLENGE TARGET SELECTION */}
          {state.phase === 'challenge-select' && (
            <div className="glass-card rounded-3xl p-6 text-center space-y-4">
              <div className="text-5xl">⚔️</div>
              <h2 className="font-display text-3xl font-extrabold text-white">
                {state.players[state.activePlayerId || '']?.avatar}{' '}
                {state.players[state.activePlayerId || '']?.name} Is Picking a Rival!
              </h2>
              <p className="text-amber-100/80 text-sm">
                {state.players[state.activePlayerId || '']?.name} can pick an opponent on their phone — or tap any unlocked player below on the Host Screen!
              </p>
              <SeatingCircle
                state={state}
                compact
                highlightIds={state.activePlayerId ? [state.activePlayerId] : []}
                onSeatClick={(pid) => {
                  if (pid === state.activePlayerId) return;
                  if (isPlayerLocked(state.players[pid])) return;
                  sfx.pop();
                  send({ type: 'select-challenge-target', targetId: pid });
                }}
              />
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {state.seatOrder
                  .filter((id) => id !== state.activePlayerId)
                  .map((pid) => {
                    const p = state.players[pid];
                    const locked = isPlayerLocked(p);
                    return (
                      <button
                        key={pid}
                        disabled={locked}
                        onClick={() => {
                          sfx.pop();
                          send({ type: 'select-challenge-target', targetId: pid });
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                          locked
                            ? 'border-white/10 bg-white/5 text-white/40 cursor-not-allowed'
                            : 'border-amber-300/50 bg-amber-400/20 hover:bg-amber-400/35 text-white'
                        }`}
                      >
                        <span>{p.avatar}</span>
                        <span>{p.name}</span>
                        {locked && <span>🔒</span>}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* 7-SECOND GAME ANNOUNCEMENT */}
          {state.phase === 'game-announce' && (
            <GameAnnouncementOverlay state={state} role="host" />
          )}

          {/* LIVE MINI-GAME ARENA */}
          {state.phase === 'minigame' && (
            <MiniGameHostView
              state={state}
              onForceEnd={() => send({ type: 'mg-force-end' })}
            />
          )}

          {/* WINNER REWARD */}
          {state.phase === 'reward' && (
            <WinnerRewardModal
              state={state}
              role="host"
              onContinue={() => send({ type: 'continue-phase' })}
            />
          )}

          {/* FINAL BIG GIFT REVEAL */}
          {state.phase === 'big-reveal' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-3xl p-8 text-center border-2 border-amber-400 gold-glow"
            >
              <div className="text-6xl mb-2">🎉🎁🎄</div>
              <h2 className="font-display text-4xl md:text-5xl font-extrabold text-amber-200">
                The Big Gift Reveal!
              </h2>
              <p className="text-amber-100/85 mt-2 mb-6">
                All gifts stay wrapped until now — tear off the paper and see what everyone ended up with!
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-left">
                {state.seatOrder.map((pid) => {
                  const p = state.players[pid];
                  const g = state.gifts[p.giftId];
                  return (
                    <div
                      key={pid}
                      className="rounded-2xl bg-[#071512]/90 border border-amber-300/35 p-4 flex items-center gap-3.5"
                    >
                      <div className="text-3xl">{p.avatar}</div>
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-white">{p.name}</div>
                        {g && (
                          <>
                            <div className="text-xs text-emerald-300 font-bold">
                              Gift #{g.labelNumber} · "{g.clue}"
                            </div>
                            <div className="text-sm font-extrabold text-amber-200 mt-0.5">
                              {g.secretContents || 'Unwrap IRL!'}
                            </div>
                            <div className="text-[11px] text-amber-100/60">
                              Originally brought by {g.originalOwnerName}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={() => send({ type: 'restart-game' })}
                className="mt-7 inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-8 py-4 text-lg font-extrabold text-amber-950 shadow-xl"
              >
                <RotateCcw className="h-5 w-5" /> Play Another Party
              </button>
            </motion.div>
          )}
        </div>

        {/* RIGHT SIDEBAR: GIFT OWNERSHIP TRACKER + ACTIVITY FEED + DIRECTOR DRAWER (4 cols) */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Live Gift Ownership Tracker */}
          <div className="glass-card rounded-3xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-lg font-extrabold text-amber-200 flex items-center gap-2">
                <Gift className="h-4 w-4 text-amber-300" /> Live Gift Tracker
              </h3>
              <span className="text-[11px] font-bold text-amber-100/60">
                {state.seatOrder.length} Seats
              </span>
            </div>

            {state.seatOrder.length === 0 ? (
              <p className="text-xs text-amber-100/60 py-4 text-center">
                Players &amp; their mystery gift clues will appear here as they join.
              </p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {state.seatOrder.map((pid, idx) => {
                  const p = state.players[pid];
                  const g = state.gifts[p.giftId];
                  return (
                    <div
                      key={pid}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-bold text-amber-300/70 w-4">{idx + 1}.</span>
                        <span className="text-xl">{p.avatar}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">
                            {p.name}
                            {p.padlockRoundsLeft > 0 && ' 🔒'}
                            {p.roundLocked && ' 🛡️'}
                          </div>
                          {g && (
                            <div className="text-[11px] text-amber-200/80 truncate">
                              #{g.labelNumber} "{g.clue}"
                            </div>
                          )}
                        </div>
                      </div>
                      {state.phase === 'lobby' && (
                        <button
                          onClick={() => send({ type: 'remove-player', playerId: pid })}
                          className="rounded-lg p-1 text-rose-300/70 hover:bg-rose-500/20 hover:text-rose-200"
                          title="Remove player"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Host Party Director / Demo Quick-Launch Drawer */}
          {state.phase !== 'lobby' && state.phase !== 'big-reveal' && (
            <div className="glass-card rounded-3xl p-4">
              <button
                onClick={() => setShowDirectorDrawer((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-amber-300"
              >
                <span>🎬 Host Director / Test Any Game</span>
                {showDirectorDrawer ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showDirectorDrawer && (
                <div className="mt-3 space-y-3 text-xs">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-rose-300 mb-1.5">Chaos Events (5)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(CHAOS_META) as Array<keyof typeof CHAOS_META>).map((cid) => (
                        <button
                          key={cid}
                          onClick={() => send({ type: 'host-trigger-specific', kind: 'chaos', id: cid })}
                          className="rounded-lg bg-rose-500/20 border border-rose-400/35 px-2 py-1 font-bold text-rose-100 hover:bg-rose-500/35"
                        >
                          {CHAOS_META[cid].emoji} {CHAOS_META[cid].name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-emerald-300 mb-1.5">1v1 Mini-Games (15)</div>
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                      {HEAD_TO_HEAD_IDS.map((gid) => (
                        <button
                          key={gid}
                          onClick={() => send({ type: 'host-trigger-specific', kind: '1v1', id: gid })}
                          className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-2 py-1 font-bold text-emerald-100 hover:bg-emerald-500/30"
                        >
                          {MINI_GAMES[gid].emoji} {MINI_GAMES[gid].name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-amber-300 mb-1.5">Group Brawls (4)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {BRAWL_GAME_IDS.map((gid) => (
                        <button
                          key={gid}
                          onClick={() => send({ type: 'host-trigger-specific', kind: 'brawl', id: gid })}
                          className="rounded-lg bg-amber-500/20 border border-amber-400/35 px-2 py-1 font-bold text-amber-100 hover:bg-amber-500/35"
                        >
                          {MINI_GAMES[gid].emoji} {MINI_GAMES[gid].name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Live Event Log */}
          <div className="glass-card rounded-3xl p-4">
            <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-amber-300/90 mb-2">
              Party Feed
            </h3>
            <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1 text-xs text-amber-100/80">
              {state.eventLog.map((line, i) => (
                <div key={i} className="rounded-lg bg-white/5 px-2.5 py-1.5">
                  {line}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
