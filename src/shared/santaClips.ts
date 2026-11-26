/**
 * Static pre-recorded Santa Claus voice clip catalog (`public/audio/santa/<id>.mp3`).
 * - Player numbers p1..p30 are stitched seamlessly before static event phrases via Web Audio API.
 * - "Ho, ho, ho!" is ONLY spoken once when the game starts (`game-start-hohoho`).
 */

export const SANTA_CLIP_BASE_URL = '/audio/santa';

export function playerClipId(playerNumber: number): string {
  const clamped = Math.max(1, Math.min(30, Math.round(playerNumber || 1)));
  return `p${clamped}`;
}

export const SANTA_STATIC_CLIPS: Record<string, string> = {
  // Player 1 through Player 30
  ...Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`p${i + 1}`, `Player ${i + 1}`])),

  // Core Party, Lobby, Rounds, Pause (ONLY game-start-hohoho says "Ho, ho, ho!")
  'lobby-welcome':
    'Welcome to the White Elephant Party! Grab your phones, scan the screen, and take your seats in the circle!',
  'player-joined': 'just pulled up a chair to the gift circle!',
  'seats-locked': 'Seating circle is locked in! Check your neighbors, because gifts are about to fly!',
  'game-start-hohoho':
    'Ho, ho, ho! Merry Christmas! Let the White Elephant Gift Exchange begin!',
  'round-shuffle': 'New round of The Shuffle! Get ready for chaos swaps and group passes!',
  'round-middle': 'Mini-games are unlocked! Time for steals and secret gift peeks!',
  'round-finale': 'Sudden Death Finale! Final steals and final chaos! Make every move count!',
  'bonus-deal':
    'Every player just received one secret Bonus Card on their phone! Save it for the perfect moment!',
  'game-paused': 'paused the game! Hold the sleigh!',
  'game-resumed': 'resumed the party! Let us keep going!',
  'big-reveal':
    'The final bell has rung! Everybody grab the wrapped gift in your lap. Three, two, one, unwrap your presents!',
  'arcade-welcome': 'Welcome to the Holiday Mini-Game Arcade! Pick any game to practice!',
  'mic-back': 'Santa is back on the microphone!',

  // Chaos Events
  'chaos-conveyor-left-1': 'All aboard the Conveyor Belt! Pass your gift one seat to the left!',
  'chaos-conveyor-left-2': 'All aboard the Conveyor Belt! Pass your gift two seats to the left!',
  'chaos-conveyor-left-3': 'All aboard the Conveyor Belt! Pass your gift three seats to the left!',
  'chaos-conveyor-right-1': 'All aboard the Conveyor Belt! Pass your gift one seat to the right!',
  'chaos-conveyor-right-2': 'All aboard the Conveyor Belt! Pass your gift two seats to the right!',
  'chaos-conveyor-right-3': 'All aboard the Conveyor Belt! Pass your gift three seats to the right!',
  'chaos-crossfire': 'Cross-Fire! Look straight across the circle and trade presents with your partner!',
  'chaos-unique-swap': 'Unique Gift Swap! Check the screen, stand up if it matches you, and trade gifts!',
  'chaos-hot-potato': 'has the holiday bomb! Pass it fast before it blows!',
  'chaos-hot-potato-boom': 'Kaboom! Check your phones right now for your mandatory blast gift swaps!',
  'chaos-padlock-pick-1': 'has Padlock power! Pick any gift in the circle to lock down for this round!',
  'chaos-padlock-pick-2': 'has Padlock power! Pick any gift in the circle to lock down for two rounds!',
  'chaos-padlock-done-1': 'is padlocked tight for the rest of this round! Nobody can touch that gift!',
  'chaos-padlock-done-2': 'is padlocked tight for two rounds! Nobody can touch that gift!',

  // Challenges, Announcements, Bonus Cards & Mini-Games
  'challenge-1v1': 'gets a one-versus-one steal challenge! Pick your opponent on your phone!',
  vs: 'versus',
  'announce-duel': 'Duel time! Seven seconds on the clock! Play a Bonus Card now if you dare!',
  'announce-brawl': 'Group Brawl alert! Seven seconds on the clock! Play a Bonus Card now if you dare!',
  'card-group-avoid': 'activated Group Avoid and is safe from Group Brawls for two turns!',
  'card-add-player': 'played Add Player! Someone else just got dragged into the showdown!',
  'card-join-game': 'played Join Game and jumped right into the showdown!',
  'card-reroll': 'played Re-Roll! Switching to a brand new mini-game!',
  'card-pick-game': 'used Pick the Game! Get ready for their hand-picked showdown!',
  'mg-go': 'Ready, set, go! Mini-game underway!',
  'mg-vote': 'Time is up! Everybody look at the TV and vote for the winner on your phone!',
  'mg-false-start': 'flinched on red! Disqualified!',
  'mg-defused': 'snipped the right wire and defused the holiday bomb!',
  'mg-defuse-boom': 'Kaboom! The bomb exploded! Secretly pick which gift you want on your phone!',
  'mg-defuse-sweep': 'Clean sweep! All three players picked different gifts! Swap right now!',
  'mg-defuse-tie': 'It is a tie for the same gift! Shake your phones to roll the dice!',
  'mg-defuse-first': 'rolled highest and gets first pick!',

  // Wins & Gift Rewards
  'wins-quick': 'wins!',
  'wins-game': 'wins the mini-game! Choose your gift reward on your phone!',
  'wins-practice': 'wins the practice match! Ready for another round?',
  'reward-stole': 'stole the gift and locked it down for the rest of the round!',
  'reward-kept': 'loves their gift and locked it tight for the rest of the round!',
  'reward-brawl-stole': 'snatched a gift from the Group Brawl! Remember, brawl gifts stay unlocked!',
  'reward-brawl-swap': 'forced a mischievous gift swap between rivals!',

  // All 19 Mini-Game Names & Rule Clips
  'mg-santa-toss': "Santa's Chimney Toss!",
  'mg-present-stacker': 'Gift Stacker!',
  'rules-present-stacker':
    'Gift Stacker! Tap Drop to release heavy presents from the moving crane! Hold the glowing white finish line for one and a half seconds, or stack the highest gift in twenty-five seconds to win!',
  'rules-quick-draw':
    'Santa Quick Draw! Hold steady on the red flag, then smash Stop the instant Santa raises the green flag!',
  'rules-elf-assembly':
    'Elf Assembly Line! Drag each colored present into its matching chute, and flick black packages off the side before thirty seconds of conveyor mayhem runs out!',
  'rules-shake-off':
    'The Shake Off! Shake your phone side to side as fast as you can to ring your Christmas bell! Highest number of rings in fifteen seconds wins!',
  'rules-snowball-sniper':
    'Snowball Sniper! Tap the green monsters in the windows for five points, spare the elves and reindeer, and get ready for an all-out monster blitz in the final five seconds!',
  'rules-drawing-challenge':
    'Christmas Draw It! Use the six holiday colors to sketch the secret Christmas scene on your phone! When time is up, everyone votes anonymously on the TV to crown the best artist!',
  'rules-naughty-memory':
    'Naughty List Memory! Memorize where the candy canes, coal, and nutcrackers are hiding before the lids close! Then place the two target symbols onto every matching box — highest accuracy wins!',
  'rules-santa-toss':
    'Present Toss! Swipe toward the glowing green chimney to launch presents across the rooftops! Build a streak for bonus points — highest score wins!',
  'mg-snowball-sniper': 'Snowball Sniper!',
  'mg-elf-assembly': 'Elf Assembly Line!',
  'mg-unwrap-layers': 'Unwrap the Layers!',
  'mg-naughty-memory': 'Naughty or Nice Memory!',
  'mg-quick-draw': 'Santa Quick Draw!',
  'mg-shake-off': 'Snowglobe Shake-Off!',
  'mg-stop-clock': 'Stop the Sleigh Clock!',
  'mg-rps': 'Rock, Paper, Reindeer!',
  'mg-drawing-challenge': 'Festive Doodle Duel!',
  'mg-naughty-pitch': 'Sell the Awful Gift!',
  'mg-carol-mashup': 'Christmas Carol Mashup!',
  'mg-grinch-bluff': "Grinch's Bluff!",
  'mg-holiday-trivia': 'North Pole Trivia!',
  'mg-sleigh-slalom': 'Sleigh Slalom Brawl!',
  'mg-phone-simon': 'Santa Says!',
  'mg-majority-rules': 'Holiday Majority Rules!',
  'mg-pass-defuse': 'Pass the Bomb Defusal!',
};
