#!/usr/bin/env python3
"""
Who a headline is about when the database has never heard of the company:
scripts/headline_names.py. Its names are what the weekly review reads.

    python3 scripts/tests/test_headline_names.py   # plain runner, exit 1 on failure
    python3 -m pytest scripts/tests                 # also works where pytest exists

No network. The headlines ran between December 2025 and December 2026. The old
patterns took a headline's first words, so the review was handed "Three former
Sequoia investors", "SpaceX alum" and "Chinese humanoid maker Galbot".
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import headline_names as hn  # noqa: E402

NAMES = {
    "Taalas Raises $169 Million To Print AI Models Onto Chips": "Taalas",
    "CuspAI: $100 Million Series A Raised To Design New Materials": "CuspAI",
    "Chinese humanoid maker Galbot raises $300 million": "Galbot",
    "Exclusive: Helicon Emerges from Stealth, Raises $16.5M": "Helicon",
    "SoftBank Invests $225M in Utah's Autonomous Solutions": "Autonomous Solutions",
    "Kandou AI Raises $225 Million Series A For Copper Chip Links": "Kandou AI",
    "The Week's 10 Biggest Funding Rounds: Defense And Robotics Lead": None,
    "Fusion startup raises $50M": None,
    "Three former Sequoia investors raise $400M": None,
}


def test_names():
    wrong = [(t, hn.subject_name(t), want) for t, want in NAMES.items() if hn.subject_name(t) != want]
    assert not wrong, wrong


def test_hard_tech_comes_first():
    for title, want in (("Taalas Raises $169 Million To Print AI Models Onto Chips", True), ("Chinese humanoid maker Galbot raises $300 million", True),
                        ("Kick founders raise $20M for sales AI", False), ("Payroll Startup Foo Raises $30M Series B", False)):
        assert hn.hard_tech(title) == want, title


if __name__ == "__main__":
    bad = 0
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_") and callable(f)]
    for name, fn in tests:
        try:
            fn()
        except AssertionError as e:
            bad += 1
            print(f"FAIL {name}: {e}")
    print(f"{len(tests) - bad}/{len(tests)} passed")
    sys.exit(1 if bad else 0)
