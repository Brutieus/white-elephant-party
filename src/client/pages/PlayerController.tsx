import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Eye,
  Gift,
  Lock,
  Unlock,
  Shield,
  Sun,
  Swords,
  AlertTriangle,
  Check,
  X,
  ArrowLeft,
  Crown,
  Bot,
  Play,
  Pause,
  Sparkles,
} from 'lucide-react';
import type { ClientMessage, PeekReveal, RoomState, ServerMessage } from '../../shared/types';
import { AVATARS, BONUS_CARDS } from '../../shared/catalog';
import { getNeighbors, isPlayerLocked } from '../../shared/logic';
import { RoomSocket } from '../lib/socket';
import { useWakeLock } from '../lib/wakeLock';
import { sfx } from '../lib/sound';
import { ChaosOverlay } from '../components/ChaosOverlay';
import { GameAnnouncementOverlay } from '../components/BonusCardModal';
import { PeekModal } from '../components/PeekModal';
import { WinnerRewardModal } from '../components/WinnerRewardModal';
import { ContinueGateBanner } from '../components/ContinueGateBanner';
import { AVATAR_3D_LIST, PlayerAvatar } from '../components/PlayerAvatar';
import { SeatingCircle } from '../components/SeatingCircle';
import { MiniGameController } from '../minigames/MiniGameController';

interface PlayerControllerProps {
  initialRoomCode: string;
  onExit: () => void;
}

export function PlayerController({ initialRoomCode, onExit }: PlayerControllerProps) {
  const urlIsArcade =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('arcade') === '1';
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [joinedRoom, setJoinedRoom] = useState(initialRoomCode.length >= 4 ? initialRoomCode : '');
  const [state, setState] = useState<RoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isArcadeSession =
    urlIsArcade ||
    Boolean(state?.practiceMode) ||
    Boolean(joinedRoom && sessionStorage.getItem(`wep_arcade_flag_${joinedRoom}`) === '1');

  // Join form
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [clue, setClue] = useState('');
  const [secretContents, setSecretContents] = useState('');

  // Private peek modal
  const [peekMode, setPeekMode] = useState<'wave' | 'peeker-card' | null>(null);
  const [peekReveal, setPeekReveal] = useState<PeekReveal | null>(null);

  // Outside-game bonus card confirmation
  const [confirmOutsideCard, setConfirmOutsideCard] = useState(false);

  const socketRef = useRef<RoomSocket | null>(null);
  const pendingJoinRef = useRef<ClientMessage | null>(null);
  const prevActivePeekWasMeRef = useRef(false);
  const wakeLocked = useWakeLock(Boolean(myPlayerId));

  // Auto-dismiss local Sneak Peek screen when the 10-second server timer ends!
  useEffect(() => {
    const isMePeeking = Boolean(myPlayerId && state?.activePeek?.playerId === myPlayerId);
    if (prevActivePeekWasMeRef.current && !isMePeeking) {
      setPeekMode(null);
      setPeekReveal(null);
    }
    prevActivePeekWasMeRef.current = isMePeeking;
  }, [myPlayerId, state?.activePeek?.playerId]);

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
          setPeekMode(null);
          setPeekReveal(msg.reveal);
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

  const handleJoinRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase();
    if (cleaned.length < 4 || !name.trim()) return;
    sfx.pop();
    sessionStorage.setItem(`wep_name_${cleaned}`, name.trim());
    sessionStorage.setItem(`wep_avatar_${cleaned}`, avatar);
    if (isArcadeSession) {
      sessionStorage.setItem(`wep_arcade_flag_${cleaned}`, '1');
    }
    const joinPayload: ClientMessage = {
      type: 'player-join',
      name: name.trim(),
      avatar,
      clue: isArcadeSession ? 'Arcade' : clue.trim() || 'Mystery Box',
      secretContents: isArcadeSession ? undefined : secretContents.trim() || undefined,
      practiceMode: isArcadeSession || undefined,
    };
    if (!joinedRoom || joinedRoom !== cleaned) {
      pendingJoinRef.current = joinPayload;
      setJoinedRoom(cleaned);
    } else {
      send(joinPayload);
    }
  };

  // NOT YET JOINED FORM
  if (!myPlayerId || !state || !state.players[myPlayerId]) {
    return (
      <div className="min-h-[100dvh] flex flex-col justify-center px-4 py-6 max-w-md mx-auto">
        <button
          onClick={onExit}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-amber-200/80 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>

        <div className="glass-card rounded-3xl p-6">
          <div className="text-center mb-5">
            <img
              src="/art/mascot-elephant.jpg"
              alt="White Elephant Party"
              className="mx-auto mb-2 h-20 w-20 rounded-2xl object-cover border-2 border-amber-300/80 shadow-lg"
            />
            <h1 className="font-display text-3xl font-extrabold text-amber-100">
              {isArcadeSession ? 'Join Mini-Game Arcade' : 'Join Party'}
            </h1>
            <p className="text-xs text-amber-100/70 mt-1">
              {isArcadeSession
                ? 'Pick your 3D character & play live Arcade mini-games from your phone!'
                : 'Pick your 3D character & control the party from your phone'}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 rounded-xl bg-rose-500/25 border border-rose-400 px-3 py-2 text-xs font-bold text-rose-100">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleJoinRoomSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-200 mb-1">
                4-Digit Room Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="4829"
                className="w-full rounded-xl border border-amber-300/35 bg-[#071512] px-4 py-3 text-center text-xl font-extrabold tracking-[0.3em] text-amber-200 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-200 mb-1">
                Your Name
              </label>
              <input
                type="text"
                maxLength={18}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Buddy"
                className="w-full rounded-xl border border-white/15 bg-[#071512] px-4 py-3 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-200 mb-2">
                Choose Your 3D Character
              </label>
              <div className="grid grid-cols-5 gap-2">
                {AVATAR_3D_LIST.map((av) => (
                  <button
                    type="button"
                    key={av.id}
                    onClick={() => setAvatar(av.id)}
                    className={`flex flex-col items-center gap-1 rounded-2xl p-1.5 transition ${
                      avatar === av.id
                        ? 'bg-amber-400/30 ring-2 ring-amber-300 scale-105'
                        : 'bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <img
                      src={av.src}
                      alt={av.label}
                      className="h-12 w-12 rounded-full object-cover border border-amber-200/60 shadow"
                    />
                    <span className="text-[9px] font-bold text-amber-100 truncate max-w-full">
                      {av.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {!isArcadeSession && (
              <>
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-200 mb-1">
                    2-Word Mystery Gift Clue (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={clue}
                    onChange={(e) => setClue(e.target.value)}
                    placeholder='e.g. "Heavy & Rattles"'
                    className="w-full rounded-xl border border-white/15 bg-[#071512] px-4 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-200/80 mb-1">
                    Secret Gift Contents (Optional — only shown on Secret Peeks &amp; Big Reveal)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={secretContents}
                    onChange={(e) => setSecretContents(e.target.value)}
                    placeholder="e.g. Heated Blanket or Lego Set"
                    className="w-full rounded-xl border border-white/15 bg-[#071512] px-4 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              className="w-full rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 py-4 text-base font-extrabold text-amber-950 shadow-xl active:scale-95 transition"
            >
              {isArcadeSession ? '🎮 Enter Arcade Room' : '🎄 Enter Circle'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // JOINED PLAYER CONTROLLER
  const me = state.players[myPlayerId];
  const myGift = state.gifts[me.giftId];
  const { leftId, rightId } = getNeighbors(state.seatOrder, myPlayerId);
  const myCard = me.bonusCard ? BONUS_CARDS[me.bonusCard] : null;
  const canUseOutsideCard =
    Boolean(myCard && !me.bonusCardUsed && myCard.timing === 'outside') &&
    ['turn-idle', 'round-intro', 'bonus-deal', 'challenge-select'].includes(state.phase);

  return (
    <div className="min-h-[100dvh] flex flex-col max-w-md mx-auto px-3.5 py-3 pb-28">
      {/* Persistent Player Status Header */}
      <header className="glass-card rounded-2xl px-3.5 py-2.5 mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <PlayerAvatar avatar={me.avatar} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded-md bg-red-600/80 border border-amber-200/70 px-1.5 py-0.5 text-[10px] font-extrabold text-white shrink-0">
                P{me.playerNumber || state.seatOrder.indexOf(me.id) + 1}
              </span>
              <span className="font-extrabold text-sm text-white truncate">{me.name}</span>
              <span className={`h-2 w-2 rounded-full shrink-0 ${connected ? 'bg-emerald-400' : 'bg-rose-500'}`} />
            </div>
            {isArcadeSession ? (
              <div className="text-[11px] font-semibold text-emerald-300 truncate">
                🎮 Mini-Game Arcade · Room {state.roomCode}
              </div>
            ) : (
              myGift && (
                <div className="text-[11px] font-semibold text-amber-200 truncate flex items-center gap-1">
                  <Gift className="h-3 w-3 shrink-0" />
                  Holding #{myGift.labelNumber} "{myGift.clue}"
                </div>
              )
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {state.phase !== 'lobby' && state.phase !== 'big-reveal' && (
            <button
              onClick={() => {
                sfx.pop();
                send({ type: 'toggle-pause' });
              }}
              title={state.pausedBy ? 'Resume Game' : 'Pause Game'}
              className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold inline-flex items-center gap-1 ${
                state.pausedBy
                  ? 'bg-amber-400 border-amber-200 text-amber-950'
                  : 'bg-white/10 border-white/20 text-amber-100'
              }`}
            >
              {state.pausedBy ? <Play className="h-3 w-3 fill-current" /> : <Pause className="h-3 w-3" />}
              {state.pausedBy ? 'Resume' : 'Pause'}
            </button>
          )}
          {wakeLocked && (
            <span title="Screen Wake Lock Active" className="rounded-lg bg-amber-400/15 p-1.5 text-amber-300">
              <Sun className="h-3.5 w-3.5" />
            </span>
          )}
          {me.padlockRoundsLeft > 0 && (
            <span className="rounded-lg bg-amber-500/25 border border-amber-400 px-2 py-1 text-[10px] font-extrabold text-amber-200 flex items-center gap-1">
              <Lock className="h-3 w-3" /> {me.padlockRoundsLeft}r
            </span>
          )}
          {me.groupAvoidPingsLeft > 0 && (
            <span className="rounded-lg bg-sky-500/25 border border-sky-400 px-2 py-1 text-[10px] font-extrabold text-sky-200 flex items-center gap-1">
              <Shield className="h-3 w-3" /> {me.groupAvoidPingsLeft}
            </span>
          )}
        </div>
      </header>

      {/* GLOBAL PAUSED BANNER */}
      {state.pausedBy && (
        <div className="mb-3 rounded-2xl bg-amber-400/25 border-2 border-amber-300 px-4 py-2.5 flex items-center justify-between gap-2 shadow-lg">
          <div className="text-xs font-extrabold text-amber-100">
            ⏸ Game Paused by <span className="text-white">{state.pausedBy.playerName}</span>
          </div>
          <button
            onClick={() => {
              sfx.pop();
              send({ type: 'toggle-pause' });
            }}
            className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-amber-950 shrink-0"
          >
            ▶️ Resume
          </button>
        </div>
      )}

      {/* IN-GAME ERROR TOAST */}
      {errorMsg && (
        <div className="mb-3 rounded-2xl bg-rose-600/90 border border-rose-300 px-4 py-2.5 text-center text-xs font-extrabold text-white shadow-lg">
          {errorMsg}
        </div>
      )}

      {/* PRIVATE SNEAK PEEK PING BANNER (With 3D Elf Peeking in Gift Box Icon!) */}
      {me.hasPendingPeek && state.phase !== 'lobby' && state.phase !== 'big-reveal' && (
        <motion.button
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          onClick={() => {
            sfx.jingleChime();
            send({ type: 'peek-open' });
            setPeekMode('wave');
          }}
          className="mb-3 w-full rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-3.5 py-2.5 text-left text-amber-950 shadow-[0_0_25px_rgba(251,191,36,0.5)] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/art/sneak-peek-elf.png"
              alt="Sneak Peek"
              className="h-12 w-12 object-contain shrink-0 drop-shadow"
            />
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-widest">
                🤫 Secret Sneak Peek Unlocked!
              </div>
              <div className="text-sm font-extrabold leading-tight">
                Tap to Pause Party &amp; Peek Inside a Gift (10s)
              </div>
            </div>
          </div>
          <Eye className="h-5 w-5 shrink-0" />
        </motion.button>
      )}

      {/* MAIN CONTEXTUAL CONTROLLER AREA */}
      <main className="flex-1 space-y-4">
        {/* PHONE CONTINUE CONSENSUS BUTTON (2/3 of players or 60s countdown advances!) */}
        {state.continueGate && (
          <ContinueGateBanner
            state={state}
            role="player"
            myPlayerId={myPlayerId}
            onVoteContinue={() => send({ type: 'vote-continue' })}
            onTogglePause={() => send({ type: 'toggle-pause' })}
          />
        )}

        {/* LOBBY: ARCADE WAITING OR LIVE CIRCLE + TAP WHO IS TO YOUR LEFT + VIP CONTROLS */}
        {state.phase === 'lobby' && (
          <div className="space-y-4">
            <div className="glass-card rounded-3xl p-4 space-y-3">
              <div className="text-center">
                <h2 className="font-display text-2xl font-extrabold text-white">
                  {isArcadeSession ? `Mini-Game Arcade ${state.roomCode}` : `Room ${state.roomCode} Circle`}
                </h2>
                <p className="text-xs text-amber-100/75 mt-0.5">
                  {isArcadeSession
                    ? 'Connected! Waiting for the Arcade Host to pick the next mini-game...'
                    : state.seatingLocked
                      ? 'Seating is locked! Ready to start the party.'
                      : 'Tap the person sitting immediately to your LEFT on the circle!'}
                </p>
              </div>

              {!isArcadeSession && state.seatOrder.length > 0 && (
                <SeatingCircle
                  state={state}
                  phone
                  myPlayerId={myPlayerId}
                  highlightIds={leftId ? [leftId] : []}
                  disabledIds={state.seatingLocked ? state.seatOrder : [myPlayerId]}
                  onSeatClick={(pid) => {
                    if (state.seatingLocked || pid === myPlayerId) return;
                    sfx.pop();
                    send({ type: 'set-left-neighbor', leftPlayerId: pid });
                  }}
                  centerLabel={state.seatingLocked ? 'Seating Locked 🔒' : 'Tap Your Left Neighbor'}
                />
              )}

              {!isArcadeSession && !state.seatingLocked && state.seatOrder.length > 1 && (
                <div className="grid grid-cols-2 gap-2">
                  {state.seatOrder
                    .filter((id) => id !== myPlayerId)
                    .map((pid) => {
                      const p = state.players[pid];
                      const isLeft = leftId === pid;
                      return (
                        <button
                          key={pid}
                          onClick={() => {
                            sfx.pop();
                            send({ type: 'set-left-neighbor', leftPlayerId: pid });
                          }}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                            isLeft
                              ? 'border-emerald-400 bg-emerald-500/25 text-white'
                              : 'border-white/15 bg-white/5 text-amber-100'
                          }`}
                        >
                          <PlayerAvatar avatar={p.avatar} size="xs" />
                          <span className="truncate">{p.name}</span>
                          {isLeft && <span className="ml-auto text-[10px] text-emerald-300">LEFT</span>}
                        </button>
                      );
                    })}
                </div>
              )}

              {!isArcadeSession && (
                <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-amber-100/80 flex justify-between">
                  <span>⬅️ Left: <strong>{leftId ? state.players[leftId]?.name : '—'}</strong></span>
                  <span>Right: <strong>{rightId ? state.players[rightId]?.name : '—'}</strong> ➡️</span>
                </div>
              )}
            </div>

            {/* VIP ROOM CAPTAIN LOBBY CONTROLS ON PHONE (No TV Clicking Needed!) */}
            {!isArcadeSession && state.vipPlayerId === myPlayerId && (
              <div className="glass-card rounded-3xl p-5 border-2 border-amber-400/50 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    <Crown className="h-4 w-4" /> Room Captain Controls
                  </span>
                  <span className="text-xs font-bold text-emerald-300">{state.seatOrder.length} Players</span>
                </div>

                {/* Round Pacing */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-bold text-amber-100">
                    <span>Rounds</span>
                    <span className="text-amber-300">{state.totalRounds} Rounds</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: 'Quick (3)', r: 3 },
                      { label: 'Standard (5)', r: 5 },
                      { label: 'Marathon (7)', r: 7 },
                    ].map((p) => (
                      <button
                        key={p.r}
                        onClick={() => send({ type: 'set-total-rounds', totalRounds: p.r })}
                        className={`rounded-xl py-2 text-xs font-extrabold border ${
                          state.totalRounds === p.r
                            ? 'bg-amber-400 text-amber-950 border-amber-300'
                            : 'bg-white/5 text-amber-100 border-white/15'
                        }`}
                      >
                        {p.label}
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
                </div>

                {/* Optional Demo Bots + Lock Seats */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      sfx.pop();
                      send({ type: 'add-bot' });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 border border-white/15 py-2.5 text-xs font-bold text-white"
                  >
                    <Bot className="h-4 w-4 text-emerald-300" /> + Add Bot
                  </button>
                  <button
                    onClick={() => {
                      const need = Math.max(1, 6 - state.seatOrder.length);
                      for (let i = 0; i < need; i++) send({ type: 'add-bot' });
                      sfx.pop();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 py-2.5 text-xs font-bold text-emerald-100"
                  >
                    <Sparkles className="h-4 w-4" /> Fill to 6 Bots
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => send({ type: 'lock-seating', locked: !state.seatingLocked })}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-extrabold ${
                      state.seatingLocked
                        ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                        : 'bg-white/5 border-white/15 text-amber-100'
                    }`}
                  >
                    {state.seatingLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                    {state.seatingLocked ? 'Locked' : 'Lock'}
                  </button>
                  <button
                    disabled={state.seatOrder.length < 2}
                    onClick={() => {
                      sfx.jingleChime();
                      send({ type: 'start-game' });
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 py-3.5 text-base font-extrabold text-amber-950 shadow-xl disabled:opacity-40"
                  >
                    <Play className="h-5 w-5 fill-current" /> Start Party!
                  </button>
                </div>
              </div>
            )}

            {!isArcadeSession && state.vipPlayerId && state.vipPlayerId !== myPlayerId && (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 text-center text-xs text-amber-100/80">
                <Crown className="inline h-3.5 w-3.5 text-amber-300 mr-1" />
                Waiting for Room Captain <strong>{state.players[state.vipPlayerId]?.name}</strong> to start the party from their phone!
              </div>
            )}
          </div>
        )}

        {/* ROUND INTRO / BONUS DEAL / IDLE */}
        {(state.phase === 'round-intro' || state.phase === 'bonus-deal' || state.phase === 'turn-idle') && (
          <div className="glass-card rounded-3xl p-6 text-center space-y-3">
            <div className="text-5xl">
              {state.phase === 'bonus-deal' ? '🃏' : '🎄'}
            </div>
            <h2 className="font-display text-2xl font-extrabold text-amber-100">
              {state.phase === 'bonus-deal'
                ? 'You Got a Bonus Card!'
                : `Round ${state.currentRound} of ${state.totalRounds}`}
            </h2>
            <p className="text-xs text-amber-100/80">
              {state.phase === 'bonus-deal' && myCard
                ? `Secretly dealt: ${myCard.emoji} ${myCard.name} — ${myCard.shortDesc}`
                : 'Here’s the live gift circle! Tap Continue above when ready for the next turn.'}
            </p>
            <SeatingCircle state={state} phone myPlayerId={myPlayerId} />
            <div className="pt-1 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-white/5 border border-white/10 p-2">
                <div className="text-[10px] text-amber-200/60">Left Neighbor</div>
                <div className="font-bold text-white mt-0.5 truncate">
                  {leftId ? state.players[leftId]?.name : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-2">
                <div className="text-[10px] text-amber-200/60">Right Neighbor</div>
                <div className="font-bold text-white mt-0.5 truncate">
                  {rightId ? state.players[rightId]?.name : '—'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CHAOS CONTROLLER */}
        {state.phase === 'chaos' && (
          <ChaosOverlay
            state={state}
            role="player"
            myPlayerId={myPlayerId}
            onPivotSwap={(partnerId) => send({ type: 'chaos-pivot-swap', partnerId })}
            onHotPotatoPass={(targetId) => send({ type: 'chaos-hot-potato-pass', targetId })}
            onPadlockSelect={(targetId) => send({ type: 'chaos-padlock-select', targetId })}
          />
        )}

        {/* 1v1 CHALLENGE TARGET SELECT (Interactive Party Circle + Quick Buttons!) */}
        {state.phase === 'challenge-select' && (
          <div className="glass-card rounded-3xl p-4 text-center space-y-3">
            {state.activePlayerId === myPlayerId ? (
              <>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold uppercase text-amber-300">
                  <Swords className="h-3.5 w-3.5" /> Your 1v1 Steal Challenge!
                </div>
                <h2 className="font-display text-2xl font-extrabold text-white">
                  Tap an Opponent on the Circle
                </h2>
                <SeatingCircle
                  state={state}
                  phone
                  myPlayerId={myPlayerId}
                  disabledIds={[
                    myPlayerId,
                    ...state.seatOrder.filter((id) => isPlayerLocked(state.players[id])),
                  ]}
                  onSeatClick={(pid) => {
                    if (pid === myPlayerId || isPlayerLocked(state.players[pid])) return;
                    sfx.pop();
                    send({ type: 'select-challenge-target', targetId: pid });
                  }}
                  centerLabel="Tap Rival to Duel ⚔️"
                />
                <div className="grid grid-cols-1 gap-1.5">
                  {state.seatOrder
                    .filter((id) => id !== myPlayerId)
                    .map((pid) => {
                      const p = state.players[pid];
                      const locked = isPlayerLocked(p);
                      const g = state.gifts[p.giftId];
                      return (
                        <button
                          key={pid}
                          disabled={locked}
                          onClick={() => {
                            sfx.pop();
                            send({ type: 'select-challenge-target', targetId: pid });
                          }}
                          className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-sm font-bold transition ${
                            locked
                              ? 'border-white/10 bg-white/5 opacity-45 cursor-not-allowed'
                              : 'border-amber-300/40 bg-amber-400/15 hover:bg-amber-400/30 text-white'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <PlayerAvatar avatar={p.avatar} size="xs" />
                            <span>{p.name}</span>
                          </span>
                          <span className="text-xs text-amber-200">
                            {locked ? '🔒 Locked' : g ? `#${g.labelNumber} "${g.clue}"` : 'Challenge'}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </>
            ) : (
              <>
                <h2 className="font-display text-xl font-extrabold text-white">
                  ⚔️ {state.players[state.activePlayerId || '']?.name} is choosing a rival...
                </h2>
                <p className="text-xs text-amber-100/70">Hold onto your gift — you might be next!</p>
                <SeatingCircle
                  state={state}
                  phone
                  myPlayerId={myPlayerId}
                  highlightIds={state.activePlayerId ? [state.activePlayerId] : []}
                  centerLabel="Picking Rival..."
                />
              </>
            )}
          </div>
        )}

        {/* 7-SECOND ANNOUNCEMENT + IMMEDIATE START SCREEN FOR PARTICIPANTS */}
        {state.phase === 'game-announce' &&
          (state.announcement?.participantIds.includes(myPlayerId) ? (
            <MiniGameController state={state} myPlayerId={myPlayerId} send={send} />
          ) : (
            <GameAnnouncementOverlay
              state={state}
              role="player"
              myPlayerId={myPlayerId}
              onPauseCard={(cardId) => send({ type: 'bonus-card-pause', cardId })}
              onCancelCard={() => send({ type: 'bonus-card-cancel' })}
              onConfirmCard={(cardId, targetPlayerId, chosenGameId) =>
                send({ type: 'bonus-card-confirm', cardId, targetPlayerId, chosenGameId })
              }
            />
          ))}

        {/* MINI-GAME CONTROLLER (OR CROWD VOTING!) */}
        {state.phase === 'minigame' && (
          <MiniGameController state={state} myPlayerId={myPlayerId} send={send} />
        )}

        {/* WINNER REWARD */}
        {state.phase === 'reward' && (
          <WinnerRewardModal
            state={state}
            role="player"
            myPlayerId={myPlayerId}
            on1v1Reward={(action, targetId) => send({ type: 'reward-1v1', action, targetId })}
            onBrawlReward={(action, targetA, targetB) =>
              send({ type: 'reward-brawl', action, targetA, targetB })
            }
          />
        )}

        {/* BIG REVEAL */}
        {state.phase === 'big-reveal' && (
          <div className="glass-card rounded-3xl p-6 text-center space-y-3 border-2 border-amber-400">
            <div className="text-5xl">🎉🎁</div>
            <h2 className="font-display text-3xl font-extrabold text-amber-200">Unwrap Your Gift!</h2>
            {myGift && (
              <div className="rounded-2xl bg-[#071512] border border-amber-300/40 p-4 space-y-1">
                <div className="text-xs text-amber-200/70">Gift #{myGift.labelNumber} · Brought by {myGift.originalOwnerName}</div>
                <div className="text-sm font-bold text-emerald-300">Clue: "{myGift.clue}"</div>
                <div className="text-lg font-extrabold text-white pt-1">{myGift.secretContents}</div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* PERSISTENT BOTTOM BONUS CARD DOCK */}
      {myCard && (
        <div className="fixed bottom-0 inset-x-0 z-30 p-3 bg-gradient-to-t from-[#071512] via-[#071512]/95 to-transparent">
          <div className="max-w-md mx-auto">
            <div
              className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${
                me.bonusCardUsed
                  ? 'border-white/10 bg-white/5 opacity-50'
                  : `border-amber-300/50 bg-gradient-to-r ${myCard.accent} shadow-lg`
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {myCard.id === 'the-peeker' ? (
                  <img
                    src="/art/sneak-peek-elf.png"
                    alt="Sneak Peek Card"
                    className="h-10 w-10 object-contain shrink-0 drop-shadow"
                  />
                ) : (
                  <span className="text-2xl">{myCard.emoji}</span>
                )}
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-white/80">
                    {me.bonusCardUsed
                      ? 'Bonus Card Used'
                      : myCard.timing === 'announcement'
                        ? 'Play During 7s Game Countdown'
                        : 'Play Anytime Outside a Game'}
                  </div>
                  <div className="text-sm font-extrabold text-white truncate">{myCard.name}</div>
                </div>
              </div>

              {canUseOutsideCard && (
                <button
                  onClick={() => setConfirmOutsideCard(true)}
                  className="shrink-0 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow active:scale-95"
                >
                  Use Now
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Outside-Game Card Confirmation Modal */}
      <AnimatePresence>
        {confirmOutsideCard && myCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div className="glass-card w-full max-w-sm rounded-3xl p-6 border-2 border-amber-400">
              <div className="flex items-center gap-2 text-amber-300 font-extrabold text-lg">
                <AlertTriangle className="h-5 w-5" /> Play {myCard.name}?
              </div>
              <p className="text-xs text-amber-100/80 mt-2">{myCard.shortDesc}</p>
              <div className="mt-5 flex gap-2.5">
                <button
                  onClick={() => {
                    setConfirmOutsideCard(false);
                    if (myCard.id === 'the-peeker') {
                      sfx.jingleChime();
                      send({ type: 'peek-open' });
                      setPeekMode('peeker-card');
                    } else {
                      sfx.jingleChime();
                      send({ type: 'bonus-card-confirm', cardId: myCard.id });
                    }
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-3 font-extrabold text-emerald-950"
                >
                  <Check className="h-4 w-4" /> Yes, Use It!
                </button>
                <button
                  onClick={() => setConfirmOutsideCard(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-4 py-3 font-bold text-white"
                >
                  <X className="h-4 w-4" /> Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Private Secret Peek Modal */}
      <PeekModal
        state={state}
        myPlayerId={myPlayerId}
        mode={peekMode}
        reveal={peekReveal}
        onSelectPeek={(choice, targetPlayerId) =>
          send({ type: 'request-peek', choice, targetPlayerId })
        }
        onClose={() => {
          setPeekMode(null);
          setPeekReveal(null);
          send({ type: 'peek-close' });
        }}
      />
    </div>
  );
}
