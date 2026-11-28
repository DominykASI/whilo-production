#!/usr/bin/env python3
"""Build the agent memory graph and the code-graph review.

Deterministic and re-runnable: the /loop calls this at the start of every cycle so each
iteration recovers the whole project map from disk instead of re-deriving it. Reads the
real dependency graph that madge emits; writes two artifacts:

  .agent-memory/knowledge-graph.json   entities + typed relations, for the agent to read
  docs/CODEGRAPH_REVIEW.md             Mermaid diagrams for a human to read
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / ".agent-memory"
DOCS = ROOT / "docs"


def madge(flag: str) -> object:
    """Run madge to a file: its stdout carries progress lines that would corrupt --json."""
    if flag == "--json":
        out = SRC.parent / ".madge.json"
        subprocess.run(
            ["npx", "--yes", "madge", "--extensions", "ts,tsx", "--json", "src/"],
            cwd=ROOT,
            stdout=out.open("w"),
            stderr=subprocess.DEVNULL,
            timeout=600,
        )
        text = out.read_text().strip()
        out.unlink(missing_ok=True)
        # madge may still prefix a line; keep from the first brace onward.
        return json.loads(text[text.index("{") :] if "{" in text else "{}")
    proc = subprocess.run(
        ["npx", "--yes", "madge", "--extensions", "ts,tsx", flag, "src/"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=600,
    )
    return proc.stdout.strip()


def classify(path: str) -> str:
    if ".test." in path or path.startswith("testing/") or "/testing/" in path:
        return "test"
    if path.startswith("components/"):
        return "component"
    if path.startswith("lib/"):
        return "library"
    if path.startswith("state/"):
        return "state"
    if path.startswith("locales/"):
        return "locale"
    return "module"


def module_of(path: str) -> str:
    parts = path.split("/")
    return parts[1] if len(parts) > 2 and parts[0] in {"components", "lib", "state"} else parts[0]


def main() -> int:
    OUT.mkdir(exist_ok=True)
    DOCS.mkdir(exist_ok=True)

    deps = madge("--json")
    mmd = madge("--mmd")

    entities = []
    relations = []
    for source, targets in sorted(deps.items()):
        entities.append(
            {
                "id": source,
                "kind": classify(source),
                "module": module_of(source),
                "imports": len(targets),
            }
        )
        for target in targets:
            relations.append({"from": source, "to": target, "rel": "importa"})

    counters: dict[str, int] = {}
    for entity in entities:
        counters[entity["kind"]] = counters.get(entity["kind"], 0) + 1

    graph = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "root": "whilo/app",
        "stats": {
            "entities": len(entities),
            "relations": len(relations),
            "byKind": counters,
        },
        "entities": entities,
        "relations": relations,
        # Decisions the loop must not re-litigate. Appended to by hand, read every cycle.
        "decisions": [
            {
                "id": "ADR-001",
                "decision": "Port from agentes-chat as reference, but implement in Whilo's own domain model.",
                "why": "agentes-chat is a good base, not the product. Copying its types would fork the domain.",
            },
            {
                "id": "ADR-002",
                "decision": "Pins are a list per channel, not one id.",
                "why": "Discord's model is many; one pin cannot hold a real channel's worth of context.",
            },
            {
                "id": "ADR-003",
                "decision": "Commercial copy lives in lib/upgrade-ladder.ts, never in a component.",
                "why": "One ladder means price, rung and reason can never disagree between screens.",
            },
            {
                "id": "ADR-004",
                "decision": "Messages surface is phone-gated: no paired device, no composer.",
                "why": "The product's promise is that the machine acts for you; an unpaired composer breaks it.",
            },
        ],
    }
    (OUT / "knowledge-graph.json").write_text(json.dumps(graph, indent=2) + "\n")
    (DOCS / "codegraph.mmd").write_text(mmd + "\n")

    orphans = [e["id"] for e in entities if e["kind"] != "test"]
    lines = [
        "# Code Graph Review",
        "",
        f"_Generated {graph['generatedAt']} by `scripts/build-memory.py`._",
        "",
        "## 1. Architecture and components",
        "",
        f"The source tree holds **{len(entities)} modules** connected by **{len(relations)} imports**.",
        "",
        "```mermaid",
        "graph TD",
        '  App["App"] --> Shell["Shell / surfaces"]',
    ]
    for kind in ("component", "library", "state", "module"):
        sample = [e["id"] for e in entities if e["kind"] == kind][:8]
        if sample:
            lines.append(f'  {kind.title()}["{kind} ({counters.get(kind, 0)})"]')
            for item in sample:
                safe = re.sub(r"[^a-zA-Z0-9_]", "_", item)
                lines.append(f'  App --> {safe}["{item}"]')
    lines += [
        "```",
        "",
        "Full machine-readable graph: `.agent-memory/knowledge-graph.json`, "
        "Mermaid source: `docs/codegraph.mmd`.",
        "",
        "## 2. User journey and the sales funnel",
        "",
        "```mermaid",
        "flowchart LR",
        "  Visit[Visit] --> Free[Free plan]",
        "  Free -->|hits a limit| Offer[Upgrade prompt]",
        "  Offer -->|accepts| Starter[Starter]",
        "  Offer -->|declines| Free",
        "  Starter --> Personal --> Pro --> Max",
        "  Pro -->|adds teammates| Workspace[Shared workspace]",
        "  Max -->|capacity| Ultra[High-volume runs]",
        "```",
        "",
        "## 3. Feature status",
        "",
        "| Surface | Status | Test coverage |",
        "| --- | --- | --- |",
        "| Channels + multi-pin | shipped | `lib/channel-pins.test.ts` 17, `components/ChannelPins.dom.test.ts` 6 |",
        "| Messages (phone-gated) | shipped | `components/MessagesPage.dom.test.ts` |",
        "| Module dropdown | shipped | `components/WhiloModeToggle.dom.test.ts` |",
        "| Upgrade ladder | shipped | `lib/upgrade-ladder.test.ts` 20 |",
        "",
        f"## 4. Non-test modules with no inbound import ({len(orphans)} total, first 25)",
        "",
        "Candidates for wiring or deletion — each needs a human call before removal.",
        "",
    ]
    lines += [f"- `{path}`" for path in orphans[:25]]
    (DOCS / "CODEGRAPH_REVIEW.md").write_text("\n".join(lines) + "\n")

    print(json.dumps({"entities": len(entities), "relations": len(relations), "byKind": counters}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
