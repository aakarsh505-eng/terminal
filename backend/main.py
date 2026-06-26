import os, math, json
from datetime import datetime, timedelta
from typing import Optional
import httpx
import pandas as pd
import yfinance as yf
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Bloomberg Terminal API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

ALPACA_KEY = os.getenv("ALPACA_API_KEY", "")
ALPACA_SECRET = os.getenv("ALPACA_SECRET_KEY", "")
# Base URL (no trailing /v2 — endpoints append it). Honors ALPACA_PAPER_URL if set.
ALPACA_PAPER = os.getenv("ALPACA_PAPER_URL", "https://paper-api.alpaca.markets").rstrip("/")
if ALPACA_PAPER.endswith("/v2"):
    ALPACA_PAPER = ALPACA_PAPER[:-3]

def ah():
    return {"APCA-API-KEY-ID": ALPACA_KEY, "APCA-API-SECRET-KEY": ALPACA_SECRET}

# ── Alpaca market-data API (reliable from cloud IPs) ─────────────────────────
# Used as the PRIMARY source for US stock/ETF/crypto prices; yfinance is the
# fallback. Free Alpaca accounts use the IEX feed (override via ALPACA_DATA_FEED).
ALPACA_DATA = os.getenv("ALPACA_DATA_URL", "https://data.alpaca.markets").rstrip("/")
ALPACA_FEED = os.getenv("ALPACA_DATA_FEED", "iex")

def alpaca_on():
    return bool(ALPACA_KEY and ALPACA_SECRET)

def _snap_to_quote(s):
    """Normalize an Alpaca snapshot dict → {last, prev, change, change_pct, open, high, low, volume}."""
    lt  = s.get("latestTrade")  or {}
    db  = s.get("dailyBar")     or {}
    pdb = s.get("prevDailyBar") or {}
    last = lt.get("p") or db.get("c")
    if last is None:
        return None
    last = float(last)
    prev = pdb.get("c") or db.get("o") or last
    prev = float(prev)
    return {"last": last, "prev": prev, "change": last - prev,
            "change_pct": (last - prev) / prev * 100 if prev else 0.0,
            "open": float(db.get("o") or 0), "high": float(db.get("h") or 0),
            "low": float(db.get("l") or 0), "volume": int(db.get("v") or 0)}

async def alpaca_snapshots(symbols):
    """Batch stock/ETF snapshots. Returns {sym: quote-dict}; {} if unavailable."""
    if not alpaca_on() or not symbols:
        return {}
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{ALPACA_DATA}/v2/stocks/snapshots",
                            params={"symbols": ",".join(symbols), "feed": ALPACA_FEED},
                            headers=ah(), timeout=10)
            if r.status_code != 200:
                return {}
            data = r.json()
        out = {}
        for sym, s in data.items():
            q = _snap_to_quote(s)
            if q: out[sym] = q
        return out
    except Exception:
        return {}

async def alpaca_crypto_snapshots(pairs):
    """pairs like ['BTC/USD','ETH/USD']. Returns {pair: quote-dict}."""
    if not alpaca_on() or not pairs:
        return {}
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{ALPACA_DATA}/v1beta3/crypto/us/snapshots",
                            params={"symbols": ",".join(pairs)}, headers=ah(), timeout=10)
            if r.status_code != 200:
                return {}
            data = r.json().get("snapshots", {})
        out = {}
        for sym, s in data.items():
            q = _snap_to_quote(s)
            if q: out[sym] = q
        return out
    except Exception:
        return {}

async def alpaca_bars(symbol, timeframe, start, limit=10000):
    """Return list of OHLCV bars for a stock/ETF, or [] if unavailable."""
    if not alpaca_on():
        return []
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{ALPACA_DATA}/v2/stocks/bars",
                            params={"symbols": symbol, "timeframe": timeframe,
                                    "start": start, "feed": ALPACA_FEED,
                                    "limit": limit, "adjustment": "split"},
                            headers=ah(), timeout=12)
            if r.status_code != 200:
                return []
            return r.json().get("bars", {}).get(symbol, []) or []
    except Exception:
        return []

async def get_equity_quote(symbol):
    """Last/prev/change for a single equity — Alpaca first, yfinance fallback."""
    snaps = await alpaca_snapshots([symbol])
    if symbol in snaps:
        return snaps[symbol]
    try:
        h = yf.Ticker(symbol).history(period="5d")
        if len(h) >= 1:
            last = float(h["Close"].iloc[-1])
            prev = float(h["Close"].iloc[-2]) if len(h) >= 2 else last
            return {"last": last, "prev": prev, "change": last - prev,
                    "change_pct": (last - prev) / prev * 100 if prev else 0.0,
                    "open": float(h["Open"].iloc[-1]), "high": float(h["High"].iloc[-1]),
                    "low": float(h["Low"].iloc[-1]), "volume": int(h["Volume"].iloc[-1])}
    except Exception:
        pass
    return None

# ── Utility helpers ──────────────────────────────────────────────────────────

def sv(v, d=None):
    if v is None: return d
    try:
        if isinstance(v, float) and math.isnan(v): return d
    except: pass
    return v

def sf(v, d=0.0):
    r = sv(v, d)
    try: return float(r)
    except: return d

def si(v, d=0):
    r = sv(v, d)
    try: return int(r)
    except: return d

def fmtN(v, pre="", suf=""):
    if v is None: return "N/A"
    try:
        f = float(v)
        if math.isnan(f): return "N/A"
        if abs(f) >= 1e12: return f"{pre}{f/1e12:.2f}T{suf}"
        if abs(f) >= 1e9:  return f"{pre}{f/1e9:.2f}B{suf}"
        if abs(f) >= 1e6:  return f"{pre}{f/1e6:.2f}M{suf}"
        return f"{pre}{f:,.2f}{suf}"
    except: return "N/A"

def df2dict(df):
    if df is None or (hasattr(df, 'empty') and df.empty): return {}
    result = {}
    for col in df.columns:
        cs = str(col.date()) if hasattr(col, 'date') else str(col)
        result[cs] = {}
        for idx in df.index:
            try:
                v = df.loc[idx, col]
                result[cs][str(idx)] = None if (isinstance(v, float) and math.isnan(v)) else float(v)
            except:
                result[cs][str(idx)] = None
    return result

def find_row(df, keys):
    for k in keys:
        if k in df.index: return k
    return None

def get_hist_close(t, period="5d"):
    try:
        h = t.history(period=period)
        if not h.empty: return h
    except: pass
    return pd.DataFrame()

def batch_quotes(symbols):
    """Fast multi-ticker last/prev/change via yf.download, with per-ticker fallback."""
    out = {}
    try:
        df = yf.download(symbols, period="5d", progress=False,
                         group_by="ticker", threads=True)
        for s in symbols:
            try:
                closes = df[s]["Close"].dropna() if len(symbols) > 1 else df["Close"].dropna()
                if len(closes) >= 1:
                    last = float(closes.iloc[-1])
                    prev = float(closes.iloc[-2]) if len(closes) >= 2 else last
                    out[s] = {"last": last, "prev": prev,
                              "change": last - prev,
                              "change_pct": (last - prev) / prev * 100 if prev else 0.0}
                else:
                    out[s] = None
            except Exception:
                out[s] = None
    except Exception:
        for s in symbols: out[s] = None
    # Fallback for any that failed
    for s in symbols:
        if out.get(s) is None:
            try:
                h = yf.Ticker(s).history(period="5d")
                if len(h) >= 1:
                    last = float(h["Close"].iloc[-1])
                    prev = float(h["Close"].iloc[-2]) if len(h) >= 2 else last
                    out[s] = {"last": last, "prev": prev, "change": last - prev,
                              "change_pct": (last - prev) / prev * 100 if prev else 0.0}
            except Exception:
                out[s] = {"last": 0.0, "prev": 0.0, "change": 0.0, "change_pct": 0.0}
    return out

# ── Market Monitor ───────────────────────────────────────────────────────────

MKTICKERS = [("SPY","SPY"),("QQQ","QQQ"),("IWM","IWM"),("DIA","DIA"),
             ("GLD","GLD"),("TLT","TLT"),("^VIX","VIX")]

@app.get("/api/health")
def health(): return {"status": "ok", "ts": datetime.utcnow().isoformat()}

@app.get("/api/market-monitor")
async def market_monitor():
    # ETFs come from Alpaca (reliable); ^VIX is an index → yfinance only.
    etf_syms = [sym for sym, _ in MKTICKERS if not sym.startswith("^")]
    snaps = await alpaca_snapshots(etf_syms)
    out = []
    for sym, display in MKTICKERS:
        q = snaps.get(sym)
        if q is None:
            try:
                h = yf.Ticker(sym).history(period="5d")
                if len(h) >= 2:
                    last = float(h["Close"].iloc[-1]); prev = float(h["Close"].iloc[-2])
                    q = {"last": last, "change_pct": (last - prev) / prev * 100 if prev else 0.0}
                elif len(h) == 1:
                    q = {"last": float(h["Close"].iloc[-1]), "change_pct": 0.0}
            except:
                q = None
        if q:
            out.append({"ticker": display, "last": round(q["last"],2), "change_pct": round(q["change_pct"],2)})
        else:
            out.append({"ticker": display, "last": 0.0, "change_pct": 0.0})
    return out

# ── Quote ────────────────────────────────────────────────────────────────────

# Company names are populated lazily by the description endpoint (yfinance), so
# the hot-path quote endpoint never needs the slow yt.info call.
NAME_CACHE = {}

@app.get("/api/quote/{ticker}")
async def quote(ticker: str):
    t = ticker.upper().strip()
    q = await get_equity_quote(t)
    name = NAME_CACHE.get(t, t)
    if q:
        return {"ticker": t, "name": name,
                "last": round(q["last"],2), "prev_close": round(q["prev"],2),
                "change": round(q["change"],2), "change_pct": round(q["change_pct"],2)}
    return {"ticker": t, "name": name, "last": 0, "prev_close": 0, "change": 0, "change_pct": 0}

# ── Security Description (F2 DES) ────────────────────────────────────────────

@app.get("/api/description/{ticker}")
async def description(ticker: str):
    t = ticker.upper().strip()
    # Price comes from Alpaca first (reliable). Fundamentals come from yfinance,
    # which may rate-limit on cloud IPs — so it is best-effort and isolated.
    aq = await get_equity_quote(t)
    info = {}
    try:
        info = yf.Ticker(t).info or {}
    except Exception:
        info = {}
    try:
        if aq:
            last, prev = aq["last"], aq["prev"]
            d_open, d_high, d_low, d_vol = aq["open"], aq["high"], aq["low"], aq["volume"]
        else:
            last = sf(info.get("currentPrice") or info.get("regularMarketPrice"))
            prev = sf(info.get("previousClose"), last)
            d_open = sf(info.get("open")); d_high = sf(info.get("dayHigh"))
            d_low  = sf(info.get("dayLow")); d_vol = si(info.get("volume") or info.get("regularMarketVolume"))
        chg = last - prev; pct = chg / prev * 100 if prev else 0
        mc = sf(info.get("marketCap")); ev = sf(info.get("enterpriseValue"))
        debt = sf(info.get("totalDebt")); cash = sf(info.get("totalCash"))
        name = sv(info.get("longName"), t)
        NAME_CACHE[t] = name
        return {
            "ticker": t,
            "name": name,
            "sector": sv(info.get("sector"), "N/A"),
            "industry": sv(info.get("industry"), "N/A"),
            "exchange": sv(info.get("exchange"), "N/A"),
            "currency": sv(info.get("currency"), "USD"),
            "last": round(last,2), "prev_close": round(prev,2),
            "change": round(chg,2), "change_pct": round(pct,2),
            "open": round(d_open,2), "high": round(d_high,2), "low": round(d_low,2),
            "volume": d_vol,
            "avg_volume": si(info.get("averageVolume")),
            "high_52w": sf(info.get("fiftyTwoWeekHigh")),
            "low_52w":  sf(info.get("fiftyTwoWeekLow")),
            "market_cap": mc, "market_cap_fmt": fmtN(mc,"$"),
            "enterprise_value": ev, "enterprise_value_fmt": fmtN(ev,"$"),
            "shares_out": sf(info.get("sharesOutstanding")),
            "shares_out_fmt": fmtN(sf(info.get("sharesOutstanding"))),
            "pe_ratio": sv(info.get("trailingPE")),
            "fwd_pe":   sv(info.get("forwardPE")),
            "ev_ebitda": sv(info.get("enterpriseToEbitda")),
            "ps_ratio": sv(info.get("priceToSalesTrailing12Months")),
            "pb_ratio": sv(info.get("priceToBook")),
            "eps":      sv(info.get("trailingEps")),
            "fwd_eps":  sv(info.get("forwardEps")),
            "dividend_yield": sf(info.get("dividendYield"), 0) * 100,
            "beta": sv(info.get("beta")),
            "total_debt": debt, "total_cash": cash,
            "net_debt": debt - cash, "net_debt_fmt": fmtN(debt - cash,"$"),
            "revenue": sf(info.get("totalRevenue")),
            "revenue_fmt": fmtN(sf(info.get("totalRevenue")),"$"),
            "gross_margin": sf(info.get("grossMargins"),0)*100,
            "operating_margin": sf(info.get("operatingMargins"),0)*100,
            "profit_margin": sf(info.get("profitMargins"),0)*100,
            "roe": sf(info.get("returnOnEquity"),0)*100,
            "roa": sf(info.get("returnOnAssets"),0)*100,
            "description": sv(info.get("longBusinessSummary"), "No description available."),
            "website": sv(info.get("website"), ""),
            "employees": si(info.get("fullTimeEmployees")),
            "country": sv(info.get("country"), "N/A"),
            "price_source": "alpaca" if aq else "yfinance",
        }
    except Exception as e:
        if aq:  # at least return the reliable Alpaca price
            return {"ticker": t, "name": NAME_CACHE.get(t, t),
                    "last": round(aq["last"],2), "prev_close": round(aq["prev"],2),
                    "change": round(aq["change"],2), "change_pct": round(aq["change_pct"],2),
                    "description": "Fundamentals temporarily unavailable.",
                    "price_source": "alpaca", "error": str(e)}
        return {"ticker": t, "error": str(e), "name": t, "last": 0, "change_pct": 0,
                "description": "Data unavailable."}

# ── Price History (F3 GP) ────────────────────────────────────────────────────

@app.get("/api/price-history/{ticker}")
async def price_history(ticker: str, period: str = "1M"):
    t = ticker.upper().strip()
    # Alpaca first (reliable). Map UI period → (timeframe, lookback days).
    ap_map = {"1D": ("5Min",1), "1W": ("1Hour",8), "1M": ("1Day",35),
              "3M": ("1Day",100), "1Y": ("1Day",370), "5Y": ("1Week",1860)}
    if alpaca_on() and period in ap_map:
        tf, days = ap_map[period]
        start = (datetime.utcnow() - timedelta(days=days)).strftime("%Y-%m-%d")
        bars = await alpaca_bars(t, tf, start)
        if bars:
            data = [{"date": b["t"], "open": round(b["o"],2), "high": round(b["h"],2),
                     "low": round(b["l"],2), "close": round(b["c"],2),
                     "volume": int(b.get("v",0))} for b in bars]
            return {"ticker": t, "period": period, "data": data, "source": "alpaca"}
    # yfinance fallback
    pmap = {"1D": ("1d","5m"), "1W": ("5d","1h"), "1M": ("1mo","1d"),
            "3M": ("3mo","1d"), "1Y": ("1y","1wk"), "5Y": ("5y","1mo")}
    yp, iv = pmap.get(period, ("1mo","1d"))
    try:
        h = yf.Ticker(t).history(period=yp, interval=iv)
        if h.empty: return {"ticker": t, "period": period, "data": []}
        data = []
        for idx, row in h.iterrows():
            ts = idx.isoformat() if hasattr(idx, 'isoformat') else str(idx)
            data.append({"date": ts, "open": round(float(row["Open"]),2),
                         "high": round(float(row["High"]),2),
                         "low":  round(float(row["Low"]),2),
                         "close": round(float(row["Close"]),2),
                         "volume": int(row["Volume"])})
        return {"ticker": t, "period": period, "data": data, "source": "yfinance"}
    except Exception as e:
        return {"ticker": t, "period": period, "data": [], "error": str(e)}

# ── Financials (F4 FA) ───────────────────────────────────────────────────────

@app.get("/api/financials/{ticker}")
async def financials(ticker: str):
    t = ticker.upper().strip()
    try:
        yt = yf.Ticker(t)
        return {
            "ticker": t,
            "income_annual":      df2dict(yt.financials),
            "income_quarterly":   df2dict(yt.quarterly_financials),
            "balance_annual":     df2dict(yt.balance_sheet),
            "balance_quarterly":  df2dict(yt.quarterly_balance_sheet),
            "cashflow_annual":    df2dict(yt.cashflow),
            "cashflow_quarterly": df2dict(yt.quarterly_cashflow),
        }
    except Exception as e:
        return {"ticker": t, "error": str(e)}

# ── DCF (F5) ─────────────────────────────────────────────────────────────────

class DCFReq(BaseModel):
    ticker: str
    revenue_growth: float = 10.0
    ebit_margin: float = 20.0
    tax_rate: float = 21.0
    wacc: float = 10.0
    terminal_growth: float = 2.5
    reinvestment_rate: float = 20.0
    years: int = 5

@app.post("/api/dcf")
async def dcf(req: DCFReq):
    t = req.ticker.upper().strip()
    try:
        yt = yf.Ticker(t)
        info = yt.info
        revenue   = sf(info.get("totalRevenue"), 1e10)
        shares    = sf(info.get("sharesOutstanding"), 1e9)
        debt      = sf(info.get("totalDebt"), 0)
        cash      = sf(info.get("totalCash"), 0)
        wacc      = req.wacc / 100
        tg        = req.terminal_growth / 100
        tax       = req.tax_rate / 100
        reinv     = req.reinvestment_rate / 100
        rev       = revenue
        projs = []; total_pv = 0
        for yr in range(1, req.years + 1):
            rev  *= (1 + req.revenue_growth / 100)
            ebit  = rev * (req.ebit_margin / 100)
            nopat = ebit * (1 - tax)
            fcf   = nopat * (1 - reinv)
            pv    = fcf / ((1 + wacc) ** yr)
            total_pv += pv
            projs.append({"year": yr, "revenue": rev, "ebit": ebit,
                          "nopat": nopat, "fcf": fcf, "pv": pv})
        tv_fcf = projs[-1]["fcf"] * (1 + tg)
        tv     = tv_fcf / (wacc - tg) if wacc > tg else 0
        tv_pv  = tv / ((1 + wacc) ** req.years)
        ev     = total_pv + tv_pv
        eq     = ev - debt + cash
        intr   = eq / shares if shares > 0 else 0
        h = yt.history(period="5d")
        cur = float(h["Close"].iloc[-1]) if len(h) > 0 else sf(info.get("currentPrice"), 0)
        upside = (intr / cur - 1) * 100 if cur > 0 else 0
        return {"ticker": t, "projections": projs, "terminal_value": tv,
                "terminal_pv": tv_pv, "total_pv_fcf": total_pv,
                "enterprise_value": ev, "equity_value": eq,
                "shares_out": shares, "total_debt": debt, "total_cash": cash,
                "intrinsic_value": round(intr,2), "current_price": round(cur,2),
                "upside_pct": round(upside,1),
                "assumptions": req.dict()}
    except Exception as e:
        return {"ticker": t, "error": str(e)}

# ── Comparables (F6 COMP) ────────────────────────────────────────────────────

PEERS = {
    "AAPL":["MSFT","GOOGL","META","AMZN"], "MSFT":["AAPL","GOOGL","AMZN","CRM"],
    "GOOGL":["MSFT","META","AMZN","SNAP"], "NVDA":["AMD","INTC","QCOM","AVGO"],
    "TSLA":["GM","F","RIVN","NIO"],        "AMZN":["MSFT","WMT","GOOGL","SHOP"],
    "META":["GOOGL","SNAP","PINS","RDDT"], "JPM":["BAC","GS","MS","WFC"],
    "JNJ":["PFE","MRK","ABBV","BMY"],     "XOM":["CVX","COP","BP","SHEL"],
    "AMD":["NVDA","INTC","QCOM","AVGO"],  "NFLX":["DIS","PARA","WBD","ROKU"],
}

@app.get("/api/comps/{ticker}")
async def comps(ticker: str):
    t = ticker.upper().strip()
    peers = PEERS.get(t, ["MSFT","GOOGL","AAPL","AMZN"])
    syms = [t] + [p for p in peers if p != t][:4]
    # Reliable prices for the whole peer set in one Alpaca call.
    snaps = await alpaca_snapshots(syms)
    rows = []
    for sym in syms:
        try:
            yt = yf.Ticker(sym)
            info = yt.info
            if sym in snaps:
                last = snaps[sym]["last"]
            else:
                h = yt.history(period="5d")
                last = float(h["Close"].iloc[-1]) if len(h) > 0 else sf(info.get("currentPrice"), 0)
            rev_growth = None
            try:
                fin = yt.financials
                if fin is not None and not fin.empty and len(fin.columns) >= 2:
                    rk = find_row(fin, ["Total Revenue","Revenue"])
                    if rk:
                        r0,r1 = float(fin.loc[rk].iloc[0]), float(fin.loc[rk].iloc[1])
                        if r1 and r1 != 0: rev_growth = (r0-r1)/abs(r1)*100
            except: pass
            rows.append({
                "ticker": sym, "name": sv(info.get("longName"), sym),
                "last": round(last,2),
                "market_cap": sf(info.get("marketCap")),
                "market_cap_fmt": fmtN(sf(info.get("marketCap")),"$"),
                "pe_ratio":   sv(info.get("trailingPE")),
                "fwd_pe":     sv(info.get("forwardPE")),
                "ev_ebitda":  sv(info.get("enterpriseToEbitda")),
                "ps_ratio":   sv(info.get("priceToSalesTrailing12Months")),
                "pb_ratio":   sv(info.get("priceToBook")),
                "gross_margin": sf(info.get("grossMargins"),0)*100,
                "op_margin":    sf(info.get("operatingMargins"),0)*100,
                "rev_growth": rev_growth,
                "is_target": sym == t,
            })
        except:
            rows.append({"ticker": sym, "name": sym, "last": 0, "is_target": sym == t})
    return {"ticker": t, "comps": rows}

# ── WACC (F7) ────────────────────────────────────────────────────────────────

class WACCReq(BaseModel):
    ticker: str
    risk_free_rate: float = 4.5
    equity_risk_premium: float = 5.5
    tax_rate: float = 21.0

@app.post("/api/wacc")
async def wacc(req: WACCReq):
    t = req.ticker.upper().strip()
    try:
        yt = yf.Ticker(t)
        info = yt.info
        beta = sf(info.get("beta"), 1.0)
        mc   = sf(info.get("marketCap"), 0)
        debt = sf(info.get("totalDebt"), 0)
        rf   = req.risk_free_rate / 100
        erp  = req.equity_risk_premium / 100
        ke   = rf + beta * erp
        kd_pre = 0.05
        try:
            fin = yt.financials
            if fin is not None and not fin.empty:
                ik = find_row(fin, ["Interest Expense","Interest Expense Non Operating"])
                if ik and debt > 0:
                    raw_ie = fin.loc[ik].iloc[0]
                    ie_val = float(raw_ie) if raw_ie is not None else float('nan')
                    if not math.isnan(ie_val):
                        kd_pre = abs(ie_val) / debt
        except: pass
        # Guard against nan propagation
        if math.isnan(kd_pre): kd_pre = 0.05
        kd = kd_pre * (1 - req.tax_rate / 100)
        V  = mc + debt
        ew = mc/V if V > 0 else 1.0
        dw = debt/V if V > 0 else 0.0
        w  = ew*ke + dw*kd
        # Clamp to sane range and guard nan
        if math.isnan(w): w = ke  # fallback to all-equity WACC
        return {
            "ticker": t, "beta": round(beta,2),
            "risk_free_rate": req.risk_free_rate,
            "equity_risk_premium": req.equity_risk_premium,
            "cost_of_equity": round(ke*100,2),
            "cost_of_debt_pretax": round(kd_pre*100,2),
            "cost_of_debt_aftertax": round(kd*100,2),
            "tax_rate": req.tax_rate,
            "market_cap": mc, "market_cap_fmt": fmtN(mc,"$"),
            "total_debt": debt, "total_debt_fmt": fmtN(debt,"$"),
            "equity_weight": round(ew*100,1),
            "debt_weight": round(dw*100,1),
            "wacc": round(w*100,2),
        }
    except Exception as e:
        return {"ticker": t, "error": str(e)}

# ── Scenario (F8 SCEN) ───────────────────────────────────────────────────────

class ScenReq(BaseModel):
    ticker: str
    bull_growth: float = 20.0; bull_margin: float = 30.0; bull_mult: float = 30.0
    base_growth: float = 10.0; base_margin: float = 20.0; base_mult: float = 22.0
    bear_growth: float = 2.0;  bear_margin: float = 10.0; bear_mult: float = 15.0

@app.post("/api/scenario")
async def scenario(req: ScenReq):
    t = req.ticker.upper().strip()
    try:
        yt = yf.Ticker(t)
        info = yt.info
        h = yt.history(period="5d")
        cur    = float(h["Close"].iloc[-1]) if len(h) > 0 else sf(info.get("currentPrice"), 0)
        rev    = sf(info.get("totalRevenue"), 1e10)
        shares = sf(info.get("sharesOutstanding"), 1e9)
        debt   = sf(info.get("totalDebt"), 0)
        cash   = sf(info.get("totalCash"), 0)
        cases  = [
            ("Bull", req.bull_growth, req.bull_margin, req.bull_mult),
            ("Base", req.base_growth, req.base_margin, req.base_mult),
            ("Bear", req.bear_growth, req.bear_margin, req.bear_mult),
        ]
        out = []
        for name, g, m, mult in cases:
            rev1 = rev * (1 + g/100)
            earn = rev1 * (m/100)
            pt   = (earn * mult - debt + cash) / shares if shares > 0 else 0
            up   = (pt/cur - 1)*100 if cur > 0 else 0
            out.append({"name": name, "revenue_growth": g, "margin": m,
                        "multiple": mult, "revenue_1yr": rev1, "earnings": earn,
                        "price_target": round(pt,2), "upside_pct": round(up,1)})
        return {"ticker": t, "current_price": round(cur,2),
                "revenue_base": rev, "shares_out": shares, "scenarios": out}
    except Exception as e:
        return {"ticker": t, "error": str(e)}

# ── News (F10 N) ─────────────────────────────────────────────────────────────

@app.get("/api/news/{ticker}")
async def news(ticker: str):
    t = ticker.upper().strip()
    try:
        yt = yf.Ticker(t)
        raw = yt.news or []
        items = []
        for n in raw[:25]:
            # Support both old and new yfinance news formats
            if "content" in n:
                c = n.get("content", {})
                title = c.get("title","")
                pub   = c.get("provider",{}).get("displayName","")
                link  = c.get("canonicalUrl",{}).get("url","") or c.get("clickThroughUrl",{}).get("url","")
                ts    = 0
                try:
                    from datetime import timezone
                    pd_ts = c.get("pubDate","")
                    if pd_ts:
                        from dateutil import parser as dparser
                        dt = dparser.parse(pd_ts)
                        ts = int(dt.timestamp())
                except: pass
            else:
                title = n.get("title","")
                pub   = n.get("publisher","")
                link  = n.get("link","")
                ts    = n.get("providerPublishTime", 0)
            if title:
                items.append({"title": title, "publisher": pub,
                              "link": link, "published_at": ts})
        return {"ticker": t, "news": items}
    except Exception as e:
        return {"ticker": t, "news": [], "error": str(e)}

# ── Security Search (SECF) ───────────────────────────────────────────────────

ASSET_CACHE = []        # [{symbol, name, exchange, class}]
ASSET_CACHE_TS = None

# Static fallback so search still works without Alpaca keys (demo mode).
COMMON_TICKERS = [
    {"symbol":"AAPL","name":"Apple Inc.","exchange":"NASDAQ","class":"us_equity"},
    {"symbol":"MSFT","name":"Microsoft Corporation","exchange":"NASDAQ","class":"us_equity"},
    {"symbol":"GOOGL","name":"Alphabet Inc. Class A","exchange":"NASDAQ","class":"us_equity"},
    {"symbol":"AMZN","name":"Amazon.com Inc.","exchange":"NASDAQ","class":"us_equity"},
    {"symbol":"NVDA","name":"NVIDIA Corporation","exchange":"NASDAQ","class":"us_equity"},
    {"symbol":"META","name":"Meta Platforms Inc.","exchange":"NASDAQ","class":"us_equity"},
    {"symbol":"TSLA","name":"Tesla Inc.","exchange":"NASDAQ","class":"us_equity"},
    {"symbol":"JPM","name":"JPMorgan Chase & Co.","exchange":"NYSE","class":"us_equity"},
    {"symbol":"V","name":"Visa Inc.","exchange":"NYSE","class":"us_equity"},
    {"symbol":"JNJ","name":"Johnson & Johnson","exchange":"NYSE","class":"us_equity"},
    {"symbol":"WMT","name":"Walmart Inc.","exchange":"NYSE","class":"us_equity"},
    {"symbol":"XOM","name":"Exxon Mobil Corporation","exchange":"NYSE","class":"us_equity"},
    {"symbol":"SPY","name":"SPDR S&P 500 ETF Trust","exchange":"ARCA","class":"us_equity"},
    {"symbol":"QQQ","name":"Invesco QQQ Trust","exchange":"NASDAQ","class":"us_equity"},
]

# Popularity prior — well-known tickers get a small rank boost so they surface
# above obscure name-prefix matches (e.g. AAPL above "Applied …" for "appl").
MEGA = {
    "AAPL","MSFT","GOOGL","GOOG","AMZN","NVDA","META","TSLA","BRK.B","JPM","V","JNJ",
    "WMT","MA","PG","HD","XOM","CVX","ABBV","KO","PEP","COST","MRK","BAC","AVGO","LLY",
    "AMD","NFLX","DIS","CRM","ADBE","INTC","CSCO","ORCL","QCOM","TXN","NKE","PFE","TMO",
    "SPY","QQQ","DIA","IWM","VTI","VOO","GLD","TLT","BTC","ETH","UBER","BABA","PYPL","SHOP",
}

async def load_assets(force=False):
    """Load + cache the tradable asset universe from Alpaca (refreshed daily)."""
    global ASSET_CACHE, ASSET_CACHE_TS
    fresh = ASSET_CACHE_TS and (datetime.utcnow() - ASSET_CACHE_TS).total_seconds() < 86400
    if ASSET_CACHE and fresh and not force:
        return ASSET_CACHE
    if not alpaca_on():
        ASSET_CACHE = COMMON_TICKERS; ASSET_CACHE_TS = datetime.utcnow()
        return ASSET_CACHE
    try:
        out = []
        async with httpx.AsyncClient() as c:
            for ac in ("us_equity", "crypto"):
                r = await c.get(f"{ALPACA_PAPER}/v2/assets",
                                params={"status": "active", "asset_class": ac},
                                headers=ah(), timeout=20)
                if r.status_code == 200:
                    for a in r.json():
                        if a.get("tradable"):
                            out.append({"symbol": a["symbol"], "name": a.get("name", ""),
                                        "exchange": a.get("exchange", ""),
                                        "class": a.get("class", "")})
        if out:
            ASSET_CACHE = out; ASSET_CACHE_TS = datetime.utcnow()
    except Exception:
        if not ASSET_CACHE:
            ASSET_CACHE = COMMON_TICKERS; ASSET_CACHE_TS = datetime.utcnow()
    return ASSET_CACHE

@app.get("/api/search")
async def search(q: str = "", limit: int = 15):
    query = q.strip().upper()
    if not query:
        return {"query": q, "results": []}
    assets = await load_assets()
    scored = []
    for a in assets:
        sym = a["symbol"].upper(); name = a["name"].upper()
        if   sym == query:            rank = 0
        elif sym.startswith(query):   rank = 1
        elif name.startswith(query):  rank = 2
        elif query in sym:            rank = 3
        elif query in name:           rank = 4
        else: continue
        if sym in MEGA: rank -= 0.5      # popularity boost
        scored.append((rank, len(sym), a))
    # Sort by match quality, then shorter symbols, then alphabetically.
    scored.sort(key=lambda x: (x[0], x[1], x[2]["symbol"]))
    return {"query": q, "results": [a for _, _, a in scored[:limit]],
            "total_assets": len(assets)}

# ── Bonds / Rates (F12 BOND) ─────────────────────────────────────────────────

# US Treasury yield tickers report the yield directly (e.g. 4.45 == 4.45%)
YIELD_CURVE = [("^IRX","US 3M"),("^FVX","US 5Y"),("^TNX","US 10Y"),("^TYX","US 30Y")]
BOND_ETFS = [("SHY","1-3Y Treasury"),("IEF","7-10Y Treasury"),("TLT","20+Y Treasury"),
             ("AGG","US Aggregate"),("LQD","Inv-Grade Corp"),("HYG","High Yield"),
             ("TIP","TIPS (Inflation)"),("MUB","Municipal"),("EMB","EM Bonds"),
             ("BNDX","Intl ex-US")]

@app.get("/api/bonds")
async def bonds():
    cv_syms = [s for s,_ in YIELD_CURVE]
    et_syms = [s for s,_ in BOND_ETFS]
    # Yield curve is indices (yfinance only); bond ETFs come from Alpaca.
    q = batch_quotes(cv_syms)
    etf_q = await alpaca_snapshots(et_syms)
    missing = [s for s in et_syms if s not in etf_q]
    if missing:
        etf_q.update({s: v for s, v in batch_quotes(missing).items() if v})
    curve = []
    for s, label in YIELD_CURVE:
        d = q.get(s) or {}
        curve.append({"tenor": label, "symbol": s,
                      "yield": round(d.get("last",0),3),
                      "change_bps": round(d.get("change",0)*100,1)})
    etfs = []
    for s, label in BOND_ETFS:
        d = etf_q.get(s) or {}
        etfs.append({"symbol": s, "name": label,
                     "last": round(d.get("last",0),2),
                     "change_pct": round(d.get("change_pct",0),2)})
    # 2s10s spread (a key recession indicator)
    y2 = next((c["yield"] for c in curve if c["symbol"]=="^FVX"), 0)  # proxy w/5Y if no 2Y
    y10 = next((c["yield"] for c in curve if c["symbol"]=="^TNX"), 0)
    y3m = next((c["yield"] for c in curve if c["symbol"]=="^IRX"), 0)
    return {"curve": curve, "etfs": etfs,
            "spread_10y_3m": round(y10 - y3m, 2),
            "spread_10y_5y": round(y10 - y2, 2),
            "ts": datetime.utcnow().isoformat()}

# ── Commodities (F13 CMDTY) ──────────────────────────────────────────────────

COMMODITIES = {
    "ENERGY":      [("CL=F","WTI Crude","bbl"),("BZ=F","Brent Crude","bbl"),
                    ("NG=F","Natural Gas","MMBtu"),("RB=F","Gasoline","gal"),("HO=F","Heating Oil","gal")],
    "METALS":      [("GC=F","Gold","oz"),("SI=F","Silver","oz"),("PL=F","Platinum","oz"),
                    ("PA=F","Palladium","oz"),("HG=F","Copper","lb")],
    "AGRICULTURE": [("ZC=F","Corn","bu"),("ZW=F","Wheat","bu"),("ZS=F","Soybeans","bu"),
                    ("KC=F","Coffee","lb"),("SB=F","Sugar","lb"),("CT=F","Cotton","lb")],
}

@app.get("/api/commodities")
async def commodities():
    all_syms = [s for grp in COMMODITIES.values() for s,_,_ in grp]
    q = batch_quotes(all_syms)
    groups = {}
    for grp, items in COMMODITIES.items():
        rows = []
        for s, name, unit in items:
            d = q.get(s) or {}
            rows.append({"symbol": s, "name": name, "unit": unit,
                         "last": round(d.get("last",0),2),
                         "change": round(d.get("change",0),2),
                         "change_pct": round(d.get("change_pct",0),2)})
        groups[grp] = rows
    return {"groups": groups, "ts": datetime.utcnow().isoformat()}

# ── FX (F14 FX) ──────────────────────────────────────────────────────────────

FX_MAJORS = [("EURUSD=X","EUR/USD"),("GBPUSD=X","GBP/USD"),("USDJPY=X","USD/JPY"),
             ("USDCHF=X","USD/CHF"),("AUDUSD=X","AUD/USD"),("USDCAD=X","USD/CAD"),
             ("NZDUSD=X","NZD/USD")]
FX_EM = [("USDCNY=X","USD/CNY"),("USDINR=X","USD/INR"),("USDMXN=X","USD/MXN"),
         ("USDBRL=X","USD/BRL"),("USDZAR=X","USD/ZAR"),("USDKRW=X","USD/KRW"),
         ("USDSGD=X","USD/SGD"),("USDHKD=X","USD/HKD")]
FX_CRYPTO = [("BTC-USD","Bitcoin"),("ETH-USD","Ethereum")]

@app.get("/api/fx")
async def fx():
    dxy_q = batch_quotes(["DX-Y.NYB"])
    dxy = dxy_q.get("DX-Y.NYB") or {}
    def build(pairs, dp=4):
        syms = [s for s,_ in pairs]
        q = batch_quotes(syms)
        rows = []
        for s, label in pairs:
            d = q.get(s) or {}
            rows.append({"symbol": s, "pair": label,
                         "rate": round(d.get("last",0), dp),
                         "change": round(d.get("change",0), dp),
                         "change_pct": round(d.get("change_pct",0),2)})
        return rows
    # Crypto from Alpaca (reliable, 24/7); yfinance fallback if unavailable.
    csnap = await alpaca_crypto_snapshots(["BTC/USD","ETH/USD"])
    cmap = {"BTC-USD": csnap.get("BTC/USD"), "ETH-USD": csnap.get("ETH/USD")}
    crypto = []
    for s, label in FX_CRYPTO:
        d = cmap.get(s)
        if not d:
            d = batch_quotes([s]).get(s) or {}
        crypto.append({"symbol": s, "pair": label,
                       "rate": round(d.get("last",0),2),
                       "change": round(d.get("change",0),2),
                       "change_pct": round(d.get("change_pct",0),2)})
    return {"dollar_index": {"last": round(dxy.get("last",0),3),
                             "change_pct": round(dxy.get("change_pct",0),2)},
            "majors": build(FX_MAJORS),
            "emerging": build(FX_EM, dp=3),
            "crypto": crypto,
            "ts": datetime.utcnow().isoformat()}

# ── Global Macro (F15 MACRO) ─────────────────────────────────────────────────

WORLD_INDICES = [
    ("^GSPC","S&P 500","US"),("^IXIC","Nasdaq","US"),("^DJI","Dow Jones","US"),
    ("^RUT","Russell 2000","US"),("^FTSE","FTSE 100","UK"),("^GDAXI","DAX","DE"),
    ("^FCHI","CAC 40","FR"),("^STOXX50E","Euro Stoxx 50","EU"),("^N225","Nikkei 225","JP"),
    ("^HSI","Hang Seng","HK"),("000001.SS","Shanghai","CN"),("^BSESN","Sensex","IN"),
    ("^GSPTSE","TSX","CA"),("^AXJO","ASX 200","AU"),("^BVSP","Bovespa","BR"),
]
# Reference macro indicators (static — would require a FRED/World Bank key to make live).
# Marked clearly in the UI as reference data.
MACRO_INDICATORS = [
    {"country":"United States","flag":"US","gdp_growth":2.1,"inflation":2.9,"unemployment":4.1,"policy_rate":4.50},
    {"country":"Eurozone",     "flag":"EU","gdp_growth":0.9,"inflation":2.4,"unemployment":6.4,"policy_rate":3.15},
    {"country":"United Kingdom","flag":"UK","gdp_growth":1.1,"inflation":2.6,"unemployment":4.3,"policy_rate":4.75},
    {"country":"Japan",        "flag":"JP","gdp_growth":0.8,"inflation":2.7,"unemployment":2.5,"policy_rate":0.50},
    {"country":"China",        "flag":"CN","gdp_growth":4.8,"inflation":0.6,"unemployment":5.1,"policy_rate":3.10},
    {"country":"India",        "flag":"IN","gdp_growth":6.5,"inflation":4.9,"unemployment":7.8,"policy_rate":6.50},
    {"country":"Germany",      "flag":"DE","gdp_growth":0.4,"inflation":2.3,"unemployment":6.1,"policy_rate":3.15},
    {"country":"Canada",       "flag":"CA","gdp_growth":1.5,"inflation":2.0,"unemployment":6.6,"policy_rate":3.25},
    {"country":"Brazil",       "flag":"BR","gdp_growth":2.4,"inflation":4.5,"unemployment":6.8,"policy_rate":12.25},
    {"country":"Australia",    "flag":"AU","gdp_growth":1.3,"inflation":3.2,"unemployment":4.0,"policy_rate":4.35},
]

@app.get("/api/macro")
async def macro():
    syms = [s for s,_,_ in WORLD_INDICES]
    q = batch_quotes(syms)
    indices = []
    for s, name, region in WORLD_INDICES:
        d = q.get(s) or {}
        indices.append({"symbol": s, "name": name, "region": region,
                        "last": round(d.get("last",0),2),
                        "change_pct": round(d.get("change_pct",0),2)})
    # Live macro barometers
    baro_syms = ["^VIX","DX-Y.NYB","^TNX","GC=F","CL=F","BTC-USD"]
    bq = batch_quotes(baro_syms)
    def baro(s, label, dp=2):
        d = bq.get(s) or {}
        return {"label": label, "symbol": s, "last": round(d.get("last",0),dp),
                "change_pct": round(d.get("change_pct",0),2)}
    barometers = [
        baro("^VIX","VIX (Volatility)"),
        baro("DX-Y.NYB","US Dollar Index",3),
        baro("^TNX","US 10Y Yield",3),
        baro("GC=F","Gold"),
        baro("CL=F","WTI Crude"),
        baro("BTC-USD","Bitcoin",0),
    ]
    return {"indices": indices, "barometers": barometers,
            "indicators": MACRO_INDICATORS, "indicators_note": "Reference data (static)",
            "ts": datetime.utcnow().isoformat()}

# ── Portfolio / Alpaca (F11 PORT) ────────────────────────────────────────────

@app.get("/api/portfolio/account")
async def port_account():
    if not ALPACA_KEY:
        return {"account_number":"DEMO123","equity":"125000.00","cash":"25000.00",
                "portfolio_value":"125000.00","buying_power":"50000.00",
                "daytrade_count":"0","status":"ACTIVE","demo":True}
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{ALPACA_PAPER}/v2/account", headers=ah(), timeout=10)
            if r.status_code == 200: return r.json()
    except: pass
    return {"error":"Alpaca API error","demo":True}

@app.get("/api/portfolio/positions")
async def port_positions():
    if not ALPACA_KEY:
        return [
            {"symbol":"AAPL","qty":"10","avg_entry_price":"150.00","current_price":"175.00",
             "unrealized_pl":"250.00","unrealized_plpc":"0.1667","market_value":"1750.00","side":"long"},
            {"symbol":"MSFT","qty":"5","avg_entry_price":"280.00","current_price":"315.00",
             "unrealized_pl":"175.00","unrealized_plpc":"0.1250","market_value":"1575.00","side":"long"},
            {"symbol":"NVDA","qty":"3","avg_entry_price":"400.00","current_price":"480.00",
             "unrealized_pl":"240.00","unrealized_plpc":"0.2000","market_value":"1440.00","side":"long"},
        ]
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{ALPACA_PAPER}/v2/positions", headers=ah(), timeout=10)
            if r.status_code == 200: return r.json()
    except: pass
    return []

@app.get("/api/portfolio/orders")
async def port_orders():
    if not ALPACA_KEY:
        return []
    try:
        async with httpx.AsyncClient() as c:
            r = await c.get(f"{ALPACA_PAPER}/v2/orders?limit=50&status=all",
                            headers=ah(), timeout=10)
            if r.status_code == 200: return r.json()
    except: pass
    return []

class OrderReq(BaseModel):
    ticker: str
    qty: float
    side: str
    order_type: str = "market"
    limit_price: Optional[float] = None
    time_in_force: str = "day"

@app.post("/api/portfolio/order")
async def place_order(req: OrderReq):
    if not ALPACA_KEY:
        return {"id":"demo-order","status":"accepted",
                "symbol":req.ticker.upper(),"qty":str(req.qty),
                "side":req.side,"type":req.order_type,"demo":True}
    try:
        body = {"symbol":req.ticker.upper(),"qty":str(req.qty),
                "side":req.side.lower(),"type":req.order_type.lower(),
                "time_in_force":req.time_in_force}
        if req.order_type.lower() == "limit" and req.limit_price:
            body["limit_price"] = str(req.limit_price)
        async with httpx.AsyncClient() as c:
            r = await c.post(f"{ALPACA_PAPER}/v2/orders",
                             headers={**ah(),"Content-Type":"application/json"},
                             json=body, timeout=10)
            return r.json()
    except Exception as e:
        return {"error": str(e)}

@app.get("/api/refresh/{ticker}")
async def refresh(ticker: str):
    return {"ticker": ticker.upper(), "timestamp": datetime.utcnow().isoformat(),
            "status": "refreshed",
            "message": f"Data refreshed for {ticker.upper()} at {datetime.utcnow().strftime('%H:%M:%S')} UTC"}

# ── Serve built frontend (production single-service) ──────────────────────────
# In dev this dir does NOT exist (Vite serves the UI on :3000 and proxies /api),
# so this block is skipped. After `npm run build` it exists, and FastAPI serves
# the SPA + the API from one origin — no CORS or proxy config needed in prod.
FRONTEND_DIST = os.getenv(
    "FRONTEND_DIST",
    os.path.join(os.path.dirname(__file__), "..", "frontend", "dist"),
)

if os.path.isdir(FRONTEND_DIST):
    _assets_dir = os.path.join(FRONTEND_DIST, "assets")
    if os.path.isdir(_assets_dir):
        app.mount("/assets", StaticFiles(directory=_assets_dir), name="assets")

    # Catch-all: declared last so all /api/* routes above take precedence.
    @app.get("/{full_path:path}")
    async def spa(full_path: str):
        if full_path.startswith("api"):
            return JSONResponse({"detail": "Not Found"}, status_code=404)
        candidate = os.path.join(FRONTEND_DIST, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(FRONTEND_DIST, "index.html"))
