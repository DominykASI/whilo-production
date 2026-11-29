# Whilo Reel Brief — REEL-WHILO-01 (example)

Production-ready storyboard for the bridge. The first ```json block is the
machine spec consumed by `render-video.py`; the markdown below documents the
creative intent for humans.

```json
{
  "variant_id": "REEL-WHILO-01",
  "title": "My AI employee posted 10 videos while I slept",
  "hook": "I haven't opened Instagram in 9 days. My AI employee posted 10 videos. 2 went viral.",
  "niche": "Growth / AI Agents",
  "composition": "DarkChannel-Short",
  "language": "en-US",
  "voice": "en-US-GuyNeural",
  "rate": "+4%",
  "pitch": "+0Hz",
  "script": "I haven't opened Instagram in nine days. My AI employee posted ten videos while I slept. Two went viral. Here's exactly how it works, and the one command that fires it. Whilo dot com. Link in bio.",
  "hook_headline": "I SLEPT. MY AI POSTED 10 VIDEOS.",
  "cta_text": "TRY WHILO FREE",
  "target_platform": ["Instagram Reels", "TikTok", "YouTube Shorts"],
  "persona": {
    "id": "ryan_founder",
    "name": "Ryan (Founder POV)",
    "role": "Founder, ONERALL / Whilo",
    "voiceId": "en-US-GuyNeural",
    "language": "en-US",
    "colorScheme": {
      "primary": "#0B1220",
      "accent": "#40E0D0",
      "text": "#FFFFFF",
      "bgGradient": ["#070B14", "#101B2E"]
    }
  },
  "structure": {
    "id": "HPBC",
    "name": "Hook -> Promise -> Body -> CTA",
    "psychologicalTrigger": "Pattern interrupt + autonomy flex + instant CTA"
  },
  "beats": [
    {
      "id": "hook",
      "timeRange": "0.0s - 4.0s",
      "title": "SLEEP FLEX HOOK",
      "visual": "Dark kinetic typography, phone screen showing scheduled posts firing at 3AM",
      "overlay": "I SLEPT. IT POSTED 10 VIDEOS.",
      "audioScript": "I haven't opened Instagram in nine days. My AI employee posted ten videos while I slept."
    },
    {
      "id": "proof",
      "timeRange": "4.0s - 10.0s",
      "title": "VIRAL PROOF",
      "visual": "Metrics cards animate: 2 videos over 100K views",
      "overlay": "2 WENT VIRAL. ZERO EFFORT.",
      "audioScript": "Two went viral."
    },
    {
      "id": "cta",
      "timeRange": "10.0s - 15.0s",
      "title": "ONE COMMAND CTA",
      "visual": "Terminal-style card: 'whilo autopilot --on' + URL card",
      "overlay": "LINK IN BIO",
      "audioScript": "Here's exactly how it works. Whilo dot com. Link in bio."
    }
  ]
}
```

## Creative notes

- Hook lands inside 1.5s: first spoken words are the flex, headline is on
  screen before narration finishes.
- Pattern interrupt: dark bg + verdigris accent (#40E0D0) + "I SLEPT" kinetic
  text at 0:00.
- Demo moment: metrics cards at 4s prove the claim without screen recording.
- CTA: spoken + on-screen "TRY WHILO FREE" with delayed emphasis (last 3 words
  highlighted in subtitles).
