#!/usr/bin/env python3
"""Whilo -> agents/videos bridge.

Thin orchestrator: a storyboard brief markdown (first ```json fenced block)
becomes a DarkVideoManifest props payload for the existing Remotion 4 engine at
agents/videos/dark-channel/remotion. It does NOT reimplement rendering; it
generates TTS audio (edge-tts, zero cost), measures duration, lays out kinetic
subtitles proportionally, and shells out to `bun run remotion render`.

Output: <marketing>/videos/<variant_id>.mp4 + <variant_id>.metadata.json
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

# whilo/app/scripts/video-bridge -> make-marketing root
DEFAULT_ROOT = Path(__file__).resolve().parents[4]
VIDEOS_ROOT = Path(os.environ.get("WHILO_VIDEOS_ROOT", DEFAULT_ROOT / "agents" / "videos"))
MARKETING_ROOT = Path(os.environ.get("WHILO_MARKETING_ROOT", DEFAULT_ROOT / "whilo" / "marketing"))
REMOTION_DIR = VIDEOS_ROOT / "dark-channel" / "remotion"
PUBLIC_AUDIO = REMOTION_DIR / "public" / "audio"
OUT_DIR = MARKETING_ROOT / "videos"

DEFAULT_PERSONA = {
    "id": "ryan_founder",
    "name": "Ryan (Founder POV)",
    "role": "Founder, ONERALL / Whilo",
    "voiceId": "en-US-GuyNeural",
    "language": "en-US",
    "colorScheme": {
        "primary": "#0B1220",
        "accent": "#40E0D0",
        "text": "#FFFFFF",
        "bgGradient": ["#070B14", "#101B2E"],
    },
}


def extract_spec(brief_path: Path) -> dict:
    text = brief_path.read_text(encoding="utf-8")
    if brief_path.suffix == ".json":
        return json.loads(text)
    m = re.search(r"```json\s*(\{.*?\})\s*```", text, re.DOTALL)
    if not m:
        sys.exit(f"[!] no ```json spec block found in {brief_path}")
    return json.loads(m.group(1))


def synth_audio(spec: dict, audio_name: str) -> tuple[Path, float]:
    import edge_tts

    script = spec["script"]
    persona = spec.get("persona", DEFAULT_PERSONA)
    voice = spec.get("voice") or persona.get("voiceId", "en-US-GuyNeural")
    rate = spec.get("rate", "+4%")
    pitch = spec.get("pitch", "+0Hz")

    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
        tmp_path = Path(tmp.name)

    async def _run():
        comm = edge_tts.Communicate(text=script, voice=voice, rate=rate, pitch=pitch)
        await comm.save(str(tmp_path))

    import asyncio

    asyncio.run(_run())

    dest = PUBLIC_AUDIO / audio_name
    shutil.copy2(tmp_path, dest)
    tmp_path.unlink(missing_ok=True)

    probe = subprocess.run(
        [
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(dest),
        ],
        capture_output=True, text=True, check=True,
    )
    return dest, float(probe.stdout.strip())


def build_subtitles(script: str, duration: float) -> list[dict]:
    words = [w.strip(".,;:?!()\"'") for w in script.split()]
    words = [w for w in words if w]
    if not words or duration <= 0:
        return []
    per = duration / len(words)
    n = len(words)
    highlights = {0, 1, 2, n - 3, n - 2, n - 1} if n > 5 else set(range(n))
    return [
        {
            "word": w,
            "start": round(i * per, 2),
            "end": round((i + 1) * per, 2),
            "highlight": i in highlights,
        }
        for i, w in enumerate(words)
    ]


def parse_time_range(tr: str) -> tuple[float, float]:
    m = re.match(r"\s*([\d.]+)s?\s*-\s*([\d.]+)s?", tr)
    if m:
        return float(m.group(1)), float(m.group(2))
    return 0.0, 0.0


def build_manifest(spec: dict, audio_rel: str, duration: float) -> dict:
    script = spec["script"]
    persona = {**DEFAULT_PERSONA, **spec.get("persona", {})}
    if "colorScheme" not in persona:
        persona["colorScheme"] = DEFAULT_PERSONA["colorScheme"]

    beats = []
    for i, b in enumerate(spec.get("beats", []), start=1):
        start, end = parse_time_range(b.get("timeRange", ""))
        beats.append({
            "id": b.get("id", f"beat_{i}"),
            "timeRange": b.get("timeRange", ""),
            "startSec": start,
            "endSec": end,
            "title": b.get("title", f"Beat {i}"),
            "visual": b.get("visual", ""),
            "audioScript": b.get("audioScript", script),
            "overlayText": b.get("overlayText", b.get("overlay", "")),
        })
    if not beats:
        beats = [{
            "id": "beat_1",
            "timeRange": f"0.0s - {duration:.1f}s",
            "startSec": 0.0,
            "endSec": duration,
            "title": spec.get("title", spec.get("variant_id", "reel")),
            "visual": spec.get("visual", ""),
            "audioScript": script,
        }]

    structure = spec.get("structure", {})
    return {
        "id": spec["variant_id"],
        "title": spec.get("title", spec["variant_id"]),
        "niche": spec.get("niche", "Growth / AI Agents"),
        "targetPlatform": spec.get("target_platform", ["Instagram Reels", "TikTok", "YouTube Shorts"]),
        "durationSec": int(round(duration)),
        "fps": spec.get("fps", 30),
        "width": spec.get("width", 1080),
        "height": spec.get("height", 1920),
        "persona": persona,
        "structure": {
            "id": structure.get("id", "HPBC"),
            "name": structure.get("name", "Hook -> Promise -> Body -> CTA"),
            "psychologicalTrigger": structure.get("psychologicalTrigger", "Pattern interrupt + dopamine loop"),
        },
        "audioFile": audio_rel,
        "audioDurationSec": round(duration, 2),
        "subtitles": build_subtitles(script, duration),
        "beats": beats,
        "ctaText": spec.get("cta_text", "LINK NA BIO"),
        "showSafeZones": spec.get("show_safe_zones", True),
    }


def render(spec: dict, manifest: dict, out_mp4: Path) -> None:
    props = json.dumps({"manifest": manifest}, ensure_ascii=False)
    cmd = [
        "bun", "run", "remotion", "render", "src/index.ts",
        spec.get("composition", "DarkChannel-Short"),
        str(out_mp4), f"--props={props}",
    ]
    subprocess.run(cmd, cwd=REMOTION_DIR, check=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Render a Whilo reel via agents/videos Remotion engine")
    ap.add_argument("brief", type=Path, help="Storyboard markdown with a ```json spec block (or .json)")
    ap.add_argument("--dry-run", action="store_true", help="Build manifest + audio, skip render")
    args = ap.parse_args()

    spec = extract_spec(args.brief)
    variant_id = spec["variant_id"]
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    audio_name = f"{variant_id}.mp3"
    audio_path, duration = synth_audio(spec, audio_name)
    audio_rel = f"audio/{audio_name}"
    print(f"[+] audio {audio_path.name} ({duration:.1f}s)")

    manifest = build_manifest(spec, audio_rel, duration)

    if args.dry_run:
        print(json.dumps({"manifest": manifest}, ensure_ascii=False, indent=2))
        return

    out_mp4 = OUT_DIR / f"{variant_id}.mp4"
    render(spec, manifest, out_mp4)

    metadata = {
        "variant_id": variant_id,
        "title": manifest["title"],
        "hook": spec.get("hook", spec.get("hook_headline", "")),
        "cta": manifest["ctaText"],
        "composition": spec.get("composition", "DarkChannel-Short"),
        "persona": manifest["persona"]["name"],
        "voice": spec.get("voice") or manifest["persona"].get("voiceId"),
        "duration_sec": manifest["durationSec"],
        "target_platform": manifest["targetPlatform"],
        "source_brief": str(args.brief),
        "rendered_at": datetime.now(timezone.utc).isoformat(),
    }
    (OUT_DIR / f"{variant_id}.metadata.json").write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[✓] {out_mp4}")
    print(f"[✓] {OUT_DIR / (variant_id + '.metadata.json')}")


if __name__ == "__main__":
    main()
