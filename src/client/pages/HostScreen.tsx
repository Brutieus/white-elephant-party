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
} from 'lucide-react';
import type { ClientMessage, RoomState, ServerMessage } from '../../shared/types';
import { RoomSocket } from '../lib/socket';
import { sfx } from '../lib/sound';
import { santaVoice } from '../lib/santa';
import { SeatingCircle } from '../components/SeatingCircle';
import { ChaosOverlay } from '../components/ChaosOverlay';
import { GameAnnouncementOverlay } from '../components/BonusCardModal';
import { WinnerRewardModal } from '../components/WinnerRewardModal';
import { ContinueGateBanner } from '../components/ContinueGateBanner';
import { PlayerAvatar } from '../components/PlayerAvatar';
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
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const socketRef = useRef<RoomSocket | null>(null);
  const prevPhaseRef = useRef<string>('');
  const prevCountdownRef = useRef<number>(-1);

  const joinUrl = `${window.location.origin}/?mode=join&room=${roomCode}`;

  useEffect(() => {
    QRCode.toDataURL(joinUrl, {
      width: 260,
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

  if (!state) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center">
        <div className="glass-card rounded-3xl px-8 py-6 text-center">
          <div className="text-4xl mb-2 animate-bounce">🎄</div>
          <div className="font-display text-xl font-bold">Connecting TV Display to Room {roomCode}...</div>
        </div>
      </div>
    );
  }

  const vipPlayer = state.vipPlayerId ? state.players[state.vipPlayerId] : null;

  return (
    <div className="min-h-[100dvh] flex flex-col px-4 lg:px-6 pt-7 pb-4 max-w-[1600px] mx-auto">
      {/* Top Festive Christmas Lights Bar */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-20 flex justify-around px-2 py-1 border-b border-emerald-900/60 bg-gradient-to-b from-emerald-950/85 to-transparent">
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
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-red-600 px-5 py-3 text-sm font-extrabold text-white shadow-xl"
          >
            {errorToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Display-Only TV Header: ONLY Restart Lobby, Restart Game, and Audio toggles */}
      <header className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            className="rounded-xl bg-white/5 border border-white/10 p-2 text-amber-100/80 hover:bg-white/10"
            title="Main Screen"
          >
            <Home className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-xl md:text-2xl font-extrabold text-amber-100">
                White Elephant Gift Exchange
              </h1>
              <span className="rounded-lg bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-sm font-extrabold tracking-widest text-amber-200">
                ROOM {state.roomCode}
              </span>
              <span
                className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'}`}
                title={connected ? 'Live' : 'Reconnecting'}
              />
            </div>
            <div className="text-xs text-amber-200/75 font-semibold">
              {state.phase === 'lobby'
                ? `TV Display Mode · ${state.totalRounds} Rounds · Controlled from Players’ Phones`
                : `Round ${state.currentRound} of ${state.totalRounds} · ${
                    state.roundType === 'shuffle'
                      ? 'The Shuffle'
                      : state.roundType === 'middle'
                        ? 'Steals & Secret Peeks'
                        : 'Sudden Death Finale'
                  } · Turn ${state.turnInRound}/${state.turnsPerRound}`}
            </div>
          </div>
        </div>

        {/* Only Restart Lobby, Restart Game, and TV Audio Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={toggleSanta}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              santaEnabled
                ? 'bg-red-600/30 border-red-400/50 text-red-100'
                : 'bg-white/5 border-white/15 text-white/50'
            }`}
          >
            {santaEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            Santa Voice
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
          <button
            onClick={() => send({ type: 'restart-lobby' })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 text-xs font-extrabold text-amber-100 hover:bg-white/15"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restart Lobby
          </button>
          {state.phase !== 'lobby' && (
            <button
              onClick={() => send({ type: 'restart-game' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/45 px-3.5 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Restart Game
            </button>
          )}
        </div>
      </header>

      {/* Live Santa Voice Announcer Banner with 3D Pixar Santa Portrait */}
      {state.santaSpeech && (
        <motion.div
          key={state.santaSpeech.id}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 flex items-center gap-4 rounded-2xl bg-gradient-to-r from-red-950/92 via-[#231015]/92 to-emerald-950/88 border-2 border-amber-300/45 px-4 py-3 shadow-[0_14px_30px_rgba(0,0,0,0.5)]"
        >
          <button
            onClick={() => santaVoice.speakNow(state.santaSpeech!.text, state.santaSpeech!.mood)}
            title="Replay Santa Announcement"
            className="shrink-0 rounded-full p-0.5 bg-gradient-to-b from-amber-200 to-amber-500 shadow-lg hover:scale-105 transition"
          >
            <img
              src="/art/santa-announcer.jpg"
              alt="Santa Claus Host"
              className="h-14 w-14 rounded-full object-cover"
            />
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
              Santa Claus · Live TV Announcer
            </div>
            <p className="text-sm md:text-base font-semibold text-amber-50 leading-snug">
              "{state.santaSpeech.text}"
            </p>
          </div>
        </motion.div>
      )}

      {/* Main Split Display Stage */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT / CENTER DISPLAY STAGE (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Live 2/3 Consensus + Auto-Countdown Banner (Display-Only!) */}
          {state.continueGate && <ContinueGateBanner state={state} role="host" />}

          {/* LOBBY PHASE (Display-Only Info Screen — Room Captain starts from their phone!) */}
          {state.phase === 'lobby' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
              {/* Join QR & Phone-Driven Setup Info */}
              <div className="xl:col-span-5 glass-card rounded-3xl p-6 space-y-5 text-center">
                <div className="inline-block wood-sign rounded-xl px-4 py-1 text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
                  Scan With Your Phone
                </div>

                {qrUrl && (
                  <img
                    src={qrUrl}
                    alt="Scan to join White Elephant Party"
                    className="mx-auto h-44 w-44 rounded-2xl border-4 border-amber-300/70 bg-white p-1.5 shadow-xl"
                  />
                )}

                <div>
                  <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                    Room Code
                  </div>
                  <div className="font-display text-5xl font-extrabold tracking-[0.22em] text-white mt-0.5">
                    {state.roomCode}
                  </div>
                  <div className="text-[11px] text-amber-100/65 break-all mt-1.5">{joinUrl}</div>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-left space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-amber-200/75 font-bold">Round Pacing</span>
                    <span className="font-extrabold text-amber-300">
                      {state.totalRounds} {state.totalRounds === 1 ? 'Round' : 'Rounds'} (
                      {state.totalRounds <= 3 ? 'Quick' : state.totalRounds <= 5 ? 'Standard' : 'Marathon'})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-amber-200/75 font-bold">Room Captain (Phone)</span>
                    <span className="font-extrabold text-emerald-300 inline-flex items-center gap-1">
                      <Crown className="h-3.5 w-3.5 text-amber-300" />
                      {vipPlayer ? `${vipPlayer.avatar} ${vipPlayer.name}` : 'Waiting for 1st player...'}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-100/70 pt-1 border-t border-white/10">
                    This TV screen is <strong>hands-free display only</strong> during gameplay. Players tap their left neighbor on their phones, and the Room Captain starts the party from their phone!
                  </p>
                </div>

                {/* Quick Testing Controls (Lobby Scan Screen Only) */}
                <div className="space-y-2 pt-1">
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        sfx.pop();
                        send({ type: 'add-bot' });
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/15"
                    >
                      <Bot className="h-4 w-4 text-emerald-300" /> + Add Bot
                    </button>
                    <button
                      onClick={() => {
                        const needed = Math.max(1, 6 - state.seatOrder.length);
                        for (let i = 0; i < needed; i++) send({ type: 'add-bot' });
                        sfx.pop();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30"
                    >
                      <Sparkles className="h-4 w-4" /> Fill to 6 Bots
                    </button>
                  </div>
                  <a
                    href={joinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400/15 border border-amber-300/35 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Open Phone Controller Tab
                  </a>
                </div>
              </div>

              {/* Live Physical Seating Circle */}
              <div className="xl:col-span-7 glass-card rounded-3xl p-4 flex flex-col items-center justify-center">
                <SeatingCircle state={state} />
              </div>
            </div>
          )}

          {/* ROUND INTRO */}
          {state.phase === 'round-intro' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-3xl p-10 text-center space-y-4"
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
            </motion.div>
          )}

          {/* BONUS CARD CELEBRATORY DEAL */}
          {state.phase === 'bonus-deal' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-3xl p-10 text-center space-y-4 border-2 border-amber-400/60 gold-glow"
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
            </motion.div>
          )}

          {/* TURN IDLE — LIVE CIRCLE (Auto-advances / 2/3 Phone Continue) */}
          {state.phase === 'turn-idle' && (
            <div className="glass-card rounded-3xl p-5 flex flex-col items-center">
              <SeatingCircle state={state} />
            </div>
          )}

          {/* CHAOS EVENT (Display-Only!) */}
          {state.phase === 'chaos' && (
            <div className="space-y-4">
              <ChaosOverlay state={state} role="host" />
              <div className="glass-card rounded-3xl p-3 flex justify-center">
                <SeatingCircle state={state} compact />
              </div>
            </div>
          )}

          {/* 1v1 CHALLENGE TARGET SELECTION (Display-Only!) */}
          {state.phase === 'challenge-select' && (
            <div className="glass-card rounded-3xl p-6 text-center space-y-4">
              <div className="text-5xl">⚔️</div>
              <h2 className="font-display text-3xl font-extrabold text-white">
                {state.players[state.activePlayerId || '']?.avatar}{' '}
                {state.players[state.activePlayerId || '']?.name} Is Picking a Rival!
              </h2>
              <p className="text-amber-100/80 text-sm">
                {state.players[state.activePlayerId || '']?.name} is selecting any unlocked opponent on their phone for a 1v1 Steal Mini-Game...
              </p>
              <SeatingCircle
                state={state}
                compact
                highlightIds={state.activePlayerId ? [state.activePlayerId] : []}
              />
            </div>
          )}

          {/* 7-SECOND GAME ANNOUNCEMENT */}
          {state.phase === 'game-announce' && (
            <GameAnnouncementOverlay state={state} role="host" />
          )}

          {/* LIVE MINI-GAME ARENA (Display-Only!) */}
          {state.phase === 'minigame' && <MiniGameHostView state={state} />}

          {/* WINNER REWARD (Display-Only!) */}
          {state.phase === 'reward' && <WinnerRewardModal state={state} role="host" />}

              {/* FINAL BIG GIFT REVEAL */}
          {state.phase === 'big-reveal' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-3xl p-8 text-center border-2 border-amber-400 gold-glow"
            >
              <img
                src="/art/gift-3d.jpg"
                alt="Big Gift Reveal"
                className="mx-auto mb-3 h-24 w-24 rounded-3xl object-cover border-2 border-amber-300 shadow-xl"
              />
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
                      <PlayerAvatar avatar={p.avatar} size="lg" />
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
            </motion.div>
          )}
        </div>

        {/* RIGHT SIDEBAR: LIVE GIFT OWNERSHIP TRACKER + ACTIVITY FEED (4 cols) */}
        <aside className="lg:col-span-4 space-y-4">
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
                Players &amp; their mystery gift clues appear here as they scan the QR code!
              </p>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {state.seatOrder.map((pid, idx) => {
                  const p = state.players[pid];
                  const g = state.gifts[p.giftId];
                  const isVip = state.vipPlayerId === pid;
                  return (
                    <div
                      key={pid}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-[10px] font-bold text-amber-300/70 w-4">{idx + 1}.</span>
                        <PlayerAvatar avatar={p.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate flex items-center gap-1">
                            <span>{p.name}</span>
                            {isVip && <Crown className="h-3 w-3 text-amber-300 shrink-0" />}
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
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="glass-card rounded-3xl p-4">
            <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-amber-300/90 mb-2">
              Party Feed
            </h3>
            <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1 text-xs text-amber-100/80">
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
