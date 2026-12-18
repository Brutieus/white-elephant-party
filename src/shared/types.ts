export type GamePhase =
  | 'lobby'
  | 'round-intro'
  | 'bonus-deal' // @deprecated Legacy shim until Sprint 2/3 client UI cleanup (never emitted by server)
  | 'turn-idle'
  | 'chaos'
  | 'challenge-select'
  | 'game-announce' // @deprecated Legacy shim until Sprint 2/3 client UI cleanup (never emitted by server)
  | 'minigame'
  | 'reward'
  | 'big-reveal';

export type RoundType = 'shuffle' | 'middle' | 'finale';

/** @deprecated Bonus Cards removed in favor of Winner Gift Peeks; kept as type shim until Sprint 2/3 client cleanup */
export type BonusCardId =
  | 'add-player'
  | 'join-game'
  | 're-roll'
  | 'pick-game'
  | 'group-avoid'
  | 'the-peeker';

export type ChaosEventId =
  | 'conveyor-belt'
  | 'cross-fire'
  | 'demographic-pivot' // @deprecated Removed from active Chaos pool; kept as type shim until Sprint 2/3 client cleanup
  | 'hot-potato'
  | 'padlock';

export type MiniGameId =
  // 10 Arcade 1v1 (scalable to 3-4)
  | 'santa-toss'
  | 'present-stacker'
  | 'snowball-sniper'
  | 'elf-assembly'
  | 'unwrap-layers'
  | 'naughty-memory'
  | 'quick-draw'
  | 'shake-off'
  | 'stop-clock'
  | 'rps'
  // 5 Social / Crowd-Voted 1v1 (scalable to 3-4)
  | 'drawing-challenge'
  | 'naughty-pitch'
  | 'carol-mashup'
  | 'grinch-bluff'
  | 'holiday-trivia'
  // 4 Group Brawls (3-4 players)
  | 'sleigh-slalom'
  | 'phone-simon'
  | 'majority-rules'
  | 'pass-defuse';

export type MiniGameCategory = 'arcade' | 'social' | 'brawl';

export type SaboteurEffect = 'shrink' | 'invert' | 'wobble';

export interface Gift {
  id: string;
  originalOwnerId: string;
  originalOwnerName: string;
  clue: string; // 2-word mystery clue e.g. "Heavy & Rattles"
  secretContents?: string; // Stripped from public broadcasts until big-reveal; delivered privately via myPeekedSecrets
  wrapColor: string;
  ribbonColor: string;
  labelNumber: number;
  stealCount?: number; // Incremented on steals/swaps for Big Reveal superlative
}

export interface PeekedGiftSecret {
  giftId: string;
  labelNumber: number;
  clue: string;
  secretContents: string;
  originalOwnerName: string;
}

export interface NonBlockingPeekToast {
  id: number;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  ts: number;
}

export type MiniGamePlayMode =
  | 'classic'
  | 'bounty-all-play'
  | 'parallel-pods'
  | 'spotlight-vote';

export interface MiniGamePod {
  podId: string;
  label: string;
  isMainEvent: boolean;
  participantIds: string[];
  winnerId: string | null;
  finished?: boolean;
}

export interface RpsPodState {
  wins: Record<string, number>;
  currentRound: RPSRound;
  targetWins: number;
  winnerId: string | null;
}

export type BleacherReactionKind = 'snowball' | 'bell' | 'hype';

export interface BleacherReaction {
  id: number;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  kind: BleacherReactionKind;
  ts: number;
}

export interface PendingHandoff {
  giveGiftId?: string;
  giveGiftNumber?: number;
  giveToId?: string;
  giveToName?: string;
  giveToAvatar?: string;
  receiveGiftId?: string;
  receiveGiftNumber?: number;
  receiveFromId?: string;
  receiveFromName?: string;
  receiveFromAvatar?: string;
  kind: 'swap' | 'chain' | 'hold';
}

export interface PartySuperlatives {
  mostStolenGift?: {
    giftId: string;
    labelNumber: number;
    clue: string;
    secretContents: string;
    stealCount: number;
    finalOwnerName: string;
  } | null;
  miniGameMvp?: {
    playerId: string;
    name: string;
    avatar: string;
    wins: number;
  } | null;
  masterDetective?: {
    playerId: string;
    name: string;
    avatar: string;
    peeksCount: number;
  } | null;
}

export interface Player {
  id: string;
  playerNumber: number; // Permanent 1..30 number for Santa announcements & badges
  name: string;
  avatar: string;
  color: string;
  isBot: boolean;
  connected: boolean;
  giftId: string;
  // Lock states
  padlockRoundsLeft: number; // 1-2 round padlock from Chaos Padlock
  roundLocked: boolean; // Locked for remainder of round after winning a targeted duel
  safeShieldRounds: number; // 1-round Safe Shield awarded when winning a Peek after seeing all gifts
  // Fair-play, turn bag & hot-seat cooldown
  activeTurnsTaken: number;
  lastTargetedTurn: number; // Global turn index when last targeted (enforces 1-turn cooldown)
  targetedCountThisRound: number; // Caps targeted defenses at 2 per round
  miniGameCount: number;
  miniGameWins: number;
  /** @deprecated Bonus cards removed; kept at 0 until Sprint 2/3 client UI cleanup */
  groupAvoidPingsLeft: number;
  /** @deprecated Bonus cards removed; kept null until Sprint 2/3 client UI cleanup */
  bonusCard: BonusCardId | null;
  /** @deprecated Bonus cards removed; kept false until Sprint 2/3 client UI cleanup */
  bonusCardUsed: boolean;
  // Non-blocking Winner Gift Peek economy
  peeksAvailable: number;
  peeksUsedCount: number;
  hasPendingPeek: boolean; // Mirrors peeksAvailable > 0 for backward compatibility
  peekedGiftIds: string[];
  // Legacy seating helper
  claimedLeftNeighborId?: string;
}

export interface PeekReveal {
  giftId: string;
  holderName: string;
  clue: string;
  secretContents: string;
  originalOwnerName: string;
  labelNumber: number;
  directionLabel: string;
}

export interface SwapInstruction {
  fromPlayerId: string;
  toPlayerId: string;
  label?: string;
}

export interface ChaosState {
  eventId: ChaosEventId;
  triggeredById: string;
  title: string;
  description: string;
  // Sleigh-Chain Scramble (formerly Conveyor Belt)
  direction?: 'left' | 'right';
  steps?: number;
  passMap?: Record<string, string>; // playerId -> recipientPlayerId
  subLoops?: string[][]; // Tidy 4-6P closed handoff loops for 8-20P rooms
  // Mystery Cross-Fire
  pairs?: [string, string][];
  sitOutPlayerId?: string | null;
  // Demographic Pivot (@deprecated)
  pivotPrompt?: string;
  reportedSwaps?: [string, string][];
  // Hot Potato (Circle-Free Chain-Reaction Blast)
  bombHolderId?: string;
  bombHoldSince?: number;
  bombExplodeAt?: number;
  bombExploded?: boolean;
  passHistory?: string[]; // Ordered recent holders for Chain-Reaction Blast
  blownUpIds?: string[];
  bombSwapPairs?: [string, string][];
  // Padlock
  padlockTargetId?: string | null;
  applied?: boolean;
}

export interface AnnouncementState {
  mode: '1v1' | 'brawl';
  gameId: MiniGameId;
  attackerId: string;
  participantIds: string[];
  countdownSeconds: number;
  pausedByPlayerId: string | null;
  pausedCardId: BonusCardId | null;
  saboteurUserId: string | null;
  saboteurEffect: SaboteurEffect | null;
  historyLog: string[];
}

export type RPSChoice = 'elf' | 'deer' | 'candy';

export interface RPSRound {
  roundNum: number;
  choices: Record<string, RPSChoice>;
  resolved: boolean;
  roundWinners: string[];
  winningChoice?: RPSChoice | null;
  losingChoice?: RPSChoice | null;
  roundDurationMs?: number;
}

export interface SimonCommand {
  index: number;
  simonSays: boolean;
  text: string;
  expectedAction: 'tap-blue' | 'tap-red' | 'tap-green' | 'swipe-up' | 'dont-tap';
  issuedAt: number;
}

export type ReindeerSymbol = 'left' | 'down' | 'up' | 'right' | 'x' | 'circle' | 'triangle';

export interface ReindeerRaceState {
  targetPresses: number; // 50
  sequence: ReindeerSymbol[]; // 50-step symbol sequence
  progress: Record<string, number>; // playerId -> 0..50 completed presses
  finishTimesMs: Record<string, number>; // playerId -> ms elapsed at 50/50
}

export interface DefuseState {
  holderId: string;
  readerIds: string[];
  wireColors: string[];
  correctWireIndex: number;
  manualClues: Record<string, string[]>; // readerId -> clues
  cutWireIndex: number | null;
  defused: boolean | null; // true = saved, false = exploded
  // Explosion resolution
  explosionStage: 'none' | 'pick-target' | 'dice-tiebreak' | 'done';
  targetPicks: Record<string, string>; // playerId -> desired target playerId
  tiedPlayerIds: string[];
  diceRolls: Record<string, [number, number]>;
  claimOrder: string[];
  claimedGifts: Record<string, string>; // winnerId -> targetPlayerId whose gift they claim
  remainingTargets: string[];
  activeClaimerId: string | null;
}

export type NaughtyMemoryItem = 'nutcracker' | 'coal' | 'candy';
export type NaughtyMemoryBoxColor = 'red' | 'green' | 'white' | 'blue';
export type NaughtyMemoryPhase =
  | 'closed-intro'
  | 'memorize'
  | 'lids-closing'
  | 'guessing'
  | 'reveal-placed'
  | 'reveal-graded'
  | 'dice-tiebreak';

export interface NaughtyMemoryState {
  phase: NaughtyMemoryPhase;
  phaseDurationMs: number;
  items: NaughtyMemoryItem[]; // 16 items across the 4x4 grid
  boxColors: NaughtyMemoryBoxColor[]; // 16 wrap colors across the 4x4 grid
  targetItems: [NaughtyMemoryItem, NaughtyMemoryItem]; // The 2 randomly chosen items for this match
  placements: Record<string, Record<number, NaughtyMemoryItem>>; // playerId -> { boxIndex: symbol }
  guessedDone: Record<string, boolean>; // playerId -> tapped Done
  percentages: Record<string, number>; // playerId -> 0..100%
  correctCounts: Record<string, number>;
  wrongCounts: Record<string, number>;
  tiedPlayerIds: string[];
  diceRolls: Record<string, [number, number]>; // playerId -> [die1, die2]
  diceRound: number;
}

export interface TriviaQuestionItem {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export type TriviaPhase = 'question' | 'reveal' | 'dice-tiebreak';

export interface TriviaState {
  phase: TriviaPhase;
  phaseDurationMs: number;
  roundNum: number;
  totalRounds: number;
  questions: TriviaQuestionItem[];
  answers: Record<string, number>; // playerId -> 0..3 (-1 if timed out)
  lastRoundResults: Record<string, 'right' | 'wrong'>;
  tiedPlayerIds: string[];
  diceRolls: Record<string, [number, number]>;
  diceRound: number;
}

export type FunniestElfPhase =
  | 'answering'
  | 'reading-question'
  | 'voting-question'
  | 'tally-question';

export interface FunniestElfState {
  phase: FunniestElfPhase;
  phaseDurationMs: number;
  questions: string[]; // 5 prompts
  promptIndices: number[]; // indices into MAJORITY_RULES_PROMPTS (0..29) for Santa voice clips
  playerQuestionOrders: Record<string, number[]>; // playerId -> shuffled [0..4] question order
  answersByPlayer: Record<string, string[]>; // playerId -> answers indexed by canonical question 0..4
  answeredCounts: Record<string, number>; // playerId -> how many questions answered so far (0..5)
  currentVoteQuestionIdx: number; // 0..4
  currentVoteOrder: string[]; // freshly shuffled anonymous participantIds for current question
  scoreboardOrder: string[]; // freshly shuffled participantIds so player order isn't predictable
  currentVotes: Record<string, string>; // voterId -> targetParticipantId
  lastQuestionVoteCounts: Record<string, number>; // participantId -> votes received on current question
  previousScores: Record<string, number>; // participantId -> score prior to current question's tally
}

export interface MiniGameState {
  mode: '1v1' | 'brawl';
  playMode?: MiniGamePlayMode;
  attackerId?: string | null;
  bountyTargetId?: string | null;
  gameId: MiniGameId;
  participantIds: string[];
  pods?: MiniGamePod[];
  byePlayerId?: string | null;
  startedAt: number;
  endsAt: number;
  stage: 'intro' | 'playing' | 'voting' | 'results';
  // First-time 4s TV demo watch lock + Ready Quorum
  firstPlayLockUntil?: number;
  firstPlayLockMs?: number;
  readyQuorumCapAt?: number;
  // Saboteur handicap
  saboteurUserId: string | null;
  saboteurEffect: SaboteurEffect | null;
  saboteurEndsAt: number;
  // Scores & status
  scores: Record<string, number>;
  eliminated: Record<string, boolean>;
  finished: Record<string, boolean>;
  finishTimesMs?: Record<string, number>;
  statusText: Record<string, string>;
  // Spectator Bleachers & Root For
  bleachersReactions?: BleacherReaction[];
  rootingFor?: Record<string, string>; // spectatorPlayerId -> contenderId
  // Game-specific payloads
  seed: number;
  prompt?: string;
  subPrompt?: string;
  // Social / Crowd games
  submissions: Record<string, string>; // playerId -> text or dataURL drawing
  votes: Record<string, string>; // voterId -> participantId
  votingOrder?: string[]; // Shuffled anonymous participantIds -> Drawing 1, Drawing 2, ...
  votingDurationMs?: number; // Clock-skew-proof voting timer (15000ms)
  // Grinch's Bluff
  bluffRealPlayerId?: string;
  bluffPrompts?: Record<string, string>;
  // Christmas Trivia (5-Round Multiple Choice + 2-Dice Tiebreaker)
  trivia?: TriviaState;
  // The Funniest Elf (5-Question Comedy Prompts -> 5 Sequential Anonymous Votes @ +100 pts/vote)
  funniestElf?: FunniestElfState;
  // Unified Start Screen -> 3-2-1 Countdown -> Active Gameplay across all mini-games
  introStage?: 'ready' | 'countdown' | 'active';
  introCountdownStep?: number; // 3 -> 2 -> 1
  gameDurationMs?: number; // Clock-skew-proof active duration (e.g. 25000 for Gift Stacker)
  // Gift Stacker live telemetry
  stackerHeights?: Record<string, number>; // 0..100 (% toward shimmery Finish Line)
  stackerBoxes?: Record<string, number>; // settled box count on table
  // Santa Quick Draw (server-authoritative stages — immune to phone clock skew!)
  quickDrawStage?: 'ready' | 'countdown' | 'red' | 'green';
  quickDrawCountdownStep?: number; // 3 -> 2 -> 1
  readyPlayerIds?: string[];
  quickDrawGreenAt?: number;
  quickDrawReactionMs?: Record<string, number>;
  resultsDurationMs?: number;
  // RPS (Main Event mirrored on `rps`; parallel 2P pods in `rpsPods`)
  rps?: {
    wins: Record<string, number>;
    currentRound: RPSRound;
    targetWins: number;
  };
  rpsPods?: Record<string, RpsPodState>;
  // Phone Simon
  simon?: {
    currentCommand: SimonCommand | null;
    commandHistory: number;
    responded: Record<string, boolean>;
  };
  // Pass the Phone / Defuse (legacy) & Frost Peaks Reindeer Derby (`pass-defuse`)
  defuse?: DefuseState;
  reindeerRace?: ReindeerRaceState;
  // Naughty List Memory (16-box 4x4 lid reveal -> 3s pause -> 2-symbol guessing -> grading -> 2-dice tiebreaker)
  memory?: NaughtyMemoryState;
  // Final outcome
  winnerId: string | null;
  loserIds: string[];
  peekWinnersIds?: string[];
  podWinnersSummary?: Array<{
    podId: string;
    label: string;
    isMainEvent: boolean;
    winnerId: string;
    winnerName: string;
    rewardLabel: string;
  }>;
}

export interface RewardState {
  mode: '1v1' | 'brawl';
  playMode?: MiniGamePlayMode;
  gameId?: MiniGameId;
  attackerId?: string | null;
  bountyTargetId?: string | null;
  winnerId: string;
  participantIds: string[];
  peekWinnersIds?: string[];
  resolved: boolean;
  summary: string | null;
}

export interface SantaSpeech {
  id: number;
  text: string;
  clips?: string[]; // Ordered static MP3 clip IDs from /audio/santa/<id>.mp3
  mood: 'jolly' | 'dramatic' | 'urgent' | 'celebrate';
  timestamp: number;
}

export interface ContinueGate {
  gateId: number; // Increments whenever gate starts or resumes (clock-skew-proof!)
  prompt: string;
  buttonLabel: string;
  readyPlayerIds: string[];
  neededCount: number;
  totalHumans: number;
  autoAdvanceAt: number;
  remainingMs: number;
  durationSec: number;
  pausedRemainingMs?: number;
}

export interface ActivePeekState {
  peekId: number;
  playerId: string;
  playerNumber: number;
  playerName: string;
  playerAvatar: string;
  stage: 'selecting' | 'viewing';
  durationMs: number; // 10000ms once viewing starts
}

export interface PauseState {
  playerId: string;
  playerName: string;
  pausedAt: number;
}

export interface RoomState {
  roomCode: string;
  practiceMode?: boolean;
  phase: GamePhase;
  vipPlayerId: string | null;
  continueGate: ContinueGate | null;
  pausedBy: PauseState | null;
  /** @deprecated Non-blocking peeks replace global activePeek freeze; always null on server */
  activePeek: ActivePeekState | null;
  nonBlockingPeekToast?: NonBlockingPeekToast | null;
  myPeekedSecrets?: Record<string, PeekedGiftSecret>;
  totalRounds: number;
  currentRound: number;
  roundType: RoundType;
  turnInRound: number;
  turnsPerRound: number;
  globalTurnCounter: number;
  playedGameCounts: Record<string, number>;
  /** @deprecated Bonus cards removed; kept false until Sprint 2/3 client UI cleanup */
  bonusCardsDealt: boolean;
  seatOrder: string[]; // Player roster order (circle-free!)
  /** @deprecated Physical seating lock removed; kept true in-game for legacy client shims */
  seatingLocked: boolean;
  players: Record<string, Player>;
  gifts: Record<string, Gift>;
  // Active turn / overlays
  activePlayerId: string | null;
  chaos: ChaosState | null;
  /** @deprecated 7s Bonus Card announcement removed; always null on server */
  announcement: AnnouncementState | null;
  miniGame: MiniGameState | null;
  reward: RewardState | null;
  // Direct Phone Gift Handoffs (replaces physical Seating Circle swaps!)
  pendingHandoffs?: Record<string, PendingHandoff> | null;
  handoffConfirmedIds?: string[];
  handoffRequiredIds?: string[];
  // Big Reveal Superlatives
  superlatives?: PartySuperlatives | null;
  // Peek waves schedule
  peekWavePlan: Record<number, string[]>; // roundNumber -> playerIds scheduled for baseline peek
  // History & Santa voice
  eventLog: string[];
  santaSpeech: SantaSpeech | null;
  // Highlighted gift transfer animation on Host TV
  lastSwapAnimation: {
    id: number;
    pairs: [string, string][];
    label: string;
  } | null;
}

// Client -> Server WebSocket messages
export type ClientMessage =
  | { type: 'host-connect' }
  | {
      type: 'player-join';
      playerId?: string;
      name: string;
      avatar: string;
      clue: string;
      secretContents?: string;
      practiceMode?: boolean;
    }
  | { type: 'set-total-rounds'; totalRounds: number }
  | { type: 'reorder-seats'; seatOrder: string[] }
  | { type: 'set-left-neighbor'; leftPlayerId: string }
  | { type: 'lock-seating'; locked: boolean }
  | { type: 'add-bot' }
  | { type: 'remove-player'; playerId: string }
  | { type: 'start-game' }
  | { type: 'next-turn' }
  | { type: 'continue-phase' }
  // Secret Peeking (Non-Blocking Private Peeks + Legacy Shims)
  | { type: 'use-peek'; giftId: string }
  | { type: 'peek-open' }
  | { type: 'request-peek'; choice: 'self' | 'left' | 'right' | 'any'; targetPlayerId?: string }
  | { type: 'peek-close' }
  // Spectator Bleachers & Rooting
  | { type: 'bleacher-react'; kind: BleacherReactionKind }
  | { type: 'root-for'; targetPlayerId: string }
  // Direct Physical Gift Handoff Confirmation
  | { type: 'confirm-handoff' }
  // Chaos actions
  | { type: 'chaos-ack-apply' }
  | { type: 'chaos-pivot-swap'; partnerId: string }
  | { type: 'chaos-hot-potato-pass'; targetId: string }
  | { type: 'chaos-padlock-select'; targetId: string }
  // 1v1 Target selection
  | { type: 'select-challenge-target'; targetId: string }
  // Bonus cards
  | { type: 'bonus-card-pause'; cardId: BonusCardId }
  | { type: 'bonus-card-cancel' }
  | {
      type: 'bonus-card-confirm';
      cardId: BonusCardId;
      targetPlayerId?: string;
      chosenGameId?: MiniGameId;
    }
  // Mini-game actions
  | { type: 'mg-ready' }
  | {
      type: 'mg-score';
      score: number;
      finished?: boolean;
      eliminated?: boolean;
      statusText?: string;
      heightPct?: number;
      boxCount?: number;
    }
  | { type: 'mg-submit'; value: string }
  | { type: 'mg-vote'; targetParticipantId: string }
  | { type: 'mg-quick-draw-tap'; reactionMs?: number }
  | { type: 'mg-rps-pick'; choice: RPSChoice }
  | { type: 'mg-trivia-answer'; value: number }
  | { type: 'mg-trivia-roll-dice' }
  | { type: 'mg-elf-answer'; questionIdx: number; answer: string }
  | { type: 'mg-elf-vote'; targetParticipantId: string }
  | { type: 'mg-reindeer-press'; count: number }
  | { type: 'mg-simon-action'; action: 'tap-blue' | 'tap-red' | 'tap-green' | 'swipe-up' }
  | { type: 'mg-defuse-cut'; wireIndex: number }
  | { type: 'mg-defuse-pick-target'; targetId: string }
  | { type: 'mg-defuse-roll-dice' }
  | { type: 'mg-defuse-claim'; targetId: string }
  | {
      type: 'mg-memory-update';
      placements: Record<number, NaughtyMemoryItem>;
      done?: boolean;
    }
  | { type: 'mg-memory-roll-dice' }
  | { type: 'mg-force-end' }
  // Winner Rewards
  | { type: 'reward-1v1'; action: 'keep' | 'steal'; targetId?: string }
  | { type: 'reward-brawl'; action: 'steal' | 'swap' | 'keep'; targetA?: string; targetB?: string }
  // Host Demo Controls
  | { type: 'host-trigger-specific'; kind: 'chaos' | '1v1' | 'brawl'; id?: string }
  // Mini-Game Arcade / Practice Mode
  | { type: 'practice-init'; playerId?: string; name: string; avatar: string; botCount: number }
  | { type: 'practice-launch'; gameId: MiniGameId; saboteurEffect?: SaboteurEffect | null }
  | { type: 'practice-return-lobby' }
  // Phone-driven Continue consensus, Pause & TV display-only resets
  | { type: 'vote-continue' }
  | { type: 'toggle-pause' }
  | { type: 'restart-lobby' }
  | { type: 'restart-game' };

// Server -> Client WebSocket messages
export type ServerMessage =
  | { type: 'state'; state: RoomState; yourPlayerId?: string }
  | { type: 'joined'; playerId: string; state: RoomState }
  | { type: 'peek-result'; reveal: PeekReveal }
  | { type: 'error'; message: string };
