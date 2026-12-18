import type { MiniGameId } from '../../shared/types';
import { AVATARS } from '../../shared/catalog';

export type ArcadeMedal = 'none' | 'bronze' | 'silver' | 'gold';

export interface ArcadeGameRecord {
  bestScore: number;
  plays: number;
  wins: number;
  medal: ArcadeMedal;
  lastPlayedAt: number;
}

export interface ArcadeProgressState {
  playerName: string;
  playerAvatar: string;
  games: Partial<Record<MiniGameId, ArcadeGameRecord>>;
}

const STORAGE_KEY = 'wep_arcade_progress_v1';

const MEDAL_RANK: Record<ArcadeMedal, number> = {
  none: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

/** Calibrated [bronze, silver, gold] score thresholds per mini-game */
const MEDAL_THRESHOLDS: Partial<Record<MiniGameId, [number, number, number]>> = {
  'santa-toss': [3, 8, 15],
  'present-stacker': [35, 70, 100],
  'snowball-sniper': [25, 60, 100],
  'elf-assembly': [8, 16, 26],
  'naughty-memory': [45, 75, 95],
  'quick-draw': [9200, 9600, 9760],
  'shake-off': [25, 55, 85],
  rps: [1, 2, 2],
  'drawing-challenge': [1, 2, 3],
  'carol-mashup': [1, 2, 3],
  'holiday-trivia': [2, 4, 5],
  'sleigh-slalom': [450, 750, 1050],
  'majority-rules': [100, 300, 500],
  'pass-defuse': [20, 38, 50],
};

function defaultProgress(): ArcadeProgressState {
  return {
    playerName: 'Player 1',
    playerAvatar: AVATARS[0] || '🎅',
    games: {},
  };
}

export function loadArcadeProgress(): ArcadeProgressState {
  if (typeof window === 'undefined') return defaultProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw) as Partial<ArcadeProgressState>;
    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 16)
          : 'Player 1',
      playerAvatar:
        typeof parsed.playerAvatar === 'string' && parsed.playerAvatar
          ? parsed.playerAvatar
          : AVATARS[0] || '🎅',
      games: parsed.games && typeof parsed.games === 'object' ? parsed.games : {},
    };
  } catch {
    return defaultProgress();
  }
}

export function saveArcadeProgress(state: ArcadeProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore private-mode storage errors
  }
}

export function saveArcadeProfile(name: string, avatar: string): ArcadeProgressState {
  const current = loadArcadeProgress();
  const next: ArcadeProgressState = {
    ...current,
    playerName: name.trim().slice(0, 16) || 'Player 1',
    playerAvatar: avatar || AVATARS[0] || '🎅',
  };
  saveArcadeProgress(next);
  return next;
}

export function computeMedal(gameId: MiniGameId, score: number, won: boolean): ArcadeMedal {
  const [bronze, silver, gold] = MEDAL_THRESHOLDS[gameId] || [10, 30, 60];
  let earned: ArcadeMedal = 'none';
  if (score >= gold) earned = 'gold';
  else if (score >= silver) earned = 'silver';
  else if (score >= bronze) earned = 'bronze';

  if (won && MEDAL_RANK[earned] < MEDAL_RANK.silver) {
    earned = score >= silver ? 'gold' : 'silver';
  }
  return earned;
}

export function recordArcadeResult(
  gameId: MiniGameId,
  score: number,
  won: boolean
): { progress: ArcadeProgressState; isNewBest: boolean; medal: ArcadeMedal } {
  const current = loadArcadeProgress();
  const prev = current.games[gameId];
  const numericScore = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
  const isNewBest = !prev || numericScore > prev.bestScore;
  const bestScore = prev ? Math.max(prev.bestScore, numericScore) : numericScore;
  const newMedal = computeMedal(gameId, bestScore, won || (prev?.wins ?? 0) > 0);
  const bestMedal =
    prev && MEDAL_RANK[prev.medal] > MEDAL_RANK[newMedal] ? prev.medal : newMedal;

  const next: ArcadeProgressState = {
    ...current,
    games: {
      ...current.games,
      [gameId]: {
        bestScore,
        plays: (prev?.plays ?? 0) + 1,
        wins: (prev?.wins ?? 0) + (won ? 1 : 0),
        medal: bestMedal,
        lastPlayedAt: Date.now(),
      },
    },
  };
  saveArcadeProgress(next);
  return { progress: next, isNewBest, medal: bestMedal };
}

export function getPassportCount(
  progress: ArcadeProgressState,
  enabledGameIds: MiniGameId[]
): number {
  return enabledGameIds.filter((id) => (progress.games[id]?.plays ?? 0) > 0).length;
}

export function medalEmoji(medal: ArcadeMedal | undefined): string {
  if (medal === 'gold') return '🥇';
  if (medal === 'silver') return '🥈';
  if (medal === 'bronze') return '🥉';
  return '';
}

export function medalIconSrc(medal: ArcadeMedal | undefined | null): string | null {
  if (medal === 'gold') return '/art/ui/game-kit/medal-gold-3d.png';
  if (medal === 'silver') return '/art/ui/game-kit/medal-silver-3d.png';
  if (medal === 'bronze') return '/art/ui/game-kit/medal-bronze-3d.png';
  return null;
}

export function formatArcadeBestScore(gameId: MiniGameId, bestScore: number): string {
  if (gameId === 'quick-draw' && bestScore > 5000 && bestScore < 10000) {
    return `${10000 - bestScore}ms`;
  }
  if (gameId === 'present-stacker' || gameId === 'naughty-memory') {
    return `${bestScore}%`;
  }
  return `${bestScore}`;
}
