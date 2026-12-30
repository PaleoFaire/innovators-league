#!/usr/bin/env python3
"""
Stock Price Fetcher for The Innovators League
Fetches real-time stock prices for public companies in our database.
Uses Yahoo Finance (free, no API key required).

Coverage: every record in data.js with a ticker, plus the few names in ALSO.

Market caps come from yfinance (Yahoo's chart endpoint no longer returns
them, and the bare quoteSummary/v6 endpoints now refuse unauthenticated
calls). marketCapRaw is always in US dollars, because the site and
calc_valuation_benchmarks.py treat it as dollars; non-USD listings also
carry marketCapLocal + marketCapCurrency.
"""

import json
import requests
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

from sec_companies import records, same_company

# yfinance handles the Yahoo Finance crumb-auth that the bare quoteSummary
# endpoint now requires. If it isn't installed, fundamentals fetching
# silently returns empty dicts (price-only mode still works).
try:
    import yfinance as yf
    _YFINANCE_AVAILABLE = True
except ImportError:
    yf = None
    _YFINANCE_AVAILABLE = False
    print("⚠ yfinance not installed — fundamentals will be skipped. Install with: pip install yfinance")

# Firms outside the database that the comparison tables show beside ours.
ALSO = [
    ("NVIDIA", "NVDA", "Chips & Semiconductors"),
    ("AMD", "AMD", "Chips & Semiconductors"),
    ("Tesla", "TSLA", "Transportation"),
    ("Rivian", "RIVN", "Transportation"),
    ("Tempus AI", "TEM", "Biotech & Health"),
    ("Rainbow Robotics", "277810.KQ", "Robotics & Manufacturing"),
]
# How Yahoo writes a ticker from each exchange outside America.
SUFFIX = {"TSE": ".T", "KOSDAQ": ".KQ", "KRX": ".KS", "ASX": ".AX", "HEL": ".HE", "Nasdaq First North Helsinki": ".HE",
          "FRA": ".F", "WSE": ".WA", "PSE": ".PR", "TWSE": ".TW", "NSE": ".NS", "BSE": ".BO", "ADX": ".AE",
          "TSX": ".TO", "TSXV": ".V", "HKEX": ".HK", "LSE": ".L"}
TYPED = {symbol for _, symbol, _ in ALSO}   # chosen by hand, so Yahoo's name for them needs no check


def yahoo_symbol(ticker):
    """"NASDAQ:IONQ" -> "IONQ", "TSE:186A" -> "186A.T"; "ONT.L" is already Yahoo's."""
    exchange, _, symbol = ticker.rpartition(":")
    return (symbol.zfill(4) if exchange == "HKEX" else symbol) + SUFFIX.get(exchange, "")


def companies(text=None):
    """[(name, Yahoo symbol, sector)] for every listed company in data.js, then ALSO."""
    return [(name, yahoo_symbol(c["ticker"]), c["sector"]) for name, c in records(text).items() if c["ticker"]] + ALSO


def fetch_yahoo_fundamentals(ticker, headers):
    """Fetch financial fundamentals (P/S, P/E, revenue, margins) from Yahoo Finance.

    Uses yfinance, which handles the Yahoo Finance crumb-auth that the bare
    quoteSummary endpoint now requires. The `headers` argument is unused
    (yfinance manages its own session) but kept for backward compatibility.

    Returns a dict with keys (each may be None if Yahoo lacks data):
      trailingPE, forwardPE, priceToSalesTTM, enterpriseToRevenue,
      enterpriseToEbitda, revenueTTM, revenueGrowthYoY, grossMarginsTTM,
      operatingMarginsTTM, ebitdaTTM
    """
    if not _YFINANCE_AVAILABLE:
        return {}
    out = {}
    try:
        info = yf.Ticker(ticker).info
        if not info or len(info) < 5:
            return out

        def num(field):
            v = info.get(field)
            return v if isinstance(v, (int, float)) and v != 0 else None

        out["trailingPE"] = num("trailingPE")
        out["forwardPE"] = num("forwardPE")
        out["priceToSalesTTM"] = num("priceToSalesTrailing12Months")
        out["enterpriseToRevenue"] = num("enterpriseToRevenue")
        out["enterpriseToEbitda"] = num("enterpriseToEbitda")
        out["revenueTTM"] = num("totalRevenue")
        out["revenueGrowthYoY"] = num("revenueGrowth")
        out["grossMarginsTTM"] = num("grossMargins")
        out["operatingMarginsTTM"] = num("operatingMargins")
        out["ebitdaTTM"] = num("ebitda")
        # Market cap in the listing currency (all share classes). Yahoo quotes
        # LSE prices in pence (GBp) but reports their market caps in pounds.
        out["marketCap"] = num("marketCap")
        out["marketCapCurrency"] = info.get("currency")
        out["yahooName"] = info.get("longName") or info.get("shortName")
        out["previousClose"] = num("regularMarketPreviousClose") or num("previousClose")
        out["fundamentalsSource"] = "Yahoo Finance · yfinance.info"
    except Exception as e:
        print(f"  {ticker} fundamentals: Error - {e}")
    return out


_FX_CACHE = {"USD": 1.0}
# Yahoo minor-unit currency codes -> the major unit their market caps are reported in
_MAJOR_UNIT = {"GBp": "GBP", "GBX": "GBP", "ZAc": "ZAR", "ILA": "ILS"}


def usd_rate(currency):
    """US dollars per one unit of `currency` (None if unavailable)."""
    cur = _MAJOR_UNIT.get(currency, currency or "USD")
    if cur in _FX_CACHE:
        return _FX_CACHE[cur]
    rate = None
    if _YFINANCE_AVAILABLE:
        try:
            rate = yf.Ticker(f"{cur}USD=X").fast_info.last_price
        except Exception as e:
            print(f"  FX {cur}: Error - {e}")
    _FX_CACHE[cur] = rate
    return rate


def fmt_usd(value):
    if value >= 1e12:
        return f"${value/1e12:.2f}T"
    if value >= 1e9:
        return f"${value/1e9:.1f}B"
    if value >= 1e6:
        return f"${value/1e6:.1f}M"
    return "N/A"


def past_year(days):
    """What a year of closes says. `days` is [(date, close)], oldest first.

    thisYear       change since the last close of the year before, in percent
    oneYear        change over twelve months
    sinceListing   for a share that started trading within the year, the change since its first close, with firstTraded
    weeks          one close a week, for the small chart
    """
    if len(days) < 2:
        return {}
    (first, start), (last, now) = days[0], days[-1]
    change = lambda then: round((now / then - 1) * 100, 1)
    before = [close for day, close in days if day.year < last.year]
    whole = (last - first).days >= 355
    return {
        **({"thisYear": change(before[-1])} if before and (whole or before[-1] != start) else {}),
        **({"oneYear": change(start)} if whole else {"sinceListing": change(start), "firstTraded": first.isoformat()}),
        "weeks": [float(f"{close:.4g}") for _, close in days[::-5][::-1]],
    }


def fetch_yahoo_quote(ticker):
    """Fetch stock quote from Yahoo Finance."""
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker}"

    headers = {"User-Agent": "Mozilla/5.0 (compatible; research-reader/1.0)"}

    params = {
        "interval": "1d",
        "range": "1y"
    }

    try:
        response = requests.get(url, headers=headers, params=params, timeout=10)
        if response.status_code == 200:
            data = response.json()

            result = data.get("chart", {}).get("result", [])
            if not result:
                return None

            quote = result[0]
            meta = quote.get("meta", {})
            indicators = quote.get("indicators", {}).get("quote", [{}])[0]

            # Fundamentals (P/S, P/E, EV/Revenue, revenue growth, gross margins),
            # market cap and previous close, via yfinance. Every field is
            # optional — if Yahoo doesn't return it, the field is None and the
            # UI labels it "n/a" rather than fabricating zero.
            fundamentals = fetch_yahoo_fundamentals(ticker, headers)

            offset = meta.get("gmtoffset", 0)
            days = [(datetime.fromtimestamp(stamp + offset, timezone.utc).date(), close)
                    for stamp, close in zip(quote.get("timestamp") or [], indicators.get("close", [])) if close]

            # Current price and the PRIOR SESSION's close. The chart's own
            # chartPreviousClose is the close before the whole period, so it is
            # never the day before.
            current_price = meta.get("regularMarketPrice", 0)
            previous_close = (fundamentals.get("previousClose") or meta.get("previousClose")
                              or (days[-2][1] if len(days) > 1 else current_price))

            # Calculate change
            change = current_price - previous_close
            change_percent = (change / previous_close * 100) if previous_close else 0

            # Get close prices for sparkline (last 5 days)
            sparkline = [close for _, close in days][-5:]

            # Market cap: chart meta stopped carrying it, so take yfinance's
            # figure and convert it to US dollars.
            local_cap = meta.get("marketCap") or fundamentals.get("marketCap") or 0
            local_cur = fundamentals.get("marketCapCurrency") or meta.get("currency") or "USD"
            rate = usd_rate(local_cur) if local_cap else None
            market_cap = round(local_cap * rate) if (local_cap and rate) else 0
            market_cap_str = fmt_usd(market_cap)
            extra = {}
            if local_cap and _MAJOR_UNIT.get(local_cur, local_cur) != "USD":
                extra = {"marketCapLocal": local_cap, "marketCapCurrency": _MAJOR_UNIT.get(local_cur, local_cur)}

            return {
                "yahooName": fundamentals.get("yahooName") or meta.get("longName") or meta.get("shortName") or "",
                "priceDate": datetime.fromtimestamp(meta.get("regularMarketTime", 0) + meta.get("gmtoffset", 0), timezone.utc).strftime("%Y-%m-%d"),
                "price": round(current_price, 2),
                "previousClose": round(previous_close, 2),
                "change": round(change, 2),
                "changePercent": round(change_percent, 2),
                "marketCap": market_cap_str,
                "marketCapRaw": market_cap,
                **extra,
                "volume": meta.get("regularMarketVolume", 0),
                "dayHigh": meta.get("regularMarketDayHigh", 0),
                "dayLow": meta.get("regularMarketDayLow", 0),
                "fiftyTwoWeekHigh": meta.get("fiftyTwoWeekHigh", 0),
                "fiftyTwoWeekLow": meta.get("fiftyTwoWeekLow", 0),
                "sparkline": sparkline,
                **past_year(days),
                "currency": meta.get("currency", "USD"),
                "exchange": meta.get("exchangeName", ""),
                # Fundamentals (may be None if Yahoo doesn't expose for ticker)
                "trailingPE": fundamentals.get("trailingPE"),
                "forwardPE": fundamentals.get("forwardPE"),
                "priceToSalesTTM": fundamentals.get("priceToSalesTTM"),
                "enterpriseToRevenue": fundamentals.get("enterpriseToRevenue"),
                "enterpriseToEbitda": fundamentals.get("enterpriseToEbitda"),
                "revenueTTM": fundamentals.get("revenueTTM"),
                "revenueGrowthYoY": fundamentals.get("revenueGrowthYoY"),
                "grossMarginsTTM": fundamentals.get("grossMarginsTTM"),
                "operatingMarginsTTM": fundamentals.get("operatingMarginsTTM"),
                "ebitdaTTM": fundamentals.get("ebitdaTTM"),
                "fundamentalsSource": fundamentals.get("fundamentalsSource"),
            }
        else:
            print(f"  {ticker}: HTTP {response.status_code}")
            return None
    except Exception as e:
        print(f"  {ticker}: Error - {e}")
        return None


def fetch_all_stocks():
    """Fetch stock data for all public companies."""
    stocks = {}

    print(f"\n{'='*60}")
    print("Fetching stock prices...")
    print(f"{'='*60}")

    listed = companies()
    with ThreadPoolExecutor(4) as pool:
        quotes = list(pool.map(lambda row: fetch_yahoo_quote(row[1]), listed))
    for (company_name, ticker, sector), quote in zip(listed, quotes):
        if not quote:
            print(f"  {ticker} ({company_name}): no answer")
            continue
        yahoo_name = quote.pop("yahooName")
        if yahoo_name and ticker not in TYPED and not same_company(company_name, yahoo_name):
            print(f"  {ticker} ({company_name}): Yahoo has it as {yahoo_name}, so it is left out")
            continue
        stocks[ticker] = {
            "company": company_name,
            "ticker": ticker,
            "sector": sector,
            **quote,
            "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }
        print(f"  {ticker} ({company_name}): {quote['price']} {quote['currency']} ({quote['changePercent']:+.2f}%), {quote['marketCap']}")

    return stocks


def calculate_portfolio_stats(stocks):
    """Calculate aggregate portfolio statistics."""
    total_market_cap = sum(s.get("marketCapRaw", 0) for s in stocks.values())

    sector_performance = {}
    for ticker, data in stocks.items():
        sector = data.get("sector") or "other"
        if sector not in sector_performance:
            sector_performance[sector] = {"gainers": 0, "losers": 0, "avg_change": 0, "count": 0}
        sector_performance[sector]["count"] += 1
        sector_performance[sector]["avg_change"] += data.get("changePercent", 0)
        if data.get("changePercent", 0) >= 0:
            sector_performance[sector]["gainers"] += 1
        else:
            sector_performance[sector]["losers"] += 1

    for sector in sector_performance:
        if sector_performance[sector]["count"] > 0:
            sector_performance[sector]["avg_change"] /= sector_performance[sector]["count"]
            sector_performance[sector]["avg_change"] = round(sector_performance[sector]["avg_change"], 2)

    # Top gainers and losers
    sorted_stocks = sorted(stocks.items(), key=lambda x: x[1].get("changePercent", 0), reverse=True)
    top_gainers = [(t, d["company"], d["changePercent"]) for t, d in sorted_stocks[:5]]
    top_losers = [(t, d["company"], d["changePercent"]) for t, d in sorted_stocks[-5:]]

    return {
        "totalMarketCap": f"${total_market_cap/1e12:.2f}T" if total_market_cap >= 1e12 else f"${total_market_cap/1e9:.1f}B",
        "companiesTracked": len(stocks),
        "sectorPerformance": sector_performance,
        "topGainers": top_gainers,
        "topLosers": top_losers,
        "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }


def save_to_json(data, filename):
    """Save data to JSON file."""
    output_path = Path(__file__).parent.parent / "data" / filename
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "w") as f:
        json.dump(data, f, indent=2)

    print(f"Saved to {output_path}")


def fetch_market():
    """The S&P 500 over the same year, to set the companies against."""
    quote = fetch_yahoo_quote("^GSPC")
    return {key: quote[key] for key in ("priceDate", "thisYear", "oneYear", "weeks") if key in quote} if quote else None


def generate_js_snippet(stocks, stats):
    """Generate JavaScript code snippet for the website."""
    js_output = f"""// Auto-generated stock price data for The Innovators League
// Last updated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S UTC')}
// Companies tracked: {len(stocks)}

const STOCK_PRICES = {json.dumps(stocks, indent=2)};

const STOCK_STATS = {json.dumps(stats, indent=2)};
"""

    output_path = Path(__file__).parent.parent / "data" / "stocks_auto.js"
    with open(output_path, "w") as f:
        f.write(js_output)

    print(f"Generated JS snippet at {output_path}")


def main():
    print("=" * 60)
    print("Stock Price Fetcher for The Innovators League")
    print("=" * 60)
    print(f"Date: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    # Fetch all stocks
    stocks = fetch_all_stocks()
    print(f"\n{'='*60}")
    print(f"Successfully fetched: {len(stocks)} stocks")
    print(f"{'='*60}")

    # Calculate portfolio stats
    stats = calculate_portfolio_stats(stocks)
    stats["sp500"] = fetch_market()

    # Save data
    save_to_json(stocks, "stocks_raw.json")
    save_to_json(stats, "stocks_stats.json")

    # Generate JS snippet
    generate_js_snippet(stocks, stats)

    print("\n" + "=" * 60)
    print("Done!")
    print("=" * 60)

    # Summary
    print(f"\nPortfolio Overview:")
    print(f"  Total Market Cap: {stats['totalMarketCap']}")
    print(f"  Companies: {stats['companiesTracked']}")

    print(f"\nTop Gainers:")
    for ticker, company, change in stats['topGainers']:
        print(f"  {ticker} ({company}): +{change:.2f}%")

    print(f"\nTop Losers:")
    for ticker, company, change in stats['topLosers']:
        print(f"  {ticker} ({company}): {change:.2f}%")


if __name__ == "__main__":
    main()
