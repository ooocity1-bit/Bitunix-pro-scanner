#!/usr/bin/env python3
"""
180-Day Extended Backtest (Strict Zero-Lookahead & SL-First) for Bitunix PRO.

- Pure Python stdlib (no external dependencies; imports reusable engine from backtest_gerchik_filters.py).
- Does NOT touch scanner_v148.py.
- Builds/reuses local cache `backtest_cache_180d.json` (resumable via `.part.json`, skipped when cache exists).
- Evaluates 5 strategy variants:
    1. Baseline (exact scanner_v148.py v25.3 crypto logic)
    2. BRK-Clean (F2 anti-saw + podzhatie + ATR_used<=70% + Stop>=10% ATR on BRK rules only)
    3. LP-Clean (F2 anti-saw + slom/wick>=40% + OKX CVD/OI absorption when covered on LP rules only)
    4. Combined (BRK-Clean + LP-Clean)
    5. LimitPlayer_LP (standalone Gerchik/Sipchuk/Ivanova 4H shelf LP setup + OKX absorption sub-variant)
- Evaluates 5 exit profiles (1:2+BE1.2, 1:2 no-BE, 1:3 no-BE, 1:3+BE1.5, 1:4 no-BE).
- Writes full report to `backtest_report_180d.md`.
"""

import argparse
import bisect
import http.client
import json
import os
import ssl
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import backtest_gerchik_filters as bgf

CACHE_180D_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
PART_180D_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_180d.part.json")
REPORT_180D_PATH = os.path.join(SCRIPT_DIR, "backtest_report_180d.md")

IV_15M = bgf.IV_15M
IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D

SSL_CTX = ssl.create_default_context()
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    "Accept": "application/json",
}


# =============================================================================
# Polite Rate-Limited HTTPS Client (pure stdlib http.client)
# =============================================================================

class RateLimiter:
    def __init__(self, rate_per_sec: float = 7.5):
        self.min_interval = 1.0 / max(rate_per_sec, 0.5)
        self.lock = threading.Lock()
        self.next_t = 0.0

    def wait(self):
        with self.lock:
            now = time.monotonic()
            if now < self.next_t:
                sleep_s = self.next_t - now
                self.next_t += self.min_interval
            else:
                sleep_s = 0.0
                self.next_t = now + self.min_interval
        if sleep_s > 0:
            time.sleep(sleep_s)


OKX_LIMITER = RateLimiter(rate_per_sec=7.5)


def https_get_json(host: str, path: str, limiter: RateLimiter = None,
                   retries: int = 5, timeout: int = 20):
    last_err = None
    for attempt in range(retries):
        if limiter:
            limiter.wait()
        conn = None
        try:
            conn = http.client.HTTPSConnection(host, timeout=timeout, context=SSL_CTX)
            conn.request("GET", path, headers=HEADERS)
            resp = conn.getresponse()
            raw = resp.read().decode("utf-8", errors="replace")
            status = resp.status
            conn.close()
            if status in (429, 500, 502, 503, 504):
                last_err = f"HTTP {status}"
                time.sleep(min(6.0, 0.8 * (2 ** attempt)))
                continue
            if status != 200:
                raise RuntimeError(f"HTTP {status}: {raw[:200]}")
            data = json.loads(raw)
            if isinstance(data, dict) and str(data.get("code", "0")) == "50011":
                last_err = "OKX 50011 rate limit"
                time.sleep(0.8 * (attempt + 1))
                continue
            return data
        except Exception as e:
            last_err = e
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass
            time.sleep(min(5.0, 0.6 * (attempt + 1)))
    raise RuntimeError(f"HTTPS GET failed after {retries} attempts: {host}{path} ({last_err})")


# =============================================================================
# 180-Day Cache Builder (OKX History Candles + Bitunix ∩ OKX Pair Selection)
# =============================================================================

def fetch_ranked_candidates() -> list:
    """Returns list of (sym, okx_inst, bitunix_qv24, okx_qv24) sorted by liquidity, BTCUSDT first."""
    tradfi = bgf._load_tradfi_set()
    exclude = set(bgf.STABLE_EXCLUDE) | set(tradfi)

    print("[PAIRS] Fetching Bitunix & OKX tickers...")
    bu = https_get_json(bgf.BITUNIX_HOST, "/api/v1/futures/market/tickers")
    okx = https_get_json(bgf.OKX_HOST, "/api/v5/market/tickers?instType=SWAP")

    okx_map = {}
    for row in okx.get("data", []):
        inst = str(row.get("instId", ""))
        if not inst.endswith("-USDT-SWAP"):
            continue
        base = inst[:-10]
        sym = base + "USDT"
        try:
            qv = float(row.get("volCcy24h") or 0.0) * float(row.get("last") or 0.0)
        except Exception:
            qv = 0.0
        okx_map[sym] = (inst, qv)

    candidates = []
    for row in bu.get("data", []):
        sym = str(row.get("symbol", "")).upper()
        if not sym.endswith("USDT") or sym in exclude or sym not in okx_map:
            continue
        try:
            qv = float(row.get("quoteVol") or row.get("quoteVolume") or 0.0)
            if qv <= 0:
                qv = float(row.get("baseVol") or 0.0) * float(row.get("lastPrice") or row.get("last") or 0.0)
        except Exception:
            qv = 0.0
        inst, okx_qv = okx_map[sym]
        candidates.append((sym, inst, qv, okx_qv))

    candidates.sort(key=lambda x: x[2], reverse=True)
    btc = [c for c in candidates if c[0] == "BTCUSDT"]
    others = [c for c in candidates if c[0] != "BTCUSDT"]
    return btc + others


def fetch_okx_candles(inst_id: str, bar: str, bar_ms: int, since_ms: int, end_ms: int) -> list:
    """Paginates OKX candles + history-candles back to since_ms, returning ascending unique closed bars."""
    by_ts = {}

    def ingest(rows):
        oldest = None
        for r in rows:
            ts = int(r[0])
            if oldest is None or ts < oldest:
                oldest = ts
            confirm = str(r[8]) if len(r) > 8 else "1"
            if confirm != "1" and (ts + bar_ms) > end_ms:
                continue
            if ts > end_ms - bar_ms:
                continue
            o, h, l, c = float(r[1]), float(r[2]), float(r[3]), float(r[4])
            vq = float(r[7]) if len(r) > 7 and r[7] else 0.0
            if vq <= 0:
                vq = float(r[5]) * c
            by_ts[ts] = {"t": ts, "o": o, "h": h, "l": l, "c": c, "v": vq}
        return oldest

    j = https_get_json(
        bgf.OKX_HOST,
        f"/api/v5/market/candles?instId={inst_id}&bar={bar}&limit=300",
        limiter=OKX_LIMITER,
    )
    rows = j.get("data") or []
    if not rows:
        return []
    cursor = ingest(rows)

    max_pages = 260 if bar == "15m" else 40
    for _ in range(max_pages):
        if cursor is None or cursor <= since_ms:
            break
        j = https_get_json(
            bgf.OKX_HOST,
            f"/api/v5/market/history-candles?instId={inst_id}&bar={bar}&limit=100&after={cursor}",
            limiter=OKX_LIMITER,
        )
        rows = j.get("data") or []
        if not rows:
            break
        nxt = ingest(rows)
        if nxt is None or nxt >= cursor:
            break
        cursor = nxt

    return [by_ts[k] for k in sorted(by_ts.keys()) if k >= since_ms]


def resample_1h_from_15m(c15: list) -> list:
    """Exact OHLCV aggregation from 15m bars to 1H bars."""
    buckets = {}
    for x in c15:
        b = (x["t"] // IV_1H) * IV_1H
        cur = buckets.get(b)
        if cur is None:
            buckets[b] = {
                "t": b, "o": x["o"], "h": x["h"],
                "l": x["l"], "c": x["c"], "v": x["v"],
            }
        else:
            if x["h"] > cur["h"]:
                cur["h"] = x["h"]
            if x["l"] < cur["l"]:
                cur["l"] = x["l"]
            cur["c"] = x["c"]
            cur["v"] += x["v"]
    return [buckets[k] for k in sorted(buckets.keys())]


def fetch_okx_oi_4h(inst_id: str, since_ms: int) -> list:
    """Paginates OKX 4H open-interest-history as far back as OKX allows (up to since_ms)."""
    by_ts = {}
    end_param = ""
    cursor = None
    for _ in range(16):
        path = (
            f"/api/v5/rubik/stat/contracts/open-interest-history"
            f"?instId={inst_id}&period=4H&limit=100{end_param}"
        )
        try:
            j = https_get_json(bgf.OKX_HOST, path, limiter=OKX_LIMITER)
        except Exception:
            break
        rows = j.get("data") or []
        if not rows:
            break
        oldest = None
        for r in rows:
            ts = int(r[0])
            oi = float(r[1])
            by_ts[ts] = {"t": ts, "oi": oi}
            if oldest is None or ts < oldest:
                oldest = ts
        if oldest is None or oldest <= since_ms or (cursor is not None and oldest >= cursor):
            break
        cursor = oldest
        end_param = f"&end={oldest - 1}"
    return [by_ts[k] for k in sorted(by_ts.keys()) if k >= since_ms]


def fetch_okx_taker_4h(inst_id: str, since_ms: int) -> list:
    """Paginates OKX 4H taker-volume-contract as far back as OKX allows (up to since_ms)."""
    by_ts = {}
    end_param = ""
    cursor = None
    for _ in range(16):
        path = (
            f"/api/v5/rubik/stat/taker-volume-contract"
            f"?instId={inst_id}&period=4H&limit=100{end_param}"
        )
        try:
            j = https_get_json(bgf.OKX_HOST, path, limiter=OKX_LIMITER)
        except Exception:
            break
        rows = j.get("data") or []
        if not rows:
            break
        oldest = None
        for r in rows:
            ts = int(r[0])
            sell_v = float(r[1])
            buy_v = float(r[2])
            by_ts[ts] = {"t": ts, "sell": sell_v, "buy": buy_v}
            if oldest is None or ts < oldest:
                oldest = ts
        if oldest is None or oldest <= since_ms or (cursor is not None and oldest >= cursor):
            break
        cursor = oldest
        end_param = f"&end={oldest - 1}"
    return [by_ts[k] for k in sorted(by_ts.keys()) if k >= since_ms]


def download_pair_data(sym: str, inst_id: str, qv24: float, okx_qv24: float,
                       start_ms: int, end_ms: int) -> tuple:
    """Downloads 4h (warmup+180d), 15m (2d+180d), resamples 1h, and fetches OKX OI/Taker 4H."""
    t0 = time.time()
    warm_4h = start_ms - 40 * IV_1D
    warm_15m = start_ms - 2 * IV_1D

    c4h = fetch_okx_candles(inst_id, "4H", IV_4H, warm_4h, end_ms)
    if not c4h or c4h[0]["t"] > start_ms + 10 * IV_1D:
        return None, f"SKIP {sym}: insufficient 4H history ({len(c4h)} bars)"

    c15 = fetch_okx_candles(inst_id, "15m", IV_15M, warm_15m, end_ms)
    if len(c15) < 10_000:
        return None, f"SKIP {sym}: insufficient 15m history ({len(c15)} bars)"

    c1h = resample_1h_from_15m(c15)
    c1d = bgf.resample_1d_from_4h(c4h)
    oi_4h = fetch_okx_oi_4h(inst_id, warm_4h)
    tk_4h = fetch_okx_taker_4h(inst_id, warm_4h)

    dt = time.time() - t0
    rec = {
        "qv24": qv24,
        "okx_qv24": okx_qv24,
        "1d": c1d,
        "4h": c4h,
        "1h": c1h,
        "15m": c15,
        "oi_4h": oi_4h,
        "taker_4h": tk_4h,
        "taker_1h": [],
    }
    msg = (
        f"{sym:12s} | 4h={len(c4h):4d} | 1h={len(c1h):4d} | 15m={len(c15):5d} | "
        f"OI={len(oi_4h):3d} | TK={len(tk_4h):3d} ({dt:.1f}s)"
    )
    return rec, msg


def build_or_load_cache(cache_path: str, days: int = 180, target_pairs: int = 25,
                        refresh: bool = False, workers: int = 3) -> dict:
    if os.path.exists(cache_path) and not refresh:
        with open(cache_path, "r", encoding="utf-8") as f:
            cache = json.load(f)
        print(
            f"[CACHE] Loaded {cache_path} "
            f"({len(cache['symbols'])} pairs, {cache['days']}d, zero network calls)"
        )
        return cache

    part = None
    if os.path.exists(PART_180D_PATH) and not refresh:
        try:
            with open(PART_180D_PATH, "r", encoding="utf-8") as f:
                part = json.load(f)
            if part.get("days") == days and isinstance(part.get("data"), dict):
                print(
                    f"[RESUME] Found checkpoint {PART_180D_PATH} "
                    f"with {len(part['data'])} pairs already downloaded."
                )
            else:
                part = None
        except Exception:
            part = None

    if part:
        start_ms = int(part["start_ms"])
        end_ms = int(part["end_ms"])
        data = part["data"]
        order = list(part.get("symbols", []))
    else:
        now_ms = int(time.time() * 1000)
        end_ms = (now_ms // IV_4H) * IV_4H
        start_ms = end_ms - days * IV_1D
        data = {}
        order = []

    candidates = fetch_ranked_candidates()
    print(f"[PAIRS] Found {len(candidates)} Bitunix ∩ OKX USDT pairs. Target: {target_pairs} full-{days}d pairs.")

    cand_map = {c[0]: c for c in candidates}
    ordered_cands = [c for c in candidates if c[0] not in data]
    if "BTCUSDT" not in data and "BTCUSDT" in cand_map:
        btc_c = cand_map["BTCUSDT"]
        rec, msg = download_pair_data(btc_c[0], btc_c[1], btc_c[2], btc_c[3], start_ms, end_ms)
        if rec is None:
            raise RuntimeError(f"Failed to download BTCUSDT: {msg}")
        data["BTCUSDT"] = rec
        if "BTCUSDT" not in order:
            order.insert(0, "BTCUSDT")
        print(f"  [1/{target_pairs}] {msg}")
        ordered_cands = [c for c in ordered_cands if c[0] != "BTCUSDT"]

    lock = threading.Lock()
    idx_cand = 0

    def save_checkpoint():
        tmp = PART_180D_PATH + ".tmp"
        payload = {
            "version": "180d_v1",
            "days": days,
            "start_ms": start_ms,
            "end_ms": end_ms,
            "symbols": order,
            "data": data,
        }
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(payload, f)
        os.replace(tmp, PART_180D_PATH)

    while len(data) < target_pairs and idx_cand < len(ordered_cands):
        need = target_pairs - len(data)
        batch_sz = min(max(workers, need), len(ordered_cands) - idx_cand, 6)
        batch = ordered_cands[idx_cand : idx_cand + batch_sz]
        idx_cand += batch_sz

        with ThreadPoolExecutor(max_workers=workers) as ex:
            futs = {
                ex.submit(download_pair_data, c[0], c[1], c[2], c[3], start_ms, end_ms): c
                for c in batch
            }
            for fut in as_completed(futs):
                sym = futs[fut][0]
                try:
                    rec, msg = fut.result()
                except Exception as e:
                    print(f"  [ERR] {sym}: {e}")
                    continue
                with lock:
                    if rec is None:
                        print(f"  [SKIP] {msg}")
                        continue
                    if len(data) >= target_pairs:
                        continue
                    data[sym] = rec
                    if sym not in order:
                        order.append(sym)
                    print(f"  [{len(data)}/{target_pairs}] {msg}")
                    save_checkpoint()

    syms = ["BTCUSDT"] + sorted(
        [s for s in data.keys() if s != "BTCUSDT"],
        key=lambda s: data[s].get("qv24", 0.0),
        reverse=True,
    )
    syms = syms[:target_pairs]
    final_data = {s: data[s] for s in syms}

    cache = {
        "version": "180d_v1",
        "fetched_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
        "days": days,
        "start_ms": start_ms,
        "end_ms": end_ms,
        "symbols": syms,
        "data": final_data,
    }
    tmp_final = cache_path + ".tmp"
    with open(tmp_final, "w", encoding="utf-8") as f:
        json.dump(cache, f)
    os.replace(tmp_final, cache_path)
    if os.path.exists(PART_180D_PATH):
        try:
            os.remove(PART_180D_PATH)
        except Exception:
            pass
    print(f"[CACHE] Saved {cache_path} ({len(syms)} pairs, {days}d)")
    return cache


# =============================================================================
# OKX Coverage Audit
# =============================================================================

def compute_okx_coverage(cache: dict) -> dict:
    start_ms = cache["start_ms"]
    end_ms = cache["end_ms"]
    total_ms = max(1, end_ms - start_ms)
    oi_starts = []
    tk_starts = []
    for s in cache["symbols"]:
        d = cache["data"][s]
        if d.get("oi_4h"):
            oi_starts.append(d["oi_4h"][0]["t"])
        if d.get("taker_4h"):
            tk_starts.append(d["taker_4h"][0]["t"])

    oi_start = max(start_ms, max(oi_starts)) if oi_starts else end_ms
    tk_start = max(start_ms, max(tk_starts)) if tk_starts else end_ms
    cov_start = max(oi_start, tk_start)
    cov_days = max(0.0, (end_ms - cov_start) / IV_1D)
    cov_pct = max(0.0, min(100.0, (end_ms - cov_start) / total_ms * 100.0))
    return {
        "oi_start": oi_start,
        "tk_start": tk_start,
        "cov_start": cov_start,
        "cov_days": cov_days,
        "cov_pct": cov_pct,
        "pairs_with_oi": len(oi_starts),
        "pairs_with_tk": len(tk_starts),
    }


def annotate_okx_flags(signals: list, cache: dict):
    """Tags each signal with exact OKX OI/Taker bar availability at signal timestamp bt."""
    oi_ts = {s: [x["t"] for x in cache["data"][s]["oi_4h"]] for s in cache["symbols"]}
    tk_ts = {s: [x["t"] for x in cache["data"][s]["taker_4h"]] for s in cache["symbols"]}
    for sig in signals:
        sym = sig["sym"]
        bt = sig["bt"]
        has_oi = bool(oi_ts[sym] and oi_ts[sym][0] <= bt - IV_4H)
        has_tk = bool(tk_ts[sym] and tk_ts[sym][0] <= bt)
        sig["has_okx"] = has_oi and has_tk


# =============================================================================
# Standalone Strategy #5: LimitPlayer_LP (Gerchik / Sipchuk / Ivanova)
# =============================================================================

def detect_limit_shelf(candles: list, side: str, a1d: float,
                       min_bars: int = 3, max_band_atr: float = 0.05):
    """
    Finds the most recent valid Limit Player shelf in `candles` (strictly pre-sweep bars):
    - >= min_bars consecutive bars with High (for SHORT) or Low (for LONG) within <= max_band_atr * a1d.
    - Combined bar colors (at least one bullish and one bearish bar in the shelf -> two-sided battle).
    Returns (shelf_lvl, shelf_len) or (None, 0).
    """
    if not candles or a1d <= 0 or len(candles) < min_bars:
        return None, 0
    ext = "h" if side == "SHORT" else "l"
    band = max_band_atr * a1d
    vals = [b[ext] for b in candles]
    n = len(vals)

    best = None
    for i in range(n - min_bars + 1):
        mn = vals[i]
        mx = vals[i]
        for j in range(i + 1, n):
            v = vals[j]
            if v < mn:
                mn = v
            if v > mx:
                mx = v
            if (mx - mn) <= band:
                length = j - i + 1
                if length >= min_bars:
                    seg = candles[i : j + 1]
                    has_bull = any(x["c"] > x["o"] for x in seg)
                    has_bear = any(x["c"] < x["o"] for x in seg)
                    if has_bull and has_bear:
                        lvl = max(vals[i : j + 1]) if side == "SHORT" else min(vals[i : j + 1])
                        if best is None or j > best[0] or (j == best[0] and length > best[1]):
                            best = (j, length, lvl)
            else:
                break
    if best is None:
        return None, 0
    return best[2], best[1]


def generate_limit_player_lp_signals(cache: dict, cfg: dict = None) -> list:
    """
    Standalone Gerchik / Sipchuk / Ivanova 'Limit Player LP' strategy (4H execution on 15m):
    - Graphic limit shelf (>=3 consecutive 4H bars in <=0.05*ATR_D1, combined bar colors).
    - No podzhatie AGAINST our trade right before the sweep.
    - Sweep (LP) beyond shelf extreme + return close back inside shelf.
    - Slom podzhatiya (reversal close OR >=40% rejection wick).
    - Anti-sawing (crosses <= 2, chop_6 < 3.2), stop behind sweep wick + 0.15*ATR_4H,
      0.8% <= stopPct <= 4.5%, stop >= 10% ATR_D1, Vol1h >= $10k.
    - Strict Zero-Lookahead & SL-First simulation on 15m bars.
    """
    cfg = cfg or bgf.DEFAULT_CFG
    start_ms = cache["start_ms"]
    end_ms = cache["end_ms"]
    syms = cache["symbols"]
    data = cache["data"]

    min_stop = float(cfg["minStopPct"])
    max_stop = float(cfg["maxStopPct"])
    atr_lo = float(cfg["atrLowMult"])
    atr_hi = float(cfg["atrHighMult"])

    c4h_ts = {s: [x["t"] for x in data[s]["4h"]] for s in syms}
    c15_ts = {s: [x["t"] for x in data[s]["15m"]] for s in syms}
    oi_ts = {s: [x["t"] for x in data[s]["oi_4h"]] for s in syms}
    tk4_ts = {s: [x["t"] for x in data[s]["taker_4h"]] for s in syms}

    signals = []

    for sym in syms:
        bars_4h = data[sym]["4h"]
        ts_4h = c4h_ts[sym]
        bars_15m = data[sym]["15m"]
        ts_15m = c15_ts[sym]

        for i in range(45, len(bars_4h)):
            bt = ts_4h[i]
            sig_ts = bt + IV_4H
            if bt < start_ms or sig_ts > end_ms:
                continue

            full = bars_4h[: i + 1]
            c4h = full[-120:]
            c1d = bgf.resample_1d_from_4h(full[-200:])
            if len(c1d) < 25:
                continue
            ctx = bgf.get_context_4h1d_at(c1d, c4h, sig_ts, atr_lo, atr_hi)
            if not ctx or ctx["atr5d"] <= 0:
                continue

            a1d = ctx["atr5d"]
            a4h = bgf.calc_atr(c4h, 14)[-1]
            if a4h <= 0:
                continue

            bar = c4h[-1]
            prev = c4h[-2]
            price = bar["c"]
            if price <= 0:
                continue

            last6 = c4h[-6:]
            rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
            sum6 = sum(x["h"] - x["l"] for x in last6)
            if rng6 <= 0 or (sum6 / rng6) >= 3.2:
                continue

            i15 = bisect.bisect_left(ts_15m, sig_ts)
            c15_pre = bars_15m[max(0, i15 - 4) : i15]
            vol1h = sum(float(x.get("v") or 0.0) for x in c15_pre)
            if vol1h < 10_000.0:
                continue

            oe = bisect.bisect_right(oi_ts[sym], bt)
            te = bisect.bisect_right(tk4_ts[sym], bt)
            oi_sl = data[sym]["oi_4h"][max(0, oe - 20) : oe]
            tk4_sl = data[sym]["taker_4h"][max(0, te - 20) : te]
            has_okx = bool(oi_ts[sym] and oi_ts[sym][0] <= bt - IV_4H and tk4_ts[sym] and tk4_ts[sym][0] <= bt)

            pre_shelf = c4h[-14:-2]
            b3 = c4h[-5:-2]

            for side in ("SHORT", "LONG"):
                lvl, sh_len = detect_limit_shelf(pre_shelf, side, a1d, min_bars=3, max_band_atr=0.05)
                if lvl is None:
                    continue

                saw_crosses = sum(1 for b in pre_shelf if b["l"] < lvl < b["h"])
                if saw_crosses > 2:
                    continue

                if side == "SHORT":
                    podz_against = (b3[0]["l"] < b3[1]["l"] < b3[2]["l"])
                else:
                    podz_against = (b3[0]["h"] > b3[1]["h"] > b3[2]["h"])
                if podz_against:
                    continue

                rng_b = bar["h"] - bar["l"]
                if side == "SHORT":
                    swept = (bar["h"] > lvl and bar["c"] < lvl) or (
                        prev["h"] > lvl and bar["c"] < lvl and bar["c"] < bar["o"]
                    )
                    if not swept:
                        continue
                    wick_r = (bar["h"] - max(bar["o"], bar["c"])) / rng_b if rng_b > 0 else 0.0
                    slom_ok = (bar["c"] < bar["o"]) or (bar["l"] < prev["l"]) or (wick_r >= 0.40)
                    if not slom_ok:
                        continue
                    stop_p = max(bar["h"], prev["h"]) + 0.15 * a4h
                else:
                    swept = (bar["l"] < lvl and bar["c"] > lvl) or (
                        prev["l"] < lvl and bar["c"] > lvl and bar["c"] > bar["o"]
                    )
                    if not swept:
                        continue
                    wick_r = (min(bar["o"], bar["c"]) - bar["l"]) / rng_b if rng_b > 0 else 0.0
                    slom_ok = (bar["c"] > bar["o"]) or (bar["h"] > prev["h"]) or (wick_r >= 0.40)
                    if not slom_ok:
                        continue
                    stop_p = min(bar["l"], prev["l"]) - 0.15 * a4h

                stop_pct = abs(price - stop_p) / price * 100.0
                if not (min_stop <= stop_pct <= max_stop):
                    continue
                if abs(price - stop_p) < 0.10 * a1d:
                    continue

                tk_d4 = (tk4_sl[-1]["buy"] - tk4_sl[-1]["sell"]) if tk4_sl else 0.0
                oi_1 = (
                    ((oi_sl[-1]["oi"] / oi_sl[-2]["oi"]) - 1.0) * 100.0
                    if len(oi_sl) >= 2 and oi_sl[-2]["oi"] > 0 else 0.0
                )
                oi_3 = (
                    ((oi_sl[-1]["oi"] / oi_sl[-4]["oi"]) - 1.0) * 100.0
                    if len(oi_sl) >= 4 and oi_sl[-4]["oi"] > 0 else 0.0
                )
                dir_sign = 1.0 if side == "LONG" else -1.0
                okx_abs = has_okx and ((oi_1 > 0.0) or (oi_3 > 0.0)) and ((-dir_sign) * tk_d4 > 0.0)

                sim_be = bgf.simulate_trade(
                    price, stop_p, side, sig_ts, bars_15m, ts_15m,
                    rr_mult=2.0, ttl_hours=72, use_be=True, be_trigger_r=1.2,
                )

                signals.append({
                    "sym": sym,
                    "funnel": "LP_SHELF",
                    "rule": "LP_SHELF",
                    "side": side,
                    "kind": "LP",
                    "bt": bt,
                    "sig_ts": sig_ts,
                    "price": price,
                    "stopP": stop_p,
                    "lvl": lvl,
                    "stopPct": stop_pct,
                    "atrPct": ctx["atrPct"],
                    "a1d": a1d,
                    "has_okx": has_okx,
                    "feats": {
                        "shelfLen": sh_len,
                        "okx_abs": okx_abs,
                        "wickR": wick_r,
                    },
                    "sim": sim_be,
                })

    return signals


# =============================================================================
# Exit Profile Simulator & Deduplicator
# =============================================================================

EXIT_PROFILES = [
    ("1:2 + BE 1.2R", 2.0, True, 1.2),
    ("1:2 no-BE",     2.0, False, 0.0),
    ("1:3 no-BE",     3.0, False, 0.0),
    ("1:3 + BE 1.5R", 3.0, True, 1.5),
    ("1:4 no-BE",     4.0, False, 0.0),
]


def simulate_with_profile(signals: list, cache: dict, rr_mult: float,
                          use_be: bool, be_trigger_r: float) -> list:
    """Re-simulates signals under a specific exit profile and deduplicates by its own exit_ts."""
    c15_ts = {s: [x["t"] for x in cache["data"][s]["15m"]] for s in cache["symbols"]}
    resimmed = []
    for s in signals:
        sym = s["sym"]
        sim = bgf.simulate_trade(
            s["price"], s["stopP"], s["side"], s["sig_ts"],
            cache["data"][sym]["15m"], c15_ts[sym],
            rr_mult=rr_mult, ttl_hours=72,
            use_be=use_be, be_trigger_r=be_trigger_r,
        )
        rec = dict(s)
        rec["sim"] = sim
        resimmed.append(rec)
    return bgf.filter_non_overlapping(resimmed)


# =============================================================================
# Strategy Predicates & Monthly OOS Helpers
# =============================================================================

def pred_brk_clean(sig: dict) -> bool:
    if sig["kind"] != "BRK":
        return True
    f = sig["feats"]
    return bool(f["f2"] and f["f1_atr"] and f["f1_stop"])


def pred_lp_clean(sig: dict) -> bool:
    if sig["kind"] != "LP":
        return True
    f = sig["feats"]
    okx_ok = f["f4_lp_abs"] if sig.get("has_okx") else True
    return bool(f["f2_wick"] and okx_ok)


def pred_combined(sig: dict) -> bool:
    return pred_brk_clean(sig) and pred_lp_clean(sig)


def month_buckets(start_ms: int, end_ms: int, n_months: int = 6) -> list:
    step = (end_ms - start_ms) / n_months
    out = []
    for i in range(n_months):
        t0 = int(start_ms + i * step)
        t1 = int(start_ms + (i + 1) * step) if i < n_months - 1 else end_ms + 1
        d0 = datetime.fromtimestamp(t0 / 1000, tz=timezone.utc).strftime("%m-%d")
        d1 = datetime.fromtimestamp((t1 - 1) / 1000, tz=timezone.utc).strftime("%m-%d")
        out.append((f"M{i+1} ({d0}..{d1})", t0, t1))
    return out


# =============================================================================
# Report Builder
# =============================================================================

def fmt_row(label: str, st: dict) -> str:
    wl = f"{st['wins']}/{st['losses']}/{st['be']}/{st['ttl'] + st['eof']}"
    return (
        f"| {label} | {st['n']} | {wl} | {st['wr']:.1f}% | {st['total_r']:+.2f}R | "
        f"{st['exp_r']:+.3f}R | {st['max_dd']:.2f}R | {bgf.fmt_pf(st['pf'])} | {st['avg_stop']:.2f}% |"
    )


def build_180d_report(cache: dict, raw_base: list, raw_lp_shelf: list, okx_cov: dict) -> tuple:
    start_ms = cache["start_ms"]
    end_ms = cache["end_ms"]
    dt0 = datetime.fromtimestamp(start_ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    dt1 = datetime.fromtimestamp(end_ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    cov_dt = datetime.fromtimestamp(okx_cov["cov_start"] / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    t_base = bgf.filter_non_overlapping(raw_base)
    t_brk_clean = bgf.filter_non_overlapping([s for s in raw_base if pred_brk_clean(s)])
    t_lp_clean = bgf.filter_non_overlapping([s for s in raw_base if pred_lp_clean(s)])
    t_combined = bgf.filter_non_overlapping([s for s in raw_base if pred_combined(s)])
    t_lp_shelf = bgf.filter_non_overlapping(raw_lp_shelf)
    t_lp_shelf_okx = bgf.filter_non_overlapping([s for s in raw_lp_shelf if s["feats"]["okx_abs"]])

    t_brk_base_only = bgf.filter_non_overlapping([s for s in raw_base if s["kind"] == "BRK"])
    t_brk_clean_only = bgf.filter_non_overlapping([s for s in raw_base if s["kind"] == "BRK" and pred_brk_clean(s)])
    t_lp_base_only = bgf.filter_non_overlapping([s for s in raw_base if s["kind"] == "LP"])
    t_lp_clean_only = bgf.filter_non_overlapping([s for s in raw_base if s["kind"] == "LP" and pred_lp_clean(s)])

    main_sets = [
        ("1. Baseline (`scanner_v148.py` v25.3)", t_base),
        ("2. BRK-Clean (F2 + ATR≤70% + Stop≥10% на BRK)", t_brk_clean),
        ("3. LP-Clean (F2_wick + OKX абсорбция на LP)", t_lp_clean),
        ("4. **Combined (BRK-Clean + LP-Clean)**", t_combined),
        ("5. LimitPlayer_LP (standalone 4H полка + ЛП)", t_lp_shelf),
        ("5b. LimitPlayer_LP + OKX CVD/OI абсорбция*", t_lp_shelf_okx),
    ]

    hdr = (
        "| Вариант | Сделок | W/L/BE/TTL | WR % | Итоговый R | Exp R | MaxDD R | PF | Ср. стоп % |\n"
        "| :--- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: |"
    )
    main_table = hdr + "\n" + "\n".join(fmt_row(lbl, bgf.compute_stats(ts)) for lbl, ts in main_sets)

    slice_table = hdr + "\n" + "\n".join([
        fmt_row("BRK-only: Baseline", bgf.compute_stats(t_brk_base_only)),
        fmt_row("BRK-only: BRK-Clean", bgf.compute_stats(t_brk_clean_only)),
        fmt_row("LP-only: Baseline (`2.1_OB` + `2.3_LP`)", bgf.compute_stats(t_lp_base_only)),
        fmt_row("LP-only: LP-Clean", bgf.compute_stats(t_lp_clean_only)),
    ])

    cs = okx_cov["cov_start"]
    okx_table = hdr + "\n" + "\n".join(
        fmt_row(lbl, bgf.compute_stats([t for t in ts if t["sig_ts"] >= cs]))
        for lbl, ts in main_sets
    )

    buckets = month_buckets(start_ms, end_ms, 6)
    oos_cols = [
        ("Baseline", t_base),
        ("BRK-Clean", t_brk_clean),
        ("LP-Clean", t_lp_clean),
        ("Combined", t_combined),
        ("LimitPlayer_LP", t_lp_shelf),
    ]
    oos_lines = [
        "| Месяц (UTC) | " + " | ".join(nm for nm, _ in oos_cols) + " |",
        "| :--- | " + " | ".join("---:" for _ in oos_cols) + " |",
    ]
    for lbl, t0, t1 in buckets:
        cells = []
        for _, ts in oos_cols:
            sub = [t for t in ts if t0 <= t["sig_ts"] < t1]
            st = bgf.compute_stats(sub)
            cells.append(f"{st['total_r']:+.1f}R (n={st['n']}, {st['wr']:.0f}%)")
        oos_lines.append(f"| {lbl} | " + " | ".join(cells) + " |")
    oos_table = "\n".join(oos_lines)

    all_rules = sorted({t["rule"] for t in t_base})
    rule_lines = [
        "| Правило | Тип | Baseline R (n, WR%) | Combined R (n, WR%) | Baseline DD | Combined DD |",
        "| :--- | :---: | ---: | ---: | ---: | ---: |",
    ]
    for r in all_rules:
        tb = [t for t in t_base if t["rule"] == r]
        tc = [t for t in t_combined if t["rule"] == r]
        sb = bgf.compute_stats(tb)
        sc = bgf.compute_stats(tc)
        kind = tb[0]["kind"] if tb else "—"
        rule_lines.append(
            f"| `{r}` | {kind} | {sb['total_r']:+.2f}R (n={sb['n']}, {sb['wr']:.0f}%) | "
            f"{sc['total_r']:+.2f}R (n={sc['n']}, {sc['wr']:.0f}%) | "
            f"{sb['max_dd']:.2f}R | {sc['max_dd']:.2f}R |"
        )
    slp = bgf.compute_stats(t_lp_shelf)
    rule_lines.append(
        f"| `LP_SHELF` | LP | — | {slp['total_r']:+.2f}R (n={slp['n']}, {slp['wr']:.0f}%) | — | {slp['max_dd']:.2f}R |"
    )
    rule_table = "\n".join(rule_lines)

    side_lines = [
        "| Вариант | LONG: R (n, WR%, DD) | SHORT: R (n, WR%, DD) |",
        "| :--- | ---: | ---: |",
    ]
    for lbl, ts in main_sets[:5]:
        sl = bgf.compute_stats([t for t in ts if t["side"] == "LONG"])
        ss = bgf.compute_stats([t for t in ts if t["side"] == "SHORT"])
        side_lines.append(
            f"| {lbl} | {sl['total_r']:+.2f}R (n={sl['n']}, {sl['wr']:.0f}%, DD {sl['max_dd']:.1f}R) | "
            f"{ss['total_r']:+.2f}R (n={ss['n']}, {ss['wr']:.0f}%, DD {ss['max_dd']:.1f}R) |"
        )
    side_table = "\n".join(side_lines)

    exit_targets = [
        ("Baseline", raw_base),
        ("Combined (BRK-Clean + LP-Clean)", [s for s in raw_base if pred_combined(s)]),
        ("LimitPlayer_LP", raw_lp_shelf),
    ]
    exit_lines = [
        "| Стратегия | Профиль выхода | Сделок | W/L/BE/TTL | WR % | Итоговый R | Exp R | MaxDD R | PF |",
        "| :--- | :--- | ---: | :---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for strat_lbl, raw_set in exit_targets:
        for prof_lbl, rr, use_be, be_trig in EXIT_PROFILES:
            trades_p = simulate_with_profile(raw_set, cache, rr, use_be, be_trig)
            st = bgf.compute_stats(trades_p)
            wl = f"{st['wins']}/{st['losses']}/{st['be']}/{st['ttl'] + st['eof']}"
            exit_lines.append(
                f"| {strat_lbl} | {prof_lbl} | {st['n']} | {wl} | {st['wr']:.1f}% | "
                f"{st['total_r']:+.2f}R | {st['exp_r']:+.3f}R | {st['max_dd']:.2f}R | {bgf.fmt_pf(st['pf'])} |"
            )
    exit_table = "\n".join(exit_lines)

    report = f"""# 180-дневный бэктест Bitunix PRO (Zero-Lookahead & SL-First)

**Период:** {dt0} — {dt1} ({cache['days']} дней)  
**Пары ({len(cache['symbols'])} ликвидных, Bitunix ∩ OKX):** {', '.join(cache['symbols'])}  
**Кэш:** `backtest_cache_180d.json` (15m, 1h, 4h, 1d + OKX OI 4H + OKX Taker Volume 4H)  
**Покрытие OKX OI & Taker Volume:** с `{cov_dt}` ({okx_cov['cov_days']:.1f} дн. / {okx_cov['cov_pct']:.1f}% окна; пары с OI: {okx_cov['pairs_with_oi']}/{len(cache['symbols'])}, с Taker: {okx_cov['pairs_with_tk']}/{len(cache['symbols'])}).  
> *Примечание по OKX:* API OKX отдаёт исторический OI/Taker 4H с ограничением по глубине (обычно ~50–66 дней). Вне зоны покрытия OKX `scanner_v148.py` работает через свой встроенный `no_oi` fallback (объём + Heikin-Ashi CVD), а `LP-Clean` пропускает OKX-гейт. Для честного сравнения ниже выделена отдельная таблица строго по OKX-покрытому участку.

## 1. Основная сравнительная таблица (полные 180 дней, выход 1:2 + БУ +1.2R)

{main_table}

## 2. Изолированный эффект фильтров: BRK-only vs LP-only (180 дней)

{slice_table}

## 3. Честный срез на OKX-покрытом участке (с `{cov_dt}`, {okx_cov['cov_days']:.1f} дн.)

{okx_table}

## 4. Помесячная OOS-разбивка (6 месяцев)

{oos_table}

## 5. Разбивка по правилам (`scanner_v148.py` + `LP_SHELF`)

{rule_table}

## 6. Разбивка LONG vs SHORT (180 дней)

{side_table}

## 7. Матрица управления выходом (Exit Management, Zero-Lookahead + SL-First)

{exit_table}
"""
    return report, main_table, exit_table


def main():
    ap = argparse.ArgumentParser(description="180-day Zero-Lookahead / SL-First backtest for Bitunix PRO")
    ap.add_argument("--cache", default=CACHE_180D_PATH)
    ap.add_argument("--report", default=REPORT_180D_PATH)
    ap.add_argument("--days", type=int, default=180)
    ap.add_argument("--pairs", type=int, default=25)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--refresh", action="store_true", help="Force re-download of 180d cache")
    args = ap.parse_args()

    t0 = time.time()
    cache = build_or_load_cache(
        args.cache, days=args.days, target_pairs=args.pairs,
        refresh=args.refresh, workers=args.workers,
    )
    okx_cov = compute_okx_coverage(cache)
    print(
        f"[OKX] Coverage: {okx_cov['cov_days']:.1f}d ({okx_cov['cov_pct']:.1f}% of {args.days}d window)"
    )

    print("[RUN] Generating Baseline signals (scanner_v148.py v25.3 logic)...")
    raw_base = bgf.generate_baseline_signals(cache, bgf.DEFAULT_CFG)
    annotate_okx_flags(raw_base, cache)
    print(f"[RUN] Baseline raw signals: {len(raw_base)}")

    print("[RUN] Generating LimitPlayer_LP standalone signals...")
    raw_lp_shelf = generate_limit_player_lp_signals(cache, bgf.DEFAULT_CFG)
    print(f"[RUN] LimitPlayer_LP raw signals: {len(raw_lp_shelf)}")

    print("[RUN] Computing Exit Management Matrix & building report...")
    report, main_table, exit_table = build_180d_report(cache, raw_base, raw_lp_shelf, okx_cov)

    with open(args.report, "w", encoding="utf-8") as f:
        f.write(report)

    print(f"\n[DONE] Saved {args.report} in {time.time() - t0:.1f}s\n")
    print(main_table)
    print("\n--- EXIT MATRIX ---\n")
    print(exit_table)


if __name__ == "__main__":
    main()
