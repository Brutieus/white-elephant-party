#!/usr/bin/env python3
"""
3-Persona Gemini 3.8 Flash TTS Voice Design Audition Studio for Santa Claus.

One-command workflow:
  1. Reads GEMINI_API_KEY from environment or `.env.local` / `.env`.
  2. Mints 3 distinct Santa Voice Design personas via `gemini-3.8-flash-tts`:
       - Classic Jolly Grandfather
       - Booming Theatrical St. Nick
       - Warm Fireside Storyteller
  3. Renders our 3 diagnostic benchmark tests from `src/shared/santaClips.ts`:
       - `game-start-hohoho` (signature hearty "Ho, ho, ho!" belly laugh & warmth)
       - `p4` + `wins-game` (live 35ms Web Audio stitching test)
       - `rules-santa-toss` (tightened 6s rule cadence synced to TV demo)
  4. Masters every clip through bundled `imageio-ffmpeg` (-16 LUFS, 128 kbps MP3).
  5. Writes a self-contained local audition page to `public/santa-audition.html`.

Usage:
  python scripts/audition_santa_gemini.py --dry-run
  python scripts/audition_santa_gemini.py
  python scripts/audition_santa_gemini.py --reuse-voices
"""

from __future__ import annotations

import argparse
import html
import json
import sys
from pathlib import Path
from typing import Any

# Reuse verified manifest loader, Gemini client, and ffmpeg mastering chain
sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate_santa_clips as gsc

ROOT = gsc.ROOT
AUDITION_AUDIO_DIR = ROOT / "public" / "audio" / "santa-audition"
AUDITION_HTML_PATH = ROOT / "public" / "santa-audition.html"
AUDITION_VOICES_CACHE = Path(__file__).resolve().parent / ".santa_audition_voices.json"

BENCHMARK_CLIP_IDS: tuple[str, ...] = (
    "game-start-hohoho",
    "p4",
    "wins-game",
    "rules-santa-toss",
)

SANTA_PERSONAS: list[dict[str, str]] = [
    {
        "slug": "classic-jolly-grandfather",
        "title": "Persona A — Classic Jolly Grandfather",
        "tagline": "Warm, rosy-cheeked traditional Santa with gentle twinkling amusement & clear living-room diction.",
        "prompt": (
            "A classic, warm, rosy-cheeked American Santa Claus in his late 60s. "
            "Rich resonant baritone chest voice with genuine grandfatherly kindness, "
            "a soft twinkling smile in every syllable, hearty belly-laugh warmth, "
            "and crisp, welcoming storytelling cadence for a family living room."
        ),
    },
    {
        "slug": "booming-theatrical-st-nick",
        "title": "Persona B — Booming Theatrical St. Nick",
        "tagline": "Larger-than-life storybook Santa with commanding bass-baritone resonance & big holiday showmanship.",
        "prompt": (
            "A grand, larger-than-life traditional Santa Claus announcer in his 60s. "
            "Deep, booming bass-baritone resonance with joyful theatrical showmanship, "
            "big rollicking holiday energy, expressive rising inflection, and unmistakable "
            "festive authority that fills a lively Christmas party."
        ),
    },
    {
        "slug": "warm-fireside-storyteller",
        "title": "Persona C — Warm Fireside Storyteller",
        "tagline": "Velvety, cozy hearthside Santa with playful mischievous sparkle and unhurried golden warmth.",
        "prompt": (
            "A cozy, velvety grandfatherly Santa Claus speaking beside a crackling hearth. "
            "Smooth lower-baritone warmth with playful mischievous holiday sparkle, "
            "natural relaxed phrasing, tender twinkling chuckle, and rich audiobook clarity."
        ),
    },
]


def load_or_mint_personas(
    client: Any,
    *,
    model: str,
    reuse_voices: bool,
) -> list[dict[str, str]]:
    cached: dict[str, str] = {}
    if reuse_voices and AUDITION_VOICES_CACHE.is_file():
        try:
            cached = json.loads(AUDITION_VOICES_CACHE.read_text(encoding="utf-8"))
        except Exception:
            cached = {}

    resolved: list[dict[str, str]] = []
    new_cache: dict[str, str] = dict(cached)

    for persona in SANTA_PERSONAS:
        slug = persona["slug"]
        voice_id = cached.get(slug, "").strip()
        if voice_id:
            print(f"Reusing cached Voice Design ID for {persona['title']}: {voice_id}")
        else:
            print(f"Minting Voice Design ID for {persona['title']}...")
            voice_id, _ = gsc.create_voice_design(
                client,
                display_name=f"WE Santa - {persona['title']}",
                prompt_text=persona["prompt"],
                model=model,
            )
            new_cache[slug] = voice_id
            print(f"  -> Created voice_id: {voice_id}")

        resolved.append({**persona, "voice_id": voice_id})

    AUDITION_VOICES_CACHE.write_text(json.dumps(new_cache, indent=2), encoding="utf-8")
    return resolved


def render_audition_html(
    personas: list[dict[str, str]],
    manifest: dict[str, dict[str, str]],
    model: str,
) -> str:
    cards_html: list[str] = []

    for persona in personas:
        slug = persona["slug"]
        vid = persona["voice_id"]
        batch_cmd = f"python scripts/generate_santa_clips.py --voice-id {vid}"
        base = f"/audio/santa-audition/{slug}"

        cards_html.append(
            f"""
            <article class="card">
              <div class="card-head">
                <h2>{html.escape(persona['title'])}</h2>
                <p class="tagline">{html.escape(persona['tagline'])}</p>
                <div class="voice-pill">Voice ID: <code>{html.escape(vid)}</code></div>
              </div>

              <div class="sample">
                <div class="sample-label">1. Signature Laugh &amp; Warmth (<code>game-start-hohoho</code>)</div>
                <p class="script">"{html.escape(manifest['game-start-hohoho']['text'])}"</p>
                <audio controls preload="none" src="{base}/game-start-hohoho.mp3"></audio>
              </div>

              <div class="sample">
                <div class="sample-label">2. Live 35ms Stitch Test (<code>p4</code> + <code>wins-game</code>)</div>
                <p class="script">"Player 4" + "{html.escape(manifest['wins-game']['text'])}"</p>
                <div class="stitch-row">
                  <button class="btn stitch-btn" onclick="playStitched('{base}/p4.mp3', '{base}/wins-game.mp3', this)">
                    ▶ Play Live Stitched Sentence
                  </button>
                </div>
              </div>

              <div class="sample">
                <div class="sample-label">3. Tightened 6s Rule Cadence (<code>rules-santa-toss</code>)</div>
                <p class="script">"{html.escape(manifest['rules-santa-toss']['text'])}"</p>
                <audio controls preload="none" src="{base}/rules-santa-toss.mp3"></audio>
              </div>

              <div class="choose-box">
                <div class="choose-label">Love this Santa? Run the full 137-clip batch (~$0.15):</div>
                <div class="cmd-row">
                  <code>{html.escape(batch_cmd)}</code>
                  <button class="btn copy-btn" data-cmd="{html.escape(batch_cmd, quote=True)}" onclick="copyCmd(this, this.dataset.cmd)">Copy</button>
                </div>
              </div>
            </article>
            """
        )

    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Santa Voice Design Audition — Gemini 3.8 Flash TTS</title>
  <style>
    :root {{
      --bg: #120c09;
      --panel: #221611;
      --border: #5a3c28;
      --gold: #f5c66c;
      --cream: #fdf6e9;
      --muted: #cbb9a4;
      --red: #b92b27;
      --green: #1f7a4c;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      padding: 28px 20px 56px;
      background: radial-gradient(circle at top, #2d1810 0%, var(--bg) 65%);
      color: var(--cream);
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    }}
    .wrap {{ max-width: 1240px; margin: 0 auto; }}
    header {{ text-align: center; margin-bottom: 28px; }}
    header h1 {{ margin: 0 0 8px; color: var(--gold); font-size: 2rem; }}
    header p {{ margin: 0; color: var(--muted); }}
    .baseline {{
      margin: 0 auto 24px;
      padding: 16px 20px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px dashed var(--border);
      border-radius: 14px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }}
    .grid {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 20px;
    }}
    .card {{
      background: var(--panel);
      border: 2px solid var(--border);
      border-radius: 18px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
    }}
    .card-head h2 {{ margin: 0 0 6px; color: var(--gold); font-size: 1.25rem; }}
    .tagline {{ margin: 0 0 10px; color: var(--muted); font-size: 0.92rem; line-height: 1.4; }}
    .voice-pill {{
      display: inline-block;
      background: rgba(245, 198, 108, 0.12);
      border: 1px solid rgba(245, 198, 108, 0.35);
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 0.8rem;
      color: var(--gold);
    }}
    .sample {{
      background: rgba(0, 0, 0, 0.28);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      padding: 12px;
    }}
    .sample-label {{ font-weight: 700; font-size: 0.88rem; margin-bottom: 4px; color: #ffe7b8; }}
    .script {{ margin: 0 0 10px; font-size: 0.85rem; color: var(--muted); line-height: 1.35; }}
    audio {{ width: 100%; height: 36px; }}
    .stitch-row {{ display: flex; gap: 10px; align-items: center; }}
    .btn {{
      border: none;
      border-radius: 10px;
      padding: 9px 14px;
      font-weight: 700;
      cursor: pointer;
      color: #fff;
      background: linear-gradient(180deg, #27995e, var(--green));
    }}
    .btn:hover {{ filter: brightness(1.08); }}
    .choose-box {{
      margin-top: auto;
      padding-top: 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
    }}
    .choose-label {{ font-size: 0.82rem; color: var(--gold); margin-bottom: 6px; font-weight: 600; }}
    .cmd-row {{
      display: flex;
      gap: 8px;
      align-items: center;
      background: #120b08;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 8px 10px;
    }}
    .cmd-row code {{
      font-size: 0.78rem;
      color: #bfe8cf;
      overflow-x: auto;
      white-space: nowrap;
      flex: 1;
    }}
    .copy-btn {{ background: linear-gradient(180deg, #d93b36, var(--red)); padding: 6px 12px; font-size: 0.8rem; }}
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>🎅 Santa Voice Design Audition Studio</h1>
      <p>Model: <code>{html.escape(model)}</code> · Mastered at -16 LUFS / 128 kbps MP3 · Compare all 3 personas side-by-side</p>
    </header>

    <section class="baseline">
      <div>
        <strong>Current Baseline (Old Edge-TTS <code>RogerNeural +12%</code>):</strong>
        <span style="color: var(--muted);">Listen first so you can hear the upgrade!</span>
      </div>
      <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
        <audio controls preload="none" src="/audio/santa/game-start-hohoho.mp3" style="width:240px;"></audio>
        <button class="btn" style="background:#5a3c28;" onclick="playStitched('/audio/santa/p4.mp3', '/audio/santa/wins-game.mp3', this)">
          ▶ Old Stitched P4
        </button>
      </div>
    </section>

    <main class="grid">
      {''.join(cards_html)}
    </main>
  </div>

  <script>
    let sharedCtx = null;
    function getCtx() {{
      if (!sharedCtx) sharedCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (sharedCtx.state === 'suspended') sharedCtx.resume();
      return sharedCtx;
    }}
    function trimBounds(buffer) {{
      const data = buffer.getChannelData(0);
      const sr = buffer.sampleRate;
      let start = 0, end = data.length;
      for (let i = 0; i < data.length; i++) {{
        if (Math.abs(data[i]) > 0.012) {{ start = Math.max(0, i - Math.floor(sr * 0.015)); break; }}
      }}
      for (let i = data.length - 1; i > start; i--) {{
        if (Math.abs(data[i]) > 0.012) {{ end = Math.min(data.length, i + Math.floor(sr * 0.04)); break; }}
      }}
      return {{ buffer, offset: start / sr, dur: Math.max(0.08, (end - start) / sr) }};
    }}
    async function playStitched(urlA, urlB, btn) {{
      const oldLabel = btn.textContent;
      btn.textContent = 'Playing...';
      btn.disabled = true;
      try {{
        const ctx = getCtx();
        const [a, b] = await Promise.all([urlA, urlB].map(async (u) => {{
          const r = await fetch(u);
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return trimBounds(await ctx.decodeAudioData(await r.arrayBuffer()));
        }}));
        const t0 = ctx.currentTime + 0.02;
        const s1 = ctx.createBufferSource();
        s1.buffer = a.buffer;
        s1.connect(ctx.destination);
        s1.start(t0, a.offset, a.dur);

        const s2 = ctx.createBufferSource();
        s2.buffer = b.buffer;
        s2.connect(ctx.destination);
        s2.start(t0 + a.dur + 0.035, b.offset, b.dur);
        s2.onended = () => {{ btn.textContent = oldLabel; btn.disabled = false; }};
      }} catch (err) {{
        btn.textContent = 'Error: ' + err.message;
        setTimeout(() => {{ btn.textContent = oldLabel; btn.disabled = false; }}, 2200);
      }}
    }}
    async function copyCmd(btn, cmd) {{
      await navigator.clipboard.writeText(cmd);
      const old = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(() => btn.textContent = old, 1500);
    }}
  </script>
</body>
</html>
"""


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Mint 3 Gemini 3.8 Flash TTS Santa Voice Design personas and build public/santa-audition.html."
    )
    parser.add_argument("--model", default=gsc.DEFAULT_MODEL, help=f"Gemini TTS model (default: {gsc.DEFAULT_MODEL}).")
    parser.add_argument(
        "--reuse-voices",
        action="store_true",
        help="Reuse previously minted voice IDs from scripts/.santa_audition_voices.json.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate personas, benchmark clips, and ffmpeg availability without calling the Gemini API.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    manifest = gsc.load_manifest_from_ts()
    ffmpeg_exe = gsc.resolve_ffmpeg_exe()

    missing = [cid for cid in BENCHMARK_CLIP_IDS if cid not in manifest]
    if missing:
        print(f"ERROR: Missing benchmark clip IDs in santaClips.ts: {missing}", file=sys.stderr)
        return 2

    if args.dry_run:
        print(f"Audition model    : {args.model}")
        print(f"ffmpeg binary     : {ffmpeg_exe}")
        print(f"Personas          : {len(SANTA_PERSONAS)} ({', '.join(p['slug'] for p in SANTA_PERSONAS)})")
        print(f"Benchmark clips   : {', '.join(BENCHMARK_CLIP_IDS)} ({len(SANTA_PERSONAS) * len(BENCHMARK_CLIP_IDS)} MP3s total)")
        print(f"Output audio dir  : {AUDITION_AUDIO_DIR}")
        print(f"Output HTML page  : {AUDITION_HTML_PATH}")
        print(f"GEMINI_API_KEY    : {'SET' if gsc.load_api_key() else 'NOT SET (set env var or .env.local before live run)'}")
        return 0

    api_key = gsc.load_api_key()
    if not api_key:
        print(
            "ERROR: GEMINI_API_KEY is not set.\n"
            "  1. Get a key at https://aistudio.google.com/apikey\n"
            "  2. Run: setx GEMINI_API_KEY \"AIza...\"  (or add GEMINI_API_KEY=... to .env.local)\n"
            "  3. Install SDK: pip install -U google-genai",
            file=sys.stderr,
        )
        return 3

    client = gsc.build_genai_client(api_key)
    personas = load_or_mint_personas(client, model=args.model, reuse_voices=args.reuse_voices)

    AUDITION_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    for persona in personas:
        slug = persona["slug"]
        vid = persona["voice_id"]
        persona_dir = AUDITION_AUDIO_DIR / slug
        persona_dir.mkdir(parents=True, exist_ok=True)
        print(f"\nRendering benchmark clips for {persona['title']} ({vid})...")

        for cid in BENCHMARK_CLIP_IDS:
            spec = manifest[cid]
            wav_bytes = gsc.synthesize_clip_wav(
                client,
                model=args.model,
                voice_id=vid,
                tts_text=spec["ttsText"],
                mood=spec["mood"],
            )
            out_mp3 = persona_dir / f"{cid}.mp3"
            size = gsc.master_wav_to_mp3(wav_bytes, out_mp3, ffmpeg_exe)
            print(f"  ✓ {slug}/{cid}.mp3 ({size / 1024:.1f} KB)")

    html_doc = render_audition_html(personas, manifest, args.model)
    AUDITION_HTML_PATH.write_text(html_doc, encoding="utf-8")
    print(f"\nReady! Open http://localhost:5173/santa-audition.html (while dev server runs) to audition all 3 Santas.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
