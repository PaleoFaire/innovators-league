#!/usr/bin/env python3
"""
Stock Price Fetcher for The Innovators League
Fetches real-time stock prices for public companies in our database.
Uses Yahoo Finance (free, no API key required).

Coverage: the PUBLIC_COMPANIES list below.

Market caps come from yfinance (Yahoo's chart endpoint no longer returns
them, and the bare quoteSummary/v6 endpoints now refuse unauthenticated
calls). marketCapRaw is always in US dollars, because the site and
calc_valuation_benchmarks.py treat it as dollars; non-USD listings also
carry marketCapLocal + marketCapCurrency.
"""

import json
import requests
import re
from datetime import datetime
from pathlib import Path
import time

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

# Public companies from MASTER_COMPANY_LIST with tickers
PUBLIC_COMPANIES = [
    # Defense & Space
    ("Palantir", "PLTR"),
    ("Rocket Lab", "RKLB"),
    ("Joby Aviation", "JOBY"),
    ("Archer Aviation", "ACHR"),
    ("Planet Labs", "PL"),
    ("Intuitive Machines", "LUNR"),
    ("AST SpaceMobile", "ASTS"),
    ("Satellogic", "SATL"),

    # Nuclear & Energy
    ("Oklo", "OKLO"),
    ("QuantumScape", "QS"),

    # Quantum Computing
    ("IonQ", "IONQ"),
    ("Rigetti Computing", "RGTI"),
    ("D-Wave Quantum", "QBTS"),

    # Biotech
    ("Recursion Pharmaceuticals", "RXRX"),
    ("Tempus AI", "TEM"),

    # Transportation
    ("Rivian", "RIVN"),

    # Chips & Semiconductors
    ("Astera Labs", "ALAB"),

    # Major Tech (for context/comparison)
    ("NVIDIA", "NVDA"),
    ("AMD", "AMD"),
    # Public companies - New additions
    ("Aurora Innovation", "AUR"),
    ("T1 Energy", "TE"),  # formerly FREYR Battery (FREY)
    ("LanzaTech", "LNZA"),
    ("Nano Nuclear Energy", "NNE"),
    ("NuScale Power", "SMR"),
    ("Solid Power", "SLDP"),
    ("Vertical Aerospace", "EVTL"),
    ("Firefly Aerospace", "FLY"),  # ASTR was Astra Space, not Firefly
    # International tickers (Yahoo Finance format)
    ("Astroscale", "ASRHF"),
    ("DroneShield", "DRSHF"),
    ("Oxford Nanopore Technologies", "ONT.L"),
    ("Rainbow Robotics", "277810.KQ"),
    ("ideaForge", "IDEAFORGE.NS"),
    ("ispace", "9348.T"),

    ("Tesla", "TSLA"),
]

# OTC lines whose Yahoo record has no share count: take market cap from the
# primary listing (prices still come from the USD OTC line).
PRIMARY_LISTING = {
    "ASRHF": "186A.T",   # Astroscale, Tokyo
    "DRSHF": "DRO.AX",   # DroneShield, ASX
}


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


def fetch_yahoo_quote(ticker):
    """Fetch stock quote from Yahoo Finance."""
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker}"

    headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
    }

    params = {
        "interval": "1d",
        "range": "5d"  # Get 5 days for sparkline data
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

            # Current price and the PRIOR SESSION's close. The chart meta has
            # no previousClose for range=5d; its chartPreviousClose is the close
            # before the 5-day window, which turned "daily change" into a
            # five-day change.
            current_price = meta.get("regularMarketPrice", 0)
            previous_close = (fundamentals.get("previousClose") or meta.get("previousClose")
                              or meta.get("chartPreviousClose") or current_price)

            # Calculate change
            change = current_price - previous_close
            change_percent = (change / previous_close * 100) if previous_close else 0

            # Get close prices for sparkline (last 5 days)
            closes = indicators.get("close", [])
            sparkline = [c for c in closes if c is not None][-5:]

            # Market cap: chart meta stopped carrying it, so take yfinance's
            # figure (from the primary listing for OTC lines that lack one)
            # and convert it to US dollars.
            cap_src = fetch_yahoo_fundamentals(PRIMARY_LISTING[ticker], headers) if ticker in PRIMARY_LISTING else fundamentals
            local_cap = meta.get("marketCap") or cap_src.get("marketCap") or 0
            local_cur = cap_src.get("marketCapCurrency") or meta.get("currency") or "USD"
            rate = usd_rate(local_cur) if local_cap else None
            market_cap = round(local_cap * rate) if (local_cap and rate) else 0
            market_cap_str = fmt_usd(market_cap)
            extra = {}
            if local_cap and _MAJOR_UNIT.get(local_cur, local_cur) != "USD":
                extra = {"marketCapLocal": local_cap, "marketCapCurrency": _MAJOR_UNIT.get(local_cur, local_cur)}

            return {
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

    for company_name, ticker in PUBLIC_COMPANIES:
        print(f"  Fetching: {ticker} ({company_name})...")
        quote = fetch_yahoo_quote(ticker)

        if quote:
            stocks[ticker] = {
                "company": company_name,
                "ticker": ticker,
                **quote,
                "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            }
            direction = "+" if quote["change"] >= 0 else ""
            print(f"    ${quote['price']} ({direction}{quote['changePercent']:.2f}%) - {quote['marketCap']}")
        else:
            print(f"    Failed to fetch")

        time.sleep(0.5)  # Rate limiting

    return stocks


def calculate_portfolio_stats(stocks):
    """Calculate aggregate portfolio statistics."""
    total_market_cap = sum(s.get("marketCapRaw", 0) for s in stocks.values())

    # Sector performance (manual mapping)
    sector_map = {
        "PLTR": "ai", "RKLB": "space", "JOBY": "autonomous", "ACHR": "autonomous",
        "PL": "space", "LUNR": "space", "ASTS": "space", "SATL": "space",
        "OKLO": "nuclear", "QS": "climate",
        "IONQ": "quantum", "RGTI": "quantum", "QBTS": "quantum",
        "RXRX": "biotech", "TEM": "biotech",
        "RIVN": "transportation", "ALAB": "chips",
        "NVDA": "chips", "AMD": "chips", "TSLA": "transportation",
        "AUR": "autonomous", "TE": "climate", "LNZA": "climate",
        "NNE": "nuclear", "SMR": "nuclear", "SLDP": "climate", "EVTL": "autonomous",
        "FLY": "space", "ASRHF": "space", "DRSHF": "autonomous",
        "ONT.L": "biotech", "277810.KQ": "autonomous", "IDEAFORGE.NS": "autonomous",
        "9348.T": "space"
    }

    sector_performance = {}
    for ticker, data in stocks.items():
        sector = sector_map.get(ticker, "other")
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
    print(f"Public companies: {len(PUBLIC_COMPANIES)}")
    print(f"Date: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    # Fetch all stocks
    stocks = fetch_all_stocks()
    print(f"\n{'='*60}")
    print(f"Successfully fetched: {len(stocks)} stocks")
    print(f"{'='*60}")

    # Calculate portfolio stats
    stats = calculate_portfolio_stats(stocks)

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
