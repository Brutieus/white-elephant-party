#!/usr/bin/env python3
"""
Batch-render all 137 Santa Claus voice clips for White Elephant Gift Mayhem
using Gemini 3.8 Flash TTS (`gemini-3.8-flash-tts`) + Voice Design + bundled ffmpeg mastering.

Single Source of Truth:
  Reads clip IDs, scripts, inline vocal tags (<laugh>, <short pause>), and delivery moods
  directly from `src/shared/santaClips.ts`.

Usage:
  # 1. Inspect manifest, clip count (137), and cost estimate without calling the API:
  python scripts/generate_santa_clips.py --dry-run

  # 2. First audition 3 Santa Voice Design personas and pick your favorite voice_id:
  python scripts/audition_santa_gemini.py

  # 3. Batch-render all 137 clips with your chosen Voice Design ID:
  python scripts/generate_santa_clips.py --voice-id voice_abc123

  # 4. Or mint a default Classic Jolly Santa voice ID and render immediately:
  python scripts/generate_santa_clips.py --create-voice

  # 5. Re-render specific clips only, or resume an interrupted batch:
  python scripts/generate_santa_clips.py --voice-id voice_abc123 --only game-start-hohoho,peek-earned
  python scripts/generate_santa_clips.py --voice-id voice_abc123 --skip-existing --prune-retired
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_TS_PATH = ROOT / "src" / "shared" / "santaClips.ts"
OUT_DIR = ROOT / "public" / "audio" / "santa"
SAVED_VOICE_PATH = Path(__file__).resolve().parent / ".santa_voice_id.json"

DEFAULT_MODEL = "gemini-3.8-flash-tts"

DEFAULT_SANTA_VOICE_PROMPT = (
    "A traditional, warm, booming, grandfatherly American Santa Claus in his late 60s. "
    "Deep, resonant baritone chest voice with twinkling amusement, rich cozy warmth, "
    "clear living-room articulation, and festive holiday storytelling cadence."
)

# Mapped from SantaClipMood in src/shared/santaClips.ts -> Gemini speech_metadata.style
MOOD_STYLE_PROMPTS: dict[str, str] = {
    "jolly": (
        "Warm, jolly, smiling holiday party host cadence with cozy grandfatherly twinkle "
        "and crisp, upbeat living-room clarity."
    ),
    "celebrate": (
        "Joyful, booming, triumphant festive celebration with hearty belly-laugh warmth "
        "and sparkling holiday energy."
    ),
    "dramatic": (
        "Theatrical, booming North Pole announcer cadence building playful suspense "
        "with rich grandfatherly baritone weight."
    ),
    "urgent": (
        "Energetic, lively, quick-paced holiday game-show excitement while staying warm, "
        "jolly, and resonant."
    ),
    "stitch": (
        "Crisp, upbeat, warm baritone announcer callout with clean phrasing and a natural "
        "neutral ending so it stitches smoothly with adjacent words."
    ),
}

# Warm baritone broadcast mastering chain (ffmpeg):
# - Sub-rumble cleanup -> gentle 135Hz chest warmth -> 320Hz mud trim -> 3.4kHz TV clarity
# - Smooth broadcast compression -> -16 LUFS loudness normalization for seamless stitching
FFMPEG_SANTA_FILTER = (
    "highpass=f=65,"
    "equalizer=f=135:t=q:w=0.9:g=2.5,"
    "equalizer=f=320:t=q:w=1.3:g=-1.5,"
    "equalizer=f=3400:t=q:w=1.5:g=1.5,"
    "acompressor=threshold=-18dB:ratio=2.5:attack=8:release=80:makeup=2,"
    "loudnorm=I=-16:TP=-1.5:LRA=9"
)

RETIRED_CLIP_IDS: tuple[str, ...] = (
    "bonus-deal",
    "card-group-avoid",
    "card-add-player",
    "card-join-game",
    "card-reroll",
    "card-pick-game",
    "card-saboteur",
    "seats-locked",
    "chaos-unique-swap",
    "chaos-conveyor-left-1",
    "chaos-conveyor-left-2",
    "chaos-conveyor-left-3",
    "chaos-conveyor-right-1",
    "chaos-conveyor-right-2",
    "chaos-conveyor-right-3",
    "mg-unwrap-layers",
    "mg-stop-clock",
    "mg-naughty-pitch",
    "mg-grinch-bluff",
    "mg-phone-simon",
    "mg-defused",
    "mg-defuse-boom",
    "mg-defuse-sweep",
    "mg-defuse-first",
)


def load_api_key() -> str | None:
    """Resolve GEMINI_API_KEY from process env, Windows User registry (setx), or .env.local / .env."""
    env_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_key:
        return env_key

    # Pick up keys persisted via `setx GEMINI_API_KEY ...` without requiring a shell restart
    if sys.platform == "win32":
        try:
            import winreg

            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as reg_key:
                reg_val, _ = winreg.QueryValueEx(reg_key, "GEMINI_API_KEY")
                cleaned = str(reg_val).strip().strip('"').strip("'")
                if cleaned:
                    return cleaned
        except OSError:
            pass

    for env_name in (".env.local", ".env"):
        env_path = ROOT / env_name
        if not env_path.is_file():
            continue
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "GEMINI_API_KEY":
                cleaned = v.strip().strip('"').strip("'")
                if cleaned:
                    return cleaned
    return None


def resolve_ffmpeg_exe() -> str:
    """Locate bundled imageio-ffmpeg binary first, falling back to PATH ffmpeg."""
    try:
        import imageio_ffmpeg  # type: ignore

        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and Path(exe).is_file():
            return exe
    except Exception:
        pass

    sys_ffmpeg = shutil.which("ffmpeg")
    if sys_ffmpeg:
        return sys_ffmpeg

    raise RuntimeError(
        "No ffmpeg binary found. Install imageio-ffmpeg (`pip install imageio-ffmpeg`) or ffmpeg on PATH."
    )


def load_manifest_from_ts(ts_path: Path = MANIFEST_TS_PATH) -> dict[str, dict[str, str]]:
    """Parse all 137 Santa clips (p1..p30 + 107 event/rule/elf clips) from src/shared/santaClips.ts."""
    raw = ts_path.read_text(encoding="utf-8")
    start_marker = "// __SANTA_CLIPS_DATA_START__"
    end_marker = "// __SANTA_CLIPS_DATA_END__"

    start_idx = raw.find(start_marker)
    end_idx = raw.find(end_marker)
    if start_idx == -1 or end_idx == -1 or end_idx <= start_idx:
        raise RuntimeError(f"Could not find manifest markers in {ts_path}")

    block = raw[start_idx + len(start_marker) : end_idx]
    match = re.search(r"=\s*(\{[\s\S]*\})\s*;", block)
    if not match:
        raise RuntimeError(f"Could not extract JSON object literal from {ts_path}")

    event_clips: dict[str, dict[str, Any]] = json.loads(match.group(1))

    manifest: dict[str, dict[str, str]] = {}
    for num in range(1, 31):
        manifest[f"p{num}"] = {
            "text": f"Player {num}",
            "ttsText": f"Player {num}",
            "mood": "stitch",
        }

    for clip_id, spec in event_clips.items():
        text = str(spec["text"])
        tts_text = str(spec.get("ttsText") or text)
        mood = str(spec.get("mood") or "jolly")
        manifest[clip_id] = {
            "text": text,
            "ttsText": tts_text,
            "mood": mood,
        }

    return manifest


def extract_audio_bytes(interaction: Any) -> bytes:
    """Extract raw audio bytes (WAV) from a Gemini Interactions API response."""
    output_audio = getattr(interaction, "output_audio", None)
    if output_audio is not None:
        data = getattr(output_audio, "data", output_audio)
        if isinstance(data, bytes):
            return data
        if isinstance(data, str) and data:
            return base64.b64decode(data)

    for step in getattr(interaction, "steps", None) or []:
        if getattr(step, "type", None) != "model_output":
            continue
        for item in getattr(step, "content", None) or []:
            if getattr(item, "type", None) == "audio":
                data = getattr(item, "data", None)
                if isinstance(data, bytes):
                    return data
                if isinstance(data, str) and data:
                    return base64.b64decode(data)

    raise RuntimeError("Gemini TTS interaction completed without audio output.")


def master_wav_to_mp3(wav_bytes: bytes, out_mp3: Path, ffmpeg_exe: str) -> int:
    """Apply warm baritone EQ + -16 LUFS broadcast normalization and encode 128 kbps mono MP3."""
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp.write(wav_bytes)
        tmp_wav = Path(tmp.name)

    try:
        cmd = [
            ffmpeg_exe,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(tmp_wav),
            "-af",
            FFMPEG_SANTA_FILTER,
            "-ac",
            "1",
            "-ar",
            "44100",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "128k",
            str(out_mp3),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"ffmpeg mastering failed for {out_mp3.name}: {res.stderr.strip()}")
        size = out_mp3.stat().st_size
        if size < 500:
            raise RuntimeError(f"Mastered MP3 unexpectedly tiny ({size} bytes): {out_mp3}")
        return size
    finally:
        tmp_wav.unlink(missing_ok=True)


def create_voice_design(
    client: Any,
    display_name: str,
    prompt_text: str,
    model: str = DEFAULT_MODEL,
) -> tuple[str, bytes | None]:
    """Mint a persistent Gemini Voice Design persona ID (`voice_...`)."""
    created = client.voices.create(
        store=True,
        voice={
            "model": model,
            "type": "prompted",
            "display_name": display_name,
            "gender": "male",
            "language_code": "en-US",
            "prompted": {
                "input": prompt_text,
            },
        },
    )
    voice_id = getattr(created, "id", None) or getattr(created, "name", None)
    if not voice_id:
        raise RuntimeError(f"Unexpected voices.create response without id: {created}")

    sample_bytes: bytes | None = None
    sample_audio = getattr(created, "sample_audio", None)
    if sample_audio is not None:
        raw_data = getattr(sample_audio, "data", sample_audio)
        if isinstance(raw_data, bytes):
            sample_bytes = raw_data
        elif isinstance(raw_data, str) and raw_data:
            sample_bytes = base64.b64decode(raw_data)

    return str(voice_id), sample_bytes


def synthesize_clip_wav(
    client: Any,
    *,
    model: str,
    voice_id: str,
    tts_text: str,
    mood: str,
) -> bytes:
    """Call Gemini 3.8 Flash TTS Interactions API to synthesize one clip as WAV bytes."""
    style = MOOD_STYLE_PROMPTS.get(mood, MOOD_STYLE_PROMPTS["jolly"])
    interaction = client.interactions.create(
        model=model,
        input=[
            {
                "type": "user_input",
                "content": [
                    {
                        "type": "text",
                        "text": tts_text,
                        "annotations": [
                            {
                                "type": "speech_metadata",
                                "style": style,
                            }
                        ],
                    }
                ],
            }
        ],
        response_format={"type": "audio"},
        generation_config={
            "speech_config": [
                {"voice": voice_id},
            ]
        },
    )
    return extract_audio_bytes(interaction)


def build_genai_client(api_key: str) -> Any:
    try:
        from google import genai  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "google-genai SDK is not installed. Run:\n  pip install -U google-genai"
        ) from exc

    return genai.Client(api_key=api_key, http_options={"api_version": "v1beta"})


def resolve_voice_id(args: argparse.Namespace, client: Any | None) -> str:
    if args.voice_id:
        return args.voice_id.strip()

    if not args.create_voice and SAVED_VOICE_PATH.is_file():
        saved = json.loads(SAVED_VOICE_PATH.read_text(encoding="utf-8"))
        vid = str(saved.get("voice_id") or "").strip()
        if vid:
            print(f"Loaded saved Santa Voice Design ID from {SAVED_VOICE_PATH.name}: {vid}")
            return vid

    if args.create_voice:
        if client is None:
            raise RuntimeError("Cannot --create-voice without a live Gemini client.")
        print("Minting new Classic Jolly Santa Voice Design ID via Gemini 3.8 Flash TTS...")
        vid, _ = create_voice_design(
            client,
            display_name="White Elephant Classic Jolly Santa",
            prompt_text=DEFAULT_SANTA_VOICE_PROMPT,
            model=args.model,
        )
        SAVED_VOICE_PATH.write_text(
            json.dumps(
                {
                    "voice_id": vid,
                    "model": args.model,
                    "display_name": "White Elephant Classic Jolly Santa",
                    "prompt": DEFAULT_SANTA_VOICE_PROMPT,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        print(f"Saved new Voice Design ID to {SAVED_VOICE_PATH}: {vid}")
        return vid

    raise RuntimeError(
        "No Santa voice ID specified.\n"
        "  • Recommended: run `python scripts/audition_santa_gemini.py` first, then pass `--voice-id <id>`.\n"
        "  • Or pass `--create-voice` to mint a default Classic Jolly Santa Voice Design ID now."
    )


async def generate_batch(
    *,
    client: Any,
    ffmpeg_exe: str,
    clips: dict[str, dict[str, str]],
    model: str,
    voice_id: str,
    concurrency: int,
    skip_existing: bool,
) -> list[tuple[str, int]]:
    sem = asyncio.Semaphore(max(1, concurrency))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    completed = 0
    total = len(clips)

    async def worker(clip_id: str, spec: dict[str, str]) -> tuple[str, int]:
        nonlocal completed
        out_path = OUT_DIR / f"{clip_id}.mp3"
        if skip_existing and out_path.is_file() and out_path.stat().st_size > 500:
            completed += 1
            return clip_id, out_path.stat().st_size

        async with sem:
            last_err: Exception | None = None
            for attempt in range(4):
                try:
                    wav_bytes = await asyncio.to_thread(
                        synthesize_clip_wav,
                        client,
                        model=model,
                        voice_id=voice_id,
                        tts_text=spec["ttsText"],
                        mood=spec["mood"],
                    )
                    size = await asyncio.to_thread(master_wav_to_mp3, wav_bytes, out_path, ffmpeg_exe)
                    completed += 1
                    print(f"[{completed:3d}/{total}] {clip_id}.mp3 ({size / 1024:.1f} KB, mood={spec['mood']})")
                    return clip_id, size
                except Exception as exc:
                    last_err = exc
                    backoff = 1.5 * (2**attempt)
                    print(f"  ! retry {attempt + 1}/4 for {clip_id}: {exc} (waiting {backoff:.1f}s)")
                    await asyncio.sleep(backoff)
            raise RuntimeError(f"Failed generating {clip_id} after 4 attempts: {last_err}")

    return await asyncio.gather(*(worker(cid, spec) for cid, spec in clips.items()))


def prune_retired_mp3s() -> list[str]:
    removed: list[str] = []
    for cid in RETIRED_CLIP_IDS:
        p = OUT_DIR / f"{cid}.mp3"
        if p.is_file():
            p.unlink()
            removed.append(p.name)
    return removed


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Batch-render all 137 Santa voice clips via Gemini 3.8 Flash TTS + ffmpeg mastering."
    )
    parser.add_argument("--voice-id", help="Persistent Gemini Voice Design ID (voice_...) or prebuilt voice name.")
    parser.add_argument(
        "--create-voice",
        action="store_true",
        help="Mint and save a new Classic Jolly Santa Voice Design ID before rendering.",
    )
    parser.add_argument("--model", default=DEFAULT_MODEL, help=f"Gemini TTS model (default: {DEFAULT_MODEL}).")
    parser.add_argument("--only", help="Comma-separated subset of clip IDs to render.")
    parser.add_argument("--skip-existing", action="store_true", help="Skip clips that already have an MP3 on disk.")
    parser.add_argument("--concurrency", type=int, default=4, help="Parallel API requests (default: 4).")
    parser.add_argument(
        "--prune-retired",
        action="store_true",
        help="Delete the 24 retired Bonus-Card / Seating-Circle / legacy MP3 files after generation.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate manifest parsing, ffmpeg binary, and cost estimate without calling the Gemini API.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    manifest = load_manifest_from_ts()

    selected = manifest
    if args.only:
        wanted = [item.strip() for item in args.only.split(",") if item.strip()]
        missing = [cid for cid in wanted if cid not in manifest]
        if missing:
            print(f"ERROR: Unknown clip IDs: {', '.join(missing)}", file=sys.stderr)
            return 2
        selected = {cid: manifest[cid] for cid in wanted}

    total_chars = sum(len(spec["ttsText"]) for spec in selected.values())
    total_words = sum(len(spec["text"].split()) for spec in selected.values())
    est_minutes = max(0.2, total_words / 150.0)
    est_audio_tokens = est_minutes * 60.0 * 25.0
    est_cost = (est_audio_tokens / 1_000_000.0) * 9.0 + ((total_chars / 4.0) / 1_000_000.0) * 0.5

    mood_counts: dict[str, int] = {}
    for spec in selected.values():
        mood_counts[spec["mood"]] = mood_counts.get(spec["mood"], 0) + 1

    ffmpeg_exe = resolve_ffmpeg_exe()

    if args.dry_run:
        print(f"Manifest source : {MANIFEST_TS_PATH}")
        print(f"Output folder   : {OUT_DIR}")
        print(f"ffmpeg binary   : {ffmpeg_exe}")
        print(f"Model           : {args.model}")
        print(f"Selected clips  : {len(selected)} (full manifest: {len(manifest)})")
        print(f"Mood breakdown  : {json.dumps(mood_counts, sort_keys=True)}")
        print(f"Total script    : {total_words} words / {total_chars} chars (~{est_minutes:.1f} min audio)")
        print(f"Est. Gemini cost: ~${est_cost:.3f}")
        print(f"GEMINI_API_KEY  : {'SET' if load_api_key() else 'NOT SET (set env var or .env.local before live run)'}")
        return 0

    api_key = load_api_key()
    if not api_key:
        print(
            "ERROR: GEMINI_API_KEY is not set.\n"
            "  1. Get an API key from https://aistudio.google.com/apikey\n"
            "  2. Run: setx GEMINI_API_KEY \"AIza...\"  (or add GEMINI_API_KEY=... to .env.local)\n"
            "  3. Install SDK: pip install -U google-genai",
            file=sys.stderr,
        )
        return 3

    client = build_genai_client(api_key)
    voice_id = resolve_voice_id(args, client)

    t0 = time.perf_counter()
    print(f"Rendering {len(selected)} Santa clips via {args.model} (voice={voice_id}, concurrency={args.concurrency})...")
    results = asyncio.run(
        generate_batch(
            client=client,
            ffmpeg_exe=ffmpeg_exe,
            clips=selected,
            model=args.model,
            voice_id=voice_id,
            concurrency=args.concurrency,
            skip_existing=args.skip_existing,
        )
    )

    elapsed = time.perf_counter() - t0
    total_kb = sum(sz for _, sz in results) / 1024.0
    print(f"\nRendered {len(results)} clips ({total_kb:.1f} KB total) in {elapsed:.1f}s -> {OUT_DIR}")

    if args.prune_retired:
        removed = prune_retired_mp3s()
        print(f"Pruned {len(removed)} retired legacy clips.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
