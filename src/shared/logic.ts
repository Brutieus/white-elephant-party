import {
  BOUNTY_ALL_PLAY_IDS,
  PARALLEL_DUEL_IDS,
  PARALLEL_POD_ARCADE_IDS,
  SPOTLIGHT_VOTE_IDS,
} from './catalog';
import type {
  MiniGameId,
  MiniGamePlayMode,
  MiniGamePod,
  Player,
  RoomState,
  RoundType,
} from './types';

/**
 * Group-size scaling rules for Christmas Draw It (`drawing-challenge`):
 * - <= 5 total players in game: strictly 1v1 (2 players)
 * - 6 total players in game: 3-player game
 * - > 6 total players in game: 3 or 4-player game (max 4)
 */
export function getDrawingPlayerLimits(totalPlayers: number): { min: number; max: number } {
  if (totalPlayers <= 5) return { min: 2, max: 2 };
  if (totalPlayers === 6) return { min: 3, max: 3 };
  return { min: 3, max: 4 };
}

/**
 * Maximum participants allowed in a mini-game room/pod.
 */
export function getMaxParticipantsForGame(gameId: MiniGameId, totalPlayers: number): number {
  if (gameId === 'drawing-challenge') {
    return getDrawingPlayerLimits(totalPlayers).max;
  }
  if (gameId === 'rps') return 2;
  if (BOUNTY_ALL_PLAY_IDS.includes(gameId)) return Math.max(2, totalPlayers);
  return Math.min(Math.max(2, totalPlayers), 4);
}

/**
 * 1 Shuffle Warm-Up Round (R1) + Action Rounds (R2..N-1) + Sudden Death Finale (RN).
 */
export function getRoundType(round: number, totalRounds: number): RoundType {
  if (totalRounds <= 1) return 'finale';
  if (round === 1) return 'shuffle';
  if (round < totalRounds) return 'middle';
  return 'finale';
}

export function getFirstGameRound(totalRounds: number): number {
  return totalRounds <= 1 ? 1 : 2;
}

/**
 * Sweet-spot turns per round keeping 4-20 player parties in the 25-33 minute target window:
 * - Shuffle warm-up: 3 turns (<=6P) or 4 turns (7+P) (~2-2.5 min)
 * - Action / Finale rounds: 4 turns (<=8P) or 5 turns (9-20P)
 */
export function getTurnsForRound(playerCount: number, roundType: RoundType): number {
  if (roundType === 'shuffle') {
    return playerCount <= 6 ? 3 : 4;
  }
  return playerCount <= 8 ? 4 : 5;
}

/**
 * Estimates total party duration in minutes for the Host Lobby `~XX min` Est. Playtime pill.
 */
export function estimateGameMinutes(playerCount: number, totalRounds: number): number {
  const safePlayers = Math.max(2, Math.min(30, Math.round(playerCount || 4)));
  const safeRounds = Math.max(1, Math.min(10, Math.round(totalRounds || 5)));
  let totalMin = 0;
  for (let r = 1; r <= safeRounds; r++) {
    const rt = getRoundType(r, safeRounds);
    const turns = getTurnsForRound(safePlayers, rt);
    totalMin += turns * (rt === 'shuffle' ? 0.6 : 1.35) + 0.4;
  }
  return Math.max(5, Math.round(totalMin));
}

/**
 * Plans the Baseline Free Gift Peek wave:
 * Every player receives 1 Free Baseline Peek at the start of the first Action Round (R2)
 * so nobody enters the Finale blind — supplemented by Winner Peeks earned from mini-games!
 */
export function buildPeekWavePlan(seatOrder: string[], totalRounds: number): Record<number, string[]> {
  const firstActionRound = getFirstGameRound(totalRounds);
  return {
    [firstActionRound]: shuffleArray([...seatOrder]),
  };
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function isPlayerLocked(player: Player | undefined): boolean {
  if (!player) return false;
  return player.padlockRoundsLeft > 0 || player.roundLocked || (player.safeShieldRounds ?? 0) > 0;
}

export function isPlayerPadlocked(player: Player | undefined): boolean {
  if (!player) return false;
  return player.padlockRoundsLeft > 0;
}

/**
 * 1-Turn Hot-Seat Cooldown + max 2 targeted defenses per round so nobody gets bullied back-to-back.
 */
export function isPlayerOnHotSeatCooldown(
  player: Player | undefined,
  globalTurnCounter: number
): boolean {
  if (!player) return false;
  const targetedLastTurn =
    typeof player.lastTargetedTurn === 'number' &&
    player.lastTargetedTurn > 0 &&
    player.lastTargetedTurn === globalTurnCounter - 1;
  const hitRoundCap = (player.targetedCountThisRound ?? 0) >= 2;
  return targetedLastTurn || hitRoundCap;
}

/**
 * Returns eligible rivals for a targeted challenge, enforcing locks & Hot-Seat Cooldown
 * (gracefully relaxing Hot-Seat Cooldown in tiny rooms where everyone else is cooling down).
 */
export function getEligibleChallengeTargets(
  state: RoomState,
  attackerId: string
): { targets: string[]; relaxedCooldown: boolean } {
  const unlocked = state.seatOrder.filter(
    (id) => id !== attackerId && state.players[id] && !isPlayerLocked(state.players[id])
  );
  const cooled = unlocked.filter(
    (id) => !isPlayerOnHotSeatCooldown(state.players[id], state.globalTurnCounter || 0)
  );
  if (cooled.length > 0) {
    return { targets: cooled, relaxedCooldown: false };
  }
  return { targets: unlocked, relaxedCooldown: true };
}

/**
 * Fair Turn Bag selector: picks lowest `activeTurnsTaken`, tie-breaks by lowest `miniGameCount`,
 * then random — fixing the legacy seat-offset bug that skipped Seats 0 and N-1!
 */
export function selectNextActivePlayer(state: RoomState, priorityPlayerId?: string | null): string {
  const all = state.seatOrder.filter((id) => Boolean(state.players[id]));
  if (all.length === 0) return '';
  if (priorityPlayerId && state.players[priorityPlayerId] && (state.players[priorityPlayerId].connected || state.players[priorityPlayerId].isBot)) {
    return priorityPlayerId;
  }
  const activePool = all.filter((id) => state.players[id].connected || state.players[id].isBot);
  const pool = activePool.length > 0 ? activePool : all;

  const minTurns = Math.min(...pool.map((id) => state.players[id].activeTurnsTaken ?? 0));
  const lowestTurns = pool.filter((id) => (state.players[id].activeTurnsTaken ?? 0) === minTurns);
  const minGames = Math.min(...lowestTurns.map((id) => state.players[id].miniGameCount ?? 0));
  const finalists = lowestTurns.filter((id) => (state.players[id].miniGameCount ?? 0) === minGames);
  return finalists[Math.floor(Math.random() * finalists.length)];
}

/**
 * @deprecated Physical Seating Circle removed; kept only as a legacy shim until Sprint 2/3 client UI cleanup.
 */
export function getNeighbors(seatOrder: string[], playerId: string): { leftId: string | null; rightId: string | null } {
  const n = seatOrder.length;
  if (n < 2) return { leftId: null, rightId: null };
  const idx = seatOrder.indexOf(playerId);
  if (idx === -1) return { leftId: null, rightId: null };
  const leftId = seatOrder[(idx + 1) % n];
  const rightId = seatOrder[(idx - 1 + n) % n];
  return { leftId, rightId };
}

/**
 * Circle-Free Sleigh-Chain Scramble:
 * Shuffles unlocked players and splits 8-20P rooms into tidy 4-6P closed handoff sub-loops
 * so every phone displays a crystal-clear direct "Give to X / Receive from Y" card!
 */
export function computeSleighChainSubLoops(
  seatOrder: string[],
  players: Record<string, Player>
): { passMap: Record<string, string>; subLoops: string[][] } {
  const unlocked = shuffleArray(seatOrder.filter((id) => players[id] && !isPlayerPadlocked(players[id])));
  const passMap: Record<string, string> = {};
  const subLoops: string[][] = [];
  if (unlocked.length < 2) return { passMap, subLoops };

  let loopCount = 1;
  if (unlocked.length >= 16) loopCount = 4;
  else if (unlocked.length >= 12) loopCount = 3;
  else if (unlocked.length >= 8) loopCount = 2;

  const baseSize = Math.floor(unlocked.length / loopCount);
  let remainder = unlocked.length % loopCount;
  let cursor = 0;

  for (let l = 0; l < loopCount; l++) {
    const size = baseSize + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    const group = unlocked.slice(cursor, cursor + size);
    cursor += size;
    if (group.length >= 2) {
      subLoops.push(group);
      for (let i = 0; i < group.length; i++) {
        passMap[group[i]] = group[(i + 1) % group.length];
      }
    }
  }
  return { passMap, subLoops };
}

/**
 * @deprecated Legacy Conveyor Belt wrapper delegating to circle-free Sleigh-Chain Scramble.
 */
export function computeConveyorPassMap(
  seatOrder: string[],
  players: Record<string, Player>,
  _direction?: 'left' | 'right',
  _steps?: number
): Record<string, string> {
  return computeSleighChainSubLoops(seatOrder, players).passMap;
}

/**
 * Circle-Free Mystery Cross-Fire:
 * Randomly pairs unlocked players regardless of physical seating.
 * If odd number of unlocked players, one random unlocked player sits out safely.
 */
export function computeMysteryCrossFirePairs(
  seatOrder: string[],
  players: Record<string, Player>
): { pairs: [string, string][]; sitOutPlayerId: string | null } {
  const active = shuffleArray(seatOrder.filter((id) => players[id] && !isPlayerPadlocked(players[id])));
  let sitOutPlayerId: string | null = null;
  if (active.length % 2 === 1) {
    sitOutPlayerId = active.pop() || null;
  }
  const pairs: [string, string][] = [];
  for (let i = 0; i + 1 < active.length; i += 2) {
    pairs.push([active[i], active[i + 1]]);
  }
  return { pairs, sitOutPlayerId };
}

/**
 * @deprecated Legacy alias pointing to circle-free Mystery Cross-Fire pairing.
 */
export const computeCrossFirePairs = computeMysteryCrossFirePairs;

/**
 * Fair-play weighted sampling for 3-4P pods & spotlights.
 * Players who have played fewer mini-games get much higher probability weight.
 */
export function selectBrawlParticipants(
  state: RoomState,
  desiredCount: number,
  forcedFirstId?: string,
  forcedSecondId?: string
): string[] {
  const pool = state.seatOrder.filter((id) => Boolean(state.players[id]));
  const count = Math.min(desiredCount, pool.length);
  const chosen: string[] = [];

  for (const forced of [forcedFirstId, forcedSecondId]) {
    if (forced && pool.includes(forced) && !chosen.includes(forced)) {
      chosen.push(forced);
      pool.splice(pool.indexOf(forced), 1);
    }
  }

  while (chosen.length < count && pool.length > 0) {
    const weights = pool.map((id) => {
      const played = state.players[id]?.miniGameCount ?? 0;
      return 1 / Math.pow(2.2, played);
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    let pickIdx = 0;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        pickIdx = i;
        break;
      }
    }
    chosen.push(pool[pickIdx]);
    pool.splice(pickIdx, 1);
  }

  return chosen;
}

export interface MiniGameMatchPlan {
  mode: '1v1' | 'brawl';
  playMode: MiniGamePlayMode;
  participantIds: string[];
  pods: MiniGamePod[];
  bountyTargetId: string | null;
  byePlayerId: string | null;
}

function partitionIntoThreeFourPods(ids: string[]): string[][] {
  const pool = [...ids];
  const groups: string[][] = [];
  while (pool.length > 0) {
    const rem = pool.length;
    let take = 4;
    if (rem <= 4) take = rem;
    else if (rem === 5 || rem === 6 || rem === 9) take = 3;
    else if (rem === 7 || rem === 10) take = 4;
    groups.push(pool.splice(0, take));
  }
  return groups;
}

/**
 * 3-Tier Match & Parallel Multi-Pod Builder (scales cleanly from 2 to 20+ players):
 * - Tier 1A (Bounty All-Play at 7+P, or Shake Off Brawl): all players compete in 1 room-wide heat!
 * - Tier 1B (Parallel 3-4P Pods at 9-20P): Main Event Pod 0 plays for Gift Steal + Peek; Side Pods win +1 Peek!
 * - Tier 2 (Parallel 2P RPS Duels at 9-20P): simultaneous 1v1 duels; odd player gets Bye + next-turn priority!
 * - Tier 3 (Spotlight Vote): 3-4 creators play while all remaining players cheer in Bleachers & ALL players vote!
 */
export function buildMiniGameMatchPlan(
  state: RoomState,
  gameId: MiniGameId,
  requestedMode: '1v1' | 'brawl',
  attackerId: string,
  targetId?: string | null
): MiniGameMatchPlan {
  const allIds = state.seatOrder.filter((id) => Boolean(state.players[id]));
  const total = allIds.length;
  const bountyTargetId = targetId && state.players[targetId] && targetId !== attackerId ? targetId : null;

  // Tier 3: Social Crowd-Vote games -> 1 Spotlight Pod (2-4 creators) + everyone votes
  if (SPOTLIGHT_VOTE_IDS.includes(gameId)) {
    const isDrawing = gameId === 'drawing-challenge';
    const maxCreators = isDrawing
      ? getDrawingPlayerLimits(total).max
      : total <= 4
        ? Math.min(requestedMode === '1v1' ? 2 : 4, total)
        : Math.min(4, total);
    const creators =
      requestedMode === '1v1' && total <= 5 && bountyTargetId
        ? [attackerId, bountyTargetId]
        : selectBrawlParticipants(state, maxCreators, attackerId, bountyTargetId || undefined);
    return {
      mode: creators.length >= 3 ? 'brawl' : '1v1',
      playMode: total > creators.length ? 'spotlight-vote' : 'classic',
      participantIds: creators,
      pods: [
        {
          podId: 'pod-0',
          label: 'Main Event',
          isMainEvent: true,
          participantIds: creators,
          winnerId: null,
        },
      ],
      bountyTargetId,
      byePlayerId: null,
    };
  }

  // Tier 1A: Fast All-Play Bounty Sprints at 7+P (or Shake Off Brawl at 3+P)
  const runBountyAllPlay =
    (BOUNTY_ALL_PLAY_IDS.includes(gameId) && total >= 7) ||
    (gameId === 'shake-off' && requestedMode === 'brawl' && total >= 3);

  if (runBountyAllPlay) {
    return {
      mode: 'brawl',
      playMode: 'bounty-all-play',
      participantIds: [...allIds],
      pods: [
        {
          podId: 'pod-0',
          label: 'All-Play Bounty',
          isMainEvent: true,
          participantIds: [...allIds],
          winnerId: null,
        },
      ],
      bountyTargetId,
      byePlayerId: null,
    };
  }

  // Tier 2: Parallel 2P RPS Duels at 9-20P
  if (PARALLEL_DUEL_IDS.includes(gameId) && total >= 9) {
    const mainSecond =
      bountyTargetId ||
      selectBrawlParticipants(state, 2, attackerId).find((id) => id !== attackerId) ||
      allIds.find((id) => id !== attackerId)!;
    const mainPodIds = [attackerId, mainSecond];
    const remaining = shuffleArray(allIds.filter((id) => !mainPodIds.includes(id)));
    let byePlayerId: string | null = null;
    if (remaining.length % 2 === 1) {
      byePlayerId = remaining.pop() || null;
    }
    const pods: MiniGamePod[] = [
      {
        podId: 'pod-0',
        label: 'Main Event',
        isMainEvent: true,
        participantIds: mainPodIds,
        winnerId: null,
      },
    ];
    for (let i = 0; i + 1 < remaining.length; i += 2) {
      const podIdx = pods.length;
      pods.push({
        podId: `pod-${podIdx}`,
        label: `Side Duel ${podIdx}`,
        isMainEvent: false,
        participantIds: [remaining[i], remaining[i + 1]],
        winnerId: null,
      });
    }
    const allParticipants = pods.flatMap((p) => p.participantIds);
    return {
      mode: '1v1',
      playMode: 'parallel-pods',
      participantIds: allParticipants,
      pods,
      bountyTargetId: mainSecond,
      byePlayerId,
    };
  }

  // Tier 1B: Parallel 3-4P Arcade/Lane Pods at 9-20P (zero orphan pods!)
  if (PARALLEL_POD_ARCADE_IDS.includes(gameId) && total >= 9) {
    const pod0Size = total % 4 === 1 ? 3 : 4;
    const pod0Ids = selectBrawlParticipants(state, pod0Size, attackerId, bountyTargetId || undefined);
    const remaining = shuffleArray(allIds.filter((id) => !pod0Ids.includes(id)));
    const sideGroups = partitionIntoThreeFourPods(remaining);
    const pods: MiniGamePod[] = [
      {
        podId: 'pod-0',
        label: 'Main Event',
        isMainEvent: true,
        participantIds: pod0Ids,
        winnerId: null,
      },
      ...sideGroups.map((group, idx) => ({
        podId: `pod-${idx + 1}`,
        label: `Side Pod ${idx + 1}`,
        isMainEvent: false,
        participantIds: group,
        winnerId: null,
      })),
    ];
    return {
      mode: bountyTargetId ? '1v1' : 'brawl',
      playMode: 'parallel-pods',
      participantIds: pods.flatMap((p) => p.participantIds),
      pods,
      bountyTargetId,
      byePlayerId: null,
    };
  }

  // Classic 2-8P match (1v1 duel or 3-4P Brawl)
  if (requestedMode === '1v1' && bountyTargetId) {
    // Reindeer Derby requires 3-4P even on targeted turns
    if (gameId === 'pass-defuse' && total >= 3) {
      const podIds = selectBrawlParticipants(state, Math.min(4, total), attackerId, bountyTargetId);
      return {
        mode: 'brawl',
        playMode: 'classic',
        participantIds: podIds,
        pods: [{ podId: 'pod-0', label: 'Main Event', isMainEvent: true, participantIds: podIds, winnerId: null }],
        bountyTargetId,
        byePlayerId: null,
      };
    }
    const pair = [attackerId, bountyTargetId];
    return {
      mode: '1v1',
      playMode: 'classic',
      participantIds: pair,
      pods: [{ podId: 'pod-0', label: 'Main Event', isMainEvent: true, participantIds: pair, winnerId: null }],
      bountyTargetId,
      byePlayerId: null,
    };
  }

  const desiredBrawlCount =
    gameId === 'rps' ? 2 : total >= 4 ? (Math.random() > 0.35 ? 4 : 3) : Math.min(3, total);
  const brawlIds = selectBrawlParticipants(state, desiredBrawlCount, attackerId, bountyTargetId || undefined);
  return {
    mode: brawlIds.length >= 3 ? 'brawl' : '1v1',
    playMode: 'classic',
    participantIds: brawlIds,
    pods: [{ podId: 'pod-0', label: 'Main Event', isMainEvent: true, participantIds: brawlIds, winnerId: null }],
    bountyTargetId,
    byePlayerId: null,
  };
}

/**
 * @deprecated Physical Seating Circle removed; kept only as a legacy shim until Sprint 2/3 client UI cleanup.
 */
export function applyLeftNeighborClaim(seatOrder: string[], playerId: string, leftPlayerId: string): string[] {
  if (playerId === leftPlayerId) return seatOrder;
  if (!seatOrder.includes(playerId) || !seatOrder.includes(leftPlayerId)) return seatOrder;
  const withoutLeft = seatOrder.filter((id) => id !== leftPlayerId);
  const myIdx = withoutLeft.indexOf(playerId);
  withoutLeft.splice(myIdx + 1, 0, leftPlayerId);
  return withoutLeft;
}

export function swapPlayerGifts(state: RoomState, idA: string, idB: string): void {
  const a = state.players[idA];
  const b = state.players[idB];
  if (!a || !b || idA === idB) return;
  const tmp = a.giftId;
  a.giftId = b.giftId;
  b.giftId = tmp;
  if (state.gifts[a.giftId]) {
    state.gifts[a.giftId].stealCount = (state.gifts[a.giftId].stealCount ?? 0) + 1;
  }
  if (state.gifts[b.giftId]) {
    state.gifts[b.giftId].stealCount = (state.gifts[b.giftId].stealCount ?? 0) + 1;
  }
}
