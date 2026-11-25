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
    "card-reroll": "played Re-Roll! Switching to a brand new mini-game!",
    "card-pick-game": "used Pick the Game! Get ready for their hand-picked showdown!",
    "card-saboteur": "unleashed The Saboteur! Watch out for five seconds of chaos!",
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
    "mg-snowball-sniper": "Snowball Sniper!",
    "mg-elf-assembly": "Elf Assembly Line!",
    "mg-unwrap-layers": "Unwrap the Layers!",
    "mg-naughty-memory": "Naughty or Nice Memory!",
    "mg-quick-draw": "Santa Quick Draw!",
    "mg-shake-off": "Snowglobe Shake-Off!",
    "mg-stop-clock": "Stop the Sleigh Clock!",
    "mg-rps": "Rock, Paper, Reindeer!",
    "mg-drawing-challenge": "Festive Doodle Duel!",
    "mg-naughty-pitch": "Sell the Awful Gift!",
    "mg-carol-mashup": "Christmas Carol Mashup!",
    "mg-grinch-bluff": "Grinch's Bluff!",
    "mg-holiday-trivia": "North Pole Trivia!",
    "mg-sleigh-slalom": "Sleigh Slalom Brawl!",
    "mg-phone-simon": "Santa Says!",
    "mg-majority-rules": "Holiday Majority Rules!",
    "mg-pass-defuse": "Pass the Bomb Defusal!",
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
