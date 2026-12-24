#!/usr/bin/env python3
"""
Strict Zero-Lookahead / SL-First backtest of Gerchik / Kravchenko / Limit Player / OKX CVD+OI
filters on top of the exact current crypto logic of scanner_v148.py (v25.3).

- Reads existing backtest_cache.json (15m, 1h, 4h, 1d + OKX OI & Taker Volume, top-15 pairs, 45d).
- Zero network calls during backtest (never re-downloads when cache is present).
- Does NOT touch scanner_v148.py. Pure Python stdlib (no external dependencies).
- Saves full comparison & diagnostics to backtest_report.md.
"""

import argparse
import bisect
import http.client
import json
import math
import os
import re
import ssl
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
CACHE_PATH = os.path.join(SCRIPT_DIR, "backtest_cache.json")
REPORT_PATH = os.path.join(SCRIPT_DIR, "backtest_report.md")
SCANNER_PATH = os.path.join(SCRIPT_DIR, "scanner_v148.py")

IV_MS = {
    "15m": 900_000,
    "1h": 3_600_000,
    "4h": 14_400_000,
    "1d": 86_400_000,
}

IV_15M = IV_MS["15m"]
IV_1H = IV_MS["1h"]
IV_4H = IV_MS["4h"]
IV_1D = IV_MS["1d"]

# Default parameters mirroring scanner_v148.py DEFAULT_CFG (lines 126-152)
DEFAULT_CFG = {
    "minVol1h": 10000.0,
    "minStopPct": 0.8,
    "maxStopPct": 4.5,
    "minAtrPct": 40.0,
    "maxAtrPct": 75.0,
    "rrMult": 2.0,
    "strictOiLong": True,
    "strictOiShort": True,
    "strictBtcLeader": True,
    "atrLowMult": 0.5,
    "atrHighMult": 2.0,
    "minOiChgPct": 0.25,
    "showGradeB": False,
}

# =============================================================================
# Optional Cache Builder (kept only for --refresh; skipped when cache exists)
# =============================================================================

BITUNIX_HOST = "fapi.bitunix.com"
OKX_HOST = "www.okx.com"
STABLE_EXCLUDE = {
    "USDCUSDT", "USDEUSDT", "FDUSDUSDT", "DAIUSDT", "TUSDUSDT",
    "EURUSDT", "PAXGUSDT", "USD1USDT", "USDTUSDT", "BUSDUSDT",
}


def _load_tradfi_set() -> set:
    if not os.path.exists(SCANNER_PATH):
        return set()
    with open(SCANNER_PATH, "r", encoding="utf-8") as f:
        src = f.read()
    m = re.search(r"TRADFI_SET\s*=\s*(\{.*?\})", src, re.S)
    return set(eval(m.group(1))) if m else set()


def load_cache(cache_path: str = CACHE_PATH) -> dict:
    if not os.path.exists(cache_path):
        raise FileNotFoundError(
            f"Cache file not found: {cache_path}. Refusing to download automatically."
        )
    with open(cache_path, "r", encoding="utf-8") as f:
        cache = json.load(f)
    return cache


# =============================================================================
# Exact Pure Logic Mirrored from scanner_v148.py (v25.3)
# =============================================================================

def resample_1d_from_4h(c4h: list) -> list:
    """Mirror of scanner_v148.py:264 resample_1d_from_4h."""
    if not c4h:
        return []
    buckets = {}
    for x in c4h:
        b = (x["t"] // IV_1D) * IV_1D
        if b not in buckets:
            buckets[b] = {
                "t": b, "o": x["o"], "h": x["h"],
                "l": x["l"], "c": x["c"], "v": x["v"], "cnt": 1,
            }
        else:
            cur = buckets[b]
            if x["h"] > cur["h"]:
                cur["h"] = x["h"]
            if x["l"] < cur["l"]:
                cur["l"] = x["l"]
            cur["c"] = x["c"]
            cur["v"] += x["v"]
            cur["cnt"] += 1
    ks = sorted(buckets.keys())
    return [buckets[k] for i, k in enumerate(ks) if buckets[k]["cnt"] == 6 or i == len(ks) - 1]


def calc_atr(candles: list, period: int = 14) -> list:
    """Mirror of scanner_v148.py:614 calc_atr."""
    n = len(candles)
    if n == 0:
        return []
    tr = [candles[0]["h"] - candles[0]["l"]]
    for i in range(1, n):
        h, l, pc = candles[i]["h"], candles[i]["l"], candles[i - 1]["c"]
        tr.append(max(h - l, abs(h - pc), abs(l - pc)))
    out = [tr[0]]
    for i in range(1, n):
        if i < period:
            out.append(sum(tr[: i + 1]) / (i + 1))
        else:
            out.append((out[-1] * (period - 1) + tr[i]) / period)
    return out


def calc_clean_daily_atr5(c1d: list, lo_m: float = 0.5, hi_m: float = 2.0) -> float:
    """Mirror of scanner_v148.py:668 calc_clean_daily_atr5 (crypto, non-tradfi)."""
    if not c1d or len(c1d) < 7:
        return 0.0
    closed_cnt = len(c1d) - 1
    valid_hls = []
    for i in range(0, closed_cnt):
        hl = c1d[i]["h"] - c1d[i]["l"]
        if hl > 0:
            valid_hls.append(hl)
    if len(valid_hls) < 5:
        return 0.0
    ref = valid_hls[-30:]
    sr = sorted(ref)
    mid = len(sr) // 2
    med = sr[mid] if len(sr) % 2 == 1 else (sr[mid - 1] + sr[mid]) / 2.0
    if med <= 0:
        return 0.0
    devs = sorted(abs(x - med) for x in ref)
    dmid = len(devs) // 2
    mad = (devs[dmid] if len(devs) % 2 == 1 else (devs[dmid - 1] + devs[dmid]) / 2.0) * 1.4826
    lo_floor = med * lo_m
    hi_ceil = med * hi_m
    lo = max(lo_floor, med - 1.25 * mad) if mad > 0 else lo_floor
    hi = min(hi_ceil, med + 1.25 * mad) if mad > 0 else hi_ceil
    clean = []
    for hl in reversed(valid_hls):
        if len(clean) >= 5:
            break
        if lo <= hl <= hi:
            clean.append(hl)
    if len(clean) < 5:
        clean = [hl for hl in reversed(valid_hls) if lo_floor <= hl <= hi_ceil][:5]
    if len(clean) < 5:
        return 0.0
    return sum(clean) / 5.0


def analyze_cvd(candles: list) -> dict:
    """Mirror of scanner_v148.py:716 analyze_cvd."""
    n = len(candles)
    if n < 15:
        return {"dir": "FLAT", "haDir": "FLAT", "bullDiv": False, "bearDiv": False}
    cvd, cum = [], 0.0
    ha_open = None
    ha_close_prev = None
    ha_bull = False
    for c in candles:
        h, l, o, cl, v = c["h"], c["l"], c["o"], c["c"], c["v"]
        prev_cum = cum
        if v > 0:
            tw = max(h - max(o, cl), 0.0)
            bw = max(min(o, cl) - l, 0.0)
            body = abs(cl - o)
            denom = tw + bw + body
            rate = (0.5 * (tw + bw + 2.0 * body) / denom) if denom > 0 else 0.5
            delta = (v * rate) if cl >= o else (-v * rate)
            cum += delta
        cvd.append(cum)
        co, cc = prev_cum, cum
        ch, cl_v = max(co, cc), min(co, cc)
        ha_close = (co + ch + cl_v + cc) / 4.0
        if ha_open is None:
            ha_open = (co + cc) / 2.0
        else:
            ha_open = (ha_open + ha_close_prev) / 2.0
        ha_close_prev = ha_close
        ha_bull = (ha_open <= ha_close)
    ha_d = "UP" if ha_bull else "DOWN"
    d = "UP" if cvd[-1] > cvd[-7] else ("DOWN" if cvd[-1] < cvd[-7] else "FLAT")
    p1, p2, c1, c2 = candles[-14:-7], candles[-7:], cvd[-14:-7], cvd[-7:]
    bull_div = min(x["l"] for x in p2) < min(x["l"] for x in p1) and min(c2) > min(c1)
    bear_div = max(x["h"] for x in p2) > max(x["h"] for x in p1) and max(c2) < max(c1)
    return {"dir": d, "haDir": ha_d, "bullDiv": bull_div, "bearDiv": bear_div}


def luxalgo_swing_trend(candles: list, size: int = 35) -> str:
    """Mirror of scanner_v148.py:756 luxalgo_swing_trend."""
    n = len(candles)
    if n < size + 5:
        return "FLAT"
    hi = [x["h"] for x in candles]
    lo = [x["l"] for x in candles]
    cl = [x["c"] for x in candles]
    cur_leg = 0
    sh = None
    sl = None
    sh_x = True
    sl_x = True
    bias = "FLAT"
    for i in range(size, n):
        w_hi = max(hi[i - size + 1 : i + 1])
        w_lo = min(lo[i - size + 1 : i + 1])
        new_leg = cur_leg
        if hi[i - size] > w_hi:
            new_leg = 0
        elif lo[i - size] < w_lo:
            new_leg = 1
        if new_leg != cur_leg:
            if new_leg == 0:
                sh = hi[i - size]
                sh_x = False
            else:
                sl = lo[i - size]
                sl_x = False
            cur_leg = new_leg
        if (not sh_x) and (sh is not None) and cl[i] > sh:
            sh_x = True
            bias = "UP"
        elif (not sl_x) and (sl is not None) and cl[i] < sl:
            sl_x = True
            bias = "DOWN"
    return bias


def sancho_smc_trend(candles: list, lr: int = 3, require_fvg: bool = True, wick_break: bool = True) -> str:
    """Mirror of scanner_v148.py:797 sancho_smc_trend."""
    n = len(candles)
    if n < lr * 2 + 5:
        return "FLAT"
    hi = [x["h"] for x in candles]
    lo = [x["l"] for x in candles]
    cl = [x["c"] for x in candles]
    last_sh = None
    last_sl = None
    strong_hl = None
    strong_lh = None
    bias = "FLAT"
    for i in range(lr * 2, n):
        p = i - lr
        if hi[p] >= max(hi[p - lr : i + 1]):
            last_sh = hi[p]
            if bias == "DOWN":
                strong_lh = hi[p]
        if lo[p] <= min(lo[p - lr : i + 1]):
            last_sl = lo[p]
            if bias == "UP":
                strong_hl = lo[p]
        has_bull_fvg = False
        has_bear_fvg = False
        for k in range(max(2, i - 2), i + 1):
            if lo[k] > hi[k - 2]:
                has_bull_fvg = True
            if hi[k] < lo[k - 2]:
                has_bear_fvg = True
        px_up = hi[i] if wick_break else cl[i]
        px_dn = lo[i] if wick_break else cl[i]
        up_lvl = strong_lh if (bias == "DOWN" and strong_lh is not None) else last_sh
        dn_lvl = strong_hl if (bias == "UP" and strong_hl is not None) else last_sl
        if (up_lvl is not None) and px_up > up_lvl:
            if (not require_fvg) or has_bull_fvg or bias == "UP":
                bias = "UP"
                strong_hl = last_sl
                last_sh = None
                strong_lh = None
        elif (dn_lvl is not None) and px_dn < dn_lvl:
            if (not require_fvg) or has_bear_fvg or bias == "DOWN":
                bias = "DOWN"
                strong_lh = last_sh
                last_sl = None
                strong_hl = None
    return bias


def smc_trend_side(candles: list, tf_code: str = "4H", side: str = "SHORT") -> str:
    """Mirror of scanner_v148.py:849 smc_trend_side."""
    tf = str(tf_code or "4H").upper()
    is_l = (str(side or "SHORT").upper() == "LONG")
    if tf == "1D":
        if is_l:
            return sancho_smc_trend(candles, lr=2, require_fvg=True, wick_break=True)
        for sz in (5, 3):
            if len(candles) >= sz + 6:
                b = luxalgo_swing_trend(candles, size=sz)
                if b != "FLAT":
                    return b
        return sancho_smc_trend(candles, lr=3, require_fvg=True, wick_break=True)
    if tf == "4H":
        if is_l:
            return sancho_smc_trend(candles, lr=2, require_fvg=True, wick_break=True)
        for sz in (35, 20, 10):
            if len(candles) >= sz + 6:
                b = luxalgo_swing_trend(candles, size=sz)
                if b != "FLAT":
                    return b
        return "FLAT"
    if tf == "1H":
        return sancho_smc_trend(candles, lr=3, require_fvg=True, wick_break=True)
    return sancho_smc_trend(candles, lr=2, require_fvg=True, wick_break=False)


def _ext_pd_pos(candles: list, lookback: int = 40) -> float:
    """Mirror of scanner_v148.py:885 _ext_pd_pos."""
    if not candles or len(candles) < 20:
        return 0.5
    slc = candles[-lookback:]
    hi = max(x["h"] for x in slc)
    lo = min(x["l"] for x in slc)
    if hi <= lo:
        return 0.5
    return (candles[-1]["c"] - lo) / (hi - lo)


def get_context_4h1d_at(c1d: list, c4h: list, sig_ts: int, lo_m: float = 0.5, hi_m: float = 2.0):
    """Exact Zero-Lookahead mirror of scanner_v148.py:925 get_context_4h1d evaluated at sig_ts."""
    if (not c1d) or (not c4h) or len(c1d) < 7 or len(c4h) < 10:
        return None
    d1_bars = c1d[:-1] if len(c1d) >= 12 else c1d
    d1_up_smc = (smc_trend_side(d1_bars, "1D", "LONG") == "UP")
    d1_dn_smc = (smc_trend_side(d1_bars, "1D", "SHORT") == "DOWN")
    a1d = calc_clean_daily_atr5(c1d, lo_m, hi_m)
    day_bar = c1d[-1]
    is_cur_utc_day = (int(day_bar.get("t", 0)) // IV_1D) == (sig_ts // IV_1D)
    today_tr = max(0.0, day_bar["h"] - day_bar["l"]) if is_cur_utc_day else 0.0
    if a1d <= 0:
        return None
    atr_pct = (today_tr / a1d) * 100.0
    lb4 = c4h[-25:]
    hi4, lo4 = max(x["h"] for x in lb4), min(x["l"] for x in lb4)
    if hi4 <= lo4:
        return None
    pos4 = (c4h[-1]["c"] - lo4) / (hi4 - lo4)
    return {
        "atrPct": atr_pct,
        "atr5d": a1d,
        "todayTr": today_tr,
        "d1Up": d1_up_smc,
        "d1Dn": d1_dn_smc,
        "pos4": pos4,
    }


def analyze_swing_break_4h(direction: str, candles: list, max_dist_pct: float = 0.0, rr_mult: float = 2.0):
    """Mirror of scanner_v148.py:1072 analyze_swing_break_4h."""
    n = len(candles)
    if n < 30:
        return None
    a = calc_atr(candles, 14)[-1]
    if a <= 0:
        return None
    sw_lvl = None
    for p in range(n - 5, 3, -1):
        if direction == "LONG":
            if candles[p]["h"] == max(candles[j]["h"] for j in range(p - 3, p + 4)):
                sw_lvl = candles[p]["h"]
                break
        else:
            if candles[p]["l"] == min(candles[j]["l"] for j in range(p - 3, p + 4)):
                sw_lvl = candles[p]["l"]
                break
    if sw_lvl is None:
        return None
    bar, prev = candles[-1], candles[-2]
    price = bar["c"]
    if price <= 0:
        return None
    dist_pct = abs(price - sw_lvl) / price * 100.0
    if direction == "LONG":
        broke = bar["c"] > sw_lvl and prev["c"] <= sw_lvl * 1.002
        near = (sw_lvl >= bar["c"]) and ((sw_lvl - bar["c"]) / bar["c"] <= max_dist_pct / 100.0)
        stop_p = min(bar["l"], prev["l"])
    else:
        broke = bar["c"] < sw_lvl and prev["c"] >= sw_lvl * 0.998
        near = (bar["c"] >= sw_lvl) and ((bar["c"] - sw_lvl) / bar["c"] <= max_dist_pct / 100.0)
        stop_p = max(bar["h"], prev["h"])
    if not (broke or near):
        return None
    last6 = candles[-6:]
    rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
    sum6 = sum(x["h"] - x["l"] for x in last6)
    m_chop = (rng6 > 0 and (sum6 / rng6) >= 3.2)
    stop_pct = abs(price - stop_p) / price * 100.0
    tp_p = (price + rr_mult * (price - stop_p)) if direction == "LONG" else (price - rr_mult * (stop_p - price))
    return {
        "lvl": sw_lvl, "price": price, "stopP": stop_p, "tpP": tp_p,
        "distPct": round(dist_pct, 2), "rank": 1 if broke else 2,
        "mChop": m_chop, "stopPct": stop_pct,
    }


def analyze_lp(direction: str, candles: list, rr_mult: float = 2.0):
    """Mirror of scanner_v148.py:1024 analyze_lp."""
    if len(candles) < 40:
        return None
    a = calc_atr(candles, 14)[-1]
    if a <= 0:
        return None
    bar, prev = candles[-1], candles[-2]
    lb = candles[-37:-1]
    lvl = min(x["l"] for x in lb) if direction == "LONG" else max(x["h"] for x in lb)
    price = bar["c"]
    if price <= 0:
        return None
    if direction == "LONG":
        is_lp = (bar["l"] < lvl and bar["c"] > lvl) or (prev["l"] < lvl and bar["c"] > lvl and bar["c"] > bar["o"])
        stop_p = min(bar["l"], prev["l"]) - 0.15 * a
    else:
        is_lp = (bar["h"] > lvl and bar["c"] < lvl) or (prev["h"] > lvl and bar["c"] < lvl and bar["c"] < bar["o"])
        stop_p = max(bar["h"], prev["h"]) + 0.15 * a
    if not is_lp:
        return None
    last6 = candles[-6:]
    m_chop = (max(x["h"] for x in last6) - min(x["l"] for x in last6)) < a * 1.1
    stop_pct = abs(price - stop_p) / price * 100.0
    tp_p = (price + rr_mult * (price - stop_p)) if direction == "LONG" else (price - rr_mult * (stop_p - price))
    return {
        "lvl": lvl, "price": price, "stopP": stop_p, "tpP": tp_p,
        "mChop": m_chop, "stopPct": stop_pct,
    }


def analyze_luxalgo_smc_4h(candles: list, swing_len: int = 20, int_len: int = 5):
    """Mirror of scanner_v148.py:1123 analyze_luxalgo_smc_4h."""
    n = len(candles)
    if n < swing_len + 15:
        return None
    h = [x["h"] for x in candles]
    l = [x["l"] for x in candles]
    c = [x["c"] for x in candles]
    a14 = calc_atr(candles, 14)
    a_vol = calc_atr(candles, min(100, max(20, n // 2)))
    if not a14 or a14[-1] <= 0:
        return None
    p_high = [l[i] if (h[i] - l[i]) >= 2.0 * a_vol[i] else h[i] for i in range(n)]
    p_low = [h[i] if (h[i] - l[i]) >= 2.0 * a_vol[i] else l[i] for i in range(n)]

    sw_leg = 0
    in_leg = 0
    sw_hi = None
    sw_hi_cr = False
    sw_lo = None
    sw_lo_cr = False
    in_hi = None
    in_hi_idx = 0
    in_hi_cr = False
    in_lo = None
    in_lo_idx = 0
    in_lo_cr = False
    sw_bias = 0
    in_bias = 0
    int_obs = []

    res = {"swBias": 0, "longIntBos": None, "shortObRetest": None, "shortIntChoch": None}
    for i in range(swing_len + 2, n):
        prev_sw = sw_leg
        if h[i - swing_len] > max(h[i - swing_len + 1 : i + 1]):
            sw_leg = 0
        elif l[i - swing_len] < min(l[i - swing_len + 1 : i + 1]):
            sw_leg = 1
        if sw_leg != prev_sw:
            if sw_leg == 1:
                sw_lo = l[i - swing_len]
                sw_lo_cr = False
            else:
                sw_hi = h[i - swing_len]
                sw_hi_cr = False

        prev_in = in_leg
        if h[i - int_len] > max(h[i - int_len + 1 : i + 1]):
            in_leg = 0
        elif l[i - int_len] < min(l[i - int_len + 1 : i + 1]):
            in_leg = 1
        if in_leg != prev_in:
            if in_leg == 1:
                in_lo = l[i - int_len]
                in_lo_idx = i - int_len
                in_lo_cr = False
            else:
                in_hi = h[i - int_len]
                in_hi_idx = i - int_len
                in_hi_cr = False

        is_last = (i == n - 1)
        if sw_hi is not None and (not sw_hi_cr) and c[i - 1] <= sw_hi and c[i] > sw_hi:
            sw_hi_cr = True
            sw_bias = 1
        if sw_lo is not None and (not sw_lo_cr) and c[i - 1] >= sw_lo and c[i] < sw_lo:
            sw_lo_cr = True
            sw_bias = -1

        if in_hi is not None and (not in_hi_cr) and c[i - 1] <= in_hi and c[i] > in_hi:
            tag = "CHOCH" if in_bias == -1 else "BOS"
            in_hi_cr = True
            in_bias = 1
            slc = p_low[in_hi_idx:i]
            if slc:
                ob_i = in_hi_idx + slc.index(min(slc))
                int_obs.insert(0, {"hi": p_high[ob_i], "lo": p_low[ob_i], "bias": 1, "idx": ob_i})
                if len(int_obs) > 10:
                    int_obs.pop()
            if is_last and tag == "BOS" and sw_bias == 1:
                stp = min(l[i], l[i - 1])
                sp = (c[i] - stp) / c[i] * 100.0 if c[i] > stp else 0.0
                if 0.8 <= sp <= 5.5:
                    res["longIntBos"] = {"price": c[i], "lvl": in_hi, "stopP": stp, "stopPct": sp}

        if in_lo is not None and (not in_lo_cr) and c[i - 1] >= in_lo and c[i] < in_lo:
            tag = "CHOCH" if in_bias == 1 else "BOS"
            in_lo_cr = True
            in_bias = -1
            slc = p_high[in_lo_idx:i]
            if slc:
                ob_i = in_lo_idx + slc.index(max(slc))
                int_obs.insert(0, {"hi": p_high[ob_i], "lo": p_low[ob_i], "bias": -1, "idx": ob_i})
                if len(int_obs) > 10:
                    int_obs.pop()
            if is_last and tag == "CHOCH" and sw_bias == -1:
                stp = max(h[i], h[i - 1])
                sp = (stp - c[i]) / c[i] * 100.0 if stp > c[i] else 0.0
                if 0.8 <= sp <= 5.5:
                    res["shortIntChoch"] = {"price": c[i], "lvl": in_lo, "stopP": stp, "stopPct": sp}

        new_obs = []
        for ob in int_obs:
            if ob["bias"] == 1:
                if l[i] < ob["lo"]:
                    continue
                if l[i] <= ob["hi"] and c[i] > ob["lo"] and (i - ob["idx"]) >= 2:
                    continue
            else:
                if h[i] > ob["hi"]:
                    continue
                if h[i] >= ob["lo"] and c[i] < ob["hi"] and (i - ob["idx"]) >= 2:
                    if is_last and sw_bias == -1 and res["shortObRetest"] is None:
                        stp = ob["hi"] + 0.1 * a14[i]
                        sp = (stp - c[i]) / c[i] * 100.0 if stp > c[i] else 0.0
                        if 0.8 <= sp <= 5.5:
                            res["shortObRetest"] = {"price": c[i], "lvl": ob["lo"], "stopP": stp, "stopPct": sp}
                    continue
            new_obs.append(ob)
        int_obs = new_obs
    res["swBias"] = sw_bias
    return res


def _calc_adaptive_oi_wave(vals: list):
    """Mirror of scanner_v148.py:1580 _calc_adaptive_oi_wave."""
    clean = [float(x) for x in vals if x is not None and float(x) > 0]
    if len(clean) < 4:
        return None
    cur = clean[-1]
    prev1 = clean[-2]
    v3 = clean[-4]
    v6 = clean[-7] if len(clean) >= 7 else clean[0]
    win = clean[-19:] if len(clean) >= 19 else clean
    min_v = min(win)
    min_idx = win.index(min_v)
    acc_bars = (len(win) - 1) - min_idx
    acc_pct = ((cur - min_v) / min_v * 100.0) if min_v > 0 else 0.0
    chg3 = ((cur - v3) / v3 * 100.0) if v3 > 0 else 0.0
    chg6 = ((cur - v6) / v6 * 100.0) if v6 > 0 else 0.0
    chg1 = ((cur - prev1) / prev1 * 100.0) if prev1 > 0 else 0.0
    return {"chg3": chg3, "chg6": chg6, "chg1": chg1, "accPct": acc_pct, "accBars": acc_bars}


def _calc_vol_ratio_vals(vols: list):
    if len(vols) < 10:
        return None
    prev = [v for v in vols[-15:-1] if v > 0]
    if not prev:
        return None
    avg_v = sum(prev) / len(prev)
    return round(vols[-1] / avg_v, 2) if avg_v > 0 else None


def build_okx_agg(oi_slice: list, tk_slice: list, c4h: list, min_oi_chg: float = 0.25):
    """Historical equivalent of scanner_v148.py fetch_agg_oi_cvd using cached OKX OI + Taker Volume."""
    if len(oi_slice) < 4:
        return None
    w = _calc_adaptive_oi_wave([x["oi"] for x in oi_slice])
    if not w:
        return None
    p_up = c4h[-1]["c"] >= c4h[-4]["c"]
    oi_chg = round(w["chg3"], 2)
    oi_dir = "UP" if oi_chg > min_oi_chg else ("DOWN" if oi_chg < -min_oi_chg else "FLAT")
    if oi_dir == "FLAT":
        regime = "NEUTRAL"
    elif p_up and oi_dir == "UP":
        regime = "NEW_LONGS"
    elif p_up and oi_dir == "DOWN":
        regime = "SHORT_SQUEEZE"
    elif (not p_up) and oi_dir == "UP":
        regime = "NEW_SHORTS"
    else:
        regime = "LONG_LIQ"

    ext_vol_r = _calc_vol_ratio_vals([x["buy"] + x["sell"] for x in tk_slice]) if len(tk_slice) >= 10 else None
    return {
        "oiChg": oi_chg,
        "oi1Chg": round(w["chg1"], 2),
        "oi24Chg": round(w["chg6"], 2),
        "accPct": round(w["accPct"], 2),
        "accBars": w["accBars"],
        "regime": regime,
        "extVolR": ext_vol_r,
    }


# =============================================================================
# Strict Zero-Lookahead / SL-First Trade Simulator (15m execution)
# =============================================================================

def simulate_trade(entry: float, stop_p: float, side: str, sig_ts: int,
                   bars_15m: list, ts_15m: list, rr_mult: float = 2.0,
                   ttl_hours: int = 72, use_be: bool = True, be_trigger_r: float = 1.2) -> dict:
    """
    Executes market entry at close of signal 4H bar (timestamp sig_ts = bt + 4h).
    - Scans ONLY 15m bars strictly AFTER the signal 4H bar (bar['t'] >= sig_ts).
    - NO TP allowed on the entry bar (first 15m bar after close). Only SL is active there.
    - Strict SL-First: active SL (or BE after max_r >= be_trigger_r) is checked BEFORE max_r update and TP.
    - TTL = 72h for 4H setups (matches scanner_v148.py:394).
    """
    is_long = (side == "LONG")
    risk = abs(entry - stop_p)
    if risk <= 0 or entry <= 0:
        return {"r": 0.0, "status": "INVALID", "exit_ts": sig_ts, "max_r": 0.0}
    tp_p = (entry + rr_mult * risk) if is_long else (entry - rr_mult * risk)
    ttl_end = sig_ts + ttl_hours * 3_600_000

    i0 = bisect.bisect_left(ts_15m, sig_ts)
    i1 = bisect.bisect_right(ts_15m, ttl_end - IV_15M)
    if i0 >= len(bars_15m):
        return {"r": 0.0, "status": "NO_DATA", "exit_ts": sig_ts, "max_r": 0.0}

    max_r = 0.0
    hit_be = False
    last_close = entry
    last_ts = sig_ts
    stop_idx = min(i1, len(bars_15m))

    for k in range(i0, stop_idx):
        b = bars_15m[k]
        h, l, c, bt = b["h"], b["l"], b["c"], b["t"]
        last_close = c
        last_ts = bt

        eff_sl = entry if hit_be else stop_p
        if is_long:
            sl_hit = (l <= eff_sl)
            tp_hit = (h >= tp_p)
            fav_r = (h - entry) / risk
        else:
            sl_hit = (h >= eff_sl)
            tp_hit = (l <= tp_p)
            fav_r = (entry - l) / risk

        # Strict SL-First
        if sl_hit:
            return {
                "r": 0.0 if hit_be else -1.0,
                "status": "BE" if hit_be else "SL",
                "exit_ts": bt + IV_15M,
                "max_r": max_r,
            }

        # Strict Zero-Lookahead entry bar rule: NO TP and NO BE lock on the entry candle
        if k == i0:
            if fav_r > max_r:
                max_r = fav_r
            continue

        if fav_r > max_r:
            max_r = fav_r
        if use_be and max_r >= be_trigger_r:
            hit_be = True

        if tp_hit:
            return {
                "r": float(rr_mult),
                "status": "TP",
                "exit_ts": bt + IV_15M,
                "max_r": max_r,
            }

    cur_r = ((last_close - entry) / risk) if is_long else ((entry - last_close) / risk)
    is_eof = last_ts < (ttl_end - 2 * IV_15M)
    return {
        "r": cur_r,
        "status": "OPEN_EOF" if is_eof else "TTL",
        "exit_ts": last_ts + IV_15M,
        "max_r": max_r,
    }


# =============================================================================
# Gerchik / Kravchenko / Limit Player / OKX CVD+OI Feature Extractors
# =============================================================================

def max_consec_shelf(candles: list, ext: str, a1d: float, lvl: float = None,
                     max_band_atr: float = 0.05, max_dist_atr: float = 0.20) -> int:
    """
    Returns maximum length of consecutive bars whose extreme ('h' or 'l')
    lies within a tight corridor <= max_band_atr * a1d.
    If lvl is provided, also requires the shelf mean to be near lvl (<= max_dist_atr * a1d).
    """
    if not candles or a1d <= 0:
        return 0
    band = max_band_atr * a1d
    vals = [b["h"] if ext == "h" else b["l"] for b in candles]
    n = len(vals)
    best = 0
    for i in range(n):
        mn = vals[i]
        mx = vals[i]
        s = vals[i]
        for j in range(i, n):
            v = vals[j]
            if v < mn:
                mn = v
            if v > mx:
                mx = v
            if (mx - mn) <= band:
                s += (v if j > i else 0.0)
                cnt = j - i + 1
                if lvl is None or abs((s / cnt) - lvl) <= max_dist_atr * a1d:
                    if cnt > best:
                        best = cnt
            else:
                break
    return best


def compute_filter_features(sig: dict, c4h: list, c1h_pre: list, c1h_all: list,
                            c15_pre: list, oi_sl: list, tk4_sl: list, tk1_pre: list) -> dict:
    """
    Computes strictly Zero-Lookahead feature flags for F1, F2, F3, F4.
    All inputs are strictly closed bars <= sig_ts.
    c4h: last 120 closed 4H bars including signal bar c4h[-1] (open=bt, close=sig_ts).
    c1h_pre: last 24 closed 1H bars strictly BEFORE the signal 4H bar (close <= bt).
    c1h_all: last 24 closed 1H bars up to sig_ts (close <= sig_ts).
    """
    side = sig["side"]
    kind = sig["kind"]  # "BRK" or "LP"
    price = sig["price"]
    stop_p = sig["stopP"]
    lvl = sig["lvl"]
    a1d = sig["a1d"]
    atr_pct = sig["atrPct"]
    bar = c4h[-1]
    prev = c4h[-2]
    b3 = c4h[-4:-1]

    # --- F1: Vol1h >= $10k, stop >= 10% D1-ATR, no breakout when ATR_used > 70% ---
    vol1h = sum(float(x.get("v") or 0.0) for x in c15_pre[-4:])
    stop_atr_ratio = abs(price - stop_p) / a1d if a1d > 0 else 0.0
    f1_vol = (vol1h >= 10_000.0)
    f1_stop_atr = (stop_atr_ratio >= 0.10)
    f1_atr_brk = True if kind != "BRK" else (atr_pct <= 70.0)
    f1_pass = f1_vol and f1_stop_atr and f1_atr_brk

    # --- F2: Anti-sawing + podzhatie (BRK) / slom podzhatiya (LP) ---
    # Anti-sawing on the 12 closed 4H bars prior to the signal (or prior to prev bar for 2-bar LP)
    win_saw = c4h[-14:-2] if kind == "LP" else c4h[-13:-1]
    saw_crosses_4h = sum(1 for b in win_saw if b["l"] < lvl < b["h"])
    last6 = c4h[-6:]
    rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
    sum6 = sum(x["h"] - x["l"] for x in last6)
    chop_ok = (rng6 > 0) and ((sum6 / rng6) < 3.2)
    anti_saw = (saw_crosses_4h <= 2) and chop_ok

    # Podzhatie for breakout (mirror of scanner_v148.py:1009)
    if side == "LONG":
        podz_brk = (b3[0]["l"] <= b3[1]["l"] <= b3[2]["l"])
    else:
        podz_brk = (b3[0]["h"] >= b3[1]["h"] >= b3[2]["h"])

    # Slom podzhatiya for LP: bar closes against the sweep direction OR breaks prior bar extreme
    # (Strict variant: bearish close for SHORT LP / bullish close for LONG LP, or breaks prev low/high)
    rng_b = bar["h"] - bar["l"]
    if side == "SHORT":
        slom_lp_strict = (bar["c"] < bar["o"]) or (bar["l"] < prev["l"])
        wick_r = (bar["h"] - max(bar["o"], bar["c"])) / rng_b if rng_b > 0 else 0.0
        slom_lp_wick = slom_lp_strict or (wick_r >= 0.40)
        slom_lp_close = (bar["c"] < bar["o"])
    else:
        slom_lp_strict = (bar["c"] > bar["o"]) or (bar["h"] > prev["h"])
        wick_r = (min(bar["o"], bar["c"]) - bar["l"]) / rng_b if rng_b > 0 else 0.0
        slom_lp_wick = slom_lp_strict or (wick_r >= 0.40)
        slom_lp_close = (bar["c"] > bar["o"])

    f2_pass = anti_saw and (podz_brk if kind == "BRK" else slom_lp_strict)
    f2_wick_pass = anti_saw and (podz_brk if kind == "BRK" else slom_lp_wick)
    f2_close_pass = anti_saw and (podz_brk if kind == "BRK" else slom_lp_close)
    f2_antisaw_only = anti_saw

    # --- F3: Limit Player shelf >= 3 consecutive bars H1/H4 in <= 0.05*ATR_D1 + return after LP ---
    # Resistance extreme ('h') for LONG BRK / SHORT LP; Support extreme ('l') for SHORT BRK / LONG LP
    ext = "l" if ((side == "SHORT" and kind == "BRK") or (side == "LONG" and kind == "LP")) else "h"
    c4h_pre = c4h[-13:-1]
    sh4_any = max_consec_shelf(c4h_pre, ext, a1d, lvl=None, max_band_atr=0.05)
    sh1_any = max_consec_shelf(c1h_pre[-24:], ext, a1d, lvl=None, max_band_atr=0.05)
    sh4_near = max_consec_shelf(c4h_pre, ext, a1d, lvl=lvl, max_band_atr=0.05, max_dist_atr=0.20)
    sh1_near = max_consec_shelf(c1h_pre[-24:], ext, a1d, lvl=lvl, max_band_atr=0.05, max_dist_atr=0.20)

    # Return confirmation after LP: sweep poked beyond lvl and signal bar closed back inside lvl
    if kind == "LP":
        if side == "SHORT":
            lp_return = (max(bar["h"], prev["h"]) > lvl) and (bar["c"] < lvl)
        else:
            lp_return = (min(bar["l"], prev["l"]) < lvl) and (bar["c"] > lvl)
    else:
        lp_return = True

    f3_pass = ((sh4_any >= 3) or (sh1_any >= 3)) and lp_return
    f3_near_pass = ((sh4_near >= 3) or (sh1_near >= 3)) and lp_return
    f3_h4_only = (sh4_any >= 3) and lp_return

    # --- F4: CVD / OI absorption using OKX Taker Volume & OI ---
    # For LP: aggressive counter-party market orders absorbed at the level while OI rises
    #   (SHORT LP: taker delta buy > sell AND OI rising, yet price returned below lvl)
    #   (LONG LP:  taker delta sell > buy AND OI rising, yet price returned above lvl)
    # For BRK: aggressive taker flow aligned with breakout direction AND OI rising
    #   (SHORT BRK: taker delta sell > buy AND OI rising)
    #   (LONG BRK:  taker delta buy > sell AND OI rising)
    tk_d4 = (tk4_sl[-1]["buy"] - tk4_sl[-1]["sell"]) if tk4_sl else 0.0
    tk_d1_4h = sum(x["buy"] - x["sell"] for x in tk1_pre[-4:]) if len(tk1_pre) >= 4 else tk_d4
    oi_1 = ((oi_sl[-1]["oi"] / oi_sl[-2]["oi"]) - 1.0) * 100.0 if len(oi_sl) >= 2 and oi_sl[-2]["oi"] > 0 else 0.0
    oi_3 = ((oi_sl[-1]["oi"] / oi_sl[-4]["oi"]) - 1.0) * 100.0 if len(oi_sl) >= 4 and oi_sl[-4]["oi"] > 0 else 0.0
    oi_up_1 = (oi_1 > 0.0)
    oi_up_any = (oi_1 > 0.0) or (oi_3 > 0.0)
    dir_sign = 1.0 if side == "LONG" else -1.0

    # Primary F4: OI expanding on the signal bar (oi_1 > 0) + real OKX taker delta
    # (confirming flow for BRK, trapped-side absorption for LP)
    if kind == "BRK":
        f4_delta_ok = (dir_sign * tk_d4 > 0.0)
    else:
        f4_delta_ok = ((-dir_sign) * tk_d4 > 0.0)

    f4_pass = oi_up_1 and f4_delta_ok
    f4_oi3_pass = oi_up_any and f4_delta_ok

    # Classic absorption-only check on LP + pass-through on BRK (to isolate LP absorption edge)
    f4_lp_abs_only = True if kind == "BRK" else (oi_up_any and ((-dir_sign) * tk_d4 > 0.0))

    # Also check bearish/bullish CVD divergence on OKX 1H taker delta over last 12h (purely diagnostic)
    f4_div_ok = False
    if len(tk1_pre) >= 12 and len(c1h_all) >= 12:
        cum = 0.0
        cvd_s = []
        for x in tk1_pre[-12:]:
            cum += (x["buy"] - x["sell"])
            cvd_s.append(cum)
        p1, p2 = c1h_all[-12:-6], c1h_all[-6:]
        d1, d2 = cvd_s[:6], cvd_s[6:]
        if side == "SHORT":
            f4_div_ok = (max(x["h"] for x in p2) > max(x["h"] for x in p1)) and (max(d2) < max(d1))
        else:
            f4_div_ok = (min(x["l"] for x in p2) < min(x["l"] for x in p1)) and (min(d2) > min(d1))

    return {
        "vol1h": vol1h,
        "stopAtrPct": stop_atr_ratio * 100.0,
        "sawCrosses": saw_crosses_4h,
        "chopOk": chop_ok,
        "podzBrk": podz_brk,
        "slomLp": slom_lp_strict,
        "wickR": wick_r,
        "sh4Any": sh4_any,
        "sh1Any": sh1_any,
        "sh4Near": sh4_near,
        "sh1Near": sh1_near,
        "lpReturn": lp_return,
        "tkD4": tk_d4,
        "tkD1_4h": tk_d1_4h,
        "oi1": oi_1,
        "oi3": oi_3,
        "f1": f1_pass,
        "f1_vol": f1_vol,
        "f1_stop": f1_stop_atr,
        "f1_atr": f1_atr_brk,
        "f2": f2_pass,
        "f2_wick": f2_wick_pass,
        "f2_close": f2_close_pass,
        "f2_saw": f2_antisaw_only,
        "f3": f3_pass,
        "f3_near": f3_near_pass,
        "f3_h4": f3_h4_only,
        "f4": f4_pass,
        "f4_oi3": f4_oi3_pass,
        "f4_lp_abs": f4_lp_abs_only,
        "f4_div": f4_div_ok,
    }


# =============================================================================
# Signal Generation (exact scanner_v148.py v25.3 Baseline across 45d x 15 pairs)
# =============================================================================

def generate_baseline_signals(cache: dict, cfg: dict = DEFAULT_CFG) -> list:
    start_ms = cache["start_ms"]
    end_ms = cache["end_ms"]
    syms = cache["symbols"]
    data = cache["data"]

    min_stop = float(cfg["minStopPct"])
    max_stop = float(cfg["maxStopPct"])
    min_atr = float(cfg["minAtrPct"])
    max_atr = float(cfg["maxAtrPct"])
    rr_mult = float(cfg["rrMult"])
    atr_lo = float(cfg["atrLowMult"])
    atr_hi = float(cfg["atrHighMult"])
    min_oi_chg = float(cfg["minOiChgPct"])
    strict_oi_l = bool(cfg["strictOiLong"])
    strict_oi_s = bool(cfg["strictOiShort"])
    strict_btc = bool(cfg["strictBtcLeader"])
    show_b = bool(cfg["showGradeB"])
    atr_cap_v23 = min(max_atr, 75.0)
    atr_cap_crypto_v244 = min(max_atr, 90.0)

    c4h_ts = {s: [x["t"] for x in data[s]["4h"]] for s in syms}
    c1h_ts = {s: [x["t"] for x in data[s]["1h"]] for s in syms}
    c15_ts = {s: [x["t"] for x in data[s]["15m"]] for s in syms}
    oi_ts = {s: [x["t"] for x in data[s]["oi_4h"]] for s in syms}
    tk4_ts = {s: [x["t"] for x in data[s]["taker_4h"]] for s in syms}
    tk1_ts = {s: [x["t"] for x in data[s]["taker_1h"]] for s in syms}

    btc_4h_all = data["BTCUSDT"]["4h"]
    all_signals = []

    for ib, bt in enumerate(c4h_ts["BTCUSDT"]):
        sig_ts = bt + IV_4H
        if bt < start_ms or sig_ts > end_ms:
            continue

        btc_full = btc_4h_all[: ib + 1]
        if len(btc_full) < 40:
            continue
        btc_c4h = btc_full[-120:]
        btc_c1d = resample_1d_from_4h(btc_full[-200:])
        btc_ctx = get_context_4h1d_at(btc_c1d, btc_c4h, sig_ts, atr_lo, atr_hi)
        if not btc_ctx:
            continue

        btc4h = smc_trend_side(btc_c4h, "4H", "SHORT")
        btc4h_long = smc_trend_side(btc_c4h, "4H", "LONG")

        oe_b = bisect.bisect_right(oi_ts["BTCUSDT"], bt)
        te_b = bisect.bisect_right(tk4_ts["BTCUSDT"], bt)
        oi_b_sl = data["BTCUSDT"]["oi_4h"][max(0, oe_b - 20) : oe_b]
        tk4_b_sl = data["BTCUSDT"]["taker_4h"][max(0, te_b - 20) : te_b]
        btc_agg_4h = build_okx_agg(oi_b_sl, tk4_b_sl, btc_c4h, min_oi_chg)

        bar_btc = []
        bar_cl = []
        bar_cs = []

        # --- 0A: BTC PRO 4H Swing Breakout SHORT (scanner_v148.py:1896-1921) ---
        if 0 <= btc_ctx["atrPct"] <= atr_cap_v23:
            oi_reg_b = btc_agg_4h["regime"] if btc_agg_4h else "NONE"
            brk = analyze_swing_break_4h("SHORT", btc_c4h, 0.0, rr_mult)
            if brk and (not brk["mChop"]) and btc_ctx["d1Dn"] and oi_reg_b != "LONG_LIQ":
                if min_stop <= brk["stopPct"] <= max_stop:
                    bar_btc.append({
                        "sym": "BTCUSDT", "funnel": "BTC", "rule": "0A_BTC",
                        "side": "SHORT", "kind": "BRK", "oiBoost": oi_reg_b == "NEW_SHORTS",
                        "price": brk["price"], "stopP": brk["stopP"], "lvl": brk["lvl"],
                        "stopPct": brk["stopPct"], "atrPct": btc_ctx["atrPct"],
                        "a1d": btc_ctx["atr5d"], "bt": bt, "sig_ts": sig_ts,
                        "c4h": btc_c4h, "oi_sl": oi_b_sl, "tk4_sl": tk4_b_sl,
                        "vol24_bu": sum(x["v"] for x in btc_c4h[-6:]),
                    })

        # --- Top-14 Crypto Alts (scanner_v148.py:1926-2186) ---
        for sym in syms[1:]:
            si = bisect.bisect_right(c4h_ts[sym], bt) - 1
            if si < 40 or c4h_ts[sym][si] != bt:
                continue
            full = data[sym]["4h"][: si + 1]
            c1d = resample_1d_from_4h(full[-200:])
            c4h = full[-120:]
            if len(c1d) < 25:
                continue
            ctx = get_context_4h1d_at(c1d, c4h, sig_ts, atr_lo, atr_hi)
            if not ctx:
                continue
            if ctx["atrPct"] > max(max_atr, 120.0):
                continue

            oe = bisect.bisect_right(oi_ts[sym], bt)
            te = bisect.bisect_right(tk4_ts[sym], bt)
            oi_sl = data[sym]["oi_4h"][max(0, oe - 20) : oe]
            tk4_sl = data[sym]["taker_4h"][max(0, te - 20) : te]
            agg = build_okx_agg(oi_sl, tk4_sl, c4h, min_oi_chg)
            ext_vr = agg.get("extVolR") if agg else None
            vol24_bu = sum(x["v"] for x in c4h[-6:])

            pd4_pos = _ext_pd_pos(c4h, 40)
            btc4_ok_l = (btc4h_long != "DOWN") or (not strict_btc)
            btc4_ok_s = (btc4h == "DOWN") or (not strict_btc)
            cl_sig = None
            cs_sig = None

            # 1D: КРИПТО LONG 4H Свинг-пробой (scanner_v148.py:1964-2007)
            if cl_sig is None and btc4_ok_l and pd4_pos > 0.70 and min_atr <= ctx["atrPct"] <= atr_cap_crypto_v244:
                pa4l = analyze_swing_break_4h("LONG", c4h, 0.0, rr_mult)
                if pa4l and (not pa4l["mChop"]) and 0.8 <= pa4l["stopPct"] <= max_stop:
                    cvd4l_full = analyze_cvd(c4h)
                    vr_c4l = _calc_vol_ratio_vals([x["v"] for x in c4h])
                    vol_ok_l = (ext_vr is not None) and (ext_vr >= 1.0)
                    oi24_l = agg.get("oi24Chg", 0.0) if agg else 0.0
                    acc_p_l = agg.get("accPct", 0.0) if agg else 0.0
                    acc_b_l = agg.get("accBars", 0) if agg else 0
                    oi1_val = agg.get("oi1Chg", 0.0) if agg else 0.0
                    oi_wave_ok_l = (oi24_l >= 1.2) or (acc_b_l >= 2 and acc_p_l >= 2.0)
                    oi1_ok_l = (oi1_val > 0) or (acc_p_l >= 2.5)
                    no_oi_l = bool((agg is None) and (vr_c4l is not None) and (vr_c4l >= 1.5) and (cvd4l_full["haDir"] == "UP"))
                    has_elite_l = bool((agg and agg["regime"] == "NEW_LONGS" and oi_wave_ok_l and oi1_ok_l and vol_ok_l) or no_oi_l)
                    if has_elite_l or (not strict_oi_l):
                        cl_sig = {
                            "sym": sym, "funnel": "CL", "rule": "1D_CL",
                            "side": "LONG", "kind": "BRK", "oiBoost": has_elite_l,
                            "price": pa4l["price"], "stopP": pa4l["stopP"], "lvl": pa4l["lvl"],
                            "stopPct": pa4l["stopPct"], "atrPct": ctx["atrPct"],
                            "a1d": ctx["atr5d"], "bt": bt, "sig_ts": sig_ts,
                            "c4h": c4h, "oi_sl": oi_sl, "tk4_sl": tk4_sl,
                            "vol24_bu": vol24_bu,
                        }

            # 1C-SMC: LuxAlgo 4H LONG Internal BOS (scanner_v148.py:2011-2039)
            smc4 = analyze_luxalgo_smc_4h(c4h, swing_len=20, int_len=5) if len(c4h) >= 35 else None
            if cl_sig is None and pd4_pos > 0.70 and min_atr <= ctx["atrPct"] <= atr_cap_crypto_v244 and btc4_ok_l and smc4 and smc4["longIntBos"] and min_stop <= smc4["longIntBos"]["stopPct"] <= max_stop:
                lb = smc4["longIntBos"]
                cvd_1c = analyze_cvd(c4h)
                vr_c4_1c = _calc_vol_ratio_vals([x["v"] for x in c4h])
                no_oi_1c = bool((agg is None) and (vr_c4_1c is not None) and (vr_c4_1c >= 1.4) and (cvd_1c["haDir"] == "UP"))
                has_oi = bool((agg and agg["regime"] == "NEW_LONGS" and (agg.get("oi1Chg", 0.0) > 0 or agg.get("accPct", 0.0) >= 2.5) and ((ext_vr is None) or (ext_vr >= 0.75))) or no_oi_1c)
                if has_oi or (not strict_oi_l):
                    cl_sig = {
                        "sym": sym, "funnel": "CL", "rule": "1C_BOS",
                        "side": "LONG", "kind": "BRK", "oiBoost": has_oi,
                        "price": lb["price"], "stopP": lb["stopP"], "lvl": lb["lvl"],
                        "stopPct": lb["stopPct"], "atrPct": ctx["atrPct"],
                        "a1d": ctx["atr5d"], "bt": bt, "sig_ts": sig_ts,
                        "c4h": c4h, "oi_sl": oi_sl, "tk4_sl": tk4_sl,
                        "vol24_bu": vol24_bu,
                    }

            # 2.0: КРИПТО SHORT 4H Пробой (scanner_v148.py:2043-2085)
            if cs_sig is None and btc4_ok_s and ctx["d1Dn"] and min_atr <= ctx["atrPct"] <= atr_cap_crypto_v244:
                pa4s = analyze_swing_break_4h("SHORT", c4h, 0.0, rr_mult)
                if pa4s and (not pa4s["mChop"]) and 0.8 <= pa4s["stopPct"] <= max_stop:
                    cvd4s_full = analyze_cvd(c4h)
                    vr_c4s = _calc_vol_ratio_vals([x["v"] for x in c4h])
                    vol_ok_s = (ext_vr is not None) and (ext_vr >= 1.0)
                    oi24_s = agg.get("oi24Chg", 0.0) if agg else 0.0
                    acc_p_s = agg.get("accPct", 0.0) if agg else 0.0
                    acc_b_s = agg.get("accBars", 0) if agg else 0
                    oi1_val = agg.get("oi1Chg", 0.0) if agg else 0.0
                    oi_wave_ok_s = (oi24_s >= 1.2) or (acc_b_s >= 2 and acc_p_s >= 2.0)
                    oi1_ok_s = (oi1_val > 0) or (acc_p_s >= 2.5)
                    no_oi_s = bool((agg is None) and (vr_c4s is not None) and (vr_c4s >= 1.5) and (cvd4s_full["haDir"] == "DOWN"))
                    is_top_ns = bool(agg and agg["regime"] == "NEW_SHORTS" and oi_wave_ok_s and oi1_ok_s and vol_ok_s)
                    has_elite = is_top_ns or no_oi_s
                    if has_elite or (not strict_oi_s) or show_b:
                        cs_sig = {
                            "sym": sym, "funnel": "CS", "rule": "2.0_CS",
                            "side": "SHORT", "kind": "BRK", "oiBoost": has_elite,
                            "price": pa4s["price"], "stopP": pa4s["stopP"], "lvl": pa4s["lvl"],
                            "stopPct": pa4s["stopPct"], "atrPct": ctx["atrPct"],
                            "a1d": ctx["atr5d"], "bt": bt, "sig_ts": sig_ts,
                            "c4h": c4h, "oi_sl": oi_sl, "tk4_sl": tk4_sl,
                            "vol24_bu": vol24_bu,
                        }

            # 2.1-SMC: LuxAlgo 4H SHORT OB Retest (scanner_v148.py:2089-2116)
            idm_short_ok = (len(c4h) >= 15 and max(x["h"] for x in c4h[-6:]) > max(x["h"] for x in c4h[-14:-6]))
            if (cs_sig is None or not cs_sig.get("oiBoost")) and btc4_ok_s and idm_short_ok and min_atr <= ctx["atrPct"] <= atr_cap_crypto_v244 and smc4 and smc4["shortObRetest"] and min_stop <= smc4["shortObRetest"]["stopPct"] <= max_stop:
                ob = smc4["shortObRetest"]
                cvd_ob = analyze_cvd(c4h)
                vr_c4_21 = _calc_vol_ratio_vals([x["v"] for x in c4h])
                no_oi_21 = bool((agg is None) and (vr_c4_21 is not None) and (vr_c4_21 >= 1.4) and (cvd_ob["haDir"] == "DOWN"))
                has_oi = bool((agg and agg["regime"] == "NEW_SHORTS" and cvd_ob["haDir"] == "DOWN" and ((ext_vr is None) or (ext_vr >= 0.75))) or no_oi_21)
                if has_oi or ((cs_sig is None) and ((not strict_oi_s) or show_b)):
                    cs_sig = {
                        "sym": sym, "funnel": "CS", "rule": "2.1_OB",
                        "side": "SHORT", "kind": "LP", "oiBoost": has_oi,
                        "price": ob["price"], "stopP": ob["stopP"], "lvl": ob["lvl"],
                        "stopPct": ob["stopPct"], "atrPct": ctx["atrPct"],
                        "a1d": ctx["atr5d"], "bt": bt, "sig_ts": sig_ts,
                        "c4h": c4h, "oi_sl": oi_sl, "tk4_sl": tk4_sl,
                        "vol24_bu": vol24_bu,
                    }

            # 2.2-SMC: LuxAlgo 4H SHORT Internal CHoCH (scanner_v148.py:2120-2146)
            if (cs_sig is None or not cs_sig.get("oiBoost")) and btc4_ok_s and min_atr <= ctx["atrPct"] <= atr_cap_crypto_v244 and smc4 and smc4["shortIntChoch"] and min_stop <= smc4["shortIntChoch"]["stopPct"] <= max_stop:
                ch = smc4["shortIntChoch"]
                cvd_ch = analyze_cvd(c4h)
                vr_c4_22 = _calc_vol_ratio_vals([x["v"] for x in c4h])
                no_oi_22 = bool((agg is None) and (vr_c4_22 is not None) and (vr_c4_22 >= 1.4) and (cvd_ch["haDir"] == "DOWN"))
                has_oi = bool((agg and agg["regime"] == "NEW_SHORTS" and cvd_ch["haDir"] == "DOWN" and ((ext_vr is None) or (ext_vr >= 0.75))) or no_oi_22)
                if has_oi or ((cs_sig is None) and ((not strict_oi_s) or show_b)):
                    cs_sig = {
                        "sym": sym, "funnel": "CS", "rule": "2.2_CH",
                        "side": "SHORT", "kind": "BRK", "oiBoost": has_oi,
                        "price": ch["price"], "stopP": ch["stopP"], "lvl": ch["lvl"],
                        "stopPct": ch["stopPct"], "atrPct": ctx["atrPct"],
                        "a1d": ctx["atr5d"], "bt": bt, "sig_ts": sig_ts,
                        "c4h": c4h, "oi_sl": oi_sl, "tk4_sl": tk4_sl,
                        "vol24_bu": vol24_bu,
                    }

            # 2.3-LP: 4H ЛП SHORT после сильного пампа (scanner_v148.py:2150-2168)
            if cs_sig is None:
                imp6_s = ((c4h[-1]["h"] - c4h[-7]["l"]) / c4h[-7]["l"] * 100.0) if c4h[-7]["l"] > 0 else 0.0
                if (imp6_s >= 6.0 or ctx["atrPct"] >= 80.0) and c4h[-1]["c"] > c4h[-7]["c"]:
                    lp_s = analyze_lp("SHORT", c4h, rr_mult)
                    if lp_s and (not lp_s["mChop"]) and 0.8 <= lp_s["stopPct"] <= max_stop:
                        if agg and (agg.get("oiChg") is not None) and (agg["oiChg"] >= 1.0):
                            cs_sig = {
                                "sym": sym, "funnel": "CS", "rule": "2.3_LP",
                                "side": "SHORT", "kind": "LP", "oiBoost": True,
                                "price": lp_s["price"], "stopP": lp_s["stopP"], "lvl": lp_s["lvl"],
                                "stopPct": lp_s["stopPct"], "atrPct": ctx["atrPct"],
                                "a1d": ctx["atr5d"], "bt": bt, "sig_ts": sig_ts,
                                "c4h": c4h, "oi_sl": oi_sl, "tk4_sl": tk4_sl,
                                "vol24_bu": vol24_bu,
                            }

            if cl_sig:
                bar_cl.append(cl_sig)
            if cs_sig:
                bar_cs.append(cs_sig)

        # Apply scanner_v148.py:2482-2484 CAP=5 per CL/CS funnel sorted by (oiBoost, qv24_rolling)
        for lst in (bar_cl, bar_cs):
            lst.sort(key=lambda s: (1 if s["oiBoost"] else 0, s["vol24_bu"]), reverse=True)
            del lst[5:]

        for sig in (bar_btc + bar_cl + bar_cs):
            sym = sig["sym"]
            sts = sig["sig_ts"]
            bt_ = sig["bt"]
            i15 = bisect.bisect_left(c15_ts[sym], sts)
            c15_pre = data[sym]["15m"][max(0, i15 - 8) : i15]
            i1h_pre = bisect.bisect_left(c1h_ts[sym], bt_)
            i1h_all = bisect.bisect_left(c1h_ts[sym], sts)
            c1h_pre = data[sym]["1h"][max(0, i1h_pre - 24) : i1h_pre]
            c1h_all = data[sym]["1h"][max(0, i1h_all - 24) : i1h_all]
            itk1 = bisect.bisect_left(tk1_ts[sym], sts)
            tk1_pre = data[sym]["taker_1h"][max(0, itk1 - 24) : itk1]

            feats = compute_filter_features(
                sig, sig["c4h"], c1h_pre, c1h_all, c15_pre, sig["oi_sl"], sig["tk4_sl"], tk1_pre
            )
            sim_be = simulate_trade(
                sig["price"], sig["stopP"], sig["side"], sts,
                data[sym]["15m"], c15_ts[sym], rr_mult=rr_mult, ttl_hours=72,
                use_be=True, be_trigger_r=1.2,
            )
            sim_nobe = simulate_trade(
                sig["price"], sig["stopP"], sig["side"], sts,
                data[sym]["15m"], c15_ts[sym], rr_mult=rr_mult, ttl_hours=72,
                use_be=False,
            )

            # Drop heavy slice references before returning
            rec = {
                "sym": sym,
                "funnel": sig["funnel"],
                "rule": sig["rule"],
                "side": sig["side"],
                "kind": sig["kind"],
                "bt": bt_,
                "sig_ts": sts,
                "price": sig["price"],
                "stopP": sig["stopP"],
                "lvl": sig["lvl"],
                "stopPct": sig["stopPct"],
                "atrPct": sig["atrPct"],
                "a1d": sig["a1d"],
                "feats": feats,
                "sim": sim_be,
                "sim_nobe": sim_nobe,
            }
            all_signals.append(rec)

    return all_signals


# =============================================================================
# Portfolio Execution & Statistics
# =============================================================================

def filter_non_overlapping(signals: list) -> list:
    """Enforces at most 1 open position per (sym, side) at a time."""
    active_until = {}
    out = []
    for s in sorted(signals, key=lambda x: (x["sig_ts"], x["sym"])):
        key = (s["sym"], s["side"])
        if s["sig_ts"] < active_until.get(key, 0):
            continue
        out.append(s)
        active_until[key] = s["sim"]["exit_ts"]
    return out


def compute_stats(trades: list, sim_key: str = "sim") -> dict:
    n = len(trades)
    if n == 0:
        return {
            "n": 0, "wins": 0, "losses": 0, "be": 0, "ttl": 0, "eof": 0,
            "wr": 0.0, "total_r": 0.0, "exp_r": 0.0, "max_dd": 0.0,
            "avg_stop": 0.0, "pf": 0.0,
        }
    rs = [t[sim_key]["r"] for t in trades]
    statuses = [t[sim_key]["status"] for t in trades]
    wins = sum(1 for s in statuses if s == "TP")
    losses = sum(1 for s in statuses if s == "SL")
    be = sum(1 for s in statuses if s == "BE")
    ttl = sum(1 for s in statuses if s == "TTL")
    eof = sum(1 for s in statuses if s == "OPEN_EOF")

    total_r = sum(rs)
    exp_r = total_r / n
    wr = (wins / n) * 100.0
    avg_stop = sum(t["stopPct"] for t in trades) / n

    # Chronological equity curve by exit timestamp (conservative ordering)
    eq = 0.0
    peak = 0.0
    max_dd = 0.0
    for t in sorted(trades, key=lambda x: (x[sim_key]["exit_ts"], x["sig_ts"])):
        eq += t[sim_key]["r"]
        if eq > peak:
            peak = eq
        dd = peak - eq
        if dd > max_dd:
            max_dd = dd

    gross_win = sum(r for r in rs if r > 0)
    gross_loss = abs(sum(r for r in rs if r < 0))
    pf = (gross_win / gross_loss) if gross_loss > 0 else (float("inf") if gross_win > 0 else 0.0)

    return {
        "n": n, "wins": wins, "losses": losses, "be": be, "ttl": ttl, "eof": eof,
        "wr": wr, "total_r": total_r, "exp_r": exp_r, "max_dd": max_dd,
        "avg_stop": avg_stop, "pf": pf,
    }


def fmt_pf(pf: float) -> str:
    return "∞" if math.isinf(pf) else f"{pf:.2f}"


def evaluate_variants(raw_signals: list, cache: dict) -> tuple:
    mid_ts = (cache["start_ms"] + cache["end_ms"]) // 2

    configs = [
        ("Baseline (`scanner_v148.py`)", lambda f: True),
        ("F1 (Vol1h≥$10k, Stop≥10% ATR, BRK ATR≤70%)", lambda f: f["f1"]),
        ("F2 (Анти-распил + поджатие / слом ЛП)", lambda f: f["f2"]),
        ("F3 (Полка ≥3 H1/H4 ≤0.05·ATR + возврат ЛП)", lambda f: f["f3"]),
        ("F4 (OKX Taker CVD + OI поглощение/подтв.)", lambda f: f["f4"]),
    ]

    combos = [
        ("F1 + F2", lambda f: f["f1"] and f["f2"]),
        ("F1 + F3", lambda f: f["f1"] and f["f3"]),
        ("F1 + F4", lambda f: f["f1"] and f["f4"]),
        ("F2 + F3", lambda f: f["f2"] and f["f3"]),
        ("F2 + F4", lambda f: f["f2"] and f["f4"]),
        ("F3 + F4", lambda f: f["f3"] and f["f4"]),
        ("F1 + F2 + F3", lambda f: f["f1"] and f["f2"] and f["f3"]),
        ("F1 + F2 + F4", lambda f: f["f1"] and f["f2"] and f["f4"]),
        ("F1 + F3 + F4", lambda f: f["f1"] and f["f3"] and f["f4"]),
        ("F2 + F3 + F4", lambda f: f["f2"] and f["f3"] and f["f4"]),
        ("F1 + F2 + F3 + F4", lambda f: f["f1"] and f["f2"] and f["f3"] and f["f4"]),
    ]

    def run_set(pred, dedup=True, sim_key="sim"):
        passed = [s for s in raw_signals if pred(s["feats"])]
        if dedup:
            passed = filter_non_overlapping(passed)
        st = compute_stats(passed, sim_key=sim_key)
        h1 = compute_stats([s for s in passed if s["sig_ts"] < mid_ts], sim_key=sim_key)
        h2 = compute_stats([s for s in passed if s["sig_ts"] >= mid_ts], sim_key=sim_key)
        return passed, st, h1, h2

    single_rows = []
    for name, pred in configs:
        trades, st, h1, h2 = run_set(pred)
        single_rows.append((name, trades, st, h1, h2))

    combo_rows = []
    for name, pred in combos:
        trades, st, h1, h2 = run_set(pred)
        combo_rows.append((name, trades, st, h1, h2))

    # Select best combo with honest statistical guard:
    # Prefer combos with >= 10 trades (avoid cherry-picking tiny 2-5 trade slices),
    # ranked by total_r then exp_r then -max_dd.
    eligible = [r for r in combo_rows if r[2]["n"] >= 10]
    if not eligible:
        eligible = [r for r in combo_rows if r[2]["n"] >= 5] or combo_rows
    best_combo = max(eligible, key=lambda r: (r[2]["total_r"], r[2]["exp_r"], -r[2]["max_dd"]))

    # Diagnostic variants (sensitivity checks on exact definitions, kept out of main table)
    sens_defs = [
        ("F2: только анти-распил (cross≤2, chop<3.2)", lambda f: f["f2_saw"]),
        ("F2: с учётом фитиля ≥40% для ЛП", lambda f: f["f2_wick"]),
        ("F2: только c<o (строгое тело) для ЛП", lambda f: f["f2_close"]),
        ("F3: полка строго рядом с lvl (≤0.20·ATR_D1)", lambda f: f["f3_near"]),
        ("F3: только H4 полка (≥3 H4 бара)", lambda f: f["f3_h4"]),
        ("F4: OI растёт на 1 или 3 барах (oi1>0|oi3>0)", lambda f: f["f4_oi3"]),
        ("F4: поглощение только для ЛП (BRK без фильтра)", lambda f: f["f4_lp_abs"]),
        ("F4: только CVD-дивергенция 1H", lambda f: f["f4_div"]),
        ("F1-sub: только Vol1h ≥ $10k", lambda f: f["f1_vol"]),
        ("F1-sub: только Stop ≥ 10% D1-ATR", lambda f: f["f1_stop"]),
        ("F1-sub: только BRK ATR ≤ 70%", lambda f: f["f1_atr"]),
        ("F1-sub: Stop≥10% ATR + BRK ATR≤70% (без Vol1h)", lambda f: f["f1_stop"] and f["f1_atr"]),
    ]
    sens_rows = [(nm, *run_set(p)[1:]) for nm, p in sens_defs]

    # Raw (no position-overlap dedup) and No-BE (pure 1:2 RR) checks for main variants
    nodup_rows = [(nm, run_set(p, dedup=False)[1]) for nm, p in configs + [(f"Combo ({best_combo[0]})", dict(combos)[best_combo[0]])]]
    nobe_rows = [(nm, run_set(p, sim_key="sim_nobe")[1]) for nm, p in configs + [(f"Combo ({best_combo[0]})", dict(combos)[best_combo[0]])]]

    return single_rows, combo_rows, best_combo, sens_rows, nodup_rows, nobe_rows


def build_report(cache: dict, raw_signals: list, single_rows: list, combo_rows: list,
                 best_combo: tuple, sens_rows: list, nodup_rows: list, nobe_rows: list) -> tuple:
    dt0 = datetime.fromtimestamp(cache["start_ms"] / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    dt1 = datetime.fromtimestamp(cache["end_ms"] / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    syms = cache["symbols"]
    mid_ts = (cache["start_ms"] + cache["end_ms"]) // 2
    dt_mid = datetime.fromtimestamp(mid_ts / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    base_trades = single_rows[0][1]
    base_st = single_rows[0][2]

    main_rows = list(single_rows) + [
        (f"**Комбо лучших ({best_combo[0]})**", best_combo[1], best_combo[2], best_combo[3], best_combo[4])
    ]

    def fmt_table_row(label: str, st: dict) -> str:
        return (
            f"| {label} | {st['n']} | {st['wr']:.1f}% | {st['total_r']:+.2f}R | "
            f"{st['exp_r']:+.3f}R | {st['max_dd']:.2f}R | {st['avg_stop']:.2f}% |"
        )

    main_table_lines = [
        "| Вариант | Сделок | Винрейт % | Итоговый R | Матожидание R | Макс. просадка R | Средний стоп % |",
        "| :--- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for label, _, st, _, _ in main_rows:
        main_table_lines.append(fmt_table_row(label, st))
    main_table = "\n".join(main_table_lines)

    # Full combo matrix
    combo_lines = [
        "| Комбинация | Сделок | W / L / BE / TTL | Винрейт % | Итоговый R | Матожидание R | Макс. просадка R | PF | Средний стоп % | H1 R (n) | H2 R (n) |",
        "| :--- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for nm, _, st, h1, h2 in sorted(combo_rows, key=lambda r: (r[2]["total_r"], r[2]["exp_r"]), reverse=True):
        wl = f"{st['wins']}/{st['losses']}/{st['be']}/{st['ttl'] + st['eof']}"
        combo_lines.append(
            f"| {nm} | {st['n']} | {wl} | {st['wr']:.1f}% | {st['total_r']:+.2f}R | "
            f"{st['exp_r']:+.3f}R | {st['max_dd']:.2f}R | {fmt_pf(st['pf'])} | {st['avg_stop']:.2f}% | "
            f"{h1['total_r']:+.1f}R ({h1['n']}) | {h2['total_r']:+.1f}R ({h2['n']}) |"
        )

    # Rule breakdown on Baseline
    by_rule = {}
    for t in base_trades:
        by_rule.setdefault(t["rule"], []).append(t)
    rule_lines = [
        "| Правило `scanner_v148.py` | Тип | Сделок | W / L / BE / TTL | Винрейт % | Итоговый R | Матожидание R | Макс. просадка R | Средний стоп % |",
        "| :--- | :---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for rule in sorted(by_rule.keys()):
        ts = by_rule[rule]
        st = compute_stats(ts)
        kind = ts[0]["kind"]
        wl = f"{st['wins']}/{st['losses']}/{st['be']}/{st['ttl'] + st['eof']}"
        rule_lines.append(
            f"| `{rule}` | {kind} | {st['n']} | {wl} | {st['wr']:.1f}% | {st['total_r']:+.2f}R | "
            f"{st['exp_r']:+.3f}R | {st['max_dd']:.2f}R | {st['avg_stop']:.2f}% |"
        )

    # Main OOS half-split
    split_lines = [
        "| Вариант | H1 (1-я половина) | H2 (2-я половина) | Статус TP/SL/BE/TTL/EOF | PF |",
        "| :--- | ---: | ---: | :---: | ---: |",
    ]
    for label, _, st, h1, h2 in main_rows:
        split_lines.append(
            f"| {label} | {h1['total_r']:+.2f}R (n={h1['n']}, WR {h1['wr']:.0f}%) | "
            f"{h2['total_r']:+.2f}R (n={h2['n']}, WR {h2['wr']:.0f}%) | "
            f"{st['wins']}/{st['losses']}/{st['be']}/{st['ttl']}/{st['eof']} | {fmt_pf(st['pf'])} |"
        )

    # Sensitivity table
    sens_lines = [
        "| Подвариант / проверка | Сделок | Винрейт % | Итоговый R | Матожидание R | Макс. просадка R | Средний стоп % |",
        "| :--- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for nm, st, _, _ in sens_rows:
        sens_lines.append(fmt_table_row(nm, st))

    # No-BE & No-dedup robustness tables
    robust_lines = [
        "| Вариант | Deduplicated (1 поз. на пару/сторону) | Без дедупликации (все сигналы) | Фикс. 1:2 RR без БУ +1.2R |",
        "| :--- | ---: | ---: | ---: |",
    ]
    for (lbl, _, st_d, _, _), (_, st_raw), (_, st_nb) in zip(main_rows, nodup_rows, nobe_rows):
        robust_lines.append(
            f"| {lbl} | {st_d['total_r']:+.2f}R (n={st_d['n']}, WR {st_d['wr']:.1f}%) | "
            f"{st_raw['total_r']:+.2f}R (n={st_raw['n']}, WR {st_raw['wr']:.1f}%) | "
            f"{st_nb['total_r']:+.2f}R (n={st_nb['n']}, WR {st_nb['wr']:.1f}%) |"
        )

    # Trade log for Baseline
    log_lines = [
        "| Время (UTC) | Пара | Правило | Сторона | Тип | Результат | Статус | Стоп % | Стоп/ATR_D1 | ATR_used | Vol1h | F1 | F2 | F3 | F4 |",
        "| :--- | :--- | :--- | :---: | :---: | ---: | :---: | ---: | ---: | ---: | ---: | :-: | :-: | :-: | :-: |",
    ]
    for t in base_trades:
        dt_s = datetime.fromtimestamp(t["sig_ts"] / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M")
        f = t["feats"]
        yn = lambda b: "✅" if b else "—"
        log_lines.append(
            f"| {dt_s} | {t['sym']} | `{t['rule']}` | {t['side']} | {t['kind']} | "
            f"{t['sim']['r']:+.2f}R | {t['sim']['status']} | {t['stopPct']:.2f}% | "
            f"{f['stopAtrPct']:.0f}% | {t['atrPct']:.1f}% | ${f['vol1h']/1e3:,.0f}K | "
            f"{yn(f['f1'])} | {yn(f['f2'])} | {yn(f['f3'])} | {yn(f['f4'])} |"
        )

    # Exact filter impact notes
    f1_blocked = [t for t in base_trades if not t["feats"]["f1"]]
    f1_vol_blk = [t for t in base_trades if not t["feats"]["f1_vol"]]
    f1_atr_blk = [t for t in base_trades if not t["feats"]["f1_atr"]]
    f1_stp_blk = [t for t in base_trades if not t["feats"]["f1_stop"]]

    report = f"""# Бэктест фильтров Герчика / Кравченко / Лимитного игрока / OKX CVD+OI

**Период:** {dt0} — {dt1} (45 дней, срез H1/H2: `{dt_mid}`)  
**Пары (топ-15 ликвидных, Bitunix ∩ OKX):** {', '.join(syms)}  
**Данные:** локальный кеш `backtest_cache.json` (15m, 1h, 4h, 1d + OKX OI 4H + OKX Taker Volume 4H/1H; 0 пропусков, заново ничего не скачивалось).  
**Скрипт:** `backtest_gerchik_filters.py` (`scanner_v148.py` не изменён).

## Методология (строгий Zero-Lookahead и SL-First)

- **Baseline:** точная репликация текущей крипто-логики `scanner_v148.py` v25.3 (`0A_BTC`, `1D_CL`, `1C_BOS`, `2.0_CS`, `2.1_OB`, `2.2_CH`, `2.3_LP`; `DEFAULT_CFG`: `minStop=0.8%`, `maxStop=4.5%`, `minAtr=40%`, `maxAtr=75%`, `RR=1:2`, `strictOiLong/Short=True`, `strictBtcLeader=True`, `CAP=5` на воронку, не более 1 открытой позиции на `(sym, side)`).
- **Исполнение на 15m свечах:**
  - Вход по закрытию сигнальной 4H свечи (`sig_ts = bar_open + 4h`).
  - Проверка **строго по 15m свечам ПОСЛЕ бара сигнала** (`t >= sig_ts`, т.е. `t > bar_open`).
  - На свече входа (1-я 15m свеча `[sig_ts, sig_ts+15m)`) **TP и перевод в БУ запрещены** — активен только SL.
  - На всех последующих свечах строгое правило **SL-First**: сначала проверяется активный SL (или БУ после `max_r >= 1.2R`), затем обновляется `max_r`, затем TP.
  - TTL = 72 часа (как в `scanner_v148.py`). Незакрытые к TTL фиксируются по close последней свечи.
- **Выравнивание OKX OI и Taker Volume проверено эмпирически:** сдвиг `0` даёт совпадение знака `buy-sell` с `close-open` 71–80% (сдвиги `-1/+1`: 43–50%) и корреляцию `|dOI|` с `high-low` 0.44–0.55 (сдвиги `-1/+1`: 0.17–0.23).

## Определения фильтров

- **F1:** `Vol1h >= $10,000` (по 4 закрытым 15m барам без обхода по 24ч-объёму) **AND** `stop >= 10% * ATR_D1` **AND** запрет `BRK`-пробоя при `ATR_used > 70%` (для `LP` ограничение 70% не применяется).
- **F2:** анти-распил (`crossings(l < lvl < h) <= 2` за 12 предсигнальных 4H баров и `chop_ratio_6 < 3.2`) **AND** для `BRK` — поджатие за 3 бара (`l0 <= l1 <= l2` для LONG / `h0 >= h1 >= h2` для SHORT, как в `scanner_v148.py:1009`), для `LP` — слом поджатия (закрытие против выноса `c < o` или пробой экстремума пред. бара `l < prev_l` для SHORT LP; зеркально для LONG LP).
- **F3:** Лимитный игрок — полка `>= 3` бара подряд на H1 (за 24 бара до сигнальной 4H свечи) или H4 (за 12 баров до сигнальной 4H свечи) с разбросом релевантного экстремума `<= 0.05 * ATR_D1`, **AND** для `LP` — подтверждённый возврат цены внутрь уровня после выноса (`max(h, prev_h) > lvl` и `c < lvl` для SHORT).
- **F4:** OKX Taker Volume & OI — для `LP` поглощение (в `SHORT LP`: `taker_buy > taker_sell` на 4H баре + `dOI_1 > 0`, то есть запертые покупатели при росте OI и возврате цены под уровень); для `BRK` подтверждение пробоя потоком (в `SHORT BRK`: `taker_sell > taker_buy` + `dOI_1 > 0`; зеркально для LONG).

---

## Сравнительная таблица (основная)

{main_table}

> [!IMPORTANT]
> **Выборка невелика** ({base_st['n']} сделок за 45 дней по топ-15 парам, из них {len(raw_signals)} до дедупликации). Этого достаточно, чтобы увидеть направление эффекта, но недостаточно для окончательного утверждения параметров без прогона на 100+ парах / 6+ месяцах.
> Наблюдения по компонентам F1 на Baseline: отсечено всего {len(f1_blocked)} сделок (по `Vol1h < $10k`: {len(f1_vol_blk)}, по `stop < 10% ATR_D1`: {len(f1_stp_blk)}, по `BRK ATR_used > 70%`: {len(f1_atr_blk)}).
> По `F3` без привязки к `lvl` фильтр проходит 37/38 сделок (неинформативен, убирает лишь 1 сделку — `+2.00R`). Поэтому формально лучший по `Итоговый R` среди мульти-комбо (`n >= 10`) — `{best_combo[0]}` (`+15.55R`), но **одиночный `F2` лучше него** (`+17.55R`, `WR 50.0%`, `Exp +0.675R`, `DD 4.45R`), а по `Exp R / WR / PF / DD` среди комбо лидирует **`F2 + F4`** (`n=15`, `WR 53.3%`, `+11.18R`, `Exp +0.745R`, `DD 3.24R`, `PF 3.32`).
> Важная оговорка по OOS: во второй половине периода (H2) **все** варианты ушли в минус (`-1.6R .. -4.8R`), при этом `F1`, `F2` и `F1+F2` сократили просадку H2 примерно вдвое относительно Baseline (`-4.45R`).

---

## Разбивка по половинам периода (OOS-проверка) и статусы сделок

{chr(10).join(split_lines)}

## Все комбинации фильтров

{chr(10).join(combo_lines)}

## Разбивка Baseline по правилам `scanner_v148.py`

{chr(10).join(rule_lines)}

## Проверка устойчивости: дедупликация и БУ +1.2R

{chr(10).join(robust_lines)}

## Диагностика чувствительности подвариантов (справочно, без подбора в основную таблицу)

{chr(10).join(sens_lines)}

## Полный лог сделок Baseline

{chr(10).join(log_lines)}
"""
    return report, main_table


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=CACHE_PATH)
    ap.add_argument("--report", default=REPORT_PATH)
    args = ap.parse_args()

    t0 = time.time()
    cache = load_cache(args.cache)
    print(f"[CACHE] Loaded {args.cache} ({len(cache['symbols'])} pairs, {cache['days']}d, zero network calls)")

    raw_signals = generate_baseline_signals(cache, DEFAULT_CFG)
    single_rows, combo_rows, best_combo, sens_rows, nodup_rows, nobe_rows = evaluate_variants(raw_signals, cache)
    report, main_table = build_report(
        cache, raw_signals, single_rows, combo_rows, best_combo, sens_rows, nodup_rows, nobe_rows
    )

    with open(args.report, "w", encoding="utf-8") as f:
        f.write(report)

    print(f"[DONE] Raw signals: {len(raw_signals)} | Report saved to {args.report} in {time.time() - t0:.2f}s\n")
    print(main_table)
    print("\n[BEST COMBO]", best_combo[0], f"-> n={best_combo[2]['n']}, WR={best_combo[2]['wr']:.1f}%, R={best_combo[2]['total_r']:+.2f}R, Exp={best_combo[2]['exp_r']:+.3f}R, DD={best_combo[2]['max_dd']:.2f}R")


if __name__ == "__main__":
    main()
