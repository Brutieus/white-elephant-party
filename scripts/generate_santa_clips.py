import asyncio
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio" / "santa"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Lively, animated, warm older gentleman game-show host voice with deeper Santa baritone & upbeat pacing!
VOICE = "en-US-RogerNeural"
PITCH = "-10Hz"
RATE = "+12%"
VOLUME = "+10%"

CLIPS = {
    **{f"p{i}": f"Player {i}!" for i in range(1, 31)},
    "lobby-welcome": "Welcome to the White Elephant Party! Grab your phones, scan the screen, and hop into the circle!",
    "player-joined": "just pulled up a chair to the gift circle!",
    "seats-locked": "Seating circle is locked in! Check your neighbors, because gifts are about to fly!",
    "game-start-hohoho": "Ho, ho, ho! Merry Christmas everybody! Let the White Elephant Gift Exchange begin!",
    "round-shuffle": "New round of The Shuffle! Get ready for chaos swaps and group passes!",
    "round-middle": "Mini-games are unlocked! Time for steals and secret gift peeks!",
    "round-finale": "Sudden Death Finale! Final steals, final chaos! Make every single move count!",
    "bonus-deal": "Every player just got one secret Bonus Card on their phone! Save it for the perfect moment!",
    "game-paused": "paused the game! Hold the sleigh!",
    "game-resumed": "resumed the party! Let's keep rolling!",
    "big-reveal": "The final bell has rung! Grab the wrapped gift in your lap! Three! Two! One! Unwrap your presents!",
    "arcade-welcome": "Welcome to the Holiday Mini-Game Arcade! Pick any game to practice!",
    "mic-back": "Santa is back on the microphone!",
    "chaos-conveyor-left-1": "All aboard the Conveyor Belt! Pass your gift one seat to the left!",
    "chaos-conveyor-left-2": "All aboard the Conveyor Belt! Pass your gift two seats to the left!",
    "chaos-conveyor-left-3": "All aboard the Conveyor Belt! Pass your gift three seats to the left!",
    "chaos-conveyor-right-1": "All aboard the Conveyor Belt! Pass your gift one seat to the right!",
    "chaos-conveyor-right-2": "All aboard the Conveyor Belt! Pass your gift two seats to the right!",
    "chaos-conveyor-right-3": "All aboard the Conveyor Belt! Pass your gift three seats to the right!",
    "chaos-crossfire": "Cross-Fire! Look straight across the circle and trade presents with your partner!",
    "chaos-unique-swap": "Unique Gift Swap! Check the screen, stand up if it matches you, and trade gifts!",
    "chaos-hot-potato": "has the holiday bomb! Pass it fast before it blows!",
    "chaos-hot-potato-boom": "Kaboom! Check your phones right now for your mandatory blast gift swaps!",
    "chaos-padlock-pick-1": "has Padlock power! Pick any gift in the circle to lock down for this round!",
    "chaos-padlock-pick-2": "has Padlock power! Pick any gift in the circle to lock down for two rounds!",
    "chaos-padlock-done-1": "is padlocked tight for the rest of this round! Nobody can touch that gift!",
    "chaos-padlock-done-2": "is padlocked tight for two rounds! Nobody can touch that gift!",
    "challenge-1v1": "gets a one-versus-one steal challenge! Pick your opponent on your phone!",
    "vs": "versus",
    "announce-duel": "Duel time! Seven seconds on the clock! Play a Bonus Card now if you dare!",
    "announce-brawl": "Group Brawl alert! Seven seconds on the clock! Play a Bonus Card now if you dare!",
    "card-group-avoid": "activated Group Avoid and is safe from Group Brawls for two turns!",
    "card-add-player": "played Add Player! Someone else just got dragged into the showdown!",
    "card-join-game": "played Join Game and jumped right into the showdown!",
    "card-reroll": "played Re-Roll! Switching to a brand new mini-game!",
    "card-pick-game": "used Pick the Game! Get ready for their hand-picked showdown!",
    "mg-go": "Ready, set, go! Mini-game underway!",
    "mg-vote": "Time is up! Everybody look at the TV and vote for the winner on your phone!",
    "mg-false-start": "flinched on red! Disqualified!",
    "mg-defused": "snipped the right wire and defused the holiday bomb!",
    "mg-defuse-boom": "Kaboom! The bomb exploded! Secretly pick which gift you want on your phone!",
    "mg-defuse-sweep": "Clean sweep! All three players picked different gifts! Swap right now!",
    "mg-defuse-tie": "It's a tie for the same gift! Shake your phones to roll the dice!",
    "mg-defuse-first": "rolled highest and gets first pick!",
    "wins-quick": "wins!",
    "wins-game": "wins the mini-game! Choose your gift reward on your phone!",
    "wins-practice": "wins the practice match! Ready for another round?",
    "reward-stole": "stole the gift and locked it down for the rest of the round!",
    "reward-kept": "loves their gift and locked it tight for the rest of the round!",
    "reward-brawl-stole": "snatched a gift from the Group Brawl! Remember, brawl gifts stay unlocked!",
    "reward-brawl-swap": "forced a mischievous gift swap between rivals!",
    "mg-santa-toss": "Santa's Chimney Toss!",
    "mg-present-stacker": "Gift Stacker!",
    "rules-present-stacker": "Gift Stacker! Tap Drop to release heavy presents from the moving crane! Hold the glowing white finish line for one and a half seconds, or stack the highest gift in twenty-five seconds to win!",
    "rules-quick-draw": "Santa Quick Draw! Hold steady on the red flag, then smash Stop the instant Santa raises the green flag!",
    "rules-elf-assembly": "Elf Assembly Line! Drag each colored present into its matching chute, and flick black packages off the side before thirty seconds of conveyor mayhem runs out!",
    "rules-shake-off": "The Shake Off! Shake your phone side to side as fast as you can to ring your Christmas bell! Highest number of rings in fifteen seconds wins!",
    "rules-snowball-sniper": "Snowball Sniper! Tap the green monsters in the windows for five points, spare the elves and reindeer, and get ready for an all-out monster blitz in the final five seconds!",
    "rules-drawing-challenge": "Christmas Draw It! Use the six holiday colors to sketch the secret Christmas scene on your phone! When time is up, everyone votes anonymously on the TV to crown the best artist!",
    "rules-naughty-memory": "Naughty List Memory! Memorize where the candy canes, coal, and nutcrackers are hiding before the lids close! Then place the two target symbols onto every matching box — highest accuracy wins!",
    "rules-santa-toss": "Present Toss! Pull back the slingshot next to my sleigh and use the white dotted line to aim at the glowing green chimney! Judge how far back to pull to drop each gift in, and build a streak for bonus points!",
    "mg-snowball-sniper": "Snowball Sniper!",
    "mg-elf-assembly": "Elf Assembly Line!",
    "mg-unwrap-layers": "Unwrap the Layers!",
    "mg-naughty-memory": "Naughty or Nice Memory!",
    "mg-quick-draw": "Santa Quick Draw!",
    "mg-shake-off": "Snowglobe Shake-Off!",
    "mg-stop-clock": "Stop the Sleigh Clock!",
    "mg-rps": "Elf, Reindeer, Candy Cane!",
    "rules-rps": "Elf, Reindeer, Candy Cane! Remember: Elf rides the Reindeer, Reindeer eats the Candy Cane, and Candy Cane puts the Elf into a sugar crash! First to two wins takes the showdown!",
    "mg-drawing-challenge": "Festive Doodle Duel!",
    "mg-naughty-pitch": "Sell the Awful Gift!",
    "mg-carol-mashup": "Christmas Carol Mashup!",
    "rules-carol-mashup": "Christmas Carol Mashup! Finish the classic holiday lyric on your phone with your funniest creative twist! When everyone is done, vote anonymously for your favorite lyric!",
    "mg-grinch-bluff": "Grinch's Bluff!",
    "mg-holiday-trivia": "Christmas Trivia!",
    "rules-holiday-trivia": "Christmas Trivia! Answer five rounds of multiple choice holiday questions on your phone! Every right answer earns a point, and if there is a tie at the end, you will roll two dice to crown the winner!",
    "mg-sleigh-slalom": "Snowman Sled Run!",
    "rules-sleigh-slalom": "Snowman Sled Run! Turn your phone sideways and tilt left and right to steer your snowman down the mountain! Rack up distance and grab floating golden bells for thirty seconds, and dodge the trees and rocks so they do not slow you down!",
    "mg-phone-simon": "Santa Says!",
    "mg-majority-rules": "The Funniest Elf!",
    "rules-majority-rules": "The Funniest Elf! Answer five mischievous Christmas questions on your phone with thirty seconds per question! Then listen as each question is read out loud and vote in twenty seconds for one hundred points a vote — highest total score wins!",
    "elf-qnum-1": "Question one!",
    "elf-qnum-2": "Question two!",
    "elf-qnum-3": "Question three!",
    "elf-qnum-4": "Question four!",
    "elf-qnum-5": "Question five!",
    "elf-vote-now": "Twenty seconds on the clock — vote for the funniest answer now!",
    "elf-q-0": "What did the mischievous elf leave in Santa's cookie jar?",
    "elf-q-1": "What is the worst possible gift to bring to a White Elephant party?",
    "elf-q-2": "What is Santa actually doing on December twenty-sixth?",
    "elf-q-3": "What is the real reason Rudolph wasn't allowed in the reindeer games?",
    "elf-q-4": "What is the North Pole Elf Union going on strike over this year?",
    "elf-q-5": "What is the worst holiday cookie flavor imaginable?",
    "elf-q-6": "What did the Grinch get written up for on his annual performance review?",
    "elf-q-7": "What is the most awkward thing to unwrap in front of your grandparents?",
    "elf-q-8": "What is secretly written on the very back page of Santa's Naughty List?",
    "elf-q-9": "Why did Frosty the Snowman get kicked out of the grocery store?",
    "elf-q-10": "What is the worst thing to hear coming from your chimney at two A M on Christmas Eve?",
    "elf-q-11": "What did Mrs. Claus catch Santa searching on his phone?",
    "elf-q-12": "What is a terrible new Christmas movie title that Hallmark rejected immediately?",
    "elf-q-13": "What do the reindeer gossip about when Santa steps off the sleigh?",
    "elf-q-14": "What is the worst substitute when you run out of wrapping paper at midnight?",
    "elf-q-15": "What is Buddy the Elf's least popular fifth food group?",
    "elf-q-16": "Why was the gingerbread man running away so fast?",
    "elf-q-17": "What is the most suspicious excuse for regifting someone's present right back to them?",
    "elf-q-18": "What happens if you microwave fruitcake from nineteen ninety-seven?",
    "elf-q-19": "What is the worst holiday scented candle scent you could put in a guest bathroom?",
    "elf-q-20": "What did the family cat whisper to the Christmas tree right before knocking it down?",
    "elf-q-21": "What is a dead giveaway that the mall Santa is actually three elves in a coat?",
    "elf-q-22": "What did Uncle Bob accidentally put in the holiday eggnog?",
    "elf-q-23": "What is the worst thing an Elf on the Shelf could do while everyone is asleep?",
    "elf-q-24": "Why did Santa replace coal with something even worse this year, and what is it?",
    "elf-q-25": "What is the weirdest thing ever returned to customer service on December twenty-sixth?",
    "elf-q-26": "What is the abominable snowman's New Year's resolution?",
    "elf-q-27": "What is a terrible lyric to yell when you forget the words to Jingle Bells?",
    "elf-q-28": "What did Donner say right after landing on an icy solar panel?",
    "elf-q-29": "What is the best fake reaction when you unwrap your third pair of beige socks?",
    "mg-pass-defuse": "Reindeer Derby!",
    "rules-pass-defuse": "Reindeer Derby! Turn your phone sideways and line up at the Frost Peaks starting gate! Match the glowing symbol on the top wooden signboard using the arrow, X, circle, and triangle buttons — first reindeer to reach the end of the racetrack and cross the finish line wins!",
}

SEM = asyncio.Semaphore(8)


async def gen_one(clip_id: str, text: str) -> tuple[str, int]:
    out_path = OUT_DIR / f"{clip_id}.mp3"
    is_short = clip_id.startswith("p") and clip_id[1:].isdigit()
    pitch = "-12Hz" if clip_id == "game-start-hohoho" else PITCH
    rate = "+6%" if clip_id == "game-start-hohoho" else ("+16%" if (is_short or clip_id == "vs") else RATE)
    async with SEM:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(text, voice=VOICE, pitch=pitch, rate=rate, volume=VOLUME)
                await comm.save(str(out_path))
                size = out_path.stat().st_size
                if size > 500:
                    return clip_id, size
            except Exception as exc:
                if attempt == 2:
                    raise RuntimeError(f"Failed {clip_id}: {exc}") from exc
                await asyncio.sleep(0.8 * (attempt + 1))
    raise RuntimeError(f"Empty output for {clip_id}")


async def main():
    tasks = [gen_one(cid, text) for cid, text in CLIPS.items()]
    results = await asyncio.gather(*tasks)
    total_bytes = sum(sz for _, sz in results)
    print(f"Generated {len(results)} lively Santa voice clips ({total_bytes / 1024:.1f} KB total) in {OUT_DIR}")


if __name__ == "__main__":
    asyncio.run(main())
