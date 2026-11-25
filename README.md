# 🎄 White Elephant Party — Live Holiday Game Show Web App

A real-time **Host-Screen (TV/Laptop) + Player-Controller (Mobile Phones)** White Elephant party game built with **React, Tailwind CSS, Framer Motion, HTML5 Canvas, and Cloudflare Workers + Durable Objects** for instant GitHub + Cloudflare deployment with zero external database required.

---

## ✨ What's Included

- **Host TV Screen**: Live physical seating circle with drag-and-drop reordering, QR code join link, live gift ownership tracker, customizable round pacing (Quick 1–3, Standard 4–5, Marathon 6–10), **Santa Claus Web Speech API Voice Announcer**, synthesized Web Audio holiday sound effects, 7-second power-up countdowns, crowd-voting galleries, and a **Demo / Bot Mode** to test a full 6+ player party from one browser.
- **Mobile Player Controllers**: 4-digit room join, 2-word mystery gift clues, tap-who's-to-your-left seating setup, **Screen Wake Lock** so phones stay awake, private **Secret Gift Peeking** waves (current gift, left neighbor, or right neighbor), and single-use Bonus Cards.
- **All 5 Group Chaos Events**: The Conveyor Belt (skips Padlocked seats), The Cross-Fire (odd-player sit-out), Demographic Pivots (live trade sync), Hot Potato Timer (2.5s auto-jump + 6+ vs <6 blast swap rules), and The Padlock (2-round lock).
- **All 15 Head-to-Head Steal Mini-Games** (scaling to 3–4 players via *Add Player*):
  - *10 Arcade / Reflex*: Santa Toss, Present Stacker, Snowball Sniper, Elf Assembly Line (2 strikes), Unwrap the Layers (15 layers), Naughty List Memory, Quick-Draw, The Shake-Off (accelerometer + tug-of-war), Stop the Clock, Rock-Paper-Scissors.
  - *5 Social / Crowd-Voted*: Christmas Drawing Challenge, Naughty or Nice Pitch, Carol Mashup, The Grinch's Bluff, Holiday Trivia / Closest Guess.
- **All 4 Group Brawls (3–4 Players)** with Fair-Play Selection Weighting & unlocked brawl rewards:
  - Sleigh Ride Slalom, Phone Simon Says, Majority Rules, Pass the Phone / Defuse (with Explosion Resolution + 2-dice tiebreaker).
- **All 6 Strategic Bonus Cards**: Add Player, Re-Roll, Pick the Game, The Saboteur (5-second shrink/invert/wobble handicap), Group Avoid, and The Peeker.

---

## 🚀 Local Development & Testing

```bash
npm install
npm run dev
```

Open `http://localhost:5173` on your laptop/TV to host a room, click **Fill to 6 Bots** and **Open Phone Tab** to play and test the entire party solo or with friends on the same Wi-Fi!

---

## ☁️ Push to GitHub & Host on Cloudflare Workers

This app uses **Cloudflare Workers Static Assets + Durable Objects (`GameRoom`)** — every 4-digit room code gets its own dedicated stateful Durable Object handling WebSockets and timers globally.

### Option A: Automatic Deploy from GitHub (Cloudflare Dashboard)
1. Initialize Git and push this folder to a new GitHub repository:
   ```bash
   git init
   git add .
   git commit -m "Initial White Elephant Party web app"
   git branch -M main
   git remote add origin https://github.com/<your-username>/white-elephant-party.git
   git push -u origin main
   ```
2. In the **Cloudflare Dashboard**, go to **Workers & Pages → Create → Import a repository** and select your GitHub repo.
3. Configure the build settings:
   - **Build command**: `npm run build`
   - **Deploy command**: `npx wrangler deploy`
4. Click **Deploy**! Cloudflare automatically provisions the `GAME_ROOMS` Durable Object migration from `wrangler.jsonc` and gives you a live `https://white-elephant-party.<your-subdomain>.workers.dev` URL ready for any party!

### Option B: Direct CLI Deploy
```bash
npx wrangler login
npm run deploy
```

---

## 🎅 Enable the Real AI Santa Voice (Gemini 3.8 Flash TTS)

By default, if no API key is set, Santa falls back to browser speech. To unlock the **real, booming, jolly AI Santa Claus voice** (which automatically designs and stores a bespoke `"White Elephant Santa Claus"` voice via Gemini 3.8 Flash TTS + Voice Design and speaks everyone's actual names!):

1. Get a free API key at **https://aistudio.google.com/apikey**
2. In your **Cloudflare Dashboard**, open **`white-elephant-party` → Settings → Variables and Secrets → Add**:
   - **Type:** Secret
   - **Variable name:** `GEMINI_API_KEY`
   - **Value:** *(paste your Gemini API key)*
3. Save & Deploy — the Host TV lower-third will switch to **`AI VOICE LIVE`** and Santa will announce every turn with real laughter and warm North Pole baritone!

*(For local `npm run dev` testing, put `GEMINI_API_KEY=your_key_here` in a gitignored `.dev.vars` file in the project root.)*

> **Note on Cloudflare Pricing**: Durable Objects with SQLite storage (`new_sqlite_classes` in `wrangler.jsonc`) are supported on the **Cloudflare Workers Free Plan**!
