import type {
  BonusCardId,
  ChaosEventId,
  MiniGameCategory,
  MiniGameId,
  TriviaQuestionItem,
} from './types';

export interface MiniGameMeta {
  id: MiniGameId;
  name: string;
  category: MiniGameCategory;
  emoji: string;
  iconSrc?: string;
  tagline: string;
  durationSec: number;
  instructions: string;
  hidden?: boolean;
}

export const MINI_GAMES: Record<MiniGameId, MiniGameMeta> = {
  // 10 Arcade, Physics & Reflex Mini-Games (1v1, scales to 3-4)
  'santa-toss': {
    id: 'santa-toss',
    name: 'Present Toss',
    category: 'arcade',
    emoji: '🎁',
    iconSrc: '/art/icon-present-toss.jpg',
    tagline: 'Pull back the North Pole slingshot & arc presents down glowing green chimneys — hit 5+ for a 3x Santa Streak!',
    durationSec: 30,
    instructions:
      'Pull back the slingshot beside Santa’s sleigh & aim the white dotted line at the glowing green chimney! Judge your pull power (+1 pt; 2–4 streak = +2 pts; 5+ Santa-red streak = +3 pts)!',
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
    iconSrc: '/art/icon-snowball-sniper.jpg',
    tagline: 'Pelt the Green Monsters (+5) in the 4-story apartments & spare Elves and Reindeer (-2)!',
    durationSec: 30,
    instructions:
      'Tap Green Monsters in the apartment windows to throw snowballs (+5 pts)! Avoid Elves & Reindeer (-2 pts). Final 5s: ALL windows fill with monsters & respawn after 1s!',
  },
  'elf-assembly': {
    id: 'elf-assembly',
    name: 'Elf Assembly Line',
    category: 'arcade',
    emoji: '🏭',
    iconSrc: '/art/icon-elf-assembly.jpg',
    tagline: 'Drag presents into matching color bins & flick black duds off the belt as speed ramps into mayhem!',
    durationSec: 30,
    instructions:
      'Drag Green, Red, Blue & Yellow presents to their matching bins (+1 pt; wrong bin = 0). Flick BLACK packages off the side of the conveyor (-1 pt if they hit a bin)!',
  },
  'unwrap-layers': {
    id: 'unwrap-layers',
    name: 'Unwrap the Layers',
    category: 'arcade',
    emoji: '🎀',
    tagline: 'Rip through 15 layers of tape, ribbon, ice, and chains!',
    durationSec: 30,
    instructions: 'Match each layer gesture: Swipe to cut ribbon/tape, rapid-tap to smash ice, pinch/dual-tap to untie bows!',
    hidden: true,
  },
  'naughty-memory': {
    id: 'naughty-memory',
    name: 'Naughty List Memory',
    category: 'arcade',
    emoji: '🍬',
    iconSrc: '/art/icon-naughty-memory.jpg',
    tagline: 'Memorize 16 open holiday boxes in 10s, then label the 2 chosen items on the closed lids!',
    durationSec: 34,
    instructions:
      'Boxes open for 10s revealing Candy Canes, Coal & Nutcrackers! After lids close, 2 target symbols appear — drag or tap to label every matching box in 20s! Highest % wins (2-dice roll breaks ties)!',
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
    name: 'The Shake Off',
    category: 'arcade',
    emoji: '🔔',
    iconSrc: '/art/icon-shake-off.jpg',
    tagline: '15-second side-to-side Christmas bell-shaking frenzy — 1v1 or Full-Room Brawl!',
    durationSec: 15,
    instructions:
      'Shake your phone side-to-side to ring the Christmas bell (+1 pt per shake, or tap the backup bell button at the bottom)! Most rings in 15s wins!',
  },
  'stop-clock': {
    id: 'stop-clock',
    name: 'Stop the Clock',
    category: 'arcade',
    emoji: '⏱️',
    tagline: 'Timer vanishes at 3.00s — stop closest to 10.00s without going over!',
    durationSec: 16,
    instructions: 'Watch the clock until it turns invisible at 3.00s. Tap STOP as close to 10.00s as possible without busting!',
    hidden: true,
  },
  rps: {
    id: 'rps',
    name: 'Elf, Reindeer, Candy Cane',
    category: 'arcade',
    emoji: '🦌',
    iconSrc: '/art/icon-rps.jpg',
    tagline: 'Elf rides Reindeer, Reindeer eats Candy Cane, Candy Cane sugar-crashes Elf — Best of 3!',
    durationSec: 35,
    instructions:
      'Elf rides Reindeer · Reindeer eats Candy Cane · Candy Cane puts Elf into a sugar crash! First to 2 round wins takes the duel!',
  },

  // 5 Social, Creative & Crowd-Voted Mini-Games (1v1, scales to 3-4)
  'drawing-challenge': {
    id: 'drawing-challenge',
    name: 'Christmas Draw It',
    category: 'social',
    emoji: '🎨',
    iconSrc: '/art/icon-drawing-challenge.jpg',
    tagline: 'Sketch a detailed holiday scene in 60s on the candy-cane whiteboard — anonymous vote crowns the winner!',
    durationSec: 60,
    instructions:
      'Use the 6 holiday colors & trash eraser to sketch the secret Christmas action scene in 60 seconds! Then everyone picks their favorite drawing (besides theirs) to crown the winner!',
  },
  'naughty-pitch': {
    id: 'naughty-pitch',
    name: 'Naughty or Nice Pitch',
    category: 'social',
    emoji: '🎤',
    tagline: '20 seconds IRL to sell a terrible fake gift like it’s pure gold!',
    durationSec: 25,
    instructions: 'Pitch your awful fake gift aloud to the room! Make them laugh and vote for your pitch.',
    hidden: true,
  },
  'carol-mashup': {
    id: 'carol-mashup',
    name: 'Christmas Carol Mashup',
    category: 'social',
    emoji: '🎶',
    iconSrc: '/art/icon-carol-mashup.jpg',
    tagline: 'Rewrite a classic Christmas carol with your funniest custom lyric — anonymous vote crowns the hit!',
    durationSec: 45,
    instructions:
      'Finish the classic Christmas carol on the lyric board with your funniest custom line! Everyone votes anonymously on the best lyric!',
  },
  'grinch-bluff': {
    id: 'grinch-bluff',
    name: "The Grinch's Bluff",
    category: 'social',
    emoji: '😈',
    tagline: 'One real obscure holiday tradition, one fake — read with a straight face!',
    durationSec: 35,
    instructions: 'Read your assigned holiday tradition aloud like it is 100% real. The room votes on who tells the truth!',
    hidden: true,
  },
  'holiday-trivia': {
    id: 'holiday-trivia',
    name: 'Christmas Trivia',
    category: 'social',
    emoji: '🎄',
    iconSrc: '/art/icon-christmas-trivia.jpg',
    tagline: '5 rounds of Christmas multiple-choice trivia — earn +1 pt per right answer (2-dice tiebreaker)!',
    durationSec: 80,
    instructions:
      'Answer 5 multiple-choice Christmas trivia questions! Each right answer earns +1 point — most points after 5 rounds wins (2-dice roll breaks ties)!',
  },

  // 4 Group Brawls (3-4 Players)
  'sleigh-slalom': {
    id: 'sleigh-slalom',
    name: 'Snowman Sled Run',
    category: 'brawl',
    emoji: '⛄',
    iconSrc: '/art/icon-sleigh-slalom.jpg',
    tagline: 'Turn your phone sideways & tilt to steer the Snowman downhill for 30s — dodge trees & rocks and grab gold bells!',
    durationSec: 30,
    instructions:
      'Hold your phone horizontally (landscape) and tilt left & right to steer downhill! Earn points for distance + floating gold bells. Hitting trees or rocks slows you by 70% for 1s!',
  },
  'phone-simon': {
    id: 'phone-simon',
    name: 'Phone Simon Says',
    category: 'brawl',
    emoji: '📣',
    tagline: 'Watch the Host TV! Obey Simon, ignore fakes — 2 seconds per prompt!',
    durationSec: 30,
    instructions: 'Follow commands ONLY when "SIMON SAYS"! Ignore fakes and "Don’t Tap" traps. Last standing wins!',
    hidden: true,
  },
  'majority-rules': {
    id: 'majority-rules',
    name: 'The Funniest Elf',
    category: 'brawl',
    emoji: '🧝',
    iconSrc: '/art/icon-funniest-elf.jpg',
    tagline: 'Answer 5 mischievous holiday prompts (30s each) — earn +100 pts for every anonymous vote!',
    durationSec: 150,
    instructions:
      'Answer 5 funny Christmas questions (30s per answer)! Then Santa reads each question aloud and everyone gets 20s to vote anonymously (+100 pts/vote)!',
  },
  'pass-defuse': {
    id: 'pass-defuse',
    name: 'Reindeer Derby',
    category: 'brawl',
    emoji: '🦌',
    iconSrc: '/art/icon-reindeer-race.jpg',
    tagline: 'Hold your phone sideways & match the glowing symbols to sprint your reindeer across the finish line first!',
    durationSec: 65,
    instructions:
      'Turn your phone sideways! Watch the glowing symbol on the top wooden signboard and tap the matching button on the bottom-right (Arrows + X, Circle, Triangle) to surge ahead of the pack and cross the finish line first!',
  },
};

export const ENABLED_MINI_GAME_IDS: MiniGameId[] = (Object.keys(MINI_GAMES) as MiniGameId[]).filter(
  (id) => !MINI_GAMES[id].hidden
);

export const HEAD_TO_HEAD_IDS: MiniGameId[] = ENABLED_MINI_GAME_IDS.filter(
  (id) => MINI_GAMES[id].category !== 'brawl'
);

export const BRAWL_GAME_IDS: MiniGameId[] = (
  [
    ...ENABLED_MINI_GAME_IDS.filter((id) => MINI_GAMES[id].category === 'brawl'),
    'shake-off',
    'snowball-sniper',
    'santa-toss',
    'quick-draw',
    'naughty-memory',
    'present-stacker',
    'elf-assembly',
    'drawing-challenge',
    'carol-mashup',
    'holiday-trivia',
  ] as MiniGameId[]
).filter((id, idx, arr) => !MINI_GAMES[id].hidden && arr.indexOf(id) === idx);

// 3-Tier Large-Group Scaling Classification (All 14 Active Mini-Games)
export const BOUNTY_ALL_PLAY_IDS: MiniGameId[] = [
  'shake-off',
  'quick-draw',
  'snowball-sniper',
  'holiday-trivia',
  'naughty-memory',
  'santa-toss',
];

export const PARALLEL_POD_ARCADE_IDS: MiniGameId[] = [
  'present-stacker',
  'elf-assembly',
  'sleigh-slalom',
  'pass-defuse',
];

export const PARALLEL_DUEL_IDS: MiniGameId[] = ['rps'];

export const SPOTLIGHT_VOTE_IDS: MiniGameId[] = [
  'drawing-challenge',
  'carol-mashup',
  'majority-rules',
];

export interface BonusCardMeta {
  id: BonusCardId;
  name: string;
  emoji: string;
  timing: 'announcement' | 'outside';
  participantOnly?: boolean;
  nonParticipantOnly?: boolean;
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
  'join-game': {
    id: 'join-game',
    name: 'Join Game',
    emoji: '🎟️',
    timing: 'announcement',
    nonParticipantOnly: true,
    shortDesc: 'Jump into an upcoming mini-game yourself before it starts (as long as the player limit hasn’t been hit)!',
    accent: 'from-rose-500 to-red-800',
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

export const ACTIVE_CHAOS_IDS: ChaosEventId[] = [
  'conveyor-belt',
  'cross-fire',
  'hot-potato',
  'padlock',
];

export const CHAOS_META: Record<ChaosEventId, { name: string; emoji: string; blurb: string }> = {
  'conveyor-belt': {
    name: 'Sleigh-Chain Scramble',
    emoji: '🛷',
    blurb: 'Follow your phone to hand your gift directly to your assigned partner — Padlocked gifts stay put!',
  },
  'cross-fire': {
    name: 'Mystery Cross-Fire',
    emoji: '⚔️',
    blurb: 'Swap gifts directly with your mystery paired partner shown on your phone!',
  },
  'demographic-pivot': {
    name: 'Unique Gift Swap',
    emoji: '🪩',
    blurb: 'Retired chaos event.',
  },
  'hot-potato': {
    name: 'Hot Potato Chain Blast',
    emoji: '💣',
    blurb: 'Pass the ticking bomb fast! Hold it 2.5s and it auto-jumps — at 6+ players, the blast hits the holder and last 2 passers!',
  },
  padlock: {
    name: 'The Padlock',
    emoji: '🔒',
    blurb: 'Lock any gift for 1–2 rounds — immune to steals, swaps, and scrambles!',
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
  'Kids Building a Snowman',
  'Santa Stuck in a Chimney',
  'Gingerbread Men Building a Gingerbread House',
  'Elves Loading Presents Onto Santa’s Sleigh',
  'Reindeer Playing Poker Around a Table',
  'Dog Tangled Up in Christmas Tree Lights',
  'Snowman Melting Next to a Roaring Fireplace',
  'Penguins Having an Epic Snowball Fight',
  'Santa Surfing Down a Snowy Rooftop',
  'Polar Bear Drinking Hot Cocoa in a Hot Tub',
  'Cat Knocking Ornaments Off a Christmas Tree',
  'Elf Riding a Runaway Toy Train',
  'The Grinch Tiptoeing Away With a Christmas Tree',
  'Family Wearing Matching Ugly Christmas Sweaters',
  'Reindeer Tangled in Rooftop TV Antennas',
  'Santa Eating Cookies While Milk Spills Everywhere',
  'Two Snowmen Having a Sword Fight With Candy Canes',
  'Gingerbread Man Running Away From a Hungry Dog',
  'Elf Using a Giant Candy Cane as a Fishing Pole',
  'Santa Trying to Squeeze Into Skinny Jeans',
  'Kids Sledding Down a Huge Icy Hill',
  'Carolers Singing Outside in a Blizzard',
  'Rudolph Guiding the Sleigh Through Thick Fog',
  'Nutcracker Soldier Guarding a Pile of Presents',
  'Polar Bears Ice Skating Together on a Frozen Pond',
  'Santa Checking a Super Long Naughty List',
  'Elves Having a Pillow Fight in the Toy Workshop',
  'Dad Struggling to Untangle a Giant Ball of Holiday Lights',
  'Snowman Taking a Selfie With a Reindeer',
  'Santa Parachuting Out of His Sleigh With a Gift Bag',
  'Mrs. Claus Baking a Towering Plate of Christmas Cookies',
  'Penguin Sliding Belly-First Into a Pile of Gifts',
  'Elf Painting Stripes Onto a Giant Candy Cane',
  'Yeti Decorating a Tiny Pine Tree on a Mountain',
  'Santa Sleeping in an Armchair Surrounded by Puppies',
  'Kids Shaking Giant Wrapped Presents Under the Tree',
  'Reindeer Eating Carrots Straight Out of a Snowman’s Face',
  'Elf Driving a Forklift Stacked Too High With Toys',
  'Santa’s Sleigh Pulled by Tiny Dachshund Dogs',
  'Gingerbread Family Ice Skating on Frosted Icing',
  'Grandma Getting Chased by a Friendly Reindeer',
  'Snowman Roasting Marshmallows Over a Campfire',
  'Santa Lifting Candy-Cane Barbell Weights',
  'Three Elves Standing on Each Other’s Shoulders in a Coat',
  'Squirrel Hiding Acorns Inside Hanging Fireplace Stockings',
  'Santa Riding a Snowmobile Over a Ski Jump',
  'Octopus Wrapping Eight Christmas Presents at Once',
  'Dinosaur Wearing a Santa Hat Decorating a Tall Tree',
  'Elf Blowing Up a Giant Inflatable Lawn Snowman',
  'Santa Fishing Through a Hole in the North Pole Ice',
  'Reindeer Waiting in Line at a Hot Chocolate Stand',
  'Kids Catching Giant Snowflakes on Their Tongues',
  'Alien Spaceship Beaming Up a Lit Christmas Tree',
  'Snowman Waiting at a Bus Stop With an Umbrella',
  'Santa Doing a Belly Flop Into a Deep Snowdrift',
  'Elves Wrapping a Bicycle That Still Looks Like a Bicycle',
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
  '“Jingle bells, jingle bells, jingle all the ___”',
  '“Deck the halls with boughs of holly, ’tis the season to ___”',
  '“Rudolph the Red-Nosed Reindeer had a very shiny nose, and if you ever saw it ___”',
  '“Frosty the Snowman was a jolly happy soul, until ___”',
  '“You better watch out, you better not cry, Santa Claus is coming to ___”',
  '“Silent night, holy night, all is calm until ___”',
  '“Chestnuts roasting on an open fire, Jack Frost nipping at ___”',
  '“Rockin’ around the Christmas tree, until Grandma started ___”',
  '“I saw Mommy kissing Santa Claus underneath ___”',
  '“All I want for Christmas is ___”',
  '“Walking in a winter wonderland, when out of nowhere ___”',
  '“On the first day of Christmas, my true love gave to me: ___”',
  '“Santa Baby, just slip ___ under the tree for me”',
  '“Oh Christmas Tree, oh Christmas Tree, why are your branches ___”',
  '“Here comes Santa Claus, right down ___”',
  '“Last Christmas I gave you my heart, and the very next day ___”',
  '“It’s beginning to look a lot like ___”',
  '“Dashing through the snow, in a one-horse open sleigh, o’er the fields we go ___”',
  '“Grandma got run over by a reindeer, walking home from ___”',
  '“Have yourself a merry little Christmas, let your heart be ___”',
  '“He sees you when you’re sleeping, he knows when you’re ___”',
  '“Let it snow, let it snow, because outside ___”',
  '“Up on the housetop, reindeer pause, out jumps good old ___”',
  '“We wish you a Merry Christmas and a very ___”',
];

export const MAJORITY_RULES_PROMPTS = [
  'What did the mischievous elf leave in Santa’s cookie jar?',
  'Worst possible gift to bring to a White Elephant party?',
  'What is Santa actually doing on December 26th?',
  'The real reason Rudolph wasn’t allowed in the reindeer games?',
  'What is the North Pole Elf Union going on strike over this year?',
  'Worst holiday cookie flavor imaginable?',
  'What did the Grinch get written up for on his annual performance review?',
  'Most awkward thing to unwrap in front of your grandparents?',
  'What is secretly written on the very back page of Santa’s Naughty List?',
  'Why did Frosty the Snowman get kicked out of the grocery store?',
  'Worst thing to hear coming from your chimney at 2:00 AM on Christmas Eve?',
  'What did Mrs. Claus catch Santa searching on his phone?',
  'A terrible new Christmas movie title Hallmark rejected immediately?',
  'What do the reindeer gossip about when Santa steps off the sleigh?',
  'Worst substitute when you run out of wrapping paper at midnight?',
  'What is Buddy the Elf’s least popular fifth food group?',
  'Why was the gingerbread man running away so fast?',
  'Most suspicious excuse for regifting someone’s present right back to them?',
  'What happens if you microwave fruitcake from 1997?',
  'Worst holiday scented candle scent you could put in a guest bathroom?',
  'What did the family cat whisper to the Christmas tree right before knocking it down?',
  'A sign that the mall Santa might actually just be three elves in a coat?',
  'What did Uncle Bob accidentally put in the holiday eggnog?',
  'Worst thing an Elf on the Shelf could do while everyone is asleep?',
  'Why did Santa replace coal with something even worse this year — and what is it?',
  'The weirdest thing ever returned to customer service on December 26th?',
  'What is the abominable snowman’s New Year’s resolution?',
  'A terrible lyric to yell when you forget the words to Jingle Bells?',
  'What did Donner say right after landing on an icy solar panel?',
  'Best fake reaction when you unwrap your third pair of beige socks?',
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

// Strictly 100% 4-Option Multiple-Choice Christmas Trivia Bank (52 Questions!)
export const HOLIDAY_TRIVIA: TriviaQuestionItem[] = [
  {
    question: 'Including Rudolph, how many reindeer pull Santa’s sleigh?',
    options: ['6', '8', '9', '12'],
    correctIndex: 2,
  },
  {
    question: 'Before Rudolph joined, how many reindeer were named in the 1823 poem "A Visit from St. Nicholas"?',
    options: ['6', '8', '9', '10'],
    correctIndex: 1,
  },
  {
    question: 'Which country started the tradition of putting up a decorated Christmas tree in the 16th century?',
    options: ['Germany', 'Norway', 'France', 'Austria'],
    correctIndex: 0,
  },
  {
    question: 'In the movie "Elf", how many main food groups does Buddy say elves stick to?',
    options: ['Three', 'Four', 'Five', 'Six'],
    correctIndex: 1,
  },
  {
    question: 'In "Home Alone", where is the McCallister family flying for Christmas when they accidentally leave Kevin behind?',
    options: ['London', 'Miami', 'Paris', 'Rome'],
    correctIndex: 2,
  },
  {
    question: 'What year was the original "Home Alone" movie released in theaters?',
    options: ['1988', '1990', '1992', '1994'],
    correctIndex: 1,
  },
  {
    question: 'In "The Twelve Days of Christmas", how many total gifts are given if you count every verse cumulatively?',
    options: ['78', '144', '252', '364'],
    correctIndex: 3,
  },
  {
    question: 'What beverage company helped popularize Santa’s modern red-and-white suit in 1931 advertisements?',
    options: ['Pepsi', 'Coca-Cola', 'Dr Pepper', 'Schweppes'],
    correctIndex: 1,
  },
  {
    question: 'What is the name of the Grinch’s loyal dog in "How the Grinch Stole Christmas"?',
    options: ['Max', 'Buddy', 'Buster', 'Jack'],
    correctIndex: 0,
  },
  {
    question: 'In "A Christmas Story", what gift does Ralphie desperately want for Christmas?',
    options: ['A Schwinn Bicycle', 'A Red Ryder BB Gun', 'An Electric Train Set', 'Roller Skates'],
    correctIndex: 1,
  },
  {
    question: 'Which Christmas song was originally written in 1857 for Thanksgiving before becoming a holiday classic?',
    options: ['Deck the Halls', 'Jingle Bells', 'Sleigh Ride', 'Silver Bells'],
    correctIndex: 1,
  },
  {
    question: 'In "The Polar Express", what is the "First Gift of Christmas" that the boy chooses from Santa?',
    options: ['A Golden Ticket', 'A Silver Sleigh Bell', 'A Pocket Watch', 'A Toy Train'],
    correctIndex: 1,
  },
  {
    question: 'What are the names of the two burglars ("The Wet Bandits") in "Home Alone"?',
    options: ['Harry & Marv', 'Frank & Eddie', 'Leo & Gus', 'Vince & Sal'],
    correctIndex: 0,
  },
  {
    question: 'Which reindeer’s name comes from the German word for "thunder"?',
    options: ['Blitzen', 'Dasher', 'Donner', 'Comet'],
    correctIndex: 2,
  },
  {
    question: 'Which reindeer’s name comes from the German word for "lightning"?',
    options: ['Vixen', 'Prancer', 'Dancer', 'Blitzen'],
    correctIndex: 3,
  },
  {
    question: 'What color are the berries on a traditional European mistletoe plant?',
    options: ['Bright Red', 'Snow White', 'Deep Blue', 'Golden Yellow'],
    correctIndex: 1,
  },
  {
    question: 'In "National Lampoon’s Christmas Vacation", what does Clark Griswold get instead of his Christmas bonus check?',
    options: ['A Fruitcake Basket', 'A Jelly of the Month Club', 'A Bowling Ball', 'A Turkey Coupon'],
    correctIndex: 1,
  },
  {
    question: 'In "It’s a Wonderful Life", what happens every time a bell rings?',
    options: ['Snow starts falling', 'Santa delivers a toy', 'An angel gets his wings', 'A wish comes true'],
    correctIndex: 2,
  },
  {
    question: 'What did Frosty the Snowman have for a nose in the classic Christmas song?',
    options: ['A Carrot', 'A Button', 'A Lump of Coal', 'A Cherry'],
    correctIndex: 1,
  },
  {
    question: 'Which country is the poinsettia plant originally native to?',
    options: ['Mexico', 'Spain', 'Italy', 'Brazil'],
    correctIndex: 0,
  },
  {
    question: 'In "A Charlie Brown Christmas", what color ornament makes Charlie Brown’s tiny tree droop over?',
    options: ['Gold', 'Blue', 'Red', 'Silver'],
    correctIndex: 2,
  },
  {
    question: 'What gift is given on the FIFTH day of Christmas in "The Twelve Days of Christmas"?',
    options: ['Five Calling Birds', 'Five Golden Rings', 'Five Geese a-Laying', 'Five Piping Pipers'],
    correctIndex: 1,
  },
  {
    question: 'In "The Nightmare Before Christmas", what does Jack Skellington call Santa Claus?',
    options: ['Father Frost', 'Sandy Claws', 'Mr. Winter', 'Jolly Nick'],
    correctIndex: 1,
  },
  {
    question: 'What fast-food meal became a wildly popular Christmas Eve dinner tradition in Japan starting in 1974?',
    options: ['McDonald’s Burgers', 'Domino’s Pizza', 'Kentucky Fried Chicken', 'Taco Bell'],
    correctIndex: 2,
  },
  {
    question: 'Which famous fairy tale inspired the tradition of making decorated gingerbread houses?',
    options: ['Cinderella', 'Hansel and Gretel', 'Snow White', 'Rapunzel'],
    correctIndex: 1,
  },
  {
    question: 'In "The Santa Clause" (1994), who plays Scott Calvin, the dad who accidentally becomes Santa?',
    options: ['Chevy Chase', 'Tim Allen', 'Tom Hanks', 'Robin Williams'],
    correctIndex: 1,
  },
  {
    question: 'What are the first words Frosty says when the magic silk hat brings him to life?',
    options: ['Merry Christmas!', 'Happy Birthday!', 'Let’s go sledding!', 'Brrr, it’s cold!'],
    correctIndex: 1,
  },
  {
    question: 'What is the best-selling physical Christmas single of all time worldwide?',
    options: ['Last Christmas', 'White Christmas', 'Jingle Bell Rock', 'Feliz Navidad'],
    correctIndex: 1,
  },
  {
    question: 'In "Elf", what is the very first rule in "The Code of the Elves"?',
    options: ['Never eat yellow snow', 'Treat every day like Christmas', 'Always wrap with ribbon', 'Sing loud for all to hear'],
    correctIndex: 1,
  },
  {
    question: 'Which ocean is Christmas Island located in?',
    options: ['Atlantic Ocean', 'Indian Ocean', 'Arctic Ocean', 'Mediterranean Sea'],
    correctIndex: 1,
  },
  {
    question: 'What holiday day is celebrated on December 26th in Canada, the UK, Australia, and New Zealand?',
    options: ['Wrapping Day', 'Boxing Day', 'Sleigh Day', 'St. Nick’s Day'],
    correctIndex: 1,
  },
  {
    question: 'In the 1964 stop-motion special "Rudolph the Red-Nosed Reindeer", what career does Hermey the Elf want instead of toy-making?',
    options: ['Baker', 'Dentist', 'Musician', 'Pilot'],
    correctIndex: 1,
  },
  {
    question: 'Who composed the famous holiday ballet "The Nutcracker" in 1892?',
    options: ['Mozart', 'Tchaikovsky', 'Beethoven', 'Bach'],
    correctIndex: 1,
  },
  {
    question: 'Which U.S. military organization has tracked Santa’s Christmas Eve flight every year since a 1955 phone misprint?',
    options: ['NASA', 'NORAD', 'Coast Guard', 'Space Force'],
    correctIndex: 1,
  },
  {
    question: 'In "How the Grinch Stole Christmas", how many sizes does the Grinch’s heart grow on Christmas morning?',
    options: ['Two sizes', 'Three sizes', 'Five sizes', 'Ten sizes'],
    correctIndex: 1,
  },
  {
    question: 'What traditional spice gives classic eggnog its signature warm garnish on top?',
    options: ['Paprika', 'Nutmeg', 'Cardamom', 'Ginger'],
    correctIndex: 1,
  },
  {
    question: 'Which Christmas song holds the Guinness World Record for most-streamed holiday song on Spotify in a single day?',
    options: ['Rockin’ Around the Christmas Tree', 'All I Want for Christmas Is You', 'Last Christmas', 'Holly Jolly Christmas'],
    correctIndex: 1,
  },
  {
    question: 'In "A Christmas Carol" by Charles Dickens, who was Ebenezer Scrooge’s deceased business partner?',
    options: ['Bob Cratchit', 'Jacob Marley', 'Fezziwig', 'Fred'],
    correctIndex: 1,
  },
  {
    question: 'Which was the first song ever broadcast from outer space by Gemini 6 astronauts in December 1965?',
    options: ['Silent Night', 'Jingle Bells', 'O Holy Night', 'Joy to the World'],
    correctIndex: 1,
  },
  {
    question: 'How tall was the tallest Rockefeller Center Christmas tree ever erected (in 1999)?',
    options: ['75 feet', '88 feet', '100 feet', '125 feet'],
    correctIndex: 2,
  },
  {
    question: 'In "Elf", which New York City department store does Buddy get a job decorating?',
    options: ['Macy’s', 'Gimbels', 'Bloomingdale’s', 'Saks'],
    correctIndex: 1,
  },
  {
    question: 'What fruit is traditionally placed inside the toe of a Christmas stocking for good luck?',
    options: ['A Lemon', 'A Mandarin Orange', 'A Plum', 'A Pear'],
    correctIndex: 1,
  },
  {
    question: 'In the song "Winter Wonderland", what do the singers pretend the snowman is so he can marry them?',
    options: ['Mayor Smith', 'Parson Brown', 'Captain Jack', 'Uncle Joe'],
    correctIndex: 1,
  },
  {
    question: 'Which U.S. state was the first to officially recognize Christmas as a legal holiday in 1836?',
    options: ['Massachusetts', 'New York', 'Alabama', 'Virginia'],
    correctIndex: 2,
  },
  {
    question: 'In "Home Alone 2: Lost in New York", which famous hotel does Kevin check into using his dad’s credit card?',
    options: ['The Waldorf Astoria', 'The Plaza Hotel', 'The St. Regis', 'The Ritz'],
    correctIndex: 1,
  },
  {
    question: 'What kind of tree is the "Partridge" sitting in during "The Twelve Days of Christmas"?',
    options: ['An Apple Tree', 'A Pine Tree', 'A Pear Tree', 'A Cherry Tree'],
    correctIndex: 2,
  },
  {
    question: 'In "A Christmas Story", what major award does Ralphie’s dad win and proudly display in the front window?',
    options: ['A Bowling Trophy', 'A Leg Lamp', 'A Stuffed Moose', 'A Neon Clock'],
    correctIndex: 1,
  },
  {
    question: 'What is the name of the town where the Whos live in "How the Grinch Stole Christmas"?',
    options: ['Snowville', 'Whoville', 'Tinseltown', 'Hollyville'],
    correctIndex: 1,
  },
  {
    question: 'Which singing trio recorded "The Chipmunk Song (Christmas Don’t Be Late)" in 1958?',
    options: ['Huey, Dewey & Louie', 'Alvin, Simon & Theodore', 'Chip, Dale & Gadget', 'Snap, Crackle & Pop'],
    correctIndex: 1,
  },
  {
    question: 'In "Silent Night", what country was the carol originally written and performed in on Christmas Eve 1818?',
    options: ['Switzerland', 'Austria', 'England', 'Sweden'],
    correctIndex: 1,
  },
  {
    question: 'What sweet holiday treat was originally shaped like a shepherd’s staff in Europe?',
    options: ['Gingerbread Man', 'Sugar Cookie', 'Candy Cane', 'Yule Log'],
    correctIndex: 2,
  },
  {
    question: 'In "Elf", what condiment does Buddy famously pour all over his breakfast spaghetti?',
    options: ['Ketchup', 'Maple Syrup', 'Ranch Dressing', 'Hot Fudge'],
    correctIndex: 1,
  },
];

export const AVATARS = [
  '🎅', '🤶', '🧝', '🧊', '👹', '🦌', '⛄', '🐘', '🐻‍❄️', '🍪', '🐧', '💂',
];

export const PLAYER_COLORS = [
  '#ef4444', '#10b981', '#f59e0b', '#3b82f6', '#a855f7',
  '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16',
  '#06b6d4', '#e11d48', '#22c55e', '#eab308', '#8b5cf6',
  '#f43f5e', '#0ea5e9', '#d97706', '#059669', '#c026d3',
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
  { wrap: '#15803d', ribbon: '#fde047' },
  { wrap: '#9f1239', ribbon: '#fda4af' },
  { wrap: '#0369a1', ribbon: '#bae6fd' },
  { wrap: '#6d28d9', ribbon: '#ddd6fe' },
  { wrap: '#b45309', ribbon: '#fed7aa' },
  { wrap: '#115e59', ribbon: '#99f6e4' },
  { wrap: '#991b1b', ribbon: '#86efac' },
  { wrap: '#1e40af', ribbon: '#f9a8d4' },
  { wrap: '#3f6212', ribbon: '#fef08a' },
  { wrap: '#86198f', ribbon: '#fde68a' },
  { wrap: '#0c4a6e', ribbon: '#fca5a5' },
  { wrap: '#7f1d1d', ribbon: '#e0f2fe' },
];

export const BOT_NAMES = [
  'Jingle Jo', 'Tinsel Tim', 'Cocoa Sam', 'Frosty Mae', 'Blitzen Bo',
  'Holly Quinn', 'Dasher Lou', 'Mistletoe Max', 'Peppermint Pat', 'Nutmeg Nia',
  'Garland Gus', 'Snowdrop Sue', 'Rudolph Ray', 'Sleighbell Sky', 'Chestnut Cal',
  'Icicle Ivy', 'Kringle Kai', 'Eggnog Eli', 'Sparkle Zoe', 'Pinecone Pip',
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
  'Cold to Touch',
  'Super Sparkly',
  'Tiny & Dense',
  'Crinkles Loudly',
  'Smells Like Cedar',
  'Shaped Like a Boot',
  'Wobbles Inside',
  'Velvet Ribbon',
  'Double-Taped Box',
  'Buzzes Softly',
  'Oversized Bow',
  'Mysterious Tube',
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
  'Portable Waffle Maker',
  'Luxury Scented Candle Trio',
  'Bluetooth Shower Speaker',
  'Gourmet S’mores Tabletop Kit',
  'Fuzzy Heated Slippers',
  'Mini Tabletop Popcorn Popper',
  '500-Piece Holiday Puzzle',
  'Stainless Travel Mug Duo',
  'Electric Wine Opener Set',
  'Cozy Plaid Cashmere Scarf',
  'Desktop Zen Sand Garden',
  'Giant 3-Pound Gummy Bear',
];
