import { useEffect, useRef, useState } from 'react';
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
  Flame,
} from 'lucide-react';
import type {
  ClientMessage,
  MiniGameCategory,
  MiniGameId,
  RoomState,
  SaboteurEffect,
  ServerMessage,
} from '../../shared/types';
import { AVATARS, MINI_GAMES } from '../../shared/catalog';
import { RoomSocket } from '../lib/socket';
import { sfx } from '../lib/sound';
import { santaVoice } from '../lib/santa';
import { MiniGameController } from '../minigames/MiniGameController';
import { MiniGameHostView } from '../minigames/MiniGameHostView';
import { QuickDrawHostOverlay } from '../components/QuickDrawHostOverlay';
import { SeatingCircle } from '../components/SeatingCircle';
import { AVATAR_3D_LIST, PlayerAvatar } from '../components/PlayerAvatar';

interface ArcadePracticePageProps {
  roomCode: string;
  initialMode: 'solo' | 'friends';
  onExit: () => void;
}

const ALL_GAME_IDS = Object.keys(MINI_GAMES) as MiniGameId[];

export function ArcadePracticePage({ roomCode, initialMode, onExit }: ArcadePracticePageProps) {
  const [state, setState] = useState<RoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [filter, setFilter] = useState<'all' | MiniGameCategory>('all');
  const [saboteurTest, setSaboteurTest] = useState<SaboteurEffect | null>(null);
  const [lastGameId, setLastGameId] = useState<MiniGameId | null>(null);
  const [showInvite, setShowInvite] = useState(initialMode === 'friends');
  const [playerName, setPlayerName] = useState('You');
  const [playerAvatar, setPlayerAvatar] = useState(AVATARS[0]);
  const [entered, setEntered] = useState(initialMode === 'solo');

  const socketRef = useRef<RoomSocket | null>(null);
  const joinUrl = `${window.location.origin}/?mode=join&room=${roomCode}`;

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
        if (saved) {
          sock.send({ type: 'player-join', playerId: saved, name: playerName, avatar: playerAvatar, clue: 'Practice' });
        } else {
          sock.send({
            type: 'practice-init',
            name: playerName.trim() || 'Player 1',
            avatar: playerAvatar,
            botCount: initialMode === 'solo' ? 3 : 2,
          });
        }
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

  const send = (msg: ClientMessage) => socketRef.current?.send(msg);

  const launchGame = (gameId: MiniGameId) => {
    sfx.jingleChime();
    setLastGameId(gameId);
    send({ type: 'practice-launch', gameId, saboteurEffect: saboteurTest });
  };

  // Optional quick name picker when entering "Play with Friends"
  if (!entered) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <button
            onClick={onExit}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-amber-200/80 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Main Menu
          </button>
          <div className="glass-card rounded-3xl p-6 space-y-5">
            <div className="text-center">
              <div className="text-4xl mb-1">🎮</div>
              <h1 className="font-display text-3xl font-extrabold text-amber-100">
                Mini-Game Arcade Room
              </h1>
              <p className="text-xs text-amber-100/75 mt-1">
                Play all 19 holiday mini-games with friends or bots — no waiting for party turns!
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
                  className="w-full rounded-xl border border-amber-300/35 bg-[#071512] px-4 py-3 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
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
                        className="h-11 w-11 rounded-full object-cover border border-amber-200/60"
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
              className="w-full rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 py-4 text-base font-extrabold text-amber-950 shadow-xl"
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
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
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

  return (
    <div className="min-h-[100dvh] max-w-[1440px] mx-auto px-4 py-4 space-y-5">
      {/* Top Arcade Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            className="rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" /> Home
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl md:text-2xl font-extrabold text-amber-100 flex items-center gap-2">
                <Gamepad2 className="h-5 w-5 text-amber-300" /> Mini-Game Arcade &amp; Practice
              </h1>
              <span className="rounded-lg bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-xs font-extrabold tracking-widest text-amber-200">
                ROOM {state.roomCode}
              </span>
              <span className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-500'}`} />
            </div>
            <p className="text-xs text-amber-100/70">
              Practice solo against bots or invite friends to join Room {state.roomCode} on their phones!
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowInvite((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30"
          >
            <Users className="h-3.5 w-3.5" /> {showInvite ? 'Hide Invite QR' : 'Invite Friends (QR)'}
          </button>
          <a
            href={joinUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-white/10"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Open 2nd Player Tab
          </a>
          {inGame && (
            <button
              onClick={() => send({ type: 'practice-return-lobby' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-amber-950"
            >
              🎮 All 19 Games
            </button>
          )}
        </div>
      </header>

      {/* Collapsible Invite Friends QR & Roster Strip */}
      {showInvite && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-3xl p-4 flex flex-col md:flex-row items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4">
            {qrUrl && (
              <img
                src={qrUrl}
                alt="Arcade room QR code"
                className="h-24 w-24 rounded-2xl border-2 border-amber-300/60 bg-white p-1 shrink-0"
              />
            )}
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-300">
                Play Mini-Games With Friends!
              </div>
              <div className="font-display text-2xl font-extrabold text-white">
                Room Code: <span className="text-amber-300 tracking-widest">{state.roomCode}</span>
              </div>
              <p className="text-xs text-amber-100/75 mt-0.5">
                Friends scan this QR code (or tap <strong>Join on Your Phone</strong> on the home screen &amp; enter{' '}
                <strong>{state.roomCode}</strong>) — they’ll play every mini-game you launch live!
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {state.seatOrder.map((pid) => {
              const p = state.players[pid];
              return (
                <div
                  key={pid}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 border border-white/15 px-3 py-1.5 text-xs font-bold"
                >
                  <PlayerAvatar avatar={p.avatar} size="xs" />
                  <span>
                    {p.name}
                    {pid === myPlayerId ? ' (You)' : p.isBot ? ' 🤖' : ''}
                  </span>
                  {p.isBot && (
                    <button
                      onClick={() => send({ type: 'remove-player', playerId: pid })}
                      className="text-rose-300/70 hover:text-rose-200 ml-1"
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
              className="inline-flex items-center gap-1 rounded-xl bg-amber-400/20 border border-amber-300/40 px-3 py-1.5 text-xs font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Bot className="h-3.5 w-3.5" /> + Add Bot
            </button>
          </div>
        </motion.div>
      )}

      {/* ACTIVE MINI-GAME SPLIT ARENA (Playable Controller + Live Host TV View Side-by-Side!) */}
      {inGame ? (
        <div className="space-y-4">
          {(isResults || defuseDone) && (
            <div className="glass-card rounded-2xl p-4 border-2 border-amber-400/60 flex flex-wrap items-center justify-between gap-3">
              <div className="font-display text-xl font-extrabold text-amber-200 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-300" />
                {state.miniGame?.winnerId
                  ? `🏆 ${state.players[state.miniGame.winnerId]?.avatar} ${state.players[state.miniGame.winnerId]?.name} Won!`
                  : 'Round Complete!'}
              </div>
              <div className="flex items-center gap-2.5">
                {lastGameId && (
                  <button
                    onClick={() => launchGame(lastGameId)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 px-5 py-2.5 text-sm font-extrabold text-emerald-950 shadow-lg"
                  >
                    <RotateCcw className="h-4 w-4" /> Play Again
                  </button>
                )}
                <button
                  onClick={() => send({ type: 'practice-return-lobby' })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-amber-950 shadow-lg"
                >
                  <Gamepad2 className="h-4 w-4" /> Pick Another Game
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Your Playable Controller */}
            <div className="lg:col-span-5">
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-300 mb-2">
                📱 Your Controller
              </div>
              <MiniGameController state={state} myPlayerId={myPlayerId} send={send} embedded />
            </div>

            {/* Live Host Arena / Leaderboard / Voting Gallery / Simon Prompt */}
            <div className="lg:col-span-7">
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300 mb-2">
                📺 Live Host TV Preview
              </div>
              {state.miniGame?.gameId === 'quick-draw' ? (
                <div className="relative h-[640px] rounded-3xl glass-card flex items-center justify-center overflow-hidden p-4">
                  <SeatingCircle state={state} compact highlightIds={state.miniGame.participantIds} />
                  <QuickDrawHostOverlay state={state} />
                </div>
              ) : (
                <MiniGameHostView
                  state={state}
                  onForceEnd={() => send({ type: 'mg-force-end' })}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        /* 19 MINI-GAME SELECTOR GALLERY */
        <div className="space-y-4">
          {/* Controls bar: Category Filter + Roster Quick Add + Saboteur Test Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: 'All 19 Games' },
                { id: 'arcade', label: '⚡ Arcade & Reflex (10)' },
                { id: 'social', label: '🎭 Social & Crowd (5)' },
                { id: 'brawl', label: '🏆 Group Brawls (4)' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id as 'all' | MiniGameCategory)}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold border transition ${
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
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 border border-white/15 px-3 py-1.5 text-xs">
                <Flame className="h-3.5 w-3.5 text-rose-400" />
                <span className="text-amber-100/80 font-bold">Test Saboteur:</span>
                {([null, 'shrink', 'invert', 'wobble'] as Array<SaboteurEffect | null>).map((eff) => (
                  <button
                    key={eff || 'off'}
                    onClick={() => setSaboteurTest(eff)}
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                      saboteurTest === eff
                        ? 'bg-rose-500 text-white'
                        : 'text-amber-200/70 hover:bg-white/10'
                    }`}
                  >
                    {eff || 'Off'}
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  sfx.pop();
                  send({ type: 'add-bot' });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/15"
              >
                <Bot className="h-3.5 w-3.5 text-emerald-300" /> Players: {state.seatOrder.length} (+Bot)
              </button>
            </div>
          </div>

          {/* Mini-Game Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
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
                  whileHover={{ y: -3 }}
                  className="glass-card rounded-3xl p-5 flex flex-col justify-between gap-4 border-white/15 hover:border-amber-300/50 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-4xl">{m.emoji}</span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${badgeColor}`}>
                        {m.category === 'arcade' ? '1v1 Arcade' : m.category === 'social' ? 'Social Vote' : '3–4 Brawl'}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-extrabold text-white">{m.name}</h3>
                    <p className="text-xs text-amber-100/75 mt-1 leading-relaxed">{m.tagline}</p>
                  </div>

                  <button
                    onClick={() => launchGame(gid)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 py-2.5 text-sm font-extrabold text-amber-950 shadow hover:brightness-105 active:scale-95 transition"
                  >
                    <Play className="h-4 w-4 fill-current" /> Play Now ({m.durationSec}s)
                  </button>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
