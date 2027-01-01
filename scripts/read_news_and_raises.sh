#!/usr/bin/env bash
# Read the news and the raises, then rebuild what shows them. Used by .github/workflows/news-and-raises.yml.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/aggregate_news.js
python3 scripts/fetch_deals.py
python3 scripts/lookback_new_companies.py --limit 60 || echo "::warning::the look-back for new companies failed"
python3 scripts/calc_funding_tracker.py
python3 scripts/merge_data.py
node scripts/build_rounds.js
node scripts/build_fund_moves.js
python3 scripts/build_wire.py
node scripts/build_nav_counts.js
node scripts/build_front_page.js
rm -f data/basket_prices_auto.json
node --check data.js
python3 scripts/validate_data_quality.py
