import { DurableObject } from 'cloudflare:workers';
import {
  ACTIVE_CHAOS_IDS,
  AVATARS,
  BAD_GIFT_PITCHES,
  BOT_CLUES,
  BOT_NAMES,
  BOT_SECRETS,
  BOUNTY_ALL_PLAY_IDS,
  BRAWL_GAME_IDS,
  CAROL_MASHUPS,
  CHAOS_META,
  DRAWING_WORDS,
  ENABLED_MINI_GAME_IDS,
  GIFT_WRAPS,
  GRINCH_BLUFF_PAIRS,
  HEAD_TO_HEAD_IDS,
  HOLIDAY_TRIVIA,
  MAJORITY_RULES_PROMPTS,
  MINI_GAMES,
  PLAYER_COLORS,
} from '../shared/catalog';
import {
  buildMiniGameMatchPlan,
  buildPeekWavePlan,
  computeMysteryCrossFirePairs,
  computeSleighChainSubLoops,
  getDrawingPlayerLimits,
  getEligibleChallengeTargets,
  getFirstGameRound,
  getRoundType,
  getTurnsForRound,
  isPlayerLocked,
  isPlayerOnHotSeatCooldown,
  isPlayerPadlocked,
  selectBrawlParticipants,
  selectNextActivePlayer,
  shuffleArray,
  swapPlayerGifts,
} from '../shared/logic';
import { playerClipId } from '../shared/santaClips';
import type {
  BleacherReaction,
  ChaosEventId,
  ClientMessage,
  DefuseState,
  Gift,
  MiniGameId,
  MiniGameState,
  NaughtyMemoryBoxColor,
  NaughtyMemoryItem,
  NaughtyMemoryState,
  PartySuperlatives,
  PeekReveal,
  PeekedGiftSecret,
  PendingHandoff,
  RPSChoice,
  ReindeerRaceState,
  ReindeerSymbol,
  RoomState,
  RpsPodState,
  SaboteurEffect,
  ServerMessage,
  SimonCommand,
} from '../shared/types';

interface ClientConn {
  ws: WebSocket;
  role: 'host' | 'player';
  playerId?: string;
}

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
  private broadcastThrottleTimer: ReturnType<typeof setTimeout> | null = null;
  private quickDrawTimers: ReturnType<typeof setTimeout>[] = [];
  private rpsPodTimers = new Map<string, ReturnType<typeof setTimeout>[]>();
  private onContinueCallback: (() => void) | null = null;
  private usedChaosInRound = new Set<ChaosEventId>();
  private lastChaosId: ChaosEventId | null = null;
  private miniGamePlayCounts: Record<string, number> = {};
  private lastMiniGameId: MiniGameId | null = null;
  private nextPriorityActivePlayerId: string | null = null;
  private triviaQuestionStartedAt = 0;
  private lastBleacherReactAt: Record<string, number> = {};
  private bleacherReactionCounter = 1;
  private peekToastCounter = 1;
  private speechCounter = 1;
  private swapAnimCounter = 1;
  private gateCounter = 1;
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
        nonBlockingPeekToast: null,
        totalRounds: 5,
        currentRound: 0,
        roundType: 'shuffle',
        turnInRound: 0,
        turnsPerRound: 4,
        globalTurnCounter: 0,
        playedGameCounts: {},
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
        pendingHandoffs: null,
        handoffConfirmedIds: [],
        handoffRequiredIds: [],
        superlatives: null,
        peekWavePlan: {},
        eventLog: ['🎄 Room created! Scan the QR code or enter the 4-digit code to join.'],
        santaSpeech: {
          id: this.speechCounter++,
          text: 'Welcome to the White Elephant Party! Grab your phones, scan the screen, and get ready for holiday gift mayhem!',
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
          // Prune disconnected player from pending handoff requirements so swaps never deadlock
          if (this.stateData.handoffRequiredIds?.includes(conn.playerId)) {
            const remaining = this.stateData.handoffRequiredIds.filter((id) => id !== conn.playerId);
            this.stateData.handoffRequiredIds = remaining;
            if (this.stateData.continueGate) {
              this.stateData.continueGate.neededCount = Math.max(1, remaining.length);
            }
            const confirmed = new Set(this.stateData.handoffConfirmedIds || []);
            if (
              this.stateData.continueGate &&
              !this.isGameFrozen() &&
              (remaining.length === 0 || remaining.every((id) => confirmed.has(id)))
            ) {
              this.triggerContinueGateAdvance();
              return;
            }
          }
          this.broadcastState();
        }
      }
    });

    server.addEventListener('error', () => {
      this.clients.delete(server);
    });

    this.sendTo(server, { type: 'state', state: this.buildStateForConn(conn) });
    return new Response(null, { status: 101, webSocket: client });
  }

  private sendTo(ws: WebSocket, msg: ServerMessage) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // ignore closed socket
    }
  }

  /**
   * Cheat-Proof State Sanitizer:
   * - Strips `secretContents` from public `RoomState.gifts` until `phase === 'big-reveal'`.
   * - Injects each player's own `myPeekedSecrets` privately on their own WebSocket!
   */
  private buildStateForConn(conn?: ClientConn): RoomState {
    const st = this.stateData!;
    if (st.phase === 'big-reveal') {
      if (conn?.playerId && st.players[conn.playerId]) {
        const myPeekedSecrets = this.buildPeekedSecretsForPlayer(conn.playerId);
        return { ...st, myPeekedSecrets };
      }
      return st;
    }

    const publicGifts: Record<string, Gift> = {};
    for (const [gid, gift] of Object.entries(st.gifts)) {
      publicGifts[gid] = {
        id: gift.id,
        originalOwnerId: gift.originalOwnerId,
        originalOwnerName: gift.originalOwnerName,
        clue: gift.clue,
        wrapColor: gift.wrapColor,
        ribbonColor: gift.ribbonColor,
        labelNumber: gift.labelNumber,
        stealCount: gift.stealCount,
      };
    }

    if (conn?.playerId && st.players[conn.playerId]) {
      const myPeekedSecrets = this.buildPeekedSecretsForPlayer(conn.playerId);
      return { ...st, gifts: publicGifts, myPeekedSecrets };
    }
    return { ...st, gifts: publicGifts };
  }

  private buildPeekedSecretsForPlayer(playerId: string): Record<string, PeekedGiftSecret> {
    const st = this.stateData!;
    const player = st.players[playerId];
    const secrets: Record<string, PeekedGiftSecret> = {};
    if (!player) return secrets;
    for (const gid of player.peekedGiftIds || []) {
      const g = st.gifts[gid];
      if (g) {
        secrets[gid] = {
          giftId: g.id,
          labelNumber: g.labelNumber,
          clue: g.clue,
          secretContents: g.secretContents || g.clue,
          originalOwnerName: g.originalOwnerName,
        };
      }
    }
    return secrets;
  }

  private broadcastState() {
    if (!this.stateData) return;
    if (this.broadcastThrottleTimer) {
      clearTimeout(this.broadcastThrottleTimer);
      this.broadcastThrottleTimer = null;
    }
    for (const [ws, conn] of this.clients.entries()) {
      this.sendTo(ws, {
        type: 'state',
        state: this.buildStateForConn(conn),
        yourPlayerId: conn.playerId,
      });
    }
  }

  /**
   * 100ms coalescing broadcast throttle (10 Hz max) for high-frequency live mini-game
   * score/progress ticks & Bleachers reactions so 20 simultaneous phones never flood WS frames.
   */
  private scheduleThrottledBroadcast() {
    if (!this.stateData || this.broadcastThrottleTimer) return;
    this.broadcastThrottleTimer = setTimeout(() => {
      this.broadcastThrottleTimer = null;
      this.broadcastState();
    }, 100);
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

  private clearRpsPodTimers(podId?: string) {
    if (podId) {
      const list = this.rpsPodTimers.get(podId) || [];
      for (const t of list) clearTimeout(t);
      this.rpsPodTimers.delete(podId);
      return;
    }
    for (const list of this.rpsPodTimers.values()) {
      for (const t of list) clearTimeout(t);
    }
    this.rpsPodTimers.clear();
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
    if (this.broadcastThrottleTimer) {
      clearTimeout(this.broadcastThrottleTimer);
      this.broadcastThrottleTimer = null;
    }
    for (const t of this.quickDrawTimers) {
      clearTimeout(t);
    }
    this.quickDrawTimers = [];
    this.clearRpsPodTimers();
    this.onContinueCallback = null;
    if (this.stateData) {
      this.stateData.continueGate = null;
      this.stateData.pausedBy = null;
      this.stateData.activePeek = null;
    }
  }

  private isGameFrozen(): boolean {
    return Boolean(this.stateData?.pausedBy);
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
    onAdvance: () => void,
    customNeededCount?: number
  ) {
    const st = this.stateData!;
    if (this.continueTimer) {
      clearTimeout(this.continueTimer);
      this.continueTimer = null;
    }
    const durationMs = durationSec * 1000;
    const humans = st.seatOrder.filter((id) => !st.players[id]?.isBot && st.players[id]?.connected);
    // Smart Majority Quorum for 2-20P: 50% majority capped at max 8 taps so 20P rooms never stall!
    const defaultNeeded = humans.length === 0 ? 1 : Math.min(8, Math.max(1, Math.ceil(humans.length / 2)));
    const neededCount = customNeededCount !== undefined ? Math.max(1, customNeededCount) : defaultNeeded;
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

  /**
   * Direct Physical Gift Handoff Gate:
   * Shows every phone its exact "Give Gift #X to Y / Receive Gift #Z from W" (or "Hold Tight") card,
   * advancing as soon as affected human players confirm (or after 35s).
   */
  private startHandoffGate(
    prompt: string,
    buttonLabel: string,
    handoffs: Record<string, PendingHandoff>,
    onAdvance: () => void,
    durationSec = 35
  ) {
    const st = this.stateData!;
    st.pendingHandoffs = handoffs;
    st.handoffConfirmedIds = [];
    const affectedHumans = Object.entries(handoffs)
      .filter(
        ([pid, h]) =>
          h.kind !== 'hold' &&
          st.players[pid] &&
          !st.players[pid].isBot &&
          st.players[pid].connected
      )
      .map(([pid]) => pid);
    st.handoffRequiredIds = affectedHumans;
    const effectiveDurationSec = affectedHumans.length === 0 ? Math.min(durationSec, 8) : durationSec;
    const needed = affectedHumans.length > 0 ? affectedHumans.length : undefined;
    this.startContinueGate(
      prompt,
      buttonLabel,
      effectiveDurationSec,
      () => {
        st.pendingHandoffs = null;
        st.handoffConfirmedIds = [];
        st.handoffRequiredIds = [];
        onAdvance();
      },
      needed
    );
  }

  private buildHandoffsFromPairs(
    pairs: [string, string][],
    giftSnapshot?: Record<string, string>
  ): Record<string, PendingHandoff> {
    const st = this.stateData!;
    const handoffs: Record<string, PendingHandoff> = {};
    const pairedIds = new Set<string>();

    for (const [idA, idB] of pairs) {
      const pA = st.players[idA];
      const pB = st.players[idB];
      if (!pA || !pB) continue;
      pairedIds.add(idA);
      pairedIds.add(idB);
      const giftAId = giftSnapshot ? giftSnapshot[idA] : pA.giftId;
      const giftBId = giftSnapshot ? giftSnapshot[idB] : pB.giftId;
      const gA = st.gifts[giftAId];
      const gB = st.gifts[giftBId];

      handoffs[idA] = {
        kind: 'swap',
        giveGiftId: giftAId,
        giveGiftNumber: gA?.labelNumber,
        giveToId: idB,
        giveToName: pB.name,
        giveToAvatar: pB.avatar,
        receiveGiftId: giftBId,
        receiveGiftNumber: gB?.labelNumber,
        receiveFromId: idB,
        receiveFromName: pB.name,
        receiveFromAvatar: pB.avatar,
      };
      handoffs[idB] = {
        kind: 'swap',
        giveGiftId: giftBId,
        giveGiftNumber: gB?.labelNumber,
        giveToId: idA,
        giveToName: pA.name,
        giveToAvatar: pA.avatar,
        receiveGiftId: giftAId,
        receiveGiftNumber: gA?.labelNumber,
        receiveFromId: idA,
        receiveFromName: pA.name,
        receiveFromAvatar: pA.avatar,
      };
    }

    for (const pid of st.seatOrder) {
      if (!pairedIds.has(pid) && st.players[pid]) {
        const g = st.gifts[st.players[pid].giftId];
        handoffs[pid] = {
          kind: 'hold',
          giveGiftId: st.players[pid].giftId,
          giveGiftNumber: g?.labelNumber,
        };
      }
    }
    return handoffs;
  }

  private buildHandoffsFromPassMap(passMap: Record<string, string>): Record<string, PendingHandoff> {
    const st = this.stateData!;
    const handoffs: Record<string, PendingHandoff> = {};
    const receiveFrom: Record<string, string> = {};
    for (const [fromId, toId] of Object.entries(passMap)) {
      receiveFrom[toId] = fromId;
    }

    for (const pid of st.seatOrder) {
      const p = st.players[pid];
      if (!p) continue;
      const toId = passMap[pid];
      const fromId = receiveFrom[pid];
      if (toId && st.players[toId]) {
        const toP = st.players[toId];
        const fromP = fromId ? st.players[fromId] : undefined;
        const giveG = st.gifts[p.giftId];
        const recvG = fromP ? st.gifts[fromP.giftId] : undefined;
        handoffs[pid] = {
          kind: 'chain',
          giveGiftId: p.giftId,
          giveGiftNumber: giveG?.labelNumber,
          giveToId: toId,
          giveToName: toP.name,
          giveToAvatar: toP.avatar,
          receiveGiftId: fromP?.giftId,
          receiveGiftNumber: recvG?.labelNumber,
          receiveFromId: fromId,
          receiveFromName: fromP?.name,
          receiveFromAvatar: fromP?.avatar,
        };
      } else {
        const g = st.gifts[p.giftId];
        handoffs[pid] = {
          kind: 'hold',
          giveGiftId: p.giftId,
          giveGiftNumber: g?.labelNumber,
        };
      }
    }
    return handoffs;
  }

  private grantWinnerPeek(playerId: string): 'peek' | 'shield' | 'none' {
    const st = this.stateData!;
    const p = st.players[playerId];
    if (!p) return 'none';
    const totalGifts = Object.keys(st.gifts).length;
    const unseenCount = Math.max(0, totalGifts - (p.peekedGiftIds?.length || 0));
    if (unseenCount > p.peeksAvailable) {
      p.peeksAvailable += 1;
      p.hasPendingPeek = true;
      return 'peek';
    }
    // Already seen (or has peeks queued for) every present -> award Safe Shield covering the next full round!
    const shieldRounds = st.turnInRound >= st.turnsPerRound ? 2 : 1;
    p.safeShieldRounds = Math.max(p.safeShieldRounds || 0, shieldRounds);
    return 'shield';
  }

  private computePartySuperlatives(): PartySuperlatives {
    const st = this.stateData!;
    const gifts = Object.values(st.gifts);
    const players = st.seatOrder.map((id) => st.players[id]).filter(Boolean);

    let mostStolenGift: PartySuperlatives['mostStolenGift'] = null;
    if (gifts.length > 0) {
      const topGift = [...gifts].sort((a, b) => (b.stealCount ?? 0) - (a.stealCount ?? 0))[0];
      const holder = players.find((p) => p.giftId === topGift.id);
      mostStolenGift = {
        giftId: topGift.id,
        labelNumber: topGift.labelNumber,
        clue: topGift.clue,
        secretContents: topGift.secretContents || topGift.clue,
        stealCount: topGift.stealCount ?? 0,
        finalOwnerName: holder?.name || topGift.originalOwnerName,
      };
    }

    let miniGameMvp: PartySuperlatives['miniGameMvp'] = null;
    if (players.length > 0) {
      const mvp = [...players].sort(
        (a, b) => (b.miniGameWins ?? 0) - (a.miniGameWins ?? 0) || (b.miniGameCount ?? 0) - (a.miniGameCount ?? 0)
      )[0];
      if ((mvp.miniGameWins ?? 0) > 0) {
        miniGameMvp = {
          playerId: mvp.id,
          name: mvp.name,
          avatar: mvp.avatar,
          wins: mvp.miniGameWins ?? 0,
        };
      }
    }

    let masterDetective: PartySuperlatives['masterDetective'] = null;
    if (players.length > 0) {
      const det = [...players].sort(
        (a, b) =>
          (b.peeksUsedCount ?? 0) - (a.peeksUsedCount ?? 0) ||
          (b.peekedGiftIds?.length ?? 0) - (a.peekedGiftIds?.length ?? 0)
      )[0];
      if ((det.peeksUsedCount ?? 0) > 0 || (det.peekedGiftIds?.length ?? 0) > 1) {
        masterDetective = {
          playerId: det.id,
          name: det.name,
          avatar: det.avatar,
          peeksCount: Math.max(det.peeksUsedCount ?? 0, (det.peekedGiftIds?.length ?? 1) - 1),
        };
      }
    }

    return { mostStolenGift, miniGameMvp, masterDetective };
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
      stealCount: 0,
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
      safeShieldRounds: 0,
      activeTurnsTaken: 0,
      lastTargetedTurn: -99,
      targetedCountThisRound: 0,
      miniGameCount: 0,
      miniGameWins: 0,
      groupAvoidPingsLeft: 0,
      bonusCard: null,
      bonusCardUsed: false,
      peeksAvailable: 0,
      peeksUsedCount: 0,
      hasPendingPeek: false,
      peekedGiftIds: [giftId],
    };
    st.seatOrder.push(playerId);
    this.logEvent(`🤖 Bot P${playerNumber} ${name} joined for testing.`);
  }

  private handleMessage(conn: ClientConn, msg: ClientMessage) {
    const st = this.stateData!;
    switch (msg.type) {
      case 'host-connect': {
        conn.role = 'host';
        this.sendTo(conn.ws, { type: 'state', state: this.buildStateForConn(conn) });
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
          this.sendTo(conn.ws, { type: 'joined', playerId: msg.playerId, state: this.buildStateForConn(conn) });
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
          this.sendTo(conn.ws, { type: 'joined', playerId: existingByName.id, state: this.buildStateForConn(conn) });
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
          stealCount: 0,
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
          safeShieldRounds: 0,
          activeTurnsTaken: 0,
          lastTargetedTurn: -99,
          targetedCountThisRound: 0,
          miniGameCount: 0,
          miniGameWins: 0,
          groupAvoidPingsLeft: 0,
          bonusCard: null,
          bonusCardUsed: false,
          peeksAvailable: 0,
          peeksUsedCount: 0,
          hasPendingPeek: false,
          peekedGiftIds: [giftId],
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
          this.logEvent(`🎁 Player ${playerNumber} (${cleanName}) joined the party with a wrapped gift!`);
          this.saySanta(
            `Player ${playerNumber} (${cleanName}) just joined the holiday party!`,
            'jolly',
            [playerClipId(playerNumber), 'player-joined']
          );
        }
        this.sendTo(conn.ws, { type: 'joined', playerId, state: this.buildStateForConn(conn) });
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
        if (st.vipPlayerId === pid) {
          const nextHuman = st.seatOrder.find((id) => st.players[id] && !st.players[id].isBot);
          st.vipPlayerId = nextHuman || st.seatOrder[0] || null;
        }
        this.broadcastState();
        return;
      }

      case 'practice-init': {
        st.practiceMode = true;
        this.ctx.storage.put('practiceMode', true).catch(() => {});
        conn.role = 'player';
        const existingId =
          msg.playerId && st.players[msg.playerId]
            ? msg.playerId
            : conn.playerId && st.players[conn.playerId]
              ? conn.playerId
              : null;
        if (existingId) {
          conn.playerId = existingId;
          const existing = st.players[existingId];
          existing.connected = true;
          const trimmedName = msg.name?.trim().slice(0, 18);
          if (trimmedName) {
            existing.name = trimmedName;
            const origGift = st.gifts[`g_${existingId}`] || st.gifts[existing.giftId];
            if (origGift && origGift.originalOwnerId === existingId) {
              origGift.originalOwnerName = trimmedName;
            }
          }
          if (msg.avatar) {
            existing.avatar = msg.avatar;
          }
        } else {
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
            stealCount: 0,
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
            safeShieldRounds: 0,
            activeTurnsTaken: 0,
            lastTargetedTurn: -99,
            targetedCountThisRound: 0,
            miniGameCount: 0,
            miniGameWins: 0,
            groupAvoidPingsLeft: 0,
            bonusCard: null,
            bonusCardUsed: false,
            peeksAvailable: 0,
            peeksUsedCount: 0,
            hasPendingPeek: false,
            peekedGiftIds: [giftId],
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
        this.sendTo(conn.ws, { type: 'joined', playerId: conn.playerId, state: this.buildStateForConn(conn) });
        this.broadcastState();
        return;
      }

      case 'practice-launch': {
        if (!MINI_GAMES[msg.gameId] || MINI_GAMES[msg.gameId].hidden) return;
        st.practiceMode = true;
        this.ctx.storage.put('practiceMode', true).catch(() => {});
        this.clearTimers();
        const meta = MINI_GAMES[msg.gameId];
        const isAllPlayGame = BOUNTY_ALL_PLAY_IDS.includes(msg.gameId) && st.seatOrder.length >= 3;
        const isDrawGame = msg.gameId === 'drawing-challenge';
        const drawLimits = getDrawingPlayerLimits(Math.max(2, st.seatOrder.length));
        const drawTargetCount =
          drawLimits.min === drawLimits.max
            ? drawLimits.max
            : Math.random() > 0.5
              ? drawLimits.max
              : drawLimits.min;
        const isBrawl =
          meta.category === 'brawl' || isAllPlayGame || (isDrawGame && drawTargetCount >= 3);
        const needed = isAllPlayGame
          ? Math.max(2, st.seatOrder.length)
          : isDrawGame
            ? drawTargetCount
            : isBrawl
              ? Math.min(4, Math.max(3, st.seatOrder.length))
              : Math.min(4, Math.max(2, st.seatOrder.length));
        while (st.seatOrder.length < needed) {
          this.spawnBot();
        }
        // Prioritize all connected human players first (fixes Arcade joined friends stalling!), then bots
        const humans = st.seatOrder.filter((id) => !st.players[id].isBot && st.players[id].connected);
        const bots = st.seatOrder.filter((id) => st.players[id].isBot);
        const maxPlayers = isAllPlayGame
          ? st.seatOrder.length
          : isDrawGame
            ? drawTargetCount
            : msg.gameId === 'rps'
              ? 2
              : isBrawl
                ? Math.max(4, humans.length)
                : Math.max(2, Math.min(4, humans.length || 2));
        const ordered = [...humans, ...bots];
        const participants = ordered.slice(0, Math.min(ordered.length, maxPlayers));
        if (participants.length < 2 && ordered.length >= 2) {
          participants.push(ordered[1]);
        }
        this.startMiniGameMatch(
          isBrawl ? 'brawl' : '1v1',
          participants[0],
          participants[1] || null,
          msg.gameId,
          participants,
          msg.saboteurEffect || null
        );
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
        // Physical Seating Circle removed — no-op
        return;
      }

      case 'lock-seating': {
        // Physical Seating Circle removed — no-op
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
        st.globalTurnCounter = 0;
        st.playedGameCounts = {};
        st.bonusCardsDealt = false;
        st.superlatives = null;
        st.pendingHandoffs = null;
        st.handoffConfirmedIds = [];
        st.handoffRequiredIds = [];
        this.nextPriorityActivePlayerId = null;
        st.peekWavePlan = buildPeekWavePlan(st.seatOrder, st.totalRounds);
        st.turnsPerRound = getTurnsForRound(st.seatOrder.length, 'shuffle');
        this.beginNextRound();
        return;
      }

      case 'continue-phase': {
        if (st.phase === 'round-intro') {
          this.startNextTurn();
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
        const actor = selectNextActivePlayer(st);
        if (msg.kind === 'chaos') {
          const requested = msg.id as ChaosEventId | undefined;
          const safeChaos = requested && requested !== 'demographic-pivot' ? requested : undefined;
          this.startChaosEvent(actor, safeChaos);
        } else if (msg.kind === '1v1') {
          const { targets } = getEligibleChallengeTargets(st, actor);
          const target = targets[0] || st.seatOrder.find((id) => id !== actor) || actor;
          this.startMiniGameMatch('1v1', actor, target, (msg.id as MiniGameId) || undefined);
        } else if (msg.kind === 'brawl') {
          this.startMiniGameMatch('brawl', actor, null, (msg.id as MiniGameId) || undefined);
        }
        return;
      }

      case 'use-peek': {
        if (!conn.playerId || st.phase === 'lobby' || st.phase === 'big-reveal') return;
        // Block ONLY active participants mid-gameplay; spectators in Bleachers & everyone outside active play can peek freely!
        const activelyPlaying =
          st.phase === 'minigame' &&
          st.miniGame?.stage === 'playing' &&
          st.miniGame.introStage === 'active' &&
          st.miniGame.participantIds.includes(conn.playerId);
        if (activelyPlaying) return;

        const player = st.players[conn.playerId];
        if (!player || player.peeksAvailable <= 0) return;
        const gift = st.gifts[msg.giftId];
        if (!gift) return;
        if (player.peekedGiftIds.includes(gift.id)) {
          this.sendTo(conn.ws, { type: 'error', message: 'You already peeked that gift — check My Peek List!' });
          return;
        }

        player.peekedGiftIds = [...player.peekedGiftIds, gift.id];
        player.peeksAvailable = Math.max(0, player.peeksAvailable - 1);
        player.peeksUsedCount = (player.peeksUsedCount || 0) + 1;
        player.hasPendingPeek = player.peeksAvailable > 0;

        // If player has now seen every single gift and still had extra peeks queued, convert overflow to Safe Shield!
        const totalGifts = Object.keys(st.gifts).length;
        const remainingUnseen = Math.max(0, totalGifts - player.peekedGiftIds.length);
        if (remainingUnseen === 0 && player.peeksAvailable > 0) {
          player.peeksAvailable = 0;
          player.hasPendingPeek = false;
          const shieldRounds = st.turnInRound >= st.turnsPerRound ? 2 : 1;
          player.safeShieldRounds = Math.max(player.safeShieldRounds || 0, shieldRounds);
        }

        const holder = Object.values(st.players).find((p) => p.giftId === gift.id);
        const reveal: PeekReveal = {
          giftId: gift.id,
          holderName: holder?.name || gift.originalOwnerName,
          clue: gift.clue,
          secretContents: gift.secretContents || gift.clue,
          originalOwnerName: gift.originalOwnerName,
          labelNumber: gift.labelNumber,
          directionLabel: holder ? `${holder.name}'s Gift (#${gift.labelNumber})` : `Gift #${gift.labelNumber}`,
        };
        st.nonBlockingPeekToast = {
          id: this.peekToastCounter++,
          playerId: player.id,
          playerName: player.name,
          playerAvatar: player.avatar,
          ts: Date.now(),
        };
        this.logEvent(`🔍 ${player.name} secretly peeked inside a wrapped gift!`);
        this.sendToPlayer(player.id, { type: 'peek-result', reveal });
        this.broadcastState();
        return;
      }

      case 'peek-open':
      case 'peek-close': {
        // Non-blocking private peeks never freeze the room
        return;
      }

      case 'request-peek': {
        // Legacy PeekModal shim routed safely to non-blocking private peek
        if (!conn.playerId || st.phase === 'lobby' || st.phase === 'big-reveal') return;
        const player = st.players[conn.playerId];
        if (!player || player.peeksAvailable <= 0) return;
        let targetPlayerId = msg.targetPlayerId || player.id;
        if (msg.choice === 'self') targetPlayerId = player.id;
        const target = st.players[targetPlayerId] || player;
        const targetGiftId = target.giftId;
        if (!targetGiftId || !st.gifts[targetGiftId] || player.peekedGiftIds.includes(targetGiftId)) return;
        this.handleMessage(conn, { type: 'use-peek', giftId: targetGiftId });
        return;
      }

      // SPECTATOR BLEACHERS & ROOTING
      case 'bleacher-react': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        const player = st.players[conn.playerId];
        if (!player) return;
        const now = Date.now();
        const last = this.lastBleacherReactAt[player.id] || 0;
        if (now - last < 1200) return; // Per-player 1.2s rate limit
        this.lastBleacherReactAt[player.id] = now;
        const reaction: BleacherReaction = {
          id: this.bleacherReactionCounter++,
          playerId: player.id,
          playerName: player.name,
          playerAvatar: player.avatar,
          kind: msg.kind,
          ts: now,
        };
        const existing = (st.miniGame.bleachersReactions || []).filter((r) => now - r.ts < 6000);
        st.miniGame.bleachersReactions = [...existing, reaction].slice(-25);
        this.scheduleThrottledBroadcast();
        return;
      }

      case 'root-for': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        if (!st.players[conn.playerId] || !st.players[msg.targetPlayerId]) return;
        if (!st.miniGame.participantIds.includes(msg.targetPlayerId)) return;
        st.miniGame.rootingFor = {
          ...(st.miniGame.rootingFor || {}),
          [conn.playerId]: msg.targetPlayerId,
        };
        this.scheduleThrottledBroadcast();
        return;
      }

      case 'confirm-handoff': {
        if (!conn.playerId || !st.continueGate || this.isGameFrozen()) return;
        const confirmed = new Set(st.handoffConfirmedIds || []);
        confirmed.add(conn.playerId);
        st.handoffConfirmedIds = Array.from(confirmed);
        if (!st.continueGate.readyPlayerIds.includes(conn.playerId)) {
          st.continueGate.readyPlayerIds = [...st.continueGate.readyPlayerIds, conn.playerId];
        }
        const req = st.handoffRequiredIds || [];
        if (req.length > 0) {
          if (req.every((id) => confirmed.has(id))) {
            this.triggerContinueGateAdvance();
            return;
          }
        } else if (st.continueGate.readyPlayerIds.length >= st.continueGate.neededCount) {
          this.triggerContinueGateAdvance();
          return;
        }
        this.broadcastState();
        return;
      }

      // CHAOS HANDLERS
      case 'chaos-ack-apply': {
        this.applyAndFinishChaos();
        return;
      }

      case 'chaos-pivot-swap': {
        // demographic-pivot retired — safe no-op
        return;
      }

      case 'chaos-hot-potato-pass': {
        if (!conn.playerId || st.phase !== 'chaos' || st.chaos?.eventId !== 'hot-potato') return;
        if (st.chaos.bombExploded) return;
        if (st.chaos.bombHolderId !== conn.playerId) return;
        if (!st.players[msg.targetId] || msg.targetId === conn.playerId) return;
        const history = st.chaos.passHistory || [conn.playerId];
        st.chaos.passHistory = [...history, msg.targetId].slice(-12);
        st.chaos.bombHolderId = msg.targetId;
        st.chaos.bombHoldSince = Date.now();
        this.broadcastState();
        return;
      }

      case 'vote-continue': {
        if (!conn.playerId || !st.continueGate || this.isGameFrozen()) return;
        // During a Physical Gift Handoff Gate, only required swapping players may advance it!
        if (st.handoffRequiredIds && st.handoffRequiredIds.length > 0) {
          if (!st.handoffRequiredIds.includes(conn.playerId)) return;
          this.handleMessage(conn, { type: 'confirm-handoff' });
          return;
        }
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
        const isLastRound = st.roundType === 'finale' || st.currentRound >= st.totalRounds;
        const lockRounds = st.roundType === 'shuffle' || isLastRound ? 1 : 2;
        target.padlockRoundsLeft = lockRounds;
        st.chaos.padlockTargetId = target.id;
        st.chaos.applied = true;
        const durLabel = lockRounds === 1 ? 'the rest of this round' : 'the next 2 rounds';
        this.logEvent(`🔒 ${target.name}'s gift is PADLOCKED for ${durLabel}!`);
        this.saySanta(
          `Clang! Player ${target.playerNumber} (${target.name})'s gift is padlocked tight for ${durLabel}! Nobody can touch it!`,
          'dramatic',
          [playerClipId(target.playerNumber), lockRounds === 1 ? 'chaos-padlock-done-1' : 'chaos-padlock-done-2']
        );
        // Smart Hybrid Pacing: 8s auto-advance on non-physical Padlock lock!
        this.startContinueGate(
          `${target.name}'s gift is Padlocked! Continuing in 8s…`,
          'Continue →',
          8,
          () => this.applyAndFinishChaos()
        );
        return;
      }

      // 1v1 / TARGETED CHALLENGE SELECTION (Enforces Lock + 1-Turn Hot-Seat Cooldown!)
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
        const { targets, relaxedCooldown } = getEligibleChallengeTargets(st, attackerId);
        if (!relaxedCooldown && !targets.includes(target.id) && isPlayerOnHotSeatCooldown(target, st.globalTurnCounter)) {
          this.sendTo(conn.ws, {
            type: 'error',
            message: `${target.name} is on a 1-turn breather! Pick another rival.`,
          });
          return;
        }
        target.lastTargetedTurn = st.globalTurnCounter;
        target.targetedCountThisRound = (target.targetedCountThisRound || 0) + 1;
        this.startMiniGameMatch('1v1', attackerId, target.id);
        return;
      }

      // BONUS CARDS (Retired — replaced by non-blocking Winner Gift Peeks!)
      case 'bonus-card-pause':
      case 'bonus-card-cancel':
      case 'bonus-card-confirm': {
        return;
      }

      // MINI-GAME ACTIONS (With 4s First-Time Watch Lock + 9-20P Ready Quorum!)
      case 'mg-ready': {
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        const mg = st.miniGame;
        if (mg.introStage !== 'ready' && mg.quickDrawStage !== 'ready') return;
        if (!mg.participantIds.includes(conn.playerId)) return;
        const ready = new Set(mg.readyPlayerIds || []);
        ready.add(conn.playerId);
        mg.readyPlayerIds = Array.from(ready);
        mg.statusText[conn.playerId] = 'Ready ✓';
        const watchLockActive = Boolean(mg.firstPlayLockUntil && Date.now() < mg.firstPlayLockUntil - 150);
        if (!watchLockActive && this.isMiniGameReadyQuorumMet(mg)) {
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
        if (msg.finished) {
          mg.finished[conn.playerId] = true;
          mg.finishTimesMs = {
            ...(mg.finishTimesMs || {}),
            [conn.playerId]: Math.max(100, Date.now() - mg.startedAt),
          };
        }

        // Instant Finish-Line Victory in Gift Stacker (per-pod aware!)
        if (mg.gameId === 'present-stacker' && msg.finished && msg.score >= 1000) {
          const myPod = mg.pods?.find((p) => p.participantIds.includes(conn.playerId!));
          if (!myPod || myPod.isMainEvent) {
            this.resolveMiniGame(conn.playerId);
            return;
          } else if (!myPod.winnerId) {
            myPod.winnerId = conn.playerId;
            myPod.finished = true;
            mg.statusText[conn.playerId] = '🏆 Pod Winner!';
          }
        }

        this.checkMiniGameCompletion();
        this.scheduleThrottledBroadcast();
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
        if (!conn.playerId || st.phase !== 'minigame' || !st.miniGame) return;
        const mg = st.miniGame;
        if (mg.stage !== 'playing' || mg.introStage !== 'active') return;
        if (!mg.participantIds.includes(conn.playerId)) return;

        if (mg.rpsPods && mg.pods && mg.pods.length > 1) {
          const myPod = mg.pods.find((p) => p.participantIds.includes(conn.playerId!));
          if (!myPod) return;
          const podRps = mg.rpsPods[myPod.podId];
          if (!podRps || podRps.winnerId || podRps.currentRound.resolved || podRps.currentRound.choices[conn.playerId]) return;
          podRps.currentRound.choices[conn.playerId] = msg.choice;
          mg.statusText[conn.playerId] = 'Locked In! ✓';
          if (myPod.isMainEvent) {
            mg.rps = { wins: podRps.wins, currentRound: podRps.currentRound, targetWins: podRps.targetWins };
          }
          this.checkRpsPodRound(mg, myPod.podId);
          this.broadcastState();
          return;
        }

        if (!mg.rps) return;
        const rps = mg.rps;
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
        const qElapsed = Math.max(50, Date.now() - (this.triviaQuestionStartedAt || mg.startedAt));
        mg.finishTimesMs = {
          ...(mg.finishTimesMs || {}),
          [conn.playerId]: (mg.finishTimesMs?.[conn.playerId] || 0) + qElapsed,
        };
        mg.statusText[conn.playerId] = 'Locked In! ✓';
        if (mg.participantIds.every((id) => triv.answers[id] !== undefined)) {
          this.gradeTriviaRound();
          return;
        }
        this.scheduleThrottledBroadcast();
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

        const myPod = mg.pods?.find((p) => p.participantIds.includes(conn.playerId!));
        // Lock inputs per pod once that pod has a finish-line winner!
        if (myPod ? myPod.finished : Object.values(mg.finished).some(Boolean)) return;

        const prev = race.progress[conn.playerId] || 0;
        const clamped = Math.max(prev, Math.min(race.targetPresses, Math.floor(msg.count)));
        if (clamped <= prev) return;

        race.progress[conn.playerId] = clamped;
        mg.scores[conn.playerId] = clamped;
        mg.statusText[conn.playerId] = 'Racing…';

        if (clamped >= race.targetPresses) {
          mg.finished[conn.playerId] = true;
          const elapsed = Math.max(1000, Date.now() - mg.startedAt);
          race.finishTimesMs[conn.playerId] = elapsed;
          mg.finishTimesMs = { ...(mg.finishTimesMs || {}), [conn.playerId]: elapsed };
          mg.statusText[conn.playerId] = '🏁 Finished 1st!';
          if (myPod) {
            myPod.finished = true;
            myPod.winnerId = conn.playerId;
          }
          this.broadcastState();

          // Main Event finish triggers the 5.4s cinematic finish-line crossing + resolves all pods!
          if (!myPod || myPod.isMainEvent) {
            const firstWinnerId = conn.playerId;
            this.quickDrawTimers.push(
              setTimeout(() => {
                if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage === 'results') return;
                this.resolveMiniGame(firstWinnerId);
              }, 5400)
            );
          }
          return;
        }

        this.scheduleThrottledBroadcast();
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
            [playerClipId(holder.playerNumber), 'wins-quick']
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
          mg.finishTimesMs = {
            ...(mg.finishTimesMs || {}),
            [conn.playerId]: Math.max(100, Date.now() - mg.startedAt),
          };
          mg.statusText[conn.playerId] = `Locked In! ✓ (${placedCount})`;
          if (mg.participantIds.every((id) => mem.guessedDone[id])) {
            this.enterNaughtyMemoryReveal();
            return;
          }
        } else {
          mg.statusText[conn.playerId] = `${placedCount} placed…`;
        }
        this.scheduleThrottledBroadcast();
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

      // WINNER REWARDS (Direct Phone Gift Handoffs on Steal/Swap; Smart 8s Auto-Advance on Keep!)
      case 'reward-1v1': {
        if (st.phase !== 'reward' || !st.reward || st.reward.mode !== '1v1' || st.reward.resolved) return;
        if (conn.role === 'player' && conn.playerId !== st.reward.winnerId) return;
        const winner = st.players[st.reward.winnerId];
        if (!winner) return;
        winner.roundLocked = true;
        st.reward.resolved = true;

        if (
          msg.action === 'steal' &&
          msg.targetId &&
          st.reward.participantIds.includes(msg.targetId) &&
          msg.targetId !== winner.id
        ) {
          const snapshot: Record<string, string> = {
            [winner.id]: winner.giftId,
            [msg.targetId]: st.players[msg.targetId].giftId,
          };
          const handoffs = this.buildHandoffsFromPairs([[winner.id, msg.targetId]], snapshot);
          swapPlayerGifts(st, winner.id, msg.targetId);
          this.triggerSwapAnim([[winner.id, msg.targetId]], `${winner.name} stole ${st.players[msg.targetId].name}'s gift!`);
          st.reward.summary = `${winner.name} STOLE ${st.players[msg.targetId].name}'s gift — now locked for Round ${st.currentRound}!`;
          this.logEvent(`🎁 ${winner.name} stole ${st.players[msg.targetId].name}'s gift!`);
          this.saySanta(
            `Player ${winner.playerNumber} (${winner.name}) takes ${st.players[msg.targetId].name}'s gift and locks it down for the rest of the round!`,
            'celebrate',
            [playerClipId(winner.playerNumber), 'reward-stole']
          );
          this.startHandoffGate(
            'Swap gifts now! Tap Got My Gift once handed off.',
            '✅ Got My Gift',
            handoffs,
            () => this.finishTurn(),
            35
          );
        } else {
          st.reward.summary = `${winner.name} chose to KEEP their current gift — now locked for the rest of Round ${st.currentRound}!`;
          this.logEvent(`🛡️ ${winner.name} kept their gift and locked it for the round!`);
          this.saySanta(
            `Player ${winner.playerNumber} (${winner.name}) loves what they're holding! Their gift is locked tight for the rest of the round!`,
            'jolly',
            [playerClipId(winner.playerNumber), 'reward-kept']
          );
          this.startContinueGate(
            'Gift locked! Next turn starting in 8s…',
            'Next Turn →',
            8,
            () => this.finishTurn()
          );
        }
        return;
      }

      case 'reward-brawl': {
        if (st.phase !== 'reward' || !st.reward || st.reward.mode !== 'brawl' || st.reward.resolved) return;
        if (conn.role === 'player' && conn.playerId !== st.reward.winnerId) return;
        const winner = st.players[st.reward.winnerId];
        if (!winner) return;
        st.reward.resolved = true;

        if (
          msg.action === 'steal' &&
          msg.targetA &&
          st.players[msg.targetA] &&
          msg.targetA !== winner.id &&
          !isPlayerLocked(st.players[msg.targetA])
        ) {
          const snapshot: Record<string, string> = {
            [winner.id]: winner.giftId,
            [msg.targetA]: st.players[msg.targetA].giftId,
          };
          const handoffs = this.buildHandoffsFromPairs([[winner.id, msg.targetA]], snapshot);
          swapPlayerGifts(st, winner.id, msg.targetA);
          this.triggerSwapAnim([[winner.id, msg.targetA]], `${winner.name} stole ${st.players[msg.targetA].name}'s gift!`);
          st.reward.summary = `${winner.name} STOLE ${st.players[msg.targetA].name}'s gift! (Brawl gifts stay unlocked!)`;
          this.logEvent(`🏆 Winner ${winner.name} stole ${st.players[msg.targetA].name}'s gift!`);
          this.saySanta(
            `Victory steal! Player ${winner.playerNumber} (${winner.name}) snatches ${st.players[msg.targetA].name}'s gift!`,
            'celebrate',
            [playerClipId(winner.playerNumber), 'reward-brawl-stole']
          );
          this.startHandoffGate(
            'Swap gifts now! Tap Got My Gift once handed off.',
            '✅ Got My Gift',
            handoffs,
            () => this.finishTurn(),
            35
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
          const snapshot: Record<string, string> = {
            [msg.targetA]: st.players[msg.targetA].giftId,
            [msg.targetB]: st.players[msg.targetB].giftId,
          };
          const handoffs = this.buildHandoffsFromPairs([[msg.targetA, msg.targetB]], snapshot);
          swapPlayerGifts(st, msg.targetA, msg.targetB);
          this.triggerSwapAnim([[msg.targetA, msg.targetB]], `${winner.name} forced a swap!`);
          st.reward.summary = `${winner.name} forced ${st.players[msg.targetA].name} & ${st.players[msg.targetB].name} to SWAP gifts!`;
          this.logEvent(`🔀 Winner ${winner.name} forced ${st.players[msg.targetA].name} & ${st.players[msg.targetB].name} to swap!`);
          this.saySanta(
            `Mischievous! Player ${winner.playerNumber} (${winner.name}) forces ${st.players[msg.targetA].name} and ${st.players[msg.targetB].name} to swap gifts!`,
            'celebrate',
            [playerClipId(winner.playerNumber), 'reward-brawl-swap']
          );
          this.startHandoffGate(
            'Forced swap! Hand off gifts and tap Got My Gift.',
            '✅ Got My Gift',
            handoffs,
            () => this.finishTurn(),
            35
          );
        } else {
          st.reward.summary = `${winner.name} chose to KEEP their current gift!`;
          this.logEvent(`🏆 Winner ${winner.name} kept their gift!`);
          this.saySanta(
            `Player ${winner.playerNumber} (${winner.name}) keeps their current gift!`,
            'jolly',
            [playerClipId(winner.playerNumber), 'reward-kept']
          );
          this.startContinueGate(
            'Next turn starting in 8s…',
            'Next Turn →',
            8,
            () => this.finishTurn()
          );
        }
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
        this.nextPriorityActivePlayerId = null;
        this.miniGamePlayCounts = {};
        this.lastMiniGameId = null;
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
              stealCount: 0,
            };
            fresh.players[p.id] = {
              ...p,
              playerNumber: idx + 1,
              giftId,
              padlockRoundsLeft: 0,
              roundLocked: false,
              safeShieldRounds: 0,
              activeTurnsTaken: 0,
              lastTargetedTurn: -99,
              targetedCountThisRound: 0,
              miniGameCount: 0,
              miniGameWins: 0,
              groupAvoidPingsLeft: 0,
              bonusCard: null,
              bonusCardUsed: false,
              peeksAvailable: 0,
              peeksUsedCount: 0,
              hasPendingPeek: false,
              peekedGiftIds: [giftId],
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
        // Reset everyone's gifts, locks, and peeks, then immediately restart Round 1!
        st.seatOrder.forEach((pid, idx) => {
          const p = st.players[pid];
          const origGift = Object.values(st.gifts).find((g) => g.originalOwnerId === pid);
          if (origGift) {
            p.giftId = origGift.id;
            origGift.stealCount = 0;
          }
          p.padlockRoundsLeft = 0;
          p.roundLocked = false;
          p.safeShieldRounds = 0;
          p.activeTurnsTaken = 0;
          p.lastTargetedTurn = -99;
          p.targetedCountThisRound = 0;
          p.miniGameCount = 0;
          p.miniGameWins = 0;
          p.groupAvoidPingsLeft = 0;
          p.bonusCard = null;
          p.bonusCardUsed = false;
          p.peeksAvailable = 0;
          p.peeksUsedCount = 0;
          p.hasPendingPeek = false;
          p.peekedGiftIds = [p.giftId];
          if (st.gifts[p.giftId]) st.gifts[p.giftId].labelNumber = idx + 1;
        });
        st.seatingLocked = true;
        st.currentRound = 0;
        st.globalTurnCounter = 0;
        st.playedGameCounts = {};
        st.bonusCardsDealt = false;
        st.chaos = null;
        st.announcement = null;
        st.miniGame = null;
        st.reward = null;
        st.pendingHandoffs = null;
        st.handoffConfirmedIds = [];
        st.handoffRequiredIds = [];
        st.nonBlockingPeekToast = null;
        st.superlatives = null;
        this.nextPriorityActivePlayerId = null;
        st.peekWavePlan = buildPeekWavePlan(st.seatOrder, st.totalRounds);
        st.turnsPerRound = getTurnsForRound(st.seatOrder.length, 'shuffle');
        this.miniGamePlayCounts = {};
        this.lastMiniGameId = null;
        this.logEvent('🔄 Game restarted from Round 1!');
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
      st.pendingHandoffs = null;
      st.handoffConfirmedIds = [];
      st.handoffRequiredIds = [];
      st.superlatives = this.computePartySuperlatives();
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
    st.turnsPerRound = getTurnsForRound(st.seatOrder.length, st.roundType);
    st.turnInRound = 0;
    this.usedChaosInRound.clear();
    this.lastChaosId = null;

    // Reset per-round locks, hot-seat round counters, & decrement padlocks/safe-shields
    for (const p of Object.values(st.players)) {
      p.roundLocked = false;
      p.targetedCountThisRound = 0;
      if (p.padlockRoundsLeft > 0) {
        p.padlockRoundsLeft -= 1;
      }
      if ((p.safeShieldRounds ?? 0) > 0) {
        p.safeShieldRounds -= 1;
      }
    }

    // Grant 1 Free Baseline Gift Peek to every player at the start of the first Action Round (R2)!
    const peekIds = st.peekWavePlan[st.currentRound] || [];
    let grantedBaselinePeeks = 0;
    for (const pid of peekIds) {
      if (st.players[pid]) {
        const res = this.grantWinnerPeek(pid);
        if (res === 'peek') grantedBaselinePeeks += 1;
      }
    }
    if (grantedBaselinePeeks > 0) {
      this.logEvent('🔍 Everyone received 1 Free Secret Gift Peek! Open My Peek List anytime!');
    }

    const roundTitle =
      st.roundType === 'shuffle'
        ? 'The Shuffle Warm-Up — Quick Chaos Swaps!'
        : st.roundType === 'middle'
          ? 'The Steals & Secret Peeks — Mini-Games Unlocked!'
          : 'Sudden Death Finale — Final Steals & Chaos!';

    st.phase = 'round-intro';
    this.logEvent(`🔔 Round ${st.currentRound} of ${st.totalRounds}: ${roundTitle}`);
    if (st.currentRound === 1) {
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
            ? grantedBaselinePeeks > 0
              ? 'peek-bonus-intro'
              : 'round-middle'
            : 'round-finale';
      this.saySanta(
        `Round ${st.currentRound} of ${st.totalRounds}: ${roundTitle}${
          grantedBaselinePeeks > 0 ? ' Every player just earned a free Secret Gift Peek on their phone!' : ''
        }`,
        st.roundType === 'finale' ? 'dramatic' : 'jolly',
        [roundClip]
      );
    }
    // Smart Hybrid Pacing: crisp 8-second auto-advance directly into Turn 1 (no bonus-deal, no double-gate!)
    this.startContinueGate(
      `Round ${st.currentRound} starting in 8s!`,
      `Start Round ${st.currentRound} →`,
      8,
      () => this.startNextTurn()
    );
  }

  private startNextTurn() {
    const st = this.stateData!;
    this.clearTimers();
    st.turnInRound += 1;
    st.globalTurnCounter = (st.globalTurnCounter || 0) + 1;

    // Fair Turn Bag: lowest activeTurnsTaken -> lowest miniGameCount -> random (respecting RPS Bye priority!)
    const activeId = selectNextActivePlayer(st, this.nextPriorityActivePlayerId);
    this.nextPriorityActivePlayerId = null;
    if (!activeId || !st.players[activeId]) return;
    st.players[activeId].activeTurnsTaken = (st.players[activeId].activeTurnsTaken || 0) + 1;
    st.activePlayerId = activeId;

    // Round 1 Shuffle Warm-Up: rapid circle-free Chaos events
    if (st.roundType === 'shuffle') {
      this.startChaosEvent(activeId);
      return;
    }

    const roll = Math.random();
    if (st.roundType === 'middle') {
      const canBrawl = st.seatOrder.length >= 3;
      if (roll < 0.5) {
        this.start1v1TargetSelect(activeId);
      } else if (roll < 0.82 && canBrawl) {
        this.startMiniGameMatch('brawl', activeId, null);
      } else {
        this.startChaosEvent(activeId);
      }
      return;
    }

    // Finale: high-stakes targeted steals, brawls, and chaos
    if (roll < 0.48) {
      this.start1v1TargetSelect(activeId);
    } else if (roll < 0.78 && st.seatOrder.length >= 3) {
      this.startMiniGameMatch('brawl', activeId, null);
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
    st.pendingHandoffs = null;
    st.handoffConfirmedIds = [];
    st.handoffRequiredIds = [];
    st.activePlayerId = null;

    // Smart Hybrid Pacing: zero redundant `turn-idle` double gate!
    if (st.turnInRound >= st.turnsPerRound) {
      this.beginNextRound();
    } else {
      this.startNextTurn();
    }
  }

  // ===================== CIRCLE-FREE CHAOS EVENTS =====================

  private startChaosEvent(triggeredById: string, forcedEvent?: ChaosEventId) {
    const st = this.stateData!;
    const allEvents: ChaosEventId[] = [...ACTIVE_CHAOS_IDS]; // Zero demographic-pivot!
    let eventId: ChaosEventId | undefined =
      forcedEvent && forcedEvent !== 'demographic-pivot' ? forcedEvent : undefined;
    if (!eventId) {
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
      // Circle-Free Sleigh-Chain Scramble: splits 8-20P into tidy 4-6P closed sub-loops!
      const { passMap, subLoops } = computeSleighChainSubLoops(st.seatOrder, st.players);
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description:
          subLoops.length > 1
            ? `Sleigh-Chain Scramble! ${subLoops.length} tidy handoff loops — check your phone for who gets your gift!`
            : 'Sleigh-Chain Scramble! Check your phone for who gets your gift — Padlocked gifts hold tight!',
        passMap,
        subLoops,
        applied: false,
      };
      const handoffs = this.buildHandoffsFromPassMap(passMap);
      this.saySanta(
        'Sleigh-Chain Scramble! Check your phones and hand your gift directly to your assigned partner!',
        'jolly',
        ['chaos-gift-shuffle']
      );
      this.logEvent(`${meta.emoji} Chaos Event: ${meta.name}`);
      this.startHandoffGate(
        'Follow your phone to hand off your gift! Tap Got My Gift once complete.',
        '✅ Got My Gift',
        handoffs,
        () => this.applyAndFinishChaos(),
        Object.keys(passMap).length === 0 ? 8 : 35
      );
      return;
    } else if (eventId === 'cross-fire') {
      // Circle-Free Mystery Cross-Fire: random direct partner pairs!
      const { pairs, sitOutPlayerId } = computeMysteryCrossFirePairs(st.seatOrder, st.players);
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description: sitOutPlayerId
          ? `Mystery Cross-Fire! Trade gifts directly with your paired partner on your phone! ${st.players[sitOutPlayerId].name} sits this one out safely.`
          : 'Mystery Cross-Fire! Trade gifts directly with your paired partner shown on your phone!',
        pairs,
        sitOutPlayerId,
        applied: false,
      };
      const handoffs = this.buildHandoffsFromPairs(pairs);
      this.saySanta(
        'Mystery Cross-Fire! Check your phone and trade presents directly with your paired partner!',
        'dramatic',
        ['chaos-crossfire']
      );
      this.logEvent(`${meta.emoji} Chaos Event: ${meta.name}`);
      this.startHandoffGate(
        'Trade gifts with your Mystery Cross-Fire partner! Tap Got My Gift once swapped.',
        '✅ Got My Gift',
        handoffs,
        () => this.applyAndFinishChaos(),
        pairs.length === 0 ? 8 : 35
      );
      return;
    } else if (eventId === 'hot-potato') {
      const fuseMs = 9500 + Math.floor(Math.random() * 5500);
      const now = Date.now();
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description: 'Tap another player to pass the ticking bomb! Hold it 2.5s and it auto-jumps!',
        bombHolderId: triggeredById,
        bombHoldSince: now,
        bombExplodeAt: now + fuseMs,
        bombExploded: false,
        passHistory: [triggeredById],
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
      const isLastRound = st.roundType === 'finale' || st.currentRound >= st.totalRounds;
      const lockRounds = st.roundType === 'shuffle' || isLastRound ? 1 : 2;
      const durLabel = lockRounds === 1 ? 'the rest of this round' : 'the next 2 rounds';
      st.chaos = {
        eventId,
        triggeredById,
        title: `${meta.emoji} ${meta.name}`,
        description: `${actor.name} chooses ANY player's gift to PADLOCK for ${durLabel}!`,
        padlockTargetId: null,
        applied: false,
      };
      this.saySanta(
        `Padlock power! Player ${actor.playerNumber} (${actor.name}), pick any gift to lock down for ${durLabel}!`,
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
              `${st.players[target].name}'s gift is Padlocked! Continuing in 8s…`,
              'Continue →',
              8,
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
      if (st.pausedBy) {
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

      // Bot auto-pass within 1.1s, OR human 2.5s auto-jump rule!
      const holdDuration = now - (st.chaos.bombHoldSince || now);
      const jumpThreshold = holder?.isBot ? 1100 : 2500;
      if (holdDuration >= jumpThreshold) {
        const others = st.seatOrder.filter((id) => id !== holderId);
        if (others.length > 0) {
          const nextHolder = pickRandom(others);
          const history = st.chaos.passHistory || [holderId];
          st.chaos.passHistory = [...history, nextHolder].slice(-12);
          st.chaos.bombHolderId = nextHolder;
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

    // Circle-Free Chain-Reaction Blast: 6+ players => Bomb Holder + last 2 unique passers (3 total)!
    if (st.seatOrder.length >= 6) {
      const recentPassers = [...(st.chaos.passHistory || [])]
        .reverse()
        .filter((id, idx, arr) => id !== holderId && st.players[id] && arr.indexOf(id) === idx);
      const extras = recentPassers.slice(0, 2);
      if (extras.length < 2) {
        const filler = shuffleArray(
          st.seatOrder.filter((id) => id !== holderId && !extras.includes(id))
        );
        while (extras.length < 2 && filler.length > 0) {
          extras.push(filler.shift()!);
        }
      }
      blownUp = [holderId, ...extras];
    }

    // Strictly protect ALL padlocked gifts — pair unlocked blown-up players ONLY against unlocked safePool!
    const unlockedBlownUp = blownUp.filter((id) => !isPlayerPadlocked(st.players[id]));
    const safePool = shuffleArray(
      st.seatOrder.filter((id) => !blownUp.includes(id) && !isPlayerPadlocked(st.players[id]))
    );

    const swapPairs: [string, string][] = [];
    const pairCount = Math.min(unlockedBlownUp.length, safePool.length);
    for (let i = 0; i < pairCount; i++) {
      swapPairs.push([unlockedBlownUp[i], safePool[i]]);
    }

    st.chaos.blownUpIds = blownUp;
    st.chaos.bombSwapPairs = swapPairs;
    const handoffs = this.buildHandoffsFromPairs(swapPairs);
    const names = blownUp.map((id) => st.players[id]?.name).join(', ');
    this.logEvent(`💥 BOOM! Hot Potato Chain Blast caught ${names}!`);
    this.saySanta(
      `KABOOM! ${names} got caught in the chain blast! Check your phones for your mandatory gift swaps!`,
      'dramatic',
      ['chaos-hot-potato-boom']
    );
    if (swapPairs.length === 0) {
      this.startContinueGate(
        'Padlocks blocked the blast swaps! Continuing in 8s…',
        'Continue →',
        8,
        () => this.applyAndFinishChaos()
      );
    } else {
      this.startHandoffGate(
        'Execute the Hot Potato blast swaps! Tap Got My Gift once swapped.',
        '✅ Got My Gift',
        handoffs,
        () => this.applyAndFinishChaos(),
        35
      );
    }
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
          if (st.gifts[snapshot[fromId]]) {
            st.gifts[snapshot[fromId]].stealCount = (st.gifts[snapshot[fromId]].stealCount ?? 0) + 1;
          }
          pairs.push([fromId, toId]);
        }
        this.triggerSwapAnim(pairs, 'Sleigh-Chain Scramble!');
        c.applied = true;
      } else if (c.eventId === 'cross-fire' && c.pairs) {
        for (const [a, b] of c.pairs) {
          swapPlayerGifts(st, a, b);
        }
        this.triggerSwapAnim(c.pairs, 'Mystery Cross-Fire Swaps!');
        c.applied = true;
      } else if (c.eventId === 'hot-potato' && c.bombExploded && c.bombSwapPairs) {
        for (const [a, b] of c.bombSwapPairs) {
          swapPlayerGifts(st, a, b);
        }
        this.triggerSwapAnim(c.bombSwapPairs, 'Hot Potato Chain Blast Swaps!');
        c.applied = true;
      }
    }

    this.finishTurn();
  }

  // ===================== TARGETED CHALLENGE & DIRECT MINI-GAME ENGINE =====================

  private start1v1TargetSelect(attackerId: string) {
    const st = this.stateData!;
    const { targets } = getEligibleChallengeTargets(st, attackerId);
    if (targets.length === 0) {
      // Everyone else is locked; fall back to Sleigh-Chain Scramble
      this.startChaosEvent(attackerId, 'conveyor-belt');
      return;
    }
    st.phase = 'challenge-select';
    st.activePlayerId = attackerId;
    const attacker = st.players[attackerId];
    this.logEvent(`⚔️ ${attacker.name} gets to target a rival for a Steal Showdown!`);
    this.saySanta(
      `Player ${attacker.playerNumber} (${attacker.name}), pick your target rival on your phone for a Steal Showdown!`,
      'dramatic',
      [playerClipId(attacker.playerNumber), 'challenge-1v1']
    );
    this.broadcastState();

    if (attacker.isBot) {
      this.botTimer = setTimeout(() => {
        if (st.phase === 'challenge-select' && st.activePlayerId === attackerId) {
          const targetId = pickRandom(targets);
          if (st.players[targetId]) {
            st.players[targetId].lastTargetedTurn = st.globalTurnCounter;
            st.players[targetId].targetedCountThisRound = (st.players[targetId].targetedCountThisRound || 0) + 1;
          }
          this.startMiniGameMatch('1v1', attackerId, targetId);
        }
      }, 1800);
    } else {
      // Safety auto-pick after 45s (respects pause!)
      this.botTimer = setTimeout(() => {
        if (st.phase === 'challenge-select' && st.activePlayerId === attackerId && !st.pausedBy) {
          const targetId = pickRandom(targets);
          if (st.players[targetId]) {
            st.players[targetId].lastTargetedTurn = st.globalTurnCounter;
            st.players[targetId].targetedCountThisRound = (st.players[targetId].targetedCountThisRound || 0) + 1;
          }
          this.startMiniGameMatch('1v1', attackerId, targetId);
        }
      }, 45000);
    }
  }

  /**
   * Weighted mini-game selector: strongly favors games that haven't been played yet (6x decay per play + extra back-to-back penalty)
   * so the group experiences all 14 mini-games across the party!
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

  private getRuleClipId(gameId: MiniGameId): string {
    const known: Partial<Record<MiniGameId, string>> = {
      'santa-toss': 'rules-santa-toss',
      'present-stacker': 'rules-present-stacker',
      'quick-draw': 'rules-quick-draw',
      'elf-assembly': 'rules-elf-assembly',
      'shake-off': 'rules-shake-off',
      'snowball-sniper': 'rules-snowball-sniper',
      'drawing-challenge': 'rules-drawing-challenge',
      'naughty-memory': 'rules-naughty-memory',
      rps: 'rules-rps',
      'carol-mashup': 'rules-carol-mashup',
      'holiday-trivia': 'rules-holiday-trivia',
      'sleigh-slalom': 'rules-sleigh-slalom',
      'majority-rules': 'rules-majority-rules',
      'pass-defuse': 'rules-pass-defuse',
    };
    return known[gameId] || `mg-${gameId}`;
  }

  /**
   * 9-20P Ready Quorum Check:
   * - Classic / Practice / Spotlight Vote: 100% of connected human participants (plus bots).
   * - Large-group Parallel Pods (9-20P): 100% of Main Event Pod humans + >= 75% of Side Pod humans.
   * - Large-group Bounty All-Play (9-20P): Attacker + Bounty Target (if human) + >= 75% of all connected humans.
   */
  private isMiniGameReadyQuorumMet(mg: MiniGameState): boolean {
    const st = this.stateData!;
    const ready = new Set(mg.readyPlayerIds || []);
    const allIds = mg.participantIds;

    // Bots always count once ready (or auto-ready shortly)
    const connectedHumans = allIds.filter((id) => {
      const p = st.players[id];
      return p && !p.isBot && p.connected;
    });

    if (connectedHumans.length === 0) {
      return allIds.every((id) => ready.has(id));
    }

    if (st.practiceMode || allIds.length < 9 || mg.playMode === 'classic' || mg.playMode === 'spotlight-vote') {
      return connectedHumans.every((id) => ready.has(id)) &&
        allIds.filter((id) => st.players[id]?.isBot).every((id) => ready.has(id));
    }

    if (mg.playMode === 'parallel-pods' && mg.pods && mg.pods.length > 1) {
      const mainPod = mg.pods[0];
      const mainHumans = mainPod.participantIds.filter((id) => st.players[id] && !st.players[id].isBot && st.players[id].connected);
      if (!mainHumans.every((id) => ready.has(id))) return false;
      const sideHumans = connectedHumans.filter((id) => !mainPod.participantIds.includes(id));
      if (sideHumans.length === 0) return true;
      const sideReadyCount = sideHumans.filter((id) => ready.has(id)).length;
      return sideReadyCount >= Math.ceil(sideHumans.length * 0.75);
    }

    // Bounty All-Play quorum at 9-20P
    const mustReady = [mg.attackerId, mg.bountyTargetId].filter(
      (id): id is string => Boolean(id && connectedHumans.includes(id))
    );
    if (!mustReady.every((id) => ready.has(id))) return false;
    const readyHumans = connectedHumans.filter((id) => ready.has(id)).length;
    return readyHumans >= Math.ceil(connectedHumans.length * 0.75);
  }

  /**
   * Direct Single-Stage Mini-Game Launcher (No Bonus Cards, No 7s game-announce lockout!):
   * Builds 3-tier match/pod assignments, sets 4s first-time watch lock (0s on repeats/practice),
   * and enters `phase: 'minigame'` (`introStage: 'ready'`) immediately!
   */
  private startMiniGameMatch(
    requestedMode: '1v1' | 'brawl',
    attackerId: string,
    targetId: string | null,
    forcedGameId?: MiniGameId,
    explicitParticipants?: string[],
    saboteurEffect: SaboteurEffect | null = null
  ) {
    const st = this.stateData!;
    this.clearTimers();

    const totalPlayers = st.seatOrder.length;
    let gameId = forcedGameId && !MINI_GAMES[forcedGameId]?.hidden ? forcedGameId : undefined;
    if (!gameId) {
      const basePool =
        totalPlayers >= 7
          ? ENABLED_MINI_GAME_IDS
          : requestedMode === 'brawl'
            ? BRAWL_GAME_IDS
            : HEAD_TO_HEAD_IDS;
      const pool = basePool.filter((g) => {
        if (g === 'pass-defuse' && totalPlayers < 3) return false;
        if (g === 'drawing-challenge' && totalPlayers <= 5 && requestedMode === 'brawl') return false;
        return true;
      });
      gameId = this.pickWeightedMiniGame(pool.length > 0 ? pool : ENABLED_MINI_GAME_IDS);
    }

    const plan = explicitParticipants
      ? {
          mode: requestedMode,
          playMode: (BOUNTY_ALL_PLAY_IDS.includes(gameId) && explicitParticipants.length >= 5
            ? 'bounty-all-play'
            : 'classic') as MiniGameState['playMode'],
          participantIds: [...explicitParticipants],
          pods: [
            {
              podId: 'pod-0',
              label: 'Main Event',
              isMainEvent: true,
              participantIds: [...explicitParticipants],
              winnerId: null,
            },
          ],
          bountyTargetId: targetId,
          byePlayerId: null,
        }
      : buildMiniGameMatchPlan(st, gameId, requestedMode, attackerId, targetId);

    if (plan.byePlayerId) {
      this.nextPriorityActivePlayerId = plan.byePlayerId;
    }

    const meta = MINI_GAMES[gameId];
    const now = Date.now();
    const priorPlayCount = st.playedGameCounts[gameId] || 0;
    const firstPlayLockMs = !st.practiceMode && priorPlayCount === 0 ? 4000 : 0;
    const firstPlayLockUntil = firstPlayLockMs > 0 ? now + firstPlayLockMs : 0;
    const readyHardCapMs = st.practiceMode ? 45000 : 20000;

    if (!st.practiceMode) {
      this.miniGamePlayCounts[gameId] = (this.miniGamePlayCounts[gameId] || 0) + 1;
      st.playedGameCounts[gameId] = priorPlayCount + 1;
      this.lastMiniGameId = gameId;
    }

    // Update fair-play participation counter
    for (const pid of plan.participantIds) {
      if (st.players[pid]) st.players[pid].miniGameCount += 1;
    }

    const scores: Record<string, number> = {};
    const eliminated: Record<string, boolean> = {};
    const finished: Record<string, boolean> = {};
    const statusText: Record<string, string> = {};
    for (const pid of plan.participantIds) {
      scores[pid] = 0;
      eliminated[pid] = false;
      finished[pid] = false;
      statusText[pid] = 'Press Start…';
    }

    const mg: MiniGameState = {
      mode: plan.mode,
      playMode: plan.playMode,
      attackerId,
      bountyTargetId: plan.bountyTargetId,
      gameId,
      participantIds: [...plan.participantIds],
      pods: plan.pods,
      byePlayerId: plan.byePlayerId,
      startedAt: now,
      endsAt: now + readyHardCapMs,
      stage: 'playing',
      introStage: 'ready',
      readyPlayerIds: [],
      firstPlayLockMs,
      firstPlayLockUntil,
      readyQuorumCapAt: now + readyHardCapMs,
      gameDurationMs: meta.durationSec * 1000,
      saboteurUserId: saboteurEffect ? '__practice_saboteur__' : null,
      saboteurEffect,
      saboteurEndsAt: 0,
      scores,
      eliminated,
      finished,
      finishTimesMs: {},
      statusText,
      bleachersReactions: [],
      rootingFor: {},
      seed: Math.floor(Math.random() * 100000),
      submissions: {},
      votes: {},
      winnerId: null,
      loserIds: [],
      peekWinnersIds: [],
      podWinnersSummary: [],
    };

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
      const rpsPods: Record<string, RpsPodState> = {};
      for (const pod of plan.pods) {
        const podWins: Record<string, number> = {};
        pod.participantIds.forEach((id) => (podWins[id] = 0));
        rpsPods[pod.podId] = {
          wins: podWins,
          targetWins: 2,
          winnerId: null,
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
      }
      mg.rpsPods = rpsPods;
      const mainRps = rpsPods['pod-0'];
      mg.rps = {
        wins: mainRps.wins,
        targetWins: mainRps.targetWins,
        currentRound: mainRps.currentRound,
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

    const mainIds = plan.pods[0]?.participantIds || plan.participantIds;
    const names =
      plan.playMode === 'bounty-all-play'
        ? `All ${plan.participantIds.length} Players`
        : plan.playMode === 'parallel-pods'
          ? `${plan.pods.length} Parallel Pods (${plan.participantIds.length} Players)`
          : mainIds.map((id) => st.players[id]?.name).join(' vs ');
    const modeLabel =
      plan.playMode === 'bounty-all-play'
        ? 'ALL-PLAY BOUNTY'
        : plan.playMode === 'parallel-pods'
          ? 'PARALLEL PODS'
          : plan.mode === 'brawl'
            ? 'GROUP BRAWL'
            : '1v1 DUEL';
    this.logEvent(`${meta.emoji} ${modeLabel}: ${meta.name} (${names})`);

    const ruleClip = this.getRuleClipId(gameId);
    const announceClips =
      !st.practiceMode && plan.playMode === 'bounty-all-play'
        ? ['announce-bounty', ruleClip]
        : !st.practiceMode && plan.playMode === 'parallel-pods'
          ? ['announce-multipod', ruleClip]
          : !st.practiceMode && plan.mode === '1v1' && mainIds.length === 2
            ? [
                playerClipId(st.players[mainIds[0]]?.playerNumber || 1),
                'vs',
                playerClipId(st.players[mainIds[1]]?.playerNumber || 2),
                ruleClip,
              ]
            : [ruleClip];
    this.saySanta(
      `${meta.name}! ${meta.instructions}`,
      st.practiceMode ? 'jolly' : 'dramatic',
      announceClips
    );
    this.broadcastState();

    // Bots automatically hit Ready right after the first-play watch lock clears (or 0.9s on repeats)
    const botParticipants = mg.participantIds.filter((id) => st.players[id]?.isBot);
    const botReadyDelay = Math.max(900, firstPlayLockMs + 150);
    if (botParticipants.length > 0) {
      this.quickDrawTimers.push(
        setTimeout(() => {
          if (st.phase !== 'minigame' || st.miniGame !== mg || mg.introStage !== 'ready') return;
          const ready = new Set(mg.readyPlayerIds || []);
          for (const botId of botParticipants) {
            ready.add(botId);
            mg.statusText[botId] = 'Ready ✓';
          }
          mg.readyPlayerIds = Array.from(ready);
          if (this.isMiniGameReadyQuorumMet(mg)) {
            this.beginMiniGameCountdown();
          } else {
            this.broadcastState();
          }
        }, botReadyDelay)
      );
    }

    // Re-check Ready Quorum right when the 4s first-time watch lock expires
    if (firstPlayLockMs > 0) {
      this.quickDrawTimers.push(
        setTimeout(() => {
          if (st.phase !== 'minigame' || st.miniGame !== mg || mg.introStage !== 'ready') return;
          if (this.isMiniGameReadyQuorumMet(mg)) {
            this.beginMiniGameCountdown();
          } else {
            this.broadcastState();
          }
        }, firstPlayLockMs + 50)
      );
    }

    // Ready Quorum hard cap (20s in Main Game, 45s in Arcade Practice) so an AFK phone never stalls!
    this.botTimer = setTimeout(() => {
      if (st.phase === 'minigame' && st.miniGame === mg && mg.introStage === 'ready' && !st.pausedBy) {
        mg.readyPlayerIds = [...mg.participantIds];
        this.beginMiniGameCountdown();
      }
    }, readyHardCapMs);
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
          if (mg.rpsPods && mg.pods && mg.pods.length > 1) {
            for (const pod of mg.pods) {
              this.beginRpsPodRound(mg, pod.podId, 1, true);
            }
            this.broadcastState();
          } else {
            this.beginRPSRound(mg, 1);
          }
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

        // Start game loop timers FIRST, then schedule active bot AI timers (so bot timers are NEVER wiped!)
        if (mg.gameId === 'phone-simon') {
          this.startSimonLoop();
        } else {
          this.startStandardMiniGameTimer();
        }
        this.scheduleBotMiniGamePlay(mg);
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
            const mainPool = mg.pods?.[0]?.participantIds || mg.participantIds;
            const maxPct = Math.max(...mainPool.map((id) => mem.percentages[id] ?? 0));
            let top = mainPool.filter((id) => (mem.percentages[id] ?? 0) === maxPct);
            if (top.length > 4) {
              // In 9-20P All-Play Bounty, narrow huge ties by fastest completion time before 2-dice tiebreaker!
              top = [...top]
                .sort((a, b) => (mg.finishTimesMs?.[a] ?? 999999) - (mg.finishTimesMs?.[b] ?? 999999))
                .slice(0, 4);
            }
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
    this.triviaQuestionStartedAt = Date.now();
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
            mg.finishTimesMs = {
              ...(mg.finishTimesMs || {}),
              [pid]: (mg.finishTimesMs?.[pid] || 0) + Math.max(50, Date.now() - this.triviaQuestionStartedAt),
            };
            mg.statusText[pid] = 'Locked In! ✓';
            if (mg.participantIds.every((id) => mg.trivia!.answers[id] !== undefined)) {
              this.gradeTriviaRound();
            } else {
              this.scheduleThrottledBroadcast();
            }
          }, botDelay)
        );
      }
    }

    // 15-second question deadline (+400ms transit grace)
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
            mg.trivia.answers[pid] = -1; // Timed out -> counts as wrong & adds full 15s penalty to tiebreak time!
            mg.finishTimesMs = {
              ...(mg.finishTimesMs || {}),
              [pid]: (mg.finishTimesMs?.[pid] || 0) + questionDurationMs,
            };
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

        // All 5 questions completed! Check for sole winner vs 2-dice tiebreaker (capped to top 4 fastest on huge All-Play ties)!
        const mainPool = mg.pods?.[0]?.participantIds || mg.participantIds;
        const maxScore = Math.max(...mainPool.map((id) => mg.scores[id] ?? 0));
        let top = mainPool.filter((id) => (mg.scores[id] ?? 0) === maxScore);
        if (top.length > 4) {
          top = [...top]
            .sort((a, b) => (mg.finishTimesMs?.[a] ?? 999999) - (mg.finishTimesMs?.[b] ?? 999999))
            .slice(0, 4);
        }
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
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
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
        } else if (!mg.defuse) {
          this.resolveMiniGame();
        }
      } else if (mg.stage === 'voting' && now >= mg.endsAt) {
        this.resolveMiniGame();
      }
    }, 350);
  }

  private startSimonLoop() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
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

  private pushRpsPodTimer(podId: string, timer: ReturnType<typeof setTimeout>) {
    const existing = this.rpsPodTimers.get(podId) || [];
    existing.push(timer);
    this.rpsPodTimers.set(podId, existing);
  }

  private beginRpsPodRound(mg: MiniGameState, podId: string, roundNum: number, skipBroadcast = false) {
    const st = this.stateData!;
    const pod = mg.pods?.find((p) => p.podId === podId);
    const podRps = mg.rpsPods?.[podId];
    if (st.phase !== 'minigame' || st.miniGame !== mg || !pod || !podRps || podRps.winnerId) return;

    this.clearRpsPodTimers(podId);
    const roundDurationMs = 6000;
    podRps.currentRound = {
      roundNum,
      choices: {},
      resolved: false,
      roundWinners: [],
      winningChoice: null,
      losingChoice: null,
      roundDurationMs,
    };
    if (pod.isMainEvent) {
      mg.rps = { wins: podRps.wins, targetWins: podRps.targetWins, currentRound: podRps.currentRound };
    }
    pod.participantIds.forEach((id) => {
      mg.statusText[id] = `Round ${roundNum} — Pick!`;
    });
    if (!skipBroadcast) {
      this.broadcastState();
    }

    const rpsChoices: RPSChoice[] = ['elf', 'deer', 'candy'];
    for (const pid of pod.participantIds) {
      if (st.players[pid]?.isBot) {
        const botDelay = 1100 + Math.floor(Math.random() * 900);
        this.pushRpsPodTimer(
          podId,
          setTimeout(() => {
            if (
              st.phase !== 'minigame' ||
              st.miniGame !== mg ||
              podRps.winnerId ||
              podRps.currentRound.roundNum !== roundNum ||
              podRps.currentRound.resolved ||
              podRps.currentRound.choices[pid]
            ) {
              return;
            }
            podRps.currentRound.choices[pid] = pickRandom(rpsChoices);
            mg.statusText[pid] = 'Locked In! ✓';
            this.checkRpsPodRound(mg, podId);
            this.broadcastState();
          }, botDelay)
        );
      }
    }

    this.pushRpsPodTimer(
      podId,
      setTimeout(() => {
        if (
          st.phase !== 'minigame' ||
          st.miniGame !== mg ||
          podRps.winnerId ||
          podRps.currentRound.roundNum !== roundNum ||
          podRps.currentRound.resolved
        ) {
          return;
        }
        for (const pid of pod.participantIds) {
          if (!podRps.currentRound.choices[pid]) {
            podRps.currentRound.choices[pid] = pickRandom(rpsChoices);
            mg.statusText[pid] = 'Auto-Pick ⚡';
          }
        }
        this.checkRpsPodRound(mg, podId);
        this.broadcastState();
      }, roundDurationMs + 350)
    );
  }

  private checkRpsPodRound(mg: MiniGameState, podId: string) {
    const st = this.stateData!;
    const pod = mg.pods?.find((p) => p.podId === podId);
    const podRps = mg.rpsPods?.[podId];
    if (!pod || !podRps || podRps.winnerId) return;
    const round = podRps.currentRound;
    if (round.resolved) return;
    if (!pod.participantIds.every((id) => round.choices[id])) return;

    this.clearRpsPodTimers(podId);
    round.resolved = true;
    const beats: Record<RPSChoice, RPSChoice> = { elf: 'deer', deer: 'candy', candy: 'elf' };
    const roundPoints: Record<string, number> = {};
    pod.participantIds.forEach((id) => (roundPoints[id] = 0));
    let winChoice: RPSChoice | null = null;
    let loseChoice: RPSChoice | null = null;

    for (const a of pod.participantIds) {
      for (const b of pod.participantIds) {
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
    const winners = maxPts > 0 ? pod.participantIds.filter((id) => roundPoints[id] === maxPts) : [];
    round.roundWinners = winners;
    round.winningChoice = winners.length > 0 ? winChoice : null;
    round.losingChoice = winners.length > 0 ? loseChoice : null;

    winners.forEach((w) => {
      podRps.wins[w] = (podRps.wins[w] || 0) + 1;
      mg.scores[w] = podRps.wins[w];
    });
    pod.participantIds.forEach((id) => {
      const wCount = podRps.wins[id] || 0;
      mg.statusText[id] = `${wCount}/${podRps.targetWins} Wins`;
    });

    if (pod.isMainEvent) {
      mg.rps = { wins: podRps.wins, targetWins: podRps.targetWins, currentRound: podRps.currentRound };
    }

    const champ = pod.participantIds.find((id) => podRps.wins[id] >= podRps.targetWins);
    const holdMs = winners.length > 0 ? 3000 : 2200;

    if (champ) {
      podRps.winnerId = champ;
      pod.winnerId = champ;
      pod.finished = true;
      mg.statusText[champ] = pod.isMainEvent ? '🏆 Main Winner!' : '🔍 +1 Peek!';
      if (pod.isMainEvent) {
        this.pushRpsPodTimer(
          podId,
          setTimeout(() => {
            if (st.phase !== 'minigame' || st.miniGame !== mg) return;
            this.resolveMiniGame(champ);
          }, holdMs)
        );
      }
      return;
    }

    const completedRoundNum = round.roundNum;
    this.pushRpsPodTimer(
      podId,
      setTimeout(() => {
        if (st.phase !== 'minigame' || st.miniGame !== mg || podRps.winnerId) return;
        this.beginRpsPodRound(mg, podId, completedRoundNum + 1);
      }, holdMs)
    );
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
      ['chaos-hot-potato-boom']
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
        ['handoff-check']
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
      [playerClipId(firstClaimer.playerNumber), 'wins-quick']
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

  private pickPodWinner(mg: MiniGameState, poolIds: string[], forcedWinnerId?: string): string {
    if (forcedWinnerId && poolIds.includes(forcedWinnerId)) return forcedWinnerId;
    if (mg.stage === 'voting') {
      this.castBotVotesIfNeeded(mg);
      const tally: Record<string, number> = {};
      poolIds.forEach((id) => (tally[id] = 0));
      Object.values(mg.votes).forEach((target) => {
        if (tally[target] !== undefined) tally[target] += 1;
      });
      poolIds.forEach((id) => (mg.scores[id] = tally[id]));
      const maxVotes = Math.max(...Object.values(tally));
      const top = poolIds.filter((id) => tally[id] === maxVotes);
      return pickRandom(top);
    }
    if (mg.gameId === 'stop-clock') {
      const under = poolIds.filter((id) => mg.scores[id] > 0 && mg.scores[id] <= 10.0);
      if (under.length > 0) {
        under.sort((a, b) => 10 - mg.scores[a] - (10 - mg.scores[b]));
        return under[0];
      }
      const sorted = [...poolIds].sort(
        (a, b) => Math.abs(10 - (mg.scores[a] || 0)) - Math.abs(10 - (mg.scores[b] || 0))
      );
      return sorted[0];
    }
    const alive = poolIds.filter((id) => !mg.eliminated[id]);
    const pool = alive.length > 0 ? alive : poolIds;
    const maxScore = Math.max(...pool.map((id) => mg.scores[id] ?? -9999));
    const top = pool.filter((id) => (mg.scores[id] ?? -9999) === maxScore);
    if (top.length === 1) return top[0];
    // Side Pod / tie fastest-time tiebreak before random
    const timed = [...top].sort(
      (a, b) => (mg.finishTimesMs?.[a] ?? 999999) - (mg.finishTimesMs?.[b] ?? 999999)
    );
    const bestTime = mg.finishTimesMs?.[timed[0]];
    if (bestTime !== undefined) {
      const sameBest = timed.filter((id) => mg.finishTimesMs?.[id] === bestTime);
      return pickRandom(sameBest);
    }
    return pickRandom(top);
  }

  private resolveMiniGame(forcedWinnerId?: string) {
    this.clearTimers();
    const st = this.stateData!;
    const mg = st.miniGame;
    if (!mg || mg.stage === 'results') return;

    const pods =
      mg.pods && mg.pods.length > 0
        ? mg.pods
        : [
            {
              podId: 'pod-0',
              label: 'Main Event',
              isMainEvent: true,
              participantIds: [...mg.participantIds],
              winnerId: null,
            },
          ];

    // Resolve Main Event Pod (Pod 0) + every Parallel Side Pod!
    const mainPod = pods[0];
    const mainWinnerId = this.pickPodWinner(
      mg,
      mainPod.participantIds,
      forcedWinnerId || mainPod.winnerId || undefined
    );
    mainPod.winnerId = mainWinnerId;
    mainPod.finished = true;

    const peekWinnersSet = new Set<string>();
    const podSummary: NonNullable<MiniGameState['podWinnersSummary']> = [];

    // Award Main Event Winner (+1 Win + +1 Gift Peek or 1-Round Safe Shield in Main Game!)
    if (st.players[mainWinnerId]) {
      st.players[mainWinnerId].miniGameWins = (st.players[mainWinnerId].miniGameWins || 0) + 1;
      const mainPeekRes = !st.practiceMode ? this.grantWinnerPeek(mainWinnerId) : 'none';
      if (mainPeekRes !== 'none') peekWinnersSet.add(mainWinnerId);
      podSummary.push({
        podId: mainPod.podId,
        label: mainPod.label,
        isMainEvent: true,
        winnerId: mainWinnerId,
        winnerName: st.players[mainWinnerId].name,
        rewardLabel:
          mainPeekRes === 'shield'
            ? 'Gift Steal + 🛡️ Safe Shield'
            : mainPeekRes === 'peek'
              ? 'Gift Steal + 🔍 +1 Peek'
              : 'Champion!',
      });
    }

    // Parallel Side Pods: each Side Pod winner earns +1 Gift Peek (or Safe Shield if all seen)!
    for (let i = 1; i < pods.length; i++) {
      const pod = pods[i];
      const sideWinner = this.pickPodWinner(mg, pod.participantIds, pod.winnerId || undefined);
      pod.winnerId = sideWinner;
      pod.finished = true;
      if (st.players[sideWinner]) {
        st.players[sideWinner].miniGameWins = (st.players[sideWinner].miniGameWins || 0) + 1;
        const sideRes = !st.practiceMode ? this.grantWinnerPeek(sideWinner) : 'none';
        if (sideRes !== 'none') peekWinnersSet.add(sideWinner);
        podSummary.push({
          podId: pod.podId,
          label: pod.label,
          isMainEvent: false,
          winnerId: sideWinner,
          winnerName: st.players[sideWinner].name,
          rewardLabel: sideRes === 'shield' ? '🛡️ 1-Round Shield' : '🔍 +1 Gift Peek',
        });
      }
    }

    // All-Play Bounty Sprints: Top 25% (Top 3 at 12P, Top 4 at 20P) also earn +1 Gift Peek!
    if (!st.practiceMode && mg.playMode === 'bounty-all-play' && mg.participantIds.length >= 4) {
      const topCount = Math.min(4, Math.max(2, Math.ceil(mg.participantIds.length * 0.25)));
      const ranked = [...mg.participantIds]
        .filter((id) => !mg.eliminated[id])
        .sort(
          (a, b) =>
            (mg.scores[b] ?? -9999) - (mg.scores[a] ?? -9999) ||
            (mg.finishTimesMs?.[a] ?? 999999) - (mg.finishTimesMs?.[b] ?? 999999)
        );
      for (const pid of ranked.slice(0, topCount)) {
        if (pid === mainWinnerId || peekWinnersSet.has(pid)) continue;
        const res = this.grantWinnerPeek(pid);
        if (res !== 'none') {
          peekWinnersSet.add(pid);
          podSummary.push({
            podId: `bounty-${pid}`,
            label: 'Top Finisher',
            isMainEvent: false,
            winnerId: pid,
            winnerName: st.players[pid]?.name || 'Player',
            rewardLabel: res === 'shield' ? '🛡️ 1-Round Shield' : '🔍 +1 Gift Peek',
          });
        }
      }
    }

    // Trimmed 4.5s Podium Hold (down from 10s!)
    const resultsHoldMs = 4500;
    mg.pods = pods;
    mg.stage = 'results';
    mg.winnerId = mainWinnerId;
    mg.loserIds = mg.participantIds.filter((id) => id !== mainWinnerId);
    mg.resultsDurationMs = resultsHoldMs;
    mg.peekWinnersIds = Array.from(peekWinnersSet);
    mg.podWinnersSummary = podSummary;

    const winner = st.players[mainWinnerId];
    this.logEvent(
      `🏆 ${winner.name} won ${MINI_GAMES[mg.gameId].name}!${
        peekWinnersSet.size > 1 ? ` (+${peekWinnersSet.size} Gift Peeks earned!)` : ''
      }`
    );

    this.saySanta(
      st.practiceMode
        ? `Player ${winner.playerNumber} (${winner.name}) wins ${MINI_GAMES[mg.gameId].name}! Ready for another round?`
        : `Player ${winner.playerNumber} (${winner.name}) wins!`,
      'celebrate',
      [playerClipId(winner.playerNumber), st.practiceMode ? 'wins-practice' : 'wins-quick']
    );
    this.broadcastState();

    // In Practice/Arcade Mode, stay on results so players can rematch or pick another game!
    if (st.practiceMode) return;

    // Transition to Reward screen after crisp 4.5s podium celebration
    setTimeout(() => {
      if (st.phase !== 'minigame' || st.miniGame !== mg) return;
      const isTargeted1v1Outcome = Boolean(
        mg.attackerId &&
          mg.bountyTargetId &&
          (mainWinnerId === mg.attackerId || mainWinnerId === mg.bountyTargetId)
      );
      const rewardMode: '1v1' | 'brawl' = isTargeted1v1Outcome ? '1v1' : 'brawl';
      const rewardParticipants = isTargeted1v1Outcome
        ? [mg.attackerId!, mg.bountyTargetId!]
        : [...mainPod.participantIds];

      st.miniGame = null;
      st.phase = 'reward';
      st.reward = {
        mode: rewardMode,
        playMode: mg.playMode,
        gameId: mg.gameId,
        attackerId: mg.attackerId,
        bountyTargetId: mg.bountyTargetId,
        winnerId: mainWinnerId,
        participantIds: rewardParticipants,
        peekWinnersIds: mg.peekWinnersIds,
        resolved: false,
        summary: null,
      };
      this.broadcastState();

      // Auto-resolve if bot won (with Direct Phone Gift Handoffs & Smart Hybrid Pacing!)
      if (winner.isBot) {
        setTimeout(() => {
          if (st.phase !== 'reward' || !st.reward || st.reward.resolved) return;
          const others = st.reward.participantIds.filter((id) => id !== winner.id);
          st.reward.resolved = true;

          if (st.reward.mode === '1v1') {
            winner.roundLocked = true;
            if (Math.random() > 0.35 && others[0] && st.players[others[0]]) {
              const targetId = others[0];
              const snapshot: Record<string, string> = {
                [winner.id]: winner.giftId,
                [targetId]: st.players[targetId].giftId,
              };
              const handoffs = this.buildHandoffsFromPairs([[winner.id, targetId]], snapshot);
              swapPlayerGifts(st, winner.id, targetId);
              this.triggerSwapAnim([[winner.id, targetId]], `${winner.name} stole ${st.players[targetId].name}'s gift!`);
              st.reward.summary = `${winner.name} STOLE ${st.players[targetId].name}'s gift and locked it for Round ${st.currentRound}!`;
              this.startHandoffGate(
                'Swap gifts now! Tap Got My Gift once handed off.',
                '✅ Got My Gift',
                handoffs,
                () => this.finishTurn(),
                35
              );
            } else {
              st.reward.summary = `${winner.name} KEPT their current gift and locked it for Round ${st.currentRound}!`;
              this.startContinueGate('Next turn starting in 8s…', 'Next Turn →', 8, () => this.finishTurn());
            }
          } else {
            const unlockedRoomTargets = st.seatOrder.filter(
              (id) => id !== winner.id && st.players[id] && !isPlayerLocked(st.players[id])
            );
            if (unlockedRoomTargets.length > 0 && Math.random() > 0.25) {
              const victimId = pickRandom(unlockedRoomTargets);
              const snapshot: Record<string, string> = {
                [winner.id]: winner.giftId,
                [victimId]: st.players[victimId].giftId,
              };
              const handoffs = this.buildHandoffsFromPairs([[winner.id, victimId]], snapshot);
              swapPlayerGifts(st, winner.id, victimId);
              this.triggerSwapAnim([[winner.id, victimId]], `${winner.name} stole ${st.players[victimId].name}'s gift!`);
              st.reward.summary = `${winner.name} STOLE ${st.players[victimId].name}'s gift!`;
              this.startHandoffGate(
                'Swap gifts now! Tap Got My Gift once handed off.',
                '✅ Got My Gift',
                handoffs,
                () => this.finishTurn(),
                35
              );
            } else {
              st.reward.summary = `${winner.name} KEPT their current gift!`;
              this.startContinueGate('Next turn starting in 8s…', 'Next Turn →', 8, () => this.finishTurn());
            }
          }
        }, 1800);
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
              this.scheduleThrottledBroadcast();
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
              this.scheduleThrottledBroadcast();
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
              this.scheduleThrottledBroadcast();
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
              this.scheduleThrottledBroadcast();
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
              this.scheduleThrottledBroadcast();
            }, step * 2100 + Math.floor(Math.random() * 450))
          );
        }
      }
      return;
    }

    if (mg.gameId === 'pass-defuse' && mg.reindeerRace) {
      // Dynamic Reindeer Derby bot racing simulation (pod-aware for parallel 9-20P pods!)
      const race = mg.reindeerRace;
      for (const botId of botParticipants) {
        let botCount = 0;
        const myPod = mg.pods?.find((p) => p.participantIds.includes(botId));
        const baseIntervalMs = 510 + Math.floor(Math.random() * 165);
        const scheduleNextBotTap = (delayMs: number) => {
          this.quickDrawTimers.push(
            setTimeout(() => {
              if (
                st.phase !== 'minigame' ||
                st.miniGame !== mg ||
                mg.stage !== 'playing' ||
                !mg.reindeerRace ||
                (myPod ? myPod.finished : Object.values(mg.finished).some(Boolean))
              ) {
                return;
              }
              botCount = Math.min(race.targetPresses, botCount + 1);
              race.progress[botId] = botCount;
              mg.scores[botId] = botCount;
              mg.statusText[botId] = 'Racing…';

              if (botCount >= race.targetPresses) {
                mg.finished[botId] = true;
                const elapsed = Math.max(1000, Date.now() - mg.startedAt);
                race.finishTimesMs[botId] = elapsed;
                mg.finishTimesMs = { ...(mg.finishTimesMs || {}), [botId]: elapsed };
                mg.statusText[botId] = '🏁 Finished 1st!';
                if (myPod) {
                  myPod.finished = true;
                  myPod.winnerId = botId;
                }
                this.broadcastState();
                if (!myPod || myPod.isMainEvent) {
                  this.quickDrawTimers.push(
                    setTimeout(() => {
                      if (st.phase !== 'minigame' || st.miniGame !== mg || mg.stage === 'results') {
                        return;
                      }
                      this.resolveMiniGame(botId);
                    }, 5400)
                  );
                }
                return;
              }

              this.scheduleThrottledBroadcast();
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
              this.scheduleThrottledBroadcast();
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
