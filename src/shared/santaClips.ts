/**
 * Unified Santa Claus Voice Announcer Clip Manifest (`public/audio/santa/<id>.mp3`).
 *
 * Single source of truth consumed by:
 * - Client playback & fallback (`src/client/lib/santa.ts`)
 * - Server clip selection (`src/worker/GameRoom.ts`)
 * - Gemini 3.8 Flash TTS batch generator (`scripts/generate_santa_clips.py`)
 * - 3-Persona Voice Design audition script (`scripts/audition_santa_gemini.py`)
 *
 * Total active clips: 137 (30 player numbers `p1..p30` + 107 event, rule & trivia clips).
 * - "Ho, ho, ho!" is reserved for 4 earned signature moments (`game-start-hohoho`,
 *   `lobby-welcome` warm chuckle, `round-finale`, `big-reveal`).
 * - All 14 active `rules-*` clips are tightened to 5-7s to pair with the TV Animated Briefing.
 */

export const SANTA_CLIP_BASE_URL = '/audio/santa';

export type SantaClipMood = 'jolly' | 'dramatic' | 'urgent' | 'celebrate' | 'stitch';

export interface SantaClipSpec {
  /** Clean display transcript (no inline vocal tags). */
  text: string;
  /** Optional Gemini 3.8 Flash TTS verbatim transcript with inline vocal tags (<laugh>, <short pause>). */
  ttsText?: string;
  /** Delivery mood mapped to Gemini speech_metadata.style and client entrance shimmer. */
  mood: SantaClipMood;
}

export function playerClipId(playerNumber: number): string {
  const clamped = Math.max(1, Math.min(30, Math.round(playerNumber || 1)));
  return `p${clamped}`;
}

// Keep this block strict JSON-compatible so scripts/generate_santa_clips.py parses it directly.
// __SANTA_CLIPS_DATA_START__
export const SANTA_EVENT_CLIP_MANIFEST: Record<string, SantaClipSpec> = {
  "lobby-welcome": {
    "text": "Well, ho-ho-hello there! Welcome to the White Elephant Party! Grab your phones, scan the screen, and pull up a seat by the fireplace!",
    "ttsText": "<laugh> Well, ho-ho-hello there! Welcome to the White Elephant Party! Grab your phones, scan the screen, and pull up a seat by the fireplace!",
    "mood": "jolly"
  },
  "player-joined": {
    "text": "just pulled up a chair to the holiday party!",
    "mood": "stitch"
  },
  "game-start-hohoho": {
    "text": "Ho, ho, ho! Merry Christmas, everybody! Grab your cocoa and let the White Elephant Gift Exchange begin!",
    "ttsText": "<laugh> Ho, ho, ho! Merry Christmas, everybody! <short pause> Grab your cocoa and let the White Elephant Gift Exchange begin!",
    "mood": "celebrate"
  },
  "round-shuffle": {
    "text": "New round of The Shuffle! Hold onto your stockings, because gifts are about to fly across the lodge!",
    "mood": "jolly"
  },
  "round-middle": {
    "text": "Mini-games are unlocked! Win a showdown to steal a gift and earn a Secret Gift Peek!",
    "mood": "dramatic"
  },
  "round-finale": {
    "text": "Ho, ho, ho! Sudden Death Finale! Final steals, final chaos — make every single move count!",
    "ttsText": "<laugh> Ho, ho, ho! Sudden Death Finale! <short pause> Final steals, final chaos — make every single move count!",
    "mood": "dramatic"
  },
  "game-paused": {
    "text": "paused the game! Hold the sleigh, everybody!",
    "mood": "stitch"
  },
  "game-resumed": {
    "text": "resumed the party! Onward, reindeer, let's keep rolling!",
    "mood": "stitch"
  },
  "big-reveal": {
    "text": "Ho, ho, ho! The final bell has rung! Grab the wrapped present in your lap! Three! Two! One! Unwrap your gifts!",
    "ttsText": "<laugh> Ho, ho, ho! The final bell has rung! Grab the wrapped present in your lap! <short pause> Three! <short pause> Two! <short pause> One! Unwrap your gifts!",
    "mood": "celebrate"
  },
  "arcade-welcome": {
    "text": "Welcome to the North Pole Mini-Game Arcade! Pick any game to warm up those holiday reflexes!",
    "mood": "jolly"
  },
  "mic-back": {
    "text": "Ho, ho! Santa is back on the microphone!",
    "ttsText": "<laugh> Ho, ho! Santa is back on the microphone!",
    "mood": "jolly"
  },

  "peek-bonus-intro": {
    "text": "Every player just got one free Secret Gift Peek! Win mini-games to earn more Peeks, and track every gift in My Peek List on your phone!",
    "mood": "celebrate"
  },
  "peek-earned": {
    "text": "Ho, ho! You also earned a Secret Gift Peek! Tap any wrapped present on your phone for a sly look!",
    "mood": "jolly"
  },
  "peek-list-tip": {
    "text": "Remember, open My Peek List on your phone anytime to see who is holding the gifts you've peeked!",
    "mood": "jolly"
  },
  "peek-all-seen": {
    "text": "By my jingle bells, you've peeked every gift in the lodge! Take a shiny Safe Shield for the next round!",
    "mood": "celebrate"
  },
  "announce-multipod": {
    "text": "All-hands North Pole Showdown! Main Event plays for the gift steal, and every Side Pod champion earns a Secret Gift Peek!",
    "mood": "dramatic"
  },
  "announce-bounty": {
    "text": "All-Play Bounty Showdown! Everybody grab your phones — beat the pack to claim the steal and a Secret Peek!",
    "mood": "dramatic"
  },
  "pods-results": {
    "text": "Showdown complete! Side Pod champions, check your phones to claim your Secret Gift Peeks!",
    "mood": "celebrate"
  },
  "chaos-gift-shuffle": {
    "text": "All aboard the Gift Shuffle! Check your phone for your exact present handoff and pass it right over!",
    "mood": "jolly"
  },
  "handoff-check": {
    "text": "Check your phones right now! Hand your present straight to the player shown on your screen!",
    "mood": "urgent"
  },
  "teams-locked": {
    "text": "Holiday Squads are locked in! Work together, stack points, and bring home the finest presents!",
    "mood": "celebrate"
  },

  "chaos-crossfire": {
    "text": "Mystery Cross-Fire! Check your phones right now to see who you're trading presents with!",
    "mood": "dramatic"
  },
  "chaos-hot-potato": {
    "text": "has the holiday bomb! Pass it fast before it blows!",
    "mood": "stitch"
  },
  "chaos-hot-potato-boom": {
    "text": "Kaboom! Check your phones right now for your mandatory blast gift swaps!",
    "mood": "urgent"
  },
  "chaos-padlock-pick-1": {
    "text": "has Padlock power! Pick any gift in the lodge to lock down for this round!",
    "mood": "stitch"
  },
  "chaos-padlock-pick-2": {
    "text": "has Padlock power! Pick any gift in the lodge to lock down for two rounds!",
    "mood": "stitch"
  },
  "chaos-padlock-done-1": {
    "text": "is padlocked tight for the rest of this round! Nobody can touch that gift!",
    "mood": "stitch"
  },
  "chaos-padlock-done-2": {
    "text": "is padlocked tight for two rounds! Nobody can touch that gift!",
    "mood": "stitch"
  },

  "challenge-1v1": {
    "text": "gets a steal challenge! Pick your rival on your phone!",
    "mood": "stitch"
  },
  "vs": {
    "text": "versus",
    "mood": "stitch"
  },
  "announce-duel": {
    "text": "Duel time! Eyes on the TV — get ready for your holiday showdown!",
    "mood": "dramatic"
  },
  "announce-brawl": {
    "text": "Group Brawl alert! Eyes on the TV — everybody get ready to rumble!",
    "mood": "dramatic"
  },
  "mg-go": {
    "text": "Ready, set, go! Mini-game underway!",
    "mood": "urgent"
  },
  "mg-vote": {
    "text": "Time is up! Everybody look at the TV and vote for the winner on your phone!",
    "mood": "jolly"
  },
  "mg-false-start": {
    "text": "flinched on red! On the naughty list — disqualified!",
    "mood": "stitch"
  },
  "mg-defuse-tie": {
    "text": "It's a tie! Shake your phones to roll the holiday dice!",
    "mood": "urgent"
  },

  "wins-quick": {
    "text": "wins!",
    "mood": "stitch"
  },
  "wins-game": {
    "text": "wins the showdown! Choose your gift reward on your phone!",
    "mood": "stitch"
  },
  "wins-practice": {
    "text": "wins the practice match! Ready for another round?",
    "mood": "stitch"
  },
  "reward-stole": {
    "text": "stole the gift and locked it down tight for the rest of the round!",
    "mood": "stitch"
  },
  "reward-kept": {
    "text": "loves their present and locked it tight for the rest of the round!",
    "mood": "stitch"
  },
  "reward-brawl-stole": {
    "text": "snatched a gift from the Group Brawl! Remember, brawl gifts stay unlocked!",
    "mood": "stitch"
  },
  "reward-brawl-swap": {
    "text": "forced a mischievous gift swap between rivals!",
    "mood": "stitch"
  },

  "mg-santa-toss": {
    "text": "Present Toss!",
    "mood": "jolly"
  },
  "mg-present-stacker": {
    "text": "Gift Stacker!",
    "mood": "jolly"
  },
  "mg-snowball-sniper": {
    "text": "Snowball Sniper!",
    "mood": "jolly"
  },
  "mg-elf-assembly": {
    "text": "Elf Assembly Line!",
    "mood": "jolly"
  },
  "mg-naughty-memory": {
    "text": "Naughty List Memory!",
    "mood": "jolly"
  },
  "mg-quick-draw": {
    "text": "Santa Quick Draw!",
    "mood": "jolly"
  },
  "mg-shake-off": {
    "text": "The Shake Off!",
    "mood": "jolly"
  },
  "mg-rps": {
    "text": "Elf, Reindeer, Candy Cane!",
    "mood": "jolly"
  },
  "mg-drawing-challenge": {
    "text": "Christmas Draw It!",
    "mood": "jolly"
  },
  "mg-carol-mashup": {
    "text": "Christmas Carol Mashup!",
    "mood": "jolly"
  },
  "mg-holiday-trivia": {
    "text": "Christmas Trivia!",
    "mood": "jolly"
  },
  "mg-sleigh-slalom": {
    "text": "Snowman Sled Run!",
    "mood": "jolly"
  },
  "mg-majority-rules": {
    "text": "The Funniest Elf!",
    "mood": "jolly"
  },
  "mg-pass-defuse": {
    "text": "Reindeer Derby!",
    "mood": "jolly"
  },

  "rules-santa-toss": {
    "text": "Present Toss! Pull back my sleigh's slingshot, aim the dotted arc, and drop gifts down the glowing green chimney! Build a streak to win!",
    "mood": "jolly"
  },
  "rules-present-stacker": {
    "text": "Gift Stacker! Tap Drop to release presents from the swinging crane! Stack to the glowing finish line or build the tallest tower to win!",
    "mood": "jolly"
  },
  "rules-snowball-sniper": {
    "text": "Snowball Sniper! Tap green monsters in the windows for five points, spare the elves and reindeer, and watch for the final five-second blitz!",
    "mood": "jolly"
  },
  "rules-elf-assembly": {
    "text": "Elf Assembly Line! Drag each colored gift into its matching chute, and flick black duds right off the belt before time runs out!",
    "mood": "jolly"
  },
  "rules-naughty-memory": {
    "text": "Naughty List Memory! Memorize where each holiday item hides before the lids shut, then drop your tokens on the matching boxes!",
    "mood": "jolly"
  },
  "rules-quick-draw": {
    "text": "Santa Quick Draw! Hold steady on my red flag, then smash Stop the instant I raise the green flag!",
    "mood": "dramatic"
  },
  "rules-shake-off": {
    "text": "The Shake Off! Shake your phone side to side as fast as you can to ring your Christmas bell! Most rings in fifteen seconds wins!",
    "mood": "jolly"
  },
  "rules-rps": {
    "text": "Elf, Reindeer, Candy Cane! Elf rides Reindeer, Reindeer eats Candy Cane, and Candy Cane sugar-crashes Elf! First to two wins!",
    "mood": "jolly"
  },
  "rules-drawing-challenge": {
    "text": "Christmas Draw It! Sketch the secret holiday prompt on your phone — when time is up, everybody votes on the TV for the best artist!",
    "mood": "jolly"
  },
  "rules-carol-mashup": {
    "text": "Christmas Carol Mashup! Finish the classic holiday lyric with your funniest twist, then vote anonymously for the crowd favorite!",
    "mood": "jolly"
  },
  "rules-holiday-trivia": {
    "text": "Christmas Trivia! Answer five festive multiple-choice rounds on your phone! Highest score takes the crown — ties roll the dice!",
    "mood": "jolly"
  },
  "rules-sleigh-slalom": {
    "text": "Snowman Sled Run! Turn your phone sideways and tilt to steer down the mountain! Grab golden bells and dodge the trees and rocks!",
    "mood": "jolly"
  },
  "rules-majority-rules": {
    "text": "The Funniest Elf! Write your wittiest answers to five holiday prompts, then vote on the TV for the funniest elf in the room!",
    "mood": "jolly"
  },
  "rules-pass-defuse": {
    "text": "Reindeer Derby! Turn your phone sideways and match the glowing symbol on the signboard with your buttons — first reindeer across the finish wins!",
    "mood": "jolly"
  },

  "elf-qnum-1": { "text": "Question one!", "mood": "jolly" },
  "elf-qnum-2": { "text": "Question two!", "mood": "jolly" },
  "elf-qnum-3": { "text": "Question three!", "mood": "jolly" },
  "elf-qnum-4": { "text": "Question four!", "mood": "jolly" },
  "elf-qnum-5": { "text": "Question five!", "mood": "jolly" },
  "elf-vote-now": {
    "text": "Twenty seconds on the clock — vote for the funniest answer now!",
    "mood": "urgent"
  },
  "elf-q-0": { "text": "What did the mischievous elf leave in Santa's cookie jar?", "mood": "jolly" },
  "elf-q-1": { "text": "What is the worst possible gift to bring to a White Elephant party?", "mood": "jolly" },
  "elf-q-2": { "text": "What is Santa actually doing on December twenty-sixth?", "mood": "jolly" },
  "elf-q-3": { "text": "What is the real reason Rudolph wasn't allowed in the reindeer games?", "mood": "jolly" },
  "elf-q-4": { "text": "What is the North Pole Elf Union going on strike over this year?", "mood": "jolly" },
  "elf-q-5": { "text": "What is the worst holiday cookie flavor imaginable?", "mood": "jolly" },
  "elf-q-6": { "text": "What did the Grinch get written up for on his annual performance review?", "mood": "jolly" },
  "elf-q-7": { "text": "What is the most awkward thing to unwrap in front of your grandparents?", "mood": "jolly" },
  "elf-q-8": { "text": "What is secretly written on the very back page of Santa's Naughty List?", "mood": "jolly" },
  "elf-q-9": { "text": "Why did Frosty the Snowman get kicked out of the grocery store?", "mood": "jolly" },
  "elf-q-10": { "text": "What is the worst thing to hear coming from your chimney at two A M on Christmas Eve?", "mood": "jolly" },
  "elf-q-11": { "text": "What did Mrs. Claus catch Santa searching on his phone?", "mood": "jolly" },
  "elf-q-12": { "text": "What is a terrible new Christmas movie title that Hallmark rejected immediately?", "mood": "jolly" },
  "elf-q-13": { "text": "What do the reindeer gossip about when Santa steps off the sleigh?", "mood": "jolly" },
  "elf-q-14": { "text": "What is the worst substitute when you run out of wrapping paper at midnight?", "mood": "jolly" },
  "elf-q-15": { "text": "What is Buddy the Elf's least popular fifth food group?", "mood": "jolly" },
  "elf-q-16": { "text": "Why was the gingerbread man running away so fast?", "mood": "jolly" },
  "elf-q-17": { "text": "What is the most suspicious excuse for regifting someone's present right back to them?", "mood": "jolly" },
  "elf-q-18": { "text": "What happens if you microwave fruitcake from nineteen ninety-seven?", "mood": "jolly" },
  "elf-q-19": { "text": "What is the worst holiday scented candle scent you could put in a guest bathroom?", "mood": "jolly" },
  "elf-q-20": { "text": "What did the family cat whisper to the Christmas tree right before knocking it down?", "mood": "jolly" },
  "elf-q-21": { "text": "What is a dead giveaway that the mall Santa is actually three elves in a coat?", "mood": "jolly" },
  "elf-q-22": { "text": "What did Uncle Bob accidentally put in the holiday eggnog?", "mood": "jolly" },
  "elf-q-23": { "text": "What is the worst thing an Elf on the Shelf could do while everyone is asleep?", "mood": "jolly" },
  "elf-q-24": { "text": "Why did Santa replace coal with something even worse this year, and what is it?", "mood": "jolly" },
  "elf-q-25": { "text": "What is the weirdest thing ever returned to customer service on December twenty-sixth?", "mood": "jolly" },
  "elf-q-26": { "text": "What is the abominable snowman's New Year's resolution?", "mood": "jolly" },
  "elf-q-27": { "text": "What is a terrible lyric to yell when you forget the words to Jingle Bells?", "mood": "jolly" },
  "elf-q-28": { "text": "What did Donner say right after landing on an icy solar panel?", "mood": "jolly" },
  "elf-q-29": { "text": "What is the best fake reaction when you unwrap your third pair of beige socks?", "mood": "jolly" }
};
// __SANTA_CLIPS_DATA_END__

/** Full 137-clip manifest combining p1..p30 stitch prefixes with all 107 event/rule/elf clips. */
export const SANTA_CLIP_MANIFEST: Record<string, SantaClipSpec> = {
  ...Object.fromEntries(
    Array.from({ length: 30 }, (_, i): [string, SantaClipSpec] => [
      `p${i + 1}`,
      { text: `Player ${i + 1}`, mood: 'stitch' },
    ])
  ),
  ...SANTA_EVENT_CLIP_MANIFEST,
};

/** Total number of active clips in the unified manifest (expected: 137). */
export const SANTA_CLIP_COUNT = Object.keys(SANTA_CLIP_MANIFEST).length;

/** Backward-compatible text lookup table (`clipId -> spoken text`). */
export const SANTA_STATIC_CLIPS: Record<string, string> = Object.fromEntries(
  Object.entries(SANTA_CLIP_MANIFEST).map(([id, spec]) => [id, spec.text])
);

/**
 * Graceful fallback map for newly introduced clip IDs before Gemini 3.8 Flash TTS
 * batch rendering runs, preventing 404 silence or console errors during development.
 */
export const SANTA_CLIP_FALLBACKS: Record<string, string> = {
  'peek-bonus-intro': 'round-middle',
  'peek-earned': 'wins-quick',
  'peek-list-tip': 'round-middle',
  'peek-all-seen': 'wins-quick',
  'announce-multipod': 'announce-brawl',
  'announce-bounty': 'announce-brawl',
  'pods-results': 'wins-game',
  'chaos-gift-shuffle': 'chaos-crossfire',
  'handoff-check': 'chaos-crossfire',
  'teams-locked': 'round-shuffle',
};

/** Retired clip IDs from Bonus Cards, Seating Circle, and legacy mini-games (safe to prune after Gemini render). */
export const RETIRED_SANTA_CLIP_IDS: readonly string[] = [
  'bonus-deal',
  'card-group-avoid',
  'card-add-player',
  'card-join-game',
  'card-reroll',
  'card-pick-game',
  'card-saboteur',
  'seats-locked',
  'chaos-unique-swap',
  'chaos-conveyor-left-1',
  'chaos-conveyor-left-2',
  'chaos-conveyor-left-3',
  'chaos-conveyor-right-1',
  'chaos-conveyor-right-2',
  'chaos-conveyor-right-3',
  'mg-unwrap-layers',
  'mg-stop-clock',
  'mg-naughty-pitch',
  'mg-grinch-bluff',
  'mg-phone-simon',
  'mg-defused',
  'mg-defuse-boom',
  'mg-defuse-sweep',
  'mg-defuse-first',
];
