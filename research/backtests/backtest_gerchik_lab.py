#!/usr/bin/env python3
"""
Multi-Strategy Research Lab on 180-Day Cache (25 pairs, 100% OKX OI & Taker Volume).
Strict Zero-Lookahead, SL-First, Fee-Adjusted (0.08% round-trip), 6-Month OOS Audit.

Tests 6 distinct Gerchik / Kravchenko / Microstructure strategy families symmetrically (LONG + SHORT):
  S1: D1_BRK_1H      - Gerchik D1-level breakout on 1H with podzhatie & ATR fuel <= 70%
  S2: D1_LP_1H       - Gerchik D1-level false breakout (LP) on 1H (All / With-Trend / Overextended ATR>=75%)
  S3: D1_BOUNCE_1H   - Gerchik D1-level bounce (BSU -> BPU1 -> BPU2) on 1H
  S4: TREND_PB_1H    - D1+4H trend pullback + 1H structure resumption with volume expansion
  S5: OI_CVD_MOM_1H  - 20-bar channel breakout confirmed by real OKX OI expansion + Taker Delta + D1 trend
  S6: BASE_BRK_1H    - Tight 1H volatility accumulation/base breakout with D1 trend & volume surge
"""

import bisect
import json
import math
import os
import sys
import time
from datetime import datetime, timezone

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import backtest_gerchik_filters as bgf

CACHE_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
REPORT_PATH = os.path.join(SCRIPT_DIR, "backtest_lab_180d.md")

IV_15M = bgf.IV_15M
IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D

FEE_RT_PCT = 0.08  # 0.08% realistic round-trip taker/maker + slippage


# =============================================================================
# Pure Zero-Lookahead Helper Indicators
# =============================================================================

def calc_ema(vals: list, period: int) -> list:
    if not vals:
        return []
    k = 2.0 / (period + 1.0)
    out = [vals[0]]
    for v in vals[1:]:
        out.append(v * k + out[-1] * (1.0 - k))
    return out


def precompute_d1_levels(c1d: list) -> dict:
    """
    For each closed D1 bar index `di`, returns confirmed D1 levels strictly available
    BEFORE day `di` opens (i.e. using only closed bars <= di-1, pivot confirmed at di-2 or earlier).
    Zero lookahead guaranteed.
    """
    n = len(c1d)
    closes = [x["c"] for x in c1d]
    ema10 = calc_ema(closes, 10)
    ema21 = calc_ema(closes, 21)

    # Precompute daily ATR5 for each day index using strictly prior closed days
    info = {}
    for di in range(10, n):
        # Strictly closed days prior to day di: c1d[:di]
        # Note: calc_clean_daily_atr5 uses c1d[:-1], so passing c1d[:di+1] uses c1d[:di] (closed!)
        a1d = bgf.calc_clean_daily_atr5(c1d[: di + 1], 0.5, 2.0)
        if a1d <= 0:
            continue

        # D1 trend from strictly closed prior days (di-1)
        d1_up = (ema10[di - 1] > ema21[di - 1]) and (closes[di - 1] > ema21[di - 1])
        d1_dn = (ema10[di - 1] < ema21[di - 1]) and (closes[di - 1] < ema21[di - 1])

        # Confirmed D1 swing highs & lows in lookback [di-35 .. di-2] (pivot p needs p-2..p+1 <= di-1)
        res_lvls = []
        sup_lvls = []
        lo_idx = max(2, di - 35)
        for p in range(di - 2, lo_idx - 1, -1):
            hi_p = c1d[p]["h"]
            lo_p = c1d[p]["l"]
            if hi_p >= max(c1d[j]["h"] for j in range(p - 2, p + 2)):
                res_lvls.append(hi_p)
            if lo_p <= min(c1d[j]["l"] for j in range(p - 2, p + 2)):
                sup_lvls.append(lo_p)

        # Also add 15-day closed D1 High / Low (classic Gerchik BSU extreme)
        win15 = c1d[max(0, di - 15) : di]
        hi15 = max(x["h"] for x in win15)
        lo15 = min(x["l"] for x in win15)
        if hi15 not in res_lvls:
            res_lvls.append(hi15)
        if lo15 not in sup_lvls:
            sup_lvls.append(lo15)

        # Deduplicate levels within 0.15 * a1d
        def dedup(lvls):
            out = []
            for lv in lvls:
                if all(abs(lv - x) > 0.15 * a1d for x in out):
                    out.append(lv)
            return out[:6]

        info[c1d[di]["t"]] = {
            "a1d": a1d,
            "d1_up": d1_up,
            "d1_dn": d1_dn,
            "res": dedup(res_lvls),
            "sup": dedup(sup_lvls),
            "day_open": c1d[di]["o"],
        }
    return info


def precompute_btc_trend_1h(btc_1h: list) -> dict:
    """Zero-lookahead BTC 1H/4H trend map keyed by closed 1H bar open timestamp `t`."""
    closes = [x["c"] for x in btc_1h]
    e20 = calc_ema(closes, 20)
    e50 = calc_ema(closes, 50)
    out = {}
    for i in range(50, len(btc_1h)):
        t = btc_1h[i]["t"]
        if closes[i] > e50[i] and e20[i] > e50[i]:
            out[t] = "UP"
        elif closes[i] < e50[i] and e20[i] < e50[i]:
            out[t] = "DOWN"
        else:
            out[t] = "FLAT"
    return out


# =============================================================================
# Signal Generators (All strictly Zero-Lookahead on closed 1H bars)
# =============================================================================

def generate_all_lab_signals(cache: dict) -> dict:
    start_ms = cache["start_ms"]
    end_ms = cache["end_ms"]
    syms = cache["symbols"]
    data = cache["data"]

    btc_tr_map = precompute_btc_trend_1h(data["BTCUSDT"]["1h"])

    buckets = {
        "S1_D1_BRK_1H": [],
        "S1b_D1_BRK_1H_BTC": [],
        "S2_D1_LP_1H_ALL": [],
        "S2b_D1_LP_1H_TREND": [],
        "S2c_D1_LP_1H_ATR75": [],
        "S3_D1_BOUNCE_1H": [],
        "S4_TREND_PB_1H": [],
        "S5_OI_CVD_MOM_1H": [],
        "S5b_OI_CVD_REV_1H": [],
        "S6_BASE_BRK_1H": [],
    }

    for sym in syms:
        d = data[sym]
        c1h = d["1h"]
        c1d = d["1d"]
        c15 = d["15m"]
        oi4 = d["oi_4h"]
        tk4 = d["taker_4h"]

        if len(c1h) < 100 or len(c1d) < 30:
            continue

        d1_info = precompute_d1_levels(c1d)
        atr1h = bgf.calc_atr(c1h, 14)
        cl1h = [x["c"] for x in c1h]
        e20_1h = calc_ema(cl1h, 20)
        e50_1h = calc_ema(cl1h, 50)
        vol1h_arr = [x["v"] for x in c1h]

        ts_15m = [x["t"] for x in c15]
        oi_ts = [x["t"] for x in oi4]
        tk_ts = [x["t"] for x in tk4]

        # Track intraday UTC high/low strictly up to closed 1H bar i (Zero-Lookahead today_tr!)
        cur_day = -1
        day_hi = 0.0
        day_lo = 1e18

        for i in range(55, len(c1h)):
            bar = c1h[i]
            bt = bar["t"]
            sig_ts = bt + IV_1H
            day_t = (bt // IV_1D) * IV_1D

            if day_t != cur_day:
                cur_day = day_t
                day_hi = bar["h"]
                day_lo = bar["l"]
            else:
                if bar["h"] > day_hi:
                    day_hi = bar["h"]
                if bar["l"] < day_lo:
                    day_lo = bar["l"]

            if bt < start_ms or sig_ts > end_ms:
                continue

            di = d1_info.get(day_t)
            if not di:
                continue
            a1d = di["a1d"]
            a1h = atr1h[i]
            if a1d <= 0 or a1h <= 0:
                continue

            price = bar["c"]
            if price <= 0:
                continue
            atr_used = ((day_hi - day_lo) / a1d) * 100.0
            prev = c1h[i - 1]
            btc_tr = btc_tr_map.get(bt, "FLAT")

            # Average 1H volume over prior 20 bars
            avg_v20 = sum(vol1h_arr[i - 20 : i]) / 20.0
            if bar["v"] < 10_000.0 or avg_v20 <= 0:
                continue
            vr_1h = bar["v"] / avg_v20

            # Pre-signal 12 closed 1H bars for anti-saw & chop
            win12 = c1h[i - 12 : i]
            last6 = c1h[i - 5 : i + 1]
            rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
            sum6 = sum(x["h"] - x["l"] for x in last6)
            chop_ok = (rng6 > 0) and ((sum6 / rng6) < 3.2)

            # Strictly closed 4H OKX OI & Taker Volume <= sig_ts - IV_4H
            # A 4H bar opening at t4 closes at t4 + IV_4H <= sig_ts  ==>  t4 <= sig_ts - IV_4H
            max_4h_open = sig_ts - IV_4H
            oe = bisect.bisect_right(oi_ts, max_4h_open)
            te = bisect.bisect_right(tk_ts, max_4h_open)
            oi_chg3 = 0.0
            oi_chg1 = 0.0
            if oe >= 4 and oi4[oe - 4]["oi"] > 0 and oi4[oe - 2]["oi"] > 0:
                oi_chg3 = (oi4[oe - 1]["oi"] / oi4[oe - 4]["oi"] - 1.0) * 100.0
                oi_chg1 = (oi4[oe - 1]["oi"] / oi4[oe - 2]["oi"] - 1.0) * 100.0
            tk_buy = tk4[te - 1]["buy"] if te >= 1 else 0.0
            tk_sell = tk4[te - 1]["sell"] if te >= 1 else 0.0

            def make_sig(strat_key: str, side: str, stop_p: float, lvl: float):
                stop_pct = abs(price - stop_p) / price * 100.0
                if not (0.55 <= stop_pct <= 3.2):
                    return
                if abs(price - stop_p) < 0.08 * a1d:
                    return
                buckets[strat_key].append({
                    "sym": sym,
                    "rule": strat_key,
                    "side": side,
                    "bt": bt,
                    "sig_ts": sig_ts,
                    "price": price,
                    "stopP": stop_p,
                    "lvl": lvl,
                    "stopPct": stop_pct,
                    "atrPct": atr_used,
                    "a1d": a1d,
                })

            b3 = c1h[i - 3 : i]  # 3 closed 1H bars right before signal bar
            podz_l = (b3[0]["l"] <= b3[1]["l"] <= b3[2]["l"])
            podz_s = (b3[0]["h"] >= b3[1]["h"] >= b3[2]["h"])
            rng_b = bar["h"] - bar["l"]

            # -----------------------------------------------------------------
            # S1: Gerchik D1-Level Breakout on 1H (with podzhatie & ATR <= 70%)
            # -----------------------------------------------------------------
            if chop_ok and atr_used <= 70.0:
                if di["d1_up"] and podz_l and bar["c"] > bar["o"]:
                    for lvl in di["res"]:
                        if prev["c"] <= lvl < bar["c"] and (bar["c"] - lvl) <= 0.35 * a1d:
                            crosses = sum(1 for x in win12 if x["l"] < lvl < x["h"])
                            if crosses <= 2:
                                stop_p = min(bar["l"], prev["l"]) - 0.1 * a1h
                                make_sig("S1_D1_BRK_1H", "LONG", stop_p, lvl)
                                if btc_tr != "DOWN":
                                    make_sig("S1b_D1_BRK_1H_BTC", "LONG", stop_p, lvl)
                                break
                if di["d1_dn"] and podz_s and bar["c"] < bar["o"]:
                    for lvl in di["sup"]:
                        if prev["c"] >= lvl > bar["c"] and (lvl - bar["c"]) <= 0.35 * a1d:
                            crosses = sum(1 for x in win12 if x["l"] < lvl < x["h"])
                            if crosses <= 2:
                                stop_p = max(bar["h"], prev["h"]) + 0.1 * a1h
                                make_sig("S1_D1_BRK_1H", "SHORT", stop_p, lvl)
                                if btc_tr != "UP":
                                    make_sig("S1b_D1_BRK_1H_BTC", "SHORT", stop_p, lvl)
                                break

            # -----------------------------------------------------------------
            # S2: Gerchik D1-Level False Breakout (LP) on 1H
            # -----------------------------------------------------------------
            if chop_ok and rng_b > 0:
                # SHORT LP at D1 resistance
                for lvl in di["res"]:
                    swept = (bar["h"] > lvl and bar["c"] < lvl) or (
                        prev["h"] > lvl and bar["c"] < lvl and bar["c"] < bar["o"]
                    )
                    if not swept:
                        continue
                    crosses = sum(1 for x in c1h[i - 13 : i - 1] if x["l"] < lvl < x["h"])
                    if crosses > 2:
                        continue
                    wick_r = (bar["h"] - max(bar["o"], bar["c"])) / rng_b
                    if not ((bar["c"] < bar["o"]) or (wick_r >= 0.40)):
                        continue
                    stop_p = max(bar["h"], prev["h"]) + 0.15 * a1h
                    make_sig("S2_D1_LP_1H_ALL", "SHORT", stop_p, lvl)
                    if di["d1_dn"]:
                        make_sig("S2b_D1_LP_1H_TREND", "SHORT", stop_p, lvl)
                    if atr_used >= 75.0:
                        make_sig("S2c_D1_LP_1H_ATR75", "SHORT", stop_p, lvl)
                    break

                # LONG LP at D1 support
                for lvl in di["sup"]:
                    swept = (bar["l"] < lvl and bar["c"] > lvl) or (
                        prev["l"] < lvl and bar["c"] > lvl and bar["c"] > bar["o"]
                    )
                    if not swept:
                        continue
                    crosses = sum(1 for x in c1h[i - 13 : i - 1] if x["l"] < lvl < x["h"])
                    if crosses > 2:
                        continue
                    wick_r = (min(bar["o"], bar["c"]) - bar["l"]) / rng_b
                    if not ((bar["c"] > bar["o"]) or (wick_r >= 0.40)):
                        continue
                    stop_p = min(bar["l"], prev["l"]) - 0.15 * a1h
                    make_sig("S2_D1_LP_1H_ALL", "LONG", stop_p, lvl)
                    if di["d1_up"]:
                        make_sig("S2b_D1_LP_1H_TREND", "LONG", stop_p, lvl)
                    if atr_used >= 75.0:
                        make_sig("S2c_D1_LP_1H_ATR75", "LONG", stop_p, lvl)
                    break

            # -----------------------------------------------------------------
            # S3: Gerchik D1-Level Bounce (BSU -> BPU1 -> BPU2 on 1H)
            # -----------------------------------------------------------------
            if chop_ok and atr_used <= 70.0:
                luft = 0.08 * a1d
                tol = 0.02 * a1d
                if di["d1_up"] and bar["c"] > bar["o"]:
                    for lvl in di["sup"]:
                        bpu1 = (lvl - tol <= prev["l"] <= lvl + luft) and (prev["c"] > lvl)
                        bpu2 = (lvl - tol <= bar["l"] <= lvl + luft) and (bar["c"] > lvl)
                        if bpu1 and bpu2:
                            crosses = sum(1 for x in c1h[i - 14 : i - 2] if x["l"] < lvl < x["h"])
                            if crosses <= 2:
                                stop_p = min(lvl, bar["l"], prev["l"]) - 0.15 * a1h
                                make_sig("S3_D1_BOUNCE_1H", "LONG", stop_p, lvl)
                                break
                if di["d1_dn"] and bar["c"] < bar["o"]:
                    for lvl in di["res"]:
                        bpu1 = (lvl - luft <= prev["h"] <= lvl + tol) and (prev["c"] < lvl)
                        bpu2 = (lvl - luft <= bar["h"] <= lvl + tol) and (bar["c"] < lvl)
                        if bpu1 and bpu2:
                            crosses = sum(1 for x in c1h[i - 14 : i - 2] if x["l"] < lvl < x["h"])
                            if crosses <= 2:
                                stop_p = max(lvl, bar["h"], prev["h"]) + 0.15 * a1h
                                make_sig("S3_D1_BOUNCE_1H", "SHORT", stop_p, lvl)
                                break

            # -----------------------------------------------------------------
            # S4: Trend Pullback + 1H Structure Resumption (Kravchenko/Gerchik)
            # -----------------------------------------------------------------
            if chop_ok and atr_used <= 75.0 and vr_1h >= 1.3:
                # LONG: D1 up + 1H EMA20 > EMA50 + pulled back to EMA20 in last 4 bars + breaks 4-bar high
                if di["d1_up"] and btc_tr != "DOWN" and e20_1h[i] > e50_1h[i]:
                    pb_ok = any(c1h[k]["l"] <= e20_1h[k] * 1.003 and c1h[k]["c"] >= e50_1h[k] for k in range(i - 4, i))
                    hi4 = max(c1h[k]["h"] for k in range(i - 4, i))
                    if pb_ok and bar["c"] > hi4 and bar["c"] > bar["o"]:
                        stop_p = min(c1h[k]["l"] for k in range(i - 3, i + 1)) - 0.1 * a1h
                        make_sig("S4_TREND_PB_1H", "LONG", stop_p, hi4)

                # SHORT: D1 down + 1H EMA20 < EMA50 + pulled back to EMA20 + breaks 4-bar low
                if di["d1_dn"] and btc_tr != "UP" and e20_1h[i] < e50_1h[i]:
                    pb_ok = any(c1h[k]["h"] >= e20_1h[k] * 0.997 and c1h[k]["c"] <= e50_1h[k] for k in range(i - 4, i))
                    lo4 = min(c1h[k]["l"] for k in range(i - 4, i))
                    if pb_ok and bar["c"] < lo4 and bar["c"] < bar["o"]:
                        stop_p = max(c1h[k]["h"] for k in range(i - 3, i + 1)) + 0.1 * a1h
                        make_sig("S4_TREND_PB_1H", "SHORT", stop_p, lo4)

            # -----------------------------------------------------------------
            # S5: OKX Real OI + Taker CVD Momentum & Squeeze Reversal
            # -----------------------------------------------------------------
            if chop_ok and tk_buy > 0 and tk_sell > 0:
                hi20 = max(x["h"] for x in c1h[i - 20 : i])
                lo20 = min(x["l"] for x in c1h[i - 20 : i])
                # S5a: Momentum breakout with real OI expansion >= 1.5% + dominant taker flow + D1 trend
                if atr_used <= 75.0 and oi_chg3 >= 1.5 and oi_chg1 > 0.0:
                    if di["d1_up"] and btc_tr != "DOWN" and bar["c"] > hi20 and prev["c"] <= hi20 and tk_buy > tk_sell * 1.12:
                        stop_p = min(bar["l"], prev["l"]) - 0.15 * a1h
                        make_sig("S5_OI_CVD_MOM_1H", "LONG", stop_p, hi20)
                    if di["d1_dn"] and btc_tr != "UP" and bar["c"] < lo20 and prev["c"] >= lo20 and tk_sell > tk_buy * 1.12:
                        stop_p = max(bar["h"], prev["h"]) + 0.15 * a1h
                        make_sig("S5_OI_CVD_MOM_1H", "SHORT", stop_p, lo20)

                # S5b: Exhaustion / Squeeze reversal (ATR >= 80% + OI dropping/flush + 1H reversal bar)
                if atr_used >= 80.0 and oi_chg1 < -0.5 and rng_b > 0:
                    if bar["h"] >= hi20 and bar["c"] < bar["o"] and (bar["o"] - bar["c"]) / rng_b >= 0.45:
                        stop_p = max(bar["h"], prev["h"]) + 0.15 * a1h
                        make_sig("S5b_OI_CVD_REV_1H", "SHORT", stop_p, hi20)
                    if bar["l"] <= lo20 and bar["c"] > bar["o"] and (bar["c"] - bar["o"]) / rng_b >= 0.45:
                        stop_p = min(bar["l"], prev["l"]) - 0.15 * a1h
                        make_sig("S5b_OI_CVD_REV_1H", "LONG", stop_p, lo20)

            # -----------------------------------------------------------------
            # S6: Volatility Compression Base Breakout (6-bar tight base <= 0.45*ATR_D1)
            # -----------------------------------------------------------------
            if atr_used <= 70.0 and vr_1h >= 1.5 and rng_b > 0:
                base6 = c1h[i - 6 : i]
                b_hi = max(x["h"] for x in base6)
                b_lo = min(x["l"] for x in base6)
                if (b_hi - b_lo) <= 0.45 * a1d and abs(bar["c"] - bar["o"]) / rng_b >= 0.55:
                    if di["d1_up"] and btc_tr != "DOWN" and bar["c"] > b_hi:
                        stop_p = b_lo - 0.1 * a1h
                        make_sig("S6_BASE_BRK_1H", "LONG", stop_p, b_hi)
                    if di["d1_dn"] and btc_tr != "UP" and bar["c"] < b_lo:
                        stop_p = b_hi + 0.1 * a1h
                        make_sig("S6_BASE_BRK_1H", "SHORT", stop_p, b_lo)

    return buckets


# =============================================================================
# Fee-Adjusted Simulation & Evaluation
# =============================================================================

def eval_strategy(signals: list, cache: dict, rr_mult: float = 3.0,
                  use_be: bool = False, be_trig: float = 1.5, ttl_h: int = 72) -> tuple:
    c15_ts = {s: [x["t"] for x in cache["data"][s]["15m"]] for s in cache["symbols"]}
    simmed = []
    for s in signals:
        sym = s["sym"]
        sim = bgf.simulate_trade(
            s["price"], s["stopP"], s["side"], s["sig_ts"],
            cache["data"][sym]["15m"], c15_ts[sym],
            rr_mult=rr_mult, ttl_hours=ttl_h, use_be=use_be, be_trigger_r=be_trig,
        )
        fee_r = FEE_RT_PCT / max(s["stopPct"], 0.1)
        rec = dict(s)
        rec["sim"] = sim
        rec["sim_net"] = dict(sim, r=sim["r"] - fee_r)
        simmed.append(rec)

    trades = bgf.filter_non_overlapping(simmed)
    st_gross = bgf.compute_stats(trades, sim_key="sim")
    st_net = bgf.compute_stats(trades, sim_key="sim_net")
    return trades, st_gross, st_net


def monthly_pos_count(trades: list, start_ms: int, end_ms: int, sim_key: str = "sim_net") -> tuple:
    step = (end_ms - start_ms) / 6.0
    pos = 0
    m_strs = []
    for m in range(6):
        t0 = start_ms + m * step
        t1 = start_ms + (m + 1) * step if m < 5 else end_ms + 1
        sub = [t for t in trades if t0 <= t["sig_ts"] < t1]
        r = sum(t[sim_key]["r"] for t in sub)
        if r > 0:
            pos += 1
        m_strs.append(f"{r:+.1f}R({len(sub)})")
    return pos, m_strs


def main():
    t0 = time.time()
    with open(CACHE_PATH, "r", encoding="utf-8") as f:
        cache = json.load(f)
    print(f"[CACHE] Loaded {len(cache['symbols'])} pairs, {cache['days']}d")

    buckets = generate_all_lab_signals(cache)
    print(f"[GEN] Signals generated in {time.time() - t0:.1f}s:")
    for k, v in buckets.items():
        print(f"  {k:20s}: {len(v):5d} raw")

    exits = [
        ("1:2 no-BE", 2.0, False, 0.0),
        ("1:3 no-BE", 3.0, False, 0.0),
        ("1:4 no-BE", 4.0, False, 0.0),
    ]

    rows = []
    all_results = []
    for k, raw in buckets.items():
        for ex_lbl, rr, ube, bt in exits:
            trades, sg, sn = eval_strategy(raw, cache, rr_mult=rr, use_be=ube, be_trig=bt)
            pos_m, m_strs = monthly_pos_count(trades, cache["start_ms"], cache["end_ms"], "sim_net")
            st_l = bgf.compute_stats([t for t in trades if t["side"] == "LONG"], "sim_net")
            st_s = bgf.compute_stats([t for t in trades if t["side"] == "SHORT"], "sim_net")
            all_results.append((k, ex_lbl, trades, sg, sn, pos_m, m_strs, st_l, st_s))

    # Sort by Net Total R descending
    all_results.sort(key=lambda x: (x[4]["total_r"], x[4]["pf"]), reverse=True)

    lines = [
        "# Лаборатория стратегий Герчика / Кравченко / OKX (180 дней × 25 пар)",
        "",
        f"**Комиссия + проскальзывание:** `{FEE_RT_PCT:.2f}%` round-trip (учтено в `Net R` и `Net PF`). Строгий `Zero-Lookahead` и `SL-First` на 15m свечах.",
        "",
        "## Рейтинг всех вариантов (сортировка по Net R после комиссий)",
        "",
        "| Стратегия | Выход | Сделок | WR % | Gross R | **Net R** | Net Exp | Net DD | Net PF | Ср. стоп | +Мес/6 | LONG Net R | SHORT Net R |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | ---: |",
    ]
    for k, ex_lbl, trades, sg, sn, pos_m, m_strs, st_l, st_s in all_results:
        lines.append(
            f"| `{k}` | {ex_lbl} | {sn['n']} | {sn['wr']:.1f}% | {sg['total_r']:+.1f}R | "
            f"**{sn['total_r']:+.1f}R** | {sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | "
            f"{bgf.fmt_pf(sn['pf'])} | {sn['avg_stop']:.2f}% | {pos_m}/6 | "
            f"{st_l['total_r']:+.1f}R ({st_l['n']}) | {st_s['total_r']:+.1f}R ({st_s['n']}) |"
        )

    lines.append("")
    lines.append("## Помесячная Net R стабильность (Топ-10 по Net R)")
    lines.append("")
    lines.append("| Стратегия | Выход | M1 | M2 | M3 | M4 | M5 | M6 |")
    lines.append("| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |")
    for k, ex_lbl, trades, sg, sn, pos_m, m_strs, st_l, st_s in all_results[:10]:
        lines.append(f"| `{k}` | {ex_lbl} | " + " | ".join(m_strs) + " |")

    md = "\n".join(lines) + "\n"
    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write(md)

    print(f"\n[DONE] Saved {REPORT_PATH} in {time.time() - t0:.1f}s\n")
    print("\n".join(lines[5:20]))
    print("\n" + "\n".join(lines[-13:]))


if __name__ == "__main__":
    main()
