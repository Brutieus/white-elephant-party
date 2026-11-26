import type { MiniGameId, Player, RoomState, RoundType } from './types';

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
 * Maximum participants allowed in a mini-game (enforced on Add Player bonus card + game setup).
 */
export function getMaxParticipantsForGame(gameId: MiniGameId, totalPlayers: number): number {
  if (gameId === 'drawing-challenge') {
    return getDrawingPlayerLimits(totalPlayers).max;
  }
  if (gameId === 'naughty-memory' || gameId === 'rps') return 2;
  if (gameId === 'shake-off') return Math.max(2, totalPlayers);
  return Math.min(Math.max(2, totalPlayers), 4);
}

export function getRoundType(round: number, totalRounds: number): RoundType {
  if (totalRounds <= 1) return 'finale';
  if (totalRounds === 2) return round === 1 ? 'shuffle' : 'finale';
  if (totalRounds === 3) {
    if (round === 1) return 'shuffle';
    if (round === 2) return 'middle';
    return 'finale';
  }
  // 4-5+ rounds: Rounds 1-2 shuffle, middle rounds 3..(N-1), final round N = finale
  if (round <= 2) return 'shuffle';
  if (round < totalRounds) return 'middle';
  return 'finale';
}

export function getFirstGameRound(totalRounds: number): number {
  if (totalRounds <= 1) return 1;
  if (totalRounds <= 3) return 2;
  return 3;
}

/**
 * Plans Secret Gift Peek waves according to the GDD:
 * - Single middle round (e.g. 3-round game): EVERY player gets pinged once during that middle round.
 * - Multiple middle rounds (4-5+ rounds): half randomly pinged in first middle round, other half in second,
 *   cycling additional waves in 6+ round games.
 */
export function buildPeekWavePlan(seatOrder: string[], totalRounds: number): Record<number, string[]> {
  const plan: Record<number, string[]> = {};
  const middleRounds: number[] = [];
  for (let r = 1; r <= totalRounds; r++) {
    if (getRoundType(r, totalRounds) === 'middle') {
      middleRounds.push(r);
    }
  }
  // Edge case for 1-2 round quick games: grant everyone a peek in final round
  if (middleRounds.length === 0) {
    plan[totalRounds] = shuffleArray([...seatOrder]);
    return plan;
  }
  if (middleRounds.length === 1) {
    plan[middleRounds[0]] = shuffleArray([...seatOrder]);
    return plan;
  }
  // Multiple middle rounds: split into halves and cycle waves across pairs of middle rounds
  let pool: string[] = [];
  for (let idx = 0; idx < middleRounds.length; idx++) {
    const r = middleRounds[idx];
    if (idx % 2 === 0) {
      pool = shuffleArray([...seatOrder]);
      const half = Math.ceil(pool.length / 2);
      plan[r] = pool.slice(0, half);
    } else {
      const half = Math.ceil(pool.length / 2);
      plan[r] = pool.slice(half);
    }
  }
  return plan;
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
  return player.padlockRoundsLeft > 0 || player.roundLocked;
}

export function isPlayerPadlocked(player: Player | undefined): boolean {
  if (!player) return false;
  return player.padlockRoundsLeft > 0;
}

/**
 * Immediate left & right neighbors in the physical seating circle.
 * Index increases clockwise; "left" = (idx + 1) % n, "right" = (idx - 1 + n) % n
 * (When seated facing the center of a circle, clockwise is to your left!)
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
 * Conveyor Belt pass map:
 * Skips over any Padlocked seat! Each unlocked seat passes `steps` unlocked seats left (+1) or right (-1).
 */
export function computeConveyorPassMap(
  seatOrder: string[],
  players: Record<string, Player>,
  direction: 'left' | 'right',
  steps: number
): Record<string, string> {
  const unlocked = seatOrder.filter((id) => !isPlayerPadlocked(players[id]));
  const map: Record<string, string> = {};
  if (unlocked.length < 2) return map;
  const delta = direction === 'left' ? steps : -steps;
  const len = unlocked.length;
  for (let i = 0; i < len; i++) {
    const fromId = unlocked[i];
    const toIdx = (((i + delta) % len) + len) % len;
    map[fromId] = unlocked[toIdx];
  }
  return map;
}

/**
 * Cross-Fire pairing:
 * Pairs unlocked players sitting directly across the circle.
 * If odd number of unlocked players, one random unlocked player sits out.
 */
export function computeCrossFirePairs(
  seatOrder: string[],
  players: Record<string, Player>
): { pairs: [string, string][]; sitOutPlayerId: string | null } {
  const unlocked = seatOrder.filter((id) => !isPlayerPadlocked(players[id]));
  let sitOutPlayerId: string | null = null;
  const active = [...unlocked];
  if (active.length % 2 === 1) {
    const dropIdx = Math.floor(Math.random() * active.length);
    sitOutPlayerId = active.splice(dropIdx, 1)[0];
  }
  const half = active.length / 2;
  const pairs: [string, string][] = [];
  for (let i = 0; i < half; i++) {
    pairs.push([active[i], active[i + half]]);
  }
  return { pairs, sitOutPlayerId };
}

/**
 * Fair-play weighted sampling for Group Brawls (3-4 players).
 * Players who have played fewer mini-games get much higher probability weight.
 * Respects Group Avoid shield (`groupAvoidPingsLeft > 0`).
 */
export function selectBrawlParticipants(
  state: RoomState,
  desiredCount: number,
  forcedFirstId?: string
): string[] {
  const eligible = state.seatOrder.filter((id) => {
    const p = state.players[id];
    if (!p) return false;
    if (p.groupAvoidPingsLeft > 0 && id !== forcedFirstId) return false;
    return true;
  });

  // Fallback if too many players have Group Avoid active
  const pool = eligible.length >= 3 ? [...eligible] : [...state.seatOrder];
  const count = Math.min(desiredCount, pool.length);
  const chosen: string[] = [];

  if (forcedFirstId && pool.includes(forcedFirstId)) {
    chosen.push(forcedFirstId);
    pool.splice(pool.indexOf(forcedFirstId), 1);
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

/**
 * Reconcile seating when a player taps who is sitting to their left.
 * Places `leftPlayerId` immediately after `playerId` in clockwise seatOrder.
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
}
