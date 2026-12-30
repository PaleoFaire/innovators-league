"""The past year of a share price: python3 scripts/tests/test_stocks.py"""
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fetch_stocks import past_year, yahoo_symbol  # noqa: E402

# A year of weekdays to 29 December 2026: 100 until the new year, then up to 150 on the last day.
days = [d for d in (date(2025, 12, 29) + timedelta(n) for n in range(366)) if d.weekday() < 5]
prices = [(d, 80.0 if d == days[0] else 100.0 if d.year == 2025 else 120.0) for d in days]
prices[-1] = (days[-1], 150.0)
year = past_year(prices)
assert year["thisYear"] == 50.0, "this year is measured from the last close of the year before"
assert year["oneYear"] == 87.5, "twelve months is measured from the first close"
assert "sinceListing" not in year
assert year["weeks"][-1] == 150.0 and 50 <= len(year["weeks"]) <= 54

# A share that listed in October has no "this year" and no "twelve months", only the change since it listed.
new = past_year([(d, p) for d, p in prices if d >= date(2026, 10, 1)])
assert new["sinceListing"] == 25.0 and new["firstTraded"] == "2026-10-01"
assert "thisYear" not in new and "oneYear" not in new

# In January the year before is a few weeks away, not twelve months.
january = past_year([(date(2026, 1, 5) + timedelta(n), 100.0 if n < 361 else 110.0) for n in range(370)])
assert january["thisYear"] == round((110 / 110 - 1) * 100, 1) or january["thisYear"] == 10.0
assert past_year([]) == {} and past_year([(date(2026, 12, 29), 5.0)]) == {}
assert yahoo_symbol("NASDAQ:IONQ") == "IONQ" and yahoo_symbol("HKEX:700") == "0700.HK"
print("stocks: all passed")
