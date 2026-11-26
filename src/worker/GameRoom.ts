import { DurableObject } from 'cloudflare:workers';
import {
  AVATARS,
  BAD_GIFT_PITCHES,
  BONUS_CARDS,
  BONUS_CARD_IDS,
  BOT_CLUES,
  BOT_NAMES,
  BOT_SECRETS,
  BRAWL_GAME_IDS,
  CAROL_MASHUPS,
  CHAOS_META,
  DEMOGRAPHIC_PIVOTS,
  DRAWING_WORDS,
  GIFT_WRAPS,
  GRINCH_BLUFF_PAIRS,
  HEAD_TO_HEAD_IDS,
  HOLIDAY_TRIVIA,
  MAJORITY_RULES_PROMPTS,
  MINI_GAMES,
  PLAYER_COLORS,
} from '../shared/catalog';
import {
  applyLeftNeighborClaim,
  buildPeekWavePlan,
  computeConveyorPassMap,
  computeCrossFirePairs,
  getDrawingPlayerLimits,
  getFirstGameRound,
  getMaxParticipantsForGame,
  getNeighbors,
  getRoundType,
  isPlayerLocked,
  isPlayerPadlocked,
  selectBrawlParticipants,
  shuffleArray,
  swapPlayerGifts,
} from '../shared/logic';
import { playerClipId } from '../shared/santaClips';
import type {
  BonusCardId,
  ChaosEventId,
  ClientMessage,
  DefuseState,
  FunniestElfState,
  MiniGameId,
  MiniGameState,
  NaughtyMemoryBoxColor,
  NaughtyMemoryItem,
  NaughtyMemoryState,
  PeekReveal,
  RPSChoice,
  ReindeerRaceState,
  ReindeerSymbol,
  RoomState,
  SaboteurEffect,
  ServerMessage,
  SimonCommand,
  TriviaState,
} from '../shared/types';

interface ClientConn {
  ws: WebSocket;
  role: 'host' | 'player';
  playerId?: string;
}

const SABOTEUR_EFFECTS: SaboteurEffect[] = ['shrink', 'invert', 'wobble'];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class GameRoom extends DurableObject {
  private stateData: RoomState | null = null;
  private clients = new Map<WebSocket, ClientConn>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private continueTimer: ReturnType<typeof setTimeout> | null = null;
  private peekTimer: ReturnType<typeof setTimeout> | null = null;
  private quickDrawTimers: ReturnType<typeof setTimeout>[] = [];
  private onContinueCallback: (() => void) | null = null;
  private usedChaosInRound = new Set<ChaosEventId>();
  private lastChaosId: ChaosEventId | null = null;
  private miniGamePlayCounts: Record<string, number> = {};
  private lastMiniGameId: MiniGameId | null = null;
  private speechCounter = 1;
  private swapAnimCounter = 1;
  private gateCounter = 1;
  private peekCounter = 1;
  private botCounter = 0;

  private ensureState(roomCode: string): RoomState {
    if (!this.stateData) {
      this.stateData = {
        roomCode,
        phase: 'lobby',
        vipPlayerId: null,
        continueGate: null,
        pausedBy: null,
        activePeek: null,
        totalRounds: 5,
        currentRound: 0,
        roundType: 'shuffle',
        turnInRound: 0,
        turnsPerRound: 4,
        bonusCardsDealt: false,
        seatOrder: [],
        seatingLocked: false,
        players: {},
        gifts: {},
        activePlayerId: null,
        chaos: null,
        announcement: null,
        miniGame: null,
        reward: null,
        peekWavePlan: {},
        eventLog: ['🎄 Room created! Scan the QR code or enter the 4-digit code to join.'],
        santaSpeech: {
          id: this.speechCounter++,
          text: 'Welcome to the White Elephant Party! Grab your phones, scan the screen, and take your seats in the circle!',
          clips: ['lobby-welcome'],
          mood: 'jolly',
          timestamp: Date.now(),
        },
        lastSwapAnimation: null,
      };
    }
    return this.stateData;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = (url.searchParams.get('roomCode') || '0000').toUpperCase();
    const st = this.ensureState(roomCode);
    if (st.practiceMode === undefined) {
      const storedPractice = await this.ctx.storage.get<boolean>('practiceMode');
      if (storedPractice) {
        st.practiceMode = true;
      }
    }

    const upgrade = request.headers.get('Upgrade');
    if (upgrade !== 'websocket') {
      return Response.json({ roomCode, players: Object.keys(this.stateData!.players).length });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const conn: ClientConn = { ws: server, role: 'player' };
    this.clients.set(server, conn);

    server.addEventListener('message', (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as ClientMessage;
        this.handleMessage(conn, msg);
      } catch (err) {
        this.sendTo(server, { type: 'error', message: 'Invalid message payload.' });
      }
    });

    server.addEventListener('close', () => {
      this.clients.delete(server);
      if (conn.playerId && this.stateData?.players[conn.playerId]) {
        const stillConnected = Array.from(this.clients.values()).some((c) => c.playerId === conn.playerId);
        if (!stillConnected) {
          this.stateData.players[conn.playerId].connected = false;
          this.broadcastState();
        }
      }
    });

    server.addEventListener('error', () => {
      this.clients.delete(server);
    });

    this.sendTo(server, { type: 'state', state: this.stateData! });
    return new Response(null, { status: 101, webSocket: client });
  }

  private sendTo(ws: WebSocket, msg: ServerMessage) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // ignore closed socket
    }
  }

  private broadcastState() {
    if (!this.stateData) return;
    for (const [ws, conn] of this.clients.entries()) {
      this.sendTo(ws, { type: 'state', state: this.stateData, yourPlayerId: conn.playerId });
    }
  }

  private sendToPlayer(playerId: string, msg: ServerMessage) {
    for (const [ws, conn] of this.clients.entries()) {
      if (conn.playerId === playerId) {
        this.sendTo(ws, msg);
      }
    }
  }

  private logEvent(text: string) {
    if (!this.stateData) return;
    this.stateData.eventLog = [text, ...this.stateData.eventLog].slice(0, 30);
  }

  private nextPlayerNumber(): number {
    const st = this.stateData!;
    const used = new Set(Object.values(st.players).map((p) => p.playerNumber));
    for (let n = 1; n <= 30; n++) {
      if (!used.has(n)) return n;
    }
    return Math.min(30, st.seatOrder.length + 1);
  }

  private saySanta(
    text: string,
    mood: 'jolly' | 'dramatic' | 'urgent' | 'celebrate' = 'jolly',
    clips?: string[]
  ) {
    if (!this.stateData) return;
    this.stateData.santaSpeech = {
      id: this.speechCounter++,
      text,
      clips,
      mood,
      timestamp: Date.now(),
    };
  }

  private triggerSwapAnim(pairs: [string, string][], label: string) {
    if (!this.stateData || pairs.length === 0) return;
    this.stateData.lastSwapAnimation = {
      id: this.swapAnimCounter++,
      pairs,
      label,
    };
  }

  private clearTimers() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.continueTimer) {
      clearTimeout(this.continueTimer);
      this.continueTimer = null;
    }
    if (this.peekTimer) {
      clearTimeout(this.peekTimer);
      this.peekTimer = null;
    }
    for (const t of this.quickDrawTimers) {
      clearTimeout(t);
    }
    this.quickDrawTimers = [];
    this.onContinueCallback = null;
    if (this.stateData) {
      this.stateData.continueGate = null;
      this.stateData.pausedBy = null;
      this.stateData.activePeek = null;
    }
  }

  private isGameFrozen(): boolean {
    return Boolean(this.stateData?.pausedBy || this.stateData?.activePeek);
  }

  private freezeContinueGate() {
    const st = this.stateData;
    if (!st?.continueGate) return;
    if (this.continueTimer) {
      clearTimeout(this.continueTimer);
      this.continueTimer = null;
      const rem = Math.max(1500, st.continueGate.autoAdvanceAt - Date.now());
      st.continueGate.pausedRemainingMs = rem;
      st.continueGate.remainingMs = rem;
      st.continueGate.gateId = this.gateCounter++;
    } else if (st.continueGate.pausedRemainingMs === undefined) {
      const rem = Math.max(1500, st.continueGate.remainingMs || st.continueGate.durationSec * 1000);
      st.continueGate.pausedRemainingMs = rem;
      st.continueGate.remainingMs = rem;
      st.continueGate.gateId = this.gateCounter++;
    }
  }

  private unfreezeContinueGateIfClear() {
    const st = this.stateData;
    if (!st || this.isGameFrozen() || !st.continueGate || !this.onContinueCallback) return;
    if (this.continueTimer) {
      clearTimeout(this.continueTimer);
      this.continueTimer = null;
    }
    const rem = Math.max(
      1500,
      st.continueGate.pausedRemainingMs ?? st.continueGate.remainingMs ?? st.continueGate.durationSec * 1000
    );
    st.continueGate.autoAdvanceAt = Date.now() + rem;
    st.continueGate.remainingMs = rem;
    st.continueGate.pausedRemainingMs = undefined;
    st.continueGate.gateId = this.gateCounter++;
    this.continueTimer = setTimeout(() => {
      this.triggerContinueGateAdvance();
    }, rem);
  }

  private finishActivePeek(onlyForPlayerId?: string) {
    const st = this.stateData;
    if (!st?.activePeek) return;
    if (onlyForPlayerId && st.activePeek.playerId !== onlyForPlayerId) return;
    if (this.peekTimer) {
      clearTimeout(this.peekTimer);
      this.peekTimer = null;
    }
    st.activePeek = null;
    this.unfreezeContinueGateIfClear();
    this.broadcastState();
  }

  private startContinueGate(
    prompt: string,
    buttonLabel: string,
    durationSec: number,
    onAdvance: () => void
  ) {
    const st = this.stateData!;
    if (this.continueTimer) {
      clearTimeout(this.continueTimer);
      this.continueTimer = null;
    }
    const durationMs = durationSec * 1000;
    const humans = st.seatOrder.filter((id) => !st.players[id]?.isBot && st.players[id]?.connected);
    const neededCount = humans.length === 0 ? 1 : Math.max(1, Math.ceil(humans.length * (2 / 3)));
    st.continueGate = {
      gateId: this.gateCounter++,
      prompt,
      buttonLabel,
      readyPlayerIds: [],
      neededCount,
      totalHumans: humans.length,
      autoAdvanceAt: Date.now() + durationMs,
      remainingMs: durationMs,
      durationSec,
    };
    this.onContinueCallback = onAdvance;
    if (!this.isGameFrozen()) {
      this.continueTimer = setTimeout(() => {
        this.triggerContinueGateAdvance();
      }, durationMs);
    } else {
      st.continueGate.pausedRemainingMs = durationMs;
    }
    this.broadcastState();
  }

  private triggerContinueGateAdvance() {
    const cb = this.onContinueCallback;
    if (this.continueTimer) {
      clearTimeout(this.continueTimer);
      this.continueTimer = null;
    }
    for (const t of this.quickDrawTimers) {
      clearTimeout(t);
    }
    this.quickDrawTimers = [];
    this.onContinueCallback = null;
    if (this.stateData) {
      this.stateData.continueGate = null;
    }
    if (cb) cb();
  }

  private spawnBot() {
    const st = this.stateData!;
    const idx = st.seatOrder.length;
    const name =
      BOT_NAMES[this.botCounter % BOT_NAMES.length] +
      (this.botCounter >= BOT_NAMES.length ? ` ${this.botCounter}` : '');
    const clue = BOT_CLUES[this.botCounter % BOT_CLUES.length];
    const secret = BOT_SECRETS[this.botCounter % BOT_SECRETS.length];
    this.botCounter++;
    const playerId = `bot_${Math.random().toString(36).slice(2, 8)}`;
    const giftId = `g_${playerId}`;
    const wrap = GIFT_WRAPS[idx % GIFT_WRAPS.length];
    st.gifts[giftId] = {
      id: giftId,
      originalOwnerId: playerId,
      originalOwnerName: name,
      clue,
      secretContents: secret,
      wrapColor: wrap.wrap,
      ribbonColor: wrap.ribbon,
      labelNumber: idx + 1,
    };
    const playerNumber = this.nextPlayerNumber();
    st.players[playerId] = {
      id: playerId,
      playerNumber,
      name,
      avatar: AVATARS[(idx + 2) % AVATARS.length],
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      isBot: true,
      connected: true,
      giftId,
      padlockRoundsLeft: 0,
      roundLocked: false,
      miniGameCount: 0,
      groupAvoidPingsLeft: 0,
      bonusCard: null,
      bonusCardUsed: false,
      hasPendingPeek: false,
      peekedGiftIds: [],
    };
    st.seatOrder.push(playerId);
    this.logEvent(`🤖 Bot P${playerNumber} ${name} joined the circle for testing.`);
  }

  private handleMessage(conn: ClientConn, msg: ClientMessage) {
    const st = this.stateData!;
    switch (msg.type) {
      case 'host-connect': {
        conn.role = 'host';
        this.sendTo(conn.ws, { type: 'state', state: st });
        return;
      }

      case 'player-join': {
        if (msg.practiceMode) {
          st.practiceMode = true;
          this.ctx.storage.put('practiceMode', true).catch(() => {});
        }
        // Reconnect existing player
        if (msg.playerId && st.players[msg.playerId]) {
          conn.role = 'player';
          conn.playerId = msg.playerId;
          st.players[msg.playerId].connected = true;
          this.sendTo(conn.ws, { type: 'joined', playerId: msg.playerId, state: st });
          this.broadcastState();
          return;
        }
        const cleanName = msg.name.trim().slice(0, 18) || `Elf ${st.seatOrder.length + 1}`;
        // Allow name-based rejoin if disconnected
        const existingByName = Object.values(st.players).find(
          (p) => !p.isBot && p.name.toLowerCase() === cleanName.toLowerCase()
        );
        if (existingByName && st.phase !== 'lobby') {
          conn.role = 'player';
          conn.playerId = existingByName.id;
          existingByName.connected = true;
          this.sendTo(conn.ws, { type: 'joined', playerId: existingByName.id, state: st });
          this.broadcastState();
          return;
        }
        // Allow joining mid-session in practice/arcade mode!
        if (st.phase !== 'lobby' && !st.practiceMode) {
          this.sendTo(conn.ws, { type: 'error', message: 'Game already in progress! Re-enter your exact name to reconnect.' });
          return;
        }
        const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;
        const idx = st.seatOrder.length;
        const wrap = GIFT_WRAPS[idx % GIFT_WRAPS.length];
        const giftId = `g_${playerId}`;
        const clue = (msg.clue || '').trim().slice(0, 28) || pickRandom(BOT_CLUES);
        const secretContents = (msg.secretContents || '').trim().slice(0, 60) || `Mystery Gift #${idx + 1} (${clue})`;

        st.gifts[giftId] = {
          id: giftId,
          originalOwnerId: playerId,
          originalOwnerName: cleanName,
          clue,
          secretContents,
          wrapColor: wrap.wrap,
          ribbonColor: wrap.ribbon,
          labelNumber: idx + 1,
        };
        const playerNumber = this.nextPlayerNumber();
        st.players[playerId] = {
          id: playerId,
          playerNumber,
          name: cleanName,
          avatar: msg.avatar || AVATARS[idx % AVATARS.length],
          color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
          isBot: false,
          connected: true,
          giftId,
          padlockRoundsLeft: 0,
          roundLocked: false,
          miniGameCount: 0,
          groupAvoidPingsLeft: 0,
          bonusCard: null,
          bonusCardUsed: false,
          hasPendingPeek: false,
          peekedGiftIds: [],
        };
        st.seatOrder.push(playerId);
        if (!st.vipPlayerId || !st.players[st.vipPlayerId]) {
          st.vipPlayerId = playerId;
        }
        conn.role = 'player';
        conn.playerId = playerId;

        if (st.practiceMode) {
          this.logEvent(`🎮 Player ${playerNumber} (${cleanName}) joined the Mini-Game Arcade!`);
        } else {
          this.logEvent(`🎁 Player ${playerNumber} (${cleanName}) joined the circle with a wrapped gift!`);
          this.saySanta(
            `Player ${playerNumber} (${cleanName}) just pulled up a chair to the gift circle!`,
            'jolly',
            [playerClipId(playerNumber), 'player-joined']
          );
        }
        this.sendTo(conn.ws, { type: 'joined', playerId, state: st });
        this.broadcastState();
        return;
      }

      case 'add-bot': {
        if (st.phase !== 'lobby' && !st.practiceMode) return;
        this.spawnBot();
        this.broadcastState();
        return;
      }

      case 'remove-player': {
        if (st.phase !== 'lobby' && !st.practiceMode) return;
        const pid = msg.playerId;
        const p = st.players[pid];
        if (!p) return;
        delete st.gifts[p.giftId];
        delete st.players[pid];
        st.seatOrder = st.seatOrder.filter((id) => id !== pid);
        this.broadcastState();
        return;
      }

      case 'practice-init': {
        st.practiceMode = true;
        this.ctx.storage.put('practiceMode', true).catch(() => {});
        conn.role = 'player';
        if (msg.playerId && st.players[msg.playerId]) {
          conn.playerId = msg.playerId;
          st.players[msg.playerId].connected = true;
        } else if (!conn.playerId || !st.players[conn.playerId]) {
          const cleanName = msg.name.trim().slice(0, 18) || 'Player 1';
          const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;
          const idx = st.seatOrder.length;
          const wrap = GIFT_WRAPS[idx % GIFT_WRAPS.length];
          const giftId = `g_${playerId}`;
          st.gifts[giftId] = {
            id: giftId,
            originalOwnerId: playerId,
            originalOwnerName: cleanName,
            clue: 'Practice Gift',
            secretContents: 'Practice Trophy',
            wrapColor: wrap.wrap,
            ribbonColor: wrap.ribbon,
            labelNumber: idx + 1,
          };
          const playerNumber = this.nextPlayerNumber();
          st.players[playerId] = {
            id: playerId,
            playerNumber,
            name: cleanName,
            avatar: msg.avatar || '🎅',
            color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
            isBot: false,
            connected: true,
            giftId,
            padlockRoundsLeft: 0,
            roundLocked: false,
            miniGameCount: 0,
            groupAvoidPingsLeft: 0,
            bonusCard: null,
            bonusCardUsed: false,
            hasPendingPeek: false,
            peekedGiftIds: [],
          };
          st.seatOrder.push(playerId);
          conn.playerId = playerId;
        }
        const desiredBots = Math.max(0, Math.min(5, msg.botCount));
        const currentBots = Object.values(st.players).filter((p) => p.isBot).length;
        for (let i = currentBots; i < desiredBots; i++) {
          this.spawnBot();
        }
        this.saySanta(
          'Welcome to the Holiday Mini-Game Arcade! Pick any game to practice solo or challenge friends!',
          'jolly',
          ['arcade-welcome']
        );
        this.sendTo(conn.ws, { type: 'joined', playerId: conn.playerId, state: st });
        this.broadcastState();
        return;
      }

      case 'practice-launch': {
        if (!MINI_GAMES[msg.gameId] || MINI_GAMES[msg.gameId].hidden) return;
        st.practiceMode = true;
        this.ctx.storage.put('practiceMode', true).catch(() => {});
        this.clearTimers();
        const meta = MINI_GAMES[msg.gameId];
        const isFullRoomShake = msg.gameId === 'shake-off' && st.seatOrder.length >= 3;
        const isDrawGame = msg.gameId === 'drawing-challenge';
        const drawLimits = getDrawingPlayerLimits(Math.max(2, st.seatOrder.length));
        const drawTargetCount =
          drawLimits.min === drawLimits.max
            ? drawLimits.max
            : Math.random() > 0.5
              ? drawLimits.max
              : drawLimits.min;
        const isBrawl =
          meta.category === 'brawl' || isFullRoomShake || (isDrawGame && drawTargetCount >= 3);
        const needed = isFullRoomShake
          ? st.seatOrder.length
          : isDrawGame
            ? drawTargetCount
            : isBrawl
              ? Math.min(4, Math.max(3, st.seatOrder.length))
              : Math.min(4, Math.max(2, st.seatOrder.length));
        while (st.seatOrder.length < needed) {
          this.spawnBot();
        }
        // Prioritize all connected human players first, then bots to fill required slots
        const humans = st.seatOrder.filter((id) => !st.players[id].isBot && st.players[id].connected);
        const bots = st.seatOrder.filter((id) => st.players[id].isBot);
        const maxPlayers = isFullRoomShake
          ? st.seatOrder.length
          : isDrawGame
            ? drawTargetCount
            : msg.gameId === 'naughty-memory' || msg.gameId === 'rps'
              ? 2
              : isBrawl
                ? 4
                : Math.max(2, Math.min(4, humans.length || 2));
        const ordered = [...humans, ...bots];
        const participants = ordered.slice(0, maxPlayers);
        if (participants.length < 2 && ordered.length >= 2) {
          participants.push(ordered[1]);
        }
        st.announcement = {
          mode: isBrawl ? 'brawl' : '1v1',
          gameId: msg.gameId,
          attackerId: participants[0],
          participantIds: participants,
          countdownSeconds: 0,
          pausedByPlayerId: null,
          pausedCardId: null,
          saboteurUserId: msg.saboteurEffect ? '__practice_saboteur__' : null,
          saboteurEffect: msg.saboteurEffect || null,
          historyLog: [],
        };
        this.launchMiniGame();
        return;
      }

      case 'practice-return-lobby': {
        this.clearTimers();
        st.phase = 'lobby';
        st.miniGame = null;
        st.announcement = null;
        st.reward = null;
        st.chaos = null;
        this.broadcastState();
        return;
      }

      case 'set-total-rounds': {
        if (st.phase !== 'lobby') return;
        st.totalRounds = Math.max(1, Math.min(10, Math.round(msg.totalRounds)));
        this.broadcastState();
        return;
      }

      case 'reorder-seats': {
        if (st.seatingLocked) return;
        const valid =
          msg.seatOrder.length === st.seatOrder.length &&
          msg.seatOrder.every((id) => st.players[id]);
        if (valid) {
          st.seatOrder = [...msg.seatOrder];
          this.broadcastState();
        }
        return;
      }

      case 'set-left-neighbor': {
        if (!conn.playerId || st.seatingLocked) return;
        const player = st.players[conn.playerId];
        if (!player || !st.players[msg.leftPlayerId]) return;
        player.claimedLeftNeighborId = msg.leftPlayerId;
        st.seatOrder = applyLeftNeighborClaim(st.seatOrder, conn.playerId, msg.leftPlayerId);
        this.logEvent(`🪑 ${player.name} placed ${st.players[msg.leftPlayerId].name} to their left.`);
        this.broadcastState();
        return;
      }

      case 'lock-seating': {
        st.seatingLocked = msg.locked;
        if (msg.locked) {
          this.saySanta(
            'Seating circle is locked in! Check your neighbors, because gifts are about to fly!',
            'jolly',
            ['seats-locked']
          );
        }
        this.broadcastState();
        return;
      }

      case 'start-game': {
        if (st.practiceMode) return;
        if (st.seatOrder.length < 2) {
          this.sendTo(conn.ws, { type: 'error', message: 'Add at least 2 players (or Demo Bots) to start!' });
          return;
        }
        st.seatingLocked = true;
        st.currentRound = 0;
        st.bonusCardsDealt = false;
        st.peekWavePlan = buildPeekWavePlan(st.seatOrder, st.totalRounds);
        st.turnsPerRound = Math.max(3, Math.min(6, st.seatOrder.length));
        this.beginNextRound();
        return;
      }

      case 'continue-phase': {
        if (st.phase === 'round-intro') {
          const firstGameRound = getFirstGameRound(st.totalRounds);
          if (!st.bonusCardsDealt && st.currentRound >= firstGameRound) {
            this.dealBonusCards();
          } else {
            st.phase = 'turn-idle';
            this.broadcastState();
          }
          return;
        }
        if (st.phase === 'bonus-deal') {
          st.phase = 'turn-idle';
          this.broadcastState();
          return;
        }
        if (st.phase === 'reward') {
          this.finishTurn();
          return;
        }
        return;
      }

      case 'next-turn': {
        if (st.phase !== 'turn-idle') return;
        this.startNextTurn();
        return;
      }

      case 'host-trigger-specific': {
        // Allows host/tester to launch any specific Chaos event, 1v1 game, or Brawl directly
        if (st.phase === 'lobby' || st.phase === 'big-reveal') return;
        this.clearTimers();
        const actor = pickRandom(st.seatOrder);
        if (msg.kind === 'chaos') {
          this.startChaosEvent(actor, (msg.id as ChaosEventId) || undefined);
        } else if (msg.kind === '1v1') {
          const unlocked = st.seatOrder.filter((id) => id !== actor && !isPlayerLocked(st.players[id]));
          const target = unlocked[0] || st.seatOrder.find((id) => id !== actor) || actor;
          this.startAnnouncement('1v1', actor, [actor, target], (msg.id as MiniGameId) || undefined);
        } else if (msg.kind === 'brawl') {
          const count = st.seatOrder.length >= 4 ? (Math.random() > 0.5 ? 4 : 3) : Math.min(3, st.seatOrder.length);
          const participants = selectBrawlParticipants(st, count);
          this.startAnnouncement('brawl', participants[0], participants, (msg.id as MiniGameId) || undefined);
        }
        return;
      }

      case 'peek-open': {
        if (!conn.playerId || st.phase === 'lobby' || st.phase === 'big-reveal' || st.phase === 'minigame') return;
        const player = st.players[conn.playerId];
        if (!player) return;
        const canWavePeek = player.hasPendingPeek;
        const canCardPeek = player.bonusCard === 'the-peeker' && !player.bonusCardUsed;
        if (!canWavePeek && !canCardPeek) return;
        if (st.activePeek && st.activePeek.playerId !== player.id) {
          this.sendTo(conn.ws, {
            type: 'error',
            message: `${st.activePeek.playerName} is already Sneak Peeking — wait a moment!`,
          });
          return;
        }
        this.freezeContinueGate();
        if (this.peekTimer) clearTimeout(this.peekTimer);
        st.activePeek = {
          peekId: this.peekCounter++,
          playerId: player.id,
          playerNumber: player.playerNumber,
          playerName: player.name,
          playerAvatar: player.avatar,
          stage: 'selecting',
          durationMs: 10000,
        };
        // Safety timeout if player closes browser while picking a target
        this.peekTimer = setTimeout(() => {
          this.finishActivePeek(player.id);
        }, 30000);
        this.broadcastState();
        return;
      }

      case 'peek-close': {
        if (!conn.playerId) return;
        this.finishActivePeek(conn.playerId);
        return;
      }

      case 'request-peek': {
        if (!conn.playerId) return;
        const player = st.players[conn.playerId];
        if (!player) return;

        const isPeekerCard = msg.choice === 'any';
        if (isPeekerCard) {
          if (player.bonusCard !== 'the-peeker' || player.bonusCardUsed) return;
          if (!msg.targetPlayerId || !st.players[msg.targetPlayerId]) return;
          player.bonusCardUsed = true;
          const target = st.players[msg.targetPlayerId];
          const gift = st.gifts[target.giftId];
          if (gift) {
            player.peekedGiftIds = Array.from(new Set([...player.peekedGiftIds, gift.id]));
            const reveal: PeekReveal = {
              giftId: gift.id,
              holderName: target.name,
              clue: gift.clue,
              secretContents: gift.secretContents || gift.clue,
              originalOwnerName: gift.originalOwnerName,
              labelNumber: gift.labelNumber,
              directionLabel: `${target.name}'s Gift (Sneak Peek Card)`,
            };
            this.sendToPlayer(player.id, { type: 'peek-result', reveal });
          }
          this.freezeContinueGate();
          if (this.peekTimer) clearTimeout(this.peekTimer);
          st.activePeek = {
            peekId: this.peekCounter++,
            playerId: player.id,
            playerNumber: player.playerNumber,
            playerName: player.name,
            playerAvatar: player.avatar,
            stage: 'viewing',
            durationMs: 10000,
          };
          this.peekTimer = setTimeout(() => {
            this.finishActivePeek(player.id);
          }, 10000);
          this.logEvent(`🧝 ${player.name} paused the party for a 10s Sneak Peek!`);
          this.broadcastState();
          return;
        }

        if (!player.hasPendingPeek) return;
        const { leftId, rightId } = getNeighbors(st.seatOrder, player.id);
        let targetId = player.id;
        let dirLabel = 'Your Current Gift';
        if (msg.choice === 'left' && leftId) {
          targetId = leftId;
          dirLabel = `Left Neighbor (${st.players[leftId].name})`;
        } else if (msg.choice === 'right' && rightId) {
          targetId = rightId;
          dirLabel = `Right Neighbor (${st.players[rightId].name})`;
        }
        const target = st.players[targetId];
        const gift = target ? st.gifts[target.giftId] : null;
        player.hasPendingPeek = false;
        if (gift) {
          player.peekedGiftIds = Array.from(new Set([...player.peekedGiftIds, gift.id]));
          const reveal: PeekReveal = {
            giftId: gift.id,
            holderName: target.name,
            clue: gift.clue,
            secretContents: gift.secretContents || gift.clue,
            originalOwnerName: gift.originalOwnerName,
            labelNumber: gift.labelNumber,
            directionLabel: dirLabel,
          };
          this.sendToPlayer(player.id, { type: 'peek-result', reveal });
        }
        this.freezeContinueGate();
        if (this.peekTimer) clearTimeout(this.peekTimer);
        st.activePeek = {
          peekId: this.peekCounter++,
          playerId: player.id,
          playerNumber: player.playerNumber,
          playerName: player.name,
          playerAvatar: player.avatar,
          stage: 'viewing',
          durationMs: 10000,
        };
        this.peekTimer = setTimeout(() => {
          this.finishActivePeek(player.id);
        }, 10000);
        this.logEvent(`🧝 ${player.name} is taking a 10s Sneak Peek!`);
        this.broadcastState();
        return;
      }

      // CHAOS HANDLERS
      case 'chaos-ack-apply': {
        this.applyAndFinishChaos();
        return;
      }

      case 'chaos-pivot-swap': {
        if (!conn.playerId || st.phase !== 'chaos' || st.chaos?.eventId !== 'demographic-pivot') return;
        if (!st.players[msg.partnerId] || msg.partnerId === conn.playerId) return;
        swapPlayerGifts(st, conn.playerId, msg.partnerId);
        st.chaos.reportedSwaps = [...(st.chaos.reportedSwaps || []), [conn.playerId, msg.partnerId]];
        this.triggerSwapAnim([[conn.playerId, msg.partnerId]], 'Unique Gift Swap!');
        this.logEvent(`🪩 ${st.players[conn.playerId].name} & ${st.players[msg.partnerId].name} synced their Unique Gift Swap!`);
        this.broadcastState();
        return;
      }

      case 'chaos-hot-potato-pass': {
        if (!conn.playerId || st.phase !== 'chaos' || st.chaos?.eventId !== 'hot-potato') return;
        if (st.chaos.bombExploded) return;
        if (st.chaos.bombHolderId !== conn.playerId) return;
        if (!st.players[msg.targetId] || msg.targetId === conn.playerId) return;
        st.chaos.bombHolderId = msg.targetId;
        st.chaos.bombHoldSince = Date.now();
        this.broadcastState();
        return;
      }

      case 'vote-continue': {
        if (!conn.playerId || !st.continueGate || this.isGameFrozen()) return;
        const gate = st.continueGate;
        if (!gate.readyPlayerIds.includes(conn.playerId)) {
          gate.readyPlayerIds = [...gate.readyPlayerIds, conn.playerId];
          if (gate.readyPlayerIds.length >= gate.neededCount) {
            this.triggerContinueGateAdvance();
            return;
          }
          this.broadcastState();
        }
        return;
      }

      case 'toggle-pause': {
        if (!conn.playerId || st.phase === 'lobby' || st.phase === 'big-reveal') return;
        const actor = st.players[conn.playerId];
        if (!actor) return;
        if (!st.pausedBy) {
          this.freezeContinueGate();
          st.pausedBy = {
            playerId: actor.id,
            playerName: actor.name,
            pausedAt: Date.now(),
          };
          this.logEvent(`⏸ ${actor.name} paused the game.`);
          this.saySanta(
            `Hold the sleigh! Player ${actor.playerNumber} (${actor.name}) paused the game!`,
            'jolly',
            [playerClipId(actor.playerNumber), 'game-paused']
          );
        } else {
          st.pausedBy = null;
          this.unfreezeContinueGateIfClear();
          this.logEvent(`▶️ ${actor.name} resumed the game!`);
          this.saySanta(
            `Player ${actor.playerNumber} (${actor.name}) resumed the party — let's keep going!`,
            'jolly',
            [playerClipId(actor.playerNumber), 'game-resumed']
          );
        }
        this.broadcastState();
        return;
      }

      case 'chaos-padlock-select': {
        if (st.phase !== 'chaos' || st.chaos?.eventId !== 'padlock') return;
        if (st.chaos.applied) return;
        const target = st.players[msg.targetId];
        if (!target) return;
        const lockRounds = st.roundType === 'shuffle' ? 1 : 2;
        target.padlockRoundsLeft = lockRounds;
        st.chaos.padlockTargetId = target.id;
        st.chaos.applied = true;
        const durLabel = lockRounds === 1 ? 'the rest of this round' : 'the next 2 rounds';
        this.logEvent(`🔒 ${target.name}'s seat is PADLOCKED for ${durLabel}!`);
        this.saySanta(
          `Clang! Player ${target.playerNumber} (${target.name})'s gift is padlocked tight for ${durLabel}! Nobody can touch it!`,
          'dramatic',
          [playerClipId(target.playerNumber), lockRounds === 1 ? 'chaos-padlock-done-1' : 'chaos-padlock-done-2']
        );
        this.startContinueGate(
          `${target.name}'s gift is Padlocked! Tap Continue when ready.`,
          'Continue →',
          60,
          () => this.applyAndFinishChaos()
        );
        return;
      }

      // 1v1 TARGET SELECTION
      case 'select-challenge-target': {
        if (st.phase !== 'challenge-select') return;
        const attackerId = st.activePlayerId;
        if (!attackerId) return;
        if (conn.role === 'player' && conn.playerId && conn.playerId !== attackerId) {
          this.sendTo(conn.ws, {
            type: 'error',
            message: `Only ${st.players[attackerId]?.name} (or the Host TV) can pick the opponent!`,
          });
          return;
        }
        const target = st.players[msg.targetId];
        if (!target || target.id === attackerId) return;
        if (isPlayerLocked(target)) {
          this.sendTo(conn.ws, {
            type: 'error',
            message: `${target.name}'s gift is locked right now! Pick an unlocked player.`,
          });
          return;
        }
        this.startAnnouncement('1v1', attackerId, [attackerId, target.id]);
        return;
      }

      // BONUS CARDS
      case 'bonus-card-pause': {
        if (!conn.playerId) return;
        const player = st.players[conn.playerId];
        if (!player || player.bonusCard !== msg.cardId || player.bonusCardUsed) return;
        if (st.phase === 'game-announce' && st.announcement) {
          if (msg.cardId === 'add-player') {
            if (!st.announcement.participantIds.includes(player.id)) return;
            const maxAllowed = getMaxParticipantsForGame(st.announcement.gameId, st.seatOrder.length);
            if (st.announcement.participantIds.length >= maxAllowed) return;
          } else if (msg.cardId === 'join-game') {
            if (st.announcement.participantIds.includes(player.id)) return;
            const maxAllowed = getMaxParticipantsForGame(st.announcement.gameId, st.seatOrder.length);
            if (st.announcement.participantIds.length >= maxAllowed) return;
          }
          st.announcement.pausedByPlayerId = player.id;
          st.announcement.pausedCardId = msg.cardId;
          // Extend slightly so players aren't cut off mid-tap
          st.announcement.countdownSeconds = Math.max(st.announcement.countdownSeconds, 4);
          this.broadcastState();
        }
        return;
      }

      case 'bonus-card-cancel': {
        if (st.announcement && st.announcement.pausedByPlayerId === conn.playerId) {
          st.announcement.pausedByPlayerId = null;
          st.announcement.pausedCardId = null;
          this.broadcastState();
        }
        return;
      }

      case 'bonus-card-confirm': {
        if (!conn.playerId) return;
        this.executeBonusCard(conn.playerId, msg.cardId, msg.targetPlayerId, msg.chosenGameId);
        return;
      }

      // MINI-GAME ACTIONS
      case 'mg-ready': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        const mg = st.miniGame;
        if (mg.introStage !== 'ready' && mg.quickDrawStage !== 'ready') return;
        if (!mg.participantIds.includes(conn.playerId)) return;
        const ready = new Set(mg.readyPlayerIds || []);
        ready.add(conn.playerId);
        mg.readyPlayerIds = Array.from(ready);
        mg.statusText[conn.playerId] = 'Ready ✓';
        if (mg.participantIds.every((id) => mg.readyPlayerIds?.includes(id))) {
          this.beginMiniGameCountdown();
        } else {
          this.broadcastState();
        }
        return;
      }

      case 'mg-score': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        const mg = st.miniGame;
        if (!mg.participantIds.includes(conn.playerId) || mg.stage !== 'playing') return;
        mg.scores[conn.playerId] = msg.score;
        if (msg.heightPct !== undefined) {
          mg.stackerHeights = { ...(mg.stackerHeights || {}), [conn.playerId]: msg.heightPct };
        }
        if (msg.boxCount !== undefined) {
          mg.stackerBoxes = { ...(mg.stackerBoxes || {}), [conn.playerId]: msg.boxCount };
        }
        if (msg.statusText !== undefined) mg.statusText[conn.playerId] = msg.statusText;
        if (msg.eliminated) {
          mg.eliminated[conn.playerId] = true;
          mg.finished[conn.playerId] = true;
        }
        if (msg.finished) mg.finished[conn.playerId] = true;

        // Instant Finish-Line Victory in Gift Stacker (held white shimmery line for 1.5s!)
        if (mg.gameId === 'present-stacker' && msg.finished && msg.score >= 1000) {
          this.resolveMiniGame(conn.playerId);
          return;
        }

        this.checkMiniGameCompletion();
        this.broadcastState();
        return;
      }

      case 'mg-submit': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        const mg = st.miniGame;
        if (!mg.participantIds.includes(conn.playerId)) return;
        mg.submissions[conn.playerId] = msg.value;
        mg.finished[conn.playerId] = true;
        // Move to voting if all participants submitted
        if (mg.participantIds.every((id) => mg.finished[id])) {
          this.enterVotingStage();
        }
        this.broadcastState();
        return;
      }

      case 'mg-vote': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        const mg = st.miniGame;
        if (mg.stage !== 'voting') return;
        if (!mg.participantIds.includes(msg.targetParticipantId)) return;
        if (msg.targetParticipantId === conn.playerId && mg.participantIds.length > 1) return;
        mg.votes[conn.playerId] = msg.targetParticipantId;
        const humanVoters = st.seatOrder.filter((id) => !st.players[id].isBot && st.players[id].connected);
        if (humanVoters.length > 0 && humanVoters.every((id) => mg.votes[id])) {
          this.castBotVotesIfNeeded(mg);
          this.resolveMiniGame();
        } else {
          this.broadcastState();
        }
        return;
      }

      case 'mg-quick-draw-tap': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        const mg = st.miniGame;
        if (
          mg.gameId !== 'quick-draw' ||
          mg.stage !== 'playing' ||
          (mg.quickDrawStage !== 'red' && mg.quickDrawStage !== 'green') ||
          !mg.participantIds.includes(conn.playerId)
        ) {
          return;
        }
        if (mg.finished[conn.playerId]) return;

        if (mg.quickDrawStage === 'red') {
          // Tapped while Santa's RED flag was still up -> true early tap DQ!
          mg.eliminated[conn.playerId] = true;
          mg.finished[conn.playerId] = true;
          mg.scores[conn.playerId] = -9999;
          mg.statusText[conn.playerId] = 'DQ — Early! ❌';
          const flincher = st.players[conn.playerId];
          this.saySanta(
            `Whoa! Player ${flincher.playerNumber} (${flincher.name}) tapped before green — Disqualified!`,
            'dramatic',
            [playerClipId(flincher.playerNumber), 'mg-false-start']
          );
          this.checkMiniGameCompletion();
          this.broadcastState();
          return;
        }

        // quickDrawStage === 'green' -> 100% guaranteed valid Green tap (immune to phone clock skew!)
        const now = Date.now();
        const serverElapsed = Math.max(80, now - (mg.quickDrawGreenAt || now));
        const rawReaction =
          typeof msg.reactionMs === 'number' && Number.isFinite(msg.reactionMs) && msg.reactionMs >= 40
            ? Math.round(msg.reactionMs)
            : serverElapsed;
        const reaction = Math.max(50, Math.min(5000, rawReaction));

        mg.quickDrawReactionMs = { ...(mg.quickDrawReactionMs || {}), [conn.playerId]: reaction };
        mg.scores[conn.playerId] = Math.max(1, 10000 - reaction);
        mg.finished[conn.playerId] = true;
        mg.statusText[conn.playerId] = `${reaction} ms ⚡`;

        const allDone = mg.participantIds.every((id) => mg.finished[id]);
        if (allDone) {
          this.resolveMiniGame();
          return;
        }
        this.broadcastState();
        return;
      }

      case 'mg-rps-pick': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.rps) return;
        const mg = st.miniGame;
        if (mg.stage !== 'playing' || mg.introStage !== 'active') return;
        if (!mg.participantIds.includes(conn.playerId)) return;
        const rps = mg.rps!;
        if (rps.currentRound.resolved || rps.currentRound.choices[conn.playerId]) return;
        rps.currentRound.choices[conn.playerId] = msg.choice;
        mg.statusText[conn.playerId] = 'Locked In! ✓';
        this.checkRPSRound();
        this.broadcastState();
        return;
      }

      case 'mg-trivia-answer': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.trivia) return;
        const mg = st.miniGame;
        const triv = mg.trivia!;
        if (mg.stage !== 'playing' || mg.introStage !== 'active' || triv.phase !== 'question') return;
        if (!mg.participantIds.includes(conn.playerId)) return;
        if (triv.answers[conn.playerId] !== undefined) return;
        const choiceIdx = Math.max(0, Math.min(3, Math.floor(msg.value)));
        triv.answers[conn.playerId] = choiceIdx;
        mg.statusText[conn.playerId] = 'Locked In! ✓';
        if (mg.participantIds.every((id) => triv.answers[id] !== undefined)) {
          this.gradeTriviaRound();
          return;
        }
        this.broadcastState();
        return;
      }

      case 'mg-trivia-roll-dice': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.trivia) return;
        const mg = st.miniGame;
        const triv = mg.trivia!;
        if (triv.phase !== 'dice-tiebreak') return;
        if (!triv.tiedPlayerIds.includes(conn.playerId) || triv.diceRolls[conn.playerId]) return;
        triv.diceRolls[conn.playerId] = [
          1 + Math.floor(Math.random() * 6),
          1 + Math.floor(Math.random() * 6),
        ];
        this.checkTriviaDiceRolls();
        this.broadcastState();
        return;
      }

      case 'mg-elf-answer': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.funniestElf) return;
        const mg = st.miniGame;
        const elf = mg.funniestElf!;
        if (mg.stage !== 'playing' || mg.introStage !== 'active' || elf.phase !== 'answering') return;
        if (!mg.participantIds.includes(conn.playerId)) return;

        const totalQ = elf.questions.length;
        const doneCount = elf.answeredCounts[conn.playerId] || 0;
        if (doneCount >= totalQ) return;

        const personalOrder = elf.playerQuestionOrders[conn.playerId] || [0, 1, 2, 3, 4];
        const expectedCanonicalQIdx = personalOrder[doneCount] ?? doneCount;
        // Guard against duplicate rapid-tap on the same question
        if (msg.questionIdx !== expectedCanonicalQIdx) return;

        const cleaned =
          (msg.answer || '').trim().slice(0, 80) || 'Caught sneaking into the eggnog!';
        const playerAnswers = [...(elf.answersByPlayer[conn.playerId] || Array(totalQ).fill(''))];
        playerAnswers[expectedCanonicalQIdx] = cleaned;
        elf.answersByPlayer[conn.playerId] = playerAnswers;

        const nextDone = doneCount + 1;
        elf.answeredCounts[conn.playerId] = nextDone;
        mg.statusText[conn.playerId] =
          nextDone >= totalQ ? 'All 5 Done! ✓' : `Answered ${nextDone}/${totalQ}`;
        if (nextDone >= totalQ) {
          mg.finished[conn.playerId] = true;
        }
        if (mg.participantIds.every((id) => (elf.answeredCounts[id] || 0) >= totalQ)) {
          this.beginFunniestElfQuestionReadout(mg, 0);
          return;
        }
        this.broadcastState();
        return;
      }

      case 'mg-elf-vote': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.funniestElf) return;
        const mg = st.miniGame;
        const elf = mg.funniestElf!;
        if (mg.stage !== 'playing' || mg.introStage !== 'active' || elf.phase !== 'voting-question') {
          return;
        }
        if (!st.seatOrder.includes(conn.playerId)) return;
        if (elf.currentVotes[conn.playerId]) return;
        if (!mg.participantIds.includes(msg.targetParticipantId)) return;
        if (msg.targetParticipantId === conn.playerId && mg.participantIds.length > 1) return;

        elf.currentVotes[conn.playerId] = msg.targetParticipantId;
        const humanVoters = st.seatOrder.filter(
          (id) => st.players[id] && !st.players[id].isBot && st.players[id].connected
        );
        if (humanVoters.length > 0 && humanVoters.every((id) => Boolean(elf.currentVotes[id]))) {
          this.castFunniestElfBotVotes(mg);
          this.tallyFunniestElfQuestion(mg);
          return;
        }
        this.broadcastState();
        return;
      }

      case 'mg-reindeer-press': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.reindeerRace) return;
        const mg = st.miniGame;
        const race = mg.reindeerRace!;
        if (mg.stage !== 'playing' || mg.introStage !== 'active') return;
        if (!mg.participantIds.includes(conn.playerId)) return;
        // Lock inputs once any racer has already triggered the finish-line run-out!
        if (Object.values(mg.finished).some(Boolean)) return;

        const prev = race.progress[conn.playerId] || 0;
        const clamped = Math.max(prev, Math.min(race.targetPresses, Math.floor(msg.count)));
        if (clamped <= prev) return;

        race.progress[conn.playerId] = clamped;
        mg.scores[conn.playerId] = clamped;
        mg.statusText[conn.playerId] = 'Racing…';

        if (clamped >= race.targetPresses) {
          mg.finished[conn.playerId] = true;
          race.finishTimesMs[conn.playerId] = Math.max(1000, Date.now() - mg.startedAt);
          mg.statusText[conn.playerId] = '🏁 Finished 1st!';
          this.broadcastState();
          // 5.4s cinematic finish: 0.45s UI fade-out -> smooth slow-motion finish-line crossing + 3D "WINNER!" reveal!
          const firstWinnerId = conn.playerId;
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage === 'results') return;
              this.resolveMiniGame(firstWinnerId);
            }, 5400)
          );
          return;
        }

        this.broadcastState();
        return;
      }

      case 'mg-simon-action': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.simon) return;
        const mg = st.miniGame;
        if (!mg.participantIds.includes(conn.playerId) || mg.eliminated[conn.playerId]) return;
        const cmd = mg.simon!.currentCommand;
        if (!cmd || mg.simon!.responded[conn.playerId]) return;
        mg.simon!.responded[conn.playerId] = true;
        if (!cmd.simonSays || cmd.expectedAction === 'dont-tap' || msg.action !== cmd.expectedAction) {
          mg.eliminated[conn.playerId] = true;
          mg.finished[conn.playerId] = true;
          mg.statusText[conn.playerId] = 'OUT! ❌';
        } else {
          mg.scores[conn.playerId] = (mg.scores[conn.playerId] || 0) + 100;
          mg.statusText[conn.playerId] = `SAFE ✓ (${mg.scores[conn.playerId]})`;
        }
        const alive = mg.participantIds.filter((id) => !mg.eliminated[id]);
        if (alive.length <= 1) {
          this.resolveMiniGame(alive[0]);
          return;
        }
        this.broadcastState();
        return;
      }

      case 'mg-defuse-cut': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.defuse) return;
        const def = st.miniGame.defuse!;
        if (conn.playerId !== def.holderId || def.defused !== null) return;
        def.cutWireIndex = msg.wireIndex;
        if (msg.wireIndex === def.correctWireIndex) {
          def.defused = true;
          const holder = st.players[def.holderId];
          this.saySanta(
            `Phew! Player ${holder.playerNumber} (${holder.name}) snipped the right wire and defused the holiday bomb!`,
            'celebrate',
            [playerClipId(holder.playerNumber), 'mg-defused']
          );
          this.resolveMiniGame(def.holderId);
        } else {
          this.triggerDefuseExplosion();
        }
        return;
      }

      case 'mg-defuse-pick-target': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.defuse) return;
        const def = st.miniGame.defuse!;
        if (def.explosionStage !== 'pick-target') return;
        if (!st.miniGame.participantIds.includes(conn.playerId)) return;
        if (!st.miniGame.participantIds.includes(msg.targetId) || msg.targetId === conn.playerId) return;
        def.targetPicks[conn.playerId] = msg.targetId;
        this.checkDefuseTargetPicks();
        this.broadcastState();
        return;
      }

      case 'mg-defuse-roll-dice': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.defuse) return;
        const def = st.miniGame.defuse!;
        if (def.explosionStage !== 'dice-tiebreak') return;
        if (!def.tiedPlayerIds.includes(conn.playerId) || def.diceRolls[conn.playerId]) return;
        def.diceRolls[conn.playerId] = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
        this.checkDefuseDiceRolls();
        this.broadcastState();
        return;
      }

      case 'mg-defuse-claim': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.defuse) return;
        const def = st.miniGame.defuse!;
        if (def.activeClaimerId !== conn.playerId) return;
        if (!def.remainingTargets.includes(msg.targetId)) return;
        this.applyDefuseClaim(conn.playerId, msg.targetId);
        return;
      }

      case 'mg-memory-update': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.memory) return;
        const mg = st.miniGame;
        const mem = mg.memory!;
        if (mem.phase !== 'guessing' || !mg.participantIds.includes(conn.playerId)) return;
        if (mem.guessedDone[conn.playerId]) return;

        const clean: Record<number, NaughtyMemoryItem> = {};
        if (msg.placements && typeof msg.placements === 'object') {
          for (const [k, v] of Object.entries(msg.placements)) {
            const idx = Number(k);
            if (
              Number.isInteger(idx) &&
              idx >= 0 &&
              idx < 16 &&
              (v === 'nutcracker' || v === 'coal' || v === 'candy')
            ) {
              clean[idx] = v;
            }
          }
        }
        mem.placements[conn.playerId] = clean;
        const placedCount = Object.keys(clean).length;

        if (msg.done) {
          mem.guessedDone[conn.playerId] = true;
          mg.statusText[conn.playerId] = `Locked In! ✓ (${placedCount})`;
          if (mg.participantIds.every((id) => mem.guessedDone[id])) {
            this.enterNaughtyMemoryReveal();
            return;
          }
        } else {
          mg.statusText[conn.playerId] = `${placedCount} placed…`;
        }
        this.broadcastState();
        return;
      }

      case 'mg-memory-roll-dice': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame?.memory) return;
        const mg = st.miniGame;
        const mem = mg.memory!;
        if (mem.phase !== 'dice-tiebreak') return;
        if (!mem.tiedPlayerIds.includes(conn.playerId) || mem.diceRolls[conn.playerId]) return;
        mem.diceRolls[conn.playerId] = [
          1 + Math.floor(Math.random() * 6),
          1 + Math.floor(Math.random() * 6),
        ];
        this.checkNaughtyMemoryDiceRolls();
        this.broadcastState();
        return;
      }

      case 'mg-force-end': {
        if (st.phase !== 'minigame' || !st.miniGame) return;
        if (st.miniGame.gameId === 'majority-rules' && st.miniGame.funniestElf) {
          if (st.miniGame.funniestElf.phase === 'answering') {
            this.beginFunniestElfQuestionReadout(st.miniGame, 0);
          } else if (st.miniGame.funniestElf.phase === 'reading-question') {
            this.openFunniestElfVotingWindow(
              st.miniGame,
              st.miniGame.funniestElf.currentVoteQuestionIdx
            );
          } else if (st.miniGame.funniestElf.phase === 'voting-question') {
            this.castFunniestElfBotVotes(st.miniGame);
            this.tallyFunniestElfQuestion(st.miniGame);
          } else {
            this.resolveMiniGame();
          }
          return;
        }
        if (st.miniGame.stage === 'playing' && ['drawing-challenge', 'naughty-pitch', 'carol-mashup', 'grinch-bluff'].includes(st.miniGame.gameId)) {
          this.enterVotingStage();
          this.broadcastState();
        } else {
          this.resolveMiniGame();
        }
        return;
      }

      // WINNER REWARDS
      case 'reward-1v1': {
        if (st.phase !== 'reward' || !st.reward || st.reward.mode !== '1v1' || st.reward.resolved) return;
        if (conn.role === 'player' && conn.playerId !== st.reward.winnerId) return;
        const winner = st.players[st.reward.winnerId];
        if (!winner) return;
        if (msg.action === 'steal' && msg.targetId && st.reward.participantIds.includes(msg.targetId) && msg.targetId !== winner.id) {
          swapPlayerGifts(st, winner.id, msg.targetId);
          this.triggerSwapAnim([[winner.id, msg.targetId]], `${winner.name} stole ${st.players[msg.targetId].name}'s gift!`);
          st.reward.summary = `${winner.name} STOLE ${st.players[msg.targetId].name}'s gift! Both locked for this round? No — ${winner.name}'s gift is locked for the rest of Round ${st.currentRound}!`;
          this.logEvent(`🎁 ${winner.name} stole ${st.players[msg.targetId].name}'s gift!`);
          this.saySanta(
            `Player ${winner.playerNumber} (${winner.name}) takes ${st.players[msg.targetId].name}'s gift and locks it down for the rest of the round!`,
            'celebrate',
            [playerClipId(winner.playerNumber), 'reward-stole']
          );
        } else {
          st.reward.summary = `${winner.name} chose to KEEP their current gift — now locked for the rest of Round ${st.currentRound}!`;
          this.logEvent(`🛡️ ${winner.name} kept their gift and locked it for the round!`);
          this.saySanta(
            `Player ${winner.playerNumber} (${winner.name}) loves what they're holding! Their gift is locked tight for the rest of the round!`,
            'jolly',
            [playerClipId(winner.playerNumber), 'reward-kept']
          );
        }
        winner.roundLocked = true;
        st.reward.resolved = true;
        this.startContinueGate(
          'Gift swap complete! Tap Continue for the next turn.',
          'Continue →',
          60,
          () => this.finishTurn()
        );
        return;
      }

      case 'reward-brawl': {
        if (st.phase !== 'reward' || !st.reward || st.reward.mode !== 'brawl' || st.reward.resolved) return;
        if (conn.role === 'player' && conn.playerId !== st.reward.winnerId) return;
        const winner = st.players[st.reward.winnerId];
        if (!winner) return;
        if (
          msg.action === 'steal' &&
          msg.targetA &&
          st.players[msg.targetA] &&
          msg.targetA !== winner.id &&
          !isPlayerLocked(st.players[msg.targetA])
        ) {
          swapPlayerGifts(st, winner.id, msg.targetA);
          this.triggerSwapAnim([[winner.id, msg.targetA]], `${winner.name} stole ${st.players[msg.targetA].name}'s gift!`);
          st.reward.summary = `${winner.name} STOLE ${st.players[msg.targetA].name}'s gift! (Brawl gifts stay unlocked!)`;
          this.logEvent(`🏆 Brawl Winner ${winner.name} stole ${st.players[msg.targetA].name}'s gift!`);
          this.saySanta(
            `Brawl victory! Player ${winner.playerNumber} (${winner.name}) snatches ${st.players[msg.targetA].name}'s gift! Remember, brawl gifts stay unlocked!`,
            'celebrate',
            [playerClipId(winner.playerNumber), 'reward-brawl-stole']
          );
        } else if (
          msg.action === 'swap' &&
          msg.targetA &&
          msg.targetB &&
          msg.targetA !== msg.targetB &&
          st.players[msg.targetA] &&
          st.players[msg.targetB] &&
          !isPlayerLocked(st.players[msg.targetA]) &&
          !isPlayerLocked(st.players[msg.targetB])
        ) {
          swapPlayerGifts(st, msg.targetA, msg.targetB);
          this.triggerSwapAnim([[msg.targetA, msg.targetB]], `${winner.name} forced a swap!`);
          st.reward.summary = `${winner.name} forced ${st.players[msg.targetA].name} & ${st.players[msg.targetB].name} to SWAP gifts!`;
          this.logEvent(`🔀 Brawl Winner ${winner.name} forced ${st.players[msg.targetA].name} & ${st.players[msg.targetB].name} to swap!`);
          this.saySanta(
            `Mischievous! Player ${winner.playerNumber} (${winner.name}) forces ${st.players[msg.targetA].name} and ${st.players[msg.targetB].name} to swap gifts!`,
            'celebrate',
            [playerClipId(winner.playerNumber), 'reward-brawl-swap']
          );
        } else {
          st.reward.summary = `${winner.name} chose to KEEP their current gift!`;
          this.logEvent(`🏆 Brawl Winner ${winner.name} kept their gift!`);
          this.saySanta(
            `Player ${winner.playerNumber} (${winner.name}) keeps their current gift!`,
            'jolly',
            [playerClipId(winner.playerNumber), 'reward-kept']
          );
        }
        st.reward.resolved = true;
        this.startContinueGate(
          'Brawl reward complete! Tap Continue for the next turn.',
          'Continue →',
          60,
          () => this.finishTurn()
        );
        return;
      }

      case 'restart-lobby': {
        this.clearTimers();
        const code = st.roomCode;
        const oldOrder = [...st.seatOrder];
        const oldPlayers = { ...st.players };
        const oldGifts = { ...st.gifts };
        const oldRounds = st.totalRounds;
        this.stateData = null;
        const fresh = this.ensureState(code);
        fresh.totalRounds = oldRounds;
        oldOrder.forEach((pid) => {
          const p = oldPlayers[pid];
          if (!p) return;
          if (!p.isBot && p.connected) {
            const idx = fresh.seatOrder.length;
            const wrap = GIFT_WRAPS[idx % GIFT_WRAPS.length];
            const giftId = `g_${p.id}`;
            const oldGift = Object.values(oldGifts).find((g) => g.originalOwnerId === p.id) || oldGifts[p.giftId];
            fresh.gifts[giftId] = {
              id: giftId,
              originalOwnerId: p.id,
              originalOwnerName: p.name,
              clue: oldGift?.clue || pickRandom(BOT_CLUES),
              secretContents: oldGift?.secretContents,
              wrapColor: wrap.wrap,
              ribbonColor: wrap.ribbon,
              labelNumber: idx + 1,
            };
            fresh.players[p.id] = {
              ...p,
              playerNumber: idx + 1,
              giftId,
              padlockRoundsLeft: 0,
              roundLocked: false,
              miniGameCount: 0,
              groupAvoidPingsLeft: 0,
              bonusCard: null,
              bonusCardUsed: false,
              hasPendingPeek: false,
              peekedGiftIds: [],
            };
            fresh.seatOrder.push(p.id);
            if (!fresh.vipPlayerId) fresh.vipPlayerId = p.id;
          }
        });
        this.broadcastState();
        return;
      }

      case 'restart-game': {
        this.clearTimers();
        if (st.seatOrder.length < 2) {
          st.phase = 'lobby';
          this.broadcastState();
          return;
        }
        // Reset everyone's gifts, locks, and cards, then immediately restart Round 1!
        st.seatOrder.forEach((pid, idx) => {
          const p = st.players[pid];
          const origGift = Object.values(st.gifts).find((g) => g.originalOwnerId === pid);
          if (origGift) p.giftId = origGift.id;
          p.padlockRoundsLeft = 0;
          p.roundLocked = false;
          p.miniGameCount = 0;
          p.groupAvoidPingsLeft = 0;
          p.bonusCard = null;
          p.bonusCardUsed = false;
          p.hasPendingPeek = false;
          p.peekedGiftIds = [];
          if (st.gifts[p.giftId]) st.gifts[p.giftId].labelNumber = idx + 1;
        });
        st.seatingLocked = true;
        st.currentRound = 0;
        st.bonusCardsDealt = false;
        st.chaos = null;
        st.announcement = null;
        st.miniGame = null;
        st.reward = null;
        st.peekWavePlan = buildPeekWavePlan(st.seatOrder, st.totalRounds);
        st.turnsPerRound = Math.max(3, Math.min(6, st.seatOrder.length));
        this.miniGamePlayCounts = {};
        this.lastMiniGameId = null;
        this.logEvent('🔄 Game restarted from Round 1 with the same seating circle!');
        this.beginNextRound();
        return;
      }
    }
  }

  // ===================== ROUND & TURN FLOW =====================

  private beginNextRound() {
    const st = this.stateData!;
    this.clearTimers();
    st.currentRound += 1;
    if (st.currentRound > st.totalRounds) {
      st.phase = 'big-reveal';
      st.chaos = null;
      st.announcement = null;
      st.miniGame = null;
      st.reward = null;
      this.logEvent('🎉 ALL ROUNDS COMPLETE! Time for the Big Gift Reveal!');
      this.saySanta(
        'The final bell has rung! Everybody grab the wrapped gift in your lap... three, two, one... UNWRAP YOUR PRESENTS!',
        'celebrate',
        ['big-reveal']
      );
      this.broadcastState();
      return;
    }

    st.roundType = getRoundType(st.currentRound, st.totalRounds);
    st.turnInRound = 0;
    this.usedChaosInRound.clear();
    this.lastChaosId = null;

    // Reset per-round locks & decrement 2-round padlocks
    for (const p of Object.values(st.players)) {
      p.roundLocked = false;
      if (p.padlockRoundsLeft > 0) {
        p.padlockRoundsLeft -= 1;
      }
    }

    // Trigger Secret Gift Peek wave for this round if scheduled!
    const peekIds = st.peekWavePlan[st.currentRound] || [];
    for (const pid of peekIds) {
      if (st.players[pid]) {
        st.players[pid].hasPendingPeek = true;
      }
    }

    const roundTitle =
      st.roundType === 'shuffle'
        ? 'The Shuffle — Chaos Swaps & Group Passes!'
        : st.roundType === 'middle'
          ? 'The Steals & Secret Peeks — Mini-Games Unlocked!'
          : 'Sudden Death Finale — Final Steals & Chaos!';

    st.phase = 'round-intro';
    this.logEvent(`🔔 Round ${st.currentRound} of ${st.totalRounds}: ${roundTitle}`);
    if (st.currentRound === 1) {
      // The ONLY "Ho, ho, ho!" in the entire game — right when the party starts!
      this.saySanta(
        `Ho, ho, ho! Merry Christmas! Welcome to Round 1 of ${st.totalRounds}: ${roundTitle}`,
        'jolly',
        ['game-start-hohoho']
      );
    } else {
      const roundClip =
        st.roundType === 'shuffle'
          ? 'round-shuffle'
          : st.roundType === 'middle'
            ? 'round-middle'
            : 'round-finale';
      this.saySanta(
        `Round ${st.currentRound} of ${st.totalRounds}: ${roundTitle}${
          peekIds.length > 0 ? ' Keep an eye on your phones — secret peek pings are going out!' : ''
        }`,
        st.roundType === 'finale' ? 'dramatic' : 'jolly',
        [roundClip]
      );
    }
    // 10-second Next Round auto-countdown — jumps straight into Bonus Deal or Turn 1 (no double-tap!)
    this.startContinueGate(
      `Round ${st.currentRound} starting in 10s!`,
      `Start Round ${st.currentRound} →`,
      10,
      () => {
        const firstGameRound = getFirstGameRound(st.totalRounds);
        if (!st.bonusCardsDealt && st.currentRound >= firstGameRound) {
          this.dealBonusCards();
        } else {
          this.startNextTurn();
        }
      }
    );
  }

  private dealBonusCards() {
    const st = this.stateData!;
    st.bonusCardsDealt = true;
    const deck = shuffleArray([...BONUS_CARD_IDS]);
    st.seatOrder.forEach((pid, idx) => {
      const card = deck[idx % deck.length];
      st.players[pid].bonusCard = card;
      st.players[pid].bonusCardUsed = false;
    });
    st.phase = 'bonus-deal';
    this.logEvent('🃏 BONUS CARDS DEALT! Every player received one secret single-use power-up!');
    this.saySanta(
      'Mini-games are now unlocked, and every player just received one secret Bonus Card on their phone! Save it for the perfect moment!',
      'celebrate',
      ['bonus-deal']
    );
    this.startContinueGate(
      'Check your secret Bonus Card on your phone! Tap Continue when ready.',
      'Got My Card — Continue →',
      60,
      () => this.startNextTurn()
    );
  }

  private enterTurnIdle() {
    const st = this.stateData!;
    st.phase = 'turn-idle';
    this.startContinueGate(
      'Next turn starting in 10s! Use a Sneak Peek now if you have one.',
      'Next Turn →',
      10,
      () => this.startNextTurn()
    );
  }

  private startNextTurn() {
    const st = this.stateData!;
    this.clearTimers();
    st.turnInRound += 1;

    // Decrement Group Avoid shields on each player ping
    for (const p of Object.values(st.players)) {
      if (p.groupAvoidPingsLeft > 0) p.groupAvoidPingsLeft -= 1;
    }

    const activeId = st.seatOrder[(st.turnInRound - 1 + st.currentRound) % st.seatOrder.length];
    st.activePlayerId = activeId;

    // Determine event type based on roundType
    if (st.roundType === 'shuffle') {
      this.startChaosEvent(activeId);
      return;
    }

    const roll = Math.random();
    if (st.roundType === 'middle') {
      const canBrawl = st.seatOrder.length >= 3;
      if (roll < 0.48) {
        this.start1v1TargetSelect(activeId);
      } else if (roll < 0.8 && canBrawl) {
        const count = st.seatOrder.length >= 4 && Math.random() > 0.45 ? 4 : 3;
        const participants = selectBrawlParticipants(st, count, activeId);
        this.startAnnouncement('brawl', activeId, participants);
      } else {
        this.startChaosEvent(activeId);
      }
      return;
    }

    // Finale: high stakes steals, brawls, and chaos
    if (roll < 0.45) {
      this.start1v1TargetSelect(activeId);
    } else if (roll < 0.75 && st.seatOrder.length >= 3) {
      const count = st.seatOrder.length >= 4 && Math.random() > 0.5 ? 4 : 3;
      const participants = selectBrawlParticipants(st, count, activeId);
      this.startAnnouncement('brawl', activeId, participants);
    } else {
      this.startChaosEvent(activeId);
    }
  }

  private finishTurn() {
    const st = this.stateData!;
    this.clearTimers();
    st.chaos = null;
    st.announcement = null;
    st.miniGame = null;
    st.reward = null;
    st.activePlayerId = null;

    if (st.turnInRound >= st.turnsPerRound) {
      this.beginNextRound();
    } else {
      this.enterTurnIdle();
    }
  }

  // ===================== CHAOS EVENTS =====================

  private startChaosEvent(triggeredById: string, forcedEvent?: ChaosEventId) {
    const st = this.stateData!;
    const allEvents: ChaosEventId[] = ['conveyor-belt', 'cross-fire', 'demographic-pivot', 'hot-potato', 'padlock'];
    let eventId = forcedEvent;
    if (!eventId) {
      // Strictly at most ONE Cross-Fire per round, and prefer unused chaos events in this round
      const allowed = allEvents.filter(
        (id) => !(id === 'cross-fire' && this.usedChaosInRound.has('cross-fire'))
      );
      const freshInRound = allowed.filter((id) => !this.usedChaosInRound.has(id));
      const noImmediateRepeat = allowed.filter((id) => id !== this.lastChaosId);
      const pool = freshInRound.length > 0 ? freshInRound : noImmediateRepeat.length > 0 ? noImmediateRepeat : allowed;
      eventId = pickRandom(pool);
    }
    this.usedChaosInRound.add(eventId);
    this.lastChaosId = eventId;
    const meta = CHAOS_META[eventId];
    const actor = st.players[triggeredById];

    st.phase = 'chaos';

    if (eventId === 'conveyor-belt') {
      const direction: 'left' | 'right' = Math.random() > 0.5 ? 'left' : 'right';
      const steps = 1 + Math.floor(Math.random() * Math.min(3, Math.max(1, st.seatOrder.length - 1)));
      const passMap = computeConveyorPassMap(st.seatOrder, st.players, direction, steps);
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description: `Everyone pass your gift ${steps} ${steps === 1 ? 'spot' : 'spots'} to the ${direction.toUpperCase()}! Padlocked seats hold tight and are skipped.`,
        direction,
        steps,
        passMap,
        applied: false,
      };
      this.saySanta(
        `All aboard the Conveyor Belt! Pass your gifts ${steps} ${steps === 1 ? 'seat' : 'seats'} to the ${direction}! Check your phones for who gets your present!`,
        'jolly',
        [`chaos-conveyor-${direction}-${Math.min(3, Math.max(1, steps))}`]
      );
      this.logEvent(`${meta.emoji} Chaos Event: ${meta.name}`);
      this.startContinueGate(
        'Pass your physical gifts now! Tap Continue once you have your new gift.',
        '✅ Passed Gift — Continue',
        60,
        () => this.applyAndFinishChaos()
      );
      return;
    } else if (eventId === 'cross-fire') {
      const { pairs, sitOutPlayerId } = computeCrossFirePairs(st.seatOrder, st.players);
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description: sitOutPlayerId
          ? `Swap gifts straight across the circle! ${st.players[sitOutPlayerId].name} sits this one out and keeps their gift.`
          : 'Swap gifts with the person sitting directly across from you in the circle!',
        pairs,
        sitOutPlayerId,
        applied: false,
      };
      this.saySanta(
        'Cross-Fire! Look straight across the room and trade presents with your paired partner!',
        'dramatic',
        ['chaos-crossfire']
      );
      this.logEvent(`${meta.emoji} Chaos Event: ${meta.name}`);
      this.startContinueGate(
        'Trade gifts with your Cross-Fire partner! Tap Continue once swapped.',
        '✅ Swapped Gift — Continue',
        60,
        () => this.applyAndFinishChaos()
      );
      return;
    } else if (eventId === 'demographic-pivot') {
      const pivotPrompt = pickRandom(DEMOGRAPHIC_PIVOTS);
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description: pivotPrompt,
        pivotPrompt,
        reportedSwaps: [],
        applied: false,
      };
      this.saySanta(
        `Unique Gift Swap! ${pivotPrompt} Tap who you traded with on your phone!`,
        'jolly',
        ['chaos-unique-swap']
      );
      this.logEvent(`${meta.emoji} Chaos Event: ${meta.name}`);
      this.startContinueGate(
        'Standing players: trade gifts & tap your partner in the circle, then tap Continue!',
        '✅ Done — Continue',
        60,
        () => this.applyAndFinishChaos()
      );
      return;
    } else if (eventId === 'hot-potato') {
      const fuseMs = 9500 + Math.floor(Math.random() * 5500);
      const now = Date.now();
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description: 'Tap another player to pass the ticking bomb! Hold it 2.5 seconds and it jumps automatically!',
        bombHolderId: triggeredById,
        bombHoldSince: now,
        bombExplodeAt: now + fuseMs,
        bombExploded: false,
        blownUpIds: [],
        bombSwapPairs: [],
        applied: false,
      };
      this.saySanta(
        `Hot Potato! Player ${actor.playerNumber} (${actor.name}) has the holiday bomb! Pass it fast before it blows!`,
        'urgent',
        [playerClipId(actor.playerNumber), 'chaos-hot-potato']
      );
      this.startHotPotatoLoop();
    } else if (eventId === 'padlock') {
      const lockRounds = st.roundType === 'shuffle' ? 1 : 2;
      const durLabel = lockRounds === 1 ? 'the rest of this round' : 'the next 2 rounds';
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description: `${actor.name} chooses ANY seat in the circle to PADLOCK for ${durLabel}!`,
        padlockTargetId: null,
        applied: false,
      };
      this.saySanta(
        `Padlock power! Player ${actor.playerNumber} (${actor.name}), pick any gift in the circle to lock down for ${durLabel}!`,
        'dramatic',
        [playerClipId(actor.playerNumber), lockRounds === 1 ? 'chaos-padlock-pick-1' : 'chaos-padlock-pick-2']
      );
      if (actor.isBot) {
        this.botTimer = setTimeout(() => {
          if (st.phase === 'chaos' && st.chaos?.eventId === 'padlock' && !st.chaos.applied) {
            const target = pickRandom(st.seatOrder);
            st.players[target].padlockRoundsLeft = lockRounds;
            st.chaos.padlockTargetId = target;
            st.chaos.applied = true;
            this.logEvent(`🔒 ${actor.name} padlocked ${st.players[target].name}'s gift for ${durLabel}!`);
            this.startContinueGate(
              `${st.players[target].name}'s gift is Padlocked! Tap Continue when ready.`,
              'Continue →',
              60,
              () => this.applyAndFinishChaos()
            );
          }
        }, 1800);
      }
    }

    this.logEvent(`${meta.emoji} Chaos Event: ${meta.name}`);
    this.broadcastState();
  }

  private startHotPotatoLoop() {
    this.clearTimers();
    this.tickTimer = setInterval(() => {
      const st = this.stateData!;
      if (st.phase !== 'chaos' || st.chaos?.eventId !== 'hot-potato' || st.chaos.bombExploded) {
        this.clearTimers();
        return;
      }
      const now = Date.now();
      if (st.pausedBy || st.activePeek) {
        st.chaos.bombHoldSince = now;
        st.chaos.bombExplodeAt = (st.chaos.bombExplodeAt || now) + 200;
        return;
      }
      const holderId = st.chaos.bombHolderId!;
      const holder = st.players[holderId];

      // Explode check
      if (now >= (st.chaos.bombExplodeAt || now)) {
        this.explodeHotPotato();
        return;
      }

      // Bot auto-pass within 0.9-1.5s, OR human 2.5s auto-jump rule!
      const holdDuration = now - (st.chaos.bombHoldSince || now);
      const jumpThreshold = holder?.isBot ? 1100 : 2500;
      if (holdDuration >= jumpThreshold) {
        const others = st.seatOrder.filter((id) => id !== holderId);
        if (others.length > 0) {
          st.chaos.bombHolderId = pickRandom(others);
          st.chaos.bombHoldSince = now;
          this.broadcastState();
        }
      }
    }, 200);
  }

  private explodeHotPotato() {
    this.clearTimers();
    const st = this.stateData!;
    if (!st.chaos) return;
    st.chaos.bombExploded = true;
    const holderId = st.chaos.bombHolderId!;
    let blownUp: string[] = [holderId];

    // GDD: 6+ players => bomb holder + immediate left & right (3 total); <6 players => holder only
    if (st.seatOrder.length >= 6) {
      const { leftId, rightId } = getNeighbors(st.seatOrder, holderId);
      blownUp = Array.from(new Set([holderId, leftId, rightId].filter(Boolean) as string[]));
    }

    const safePool = shuffleArray(
      st.seatOrder.filter((id) => !blownUp.includes(id) && !isPlayerPadlocked(st.players[id]))
    );
    const fallbackPool = shuffleArray(st.seatOrder.filter((id) => !blownUp.includes(id)));
    const pool = safePool.length >= blownUp.length ? safePool : fallbackPool;

    const swapPairs: [string, string][] = [];
    blownUp.forEach((bId, i) => {
      if (pool[i] && !isPlayerPadlocked(st.players[bId])) {
        swapPairs.push([bId, pool[i]]);
      }
    });

    st.chaos.blownUpIds = blownUp;
    st.chaos.bombSwapPairs = swapPairs;
    const names = blownUp.map((id) => st.players[id]?.name).join(', ');
    this.logEvent(`💥 BOOM! Hot Potato exploded on ${names}!`);
    this.saySanta(
      `KABOOM! ${names} got caught in the blast! Check your phones for your mandatory gift swaps!`,
      'dramatic',
      ['chaos-hot-potato-boom']
    );
    this.startContinueGate(
      'Execute the Hot Potato blast swaps! Tap Continue once swapped.',
      '✅ Swaps Done — Continue',
      60,
      () => this.applyAndFinishChaos()
    );
  }

  private applyAndFinishChaos() {
    const st = this.stateData!;
    if (st.phase !== 'chaos' || !st.chaos) return;
    const c = st.chaos;

    if (!c.applied) {
      if (c.eventId === 'conveyor-belt' && c.passMap) {
        const snapshot: Record<string, string> = {};
        for (const fromId of Object.keys(c.passMap)) {
          snapshot[fromId] = st.players[fromId].giftId;
        }
        const pairs: [string, string][] = [];
        for (const [fromId, toId] of Object.entries(c.passMap)) {
          st.players[toId].giftId = snapshot[fromId];
          pairs.push([fromId, toId]);
        }
        this.triggerSwapAnim(pairs, `Conveyor Belt (${c.steps} ${c.direction?.toUpperCase()})`);
        c.applied = true;
      } else if (c.eventId === 'cross-fire' && c.pairs) {
        for (const [a, b] of c.pairs) {
          swapPlayerGifts(st, a, b);
        }
        this.triggerSwapAnim(c.pairs, 'Cross-Fire Swaps!');
        c.applied = true;
      } else if (c.eventId === 'hot-potato' && c.bombExploded && c.bombSwapPairs) {
        for (const [a, b] of c.bombSwapPairs) {
          swapPlayerGifts(st, a, b);
        }
        this.triggerSwapAnim(c.bombSwapPairs, 'Hot Potato Blast Swaps!');
        c.applied = true;
      } else if (c.eventId === 'demographic-pivot') {
        c.applied = true;
      }
    }

    this.finishTurn();
  }

  // ===================== 1v1 CHALLENGE & 7-SEC ANNOUNCEMENT =====================

  private start1v1TargetSelect(attackerId: string) {
    const st = this.stateData!;
    const unlockedTargets = st.seatOrder.filter((id) => id !== attackerId && !isPlayerLocked(st.players[id]));
    if (unlockedTargets.length === 0) {
      // Everyone else is locked; fall back to a chaos event
      this.startChaosEvent(attackerId, 'conveyor-belt');
      return;
    }
    st.phase = 'challenge-select';
    st.activePlayerId = attackerId;
    const attacker = st.players[attackerId];
    this.logEvent(`⚔️ ${attacker.name} gets to challenge someone to a 1v1 Steal Mini-Game!`);
    this.saySanta(
      `Player ${attacker.playerNumber} (${attacker.name}), you've got a 1-versus-1 Steal Challenge! Pick your opponent on your phone!`,
      'dramatic',
      [playerClipId(attacker.playerNumber), 'challenge-1v1']
    );
    this.broadcastState();

    if (attacker.isBot) {
      this.botTimer = setTimeout(() => {
        if (st.phase === 'challenge-select' && st.activePlayerId === attackerId) {
          const target = pickRandom(unlockedTargets);
          this.startAnnouncement('1v1', attackerId, [attackerId, target]);
        }
      }, 1800);
    } else {
      // Safety auto-pick after 60s (respects pause!)
      this.botTimer = setTimeout(() => {
        if (st.phase === 'challenge-select' && st.activePlayerId === attackerId && !st.pausedBy) {
          const target = pickRandom(unlockedTargets);
          this.startAnnouncement('1v1', attackerId, [attackerId, target]);
        }
      }, 60000);
    }
  }

  /**
   * Weighted mini-game selector: strongly favors games that haven't been played yet (6x decay per play + extra back-to-back penalty)
   * so the group experiences all mini-games across the party!
   */
  private pickWeightedMiniGame(pool: MiniGameId[], avoidId?: MiniGameId): MiniGameId {
    const candidates =
      avoidId && pool.length > 1 ? pool.filter((id) => id !== avoidId) : [...pool];
    if (candidates.length === 0) return pool[0];

    const weights = candidates.map((gid) => {
      const plays = this.miniGamePlayCounts[gid] || 0;
      let w = 1 / Math.pow(6, plays);
      if (gid === this.lastMiniGameId && candidates.length > 1) {
        w *= 0.15;
      }
      return w;
    });

    const totalWeight = weights.reduce((acc, w) => acc + w, 0);
    if (totalWeight <= 0) return pickRandom(candidates);

    let r = Math.random() * totalWeight;
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  private startAnnouncement(
    mode: '1v1' | 'brawl',
    attackerId: string,
    participantIds: string[],
    forcedGameId?: MiniGameId
  ) {
    const st = this.stateData!;
    this.clearTimers();

    const totalPlayers = st.seatOrder.length;
    let gameId = forcedGameId && !MINI_GAMES[forcedGameId]?.hidden ? forcedGameId : undefined;
    if (!gameId) {
      if (mode === 'brawl') {
        const pool = BRAWL_GAME_IDS.filter((g) => {
          if (g === 'pass-defuse' && (participantIds.length < 3 || participantIds.length > 4)) return false;
          if (g === 'drawing-challenge' && totalPlayers <= 5) return false;
          return true;
        });
        gameId = this.pickWeightedMiniGame(pool);
      } else {
        const pool = HEAD_TO_HEAD_IDS.filter((g) => {
          if (g === 'drawing-challenge' && totalPlayers >= 6) return false;
          return true;
        });
        gameId = this.pickWeightedMiniGame(pool);
      }
    }

    // Pass-defuse strictly needs 3 players; Group Brawl Shake-Off includes EVERYONE; Christmas Draw It scales by party size!
    let finalMode = mode;
    let finalParticipants = [...participantIds];
    if (gameId === 'drawing-challenge') {
      const limits = getDrawingPlayerLimits(totalPlayers);
      if (totalPlayers <= 5) {
        finalMode = '1v1';
        finalParticipants = finalParticipants.slice(0, 2);
      } else {
        finalMode = 'brawl';
        const targetCount =
          limits.min === limits.max
            ? limits.max
            : Math.random() > 0.5
              ? limits.max
              : limits.min;
        if (finalParticipants.length < limits.min) {
          finalParticipants = selectBrawlParticipants(st, targetCount, attackerId);
        } else if (finalParticipants.length > limits.max) {
          finalParticipants = finalParticipants.slice(0, limits.max);
        }
      }
    } else if (mode === 'brawl' && gameId === 'shake-off') {
      const eligible = st.seatOrder.filter((id) => {
        const p = st.players[id];
        if (!p) return false;
        if (id !== attackerId && p.groupAvoidPingsLeft > 0) {
          if (!finalParticipants.includes(id)) {
            p.groupAvoidPingsLeft -= 1;
          }
          return false;
        }
        return true;
      });
      finalParticipants = eligible.length >= 2 ? eligible : [...st.seatOrder];
    } else if (gameId === 'pass-defuse' && finalParticipants.length > 4) {
      finalParticipants = finalParticipants.slice(0, 4);
    }

    const meta = MINI_GAMES[gameId];
    st.phase = 'game-announce';
    st.announcement = {
      mode: finalMode,
      gameId,
      attackerId,
      participantIds: finalParticipants,
      countdownSeconds: 7,
      pausedByPlayerId: null,
      pausedCardId: null,
      saboteurUserId: null,
      saboteurEffect: null,
      historyLog: [],
    };

    const names =
      finalMode === 'brawl' && gameId === 'shake-off'
        ? `All ${finalParticipants.length} Players`
        : finalParticipants.map((id) => st.players[id]?.name).join(' vs ');
    this.logEvent(`${meta.emoji} ${finalMode === 'brawl' ? 'GROUP BRAWL' : '1v1 DUEL'}: ${meta.name} (${names})`);
    const ruleClip =
      gameId === 'santa-toss'
        ? 'rules-santa-toss'
        : gameId === 'present-stacker'
        ? 'rules-present-stacker'
        : gameId === 'quick-draw'
          ? 'rules-quick-draw'
          : gameId === 'elf-assembly'
            ? 'rules-elf-assembly'
            : gameId === 'shake-off'
              ? 'rules-shake-off'
              : gameId === 'snowball-sniper'
                ? 'rules-snowball-sniper'
                : gameId === 'drawing-challenge'
                  ? 'rules-drawing-challenge'
                  : gameId === 'naughty-memory'
                    ? 'rules-naughty-memory'
                    : gameId === 'rps'
                      ? 'rules-rps'
                      : gameId === 'carol-mashup'
                        ? 'rules-carol-mashup'
                        : gameId === 'holiday-trivia'
                          ? 'rules-holiday-trivia'
                          : gameId === 'sleigh-slalom'
                            ? 'rules-sleigh-slalom'
                            : gameId === 'majority-rules'
                              ? 'rules-majority-rules'
                              : gameId === 'pass-defuse'
                                ? 'rules-pass-defuse'
                                : `mg-${gameId}`;
    const announceClips =
      mode === '1v1' && finalParticipants.length === 2
        ? [
            playerClipId(st.players[finalParticipants[0]]?.playerNumber || 1),
            'vs',
            playerClipId(st.players[finalParticipants[1]]?.playerNumber || 2),
            ruleClip,
          ]
        : [ruleClip];
    this.saySanta(
      `${names} — ${meta.name}! ${meta.instructions}`,
      'dramatic',
      announceClips
    );
    this.broadcastState();

    this.tickTimer = setInterval(() => {
      if (!st.announcement || st.phase !== 'game-announce') {
        this.clearTimers();
        return;
      }
      if (st.announcement.pausedByPlayerId || st.pausedBy || st.activePeek) return; // Paused!
      st.announcement.countdownSeconds -= 1;
      if (st.announcement.countdownSeconds <= 0) {
        this.clearTimers();
        this.launchMiniGame();
      } else {
        this.broadcastState();
      }
    }, 1000);
  }

  private executeBonusCard(
    playerId: string,
    cardId: BonusCardId,
    targetPlayerId?: string,
    chosenGameId?: MiniGameId
  ) {
    const st = this.stateData!;
    const player = st.players[playerId];
    if (!player || player.bonusCard !== cardId || player.bonusCardUsed) return;

    // Outside-game cards
    if (cardId === 'group-avoid') {
      player.bonusCardUsed = true;
      player.groupAvoidPingsLeft = 2;
      this.logEvent(`🛡️ ${player.name} activated GROUP AVOID (immune to Group Brawls for 2 pings)!`);
      this.saySanta(
        `Player ${player.playerNumber} (${player.name}) just popped Group Avoid! They're safe from Group Brawls for the next two turns!`,
        'jolly',
        [playerClipId(player.playerNumber), 'card-group-avoid']
      );
      this.broadcastState();
      return;
    }

    // Announcement-window cards
    const ann = st.announcement;
    if (st.phase !== 'game-announce' || !ann) return;

    if (cardId === 'add-player') {
      if (!ann.participantIds.includes(playerId)) return;
      const maxAllowed = getMaxParticipantsForGame(ann.gameId, st.seatOrder.length);
      if (ann.participantIds.length >= maxAllowed) return;
      if (!targetPlayerId || !st.players[targetPlayerId] || ann.participantIds.includes(targetPlayerId)) return;
      player.bonusCardUsed = true;
      ann.participantIds.push(targetPlayerId);
      if (ann.participantIds.length >= 3) {
        ann.mode = 'brawl';
      }
      const targetName = st.players[targetPlayerId].name;
      ann.historyLog.push(`➕ ${player.name} played ADD PLAYER and dragged ${targetName} into the match!`);
      this.logEvent(`➕ ${player.name} dragged ${targetName} into ${MINI_GAMES[ann.gameId].name}!`);
      this.saySanta(
        `Plot twist! Player ${player.playerNumber} (${player.name}) played Add Player and dragged ${targetName} right into the showdown!`,
        'dramatic',
        [playerClipId(player.playerNumber), 'card-add-player']
      );
    } else if (cardId === 'join-game') {
      if (ann.participantIds.includes(playerId)) return;
      const maxAllowed = getMaxParticipantsForGame(ann.gameId, st.seatOrder.length);
      if (ann.participantIds.length >= maxAllowed) return;
      player.bonusCardUsed = true;
      ann.participantIds.push(playerId);
      if (ann.participantIds.length >= 3) {
        ann.mode = 'brawl';
      }
      ann.historyLog.push(`🎟️ ${player.name} played JOIN GAME and jumped into the match!`);
      this.logEvent(`🎟️ ${player.name} played JOIN GAME to enter ${MINI_GAMES[ann.gameId].name}!`);
      this.saySanta(
        `Make room! Player ${player.playerNumber} (${player.name}) played Join Game and jumped right into the showdown!`,
        'dramatic',
        [playerClipId(player.playerNumber), 'card-join-game']
      );
    } else if (cardId === 're-roll') {
      player.bonusCardUsed = true;
      const totalP = st.seatOrder.length;
      const pool = (ann.mode === 'brawl' ? BRAWL_GAME_IDS : HEAD_TO_HEAD_IDS).filter((id) => {
        if (id === ann.gameId) return false;
        if (id === 'drawing-challenge' && ann.mode === 'brawl' && totalP <= 5) return false;
        if (id === 'drawing-challenge' && ann.mode === '1v1' && totalP >= 6) return false;
        if (id === 'pass-defuse' && (ann.participantIds.length < 3 || ann.participantIds.length > 4)) return false;
        if (ann.participantIds.length > getMaxParticipantsForGame(id, totalP)) return false;
        return true;
      });
      ann.gameId = this.pickWeightedMiniGame(pool, ann.gameId);
      if (ann.gameId === 'drawing-challenge') {
        const limits = getDrawingPlayerLimits(totalP);
        if (totalP <= 5) {
          ann.mode = '1v1';
          ann.participantIds = ann.participantIds.slice(0, 2);
        } else {
          ann.mode = 'brawl';
          const targetCount =
            limits.min === limits.max ? limits.max : Math.random() > 0.5 ? limits.max : limits.min;
          if (ann.participantIds.length < limits.min) {
            ann.participantIds = selectBrawlParticipants(st, targetCount, ann.attackerId);
          } else if (ann.participantIds.length > limits.max) {
            ann.participantIds = ann.participantIds.slice(0, limits.max);
          }
        }
      } else if (ann.mode === 'brawl') {
        if (ann.gameId === 'shake-off') {
          const eligible = st.seatOrder.filter((id) => id === ann.attackerId || st.players[id]?.groupAvoidPingsLeft <= 0);
          ann.participantIds = eligible.length >= 2 ? eligible : [...st.seatOrder];
        } else if (ann.participantIds.length > 4) {
          ann.participantIds = ann.participantIds.slice(0, 4);
        }
      }
      const meta = MINI_GAMES[ann.gameId];
      const rerollRuleClip = `rules-${ann.gameId}`;
      ann.historyLog.push(`🎲 ${player.name} played RE-ROLL! New game: ${meta.name}!`);
      this.logEvent(`🎲 ${player.name} re-rolled the mini-game to ${meta.name}!`);
      this.saySanta(
        `Shake it up! Player ${player.playerNumber} (${player.name}) played Re-Roll! ${meta.name}! ${meta.instructions}`,
        'dramatic',
        [playerClipId(player.playerNumber), 'card-reroll', rerollRuleClip]
      );
    } else if (cardId === 'pick-game') {
      if (!chosenGameId || !MINI_GAMES[chosenGameId] || MINI_GAMES[chosenGameId].hidden) return;
      player.bonusCardUsed = true;
      ann.gameId = chosenGameId;
      const totalP = st.seatOrder.length;
      if (chosenGameId === 'drawing-challenge') {
        const limits = getDrawingPlayerLimits(totalP);
        if (totalP <= 5) {
          ann.mode = '1v1';
          ann.participantIds = ann.participantIds.slice(0, 2);
        } else {
          ann.mode = 'brawl';
          const targetCount =
            limits.min === limits.max ? limits.max : Math.random() > 0.5 ? limits.max : limits.min;
          if (ann.participantIds.length < limits.min) {
            ann.participantIds = selectBrawlParticipants(st, targetCount, ann.attackerId);
          } else if (ann.participantIds.length > limits.max) {
            ann.participantIds = ann.participantIds.slice(0, limits.max);
          }
        }
      } else if (ann.mode === 'brawl') {
        if (chosenGameId === 'shake-off') {
          const eligible = st.seatOrder.filter((id) => id === ann.attackerId || st.players[id]?.groupAvoidPingsLeft <= 0);
          ann.participantIds = eligible.length >= 2 ? eligible : [...st.seatOrder];
        } else if (ann.participantIds.length > 4) {
          ann.participantIds = ann.participantIds.slice(0, 4);
        }
      }
      const meta = MINI_GAMES[chosenGameId];
      const pickedRuleClip = `rules-${chosenGameId}`;
      ann.historyLog.push(`🎯 ${player.name} played PICK THE GAME and chose ${meta.name}!`);
      this.logEvent(`🎯 ${player.name} hand-picked ${meta.name}!`);
      this.saySanta(
        `Power move! Player ${player.playerNumber} (${player.name}) used Pick the Game! ${meta.name}! ${meta.instructions}`,
        'dramatic',
        [playerClipId(player.playerNumber), 'card-pick-game', pickedRuleClip]
      );
    }

    ann.pausedByPlayerId = null;
    ann.pausedCardId = null;
    ann.countdownSeconds = Math.max(ann.countdownSeconds, 4);
    this.broadcastState();
  }

  // ===================== MINI-GAME ENGINE =====================

  private launchMiniGame() {
    const st = this.stateData!;
    const ann = st.announcement;
    if (!ann) return;

    this.clearTimers();
    const meta = MINI_GAMES[ann.gameId];
    const now = Date.now();

    if (!st.practiceMode) {
      this.miniGamePlayCounts[ann.gameId] = (this.miniGamePlayCounts[ann.gameId] || 0) + 1;
      this.lastMiniGameId = ann.gameId;
    }

    // Update fair-play participation counter
    for (const pid of ann.participantIds) {
      if (st.players[pid]) st.players[pid].miniGameCount += 1;
    }

    const scores: Record<string, number> = {};
    const eliminated: Record<string, boolean> = {};
    const finished: Record<string, boolean> = {};
    const statusText: Record<string, string> = {};
    for (const pid of ann.participantIds) {
      scores[pid] = 0;
      eliminated[pid] = false;
      finished[pid] = false;
      statusText[pid] = 'Playing...';
    }

    const mg: MiniGameState = {
      mode: ann.mode,
      gameId: ann.gameId,
      participantIds: [...ann.participantIds],
      startedAt: now,
      endsAt: now + 60000, // Unlocked Start Screen window; exact gameDurationMs starts after 3-2-1!
      stage: 'playing',
      introStage: 'ready',
      readyPlayerIds: [],
      gameDurationMs: meta.durationSec * 1000,
      saboteurUserId: ann.saboteurUserId,
      saboteurEffect: ann.saboteurEffect,
      saboteurEndsAt: 0,
      scores,
      eliminated,
      finished,
      statusText,
      seed: Math.floor(Math.random() * 100000),
      submissions: {},
      votes: {},
      winnerId: null,
      loserIds: [],
    };

    mg.participantIds.forEach((id) => {
      mg.statusText[id] = 'Press Start...';
    });

    // Game-specific initialization
    if (mg.gameId === 'quick-draw') {
      mg.quickDrawStage = 'ready';
      mg.quickDrawReactionMs = {};
    } else if (mg.gameId === 'present-stacker') {
      mg.stackerHeights = {};
      mg.stackerBoxes = {};
      mg.participantIds.forEach((id) => {
        mg.stackerHeights![id] = 0;
        mg.stackerBoxes![id] = 0;
      });
    } else if (mg.gameId === 'rps') {
      const wins: Record<string, number> = {};
      mg.participantIds.forEach((id) => (wins[id] = 0));
      mg.rps = {
        wins,
        targetWins: 2,
        currentRound: {
          roundNum: 1,
          choices: {},
          resolved: false,
          roundWinners: [],
          winningChoice: null,
          losingChoice: null,
          roundDurationMs: 6000,
        },
      };
    } else if (mg.gameId === 'drawing-challenge') {
      mg.prompt = pickRandom(DRAWING_WORDS);
    } else if (mg.gameId === 'naughty-pitch') {
      const shuffled = shuffleArray([...BAD_GIFT_PITCHES]);
      mg.bluffPrompts = {};
      mg.participantIds.forEach((id, i) => {
        mg.bluffPrompts![id] = shuffled[i % shuffled.length];
        mg.submissions[id] = shuffled[i % shuffled.length];
      });
    } else if (mg.gameId === 'carol-mashup') {
      mg.prompt = pickRandom(CAROL_MASHUPS);
    } else if (mg.gameId === 'grinch-bluff') {
      const pair = pickRandom(GRINCH_BLUFF_PAIRS);
      const realId = pickRandom(mg.participantIds);
      mg.bluffRealPlayerId = realId;
      mg.bluffPrompts = {};
      let fakeIdx = 0;
      mg.participantIds.forEach((id) => {
        const text = id === realId ? pair.real : pair.fakes[fakeIdx++ % pair.fakes.length];
        mg.bluffPrompts![id] = text;
        mg.submissions[id] = text;
      });
    } else if (mg.gameId === 'holiday-trivia') {
      const pickedQuestions = shuffleArray([...HOLIDAY_TRIVIA]).slice(0, 5);
      mg.trivia = {
        phase: 'question',
        phaseDurationMs: 15000,
        roundNum: 1,
        totalRounds: 5,
        questions: pickedQuestions,
        answers: {},
        lastRoundResults: {},
        tiedPlayerIds: [],
        diceRolls: {},
        diceRound: 1,
      };
    } else if (mg.gameId === 'majority-rules') {
      const allIndices = MAJORITY_RULES_PROMPTS.map((_, idx) => idx);
      const pickedIndices = shuffleArray(allIndices).slice(0, 5);
      const pickedPrompts = pickedIndices.map((idx) => MAJORITY_RULES_PROMPTS[idx]);
      const answersByPlayer: Record<string, string[]> = {};
      const answeredCounts: Record<string, number> = {};
      const playerQuestionOrders: Record<string, number[]> = {};
      const previousScores: Record<string, number> = {};
      mg.participantIds.forEach((id) => {
        answersByPlayer[id] = ['', '', '', '', ''];
        answeredCounts[id] = 0;
        playerQuestionOrders[id] = shuffleArray([0, 1, 2, 3, 4]);
        previousScores[id] = 0;
      });
      mg.funniestElf = {
        phase: 'answering',
        phaseDurationMs: 30000,
        questions: pickedPrompts,
        promptIndices: pickedIndices,
        playerQuestionOrders,
        answersByPlayer,
        answeredCounts,
        currentVoteQuestionIdx: 0,
        currentVoteOrder: [],
        scoreboardOrder: shuffleArray([...mg.participantIds]),
        currentVotes: {},
        lastQuestionVoteCounts: {},
        previousScores,
      };
    } else if (mg.gameId === 'phone-simon') {
      mg.simon = {
        currentCommand: null,
        commandHistory: 0,
        responded: {},
      };
    } else if (mg.gameId === 'pass-defuse') {
      mg.reindeerRace = this.createReindeerRaceState(mg.participantIds);
    } else if (mg.gameId === 'naughty-memory') {
      mg.memory = this.createNaughtyMemoryState(mg.participantIds);
    }

    st.phase = 'minigame';
    st.miniGame = mg;
    st.announcement = null;
    if (st.practiceMode) {
      if (mg.gameId === 'santa-toss') {
        this.saySanta(
          `Present Toss! Pull back the slingshot next to my sleigh and use the white dotted line to aim at the glowing green chimney! Judge how far back to pull to drop each gift in, and build a streak for bonus points!`,
          'jolly',
          ['rules-santa-toss']
        );
      } else if (mg.gameId === 'rps') {
        this.saySanta(
          `Elf, Reindeer, Candy Cane! Remember: Elf rides the Reindeer, Reindeer eats the Candy Cane, and Candy Cane puts the Elf into a sugar crash! First to two wins takes the showdown!`,
          'jolly',
          ['rules-rps']
        );
      } else if (mg.gameId === 'present-stacker') {
        this.saySanta(
          `Gift Stacker! Tap Drop to release heavy presents from the moving crane! Hold the white shimmery finish line for one and a half seconds, or stack the highest gift in twenty-five seconds to win!`,
          'jolly',
          ['rules-present-stacker']
        );
      } else if (mg.gameId === 'quick-draw') {
        this.saySanta(
          `Santa Quick Draw! Hold steady on the red flag, then smash Stop the instant Santa raises the green flag!`,
          'jolly',
          ['rules-quick-draw']
        );
      } else if (mg.gameId === 'elf-assembly') {
        this.saySanta(
          `Elf Assembly Line! Drag each colored present into its matching chute, and flick black packages off the side before thirty seconds of conveyor mayhem runs out!`,
          'jolly',
          ['rules-elf-assembly']
        );
      } else if (mg.gameId === 'shake-off') {
        this.saySanta(
          `The Shake Off! Shake your phone side to side as fast as you can to ring your Christmas bell! Highest number of rings in fifteen seconds wins!`,
          'jolly',
          ['rules-shake-off']
        );
      } else if (mg.gameId === 'snowball-sniper') {
        this.saySanta(
          `Snowball Sniper! Tap the green monsters in the windows for five points, spare the elves and reindeer, and get ready for an all-out monster blitz in the final five seconds!`,
          'jolly',
          ['rules-snowball-sniper']
        );
      } else if (mg.gameId === 'drawing-challenge') {
        this.saySanta(
          `Christmas Draw It! Use the six holiday colors to sketch the secret Christmas scene on your phone! When time is up, everyone votes anonymously on the TV to crown the best artist!`,
          'jolly',
          ['rules-drawing-challenge']
        );
      } else if (mg.gameId === 'carol-mashup') {
        this.saySanta(
          `Christmas Carol Mashup! Finish the classic holiday lyric on your phone with your funniest creative twist! When everyone is done, vote anonymously for your favorite lyric!`,
          'jolly',
          ['rules-carol-mashup']
        );
      } else if (mg.gameId === 'holiday-trivia') {
        this.saySanta(
          `Christmas Trivia! Answer five rounds of multiple choice holiday questions on your phone! Every right answer earns a point, and if there is a tie at the end, you will roll two dice to crown the winner!`,
          'jolly',
          ['rules-holiday-trivia']
        );
      } else if (mg.gameId === 'sleigh-slalom') {
        this.saySanta(
          `Snowman Sled Run! Turn your phone sideways and tilt left and right to steer your snowman down the mountain! Rack up distance and grab floating golden bells for thirty seconds, and dodge the trees and rocks so they don't slow you down!`,
          'jolly',
          ['rules-sleigh-slalom']
        );
      } else if (mg.gameId === 'majority-rules') {
        this.saySanta(
          `The Funniest Elf! Answer five mischievous Christmas questions on your phone with thirty seconds per question! Then listen as each question is read out loud and vote in twenty seconds for one hundred points a vote — highest total score wins!`,
          'jolly',
          ['rules-majority-rules']
        );
      } else if (mg.gameId === 'pass-defuse') {
        this.saySanta(
          `Reindeer Derby! Turn your phone sideways and line up at the Frost Peaks starting gate! Match the glowing symbol on the top wooden signboard using the arrow, X, circle, and triangle buttons — first reindeer to reach the end of the racetrack and cross the finish line wins!`,
          'jolly',
          ['rules-pass-defuse']
        );
      } else if (mg.gameId === 'naughty-memory') {
        this.saySanta(
          `Naughty List Memory! Memorize where the candy canes, coal, and nutcrackers are hiding before the lids close! Then place the two target symbols onto every matching box — highest accuracy wins!`,
          'jolly',
          ['rules-naughty-memory']
        );
      } else {
        this.saySanta(`Hit Start for ${meta.name}! ${meta.tagline}`, 'jolly', [`mg-${ann.gameId}`]);
      }
    }
    this.broadcastState();

    // Bots automatically hit Start after 0.9s on the Ready screen
    const botParticipants = mg.participantIds.filter((id) => st.players[id]?.isBot);
    if (botParticipants.length > 0) {
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || mg.introStage !== 'ready') return;
        const ready = new Set(mg.readyPlayerIds || []);
        for (const botId of botParticipants) {
          ready.add(botId);
          mg.statusText[botId] = 'Ready ✓';
        }
        mg.readyPlayerIds = Array.from(ready);
        if (mg.participantIds.every((id) => mg.readyPlayerIds?.includes(id))) {
          this.beginMiniGameCountdown();
        } else {
          this.broadcastState();
        }
      }, 900);
    }

    // Safety auto-ready if someone forgets to press Start for 45s
    this.botTimer = setTimeout(() => {
      if (st.phase === 'minigame' && st.miniGame === mg && mg.introStage === 'ready' && !st.pausedBy) {
        mg.readyPlayerIds = [...mg.participantIds];
        this.beginMiniGameCountdown();
      }
    }, 45000);
  }

  private beginMiniGameCountdown() {
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg || mg.introStage !== 'ready') return;

    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    const meta = MINI_GAMES[mg.gameId];

    // Universal server-stepped 3 -> 2 -> 1 -> ACTIVE so mobile clock skew NEVER skips numbers!
    mg.introStage = 'countdown';
    mg.introCountdownStep = 3;
    if (mg.gameId === 'quick-draw') {
      mg.quickDrawStage = 'countdown';
      mg.quickDrawCountdownStep = 3;
    }
    mg.endsAt = Date.now() + 60000;
    mg.participantIds.forEach((id) => {
      mg.statusText[id] = '3...';
    });
    this.broadcastState();

    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
        mg.introCountdownStep = 2;
        if (mg.gameId === 'quick-draw') mg.quickDrawCountdownStep = 2;
        mg.participantIds.forEach((id) => {
          mg.statusText[id] = '2...';
        });
        this.broadcastState();
      }, 1000)
    );

    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
        mg.introCountdownStep = 1;
        if (mg.gameId === 'quick-draw') mg.quickDrawCountdownStep = 1;
        mg.participantIds.forEach((id) => {
          mg.statusText[id] = '1...';
        });
        this.broadcastState();
      }, 2000)
    );

    // At 3000ms (0!): Countdown clears and active gameplay begins!
    const redHoldMs = 2000 + Math.floor(Math.random() * 3600);
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
        const activeNow = Date.now();
        const durationMs = mg.gameDurationMs || meta.durationSec * 1000;
        // Add +500ms server transit grace so phones run exact `durationMs`, lock inputs at 0:00,
        // and flush their final hit/shake over mobile WebSocket BEFORE resolveMiniGame() freezes scores!
        const transitGraceMs = [
          'santa-toss',
          'shake-off',
          'snowball-sniper',
          'elf-assembly',
          'present-stacker',
          'sleigh-slalom',
        ].includes(mg.gameId)
          ? 500
          : 0;
        mg.introStage = 'active';
        mg.introCountdownStep = 0;
        mg.startedAt = activeNow;
        mg.endsAt = activeNow + durationMs + transitGraceMs;
        mg.saboteurEndsAt = mg.saboteurEffect ? activeNow + 5500 : 0;

        if (mg.gameId === 'quick-draw') {
          mg.quickDrawStage = 'red';
          mg.quickDrawCountdownStep = 0;
          mg.endsAt = activeNow + redHoldMs + 4000;
          mg.participantIds.forEach((id) => {
            if (!mg.finished[id]) mg.statusText[id] = 'Waiting for Green...';
          });
          this.broadcastState();
          return;
        }

        mg.participantIds.forEach((id) => {
          if (!mg.finished[id]) mg.statusText[id] = 'Playing...';
        });
        this.broadcastState();

        if (mg.gameId === 'naughty-memory' && mg.memory) {
          this.startNaughtyMemoryFlow(mg);
          return;
        }

        if (mg.gameId === 'rps' && mg.rps) {
          mg.endsAt = activeNow + 180000;
          this.beginRPSRound(mg, 1);
          return;
        }

        if (mg.gameId === 'holiday-trivia' && mg.trivia) {
          mg.endsAt = activeNow + 180000;
          this.beginTriviaRound(mg, 1);
          return;
        }

        if (mg.gameId === 'majority-rules' && mg.funniestElf) {
          mg.endsAt = activeNow + 360000;
          this.beginFunniestElfFlow(mg);
          return;
        }

        // Start active bots + game loop timers now that 3-2-1 finished!
        this.scheduleBotMiniGamePlay(mg);
        if (mg.gameId === 'phone-simon') {
          this.startSimonLoop();
        } else {
          this.startStandardMiniGameTimer();
        }
      }, 3000)
    );

    // For Santa Quick Draw: after random Red hold, Santa drops Red and raises GREEN!
    if (mg.gameId === 'quick-draw') {
      this.quickDrawTimers.push(
        setTimeout(() => {
          if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
          const greenNow = Date.now();
          mg.quickDrawStage = 'green';
          mg.quickDrawGreenAt = greenNow;
          mg.endsAt = greenNow + 3200;
          mg.participantIds.forEach((id) => {
            if (!mg.finished[id]) mg.statusText[id] = 'GREEN! TAP STOP!';
          });
          this.broadcastState();
          this.startStandardMiniGameTimer();

          const botIds = mg.participantIds.filter((id) => st.players[id]?.isBot);
          for (const botId of botIds) {
            const botReaction = 265 + Math.floor(Math.random() * 320);
            this.quickDrawTimers.push(
              setTimeout(() => {
                if (
                  st.phase !== 'minigame' ||
                  st.miniGame !== mg ||
                  mg.stage !== 'playing' ||
                  mg.finished[botId]
                ) {
                  return;
                }
                mg.quickDrawReactionMs = { ...(mg.quickDrawReactionMs || {}), [botId]: botReaction };
                mg.scores[botId] = Math.max(1, 10000 - botReaction);
                mg.finished[botId] = true;
                mg.statusText[botId] = `${botReaction} ms ⚡`;
                if (mg.participantIds.every((id) => mg.finished[id])) {
                  this.resolveMiniGame();
                } else {
                  this.broadcastState();
                }
              }, botReaction)
            );
          }
        }, 3000 + redHoldMs)
      );
    }
  }

  private createReindeerRaceState(participantIds: string[]): ReindeerRaceState {
    const symbols: ReindeerSymbol[] = ['left', 'down', 'up', 'right', 'x', 'circle', 'triangle'];
    const targetPresses = 50;
    const sequence: ReindeerSymbol[] = [];
    for (let i = 0; i < targetPresses; i++) {
      // Avoid 3 identical symbols in a row while keeping crisp variety across all 7 buttons!
      let pool = symbols;
      if (i >= 2 && sequence[i - 1] === sequence[i - 2]) {
        pool = symbols.filter((s) => s !== sequence[i - 1]);
      }
      sequence.push(pickRandom(pool));
    }
    const progress: Record<string, number> = {};
    participantIds.forEach((pid) => {
      progress[pid] = 0;
    });
    return {
      targetPresses,
      sequence,
      progress,
      finishTimesMs: {},
    };
  }

  private createDefuseState(participantIds: string[]): DefuseState {
    const shuffled = shuffleArray([...participantIds]);
    const holderId = shuffled[0];
    const readerIds = shuffled.slice(1);
    const wireColors = shuffleArray(['RED', 'GREEN', 'GOLD']);
    const correctWireIndex = Math.floor(Math.random() * 3);
    const correctColor = wireColors[correctWireIndex];
    const wrongColors = wireColors.filter((_, i) => i !== correctWireIndex);

    const manualClues: Record<string, string[]> = {};
    if (readerIds[0]) {
      manualClues[readerIds[0]] = [
        `RULE A: NEVER cut the ${wrongColors[0]} wire — it triggers instant tinsel blast!`,
        `RULE B: The safe wire is NOT position #${wireColors.indexOf(wrongColors[0]) + 1}.`,
      ];
    }
    if (readerIds[1]) {
      manualClues[readerIds[1]] = [
        `RULE C: NEVER cut the ${wrongColors[1]} wire — Santa will be furious!`,
        `RULE D: Safe wire starts with the letter "${correctColor[0]}"!`,
      ];
    } else if (readerIds[0]) {
      manualClues[readerIds[0]].push(`RULE C: Safe wire starts with "${correctColor[0]}"!`);
    }

    return {
      holderId,
      readerIds,
      wireColors,
      correctWireIndex,
      manualClues,
      cutWireIndex: null,
      defused: null,
      explosionStage: 'none',
      targetPicks: {},
      tiedPlayerIds: [],
      diceRolls: {},
      claimOrder: [],
      claimedGifts: {},
      remainingTargets: [...participantIds],
      activeClaimerId: null,
    };
  }

  // ===================== NAUGHTY LIST MEMORY (16-BOX REVEAL + 2-DICE TIEBREAKER) =====================

  private createNaughtyMemoryState(participantIds: string[]): NaughtyMemoryState {
    const allItems: NaughtyMemoryItem[] = shuffleArray(['nutcracker', 'coal', 'candy']);
    const counts = [6, 5, 5];
    const pool: NaughtyMemoryItem[] = [];
    allItems.forEach((it, idx) => {
      for (let c = 0; c < counts[idx]; c++) pool.push(it);
    });
    const items = shuffleArray(pool);

    const baseColors: NaughtyMemoryBoxColor[] = [
      'red', 'red', 'red', 'red',
      'green', 'green', 'green', 'green',
      'white', 'white', 'white', 'white',
      'blue', 'blue', 'blue', 'blue',
    ];
    const boxColors = shuffleArray(baseColors);

    const targetPool = shuffleArray<NaughtyMemoryItem>(['nutcracker', 'coal', 'candy']);
    const targetItems: [NaughtyMemoryItem, NaughtyMemoryItem] = [targetPool[0], targetPool[1]];

    const placements: Record<string, Record<number, NaughtyMemoryItem>> = {};
    const guessedDone: Record<string, boolean> = {};
    participantIds.forEach((pid) => {
      placements[pid] = {};
      guessedDone[pid] = false;
    });

    return {
      phase: 'closed-intro',
      phaseDurationMs: 900,
      items,
      boxColors,
      targetItems,
      placements,
      guessedDone,
      percentages: {},
      correctCounts: {},
      wrongCounts: {},
      tiedPlayerIds: [],
      diceRolls: {},
      diceRound: 1,
    };
  }

  private startNaughtyMemoryFlow(mg: MiniGameState) {
    const st = this.stateData!;
    const mem = mg.memory;
    if (!mem) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    // 1. Boxes start closed (0.9s), then lids lift off!
    mem.phase = 'closed-intro';
    mem.phaseDurationMs = 900;
    mg.endsAt = Date.now() + 90000;
    mg.participantIds.forEach((id) => {
      mg.statusText[id] = 'Opening Boxes…';
    });
    this.broadcastState();

    // 2. At 0.9s: Lids remove to reveal all 16 items for 10 seconds!
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.memory) return;
        mem.phase = 'memorize';
        mem.phaseDurationMs = 10000;
        mg.participantIds.forEach((id) => {
          mg.statusText[id] = 'Memorizing…';
        });
        this.broadcastState();
      }, 900)
    );

    // 3. After 10s (at 10.9s): Lids place themselves back on the boxes! Hold 3s with NO timer!
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.memory) return;
        mem.phase = 'lids-closing';
        mem.phaseDurationMs = 3000;
        mg.participantIds.forEach((id) => {
          mg.statusText[id] = 'Lids Closing…';
        });
        this.broadcastState();
      }, 10900)
    );

    // 4. After 3s (at 13.9s): 2 Target Symbols appear at the top! 20s Guessing Phase!
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.memory) return;
        mem.phase = 'guessing';
        mem.phaseDurationMs = 20000;
        mg.participantIds.forEach((id) => {
          mg.statusText[id] = 'Labeling Boxes…';
        });
        this.broadcastState();

        // Bots simulate realistic human memory recall during the 20s guessing window!
        const botIds = mg.participantIds.filter((id) => st.players[id]?.isBot);
        const targetSet = new Set(mem.targetItems);
        for (const botId of botIds) {
          const delayMs = 7500 + Math.floor(Math.random() * 7500);
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (
                st.phase !== 'minigame' ||
                st.miniGame !== mg ||
                mg.memory?.phase !== 'guessing' ||
                mem.guessedDone[botId]
              ) {
                return;
              }
              const botPlacements: Record<number, NaughtyMemoryItem> = {};
              const recallRate = 0.66 + Math.random() * 0.24; // ~66%–90% recall
              for (let idx = 0; idx < 16; idx++) {
                const actual = mem.items[idx];
                if (targetSet.has(actual)) {
                  if (Math.random() < recallRate) {
                    botPlacements[idx] = actual;
                  } else if (Math.random() < 0.16) {
                    botPlacements[idx] =
                      actual === mem.targetItems[0] ? mem.targetItems[1] : mem.targetItems[0];
                  }
                } else if (Math.random() < 0.12) {
                  botPlacements[idx] = pickRandom(mem.targetItems);
                }
              }
              mem.placements[botId] = botPlacements;
              mem.guessedDone[botId] = true;
              mg.statusText[botId] = `Locked In! ✓ (${Object.keys(botPlacements).length})`;
              if (mg.participantIds.every((id) => mem.guessedDone[id])) {
                this.enterNaughtyMemoryReveal();
              } else {
                this.broadcastState();
              }
            }, delayMs)
          );
        }

        // 20s + 450ms mobile transit grace -> lock guessing & reveal placed symbols!
        this.quickDrawTimers.push(
          setTimeout(() => {
            if (st.phase !== 'minigame' || st.miniGame !== mg || mg.memory?.phase !== 'guessing') {
              return;
            }
            this.enterNaughtyMemoryReveal();
          }, 20450)
        );
      }, 13900)
    );
  }

  private enterNaughtyMemoryReveal() {
    const st = this.stateData!;
    const mg = st.miniGame;
    const mem = mg?.memory;
    if (!mg || !mem || (mem.phase !== 'guessing' && mem.phase !== 'lids-closing')) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    // Grade ALL 16 boxes out of 16:
    // - Target boxes (items in targetItems): right if player placed the exact matching symbol; wrong if wrong symbol or left blank.
    // - Non-target boxes (the 3rd item): right if player left the box blank; wrong if player placed a symbol on it!
    const targetSet = new Set(mem.targetItems);

    for (const pid of mg.participantIds) {
      const pl = mem.placements[pid] || {};
      let right = 0;
      let wrong = 0;
      for (let idx = 0; idx < 16; idx++) {
        const actual = mem.items[idx];
        const placed = pl[idx];
        const shouldHaveSymbol = targetSet.has(actual);
        if (shouldHaveSymbol) {
          if (placed === actual) {
            right += 1;
          } else {
            wrong += 1;
          }
        } else {
          if (!placed) {
            right += 1;
          } else {
            wrong += 1;
          }
        }
      }
      const pct = Math.round((right / 16) * 100);
      mem.correctCounts[pid] = right;
      mem.wrongCounts[pid] = wrong;
      mem.percentages[pid] = pct;
      mg.scores[pid] = pct;
      mg.statusText[pid] = `${pct}% (${right}/16 boxes)`;
    }

    // Stage 1 of Reveal (2.3s): Show every symbol placed on each player's closed boxes!
    mem.phase = 'reveal-placed';
    mem.phaseDurationMs = 2300;
    this.broadcastState();

    // Stage 2 of Reveal (after 2.3s, held for 3.8s): Symbols glow GREEN (right) or RED (wrong) + show %!
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.memory) return;
        mem.phase = 'reveal-graded';
        mem.phaseDurationMs = 3800;
        this.broadcastState();

        this.quickDrawTimers.push(
          setTimeout(() => {
            if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.memory) return;
            const maxPct = Math.max(...mg.participantIds.map((id) => mem.percentages[id] ?? 0));
            const top = mg.participantIds.filter((id) => (mem.percentages[id] ?? 0) === maxPct);
            if (top.length === 1) {
              this.resolveMiniGame(top[0]);
            } else {
              this.startNaughtyMemoryDiceTiebreak(top, maxPct);
            }
          }, 3800)
        );
      }, 2300)
    );
  }

  private startNaughtyMemoryDiceTiebreak(tiedIds: string[], tiedPct: number) {
    const st = this.stateData!;
    const mg = st.miniGame;
    const mem = mg?.memory;
    if (!mg || !mem) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    mem.phase = 'dice-tiebreak';
    mem.phaseDurationMs = 15000;
    mem.tiedPlayerIds = [...tiedIds];
    mem.diceRolls = {};
    this.saySanta(
      `Dead heat at ${tiedPct} percent! Tied players — tap your screen to roll two holiday dice! Highest roll wins!`,
      'dramatic',
      ['mg-defuse-tie']
    );
    this.broadcastState();

    // Bots in tiebreaker roll after 1.5s
    this.scheduleNaughtyMemoryBotDice(mg);
  }

  private scheduleNaughtyMemoryBotDice(mg: MiniGameState) {
    const st = this.stateData!;
    const mem = mg.memory;
    if (!mem) return;

    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || mg.memory?.phase !== 'dice-tiebreak') {
          return;
        }
        let rolledAny = false;
        for (const pid of mem.tiedPlayerIds) {
          if (st.players[pid]?.isBot && !mem.diceRolls[pid]) {
            mem.diceRolls[pid] = [
              1 + Math.floor(Math.random() * 6),
              1 + Math.floor(Math.random() * 6),
            ];
            rolledAny = true;
          }
        }
        if (rolledAny) {
          this.checkNaughtyMemoryDiceRolls();
          this.broadcastState();
        }
      }, 1500)
    );

    // 15s safety fallback if a human player forgets to tap
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || mg.memory?.phase !== 'dice-tiebreak') {
          return;
        }
        for (const pid of mem.tiedPlayerIds) {
          if (!mem.diceRolls[pid]) {
            mem.diceRolls[pid] = [
              1 + Math.floor(Math.random() * 6),
              1 + Math.floor(Math.random() * 6),
            ];
          }
        }
        this.checkNaughtyMemoryDiceRolls();
        this.broadcastState();
      }, 15000)
    );
  }

  private checkNaughtyMemoryDiceRolls() {
    const st = this.stateData!;
    const mg = st.miniGame;
    const mem = mg?.memory;
    if (!mg || !mem || mem.phase !== 'dice-tiebreak') return;
    if (!mem.tiedPlayerIds.every((id) => mem.diceRolls[id])) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    // Hold 2.4s so everyone sees the 3D dice land & total up before resolving (or re-rolling on a double tie!)
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || mg.memory?.phase !== 'dice-tiebreak') {
          return;
        }
        const sums: Record<string, number> = {};
        for (const pid of mem.tiedPlayerIds) {
          const r = mem.diceRolls[pid] || [1, 1];
          sums[pid] = r[0] + r[1];
        }
        const maxSum = Math.max(...Object.values(sums));
        const winners = mem.tiedPlayerIds.filter((id) => sums[id] === maxSum);

        if (winners.length === 1) {
          const champ = winners[0];
          mg.statusText[champ] = `${mem.percentages[champ] ?? 0}% · 🎲 ${maxSum} Wins!`;
          this.resolveMiniGame(champ);
        } else {
          // Tied on the dice roll too! Roll again!
          mem.diceRound += 1;
          mem.tiedPlayerIds = winners;
          mem.diceRolls = {};
          this.broadcastState();
          this.scheduleNaughtyMemoryBotDice(mg);
        }
      }, 2400)
    );
  }

  // ===================== CHRISTMAS TRIVIA (5 ROUNDS MULTIPLE CHOICE + 2-DICE TIEBREAKER) =====================

  private beginTriviaRound(mg: MiniGameState, roundNum: number) {
    const st = this.stateData!;
    const triv = mg.trivia;
    if (st.phase !== 'minigame' || st.miniGame !== mg || !triv) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    const questionDurationMs = 15000;
    triv.roundNum = roundNum;
    triv.phase = 'question';
    triv.phaseDurationMs = questionDurationMs;
    triv.answers = {};
    triv.lastRoundResults = {};

    const currentQ = triv.questions[roundNum - 1];
    mg.participantIds.forEach((id) => {
      mg.statusText[id] = `Q${roundNum}/${triv.totalRounds} · Thinking…`;
    });
    this.broadcastState();

    // Bots answer after 2.0s–5.2s (~62% accuracy so bots naturally get some right and some wrong!)
    for (const pid of mg.participantIds) {
      if (st.players[pid]?.isBot && currentQ) {
        const botDelay = 2000 + Math.floor(Math.random() * 3200);
        this.quickDrawTimers.push(
          setTimeout(() => {
            if (
              st.phase !== 'minigame' ||
              st.miniGame !== mg ||
              !mg.trivia ||
              mg.trivia.phase !== 'question' ||
              mg.trivia.roundNum !== roundNum ||
              mg.trivia.answers[pid] !== undefined
            ) {
              return;
            }
            const rightIdx = currentQ.correctIndex;
            const wrongChoices = [0, 1, 2, 3].filter((idx) => idx !== rightIdx);
            mg.trivia.answers[pid] =
              Math.random() < 0.62 ? rightIdx : pickRandom(wrongChoices);
            mg.statusText[pid] = 'Locked In! ✓';
            if (mg.participantIds.every((id) => mg.trivia!.answers[id] !== undefined)) {
              this.gradeTriviaRound();
            } else {
              this.broadcastState();
            }
          }, botDelay)
        );
      }
    }

    // 12-second question deadline (+400ms transit grace)
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          !mg.trivia ||
          mg.trivia.phase !== 'question' ||
          mg.trivia.roundNum !== roundNum
        ) {
          return;
        }
        for (const pid of mg.participantIds) {
          if (mg.trivia.answers[pid] === undefined) {
            mg.trivia.answers[pid] = -1; // Timed out -> counts as wrong!
          }
        }
        this.gradeTriviaRound();
      }, questionDurationMs + 400)
    );
  }

  private gradeTriviaRound() {
    const st = this.stateData!;
    const mg = st.miniGame;
    const triv = mg?.trivia;
    if (!mg || !triv || triv.phase !== 'question') return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    const currentQ = triv.questions[triv.roundNum - 1];
    const rightIdx = currentQ ? currentQ.correctIndex : 0;

    triv.phase = 'reveal';
    triv.phaseDurationMs = 3400;
    triv.lastRoundResults = {};

    for (const pid of mg.participantIds) {
      const picked = triv.answers[pid];
      const isRight = picked === rightIdx;
      triv.lastRoundResults[pid] = isRight ? 'right' : 'wrong';
      if (isRight) {
        mg.scores[pid] = (mg.scores[pid] || 0) + 1;
      }
      mg.statusText[pid] = isRight
        ? `✓ RIGHT! (${mg.scores[pid]} pts)`
        : `✗ WRONG (${mg.scores[pid]} pts)`;
    }
    this.broadcastState();

    const completedRound = triv.roundNum;
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.trivia) return;
        if (completedRound < triv.totalRounds) {
          this.beginTriviaRound(mg, completedRound + 1);
          return;
        }

        // All 5 questions completed! Check for sole winner vs 2-dice tiebreaker!
        const maxScore = Math.max(...mg.participantIds.map((id) => mg.scores[id] ?? 0));
        const top = mg.participantIds.filter((id) => (mg.scores[id] ?? 0) === maxScore);
        if (top.length === 1) {
          this.resolveMiniGame(top[0]);
        } else {
          this.startTriviaDiceTiebreak(top, maxScore);
        }
      }, 3400)
    );
  }

  private startTriviaDiceTiebreak(tiedIds: string[], tiedScore: number) {
    const st = this.stateData!;
    const mg = st.miniGame;
    const triv = mg?.trivia;
    if (!mg || !triv) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    triv.phase = 'dice-tiebreak';
    triv.phaseDurationMs = 15000;
    triv.tiedPlayerIds = [...tiedIds];
    triv.diceRolls = {};
    this.saySanta(
      `Tied at ${tiedScore} out of 5! Tied players — tap your screen to roll two holiday dice! Highest roll wins!`,
      'dramatic',
      ['mg-defuse-tie']
    );
    this.broadcastState();
    this.scheduleTriviaBotDice(mg);
  }

  private scheduleTriviaBotDice(mg: MiniGameState) {
    const st = this.stateData!;
    const triv = mg.trivia;
    if (!triv) return;

    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          mg.trivia?.phase !== 'dice-tiebreak'
        ) {
          return;
        }
        let rolledAny = false;
        for (const pid of triv.tiedPlayerIds) {
          if (st.players[pid]?.isBot && !triv.diceRolls[pid]) {
            triv.diceRolls[pid] = [
              1 + Math.floor(Math.random() * 6),
              1 + Math.floor(Math.random() * 6),
            ];
            rolledAny = true;
          }
        }
        if (rolledAny) {
          this.checkTriviaDiceRolls();
          this.broadcastState();
        }
      }, 1500)
    );

    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          mg.trivia?.phase !== 'dice-tiebreak'
        ) {
          return;
        }
        for (const pid of triv.tiedPlayerIds) {
          if (!triv.diceRolls[pid]) {
            triv.diceRolls[pid] = [
              1 + Math.floor(Math.random() * 6),
              1 + Math.floor(Math.random() * 6),
            ];
          }
        }
        this.checkTriviaDiceRolls();
        this.broadcastState();
      }, 15000)
    );
  }

  private checkTriviaDiceRolls() {
    const st = this.stateData!;
    const mg = st.miniGame;
    const triv = mg?.trivia;
    if (!mg || !triv || triv.phase !== 'dice-tiebreak') return;
    if (!triv.tiedPlayerIds.every((id) => triv.diceRolls[id])) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          mg.trivia?.phase !== 'dice-tiebreak'
        ) {
          return;
        }
        const sums: Record<string, number> = {};
        for (const pid of triv.tiedPlayerIds) {
          const r = triv.diceRolls[pid] || [1, 1];
          sums[pid] = r[0] + r[1];
        }
        const maxSum = Math.max(...Object.values(sums));
        const winners = triv.tiedPlayerIds.filter((id) => sums[id] === maxSum);

        if (winners.length === 1) {
          const champ = winners[0];
          mg.statusText[champ] = `${mg.scores[champ] ?? 0}/5 · 🎲 ${maxSum} Wins!`;
          this.resolveMiniGame(champ);
        } else {
          triv.diceRound += 1;
          triv.tiedPlayerIds = winners;
          triv.diceRolls = {};
          this.broadcastState();
          this.scheduleTriviaBotDice(mg);
        }
      }, 2500)
    );
  }

  private startStandardMiniGameTimer() {
    this.clearTimers();
    this.tickTimer = setInterval(() => {
      const st = this.stateData!;
      const mg = st.miniGame;
      if (st.phase !== 'minigame' || !mg) {
        this.clearTimers();
        return;
      }
      const now = Date.now();
      if (mg.gameId === 'pass-defuse' && mg.defuse && mg.defuse.defused === null && now >= mg.endsAt) {
        this.triggerDefuseExplosion();
        return;
      }
      if (mg.stage === 'playing' && now >= mg.endsAt) {
        if (['drawing-challenge', 'naughty-pitch', 'carol-mashup', 'grinch-bluff', 'majority-rules'].includes(mg.gameId)) {
          this.enterVotingStage();
          this.broadcastState();
        } else if (mg.gameId !== 'pass-defuse') {
          this.resolveMiniGame();
        }
      } else if (mg.stage === 'voting' && now >= mg.endsAt) {
        this.resolveMiniGame();
      }
    }, 350);
  }

  private startSimonLoop() {
    this.clearTimers();
    const commands: Array<{ text: string; action: SimonCommand['expectedAction'] }> = [
      { text: 'TAP BLUE', action: 'tap-blue' },
      { text: 'TAP RED', action: 'tap-red' },
      { text: 'TAP GREEN', action: 'tap-green' },
      { text: 'SWIPE UP', action: 'swipe-up' },
      { text: "DON'T TAP RED", action: 'dont-tap' },
    ];

    const issueNext = () => {
      const st = this.stateData!;
      const mg = st.miniGame;
      if (st.phase !== 'minigame' || !mg?.simon) {
        this.clearTimers();
        return;
      }

      // Grade previous command
      const prev = mg.simon.currentCommand;
      if (prev) {
        for (const pid of mg.participantIds) {
          if (mg.eliminated[pid]) continue;
          const didRespond = !!mg.simon.responded[pid];
          if (prev.simonSays && prev.expectedAction !== 'dont-tap' && !didRespond) {
            mg.eliminated[pid] = true;
            mg.finished[pid] = true;
            mg.statusText[pid] = 'TOO SLOW! ❌';
          } else if ((!prev.simonSays || prev.expectedAction === 'dont-tap') && !didRespond) {
            mg.scores[pid] = (mg.scores[pid] || 0) + 75;
            mg.statusText[pid] = `SMART HOLD ✓ (${mg.scores[pid]})`;
          }
        }
        const alive = mg.participantIds.filter((id) => !mg.eliminated[id]);
        if (alive.length <= 1 || mg.simon.commandHistory >= 10) {
          this.resolveMiniGame(alive[0]);
          return;
        }
      }

      const pick = pickRandom(commands);
      const simonSays = Math.random() > 0.3;
      const idx = mg.simon.commandHistory + 1;
      mg.simon.commandHistory = idx;
      mg.simon.responded = {};
      mg.simon.currentCommand = {
        index: idx,
        simonSays,
        text: simonSays ? `SIMON SAYS: ${pick.text}!` : `${pick.text}!`,
        expectedAction: pick.action,
        issuedAt: Date.now(),
      };

      // Bots react to Simon
      for (const pid of mg.participantIds) {
        if (st.players[pid]?.isBot && !mg.eliminated[pid]) {
          const botSmart = Math.random() > 0.22;
          if (simonSays && pick.action !== 'dont-tap' && botSmart) {
            mg.simon.responded[pid] = true;
            mg.scores[pid] = (mg.scores[pid] || 0) + 100;
            mg.statusText[pid] = `SAFE ✓ (${mg.scores[pid]})`;
          } else if ((!simonSays || pick.action === 'dont-tap') && !botSmart) {
            mg.simon.responded[pid] = true;
            mg.eliminated[pid] = true;
            mg.finished[pid] = true;
            mg.statusText[pid] = 'FOOLED! ❌';
          }
        }
      }

      this.broadcastState();
    };

    issueNext();
    this.tickTimer = setInterval(issueNext, 2400);
  }

  private beginRPSRound(mg: MiniGameState, roundNum: number) {
    const st = this.stateData!;
    if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.rps) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    const roundDurationMs = 6000;
    mg.rps.currentRound = {
      roundNum,
      choices: {},
      resolved: false,
      roundWinners: [],
      winningChoice: null,
      losingChoice: null,
      roundDurationMs,
    };
    mg.participantIds.forEach((id) => {
      mg.statusText[id] = `Round ${roundNum} — Pick!`;
    });
    this.broadcastState();

    const rpsChoices: RPSChoice[] = ['elf', 'deer', 'candy'];

    // Bots lock in after a natural 1.1s–2.0s pause
    for (const pid of mg.participantIds) {
      if (st.players[pid]?.isBot) {
        const botDelay = 1100 + Math.floor(Math.random() * 900);
        this.quickDrawTimers.push(
          setTimeout(() => {
            if (
              st.phase !== 'minigame' ||
              st.miniGame !== mg ||
              !mg.rps ||
              mg.rps.currentRound.roundNum !== roundNum ||
              mg.rps.currentRound.resolved ||
              mg.rps.currentRound.choices[pid]
            ) {
              return;
            }
            mg.rps.currentRound.choices[pid] = pickRandom(rpsChoices);
            mg.statusText[pid] = 'Locked In! ✓';
            this.checkRPSRound();
            this.broadcastState();
          }, botDelay)
        );
      }
    }

    // 6-second pick deadline (+350ms transit buffer) so nobody ever stalls a round!
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          !mg.rps ||
          mg.rps.currentRound.roundNum !== roundNum ||
          mg.rps.currentRound.resolved
        ) {
          return;
        }
        for (const pid of mg.participantIds) {
          if (!mg.rps.currentRound.choices[pid]) {
            mg.rps.currentRound.choices[pid] = pickRandom(rpsChoices);
            mg.statusText[pid] = 'Auto-Pick ⚡';
          }
        }
        this.checkRPSRound();
        this.broadcastState();
      }, roundDurationMs + 350)
    );
  }

  private checkRPSRound() {
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg?.rps) return;
    const round = mg.rps.currentRound;
    if (round.resolved) return;
    if (!mg.participantIds.every((id) => round.choices[id])) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    round.resolved = true;
    // Elf rides Reindeer -> Reindeer eats Candy Cane -> Candy Cane sugar-crashes Elf!
    const beats: Record<RPSChoice, RPSChoice> = {
      elf: 'deer',
      deer: 'candy',
      candy: 'elf',
    };
    const roundPoints: Record<string, number> = {};
    mg.participantIds.forEach((id) => (roundPoints[id] = 0));

    let winChoice: RPSChoice | null = null;
    let loseChoice: RPSChoice | null = null;

    for (const a of mg.participantIds) {
      for (const b of mg.participantIds) {
        if (a === b) continue;
        const ca = round.choices[a];
        const cb = round.choices[b];
        if (beats[ca] === cb) {
          roundPoints[a] += 1;
          winChoice = ca;
          loseChoice = cb;
        }
      }
    }
    const maxPts = Math.max(...Object.values(roundPoints));
    const winners = maxPts > 0 ? mg.participantIds.filter((id) => roundPoints[id] === maxPts) : [];
    round.roundWinners = winners;
    round.winningChoice = winners.length > 0 ? winChoice : null;
    round.losingChoice = winners.length > 0 ? loseChoice : null;

    winners.forEach((w) => {
      mg.rps!.wins[w] = (mg.rps!.wins[w] || 0) + 1;
      mg.scores[w] = mg.rps!.wins[w];
    });
    mg.participantIds.forEach((id) => {
      const wCount = mg.rps!.wins[id] || 0;
      mg.statusText[id] = `${wCount}/${mg.rps!.targetWins} Wins`;
    });

    const champ = mg.participantIds.find((id) => mg.rps!.wins[id] >= mg.rps!.targetWins);
    const holdMs = winners.length > 0 ? 3200 : 2400;

    if (champ) {
      this.quickDrawTimers.push(
        setTimeout(() => {
          if (st.phase !== 'minigame' || st.miniGame !== mg) return;
          this.resolveMiniGame(champ);
        }, holdMs)
      );
      return;
    }

    // Launch next round after letting everyone enjoy the 3D victory / clash animation!
    const completedRoundNum = round.roundNum;
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.rps) return;
        this.beginRPSRound(mg, completedRoundNum + 1);
      }, holdMs)
    );
  }

  // ===================== THE FUNNIEST ELF (5 QUESTIONS × 20S -> VOICE READOUT -> 10S ANONYMOUS VOTE @ +100 PTS) =====================

  private shuffleDistinctOrder(ids: string[], prevOrder: string[]): string[] {
    if (ids.length <= 1) return [...ids];
    let best = shuffleArray([...ids]);
    for (let attempt = 0; attempt < 16; attempt++) {
      const candidate = shuffleArray([...ids]);
      const identical =
        prevOrder.length === candidate.length &&
        candidate.every((id, idx) => id === prevOrder[idx]);
      const sameLead = prevOrder.length > 0 && candidate[0] === prevOrder[0];
      if (!identical && (ids.length < 3 || !sameLead)) {
        return candidate;
      }
      if (!identical) {
        best = candidate;
      }
    }
    return best;
  }

  private beginFunniestElfFlow(mg: MiniGameState) {
    const st = this.stateData!;
    const elf = mg.funniestElf;
    if (!elf) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    const totalQ = elf.questions.length;
    elf.phase = 'answering';
    elf.phaseDurationMs = 30000;
    elf.scoreboardOrder = this.shuffleDistinctOrder(mg.participantIds, elf.scoreboardOrder);
    mg.participantIds.forEach((id) => {
      elf.answersByPlayer[id] = elf.answersByPlayer[id] || Array(totalQ).fill('');
      elf.answeredCounts[id] = elf.answeredCounts[id] || 0;
      mg.statusText[id] = `Answered 0/${totalQ}`;
    });
    this.broadcastState();

    const botQuipPool = shuffleArray([
      'Three raccoons in a trench coat',
      'Grandma’s radioactive 1997 fruitcake',
      'Reindeer unionized for extra carrots',
      'Santa got stuck in the Wi-Fi router',
      'Forty-seven tangled extension cords',
      'An IOU written on wrapping paper',
      'Eggnog with way too much nutmeg',
      'Socks that aggressively itch on contact',
      'Blitzen’s secret TikTok dance account',
      'A singing bass fish that never turns off',
      'Leftover Thanksgiving turkey in tinsel',
      'Mrs. Claus’s browser history',
      'Glitter that stays in the carpet until July',
      'A regifted candle from three Christmases ago',
      'Rudolph charging overtime for foglights',
      'Buddy the Elf’s maple syrup stash',
      'Coal disguised as artisanal bath bombs',
      'Uncle Bob asleep on the inflatable snowman',
      'Two batteries short of what the toy needs',
      'A gingerbread house condemned by inspectors',
      'Mariah Carey thawing out in October',
      'Five pounds of mystery fudge',
      'A mall Santa on his third espresso',
      'Wrapping paper cut with kitchen tongs',
    ]);

    let quipCursor = 0;
    const botParticipants = mg.participantIds.filter((id) => st.players[id]?.isBot);
    for (const botId of botParticipants) {
      const botOrder = elf.playerQuestionOrders[botId] || [0, 1, 2, 3, 4];
      for (let step = 0; step < totalQ; step++) {
        const canonicalQIdx = botOrder[step] ?? step;
        const answerText = botQuipPool[quipCursor++ % botQuipPool.length];
        const stepDelay = (step + 1) * (2400 + Math.floor(Math.random() * 950));
        this.quickDrawTimers.push(
          setTimeout(() => {
            if (
              st.phase !== 'minigame' ||
              st.miniGame !== mg ||
              !mg.funniestElf ||
              mg.funniestElf.phase !== 'answering'
            ) {
              return;
            }
            const curDone = mg.funniestElf.answeredCounts[botId] || 0;
            if (curDone >= totalQ) return;
            const arr = [...(mg.funniestElf.answersByPlayer[botId] || Array(totalQ).fill(''))];
            arr[canonicalQIdx] = answerText;
            mg.funniestElf.answersByPlayer[botId] = arr;
            const nextDone = curDone + 1;
            mg.funniestElf.answeredCounts[botId] = nextDone;
            mg.statusText[botId] =
              nextDone >= totalQ ? 'All 5 Done! ✓' : `Answered ${nextDone}/${totalQ}`;
            if (nextDone >= totalQ) {
              mg.finished[botId] = true;
            }
            if (
              mg.participantIds.every(
                (id) => (mg.funniestElf!.answeredCounts[id] || 0) >= totalQ
              )
            ) {
              this.beginFunniestElfQuestionReadout(mg, 0);
            } else {
              this.broadcastState();
            }
          }, stepDelay)
        );
      }
    }

    // Safety ceiling (5 * 30s + 4s mobile transit grace = 154s) in case a phone drops offline mid-round
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          !mg.funniestElf ||
          mg.funniestElf.phase !== 'answering'
        ) {
          return;
        }
        this.beginFunniestElfQuestionReadout(mg, 0);
      }, 154000)
    );
  }

  private castFunniestElfBotVotes(mg: MiniGameState) {
    const st = this.stateData!;
    const elf = mg.funniestElf;
    if (!elf) return;
    for (const pid of st.seatOrder) {
      if (st.players[pid]?.isBot && !elf.currentVotes[pid]) {
        const choices = mg.participantIds.filter((id) => id !== pid);
        elf.currentVotes[pid] = pickRandom(choices.length > 0 ? choices : mg.participantIds);
      }
    }
  }

  private beginFunniestElfQuestionReadout(mg: MiniGameState, qIdx: number) {
    const st = this.stateData!;
    const elf = mg.funniestElf;
    if (!elf) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    const totalQ = elf.questions.length;
    const fallbacks = [
      'Caught eating Santa’s cookies!',
      'Tangled in 300 fairy lights!',
      'Hiding in the wrapping paper!',
      'Blaming it on Rudolph!',
      'Bribed with hot cocoa!',
    ];
    for (const pid of mg.participantIds) {
      const arr = [...(elf.answersByPlayer[pid] || [])];
      for (let i = 0; i < totalQ; i++) {
        if (!arr[i] || !arr[i].trim()) {
          arr[i] = fallbacks[(i + pid.length) % fallbacks.length];
        }
      }
      elf.answersByPlayer[pid] = arr;
      elf.answeredCounts[pid] = totalQ;
      mg.finished[pid] = true;
    }

    // Freshly randomize BOTH the anonymous answer card order AND the displayed people order every round!
    elf.phase = 'reading-question';
    elf.currentVoteQuestionIdx = qIdx;
    elf.currentVoteOrder = this.shuffleDistinctOrder(mg.participantIds, elf.currentVoteOrder);
    elf.scoreboardOrder = this.shuffleDistinctOrder(mg.participantIds, elf.scoreboardOrder);
    elf.currentVotes = {};
    elf.lastQuestionVoteCounts = {};

    const questionText = elf.questions[qIdx] || '';
    const catalogIdx = elf.promptIndices?.[qIdx] ?? 0;
    const qNumClip = `elf-qnum-${qIdx + 1}`;
    const qVoiceClip = `elf-q-${catalogIdx}`;
    // Spoken readout duration (`Question X!` + prompt sentence + 0.45s breath before opening the 10s vote timer)
    const readoutMs = Math.max(3900, Math.min(5800, 1750 + questionText.length * 52));
    elf.phaseDurationMs = readoutMs;
    mg.endsAt = Date.now() + 300000;

    this.saySanta(`Question ${qIdx + 1}! ${questionText}`, 'jolly', [qNumClip, qVoiceClip]);
    this.broadcastState();

    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          !mg.funniestElf ||
          mg.funniestElf.phase !== 'reading-question' ||
          mg.funniestElf.currentVoteQuestionIdx !== qIdx
        ) {
          return;
        }
        this.openFunniestElfVotingWindow(mg, qIdx);
      }, readoutMs)
    );
  }

  private openFunniestElfVotingWindow(mg: MiniGameState, qIdx: number) {
    const st = this.stateData!;
    const elf = mg.funniestElf;
    if (!elf) return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    // Voice line finished -> Unlock everyone's voting + start the 20-second pick timer!
    elf.phase = 'voting-question';
    elf.currentVoteQuestionIdx = qIdx;
    elf.phaseDurationMs = 20000;
    mg.endsAt = Date.now() + 300000;

    if (qIdx === 0) {
      this.saySanta(
        'Twenty seconds on the clock — vote for the funniest answer now!',
        'jolly',
        ['elf-vote-now']
      );
    }

    this.broadcastState();

    // Bots cast non-self votes after 1.1s
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          !mg.funniestElf ||
          mg.funniestElf.phase !== 'voting-question' ||
          mg.funniestElf.currentVoteQuestionIdx !== qIdx
        ) {
          return;
        }
        this.castFunniestElfBotVotes(mg);
        const humanVoters = st.seatOrder.filter(
          (id) => st.players[id] && !st.players[id].isBot && st.players[id].connected
        );
        if (humanVoters.length === 0 || humanVoters.every((id) => Boolean(elf.currentVotes[id]))) {
          this.tallyFunniestElfQuestion(mg);
        } else {
          this.broadcastState();
        }
      }, 1100)
    );

    // Exact 20-second voting timer (+350ms mobile transit buffer)
    this.quickDrawTimers.push(
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          !mg.funniestElf ||
          mg.funniestElf.phase !== 'voting-question' ||
          mg.funniestElf.currentVoteQuestionIdx !== qIdx
        ) {
          return;
        }
        this.castFunniestElfBotVotes(mg);
        this.tallyFunniestElfQuestion(mg);
      }, 20350)
    );
  }

  private tallyFunniestElfQuestion(mg: MiniGameState) {
    const st = this.stateData!;
    const elf = mg.funniestElf;
    if (!elf || elf.phase !== 'voting-question') return;

    for (const t of this.quickDrawTimers) clearTimeout(t);
    this.quickDrawTimers = [];

    const completedIdx = elf.currentVoteQuestionIdx;
    const voteCounts: Record<string, number> = {};
    mg.participantIds.forEach((pid) => {
      voteCounts[pid] = 0;
    });
    Object.values(elf.currentVotes).forEach((targetId) => {
      if (voteCounts[targetId] !== undefined) {
        voteCounts[targetId] += 1;
      }
    });

    const prevScores: Record<string, number> = {};
    elf.lastQuestionVoteCounts = voteCounts;
    for (const pid of mg.participantIds) {
      const before = mg.scores[pid] || 0;
      prevScores[pid] = before;
      const earned = (voteCounts[pid] || 0) * 100;
      mg.scores[pid] = before + earned;
      mg.statusText[pid] = `${mg.scores[pid]} pts`;
    }
    elf.previousScores = prevScores;

    // Re-shuffle scoreboard display order on tally so seat positions never correlate with cards
    elf.scoreboardOrder = this.shuffleDistinctOrder(mg.participantIds, elf.scoreboardOrder);
    elf.phase = 'tally-question';
    elf.phaseDurationMs = 4500;
    this.broadcastState();

    this.quickDrawTimers.push(
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || !mg.funniestElf) return;
        const nextIdx = completedIdx + 1;
        if (nextIdx < elf.questions.length) {
          this.beginFunniestElfQuestionReadout(mg, nextIdx);
        } else {
          const maxScore = Math.max(...mg.participantIds.map((id) => mg.scores[id] ?? 0));
          const leaders = mg.participantIds.filter((id) => (mg.scores[id] ?? 0) === maxScore);
          this.resolveMiniGame(pickRandom(leaders));
        }
      }, 4500)
    );
  }

  private castBotVotesIfNeeded(mg: MiniGameState) {
    const st = this.stateData!;
    for (const pid of st.seatOrder) {
      if (st.players[pid]?.isBot && !mg.votes[pid]) {
        const choices = mg.participantIds.filter((id) => id !== pid);
        mg.votes[pid] = pickRandom(choices.length > 0 ? choices : mg.participantIds);
      }
    }
  }

  private enterVotingStage() {
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg || mg.stage === 'voting') return;
    mg.stage = 'voting';
    // Shuffled anonymous display order ("Drawing 1" / "Lyric 1"...)!
    // In Arcade Draw It & Carol Mashup, wait until everyone picks their favorite besides theirs; in Party Mode, 15s timer!
    const isUntimedArcadeGallery = Boolean(
      st.practiceMode && (mg.gameId === 'drawing-challenge' || mg.gameId === 'carol-mashup')
    );
    mg.votingOrder = shuffleArray([...mg.participantIds]);
    mg.votingDurationMs = isUntimedArcadeGallery ? 0 : 15000;
    mg.endsAt = Date.now() + (isUntimedArcadeGallery ? 300000 : 15000);
    this.saySanta(
      isUntimedArcadeGallery
        ? mg.gameId === 'carol-mashup'
          ? 'Time is up! Pick your favorite holiday lyric on your screen to crown the winner!'
          : 'Time is up! Pick your favorite drawing on your screen to crown the winner!'
        : 'Time is up! Everybody look at the TV and vote for the winner on your phone!',
      'jolly',
      ['mg-vote']
    );

    // Bots cast votes after 1.2s
    setTimeout(() => {
      if (st.phase !== 'minigame' || !st.miniGame || st.miniGame.stage !== 'voting') return;
      this.castBotVotesIfNeeded(st.miniGame);
      const humanVoters = st.seatOrder.filter((id) => !st.players[id].isBot && st.players[id].connected);
      if (humanVoters.length === 0 || humanVoters.every((id) => st.miniGame!.votes[id])) {
        this.resolveMiniGame();
      } else {
        this.broadcastState();
      }
    }, 1200);
  }

  // ===================== PASS THE PHONE / DEFUSE EXPLOSION =====================

  private triggerDefuseExplosion() {
    this.clearTimers();
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg?.defuse) return;
    mg.defuse.defused = false;
    mg.defuse.explosionStage = 'pick-target';
    this.logEvent('💥 BOOM! The Defuse bomb exploded! Secret gift swap picks begin!');
    this.saySanta(
      'KABOOM! The holiday bomb exploded! All three players: secretly tap which of the other two players’ gifts you want on your phone!',
      'urgent',
      ['mg-defuse-boom']
    );
    this.broadcastState();

    // Bots pick target
    setTimeout(() => {
      if (st.phase !== 'minigame' || !st.miniGame?.defuse || st.miniGame.defuse.explosionStage !== 'pick-target') return;
      for (const pid of st.miniGame.participantIds) {
        if (st.players[pid]?.isBot && !st.miniGame.defuse.targetPicks[pid]) {
          const others = st.miniGame.participantIds.filter((id) => id !== pid);
          st.miniGame.defuse.targetPicks[pid] = pickRandom(others);
        }
      }
      this.checkDefuseTargetPicks();
      this.broadcastState();
    }, 1800);
  }

  private checkDefuseTargetPicks() {
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg?.defuse) return;
    const def = mg.defuse;
    if (!mg.participantIds.every((id) => def.targetPicks[id])) return;

    // Check if all 3 selected different targets
    const chosenTargets = Object.values(def.targetPicks);
    const uniqueTargets = new Set(chosenTargets);

    if (uniqueTargets.size === mg.participantIds.length) {
      // Unique permutation -> execute immediately!
      const snapshot: Record<string, string> = {};
      mg.participantIds.forEach((id) => (snapshot[id] = st.players[id].giftId));
      const pairs: [string, string][] = [];
      for (const pid of mg.participantIds) {
        const targetId = def.targetPicks[pid];
        st.players[pid].giftId = snapshot[targetId];
        pairs.push([targetId, pid]);
      }
      def.explosionStage = 'done';
      this.triggerSwapAnim(pairs, 'Defuse Explosion Gift Rotation!');
      this.logEvent('💥 All 3 players picked unique gifts — instant 3-way swap executed!');
      this.saySanta(
        'Clean sweep! All three players picked different gifts — swap right now!',
        'celebrate',
        ['mg-defuse-sweep']
      );
      if (!st.practiceMode) {
        setTimeout(() => this.finishTurn(), 2500);
      }
      return;
    }

    // Tie! Determine tied players (anyone who shares a picked target)
    const counts: Record<string, string[]> = {};
    for (const [pid, target] of Object.entries(def.targetPicks)) {
      counts[target] = [...(counts[target] || []), pid];
    }
    const tied = Object.values(counts)
      .filter((arr) => arr.length >= 2)
      .flat();
    def.tiedPlayerIds = Array.from(new Set(tied));
    def.explosionStage = 'dice-tiebreak';
    def.diceRolls = {};
    this.saySanta(
      'It’s a tie for the same gift! Tied players — SHAKE YOUR PHONES to roll two virtual dice! Highest roll gets first pick!',
      'dramatic',
      ['mg-defuse-tie']
    );

    // Bots roll dice
    setTimeout(() => {
      if (st.phase !== 'minigame' || !st.miniGame?.defuse || st.miniGame.defuse.explosionStage !== 'dice-tiebreak') return;
      for (const pid of def.tiedPlayerIds) {
        if (st.players[pid]?.isBot && !def.diceRolls[pid]) {
          def.diceRolls[pid] = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
        }
      }
      this.checkDefuseDiceRolls();
      this.broadcastState();
    }, 1800);
  }

  private checkDefuseDiceRolls() {
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg?.defuse) return;
    const def = mg.defuse;
    if (!def.tiedPlayerIds.every((id) => def.diceRolls[id])) return;

    // Order tied players by dice total (descending), then non-tied players
    const sortedTied = [...def.tiedPlayerIds].sort((a, b) => {
      const sumA = def.diceRolls[a][0] + def.diceRolls[a][1];
      const sumB = def.diceRolls[b][0] + def.diceRolls[b][1];
      return sumB - sumA || Math.random() - 0.5;
    });
    const nonTied = mg.participantIds.filter((id) => !def.tiedPlayerIds.includes(id));
    def.claimOrder = [...sortedTied, ...nonTied];
    def.remainingTargets = [...mg.participantIds];
    def.activeClaimerId = def.claimOrder[0];

    const firstClaimer = st.players[def.activeClaimerId];
    this.saySanta(
      `Player ${firstClaimer.playerNumber} (${firstClaimer.name}) rolled highest and gets FIRST PICK!`,
      'celebrate',
      [playerClipId(firstClaimer.playerNumber), 'mg-defuse-first']
    );
    this.maybeAutoBotDefuseClaim();
  }

  private applyDefuseClaim(claimerId: string, targetId: string) {
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg?.defuse) return;
    const def = mg.defuse;
    def.claimedGifts[claimerId] = targetId;
    def.remainingTargets = def.remainingTargets.filter((id) => id !== targetId);

    const nextIdx = def.claimOrder.indexOf(claimerId) + 1;
    if (nextIdx < def.claimOrder.length && def.remainingTargets.length > 0) {
      def.activeClaimerId = def.claimOrder[nextIdx];
      this.broadcastState();
      this.maybeAutoBotDefuseClaim();
    } else {
      // Commit all 3 claims from original snapshot
      const snapshot: Record<string, string> = {};
      mg.participantIds.forEach((id) => (snapshot[id] = st.players[id].giftId));
      const pairs: [string, string][] = [];
      for (const [winnerId, fromId] of Object.entries(def.claimedGifts)) {
        st.players[winnerId].giftId = snapshot[fromId];
        if (winnerId !== fromId) pairs.push([fromId, winnerId]);
      }
      def.activeClaimerId = null;
      def.explosionStage = 'done';
      this.triggerSwapAnim(pairs, 'Defuse Dice Tiebreaker Swaps!');
      this.logEvent('🎲 Defuse explosion dice draft complete — gifts swapped!');
      this.broadcastState();
      if (!st.practiceMode) {
        setTimeout(() => this.finishTurn(), 2200);
      }
    }
  }

  private maybeAutoBotDefuseClaim() {
    const st = this.stateData!;
    const def = st.miniGame?.defuse;
    if (!def?.activeClaimerId) return;
    const claimer = st.players[def.activeClaimerId];
    if (claimer?.isBot) {
      setTimeout(() => {
        if (st.miniGame?.defuse?.activeClaimerId === claimer.id) {
          const preferOther = def.remainingTargets.filter((id) => id !== claimer.id);
          const pick = pickRandom(preferOther.length > 0 ? preferOther : def.remainingTargets);
          this.applyDefuseClaim(claimer.id, pick);
        }
      }, 1300);
    }
  }

  private checkMiniGameCompletion() {
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg || mg.stage !== 'playing') return;

    const alive = mg.participantIds.filter((id) => !mg.eliminated[id]);
    if (mg.gameId === 'quick-draw' && alive.length === 1) {
      this.resolveMiniGame(alive[0]);
      return;
    }
    if (mg.participantIds.every((id) => mg.finished[id])) {
      this.resolveMiniGame();
    }
  }

  private resolveMiniGame(forcedWinnerId?: string) {
    this.clearTimers();
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg || mg.stage === 'results') return;

    let winnerId = forcedWinnerId || null;

    if (!winnerId) {
      if (mg.stage === 'voting') {
        this.castBotVotesIfNeeded(mg);
        const tally: Record<string, number> = {};
        mg.participantIds.forEach((id) => (tally[id] = 0));
        Object.values(mg.votes).forEach((target) => {
          if (tally[target] !== undefined) tally[target] += 1;
        });
        mg.participantIds.forEach((id) => (mg.scores[id] = tally[id]));
        const maxVotes = Math.max(...Object.values(tally));
        const top = mg.participantIds.filter((id) => tally[id] === maxVotes);
        winnerId = pickRandom(top);
      } else if (mg.gameId === 'stop-clock') {
        // Closest to 10.00 without going over!
        const under = mg.participantIds.filter((id) => mg.scores[id] > 0 && mg.scores[id] <= 10.0);
        if (under.length > 0) {
          under.sort((a, b) => 10 - mg.scores[a] - (10 - mg.scores[b]));
          winnerId = under[0];
        } else {
          const sorted = [...mg.participantIds].sort(
            (a, b) => Math.abs(10 - (mg.scores[a] || 0)) - Math.abs(10 - (mg.scores[b] || 0))
          );
          winnerId = sorted[0];
        }
      } else {
        // Highest score among non-eliminated (or highest overall)
        const alive = mg.participantIds.filter((id) => !mg.eliminated[id]);
        const pool = alive.length > 0 ? alive : mg.participantIds;
        const maxScore = Math.max(...pool.map((id) => mg.scores[id] ?? -9999));
        const top = pool.filter((id) => (mg.scores[id] ?? -9999) === maxScore);
        winnerId = pickRandom(top);
      }
    }

    const isOverlayDuel =
      mg.gameId === 'santa-toss' ||
      mg.gameId === 'quick-draw' ||
      mg.gameId === 'present-stacker' ||
      mg.gameId === 'elf-assembly' ||
      mg.gameId === 'shake-off' ||
      mg.gameId === 'snowball-sniper' ||
      mg.gameId === 'drawing-challenge' ||
      mg.gameId === 'carol-mashup' ||
      mg.gameId === 'holiday-trivia' ||
      mg.gameId === 'sleigh-slalom' ||
      mg.gameId === 'majority-rules' ||
      mg.gameId === 'pass-defuse' ||
      mg.gameId === 'naughty-memory' ||
      mg.gameId === 'rps';
    const resultsHoldMs = isOverlayDuel ? 10000 : 2400;

    mg.stage = 'results';
    mg.winnerId = winnerId;
    mg.loserIds = mg.participantIds.filter((id) => id !== winnerId);
    mg.resultsDurationMs = resultsHoldMs;
    const winner = st.players[winnerId];
    this.logEvent(`🏆 ${winner.name} won ${MINI_GAMES[mg.gameId].name}!`);

    if (isOverlayDuel) {
      // Quick, punchy Santa winner callout ("Player 2 wins!")
      this.saySanta(
        `Player ${winner.playerNumber} (${winner.name}) wins!`,
        'celebrate',
        [playerClipId(winner.playerNumber), 'wins-quick']
      );
    } else {
      this.saySanta(
        st.practiceMode
          ? `Player ${winner.playerNumber} (${winner.name}) wins ${MINI_GAMES[mg.gameId].name}! Ready for another round?`
          : `Player ${winner.playerNumber} (${winner.name}) wins ${MINI_GAMES[mg.gameId].name}! Choose your gift reward on your phone!`,
        'celebrate',
        [playerClipId(winner.playerNumber), st.practiceMode ? 'wins-practice' : 'wins-game']
      );
    }
    this.broadcastState();

    // In Practice/Arcade Mode, stay on results so players can rematch or pick another game!
    if (st.practiceMode) return;

    // Transition to Reward screen after result celebration (10s for Santa Quick Draw -> clears score popups!)
    setTimeout(() => {
      if (st.phase !== 'minigame' || st.miniGame !== mg) return;
      st.miniGame = null;
      st.phase = 'reward';
      st.reward = {
        mode: mg.mode,
        gameId: mg.gameId,
        winnerId: winnerId!,
        participantIds: [...mg.participantIds],
        resolved: false,
        summary: null,
      };
      this.broadcastState();

      // Auto-resolve if bot won
      if (winner.isBot) {
        setTimeout(() => {
          if (st.phase !== 'reward' || !st.reward || st.reward.resolved) return;
          const others = st.reward.participantIds.filter((id) => id !== winner.id);
          if (st.reward.mode === '1v1') {
            if (Math.random() > 0.35 && others[0]) {
              swapPlayerGifts(st, winner.id, others[0]);
              this.triggerSwapAnim([[winner.id, others[0]]], `${winner.name} stole ${st.players[others[0]].name}'s gift!`);
              st.reward.summary = `${winner.name} STOLE ${st.players[others[0]].name}'s gift and locked it for Round ${st.currentRound}!`;
            } else {
              st.reward.summary = `${winner.name} KEPT their current gift and locked it for Round ${st.currentRound}!`;
            }
            winner.roundLocked = true;
          } else {
            const unlockedRoomTargets = st.seatOrder.filter(
              (id) => id !== winner.id && st.players[id] && !isPlayerLocked(st.players[id])
            );
            if (unlockedRoomTargets.length > 0 && Math.random() > 0.25) {
              const victimId = pickRandom(unlockedRoomTargets);
              swapPlayerGifts(st, winner.id, victimId);
              this.triggerSwapAnim([[winner.id, victimId]], `${winner.name} stole ${st.players[victimId].name}'s gift!`);
              st.reward.summary = `${winner.name} STOLE ${st.players[victimId].name}'s gift!`;
            } else {
              st.reward.summary = `${winner.name} KEPT their current gift!`;
            }
          }
          st.reward.resolved = true;
          this.startContinueGate(
            'Reward complete! Tap Continue for the next turn.',
            'Continue →',
            60,
            () => this.finishTurn()
          );
        }, 2000);
      }
    }, resultsHoldMs);
  }

  // ===================== BOT AI SIMULATOR FOR MINI-GAMES =====================

  private scheduleBotMiniGamePlay(mg: MiniGameState) {
    const st = this.stateData!;
    const botParticipants = mg.participantIds.filter((id) => st.players[id]?.isBot);
    if (botParticipants.length === 0) return;

    const botQuips = [
      'Santa got stuck in the Wi-Fi router',
      'a slightly used fruitcake from 1998',
      'reindeer unionized for extra carrots',
      'Grandma’s secret spiked eggnog recipe',
      'a sweater so itchy it’s illegal',
    ];
    const botCarolLyrics = [
      'eating all the cookies before the kids wake up',
      'slipping on icy stairs holding three plates of fudge',
      'hiding from relatives in the coat closet with eggnog',
      'regifting Aunt Linda’s haunted porcelain fruitcake',
      'tangled head-to-toe in 400 blinking fairy lights',
      'arguing over who gets the last cinnamon roll',
      'riding a runaway Roomba through the wrapping paper',
      'pretending socks were at the very top of my wish list',
    ];

    if (mg.gameId === 'rps') {
      // Handled per-round inside beginRPSRound
      return;
    }

    if (mg.gameId === 'quick-draw') {
      // Handled inside beginMiniGameCountdown
      return;
    }

    if (mg.gameId === 'santa-toss') {
      // Progressive 30s Present Toss bot simulation (streak-aware +1 / +2 / +3 scoring!)
      for (const botId of botParticipants) {
        let botPts = 0;
        let botStreak = 0;
        const accuracy = 0.56 + Math.random() * 0.24; // ~56%–80% chimney make rate
        for (let step = 1; step <= 16; step++) {
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
              if (Math.random() < accuracy) {
                botStreak += 1;
                botPts += botStreak >= 5 ? 3 : botStreak >= 2 ? 2 : 1;
              } else {
                botStreak = 0;
              }
              mg.scores[botId] = botPts;
              mg.statusText[botId] =
                botStreak >= 2 ? `${botPts} pts (🔥${botStreak}x)` : `${botPts} pts`;
              this.broadcastState();
            }, step * 1750 + Math.floor(Math.random() * 280))
          );
        }
      }
      return;
    }

    if (mg.gameId === 'snowball-sniper') {
      // Progressive 30s Snowball Sniper bot simulation (1-4 monsters -> final 5s 14-window blitz!)
      for (const botId of botParticipants) {
        let botPts = 0;
        let hits = 0;
        const skill = 0.68 + Math.random() * 0.25;
        for (let step = 1; step <= 18; step++) {
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
              const isBlitz = step >= 15; // Final 5s (monsters respawn after 1s!)
              if (isBlitz) {
                const blitzHits = Math.random() < skill ? 3 : 2;
                botPts += blitzHits * 5;
                hits += blitzHits;
              } else {
                const roll = Math.random();
                if (roll < 0.14) {
                  botPts -= 2; // Friendly fire!
                } else if (roll < 0.14 + skill * 0.75) {
                  botPts += 5;
                  hits += 1;
                }
              }
              mg.scores[botId] = botPts;
              mg.statusText[botId] = `${botPts} pts (${hits} 👹)`;
              this.broadcastState();
            }, step * 1600 + Math.floor(Math.random() * 260))
          );
        }
      }
      return;
    }

    if (mg.gameId === 'shake-off') {
      // Progressive 15s side-to-side bell-shaking simulation so TV lead swaps dynamically!
      for (const botId of botParticipants) {
        let rings = 0;
        const baseTempo = 0.72 + Math.random() * 0.42; // Varied bot vigor (~42-68 rings over 15s)
        for (let step = 1; step <= 32; step++) {
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
              const burst = Math.random() < 0.3 ? 3 : Math.random() < 0.75 ? 2 : 1;
              rings += Math.max(1, Math.round(burst * baseTempo));
              mg.scores[botId] = rings;
              mg.statusText[botId] = `${rings} rings 🔔`;
              this.broadcastState();
            }, step * 440 + Math.floor(Math.random() * 140))
          );
        }
      }
      return;
    }

    if (mg.gameId === 'elf-assembly') {
      // Progressive 30s conveyor sorting simulation for bots (calm start -> frantic mayhem!)
      for (const botId of botParticipants) {
        let botPts = 0;
        let matched = 0;
        let dudHits = 0;
        for (let step = 1; step <= 14; step++) {
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
              const inMayhem = step >= 10;
              const roll = Math.random();
              if (inMayhem && roll < 0.24) {
                botPts -= 1;
                dudHits += 1;
              } else if (roll < (inMayhem ? 0.86 : 0.78)) {
                const gain = inMayhem && Math.random() < 0.45 ? 2 : 1;
                botPts += gain;
                matched += gain;
              }
              mg.scores[botId] = botPts;
              mg.statusText[botId] = `${botPts} pts (${matched} ✓${dudHits > 0 ? ` · ${dudHits} 💣` : ''})`;
              this.broadcastState();
            }, step * 2050 + Math.floor(Math.random() * 380))
          );
        }
      }
      return;
    }

    if (mg.gameId === 'present-stacker') {
      // Realistic progressive bot gift-stacking height simulation over 25s
      for (const botId of botParticipants) {
        let currentH = 0;
        let boxes = 0;
        for (let step = 1; step <= 11; step++) {
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
              const slipped = Math.random() < 0.22 && currentH > 24;
              if (slipped) {
                currentH = Math.max(14, currentH - (8 + Math.floor(Math.random() * 14)));
              } else {
                boxes += 1;
                currentH = Math.min(86, currentH + 7 + Math.floor(Math.random() * 9));
              }
              mg.stackerHeights = { ...(mg.stackerHeights || {}), [botId]: currentH };
              mg.stackerBoxes = { ...(mg.stackerBoxes || {}), [botId]: boxes };
              mg.scores[botId] = currentH * 10 + boxes;
              mg.statusText[botId] = `${currentH}% High (${boxes} 🎁)`;
              this.broadcastState();
            }, step * 2100 + Math.floor(Math.random() * 450))
          );
        }
      }
      return;
    }

    if (mg.gameId === 'pass-defuse' && mg.reindeerRace) {
      // Dynamic Reindeer Derby bot racing simulation (varied bursts & lead swaps!)
      const race = mg.reindeerRace;
      for (const botId of botParticipants) {
        let botCount = 0;
        const baseIntervalMs = 510 + Math.floor(Math.random() * 165);
        const scheduleNextBotTap = (delayMs: number) => {
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (
                st.phase !== 'minigame' ||
                st.miniGame !== mg ||
                mg.stage !== 'playing' ||
                !mg.reindeerRace ||
                Object.values(mg.finished).some(Boolean)
              ) {
                return;
              }
              botCount = Math.min(race.targetPresses, botCount + 1);
              race.progress[botId] = botCount;
              mg.scores[botId] = botCount;
              mg.statusText[botId] = 'Racing…';

              if (botCount >= race.targetPresses) {
                mg.finished[botId] = true;
                race.finishTimesMs[botId] = Math.max(1000, Date.now() - mg.startedAt);
                mg.statusText[botId] = '🏁 Finished 1st!';
                this.broadcastState();
                this.quickDrawTimers.push(
                  setTimeout(() => {
                    if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage === 'results') {
                      return;
                    }
                    this.resolveMiniGame(botId);
                  }, 5400)
                );
                return;
              }

              this.broadcastState();
              const stumbled = Math.random() < 0.09;
              const burst = !stumbled && Math.random() < 0.28;
              const nextDelay = stumbled
                ? baseIntervalMs + 460
                : burst
                  ? Math.max(310, baseIntervalMs - 145)
                  : baseIntervalMs + Math.floor((Math.random() - 0.5) * 140);
              scheduleNextBotTap(nextDelay);
            }, delayMs)
          );
        };
        scheduleNextBotTap(420 + Math.floor(Math.random() * 320));
      }
      return;
    }

    if (mg.gameId === 'sleigh-slalom') {
      // Progressive 30s downhill Snowman Sled Run bot simulation (distance meters + floating gold bells, w/ occasional 70% tree/rock slowdowns!)
      for (const botId of botParticipants) {
        let distMeters = 0;
        let bells = 0;
        const skill = 0.65 + Math.random() * 0.25;
        for (let step = 1; step <= 24; step++) {
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
              const hitObstacle = Math.random() > skill;
              // Full speed ~32m per 1.2s; hitting a rock/tree slows speed by 70% for 1s!
              distMeters += hitObstacle
                ? 11 + Math.floor(Math.random() * 6)
                : 28 + Math.floor(Math.random() * 9);
              if (!hitObstacle && Math.random() < 0.48) {
                bells += 1;
              }
              const totalPts = distMeters + bells * 35;
              mg.scores[botId] = totalPts;
              mg.statusText[botId] = `${distMeters}m · 🔔 ${bells}`;
              this.broadcastState();
            }, step * 1200 + Math.floor(Math.random() * 180))
          );
        }
      }
      return;
    }

    if (mg.gameId === 'holiday-trivia' || mg.gameId === 'majority-rules') {
      // Handled per-round inside beginTriviaRound / beginFunniestElfFlow
      return;
    }

    // Standard arcade / social bot simulation
    for (const pid of botParticipants) {
      const delay = 2200 + Math.floor(Math.random() * 4500);
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage !== 'playing') return;
        if (mg.gameId === 'carol-mashup') {
          mg.submissions[pid] = pickRandom(botCarolLyrics);
          mg.finished[pid] = true;
          if (mg.participantIds.every((id) => mg.finished[id])) this.enterVotingStage();
        } else if (mg.gameId === 'majority-rules') {
          mg.submissions[pid] = pickRandom(botQuips);
          mg.finished[pid] = true;
          if (mg.participantIds.every((id) => mg.finished[id])) this.enterVotingStage();
        } else if (mg.gameId === 'drawing-challenge') {
          mg.submissions[pid] = 'BOT_DOODLE';
          mg.finished[pid] = true;
          if (mg.participantIds.every((id) => mg.finished[id])) this.enterVotingStage();
        } else if (mg.gameId === 'naughty-pitch' || mg.gameId === 'grinch-bluff') {
          mg.finished[pid] = true;
        } else if (mg.gameId === 'stop-clock') {
          mg.scores[pid] = Number((8.6 + Math.random() * 1.9).toFixed(2));
          mg.statusText[pid] = `${mg.scores[pid].toFixed(2)}s`;
          mg.finished[pid] = true;
          this.checkMiniGameCompletion();
        } else if (mg.gameId !== 'phone-simon') {
          // Arcade score simulation
          mg.scores[pid] = 120 + Math.floor(Math.random() * 580);
          mg.statusText[pid] = `${mg.scores[pid]} pts`;
          mg.finished[pid] = true;
          this.checkMiniGameCompletion();
        }
        this.broadcastState();
      }, delay);
    }
  }
}
