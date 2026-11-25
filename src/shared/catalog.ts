import type { BonusCardId, ChaosEventId, MiniGameCategory, MiniGameId } from './types';

export interface MiniGameMeta {
  id: MiniGameId;
  name: string;
  category: MiniGameCategory;
  emoji: string;
  iconSrc?: string;
  tagline: string;
  durationSec: number;
  instructions: string;
}

export const MINI_GAMES: Record<MiniGameId, MiniGameMeta> = {
  // 10 Arcade, Physics & Reflex Mini-Games (1v1, scales to 3-4)
  'santa-toss': {
    id: 'santa-toss',
    name: 'Santa Toss',
    category: 'arcade',
    emoji: '🎅',
    tagline: 'Swipe up to flick Santa into the moving rooftop chimney!',
    durationSec: 20,
    instructions: 'Swipe upward to launch Santa! Account for chimney speed. Highest score in 20s wins.',
  },
  'present-stacker': {
    id: 'present-stacker',
    name: 'Gift Stacker',
    category: 'arcade',
    emoji: '🎁',
    iconSrc: '/art/icon-gift-stacker.jpg',
    tagline: 'Drop heavy presents from the moving crane — hit the finish line or build the highest stack!',
    durationSec: 25,
    instructions:
      'Tap DROP in the lower-right to release presents onto the table! Hold the white shimmery finish line for 1.5s to win instantly, or have the highest gift after 25s!',
  },
  'snowball-sniper': {
    id: 'snowball-sniper',
    name: 'Snowball Sniper',
    category: 'arcade',
    emoji: '❄️',
    tagline: 'Peg the Grinch (+100), spare the Elves & Reindeer (-50)!',
    durationSec: 15,
    instructions: 'Tap windows where the Grinch pops up! Avoid hitting Elves or Reindeer.',
  },
  'elf-assembly': {
    id: 'elf-assembly',
    name: 'Elf Assembly Line',
    category: 'arcade',
    emoji: '🏭',
    tagline: 'Sort Red, Green & Gold gifts into matching chutes — 2 strikes and you’re out!',
    durationSec: 25,
    instructions: 'Swipe or tap the matching chute (Red, Green, Gold) before the gift falls. 2 strikes = eliminated!',
  },
  'unwrap-layers': {
    id: 'unwrap-layers',
    name: 'Unwrap the Layers',
    category: 'arcade',
    emoji: '🎀',
    tagline: 'Rip through 15 layers of tape, ribbon, ice, and chains!',
    durationSec: 30,
    instructions: 'Match each layer gesture: Swipe to cut ribbon/tape, rapid-tap to smash ice, pinch/dual-tap to untie bows!',
  },
  'naughty-memory': {
    id: 'naughty-memory',
    name: 'Naughty List Memory',
    category: 'arcade',
    emoji: '🍬',
    tagline: '3-second flash! Remember every Candy Cane and dodge the Coal.',
    durationSec: 25,
    instructions: 'Memorize the 3×3 grid for 3 seconds. After it wraps & shuffles, tap every Candy Cane without hitting Coal!',
  },
  'quick-draw': {
    id: 'quick-draw',
    name: 'Santa Quick Draw',
    category: 'arcade',
    emoji: '🚩',
    iconSrc: '/art/icon-quick-draw.jpg',
    tagline: 'Wait for Santa to raise the GREEN flag, then smash STOP first!',
    durationSec: 15,
    instructions:
      'Press START when ready! Santa raises his RED flag first — hold steady! When he drops Red and raises GREEN, smash STOP! Tap before Green = DQ!',
  },
  'shake-off': {
    id: 'shake-off',
    name: 'The Shake-Off',
    category: 'arcade',
    emoji: '🔔',
    tagline: '10-second furious phone-shaking tug-of-war!',
    durationSec: 10,
    instructions: 'Shake your phone as fast as humanly possible (or mash the SHAKE button) for 10 seconds!',
  },
  'stop-clock': {
    id: 'stop-clock',
    name: 'Stop the Clock',
    category: 'arcade',
    emoji: '⏱️',
    tagline: 'Timer vanishes at 3.00s — stop closest to 10.00s without going over!',
    durationSec: 16,
    instructions: 'Watch the clock until it turns invisible at 3.00s. Tap STOP as close to 10.00s as possible without busting!',
  },
  rps: {
    id: 'rps',
    name: 'Rock-Paper-Scissors',
    category: 'arcade',
    emoji: '✊',
    tagline: 'Best-of-3 festive fast-tap showdown!',
    durationSec: 35,
    instructions: 'Pick Rock, Paper, or Scissors each round. First to 2 round wins takes the match!',
  },

  // 5 Social, Creative & Crowd-Voted Mini-Games (1v1, scales to 3-4)
  'drawing-challenge': {
    id: 'drawing-challenge',
    name: 'Christmas Drawing Challenge',
    category: 'social',
    emoji: '🎨',
    tagline: 'Draw the secret holiday word — the room votes for the masterpiece!',
    durationSec: 30,
    instructions: 'Draw the prompt in the white canvas before time runs out. Then everyone votes on the TV gallery!',
  },
  'naughty-pitch': {
    id: 'naughty-pitch',
    name: 'Naughty or Nice Pitch',
    category: 'social',
    emoji: '🎤',
    tagline: '20 seconds IRL to sell a terrible fake gift like it’s pure gold!',
    durationSec: 25,
    instructions: 'Pitch your awful fake gift aloud to the room! Make them laugh and vote for your pitch.',
  },
  'carol-mashup': {
    id: 'carol-mashup',
    name: 'Carol Mashup',
    category: 'social',
    emoji: '🎶',
    tagline: 'Finish the famous Christmas lyric with the funniest 4-word twist!',
    durationSec: 28,
    instructions: 'Type a hilarious ending to the classic holiday lyric. The room votes for the best punchline!',
  },
  'grinch-bluff': {
    id: 'grinch-bluff',
    name: "The Grinch's Bluff",
    category: 'social',
    emoji: '😈',
    tagline: 'One real obscure holiday tradition, one fake — read with a straight face!',
    durationSec: 35,
    instructions: 'Read your assigned holiday tradition aloud like it is 100% real. The room votes on who tells the truth!',
  },
  'holiday-trivia': {
    id: 'holiday-trivia',
    name: 'Holiday Trivia / Closest Guess',
    category: 'social',
    emoji: '🧠',
    tagline: 'Festive trivia or closest-without-going-over number showdown!',
    durationSec: 18,
    instructions: 'Lock in your answer fast! Closest without going over (or fastest correct answer) wins.',
  },

  // 4 Group Brawls (3-4 Players)
  'sleigh-slalom': {
    id: 'sleigh-slalom',
    name: 'Sleigh Ride Slalom',
    category: 'brawl',
    emoji: '🛷',
    tagline: 'Steer Santa’s sleigh past trees & snowmen while snagging gold bells!',
    durationSec: 25,
    instructions: 'Tilt your phone or hold Left/Right edges to steer. Survive longest & grab gold bells!',
  },
  'phone-simon': {
    id: 'phone-simon',
    name: 'Phone Simon Says',
    category: 'brawl',
    emoji: '📣',
    tagline: 'Watch the Host TV! Obey Simon, ignore fakes — 2 seconds per prompt!',
    durationSec: 30,
    instructions: 'Follow commands ONLY when "SIMON SAYS"! Ignore fakes and "Don’t Tap" traps. Last standing wins!',
  },
  'majority-rules': {
    id: 'majority-rules',
    name: 'Majority Rules',
    category: 'brawl',
    emoji: '🗳️',
    tagline: 'Write the funniest holiday answer — the whole party crowns the winner!',
    durationSec: 28,
    instructions: 'Type your wittiest answer to the holiday prompt. The room votes for the winner!',
  },
  'pass-defuse': {
    id: 'pass-defuse',
    name: 'Pass the Phone / Defuse',
    category: 'brawl',
    emoji: '💣',
    tagline: '1 Bomb Holder, 2 Manual Readers, 3 Wires, 20 Seconds — YELL FAST!',
    durationSec: 20,
    instructions: 'Manual Readers yell the defusal rules! Bomb Holder cuts the right wire in 20s — or BOOM & gift chaos!',
  },
};

export const HEAD_TO_HEAD_IDS: MiniGameId[] = (Object.keys(MINI_GAMES) as MiniGameId[]).filter(
  (id) => MINI_GAMES[id].category !== 'brawl'
);

export const BRAWL_GAME_IDS: MiniGameId[] = (Object.keys(MINI_GAMES) as MiniGameId[]).filter(
  (id) => MINI_GAMES[id].category === 'brawl'
);

export interface BonusCardMeta {
  id: BonusCardId;
  name: string;
  emoji: string;
  timing: 'announcement' | 'outside';
  participantOnly?: boolean;
  shortDesc: string;
  accent: string;
}

export const BONUS_CARDS: Record<BonusCardId, BonusCardMeta> = {
  'add-player': {
    id: 'add-player',
    name: 'Add Player',
    emoji: '➕',
    timing: 'announcement',
    participantOnly: true,
    shortDesc: 'Force any other player into your upcoming match (turns 1v1 into 3-way chaos!).',
    accent: 'from-emerald-500 to-teal-700',
  },
  're-roll': {
    id: 're-roll',
    name: 'Re-Roll',
    emoji: '🎲',
    timing: 'announcement',
    shortDesc: 'Cancel the announced mini-game and randomly draw a brand-new one.',
    accent: 'from-amber-500 to-orange-700',
  },
  'pick-game': {
    id: 'pick-game',
    name: 'Pick the Game',
    emoji: '🎯',
    timing: 'announcement',
    shortDesc: 'Override the random draw and hand-pick which mini-game gets played next.',
    accent: 'from-violet-500 to-purple-800',
  },
  saboteur: {
    id: 'saboteur',
    name: 'The Saboteur',
    emoji: '🧨',
    timing: 'announcement',
    shortDesc: 'Hit every other player in the upcoming match with a 5-second visual/control handicap!',
    accent: 'from-rose-500 to-red-800',
  },
  'group-avoid': {
    id: 'group-avoid',
    name: 'Group Avoid',
    emoji: '🛡️',
    timing: 'outside',
    shortDesc: 'Shield yourself from being picked for Group Brawls for the next 2 player pings.',
    accent: 'from-sky-500 to-blue-800',
  },
  'the-peeker': {
    id: 'the-peeker',
    name: 'Sneak Peek',
    emoji: '🧝',
    timing: 'outside',
    shortDesc: 'Pause the party for 10s to secretly peek inside ANY wrapped gift in the circle!',
    accent: 'from-yellow-400 to-amber-700',
  },
};

export const BONUS_CARD_IDS = Object.keys(BONUS_CARDS) as BonusCardId[];

export const CHAOS_META: Record<ChaosEventId, { name: string; emoji: string; blurb: string }> = {
  'conveyor-belt': {
    name: 'The Conveyor Belt',
    emoji: '🔄',
    blurb: 'Everyone passes their gift around the circle — skipping Padlocked seats!',
  },
  'cross-fire': {
    name: 'The Cross-Fire',
    emoji: '⚔️',
    blurb: 'Swap gifts with the person sitting directly across the circle from you!',
  },
  'demographic-pivot': {
    name: 'Unique Gift Swap',
    emoji: '🪩',
    blurb: 'Matching guests stand up and trade gifts with each other!',
  },
  'hot-potato': {
    name: 'The Hot Potato Bomb',
    emoji: '💣',
    blurb: 'Pass the ticking bomb! Hold it 2.5s and it jumps automatically!',
  },
  padlock: {
    name: 'The Padlock',
    emoji: '🔒',
    blurb: 'Lock any seat in the circle for the next 2 full rounds!',
  },
};

export const DEMOGRAPHIC_PIVOTS = [
  'Everyone born in an EVEN month, stand up and swap gifts with someone else standing up!',
  'Everyone wearing RED or GREEN right now, stand up and swap gifts with another standing player!',
  'The TALLEST and SHORTEST players in the circle — stand up and trade gifts!',
  'The OLDEST and YOUNGEST players in the room — swap your gifts right now!',
  'Everyone who owns a PET, stand up and swap gifts with another pet owner!',
  'Everyone who drank COFFEE or COCOA today, stand up and swap with someone else standing!',
  'Everyone whose first name starts with A–L, stand up and trade with someone else standing!',
];

export const DRAWING_WORDS = [
  'Santa Stuck in a Chimney',
  'Angry Gingerbread Man',
  'Reindeer on Roller Skates',
  'Melting Snowman',
  'The Grinch Stealing Socks',
  'Elf Driving a Forklift',
  'Fruitcake Brick',
  'Polar Bear Drinking Cocoa',
  'Christmas Tree on Fire',
  'Ugly Holiday Sweater',
  'Sleigh with Flat Tires',
  'Penguin Ice Fishing',
];

export const BAD_GIFT_PITCHES = [
  'A half-eaten fruitcake from 2019 still in tin foil',
  'One single wool sock (left foot only, slightly damp)',
  'A 2014 wall calendar of mildly disappointed cats',
  'A scented candle labeled "Wet Dog & Pine"',
  'An expired \$5 Blockbuster gift card',
  'A 1,000-piece puzzle with 3 crucial corner pieces missing',
  'A porcelain clown figurine that stares at you in the dark',
  'A manual toaster that only burns the word "MEH" into bread',
  'A VHS tape of a 3-hour fireplace loop (no VCR included)',
  'A mug that reads "World’s Okayest Acquaintance"',
];

export const CAROL_MASHUPS = [
  'Jingle bells, Batman smells, Robin laid an egg — the Batmobile lost a wheel and ___!',
  'Deck the halls with boughs of holly, ’tis the season to ___!',
  'All I want for Christmas is my two front teeth, and maybe ___!',
  'Rudolph the Red-Nosed Reindeer had a very shiny nose, and if you ever saw it ___!',
  'Frosty the Snowman was a jolly happy soul, with a corncob pipe and ___!',
  'You better watch out, you better not cry, Santa Claus is coming to ___!',
  'On the twelfth day of Christmas, my true love gave to me: twelve ___!',
  'We wish you a Merry Christmas and a very ___!',
];

export const MAJORITY_RULES_PROMPTS = [
  'Worst possible gift to bring to a White Elephant party?',
  'What is Santa actually doing on December 26th?',
  'The real reason Rudolph wasn’t allowed in reindeer games?',
  'What is the Elf Union going on strike over this year?',
  'Worst holiday cookie flavor imaginable?',
  'What did the Grinch actually get on his annual performance review?',
  'Most awkward thing to unwrap in front of your grandparents?',
];

export const GRINCH_BLUFF_PAIRS: { real: string; fakes: string[] }[] = [
  {
    real: 'In Catalonia, families feed a smiling wooden log called Tió de Nadal for weeks, then beat it with sticks on Christmas Eve until it "poops" out presents.',
    fakes: [
      'In northern Finland, families freeze a single boiled potato inside a snow globe and whoever melts it first gets first pick of dinner.',
      'In rural Belgium, children leave a bowl of warm mustard on the windowsill so St. Nicholas can polish his brass boots.',
      'In coastal Scotland, neighbors trade one mismatched shoe on December 23rd to guarantee calm winter seas.',
    ],
  },
  {
    real: 'In Ukraine, it is traditional to decorate Christmas trees with artificial spider webs for good luck, inspired by a folktale about a poor widow.',
    fakes: [
      'In southern Iceland, families hang three pickled herrings from the chandelier until New Year’s Eve to ward off icy drafts.',
      'In Alpine Austria, guests must enter Christmas dinner walking backward so bad luck cannot follow them inside.',
      'In central Portugal, every household hides a dried fig inside a loaf of bread; whoever bites it has to sing opera until midnight.',
    ],
  },
  {
    real: 'In Norway, people traditionally hide their brooms on Christmas Eve to stop witches and mischievous spirits from stealing them for a midnight ride.',
    fakes: [
      'In Denmark, families paint their front doorknobs bright peppermint green on December 21st to invite passing carolers.',
      'In Wales, neighbors compete to stack the tallest tower of turnips outside the town hall before sunrise on Boxing Day.',
      'In northern Italy, children tie small bells to their pillows so they can hear the exact moment Befana flies over the roof.',
    ],
  },
  {
    real: 'In Caracas, Venezuela, streets are closed to cars before dawn so crowds can roller-skate together to early morning Christmas Mass.',
    fakes: [
      'In Lima, Peru, families sail miniature paper kayaks down rain gutters at midnight to race for good fortune.',
      'In eastern Switzerland, townsfolk wear cardboard antlers to the bakery on December 24th to earn a free pretzel.',
      'In rural Ireland, guests place a single silver spoon inside the teapot to keep the winter hearth burning straight.',
    ],
  },
  {
    real: 'In Japan, eating a bucket of Kentucky Fried Chicken on Christmas Eve became a huge tradition after a smash-hit 1974 marketing campaign.',
    fakes: [
      'In South Korea, friends traditionally gift each other a pair of bright yellow gardening gloves on Christmas morning for spring luck.',
      'In New Zealand, families ring bicycle bells at noon on December 25th to celebrate the start of summer beach season.',
      'In Bavaria, bakers hide a tiny cinnamon pretzel inside every snowman built in the town square.',
    ],
  },
];

export const HOLIDAY_TRIVIA: Array<{
  question: string;
  type: 'mc' | 'numeric';
  options?: string[];
  correctIndex?: number;
  correctNumber?: number;
  unit?: string;
}> = [
  {
    question: 'In "The Twelve Days of Christmas", how many total gifts are given if you count every verse cumulatively?',
    type: 'numeric',
    correctNumber: 364,
    unit: 'gifts',
  },
  {
    question: 'Which country started the tradition of putting up a decorated Christmas tree in the 16th century?',
    type: 'mc',
    options: ['Germany', 'Norway', 'France', 'Austria'],
    correctIndex: 0,
  },
  {
    question: 'What year was the classic movie "Home Alone" released in theaters?',
    type: 'numeric',
    correctNumber: 1990,
    unit: 'year',
  },
  {
    question: 'How many reindeer pull Santa’s sleigh in the original 1823 poem "A Visit from St. Nicholas" (before Rudolph)?',
    type: 'mc',
    options: ['6', '8', '9', '10'],
    correctIndex: 1,
  },
  {
    question: 'Approximately how many real Christmas trees are sold in the US each year (in millions)?',
    type: 'numeric',
    correctNumber: 25,
    unit: 'million',
  },
  {
    question: 'What beverage company helped popularize the modern red-and-white Santa suit in 1931 ads?',
    type: 'mc',
    options: ['Pepsi', 'Coca-Cola', 'Dr Pepper', 'Nestlé'],
    correctIndex: 1,
  },
  {
    question: 'In "Elf", how many main food groups does Buddy say elves stick to?',
    type: 'mc',
    options: ['Three', 'Four', 'Five', 'Six'],
    correctIndex: 1,
  },
  {
    question: 'How tall (in feet) was the tallest Christmas tree ever displayed at Rockefeller Center (1999)?',
    type: 'numeric',
    correctNumber: 100,
    unit: 'feet',
  },
];

export const AVATARS = [
  '🎅', '🐘', '🧝', '⛄', '🐻‍❄️', '🦌', '🍪', '🐧', '👹', '🦊',
];

export const PLAYER_COLORS = [
  '#ef4444', '#10b981', '#f59e0b', '#3b82f6', '#a855f7', '#ec4899',
  '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#06b6d4', '#e11d48',
];

export const GIFT_WRAPS: Array<{ wrap: string; ribbon: string }> = [
  { wrap: '#b91c1c', ribbon: '#fbbf24' },
  { wrap: '#047857', ribbon: '#f87171' },
  { wrap: '#1d4ed8', ribbon: '#fde047' },
  { wrap: '#7c3aed', ribbon: '#f472b6' },
  { wrap: '#d97706', ribbon: '#fef3c7' },
  { wrap: '#0f766e', ribbon: '#fcd34d' },
  { wrap: '#be123c', ribbon: '#e2e8f0' },
  { wrap: '#4338ca', ribbon: '#34d399' },
];

export const BOT_NAMES = [
  'Jingle Jo', 'Tinsel Tim', 'Cocoa Sam', 'Frosty Mae', 'Blitzen Bo', 'Holly Quinn', 'Dasher Lou', 'Mistletoe Max',
];

export const BOT_CLUES = [
  'Heavy & Rattles',
  'Squishy & Warm',
  'Boxy & Light',
  'Clinks Gently',
  'Oddly Cylinder',
  'Smells Minty',
  'Suspiciously Flat',
  'Giant & Hollow',
];

export const BOT_SECRETS = [
  'Deluxe Espresso Frother',
  'Heated Sherpa Throw Blanket',
  'Retro Mini Arcade Console',
  'Artisanal Hot Sauce Flight',
  'Insulated Cocktail Shaker Set',
  'Giant Tub of Peppermint Bark',
  'Board Game: Codenames',
  'Inflatable T-Rex Costume',
];
