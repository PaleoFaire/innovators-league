#!/usr/bin/env python3
"""
Clean Stale Placeholder Data
============================
Idempotent cleanup for downstream-confusing placeholder artefacts that
accumulate in the data/ directory:

  1. `data/diffbot_enrichment_raw.json` — if the file contains Diffbot-style
     test / tier-label records (e.g. the sentinel "Founder Tier"), resets
     the whole file to `{"status": "uninitialized", "data": []}` so the
     enricher starts clean next run.
  2. Logs a line per cleaning action so CI surfaces what changed.

Standalone runnable:
    python3 scripts/clean_stale_data.py
"""

import json
import logging
import sys
from datetime import datetime
from pathlib import Path

logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] %(levelname)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
log = logging.getLogger("clean_stale_data")

DATA_DIR = Path(__file__).parent.parent / "data"

# Sentinels that indicate test/tier-label data in diffbot_enrichment_raw.json.
DIFFBOT_TEST_MARKERS = {
    "Founder Tier",
    "Investor Tier",
    "Analyst Tier",
}


# ─────────────────────────────────────────────────────────────────
# Walker helpers
# ─────────────────────────────────────────────────────────────────
def replace_tbd(obj, counter):
    """Recursively replace '$TBD' (exact match) with None. Returns obj."""
    if isinstance(obj, dict):
        for k, v in list(obj.items()):
            if isinstance(v, str) and v.strip() == "$TBD":
                obj[k] = None
                counter[0] += 1
            else:
                replace_tbd(v, counter)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            if isinstance(v, str) and v.strip() == "$TBD":
                obj[i] = None
                counter[0] += 1
            else:
                replace_tbd(v, counter)
    return obj


# ─────────────────────────────────────────────────────────────────
# Cleaners
# ─────────────────────────────────────────────────────────────────
def clean_diffbot_enrichment():
    path = DATA_DIR / "diffbot_enrichment_raw.json"
    if not path.exists():
        log.info("diffbot_enrichment_raw.json not found — skipping")
        return False
    try:
        data = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        log.error(f"diffbot_enrichment_raw.json: JSON parse error: {e}")
        return False

    # Already an uninitialized placeholder? leave alone
    if isinstance(data, dict) and data.get("status") == "uninitialized":
        log.info("diffbot_enrichment_raw.json: already uninitialized — skipping")
        return False

    # Detect test/tier-label pollution
    if isinstance(data, list):
        polluted = any(
            isinstance(item, dict) and (item.get("name") in DIFFBOT_TEST_MARKERS)
            for item in data
        )
    else:
        polluted = False

    if not polluted:
        log.info("diffbot_enrichment_raw.json: no tier-label test data — leaving as-is")
        return False

    reset = {
        "status": "uninitialized",
        "data": [],
        "reset_at": datetime.now().isoformat(),
        "reason": "Tier-label / test entries detected — reset for a clean enrichment run."
    }
    path.write_text(json.dumps(reset, indent=2))
    log.warning("diffbot_enrichment_raw.json: reset to uninitialized state")
    return True


# ─────────────────────────────────────────────────────────────────
# Main
# ─────────────────────────────────────────────────────────────────
def main():
    log.info("=" * 60)
    log.info("Clean Stale Data")
    log.info("=" * 60)
    log.info(f"Data directory: {DATA_DIR}")
    log.info("=" * 60)

    changes = 0
    diffbot_reset = clean_diffbot_enrichment()
    if diffbot_reset:
        changes += 1

    log.info("=" * 60)
    if changes:
        log.info(f"Cleaned {changes} file(s). diffbot reset: {diffbot_reset}.")
    else:
        log.info("No changes — everything already clean.")
    log.info("=" * 60)
    return 0


if __name__ == "__main__":
    sys.exit(main())
