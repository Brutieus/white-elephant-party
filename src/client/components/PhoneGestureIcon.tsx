import type { MiniGameId } from '../../shared/types';

export type PhoneOrientation = 'portrait' | 'landscape';

export interface MiniGameBriefingSpec {
  gameId: MiniGameId;
  iconSrc: string;
  orientation: PhoneOrientation;
  orientationLabel: string;
  controlLabel: string;
  threeWordGoal: string;
  countdownHint: string;
  shortRules: [
    { iconSrc?: string; emoji?: string; text: string },
    { iconSrc?: string; emoji?: string; text: string },
  ];
  hasWarmupPad?: boolean;
  warmupPrompt?: string;
}

const DEFAULT_BRIEFING: MiniGameBriefingSpec = {
  gameId: 'santa-toss',
  iconSrc: '/art/ui/phone-icons/phone-portrait-tap.png',
  orientation: 'portrait',
  orientationLabel: 'HOLD UPRIGHT',
  controlLabel: 'Tap Screen',
  threeWordGoal: 'PLAY · SCORE · WIN!',
  countdownHint: 'Hold Phone Upright · Get Ready!',
  shortRules: [
    { iconSrc: '/art/ui/game-kit/hand-pointer-3d.png', text: 'Follow the prompt on your phone!' },
    { iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png', text: 'Highest score takes the crown!' },
  ],
};

export const MINI_GAME_BRIEFINGS: Record<MiniGameId, MiniGameBriefingSpec> = {
  'santa-toss': {
    gameId: 'santa-toss',
    iconSrc: '/art/ui/phone-icons/phone-portrait-pull.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Pull & Release',
    threeWordGoal: 'PULL · AIM · SINK!',
    countdownHint: 'Pull Back Slingshot · Aim Green Chimney!',
    shortRules: [
      { iconSrc: '/art/toss-slingshot.png', text: 'Pull back & aim at green chimney' },
      { iconSrc: '/art/toss-gift-gold.png', text: 'Streaks boost gifts to +2 & +3 pts' },
    ],
    hasWarmupPad: true,
    warmupPrompt: 'Practice pulling & releasing the slingshot!',
  },
  'present-stacker': {
    gameId: 'present-stacker',
    iconSrc: '/art/ui/phone-icons/phone-portrait-tap.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Tap DROP',
    threeWordGoal: 'TIME · DROP · STACK!',
    countdownHint: 'Tap DROP to Stack High!',
    shortRules: [
      { iconSrc: '/art/toss-gift-red.png', text: 'Tap DROP to stack swinging gifts' },
      { iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png', text: 'Hold the white finish line 1.5s!' },
    ],
  },
  'snowball-sniper': {
    gameId: 'snowball-sniper',
    iconSrc: '/art/ui/phone-icons/phone-portrait-tap.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Tap Windows',
    threeWordGoal: 'PELT MONSTERS · SPARE ELVES!',
    countdownHint: 'Tap Green Monsters · Spare Elves!',
    shortRules: [
      { iconSrc: '/art/sniper-icon-monster.png', text: 'Tap Green Monsters for +5 pts' },
      { iconSrc: '/art/sniper-icon-elf.png', text: 'Avoid Elves & Reindeer (-2 pts)' },
    ],
  },
  'elf-assembly': {
    gameId: 'elf-assembly',
    iconSrc: '/art/ui/phone-icons/phone-portrait-drag.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Drag & Flick',
    threeWordGoal: 'SORT COLORS · FLICK DUDS!',
    countdownHint: 'Drag to Matching Bins · Flick Black Duds!',
    shortRules: [
      { iconSrc: '/art/toss-gift-green.png', text: 'Drag colored gifts to matching bins' },
      { iconSrc: '/art/ui/game-kit/prop-bomb-3d.png', text: 'Flick BLACK bombs off the belt!' },
    ],
    hasWarmupPad: true,
    warmupPrompt: 'Practice flicking a black package off the belt!',
  },
  'naughty-memory': {
    gameId: 'naughty-memory',
    iconSrc: '/art/ui/phone-icons/phone-portrait-drag.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Memorize & Label',
    threeWordGoal: 'LOOK · REMEMBER · LABEL!',
    countdownHint: 'Memorize All 16 Open Boxes!',
    shortRules: [
      { iconSrc: '/art/memory-open-red-candy.png', text: 'Memorize 16 open boxes in 10s' },
      { iconSrc: '/art/memory-token-candy.png', text: 'Label the 2 target items accurately' },
    ],
  },
  'quick-draw': {
    gameId: 'quick-draw',
    iconSrc: '/art/ui/phone-icons/phone-portrait-tap.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Wait & Smash',
    threeWordGoal: 'HOLD RED · SMASH GREEN!',
    countdownHint: 'Hands Ready · Wait for GREEN Flag!',
    shortRules: [
      { iconSrc: '/art/quickdraw-santa-red.png', text: 'HOLD STEADY on Red — early tap = DQ!' },
      { iconSrc: '/art/quickdraw-santa-green.png', text: 'SMASH STOP the instant Green flies!' },
    ],
  },
  'shake-off': {
    gameId: 'shake-off',
    iconSrc: '/art/ui/phone-icons/phone-portrait-shake.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Shake Side-to-Side',
    threeWordGoal: 'SHAKE · RING · FRENZY!',
    countdownHint: 'Grip Phone Tight · Shake Side-to-Side!',
    shortRules: [
      { iconSrc: '/art/slalom-bell.png', text: 'Shake phone fast side-to-side!' },
      { iconSrc: '/art/ui/game-kit/hand-pointer-3d.png', text: 'Or smash the backup bell button' },
    ],
    hasWarmupPad: true,
    warmupPrompt: 'Give your phone a test shake (or tap the bell)!',
  },
  rps: {
    gameId: 'rps',
    iconSrc: '/art/ui/phone-icons/phone-portrait-tap.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Pick Card',
    threeWordGoal: 'ELF · DEER · CANDY!',
    countdownHint: 'Best of 3 · Pick Your Champion!',
    shortRules: [
      { iconSrc: '/art/rps-elf.png', text: 'Elf > Deer · Deer > Candy · Candy > Elf' },
      { iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png', text: 'First player to 2 wins takes it!' },
    ],
  },
  'drawing-challenge': {
    gameId: 'drawing-challenge',
    iconSrc: '/art/ui/phone-icons/phone-portrait-draw.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Draw Scene',
    threeWordGoal: 'SKETCH · SUBMIT · VOTE!',
    countdownHint: '60s to Sketch · Everyone Votes!',
    shortRules: [
      { iconSrc: '/art/icon-drawing-challenge.jpg', text: 'Sketch the secret holiday scene' },
      { iconSrc: '/art/ui/game-kit/hand-pointer-3d.png', text: 'Room votes anonymously on the TV!' },
    ],
  },
  'carol-mashup': {
    gameId: 'carol-mashup',
    iconSrc: '/art/ui/phone-icons/phone-portrait-type.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Type Lyric',
    threeWordGoal: 'WRITE · RHYME · VOTE!',
    countdownHint: 'Finish the Holiday Lyric · Be Funny!',
    shortRules: [
      { iconSrc: '/art/icon-carol-mashup.jpg', text: 'Finish the classic carol hilariously' },
      { iconSrc: '/art/ui/game-kit/hand-pointer-3d.png', text: 'Room votes anonymously for the hit!' },
    ],
  },
  'holiday-trivia': {
    gameId: 'holiday-trivia',
    iconSrc: '/art/ui/phone-icons/phone-portrait-tap.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Pick & Submit',
    threeWordGoal: 'THINK · TAP · SUBMIT!',
    countdownHint: '5 Christmas Questions · Tap Submit!',
    shortRules: [
      { iconSrc: '/art/icon-christmas-trivia.jpg', text: 'Answer 5 holiday questions (+1 pt)' },
      { iconSrc: '/art/memory-die-6.png', text: '2-dice roll-off breaks any tie!' },
    ],
  },
  'sleigh-slalom': {
    gameId: 'sleigh-slalom',
    iconSrc: '/art/ui/phone-icons/phone-landscape-tilt.png',
    orientation: 'landscape',
    orientationLabel: 'TURN SIDEWAYS',
    controlLabel: 'Tilt Left / Right',
    threeWordGoal: 'TILT · DODGE · BELLS!',
    countdownHint: 'Hold Phone Sideways · Tilt Left & Right!',
    shortRules: [
      { iconSrc: '/art/slalom-bell.png', text: 'Tilt sideways to grab gold bells (+35)' },
      { iconSrc: '/art/slalom-tree.png', text: 'Dodge pine trees & rocks (-70% speed)' },
    ],
    hasWarmupPad: true,
    warmupPrompt: 'Tilt phone sideways to test steering & unlock motion!',
  },
  'majority-rules': {
    gameId: 'majority-rules',
    iconSrc: '/art/ui/phone-icons/phone-portrait-type.png',
    orientation: 'portrait',
    orientationLabel: 'HOLD UPRIGHT',
    controlLabel: 'Type Answers',
    threeWordGoal: 'JOKE · LAUGH · VOTE!',
    countdownHint: 'Answer 5 Prompts · +100 pts per Vote!',
    shortRules: [
      { iconSrc: '/art/icon-funniest-elf.jpg', text: 'Write funny replies to 5 holiday prompts' },
      { iconSrc: '/art/ui/game-kit/medal-gold-3d.png', text: 'Earn +100 pts for every room vote!' },
    ],
  },
  'pass-defuse': {
    gameId: 'pass-defuse',
    iconSrc: '/art/ui/phone-icons/phone-landscape-keypad.png',
    orientation: 'landscape',
    orientationLabel: 'TURN SIDEWAYS',
    controlLabel: 'Tap Matching Buttons',
    threeWordGoal: 'MATCH SYMBOLS · SPRINT!',
    countdownHint: 'Hold Phone Sideways · Match Glowing Symbols!',
    shortRules: [
      { iconSrc: '/art/reindeer-wood-sign.png', text: 'Match the glowing wooden sign symbol' },
      { iconSrc: '/art/ui/game-kit/trophy-superlative-3d.png', text: 'First reindeer across the finish wins!' },
    ],
    hasWarmupPad: true,
    warmupPrompt: 'Tap the glowing symbol to test your sprint keypad!',
  },
  // Legacy hidden games (safe fallbacks)
  'unwrap-layers': {
    ...DEFAULT_BRIEFING,
    gameId: 'unwrap-layers',
    iconSrc: '/art/ui/phone-icons/phone-portrait-drag.png',
    controlLabel: 'Swipe & Tap',
    threeWordGoal: 'SWIPE · SMASH · UNWRAP!',
  },
  'stop-clock': {
    ...DEFAULT_BRIEFING,
    gameId: 'stop-clock',
    threeWordGoal: 'COUNT · STOP · 10.00s!',
  },
  'naughty-pitch': {
    ...DEFAULT_BRIEFING,
    gameId: 'naughty-pitch',
    iconSrc: '/art/ui/phone-icons/phone-portrait-type.png',
    controlLabel: 'Pitch Aloud',
    threeWordGoal: 'PITCH · SELL · VOTE!',
  },
  'grinch-bluff': {
    ...DEFAULT_BRIEFING,
    gameId: 'grinch-bluff',
    iconSrc: '/art/ui/phone-icons/phone-portrait-type.png',
    controlLabel: 'Read Aloud',
    threeWordGoal: 'BLUFF · READ · VOTE!',
  },
  'phone-simon': {
    ...DEFAULT_BRIEFING,
    gameId: 'phone-simon',
    threeWordGoal: 'WATCH · OBEY · SURVIVE!',
  },
};

export function getMiniGameBriefing(gameId: MiniGameId): MiniGameBriefingSpec {
  return MINI_GAME_BRIEFINGS[gameId] || DEFAULT_BRIEFING;
}

interface PhoneGestureIconProps {
  gameId: MiniGameId;
  size?: 'sm' | 'md' | 'lg';
  showBadge?: boolean;
  className?: string;
}

export function PhoneGestureIcon({
  gameId,
  size = 'md',
  showBadge = true,
  className = '',
}: PhoneGestureIconProps) {
  const spec = getMiniGameBriefing(gameId);
  const isLandscape = spec.orientation === 'landscape';

  const imgSize =
    size === 'lg'
      ? isLandscape
        ? 'h-24 sm:h-28 w-auto'
        : 'h-28 sm:h-32 w-auto'
      : size === 'sm'
        ? 'h-12 w-auto'
        : isLandscape
          ? 'h-12 sm:h-16 w-auto'
          : 'h-16 sm:h-20 w-auto';

  return (
    <div className={`inline-flex items-center gap-2 max-w-full select-none ${className}`}>
      <div className="relative shrink-0 flex items-center justify-center">
        <div className="pointer-events-none absolute inset-1 rounded-full bg-amber-300/25 blur-md" />
        <img
          src={spec.iconSrc}
          alt={`${spec.orientationLabel} - ${spec.controlLabel}`}
          draggable={false}
          className={`relative z-10 object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.68)] ${imgSize}`}
        />
      </div>

      {showBadge && (
        <div className="flex flex-col items-start text-left min-w-0">
          <span
            className={`inline-flex items-center rounded-full border px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10.5px] font-black uppercase tracking-wide whitespace-nowrap shadow ${
              isLandscape
                ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-yellow-100 text-amber-950'
                : 'bg-gradient-to-b from-emerald-400 to-emerald-600 border-emerald-100 text-emerald-950'
            }`}
          >
            {isLandscape ? '↔ ' : '↕ '}
            {spec.orientationLabel}
          </span>
          <span className="font-display text-sm sm:text-base lg:text-lg font-extrabold text-[#fff7e6] leading-tight mt-1 drop-shadow">
            {spec.controlLabel}
          </span>
        </div>
      )}
    </div>
  );
}
